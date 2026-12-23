/* Gökada — çizim hattı: G-buffer, GTAO, ışıklandırma, birleştirme, TAA(U), bloom, pozlama, son renk */
'use strict';
(() => {
const R = G.render = { w: 0, h: 0, ow: 0, oh: 0 };
G.chunks.brdf = `
float dGGX(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d+1e-7); }
float vSm(float nl,float nv,float a){ float a2=a*a; return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5); }
vec3 fS(vec3 f0,float u){ float f=pow(1.-u,5.); return f0+(1.-f0)*f; }
vec3 envB(vec3 f0,float r,float nv){ vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 b=vec2(-1.04,1.04)*a+q.zw; return f0*b.x+b.y; }
`;
G.chunks.env = `uniform sampler2D tEnv; vec3 envL(vec3 d,float lod){ return textureLod(tEnv,octE(d)*.5+.5,lod).rgb; }`;
G.chunks.csm = `
uniform sampler2DArrayShadow tCSM; uniform mat4 uCsm[3]; uniform vec4 uCsmP;
const vec2 VD[10]=vec2[](vec2(.316,0.),vec2(-.33,.302),vec2(.048,-.545),vec2(.402,.525),vec2(-.739,-.13),vec2(.696,-.445),vec2(-.236,.848),vec2(-.44,-.812),vec2(.965,.23),vec2(-.9,.42));
float csm(vec3 p,vec3 n,float nl,float jit){ float tex=1./uCsmP.x; for(int c=0;c<3;c++){ if(float(c)>=uCsmP.y) break; float ws=c==0?uCsmP.z:c==1?uCsmP.z*uCsmP.w:uCsmP.z*uCsmP.w*uCsmP.w; float tw=ws*2.*tex; vec3 q=p+n*tw*(1.1+1.6*(1.-nl)); vec3 s=(uCsm[c]*vec4(q,1)).xyz*.5+.5; if(all(greaterThan(s.xy,vec2(.012)))&&all(lessThan(s.xy,vec2(.988)))&&s.z<1.){ float a=jit*6.2831853,cs=cos(a),sn=sin(a); mat2 M=mat2(cs,sn,-sn,cs); float r=c==0?2.6:c==1?1.9:1.6,v=0.; for(int i=0;i<10;i++) v+=texture(tCSM,vec4(s.xy+M*VD[i]*r*tex,float(c),s.z-.0006*float(c+1))); v*=.1; float e=max(abs(s.x-.5),abs(s.y-.5))*2.; if(float(c)>=uCsmP.y-1.) v=mix(v,1.,smoothstep(.85,.97,e)); return v; } } return 1.; }
`;
const FS_LIN = `#include frame
uniform sampler2D tD; in vec2 vUv; out vec4 o; void main(){ o=vec4(min(linZ(texelFetch(tD,ivec2(gl_FragCoord.xy),0).r),6.4e4)); }`;
const FS_AO = `#include frame
#include util
uniform sampler2D tL,tG1; uniform vec2 uHS; in vec2 vUv; out vec4 o;
vec3 vp(vec2 uv){ float z=textureLod(tL,uv,0.).r; return vec3((uv*2.-1.)/vec2(uP[0][0],uP[1][1])*z,-z); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec3 P=vp(vUv); if(-P.z>9000.){ o=vec4(1); return; } P*=.9985; vec3 N=normalize((uV*vec4(octD(texelFetch(tG1,q*2,0).xy),0)).xyz),Vd=normalize(-P); float rw=clamp(-P.z*.055,.55,42.); float rs=rw*uP[1][1]/(-P.z)*.5; rs=min(rs,.22); float ns=ign(gl_FragCoord.xy,uTime.z),n2=ign(gl_FragCoord.yx+17.,uTime.z+7.); float vis=0.; const int SL=2,ST=5; float asp=uRes.x/uRes.y;
 for(int s=0;s<SL;s++){ float ph=(float(s)+ns)*PI/float(SL); vec2 d=vec2(cos(ph),sin(ph)); vec3 dv=vec3(d,0),od=dv-dot(dv,Vd)*Vd,ax=normalize(cross(dv,Vd)); vec3 pn=N-ax*dot(N,ax); float pl=length(pn)+1e-5; float sg=sign(dot(od,pn)),cn=clamp(dot(pn,Vd)/pl,0.,1.),g=sg*acos(cn); float h[2]; for(int k=0;k<2;k++){ float sd=float(2*k-1); float ch=-1.; for(int j=0;j<ST;j++){ float t=(float(j)+n2)/float(ST); t=t*t+.012; vec2 uv=vUv+d*sd*t*rs*vec2(1./asp,1.); if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))) break; vec3 D=vp(uv)-P; float l=length(D); float w=clamp(1.-(l-rw*.5)/(rw*.9),0.,1.); ch=max(ch,mix(-1.,dot(D/l,Vd),w)); } h[k]=acos(clamp(ch,-1.,1.)); }
  float h0=g+max(-h[0]-g,-1.5707963),h1=g+min(h[1]-g,1.5707963); float a=.25*(-cos(2.*h0-g)+cn+2.*h0*sin(g))+.25*(-cos(2.*h1-g)+cn+2.*h1*sin(g)); vis+=pl*a; }
 vis=clamp(vis/float(SL),0.,1.); o=vec4(mix(vis,1.,smoothstep(3500.,8000.,-P.z))); }`;
const FS_AOB = `#include frame
uniform sampler2D tA,tL; uniform vec2 uD; in vec2 vUv; out vec4 o; void main(){ float z=textureLod(tL,vUv,0.).r,s=0.,w=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+uD*float(i); float zz=textureLod(tL,u,0.).r; float k=exp(-float(i*i)*.14)*exp(-abs(zz-z)/(z*.018+.05)); s+=k*textureLod(tA,u,0.).r; w+=k; } o=vec4(s/w); }`;
const FS_LIGHT = `#include frame
#include util
#include gread
#include brdf
#include ambient
#include env
#include sunsh
#include csm
#include cloudsh
uniform sampler2D tG0,tG1,tD,tAOh,tCaus; uniform vec4 uLP[8]; uniform vec4 uLC[8]; uniform vec4 uLD[8]; uniform int uLN; in vec2 vUv; out vec4 o;
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); float dz=texelFetch(tD,q,0).r; if(dz>=1.) discard; vec4 c4=uIVP*vec4(vUv*2.-1.,dz*2.-1.,1.); vec3 P=c4.xyz/c4.w; GB g=readG(texelFetch(tG0,q,0),texelFetch(tG1,q,0)); vec3 V=uCam.xyz-P; float dist=length(V); V/=dist; vec3 N=g.n,L=uSun.xyz; float nv=max(dot(N,V),.02);
 float ao=textureLod(tAOh,vUv,0.).r; float aoA=min(ao,1.)*g.ao; 
 float sh=terrSh(P+N*1.5)*cloudShadow(P); float nl=dot(N,L); float jit=ign(gl_FragCoord.xy,uTime.z); if(sh>.002) sh*=csm(g.id==1.?P+L*2.6:P,N,max(nl,0.),jit);
 vec3 sun=uSunCol.rgb; float metal=0.; vec3 f0=vec3(.04); vec3 amb=ambient(N); 
 // kapanmaya duyarlı renkli AO (Jimenez)
 vec3 aa=g.alb; vec3 mA=2.0404*aa-.3324,mB=-4.7951*aa+.6417,mC=2.7552*aa+.6903; vec3 aoC=max(vec3(aoA),((aoA*mA+mB)*aoA+mC)*aoA);
 vec3 col=vec3(0); vec3 alb=g.alb; float r=clamp(g.rough,.04,1.);
 if(g.id==3.){ o=vec4(alb*exp2(g.prm*10.-2.)*uMisc2(),1); return; }
 if(g.id==0.||g.id==2.) { metal=g.id==0.?g.prm:0.; f0=mix(f0,alb,metal); alb*=1.-metal; }
 float uw=0.; if(P.y<0.&&g.id==4.){ uw=1.; float dp=-P.y; vec3 K=vec3(.32,.062,.040); float sl=max(L.y,.18); vec3 Td=exp(-K*dp/sl); vec2 cu=P.xz-L.xz/sl*dp; float t=uTime.x; float cl=log2(max(distance(P,uCam.xyz)*2./(uRes.y*uP[1][1])*.061*float(textureSize(tCaus,0).x)*1.6,1.)); float ca=min(textureLod(tCaus,cu*.061+vec2(t*.017,t*.011),cl).r,textureLod(tCaus,cu*.047-vec2(t*.013,-t*.019)+.37,cl).r); float cf=smoothstep(.05,1.2,dp)*exp(-dp*.10); sun*=Td*(1.+cf*(ca*4.6-.92))*.95; amb*=exp(-K*dp*1.25); }
 float d1=max(nl,0.);
 if(g.id==1.){ // yaprak: sarmalı dağılım + arkadan geçen ışık
   float wr=max((nl+.38)/1.38,0.); wr*=wr; float vl=pow(sat(dot(V,-normalize(L+N*.35))),3.5); vec3 tc=pow(alb,vec3(.72))*vec3(1.15,1.12,.62); col+=alb/PI*sun*sh*wr*1.08+tc/PI*sun*sh*g.prm*(vl*1.5+.32*sat(-nl*.8+.25)); }
 else if(g.id==5.){ float b=sat(-nl*.9+.12); col+=alb/PI*sun*sh*(d1+b*g.prm*.85)+alb/PI*sun*g.prm*.18*sh; }
 else { col+=alb/PI*sun*sh*d1; }
 if(d1>0.){ vec3 H=normalize(L+V); float nh=sat(dot(N,H)),a=r*r; float a1=sqrt(a*a+.00012); col+=dGGX(nh,a1)*vSm(d1,nv,a1)*fS(f0,sat(dot(V,H)))*sun*sh*d1*(1.-uw)*(g.id==1.?.35:1.); }
 col+=alb*amb*aoC;
 // yansıtılan zemin ışığı: güneş alan araziden sıçrama
 col+=alb*vec3(1.06,.97,.84)*sun*max(L.y,0.)*sat(.5-.5*N.y)*.10*aoA*(.25+.75*terrSh(P+vec3(0,4,0)));
 if(uw<.5&&(r<.62||g.id==2.)){ vec3 Rf=reflect(-V,N); float so=sat(pow(nv+aoA,r*r*8.)-1.+aoA); vec3 e=envL(Rf,r*6.); col+=e*envB(f0,r,nv)*so*(g.id==2.?.3:1.); if(g.id==2.){ float fc=.04+.42*pow(1.-nv,5.); vec3 ec=envL(Rf,.6); col=col*(1.-fc*.7)+ec*fc*min(so*1.4,1.); vec3 H=normalize(L+V); if(d1>0.) col+=dGGX(sat(dot(N,H)),.012)*vSm(d1,nv,.012)*(.04+.96*pow(1.-sat(dot(V,H)),5.))*sun*sh*d1; } }
 for(int i=0;i<8;i++){ if(i>=uLN) break; vec3 D=uLP[i].xyz-P; float d2=dot(D,D),R2=uLP[i].w*uLP[i].w; if(d2>R2) continue; float dl=sqrt(d2); D/=dl; float w=sat(1.-d2*d2/(R2*R2)); w=w*w/(d2+1.); if(uLD[i].w>-1.5) w*=smoothstep(uLD[i].w,uLD[i].w+.14*(1.-uLD[i].w)+.02,dot(-D,uLD[i].xyz)); float n=g.id==1.?sat(dot(N,D)*.6+.4):sat(dot(N,D)); col+=(alb/PI+.02*pow(sat(dot(N,normalize(D+V))),40.)*(1.-r))*uLC[i].rgb*w*n; }
 o=vec4(min(col,vec3(6e4)),1); }`.replace('uMisc2()', 'uMisc.w');
// hava perspektifi + ışık huzmeleri + bulutlar
const FS_COMP = `#include frame
#include util
#include ap
#include sky
uniform sampler2D tC,tD,tCloud,tCloudD,tShaft,tLq; uniform vec2 uCR; uniform float uClOn; in vec2 vUv; out vec4 o;
vec4 cloudUp(vec2 uv,float z,out float cd){ vec2 p=uv*uCR-.5,i=floor(p),f=p-i; vec4 s=vec4(0); float w=0.,dw=1e-5; cd=1e-5*20.; for(int k=0;k<4;k++){ vec2 of=vec2(k&1,k>>1); ivec2 t=ivec2(clamp(i+of,vec2(0),uCR-1.)); float zz=min(texelFetch(tLq,t,0).r,6e4); float b=(of.x>0.?f.x:1.-f.x)*(of.y>0.?f.y:1.-f.y); float k2=b/(1e-3+min(abs(zz-z)/max(min(z,zz),1.),8.))+1e-5*b; vec4 e=texelFetch(tCloud,t,0); s+=e*k2; w+=k2; float q=b*max(1.-e.a,.002); cd+=texelFetch(tCloudD,t,0).r*q; dw+=q; } cd=cd/dw*1000.; return s/max(w,1e-6); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec3 c=texelFetch(tC,q,0).rgb; float dz=texelFetch(tD,q,0).r; bool sky=dz>=1.; float z=sky?1e5:linZ(dz); vec3 vr=vec3((vUv*2.-1.)/vec2(uP[0][0],uP[1][1]),1.); float rl=length(vr); float d=z*rl; float sv=textureLod(tShaft,vUv,0.).r; vec4 a=apAt(vUv,sky?34000.:d); float k=uMisc2.x; float dim=mix(1.-k,1.,sv);
 if(sky) c=max(c-a.rgb*(1.-dim)*.8,c*.12); else { c=c*a.a+a.rgb*dim; if(d>16000.){ vec3 wd=normalize((uIV*vec4(vr.xy,-1.,0.)).xyz); c=mix(c,skyLut(wd),smoothstep(16000.,78000.,d)); } }
 if(uClOn>.5){ float cd; vec4 cl=cloudUp(vUv,min(z,6e4),cd); vec4 ca=apAt(vUv,cd); float al=1.-cl.a; cl.rgb=cl.rgb*ca.a+ca.rgb*al*mix(dim,1.,.5); float ff=smoothstep(22000.,88000.,cd); cl=mix(cl,vec4(0,0,0,1),ff); c=c*cl.a+cl.rgb; }
 o=vec4(min(c,vec3(6e4)),1); }`.replace('uniform float uClOn;', 'uniform float uClOn; uniform vec4 uMisc2;');
// ışık huzmeleri: güneş görünürlüğünün yoğunluk ağırlıklı ortalaması
const FS_SHAFT = `#include frame
#include util
#include sunsh
#include cloudsh
uniform sampler2D tL; in vec2 vUv; out vec4 o; void main(){ float z=min(textureLod(tL,vUv,0.).r,15000.); vec4 c=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 r=c.xyz/c.w-uCam.xyz; float vz=dot(r,-vec3(uV[0][2],uV[1][2],uV[2][2])); vec3 d=r/vz; float rl=length(d); float t1=z; float up=d.y; if(up>0.) t1=min(t1,(2600.-min(uCam.y,2500.))/max(up,1e-4)+200.); t1=min(t1,15000.); float j=ign(gl_FragCoord.xy,uTime.z); float s=0.,w=0.; const int N=26; float pt=0.; for(int i=0;i<N;i++){ float u=(float(i)+j)/float(N); float t=t1*u*u; float dt=t-pt; pt=t; vec3 p=uCam.xyz+d*t; if(p.y<-1.) break; float dn=(exp(-max(p.y,0.)/900.)+uFog.y*.6*exp(-max(p.y,0.)*.001/uFog.z))*max(dt,.01)*exp(-t*rl*.00006); s+=dn*terrSh(p)*cloudShadow(p); w+=dn; } o=vec4(w>0.?s/w:1.); }`;
const FS_BLUR = `uniform sampler2D tA; uniform vec2 uD; in vec2 vUv; out vec4 o; void main(){ vec4 s=textureLod(tA,vUv,0.)*.2270270; s+=(textureLod(tA,vUv+uD*1.3846,0.)+textureLod(tA,vUv-uD*1.3846,0.))*.3162162; s+=(textureLod(tA,vUv+uD*3.2308,0.)+textureLod(tA,vUv-uD*3.2308,0.))*.0702703; o=s; }`;
const FS_TAA = `#include frame
#include util
uniform sampler2D tC,tV,tD,tH; uniform vec4 uO; uniform float uRst,uExR; in vec2 vUv; out vec4 o;
vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 itm(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
vec3 Y(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 iY(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
vec3 bic(sampler2D t,vec2 uv,vec2 s){ vec2 p=uv*s,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f); vec2 w12=w1+w2,o12=w2/w12; vec2 a=(c-1.)/s,b=(c+o12)/s,d=(c+2.)/s; vec3 r=textureLod(t,vec2(b.x,a.y),0.).rgb*w12.x*w0.y+textureLod(t,vec2(a.x,b.y),0.).rgb*w0.x*w12.y+textureLod(t,vec2(b.x,b.y),0.).rgb*w12.x*w12.y+textureLod(t,vec2(d.x,b.y),0.).rgb*w3.x*w12.y+textureLod(t,vec2(b.x,d.y),0.).rgb*w12.x*w3.y; float k=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(r/k,vec3(0)); }
void main(){ vec2 sp=vUv*uRes.xy; vec2 jp=sp+uJit.xy*uRes.xy*.5; ivec2 c=ivec2(floor(jp)); ivec2 mx=ivec2(uRes.xy)-1; 
 vec3 m1=vec3(0),m2=vec3(0),cs=vec3(0),mn=vec3(1e9),mxx=vec3(-1e9); float ws=0.,wm=0.; float bz=2.; ivec2 bp=c; float sc=uRes.x*uO.z; float kk=mix(1.9,2.6,clamp((1.-sc)*2.,0.,1.));
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(c+ivec2(x,y),ivec2(0),mx); vec3 s=Y(tm(texelFetch(tC,q,0).rgb*uO.w)); vec2 dl=(vec2(q)+.5-jp); float w=exp(-dot(dl,dl)*kk); cs+=s*w; ws+=w; m1+=s; m2+=s*s; if(x==0||y==0){ mn=min(mn,s); mxx=max(mxx,s); } float z=texelFetch(tD,q,0).r; if(z<bz){ bz=z; bp=q; } }
 cs/=ws; m1/=9.; m2=sqrt(max(m2/9.-m1*m1,0.)); vec2 v=texelFetch(tV,bp,0).xy; if(bz>=1.){ vec4 w=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 dr=w.xyz/w.w-uCam.xyz; vec4 pc=uPVP*vec4(uPCam.xyz+dr,1.); v=vUv-(pc.xy/pc.w*.5+.5); }
 vec2 hu=vUv-v; float off=float(any(lessThan(hu,vec2(0)))||any(greaterThan(hu,vec2(1)))); vec3 h=Y(tm(bic(tH,hu,uO.xy)*uO.w*uExR)); float vl=length(v*uO.xy); float g=mix(1.45,1.0,clamp(vl*.08,0.,1.)); vec3 lo=max(m1-m2*g,mn-.02),hi=min(m1+m2*g,mxx+.02); vec3 ce=.5*(hi+lo),ex=.5*(hi-lo)+1e-4,dv=h-ce; float mxk=max(abs(dv.x/ex.x),max(abs(dv.y/ex.y),abs(dv.z/ex.z))); if(mxk>1.) h=ce+dv/mxk; 
 vec2 cd=fract(jp)-.5; float cf=exp(-dot(cd,cd)*kk*.8); float a=mix(.055,.11,cf); a=mix(a,.18,clamp(vl*.02,0.,1.)); a=max(a,off); a=max(a,uRst); vec3 r=iY(mix(h,cs,a)); o=vec4(itm(max(r,vec3(0)))/uO.w,1); }`;
const FS_DOWN = `uniform sampler2D tA; uniform vec2 uT; uniform float uK; in vec2 vUv; out vec4 o; vec3 S(float x,float y){ return min(textureLod(tA,vUv+uT*vec2(x,y),0.).rgb,vec3(uK>.5?900.:1e4)); } float W(vec3 c){ return uK>.5?1./(1.+max(c.r,max(c.g,c.b))):1.; }
void main(){ vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),m=S(1.,-1.); vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25; float w0=W(q0)*.5,w1=W(q1)*.125,w2=W(q2)*.125,w3=W(q3)*.125,w4=W(q4)*.125; o=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1); }`;
const FS_UP = `uniform sampler2D tA,tB; uniform vec2 uT; uniform float uK; in vec2 vUv; out vec4 o; vec3 S(float x,float y){ return textureLod(tA,vUv+uT*vec2(x,y),0.).rgb; } void main(){ vec3 s=S(-1.,1.)+S(1.,1.)+S(-1.,-1.)+S(1.,-1.)+2.*(S(0.,1.)+S(-1.,0.)+S(1.,0.)+S(0.,-1.))+4.*S(0.,0.); o=vec4(mix(textureLod(tB,vUv,0.).rgb,s/16.,uK),1); }`;
const FS_LUMA = `#include util
uniform sampler2D tA,tP; uniform vec4 uK; in vec2 vUv; out vec4 o; void main(){ float s=0.,w=0.; for(int y=0;y<9;y++)for(int x=0;x<16;x++){ vec2 u=(vec2(x,y)+.5)/vec2(16.,9.); vec2 q=u-vec2(.5,.45); float k=exp(-dot(q,q)*3.); s+=k*log(max(lum(textureLod(tA,u,0.).rgb),1e-4)); w+=k; } float l=s/w; float p=texelFetch(tP,ivec2(0),0).r; if(uK.y>.5||!(p==p)) p=l; o=vec4(mix(p,l,uK.x)); }`;
const FS_FINAL = `#include frame
#include util
uniform sampler2D tC,tB,tE,tD2,tCl; uniform vec4 uO,uG,uLens,uDof; uniform vec3 uSunS; uniform float uPhoto; uniform vec4 uFl; in vec2 vUv; out vec4 o;
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=max(M*v,vec3(1e-10)); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
vec3 agxE(vec3 v){ const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return M*v; }
vec3 tap(vec2 u){ return textureLod(tC,u,0.).rgb; }
vec3 boya(vec2 uv,vec2 px){ vec3 bm=vec3(0); float bv=1e9; for(int k=0;k<4;k++){ vec2 s=vec2(k==0||k==3?-1.:1.,k<2?-1.:1.); vec3 m=vec3(0),v=vec3(0); for(int j=0;j<5;j++) for(int i=0;i<5;i++){ vec3 c=tap(uv+vec2(i,j)*s*px*1.25); vec3 q=c/(1.+c); m+=q; v+=q*q; } m/=25.; v=abs(v/25.-m*m); float w=v.x+v.y+v.z; if(w<bv){ bv=w; bm=m; } } return bm/max(1.-bm,vec3(.02)); }
void main(){ vec2 uv=vUv,px=uO.zw; vec2 cc=uv-.5; float r2=dot(cc,cc); vec3 c;
 float ca=uG.w*r2; if(ca>.0001){ vec2 dd=cc*ca; c=vec3(tap(uv-dd).r,tap(uv).g,tap(uv+dd).b); } else c=tap(uv); if(uFl.x>4.5&&uFl.x<5.5) c=boya(uv,px);
 // RCAS keskinleştirme
 { vec3 n=tap(uv+vec2(0,px.y)),s=tap(uv-vec2(0,px.y)),e=tap(uv+vec2(px.x,0)),w=tap(uv-vec2(px.x,0)); vec3 mn=min(min(n,s),min(e,w)),mx=max(max(n,s),max(e,w)); vec3 k0=mn/(4.*mx+1e-4),k1=(1.-min(mx,.999))/(4.*mn-4.-1e-4); vec3 ll=max(-k0,k1); float lo=clamp(max(ll.r,max(ll.g,ll.b)),-.1875,0.)*uG.z; if(max(mx.r,max(mx.g,mx.b))<1.6&&(uFl.x<4.5||uFl.x>5.5)) c=max((c+lo*(n+s+e+w))/(1.+4.*lo),vec3(0)); }
 vec3 bl=textureLod(tB,uv,0.).rgb; c=mix(c,bl,uG.x);
 // mercek parlaması
 if(uLens.x>.001){ vec2 sp=uSunS.xy; vec2 q=uv-sp; float as=uO.x/uO.y; vec2 qa=q*vec2(as,1.); float d=length(qa); vec3 fl=vec3(0); vec2 g=(.5-sp); for(int i=0;i<6;i++){ float k=i==0?.32:i==1?.62:i==2?1.05:i==3?1.42:i==4?1.78:2.25; float sz=i==0?.055:i==1?.022:i==2?.085:i==3?.03:i==4?.13:.05; vec2 p=(uv-(sp+g*k*1.))*vec2(as,1.); float a=atan(p.y,p.x); float R=length(p)*(1.+.035*cos(a*7.)); float m=smoothstep(sz,sz*.86,R)*(.35+.65*smoothstep(0.,sz,R)); vec3 tc=i==0?vec3(.4,.8,1.):i==1?vec3(1.,.6,.3):i==2?vec3(.35,.9,.6):i==3?vec3(1.,.5,.7):i==4?vec3(.5,.6,1.):vec3(1.,.8,.4); fl+=m*tc*.030; }
  float an=atan(qa.y,qa.x); float st=pow(abs(cos(an*3.+.4)),60.)*.55+pow(abs(sin(an*3.+.95)),90.)*.35; fl+=vec3(1.,.82,.62)*(st*exp(-d*7.)*.16+exp(-d*14.)*.10); float hl=exp(-pow((d-.36)*17.,2.)); fl+=vec3(.9,.55,.35)*hl*.012; c+=fl*uLens.x*uLens.yzw; }
 float ex=uG.y*exp(clamp(-2.05-texelFetch(tE,ivec2(0),0).r,-.75,.95)*.62); c*=ex;
 float vg=1.-uDof.z*smoothstep(.16,.86,r2*1.9); c*=vg;
 // ton eşleme + renk
 c=agx(c); { float l=dot(c,vec3(.2126,.7152,.0722)); vec3 sl=vec3(1.0),pw=vec3(uDof.x); c=pow(max(c*sl,0.),pw); l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*uDof.y; } c=agxE(c); c=pow(max(c,0.),vec3(2.2)); c=pow(clamp(c,0.,1.),vec3(1./2.2));
 // gece görüşü: loş yerlerde renk solar, maviye kayar
 if(uFl.y>.01){ float l=lum(c); c=mix(c,vec3(l)*vec3(.70,.90,1.30),uFl.y*.42*(1.-smoothstep(.42,.80,l))); }
 // hafif gölge/ışık tonlaması
 float L=lum(c); c+=mix(vec3(-.006,.002,.014),vec3(.012,.004,-.012),smoothstep(.1,.75,L))*uDof.w;
 if(uFl.x>.5){ float l=lum(c); if(uFl.x<1.5){ c=mix(c,vec3(l),.10)*vec3(1.07,1.0,.88)+vec3(.012,.004,-.01); } else if(uFl.x<2.5){ c=mix(c,vec3(l),.22)*vec3(.90,1.0,1.10); } else if(uFl.x<3.5){ float g=dot(c,vec3(.42,.42,.16)); g=smoothstep(-.02,1.0,g); c=vec3(g)*vec3(1.01,1.,.975); } else if(uFl.x<4.5){ c=mix(c,vec3(l),.30); c=c*vec3(.90,.86,.76)+vec3(.105,.085,.075); c=mix(c,c*vec3(1.05,1.,.88),l); } }
 float gn=hash12(gl_FragCoord.xy+fract(uTime.z*.618)*311.)+hash12(gl_FragCoord.yx+fract(uTime.z*.381)*173.)-1.; c+=gn*(1./255.+uPhoto*.012*(1.-L));
 o=vec4(c,1); }`;
const FS_DOF = `#include frame
uniform sampler2D tC,tL; uniform vec4 uF; in vec2 vUv; out vec4 o; float coc(float z){ return clamp((z-uF.x)/max(z,.1)*uF.y,-uF.z,uF.z); }
void main(){ vec2 px=1./vec2(textureSize(tC,0)); float z=textureLod(tL,vUv,0.).r; float c0=abs(coc(z)); vec3 c=min(textureLod(tC,vUv,0.).rgb,vec3(60.)); float t=1.,r=1.,a=0.; float R0=.62*uF.z/18.+.38; for(int i=0;i<150;i++){ if(r>=uF.z) break; vec2 u=vUv+vec2(cos(a),sin(a))*px*r; vec3 s=min(textureLod(tC,u,0.).rgb,vec3(60.)); float d=textureLod(tL,u,0.).r; float k=abs(coc(d)); if(d>z) k=clamp(k,0.,c0*2.); float m=smoothstep(r-.7,r+.7,k); c+=mix(c/t,s,m); t+=1.; a+=2.39996323; r+=R0/r*1.6; } o=vec4(c/t,1); }`;
const FS_COPY = `uniform sampler2D tA; in vec2 vUv; out vec4 o; void main(){ o=textureLod(tA,vUv,0.); }`;
const FS_CAUS = `#include tile
in vec2 vUv; out vec4 o; void main(){ vec2 u=vUv; vec2 w=u+.035*vec2(pf(u,4.,3,1.),pf(u,4.,3,2.)); vec3 a=pw(w,7.,3.),b=pw(w+.31,11.,5.); float e=pow(clamp(1.-(a.y-a.x)*1.7,0.,1.),7.)+.55*pow(clamp(1.-(b.y-b.x)*1.8,0.,1.),8.); o=vec4(clamp(e,0.,1.)); }`;
G.chunks.cloudsh = G.chunks.cloudsh || `float cloudShadow(vec3 p){ return 1.; }`;
R.init = () => {
  R.P = { lin: G.prog('lin', null, FS_LIN), ao: G.prog('gtao', null, FS_AO), aob: G.prog('aoBlur', null, FS_AOB), light: G.prog('light', null, FS_LIGHT), comp: G.prog('comp', null, FS_COMP), shaft: G.prog('shaft', null, FS_SHAFT), blur: G.prog('blur', null, FS_BLUR), taa: G.prog('taa', null, FS_TAA), down: G.prog('down', null, FS_DOWN), up: G.prog('up', null, FS_UP), luma: G.prog('luma', null, FS_LUMA), final: G.prog('final', null, FS_FINAL), copy: G.prog('copy', null, FS_COPY), dof: G.prog('dof', null, FS_DOF) };
  R.caus = G.tex({ w: 512, h: 512, fmt: 'r8', filter: 'mip', wrap: 'repeat' }); R.pCaus = G.prog('caustic', null, FS_CAUS);
  R.lum = [G.target(1, 1, 'r16f', 'nearest'), G.target(1, 1, 'r16f', 'nearest')]; R.lumI = 0; R.white = G.tex({ w: 1, h: 1, fmt: 'rgba8', data: new Uint8Array([255, 255, 255, 255]) }); R.black = G.tex({ w: 1, h: 1, fmt: 'rgba16f' });
};
R.bakeOnce = () => { if (R.baked) return; R.baked = 1; const f = G.fbo([R.caus]); G.state(); G.pass(f, R.pCaus); f.free(); R.caus.mips(); };
R.free = () => { if (!R.T) return; const s = new Set(); for (const k in R.T) { const v = R.T[k]; (Array.isArray(v) ? v : [v]).forEach(x => x && x.free && s.add(x)); } s.forEach(x => x.free()); R.T = null; };
R.size = (ow, oh, sc, q) => {
  const w = Math.max(64, Math.round(ow * sc / 2) * 2), h = Math.max(64, Math.round(oh * sc / 2) * 2); if (R.T && R.w === w && R.h === h && R.ow === ow && R.oh === oh && R.cs === q.cloudScale) return; const ayni = R.T && R.ow === ow && R.oh === oh, eski = {}; if (ayni) for (const k of ['taa', 'bl', 'bu', 'dof']) { if (R.T[k]) { eski[k] = R.T[k]; delete R.T[k]; } } R.free(); R.w = w; R.h = h; R.ow = ow; R.oh = oh; R.cs = q.cloudScale; if (!ayni) R.reset = 2; const T = R.T = eski; const N = 'nearest';
  T.g0 = G.tex({ w, h, fmt: 'srgba8', filter: N }); T.g1 = G.tex({ w, h, fmt: 'rgba16f', filter: N }); T.vel = G.tex({ w, h, fmt: 'rg16f', filter: N }); T.d1 = G.tex({ w, h, fmt: 'd24', filter: N }); T.d2 = G.tex({ w, h, fmt: 'd24', filter: N });
  T.lit = G.tex({ w, h, fmt: 'rgba16f' }); T.hdr = G.tex({ w, h, fmt: 'rgba16f' }); T.comp = G.tex({ w, h, fmt: 'rgba16f' });
  T.fG = G.fbo([T.g0, T.g1, T.vel], T.d1); T.fLit = G.fbo([T.lit]); T.fLitD = G.fbo([T.lit], T.d1); T.fHdr = G.fbo([T.hdr, T.vel], T.d2); T.fHdrC = G.fbo([T.hdr]); T.fComp = G.fbo([T.comp]); T.fCompD = G.fbo([T.comp], T.d2);
  T.lin = G.target(w, h, 'r32f', N); const hw = w >> 1, hh = h >> 1; T.ao = G.target(hw, hh, 'r8'); T.ao2 = G.target(hw, hh, 'r8'); T.sh = G.target(Math.max(8, w >> 2), Math.max(8, h >> 2), 'r8'); T.sh2 = G.target(Math.max(8, w >> 2), Math.max(8, h >> 2), 'r8');
  if (!ayni) { T.taa = [G.target(ow, oh, 'rgba16f'), G.target(ow, oh, 'rgba16f')]; R.taaI = 0; T.bl = []; let bw = ow >> 1, bh = oh >> 1; for (let i = 0; i < 7 && bw > 3 && bh > 3; i++) { T.bl.push(G.target(bw, bh, 'r11g11b10f')); bw >>= 1; bh >>= 1; } T.bu = T.bl.slice(0, -1).map(b => G.target(b.w, b.h, 'r11g11b10f')); }
  if (G.clouds && G.clouds.size) G.clouds.size(w, h, q);
};
const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }; R.jitter = n => { const k = n % 16 + 1; return [hal(k, 2) - .5, hal(k, 3) - .5]; };
R.look = { bloom: .055, exp: 1, sharp: .8, ca: .0035, contrast: 1.11, sat: 1.22, vig: .30, tint: 1, shaft: .72 };
R.after = (S) => { // G-buffer sonrası tüm aşamalar; S: {lights, sunS, lens, photo}
  const gl = G.gl, T = R.T, P = R.P, A = G.atmo.T, Te = G.terrain, q = G.q; G.state();
  G.pass(T.lin, P.lin, { tD: T.d1 });
  if (q.ao) { G.pass(T.ao, P.ao, { tL: T.lin, tG1: T.g1 }); G.pass(T.ao2, P.aob, { tA: T.ao, tL: T.lin, uD: [1 / T.ao.w, 0] }); G.pass(T.ao, P.aob, { tA: T.ao2, tL: T.lin, uD: [0, 1 / T.ao.h] }); }
  const csm = G.shadow && G.shadow.uni ? G.shadow.uni() : { uCsmP: [1, 0, 1, 1] }, cs = G.clouds && G.clouds.uni ? G.clouds.uni() : {}, env = G.clouds && G.clouds.env ? G.clouds.env : R.black, L = S.lights || [];
  const lp = new Float32Array(32), lc = new Float32Array(32), ld = new Float32Array(32); L.slice(0, 8).forEach((l, i) => { lp.set([...l.p, l.r], i * 4); lc.set([...l.c, 0], i * 4); ld.set(l.d ? [...l.d, l.cos] : [0, 0, 0, -2], i * 4); });
  T.fLit.bind(); P.light.use({ tG0: T.g0, tG1: T.g1, tD: T.d1, tAOh: q.ao ? T.ao : R.white, tAmb: A.amb, tEnv: env, tSunH: Te.sun[Te.sunCur], tCaus: R.caus, uLN: Math.min(L.length, 8), uLP: lp, uLC: lc, uLD: ld, ...csm, ...cs }); G.quad();
  T.fLitD.bind(); G.atmo.drawSky();
  // su
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.fLit.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fHdrC.f); gl.blitFramebuffer(0, 0, R.w, R.h, 0, 0, R.w, R.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.fG.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fHdr.f); gl.blitFramebuffer(0, 0, R.w, R.h, 0, 0, R.w, R.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); T.fHdr.bind();
  if (G.ocean && G.ocean.draw) { G.state({ depth: true, cull: false }); G.ocean.draw(T.lit, T.lin, { ...csm, ...cs, tEnv: env, tAmb: A.amb, tSunH: Te.sun[Te.sunCur] }); }
  G.state(); G.pass(T.lin, P.lin, { tD: T.d2 });
  if (q.shafts) { G.pass(T.sh, P.shaft, { tL: T.lin, tSunH: Te.sun[Te.sunCur], ...cs }); G.pass(T.sh2, P.blur, { tA: T.sh, uD: [1 / T.sh.w, 0] }); G.pass(T.sh, P.blur, { tA: T.sh2, uD: [0, 1 / T.sh.h] }); }
  let cl = null; if (G.clouds && G.clouds.march && q.clouds) cl = G.clouds.march(T.lin, T);
  G.state(); T.fComp.bind(); P.comp.use({ tSkyV: A.sky, tC: T.hdr, tD: T.d2, tAP: A.ap, tShaft: q.shafts ? T.sh : R.white, uMisc2: [q.shafts ? R.look.shaft * (1 - .5 * G.atmo.night) : 0, 0, 0, 0], uClOn: cl ? 1 : 0, ...(cl || {}) }); G.quad();
  T.fCompD.bind(); if (G.fx) G.fx(T); G.state();
  // TAA
  const a = T.taa[1 - R.taaI], b = T.taa[R.taaI]; G.pass(a, P.taa, { tC: T.comp, tV: T.vel, tD: T.d2, tH: b, uO: [R.ow, R.oh, 1 / R.ow, 1], uRst: R.reset > 0 ? 1 : 0, uExR: R.expRatio || 1 }); R.taaI = 1 - R.taaI; if (R.reset) R.reset--;
  let sc = a; if (R.dof && R.dof[1] > 0) { if (!T.dof) T.dof = G.target(R.ow, R.oh, 'rgba16f'); const mx = Math.min(38, R.oh / 1080 * 24); G.pass(T.dof, P.dof, { tC: a, tL: T.lin, uF: [R.dof[0], R.dof[1] * mx * 2.2, mx, 0] }); sc = T.dof; } R.post(sc, S);
};
R.post = (src, S) => {
  const gl = G.gl, T = R.T, P = R.P; let s = src; T.bl.forEach((b, i) => { G.pass(b, P.down, { tA: s, uT: [1 / s.w, 1 / s.h], uK: i ? 0 : 1 }); s = b; }); const n = T.bl.length; let u = T.bl[n - 1]; for (let i = n - 2; i >= 0; i--) { G.pass(T.bu[i], P.up, { tA: u, tB: T.bl[i], uT: [1 / u.w, 1 / u.h], uK: .62 }); u = T.bu[i]; }
  const li = R.lumI; G.pass(R.lum[1 - li], P.luma, { tA: T.bl[Math.min(3, n - 1)], tP: R.lum[li], uK: [1 - Math.exp(-(S.dt || .016) * 1.4), S.snap ? 1 : 0, 0, 0] }); R.lumI = 1 - li;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, R.ow, R.oh); const L = R.look; P.final.use({ tC: src, tB: u, tE: R.lum[R.lumI], uO: [R.ow, R.oh, 1 / R.ow, 1 / R.oh], uG: [L.bloom, L.exp, L.sharp, L.ca], uLens: S.lens || [0, 0, 0, 0], uSunS: S.sunS || [0, 0, 0], uDof: [L.contrast, L.sat, L.vig, L.tint], uPhoto: S.photo ? 1 : 0, uFl: [R.look.filt || 0, G.atmo.night, 0, 0] }); G.quad();
};
})();
