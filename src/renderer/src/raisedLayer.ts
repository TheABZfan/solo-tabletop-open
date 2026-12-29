import { Container, Geometry, GlProgram, Mesh, Rectangle, Shader, State, Texture, UniformGroup, type Renderer, type TextureSource } from 'pixi.js'
import type { SceneView, Shape } from '../../shared/scene'
import { SIDES, STRIDE, isLifted, raiseMap, standsAs, type Mesh3 } from '../../shared/raise'
import { CELL, MARGIN } from './mapSize'
import { drawShapes } from './mapDraw'
import { sideSheet } from './sideSheet'

/**
 * Walls, doors, furniture and trees standing up from the battlemap (shared/raise.ts makes their shapes). The camera
 * looks straight down on the middle of the view: the floor stays exactly where the flat map has it, and what stands
 * leans outwards, more so the further from the middle, as it does for someone standing over a real table.
 *
 * Drawn with depth in the same picture as everything else, over the floor, the fog and what lies on the floor, and
 * under the tokens. Fog and light are read from their own pictures at the foot of each thing, so what the party
 * hasn't seen never rises either.
 */

const VERT = `#version 300 es
precision highp float;
in vec3 aPos;in vec2 aPic;in vec2 aIn;in vec3 aSee;in vec2 aMat;in vec2 aN;in vec3 aCrop;in vec3 aTint;
uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;
uniform vec4 uCam;uniform float uBase;uniform float uGrow;
out vec2 vPic;out vec2 vIn;out vec3 vSee;flat out float vMat;out float vShade;out vec2 vN;out vec3 vCrop;out float vZ;out vec3 vPos;flat out vec3 vTint;
void main(){vTint=aTint;vPos=aPos;vPic=aPic;vIn=aIn;vSee=aSee;vMat=aMat.x;vShade=aMat.y;vN=aN;vCrop=aCrop;vZ=aPos.z;
float w=1.-aPos.z*uGrow/uCam.z;float d=w-uBase/uCam.z;vec2 p=uCam.xy+(aPos.xy-uCam.xy)/w;
vec2 c=(uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(p*${CELL}.+${MARGIN}.,1.)).xy;
gl_Position=vec4(c*w,(d-1.)*w,w);}`

/**
 * The light picture holds half of the light there is, so lamps can add up past full. Where they do, the colour stays
 * (a torch makes snow golden, not white or green).
 */
export const SOFT = 'vec3 soft(vec3 t){vec3 l=t*2.;return mix(min(l,vec3(1.)),l/max(1.,max(l.r,max(l.g,l.b))),.55);}'

const FRAG = `#version 300 es
precision highp float;
in vec2 vPic;in vec2 vIn;in vec3 vSee;flat in float vMat;in float vShade;in vec2 vN;in vec3 vCrop;in float vZ;in vec3 vPos;flat in vec3 vTint;out vec4 finalColor;
uniform sampler2D uPic;uniform sampler2D uSides;uniform sampler2D uFog;uniform sampler2D uLight;
uniform vec2 uGrid;uniform float uFogOn;uniform float uLightOn;uniform vec3 uTop;uniform vec3 uSun;uniform float uAlpha;
float fogAt(vec2 p){return texture(uFog,p/uGrid).a;}
vec3 lightAt(vec2 p){return texture(uLight,p/uGrid).rgb;}
${SOFT}
void main(){
if(vCrop.z>0.&&length(vCrop.xy)>vCrop.z)discard;
float fog=0.;vec2 a=vec2(vSee.z,0.);
if(uFogOn>.5){fog=fogAt(vSee.xy);if(vSee.z>0.)fog=min(fog,min(min(fogAt(vSee.xy+a),fogAt(vSee.xy-a)),min(fogAt(vSee.xy+a.yx),fogAt(vSee.xy-a.yx))));if(fog>.97)discard;}
vec3 c;float al=1.;vec2 slope=vec2(0.);
if(vMat<-.5){vec4 t=texture(uPic,vPic/uGrid);
#ifdef SOLID
c=t.rgb;
#else
al=clamp((t.a-.5)/max(fwidth(t.a),.02)+.5,0.,1.);if(al<.02)discard;
vec4 i=texture(uPic,vIn/uGrid);c=i.a>.3?i.rgb/i.a:t.rgb/max(t.a,.01);
#endif
c*=vShade;}
else{vec2 uv=vPic;
#ifdef ROOF
if(dot(vN,vN)<.5){vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));if(n.z<0.)n=-n;slope=n.xy;if(n.z<.985)uv=vec2(abs(n.x)>abs(n.y)?vPos.y:vPos.x,vIn.x*.9);}
#endif
vec2 q=vec2((vMat+clamp(fract(uv.x*.8),.006,.994))/${SIDES.length}.,1.-clamp(uv.y-floor(max(0.,uv.y-.0001)),.006,.994));
c=textureGrad(uSides,q,dFdx(uv*vec2(.8/${SIDES.length}.,1.)),dFdy(uv*vec2(.8/${SIDES.length}.,1.))).rgb;if(vTint.x>=0.)c=dot(c,vec3(.3333))*vTint;c*=vShade;}
vec3 l=vec3(1.);bool up=dot(vN,vN)<.5;
if(uLightOn>.5){l=lightAt(vSee.xy);if(vSee.z>0.)l=max(l,max(max(lightAt(vSee.xy+a),lightAt(vSee.xy-a)),max(lightAt(vSee.xy+a.yx),lightAt(vSee.xy-a.yx))));l=soft(l);if(up)l=max(uTop,l*.92);}
if(!up)l*=(1.+uSun.z*dot(vN,uSun.xy))*mix(.55,1.04,smoothstep(0.,1.1,vZ));

#ifdef ROOF
l=uTop*(up?.94+dot(slope,uSun.xy)*uSun.z*2.6:(1.+uSun.z*1.6*dot(vN,uSun.xy))*.8);
#endif
c=mix(c*l,vec3(.035,.027,.02),fog);al*=uAlpha;finalColor=vec4(c*al,al);}`

