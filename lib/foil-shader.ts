/**
 * foil-shader: the GLSL for the procedural iridescent band that closes the
 * homepage (components/primitives/AmbientFoil.tsx, used by home/CtaSection).
 * It replaces /assets/videos/home/footer-ambient.mp4 — a 9 MB clip that came
 * off the giga.ai asset mirror with the rest of the replica kit — with the same
 * look generated on the GPU. Same band, same veil above it, no download.
 *
 * The look is "poured foil": a domain-warped flow field (fbm of fbm, the Inigo
 * Quilez warp) whose HUE rides the warp, so colour flows with the liquid
 * instead of sliding across it. One ridged pass on top puts specular filaments
 * along the flow, which is what reads as metal leaf rather than a blurred
 * photograph. Fully saturated on purpose: the CtaSection veil (white → white/72
 * → white) takes most of the chroma back out, and a pastel shader under that
 * veil disappears.
 *
 * There is no u_fade here, unlike the ocean. This band sits on paper-white, so
 * a fade multiplied into the colour would materialize OUT OF BLACK. The canvas
 * cross-fades over the painted CSS bed instead (.foil-band__canvas opacity).
 *
 * Single source of truth for BOTH the React renderer (lib/foil-paint.ts) AND
 * the tuning harness (scripts/foil-preview.mjs), which extracts each template
 * literal with a ^-anchored regex (the two exports must stay at column 0, one
 * per line) and DON'T put backticks in the GLSL.
 *
 * Self-contained (its own snoise/hash12 + full-screen triangle) so tuning the
 * foil never has to touch ocean-shader.ts or the orb.
 */

// Full-screen triangle from gl_VertexID, no vertex buffers (an empty VAO must be bound).
// Array form (not bit-ops) so it compiles on software WebGL (swiftshader, the preview
// harness) as well as real GPUs. Verts (-1,-1)(3,-1)(-1,3) over-cover; the rest is clipped.
export const FOIL_VERT = `#version 300 es
void main() {
  vec2 verts[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  gl_Position = vec4(verts[gl_VertexID], 0.0, 1.0);
}`;

// Single-pass iridescent flow. Two warp passes, one spectrum lookup, one sheen
// pass, one slow breath, dither. Octave counts are deliberately small (fbm2 for
// the warp, fbm4 only where detail shows) — the band is 320px tall under a
// heavy veil, so a fifth octave costs frames and shows nobody anything.
export const FOIL_FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  u_res;
uniform float u_time;
uniform float u_aspect;

