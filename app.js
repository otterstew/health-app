// Health v1.32: day cards, rings, from the Open Brain Journal, logging back into it, food, trends and steps.
import { hoursText, formatDate, shortDate, morningRows } from "./lib/view.js";
import { ACTIVITY, GOALS, calorieTarget } from "./lib/target.js";
import { RANGES, weekly, daily, summary, daysOver, rangeFrom, shortDay, addDays } from "./lib/trends.js";
import { priorAverage, stressMinutes, watchSteps, restingOvernight, nightAxis, nightSpan, syncedText, lastSynced, weekIntensity, runs, extremes, clockOf, STAGES, nightRange, daySleep, RANGE_NIGHTS } from "./lib/watch.js";
import { CARD_RANGES, cardFrom, facts, dayStats, hourly, stageShares, weekByDay } from "./lib/cards.js";
import { screenFigures, heartOf, MAP_STYLES, mapView, pairActivities, sectionStats, spanText, summaryLine, titleOf, zonesOf, kindOf as workoutKind } from "./lib/workouts-view.js";
import { ACTIVITIES, eitherSide, highestRecorded, lineOf, MAX_HR, maxHeart, nightAfter, NIGHTS_NEEDED, settle, sitFigures, stripOf, swimAround, timesOf, zoneFloors, zoneMinutes } from "./lib/activities.js";
import { dayRings, ringSvg, ringText, goalsOf, closedCount, weekEnding, GOAL_DEFAULTS } from "./lib/rings.js";
import { NUTRIENTS, MEALS, forGrams, forServings, addUp, dayLimits, status, leaves, amountText, byMeal, mealFor, portionText, portionsOf, gramsFor, perPiece, PORTION_NAMES, splitPlan, checkDigitOk, amountChoices, defaultChoice, choiceFor, pastItems, againAs, pastMeals, plainName, count } from "./lib/food.js";
import { HABITS, rewardsOf, weeksOf, daysText, habitsIn, startOf } from "./lib/habits.js";
import { PHASE_DAYS, betterOf, classWords, loopUrl, nextPhase, phaseDays, phaseOf, resultOf, videoFor } from "./lib/routine.js";
import { clock, ingredient, spanWords, timersIn, neededFor, hasAmounts } from "./lib/recipe.js";

const SERVER = "https://uftlxeahciewiitclkbu.supabase.co/functions/v1/health";
const FROM = "2026-09-01";
const TOTALS_FROM = "2026-09-21";
const store = window.localStorage;
const $app = document.getElementById("app");

// One-time connect link: #connect=<key> saves the key, then wipes it from the address bar.
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get("connect")) {
  store.setItem("health.key", hash.get("connect"));
  history.replaceState(null, "", location.pathname + "#today");
}

let state = { days: [], photos: {}, steps: {}, sleeps: {}, wellness: {}, detail: {}, workouts: {}, totals: null, profile: {}, today: localToday(), index: 0, error: null, loading: true, foodDays: {}, foodDaysFrom: null };
try { const c = JSON.parse(store.getItem("health.cache") || "null"); if (c) state = { ...state, ...c, photos: {}, loading: true }; } catch {}

function localToday() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Jersey" }).format(new Date()); }

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function load() {
  const key = store.getItem("health.key");
  if (!key) { state = { ...state, loading: false, error: "nokey" }; return render(); }
  try {
    const r = await fetch(`${SERVER}/days?from=${FROM}`, { headers: { "x-health-key": key } });
    if (r.status === 401) throw Object.assign(new Error("key"), { code: "badkey" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const body = await r.json();
    state = { ...state, habits: null, routines: null, ...body, loading: false, error: null, index: Math.min(state.index, Math.max(0, body.days.length - 1)) };
    store.setItem("health.cache", JSON.stringify({ habits: body.habits ?? null, routines: body.routines ?? null, days: body.days, steps: body.steps ?? {}, sleeps: body.sleeps ?? {}, wellness: body.wellness ?? {}, detail: body.detail ?? {}, workouts: body.workouts ?? {}, totals: body.totals, profile: body.profile }));
    loadFoodDays();
  } catch (e) {
    state = { ...state, loading: false, error: e.code || "offline" };
  }
  render();
}

// Each day's calories eaten, for the Eat ring and its opened card (whose longest range is 3 months).
async function loadFoodDays() {
  const from = plusDays(state.today, -91);
  try {
    const { days } = await send("GET", `/food/days?from=${from}`);
    state.foodDays = Object.fromEntries(days.map((d) => [d.date, d.kcal ?? 0])); state.foodDaysFrom = from;
    if (currentTab() === "today") render();
  } catch { /* the rings show "—" for Eat until it loads */ }
}
const eatenOn = (iso) => state.foodDays?.[iso] ?? (state.foodDaysFrom && iso >= state.foodDaysFrom && iso <= state.today ? 0 : null);
const ringsOn = (day, iso) => dayRings(day, eatenOn(iso), foodTarget()?.target ?? null, goalsOf(state.profile), stepsOn(iso)?.steps ?? null);

function ringsPanel(day) {
  const r = ringsOn(day, day.date);
  return `<section class="sr-panel h-card h-rings" data-wash="teal" data-card="rings" aria-label="Eat, move and still"><button type="button" class="h-open" data-card="rings" aria-label="Open eat, move and still">${NEXT}</button><div class="h-ringgrid">${ringSvg(r)}<div class="h-ringlegend">${r.map((x) =>
    `<a href="#${x.key === "eat" ? "food" : "moves"}" class="h-ringkey"><i style="background:var(--ring-${x.key})"></i><b>${x.label}</b><span ${x.over ? 'data-state="over"' : ""}>${esc(ringText(x))}</span></a>`).join("")}</div></div></section>`;
}

function weekPanel(day) {
  const byDate = new Map(state.days.map((d) => [d.date, d]));
  const isos = weekEnding(day.date);
  let closed = 0;
  const cells = isos.map((iso) => {
    const d = byDate.get(iso) ?? null, r = ringsOn(d, iso);
    closed += closedCount(r);
    const letter = "SMTWTFS"[new Date(iso + "T12:00:00Z").getUTCDay()];
    const inner = `${ringSvg(r, { size: 40, width: 16, label: false })}<b>${letter}</b>`;
    const label = `${formatDate(iso)}: ${r.map((x) => `${x.label} ${ringText(x)}`).join(", ")}`;
    return d ? `<a href="#today" data-date="${iso}" ${iso === day.date ? 'aria-current="date"' : ""} aria-label="${esc(label)}">${inner}</a>`
      : `<span aria-label="${esc(label)}">${inner}</span>`;
  }).join("");
  return `<section class="sr-panel h-card" data-card="rings">${head("week", day.date === state.today ? "This week" : "That week", `${closed} ${closed === 1 ? "goal" : "goals"} closed`, "rings")}<nav class="h-week" aria-label="The week">${cells}</nav></section>`;
}

// One card head everywhere: an icon in a soft tint of its colour, and the wash its panel takes (v2.0). The hues
// only tell one panel from the next; they never say good or bad.
const ic = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const METRIC = {
  week: ["--teal", '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'],
  steps: ["--sand-ink", '<path d="M8.5 3C10 3 11 4.8 11 7.2S10 11.5 8.5 11.5 6 9.6 6 7.2 7 3 8.5 3zM6.5 14h4v1.8a2 2 0 0 1-4 0zM15.5 7c1.5 0 2.5 1.8 2.5 4.2s-1 4.3-2.5 4.3-2.5-1.9-2.5-4.3S14 7 15.5 7zM13.5 18h4v.8a2 2 0 0 1-4 0z"/>', "sand"],
  battery: ["--teal", '<rect x="3" y="7" width="16" height="10" rx="2.5"/><path d="M22 11v2M7 10.5v3M10.5 10.5v3"/>', "teal"],
  stress: ["--blue", '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l3.5-4.5"/>', "blue"],
  intensity: ["--sand-ink", '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', "sand"],
  heart: ["--violet", '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>', "violet"],
  hrv: ["--violet", '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>', "violet"],
  night: ["--blue", '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>', "blue"],
  meetings: ["--blue", '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5M17.5 14a5.5 5.5 0 0 1 3 5"/>'],
  asleep: ["--violet", '<path d="M11 19.5S4.5 15.4 4.5 10A3.9 3.9 0 0 1 11 7.6 3.9 3.9 0 0 1 17.5 10c0 5.4-6.5 9.5-6.5 9.5z"/><path d="M17 3h4l-4 4h4"/>', "violet"],
  swim: ["--blue", '<path d="M2 18c2 0 2-1.5 4-1.5S8 18 10 18s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="16.5" cy="7" r="2"/><path d="M6 13.5l4.5-4.5 4 3.5"/>', "blue"],
  class: ["--violet", '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>', "violet"],
  walk: ["--sand-ink", '<circle cx="13" cy="4.5" r="1.8"/><path d="M9 21l3-6-2.5-3 1.5-5 3.5 3 3 1M12 15l3.5 6M11 7l-3.5 3.5"/>', "sand"],
  meditation: ["--teal", '<circle cx="12" cy="5.5" r="2.3"/><path d="M12 10c-3 0-4 2.5-4.5 5.5M12 10c3 0 4 2.5 4.5 5.5M4 19.5c4-3 12-3 16 0"/>', "teal"],
  stretch: ["--teal", '<circle cx="5.5" cy="8" r="2"/><path d="M3.5 19h17M6 12l4.5 3.5H20M8 11.5h6"/>'],
  temp: ["--blue", '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/>', "blue"],
  zones: ["--violet", '<path d="M4 20v-6M9 20V9M14 20V5M19 20v-8"/>', "violet"],
  settle: ["--blue", '<path d="M4 6c5 0 5 11 11 11h5"/><path d="M17 14l3 3-3 3"/>', "blue"],
  list: ["--teal", '<path d="M4 7h16M4 12h16M4 17h10"/>'],
  // Recipes (v1.21)
  add: ["--teal", '<path d="M12 5v14M5 12h14"/>'],
  serving: ["--teal", '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'],
  ingredients: ["--blue", '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'],
  method: ["--sand-ink", '<path d="M3 11h12v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM15 12h6"/><path d="M7 7c0-1 1-1 1-2M11 7c0-1 1-1 1-2"/>'],
  timer: ["--sand-ink", '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>', "sand"],
  // Habits (v1.22)
  calligraphy: ["--blue", '<path d="M4 20c4-1 6-2 8-4l8-8a2.1 2.1 0 0 0-3-3l-8 8c-2 2-3 4-5 7zM14 7l3 3"/>', "blue"],
  stretching: ["--teal", '<circle cx="5.5" cy="8" r="2"/><path d="M3.5 19h17M6 12l4.5 3.5H20M8 11.5h6"/>', "teal"],
  sketching: ["--sand-ink", '<path d="M4 11.5 12 5l8 6.5M6 10v9h12v-9M10 19v-5h4v5"/>', "sand"],
  typing: ["--violet", '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>', "violet"],
  habits: ["--teal", '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/>'],
  plate: ["--teal", '<path d="M7 2v9M4 2v5a3 3 0 0 0 6 0V2M7 11v11M17 2c-2 1-3 4-3 8h3v12"/>'],
  figures: ["--sand-ink", '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4.5-10-2 2-3 4.5-3 6.5-1-.8-1.8-2-2-3C6.8 10.5 6 12.6 6 15a6 6 0 0 0 6 6z"/>'],
};
// card names a card that opens (v1.14): the head ends in a chevron button, and a tap anywhere on the
// card but its chart opens it too (wireCards).
function head(key, title, meta = "", card = null) {
  const [c, d, wash] = METRIC[key];
  const open = card ? `<button type="button" class="h-open" data-card="${card}" aria-label="Open ${esc(title)}">${NEXT}</button>` : "";
  return `<div class="sr-panel-head h-head"${wash ? ` data-wash="${wash}"` : ""}><span class="h-title"><i class="h-ic" style="--c:var(${c})">${ic(d)}</i>${title}</span><span class="h-headend">${meta ? `<span class="h-muted">${meta}</span>` : ""}${open}</span></div>`;
}
const GEAR = ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>');
const PREV = ic('<path d="M15 5l-7 7 7 7"/>'), NEXT = ic('<path d="M9 5l7 7-7 7"/>');
const dayName = (iso) => iso === state.today ? "Today" : iso === addDays(state.today, -1) ? "Yesterday" : new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z"));

function hero(day) {
  const p = day.photos.find((x) => state.photos[x]);
  const act = day.activities[0];
  const place = act?.place
    ? `<button class="sr-place" ${act.source === "words" ? 'data-state="guess"' : ""} aria-label="Place: ${esc(act.place)}">◉ ${esc(act.place)}</button>`
    : act?.source === "words"
      ? `<button class="sr-place" data-state="guess">◉ A swim, from your words</button>` : "";
  const btns = `<button class="h-icbtn" id="older" aria-label="Day before" ${state.index >= state.days.length - 1 ? "disabled" : ""}>${PREV}</button><button class="h-icbtn" id="newer" aria-label="Next day" ${state.index === 0 ? "disabled" : ""}>${NEXT}</button><a class="h-icbtn" href="#settings" aria-label="Settings">${GEAR}</a>`;
  const nav = `<div class="h-nav">${btns}</div>`;
  if (!p && !day.photos.length) {
    return `<header class="h-bar"><div><h1 class="h-bar-title">${esc(dayName(day.date))}</h1><p class="h-bar-sub">${esc(formatDate(day.date))}</p></div><div class="h-bar-acts">${btns}</div></header>`;
  }
  const img = p ? `<img src="${esc(state.photos[p])}" alt="Morning photo, ${esc(formatDate(day.date))}">` : "";
  return `<header class="sr-hero">${img}${nav}<div class="sr-hero-text"><h1 class="sr-hero-date h-hero-date">${esc(formatDate(day.date))}</h1>${place}</div></header>`;
}

function stat(v, unit, label) {
  return `<div class="sr-stat"><div class="sr-stat-value">${v == null ? "—" : esc(v)}${v == null || !unit ? "" : `<small>${unit}</small>`}</div><div class="sr-stat-label">${label}</div></div>`;
}

function todayView() {
  if (state.loading && !state.days.length) {
    return `<div class="sr-hero sr-skel" style="border-radius:0 0 var(--r-lg) var(--r-lg)"></div><div class="h-body"><div class="sr-skel" style="height:24px;width:70%"></div><div class="sr-skel" style="height:72px"></div></div>`;
  }
  if (state.error === "nokey" || state.error === "badkey") {
    return `<div class="h-body"><div class="sr-panel sr-empty"><div class="sr-display">Connect this device</div>${state.error === "badkey" ? "The saved key was refused. " : ""}Open your connect link once and your Journal days appear here.</div></div>`;
  }
  if (!state.days.length) {
    return `<div class="h-body"><div class="sr-panel sr-empty"><div class="sr-display">No Journal days yet</div>Days you write in the Journal appear here.</div></div>`;
  }
  const day = state.days[state.index];
  const felt = day.felt ? `<p class="sr-felt">“${esc(day.felt)}”<cite>${day.activities.some((a) => a.felt) ? "How it felt, from" : "From"} your Journal</cite></p>` : "";
  const offline = state.error === "offline" ? `<p class="sr-notice" data-tone="warn"><b>Offline.</b> Showing the days saved on this device.</p>` : "";
  // The photo has no headline (Stew, 17 Dec 2026: "Exercise, 45 minutes" was superfluous), so every activity is listed here.
  // v1.13: an activity the watch recorded opens its workout (Garmin's figures); a watch workout
  // that isn't in the Journal (a meditation, say) is listed too.
  const watched = state.workouts?.[day.date] ?? [], paired = pairActivities(day.activities, watched);
  const more = day.activities.map((a, i) => activityRow(KIND_NAMES[a.kind] ?? cap(a.kind), a.place || a.what || "", a.minutes, paired[i])).join("")
    + watched.filter((w) => !paired.includes(w)).map((w) => activityRow(titleOf(w), "From your watch", w.minutes != null ? Math.round(w.minutes) : null, w)).join("");
  const rows = morningRows(day.morning);
  const morning = rows.length ? `<section class="sr-panel" aria-label="The morning"><div class="sr-panel-head"><span>The morning</span></div><dl class="h-morning">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>` : "";
  // The running totals fold away: they are for looking back, not for the day.
  const t = state.totals;
  const totals = t ? `<details class="sr-panel h-fold"><summary class="sr-panel-head"><span>Since ${esc(shortDate(TOTALS_FROM))}</span><span class="h-muted">from your Journal</span></summary><div class="h-totals">${stat(t.swims, "", "Swims")}${stat(t.meditations, "", "Meditations")}${stat(t.meditation_minutes, " min", "Meditating")}</div></details>` : "";
  // Sleep and stress are measured by the watch; his own 0-10 scores and the morning check-in
  // were dropped (Stew, 17 Dec 2026).
  return `${hero(day)}<div class="h-body h-today">${offline}${felt}<section class="h-grp" data-group="day" aria-label="The day">${ringsPanel(day)}${weekPanel(day)}${more ? `<ul class="sr-list h-acts">${more}</ul>` : ""}</section>${habitsToday(day)}${watchGroups(day)}<div class="h-grp" data-group="more">${morning}${totals}</div></div>`;
}

// --- the watch on Today (v1.18, Stew, 24 Dec 2026) ---
// Every figure is called what it is, and each card says what it is made from. The groups go by where the
// numbers come from: readings, estimates, and Garmin's own mix. Nothing is marked good or bad.
const pct = (v) => `${Math.max(0, Math.min(100, v))}%`;
const n0 = (v) => Math.round(v).toLocaleString("en-GB");
const made = (t) => `<p class="h-gauge-note h-made"><b>Made from</b> ${t}</p>`;
const MADE = {
  hrv: made("the small differences between heartbeats, averaged through your sleep."),
  asleep: made("your pulse at the wrist, averaged through your main sleep."),
  resting: made("your lowest 30 minutes of heart rate in the day."),
  sleep: made("movement and pulse. An estimate that can run a bit long."),
  stress: made("the gaps between heartbeats while you're still. It shows how revved up your body is, not how you feel, and not good or bad."),
  steps: made("the watch's own count."),
  stepsPhone: made("your phone's Health Connect total."),
  intensity: made("your heart rate compared with resting. An estimate."),
  calories: made("your heart rate, movement, age, height and weight. An estimate."),
  floors: made("changes in air pressure while you move. Each is a 3 m climb, so hills count."),
  breathing: made("tiny changes in your pulse. An estimate."),
  battery: made("heart rate, HRV, stress score, activity and sleep, mixed by Garmin. It adds no new measurement."),
};
const group = (key, title, cards, meta = "") => cards ? `<section class="h-grp" data-group="${key}" aria-label="${title}"><div class="h-howhead"><h2 class="h-sec">${title}</h2>${meta ? `<span class="h-muted">${meta}</span>` : ""}</div>${cards}</section>` : "";
function watchGroups(day) {
  const synced = syncedText(lastSynced(state.wellness)), over = overnight(day);
  const all = group("overnight", "Overnight readings", over.html, over.meta)
    + group("sleep", "Sleep", nightPanel(day))
    + group("heart", "Heart through the day", heartPanel(day) + stressPanel(day) + meetingsPanel(day))
    + group("move", "Movement and training", movePanels(day))
    + group("blend", "Garmin's blend", batteryPanel(day));
  return all && all + (synced ? `<p class="h-gauge-note h-synced">${esc(synced)}</p>` : "");
}
/** Resting heart rate only counts for a night the watch was worn; without one Garmin takes it from the waking day. */
const restingOn = (d) => restingOvernight(state.wellness?.[d], state.sleeps?.[d]);
const asleepAny = (d) => state.wellness?.[d]?.sleep_hr ?? null;
const asleepOn = (d) => daySleep(state.sleeps?.[d]) ? null : asleepAny(d);
const hrvAny = (d) => state.wellness?.[d]?.hrv ?? null;
const hrvNight = (d) => daySleep(state.sleeps?.[d]) ? null : hrvAny(d);
// Where last night sits against the nights before, as a fact and not a verdict.
function against(v, r) {
  if (v == null || !r) return "";
  const range = r.settled ? "your usual range" : "your range so far";
  if (v < r.lo) return r.settled ? `below ${range}` : `lowest of ${r.nights + 1} nights`;
  if (v > r.hi) return r.settled ? `above ${range}` : `highest of ${r.nights + 1} nights`;
  return `within ${range}`;
}
function nightsChart({ id, on, any, date, r, unit, label }) {
  const N = r?.settled ? 28 : 14, W = 326, H = mac.matches ? 160 : 138, L = 30, B = 20;
  const all = Array.from({ length: N }, (_, i) => { const d = addDays(date, i - N + 1); return { i, d, v: on(d), odd: on(d) == null ? any(d) : null }; });
  const vals = all.flatMap((p) => [p.v, p.odd]).concat(r ? [r.lo, r.hi] : []).filter((v) => v != null);
  const lo = Math.floor((Math.min(...vals) - 2) / 5) * 5, hi = Math.ceil((Math.max(...vals) + 2) / 5) * 5;
  const x = (i) => L + 8 + (i / (N - 1)) * (W - L - 16), y = (v) => (H - B) - ((v - lo) / (hi - lo)) * (H - B - 8);
  const band = r ? `<rect class="h-range" x="${L}" width="${W - L}" y="${y(r.hi)}" height="${Math.max(2, y(r.lo) - y(r.hi))}" rx="4"></rect>${[r.hi, r.lo].map((v) => `<text class="h-axis h-axis-lim" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}` : "";
  const line = runs(all.filter((p) => p.v != null).map((p) => [p.i, p.v]), 1).filter((g) => g.length > 1).map((g) => `<polyline class="h-line h-line-soft" points="${g.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"></polyline>`).join("");
  const dots = all.map((p) => p.v != null ? `<circle class="h-dot${p.d === date ? " h-dot-now" : ""}" cx="${x(p.i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${p.d === date ? 7 : 4}"></circle>` : p.odd != null ? `<circle class="h-dot-odd" cx="${x(p.i).toFixed(1)}" cy="${y(p.odd).toFixed(1)}" r="4"></circle>` : "").join("");
  const ends = [0, Math.floor((N - 1) / 2), N - 1].map((i, k) => `<text class="h-axis" x="${k === 2 ? W : x(i)}" y="${H - 3}" text-anchor="${k === 2 ? "end" : k ? "middle" : "start"}">${k === 2 && date === state.today ? "last night" : shortDay(all[i].d)}</text>`).join("");
  return `<svg class="h-chart" id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${band}<line class="h-base" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"></line>${line}${dots}${ends}</svg>`;
}
function nightCard({ key, card, title, unit, on, any = on, date, madeOf }) {
  const v = on(date) ?? any(date);
  if (v == null) return "";
  const r = nightRange(on, date), N = r?.settled ? 28 : 14;
  const odd = Array.from({ length: N }, (_, i) => addDays(date, -i)).some((d) => on(d) == null && any(d) != null);
  const rangeText = r ? `${r.lo} to ${r.hi} ${unit}` : "";
  const keyRow = `<p class="h-nkey">${r ? `<span><i class="k-range"></i>${r.settled ? "8 in 10 nights" : "Range so far"}: ${rangeText}</span>` : ""}${odd ? `<span><i class="k-odd"></i>Slept in the day, not counted</span>` : ""}</p>`;
  const week = r?.settled ? priorAverage(on, addDays(date, 1), 7) : null; // one night is noisy: the last seven say more
  const count = week ? `<p class="h-gauge-note">Last ${week.days} nights average <b>${Math.round(week.average)} ${unit}</b></p>` : r && !r.settled ? `<div class="h-build"><div class="h-track" role="img" aria-label="${r.nights} of ${RANGE_NIGHTS} nights"><i class="h-fill" style="left:0;width:${pct((r.nights / RANGE_NIGHTS) * 100)}"></i></div><span class="h-muted">${r.nights} of ${RANGE_NIGHTS} nights to know your usual</span></div>` : "";
  return `<section class="sr-panel h-card" data-card="${card}" aria-label="${title}">${head(key, title, "", card)}<div class="h-figline"><span><b class="h-big">${v}</b> ${unit}</span><span class="h-muted">${on(date) == null ? "slept in the day" : against(v, r)}</span></div>${nightsChart({ id: `d-n-${card}`, on, any, date, r, unit, label: `${title}, the last ${N} nights. Last night ${v} ${unit}${r ? `, ${against(v, r)}, ${rangeText}` : ""}` })}${keyRow}${count}${madeOf}</section>`;
}
function overnight(day) {
  const date = day.date;
  return { html: nightCard({ key: "hrv", card: "hrv", title: "HRV", unit: "ms", on: hrvNight, any: hrvAny, date, madeOf: MADE.hrv })
    + nightCard({ key: "heart", card: "resting", title: "Resting heart rate", unit: "bpm", on: restingOn, date, madeOf: MADE.resting })
    + nightCard({ key: "asleep", card: "asleep", title: "Heart rate asleep", unit: "bpm", on: asleepOn, any: asleepAny, date, madeOf: MADE.asleep }), meta: "" };
}

// Minutes in each of Garmin's stress ranges, in shades of one colour so none reads as good or bad.
function stressBar(m) {
  return `<div class="h-zones h-sbar" role="img" aria-label="${esc(m.parts.map((p) => `${p.label} ${hoursText(p.minutes)}`).join(", "))}">${m.parts.map((p) => p.minutes ? `<i data-s="${p.key}" style="flex:${p.minutes}"></i>` : "").join("")}</div>
    <dl class="h-figs h-zone-list h-slist">${m.parts.map((p) => `<div><dt><i data-s="${p.key}"></i>${p.label}</dt><dd>${esc(hoursText(p.minutes))}</dd></div>`).join("")}</dl>`;
}
const raisedOn = (d) => stressMinutes(state.wellness?.[d])?.raised ?? null;
function stressPanel(day) {
  const w = state.wellness?.[day.date], m = stressMinutes(w), avg = priorAverage(raisedOn, day.date);
  if (!m && w?.stress == null) return "";
  const body = m ? `<div class="h-figline"><span><b class="h-big">${m.raised}</b> min medium or high</span></div>${stressBar(m)}`
    : `<div class="h-figline"><span><b class="h-big">${w.stress}</b> average, of 100</span></div>`;
  return `<section class="sr-panel h-card" data-card="stress" aria-label="Garmin stress score">${head("stress", "Garmin stress score", m && avg ? `average ${Math.round(avg.average)} min` : "", "stress")}${body}${MADE.stress}</section>`;
}

// The watch's own steps; a day it wasn't there for keeps the phone's Health Connect total.
const stepsOn = (d) => watchSteps(state.wellness?.[d], state.steps?.[d]);
const stepSeries = (from, to) => daily([...new Set([...Object.keys(state.steps ?? {}), ...Object.keys(state.wellness ?? {})])].sort().map((d) => ({ date: d, steps: stepsOn(d)?.steps ?? null })), "steps", from, to);
function stepsBody(st, goal) {
  return `<div class="h-figline"><b class="h-big">${n0(st.steps)}</b>${goal ? `<span class="h-muted">${st.steps >= goal ? "goal reached" : `${n0(goal - st.steps)} to go`}</span>` : ""}</div>
    ${goal ? `<div class="h-track" role="img" aria-label="${st.steps} of ${goal} steps"><i class="h-fill h-fill-move" style="left:0;width:${pct((st.steps / goal) * 100)}"></i></div>` : ""}`;
}
const stepsMade = (st) => (st?.from === "phone" ? MADE.stepsPhone : MADE.steps);
function movePanels(day) {
  const w = state.wellness?.[day.date], st = stepsOn(day.date), cards = [];
  if (st) cards.push(`<section class="sr-panel h-card" data-card="steps" aria-label="Steps">${head("steps", "Steps", w?.steps_goal ? `Garmin's goal ${n0(w.steps_goal)}` : "", "steps")}${stepsBody(st, w?.steps_goal)}${stepsMade(st)}</section>`);
  const im = w ? weekIntensity(state.wellness, day.date) : null;
  if (im) cards.push(`<section class="sr-panel h-card" data-card="intensity" aria-label="Intensity minutes">${head("intensity", "Intensity minutes", `goal ${n0(im.goal)}`, "intensity")}<div class="h-figline"><span><b class="h-big">${n0(im.total)}</b> this week</span><span class="h-muted">vigorous counts double</span></div>
    <div class="h-track" role="img" aria-label="${im.total} of ${im.goal} intensity minutes this week"><i class="h-fill h-fill-move" style="left:0;width:${pct((im.total / im.goal) * 100)}"></i></div>${MADE.intensity}</section>`);
  const figs = [
    w?.calories_total != null && ["Calories, estimate", n0(w.calories_total), w.calories_resting != null ? `${n0(w.calories_resting)} of them resting` : "kcal", "calories"],
    w?.floors != null && ["Floors, estimate", `${w.floors}`, "3 m climbs, hills count", "floors"],
  ].filter(Boolean);
  if (figs.length) cards.push(`<section class="sr-panel h-trio h-duo" aria-label="Calories and floors">${figs.map(([k, v, sub, card]) => `<button type="button" class="h-trio-b" data-card="${card}" aria-label="Open ${k}: ${v}, ${sub}"><span class="h-trio-l">${k}</span><b>${v}</b><span class="h-trio-s">${sub}</span></button>`).join("")}</section>`);
  return cards.join("");
}

function batteryPanel(day) {
  const w = state.wellness?.[day.date], pts = state.detail?.[day.date]?.battery;
  if (!pts?.length && w?.battery_high == null && w?.battery_low == null) return "";
  const ex = extremes(pts), hi = ex?.high[1] ?? w.battery_high, lo = ex?.low[1] ?? w.battery_low;
  return `<section class="sr-panel h-card" data-card="battery" aria-label="Garmin Body Battery score">${head("battery", "Garmin Body Battery score", "", "battery")}<div class="h-figline"><span><b class="h-big">${hi ?? "—"}</b> high</span><span class="h-muted">${lo ?? "—"} low</span></div>
    ${ex ? dayChart({ id: "d-battery", wide: small.matches ? 900 : 500, pts, lo: 0, hi: 100, kind: "area", unit: "", label: `Garmin Body Battery score through the day, ${lo} to ${hi}` }) : batteryBar(w)}${MADE.battery}</section>`;
}
function batteryBar(w) {
  const a = w.battery_low ?? w.battery_high, b = w.battery_high ?? w.battery_low;
  return `<div class="h-track" role="img" aria-label="Garmin Body Battery score from ${w.battery_low ?? "unknown"} to ${w.battery_high ?? "unknown"} out of 100"><i class="h-fill h-fill-battery" style="left:${pct(a)};width:${pct(b - a)}"></i></div><div class="h-scale"><span>0</span><span>100</span></div>`;
}

// A day of readings on a 00:00 to 24:00 line (v1.10). kind "line" (heart rate) or "area" (Body Battery).
// Lines break at gaps over
// 20 minutes. Tap or drag for the reading at that time (wireDayCharts).
const DH0 = 96, DL = 30, DB = 16;
// The Mac layout (v1.19): a card there is wider than a phone, so its chart is drawn wider, not blown up.
const mac = window.matchMedia("(min-width:1200px)");
const small = window.matchMedia("(max-width:1379px)"); // a smaller laptop window, where Body Battery has the full width
[mac, small].forEach((q) => q.addEventListener("change", () => { if (sheet.hidden) render(); }));
// Clock labels for a chart's span: every 6 hours for the whole day, else every 15 or 30 minutes.
function dayTicks(from, to) {
  if (from === 0 && to === 1440) return [[0, "00:00"], [360, "06:00"], [720, "12:00"], [1080, "18:00"], [1440, "24:00"]];
  const step = to - from > 150 ? 60 : to - from > 75 ? 30 : 15, out = [];
  for (let m = Math.ceil(from / step) * step; m <= to; m += step) out.push([m, clockOf(m)]);
  return out;
}
// from/to narrow it to part of the day (a meeting's drill-down, v1.12); shade marks a span (the meeting) and
// pins marks moments on the line.
function dayChart({ id, pts, lo, hi, kind = "line", ref, refLabel, unit, label, from = 0, to = 1440, shade, bands = [], rises = [], pins = [], tall = false, wide = tall ? 540 : 390, high = tall ? 220 : 176 }) {
  const onMac = mac.matches, DW = onMac ? wide : 326;
  const span = to - from, DH = onMac ? high : tall ? 160 : DH0; // tall: in an opened card
  const x = (m) => DL + ((m - from) / span) * (DW - DL), y = (v) => (DH - DB) - ((v - lo) / (hi - lo)) * (DH - DB - 4);
  const marks = runs(pts).map((r) => {
    const line = r.map(([m, v]) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    if (r.length === 1) return `<circle class="h-dot" cx="${x(r[0][0])}" cy="${y(r[0][1])}" r="2.5"></circle>`;
    return kind === "area"
      ? `<polygon class="h-area" points="${x(r[0][0]).toFixed(1)},${DH - DB} ${line} ${x(r.at(-1)[0]).toFixed(1)},${DH - DB}"></polygon><polyline class="h-line" points="${line}"></polyline>`
      : `<polyline class="h-line" points="${line}"></polyline>`;
  }).join("");
  const refLine = ref != null ? `<line class="h-limit" x1="${DL}" x2="${DW}" y1="${y(ref)}" y2="${y(ref)}"></line><text class="h-axis h-axis-lim" x="${DL - 4}" y="${y(ref) + 3}" text-anchor="end">${esc(refLabel ?? ref)}</text>` : "";
  const xl = dayTicks(from, to).map(([m, t], i, a) => `<text class="h-axis" x="${x(m)}" y="${DH - 3}" text-anchor="${i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}">${t}</text>`).join("");
  const yl = (ref == null || Math.abs(y(hi) - y(ref)) > 10 ? `<text class="h-axis" x="${DL - 4}" y="${y(hi) + 3}" text-anchor="end">${hi}</text>` : "")
    + (ref == null || Math.abs(y(lo) - y(ref)) > 10 ? `<text class="h-axis" x="${DL - 4}" y="${y(lo) + 3}" text-anchor="end">${lo}</text>` : "");
  const shadeRect = shade ? `<rect class="h-span" x="${x(shade[0]).toFixed(1)}" y="0" width="${(x(shade[1]) - x(shade[0])).toFixed(1)}" height="${DH - DB}"></rect>` : "";
  // A recorded class's sections (v1.25): shaded in turn, numbered at the top to match the list under the chart.
  const bandMarks = bands.map(([a, b], i) => {
    const x0 = x(Math.max(from, a)), x1 = x(Math.min(to, b));
    return x1 - x0 < 1 ? "" : `<rect class="h-band" data-odd="${i % 2}" x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${DH - DB}"></rect>${x1 - x0 >= 10 ? `<text class="h-axis h-band-n" x="${((x0 + x1) / 2).toFixed(1)}" y="10" text-anchor="middle">${i + 1}</text>` : ""}`;
  }).join("");
  // Sustained rises in a meeting (v1.28): a bar along the top over each, so the stretch stands out without colouring it as bad.
  const riseMarks = rises.map(([a, b]) => { const x0 = x(Math.max(from, a)), x1 = x(Math.min(to, b)); return x1 - x0 < 1 ? "" : `<rect class="h-rise" x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${DH - DB}"></rect><rect class="h-rise-bar" x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="4" rx="2"></rect>`; }).join("");
  const pinMarks = pins.filter((p) => p[1] != null).map(([m, v]) => `<circle class="h-pin" cx="${x(m).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"></circle>`).join("");
  return `<svg class="h-chart h-daychart" id="${id}" viewBox="0 0 ${DW} ${DH}" role="img" aria-label="${esc(label)}" data-pts="${esc(JSON.stringify(pts))}" data-unit="${esc(unit)}" data-l="${DL}" data-w="${DW}" data-from="${from}" data-to="${to}">
    ${shadeRect}${bandMarks}${riseMarks}<line class="h-base" x1="${DL}" x2="${DW}" y1="${DH - DB}" y2="${DH - DB}"></line>${yl}${refLine}${marks}${pinMarks}<line class="h-cursor" x1="0" x2="0" y1="0" y2="${DH - DB}" hidden></line>${xl}</svg>
    <p class="h-readout" data-for="${id}" aria-live="polite"></p>`;
}

// Heart rate through the day (v1.10), with the resting rate as the reference line.
function heartPanel(day) {
  const pts = state.detail?.[day.date]?.hr;
  if (!pts?.length) return "";
  const rest = state.wellness?.[day.date]?.resting_hr, ex = extremes(pts);
  const lo = Math.max(30, Math.floor((Math.min(ex.low[1], rest ?? 999) - 5) / 10) * 10), hi = Math.ceil((ex.high[1] + 5) / 10) * 10;
  return `<section class="sr-panel h-card" data-card="heart" aria-label="Heart rate through the day">${head("heart", "Heart rate", rest != null ? `resting ${rest} bpm` : "", "heart")}
    <div class="h-figline"><span><b class="h-big">${ex.low[1]}–${ex.high[1]}</b> bpm</span><span class="h-muted">low ${clockOf(ex.low[0])} · high ${clockOf(ex.high[0])}</span></div>
    ${dayChart({ id: "d-hr", wide: 640, high: 220, pts, lo, hi, ref: rest, refLabel: rest != null ? `${rest}` : null, unit: "bpm", label: `Heart rate through the day, ${ex.low[1]} to ${ex.high[1]} beats a minute${rest != null ? `, resting ${rest}` : ""}` })}
</section>`;
}

// --- Meetings and heart rate (v1.12, Stew, 18 Dec 2026) ---
// Each work meeting with the heart rate through it, to look back on how a difficult moment felt.
// Tap a meeting for its own chart, tap the moment you remember, and note what happened: it goes
// into that day's Journal under Health. The dashed line is his usual daytime heart rate (v1.18), not resting:
// sitting up and talking is above resting for everyone.
const meet = { byDate: {}, loading: new Set() };
async function loadMeetings(date) {
  if (meet.loading.has(date) || meet.byDate[date]) return;
  meet.loading.add(date);
  try { meet.byDate[date] = await send("GET", `/meetings?date=${date}`); }
  catch (x) { meet.byDate[date] = { error: x.message, meetings: [], moments: [] }; }
  finally { meet.loading.delete(date); }
  if (currentTab() === "today" && state.days[state.index]?.date === date && sheet.hidden) render();
}
const heartScale = (pts, rest) => {
  const vals = pts.map((p) => p[1]).concat(rest != null ? [rest] : []);
  return { lo: Math.max(30, Math.floor((Math.min(...vals) - 5) / 10) * 10), hi: Math.ceil((Math.max(...vals) + 5) / 10) * 10 };
};
// With no readings, say why (Stew, 30 Dec 2026): the watch had only synced to Garmin up to an earlier time.
function meetingText(m, got) {
  if (m.rises?.length) return `${riseCount(m)} · up to ${m.peak[1]} bpm`;
  if (m.peak != null) return `Up to ${m.peak[1]} bpm at ${clockOf(m.peak[0])}, average ${m.avg}`;
  return waitingOnWatch(m, got) ? `Watch synced only to ${clockOf(got.hr_until)}` : "No readings from the watch";
}
// Sustained rises (Stew, 30 Dec 2026): 10 or more over his usual daytime for 6 minutes or more, worked out by the server.
const riseCount = (m) => m.rises.length === 1 ? `Raised ${clockOf(m.rises[0].from)} to ${clockOf(m.rises[0].to)}` : `Raised ${m.rises.length} times`;
const riseList = (m) => m.rises.map((r) => `<li class="sr-row"><div class="sr-row-main">${clockOf(r.from)} to ${clockOf(r.to)}<div class="sr-row-sub">${r.to - r.from} minutes, up to ${r.peak[1]} at ${clockOf(r.peak[0])}</div></div>
  <button type="button" class="sr-btn sr-btn-quiet h-rise-note" data-at="${r.peak[0]}">Note this</button></li>`).join("");
const waitingOnWatch = (m, got) => got?.hr_until != null && m.from > got.hr_until;
// What a meeting is compared with: his usual daytime heart rate, else (an older server, or too few days) resting.
const meetingRef = (got) => got.usual_day != null ? { bpm: got.usual_day, name: "usual daytime" } : { bpm: got.resting ?? null, name: "resting" };
// A small line for the row: the meeting's own readings, on the same scale as its sheet.
function spark(m, base) {
  const pts = m.pts.filter(([t]) => t >= m.from && t <= m.to);
  if (pts.length < 2) return "";
  const W = 72, H = 28, { lo, hi } = heartScale(pts, base), x = (t) => ((t - m.from) / Math.max(1, m.to - m.from)) * W, y = (v) => H - 2 - ((v - lo) / (hi - lo)) * (H - 4);
  const ref = base != null ? `<line class="h-limit" x1="0" x2="${W}" y1="${y(base).toFixed(1)}" y2="${y(base).toFixed(1)}"></line>` : "";
  return `<svg class="h-spark" viewBox="0 0 ${W} ${H}" aria-hidden="true">${ref}${runs(pts).map((r) => `<polyline class="h-line" points="${r.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"></polyline>`).join("")}</svg>`;
}
function meetingsPanel(day) {
  if (day.date < plusDays(state.today, -14) || !state.days.length) return "";
  const got = meet.byDate[day.date];
  if (!got) { loadMeetings(day.date); return ""; }
  if (got.error) return "";
  if (!got.meetings.length) return "";
  const base = meetingRef(got);
  const rows = got.meetings.map((m) => {
    const n = got.moments.filter((x) => x.event_id === m.id).length;
    return `<li><button class="sr-row h-meet" type="button" data-meeting="${esc(m.id)}">
      <div class="sr-row-main">${esc(m.title)}<div class="sr-row-sub">${clockOf(m.from)} to ${clockOf(m.to)} · ${esc(meetingText(m, got))}${n ? ` · ${n} note${n > 1 ? "s" : ""}` : ""}</div></div>
      <span class="sr-row-end">${m.rises?.length ? `<span class="h-rise-tag">Raised</span>` : ""}${spark(m, base.bpm)}</span></button></li>`;
  }).join("");
  return `<section class="sr-panel" aria-label="Meetings and your heart rate">${head("meetings", "Meetings", base.bpm != null ? `${base.name} ${base.bpm} bpm` : "work calendar")}
    <ul class="sr-list h-meets">${rows}</ul>${!got.has_hr ? `<p class="h-gauge-note">No heart rate from the watch for this day yet. Open Garmin Connect on your phone to sync the watch; Health picks it up within about 3 hours.</p>`
      : got.meetings.some((m) => waitingOnWatch(m, got)) ? `<p class="h-gauge-note">The watch has only synced to Garmin up to ${clockOf(got.hr_until)}. Open Garmin Connect on your phone to sync it; Health picks it up within about 3 hours.</p>` : ""}</section>`;
}
// --- Workouts from the watch (v1.13, Murmur 1.38) ---
// A row opens a sheet with Garmin's figures for its kind, the route of an outdoor swim, walk or run,
// the heart rate through it (the watch's file, else the day's readings) and the time in each zone.
function activityRow(name, sub, minutes, w) {
  const line = w ? [sub && sub !== "Garmin" && !/^Garmin\b/.test(sub) ? sub : w.ifit || w.recorded?.title ? titleOf(w) : "", spanText(w), summaryLine(w)].filter(Boolean).join(" · ") : sub;
  const inner = `<div class="sr-row-main">${esc(name)}<div class="sr-row-sub">${esc(line)}</div></div><span class="sr-row-end">${minutes ?? "—"} min${w ? ` ${NEXT}` : ""}</span>`;
  return w ? `<li><button class="sr-row h-meet h-workout" type="button" data-workout="${esc(String(w.id))}">${inner}</button></li>` : `<li class="sr-row">${inner}</li>`;
}
// The route on a real map (v1.14): the street map made pale (v2.0), or satellite, north up.
function mapStyle() { const k = store.getItem("health-map"); return MAP_STYLES[k] ? k : "map"; }
function routePicture(route, style = mapStyle()) {
  const [W, H, clear] = mac.matches ? [560, 620, {}] : [390, 318, { head: 64, foot: 80, fill: 0.86 }], m = mapView(route, W, H, clear), st = MAP_STYLES[style];
  if (!m) return "";
  const line = m.pts.map((p) => p.join(",")).join(" "), [sx, sy] = m.pts[0], [ex, ey] = m.pts.at(-1), box = `viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"`;
  const tiles = m.tiles.map((t) => `<image href="${esc(st.url(m.z, t.x, t.y))}" x="${t.left}" y="${t.top}" width="${t.size + 0.5}" height="${t.size + 0.5}" preserveAspectRatio="none"></image>`).join("");
  const other = Object.keys(MAP_STYLES).find((k) => k !== style);
  return `<div class="h-act-pic" data-pic="map" data-style="${style}"><svg class="h-map-tiles" data-style="${style}" ${box} aria-hidden="true">${tiles}</svg>
    <svg ${box} role="img" aria-label="The route on a ${style === "map" ? "street map" : "satellite picture"}, about ${m.metres} metres across, north up"><polyline class="h-route-halo" points="${line}"></polyline><polyline class="h-route-line" points="${line}"></polyline>
    <circle class="h-route-end" cx="${ex}" cy="${ey}" r="8"></circle><circle class="h-route-start" cx="${sx}" cy="${sy}" r="8"></circle></svg></div>
    <button type="button" class="h-act-b" id="act-map" data-map="${other}" aria-label="Show the ${MAP_STYLES[other].name.toLowerCase()} instead">${LAYERS}</button><small class="h-map-credit">${esc(st.credit)}</small>`;
}
const LAYERS = ic('<path d="M12 3.5 21 8.5l-9 5-9-5zM3 13.5l9 5 9-5"/>');
// No route and no photo: the heart rate is the picture. It reads out under a finger like every day chart.
function heartPicture(w, hr) {
  const W = mac.matches ? 560 : 390, H = mac.matches ? 380 : 210, vs = hr.map((p) => p[1]), lo = Math.min(...vs) - 25, hi = Math.max(...vs) + 6;
  const from = hr[0][0], to = hr.at(-1)[0], x = (m) => ((m - from) / Math.max(0.1, to - from)) * W, y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const line = hr.map(([m, v]) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return `<div class="h-act-pic" data-pic="heart"><svg class="h-daychart" id="a-pic" viewBox="0 0 ${W} ${H}" role="img" aria-label="Heart rate through the ${esc(titleOf(w).toLowerCase())}, ${Math.min(...vs)} to ${Math.max(...vs)} beats a minute" data-pts="${esc(JSON.stringify(hr))}" data-unit="bpm" data-l="0" data-w="${W}" data-from="${from}" data-to="${to}">
    <polygon class="h-area" points="0,${H} ${line} ${W},${H}"></polygon><polyline class="h-line" points="${line}"></polyline><line class="h-cursor" x1="0" x2="0" y1="0" y2="${H}" hidden></line></svg></div>`;
}
const workoutAt = () => { const [, date, id] = location.hash.slice(1).split("&"); return { date, id, w: (state.workouts?.[date] ?? []).find((x) => String(x.id) === id) ?? null }; };
// An activity is its own page, so the phone's Back closes it and returns to where you were (v2.0; a sheet before).
let actFrom = null;
function openWorkout(date, id) {
  if (!(state.workouts?.[date] ?? []).some((x) => String(x.id) === String(id))) return;
  actFrom = { top: window.scrollY };
  location.hash = `#activity&${date}&${id}`;
}
function activityView() {
  const { date, w } = workoutAt(), back = `<button type="button" class="h-act-b" id="act-back" aria-label="Back">${PREV}</button>`;
  if (!w) return `<article class="h-act"><div class="h-act-side"><div class="h-act-pic" data-pic="none"></div>${back}</div><div class="h-act-body">${state.loading ? `<div class="sr-skel" style="height:200px"></div>` : `<h1 tabindex="-1">Not found</h1><p class="h-act-when">This activity isn't among the last 90 days from your watch.</p>`}</div></article>`;
  const k = workoutKind(w.type, w.name), hr = heartOf(w, state.detail?.[date]?.hr), day = state.days.find((d) => d.date === date);
  // The Journal line it goes with has his words and the place.
  const line = day?.activities[pairActivities(day.activities, state.workouts?.[date] ?? []).indexOf(w)] ?? null;
  const from = Math.max(0, Math.floor((w.start_min ?? 0) - 3)), to = Math.min(1440, Math.ceil((w.start_min ?? 0) + (w.minutes ?? 0) + 3));
  // A class Murmur recorded (v1.25): its sections from the trainer's words, each with the heart rate through it.
  const secs = w.recorded?.sections?.length ? sectionStats(w.recorded.sections, hr) : [];
  const outside = ["swim", "walk", "run", "ride"].includes(k), photo = outside ? day?.photos.map((p) => state.photos[p]).find(Boolean) : null;
  const map = routePicture(w.route), pic = map || (photo ? `<div class="h-act-pic" data-pic="photo"><img src="${esc(photo)}" alt="That morning's photo, ${esc(formatDate(date))}"></div>` : hr && !secs.length ? heartPicture(w, hr) : `<div class="h-act-pic" data-pic="none"></div>`);
  const heartIsPic = pic.includes('data-pic="heart"'), sec = (title, html, meta = "") => `<section class="h-act-sec"><h2>${title}${meta ? `<span>${meta}</span>` : ""}</h2>${html}</section>`;
  const { large, more } = screenFigures(w, k === "meditation" ? hr : null), small = (s) => (s ? `<small>${esc(s)}</small>` : "");
  const top = w.figures?.max_hr ?? (hr ? Math.max(...hr.map((p) => p[1])) : null);
  let out = large.length ? `<dl class="h-act-figs">${large.map(([l, v, s]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}${small(s)}</dd></div>`).join("")}</dl>` : "";
  if (hr && !heartIsPic) {
    const rest = state.wellness?.[date]?.resting_hr, { lo, hi } = heartScale(hr, rest);
    out += sec("Heart rate", dayChart({ id: "w-hr", pts: hr, lo, hi, kind: secs.length ? "line" : "area", ref: rest, refLabel: rest != null ? `${rest}` : null, unit: "bpm", from, to, bands: secs.map((x) => [x.from, x.to]),
      label: `Heart rate through the ${titleOf(w).toLowerCase()}, ${Math.min(...hr.map((p) => p[1]))} to ${Math.max(...hr.map((p) => p[1]))} beats a minute${secs.length ? `, in ${secs.length} sections` : ""}` })
      + (secs.length ? `<p class="h-gauge-note">Shaded in turn: the class's sections, numbered as below</p>` : ""), top != null ? `highest ${top}` : "");
  }
  if (secs.length) out += sec("The class, section by section", `<ol class="sr-list h-sections">${secs.map((x, i) => `<li class="sr-row"><span class="h-sec-n" aria-hidden="true">${i + 1}</span><div class="sr-row-main">${esc(x.name)}<div class="sr-row-sub">${clockOf(x.from)} to ${clockOf(x.to)} · ${esc(x.kind)}</div></div>
    <span class="sr-row-end">${x.avg != null ? `${x.avg}<small> avg</small> · ${x.peak}<small> top</small>` : "—"}</span></li>`).join("")}</ol>
    <p class="h-gauge-note">Sections picked out of the trainer's words, recorded on your phone by Murmur. Heart rate in beats a minute.</p>`);
  if (Array.isArray(w.temps) && w.temps.length > 1) {
    const vals = w.temps.map((p) => p[1]), lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
    out += sec(k === "swim" ? "Temperature at the watch" : "Temperature", dayChart({ id: "w-temp", pts: w.temps, lo, hi, unit: "°C", from, to, label: `Temperature at the watch, ${Math.min(...vals)} to ${Math.max(...vals)} degrees` })
      + (k === "swim" ? `<p class="h-gauge-note">The watch sits on your wrist, so it reads warm at first and settles towards the water's temperature.</p>` : ""), `lowest ${Math.min(...vals)}°`);
  }
  // His own zones (Moves), from the readings; Garmin's only where there are none.
  const mine = zoneMinutes(hr, maxHr()), zones = mine ? null : zonesOf(w);
  if (mine && (k !== "meditation" || mine.slice(1).some((m) => m >= 0.5))) out += sec("Time in each heart rate zone", zoneBlock(mine, maxHr()));
  else if (zones && !mine) out += sec("Time in each heart rate zone", `<div class="h-zones" role="img" aria-label="${esc(zones.map(([l, m]) => `${l} ${m} min`).join(", "))}">${zones.map(([, , sh], i) => sh ? `<i data-z="${i + 1}" style="flex:${sh}"></i>` : "").join("")}</div>
    <dl class="h-figs h-zone-list">${zones.map(([l, m], i) => `<div data-z="${i + 1}"><dt><i></i>${esc(l)}</dt><dd>${m}<small> min</small></dd></div>`).join("")}</dl>`);
  if (more.length) out += sec("More from the watch", `<dl class="h-act-more">${more.map(([l, v, s]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}${small(s)}</dd></div>`).join("")}</dl>`);
  const when = [formatDate(date), spanText(w)].filter(Boolean).join(", ") + (line?.place ? ` · ${line.place}` : w.ifit ? " · with the watch" : "");
  return `<article class="h-act"><div class="h-act-side">${pic}${back}</div><div class="h-act-body"><h1 tabindex="-1">${esc(titleOf(w))}</h1><p class="h-act-when">${esc(when)}</p>${heartIsPic ? `<p class="h-readout" data-for="a-pic" aria-live="polite"></p>` : ""}${line?.felt ? `<p class="h-act-felt">“${esc(line.felt)}”</p>` : ""}${out}</div></article>`;
}
function wireActivity() {
  const on = currentTab() === "activity";
  document.body.classList.toggle("h-onact", on);
  if (!on) return;
  document.getElementById("act-back").addEventListener("click", () => { if (actFrom) history.back(); else location.hash = "#moves"; });
  document.getElementById("act-map")?.addEventListener("click", (e) => { store.setItem("health-map", e.currentTarget.dataset.map); render(); document.getElementById("act-map")?.focus({ preventScroll: true }); });
}

function openMeeting(date, id, picked = null) {
  const got = meet.byDate[date], m = got?.meetings.find((x) => x.id === id);
  if (!m) return;
  const base = meetingRef(got), moments = got.moments.filter((x) => x.event_id === id);
  const from = Math.max(0, m.from - 15), to = Math.min(1440, m.to + 15);
  let chart = `<p class="h-gauge-note">${waitingOnWatch(m, got) ? `The watch has only synced to Garmin up to ${clockOf(got.hr_until)}. Open Garmin Connect on your phone to sync it, then come back.` : "No heart rate from the watch for this meeting."}</p>`;
  if (m.pts.length) {
    const { lo, hi } = heartScale(m.pts, base.bpm);
    chart = dayChart({ id: "m-hr", pts: m.pts, lo, hi, ref: base.bpm, refLabel: base.bpm != null ? `${base.bpm}` : null, unit: "bpm", from, to, shade: [m.from, m.to], rises: (m.rises ?? []).map((r) => [r.from, r.to]),
      pins: moments.map((x) => [x.minute, x.bpm]), label: `Heart rate from ${clockOf(from)} to ${clockOf(to)}${m.peak ? `, highest ${m.peak[1]} at ${clockOf(m.peak[0])}` : ""}` })
      + `<p class="h-gauge-note">Shaded: the meeting${m.rises?.length ? " · bar at the top: raised" : ""}${base.bpm != null ? ` · dashed: ${base.name}, ${base.bpm}` : ""} · dots: your notes</p>`;
  }
  const rises = m.rises?.length ? `<h3 class="h-sec">Raised for a while</h3><ul class="sr-list h-rises">${riseList(m)}</ul>
    <p class="h-gauge-note">10 or more over your usual daytime (${base.bpm}) for 6 minutes or more. It shows your body was stirred, not why: walking in or talking does it too.</p>` : "";
  const figs = m.avg != null ? `<dl class="h-figs h-figs-watch"><div><dt>Average</dt><dd>${m.avg}<small> bpm</small></dd></div><div><dt>Highest</dt><dd>${m.peak[1]}<small> at ${clockOf(m.peak[0])}</small></dd></div>${base.bpm != null ? `<div><dt>${cap(base.name)}</dt><dd>${base.bpm}<small> bpm</small></dd></div>` : ""}</dl>` : "";
  const list = moments.length ? `<ul class="sr-list">${moments.map((x) => `<li class="sr-row"><div class="sr-row-main">${esc(x.note)}<div class="sr-row-sub">${clockOf(x.minute)}${x.bpm != null ? ` · heart ${x.bpm}` : ""}</div></div></li>`).join("")}</ul>` : "";
  const startAt = picked ?? m.rises?.[0]?.peak[0] ?? m.peak?.[0] ?? m.from;
  showSheet(`${sheetHead(esc(m.title))}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">${formatDate(date)}, ${clockOf(m.from)} to ${clockOf(m.to)}</p>
    ${figs}${chart}${rises}${list}
    <form id="mm"><div class="sr-field"><label for="mm-note">What happened at <b id="mm-time">${clockOf(startAt)}</b>?</label><textarea class="sr-textarea" id="mm-note" rows="3" maxlength="1000" placeholder="What was said, how it felt, what you tried"></textarea>
      <span class="sr-help">Tap the chart to choose the moment. Goes into that day's Journal, under Health, with the time and heart rate (not the meeting's name).</span></div>
    <p class="sr-error" id="mm-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="mm-close">Close</button><button class="sr-btn sr-btn-primary" type="submit">Save the note</button></div></form>`);
  const q = (sel) => sheet.querySelector(sel);
  let minute = startAt;
  wireDayCharts(sheet, (t) => { minute = t; q("#mm-time").textContent = clockOf(t); });
  q("#mm-close").addEventListener("click", closeSheet);
  sheet.querySelectorAll(".h-rise-note").forEach((b) => b.addEventListener("click", () => {
    minute = Number(b.dataset.at); q("#mm-time").textContent = clockOf(minute); q("#mm-note").focus();
  }));
  q("#mm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = q("#mm-error"), note = q("#mm-note").value.trim();
    if (!note) { err.textContent = "Write a few words about what happened."; err.hidden = false; return; }
    e.submitter?.setAttribute("aria-busy", "true");
    try {
      const { moment } = await send("POST", "/moments", { date, event_id: id, minute, note });
      got.moments = [...got.moments, moment].sort((a, b) => a.minute - b.minute);
      toast("Saved to your Journal.");
      openMeeting(date, id);
      render();
    } catch (x) { err.textContent = x.message; err.hidden = false; e.submitter?.removeAttribute("aria-busy"); }
  });
}

