// On-device storage (spec section 02 and 07).
// Everything lives in IndexedDB on this phone. A copy is kept in memory (S) so screens
// can read synchronously; every write goes to IndexedDB straight away.

import { uid, timeZone } from './util.js';

const DB_NAME = 'shift-checklist';
const DB_VERSION = 1;
export const STORES = ['clients', 'categories', 'tasks', 'shifts', 'entries', 'notes'];

export const DEFAULT_SETTINGS = {
  workerName: '',
  passcode: null, // no longer used: the app passcode was removed
  keepDays: 0, // 0 = keep forever; otherwise days older than this are deleted
  includeTimes: false,
  askPrompts: true,
  lastBackup: null,
  installedAt: null,
  setupDone: false,
};

/** In-memory mirror of the database. */
export const S = {
  clients: [],
  categories: [],
  tasks: [],
  shifts: [],
  entries: [],
  notes: [],
  settings: { ...DEFAULT_SETTINGS },
};

let dbp = null;
function openDB() {
  if (dbp) return dbp;
  const p = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      STORES.forEach((name) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // iOS can drop the connection while the app sits in the background
      // ("Connection to Indexed Database server lost"). Forget it, so the next
      // read or write opens a fresh one instead of failing until the app restarts.
      db.onclose = () => { if (dbp === p) dbp = null; };
      db.onversionchange = () => { try { db.close(); } catch (e) { /* */ } if (dbp === p) dbp = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  p.catch(() => { if (dbp === p) dbp = null; });
  dbp = p;
  return p;
}

/** Drop the current connection; the next call opens a new one. */
function resetDB() {
  const old = dbp;
  dbp = null;
  if (old) old.then((db) => { try { db.close(); } catch (e) { /* */ } }, () => {});
}

function attempt(storeNames, mode, fn) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    let t;
    try { t = db.transaction(storeNames, mode); } catch (e) { reject(e); return; }
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new DOMException('The save was cancelled', 'AbortError'));
    try { result = fn(t); } catch (e) { try { t.abort(); } catch (x) { /* */ } reject(e); }
  }));
}

/**
 * Run one transaction. If it fails (usually a lost connection on iOS), open a fresh
 * connection and try once more. Every write here is a put, delete or clear by id,
 * so running it twice is safe. A full phone won't be helped by retrying.
 */
async function tx(storeNames, mode, fn) {
  try {
    return await attempt(storeNames, mode, fn);
  } catch (e) {
    if (e && e.name === 'QuotaExceededError') throw e;
    resetDB();
    return attempt(storeNames, mode, fn);
  }
}

function getAll(store) {
  return tx([store], 'readonly', (t) => t.objectStore(store).getAll()).then((req) => req.result || []);
}

/* ---------- save failures ---------- */
// The screen shows a change straight away, then writes it to the phone. If that write
// still fails after the retry, the screen would be showing something that isn't saved.
// So: reload what's really stored (the screen then tells the truth) and tell the worker.
const saveErrorListeners = new Set();
export function onSaveError(fn) { saveErrorListeners.add(fn); return () => saveErrorListeners.delete(fn); }
function guard(p) {
  return p.catch(async (e) => {
    console.warn('Save failed', e);
    try { await load(); emitChange(); } catch (x) { /* the screen keeps what it has */ }
    saveErrorListeners.forEach((fn) => { try { fn(e); } catch (x) { console.error(x); } });
    const err = e instanceof Error || e instanceof DOMException ? e : new Error(String(e));
    try { err.scReported = true; } catch (x) { /* */ }
    throw err;
  });
}

/* ---------- change notifications ---------- */
const listeners = new Set();
let pending = false;
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emitChange() {
  if (pending) return;
  pending = true;
  Promise.resolve().then(() => { pending = false; listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); });
}

/* ---------- load ---------- */
export async function load() {
  for (const name of STORES) S[name] = await getAll(name);
  const kv = await getAll('kv');
  S.settings = { ...DEFAULT_SETTINGS };
  kv.forEach((row) => { S.settings[row.key] = row.value; });
  return S;
}

export function isEmpty() {
  return STORES.every((n) => S[n].length === 0) && !S.settings.setupDone;
}

/* ---------- writes ---------- */
export function put(store, obj) {
  const list = S[store];
  const i = list.findIndex((x) => x.id === obj.id);
  if (i >= 0) list[i] = obj; else list.push(obj);
  emitChange();
  return guard(tx([store], 'readwrite', (t) => { t.objectStore(store).put(JSON.parse(JSON.stringify(obj))); }));
}

