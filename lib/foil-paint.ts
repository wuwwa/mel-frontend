/**
 * foil-paint: the WebGL2 renderer for the procedural iridescent band that closes
 * the homepage (components/primitives/AmbientFoil.tsx). Mirrors ocean-paint's GL
 * plumbing shape (compile, link, empty VAO, uniforms, one draw) but is
 * self-contained so it never touches the ocean or the orb. Single
 * full-screen-triangle pass, no textures, no FBO.
 *
 * The shader GLSL is the single source of truth in lib/foil-shader.ts (also used
 * by the tuning harness, scripts/foil-preview.mjs).
 */
import { FOIL_VERT, FOIL_FRAG } from "./foil-shader";

// alpha:false → opaque bed. The band is fully covered by the shader and the veil
// sits above it in the DOM, so there is nothing to blend with underneath.
// powerPreference is left at the default here, unlike the ocean: this band is the
// only GL on screen by the time it runs, and asking for the discrete GPU on a
// laptop for 320px of decor is not a trade worth making.
export const FOIL_GL_OPTS: WebGLContextAttributes = {
  alpha: false,
  premultipliedAlpha: false,
  antialias: false,
  depth: false,
  stencil: false,
};

export type FoilGL = {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  u: {
    res: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    aspect: WebGLUniformLocation | null;
  };
};

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    if (typeof console !== "undefined") console.warn("foil-paint: shader compile failed:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function buildFoilGL(gl: WebGL2RenderingContext): FoilGL | null {
  const vs = compile(gl, gl.VERTEX_SHADER, FOIL_VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FOIL_FRAG);
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const program = gl.createProgram();
  if (!program) { gl.deleteShader(vs); gl.deleteShader(fs); return null; }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (typeof console !== "undefined") console.warn("foil-paint: link failed:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const vao = gl.createVertexArray();
  if (!vao) { gl.deleteProgram(program); return null; }
  const u = (n: string) => gl.getUniformLocation(program, n);
  return { gl, program, vao, u: { res: u("u_res"), time: u("u_time"), aspect: u("u_aspect") } };
}

export function deleteFoilGL(s: FoilGL) {
  s.gl.deleteProgram(s.program);
  s.gl.deleteVertexArray(s.vao);
}

/** One opaque full-screen pass. W/H = device-px drawing buffer; t = flow clock in seconds. */
export function renderFoil(s: FoilGL, W: number, H: number, t: number) {
  const { gl, program, vao, u } = s;
  if (gl.isContextLost()) return;
  gl.viewport(0, 0, W, H);
  gl.useProgram(program);
  gl.bindVertexArray(vao);
  gl.uniform2f(u.res, W, H);
  gl.uniform1f(u.time, t);
  gl.uniform1f(u.aspect, W / Math.max(1, H));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}
