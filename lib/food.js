// Food sums for the page. Pure; tested in tests/food.test.js.
//
// Foods are stored per 100 g (as on a label); recipes per serving. A logged
// item keeps the figures it had when it was logged, so editing a food later
// never rewrites what he ate last week.

export const NUTRIENTS = [
  { key: "kcal", label: "Calories", unit: "kcal" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "satfat", label: "Saturated fat", unit: "g" },
  { key: "carbs", label: "Carbohydrate", unit: "g" },
  { key: "sugar", label: "Sugars", unit: "g" },
  { key: "fibre", label: "Fibre", unit: "g" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "salt", label: "Salt", unit: "g" },
];
const KEYS = NUTRIENTS.map((n) => n.key);

export const MEALS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "snack", label: "Snacks" },
];

const round1 = (n) => Math.round(n * 10) / 10;

/** Figures for an amount: per-100 g figures and grams, or per-serving figures and servings. */
export function scaled(per, factor) {
  const out = {};
  for (const k of KEYS) {
    const v = per?.[k];
    if (Number.isFinite(v)) out[k] = k === "kcal" ? Math.round(v * factor) : round1(v * factor);
  }
  return out;
}
export const forGrams = (per100, grams) => scaled(per100, (Number(grams) || 0) / 100);
export const forServings = (perServing, n) => scaled(perServing, Number(n) || 0);

/** Add up logged items' figures. A figure nobody knew stays out of the sum, so it is not 0 by accident. */
export function addUp(items) {
  const out = {}; const known = {};
  for (const it of items ?? []) {
    for (const k of KEYS) {
      const v = it?.nutrients?.[k];
      if (Number.isFinite(v)) { out[k] = (out[k] ?? 0) + v; known[k] = true; }
    }
  }
  for (const k of Object.keys(out)) out[k] = k === "kcal" ? Math.round(out[k]) : round1(out[k]);
  return out;
}

/**
 * The day's limits and aims from the calorie target, on the UK reference intakes
 * (2,000 kcal: fat 70 g, saturates 20 g, sugars 90 g, salt 6 g), scaled to his
 * target. Fibre 30 g and protein (0.8 g per kg, or 50 g) are aims, not limits.
 */
export function dayLimits(targetKcal, weightKg) {
  const k = (targetKcal || 2000) / 2000;
  return {
    kcal: { value: targetKcal || null, kind: "limit" },
    fat: { value: Math.round(70 * k), kind: "limit" },
    satfat: { value: Math.round(20 * k), kind: "limit" },
    sugar: { value: Math.round(90 * k), kind: "limit" },
    salt: { value: 6, kind: "limit" },
    fibre: { value: 30, kind: "aim" },
    protein: { value: weightKg > 30 ? Math.round(weightKg * 0.8) : 50, kind: "aim" },
  };
}

/** "over" past a limit (shown amber, never red), "near" from 90%, else "ok". Aims are never over. */
export function status(value, limit) {
  if (!limit?.value || !Number.isFinite(value) || limit.kind === "aim") return "ok";
  if (value > limit.value) return "over";
  return value >= limit.value * 0.9 ? "near" : "ok";
}

/** What eating this would leave for the day: "Leaves 640 kcal" or "180 kcal over". */
export function leaves(eatenKcal, addKcal, targetKcal) {
  if (!targetKcal) return null;
  const left = targetKcal - (eatenKcal || 0) - (addKcal || 0);
  return left >= 0 ? { over: false, kcal: left } : { over: true, kcal: -left };
}

/** One line for a logged item, e.g. "150 g" or "1½ servings". */
export function amountText(item) {
  if (item.grams) return `${Math.round(item.grams)} g`;
  const n = Number(item.servings) || 1;
  const whole = Math.floor(n), half = n - whole === 0.5;
  const shown = half ? (whole ? `${whole}½` : "½") : String(round1(n));
  return `${shown} serving${n === 1 || (n < 1) ? "" : "s"}`;
}

/** Items grouped by meal, in meal order, each with its total. */
export function byMeal(items) {
  return MEALS.map((m) => {
    const list = (items ?? []).filter((i) => (i.meal || "snack") === m.id);
    return { ...m, items: list, total: addUp(list) };
  }).filter((m) => m.items.length);
}

/** The meal for now, by the clock: breakfast to 11, lunch to 3, snack to 5, then dinner. */
export function mealFor(hour) {
  return hour < 11 ? "breakfast" : hour < 15 ? "lunch" : hour < 17 ? "snack" : "dinner";
}