// The main sleep on a 20:00 to 12:00 line, or 06:00 to 22:00 when he slept in the day. With Garmin's stages
// (v1.10) it's a hypnogram: awake at the top, then REM, light and deep at the bottom; else one bar from bed to up.
const NIGHT_FROM = -240, NIGHT_TO = 720; // minutes from midnight: 20:00 the evening before to 12:00
function nightPanel(day) {
  const n = state.sleeps?.[day.date], g = state.detail?.[day.date]?.sleep;
  if (!n && !g) return "";
  return `<section class="sr-panel h-card" data-card="night" aria-label="Main sleep">${head("night", "Main sleep", "", "night")}${nightBody(n, g)}${g?.score != null ? `<p class="h-gauge-note h-breath-line">Garmin sleep score <b>${g.score}</b> of 100</p>` : ""}${g?.breathing != null ? `<button type="button" class="h-breath" data-card="breathing">Breathing <b>${g.breathing} a minute</b>, an estimate</button>` : ""}${MADE.sleep}</section>`;
}
// The hours asleep, bed and up times, and the chart (hypnogram or bed-to-up bar); Today and its opened card share it.
function nightBody(n, g) {
  const asleep = n?.minutes ?? ((g?.deep ?? 0) + (g?.light ?? 0) + (g?.rem ?? 0) || null);
  const bed = n?.bed ?? (g?.start != null ? clockOf(g.start) : null), up = n?.woke ?? (g?.end != null ? clockOf(g.end) : null);
  const hypno = g?.stages?.length > 0, axis = nightAxis(hypno ? null : bed);
  const ticks = [2, 6, 10, 14].map((h) => `<span style="left:${pct((h / 16) * 100)}">${clockOf(axis + h * 60)}</span>`).join("");
  let chart = "";
  if (hypno) {
    const W2 = 326, rowH = 16, H2 = rowH * 4;
    const xs = (m) => ((Math.max(NIGHT_FROM, Math.min(NIGHT_TO, m)) - NIGHT_FROM) / (NIGHT_TO - NIGHT_FROM)) * W2;
    const row = Object.fromEntries(STAGES.map((s, i) => [s.key, i]));
    const rects = g.stages.map(([a, b, st]) => `<rect class="h-stage" data-stage="${st}" x="${xs(a).toFixed(1)}" y="${row[st] * rowH + 2}" width="${Math.max(1, xs(b) - xs(a)).toFixed(1)}" height="${rowH - 4}" rx="2"></rect>`).join("");
    const grid = [2, 6, 10, 14].map((h) => `<line class="h-grid" x1="${(h / 16) * W2}" x2="${(h / 16) * W2}" y1="0" y2="${H2}"></line>`).join("");
    chart = `<div class="h-hypno"><ul class="h-hypno-rows">${STAGES.map((s) => `<li>${s.label}</li>`).join("")}</ul>
      <svg class="h-chart" viewBox="0 0 ${W2} ${H2}" preserveAspectRatio="none" aria-hidden="true">${grid}${rects}</svg></div><div class="h-ticks h-ticks-hypno">${ticks}</div>`;
  } else {
    const span = nightSpan(bed, up, axis);
    if (span) chart = `<div class="h-track h-track-night" role="img" aria-label="Asleep ${esc(bed)} to ${esc(up)}"><i class="h-fill h-fill-night" style="left:${pct(span.from * 100)};width:${pct((span.to - span.from) * 100)}"></i>${[2, 6, 10, 14].map((h) => `<i class="h-tick" style="left:${pct((h / 16) * 100)}"></i>`).join("")}</div><div class="h-ticks">${ticks}</div>`;
  }
  const stages = STAGES.filter((s) => g?.[s.key] != null);
  return `<div class="h-figline"><span><b class="h-big">${asleep != null ? esc(hoursText(asleep)) : "—"}</b> asleep</span><span class="h-muted">${bed && up ? `${esc(bed)} – ${esc(up)}` : ""}</span></div>${chart}
    ${stages.length ? `<dl class="h-figs h-stages" aria-label="Sleep stages, an estimate">${stages.map((s) => `<div data-stage="${s.key}"><dt><i></i>${s.label}</dt><dd>${esc(hoursText(g[s.key]))}</dd></div>`).join("")}</dl>` : ""}`;
}

// Tap or drag across a day chart: the nearest reading, said in words.
// onPick(minute, value) hears each reading chosen (the meeting sheet uses it to pin a moment).
function wireDayCharts(root = $app, onPick = null) {
  root.querySelectorAll(".h-daychart").forEach((svg) => {
    const pts = JSON.parse(svg.dataset.pts || "[]"), out = root.querySelector(`.h-readout[data-for="${svg.id}"]`), cur = svg.querySelector(".h-cursor");
    const L = Number(svg.dataset.l), Wd = Number(svg.dataset.w), unit = svg.dataset.unit;
    const from = Number(svg.dataset.from ?? 0), span = Number(svg.dataset.to ?? 1440) - from;
    const show = (e) => {
      const r = svg.getBoundingClientRect(), vx = ((e.clientX - r.left) / r.width) * Wd;
      const m = from + ((vx - L) / (Wd - L)) * span;
      let best = null;
      for (const p of pts) if (!best || Math.abs(p[0] - m) < Math.abs(best[0] - m)) best = p;
      if (!best || Math.abs(best[0] - m) > 30) return;
      const cx = L + ((best[0] - from) / span) * (Wd - L);
      cur.setAttribute("x1", cx); cur.setAttribute("x2", cx); cur.removeAttribute("hidden");
      out.textContent = `${clockOf(best[0])}: ${best[1]}${unit ? " " + unit : ""}`;
      onPick?.(best[0], best[1]);
    };
    svg.addEventListener("pointerdown", show); svg.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "mouse") show(e); });
  });
}

