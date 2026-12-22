'use strict';
{
const $ = s => document.querySelector(s), txt = id => document.getElementById(id).textContent;
const cv = $('#c');
const gl = cv.getContext('webgl2', {antialias: false, alpha: false, depth: false, powerPreference: 'high-performance'});
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mem = {get(k, d) { try { return localStorage.getItem('ufuk.' + k) ?? d } catch { return this[k] ?? d } },
             set(k, v) { this['_' + k] = v; try { localStorage.setItem('ufuk.' + k, v) } catch {} }};

if (!gl) $('#load').textContent = 'Bu oyun WebGL2 ister. Güncel bir Chrome, Edge, Firefox ya da Safari ile, donanım hızlandırma açıkken dene.';
else {

/* ---------- vektör ---------- */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] };
const dist = (a, b) => len(add(a, b, -1));
function rotAxis(ax, t) { const [x, y, z] = ax, c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [c + x * x * k, x * y * k + z * s, x * z * k - y * s, x * y * k - z * s, c + y * y * k, y * z * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k] }

/* ---------- WebGL ---------- */
const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
const FMT = hdr ? gl.RGBA16F : gl.RGBA8, TYPE = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
const VS = 'void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
function program(fs, vs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs ? txt(vs) : VS], [gl.FRAGMENT_SHADER, txt(fs)]]) {
    const o = gl.createShader(t); gl.shaderSource(o, txt('common') + s); gl.compileShader(o); gl.attachShader(p, o); o.dbg = fs;
  }
  gl.linkProgram(p);
  return {p, u: null, name: fs};
}
function ready(P) {
  if (!gl.getProgramParameter(P.p, gl.LINK_STATUS))
    throw Error(P.name + ': ' + gl.getProgramInfoLog(P.p) + gl.getAttachedShaders(P.p).map(s => gl.getShaderInfoLog(s)).join('\n'));
  P.u = {};
  for (let i = 0; i < gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i++) {
    const a = gl.getActiveUniform(P.p, i); P.u[a.name] = [gl.getUniformLocation(P.p, a.name), a.type];
  }
}
let unit = 0;
function use(P, U) {
  gl.useProgram(P.p); unit = 0;
  for (const k in P.u) { const v = U[k] ?? Shared[k]; if (v !== undefined) put(P, k, v) }
}
function put(P, k, v) {
  const e = P.u[k]; if (!e) return; const [l, t] = e;
  if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v);
  else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v);
  else if (t === gl.FLOAT_MAT3) gl.uniformMatrix3fv(l, false, v); else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v);
  else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(t === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D, v); gl.uniform1i(l, unit++) }
}
const Shared = {uTime: 0, uCam: [0, 0, 9], uStar: [0, 0, 0], uTunnel: 0};
const emptyVAO = gl.createVertexArray();
const tri = () => { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3) };
function target(w, h) {
  const t = gl.createTexture(), f = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, w, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return {t, f, w, h, free() { gl.deleteTexture(t); gl.deleteFramebuffer(f) }};
}
const into = r => { gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null); gl.viewport(0, 0, r ? r.w : cv.width, r ? r.h : cv.height) };

const P = {};
for (const n of ['hole', 'tunnel', 'ship', 'noise', 'neb', 'copy', 'down', 'up', 'final']) P[n] = program('fs-' + n);
P.rock = program('fs-rock', 'vs-mesh'); P.gem = program('fs-gem', 'vs-mesh'); P.spark = program('fs-spark', 'vs-spark');

/* ---------- geometri ---------- */
function mesh(pos, nor) {
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  [pos, nor].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0) });
  return {v, n: pos.length / 3};
}
function rockMesh(seed) {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => V[i]));
  for (let i = 0; i < 4; i++) F = F.flatMap(([a, b, c]) => { const x = norm(add(a, b)), y = norm(add(b, c)), z = norm(add(c, a)); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]] });
  let s = seed * 9301 + 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cuts = Array.from({length: 13}, () => [norm([R() - .5, R() - .5, R() - .5]), .62 + R() * .3]);
  const wav = Array.from({length: 7}, () => [norm([R() - .5, R() - .5, R() - .5]).map(x => x * (2 + R() * 6)), R() * 6, .015 + R() * .045]);
  const f = p => { let r = 1; for (const [n, d] of cuts) { const k = dot(n, p); if (k > d) r = Math.min(r, d / k) } for (const [w, o, a] of wav) r += a * Math.sin(dot(w, p) + o); return [p[0] * r, p[1] * r, p[2] * r] };
  const pos = [], nor = [];
  for (const q of F) for (const p of q) {
    const u = norm(cross(p, Math.abs(p[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), w = cross(p, u), e = .02;
    const a = add(f(norm(add(p, u, e))), f(norm(add(p, u, -e))), -1), b = add(f(norm(add(p, w, e))), f(norm(add(p, w, -e))), -1);
    pos.push(...f(p)); nor.push(...norm(cross(a, b)));
  }
  return mesh(pos, nor);
}
const rocks = [1, 2, 3, 4].map(rockMesh);
const gemMesh = (() => { const p = [], n = 6; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, A = [Math.cos(a) * .5, .12, Math.sin(a) * .5], B = [Math.cos(b) * .5, .12, Math.sin(b) * .5]; p.push(0, 1, 0, ...A, ...B, 0, -1.1, 0, ...B, ...A) } return mesh(p, p) })();
const MAXS = 2600, sp = new Float32Array(MAXS * 11); let spN = 0;
const spVAO = gl.createVertexArray(), spBuf = gl.createBuffer();
gl.bindVertexArray(spVAO);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.bindBuffer(gl.ARRAY_BUFFER, spBuf); gl.bufferData(gl.ARRAY_BUFFER, sp.byteLength, gl.DYNAMIC_DRAW);
[[1, 4, 0], [2, 3, 16], [3, 4, 28]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o); gl.vertexAttribDivisor(i, 1) });
function spark(a, b, w, r, g, bl, star = 0) { if (spN >= MAXS) return; sp.set([a[0], a[1], a[2], w, b[0], b[1], b[2], r, g, bl, star], spN++ * 11) }

