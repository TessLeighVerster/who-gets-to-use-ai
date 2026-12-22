/* "Drop me in": you become a random person alive today. Every country's chance is its real share of the population of the 62 countries
   on the globe, so most drops land where most people live. Dropping again skips places already seen in this visit. */
import { DATA } from "./model.js";
import { state, view } from "./state.js";
import { deg } from "./util.js";
import { track } from "./analytics.js";

const KEY = "dropsSeen", TOTAL = DATA.countries.reduce((s, c) => s + c.population, 0);
let seen; try { seen = new Set(JSON.parse(sessionStorage.getItem(KEY) || "[]")); } catch (_) { seen = new Set(); }
export function pickCountry(rnd = Math.random()){
  let pool = DATA.countries.filter(c => !seen.has(c.iso)); if (!pool.length){ seen.clear(); pool = DATA.countries; }
  let x = rnd * pool.reduce((s, c) => s + c.population, 0);
  for (const c of pool){ x -= c.population; if (x < 0) return c; }
  return pool[pool.length - 1];
}
/* "1 in N people on this globe live here", N rounded to two figures */
export function oddsOf(c){ const n = TOTAL / c.population, p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.round(n/p)*p; }

const SPIN = 1900, ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3)/2;
let run = null;
export const dropping = () => !!run;
export function startDrop(select, still, forced, first){
  if (run) return;
  track(seen.size ? "drop-again" : "drop");
  const c = forced || pickCountry(); seen.add(c.iso); try { sessionStorage.setItem(KEY, JSON.stringify([...seen])); } catch (_) {}
  if (state.selected || state.selectedDC) select(null, true);
  document.body.classList.add("dropping");
  let d = -c.lon*deg - view.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  run = { c, t0: performance.now(), y0: view.yaw, dy: d - Math.PI*2, p0: view.pitch, p1: Math.max(-0.6, Math.min(0.9, c.lat*deg*0.6)), select, still, spin: first ? 3400 : SPIN };   // the first drop turns slower, so there is time to read the note
}
/* once per frame, before the camera eases: turns the whole globe once and a bit, then hands over to the normal fly-to */
export function stepDrop(now, dragging){
  if (!run) return;
  const r = run, k = r.still || dragging ? 1 : Math.min(1, (now - r.t0)/r.spin);
  view.lastInteract = now; view.yawVel = view.pitchVel = 0; view.flying = false; view.tDist = view.maxDist;
  if (k < 1){ view.yaw = view.tYaw = r.y0 + r.dy*ease(k); view.pitch = view.tPitch = r.p0 + (r.p1 - r.p0)*ease(k); return; }
  run = null; document.body.classList.remove("dropping", "arriving");
  state.drop = r.c; r.select(r.c);
}
