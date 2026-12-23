/* Gökada — çekirdek: matematik, WebGL2 sarmalayıcı, gölgelendirici kitaplığı */
'use strict';
var G = window.G || (window.G = {});

// ───────────────────────── matematik ─────────────────────────
G.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
G.mix = (a, b, t) => a + (b - a) * t;
G.smooth = (a, b, x) => { const t = G.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
G.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
G.wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
G.rng = seed => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
G.hash2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16; h = Math.imul(h, 2654435769); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
G.noise2 = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = G.hash2(xi, yi, s), b = G.hash2(xi + 1, yi, s), c = G.hash2(xi, yi + 1, s), d = G.hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
G.fbm2 = (x, y, o, s) => { let a = .5, r = 0, n = 0; for (let i = 0; i < o; i++) { r += a * G.noise2(x, y, s + i * 13); n += a; a *= .5; const t = x * .8 - y * .6; y = (x * .6 + y * .8) * 2.03; x = t * 2.03; } return r / n; };

const V = G.V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};
const Q = G.Q = { // [x,y,z,w]
  axis: (a, t) => { const s = Math.sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(t / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rot: (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; },
  inv: q => [-q[0], -q[1], -q[2], q[3]],
  slerp: (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s; let k0 = 1 - t, k1 = t; if (d < .9995) { const o = Math.acos(d), so = Math.sin(o); k0 = Math.sin((1 - t) * o) / so; k1 = Math.sin(t * o) / so; } k1 *= s; return Q.norm([a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1]); },
  euler: (yaw, pitch, roll) => Q.mul(Q.mul(Q.axis([0, 1, 0], yaw), Q.axis([1, 0, 0], pitch)), Q.axis([0, 0, 1], roll))
};
const M4 = G.M4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul: (a, b, o = new Float32Array(16)) => { for (let c = 0; c < 4; c++) { const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = b[c * 4 + 3]; for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w; } return o; },
  persp: (fovy, asp, n, f) => { const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  ortho: (l, r, b, t, n, f) => { const o = M4.id(); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = 2 / (n - f); o[12] = (l + r) / (l - r); o[13] = (b + t) / (b - t); o[14] = (n + f) / (n - f); return o; },
  view: (pos, q) => { const x = Q.rot(q, [1, 0, 0]), y = Q.rot(q, [0, 1, 0]), z = Q.rot(q, [0, 0, 1]); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, pos), -V.dot(y, pos), -V.dot(z, pos), 1]); },
  look: (eye, at, up) => { const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]); },
  trs: (p, q, s = 1) => { const sx = s.length ? s[0] : s, sy = s.length ? s[1] : s, sz = s.length ? s[2] : s, x = Q.rot(q, [1, 0, 0]), y = Q.rot(q, [0, 1, 0]), z = Q.rot(q, [0, 0, 1]); return new Float32Array([x[0] * sx, x[1] * sx, x[2] * sx, 0, y[0] * sy, y[1] * sy, y[2] * sy, 0, z[0] * sz, z[1] * sz, z[2] * sz, 0, p[0], p[1], p[2], 1]); },
  inv: a => {
    const o = new Float32Array(16), b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14], d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o;
  },
  pt: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  pt4: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]],
  dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
  frustum: m => { const r = (i, s) => { const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); }; return [r(0, 1), r(0, -1), r(1, 1), r(1, -1), r(2, 1), r(2, -1)]; }
};
G.boxVis = (fr, x0, y0, z0, x1, y1, z1) => { for (let i = 0; i < fr.length; i++) { const p = fr[i]; if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < 0) return false; } return true; };
G.sphVis = (fr, x, y, z, r) => { for (let i = 0; i < fr.length; i++) { const p = fr[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; } return true; };
G.basisQuat = (x, y, z) => { // sütun eksenlerden kuaterniyon
  const t = x[0] + y[1] + z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return Q.norm(q);
};
G.lookQuat = (fwd, up) => { const z = V.norm(V.mul(fwd, -1)); let x = V.cross(up, z); if (V.len(x) < 1e-4) x = [1, 0, 0]; x = V.norm(x); return G.basisQuat(x, V.cross(z, x), z); };

// ───────────────────────── WebGL2 ─────────────────────────
G.initGL = canvas => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  G.gl = gl; G.canvas = canvas;
  const x = G.ext = {
    cbf: gl.getExtension('EXT_color_buffer_float'), cbh: gl.getExtension('EXT_color_buffer_half_float'), fl: gl.getExtension('OES_texture_float_linear'),
    aniso: gl.getExtension('EXT_texture_filter_anisotropic'), par: gl.getExtension('KHR_parallel_shader_compile'), tq: gl.getExtension('EXT_disjoint_timer_query_webgl2'), dbg: gl.getExtension('WEBGL_debug_renderer_info')
  };
  gl.getExtension('EXT_float_blend');
  G.gpu = String(gl.getParameter(x.dbg ? x.dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  if (!x.cbf && !x.cbh) return null;
  const vao = gl.createVertexArray(); G.emptyVAO = vao;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.disable(gl.DITHER);
  const F = G.F = {
    rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], r32f: [gl.R32F, gl.RED, gl.FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], rg32f: [gl.RG32F, gl.RG, gl.FLOAT],
    r11g11b10f: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], srgba8: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE],
    d24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], d32f: [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT], d16: [gl.DEPTH_COMPONENT16, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT]
  };
  // 32 bitlik hedefe çizemeyen cihaz: yalnız çizim hedefleri yarım duyarlığa iner, veri dokuları tam kalır
  G.HF = x.cbf ? {} : { rgba32f: F.rgba16f, r32f: F.r16f, rg32f: F.rg16f, r11g11b10f: F.rgba16f };
  return gl;
};
// doku: {w,h,d,layers,fmt,filter:'linear'|'nearest'|'mip',wrap:'repeat'|'clamp',data,levels}
G.tex = o => {
  const gl = G.gl, t = gl.createTexture(), f = !o.data && !o.veri && G.HF[o.fmt] || G.F[o.fmt || 'rgba8'], tgt = o.d ? gl.TEXTURE_3D : o.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, dep = o.d || o.layers;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(tgt, t);
  const mip = o.filter === 'mip', lv = o.levels || (mip ? 1 + Math.floor(Math.log2(Math.max(o.w, o.h, o.d || 1))) : 1), near = o.filter === 'nearest';
  if (dep) gl.texStorage3D(tgt, lv, f[0], o.w, o.h, dep); else gl.texStorage2D(tgt, lv, f[0], o.w, o.h);
  gl.texParameteri(tgt, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : near ? gl.NEAREST : gl.LINEAR); gl.texParameteri(tgt, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
  const w = o.wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(tgt, gl.TEXTURE_WRAP_S, w); gl.texParameteri(tgt, gl.TEXTURE_WRAP_T, o.wrapT === 'clamp' ? gl.CLAMP_TO_EDGE : w); if (o.d) gl.texParameteri(tgt, gl.TEXTURE_WRAP_R, w);
  if (o.shadow) { gl.texParameteri(tgt, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(tgt, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (mip && o.aniso && G.ext.aniso) gl.texParameterf(tgt, G.ext.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(o.aniso, gl.getParameter(G.ext.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  if (o.data) { if (dep) gl.texSubImage3D(tgt, 0, 0, 0, 0, o.w, o.h, dep, f[1], f[2], o.data); else gl.texSubImage2D(tgt, 0, 0, 0, o.w, o.h, f[1], f[2], o.data); if (mip) gl.generateMipmap(tgt); }
  const T = { t, tgt, w: o.w, h: o.h, d: dep || 1, f, lv, mips() { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(tgt, t); gl.generateMipmap(tgt); }, sub(data, x = 0, y = 0, w = o.w, h = o.h) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(tgt, t); gl.texSubImage2D(tgt, 0, x, y, w, h, f[1], f[2], data); }, free() { gl.deleteTexture(t); } };
  return T;
};
// çerçeve tamponu: renk ekleri [tex | {tex,layer,level}], derinlik
G.fbo = (cols, depth) => {
  const gl = G.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const dl = []; let w = 0, h = 0;
  (cols || []).forEach((c, i) => { const T = c.tex || c, lv = c.level || 0; w = Math.max(1, T.w >> lv); h = Math.max(1, T.h >> lv); if (T.tgt === gl.TEXTURE_2D) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, T.t, lv); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, T.t, lv, c.layer || 0); dl.push(gl.COLOR_ATTACHMENT0 + i); });
  if (depth) { const T = depth.tex || depth; w = w || T.w; h = h || T.h; if (T.tgt === gl.TEXTURE_2D) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.t, 0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T.t, 0, depth.layer || 0); }
  if (dl.length) gl.drawBuffers(dl); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st !== gl.FRAMEBUFFER_COMPLETE) console.warn('FBO eksik', st.toString(16), cols && cols.map(c => (c.tex || c).f));
  return { f, w, h, bind(vw = w, vh = h) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, vw, vh); }, free() { gl.deleteFramebuffer(f); } };
};
G.target = (w, h, fmt, filter = 'linear', wrap) => { const t = G.tex({ w, h, fmt, filter, wrap }), f = G.fbo([t]); return { t, f, w, h, bind() { f.bind(); }, free() { t.free(); f.free(); } }; };

