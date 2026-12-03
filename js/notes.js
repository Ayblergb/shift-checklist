// Shift actions: swipe Done, Finish Shift, Save to History, Reopen, Start another shift.
// Case note wording lives in notegen.js (spec section 05).
import { S, put, remove } from './db.js';
import {
  getClient, getShift, ensureShift, saveEntry, restoreEntry, entriesFor, entryMap, shiftState, counts, noteForShift, groupTasks,
} from './model.js';
import { buildNote } from './notegen.js';
import { toast, ask } from './ui.js';
import { uid, nowHM, clientName, plural } from './util.js';

/** Swipe right: Done, Independent, 0 prompts, time now, with Undo for 4 seconds (R03.1, R03.2). */
export async function swipeDone(client, task) {
  const before = shiftState(client.id);
  const shift = await ensureShift(client);
  const created = !before.shift || before.locked;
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
    n = { ...n, draftText: gen, draftGenerated: gen, draftEdited: false };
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

/** Finish Shift (lifecycle "Finishing"). */
export async function finishShift(client, router) {
  const st = shiftState(client.id);
  if (st.locked) return;
  let shift = st.shift;
  const c = counts(client.id, shift);
  if (c.done + c.notDone === 0) {
    const go = await ask('No tasks recorded', 'Finish anyway? The note will say no tasks were recorded.', 'Go Back', 'Finish');
    if (!go) return;
    shift = await ensureShift(client);
  } else if (c.todo > 0) {
    const go = await ask(`${plural(c.todo, 'task', 'tasks')} not recorded`, 'They\'ll be listed in the note.', 'Go Back', 'Finish');
    if (!go) return;
  }
  router.navigate(`/note/${shift.id}/`);
}

/** Save to History (lifecycle "Saved"): the shift is finished and its rows lock. */
export async function saveToHistory(shift, text) {
  const n = noteForShift(shift.id);
  const now = new Date().toISOString();
  await put('notes', {
    ...(n || { id: uid(), shiftId: shift.id, clientId: shift.clientId }),
    savedText: text,
    savedAt: (n && n.savedAt) || now, // saving again keeps the time it was first saved
    updatedAt: now,
    draftText: null, draftGenerated: null, draftEdited: false,
  });
  await put('shifts', { ...getShift(shift.id), status: 'finished', finishedAt: now, firstSavedAt: shift.firstSavedAt || now });
}

/** Reopen Shift: entries unlock; the saved note stays until Finish Shift is tapped again. */
export async function reopenShift(shift) {
  await put('shifts', { ...getShift(shift.id), status: 'in_progress', finishedAt: null });
  toast('Shift reopened');
}

/** Start another shift for the same client the same day. */
export async function startAnotherShift(client) {
  await ensureShift(client);
  toast('New shift started');
}