// --- Cards that open (v1.14, Stew, 18 Dec 2026: "click on them to enlarge them and access more
// functionality beyond the summary"). Each card opens a big sheet: the day, larger, with day arrows;
// then its history over 2 weeks, 4 weeks or 3 months, with the facts under it and a table.
// Trends' charts open the same sheets; Moving, Meditation, Calories and Fat open their chart enlarged.
const cardRange = { id: store.getItem("health.cardRange") || "2w" };
/** Minutes medium or high a day; the average score a day where the minutes aren't there (a server before v1.18). */
function stressHistory(id, from, to) {
  const s = daily(Object.keys(state.wellness ?? {}).sort().map((d) => ({ date: d, raised: raisedOn(d) })), "raised", from, to), f = facts(s), avg = wSeries("stress", from, to);
  if (f) return { histTitle: "Minutes medium or high, a day", average: `average ${Math.round(f.average)} min`, hist: chart({ id, unit: "min", points: s.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value == null ? "no reading" : `${p.value} min medium or high`}` })), labels: histLabels(s) })
    + figsDl([["Average", Math.round(f.average), "min"], ["Most", f.best.value, shortDay(f.best.date)], ["Least", f.least.value, shortDay(f.least.date)]])
    + table(["Day", "Medium", "High", "Average score"], s.map((p, i) => [p, avg[i]]).filter(([p]) => p.value != null).reverse().map(([p, a]) => [shortDay(p.date), `${state.wellness[p.date].stress_medium_min ?? 0} min`, `${state.wellness[p.date].stress_high_min ?? 0} min`, a?.value])) };
  const g = facts(avg);
  if (!g) return { histTitle: "Average score, a day", average: "", hist: noneYet("Garmin stress scores") };
  return { histTitle: "Average score, a day", average: `average ${Math.round(g.average)} of 100`, hist: chart({ id, kind: "dot", max: 100, grid: [25, 50, 75], points: avg.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value ?? "no reading"}` })), labels: histLabels(avg) })
    + historyTable(["Day", "Average score"], avg, (v) => v) };
}
const figsDl = (rows) => {
  const r = rows.filter(Boolean);
  return r.length ? `<dl class="h-figs h-figs-watch h-cardfigs">${r.map(([k, v, sub]) => `<div><dt>${k}</dt><dd>${v}${sub ? `<small> ${sub}</small>` : ""}</dd></div>`).join("")}</dl>` : "";
};
const wSeries = (key, from, to) => daily(Object.entries(state.wellness ?? {}).map(([date, x]) => ({ date, ...x })), key, from, to);
const restingSeries = (from, to) => daily(Object.keys(state.wellness ?? {}).sort().map((d) => ({ date: d, resting: restingOn(d) })), "resting", from, to);
const histLabels = (s) => edgeLabels(s, (p) => shortDay(p.date));
const latestGoal = (key, to) => Object.entries(state.wellness ?? {}).filter(([d, x]) => d <= to && x?.[key] != null).sort().at(-1)?.[1][key] ?? null;
/** A day's readings an hour at a time, for the opened heart rate and Body Battery cards. */
const hourTable = (pts, unit) => table(["Hour", "Lowest", "Average", "Highest"], hourly(pts).map((h) => [clockOf(h.hour * 60), ...[h.low, h.average, h.high].map((v) => `${v}${unit}`)]), "Hour by hour");
const historyTable = (head, series, fmt) => table(head, series.filter((p) => p.value != null).reverse().map((p) => [shortDay(p.date), fmt(p.value)]));
const noneYet = (what) => `<p class="sr-help">No ${what} in this range yet.</p>`;

// What is behind the rings: the day's own activities and meals, then each ring's days against its goal.
const ringSeries = (from, to) => {
  const byDate = new Map(state.days.map((d) => [d.date, d]));
  const rows = [];
  for (let d = from; d <= to; d = addDays(d, 1)) { const day = byDate.get(d), r = Object.fromEntries(ringsOn(day, d).map((x) => [x.key, x.value])); rows.push({ date: d, eat: state.foodDays?.[d] ?? null, move: day ? r.move : null, steps: stepsOn(d)?.steps ?? null, still: day ? r.still : null }); }
  return rows;
};
// A night's figure opened: where it sits in his range, then every night.
function nightOpened({ title, name, what, unit, on, any, date, from, pad, madeOf }) {
  const v = on(date) ?? any(date), r = nightRange(on, date);
  const day = v == null ? "" : `<div class="h-figline"><span><b class="h-big">${v}</b> ${unit}</span><span class="h-muted">${on(date) == null ? "slept in the day" : against(v, r)}</span></div>${r ? `<p class="h-gauge-note">${r.settled ? "Your usual, 8 in 10 nights" : `Your range so far, ${r.nights} nights`}: ${r.lo} to ${r.hi} ${unit}</p>` : ""}${madeOf}`;
  const s = daily(Object.keys(state.wellness ?? {}).sort().map((d) => ({ date: d, v: any(d) })), "v", from, date), f = facts(s);
  const hist = f ? lineHist(`k-n-${name.slice(0, 3)}`, s, ` ${unit}`, pad, f) + figsDl([["Average", Math.round(f.average), unit], ["Highest", f.best.value, shortDay(f.best.date)], ["Lowest", f.least.value, shortDay(f.least.date)]])
    + historyTable(["Day", name], s, (x) => `${x} ${unit}`) : noneYet(what);
  return { title, day, histTitle: `${title}, a night`, hist };
}
const CARDS = {
  rings(date, from) {
    const d = state.days.find((x) => x.date === date), r = ringsOn(d, date);
    const did = [...(d?.activities ?? []).map((a) => [KIND_NAMES[a.kind] ?? cap(a.kind), a.place || a.what || "", a.minutes]), ...(d?.meditation ? [["Meditation", d.meditation.teacher || "", d.meditation.minutes]] : [])];
    const day = `${figsDl(r.map((x) => [`<i class="h-ringdot" style="background:var(--ring-${x.key})"></i>${x.label}`, x.value == null ? "—" : n0(x.value), `${x.goal != null ? `of ${n0(x.goal)} ` : ""}${x.unit}`]).toSpliced(2, 0, r[1].steps != null && [`<i class="h-ringdot" style="background:var(--ring-move)"></i>Steps`, n0(r[1].steps), `of ${n0(r[1].stepsGoal)}`]))}
      ${did.length ? `<ul class="sr-list h-did">${did.map(([k, sub, m]) => activityRow(k, sub, m)).join("")}</ul>` : `<p class="h-gauge-note">Nothing in your Journal for moving or sitting still.</p>`}
      <button type="button" class="sr-btn sr-btn-secondary" data-foodday="${date}">See the food</button>`;
    const rows = ringSeries(from, date);
    const one = (x) => { const s = daily(rows, x.key, from, date), f = facts(s, x.goal), over = x.key === "eat" && x.goal ? s.filter((p) => p.value > x.goal).length : 0;
      return `<h3 class="h-sec">${{ eat: "Eaten, a day", move: "Moving, a day", steps: "Steps, a day", still: "Meditation, a day" }[x.key]}</h3>` + (f ? chart({ id: `k-ring-${x.key}`, limit: x.goal, unit: x.unit, points: s.map((p) => ({ value: p.value, over: x.key === "eat" && x.goal && p.value > x.goal, tip: `${shortDay(p.date)}: ${p.value == null ? "nothing logged" : `${n0(p.value)} ${x.unit}`}` })), labels: histLabels(s) })
        + figsDl([["Average", n0(f.average), x.unit], x.goal && (x.key === "eat" ? ["Over the target", over, `of ${f.days} days`] : [{ move: "Minutes reached", steps: "Steps reached" }[x.key] ?? "Goal closed", f.reached, `of ${f.days} days`])]) : `<p class="sr-help">Nothing logged in this range yet.</p>`); };
    const goals = goalsOf(state.profile);
    const hist = [r[0], r[1], { key: "steps", unit: "steps", goal: goals.steps }, r[2]].map(one).join("") + table(["Day", "Eaten", "Moving", "Steps", "Still"], rows.filter((x) => x.eat != null || x.move != null || x.steps != null || x.still != null).reverse().map((x) => [shortDay(x.date), x.eat == null ? null : `${n0(x.eat)} kcal`, x.move == null ? null : `${x.move} min`, x.steps == null ? null : n0(x.steps), x.still == null ? null : `${x.still} min`]));
    return { title: "Eat, move and still", day, histTitle: "Day by day", hist };
  },
  steps(date, from) {
    const st = stepsOn(date), goal = state.wellness?.[date]?.steps_goal ?? latestGoal("steps_goal", date);
    const day = st ? stepsBody(st, goal) + stepsMade(st) : "";
    const s = stepSeries(from, date), f = facts(s, goal);
    const hist = f ? chart({ id: "k-steps", limit: goal, limitLabel: goal ? n0(goal) : null, points: s.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value == null ? "no count" : n0(p.value) + " steps"}` })), labels: histLabels(s) })
      + figsDl([["Average", n0(f.average), "a day"], ["Most", n0(f.best.value), shortDay(f.best.date)], goal && ["Garmin's goal reached", f.reached, `of ${f.days} days`]])
      + historyTable(["Day", "Steps"], s, n0) : noneYet("steps");
    return { title: "Steps", day, histTitle: "Steps, a day", hist };
  },
  battery(date, from) {
    const w = state.wellness?.[date], pts = state.detail?.[date]?.battery;
    let day = "";
    if (pts?.length) {
      const ex = extremes(pts);
      day = dayChart({ id: "k-battery", pts, lo: 0, hi: 100, kind: "area", unit: "", tall: true, label: `Garmin Body Battery score through the day, ${ex.low[1]} to ${ex.high[1]}` })
        + figsDl([["Highest", ex.high[1], `at ${clockOf(ex.high[0])}`], ["Lowest", ex.low[1], `at ${clockOf(ex.low[0])}`], w?.battery_charged != null && ["Charged", `+${w.battery_charged}`], w?.battery_drained != null && ["Drained", `−${w.battery_drained}`]]);
    } else if (w?.battery_high != null || w?.battery_low != null) {
      day = batteryBar(w)
        + figsDl([["Highest", w.battery_high ?? "—"], ["Lowest", w.battery_low ?? "—"], w.battery_charged != null && ["Charged", `+${w.battery_charged}`], w.battery_drained != null && ["Drained", `−${w.battery_drained}`]]);
    }
    if (day) day += (pts?.length ? hourTable(pts, "") : "") + MADE.battery;
    const hi = wSeries("battery_high", from, date), lo = wSeries("battery_low", from, date), f = facts(hi);
    const hist = f ? chart({ id: "k-battery-h", kind: "range", max: 100, grid: [50], points: hi.map((p, i) => ({ hi: p.value, lo: lo[i].value, tip: `${shortDay(p.date)}: ${p.value == null || lo[i].value == null ? "no reading" : `${lo[i].value} to ${p.value}`}` })), labels: histLabels(hi) })
      + figsDl([["Highs average", Math.round(f.average)], ["Highest high", f.best.value, shortDay(f.best.date)], ["Lowest high", f.least.value, shortDay(f.least.date)]])
      + table(["Day", "Low", "High"], hi.map((p, i) => [p, lo[i]]).filter(([h, l]) => h.value != null || l.value != null).reverse().map(([h, l]) => [shortDay(h.date), l.value, h.value])) : noneYet("Garmin Body Battery scores");
    return { title: "Garmin Body Battery score", day, histTitle: "Low to high, a day", hist };
  },
  stress(date, from) {
    const w = state.wellness?.[date], m = stressMinutes(w);
    let day = m ? `<div class="h-figline"><span><b class="h-big">${m.raised}</b> min medium or high</span></div>${stressBar(m)}` : "";
    if (w?.stress != null) day += figsDl([["Average score", w.stress, "of 100"], w.stress_max != null && ["Highest score", w.stress_max, "of 100"]]);
    if (day) day += MADE.stress;
    return { title: "Garmin stress score", day, ...stressHistory("k-stress-h", from, date) };
  },
  intensity(date, from) {
    const wk = weekByDay(state.wellness, date), im = weekIntensity(state.wellness, date), w = state.wellness?.[date];
    const goal = im?.goal ?? latestGoal("intensity_goal", date) ?? 150;
    const day = im ? `<div class="h-figline"><span><b class="h-big">${n0(im.total)}</b> this week</span><span class="h-muted">${im.total >= goal ? "goal reached" : `${n0(goal - im.total)} to go`}</span></div>`
      + chart({ id: "k-week", points: wk.map((d) => ({ value: d.date > date ? null : d.total, tip: `${shortDay(d.date)}: ${d.total == null ? "no reading" : `${d.total} (${d.moderate} moderate, ${d.vigorous} vigorous ×2)`}` })), labels: wk.map((d, i) => [i, "MTWTFSS"[i]]) })
      + figsDl([["Today", w?.intensity_moderate != null || w?.intensity_vigorous != null ? (w.intensity_moderate ?? 0) + 2 * (w.intensity_vigorous ?? 0) : "—"], ["Moderate", w?.intensity_moderate ?? "—", "min"], ["Vigorous", w?.intensity_vigorous ?? "—", "min, counts double"]]) + MADE.intensity : "";
    const mondays = [];
    for (let d = addDays(from, -((new Date(from + "T12:00:00Z").getUTCDay() + 6) % 7)); d <= date; d = addDays(d, 7)) mondays.push(d);
    const weeks = mondays.map((m) => ({ date: m, value: weekIntensity(state.wellness, addDays(m, 6) > date ? date : addDays(m, 6))?.total ?? null }));
    const f = facts(weeks, goal);
    const hist = f ? chart({ id: "k-int-h", limit: goal, points: weeks.map((p) => ({ value: p.value, tip: `w/c ${shortDay(p.date)}: ${p.value == null ? "no readings" : `${p.value} of ${goal}`}` })), labels: edgeLabels(weeks, (p) => shortDay(p.date)) })
      + figsDl([["Average", Math.round(f.average), "a week"], ["Goal reached", f.reached, `of ${f.days} weeks`]])
      + historyTable(["Week of", "Minutes"], weeks, (v) => v) : noneYet("intensity minutes");
    return { title: "Intensity minutes", day, histTitle: "Minutes a week", hist };
  },
  heart(date, from) {
    const pts = state.detail?.[date]?.hr, rest = state.wellness?.[date]?.resting_hr, st = dayStats(pts);
    let day = "";
    if (st) {
      const { lo, hi } = heartScale(pts, rest);
      day = dayChart({ id: "k-hr", pts, lo, hi, ref: rest, refLabel: rest != null ? `${rest}` : null, unit: "bpm", tall: true, label: `Heart rate through the day, ${st.low[1]} to ${st.high[1]} beats a minute` })
        + figsDl([["Average", st.average, "bpm"], ["Lowest", st.low[1], `at ${clockOf(st.low[0])}`], ["Highest", st.high[1], `at ${clockOf(st.high[0])}`], rest != null && ["Resting", rest, "bpm"]]) + hourTable(pts, " bpm");
    } else if (rest != null) day = figsDl([["Resting", rest, "bpm"]]) + `<p class="sr-help">No readings through this day from the watch.</p>`;
    const s = restingSeries(from, date), f = facts(s);
    const hist = f ? lineHist("k-rest-h", s, " bpm", 5, f) + figsDl([["Average", Math.round(f.average), "bpm"], ["Lowest", f.least.value, shortDay(f.least.date)], ["Highest", f.best.value, shortDay(f.best.date)]])
      + historyTable(["Day", "Resting"], s, (v) => `${v} bpm`) : noneYet("resting heart rates");
    return { title: "Heart rate", day, histTitle: "Resting heart rate, a night", hist: hist + (f ? MADE.resting : "") };
  },
  hrv: (date, from) => nightOpened({ title: "HRV", name: "HRV", what: "HRV readings", unit: "ms", on: hrvNight, any: hrvAny, date, from, pad: 10, madeOf: MADE.hrv }),
  asleep: (date, from) => nightOpened({ title: "Heart rate asleep, average", name: "Asleep", what: "nights with a heart rate", unit: "bpm", on: asleepOn, any: asleepAny, date, from, pad: 5, madeOf: MADE.asleep }),
  night(date, from) {
    const n = state.sleeps?.[date], g = state.detail?.[date]?.sleep;
    let day = "";
    if (n || g) {
      day = nightBody(n, g)
        + (() => { const sh = stageShares(g).filter((x) => x.key !== "awake" && x.share != null); return sh.length ? `<p class="h-gauge-note">Of your sleep, estimated: ${sh.map((x) => `${x.label.toLowerCase() === "rem" ? "REM" : x.label.toLowerCase()} ${x.share}%`).join(" · ")}</p>` : ""; })()
        + figsDl([g?.score != null && ["Garmin sleep score", g.score, "of 100"], g?.breathing != null && ["Breathing, estimate", g.breathing, "a minute"], g?.stress != null && ["Garmin stress score asleep", g.stress, "of 100"]])
        + MADE.sleep;
    }
    const s = daily(Object.entries(state.sleeps ?? {}).map(([d, x]) => ({ date: d, minutes: x.minutes })), "minutes", from, date), f = facts(s);
    const scores = daily(Object.entries(state.detail ?? {}).map(([d, x]) => ({ date: d, score: x?.sleep?.score ?? null })), "score", from, date);
    const hist = f ? chart({ id: "k-night-h", points: s.map((p) => ({ value: p.value == null ? null : p.value / 60, tip: `${shortDay(p.date)}: ${p.value == null ? "no record" : hoursText(p.value)}` })), labels: histLabels(s) })
      + figsDl([["Average", esc(hoursText(Math.round(f.average)))], ["Longest", esc(hoursText(f.best.value)), shortDay(f.best.date)], ["Shortest", esc(hoursText(f.least.value)), shortDay(f.least.date)], facts(scores) && ["Garmin sleep score", Math.round(facts(scores).average), "on average"]])
      + historyTable(["Night", "Asleep"], s, (v) => hoursText(v)) : noneYet("nights");
    return { title: "Main sleep", day, histTitle: "Hours asleep, a night", hist };
  },
  calories(date, from) {
    const w = state.wellness?.[date];
    const day = w?.calories_total != null ? figsDl([["Total", n0(w.calories_total), "kcal"], w.calories_active != null && ["Active", n0(w.calories_active), "kcal"], w.calories_resting != null && ["Resting", n0(w.calories_resting), "kcal"]]) + MADE.calories : "";
    const s = wSeries("calories_total", from, date), f = facts(s);
    const hist = f ? chart({ id: "k-cal-h", points: s.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value == null ? "no reading" : n0(p.value) + " kcal"}` })), labels: histLabels(s) })
      + figsDl([["Average", n0(f.average), "kcal"], ["Most", n0(f.best.value), shortDay(f.best.date)]]) + historyTable(["Day", "kcal"], s, n0) : noneYet("calories from the watch");
    return { title: "Calories burned, estimate", day, histTitle: "Burned, a day", hist };
  },
  breathing(date, from) {
    const w = state.wellness?.[date], g = state.detail?.[date]?.sleep;
    const figs = figsDl([g?.breathing != null && ["Asleep", g.breathing, "a minute"], w?.breathing != null && ["All day", w.breathing, "a minute"], w?.breathing_low != null && ["Lowest", w.breathing_low], w?.breathing_high != null && ["Highest", w.breathing_high]]);
    const day = figs && figs + MADE.breathing;
    const s = wSeries("breathing", from, date), f = facts(s);
    const hist = f ? lineHist("k-br-h", s, "", 2, f) + figsDl([["Average", Math.round(f.average * 10) / 10, "a minute"]]) + historyTable(["Day", "Breaths a minute"], s, (v) => v) : noneYet("breathing readings");
    return { title: "Breathing, estimate", day, histTitle: "Breaths a minute, whole day", hist };
  },
  floors(date, from) {
    const w = state.wellness?.[date];
    const day = w?.floors != null ? `<div class="h-figline"><span><b class="h-big">${w.floors}</b> floors climbed</span></div>${MADE.floors}` : "";
    const s = wSeries("floors", from, date), f = facts(s);
    const hist = f ? chart({ id: "k-fl-h", points: s.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value ?? "no reading"}` })), labels: histLabels(s) })
      + figsDl([["Average", Math.round(f.average), "a day"], ["Most", f.best.value, shortDay(f.best.date)]]) + historyTable(["Day", "Floors"], s, (v) => v) : noneYet("floors");
    return { title: "Floors, estimate", day, histTitle: "Floors, a day", hist };
  },
};
CARDS.resting = CARDS.heart;
// A line over days, with his average as the dashed tick, scaled to the readings.
function lineHist(id, s, unit, pad, f) {
  const vs = s.map((p) => p.value).filter((v) => v != null);
  const lo = Math.max(0, Math.floor((Math.min(...vs) - pad) / 5) * 5), hi = Math.ceil((Math.max(...vs) + pad) / 5) * 5;
  return chart({ id, kind: "line", min: lo, max: hi, limit: f.days > 1 ? Math.round(f.average) : null, points: s.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value == null ? "no reading" : p.value + unit}` })), labels: histLabels(s) });
}

function openCard(key, date) {
  const make = CARDS[key];
  if (!make) return;
  const c = make(date, cardFrom(date, cardRange.id));
  const before = addDays(date, -1), after = addDays(date, 1);
  const nav = `<div class="h-cardnav"><button type="button" class="h-icbtn" data-cday="${before}" aria-label="Day before">${PREV}</button><span>${esc(dayName(date))} <span class="h-muted">${esc(shortDate(date))}</span></span><button type="button" class="h-icbtn" data-cday="${after}" aria-label="Next day" ${after > state.today ? "disabled" : ""}>${NEXT}</button></div>`;
  const seg = `<div class="sr-seg" role="group" aria-label="Range">${CARD_RANGES.map((r) => `<button type="button" data-crange="${r.id}" aria-pressed="${r.id === cardRange.id}">${r.label}</button>`).join("")}</div>`;
  showSheet(`${sheetHead(esc(c.title))}${nav}<div class="h-cardday">${c.day || `<p class="sr-help">Nothing from the watch for this day.</p>`}</div>
    <div class="h-cardhist"><h3 class="h-sec">${esc(c.histTitle)}</h3>${seg}</div>${c.hist}
    <button type="button" class="sr-btn sr-btn-secondary h-closefoot" id="sheet-close">Close</button>`);
  sheet.classList.add("h-big");
  wireDayCharts(sheet);
  wireBarCharts(sheet);
  sheet.querySelector("[data-foodday]")?.addEventListener("click", (e) => { closeSheet(); location.hash = "#food"; loadFood(e.currentTarget.dataset.foodday); });
  sheet.querySelectorAll("[data-cday]").forEach((b) => b.addEventListener("click", () => openCard(key, b.dataset.cday)));
  sheet.querySelectorAll("[data-crange]").forEach((b) => b.addEventListener("click", () => {
    cardRange.id = b.dataset.crange; store.setItem("health.cardRange", cardRange.id);
    const top = sheet.scrollTop; openCard(key, date); sheet.scrollTop = top;
  }));
}

// A Trends chart with no card of its own opens larger, its table unfolded.
function enlarge(section) {
  const title = section.querySelector(".sr-panel-head > span")?.textContent ?? "";
  const body = section.cloneNode(true);
  body.querySelector(".sr-panel-head")?.remove();
  body.querySelectorAll("[id]").forEach((el) => { el.id = "e-" + el.id; });
  body.querySelectorAll("[data-for]").forEach((el) => { el.dataset.for = "e-" + el.dataset.for; });
  body.querySelectorAll("details").forEach((d) => { d.open = true; });
  const range = RANGES.find((r) => r.id === trends.range)?.label ?? "";
  showSheet(`${sheetHead(esc(title))}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">The last ${esc(range.toLowerCase())}</p>${body.innerHTML}
    <button type="button" class="sr-btn sr-btn-secondary h-closefoot" id="sheet-close">Close</button>`);
  sheet.classList.add("h-big");
  wireBarCharts(sheet);
}

