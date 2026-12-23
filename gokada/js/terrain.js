/* Gökada — arazi: malzeme dokuları (yordamsal), CDLOD, güneş gölge haritası */
'use strict';
(() => {
const T = G.terrain = {}, W = G.world;
// ───────── döşenebilir gürültü ─────────
G.chunks.tile = `
vec2 h2p(vec2 p,float P,float s){ p=mod(p,P)+s*17.3; vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float pn(vec2 p,float P,float s){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); 
 #define GG(o) dot(normalize(h2p(i+o,P,s)-.5+1e-4),f-o)
 return mix(mix(GG(vec2(0,0)),GG(vec2(1,0)),u.x),mix(GG(vec2(0,1)),GG(vec2(1,1)),u.x),u.y)*1.41; }
float pf(vec2 u,float f,int o,float s){ float a=.5,r=0.,n=0.; for(int i=0;i<o;i++){ r+=a*pn(u*f,f,s+float(i)); n+=a; a*=.5; f*=2.; } return r/n; }
float pr(vec2 u,float f,int o,float s){ float a=.5,r=0.,n=0.; for(int i=0;i<o;i++){ r+=a*(1.-abs(pn(u*f,f,s+float(i)))*1.6); n+=a; a*=.5; f*=2.; } return r/n; }
vec3 pw(vec2 u,float f,float s){ vec2 p=u*f,i=floor(p),q=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),h=h2p(i+o,f,s),d=o+h-q; float r=dot(d,d); if(r<a){ b=a; a=r; id=h.x+h.y*7.; } else if(r<b) b=r; } return vec3(sqrt(a),sqrt(b),fract(id*5.13)); }
`;
const FS_MAT = `#include util
#include tile
in vec2 vUv; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; uniform int uL; uniform float uTx;
vec3 C(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
// yükseklik (0..1) + malzeme parametreleri
float H(vec2 u,out vec4 m){ m=vec4(0); 
 if(uL==0){ // kuru çayır
   float a=pf(u,6.,5,1.),t=0.; vec2 w=u+.012*vec2(pf(u,16.,3,4.),pf(u,16.,3,9.)); vec3 c=pw(w,34.,2.),c2=pw(w+.37,57.,3.); float bl=pr(w*vec2(1,1),48.,2,5.); t=max(1.-c.x*1.5,(1.-c2.x*1.5)*.8); m=vec4(a,c.z,c2.z,t); return .35+.18*a+.42*t*(.6+.4*bl); }
 if(uL==1){ // maki örtüsü / yapraklı zemin
   float a=pf(u,5.,4,11.); vec3 c=pw(u+.01*pf(u,20.,2,3.),16.,12.),c2=pw(u,38.,13.); float t=max((1.-c.x*c.x*1.6),0.),t2=1.-c2.x*1.3; m=vec4(a,c.z,t,t2); return .15+.5*t+.3*t2*(.5+.5*t); }
 if(uL==2){ // toprak
   float a=pf(u,4.,6,21.),b=pr(u,9.,4,22.); vec3 c=pw(u,40.,23.); float p=smoothstep(.34,.12,c.x)*step(.62,c.z); m=vec4(a,b,p,c.z); return .4+.3*a+.12*b+.25*p; }
 if(uL==3){ // kireçtaşı
   vec2 w=u+.05*vec2(pf(u,4.,4,31.),pf(u,4.,4,32.)); vec3 c=pw(w,5.,33.),d=pw(w,13.,34.); float cm=smoothstep(-.12,.4,pf(u,3.,3,37.)); float cr=mix(1.,smoothstep(.0,.06,c.y-c.x),cm),cr2=mix(1.,smoothstep(.0,.09,d.y-d.x),.35+.65*cm); float a=pf(u,5.,6,35.),b=pr(w,7.,5,36.); m=vec4(a,cr,cr2,c.z); return (.35+.35*b+.22*a+.12*(c.z-.5))*mix(.62,1.,cr)*mix(.86,1.,cr2); }
 if(uL==4){ // falez: katmanlı kaya (v yukarı)
   float wv=.035*pf(u,3.,4,41.)+.012*pf(u,11.,3,42.); float y=u.y+wv; float s=y*11.; float id=floor(s),f=fract(s); float hh=h2p(vec2(id,3.),11.,43.).x,hs=mix(hh,h2p(vec2(id+1.,3.),11.,43.).x,smoothstep(.86,1.,f)); float sm=.35+.65*smoothstep(-.3,.4,pf(u+.3,3.,3,50.)); float st=mix(1.,smoothstep(0.,.13,f)*smoothstep(1.,.84,f),sm*(.4+.6*hs)); vec2 q=vec2(u.x*1.,y); vec3 j=pw(vec2(u.x+.02*pf(u,8.,3,48.),y*1.),9.,44.); float cm=smoothstep(-.10,.45,pf(u,4.,3,49.)); float jr=mix(1.,smoothstep(.0,.055,j.y-j.x),cm); float a=pf(u,6.,6,45.),b=pr(u,10.,5,46.); m=vec4(a,hs,st*jr,b); return (.28+.26*hs+.28*b+.2*a)*mix(.6,1.,st)*mix(.72,1.,jr); }
 if(uL==5){ // kum
   vec2 w=u+.02*vec2(pf(u,3.,3,51.),pf(u,3.,3,52.)); float r=sin((w.y*22.+1.6*pf(u,3.,3,53.)+w.x*3.*0.)*6.2831853)*.5+.5; float a=pf(u,5.,5,54.),g=hash12(floor(u*uTx)); m=vec4(a,r,g,0); return .45+.18*a+.2*r*(.6+.4*a)+.05*g; }
 if(uL==6){ // bazalt / cüruf
   vec2 w=u+.03*vec2(pf(u,6.,4,61.),pf(u,6.,4,62.)); float b=pr(w,6.,6,63.),a=pf(u,5.,6,64.); vec3 c=pw(w,22.,65.); float v=smoothstep(.30,.08,c.x); m=vec4(a,b,v,c.z); return .3+.5*b+.2*a-.22*v; }
 if(uL==7){ // tüf: yumuşak, akıntı izli (v yukarı)
   float a=pf(u,4.,5,71.); float s=pf(vec2(u.x*1.,u.y*.25)+.02*a,8.,5,72.),s2=pr(vec2(u.x,floor(u.y*4.)*0.+u.y*.25),24.,3,73.); float bd=pf(vec2(u.y*1.,u.y*0.)+.03*a,8.,3,74.); vec3 c=pw(u,18.,75.); float pt=smoothstep(.16,.05,c.x)*step(.75,c.z); m=vec4(a,s,bd,pt); return .5+.2*s+.12*s2+.15*a-.2*pt; }
 // çakıl
 vec3 c=pw(u+.01*pf(u,12.,2,81.),26.,82.),d=pw(u,61.,83.); float e=sqrt(max(0.,1.-c.x*c.x*2.1)),e2=sqrt(max(0.,1.-d.x*d.x*2.1))*.55; m=vec4(e,c.z,d.z,step(e2,e)); return .1+.8*max(e*step(.2,c.z),e2); }
void main(){ vec4 m,k; float e=1./uTx; float h=H(vUv,m),hx=H(vUv+vec2(e,0),k),hy=H(vUv+vec2(0,e),k); float s=uL==0?9.:uL==1?14.:uL==2?10.:uL==3?20.:uL==4?24.:uL==5?6.:uL==6?22.:uL==7?14.:18.; s*=uTx/1024.; vec2 n=(vec2(h-hx,h-hy))*s*2.2; n/=sqrt(1.+dot(n,n)); vec3 a; float r=.9,ao=1.; float g=hash12(vUv*uTx+3.);
 if(uL==0){ a=mix(C(120.,112.,62.),C(176.,158.,98.),sat(m.y*.7+.5*m.x+.3)); a=mix(a,C(96.,108.,50.),sat(.5+1.6*m.x)*.65); a*=.45+.75*m.w; ao=.45+.55*m.w; r=.92; }
 else if(uL==1){ a=mix(C(52.,68.,30.),C(98.,110.,54.),sat(m.y*.8+.3*m.w)); a=mix(a,C(118.,100.,58.),step(.86,m.y)*.7); a*=.32+.9*m.z*(.55+.45*m.w); ao=.35+.65*sat(m.z); r=.86; }
 else if(uL==2){ a=mix(C(126.,84.,56.),C(172.,128.,90.),sat(.5+m.x+.2*(m.y-.5))); a=mix(a,C(176.,166.,150.)*(.7+.5*m.w),m.z); a*=.86+.2*g; r=.95; }
 else if(uL==3){ a=mix(C(168.,160.,146.),C(214.,207.,194.),sat(h*1.25)); a=mix(a,C(186.,158.,122.),smoothstep(.05,.5,m.x)*.45); a*=mix(.55,1.,m.y)*mix(.8,1.,m.z); a=mix(a,C(110.,112.,92.),smoothstep(.25,-.35,m.x)*.32); ao=mix(.5,1.,m.y)*mix(.75,1.,m.z); r=.82+.1*g; }
 else if(uL==4){ a=mix(C(176.,156.,128.),C(218.,206.,184.),sat(m.y*.8+.35*m.x+.2)); a=mix(a,C(188.,132.,92.),smoothstep(.55,.95,h2p(vec2(floor(m.y*97.),1.),97.,4.).x)*.5); a=mix(a,C(128.,118.,104.),smoothstep(.0,-.5,m.x)*.4); a*=mix(.60,1.,m.z)*(.85+.25*m.w); ao=mix(.55,1.,m.z); r=.86; }
 else if(uL==5){ a=mix(C(206.,182.,140.),C(236.,218.,180.),sat(.5+.6*m.x+.25*(m.y-.5))); a*=.90+.16*m.z; a=mix(a,C(120.,96.,72.),step(.992,m.z)*.5); r=.88; }
 else if(uL==6){ a=mix(C(44.,40.,42.),C(92.,84.,82.),sat(h*1.2-.1)); a=mix(a,C(122.,62.,46.),smoothstep(.1,.5,m.x)*.55); a*=1.-.5*m.z; ao=1.-.55*m.z; r=.8; }
 else if(uL==7){ a=mix(C(206.,176.,146.),C(238.,220.,194.),sat(.5+.8*m.y+.3*m.x)); a=mix(a,C(222.,168.,142.),smoothstep(.05,.45,m.z)*.55); a*=1.-.45*m.w; a*=.92+.1*g; r=.93; }
 else { a=mix(C(128.,122.,114.),C(206.,198.,184.),m.w>.5?m.y:m.z); a=mix(a,C(158.,118.,92.),step(.8,m.w>.5?m.y:m.z)*.5); a*=.35+.75*h; ao=.3+.7*h; r=.72; }
 oA=vec4(a,h); oN=vec4(n*.5+.5,r,ao); }`;
// normal + oyuk haritası
const FS_NRM = `in vec2 vUv; out vec4 o; uniform sampler2D tH; uniform float uDx;
float h(ivec2 p){ ivec2 s=textureSize(tH,0); return texelFetch(tH,clamp(p,ivec2(0),s-1),0).r; }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float l=h(p+ivec2(-1,0)),r=h(p+ivec2(1,0)),u=h(p+ivec2(0,-1)),d=h(p+ivec2(0,1)),c=h(p); vec3 n=normalize(vec3(l-r,2.*uDx,u-d)); float w=(h(p+ivec2(-3,0))+h(p+ivec2(3,0))+h(p+ivec2(0,-3))+h(p+ivec2(0,3))+h(p+ivec2(2,2))+h(p+ivec2(-2,2))+h(p+ivec2(2,-2))+h(p+ivec2(-2,-2)))/8.; float cv=(w-c)/(3.*uDx); float m=((l+r+u+d)*.25-c)/uDx; o=vec4(n.xz*.5+.5,clamp(.5-cv*1.4,0.,1.),clamp(.5-m*1.6,0.,1.)); }`;
// geniş ölçekli gökyüzü görünürlüğü
const FS_AO = `in vec2 vUv; out vec4 o; uniform sampler2D tH; 
void main(){ float c=textureLod(tH,vUv,0.).r; float s=0.; for(int a=0;a<12;a++){ float t=(float(a)+.5)*.5235988; vec2 d=vec2(cos(t),sin(t)); float m=0.; for(int k=1;k<=11;k++){ float r=14.*pow(1.42,float(k)); float hh=textureLod(tH,vUv+d*r/${W.S}.,log2(max(r*.12/6.,1.))).r; m=max(m,(hh-c)/r); } s+=1.-m/sqrt(1.+m*m); } o=vec4(pow(s/12.,1.25)); }`;
// güneş gölge yüksekliği: R= gölge üst sınırı, G= engel uzaklığı
const FS_SUNH = `in vec2 vUv; out vec4 o; uniform sampler2D tH; uniform vec3 uL; uniform float uMax;
void main(){ vec2 d=normalize(uL.xz+1e-5); float tn=max(uL.y/length(uL.xz),.026); float c=textureLod(tH,vUv,0.).r; float best=c-3.,bd=0.; float lim=min((uMax-max(c,0.))/tn,7600.); float t=16.; for(int i=0;i<72;i++){ if(t>lim) break; vec2 u=vUv+d*t/${W.S}.; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float hh=textureLod(tH,u,clamp(log2(t/260.),0.,2.5)).r-t*tn; if(hh>best){ best=hh; bd=t; } t=t*1.055+8.; } o=vec4(best,bd,0,1); }`;
const VS_TER = `#include frame
layout(location=0) in vec2 aP; layout(location=4) in vec4 aI; layout(location=5) in vec4 aM;
uniform sampler2D tH32; uniform vec2 uTer; out vec3 vW; out vec4 vC,vPv; invariant gl_Position;
float hh(vec2 g){ vec2 f=fract(g); ivec2 i=ivec2(floor(g)),s=textureSize(tH32,0)-1; float a=texelFetch(tH32,clamp(i,ivec2(0),s),0).r; if(f.x+f.y<1e-4) return a; float b=texelFetch(tH32,clamp(i+ivec2(1,0),ivec2(0),s),0).r,c=texelFetch(tH32,clamp(i+ivec2(0,1),ivec2(0),s),0).r,d=texelFetch(tH32,clamp(i+ivec2(1,1),ivec2(0),s),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
// köşe, uzaklığının gerektirdiği kadar üst düzeye peş peşe oturur: komşu yama kaç düzey kaba olursa olsun sınırda aynı noktaya düşer, delik kalmaz
void main(){ vec2 g=aI.xy+aP*aI.z,ix=aP,w; float st=aI.z,a=aM.x,b=aM.y,y=0.; for(int m=0;m<4;m++){ w=(g+.5)*uTer.x-${W.H}.; y=hh(g); float k=clamp((distance(vec3(w.x,y,w.y),uCam.xyz)-a)/(b-a),0.,1.); if(k<=0.) break; vec2 od=fract(ix*.5)*2.; g-=od*st*k; if(k<1.) break; ix=(ix-od)*.5; st*=2.; a*=2.; b*=2.; } w=(g+.5)*uTer.x-${W.H}.; y=hh(g); vec3 p=vec3(w.x,y,w.y); vW=p; gl_Position=uVP*vec4(p,1); vC=uVPn*vec4(p,1); vPv=uPVP*vec4(p,1); }`;
G.chunks.terrainMat = `
uniform sampler2D tNrm,tMask,tBio,tAO; uniform sampler2DArray tAlb,tMN; uniform float uBias,uLodT; vec3 gX,gY; float gF=1.,gS=-1.; // gF: normal ayrıntısı payı (uzakta 0), gS: ≥0 ise üç düzlemden biri rastgele seçilir
const vec4 MN0=vec4(.5,.5,.88,.84);
// düşük/orta kalite: tek ayrıntı düzeyiyle hızlı okuma; yüksek: türevli, yönbağımlı süzme
vec4 smp(sampler2DArray t,vec3 u,vec2 X,vec2 Y){ if(uLodT>.5){ float a=dot(X,X),b=dot(Y,Y); return textureLod(t,u,.5*log2(max(mix(max(a,b),sqrt(a*b),.6),1e-14)*uLodT*uLodT)); } return textureGrad(t,u,X,Y); }
vec4 mnS(vec3 u,vec2 X,vec2 Y){ return gF<.004?MN0:mix(MN0,smp(tMN,u,X,Y),gF); }
void grad(vec3 p){ float k=exp2(uBias); gX=dFdx(p)*k; gY=dFdy(p)*k; } // türevler dalların dışında alınır
struct Mat { vec3 a; vec3 n; float h; float r; float ao; };
Mat flat_(vec2 p,float L,float sc){ vec2 u=p/sc,X=gX.xz/sc,Y=gY.xz/sc; vec4 A=smp(tAlb,vec3(u,L),X,Y),B=mnS(vec3(u,L),X,Y); Mat m; m.a=A.rgb; m.h=A.a; m.n=vec3(B.x*2.-1.,0.,B.y*2.-1.); m.r=B.z; m.ao=B.w; return m; }
Mat wall(vec3 p,vec3 N,float L,float sc){ vec3 w=abs(N); w=pow(w,vec3(5.)); w.y*=.7; w/=w.x+w.y+w.z; if(gS>=0.) w=gS<w.x?vec3(1,0,0):gS<w.x+w.y?vec3(0,1,0):vec3(0,0,1); Mat m; m.a=vec3(0); m.n=vec3(0); m.h=0.; m.r=0.; m.ao=0.; vec3 q=p/sc,X=gX/sc,Y=gY/sc;
 if(w.x>.04){ vec4 A=smp(tAlb,vec3(q.zy,L),X.zy,Y.zy),B=mnS(vec3(q.zy,L),X.zy,Y.zy); m.a+=A.rgb*w.x; m.h+=A.a*w.x; m.n+=vec3(0,B.y*2.-1.,B.x*2.-1.)*w.x; m.r+=B.z*w.x; m.ao+=B.w*w.x; }
 if(w.z>.04){ vec4 A=smp(tAlb,vec3(q.xy,L),X.xy,Y.xy),B=mnS(vec3(q.xy,L),X.xy,Y.xy); m.a+=A.rgb*w.z; m.h+=A.a*w.z; m.n+=vec3(B.x*2.-1.,B.y*2.-1.,0)*w.z; m.r+=B.z*w.z; m.ao+=B.w*w.z; }
 if(w.y>.04){ vec4 A=smp(tAlb,vec3(q.xz,L),X.xz,Y.xz),B=mnS(vec3(q.xz,L),X.xz,Y.xz); m.a+=A.rgb*w.y; m.h+=A.a*w.y; m.n+=vec3(B.x*2.-1.,0,B.y*2.-1.)*w.y; m.r+=B.z*w.y; m.ao+=B.w*w.y; } float s=1./max(m.ao>0.?(step(.04,w.x)*w.x+step(.04,w.y)*w.y+step(.04,w.z)*w.z):1.,.01); m.a*=s; m.h*=s; m.r*=s; m.ao*=s; return m; }
Mat over(Mat a,Mat b,float w){ if(w<=.002) return a; float k=clamp((w*1.9-1.+(b.h-a.h)*.55+.08)/.32*.5+.5*w,0.,1.); k=w>.995?1.:k; Mat m; m.a=mix(a.a,b.a,k); m.n=mix(a.n,b.n,k); m.h=mix(a.h,b.h,k); m.r=mix(a.r,b.r,k); m.ao=mix(a.ao,b.ao,k); return m; }
`;
const FS_TER = `#include frame
#include util
#include gbuf
#include terrainMat
in vec3 vW; in vec4 vC,vPv; uniform vec4 uTq; uniform sampler2D tNz; float gL;
float N4(vec2 p,float s){ return textureLod(tNz,p*.015625,max(gL+log2(s),0.)).r; } float N1(vec2 p,float s){ return textureLod(tNz,p*.015625,max(gL+log2(s),0.)).g; } // hazır gürültü dokusu, piksel ayak izine göre süzülür
vec3 rill(vec2 p,vec2 dir){ vec2 ip=floor(p),fp=fract(p); vec3 va=vec3(0); float wt=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j); vec2 h=hash22(ip+o)*.7+.15; vec2 q=fp-o-h; float w=exp(-dot(q,q)*3.2); float m=dot(q,dir)*6.2832; va+=vec3(cos(m),-sin(m)*dir)*w; wt+=w; } return va/wt; }
void main(){ grad(vW); gL=.25*log2(max(dot(gX,gX)*dot(gY,gY),1e-16))+4.; vec2 uv=(vW.xz+${W.H}.)/${W.S}.; vec4 nt=texture(tNrm,uv,uBias*.5); vec3 N=vec3(nt.x*2.-1.,0,nt.y*2.-1.); N.y=sqrt(max(1.-dot(N.xz,N.xz),.01)); vec4 mk=texture(tMask,uv),bi=texture(tBio,uv); float mao=texture(tAO,uv).r; float d=distance(vW,uCam.xyz); float h=vW.y;
 float n1=N4(vW.xz*.021,.021),n2=N4(vW.xz*.0047+31.,.0047),n3=N1(vW.xz*.19,.19); float cav=nt.z; float tf=bi.r,vo=bi.g; float forest=mk.a;
 vec3 P=vW; float sl=N.y+(n1-.5)*.16+(cav-.5)*.12;
 float wR=smoothstep(.835,.735,sl); wR=max(wR,smoothstep(.30,.62,mk.b)*smoothstep(.90,.80,sl)); wR=max(wR,vo*smoothstep(.96,.84,sl+.10*n2)); float wS=max(smoothstep(.12,.55,mk.g+(n1-.5)*.3)*smoothstep(7.5,3.,h),smoothstep(2.1+1.5*n1,.9+n1,h)*(1.-smoothstep(.5,.85,mk.b))); 
 Mat m; vec3 mac=vec3(1);
 gF=1.-smoothstep(uTq.z*.55,uTq.z,d); if(uTq.w>.5) gS=ign(gl_FragCoord.xy+41.,uTime.z+13.); float dz=ign(gl_FragCoord.xy+17.,uTime.z),sc=smoothstep(170.,520.,d)>dz?3.2:1.,sw=smoothstep(260.,900.,d)>dz?2.3:1.; // iki ölçek arası titreşimli geçiş (TAA yumuşatır)
 if(wR<.985){ float gr=clamp(forest*1.35+.55*smoothstep(.25,.62,mk.r)+(n1-.5)*.9+(n2-.5)*.5,0.,1.); if(gr<.99) m=flat_(P.xz,0.,9.*sc); if(gr>.01){ Mat g=flat_(P.xz,1.,11.*sc); if(gr<.99) m=over(m,g,gr); else m=g; }
  float ws=clamp(smoothstep(.55,.80,n2*.6+n1*.55+.35*(1.-cav)-.20*forest)*.9+vo*.75*(1.-forest)+tf*.80*(1.-forest*.9),0.,1.); if(ws>.01){ Mat s=flat_(P.xz,tf>.5?7.:2.,13.*sc); if(vo>.3) s.a=mix(s.a,s.a*vec3(.36,.30,.31),vo); m=over(m,s,ws); }
  if(bi.b>.02){ Mat s=flat_(P.xz,2.,5.*sc); s.a=mix(s.a,vec3(.44,.37,.28)*(.75+.5*n3),.6); m=over(m,s,clamp(bi.b*1.25+(n1-.5)*.6,0.,1.)); }
  if(tf>.02){ float by=vW.y*.085+n1*.9+n2*1.2; float b1=N1(vec2(by,3.),.085),b2=N1(vec2(by*2.7+5.,9.),.23); vec3 tb=mix(vec3(1.10,.80,.64),vec3(1.04,1.00,.93),smoothstep(.30,.62,b1)); tb=mix(tb,vec3(.98,.88,.60),smoothstep(.62,.80,b2)*.6); m.a*=mix(vec3(1),tb*.98,tf*(1.-forest*.7)*smoothstep(3.,9.,h)); }
  mac=mix(vec3(.80,.86,.74),vec3(1.22,1.12,.94),n2); mac*=.86+.3*N4(vW.xz*.0017+9.,.0017); 
  if(wS>.01){ Mat s=flat_(P.xz,5.,7.*sc); s.a*=mix(vec3(1),vec3(.42,.38,.38),vo); if(h<-.6){ float pg=smoothstep(.50,.66,N4(vW.xz*.013+4.,.013)+.10*n3)*smoothstep(-1.4,-3.4,h)*smoothstep(-30.,-14.,h); s.a=mix(s.a,vec3(.018,.034,.022),pg*.9); } m=over(m,s,wS); mac=mix(mac,vec3(1),wS); }
 } else { m.a=vec3(.5); m.n=vec3(0); m.h=0.; m.r=.9; m.ao=1.; }
 if(wR>.01){ float L=tf>.5?7.:vo>.5?6.:(N.y<.62?4.:3.); Mat r=wall(P,N,L,(L==4.?26.:17.)*sw); 
  if(uTq.x>.5&&d<1600.){ Mat r2=wall(P+30.4,N,L,(L==4.?26.:17.)/.23); r.a*=mix(vec3(1),r2.a/max(lum(r2.a),.05)*(.55+.75*r2.h),.5); r.n=r.n*.75+r2.n*.75; r.ao*=mix(1.,r2.ao,.7); }
  if(L==4.){ vec3 av=textureLod(tAlb,vec3(.5,.5,L),12.).rgb; float bv=smoothstep(.36,.66,N4(vec2((vW.x-vW.z)*.0042,vW.y*.011)+7.,.011)); r.a=mix(mix(av,vec3(.44,.41,.37),.45),r.a,.22+.50*bv); } // katman şeritleri yer yer silinsin
  if(vo<.5&&tf<.5){ float st=N4(vec2(vW.x*.03+vW.z*.03,vW.y*.004)+3.,.03); r.a=mix(r.a,r.a*vec3(1.12,.86,.66),smoothstep(.45,.75,st)*.55); r.a=mix(r.a,r.a*vec3(.62,.62,.60),smoothstep(.62,.80,N4(vec2((vW.x-vW.z)*.055,vW.y*.006),.055))*.55); }
  if(tf>.5){ float by=vW.y*.085+n1*.9+n2*1.2; float b1=N1(vec2(by,3.),.085); r.a*=mix(vec3(1.10,.80,.64),vec3(1.05,1.02,.97),smoothstep(.30,.62,b1)); }
  vec3 mr=mix(vec3(.88,.86,.84),vec3(1.1,1.08,1.04),n2); mac=mix(mac,mr,wR); m=over(m,r,wR); }
 if(tf>.05&&d<2600.&&h>1.5){ vec2 sd=vec2(N.z,-N.x); float sm=length(N.xz); vec2 dr=sd/max(sm,.02)*smoothstep(.04,.40,sm); vec3 r1=rill(P.xz*.105,dr*1.15),r2=rill(P.xz*.27+9.,normalize(dr+vec2(1e-4))*1.1*smoothstep(.04,.4,sm)+r1.yz*.22); vec3 rr=r1+r2*vec3(.5,.45,.45); float k=tf*smoothstep(.06,.30,sm)*(1.-smoothstep(1400.,2600.,d))*(1.-wS); vec2 g=rr.yz*k; m.n=m.n*mix(1.,.8,k)-vec3(g.x,0.,g.y)*-.52; float hv=rr.x*.33+.5; m.a*=mix(1.,mix(.60,1.16,smoothstep(.05,.75,hv)),k); m.ao*=mix(1.,mix(.55,1.,smoothstep(.0,.6,hv)),k); }
 // ıslaklık: kıyı çizgisi ve su altı
 float wet=smoothstep(1.15,.25,h+.5*(n3-.5))*(1.-smoothstep(-6.,-14.,h)*0.); 
 vec3 alb=m.a*mac; alb*=mix(.72,1.14,cav); alb*=mix(1.,.44,wet*.85); if(h<-.3) alb*=mix(vec3(1),vec3(.80,.95,.92),smoothstep(-.3,-6.,h));
 float ff=smoothstep(.10,.60,forest)*(1.-wR)*smoothstep(uTq.y*.62,uTq.y,d); if(ff>.004){ float cn=N4(vW.xz*.085,.085),c2=N1(vW.xz*.021+5.,.021); vec3 cc=mix(vec3(.040,.058,.019),vec3(.082,.098,.034),cn*.7+c2*.3); alb=mix(alb,cc,ff*.92); m.n=mix(m.n,vec3(cn-.5,0.,c2-.5)*1.6,ff); m.r=mix(m.r,.9,ff); }
 float det=1.-smoothstep(500.,2600.,d)*.55; vec3 n=normalize(N+m.n*det*(wR>.5?1.15:.85));
 float ao=m.ao*mix(.55,1.,smoothstep(.1,.62,cav))*mao; ao*=mix(1.,.55,forest*.7); float ro=mix(m.r,.32,wet*step(-.2,h)*.9); ro=mix(ro,.55,uFog.w*.6);
 writeG(alb,ao,n,ro,4.,wet); writeVel(vC,vPv); }`;
const FS_NZ = `#include util
in vec2 vUv; out vec4 o; float vn(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(mod(i,P)),hash12(mod(i+vec2(1,0),P)),f.x),mix(hash12(mod(i+vec2(0,1),P)),hash12(mod(i+vec2(1,1),P)),f.x),f.y); }
void main(){ vec2 p=vUv*64.; float a=.5,s=0.,P=64.; vec2 q=p; for(int k=0;k<4;k++){ s+=a*vn(q+17.*float(k),P); q*=2.; P*=2.; a*=.5; } o=vec4(s/.9375,vn(p+31.,64.),0.,1.); }`;
const PN = 32;
T.init = async (q, prog) => {
  const gl = G.gl, N = W.N, F = G.F; T.q = q; const ts = q.matRes || 1024;
  // malzemeler
  const pm = G.prog('matGen', null, FS_MAT).finish(); T.alb = G.tex({ w: ts, h: ts, layers: 9, fmt: 'srgba8', filter: 'mip', wrap: 'repeat', aniso: q.aniso || 8 }); T.mn = G.tex({ w: ts, h: ts, layers: 9, fmt: 'rgba8', filter: 'mip', wrap: 'repeat', aniso: Math.min(q.aniso || 8, 8) });
  G.state(); for (let l = 0; l < 9; l++) { const f = G.fbo([{ tex: T.alb, layer: l }, { tex: T.mn, layer: l }]); f.bind(); pm.use({ uL: l, uTx: ts }); G.quad(); f.free(); prog && prog(l / 14); await G.tick(); } T.alb.mips(); T.mn.mips();
  // yükseklik dokuları
  T.h32 = G.tex({ w: N, h: N, fmt: 'r32f', filter: 'nearest', veri: 1 }); const rows = 512; for (let y = 0; y < N; y += rows) { T.h32.sub(W.h.subarray(y * N, (y + rows) * N), 0, y, N, rows); if (y % 1024 === 0) { prog && prog(.62 + .2 * y / N); await G.tick(); } }
  const n2 = Math.min(2048, N), hs = new Float32Array(n2 * n2), k = N / n2; for (let y = 0, j = 0; y < n2; y++) for (let x = 0; x < n2; x++, j++) { if (k === 1) hs[j] = W.h[j]; else { const o = y * 2 * N + x * 2; hs[j] = (W.h[o] + W.h[o + 1] + W.h[o + N] + W.h[o + N + 1]) * .25; } }
  T.h16 = G.tex({ w: n2, h: n2, fmt: 'r16f', filter: 'mip' }); gl.bindTexture(gl.TEXTURE_2D, T.h16.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n2, n2, gl.RED, gl.FLOAT, hs); T.h16.mips(); await G.tick();
  T.nrm = G.tex({ w: N, h: N, fmt: 'rgba8', filter: 'mip', aniso: 4 }); { const f = G.fbo([T.nrm]), p = G.prog('terNrm', null, FS_NRM); G.pass(f, p, { tH: T.h32, uDx: W.dx }); f.free(); T.nrm.mips(); }
  T.ao = G.target(1024, 1024, 'r8'); G.pass(T.ao, G.prog('terAO', null, FS_AO), { tH: T.h16 }); prog && prog(.9); await G.tick();
  T.maskUpdate(); const m = W.m; T.sd = G.tex({ w: m, h: m, fmt: 'r16f' }); gl.bindTexture(gl.TEXTURE_2D, T.sd.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, m, m, gl.RED, gl.FLOAT, W.sd);
  // güneş gölgesi
  const sr = q.sunRes || 1024; T.sun = [G.target(sr, sr, 'rg16f'), G.target(sr, sr, 'rg16f')]; T.sunCur = 0; T.pSun = G.prog('sunH', null, FS_SUNH); T.sunJob = null; let mx = 0; for (let i = 0; i < W.h.length; i += 7) mx = Math.max(mx, W.h[i]); T.maxH = mx + 5;
  T.p = G.prog('terrain', VS_TER, FS_TER); T.pz = G.prog('terrainZ', VS_TER, 'void main(){}');
  // 4 oktav + tek oktav döşenebilir gürültü (64 birimde bir yinelenir)
  T.nz = G.tex({ w: 1024, h: 1024, fmt: 'rg16f', filter: 'mip', wrap: 'repeat' }); { const f = G.fbo([T.nz]); G.pass(f, G.prog('noiseGen', null, FS_NZ)); f.free(); T.nz.mips(); }
  // yama ızgarası
  const v = [], ix = [], n = PN; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push(x, y); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1; if ((x ^ y) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
  T.vao = gl.createVertexArray(); gl.bindVertexArray(T.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); T.nIdx = ix.length;
  T.inst = new Float32Array(2048 * 8); T.ibuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, T.ibuf); gl.bufferData(gl.ARRAY_BUFFER, T.inst.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(4 + i, 1); } gl.bindVertexArray(null);
  // en küçük/en büyük piramidi
  T.L = Math.round(Math.log2(N / PN)); T.mm = []; { const c = N / PN, a = new Float32Array(c * c * 2); for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { let mn = 1e9, mx = -1e9; for (let j = 0; j <= PN; j++) for (let i = 0; i <= PN; i++) { const h = W.h[Math.min(y * PN + j, N - 1) * N + Math.min(x * PN + i, N - 1)]; if (h < mn) mn = h; if (h > mx) mx = h; } a[(y * c + x) * 2] = mn - 6; a[(y * c + x) * 2 + 1] = mx + 6; } T.mm.push(a); for (let l = 1; l <= T.L; l++) { const p = T.mm[l - 1], s = c >> (l - 1), t = c >> l, b = new Float32Array(t * t * 2); for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) { let mn = 1e9, mx = -1e9; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const o = ((y * 2 + j) * s + x * 2 + i) * 2; mn = Math.min(mn, p[o]); mx = Math.max(mx, p[o + 1]); } b[(y * t + x) * 2] = mn; b[(y * t + x) * 2 + 1] = mx; } T.mm.push(b); } }
  prog && prog(1);
};
T.maskUpdate = () => { const m = W.m, a = new Uint8Array(m * m * 4), b = new Uint8Array(m * m * 4); for (let i = 0; i < m * m; i++) { a[i * 4] = W.flow[i]; a[i * 4 + 1] = W.sed[i]; a[i * 4 + 2] = W.clf[i]; a[i * 4 + 3] = W.forest[i] * 255; b[i * 4] = W.tuff[i] * 255; b[i * 4 + 1] = W.volc[i] * 255; b[i * 4 + 2] = W.town ? W.town[i] * 255 : 0; b[i * 4 + 3] = 255; } if (T.mask) { T.mask.sub(a); T.mask.mips(); T.bio.sub(b); } else { T.mask = G.tex({ w: m, h: m, fmt: 'rgba8', filter: 'mip', data: a }); T.bio = G.tex({ w: m, h: m, fmt: 'rgba8', data: b }); } };
// düğüm seçimi; yamalar önden arkaya sıralanır ki arkada kalan pikseller boşuna boyanmasın
T.select = (cam, fr, K) => { const N = W.N, rng = []; for (let l = 0; l <= T.L; l++) rng.push(PN * W.dx * (1 << l) * K); let n = 0; const ord = []; const I = T.inst, dx = W.dx, H = W.H;
  const rec = (l, x, y) => { const c = (N / PN) >> l, o = (y * c + x) * 2, mn = T.mm[l][o], mx = T.mm[l][o + 1]; if (mx < -26) return; const s = PN * dx * (1 << l), x0 = x * s - H, z0 = y * s - H, x1 = x0 + s, z1 = z0 + s; if (!G.boxVis(fr, x0, mn, z0, x1, mx, z1)) return; if (l > 0) { const ddx = Math.max(x0 - cam[0], 0, cam[0] - x1), ddy = Math.max(mn - cam[1], 0, cam[1] - mx), ddz = Math.max(z0 - cam[2], 0, cam[2] - z1); if (ddx * ddx + ddy * ddy + ddz * ddz < rng[l - 1] * rng[l - 1]) { for (let k = 0; k < 4; k++) rec(l - 1, x * 2 + (k & 1), y * 2 + (k >> 1)); return; } } if (n >= 2047) return; const i = n++ * 8, st = 1 << l; I[i] = x * PN * st; I[i + 1] = y * PN * st; I[i + 2] = st; I[i + 3] = l; const e = rng[l], b = e / 2; I[i + 4] = b + (e - b) * .62; I[i + 5] = e * .985; const mx2 = Math.max(x0 - cam[0], 0, cam[0] - x1), mz2 = Math.max(z0 - cam[2], 0, cam[2] - z1); ord[n - 1] = [mx2 * mx2 + mz2 * mz2 + ((x0 + x1) / 2 - cam[0]) ** 2 * .01 + ((z0 + z1) / 2 - cam[2]) ** 2 * .01, i]; };
  rec(T.L, 0, 0); T.count = n; ord.length = n; ord.sort((a, b) => a[0] - b[0]); const J = T.inst2 || (T.inst2 = new Float32Array(I.length)); for (let k = 0; k < n; k++) { const o = ord[k][1]; for (let j = 0; j < 6; j++) J[k * 8 + j] = I[o + j]; } const gl = G.gl; gl.bindBuffer(gl.ARRAY_BUFFER, T.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, J.subarray(0, n * 8)); };
