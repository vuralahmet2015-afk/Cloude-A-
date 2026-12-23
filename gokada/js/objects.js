/* Gökada — nesne çizici: örneklenmiş/devingen ağlar, yordamsal malzemeler, kademeli gölgeler */
'use strict';
(() => {
const V = G.V, M4 = G.M4, O = G.obj = { st: {}, dyn: [], meshes: {} };
// malzeme kimlikleri (köşe rengi alfa)
G.MAT = { matte: 0, wall: 1, tile: 2, wood: 3, stone: 4, win: 5, metal: 6, cloth: 7, paint: 8, leather: 9, chrome: 10, leaf: 11, lamp: 12, glow: 13, dark: 14, rock: 15, hull: 16, wing: 17, tail: 18, skin: 19, tuff: 20, glass: 21, boat: 22, basalt: 23, balloon: 24, cream: 25, rope: 26, marble: 27 };
const VS_HEAD = `#include frame
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC;
#ifdef INST
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2;
vec3 qr(vec4 q,vec3 v){ vec3 t=2.*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
#else
uniform mat4 uM,uPM; uniform vec4 uTint;
#endif
`;
const VS_OBJ = VS_HEAD + `out vec3 vW,vN,vO; out vec2 vU; out vec4 vCol; flat out vec4 vT; out vec4 vC,vPv; uniform vec4 uAnim;
void main(){ vec3 p=aP; vec3 n=aN.xyz;
#ifdef INST
 vec3 w=i0.xyz+qr(i1,p*i0.w),pw=w; vN=qr(i1,n); vT=i2;
#else
 if(uAnim.x>0.){ float k=smoothstep(uAnim.y,uAnim.z,length(p.xz)); p.y+=sin(uTime.x*uAnim.x+length(p.xz)*1.3)*uAnim.w*k; }
 vec3 w=(uM*vec4(p,1)).xyz,pw=(uPM*vec4(p,1)).xyz; vN=mat3(uM)*n; vT=uTint;
#endif
 vW=w; vO=p; vU=aU; vCol=aC; gl_Position=uVP*vec4(w,1); vC=uVPn*vec4(w,1); vPv=uPVP*vec4(pw,1); }`;
const VS_SH = VS_HEAD + `uniform mat4 uLVP; void main(){
#ifdef INST
 vec3 w=i0.xyz+qr(i1,aP*i0.w);
#else
 vec3 w=(uM*vec4(aP,1)).xyz;
#endif
 gl_Position=uLVP*vec4(w,1); gl_Position.z=max(gl_Position.z,-gl_Position.w); }`;
const FS_OBJ = `#include frame
#include util
#include gbuf
#include terrainMat
in vec3 vW,vN,vO; in vec2 vU; in vec4 vCol; flat in vec4 vT; in vec4 vC,vPv; uniform vec4 uNight; uniform vec3 uLvA,uLvB,uLvC;
vec3 bump(vec3 N,float h,float s){ vec3 dx=dFdx(vW),dy=dFdy(vW); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=(r1*hx+r2*hy)*sign(det); return normalize(abs(det)*N-g*s); }
float ln(float x,float w,float fw){ float d=abs(fract(x-.5)-.5); return 1.-smoothstep(w,w+fw,d); }
vec3 nazar(vec2 p,vec3 base){ float r=length(p),e=fwidth(r)+.002; vec3 c=base; c=mix(c,vec3(.012,.035,.26),1.-smoothstep(1.-e,1.,r)); c=mix(c,vec3(.86,.88,.90),1.-smoothstep(.70-e,.70,r)); c=mix(c,vec3(.10,.42,.78),1.-smoothstep(.48-e,.48,r)); c=mix(c,vec3(.008,.012,.03),1.-smoothstep(.24-e,.24,r)); return c; }
void main(){ grad(vW); int m=int(vCol.a*255.+.5); vec3 a=pow(vCol.rgb,vec3(2.2)); vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float d=distance(vW,uCam.xyz),ro=.85,id=0.,pr=0.,ao=1.; float lod=1.-smoothstep(60.,240.,d); vec2 u=vU; float sd=vT.w; float fw=max(fwidth(u.x),fwidth(u.y));
 if(m==1){ a*=vT.rgb; float n=vfbm(vW.xz*.7+vW.y*1.3),k=vfbm(vec2((vW.x+vW.z)*2.2,vW.y*.35)); a*=.86+.2*n; a=mix(a,a*vec3(.70,.64,.55),smoothstep(.55,.9,k)*.55); a=mix(a,a*vec3(.62,.56,.46),smoothstep(1.4,.0,u.y)*.35*k); N=bump(N,vnoise(vW.xz*9.+vW.y*11.),.006*lod); ro=.92; }
 else if(m==2){ vec2 t=u*vec2(4.4,3.0); float c=cos(t.x*6.2831853),r=fract(t.y); float h=c*.5+.5; float id2=hash12(floor(t+vec2(.5,0.))+floor(sd*97.)); vec3 b=mix(a*.72,a*1.25,id2); b=mix(b,b*vec3(.75,.72,.62),vfbm(vW.xz*.9)*.7); float f=1.-smoothstep(.12,.5,fw*3.); a=mix(a*.92,b*(.55+.55*h)*(.72+.38*smoothstep(0.,.25,r)),f); N=mix(N,bump(N,h*.05+r*.035,1.2),f); ao=mix(.85,.55+.45*h,f); ro=.88; }
 else if(m==3){ float p=u.x*5.; float s=ln(p,.03,fw*5.+.01); float g=vnoise(vec2(u.x*46.,u.y*1.8)+floor(p)*7.); a*=(.62+.55*g)*mix(1.,.45,s)*(.8+.4*hash12(vec2(floor(p),sd))); N=bump(N,-s*.01+g*.002,lod); ro=.72; }
 else if(m==4||m==27){ a*=vT.rgb; float bh=m==27?1.05:.36,bw=m==27?1.9:.78; float r=floor(u.y/bh); vec2 q=vec2(u.x/bw+.5*mod(r,2.)+.15*hash12(vec2(r,3.)),u.y/bh); vec2 f=abs(fract(q)-.5); float e=max(f.x-.5+.035/bw*1.2,f.y-.5+.035/bh*1.2); float jt=smoothstep(-.012-fw,.012+fw,e); float hh=hash12(floor(q)+sd); float n=vfbm(u*2.3+sd*9.),n2=vfbm(vW.xz*.35+vW.y*.3); a*=mix(.72,1.15,hh*(m==27?.35:1.)+(m==27?.45:0.))*(.72+.5*n); a=mix(a,a*vec3(.66,.62,.50),smoothstep(.45,.8,n2)*.6); a*=mix(1.,.5,jt); N=bump(N,-jt*.02+n*.014+hh*.006,lod*1.1); ao=mix(1.,.6,jt); ro=m==27?.62:.92; }
 else if(m==5){ float nt=uNight.x; float on=step(.38,fract(sd*37.7+floor(vW.x*.4)*.37+floor(vW.y*.45)*.71+floor(vW.z*.4)*.53)); vec2 q=abs(fract(u*vec2(2.,2.))-.5); float fr=smoothstep(.42,.45,max(q.x,q.y)); if(nt*on>.01&&fr<.5){ a=vec3(1.,.60,.24)*mix(.55,1.,vnoise(vW.xz*3.+vW.y)); id=3.; pr=.22*nt+.02; ro=.5; } else { a=mix(vec3(.018,.026,.034),vec3(.62,.60,.55),fr); ro=mix(.08,.7,fr); } }
 else if(m==6){ pr=.85; ro=.42+.2*vnoise(vW.xz*7.+vW.y*7.); a*=.8+.3*vfbm(vO.xz*2.+vO.y*2.); }
 else if(m==7){ id=5.; pr=.75; a*=vT.rgb; float g=vnoise(u*vec2(60.,60.)); float sm=ln(u.y*1.1,.012,fw*1.1+.004); a*=(.93+.08*g)*mix(1.,.72,sm); ro=.9; }
 else if(m==24){ id=5.; pr=.85; float g=ln(u.x,.02,fw+.01); a*=vT.rgb; a*=mix(1.,.72,g*lod)*(.96+.06*vnoise(u*9.)); ro=.62; float bn=uNight.y*vT.w; if(bn>.01){ a+=0.; } }
 else if(m==8||m==16||m==17||m==18){ id=2.; pr=.0; ro=.34; vec3 A=uLvA,B=uLvB,Cc=uLvC; vec3 o=vO; float e=.004+fw;
  if(m==8) A=vCol.r*vCol.g*vCol.b>.98?uLvA:a*vT.rgb;
  else if(m==16){ if(o.y>.60&&length((o.xz-vec2(0.,-2.42))/vec2(.40,.56))<1.) discard; a=A; float st=.30+.10*smoothstep(-4.2,-1.,o.z)+.26*smoothstep(1.,4.4,o.z); a=mix(a,B,smoothstep(.055+e,.055,abs(o.y-st))); a=mix(a,B,smoothstep(.012+e,.012,abs(o.y-st+.10))); a=mix(a,Cc,smoothstep(-.20+e,-.20,o.y+.0*o.z)); A=a; float pl=max(ln(o.z*1.25,.004,e*1.25),ln(o.y*2.1+.25,.0035,e*2.)*step(-.1,o.y)); float rv=(1.-smoothstep(.10,.16,length(fract(vec2(o.y*26.,o.z*26.))-.5)))*smoothstep(.035,.02,abs(fract(o.z*1.25-.5)-.5))*lod; A*=1.-.35*pl; N=bump(N,-pl*.004+rv*.0012,lod); }
  else if(m==17){ a=A; float ax=abs(o.x); a=mix(a,B,smoothstep(e,0.,abs(ax-4.62)-.16)); a=mix(a,B,smoothstep(e,0.,abs(ax-4.92)-.045)); if(ax>2.6&&ax<4.35) a=nazar((vec2(ax,o.z)-vec2(3.42,-.38))/.46,a); A=a; float rb=ln(ax*2.6,.0,.16)*lod; float pl=max(ln(ax*.87,.0022,e*.9),smoothstep(.007+e,.004,abs(o.z-.42+.06*ax*.4))); A*=1.-.30*pl; N=bump(N,rb*.0035-pl*.003,lod); }
  else { a=A; a=mix(a,B,smoothstep(e,0.,abs(o.y-2.02)-.05)); a=nazar((vec2(o.z,o.y)-vec2(4.02,1.60))/.27,a); A=a; float pl=ln(o.y*2.3+.2,.003,e*2.); A*=1.-.25*pl; N=bump(N,-pl*.002,lod); }
  float gr=vfbm(o.xz*3.1+o.y*2.7); A*=.90+.14*gr; ro=mix(.26,.46,smoothstep(.45,.8,gr)); a=A; }
 else if(m==9){ float n=vnoise(vO.xz*60.+vO.y*60.); ro=.55+.15*n; N=bump(N,n*.0015,lod); a*=.85+.25*vfbm(vO.xz*6.+vO.y*6.); }
 else if(m==10){ pr=.97; ro=.20; }
 else if(m==11){ id=1.; pr=.5; float n=vfbm(vW.xz*3.+vW.y*4.); a*=vT.rgb; a*=.45+1.*n; N=bump(N,n*.3,lod); ro=.9; if(vnoise(vW.xz*7.+vW.y*6.)<.24*lod) discard; }
 else if(m==12){ if(uNight.x>.02){ id=3.; pr=.34*uNight.x+.02; a=vec3(1.,.70,.36); } else { a=vec3(.75,.68,.55); ro=.3; } }
 else if(m==13){ id=3.; pr=vT.w; a*=vT.rgb; }
 else if(m==14){ a*=.9+.2*vnoise(vO.xz*20.); ro=.9; }
 else if(m==15||m==20||m==23){ float L=m==15?(N.y<.5?4.:3.):m==20?7.:6.; Mat r=wall(vW+sd*50.,N,L,m==20?8.:9.); a=r.a*mix(.75,1.15,vfbm(vW.xz*.2+sd))*vT.rgb; if(m==20){ float bd=vnoise(vec2(vW.y*.55+sd*9.,1.)); a*=mix(vec3(1.05,.90,.78),vec3(1.),bd); } N=normalize(N+r.n*.9); ro=r.r; ao=r.ao; float wet=smoothstep(1.4,.2,vW.y); a*=mix(1.,.45,wet); ro=mix(ro,.35,wet); }
 else if(m==19){ ro=.55; id=1.; pr=.12; }
 else if(m==21){ ro=.06; a=vec3(.02,.03,.035); id=2.; }
 else if(m==22){ a*=1.; float p=ln(u.y*7.,.03,fw*7.+.02); a=(u.y>-.5)?a:a; a*=mix(1.,.62,p)*(.82+.3*vfbm(vO.xz*3.+vO.y*5.)); if(sd>.0) a=mix(a,a*vT.rgb,step(.5,vCol.r+vCol.g+vCol.b-1.2)); ro=.5; }
 else if(m==25){ ro=.4; id=2.; a=uLvB*(.9+.1*vfbm(vO.xz*4.)); }
 else if(m==26){ ro=.9; a*=.7+.5*ln(u.y*30.+u.x*20.,.2,.2); }
 else { a*=vT.rgb; }
 ro=mix(ro,ro*.45,uFog.w*.7*step(id,2.5)); a*=1.-.25*uFog.w; writeG(a,ao,N,ro,id,pr); writeVel(vC,vPv); }`;
const IS = 12; // örnek başına float: konum+ölçek, kuaterniyon, renk+tohum
O.reg = (name, mb, o = {}) => { const m = mb.build ? mb.build() : mb; const e = O.meshes[name] = { m, name, far: o.far || 6000, near: 0, shadow: o.shadow !== false, cull: o.cull !== false, lod: o.lod, lodD: o.lodD || 0, isLod: false }; return e; };
O.add = (name, p, q = [0, 0, 0, 1], s = 1, tint = [1, 1, 1], seed = Math.random()) => { const L = O.st[name] || (O.st[name] = { d: [], n: 0 }); L.d.push(p[0], p[1], p[2], s, q[0], q[1], q[2], q[3], tint[0], tint[1], tint[2], seed); L.n++; return L.n - 1; };
O.yaw = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
O.init = q => {
  const gl = G.gl; O.q = q; O.P = { i: G.prog('objInst', VS_OBJ, FS_OBJ, { INST: 1 }), d: G.prog('objDyn', VS_OBJ, FS_OBJ), si: G.prog('shInst', VS_SH, null, { INST: 1 }), sd: G.prog('shDyn', VS_SH, null) };
  for (const n in O.st) { const L = O.st[n]; L.a = new Float32Array(L.d); L.d = null; L.e = O.meshes[n]; if (!L.e) throw Error('ağ yok ' + n); }
  O.buf = gl.createBuffer(); O.tmp = new Float32Array(IS * 6000); gl.bindBuffer(gl.ARRAY_BUFFER, O.buf); gl.bufferData(gl.ARRAY_BUFFER, O.tmp.byteLength * 4, gl.DYNAMIC_DRAW); O.cap = O.tmp.byteLength * 4; O.livery = [[.42, .012, .010], [.80, .72, .56], [.10, .035, .025]];
};
const inst = (vao, off) => { const gl = G.gl; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, O.buf); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, IS * 4, off + i * 16); gl.vertexAttribDivisor(4 + i, 1); } };
// görünür örnekleri topla ve çiz
const gather = (fr, cam, minR, shadow, cb) => { const jobs = []; let o = 0; const T = O.tmp, mxN = T.length / IS; for (const n in O.st) { const L = O.st[n], e = L.e; if (shadow && !e.shadow) continue; const a = L.a, r0 = e.m.r, far = e.far, lod = e.lod ? O.meshes[e.lod] : null; const s0 = o; let k2 = []; for (let i = 0; i < L.n; i++) { const b = i * IS, x = a[b], y = a[b + 1], z = a[b + 2], r = r0 * a[b + 3], dx = x - cam[0], dy = y - cam[1], dz = z - cam[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > (far + r) * (far + r) || r * r < d2 * minR * minR) continue; if (!G.sphVis(fr, x, y, z, r)) continue; if (lod && d2 > e.lodD * e.lodD) { k2.push(b); continue; } if (o >= mxN) break; for (let q = 0; q < IS; q++) T[o * IS + q] = a[b + q]; o++; } if (o > s0) jobs.push([e, s0, o - s0]); if (k2.length) { const s1 = o; for (const b of k2) { if (o >= mxN) break; for (let q = 0; q < IS; q++) T[o * IS + q] = a[b + q]; o++; } jobs.push([lod, s1, o - s1]); } }
  if (!o) return; const gl = G.gl; gl.bindBuffer(gl.ARRAY_BUFFER, O.buf); gl.bufferData(gl.ARRAY_BUFFER, O.cap, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, T.subarray(0, o * IS)); for (const [e, s, n] of jobs) { inst(e.m.vao, s * IS * 4); cb && cb(e); e.m.draw(n); } };
