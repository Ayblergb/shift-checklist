// Shift Checklist: app start-up.
import { S, load, requestPersist, setSetting, isEmpty, onSaveError } from './db.js';
import routes from './routes.js';
import { cleanUp } from './model.js';
import { startSecurity } from './security.js';
import { closeToast, toast } from './ui.js';

const Framework7 = window.Framework7;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Dynamic Type: read the iPhone's Text Size through the system body font (17px at the
// default size) and scale the app's text by it, between 85% and 135% so layouts hold.
function applyTextSize() {
  if (!(window.CSS && CSS.supports('font', '-apple-system-body'))) return; // not an Apple device
  const probe = document.createElement('span');
  probe.style.cssText = 'font: -apple-system-body; position: absolute; visibility: hidden;';
  document.body.appendChild(probe);
  const px = parseFloat(getComputedStyle(probe).fontSize) || 17;
  probe.remove();
  const ts = Math.min(1.35, Math.max(0.85, px / 17));
  document.documentElement.style.setProperty('--sc-ts', ts.toFixed(3));
}
applyTextSize();
document.addEventListener('visibilitychange', () => { if (!document.hidden) applyTextSize(); });

async function boot() {
  await load();

  const app = new Framework7({
    el: '#app',
    name: 'Shift Checklist',
    theme: 'ios', // iOS theme only (rule G.1)
    darkMode: 'auto', // follows the phone, switches straight away
    routes,
    // Reduce Motion (iPhone setting): screens fade in place instead of sliding.
    view: { iosSwipeBack: true, browserHistory: false, animate: true, transition: reduceMotion.matches ? 'f7-fade' : undefined },
    touch: { tapHold: true, tapHoldDelay: 400, activeState: true },
    actions: { convertToPopover: false },
    swipeout: { removeElements: false, noFollow: false },
    toast: { position: 'bottom' },
    dialog: { buttonCancel: 'Cancel' },
    statusbar: { enabled: false },
  });
  window.f7app = app;
  reduceMotion.addEventListener('change', () => {
    app.views.forEach((v) => { v.router.params.transition = reduceMotion.matches ? 'f7-fade' : undefined; });
  });
  app.on('actionsOpen dialogOpen', () => closeToast());

  // A save that failed even after reconnecting: say so plainly (one message at a time).
  let saveAlertOpen = false;
  onSaveError(() => {
    if (saveAlertOpen) return;
    saveAlertOpen = true;
    closeToast();
    app.dialog.create({
      title: 'Couldn\'t save',
      text: 'That change wasn\'t saved on this phone. Please try again. If it keeps happening, close Shift Checklist fully and open it again.',
      buttons: [{ text: 'OK', bold: true }],
      destroyOnClose: true,
      on: { closed: () => { saveAlertOpen = false; } },
    }).open();
  });
  // That failure is already shown to the worker, so it isn't an unexpected error.
  window.addEventListener('unhandledrejection', (ev) => { if (ev.reason && ev.reason.scReported) ev.preventDefault(); });

  // History is kept forever unless the worker picks a limit. Phones from before this
  // change (which defaulted to 90 days) move to Forever once.
  if (!S.settings.keepForeverSet) {
    await setSetting('keepDays', 0);
    await setSetting('keepForeverSet', true);
  }
  if (!isEmpty() && Number(S.settings.keepDays) > 0) {
    await cleanUp(Number(S.settings.keepDays));
  }
  if (!S.settings.installedAt) await setSetting('installedAt', new Date().toISOString());
  requestPersist();

  await startSecurity(app);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') registerUpdates();
}

// Offline copy and updates. A new version is downloaded in the background; when it's
// ready, a message offers Reload. Otherwise it's used the next time the app opens.
function registerUpdates() {
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller;
  let shown = false;
  sw.addEventListener('controllerchange', () => {
    if (!hadController || shown) return;
    shown = true;
    toast('Update ready', { sticky: true, action: { text: 'Reload', onClick: () => location.reload() } });
  });
  sw.register('sw.js').then((reg) => {
    // Home Screen apps can stay open for days: look for updates each time it comes back.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}

boot().catch((e) => {
  console.error(e);
  const div = document.createElement('div');
  div.className = 'boot-error';
  div.textContent = `Shift Checklist couldn't start: ${String(e && e.message || e)}`;
  document.body.appendChild(div);
});
