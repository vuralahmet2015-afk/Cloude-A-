/* Gökada — atmosfer: fiziksel saçılma (Hillaire 2020), güneş/ay, yıldızlar, ortam ışığı, hava perspektifi */
'use strict';
(() => {
const RG = 6360, RT = 6440, AP_MAX = 34, APW = 40, APH = 24, APN = 32;
G.chunks.atmo = `
const float RG=${RG}.,RT=${RT}.; const vec3 BR=vec3(5.802,13.558,33.1)*1e-3, BO=vec3(.650,1.881,.085)*1e-3;
// uFog: x mie çarpanı, y alçak sis yoğunluğu, z sis ölçek yüksekliği (km), w yağmur
void atmoD(float h,out vec3 sR,out vec3 sM,out vec3 ext){ h=max(h,0.); float r=exp(-h/8.),m=exp(-h/1.2)*uFog.x+exp(-h/uFog.z)*uFog.y,o=max(0.,1.-abs(h-25.)/15.); sR=BR*r; sM=vec3(3.996e-3*m); ext=sR+vec3(4.44e-3*m)+BO*o; }
float phR(float c){ return .0596831*(1.+c*c); }
float phM(float c){ const float g=.78,g2=g*g; return .1193662*(1.-g2)/(2.+g2)*(1.+c*c)/pow(max(1.+g2-2.*g*c,1e-4),1.5); }
vec2 trUv(float r,float mu){ float H=sqrt(RT*RT-RG*RG),rho=sqrt(max(0.,r*r-RG*RG)); float d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.))); float a=RT-r,b=rho+H; return vec2((d-a)/(b-a),rho/H); }
float hitS(vec3 o,vec3 d,float R){ float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c; if(q<0.) return -1.; q=sqrt(q); float t=-b-q; return t>0.?t:-b+q; }
`;
G.chunks.sky = `
uniform sampler2D tSkyV;
vec2 skyUv(vec3 d){ float hd=acos(clamp(RGk/(RGk+max(uCam.y,1.)*.001),0.,1.)); float el=asin(clamp(d.y,-1.,1.))+hd; float v=.5+.5*sign(el)*sqrt(abs(el)/1.5707963); return vec2(atan(d.x,-d.z)*.15915494+.5,clamp(v,.002,.998)); }
vec3 skyLut(vec3 d){ vec3 c=textureLod(tSkyV,skyUv(d),0.).rgb; return mix(c,vec3(.93,1.,1.08)*dot(c,vec3(.25,.6,.15))*.8,uSky.w*.9); }
`.replace(/RGk/g, RG + '.');
G.chunks.ap = `
uniform sampler2D tAP;
vec4 apAt(vec2 uv,float dm){ float w=sqrt(clamp(dm*.001/${AP_MAX}.,0.,1.))*${APN}.; float a=clamp(floor(w-.5),0.,${APN - 1}.),b=min(a+1.,${APN - 1}.),f=clamp(w-.5-a,0.,1.); vec2 q=clamp(uv,vec2(.5/${APW}.,.5/${APH}.),1.-vec2(.5/${APW}.,.5/${APH}.)); vec4 A=textureLod(tAP,vec2((q.x+a)/${APN}.,q.y),0.),B=textureLod(tAP,vec2((q.x+b)/${APN}.,q.y),0.); vec4 r=mix(A,B,f); if(w<.5){ float k=w*2.; r.rgb*=k; r.a=mix(1.,r.a,k); } r.rgb=mix(r.rgb,vec3(.94,1.,1.07)*dot(r.rgb,vec3(.25,.6,.15))*.72,uSky.w*.9); return r; }
`;
const FS_TR = `#include frame
#include atmo
in vec2 vUv; out vec4 o;
void main(){ float H=sqrt(RT*RT-RG*RG),rho=H*vUv.y,r=sqrt(rho*rho+RG*RG),a=RT-r,b=rho+H,d=a+vUv.x*(b-a); float mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.); vec3 p=vec3(0,r,0),v=vec3(sqrt(max(0.,1.-mu*mu)),mu,0); float t=hitS(p,v,RT),dt=t/48.; vec3 od=vec3(0); for(int i=0;i<48;i++){ vec3 s=p+v*(float(i)+.5)*dt; vec3 sR,sM,e; atmoD(length(s)-RG,sR,sM,e); od+=e*dt; } o=vec4(exp(-od),1); }`;
const FS_MS = `#include frame
#include atmo
in vec2 vUv; out vec4 o; uniform sampler2D tTr;
void main(){ float mu=vUv.x*2.-1.; vec3 L=vec3(sqrt(max(0.,1.-mu*mu)),mu,0); float r=RG+.01+vUv.y*(RT-RG-.02); vec3 p=vec3(0,r,0),lum=vec3(0),fms=vec3(0);
 for(int i=0;i<64;i++){ float a=(float(i)+.5)/64.,ph=float(i)*2.39996323,ct=1.-2.*a,st=sqrt(1.-ct*ct); vec3 d=vec3(cos(ph)*st,ct,sin(ph)*st); float tg=hitS(p,d,RG),tt=hitS(p,d,RT); bool g=tg>0.; float t=g?tg:tt,dt=t/20.; vec3 T=vec3(1),l1=vec3(0),f=vec3(0);
  for(int k=0;k<20;k++){ vec3 s=p+d*(float(k)+.3)*dt; float R=length(s); vec3 sR,sM,e; atmoD(R-RG,sR,sM,e); vec3 st2=exp(-e*dt),sc=sR+sM; float m=dot(s,L)/R; vec3 Tl=textureLod(tTr,trUv(R,m),0.).rgb*step(hitS(s,L,RG),0.); vec3 I=(sc-sc*st2)/e; l1+=T*I*Tl*.0795775; f+=T*I; T*=st2; }
  if(g){ vec3 s=p+d*t; float m=dot(normalize(s),L); l1+=T*max(m,0.)*textureLod(tTr,trUv(RG,m),0.).rgb*.3*.3183; }
  lum+=l1/64.; fms+=f/64.; }
 o=vec4(lum/(1.-fms),1); }`;
const INTEG = `
uniform sampler2D tTr,tMs;
vec3 msL(float R,float mu){ return textureLod(tMs,vec2(mu*.5+.5,(R-RG)/(RT-RG)),0.).rgb; }
vec4 integ(vec3 p,vec3 d,float t,int n,float jit){ vec3 T=vec3(1),L=vec3(0); float cs=dot(d,uSunTrue.xyz),cm=dot(d,uMoon.xyz); float pR=phR(cs),pM=phM(cs),qR=phR(cm),qM=phM(cm); float t0=0.;
 for(int i=0;i<n;i++){ float t1=(float(i)+1.)/float(n); t1=t1*t1*t; float dt=t1-t0; vec3 s=p+d*(t0+dt*jit); t0=t1; float R=length(s); vec3 sR,sM,e; atmoD(R-RG,sR,sM,e); vec3 st=exp(-e*dt); vec3 up=s/R; float m=dot(up,uSunTrue.xyz),mm=dot(up,uMoon.xyz);
  vec3 Tl=textureLod(tTr,trUv(R,m),0.).rgb*smoothstep(-.012,.004,m+sqrt(max(0.,1.-RG*RG/(R*R)))); vec3 S=(sR*pR+sM*pM)*Tl+(sR+sM)*msL(R,m); S*=uSunTrue.w; vec3 Tm=textureLod(tTr,trUv(R,mm),0.).rgb*step(0.,mm); S+=((sR*qR+sM*qM)*Tm+(sR+sM)*msL(R,mm))*uMoon.w*vec3(.72,.86,1.18);
  L+=T*(S-S*st)/e; T*=st; } return vec4(L,dot(T,vec3(.3333))); }
`;
const FS_SKY = `#include frame
#include atmo
${INTEG}
in vec2 vUv; out vec4 o;
void main(){ float h=max(uCam.y,1.)*.001; float hd=acos(clamp(RG/(RG+h),0.,1.)); float v=vUv.y*2.-1.; float el=sign(v)*v*v*1.5707963-hd; float az=(vUv.x-.5)*6.2831853; vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); vec3 p=vec3(0,RG+h,0); float tg=v<0.?hitS(p,d,RG):-1.; float t=tg>0.?tg:hitS(p,d,RT); o=vec4(integ(p,d,t,32,.4).rgb,1); }`;
const FS_AP = `#include frame
#include atmo
${INTEG}
in vec2 vUv; out vec4 o;
void main(){ float x=vUv.x*${APN}.,k=floor(x); vec2 uv=vec2(x-k,vUv.y); vec4 a=uIVP*vec4(uv*2.-1.,1,1); vec3 d=normalize(a.xyz/a.w-uCam.xyz); float w=(k+1.)/${APN}.; float t=w*w*${AP_MAX}.; vec3 p=vec3(0,RG+max(uCam.y,1.)*.001,0); float tg=hitS(p,d,RG); if(tg>0.) t=min(t,tg*.999); vec4 r=integ(p,d,t,int(6.+k*.5),.5); o=r; }`;
// ortam küpü: 6 yön, gökyüzünden kosinüs ağırlıklı
const FS_AMB = `#include frame
#include util
#include sky
in vec2 vUv; out vec4 o;
void main(){ int f=int(gl_FragCoord.x); vec3 n=f==0?vec3(1,0,0):f==1?vec3(-1,0,0):f==2?vec3(0,1,0):f==3?vec3(0,-1,0):f==4?vec3(0,0,1):vec3(0,0,-1); vec3 t=abs(n.y)>.5?vec3(1,0,0):vec3(0,1,0),b=normalize(cross(n,t)); t=cross(b,n); vec3 s=vec3(0); vec3 gr=uSky.rgb;
 for(int i=0;i<96;i++){ float u=(float(i)+.5)/96.,a=float(i)*2.39996323,r=sqrt(u); vec3 d=t*cos(a)*r+b*sin(a)*r+n*sqrt(1.-u); vec3 c=d.y>0.?min(skyLut(d),vec3(30.)):gr; s+=c; } o=vec4(s/96.*(1.+.5*uSky.w)+uSunColC.rgb*max(uSun.y,.06)*uSky.w*(.012+.036*(n.y*.5+.5)),1); }`;
G.chunks.ambient = `uniform sampler2D tAmb; vec3 ambient(vec3 n){ vec3 q=n*n; return q.x*texelFetch(tAmb,ivec2(n.x>0.?0:1,0),0).rgb+q.y*texelFetch(tAmb,ivec2(n.y>0.?2:3,0),0).rgb+q.z*texelFetch(tAmb,ivec2(n.z>0.?4:5,0),0).rgb+vec3(.62,.75,1.08)*uCam.w*(.45+.55*n.y); }`;
// yıldızlar + samanyolu + ay + güneş diski
G.chunks.celestial = `
uniform mat4 uStarRot;
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb3(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.07+3.1; a*=.5; } return s; }
vec3 stars(vec3 dw,float px){ vec3 d=(uStarRot*vec4(dw,0)).xyz; vec3 c=vec3(0);
 for(int L=0;L<2;L++){ float S=L==0?46.:120.; vec3 a=abs(d); vec2 uv; float f; if(a.x>a.y&&a.x>a.z){ uv=d.yz/a.x; f=d.x>0.?0.:1.; } else if(a.y>a.z){ uv=d.xz/a.y; f=d.y>0.?2.:3.; } else { uv=d.xy/a.z; f=d.z>0.?4.:5.; }
  uv=(uv*.5+.5)*S; vec2 id=floor(uv); vec3 h=hash32(id+f*137.+float(L)*911.); vec2 q=fract(uv)-(.2+.6*h.xy); float mag=pow(h.z,L==0?14.:7.); float r=px*S*.42*(1.+mag*.8); float g=exp(-dot(q,q)/(r*r*.5)); float tw=.75+.25*sin(uTime.x*(3.+h.x*5.)+h.y*40.); vec3 col=mix(vec3(1.,.72,.5),vec3(.62,.78,1.3),h.x*h.x*1.1); c+=col*g*(mag*(L==0?2.6:.9)+(L==0?.03:.05)*h.z)*tw; }
 vec3 nrm=normalize(vec3(.35,.5,.79)); float b=dot(d,nrm); float band=exp(-b*b*14.); if(band>.01){ float n=fb3(d*5.+2.),m=fb3(d*13.+9.); float core=exp(-b*b*70.)*(.5+.8*pow(max(dot(d,normalize(vec3(-.8,.6,.02))),0.),2.)); float dust=smoothstep(.42,.72,m*.6+n*.5); c+=(band*vec3(.05,.065,.11)*n*1.5+core*vec3(.30,.22,.17)*n*1.2)*(1.-.82*dust*exp(-b*b*40.)); }
 return c; }
vec3 moonDisc(vec3 d){ vec3 m=uMoon.xyz; float c=dot(d,m); const float R=.0105; if(c<cos(R*1.3)) return vec3(0); vec3 x=normalize(cross(vec3(0,1,0),m)),y=cross(m,x); vec2 p=vec2(dot(d,x),dot(d,y))/R; float r2=dot(p,p); float edge=smoothstep(1.03,.97,sqrt(r2)); vec3 n=vec3(p,sqrt(max(0.,1.-r2))); float mar=fb3(n*2.3+4.)*.7+fb3(n*7.)*.3; float cr=fb3(n*19.); float alb=mix(.42,1.,smoothstep(.36,.60,mar))*(.86+.28*cr); return vec3(1.,.96,.88)*alb*edge*(.55+.45*n.z); }
vec3 skyFull(vec3 d,float px){ vec3 c=skyLut(d); float up=smoothstep(-.012,.004,d.y); float tr=exp(-.10/max(d.y+.02,.02)); float night=uMisc.z; if(night>.001&&up>0.) c+=stars(d,px)*night*up*tr*uMisc.w; c+=moonDisc(d)*up*tr*uMoon.w*(uSunTrue.y>-.1?2.2:7.); 
 float cs=dot(d,uSunTrue.xyz); const float SR=.0068; if(cs>cos(SR*1.6)){ float a=acos(min(cs,1.))/SR; float e=smoothstep(1.06,.94,a); float ld=pow(max(1.-min(a*a,1.),0.),.25)*.65+.35; c+=uSunColC.rgb*e*ld*up*uSunColC.w; } return c; }
`;
const FS_SKYPASS = `#include frame
#include util
#include sky
#include celestial
in vec2 vUv; out vec4 o; void main(){ vec4 a=uIVP*vec4(vUv*2.-1.,1,1); vec3 d=normalize(a.xyz/a.w-uCam.xyz); o=vec4(min(skyFull(d,uRes.w*uP[1][1]*0.+2.*uRes.w/uP[1][1]),vec3(6e4)),1); }`;
const VS_FAR = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;

// ── CPU tarafı: güneş rengi (aynı yoğunluk modeli) ──
const BR = [5.802e-3, 13.558e-3, 33.1e-3], BO = [.65e-3, 1.881e-3, .085e-3];
const trans = (hkm, mu, fog) => { const r = RG + hkm, b = r * mu, c = r * r - RT * RT, t = -b + Math.sqrt(Math.max(b * b - c, 0)); const dg = r * r * (mu * mu - 1) + RG * RG; if (mu < 0 && dg > 0 && -b - Math.sqrt(dg) > 0) { /* ufkun altı: yumuşat */ const ho = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2)); if (mu < ho - .02) return [0, 0, 0]; } const od = [0, 0, 0], N = 40, dt = t / N; for (let i = 0; i < N; i++) { const s = (i + .5) * dt, R = Math.sqrt(r * r + s * s + 2 * r * mu * s), h = Math.max(R - RG, 0), ra = Math.exp(-h / 8), m = Math.exp(-h / 1.2) * fog[0] + Math.exp(-h / fog[2]) * fog[1], o = Math.max(0, 1 - Math.abs(h - 25) / 15); for (let k = 0; k < 3; k++) od[k] += (BR[k] * ra + 4.44e-3 * m + BO[k] * o) * dt; } return od.map(v => Math.exp(-v)); };
const A = G.atmo = { trans };
A.sunDir = (h, lat = 38, dec = 14) => { const H = (h - 12) * 15 * Math.PI / 180, p = lat * Math.PI / 180, d = dec * Math.PI / 180; const y = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H), e = -Math.cos(d) * Math.sin(H), n = Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(H); return V.norm([e, y, -n]); };
const V = G.V;
const EXP = [[-90, 1], [-12, 1], [-9, 60], [-6, 42], [-4, 21], [-2, 9.5], [0, 4.6], [2, 2.9], [5, 1.95], [10, 1.42], [20, 1.12], [35, 1], [90, .95]];
A.baseExp = el => { for (let i = 1; i < EXP.length; i++) if (el <= EXP[i][0]) { const a = EXP[i - 1], b = EXP[i], t = (el - a[0]) / (b[0] - a[0]); return Math.exp(G.mix(Math.log(a[1]), Math.log(b[1]), t)); } return .95; };
A.init = () => {
  const T = A.T = {};
  T.tr = G.target(256, 64, 'rgba16f'); T.ms = G.target(32, 32, 'rgba16f'); T.sky = G.target(288, 160, 'rgba16f'); T.ap = G.target(APW * APN, APH, 'rgba16f'); T.amb = G.target(6, 1, 'rgba16f', 'nearest');
  G.gl.bindTexture(G.gl.TEXTURE_2D, T.sky.t.t); G.gl.texParameteri(G.gl.TEXTURE_2D, G.gl.TEXTURE_WRAP_S, G.gl.REPEAT);
  A.P = { tr: G.prog('atmoTr', null, FS_TR), ms: G.prog('atmoMs', null, FS_MS), sky: G.prog('atmoSky', null, FS_SKY), ap: G.prog('atmoAp', null, FS_AP), amb: G.prog('atmoAmb', null, FS_AMB), pass: G.prog('skyPass', VS_FAR, FS_SKYPASS) };
  A.key = '';
};
// zaman ve havaya göre ışıklar; env: {hour, mie, fog, fogH, cover, rain}
A.update = env => {
  const fog = [env.mie, env.fog, env.fogH], s = A.sunDir(env.hour), el = Math.asin(s[1]) * 57.2958, m = A.sunDir(env.hour + 11.7, 38, -4), mel = Math.asin(m[1]) * 57.2958;
  const nightK = G.smooth(-5.5, -10.5, el), ex = G.mix(A.baseExp(el), 1, G.smooth(-9, -12, el)); const E0 = 9.2;
  const Es = E0 * ex * (el < -13 ? 0 : 1), Em = .95 * G.mix(1, .55, G.smooth(12, 44, mel)) * G.smooth(-3, -9, el) * G.smooth(-2, 8, mel) + .0;
  const mu = Math.max(s[1], -.07), Tg = trans(Math.max(env.camY || 0, 0) * .001 * 0 + .05, mu, fog), Tc = trans(1.6, Math.max(s[1], -.09), fog), Tm = trans(.05, Math.max(m[1], .02), fog); const hz = G.smooth(-1.1, .5, el), hzc = G.smooth(-3.2, -1.2, el), dim = 1 - .82 * (env.over || 0);
  const sunC = Tg.map(v => v * Es * hz), sunCl = Tc.map(v => v * Es * hzc), mc = [.72, .86, 1.18].map((v, i) => v * Em * Tm[i] * 1.6);
  const useMoon = sunC[0] + sunC[1] < mc[0] + mc[1]; A.main = useMoon ? m : s; A.mainCol = (useMoon ? mc : sunC).map(v => v * dim); A.cloudCol = (sunCl[0] + sunCl[1] < mc[0] + mc[1] ? mc : sunCl); A.cloudDir = sunCl[0] + sunCl[1] < mc[0] + mc[1] ? m : s; A.sun = s; A.moon = m; A.el = el; A.night = nightK; A.useMoon = useMoon; A.dim = dim;
  // zemin yansıması: deniz+kara ortalaması
  const mainY = Math.max(A.main[1], 0); const gb = [.055, .075, .085].map((a, i) => a * (A.mainCol[i] * mainY + .22 * ex * G.smooth(-10, 8, el) + .02)); A.ground = gb;
  G.setFrame({ uSunTrue: [s[0], s[1], s[2], Es], uMoon: [m[0], m[1], m[2], Em], uSun: [...A.main, useMoon ? 1 : 0], uSunCol: [...A.mainCol, 1], uSunColC: [...A.cloudCol, useMoon ? 0 : 420 / Math.max(1, ex * .5)], uSky: [...gb, env.over || 0], uFog: [env.mie, env.fog, env.fogH, env.rain || 0] });
  A.nightStars = G.smooth(-5, -11, el); A.fogKey = fog.join() + (env.over || 0).toFixed(2);
};
const starRot = h => { const a = (h - 12) * 15 * Math.PI / 180, p = 38 * Math.PI / 180, ax = V.norm([0, Math.sin(p), -Math.cos(p)]); return G.M4.trs([0, 0, 0], G.Q.axis(ax, a)); };
A.luts = hour => {
  const T = A.T, P = A.P; G.state();
  if (A.key !== A.fogKey) { A.key = A.fogKey; G.pass(T.tr, P.tr); G.pass(T.ms, P.ms, { tTr: T.tr }); }
  G.pass(T.sky, P.sky, { tTr: T.tr, tMs: T.ms }); G.pass(T.ap, P.ap, { tTr: T.tr, tMs: T.ms }); G.pass(T.amb, P.amb, { tSkyV: T.sky }); A.starM = starRot(hour);
};
A.drawSky = () => { G.state({ depth: true, write: false, func: G.gl.LEQUAL }); A.P.pass.use({ tSkyV: A.T.sky, uStarRot: A.starM }); G.quad(); };
})();
