// Screen 01 · Clients (spec rules R01.1–R01.5, R09.1)
import { S, put } from '../db.js';
import { activeClients, shiftState, hasUsualShiftToday, todaysTimes, todoBadge } from '../model.js';
import { useData, toast, icon } from '../ui.js';
import { clientName, initials, shiftRange, fmtClock, fmtDateShort, dateKey } from '../util.js';
import { backupBanner } from '../backup.js';

export function clientSubtitle(c) {
  const { shift, locked } = shiftState(c.id);
  if (shift && locked) return `Shift finished at ${fmtClock(shift.finishedAt)}`;
  if (shift) return `Shift today · ${shiftRange(shift.start, shift.end) || 'in progress'}`;
  if (hasUsualShiftToday(c)) { const t = todaysTimes(c); return `Shift today${t.start ? ' · ' + shiftRange(t.start, t.end) : ''}`; }
  const days = Array.isArray(c.shiftDays) ? c.shiftDays : [];
  if (days.length) {
    for (let i = 1; i <= 7; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      if (days.includes(d.getDay())) return `Next shift ${fmtDateShort(dateKey(d))}`;
    }
  }
  return 'No usual shift set';
}

export function hasShiftToday(c) {
  const { shift, locked } = shiftState(c.id);
  return (shift && !locked) || hasUsualShiftToday(c);
}

export default (props, ctx) => {
  const { $h, $f7router, $update } = ctx;
  useData(ctx);
  let q = '';

  const onSearch = (e) => { q = e.target.value; $update(); };
  const clearSearch = () => { q = ''; $update(); };
  const openAdd = () => $f7router.navigate('/add-client/');

  const archive = async (c) => {
    await put('clients', { ...c, archived: true });
    toast(`${clientName(c)} archived. Restore in Settings.`);
  };

  return () => {
    const all = activeClients().slice().sort((a, b) => {
      const ta = hasShiftToday(a) ? 0 : 1;
      const tb = hasShiftToday(b) ? 0 : 1;
      return ta - tb || a.firstName.localeCompare(b.firstName);
    });
    const ql = q.trim().toLowerCase();
    const list = ql ? all.filter((c) => clientName(c).toLowerCase().includes(ql)) : all;
    const banner = backupBanner($h, $f7router);

    return $h`
<div class="page" data-name="clients">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="title">Clients</div>
      <div class="right">
        <a class="link icon-only" @click=${openAdd} aria-label="Add client">${icon($h, 'plus')}</a>
      </div>
      <div class="title-large"><div class="title-large-text">Clients</div></div>
    </div>
  </div>
  <div class="page-content">
    ${banner}
    ${all.length === 0 ? $h`
      <div class="empty">
        <div class="big">${icon($h, 'people')}</div>
        <h3>No clients yet</h3>
        <p>Add the people you support. Only a first name and last initial are kept.</p>
        <a class="button button-fill button-round" @click=${openAdd}>Add Client</a>
      </div>
    ` : $h`
      <div>
        <div class="searchbar-wrap">
          <label class="sc-search">
            ${icon($h, 'search')}
            <input type="search" placeholder="Search clients" value=${q} @input=${onSearch} aria-label="Search clients" autocomplete="off" autocorrect="off" />
            ${q ? $h`<a class="clear" @click=${clearSearch} aria-label="Clear search">✕</a>` : ''}
          </label>
        </div>
        <div class="block-title">My clients</div>
        ${list.length === 0 ? $h`
          <div class="block"><p class="text-color-gray">No clients match “${q.trim()}”</p></div>
        ` : $h`
          <div class="list list-strong inset list-dividers media-list-off">
            <ul>
              ${list.map((c) => {
                const n = todoBadge(c);
                return $h`
                <li class="swipeout" key=${c.id}>
                  <div class="swipeout-content"><a class="item-link item-content" href=${`/client/${c.id}/`}>
                    <div class="item-media"><div class="avatar">${initials(c)}</div></div>
                    <div class="item-inner">
                      <div class="item-title">
                        ${clientName(c)}
                        <div class="item-footer">${clientSubtitle(c)}</div>
                      </div>
                      <div class="item-after">${n > 0 ? $h`<span class="badge b-count" aria-label="${n} to do">${n}</span>` : ''}</div>
                    </div>
                  </a></div>
                  <div class="swipeout-actions-right">
                    <a class="sw-archive swipeout-close" @click=${() => archive(c)}>Archive</a>
                  </div>
                </li>`;
              })}
            </ul>
          </div>
          <div class="footnote">The badge shows tasks still to do today. Swipe left on a client to archive them.</div>
        `}
      </div>
    `}
  </div>
</div>`;
  };
};
