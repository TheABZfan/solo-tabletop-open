import type { LivingMaterial } from '../../shared/materials'

/** The picture programs (GLSL) of the living materials: see materials.ts. */

/** How many units (lattice squares) the noise tile holds before it repeats. */
export const NOISE_UNITS = 8

export const VERT = `#version 300 es
in vec2 aPosition;in vec2 aUV;out vec2 vUV;
uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;
void main(){vUV=aUV;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);}`

/**
 * What every program shares. uT seconds, uK how far through its life (0 to 1), uA opacity, uS a number of its own,
 * uZ its size in noise units (half width, half height), uC1 and uC2 the spell's colours.
 * F cloudy noise, V scattered points (x: distance to the nearest, y: distance to a border), ridge thin bright
 * lines, glint twinkling points, ramp4 a ramp through four colours.
 */
export const COMMON = `#version 300 es
precision highp float;
in vec2 vUV;out vec4 finalColor;
uniform sampler2D uN;uniform float uT;uniform float uK;uniform float uA;uniform float uX;uniform float uS;uniform vec2 uZ;uniform vec3 uC1;uniform vec3 uC2;
float F(vec2 p){return texture(uN,p/${NOISE_UNITS}.).r;}
vec2 V(vec2 p){return texture(uN,p/${NOISE_UNITS}.).ba;}
float glint(vec2 p){return smoothstep(.1,0.,V(p+3.7).x)*pow(.5+.5*sin(uT*8.+F(p*.45)*70.),3.);}
float ridge(vec2 p){return clamp(1.-abs(F(p)-.48)*6.,0.,1.);}
vec3 ramp4(float h,vec3 a,vec3 b,vec3 c,vec3 d){return h<.33?mix(a,b,h*3.):h<.66?mix(b,c,(h-.33)*3.):mix(c,d,clamp((h-.66)*3.,0.,1.));}
struct Body{float edge;float burn;float core;vec2 q;vec2 w;float r;float th;};
`

/**
 * Where the material is. edge: how deep inside (0 at the rim, below 0 outside); burn: how far gone it is (0 to 1);
 * core: the hot heart; q: noise coordinates; w: coordinates along and across the way it streams; r, th: distance from
 * its middle and angle.
 */
export const SHAPES = {
  /** A ball that bursts outward and burns out. */
  blast: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);float R=(1.-pow(1.-min(1.,uK/.3),3.))*.86;
return Body(R-r,smoothstep(.22,1.,uK),smoothstep(.26,0.,uK)*smoothstep(R*.9,0.,r),p*uZ/(1.+uT*1.1)+uS,vec2(r*uZ.x*1.5-uT*2.,(th+r*2.2-uT*.9)*1.2732395),r,th);}`,
  /** A hollow wave that rolls outward. */
  wave: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);float R=(1.-pow(1.-min(1.,uK/.6),2.2))*.9;
return Body(min((R-r)*1.5,(r-R+.46)*.75),smoothstep(.35,1.,uK),smoothstep(.12,0.,uK)*smoothstep(.4,0.,r),p*uZ/(1.+uT*.9)+uS,vec2(r*uZ.x*1.5-uT*2.,(th+r*2.2-uT*.9)*1.2732395),r,th);}`,
  /** A cloud or pool that wells up, lingers and thins away. */
  pool: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);float R=(1.-pow(1.-min(1.,uK/.25),3.))*.88;
