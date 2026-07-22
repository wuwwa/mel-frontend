/**
 * ocean-shader: the GLSL for the procedural dusk ocean behind the homepage hero.
 * Born as the video-free /voices backdrop study (docs/VOICES-PROCEDURAL-OCEAN.md),
 * re-graded 2026-07-03 for the hero and promoted to the front door. Single source
 * of truth for BOTH the React renderer (lib/ocean-paint.ts, used by
 * components/home/HeroOcean.tsx) AND the dev preview harness
 * (scripts/ocean-preview.mjs), which extracts each template literal with a
 * ^-anchored regex (the two exports must stay at column 0, one per line) and
 * DON'T put backticks in the GLSL.
 *
 * Self-contained on purpose (its own snoise/hash12 + full-screen triangle) so
 * tuning the ocean never has to touch orb-paint.ts / the orb.
 */

// Full-screen triangle from gl_VertexID, no vertex buffers (an empty VAO must be bound).
// Array form (not bit-ops) so it compiles on software WebGL (swiftshader, the preview harness)
// as well as real GPUs. Verts (-1,-1)(3,-1)(-1,3) over-cover the viewport; the rest is clipped.
export const OCEAN_VERT = `#version 300 es
void main() {
  vec2 verts[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  gl_Position = vec4(verts[gl_VertexID], 0.0, 1.0);
}`;

// Single-pass dusk ocean, "the surface from below": a warm gold light ceiling
// (low sun on the water) over cool teal water, falling to near-black at the
// floor. Leaning god-rays that warm toward the surface, caustic lacework kept
// to the upper water, sparse marine snow and bokeh, a surface shimmer band,
// and in-shader dither. uv.y is bottom-up (gl_FragCoord): 1 = surface, 0 =
// floor. Unlike the lab version this outputs its FINAL grade (no CSS multiply
// or vignette overlays); the hero's own text scrims sit on top of it.
export const OCEAN_FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  u_res;
uniform float u_time;
uniform float u_aspect;
uniform float u_fade;   // 0..1 master fade-in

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

void main(){
  vec2 uv = gl_FragCoord.xy / u_res;     // 0..1, y-up (1 = surface, 0 = floor)
  float asp = u_aspect;
  float t = u_time;

  // Depth grade, dusk. The floor falls to near-black on purpose: the hero's own
  // bottom fade lands the last stretch on the page background, so the ocean
  // floor IS the page and the section seam disappears.
  vec3 deep = vec3(0.020, 0.028, 0.032);
  vec3 mid  = vec3(0.055, 0.150, 0.180);
  vec3 lit  = vec3(0.135, 0.300, 0.340);
  vec3 col = mix(deep, mid, smoothstep(0.0, 0.55, uv.y));
  col = mix(col, lit, smoothstep(0.52, 1.0, uv.y));
  col += vec3(0.230, 0.185, 0.115) * smoothstep(0.62, 1.0, uv.y);   // gold ceiling: low sun on the surface

  // God-rays: x sheared by depth so the shafts lean as they sink. The tint runs
  // warm gold near the surface and cools as the light reaches down, which is
  // what makes the scene read as dusk instead of noon.
  float sx = uv.x + (1.0 - uv.y) * 0.22;
  float r = pow(max(0.0, (snoise(vec2(sx * 2.2 - 0.07, t * 0.045)) * 0.62
              + snoise(vec2(sx * 5.3 + 7.0, t * 0.068)) * 0.38) * 0.5 + 0.5), 3.6);
  float beam = r + 1.3 * pow(r, 2.5);
  vec3 rayTint = mix(vec3(0.085, 0.135, 0.145), vec3(0.320, 0.245, 0.130), smoothstep(0.15, 1.0, uv.y));
  col += rayTint * beam * smoothstep(-0.10, 1.0, uv.y) * (0.50 + 0.50 * uv.y);

  // Caustics: refraction lacework kept to the upper water (it fades with depth,
  // the physically honest read) so the lower frame stays calm behind the text.
  vec2 q = uv * vec2(3.2 * asp, 2.4);
  float causMask = smoothstep(0.38, 0.92, uv.y);
  float caus = pow(clamp(
      (1.0 - abs(snoise(q + vec2(0.0, t * 0.11)))) *
      (1.0 - abs(snoise(q * 1.7 + vec2(5.0, -t * 0.085)))), 0.0, 1.0), 3.0);
  col += vec3(0.140, 0.155, 0.115) * caus * causMask;
  float fine = pow(clamp(
      (1.0 - abs(snoise(q * 2.6 + vec2(8.0, t * 0.14)))) *
      (1.0 - abs(snoise(q * 4.3 + vec2(1.0, -t * 0.12)))), 0.0, 1.0), 5.0);
  col += vec3(0.115, 0.130, 0.100) * fine * (0.35 + 0.65 * caus) * causMask;

  // Drift-fog: one slow low-freq breath over the whole volume so nothing ever loops or snaps.
  col *= 0.92 + 0.13 * snoise(uv * vec2(1.3 * asp, 1.3) + vec2(t * 0.02, -t * 0.015));

  // Marine snow: 3 parallax depths of cell-hash motes that sink and sway. Sparser
  // than the lab version (on-threshold 0.72 vs 0.55): a presence, not weather.
  float acc = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i), sc = 16.0 + fi * 20.0;
    vec2 g = vec2(uv.x * asp, uv.y) * sc;
    g.y += t * (0.5 + fi * 0.45);
    g.x += sin(t * 0.2 + fi * 2.1) * 0.4;
    vec2 cell = floor(g), f = fract(g);
    vec2 pos = vec2(hash12(cell + fi * 9.1), hash12(cell + fi * 4.7 + 3.0));
    float on = step(0.72, hash12(cell + fi * 13.0));
    acc += smoothstep(0.075, 0.0, length(f - pos)) * on * (0.32 + 0.22 * fi);
  }
  col += vec3(0.56, 0.56, 0.52) * acc * 0.42;

  // Bokeh: a few large soft out-of-focus motes, warmed to catch the dusk light.
  float bok = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i), sc = 5.0 + fi * 3.5;
    vec2 g = vec2(uv.x * asp, uv.y) * sc;
    g.y += t * (0.10 + fi * 0.06); g.x += sin(t * 0.13 + fi) * 0.3;
    vec2 cell = floor(g), f = fract(g);
    float on = step(0.88, hash12(cell + fi * 21.0));
    // pos clamped inside the cell so a blob never crosses its border (a clipped
    // soft blob reads as a faint rectangle edge on a still frame)
    vec2 pos = 0.32 + 0.36 * vec2(hash12(cell + fi * 5.0), hash12(cell + fi * 7.0 + 1.0));
    bok += smoothstep(0.30, 0.0, length(f - pos)) * on * (0.50 - fi * 0.16);
  }
  // Faded out near the floor: a soft blob's cell-clipped edge reads as a faint
  // rectangle against near-black, so bokeh only lives where the water has light.
  col += vec3(0.52, 0.47, 0.34) * bok * 0.20 * smoothstep(0.18, 0.60, uv.y);

  // Surface shimmer: the underside of the surface catching the low sun.
  float surf = smoothstep(0.86, 1.0, uv.y) *
    pow(clamp(1.0 - abs(snoise(vec2(uv.x * 8.0 * asp, uv.y * 4.0 - t * 0.28))), 0.0, 1.0), 2.0);
  col += vec3(0.300, 0.250, 0.160) * surf;

  col += (hash12(gl_FragCoord.xy + fract(t)) - 0.5) * (1.6 / 255.0);    // dither

  outColor = vec4(max(col, 0.0) * u_fade, 1.0);
}`;
