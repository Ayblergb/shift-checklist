// Screen 12 · Settings (spec rules R12.1–R12.5, section 07)
import { S, put, setSetting, isPersisted, requestPersist } from '../db.js';
import { activeClients, archivedClients, getClient, cleanUp } from '../model.js';
import { useData, toast, confirmAction } from '../ui.js';
import { clientName, fmtDateShort, dateKey } from '../util.js';
import { exportBackup, importBackupFlow, daysSinceBackup } from '../backup.js';
import { turnPasscodeOff, turnPasscodeOn, changePasscode } from '../security.js';

const AUTO = [[0, 'Immediately'], [1, 'After 1 minute'], [5, 'After 5 minutes'], [15, 'After 15 minutes']];
const KEEP = [[30, '30 days'], [90, '90 days'], [365, '365 days']];

export default (props, ctx) => {
  const { $h, $update, $onMounted, $el, $f7 } = ctx;
  useData(ctx);
  let pickedId = null;
  let newReason = '';
  let persisted = null;

  $onMounted(async () => { persisted = await isPersisted(); $update(); });
  $f7.on('tabShow', async (el) => { if (el.id === 'view-settings') { persisted = await isPersisted(); $update(); } });

  const client = () => {
    const list = activeClients();
    return getClient(pickedId) && !getClient(pickedId).archived ? getClient(pickedId) : list.slice().sort((a, b) => a.firstName.localeCompare(b.firstName))[0];
  };

  const pick = (e) => { pickedId = e.target.value; $update(); };

  const addReason = async () => {
    const c = client();
    const t = newReason.trim().slice(0, 40);
    if (!c || !t) return;
    if ((c.reasons || []).some((r) => r.toLowerCase() === t.toLowerCase())) { toast('Already a preset'); return; }
    await put('clients', { ...c, reasons: [...(c.reasons || []), t] });
    newReason = ''; $update();
    toast('Reason added');
  };
  const onReasonInput = (e) => { newReason = e.target.value; };
  const onReasonKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); addReason(); } };

  // Deleting a preset never changes past records (they keep the text they were saved with).
  const delReason = async (r) => {
    const c = client();
    const ok = await confirmAction({ label: `Delete the preset “${r}”? Past records keep it.`, button: 'Delete Preset' });
    if (!ok) return;
    await put('clients', { ...c, reasons: c.reasons.filter((x) => x !== r) });
    toast('Preset deleted');
  };

  const onSortReasons = async () => {
    const c = client();
    const lis = $el.value.find('.reasons-list li[data-reason]');
    const order = [];
    lis.each((li) => order.push(li.dataset.reason));
    await put('clients', { ...c, reasons: order });
    ctx.$f7router.refreshPage();
  };

  const setText = (k) => async (e) => { await setSetting(k, e.target.value.slice(0, 40)); };
  const toggle = (k) => async () => { await setSetting(k, !S.settings[k]); toast('Setting saved'); };
  const setAuto = async (e) => { await setSetting('autoLock', Number(e.target.value)); toast('Setting saved'); };
  const setKeep = async (e) => {
    const days = Number(e.target.value);
    await setSetting('keepDays', days);
    const n = await cleanUp(days);
    toast(n ? `Setting saved. ${n} older ${n === 1 ? 'note' : 'notes'} deleted.` : 'Setting saved');
  };

  const passOn = async () => { if (await turnPasscodeOn()) toast('Passcode on'); };
  const passOff = async () => { if (await turnPasscodeOff()) toast('Passcode off'); };
  const passChange = async () => { if (await changePasscode()) toast('Passcode changed'); };

  const doExport = () => exportBackup();
  const doImport = async () => { if (await importBackupFlow()) setTimeout(() => location.reload(), 600); };

  const protect = async () => {
    const ok = await requestPersist();
    persisted = ok; $update();
    toast(ok ? 'Storage is protected' : 'Add the app to your Home Screen, then try again');
  };

  return () => {
    const s = S.settings;
    const c = client();
    const clients = activeClients().slice().sort((a, b) => a.firstName.localeCompare(b.firstName));
    const days = daysSinceBackup();
    const arch = archivedClients().length;
    const sel = (val, opts, onChange, label) => $h`<select @change=${onChange} aria-label=${label}>${opts.map(([v, l]) => $h`<option value=${String(v)} selected=${Number(val) === v}>${l}</option>`)}</select>`;
    const toggleRow = (title, key) => $h`
      <li class="item-content">
        <div class="item-inner">
          <div class="item-title">${title}</div>
          <div class="item-after"><label class="toggle"><input type="checkbox" checked=${!!s[key]} @change=${toggle(key)} aria-label=${title} /><span class="toggle-icon"></span></label></div>
        </div>
      </li>`;

    return $h`
<div class="page" data-name="settings">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="title">Settings</div>
      <div class="title-large"><div class="title-large-text">Settings</div></div>
    </div>
  </div>
  <div class="page-content">

    <div class="block-title">Preset reasons${c ? ` · ${clientName(c)}` : ''}</div>
    ${!c ? $h`<div class="block"><p class="text-color-gray">Add a client to set up their preset reasons.</p></div>` : $h`
      <div>
        ${clients.length > 1 ? $h`
          <div class="list list-strong inset list-dividers">
            <ul><li class="item-content inline-pick">
              <div class="item-inner"><div class="item-title">Client</div><div class="item-after val">${clientName(c)} ›</div></div>
              <select @change=${pick} aria-label="Client">${clients.map((x) => $h`<option value=${x.id} selected=${x.id === c.id}>${clientName(x)}</option>`)}</select>
            </li></ul>
          </div>` : ''}
        <div class="list list-strong inset list-dividers sortable sortable-enabled reasons-list edit-list">
          <ul @sortable:sort=${onSortReasons}>
            ${(c.reasons || []).map((r) => $h`
              <li data-reason=${r} key=${c.id + r}>
                <div class="item-content">
                  <div class="item-media"><a class="del-hit" @click=${() => delReason(r)} aria-label=${`Delete ${r}`}><span class="del-ctl">−</span></a></div>
                  <div class="item-inner"><div class="item-title">${r}</div></div>
                </div>
                <div class="sortable-handler" aria-label="Drag to reorder"></div>
              </li>`)}
            <li class="no-sorting">
              <div class="item-content item-input reason-input">
                <div class="item-media"><a class="del-hit" @click=${addReason} aria-label="Add reason"><span class="add-ctl">+</span></a></div>
                <div class="item-inner"><div class="item-input-wrap"><input type="text" maxlength="40" placeholder="Add a reason" value=${newReason} @input=${onReasonInput} @keydown=${onReasonKey} enterkeyhint="done" /></div></div>
              </div>
            </li>
          </ul>
        </div>
        <div class="footnote">These appear as chips when a task is marked Not done. Drag to reorder.</div>
      </div>`}

    <div class="block-title">Case notes</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li class="item-content item-input item-input-inline">
          <div class="item-inner">
            <div class="item-title item-label">Your name</div>
            <div class="item-input-wrap"><input type="text" maxlength="40" placeholder="Shown as Support worker" value=${s.workerName || ''} @change=${setText('workerName')} autocomplete="name" /></div>
          </div>
        </li>
        ${toggleRow('Include times in notes', 'includeTimes')}
        ${toggleRow('Ask for prompt count', 'askPrompts')}
      </ul>
    </div>
    <div class="footnote">"Ask for prompt count" switches the prompts question off for every task at once.</div>

    <div class="block-title">Privacy</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li class="item-content">
          <div class="item-inner"><div class="item-title">App passcode</div><div class="item-after">${s.passcode ? 'On' : 'Off'}</div></div>
        </li>
        ${s.passcode ? $h`
          <li><a class="item-link item-content" @click=${passChange}><div class="item-inner"><div class="item-title tint">Change Passcode</div></div></a></li>
          <li><a class="item-link item-content" @click=${passOff}><div class="item-inner"><div class="item-title red">Turn Passcode Off</div></div></a></li>
        ` : $h`<li><a class="item-link item-content" @click=${passOn}><div class="item-inner"><div class="item-title tint">Turn Passcode On</div></div></a></li>`}
        <li class="item-content inline-pick">
          <div class="item-inner"><div class="item-title">Auto-lock</div><div class="item-after val">${(AUTO.find(([v]) => v === Number(s.autoLock)) || AUTO[2])[1]} ›</div></div>
          ${sel(s.autoLock, AUTO, setAuto, 'Auto-lock')}
        </li>
        <li class="item-content inline-pick">
          <div class="item-inner"><div class="item-title">Keep notes for</div><div class="item-after val">${(KEEP.find(([v]) => v === Number(s.keepDays)) || KEEP[1])[1]} ›</div></div>
          ${sel(s.keepDays, KEEP, setKeep, 'Keep notes for')}
        </li>
      </ul>
    </div>
    <div class="footnote">Saved notes and shift records older than this are deleted automatically when the app opens. Your clients and tasks are kept.</div>

    <div class="block-title">Backup</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li><a class="item-link item-content" @click=${doExport}><div class="item-inner"><div class="item-title tint">Export Backup</div><div class="item-after">${days == null ? 'Never' : days === 0 ? 'Today' : fmtDateShort(dateKey(new Date(s.lastBackup)))}</div></div></a></li>
        <li><a class="item-link item-content" @click=${doImport}><div class="item-inner"><div class="item-title tint">Import Backup</div></div></a></li>
      </ul>
    </div>
    <div class="footnote">Makes one locked file with your clients, tasks, shifts and notes. Save it to Files or AirDrop it to yourself.</div>

    <div class="block-title">Data</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li><a class="item-link item-content" @click=${protect}>
          <div class="item-inner"><div class="item-title">Storage</div><div class="item-after">${persisted == null ? '…' : persisted ? $h`<span class="status-ok">Protected</span>` : $h`<span class="status-bad">Not protected</span>`}</div></div>
        </a></li>
        <li><a class="item-link item-content" href="/settings/archived/"><div class="item-inner"><div class="item-title">Archived clients</div><div class="item-after">${arch}</div></div></a></li>
      </ul>
    </div>
    <div class="footnote">Everything stays on this iPhone. Nothing is sent anywhere unless you tap Copy, Share or Export Backup. "Protected" means iOS has agreed not to clear the app's data; adding the app to your Home Screen helps.</div>

    <div class="block" style="margin-top:28px">
      <p class="text-color-gray" style="font-size:13px;line-height:1.45;text-align:center">Shift Checklist · version 1<br />This app helps write the note. It isn't the official record. Check with your organisation before putting real client details in.</p>
    </div>
  </div>
</div>`;
  };
};