T.lodT = () => T.q.rich ? 0 : T.alb.w || T.q.matRes;
T.draw = (bias = 0) => { const gl = G.gl; if (!T.count) return; gl.bindVertexArray(T.vao); if (T.onZ !== false) { T.pz.use({ tH32: T.h32, uTer: [W.dx, 0] }); gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2); gl.drawElementsInstanced(gl.TRIANGLES, T.nIdx, gl.UNSIGNED_SHORT, 0, T.count); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); }
  T.p.use({ tNz: T.nz, tH32: T.h32, uTer: [W.dx, 0], tNrm: T.nrm, tMask: T.mask, tBio: T.bio, tAO: T.ao.t, tAlb: T.alb, tMN: T.mn, uBias: bias, uLodT: T.lodT(), uTq: [T.q.rich ? 1 : 0, T.q.treeFar || 4200, T.q.mnFar || 2600, T.q.rich ? 0 : 1] }); gl.bindVertexArray(T.vao); gl.drawElementsInstanced(gl.TRIANGLES, T.nIdx, gl.UNSIGNED_SHORT, 0, T.count); };
// gölge haritasını dilim dilim yenile
T.sunUpdate = (dir, force) => { const gl = G.gl, S = 8; if (!T.sunDir || (!T.sunJob && G.V.dot(dir, T.sunDir) < .9999985)) T.sunJob = { d: dir.slice(), i: 0 }; const J = T.sunJob; if (!J) return; const t = T.sun[1 - T.sunCur]; G.state(); t.bind(); gl.enable(gl.SCISSOR_TEST); const n = force ? S : 1; for (let k = 0; k < n && J.i < S; k++, J.i++) { gl.scissor(0, t.h / S * J.i, t.w, t.h / S); T.pSun.use({ tH: T.h16, uL: J.d, uMax: T.maxH }); G.quad(); } gl.disable(gl.SCISSOR_TEST); if (J.i >= S) { T.sunCur = 1 - T.sunCur; T.sunDir = J.d; T.sunJob = null; } };
G.chunks.sunsh = `uniform sampler2D tSunH; float terrSh(vec3 p){ vec2 u=(p.xz+${W.H}.)/${W.S}.; if(any(lessThan(u,vec2(.001)))||any(greaterThan(u,vec2(.999)))) return 1.; vec2 s=textureLod(tSunH,u,0.).rg; float w=2.5+s.g*.011; return smoothstep(-w*.35,w,p.y-s.r); }`;
})();
