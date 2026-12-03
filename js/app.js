// Shift Checklist: app start-up.
import { S, load, requestPersist, setSetting, isEmpty } from './db.js';
import routes from './routes.js';
import { cleanUp } from './model.js';
import { startSecurity } from './security.js';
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

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<div class="boot-error">Shift Checklist couldn't start: ${String(e && e.message || e)}</div>`);
});
