/* Gökada — okyanus: JONSWAP spektrumu, GPU FFT (3 kademe), köpük, kıyı dalgaları, yansıma/kırılma */
'use strict';
(() => {
const O = G.ocean = { L: [391, 57, 11.3], amp: 1, chop: 1.15 }, g = 9.81, PI = Math.PI, W = G.world;
let N = 256;
// ── başlangıç spektrumu (CPU) ──
O.spectrum = (U, dirA, fetch = 90000) => {
  O.U = U; const nC = 3, d = new Float32Array(N * nC * N * 4), rnd = G.rng(4242), gauss = () => { const u = Math.max(rnd(), 1e-9), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * PI * v); };
  const al = .076 * Math.pow(U * U / (fetch * g), .22), wp = 22 * Math.pow(g * g / (U * fetch), 1 / 3);
  const S = w => { if (w < 1e-4) return 0; const sg = w <= wp ? .07 : .09, r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp)); return al * g * g / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(3.3, r); };
  const Dn = {}; const Dir = (w, th) => { const s = Math.min(w > wp ? 9.77 * Math.pow(w / wp, -2.2) : 6.97 * Math.pow(w / wp, 5), 14) + 1.2; const key = s.toFixed(1); let n = Dn[key]; if (!n) { let a = 0; for (let i = 0; i < 128; i++) a += Math.pow(Math.abs(Math.cos((i / 128 - .5) * PI)), 2 * s) * 2 * PI / 128; n = Dn[key] = 1 / a; } return n * Math.pow(Math.abs(Math.cos(G.wrap(th) / 2)), 2 * s); };
  const cut = [0, 2 * PI / O.L[1] * 7, 2 * PI / O.L[2] * 7, 1e9], big = [];
  const h0 = []; for (let c = 0; c < nC; c++) {
    const L = O.L[c], dk = 2 * PI / L, a = new Float32Array(N * N * 2); h0.push(a);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const g1 = gauss(), g2 = gauss(), kx = (x < N / 2 ? x : x - N) * dk, kz = (y < N / 2 ? y : y - N) * dk, k = Math.hypot(kx, kz); if (k < 1e-6 || k <= cut[c] || k > cut[c + 1]) continue;
      const w = Math.sqrt(g * k), th = Math.atan2(kz, kx); let s2 = S(w) * Dir(w, th - dirA) * g / (2 * w) / k; { const ks = 2 * PI / 78, dth = G.wrap(th - dirA - .9), r = (k - ks) / (ks * .14); s2 += .016 / (ks * ks * .14 * .3 * 2.5) * Math.exp(-r * r * .5) * Math.exp(-dth * dth / .10); }
      s2 *= Math.exp(-k * k * 1.2e-5 * 9); const m = Math.sqrt(s2) * dk * .5, re = g1 * m, im = g2 * m, i = (y * N + x) * 2; a[i] = re; a[i + 1] = im; if (c < 2) big.push([re * re + im * im, kx, kz, re, im, w, k, c]);
    }
  }
  for (let c = 0; c < nC; c++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 2, j = (((N - y) % N) * N + (N - x) % N) * 2, o = (y * N * nC + c * N + x) * 4, a = h0[c]; d[o] = a[i]; d[o + 1] = a[i + 1]; d[o + 2] = a[j]; d[o + 3] = -a[j + 1]; }
  big.sort((a, b) => b[0] - a[0]); O.waves = big.slice(0, 90); O.tH0 ? O.tH0.sub(d) : (O.tH0 = G.tex({ w: N * nC, h: N, fmt: 'rgba32f', filter: 'nearest', data: d }));
};
// CPU dalga yüksekliği (uçak/tekne yüzdürme)
O.shoal = (x, z) => { const h = W.hAt(x, z); return h > 0 ? 0 : [G.clamp(-h / 16, 0, 1), G.clamp(-h / 3.2, 0, 1)]; };
O.height = (x, z, t = G.time) => { const at = O.shoal(x, z); if (!at) return 0; let px = x, pz = z, y = 0; for (let it = 0; it < 2; it++) { let dx = 0, dz = 0; y = 0; for (const w of O.waves) { const p = w[1] * px + w[2] * pz - w[5] * t, c = Math.cos(p), s = Math.sin(p), a = 2 * at[w[7]] * O.amp, h = (w[3] * c - w[4] * s) * a; y += h; const q = (w[3] * s + w[4] * c) * a * O.chop / w[6]; dx += w[1] * q; dz += w[2] * q; } px = x - dx; pz = z - dz; } return y; };
O.normal = (x, z, e = 1.6) => { const a = O.height(x - e, z), b = O.height(x + e, z), c = O.height(x, z - e), d = O.height(x, z + e); return G.V.norm([a - b, 2 * e, c - d]); };