// Trends' charts that have a card of their own.
const TREND_CARDS = { "c-steps": "steps", "c-battery": "battery", "c-stress": "stress", "c-intensity": "intensity", "c-resting": "heart", "c-hrv": "hrv", "c-asleep": "asleep", "c-nights": "night" };
// Every card that opens: its chevron and the tiles open it; a tap on the card opens it too, except on its
// chart (which reads out a figure), a link, a button or a fold.
function wireCards(root = $app) {
  const onTrends = currentTab() === "trends";
  const dateNow = () => (onTrends ? state.today : state.days[state.index]?.date ?? state.today);
  const open = (key) => {
    if (onTrends && CARD_RANGES.some((r) => r.id === trends.range)) cardRange.id = trends.range;
    openCard(key, dateNow());
  };
  if (onTrends) {
    root.querySelectorAll("section.sr-panel").forEach((sec) => {
      const id = sec.querySelector(".h-chart")?.id;
      if (!id) return;
      const key = TREND_CARDS[id], headEl = sec.querySelector(".sr-panel-head");
      sec.classList.add("h-card");
      if (key) sec.dataset.card = key; else sec.dataset.enlarge = "";
      headEl?.insertAdjacentHTML("beforeend", `<button type="button" class="h-open" ${key ? `data-card="${key}"` : "data-enlarge"} aria-label="Open ${esc(headEl.firstElementChild?.textContent ?? "chart")}">${NEXT}</button>`);
    });
  }
  root.querySelectorAll("button[data-card]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); open(b.dataset.card); }));
  root.querySelectorAll("button[data-enlarge]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); enlarge(b.closest("section")); }));
  root.querySelectorAll("section.h-card").forEach((sec) => sec.addEventListener("click", (e) => {
    // On the Mac a chart reads out as the pointer moves over it, so a click opens its card; on a phone a tap reads it.
    if (e.target.closest(`button, a, details, input, textarea, select${mac.matches ? "" : ", .h-chart:not([aria-hidden])"}`)) return;
    if (sec.dataset.card) open(sec.dataset.card); else enlarge(sec);
  }));
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const KIND_NAMES = { swim: "Swim", sauna: "Sauna", class: "Class", meditation: "Meditation", walk: "Walk", run: "Run", stretch: "Stretch", work: "Work", other: "Exercise" };
const CLASS_TYPES = ["Strength", "Cardio", "Yoga", "Stretch", "HIIT", "Walking", "Other"];
const PLACES = ["Havre des Pas pool", "The sea", "Somewhere else"];
// iFit's workouts are only in its app (iFIT Workouts, com.ifit.wolf); ifit.com/classes doesn't exist.
// On Android, open the app, or its Play Store page if it isn't installed. Elsewhere, iFit's site.
const IFIT_PLAY = "https://play.google.com/store/apps/details?id=com.ifit.wolf";
const IFIT_APP = "intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.ifit.wolf;S.browser_fallback_url=" + encodeURIComponent(IFIT_PLAY) + ";end";
const IFIT_WEB = "https://www.ifit.com/";

// --- talking to the server ---
async function send(method, path, body) {
  const key = store.getItem("health.key");
  if (!key) throw new Error("Connect this device first.");
  let r;
  try {
    r = await fetch(SERVER + path, { method, headers: { "x-health-key": key, "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch { throw new Error("Couldn't reach Health. Check the connection and try again."); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error ? cap(out.error) + "." : "Health couldn't save that (" + r.status + ").");
  return out;
}

let toastTimer;
function toast(words) {
  const t = document.getElementById("toast");
  t.innerHTML = `<span>${esc(words)}</span>`; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
}

function todayStub() {
  // No Journal entry yet today: show a card for today so logging has a home.
  return { date: state.today, journal_id: null, morning: null, photos: [], activities: [], meditation: null, sleep: null, stress: null, felt: null };
}

// --- Habits (v1.22): calligraphy, stretching, touch typing and a daily sketch (v1.31) ---
// Shown only when the server sends `habits`: {start, day, habits: {key: score}}, straight from the database's habit_scores(),
// which the Daily habits morning message reads too. His answers are the only thing saved.
const habitScore = (h) => { const s = state.habits.habits[h.key]; return { ...s, next_task: s.next, ...rewardsOf(h, s), today: s.days[state.today] ?? null, routine: state.routines?.[h.key] ?? null }; };
const TICK = ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const STATE_WORDS = { full: "done", tiny: "tiny version", pass: "free pass", miss: "missed", ask: "no answer yet", today: "today, not done yet", ahead: "to come" };
const habitBtn = (h, date, result, words, kind = "secondary", label = "") => `<button type="button" class="sr-btn sr-btn-${kind}" data-habit="${h.key}" data-on="${date}" data-result="${result}"${label ? ` aria-label="${esc(label)}"` : ""}>${words}</button>`;

function habitWeeks(h, s) {
  const rows = weeksOf(s.days, startOf(h, state.habits), state.today);
  const mark = { full: TICK, tiny: "tiny", pass: "pass", miss: ic('<path d="M7 7l10 10M17 7L7 17"/>'), ask: "?" };
  return `<div class="h-hweeks" role="group" aria-label="${h.name}, the last ${rows.length === 1 ? "week" : rows.length + " weeks"}"><div class="h-hrow" aria-hidden="true">${"MTWTFSS".split("").map((l) => `<b>${l}</b>`).join("")}</div>${rows.map((w) => `<div class="h-hrow">${w.map((d) => `<i ${d.state ? `data-s="${d.state}" role="img" aria-label="${esc(formatDate(d.date))}: ${STATE_WORDS[d.state]}"` : 'aria-hidden="true"'}>${mark[d.state] ?? ""}</i>`).join("")}</div>`).join("")}</div>`;
}
function habitCard(h, first) {
  const s = habitScore(h), t = state.today;
  const pass = s.pass_used ? `Free pass used ${dayName(s.pass_used).toLowerCase() === "today" ? "today" : "on " + new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(s.pass_used + "T12:00:00Z"))}` : "Free pass ready";
  const asks = s.ask.slice(-3).map((d) => `<div class="h-hask"><p><b>${esc(d === addDays(t, -1) ? "Yesterday" : shortDate(d))}:</b> did you do it?</p><div class="h-hbtns">${habitBtn(h, d, "full", "Yes")}${h.tiny ? habitBtn(h, d, "tiny", "Tiny") : ""}${habitBtn(h, d, "miss", "No", "quiet")}</div></div>`).join("");
  const done = { full: "Done today", tiny: "Tiny version done today", pass: "Free pass used today", miss: "Missed today" }[s.today];
  const act = done ? `<div class="h-hdone"><span>${s.today === "miss" || s.today === "pass" ? "" : TICK}${done}</span>${s.auto.includes(t) ? "" : habitBtn(h, t, "", "Undo", "quiet", `Undo ${h.name} today`)}</div>${s.routine ? `<div class="h-stlinks"><a class="sr-btn sr-btn-quiet" href="#stretch">Open the stretches</a>${videoFor(s.routine, t) ? `<a class="sr-btn sr-btn-quiet" href="#stretch&video">Open today's class</a>` : ""}</div>` : ""}`
    : t < startOf(h, state.habits) ? `<p class="h-gauge-note">Starts ${esc(shortDate(startOf(h, state.habits)))}.</p>`
    : h.auto ? `<p class="h-gauge-note">Finish a session in the typing app's Daily tab and today ticks itself.</p>`
    : `${s.routine ? startStretches(first) : ""}<div class="h-hbtns">${habitBtn(h, t, "full", "Done", first && !s.routine ? "primary" : "secondary", `${h.name} done today`)}${h.tiny ? habitBtn(h, t, "tiny", h.tiny, "secondary", `${h.name}, tiny version: ${h.tiny}`) : ""}</div>`;
  const pts = h.points ? `<p class="h-hline">${s.level ? `Level <b>${esc(s.level)}</b> · ` : ""}<b>${s.points}</b> ${s.points === 1 ? "point" : "points"}</p>` : "";
  const task = s.next_task && !done ? `<p class="h-hline">Today: <b>${esc(s.next_task)}</b></p>` : "";
  const last = h.rewards?.at(-1).day;
  const rewards = h.rewards ? `<div class="h-hrew"><div class="h-track" role="img" aria-label="${s.streak} of ${last} days"><i class="h-fill h-fill-move" style="left:0;width:${pct(100 * s.streak / last)}"></i></div><ul>${s.rewards.map((r) => `<li ${r.earned ? "data-earned" : ""}><b>Day ${r.day}</b><span>${esc(cap(r.what))}</span><small>${r.earned ? "Earned" : r.day === s.next.day ? `${daysText(s.next.left)} to go` : ""}</small></li>`).join("")}</ul></div>` : "";
  return `<section class="sr-panel" aria-label="${h.name}">${head(h.key, h.name, h.goal)}<div class="h-figline"><span><b class="h-big">${s.streak}</b> ${s.streak === 1 ? "day" : "days"} in a row</span><span>${pass}</span></div>${pts}${task}${s.routine ? phaseLine(s) : ""}${asks}${act}${habitWeeks(h, s)}${rewards}</section>`;
}
function habitsView() {
  const list = habitsIn(state.habits), first = list.find((h) => !h.auto && state.today >= startOf(h, state.habits) && !habitScore(h).today);
  return `<header class="sr-appbar"><h1>Habits</h1></header><div class="h-body h-habits">${list.map((h) => habitCard(h, h === first)).join("")}</div>`;
}
function habitsToday(day) {
  if (!state.habits || day.date !== state.today || state.today < state.habits.start) return "";
  const all = habitsIn(state.habits).filter((h) => state.today >= startOf(h, state.habits)).map((h) => [h, habitScore(h)]), n = all.filter(([, s]) => s.today === "full" || s.today === "tiny").length;
  return `<section class="sr-panel h-htoday" aria-label="Habits">${head("habits", "Habits", `${n} of ${all.length} done`)}<ul class="sr-list">${all.map(([h, s]) => {
    const done = s.today === "full" || s.today === "tiny";
    const end = done ? `<span class="h-htick" role="img" aria-label="Done">${TICK}</span>` : s.today ? `<span class="h-muted">${cap(STATE_WORDS[s.today])}</span>` : h.auto ? `<span class="h-muted">Ticks itself</span>` : habitBtn(h, state.today, "full", "Done", "secondary", `${h.name} done today`);
    return `<li class="sr-row"><a class="sr-row-main" href="${s.routine && !s.today && !videoFor(s.routine, state.today) ? "#stretch" : "#habits"}"><b>${h.name}</b><div class="sr-row-sub">${h.goal ? `${h.goal} · ` : ""}${daysText(s.streak)} in a row</div></a>${end}</li>`;
  }).join("")}</ul></section>`;
}
function wireHabits() {
  $app.querySelectorAll("[data-habit]").forEach((b) => b.addEventListener("click", async () => {
    const { habit, on, result } = b.dataset;
    b.setAttribute("aria-busy", "true");
    try {
      const { habits } = await send("POST", "/habits", { habit, date: on, result: result || null });
      state.habits = habits; if (habit === "stretching") videoDay(on, false); render();
      const h = HABITS.find((x) => x.key === habit), s = habitScore(h), won = (result === "full" || result === "tiny") && s.rewards.find((r) => r.day === s.streak);
      toast(won ? `Day ${won.day}: ${won.what} is yours.` : !result ? "Undone." : result === "miss" ? (s.days[on] === "pass" ? "Free pass used. Your streak is safe." : "Noted. The streak starts again.") : `${h.name}: ${daysText(s.streak)} in a row.`);
    } catch (x) { b.removeAttribute("aria-busy"); toast(x.message); }
  }));
}

// Stretching, step by step (v1.23): a stretch a screen, its video on loop in the page, then "Done" or "Not done", and either
// goes to the next. The routine comes from the server ("routines"), never from this file: the page's repo is public.
// Where he has got to is kept on the device for the day; the last stretch saves the day by itself.
const stretching = () => currentTab() === "stretch" && !!stretchRoutine();
const stretchRoutine = () => (state.habits && state.today >= state.habits.start ? state.routines?.stretching : null);
const STRETCH = HABITS.find((h) => h.key === "stretching");
let going = null; try { going = JSON.parse(store.getItem("health.stretch") || "null"); } catch {}
function goingNow() {
  const r = stretchRoutine();
  if (going?.date !== state.today || going.phase !== r.phase) going = { date: state.today, phase: r.phase, step: 0, marks: {} };
  return going;
}
const keepGoing = () => store.setItem("health.stretch", JSON.stringify(going));
function startStretches(first) {
  const g = goingNow(), n = phaseOf(stretchRoutine()).steps.length, on = g.step > 0 && g.step < n;
  const v = videoFor(stretchRoutine(), state.today), kind = first ? "primary" : "secondary";
  if (!v) return `<a class="sr-btn sr-btn-${kind} h-hstart" href="#stretch">${on ? `Carry on, stretch ${g.step + 1} of ${n}` : "Start the stretches"}</a>`;
  return `<div class="h-stpick" role="group" aria-label="Your own routine or today's class">
    <div><b>My own routine</b><span>${esc(phaseOf(stretchRoutine()).name)}, ${on ? `stretch ${g.step + 1} of ${n}` : `${n} stretches`}</span><a class="sr-btn sr-btn-${kind}" href="#stretch" aria-label="${on ? "Carry on with" : "Start"} my own routine">${on ? "Carry on" : "Start"}</a></div>
    <div><b>Today's class</b><span>${esc(v.title)}${classWords(v) ? `<br>${esc(cap(classWords(v)))}` : ""}</span><a class="sr-btn sr-btn-${kind}" href="${esc(v.url)}" target="_blank" rel="noopener" data-class aria-label="Open today's class on Patreon">Open Patreon</a></div>
  </div><p class="h-gauge-note">Either one counts as a full day.</p>`;
}
// Today's class (v1.26, #stretch&video): a members' post, so it opens on Patreon and is never embedded. This screen waits
// behind it with one Done, which saves a full day.
const videoNow = () => (currentTab() === "stretch" && location.hash.split("&")[1] === "video" && stretchRoutine() ? videoFor(stretchRoutine(), state.today) : null);
function videoView(v) {
  const done = habitScore(STRETCH).today === "full";
  return `<div class="h-cook h-stretch" data-stretch="${stretchKey()}"><div class="h-cooktop"><a class="h-icbtn" href="#habits" aria-label="Stop stretching">${CLOSE_X}</a><h1>Today's class</h1><span></span></div><div class="h-cookprog" aria-hidden="true"></div><div class="h-cookmain">
    <div><h2 class="h-cookstep" id="st-name" tabindex="-1">${esc(v.title)}</h2>${classWords(v) ? `<p class="h-stamount">${esc(cap(classWords(v)))}</p>` : ""}<p class="h-muted">${esc(v.source)}, on Patreon</p></div>
    <div class="h-stfeel"><p>Go gently, and leave out anything that hurts your back.</p></div>
    <a class="sr-btn sr-btn-secondary" href="${esc(v.url)}" target="_blank" rel="noopener">Open on Patreon</a></div>
    <div class="h-cookfoot h-stfoot"><a class="sr-btn sr-btn-secondary" href="#habits">Back to Habits</a><button type="button" class="sr-btn sr-btn-primary" id="st-video"${done ? " disabled" : ""}>${done ? "Today is ticked" : "Done"}</button></div></div>`;
}
/** A day done with the class is a full day, but not one of the phase's: the list of those days says which. */
const videoDay = (date, on) => { const r = state.routines?.stretching; if (r) r.video_days = [...(r.video_days ?? []).filter((d) => d !== date), ...(on ? [date] : [])]; };
async function saveVideo(b) {
  const date = state.today; b.disabled = true; b.setAttribute("aria-busy", "true");
  try {
    state.habits = (await send("POST", "/habits", { habit: "stretching", date, result: "full", video: true })).habits; videoDay(date, true);
    location.hash = "#habits"; toast(`Stretching: ${daysText(habitScore(STRETCH).streak)} in a row.`);
  } catch (x) { b.disabled = false; b.removeAttribute("aria-busy"); toast(x.message); }
}
function phaseLine(s) {
  const r = s.routine, p = phaseOf(r), n = phaseDays(r, s.days), next = nextPhase(r, s.days);
  return `<div class="h-hdone h-hphase"><p class="h-hline"><b>${esc(p.name)}</b> · ${next ? `${daysText(n)} done` : `${n} of ${PHASE_DAYS} days`}</p><button type="button" class="sr-btn sr-btn-quiet" id="st-phase">See or change</button></div>${next ? `<div class="h-hask"><p>You've done ${n} days of ${esc(p.name.toLowerCase())}. Ready for the next one?</p><div class="h-hbtns"><button type="button" class="sr-btn sr-btn-secondary" data-phase="${next}">Move to ${esc(r.phases[next - 1].name.toLowerCase())}</button></div></div>` : ""}`;
}
const stretchKey = () => { const v = videoNow(); if (v) return `video-${v.url}`; const g = goingNow(); return g.step < phaseOf(stretchRoutine()).steps.length ? `${g.phase}-${g.step}` : ""; };
const markWord = (m) => (m === "done" ? "Done" : m === "skip" ? "Not done" : "");
function stretchView() {
  const v = videoNow(); if (v) return videoView(v);
  const g = goingNow(), p = phaseOf(stretchRoutine()), n = p.steps.length, s = p.steps[g.step];
  const top = `<div class="h-cooktop"><a class="h-icbtn" href="#habits" aria-label="Stop stretching">${CLOSE_X}</a><h1>${s ? `Stretch ${g.step + 1} of ${n}` : "Finished"}</h1><button type="button" class="h-icbtn" id="st-all" aria-label="All the stretches">${R_ICONS.list}</button></div>
    <div class="h-cookprog" aria-hidden="true">${p.steps.map((_, k) => `<i class="${k <= g.step ? "on" : ""}"></i>`).join("")}</div>`;
  if (!s) {
    const did = p.steps.filter((_, i) => g.marks[i] === "done").length, score = habitScore(STRETCH);
    const words = g.saving ? "Saving today…" : g.failed ? "Today isn't saved yet." : score.today === "full" || score.today === "tiny" ? `Today is ticked. ${daysText(score.streak)} in a row.` : "Nothing is marked done, so today isn't ticked.";
    return `<div class="h-cook h-stretch">${top}<div class="h-cookmain"><p class="h-cookstep" id="st-name" tabindex="-1">${did} of ${n} done.</p><p class="h-stamount" role="status">${words}</p>${g.failed ? `<p class="sr-error" role="alert">${esc(g.failed)}</p>` : ""}</div>
      <div class="h-cookfoot"><button type="button" class="sr-btn sr-btn-secondary" id="st-back">Back</button>${g.failed ? `<button type="button" class="sr-btn sr-btn-primary" id="st-save">Try again</button>` : `<a class="sr-btn sr-btn-primary" href="#habits">Back to Habits</a>`}</div></div>`;
  }
  const next = p.steps[g.step + 1];
  return `<div class="h-cook h-stretch" data-stretch="${stretchKey()}">${top}<div class="h-cookmain">
    <iframe class="h-stvid" src="${loopUrl(s.video)}" title="Video: ${esc(s.name)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
    <div><h2 class="h-cookstep" id="st-name" tabindex="-1">${esc(s.name)}</h2><p class="h-stamount">${esc(s.amount)}${s.optional ? " · optional" : ""}</p></div>
    <div class="h-stfeel"><b>It's right when</b><ul>${s.feel.map((f) => `<li>${esc(f)}</li>`).join("")}</ul><p>Go gently: 3 out of 10 effort.</p></div>
    <p class="h-cooknext">${next ? `<b>Next</b> ${esc(next.name)}` : "This is the last one."}</p>
    <div class="h-stlinks">${g.step ? `<button type="button" class="sr-btn sr-btn-quiet" id="st-back">Back one</button>` : ""}<a class="sr-btn sr-btn-quiet" href="https://www.youtube.com/watch?v=${encodeURIComponent(s.video)}" target="_blank" rel="noopener">Open in YouTube</a></div></div>
    <div class="h-cookfoot h-stfoot"><button type="button" class="sr-btn sr-btn-secondary" data-mark="skip">Not done</button><button type="button" class="sr-btn sr-btn-primary" data-mark="done">Done</button></div></div>`;
}
const stretchList = (steps, row) => `<ul class="sr-list h-stlist">${steps.map((s, i) => `<li class="sr-row">${row(s, i)}</li>`).join("")}</ul>`;
async function saveStretches() {
  const g = goingNow(), got = resultOf(phaseOf(stretchRoutine()).steps, g.marks);
  // His own routine after the class on the same day: still one full day, and now a day of the phase too.
  const res = got === "full" && stretchRoutine().video_days?.includes(g.date) ? "full" : betterOf(habitScore(STRETCH).today, got);
  g.failed = null; if (!res) return;
  g.saving = true; render();
  try { state.habits = (await send("POST", "/habits", { habit: "stretching", date: g.date, result: res })).habits; videoDay(g.date, false); }
  catch (x) { g.failed = x.message; }
  g.saving = false; keepGoing(); render();
}
function goTo(step) {
  const g = goingNow(); g.step = step; g.failed = null; keepGoing(); render(); window.scrollTo(0, 0);
  document.getElementById("st-name")?.focus({ preventScroll: true });
}
async function setPhase(phase) {
  try { state.routines = (await send("POST", "/habits/phase", { habit: "stretching", phase })).routines; closeSheet(); render(); toast(`You're on ${phaseOf(state.routines.stretching).name.toLowerCase()}.`); }
  catch (x) { toast(x.message); }
}
function wireStretches() {
  const on = (id, f) => document.getElementById(id)?.addEventListener("click", f);
  $app.querySelectorAll("[data-phase]").forEach((b) => b.addEventListener("click", () => setPhase(Number(b.dataset.phase))));
  on("st-phase", () => {
    const r = stretchRoutine() ?? state.routines.stretching;
    showSheet(`${sheetHead("Your stretches")}<p class="h-muted">${esc(r.source)}. Do at least ${PHASE_DAYS} days of a phase before the next one.</p>${r.phases.map((p, i) => `<section class="h-stphase"><div class="h-hdone"><b>${esc(p.name)} · ${esc(p.weeks.toLowerCase())}</b>${i + 1 === r.phase ? `<span>${TICK}You're here</span>` : `<button type="button" class="sr-btn sr-btn-secondary" data-phase="${i + 1}">Switch to this</button>`}</div><p class="h-muted">${p.steps.map((s) => esc(s.name)).join(", ")}</p></section>`).join("")}<button type="button" class="sr-btn sr-btn-secondary h-closefoot" id="sheet-close">Close</button>`);
    sheet.querySelectorAll("[data-phase]").forEach((b) => b.addEventListener("click", () => setPhase(Number(b.dataset.phase))));
  });
  // The class opens on Patreon by the link itself; Health moves to its Done screen, ready for when he comes back.
  $app.querySelector("[data-class]")?.addEventListener("click", () => { location.hash = "#stretch&video"; });
  if (!stretching()) return;
  if (videoNow()) { on("st-video", (e) => saveVideo(e.currentTarget)); return; }
  const g = goingNow(), n = phaseOf(stretchRoutine()).steps.length;
  $app.querySelectorAll("[data-mark]").forEach((b) => b.addEventListener("click", () => {
    g.marks[g.step] = b.dataset.mark; goTo(g.step + 1);
    if (g.step >= n) saveStretches();
  }));
  on("st-back", () => goTo(Math.max(0, g.step - 1))); on("st-save", saveStretches);
  on("st-all", () => {
    showSheet(`${sheetHead(esc(phaseOf(stretchRoutine()).name))}${stretchList(phaseOf(stretchRoutine()).steps, (s, i) => `<button type="button" class="sr-row-main h-stgo" data-go="${i}"><b>${i + 1}. ${esc(s.name)}</b><div class="sr-row-sub">${esc(s.amount)}${s.optional ? " · optional" : ""}</div></button><span class="h-muted">${markWord(g.marks[i])}</span>`)}<button type="button" class="sr-btn sr-btn-secondary h-closefoot" id="sheet-close">Close</button>`);
    sheet.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => { closeSheet(); goTo(Number(b.dataset.go)); }));
  });
}

// --- Moves (v1.20, Stew, 24 Dec 2026): sea swims, iFit classes, walks, meditation and stretching ---
// A card each with its last 14 days; a card opens that one's own figures (#moves&swim), beside the cards on
// the Mac and as its own page on a phone. The iFit class timer and everything logged stay here too.
const moves = { picked: {}, top: 0 };
const movesKind = () => { const k = location.hash.slice(1).split("&")[1]; return ACTIVITIES.some((a) => a.key === k) ? k : null; };
const heartIn = (t) => (t?.w ? heartOf(t.w, state.detail?.[t.date]?.hr) : null);
const sideOf = (t) => eitherSide(t.w, state.detail?.[t.date]?.hr);
const maxHr = () => maxHeart(state.profile, state.workouts, state.today);
const zonesIn = (t) => zoneMinutes(heartIn(t), maxHr());
const hardMinutes = (t) => { const z = zonesIn(t); return z ? Math.round(z[3] + z[4] + z[5]) : null; };
const minText = (m) => (m == null ? null : `${Math.round(m)} min`);
const kmText = (m) => (m == null ? null : `${(m / 1000).toFixed(2)} km`);
const paceText = (s) => (s == null ? null : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

// A card's own figure: [figure, unit, what it is about]. Without the watch, the minutes from the Journal.
function leadFigure(kind, t) {
  const f = t.w?.figures ?? {}, day = shortDay(t.date);
  if (kind === "swim" && f.avg_hr != null) return [f.avg_hr, "bpm average", [day, f.distance_m != null && `${Math.round(f.distance_m)} m`]];
  if (kind === "class" && hardMinutes(t) != null) return [hardMinutes(t), "min in zones 3 to 5", [day]];
  if (kind === "walk" && f.distance_m != null) return [(f.distance_m / 1000).toFixed(1), "km", [day, f.avg_hr != null && `heart ${f.avg_hr}`]];
  return [t.minutes == null ? "—" : Math.round(t.minutes), "min", [day, t.w ? f.avg_hr != null && `heart ${f.avg_hr}` : "no heart rate"]];
}
function strip(times, name) {
  const s = stripOf(times, state.today), most = Math.max(1, ...s.map((d) => d.minutes)), on = s.filter((d) => d.times).length;
  return `<div class="h-strip" role="img" aria-label="${esc(`${name}: ${plural(on, "day")} of the last ${s.length}`)}">${s.map((d) => `<i${d.times ? ` class="on" style="height:${Math.max(24, (d.minutes / most) * 100)}%"` : ""}></i>`).join("")}</div><div class="h-scale"><span>${shortDay(s[0].date)}</span><span>today</span></div>`;
}
function moveCard({ key, name }, shown) {
  const times = timesOf(key, state.days, state.workouts), n = stripOf(times, state.today).reduce((a, d) => a + d.times, 0), lead = times.length ? leadFigure(key, times.find((t) => t.w) ?? times[0]) : null;
  return `<a class="sr-panel h-card h-movecard" href="#moves&${key}" ${shown === key ? 'aria-current="true"' : ""}>${head(key, name, n ? `${n} in 14 days` : "").replace(/<\/span><\/div>$/, `<span class="h-open" aria-hidden="true">${NEXT}</span></span></div>`)}
    ${lead ? `<div class="h-figline"><span><b class="h-big">${lead[0]}</b> ${lead[1]}</span><span class="h-muted">${esc(lead[2].filter(Boolean).join(", "))}</span></div>` : `<p class="h-gauge-note">Nothing recorded yet</p>`}${strip(times, name)}</a>`;
}

// Heart rate or temperature from the start of the activity, with the time before it in grey behind.
function overlayChart({ id, now, before, from, to, lo, hi, grid, ticks, shade, label, high = 200 }) {
  const W = mac.matches ? 760 : 326, H = mac.matches ? high : Math.round(high * 0.8), L = 30, B = 18;
  const x = (t) => L + ((t - from) / (to - from)) * (W - L - 2), y = (v) => (H - B) - ((v - lo) / (hi - lo)) * (H - B - 6);
  const line = (pts, c) => runs((pts ?? []).filter(([t]) => t >= from && t <= to), 5).filter((r) => r.length > 1).map((r) => `<polyline class="h-line ${c}" points="${r.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"></polyline>`).join("");
  return `<svg class="h-chart" id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${shade ? `<rect class="h-span" x="${x(shade.from).toFixed(1)}" y="0" width="${(x(shade.to) - x(shade.from)).toFixed(1)}" height="${H - B}"></rect><text class="h-axis" x="${((x(shade.from) + x(shade.to)) / 2).toFixed(1)}" y="11" text-anchor="middle">${esc(shade.name)}</text>` : ""}
    ${grid.map((v) => `<line class="h-grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"></line><text class="h-axis" x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}<line class="h-base" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"></line>
    ${line(before, "h-line-prev")}${line(now, "")}${ticks.map(([t, s], i) => `<text class="h-axis" x="${x(t).toFixed(1)}" y="${H - 3}" text-anchor="${i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}">${esc(s)}</text>`).join("")}</svg>`;
}
const niceScale = (lines, step, pad) => { const vs = lines.flat().map((p) => p[1]), lo = Math.floor((Math.min(...vs) - pad) / step) * step, hi = Math.ceil((Math.max(...vs) + pad) / step) * step; const grid = []; for (let v = lo + step; v < hi; v += step) grid.push(v); return { lo, hi, grid }; };
const lineKey = (now, before) => `<p class="h-nkey"><span><i class="k-line"></i>${now}</span>${before ? `<span><i class="k-line k-prev"></i>${before}</span>` : ""}</p>`;
const panel = (icon, title, body, meta = "") => `<section class="sr-panel" aria-label="${esc(title)}">${head(icon, title, meta)}${body}</section>`;
const PULSE = made("your pulse at the wrist.");

// Minutes in each zone, and the one number the zones are shares of.
function zoneBlock(z, max) {
  const floors = zoneFloors(max), parts = z.slice(1).map((m, i) => ({ m, i: i + 1, span: i < 4 ? `${floors[i]} to ${floors[i + 1] - 1}` : `${floors[i]} and up` })), below = Math.round(z[0]);
  return `<div class="h-zones" role="img" aria-label="${esc(parts.map((p) => `Zone ${p.i} ${Math.round(p.m)} min`).join(", "))}">${parts.map((p) => (p.m ? `<i data-z="${p.i}" style="flex:${p.m.toFixed(2)}"></i>` : "")).join("")}</div>
    <dl class="h-figs h-zone-list h-zones5">${parts.map((p) => `<div data-z="${p.i}"><dt><i></i>Zone ${p.i}</dt><dd>${Math.round(p.m)}<small> min</small></dd><dd class="h-zspan">${p.span}</dd></div>`).join("")}</dl>${below ? `<p class="h-gauge-note">${below} min below Zone 1, under ${floors[0]} bpm</p>` : ""}`;
}
function maxStepper(max) {
  const top = highestRecorded(state.workouts);
  return `<div class="h-max"><div><b id="max-name">Highest heart rate</b><span>Zones start at 50, 60, 70, 80 and 90% of this.${top ? ` The highest your watch recorded is ${top}.` : ""}</span></div>
    <div class="h-step" role="group" aria-labelledby="max-name"><button type="button" class="h-icbtn" data-max="-1" aria-label="One lower" ${max <= MAX_HR.least ? "disabled" : ""}>−</button><b aria-live="polite">${max}</b><button type="button" class="h-icbtn" data-max="1" aria-label="One higher" ${max >= MAX_HR.most ? "disabled" : ""}>+</button></div></div>`;
}

// The times as a table; one the watch recorded can be picked, and shows above.
function timesTable(kind, times, shown) {
  const f = (t) => t.w?.figures ?? {}, bpm = (v) => v ?? null;
  const cols = {
    swim: [["Distance", (t) => (f(t).distance_m != null ? `${Math.round(f(t).distance_m)} m` : minText(t.minutes))], ["Per 100 m", (t) => paceText(f(t).pace_100m)], ["Heart", (t) => bpm(f(t).avg_hr)], ["Highest", (t) => bpm(f(t).max_hr)]],
    class: [["Minutes", (t) => (t.w?.minutes ?? t.minutes) == null ? null : Math.round(t.w?.minutes ?? t.minutes)], ["Zones 3 to 5", (t) => minText(hardMinutes(t))], ["Heart", (t) => bpm(f(t).avg_hr)], ["Highest", (t) => bpm(f(t).max_hr)]],
    walk: [["Distance", (t) => kmText(f(t).distance_m) ?? minText(t.minutes)], ["Per km", (t) => paceText(f(t).pace_km)], ["Heart", (t) => bpm(f(t).avg_hr)], ["Steps", (t) => (f(t).steps != null ? n0(f(t).steps) : null)]],
    meditation: [["Minutes", (t) => (t.minutes == null ? null : Math.round(t.minutes))], ["First", (t) => (t.w ? sitFigures(t.w, heartIn(t) ?? [], sideOf(t)).first : null)], ["Last", (t) => (t.w ? sitFigures(t.w, heartIn(t) ?? [], sideOf(t)).last : null)], ["Lowest", (t) => (t.w ? sitFigures(t.w, heartIn(t) ?? [], sideOf(t)).lowest : null)]],
    stretch: [["Minutes", (t) => (t.minutes == null ? null : Math.round(t.minutes))], ["Heart", (t) => bpm(f(t).avg_hr)], ["Highest", (t) => bpm(f(t).max_hr)]],
  }[kind];
  const row = (t) => `<tr${t.w && t.w === shown?.w ? ' aria-current="true"' : ""}><th scope="row">${t.w ? `<button type="button" class="h-pick" data-pick="${esc(String(t.w.id))}">${shortDay(t.date)}</button>` : shortDay(t.date)}</th>${cols.map(([, v]) => `<td>${v(t) ?? ""}</td>`).join("")}</tr>`;
  const table = (list) => `<table class="h-times"><thead><tr><th><span class="sr-visually-hidden">Day</span></th>${cols.map(([h]) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${list.map(row).join("")}</tbody></table>`;
  return table(times.slice(0, 8)) + (times.length > 8 ? `<details class="h-table"><summary>${times.length - 8} earlier</summary>${table(times.slice(8, 60))}</details>` : "");
}

const DETAIL = {
  swim(t, prev) {
    const hr = heartIn(t), f = t.w.figures ?? {}, end = t.w.minutes ?? 0, out = [];
    if (hr) {
      const side = sideOf(t), a = swimAround(t.w, side), now = lineOf(t.w, hr, side), was = prev && heartIn(prev) ? lineOf(prev.w, heartIn(prev), sideOf(prev)) : null;
      const { lo, hi, grid } = niceScale([now, was ?? []], 30, 4), to = Math.ceil(end + 31);
      out.push(panel("heart", "Heart rate, before, during and after", figsDl([a.before != null && ["15 min before", a.before, "bpm"], f.avg_hr != null && ["Swimming", f.avg_hr, "bpm"], f.max_hr != null && ["Highest", f.max_hr, "bpm"], a.after != null && ["5 to 20 min after", a.after, "bpm"]])
        + overlayChart({ id: "v-hr", now, before: was, from: -18, to, lo, hi, grid, shade: { from: 0, to: end, name: "in the sea" }, ticks: [[-18, "18 min before"], [0, "start"], [to, `${to} min`]], label: `Heart rate from 18 minutes before the swim to 31 after: ${[a.before != null && `${a.before} before`, f.avg_hr != null && `${f.avg_hr} swimming`, a.after != null && `${a.after} after`].filter(Boolean).join(", ")}` })
        + lineKey(shortDay(t.date), was && shortDay(prev.date)) + made("your pulse at the wrist: every few seconds in the swim, every 2 minutes around it. Moving about counts too.")));
    }
    if (t.w.temps?.length > 1) {
      const rel = (x) => x.w.temps.map(([m, v]) => [m - x.w.start_min, v]), now = rel(t), was = prev?.w.temps?.length > 1 ? rel(prev) : null, low = (l) => Math.min(...l.map((p) => p[1]));
      const { lo, hi, grid } = niceScale([now, was ?? []], 5, 1), to = Math.max(end, prev?.w.minutes ?? 0);
      out.push(panel("temp", "Temperature at your wrist", `<div class="h-figline"><span><b class="h-big">${low(now)}°</b> lowest</span><span class="h-muted">${was ? `${shortDay(prev.date)} ${low(was)}°` : ""}</span></div>`
        + overlayChart({ id: "v-temp", now, before: was, from: 0, to, lo, hi, grid, high: 150, ticks: [[0, "start"], [to / 2, `${Math.round(to / 2)} min`], [to, `${Math.round(to)} min`]], label: `Temperature at the watch through the swim, down to ${low(now)} degrees` })
        + lineKey(shortDay(t.date), was && shortDay(prev.date)) + made("the watch's own sensor. It starts warm from your skin and settles near the water.")));
    }
    return out.join("");
  },
  class(t) {
    const max = maxHr(), z = zonesIn(t), hr = heartIn(t), f = t.w.figures ?? {}, s = settle(t.w.hr);
    return (z ? panel("zones", "Time in heart rate zones", zoneBlock(z, max) + maxStepper(max) + made("your pulse at the wrist, split by Health."), `${Math.round(t.w.minutes)} min recorded`) : "")
      + (hr ? panel("heart", "Heart rate", figsDl([f.avg_hr != null && ["Average", f.avg_hr, "bpm"], f.max_hr != null && ["Highest", f.max_hr, "bpm"], f.calories != null && ["Calories, estimate", n0(f.calories), "kcal"]]) + throughChart(t, hr) + PULSE) : "")
      + (hr ? panel("settle", "How fast your heart settles", s ? `<div class="h-figline"><span><b class="h-big">−${s.drop}</b> bpm in a minute</span><span class="h-muted">${s.high} to ${s.then}</span></div>` + made("your highest reading and the one a minute later.")
        : `<p class="h-gauge-note">There is no reading a full minute after your highest. Leaving the watch running for two minutes at the end of a class would show it.</p>`) : "");
  },
  walk(t) {
    const hr = heartIn(t), f = t.w.figures ?? {};
    return panel("heart", "Heart rate and pace", figsDl([f.avg_hr != null && ["Average", f.avg_hr, "bpm"], f.max_hr != null && ["Highest", f.max_hr, "bpm"], f.distance_m != null && ["Distance", (f.distance_m / 1000).toFixed(2), "km"], f.pace_km != null && ["Pace", paceText(f.pace_km), "/km"]]) + (hr ? throughChart(t, hr) : "") + made("your pulse at the wrist, and GPS for the distance."));
  },
  meditation(t) {
    const hr = heartIn(t), f = t.w.figures ?? {};
    if (!hr) return "";
    const s = sitFigures(t.w, hr, sideOf(t)), temps = t.w.temps?.map((p) => p[1]) ?? [], warm = f.temp_avg ?? (temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null);
    return panel("heart", "Heart rate through the sit", figsDl([s.first != null && ["First 2 min", s.first, "bpm"], s.last != null && ["Last 2 min", s.last, "bpm"], s.lowest != null && ["Lowest", s.lowest, "bpm"], s.after != null && ["15 min after", s.after, "bpm"]]) + throughChart(t, hr) + PULSE)
      + (warm != null ? panel("temp", "Temperature at your wrist", `<div class="h-figline"><span><b class="h-big">${Math.round(warm)}°</b> average</span></div>` + made("the watch's own sensor, warmed by your skin.")) : "");
  },
  stretch(t) {
    const hr = heartIn(t), f = t.w.figures ?? {};
    return hr ? panel("heart", "Heart rate", figsDl([["Minutes", Math.round(t.minutes ?? t.w.minutes ?? 0)], f.avg_hr != null && ["Average", f.avg_hr, "bpm"], f.max_hr != null && ["Highest", f.max_hr, "bpm"]]) + throughChart(t, hr) + PULSE) : "";
  },
};
// Heart rate through one activity by the clock; it reads out like every day chart.
function throughChart(t, hr) {
  const { lo, hi } = heartScale(hr), from = Math.max(0, Math.floor(t.w.start_min)), to = Math.min(1440, Math.ceil(t.w.start_min + (t.w.minutes ?? 0)));
  const vs = hr.map((p) => p[1]);
  return dayChart({ id: "v-line", pts: hr.filter(([m]) => m >= from && m <= to), lo, hi, unit: "bpm", from, to, wide: 760, high: 210, label: `Heart rate from ${clockOf(from)} to ${clockOf(to)}, ${Math.min(...vs)} to ${Math.max(...vs)} beats a minute` });
}
const NOT_YET = {
  swim: "Record a swim on the watch and your heart rate before, during and after it shows here.",
  class: "Run the watch with a class and your heart rate and zones show here.",
  walk: "Record a walk on the watch and its distance, pace and heart rate show here.",
  meditation: "Record a sit on the watch with an activity named Meditation and your heart rate through it shows here.",
  stretch: "Record a stretch on the watch as Mobility and your heart rate through it shows here.",
};
function moveDetail(kind) {
  const a = ACTIVITIES.find((x) => x.key === kind), times = timesOf(kind, state.days, state.workouts), seen = times.filter((t) => t.w);
  const t = seen.find((x) => String(x.w.id) === moves.picked[kind]) ?? seen[0] ?? null, prev = t ? seen[seen.indexOf(t) + 1] ?? null : null;
  const body = t ? DETAIL[kind](t, prev) : "", n = stripOf(times, state.today).reduce((x, d) => x + d.times, 0);
  return `<div class="h-main h-movedetail"><div class="h-howhead"><h2 class="h-sec">${a.name}</h2>${t ? `<span class="h-muted">${esc(mac.matches ? formatDate(t.date) : shortDate(t.date))}, ${spanText(t.w)}</span>` : ""}</div>
    ${body || `<section class="sr-panel"><p class="h-gauge-note">${NOT_YET[kind]}</p></section>`}
    ${times.length ? panel("list", a.many, timesTable(kind, times, t) + (t ? `<button type="button" class="sr-btn sr-btn-secondary h-closefoot" data-whole="${esc(String(t.w.id))}" data-on="${t.date}">${t.w.route ? "Map and all figures" : "All figures"}</button>` : ""), n ? `${n} in 14 days` : "") : ""}</div>`;
}

function movesView() {
  const run = JSON.parse(store.getItem("health.class") || "null");
  const mins = run ? Math.max(1, Math.round((Date.now() - run.start) / 60000)) : 0;
  const timer = run
    ? `<section class="sr-panel"><div class="sr-panel-head"><span>iFit class</span><span>${mins} min so far</span></div>
        <p class="sr-help" style="margin:0 0 var(--s3)">Started at ${new Date(run.start).toTimeString().slice(0, 5)}. Log it when you finish.</p>
        <div class="h-actions"><button class="sr-btn sr-btn-quiet" id="class-cancel" type="button">Cancel</button><button class="sr-btn sr-btn-primary" id="class-done" type="button">Finished: log it</button></div></section>`
    : `<button class="sr-btn sr-btn-primary h-startclass" id="class-start" type="button">Start an iFit class</button>`;
  const rows = state.days.flatMap((d) => [
    ...d.activities.map((a) => ({ d, name: a.kind === "class" && a.what ? `Class · ${a.what}` : KIND_NAMES[a.kind] ?? "Exercise", sub: a.place || (a.source === "words" ? "From your words" : /^Garmin\b/.test(a.what ?? "") ? a.what : ""), mins: a.minutes })),
    ...(d.meditation ? [{ d, name: "Meditation", sub: d.meditation.teacher || "", mins: d.meditation.minutes }] : []),
  ]).slice(0, 60);
  const list = rows.length
    ? `<details class="sr-panel h-fold"><summary class="sr-panel-head"><span>Everything logged</span><span class="h-muted">from your Journal</span></summary><ul class="sr-list h-did">${rows.map((r) => `<li class="sr-row"><div class="sr-row-main">${esc(r.name)}<div class="sr-row-sub">${esc(shortDate(r.d.date))}${r.sub ? " · " + esc(r.sub) : ""}</div></div><span class="sr-row-end">${r.mins ?? "—"}${r.mins ? " min" : ""}</span></li>`).join("")}</ul></details>` : "";
  const kind = movesKind() ?? (mac.matches ? "swim" : null);
  if (kind && !mac.matches) return `<header class="sr-appbar h-backbar"><a class="h-icbtn" href="#moves" aria-label="Back to Moves">${PREV}</a><h1>Moves</h1></header><div class="h-body">${moveDetail(kind)}</div>`;
  return `<header class="sr-appbar"><h1>Moves</h1></header><div class="h-body h-split h-moves"><div class="h-side">${timer}${ACTIVITIES.map((a) => moveCard(a, kind)).join("")}${list}</div>${kind ? moveDetail(kind) : ""}</div>`;
}
let maxTimer;
function wireMoves() {
  $app.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
    const kind = movesKind() ?? "swim";
    moves.picked[kind] = b.dataset.pick; render();
    $app.querySelector(`[data-pick="${b.dataset.pick}"]`)?.focus({ preventScroll: true });
    if (!mac.matches) window.scrollTo(0, 0);
  }));
  $app.querySelector("[data-whole]")?.addEventListener("click", (e) => openWorkout(e.currentTarget.dataset.on, e.currentTarget.dataset.whole));
  // The zones move at once; the number is saved when he stops tapping.
  $app.querySelectorAll("[data-max]").forEach((b) => b.addEventListener("click", () => {
    const max = Math.min(MAX_HR.most, Math.max(MAX_HR.least, maxHr() + Number(b.dataset.max)));
    state.profile = { ...state.profile, max_hr: max };
    render();
    $app.querySelector(`[data-max="${b.dataset.max}"]`)?.focus({ preventScroll: true });
    clearTimeout(maxTimer);
    maxTimer = setTimeout(async () => {
      try { await send("PUT", "/settings", { profile: state.profile }); } catch (x) { toast(x.message); }
    }, 900);
  }));
}

// --- Food: the day's food against the target, scanning, searching, recipes ---
const food = { date: null, log: [], recent: [], recipes: [], loading: false, error: null };
const svgIcon = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  scan: svgIcon('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 8v8M11 8v8M14 8v8M17 8v8"/>'),
  photo: svgIcon('<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>'),
  book: svgIcon('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>'),
  quick: svgIcon('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'),
};
const kcalText = (n) => (n == null ? "—" : Math.round(n).toLocaleString("en-GB"));
const g = (n) => (n == null ? "—" : `${Math.round(n * 10) / 10} g`);

async function loadFood(date = food.date || state.today) {
  food.date = date; food.loading = true;
  try { Object.assign(food, await send("GET", `/food?date=${date}`), { loading: false, error: null }); loadFoodDays(); }
  catch (x) { food.loading = false; food.error = x.message; }
  if (["food", "recipes", "cook"].includes(currentTab())) render();
}
const PLAN_DAYS = 14;
function plusDays(iso, n) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function foodTarget() { return calorieTarget(state.profile, state.today); }
function meter(value, limit) {
  const st = status(value, limit);
  const pct = limit?.value ? Math.min(100, Math.round(((value || 0) / limit.value) * 100)) : 0;
  return `<div class="sr-meter" ${st === "over" ? 'data-state="over"' : ""} role="meter" aria-valuemin="0" aria-valuemax="${limit?.value ?? 0}" aria-valuenow="${Math.round(value || 0)}"><span style="width:${pct}%"></span></div>`;
}
function figuresGrid(sum, limits, keys) {
  return `<dl class="h-figs">${keys.map((k) => {
    const n = NUTRIENTS.find((x) => x.key === k), l = limits[k], v = sum[k];
    const st = status(v, l);
    return `<div ${st === "over" ? 'data-state="over"' : ""}><dt>${n.label}</dt><dd>${v == null ? "—" : (k === "kcal" ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString("en-GB")}<small> ${l?.kind === "aim" ? "aim" : "of"} ${l?.value?.toLocaleString("en-GB") ?? "—"} ${n.unit}</small></dd></div>`;
  }).join("")}</dl>`;
}

// One number, what he's had, and one place to add more (Stew, 30 Dec 2026: "strip it right down to like a simple screen").
// Fat, saturates and the rest open from the number; each line opens its own figures.
function foodView() {
  if (food.date == null) { food.date = state.today; loadFood(); }
  const t = foodTarget(), { eaten, planned } = splitPlan(food.log);
  const isToday = food.date === state.today, ahead = food.date > state.today;
  // A day ahead shows its plan; today and past days show what was eaten, and what is still planned under it.
  const sum = addUp(ahead ? planned : eaten), had = sum.kcal ?? 0, left = leaves(had, 0, t?.target);
  const all = leaves(addUp(food.log).kcal, 0, t?.target);
  const dayLabel = isToday ? "Today" : food.date === plusDays(state.today, 1) ? "Tomorrow" : esc(formatDate(food.date));
  const dayNav = `<div class="h-daynav"><button class="sr-btn sr-btn-quiet" id="f-prev" aria-label="Day before">‹</button><span>${dayLabel}</span><button class="sr-btn sr-btn-quiet" id="f-next" aria-label="Next day" ${food.date >= plusDays(state.today, PLAN_DAYS) ? "disabled" : ""}>›</button></div>`;
  const waiting = food.loading && !food.log.length;
  const top = food.error ? `<p class="sr-notice" data-tone="fail"><b>Couldn't load food.</b> ${esc(food.error)}</p>`
    : waiting ? `<div class="sr-skel" style="height:130px"></div>`
    : `<button type="button" class="h-kcal" id="f-figs" ${left?.over ? 'data-state="over"' : ""}><b>${kcalText(left ? left.kcal : had)}</b><span>calories ${left ? (left.over ? "over" : "left") : ahead ? "planned" : "eaten"}</span>
        ${t ? `${meter(had, { value: t.target, kind: "limit" })}<small>${kcalText(had)} ${ahead ? "planned" : "eaten"} of ${kcalText(t.target)}</small>` : ""}</button>
      ${t ? "" : `<a class="sr-btn sr-btn-secondary" href="#settings">Set a daily target</a>`}
      ${!ahead && planned.length && all ? `<p class="h-left" ${all.over ? 'data-state="over"' : ""}>With what's planned: ${kcalText(all.kcal)} ${all.over ? "over" : "left"}.</p>` : ""}`;
  const row = (i) => `<li ${i.planned ? 'data-planned=""' : ""}><button type="button" data-item="${esc(i.id)}"><span class="h-had-what">${esc(plainName(i.name))}<small>${i.planned && !ahead ? "Planned for " : ""}${esc(i.planned && !ahead ? mealLabel(i.meal) : MEALS.find((m) => m.id === i.meal)?.label ?? "Snacks")}</small></span><b>${kcalText(i.nutrients.kcal)}</b></button></li>`;
  const items = MEALS.flatMap((m) => food.log.filter((i) => (MEALS.some((x) => x.id === i.meal) ? i.meal : "snack") === m.id));
  const list = items.length ? `<ul class="h-had">${items.map(row).join("")}</ul>` : waiting || food.error ? "" : `<p class="h-muted h-none">${ahead ? "Nothing planned yet." : "Nothing added yet."}</p>`;
  const words = food.words ?? "";
  return `<header class="sr-appbar"><h1>Food</h1>${dayNav}</header><div class="h-body h-food">${top}${list}
    <div class="h-foodlinks"><button type="button" class="sr-btn sr-btn-quiet" id="f-more">Search, scan or have again</button><a class="sr-btn sr-btn-quiet" href="#recipes">Recipes</a></div>
    <form class="h-ask" id="f-ask"><label class="sr-visually-hidden" for="f-words">${ahead ? "What are you planning to have?" : "What did you have?"}</label><textarea id="f-words" rows="1" maxlength="600" enterkeyhint="done" placeholder="${ahead ? "What will you have?" : "What did you have?"}">${esc(words)}</textarea>
      <button type="button" id="f-photo" aria-label="Take a photo of it" ${words.trim() ? "hidden" : ""}>${ICONS.photo}</button><button type="submit" id="f-go" aria-label="Work out the calories" ${words.trim() ? "" : "hidden"}>${ASK_GO}</button></form>
    <input type="file" id="f-photo-in" accept="image/*" capture="environment" hidden></div>`;
}
const ASK_GO = svgIcon('<path d="M5 12h14M13 6l6 6-6 6"/>');

/** Everything behind the big number: each figure against its limit for the day. */
function openFigures() {
  const t = foodTarget(), limits = dayLimits(t?.target, state.profile?.weight_kg), ahead = food.date > state.today;
  const sum = addUp(ahead ? food.log : splitPlan(food.log).eaten);
  showSheet(`${sheetHead(food.date === state.today ? "Today's figures" : esc(formatDate(food.date)))}${figuresGrid(sum, limits, ["kcal", "fat", "satfat", "sugar", "salt", "fibre", "protein", "carbs"].filter((k) => limits[k]))}
    ${t ? "" : `<p class="sr-help">Set a daily target in Settings to see what each figure is measured against.</p>`}
    <div class="h-actions"><a class="sr-btn sr-btn-quiet" href="#settings" id="fg-set">Change the target</a><button type="button" class="sr-btn sr-btn-secondary" id="sheet-close">Close</button></div>`);
  sheet.querySelector("#fg-set").addEventListener("click", () => closeSheet());
}

/** One line of the day: its figures, and taking it off again. */
function openItem(i) {
  const ahead = food.date > state.today, q = (id) => sheet.querySelector(id);
  const guess = /\(estimate\)\s*$/i.test(i.name);
  showSheet(`${sheetHead(esc(plainName(i.name)))}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">${esc(MEALS.find((m) => m.id === i.meal)?.label ?? "Snacks")} · ${esc(amountText(i))}${guess ? " · an estimate" : ""}</p>
    <div class="h-bigtwo"><div><div class="h-target">${kcalText(i.nutrients.kcal)}<small> kcal</small></div></div><div><div class="h-target">${g(i.nutrients.fat)}<small> fat</small></div></div></div>
    <dl class="h-figs">${["satfat", "sugar", "salt", "fibre", "protein"].map((k) => `<div><dt>${NUTRIENTS.find((x) => x.key === k).label}</dt><dd>${g(i.nutrients[k])}</dd></div>`).join("")}</dl>
    <p class="sr-error" id="i-error" role="alert" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="i-remove">Remove it</button>${i.planned && !ahead ? `<button type="button" class="sr-btn sr-btn-primary" id="i-ate">Ate it</button>` : `<button type="button" class="sr-btn sr-btn-secondary" id="sheet-close">Close</button>`}</div>`);
  const act = (id, run) => q(id)?.addEventListener("click", async (e) => {
    const b = e.currentTarget; b.setAttribute("aria-busy", "true");
    try { const said = await run(); closeSheet(); render(); toast(said); loadFoodDays(); }
    catch (x) { b.removeAttribute("aria-busy"); q("#i-error").textContent = x.message; q("#i-error").hidden = false; }
  });
  act("#i-remove", async () => { await send("DELETE", `/food/log/${i.id}`); food.log = food.log.filter((x) => x.id !== i.id); return `Removed ${plainName(i.name)}.`; });
  act("#i-ate", async () => { const { item } = await send("PATCH", `/food/log/${i.id}`, { planned: false }); food.log = food.log.map((x) => (x.id === item.id ? item : x)); return `Ate ${plainName(item.name)}.`; });
}

// The sheet, in food modes. Reuses #sheet; the camera is stopped whenever it closes.
let camera = null, scanTimer = null, scanRun = 0;
function stopCamera() { scanRun++; clearTimeout(scanTimer); scanTimer = null; camera?.getTracks().forEach((t) => t.stop()); camera = null; }
function showSheet(html) { sheet.classList.remove("h-big"); sheet.innerHTML = html; sheet.hidden = scrim.hidden = false; sheet.querySelectorAll("#sheet-close, .h-sheetx").forEach((b) => b.addEventListener("click", closeSheet)); }
// Every sheet's title has a round × beside it (Stew, 18 Dec 2026: "the close option is not very clear"); in an
// opened card the title bar stays at the top while the sheet scrolls.
const CLOSE_X = ic('<path d="M6 6l12 12M18 6 6 18"/>');
const sheetHead = (title) => `<div class="h-sheethead"><h2 class="sr-display" id="sheet-title">${title}</h2><button type="button" class="h-sheetx" aria-label="Close">${CLOSE_X}</button></div>`;

// Scanning: a sharp, focused picture (the browser's default is a small one, too soft for
// a barcode), one read at a time, and a code is trusted only when the same number comes
// back twice and its check digit is right. A single misread used to look up the wrong thing.
async function openScan(why) {
  why = typeof why === "string" ? why : "";
  showSheet(`${sheetHead("Scan a barcode")}<div class="h-scan"><video id="s-video" playsinline muted></video><i class="h-scanframe" aria-hidden="true"></i>
      <button type="button" class="sr-btn sr-btn-secondary h-torch" id="s-torch" hidden aria-pressed="false">Torch</button></div>
    <p class="sr-help" id="s-status" aria-live="polite">${why ? esc(why) : "Starting the camera…"}</p>
    <form id="s-manual"><div class="sr-field"><label for="s-code">Or type the number under the barcode</label><input class="sr-input" id="s-code" inputmode="numeric" autocomplete="off" placeholder="e.g. 5000159407236"></div>
    <p class="sr-error" id="s-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button><button class="sr-btn sr-btn-primary" type="submit">Look it up</button></div></form>`);
  sheet.querySelector("#s-manual").addEventListener("submit", (e) => { e.preventDefault(); stopCamera(); lookUp(sheet.querySelector("#s-code").value.replace(/\s+/g, ""), true); });
  const status = sheet.querySelector("#s-status"), video = sheet.querySelector("#s-video");
  const noCamera = (words) => { status.textContent = words; video.hidden = true; sheet.querySelector(".h-scanframe").hidden = true; sheet.querySelector("#s-code").focus(); };
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) return noCamera("This browser can't read barcodes with the camera. Type the number instead.");
  const run = ++scanRun;
  try {
    const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (run !== scanRun) { camera.getTracks().forEach((t) => t.stop()); return; } // closed while the camera started
    const track = camera.getVideoTracks()[0], caps = track.getCapabilities?.() ?? {};
    // Keep focusing as the pack moves; some phones start fixed at a distance.
    if (caps.focusMode?.includes?.("continuous")) track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
    if (caps.torch) {
      const torch = sheet.querySelector("#s-torch"); torch.hidden = false;
      torch.addEventListener("click", () => { const on = torch.getAttribute("aria-pressed") !== "true"; track.applyConstraints({ advanced: [{ torch: on }] }).then(() => torch.setAttribute("aria-pressed", on)).catch(() => {}); });
    }
    video.srcObject = camera; await video.play();
    status.textContent = why || "Hold the barcode flat in the frame, about a hand's width away.";
    let last = null, seen = 0;
    const started = Date.now();
    const tick = async () => {
      if (run !== scanRun) return;
      try {
        const hits = await detector.detect(video);
        const code = hits.map((h) => h.rawValue).find((v) => checkDigitOk(v));
        if (code) {
          seen = code === last ? seen + 1 : 1; last = code;
          if (seen >= 2) { stopCamera(); navigator.vibrate?.(40); return lookUp(code); }
        }
      } catch { /* a frame that isn't ready yet */ }
      if (Date.now() - started > 8000 && !why) status.textContent = "Not reading it? Try more light (Torch), move a little further away, or type the number below.";
      scanTimer = setTimeout(tick, 120);
    };
    tick();
  } catch { noCamera("The camera is off for this page. Allow it in Chrome's site settings, or type the number."); }
}
async function lookUp(code, typed = false) {
  const err = sheet.querySelector("#s-error");
  const fail = (words) => { if (err) { err.textContent = words; err.hidden = false; } };
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return fail("A barcode is 8, 12 or 13 digits.");
  if (typed && !checkDigitOk(code)) return fail("That number doesn't check out: one digit may be wrong. Look again at the numbers under the bars.");
  const status = sheet.querySelector("#s-status"); if (status) status.textContent = `Found ${code}. Looking it up…`;
  try {
    const { food: f, found } = await send("GET", `/food/barcode/${code}`);
    if (f) return openAmount({ food: f });
    if (found === "unreachable") {
      showSheet(`${sheetHead("Couldn't look that up")}<p>Open Food Facts didn't answer just now, so Health can't tell what ${esc(code)} is.</p>
        <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button><button type="button" class="sr-btn sr-btn-secondary" id="s-label">Type it in</button><button type="button" class="sr-btn sr-btn-primary" id="s-again">Try again</button></div>`);
      sheet.querySelector("#s-again").addEventListener("click", () => { showSheet(`${sheetHead("Looking it up…")}<p class="sr-help" id="s-status">Asking Open Food Facts again…</p><p class="sr-error" id="s-error" hidden></p><div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button></div>`); lookUp(code); });
      sheet.querySelector("#s-label").addEventListener("click", () => openLabel({ barcode: code, why: "Type it in from the label once and Health keeps it." }));
      return;
    }
    openLabel({ barcode: code, why: `Open Food Facts doesn't know ${code}. Type it in from the label once and Health keeps it.` });
  } catch (x) { fail(x.message); }
}

// --- Add food: one sheet. Search first, then the four ways in, then Recent / Often with a one-tap +. ---
let addMeal = null; // the meal the sheet is adding to; the amount, photo and quick sheets use it too
function defaultMeal() {
  if (food.date === state.today) return mealFor(Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Jersey" }).format(new Date())));
  return food.date > state.today ? "breakfast" : "dinner";
}
const mealLabel = (id) => (MEALS.find((m) => m.id === id)?.label ?? "Snacks").toLowerCase();

/** A food's or recipe's usual amount (the last one logged), its words and calories. Null if never logged. */
function usualFor(kind, x) {
  // Something eaten before that isn't a saved food (a photo's guess, quick kcal): the same again.
  if (x.again) { const r = x.from; return { body: { again: x.again }, words: amountText(r), kcal: r.nutrients?.kcal }; }
  const u = food.usual?.[`${kind}:${x.id}`];
  if (!u) return null;
  if (kind === "recipe") return u.servings > 0 ? { body: { recipe_id: x.id, servings: u.servings }, words: amountText({ servings: u.servings }), kcal: forServings(x.per_serving, u.servings).kcal } : null;
  if (u.portion) { const gm = gramsFor(x, u.portion.name, u.portion.count); return gm ? { body: { food_id: x.id, portion: u.portion }, words: portionText(u.portion.name, u.portion.count), kcal: forGrams(x.per100, gm).kcal } : null; }
  return u.grams > 0 ? { body: { food_id: x.id, grams: u.grams }, words: `${Math.round(u.grams)} g`, kcal: forGrams(x.per100, u.grams).kcal } : null;
}

function openAdd(meal = defaultMeal(), list = "recent") {
  addMeal = meal;
  const ahead = food.date > state.today;
  const foodsById = new Map([...(food.often_foods ?? []), ...food.recent].map((f) => [f.id, f]));
  const recipesById = new Map(food.recipes.map((r) => [r.id, r]));
  const entries = list === "often"
    ? (food.often ?? []).map((k) => { const [kind, id] = k.split(":"); const x = kind === "food" ? foodsById.get(id) : recipesById.get(id); return x ? { kind, x } : null; }).filter(Boolean)
    : list === "meals" ? [] : recentEntries(foodsById, recipesById);
  const meals = list === "meals" ? pastMeals(food.past, food.date) : [];
  const rowOf = ({ kind, x }, i) => {
    const u = usualFor(kind, x);
    const sub = u ? `${esc(u.words)} · ${kcalText(u.kcal)} kcal` : kind === "food" ? `${kcalText(x.per100?.kcal)} kcal per 100 g` : `${kcalText(x.per_serving?.kcal)} kcal a serving`;
    return `<li class="sr-row"><button class="h-rowbtn" data-open="${i}"><div class="sr-row-main">${esc(x.name)}<div class="sr-row-sub">${sub}</div></div></button>
      <button class="h-plus" data-quickadd="${i}" aria-label="${u ? `Add ${esc(u.words)} of ${esc(x.name)}` : `Add ${esc(x.name)}`}">+</button></li>`;
  };
  const empty = list === "often" ? "Foods you log twice or more in two months show here." : list === "meals" ? "Meals from the last six weeks show here, ready to have again." : "Foods you've logged show here, ready to add again.";
  const mealRow = (m, i) => `<li class="sr-row"><button class="h-rowbtn" data-meal="${i}"><div class="sr-row-main">${esc(MEALS.find((x) => x.id === m.meal)?.label ?? "Snacks")} · ${esc(dayName(m.date))} ${esc(shortDate(m.date))}<div class="sr-row-sub">${esc(listWords(m.items.map((it) => plainName(it.name))))}</div></div><span class="sr-row-end">${kcalText(m.total.kcal)}</span></button></li>`;
  showSheet(`${sheetHead(`${ahead ? "Plan" : "Add to"} ${mealLabel(meal)}`)}
    <form id="q-form" role="search"><label class="h-search h-search-in"><span class="sr-visually-hidden">Search for a food</span><input id="q" type="search" autocomplete="off" placeholder="Search for a food"></label></form>
    <div id="q-out"></div><p class="sr-error" id="q-error" hidden></p>
    <div class="h-ways" id="ways">
      <button type="button" id="w-scan">${ICONS.scan}Scan</button><button type="button" id="w-photo">${ICONS.photo}Photo</button>
      <a href="#recipes" id="w-recipes">${ICONS.book}Recipes</a><button type="button" id="w-quick">${ICONS.quick}Quick kcal</button></div>
    <div id="lists"><div class="sr-seg" role="group" aria-label="Which foods"><button type="button" data-list="recent" aria-pressed="${list === "recent"}">Recent</button><button type="button" data-list="often" aria-pressed="${list === "often"}">Often</button><button type="button" data-list="meals" aria-pressed="${list === "meals"}">Meals</button></div>
    ${entries.length ? `<ul class="sr-list h-addlist">${entries.map(rowOf).join("")}</ul>` : meals.length ? `<ul class="sr-list h-addlist">${meals.map(mealRow).join("")}</ul>` : `<p class="sr-help">${empty}</p>`}</div>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Done</button><button type="button" class="sr-btn sr-btn-quiet" id="q-label">Type one from a label</button></div>`);
  const q = (id) => sheet.querySelector(id), input = q("#q");
  sheet.querySelectorAll("[data-list]").forEach((b) => b.addEventListener("click", () => openAdd(meal, b.dataset.list)));
  q("#w-scan").addEventListener("click", openScan);
  q("#w-photo").addEventListener("click", () => document.getElementById("f-photo-in")?.click());
  q("#w-recipes").addEventListener("click", () => closeSheet());
  q("#w-quick").addEventListener("click", () => openQuick(meal));
  q("#q-label").addEventListener("click", () => openLabel({ name: input.value.trim() }));
  sheet.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
    const { kind, x } = entries[Number(b.dataset.open)];
    openAmount(kind === "food" ? { food: x, meal } : { recipe: x, meal });
  }));
  sheet.querySelectorAll("[data-meal]").forEach((b) => b.addEventListener("click", () => openMealAgain(meals[Number(b.dataset.meal)], meal)));
  sheet.querySelectorAll("[data-quickadd]").forEach((b) => b.addEventListener("click", async () => {
    const { kind, x } = entries[Number(b.dataset.quickadd)], u = usualFor(kind, x);
    if (!u) { openAmount(kind === "food" ? { food: x, meal } : { recipe: x, meal }); return; }
    b.setAttribute("aria-busy", "true");
    try {
      const { item } = await send("POST", "/food/log", { date: food.date, meal, planned: ahead, ...u.body });
      food.log.push(item); render(); b.textContent = "✓"; b.disabled = true; b.removeAttribute("aria-busy");
      toast(`${ahead ? "Planned" : "Added"} ${x.name} to ${mealLabel(meal)}.`); loadFoodDays();
    } catch (x2) { b.removeAttribute("aria-busy"); toast(x2.message); }
  }));
  q("#q-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = q("#q-out"), err = q("#q-error"), term = input.value.trim(); err.hidden = true;
    if (term.length < 2) { out.innerHTML = ""; q("#ways").hidden = q("#lists").hidden = false; return; }
    q("#ways").hidden = q("#lists").hidden = true;
    out.innerHTML = `<div class="sr-panel sr-skel" style="height:120px"></div>`;
    try {
      const { saved, found, past = [] } = await send("GET", `/food/search?q=${encodeURIComponent(term)}`);
      // Eaten before but never saved as a food (a plate photo's guesses, quick kcal): the latest of each, from the
      // search and from the last six weeks already loaded.
      const before = pastItems([...past, ...(food.past ?? [])].filter((r, i, all) => all.findIndex((y) => y.id === r.id) === i), term).slice(0, 8);
      const pastRow = (p, i) => `<li class="sr-row"><button class="h-rowbtn" data-past="${i}"><div class="sr-row-main">${esc(p.name)}<div class="sr-row-sub">${p.estimate ? "From a photo" : "Typed in"}, ${esc(shortDate(p.date))} · ${esc(amountText(p))} · ${kcalText(p.nutrients.kcal)} kcal</div></div></button>
          <button class="h-plus" data-pastadd="${i}" aria-label="Add ${esc(amountText(p))} of ${esc(p.name)} again">+</button></li>`;
      const row = (f, i, src) => `<li class="sr-row"><button class="h-rowbtn" data-pick="${src}:${i}"><div class="sr-row-main">${esc(f.name)}<div class="sr-row-sub">${esc(f.brand || (src === "saved" ? "Saved" : "Open Food Facts"))} · ${kcalText(f.per100.kcal)} kcal, fat ${g(f.per100.fat)} per 100 g</div></div></button></li>`;
      out.innerHTML = saved.length || found.length || before.length
        ? `${before.length ? `<div class="h-meal-h"><span>Eaten before</span></div><ul class="sr-list">${before.map(pastRow).join("")}</ul>` : ""}
           ${saved.length || found.length ? `${before.length ? `<div class="h-meal-h"><span>Foods</span></div>` : ""}<ul class="sr-list">${saved.map((f, i) => row(f, i, "saved")).join("")}${found.map((f, i) => row(f, i, "found")).join("")}</ul>` : ""}`
        : `<p class="sr-help">Nothing found. Type it in from the label instead.</p>`;
      out.querySelectorAll("[data-past]").forEach((b) => b.addEventListener("click", () => { const a = againAs(before[Number(b.dataset.past)]); a.x.from = before[Number(b.dataset.past)]; openAmount(a.kind === "food" ? { food: a.x, meal } : { recipe: a.x, meal }); }));
      out.querySelectorAll("[data-pastadd]").forEach((b) => b.addEventListener("click", () => addAgain(b, before[Number(b.dataset.pastadd)], meal)));
      out.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", async () => {
        const [src, i] = b.dataset.pick.split(":");
        let f = (src === "saved" ? saved : found)[Number(i)];
        if (!f.id) { b.setAttribute("aria-busy", "true"); try { f = (await send("POST", "/food/foods", f)).food; } catch (x) { err.textContent = x.message; err.hidden = false; return; } }
        openAmount({ food: f, meal });
      }));
    } catch (x) { out.innerHTML = ""; err.textContent = x.message; err.hidden = false; }
  });
  input.addEventListener("input", () => { if (!input.value.trim()) { q("#q-out").innerHTML = ""; q("#ways").hidden = q("#lists").hidden = false; } });
}