// ── programlar ──
G.chunks = {}; G.progs = []; G.progErr = [];
const inc = src => src.replace(/^[ \t]*#include +(\w+)/gm, (_, n) => { if (!G.chunks[n]) throw Error('chunk yok: ' + n); return inc(G.chunks[n]); });
G.HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp sampler2DArrayShadow; precision highp usampler2D;
`;
G.VSQ = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
class Prog {
  constructor(name, vs, fs, def = {}) {
    const gl = G.gl; this.name = name; this.def = def; const d = Object.entries(def).filter(e => e[1] !== false && e[1] != null).map(([k, v]) => `#define ${k} ${v === true ? 1 : v}\n`).join('');
    const mk = (type, s) => { const h = gl.createShader(type); gl.shaderSource(h, G.HEAD + d + inc(s)); gl.compileShader(h); return h; };
    this.vs = mk(gl.VERTEX_SHADER, vs || G.VSQ); this.fs = mk(gl.FRAGMENT_SHADER, fs || 'void main(){}'); const p = this.p = gl.createProgram(); gl.attachShader(p, this.vs); gl.attachShader(p, this.fs); gl.linkProgram(p); this.ok = false; G.progs.push(this);
  }
  done() { return this.ok || !G.ext.par || G.gl.getProgramParameter(this.p, G.ext.par.COMPLETION_STATUS_KHR); }
  finish() {
    if (this.ok) return this; const gl = G.gl, p = this.p;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const e = [gl.getShaderInfoLog(this.vs), gl.getShaderInfoLog(this.fs), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'); G.progErr.push(this.name + ': ' + e); console.error('GÖLGELENDİRİCİ ' + this.name + '\n' + e); this.bad = true; }
    this.u = {}; let unit = 0; const n = this.bad ? 0 : gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); gl.useProgram(p);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), loc = gl.getUniformLocation(p, a.name); if (!loc) continue; const nm = a.name.replace(/\[0\]$/, ''); const smp = [gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY_SHADOW, gl.UNSIGNED_INT_SAMPLER_2D].includes(a.type); this.u[nm] = { loc, type: a.type, size: a.size, unit: smp ? unit++ : -1 }; if (smp) gl.uniform1i(loc, this.u[nm].unit); }
    if (!this.bad) { const b = gl.getUniformBlockIndex(p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0); }
    this.ok = true; return this;
  }
  use(vals) { this.finish(); G.gl.useProgram(this.p); if (vals) this.set(vals); return this; }
  set(vals) {
    const gl = G.gl;
    for (const k in vals) {
      const u = this.u[k]; if (!u) continue; const v = vals[k];
      if (u.unit >= 0) { if (!v) continue; const T = v.t && v.t.t ? v.t : v; gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(T.tgt, T.t); continue; }
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break; case gl.INT_VEC2: gl.uniform2iv(u.loc, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break; case gl.UNSIGNED_INT: gl.uniform1ui(u.loc, v); break;
      }
    } return this;
  }
}
G.prog = (name, vs, fs, def) => new Prog(name, vs, fs, def);
G.quad = () => { const gl = G.gl; gl.bindVertexArray(G.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };
G.pass = (target, prog, vals) => { target.bind(); prog.use(vals); G.quad(); };
G.state = (o = {}) => { const gl = G.gl; o.depth ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.depthMask(o.write !== false && !!o.depth); gl.depthFunc(o.func || gl.LEQUAL); o.cull ? (gl.enable(gl.CULL_FACE), gl.cullFace(o.cull === 'front' ? gl.FRONT : gl.BACK)) : gl.disable(gl.CULL_FACE); if (o.blend) { gl.enable(gl.BLEND); if (o.blend === 'add') gl.blendFunc(gl.ONE, gl.ONE); else if (o.blend === 'pre') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); } else gl.disable(gl.BLEND); };

