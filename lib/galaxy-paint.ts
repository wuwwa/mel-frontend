/**
 * galaxy-paint — the deep-space material. SHELVED 2026-07-12, same day it was
 * born ("let's just shelve this idea. remove it but keep the remnants").
 *
 * NOT IMPORTED ANYWHERE — this file ships nothing. It is the kept remnant of the
 * 02 galaxy trial: a second copy of 01 / The voice whose disc was painted as deep
 * space. Where the trial stood when shelved, in three beats:
 *   v1 procedural (fbm nebula + hashed stars) — "not that great"; also: no spin.
 *   v2 (this code) — a real photograph in the disc: public/galaxy-core.jpg, a
 *      1500² crop of Serge Brunier's Milky Way panorama (ESO eso0932a, CC BY 4.0),
 *      band baked diagonal, shader doing only cut/vignette/mood-tint/voice-light/
 *      glints. Rejected on sight of what it was: "is this literally a copy of some
 *      picture? That's not what I want." The asset was deleted with the trial.
 *   v3 (never built) — the agreed direction if revisited: ORIGINAL procedural
 *      material built to the photograph's standard (reference, never copy): warm
 *      golden core, sepia ridged-fbm dust filaments carving the band, granular
 *      band-masked star density ("spilled sugar"), cool sparse outskirts, static
 *      composition, twinkle + voice-light only.
 *
 * TO RESTORE the trial: (1) in components/home/MoodPlayer.tsx re-add
 *   `import { galaxyPaint } from "@/lib/galaxy-paint";` and give MoodPlayer back
 *   its prop — `({ paint = "silk" }: { paint?: "silk" | "galaxy" } = {})` with
 *   `const engine: PaintEngine = paint === "galaxy" ? galaxyPaint : orbPaint;`
 *   (the engine socket + PaintEngine contract are still live in orb-paint.ts);
 *   (2) in app/page.tsx replace the tombstone comment with a duplicate of the 01
 *   section block — SectionMarker no="02", same eyebrow/title/meta — wrapping
 *   `<MoodPlayer paint="galaxy" />`, and renumber CtaSection 02→03;
 *   (3) for THIS v2 code, re-bake the asset (clone geoql/maplibre-gl-starfield,
 *   example/public/milkyway.jpg → rotate −28° about (2048,1024), crop 1500² at
 *   offset (−0.06,−0.04), save public/galaxy-core.jpg q86) — and credit
 *   "ESO/S. Brunier" visibly, it is CC BY 4.0. For v3, replace the texture path
 *   below with the procedural plan above and no asset is needed.
 *
 * Original v2 header follows.
 * ------------------------------------------------------------------------
 *
 *
 * Same PaintEngine contract as orb-paint: MoodPlayer drives it with the identical
 * clock/voice/palette inputs, so the disc keeps every behavior of 01 — reach,
 * greeting, readings, hover-lean — and only the innards change.
 *
 * SECOND PASS (same day, user: "not that great… don't have it spin… take real high
 * quality images"): the interior is now a REAL PHOTOGRAPH, not procedural noise.
 * public/galaxy-core.jpg is a 1500² crop of the galactic-core region of Serge
 * Brunier's 360° Milky Way panorama (ESO eso0932a, CC BY 4.0 — credit
 * "ESO/S. Brunier" somewhere visible if this ships), rotated −28° at bake time so
 * the band runs the diagonal. NOTHING SPINS: composition is fixed in the asset.
 * The shader's job is only what a photo can't do by itself:
 *
 *   • the disc cut + rim seat (fwidth-AA circle over the page's #0f0d0d),
 *   • an abyss vignette so the circle reads as depth, not a sticker,
 *   • MOOD TINT — shadows lean toward the deep shade (c2), the band's midtones
 *     toward the accent (c0), its highlights bloom toward the light tint (c1) —
 *     so idle drift / hover-lean / a committed colour read exactly as in 01,
 *   • VOICE = LIGHT — the glow envelope swells a soft core lantern and lifts the
 *     whole field a little while she speaks; nothing moves faster,
 *   • life without motion — a sparse overlay of twinkling glints clustered where
 *     the image is already bright (reads as the photo's own stars scintillating)
 *     plus the same gentle luminance breath as 01.
 *
 * Until the photo decodes (or if it never arrives) a quiet procedural underlay —
 * abyss + a static star field + the lantern — holds the disc, then the photograph
 * eases in over it. WebGL2 with mipmapped sampling (the 1500² source is minified
 * into the ≤1020² buffer, so it stays clean at every size); 2D fallback draws the
 * same photo through the same vignette/tint moves.
 */

import { type Triple, type PaintEngine, css } from "./orb-paint";
import { asset } from "./assets";

const GALAXY_SRC = "/galaxy-core.jpg";