const FS_SPEC = `uniform sampler2D tH0; uniform vec4 uP; uniform vec3 uL; layout(location=0) out vec4 a; layout(location=1) out vec4 b; vec2 cm(vec2 x,vec2 y){ return vec2(x.x*y.x-x.y*y.y,x.x*y.y+x.y*y.x); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int n=int(uP.x),c=q.x/n; ivec2 i=ivec2(q.x-c*n,q.y); vec2 m=vec2(i.x<n/2?i.x:i.x-n,i.y<n/2?i.y:i.y-n); vec2 k=m*6.2831853/uL[c]; float K=max(length(k),1e-5),w=sqrt(9.81*K)*uP.y; vec4 h=texelFetch(tH0,q,0)*uP.z; vec2 e=vec2(cos(w),-sin(w)); vec2 H=cm(h.xy,e)+cm(h.zw,vec2(e.x,-e.y)); vec2 iH=vec2(-H.y,H.x); float ik=1./K;
 vec2 dx=-iH*k.x*ik,dz=-iH*k.y*ik,dy=H,hx=iH*k.x,hz=iH*k.y,xx=H*k.x*k.x*ik,zz=H*k.y*k.y*ik,xz=H*k.x*k.y*ik; if(i.x==n/2||i.y==n/2){ dx=dz=dy=hx=hz=xx=zz=xz=vec2(0); }
 #define PK(u,v) (u+vec2(-v.y,v.x))
 a=vec4(PK(dx,dz),PK(dy,xz)); b=vec4(PK(hx,hz),PK(xx,zz)); }`;
