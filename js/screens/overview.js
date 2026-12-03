// Screen 02 · Client overview (spec rules R02.1–R02.9, Shift lifecycle in section 03)
import { put } from '../db.js';
import {
  getClient, getCategory, activeCategories, shiftState, shiftTasks, entryMap, counts, todaysTimes, discardShift,
} from '../model.js';
import { useData, toast, confirmAction, icon } from '../ui.js';
import { clientName, fmtDateShort, fmtTime, fmtClock, shiftRange, today, plural } from '../util.js';
import { swipeDone, finishShift, reopenShift, startAnotherShift } from '../notes.js';

const WHO = { independent: 'Independent', assisted: 'Assisted', worker: 'Worker did it' };

export function entrySummary(e) {
  if (!e) return 'To do';
  if (e.outcome === 'done') {
    const parts = [];
    if (e.who) parts.push(WHO[e.who]);
    if (e.prompts != null) parts.push(plural(e.prompts, 'prompt', 'prompts'));
    if (e.time) parts.push(fmtTime(e.time));
    return parts.length ? parts.join(' · ') : 'Done';
  }
  if (e.reason) return `Reason: ${e.reason}`;
  return 'Note added';
}

/** Tasks grouped by category, in list order. Removed tasks keep their old category. */
export function groupTasks(clientId, shift) {
  const tasks = shiftTasks(clientId, shift);
  const cats = activeCategories(clientId).slice();
  const seen = new Set(cats.map((c) => c.id));
  tasks.forEach((t) => {
    if (!seen.has(t.categoryId)) {
      const c = getCategory(t.categoryId);
      cats.push(c || { id: t.categoryId, name: 'Other', order: 9999 });
      seen.add(t.categoryId);
    }
  });
  return cats.map((c) => ({ cat: c, tasks: tasks.filter((t) => t.categoryId === c.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) }))
    .filter((g) => g.tasks.length > 0);
}

