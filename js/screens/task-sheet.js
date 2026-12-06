// Screens 04 and 05 · Task detail sheet, Done and Not done (spec rules R04, R05)
// A task that already has a record opens read-only first; the pencil switches the sheet to editing.
import { S, put } from '../db.js';
import { getClient, shiftState, shiftTasks, entryMap, ensureShift, saveEntry, clearEntry, bumpReason, sortedReasons } from '../model.js';
import { toast, confirmAction, confirmDiscard, barIcon } from '../ui.js';
import { today, fmtTime, plural } from '../util.js';

const WHO = { independent: 'Independent', assisted: 'Assisted', worker: 'Worker did it' };

export default (props, ctx) => {
  const { $h, $f7route, $f7, $el, $update, $onMounted, $onUpdated } = ctx;
  const clientId = $f7route.params.id;
  const taskId = $f7route.params.taskId;
  const mode = $f7route.query && $f7route.query.mode;
  const date = ($f7route.query && $f7route.query.date) || today();

  const client0 = getClient(clientId);
  const st = shiftState(clientId, date);
  const task = shiftTasks(clientId, st.shift).find((t) => t.id === taskId) || { id: taskId, name: 'Task', asks: { who: true, prompts: true, time: true } };
  const existing = entryMap(st.shift && st.shift.id)[taskId] || null;

  const f = existing
    ? { outcome: existing.outcome, who: existing.who || '', prompts: existing.prompts || 0, time: existing.time || '', reason: existing.reason || '', note: existing.note || '' }
    : { outcome: 'done', who: '', prompts: 0, time: '', reason: '', note: '' };
  if (mode === 'not') f.outcome = 'not_done';
  const initial = JSON.stringify(f);
  // View first when there is a saved record to look at (and the sheet wasn't opened by a swipe).
  let viewing = !!existing && !mode;

  const asks = task.asks || { who: true, prompts: true, time: true };
  const asksWho = !!asks.who;
  const asksPrompts = !!asks.prompts && S.settings.askPrompts !== false;
  const asksTime = !!asks.time;

  const dirty = () => JSON.stringify(f) !== initial;
  // Save needs Who did it (when asked) for Done; a chip or a 3+ character note for Not done.
  const valid = () => (f.outcome === 'done' ? (!asksWho || !!f.who) : (!!f.reason || f.note.trim().length >= 3));

  let sheet = null;
  const syncSwipe = () => { if (sheet) sheet.params.swipeToClose = viewing || !dirty(); };
  $onMounted(() => {
    sheet = $f7.sheet.get($el.value);
    if (sheet && sheet.backdropEl) {
      sheet.backdropEl.addEventListener('click', () => cancel());
    }
    syncSwipe();
  });
  $onUpdated(syncSwipe);

  const close = () => { if (sheet) sheet.close(); else $f7.sheet.close(); };
  const cancel = async () => {
    if (viewing) { close(); return; }
    if (dirty() && !(await confirmDiscard())) return;
    // Opened from the view: go back to it with the saved values.
    if (existing && !mode) { Object.assign(f, JSON.parse(initial)); viewing = true; $update(); return; }
    close();
  };
  const startEdit = () => { viewing = false; $update(); };

  const save = async () => {
    if (!valid()) return;
    const client = getClient(clientId);
    const shift = await ensureShift(client, date);
    await saveEntry(shift, task, {
      outcome: f.outcome,
      who: f.outcome === 'done' && asksWho ? f.who : null,
      prompts: f.outcome === 'done' && asksPrompts ? f.prompts : null,
      time: f.outcome === 'done' && asksTime ? f.time : null,
      reason: f.outcome === 'not_done' ? f.reason : '',
      note: f.note,
    });
    if (f.outcome === 'not_done' && f.reason) await bumpReason(getClient(clientId), f.reason);
    close();
    toast('Task saved');
  };

  const clearRecord = async () => {
    const ok = await confirmAction({ label: `Clear the record for “${task.name}”? It goes back to To do.`, button: 'Clear Record' });
    if (!ok) return;
    const s = shiftState(clientId, date).shift;
    if (s) await clearEntry(s, taskId);
    close();
    toast('Record cleared');
  };

  const setOutcome = (o) => { f.outcome = o; $update(); }; // the note is kept when switching
  const setWho = (w) => { f.who = w; $update(); };
  const step = (d) => { f.prompts = Math.max(0, Math.min(20, f.prompts + d)); $update(); };
  const onTime = (e) => { f.time = e.target.value; $update(); };
  const clearTime = () => { f.time = ''; $update(); };
  const chip = (r) => { f.reason = f.reason === r ? '' : r; $update(); };
  const onNote = (e) => {
    const before = [valid(), dirty(), f.note.length >= 400];
    f.note = e.target.value.slice(0, 500);
    const after = [valid(), dirty(), f.note.length >= 400];
    if (before.join() !== after.join() || f.note.length >= 400) $update();
  };

  const saveAsPreset = async () => {
    const t = f.note.trim();
    if (!t) { toast('Type a note first'); return; }
    if (t.length > 40) { toast('Presets can be up to 40 characters'); return; }
    const client = getClient(clientId);
    const list = client.reasons || [];
    if (list.some((r) => r.toLowerCase() === t.toLowerCase())) { toast('Already a preset'); return; }
    await put('clients', { ...client, reasons: [...list, t] });
    f.reason = t;
    f.note = '';
    $update();
    toast('Preset saved');
  };

  // Read-only view of the saved record: plain rows, no controls.
  const viewBody = () => {
    const done = f.outcome === 'done';
    const rows = [['Outcome', $h`<span class="badge ${done ? 'b-done' : 'b-not'}">${done ? 'Done' : 'Not done'}</span>`]];
    if (done) {
      if (asksWho && f.who) rows.push(['Who did it', WHO[f.who] || f.who]);
      if (asksPrompts) rows.push(['Prompts before starting', plural(f.prompts || 0, 'prompt', 'prompts')]);
      if (asksTime && f.time) rows.push(['Time done', fmtTime(f.time)]);
    } else if (f.reason) rows.push(['Reason', f.reason]);
    return $h`
    <div class="sh-body page-content">
      <div class="list list-strong inset list-dividers view-list" style="margin-top:8px">
        <ul>${rows.map(([k, v]) => $h`<li class="item-content"><div class="item-inner"><div class="item-title">${k}</div><div class="item-after">${v}</div></div></li>`)}</ul>
      </div>
      ${f.note.trim() ? $h`<div><div class="block-title">Note</div><div class="note-read">${f.note}</div></div>` : ''}
    </div>`;
  };

  return () => {
    const client = getClient(clientId) || client0;
    const reasons = sortedReasons(client);
    const ok = valid();
    return $h`
<div class="sheet-modal task-sheet" role="dialog" aria-label=${task.name}>
  <div class="sheet-modal-inner">
    <div class="grab" aria-hidden="true"></div>
    <div class="sh-bar">
      ${barIcon($h, 'xmark', viewing ? 'Close' : 'Cancel', cancel, { cls: 'sh-btn cancel' })}
      <div class="title">${task.name}</div>
      ${viewing
        ? barIcon($h, 'pencil', 'Edit', startEdit, { cls: 'sh-btn edit' })
        : barIcon($h, 'check', 'Save', save, { cls: 'sh-btn save', disabled: !ok })}
    </div>
    ${viewing ? viewBody() : $h`<div class="sh-body page-content">
      <div class="block-title">Outcome</div>
      <div class="block" style="margin:0">
        <div class="segmented segmented-strong">
          <button type="button" class="button ${f.outcome === 'done' ? 'button-active' : ''}" @click=${() => setOutcome('done')}>Done</button>
          <button type="button" class="button ${f.outcome === 'not_done' ? 'button-active' : ''}" @click=${() => setOutcome('not_done')}>Not done</button>
          <span class="segmented-highlight"></span>
        </div>
      </div>

      ${f.outcome === 'done' ? $h`
        <div>
          ${asksWho ? $h`
            <div>
              <div class="block-title">Who did it</div>
              <div class="block" style="margin:0">
                <div class="segmented segmented-strong seg-who">
                  ${[['independent', 'Independent'], ['assisted', 'Assisted'], ['worker', 'Worker did it']].map(([k, l]) => $h`<button type="button" class="button ${f.who === k ? 'button-active' : ''}" @click=${() => setWho(k)}>${l}</button>`)}
                  <span class="segmented-highlight"></span>
                </div>
              </div>
            </div>` : ''}
          ${asksPrompts || asksTime ? $h`
            <div>
              <div class="block-title">Details</div>
              <div class="list list-strong inset list-dividers">
                <ul>
                  ${asksPrompts ? $h`
                    <li class="item-content">
                      <div class="item-inner">
                        <div class="item-title">Prompts before starting</div>
                        <div class="item-after">
                          <div class="stepper">
                            <div class="stepper-button-minus ${f.prompts <= 0 ? 'disabled' : ''}" @click=${() => step(-1)} role="button" aria-label="Fewer prompts"></div>
                            <div class="stepper-input-wrap"><input type="text" readonly value=${String(f.prompts)} aria-label="Prompts" /></div>
                            <div class="stepper-button-plus ${f.prompts >= 20 ? 'disabled' : ''}" @click=${() => step(1)} role="button" aria-label="More prompts"></div>
                          </div>
                        </div>
                      </div>
                    </li>` : ''}
                  ${asksTime ? $h`
                    <li class="item-content">
                      <div class="item-inner">
                        <div class="item-title">Time done</div>
                        <div class="item-after time-input">
                          <input type="time" value=${f.time} @change=${onTime} aria-label="Time done" />
                          ${f.time ? $h`<a class="clear-time" @click=${clearTime}>Clear</a>` : ''}
                        </div>
                      </div>
                    </li>` : ''}
                </ul>
              </div>
            </div>` : ''}
        </div>
      ` : $h`
        <div>
          <div class="block-title">Reason</div>
          <div class="chips" role="group" aria-label="Preset reasons">
            ${reasons.length ? reasons.map((r) => $h`<div class="chip ${f.reason === r ? 'on' : ''}" role="button" aria-pressed=${f.reason === r ? 'true' : 'false'} @click=${() => chip(r)}><div class="chip-label">${r}</div></div>`) : $h`<span class="text-color-gray" style="font-size:14px">No presets yet</span>`}
          </div>
        </div>
      `}

      <div class="block-title">Note</div>
      <div class="list list-strong inset textarea-wrap">
        <ul><li class="item-content item-input"><div class="item-inner"><div class="item-input-wrap">
          <textarea maxlength="500" placeholder=${f.outcome === 'not_done' ? 'Add detail, or type a new reason' : 'Anything else worth noting'} value=${f.note} @input=${onNote} aria-label="Note"></textarea>
        </div></div></li></ul>
      </div>
      ${f.note.length >= 400 ? $h`<div class="counter ${f.note.length >= 500 ? 'max' : ''}">${f.note.length}/500</div>` : ''}
      ${f.outcome === 'not_done' ? $h`<div class="link-row"><a class="link" @click=${saveAsPreset}>+ Save note as a preset reason</a></div>` : ''}

      ${existing ? $h`<div class="block" style="margin-top:28px"><a class="button button-large button-tonal color-red" @click=${clearRecord}>Clear Record</a></div>` : ''}
    </div>`}
  </div>
</div>`;
  };
};