vec3 permute(vec3 x){ return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                     -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Two octaves everywhere, deliberately. Deeper fbm here does not read as detail,
// it reads as lace: every extra octave adds another hue crossing, and the field
// turns into psychedelic marble instead of poured metal. Fine texture is added
// at the end on BRIGHTNESS only, where it cannot break the colour fields up.
float fbm2(vec2 p){
  return snoise(p) * 0.62 + snoise(p * 2.03 + 11.7) * 0.31;
}

// The palette, as a cyclic six-stop ramp. A plain cosine spectrum was the first
// try and it looked like a default: an even rainbow spends most of its length in
// the greens, and the band came out pond-coloured. These six stops are read off
// the clip this replaces, whose per-second mean swings between rgb(228,35,98)
// and rgb(206,255,242) and never goes anywhere dark. Crimson and magenta get two
// stops between them, green only one, which is the weighting the reference has.
// The stops are DEEP, not bright, and that is counter-intuitive on a white page.
// The veil composites roughly 0.72 white over 0.28 of this colour, so what a
// visitor sees carries about a quarter of whatever chroma is here. A stop with a
// lifted floor — periwinkle at (0.42, 0.55, 0.98) was the worst offender — has
// its own white baked in, and then gets 72% more of it. Dropping each floor
// toward zero is what buys visible saturation through the veil.
const vec3 STOP0 = vec3(0.98, 0.04, 0.28);   // crimson
const vec3 STOP1 = vec3(1.00, 0.52, 0.06);   // gold
const vec3 STOP2 = vec3(0.58, 0.98, 0.10);   // lime
const vec3 STOP3 = vec3(0.02, 0.92, 0.92);   // cyan
const vec3 STOP4 = vec3(0.24, 0.36, 1.00);   // periwinkle
const vec3 STOP5 = vec3(1.00, 0.14, 0.92);   // magenta

vec3 ramp(float x){
  vec3 stops[6] = vec3[6](STOP0, STOP1, STOP2, STOP3, STOP4, STOP5);
  float s = fract(x) * 6.0;
  int i = int(floor(s));
  // smoothstep, not the raw fraction: a linear blend leaves a visible crease at
  // every stop once the veil flattens the contrast.
  return mix(stops[i], stops[(i + 1) % 6], smoothstep(0.0, 1.0, fract(s)));
}

void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  float t = u_time;

  // Aspect-corrected field. The band is a wide letterbox (about 4.5:1 at desktop
  // width), so scaling x by the aspect keeps the forms round instead of
  // smearing them into vertical stripes.
  //
  // 0.30 is very low, and that is the whole trick. The clip this replaces is a
  // 1080 square dropped into a 320px band with object-fit: cover, so the page
  // shows a 240px slice of it blown up: one or two colossal sweeps across the
  // full width, never a field of forms. Matching that meant dropping the
  // frequency about fivefold from what looked right in isolation. Each warp pass
  // also multiplies the APPARENT frequency, so a field that reads well before
  // the warp comes out as a wall of small blobs after it.
  vec2 p = vec2(uv.x * u_aspect, uv.y) * 0.30;

  // Domain warp, ANISOTROPIC: the displacement is scaled up on x and down on y,
  // so the forms are drawn out into long horizontal strokes. An isotropic warp
  // of the same strength swirls instead, and swirl reads as marble. The two axes
  // run on opposite time signs so the field shears against itself and never
  // drifts across as one sheet.
  const vec2 WARP1 = vec2(0.55, 0.11);
  const vec2 WARP2 = vec2(0.65, 0.12);
  vec2 q = vec2(fbm2(p + t * 0.045),
                fbm2(p + vec2(5.2, 1.3) - t * 0.036));
  vec2 r = vec2(fbm2(p + WARP1 * q + vec2(1.7, 9.2) + t * 0.058),
                fbm2(p + WARP1 * q + vec2(8.3, 2.8) - t * 0.047));
  float f = fbm2(p + WARP2 * r);

  // Push the field toward its own extremes before it picks a colour. Noise piles
  // up around zero, so feeding it in raw parks most of the band on ONE stop and
  // the rest reads as a tint of it. The 0.7 power pulls the mass out to the ends,
  // which is what puts a cyan field and a crimson field in the same frame.
  float fe = sign(f) * pow(abs(f), 0.70);

  // Colour rides the warp (fe and r), so a colour boundary is a fold in the
  // liquid. The gains are small on purpose: they walk about half the ramp across
  // the whole band, which gives three or four broad fields. Raise them and the
  // band cycles the ramp several times over and goes to tie-dye. The tiny t term
  // keeps the whole thing slowly turning, so a long look never settles.
  float h = 0.50 + 0.30 * fe + 0.16 * r.x + 0.05 * q.y + t * 0.006;
  vec3 col = ramp(h);

  // Chroma lift: the palette alone lands near pastel, and the foil wants full
  // saturation precisely because the veil above takes most of it back out.
  //
  // THIS AND THE BLOWOUT BELOW ARE THE VIBRANCY KNOBS. To make the band richer,
  // raise this and lower the blowout; to calm it, do the reverse. They were 1.20
  // and 0.40 on the first pass, then 1.42 and 0.26, then 1.70 and 0.10 (owner,
  // twice, 2026-07-25: "a bit more vibrant", "more vibrant"). The stop floors
  // above came down on the same pass — past about 1.5 the lift alone starts to
  // clamp channels and posterize the gradients, so deepening the palette does
  // the work the lift cannot. Keep app/globals.css .foil-band__bed in step, or
  // the fallback and the fade-in read washed out against the shader.
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = clamp(mix(vec3(lum), col, 1.70), 0.0, 1.0);

  // Blowout: broad regions washing to white. The reference clip is mostly pale —
  // whole stretches of the band are white with only a blush of colour in them,
  // and a shader that stays evenly saturated across the full width reads as
  // candy next to it. Low frequency and its own drift, so the pale areas move
  // independently of the colour fields.
  float pale = smoothstep(0.10, 0.90, fbm2(p * 0.85 + vec2(3.3, 1.1) - t * 0.031) * 0.5 + 0.5);
  col = mix(col, vec3(1.0), pale * 0.10);

  // Sheen: long specular strokes along the flow. Ridged noise (1 - |n|) peaks
  // where the field crosses zero, warmed toward gold, riding the same warp as
  // the colour so a highlight sits ON a fold instead of cutting across it. This
  // runs at a higher frequency than the colour on purpose: the bright hairline
  // curves drawn across a broad pale field are the reference's signature, and
  // they are the one fine detail the veil does not erase.
  // A high power is what keeps these sparse. At 6 the ridges thicken and tangle,
  // and a pale band crossed by a dozen wandering threads reads as worms.
  float sh = pow(clamp(1.0 - abs(fbm2(p * 2.2 + WARP2 * r + vec2(0.0, t * 0.025))), 0.0, 1.0), 8.0);
  col += vec3(1.00, 0.94, 0.78) * sh * 0.32;

  // Silk: fine grain on BRIGHTNESS only. This is the one place detail belongs —
  // it gives the surface a woven tooth without adding a single hue crossing.
  // Screen-referenced rather than field-referenced, so it stays fine grain no
  // matter how low the field frequency goes. Weak and fine: at 5% and 9 cycles
  // it stopped reading as tooth and started reading as blotches on the pale
  // stretches, where the eye has nothing else to look at.
  col *= 0.978 + 0.025 * snoise(vec2(uv.x * u_aspect, uv.y) * 14.0);

  // One slow breath over the whole band, so the light level is never static.
  col *= 0.95 + 0.09 * snoise(vec2(uv.x * u_aspect, uv.y) * 0.5 + vec2(t * 0.02, -t * 0.017));

  col += (hash12(gl_FragCoord.xy + fract(t)) - 0.5) * (1.6 / 255.0);    // dither

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
