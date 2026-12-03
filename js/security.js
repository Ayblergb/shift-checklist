// Welcome, passcode and lock screen (spec section 07 "Lock the app").
// The lock screen shows the app name only, never client names.
import { S, isEmpty, seedSample, setSetting, eraseAll } from './db.js';
import { importBackupFlow } from './backup.js';

const overlay = () => document.getElementById('lock');
const MARK = '<div class="app-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="4.5" width="14" height="17" rx="2.5"/><path d="M9 4.5V3.5h6v1M8.5 10.5l1.2 1.2 2-2.2M13.5 11h2.5M8.5 15.5l1.2 1.2 2-2.2M13.5 16h2.5"/></svg></div>';

/* ---------- hashing (PBKDF2, never the passcode itself) ---------- */
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function hashPass(pass, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return { salt: b64(salt), hash: b64(bits) };
}
async function checkPass(pass) {
  const p = S.settings.passcode;
  if (!p) return true;
  const h = await hashPass(pass, p.salt);
  return h.hash === p.hash;
}

/* ---------- keypad ---------- */
/**
 * Show a 6-digit keypad. Resolves with the digits, or null if cancelled.
 * opts: { title, text, cancel: label|null, extra: {label, onClick}, validate: async (code) => error|null }
 */
export function keypad(opts) {
  return new Promise((resolve) => {
    const el = overlay();
    let code = '';
    el.hidden = false;
    el.innerHTML = `${MARK}<h1>${opts.title}</h1><p>${opts.text || ''}</p>
      <div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
      <div class="err" role="alert"></div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}
        <button type="button" class="ghost" data-k="cancel" ${opts.cancel ? '' : 'disabled'}>${opts.cancel || ''}</button>
        <button type="button" data-k="0">0</button>
        <button type="button" class="ghost" data-k="del" aria-label="Delete">⌫</button></div>
      ${opts.extra ? `<button type="button" class="textlink" data-k="extra">${opts.extra.label}</button>` : ''}`;
    const dots = el.querySelectorAll('.dots i');
    const err = el.querySelector('.err');
    const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < code.length));
    let busy = false;
    const finish = (val) => { cleanup(); resolve(val); };
    const press = async (k) => {
      if (busy) return;
      if (k === 'cancel') { finish(null); return; }
      if (k === 'extra') { cleanup(); opts.extra.onClick(resolve); return; }
      if (k === 'del') { code = code.slice(0, -1); paint(); return; }
      if (code.length >= 6) return;
      code += k; err.textContent = ''; paint();
      if (code.length === 6) {
        busy = true;
        const problem = opts.validate ? await opts.validate(code) : null;
        busy = false;
        if (problem) {
          err.textContent = problem;
          const d = el.querySelector('.dots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake');
          code = ''; setTimeout(paint, 250);
          return;
        }
        finish(code);
      }
    };
    const onClick = (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
    const onKey = (e) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape' && opts.cancel) press('cancel');
    };
    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    function cleanup() { el.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); }
  });
}

export function hideOverlay() { const el = overlay(); el.hidden = true; el.innerHTML = ''; }

/** Create a 6-digit code, entered twice. Resolves with the code, or null if cancelled. */
export async function createCode({ title, text, again, cancel }) {
  for (;;) {
    const first = await keypad({ title, text, cancel });
    if (first == null) return null;
    let mismatch = false;
    const second = await keypad({
      title: again, text: 'Enter the same 6 digits again.', cancel: 'Back',
      validate: async (c) => { if (c !== first) { mismatch = true; return null; } return null; },
    });
    if (second == null) continue;
    if (!mismatch) return first;
    text = 'Those didn\'t match. Try again.';
  }
}

export async function setNewPasscode(cancel) {
  const code = await createCode({ title: 'Create a passcode', text: 'Six digits to open Shift Checklist. It keeps client details private if someone picks up your phone.', again: 'Confirm passcode', cancel });
  hideOverlay();
  if (!code) return false;
  await setSetting('passcode', await hashPass(code));
  return true;
}

/** Ask for the current passcode. Resolves true if it was entered correctly. */
export async function verifyPasscode(title = 'Enter passcode', cancel = 'Cancel') {
  const code = await keypad({ title, text: '', cancel, validate: async (c) => ((await checkPass(c)) ? null : 'Wrong passcode') });
  hideOverlay();
  return code != null;
}

