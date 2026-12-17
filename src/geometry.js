import * as T from 'three'
import { mix, smooth } from './flight.js'
import { river } from './route.js'

export const vec = (x, y, z) => new T.Vector3(x, y, z)
export function randomSeed(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const tint = (color, k = 1) => new T.Color(color).multiplyScalar(k)
export const SUN = vec(0.895, 1.08, -0.32).normalize()

// Collect the actual solid triangles in horizontal cells. A swept flight is
// sampled at most every 0.72 m, even on a slower display.
export class CollisionMap {
  cells = new Map()
  near = vec()
  body = vec()
  contact(f) {
    if (f.y <= river(f.d) + 0.58) return '水面'
    return this.hit(this.body.set(f.x, f.y, -f.d))
  }
  add(a, b, c, kind) {
    const tri = new T.Triangle(a, b, c)
    const xmin = Math.floor(Math.min(a.x, b.x, c.x) / 32),
      xmax = Math.floor(Math.max(a.x, b.x, c.x) / 32)
    const zmin = Math.floor(Math.min(a.z, b.z, c.z) / 32),
      zmax = Math.floor(Math.max(a.z, b.z, c.z) / 32)
    const obj = { tri, kind, lo: Math.min(a.y, b.y, c.y), hi: Math.max(a.y, b.y, c.y) }
    for (let i = xmin; i <= xmax; i++)
      for (let j = zmin; j <= zmax; j++) {
        const id = 10000 * j + i
        if (!this.cells.has(id)) this.cells.set(id, [])
        this.cells.get(id).push(obj)
      }
  }
  hit(p, r = 0.82) {
    for (let i = Math.floor((p.x - r) / 32); i <= Math.floor((p.x + r) / 32); i++)
      for (let j = Math.floor((p.z - r) / 32); j <= Math.floor((p.z + r) / 32); j++) {
        const cell = this.cells.get(10000 * j + i)
        if (!cell) continue
        for (const ob of cell) {
          if (p.y + r < ob.lo || p.y - r > ob.hi) continue
          ob.tri.closestPointToPoint(p, this.near)
          if (p.distanceToSquared(this.near) <= r * r) return ob.kind
        }
      }
    return null
  }
}

// Static facets share a baked diffuse pass. Vertex colour holds linear radiance.
// This keeps the light direction consistent across rock, trees and the pilot.
const n = vec(),
  tmp = vec()
const warm = new T.Color(1.59, 1.13, 0.69)
const shade = new T.Color(0.286, 0.462, 0.737)
export class Facets {
  pos = []
  colors = []
  constructor(collisions = null) {
    this.collisions = collisions
  }
  tri(a, b, c, color, normal, kind, ao = [1, 1, 1]) {
    n.subVectors(b, a).cross(tmp.subVectors(c, a)).normalize()
    if (normal && n.dot(normal) < 0) n.negate()
    const dot = n.dot(SUN)
    const light = shade
      .clone()
      .multiplyScalar(0.77 + 0.35 * n.y)
      .add(warm.clone().multiplyScalar(Math.max(0, dot) * 1.33 + 0.091 * smooth(-0.32, 0.16, dot)))
    const rgb = new T.Color(color).multiply(light)
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    for (let k = 0; k < 3; k++) {
      const t = ao[k]
      this.colors.push(rgb.r * t, rgb.g * t, rgb.b * t)
    }
    if (kind && this.collisions) this.collisions.add(a, b, c, kind)
  }
  quad(a, b, c, d, col, normal, kind, ao = [1, 1, 1, 1]) {
    this.tri(a, b, d, col, normal, kind, [ao[0], ao[1], ao[3]])
    this.tri(b, c, d, col, normal, kind, [ao[1], ao[2], ao[3]])
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeBoundingSphere()
    return geo
  }
  commit(group, material) {
    if (!this.pos.length) return
    const mesh = new T.Mesh(this.geometry(), material)
    group.add(mesh)
    this.colors.length = this.pos.length = 0
    return mesh
  }
}
export const UP = vec(0, 1, 0)

export function ring(ax, y, depth, rx, rz, angles, variation, tilt = 0) {
  return angles.map((theta, i) =>
    vec(
      ax + rx * variation[i] * Math.cos(theta),
      y + tilt * Math.cos(theta),
      -depth + rz * variation[i] * Math.sin(theta),
    ),
  )
}
export function irregular(num, rng) {
  const angles = [],
    jitter = []
  for (let i = 0; i < num; i++) {
    angles.push(((i + rng() * 0.49) * Math.PI * 2) / num)
    jitter.push(mix(0.84, 1.13, rng()))
  }
  return [angles, jitter]
}
