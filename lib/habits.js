// Habits (v1.22): calligraphy, stretching and touch typing, each with a streak, one free pass a week and
// a tiny version for a bad day. Pure; tested in tests/habits.test.js.
//
// The score isn't worked out here. The database function habit_scores() does it from the one list of answers, for this
// page and the morning message alike, so there is only ever one score. This file is what the page needs to draw it.
import { addDays, daysBetween, weekOf } from "./trends.js";

export const HABITS = [
  { key: "calligraphy", name: "Calligraphy", goal: "10 to 15 min", tiny: "One row", points: true,
    rewards: [{ day: 7, what: "a book or coffee and cake" }, { day: 21, what: "good paper and ink" }, { day: 50, what: "a fountain pen" }] },
  { key: "stretching", name: "Stretching", goal: "30 min", tiny: "One stretch" },
  { key: "typing", name: "Touch typing", goal: "15 min", tiny: "3 minutes", auto: true },
];

/** The rewards, earned for good once the best streak reaches them, and the next one with the days to go. */
export function rewardsOf(habit, s) {
  const rewards = (habit.rewards ?? []).map((r) => ({ ...r, earned: s.best >= r.day }));
  const next = rewards.find((r) => !r.earned) ?? null;
  return { rewards, next: next && { ...next, left: next.day - s.streak } };
}

/** The last weeks to show, Monday first, newest last: [[{date, state}]]. state is null before the start, "ahead" after today. */
export function weeksOf(days, start, today, most = 4) {
  const first = weekOf(start), out = [];
  for (let w = weekOf(today); w >= first && out.length < most; w = addDays(w, -7)) {
    out.unshift(daysBetween(w, addDays(w, 6)).map((date) => ({ date, state: date > today ? "ahead" : date < start ? null : days[date] ?? "today" })));
  }
  return out;
}

export const daysText = (n) => `${n} ${n === 1 ? "day" : "days"}`;
