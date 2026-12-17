// The watch on Today: how a day compares with his usual, Garmin's stress bands, the night
// as a timeline and when the watch last synced. Pure; tested in tests/watch.test.js.
import { addDays } from "./trends.js";

/** What each figure is, which way is better, and how small a change counts as "about usual". */
export const MEASURES = {
  battery: { label: "Body Battery", unit: "", better: "higher", near: 5 },
  resting_hr: { label: "Resting heart", unit: " bpm", better: "lower", near: 1 },
  hrv: { label: "HRV", unit: " ms", better: "higher", near: 3 },
  sleep: { label: "Asleep", unit: " min", better: "higher", near: 15 },
};

/** His usual: the average of the 14 days before `date`, given at least 3 of them. Else null. */
export function usual(byDate, date, pick, days = 14, least = 3) {
  const vals = [];
  for (let i = 1; i <= days; i++) {
    const v = pick(byDate?.[addDays(date, -i)]);
    if (v != null && Number.isFinite(v)) vals.push(v);
  }
  return vals.length >= least ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

/**
 * One figure against his usual.
 * @returns {{dir:"up"|"down"|"same"|null, tone:"better"|"worse"|"same"|null, diff:number|null}}
 */
export function versus(value, base, key) {
  const m = MEASURES[key];
  if (value == null || base == null || !m) return { dir: null, tone: null, diff: null };
  const diff = Math.round(value - base);
  if (Math.abs(value - base) < m.near) return { dir: "same", tone: "same", diff };
  const dir = diff > 0 ? "up" : "down";
  const good = (dir === "up") === (m.better === "higher");
  return { dir, tone: good ? "better" : "worse", diff };
}

/** "3 below usual", "about usual", "41 min above usual"; null with no usual yet. */
export function versusText(v, key) {
  if (v.dir == null) return null;
  if (v.dir === "same") return "about usual";
  const n = Math.abs(v.diff);
  const amount = key === "sleep" ? minutesText(n) : `${n}${MEASURES[key].unit}`;
  return `${amount} ${v.dir === "up" ? "above" : "below"} usual`;
}
const minutesText = (n) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}` : `${n} min`);

/** Garmin's stress bands, 0 to 100. */
export const STRESS_BANDS = [
  { name: "rest", from: 0, to: 25 },
  { name: "low", from: 26, to: 50 },
  { name: "medium", from: 51, to: 75 },
  { name: "high", from: 76, to: 100 },
];
export function stressBand(v) {
  if (v == null) return null;
  return STRESS_BANDS.find((b) => v <= b.to)?.name ?? "high";
}

const CLOCK = /^(\d{1,2}):(\d{2})$/;
const minsOf = (hhmm) => { const m = CLOCK.exec(hhmm ?? ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/**
 * A night on a timeline from 20:00 to 12:00 the next day, as fractions 0..1.
 * Bed before 20:00 or waking after 12:00 is clamped to the edges.
 */
export const NIGHT_START = 20 * 60, NIGHT_SPAN = 16 * 60;
export function nightSpan(bed, woke) {
  const b = minsOf(bed), w = minsOf(woke);
  if (b == null || w == null) return null;
  const pos = (m) => ((m - NIGHT_START + 1440) % 1440) / NIGHT_SPAN;
  let from = pos(b), to = pos(w);
  if (from > 1) from = from > 1.25 ? 0 : 1; // 12:00-20:00 bedtimes: an afternoon nap sits at the end, an early night at the start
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
