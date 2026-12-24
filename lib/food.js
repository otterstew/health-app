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

/** "1", "½", "1½", "0.3". */
export function count(n) {
  const whole = Math.floor(n), frac = n - whole;
  const f = frac === 0.5 ? "½" : frac === 0.25 ? "¼" : frac === 0.75 ? "¾" : null;
  return f ? (whole ? `${whole}${f}` : f) : String(round1(n));
}
const plural = (name, n) => (n <= 1 ? name : /(s|x|ch|sh)$/.test(name) ? name + "es" : /[^aeiou]y$/.test(name) ? name.slice(0, -1) + "ies" : name + "s");

/** "1 biscuit", "2 biscuits", "½ teaspoon", "1½ teaspoons". */
export function portionText(name, n) {
  return `${count(Number(n) || 1)} ${plural(name, Number(n) || 1)}`;
}

/** A food's portions; an older food with only a pack serving gets that as "serving". */
export function portionsOf(food) {
  if (food?.portions?.length) return food.portions;
  return food?.serving_g ? [{ name: "serving", g: Number(food.serving_g) }] : [];
}

/** Grams for an amount said as grams ("g") or as so many of a portion. Null if it can't be worked out. */
export function gramsFor(food, unit, n) {
  const k = Number(n);
  if (!(k > 0)) return null;
  if (unit === "g") return k;
  const p = portionsOf(food).find((x) => x.name === unit);
  return p ? round1(k * p.g) : null;
}

/** One portion's grams from a pack: its weight over how many are in it ("a 300 g pack of 24 biscuits" → 12.5). */
export function perPiece(packGrams, pieces) {
  const w = Number(packGrams), n = Number(pieces);
  return w > 0 && n >= 1 ? round1(w / n) : null;
}

/** Names offered when adding a portion, with a typical weight to start from (sugar's teaspoon is about 4 g). */
export const PORTION_NAMES = [
  { name: "pack", hint: 100 }, { name: "teaspoon", hint: 4 }, { name: "tablespoon", hint: 12 }, { name: "handful", hint: 30 },
  { name: "slice", hint: 30 }, { name: "biscuit", hint: 12 }, { name: "cookie", hint: 15 }, { name: "piece", hint: 10 },
];

/** One line for a logged item, e.g. "150 g", "2 biscuits · 25 g" or "1½ servings". */
export function amountText(item) {
  if (item.portion?.name && item.grams) return `${portionText(item.portion.name, item.portion.count)} · ${Math.round(item.grams)} g`;
  if (item.grams) return `${Math.round(item.grams)} g`;
  const n = Number(item.servings) || 1;
  return `${count(n)} serving${n <= 1 ? "" : "s"}`;
}

