/* Gökada — hacimsel bulutlar: 3B gürültü, ışık hacmi, yarı çözünürlükte ışın yürütme + zamansal birikim, yansıma haritası */
'use strict';
(() => {
const C = G.clouds = {}; const LV = 128, LVH = 24, LVS = 26000;
G.chunks.noise3 = `
vec3 h3p(vec3 p,float P){ p=mod(p,P); p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float wor(vec3 u,float f){ vec3 p=u*f,i=floor(p),q=fract(p); float m=9.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 o=vec3(x,y,z),d=o+h3p(i+o,f)-q; m=min(m,dot(d,d)); } return 1.-min(sqrt(m),1.); }
float per(vec3 u,float f){ vec3 p=u*f,i=floor(p),q=fract(p),w=q*q*q*(q*(q*6.-15.)+10.); float r[8]; for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,k>>2); r[k]=dot(normalize(h3p(i+o,f)-.5+1e-4),q-o); } return mix(mix(mix(r[0],r[1],w.x),mix(r[2],r[3],w.x),w.y),mix(mix(r[4],r[5],w.x),mix(r[6],r[7],w.x),w.y),w.z)*1.3; }
float rm(float v,float a,float b,float c,float d){ return c+(v-a)/(b-a)*(d-c); }
`;
const FS_N3 = `#include noise3
in vec2 vUv; out vec4 o; uniform float uZ; uniform int uM; void main(){ vec3 p=vec3(vUv,uZ); if(uM==0){ float f=0.,a=1.,n=0.; float fr=4.; for(int i=0;i<5;i++){ f+=a*per(p,fr); n+=a; a*=.52; fr*=2.; } f=abs(f/n*1.25)*2.-1.; f=clamp(f*.5+.5,0.,1.); f=1.-f*.9; float w1=wor(p,4.)*.625+wor(p,8.)*.25+wor(p,16.)*.125; float w2=wor(p,8.)*.625+wor(p,16.)*.25+wor(p,32.)*.125; float w3=wor(p,16.)*.75+wor(p,32.)*.25; float pw=clamp(rm(f,0.,1.,w1,1.),0.,1.); float fb=w1*.625+w2*.25+w3*.125; float v=clamp(rm(pw,fb-1.,1.,0.,1.),0.,1.); o=vec4(clamp((v-.45)/.55,0.,1.)); } else { float v=wor(p,3.)*.625+wor(p,6.)*.25+wor(p,12.)*.125; o=vec4(v); } }`;
const FS_WEA = `#include tile
in vec2 vUv; out vec4 o; void main(){ vec2 u=vUv; vec2 w=u+.02*vec2(pf(u,6.,3,3.),pf(u,6.,3,4.)); float a=pf(w,5.,4,1.)*.5+.5; vec3 c=pw(w,13.,2.); float b=1.-c.x; float cov=clamp(a*.60+b*.55-.10+.18*pf(u,26.,3,9.),0.,1.); float ty=clamp(pf(u,4.,3,6.)*.9+.5,0.,1.); float big=clamp(pf(u,2.,3,7.)*.9+.5,0.,1.); vec2 q=vec2(u.x*1.,u.y)+.05*vec2(pf(u,3.,4,11.),pf(u,3.,4,12.)); float ci=pf(vec2(q.x,q.y),4.,3,13.)*.5+.5; float st=pf(vec2(q.x*1.,q.y*4.)+.1*pf(u,4.,3,15.),6.,6,14.)*.5+.5; o=vec4(cov,ty,big,clamp(smoothstep(.45,.85,ci)*smoothstep(.35,.8,st)*1.2,0.,1.)); }`;
G.chunks.cdens = `
uniform sampler3D tN3,tN3d; uniform sampler2D tWea;
float cH(vec3 p){ return (p.y-uCloud2.x)/uCloud2.y; }
float covAt(vec2 xz,out float ty){ vec4 w=textureLod(tWea,(xz+uCloud.xy)/27000.,0.); float c=uCloud.z; float v=w.r*.75+w.b*.35*(1.-c*.4); ty=clamp(w.g*.8+c*.35+uCloud2.z,0.,1.); return smoothstep(.98-c*.98,1.30-c*.86,v+.12); }
float cBase(vec3 p,float h,float cv,float ty){ float top=mix(.30,1.,ty*mix(.55,1.,cv)); vec3 q=p+vec3(uCloud.x,0.,uCloud.y)+vec3(420.,0.,260.)*h; float b=textureLod(tN3,q/vec3(5200.,4300.,5200.),0.).r; float bz=smoothstep(.55,.88,uCloud.z)*.34*(1.-min(b*1.6,1.)); float hg=smoothstep(bz,bz+.09,h)*smoothstep(top,top*.28,h); float d=b*hg; float lo=1.-cv; return clamp((d-lo*.86)/(1.-lo*.86),0.,1.)*cv; }
float gE=0.; float cDet(vec3 p,float h,float d,float lod){ vec3 q=p+vec3(uCloud.x,-uTime.x*2.2,uCloud.y)*1.06; float e=textureLod(tN3d,q/1050.,lod).r*.52+textureLod(tN3d,q/330.+.37,lod*1.6).r*.32+textureLod(tN3d,q/104.+.71,lod*2.2).r*.16; e=mix(e,1.-e,clamp(h*7.,0.,1.)); e=smoothstep(.22,.78,e); gE=e; return clamp(d-e*mix(.22,.50,h)*(1.-smoothstep(.40,1.,d)),0.,1.); }
float cShape(float d,float h){ return min(d*4.6,1.)*mix(.60,1.25,smoothstep(0.,.35,h))*uCloud.w; }
float cLow(float d,float h){ return min(max(d-.10,0.)*4.2,1.)*mix(.60,1.25,smoothstep(0.,.35,h))*uCloud.w; }
`;
const FS_LV = `#include frame
#include cdens
in vec2 vUv; out vec4 o; uniform vec4 uC; uniform float uH; uniform vec3 uCD; void main(){ vec3 p=vec3(uC.x+(vUv.x-.5)*${LVS}.,uCloud2.x+uH*uCloud2.y,uC.y+(vUv.y-.5)*${LVS}.); float Ly=max(uCD.y,.10); vec3 L=normalize(vec3(uCD.x,Ly,uCD.z)); float mt=min((uCloud2.x+uCloud2.y-p.y)/L.y,5200.); float od=0.; const int N=9; float pt=0.; for(int i=0;i<N;i++){ float u=(float(i)+.6)/float(N); float t=mt*u*u; vec3 q=p+L*t; float h=cH(q),ty; float cv=covAt(q.xz,ty); if(cv>.01) od+=cLow(cBase(q,h,cv,ty),h)*mt*((float(i)+1.)*(float(i)+1.)-float(i)*float(i))/float(N*N); } o=vec4(od); }`;
G.chunks.cloudsh = `
uniform sampler3D tLV; uniform vec4 uLVc; uniform vec4 uCSh;
float cloudShadow(vec3 p){ if(uCSh.x<.5) return 1.; float Ly=max(uSun.y,.13); vec3 L=normalize(vec3(uSun.x,Ly,uSun.z)); float h=(p.y-uCloud2.x)/uCloud2.y; if(h>=1.) return 1.; vec3 q=p; if(h<0.) q+=L*(-h*uCloud2.y/L.y); vec3 u=vec3((q.xz-uLVc.xy)/${LVS}.+.5,max(h,0.)); vec2 e=abs(u.xy-.5)*2.; float ed=max(e.x,e.y); if(ed>1.) return uCSh.y; float od=textureLod(tLV,vec3(u.xy,u.z*${((LVH - 1) / LVH).toFixed(5)}+${(.5 / LVH).toFixed(5)}),0.).r; float s=exp(-od*.0105); s=mix(.10,1.,s); return mix(s,uCSh.y,smoothstep(.85,1.,ed)); }
`;
const MARCH = `
uniform sampler3D tLV; uniform vec4 uLVc; uniform sampler2D tAmb;
float hg1(float c,float g){ float k=1.+g*g-2.*g*c; return .0795775*(1.-g*g)/(k*sqrt(k)); }
float lvod(vec3 p,float h){ vec3 u=vec3((p.xz-uLVc.xy)/${LVS}.+.5,clamp(h,0.,1.)*${((LVH - 1) / LVH).toFixed(5)}+${(.5 / LVH).toFixed(5)}); float e=max(abs(u.x-.5),abs(u.y-.5))*2.; float od=textureLod(tLV,u,0.).r; return mix(od,(1.-h)*480.*uCloud.w*(.35+uCloud.z),smoothstep(.86,1.,e)); }
const float ER=1.3e6; float gFl=1.;
vec2 slab(float y0,float dy,float k,float H){ float c=y0-H,q=dy*dy-4.*k*c; if(q<0.) return vec2(-1.); q=sqrt(q); if(k<1e-12){ float t=-c/dy; return vec2(t); } float a=(-dy-q)/(2.*k),b=(-dy+q)/(2.*k); return vec2(a,b); }
// dönüş: rgb ışıma, a geçirgenlik; md: ortalama uzaklık
vec4 march(vec3 ro,vec3 rd,float zmax,float jit,int NS,float q,out float md){ float k=dot(rd.xz,rd.xz)/(2.*ER); float B=uCloud2.x,Tp=uCloud2.x+uCloud2.y; float y0=ro.y; float t0=0.,t1=zmax; md=30000.; 
 if(y0<B){ vec2 a=slab(y0,rd.y,k,B); float t=a.y; if(t<=0.) return vec4(0,0,0,1); t0=t; vec2 b=slab(y0,rd.y,k,Tp); t1=min(t1,b.y>0.?b.y:t1); } else if(y0>Tp){ vec2 b=slab(y0,rd.y,k,Tp); if(rd.y>=0.||b.x<0.) return vec4(0,0,0,1); t0=b.x; vec2 a=slab(y0,rd.y,k,B); t1=min(t1,a.x>0.?a.x:b.y); } else { vec2 a=slab(y0,rd.y,k,B),b=slab(y0,rd.y,k,Tp); if(rd.y<0.&&a.x>0.) t1=min(t1,a.x); else if(b.y>0.) t1=min(t1,b.y); }
 t1=min(t1,92000.); if(t0>=t1) return vec4(0,0,0,1);
 vec3 L=uSun.w>.5?uMoon.xyz:uSunTrue.xyz; vec3 sc=uSunColC.rgb; float c=dot(rd,L); float ph0=mix(hg1(c,.82),hg1(c,-.22),.42)+.22*hg1(c,.96)*.5,ph1=mix(hg1(c,.42),hg1(c,-.12),.45),ph2=.0795775; vec3 aT=texelFetch(tAmb,ivec2(2,0),0).rgb,aB=texelFetch(tAmb,ivec2(3,0),0).rgb,aS=.25*(texelFetch(tAmb,ivec2(0,0),0).rgb+texelFetch(tAmb,ivec2(1,0),0).rgb+texelFetch(tAmb,ivec2(4,0),0).rgb+texelFetch(tAmb,ivec2(5,0),0).rgb);
 float T=1.; vec3 I=vec3(0); float st=max((26.+t0*.013)*q,(t1-t0)/float(NS)*.42); float t=t0+st*jit; float wsum=0.,dsum=0.; int zero=6; bool fine=false; 
 for(int i=0;i<NS;i++){ if(t>=t1||T<.012) break; vec3 p=ro+rd*t; vec3 pc=vec3(p.x,p.y+k*t*t,p.z); float h=cH(pc),ty; float cv=covAt(pc.xz,ty); float d=0.; float sf=(26.+t*.0135)*q; if(cv>.005&&h>0.&&h<1.) d=cBase(pc,h,cv,ty);
  if(d>0.){ if(!fine){ fine=true; zero=0; t=max(t-sf*1.35,t0); continue; } zero=0; d=cDet(pc,h,d,t>9000.?1.5:0.); d=cShape(d,h); float cre=mix(1.2,.5,smoothstep(.2,.85,gE)); if(d>.001){ float dt=min(sf,t1-t); float sg=d*.052; float od=lvod(pc,h); 
    vec3 q1=pc+L*42.; float h1=cH(q1),l1=0.; if(h1<1.){ l1=cShape(cDet(q1,h1,cBase(q1,h1,cv,ty),0.),h1)*60.; } vec3 q2=pc+L*120.; float h2=cH(q2); if(h2<1.) l1+=cLow(cBase(q2,h2,cv,ty),h2)*70.; od=max(od*.86,l1)+l1*.25; od*=.052; 
    float e0=exp(-od),e1=exp(-od*.32)*.52,e2=exp(-od*.09)*.27; float pw=1.-exp(-sg*70.-od*.35); vec3 S=sc*(ph0*e0*mix(1.,pw,.35)+ph1*e1*cre+ph2*e2*cre)*2.6; float ah=pow(clamp(h*1.15,0.,1.),.7); if(uCloud.z>.5){ float mo=textureLod(tN3,(pc+vec3(uCloud.x,0.,uCloud.y))/vec3(3300.,2700.,3300.)+.2,0.).r; S+=sc*.17*smoothstep(.5,.82,uCloud.z)/(1.+.10*od)*mix(.42,2.,mo); } if(uCloud2.w>.004){ vec2 fq=pc.xz-vec2(uTime.w,uWind.w); S+=vec3(.66,.78,1.12)*uCloud2.w*gFl*(4.2*exp(-dot(fq,fq)/8.e5)+.32*exp(-dot(fq,fq)/1.2e7)); } S+=(mix(aB*.9+aS*.35,aT*1.05,ah)*.62+aS*.18)*(.55+.45*ah)*.36; 
    float tr=exp(-sg*dt); vec3 Si=S*(1.-tr); I+=T*Si; float w=T*(1.-tr); wsum+=w; dsum+=w*t; T*=tr; } t+=sf; }
  else { zero++; if(zero>4) fine=false; t+=fine?sf:sf*2.35; } }
 if(wsum>1e-4) md=dsum/wsum; T=(T-.012)/.988; return vec4(I,clamp(T,0.,1.)); }
vec4 cirrus(vec3 ro,vec3 rd){ if(rd.y<.02||uCSh2.x<.01) return vec4(0,0,0,1); float H=7600.-ro.y; float k=dot(rd.xz,rd.xz)/(2.*ER); float t=slab(ro.y,rd.y,k,7600.).y; if(t<=0.||t>90000.) return vec4(0,0,0,1); vec2 p=ro.xz+rd.xz*t; float a=textureLod(tWea,(p+uCloud.xy*2.2)/46000.,clamp(t/30000.,0.,3.)).a; float b=textureLod(tWea,(p.yx+uCloud.xy*2.6)/17000.+.3,clamp(t/16000.,0.,4.)).a; a=clamp(a*.8+b*.45*a,0.,1.)*uCSh2.x*smoothstep(90000.,30000.,t); vec3 L=uSun.w>.5?uMoon.xyz:uSunTrue.xyz; float c=dot(rd,L); vec3 s=uSunColC.rgb*(hg1(c,.75)*.9+hg1(c,.2)*.55+.03)*1.1+texelFetch(tAmb,ivec2(2,0),0).rgb*.22; return vec4(s*a*.62,1.-a*.55); }
`;
const FS_DS = `uniform sampler2D tL; uniform vec4 uS; in vec2 vUv; out vec4 o; void main(){ ivec2 q=ivec2(gl_FragCoord.xy),m=textureSize(tL,0)-1; ivec2 b=ivec2(vec2(q)*uS.xy); int n=int(uS.z); float mx=0.,mn=1e9; for(int y=0;y<n;y++)for(int x=0;x<n;x++){ float z=texelFetch(tL,min(b+ivec2(x,y),m),0).r; mx=max(mx,z); mn=min(mn,z); } o=vec4(((q.x+q.y)&1)==0?mx:mn); }`;
const FS_M = `#include frame
#include util
#include cdens
uniform vec4 uCSh2;
${MARCH}
uniform sampler2D tLq,tHist,tHD; uniform vec4 uMq; in vec2 vUv; layout(location=0) out vec4 o; layout(location=1) out vec4 oD;
void main(){ float z=texelFetch(tLq,ivec2(gl_FragCoord.xy),0).r; vec4 c=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(c.xyz/c.w-uCam.xyz); float vz=dot(rd,-vec3(uV[0][2],uV[1][2],uV[2][2])); bool sky=z>6.3e4; float zm=sky?1e6:z/vz; float md; float j=ign(gl_FragCoord.xy,uTime.z); vec4 r=march(uCam.xyz,rd,zm,j,int(uMq.x),uMq.y,md); if(sky&&r.a>.02){ vec4 ci=cirrus(uCam.xyz,rd); r.rgb+=ci.rgb*r.a; r.a*=ci.a; if(md>29000.) md=min(md,30000.); } 
 // zamansal birikim
 o=r; oD=vec4(md*.001,0,0,1); }`;
const FS_T = `#include frame
uniform sampler2D tC,tCD,tH,tLq; uniform vec4 uMq; in vec2 vUv; out vec4 o; void main(){ ivec2 q=ivec2(gl_FragCoord.xy),m=textureSize(tC,0)-1; vec4 c=texelFetch(tC,q,0); float zc=texelFetch(tLq,q,0).r; float md=texelFetch(tCD,q,0).r*1000.; vec4 w=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(w.xyz/w.w-uCam.xyz); vec3 p=uCam.xyz+rd*md; vec4 pc=uPVP*vec4(p,1.); vec2 hu=pc.xy/pc.w*.5+.5; vec4 mn=c,mx=c,av=c; float aw=1.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; ivec2 qq=clamp(q+ivec2(x,y),ivec2(0),m); float zz=texelFetch(tLq,qq,0).r; if(abs(zz-zc)>zc*.12+4.) continue; vec4 s=texelFetch(tC,qq,0); mn=min(mn,s); mx=max(mx,s); av+=s; aw+=1.; } av/=aw; vec4 h=textureLod(tH,hu,0.); vec4 e=(mx-mn)*.35+.004; h=clamp(h,mn-e,mx+e); float a=uMq.z; if(any(lessThan(hu,vec2(0)))||any(greaterThan(hu,vec2(1)))||pc.w<=0.) a=1.; o=mix(h,mix(c,av,a>.99?.5:.25),a); if(any(isnan(o))||any(isinf(o))) o=vec4(0,0,0,1); }`;
const FS_ENV = `#include frame
#include util
#include sky
#include cdens
uniform vec4 uCSh2;
${MARCH}
in vec2 vUv; out vec4 o; uniform float uCl; void main(){ gFl=0.; vec3 d=octD(vUv*2.-1.); vec3 c; float md; if(d.y>=-.01){ vec3 e=normalize(vec3(d.x,max(d.y,.003),d.z)); c=skyLut(e); if(uCl>.5){ vec4 ci=cirrus(vec3(uCam.x,60.,uCam.z),e); c=c*ci.a+ci.rgb; vec4 r=march(vec3(uCam.x,min(uCam.y,uCloud2.x-50.),uCam.z),e,1e6,.5,26,2.6,md); float f=exp(-md*.000045); r.rgb=mix(c*(1.-r.a),r.rgb,f); c=c*r.a+r.rgb; } float cs=dot(d,uSunTrue.xyz); c+=uSunCol.rgb*(uSun.w<.5?1.:0.)*smoothstep(.9975,.9995,cs)*40.*uCSh2.y; } else { vec3 r=vec3(d.x,-d.y*.6+.02,d.z); r=normalize(r); vec3 s=skyLut(r); float f=.03+.97*pow(1.+d.y,5.); vec3 hz=skyLut(normalize(vec3(d.x,.004,d.z))); vec3 sea=uSky.rgb*.55+s*f; c=mix(sea,hz,exp(d.y*14.)); } o=vec4(min(c,vec3(2e3)),1.); }`;
C.init = async q => {
  const gl = G.gl; C.q = q; const n = q.cloudN || 128; C.P = { n3: G.prog('noise3', null, FS_N3), wea: G.prog('weather', null, FS_WEA), lv: G.prog('lightVol', null, FS_LV), ds: G.prog('cloudDs', null, FS_DS), m: G.prog('cloudM', null, FS_M), t: G.prog('cloudT', null, FS_T), env: G.prog('envMap', null, FS_ENV) };
  const mk = (s, m) => { const t = G.tex({ w: s, h: s, d: s, fmt: 'r8', filter: 'mip', wrap: 'repeat' }), f = gl.createFramebuffer(); G.state(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, s, s); for (let z = 0; z < s; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.t, 0, z); C.P.n3.use({ uZ: (z + .5) / s, uM: m }); G.quad(); } gl.deleteFramebuffer(f); t.mips(); return t; };
  C.n3 = mk(n, 0); await G.tick(); C.n3d = mk(32, 1); await G.tick(); C.wea = G.tex({ w: 512, h: 512, fmt: 'rgba8', filter: 'mip', wrap: 'repeat' }); { const f = G.fbo([C.wea]); G.pass(f, C.P.wea); f.free(); C.wea.mips(); }
  C.lv = [0, 1].map(() => { const t = G.tex({ w: LV, h: LV, d: LVH, fmt: 'r16f' }); return { t, c: [0, 0, 0, 0], f: Array.from({ length: LVH }, (_, z) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.t, 0, z); return f; }) }; }); C.li = 0; C.job = 0;
  const es = q.envRes || 256; C.envT = [0, 1].map(() => { const t = G.tex({ w: es, h: es, fmt: 'rgba16f', filter: 'mip' }); return { t, f: G.fbo([t]) }; }); C.ei = 0; C.ej = 0; C.env = C.envT[0].t; C.off = [2900, 3800];
};
const frameC = () => { const e = G.env; G.setFrame({ uCloud: [C.off[0], C.off[1], e.cover, 1 + (e.rain || 0) * .5], uCloud2: [e.cloudBase || 1050, e.cloudThick || 1750, e.cloudType || 0, G.efx ? G.efx.fl[2] : 0] }); };
C.pre = dt => { const e = G.env; C.off[0] -= .8 * e.wind * 1.5 * dt; C.off[1] -= .6 * e.wind * 1.5 * dt; frameC(); };
C.base = () => ({ tN3: C.n3, tN3d: C.n3d, tWea: C.wea, tAmb: G.atmo.T.amb, tSkyV: G.atmo.T.sky, uCSh2: [G.env.cirrus == null ? .8 : G.env.cirrus, 1 - (G.env.over || 0), 0, 0] });
C.update = (dt, frame, cut) => {
  const gl = G.gl, P = C.P, cam = G.cam.p; G.state();
  if (C.q.clouds) { // ışık hacmi: karede birkaç katman
    const B = C.lv[1 - C.li]; if (cut) C.job = 0; if (C.job === 0) B.c = [Math.round(cam[0] / 400) * 400, Math.round(cam[2] / 400) * 400, 0, 0]; const per = cut ? LVH : 3; for (let k = 0; k < per && C.job < LVH; k++, C.job++) { gl.bindFramebuffer(gl.FRAMEBUFFER, B.f[C.job]); gl.viewport(0, 0, LV, LV); P.lv.use({ ...C.base(), uC: B.c, uH: C.job / (LVH - 1), uCD: G.atmo.cloudDir }); G.quad(); } if (C.job >= LVH) { C.li = 1 - C.li; C.job = 0; } }
  // yansıma haritası: 8 dilim
  const E = C.envT[1 - C.ei], S = 8, h = E.t.h; if (cut) C.ej = 0; gl.enable(gl.SCISSOR_TEST); for (let k = 0; k < (cut ? S : 1); k++) { E.f.bind(); gl.scissor(0, h / S * C.ej, h, h / S); P.env.use({ ...C.base(), tLV: C.lv[C.li].t, uLVc: C.lv[C.li].c, uCl: C.q.clouds ? 1 : 0 }); G.quad(); if (++C.ej >= S) { C.ej = 0; E.t.mips(); C.ei = 1 - C.ei; C.env = E.t; break; } } gl.disable(gl.SCISSOR_TEST);
};
C.uni = () => ({ tLV: C.lv[C.li].t, uLVc: C.lv[C.li].c, uCSh: [C.q.clouds ? 1 : 0, 1 - G.clamp(G.env.cover * 1.1 - .1, 0, .85), 0, 0] });
C.size = (w, h, q) => { const s = q.cloudScale || 2, cw = Math.ceil(w / s), ch = Math.ceil(h / s); C.free && C.free(); const T = C.T = { q: G.target(cw, ch, 'r32f', 'nearest'), c: G.tex({ w: cw, h: ch, fmt: 'rgba16f', filter: 'nearest' }), d: G.tex({ w: cw, h: ch, fmt: 'r16f' }), h: [G.target(cw, ch, 'rgba16f'), G.target(cw, ch, 'rgba16f')] }; T.f = G.fbo([T.c, T.d]); T.w = cw; T.hh = ch; T.s = s; C.hi = 0; C.rst = 2; C.free = () => { T.q.free(); T.c.free(); T.d.free(); T.f.free(); T.h.forEach(x => x.free()); }; };
C.march = (lin) => { const T = C.T, P = C.P, q = C.q; G.state(); T.q.bind(); P.ds.use({ tL: lin, uS: [lin.w / T.w, lin.h / T.hh, Math.max(2, Math.round(T.s)), 0] }); G.quad(); const cut = C.rst > 0 || C.cut; T.f.bind(); P.m.use({ ...C.base(), tLV: C.lv[C.li].t, uLVc: C.lv[C.li].c, tLq: T.q, uMq: [q.cloudSteps || 72, q.cloudStep || 1, 0, 0] }); G.quad(); const a = T.h[1 - C.hi], b = T.h[C.hi]; G.pass(a, P.t, { tC: T.c, tCD: T.d, tH: b, tLq: T.q, uMq: [0, 0, cut ? 1 : .12, 0] }); C.hi = 1 - C.hi; if (C.rst) C.rst--; C.cut = false; return { tCloud: a, tCloudD: T.d, tLq: T.q, uCR: [T.w, T.hh] }; };
})();