// ── geometri: {pos,nor,uv,col,idx} → VAO ── (0 konum, 1 normal, 2 uv, 3 renk/malzeme)
G.mesh = m => {
  const gl = G.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); const bufs = [];
  const at = (loc, data, n, type = gl.FLOAT, norm = false) => { if (!data) return; const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 0, 0); };
  const fa = a => a && (a.BYTES_PER_ELEMENT ? a : new Float32Array(a));
  at(0, fa(m.pos), 3); if (m.nor) { const n = new Int8Array(m.pos.length / 3 * 4); for (let i = 0; i < m.pos.length / 3; i++) for (let k = 0; k < 3; k++) n[i * 4 + k] = Math.round(G.clamp(m.nor[i * 3 + k], -1, 1) * 127); at(1, n, 4, gl.BYTE, true); }
  at(2, fa(m.uv), 2); if (m.col) at(3, m.col instanceof Uint8Array ? m.col : new Uint8Array(m.col.map(v => G.clamp(Math.round(v * 255), 0, 255))), 4, gl.UNSIGNED_BYTE, true);
  const nv = m.pos.length / 3; let n = nv, type = 0;
  if (m.idx) { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); const I = nv > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); n = I.length; type = nv > 65535 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
  gl.bindVertexArray(null); let r = 0, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) { const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2]; r = Math.max(r, x * x + y * y + z * z); mn = [Math.min(mn[0], x), Math.min(mn[1], y), Math.min(mn[2], z)]; mx = [Math.max(mx[0], x), Math.max(mx[1], y), Math.max(mx[2], z)]; }
  return { vao, n, type, r: Math.sqrt(r), mn, mx, tris: n / 3, bufs, draw(inst = 0, mode = gl.TRIANGLES) { gl.bindVertexArray(vao); if (type) inst ? gl.drawElementsInstanced(mode, n, type, 0, inst) : gl.drawElements(mode, n, type, 0); else inst ? gl.drawArraysInstanced(mode, 0, n, inst) : gl.drawArrays(mode, 0, n); } };
};

