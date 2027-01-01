// A habit's routine, a step at a time (v1.23): stretching, from the programme kept in the database. Pure; tested in
// tests/routine.test.js. The page's repo is public, so the stretches themselves never go in here.
export const PHASE_DAYS = 14; // the programme asks for at least this many days before the next phase

export const phaseOf = (routine) => routine.phases[Math.min(routine.phase, routine.phases.length) - 1];

/** Days done since this phase began, full or tiny, from the habit's own days. A day done with the class isn't one of the phase's. */
export function phaseDays(routine, days) {
  const from = routine.starts?.[routine.phase];
  return from ? Object.entries(days).filter(([d, s]) => d >= from && (s === "full" || s === "tiny") && !routine.video_days?.includes(d)).length : 0;
}
/** The next phase's number once this one has had its days, else null. */
export const nextPhase = (routine, days) => (routine.phase < routine.phases.length && phaseDays(routine, days) >= PHASE_DAYS ? routine.phase + 1 : null);

/** What today's marks come to: at least half done (optional ones aside) is full, any done is tiny, none is null. Both add a day. */
export function resultOf(steps, marks) {
  const main = steps.map((_, i) => i).filter((i) => !steps[i].optional);
  if (main.filter((i) => marks[i] === "done").length * 2 >= main.length) return "full";
  return steps.some((_, i) => marks[i] === "done") ? "tiny" : null;
}
/** Never swaps a day already marked done for the tiny version. */
export const betterOf = (was, now) => (was === "full" || !now ? null : was === now ? null : now);

/** The class for a date (v1.26): {title, url, minutes?, needs?, source}, one for each weekday, Monday first. Null without a
 *  list, or with the YouTube list from before v1.26, which has no links. */
export function videoFor(routine, date) {
  const v = routine?.videos?.days?.[(new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7];
  return v?.url ? { ...v, source: routine.videos.source } : null;
}
/** The extra stretch for when there's time (v1.35): {title, url, minutes?, today, total}, the last two being how often it was
 *  done. Several times a day is fine. Never part of the habit's score. Null when the server has none. */
export function extraOf(routine, today) {
  const x = routine?.extra, times = routine?.extra_times ?? {};
  return x?.url ? { ...x, today: times[today] ?? 0, total: Object.values(times).reduce((a, n) => a + n, 0) } : null;
}
const often = (n) => (n === 1 ? "Once" : n === 2 ? "Twice" : `${n} times`);
/** "Twice today · 9 in all". */
export const extraWords = (x) => (!x.total ? "Not done yet" : `${x.today ? `${often(x.today)} today` : "Not done today"} · ${x.total} in all`);

/** What's known about a class, in words: "33 min · needs a blanket or towel". Empty when neither is. */
export const classWords = (v) => [v.minutes && `${v.minutes} min`, v.needs && `needs ${v.needs}`].filter(Boolean).join(" · ");

/** YouTube inside the page, on loop: a single video only loops when it is also its own playlist. */
export const loopUrl = (id) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&loop=1&playlist=${encodeURIComponent(id)}&playsinline=1&rel=0`;
