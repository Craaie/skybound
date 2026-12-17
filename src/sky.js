import * as T from 'three'
import { randomSeed } from './geometry.js'
import { clamp, smooth, mix } from './flight.js'
import { shadowFunctions, shadowUniforms, sunSurface } from './sunlight.js'
import { river, way } from './route.js'

const solar = 'normalize(vec3(.244, .184, -1.))'
const fogCode = `
  vec3 ray = normalize(vHaze);
  float dist=length(vHaze);
  float haze=1.-exp(-.00142*max(dist-65.,0.)*clamp(1.0-.76*ray.y,.58,1.32));
  vec3 fogCol=mix(vec3(.341,.63,.866), vec3(.762,.88,.991),smoothstep(116.,1520.,dist));
  float glare=pow(max(0.,dot(ray,${solar})),8.);
  fogCol=mix(fogCol, vec3(1.,.875,.727), .48*glare);
  gl_FragColor.rgb=mix(gl_FragColor.rgb, fogCol, haze);
`
export function haze(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vHaze;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      vHaze = (vec4(mvPosition.xyz,0.) * viewMatrix).xyz;`,
      )
    Object.assign(shader.uniforms, shadowUniforms)
    shader.fragmentShader =
      'varying vec3 vHaze;\n' +
      shadowFunctions +
      shader.fragmentShader
        .replace('#include <opaque_fragment>', sunSurface + '\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', fogCode)
  }
  return material
}
export const landscapeMaterial = haze(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))

const vertexShader = `
varying vec3 vDir;
void main(){
 vDir=position;
 vec4 clip=projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
 gl_Position=clip.xyww;
}`
const skyGlobals = `
varying vec3 vDir;
uniform float time;
const vec3 sun = ${solar};
float hash(vec2 p) {
 vec3 p3=fract(p.xyx*.1031); p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p) {
 vec2 v=floor(p), u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(v),hash(v+vec2(1.,0.)),u.x),mix(hash(v+vec2(0.,1.)),hash(v+1.),u.x),u.y);
}
`
const skyFrag =
  skyGlobals +
  `
void main(){
 vec3 rd=normalize(vDir);
 float h=rd.y;
 vec3 c=mix(vec3(.995,.949,.826),vec3(.287,.707,.932),smoothstep(-.08,.22,h));
 c=mix(c,vec3(.058,.339,.704),smoothstep(.055,.514,h));
 vec2 uv=rd.xz/max(h+.1,.012)*vec2(1.15,3.8)+vec2(.004*time,0.);
 float cloud=noise2(uv)*.58+noise2(uv*2.15)*.27+noise2(uv*4.5)*.11+noise2(uv*7.9)*.04;
 c=mix(c,vec3(1.,.995,.93),smoothstep(.5,.91,cloud)*.32*smoothstep(-.05,.14,h));
 float r=distance(rd,sun);
 c=mix(c,vec3(1.,.818,.567),.68*exp(-r*r*9.5));
 c+=vec3(.27,.145,.096)*exp(-r*r*52.) + vec3(.23,.24,.29)*exp(-r*23.);
 c=mix(c,vec3(1.,1.,.982),1.-smoothstep(.027,.029,r));
 gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)/256.,1.);
}`
const beamsFrag =
  skyGlobals +
  `
