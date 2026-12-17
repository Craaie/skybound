import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { vec } from './geometry.js'
import { mix, clamp } from './flight.js'

const orange = 0xff5019,
  fire = 0xe52c0a,
  vermilion = 0xff7020,
  cream = 0xfff4da
const graphite = 0x202534,
  ink = 0x101825,
  rubber = 0x101320,
  slate = 0x434d5b,
  steel = 0x97b1bc
const fabric = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.74,
  flatShading: true,
  side: T.DoubleSide,
})
const hard = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.29,
  metalness: 0.26,
  flatShading: true,
  side: T.DoubleSide,
})
const stand = (g, parent) => {
  const o = new T.Group()
  parent.add(o)
  o.position.copy(g)
  return o
}

// One draw call per articulation and material. A section is [z, rx, ry, y, x].
class Tailor {
  parts = []
  add(geom, col) {
    const g = geom.index ? geom.toNonIndexed() : geom
    g.deleteAttribute('uv')
    const colors = [],
      c = new T.Color(col)
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    this.parts.push(g)
  }
  loft(rows, colors, N = 10) {
    const circle = rows.map(([z, w, h, y = 0, x = 0]) =>
      Array.from({ length: N }, (_, i) => {
        const a = (i * 2 * Math.PI) / N + Math.PI / N
        return vec(x + w * Math.sin(a), y + h * Math.cos(a), z)
      }),
    )
    for (let k = 1; k < rows.length; k++) {
      const strip = []
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N
        strip.push(circle[k - 1][i], circle[k][i], circle[k][j], circle[k - 1][i], circle[k][j], circle[k - 1][j])
      }
      this.add(new T.BufferGeometry().setFromPoints(strip), Array.isArray(colors) ? colors[k - 1] : colors)
    }
  }
  bead(col, x, y, z, w, h, d, angle = 0) {
    this.add(new T.SphereGeometry(1, 10, 7).scale(w, h, d).rotateX(angle).translate(x, y, z), col)
  }
  tube(col, a, b, r1, r2 = r1, N = 8) {
    const delta = b.clone().sub(a)
    const center = b.clone().lerp(a, 0.5)
    this.add(
      new T.CylinderGeometry(r2, r1, delta.length(), N)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), delta.normalize()))
        .translate(center.x, center.y, center.z),
      col,
    )
  }
  sheet(col, ...points) {
    const tri = []
    for (let i = 2; i < points.length; i++) tri.push(points[0], points[i - 1], points[i])
    this.add(new T.BufferGeometry().setFromPoints(tri), col)
  }
  sew(parent, mat = fabric) {
    const m = new T.Mesh(mergeGeometries(this.parts), mat)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    this.parts = []
    return m
  }
}

