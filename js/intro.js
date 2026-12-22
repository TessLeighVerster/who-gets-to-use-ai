/* The intro overlay, wired as early as possible: this module depends only on js/geo.js and data/countryNames.js
   (a few KB), so the overlay is usable long before Three.js, the scene and the full data arrive. Anything that needs
   the scene (opening a country card, focusing search) is queued as `intro.pending` and run by js/main.js once the
   first frame has rendered.

   The overlay does not close by itself. URL switches: ?intro=0 or ?nointro skips the intro, ?intro=1 forces it even if it was seen this session.
   Storage: one sessionStorage flag, "introSeen". No cookies, no network. */
import { detectCountry } from "./geo.js";
import { track } from "./analytics.js";
import * as names from "../data/countryNames.js";
const COUNTRY_NAMES = names.COUNTRY_NAMES, USAGE_INDEX = names.USAGE_INDEX || {};   // tolerate a cached older copy just after a deploy

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const el = $("#intro"), go = $("#introGo");
let done = false, pending = null;
const listeners = [];
export const intro = {
  get pending(){ return pending; },
  take(){ const p = pending; pending = null; return p; },        // main.js takes the queued action once it can act on it
  onAction(fn){ listeners.push(fn); },                           // or subscribes, for actions after the scene is ready
  dismiss, startTimer, countryIso: null
};
function dismiss(action){
  if (done){ if (action) emit(action); return; }
  done = true;
  try { sessionStorage.setItem("introSeen", "1"); } catch (_) {}
  el.classList.add("out"); document.body.classList.remove("intro"); setTimeout(() => el.remove(), 450);
  if (action) emit(action);
}
function emit(action){ pending = action; listeners.forEach(fn => fn()); }
function startTimer(){}
/* the illustration is a chart: tower heights are proportional to the usage index (the tallest is 640 units, base at y 850; Norway is drawn 680 tall and scaled).
   The middle tower carries the visitor's country name and its real height; Norway and DR Congo already have their own towers.
   A country above Norway takes the full height and Norway shrinks to match. */
const ART_BASE = 850, ART_MAX = 640, NORWAY_DRAWN = 680;
function labelMiddleTower(iso){
  if (iso === "NO" || iso === "CD") return;
  const t = $("#introArtMid"), bg = $("#introArtMidBg"); if (!t || !bg) return;
  t.textContent = COUNTRY_NAMES[iso].toUpperCase();
  const v = USAGE_INDEX[iso], no = USAGE_INDEX.NO; if (!v || !no) return;
  const k = ART_MAX/Math.max(v, no), h = Math.max(4, v*k);
  $("#introArtMidTower").setAttribute("transform", `translate(0 ${(ART_BASE - h).toFixed(1)})`);
  $("#introArtMidBody").setAttribute("height", h.toFixed(1));
  let lines = ""; for (let y = 39; y < h - 12; y += 72) lines += `M312 ${y}h76`;
  $("#introArtMidLines").setAttribute("d", lines);
  const r = no*k/NORWAY_DRAWN;
  $("#introArtTall").setAttribute("transform", `translate(0 ${(ART_BASE*(1 - r)).toFixed(1)}) scale(1 ${r.toFixed(4)})`);
  $("#introArtTallTag").setAttribute("transform", `translate(0 ${(NORWAY_DRAWN*(1 - r)).toFixed(1)})`);
  try { const b = t.getBBox(); bg.setAttribute("x", (b.x - 11).toFixed(1)); bg.setAttribute("width", (b.width + 22).toFixed(1)); } catch (_) {}
}   // no auto-dismiss: the overlay stays until the visitor picks a country, explores, or presses Escape

const from = COUNTRY_NAMES[(params.get("from") || "").toUpperCase()];                  // a friend's shared drop: ?from=ET
const seen = (() => { try { return sessionStorage.getItem("introSeen") === "1"; } catch (_) { return false; } })();
const skip = params.get("intro") === "0" || params.has("nointro") || params.has("country") || params.has("explore") || params.has("tour") || (params.get("intro") !== "1" && !from && seen);   // a deep link goes straight to its country

// the call to action drops the visitor into a random country; the drawing's middle tower still carries their own
const iso = detectCountry(new Set(Object.keys(COUNTRY_NAMES)));
intro.countryIso = iso; if (iso) labelMiddleTower(iso);
go.addEventListener("click", () => { track("intro-drop"); dismiss({ drop: true }); });
const auto = !skip && params.get("intro") !== "1";                                       // a first visit drops straight in; ?intro=1 shows the welcome box instead
if (from) $("#dropNote b").textContent = `Someone you know landed in ${from}. Your turn.`;
if (from) $("#intro .kicker").textContent = `Someone you know landed in ${from}. Where will you land?`;
$("#introExplore").addEventListener("click", () => { track("intro-explore"); dismiss(); });
el.addEventListener("click", e => { if (e.target === el) dismiss(); });
window.addEventListener("keydown", e => { if (e.key === "Escape") dismiss(); });
go.dataset.ready = "1"; performance.mark("intro-wired");   // tools/intro-perf.mjs reads the mark: the overlay is interactive from here on
if (skip) dismiss();
else if (auto){ document.body.classList.add("arriving"); track("auto-drop"); dismiss({ drop: true, first: true }); }
else document.body.classList.add("intro");

/* Only now start downloading Three.js (a 600 KB global from cdnjs): on a slow connection a preload would compete with
   the few KB this module needs, and the overlay must be usable first. js/main.js awaits threeReady. */
export const THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js";
export const threeReady = new Promise((resolve, reject) => {
  if (window.THREE) return resolve();
  const s = document.createElement("script"); s.src = THREE_URL; s.onload = () => resolve(); s.onerror = () => reject(new Error("Three.js failed to load from " + THREE_URL));
  document.head.appendChild(s);
});
