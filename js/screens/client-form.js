// Add Client popup (rule R01.4). Also used to edit a client's details.
import { put } from '../db.js';
import { getClient } from '../model.js';
import { toast, confirmDiscard } from '../ui.js';
import { uid, WEEKDAYS_SHORT } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7, $update, $el, $onMounted } = ctx;
  const editing = $f7route.query && $f7route.query.clientId ? getClient($f7route.query.clientId) : null;
  const f = editing
    ? { firstName: editing.firstName, lastInitial: editing.lastInitial || '', pronoun: editing.pronoun || 'they', shiftStart: editing.shiftStart || '', shiftEnd: editing.shiftEnd || '', shiftDays: [...(editing.shiftDays || [])] }
    : { firstName: '', lastInitial: '', pronoun: 'they', shiftStart: '09:00', shiftEnd: '15:00', shiftDays: [] };
  const start = JSON.stringify(f);
  const dirty = () => JSON.stringify(f) !== start;
  const ok = () => f.firstName.trim().length > 0;

  let popup = null;
  $onMounted(() => { popup = $f7.popup.get($el.value); });
  const close = () => { if (popup) popup.close(); else $f7.popup.close(); };

  const cancel = async () => {
    if (dirty() && !(await confirmDiscard())) return;
    close();
  };

  const save = async () => {
    if (!ok()) return;
    const data = {
      firstName: f.firstName.trim().slice(0, 20),
      lastInitial: f.lastInitial.trim().replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase(),
      pronoun: f.pronoun,
      shiftStart: f.shiftStart,
      shiftEnd: f.shiftEnd,
      shiftDays: f.shiftDays.slice().sort(),
    };
    if (editing) {
      await put('clients', { ...editing, ...data });
      toast('Client saved');
    } else {
      await put('clients', {
        id: uid(), ...data, archived: false,
        reasons: ['Refused', 'Unwell', 'Ran out of time', 'Not needed today'],
        reasonUse: {}, createdAt: new Date().toISOString(),
      });
      toast('Client added');
    }
    close();
  };

  const set = (k) => (e) => { const before = ok(); f[k] = e.target.value; if (before !== ok() || k === 'pronoun') $update(); };
  const setPronoun = (p) => { f.pronoun = p; $update(); };
  const toggleDay = (d) => { f.shiftDays = f.shiftDays.includes(d) ? f.shiftDays.filter((x) => x !== d) : [...f.shiftDays, d]; $update(); };

  return () => $h`
<div class="popup client-form">
  <div class="view">
    <div class="page">
      <div class="navbar">
        <div class="navbar-bg"></div>
        <div class="navbar-inner">
          <div class="left"><a class="link" @click=${cancel}>Cancel</a></div>
          <div class="title">${editing ? 'Client Details' : 'New Client'}</div>
          <div class="right"><a class="link ${ok() ? '' : 'disabled'}" style="font-weight:600" @click=${save}>${editing ? 'Save' : 'Add'}</a></div>
        </div>
      </div>
      <div class="page-content">
        <div class="list list-strong inset list-dividers" style="margin-top:20px">
          <ul>
            <li class="item-content item-input item-input-inline">
              <div class="item-inner">
                <div class="item-title item-label">First name</div>
                <div class="item-input-wrap"><input type="text" maxlength="20" placeholder="Required" value=${f.firstName} @input=${set('firstName')} autocapitalize="words" autocomplete="off" /></div>
              </div>
            </li>
            <li class="item-content item-input item-input-inline">
              <div class="item-inner">
                <div class="item-title item-label">Last initial</div>
                <div class="item-input-wrap"><input type="text" maxlength="1" placeholder="e.g. R" value=${f.lastInitial} @input=${set('lastInitial')} autocapitalize="characters" autocomplete="off" /></div>
              </div>
            </li>
          </ul>
        </div>
        <div class="footnote" style="padding-top:0">First name and last initial only. Don't add surnames, addresses or NDIS numbers.</div>

        <div class="block-title">Pronoun · used in the case note</div>
        <div class="block" style="margin-top:0">
          <div class="segmented segmented-strong">
            ${['he', 'she', 'they'].map((p) => $h`<button type="button" class="button ${f.pronoun === p ? 'button-active' : ''}" @click=${() => setPronoun(p)}>${p}</button>`)}
            <span class="segmented-highlight"></span>
          </div>
        </div>

        <div class="block-title">Usual shift</div>
        <div class="list list-strong inset list-dividers">
          <ul>
            <li class="item-content">
              <div class="item-inner">
                <div class="item-title">Starts</div>
                <div class="item-after time-input"><input type="time" value=${f.shiftStart} @change=${set('shiftStart')} aria-label="Shift start" /></div>
              </div>
            </li>
            <li class="item-content">
              <div class="item-inner">
                <div class="item-title">Ends</div>
                <div class="item-after time-input"><input type="time" value=${f.shiftEnd} @change=${set('shiftEnd')} aria-label="Shift end" /></div>
              </div>
            </li>
          </ul>
        </div>
        <div class="block-title">Shift days</div>
        <div class="weekdays" role="group" aria-label="Shift days">
          ${[1, 2, 3, 4, 5, 6, 0].map((d) => $h`<button type="button" class=${f.shiftDays.includes(d) ? 'on' : ''} aria-pressed=${f.shiftDays.includes(d) ? 'true' : 'false'} @click=${() => toggleDay(d)}>${WEEKDAYS_SHORT[d]}</button>`)}
        </div>
        <div class="footnote" style="padding-top:0">Clients with a shift today come first, and open from the Today's Shift tab.</div>
      </div>
    </div>
  </div>
</div>`;
};
