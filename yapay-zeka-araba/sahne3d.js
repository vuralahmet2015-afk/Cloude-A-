// 3B sahne (three.js r128). Dünya: x sağa, z haritada aşağı, y yukarı; 1 birim yaklaşık 19 cm.
function makeScene(canvas) {
  const T3 = THREE, V = (x, y, z) => new T3.Vector3(x, y, z);
  const R = new T3.WebGLRenderer({ canvas, antialias: true });
  R.outputEncoding = T3.sRGBEncoding; R.toneMapping = T3.ACESFilmicToneMapping;
  R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap;
  const lin = h => new T3.Color(h).convertSRGBToLinear();
  const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(56, W / H, 1, 6500);
  const EYEX = -3.4, EYEY = 7.6, MAXCARS = 90;
  let world = null, night = false, track = null, envRT = null;

  const views = new Map(); // her pencerenin kendi kamerası ve rekor izi

  // ---- Geometri yardımcıları ----
  // Parçaları köşe renkleriyle tek geometride birleştirir
  function merge(list) {
    const P = [], N = [], C = [];
    for (let [g, col] of list) {
      g = g.index ? g.toNonIndexed() : g; const c = new T3.Color(col); if (col !== '#ffffff') c.convertSRGBToLinear();
      for (const v of g.attributes.position.array) P.push(v);
      for (const v of g.attributes.normal.array) N.push(v);
      for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
    }
    const o = new T3.BufferGeometry();
    for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) o.setAttribute(k, new T3.Float32BufferAttribute(a, 3));
    return o;
  }
  const box = (x0, x1, y0, y1, z0, z1) => new T3.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1)/2, (y0 + y1)/2, (z0 + z1)/2);
  function rod(a, b, r) {
    const A = V(...a), d = V(...b).sub(A), g = new T3.CylinderGeometry(r, r, d.length(), 6);
    return g.applyMatrix4(new T3.Matrix4().makeRotationFromQuaternion(new T3.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()))).translate(A.x + d.x/2, A.y + d.y/2, A.z + d.z/2);
  }
  // Kesitlerden pürüzsüz gövde: [x, yarı genişlik, alt, üst]
  function loft(S, oz = 0) {
    const n = 16, P = [], I = [];
    for (const [x, w, a, b] of S) for (let i = 0; i <= n; i++) {
      const t = i / n * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), q = v => Math.sign(v) * Math.sqrt(Math.abs(v));
      P.push(x, (a + b)/2 + q(s) * (b - a)/2, oz + q(c) * w);
    }
    for (let k = 0; k < S.length - 1; k++) for (let i = 0; i < n; i++) { const a = k*(n+1) + i, b = a + n + 1; I.push(a, a+1, b, b, a+1, b+1); }
    for (const k of [0, S.length - 1]) for (let i = 1; i < n - 1; i++) { const a = k*(n+1); k ? I.push(a, a+i, a+i+1) : I.push(a, a+i+1, a+i); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function tex(w, h, draw, rx = 1, ry = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T3.CanvasTexture(c); t.encoding = T3.sRGBEncoding; t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
  }
  const speck = (g, w, h, n, cols, s) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.random()*w, Math.random()*h, s[0], s[1]); } };

  // ---- Araba modeli ----
  const PAINT = '#ffffff', CARB = '#15171a', TRIM = '#e9e9e9';
  const shell = [
    [loft([[15.2,.6,1.3,1.9],[12,1,1.3,2.6],[7,1.5,1.3,3.6],[3,2.1,1.2,4.5],[.6,2.4,1.2,4.8],[-5,2.4,1.2,4.9],[-9,1.7,1.2,4],[-13.4,.7,1.6,3]]), PAINT],
    [loft([[-4.6,1.2,4,7.3],[-6,1.4,3.4,7.5],[-9,.9,3,6.2],[-13,.35,2.6,4.2]]), PAINT],
    [loft([[1.4,.7,1.6,4],[.4,1.4,1.3,4.3],[-5,1.5,1.3,3.9],[-11,.5,1.3,2.3]], 3.4), PAINT], [loft([[1.4,.7,1.6,4],[.4,1.4,1.3,4.3],[-5,1.5,1.3,3.9],[-11,.5,1.3,2.3]], -3.4), PAINT],
    [box(-12,3,.8,1.25,-5,5), CARB], [box(1.42,1.6,2,3.8,2.9,4.1), CARB], [box(1.42,1.6,2,3.8,-4.1,-2.9), CARB],
    [box(-4.4,-.4,4.3,4.98,-1.6,1.6), '#08090a'], [box(-4.62,-4.5,5.8,7,-.7,.7), '#08090a'],
    [box(13.4,15.8,.9,1.2,-7.4,7.4), PAINT], [box(12.6,13.8,1.5,1.75,-7.2,7.2), CARB], [box(12.4,15.9,.8,2.6,7.3,7.6), PAINT], [box(12.4,15.9,.8,2.6,-7.6,-7.3), PAINT],
    [box(-14.8,-12.6,6.9,7.3,-5,5), PAINT], [box(-15.3,-14.5,7.5,8,-5,5), CARB], [box(-15.4,-12.2,3.4,8.2,5,5.25), PAINT], [box(-15.4,-12.2,3.4,8.2,-5.25,-5), PAINT], [box(-14,-13,2.4,7,-.2,.2), CARB],
    ...[1, -1].flatMap(s => [[[4.5,3.2],[9.5,2.6]],[[10.5,2.4],[8.6,2.4]],[[-7,3.2],[-9.5,3.2]],[[-11.5,2.6],[-9.5,2.6]]].map(([a, b]) => [rod([a[0], a[1], s*1], [b[0], b[1], s*5.4], .16), CARB])),
    ...[-1, 1].flatMap(s => [[box(3.4,3.8,4.8,5.35,s*2.95 - .42,s*2.95 + .42), PAINT], [box(3.36,3.41,4.86,5.29,s*2.95 - .36,s*2.95 + .36), '#9fb4c4'], [rod([3.6,4.2,s*1.9],[3.6,5,s*2.7],.07), CARB]])];
  const halo = [[new T3.TorusGeometry(2.1, .2, 6, 20, Math.PI).rotateX(-Math.PI/2).rotateY(-Math.PI/2).scale(1.5, 1, 1).translate(-3, 6.9, 0), CARB], [rod([.15, 6.9, 0], [1.5, 4.5, 0], .16), CARB]];
  const helmet = [[new T3.SphereGeometry(1.15, 16, 12).translate(-2.8, 5.8, 0), '#ffd21f'], [new T3.SphereGeometry(1.17, 16, 6, 0, 7, 1.2, .55).translate(-2.75, 5.8, 0), '#0b0d10']];
  const carGeo = merge([...shell, ...halo, ...helmet]), cockGeo = merge(shell);
  const wheel = (r, w) => merge([[new T3.CylinderGeometry(r, r, w, 22).rotateX(Math.PI/2), '#141518'], [new T3.CylinderGeometry(r*.56, r*.56, w + .12, 14).rotateX(Math.PI/2), '#6c7178'],
    ...[-1, 1].map(s => [new T3.TorusGeometry(r*.8, .1, 4, 22).translate(0, 0, s*(w/2 + .02)), '#ffd21f']), [box(-r*.5, r*.5, -.22, .22, -w/2 - .12, w/2 + .12), '#202226'], [box(-.22, .22, -r*.5, r*.5, -w/2 - .12, w/2 + .12), '#202226'],
    ...Array.from({ length: 11 }, (_, i) => [box(-.05, .05, r - .06, r + .015, -w*.45, w*.45).rotateZ(i / 11 * 2*Math.PI), '#23252a'])]);
  const wGeo = wheel(3, 2.6), WH = [[8.8, 6.3, .88], [8.8, -6.3, .88], [-9.5, 6.2, 1.05], [-9.5, -6.2, 1.05]];
  const paint = new T3.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .15 });
  const rubber = new T3.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  const inst = (g, m, n) => { const o = new T3.InstancedMesh(g, m, n); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (m === paint) o.setColorAt(0, new T3.Color()); o.count = 0; scene.add(o); return o; };
  const bodies = inst(carGeo, paint, MAXCARS), wheels = inst(wGeo, rubber, MAXCARS * 4 + 4);
  const lamps = inst(box(-15.6, -15.3, 3.2, 4.4, -.7, .7), new T3.MeshBasicMaterial({ color: '#ff2020' }), MAXCARS); lamps.castShadow = false;
  // İzlenen arabanın kokpit hâli: kask ve halo görüşü kapatmasın diye yok
  const own = new T3.Mesh(cockGeo, paint.clone()); own.castShadow = own.receiveShadow = true; scene.add(own);
  const dash = document.createElement('canvas'); dash.width = 256; dash.height = 128;
  const dashT = new T3.CanvasTexture(dash); dashT.encoding = T3.sRGBEncoding;
  const sw = new T3.Group(), swIn = new T3.Group();
  const carbM = new T3.MeshStandardMaterial({ color: lin('#1c1e22'), roughness: .5 }), gripM = new T3.MeshStandardMaterial({ color: lin('#b3151b'), roughness: .7 });
  const add = (g, m) => { const o = new T3.Mesh(g, m); swIn.add(o); return o; };
  add(box(-.15, .15, -.75, .7, -1.45, 1.45), carbM); add(new T3.CylinderGeometry(.26, .26, 1.9, 10).translate(0, 0, -1.6), gripM); add(new T3.CylinderGeometry(.26, .26, 1.9, 10).translate(0, 0, 1.6), gripM);
  add(new T3.PlaneGeometry(2.1, 1.05).rotateY(-Math.PI/2).translate(-.17, .05, 0), new T3.MeshBasicMaterial({ map: dashT, toneMapped: false }));
  ['#2f7de0', '#e8b400', '#2fae5b', '#e0262b'].forEach((c, i) => add(new T3.SphereGeometry(.12, 8, 6).translate(-.17, i % 2 ? -.55 : .5, i < 2 ? -1.22 : 1.22), new T3.MeshStandardMaterial({ color: lin(c) })));
  sw.add(swIn); sw.scale.setScalar(.8); sw.position.set(1.3, 5.75, 0); sw.rotation.z = -.35; own.add(sw);
  const beam = new T3.SpotLight('#fff0cc', 0, 620, .5, .6, 1); beam.position.set(12, 9, 0); beam.target.position.set(120, -4, 0); own.add(beam, beam.target);
  function drawDash(c) {
    const g = dash.getContext('2d'); g.fillStyle = '#07080a'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 12; i++) { g.fillStyle = i / 12 < c.v / VMAX ? i < 5 ? '#4be07a' : i < 9 ? '#ffd21f' : '#ff4038' : '#2c3036'; g.beginPath(); g.arc(18 + i*20, 15, 7, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 74px "Saira Condensed",sans-serif'; g.fillText(Math.round(c.v * .9), 128, 90);
    g.fillStyle = '#2c3036'; g.fillRect(20, 104, 216, 12); g.fillStyle = c.th < 0 ? '#ff4038' : '#4be07a'; g.fillRect(20, 104, 216 * Math.min(1, Math.abs(c.th)), 12); dashT.needsUpdate = true;
  }

  // ---- Işık ve gökyüzü ----
  const hemi = new T3.HemisphereLight('#fff', '#fff', 1), sun = new T3.DirectionalLight('#fff', 1); scene.add(hemi, sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .5;
  const SUN = V(-.55, .72, -.5).normalize();
  const skyM = new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { sun: { value: SUN }, night: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun; uniform float night;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for(int i = 0; i < 5; i++){ s += a*n(p); p = p*2.03 + 7.1; a *= .5; } return s; }
      void main(){ vec3 v = normalize(d); float y = max(v.y, 0.), s = max(dot(v, sun), 0.);
        vec3 day = mix(vec3(.80,.89,.94), vec3(.17,.44,.80), pow(y, .55));
        day += vec3(1.,.85,.55) * (pow(s, 700.)*2. + pow(s, 24.)*.22);
        vec2 p = v.xz / (y + .16) * 1.5; float c = smoothstep(.5, .78, fbm(p)) * smoothstep(.02, .2, y);
        day = mix(day, mix(vec3(.78,.83,.90), vec3(1.), smoothstep(.35, .7, fbm(p + sun.xz*.25))), c*.9);
        vec3 nt = mix(vec3(.10,.17,.25), vec3(.012,.025,.07), pow(y, .5));
        vec2 q = v.xz / (y + .3) * 130.; float st = step(.9965, h(floor(q))) * smoothstep(.45, .1, length(fract(q) - .5)); nt += st * smoothstep(.03, .25, y);
        nt += vec3(.9,.93,1.) * smoothstep(.9993, .9996, s) + vec3(.2,.25,.35) * pow(s, 60.)*.5;
        gl_FragColor = vec4(mix(day, nt, night), 1.); }` });
  // Yansıma haritası için aynı gökyüzü: doğrusal renk + three'nin istediği kodlama (RGBE)
  const envM = skyM.clone(); envM.uniforms.sun.value = SUN;
  envM.fragmentShader = skyM.fragmentShader.replace('gl_FragColor = vec4(mix(day, nt, night), 1.);', 'vec3 o = mix(day, nt, night); if (v.y < 0.) o = mix(vec3(.30,.42,.22), vec3(.04,.08,.06), night); gl_FragColor = vec4(pow(min(o, vec3(1.5)), vec3(2.2)), 1.);\n#include <encodings_fragment>\n');
  const sky = new T3.Mesh(new T3.SphereGeometry(5000, 32, 20), skyM); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  // ---- Duman ve toz ----
  const NP = 260, puffs = Array.from({ length: NP }, () => ({ life: 0 })); let pi = 0, now3 = '';
  const pg = new T3.BufferGeometry(), pp = new Float32Array(NP * 3), pa = new Float32Array(NP * 2);
  pg.setAttribute('position', new T3.BufferAttribute(pp, 3)); pg.setAttribute('k', new T3.BufferAttribute(pa, 2));
  const puffM = new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 }, col: { value: new T3.Color() } },
    vertexShader: 'attribute vec2 k; varying float a; uniform float px; void main(){ a = k.x; vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(k.y * px / max(1., -m.z), 400.); gl_Position = projectionMatrix * m; if (-m.z < 12.) a = 0.; }',
    fragmentShader: 'varying float a; uniform vec3 col; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(col, a * smoothstep(1., .1, r)); }' });
  const pts = new T3.Points(pg, puffM); pts.frustumCulled = false; pts.renderOrder = 20; scene.add(pts);
  const puff = (x, y, z, s) => { const p = puffs[pi++ % NP]; Object.assign(p, { o: now3, x: x + Math.random()*3 - 1.5, y, z: z + Math.random()*3 - 1.5, vx: Math.random()*8 - 4, vz: Math.random()*8 - 4, s, life: 1 }); };

  // ---- Sensör çizgileri ve viraj öngörüsü ----
  const rayG = new T3.BufferGeometry(); rayG.setAttribute('position', new T3.BufferAttribute(new Float32Array(NR * 6), 3));
  const rayL = new T3.LineSegments(rayG, new T3.LineBasicMaterial({ color: '#fff', transparent: true, opacity: .5, fog: false })); rayL.frustumCulled = false;
  const dots = inst(new T3.SphereGeometry(1, 10, 8), new T3.MeshBasicMaterial({ color: '#fff' }), NR), rings = inst(new T3.RingGeometry(3.4, 5, 28).rotateX(-Math.PI/2), new T3.MeshBasicMaterial({ color: lin('#19d3ff'), depthWrite: false }), 3);
  dots.castShadow = rings.castShadow = false; scene.add(rayL);

  // ---- Pist çevresi ----
  const flat = (o, m) => ({ depthTest: false, depthWrite: false, roughness: 1, ...o });
  function ribbon(l, r, m, order, ok, uLen = 1) {
    const { P, T, N, ds } = track, pos = [], uv = [], idx = [], f = (v, i) => typeof v === 'function' ? v(i) : v;
    for (let i = 0; i <= N; i++) {
      const j = i % N, p = P[j], t = T[j], a = f(l, j), b = f(r, j);
      pos.push(p[0] - t[1]*a, 0, p[1] + t[0]*a, p[0] - t[1]*b, 0, p[1] + t[0]*b); uv.push(i*ds/uLen, 0, i*ds/uLen, 1);
      if (i < N && (!ok || ok(j))) { const q = i*2; f(l, j) < f(r, j) ? idx.push(q, q+1, q+2, q+1, q+3, q+2) : idx.push(q, q+2, q+1, q+1, q+2, q+3); }
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new T3.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const o = new T3.Mesh(g, m); o.renderOrder = order; o.receiveShadow = true; o.frustumCulled = false; world.add(o); return o;
  }
  const std = o => new T3.MeshStandardMaterial(o);
  function many(g, m, list, fn, cast = true) {
    if (!list.length) return;
    const o = new T3.InstancedMesh(g, m, list.length), d = new T3.Object3D(), c = new T3.Color(); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false;
    list.forEach((v, i) => { d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); const col = fn(d, v, i); d.updateMatrix(); o.setMatrixAt(i, d.matrix); if (col) o.setColorAt(i, c.copy(lin(col))); });
    world.add(o);
  }
  const dispose = o => o && o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } });

  function setTrack(tr, scen, nt) {
    if (world) { scene.remove(world); dispose(world); }
    for (const v of views.values()) { if (v.pathMesh) { scene.remove(v.pathMesh); dispose(v.pathMesh); } } views.clear();
    track = tr; night = nt; world = new T3.Group(); scene.add(world); for (const p of puffs) p.life = 0;
    const { P, T, K, N, dist, bend } = tr;
    // Gün / gece
    skyM.uniforms.night.value = envM.uniforms.night.value = +nt; scene.fog = new T3.Fog(nt ? '#1a2c3f' : '#c6dbe4', 420, 3000); R.toneMappingExposure = nt ? 1.15 : 1;
    hemi.color.set(nt ? '#5f7fb5' : '#cfe6ff'); hemi.groundColor.set(nt ? '#0d1a14' : '#5d6b3c'); hemi.intensity = nt ? .4 : .42;
    sun.color.set(nt ? '#a9c2ff' : '#fff0d2'); sun.intensity = nt ? .6 : 1.5; beam.intensity = nt ? 5 : 0; puffM.uniforms.col.value.set(nt ? '#59616b' : '#e6e2da');
    const pm = new T3.PMREMGenerator(R), es = new T3.Scene(); es.add(new T3.Mesh(new T3.SphereGeometry(50, 32, 20), envM));
    if (envRT) envRT.dispose(); envRT = pm.fromScene(es, 0, 1, 100); scene.environment = envRT.texture; pm.dispose();
    for (const m of [paint, rubber, own.material, carbM, gripM]) m.envMapIntensity = nt ? 1.2 : .55;
    const env = nt ? .5 : .22;
    // Çim: biçme şeritli, dokulu
    const grass = tex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#4c8f3c'; g.fillRect(0, 0, w, h); g.fillStyle = '#5da047'; g.fillRect(0, 0, w, h/2);
      for (let i = 0; i < 60; i++) { const x = Math.random()*w, y = Math.random()*h, r = 40 + Math.random()*110, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 2 ? 'rgba(130,150,60,.13)' : 'rgba(25,70,25,.13)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2*r, 2*r); }
      speck(g, w, h, 42000, ['rgba(25,70,20,.32)', 'rgba(150,190,90,.26)', 'rgba(60,110,40,.4)'], [2, 5]);
    }, 5600/176, 5600/176);
    const ground = new T3.Mesh(new T3.PlaneGeometry(5600, 5600).rotateX(-Math.PI/2).translate(600, 0, 350), std({ map: grass, roughness: 1, envMapIntensity: env })); ground.receiveShadow = true; ground.renderOrder = -5; world.add(ground);
    // Çakıl, virajın dış tarafında genişler
    const sm = i => { let s = 0; for (let k = -8; k <= 8; k++) s += bend[(i + k*2 + N) % N]; return s / 17; };
    const wide = P.map((_, i) => sm(i)), out = s => i => s * (HW + 6 + Math.min(17, Math.max(0, -s * wide[i]) * 34));
    const gravel = tex(256, 256, (g, w, h) => { g.fillStyle = '#c4ab78'; g.fillRect(0, 0, w, h); speck(g, w, h, 9000, ['rgba(120,95,55,.5)', 'rgba(240,225,180,.55)', 'rgba(160,135,90,.6)'], [3, 3]); });
    ribbon(out(-1), out(1), std(flat({ map: gravel, envMapIntensity: env })), -4, null, 90);
    const asphalt = tex(1024, 512, (g, w, h) => {
      g.fillStyle = '#55585e'; g.fillRect(0, 0, w, h);
      const q = g.createLinearGradient(0, 0, 0, h); for (const [a, b] of [[0, 0], [.22, .05], [.36, .3], [.5, .16], [.64, .3], [.78, .05], [1, 0]]) q.addColorStop(a, `rgba(18,19,22,${b})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
      speck(g, w, h, 90000, ['rgba(20,20,24,.2)', 'rgba(190,195,205,.13)', 'rgba(80,84,92,.4)'], [2, 1]);
      for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(12,12,14,${.1 + Math.random()*.16})`; g.lineWidth = 4 + Math.random()*5; const y = h*(.28 + Math.random()*.44), x = Math.random()*w*.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 120 + Math.random()*180, y + Math.random()*16 - 8); g.stroke(); }
      g.fillStyle = '#eeeeea'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
    });
    ribbon(-HW - 1, HW + 1, std(flat({ map: asphalt, roughness: .85, envMapIntensity: env })), -3, null, 190);
    const kerbT = tex(128, 64, (g, w, h) => { g.fillStyle = '#efefec'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9151c'; g.fillRect(0, 0, w/2, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,.28)'); q.addColorStop(.35, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = q; g.fillRect(0, 0, w, h); speck(g, w, h, 500, ['rgba(20,20,20,.15)'], [3, 2]); });
    for (const s of [-1, 1]) ribbon(s*(HW - 2.5), s*(HW + 6), std(flat({ map: kerbT, roughness: .6, envMapIntensity: env })), -2, i => Math.abs(K[i]) > 1/210, 24);
    // Başlangıç: damalı çizgi, tak, ızgara
    const at = (u, v, y = 0) => V(P[0][0] + T[0][0]*u - T[0][1]*v, y, P[0][1] + T[0][1]*u + T[0][0]*v), rot = -Math.atan2(T[0][1], T[0][0]);
    const G0 = new T3.Group(); G0.position.copy(at(0, 0)); G0.rotation.y = rot; world.add(G0);
    const put = (g, m, order) => { const o = new T3.Mesh(g, m); o.castShadow = !order; o.receiveShadow = true; if (order) o.renderOrder = order; G0.add(o); return o; };
    const check = (nx, ny) => tex(nx*16, ny*16, g => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { g.fillStyle = (i + j) % 2 ? '#101113' : '#fff'; g.fillRect(i*16, j*16, 16, 16); } });
    put(new T3.PlaneGeometry(12, HW*2).rotateX(-Math.PI/2), std(flat({ map: check(3, 16), envMapIntensity: env })), -1);
    const steel = std({ color: lin('#b9bec4'), roughness: .4, metalness: .6, envMapIntensity: env*2 });
    for (const s of [-1, 1]) for (const x of [-2.5, 2.5]) put(new T3.CylinderGeometry(.9, .9, 60, 8).translate(x, 30, s*(HW + 13)), steel);
    const L2 = HW*2 + 30, sign = tex(1024, 128, (g, w, h) => { g.fillStyle = '#d3161d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i*32, j*32, 32, 32); g.fillRect(w - 32 - i*32, j*32, 32, 32); } g.fillStyle = '#fff'; g.font = '700 104px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.fillText('NESİL NESİL YARIŞ', w/2, 100); });
    const signM = new T3.MeshStandardMaterial({ map: sign, roughness: .6, envMapIntensity: env, emissive: new T3.Color(nt ? '#777' : '#000'), emissiveMap: nt ? sign : null });
    put(box(-2.5, 2.5, 46, 59, -L2/2, L2/2), steel); for (const s of [-1, 1]) put(new T3.PlaneGeometry(L2, 13).rotateY(s*Math.PI/2).translate(s*2.6, 52.5, 0), signM);
    // Tribün
    if (scen.stand) {
      const s = scen.stand, wall = std({ color: lin('#d5d8dc'), roughness: .9, envMapIntensity: env }), ppl = [];
      for (let k = 0; k < 6; k++) { put(box(-72, 72, 0, 5 + k*5, ...[s*(HW + 19 + k*5.5), s*(HW + 24.5 + k*5.5)].sort((a, b) => a - b)), wall); for (let i = 0; i < 36; i++) if ((i*31 + k*17) % 11) ppl.push([-69 + i*3.9, 5 + k*5, s*(HW + 21.5 + k*5.5), i*7 + k*3 + i*i]); }
      const roof = put(new T3.BoxGeometry(150, 1, 40), std({ color: lin('#c9151c'), roughness: .6, envMapIntensity: env })); roof.position.set(0, 54, s*(HW + 36)); roof.rotation.x = s*.12;
      for (const x of [-70, -35, 0, 35, 70]) put(new T3.CylinderGeometry(.7, .7, 54, 6).translate(x, 27, s*(HW + 52)), steel);
      const man = merge([[new T3.CylinderGeometry(.9, 1.1, 3.4, 6).translate(0, 1.7, 0), PAINT], [new T3.SphereGeometry(.8, 7, 6).translate(0, 4.2, 0), '#ffe3c8']]);
      many(man, std({ vertexColors: true, envMapIntensity: env }), ppl, (d, [x, y, z, c]) => { const w = at(x, z, y); d.position.copy(w); return ['#d3161d', '#2563c9', '#f5c518', '#f4f4f4', '#33383f', '#2a9d62'][c % 6]; }, false);
    }
    // Lastik bariyerler: virajların dışında, yalnızca boş yer varsa
    const tyres = []; let lastT = [-99, -99];
    for (let i = 0; i < N; i++) { const s = -Math.sign(wide[i]), o = HW + 27; if (Math.abs(wide[i]) < .27) continue; const x = P[i][0] - T[i][1]*s*o, z = P[i][1] + T[i][0]*s*o; if (dist(x, z) < HW + 25 || Math.hypot(x - lastT[0], z - lastT[1]) < 5.2) continue; lastT = [x, z]; for (let h = 0; h < 3; h++) tyres.push([x, h*2.4 + 1.2, z, (tyres.length/3 >> 2) % 2]); }
    many(new T3.TorusGeometry(1.9, 1, 7, 12).rotateX(Math.PI/2), std({ roughness: .9, envMapIntensity: env }), tyres, (d, [x, y, z, c]) => { d.position.set(x, y, z); return y > 5 ? (c ? '#d3161d' : '#f0f0f0') : '#1b1c1f'; });
    // Ağaçlar: yapraklı ve çam karışık
    const leaf = [], pine = [], bush = [];
    scen.trees.forEach(([x, y, r], i) => { (i % 3 === 1 ? pine : leaf).push([x, y, r, i]); if (i % 2) bush.push([x + r*1.2, y + r*.5, r*.4, i]); });
    const rough = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .16*Math.sin(x*9.1 + y*7.3 + z*5.7); p.setXYZ(i, x*k, y*k, z*k); } g.computeVertexNormals(); return g; };
    const ball = (x, y, z, r) => rough(new T3.IcosahedronGeometry(r, 1)).translate(x, y, z), trunk = [new T3.CylinderGeometry(.1, .16, 1.5, 6).translate(0, .75, 0), '#6b4a30'];
    const leafG = merge([trunk, [ball(0, 2.15, 0, .85), '#ffffff'], [ball(.55, 1.65, .15, .6), '#d6d6d6'], [ball(-.5, 1.7, .3, .58), '#e6e6e6'], [ball(-.05, 1.6, -.55, .6), '#d0d0d0'], [ball(.1, 2.7, .1, .5), '#ffffff']]);
    const pineG = merge([trunk, ...[[.95, 1.3, 1.3], [.76, 1.2, 2], [.55, 1.1, 2.7], [.32, .9, 3.35]].map(([r, h, y], i) => [new T3.ConeGeometry(r, h, 9).rotateY(i).translate(0, y, 0).toNonIndexed(), i % 2 ? '#f2f2f2' : '#d2d2d2'])]);
    const treeM = () => std({ vertexColors: true, flatShading: true, roughness: 1, envMapIntensity: env });
    const plant = (d, [x, y, r, i]) => { d.position.set(x, 0, y); d.rotation.y = i*2.4; d.scale.set(r, r*(.95 + i*37 % 10 * .035), r); };
    many(leafG, treeM(), leaf, (d, v) => { plant(d, v); return ['#4f8f35', '#5f9c3a', '#3f7f33', '#7ba442'][v[3] % 4]; });
    many(pineG, treeM(), pine, (d, v) => { plant(d, v); return ['#2f6b3c', '#37754a', '#285f38'][v[3] % 3]; });
    many(ball(0, .6, 0, .9), std({ flatShading: true, roughness: 1, envMapIntensity: env }), bush, (d, v) => { plant(d, v); return ['#5b9440', '#6fa046'][v[3] >> 1 & 1]; });
    // Ufuktaki tepeler
    const hp = [], hi = [], hc = [], A = 120, rowsH = [[1900, 0], [2150, .55], [2400, 1], [2600, .6]];
    rowsH.forEach(([r, k], j) => { for (let i = 0; i <= A; i++) { const q = i / A * 2*Math.PI, y = k * (170 + 90*Math.sin(q*5 + j) + 60*Math.sin(q*11 + j*2) + 45*Math.sin(q*23 + j*4)), c = lin(y > 230 ? '#8b9384' : y > 120 ? '#5f7f4f' : '#4d8040'); hp.push(600 + Math.cos(q)*r, Math.max(-5, y), 350 + Math.sin(q)*r); hc.push(c.r, c.g, c.b); if (i < A && j < 3) { const a = j*(A+1) + i, b = a + A + 1; hi.push(a, b, a+1, a+1, b, b+1); } } });
    const hg = new T3.BufferGeometry(); hg.setAttribute('position', new T3.Float32BufferAttribute(hp, 3)); hg.setAttribute('color', new T3.Float32BufferAttribute(hc, 3)); hg.setIndex(hi); hg.computeVertexNormals();
    const hills = new T3.Mesh(hg, std({ vertexColors: true, flatShading: true, roughness: 1, side: T3.DoubleSide, envMapIntensity: env })); hills.frustumCulled = false; world.add(hills);
  }

  // Rekor izi: hıza göre renkli şerit
  function setPath(v, best) {
    if (v.pathMesh) { scene.remove(v.pathMesh); dispose(v.pathMesh); v.pathMesh = null; }
    v.pathOf = best; if (!best) return;
    const p = best.path, pos = [], col = [], idx = [], c = new T3.Color(), n = p.length / 3;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1)*3, b = Math.min(n - 1, i + 1)*3, dx = p[b] - p[a], dy = p[b+1] - p[a+1], l = Math.hypot(dx, dy) || 1;
      pos.push(p[i*3] - dy/l*1.1, 0, p[i*3+1] + dx/l*1.1, p[i*3] + dy/l*1.1, 0, p[i*3+1] - dx/l*1.1);
      c.setHSL(Math.max(0, Math.min(1, (p[i*3+2] - 110) / 170)) * .15, 1, .5).convertSRGBToLinear(); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i < n - 1) idx.push(i*2, i*2+1, i*2+2, i*2+2, i*2+1, i*2+3);
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    v.pathMesh = new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, side: T3.DoubleSide, depthTest: false, depthWrite: false })); v.pathMesh.renderOrder = -1; v.pathMesh.frustumCulled = false; scene.add(v.pathMesh);
  }

  function size(w, h) { R.setPixelRatio(1); R.setSize(w, h, false); puffM.uniforms.px.value = h * .95; }
  // Yavaş cihazda kademe kademe hafifler: önce çözünürlük ve gölge ayrıntısı, sonra gölgeler
  let low = 0, fw = 0, fh = 0;
  const fit = (w = fw, h = fh) => { fw = w; fh = h; const k = [1, .7, .5][low]; size(Math.round(w*k), Math.round(h*k)); };
  function lower() {
    if (low > 1) return false; low++;
    if (low === 1) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } else sun.castShadow = false;
    fit(); return true;
  }
  // Haritanın arka planı: aynı sahnenin tepeden çekilmiş tek karesi
  function topView(w, h) {
    size(w, h); const o = new T3.OrthographicCamera(-W/2, W/2, H/2, -H/2, 1, 2000); o.position.set(W/2, 900, H/2); o.up.set(0, 0, -1); o.lookAt(W/2, 0, H/2);
    const hide = [bodies, wheels, lamps, own, rayL, dots, rings, pts]; for (const v of views.values()) if (v.pathMesh) hide.push(v.pathMesh); const was = hide.map(x => x.visible); hide.forEach(x => x.visible = false);
    const fog = scene.fog; scene.fog = null; light(W/2, H/2, 760); R.render(scene, o); scene.fog = fog; hide.forEach((x, i) => x.visible = was[i]);
  }
  function light(x, z, r) {
    x = Math.round(x/8)*8; z = Math.round(z/8)*8; sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(SUN, 900);
    const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 50; c.far = 1900; c.updateProjectionMatrix(); }
  }

  const D = new T3.Object3D(), M = new T3.Matrix4(), col = new T3.Color(), seen = new WeakMap(), labels = new Map();
  const newView = () => ({ pose: { x: 0, y: 0, z: 0, a: 0, p: 0 }, camOf: null, setOf: null, blend: null, lag: 0, mode0: '', pathMesh: null, pathOf: null });
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function label(c) {
    const k = c.name + c.col; if (labels.has(k)) return labels.get(k);
    const t = tex(256, 64, g => { g.font = '700 48px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 9; g.strokeStyle = '#111'; g.fillStyle = c.col; g.strokeText(c.name, 128, 48); g.fillText(c.name, 128, 48); });
    const s = new T3.Sprite(new T3.SpriteMaterial({ map: t, fog: false, toneMapped: false, depthTest: false, sizeAttenuation: false })); s.scale.set(.2, .05, 1); s.renderOrder = 30; scene.add(s); labels.set(k, s); return s;
  }

  // s: { L izlenen araba, list, mode 'fov'|'chase', best, trace, rays, race, now, dt, rate }
  function render(s) {
    const { L, list, mode } = s, chase = mode === 'chase';
    if (!views.has(s.key)) views.set(s.key, newView());
    const v = views.get(s.key), pose = v.pose; now3 = s.key;
    if (s.trace ? v.pathOf !== s.best : v.pathMesh) setPath(v, s.trace ? s.best : null);
    for (const o of views.values()) if (o.pathMesh) o.pathMesh.visible = o === v;
    // Kamera; araba değişince yumuşak geçiş, yeni nesilde doğrudan başa dönüş
    if (v.camOf !== L || v.mode0 !== mode) { v.blend = v.camOf && v.setOf === list && v.mode0 === mode ? { ...pose, t: s.now } : null; if (!v.blend) v.lag = L.a; v.camOf = L; v.setOf = list; v.mode0 = mode; }
    v.lag += wrap(L.a - v.lag) * (1 - Math.exp(-s.dt * s.rate * 5));
    const a = chase ? v.lag : L.a, q = chase ? -46 : EYEX, buzz = s.still ? 0 : L.v / VMAX * .05 * Math.sin(L.t * 90);
    const to = { x: L.x + Math.cos(a)*q, y: (chase ? 17 : EYEY) + buzz, z: L.y + Math.sin(a)*q, a, p: chase ? -.17 : -.1 };
    if (v.blend) { const k = Math.min(1, (s.now - v.blend.t) / 450), e = k*k*(3 - 2*k); for (const f of ['x', 'y', 'z', 'p']) to[f] = v.blend[f] + (to[f] - v.blend[f])*e; to.a = v.blend.a + wrap(to.a - v.blend.a)*e; if (k === 1) v.blend = null; }
    Object.assign(pose, to); cam.position.set(pose.x, pose.y, pose.z); cam.up.set(0, 1, 0);
    cam.lookAt(pose.x + Math.cos(pose.a), pose.y + Math.tan(pose.p), pose.z + Math.sin(pose.a));
    if (!chase && !s.still) cam.rotateZ(-L.st * L.v / VMAX * .035);
    const fv = chase ? 50 : 60; if (cam.fov !== fv) { cam.fov = fv; cam.updateProjectionMatrix(); }
    sky.position.copy(cam.position); light(L.x + Math.cos(L.a)*150, L.y + Math.sin(L.a)*150, 330);
    // Arabalar
    let n = 0, w = 0, lm = 0; for (const sp of labels.values()) sp.visible = false;
    const wh = c => { for (const [i, [x, z, r]] of WH.entries()) { M.makeRotationY(-c.a).setPosition(c.x, 0, c.y); D.position.set(x, 3*r, z); D.rotation.set(0, i < 2 ? -c.st*.35 : 0, -c.s / (3*r), 'YXZ'); D.scale.set(r, r, i < 2 ? .9 : 1.15); D.updateMatrix(); wheels.setMatrixAt(w++, M.multiply(D.matrix)); } };
    for (const c of list) {
      const dead = !c.alive && !c.lap, was = seen.get(c); seen.set(c, dead);
      if (dead && was === false) for (let i = 0; i < 8; i++) puff(c.x, 3, c.y, 15 + Math.random()*10);
      if (c !== L && !c.alive && c.lap && !s.race) continue;
      if (c === L ? !chase : Math.hypot(c.x - pose.x, c.y - pose.z) < (s.duel ? 11 : 36) || Math.hypot(c.x - L.x, c.y - L.y) < (s.race ? 9 : 24)) continue;
      if (n >= MAXCARS) break;
      M.makeRotationY(-c.a).setPosition(c.x, 0, c.y); bodies.setMatrixAt(n, M); bodies.setColorAt(n++, col.copy(lin(dead ? '#6f747a' : c.col || (c === L ? s.col : '#e4e9ee'))));
      if (!dead && (c.th < -.1 || night)) lamps.setMatrixAt(lm++, M);
      wh(c);
      if (s.race && c !== L && !c.lap) { const sp = label(c); sp.visible = true; sp.position.set(c.x, 15, c.y); }
      if (c.slide && c.alive && Math.random() < .25) puff(c.x - Math.cos(c.a)*10, 1.5, c.y - Math.sin(c.a)*10, 9);
    }
    own.position.set(L.x, 0, L.y); own.rotation.y = -L.a; own.material.visible = !chase; sw.visible = !chase; own.castShadow = !chase; own.material.color.copy(lin(s.race ? L.col : s.col));
    if (!chase) { wh(L); swIn.rotation.x = L.st * .8; drawDash(L); }
    if (chase && L.slide) puff(L.x - Math.cos(L.a)*11, 1.5, L.y - Math.sin(L.a)*11, 8);
    bodies.count = n; wheels.count = w; lamps.count = lm; for (const o of [bodies, wheels, lamps]) o.instanceMatrix.needsUpdate = true; if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    // Duman
    puffs.forEach((p, i) => { const mineP = p.o === now3; if (mineP && p.life > 0) { p.life -= s.dt * .9; p.x += p.vx*s.dt; p.z += p.vz*s.dt; p.y += 5*s.dt; } const k = mineP ? Math.max(0, p.life) : 0; pp.set(k ? [p.x, p.y, p.z] : [0, -99, 0], i*3); pa[i*2] = k*.3; pa[i*2+1] = k ? p.s * (2.2 - k*1.3) : 0; });
    pg.attributes.position.needsUpdate = pg.attributes.k.needsUpdate = true;
    // Duyular
    const on = s.rays && L.alive && !v.blend; rayL.visible = dots.visible = rings.visible = on;
    if (on) {
      const rp = rayG.attributes.position.array;
      RAYS.forEach((r, i) => { const c = Math.cos(L.a + r), z = Math.sin(L.a + r), q = Math.min(chase ? 0 : 13, L.ray[i]), x1 = L.x + c*L.ray[i], z1 = L.y + z*L.ray[i]; rp.set([L.x + c*q, 1.6, L.y + z*q, x1, 1.6, z1], i*6); const k = .5 + L.ray[i]*.006; D.position.set(x1, 1.6, z1); D.rotation.set(0, 0, 0); D.scale.set(k, k, k); D.updateMatrix(); dots.setMatrixAt(i, D.matrix); });
      LOOK.forEach((d, i) => { const p = track.P[(L.m + Math.round(d / track.ds)) % track.N]; D.position.set(p[0], .5, p[1]); D.rotation.set(0, 0, 0); D.scale.set(1, 1, 1); D.updateMatrix(); rings.setMatrixAt(i, D.matrix); });
      dots.count = NR; rings.count = 3; rayG.attributes.position.needsUpdate = dots.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
    }
    R.render(scene, cam);
  }
  return { setTrack, fit, lower, level: () => low, topView, render, canvas };
}
