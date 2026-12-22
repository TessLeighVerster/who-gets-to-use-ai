/* URL state: ?country={iso}, ?tab={usage|spend|access|key}, ?layer={power|data|dataShare}, ?voices={access|safety|society|answers}. ?explore=1 (the full data view). Read once on load
   (js/main.js), written on change with history.replaceState so the address bar is always a deep link. Other
   parameters (intro, panel, quality …) are left as they are; defaults are removed rather than written. */
const DEFAULTS = { country: null, explore: null, tab: "usage", layer: "none", voices: null };
export function readUrlState(){
  const p = new URLSearchParams(location.search);
  return { country: (p.get("country") || "").toUpperCase() || null, tab: p.get("tab"), layer: p.get("layer"), voices: p.get("voices"), explore: p.has("explore") };
}
export function writeUrlState(patch){
  const p = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(patch)){ if (v == null || v === DEFAULTS[k]) p.delete(k); else p.set(k, v); }
  const q = p.toString(), url = location.pathname + (q ? "?" + q : "") + location.hash;
  if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", url);
}