const FS_FFT = `uniform sampler2D tA,tB; uniform vec4 uP; layout(location=0) out vec4 a; layout(location=1) out vec4 b; vec2 cm(vec2 x,vec2 y){ return vec2(x.x*y.x-x.y*y.y,x.x*y.y+x.y*y.x); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int n=int(uP.x),s=int(uP.y); bool hz=uP.z<.5; int c=hz?(q.x/n)*n:0; int i=hz?q.x-c:q.y; int e=(i/s)*(s/2)+i%(s/2); ivec2 p0=hz?ivec2(c+e,q.y):ivec2(q.x,e),p1=hz?ivec2(c+e+n/2,q.y):ivec2(q.x,e+n/2); float t=6.2831853*float(i)/float(s); vec2 w=vec2(cos(t),sin(t)); vec4 A0=texelFetch(tA,p0,0),A1=texelFetch(tA,p1,0),B0=texelFetch(tB,p0,0),B1=texelFetch(tB,p1,0); a=A0+vec4(cm(w,A1.xy),cm(w,A1.zw)); b=B0+vec4(cm(w,B1.xy),cm(w,B1.zw)); }`;
const FS_ASM = `uniform sampler2D tA,tB; uniform sampler2DArray tF; uniform vec4 uP; uniform vec4 uQ; layout(location=0) out vec4 a; layout(location=1) out vec4 b; in vec2 vUv;
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int c=int(uP.y); ivec2 p=q+ivec2(c*int(uP.x),0); vec4 A=texelFetch(tA,p,0),B=texelFetch(tB,p,0); float l=uP.z; float xx=1.+l*B.z,zz=1.+l*B.w,xz=l*A.w; float J=xx*zz-xz*xz; vec2 s=vec2(B.x/max(xx,.35),B.y/max(zz,.35)); float f=texelFetch(tF,ivec3(q,c),0).a; f=max(f*uQ.x,clamp((uQ.y-J)*uQ.z,0.,1.)); a=vec4(l*A.x,A.z,l*A.y,J); b=vec4(s,dot(s,s),f); }`;
const WK = O.WK = 420;
const FS_WAKE = `#include util
uniform sampler2D tP; uniform vec4 uO; uniform vec4 uS[24]; uniform int uN; uniform vec2 uD; in vec2 vUv; out vec4 o;
void main(){ vec2 w=uO.xy+(vUv-.5)*${WK}.; vec2 pu=(w-uO.zw)/${WK}.+.5; vec4 p=vec4(0); if(all(greaterThan(pu,vec2(0)))&&all(lessThan(pu,vec2(1)))){ vec2 e=vec2(1./float(textureSize(tP,0).x),0); p=textureLod(tP,pu,0.)*.88+.03*(textureLod(tP,pu+e.xy,0.)+textureLod(tP,pu-e.xy,0.)+textureLod(tP,pu+e.yx,0.)+textureLod(tP,pu-e.yx,0.)); } p*=uD.x; for(int i=0;i<24;i++){ if(i>=uN) break; float d=length(w-uS[i].xy)/uS[i].z; p.r=max(p.r,uS[i].w*smoothstep(1.,.35,d)); } o=min(p,vec4(1.5)); }`;
const FS_FOAM = `#include util
#include tile
in vec2 vUv; out vec4 o; void main(){ vec2 u=vUv; vec2 w=u+.03*vec2(pf(u,5.,4,1.),pf(u,5.,4,2.)); vec3 a=pw(w,11.,3.),b=pw(w+.4,23.,4.),c=pw(u+.1,53.,6.); float l=(1.-smoothstep(.0,.30,a.y-a.x))*.65+(1.-smoothstep(.0,.30,b.y-b.x))*.45; float bub=smoothstep(.5,.1,c.x); float n=pf(u,4.,5,8.)*.5+.5; o=vec4(clamp(l*(.55+.7*n)+bub*.18,0.,1.),n,bub,1.); }`;
G.chunks.oceanS = `
uniform sampler2DArray tDisp,tSlope; uniform sampler2D tHt,tSd,tFoam,tWake; uniform vec4 uOL,uOA; uniform vec4 uWk; uniform float uAmpS;
float wdep(vec2 p){ vec2 u=(p+${W.H}.)/${W.S}.; if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1)))) return 45.; return -textureLod(tHt,u,0.).r; }
float sdc(vec2 p){ vec2 u=(p+${W.H}.)/${W.S}.; if(any(lessThan(u,vec2(.002)))||any(greaterThan(u,vec2(.998)))) return 900.; return textureLod(tSd,u,0.).r; }
// kıyıya vuran dalgalar: x=yükseklik y=köpük z=faz z
vec3 shore(vec2 p,float dep,float sd,float t){ float e=smoothstep(95.,30.,sd)*smoothstep(-6.,7.,sd)*smoothstep(6.5,2.2,dep); if(e<=0.) return vec3(0); float n=vnoise(p*.013)*1.7+vnoise(p*.04)*.6; float ph=sd/21.+t*.135+n; float f=fract(ph); float set=.35+.65*smoothstep(.25,.75,vnoise(vec2(floor(ph)*7.3,0.)+p*.006)); float cr=pow(f,5.)*smoothstep(1.,.965,f); float amp=.62*set*e; float br=smoothstep(52.,18.,sd); float fo=smoothstep(.62,.97,f)*smoothstep(1.,.985,f)*br*set; fo=max(fo,exp(-(1.-f)*0.)*exp(-f*4.2)*br*set*.85); return vec3(cr*amp,fo*e,f); }
`;
const VS_OC = `#include frame
#include util
#include oceanS
layout(location=0) in vec2 aP; layout(location=4) in vec4 aI; layout(location=5) in vec4 aM; out vec3 vW; out vec2 vX; out vec4 vC,vPv; out vec3 vS;
void main(){ vec2 w=aI.xy+aP*aI.z,ix=aP; float st=aI.z,a=aM.x,b=aM.y,k=0.; for(int m=0;m<4;m++){ k=clamp((distance(vec3(w.x,0.,w.y),uCam.xyz)-a)/(b-a),0.,1.); if(k<=0.) break; vec2 od=fract(ix*.5)*2.; w-=od*st*k; if(k<1.) break; ix=(ix-od)*.5; st*=2.; a*=2.; b*=2.; k=0.; } float d=distance(vec3(w.x,0.,w.y),uCam.xyz); vX=w; float dep=wdep(w),sd=sdc(w); vec3 D=vec3(0); float cs=st*(1.+k); if(d<9000.){ float l0=max(log2(cs*uOL.w/uOL.x)+.2,0.); D+=textureLod(tDisp,vec3(w/uOL.x,0.),l0).xyz*clamp(dep/16.,0.,1.)*smoothstep(9000.,4000.,d); if(cs<9.){ float l1=max(log2(cs*uOL.w/uOL.y)+.2,0.); D+=textureLod(tDisp,vec3(w/uOL.y,1.),l1).xyz*clamp(dep/3.2,0.,1.)*smoothstep(9.,3.,cs); } }
 vec3 sh=cs<6.?shore(w,dep,sd,uTime.x):vec3(0); vS=vec3(D.y,sh.x,dep); vec3 p=vec3(w.x,0.,w.y)+D; p.y+=sh.x; if(sd<14.) p.y+=(.10*sin(uTime.x*.85+vnoise(w*.02)*9.)-.03)*smoothstep(14.,2.,sd); vW=p; gl_Position=uVP*vec4(p,1); vC=uVPn*vec4(p,1); vPv=uPVP*vec4(p,1); }`;
