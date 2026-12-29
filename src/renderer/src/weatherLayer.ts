import { Geometry, GlProgram, Mesh, Shader, Texture, UniformGroup, type TextureSource } from 'pixi.js'
import type { Weather } from '../../shared/places'
import type { RGB } from '../../shared/mapLight'
import type { Building } from '../../shared/roofs'
import { CELL, MARGIN } from './mapSize'

/**
 * Rain, snow and mist over the open parts of a battlemap, seen from above: rings where drops land, streaks and flakes
 * in the air, banks of mist drifting by. One program paints it all, so it costs next to nothing. Rooms stay dry.
 */

const VERT = `#version 300 es
in vec2 aPosition;out vec2 vUV;
uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;
void main(){vUV=aPosition;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vUV;out vec4 finalColor;
uniform sampler2D uMask;uniform sampler2D uFog;
uniform vec2 uGrid;uniform float uT;uniform float uRain;uniform float uSnow;uniform float uMist;uniform float uDrive;uniform float uSand;uniform float uAir;uniform float uFogOn;uniform float uMaskOn;uniform vec3 uTint;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 p){return n(p)*.5+n(p*2.1+7.)*.3+n(p*4.3+3.)*.2;}
float rings(vec2 p,float size,float s){vec2 c=floor(p/size);float o=h(c+s);float t=uT*1.5+o*7.;float k=fract(t);vec2 r=vec2(h(c+floor(t)+s),h(c.yx+floor(t)*1.7+s));
float d=length(p-(c+.25+r*.5)*size);float R=k*size*.24;return smoothstep(.035,0.,abs(d-R))*(1.-k)*step(h(c*1.3+floor(t)),.75);}
float streaks(vec2 p,float s,float speed){vec2 q=vec2(p.x*.96-p.y*.28,p.x*.28+p.y*.96);q.y-=uT*speed;vec2 z=vec2(.34,1.9);float col=floor(q.x/z.x);q.y+=h(vec2(col,s))*9.;vec2 c=vec2(col,floor(q.y/z.y));
vec2 f=vec2(q.x-(col+.2+.6*h(c+s))*z.x,fract(q.y/z.y));return smoothstep(.022,0.,abs(f.x))*smoothstep(0.,.3,f.y)*smoothstep(.42,.3,f.y)*step(h(c+s*2.),.62);}
float flakes(vec2 p,float size,float s){p+=vec2(uT*.35+sin(uT*.6+s)*.3,uT*.55+s*3.);vec2 c=floor(p/size);vec2 r=vec2(h(c+s),h(c.yx+s*1.7));vec2 a=(c+.2+.6*r)*size+vec2(sin(uT*1.1+r.x*6.),cos(uT*.8+r.y*6.))*size*.14;
return smoothstep(size*.13,size*.03,length(p-a))*step(r.x,.8);}
float driven(vec2 p,float s){float a=.16;vec2 q=vec2(p.x*cos(a)+p.y*sin(a),p.y*cos(a)-p.x*sin(a));float w=n(vec2(q.x*.3-uT*1.1+s,q.y*.45));float l=n(vec2(q.x*.8-uT*(9.+s),q.y*7.+s*5.));float g=h(floor(vec2(q.x*9.-uT*70.,q.y*11.+s*3.)));
return smoothstep(.5,.92,l)*(.35+w)+step(.965,g)*w*.9;}
void main(){vec2 p=vUV*uGrid;float open=uMaskOn>.5?texture(uMask,vUV).a:1.;if(uFogOn>.5)open*=1.-texture(uFog,vUV).a;if(open<.01)discard;
vec3 c=vec3(0.);float a=0.;
if(uAir<.5){float r=(rings(p,.62,1.)+rings(p+.31,.8,5.))*uRain;a=clamp(r*.5,0.,.6);c=vec3(.86,.93,1.);}
else{float r=0.;float s=0.;if(uAir<1.5){r=(streaks(p,1.,13.)+streaks(p*1.35+3.,4.,17.)*.7)*uRain;s=(flakes(p,.75,1.)+flakes(p*1.3,.75,6.)*.8+flakes(p*.7,.8,11.)*.9)*uSnow;}
float d=uAir<1.5?(driven(p,1.)+driven(p*1.4+5.,4.)*.7)*uDrive:0.;float m=smoothstep(.32,.78,cloud(p*.16-vec2(uT*.55*step(.05,uDrive),0.)+vec2(uT*.035,uT*.012)+cloud(p*.09-uT*.01)*1.2))*uMist*(uAir>1.5?1.:.2);
a=clamp(r*.34+s*.85+m*.5+d*.55,0.,.92);c=mix(vec3(.82,.88,.97),vec3(1.),clamp(s+d,0.,1.));c=mix(c,vec3(.86,.89,.92),clamp(m*2.,0.,1.));c=mix(c,mix(vec3(.82,.63,.38),vec3(.95,.82,.58),clamp(d,0.,1.)),uSand);}
a*=open;finalColor=vec4(c*uTint*a,a);}`

interface Uniforms {
  uGrid: Float32Array
  uT: number
  uRain: number
  uSnow: number
  uMist: number
  uDrive: number
  uSand: number
  uAir: number
  uFogOn: number
  uMaskOn: number
  uTint: Float32Array
}

