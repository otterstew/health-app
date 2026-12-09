// Health v0.3: day cards from the Open Brain Journal, logging back into it, and food.
import { dayTitle, formatDate, shortDate, rollAround, morningRows } from "./lib/view.js";
import { ACTIVITY, GOALS, calorieTarget } from "./lib/target.js";
import { NUTRIENTS, MEALS, forGrams, forServings, addUp, dayLimits, status, leaves, amountText, byMeal, mealFor } from "./lib/food.js";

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

let state = { days: [], photos: {}, totals: null, profile: {}, today: localToday(), index: 0, error: null, loading: true };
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
    state = { ...state, ...body, loading: false, error: null, index: Math.min(state.index, Math.max(0, body.days.length - 1)) };
    store.setItem("health.cache", JSON.stringify({ days: body.days, totals: body.totals, profile: body.profile }));
  } catch (e) {
    state = { ...state, loading: false, error: e.code || "offline" };
  }
  render();
}

function hero(day) {
  const p = day.photos.find((x) => state.photos[x]);
  const act = day.activities[0];
  const place = act?.place
    ? `<button class="sr-place" ${act.source === "words" ? 'data-state="guess"' : ""} aria-label="Place: ${esc(act.place)}">◉ ${esc(act.place)}</button>`
    : act?.source === "words"
      ? `<button class="sr-place" data-state="guess">◉ A swim, from your words</button>` : "";
  const nav = `<div class="h-nav"><button id="newer" aria-label="Next day" ${state.index === 0 ? "disabled" : ""}>‹</button><button id="older" aria-label="Day before" ${state.index >= state.days.length - 1 ? "disabled" : ""}>›</button></div>`;
  if (!p && !day.photos.length) {
    return `<header class="sr-hero sr-hero-empty" style="position:relative">${nav}<div style="text-align:center;padding:var(--s8) var(--s4)"><div class="sr-hero-date" style="color:var(--ink-2)">${esc(formatDate(day.date))}</div><h1 class="sr-display" style="font-size:var(--t-2xl);margin:var(--s1) 0 var(--s2);color:var(--ink)">${esc(dayTitle(day))}</h1><p style="margin:0">No photo this morning</p></div></header>`;
  }
  const img = p ? `<img src="${esc(state.photos[p])}" alt="Morning photo, ${esc(formatDate(day.date))}">` : "";
  return `<header class="sr-hero">${img}${nav}<div class="sr-hero-text"><div class="sr-hero-date">${esc(formatDate(day.date))}</div><h1 class="sr-hero-title">${esc(dayTitle(day))}</h1>${place}</div></header>`;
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
  const m = day.meditation;
  const stats = `<div class="sr-stats">${stat(m?.minutes, " min", "Meditation")}${stat(day.sleep, "/10", "Sleep")}${stat(day.stress, "/10", "Stress")}</div>`;
  const more = day.activities.slice(1).map((a) => `<li class="sr-row"><div class="sr-row-main">${esc(cap(a.kind))}<div class="sr-row-sub">${esc(a.place || a.what || "")}</div></div><span class="sr-row-end">${a.minutes ?? "—"} min</span></li>`).join("");
  const rows = morningRows(day.morning);
  const morning = rows.length ? `<section class="sr-panel" aria-label="The morning"><div class="sr-panel-head"><span>The morning</span></div><dl class="h-morning">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>` : "";
  const roll = rollAround(state.days, state.index, 7).map((d) => {
    const p = d && d.photos.find((x) => state.photos[x]);
    if (!d) return `<a class="none" aria-hidden="true" tabindex="-1"></a>`;
    const style = p ? ` style="background-image:url('${esc(state.photos[p])}')"` : "";
    return `<a href="#today" data-date="${d.date}" class="${p || d.photos.length ? "" : "none"}"${style} ${d === day ? 'aria-current="date"' : ""} aria-label="${esc(formatDate(d.date))}">${p ? "" : `<span class="h-roll-day">${Number(d.date.slice(8))}</span>`}</a>`;
  }).join("");
  const t = state.totals;
  const totals = t ? `<section class="sr-panel"><div class="sr-panel-head"><span>Since ${esc(shortDate(TOTALS_FROM))}</span><span style="color:var(--ink-2);font-weight:400">from your Journal</span></div><div class="h-totals">${stat(t.swims, "", "Swims")}${stat(t.saunas, "", "Saunas")}${stat(t.meditations, "", "Meditations")}${stat(t.meditation_minutes, " min", "Sitting")}</div></section>` : "";
  return `${hero(day)}<div class="h-body">${offline}${checkIn(day)}${felt}${stats}${more ? `<ul class="sr-list">${more}</ul>` : ""}<nav class="sr-roll" aria-label="Recent mornings">${roll}</nav>${morning}${totals}<p><a class="sr-btn sr-btn-quiet" href="#settings">Settings</a></p></div>`;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const KIND_NAMES = { swim: "Swim", sauna: "Sauna", class: "Class", meditation: "Meditation", walk: "Walk", run: "Run", other: "Exercise" };
const CLASS_TYPES = ["Strength", "Cardio", "Yoga", "Stretch", "HIIT", "Walking", "Other"];
const PLACES = ["Havre des Pas pool", "The sea", "Somewhere else"];
const PELOTON = "https://members.onepeloton.com/classes";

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

// --- morning check-in: sleep and stress, for today, until answered ---
function scoreSelect(id, label) {
  const opts = Array.from({ length: 11 }, (_, i) => `<option value="${i}">${i}</option>`).join("");
  return `<div class="sr-field"><label for="${id}">${label}</label><select class="sr-select" id="${id}"><option value="">—</option>${opts}</select></div>`;
}
function checkIn(day) {
  if (day.date !== state.today || (day.sleep != null && day.stress != null)) return "";
  return `<form class="sr-panel" id="checkin"><div class="sr-panel-head"><span>This morning</span></div>
    <div class="h-two">${day.sleep == null ? scoreSelect("ci-sleep", "Sleep, 0 to 10") : ""}${day.stress == null ? scoreSelect("ci-stress", "Stress, 0 to 10") : ""}</div>
    <p class="sr-error" id="ci-error" hidden></p>
    <div class="h-actions"><button class="sr-btn sr-btn-primary" type="submit">Save</button></div></form>`;
}
function todayStub() {
  // No Journal entry yet today: show a card for today so the check-in and logging have a home.
  return { date: state.today, journal_id: null, morning: null, photos: [], activities: [], meditation: null, sleep: null, stress: null, felt: null };
}

// --- Moves: every activity, and the Peloton class timer ---
function movesView() {
  const run = JSON.parse(store.getItem("health.class") || "null");
  const mins = run ? Math.max(1, Math.round((Date.now() - run.start) / 60000)) : 0;
  const timer = run
    ? `<section class="sr-panel"><div class="sr-panel-head"><span>Peloton class</span><span>${mins} min so far</span></div>
        <p class="sr-help" style="margin:0 0 var(--s3)">Started at ${new Date(run.start).toTimeString().slice(0, 5)}. Log it when you finish.</p>
        <div class="h-actions"><button class="sr-btn sr-btn-quiet" id="class-cancel" type="button">Cancel</button><button class="sr-btn sr-btn-primary" id="class-done" type="button">Finished: log it</button></div></section>`
    : `<section class="sr-panel"><div class="sr-panel-head"><span>Classes</span></div>
        <p class="sr-help" style="margin:0 0 var(--s3)">Opens Peloton in a new tab and starts a timer here. Come back when you finish and log it.</p>
        <button class="sr-btn sr-btn-primary" id="class-start" type="button">Start a Peloton class</button></section>`;
  const rows = state.days.flatMap((d) => [
    ...d.activities.map((a) => ({ d, name: a.kind === "class" && a.what ? `Class · ${a.what}` : KIND_NAMES[a.kind] ?? "Exercise", sub: a.place || (a.source === "words" ? "From your words" : ""), mins: a.minutes })),
    ...(d.meditation ? [{ d, name: "Meditation", sub: d.meditation.teacher || "", mins: d.meditation.minutes }] : []),
  ]).slice(0, 60);
  const list = rows.length
    ? `<ul class="sr-list">${rows.map((r) => `<li class="sr-row"><div class="sr-row-main">${esc(r.name)}<div class="sr-row-sub">${esc(shortDate(r.d.date))}${r.sub ? " · " + esc(r.sub) : ""}</div></div><span class="sr-row-end">${r.mins ?? "—"}${r.mins ? " min" : ""}</span></li>`).join("")}</ul>`
    : `<div class="sr-panel sr-empty"><div class="sr-display">Nothing logged yet</div>Tap + to log a swim, sauna, class or meditation.</div>`;
  return `<header class="sr-appbar"><h1>Moves</h1></header><div class="h-body">${timer}${list}</div>`;
}

// --- Food: the day's food against the target, scanning, searching, recipes ---
const food = { date: null, log: [], recent: [], recipes: [], loading: false, error: null };
const kcalText = (n) => (n == null ? "—" : Math.round(n).toLocaleString("en-GB"));
const g = (n) => (n == null ? "—" : `${Math.round(n * 10) / 10} g`);

async function loadFood(date = food.date || state.today) {
  food.date = date; food.loading = true;
  try { Object.assign(food, await send("GET", `/food?date=${date}`), { loading: false, error: null }); }
  catch (x) { food.loading = false; food.error = x.message; }
  if (["food", "recipes"].includes(currentTab())) render();
}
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
    return `<div ${st === "over" ? 'data-state="over"' : ""}><dt>${n.label}</dt><dd>${v == null ? "—" : `${Math.round(v * 10) / 10}`}<small> ${l?.kind === "aim" ? "aim" : "of"} ${l?.value ?? "—"} ${n.unit}</small></dd></div>`;
  }).join("")}</dl>`;
}

function foodView() {
  if (food.date == null) { food.date = state.today; loadFood(); }
  const t = foodTarget();
  const limits = dayLimits(t?.target, state.profile?.weight_kg);
  const sum = addUp(food.log);
  const left = leaves(sum.kcal, 0, t?.target);
  const isToday = food.date === state.today;
  const dayNav = `<div class="h-daynav"><button class="sr-btn sr-btn-quiet" id="f-prev" aria-label="Day before">‹</button><span>${isToday ? "Today" : esc(formatDate(food.date))}</span><button class="sr-btn sr-btn-quiet" id="f-next" aria-label="Next day" ${isToday ? "disabled" : ""}>›</button></div>`;
  const top = t
    ? `<section class="sr-panel"><div class="sr-panel-head"><span>Calories</span><a class="h-link" href="#settings">Target ${kcalText(t.target)}</a></div>
        <div class="h-target">${kcalText(sum.kcal ?? 0)}<small> kcal eaten</small></div>${meter(sum.kcal, limits.kcal)}
        <p class="h-left" ${left?.over ? 'data-state="over"' : ""}>${left ? (left.over ? `${kcalText(left.kcal)} kcal over` : `${kcalText(left.kcal)} kcal left`) : ""}</p>
        <div class="h-fatline"><span>Fat ${g(sum.fat ?? 0)} <small>of ${limits.fat.value} g</small></span></div>${meter(sum.fat, limits.fat)}
        ${figuresGrid(sum, limits, ["satfat", "sugar", "salt", "fibre", "protein"])}</section>`
    : `<section class="sr-panel"><div class="sr-panel-head"><span>Your daily target</span></div><p class="sr-help" style="margin:0 0 var(--s3)">Add your height, weight, age and how active you are, and Health works out a target.</p><a class="sr-btn sr-btn-primary" href="#settings">Set up</a></section>`;
  const actions = `<div class="h-foodacts"><button class="sr-btn sr-btn-primary" id="f-scan" type="button">Scan a barcode</button><button class="sr-btn sr-btn-secondary" id="f-find" type="button">Find a food</button><a class="sr-btn sr-btn-secondary" href="#recipes">Recipes</a></div>`;
  const meals = byMeal(food.log).map((m) => `<section><div class="h-mealhead"><span>${m.label}</span><span>${kcalText(m.total.kcal)} kcal</span></div>
     <ul class="sr-list">${m.items.map((i) => `<li class="sr-row"><div class="sr-row-main">${esc(i.name)}<div class="sr-row-sub">${esc(amountText(i))} · fat ${g(i.nutrients.fat)}</div></div><span class="sr-row-end">${kcalText(i.nutrients.kcal)}</span><button class="h-x" data-remove="${i.id}" aria-label="Remove ${esc(i.name)}">×</button></li>`).join("")}</ul></section>`).join("");
  const empty = food.loading && !food.log.length ? `<div class="sr-panel sr-skel" style="height:80px"></div>`
    : food.error ? `<p class="sr-notice" data-tone="fail"><b>Couldn't load food.</b> ${esc(food.error)}</p>`
    : !food.log.length ? `<div class="sr-panel sr-empty"><div class="sr-display">Nothing logged ${isToday ? "yet today" : "that day"}</div>Scan a packet, find a food or pick a recipe. You'll see its calories and fat before you log it.</div>` : "";
  const again = food.recent.length ? `<section><div class="h-mealhead"><span>Eat again</span></div><ul class="sr-list">${food.recent.slice(0, 8).map((f) => `<li class="sr-row"><button class="h-rowbtn" data-food="${f.id}"><div class="sr-row-main">${esc(f.name)}<div class="sr-row-sub">${esc(f.brand || "")}${f.brand ? " · " : ""}${kcalText(f.per100.kcal)} kcal per 100 g</div></div></button></li>`).join("")}</ul></section>` : "";
  return `<header class="sr-appbar"><h1>Food</h1>${dayNav}</header><div class="h-body">${top}${actions}${empty}${meals}${again}</div>`;
}

