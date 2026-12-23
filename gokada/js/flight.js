/* Gökada — uçuş: yardımlı ve serbest denetim, su üstünde gidiş, çarpışma, kameralar */
'use strict';
(() => {
const V = G.V, Q = G.Q, W = G.world, g = 9.81;
const S = G.fly = { p: [0, 100, 0], v: [0, 0, 0], q: [0, 0, 0, 1], yaw: 0, pit: 0, rol: 0, wr: 0, wp: 0, wy: 0, spd: 0, thr: 0, boost: 1, boosting: false, water: true, stall: 0, g: 1, ail: 0, elev: 0, rud: 0, prop: 0, rpm: 0, safe: [], ev: [], air: 0, usta: false, frozen: false, spray: 0 };
const fwd = () => Q.rot(S.q, [0, 0, -1]); S.fwd = fwd; const emit = (t, o) => S.ev.push([t, o || {}]);
S.set = (p, yaw, water, spd) => { S.p = p.slice(); S.yaw = yaw; S.pit = 0; S.rol = 0; S.wr = S.wp = S.wy = 0; S.water = !!water; S.spd = spd == null ? (water ? 0 : 48) : spd; S.q = Q.euler(yaw, 0, 0); S.v = V.mul(fwd(), S.spd); S.thr = water ? 0 : .7; S.air = 0; S.safe = []; S.stall = 0; S.frozen = false; S.bob = 0; };
const sea = (x, z) => W.hAt(x, z) < -.45; const wh = (x, z) => G.ocean && G.ocean.height ? G.ocean.height(x, z, G.time) : 0;
S.agl = () => S.p[1] - Math.max(W.hAt(S.p[0], S.p[2]), 0);
const PT = [[0, .2, -4.2], [-5.2, 1.2, -.4], [5.2, 1.2, -.4], [0, 1.6, 4.2], [0, -.6, .6], [0, 2.4, -.4]];
// yapı çarpışması
const hitObj = p => { const P = G.places; for (const c of P.col) { const dx = p[0] - c.x, dz = p[2] - c.z; if (dx * dx + dz * dz < c.r * c.r && p[1] > c.y0 && p[1] < c.y1) return c; } const b = P.bridge; if (b && Math.abs(p[2] - b.z) < 5.4 && p[0] > b.x0 && p[0] < b.x1) { if (p[1] > b.y0 && p[1] < b.y1 + 1) return b; for (const [x, r] of b.piers) if (Math.abs(p[0] - x) < r && p[1] < b.y0) return b; if ((p[0] < b.open[0] || p[0] > b.open[1]) && p[1] < b.y0) return b; for (const c of [699.5, 738, 776.5]) { const dx = Math.abs(p[0] - c); if (dx < 15.2 && p[1] > 74 + Math.sqrt(15.2 * 15.2 - dx * dx)) return b; } } const a = P.arch; if (a) { const dx = p[0] - a.x, dz = p[2] - a.z; if (Math.abs(dz) < 13 && Math.abs(dx) < a.R + 17) { const y = p[1] + 5, r = Math.hypot(dx, y / 1.18), rr = 8.2 + 7.5 * Math.pow(Math.abs(dx) / Math.max(r, 1), 2.2); if (Math.abs(r - a.R) < rr * .95 && Math.abs(dz) < rr) return a; } } return null; };
S.hitObj = hitObj;
const crash = k => { if (S.frozen) return; emit('carpma', { p: S.p.slice(), k, v: S.spd }); S.frozen = true; };
S.recover = () => { // son güvenli noktaya taşı
  const s = S.safe.length ? S.safe[Math.max(0, S.safe.length - 3)] : { p: [S.p[0], 200, S.p[2]], yaw: S.yaw }; let best = null; for (let i = 0; i < 12; i++) { const a = s.yaw + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * .52, d = [-Math.sin(a), -Math.cos(a)]; let m = 0; for (let k = 40; k < 700; k += 40) m = Math.max(m, W.hAt(s.p[0] + d[0] * k, s.p[2] + d[1] * k) - k * .1); if (!best || m < best[0] - 12) best = [m, a]; } const y = Math.max(s.p[1], W.hAt(s.p[0], s.p[2]) + 55, 45); S.set([s.p[0], y, s.p[2]], best[1], false, 46); S.frozen = false; };
const air = (dt, c) => {
  const auth = G.clamp((S.spd - 9) / 17, .18, 1), sp = Math.max(S.spd, 24);
  if (!S.usta) {
    let pT = c.y * (S.boosting ? .95 : .80), rT = -c.x * (1.10 - .16 * Math.abs(c.y)); if (S.spd < 25) pT = Math.min(pT, (S.spd - 17) / 8 * .5 - .12);
    const gh = S.agl(); if (gh < 14 && c.y <= .02 && pT < -.12 && W.hAt(S.p[0], S.p[2]) < -.4) pT = Math.max(pT, -.06 - gh * .035); // suya yaklaşırken burnu yumuşat
    S.wr = G.damp(S.wr, G.clamp((rT - S.rol) * 3.3, -2.5, 2.5) * auth, 8.5, dt); S.wp = G.damp(S.wp, G.clamp((pT - S.pit) * 2.5, -1.15, 1.15) * auth, 6.5, dt); const yr = g * Math.tan(G.clamp(S.rol, -1.25, 1.25)) / sp * 1.42 - c.r * .35; S.wy = G.damp(S.wy, yr, 6, dt);
    S.rol += S.wr * dt; S.pit = G.clamp(S.pit + S.wp * dt, -1.35, 1.35); S.yaw = G.wrap(S.yaw + S.wy * dt); S.q = Q.euler(S.yaw, S.pit, S.rol); S.g = G.damp(S.g, 1 / Math.max(.3, Math.cos(S.rol)) + S.wp * S.spd / g, 6, dt); S.ail = G.damp(S.ail, G.clamp((rT - S.rol) * .9, -.38, .38), 10, dt); S.elev = G.damp(S.elev, G.clamp((pT - S.pit) * .8 + Math.abs(S.rol) * .12, -.4, .4), 10, dt); S.rud = G.damp(S.rud, G.clamp(-c.x * .16 - c.r * .4, -.4, .4), 8, dt);
  } else {
    S.wr = G.damp(S.wr, -c.x * 2.9 * auth, 7, dt); S.wp = G.damp(S.wp, c.y * 1.45 * auth, 6, dt); S.wy = G.damp(S.wy, -c.r * .75 * auth, 5, dt); const w = [S.wp, S.wy, S.wr], l = V.len(w); if (l > 1e-5) S.q = Q.norm(Q.mul(S.q, Q.axis(V.mul(w, 1 / l), l * dt)));
    const f = fwd(), r = Q.rot(S.q, [1, 0, 0]), u = Q.rot(S.q, [0, 1, 0]); if (S.spd < 24) { const k = (24 - S.spd) * .05 * dt; S.q = Q.norm(Q.mul(Q.axis(V.norm(V.cross(f, [0, -1, 0]).map((v, i) => v + (i === 0 ? 1e-5 : 0))), k), S.q)); }
    S.pit = Math.asin(G.clamp(f[1], -1, 1)); if (Math.abs(f[1]) < .995) S.yaw = Math.atan2(-f[0], -f[2]); S.rol = Math.atan2(r[1], u[1]); S.g = G.damp(S.g, 1 + S.wp * S.spd / g, 6, dt); S.ail = G.damp(S.ail, -c.x * .38, 10, dt); S.elev = G.damp(S.elev, c.y * .4, 10, dt); S.rud = G.damp(S.rud, -c.r * .4, 8, dt); }
  const f = fwd(); let d = S.spd > .5 ? V.mul(S.v, 1 / Math.max(V.len(S.v), .01)) : f; d = V.norm(V.mix(d, f, 1 - Math.exp(-dt * (S.usta ? 2.7 : 3.6) * auth)));
  const T = S.thr * 11.2 + (S.boosting ? 13 : 0), kd = .00296 * (1 + .10 * Math.max(0, S.g - 1.2)) * (c.brake ? 2.6 : 1); S.spd = Math.max(4, S.spd + (T - kd * S.spd * S.spd - g * d[1] * .82) * dt); S.v = V.mul(d, S.spd);
  S.stall = G.smooth(21, 15, S.spd); if (S.stall > 0) { S.v[1] -= g * S.stall * dt * 2.2; S.spd = Math.max(4, V.len(S.v)); }
  if (S.p[1] > 3500) S.v[1] = Math.min(S.v[1], (3700 - S.p[1]) * .08); const tb = (G.env.wind * .012 + G.env.rain * .25) * G.smooth(1500, 60, S.p[1]); const t = G.time; S.shk = [Math.sin(t * 2.3) * Math.sin(t * 1.1 + 2) * tb, Math.sin(t * 1.9 + 1) * Math.sin(t * .83) * tb]; S.p = V.mad(S.p, S.v, dt); S.p[1] += S.shk[0] * dt * 2; S.air += dt;
  // suya temas
  if (sea(S.p[0], S.p[2])) { const y = wh(S.p[0], S.p[2]), h = S.p[1] - y; if (h < .62) { const sink = -S.v[1], bad = sink > 15 || S.pit < -.62 || Math.abs(S.rol) > 1.05; if (bad) return crash('su'); S.water = true; S.p[1] = y + .6; const f2 = Math.hypot(S.v[0], S.v[2]); emit('inis', { sink, v: f2, air: S.air, p: S.p.slice() }); S.spd = f2 * .93; S.splash = Math.min(1.6, .35 + sink * .14 + f2 * .008); S.yaw = Math.atan2(-S.v[0], -S.v[2]); S.pit = Math.max(S.pit, -.03); S.bob = -sink * .16; S.wr = S.wp = 0; return; } }
  for (const l of PT) { const p = V.add(S.p, Q.rot(S.q, l)); if (p[1] < W.hAt(p[0], p[2]) - .15) return crash('kara'); if (hitObj(p)) return crash('yapi'); }
};
const water = (dt, c) => {
  const sp = Math.abs(S.spd), pl = G.smooth(7, 21, sp), T = S.thr * 10.5 + (S.boosting ? 9 : 0) - (c.brake ? (S.spd > .4 ? 7 : .9) : 0); S.spd += (T - S.spd * (.30 - .18 * pl) - S.spd * sp * .0062) * dt; if (S.thr < .02 && !c.brake && sp < .25) S.spd *= Math.exp(-dt * 2); S.spd = Math.max(S.spd, -2.2);
  const st = c.x * (1 - .55 * pl) * G.smooth(.15, 3.5, sp) * Math.sign(S.spd || 1) * .85 + (sp < 1.2 && S.thr > .03 ? c.x * .25 : 0); S.wy = G.damp(S.wy, -st, 3.2, dt); S.yaw = G.wrap(S.yaw + S.wy * dt); const s = Math.sin(S.yaw), k = Math.cos(S.yaw), d = [-s, 0, -k]; S.v = [d[0] * S.spd, 0, d[2] * S.spd]; const np = V.mad(S.p, S.v, dt);
  const drift = sp < 1.5 ? .0 : 0; void drift; if (!sea(np[0] + d[0] * 4 * Math.sign(S.spd), np[2] + d[2] * 4 * Math.sign(S.spd)) || !sea(np[0], np[2])) { const e = 24, gx = W.bil(W.sd, S.p[0] + e, S.p[2]) - W.bil(W.sd, S.p[0] - e, S.p[2]), gz = W.bil(W.sd, S.p[0], S.p[2] + e) - W.bil(W.sd, S.p[0], S.p[2] - e), l = Math.hypot(gx, gz) || 1; if (sp > 9) { emit('karaya', {}); } S.spd = Math.sign(S.spd) * Math.min(sp, 1.4) * .6; np[0] = S.p[0] + gx / l * dt * 3; np[2] = S.p[2] + gz / l * dt * 3; }
  const hc = hitObj([np[0] + d[0] * 3.5, np[1] + .5, np[2] + d[2] * 3.5]) || hitObj([np[0], np[1] + .5, np[2]]); if (hc) { S.spd *= -.25; np[0] = S.p[0]; np[2] = S.p[2]; }
  for (const f of G.places.float) { const dx = np[0] - f.x, dz = np[2] - f.z, r = f.L * .55 + 2.6, l = Math.hypot(dx, dz); if (l < r) { np[0] = f.x + dx / l * r; np[2] = f.z + dz / l * r; S.spd *= Math.exp(-dt * 3); } }
  S.p[0] = np[0]; S.p[2] = np[2]; const L = 3.4, y0 = wh(S.p[0], S.p[2]), yf = wh(S.p[0] + d[0] * L, S.p[2] + d[2] * L), yb = wh(S.p[0] - d[0] * L, S.p[2] - d[2] * L), yl = wh(S.p[0] - k * 3.6, S.p[2] + s * 3.6), yr = wh(S.p[0] + k * 3.6, S.p[2] - s * 3.6); S.bob = G.damp(S.bob || 0, 0, 2.6, dt) * Math.cos(dt * 5); const ty = (y0 * 2 + yf + yb) / 4 * (1 - .35 * pl) + G.mix(.27, .60, pl) + S.bob * .5; S.p[1] = G.damp(S.p[1], ty, 9, dt);
  const hump = Math.exp(-Math.pow((sp - 11) / 5, 2)) * .10, pT = Math.atan2(yf - yb, 2 * L) * (1 - .55 * pl) + hump + pl * .035 + Math.max(0, c.y) * .07 * pl, rT = Math.atan2(yr - yl, 7.2) * (.9 - .5 * pl) - c.x * .09 * pl * Math.sign(S.spd) + Math.sin(G.time * .8) * .01; S.pit = G.damp(S.pit, pT, 5, dt); S.rol = G.damp(S.rol, G.clamp(rT, -.22, .22), 4, dt); S.q = Q.euler(S.yaw, S.pit, S.rol); S.g = 1; S.stall = 0; S.air = 0;
  S.ail = G.damp(S.ail, -c.x * .3, 8, dt); S.elev = G.damp(S.elev, c.y * .4, 8, dt); S.rud = G.damp(S.rud, -c.x * .4, 8, dt);
  if (S.spd > 23.5 && (c.y > .12 || S.spd > 31)) { S.water = false; S.v[1] = 2.2; S.pit = Math.max(S.pit, .07); S.p[1] += .12; S.wp = .1; emit('kalkis', { v: S.spd }); }
};
S.step = (dt, I) => {
  if (S.frozen) return; const c = { x: I.x, y: I.y, r: I.rud, brake: I.brake };
  if (I.thr) S.thr = G.clamp(S.thr + I.thr * dt * .55, 0, 1); if (S.water && I.boost && S.thr < 1) S.thr = Math.min(1, S.thr + dt * .9); S.boosting = I.boost && S.boost > .015 && !S.lock; if (S.boosting) { S.boost = Math.max(0, S.boost - dt * .125); if (S.boost <= .015) S.lock = true; } else S.boost = Math.min(1, S.boost + dt * .065); if (S.lock && S.boost > .18) S.lock = false;
  // harita sınırı: yumuşakça geri çevir
  const R = Math.hypot(S.p[0], S.p[2]); S.edge = G.smooth(7600, 8600, R); if (S.edge > 0 && !S.water) { const to = Math.atan2(S.p[0], S.p[2]), e = G.wrap(to - S.yaw); if (Math.abs(e) > .5) c.x = G.mix(c.x, G.clamp(-e * 1.4, -1, 1), S.edge); }
  let n = Math.max(1, Math.ceil(dt / .0125)); n = Math.min(n, 12); const h = dt / n; for (let i = 0; i < n && !S.frozen; i++) S.water ? water(h, c) : air(h, c);
  S.rpm = G.damp(S.rpm, .16 + S.thr * .72 + (S.boosting ? .22 : 0), 3.5, dt); S.prop = (S.prop + S.rpm * 190 * dt) % 6.2832;
  S.sT = (S.sT || 0) + dt; if (!S.water && S.sT > 1 && S.agl() > 22) { S.sT = 0; S.safe.push({ p: S.p.slice(), yaw: S.yaw }); if (S.safe.length > 6) S.safe.shift(); }
  if (S.water && S.sT > 1 && Math.abs(S.spd) < 20) { S.sT = 0; S.safe = [{ p: [S.p[0], 50, S.p[2]], yaw: S.yaw }]; }
};

// ───────── kameralar ─────────
const C = G.camera = { mode: 0, y: 0, p: 0, r: 0, d: 13, fov: 58, sh: 0, names: ['Takip', 'Yakın takip', 'Kokpit', 'Sinema', 'Kanat'], list: 5, cine: null };
C.snap = () => { C.y = S.yaw; C.p = S.pit * .6; C.r = 0; C.cine = null; C.cut = true; };
C.shake = k => { C.sh = Math.max(C.sh, k); };
const smoothNoise = (t, s) => Math.sin(t * 13.7 + s) * .5 + Math.sin(t * 23.1 + s * 2.3) * .3 + Math.sin(t * 41.3 + s * 5.1) * .2;
C.update = (dt, I) => {
  const cam = G.cam, t = G.time, A = innerWidth / innerHeight < .8 ? 1.35 : 1; C.cut = false; let q, p, fov = C.baseFov || 58; C.sh = G.damp(C.sh, 0, 3.2, dt); const vib = (G.set.sarsinti === false ? 0 : 1) * (C.sh + (S.boosting ? .10 : 0) + S.stall * .25 + (S.water ? G.smooth(5, 25, S.spd) * .10 : 0)); const f = fwd(), lx = I.lookX, ly = I.lookY; let hide = false;
  if (C.mode === 0 || C.mode === 1) {
    const vy = S.water || S.spd < 6 ? S.yaw : Math.atan2(-S.v[0], -S.v[2]), vp = S.water ? 0 : Math.asin(G.clamp(S.v[1] / Math.max(S.spd, 1), -1, 1)), k = C.mode ? 6.5 : 4.2; C.y += G.wrap(vy - C.y) * (1 - Math.exp(-dt * k)); C.p = G.damp(C.p, vp * .86, k * .9, dt); C.r = G.damp(C.r, S.usta && Math.abs(S.rol) > 1.3 ? 0 : S.rol * (C.mode ? .42 : .30), 5, dt); C.d = G.damp(C.d, (C.mode ? 9.2 : 13.2) * A + G.clamp(S.spd - 40, -20, 60) * .055 + (S.boosting ? 1.6 : 0), 2.4, dt); if (C.free) C.d = C.free;
    const qy = Q.euler(C.y + lx, C.p + ly * .9 - .02, 0), d = Q.rot(qy, [0, 0, -1]), h = C.mode ? 2.0 : 3.1, at = V.add(S.p, [0, 1.0, 0]); p = V.add(V.mad(at, d, -C.d), [0, h * (1 - Math.min(1, Math.abs(ly) * 1.2)), 0]); const gy = Math.max(W.hAt(p[0], p[2]) + 2.4, wh(p[0], p[2]) + 1.25); if (p[1] < gy) p[1] = gy; const aim = V.mad(at, d, 9 + C.d * .5); q = Q.mul(G.lookQuat(V.sub(aim, p), [0, 1, 0]), Q.axis([0, 0, 1], C.r)); fov += G.clamp((S.spd - 45) * .16, -3, 9) + (S.boosting ? 5 : 0);
  } else if (C.mode === 2) { hide = true; p = V.add(S.p, Q.rot(S.q, [0, 1.235, -2.30])); q = Q.mul(S.q, Q.euler(lx + S.wy * .10, G.clamp(ly, -.9, 1.2) - .03, 0)); fov += 8; }
  else if (C.mode === 4) { p = V.add(S.p, Q.rot(S.q, [-6.4, 2.5, 3.6])); q = Q.mul(S.q, Q.euler(-.62 + lx, -.13 + ly, 0)); fov += 2; }
  else { const c = C.cine; let nw = !c || t > c.t1 || V.dist(c.p, S.p) > c.R; if (nw) { const sd = Math.random() < .5 ? -1 : 1, T = 2.6 + Math.random() * 1.4, r = [Math.cos(S.yaw), 0, -Math.sin(S.yaw)], b = V.add(V.mad(S.p, S.v, T), V.mul(r, sd * (10 + Math.random() * 22))); b[1] += (Math.random() - .35) * 16; b[1] = Math.max(b[1], W.hAt(b[0], b[2]) + 3, 2.2); C.cine = { p: b, t1: t + 11, R: Math.max(150, S.spd * T * 1.25 + 40) }; C.cut = true; } p = C.cine.p.slice(); const at = V.add(S.p, [0, .8, 0]), D = V.dist(at, p); q = G.lookQuat(V.sub(at, p), [0, 1, 0]); C.cf = nw ? 0 : C.cf; const ft = G.clamp(2 * Math.atan(9.5 * A / D) * 57.3, 13, 62); C.fc = nw ? ft : G.damp(C.fc, ft, 3, dt); fov = C.fc; }
  if (C.pm !== C.mode) { C.cut = true; C.pm = C.mode; } if (vib > .003) q = Q.mul(q, Q.euler(smoothNoise(t, 1) * vib * .022, smoothNoise(t, 7) * vib * .022, smoothNoise(t, 13) * vib * .016)); cam.p = p; cam.q = q; cam.fov = fov * Math.PI / 180 * (A > 1 ? 1.12 : 1); cam.focus = V.add(S.p, V.mul(f, 3)); cam.near = C.mode === 2 ? .12 : .6; C.hidePilot = hide;
};
})();