/* ---------- görüntü hedefleri ve kalite ---------- */
const GFX = [['Otomatik', 0], ['Ultra', 1], ['Hafif', 2]]; let gfx = +mem.get('gfx', 0) || 0;
let scale = .7, ceil = 1, back, scene, bloom = [], ms, msC, msD, W = 0, H = 0;
const samples = (() => { try { const s = gl.getInternalformatParameter(gl.RENDERBUFFER, FMT, gl.SAMPLES); return s && s.length ? Math.min(4, s[0]) : 0 } catch { return 0 } })();
function resize() {
  const dpr = devicePixelRatio || 1, w = innerWidth, h = innerHeight, cap = [3.7e6, 8.3e6, 1e6][gfx];
  const k = Math.min(dpr, gfx === 1 ? 3 : 2, Math.sqrt(cap / (w * h)));
  const nw = Math.max(2, Math.round(w * k)), nh = Math.max(2, Math.round(h * k));
  if (nw !== W || nh !== H) {
    W = cv.width = nw; H = cv.height = nh; scene?.free(); bloom.forEach(b => b.free()); bloom = [];
    scene = target(W, H);
    for (let i = 0, a = W, b = H; i < 7 && Math.min(a, b) > 12; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloom.push([target(a, b), i]) }
    bloom = bloom.map(x => x[0]); bloom.up = bloom.map(b => target(b.w, b.h)); const fr = bloom.up; bloom.forEach((b, i) => { const f = b.free; b.free = () => { f(); fr[i].free() } });
    ms ??= gl.createFramebuffer(); if (msC) { gl.deleteRenderbuffer(msC); gl.deleteRenderbuffer(msD) }
    msC = gl.createRenderbuffer(); msD = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, FMT, W, H);
    gl.bindRenderbuffer(gl.RENDERBUFFER, msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msC);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msD);
    back?.free(); back = null;
  }
  const s = gfx === 1 ? 1 : gfx === 2 ? .45 : scale, bw = Math.max(2, Math.round(W * s)), bh = Math.max(2, Math.round(H * s));
  if (!back || back.w !== bw || back.h !== bh) { back?.free(); back = target(bw, bh) }
}
let fAcc = 0, fN = 0, good = 0;
function adapt(ms_) { // kare süresine göre ışın izleme çözünürlüğü
  if (gfx || ms_ > 400) return;
  fAcc += ms_; if (++fN < 40) return; const a = fAcc / fN; fAcc = fN = 0;
  if (a > 21 && scale > .22) { ceil = scale - .02; scale = Math.max(.22, scale * clamp(Math.sqrt(16 / a), .6, .92)); good = 0 }
  else if (a < 17.6 && ++good > 3 && scale * 1.08 < ceil) { scale = Math.min(1, scale * 1.08); good = 0 }
}

/* ---------- ses ---------- */
const A = {on: mem.get('snd', '1') === '1'};
function audio() {
  if (A.x) { A.x.resume(); return }
  try {
    const x = A.x = new (window.AudioContext || webkitAudioContext)();
    A.out = x.createGain(); A.out.gain.value = A.on ? .75 : 0;
    const cmp = x.createDynamicsCompressor(); A.out.connect(cmp); cmp.connect(x.destination);
    const ir = x.createBuffer(2, x.sampleRate * 4, x.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6) }
    A.rev = x.createConvolver(); A.rev.buffer = ir; const rg = x.createGain(); rg.gain.value = .55; A.rev.connect(rg); rg.connect(A.out);
    const nb = x.createBuffer(1, x.sampleRate * 3, x.sampleRate), nd = nb.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { b = (b + .03 * (Math.random() * 2 - 1)) / 1.02; nd[i] = b * 3.5 } A.nb = nb;
    A.bed = x.createGain(); A.bed.gain.value = 0; A.bed.connect(A.out); A.bed.connect(A.rev);
    A.lp = x.createBiquadFilter(); A.lp.frequency.value = 400; A.lp.Q.value = 2; A.lp.connect(A.bed);
    A.v = [0, 1, 2, 3, 4].flatMap(i => [-6, 5].map(d => { const o = x.createOscillator(), g = x.createGain(); o.type = i ? 'sawtooth' : 'triangle'; o.detune.value = d; g.gain.value = i ? .035 : .2; o.connect(g); g.connect(A.lp); o.start(); return {o, i} }));
    const n = x.createBufferSource(); n.buffer = nb; n.loop = true; A.nf = x.createBiquadFilter(); A.nf.type = 'bandpass'; A.nf.frequency.value = 300; A.ng = x.createGain(); A.ng.gain.value = 0; n.connect(A.nf); A.nf.connect(A.ng); A.ng.connect(A.out); n.start();
    chord(0);
  } catch { A.x = null }
}
const CH = [[36, 48, 55, 60, 63], [32, 48, 56, 60, 67], [39, 46, 55, 58, 65], [34, 46, 53, 58, 62], [41, 48, 56, 60, 67], [31, 50, 55, 59, 65]], hz = m => 440 * 2 ** ((m - 69) / 12);
let chI = 0, chT = 0;
function chord(i) { chI = i; if (A.x) for (const v of A.v) v.o.frequency.setTargetAtTime(hz(CH[i][v.i]), A.x.currentTime, 1.2) }
function tone(f, d = 1.2, g = .14, type = 'sine', to) { if (!A.x) return; const x = A.x, t = x.currentTime, o = x.createOscillator(), a = x.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(A.out); a.connect(A.rev); o.start(); o.stop(t + d + .05) }
function boom(g = .9, f = 700, d = 1.2) { if (!A.x) return; const x = A.x, t = x.currentTime, n = x.createBufferSource(), l = x.createBiquadFilter(), a = x.createGain(); n.buffer = A.nb; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(40, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); n.connect(l); l.connect(a); a.connect(A.out); a.connect(A.rev); n.start(); n.stop(t + d) ; tone(90, d, g * .5, 'sine', 28) }
const setG = (p, v, k = .2) => A.x && p.setTargetAtTime(v, A.x.currentTime, k);

/* ---------- hikâye ---------- */
const NAME = 'Deniz';
const MSG = [
  [0, 'Kaptan, ben Deniz! Yedi yaşındayım. Işıkları topla ve çabuk dön. Söz verdin!'],
  [2, 'Pencereden gökyüzüne el salladım. Gördün mü?'],
  [5, 'Boyum kapıdaki çizgiyi geçti. Yenisini sen çizecektin.'],
  [9, 'Öğretmenim anlattı. Sende yalnızca dakikalar geçiyormuş.'],
  [14, 'Mezun oldum. Fizik okudum. Nedenini biliyorsun.'],
  [20, 'Dün evlendim. Masada sana bir sandalye ayırdık.'],
  [27, 'Bir bebeğim oldu. Adını Işık koydum.'],
  [35, 'Artık senden yaşlıyım Kaptan. Tuhaf, değil mi?'],
  [45, 'Işık seni bir masal kahramanı sanıyor. Düzeltmedim.'],
  [56, 'Emekli oldum. Ama radyoyu hiç kapatmadım.'],
  [68, 'Sesim titriyor, kusura bakma. Kapıdaki çizgi hâlâ duruyor.'],
  [80, 'Kaptan, ben iyiyim. Artık acele etmene gerek yok.'],
  [93, 'Ben Işık. Deniz bu kanalı hep açık tutmamı istedi. Dinliyoruz.', 'Işık']];
