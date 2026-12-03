// Today's Shift tab (rule R02.9): the client with a shift today, a short list if
// there are several, or "No shift today" with Choose Client.
import { S } from '../db.js';
import { activeClients } from '../model.js';
import { useData, icon } from '../ui.js';
import { clientName, initials, today } from '../util.js';
import { clientSubtitle, hasShiftToday } from './clients.js';

export const todaysClientIds = () => activeClients().filter(hasShiftToday)
  .sort((a, b) => a.firstName.localeCompare(b.firstName)).map((c) => c.id);

/** Changes when the answer to "who has a shift today" changes. */
export const todayKey = () => `${today()}|${todaysClientIds().join(',')}|${S.clients.length}`;

export default (props, ctx) => {
  const { $h, $f7 } = ctx;
  useData(ctx);
  const chooseClient = () => $f7.tab.show('#view-clients');

  return () => {
    const ids = todaysClientIds();
    const clients = ids.map((id) => S.clients.find((c) => c.id === id));
    return $h`
<div class="page" data-name="today">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="title">Today's Shift</div>
      <div class="title-large"><div class="title-large-text">Today's Shift</div></div>
    </div>
  </div>
  <div class="page-content">
    ${clients.length === 0 ? $h`
      <div class="empty">
        <div class="big">${icon($h, 'calendar')}</div>
        <h3>No shift today</h3>
        <p>None of your clients has a shift today. Pick a client to record a shift anyway.</p>
        <a class="button button-tonal" @click=${chooseClient}>Choose Client</a>
      </div>
    ` : $h`
      <div>
        <div class="block-title">Shifts today</div>
        <div class="list list-strong inset list-dividers">
          <ul>
            ${clients.map((c) => $h`
              <li key=${c.id}><a class="item-link item-content" href=${`/client/${c.id}/`}>
                <div class="item-media"><div class="avatar">${initials(c)}</div></div>
                <div class="item-inner"><div class="item-title">${clientName(c)}<div class="item-footer">${clientSubtitle(c)}</div></div></div>
              </a></li>`)}
          </ul>
        </div>
      </div>
    `}
  </div>
</div>`;
  };
};
