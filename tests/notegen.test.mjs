// Checks the case note matches the spec's sample shift word for word (acceptance item 8).
import { buildNote, sentence } from '../js/notegen.js';
import assert from 'node:assert/strict';

const R = (noun, phrase, entry) => ({ noun, phrase, entry });
const input = {
  clientName: 'Declan R.', firstName: 'Declan', date: '2026-12-03', start: '09:00', end: '15:00', workerName: '', includeTimes: false,
  groups: [
    { name: 'Morning routine', rows: [
      R('Brushing teeth', 'brushed his teeth', { outcome: 'done', who: 'independent', prompts: 0 }),
      R('Making the bed', 'made his bed', { outcome: 'done', who: 'assisted', prompts: 2 }),
      R('Showering', 'had a shower', { outcome: 'done', who: 'worker', prompts: 3 }),
      R('Getting dressed', 'got dressed', { outcome: 'done', who: 'independent', prompts: 1 }),
    ] },
    { name: 'Meals', rows: [
      R('Breakfast', 'ate breakfast', { outcome: 'done', who: 'assisted', prompts: 1 }),
      R('Lunch preparation', 'prepared lunch', { outcome: 'not_done', reason: 'Unwell', note: 'Said he had a headache and wanted to rest.' }),
      R('Washing the dishes', 'washed the dishes', null),
    ] },
    { name: 'Community', rows: [
      R('Walking to the shops', 'walked to the shops', { outcome: 'done', who: 'independent', prompts: 0 }),
      R('Buying groceries', 'bought the groceries', null),
      R('Paying at the checkout', 'paid at the checkout', null),
    ] },
  ],
};
const expected = ['Case note: Declan R.', /* spec says Wednesday, but 3 Dec 2026 is a Thursday */ 'Thursday 3 December 2026, 9:00 am to 3:00 pm', '',
  'Morning routine: Declan brushed his teeth independently. Declan made his bed with partial assistance after 2 prompts. Showering was completed by the support worker after 3 prompts were given. Declan got dressed independently after 1 prompt.',
  'Meals: Declan ate breakfast with partial assistance after 1 prompt. Lunch preparation was not completed. Reason: unwell. Said he had a headache and wanted to rest.',
  'Community: Declan walked to the shops independently.', '',
  'Not recorded: Washing the dishes, Buying groceries, Paying at the checkout.', '',
  '6 of 10 tasks completed: 3 independently, 2 with partial assistance, 1 by the support worker. 1 not completed.'].join('\n');
assert.equal(buildNote(input), expected);

// Spec template table
const D = 'Declan';
const bed = (entry) => sentence(D, R('Making the bed', 'made his bed', entry), false);
assert.equal(bed({ outcome: 'done', who: 'independent', prompts: 1 }), 'Declan made his bed independently after 1 prompt.');
assert.equal(bed({ outcome: 'done', who: 'assisted', prompts: 0 }), 'Declan made his bed with partial assistance.');
assert.equal(bed({ outcome: 'done', who: 'worker', prompts: 0 }), 'Making the bed was completed by the support worker.');
assert.equal(bed({ outcome: 'done', who: 'worker', prompts: 1 }), 'Making the bed was completed by the support worker after 1 prompt was given.');
assert.equal(bed({ outcome: 'done', who: null, prompts: null }), 'Declan made his bed.');
assert.equal(bed({ outcome: 'done', who: null, prompts: 2 }), 'Declan made his bed after 2 prompts.');
const lunch = (entry) => sentence(D, R('Lunch preparation', 'prepared lunch', entry), false);
assert.equal(lunch({ outcome: 'not_done', reason: 'GP appointment ran over', note: '' }), 'Lunch preparation was not completed. Reason: GP appointment ran over.');
assert.equal(lunch({ outcome: 'not_done', reason: '', note: 'said he had a headache' }), 'Lunch preparation was not completed. Said he had a headache.');
assert.equal(sentence(D, R('Water plants', 'completed Water plants', { outcome: 'done', who: 'independent', prompts: 0 }), false), 'Declan completed Water plants independently.');
assert.equal(sentence(D, R('Make bed', 'made his bed', { outcome: 'done', who: 'independent', prompts: 0, time: '07:40' }), true), 'Declan made his bed independently at 7:40 am.');

// Nothing recorded, everything recorded, all not done, singular
const none = buildNote({ ...input, groups: input.groups.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, entry: null })) })) });
assert.ok(none.endsWith('No tasks were recorded this shift.'));
const allNot = buildNote({ ...input, groups: input.groups.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, entry: { outcome: 'not_done', reason: 'Refused' } })) })) });
assert.ok(allNot.includes('All tasks were recorded.'));
assert.ok(allNot.endsWith('0 of 10 tasks completed: 0 independently, 0 with partial assistance, 0 by the support worker. 10 not completed.'));
const one = buildNote({ ...input, workerName: 'Sam', groups: [{ name: 'Meals', rows: [R('Breakfast', 'ate breakfast', { outcome: 'done', who: 'independent', prompts: 0 })] }] });
assert.ok(one.includes('Support worker: Sam'));
assert.ok(one.endsWith('1 of 1 task completed: 1 independently, 0 with partial assistance, 0 by the support worker.'));
console.log('notegen: all checks passed');