// ── kare geneli uniform bloğu ──
const FF = [['uVP', 16], ['uVPn', 16], ['uPVP', 16], ['uIVP', 16], ['uV', 16], ['uP', 16], ['uIV', 16], ['uCam', 4], ['uPCam', 4], ['uSun', 4], ['uSunCol', 4], ['uSky', 4], ['uRes', 4], ['uJit', 4], ['uTime', 4], ['uWind', 4], ['uMoon', 4], ['uFog', 4], ['uMisc', 4], ['uCloud', 4], ['uCloud2', 4], ['uSunTrue', 4], ['uSunColC', 4]];
G.frameOff = {}; { let o = 0; for (const [n, s] of FF) { G.frameOff[n] = o; o += s; } G.frameLen = o; }
G.frame = new Float32Array(G.frameLen);
G.chunks.frame = `layout(std140) uniform Frame { ${FF.map(([n, s]) => (s === 16 ? 'mat4 ' : 'vec4 ') + n + ';').join(' ')} };
#define NEAR ${'uMisc.x'}
#define FAR uMisc.y
#define PI 3.14159265
float linZ(float d){ return 2.*NEAR*FAR/(FAR+NEAR-(d*2.-1.)*(FAR-NEAR)); }
`;
G.setFrame = o => { for (const k in o) { const i = G.frameOff[k]; if (i == null) throw Error('frame ' + k); G.frame.set(o[k], i); } };
G.uploadFrame = () => { const gl = G.gl; if (!G.frameUBO) { G.frameUBO = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, G.frameUBO); gl.bufferData(gl.UNIFORM_BUFFER, G.frameLen * 4, gl.DYNAMIC_DRAW); } gl.bindBuffer(gl.UNIFORM_BUFFER, G.frameUBO); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, G.frame); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, G.frameUBO); };

