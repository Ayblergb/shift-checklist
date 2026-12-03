// Read helpers and shift rules (spec sections 02 and 03).
import { S, put, putMany, remove, newEntryBase } from './db.js';
import { uid, today, nowHM, timeZone, daysBetween } from './util.js';

export const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

export const getClient = (id) => S.clients.find((c) => c.id === id);
export const getTask = (id) => S.tasks.find((t) => t.id === id);
export const getShift = (id) => S.shifts.find((s) => s.id === id);
export const getCategory = (id) => S.categories.find((c) => c.id === id);

export const activeClients = () => S.clients.filter((c) => !c.archived);
export const archivedClients = () => S.clients.filter((c) => c.archived);

export const activeCategories = (clientId) => S.categories.filter((c) => c.clientId === clientId && !c.deleted).sort(byOrder);
export const activeTasks = (clientId) => S.tasks.filter((t) => t.clientId === clientId && !t.deleted).sort(byOrder);
export const tasksInCategory = (catId) => S.tasks.filter((t) => t.categoryId === catId && !t.deleted).sort(byOrder);

export const entriesFor = (shiftId) => S.entries.filter((e) => e.shiftId === shiftId);
export function entryMap(shiftId) {
  const m = {};
  if (!shiftId) return m;
  entriesFor(shiftId).forEach((e) => { m[e.taskId] = e; });
  return m;
}
export const noteForShift = (shiftId) => S.notes.find((n) => n.shiftId === shiftId);

/** Does this client normally have a shift on this weekday? */
export function hasUsualShiftToday(client) {
  return Array.isArray(client.shiftDays) && client.shiftDays.includes(new Date().getDay());
}

/** Shift start/end to use today: a time change made today, else the usual times. */
export function todaysTimes(client) {
  if (client.timesOverride && client.timesOverride.date === today()) return { start: client.timesOverride.start, end: client.timesOverride.end };
  return { start: client.shiftStart || '', end: client.shiftEnd || '' };
}

const SIX_HOURS = 6 * 3600 * 1000;
function lastActivity(shift) {
  let t = new Date(shift.startedAt).getTime();
  entriesFor(shift.id).forEach((e) => { const x = new Date(e.savedAt).getTime(); if (x > t) t = x; });
  return t;
}

/**
 * The shift the overview shows for a client.
 * - An in-progress shift from today, or one from yesterday still being used
 *   (a shift that runs past midnight belongs to the day it started).
 * - Otherwise the latest finished shift from today, shown locked.
 * Returns { shift, locked, stale } where stale is an earlier unfinished shift.
 */
export function shiftState(clientId) {
  const mine = S.shifts.filter((s) => s.clientId === clientId);
  const t = today();
  let current = null;
  let stale = null;
  mine.filter((s) => s.status === 'in_progress').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).forEach((s) => {
    if (s.date === t) { if (!current) current = s; return; }
    const pastMidnight = daysBetween(s.date, t) === 1 && Date.now() - lastActivity(s) < SIX_HOURS;
    if (pastMidnight && !current) current = s;
    else if (!stale) stale = s;
  });
  if (current) return { shift: current, locked: false, stale };
  const finishedToday = mine.filter((s) => s.status === 'finished' && s.date === t).sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : -1))[0];
  if (finishedToday) return { shift: finishedToday, locked: true, stale };
  return { shift: null, locked: false, stale };
}

/** Tasks to show for a shift: active tasks, plus removed tasks that were recorded in it. */
export function shiftTasks(clientId, shift) {
  const tasks = activeTasks(clientId);
  if (!shift) return tasks;
  const ids = new Set(tasks.map((t) => t.id));
  const extra = entriesFor(shift.id).filter((e) => !ids.has(e.taskId)).map((e) => {
    const t = getTask(e.taskId);
    return { ...(t || {}), id: e.taskId, name: e.taskName, categoryId: (t && t.categoryId) || e.categoryId, removed: true, order: t ? t.order : 9999, asks: e.asks || { who: true, prompts: true, time: true } };
  });
  return tasks.concat(extra);
}

export function counts(clientId, shift) {
  const tasks = shiftTasks(clientId, shift);
  const m = entryMap(shift && shift.id);
  const c = { total: tasks.length, done: 0, notDone: 0, todo: 0, ind: 0, part: 0, worker: 0 };
  tasks.forEach((t) => {
    const e = m[t.id];
    if (!e) { c.todo++; return; }
    if (e.outcome === 'done') {
      c.done++;
      if (e.who === 'independent') c.ind++;
      else if (e.who === 'assisted') c.part++;
      else if (e.who === 'worker') c.worker++;
    } else c.notDone++;
  });
  return c;
}

