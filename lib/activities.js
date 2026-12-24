// The five things he does (v1.20): sea swims, iFit classes, walks, meditation and stretching. Each one's days
// from the Journal and the watch together, the heart rate before, through and after it, and time in heart rate
// zones he can move. Pure; tested in tests/activities.test.js.
import { addDays, daysBetween } from "./trends.js";
import { kindOf, pairActivities } from "./workouts-view.js";

export const ACTIVITIES = [
  { key: "swim", name: "Sea swim", many: "Your swims" },
  { key: "class", name: "iFit class", many: "Your classes" },
  { key: "walk", name: "Walk", many: "Your walks" },
  { key: "meditation", name: "Meditation", many: "Your sits" },
  { key: "stretch", name: "Stretch", many: "Your stretches" },
];
export const STRIP_DAYS = 14;

/**
 * Every time he did one, newest first: [{date, minutes, w}], w being the watch's workout or null.
 * A Journal line and the watch's recording of it are one, and "Exercise" the watch recorded as a class is a class.
 */
export function timesOf(kind, days, workouts) {
  const byDate = new Map((days ?? []).map((d) => [d.date, d])), out = [];
  for (const date of new Set([...byDate.keys(), ...Object.keys(workouts ?? {})])) {
    const day = byDate.get(date), sat = day?.meditation;
    // Named kinds take their workout first, so a plain "Exercise" line can't claim a class's.
    const acts = [...(day?.activities ?? [])].sort((a, b) => (a.kind === "other") - (b.kind === "other"));
    const watched = workouts?.[date] ?? [], paired = pairActivities(acts, watched);
    const mine = [];
    acts.forEach((a, i) => {
      const w = paired[i];
      if (a.kind === kind || (a.kind === "other" && w && kindOf(w.type, w.name) === kind)) mine.push({ date, minutes: a.minutes ?? w?.minutes ?? null, w: w ?? null });
    });
    for (const w of watched) if (!paired.includes(w) && kindOf(w.type, w.name) === kind) mine.push({ date, minutes: w.minutes, w });
    // The Journal keeps a day's sitting as one total, so it only stands alone when the watch recorded none.
    if (kind === "meditation" && sat && !mine.length) mine.push({ date, minutes: sat.minutes ?? null, w: null });
    out.push(...mine);
  }
  return out.sort((a, b) => (a.date === b.date ? (b.w?.start_min ?? 0) - (a.w?.start_min ?? 0) : a.date < b.date ? 1 : -1));
}

/** The last 14 days to `today`: [{date, minutes, times}], minutes 0 on a day without it. */
export function stripOf(times, today, n = STRIP_DAYS) {
  return daysBetween(addDays(today, 1 - n), today).map((date) => {
    const on = times.filter((t) => t.date === date);
    return { date, times: on.length, minutes: on.reduce((a, t) => a + (t.minutes ?? 0), 0) };
  });
}

const mean = (pts) => (pts.length ? Math.round(pts.reduce((a, p) => a + p[1], 0) / pts.length) : null);
const between = (pts, from, to) => (pts ?? []).filter(([m]) => m >= from && m <= to);

/** The readings either side of a workout: the server's own, else the day's. */
export function eitherSide(w, dayHr) {
  if (w?.around) return w.around;
  if (!Array.isArray(dayHr) || w?.start_min == null) return { before: [], after: [] };
  const end = w.start_min + (w.minutes ?? 0);
  return { before: dayHr.filter(([m]) => m >= w.start_min - 18 && m < w.start_min), after: dayHr.filter(([m]) => m > end && m <= end + 31) };
}

/** Heart rate before, through and after, in minutes from the start, as one line for a chart. */
export function lineOf(w, hr, side) {
  const s = w.start_min, end = s + (w.minutes ?? 0);
  return [...side.before, ...between(hr, s, end), ...side.after].map(([m, v]) => [Math.round((m - s) * 10) / 10, v]);
}