O.nightU = () => [G.smooth(1.5, -4, G.atmo.el), G.time * 0, 0, 0];
O.draw = () => { const gl = G.gl, Te = G.terrain, u = { tAlb: Te.alb, tMN: Te.mn, uBias: G.q.bias || 0, uLodT: Te.lodT(), uNight: O.nightU(), uLvA: O.livery[0], uLvB: O.livery[1], uLvC: O.livery[2] }; const C = G.cam; O.P.i.use(u); G.state({ depth: true, cull: false }); gather(C.fr, C.p, .0016, false); O.P.d.use(u); for (const d of O.dyn) { if (d.hide || d.glass) continue; const p = d.m; if (d.r !== 0 && !G.sphVis(C.fr, p[12], p[13], p[14], (d.r || d.e.m.r) * (d.s || 1))) continue; O.P.d.set({ uM: d.m, uPM: d.pm || d.m, uTint: d.tint || [1, 1, 1, 0], uAnim: d.anim || [0, 0, 0, 0] }); d.e.m.draw(); } gl.bindVertexArray(null); };
O.endFrame = () => { for (const d of O.dyn) { if (!d.pm) d.pm = new Float32Array(16); d.pm.set(d.m); } };
// devingen nesne
O.dynAdd = (mesh, o = {}) => { const e = typeof mesh === 'string' ? O.meshes[mesh] : { m: mesh, shadow: true }; const d = { e, m: M4.id(), pm: null, ...o }; O.dyn.push(d); return d; };

