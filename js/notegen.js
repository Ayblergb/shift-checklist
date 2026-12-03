// Case note templates (spec section 05). Fixed sentences, no AI.
// Pure functions: the same records always give the same note.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function longDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DAYS[dt.getDay()]} ${d} ${MONTHS[m - 1]} ${y}`;
}
function time12(hm) {
  if (!hm) return '';
  let [h, m] = hm.split(':').map(Number);
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

/** Reasons start lower case, unless the first word is a name or an acronym ("GP appointment ran over"). */
export function lowerReason(r) {
  r = (r || '').trim();
  if (!r) return '';
  const first = r.split(/\s+/)[0];
  if (/^[A-Z][a-z'’-]*$/.test(first) && !(first.length > 1 && first === first.toUpperCase())) return r[0].toLowerCase() + r.slice(1);
  return r;
}

/** Notes are added as their own sentence, with a capital letter and a full stop added if missing. */
export function noteSentence(n) {
  n = (n || '').trim();
  if (!n) return '';
  n = n[0].toUpperCase() + n.slice(1);
  return ' ' + (/[.!?]$/.test(n) ? n : n + '.');
}

function promptsPart(n, worker) {
  if (!(n > 0)) return '';
  if (worker) return ` after ${n} prompt${n > 1 ? 's were' : ' was'} given`;
  return ` after ${n} prompt${n > 1 ? 's' : ''}`;
}

/** One task's sentence. row = { noun, phrase, entry }. */
export function sentence(name, row, includeTimes) {
  const e = row.entry;
  const at = includeTimes && e.time ? ` at ${time12(e.time)}` : '';
  if (e.outcome === 'done') {
    if (e.who === 'worker') return `${row.noun} was completed by the support worker${promptsPart(e.prompts, true)}${at}.${noteSentence(e.note)}`;
    const how = e.who === 'independent' ? ' independently' : e.who === 'assisted' ? ' with partial assistance' : '';
    return `${name} ${row.phrase}${how}${promptsPart(e.prompts)}${at}.${noteSentence(e.note)}`;
  }
  return `${row.noun} was not completed.${e.reason ? ` Reason: ${lowerReason(e.reason)}.` : ''}${noteSentence(e.note)}`;
}

/**
 * input = {
 *   clientName: "Declan R.", firstName: "Declan", date: "2026-12-03", start: "09:00", end: "15:00",
 *   workerName: "", includeTimes: false,
 *   groups: [{ name: "Morning routine", rows: [{ noun, phrase, entry|null }] }]
 * }
 */
export function buildNote(input) {
  const lines = [`Case note: ${input.clientName}`];
  let when = longDate(input.date);
  if (input.start) when += `, ${time12(input.start)}${input.end ? ` to ${time12(input.end)}` : ''}`;
  lines.push(when);
  if (input.workerName && input.workerName.trim()) lines.push(`Support worker: ${input.workerName.trim()}`);
  lines.push('');

  const pending = [];
  const c = { total: 0, done: 0, not: 0, ind: 0, part: 0, worker: 0 };
  const paras = [];
  input.groups.forEach((g) => {
    const sentences = [];
    g.rows.forEach((row) => {
      c.total++;
      if (!row.entry) { pending.push(row.noun); return; }
      if (row.entry.outcome === 'done') {
        c.done++;
        if (row.entry.who === 'independent') c.ind++;
        else if (row.entry.who === 'assisted') c.part++;
        else if (row.entry.who === 'worker') c.worker++;
      } else c.not++;
      sentences.push(sentence(input.firstName, row, input.includeTimes));
    });
    if (sentences.length) paras.push(`${g.name}: ${sentences.join(' ')}`);
  });

  if (c.done + c.not === 0) {
    lines.push('No tasks were recorded this shift.');
    return lines.join('\n');
  }
  lines.push(...paras);
  lines.push('');
  lines.push(pending.length ? `Not recorded: ${pending.join(', ')}.` : 'All tasks were recorded.');
  lines.push('');
  let totals = `${c.done} of ${c.total} ${c.total === 1 ? 'task' : 'tasks'} completed: ${c.ind} independently, ${c.part} with partial assistance, ${c.worker} by the support worker.`;
  if (c.not > 0) totals += ` ${c.not} not completed.`;
  lines.push(totals);
  return lines.join('\n');
}