/** "A, B and C", or "A, B, C and 2 more". */
function listWords(names, max = 3) {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n[0] ?? "";
  if (n.length <= max) return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
  return `${n.slice(0, max).join(", ")} and ${n.length - max} more`;
}

/**
 * Recent, newest first, from what was logged: saved foods and recipes, and things eaten before that were never
 * saved as foods (a plate photo's guesses, quick kcal). Saved foods not in the last six weeks follow.
 */
function recentEntries(foodsById, recipesById, max = 15) {
  const out = [], seen = new Set();
  const others = new Map(pastItems(food.past).map((p) => [p.id, p]));
  for (const r of [...(food.past ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))) {
    let e = null, key;
    if (r.food_id) { key = "f:" + r.food_id; const x = foodsById.get(r.food_id); if (x) e = { kind: "food", x }; }
    else if (r.recipe_id) { key = "r:" + r.recipe_id; const x = recipesById.get(r.recipe_id); if (x) e = { kind: "recipe", x }; }
    else { key = "p:" + plainName(r.name).toLowerCase(); const p = others.get(r.id); if (p) { const a = againAs(p); a.x.from = p; e = a; } }
    if (!e || seen.has(key)) continue;
    seen.add(key); out.push(e);
    if (out.length >= max) return out;
  }
  for (const x of food.recent) if (!seen.has("f:" + x.id) && out.length < max) { seen.add("f:" + x.id); out.push({ kind: "food", x }); }
  return out;
}