function recipesView() {
  if (food.date == null) { food.date = state.today; loadFood(); }
  const list = food.recipes.length
    ? `<ul class="sr-list">${food.recipes.map((r) => `<li class="sr-row"><button class="h-rowbtn" data-recipe="${r.id}"><div class="sr-row-main">${esc(r.name)}<div class="sr-row-sub">${r.per_serving?.kcal != null ? `${kcalText(r.per_serving.kcal)} kcal · fat ${g(r.per_serving.fat)} a serving` : "No figures on the page"}${r.source_name ? " · " + esc(r.source_name) : ""}</div></div></button>${r.url ? `<a class="h-x" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="Open ${esc(r.name)}">↗</a>` : ""}</li>`).join("")}</ul>`
    : `<div class="sr-panel sr-empty"><div class="sr-display">No recipes yet</div>Paste a link to a recipe, from RecipeTin Eats or any recipe site, and Health reads its servings and figures.</div>`;
  return `<header class="sr-appbar"><h1>Recipes</h1><a class="sr-btn sr-btn-quiet" href="#food">Food</a></header><div class="h-body">
    <form class="sr-panel" id="r-add"><div class="sr-field"><label for="r-url">Add from a link</label><input class="sr-input" id="r-url" type="url" inputmode="url" placeholder="https://www.recipetineats.com/…" required></div>
    <p class="sr-error" id="r-error" hidden></p><div class="h-actions"><button class="sr-btn sr-btn-primary" type="submit">Add recipe</button></div></form>${list}</div>`;
}

