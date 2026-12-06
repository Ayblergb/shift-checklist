// End-to-end walk-through with screenshots of every screen.
// Run: python3 -m http.server 8765 (in the repo folder), then
//      node tests/e2e.cjs [light|dark] [device name] [outdir]
const { chromium, devices } = require('playwright');
const fs = require('fs');

const scheme = process.argv[2] || 'light';
const deviceName = process.argv[3] || 'iPhone 13';
const out = process.argv[4] || 'screenshots';
const BASE = process.env.BASE || 'http://localhost:8765/';
fs.mkdirSync(out, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const dev = deviceName === 'desktop' ? { viewport: { width: 1280, height: 860 } } : devices[deviceName];
  const ctx = await b.newContext({ ...dev, colorScheme: scheme });
  await ctx.addInitScript(() => { navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d.files ? await d.files[0].text() : d.text; }; });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const p = await ctx.newPage();
  const errs = [];
  const checks = [];
  const check = (name, ok) => { checks.push(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let n = 0;
  const shot = async (name) => { n++; await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${String(n).padStart(2, '0')}-${name}.png` }); };
  const code = async (c) => { for (const d of c) await p.click(`#lock .keypad [data-k="${d}"]`); await p.waitForTimeout(450); };
  const V = '#view-clients .page-current';

  await p.goto(BASE); await p.waitForTimeout(1500);
  await shot('first-open');
  check('First open goes straight to Clients (no welcome, no passcode)', await p.evaluate(() => document.getElementById('lock').hidden) && await p.isVisible('#view-clients .page-current >> text=No clients yet'));
  await p.click('#view-clients .page-current >> text=Add Client'); await p.waitForTimeout(700);
  await shot('add-client');
  check('Add Client offers Male / Female, no "they"', await p.isVisible('.client-form button:text-is("Male")') && await p.isVisible('.client-form button:text-is("Female")') && !(await p.isVisible('.client-form button:text-is("they")')));
  await p.click('.client-form .navbar .left .link'); await p.waitForTimeout(600);
  // Load the sample client for the rest of the walk-through
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('shift-checklist'); q.onsuccess = r; q.onblocked = r; setTimeout(r, 1500); }));
  await p.goto(BASE + '?sample=1'); await p.waitForTimeout(1500);
  check('Sample client loads, no passcode', await p.evaluate(() => document.getElementById('lock').hidden) && await p.isVisible('#view-clients .page-current >> text=Declan R.'));
  await shot('01-clients');
  check('Client rows show only initials and name (no line underneath)', !(await p.$(`${V} .list .item-footer, ${V} .list .item-subtitle`)) && await p.isVisible(`${V} .avatar`));

  await p.click(`${V} >> text=Declan R.`); await p.waitForTimeout(800);
  await shot('02-overview');

  const rec = async (name, f, shotName) => {
    await p.click(`${V} .task-list .item-title:text-is("${name}")`); await p.waitForTimeout(700);
    await f();
    if (shotName) await shot(shotName);
    await p.click('.task-sheet .link.save'); await p.waitForTimeout(700);
  };
  const who = (w) => p.click(`.task-sheet .seg-who button:text-is("${w}")`);
  const plus = async (k) => { for (let i = 0; i < k; i++) await p.click('.task-sheet [aria-label="More prompts"]'); };
  await rec('Brush teeth', () => who('Independent'));
  await rec('Make bed', async () => { await who('Assisted'); await plus(2); }, '04-task-done');
  await rec('Shower', async () => { await who('Worker did it'); await plus(3); });
  await rec('Get dressed', async () => { await who('Independent'); await plus(1); });
  await rec('Breakfast', async () => { await who('Assisted'); await plus(1); });
  await rec('Lunch preparation', async () => {
    await p.click('.task-sheet button:text-is("Not done")');
    check('Not done Save is disabled before a reason', await p.isVisible('.task-sheet .link.save.disabled'));
    await p.click('.task-sheet .chip:has-text("Unwell")');
    await p.fill('.task-sheet textarea', 'Said he had a headache and wanted to rest.');
  }, '05-task-not-done');

  // 03 swipe right on Walk to the shops (touch)
  await p.evaluate(() => { const el = [...document.querySelectorAll('#view-clients .page-current .item-title')].find((x) => x.textContent.trim() === 'Walk to the shops'); el.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(300);
  const row = await p.$(`${V} li.swipeout:has(.item-title:text-is("Walk to the shops"))`);
  const bb = await row.boundingBox();
  if (dev.hasTouch) {
    const cdp = await ctx.newCDPSession(p);
    const y = bb.y + bb.height / 2;
    const tp = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await tp('touchStart', bb.x + 30);
    for (let i = 1; i <= 8; i++) { await tp('touchMove', bb.x + 30 + i * 12); await p.waitForTimeout(16); }
    await p.waitForTimeout(200);
    await shot('03-swipe');
    for (let i = 9; i <= 22; i++) { await tp('touchMove', bb.x + 30 + i * 12); await p.waitForTimeout(16); }
    await tp('touchEnd'); await p.waitForTimeout(600);
    check('Swipe-Done shows "Marked done" with Undo', (await p.evaluate(() => document.querySelector('.toast.modal-in')?.innerText || '')).includes('Undo'));
  } else {
    await rec('Walk to the shops', () => who('Independent'));
  }
  await p.waitForTimeout(4200);
  await p.evaluate(() => document.querySelector('#view-clients .page-current .page-content').scrollTo(0, 0));
  await shot('02-overview-recorded');

  // Client setup page, then the task template (edit mode), confirm delete, add task popup
  await p.click(`${V} .navbar .right .link`); await p.waitForTimeout(800);
  await shot('06-setup');
  check('Client setup has Details, Task Template and Preset Reasons', await p.isVisible(`${V} .item-title:text-is("Details")`) && await p.isVisible(`${V} .item-title:text-is("Task Template")`) && await p.isVisible(`${V} .item-title:text-is("Preset Reasons")`));
  await p.click(`${V} .item-title:text-is("Details")`); await p.waitForTimeout(800);
  await shot('06-details-view');
  check('Details opens read-only with a pencil', await p.isVisible(`${V} .details-name`) && !(await p.$(`${V} input`)) && await p.isVisible(`${V} [aria-label="Edit details"]`));
  await p.click(`${V} [aria-label="Edit details"]`); await p.waitForTimeout(800);
  await shot('06-details-edit');
  check('Pencil opens the edit form with xmark and checkmark icons', await p.isVisible('.client-form [aria-label="Cancel"] .svg-ic') && await p.isVisible('.client-form [aria-label="Save"] .svg-ic'));
  await p.click('.client-form [aria-label="Cancel"]'); await p.waitForTimeout(700);
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(700);
  await p.click(`${V} .item-title:text-is("Preset Reasons")`); await p.waitForTimeout(800);
  await shot('06-reasons');
  check('Preset reasons page lists the client reasons', await p.isVisible(`${V} .reasons-list >> text=GP appointment ran over`));
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(700);
  await p.click(`${V} .item-title:text-is("Task Template")`); await p.waitForTimeout(800);
  await shot('06-edit');
  await p.click(`${V} [aria-label="Delete Wash dishes"]`); await p.waitForTimeout(600);
  await shot('07-confirm-delete');
  await p.click('.actions-modal >> text=Cancel'); await p.waitForTimeout(500);
  await p.click(`${V} .add-row >> nth=0`); await p.waitForTimeout(800);
  await p.fill('.task-form input[placeholder="e.g. Take medication"]', 'Water plants');
  await p.waitForTimeout(200);
  await shot('08-add-task');
  await p.click('.task-form .navbar .left .link'); await p.waitForTimeout(500);
  if (await p.isVisible('.actions-modal >> text=Discard Changes')) { await p.click('.actions-modal >> text=Discard Changes'); await p.waitForTimeout(500); }
  await p.click(`${V} .navbar .right .link`); await p.waitForTimeout(800);
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(800);

  // Case note: always editable, follows the records
  await p.click(`${V} .item-title:text-is("Case note")`); await p.waitForTimeout(1100);
  await shot('10-case-note-view');
  check('Case note opens to read, not as a text box', await p.isVisible(`${V} .note-read`) && !(await p.$(`${V} textarea`)));
  await p.click(`${V} [aria-label="Edit note"]`); await p.waitForTimeout(700);
  await shot('10-case-note');
  const note = await p.inputValue(`${V} textarea`);
  check('Case note matches the sample shift', note.includes('Morning routine: Declan brushed his teeth independently. Declan made his bed with partial assistance after 2 prompts. Showering was completed by the support worker after 3 prompts were given. Declan got dressed independently after 1 prompt.')
    && note.includes('Lunch preparation was not completed. Reason: unwell. Said he had a headache and wanted to rest.')
    && note.includes('Not recorded: Washing the dishes, Buying groceries, Paying at the checkout.')
    && note.endsWith('6 of 10 tasks completed: 3 independently, 2 with partial assistance, 1 by the support worker. 1 not completed.'));
  await p.click(`${V} [aria-label="Done"]`); await p.waitForTimeout(600);
  check('Done returns the note to reading', await p.isVisible(`${V} .note-read`));
  check('No Finish Shift or Save to History anywhere', !(await p.isVisible('text=Finish Shift')) && !(await p.isVisible('text=Save to History')));
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(800);

  // Mark Complete never locks
  await p.click(`${V} >> text=Mark Complete`); await p.waitForTimeout(600);
  if (await p.isVisible('.dialog-button:has-text("Mark Complete")')) { await p.click('.dialog-button:has-text("Mark Complete")'); await p.waitForTimeout(900); }
  await p.evaluate(() => document.querySelector('#view-clients .page-current .page-content').scrollTo(0, 0));
  await shot('02-overview-complete');
  check('Complete day shows ✓ Complete and rows stay editable', await p.isVisible(`${V} .done-pill`) && !!(await p.$(`${V} li.swipeout`)) && !(await p.$(`${V} .banner.ok`)));
  await p.click(`${V} .task-list .item-title:text-is("Brush teeth")`); await p.waitForTimeout(700);
  await shot('04-task-view');
  check('A recorded task opens read-only with a pencil', await p.isVisible('.task-sheet .view-list') && await p.isVisible('.task-sheet .sh-btn.edit') && !(await p.isVisible('.task-sheet .segmented')));
  await p.click('.task-sheet .sh-btn.edit'); await p.waitForTimeout(500);
  await shot('04-task-edit');
  check('The pencil turns it into the edit form (even on a complete day)', await p.isVisible('.task-sheet .link.save') && await p.isVisible('.task-sheet .segmented'));
  await p.click('.task-sheet .sh-btn.cancel'); await p.waitForTimeout(500);
  check('Cancel goes back to the view', await p.isVisible('.task-sheet .view-list'));
  await p.click('.task-sheet .sh-btn.cancel'); await p.waitForTimeout(600);

  // History tab lists the day; tapping it opens the checklist
  await p.click('.tab-link[href="#view-history"]'); await p.waitForTimeout(900);
  await shot('history-tab');
  check('History tab lists Declan R. as complete', await p.isVisible('#view-history .page-current >> text=Declan R.') && await p.isVisible('#view-history .page-current .badge.b-done'));
  await p.click('#view-history .page-current .day-list .item-link >> nth=0'); await p.waitForTimeout(900);
  await shot('history-day-view');
  check('Opening a day from History shows a read-only view', await p.isVisible('#view-history .page-current .day-view-list') && !(await p.$('#view-history .page-current .task-list')) && (await p.textContent('#view-history .page-current .note-read')).includes('Declan brushed his teeth'));
  await p.click('#view-history .page-current [aria-label="Edit this day"]'); await p.waitForTimeout(900);
  check('The pencil opens that day\'s checklist to change it', await p.isVisible('#view-history .page-current .task-list'));
  await p.click('#view-history .page-current .navbar .back'); await p.waitForTimeout(700);
  await p.click('#view-history .page-current .navbar .back'); await p.waitForTimeout(700);
  await p.click('.tab-link[href="#view-clients"]'); await p.waitForTimeout(700);

  // Empty state: add a client with no tasks
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(700);
  await p.click('[aria-label="Add client"]'); await p.waitForTimeout(700);
  await p.fill('.client-form input[placeholder="Required"]', 'Mia'); await p.fill('.client-form input[placeholder="e.g. R"]', 'T');
  await p.click('.client-form .navbar .right .link'); await p.waitForTimeout(800);
  await p.click(`${V} >> text=Mia T.`); await p.waitForTimeout(800);
  await shot('09-empty-state');
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(700);
  await shot('01-clients-two');

  // Settings tab
  await p.click('.tab-link[href="#view-settings"]'); await p.waitForTimeout(900);
  await shot('12-settings');
  await p.evaluate(() => document.querySelector('#view-settings .page-content').scrollTo(0, 99999));
  await shot('12-settings-bottom');
  // History is kept forever by default; records export as PDF and spreadsheet
  check('Keep history for shows Forever', (await p.textContent('#view-settings .page-current')).includes('Forever'));
  await p.click('#view-settings .page-current >> text=Export Records'); await p.waitForTimeout(700);
  await shot('export-format');
  await p.click('.actions-modal.modal-in >> text=Spreadsheet (CSV)'); await p.waitForTimeout(1200);
  const csv = await p.evaluate(() => window.__shared || '');
  check('Spreadsheet export has a row per task and the case note', csv.includes('Client,Date,Shift start') && csv.includes('Declan R.,') && csv.includes('Brush teeth,Done,Independent') && csv.includes('Case note'));
  await p.evaluate(() => { window.__shared = ''; });
  await p.click('#view-settings .page-current >> text=Export Records'); await p.waitForTimeout(700);
  await p.click('.actions-modal.modal-in >> text=PDF'); await p.waitForTimeout(2500);
  const pdf = await p.evaluate(() => window.__shared || '');
  check('PDF export makes a PDF file', pdf.startsWith('%PDF'));
  await p.waitForTimeout(400);

  check('Settings has no client preset reasons', !(await p.textContent('#view-settings')).includes('Preset reasons'));

  // Next day: move today's records to yesterday; today starts fresh from the template
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('shift-checklist'); q.onsuccess = () => { const t = q.result.transaction('shifts', 'readwrite'); const st = t.objectStore('shifts'); st.getAll().onsuccess = (e) => { const d = new Date(); d.setDate(d.getDate() - 1); const y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; e.target.result.forEach((s) => st.put({ ...s, date: y })); }; t.oncomplete = () => { q.result.close(); r(); }; }; }));
  await p.reload(); await p.waitForTimeout(1500);
  await p.click(`${V} >> text=Declan R.`); await p.waitForTimeout(900);
  await shot('02-next-day');
  check('Next day: same tasks, all To do again', (await p.$$(`${V} .badge.b-todo`)).length === 10);
  await p.click(`${V} .item-title:text-is("Past days")`); await p.waitForTimeout(900);
  await shot('past-days');
  check('Past days lists yesterday', (await p.$$(`${V} .day-list li`)).length === 1);
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(600);
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(600);

  // A phone that had a passcode before it was removed opens with no lock, data intact
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('shift-checklist'); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ key: 'passcode', value: { salt: 'x', hash: 'y' } }); t.oncomplete = () => { q.result.close(); r(); }; }; }));
  await p.reload(); await p.waitForTimeout(1500);
  check('Old passcode is ignored: no lock, data still there', await p.evaluate(() => document.getElementById('lock').hidden) && await p.isVisible('#view-clients .page-current >> text=Declan R.'));
  check('Settings has no passcode rows', !(await p.isVisible('#view-settings >> text=App passcode')) && !(await p.textContent('#view-settings')).includes('Auto-lock'));

  // Storage connection lost (iOS, after a long time in the background): the save reconnects and still lands
  const breakWrites = (times) => p.evaluate((n) => {
    window.__origTx = window.__origTx || IDBDatabase.prototype.transaction;
    const o = window.__origTx;
    IDBDatabase.prototype.transaction = function (stores, mode, ...rest) {
      if (mode === 'readwrite' && n !== 0) { n -= 1; throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'InvalidStateError'); }
      return o.call(this, stores, mode, ...rest);
    };
  }, times);
  const fixWrites = () => p.evaluate(() => { if (window.__origTx) IDBDatabase.prototype.transaction = window.__origTx; });
  await p.click(`${V} >> text=Declan R.`); await p.waitForTimeout(900);
  await breakWrites(1);
  await rec('Brush teeth', () => who('Independent'));
  await fixWrites();
  check('Lost connection: save retries quietly, no error shown', !(await p.isVisible('.dialog.modal-in')));
  await p.reload(); await p.waitForTimeout(1500);
  await p.click(`${V} >> text=Declan R.`); await p.waitForTimeout(900);
  check('Lost connection: the retried save is really on the phone', (await p.$$(`${V} .badge.b-todo`)).length === 9);

  // Storage keeps failing: the worker is told, the entry stays open, and Save works once storage is back
  await breakWrites(-1);
  await p.click(`${V} .task-list .item-title:text-is("Make bed")`); await p.waitForTimeout(700);
  await who('Independent');
  await p.click('.task-sheet .link.save'); await p.waitForTimeout(900);
  await shot('save-failed');
  check('Failed save shows "Couldn\'t save"', (await p.textContent('.dialog.modal-in').catch(() => '')).includes('Couldn\'t save'));
  await p.click('.dialog.modal-in .dialog-button'); await p.waitForTimeout(500);
  check('Failed save: the task sheet stays open with the entry', await p.isVisible('.task-sheet .link.save'));
  await fixWrites();
  await p.click('.task-sheet .link.save'); await p.waitForTimeout(900);
  check('After storage is back, Save works', !(await p.isVisible('.task-sheet .link.save')) && (await p.$$(`${V} .badge.b-todo`)).length === 8);
  await p.click(`${V} .navbar .back`); await p.waitForTimeout(700);

  // Backup: no password. Export makes a plain file; import asks nothing
  await p.click('.tab-link[href="#view-settings"]'); await p.waitForTimeout(900);
  await p.evaluate(() => { window.__shared = ''; });
  await p.click('#view-settings .page-current >> text=Export Backup'); await p.waitForTimeout(1500);
  check('Export Backup asks for no password', await p.evaluate(() => document.getElementById('lock').hidden));
  const bk = await p.evaluate(() => window.__shared || '');
  let bkFile = {}; try { bkFile = JSON.parse(bk); } catch (e) { /* */ }
  check('Backup file is plain (format 3) with the clients in it', bkFile.format === 3 && Array.isArray(bkFile.data && bkFile.data.clients) && bk.includes('Declan'));

  const importFile = async (text) => {
    await p.click('#view-settings .page-current >> text=Import Backup'); await p.waitForTimeout(700);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.actions-modal.modal-in >> text=Choose Backup File')]);
    await fc.setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await p.waitForTimeout(800);
  };
  // Import a backup that leaves Mia out, to prove it replaced the data
  const noMia = JSON.parse(bk); noMia.data.clients = noMia.data.clients.filter((c) => c.firstName !== 'Mia');
  await importFile(JSON.stringify(noMia));
  check('Import Backup asks for no password', await p.evaluate(() => document.getElementById('lock').hidden));
  await p.waitForTimeout(2500);
  check('Backup imports with no password', await p.isVisible('#view-clients .page-current >> text=Declan R.') && !(await p.isVisible('#view-clients .page-current >> text=Mia T.')));

  // An older backup locked with 6 digits still opens with the keypad (in it, Declan is renamed Oldfile)
  const legacy = await p.evaluate(async () => {
    const db = await import('./js/db.js'); const b = await import('./js/backup.js');
    const d = db.snapshot(); d.clients = d.clients.map((c) => (c.firstName === 'Declan' ? { ...c, firstName: 'Oldfile' } : c));
    return JSON.stringify(await b.makeOldLockedBackup(d, '246810'));
  });
  check('Older backup file is format 1', JSON.parse(legacy).format === 1);
  await p.click('.tab-link[href="#view-settings"]'); await p.waitForTimeout(900);
  await importFile(legacy);
  check('Older backup asks for 6 digits on the keypad', await p.isVisible('#lock .keypad'));
  await code('111111'); await p.waitForTimeout(800);
  check('Wrong digits don\'t open an older backup', (await p.textContent('#lock .err')).includes('didn\'t open'));
  await code('246810'); await p.waitForTimeout(3000);
  check('Older 6-digit backup still imports', await p.evaluate(() => document.getElementById('lock').hidden) && await p.isVisible('#view-clients .page-current >> text=Oldfile R.'));

  check('No leftover toasts in the page', (await p.$$('.toast')).length <= 1);
  console.log(checks.join('\n'));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
  if (checks.some((c) => c.startsWith('FAIL')) || errs.length) process.exitCode = 1;
})();