const DEF = 'Işığı topla. Sonra korkma: düş.';
let mq = [], mT = 0, mCur = null, mI = 0;
const mBox = $('#msg'), goalEl = $('#goal');
function say(who, text, hold = 4.2) { mq.push({who, text, hold}); if (mq.length > 3) mq.shift() }
function msgTick(dt) {
  if (!mCur) { if (!mq.length) return; mCur = mq.shift(); mT = 0; mI = 0; mBox.children[0].textContent = mCur.who; mBox.children[1].textContent = ''; mBox.style.opacity = 1; tone(1320, .12, .03, 'square'); return }
  mT += dt; const n = Math.min(mCur.text.length, Math.floor(mT * 34));
  if (n > mI) { mI = n; mBox.children[1].textContent = mCur.text.slice(0, n); if (n % 3 === 0) tone(700 + Math.random() * 260, .04, .012, 'square') }
  if (mT > mCur.text.length / 34 + mCur.hold - .6) mBox.style.opacity = 0;
  if (mT > mCur.text.length / 34 + mCur.hold) mCur = null;
}
function clearMsg() { mq = []; mCur = null; mBox.style.opacity = 0 }
let goalT = 0; function goal(t, s = 4) { goalEl.textContent = t; goalEl.style.opacity = 1; goalT = s }

/* ---------- oyun durumu ---------- */
const S = .2, R0 = 11, NEED = 100, FALL = 60, OXY = 200;
const G = {st: 'title', t: 0};
const FX = {hit: 0, white: 0, black: 0, shake: 0, blur: 0, sat: 1, exp: 1};
function reset() {
  Object.assign(G, {t: 0, th: 0, r: R0, y: .95, vr: 0, vy: 0, cr: R0, cy: .95, light: 0, hull: 100, boost: 100, oxy: OXY, year: 0, mi: 0, combo: 0, comboT: 0, inv: 0, minR: R0,
    gems: [], rocks: [], parts: [], chain: 0, gap: 2.5, cg: null, rockD: 5, bank: 0, pitch: 0, slow: 1, open: false, dead: 0, boosting: 0, rate: 0, warned: false, skimT: 0, far: 0});
  for (const k of ['hit', 'white', 'shake', 'blur']) FX[k] = 0; FX.sat = 1; clearMsg(); goalT = 0; goalEl.style.opacity = 0;
}
reset();
const posOf = (th, r, y) => [Math.cos(th) * r, y, -Math.sin(th) * r]; // phi = -th
const show = id => { for (const l of document.querySelectorAll('.layer')) l.classList.toggle('on', l.id === id || (id === 'pause' && l.id === 'hud')) };
function start() {
  audio(); reset(); G.st = 'play'; show('hud'); FX.black = 1; document.activeElement?.blur?.(); chord(0);
  say('Kaynağı bilinmeyen sinyal', '“' + mem.get('msg', DEF) + '”', 3.2);
  goal('Işık topla: 100 olunca eve dönebilirsin', 6);
}
const yearRate = r => .05 + 14 / Math.pow(r, 2.4);
const gemVal = r => Math.min(2.2, 13 / (r * r));