return Body(R-r,smoothstep(.62,1.,uK),0.,p*uZ+vec2(uT*.14,-uT*.1)+uS,vec2(r*uZ.x*1.5-uT*.6,(th+r*2.2-uT*.5)*1.2732395),r,th);}`,
  /** A cone from the left edge, as wide at the end as it is long. */
  cone: `Body shape(vec2 p){float x=(p.x+1.)*.5;vec2 a=vec2(x,p.y*.5);float r=length(a);float y=abs(a.y)/max(x*.5,.001);
float fr=pow(min(1.,uK/.42),.75)*1.02;float gone=smoothstep(.45,1.,uK);
return Body(min((1.-y)*(.12+x*.62),(fr-r)*1.3),clamp(gone*(1.35-.5*x),0.,1.),(1.-gone)*smoothstep(.3,0.,r)*smoothstep(1.,.2,y)*.6,vec2(r*uZ.x*2.-uT*3.4,a.y*uZ.x*2./(.45+r*.8))+uS,vec2(r*uZ.x*1.2-uT*4.,y*sign(a.y)*3.),r,a.y/max(x,.05)*4.);}`,
  /** A beam along its length, shooting out from the left. */
  beam: `Body shape(vec2 p){float x=(p.x+1.)*.5;float y=abs(p.y);float head=min(1.,uK/.14)*1.04;float gone=smoothstep(.55,1.,uK);float L=uZ.x/uZ.y;
float w=(1.-.45*gone)*smoothstep(-.02,.06,x*L*.25);
return Body(min((w-y)*.62,(head-x)*L*2.),gone,smoothstep(.34,0.,y)*(1.-gone)*step(x,head)*.9,vec2(x*uZ.x*2.-uT*7.,p.y*uZ.y)+uS,vec2(x*uZ.x*1.4-uT*8.,p.y*2.6),y,x*.3);}`,
  /** A stream along a path: thin at its tail (left), a round full head (right). */
  stream: `Body shape(vec2 p){float x=(p.x+1.)*.5;float L=uZ.x/uZ.y;float y=abs(p.y);float w=.9*(.3+.7*sin(min(1.,x*1.1)*1.5708));
return Body((w-length(vec2(max(0.,1.-(1.-x)*2.*L),y)))*.62,0.,smoothstep(.45,0.,y)*smoothstep(0.,.7,x)*.55,vec2(x*uZ.x*2.-uT*5.,p.y*uZ.y)+uS,vec2(x*uZ.x*1.4-uT*7.,p.y*2.6),y,x*.3);}`,
  /** A bank or wall that rises along its length, from the left. uX over 1: its ends trail behind (a wave's crest). */
  bank: `Body shape(vec2 p){float x=(p.x+1.)*.5;float bow=uX-1.;float y=abs(p.y-bow*(p.x*p.x-.5));float L=uZ.x/uZ.y;float gone=smoothstep(.7,1.,uK);
return Body(min((.92-.5*bow-y)*.62,min((min(1.,uK/.3)*1.02-x)*L*1.4,x*L*1.4)),gone,smoothstep(.42,0.,y)*(1.-gone)*.3*step(x,uK/.3),p*uZ+vec2(uT*.2,uT*.9)+uS,vec2(x*uZ.x*1.4-uT*3.,p.y*2.6),y,x*.3);}`,
  /** A disc that turns, faster toward its middle. */
  vortex: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);float a=uT*2.6-r*3.4;float c=cos(a),s=sin(a);
return Body(min(.88-r,.5),1.-uK,0.,mat2(c,s,-s,c)*p*uZ*.9+uS,vec2(r*uZ.x*1.2+uT*1.5,(th+r*3.-uT*2.)*1.2732395),r,th+r*3.-uT*2.);}`,
  /** A shaft from above: narrow at the top (left), spreading where it lands (right). */
  shaft: `Body shape(vec2 p){float x=(p.x+1.)*.5;float w=.42+.5*x*x;float y=abs(p.y);float gone=smoothstep(.3,1.,uK);
float end=(1.-x)*uZ.x/uZ.y*1.3-.5*p.y*p.y;
return Body(min((w*(1.-.35*gone)-y)*.7*smoothstep(0.,.35,x),end),gone,smoothstep(w*.5,0.,y)*(1.-gone)*.8*smoothstep(0.,.5,end),vec2(x*uZ.x*1.6-uT*5.,p.y*uZ.y)+uS,vec2(x*uZ.x-uT*6.,p.y*3.),y,p.y*5.);}`,
  /** A ball in flight, heading right, its tail streaming out behind. */
  comet: `Body shape(vec2 p){float L=uZ.x/uZ.y;vec2 a=vec2((p.x-.62)*L,p.y);float d=length(a);float back=clamp((.62-p.x)/1.55,0.,1.);
float tail=a.x>0.?-1.:.5*pow(1.-back,1.3)-abs(p.y);
return Body(max(.5-d,tail)*1.3,back*.95,smoothstep(.42,.05,d),vec2(p.x*uZ.x*2.+uT*6.,p.y*uZ.y*2.)+uS,vec2(p.x*uZ.x*1.5+uT*7.,p.y*4.),d,p.y*4.);}`,
  /** A bubble round a creature: thick at the rim, nearly clear over the middle. */
  shell: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);