const FS_OC = `#include frame
#include util
#include oceanS
#include brdf
#include ambient
#include env
#include sunsh
#include csm
#include cloudsh
#include ap
in vec3 vW; in vec2 vX; in vec4 vC,vPv; in vec3 vS; layout(location=0) out vec4 o; layout(location=1) out vec4 oV; uniform sampler2D tLit,tLin; uniform vec4 uOq;
vec3 vpos(vec2 uv,float z){ return vec3((uv*2.-1.)/vec2(uP[0][0],uP[1][1])*z,-z); }
void main(){ vec3 V=uCam.xyz-vW; float dist=length(V); V/=dist; float dep=vS.z; vec2 fc=gl_FragCoord.xy*uRes.zw; float zw=gl_FragCoord.w>0.?1./gl_FragCoord.w:1.;
 vec4 s0=texture(tSlope,vec3(vX/uOL.x,0.)),s1=texture(tSlope,vec3(vX/uOL.y,1.)),s2=texture(tSlope,vec3(vX/uOL.z,2.)); vec3 wl=smoothstep(vec3(26.),vec3(110.),uOL.xyz*uRes.y*uP[1][1]*.5/dist); s0.xy*=wl.x; s1.xy*=wl.y; s2.xy*=wl.z; float a0=clamp(dep/16.,0.,1.),a1=clamp(dep/3.2,0.,1.),a2=clamp(dep/.8,.15,1.); vec2 S=s0.xy*a0+s1.xy*a1+s2.xy*a2; float var=max(s0.z-dot(s0.xy,s0.xy),0.)*a0*a0+max(s1.z-dot(s1.xy,s1.xy),0.)*a1*a1+max(s2.z-dot(s2.xy,s2.xy),0.)*a2*a2;
 // esinti yamaları
 float gust=vfbm(vX*.0016+uTime.x*vec2(.004,.003)); S*=mix(.62,1.18,gust); var*=mix(.35,1.4,gust*gust*1.6);
 float sd=sdc(vX); vec3 sh=shore(vX,dep,sd,uTime.x); if(dist<900.){ vec2 e=vec2(.8,0.); float hx=shore(vX+e.xy,dep,sdc(vX+e.xy),uTime.x).x-sh.x,hz=shore(vX+e.yx,dep,sdc(vX+e.yx),uTime.x).x-sh.x; S+=vec2(hx,hz)/.8*smoothstep(900.,300.,dist); }
 vec2 wu=(vX-uWk.xy)/${WK}.+.5; float wk=0.; if(all(greaterThan(wu,vec2(.01)))&&all(lessThan(wu,vec2(.99)))){ wk=textureLod(tWake,wu,0.).r; vec2 e=vec2(1./float(textureSize(tWake,0).x),0.); S+=(vec2(textureLod(tWake,wu-e.xy,0.).r-textureLod(tWake,wu+e.xy,0.).r,textureLod(tWake,wu-e.yx,0.).r-textureLod(tWake,wu+e.yx,0.).r))*.22; }
 if(uFog.w>.01){ vec2 rp=vX*1.7; vec2 id=floor(rp); vec2 h=hash22(id); float t=fract(uTime.x*1.7+h.x*7.); vec2 q=fract(rp)-(.3+.4*h); float r=length(q); S+=q/max(r,.01)*sin((r-t*.42)*46.)*exp(-abs(r-t*.42)*26.)*(1.-t)*.55*uFog.w*smoothstep(140.,20.,dist); var+=.012*uFog.w; }
 vec3 N=normalize(vec3(-S.x,1.,-S.y)); float nv0=dot(N,V); if(nv0<.03){ N=normalize(N+V*(.03-nv0)); } float nv=max(dot(N,V),.02);
 float fade=smoothstep(200.,6000.,dist); float a=sqrt(clamp(var*1.0+.00035+.006*fade,.0004,.16)); vec3 L=uSun.xyz;
 // kırılma
 float z0=textureLod(tLin,fc,0.).r; float th0=max(z0-zw,0.); vec2 ro=S*vec2(-1.,1.)*.0; vec3 vn=(uV*vec4(N.x,0.,N.z,0.)).xyz; ro=vn.xy*clamp(th0*.35,0.,1.)*.55/max(dist*.12,1.); vec2 ru=clamp(fc+ro*vec2(uRes.y/uRes.x,1.),vec2(.001),vec2(.999)); float zr=textureLod(tLin,ru,0.).r; if(zr<zw+.02){ ru=fc; zr=z0; } vec3 vr=vec3((ru*2.-1.)/vec2(uP[0][0],uP[1][1]),1.); float path=max(zr-zw,0.)*length(vr); path=min(path,400.);
 float cs=cloudShadow(vW); float shd=terrSh(vW+vec3(0,2,0))*cs; if(shd>.01) shd*=csm(vW+vec3(0,.25,0),vec3(0,1,0),1.,ign(gl_FragCoord.xy,uTime.z)); vec3 sun=uSunCol.rgb*shd; vec3 amb=ambient(vec3(0,1,0));
 vec3 K=vec3(.32,.062,.040); vec3 T=exp(-K*path); vec3 bed=textureLod(tLit,ru,0.).rgb; 
 float sl=max(L.y,0.); vec3 Ed=sun*sl*.96+amb*3.1*.9; vec3 vol=vec3(.0022,.0165,.0265)*Ed*(1.+1.4*exp(-max(dep,0.)*.07)*vec3(.35,1.05,.72)); vec3 body=bed*T+vol*(1.-exp(-(K+.018)*path*1.15));
 // dalga tepesinden süzülen ışık
 float hh=max(vS.x+vS.y*1.6+.12,0.); float bk=pow(sat(dot(V,-normalize(vec3(L.x,-.12,L.z)))),3.); body+=vec3(.010,.115,.085)*uSunCol.rgb*shd*(bk*hh*.75+.10*hh*hh)*sat(1.2-N.y*.35)*exp(-dist*.0007);
 // yansıma
 float jn=ign(gl_FragCoord.xy+17.3,uTime.z),jm=ign(gl_FragCoord.yx+71.9,uTime.z); vec2 jg=vec2(cos(jm*6.2832),sin(jm*6.2832))*sqrt(-log(1.-jn*.94))*a*.42*(1.-wl.y); vec3 R=reflect(-V,normalize(N+vec3(jg.x,0.,jg.y))); R.y=abs(R.y)*.985+.015; R=normalize(R); float lod=clamp(a*7.+fade*1.2,0.,5.); vec3 refl=envL(R,lod);
 if(uOq.x>.5&&dist<7000.){ vec3 Rv=normalize((uV*vec4(R,0.)).xyz),Pv=(uV*vec4(vW,1.)).xyz; float j=ign(gl_FragCoord.xy,uTime.z); float t=max(dist*.004,.25),pt=0.; vec4 hit=vec4(0); float gr=uOq.y; for(int i=0;i<40;i++){ if(float(i)>=uOq.z) break; float tt=t*(1.+(j-.5)*.35*(gr-1.)*2.); vec3 q=Pv+Rv*tt; if(q.z>-.5) break; vec2 uv=q.xy*vec2(uP[0][0],uP[1][1])/-q.z*.5+.5; if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))) break; float zs=textureLod(tLin,uv,0.).r; float df=-q.z-zs; if(df>0.){ if(df<(tt-pt)*1.5+2.+tt*.05&&zs<6.3e4){ float lo=pt,hi=tt; for(int k=0;k<5;k++){ float m=.5*(lo+hi); vec3 w=Pv+Rv*m; vec2 u2=w.xy*vec2(uP[0][0],uP[1][1])/-w.z*.5+.5; if(-w.z>textureLod(tLin,u2,0.).r){ hi=m; uv=u2; } else lo=m; } float zq=-(Pv.z+Rv.z*hi),zf=textureLod(tLin,uv,0.).r; if(abs(zq-zf)<.8+hi*.035&&zf<6.3e4) hit=vec4(uv,hi,1.); } if(hit.w>0.) break; } pt=tt; t*=gr; }
  if(hit.w>0.){ vec2 e=smoothstep(vec2(0.),vec2(.06),hit.xy)*smoothstep(vec2(0.),vec2(.06),1.-hit.xy); float w=e.x*e.y; float zz=textureLod(tLin,hit.xy,0.).r; vec3 hc=textureLod(tLit,hit.xy,0.).rgb; vec4 A=apAt(hit.xy,dist+hit.z),B=apAt(fc,dist); hc=hc*(A.a/max(B.a,.05))+max(A.rgb-B.rgb,0.)/max(B.a,.05); refl=mix(refl,hc,w); } }
 float F=.02+.98*pow(1.-nv,5.)/(1.+22.*pow(a,1.5)); F=mix(F,min(F,.55),fade*.35); float edge=smoothstep(0.,.30,path); 
 vec3 c=mix(body,refl,F*edge);
 // güneş yansıması
 vec3 H=normalize(L+V); float nl=max(dot(N,L),0.); if(L.y>0.){ float nh=sat(dot(N,H)); float ag=max(a*1.25,.028); c+=sun*dGGX(nh,ag)*vSm(max(nl,.02),nv,ag)*fS(vec3(.02),sat(dot(V,H))).r*max(nl,.03)*edge*(1.+.0*fade); }
 // köpük
 float fd=smoothstep(2600.,300.,dist); vec2 fu=vX*.16+S*.02; vec3 ft=texture(tFoam,fu).rgb,f2=texture(tFoam,vX*.043+.3).rgb; float fm=(s0.a*1.05*a0+s1.a*.62*a1)*uOA.x; float ff=smoothstep(.10,.9,fm)*mix(.42,smoothstep(1.02-fm*.95,1.12-fm*.35,ft.r*.62+f2.g*.62),fd);
 float ws=(1.-smoothstep(.05,.55,path))*smoothstep(.0,.07,path); float sw=smoothstep(8.,0.,sd+3.*(f2.g-.5)*2.); float fsz=max(sh.y*1.0,max(ws*.62,sw*.55*(.5+.5*sin(uTime.x*.85+vnoise(vX*.02)*9.)))); fsz*=smoothstep(3.5,.6,dep)*.35+.65*step(.001,sh.y)+smoothstep(.8,0.,dep)*.35; float fs=clamp(fsz,0.,1.)*smoothstep(.72-fsz*.62,1.02-fsz*.42,ft.r*.55+f2.r*.35+f2.g*.35);
 float rk=smoothstep(1.6,.0,dep)*smoothstep(26.,0.,sd)*smoothstep(-20.,0.,sd); float fw=clamp(wk,0.,1.); fw=fw*smoothstep(.95-fw*.85,1.12-fw*.5,ft.r*.6+f2.g*.6);
 float foam=clamp(max(max(ff,fs),fw),0.,1.); foam*=1.-smoothstep(4000.,9000.,dist)*.6; vec3 fc3=vec3(.80,.86,.88)*(sun*(nl*.75+.25*sl)+amb*3.1*.95)/PI*1.05; c=mix(c,fc3,foam*.92);
 o=vec4(min(c,vec3(6e4)),1); oV=vec4((vC.xy/vC.w-vPv.xy/vPv.w)*.5,0,0); }`;