// ── shared photo loader (module-level: survives context loss, never refetches) ──
let photo: HTMLImageElement | null = null;
let photoReady = false;
function ensurePhoto() {
  if (photo || typeof document === "undefined") return;
  const im = new Image();
  im.decoding = "async";
  im.onload = () => { photoReady = true; };
  im.src = asset(GALAXY_SRC);
  photo = im;
}

type GalaxyGL = {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  tex: WebGLTexture | null;
  uploaded: boolean;
  mix: number; // eased 0→1 once the photo is on the GPU
  u: {
    res: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    level: WebGLUniformLocation | null;
    glow: WebGLUniformLocation | null;
    energy: WebGLUniformLocation | null;
    playing: WebGLUniformLocation | null;
    imgMix: WebGLUniformLocation | null;
    img: WebGLUniformLocation | null;
    c0: WebGLUniformLocation | null;
    c1: WebGLUniformLocation | null;
    c2: WebGLUniformLocation | null;
    c3: WebGLUniformLocation | null;
  };
};

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  u_res;
uniform float u_time;    // slow ambient clock — breath + twinkle only (nothing pans/spins)
uniform float u_level;   // 0..1 live loudness — a faint extra sparkle on the band
uniform float u_glow;    // 0..1 smoothed voice envelope — the core lantern's swell
uniform float u_energy;  // 0..1 mood arousal — twinkle pace only
uniform float u_playing; // eased talking-onset 0..1
uniform float u_imgMix;  // 0 until the photo is on the GPU, eased to 1
uniform sampler2D u_img; // the real sky (public/galaxy-core.jpg, band baked diagonal)
uniform vec3  u_c0;      // anchor → band midtones
uniform vec3  u_c1;      // light tint → highlight bloom + core light
uniform vec3  u_c2;      // deep shade → shadow lean
uniform vec3  u_c3;      // complement → the faintest wash in the dark

#define DISC_R 0.97

