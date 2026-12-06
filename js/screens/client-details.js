// A client's details, read-only. The pencil opens the edit form.
import { getClient } from '../model.js';
import { useData, barIcon } from '../ui.js';
import { clientName, initials, fmtTime, WEEKDAYS_SHORT } from '../util.js';

const GENDER = { he: 'Male', she: 'Female' };

export default (props, ctx) => {
  const { $h, $f7route, $f7router } = ctx;
  useData(ctx);
  const clientId = $f7route.params.id;
  const edit = () => $f7router.navigate(`/add-client/?clientId=${clientId}`);

  return () => {
    const c = getClient(clientId);
    if (!c) return $h`<div class="page"><div class="page-content"></div></div>`;
    const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => (c.shiftDays || []).includes(d)).map((d) => WEEKDAYS_SHORT[d]);
    const row = (k, v) => $h`<li class="item-content"><div class="item-inner"><div class="item-title">${k}</div><div class="item-after">${v || 'None'}</div></div></li>`;
    return $h`
<div class="page" data-name="client-details">
  <div class="navbar">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>
      <div class="title">Details</div>
      <div class="right">${barIcon($h, 'pencil', 'Edit details', edit)}</div>
    </div>
  </div>
  <div class="page-content">
    <div class="details-head">
      <div class="avatar avatar-lg">${initials(c)}</div>
      <div class="details-name">${clientName(c)}</div>
    </div>
    <div class="list list-strong inset list-dividers view-list">
      <ul>
        ${row('First name', c.firstName)}
        ${row('Last initial', c.lastInitial)}
        ${row('Gender', GENDER[c.pronoun])}
      </ul>
    </div>
    <div class="block-title">Usual shift</div>
    <div class="list list-strong inset list-dividers view-list">
      <ul>
        ${row('Starts', fmtTime(c.shiftStart))}
        ${row('Ends', fmtTime(c.shiftEnd))}
        ${row('Shift days', days.join(', '))}
      </ul>
    </div>
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
