// On-device storage (spec section 02 and 07).
// Everything lives in IndexedDB on this phone. A copy is kept in memory (S) so screens
// can read synchronously; every write goes to IndexedDB straight away.

import { uid, timeZone } from './util.js';

const DB_NAME = 'shift-checklist';
const DB_VERSION = 1;
export const STORES = ['clients', 'categories', 'tasks', 'shifts', 'entries', 'notes'];

export const DEFAULT_SETTINGS = {
  workerName: '',
  passcode: null, // { salt, hash } — never the passcode itself
  autoLock: 5, // minutes in the background before locking; 0 = immediately
  keepDays: 90, // saved notes and shift records older than this are deleted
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
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      STORES.forEach((name) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(storeNames, mode, fn) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(storeNames, mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    result = fn(t);
  }));
}

function getAll(store) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  }));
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
  return tx([store], 'readwrite', (t) => { t.objectStore(store).put(JSON.parse(JSON.stringify(obj))); });
}

export function putMany(store, objs) {
  objs.forEach((obj) => {
    const list = S[store];
    const i = list.findIndex((x) => x.id === obj.id);
    if (i >= 0) list[i] = obj; else list.push(obj);
  });
  emitChange();
  return tx([store], 'readwrite', (t) => { const os = t.objectStore(store); objs.forEach((o) => os.put(JSON.parse(JSON.stringify(o)))); });
}

export function remove(store, ids) {
  const set = new Set([].concat(ids));
  S[store] = S[store].filter((x) => !set.has(x.id));
  emitChange();
  return tx([store], 'readwrite', (t) => { const os = t.objectStore(store); set.forEach((id) => os.delete(id)); });
}

export function setSetting(key, value) {
  S.settings[key] = value;
  emitChange();
  return tx(['kv'], 'readwrite', (t) => { t.objectStore('kv').put({ key, value }); });
}

/** Everything, as plain data, for Export Backup. */
export function snapshot() {
  const out = { settings: { ...S.settings } };
  STORES.forEach((n) => { out[n] = JSON.parse(JSON.stringify(S[n])); });
  return out;
}

/** Replace everything on this phone (Import Backup). Passcode on this phone is kept. */
export async function replaceAll(data) {
  const keepPass = S.settings.passcode;
  await tx([...STORES, 'kv'], 'readwrite', (t) => {
    STORES.forEach((n) => {
      const os = t.objectStore(n);
      os.clear();
      (data[n] || []).forEach((o) => os.put(o));
    });
    const kv = t.objectStore('kv');
    kv.clear();
    const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}), passcode: keepPass, setupDone: true };
    Object.entries(settings).forEach(([key, value]) => kv.put({ key, value }));
  });
  await load();
  emitChange();
}

/** Delete every record (Forgot passcode). */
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
