// Screen 10 · Case note (spec rules R10.1–R10.6, section 05 "When the note changes")
import { put } from '../db.js';
import { getShift, getClient, counts, noteForShift } from '../model.js';
import { syncDraft, generateNote, saveToHistory } from '../notes.js';
import { toast, copyText, shareText, icon } from '../ui.js';
import { fmtDateShort, shiftRange, clientName } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7router, $update, $onMounted, $el } = ctx;
  const shiftId = $f7route.params.shiftId;
  let text = '';
  let changed = false;
  let ready = false;

  $onMounted(async () => {
    const shift = getShift(shiftId);
    if (!shift) { ready = true; $update(); return; }
    if (shift.status === 'finished') {
      const n = noteForShift(shiftId);
      text = (n && n.savedText) || generateNote(shift);
    } else {
      const r = await syncDraft(shift);
      text = r.note.draftText;
      changed = r.changed;
    }
    ready = true;
    $update();
  });

  const textarea = () => $el.value.find('textarea')[0] || $el.value.find('.note-read')[0];

  // Typing in the note marks it as edited, so the app never overwrites it without asking.
  const onInput = async (e) => {
    text = e.target.value;
    const n = noteForShift(shiftId);
    if (n) await put('notes', { ...n, draftText: text, draftEdited: true });
  };

  const rewrite = async () => {
    const shift = getShift(shiftId);
    const gen = generateNote(shift);
    const n = noteForShift(shiftId);
    await put('notes', { ...n, draftText: gen, draftGenerated: gen, draftEdited: false });
    text = gen; changed = false; $update();
    toast('Note rewritten');
  };
  const keep = async () => {
    const shift = getShift(shiftId);
    const n = noteForShift(shiftId);
    await put('notes', { ...n, draftGenerated: generateNote(shift) });
    changed = false; $update();
  };

  const copy = () => copyText(text, textarea());
  const share = () => shareText(text, 'Case note', textarea());

  const save = async () => {
    const shift = getShift(shiftId);
    await saveToHistory(shift, text);
    $f7router.navigate(`/client/${shift.clientId}/history/`, { reloadCurrent: true });
    toast('Saved to history');
  };

  return () => {
    const shift = getShift(shiftId);
    const nav = $h`
      <div class="navbar">
        <div class="navbar-bg"></div>
        <div class="navbar-inner">
          <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>
          <div class="title">Case Note</div>
          <div class="right">
            <a class="link icon-only" @click=${copy} aria-label="Copy">${icon($h, 'copy')}</a>
            <a class="link icon-only" @click=${share} aria-label="Share">${icon($h, 'share')}</a>
          </div>
        </div>
      </div>`;
    if (!shift) {
      return $h`<div class="page">${nav}<div class="page-content"><div class="empty"><h3>Note not found</h3><p>This shift may have been deleted.</p></div></div></div>`;
    }
    const client = getClient(shift.clientId);
    const c = counts(shift.clientId, shift);
    const finished = shift.status === 'finished';
    return $h`
<div class="page" data-name="case-note">
  ${nav}
  <div class="page-content">
    <div class="block-title" style="margin-top:20px">${clientName(client)} · ${fmtDateShort(shift.date)} · ${shiftRange(shift.start, shift.end)}</div>
    <div class="pills">
      <span class="p-done">${c.done} done</span>
      <span class="p-not">${c.notDone} not done</span>
      <span>${c.todo} not recorded</span>
    </div>

    ${changed ? $h`
      <div class="banner warn" role="status">
        <div><b>Records changed since this note was written.</b></div>
        <div class="btns">
          <a class="button button-fill button-small" @click=${rewrite}>Rewrite Note</a>
          <a class="button button-tonal button-small" @click=${keep}>Keep My Edits</a>
        </div>
      </div>` : ''}

    ${finished ? $h`
      <div>
        <div class="block-title">Saved note</div>
        <div class="note-read">${text}</div>
        <div class="hint">This shift is finished. To change it, go back and tap the green banner, then Reopen Shift.</div>
      </div>
    ` : $h`
      <div>
        <div class="block-title">Generated note · edit before saving</div>
        <div class="list list-strong inset note-area">
          <ul><li class="item-content item-input"><div class="item-inner"><div class="item-input-wrap">
            <textarea value=${text} @input=${onInput} aria-label="Case note" disabled=${!ready}></textarea>
          </div></div></li></ul>
        </div>
        <div class="hint">Written from fixed templates, not AI. Nothing leaves the phone until you copy or share it.</div>
        <div class="block finish"><a class="button button-fill button-large" @click=${save}>Save to History</a></div>
      </div>
    `}
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