// The sheet, in food modes. Reuses #sheet; the camera is stopped whenever it closes.
let camera = null, scanTimer = null;
function stopCamera() { clearInterval(scanTimer); scanTimer = null; camera?.getTracks().forEach((t) => t.stop()); camera = null; }
function showSheet(html) { sheet.innerHTML = html; sheet.hidden = scrim.hidden = false; sheet.querySelector("#sheet-close")?.addEventListener("click", closeSheet); }
const sheetHead = (title) => `<h2 class="sr-display" id="sheet-title" style="font-size:var(--t-xl);margin:0 0 var(--s3)">${title}</h2>`;

async function openScan() {
  showSheet(`${sheetHead("Scan a barcode")}<div class="h-scan"><video id="s-video" playsinline muted></video><p class="sr-help" id="s-status">Starting the camera…</p></div>
    <form id="s-manual"><div class="sr-field"><label for="s-code">Or type the number under the barcode</label><input class="sr-input" id="s-code" inputmode="numeric" autocomplete="off"></div>
    <p class="sr-error" id="s-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button><button class="sr-btn sr-btn-primary" type="submit">Look it up</button></div></form>`);
  sheet.querySelector("#s-manual").addEventListener("submit", (e) => { e.preventDefault(); lookUp(sheet.querySelector("#s-code").value.trim()); });
  const status = sheet.querySelector("#s-status");
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) { status.textContent = "This browser can't read barcodes with the camera. Type the number instead."; sheet.querySelector("#s-video").hidden = true; return; }
  try {
    const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    const video = sheet.querySelector("#s-video"); video.srcObject = camera; await video.play();
    status.textContent = "Hold the barcode inside the frame.";
    scanTimer = setInterval(async () => {
      try { const [hit] = await detector.detect(video); if (hit?.rawValue) { stopCamera(); lookUp(hit.rawValue); } } catch {}
    }, 300);
  } catch { status.textContent = "The camera is off for this page. Allow it in Chrome, or type the number."; sheet.querySelector("#s-video").hidden = true; }
}

