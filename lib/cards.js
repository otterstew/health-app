// Cards that open (v1.14, Stew, 18 Dec 2026: "click on them to enlarge them and access more functionality
// beyond the summary"). Pure pieces for the enlarged view: its range, the facts under a history chart,
// a day's readings summed up, sleep stages as shares, the week by day.
import { addDays, summary } from "./trends.js";
import { STAGES } from "./watch.js";

/** The ranges an opened card offers; two weeks first. */
export const CARD_RANGES = [
  { id: "2w", label: "2 weeks", days: 14 },
  { id: "4w", label: "4 weeks", days: 28 },
  { id: "3m", label: "3 months", days: 91 },
];
export function cardFrom(date, id) {
  const r = CARD_RANGES.find((x) => x.id === id) ?? CARD_RANGES[0];
  return addDays(date, -(r.days - 1));
}

/** Facts under a history: average, the best and lowest day, and how many days reached a goal. */
export function facts(series, goal = null) {
  const s = summary(series), have = series.filter((p) => p.value != null);
  if (!have.length) return null;
  let best = have[0], least = have[0];
  for (const p of have) { if (p.value > best.value) best = p; if (p.value < least.value) least = p; }
  return { average: s.average, days: s.days, best, least, reached: goal ? have.filter((p) => p.value >= goal).length : null };
}

/** A day of [minute, value] readings: average, and the lowest and highest with their times. */
export function dayStats(points) {
  if (!points?.length) return null;
  let low = points[0], high = points[0], sum = 0;
  for (const p of points) { sum += p[1]; if (p[1] < low[1]) low = p; if (p[1] > high[1]) high = p; }
  return { average: Math.round(sum / points.length), low, high, count: points.length };
}

/** A day of [minute, value] readings an hour at a time: [{hour, low, average, high}]. An hour with none is left out. */
export function hourly(points) {
  const hours = new Map();
  for (const [m, v] of points ?? []) { const h = Math.floor(m / 60); hours.set(h, [...(hours.get(h) ?? []), v]); }
  return [...hours].sort((a, b) => a[0] - b[0]).map(([hour, vs]) => ({ hour, low: Math.min(...vs), average: Math.round(vs.reduce((a, b) => a + b, 0) / vs.length), high: Math.max(...vs) }));
}

/** A night's stages as minutes and a whole-number share of the time asleep (awake is a share of the whole night). */
export function stageShares(sleep) {
  if (!sleep) return [];
  const asleep = ["deep", "light", "rem"].reduce((a, k) => a + (sleep[k] ?? 0), 0);
  const whole = asleep + (sleep.awake ?? 0);
  return STAGES.filter((s) => sleep[s.key] != null).map((s) => {
    const base = s.key === "awake" ? whole : asleep;
    return { key: s.key, label: s.label, minutes: sleep[s.key], share: base ? Math.round((sleep[s.key] / base) * 100) : null };
  });
}

/** The Monday week holding `date`, day by day: [{date, moderate, vigorous, total}], total null with no reading. */
export function weekByDay(wellness, date) {
  const back = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7, monday = addDays(date, -back);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i), w = wellness?.[d];
    const has = w && (w.intensity_moderate != null || w.intensity_vigorous != null);
    return { date: d, moderate: has ? w.intensity_moderate ?? 0 : null, vigorous: has ? w.intensity_vigorous ?? 0 : null, total: has ? (w.intensity_moderate ?? 0) + 2 * (w.intensity_vigorous ?? 0) : null };
  });
}
