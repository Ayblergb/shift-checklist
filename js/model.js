// Read helpers and shift rules (spec sections 02 and 03).
import { S, put, putMany, remove, newEntryBase } from './db.js';
import { uid, today, nowHM, timeZone } from './util.js';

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

/** Shift start/end for a day: a time change made that day, else the usual times. */
export function todaysTimes(client, date = today()) {
  if (client.timesOverride && client.timesOverride.date === date) return { start: client.timesOverride.start, end: client.timesOverride.end };
  return { start: client.shiftStart || '', end: client.shiftEnd || '' };
}

/** A client's checklist for one date (one per client per day). */
export function dayFor(clientId, date = today()) {
  return S.shifts
    .filter((s) => s.clientId === clientId && s.date === date)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0] || null;
}

/** Marked complete? Complete days stay editable. */
export const isComplete = (shift) => !!shift && shift.status === 'finished';

/** The checklist the overview shows. Nothing is ever locked. */
export function shiftState(clientId, date = today()) {
  return { shift: dayFor(clientId, date), locked: false, stale: null };
}

/** Every saved day (newest first), for one client or all clients. */
export function savedDays(clientId) {
  return S.shifts
    .filter((s) => (!clientId || s.clientId === clientId) && getClient(s.clientId))
    .filter((s) => isComplete(s) || entriesFor(s.id).length > 0)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.startedAt).localeCompare(String(a.startedAt)));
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
  if (isComplete(shift)) return 0;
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

/** A fresh copy of the client's task template for this date, made on the first record. */
export async function ensureShift(client, date = today()) {
  const existing = dayFor(client.id, date);
  if (existing) return existing;
  const times = todaysTimes(client, date);
  const shift = {
    id: uid(),
    clientId: client.id,
    date,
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

/** Delete a day: its records, note and the day itself. */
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

/** Automatic clean-up: days (and their notes) older than the setting. Clients and templates are kept. */
export async function cleanUp(keepDays) {
  const cutoff = Date.now() - keepDays * 86400000;
  const t = today();
  const old = S.shifts.filter((s) => s.date !== t && new Date(s.date + 'T23:59:59').getTime() < cutoff);
  const ids = new Set(old.map((s) => s.id));
  const oldNotes = S.notes.filter((n) => ids.has(n.shiftId));
  const oldEntries = S.entries.filter((e) => ids.has(e.shiftId));
  if (oldNotes.length) await remove('notes', oldNotes.map((n) => n.id));
  if (oldEntries.length) await remove('entries', oldEntries.map((e) => e.id));
  if (ids.size) await remove('shifts', [...ids]);
  return old.length;
}

export { putMany };