/* ---------- girdi ---------- */
const keys = {}, inp = {x: 0, y: 0, b: false}; let drag = null, tb = false;
const KM = {ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'b', ShiftLeft: 'b', ShiftRight: 'b'};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (G.st === 'play') pause(true); else if (G.st === 'pause') pause(false) }
  if (e.code === 'KeyM') toggleSnd();
  if (KM[e.code] && (G.st === 'play' || G.st === 'tunnel')) { keys[KM[e.code]] = 1; e.preventDefault() }
});
addEventListener('keyup', e => { if (KM[e.code]) keys[KM[e.code]] = 0 });
const stick = $('#stick');
cv.addEventListener('pointerdown', down); $('#hud').addEventListener('pointerdown', down);
function down(e) { if (e.target.closest('button') || drag || (G.st !== 'play' && G.st !== 'tunnel')) return; drag = {id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0}; stick.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px` }
addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; let x = (e.clientX - drag.x) / 55, y = (e.clientY - drag.y) / 55; const l = Math.max(1, Math.hypot(x, y)); drag.dx = x / l; drag.dy = y / l; stick.firstElementChild.style.transform = `translate(${drag.dx * 50}px,${drag.dy * 50}px)` });
const up = e => { if (drag && e.pointerId === drag.id) { drag = null; stick.style.display = 'none'; stick.firstElementChild.style.transform = '' } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
const bb_ = $('#boost'); bb_.addEventListener('pointerdown', e => { tb = true; e.preventDefault() }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) bb_.addEventListener(n, () => tb = false);
addEventListener('contextmenu', e => { if (G.st === 'play') e.preventDefault() });
function readInput(dt) {
  const x = drag ? drag.dx : (keys.r | 0) - (keys.l | 0), y = drag ? -drag.dy : (keys.u | 0) - (keys.d | 0), k = 1 - Math.exp(-dt * 9);
  inp.x += (x - inp.x) * k; inp.y += (y - inp.y) * k; inp.b = !!(keys.b || tb);
}
function pause(on) { if (on && G.st === 'play') { G.st = 'pause'; show('pause'); $('#resume').focus(); A.x?.suspend() } else if (!on && G.st === 'pause') { G.st = 'play'; show('hud'); document.activeElement?.blur?.(); A.x?.resume() } }
const release = () => { for (const k in keys) keys[k] = 0; tb = false; drag = null; stick.style.display = 'none' };
addEventListener('blur', () => { release(); pause(true) }); document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); pause(true) } });
function label() { document.querySelectorAll('.gfx').forEach(b => b.textContent = 'Grafik: ' + GFX[gfx][0]); document.querySelectorAll('.snd').forEach(b => b.textContent = A.on ? 'Ses: açık' : 'Ses: kapalı') }
function toggleSnd() { A.on = !A.on; mem.set('snd', A.on ? '1' : '0'); if (A.x) setG(A.out.gain, A.on ? .75 : 0, .05); label() }
document.querySelectorAll('.gfx').forEach(b => b.onclick = () => { gfx = (gfx + 1) % 3; mem.set('gfx', gfx); scale = .7; ceil = 1; label() });
document.querySelectorAll('.snd').forEach(b => b.onclick = toggleSnd); label();
$('#go').onclick = $('#again').onclick = start; $('#resume').onclick = () => pause(false); $('#pbtn').onclick = () => pause(true);
$('#quit').onclick = $('#home').onclick = () => { A.x?.resume(); reset(); FX.black = 1; G.st = 'title'; show('title') };

/* ---------- HUD ---------- */
const BARS = [['light', 'Işık', '#ffe2b0'], ['hull', 'Gövde', '#ff8d7a'], ['boost', 'İtki', '#a9dcff'], ['oxy', 'Oksijen', '#c9f5ea']];
$('#bars').innerHTML = BARS.map(b => `<section id="b-${b[0]}"><div><span>${b[1]}</span><span></span></div><i><b style="--c:${b[2]}"></b></i></section>`).join('');
const barEl = BARS.map(b => { const e = $('#b-' + b[0]); return [b[0], e, e.querySelector('div span:last-child'), e.querySelector('b')] });
let hudT = 0;
const span = y => y < 1 ? Math.max(1, Math.floor(y * 12)) + ' ay' : Math.floor(y) + ' yıl';
function hud(dt) {
  if ((hudT -= dt) > 0) return; hudT = .1; const T = G.st === 'tunnel', y = T ? G.back : G.year;
  $('#yr').textContent = y < .09 ? 'Yola çıkış' : span(y) + (T ? '' : ' geçti'); $('#age').textContent = T ? 'Zaman geriye akıyor' : `${NAME} ${7 + Math.floor(y) < 95 ? 7 + Math.floor(y) + ' yaşında' : 'artık yok'}`;
  const m = G.rate * 12; $('#rate').textContent = T ? '' : '1 saniyen = ' + (m < 1.5 ? Math.round(G.rate * 365) + ' gün' : m < 18 ? Math.round(m) + ' ay' : (m / 12).toFixed(1).replace('.', ',') + ' yıl');
  $('#bars').style.opacity = T ? 0 : 1; $('#pbtn').style.visibility = T ? 'hidden' : '';
  for (const [k, e, v, b] of barEl) { const p = k === 'oxy' ? G.oxy / OXY * 100 : G[k]; v.textContent = k === 'oxy' ? Math.ceil(Math.max(0, G.oxy)) + ' sn' : Math.round(Math.max(0, p)); b.style.transform = `scaleX(${clamp(p / 100, 0, 1)})`; e.className = k !== 'light' && k !== 'boost' && p < 25 ? 'low' : '' }
}

/* ---------- parçacıklar ---------- */
function burst(p, n, sp_, c, w = .012, life = .8) { for (let i = 0; i < n; i++) { const d = norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), s = sp_ * rnd(.2, 1); G.parts.push({p: [...p], v: [d[0] * s, d[1] * s, d[2] * s], c, w: w * rnd(.2, .55), l: life * rnd(.5, 1), m: life}) } if (G.parts.length > 900) G.parts.splice(0, G.parts.length - 900) }
const dust = Array.from({length: 420}, () => ({x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(), c: rnd()}));

/* ---------- uçuş ---------- */
let ship = {p: [R0, 1, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1]}, F = [0, 0, -1], O = [1, 0, 0];
function frameAt(th) { O = [Math.cos(th), 0, -Math.sin(th)]; F = [-Math.sin(th), 0, -Math.cos(th)] } // F: ilerleme, O: dışa doğru
function orient(f, o, bank, pitch, yaw) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw); let z = norm(add(add([0, 0, 0], f, cy), o, sy)); z = norm(add(z, [0, 1, 0], pitch));
  let x = norm(cross(z, [0, 1, 0])), y = cross(x, z); const c = Math.cos(bank), s = Math.sin(bank);
  const X = add([x[0] * c, x[1] * c, x[2] * c], y, -s), Y = add([y[0] * c, y[1] * c, y[2] * c], x, s); return [...X, ...Y, ...z];
}
function spawn(step) {
  const r = G.r, ahead = Math.min(9.5 / r, 1.45), diff = clamp(G.t / 130, 0, 1), deep = clamp((9 - r) / 6, 0, 1);
  if ((G.gap -= step) <= 0) {
    if (!G.cg || G.cg.n <= 0) { G.cg = {n: 6 + (rnd(4) | 0), r: clamp(r + rnd(-2.1, 1.1), 1.9, 12.4), y: clamp(rnd(.2, 1.5) * (G.y < -.05 ? -1 : 1), -1.6, 1.6), dr: rnd(-.12, .1), dy: rnd(-.1, .1), th: G.th + ahead}; }
    const c = G.cg; c.th = Math.max(c.th, G.th + ahead * .9); c.r = Math.max(1.8, c.r + c.dr); c.y += c.dy * Math.sin(c.n); 
    if (Math.abs(c.y) < .2) c.y = .2 * Math.sign(c.y || 1);
    G.gems.push({th: c.th, r: c.r, y: c.y, a: rnd(6), v: gemVal(c.r)}); c.th += .4 / c.r; c.n--;
    G.gap = c.n > 0 ? .4 : lerp(2.2, 1.2, deep);
  }
  if ((G.rockD -= step) <= 0) {
    const aim = Math.random() < .55, rr = clamp(r + (aim ? rnd(-.5, .35) : rnd(-2.6, 2)), 1.7, 13), y = clamp(G.y + (aim ? rnd(-.3, .3) : rnd(-1.2, 1.2)), -2.3, 2.3), s = rnd(.07, .15) + (Math.random() < .3 ? rnd(.08, .22) : 0);
    const th = G.th + ahead; if (!G.gems.some(g => Math.abs(g.th - th) * rr < .6 && Math.hypot(g.r - rr, g.y - y) < s + .35))
      G.rocks.push({th, r: rr, y, s, k: rnd(4) | 0, ax: norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), a: rnd(6), w: rnd(-1.4, 1.4), seed: rnd(40), dy: rnd(-.05, .05), q: [rnd(.75, 1.2), rnd(.7, 1), rnd(.8, 1.3)], near: false});
    G.rockD = lerp(1.7, .75, clamp(diff * .6 + deep * .5, 0, 1)) * rnd(.6, 1.4);
  }
}
function play(dt0) {
  const dt = dt0 * G.slow; G.t += dt; readInput(dt0);
  if (G.dead) { G.dead += dt0; G.slow = Math.max(.12, G.slow - dt0); FX.black = clamp((G.dead - 1.6) / 1.2, 0, 1); if (G.dead > 2.9) finish(G.why); }
  const alive = !G.dead;
  // itki
  const want = alive && inp.b && G.boost > 1; G.boosting += ((want ? 1 : 0) - G.boosting) * (1 - Math.exp(-dt * 6)); if (want) G.boost -= 26 * dt;
  const inDisc = G.r > 2.6 && G.r < 10.5, ay = Math.abs(G.y), skim = inDisc && ay > .1 && ay < .42;
  G.boost = clamp(G.boost + (skim ? 30 : 5) * dt, 0, 100);
  if (skim && alive) { G.skimT += dt; if (Math.random() < .6) burst(add(add(ship.p, [0, -ay * Math.sign(G.y) * .7, 0]), F, -.1), 2, .5, [3, 1.5, .6], .008, .6); if (!G.skimmed && G.skimT > .6) { G.skimmed = true; goal('Disk üstünde süzülüyorsun: itki doluyor', 2.6) } }
  if (inDisc && ay < .1 && alive) { hurt(13 * dt, true); FX.shake = Math.max(FX.shake, .25) }
  // hareket
  const pull = .9 / Math.pow(Math.max(.25, G.r - .62), 1.5), man = 1.75 * (1 + .55 * G.boosting);
  const tr = alive ? inp.x * man : 0, ty = alive ? inp.y * 1.35 : 0, k = 1 - Math.exp(-dt * 4.2);
  G.vr += (tr - G.vr) * k; G.vy += (ty - G.vy) * k;
  G.r += (G.vr - pull) * dt; G.y += G.vy * dt; G.y = clamp(G.y, -2.2, 2.2);
  if (G.r < 2.2) G.y *= 1 - dt * .8;
  const spd = (1.35 + 2.4 / G.r) * (1 + .85 * G.boosting), step = spd * dt; G.th += step / G.r;
  if (G.r > 13.6) { if (G.open && alive) { G.r = 13.6; return finish('home') } G.r = 13.6; if (!G.far) { G.far = 1; goal('Eve dönmek için 100 ışık gerekiyor', 2.5) } } else if (G.r < 12.5) G.far = 0;
  G.minR = Math.min(G.minR, G.r);
  // saatler
  if (alive) { G.rate = yearRate(G.r); G.year += G.rate * dt; G.oxy -= dt; if (G.oxy <= 0) die('oxy') }
  while (G.mi < MSG.length && G.year >= MSG[G.mi][0] && (G.mi || G.t > 7)) { const m = MSG[G.mi++]; if (G.year < 93 || m[2]) say(m[2] || `${NAME}, ${7 + m[0]} yaşında`, m[1]) }
  // yönelim
  frameAt(G.th); G.bank += (inp.x * .75 - G.bank) * (1 - Math.exp(-dt * 5)); G.pitch += (G.vy * .3 - G.pitch) * (1 - Math.exp(-dt * 5));
  ship.p = posOf(G.th, G.r, G.y); ship.R = orient(F, O, G.bank, G.pitch, clamp(G.vr * .2, -.5, .5));
  G.cr += (G.r - G.cr) * (1 - Math.exp(-dt * 3.4)); G.cy += (G.y - G.cy) * (1 - Math.exp(-dt * 3.4));
  if (alive) spawn(step);
  // kristaller
  if ((G.comboT -= dt) < 0) G.combo = 0;
  G.gems = G.gems.filter(g => { g.a += dt * 2.5; if ((g.th - G.th) * g.r < -1.6) return false; g.w = posOf(g.th, g.r, g.y); const d = dist(g.w, ship.p);
    if (!alive) return true;
    if (d < .75) { const q = dt * 5.5; g.r += (G.r - g.r) * q; g.y += (G.y - g.y) * q; g.th += (G.th + .04 / G.r - g.th) * q * .7 }
    if (d < .25) { G.light = Math.min(NEED, G.light + g.v); G.combo++; G.comboT = 1.6; const s = [0, 3, 7, 10, 12, 15, 19, 22, 24, 27, 31]; tone(hz(CH[chI][0] + 24 + s[Math.min(G.combo - 1, 10)]), 1.3, .11, 'triangle'); burst(g.w, 16, 1.1, [2.4, 1.9, 1.2], .012, .7); FX.pick = 1;
      if (!G.open && G.light >= NEED) { G.open = true; goal('Işık tamam. Eve dönmek için dışa, sağa kır', 7); tone(hz(72), 3, .15); tone(hz(79), 3, .12); tone(hz(84), 3, .1) }
      else if (!G.warned && G.light >= FALL) { G.warned = true; say('Kaynağı bilinmeyen sinyal', 'Bu kadar ışık, ufkun ötesinde seni korur.', 3.4) }
      return false }
    return true });
  // kayalar
  G.inv -= dt;
  G.rocks = G.rocks.filter(o => { o.a += o.w * dt; o.y += o.dy * dt; if ((o.th - G.th) * o.r < -1.8) return false; o.w_ = posOf(o.th, o.r, o.y); if (!alive) return true; const d = dist(o.w_, ship.p) - o.s;
    if (d < .1 && G.inv <= 0) { hurt(12 + o.s * 55); G.inv = 1; FX.shake = 1; boom(.8); burst(o.w_, 70, 1.8, [3, 1.2, .4], .016, 1.1); return false }
    if (d < .2 && !o.near) { o.near = true; G.boost = Math.min(100, G.boost + 7); tone(240, .35, .05, 'sawtooth', 90) } return true });
  // olay ufku
  if (alive && G.r < 1.16) { if (G.light >= FALL) return enter(); G.hull = 0; die('fall') }
  if (alive && G.r < 2.3 && !G.cry) { G.cry = true; goal(G.light >= FALL ? 'Ufuk çok yakın. Işık seni koruyor' : 'Ufuk çok yakın. Kaçmak için sağa kır ve itki ver', 3) } else if (G.r > 3) G.cry = false;
  FX.blur = lerp(FX.blur, (calm ? .15 : 1) * (G.boosting * .8 + clamp((2.6 - G.r) / 1.4, 0, 1) * .8), .1);
}
function hurt(d, soft) { G.hull -= d; FX.hit = Math.max(FX.hit, soft ? .3 : 1); if (G.hull <= 0) die('hull') }
function die(w) { if (G.dead) return; G.dead = .001; G.why = w; FX.shake = 1; if (w !== 'oxy') { burst(ship.p, 260, 2.6, [4, 1.7, .6], .02, 2); burst(ship.p, 90, 1.2, [1, 2, 4], .03, 1.6); boom(1, 1400, 3) } }

/* ---------- ufkun ötesi ---------- */
const TT = 27;
function enter() {
  G.st = 'tunnel'; G.tt = 0; G.flow = 0; G.sx = G.sy = 0; G.back = G.year; G.gems = []; G.rocks = []; G.parts = []; G.boosting = .4; G.tg = 1; FX.white = 0; FX.black = 1; FX.blur = 0; FX.shake = 0; clearMsg(); goalEl.style.opacity = 0;
  setG(A.bed?.gain, 0, .03); setG(A.ng?.gain, 0, .03); G.echo = MSG.slice(0, G.mi).reverse(); G.ne = 0;
}
function tunnel(dt) {
  G.tt += dt; readInput(dt); const t = G.tt, sil = 2.2;
  FX.black = clamp(1 - (t - sil) / 2.4, 0, 1); if (t < sil) return; if (!G.boomed) { G.boomed = true; boom(.7, 300, 4); chord(1) }
  const u = clamp((t - sil) / (TT - sil), 0, 1); G.flow += dt * (3.2 + 9 * u * u); G.back = G.year * Math.pow(1 - u, 1.4); G.age = u;
  G.sx = clamp(G.sx + inp.x * dt * 1.5, -.95, .95); G.sy = clamp(G.sy + inp.y * dt * 1.3, -.75, .75);
  G.bank += (inp.x * .7 - G.bank) * .1; G.pitch += (inp.y * .22 - G.pitch) * .1;
  F = [0, 0, 1]; O = [-1, 0, 0]; ship.p = [-G.sx, G.sy, 0]; ship.R = orient(F, O, G.bank, G.pitch, inp.x * .15);
  if ((G.tg -= dt) < 0) { G.tg = .3; const a = t * 1.1; G.gems.push({z: 16, x: Math.sin(a) * .7, y: Math.cos(a * .77) * .5, a: 0, v: 0}) }
  G.gems = G.gems.filter(g => { g.a += dt * 3; g.z -= dt * (3.2 + 9 * u * u); g.w = [-g.x, g.y, g.z]; if (dist(g.w, ship.p) < .4) { G.combo++; tone(hz([72, 75, 79, 82, 84, 87, 91][G.combo % 7]), 2, .08); burst(g.w, 14, 1, [1.2, 2, 3.4], .012, .8); return false } return g.z > -1 });
  // mesajlar tersine
  if (G.ne < G.echo.length && u < .93) { const slot = .9 / G.echo.length; if (u > G.ne * slot && !(mCur && slot * (TT - sil) > 3 && mq.length)) { const m = G.echo[G.ne++]; clearMsg(); say(m[2] || `${NAME}, ${7 + m[0]} yaşında`, m[1], 9) } }
  FX.white = clamp((u - .9) * 10, 0, 1); FX.blur = u * u * (calm ? .05 : .35);
  if (u >= 1) { G.st = 'write'; clearMsg(); show('write'); $('#say').value = ''; setTimeout(() => $('#say').focus(), 900) }
}
$('#write form').onsubmit = e => { e.preventDefault(); const v = $('#say').value.trim() || DEF; G.sent = v; $('#say').blur(); mem.set('msg', v); FX.white = 1; tone(hz(84), 4, .12); finish('beyond') };

/* ---------- sonlar ---------- */
function finish(why) {
  const y = Math.floor(G.year), a = 7 + y; let id = why, h, p;
  if (why === 'home') {
    if (y < 25) { id = 'erken'; h = `Kapıyı ${a} yaşındaki Deniz açtı.`; p = `“Geç kaldın” dedi ve gülümsedi. Elinde bir kalem vardı. Kapının kenarına, yan yana iki çizgi çektiniz.` }
    else if (y < 55) { id = 'gec'; h = `Kapıyı ${a} yaşındaki Deniz açtı.`; p = `Sen hiç değişmemiştin. ${a > 40 ? 'Deniz artık senden yaşlıydı.' : 'Deniz neredeyse senin yaşındaydı.'} Uzun süre hiçbir şey söylemediniz. Masada bir sandalye hâlâ boştu.` }
    else { id = 'cokgec'; h = a < 95 ? 'Radyonun başında uyuyakalmıştı.' : 'Kapıyı Işık açtı.'; p = a < 95 ? `Deniz ${a} yaşındaydı. Elini tuttun. Gözlerini açmadan “Kaptan” dedi. “Söz vermiştin.”` : `“Deniz sizi çok anlattı” dedi. Kapının kenarında, yedi yaşındaki bir çocuğun boyunda, soluk bir çizgi duruyordu.` }
  } else if (why === 'beyond') { h = 'Deniz yedi yaşında. Daha yeni yola çıkmıştın.'; p = `“Kaptan? Ne çabuk döndün!” Yolculuğun başında duyduğun o kaynağı bilinmeyen sinyali hatırlıyor musun? Onu gönderen sendin. Bir dahaki uçuşta şunu duyacaksın: “${G.sent}”` }
  else { id = 'kayip'; h = why === 'oxy' ? 'Oksijen bitti.' : why === 'fall' ? 'Ufuk seni aldı.' : 'Gemi dağıldı.'; p = why === 'fall' ? `Yanında yeterince ışık yoktu: ${Math.floor(G.light)}. En az ${FALL} olsaydı, ötesini görebilirdin.` : `Dünya'da ${y < 1 ? 'aylar' : y + ' yıl'} geçti. Deniz radyoyu açık bırakıyor. ${why === 'oxy' ? 'Kara deliğe daha yakın kristaller çok daha fazla ışık taşır.' : 'Kayaların arasında itkiyi kısa kısa kullan.'}` }
  let f; try { f = JSON.parse(mem.get('ends', '[]')) } catch { f = [] } if (!Array.isArray(f)) f = []; if (!f.includes(id)) f.push(id); mem.set('ends', JSON.stringify(f));
  G.st = 'end'; G.et = 0; G.final = id; G.gems = []; G.rocks = []; G.parts = []; release(); clearMsg(); FX.hit = 0; FX.blur = 0; if (why !== 'beyond') FX.black = 1;
  $('#eh').textContent = h; $('#ep').textContent = p;
  const mm = Math.floor(G.t / 60), ss = String(Math.floor(G.t % 60)).padStart(2, '0');
  $('#stats').innerHTML = [['Senin saatin', `${mm}:${ss}`], ["Dünya'nın saati", why === 'beyond' ? '0' : span(G.year)], ['Işık', Math.floor(G.light)], ['Merkeze en yakın', G.minR.toFixed(1).replace('.', ',') + ' R']].map(s => `<div><dt>${s[0]}</dt><dd>${s[1]}</dd></div>`).join('');
  $('#found').textContent = `Bulduğun sonlar: ${f.length} / 5.` + (f.includes('beyond') ? '' : ' Biri, kimsenin geri dönmediği yerde.'); show('end'); setTimeout(() => G.st === 'end' && $('#again').focus(), 900);
}

