// Screen 02 · A client's checklist for one day. Today by default; ?date=YYYY-MM-DD opens a past day.
// The tasks come from the client's task template. Nothing locks: Mark Complete can be undone.
import { put } from '../db.js';
import {
  getClient, shiftState, entryMap, counts, todaysTimes, groupTasks, isComplete, ensureShift,
} from '../model.js';
import { useData, toast, icon, barIcon } from '../ui.js';
import { clientName, fmtDateShort, fmtTime, shiftRange, today, plural } from '../util.js';
import { swipeDone, setComplete } from '../notes.js';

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

export default (props, ctx) => {
  const { $h, $f7route, $f7router, $f7, $update } = ctx;
  useData(ctx);
  const clientId = props.clientId || $f7route.params.id;
  const isRoot = !!props.isRoot;
  const date = ($f7route.query && $f7route.query.date) || today();
  const isToday = date === today();
  let filter = 'all';

  const setFilter = (f) => { filter = f; $update(); };

  const openTask = (taskId, mode) => {
    const params = [isToday ? '' : `date=${date}`, mode ? `mode=${mode}` : ''].filter(Boolean).join('&');
    $f7router.navigate(`/client/${clientId}/task/${taskId}/${params ? `?${params}` : ''}`);
  };

  // Tapping the times opens a picker for start and end (R02.1).
  const editTimes = () => {
    const client = getClient(clientId);
    const st = shiftState(clientId, date);
    const cur = st.shift ? { start: st.shift.start, end: st.shift.end } : todaysTimes(client, date);
    $f7.dialog.create({
      title: 'Shift times',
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
            if (st.shift) await put('shifts', { ...st.shift, start, end });
            else if (isToday) await put('clients', { ...getClient(clientId), timesOverride: { date, start, end } });
            else { const s = await ensureShift(getClient(clientId), date); await put('shifts', { ...s, start, end }); }
            toast('Shift times saved');
          },
        },
      ],
      destroyOnClose: true,
    }).open();
  };

  const toggleComplete = () => {
    const st = shiftState(clientId, date);
    setComplete(getClient(clientId), date, !isComplete(st.shift));
  };

  // The case note needs a day to belong to, so opening it makes today's checklist if needed.
  const openNote = async () => {
    const s = await ensureShift(getClient(clientId), date);
    $f7router.navigate(`/note/${s.id}/`);
  };

  // Swipe right: Done. Swipe left: Not done opens the sheet (R03).
  const onSwipeDone = (task) => swipeDone(getClient(clientId), task, date);
  const onSwipeNot = (task) => openTask(task.id, 'not');

  return () => {
    const client = getClient(clientId);
    if (!client) {
      return $h`<div class="page"><div class="navbar"><div class="navbar-bg"></div><div class="navbar-inner">${isRoot ? '' : $h`<div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>`}<div class="title">Client</div></div></div><div class="page-content"><div class="empty"><h3>Client not found</h3></div></div></div>`;
    }
    const { shift } = shiftState(clientId, date);
    const complete = isComplete(shift);
    const groups = groupTasks(clientId, shift);
    const m = entryMap(shift && shift.id);
    const c = counts(clientId, shift);
    const recorded = c.done + c.notDone;
    const times = shift ? { start: shift.start, end: shift.end } : todaysTimes(client, date);
    const dateLabel = isToday ? `Today, ${fmtDateShort(date)}` : fmtDateShort(date);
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
            <div class="item-title">${e ? e.taskName : t.name}${t.removed ? $h`<span class="badge b-removed">Removed</span>` : ''}</div>
            <div class="item-after"><span class="badge b-${status}">${badge}</span></div>
          </div>
          <div class="item-subtitle sum">${entrySummary(e)}</div>
        </div>`;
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
      ${isRoot ? '' : $h`<div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>`}
      <div class="title">${name}</div>
      <div class="right">${barIcon($h, 'pencil', 'Edit client', null, { href: `/client/${clientId}/setup/` })}</div>
      <div class="title-large"><div class="title-large-text">${name}</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="nav-sub">
      <span>${dateLabel} ·</span>
      <a class="times" @click=${editTimes} aria-label="Change shift times">${shiftRange(times.start, times.end) || 'Set times'}</a>
      ${complete ? $h`<span class="done-pill">✓ Complete</span>` : ''}
    </div>

    ${groups.length === 0 ? $h`
      <div class="empty">
        <div class="big">${icon($h, 'clip')}</div>
        <h3>No tasks yet</h3>
        <a class="button button-tonal" href=${`/client/${clientId}/edit/`}>Set Up Task Template</a>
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

        ${visible.length === 0 ? $h`<div class="empty" style="padding-top:36px"><h3>Nothing here</h3></div>` : ''}

        ${visible.map((g) => {
          const done = g.tasks.filter((t) => m[t.id]).length;
          return $h`
          <div key=${'g' + g.cat.id}>
            <div class="block-title cat-title"><span>${g.cat.name}</span><span class="cat-count">${done}/${g.tasks.length}</span></div>
            <div class="list list-strong inset list-dividers media-list task-list">
              <ul>${g.shown.map(row)}</ul>
            </div>
          </div>`;
        })}

        <div class="block finish">
          ${complete
            ? $h`<a class="button button-tonal button-large color-green" @click=${toggleComplete} aria-label="Complete. Tap to mark not complete.">✓ Completed</a>`
            : $h`<a class="button button-fill button-large" @click=${toggleComplete}>Mark Complete</a>`}
        </div>
      </div>
    `}

    <div class="list list-strong inset list-dividers" style="margin-top:${groups.length ? '12px' : '28px'}">
      <ul>
        <li><a class="item-link item-content" @click=${openNote}>
          <div class="item-media">${icon($h, 'note', 'row-ic')}</div>
          <div class="item-inner"><div class="item-title">Case note</div></div>
        </a></li>
        ${isToday ? $h`<li><a class="item-link item-content" href=${`/client/${clientId}/history/`}>
          <div class="item-media">${icon($h, 'calendar', 'row-ic')}</div>
          <div class="item-inner"><div class="item-title">Past days</div></div>
        </a></li>` : ''}
      </ul>
    </div>
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