/** The + on something eaten before: the same amount again, to this meal. */
async function addAgain(b, p, meal) {
  const ahead = food.date > state.today;
  b.setAttribute("aria-busy", "true");
  try {
    const { item } = await send("POST", "/food/log", { date: food.date, meal, planned: ahead, again: p.id });
    food.log.push(item); render(); b.textContent = "✓"; b.disabled = true; b.removeAttribute("aria-busy");
    toast(`${ahead ? "Planned" : "Added"} ${p.name} to ${mealLabel(meal)}.`); loadFoodDays();
  } catch (x) { b.removeAttribute("aria-busy"); toast(x.message); }
}

// A whole meal again: every item of a past meal, as it was, to this one. Untick what isn't there this time.
function openMealAgain(m, meal) {
  const t = foodTarget(), ahead = food.date > state.today, isToday = food.date === state.today;
  const already = addUp(food.log);
  const label = MEALS.find((x) => x.id === m.meal)?.label ?? "Snacks";
  showSheet(`${sheetHead(`${esc(label)} again`)}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">As you had it on ${esc(formatDate(m.date))}. Untick what isn't there this time; change an amount afterwards by removing it and adding it again.</p>
    <form id="ma"><ul class="sr-list">${m.items.map((it, i) => `<li class="sr-row"><label class="sr-check"><input type="checkbox" id="ma-${i}" checked aria-label="Include ${esc(plainName(it.name))}"></label><div class="sr-row-main">${esc(plainName(it.name))}<div class="sr-row-sub">${esc(amountText(it))}</div></div><span class="sr-row-end">${kcalText(it.nutrients?.kcal)}</span></li>`).join("")}</ul>
    <div class="sr-panel h-before" id="ma-out" style="margin-top:var(--s3)"></div>
    <div class="sr-field"><label for="ma-meal">Meal</label><select class="sr-select" id="ma-meal">${MEALS.map((x) => `<option value="${x.id}" ${x.id === meal ? "selected" : ""}>${x.label}</option>`).join("")}</select></div>
    <p class="sr-error" id="ma-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="ma-back">Back</button><button class="sr-btn sr-btn-primary" type="submit">${ahead ? "Plan them" : "Add them"}</button></div></form>`);
  const q = (id) => sheet.querySelector(id);
  const chosen = () => m.items.filter((_, i) => q(`#ma-${i}`).checked);
  const draw = () => {
    const n = addUp(chosen()), left = leaves(already.kcal, n.kcal, t?.target);
    const day = isToday ? "today" : ahead ? "that day's plan" : "the day";
    q("#ma-out").innerHTML = `<div class="h-bigtwo"><div><div class="h-target">${kcalText(n.kcal ?? 0)}<small> kcal</small></div></div><div><div class="h-target">${g(n.fat ?? 0)}<small> fat</small></div></div></div>
      ${left ? `<p class="h-left" ${left.over ? 'data-state="over"' : ""}>${cap(day)} would be ${left.over ? `${kcalText(left.kcal)} kcal over` : `${kcalText(left.kcal)} kcal under target`}</p>` : ""}`;
  };
  draw();
  q("#ma").addEventListener("input", draw);
  q("#ma-back").addEventListener("click", () => openAdd(meal, "meals"));
  q("#ma").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = q("#ma-error"), btn = e.submitter, list = chosen();
    if (!list.length) { err.textContent = "Tick at least one thing."; err.hidden = false; return; }
    btn?.setAttribute("aria-busy", "true"); err.hidden = true;
    let done = 0;
    const to = q("#ma-meal").value;
    try {
      for (const it of list) {
        const { item } = await send("POST", "/food/log", { date: food.date, meal: to, planned: ahead, again: it.id });
        food.log.push(item); done++;
      }
      closeSheet(); toast(`${ahead ? "Planned" : "Added"} ${done} ${done === 1 ? "thing" : "things"} to ${mealLabel(to)}.`);
      if (currentTab() !== "food") location.hash = "#food"; else render();
      loadFood();
    } catch (x) {
      err.textContent = done ? `Added ${done}, then: ${x.message}` : x.message; err.hidden = false; btn?.removeAttribute("aria-busy");
      m.items.forEach((it, i) => { if (list.indexOf(it) > -1 && list.indexOf(it) < done) q(`#ma-${i}`).checked = false; }); draw();
    }
  });
}

// Quick kcal: when there's nothing to weigh or scan, just the calories (and fat if known).
function openQuick(meal) {
  const ahead = food.date > state.today;
  showSheet(`${sheetHead("Quick kcal")}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">For when there's nothing to weigh or scan. Logged to ${mealLabel(meal)} as one serving.</p>
    <form id="qk"><div class="sr-field"><label for="qk-name">What it was</label><input class="sr-input" id="qk-name" autocomplete="off" placeholder="Cake at work"></div>
    <div class="h-two"><div class="sr-field"><label for="qk-kcal">Calories</label><input class="sr-input" id="qk-kcal" inputmode="numeric" required></div><div class="sr-field"><label for="qk-fat">Fat, g (if known)</label><input class="sr-input" id="qk-fat" inputmode="decimal"></div></div>
    <p class="sr-error" id="qk-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="qk-back">Back</button><button class="sr-btn sr-btn-primary" type="submit">${ahead ? "Plan it" : "Log it"}</button></div></form>`);
  const q = (id) => sheet.querySelector(id);
  q("#qk-back").addEventListener("click", () => openAdd(meal));
  q("#qk").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = q("#qk-error"), kcal = Number(q("#qk-kcal").value.replace(",", ".")), fatV = q("#qk-fat").value.trim();
    if (!(kcal > 0)) { err.textContent = "Calories as a number, like 250."; err.hidden = false; return; }
    e.submitter?.setAttribute("aria-busy", "true");
    try {
      const { item } = await send("POST", "/food/log", { date: food.date, meal, planned: ahead, quick: { name: q("#qk-name").value.trim(), kcal, fat: fatV === "" ? null : Number(fatV.replace(",", ".")) } });
      food.log.push(item); closeSheet(); toast(`${ahead ? "Planned" : "Logged"} ${item.name}.`); render(); loadFoodDays();
    } catch (x) { err.textContent = x.message; err.hidden = false; e.submitter?.removeAttribute("aria-busy"); }
  });
  q("#qk-kcal").focus();
}

function openLabel(pre = {}) {
  const field = (id, label, mode = "decimal") => `<div class="sr-field"><label for="${id}">${label}</label><input class="sr-input" id="${id}" inputmode="${mode}"></div>`;
  showSheet(`${sheetHead("From the label")}${pre.why ? `<p class="sr-notice">${esc(pre.why)}</p>` : ""}<form id="lb">
    <div class="sr-field"><label for="lb-name">Name</label><input class="sr-input" id="lb-name" value="${esc(pre.name || "")}" required></div>
    <p class="sr-help" style="margin:0 0 var(--s3)">Per 100 g, as the label's first column says.</p>
    <div class="h-two">${field("lb-kcal", "Calories, kcal")}${field("lb-fat", "Fat, g")}</div>
    <div class="h-two">${field("lb-satfat", "Saturates, g")}${field("lb-carbs", "Carbohydrate, g")}</div>
    <div class="h-two">${field("lb-sugar", "Sugars, g")}${field("lb-fibre", "Fibre, g")}</div>
    <div class="h-two">${field("lb-protein", "Protein, g")}${field("lb-salt", "Salt, g")}</div>
    ${field("lb-serving", "A serving, g (if the pack says)")}
    <p class="sr-error" id="lb-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button><button class="sr-btn sr-btn-primary" type="submit">Save food</button></div></form>`);
  sheet.querySelector("#lb").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = (id) => sheet.querySelector("#lb-" + id).value.trim().replace(",", ".");
    const err = sheet.querySelector("#lb-error");
    const per100 = {}; for (const k of ["kcal", "fat", "satfat", "carbs", "sugar", "fibre", "protein", "salt"]) if (v(k) !== "") per100[k] = Number(v(k));
    if (!Number.isFinite(per100.kcal)) { err.textContent = "Calories per 100 g are needed."; err.hidden = false; return; }
    try { const { food: f } = await send("POST", "/food/foods", { name: v("name"), barcode: pre.barcode || null, per100, serving_g: v("serving") || null }); openAmount({ food: f }); }
    catch (x) { err.textContent = x.message; err.hidden = false; }
  });
}

// See it before eating it: the figures for this amount, and what the day would come to.
// A food's amount is grams, or so many of one of its portions ("2 biscuits"). On today it can be
// logged or planned; on a day ahead, only planned; on a day gone by, only logged.
function openAmount({ food: f, recipe: r, unit: startUnit, meal: givenMeal }) {
  const t = foodTarget(), limits = dayLimits(t?.target, state.profile?.weight_kg);
  const ahead = food.date > state.today, isToday = food.date === state.today;
  const already = addUp(food.log); // eaten and planned: what the day comes to with this added
  const meal = givenMeal || addMeal || defaultMeal();
  const portions = f ? portionsOf(f) : [];
  // How much: quick choices first (whole pack, a portion, 100 g), then the exact amount.
  const choices = f ? amountChoices(f) : [];
  const start = f && !startUnit ? defaultChoice(f) : null;
  const unit0 = startUnit ?? start?.unit ?? "g";
  const n0 = start ? start.n : unit0 === "g" ? 100 : 1;
  const unitName = (p) => p.name === "pack" ? `pack (${Math.round(p.g * 10) / 10} g)` : `${esc(p.name)} (${Math.round(p.g * 10) / 10} g)`;
  const amount = f
    ? `<fieldset class="h-howmuch"><legend>How much did you have?</legend><div class="h-choices">${choices.map((c) => `<button type="button" class="sr-btn sr-btn-secondary" data-choice="${esc(c.key)}" aria-pressed="false">${esc(c.label)}</button>`).join("")}<button type="button" class="sr-btn sr-btn-secondary" data-choice="other" aria-pressed="false">Other amount</button></div></fieldset>
       <div class="h-two"><div class="sr-field"><label for="a-n">Amount</label><input class="sr-input" id="a-n" inputmode="decimal" value="${n0}"></div>
         <div class="sr-field"><label for="a-unit">Of</label><select class="sr-select" id="a-unit"><option value="g" ${unit0 === "g" ? "selected" : ""}>grams</option>${portions.map((p) => `<option value="${esc(p.name)}" ${p.name === unit0 ? "selected" : ""}>${unitName(p)}</option>`).join("")}</select></div></div>
       <p class="sr-help" id="a-grams" style="margin:calc(-1 * var(--s2)) 0 var(--s3)"></p>
       ${f.again ? `<p class="sr-help">A serving is what you had last time.</p>` : `${portions.some((p) => p.name === "pack") ? "" : `<button type="button" class="sr-btn sr-btn-quiet h-addportion" id="a-addpack">Ate the whole pack? Add its weight from the label</button>`}
       <button type="button" class="sr-btn sr-btn-quiet h-addportion" id="a-addp">Add a portion, like one biscuit or a teaspoon</button>`}`
    : `<div class="sr-field"><label for="a-s">Servings${r.servings ? ` (the recipe makes ${r.servings})` : ""}</label><select class="sr-select" id="a-s">${[0.5, 1, 1.5, 2, 3].map((n) => `<option value="${n}" ${n === 1 ? "selected" : ""}>${amountText({ servings: n })}</option>`).join("")}</select></div>`;
  const buttons = ahead
    ? `<button class="sr-btn sr-btn-primary" type="submit" value="plan">Plan it</button>`
    : isToday ? `<button class="sr-btn sr-btn-secondary" type="submit" value="plan">Plan it</button><button class="sr-btn sr-btn-primary" type="submit" value="log">Log it</button>`
    : `<button class="sr-btn sr-btn-primary" type="submit" value="log">Log it</button>`;
  showSheet(`${sheetHead(esc(f ? f.name : r.name))}${f?.brand ? `<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">${esc(f.brand)}</p>` : ""}
    <form id="amt">${amount}<div class="sr-panel h-before" id="a-out"></div>
    <div class="sr-field"><label for="a-meal">Meal</label><select class="sr-select" id="a-meal">${MEALS.map((m) => `<option value="${m.id}" ${m.id === meal ? "selected" : ""}>${m.label}</option>`).join("")}</select></div>
    <p class="sr-error" id="a-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Not now</button>${buttons}</div>
    ${f?.id ? `<button type="button" class="sr-btn sr-btn-quiet h-forget" id="a-forget">Remove from your foods</button>` : ""}</form>`);
  const out = sheet.querySelector("#a-out"), q = (id) => sheet.querySelector(id);
  // Forget a saved food (typed in wrong, or a duplicate). Days already logged keep their figures.
  q("#a-forget")?.addEventListener("click", async () => {
    if (!confirm(`Remove ${f.name} from your foods? Days you've already logged keep it.`)) return;
    try { await send("DELETE", `/food/foods/${f.id}`); food.recent = food.recent.filter((x) => x.id !== f.id); food.often_foods = (food.often_foods ?? []).filter((x) => x.id !== f.id); closeSheet(); toast(`Removed ${f.name} from your foods.`); render(); }
    catch (x) { toast(x.message); }
  });
  const grams = () => gramsFor(f, q("#a-unit").value, q("#a-n").value.replace(",", "."));
  const figures = () => f ? forGrams(f.per100, grams() || 0) : forServings(r.per_serving, Number(q("#a-s").value));
  const draw = () => {
    if (f) {
      const gm = grams(), u = q("#a-unit").value, k = Number(q("#a-n").value.replace(",", "."));
      q("#a-grams").textContent = u === "g" || gm == null ? "" : `${u === "pack" ? (k === 1 ? "The whole pack" : k === 0.5 ? "Half the pack" : portionText("pack", k)) : portionText(u, k)} is ${Math.round(gm * 10) / 10} g.`;
      const on = choiceFor(f, u, k)?.key ?? "other";
      sheet.querySelectorAll("[data-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.choice === on)));
    }
    const n = figures(), after = addUp([{ nutrients: already }, { nutrients: n }]), left = leaves(already.kcal, n.kcal, t?.target);
    const day = isToday ? "today" : ahead ? "that day's plan" : "the day";
    out.innerHTML = n.kcal == null && n.fat == null ? `<p class="sr-help" style="margin:0">This recipe's page gave no figures.</p>`
      : `<div class="h-bigtwo"><div><div class="h-target">${kcalText(n.kcal)}<small> kcal</small></div></div><div><div class="h-target">${g(n.fat)}<small> fat</small></div></div></div>
         ${left ? `<p class="h-left" ${left.over ? 'data-state="over"' : ""}>${cap(day)} would be ${left.over ? `${kcalText(left.kcal)} kcal over` : `${kcalText(left.kcal)} kcal under target`}</p>` : ""}
         <dl class="h-figs">${["satfat", "sugar", "salt", "fibre", "protein"].map((k) => `<div ${status(after[k], limits[k]) === "over" ? 'data-state="over"' : ""}><dt>${NUTRIENTS.find((x) => x.key === k).label}</dt><dd>${g(n[k])}</dd></div>`).join("")}</dl>
         ${["fat", "satfat", "sugar", "salt"].some((k) => status(after[k], limits[k]) === "over") ? `<p class="h-left" data-state="over">Takes ${day} over on ${["fat", "satfat", "sugar", "salt"].filter((k) => status(after[k], limits[k]) === "over").map((k) => NUTRIENTS.find((x) => x.key === k).label.toLowerCase()).join(", ")}.</p>` : ""}`;
  };
  draw();
  q("#amt").addEventListener("input", draw);
  q("#a-unit")?.addEventListener("change", () => { q("#a-n").value = q("#a-unit").value === "g" ? 100 : 1; draw(); });
  sheet.querySelectorAll("[data-choice]").forEach((b) => b.addEventListener("click", () => {
    const c = choices.find((x) => x.key === b.dataset.choice);
    if (c) { q("#a-unit").value = c.unit; q("#a-n").value = c.n; }
    else { const gm = grams(); q("#a-unit").value = "g"; q("#a-n").value = gm ? Math.round(gm) : ""; q("#a-n").focus(); q("#a-n").select(); }
    draw();
  }));
  q("#a-addp")?.addEventListener("click", () => openPortion(f));
  q("#a-addpack")?.addEventListener("click", () => openPortion(f, true));
  q("#amt").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = q("#a-error"), btn = e.submitter, plan = btn?.value === "plan";
    const body = { date: food.date, meal: q("#a-meal").value, planned: plan };
    if (f) {
      const u = q("#a-unit").value, n = Number(q("#a-n").value.replace(",", "."));
      if (!(n > 0)) { err.textContent = u === "g" ? "Grams as a number, like 150." : "How many, as a number, like 2 or 0.5."; err.hidden = false; return; }
      if (f.again) { body.again = f.again; body.grams = grams(); } // eaten before: a copy at this weight
      else { body.food_id = f.id; if (u === "g") body.grams = n; else body.portion = { name: u, count: n }; }
    } else if (r.again) { body.again = r.again; body.servings = Number(q("#a-s").value); }
    else { body.recipe_id = r.id; body.servings = Number(q("#a-s").value); }
    btn?.setAttribute("aria-busy", "true");
    try { const { item } = await send("POST", "/food/log", body); food.log.push(item); closeSheet(); toast(`${plan ? "Planned" : "Logged"} ${f ? f.name : r.name}.`); if (currentTab() !== "food") location.hash = "#food"; else render(); loadFood(); }
    catch (x) { err.textContent = x.message; err.hidden = false; btn?.removeAttribute("aria-busy"); }
  });
}

// --- A photo of a plate: Claude guesses what's on it, Stew checks it, then logs. The photo isn't kept. ---

/** Shrink a photo to at most 1024px on its long side, as JPEG base64 (no "data:" prefix). */
async function shrinkPhoto(file, max = 1024) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL("image/jpeg", 0.8).split(",")[1];
}

/** A barcode in the photo, if the phone can read one: a pack is looked up, not guessed at. */
async function barcodeIn(file) {
  if (!("BarcodeDetector" in window)) return null;
  try {
    const bmp = await createImageBitmap(file), hits = await new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] }).detect(bmp);
    bmp.close?.();
    return hits.map((h) => h.rawValue).find((v) => checkDigitOk(v)) ?? null;
  } catch { return null; }
}

async function openPhoto(file) {
  const url = URL.createObjectURL(file);
  openGuess({ photo: url }, async () => {
    const code = await barcodeIn(file);
    if (code) return { code };
    return send("POST", "/food/photo", { image: await shrinkPhoto(file), media_type: "image/jpeg" });
  });
}
const openWords = (words) => openGuess({ words }, () => send("POST", "/food/words", { words }));

// A guess, from his words or a photo, and the same check after either. Neither is kept: only what he adds.
let guessRun = 0;
const guessTop = ({ words, photo }) => `<div class="h-guesstop" ${photo ? 'data-photo=""' : ""}>${photo ? `<img src="${photo}" alt="Your photo">` : ""}${sheetHead(photo ? "Your photo" : "What you had")}</div>${words ? `<p class="h-said">${esc(words)}</p>` : ""}`;
async function openGuess(from, ask) {
  const run = ++guessRun, gone = () => sheet.hidden || run !== guessRun;
  showSheet(`${guessTop(from)}<div class="h-guesswait" role="status"><span class="sr-visually-hidden">Working out the calories</span>${[70, 55, 62].map((w) => `<div class="sr-skel" style="height:1.3em;width:${w}%"></div>`).join("")}</div>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button></div>`);
  sheet.classList.add("h-big");
  const stuck = (words, again) => {
    showSheet(`${guessTop(from)}<p class="${again ? "sr-error" : ""}" role="alert">${esc(words)}</p>
      <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">${from.words ? "Change the words" : "Close"}</button>${again ? `<button type="button" class="sr-btn sr-btn-primary" id="g-again">Try again</button>` : ""}</div>`);
    sheet.classList.add("h-big");
    sheet.querySelector("#g-again")?.addEventListener("click", () => openGuess(from, ask));
  };
  let res;
  try { res = await ask(); } catch (x) { if (!gone()) stuck(x.message || "That didn't work.", true); return; }
  if (gone()) return;
  if (res.code) { showSheet(`${sheetHead("Found a barcode")}<p class="sr-help" id="s-status"></p><p class="sr-error" id="s-error" hidden></p><div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button></div>`); lookUp(res.code); return; }
  if (!res.items?.length) { stuck(from.words ? "I couldn't find any food in those words." : `I couldn't see any food in that photo.${res.note ? ` ${res.note}` : ""}`, false); return; }
  openEstimate(from, res.items, res.note);
}

function openEstimate(from, items, note) {
  const t = foodTarget(), ahead = food.date > state.today, already = addUp(food.log).kcal ?? 0;
  const meal = addMeal || defaultMeal(), out = new Set();
  const day = food.date === state.today ? "today" : ahead ? "the plan" : "the day";
  const rows = items.map((it, i) => `<li data-i="${i}"><button type="button" class="h-guess" aria-expanded="false" aria-controls="e-edit-${i}"><span class="h-had-what"><span id="e-n-${i}"></span><small id="e-w-${i}"></small></span><b id="e-k-${i}"></b></button>
      <div class="h-guessedit" id="e-edit-${i}" hidden><div class="sr-field"><label for="e-name-${i}">What it is</label><input class="sr-input" id="e-name-${i}" value="${esc(it.name)}" maxlength="80"></div><div class="sr-field"><label for="e-g-${i}">Grams</label><input class="sr-input" id="e-g-${i}" inputmode="decimal" value="${it.grams}"></div><button type="button" class="sr-btn sr-btn-secondary" data-out="${i}">Leave it out</button></div></li>`).join("");
  showSheet(`${guessTop(from)}<form id="est"><ul class="h-had">${rows}</ul>
    <p class="h-guesssum" id="e-out" aria-live="polite"></p>
    <p class="h-muted" style="margin:0">A guess from ${from.words ? "your words" : "the photo"}. Tap a line to change it.${note ? ` ${esc(note)}` : ""}</p>
    <div class="h-guessmeal"><label for="e-meal">Meal</label><select class="sr-select" id="e-meal">${MEALS.map((m) => `<option value="${m.id}" ${m.id === meal ? "selected" : ""}>${m.label}</option>`).join("")}</select></div>
    <p class="sr-error" id="e-error" role="alert" hidden></p>
    <button class="sr-btn sr-btn-primary h-guessgo" type="submit">Add to ${day}</button></form>`);
  sheet.classList.add("h-big");
  const q = (id) => sheet.querySelector(id);
  const scaled = (i) => { // figures for the grams now in the box; the estimate's own figures scale with them
    const gm = Number(q(`#e-g-${i}`).value.replace(",", "."));
    if (!(gm > 0)) return null;
    const k = gm / items[i].grams, n = {};
    for (const [key, v] of Object.entries(items[i].nutrients)) n[key] = key === "kcal" ? Math.round(v * k) : Math.round(v * k * 10) / 10;
    return { grams: gm, nutrients: n };
  };
  const nameOf = (i) => q(`#e-name-${i}`).value.trim() || items[i].name;
  const chosen = () => items.map((_, i) => ({ i, s: scaled(i) })).filter((x) => !out.has(x.i));
  const draw = () => {
    items.forEach((_, i) => {
      const s = scaled(i), off = out.has(i);
      q(`#e-n-${i}`).textContent = nameOf(i); q(`#e-w-${i}`).textContent = off ? "Left out" : s ? `about ${Math.round(s.grams)} g` : "how many grams?";
      q(`#e-k-${i}`).textContent = off ? "" : s ? kcalText(s.nutrients.kcal) : "–"; q(`li[data-i="${i}"]`).toggleAttribute("data-off", off);
      q(`[data-out="${i}"]`).textContent = off ? "Put it back" : "Leave it out";
    });
    const n = addUp(chosen().filter((x) => x.s).map((x) => ({ nutrients: x.s.nutrients }))).kcal ?? 0, left = leaves(already, n, t?.target);
    q("#e-out").innerHTML = `<b>About ${kcalText(n)} calories</b>${left ? `<span ${left.over ? 'data-state="over"' : ""}>${kcalText(left.kcal)} ${left.over ? "over" : "left"} after this</span>` : ""}`;
  };
  draw();
  q("#est").addEventListener("input", draw);
  sheet.querySelectorAll(".h-guess").forEach((b, i) => b.addEventListener("click", () => { const open = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!open)); q(`#e-edit-${i}`).hidden = open; }));
  sheet.querySelectorAll("[data-out]").forEach((b) => b.addEventListener("click", () => { const i = Number(b.dataset.out); out.has(i) ? out.delete(i) : out.add(i); draw(); }));
  q("#est").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = q("#e-error"), btn = q(".h-guessgo"), list = chosen();
    if (btn.getAttribute("aria-busy")) return;
    if (!list.length) { err.textContent = "Everything is left out. Put one thing back to add it."; err.hidden = false; return; }
    const bad = list.find((x) => !x.s);
    if (bad) { q(`#e-edit-${bad.i}`).hidden = false; q(`li[data-i="${bad.i}"] .h-guess`).setAttribute("aria-expanded", "true"); q(`#e-g-${bad.i}`).focus(); err.textContent = "Grams as a number, like 150."; err.hidden = false; return; }
    btn.setAttribute("aria-busy", "true"); err.hidden = true;
    let done = 0;
    try {
      for (const x of list) {
        const { item } = await send("POST", "/food/log", { date: food.date, meal: q("#e-meal").value, planned: ahead, estimate: { name: nameOf(x.i), grams: x.s.grams, nutrients: x.s.nutrients } });
        food.log.push(item); done++;
      }
      if (from.words) food.words = "";
      const said = `Added ${done === 1 ? nameOf(list[0].i) : `${done} things`} to ${day}.`;
      closeSheet(); toast(said);
      if (currentTab() !== "food") location.hash = "#food"; else render();
      loadFood();
    } catch (x) {
      err.textContent = done ? `Added ${done}, then: ${x.message}` : x.message; err.hidden = false; btn.removeAttribute("aria-busy");
      list.slice(0, done).forEach((y) => out.add(y.i)); draw(); // what went in is left out, so a retry doesn't add it twice
    }
  });
}

// A portion for a food: weigh one, or take the pack's weight over how many are in it.
function openPortion(f, pack = false) {
  if (pack) {
    showSheet(`${sheetHead("Add the pack size")}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">${esc(f.name)}. The weight is on the front or by the barcode, like "150 g" or "6 x 25 g".</p>
      <form id="pt"><div class="sr-field"><label for="pt-g">The whole pack weighs, in grams</label><input class="sr-input" id="pt-g" inputmode="decimal" required></div>
      <p class="sr-error" id="pt-error" hidden></p>
      <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="pt-back">Back</button><button class="sr-btn sr-btn-primary" type="submit">Save pack size</button></div></form>`);
    const q = (id) => sheet.querySelector(id);
    q("#pt-back").addEventListener("click", () => openAmount({ food: f }));
    q("#pt").addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = q("#pt-error"), grams = Number(q("#pt-g").value.replace(",", "."));
      if (!(grams > 0 && grams <= 2000)) { err.textContent = "The pack's weight in grams, like 150."; err.hidden = false; return; }
      e.submitter?.setAttribute("aria-busy", "true");
      try {
        const { food: saved } = await send("POST", `/food/foods/${f.id}/portions`, { name: "pack", g: grams });
        food.recent = food.recent.map((x) => (x.id === saved.id ? saved : x));
        openAmount({ food: saved, unit: "pack" });
      } catch (x) { err.textContent = x.message; err.hidden = false; e.submitter?.removeAttribute("aria-busy"); }
    });
    q("#pt-g").focus();
    return;
  }
  showSheet(`${sheetHead("Add a portion")}<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">${esc(f.name)}</p>
    <form id="pt"><div class="sr-field"><label for="pt-name">What it's called</label><input class="sr-input" id="pt-name" list="pt-names" autocomplete="off" placeholder="biscuit, teaspoon, handful…" required>
      <datalist id="pt-names">${PORTION_NAMES.map((p) => `<option value="${p.name}">`).join("")}</datalist></div>
    <div class="sr-field"><label for="pt-g">One weighs, in grams</label><input class="sr-input" id="pt-g" inputmode="decimal"></div>
    <p class="sr-help" style="margin:0 0 var(--s2)">Not sure? Work it out from the pack:</p>
    <div class="h-two"><div class="sr-field"><label for="pt-pack">Pack weight, g</label><input class="sr-input" id="pt-pack" inputmode="decimal"></div>
      <div class="sr-field"><label for="pt-count">How many in it</label><input class="sr-input" id="pt-count" inputmode="numeric"></div></div>
    <p class="sr-error" id="pt-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="pt-back">Back</button><button class="sr-btn sr-btn-primary" type="submit">Save portion</button></div></form>`);
  const q = (id) => sheet.querySelector(id), num = (id) => q(id).value.replace(",", ".");
  q("#pt-back").addEventListener("click", () => openAmount({ food: f }));
  q("#pt-name").addEventListener("change", () => { const h = PORTION_NAMES.find((p) => p.name === q("#pt-name").value.trim().toLowerCase()); if (h && !q("#pt-g").value) q("#pt-g").placeholder = `about ${h.hint}`; });
  const fromPack = () => { const each = perPiece(num("#pt-pack"), num("#pt-count")); if (each) q("#pt-g").value = each; };
  q("#pt-pack").addEventListener("input", fromPack); q("#pt-count").addEventListener("input", fromPack);
  q("#pt").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = q("#pt-error"), name = q("#pt-name").value.trim().toLowerCase(), grams = Number(num("#pt-g"));
    if (!(grams > 0)) { err.textContent = "How much one weighs, in grams, like 12.5."; err.hidden = false; return; }
    e.submitter?.setAttribute("aria-busy", "true");
    try {
      const { food: saved } = await send("POST", `/food/foods/${f.id}/portions`, { name, g: grams });
      food.recent = food.recent.map((x) => (x.id === saved.id ? saved : x));
      openAmount({ food: saved, unit: name });
    } catch (x) { err.textContent = x.message; err.hidden = false; e.submitter?.removeAttribute("aria-busy"); }
  });
  q("#pt-name").focus();
}

function wireFood() {
  document.getElementById("f-more")?.addEventListener("click", () => openAdd());
  document.getElementById("f-figs")?.addEventListener("click", openFigures);
  $app.querySelectorAll("[data-item]").forEach((b) => b.addEventListener("click", () => { const i = food.log.find((x) => x.id === b.dataset.item); if (i) openItem(i); }));
  const ask = document.getElementById("f-words");
  if (ask) {
    const grow = () => { ask.style.height = "auto"; ask.style.height = `${ask.scrollHeight}px`; };
    grow();
    ask.addEventListener("input", () => { food.words = ask.value; const some = !!ask.value.trim(); document.getElementById("f-photo").hidden = some; document.getElementById("f-go").hidden = !some; grow(); });
    ask.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById("f-ask").requestSubmit(); } });
    document.getElementById("f-ask").addEventListener("submit", (e) => { e.preventDefault(); const words = ask.value.trim(); if (words.length > 1) { addMeal = null; ask.blur(); openWords(words); } });
  }
  document.getElementById("f-photo")?.addEventListener("click", () => { addMeal = null; document.getElementById("f-photo-in").click(); });
  document.getElementById("f-photo-in")?.addEventListener("change", (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) openPhoto(file); });
  const shift = (days) => { const iso = plusDays(food.date, days); if (iso <= plusDays(state.today, PLAN_DAYS)) { food.log = []; loadFood(iso); render(); } };
  document.getElementById("f-prev")?.addEventListener("click", () => shift(-1));
  document.getElementById("f-next")?.addEventListener("click", () => shift(1));
  // Forget a saved food (typed in wrong, or a duplicate). Days already logged keep their figures.
  $app.querySelectorAll("[data-forget]").forEach((b) => b.addEventListener("click", async () => {
    const f = food.recent.find((x) => x.id === b.dataset.forget);
    if (!f || !confirm(`Remove ${f.name} from your foods? Days you've already logged keep it.`)) return;
    try { await send("DELETE", `/food/foods/${f.id}`); food.recent = food.recent.filter((x) => x !== f); render(); toast(`Removed ${f.name} from your foods.`); } catch (x) { toast(x.message); }
  }));
  $app.querySelectorAll("[data-food]").forEach((b) => b.addEventListener("click", () => openAmount({ food: food.recent.find((f) => f.id === b.dataset.food) })));
}

