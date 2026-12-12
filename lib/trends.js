// Trends: weeks and days of what Health already knows. Pure; tested in tests/trends.test.js.
//
// Weeks start on Monday (as in Jersey). A week with no record of something is
// null, not 0, so a gap in the Journal never looks like a lazy week.

const DAY = 86400000;
const toDate = (iso) => new Date(iso + "T12:00:00Z");
const iso = (d) => d.toISOString().slice(0, 10);

export function addDays(isoDay, n) { return iso(new Date(toDate(isoDay).getTime() + n * DAY)); }

/** The Monday of the week holding this day. */
export function weekOf(isoDay) {
  const d = toDate(isoDay);
  return addDays(isoDay, -((d.getUTCDay() + 6) % 7));
}

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Every Monday from the week of `from` to the week of `to`. */
export function weeksBetween(from, to) {
  const out = [];
  for (let w = weekOf(from); w <= to; w = addDays(w, 7)) out.push(w);
  return out;
}

const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/**
 * Health days (from the server) → one row a week.
 * @returns {{week:string, days:number, swims:number, saunas:number, classes:number, sessions:number,
 *            active_minutes:number, meditation_minutes:number, sleep:number|null, stress:number|null}[]}
 */
export function weekly(days, from, to) {
  const rows = new Map(weeksBetween(from, to).map((w) => [w, { week: w, days: 0, swims: 0, saunas: 0, classes: 0, sessions: 0, active_minutes: 0, meditation_minutes: 0, _sleep: [], _stress: [] }]));
  for (const d of days ?? []) {
    if (d.date < from || d.date > to) continue;
    const r = rows.get(weekOf(d.date));
    if (!r) continue;
    r.days++;
    for (const a of d.activities ?? []) {
      r.sessions++;
      if (a.kind === "swim") r.swims++;
      else if (a.kind === "sauna") r.saunas++;
      else if (a.kind === "class") r.classes++;
      if (a.kind !== "sauna") r.active_minutes += a.minutes ?? 0;
    }
    if (d.meditation) r.meditation_minutes += d.meditation.minutes ?? 0;
    if (d.sleep != null) r._sleep.push(d.sleep);
    if (d.stress != null) r._stress.push(d.stress);
  }
  return [...rows.values()].map(({ _sleep, _stress, ...r }) => ({ ...r, sleep: avg(_sleep), stress: avg(_stress) }));
}

/** One value a day (null where there is none), for sleep, stress or food. */
export function daily(rows, key, from, to) {
  const by = new Map((rows ?? []).map((r) => [r.date, r[key] ?? null]));
  return daysBetween(from, to).map((date) => ({ date, value: by.has(date) ? by.get(date) : null }));
}

/** The figures under a chart: average over the days that have a value, and how many days. */
export function summary(series) {
  const vals = series.map((p) => p.value).filter((v) => v != null);
  return { average: avg(vals), days: vals.length, total: vals.reduce((a, b) => a + b, 0) };
}

/** Days over a limit, among the days that have a value. */
export function daysOver(series, limit) {
  if (!limit) return 0;
  return series.filter((p) => p.value != null && p.value > limit).length;
}

/** The ranges the page offers. */
export const RANGES = [
  { id: "4w", label: "4 weeks", days: 28 },
  { id: "3m", label: "3 months", days: 91 },
];
export function rangeFrom(today, id) {
  const r = RANGES.find((x) => x.id === id) ?? RANGES[0];
  return addDays(today, -(r.days - 1));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "7 Dec": short labels for an axis, in the family date style. */
export function shortDay(isoDay) {
  const [, m, d] = isoDay.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}
