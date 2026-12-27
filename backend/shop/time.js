// Business days in the shop's own time zone. A day is a "YYYY-MM-DD" text.
const cache = new Map();
function offset(ms, zone) {
  if (zone === "Asia/Kolkata") return 19800000; // no summer time
  let f = cache.get(zone);
  if (!f) cache.set(zone, (f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })));
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}
/** clock: { zone, dayStartMinutes }. With 240, a sale at 02:00 still belongs to the day before. */
export const dayOf = (ms, { zone, dayStartMinutes = 0 }) => new Date(ms + offset(ms, zone) - dayStartMinutes * 60000).toISOString().slice(0, 10);
export function startOf(day, { zone, dayStartMinutes = 0 }) {
  const wall = Date.parse(day + "T00:00:00Z") + dayStartMinutes * 60000;
  let ms = wall - offset(wall, zone);
  return wall - offset(ms, zone);
}
export const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
/** Monday = 0 */
export const weekday = (day) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
export const isDay = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const monthStart = (day) => day.slice(0, 8) + "01";
export const monthEnd = (day) => { const [y, m] = day.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
export const minutesOf = (ms, clock) => Math.floor((ms - startOf(dayOf(ms, clock), clock)) / 60000);

/** Named periods. `elapsed` cuts the comparison at the same time of day, so a
 *  running day or week is never compared with a complete one. */
export function period(name, now, clock) {
  const today = dayOf(now, clock), into = now - startOf(today, clock);
  const running = (from, back) => ({ from, to: today, until: now, compare: { from: addDays(from, -back), to: addDays(today, -back), until: startOf(addDays(today, -back), clock) + into } });
  const done = (from, to, cFrom, cTo) => ({ from, to, until: null, compare: { from: cFrom, to: cTo, until: null } });
  const monday = addDays(today, -weekday(today)), first = monthStart(today), prevLast = addDays(first, -1), prevFirst = monthStart(prevLast);
  if (name === "today") return running(today, 1);
  if (name === "yesterday") return done(addDays(today, -1), addDays(today, -1), addDays(today, -2), addDays(today, -2));
  if (name === "thisWeek") return running(monday, 7);
  if (name === "lastWeek") return done(addDays(monday, -7), addDays(monday, -1), addDays(monday, -14), addDays(monday, -8));
  if (name === "thisMonth") {
    // the same number of days into the previous month, never past its end
    const n = daysBetween(first, today), to = addDays(prevFirst, n) > prevLast ? prevLast : addDays(prevFirst, n);
    return { from: first, to: today, until: now, compare: { from: prevFirst, to, until: addDays(prevFirst, n) > prevLast ? null : startOf(to, clock) + into } };
  }
  if (name === "lastMonth") { const c = addDays(prevFirst, -1); return done(prevFirst, prevLast, monthStart(c), c); }
  const n = /^last(\d+)$/.exec(name)?.[1];
  if (n) return running(addDays(today, 1 - n), +n);
  throw Error("Unknown period " + name);
}
export function between(from, to, now, clock) {
  const n = daysBetween(from, to) + 1, today = dayOf(now, clock);
  return { from, to, until: to >= today ? now : null, compare: { from: addDays(from, -n), to: addDays(from, -1), until: null } };
}