// --- Recipes (v1.21, Stew, 24 Dec 2026): add one from a link, pasted words or photos of its page; a page each
// (#recipes&<id>); and cooking from it a step at a time, full screen (#cook&<id>). Pure pieces in lib/recipe.js. ---
const R_ICONS = {
  link: svgIcon('<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'),
  paste: svgIcon('<path d="M9 4h6v3H9z"/><path d="M9 5H6v15h12V5h-3M9 12h6M9 16h4"/>'),
  pan: svgIcon(METRIC.method[1]), edit: svgIcon('<path d="M4 20l1-4L16 5l3 3L8 19z"/>'), list: svgIcon(METRIC.ingredients[1]),
  tick: ic('<path d="M5 12l5 5 9-10"/>'),
};
const hashId = () => location.hash.slice(1).split("&")[1] ?? null;
const recipeById = (id) => food.recipes.find((r) => r.id === id) ?? null;
const isEstimate = (r) => r.estimated === true || /\(estimate\)\s*$/i.test(r.name);
const recipeKcal = (r) => (r.per_serving?.kcal != null ? `${kcalText(r.per_serving.kcal)} kcal${isEstimate(r) ? ", estimate" : ""}` : "no figures");
const putRecipe = (r) => { food.recipes = [r, ...food.recipes.filter((x) => x.id !== r.id)]; };

// Where he's got to in each recipe: servings, ticked ingredients, the step, timers (each by its end time, so a
// reload or a locked phone loses nothing). Kept on this device; a day later it starts afresh.
const cooks = (() => { try { return JSON.parse(store.getItem("health.cook") || "{}"); } catch { return {}; } })();
function cookOf(r) {
  const c = cooks[r.id];
  if (c && Date.now() - c.at < 20 * 3600000) return c;
  return (cooks[r.id] = { at: Date.now(), servings: r.servings || null, got: [], step: 0, timers: [], plate: 1, meal: null });
}
function keepCook(c) {
  c.at = Date.now();
  for (const [id, x] of Object.entries(cooks)) if (Date.now() - x.at > 20 * 3600000) delete cooks[id];
  store.setItem("health.cook", JSON.stringify(cooks));
}
const factorOf = (r, c) => (r.servings > 0 && c.servings > 0 ? c.servings / r.servings : 1);
const stepper = (id, label, value, min) => `<div class="h-serv"><span>${label}</span><div class="h-step"><button type="button" class="h-icbtn" id="${id}-less" aria-label="Fewer servings" ${value <= min ? "disabled" : ""}>−</button><b aria-live="polite">${esc(count(value))}</b><button type="button" class="h-icbtn" id="${id}-more" aria-label="More servings">+</button></div></div>`;

function recipesView() {
  if (food.date == null) { food.date = state.today; loadFood(); }
  const r = recipeById(hashId());
  if (r) return recipeView(r);
  const list = food.recipes.length
    ? `<ul class="sr-list">${food.recipes.map((x) => `<li class="sr-row"><a class="h-rowbtn h-recipe" href="#recipes&${x.id}"><span class="h-dish">${R_ICONS.pan}${/^https:/.test(x.image ?? "") ? `<img src="${esc(x.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</span><div class="sr-row-main"><b>${esc(plainName(x.name))}</b><div class="sr-row-sub">${esc([x.servings ? `Serves ${count(x.servings)}` : null, recipeKcal(x), x.url ? x.source_name : null].filter(Boolean).join(" · "))}</div></div><span class="h-chev">${NEXT}</span></a></li>`).join("")}</ul>`
    : food.loading ? `<div class="sr-panel sr-skel" style="height:80px"></div>`
    : food.error ? `<p class="sr-notice" data-tone="fail"><b>Couldn't load recipes.</b> ${esc(food.error)}</p>`
    : `<div class="sr-panel sr-empty"><div class="sr-display">No recipes yet</div>Add one from a web link, by pasting it, or from a photo of the page.</div>`;
  return `<header class="h-bar"><h1 class="h-bar-title">Recipes</h1><div class="h-bar-acts"><a class="sr-btn sr-btn-quiet" href="#food">Food</a></div></header><div class="h-body h-split">
    <section class="sr-panel">${head("add", "Add a recipe")}<div class="h-ways h-ways3"><button type="button" id="r-link">${R_ICONS.link}Web link</button><button type="button" id="r-paste">${R_ICONS.paste}Paste it</button><button type="button" id="r-photo">${ICONS.photo}Photo of a page</button></div></section>${list}</div>`;
}

const ingredientRows = (r, c) => (r.ingredients ?? []).map((x, i) => ({ i, ...ingredient(x, factorOf(r, c)) }))
  .map((x) => `<li><button type="button" role="checkbox" aria-checked="${c.got.includes(x.i)}" data-got="${x.i}"><i>${R_ICONS.tick}</i><b>${esc(x.amount)}</b><span>${esc(x.name)}</span></button></li>`).join("");
/** Ingredients to read, not tick: need is [{i, how}] from neededFor, or null for the lot. */
const plainRows = (r, c, need = null) => (need ?? (r.ingredients ?? []).map((_, i) => ({ i, how: "all" }))).map(({ i, how }) => ({ how, ...ingredient(r.ingredients[i], factorOf(r, c)) }))
  .map((x) => `<li><b>${how(x)}</b><span>${esc(x.name)}</span></li>`).join("");
const how = (x) => (x.how === "rest" ? "the rest" : x.how === "some" && x.amount ? `from ${esc(x.amount)}` : esc(x.amount));

function recipeView(r) {
  const c = cookOf(r), p = r.per_serving ?? {}, steps = r.steps ?? [];
  // A link saved before Health kept methods: read its page once more, for the method only.
  if (!steps.length && r.url && !asked.has(r.id)) { asked.add(r.id); fetchMethod(r); }
  const waiting = fetching.has(r.id);
  const pic = /^https:/.test(r.image ?? "") ? `<div class="h-recpic"><img src="${esc(r.image)}" alt="" referrerpolicy="no-referrer"></div>` : "";
  const kv = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const facts = `<dl class="h-kv">${kv("From", r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source_name || "its web page")}</a>` : esc(r.source_name || "Added by you"))}${r.servings ? kv("Serves", esc(count(r.servings))) : ""}${kv("A serving", p.kcal != null ? `${kcalText(p.kcal)} calories${isEstimate(r) ? ", estimate" : ""}${p.fat != null ? `<small>fat ${Math.round(p.fat)} g${p.protein != null ? `, protein ${Math.round(p.protein)} g` : ""}</small>` : ""}` : "no figures")}</dl>`;
  const ings = `<section><h2>Ingredients</h2>${r.servings ? stepper("r-serv", "Servings", c.servings, 1) : ""}${r.ingredients?.length ? `<ul class="h-ings">${ingredientRows(r, c)}</ul>` : `<p class="h-muted" style="margin:0">None saved.</p>`}</section>`;
  const method = `<section><h2>Method</h2>${steps.length ? `<ol class="h-method">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>${factorOf(r, c) !== 1 && steps.some(hasAmounts) ? `<p class="h-muted" style="margin:var(--s2) 0 0">Any amounts in the method are for ${count(r.servings)} servings.</p>` : ""}`
    : waiting ? `<div class="sr-skel" style="height:1.2em;margin-bottom:var(--s2)"></div><div class="sr-skel" style="height:1.2em;width:70%"></div>`
    : `<p class="h-muted" style="margin:0 0 var(--s3)">No method saved yet.</p><button type="button" class="sr-btn sr-btn-secondary" id="r-method">Add the method</button>`}</section>`;
  const started = c.step > 0 || c.timers.length;
  return `<article class="h-rec"><div class="h-rectop">${pic}<a class="h-act-b" id="r-back" href="#recipes" aria-label="Back to Recipes">${PREV}</a><button type="button" class="h-act-b" id="r-edit" aria-label="Edit this recipe">${R_ICONS.edit}</button></div>
    <div class="h-recbody"><div class="h-recside"><h1 class="h-recipename">${esc(plainName(r.name))}</h1>${facts}
    <div class="h-recgo">${steps.length ? `<a class="sr-btn sr-btn-primary" href="#cook&${r.id}">${started ? "Carry on cooking" : "Start cooking"}</a>` : ""}<button type="button" class="sr-btn sr-btn-${steps.length ? "quiet" : "primary"}" id="r-log">Log a serving</button></div>${ings}</div>${method}</div>
    <button type="button" class="sr-btn sr-btn-quiet h-recdel" id="r-delete">Delete this recipe</button></article>`;
}
const asked = new Set(), fetching = new Set();
async function fetchMethod(r) {
  fetching.add(r.id);
  try { putBack((await send("POST", "/recipes", { url: r.url })).recipe); } catch { /* the page says there's no method, and offers to add it */ }
  fetching.delete(r.id);
  if (currentTab() === "recipes" && hashId() === r.id) render();
}
const putBack = (r) => { food.recipes = food.recipes.map((x) => (x.id === r.id ? r : x)); };

// Cooking: one step filling the screen, what it uses, and its timers. The last screen is the plate, to log.
let wake = null, ticking = null, sound = null;
const cooking = () => currentTab() === "cook";
const fullScreen = () => cooking() || stretching();
async function keepAwake() {
  if (!fullScreen()) { wake?.release?.().catch(() => {}); wake = null; return; }
  if ((wake && !wake.released) || !navigator.wakeLock || document.visibilityState !== "visible") return;
  try { wake = await navigator.wakeLock.request("screen"); if (!fullScreen()) keepAwake(); } catch { wake = null; }
}
const leftOn = (t) => (t.end == null ? t.left : Math.max(0, (t.end - Date.now()) / 1000));
const ringing = (t) => t.end != null && t.end <= Date.now();

/** The recipe being cooked; while it loads, or if it has no method, its own page. */
function cookPage() { const r = recipeById(hashId()); return r?.steps?.length ? cookView(r) : recipesView(); }
function cookView(r) {
  const c = cookOf(r), steps = r.steps, n = steps.length, i = Math.min(c.step, n), done = i === n;
  const top = `<div class="h-cooktop"><a class="h-icbtn" href="#recipes&${r.id}" aria-label="Stop cooking">${CLOSE_X}</a><h1>${done ? "Finished" : `Step ${i + 1} of ${n}`}</h1>${done ? `<span class="h-icbtn"></span>` : `<button type="button" class="h-icbtn" id="c-all" aria-label="All the ingredients">${R_ICONS.list}</button>`}</div>
    <div class="h-cookprog" aria-hidden="true">${steps.map((_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("")}</div>`;
  const others = c.timers.filter((t) => done || t.step !== i).map((t) => timerCard(t, true)).join("");
  if (done) {
    const nut = forServings(r.per_serving, c.plate), meal = c.meal ?? mealNow();
    return `<div class="h-cook">${top}<div class="h-cookmain"><p class="h-cookstep">${esc(plainName(r.name))} is ready.</p>${others}
      <section class="sr-panel">${head("plate", "Your plate")}${stepper("c-plate", "Servings", c.plate, 0.5)}
        <div class="sr-field"><label for="c-meal">Meal</label><select class="sr-select" id="c-meal">${MEALS.map((m) => `<option value="${m.id}" ${m.id === meal ? "selected" : ""}>${m.label}</option>`).join("")}</select></div>
        ${nut.kcal != null ? `<div class="h-figline"><span><b class="h-big">${kcalText(nut.kcal)}</b> kcal${isEstimate(r) ? ", estimate" : ""}</span><span class="h-muted">${nut.fat != null ? `fat ${Math.round(nut.fat)} g` : ""}</span></div>` : `<p class="h-muted" style="margin:0">No figures with this recipe.</p>`}</section>
      <p class="sr-error" id="c-error" role="alert" hidden></p></div>
      <div class="h-cookfoot"><button type="button" class="sr-btn sr-btn-secondary" id="c-back">Back</button><button type="button" class="sr-btn sr-btn-primary" id="c-log">Log ${mealWord(meal)}</button></div></div>`;
  }
  const here = neededFor(steps, r.ingredients)[i];
  const timers = timersIn(steps[i]).map((t) => timerCard(c.timers.find((x) => x.step === i && x.seconds === t.seconds) ?? { step: i, ...t, left: t.seconds, idle: true })).join("");
  return `<div class="h-cook">${top}<div class="h-cookmain">${others}<p class="h-cookstep" id="c-step" tabindex="-1">${esc(steps[i])}</p>${factorOf(r, c) !== 1 && hasAmounts(steps[i]) ? `<p class="h-cooknext">The amounts in this step are for ${count(r.servings)} servings.</p>` : ""}${timers}
    ${here.length ? `<section class="sr-panel">${head("ingredients", "For this step")}<ul class="h-ings h-ings-step">${plainRows(r, c, here)}</ul></section>` : ""}
    <p class="h-cooknext">${i + 1 < n ? `<b>Next</b> ${esc(steps[i + 1])}` : ""}</p></div>
    <div class="h-cookfoot"><button type="button" class="sr-btn sr-btn-secondary" id="c-back" ${i === 0 ? "disabled" : ""}>Back</button><button type="button" class="sr-btn sr-btn-primary" id="c-next">${i + 1 < n ? "Next step" : "Finish"}</button></div></div>`;
}
const mealNow = () => mealFor(new Date().getHours());
const mealWord = (id) => (id === "snack" ? "snack" : MEALS.find((m) => m.id === id).label.toLowerCase());
const timerKey = (t) => `${t.step}-${t.seconds}`;
function timerCard(t, small = false) {
  const k = timerKey(t), up = ringing(t), time = `<span data-clock="${k}">${up ? "Time's up" : clock(leftOn(t))}</span>`;
  const btn = (act, words, kind = "secondary") => `<button type="button" class="sr-btn sr-btn-${kind}" data-timer="${k}" data-act="${act}">${words}</button>`;
  if (small) return `<section class="sr-panel h-timer-small" ${up ? 'data-up=""' : ""}><span>Step ${t.step + 1}, ${t.label} timer</span><b>${time}</b>${btn("stop", "Stop")}</section>`;
  return `<section class="sr-panel h-timer" ${up ? 'data-up=""' : ""} aria-label="${t.label} timer">${head("timer", `${cap(t.label)} timer`)}<div class="h-clock">${time}</div><div class="h-two">${t.idle ? btn("start", "Start the timer") : up ? btn("more", "+ 1 minute") + btn("stop", "Stop") : btn("more", "+ 1 minute") + (t.end == null ? btn("go", "Carry on") : btn("pause", "Pause"))}</div></section>`;
}
// A phone only lets a page make a sound after a tap, so the sound is made ready when a timer is started.
function readySound() { try { sound ??= new (window.AudioContext || window.webkitAudioContext)(); sound.resume?.(); } catch { sound = null; } }
function beep() {
  try { navigator.vibrate?.([300, 150, 300]); } catch {}
  if (!sound) return;
  for (const at of [0, 0.25, 0.5]) {
    const o = sound.createOscillator(), v = sound.createGain(), t = sound.currentTime + at;
    o.frequency.value = 880; v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.35, t + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(v).connect(sound.destination); o.start(t); o.stop(t + 0.2);
  }
}
let rang = 0;
function tick() {
  const r = cooking() ? recipeById(hashId()) : null, c = r && cookOf(r);
  if (!c?.timers.length) { clearInterval(ticking); ticking = null; return; }
  let redraw = false;
  for (const t of c.timers) {
    const el = $app.querySelector(`[data-clock="${timerKey(t)}"]`);
    if (ringing(t)) {
      if (el && el.textContent !== "Time's up") redraw = true;
      // It keeps sounding every 3 seconds for 2 minutes, or until it's stopped.
      if (Date.now() - t.end < 120000 && Date.now() - rang > 3000) { rang = Date.now(); beep(); }
    } else if (el) el.textContent = clock(leftOn(t));
  }
  if (redraw && sheet.hidden) render();
}

function wireRecipes() {
  keepAwake();
  document.body.classList.toggle("h-cooking", fullScreen());
  $app.querySelectorAll(".h-dish img").forEach((i) => i.addEventListener("error", () => i.remove()));
  $app.querySelectorAll(".h-recpic img").forEach((i) => i.addEventListener("error", () => i.parentElement.remove()));
  const on = (id, f) => document.getElementById(id)?.addEventListener("click", f);
  on("r-link", openLink); on("r-paste", () => openPaste()); on("r-photo", openRecipePhoto);
  const r = ["recipes", "cook"].includes(currentTab()) ? recipeById(hashId()) : null;
  if (!r) return;
  const c = cookOf(r), save = () => { keepCook(c); render(); };
  // Drawing again replaces the button that was pressed; the keyboard's place is put back on its new copy.
  const same = (id, f) => on(id, () => { f(); save(); document.getElementById(id)?.focus(); });
  on("r-log", () => { food.date === state.today ? openAmount({ recipe: r }) : loadFood(state.today).then(() => openAmount({ recipe: r })); });
  on("r-edit", () => openRecipeEdit(r)); on("r-delete", () => openRecipeDelete(r)); on("r-method", () => openRecipeEdit(r, "steps"));
  same("r-serv-less", () => { c.servings = Math.max(1, c.servings - 1); }); same("r-serv-more", () => { c.servings = Math.min(100, c.servings + 1); });
  $app.querySelectorAll("[data-got]").forEach((b) => b.addEventListener("click", () => {
    const i = Number(b.dataset.got), had = c.got.includes(i);
    c.got = had ? c.got.filter((x) => x !== i) : [...c.got, i]; b.setAttribute("aria-checked", String(!had)); keepCook(c);
  }));
  if (!cooking()) return;
  if (c.timers.length && !ticking) ticking = setInterval(tick, 500);
  const go = (by) => { c.step = Math.max(0, Math.min(r.steps.length, Math.min(c.step, r.steps.length) + by)); save(); window.scrollTo(0, 0); document.getElementById("c-step")?.focus({ preventScroll: true }); };
  on("c-back", () => go(-1)); on("c-next", () => go(1));
  on("c-all", () => showSheet(`${sheetHead("Ingredients")}<ul class="h-ings h-ings-step">${plainRows(r, c)}</ul><button type="button" class="sr-btn sr-btn-secondary h-closefoot" id="sheet-close">Close</button>`));
  same("c-plate-less", () => { c.plate = Math.max(0.5, c.plate - 0.5); }); same("c-plate-more", () => { c.plate = Math.min(20, c.plate + 0.5); });
  document.getElementById("c-meal")?.addEventListener("change", (e) => { c.meal = e.target.value; save(); });
  $app.querySelectorAll("[data-timer]").forEach((b) => b.addEventListener("click", () => {
    const [step, seconds] = b.dataset.timer.split("-").map(Number), act = b.dataset.act;
    let t = c.timers.find((x) => x.step === step && x.seconds === seconds);
    readySound();
    if (act === "start") { t = { step, seconds, label: spanWords(seconds), left: seconds, end: Date.now() + seconds * 1000 }; c.timers.push(t); }
    else if (!t) return;
    else if (act === "stop") c.timers = c.timers.filter((x) => x !== t);
    else if (act === "pause") { t.left = leftOn(t); t.end = null; }
    else if (act === "go") t.end = Date.now() + t.left * 1000;
    else if (act === "more") { if (t.end == null) t.left += 60; else t.end = Math.max(Date.now(), t.end) + 60000; }
    save();
  }));
  on("c-log", async (e) => {
    const btn = e.currentTarget, err = document.getElementById("c-error"), meal = document.getElementById("c-meal").value;
    btn.setAttribute("aria-busy", "true"); btn.disabled = true; err.hidden = true;
    try {
      const { item } = await send("POST", "/food/log", { date: state.today, meal, recipe_id: r.id, servings: c.plate });
      delete cooks[r.id]; store.setItem("health.cook", JSON.stringify(cooks));
      // If it was planned for today, this is that plan, eaten: it isn't counted twice.
      const day = await send("GET", `/food?date=${state.today}`).catch(() => null);
      const plan = day?.log.find((x) => x.planned && x.recipe_id === r.id);
      if (plan) await send("DELETE", `/food/log/${plan.id}`).catch(() => {});
      food.date = state.today; toast(`Logged ${item.name}.`); location.hash = "#food"; loadFood(state.today);
    } catch (x) { err.textContent = x.message; err.hidden = false; btn.removeAttribute("aria-busy"); btn.disabled = false; }
  });
}

// Adding: a link is saved straight away; pasted words and photos are read into a draft he checks first.
const savedRecipe = (r, words) => { putRecipe(r); closeSheet(); toast(words); if (location.hash === `#recipes&${r.id}`) render(); else location.hash = `#recipes&${r.id}`; };
async function busy(form, work) {
  const err = form.querySelector(".sr-error"), btn = form.querySelector('[type="submit"]');
  btn.setAttribute("aria-busy", "true"); btn.disabled = true; err.hidden = true;
  try { await work(); } catch (x) { err.textContent = x.message; err.hidden = false; btn.removeAttribute("aria-busy"); btn.disabled = false; }
}
function openLink() {
  showSheet(`${sheetHead("Add from a link")}<form id="rl"><div class="sr-field"><label for="rl-url">The recipe's web address</label><input class="sr-input" id="rl-url" type="url" inputmode="url" placeholder="https://www.recipetineats.com/…" required></div>
    <p class="sr-error" role="alert" hidden></p><div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Not now</button><button class="sr-btn sr-btn-primary" type="submit">Add recipe</button></div></form>`);
  const form = sheet.querySelector("#rl"); form.querySelector("input").focus();
  form.addEventListener("submit", (e) => { e.preventDefault(); busy(form, async () => { const { recipe: r } = await send("POST", "/recipes", { url: form.querySelector("input").value.trim() }); if (form.isConnected) savedRecipe(r, `Saved ${plainName(r.name)}.`); else { putRecipe(r); render(); } }); });
}
function openPaste() {
  showSheet(`${sheetHead("Paste a recipe")}<form id="rp"><div class="sr-field"><label for="rp-text">Ingredients and method</label><textarea class="sr-textarea h-longtext" id="rp-text" required></textarea></div>
    <p class="sr-error" role="alert" hidden></p><div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Not now</button><button class="sr-btn sr-btn-primary" type="submit">Read it</button></div></form>`);
  const form = sheet.querySelector("#rp"), box = form.querySelector("textarea"); box.focus();
  form.addEventListener("submit", (e) => { e.preventDefault(); busy(form, async () => {
    const words = box.value.trim();
    if (/^https:\/\/\S+$/.test(words)) { const { recipe: r } = await send("POST", "/recipes", { url: words }); if (form.isConnected) savedRecipe(r, `Saved ${plainName(r.name)}.`); else { putRecipe(r); render(); } return; }
    const { draft } = await send("POST", "/recipes/read", { text: words });
    if (form.isConnected && !sheet.hidden) openRecipeEdit(draft);
  }); });
}
function openRecipePhoto() {
  showSheet(`${sheetHead("Photo of a recipe")}<form id="rf"><div class="h-two"><button type="button" class="sr-btn sr-btn-secondary" id="rf-take">Take a photo</button><button type="button" class="sr-btn sr-btn-secondary" id="rf-pick">Choose photos</button></div>
    <input type="file" id="rf-cam" accept="image/*" capture="environment" hidden><input type="file" id="rf-files" accept="image/*" multiple hidden>
    <div class="h-pages" id="rf-pages"></div><p class="sr-help" id="rf-help">Up to 3 photos, if it runs over the page. They aren't kept.</p>
    <p class="sr-error" role="alert" hidden></p><div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Not now</button><button class="sr-btn sr-btn-primary" type="submit" disabled>Read it</button></div></form>`);
  const form = sheet.querySelector("#rf"), q = (s) => form.querySelector(s), images = [], err = q(".sr-error");
  const draw = () => {
    q("#rf-pages").innerHTML = images.map((x, i) => `<div><img src="data:image/jpeg;base64,${x.image}" alt="Page ${i + 1}"><button type="button" class="h-sheetx" data-drop="${i}" aria-label="Remove page ${i + 1}">${CLOSE_X}</button></div>`).join("");
    q("#rf-take").disabled = q("#rf-pick").disabled = images.length >= 3; q('[type="submit"]').disabled = !images.length;
    q("#rf-pages").querySelectorAll("[data-drop]").forEach((b) => b.addEventListener("click", () => { images.splice(Number(b.dataset.drop), 1); draw(); }));
  };
  const take = async (e) => {
    const files = [...e.target.files]; e.target.value = ""; err.hidden = true;
    // Sharper than a plate's photo (1024px), so small print can be read.
    for (const f of files.slice(0, 3 - images.length)) { try { images.push({ image: await shrinkPhoto(f, 1568), media_type: "image/jpeg" }); } catch { err.textContent = "Couldn't open that photo."; err.hidden = false; } }
    if (form.isConnected) draw();
  };
  q("#rf-take").addEventListener("click", () => q("#rf-cam").click()); q("#rf-pick").addEventListener("click", () => q("#rf-files").click());
  q("#rf-cam").addEventListener("change", take); q("#rf-files").addEventListener("change", take);
  form.addEventListener("submit", (e) => { e.preventDefault(); busy(form, async () => { const { draft } = await send("POST", "/recipes/read", { images }); if (form.isConnected && !sheet.hidden) openRecipeEdit(draft); }); });
}

/** Deleting asks once. What was logged from it keeps its name and figures (the database clears the link). */
function openRecipeDelete(r) {
  showSheet(`${sheetHead("Delete this recipe?")}<p style="margin:0">${esc(plainName(r.name))} will be gone for good. Days you've already logged keep it.</p>
    <p class="sr-error" id="rd-error" role="alert" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Keep it</button><button type="button" class="sr-btn sr-btn-danger" id="rd-delete">Delete recipe</button></div>`);
  const b = sheet.querySelector("#rd-delete"), err = sheet.querySelector("#rd-error");
  sheet.querySelector("#sheet-close").focus();
  b.addEventListener("click", async () => {
    b.setAttribute("aria-busy", "true"); b.disabled = true; err.hidden = true;
    try { await send("DELETE", `/recipes/${r.id}`); } catch (x) { err.textContent = x.message; err.hidden = false; b.removeAttribute("aria-busy"); b.disabled = false; return; }
    food.recipes = food.recipes.filter((x) => x.id !== r.id);
    for (const rows of [food.log, food.past]) for (const x of rows ?? []) if (x.recipe_id === r.id) x.recipe_id = null;
    if (cooks[r.id]) { delete cooks[r.id]; store.setItem("health.cook", JSON.stringify(cooks)); }
    if (b.isConnected) closeSheet();
    toast(`Deleted ${plainName(r.name)}.`);
    // Replaced, not added, so the phone's Back doesn't land on the page of a recipe that has gone.
    if (hashId() === r.id) location.replace("#recipes"); else render();
  });
}

/** Check a draft before saving it, or edit a saved recipe (one with an id). */
function openRecipeEdit(r, focus = null) {
  const p = r.per_serving ?? {}, lines = (a) => esc((a ?? []).join("\n"));
  const num0 = (v) => (v == null ? "" : String(v));
  showSheet(`${sheetHead(r.id ? "Edit recipe" : "Check the recipe")}<form id="re"><div class="sr-field"><label for="re-name">Name</label><input class="sr-input" id="re-name" value="${esc(plainName(r.name))}" required maxlength="120"></div>
    <div class="h-three"><div class="sr-field"><label for="re-serv">Serves</label><input class="sr-input" id="re-serv" inputmode="decimal" value="${num0(r.servings)}"></div>
      <div class="sr-field"><label for="re-kcal">kcal each</label><input class="sr-input" id="re-kcal" inputmode="decimal" value="${num0(p.kcal)}"></div><div class="sr-field"><label for="re-fat">Fat, g each</label><input class="sr-input" id="re-fat" inputmode="decimal" value="${num0(p.fat)}"></div></div>
    ${isEstimate(r) ? `<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">The figures are Claude's estimate from the ingredients.</p>` : ""}
    <div class="sr-field"><label for="re-ings">Ingredients, one a line</label><textarea class="sr-textarea h-longtext" id="re-ings">${lines(r.ingredients)}</textarea></div>
    <div class="sr-field"><label for="re-steps">Method, one step a line</label><textarea class="sr-textarea h-longtext" id="re-steps">${lines(r.steps)}</textarea></div>
    <p class="sr-error" role="alert" hidden></p><div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Not now</button><button class="sr-btn sr-btn-primary" type="submit">Save recipe</button></div>
    ${r.id ? `<button type="button" class="sr-btn sr-btn-quiet h-forget" id="re-forget">Delete this recipe</button>` : ""}</form>`);
  const form = sheet.querySelector("#re"), v = (id) => form.querySelector(id).value;
  form.querySelector(focus === "steps" ? "#re-steps" : "#re-name").focus(); if (!focus) sheet.scrollTop = 0;
  form.querySelector("#re-forget")?.addEventListener("click", () => openRecipeDelete(r));
  form.addEventListener("submit", (e) => { e.preventDefault(); busy(form, async () => {
    const n = (id) => v(id).trim().replace(",", "."), split = (id) => v(id).split("\n").map((x) => x.trim()).filter(Boolean);
    for (const [id, words] of [["#re-serv", "Serves"], ["#re-kcal", "kcal"], ["#re-fat", "Fat"]]) if (n(id) && !(Number(n(id)) >= 0)) throw new Error(`${words} as a number, like 4.`);
    const per = { ...p }, own = n("#re-kcal") !== num0(p.kcal) || n("#re-fat") !== num0(p.fat);
    for (const [id, k] of [["#re-kcal", "kcal"], ["#re-fat", "fat"]]) if (n(id)) per[k] = Number(n(id)); else delete per[k];
    // Figures he typed himself are his, not an estimate.
    const body = { name: v("#re-name").trim(), servings: n("#re-serv") || null, per_serving: per, ingredients: split("#re-ings"), steps: split("#re-steps"), estimated: isEstimate(r) && !own };
    const { recipe: saved } = r.id ? await send("PUT", `/recipes/${r.id}`, body) : await send("POST", "/recipes", body);
    if (r.id) { delete cooks[r.id]; putBack(saved); closeSheet(); toast("Saved."); render(); } else savedRecipe(saved, `Saved ${plainName(saved.name)}.`);
  }); });
}

// --- Trends: weeks of moving and meditation, nights asleep, days of stress and food ---
const trends = { range: store.getItem("health.range") || "4w", food: null, foodFrom: null, error: null };
async function loadTrendFood(from) {
  if ((trends.foodFrom && trends.foodFrom <= from) || trends.asked === from) return;
  trends.asked = from; // once per range, so a failure doesn't ask again on every render
  try { trends.food = (await send("GET", `/food/days?from=${from}`)).days; trends.foodFrom = from; trends.error = null; }
  catch (x) { trends.error = x.message; }
  if (currentTab() === "trends") render();
}

// One bar chart, one series, one axis. Bars over a limit are amber and the count is said in words.
const chartSize = () => (mac.matches ? { W: 540, H: 170 } : { W: 326, H: 120 });
const PAD_L = 34, PAD_B = 18;
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
function barPath(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  const base = y + h;
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}
// kind "bar" (from the floor), "dot", "range" (p.lo to p.hi) or "line" (broken at gaps).
// min lifts the floor off 0 (resting heart lives between 50 and 70); grid draws faint lines.
function chart({ id, points, max, min = 0, limit, unit, kind = "bar", labels, grid = [], limitLabel }) {
  const { W, H } = chartSize();
  const vals = points.flatMap((p) => [p.value, p.hi]).filter((v) => v != null);
  const top = Math.max(max ?? 0, limit ?? 0, ...vals) || 1;
  const yOf = (v) => (H - PAD_B) - (((v - min) / ((top - min) || 1)) * (H - PAD_B - 6));
  const step = (W - PAD_L) / points.length, gap = Math.min(4, Math.max(2, step * 0.25)), bw = Math.max(1.5, step - gap);
  const cx = (i) => PAD_L + i * step + step / 2;
  const marks = points.map((p, i) => {
    const x = PAD_L + i * step + gap / 2, tip = esc(p.tip ?? `${p.label}: ${p.value ?? "—"}`);
    const hit = `<rect class="h-hit" x="${x - gap / 2}" y="0" width="${step}" height="${H - PAD_B}" data-tip="${tip}"></rect>`;
    if (kind === "range") {
      if (p.lo == null || p.hi == null) return hit;
      const y1 = yOf(p.hi), y2 = yOf(p.lo), r = Math.min(3, bw / 2);
      return `<rect class="h-bar" x="${x}" y="${y1}" width="${bw}" height="${Math.max(2, y2 - y1)}" rx="${r}"></rect>${hit}`;
    }
    if (p.value == null) return hit;
    const mark = kind === "dot" || kind === "line"
      ? `<circle class="h-dot" cx="${cx(i)}" cy="${yOf(p.value)}" r="${kind === "line" ? 3 : 4}"></circle>`
      : `<path class="h-bar${p.over ? " over" : ""}" d="${barPath(x, yOf(p.value), bw, (H - PAD_B) - yOf(p.value))}"></path>`;
    return `${mark}${hit}`;
  }).join("");
  // Lines join neighbouring days only: a missing day is a gap, never a slope.
  const runs = kind === "line" ? points.reduce((acc, p, i) => {
    if (p.value == null) { acc.push([]); return acc; }
    acc[acc.length - 1].push(`${cx(i)},${yOf(p.value)}`); return acc;
  }, [[]]).filter((r) => r.length > 1).map((r) => `<polyline class="h-line" points="${r.join(" ")}"></polyline>`).join("") : "";
  const gridLines = grid.map((g) => `<line class="h-grid" x1="${PAD_L}" x2="${W}" y1="${yOf(g)}" y2="${yOf(g)}"></line><text class="h-axis" x="${PAD_L - 6}" y="${yOf(g) + 4}" text-anchor="end">${g}</text>`).join("");
  // The limit (or his average) is a tick on the y-axis, so its label never sits on the marks.
  const lim = limit ? `<line class="h-limit" x1="${PAD_L}" x2="${W}" y1="${yOf(limit)}" y2="${yOf(limit)}"></line><text class="h-axis h-axis-lim" x="${PAD_L - 6}" y="${yOf(limit) + 4}" text-anchor="end">${esc(limitLabel ?? Math.round(limit).toLocaleString("en-GB"))}</text>` : "";
  const showTop = (!limit || Math.abs(yOf(top) - yOf(limit)) > 12) && !grid.includes(top);
  const showMin = !limit || Math.abs(yOf(min) - yOf(limit)) > 12;
  const xl = (labels ?? []).map(([i, t]) => `<text class="h-axis" x="${cx(i)}" y="${H - 4}" text-anchor="middle">${esc(t)}</text>`).join("");
  return `<svg class="h-chart" id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(points.length + " points; tap a day for its figure")}">
    ${gridLines}<line class="h-base" x1="${PAD_L}" x2="${W}" y1="${H - PAD_B}" y2="${H - PAD_B}"></line>
    ${showTop ? `<text class="h-axis" x="${PAD_L - 6}" y="${yOf(top) + 4}" text-anchor="end">${esc(Math.round(top).toLocaleString("en-GB"))}</text>` : ""}
    ${showMin ? `<text class="h-axis" x="${PAD_L - 6}" y="${H - PAD_B + 4}" text-anchor="end">${esc(Math.round(min).toLocaleString("en-GB"))}</text>` : ""}${lim}${runs}${marks}${xl}</svg>
    <p class="h-readout" data-for="${id}" aria-live="polite">&nbsp;</p>`;
}
const edgeLabels = (pts, fmt) => pts.length ? [[0, fmt(pts[0])], [Math.floor((pts.length - 1) / 2), fmt(pts[Math.floor((pts.length - 1) / 2)])], [pts.length - 1, fmt(pts[pts.length - 1])]] : [];
function table(head, rows, name = "Show as a table") {
  return `<details class="h-table"><summary>${name}</summary><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></details>`;
}

function trendsView() {
  const to = state.today, from = rangeFrom(to, trends.range);
  loadTrendFood(from);
  const weeks = weekly(state.days, from, to);
  const wk = (w) => `w/c ${shortDay(w.week)}`;
  const swims = weeks.reduce((a, w) => a + w.swims, 0), classes = weeks.reduce((a, w) => a + w.classes, 0);
  const seg = `<div class="sr-seg" role="group" aria-label="Range">${RANGES.map((r) => `<button type="button" data-range="${r.id}" aria-pressed="${r.id === trends.range}">${r.label}</button>`).join("")}</div>`;
  const moving = `<section class="sr-panel"><div class="sr-panel-head"><span>Moving, minutes a week</span></div>
    <p class="h-sum">${swims} swim${swims === 1 ? "" : "s"}, ${classes} class${classes === 1 ? "" : "es"}</p>
    ${chart({ id: "c-move", points: weeks.map((w) => ({ value: w.days ? w.active_minutes : null, tip: `${wk(w)}: ${w.active_minutes} min · ${plural(w.swims, "swim")}, ${plural(w.classes, "class", "classes")}` })), unit: "min", labels: edgeLabels(weeks, wk) })}
    ${table(["Week", "Minutes", "Swims", "Classes"], weeks.map((w) => [shortDay(w.week), w.active_minutes, w.swims, w.classes]))}</section>`;
  const sitting = `<section class="sr-panel"><div class="sr-panel-head"><span>Meditation, minutes a week</span>${weeks.some((w) => w.meditation_minutes) ? "" : `<span class="h-muted">none in this range</span>`}</div>
    ${chart({ id: "c-sit", points: weeks.map((w) => ({ value: w.days ? w.meditation_minutes : null, tip: `${wk(w)}: ${w.meditation_minutes} min` })), unit: "min", labels: edgeLabels(weeks, wk) })}
    ${table(["Week", "Minutes"], weeks.map((w) => [shortDay(w.week), w.meditation_minutes]))}</section>`;
  // Garmin's stress score: minutes medium or high a day (v1.18).
  const sh = stressHistory("c-stress", from, to);
  const stressPanel = sh.average ? `<section class="sr-panel"><div class="sr-panel-head"><span>Garmin stress score</span><span class="h-muted">${sh.average}</span></div><p class="h-gauge-note">${sh.histTitle}</p>${sh.hist}</section>` : "";
  // The watch: Body Battery's low to high, resting heart rate and HRV as lines against his average.
  const wRows = Object.entries(state.wellness ?? {}).map(([date, x]) => ({ date, ...x }));
  const wDaily = (key) => daily(wRows, key, from, to);
  const bLo = wDaily("battery_low"), bHi = wDaily("battery_high");
  const bDays = bHi.filter((p, i) => p.value != null && bLo[i].value != null);
  const bAvgHi = summary(bHi).average;
  const batteryPanel = bDays.length ? `<section class="sr-panel"><div class="sr-panel-head"><span>Garmin Body Battery score, low to high</span><span class="h-muted">highs average ${Math.round(bAvgHi)}</span></div>
    ${chart({ id: "c-battery", kind: "range", max: 100, grid: [50], points: bHi.map((p, i) => ({ hi: p.value, lo: bLo[i].value, tip: `${shortDay(p.date)}: ${p.value == null || bLo[i].value == null ? "no reading" : `${bLo[i].value} to ${p.value}`}` })), labels: edgeLabels(bHi, (p) => shortDay(p.date)) })}
    ${table(["Day", "Low", "High"], bHi.map((p, i) => [p, bLo[i]]).filter(([h, l]) => h.value != null || l.value != null).map(([h, l]) => [shortDay(h.date), l.value, h.value]))}</section>` : "";
  const linePanel = (s, label, unit, id, pad) => {
    const sum = summary(s);
    if (!sum.days) return "";
    const vs = s.map((p) => p.value).filter((v) => v != null);
    const lo = Math.max(0, Math.floor((Math.min(...vs) - pad) / 5) * 5), hi = Math.ceil((Math.max(...vs) + pad) / 5) * 5;
    const avg = Math.round(sum.average);
    return `<section class="sr-panel"><div class="sr-panel-head"><span>${label}</span><span class="h-muted">average ${avg}${unit}</span></div>
      ${chart({ id, kind: "line", min: lo, max: hi, limit: sum.days > 1 ? avg : null, points: s.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value == null ? "no reading" : p.value + unit}` })), labels: edgeLabels(s, (p) => shortDay(p.date)) })}
      ${table(["Day", label], s.filter((p) => p.value != null).map((p) => [shortDay(p.date), p.value + unit]))}</section>`;
  };
  // Intensity minutes a week (v1.10), against Garmin's goal. Reaching it is good: no amber.
  const imWeeks = weeks.map((w) => ({ week: w.week, ...(weekIntensity(state.wellness, addDays(w.week, 6) > to ? to : addDays(w.week, 6)) ?? {}) }));
  const imGoal = imWeeks.findLast((w) => w.goal)?.goal ?? 150;
  const intensityPanel = imWeeks.some((w) => w.total != null) ? `<section class="sr-panel"><div class="sr-panel-head"><span>Intensity minutes, a week</span><span class="h-muted">goal ${imGoal}</span></div>
    ${chart({ id: "c-intensity", limit: imGoal, points: imWeeks.map((w) => ({ value: w.total ?? null, tip: `${wk(w)}: ${w.total == null ? "no readings" : `${w.total} of ${w.goal}`}` })), labels: edgeLabels(imWeeks, wk) })}
    ${table(["Week", "Minutes"], imWeeks.filter((w) => w.total != null).map((w) => [shortDay(w.week), w.total]))}</section>` : "";
  const restingPanel = linePanel(restingSeries(from, to), "Resting heart rate", " bpm", "c-resting", 5);
  const hrvPanel = linePanel(wDaily("hrv"), "HRV, overnight", " ms", "c-hrv", 10);
  const asleepPanel = linePanel(wDaily("sleep_hr"), "Heart rate asleep", " bpm", "c-asleep", 5);
  // Garmin's fitness age against his own (v1.20). It moves slowly, so the direction is what to read.
  const fa = wDaily("fitness_age"), faNow = fa.findLast((p) => p.value != null), own = wDaily("own_age").findLast((p) => p.value != null)?.value ?? null;
  const agePanel = faNow ? `<section class="sr-panel"><div class="sr-panel-head"><span>Garmin fitness age, estimate</span>${own != null ? `<span class="h-muted">your age ${Math.floor(own)}</span>` : ""}</div><div class="h-figline"><span><b class="h-big">${Math.floor(faNow.value)}</b> years</span></div>
    ${chart({ id: "c-age", kind: "line", min: Math.floor(Math.min(own ?? 999, ...fa.map((p) => p.value ?? 999))) - 1, max: Math.ceil(Math.max(own ?? 0, ...fa.map((p) => p.value ?? 0))) + 1, limit: own != null ? Math.floor(own) : null, points: fa.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value ?? "no estimate"}` })), labels: edgeLabels(fa, (p) => shortDay(p.date)) })}
    ${made("your age, resting heart rate, BMI and vigorous exercise, by Garmin's own sum. Read the direction, not the number.")}
    ${table(["Day", "Fitness age"], fa.filter((p) => p.value != null).map((p) => [shortDay(p.date), p.value]))}</section>` : "";
  // HRV on the mornings after each activity (v1.20): only once there are enough nights both ways.
  const na = nightAfter(hrvNight, state.days, state.workouts, from, to);
  const afterPanel = na.some((x) => x.after.nights + x.other.nights) ? `<section class="sr-panel h-after"><div class="sr-panel-head"><span>HRV the night after</span><span class="h-muted">average, ms</span></div>
    <table class="h-times"><thead><tr><th><span class="sr-visually-hidden">Activity</span></th><th scope="col">After it</th><th scope="col">Other nights</th></tr></thead><tbody>${na.map((x) => `<tr><th scope="row">${x.name}</th>${x.ready ? `<td><b>${x.after.average}</b> <small>${x.after.nights} nights</small></td><td>${x.other.average} <small>${x.other.nights} nights</small></td>` : `<td colspan="2"><small>${x.after.nights < NIGHTS_NEEDED ? `${x.after.nights} of ${NIGHTS_NEEDED} nights after it` : `${x.other.nights} of ${NIGHTS_NEEDED} nights without it`}</small></td>`}</tr>`).join("")}</tbody></table>
    ${made("your HRV and your Journal. Nights that went together, which doesn't say one caused the other.")}</section>` : "";
  const t = calorieTarget(state.profile, state.today), limits = dayLimits(t?.target, state.profile?.weight_kg);
  const foodChart = (key, label, limit, unit, id) => {
    if (!trends.food) return `<section class="sr-panel"><div class="sr-panel-head"><span>${label}</span></div>${trends.error ? `<p class="sr-error">${esc(trends.error)}</p>` : `<div class="sr-skel" style="height:${chartSize().H}px;border-radius:var(--r-sm)"></div>`}</section>`;
    const s = daily(trends.food, key, from, to), sum = summary(s), over = daysOver(s, limit);
    return `<section class="sr-panel"><div class="sr-panel-head"><span>${label}, a day</span><span class="h-muted">${sum.days ? `average ${Math.round(sum.average).toLocaleString("en-GB")} ${unit}` : "nothing logged yet"}</span></div>
      ${over ? `<p class="h-sum" data-state="over">${over} day${over === 1 ? "" : "s"} over ${limit.toLocaleString("en-GB")} ${unit}</p>` : ""}
      ${chart({ id, limit, unit, points: s.map((p) => ({ value: p.value, over: limit && p.value > limit, tip: `${shortDay(p.date)}: ${p.value == null ? "nothing logged" : `${Math.round(p.value).toLocaleString("en-GB")} ${unit}`}` })), labels: edgeLabels(s, (p) => shortDay(p.date)) })}
      ${table(["Day", label], s.filter((p) => p.value != null).map((p) => [shortDay(p.date), Math.round(p.value)]))}</section>`;
  };
  const st = stepSeries(from, to), stSum = summary(st);
  const stepsPanel = `<section class="sr-panel"><div class="sr-panel-head"><span>Steps, a day</span><span class="h-muted">${stSum.days ? `average ${Math.round(stSum.average).toLocaleString("en-GB")}` : "none yet"}</span></div>
    ${stSum.days ? chart({ id: "c-steps", points: st.map((p) => ({ value: p.value, tip: `${shortDay(p.date)}: ${p.value == null ? "no count" : p.value.toLocaleString("en-GB") + " steps"}` })), labels: edgeLabels(st, (p) => shortDay(p.date)) }) + table(["Day", "Steps"], st.filter((p) => p.value != null).map((p) => [shortDay(p.date), p.value.toLocaleString("en-GB")]))
      : `<p class="sr-help" style="margin:0">Steps come from your phone through Murmur. <a class="h-link" href="#settings">Set it up in Settings</a>.</p>`}</section>`;
  const ns = daily(Object.entries(state.sleeps ?? {}).map(([date, x]) => ({ date, minutes: x.minutes })), "minutes", from, to), nSum = summary(ns);
  const nightsPanel = nSum.days ? `<section class="sr-panel"><div class="sr-panel-head"><span>Hours asleep, estimate</span><span class="h-muted">average ${hoursText(Math.round(nSum.average))}</span></div>
    ${chart({ id: "c-nights", points: ns.map((p) => ({ value: p.value == null ? null : p.value / 60, tip: `${shortDay(p.date)}: ${p.value == null ? "no record" : hoursText(p.value)}` })), labels: edgeLabels(ns, (p) => shortDay(p.date)) })}
    ${table(["Day", "Asleep"], ns.filter((p) => p.value != null).map((p) => [shortDay(p.date), hoursText(p.value)]))}</section>` : "";
  return `<header class="sr-appbar"><h1>Trends</h1>${seg}</header><div class="h-body h-trends">${moving}${intensityPanel}${stepsPanel}${sitting}${nightsPanel}${batteryPanel}${restingPanel}${asleepPanel}${hrvPanel}${afterPanel}${agePanel}${stressPanel}${foodChart("kcal", "Calories", t?.target, "kcal", "c-kcal")}${foodChart("fat", "Fat", limits.fat.value, "g", "c-fat")}</div>`;
}

function wireTrends() {
  $app.querySelectorAll("[data-range]").forEach((b) => b.addEventListener("click", () => { trends.range = b.dataset.range; store.setItem("health.range", trends.range); render(); }));
  wireBarCharts();
}
// Tap a bar, dot or day on a chart over days for its figure. Day charts (.h-daychart) have their own.
function wireBarCharts(root = $app) {
  root.querySelectorAll(".h-chart:not(.h-daychart)").forEach((svg) => {
    const out = root.querySelector(`.h-readout[data-for="${svg.id}"]`);
    if (!out) return;
    const show = (e) => { const tip = e.target.closest?.(".h-hit")?.dataset.tip; if (tip) { out.textContent = tip; svg.querySelectorAll(".h-hit").forEach((h) => h.classList.toggle("on", h === e.target)); } };
    svg.addEventListener("pointerover", show); svg.addEventListener("click", show);
  });
}

// --- Settings ---
function settingsView() {
  const p = state.profile || {};
  const sel = (id, label, opts, v) => `<div class="sr-field"><label for="${id}">${label}</label><select class="sr-select" id="${id}"><option value="">—</option>${opts.map(([val, l]) => `<option value="${val}" ${String(v ?? "") === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
  const num = (id, label, v, help = "") => `<div class="sr-field"><label for="${id}">${label}</label><input class="sr-input" id="${id}" inputmode="decimal" value="${v ?? ""}">${help ? `<span class="sr-help">${help}</span>` : ""}</div>`;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => [i + 1, m]);
  return `<header class="sr-appbar"><h1>Settings</h1></header><form class="h-body h-set" id="settings">
    <section class="sr-panel"><div class="sr-panel-head"><span>You</span></div>
      ${sel("s-sex", "Body (for the calorie sum)", [["male", "Male"], ["female", "Female"]], p.sex)}
      <div class="h-two">${num("s-by", "Year born", p.birth_year)}${sel("s-bm", "Month", months, p.birth_month)}</div>
      <div class="h-two">${num("s-h", "Height, cm", p.height_cm)}${num("s-w", "Weight, kg", p.weight_kg)}</div>
      ${sel("s-act", "How active", ACTIVITY.map((a) => [a.id, a.label]), p.activity)}
      ${sel("s-goal", "Goal", GOALS.map((g) => [g.id, g.label + (g.change ? ` (${g.change > 0 ? "+" : "−"}${Math.abs(g.change)} kcal)` : "")]), p.goal)}
    </section>
    <section class="sr-panel"><div class="sr-panel-head"><span>Daily calorie target</span></div>
      <div class="h-target" id="s-out">—</div>
      ${num("s-own", "Or set your own, kcal", p.own_target, "Leave empty to use the estimate.")}
      <p class="sr-help">An estimate (Mifflin–St Jeor), never below what your body burns at rest.</p>
    </section>
    <section class="sr-panel"><div class="sr-panel-head"><span>Daily rings</span></div>
      <p class="sr-help" style="margin:0 0 var(--s3)">Eat follows your calorie target. Move counts the minutes of your stretches, walks, swims and classes, or your steps, and closes when either goal is reached. Still counts meditation.</p>
      <div class="h-two">${num("s-move", "Move, minutes a day", p.move_goal ?? GOAL_DEFAULTS.move)}${num("s-steps", "Move, steps a day", p.steps_goal ?? GOAL_DEFAULTS.steps)}</div>
      <div class="h-two">${num("s-still", "Still, minutes a day", p.still_goal ?? GOAL_DEFAULTS.still)}</div>
    </section>
    <section class="sr-panel"><div class="sr-panel-head"><span>Steps, workouts and sleep from your phone and watch</span></div>
      <p class="sr-help" style="margin:0 0 var(--s3)">Android keeps these in Health Connect, which only an app can read. Garmin Connect and iFit write to it; Murmur reads your daily steps, workouts and nights, and sends them here. Each workout becomes a line in that day's Journal and counts towards Move. On the phone, with Murmur installed, tap this once, then allow Steps, Exercise and Sleep in its Settings.</p>
      ${lastSteps()}
      <a class="sr-btn sr-btn-secondary" id="s-drive" href="#settings">Send key to Murmur</a>
    </section>
    <p class="sr-error" id="s-error" hidden></p>
    <div class="h-actions"><a class="sr-btn sr-btn-quiet" href="#today">Cancel</a><button class="sr-btn sr-btn-primary" type="submit">Save</button></div>
  </form>`;
}
function lastSteps() {
  const last = Object.keys(state.steps ?? {}).sort().pop();
  return `<p class="sr-help" style="margin:0 0 var(--s3)">${last ? `Last count: ${esc(formatDate(last))}, ${state.steps[last].toLocaleString("en-GB")} steps.` : "No steps have arrived yet."}</p>`;
}
function readSettings() {
  const v = (id) => document.getElementById(id)?.value ?? "";
  const n = (id) => (v(id) === "" ? null : Number(v(id)));
  return { sex: v("s-sex") || null, birth_year: n("s-by"), birth_month: n("s-bm"), height_cm: n("s-h"), weight_kg: n("s-w"), activity: v("s-act") || null, goal: v("s-goal") || null, own_target: n("s-own"), move_goal: n("s-move"), steps_goal: n("s-steps"), still_goal: n("s-still") };
}
function showTarget() {
  const t = calorieTarget(readSettings(), state.today);
  const out = document.getElementById("s-out");
  if (out) out.innerHTML = t ? `${t.target.toLocaleString("en-GB")}<small> kcal a day</small>` : `—<small> fill in the figures above</small>`;
}

// --- the log sheet ---
const sheet = document.getElementById("sheet"), scrim = document.getElementById("scrim"), add = document.getElementById("add");
let sheetKind = "swim";
function openSheet(pre = {}) {
  sheetKind = pre.kind || sheetKind;
  sheet.classList.remove("h-big");
  const day = state.days[state.index];
  const date = pre.date || (day && day.date <= state.today ? day.date : state.today);
  const kinds = ["swim", "class", "meditation", "walk", "stretch", "run", "work"];
  sheet.innerHTML = `${sheetHead("Log something")}
   <form id="log">
    <div class="h-kinds" role="group" aria-label="What">${kinds.map((k) => `<button type="button" class="sr-btn sr-btn-secondary" data-kind="${k}" aria-pressed="${k === sheetKind}">${KIND_NAMES[k]}</button>`).join("")}</div>
    <div class="h-two"><div class="sr-field"><label for="l-date">Day</label><input class="sr-input" type="date" id="l-date" value="${date}" max="${state.today}"></div>
    <div class="sr-field"><label for="l-min">Minutes</label><input class="sr-input" id="l-min" inputmode="numeric" value="${pre.minutes ?? ""}"></div></div>
    <div class="sr-field" data-for="swim"><label for="l-place">Where</label><select class="sr-select" id="l-place">${PLACES.map((p) => `<option>${p}</option>`).join("")}</select></div>
    <div class="sr-field" data-for="class"><label for="l-class">Kind of class</label><select class="sr-select" id="l-class">${CLASS_TYPES.map((c) => `<option>${c}</option>`).join("")}</select></div>
    <div class="sr-field" data-for="work"><label for="l-work">What you did</label><input class="sr-input" id="l-work" placeholder="e.g. renovating, gardening"><span class="sr-help">A day on your feet counts towards Move. Leave out long breaks.</span></div>
    <div class="sr-field" data-for="meditation"><label for="l-teacher">Teacher or recording</label><input class="sr-input" id="l-teacher"></div>
    <div class="sr-field"><label for="l-felt">How it felt</label><textarea class="sr-textarea" id="l-felt" rows="2"></textarea><span class="sr-help">Goes into that day's Journal, under Health.</span></div>
    <p class="sr-error" id="l-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button><button class="sr-btn sr-btn-primary" type="submit">Log it</button></div>
   </form>`;
  const show = () => sheet.querySelectorAll("[data-for]").forEach((el) => { el.hidden = el.dataset.for !== sheetKind; });
  show();
  sheet.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
    sheetKind = b.dataset.kind; sheet.querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-pressed", x === b)); show();
  }));
  sheet.querySelector("#sheet-close").addEventListener("click", () => closeSheet());
  sheet.querySelector(".h-sheetx").addEventListener("click", () => closeSheet());
  sheet.querySelector("#log").addEventListener("submit", submitLog);
  sheet.hidden = scrim.hidden = false;
  sheet.querySelector(`[data-kind="${sheetKind}"]`).focus();
}
function closeSheet() { addMeal = null; stopCamera(); sheet.hidden = scrim.hidden = true; sheet.classList.remove("h-big"); add.focus(); }

async function submitLog(e) {
  e.preventDefault();
  const err = sheet.querySelector("#l-error"), btn = e.submitter || sheet.querySelector('[type="submit"]');
  const v = (id) => sheet.querySelector(id).value.trim();
  const minutes = v("#l-min");
  if (minutes && !/^\d{1,3}$/.test(minutes)) { err.textContent = "Minutes as a number, like 10."; err.hidden = false; return; }
  const place = sheetKind === "swim" && v("#l-place") !== "Somewhere else" ? v("#l-place") : null;
  const what = sheetKind === "class" ? "iFit " + v("#l-class").toLowerCase() : sheetKind === "meditation" ? v("#l-teacher") : sheetKind === "work" ? v("#l-work") || null : null;
  btn.setAttribute("aria-busy", "true"); err.hidden = true;
  try {
    const date = v("#l-date");
    await send("POST", "/log", { date, kind: sheetKind, minutes: minutes ? Number(minutes) : null, place, what, felt: v("#l-felt") || null });
    if (sheetKind === "class") store.removeItem("health.class");
    closeSheet();
    toast(`Logged, and added to ${formatDate(date).split(" ")[0]}'s Journal.`);
    await load();
  } catch (x) { err.textContent = x.message; err.hidden = false; }
  finally { btn.removeAttribute("aria-busy"); }
}

