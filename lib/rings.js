// The day's three rings: Eat (calories against the target), Move (active minutes or
// steps, v1.27), Still (meditation minutes). Pure; tested in tests/rings.test.js.
//
// A ring is "closed" when it reaches its goal. Eat is different: it is information,
// not a score, so going over is said in words (and drawn amber), never as a failure.

export const GOAL_DEFAULTS = { move: 30, still: 20, steps: 10000 };
const MOST = { move: 600, still: 600, steps: 99999 };

export const RINGS = [
  { key: "eat", label: "Eat", unit: "kcal" },
  { key: "move", label: "Move", unit: "min" },
  { key: "still", label: "Still", unit: "min" },
];

/** Active minutes in a Health day: every activity's minutes (meditation is Still, not Move). */
export function moveMinutes(day) {
  return (day?.activities ?? []).reduce((n, a) => n + (Number(a.minutes) || 0), 0);
}

export function stillMinutes(day) {
  return Number(day?.meditation?.minutes) || 0;
}

/** Goals from the profile, falling back to the defaults. */
export function goalsOf(profile) {
  const pick = (key) => { const v = Number(profile?.[`${key}_goal`]); return v > 0 && v <= MOST[key] ? v : GOAL_DEFAULTS[key]; };
  return { move: pick("move"), still: pick("still"), steps: pick("steps") };
}

/**
 * The three rings for one day.
 * @param {object|null} day      a Health day (activities, meditation), or null
 * @param {number|null} kcal     calories eaten that day, or null if nothing is logged
 * @param {number|null} target   the calorie target, or null if not set up
 * @param {{move:number, still:number, steps:number}} goals
 * @param {number|null} steps    the day's steps, or null if there is no count
 * @returns {Array<{key,label,unit,value,goal,frac,closed,over}>}
 *
 * Move has two goals, minutes or steps (Stew, 29 Dec 2026), and carries steps and stepsGoal too. The ring follows
 * whichever is further on, so either one closes it. A day with no step count goes by its minutes.
 */
export function dayRings(day, kcal, target, goals, steps = null) {
  const one = (key, value, goal) => {
    const r = RINGS.find((x) => x.key === key);
    const frac = goal > 0 && value != null ? value / goal : 0;
    return { ...r, value, goal, frac, closed: key !== "eat" && frac >= 1, over: key === "eat" && frac > 1 };
  };
  const move = one("move", moveMinutes(day), goals.move);
  if (steps != null) {
    move.frac = Math.max(move.frac, steps / goals.steps);
    Object.assign(move, { steps, stepsGoal: goals.steps, closed: move.frac >= 1 });
  }
  return [
    one("eat", kcal == null ? null : Math.round(kcal), target ?? null),
    move,
    one("still", stillMinutes(day), goals.still),
  ];
}

/** How many of the day's goal rings (Move, Still) are closed. Eat is never "closed". */
export const closedCount = (rings) => rings.filter((r) => r.closed).length;

/** The ring's figure in words: "1,040 of 2,280 kcal", "30 of 20 min · closed", "120 kcal over",
 *  "20 of 55 min or 6,200 of 10,000 steps". */
export function ringText(r) {
  const n = (v) => Math.round(v).toLocaleString("en-GB");
  if (r.goal == null) return r.value == null ? `— ${r.unit}` : `${n(r.value)} ${r.unit}`;
  if (r.value == null) return `— of ${n(r.goal)} ${r.unit}`;
  if (r.over) return `${n(r.value - r.goal)} ${r.unit} over`;
  return `${n(r.value)} of ${n(r.goal)} ${r.unit}${r.steps != null ? ` or ${n(r.steps)} of ${n(r.stepsGoal)} steps` : ""}${r.closed ? " · closed" : ""}`;
}

/**
 * The rings as SVG: Eat outside, Move, Still inside. A ring is drawn up to one lap;
 * over the goal, a closed ring stays full and Eat over turns amber.
 */
export function ringSvg(rings, { size = 150, width = 14, label = true } = {}) {
  const radii = [66, 48, 30];
  const sw = width; // in the 150-unit drawing, whatever size it is shown at
  const parts = rings.map((r, i) => {
    const rad = radii[i], c = 2 * Math.PI * rad, f = Math.max(0, Math.min(r.frac, 1));
    const colour = r.over ? "var(--warn)" : `var(--ring-${r.key})`;
    const arc = f > 0 ? `<circle cx="75" cy="75" r="${rad}" fill="none" stroke="${colour}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 75 75)"/>` : "";
    return `<circle cx="75" cy="75" r="${rad}" fill="none" stroke="var(--ring-track)" stroke-width="${sw}"/>${arc}`;
  }).join("");
  const aria = label ? ` role="img" aria-label="${rings.map((r) => `${r.label} ${ringText(r)}`).join(", ")}"` : ` aria-hidden="true"`;
  return `<svg class="h-rings" viewBox="0 0 150 150" width="${size}" height="${size}"${aria}>${parts}</svg>`;
}

/** The seven days ending on `endIso`, oldest first, as ISO dates. */
export function weekEnding(endIso) {
  const out = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(endIso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - i); out.push(d.toISOString().slice(0, 10)); }
  return out;
}
