import * as T from 'three'
import { vec, randomSeed, Facets, UP, irregular, ring, tint } from './geometry.js'
import { river, stream, breadth, waterfalls, wall, caveLight } from './route.js'
import { smooth } from './flight.js'
import { shadowUniforms, shadowFunctions } from './sunlight.js'
import { landscapeMaterial, softMap } from './sky.js'

const vert = `
varying vec3 vPos;
varying vec3 vMeta;
varying vec2 st;
attribute vec3 meta;
uniform float time;
void main(){
 vPos=position;
 st=uv;
 vMeta=meta;
 if(meta.x<.5) vPos.y+=.12*sin(.36*vPos.x+.55*vPos.z+time*2.)+.07*sin(.65*vPos.x-.43*vPos.z+time);
 gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`
const frag =
  shadowFunctions +
  `
varying vec3 vPos;
varying vec3 vMeta;
varying vec2 st;
uniform float time;
float hash(vec2 p){
 vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p){
 vec2 v=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(v),hash(v+vec2(1.,0.)),u.x),mix(hash(v+vec2(0.,1.)),hash(v+vec2(1.,1.)),u.x),u.y);
}
void main() {
 float dist=length(vPos-cameraPosition);
 float alpha=1.;
 vec3 col;
 if(vMeta.x<.5){
   vec2 p=vPos.xz;
   float t=time*2.7;
   float u=abs(st.x);
   float cloud=noise2(p*.032);
   float ripple=noise2(p*vec2(.24,1.58)+vec2(0.,time*1.72)+cloud*3.);
   float glint=noise2(p*vec2(.49,3.8)-vec2(.54,time*1.23));
   float sun=pow(max(0.,1.-abs(normalize(vPos-cameraPosition).x-.32)),5.);
   float sand=smoothstep(.35,1.14,u+cloud*.33);
   col=mix(vec3(.022,.438,.677),vec3(.025,.867,.862),.52*cloud+.53*sand);
   col+=vec3(.086,.192,.172)*(ripple*.31+noise2(p*.12-vec2(0.,time*.14))*.42);
   col=mix(col,vec3(.49,.914,.852),smoothstep(.76,1.12,u+cloud*.13));
   float current=noise2(vec2(st.x*30.,st.y*.125-t*.42));
   col+=vec3(.24,.23,.17)*smoothstep(.64,.95,current)*(.45+.42*ripple);
   col*=1.-.274*smoothstep(.55,1.,u)*cloud;
   col=mix(col,vec3(.77,.995,1.),smoothstep(.91,1.,u+.085*current-.04*ripple));
   col+=vec3(.41,.44,.432)*smoothstep(.76,.97,ripple*.63+glint*.37)*(.7+sun*1.7);
   col+=vec3(.20,.19,.16)*sun*(.35+glint*.61);
   col=mix(col,vec3(.65,.978,.978),vMeta.z*.53);
   col+=vec3(.48,.44,.38)*smoothstep(.59,.82,current*.46+ripple*.35+vMeta.z*.32)*vMeta.z;
   col*=mix(vec3(.41,.69,.845),vec3(1.),lookupSun(vPos))*(1.-vMeta.y*.4);
 }else{
   float across=st.x;
   float speed=st.y*10.-time*2.7;
   float longwave=noise2(vec2(across*19.,speed*.42));
   float thin=noise2(vec2(across*45.,speed*1.05));
   float lines=noise2(vec2(across*92.,speed*2.23));
   float white=smoothstep(.28,.83,longwave*.57+thin*.33+lines*.204);
   col=mix(vec3(.195,.583,.766),vec3(1.,1.,.992),white);
   col=mix(col,vec3(.893,.992,1.),(.2+.53*smoothstep(.44,.51,abs(across-.5))));
   col+=.13*lines;
   alpha=vMeta.z*(.85+.15*white);
   alpha*=smoothstep(.0,.053,min(across,1.-across)+.055*thin-.019);
 }
 float haze=1.-exp(-.00169*max(dist-36.,0.));
 gl_FragColor=vec4(mix(col,vec3(.657,.815,.9),haze),alpha);
}`

