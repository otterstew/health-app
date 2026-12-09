// The daily calorie target, from Settings. Pure; tested in tests/target.test.js.
//
// Resting energy by the Mifflin–St Jeor equation, times an activity factor,
// then the goal. It is an estimate: the page says so and lets him set his own.

export const ACTIVITY = [
  { id: "low", label: "Mostly sitting", factor: 1.2 },
  { id: "light", label: "Light: on my feet a bit, exercise 1–3 days", factor: 1.375 },
  { id: "moderate", label: "Moderate: exercise 3–5 days", factor: 1.55 },
  { id: "high", label: "Active: hard exercise most days", factor: 1.725 },
];

export const GOALS = [
  { id: "lose", label: "Lose slowly", change: -400 },
  { id: "keep", label: "Keep steady", change: 0 },
  { id: "build", label: "Build muscle", change: 250 },
];

/** Age in whole years on a given day. */
export function ageOn(birthYear, birthMonth, todayIso) {
  const [y, m] = todayIso.split("-").map(Number);
  return y - birthYear - (m < (birthMonth || 1) ? 1 : 0);
}

/**
 * @param {{sex:"male"|"female", birth_year:number, birth_month?:number, height_cm:number, weight_kg:number,
 *          activity:string, goal:string, own_target?:number|null}} s
 * @returns {{resting:number, maintain:number, target:number, own:boolean} | null}  null until enough is filled in
 */
export function calorieTarget(s, todayIso) {
  if (!s) return null;
  const own = Number.isFinite(s.own_target) && s.own_target > 0 ? Math.round(s.own_target) : null;
  const ok = s.sex && s.birth_year > 1900 && s.height_cm > 100 && s.weight_kg > 30;
  if (!ok) return own ? { resting: null, maintain: null, target: own, own: true } : null;
  const age = ageOn(s.birth_year, s.birth_month, todayIso);
  const resting = 10 * s.weight_kg + 6.25 * s.height_cm - 5 * age + (s.sex === "female" ? -161 : 5);
  const factor = (ACTIVITY.find((a) => a.id === s.activity) ?? ACTIVITY[1]).factor;
  const maintain = resting * factor;
  const change = (GOALS.find((g) => g.id === s.goal) ?? GOALS[1]).change;
  const round10 = (n) => Math.round(n / 10) * 10;
  // Never suggest less than the resting figure, however the goal reads.
  const target = Math.max(round10(maintain + change), round10(resting));
  return { resting: round10(resting), maintain: round10(maintain), target: own ?? target, own: !!own };
}
