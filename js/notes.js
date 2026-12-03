// Shift actions: swipe Done, Finish Shift, Reopen. Case notes arrive in step 6.
import { S, remove } from './db.js';
import { ensureShift, saveEntry, restoreEntry, entriesFor, entryMap, shiftState } from './model.js';
import { toast } from './ui.js';
import { nowHM } from './util.js';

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

export const finishShift = () => toast('Case notes arrive in step 6');
export const reopenShift = () => {};
export const startAnotherShift = () => {};
