/**
 * ocean-paint: the WebGL2 renderer for the procedural dusk ocean behind the
 * homepage hero (components/home/HeroOcean.tsx; born as the /voices-lab study,
 * see docs/VOICES-PROCEDURAL-OCEAN.md). Mirrors orb-paint's GL plumbing shape
 * (compile, link, empty VAO, uniforms, one draw) but is self-contained so it
 * never touches the orb. Single full-screen-triangle pass, no textures, no FBO.
 * The shader GLSL is the single source of truth in lib/ocean-shader.ts (also
 * used by the dev preview harness, scripts/ocean-preview.mjs).
 */
import { OCEAN_VERT, OCEAN_FRAG } from "./ocean-shader";

// alpha:false → opaque bed (cheaper than the orb's straight alpha); high-performance lands it on
// the same discrete GPU as the orb so there's no cross-adapter blit.
export const OCEAN_GL_OPTS: WebGLContextAttributes = {
  alpha: false,
  premultipliedAlpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: "high-performance",
};

export type OceanGL = {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  u: {
    res: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    aspect: WebGLUniformLocation | null;
    fade: WebGLUniformLocation | null;
  };
};

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    if (typeof console !== "undefined") console.warn("ocean-paint: shader compile failed:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function buildOceanGL(gl: WebGL2RenderingContext): OceanGL | null {
  const vs = compile(gl, gl.VERTEX_SHADER, OCEAN_VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, OCEAN_FRAG);
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const program = gl.createProgram();
  if (!program) { gl.deleteShader(vs); gl.deleteShader(fs); return null; }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (typeof console !== "undefined") console.warn("ocean-paint: link failed:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const vao = gl.createVertexArray();
  if (!vao) { gl.deleteProgram(program); return null; }
  const u = (n: string) => gl.getUniformLocation(program, n);
  return { gl, program, vao, u: { res: u("u_res"), time: u("u_time"), aspect: u("u_aspect"), fade: u("u_fade") } };
}

export function deleteOceanGL(s: OceanGL) {
  s.gl.deleteProgram(s.program);
  s.gl.deleteVertexArray(s.vao);
}

/** One opaque full-screen pass. W/H = device-px drawing buffer; t = flow clock; fade = 0..1. */
export function renderOcean(s: OceanGL, W: number, H: number, t: number, fade: number) {
  const { gl, program, vao, u } = s;
  if (gl.isContextLost()) return;
  gl.viewport(0, 0, W, H);
  gl.useProgram(program);
  gl.bindVertexArray(vao);
  gl.uniform2f(u.res, W, H);
  gl.uniform1f(u.time, t);
  gl.uniform1f(u.aspect, W / Math.max(1, H));
  gl.uniform1f(u.fade, fade);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}