/** Badge on the Clients list: tasks still To do in today's shift. */
export function todoBadge(client) {
  const { shift } = shiftState(client.id);
  if (!shift && !hasUsualShiftToday(client)) return 0;
  if (shift && shift.status === 'finished') return 0;
  return counts(client.id, shift).todo;
}

/** The first Save or swipe creates the shift (lifecycle "In progress"). */
/** Tasks grouped by category, in list order. Removed tasks keep their old category. */
export function groupTasks(clientId, shift) {
  const tasks = shiftTasks(clientId, shift);
  const cats = activeCategories(clientId).slice();
  const seen = new Set(cats.map((c) => c.id));
  tasks.forEach((t) => {
    if (!seen.has(t.categoryId)) {
      const c = getCategory(t.categoryId);
      cats.push(c || { id: t.categoryId, name: 'Other', order: 9999 });
      seen.add(t.categoryId);
    }
  });
  return cats.map((c) => ({ cat: c, tasks: tasks.filter((t) => t.categoryId === c.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) }))
    .filter((g) => g.tasks.length > 0);
}

export async function ensureShift(client) {
  const st = shiftState(client.id);
  if (st.shift && !st.locked) return st.shift;
  const times = todaysTimes(client);
  const shift = {
    id: uid(),
    clientId: client.id,
    date: today(),
    start: times.start,
    end: times.end,
    status: 'in_progress',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    firstSavedAt: null,
    tz: timeZone(),
  };
  await put('shifts', shift);
  return shift;
}

/** Save (or replace) the record for one task in a shift. */
export async function saveEntry(shift, task, values) {
  const existing = entriesFor(shift.id).find((e) => e.taskId === task.id);
  const cat = getCategory(task.categoryId);
  const base = existing ? { ...existing } : newEntryBase(shift, task, cat);
  if (!existing && task.removed) {
    // Should not happen: removed tasks only appear when already recorded.
  }
  const entry = {
    ...base,
    outcome: values.outcome,
    who: values.outcome === 'done' ? (values.who || null) : null,
    prompts: values.outcome === 'done' && values.prompts != null ? values.prompts : null,
    time: values.outcome === 'done' ? (values.time || (base.asks.time ? nowHM() : null)) : null,
    reason: values.outcome === 'not_done' ? (values.reason || '') : '',
    note: (values.note || '').slice(0, 500),
    savedAt: new Date().toISOString(),
    tz: timeZone(),
  };
  await put('entries', entry);
  return { entry, previous: existing || null };
}

export async function restoreEntry(entryId, previous) {
  if (previous) await put('entries', previous);
  else await remove('entries', entryId);
}

export async function clearEntry(shift, taskId) {
  const e = entriesFor(shift.id).find((x) => x.taskId === taskId);
  if (e) await remove('entries', e.id);
}

/** Discard an unfinished shift: its entries, draft and the shift itself. */
export async function discardShift(shift) {
  await remove('entries', entriesFor(shift.id).map((e) => e.id));
  const n = noteForShift(shift.id);
  if (n) await remove('notes', n.id);
  await remove('shifts', shift.id);
}

/** Bump how often a reason chip is used, so the most used move to the front. */
export async function bumpReason(client, reason) {
  if (!reason) return;
  const reasonUse = { ...(client.reasonUse || {}) };
  reasonUse[reason] = (reasonUse[reason] || 0) + 1;
  await put('clients', { ...client, reasonUse });
}

export function sortedReasons(client) {
  const use = client.reasonUse || {};
  const list = (client.reasons || []).map((r, i) => ({ r, i, n: use[r] || 0 }));
  list.sort((a, b) => (b.n - a.n) || (a.i - b.i));
  return list.map((x) => x.r);
}

/** Automatic clean-up: saved notes and finished shifts older than the setting. Setup is kept. */
export async function cleanUp(keepDays) {
  const cutoff = Date.now() - keepDays * 86400000;
  const oldShifts = S.shifts.filter((s) => s.status === 'finished' && new Date(s.finishedAt || s.startedAt).getTime() < cutoff);
  const ids = new Set(oldShifts.map((s) => s.id));
  const oldNotes = S.notes.filter((n) => ids.has(n.shiftId) || (n.savedAt && new Date(n.updatedAt || n.savedAt).getTime() < cutoff));
  oldNotes.forEach((n) => ids.add(n.shiftId));
  const oldEntries = S.entries.filter((e) => ids.has(e.shiftId) && (getShift(e.shiftId) || {}).status !== 'in_progress');
  if (oldNotes.length) await remove('notes', oldNotes.map((n) => n.id));
  if (oldEntries.length) await remove('entries', oldEntries.map((e) => e.id));
  const delShifts = [...ids].filter((id) => { const s = getShift(id); return s && s.status === 'finished'; });
  if (delShifts.length) await remove('shifts', delShifts);
  return oldNotes.length;
}

export { putMany };
