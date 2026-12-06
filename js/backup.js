// Export and Import Backup (spec section 07 "Backup and clean-up").
// One plain file with setup, shifts and notes. No password (Aydin's choice, Dec 2026).
// Backups made before then (format 1) were locked with 6 digits; those still open, with the keypad.
import { S, snapshot, replaceAll, setSetting } from './db.js';
import { toast, alertMsg, app } from './ui.js';
import { keypad, hideOverlay } from './security.js';
import { today } from './util.js';

const FORMAT = 3;

/** The backup file's contents: plain JSON, no password. */
export function makeBackup(data) {
  return { app: 'shift-checklist', format: FORMAT, createdAt: new Date().toISOString(), data };
}

/* ---------- older locked backups (format 1, 6 digits) ---------- */
const b64 = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const OLD_ROUNDS = 200000;

async function keyFrom(code, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: OLD_ROUNDS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Only used by the tests, to make an older-style locked backup and check it still opens. */
export async function makeOldLockedBackup(data, code) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(code, salt), new TextEncoder().encode(JSON.stringify(data)));
  return { app: 'shift-checklist', format: 1, createdAt: new Date().toISOString(), salt: b64(salt), iv: b64(iv), data: b64(cipher) };
}

export async function unlockOldBackup(file, code) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, await keyFrom(code, unb64(file.salt)), unb64(file.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

const isOldLocked = (file) => typeof file.data === 'string' && !!file.salt && !!file.iv;
const looksLikeData = (d) => !!d && typeof d === 'object' && Array.isArray(d.clients);

/** Export Backup: makes one file and opens the share sheet (Files, AirDrop…). */
export async function exportBackup() {
  const data = snapshot();
  delete data.settings.passcode;
  const payload = makeBackup(data);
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
 * No password. Only an older locked backup asks for its 6 digits; wrong digits change nothing.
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
      if (isOldLocked(parsed)) {
        // A backup made before passwords were removed: it needs the 6 digits it was locked with.
        const code = await keypad({
          title: 'Older backup',
          text: 'This backup was made with an older version and is locked. Enter the 6 digits you chose when you made it.',
          cancel: 'Cancel',
          validate: async (c) => { try { data = await unlockOldBackup(parsed, c); return null; } catch (e) { return 'Those digits didn\'t open the backup'; } },
        });
        hideOverlay();
        if (code == null || !data) { resolve(false); return; }
      } else {
        data = parsed.data;
      }
      if (!looksLikeData(data)) {
        await alertMsg('Not a backup', 'That file isn\'t a Shift Checklist backup.');
        resolve(false); return;
      }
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
      <div><b>${text}</b></div>
      <div class="btns"><a class="button button-fill button-small" @click=${() => exportBackup()}>Back Up Now</a></div>
    </div>`;
}