/** What a mesh is: rock with the ground's own picture on top, a roof, or anything else. */
type Sort = 'SOLID' | 'ROOF' | 'PLAIN'
const programs = new Map<Sort, GlProgram>()
function program(sort: Sort): GlProgram {
  let p = programs.get(sort)
  if (!p) programs.set(sort, (p = GlProgram.from({ vertex: VERT, fragment: FRAG.replace('precision highp float;', `precision highp float;\n#define ${sort}`), name: `raised-${sort}` })))
  return p
}

let sides: Texture | null = null
const sideTexture = (): Texture => {
  if (!sides) {
    sides = Texture.from(sideSheet())
    sides.source.autoGenerateMipmaps = true
    sides.source.scaleMode = 'linear'
  }
  return sides
}

/** Where the camera hangs over the map: the point it looks at and its height, in squares. */
export interface Camera {
  x: number
  y: number
  h: number
}

/** The light on this floor: its picture (null: no light layer), what falls on the tops of walls, and where the sun stands. */
export interface LightRead {
  source: TextureSource | null
  top: [number, number, number]
  /** Direction towards the sun or the moon, and how strongly it shades the sides. */
  sun: [number, number, number]
}

export const PLAIN_LIGHT: LightRead = { source: null, top: [1, 1, 1], sun: [-0.62, -0.78, 0.2] }

interface Uniforms {
  uCam: Float32Array
  uBase: number
  uGrow: number
  uGrid: Float32Array
  uFogOn: number
  uLightOn: number
  uTop: Float32Array
  uSun: Float32Array
  uAlpha: number
}

const depthState = (): State => {
  const s = State.for2d()
  s.depthTest = true
  s.depthMask = true
  return s
}

const BYTES = 4
/** One mesh of the raised map, or a roof. */
export class RaisedPart {
  readonly mesh: Mesh<Geometry, Shader>
  private group: UniformGroup
  readonly u: Uniforms

  constructor(m: Mesh3, pic: Texture, grid: { cols: number; rows: number }, sort: Sort = 'PLAIN') {
    const buffer = new Float32Array(m.v)
    const at = (format: 'float32x2' | 'float32x3', offset: number): { buffer: Float32Array; format: 'float32x2' | 'float32x3'; stride: number; offset: number } => ({ buffer, format, stride: STRIDE * BYTES, offset: offset * BYTES })
    const geometry = new Geometry({
      attributes: { aPos: at('float32x3', 0), aPic: at('float32x2', 3), aIn: at('float32x2', 5), aSee: at('float32x3', 7), aMat: at('float32x2', 10), aN: at('float32x2', 12), aCrop: at('float32x3', 14), aTint: at('float32x3', 17) },
      indexBuffer: new Uint32Array(m.i)
    })
    this.group = new UniformGroup({
      uCam: { value: new Float32Array([0, 0, 20, 0]), type: 'vec4<f32>' },
      uBase: { value: 0, type: 'f32' },
      uGrow: { value: 1, type: 'f32' },
      uGrid: { value: new Float32Array([grid.cols, grid.rows]), type: 'vec2<f32>' },
      uFogOn: { value: 0, type: 'f32' },
      uLightOn: { value: 0, type: 'f32' },
      uTop: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uSun: { value: new Float32Array(PLAIN_LIGHT.sun), type: 'vec3<f32>' },
      uAlpha: { value: 1, type: 'f32' }
    })
    this.u = this.group.uniforms as unknown as Uniforms
    const s = sideTexture().source
    const none = Texture.EMPTY.source
    const shader = new Shader({ glProgram: program(sort), resources: { u: this.group, uPic: pic.source, uSides: s, uFog: none, uLight: none } })
    this.mesh = new Mesh({ geometry, shader, state: depthState() })
  }

