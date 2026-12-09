// Health v0.1: day cards read from the Open Brain Journal. Read-only.
import { dayTitle, formatDate, shortDate, rollAround, morningRows } from "./lib/view.js";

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

let state = { days: [], photos: {}, totals: null, index: 0, error: null, loading: true };
try { const c = JSON.parse(store.getItem("health.cache") || "null"); if (c) state = { ...state, ...c, photos: {}, loading: true }; } catch {}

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
    store.setItem("health.cache", JSON.stringify({ days: body.days, totals: body.totals }));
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
  const stats = `<div class="sr-stats">${stat(m?.minutes, " min", "Meditation")}${stat(day.sleep, "/10", "Sleep")}${day.stress != null ? stat(day.stress, "/10", "Stress") : stat(null, "", "kcal so far")}</div>`;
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
  return `${hero(day)}<div class="h-body">${offline}${felt}${stats}${more ? `<ul class="sr-list">${more}</ul>` : ""}<nav class="sr-roll" aria-label="Recent mornings">${roll}</nav>${morning}${totals}</div>`;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function soonView(title, words) {
  return `<header class="sr-appbar"><h1>${title}</h1></header><div class="h-body"><div class="sr-panel sr-empty"><div class="sr-display">Coming next</div>${words}</div></div>`;
}

function render() {
  const tab = (location.hash.slice(1) || "today").split("&")[0];
  document.querySelectorAll(".sr-tab").forEach((a) => a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  $app.innerHTML = tab === "moves" ? soonView("Moves", "Every swim, sauna and walk in a list, and logging them here. Version 0.2.")
    : tab === "food" ? soonView("Food", "Weigh and log food: scan a barcode, snap a plate or paste a RecipeTin Eats link. Calories, protein, fibre, sugar and salt against your target. Version 0.3.")
    : tab === "trends" ? soonView("Trends", "Weeks and months of swims, sitting, sleep, stress and calories. Version 0.4.")
    : todayView();
  document.getElementById("newer")?.addEventListener("click", () => { state.index = Math.max(0, state.index - 1); render(); });
  document.getElementById("older")?.addEventListener("click", () => { state.index = Math.min(state.days.length - 1, state.index + 1); render(); });
  $app.querySelectorAll(".sr-roll a[data-date]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); state.index = state.days.findIndex((d) => d.date === a.dataset.date); render();
  }));
}

// The add sheet (logging arrives in v0.2).
const sheet = document.getElementById("sheet"), scrim = document.getElementById("scrim"), add = document.getElementById("add");
const open = (o) => { sheet.hidden = scrim.hidden = !o; (o ? document.getElementById("sheet-close") : add).focus(); };
add.addEventListener("click", () => open(true));
scrim.addEventListener("click", () => open(false));
document.getElementById("sheet-close").addEventListener("click", () => open(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) open(false); });
document.addEventListener("keydown", (e) => {
  if (sheet.hidden && e.target === document.body && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    state.index = Math.max(0, Math.min(state.days.length - 1, state.index + (e.key === "ArrowRight" ? 1 : -1))); render();
  }
});
window.addEventListener("hashchange", render);

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
render();
load();