float h21(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 h22(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Static star points for the pre-photo underlay + the twinkle glints. Fixed
// positions (NO drift — the sky holds still), gaussian PSFs sized in physical
// pixels, 3×3 cell scan so nothing clips at cell edges.
vec3 starLayer(vec2 q, float cells, float density, float bright, float px, float t, float twk){
  vec2 g = q * cells;
  vec2 id0 = floor(g);
  vec3 acc = vec3(0.0);
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 id = id0 + vec2(float(i), float(j));
    float rnd = h21(id * 1.37 + cells * 0.911);
    if (rnd > density) continue;
    vec2 pos = id + 0.5 + 0.8 * (h22(id + cells) - 0.5);
    vec2 dvec = (g - pos) / cells;
    float r2 = dot(dvec, dvec);
    float hb = h21(id + 2.7);
    float b = pow(hb, 6.0) * bright;
    float sig = px * (0.9 + 1.8 * b);
    float core = exp(-r2 / (2.0 * sig * sig));
    float tw = 1.0 - twk * (0.35 + 0.35 * hb)
             * (0.5 + 0.5 * sin(t * (1.2 + 3.0 * h21(id + 5.1)) + h21(id + 9.3) * 6.2831));
    vec3 tint = mix(vec3(1.0, 0.86, 0.70), vec3(0.68, 0.79, 1.0), h21(id + 4.2));
    acc += mix(tint, vec3(1.0), 0.5) * (0.20 + b) * core * tw;
  }
  return acc;
}

void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (uv - 0.5) * 2.0;
  float d = length(p);
  float dn = d / DISC_R;

  float aa = fwidth(dn);
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0, dn);
  if (disc <= 0.0) { outColor = vec4(0.0); return; }

  float t = u_time;
  float px = 2.0 / min(u_res.x, u_res.y);

  // ── the photograph ───────────────────────────────────────────────────────
  vec3 img = vec3(0.0);
  if (u_imgMix > 0.001) {
    // fixed framing: the disc inscribes the square crop (no pan, no spin, no zoom)
    vec2 tuv = 0.5 + p * 0.5 * 0.985;
    tuv.y = 1.0 - tuv.y;
    img = texture(u_img, tuv).rgb;

    // grade: open the shadows a touch, then expose — voice lifts the light
    img = pow(img, vec3(0.92));
    img *= 1.30 + 0.30 * u_glow + 0.06 * u_playing;

    // mood tint, luma-banded: shadows→deep shade, mids→accent, highs→light tint.
    // Strong enough that the hover-lean and idle drift read; weak enough that the
    // photograph stays an honest sky.
    float l = dot(img, vec3(0.299, 0.587, 0.114));
    img += u_c2 * 0.10 * (1.0 - smoothstep(0.0, 0.35, l));
    float mids = smoothstep(0.05, 0.45, l) * (1.0 - smoothstep(0.60, 0.95, l));
    img = mix(img, img * (0.55 + 1.10 * u_c0), 0.30 * mids);
    img += mix(vec3(1.0), u_c1, 0.60) * 0.10 * smoothstep(0.55, 1.0, l) * (0.30 + 0.70 * u_glow);
    img += u_c3 * 0.020 * (1.0 - smoothstep(0.0, 0.25, l)); // whisper of complement in the dark

    // life without motion: sparse glints clustered where the sky is already
    // bright — they read as the photo's own stars scintillating.
    float glintGate = 0.25 + 0.75 * smoothstep(0.12, 0.5, l);
    img += starLayer(p, 12.0, 0.16, 1.1, px, t * (0.7 + 0.5 * u_energy), 0.9) * 0.5 * glintGate;
    img += starLayer(p + 5.3, 24.0, 0.10, 0.8, px, t * (0.7 + 0.5 * u_energy) + 3.0, 0.9) * 0.35 * glintGate;
    img += 0.06 * u_level * img; // the band itself shimmers faintly with her voice

    // abyss vignette — the rim falls away into depth
    img *= 1.0 - 0.40 * smoothstep(0.60, 1.05, dn);
  }

  // ── quiet procedural underlay (pre-decode / no-photo safety) ─────────────
  vec3 under = vec3(0.0);
  if (u_imgMix < 0.999) {
    vec3 abyss = mix(vec3(0.010, 0.012, 0.026), u_c2 * 0.16, 0.30);
    under = abyss * (1.0 - 0.40 * smoothstep(0.35, 1.0, dn));
    under += starLayer(p, 26.0, 0.45, 0.8, px, t, 0.35) * 0.55;
    under += starLayer(p + 2.2, 13.0, 0.30, 1.2, px, t + 1.7, 0.45) * 0.75;
  }

  vec3 col = mix(under, img, u_imgMix);

  // ── voice = light: the core answers her ──────────────────────────────────
  float lantern = exp(-d * d / 0.16);
  col += mix(vec3(1.0, 0.96, 0.90), u_c1, 0.50) * lantern
       * (0.03 + 0.26 * u_glow + 0.08 * u_playing);

  // the same gentle idle breath as 01
  col *= 0.985 + 0.015 * sin(t * 0.5);

  // soft knee so the core + bright stars bloom instead of clipping flat
  col = col / (1.0 + 0.18 * max(col - 1.0, 0.0));

  // seat the rim onto the base only within the AA feather — no halo, no ring
  float seat = smoothstep(1.0 - 3.0 * aa, 1.0, dn);
  col *= 1.0 - seat;

  // warm near-black base beneath the sky (page bg #0f0d0d → seamless rim)
  vec3 base = vec3(0.059, 0.051, 0.051);
  vec3 outc = base + col;

  // per-pixel dither kills banding in the abyss gradients
  outc += (h21(gl_FragCoord.xy + fract(t)) - 0.5) * (1.5 / 255.0);

  outColor = vec4(clamp(outc, 0.0, 1.0), disc);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    if (typeof console !== "undefined") console.warn("galaxy-paint: shader compile failed:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function buildGL(gl: WebGL2RenderingContext): GalaxyGL | null {
  ensurePhoto(); // start the photo fetch alongside program compile
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const program = gl.createProgram();
  if (!program) { gl.deleteShader(vs); gl.deleteShader(fs); return null; }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (typeof console !== "undefined") console.warn("galaxy-paint: program link failed:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const vao = gl.createVertexArray();
  if (!vao) { gl.deleteProgram(program); return null; }
  const u = (n: string) => gl.getUniformLocation(program, n);
  return {
    gl, program, vao, tex: null, uploaded: false, mix: 0,
    u: {
      res: u("u_res"), time: u("u_time"), level: u("u_level"), glow: u("u_glow"),
      energy: u("u_energy"), playing: u("u_playing"),
      imgMix: u("u_imgMix"), img: u("u_img"),
      c0: u("u_c0"), c1: u("u_c1"), c2: u("u_c2"), c3: u("u_c3"),
    },
  };
}

function deleteGL(s: GalaxyGL) {
  s.gl.deleteProgram(s.program);
  s.gl.deleteVertexArray(s.vao);
  if (s.tex) s.gl.deleteTexture(s.tex);
}

// Upload once the photo has decoded (idempotent; re-runs after context loss
// because a rebuilt state starts with uploaded=false and a fresh texture).
function ensureTexture(s: GalaxyGL): boolean {
  if (s.uploaded) return true;
  if (!photoReady || !photo) return false;
  const { gl } = s;
  const tex = s.tex ?? gl.createTexture();
  if (!tex) return false;
  s.tex = tex;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, photo);
  } catch {
    return false; // decode hiccup — try again next frame
  }
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // anisotropy sharpens the minified band a touch where available
  const ext = gl.getExtension("EXT_texture_filter_anisotropic");
  if (ext) {
    const max = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
    gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, max || 1));
  }
  s.uploaded = true;
  return true;
}