/* ---------- çizim ---------- */
const NEAR = .03, FAR = 80; let frameNo = 0;
function render(now, dt) {
  resize(); const T = G.st === 'tunnel' || G.st === 'write', asp = W / H; let fov = asp < 1 ? 78 : 66, cam, f, showShip = true, st = now;
  const flying = G.st === 'play' || G.st === 'pause';
  if (T) { cam = [-G.sx * .72, G.sy * .72 + .2, -1.05]; f = norm([G.sx * .1, -.07, 1]); fov += 16 * (G.age || 0) }
  else if (flying) {
    frameAt(G.th); const half = Math.atan(Math.tan(fov * Math.PI / 360) * asp), yaw = Math.min(.66, half * .74), base = posOf(G.th, G.cr, G.cy), dir = add([F[0] * Math.cos(yaw), 0, F[2] * Math.cos(yaw)], O, -Math.sin(yaw));
    const pi = clamp(-.13 - G.cy * .06, -.32, .1); f = norm(add(dir, [0, 1, 0], pi)); cam = add(add(base, dir, -(1.08 + .22 * G.boosting)), [0, 1, 0], .27); fov += 10 * G.boosting + clamp((3 - G.r) * 7, 0, 14);
  } else { // sinema kamerası
    const a = st * .022 + 2.2, r = 13.4 + Math.sin(st * .05) * 1.2, y = 1.55 + Math.sin(st * .037) * .7; cam = posOf(a, r, y); const o = norm(cam), side = [-Math.sin(a), 0, -Math.cos(a)];
    f = norm(add(add([-o[0], -o[1], -o[2]], side, asp > 1 && G.st === 'title' ? .2 : 0), [0, 1, 0], G.st === 'title' ? (asp > 1 ? -.24 : -.3) : 0)); fov = asp < 1 ? 74 : 50; showShip = false;
  }
  if (FX.shake > 0 && !calm) { const s = FX.shake * FX.shake * .035; cam = add(cam, [rnd(-s, s), rnd(-s, s), rnd(-s, s)]) }
  let rt = norm(cross(f, [0, 1, 0])), up_ = cross(rt, f); const roll = flying ? -G.bank * .1 + .05 : T ? Math.sin(now * .3) * .1 : .09, c = Math.cos(roll), s = Math.sin(roll);
  [rt, up_] = [add([rt[0] * c, rt[1] * c, rt[2] * c], up_, s), add([up_[0] * c, up_[1] * c, up_[2] * c], rt, -s)];
  const tan = Math.tan(fov * Math.PI / 360), view = [...rt, ...up_, ...f], A_ = (FAR + NEAR) / (FAR - NEAR), B = -2 * FAR * NEAR / (FAR - NEAR);
  const row = (v, k) => [v[0] * k, v[1] * k, v[2] * k, -dot(v, cam) * k], X = row(rt, 1 / (tan * asp)), Y = row(up_, 1 / tan), Z = row(f, A_), Q = row(f, 1); Z[3] += B;
  const VP = []; for (let i = 0; i < 4; i++) VP.push(X[i], Y[i], Z[i], Q[i]);
  const sa = now * .013 + 4.2; Object.assign(Shared, {uTime: now % 3600, uCam: cam, uStar: [Math.cos(sa) * 18, 2.6, Math.sin(sa) * 18], uTunnel: T ? 1 : 0, uView: view, uTan: tan, uVP: VP, uF: f});

  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  into(back); use(T ? P.tunnel : P.hole, {uRes: [back.w, back.h], uJit: (frameNo++ * .618034) % 1, uSteps: gfx === 1 ? 260 : gfx === 2 ? 110 : 170, uFlow: G.flow || 0, uAge: G.age || 0}); tri();
  gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, W, H); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  use(P.copy, {uT: back.t, uRes: [W, H]}); tri();

  // katı nesneler
  spN = 0; gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const fade = o => T ? clamp((15.5 - o.z) / 4, 0, 1) : clamp((Math.min(9.5 / G.r, 1.45) * 1.05 - (o.th - G.th)) * o.r / 1.6, 0, 1) * (o.v === undefined ? 1 : clamp(1 + ((o.th - G.th) * o.r + .15) * 2.5, 0, 1));
  if (G.rocks.length) { use(P.rock, {}); for (const o of G.rocks) { if (!o.w_) continue; const m = rocks[o.k]; put(P.rock, 'uPos', o.w_); put(P.rock, 'uRot', rotAxis(o.ax, o.a)); put(P.rock, 'uSc', o.q.map(q => q * o.s)); put(P.rock, 'uSeed', o.seed); put(P.rock, 'uHeat', clamp((6.5 - o.r) / 4, 0, 1)); put(P.rock, 'uFade', fade(o)); gl.bindVertexArray(m.v); gl.drawArrays(gl.TRIANGLES, 0, m.n) } }
  if (G.gems.length) { use(P.gem, {}); gl.bindVertexArray(gemMesh.v); for (const g of G.gems) { if (!g.w) continue; const k = clamp(g.v, 0, 1), tint = T ? [.5, 1.1, 2.2] : [1.7, lerp(1.25, .95, k), lerp(.75, 1.5, k)], q = .06 + .03 * k, a = fade(g); put(P.gem, 'uPos', g.w); put(P.gem, 'uRot', rotAxis(norm([.3, 1, .2]), g.a)); put(P.gem, 'uSc', [q, q * 1.35, q]); put(P.gem, 'uTint', tint); put(P.gem, 'uFade', a); gl.drawArrays(gl.TRIANGLES, 0, gemMesh.n); const b = (.3 + .08 * Math.sin(g.a * 2)) * a; spark(g.w, g.w, .2 + .08 * k, tint[0] * b, tint[1] * b, tint[2] * b, .8) } }
  if (showShip && !(G.dead && G.why !== 'oxy') && !(T && G.tt < 2)) {
    use(P.ship, {uRes: [W, H], uPos: ship.p, uShip: ship.R, uScale: S, uThr: G.boosting, uHit: FX.hit, uNF: [NEAR, FAR]});
    const d = add(ship.p, cam, -1), z = dot(d, f); if (z > .1) { const R = S * 1.45 / z / tan * H / 2, x = (dot(d, rt) / z / tan / asp * .5 + .5) * W, y = (dot(d, up_) / z / tan * .5 + .5) * H; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(x - R * 1.1), Math.floor(y - R * 1.1), Math.ceil(R * 2.2), Math.ceil(R * 2.2)); tri(); gl.disable(gl.SCISSOR_TEST) }
    const M = ship.R, loc = (x, y, z_) => [0, 1, 2].map(i => ship.p[i] + (M[i] * x + M[3 + i] * y + M[6 + i] * z_) * S), b = G.boosting, fl = .85 + Math.random() * .3;
    for (const x of [-.3, .3]) { const L = (1.0 + 2.4 * b) * fl; spark(loc(x, -.02, -.85), loc(x, -.02, -.95 - L), S * .16, .25 + 1.6 * b, .7 + .5 * b, 2.2); spark(loc(x, -.02, -.85), loc(x, -.02, -.9 - L * .5), S * .07, 3, 3.4, 5); spark(loc(x, -.02, -.9), loc(x, -.02, -.9), S * (.6 + .5 * b), .3 + .5 * b, .5 + .2 * b, 1.1) }
  }
  // parçacıklar
  for (const p of G.parts) { const k = p.l / p.m; spark(p.p, add(p.p, p.v, .05), p.w, p.c[0] * k, p.c[1] * k, p.c[2] * k) }
  if (flying) { const v = 1.35 + 2.4 / G.r, Lr = .02 + .035 * v + .16 * G.boosting; for (const q of dust) { const z = 5 * (1 - ((q.z + G.th * G.r0s) % 1)) - 1; const th = G.th + z / G.cr, r = G.cr + q.x * 2.2, y = G.cy + q.y * 1.5; if (r < 1.2) continue; const w = posOf(th, r, y), e = clamp((4 - z) / 1.5, 0, 1) * .28, hot = clamp(1 - Math.abs(y) * 1.4, 0, 1); spark(w, add(w, F, Lr), .0035, (.8 + hot) * e, (.7 + hot * .2) * e, (.9 - hot * .4) * e) } }
  if (spN) { gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); use(P.spark, {uRes: [W, H]}); gl.bindBuffer(gl.ARRAY_BUFFER, spBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sp, 0, spN * 11); gl.bindVertexArray(spVAO); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spN); gl.depthMask(true) }
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);

  // ışık taşması
  let src = scene.t; bloom.forEach((b, i) => { into(b); use(P.down, {uT: src, uRes: [b.w, b.h], uFirst: i ? 0 : 1}); tri(); src = b.t });
  const n = bloom.length; let prev = bloom[n - 1].t;
  for (let i = n - 2; i >= 0; i--) { const u = bloom.up[i]; into(u); use(P.copy, {uT: bloom[i].t, uRes: [u.w, u.h]}); tri(); gl.enable(gl.BLEND); gl.blendColor(.62, .62, .62, 1); gl.blendFunc(gl.CONSTANT_COLOR, gl.ONE_MINUS_CONSTANT_COLOR); use(P.up, {uT: prev, uRes: [u.w, u.h]}); tri(); gl.disable(gl.BLEND); prev = u.t }
  const eT = T ? 1.15 : flying ? lerp(.7, 1.1, clamp((G.r - 2) / 8, 0, 1)) : 1.1; FX.exp += (eT - FX.exp) * .04;
  into(null); const pf = flying ? [clamp(.5 + dot(F, rt) / Math.max(.2, dot(F, f)) / tan / asp * .5, .2, .95), .5] : [.5, .5];
  use(P.final, {uT: scene.t, uB: prev, uS: bloom[Math.min(4, n - 1)].t, uRes: [W, H], uFocus: pf, uExp: FX.exp, uBlur: FX.blur, uCA: 1 + 4 * FX.hit + 2 * FX.blur, uGlitch: calm ? 0 : FX.hit * .8, uWhite: FX.white * (G.st === 'write' ? .0 : 1), uBlack: FX.black, uSat: 1.08}); tri();
}

