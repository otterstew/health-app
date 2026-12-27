// A habit's routine, a step at a time (v1.23): stretching, from the programme kept in the database. Pure; tested in
// tests/routine.test.js. The page's repo is public, so the stretches themselves never go in here.
export const PHASE_DAYS = 14; // the programme asks for at least this many days before the next phase

export const phaseOf = (routine) => routine.phases[Math.min(routine.phase, routine.phases.length) - 1];

/** Days done since this phase began, full or tiny, from the habit's own days. A follow-along video day isn't one of the phase's. */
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

/** The follow-along video for a date (v1.24): {id, title, minutes, source}, one for each weekday, Monday first. Null without a list. */
export function videoFor(routine, date) {
  const v = routine?.videos?.days?.[(new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7];
  return v ? { ...v, source: routine.videos.source } : null;
}
/** The follow-along inside the page: played once through, not on loop. */
export const playUrl = (id) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0`;

/** YouTube inside the page, on loop: a single video only loops when it is also its own playlist. */
export const loopUrl = (id) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&loop=1&playlist=${encodeURIComponent(id)}&playsinline=1&rel=0`;
