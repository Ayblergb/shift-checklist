// Day actions: swipe Done, Mark Complete, and keeping the case note in step with the records.
// Case note wording lives in notegen.js (spec section 05).
import { S, put, remove } from './db.js';
import {
  getClient, getShift, ensureShift, saveEntry, restoreEntry, entriesFor, entryMap, shiftState, counts, noteForShift, groupTasks,
} from './model.js';
import { buildNote } from './notegen.js';
import { toast, ask } from './ui.js';
import { uid, nowHM, today, clientName, plural } from './util.js';

/** Swipe right: Done, Independent, 0 prompts, time now, with Undo for 4 seconds (R03.1, R03.2). */
export async function swipeDone(client, task, date = today()) {
  const before = shiftState(client.id, date);
  const shift = await ensureShift(client, date);
  const created = !before.shift;
  const asks = task.asks || { who: true, prompts: true, time: true };
  const prev = entryMap(shift.id)[task.id];
  const { entry, previous } = await saveEntry(shift, task, {
    outcome: 'done',
    who: asks.who ? 'independent' : null,
    prompts: asks.prompts && S.settings.askPrompts !== false ? 0 : null,
    time: asks.time ? nowHM() : null,
    note: prev ? prev.note : '',
  });
  toast('Marked done', {
    undo: async () => {
      await restoreEntry(entry.id, previous);
      if (created && entriesFor(shift.id).length === 0) await remove('shifts', shift.id);
      toast('Undone');
    },
  });
}

/** Everything the templates need for one shift. */
export function noteInput(shift) {
  const client = getClient(shift.clientId);
  const m = entryMap(shift.id);
  const groups = groupTasks(shift.clientId, shift).map((g) => ({
    name: g.cat.name,
    rows: g.tasks.map((t) => {
      const e = m[t.id] || null;
      return {
        noun: (e && e.noteNoun) || t.noteNoun || t.name,
        phrase: (e && e.notePhrase) || t.notePhrase || `completed ${t.name}`,
        entry: e,
      };
    }),
  }));
  return {
    clientName: clientName(client),
    firstName: client ? client.firstName : '',
    date: shift.date,
    start: shift.start,
    end: shift.end,
    workerName: S.settings.workerName || '',
    includeTimes: !!S.settings.includeTimes,
    groups,
  };
}

export const generateNote = (shift) => buildNote(noteInput(shift));

/**
 * Make sure an in-progress shift has a draft note that matches its records.
 * If records changed and the worker hasn't typed in the note, it regenerates silently.
 * Returns { note, changed } where changed means "Records changed since this note was written".
 */
export async function syncDraft(shift) {
  const gen = generateNote(shift);
  let n = noteForShift(shift.id);
  if (!n) {
    n = { id: uid(), shiftId: shift.id, clientId: shift.clientId, draftText: gen, draftGenerated: gen, draftEdited: false, savedText: null, savedAt: null, updatedAt: null };
    await put('notes', n);
    return { note: n, changed: false };
  }
  if (n.draftText == null) {
    // Notes saved before Mark Complete existed: keep the saved wording as the note.
    n = n.savedText
      ? { ...n, draftText: n.savedText, draftGenerated: gen, draftEdited: n.savedText !== gen }
      : { ...n, draftText: gen, draftGenerated: gen, draftEdited: false };
    await put('notes', n);
    return { note: n, changed: false };
  }
  if (n.draftGenerated !== gen) {
    if (!n.draftEdited) {
      n = { ...n, draftText: gen, draftGenerated: gen };
      await put('notes', n);
      return { note: n, changed: false };
    }
    return { note: n, changed: true };
  }
  return { note: n, changed: false };
}

/** Mark Complete (or not). Nothing locks: the day can still be changed afterwards. */
export async function setComplete(client, date, complete) {
  let shift = shiftState(client.id, date).shift;
  if (complete) {
    const c = counts(client.id, shift);
    if (c.todo > 0 && c.todo < c.total) {
      const go = await ask(`${plural(c.todo, 'task', 'tasks')} not recorded`, '', 'Go Back', 'Mark Complete');
      if (!go) return;
    }
    shift = await ensureShift(client, date);
    await put('shifts', { ...getShift(shift.id), status: 'finished', finishedAt: new Date().toISOString() });
    toast('Marked complete');
  } else if (shift) {
    await put('shifts', { ...getShift(shift.id), status: 'in_progress', finishedAt: null });
    toast('Marked not complete');
  }
}
