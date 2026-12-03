// Small helpers shared by every screen: ids, dates and times.
// Dates read "Wed 3 Dec" and times "9:00 am", in the phone's time zone (spec rule G.3).

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n) => String(n).padStart(2, '0');

/** Local date as YYYY-MM-DD. */
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = () => dateKey(new Date());

export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Local time now as HH:MM. */
export function nowHM(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "07:40" → "7:40 am". */
export function fmtTime(hm) {
  if (!hm) return '';
  let [h, m] = hm.split(':').map(Number);
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${pad(m)} ${ap}`;
}

/** "2026-12-03" → "Wed 3 Dec". */
export function fmtDateShort(key) {
  const d = parseDateKey(key);
  return `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "2026-12-03" → "Wednesday 3 December 2026". */
export function fmtDateLong(key) {
  const d = parseDateKey(key);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "2026-12-03" → "December 2026". */
export function fmtMonth(key) {
  const d = parseDateKey(key);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** ISO timestamp → "3:04 pm" in local time. */
export function fmtClock(iso) {
  return fmtTime(nowHM(new Date(iso)));
}

export function shiftRange(start, end) {
  if (!start && !end) return '';
  if (!end) return fmtTime(start);
  return `${fmtTime(start)} – ${fmtTime(end)}`;
}

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const timeZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
};

export function daysBetween(aKey, bKey) {
  return Math.round((parseDateKey(bKey) - parseDateKey(aKey)) / 86400000);
}

export function initials(client) {
  return ((client.firstName || '?').charAt(0) + (client.lastInitial || '').charAt(0)).toUpperCase();
}

export function clientName(client) {
  if (!client) return '';
  return client.lastInitial ? `${client.firstName} ${client.lastInitial}.` : client.firstName;
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}
