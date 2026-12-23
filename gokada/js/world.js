/* Gökada — dünya verisi: yükseklik haritası çözümü, sorgular, maskeler */
'use strict';
(() => {
const W = G.world = { S: 12288, H: 6144, sea: 0 };
// ortanca öngörücülü akışı aç
W.load = async prog => {
  const D = G.data, N = D.n; prog && prog(.02);
  const lo = await G.inflate(G.b64(D.h)); prog && prog(.25); await G.tick();
  const esc8 = await G.inflate(G.b64(D.e)), esc = new Uint16Array(esc8.buffer, 0, esc8.byteLength >> 1), a8 = await G.inflate(G.b64(D.a)); D.h = D.e = D.a = null; prog && prog(.35);
  const q = new Int32Array(N * N); let ei = 0, i = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      let z = lo[i]; if (z === 255) z = esc[ei++]; const r = z & 1 ? -((z + 1) >> 1) : z >> 1; let p = 0;
      if (y === 0) p = x ? q[i - 1] : 0; else if (x === 0) p = q[i - N];
      else { const a = q[i - 1], b = q[i - N], c = q[i - N - 1], mx = a > b ? a : b, mn = a > b ? b : a; p = c >= mx ? mn : c <= mn ? mx : a + b - c; }
      q[i] = p + r;
    }
    if ((y & 511) === 511) { prog && prog(.35 + .4 * y / N); await G.tick(); }
  }
  let n = N, k = 1; if (G.Q0 && G.Q0.half) { n = N / 2; k = 2; }
  const h = new Float32Array(n * n); if (k === 1) for (let j = 0; j < n * n; j++) h[j] = q[j] * D.step + D.lo; else for (let y = 0, j = 0; y < n; y++) for (let x = 0; x < n; x++, j++) { const o = y * 2 * N + x * 2; h[j] = (q[o] + q[o + 1] + q[o + N] + q[o + N + 1]) * .25 * D.step + D.lo; }
  W.N = n; W.dx = W.S / n; W.h = h; await G.tick();
  // yardımcı düzlemler
  const m = D.m; W.m = m; W.flow = a8.subarray(0, m * m); W.sed = a8.subarray(m * m, 2 * m * m); W.clf = a8.subarray(2 * m * m, 3 * m * m); W.id = a8.subarray(3 * m * m, 4 * m * m); prog && prog(.8);
  W.coast(); prog && prog(.9); await G.tick(); W.biomes(); prog && prog(1);
};
W.hAt = (x, z) => { const N = W.N, u = (x + W.H) / W.dx - .5, v = (z + W.H) / W.dx - .5, xi = Math.floor(u), zi = Math.floor(v); if (xi < 0 || zi < 0 || xi >= N - 1 || zi >= N - 1) return -45; const fx = u - xi, fz = v - zi, i = zi * N + xi, h = W.h; const a = h[i], b = h[i + 1], c = h[i + N], d = h[i + N + 1]; return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };
W.nAt = (x, z, e = 3) => { const a = W.hAt(x - e, z), b = W.hAt(x + e, z), c = W.hAt(x, z - e), d = W.hAt(x, z + e); return G.V.norm([a - b, 2 * e, c - d]); };
W.mAt = (arr, x, z) => { const m = W.m, xi = G.clamp(Math.floor((x + W.H) / W.S * m), 0, m - 1), zi = G.clamp(Math.floor((z + W.H) / W.S * m), 0, m - 1); return arr[zi * m + xi]; };
W.bil = (arr, x, z) => { const m = W.m, u = G.clamp((x + W.H) / W.S * m - .5, 0, m - 1.001), v = G.clamp((z + W.H) / W.S * m - .5, 0, m - 1.001), xi = u | 0, zi = v | 0, fx = u - xi, fz = v - zi, i = zi * m + xi; return G.mix(G.mix(arr[i], arr[i + 1], fx), G.mix(arr[i + m], arr[i + m + 1], fx), fz); };
// işaretli kıyı mesafesi (m): + deniz, - kara
W.coast = () => {
  const m = W.m, k = W.N / m, INF = 1e12, land = new Uint8Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) land[y * m + x] = W.h[(y * k + (k >> 1)) * W.N + x * k + (k >> 1)] > 0 ? 1 : 0;
  const edt = v0 => { const f = new Float32Array(m * m); for (let i = 0; i < m * m; i++) f[i] = land[i] === v0 ? 0 : INF; const g = new Float32Array(m), v = new Int32Array(m), z = new Float32Array(m + 1);
    const run = (o, st) => { for (let i = 0; i < m; i++) g[i] = f[o + i * st]; let q = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let i = 1; i < m; i++) { let s; do { const r = v[q]; s = ((g[i] + i * i) - (g[r] + r * r)) / (2 * i - 2 * r); } while (s <= z[q] && --q > -1); q++; v[q] = i; z[q] = s; z[q + 1] = INF; } q = 0; for (let i = 0; i < m; i++) { while (z[q + 1] < i) q++; f[o + i * st] = (i - v[q]) * (i - v[q]) + g[v[q]]; } };
    for (let x = 0; x < m; x++) run(x, m); for (let y = 0; y < m; y++) run(y * m, 1); return f; };
  const a = edt(1), b = edt(0), c = W.S / m, sd = new Float32Array(m * m); for (let i = 0; i < m * m; i++) sd[i] = (Math.sqrt(a[i]) - Math.sqrt(b[i])) * c;
  const t = new Float32Array(m * m); for (let p = 0; p < 2; p++) { const s = p ? t : sd, d = p ? sd : t; for (let y = 1; y < m - 1; y++) for (let x = 1; x < m - 1; x++) { const i = y * m + x; d[i] = (s[i] * 4 + (s[i - 1] + s[i + 1] + s[i - m] + s[i + m]) * 2 + s[i - m - 1] + s[i - m + 1] + s[i + m - 1] + s[i + m + 1]) / 16; } } W.sd = sd;
};
const GOKCE = 0, PERI = 1, KOR = 2, ZEYTIN = 3, KALE = 4, YARIK = 5, LAGUN = 6, FENER = 7; W.ID = { GOKCE, PERI, KOR, ZEYTIN, KALE, YARIK, LAGUN, FENER };
// orman yoğunluğu ve ada malzemesi
W.biomes = () => {
  const m = W.m, c = W.S / m, tuff = new Float32Array(m * m), volc = new Float32Array(m * m), forest = new Float32Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    const i = y * m + x, wx = (x + .5) * c - W.H, wz = (y + .5) * c - W.H, id = W.id[i], h = W.hAt(wx, wz); if (id === PERI) tuff[i] = 1; if (id === KOR) volc[i] = 1; if (h < 1.5) continue;
    const n = W.nAt(wx, wz, 8), sl = n[1], fl = W.flow[i] / 255, cl = W.clf[i] / 255; let f = G.fbm2(wx / 330 + 3, wz / 330, 4, 5) * 1.6 - .42 + fl * .9;
    if (id === GOKCE) f += .28 - .55 * G.smooth(380, 620, h); else if (id === PERI) f -= .38; else if (id === KOR) f += .02 - 1.1 * G.smooth(90, 330, h); else if (id === ZEYTIN) f -= .02; else if (id === KALE) f -= .06; else if (id === YARIK) f += .12; else f -= .25;
    f += .12 * -n[2]; f *= G.smooth(.60, .76, sl) * G.smooth(2.5, 9, h) * (1 - .6 * cl * G.smooth(60, 0, -W.sd[i])); forest[i] = G.clamp(f, 0, 1);
  }
  const blur = (a, it) => { const t = new Float32Array(m * m); for (let p = 0; p < it; p++) { const s = p & 1 ? t : a, d = p & 1 ? a : t; for (let y = 1; y < m - 1; y++) for (let x = 1; x < m - 1; x++) { const i = y * m + x; d[i] = (s[i] * 2 + s[i - 1] + s[i + 1] + s[i - m] + s[i + m]) / 6; } } };
  blur(tuff, 6); blur(volc, 6); W.tuff = tuff; W.volc = volc; W.forest = forest;
};
// köy vb. çevresinde ormanı temizle: [x,z,r]
W.clear = list => { const m = W.m, c = W.S / m; for (const [x, z, r] of list) { const x0 = Math.floor((x - r * 1.3 + W.H) / c), x1 = Math.ceil((x + r * 1.3 + W.H) / c), y0 = Math.floor((z - r * 1.3 + W.H) / c), y1 = Math.ceil((z + r * 1.3 + W.H) / c); for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) { const d = Math.hypot((xx + .5) * c - W.H - x, (y + .5) * c - W.H - z); W.forest[y * m + xx] *= G.smooth(r * .8, r * 1.3, d); } } };
// ışın-arazi kesişimi (kamera ve görüş hattı için)
W.ray = (o, d, max, step = 6) => { for (let t = step; t < max; t += step) { const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t; if (y < W.hAt(x, z)) return t; if (y > 900 && d[1] >= 0) break; } return -1; };
})();
