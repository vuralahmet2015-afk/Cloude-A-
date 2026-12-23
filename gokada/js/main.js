/* Gökada — ana döngü: kare hazırlığı, kalite yönetimi, açılış */
'use strict';
(() => {
G.env = { hour: 17.2, mie: 3.2, fog: 6, fogH: .16, cover: .36, over: 0, rain: 0, wind: 6 };
G.cam = { p: [0, 300, 0], q: [0, 0, 0, 1], fov: 58 * Math.PI / 180, near: .8, far: 90000 };
G.time = 0; const $ = s => document.querySelector(s);
let frame = 0, time = 0, pVP = null, pCam = [0, 0, 0], pExp = 0;
// ───────── tek kare ─────────
G.step = (dt, opt = {}) => {
  const gl = G.gl, R = G.render, C = G.cam, q = G.q; time += dt; frame++; G.time = time; G.dt = dt; G.frameN = frame;
  G.env.camY = C.p[1]; G.atmo.update(G.env);
  const P = G.M4.persp(C.fov, R.w / R.h, C.near, C.far), V = G.M4.view(C.p, C.q), VPn = G.M4.mul(P, V), j = q.taa === false ? [0, 0] : R.jitter(frame), jx = 2 * j[0] / R.w, jy = 2 * j[1] / R.h; const Pj = P.slice(); Pj[8] -= jx; Pj[9] -= jy; const VP = G.M4.mul(Pj, V); if (!pVP || opt.cut) { pVP = VPn; pCam = C.p.slice(); }
  C.VP = VPn; C.fr = G.M4.frustum(VPn); C.V = V; C.P = P;
  const ex = G.atmo.baseExp(G.atmo.el); R.expRatio = pExp ? ex / pExp : 1; pExp = ex;
  G.setFrame({ uVP: VP, uVPn: VPn, uPVP: pVP, uIVP: G.M4.inv(VP), uV: V, uP: P, uIV: G.M4.inv(V), uCam: [...C.p, G.efx.fl[3]], uPCam: [...pCam, 0], uRes: [R.w, R.h, 1 / R.w, 1 / R.h], uJit: [jx, jy, 0, 0], uTime: [time, dt, frame, G.efx.fl[0]], uWind: [.8, .6, G.env.wind, G.efx.fl[1]], uMisc: [C.near, C.far, G.atmo.nightStars, 1] });
  G.clouds.pre(dt); if (opt.cut) G.clouds.cut = true; G.uploadFrame(); pVP = VPn; pCam = C.p.slice();
  G.atmo.luts(G.env.hour); G.terrain.sunUpdate(G.atmo.main, opt.cut || frame < 3); R.bakeOnce();
  G.places.update(time, dt); if (opt.before) opt.before(); G.ocean.sim(time); G.clouds.update(dt, frame, opt.cut); G.shadow.render(frame, opt.cut);
  const T = R.T; T.fG.bind(); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 1, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); G.state({ depth: true, cull: true }); gl.clearBufferfv(gl.DEPTH, 0, [1]);
  G.obj.draw(); G.life.draw(); G.state({ depth: true, cull: true }); G.terrain.select(C.p, C.fr, q.terK || 3); G.terrain.draw(q.bias || 0); G.veg.draw();
  // güneşin ekrandaki yeri ve mercek parlaması
  const s = G.atmo.main, sp = G.M4.pt4(VPn, G.V.mad(C.p, s, 5e4)); let sunS = [0, 0, 0]; if (sp[3] > 0) sunS = [sp[0] / sp[3] * .5 + .5, sp[1] / sp[3] * .5 + .5, 1];
  G.obj.endFrame(); R.after({ lights: G.lights || [], sunS, lens: lens(sunS, s, dt), dt: opt.edt || dt || .016, snap: opt.cut, photo: G.photo && G.photo.on });
};
let lk = 0; const lens = (ss, d, dt) => { let v = 0; if (ss[2] && ss[0] > -.05 && ss[0] < 1.05 && ss[1] > -.05 && ss[1] < 1.05 && G.atmo.el > -.5 && !G.atmo.moonMain) { const c = G.cam.p; v = G.world.ray(c, d, 6000, 45) > 0 ? 0 : 1; v *= 1 - G.smooth(.35, .85, G.env.cover + G.env.over); } lk = G.damp(lk, v, 9, dt || .016); const e = G.atmo.mainCol || [1, 1, 1], m = Math.max(...e, .001); return [lk * (G.set.parlama === false ? 0 : .75), e[0] / m, e[1] / m, e[2] / m]; };
// ───────── oyun mantığı + kare ─────────
const BOS = { x: 0, y: 0, rud: 0, thr: 0, boost: false, brake: false };
G.tickGame = (dt, opt = {}) => {
  const S = G.fly, I = G.input, J = G.game, pd = G.paused && !G.title ? 0 : dt, foto = G.photo && G.photo.on; I.poll(dt, G.set); S.usta = !!G.set.usta && !G.title;
  if (pd) { S.step(pd, G.title || J.lockInput ? BOS : I); if (!G.title) J.update(pd); else S.ev.length = 0; }
  if (foto) G.photo.update(dt, I); else if (J.cam) J.cam(dt); else G.camera.update(dt, I);
  G.plane.pose({ p: S.p, q: S.q, ail: S.ail, elev: S.elev, rud: S.rud, prop: S.prop, look: G.clamp(I.lookX, -1.2, 1.2) * .5 - S.wy * .5, hide: S.frozen || G.hidePlane, noPilot: G.camera.hidePilot && !foto && !J.cam, blur: S.rpm > .42, v: S.v });
  G.life.update(pd, S); G.efx.update(pd, S); if (G.audio) G.audio.update(dt); const cut = opt.cut || G.camera.cut || G.cutNow; G.cutNow = false; G.camera.cut = false; G.step(pd, { cut, edt: dt });
};
G.boot = async (q, onP = () => { }) => {
  G.q = q; const st = (n, a, b) => p => onP(n, a + (b - a) * p); const cv = document.getElementById('c'); if (!G.gl && !G.initGL(cv)) throw Error('webgl2');
  await G.world.load(st('Adalar yükseliyor', 0, .20)); onP('Köyler kuruluyor', .21); await G.tick(); G.places.build(); G.atmo.init(); await G.terrain.init(q, st('Kayalar yontuluyor', .24, .46)); await G.clouds.init(q); onP('Bulutlar toplanıyor', .48); await G.tick(); await G.ocean.init(q); G.render.init(); onP('Deniz dalgalanıyor', .52); await G.tick();
  await G.veg.init(q, st('Zeytinler dikiliyor', .52, .72)); G.plane.make(); G.obj.init(q); G.places.spawn(); G.life.init(); G.efx.init(); G.shadow.init(q); G.plane.setLivery(0); if (G.game) G.game.init(); onP('Motor ısınıyor', .74); await G.tick();
  const P = G.progs, n = P.length, t0 = performance.now(); for (; ;) { const d = P.filter(p => p.done()).length; const uz = performance.now() - t0 > 6000; onP(uz ? 'Motor ısınıyor. İlk açılışta bir dakikayı bulabilir, sonrakiler hızlıdır' : 'Motor ısınıyor', .74 + .24 * d / n); if (d === n || performance.now() - t0 > 180000) break; await G.sleep(40); } for (let i = 0; i < n; i++) if (!P[i].ok) { P[i].finish(); onP('Motor ısınıyor', .74 + .24 * (i + 1) / n); await G.tick(); } if (G.progErr.length) throw Error('gölgelendirici: ' + G.progErr[0].slice(0, 300)); onP('Hazır', 1);
};

// ───────── kalite ─────────
const K = {
  dusuk: { ad: 'Düşük', i: 0, dpr: 1, px: 1.35e6, o: .72, a: { matRes: 256, aniso: 2, sunRes: 512, cloudN: 64, envRes: 128, fft: 128, csmRes: 1024, leafRes: 512, impRes: 64 }, c: { rich: 0, ao: 0, shafts: 0, clouds: 1, cloudSteps: 30, cloudScale: 3, ssr: 0, terK: 2.1, ocK: 1.8, ocLeaf: 1, treeNear: 70, treeFar: 2600, mnFar: 650, bushFar: 380 } },
  orta: { ad: 'Orta', i: 1, dpr: 1.25, px: 2.1e6, o: .75, a: { matRes: 512, aniso: 4, sunRes: 1024, cloudN: 96, envRes: 128, fft: 128, csmRes: 1536, leafRes: 1024, impRes: 128 }, c: { rich: 0, ao: 1, shafts: 1, clouds: 1, cloudSteps: 44, cloudScale: 2, ssr: 1, terK: 2.6, ocK: 2.1, ocLeaf: .7, treeNear: 95, treeFar: 3300, mnFar: 1300, bushFar: 600 } },
  yuksek: { ad: 'Yüksek', i: 2, dpr: 1.5, px: 3.8e6, o: .85, a: { matRes: 1024, aniso: 8, sunRes: 1024, cloudN: 128, envRes: 256, fft: 256, csmRes: 2048, leafRes: 1024, impRes: 128 }, c: { rich: 1, ao: 1, shafts: 1, clouds: 1, cloudSteps: 64, cloudScale: 2, ssr: 1, terK: 3, ocK: 2.3, ocLeaf: .5, treeNear: 130, treeFar: 4200, mnFar: 2600, bushFar: 900 } },
  ultra: { ad: 'En yüksek', i: 3, dpr: 2, px: 8.4e6, o: 1, a: { matRes: 1024, aniso: 16, sunRes: 2048, cloudN: 128, envRes: 256, fft: 256, csmRes: 3072, leafRes: 1024, impRes: 128 }, c: { rich: 1, ao: 1, shafts: 1, clouds: 1, cloudSteps: 96, cloudScale: 2, ssr: 2, terK: 3.7, ocK: 2.7, ocLeaf: .4, treeNear: 170, treeFar: 5200, mnFar: 4000, bushFar: 1250 } } };
const SR = ['dusuk', 'orta', 'yuksek', 'ultra']; G.kaliteler = K; G.mobil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent);
// kısa ölçüm: bilinen bir yükün süresinden sınıf tahmini
const olc = async () => { const gl = G.gl, t = G.target(512, 512, 'rgba8', 'nearest'), p = G.prog('olcum', null, `uniform float uT; in vec2 vUv; out vec4 o; void main(){ vec3 v=vec3(vUv,uT); for(int i=0;i<700;i++){ v=fract(v.zxy*1.7+sin(v.yzx*3.1+float(i)*.01)*.5+.1); } o=vec4(v,1); }`).finish(), px = new Uint8Array(4), bir = i => { G.pass(t, p, { uT: i * .37 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; let en = 1e9; const t0 = performance.now(); for (let i = 0; i < 40 && performance.now() - t0 < 450; i++) { const a = performance.now(); bir(i); const d = performance.now() - a; if (i > 1) en = Math.min(en, d); if (i % 6 === 5) await G.tick(); } t.free && t.free(); G.progs.splice(G.progs.indexOf(p), 1); return en; };
const sec = async () => { const g = G.gpu || ''; if (G.yazilim) return 'dusuk'; const ms = await olc(); G.olcum = ms; let s = ms < 1.1 ? 'ultra' : ms < 3.6 ? 'yuksek' : ms < 11 ? 'orta' : 'dusuk'; if (G.mobil && s !== 'dusuk') s = 'orta'; if (/RTX\s?[345]0[6-9]0|RX\s?(6[7-9]|7[6-9]|9[0-9])\d\d/i.test(g) && s === 'yuksek') s = 'ultra'; if (/(UHD|HD) Graphics/i.test(g) && s !== 'dusuk') s = 'orta'; return s; };
const boyut = () => { const k = G.kalite, d = Math.min(devicePixelRatio || 1, G.mobil ? 1.5 : k.dpr); let w = Math.max(2, Math.round(innerWidth * d)), h = Math.max(2, Math.round(innerHeight * d)); const f = Math.sqrt(Math.min(1, k.px / (w * h))); w = Math.round(w * f / 2) * 2; h = Math.round(h * f / 2) * 2; const cv = $('#c'), o = G.set.olcek >= 30 ? G.set.olcek / 100 : G.oto.o; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } G.render.size(w, h, o, G.q); };
G.olcekKur = () => { if (G.set.olcek >= 30) G.oto.o = G.set.olcek / 100; else G.oto.o = G.kalite.o; G.oto.t = 0; boyut(); };
G.kaliteKur = async n => { if (n === 'oto') n = G.otoSinif || await sec(); G.kalite = K[n]; Object.assign(G.q, K[n].c); G.oto.o = K[n].o; Object.assign(G.oto, { kd: 0, sab: false, cik: null, sure: 45000, tavan: 9, bek: 0 }); boyut(); G.cutNow = true; };
// kare süresine göre çözünürlük ve ayrıntı ayarı
const OL = [.42, .5, .58, .66, .75, .85, 1]; G.oto = { o: .85, t: 0, d: [], tavan: 9, kd: 0, bek: 0, otuz: 0, sab: false, cik: null, sure: 45000 };
const kis = n => { const q = G.q; if (n === 1) Object.assign(q, { ssr: 0, rich: 0, cloudSteps: Math.min(q.cloudSteps, 34), bushFar: Math.min(q.bushFar, 450) }); else if (n === 2) Object.assign(q, { ao: 0, shafts: 0, treeFar: Math.min(q.treeFar, 2600), treeNear: 60, terK: 2.1, ocK: 1.8 }); else Object.assign(q, { cloudSteps: 22, cloudScale: 4, bushFar: 220 }); };
const uyarla = (dt, now) => {
  const A = G.oto; if (G.set.olcek >= 30 || G.paused || document.hidden) { A.d.length = 0; A.t = 0; return; }
  A.d.push(dt * 1000); A.t += dt; if (A.t < 1.6 || A.d.length < (A.t > 3.5 ? 5 : 24)) return;
  const s = A.d.slice().sort((a, b) => a - b), md = s[s.length >> 1], p8 = s[Math.floor(s.length * .8)]; A.d.length = 0; A.t = 0; G.kare = md; if (A.sab && md < 24) A.sab = false;
  let i = OL.findIndex(v => v >= A.o - .01); if (i < 0) i = OL.length - 1; const mx = OL.findIndex(v => v >= G.kalite.o - .01), hedef = A.sab ? 37 : G.mobil || G.kalite.i === 0 ? 27 : 20.5;
  if (md > hedef || p8 > hedef * 1.5) {
    A.iyi = 0; const otuz = md > 31.5 && md < 35.5, cok = md > hedef * 4; A.otuz = otuz ? A.otuz + 1 : 0;
    // az önceki yükseltme tutmadı: aynen geri dön, bir sonraki denemeyi giderek seyrelt
    if (A.cik && now - A.cik.t < 8000 && !cok) { A.o = OL[A.tavan = A.cik.i]; A.cik = null; A.sure = Math.min(A.sure * 2, 9e5); A.bek = now + A.sure; boyut(); }
    else if (i > 0) { A.cik = null; A.tavan = Math.min(A.tavan, i - 1); A.bek = now + A.sure; A.o = OL[Math.max(0, i - (cok ? 9 : otuz || md > hedef * 1.7 ? 2 : 1))]; boyut(); }
    // çözünürlük en alta indiği halde kare süresi hep 33 ms: tarayıcı 30 kareye kilitli (pil tasarrufu), görüntüyü bozma
    else if (A.otuz > 2) { A.sab = true; A.otuz = 0; A.tavan = 9; A.o = G.kalite.o; boyut(); }
    else if (G.set.kalite === 'oto' && A.kd < 3) { do kis(++A.kd); while (cok && A.kd < 3); A.bek = now + 60000; boyut(); }
  } else { A.otuz = 0; if (md < hedef * .86) { A.iyi = (A.iyi || 0) + 1; if (now > A.bek) A.tavan = 9; if (A.iyi > 4 && i < Math.min(mx, A.tavan)) { A.iyi = 0; A.cik = { i, t: now }; A.o = OL[i + 1]; A.bek = Math.max(A.bek, now + 20000); boyut(); } } }
};
G.oto.olc = uyarla;

// ───────── döngü ve açılış ─────────
let son = 0, cizim = 0, agir = 0; const dongu = now => { requestAnimationFrame(dongu); if (G.kayip || G.durdur || document.hidden) { son = now; return; } const dur = G.paused && !G.photo.on && !G.title; if (dur && now - son < 48) return; if (!son) son = now - 16; let dt = (now - son) / 1000; if (dt < .0035) return; son = now; const ham = dt; dt = Math.min(dt, .1); try { G.tickGame(dt); if (!G.photo.on || true) G.ui.frame(dt); cizim = 0; } catch (e) { if (++cizim === 1) console.error(e); if (cizim > 30) { G.kayip = true; hata('Oyun beklenmedik bir hatayla durdu.', String(e && e.message || e)); } } if (ham < .25) { agir = 0; uyarla(ham, now); } else if (ham < 5 && ++agir > 2) uyarla(ham, now); };
const hata = (b, m) => { const y = $('#yukle'); y.classList.remove('bitti'); $('#yMetin').textContent = b; $('#yCubuk').hidden = true; $('#yIpucu').innerHTML = ''; const p = document.createElement('p'); p.className = 'hata'; p.textContent = m; $('#yIpucu').appendChild(p); const d = document.createElement('button'); d.className = 'dug ana'; d.type = 'button'; d.style.marginTop = '18px'; d.textContent = 'Yeniden yükle'; d.onclick = () => location.reload(); $('#yIpucu').appendChild(d); };
const IP = ['Takımadada 23 keşif yeri, 40 nazar boncuğu ve 13 mektup var.', 'Boncuklar en çok kemerlerin altını ve kayaların arasını sever.', 'P tuşu dünyayı durdurur: istediğin yerden fotoğraf çek, kartpostal yap.', 'Alçaktan ve yavaş uçarsan martılar yanına gelir.', 'Gece Gökçe Limanı’nın üstüne bak, dilek fenerleri yükselir.', 'Zamanı T, havayı N tuşuyla değiştirebilirsin.'];
G.baslat = async () => { $('#yLogo').innerHTML = G.cizim.logo(); if (G.mobil) { IP[2] = 'Fotoğraf düğmesi dünyayı durdurur: istediğin yerden çek, kartpostal yap.'; IP[5] = 'Saati ve havayı ayarlardan değiştirebilirsin.'; } let ii = Math.floor(Math.random() * IP.length); const ip = () => { $('#yIpucu').textContent = IP[ii++ % IP.length]; }; ip(); const iz = setInterval(ip, 5200), cb = $('#yCubuk i'); const cv = $('#c'); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!G.kayip) { G.kayip = true; hata('Ekran kartı bağlantısı koptu.', 'Kaydın duruyor. Sayfayı yeniden yükleyince kaldığın yerden devam edersin.'); } });
  try { await G.tick(); G.Q0 = {}; if (!G.initGL(cv)) { clearInterval(iz); return hata('Bu tarayıcıda WebGL 2 çalışmıyor.', 'Gökada için güncel bir Chrome, Edge, Firefox ya da Safari gerekir. Tarayıcı ayarlarında donanım hızlandırmanın açık olduğundan emin ol.'); } G.yazilim = /swiftshader|llvmpipe|software|basic render/i.test(G.gpu || ''); const ist = G.set.kalite, n = ist in K ? ist : (G.otoSinif = await sec()); G.kalite = K[n]; G.Q0.half = G.mobil || n === 'dusuk'; const q = { ...K[n].a, ...K[n].c, treeDen: [.6, .8, 1, 1][K[n].i] }; G.oto.o = K[n].o; if (matchMedia('(prefers-reduced-motion: reduce)').matches) G.set.sarsinti = false;
    await G.boot(q, (m, p) => { $('#yMetin').textContent = m; cb.style.transform = `scaleX(${p})`; }); boyut(); if (document.fonts && document.fonts.load) await Promise.race([Promise.all(['400 24px Righteous', '500 18px "Alegreya Sans"', '700 18px "Alegreya Sans"', '800 18px "Alegreya Sans"'].map(f => document.fonts.load(f, 'Gökada ğışçöüİ'))).catch(() => { }), G.sleep(1500)]); G.input.init(cv); G.ui.init(); G.photo.hazir(); G.ui.baslik(); addEventListener('resize', () => { if (!G.durdur) { clearTimeout(G.rT); G.rT = setTimeout(boyut, 120); } }); addEventListener('pagehide', () => { if (!G.title) G.game.kaydet(); }); G.tickGame(1 / 60, { cut: true }); await G.tick(); G.tickGame(1 / 60); requestAnimationFrame(dongu); setTimeout(() => { $('#yukle').classList.add('bitti'); setTimeout(() => { if (!G.kayip) $('#yukle').style.display = 'none'; }, 900); }, 250); } catch (e) { console.error(e); hata(e.message === 'webgl2' ? 'Bu tarayıcıda WebGL 2 çalışmıyor.' : 'Oyun açılamadı.', String(e.message || e)); } clearInterval(iz); };
if (!window.GTEST) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', G.baslat); else G.baslat(); }
})();
