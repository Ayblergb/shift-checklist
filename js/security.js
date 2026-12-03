// Welcome screen, and the 6-digit keypad used for the backup password.
// The app passcode and lock screen were removed at Aydin's request (3 Dec 2026).
import { S, isEmpty, seedSample, setSetting } from './db.js';
import { importBackupFlow } from './backup.js';

const overlay = () => document.getElementById('lock');
const MARK = '<div class="app-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="4.5" width="14" height="17" rx="2.5"/><path d="M9 4.5V3.5h6v1M8.5 10.5l1.2 1.2 2-2.2M13.5 11h2.5M8.5 15.5l1.2 1.2 2-2.2M13.5 16h2.5"/></svg></div>';

/* ---------- keypad ---------- */
/**
 * Show a 6-digit keypad. Resolves with the digits, or null if cancelled.
 * opts: { title, text, cancel: label|null, extra: {label, onClick}, validate: async (code) => error|null }
 */
export function keypad(opts) {
  return new Promise((resolve) => {
    const el = overlay();
    let code = '';
    el.hidden = false;
    el.innerHTML = `${MARK}<h1>${opts.title}</h1><p>${opts.text || ''}</p>
      <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
      <div class="err" role="alert"></div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}
        <button type="button" class="ghost" data-k="cancel" ${opts.cancel ? '' : 'disabled'}>${opts.cancel || ''}</button>
        <button type="button" data-k="0">0</button>
        <button type="button" class="ghost" data-k="del" aria-label="Delete">⌫</button></div>
      ${opts.extra ? `<button type="button" class="textlink" data-k="extra">${opts.extra.label}</button>` : ''}`;
    const dots = el.querySelectorAll('.dots i');
    const err = el.querySelector('.err');
    const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < code.length));
    let busy = false;
    const finish = (val) => { cleanup(); resolve(val); };
    const press = async (k) => {
      if (busy) return;
      if (k === 'cancel') { finish(null); return; }
      if (k === 'extra') { cleanup(); opts.extra.onClick(resolve); return; }
      if (k === 'del') { code = code.slice(0, -1); paint(); return; }
      if (code.length >= 6) return;
      code += k; err.textContent = ''; paint();
      if (code.length === 6) {
        busy = true;
        const problem = opts.validate ? await opts.validate(code) : null;
        busy = false;
        if (problem) {
          err.textContent = problem;
          const d = el.querySelector('.dots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake');
          code = ''; setTimeout(paint, 250);
          return;
        }
        finish(code);
      }
    };
    const onClick = (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
    const onKey = (e) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape' && opts.cancel) press('cancel');
    };
    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    function cleanup() { el.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); }
  });
}

export function hideOverlay() { const el = overlay(); el.hidden = true; el.innerHTML = ''; }

/** Create a 6-digit code, entered twice. Resolves with the code, or null if cancelled. */
export async function createCode({ title, text, again, cancel }) {
  for (;;) {
    const first = await keypad({ title, text, cancel });
    if (first == null) return null;
    let mismatch = false;
    const second = await keypad({
      title: again, text: 'Enter the same 6 digits again.', cancel: 'Back',
      validate: async (c) => { if (c !== first) { mismatch = true; return null; } return null; },
    });
    if (second == null) continue;
    if (!mismatch) return first;
    text = 'Those didn\'t match. Try again.';
  }
}

/* ---------- welcome (first launch, or no data on this phone) ---------- */
function welcome() {
  return new Promise((resolve) => {
    const el = overlay();
    el.hidden = false;
    el.innerHTML = `${MARK}<h1>Shift Checklist</h1>
      <p>Record each task on a support shift, then turn it into a plain case note to paste into your organisation's system.<br><br>There's no data on this phone yet. Everything you add stays on this phone.</p>
      <div class="stack">
        <a class="button button-fill button-large" data-a="sample">Try It with a Sample Client</a>
        <a class="button button-tonal button-large" data-a="fresh">Start Fresh</a>
        <a class="button button-large" data-a="import">Import Backup</a>
      </div>`;
    el.onclick = async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      if (a.dataset.a === 'import') {
        el.onclick = null;
        const ok = await importBackupFlow({ skipConfirm: true });
        if (ok) { location.reload(); return; }
        resolve(welcome());
        return;
      }
      el.onclick = null;
      if (a.dataset.a === 'sample') await seedSample();
      await setSetting('setupDone', true);
      await setSetting('installedAt', new Date().toISOString());
      hideOverlay();
      resolve();
    };
  });
}

/* ---------- start-up ---------- */
export async function startSecurity() {
  if (isEmpty()) await welcome();
  // Phones that set a passcode before it was removed: forget it, so nobody is locked out.
  if (S.settings.passcode) await setSetting('passcode', null);
}
