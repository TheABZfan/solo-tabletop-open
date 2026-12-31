import * as THREE from 'three'
import type { DiceLook } from '../../shared/diceLook'

/**
 * Dice with a ball of liquid inside. The shader looks through the clear shell along the bent line of sight and gathers
 * what is in the ball: the liquid up to its level, metallic swirls, flakes and bubbles. This class moves the liquid: it
 * lags behind the die's turning, sloshes when the die is knocked, and comes to rest by itself. It never touches the roll.
 */

export const LIQUID_HEAD = /* glsl */ `
uniform vec3 uMid, uUp, uDeep;
uniform mat3 uTurn;
uniform float uCore, uShell, uLevel, uCloud, uSwirl, uFlakes, uBubbles, uStir, uFlow;
varying vec3 vWorld;
float fb2(vec3 p){ return vn(p)*.66+vn(p*2.3+5.)*.34; }
/* The colour (already weighed) and how much it covers, for a line of sight in a ball of radius 1. */
vec4 liquidIn(vec3 ro, vec3 rd){
  float b=dot(ro,rd), d=b*b-dot(ro,ro)+1.;
  if(d<=0.) return vec4(0.);
  d=sqrt(d);
  float t0=max(-b-d,0.), t1=-b+d;
  if(t1<=t0) return vec4(0.);
  vec3 lamp=normalize(vec3(-.42,.82,.42)), rp=uTurn*rd, sum=vec3(0.), lastF=vec3(99.), lastB=vec3(99.);
  vec3 e=normalize(ro+rd*t0);
  float clear=1., s0=dot(ro,uUp)-uLevel, s1=dot(rd,uUp), tp=abs(s1)<1e-4?1e4:-s0/s1;
  if(uStir>.01){ vec3 at=ro+rd*clamp(tp,t0,t1); s0+=uStir*.05*sin(dot(at,vec3(8.,2.,6.))+uFlow*7.); tp=abs(s1)<1e-4?1e4:-s0/s1; }
  /* Only the wet part of the line; from above, the surface shines. */
  if(s0+s1*t0>0.){
    if(s1<0.&&tp<t1){ t0=tp; sum=mix(uSecond,vec3(1.),.45)*(.14+.5*pow(1.-abs(s1),4.)); clear=.86; } else t0=t1;
  } else if(s1>0.) t1=min(t1,tp);
  const int N=20;
  float ds=(t1-t0)/float(N);
  for(int i=0;i<N;i++){
    if(ds<=0.) break;
    vec3 q=ro+rd*(t0+(float(i)+.5)*ds);
    float over=dot(q,uUp)-uLevel;
    vec3 p=uTurn*q;
    vec3 w=p*1.5+vec3(vn(p*1.7+uFlow*.21),vn(p*1.7+9.-uFlow*.17),vn(p*1.7+21.+uFlow*.13))*2.2;
    float n=fb2(w), m=vn(w*1.55+31.);
    float vein=pow(1.-abs(2.*m-1.),7.);
    float sheen=.3+1.5*pow(.5+.5*sin(n*17.+dot(q,vec3(3.,5.,2.))+uFlow*.6),3.);
    float lit=.42+.75*pow(clamp(dot(q,lamp)*.5+.5,0.,1.),1.4);
    vec3 c=mix(uDeep,uSecond,smoothstep(.3,.68,n))*lit;
    c+=uSecond*smoothstep(-.14,0.,over)*.35;
    float metal=vein*uSwirl;
    c=mix(c,uAccent*sheen*lit*1.35,clamp(metal*1.3,0.,.95));
    float a=1.-exp(-ds*(mix(.7,7.,uCloud)*(.55+n*.9)+metal*7.));
    sum+=c*a*clear; clear*=1.-a;
    if(uFlakes>0.){
      vec3 s=p*6.5, id=floor(s);
      if(id!=lastF){ lastF=id; vec3 h=h3(id+3.); vec3 at=id+.5+(h-.5)*.55, to=at-s; to-=rp*dot(to,rp);
        if(h.x<uFlakes&&length(at)<6.2&&dot(at/6.5*uTurn,uUp)<uLevel){
          float f=smoothstep(.2,.1,length(to)*(1.+h.z)), g=pow(.5+.5*sin(h.y*50.+uFlow*1.7+dot(h-.5,rp)*22.),5.);
          sum+=clear*f*uAccent*(.25+2.6*g); clear*=1.-f*.75; } } }
    if(uBubbles>0.){
      vec3 s=(q-uUp*uFlow*.55)*4.2+17., id=floor(s);
      if(id!=lastB){ lastB=id; vec3 h=h3(id+11.); vec3 at=id+.5+(h-.5)*.4, to=at-s; to-=rd*dot(to,rd);
        if(h.y<uBubbles*.7&&length(ro+rd*dot(-ro,rd))<.96){
          float r=.1+.17*h.z, l=length(to)/r, ring=smoothstep(1.,.88,l)*smoothstep(.45,.95,l), dot1=smoothstep(.35,.1,length(to/r-vec3(-.35,.4,0.)*-1.));
          sum+=clear*(ring*.55+dot1*.8)*mix(uSecond,vec3(1.),.65); clear*=1.-ring*.3; } }
      float foam=smoothstep(.07,.0,-over)*uBubbles*step(.42,vn(q*13.+uFlow));
      sum+=clear*foam*.5*mix(uSecond,vec3(1.),.6); clear*=1.-foam*.5; }
    if(clear<.02) break;
  }
  /* The ball's own glass: a bright rim and the lamp's reflection. */
  float rim=pow(1.-clamp(-dot(e,rd),0.,1.),4.);
  sum+=mix(uSecond,vec3(1.),.6)*rim*.35+vec3(1.)*pow(max(dot(reflect(rd,e),lamp),0.),90.)*.8;
  sum=max(mix(vec3(dot(sum,vec3(.3,.55,.15))),sum,1.3),0.);
  return vec4(sum,clamp(1.-clear+rim*.3,0.,1.));
}
`