/** Rain, snow, mist and what the wind drives along, for each weather; sand: how much of it is sand. */
type Amount = [rain: number, snow: number, mist: number, drive?: number, sand?: number]
const NONE = [0, 0, 0, 0, 0]
const AMOUNT: Partial<Record<Weather, Amount>> = {
  'light rain': [0.6, 0, 0.08],
  'heavy rain': [1.15, 0, 0.2],
  storm: [1.35, 0, 0.25],
  snow: [0, 1, 0.12],
  blizzard: [0, 1.25, 0.8, 1],
  sandstorm: [0, 0, 0.95, 1, 1],
  fog: [0, 0, 1]
}

export class WeatherLayer {
  /** What lands: under the tokens. What falls: over everyone. */
  readonly ground: Mesh<Geometry, Shader>
  readonly air: Mesh<Geometry, Shader>
  /** Banks of mist: over walls and roofs, under the tokens, so that everyone can still be made out. */
  readonly mist: Mesh<Geometry, Shader>
  private u: Uniforms[] = []
  private want = [...NONE]
  private now = [...NONE]
  private strength = 1
  private mask: Texture | null = null
  private maskKey = ''

  constructor() {
    const one = (air: number): Mesh<Geometry, Shader> => {
      const group = new UniformGroup({
        uGrid: { value: new Float32Array([1, 1]), type: 'vec2<f32>' },
        uT: { value: 0, type: 'f32' },
        uRain: { value: 0, type: 'f32' },
        uSnow: { value: 0, type: 'f32' },
        uMist: { value: 0, type: 'f32' },
        uDrive: { value: 0, type: 'f32' },
        uSand: { value: 0, type: 'f32' },
        uAir: { value: air, type: 'f32' },
        uFogOn: { value: 0, type: 'f32' },
        uMaskOn: { value: 0, type: 'f32' },
        uTint: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' }
      })
      this.u.push(group.uniforms as unknown as Uniforms)
      const geometry = new Geometry({ attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] })
      const mesh = new Mesh({ geometry, shader: new Shader({ glProgram: GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'map-weather' }), resources: { u: group, uMask: Texture.WHITE.source, uFog: Texture.WHITE.source } }) })
      mesh.visible = false
      mesh.position.set(MARGIN, MARGIN)
      return mesh
    }
    this.ground = one(0)
    this.air = one(1)
    this.mist = one(2)
  }

  /** `strength`: 0 with the animations off. */
  setStrength(k: number): void {
    this.strength = k
  }

  /** `dry`: houses that lie open, where no rain falls. */
  update(grid: { cols: number; rows: number }, weather: Weather | undefined, dry: Building[], sky: RGB, fresh: boolean): void {
    this.want = NONE.map((_, i) => (weather && AMOUNT[weather]?.[i]) || 0)
    if (fresh) this.now = [...this.want]
    for (const m of [this.ground, this.air, this.mist]) m.scale.set(grid.cols * CELL, grid.rows * CELL)
    for (const u of this.u) {
      u.uGrid[0] = grid.cols
      u.uGrid[1] = grid.rows
      for (let i = 0; i < 3; i++) u.uTint[i] = 0.3 + sky[i] * 0.45 + ((sky[0] + sky[1] + sky[2]) / 3) * 0.25
      u.uMaskOn = dry.length ? 1 : 0
    }
    const key = JSON.stringify([grid.cols, grid.rows, dry.map((b) => [b.id, b.size])])
    if (key === this.maskKey) return
    this.maskKey = key
    const c = document.createElement('canvas')
    c.width = grid.cols * 4
    c.height = grid.rows * 4
    const x = c.getContext('2d')!
    x.fillStyle = '#fff'
    x.fillRect(0, 0, c.width, c.height)
    for (const b of dry) for (let k = 0; k < b.mask.length; k++) if (b.mask[k]) x.clearRect(k % c.width, Math.floor(k / c.width), 1, 1)
    const next = Texture.from(c)
    for (const m of [this.ground, this.air, this.mist]) m.shader!.resources.uMask = next.source
    this.mask?.destroy(true)
    this.mask = next
  }

  fog(source: TextureSource | null): void {
    for (const u of this.u) u.uFogOn = source ? 1 : 0
    for (const m of [this.ground, this.air, this.mist]) m.shader!.resources.uFog = source ?? Texture.WHITE.source
  }

  /** Not in a picture for the GM. */
  view(on: boolean): void {
    this.ground.renderable = this.air.renderable = this.mist.renderable = on
  }

  hide(): void {
    this.ground.visible = this.air.visible = this.mist.visible = false
    this.want = [...NONE]
    this.now = [...NONE]
  }

  animate(dtMs: number): void {
    const k = 1 - Math.exp(-dtMs / 1200)
    for (let i = 0; i < NONE.length; i++) this.now[i] += (this.want[i] - this.now[i]) * k
    const [rain, snow, mist, drive] = this.now.map((v) => v * this.strength)
    for (const u of this.u) {
      u.uT = (u.uT + dtMs / 1000) % 3600
      u.uRain = rain
      u.uSnow = snow
      u.uMist = mist
      u.uDrive = drive
      u.uSand = this.now[4]
    }
    this.ground.visible = rain > 0.01
    this.air.visible = rain + snow + drive > 0.01 || mist > 0.3
    this.mist.visible = mist > 0.01
  }
}