return Body(min(.88-r,.26),1.-uK,0.,p*uZ+vec2(uT*.3,-uT*.5)+uS,vec2(r*uZ.x*1.5-uT,(th+r*2.2-uT*.9)*1.2732395),r,th);}`,
  /** A band that burns or swirls round a creature, open in the middle. */
  mantle: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);
return Body(.17-abs(r-.76),1.-uK,0.,p*uZ+vec2(uT*.3,-uT*.7)+uS,vec2(r*uZ.x*1.5-uT,(th+r*2.2-uT*.9)*1.2732395),r,th);}`,
  /** The three below last: a round area, a square or a wall, and a cone, filled right up to their edge. uX: how ragged. */
  area: `Body shape(vec2 p){float r=length(p),th=atan(p.y,p.x);
return Body(min((1.-r)*uZ.x*.9,.4)-uX*.08,uK,0.,p*uZ+vec2(uT*.1,-uT*.16)+uS,vec2(r*uZ.x*1.5-uT*.6,(th+r*2.2-uT*.5)*1.2732395),r,th);}`,
  slab: `Body shape(vec2 p){vec2 d=(1.-abs(p))*uZ*.9;
return Body(min(min(d.x,d.y),.4)-uX*.08,uK,0.,p*uZ+vec2(uT*.1,-uT*.16)+uS,vec2(p.x*uZ.x*.7-uT*2.,p.y*uZ.y),1.,p.x*uZ.x*2.);}`,
  wedge: `Body shape(vec2 p){float x=(p.x+1.)*.5;
return Body(min(min((x-abs(p.y))*.45,1.-x)*uZ.x*1.8,.4)-uX*.08,uK,0.,p*uZ+vec2(-uT*.5,0.)+uS,vec2(x*uZ.x*1.5-uT*2.,p.y*3./max(x,.1)),1.,p.y/max(x,.05)*4.);}`
} as const

export type Shape = keyof typeof SHAPES