O.init = async q => {
  const gl = G.gl; N = O.N = q.fft || 256; O.q = q; O.spectrum(7.2, Math.atan2(.6, .8)); const f = G.ext.cbf ? 'rgba32f' : 'rgba16f', mk = () => { const a = G.tex({ w: N * 3, h: N, fmt: f, filter: 'nearest' }), b = G.tex({ w: N * 3, h: N, fmt: f, filter: 'nearest' }); return { a, b, f: G.fbo([a, b]) }; }; O.pp = [mk(), mk()];
  const arr = () => G.tex({ w: N, h: N, layers: 3, fmt: 'rgba16f', filter: 'mip', wrap: 'repeat', aniso: q.aniso || 8 }); O.D = [arr(), arr()]; O.S = [arr(), arr()]; O.fb = [0, 1].map(i => [0, 1, 2].map(l => G.fbo([{ tex: O.D[i], layer: l }, { tex: O.S[i], layer: l }]))); O.cur = 0;
  O.P = { spec: G.prog('ocSpec', null, FS_SPEC), fft: G.prog('ocFFT', null, FS_FFT), asm: G.prog('ocAsm', null, FS_ASM), wake: G.prog('ocWake', null, FS_WAKE), foam: G.prog('ocFoam', null, FS_FOAM), draw: G.prog('ocean', VS_OC, FS_OC) };
  O.foam = G.tex({ w: 512, h: 512, fmt: 'rgba8', filter: 'mip', wrap: 'repeat', aniso: 8 }); { const b = G.fbo([O.foam]); G.state(); G.pass(b, O.P.foam); b.free(); O.foam.mips(); }
  O.wake = [G.target(512, 512, 'r16f'), G.target(512, 512, 'r16f')]; O.wi = 0; O.wc = [0, 0]; O.splats = [];
  const n = 32, v = [], ix = []; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push(x, y); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1; if ((x ^ y) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
  O.vao = gl.createVertexArray(); gl.bindVertexArray(O.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); O.nIdx = ix.length;
  O.inst = new Float32Array(1024 * 8); O.ibuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, O.ibuf); gl.bufferData(gl.ARRAY_BUFFER, O.inst.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(4 + i, 1); } gl.bindVertexArray(null);
};
O.sim = (t, dt = G.dt) => {
  const P = O.P; G.state(); let i = 0; O.pp[0].f.bind(); P.spec.use({ tH0: O.tH0, uP: [N, t, O.amp, 0], uL: O.L }); G.quad(); P.fft.use(); for (let ax = 0; ax < 2; ax++) for (let s = 2; s <= N; s *= 2) { O.pp[1 - i].f.bind(); P.fft.set({ tA: O.pp[i].a, tB: O.pp[i].b, uP: [N, s, ax, 0] }); G.quad(); i = 1 - i; }
  const c = 1 - O.cur, src = O.pp[i], dc = [.55, 1.1, 2.5], bi = [.50, .52, .3], gn = [1.7, 1.5, 0]; for (let l = 0; l < 3; l++) { O.fb[c][l].bind(); P.asm.use({ tA: src.a, tB: src.b, tF: O.S[O.cur], uP: [N, l, O.chop, 0], uQ: [Math.exp(-dt * dc[l]), bi[l] + (O.foamB || 0), gn[l], 0] }); G.quad(); } O.D[c].mips(); O.S[c].mips(); O.cur = c;
  // dümen suyu
  const cam = G.cam.focus || G.cam.p, tx = WK / 512, nc = [Math.round(cam[0] / tx) * tx, Math.round(cam[2] / tx) * tx], a = new Float32Array(96), sp = O.splats; sp.slice(0, 24).forEach((s, k) => a.set(s, k * 4)); G.pass(O.wake[1 - O.wi], P.wake, { tP: O.wake[O.wi], uO: [...nc, ...O.wc], uS: a, uN: Math.min(sp.length, 24), uD: [Math.exp(-dt * .16), 0] }); O.wi = 1 - O.wi; O.wc = nc; O.splats = [];
};
O.select = (cam, fr) => {
  const I = O.inst, n0 = 32, leaf = Math.max(O.q.ocLeaf || .5, Math.min(cam[1], 2500) * .0042), lv = 13, s0 = n0 * Math.pow(2, Math.ceil(Math.log2(leaf / .25)) - 2), K = O.q.ocK || 2.3; let n = 0; const top = Math.min(lv, Math.ceil(Math.log2(180000 / s0))), S = s0 * (1 << top), cx = Math.floor(cam[0] / S), cz = Math.floor(cam[2] / S), T = G.terrain;
  const land = (x0, z0, s) => { if (s > 1600 || s < 90) return false; const l = Math.max(0, Math.round(Math.log2(s / (32 * W.dx)))), c = (W.N / 32) >> l, sz = 32 * W.dx * (1 << l); const a = Math.floor((x0 + W.H) / sz), b = Math.floor((z0 + W.H) / sz), a1 = Math.floor((x0 + s + W.H - .1) / sz), b1 = Math.floor((z0 + s + W.H - .1) / sz); for (let y = b; y <= b1; y++) for (let x = a; x <= a1; x++) { if (x < 0 || y < 0 || x >= c || y >= c) return false; if (T.mm[l][(y * c + x) * 2] + 6 < 2.2) return false; } return true; };
  const rec = (l, x, z) => { const s = s0 * (1 << l), x0 = x * s, z0 = z * s; if (!G.boxVis(fr, x0 - 3, -4, z0 - 3, x0 + s + 3, 4, z0 + s + 3)) return; if (land(x0, z0, s)) return; const dx = Math.max(x0 - cam[0], 0, cam[0] - x0 - s), dz = Math.max(z0 - cam[2], 0, cam[2] - z0 - s), d = Math.hypot(dx, cam[1], dz); if (l > 0 && d < s * .5 * K) { for (let k = 0; k < 4; k++) rec(l - 1, x * 2 + (k & 1), z * 2 + (k >> 1)); return; } if (n > 1022) return; const i = n++ * 8, e = s * K, b = e / 2; I[i] = x0; I[i + 1] = z0; I[i + 2] = s / n0; I[i + 3] = l; I[i + 4] = b + (e - b) * .6; I[i + 5] = e * .98; };
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) rec(top, cx + i, cz + j); O.count = n; const gl = G.gl; gl.bindBuffer(gl.ARRAY_BUFFER, O.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I.subarray(0, n * 8));
};
O.draw = (lit, lin, u) => { const gl = G.gl, q = O.q; O.select(G.cam.p, G.cam.fr); if (!O.count) return; O.P.draw.use({ ...u, tDisp: O.D[O.cur], tSlope: O.S[O.cur], tHt: G.terrain.h16, tSd: G.terrain.sd, tFoam: O.foam, tWake: O.wake[O.wi], uOL: [...O.L, N], uOA: [O.foamA == null ? 1 : O.foamA, 0, 0, 0], uWk: [...O.wc, 0, 0], tLit: lit, tLin: lin, tAP: G.atmo.T.ap, uOq: [q.ssr ? 1 : 0, q.ssr > 1 ? 1.22 : 1.42, q.ssr > 1 ? 40 : 20, 0] }); gl.bindVertexArray(O.vao); gl.drawElementsInstanced(gl.TRIANGLES, O.nIdx, gl.UNSIGNED_SHORT, 0, O.count); };
})();