const V = (): THREE.Vector3 => new THREE.Vector3()
const G = 981

export class Liquid {
  readonly u = {
    uMid: { value: V() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uTurn: { value: new THREE.Matrix3() }, uDeep: { value: new THREE.Color() },
    uCore: { value: 0 }, uShell: { value: 0.3 }, uLevel: { value: 1.2 }, uCloud: { value: 0.5 }, uSwirl: { value: 0 }, uFlakes: { value: 0 }, uBubbles: { value: 0 },
    uStir: { value: 0 }, uFlow: { value: 0 }
  }
  private thick = 0.4
  private moves = true
  private last = -1
  private readonly pos = V()
  private readonly vel = V()
  private readonly tilt = V()
  private readonly spin = V()
  private readonly die = new THREE.Quaternion()
  private readonly turn = new THREE.Quaternion()

  /** `room`: how far the middle of the die is from its nearest side. */
  constructor(private readonly room: number) {
    // Every die starts with its liquid somewhere else.
    this.u.uFlow.value = Math.random() * 40
    this.turn.random()
  }

  set(l: DiceLook): void {
    const c = l.core
    this.u.uCore.value = c ? this.room * c.size : 0
    if (!c) return
    this.thick = c.thick
    this.moves = l.moves
    this.u.uDeep.value.set(c.deep)
    this.u.uShell.value = 1 - c.clear
    this.u.uLevel.value = c.fill >= 0.99 ? 1.2 : c.fill * 2 - 1
    this.u.uCloud.value = c.cloud
    this.u.uSwirl.value = c.swirl
    this.u.uFlakes.value = c.flakes
    this.u.uBubbles.value = c.bubbles
  }

  /** Follow the die to where it is now. */
  step(g: THREE.Object3D, now: number): void {
    const { uMid, uUp, uTurn, uStir, uFlow } = this.u
    if (!uCore(this)) return
    uMid.value.copy(g.position)
    const dt = Math.min(0.05, now - this.last)
    const fresh = this.last < 0 || dt <= 0 || g.position.distanceTo(this.pos) > 9
    this.last = now
    if (!fresh) {
      const vel = g.position.clone().sub(this.pos).divideScalar(dt)
      const push = vel.clone().sub(this.vel).divideScalar(dt).clampLength(0, 4 * G)
      this.vel.copy(vel)
      const by = g.quaternion.clone().multiply(this.die.clone().invert())
      if (by.w < 0) by.set(-by.x, -by.y, -by.z, -by.w)
      const omega = new THREE.Vector3(by.x, by.y, by.z).multiplyScalar(2 / dt).clampLength(0, 60)
      // The knocks count double: a true slosh would be over before it is seen.
      const want = push.clone().multiplyScalar(2)
      want.y += G
      if (want.length() > G * 0.2) {
        const pull = want.normalize().sub(uUp.value).multiplyScalar(95)
        this.tilt.addScaledVector(pull, dt).multiplyScalar(Math.exp(-dt * (0.7 + this.thick * 9)))
      }
      uUp.value.addScaledVector(this.tilt, dt).normalize()
      uStir.value = Math.min(1.5, uStir.value + (push.length() / G) * dt * 3 + omega.length() * dt * 0.12) * Math.exp(-dt * (0.9 + this.thick * 2.5))
      if (this.moves) omega.addScaledVector(uUp.value, 0.35 * (1.1 - this.thick))
      this.spin.lerp(omega, 1 - Math.exp(-dt * (0.8 + this.thick * 8)))
      const a = this.spin.length() * dt
      if (a > 1e-6) this.turn.premultiply(new THREE.Quaternion().setFromAxisAngle(this.spin.clone().normalize(), a))
      uFlow.value += dt * ((this.moves ? 0.5 : 0) + uStir.value * 2) * (1.15 - this.thick * 0.8)
    } else this.vel.set(0, 0, 0)
    this.pos.copy(g.position)
    this.die.copy(g.quaternion)
    uTurn.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(this.turn.clone().invert()))
  }
}
const uCore = (l: Liquid): number => l.u.uCore.value