async function lookUp(code) {
  const err = sheet.querySelector("#s-error");
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) { if (err) { err.textContent = "A barcode is 8 or 13 digits."; err.hidden = false; } return; }
  const status = sheet.querySelector("#s-status"); if (status) status.textContent = `Looking up ${code}…`;
  try {
    const { food: f } = await send("GET", `/food/barcode/${code}`);
    if (f) openAmount({ food: f }); else openLabel({ barcode: code, why: "Open Food Facts doesn't know this one. Type it in from the label once and Health keeps it." });
  } catch (x) { if (err) { err.textContent = x.message; err.hidden = false; } }
}

function openFind() {
  showSheet(`${sheetHead("Find a food")}<form id="q-form"><div class="sr-field"><label for="q">Search</label><input class="sr-input" id="q" type="search" autocomplete="off" placeholder="Porridge oats, banana…"></div></form>
    <div id="q-out"></div><p class="sr-error" id="q-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Cancel</button><button type="button" class="sr-btn sr-btn-secondary" id="q-label">Type one from a label</button></div>`);
  const out = sheet.querySelector("#q-out"), input = sheet.querySelector("#q");
  sheet.querySelector("#q-label").addEventListener("click", () => openLabel({ name: input.value.trim() }));
  sheet.querySelector("#q-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = sheet.querySelector("#q-error"); err.hidden = true;
    out.innerHTML = `<div class="sr-panel sr-skel" style="height:120px"></div>`;
    try {
      const { saved, found } = await send("GET", `/food/search?q=${encodeURIComponent(input.value.trim())}`);
      const row = (f, i, src) => `<li class="sr-row"><button class="h-rowbtn" data-pick="${src}:${i}"><div class="sr-row-main">${esc(f.name)}<div class="sr-row-sub">${esc(f.brand || (src === "saved" ? "Saved" : "Open Food Facts"))} · ${kcalText(f.per100.kcal)} kcal, fat ${g(f.per100.fat)} per 100 g</div></div></button></li>`;
      out.innerHTML = saved.length || found.length
        ? `<ul class="sr-list">${saved.map((f, i) => row(f, i, "saved")).join("")}${found.map((f, i) => row(f, i, "found")).join("")}</ul>`
        : `<p class="sr-help">Nothing found. Type it in from the label instead.</p>`;
      out.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", async () => {
        const [src, i] = b.dataset.pick.split(":");
        let f = (src === "saved" ? saved : found)[Number(i)];
        if (!f.id) { b.setAttribute("aria-busy", "true"); try { f = (await send("POST", "/food/foods", f)).food; } catch (x) { err.textContent = x.message; err.hidden = false; return; } }
        openAmount({ food: f });
      }));
    } catch (x) { out.innerHTML = ""; err.textContent = x.message; err.hidden = false; }
  });
  input.focus();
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
function openAmount({ food: f, recipe: r }) {
  const t = foodTarget(), limits = dayLimits(t?.target, state.profile?.weight_kg);
  const eaten = addUp(food.date === state.today ? food.log : []);
  const meal = food.date === state.today ? mealFor(Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Jersey" }).format(new Date()))) : "dinner";
  const amount = f
    ? `<div class="sr-field"><label for="a-g">How much, in grams</label><input class="sr-input" id="a-g" inputmode="decimal" value="${f.serving_g || 100}"></div>
       <div class="h-chips">${f.serving_g ? `<button type="button" class="sr-btn sr-btn-secondary" data-g="${f.serving_g}">A serving, ${Math.round(f.serving_g)} g</button>` : ""}<button type="button" class="sr-btn sr-btn-secondary" data-g="100">100 g</button></div>`
    : `<div class="sr-field"><label for="a-s">Servings${r.servings ? ` (the recipe makes ${r.servings})` : ""}</label><select class="sr-select" id="a-s">${[0.5, 1, 1.5, 2, 3].map((n) => `<option value="${n}" ${n === 1 ? "selected" : ""}>${amountText({ servings: n })}</option>`).join("")}</select></div>`;
  showSheet(`${sheetHead(esc(f ? f.name : r.name))}${f?.brand ? `<p class="sr-help" style="margin-top:calc(-1 * var(--s2))">${esc(f.brand)}</p>` : ""}
    <form id="amt">${amount}<div class="sr-panel h-before" id="a-out"></div>
    <div class="sr-field"><label for="a-meal">Meal</label><select class="sr-select" id="a-meal">${MEALS.map((m) => `<option value="${m.id}" ${m.id === meal ? "selected" : ""}>${m.label}</option>`).join("")}</select></div>
    <p class="sr-error" id="a-error" hidden></p>
    <div class="h-actions"><button type="button" class="sr-btn sr-btn-quiet" id="sheet-close">Not now</button><button class="sr-btn sr-btn-primary" type="submit">Log it</button></div></form>`);
  const out = sheet.querySelector("#a-out");
  const figures = () => f ? forGrams(f.per100, Number(sheet.querySelector("#a-g").value.replace(",", ".")) || 0) : forServings(r.per_serving, Number(sheet.querySelector("#a-s").value));
  const draw = () => {
    const n = figures(), after = addUp([{ nutrients: eaten }, { nutrients: n }]), left = leaves(eaten.kcal, n.kcal, t?.target);
    out.innerHTML = n.kcal == null && n.fat == null ? `<p class="sr-help" style="margin:0">This recipe's page gave no figures.</p>`
      : `<div class="h-bigtwo"><div><div class="h-target">${kcalText(n.kcal)}<small> kcal</small></div></div><div><div class="h-target">${g(n.fat)}<small> fat</small></div></div></div>
         ${left ? `<p class="h-left" ${left.over ? 'data-state="over"' : ""}>${food.date === state.today ? "Today would be " : "That day would be "}${left.over ? `${kcalText(left.kcal)} kcal over` : `${kcalText(left.kcal)} kcal under target`}</p>` : ""}
         <dl class="h-figs">${["satfat", "sugar", "salt", "fibre", "protein"].map((k) => `<div ${status(after[k], limits[k]) === "over" ? 'data-state="over"' : ""}><dt>${NUTRIENTS.find((x) => x.key === k).label}</dt><dd>${g(n[k])}</dd></div>`).join("")}</dl>
         ${["fat", "satfat", "sugar", "salt"].some((k) => status(after[k], limits[k]) === "over") ? `<p class="h-left" data-state="over">Takes ${food.date === state.today ? "today" : "the day"} over on ${["fat", "satfat", "sugar", "salt"].filter((k) => status(after[k], limits[k]) === "over").map((k) => NUTRIENTS.find((x) => x.key === k).label.toLowerCase()).join(", ")}.</p>` : ""}`;
  };
  draw();
  sheet.querySelector("#amt").addEventListener("input", draw);
  sheet.querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", () => { sheet.querySelector("#a-g").value = b.dataset.g; draw(); }));
  sheet.querySelector("#amt").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = sheet.querySelector("#a-error"), btn = e.submitter;
    const body = { date: food.date, meal: sheet.querySelector("#a-meal").value };
    if (f) { body.food_id = f.id; body.grams = Number(sheet.querySelector("#a-g").value.replace(",", ".")); if (!(body.grams > 0)) { err.textContent = "Grams as a number, like 150."; err.hidden = false; return; } }
    else { body.recipe_id = r.id; body.servings = Number(sheet.querySelector("#a-s").value); }
    btn?.setAttribute("aria-busy", "true");
    try { const { item } = await send("POST", "/food/log", body); food.log.push(item); closeSheet(); toast(`Logged ${f ? f.name : r.name}.`); if (currentTab() !== "food") location.hash = "#food"; else render(); loadFood(); }
    catch (x) { err.textContent = x.message; err.hidden = false; btn?.removeAttribute("aria-busy"); }
  });
}