export default (props, ctx) => {
  const { $h, $f7route, $f7router, $f7, $update } = ctx;
  useData(ctx);
  const clientId = props.clientId || $f7route.params.id;
  const isRoot = !!props.isRoot;
  let filter = 'all';

  const setFilter = (f) => { filter = f; $update(); };

  const openTask = (taskId, mode) => {
    const st = shiftState(clientId);
    if (st.locked) { toast('This shift is finished. Reopen it to make changes.'); return; }
    $f7router.navigate(`/client/${clientId}/task/${taskId}/${mode ? `?mode=${mode}` : ''}`);
  };

  // Tapping the times opens a picker for start and end (R02.1).
  const editTimes = () => {
    const client = getClient(clientId);
    const st = shiftState(clientId);
    const cur = st.shift ? { start: st.shift.start, end: st.shift.end } : todaysTimes(client);
    $f7.dialog.create({
      title: 'Shift times',
      text: st.shift ? 'For this shift.' : 'For today. Your usual times stay the same.',
      content: `<div class="list list-strong inset list-dividers time-dialog" style="margin:12px 0 0"><ul>
        <li class="item-content"><div class="item-inner"><div class="item-title">Starts</div><div class="item-after time-input"><input type="time" name="start" value="${cur.start || ''}"></div></div></li>
        <li class="item-content"><div class="item-inner"><div class="item-title">Ends</div><div class="item-after time-input"><input type="time" name="end" value="${cur.end || ''}"></div></div></li>
      </ul></div>`,
      buttons: [
        { text: 'Cancel' },
        {
          text: 'Save', bold: true,
          onClick: async (d) => {
            const start = d.$el.find('input[name=start]').val();
            const end = d.$el.find('input[name=end]').val();
            if (st.shift && !st.locked) await put('shifts', { ...st.shift, start, end });
            else await put('clients', { ...getClient(clientId), timesOverride: { date: today(), start, end } });
            toast('Shift times saved');
          },
        },
      ],
      destroyOnClose: true,
    }).open();
  };

  const finishedActions = (shift) => {
    const sheet = $f7.actions.create({
      buttons: [
        [
          { text: `Shift finished at ${fmtClock(shift.finishedAt)}`, label: true },
          { text: 'View Case Note', onClick: () => $f7router.navigate(`/note/${shift.id}/`) },
          { text: 'Reopen Shift', onClick: () => reopenShift(shift) },
          { text: 'Start Another Shift', onClick: () => startAnotherShift(getClient(clientId)) },
        ],
        [{ text: 'Cancel', bold: true }],
      ],
      on: { closed: (a) => a.destroy() },
    });
    sheet.open();
  };

  const discardStale = async (shift) => {
    const ok = await confirmAction({ label: `Discard the shift on ${fmtDateShort(shift.date)}? Its records will be deleted.`, button: 'Discard Shift' });
    if (!ok) return;
    await discardShift(shift);
    toast('Shift discarded');
  };

  const onFinish = () => finishShift(getClient(clientId), $f7router);

  // Swipe right: Done. Swipe left: Not done opens the sheet (R03).
  const onSwipeDone = (task) => swipeDone(getClient(clientId), task);
  const onSwipeNot = (task) => openTask(task.id, 'not');

  return () => {
    const client = getClient(clientId);
    if (!client) {
      return $h`<div class="page"><div class="navbar"><div class="navbar-bg"></div><div class="navbar-inner">${isRoot ? '' : $h`<div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>`}<div class="title">Client</div></div></div><div class="page-content"><div class="empty"><h3>Client not found</h3><p>They may have been archived.</p></div></div></div>`;
    }
    const st = shiftState(clientId);
    const { shift, locked, stale } = st;
    const groups = groupTasks(clientId, shift);
    const m = entryMap(shift && shift.id);
    const c = counts(clientId, shift);
    const recorded = c.done + c.notDone;
    const times = shift ? { start: shift.start, end: shift.end } : todaysTimes(client);
    const dateLabel = fmtDateShort(shift ? shift.date : today());
    const name = clientName(client);

    const visible = groups.map((g) => ({
      ...g,
      shown: g.tasks.filter((t) => filter === 'all' || (filter === 'todo' && !m[t.id]) || (filter === 'done' && m[t.id])),
    })).filter((g) => g.shown.length);

    const row = (t) => {
      const e = m[t.id];
      const status = !e ? 'todo' : e.outcome === 'done' ? 'done' : 'not';
      const badge = { todo: 'To do', done: 'Done', not: 'Not done' }[status];
      const inner = $h`
        <div class="item-media"><span class="status-dot s-${status}" aria-hidden="true">${status === 'done' ? icon($h, 'check') : status === 'not' ? icon($h, 'cross') : ''}</span></div>
        <div class="item-inner">
          <div class="item-title-row">
            <div class="item-title">${t.name}${t.removed ? $h`<span class="badge b-removed">Removed</span>` : ''}</div>
            <div class="item-after"><span class="badge b-${status}">${badge}</span></div>
          </div>
          <div class="item-subtitle sum">${entrySummary(e)}</div>
        </div>`;
      if (locked) {
        return $h`<li key=${t.id}><a class="item-link item-content" @click=${() => openTask(t.id)}>${inner}</a></li>`;
      }
      return $h`
        <li class="swipeout" key=${t.id} data-task=${t.id}>
          <div class="swipeout-content"><a class="item-link item-content" @click=${() => openTask(t.id)}>${inner}</a></div>
          <div class="swipeout-actions-left">
            <a class="sw-done swipeout-overswipe swipeout-close" @click=${() => onSwipeDone(t)}>✓ Done</a>
          </div>
          <div class="swipeout-actions-right">
            <a class="sw-not swipeout-overswipe swipeout-close" @click=${() => onSwipeNot(t)}>Not done ✕</a>
          </div>
        </li>`;
    };

    return $h`
<div class="page" data-name="overview">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      ${isRoot ? '' : $h`<div class="left"><a class="link back"><i class="icon icon-back"></i><span>Clients</span></a></div>`}
      <div class="title">${name}</div>
      <div class="right"><a class="link" href=${`/client/${clientId}/edit/`}>Edit</a></div>
      <div class="title-large"><div class="title-large-text">${name}</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="nav-sub">
      <span>${dateLabel} ·</span>
      ${locked ? $h`<span>${shiftRange(times.start, times.end) || 'No times set'}</span>` : $h`<a class="times" @click=${editTimes} aria-label="Change shift times">${shiftRange(times.start, times.end) || 'Set times'}</a>`}
    </div>

    ${stale ? $h`
      <div class="banner warn" role="status">
        <div>Shift on <b>${fmtDateShort(stale.date)}</b> wasn't finished.</div>
        <div class="btns">
          <a class="button button-fill button-small" href=${`/note/${stale.id}/`}>Finish Now</a>
          <a class="button button-tonal button-small color-red" @click=${() => discardStale(stale)}>Discard</a>
        </div>
      </div>` : ''}

    ${locked ? $h`
      <div class="banner ok tap" @click=${() => finishedActions(shift)} role="button">
        <div class="row"><div>Shift finished at <b>${fmtClock(shift.finishedAt)}</b> · View case note</div><span class="chev">›</span></div>
      </div>` : ''}

    ${groups.length === 0 ? $h`
      <div class="empty">
        <div class="big">${icon($h, 'clip')}</div>
        <h3>No tasks yet</h3>
        <p>Add a category and a few tasks so you know what to do on shift.</p>
        <a class="button button-tonal" href=${`/client/${clientId}/task-form/`}>Add First Task</a>
      </div>
    ` : $h`
      <div>
        <div class="progress-card" role="group" aria-label="Progress">
          <div class="top"><b>${recorded} of ${c.total} recorded</b><span>${c.done} done · ${c.notDone} not done</span></div>
          <div class="pbar"><i style=${`width:${(c.done / c.total) * 100}%`}></i><i class="n" style=${`width:${(c.notDone / c.total) * 100}%`}></i></div>
        </div>

        <div class="seg-wrap">
          <div class="segmented segmented-strong" role="tablist">
            ${[['all', 'All'], ['todo', 'To do'], ['done', 'Recorded']].map(([k, l]) => $h`<button type="button" role="tab" aria-selected=${filter === k ? 'true' : 'false'} class="button ${filter === k ? 'button-active' : ''}" @click=${() => setFilter(k)}>${l}</button>`)}
            <span class="segmented-highlight"></span>
          </div>
        </div>

        ${visible.length === 0 ? $h`<div class="empty" style="padding-top:36px"><h3>Nothing here</h3><p>No tasks match this filter.</p></div>` : ''}

        ${visible.map((g) => {
          const done = g.tasks.filter((t) => m[t.id]).length;
          return $h`
          <div key=${'g' + g.cat.id}>
            <div class="block-title cat-title"><span>${g.cat.name}</span><span class="cat-count">${done}/${g.tasks.length}</span></div>
            <div class="list list-strong inset list-dividers media-list task-list ${locked ? 'locked' : ''}">
              <ul>${g.shown.map(row)}</ul>
            </div>
          </div>`;
        })}

        ${locked ? '' : $h`<div class="block finish"><a class="button button-fill button-large" @click=${onFinish}>Finish Shift</a></div>`}
      </div>
    `}

    <div class="list list-strong inset list-dividers" style="margin-top:${groups.length ? '12px' : '28px'}">
      <ul>
        <li><a class="item-link item-content" href=${`/client/${clientId}/history/`}>
          <div class="item-media">${icon($h, 'note', 'row-ic')}</div>
          <div class="item-inner"><div class="item-title">Case notes</div></div>
        </a></li>
      </ul>
    </div>
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
