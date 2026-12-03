// History: every day that was filled in, newest first, by month.
// The History tab shows all clients; a client's "Past days" shows just theirs.
// Tapping a day opens that day's checklist, which can still be changed.
import { remove } from '../db.js';
import { getClient, savedDays, counts, isComplete, entriesFor, noteForShift } from '../model.js';
import { useData, toast, confirmAction, icon } from '../ui.js';
import { clientName, fmtDateShort, fmtMonth, shiftRange, today } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7router } = ctx;
  useData(ctx);
  const clientId = ($f7route.params && $f7route.params.id) || null;
  const isTab = !clientId;

  const open = (s) => $f7router.navigate(`/client/${s.clientId}/${s.date === today() ? '' : `?date=${s.date}`}`);

  const del = async (s) => {
    const c = getClient(s.clientId);
    const ok = await confirmAction({ label: `Delete ${clientName(c)}'s checklist for ${fmtDateShort(s.date)}?`, button: 'Delete Day' });
    if (!ok) return;
    await remove('entries', entriesFor(s.id).map((e) => e.id));
    const n = noteForShift(s.id);
    if (n) await remove('notes', n.id);
    await remove('shifts', s.id);
    toast('Day deleted');
  };

  return () => {
    const days = savedDays(clientId);
    const groups = [];
    days.forEach((s) => {
      const month = fmtMonth(s.date);
      let g = groups.find((x) => x.month === month);
      if (!g) { g = { month, items: [] }; groups.push(g); }
      g.items.push(s);
    });
    const client = clientId && getClient(clientId);
    const title = isTab ? 'History' : 'Past Days';

    return $h`
<div class="page" data-name="history">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      ${isTab ? '' : $h`<div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>`}
      <div class="title">${title}</div>
      <div class="title-large"><div class="title-large-text">${title}</div></div>
    </div>
  </div>
  <div class="page-content">
    ${client ? $h`<div class="nav-sub">${clientName(client)}</div>` : ''}
    ${days.length === 0 ? $h`
      <div class="empty">
        <div class="big">${icon($h, 'calendar')}</div>
        <h3>Nothing yet</h3>
      </div>
    ` : groups.map((g) => $h`
      <div key=${g.month}>
        <div class="block-title">${g.month}</div>
        <div class="list list-strong inset list-dividers media-list day-list">
          <ul>
            ${g.items.map((s) => {
              const c = counts(s.clientId, s);
              const done = isComplete(s);
              const who = getClient(s.clientId);
              const head = s.date === today() ? `Today, ${fmtDateShort(s.date)}` : fmtDateShort(s.date);
              return $h`
              <li class="swipeout" key=${s.id}>
                <div class="swipeout-content">
                  <a class="item-link item-content" @click=${() => open(s)}>
                    <div class="item-inner">
                      <div class="item-title-row">
                        <div class="item-title">${isTab ? clientName(who) : head}</div>
                        <div class="item-after">${done ? $h`<span class="badge b-done">✓ Complete</span>` : ''}</div>
                      </div>
                      <div class="item-subtitle">${[isTab ? head : '', shiftRange(s.start, s.end)].filter(Boolean).join(' · ')}</div>
                      <div class="item-text">${c.done} done · ${c.notDone} not done${c.todo ? ` · ${c.todo} not recorded` : ''}</div>
                    </div>
                  </a>
                </div>
                <div class="swipeout-actions-right">
                  <a class="sw-not swipeout-close" @click=${() => del(s)}>Delete</a>
                </div>
              </li>`;
            })}
          </ul>
        </div>
      </div>`)}
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