function wireFood() {
  document.getElementById("f-scan")?.addEventListener("click", openScan);
  document.getElementById("f-find")?.addEventListener("click", openFind);
  const shift = (days) => { const d = new Date(food.date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); const iso = d.toISOString().slice(0, 10); if (iso <= state.today) { food.log = []; loadFood(iso); render(); } };
  document.getElementById("f-prev")?.addEventListener("click", () => shift(-1));
  document.getElementById("f-next")?.addEventListener("click", () => shift(1));
  $app.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
    const item = food.log.find((i) => i.id === b.dataset.remove);
    try { await send("DELETE", `/food/log/${item.id}`); food.log = food.log.filter((i) => i !== item); render(); toast(`Removed ${item.name}.`); } catch (x) { toast(x.message); }
  }));
  $app.querySelectorAll("[data-food]").forEach((b) => b.addEventListener("click", () => openAmount({ food: food.recent.find((f) => f.id === b.dataset.food) })));
  $app.querySelectorAll("[data-recipe]").forEach((b) => b.addEventListener("click", () => openAmount({ recipe: food.recipes.find((r) => r.id === b.dataset.recipe) })));
  document.getElementById("r-add")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = document.getElementById("r-error"), btn = e.submitter;
    btn?.setAttribute("aria-busy", "true"); err.hidden = true;
    try { const { recipe } = await send("POST", "/recipes", { url: document.getElementById("r-url").value.trim() }); food.recipes = [recipe, ...food.recipes.filter((r) => r.id !== recipe.id)]; render(); toast(`Saved ${recipe.name}.`); }
    catch (x) { err.textContent = x.message; err.hidden = false; btn?.removeAttribute("aria-busy"); }
  });
}