/** What it looks like there, light and opacity already multiplied. */
export const PAINTS: Record<LivingMaterial, string> = {
  fire: `vec4 paint(Body b){float wa=F(b.q*1.1+vec2(uT*.6,-uT*.5));float n=F(b.q*1.5+wa*1.9+vec2(0.,uT*.5));float n2=F(b.q*3.6+n*2.2-vec2(uT*.7,0.));
float e=b.edge+(n-.5)*.42+(n2-.5)*.12;float body=smoothstep(0.,.16,e);
float heat=clamp(e*.75+n*1.15+n2*.55-.42-b.burn*(1.45*(.5+.9*(1.-n))+.75*(1.-min(1.,b.r))),0.,1.)*body;heat=clamp(heat+b.core*.6*body,0.,1.);
float sm=body*smoothstep(.02,.4,b.burn)*smoothstep(1.,.5,b.burn)*(.25+.9*n)*.7;
vec3 deep=uC1*uC1;vec3 c=ramp4(heat,deep*.12,deep*.8,mix(uC1,uC2,.35),mix(uC2,vec3(1.),.62))*smoothstep(.02,.25,heat)*1.25;
return vec4(c+vec3(.09,.075,.07)*sm*(1.-heat),max(smoothstep(.05,.5,heat)*.8,sm*.55));}`,
  frost: `vec4 paint(Body b){float n=F(b.q*1.2);float n2=F(b.q*3.1+n);vec2 v=V(b.q*1.5+n*.7);vec2 v2=V(b.q*3.6+n);float live=1.-b.burn;
float e=b.edge+(n-.5)*.3;float body=smoothstep(0.,.1,e);float mist=body*(.10+.85*n*n+.75*pow(n2,3.));
float rim=smoothstep(.2,0.,abs(e-.06))*(.25+1.1*n2*n2)*(1.-smoothstep(.25,.7,b.burn));float ribs=(smoothstep(.05,0.,v.y)*.42+smoothstep(.09,0.,v2.y)*.26)*body*smoothstep(.36,.7,n2*.5+n*.5);
float glit=glint(b.q*1.5)*body*.9;float a=(mist+ribs)*live+rim*.5+b.core*.7+glit*live;
vec3 c=mix(uC1*uC1*.85,mix(uC2,vec3(1.),.5),clamp(a*1.1,0.,1.));return vec4(c*a,clamp(a*.42,0.,.6));}`,
  lightning: `vec4 paint(Body b){float j=floor(uT*17.);vec2 o=vec2(fract(j*.618)*8.,fract(j*.414)*8.);float n=F(b.q*1.3+o*.2);float e=b.edge+(n-.5)*.34;float body=smoothstep(0.,.14,e);float live=1.-b.burn;
float f=pow(ridge(b.q*.75+o),9.)*1.5+pow(ridge(b.q*1.7-o),9.)*.7;float flick=.65+.35*fract(j*.7548);
float a=body*f*flick*live+smoothstep(0.,.5,e)*(.05+.16*n)*live+b.core*.9;
vec3 c=mix(uC1,vec3(1.),clamp(f*body+b.core,0.,1.)*.85);return vec4(c*a,clamp(a*.35,0.,.55));}`,
  water: `vec4 paint(Body b){float n=F(b.q*1.2+vec2(uT*.25,0.));float n2=F(b.q*3.4+n*1.4-vec2(0.,uT*.6));float e=b.edge+(n-.5)*.24+(n2-.5)*.06;
float hold=smoothstep(b.burn*1.15-.22,b.burn*1.15,n*.8+n2*.35);float body=smoothstep(-.005,.04,e)*hold*(1.-smoothstep(.8,1.,b.burn));
float foam=body*(smoothstep(.17,.03,e)*smoothstep(.34,.6,n2+.14)+smoothstep(.62,.78,n2)*.35);foam=clamp(foam+b.core*.4*body,0.,1.);float ca=pow(ridge(b.q*1.5+vec2(uT*.35,uT*.2)+n2*.3),5.)*.8;float swell=.5+.5*sin(e*26.+uT*9.+n*9.);
vec3 c=mix(mix(uC1,uC2,.22),uC1*(uC1*.55+.25),clamp(e*1.3+n*.5-.1,0.,1.))+uC2*(ca*.34+smoothstep(.45,.8,n2)*.14+swell*swell*.13);float al=body*(.42+.34*n+.14*swell);return vec4(mix(c*al,mix(uC2,vec3(1.),.6),foam*.92),max(al,foam*.92));}`,
  holy: `vec4 paint(Body b){float n=F(b.q*.9-vec2(0.,uT*.35));float e=b.edge+(n-.5)*.16;float soft=smoothstep(0.,.62,e);float live=1.-b.burn;
float wob=F(vec2(b.th*1.2732395,uT*.25+uS));float rays=pow(.5+.5*sin(b.th*9.+wob*7.+uT*.7),3.)*smoothstep(1.,.15,b.r);
float rim=smoothstep(.16,0.,abs(e-.08))*.22;float glit=glint(b.q*1.2)*soft*1.1;
float a=(soft*(.30+.35*n)+rays*soft*.55+rim)*live+b.core*.8+glit*live;vec3 c=mix(uC1,mix(uC2,vec3(1.),.55),clamp(a*.95,0.,1.));return vec4(c*a,clamp(a*.24,0.,.4));}`,
  shadow: `vec4 paint(Body b){float wa=F(b.q*.8+vec2(uT*.25,uT*.18));float n=F(b.q*1.4+wa*2.2-vec2(0.,uT*.3));float n2=F(b.q*3.2+n*2.);float live=1.-b.burn;
float e=b.edge+(n-.5)*.5+(n2-.5)*.16-b.burn*.25;float body=smoothstep(0.,.2,e);float al=body*(.42+.62*n)*live;float veins=pow(ridge(b.q*1.1+wa*1.5+vec2(uT*.3,0.)),6.);
float rim=smoothstep(.2,.02,e)*body;vec3 lit=uC1*veins*.8+mix(uC1,uC2,.45)*(rim*.5+b.core*.7);return vec4(uC1*uC1*.10*al+lit*live*max(body,b.core),clamp(al*.88,0.,.86));}`,
  cloud: `vec4 paint(Body b){float wa=F(b.q*.7+vec2(uT*.12,-uT*.1));float n=F(b.q*1.3+wa*1.8+vec2(uT*.1,uT*.16));float n2=F(b.q*3.1+n*1.6-vec2(0.,uT*.3));float live=1.-b.burn;
float e=b.edge+(n-.5)*.5+(n2-.5)*.14;float body=smoothstep(0.,.24,e);float lobe=n*.62+n2*.38;float al=body*mix(.6,1.,smoothstep(.2,.7,lobe))*smoothstep(b.burn*.75-.1,b.burn*.75+.12,lobe)*.68*live;
vec2 v=V(b.q*1.3+vec2(0.,uT*.4));float bub=smoothstep(.05,0.,abs(v.x-.22))*smoothstep(.5,.62,wa)*min(1.,distance(uC1,vec3(dot(uC1,vec3(.333))))*3.);
vec3 c=mix(uC1*(uC1*.45+.22),mix(uC1,uC2,.42),smoothstep(.22,.78,lobe+(n2-.5)*.15));return vec4(c*al+uC2*(bub*.32+b.core*.4)*al,al);}`,
  force: `vec4 paint(Body b){float n=F(b.q*1.1+vec2(uT*.4,-uT*.3));float e=b.edge+(n-.5)*.05;float in1=step(0.,e);float live=1.-b.burn;
float rim=smoothstep(.055,0.,abs(e-.03));float glass=pow(1.-clamp(e*1.5,0.,1.),3.)*in1*.42;float rip=pow(.5+.5*sin(b.r*24.-uT*10.+n*4.),7.)*in1*.2;vec2 v=V(b.q*1.2);float web=smoothstep(.06,0.,v.y)*in1*(.12+.4*n*n);
float a=(rim*(.75+.4*n)+glass+rip+web)*live+b.core*.75;vec3 c=mix(uC1,mix(uC2,vec3(1.),.45),clamp(rim*.5+b.core,0.,1.));return vec4(c*a,clamp(a*.26,0.,.45));}`,
  wind: `vec4 paint(Body b){float n=F(vec2(b.w.x*.35+uS,b.w.y));float n2=F(vec2(b.w.x*.8+uS,b.w.y*3.));float live=1.-b.burn;float e=b.edge+(n-.5)*.34;float body=smoothstep(0.,.2,e);
float s=smoothstep(.46,.74,n)*.6+smoothstep(.54,.76,n2)*.55;float a=body*(s+.05)*live+b.core*.35;vec3 c=mix(uC1,vec3(1.),.35+.4*s);return vec4(c*a,clamp(a*.4,0.,.5));}`
}