export function makeWater(scene, hanging, collisions) {
  const rng = randomSeed(2468)
  const uniforms = { time: { value: 0 }, ...shadowUniforms }
  const verts = [],
    uv = [],
    meta = [],
    idx = []
  function append(coords, params, extras, c) {
    const off = verts.length / 3
    coords.forEach((v, i) => {
      verts.push(v.x, v.y, v.z)
      uv.push(...params[i])
      meta.push(...extras[i])
      if (!i || !c) return
      const a = i + off,
        b = a - coords.length
      idx.push(a - 1, a, b, b, b - 1, a - 1)
    })
  }
  function finish(transparent = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('meta', new T.Float32BufferAttribute(meta, 3))
    g.setIndex(idx)
    const mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        side: T.DoubleSide,
        transparent,
        forceSinglePass: true,
        depthWrite: !transparent,
      }),
    )
    mesh.renderOrder = transparent ? -1 : 0
    scene.add(mesh)
    verts.length = uv.length = meta.length = idx.length = 0
  }
  for (let d = -152; d <= 3960; d += 4) {
    const row = [],
      param = [],
      extra = []
    const x = stream(d),
      half = breadth(d)
    for (let i = -10; i <= 10; i++) {
      const u = i * 0.107
      row.push(vec(x + half * u, river(d), -d))
      let spray = 0
      for (const [sign, s, h, w] of waterfalls) {
        if (Math.abs(s - d) > 65) continue
        const reach = wall(s, sign) - sign * 46
        spray = Math.max(spray, 1 - smooth(w * 0.32, w + 16, Math.hypot(x + half * u - reach, d - s + 17)))
      }
      param.push([u, d])
      extra.push([0, caveLight(d), spray])
    }
    append(row, param, extra, d > -152)
  }
  finish()
  const plumes = [],
    cloud = softMap(),
    rock = new Facets(collisions)
  function mist(x, y, d, w, drift, n) {
    for (let i = 0; i < n; i++) {
      const spr = new T.Sprite(
        new T.SpriteMaterial({ map: cloud, opacity: 0.57, depthWrite: false, toneMapped: false, color: 0xe1fbff }),
      )
      const size = w * (0.58 + rng())
      spr.scale.set(size, size * 0.76, 1)
      spr.renderOrder = 1
      plumes.push({ spr, x: x + w * (rng() - 0.5), y, d: d + w * (rng() - 0.5), k: rng(), drift, size })
      scene.add(spr)
    }
  }
  function curtain(x, s, y, w, drop, side, floating = false) {
    // The lip starts behind a buttress and breaks into vertical ribbons.
    const z = -s
    if (!floating) {
      const [ang, r] = irregular(11, rng)
      const base = ring(x + side * 22, y - drop - 15, s + 19, 50, w * 1.15, ang, r)
      const top = ring(x + side * 26, y - 3, s + 20, 36, w * 0.93, ang, r)
      for (let j = 0; j < 11; j++) {
        const k = (j + 1) % 11
        rock.quad(
          base[j],
          base[k],
          top[k],
          top[j],
          tint(0x756969, 0.84 + rng() * 0.39),
          vec(Math.cos(ang[j]), 0, Math.sin(ang[j])),
          '岩壁',
        )
        rock.tri(top[j], top[k], vec(x + side * 26, y - 3, -s - 20), 0x6a8b47, UP, '山坡')
      }
    }
    const ratio = floating ? 0.34 : 1,
      span = w * 0.5
    for (let k = 0; k < 4; k++) {
      const shift = [0, -0.619, 0.571, -0.82][k] * w,
        width = w * [1, 0.102, 0.164, 0.057][k]
      const end = [1, 0.91, 1, 0.75][k]
      const rows = 22
      for (let i = -1; i <= rows; i++) {
        const row = [],
          param = [],
          extra = []
        const t = Math.max(0, i / rows)
        const f = i < 0 ? -1.5 : Math.sqrt(t) * 1.1
        for (let j = 0; j <= 18; j++) {
          const u = j / 18,
            off = (u - 0.5) * width + shift
          const ripple = Math.sin(6 * Math.PI * u) * 0.8 + Math.cos(14 * Math.PI * u) * 0.4
          const out =
            (f * 15 + 4 + k * 0.85 + ripple + Math.cos(u * 11) * 2 + Math.sin(k * 4 + u * 5) * t * 2) * ratio
          row.push(
            vec(
              x + side * off * 0.54 - side * out,
              y - drop * t * end - (k ? 2 : 0) + ripple * 0.48,
              z + off * 0.86 + out * 0.56 + span * 0.43,
            ),
          )
          param.push([u, t])
          extra.push([1, 0, (floating || k !== 0 ? 1 - smooth(0.53, 1, t) : 1) * (i < 0 ? 0 : 1)])
        }
        append(row, param, extra, i > -1)
      }
    }
    if (!floating) {
      mist(x - side * 17, y - drop + 4, s - 26, w * 1.45, 23, 15)
      mist(x - side * 15, y - drop * 0.61, s - 21, w * 0.98, 16, 5)
    }
  }
  for (const [side, s, h, w] of waterfalls) curtain(wall(s, side) - side * 27, s, river(s) + h, w, h + 6, side)
  for (const [x, s, y, h, w] of hanging) curtain(x, s, y, w, h, 1, true)
  rock.commit(scene, landscapeMaterial)
  finish(true)
  return (time, d) => {
    uniforms.time.value = time
    for (const { spr, x, y, d: s, k, drift, size } of plumes) {
      spr.visible = Math.abs(s - d) < 730
      if (!spr.visible) continue
      const t = (k + time * 0.27) % 1
      spr.position.set(x + Math.sin(k * 23 + t) * t * 9, y + drift * t, -s)
      spr.material.opacity = Math.sin(t * Math.PI) * 0.76
      spr.scale.setScalar(size * (0.74 + 0.59 * t))
    }
  }
}
