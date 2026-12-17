// Pure helpers for the page: words and dates. Tested in tests/view.test.js.

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NAMES = { swim: "Swim", sauna: "Sauna", walk: "Walk", run: "Run", other: "Exercise" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const asDate = (iso) => new Date(iso + "T12:00:00Z");

/** "Wednesday 4 Nov 2026" (the family date style: "7 Dec" in lists, "7 Dec 2026" in full) */
export function formatDate(iso) {
  const [y, m, d] = iso.split("-");
  return `${DAYS[asDate(iso).getUTCDay()]} ${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** "21 Sep" */
export function shortDate(iso) {
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}

/** The headline on the photo: the first activity, else meditation, else "A morning". */
export function dayTitle(day) {
  const a = day.activities[0];
  if (a) return a.minutes ? `${NAMES[a.kind] ?? "Exercise"}, ${a.minutes} minutes` : NAMES[a.kind] ?? "Exercise";
  if (day.meditation) return `Meditation, ${day.meditation.minutes} minutes`;
  return "A morning";
}

/** Seven days with the chosen one in them, oldest on the left. Pads with null. */
export function rollAround(days, index, n = 7) {
  // days are newest first; show older → newer left to right
  const start = Math.max(0, Math.min(index - Math.floor(n / 2), days.length - n));
  const slice = days.slice(Math.max(0, start), Math.max(0, start) + n).reverse();
  while (slice.length < n) slice.push(null);
  return slice;
}

/** The morning conditions as label/value pairs, in reading order. */
export function morningRows(m) {
  if (!m) return [];
  const rows = [];
  if (m.sunrise) rows.push(["Sunrise", m.sunrise]);
  if (m.tide) rows.push([m.tide.kind === "high" ? "High tide" : "Low tide", m.tide.time + (m.tide.height_m != null ? ` · ${m.tide.height_m} m` : "")]);
  if (m.sea_temp_c != null) rows.push(["Sea", `${m.sea_temp_c}°C`]);
  if (m.sea) rows.push(["Swell", `${m.sea.swell_m} m, ${m.sea.state}`]);
  if (m.wind) rows.push(["Wind", `${m.wind.from} ${m.wind.mph} mph` + (m.wind.gusts_mph ? `, gusts ${m.wind.gusts_mph}` : "")]);
  if (m.moon) rows.push(["Moon", m.moon.phase + (m.moon.lit != null ? ` (${m.moon.lit}%)` : "")]);
  return rows;
}

/** Minutes asleep in words: "7 h 12 min", "7 h". */
export function hoursText(minutes) {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}
