/* Palette: who makes the models (towers) and who runs the data centres (glowing bricks).
   The hex numbers feed Three.js. styles.css carries the same values as CSS custom properties
   (--c-anthropic … --c-local, --o-aws … --o-other); CSS_TOKENS mirrors the rest of its :root block. */
export const PROVIDERS = ["anthropic","openai","google","meta","mistral","deepseek","local"];
export const PROVIDER_LABEL = {anthropic:"Anthropic",openai:"OpenAI",google:"Google",meta:"Meta",mistral:"Mistral",deepseek:"DeepSeek",local:"Local / other"};
/* Poster palette, picked to read on the cobalt globe and (as outlined swatches) on the cream panel: coral, cream, sky, lilac, a warm
   mid-grey for Local / other; each hue stays distinct from its neighbours. Checked side by side (legend vs tower) and under a deuteranopia simulation: tools/palette-check.mjs. */
export const PROVIDER_COLOR = {anthropic:0xd4694a,openai:0xf4f0e6,google:0x9cc3e0,meta:0xb3a3d6,mistral:0xe5a565,deepseek:0x5cc4ad,local:0xa8a294};
export const OPERATORS = ["aws","microsoft","google","meta","oracle","other"];
export const OPERATOR_LABEL = {aws:"AWS",microsoft:"Microsoft",google:"Google",meta:"Meta",oracle:"Oracle",other:"Other"};
export const OPERATOR_COLOR = {aws:0xead09a,microsoft:0xa9c47f,google:0x9cc3e0,meta:0xb3a3d6,oracle:0xe0655a,other:0xe3a9bf};
export const CONTINENT_COLOR = {"North America":"#f4c76b","Europe":"#e8a862","Asia":"#c7a2ff","Oceania":"#7fd6c2","South America":"#8fb8ff","Africa":"#f08a8a"};

/* Mirror of the design tokens declared on :root in styles.css. styles.css is the source of truth; this copy is for
   scripts that draw with the same colours (canvas, SVG) without reading computed styles. Keep the two in step. */
export const CSS_TOKENS = {
  bg:"#4f6a9f", panel:"#f4f0e6", line:"#d3ccbd", fill:"#e6e0d2", fillStrong:"#22252d",
  text:"#22252d", muted:"#4b4940", accent:"#22252d", accentDim:"rgba(255,255,255,0.10)", panelW:420,
  shadow:"none", ease:"cubic-bezier(.22,.8,.3,1)", cream:"#f4f0e6", yellow:"#ead09a", coral:"#d4694a",
  font:'"Archivo",Helvetica,Arial,sans-serif'
};