// --- Settings ---
function settingsView() {
  const p = state.profile || {};
  const sel = (id, label, opts, v) => `<div class="sr-field"><label for="${id}">${label}</label><select class="sr-select" id="${id}"><option value="">—</option>${opts.map(([val, l]) => `<option value="${val}" ${String(v ?? "") === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
  const num = (id, label, v, help = "") => `<div class="sr-field"><label for="${id}">${label}</label><input class="sr-input" id="${id}" inputmode="decimal" value="${v ?? ""}">${help ? `<span class="sr-help">${help}</span>` : ""}</div>`;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => [i + 1, m]);
  return `<header class="sr-appbar"><h1>Settings</h1></header><form class="h-body" id="settings">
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
    <p class="sr-error" id="s-error" hidden></p>
    <div class="h-actions"><a class="sr-btn sr-btn-quiet" href="#today">Cancel</a><button class="sr-btn sr-btn-primary" type="submit">Save</button></div>
  </form>`;
}
function readSettings() {
  const v = (id) => document.getElementById(id)?.value ?? "";
  const n = (id) => (v(id) === "" ? null : Number(v(id)));
  return { sex: v("s-sex") || null, birth_year: n("s-by"), birth_month: n("s-bm"), height_cm: n("s-h"), weight_kg: n("s-w"), activity: v("s-act") || null, goal: v("s-goal") || null, own_target: n("s-own") };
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
  const day = state.days[state.index];
  const date = pre.date || (day && day.date <= state.today ? day.date : state.today);
  const kinds = ["swim", "sauna", "class", "meditation", "walk", "run"];
  sheet.innerHTML = `<h2 class="sr-display" id="sheet-title" style="font-size:var(--t-xl);margin:0 0 var(--s3)">Log something</h2>
   <form id="log">
    <div class="h-kinds" role="group" aria-label="What">${kinds.map((k) => `<button type="button" class="sr-btn sr-btn-secondary" data-kind="${k}" aria-pressed="${k === sheetKind}">${KIND_NAMES[k]}</button>`).join("")}</div>
    <div class="h-two"><div class="sr-field"><label for="l-date">Day</label><input class="sr-input" type="date" id="l-date" value="${date}" max="${state.today}"></div>
    <div class="sr-field"><label for="l-min">Minutes</label><input class="sr-input" id="l-min" inputmode="numeric" value="${pre.minutes ?? ""}"></div></div>
    <div class="sr-field" data-for="swim"><label for="l-place">Where</label><select class="sr-select" id="l-place">${PLACES.map((p) => `<option>${p}</option>`).join("")}</select></div>
    <div class="sr-field" data-for="class"><label for="l-class">Kind of class</label><select class="sr-select" id="l-class">${CLASS_TYPES.map((c) => `<option>${c}</option>`).join("")}</select></div>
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
  sheet.querySelector("#log").addEventListener("submit", submitLog);
  sheet.hidden = scrim.hidden = false;
  sheet.querySelector(`[data-kind="${sheetKind}"]`).focus();
}
function closeSheet() { stopCamera(); sheet.hidden = scrim.hidden = true; add.focus(); }

async function submitLog(e) {
  e.preventDefault();
  const err = sheet.querySelector("#l-error"), btn = e.submitter || sheet.querySelector('[type="submit"]');
  const v = (id) => sheet.querySelector(id).value.trim();
  const minutes = v("#l-min");
  if (minutes && !/^\d{1,3}$/.test(minutes)) { err.textContent = "Minutes as a number, like 10."; err.hidden = false; return; }
  const place = sheetKind === "swim" && v("#l-place") !== "Somewhere else" ? v("#l-place") : null;
  const what = sheetKind === "class" ? "Peloton " + v("#l-class").toLowerCase() : sheetKind === "meditation" ? v("#l-teacher") : null;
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
function render() {
  const tab = currentTab();
  document.querySelectorAll(".sr-tab").forEach((a) => a.dataset.tab === (tab === "recipes" ? "food" : tab) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (state.days.length && state.days[0].date < state.today && !state.error) state.days = [todayStub(), ...state.days];
  $app.innerHTML = tab === "moves" ? movesView()
    : tab === "food" ? foodView()
    : tab === "recipes" ? recipesView()
    : tab === "settings" ? settingsView()
    : tab === "trends" ? `<header class="sr-appbar"><h1>Trends</h1></header><div class="h-body"><div class="sr-panel sr-empty"><div class="sr-display">Coming next</div>Weeks and months of swims, sitting, sleep, stress and calories. Version 0.4.</div></div>`
    : todayView();
  wireFood();
  document.getElementById("newer")?.addEventListener("click", () => { state.index = Math.max(0, state.index - 1); render(); });
  document.getElementById("older")?.addEventListener("click", () => { state.index = Math.min(state.days.length - 1, state.index + 1); render(); });
  $app.querySelectorAll(".sr-roll a[data-date]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); state.index = state.days.findIndex((d) => d.date === a.dataset.date); render();
  }));
  document.getElementById("checkin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = document.getElementById("ci-error"), btn = e.submitter;
    const sleep = document.getElementById("ci-sleep")?.value ?? "", stress = document.getElementById("ci-stress")?.value ?? "";
    if (sleep === "" && stress === "") { err.textContent = "Pick a number for sleep or stress."; err.hidden = false; return; }
    btn?.setAttribute("aria-busy", "true");
    try {
      await send("POST", "/scores", { date: state.today, sleep: sleep === "" ? null : Number(sleep), stress: stress === "" ? null : Number(stress) });
      toast("Saved to today's Journal."); await load();
    } catch (x) { err.textContent = x.message; err.hidden = false; btn?.removeAttribute("aria-busy"); }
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
        const { profile } = await send("PUT", "/settings", { profile: readSettings() });
        state.profile = profile; toast("Settings saved."); location.hash = "#food";
      } catch (x) { err.textContent = x.message; err.hidden = false; }
      finally { btn?.removeAttribute("aria-busy"); }
    });
  }
  document.getElementById("class-start")?.addEventListener("click", () => {
    store.setItem("health.class", JSON.stringify({ start: Date.now() }));
    window.open(PELOTON, "_blank", "noopener"); render();
  });
  document.getElementById("class-cancel")?.addEventListener("click", () => { store.removeItem("health.class"); render(); });
  document.getElementById("class-done")?.addEventListener("click", () => {
    const run = JSON.parse(store.getItem("health.class") || "null");
    openSheet({ kind: "class", minutes: run ? Math.max(1, Math.round((Date.now() - run.start) / 60000)) : "", date: state.today });
  });
}

add.addEventListener("click", () => (["food", "recipes"].includes(currentTab()) ? openFind() : openSheet()));
scrim.addEventListener("click", closeSheet);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });
document.addEventListener("keydown", (e) => {
  if (sheet.hidden && e.target === document.body && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    state.index = Math.max(0, Math.min(state.days.length - 1, state.index + (e.key === "ArrowRight" ? 1 : -1))); render();
  }
});
// Back from a Peloton class in another tab: bring Moves up with the timer.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && store.getItem("health.class")) { if (location.hash !== "#moves") location.hash = "#moves"; else render(); }
});
window.addEventListener("hashchange", render);

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
render();
load();
