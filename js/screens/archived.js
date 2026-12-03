// Archived clients (rule R01.5): restore them, history is kept.
import { put } from '../db.js';
import { archivedClients } from '../model.js';
import { useData, toast } from '../ui.js';
import { clientName, initials } from '../util.js';

export default (props, ctx) => {
  const { $h } = ctx;
  useData(ctx);
  const restore = async (c) => { await put('clients', { ...c, archived: false }); toast(`${clientName(c)} restored`); };
  return () => {
    const list = archivedClients().slice().sort((a, b) => a.firstName.localeCompare(b.firstName));
    return $h`
<div class="page" data-name="archived">
  <div class="navbar">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Settings</span></a></div>
      <div class="title">Archived Clients</div>
    </div>
  </div>
  <div class="page-content">
    ${list.length === 0 ? $h`<div class="empty"><h3>No archived clients</h3><p>Swipe left on a client in the Clients tab to archive them. Their history is kept.</p></div>` : $h`
      <div>
        <div class="list list-strong inset list-dividers" style="margin-top:20px">
          <ul>${list.map((c) => $h`
            <li class="item-content" key=${c.id}>
              <div class="item-media"><div class="avatar">${initials(c)}</div></div>
              <div class="item-inner"><div class="item-title">${clientName(c)}</div><div class="item-after"><a class="button button-tonal button-small" @click=${() => restore(c)}>Restore</a></div></div>
            </li>`)}</ul>
        </div>
        <div class="footnote">Archived clients are hidden from the Clients list. Their saved notes are kept.</div>
      </div>`}
  </div>
</div>`;
  };
};