// --- render and wire up ---
function currentTab() { return (location.hash.slice(1) || "today").split("&")[0]; }
// Phones keep the page alive for days, so "today" is checked whenever the page is drawn or
// comes back to the front. Left open overnight, it used to stay on yesterday: Food said
// Thursday was today, and adding for the real today counted as a plan for tomorrow.
function rollDay() {
  const now = localToday();
  if (now <= state.today) return false;
  const was = state.today;
  state.today = now; state.index = 0;
  if (food.date == null || food.date === was) { food.date = now; food.log = []; loadFood(now); }
  load();
  return true;
}
function render() {
  rollDay();
  const tab = (currentTab() === "habits" && !state.habits) || (currentTab() === "stretch" && !stretching()) ? "today" : currentTab();
  document.querySelector('[data-tab="habits"]').hidden = !state.habits;
  document.querySelectorAll(".sr-tab").forEach((a) => a.dataset.tab === (["recipes", "cook"].includes(tab) ? "food" : tab === "activity" ? "moves" : tab === "stretch" ? "habits" : tab) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (state.days.length && state.days[0].date < state.today && !state.error) state.days = [todayStub(), ...state.days];
  // Something else finishing loading mustn't start his video again.
  if (tab === "stretch" && stretchKey() && $app.querySelector(".h-stretch")?.dataset.stretch === stretchKey()) return;
  const typing = document.activeElement?.id === "f-words" ? document.activeElement.selectionStart : null;
  $app.innerHTML = tab === "moves" ? movesView()
    : tab === "activity" ? activityView()
    : tab === "habits" ? habitsView()
    : tab === "stretch" ? stretchView()
    : tab === "food" ? foodView()
    : tab === "recipes" ? recipesView()
    : tab === "cook" ? cookPage()
    : tab === "settings" ? settingsView()
    : tab === "trends" ? trendsView()
    : todayView();
  wireFood();
  if (typing != null) { const w = document.getElementById("f-words"); w?.focus({ preventScroll: true }); w?.setSelectionRange(typing, typing); }
  document.body.classList.toggle("h-onfood", tab === "food");
  document.body.classList.toggle("h-onrecipe", tab === "recipes" && !!recipeById(hashId()));
  wireRecipes();
  wireMoves();
  wireActivity();
  wireHabits();
  wireStretches();
  wireTrends();
  wireDayCharts();
  wireCards();
  $app.querySelectorAll("[data-workout]").forEach((b) => b.addEventListener("click", () => openWorkout(state.days[state.index].date, b.dataset.workout)));
  $app.querySelectorAll("[data-meeting]").forEach((b) => b.addEventListener("click", () => openMeeting(state.days[state.index].date, b.dataset.meeting)));
  document.getElementById("newer")?.addEventListener("click", () => { state.index = Math.max(0, state.index - 1); render(); });
  document.getElementById("older")?.addEventListener("click", () => { state.index = Math.min(state.days.length - 1, state.index + 1); render(); });
  $app.querySelectorAll(".h-week a[data-date]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); state.index = state.days.findIndex((d) => d.date === a.dataset.date); render();
  }));
  // The key goes to Murmur (the Drive app, renamed) on this phone by an app link; it never leaves the phone this way.
  document.getElementById("s-drive")?.addEventListener("click", (e) => {
    e.preventDefault();
    const key = store.getItem("health.key");
    if (!key) { toast("Connect this device first."); return; }
    if (!/Android/i.test(navigator.userAgent)) { toast("Do this on the phone, in Chrome."); return; }
    location.href = "drivemode://health?k=" + encodeURIComponent(key);
  });
  const form = document.getElementById("settings");
  if (form) {
    showTarget();
    form.addEventListener("input", showTarget);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = document.getElementById("s-error"), btn = e.submitter;
      btn?.setAttribute("aria-busy", "true");
      try {
        const { profile } = await send("PUT", "/settings", { profile: { ...state.profile, ...readSettings() } });
        state.profile = profile; toast("Settings saved."); location.hash = "#food";
      } catch (x) { err.textContent = x.message; err.hidden = false; }
      finally { btn?.removeAttribute("aria-busy"); }
    });
  }
  document.getElementById("class-start")?.addEventListener("click", () => {
    store.setItem("health.class", JSON.stringify({ start: Date.now() }));
    render();
    if (/Android/i.test(navigator.userAgent)) location.href = IFIT_APP;
    else window.open(IFIT_WEB, "_blank", "noopener");
  });
  document.getElementById("class-cancel")?.addEventListener("click", () => { store.removeItem("health.class"); render(); });
  document.getElementById("class-done")?.addEventListener("click", () => {
    const run = JSON.parse(store.getItem("health.class") || "null");
    openSheet({ kind: "class", minutes: run ? Math.max(1, Math.round((Date.now() - run.start) / 60000)) : "", date: state.today });
  });
}

add.addEventListener("click", () => (["food", "recipes"].includes(currentTab()) ? openAdd() : openSheet()));
scrim.addEventListener("click", closeSheet);
document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (!sheet.hidden) closeSheet(); else document.getElementById("act-back")?.click(); });
document.addEventListener("keydown", (e) => {
  if (sheet.hidden && e.target === document.body && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    state.index = Math.max(0, Math.min(state.days.length - 1, state.index + (e.key === "ArrowLeft" ? 1 : -1))); render();
  }
});
// Back from an iFit class in another tab: bring Moves up with the timer.
document.addEventListener("visibilitychange", () => {
  keepAwake(); // the phone drops the "stay on" when the page is hidden
  if (document.visibilityState === "visible" && rollDay()) render();
  if (document.visibilityState === "visible" && store.getItem("health.class")) { if (location.hash !== "#moves") location.hash = "#moves"; else render(); }
});
// Back (Android's back button, or the browser's) changes the page: close any open sheet first,
// or it stays on screen over the new page.
window.addEventListener("hashchange", (e) => { if (!sheet.hidden) { addMeal = null; stopCamera(); sheet.hidden = scrim.hidden = true; }
  // On a phone an activity opens at its top, and going back returns to where Moves was.
  // Opened again after the last one: from the first stretch, with nothing marked.
  if (/#stretch$/.test(e.newURL) && stretching() && !stretchKey()) going = null;
  if (/#stretch(&video)?$|#(recipes|cook)&/.test(e.newURL)) setTimeout(() => window.scrollTo(0, 0));
  const opened = /#moves&/.test(e.newURL), left = /#moves&/.test(e.oldURL);
  if (opened && !left) moves.top = window.scrollY;
  const act = /#activity&/.test(e.newURL), actLeft = /#activity&/.test(e.oldURL);
  render();
  if (act) { window.scrollTo(0, 0); $app.querySelector("h1")?.focus({ preventScroll: true }); return; }
  if (actLeft) { window.scrollTo(0, actFrom?.top ?? 0); actFrom = null; return; }
  if (!mac.matches && opened) window.scrollTo(0, 0); else if (!mac.matches && left && /#moves$/.test(e.newURL)) window.scrollTo(0, moves.top); });

// The page checks for a new version every time it comes to the front, and reloads once
// when one takes over, so an update shows without closing the app twice.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !reloaded && sheet.hidden) { reloaded = true; location.reload(); } });
}
render();
load();