/** A day's items split into what was eaten and what is still planned. */
export function splitPlan(items) {
  const eaten = [], planned = [];
  for (const i of items ?? []) (i.planned ? planned : eaten).push(i);
  return { eaten, planned };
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

// --- Scanning and "how much": what the amount sheet offers first. ---

/** EAN-8, UPC-A, EAN-13 and GTIN-14 end in a check digit; a misread almost never passes it. */
export function checkDigitOk(code) {
  const s = String(code ?? "");
  if (!/^\d{8}$|^\d{12,14}$/.test(s)) return false;
  const d = s.split("").map(Number), last = d.pop();
  let sum = 0;
  d.reverse().forEach((n, i) => { sum += n * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === last;
}

/**
 * The quick choices for how much, MyFitnessPal style: the whole pack (when its weight is
 * known), each saved portion, then 100 g. Each is {key, label, unit, n, g}; "Other" is the
 * page's own. unit/n are what the form sends ("g" and grams, or a portion and a count).
 */
export function amountChoices(food) {
  const out = [];
  const ps = portionsOf(food);
  const pack = ps.find((p) => p.name === "pack");
  if (pack) {
    out.push({ key: "pack", label: `Whole pack · ${fmtG(pack.g)}`, unit: "pack", n: 1, g: pack.g });
    if (pack.g >= 100) out.push({ key: "half", label: `Half the pack · ${fmtG(pack.g / 2)}`, unit: "pack", n: 0.5, g: round1(pack.g / 2) });
  }
  for (const p of ps) if (p.name !== "pack") out.push({ key: "p:" + p.name, label: `1 ${p.name} · ${fmtG(p.g)}`, unit: p.name, n: 1, g: p.g });
  out.push({ key: "100g", label: "100 g", unit: "g", n: 100, g: 100 });
  return out;
}
const fmtG = (g) => `${Math.round(g * 10) / 10} g`;

/** Which choice to start on: a small pack is usually eaten whole; otherwise a serving; otherwise 100 g. */
export function defaultChoice(food) {
  const c = amountChoices(food);
  const pack = c.find((x) => x.key === "pack");
  if (pack && pack.g <= 80) return pack;
  return c.find((x) => x.key.startsWith("p:")) ?? c.find((x) => x.key === "100g");
}

/** The choice the form now matches, or null when it's some other amount. */
export function choiceFor(food, unit, n) {
  const k = Number(n);
  return amountChoices(food).find((c) => c.unit === unit && c.n === k) ?? null;
}

// --- Eating it again: things logged before that were never saved as foods (a plate photo's
// guesses, quick kcal), and whole meals. Each logged row keeps its figures, so it can be copied. ---

/** A logged name without the "(estimate)" a photo guess carries, for showing and matching. */
export const plainName = (name) => String(name ?? "").replace(/\s*\(estimate\)\s*$/i, "").trim();

/**
 * Logged rows that aren't a saved food or recipe, newest first, one per name (the latest
 * amount wins). Planned rows don't count: they may never have been eaten. With a term, only
 * names that hold every word of it.
 */
export function pastItems(rows, term = "") {
  const words = String(term).toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set(), out = [];
  const list = [...(rows ?? [])].sort((a, b) => String(b.created_at ?? b.date).localeCompare(String(a.created_at ?? a.date)));
  for (const r of list) {
    if (r.food_id || r.recipe_id || r.planned || !r.id) continue;
    const name = plainName(r.name), key = name.toLowerCase();
    if (!name || seen.has(key) || !words.every((w) => key.includes(w))) continue;
    seen.add(key);
    out.push({ id: r.id, name, estimate: /\(estimate\)\s*$/i.test(r.name ?? ""), date: r.date, meal: r.meal, grams: Number(r.grams) || null, servings: Number(r.servings) || null, nutrients: r.nutrients ?? {}, at: r.created_at ?? r.date });
  }
  return out;
}

/**
 * A past item as something the amount sheet can take: by weight it looks like a food (per 100 g,
 * with last time's amount as its serving), by servings like a recipe. `again` is the row it copies.
 */
export function againAs(item) {
  if (item.grams > 0) {
    return { kind: "food", x: { again: item.id, name: item.name, per100: scaled(item.nutrients, 100 / item.grams), portions: [{ name: "serving", g: item.grams }] } };
  }
  const n = item.servings > 0 ? item.servings : 1;
  return { kind: "recipe", x: { again: item.id, name: item.name, servings: null, per_serving: scaled(item.nutrients, 1 / n) } };
}

/**
 * Past meals, newest first: rows grouped by day and meal (planned rows left out), each with its
 * items and total. `skip` is a date to leave out (the day being added to).
 */
export function pastMeals(rows, skip = null, max = 20) {
  const groups = new Map();
  for (const r of rows ?? []) {
    if (r.planned || !r.id || r.date === skip) continue;
    const meal = r.meal || "snack", key = `${r.date}|${meal}`;
    if (!groups.has(key)) groups.set(key, { date: r.date, meal, items: [] });
    groups.get(key).items.push(r);
  }
  const order = MEALS.map((m) => m.id);
  return [...groups.values()]
    .sort((a, b) => b.date.localeCompare(a.date) || order.indexOf(b.meal) - order.indexOf(a.meal))
    .slice(0, max)
    .map((m) => ({ ...m, items: m.items.sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""))), total: addUp(m.items) }));
}
