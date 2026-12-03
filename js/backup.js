// Export and Import Backup (spec section 07 "Backup and clean-up").
// One file with setup, shifts and notes, encrypted with a 6-digit backup password.
import { S, snapshot, replaceAll, setSetting } from './db.js';
import { toast, alertMsg, app } from './ui.js';
import { keypad, createCode, hideOverlay } from './security.js';
import { today } from './util.js';

const b64 = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function keyFrom(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBackup(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(password, salt);
  const plain = new TextEncoder().encode(JSON.stringify(data));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { app: 'shift-checklist', format: 1, createdAt: new Date().toISOString(), salt: b64(salt), iv: b64(iv), data: b64(cipher) };
}

export async function decryptBackup(file, password) {
  if (!file || file.app !== 'shift-checklist' || !file.data) throw new Error('not-backup');
  const key = await keyFrom(password, unb64(file.salt));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

/** Export Backup: makes one file and opens the share sheet (Files, AirDrop…). */
export async function exportBackup() {
  const pass = await createCode({
    title: 'Backup password',
    text: 'Choose 6 digits to lock the backup file. You\'ll need them to bring it back. They can be different from your app passcode.',
    again: 'Confirm backup password',
    cancel: 'Cancel',
  });
  hideOverlay();
  if (!pass) return false;
  const data = snapshot();
  delete data.settings.passcode;
  const payload = await encryptBackup(data, pass);
  const name = `shift-checklist-backup-${today()}.json`;
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Shift Checklist backup' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }
  } catch (e) {
    if (e && e.name === 'AbortError') { toast('Backup not saved'); return false; }
    await alertMsg('Couldn\'t share the backup', String(e && e.message || e));
    return false;
  }
  await setSetting('lastBackup', new Date().toISOString());
  toast('Backup made');
  return true;
}

function pickFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => { const f = input.files && input.files[0]; input.remove(); resolve(f || null); });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    input.click();
  });
}

/**
 * Import Backup: asks "Replace everything on this phone?" before it does anything.
 * A wrong password shows "That password didn't open the backup" and changes nothing.
 */
export function importBackupFlow({ skipConfirm = false } = {}) {
  return new Promise((resolve) => {
    const run = async () => {
      const fileP = pickFile(); // opened straight from the tap, so iOS allows it
      const file = await fileP;
      if (!file) { resolve(false); return; }
      let parsed;
      try { parsed = JSON.parse(await file.text()); } catch (e) { parsed = null; }
      if (!parsed || parsed.app !== 'shift-checklist') {
        hideOverlay();
        await alertMsg('Not a backup', 'That file isn\'t a Shift Checklist backup.');
        resolve(false); return;
      }
      let data = null;
      const code = await keypad({
        title: 'Backup password',
        text: 'Enter the 6 digits you chose when you made this backup.',
        cancel: 'Cancel',
        validate: async (c) => {
          try { data = await decryptBackup(parsed, c); return null; } catch (e) { return 'That password didn\'t open the backup'; }
        },
      });
      hideOverlay();
      if (code == null || !data) { resolve(false); return; }
      await replaceAll(data);
      await setSetting('lastBackup', parsed.createdAt || new Date().toISOString());
      toast('Backup imported');
      resolve(true);
    };
    if (skipConfirm) { run(); return; }
    const sheet = app().actions.create({
      buttons: [
        [
          { text: 'Replace everything on this phone? Clients, tasks, shifts and notes here will be swapped for the backup.', label: true },
          { text: 'Choose Backup File', color: 'red', onClick: () => run() },
        ],
        [{ text: 'Cancel', bold: true, onClick: () => resolve(false) }],
      ],
      on: { closed: (a) => a.destroy() },
    });
    sheet.open();
  });
}

export function daysSinceBackup() {
  if (!S.settings.lastBackup) return null;
  return Math.floor((Date.now() - new Date(S.settings.lastBackup).getTime()) / 86400000);
}

/** Reminder banner when the last backup is more than 7 days old. */
export function backupBanner($h) {
  if (!S.clients.length) return '';
  const days = daysSinceBackup();
  const installedDays = S.settings.installedAt ? (Date.now() - new Date(S.settings.installedAt).getTime()) / 86400000 : 0;
  if (days == null && installedDays <= 7) return '';
  if (days != null && days <= 7) return '';
  const text = days == null ? 'You haven\'t made a backup yet.' : `Last backup ${days} days ago.`;
  return $h`
    <div class="banner info" role="status">
      <div><b>${text}</b> iOS can clear website data when space runs low, so keep a backup file somewhere safe.</div>
      <div class="btns"><a class="button button-fill button-small" @click=${() => exportBackup()}>Back Up Now</a></div>
    </div>`;
}
