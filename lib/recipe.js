// Cooking from a recipe (v1.21). Pure: ingredient lines read and scaled, the times in a step, what a step uses.
// Tested in tests/recipe.test.js.

const GLYPHS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
const G = Object.keys(GLYPHS).join("");
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+\\s*[${G}]|[${G}]|\\d+(?:[.,]\\d+)?)`;
// Measures: an amount in one of these scales anywhere it's written. Others (a tin, a clove) only at the front.
const MEASURES = "kg|g|grams?|ml|millilitres?|l|litres?|liters?|oz|ounces?|lbs?|pounds?|tsps?|teaspoons?|tbsps?|tablespoons?|cups?|fl\\.? ?oz|pints?";
const SHORT = [[/^grams?$/i, "g"], [/^millilit/i, "ml"], [/^(litres?|liters?)$/i, "l"], [/^(teaspoons?|tsps)$/i, "tsp"], [/^(tablespoons?|tbsps)$/i, "tbsp"], [/^ounces?$/i, "oz"]];

const value = (s) => {
  const t = String(s).trim().replace(",", ".");
  let m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t); if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = /^(\d+)\/(\d+)$/.exec(t); if (m) return Number(m[1]) / Number(m[2]);
  m = new RegExp(`^(\\d+)?\\s*([${G}])$`).exec(t); if (m) return Number(m[1] ?? 0) + GLYPHS[m[2]];
  return Number(t);
};

/** A number as a cook reads it: 87.5 g → 88, 1.5 tbsp → 1½, 0.33 cup → ⅓. */
export function nice(n, unit = "") {
  if (/^(g|ml)$/i.test(unit)) return n >= 10 ? String(Math.round(n)) : String(Math.round(n * 2) / 2);
  if (/^(kg|l)$/i.test(unit)) return String(Math.round(n * 100) / 100);
  const whole = Math.floor(n + 0.04), rest = n - whole;
  if (rest < 0.05) return String(whole || Math.round(n * 100) / 100);
  if (n >= 10) return String(Math.round(n));
  const [glyph] = Object.entries(GLYPHS).reduce((a, b) => (Math.abs(b[1] - rest) < Math.abs(a[1] - rest) ? b : a));
  return `${whole || ""}${glyph}`;
}

/** Tidy what recipe sites leave in an ingredient: "carrot (, julienned)" → "carrot, julienned"; note numbers go. */
export function tidy(s) {
  return String(s ?? "").replace(/\(?\s*\bnotes?\s*\d+[^()]*\)/gi, "").replace(/\(\(([^()]*)\)\)/g, "($1)").replace(/\(\s*,\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/g, ", $1")
    .replace(/\(\s*,\s*/g, ", ").replace(/\(\s*\)/g, "").replace(/\s+([,)])/g, "$1").replace(/,\s*(?=,|$)/g, "").replace(/\s+/g, " ").trim()
    .replace(/^([^()]*)\)$/, "$1").replace(/\(([^()]*)$/, "($1)");
}

/**
 * An ingredient line → {amount, name} for a number of servings (factor = wanted ÷ the recipe's own).
 * "200g /6 oz chicken, sliced" → "200 g", "chicken, sliced". A line without an amount keeps amount "".
 */
export function ingredient(text, factor = 1) {
  const s = tidy(text);
  const m = new RegExp(`^(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?\\s*(?:(${MEASURES})(?![a-z])\\.?)?\\s*`, "i").exec(s);
  if (!m) return { amount: "", name: s };
  let unit = m[3] ?? "";
  for (const [re, to] of SHORT) if (re.test(unit)) unit = to;
  const n = (v) => nice(value(v) * factor, unit);
  let name = s.slice(m[0].length);
  if (unit) {
    // The same amount in other units straight after ("/6 oz", "/ 1 lb") is dropped; one in brackets is scaled too.
    name = name.replace(new RegExp(`^/\\s*${NUM}(?:\\s*(?:-|–)\\s*${NUM})?\\s*(?:${MEASURES})(?![a-z])\\.?\\s*`, "i"), "");
    if (factor !== 1) name = name.replace(/\([^()]*\)/g, (b) => b.replace(new RegExp(`(${NUM})(\\s*)(${MEASURES})(?![a-z])`, "gi"), (_, a, sp, u) => `${nice(value(a) * factor, u)}${sp}${u}`));
  }
  name = name.replace(/^of\s+/i, "").trim();
  if (!name) return { amount: "", name: s };
  return { amount: `${n(m[1])}${m[2] ? `–${n(m[2])}` : ""}${unit ? ` ${unit}` : ""}`, name };
}

/**
 * The timers a step asks for: [{seconds, label}]. "for 5 to 6 minutes" is 5, to look sooner rather than late;
 * "2 minutes less than the packet says" isn't a time to set.
 */
export function timersIn(step) {
  const out = [];
  const re = new RegExp(`(${NUM})(?:\\s*(?:-|–|to|or)\\s*(${NUM}))?[\\s-]*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\\b(?:\\s*(?:and\\s*)?(${NUM})\\s*(minutes?|mins?)\\b)?(\\s+(?:less|more|longer|shorter|before|earlier)\\b)?`, "gi");
  for (const m of String(step ?? "").matchAll(re)) {
    if (m[6]) continue;
    const each = /^h/i.test(m[3]) ? 3600 : /^m/i.test(m[3]) ? 60 : 1;
    const seconds = Math.round(value(m[1]) * each + (m[4] ? value(m[4]) * 60 : 0));
    if (!(seconds >= 10 && seconds <= 12 * 3600)) continue;
    if (!out.some((t) => t.seconds === seconds)) out.push({ seconds, label: spanWords(seconds) });
  }
  return out.slice(0, 4);
}

/** 300 → "5 minute", 5400 → "1 hour 30 minute", 45 → "45 second": the name of a timer. */
export function spanWords(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return [h && `${h} hour`, m && `${m} minute`, x && `${x} second`].filter(Boolean).join(" ");
}

/** Time left as a clock: 222 → "3:42", 3700 → "1:01:40". */
export function clock(s) {
  const t = Math.max(0, Math.ceil(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
}

const PLAIN = new Set(("a an and or of the to for with in from into plus extra more about your fresh freshly dried dry large small medium big whole plain ground grated chopped finely roughly sliced thinly diced crushed "
  + "minced peeled ripe mature mild strong hot cold warm boneless skinless unsalted salted free range low full fat reduced all purpose optional taste serve serving tin tins can cans jar pack packet handful pinch "
  + "clove cloves piece pieces slice slices sprig sprigs bunch stick sticks cooking other light dark white black red green brown yellow good quality").split(" "));
const stem = (w) => w.replace(/(tomato|potato)es$/, "$1").replace(/(?:sh|ch)es$/, (x) => x.slice(0, -2)).replace(/ies$/, "y").replace(/([^s])s$/, "$1");
const wordsOf = (s) => String(s).toLowerCase().replace(/[^a-zà-ÿ\s-]/g, " ").split(/[\s-]+/).filter(Boolean).map(stem);
const PLAIN_STEMS = new Set([...PLAIN].map(stem));
const naming = (text) => { const w = wordsOf(ingredient(text).name.replace(/\([^)]*\)/g, " ").split(",")[0]).filter((x) => x.length > 2 && !PLAIN_STEMS.has(x)); return [...new Set(w)]; };

/**
 * What each step uses: for every step, the indexes of the ingredients it names. A word only one ingredient has
 * ("mustard") is enough. A shared one ("oil", with peanut and sesame oil in the list) needs its other word too.
 */
export function usesOf(steps, ingredients) {
  const names = (ingredients ?? []).map(naming), count = {};
  for (const n of names) for (const w of n) count[w] = (count[w] ?? 0) + 1;
  return (steps ?? []).map((s) => {
    const said = new Set(wordsOf(s));
    return names.flatMap((n, i) => (n.some((w) => count[w] === 1 && said.has(w)) || (n.length > 0 && n.every((w) => said.has(w))) ? [i] : []));
  });
}

/**
 * What to get out for each step: [{i, how}], how "all" (its amount), "some" (part of it: "most of the cheddar")
 * or "rest". An ingredient that went in whole earlier ("then the macaroni") isn't listed again.
 */
export function neededFor(steps, ingredients) {
  const seen = new Set();
  return usesOf(steps, ingredients).map((used, k) => used.flatMap((i) => {
    const near = String(steps[k]).toLowerCase().split(/[,.;:]|\band\b/).filter((part) => { const said = new Set(wordsOf(part)); return naming(ingredients[i]).some((w) => said.has(w)); }).join(" ");
    const how = /\b(rest|remaining|remainder|last)\b/.test(near) ? "rest" : /\b(half|most|some|third|quarter)\b/.test(near) ? "some" : "all";
    if (seen.has(i) && how === "all") return [];
    seen.add(i);
    return [{ i, how }];
  }));
}

/** Does a step write out amounts itself ("add 2 tbsp of oil")? Those stay as written when the servings change. */
export const hasAmounts = (step) => new RegExp(`${NUM}\\s*(?:${MEASURES})(?![a-z])`, "i").test(String(step ?? ""));