// ── ortak GLSL ──
G.chunks.util = `
float sat(float x){ return clamp(x,0.,1.); } vec3 sat3(vec3 x){ return clamp(x,0.,1.); }
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 hash32(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float hash13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float vfbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s/.9375; }
float ign(vec2 p,float f){ p+=5.588238*mod(f,64.); return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 octE(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 e=n.y>=0.?n.xz:(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.); return e; }
vec3 octD(vec2 e){ vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y); float t=max(-n.y,0.); n.x+=n.x>=0.?-t:t; n.z+=n.z>=0.?-t:t; return normalize(n); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
// G-buffer yazımı: malzeme kimliği 0 sıradan(p=metal) 1 yaprak(p=geçirgenlik) 2 cilalı boya(p=metalik) 3 ışıyan(p=şiddet) 4 zemin(p=ıslaklık) 5 kumaş/balon(p=geçirgenlik)
G.chunks.gbuf = `
layout(location=0) out vec4 oG0; layout(location=1) out vec4 oG1; layout(location=2) out vec2 oVel;
void writeG(vec3 alb,float ao,vec3 n,float rough,float id,float prm){ oG0=vec4(alb,ao); oG1=vec4(octE(n),rough,id+clamp(prm,0.,.98)); }
void writeVel(vec4 c,vec4 p){ oVel=(c.xy/c.w-p.xy/p.w)*.5; }
`;
G.chunks.gread = `
struct GB { vec3 alb; float ao; vec3 n; float rough; float id; float prm; };
GB readG(vec4 a,vec4 b){ GB g; g.alb=a.rgb; g.ao=a.a; g.n=octD(b.xy); g.rough=b.z; g.id=floor(b.w+.001); g.prm=(b.w-g.id)/.98; return g; }
`;
G.sleep = ms => new Promise(r => setTimeout(r, ms));
G.tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
G.b64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), n = b.length, o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = b.charCodeAt(i); return o; };
G.inflate = async u8 => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
// hata ayıklama: dokudan örnek oku
G.peek = (T, u = .5, v = .5) => { const gl = G.gl, t = T.t && T.t.t ? T.t : T, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); const x = Math.floor(u * t.w), y = Math.floor(v * t.h); let o; if (t.f[2] === gl.UNSIGNED_BYTE) { o = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o); } else { o = new Float32Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, o); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); return Array.from(o).map(v => +v.toPrecision(4)); };