/* ---------- lock ---------- */
let locked = false;
const lockOpts = () => ({
  title: 'Shift Checklist',
  text: 'Enter your passcode',
  cancel: null,
  validate: async (c) => ((await checkPass(c)) ? null : 'Wrong passcode'),
  extra: { label: 'Forgot passcode?', onClick: (resolve) => forgot(resolve) },
});
export async function lockNow() {
  if (!S.settings.passcode || locked) return;
  locked = true;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const r = await keypad(lockOpts());
  if (r !== 'erased') hideOverlay();
  locked = false;
}

// Without the passcode the data stays locked. "Forgot passcode" erases the app's data
// after a typed confirmation, then offers Import Backup.
function forgot(resolveLock) {
  const el = overlay();
  el.innerHTML = `${MARK}<h1>Forgot passcode?</h1>
    <p>Without the passcode, the data on this phone stays locked. You can erase this app's data and start again, then bring it back from a backup file if you have one.</p>
    <input class="confirm-input" type="text" placeholder="Type ERASE to confirm" autocapitalize="characters" autocomplete="off" aria-label="Type ERASE to confirm">
    <div class="stack">
      <a class="button button-fill color-red button-large" data-a="erase">Erase App Data</a>
      <a class="button button-tonal button-large" data-a="back">Back</a>
    </div>`;
  const input = el.querySelector('input');
  el.onclick = async (e) => {
    const a = e.target.closest('[data-a]');
    if (!a) return;
    if (a.dataset.a === 'back') { el.onclick = null; keypad(lockOpts()).then(resolveLock); return; }
    if (input.value.trim().toUpperCase() !== 'ERASE') { input.focus(); input.placeholder = 'Type ERASE first'; return; }
    el.onclick = null;
    await eraseAll();
    resolveLock('erased');
    await welcome();
    location.reload();
  };
}

/* ---------- welcome (first launch, or no data on this phone) ---------- */
function welcome() {
  return new Promise((resolve) => {
    const el = overlay();
    el.hidden = false;
    el.innerHTML = `${MARK}<h1>Shift Checklist</h1>
      <p>Record each task on a support shift, then turn it into a plain case note to paste into your organisation's system.<br><br>There's no data on this phone yet. Everything you add stays on this phone.</p>
      <div class="stack">
        <a class="button button-fill button-large" data-a="sample">Try It with a Sample Client</a>
        <a class="button button-tonal button-large" data-a="fresh">Start Fresh</a>
        <a class="button button-large" data-a="import">Import Backup</a>
      </div>`;
    el.onclick = async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      if (a.dataset.a === 'import') {
        el.onclick = null;
        const ok = await importBackupFlow({ skipConfirm: true });
        if (ok) { location.reload(); return; }
        resolve(welcome());
        return;
      }
      el.onclick = null;
      if (a.dataset.a === 'sample') await seedSample();
      await setNewPasscode(null);
      await setSetting('setupDone', true);
      await setSetting('installedAt', new Date().toISOString());
      hideOverlay();
      resolve();
    };
  });
}

/* ---------- start-up ---------- */
let hiddenAt = null;
export async function startSecurity() {
  if (isEmpty()) await welcome();
  else if (!S.settings.passcode && !S.settings.passcodeOff) await setNewPasscode(null);
  else if (S.settings.passcode) await lockNow();

  // Auto-lock after the chosen time in the background (default 5 minutes).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt == null) return;
    const mins = Number(S.settings.autoLock ?? 5);
    if (Date.now() - hiddenAt >= mins * 60000) lockNow();
    hiddenAt = null;
  });
}

export async function turnPasscodeOff() {
  if (!(await verifyPasscode('Enter passcode to turn it off'))) return false;
  await setSetting('passcode', null);
  await setSetting('passcodeOff', true);
  return true;
}
export async function changePasscode() {
  if (!(await verifyPasscode('Enter current passcode'))) return false;
  const ok = await setNewPasscode('Cancel');
  return ok;
}
export async function turnPasscodeOn() {
  const ok = await setNewPasscode('Cancel');
  if (ok) await setSetting('passcodeOff', false);
  return ok;
}
