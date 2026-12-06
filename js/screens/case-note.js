// Screen 10 · Case note for one day. Opens to read; the pencil turns it into a text box that saves as
// you type. It follows the records until you edit it yourself (spec section 05 "When the note changes").
import { put } from '../db.js';
import { getShift, getClient, counts, noteForShift } from '../model.js';
import { syncDraft, generateNote } from '../notes.js';
import { toast, copyText, shareText, icon, barIcon } from '../ui.js';
import { fmtDateShort, shiftRange, clientName } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7router, $update, $onMounted, $el } = ctx;
  const shiftId = $f7route.params.shiftId;
  let text = '';
  let changed = false;
  let ready = false;
  let editing = false;

  $onMounted(async () => {
    const shift = getShift(shiftId);
    if (!shift) { ready = true; $update(); return; }
    const r = await syncDraft(shift);
    text = r.note.draftText;
    changed = r.changed;
    ready = true;
    $update();
  });

  const textarea = () => $el.value.find('textarea')[0] || $el.value.find('.note-read')[0];

  // Typing in the note marks it as edited, so the app never overwrites it without asking.
  const onInput = async (e) => {
    text = e.target.value;
    const n = noteForShift(shiftId);
    if (n) await put('notes', { ...n, draftText: text, draftEdited: true, updatedAt: new Date().toISOString() });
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

  const startEdit = () => { editing = true; $update(); setTimeout(() => { const t = textarea(); if (t && t.focus) t.focus(); }, 350); };
  const doneEdit = () => { editing = false; $update(); toast('Note saved'); };

  const copy = () => copyText(text, textarea());
  const share = () => shareText(text, 'Case note', textarea());

  return () => {
    const shift = getShift(shiftId);
    const nav = $h`
      <div class="navbar">
        <div class="navbar-bg"></div>
        <div class="navbar-inner">
          <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>
          <div class="title">Case Note</div>
          ${editing ? $h`<div class="right confirm">${barIcon($h, 'check', 'Done', doneEdit)}</div>` : $h`<div class="right">
            <a class="link icon-only" @click=${copy} aria-label="Copy">${icon($h, 'copy')}</a>
            <a class="link icon-only" @click=${share} aria-label="Share">${icon($h, 'share')}</a>
            ${shift ? barIcon($h, 'pencil', 'Edit note', startEdit) : ''}
          </div>`}
        </div>
      </div>`;
    if (!shift) {
      return $h`<div class="page">${nav}<div class="page-content"><div class="empty"><h3>Note not found</h3></div></div></div>`;
    }
    const client = getClient(shift.clientId);
    const c = counts(shift.clientId, shift);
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

    ${editing ? $h`
    <div class="list list-strong inset note-area" style="margin-top:16px">
      <ul><li class="item-content item-input"><div class="item-inner"><div class="item-input-wrap">
        <textarea value=${text} @input=${onInput} aria-label="Case note" disabled=${!ready}></textarea>
      </div></div></li></ul>
    </div>` : $h`<div class="note-read" style="margin-top:16px" aria-label="Case note">${ready ? text : ''}</div>`}
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