const FEW = 3; // fewer readings than this isn't an average
const some = (pts) => (pts.length >= FEW ? mean(pts) : null);
/** Averages: the 15 minutes before, and 5 to 20 minutes after (the first 5 are drying off and climbing out). */
export function swimAround(w, side) {
  const end = w.start_min + (w.minutes ?? 0);
  return { before: some(between(side.before, w.start_min - 15, w.start_min)), after: some(between(side.after, end + 5, end + 20)) };
}
/** A sit: the average of its first and last 2 minutes, its lowest reading, and the 15 minutes after. */
export function sitFigures(w, hr, side) {
  const end = w.start_min + (w.minutes ?? 0), all = between(hr, w.start_min, end);
  return {
    first: mean(between(all, w.start_min, w.start_min + 2)), last: mean(between(all, end - 2, end)),
    lowest: all.length ? Math.min(...all.map((p) => p[1])) : null, after: some(between(side.after, end, end + 15)),
  };
}

const NEAR = 0.2; // 12 seconds either way still counts as a minute later
/**
 * How far the heart fell in the minute after its highest reading: {high, then, drop}. Null when the recording
 * stops, or has a hole, before that minute is up.
 */
export function settle(hr) {
  if (!hr?.length) return null;
  const high = hr.reduce((a, p) => (p[1] > a[1] ? p : a)), want = high[0] + 1;
  const then = hr.filter(([m]) => Math.abs(m - want) <= NEAR).sort((a, b) => Math.abs(a[0] - want) - Math.abs(b[0] - want))[0];
  return then ? { high: high[1], then: then[1], drop: high[1] - then[1] } : null;
}

// --- Heart rate zones he can move ---
export const ZONE_SHARES = [0.5, 0.6, 0.7, 0.8, 0.9];
export const MAX_HR = { least: 120, most: 230 };
/** The highest heart rate the watch recorded in any workout, or null. */
export function highestRecorded(workouts) {
  const all = Object.values(workouts ?? {}).flat().map((w) => w.figures?.max_hr).filter((v) => v != null);
  return all.length ? Math.max(...all) : null;
}
/** What the zones are shares of: his own setting, else the highest recorded, never under the usual sum for his age. */
export function maxHeart(profile, workouts, today) {
  if (profile?.max_hr) return profile.max_hr;
  const age = profile?.birth_year ? Number(today.slice(0, 4)) - profile.birth_year : null;
  const both = [highestRecorded(workouts), age ? Math.round(208 - 0.7 * age) : null].filter((v) => v != null);
  return both.length ? Math.max(...both) : null;
}
/** The first beat of each zone. */
export const zoneFloors = (max) => ZONE_SHARES.map((s) => Math.round(max * s));

const HOLE = 2.5; // minutes: the day's readings come every 2, so a longer gap is the watch off the wrist
/** Minutes [below, zone 1 … zone 5] from the readings, each counting until the next. Null without a line or a highest. */
export function zoneMinutes(hr, max) {
  if (!max || !Array.isArray(hr) || hr.length < 2) return null;
  const floors = zoneFloors(max), out = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < hr.length - 1; i++) {
    const gap = hr[i + 1][0] - hr[i][0];
    if (gap > 0 && gap <= HOLE) out[floors.filter((f) => hr[i][1] >= f).length] += gap;
  }
  return out;
}

// --- The night after ---
export const NIGHTS_NEEDED = 5;
/**
 * A figure on the mornings after a day with each activity, beside the other mornings:
 * [{key, name, after: {average, nights}, other: {average, nights}, ready}].
 */
export function nightAfter(on, days, workouts, from, to) {
  const known = new Set((days ?? []).map((d) => d.date));
  const mornings = daysBetween(from, to).map((date) => ({ v: on(date), before: addDays(date, -1) })).filter((x) => x.v != null && known.has(x.before));
  const side = (list) => ({ nights: list.length, average: list.length ? Math.round(list.reduce((a, x) => a + x.v, 0) / list.length) : null });
  return ACTIVITIES.map(({ key, name }) => {
    const did = new Set(timesOf(key, days, workouts).map((t) => t.date));
    const after = side(mornings.filter((x) => did.has(x.before))), other = side(mornings.filter((x) => !did.has(x.before)));
    return { key, name, after, other, ready: after.nights >= NIGHTS_NEEDED && other.nights >= NIGHTS_NEEDED };
  });
}