/* ---------- döngü ---------- */
G.r0s = .2; let last = 0, clock = 0;
function update(dt) {
  if (G.st === 'play') { play(dt); msgTick(dt) } else if (G.st === 'tunnel') { tunnel(dt); msgTick(dt) }
  if (G.st === 'play' || G.st === 'tunnel') hud(dt);
  if (G.st !== 'pause') G.parts = G.parts.filter(p => { p.l -= dt; p.p = add(p.p, p.v, dt); p.v = p.v.map(x => x * (1 - dt * 1.2)); return p.l > 0 });
  if (G.st === 'write') G.flow += dt * .6, FX.white = 0;
  if (!G.dead && G.st !== 'tunnel') FX.black = Math.max(0, FX.black - dt * .7);
  if (G.st === 'end') FX.white = Math.max(0, FX.white - dt * .5);
  FX.hit = Math.max(0, FX.hit - dt * 2.2); FX.shake = Math.max(0, FX.shake - dt * 1.5);
  if (goalT > 0 && (goalT -= dt) <= 0) goalEl.style.opacity = 0;
  if (A.x && G.st !== 'pause') { if ((chT += dt) > 11) { chT = 0; chord((chI + 1) % CH.length) }
    const f = G.st === 'play', t = G.st === 'tunnel', near = f ? clamp((9 - G.r) / 7, 0, 1) : 0;
    if (!t || G.tt > 2.2) { setG(A.bed.gain, t ? .5 : .34 + near * .16, 1); setG(A.lp.frequency, t ? 1800 : 420 + near * 1500, .6) }
    setG(A.ng.gain, f ? .10 + near * .22 + G.boosting * .3 : 0, .2); setG(A.nf.frequency, 180 + near * 260 + (G.boosting || 0) * 700, .2) }
}
function frame(t) {
  const ms_ = t - last; last = t; const dt = Math.min(.05, ms_ / 1000); if (!document.hidden) adapt(ms_);
  if (G.st !== 'pause') clock += dt; update(dt); render(clock, dt); requestAnimationFrame(frame);
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload() });

function boot() {
  try {
    for (const k in P) ready(P[k]);
    const N = 1024, tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, N, N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.viewport(0, 0, N, N); use(P.noise, {uRes: [N, N]}); tri(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
    const C = 768, sky = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 10, FMT, C, C); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.viewport(0, 0, C, C);
    [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]].forEach((m, i) => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, sky, 0); use(P.neb, {uRes: [C, C], uView: m}); tri() });
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    Shared.uNoise = tex; Shared.uSky = sky;
  } catch (e) { console.error(e); $('#load').textContent = 'Ekran kartı gölgelendiricileri derleyemedi. Tarayıcını ya da ekran kartı sürücünü güncelleyip yeniden dene.'; return }
  FX.black = 1; show('title'); $('#load').style.opacity = 0; $('#load').style.pointerEvents = 'none'; requestAnimationFrame(t => { last = t; frame(t) });
}
window.ufuk = {G, FX, update, render, start, enter, finish, keys};
requestAnimationFrame(() => setTimeout(boot, 30));
}
}