export function putMany(store, objs) {
  objs.forEach((obj) => {
    const list = S[store];
    const i = list.findIndex((x) => x.id === obj.id);
    if (i >= 0) list[i] = obj; else list.push(obj);
  });
  emitChange();
  return guard(tx([store], 'readwrite', (t) => { const os = t.objectStore(store); objs.forEach((o) => os.put(JSON.parse(JSON.stringify(o)))); }));
}

export function remove(store, ids) {
  const set = new Set([].concat(ids));
  S[store] = S[store].filter((x) => !set.has(x.id));
  emitChange();
  return guard(tx([store], 'readwrite', (t) => { const os = t.objectStore(store); set.forEach((id) => os.delete(id)); }));
}

export function setSetting(key, value) {
  S.settings[key] = value;
  emitChange();
  return guard(tx(['kv'], 'readwrite', (t) => { t.objectStore('kv').put({ key, value }); }));
}

/** Everything, as plain data, for Export Backup. */
export function snapshot() {
  const out = { settings: { ...S.settings } };
  STORES.forEach((n) => { out[n] = JSON.parse(JSON.stringify(S[n])); });
  return out;
}

/** Replace everything on this phone (Import Backup). */
export async function replaceAll(data) {
  await tx([...STORES, 'kv'], 'readwrite', (t) => {
    STORES.forEach((n) => {
      const os = t.objectStore(n);
      os.clear();
      (data[n] || []).forEach((o) => os.put(o));
    });
    const kv = t.objectStore('kv');
    kv.clear();
    const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}), passcode: null, setupDone: true };
    Object.entries(settings).forEach(([key, value]) => kv.put({ key, value }));
  });
  await load();
  emitChange();
}

/** Delete every record. */
export async function eraseAll() {
  await tx([...STORES, 'kv'], 'readwrite', (t) => {
    [...STORES, 'kv'].forEach((n) => t.objectStore(n).clear());
  });
  await load();
  emitChange();
}

/* ---------- storage protection ---------- */
export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch (e) { /* not supported */ }
  return false;
}
export async function isPersisted() {
  try { if (navigator.storage && navigator.storage.persisted) return await navigator.storage.persisted(); } catch (e) { /* */ }
  return false;
}

/* ---------- sample data ---------- */
// Declan R. is sample data from the wireframe. No real client details.
export async function seedSample() {
  const clientId = uid();
  const client = {
    id: clientId,
    firstName: 'Declan',
    lastInitial: 'R',
    pronoun: 'he',
    shiftStart: '09:00',
    shiftEnd: '15:00',
    shiftDays: [0, 1, 2, 3, 4, 5, 6],
    archived: false,
    reasons: ['Refused', 'Unwell', 'Ran out of time', 'Not needed today', 'GP appointment ran over'],
    reasonUse: {},
    createdAt: new Date().toISOString(),
  };
  const cats = ['Morning routine', 'Meals', 'Community'].map((name, i) => ({ id: uid(), clientId, name, order: i, deleted: false }));
  const T = [
    [0, 'Brush teeth', 'brushed his teeth', 'Brushing teeth'],
    [0, 'Make bed', 'made his bed', 'Making the bed'],
    [0, 'Shower', 'had a shower', 'Showering'],
    [0, 'Get dressed', 'got dressed', 'Getting dressed'],
    [1, 'Breakfast', 'ate breakfast', 'Breakfast'],
    [1, 'Lunch preparation', 'prepared lunch', 'Lunch preparation'],
    [1, 'Wash dishes', 'washed the dishes', 'Washing the dishes'],
    [2, 'Walk to the shops', 'walked to the shops', 'Walking to the shops'],
    [2, 'Buy groceries', 'bought the groceries', 'Buying groceries'],
    [2, 'Pay at the checkout', 'paid at the checkout', 'Paying at the checkout'],
  ];
  const tasks = T.map(([c, name, phrase, noun], i) => ({
    id: uid(), clientId, categoryId: cats[c].id, name,
    notePhrase: phrase, phraseEdited: true, noteNoun: noun, nounEdited: true,
    asks: { who: true, prompts: true, time: true }, order: i, deleted: false,
  }));
  await put('clients', client);
  await putMany('categories', cats);
  await putMany('tasks', tasks);
  return client;
}

export function newEntryBase(shift, task, category) {
  return {
    id: uid(),
    shiftId: shift.id,
    taskId: task.id,
    // Name snapshots: renaming or deleting a task never rewrites history.
    taskName: task.name,
    categoryId: category ? category.id : task.categoryId,
    categoryName: category ? category.name : '',
    notePhrase: task.notePhrase,
    noteNoun: task.noteNoun,
    asks: { ...task.asks },
    tz: timeZone(),
  };
}
