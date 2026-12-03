// A saved case note, read-only, with Copy and Share in the navbar (rule R11.2).
import { S } from '../db.js';
import { getShift, getClient } from '../model.js';
import { copyText, shareText, icon } from '../ui.js';
import { clientName, fmtDateShort, shiftRange, fmtClock } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $el } = ctx;
  const noteId = $f7route.params.noteId;
  const n = () => S.notes.find((x) => x.id === noteId);
  const sel = () => $el.value.find('.note-read')[0];
  const copy = () => copyText((n() || {}).savedText || '', sel());
  const share = () => shareText((n() || {}).savedText || '', 'Case note', sel());

  return () => {
    const note = n();
    const shift = note && getShift(note.shiftId);
    const client = note && getClient(note.clientId);
    return $h`
<div class="page" data-name="saved-note">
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
  </div>
  <div class="page-content">
    ${!note ? $h`<div class="empty"><h3>Note not found</h3><p>It may have been deleted.</p></div>` : $h`
      <div>
        <div class="block-title" style="margin-top:20px">${client ? clientName(client) : ''}${shift ? ` · ${fmtDateShort(shift.date)} · ${shiftRange(shift.start, shift.end)}` : ''}</div>
        <div class="note-read">${note.savedText}</div>
        <div class="hint">Saved ${note.savedAt ? fmtClock(note.savedAt) : ''}${note.updatedAt && note.updatedAt !== note.savedAt ? ` · updated ${fmtClock(note.updatedAt)}` : ''}. Paste it into your organisation's system. This app isn't the official record.</div>
        ${shift && shift.status === 'in_progress' ? $h`<div class="hint warn">This shift was reopened. This note stays as saved until you finish the shift again.</div>` : ''}
      </div>`}
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
