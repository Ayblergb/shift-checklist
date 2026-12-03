// A client's preset reasons: the chips offered when a task is marked Not done.
// Deleting a preset never changes past records (they keep the text they were saved with).
import { put } from '../db.js';
import { getClient } from '../model.js';
import { useData, toast, confirmAction } from '../ui.js';
import { clientName } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7router, $el, $update } = ctx;
  useData(ctx);
  const clientId = $f7route.params.id;
  let newReason = '';

  const addReason = async () => {
    const c = getClient(clientId);
    const t = newReason.trim().slice(0, 40);
    if (!c || !t) return;
    if ((c.reasons || []).some((r) => r.toLowerCase() === t.toLowerCase())) { toast('Already a preset'); return; }
    await put('clients', { ...c, reasons: [...(c.reasons || []), t] });
    newReason = ''; $update();
    toast('Reason added');
  };
  const onInput = (e) => { newReason = e.target.value; };
  const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); addReason(); } };

  const delReason = async (r) => {
    const c = getClient(clientId);
    const ok = await confirmAction({ label: `Delete the preset “${r}”? Past records keep it.`, button: 'Delete Preset' });
    if (!ok) return;
    await put('clients', { ...c, reasons: c.reasons.filter((x) => x !== r) });
    toast('Preset deleted');
  };

  const onSort = async () => {
    const c = getClient(clientId);
    const order = [];
    $el.value.find('.reasons-list li[data-reason]').each((li) => order.push(li.dataset.reason));
    await put('clients', { ...c, reasons: order });
    $f7router.refreshPage();
  };

  return () => {
    const c = getClient(clientId);
    if (!c) return $h`<div class="page"><div class="page-content"></div></div>`;
    return $h`
<div class="page" data-name="reasons">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>
      <div class="title">Preset Reasons</div>
      <div class="title-large"><div class="title-large-text">Preset Reasons</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="nav-sub">${clientName(c)}</div>
    <div class="list list-strong inset list-dividers sortable sortable-enabled reasons-list edit-list">
      <ul @sortable:sort=${onSort}>
        ${(c.reasons || []).map((r) => $h`
          <li data-reason=${r} key=${c.id + r}>
            <div class="item-content">
              <div class="item-media"><a class="del-hit" @click=${() => delReason(r)} aria-label=${`Delete ${r}`}><span class="del-ctl">−</span></a></div>
              <div class="item-inner"><div class="item-title">${r}</div></div>
            </div>
            <div class="sortable-handler" aria-label="Drag to reorder"></div>
          </li>`)}
        <li class="no-sorting">
          <div class="item-content item-input reason-input">
            <div class="item-media"><a class="del-hit" @click=${addReason} aria-label="Add reason"><span class="add-ctl">+</span></a></div>
            <div class="item-inner"><div class="item-input-wrap"><input type="text" maxlength="40" placeholder="Add a reason" value=${newReason} @input=${onInput} @keydown=${onKey} enterkeyhint="done" /></div></div>
          </div>
        </li>
      </ul>
    </div>
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
