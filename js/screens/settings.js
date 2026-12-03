// Screen 12 · Settings (spec rules R12.1–R12.5, section 07)
import { S, setSetting, isPersisted, requestPersist } from '../db.js';
import { archivedClients, cleanUp } from '../model.js';
import { useData, toast, confirmAction } from '../ui.js';
import { exportRecordsFlow } from '../export.js';
import { fmtDateShort, dateKey } from '../util.js';
import { exportBackup, importBackupFlow, daysSinceBackup } from '../backup.js';

const KEEP = [[0, 'Forever'], [30, '30 days'], [90, '90 days'], [365, '365 days']];

export default (props, ctx) => {
  const { $h, $update, $onMounted, $el, $f7 } = ctx;
  useData(ctx);
  let persisted = null;

  $onMounted(async () => { persisted = await isPersisted(); $update(); });
  $f7.on('tabShow', async (el) => { if (el.id === 'view-settings') { persisted = await isPersisted(); $update(); } });

  const setText = (k) => async (e) => { await setSetting(k, e.target.value.slice(0, 40)); };
  const toggle = (k) => async () => { await setSetting(k, !S.settings[k]); toast('Setting saved'); };
  const setKeep = async (e) => {
    const days = Number(e.target.value);
    if (days > 0) {
      const ok = await confirmAction({ label: `Delete history older than ${days} days, now and from now on? This can't be undone.`, button: `Keep ${days} Days` });
      if (!ok) { $update(); return; }
    }
    await setSetting('keepDays', days);
    const n = days > 0 ? await cleanUp(days) : 0;
    toast(n ? `Setting saved. ${n} older ${n === 1 ? 'day' : 'days'} deleted.` : 'Setting saved');
  };

  const doExport = () => exportBackup();
  const doImport = async () => { if (await importBackupFlow()) setTimeout(() => location.reload(), 600); };

  const protect = async () => {
    const ok = await requestPersist();
    persisted = ok; $update();
    toast(ok ? 'Storage is protected' : 'Add the app to your Home Screen, then try again');
  };

  return () => {
    const s = S.settings;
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

    <div class="block-title">History</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li class="item-content inline-pick">
          <div class="item-inner"><div class="item-title">Keep history for</div><div class="item-after val">${(KEEP.find(([v]) => v === Number(s.keepDays)) || KEEP[0])[1]} ›</div></div>
          ${sel(s.keepDays, KEEP, setKeep, 'Keep history for')}
        </li>
      </ul>
    </div>

    <div class="block-title">Export</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li><a class="item-link item-content" @click=${exportRecordsFlow}><div class="item-inner"><div class="item-title tint">Export Records</div><div class="item-after">PDF or spreadsheet</div></div></a></li>
      </ul>
    </div>

    <div class="block-title">Backup</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li><a class="item-link item-content" @click=${doExport}><div class="item-inner"><div class="item-title tint">Export Backup</div><div class="item-after">${days == null ? 'Never' : days === 0 ? 'Today' : fmtDateShort(dateKey(new Date(s.lastBackup)))}</div></div></a></li>
        <li><a class="item-link item-content" @click=${doImport}><div class="item-inner"><div class="item-title tint">Import Backup</div></div></a></li>
      </ul>
    </div>

    <div class="block-title">Data</div>
    <div class="list list-strong inset list-dividers">
      <ul>
        <li><a class="item-link item-content" @click=${protect}>
          <div class="item-inner"><div class="item-title">Storage</div><div class="item-after">${persisted == null ? '…' : persisted ? $h`<span class="status-ok">Protected</span>` : $h`<span class="status-bad">Not protected</span>`}</div></div>
        </a></li>
        <li><a class="item-link item-content" href="/settings/archived/"><div class="item-inner"><div class="item-title">Archived clients</div><div class="item-after">${arch}</div></div></a></li>
      </ul>
    </div>

    <div class="block" style="margin-top:28px">
      <p class="text-color-gray" style="font-size:13px;text-align:center">Shift Checklist · version 1</p>
    </div>
  </div>
</div>`;
  };
};
