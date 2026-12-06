// Shared UI helpers: toasts, confirm action sheets, alerts, live data.
import { onChange } from './db.js';

export const app = () => window.f7app;

/** Re-render a page component whenever stored data changes. */
export function useData(ctx) {
  let off = null;
  ctx.$onMounted(() => { off = onChange(() => ctx.$update()); });
  ctx.$onBeforeUnmount(() => { if (off) off(); });
}

let current = null;
/** A toast never covers an action sheet or dialog: close it when one opens. */
export function closeToast() {
  if (current) { try { current.close(); } catch (e) { /* */ } }
}
/** Every Save shows a toast (rule G.4). Optional Undo or other action button; sticky stays until tapped or replaced. */
export function toast(text, opts = {}) {
  const f7 = app();
  if (current) { try { current.close(); } catch (e) { /* */ } current = null; }
  const params = {
    text,
    position: 'bottom',
    closeTimeout: opts.sticky ? undefined : opts.undo ? 4000 : 1800,
    cssClass: 'app-toast',
    destroyOnClose: true,
    // Take the closed toast out of the page so old ones never pile up.
    on: { closed: (t) => { if (t.el && t.el.parentNode) t.el.parentNode.removeChild(t.el); } },
  };
  if (opts.undo) {
    params.closeButton = true;
    params.closeButtonText = 'Undo';
    params.closeButtonColor = 'yellow';
    params.on.closeButtonClick = () => opts.undo();
  } else if (opts.action) {
    params.closeButton = true;
    params.closeButtonText = opts.action.text;
    params.closeButtonColor = 'yellow';
    params.on.closeButtonClick = () => opts.action.onClick();
  }
  current = f7.toast.create(params);
  current.open();
  return current;
}

/**
 * Confirm with an action sheet whose destructive button is red (rule G.4).
 * Resolves true when the red button is tapped.
 */
export function confirmAction({ label, button, destructive = true }) {
  return new Promise((resolve) => {
    let picked = false;
    const sheet = app().actions.create({
      convertToPopover: false,
      buttons: [
        [
          { text: label, label: true },
          { text: button, color: destructive ? 'red' : undefined, onClick: () => { picked = true; resolve(true); } },
        ],
        [{ text: 'Cancel', bold: true }],
      ],
      on: { closed: (a) => { if (!picked) resolve(false); a.destroy(); } },
    });
    sheet.open();
  });
}

/** Unsaved changes are never thrown away silently (rule G.6). */
export function confirmDiscard() {
  return confirmAction({ label: 'You have unsaved changes.', button: 'Discard Changes' });
}

/** iOS-style alert with two buttons. Resolves true for the second (main) button. */
export function ask(title, text, cancelText, okText) {
  return new Promise((resolve) => {
    app().dialog.create({
      title, text,
      buttons: [
        { text: cancelText, onClick: () => resolve(false) },
        { text: okText, bold: true, onClick: () => resolve(true) },
      ],
      destroyOnClose: true,
    }).open();
  });
}

export function alertMsg(title, text) {
  return new Promise((resolve) => {
    app().dialog.create({ title, text, buttons: [{ text: 'OK', bold: true, onClick: () => resolve() }], destroyOnClose: true }).open();
  });
}

export function promptText(title, text, value = '', okText = 'Save', placeholder = '') {
  return new Promise((resolve) => {
    const d = app().dialog.create({
      title, text,
      content: `<div class="dialog-input-field input"><input type="text" class="dialog-input" maxlength="40" placeholder="${placeholder.replace(/"/g, '&quot;')}"></div>`,
      buttons: [
        { text: 'Cancel', onClick: () => resolve(null) },
        { text: okText, bold: true, onClick: (dlg) => resolve(dlg.$el.find('.dialog-input').val().trim()) },
      ],
      destroyOnClose: true,
      on: { opened: (dlg) => { const i = dlg.$el.find('.dialog-input'); i.val(value); i.focus(); } },
    });
    d.open();
  });
}

/** Copy text. If copying is blocked, select it instead (rule R10.3). */
export async function copyText(text, selectEl) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
    return true;
  } catch (e) {
    if (selectEl && (selectEl.tagName === 'TEXTAREA' || selectEl.tagName === 'INPUT')) {
      selectEl.focus();
      selectEl.select();
      try { selectEl.setSelectionRange(0, text.length); } catch (err) { /* */ }
    } else if (selectEl) {
      const r = document.createRange();
      r.selectNodeContents(selectEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    }
    toast('Text selected. Tap Copy.');
    return false;
  }
}

/** Share opens the iOS share sheet. Where sharing isn't available, it copies instead (R10.4). */
export async function shareText(text, title, selectEl) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return; } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  await copyText(text, selectEl);
}

export const ICONS = {
  plus: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 5v14M5 12h14"/></svg>',
  share: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 3.5v11.5M7.8 7.7L12 3.5l4.2 4.2M7 10.5H5.5v10h13v-10H17"/></svg>',
  copy: '<svg viewBox="0 0 24 24" class="ic"><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V5.5a1.5 1.5 0 0 0-1.5-1.5H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3"/></svg>',
  check: '<svg viewBox="0 0 24 24" class="ic"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cross: '<svg viewBox="0 0 24 24" class="ic"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  clip: '<svg viewBox="0 0 24 24" class="ic"><rect x="5" y="4.5" width="14" height="17" rx="2.5"/><path d="M9 4.5V3.5h6v1M8.5 10h7M8.5 13.5h7M8.5 17h4"/></svg>',
  people: '<svg viewBox="0 0 24 24" class="ic"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.2 14.6c2.7-.1 4.8 1.5 5.4 4.4"/></svg>',
  note: '<svg viewBox="0 0 24 24" class="ic"><path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12h7M9 15.5h7"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" class="ic"><rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  search: '<svg viewBox="0 0 24 24" class="ic"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" class="ic"><path d="M15.2 5.2l3.6 3.6M4.5 19.5l1-4.4L16.3 4.3a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L9 18.5z"/></svg>',
  xmark: '<svg viewBox="0 0 24 24" class="ic"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  lock: '<svg viewBox="0 0 24 24" class="ic"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
};

/** Raw SVG icon for $h templates. */
export function icon($h, name, cls = '') {
  return $h`<span class="svg-ic ${cls}" innerHTML=${ICONS[name]}></span>`;
}

/**
 * iOS-style round icon buttons for the top bars: xmark to cancel or close, checkmark to save,
 * pencil to edit. The words stay as labels, so VoiceOver still reads "Cancel", "Save" and so on.
 */
export function barIcon($h, name, label, onClick, { disabled = false, href = null, cls = '' } = {}) {
  return href
    ? $h`<a class="link icon-only bar-ic ${cls}" href=${href} aria-label=${label} title=${label}>${icon($h, name)}</a>`
    : $h`<a class="link icon-only bar-ic ${cls} ${disabled ? 'disabled' : ''}" role="button" aria-label=${label} title=${label} aria-disabled=${disabled ? 'true' : 'false'} @click=${onClick}>${icon($h, name)}</a>`;
}
