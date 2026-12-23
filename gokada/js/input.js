/* Gökada — girişler: klavye, fare, dokunmatik, oyun kolu */
'use strict';
(() => {
const I = G.input = { x: 0, y: 0, rud: 0, thr: 0, boost: false, brake: false, lookX: 0, lookY: 0, lookT: -9, wheel: 0, keys: new Set(), hit: new Set(), touch: false, joy: null, mouse: { x: 0, y: 0, on: false }, pad: false, kind: 'klavye' };
const K = { KeyW: 'up', ArrowUp: 'up', KeyS: 'dn', ArrowDown: 'dn', KeyA: 'lf', ArrowLeft: 'lf', KeyD: 'rt', ArrowRight: 'rt', KeyE: 'tu', KeyQ: 'td', Space: 'bo', KeyX: 'br', KeyZ: 'rl', KeyV: 'rr' };
const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
I.act = {}; // eylem adı → işlev (oyun bağlar)
const ACT = { KeyC: 'kamera', KeyM: 'harita', KeyP: 'foto', Escape: 'menu', KeyT: 'saat', KeyF: 'duman', KeyL: 'isik', KeyG: 'birak', KeyH: 'arayuz', Enter: 'onay', KeyR: 'geri', KeyJ: 'defter', KeyN: 'sonraki', KeyB: 'korna' };
I.init = cv => {
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return; I.kind = 'klavye'; const k = K[e.code]; if (k) { if (I.live && I.live()) e.preventDefault(); I.keys.add(k); } if (!e.repeat && ACT[e.code] && I.act[ACT[e.code]]) { if (I.act[ACT[e.code]](e) !== false) e.preventDefault(); } });
  addEventListener('keyup', e => { const k = K[e.code]; if (k) I.keys.delete(k); }); addEventListener('blur', () => { I.keys.clear(); I.joy = null; I.tBoost = I.tUp = I.tDn = I.tBrake = false; });
  // sürükleyerek etrafa bak
  let drag = null; cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { I.kind = 'dokunmatik'; I.setTouch(true); } drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
  cv.addEventListener('pointermove', e => { I.mouse.x = e.clientX / innerWidth * 2 - 1; I.mouse.y = 1 - e.clientY / innerHeight * 2; if (drag && e.pointerId === drag.id) { const k = 2.6 / Math.min(innerWidth, innerHeight); I.lookX -= (e.clientX - drag.x) * k; I.lookY = G.clamp(I.lookY - (e.clientY - drag.y) * k, -1.35, 1.35); I.lookT = performance.now() / 1000; drag.x = e.clientX; drag.y = e.clientY; } });
  const up = e => { if (drag && e.pointerId === drag.id) drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); I.dragging = () => !!drag;
  cv.addEventListener('wheel', e => { I.wheel += G.clamp(-e.deltaY, -120, 120) / 120; e.preventDefault(); }, { passive: false }); cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('gamepadconnected', () => { I.pad = true; });
};
I.setTouch = v => { if (I.touch === v) return; I.touch = v; document.documentElement.classList.toggle('dokun', v); };
// sanal kol: öğe üzerinde sürükle
I.stick = (el, knob) => { let id = null, cx = 0, cy = 0, R = 1; const mv = e => { const dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R, l = Math.max(1, Math.hypot(dx, dy)); I.joy = [dx / l, -dy / l]; knob.style.transform = `translate(${dx / l * R * .62}px,${dy / l * R * .62}px)`; }; el.addEventListener('pointerdown', e => { id = e.pointerId; const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; R = r.width / 2; try { el.setPointerCapture(id); } catch (_) { } mv(e); e.preventDefault(); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); const end = e => { if (e.pointerId !== id) return; id = null; I.joy = null; knob.style.transform = ''; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); };
I.hold = (el, prop) => { const on = e => { I[prop] = true; el.classList.add('basili'); try { el.setPointerCapture(e.pointerId); } catch (_) { } e.preventDefault(); }, off = () => { I[prop] = false; el.classList.remove('basili'); }; el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off); };
const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86; let pb = [];
I.poll = (dt, set) => {
  const k = I.keys, h = n => k.has(n) ? 1 : 0; let tx = h('rt') - h('lf'), ty = h('up') - h('dn'), th = h('tu') - h('td') + (I.tUp ? 1 : 0) - (I.tDn ? 1 : 0), bo = !!h('bo') || I.tBoost, br = !!h('br') || !!I.tBrake, ru = h('rr') - h('rl'), an = false;
  if (I.joy) { const e = v => Math.sign(v) * Math.pow(Math.abs(v), 1.35); tx = e(I.joy[0]); ty = e(I.joy[1]); an = true; }
  else if (set.fare && !tx && !ty && !I.touch && !I.dragging()) { const e = v => { const a = Math.max(0, Math.abs(v) - .05) / .75; return Math.sign(v) * Math.min(1, Math.pow(a, 1.3)); }; tx = e(I.mouse.x); ty = e(I.mouse.y * 1.15); an = true; }
  let gp = null; try { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of l) if (g && g.connected && g.axes.length >= 2) { gp = g; break; } } catch (_) { }
  if (gp) { const gx = dz(gp.axes[0]), gy = -dz(gp.axes[1]), b = i => gp.buttons[i] ? gp.buttons[i].value : 0; if (gx || gy) { tx = gx; ty = gy; an = true; I.kind = 'kol'; } th += b(7) - b(6); bo = bo || b(0) > .5; br = br || b(1) > .5; ru += b(5) - b(4); const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0); if (rx || ry) { I.lookX -= rx * dt * 2.6; I.lookY = G.clamp(I.lookY - ry * dt * 1.8, -1.3, 1.3); I.lookT = performance.now() / 1000; } const nb = gp.buttons.map(x => x.pressed), ed = i => nb[i] && !pb[i]; const go = n => I.act[n] && I.act[n]({}); if (ed(3)) go('kamera'); if (ed(2)) go('birak'); if (ed(8)) go('harita'); if (ed(9)) go('menu'); if (ed(12)) go('foto'); if (ed(13)) go('duman'); if (ed(14)) go('isik'); if (ed(15)) go('saat'); pb = nb; }
  if (set.ters) ty = -ty; const r = an ? 14 : 5.2; I.x = G.damp(I.x, G.clamp(tx, -1, 1), r, dt); I.y = G.damp(I.y, G.clamp(ty, -1, 1), r, dt); if (Math.abs(I.x) < .002) I.x = 0; if (Math.abs(I.y) < .002) I.y = 0; I.rud = G.damp(I.rud, G.clamp(ru, -1, 1), 6, dt); I.thr = G.clamp(th, -1, 1) + I.wheel * 5; I.wheel = 0; I.boost = bo; I.brake = br;
  // bakışı ortala
  if (!I.freeLook && !I.dragging() && performance.now() / 1000 - I.lookT > 1.6) { I.lookX = G.damp(G.wrap(I.lookX), 0, 2.4, dt); I.lookY = G.damp(I.lookY, 0, 2.4, dt); }
};
})();