function makeWing(parent, sign) {
  // Spanwise cells. The outboard edge follows the gauntlet, the root follows
  // the leg. The trailing edge can flex independently from the leading spar.
  const sections = [0, 0.09, 0.19, 0.3, 0.41, 0.52, 0.62, 0.74, 0.78, 0.85, 0.89, 0.94, 1]
  const chords = [0, 0.13, 0.22, 0.33, 0.51, 0.68, 0.78, 0.82, 0.93, 0.97, 1]
  const base = [],
    colors = [],
    idx = [],
    row = chords.length
  const p = (u, v) => {
    const x = mix(0.113 + 0.199 * v, 1.081, u)
    const lead = -0.52 + 0.305 * u,
      end = 0.91 - 1.09 * u + 0.121 * Math.sin(Math.PI * u)
    const z = mix(lead, end, v)
    const y =
      0.011 -
      0.055 * u -
      0.062 * v +
      Math.sin(v * Math.PI) * (0.082 + 0.023 * u) -
      Math.sin(Math.PI * u) * 0.021 +
      0.014 * Math.cos(u * 47) * Math.sin(v * Math.PI)
    return [sign * x, y, z]
  }
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < row - 1; j++) {
      const u = sections[i],
        next = sections[i + 1],
        v = chords[j],
        end = chords[j + 1]
      let c = [orange, vermilion, orange, orange, orange, orange, orange, cream, fire, cream, orange, ink][i]
      if (j === 0) c = vermilion
      if (j === 6) c = cream
      if (j === 7 || j === 8) c = i >= 9 ? graphite : fire
      if (j === 9 || i === 11 || i < 2) c = graphite
      if (i === 2 && j < 7) c = fire
      if (j === 2 && i > 2 && i < 6) c = vermilion
      const rgb = new T.Color(c).multiplyScalar((i % 3 === 0 ? 0.9 : 1) * (j === 3 ? 1.06 : 1))
      for (const [a, b] of [
        [u, v],
        [next, v],
        [next, end],
        [u, v],
        [next, end],
        [u, end],
      ]) {
        base.push(...p(a, b))
        colors.push(rgb.r, rgb.g, rgb.b)
        idx.push(a, b)
      }
    }
  const geo = new T.BufferGeometry()
  const pos = new T.Float32BufferAttribute(base, 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, fabric)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return (time, angle, tuck, flex) => {
    for (let i = 0; i < pos.count; i++) {
      const u = idx[2 * i],
        v = idx[2 * i + 1]
      const flap = 0.017 * Math.cos(23 * time + 7 * u + v * 1.6) * u * v
      pos.setY(i, base[3 * i + 1] + angle * u * 0.87 + flap + flex * Math.sin(v * Math.PI) - 0.03 * tuck * v)
      pos.setZ(i, base[3 * i + 2] + tuck * u * 0.22)
      pos.setX(i, base[3 * i] * (1 - tuck * u * 0.092))
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
}

export function createPilot(scene) {
  const root = stand(vec(), scene),
    head = stand(vec(0, 0.097, -0.719), root)
  const t = new Tailor()
  // Jersey, shoulder yoke, waist and pelvic shell
  t.loft(
    [
      [-0.68, 0.14, 0.08, 0],
      [-0.565, 0.268, 0.126, 0.008],
      [-0.43, 0.275, 0.15],
      [-0.22, 0.202, 0.143],
      [-0.066, 0.186, 0.12],
      [0.004, 0.2, 0.125],
      [0.14, 0.214, 0.122],
      [0.28, 0.157, 0.085],
      [0.3, 0, 0],
    ],
    [ink, orange, fire, orange, ink, graphite, fire, ink],
    12,
  )
  t.bead(ink, 0, 0.033, -0.602, 0.17, 0.13, 0.15)
  t.sew(root)
  // Vented helmet, dark panoramic visor, anti-slip lower seal
  t.bead(graphite, 0, -0.013, 0, 0.147, 0.147, 0.173)
  t.bead(0x102436, 0, 0.004, -0.074, 0.159, 0.135, 0.137)
  t.bead(orange, 0, 0.047, 0.005, 0.169, 0.153, 0.177, -0.15)
  t.bead(ink, 0, 0.082, 0.021, 0.082, 0.122, 0.163, -0.14)
  t.bead(cream, 0, 0.087, 0.018, 0.036, 0.122, 0.165, -0.14)
  for (const s of [-1, 1]) {
    t.bead(ink, s * 0.149, 0.012, 0.008, 0.032, 0.071, 0.077)
    t.bead(slate, s * 0.166, 0.013, 0.008, 0.021, 0.049, 0.053)
    t.bead(cream, s * 0.176, 0.018, 0.006, 0.014, 0.026, 0.032)
    t.tube(graphite, vec(s * 0.087, 0.171, -0.018), vec(s * 0.09, 0.158, 0.083), 0.009)
  }
  t.sew(head, hard)
  // Harness over a tapered parachute container
  for (const s of [-1, 1]) {
    t.tube(ink, vec(s * 0.222, 0.075, -0.54), vec(s * 0.146, 0.153, -0.365), 0.048, 0.033)
    t.tube(graphite, vec(s * 0.206, 0.033, 0.068), vec(s * 0.114, 0.145, -0.101), 0.033, 0.036)
    t.tube(slate, vec(s * 0.202, 0.061, 0.03), vec(s * 0.184, 0.084, -0.006), 0.039, 0.039, 4)
  }
  t.loft(
    [
      [-0.563, 0, 0, 0.126],
      [-0.52, 0.149, 0.063, 0.149],
      [-0.45, 0.177, 0.09, 0.154],
      [-0.2, 0.162, 0.094, 0.151],
      [-0.05, 0.134, 0.072, 0.135],
      [0.068, 0.108, 0.051, 0.121],
      [0.085, 0, 0, 0.126],
    ],
    [rubber, slate, ink, graphite, rubber, graphite],
    10,
  )
  for (const s of [-1, 1]) {
    t.tube(orange, vec(s * 0.127, 0.207, -0.462), vec(s * 0.115, 0.212, -0.196), 0.009)
    t.tube(slate, vec(s * 0.115, 0.212, -0.196), vec(s * 0.076, 0.181, -0.032), 0.012)
    t.tube(ink, vec(s * 0.106, 0.199, -0.07), vec(s * 0.065, 0.171, 0.045), 0.018)
    t.sheet(
      cream,
      vec(0, 0.248, -0.394),
      vec(s * 0.087, 0.247, -0.313),
      vec(s * 0.087, 0.246, -0.26),
      vec(0, 0.249, -0.329),
    )
    t.sheet(orange, vec(0, 0.248, -0.301), vec(s * 0.059, 0.246, -0.248), vec(0, 0.248, -0.246))
  }
  const pack = t.sew(root)
  pack.position.z = 0.096
  pack.scale.z = 1.09
  const tail = stand(vec(), root)
  for (const s of [-1, 1]) {
    let layer = 0
    const p = (x, z) => vec(s * x, 0.013 - 0.071 * z - 0.118 * x + layer, z)
    t.sheet(fire, p(0, 0.23), p(0.18, 0.23), p(0.317, 0.956), p(0, 0.965))
    layer = 0.004
    t.sheet(orange, p(0.01, 0.26), p(0.135, 0.26), p(0.218, 0.86), p(0.01, 0.914))
    layer = 0.008
    t.sheet(cream, p(0.01, 0.908), p(0.226, 0.856), p(0.239, 0.896), p(0.01, 0.957))
    t.sheet(graphite, p(0, 0.957), p(0.251, 0.898), p(0.254, 0.974), p(0, 0.99))
    t.tube(ink, p(0, 0.987), p(0.318, 0.963), 0.015)
  }
  t.sew(tail)
  const limbs = [-1, 1].map((s) => {
    const arm = stand(vec(s * 0.195, 0.015, -0.486), root)
    const a = (x, y, z) => vec(s * x, y, z)
    t.bead(fire, s * 0.059, -0.012, 0, 0.14, 0.117, 0.138)
    t.tube(orange, a(0.04, 0, 0), a(0.35, -0.044, 0.112), 0.116, 0.085)
    t.tube(cream, a(0.208, -0.024, 0.06), a(0.24, -0.028, 0.072), 0.104, 0.103)
    t.bead(graphite, s * 0.351, -0.042, 0.112, 0.105, 0.087, 0.094)
    t.tube(orange, a(0.352, -0.046, 0.111), a(0.708, -0.067, 0.202), 0.088, 0.065)
    t.tube(cream, a(0.596, -0.061, 0.177), a(0.632, -0.062, 0.185), 0.077, 0.075)
    t.tube(graphite, a(0.686, -0.065, 0.199), a(0.824, -0.075, 0.23), 0.076, 0.063)
    t.tube(steel, a(0.738, -0.069, 0.21), a(0.762, -0.072, 0.216), 0.079)
    t.bead(ink, s * 0.878, -0.072, 0.246, 0.112, 0.052, 0.082)
    for (let i = 0; i < 4; i++)
      t.tube(
        graphite,
        a(0.9, -0.08, 0.191 + i * 0.036),
        a(0.993 + Math.sin(i) * 0.025, -0.091, 0.204 + i * 0.036),
        0.021,
        0.014,
      )
    t.tube(rubber, a(0.852, -0.083, 0.222), a(0.92, -0.112, 0.144), 0.033, 0.021)
    t.sew(arm)
    const leg = stand(vec(s * 0.103, 0, 0.11), root)
    t.loft(
      [
        [0, 0.103, 0.112, 0],
        [0.12, 0.129, 0.114, 0.002, 0.048 * s],
        [0.365, 0.116, 0.103, -0.012, 0.135 * s],
        [0.439, 0.105, 0.094, -0.01, 0.161 * s],
        [0.51, 0.101, 0.091, -0.008, 0.185 * s],
        [0.58, 0.103, 0.093, 0.003, 0.203 * s],
        [0.794, 0.087, 0.076, 0.026, 0.269 * s],
        [0.85, 0.082, 0.072, 0.021, 0.279 * s],
      ],
      [graphite, orange, ink, graphite, fire, orange, cream],
      10,
    )
    t.tube(ink, a(0.055, 0.108, 0.099), a(0.154, 0.085, 0.38), 0.023)
    t.tube(cream, a(0.167, 0.077, 0.135), a(0.236, 0.057, 0.339), 0.014)
    t.tube(graphite, a(0.222, 0.087, 0.566), a(0.287, 0.083, 0.814), 0.022)
    t.sew(leg)
    t.loft(
      [
        [0.837, 0.081, 0.075, 0.026, 0.274 * s],
        [0.91, 0.094, 0.098, 0.034, 0.291 * s],
        [0.986, 0.092, 0.098, 0.021, 0.312 * s],
        [1.046, 0.088, 0.071, -0.034, 0.32 * s],
        [1.112, 0.08, 0.048, -0.058, 0.328 * s],
        [1.13, 0, 0, -0.061, 0.33 * s],
      ],
      [rubber, slate, ink, graphite, rubber],
      10,
    )
    t.tube(orange, a(0.304, 0.105, 0.913), a(0.31, 0.1, 0.949), 0.021)
    t.tube(ink, a(0.368, 0.045, 0.926), a(0.4, -0.067, 1.092), 0.03)
    for (const v of [0.957, 1.002, 1.045]) {
      const k = 0.307 + (v - 0.93) * 0.14
      t.tube(slate, a(k - 0.059, -0.11, v), a(k + 0.057, -0.11, v), 0.013)
    }
    t.tube(orange, a(0.256, -0.086, 1.101), a(0.388, -0.086, 1.101), 0.011)
    t.tube(slate, a(0.271, -0.018, 1.087), a(0.378, -0.018, 1.087), 0.019)
    t.tube(fire, a(0.265, -0.04, 1.117), a(0.385, -0.04, 1.117), 0.013)
    const boot = t.sew(leg)
    boot.scale.set(0.84, 0.84, 0.945)
    boot.position.set(0.04 * s, 0.018, 0.044)
    const deform = makeWing(root, s)
    const tip = stand(a(0.945, -0.062, 0.25), arm)
    return { arm, leg, deform, tip, s }
  })
  function pose(f, time, pull, turn) {
    const tuck = clamp((-f.pitch - 0.23) * 1.3, 0, 1)
    const flutter = Math.sin(time * 2.35)
    root.rotation.order = 'YXZ'
    root.rotation.y = -f.yaw
    root.rotation.z = -f.bank * 0.86
    root.rotation.x = f.pitch + 0.299 - 0.095 * tuck + 0.04 * pull + 0.012 * flutter
    head.rotation.y = -turn * 0.31
    head.rotation.x = -0.08 + 0.07 * flutter + 0.12 * pull
    head.rotation.z = f.bank * 0.27
    tail.rotation.x = 0.021 * flutter + 0.043 * tuck
    for (const { arm, leg, deform, s } of limbs) {
      const angle = -0.025 + Math.sin(time * 3.25 + s) * 0.028 + 0.135 * pull - s * (0.095 * turn + 0.032 * f.bank)
      arm.rotation.z = angle * s
      arm.rotation.y = -s * 0.251 * tuck
      leg.rotation.x = tail.rotation.x + 0.024 * s * Math.sin(3.2 * time) + 0.057 * s * turn
      deform(time, angle, tuck, 0.023 * pull + 0.013 * flutter)
    }
    root.updateMatrixWorld()
  }
  return { root, pose, tips: limbs.map((l) => l.tip) }
}
