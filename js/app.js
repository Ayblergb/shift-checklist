// Shift Checklist: app start-up.
import { S, load, onChange, requestPersist, setSetting, isEmpty } from './db.js';
import routes from './routes.js';
import { cleanUp } from './model.js';
import { startSecurity } from './security.js';
import { todayKey } from './screens/today.js';
import { closeToast } from './ui.js';

const Framework7 = window.Framework7;

async function boot() {
  await load();

  const app = new Framework7({
    el: '#app',
    name: 'Shift Checklist',
    theme: 'ios', // iOS theme only (rule G.1)
    darkMode: 'auto', // follows the phone, switches straight away
    routes,
    view: { iosSwipeBack: true, browserHistory: false, animate: true },
    touch: { tapHold: true, tapHoldDelay: 400, activeState: true },
    actions: { convertToPopover: false },
    swipeout: { removeElements: false, noFollow: false },
    toast: { position: 'bottom' },
    dialog: { buttonCancel: 'Cancel' },
    statusbar: { enabled: false },
  });
  window.f7app = app;
  app.on('actionsOpen dialogOpen', () => closeToast());

  // Re-route the Today's Shift tab every time it's shown, so it reflects today.
  app.on('tabShow', (tabEl) => {
    if (tabEl.id !== 'view-shift') return;
    const view = app.views.get('#view-shift');
    if (view && view.router.history.length <= 1) view.router.navigate('/today/', { reloadCurrent: true, ignoreCache: true, animate: false });
  });

  // Keep the Today's Shift root fresh when data changes (e.g. first shift of the day).
  onChange(() => {
    const view = app.views.get('#view-shift');
    if (!view || !view.router.currentRoute) return;
    if (view.router.history.length <= 1 && !document.querySelector('#view-shift .sheet-modal, .modal-in')) {
      const want = todayKey();
      if (view.__todayKey !== want) { view.__todayKey = want; view.router.navigate('/today/', { reloadCurrent: true, ignoreCache: true, animate: false }); }
    }
  });

  if (!isEmpty()) {
    await cleanUp(S.settings.keepDays || 90);
  }
  if (!S.settings.installedAt) await setSetting('installedAt', new Date().toISOString());
  requestPersist();

  await startSecurity(app);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<div class="boot-error">Shift Checklist couldn't start: ${String(e && e.message || e)}</div>`);
});