uniform float power;
void main(){
 vec3 rd=normalize(vDir);
 vec2 p=rd.xy-sun.xy*rd.z/sun.z;
 float range=length(p);
 float a=atan(p.x,-p.y)+.006*sin(time*.45);
 float rays=noise2(vec2(a*17.,.12))*.70+noise2(vec2(a*53.,.2))*.3;
 float beam=smoothstep(.43,.88,rays)*smoothstep(-.9,-.35,a)*(1.-smoothstep(.23,.77,a));
 float glow=(.27*exp(-range*6.)+beam*.237*exp(-range*1.75)*smoothstep(.03,.16,range));
 gl_FragColor=vec4(1.,.896,.686,power*glow*smoothstep(.2,.8,-rd.z));
}`

// Paint soft billows into a reusable procedural atlas. Density comes from the
// union of overlapping cloud lobes, with a warm top and a cool self-shadow.
function billow(seed) {
  const rand = randomSeed(seed)
  const w = 384,
    h = 144,
    pixels = new Uint8Array(w * h * 4)
  const dens = new Float32Array(w * h)
  for (let i = 0; i < 129; i++) {
    const u = rand() * 2 - 1,
      center = 1 - Math.abs(u) ** 1.25
    const radius = (i < 22 ? 0.17 + rand() * 0.16 : 0.035 + rand() * 0.12) * (0.54 + center * 0.46)
    const x = (0.5 + u * 0.415) * w,
      y = h * (0.692 - rand() * 0.33 * center)
    const rx = radius * h * (1 + rand() * 0.95),
      ry = radius * h
    for (let b = Math.max(0, Math.floor(y - ry)); b < Math.min(h, y + ry); b++)
      for (let a = Math.max(0, Math.floor(x - rx)); a < Math.min(w, x + rx); a++) {
        const d = 1 - ((x - a) / rx) ** 2 - ((y - b) / ry) ** 2
        if (d > 0) dens[b * w + a] += d * d * 0.78
      }
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        j = 4 * i
      const base = 1 - smooth(0.2, 0.87, y / h)
      const lit = clamp(base * 0.88 + 0.31 * smooth(-0.2, 0.7, dens[i] - (dens[i - 5 * w + 3] || 0)), 0, 1)
      pixels[j] = mix(148, 255, lit)
      pixels[j + 1] = mix(192, 254, lit)
      pixels[j + 2] = mix(224, 241, lit)
      const edge = smooth(0, 0.1, x / w) * smooth(1, 0.9, x / w) * smooth(1, 0.76, y / h) * smooth(0, 0.06, y / h)
      pixels[j + 3] = 255 * edge * (1 - Math.exp(-7 * dens[i]))
    }
  const tex = new T.DataTexture(pixels, w, h)
  tex.colorSpace = T.SRGBColorSpace
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function softMap() {
  const w = 64,
    pixels = new Uint8Array(w * w * 4)
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 32, y - 32) / 32,
        off = (x + w * y) * 4
      pixels.set([255, 255, 255, 255 * (1 - smooth(0, 1, d)) ** 1.65], off)
    }
  const tex = new T.DataTexture(pixels, w, w)
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
export function atmosphere(scene) {
  const uniforms = { time: { value: 0 }, power: { value: 1 } }
  function dome(fragmentShader, overlay) {
    const mat = new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      depthTest: !overlay,
      transparent: overlay,
    })
    const m = new T.Mesh(new T.SphereGeometry(1, 32, 20), mat)
    m.frustumCulled = false
    m.renderOrder = overlay ? 5 : -5
    scene.add(m)
    return m
  }
  dome(skyFrag, false)
  dome(beamsFrag, true)
  const rng = randomSeed(976),
    group = new T.Group()
  const textures = Array.from({ length: 5 }, (_, i) => billow(3693 + i * 37))
  const spriteGeometry = new T.PlaneGeometry(1, 1)
  spriteGeometry.scale(1, -1, 1)
  const all = []
  function cloud(x, y, d, w, h, alpha = 0.95, back = false) {
    const mat = new T.MeshBasicMaterial({
      map: textures[Math.floor(rng() * 5)],
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      side: T.DoubleSide,
      toneMapped: false,
      forceSinglePass: true,
    })
    const m = new T.Mesh(spriteGeometry, mat)
    m.position.set(x, y, -d)
    m.scale.set(w, h, 1)
    m.renderOrder = -2
    all.push({ m, x, y, d, w, alpha, back, phase: rng() * 6 })
    group.add(m)
  }
  // Horizon cloud shelf, small ribbons of mist in front of the distant ridges.
  for (let i = 0; i < 44; i++) {
    const a = (2 * Math.PI * (i % 22)) / 22
    const r = 1250 + rng() * 280
    cloud(
      Math.cos(a) * r,
      (i < 22 ? -124 : 5) + rng() * 77,
      Math.sin(a) * r,
      690 + rng() * 590,
      195 + rng() * 177,
      0.81,
      true,
    )
  }
  for (let i = 0; i < 125; i++) {
    const s = -100 + rng() * 4410
    const side = i % 2 ? -1 : 1
    cloud(
      way(s) + side * (322 + rng() * 572),
      river(s) + 159 + rng() * 94,
      s,
      247 + rng() * 404,
      71 + rng() * 117,
      0.74,
    )
  }
  for (let i = 0; i < 42; i++) {
    const s = 805 + rng() * 3310
    cloud(
      way(s) + (rng() - 0.5) * 422,
      river(s) + 115 + rng() * 119,
      s,
      170 + rng() * 364,
      20 + rng() * 42,
      0.36 + rng() * 0.29,
    )
  }
  cloud(-614, 167, 951, 684, 222, 0.95)
  cloud(-249, 286, 1260, 435, 91, 0.58)
  cloud(728, 173, 1258, 829, 232, 0.94)
  cloud(615, 343, 1286, 623, 112, 0.78)
  cloud(-260, 8, 703, 491, 72, 0.71)
  cloud(170, -15, 726, 471, 93, 0.72)
  cloud(-416, 89, 931, 282, 59, 0.65)
  scene.add(group)
  return (time, cam, cave) => {
    uniforms.time.value = time
    uniforms.power.value = 1 - 0.96 * cave
    for (const { m, x, y, d, w, alpha, back, phase } of all) {
      if (back) {
        m.position.set(cam.position.x + x, cam.position.y + y, cam.position.z - d)
        m.rotation.y = Math.atan2(-x, d)
        continue
      }
      const dist = d + cam.position.z
      m.visible = dist > -w * 0.6 && dist < 1850
      if (!m.visible) continue
      m.position.x = x + Math.sin(time * 0.057 + phase) * 18
      m.material.opacity =
        alpha * smooth(50, 273, m.position.distanceTo(cam.position)) * (1 - smooth(1270, 1840, dist))
      m.quaternion.copy(cam.quaternion)
    }
  }
}
