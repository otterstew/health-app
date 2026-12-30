// Workouts from the watch on the page (v1.13): which Journal activity each one is, the figures
// worth showing for its kind, the route as an outline, the heart rate through it.
// Pure; tested in tests/workouts-view.test.js.

export function kindOf(type, name = "") {
  const t = String(type ?? "");
  if (/swim/.test(t)) return "swim";
  if (/mobility|stretch|flexib/.test(t)) return "stretch";
  if (/meditation|breathwork|yoga_breath/.test(t)) return "meditation";
  if (/strength|hiit|cardio|fitness_equipment|indoor_cardio|pilates|yoga/.test(t)) return "class";
  if (/walk|hik/.test(t)) return "walk";
  if (/run/.test(t)) return "run";
  if (/cycl|bik/.test(t)) return "ride";
  // The watch has no meditation activity of its own, so his is a custom "Other" one named Meditation (v1.20).
  if (/\bmeditat/i.test(name)) return "meditation";
  if (/\bstretch|\bmobility/i.test(name)) return "stretch";
  return "other";
}

const clock = (m) => { const x = ((Math.floor(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
export const durationText = (min) => min == null ? "—" : min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`;

/** The name to show: the iFit class it ran with, else Garmin's own (without "Jersey"). */
export function titleOf(w) {
  if (w.ifit) return /^iFit\b/i.test(w.ifit) ? w.ifit : `iFit ${w.ifit}`;
  if (w.recorded?.title) return w.recorded.title; // the class Murmur recorded (v1.25)
  const k = kindOf(w.type, w.name);
  const plain = { swim: /open_water/.test(w.type ?? "") ? "Sea swim" : "Swim", meditation: "Meditation", stretch: "Stretch", class: "Strength", walk: "Walk", run: "Run", ride: "Ride", other: "Workout" }[k];
  const name = String(w.name ?? "").replace(/^Jersey\s+/i, "").trim();
  return !name || /^(open water swimming|strength|walking|running|meditation|breathwork|mobility|stretching|other)$/i.test(name) ? plain : name;
}

/** "06:45 to 06:56" */
export const spanText = (w) => w.start_min == null ? "" : `${clock(w.start_min)} to ${clock(w.start_min + (w.minutes ?? 0))}`;

/** One short line for the row. */
export function summaryLine(w) {
  const f = w.figures ?? {}, k = kindOf(w.type, w.name), out = [];
  if ((k === "swim" || k === "walk" || k === "run" || k === "ride") && f.distance_m) out.push(f.distance_m >= 1000 ? `${(f.distance_m / 1000).toFixed(2)} km` : `${Math.round(f.distance_m)} m`);
  if (k === "swim" && f.temp_min != null) out.push(`${f.temp_min}° at the watch`);
  if (k === "class" && f.reps) out.push(`${f.reps} reps by the watch`);
  if (k === "meditation" && f.min_hr != null) out.push(`heart down to ${f.min_hr}`);
  if (f.avg_hr != null && k !== "meditation") out.push(`heart ${f.avg_hr}`);
  return out.join(" · ");
}

/** The figures for the sheet: [label, value, small] in the order they matter for that kind. */
export function figuresFor(w, hr = null) {
  const f = w.figures ?? {}, k = kindOf(w.type, w.name), out = [];
  const add = (label, value, small = "") => { if (value != null && value !== "") out.push([label, String(value), small]); };
  const time = f.moving_s && k === "swim" ? Math.round(f.moving_s / 60) : w.minutes;
  if (k === "swim") {
    add("Distance", f.distance_m != null ? Math.round(f.distance_m) : null, " m");
    add("Swimming", durationText(time), f.moving_s && w.minutes ? ` of ${durationText(w.minutes)}` : "");
    add("Pace", f.pace_100m != null ? mmss(f.pace_100m) : null, " /100 m");
    add("Lowest at the watch", f.temp_min ?? null, "°C");
    add("Full arm cycles", f.strokes ?? null, f.cadence != null ? ` · ${f.cadence} a min` : "");
    // SWOLF is a pool measure (time + strokes a length); a sea swim has no lengths.
    if (!/open_water/.test(w.type ?? "")) add("SWOLF", f.swolf ?? null, "");
  } else if (k === "walk" || k === "run" || k === "ride") {
    add("Distance", f.distance_m != null ? (f.distance_m / 1000).toFixed(2) : null, " km");
    add("Time", durationText(w.minutes));
    add("Pace", f.pace_km != null ? mmss(f.pace_km) : null, " /km");
    add("Steps", f.steps != null ? f.steps.toLocaleString("en-GB") : null);
  } else if (k === "meditation") {
    add("Time", durationText(w.minutes));
    if (hr?.length > 1) add("Heart, start → end", `${hr[0][1]} → ${hr.at(-1)[1]}`, " bpm");
    add("Lowest heart", f.min_hr ?? (hr?.length ? Math.min(...hr.map((p) => p[1])) : null), " bpm");
    if (f.stress_start != null && f.stress_end != null) add("Garmin stress score, start → end", `${f.stress_start} → ${f.stress_end}`);
    else add("Garmin stress score", f.stress_avg ?? null, " average");
    add("Breathing, estimate", f.breathing ?? null, " a min");
    add("Wrist temp", f.temp_avg ?? (f.temp_min != null && f.temp_max != null ? Math.round((f.temp_min + f.temp_max) / 2) : null), "°C");
  } else if (k === "stretch") {
    add("Time", durationText(w.minutes));
  } else {
    add("Time", durationText(w.minutes));
    add("Reps, counted by the watch", f.reps ?? null, f.sets > 1 ? ` in ${f.sets} sets` : "");
  }
  if (k !== "meditation") {
    add("Heart, average", f.avg_hr ?? null, " bpm");
    add("Heart, highest", f.max_hr ?? null, " bpm");
    add("Calories, estimate", f.calories ?? null, " kcal, resting included");
    // Garmin's one-word label (Tempo, Speed) is about the whole workout, not the aerobic number, so it isn't shown.
    add("Garmin aerobic training effect", f.effect ?? null, " of 5");
    add("Garmin anaerobic training effect", f.anaerobic ?? null, " of 5");
  }
  add("Garmin Body Battery change", f.battery != null ? (f.battery > 0 ? `+${f.battery}` : `${f.battery}`) : null);
  return out;
}

/**
 * The same figures for the activity screen (v2.0): up to six shown large, the rest listed under "More from the watch".
 * Every figure keeps the label it has everywhere else. [label, value, small]
 */
const LARGE = ["Distance", "Swimming", "Time", "Reps, counted by the watch", "Pace", "Lowest at the watch", "Steps", "Heart, start → end", "Lowest heart", "Garmin stress score, start → end", "Garmin stress score", "Breathing, estimate", "Heart, average", "Calories, estimate"];
export function screenFigures(w, hr = null) {
  const all = figuresFor(w, hr), f = w.figures ?? {}, large = [], more = [];
  for (const [label, value, small] of all) {
    if (!LARGE.includes(label) || large.length === 6) { more.push([label, value, small]); continue; }
    if (label === "Lowest at the watch") large.push(["At the watch", `${value}°`, "lowest"]);
    else if (label === "Swimming" && f.moving_s) large.push([label, mmss(f.moving_s), ""]);
    else if (label === "Reps, counted by the watch") { large.push(["Reps, by the watch", value, ""]); if (small) more.push(["Sets", String(f.sets), ""]); }
    else if (label === "Swimming" || label === "Time") { const m = Math.round(w.minutes); large.push(m >= 60 ? [label, `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`, ""] : [label, String(m), "min"]); }
    else if (label === "Heart, start → end") large.push([label, value, ""]);
    else if (label === "Calories, estimate") large.push([label, value, "kcal"]);
    else large.push([label, value, small.trim()]);
  }
  return { large, more };
}

export const ZONES = ["Zone 1", "Zone 2", "Zone 3", "Zone 4", "Zone 5"];
/** Heart-rate zones as [label, minutes, share 0-1], or null. */
export function zonesOf(w) {
  const z = w.figures?.zones;
  if (!Array.isArray(z)) return null;
  const total = z.reduce((a, b) => a + b, 0);
  return total ? z.map((s, i) => [ZONES[i], Math.round(s / 60), s / total]) : null;
}

/** Heart rate through the workout: its own (from the file), else the day's readings in its span. */
export function heartOf(w, dayHr) {
  if (Array.isArray(w.hr) && w.hr.length > 1) return w.hr;
  if (!Array.isArray(dayHr) || w.start_min == null) return null;
  const end = w.start_min + (w.minutes ?? 0);
  const pts = dayHr.filter(([m]) => m >= w.start_min - 2 && m <= end + 2);
  return pts.length > 1 ? pts : null;
}

/** The route as SVG points in a box, north up, scaled the same both ways. */
export function routePoints(route, W, H, pad = 8) {
  if (!Array.isArray(route) || route.length < 2) return null;
  const lat0 = route.reduce((a, p) => a + p[0], 0) / route.length, k = Math.cos((lat0 * Math.PI) / 180);
  const xs = route.map((p) => p[1] * k), ys = route.map((p) => p[0]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min((W - 2 * pad) / Math.max(1e-9, maxX - minX), (H - 2 * pad) / Math.max(1e-9, maxY - minY));
  const ox = (W - (maxX - minX) * s) / 2, oy = (H - (maxY - minY) * s) / 2;
  const metres = Math.max(maxX - minX, maxY - minY) * 111320;
  return { pts: xs.map((x, i) => [+(ox + (x - minX) * s).toFixed(1), +(oy + (maxY - ys[i]) * s).toFixed(1)]), metres: Math.round(metres) };
}

/**
 * Which watch workout each Journal activity is: same kind, minutes within 3 (or the only one of
 * its kind that day). Returns a list as long as activities, each a workout or null.
 */
export function pairActivities(activities, workouts) {
  const left = [...(workouts ?? [])];
  const want = (a) => a.kind === "class" ? "class" : a.kind === "swim" ? "swim" : a.kind === "meditation" ? "meditation" : a.kind === "walk" ? "walk" : a.kind === "run" ? "run" : a.kind === "stretch" ? "stretch" : null;
  return (activities ?? []).map((a) => {
    const k = want(a), loose = !k && (a.kind === "other" || a.kind === "exercise");
    if (!k && !loose) return null;
    const same = left.filter((w) => loose ? ["class", "stretch", "other"].includes(kindOf(w.type, w.name)) : kindOf(w.type, w.name) === k);
    const pick = same.find((w) => a.minutes != null && w.minutes != null && Math.abs(w.minutes - a.minutes) <= 3) ?? (same.length === 1 ? same[0] : null);
    if (pick) left.splice(left.indexOf(pick), 1);
    return pick;
  });
}

/**
 * Map backgrounds for a route (v1.14). Both are free for light personal use with their credit shown.
 * The tile servers learn which area is being looked at, nothing else.
 */
export const MAP_STYLES = {
  satellite: { name: "Satellite", max: 19, credit: "Imagery © Esri, Maxar, Earthstar Geographics",
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}` },
  map: { name: "Map", max: 19, credit: "© OpenStreetMap contributors",
    url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png` },
};

const TILE = 256;
const worldX = (lon, z) => ((lon + 180) / 360) * TILE * 2 ** z;
const worldY = (lat, z) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z; };

/**
 * The route on a web map in a W×H box (in the box's own units), north up. The zoom is the closest at
 * which the route fills no more than `fill` of the box (so the beach around it shows), up to maxZoom.
 * `scale` 2 fetches tiles one zoom finer than the box needs, so they stay sharp on a phone.
 * `head` and `foot` are strips at the top and bottom (behind the buttons, and where the map fades out) the route keeps clear of.
 * Returns {z, tiles: [{x, y, left, top, size}], pts, metres} or null.
 */
export function mapView(route, W, H, { fill = 0.7, maxZoom = 18, minZoom = 3, scale = 2, head = 0, foot = 0 } = {}) {
  if (!Array.isArray(route) || route.length < 2) return null;
  const lats = route.map((p) => p[0]), lons = route.map((p) => p[1]);
  const n = Math.max(...lats), s = Math.min(...lats), e = Math.max(...lons), w = Math.min(...lons);
  let z = maxZoom;
  while (z > minZoom && ((worldX(e, z) - worldX(w, z)) / scale > W * fill || (worldY(s, z) - worldY(n, z)) / scale > (H - head - foot) * fill)) z--;
  const cx = (worldX(e, z) + worldX(w, z)) / 2, cy = (worldY(s, z) + worldY(n, z)) / 2;
  const left = cx - (W * scale) / 2, top = cy - ((H + head - foot) * scale) / 2, count = 2 ** z, size = TILE / scale;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + H * scale - 1) / TILE); ty++) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + W * scale - 1) / TILE); tx++) {
      tiles.push({ x: ((tx % count) + count) % count, y: ty, left: +((tx * TILE - left) / scale).toFixed(2), top: +((ty * TILE - top) / scale).toFixed(2), size });
    }
  }
  const pts = route.map(([la, lo]) => [+((worldX(lo, z) - left) / scale).toFixed(1), +((worldY(la, z) - top) / scale).toFixed(1)]);
  const k = Math.cos((((n + s) / 2) * Math.PI) / 180);
  const metres = Math.round(Math.max((e - w) * k, n - s) * 111320);
  return { z, tiles, pts, metres };
}

/**
 * A recorded class's sections (v1.25) with the heart rate through each: [{name, kind, from, to, avg, peak}].
 * from/to are minutes from local midnight, like the readings; a section with no readings has avg and peak null.
 */
export function sectionStats(sections, hr) {
  return (sections ?? []).map((s) => {
    const v = (hr ?? []).filter(([m]) => m >= s.from && m < s.to).map((p) => p[1]).filter((x) => x != null);
    return { ...s, avg: v.length ? Math.round(v.reduce((a, x) => a + x, 0) / v.length) : null, peak: v.length ? Math.max(...v) : null };
  });
}