function renderGL(
  s: GalaxyGL, W: number, H: number, t: number, level: number, glow: number,
  energy: number, playEnv: number, pal: Triple[],
) {
  const { gl, program, vao, u } = s;
  if (gl.isContextLost()) return;
  const ready = ensureTexture(s);
  // ease the photo in over ~0.5s of painted frames once it's on the GPU
  s.mix += ((ready ? 1 : 0) - s.mix) * 0.08;
  if (s.mix < 0.002) s.mix = ready ? s.mix : 0;

  gl.disable(gl.SCISSOR_TEST);
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);
  gl.bindVertexArray(vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, s.tex);
  gl.uniform1i(u.img, 0);
  gl.uniform2f(u.res, W, H);
  gl.uniform1f(u.time, t);
  gl.uniform1f(u.level, level);
  gl.uniform1f(u.glow, glow);
  gl.uniform1f(u.energy, energy);
  gl.uniform1f(u.playing, playEnv);
  gl.uniform1f(u.imgMix, s.mix);
  gl.uniform3f(u.c0, pal[0][0], pal[0][1], pal[0][2]);
  gl.uniform3f(u.c1, pal[1][0], pal[1][1], pal[1][2]);
  gl.uniform3f(u.c2, pal[2][0], pal[2][1], pal[2][2]);
  gl.uniform3f(u.c3, pal[3][0], pal[3][1], pal[3][2]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}

/* ------------------------------------------------------------------ *
 *  2D-canvas fallback — the same photo through the same moves         *
 *  (cover-drawn, vignetted, mood-tinted core); seeded stars until it  *
 *  arrives. Still: nothing spins.                                     *
 * ------------------------------------------------------------------ */

function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t2 = Math.imul(a ^ (a >>> 15), 1 | a);
    t2 = (t2 + Math.imul(t2 ^ (t2 >>> 7), 61 | t2)) ^ t2;
    return ((t2 ^ (t2 >>> 14)) >>> 0) / 4294967296;
  };
}

function render2D(
  c: CanvasRenderingContext2D, W: number, H: number, t: number, glow: number,
  energy: number, playEnv: number, pal: Triple[],
) {
  ensurePhoto();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2;
  const R = (Math.min(W, H) / 2) * 0.97;

  c.save();
  c.beginPath();
  c.arc(cx, cy, R, 0, Math.PI * 2);
  c.clip();

  c.fillStyle = "rgb(15, 13, 13)";
  c.fillRect(0, 0, W, H);

  if (photoReady && photo) {
    const s = (R * 2) / 0.985;
    c.drawImage(photo, cx - s / 2, cy - s / 2, s, s);
    // abyss vignette
    const vg = c.createRadialGradient(cx, cy, R * 0.55, cx, cy, R);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(6,6,10,0.55)");
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
    // mood wash — a gentle multiply-ish lean so the hover/commit colour reads
    c.globalCompositeOperation = "overlay";
    c.fillStyle = css(pal[0], 0.16);
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = "source-over";
  } else {
    const ab = c.createRadialGradient(cx, cy, 0, cx, cy, R);
    ab.addColorStop(0, "rgba(10, 12, 26, 1)");
    ab.addColorStop(1, "rgba(6, 6, 12, 1)");
    c.fillStyle = ab;
    c.fillRect(0, 0, W, H);
    const rnd = prng(97);
    for (let i = 0; i < 190; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R;
      const b = Math.pow(rnd(), 5);
      const tw = 0.72 + 0.28 * Math.sin(t * (1.2 + rnd() * 3) + rnd() * 6.28);
      const warm = rnd();
      c.fillStyle = `rgba(${Math.round(200 + warm * 55)}, ${Math.round(205 + warm * 35)}, ${Math.round(235 - warm * 30)}, ${(0.18 + b * 0.8) * tw})`;
      c.beginPath();
      c.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.max(0.4, (0.5 + b * 1.6) * (W / 680)), 0, Math.PI * 2);
      c.fill();
    }
  }

  // the core, answering her voice
  const cg = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.55);
  cg.addColorStop(0, css(pal[1], 0.08 + glow * 0.28 + playEnv * 0.07));
  cg.addColorStop(1, css(pal[1], 0));
  c.fillStyle = cg;
  c.fillRect(0, 0, W, H);

  c.restore();
}

// The engine, in orb-paint's PaintEngine shape — MoodPlayer picks it by name.
export const galaxyPaint: PaintEngine = { buildGL, deleteGL, renderGL, render2D };