  camera(c: Camera): void {
    this.u.uCam[0] = c.x
    this.u.uCam[1] = c.y
    this.u.uCam[2] = c.h
  }

  fog(source: TextureSource | null): void {
    this.u.uFogOn = source ? 1 : 0
    this.mesh.shader!.resources.uFog = source ?? Texture.EMPTY.source
  }

  light(l: LightRead): void {
    this.u.uLightOn = l.source ? 1 : 0
    this.u.uTop.set(l.top)
    this.u.uSun.set(l.sun)
    this.mesh.shader!.resources.uLight = l.source ?? Texture.EMPTY.source
  }

  destroy(): void {
    const { geometry, shader } = this.mesh
    this.mesh.destroy()
    shader?.destroy()
    geometry.destroy(true)
  }
}

/** Pixels a square in the pictures of the tops. */
const picRes = (grid: { cols: number; rows: number }): number => Math.max(12, Math.min(96, Math.floor(4096 / Math.max(grid.cols, grid.rows))))

/** Everything that stands on one floor. */
export class RaisedLayer {
  readonly view = new Container()
  private parts: RaisedPart[] = []
  private pics: Texture[] = []
  private key = ''
  private cam: Camera = { x: 0, y: 0, h: 20 }
  private fogSource: TextureSource | null = null
  private lit: LightRead = PLAIN_LIGHT
  private base = 0

  clear(): void {
    this.view.removeChildren()
    for (const p of this.parts) p.destroy()
    for (const t of this.pics) t.destroy(true)
    this.parts = []
    this.pics = []
    this.key = ''
  }

  /** Build the floor's walls and furniture; nothing happens while the map stays the same. `ground`: its painted ground. */
  show(renderer: Renderer, scene: Pick<SceneView, 'grid' | 'map' | 'background'>, key: string, ground: Texture | null): void {
    if (key === this.key) return
    this.clear()
    this.key = key
    const { grid } = scene
    const raised = raiseMap(scene)
    const picture = (shapes: Shape[]): Texture => {
      const c = new Container()
      drawShapes(shapes, c, scene.background)
      const t = renderer.generateTexture({ target: c, frame: new Rectangle(MARGIN, MARGIN, grid.cols * CELL, grid.rows * CELL), resolution: picRes(grid) / CELL, antialias: true })
      c.destroy({ children: true })
      this.pics.push(t)
      return t
    }
    const add = (m: Mesh3, pic: () => Texture, sort: Sort = 'PLAIN'): void => {
      if (!m.i.length) return
      const p = new RaisedPart(m, pic(), grid, sort)
      this.parts.push(p)
      this.view.addChild(p.mesh)
    }
    if (ground) add(raised.rock, () => ground, 'SOLID')
    add(raised.walls, () => picture(scene.map.filter((sh) => standsAs(sh) === 'wall')))
    add(raised.things, () => picture(scene.map.filter((sh) => standsAs(sh) === 'thing')))
    add(raised.crowns, () => picture(scene.map.filter(isLifted)))
    this.camera(this.cam)
    this.fog(this.fogSource)
    this.light(this.lit)
    this.setBase(this.base)
  }

  /** How far this floor lies under the one they look at, in squares: what stands there is behind what stands here (its squares stay in line with theirs). */
  setBase(z: number): void {
    this.base = z
    for (const p of this.parts) p.u.uBase = z
  }

  camera(c: Camera): void {
    this.cam = c
    for (const p of this.parts) p.camera(c)
  }

  fog(source: TextureSource | null): void {
    this.fogSource = source
    for (const p of this.parts) p.fog(source)
  }

  light(l: LightRead): void {
    this.lit = l
    for (const p of this.parts) p.light(l)
  }
}
