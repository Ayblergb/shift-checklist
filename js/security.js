// Start-up, the backup password screen, and the 6-digit keypad (for backups made before passwords).
// The app passcode, lock screen and welcome screen were removed at Aydin's request (3 Dec 2026).
import { S, isEmpty, seedSample, setSetting } from './db.js';

const overlay = () => document.getElementById('lock');
const MARK = '<div class="app-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="4.5" width="14" height="17" rx="2.5"/><path d="M9 4.5V3.5h6v1M8.5 10.5l1.2 1.2 2-2.2M13.5 11h2.5M8.5 15.5l1.2 1.2 2-2.2M13.5 16h2.5"/></svg></div>';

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

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Password screen for backups. Resolves with the password, or null if cancelled.
 * opts: { title, text, confirm: ask twice, submit, validate: async (pw, again) => error|null }
 */
export function passwordForm(opts) {
  return new Promise((resolve) => {
    const el = overlay();
    el.hidden = false;
    el.innerHTML = `${MARK}<h1>${esc(opts.title)}</h1><p>${esc(opts.text)}</p>
      <form class="pw-form" novalidate autocomplete="off">
        <input type="password" name="pw" aria-label="Password" placeholder="Password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
        ${opts.confirm ? '<input type="password" name="again" aria-label="Password again" placeholder="Password again" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">' : ''}
        <label class="pw-show"><input type="checkbox" name="show"> Show password</label>
        <div class="err" role="alert"></div>
        <div class="pw-btns">
          <button type="button" class="ghost" data-k="cancel">Cancel</button>
          <button type="submit" class="pw-go">${esc(opts.submit || 'Continue')}</button>
        </div>
      </form>`;
    const form = el.querySelector('form');
    const err = el.querySelector('.err');
    const go = el.querySelector('.pw-go');
    const fields = [...form.querySelectorAll('input[type=password]')];
    let busy = false;
    const finish = (val) => { cleanup(); resolve(val); };
    const onSubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const pw = form.pw.value;
      const again = form.again ? form.again.value : null;
      busy = true; go.disabled = true; go.textContent = 'Working…'; err.textContent = '';
      let problem = null;
      try { problem = opts.validate ? await opts.validate(pw, again) : null; } catch (x) { problem = String(x && x.message || x); }
      busy = false; go.disabled = false; go.textContent = opts.submit || 'Continue';
      if (problem) { err.textContent = problem; fields[0].focus(); return; }
      finish(pw);
    };
    const onClick = (e) => { if (e.target.closest('[data-k="cancel"]') && !busy) finish(null); };
    const onShow = () => fields.forEach((f) => { f.type = form.show.checked ? 'text' : 'password'; });
    const onKey = (e) => { if (e.key === 'Escape' && !busy) finish(null); };
    form.addEventListener('submit', onSubmit);
    form.show.addEventListener('change', onShow);
    const onInput = () => { if (!busy) err.textContent = ''; };
    form.addEventListener('input', onInput);
    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    setTimeout(() => fields[0].focus(), 50);
    function cleanup() {
      form.removeEventListener('submit', onSubmit);
      form.removeEventListener('input', onInput);
      el.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    }
  });
}

export function hideOverlay() { const el = overlay(); el.hidden = true; el.innerHTML = ''; }

/* ---------- start-up ---------- */
export async function startSecurity() {
  // No welcome screen: the app opens straight to Clients.
  // (Add ?sample=1 to the link to load the Declan R. sample client on an empty phone, for testing.)
  if (isEmpty()) {
    if (/[?&]sample=1/.test(location.search)) await seedSample();
    await setSetting('setupDone', true);
    await setSetting('installedAt', new Date().toISOString());
  }
  // Phones that set a passcode before it was removed: forget it, so nobody is locked out.
  if (S.settings.passcode) await setSetting('passcode', null);
}
