// Screen 11 · Note history (spec rules R11.1–R11.4, R09.3)
import { S, remove } from '../db.js';
import { getClient, getShift } from '../model.js';
import { useData, toast, confirmAction, icon } from '../ui.js';
import { clientName, fmtDateShort, fmtMonth, shiftRange } from '../util.js';

/** Body of a note without the header lines, for the two-line preview. */
export const notePreview = (text) => (text || '').split('\n').filter((l, i) => i > 1 && l.trim() && !l.startsWith('Support worker:')).join(' ');

export function savedNotes(clientId) {
  return S.notes
    .filter((n) => n.clientId === clientId && n.savedText)
    .map((n) => ({ n, shift: getShift(n.shiftId) }))
    .sort((a, b) => {
      const da = a.shift ? a.shift.date : '';
      const db = b.shift ? b.shift.date : '';
      return db.localeCompare(da) || String(b.n.savedAt).localeCompare(String(a.n.savedAt));
    });
}

export default (props, ctx) => {
  const { $h, $f7route } = ctx;
  useData(ctx);
  const clientId = $f7route.params.id;

  const del = async (n) => {
    const ok = await confirmAction({ label: 'Delete this saved note? It will be gone from this phone.', button: 'Delete Note' });
    if (!ok) return;
    await remove('notes', n.id);
    toast('Note deleted');
  };

  return () => {
    const client = getClient(clientId);
    const items = savedNotes(clientId);
    const groups = [];
    items.forEach((it) => {
      const month = it.shift ? fmtMonth(it.shift.date) : 'Earlier';
      let g = groups.find((x) => x.month === month);
      if (!g) { g = { month, items: [] }; groups.push(g); }
      g.items.push(it);
    });
    const keep = S.settings.keepDays || 90;
    return $h`
<div class="page" data-name="history">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="left"><a class="link back"><i class="icon icon-back"></i><span>Back</span></a></div>
      <div class="title">Case Notes</div>
      <div class="title-large"><div class="title-large-text">Case Notes</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="nav-sub">${client ? clientName(client) : ''} · newest first</div>
    ${items.length === 0 ? $h`
      <div class="empty">
        <div class="big">${icon($h, 'note')}</div>
        <h3>No case notes yet</h3>
        <p>Saved notes will appear here after you finish a shift.</p>
      </div>
    ` : groups.map((g) => $h`
      <div key=${g.month}>
        <div class="block-title">${g.month}</div>
        <div class="list list-strong inset list-dividers media-list">
          <ul>
            ${g.items.map(({ n, shift }) => $h`
              <li class="swipeout" key=${n.id}>
                <div class="swipeout-content">
                  <a class="item-link item-content" href=${`/saved/${n.id}/`}>
                    <div class="item-inner">
                      <div class="item-title-row"><div class="item-title">${shift ? fmtDateShort(shift.date) : 'Shift'}</div></div>
                      <div class="item-subtitle">${shift ? shiftRange(shift.start, shift.end) : ''}${shift && shift.status === 'in_progress' ? ' · reopened' : ''}</div>
                      <div class="item-text">${notePreview(n.savedText)}</div>
                    </div>
                  </a>
                </div>
                <div class="swipeout-actions-right">
                  <a class="swipeout-delete-off sw-not swipeout-close" @click=${() => del(n)}>Delete</a>
                </div>
              </li>`)}
          </ul>
        </div>
      </div>`)}
    ${items.length ? $h`<div class="footnote">Notes older than ${keep} days are deleted automatically. Change this in Settings.</div>` : ''}
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
