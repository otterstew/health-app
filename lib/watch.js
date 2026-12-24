// The watch on Today: a day beside the days before it, Garmin's stress ranges in minutes, the night
// as a timeline and when the watch last synced. Pure; tested in tests/watch.test.js.
import { addDays } from "./trends.js";

/**
 * The average of the days before `date` that have a figure: {average, days}. Null with fewer than `least`.
 * @param {(date:string)=>number|null|undefined} on the figure for a date
 */
export function priorAverage(on, date, days = 14, least = 3) {
  const vals = [];
  for (let i = 1; i <= days; i++) {
    const v = on(addDays(date, -i));
    if (v != null && Number.isFinite(v)) vals.push(v);
  }
  return vals.length >= least ? { average: vals.reduce((a, b) => a + b, 0) / vals.length, days: vals.length } : null;
}

/** Garmin's stress ranges with its own names: rest 0-25, low 26-50, medium 51-75, high 76-100. */
const STRESS_PARTS = [["rest", "Rest"], ["low", "Low"], ["medium", "Medium"], ["high", "High"], ["unscored", "Moving, not scored"]];
/** A day's minutes in each range, and `raised` = medium + high. Null without them (a server before v1.18). */
export function stressMinutes(w) {
  if (w?.stress_medium_min == null && w?.stress_high_min == null) return null;
  return {
    raised: (w.stress_medium_min ?? 0) + (w.stress_high_min ?? 0),
    parts: STRESS_PARTS.map(([key, label]) => ({ key, label, minutes: w[`stress_${key}_min`] })).filter((p) => p.minutes != null),
  };
}

/** A day's steps and whose count it is: the watch's own, else the phone's Health Connect total. */
export function watchSteps(w, phone) {
  if (w?.steps_watch != null) return { steps: w.steps_watch, from: "watch" };
  return phone != null ? { steps: phone, from: "phone" } : null;
}

/** Resting heart rate, only when the watch was worn that night (a night asleep, or its HRV). */
export function restingOvernight(w, night) {
  return w?.resting_hr != null && (night || w.hrv != null) ? w.resting_hr : null;
}

const CLOCK = /^(\d{1,2}):(\d{2})$/;
const minsOf = (hhmm) => { const m = CLOCK.exec(hhmm ?? ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** Where a sleep's 16-hour timeline starts, in minutes from midnight: 20:00, or 06:00 for one begun in the day. */
export function nightAxis(bed) {
  const b = minsOf(bed);
  return b != null && b >= 6 * 60 && b < 18 * 60 ? 6 * 60 : 20 * 60;
}
/** A sleep on that timeline as fractions 0..1; anything past an edge is clamped to it. */
const NIGHT_SPAN = 16 * 60;
export function nightSpan(bed, woke, start = nightAxis(bed)) {
  const b = minsOf(bed), w = minsOf(woke);
  if (b == null || w == null) return null;
  const pos = (m) => ((m - start + 1440) % 1440) / NIGHT_SPAN;
  let from = pos(b), to = pos(w);
  if (from > 1) from = from > 1.25 ? 0 : 1; // an early night sits at the start
  if (to > 1) to = 1;
  if (to < from) to = from;
  return { from, to };
}

/** "Watch synced 14:32", "Watch synced yesterday, 21:10", "Watch synced 15 Dec". Jersey time. */
export function syncedText(isoTime, now = new Date(), tz = "Europe/Jersey") {
  const t = new Date(isoTime ?? "");
  if (Number.isNaN(t.getTime())) return null;
  const day = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(t);
  if (day(t) === day(now)) return `Watch synced ${clock}`;
  if (day(t) === addDays(day(now), -1)) return `Watch synced yesterday, ${clock}`;
  const [, m, d] = day(t).split("-");
  return `Watch synced ${Number(d)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]}`;
}

/** The latest updated_at among the wellness rows, or null. */
export function lastSynced(wellness) {
  return Object.values(wellness ?? {}).map((w) => w?.updated_at).filter(Boolean).sort().pop() ?? null;
}

// --- More from Garmin (v1.10) ---

/** Intensity minutes for the Monday week holding `date`, up to that day: moderate + 2 × vigorous, as Garmin counts them. */
export function weekIntensity(wellness, date) {
  const d = new Date(date + "T12:00:00Z"), back = (d.getUTCDay() + 6) % 7;
  let total = 0, any = false, goal = null;
  for (let i = back; i >= 0; i--) {
    const w = wellness?.[addDays(date, -i)];
    if (!w) continue;
    if (w.intensity_moderate != null || w.intensity_vigorous != null) { any = true; total += (w.intensity_moderate ?? 0) + 2 * (w.intensity_vigorous ?? 0); }
    if (w.intensity_goal != null) goal = w.intensity_goal;
  }
  return any ? { total, goal: goal ?? 150 } : null;
}

/** Runs of readings with no gap over `gap` minutes, so a line never bridges time off the wrist. */
export function runs(points, gap = 20) {
  const out = [];
  for (const p of points ?? []) {
    const last = out.at(-1);
    if (last && p[0] - last.at(-1)[0] <= gap) last.push(p); else out.push([p]);
  }
  return out;
}

/** The lowest and highest reading, and when: {low:[min,v], high:[min,v]}. */
export function extremes(points) {
  if (!points?.length) return null;
  let low = points[0], high = points[0];
  for (const p of points) { if (p[1] < low[1]) low = p; if (p[1] > high[1]) high = p; }
  return { low, high };
}

/** Minutes from midnight as "07:05"; the evening before (negative) as "23:00". */
export function clockOf(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Sleep stages, top to bottom on the chart, with Garmin's names. */
export const STAGES = [
  { key: "awake", label: "Awake" },
  { key: "rem", label: "REM" },
  { key: "light", label: "Light" },
  { key: "deep", label: "Deep" },
];

// --- A night beside his other nights (v1.20) ---
export const RANGE_NIGHTS = 21;
/**
 * The spread of the nights before `date`: {lo, hi, nights, settled}. Under RANGE_NIGHTS it is simply the lowest
 * and highest so far; from then on it holds the middle 8 in 10 nights of the last 60. Null with fewer than 3.
 */
export function nightRange(on, date, days = 60) {
  const vals = [];
  for (let i = 1; i <= days; i++) { const v = on(addDays(date, -i)); if (v != null && Number.isFinite(v)) vals.push(v); }
  if (vals.length < 3) return null;
  vals.sort((a, b) => a - b);
  const settled = vals.length >= RANGE_NIGHTS, cut = settled ? Math.round(vals.length * 0.1) : 0;
  return { lo: vals[cut], hi: vals[vals.length - 1 - cut], nights: vals.length, settled };
}
/** True for a main sleep begun in the day (06:00 to 18:00): its HRV isn't like a night's. */
export const daySleep = (n) => n?.bed != null && nightAxis(n.bed) === 6 * 60;