// ───────── kademeli gölge haritaları ─────────
const S = G.shadow = { m: [M4.id(), M4.id(), M4.id()] };
S.init = q => { S.n = q.csm == null ? 3 : q.csm; S.r = q.csmRes || 2048; if (!S.n) return; S.t = G.tex({ w: S.r, h: S.r, layers: S.n, fmt: 'd24', shadow: true }); S.f = Array.from({ length: S.n }, (_, i) => G.fbo([], { tex: S.t, layer: i })); S.r0 = q.csmR0 || 34; S.k = q.csmK || 5.2; };
S.uni = () => S.n && S.t && S.flat ? { tCSM: S.t, uCsm: S.flat, uCsmP: [S.r, S.n, S.r0, S.k] } : { ...(S.t ? { tCSM: S.t } : {}), uCsmP: [1, 0, 1, 1] }; // alacakaranlıkta başlanırsa henüz gölge yok
S.render = (frame, cut) => { if (!S.n) return; const gl = G.gl, L = G.atmo.main; if (L[1] < -.02) return; const Lc = V.norm([L[0], Math.max(L[1], .035), L[2]]), C = G.cam, f = G.Q.rot(C.q, [0, 0, -1]); S.flat = S.flat || new Float32Array(48);
  for (let i = 0; i < S.n; i++) { if (i > 0 && !cut && (frame + i) % (i === 1 ? 2 : 4)) continue; const R = S.r0 * Math.pow(S.k, i), foc = i === 0 && C.focus ? C.focus : V.mad(C.p, f, R * (i === 0 ? .62 : .78)); const up = Math.abs(Lc[1]) > .95 ? [1, 0, 0] : [0, 1, 0], z = Lc, x = V.norm(V.cross(up, z)), y = V.cross(z, x), tx = 2 * R / S.r; const cx = Math.round(V.dot(foc, x) / tx) * tx, cy = Math.round(V.dot(foc, y) / tx) * tx, cz = V.dot(foc, z); const c = V.add(V.add(V.mul(x, cx), V.mul(y, cy)), V.mul(z, cz)), D = R * 2.2 + 260, vw = M4.look(V.mad(c, z, D), c, up), pr = M4.ortho(-R, R, -R, R, 0, D * 2), m = M4.mul(pr, vw); S.m[i] = m; S.flat.set(m, i * 16);
    S.f[i].bind(); G.state({ depth: true, cull: false }); gl.clearBufferfv(gl.DEPTH, 0, [1]); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); const fr = M4.frustum(m); O.P.si.use({ uLVP: m }); gather(fr.slice(0, 4), foc, i === 0 ? .004 : i === 1 ? .003 : .0035, true); O.P.sd.use({ uLVP: m }); for (const d of O.dyn) { if (d.hide || d.noSh || d.glass) continue; const p = d.m; if (!G.sphVis(fr.slice(0, 4), p[12], p[13], p[14], (d.r || d.e.m.r) * (d.s || 1))) continue; O.P.sd.set({ uM: d.m }); d.e.m.draw(); } if (i < 2 && G.life) G.life.shadow(m); if (G.veg && G.veg.shadow) G.veg.shadow(i, m, fr.slice(0, 4), foc, R, Lc); gl.disable(gl.POLYGON_OFFSET_FILL); } gl.bindVertexArray(null); };
})();
