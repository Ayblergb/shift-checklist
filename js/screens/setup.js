// Client Setup: everything about one client, like a page in iOS Settings.
// Details, Task template and Preset reasons each open their own page.
import { put } from '../db.js';
import { getClient, activeTasks } from '../model.js';
import { useData, toast, confirmAction, icon } from '../ui.js';
import { clientName } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7router } = ctx;
  useData(ctx);
  const clientId = $f7route.params.id;

  const details = () => $f7router.navigate(`/add-client/?clientId=${clientId}`);
  const archive = async () => {
    const c = getClient(clientId);
    const ok = await confirmAction({ label: `Archive ${clientName(c)}? You can restore them in Settings.`, button: 'Archive Client' });
    if (!ok) return;
    await put('clients', { ...c, archived: true });
    toast(`${clientName(c)} archived`);
    $f7router.back('/clients/', { force: true });
  };

  return () => {
    const c = getClient(clientId);
    if (!c) return $h`<div class="page"><div class="page-content"></div></div>`;
    const nTasks = activeTasks(clientId).length;
    const nReasons = (c.reasons || []).length;
    return $h`
<div class="page" data-name="client-setup">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>
      <div class="title">${clientName(c)}</div>
      <div class="title-large"><div class="title-large-text">${clientName(c)}</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="list list-strong inset list-dividers setup-list" style="margin-top:8px">
      <ul>
        <li><a class="item-link item-content" @click=${details}>
          <div class="item-media">${icon($h, 'people', 'row-ic')}</div>
          <div class="item-inner"><div class="item-title">Details</div></div>
        </a></li>
        <li><a class="item-link item-content" href=${`/client/${clientId}/edit/`}>
          <div class="item-media">${icon($h, 'clip', 'row-ic')}</div>
          <div class="item-inner"><div class="item-title">Task Template</div><div class="item-after">${nTasks}</div></div>
        </a></li>
        <li><a class="item-link item-content" href=${`/client/${clientId}/reasons/`}>
          <div class="item-media">${icon($h, 'note', 'row-ic')}</div>
          <div class="item-inner"><div class="item-title">Preset Reasons</div><div class="item-after">${nReasons}</div></div>
        </a></li>
      </ul>
    </div>
    <div class="list list-strong inset list-dividers" style="margin-top:28px">
      <ul><li><a class="item-content" @click=${archive}>
        <div class="item-inner"><div class="item-title" style="color:var(--sc-red)">Archive Client</div></div>
      </a></li></ul>
    </div>
  </div>
</div>`;
  };
};