/** What is left on the floor, and the circles drawn there. uX: how hot or how far drawn (0 to 1). */
export const FLOORS = {
  /** Charred ground with cracks still glowing. */
  scorch: `vec4 o(vec2 p){float r=length(p),th=atan(p.y,p.x);vec2 q=p*uZ+uS;float n=F(q),n2=F(q*3.);float e=.8+(n-.5)*.5+.07*sin(th*9.+uS+n*6.);float m=smoothstep(e,e-.45,r);
float cr=V(q*1.4+n*.6).y;float em=smoothstep(.09,0.,cr)*smoothstep(.78,.15,r)*uX*(.5+.7*F(q+uT*.3));return vec4(mix(uC1*uC1,uC1,.35)*em*1.35,m*(.36+.38*n2));}`,
  /** Rime: needles of ice and a glitter. */
  rime: `vec4 o(vec2 p){float r=length(p);vec2 q=p*uZ+uS;float n=F(q);float e=.86+(n-.5)*.55;float m=smoothstep(e,e-.4,r);vec2 v=V(q*1.7+n*1.2),v2=V(q*4.+n);
float g=glint(q*1.6)*.9;float s=m*(.26+.5*n+smoothstep(.09,0.,v.y)*.42*n+smoothstep(.11,0.,v2.y)*.14+g)*.62;return vec4(mix(uC1,vec3(1.),.45)*s,m*(.14+.26*n));}`,
  /** Wet ground: a dark sheen with moving light on it. */
  wet: `vec4 o(vec2 p){float r=length(p);vec2 q=p*uZ+uS;float n=F(q*.8);float e=.8+(n-.5)*.9;float m=smoothstep(e,e-.07,r);float rim=smoothstep(.05,0.,abs(r-e+.035));float ca=pow(ridge(q*1.3+vec2(uT*.15,uT*.1)),6.);
return vec4(uC1*uC1*.24*m+uC2*(ca*.16+rim*.14)*m,m*.42);}`,
  /** Ground that still shines. */
  halo: `vec4 o(vec2 p){float r=length(p);vec2 q=p*uZ+uS;float n=F(q-vec2(0.,uT*.2));float m=smoothstep(.95,.1,r+(n-.5)*.4);float g=glint(q*1.3);float a=m*(.16+.3*n*n+g)*uX;return vec4(uC1*a,a*.12);}`,
  /** A circle of signs that is drawn, turns and flares. */
  sigil: `vec4 o(vec2 p){float r=length(p),a=atan(p.y,p.x);float px=fwidth(r)*1.2;float l=smoothstep(.012+px,0.,abs(r-.9))+smoothstep(.008+px,0.,abs(r-.7))*.8+smoothstep(.007+px,0.,abs(r-.4))*.7;
float sec=6.2831853/14.;float aa=mod(a+uT*.5,sec);float id=floor((a+uT*.5)/sec);vec2 g=vec2((aa/sec-.5)*2.6,(r-.8)/.075);float hh=fract(sin(id*12.99+uS)*43758.5);
float gl=smoothstep(.18,.04,abs(g.x))*step(abs(g.y),.8)+smoothstep(.24,.05,abs(g.y-(hh*1.4-.7)-g.x*(hh-.5)*2.))*step(abs(g.x),.55);l+=gl*.9*step(abs(g.y),1.);
float tri=0.;for(int i=0;i<6;i++){float b=float(i)*1.0471976-uT*.35;tri+=smoothstep(.008+px,0.,abs(dot(p,vec2(cos(b),sin(b)))-.35))*step(r,.7);}l+=tri*.55;
l*=mix(smoothstep(0.,.12,uX*1.15-fract((a+3.14159)/6.2831853)),1.,step(1.,uX));float hz=exp(-pow((r-.8)*7.,2.))*.22+smoothstep(.9,0.,r)*.12;
float v=l*(.75+.35*F(p*3.+uT*.5))+hz*min(1.,uX);return vec4(mix(uC1,mix(uC2,vec3(1.),.4),clamp(l*.55,0.,.8))*v,v*.3);}`
} as const

export type FloorName = keyof typeof FLOORS
