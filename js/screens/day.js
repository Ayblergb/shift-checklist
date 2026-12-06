// A saved day, read-only: what happened with each task and the case note.
// History opens this first. The pencil opens that day's checklist for changes.
import { getShift, getClient, groupTasks, entryMap, counts, isComplete, noteForShift } from '../model.js';
import { generateNote } from '../notes.js';
import { useData, icon, barIcon } from '../ui.js';
import { clientName, fmtDateLong, shiftRange, today } from '../util.js';
import { entrySummary } from './overview.js';

export default (props, ctx) => {
  const { $h, $f7route } = ctx;
  useData(ctx);
  const shiftId = $f7route.params.shiftId;

  return () => {
    const shift = getShift(shiftId);
    const back = $h`<div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>`;
    if (!shift) {
      return $h`<div class="page"><div class="navbar"><div class="navbar-bg"></div><div class="navbar-inner">${back}<div class="title">Day</div></div></div><div class="page-content"><div class="empty"><h3>This day was deleted</h3></div></div></div>`;
    }
    const client = getClient(shift.clientId);
    const name = clientName(client);
    const groups = groupTasks(shift.clientId, shift);
    const m = entryMap(shift.id);
    const c = counts(shift.clientId, shift);
    const note = noteForShift(shift.id);
    const noteText = (note && note.draftText) || generateNote(shift);
    const editHref = `/client/${shift.clientId}/${shift.date === today() ? '' : `?date=${shift.date}`}`;

    const row = (t) => {
      const e = m[t.id];
      const status = !e ? 'todo' : e.outcome === 'done' ? 'done' : 'not';
      const badge = { todo: 'Not recorded', done: 'Done', not: 'Not done' }[status];
      return $h`
        <li class="item-content" key=${t.id}>
          <div class="item-media"><span class="status-dot s-${status}" aria-hidden="true">${status === 'done' ? icon($h, 'check') : status === 'not' ? icon($h, 'cross') : ''}</span></div>
          <div class="item-inner">
            <div class="item-title-row">
              <div class="item-title">${e ? e.taskName : t.name}</div>
              <div class="item-after"><span class="badge b-${status}">${badge}</span></div>
            </div>
            ${e && entrySummary(e) !== 'Note added' ? $h`<div class="item-subtitle sum">${entrySummary(e)}</div>` : ''}
            ${e && e.note ? $h`<div class="item-text day-note">${e.note}</div>` : ''}
          </div>
        </li>`;
    };

    return $h`
<div class="page" data-name="day">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      ${back}
      <div class="title">${name}</div>
      <div class="right">${barIcon($h, 'pencil', 'Edit this day', null, { href: editHref })}</div>
      <div class="title-large"><div class="title-large-text">${name}</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="nav-sub">
      <span>${fmtDateLong(shift.date)}${shiftRange(shift.start, shift.end) ? ` · ${shiftRange(shift.start, shift.end)}` : ''}</span>
      ${isComplete(shift) ? $h`<span class="done-pill">✓ Complete</span>` : ''}
    </div>
    <div class="pills" style="margin-top:10px">
      <span class="p-done">${c.done} done</span>
      <span class="p-not">${c.notDone} not done</span>
      ${c.todo ? $h`<span>${c.todo} not recorded</span>` : ''}
    </div>

    ${groups.map((g) => $h`
      <div key=${'g' + g.cat.id}>
        <div class="block-title cat-title"><span>${g.cat.name}</span></div>
        <div class="list list-strong inset list-dividers media-list day-view-list">
          <ul>${g.tasks.map(row)}</ul>
        </div>
      </div>`)}

    <div class="block-title">Case note</div>
    <div class="note-read">${noteText}</div>
    <div style="height:32px"></div>
  </div>
</div>`;
  };
};
