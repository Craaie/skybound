import * as T from 'three'
import { vec, tint, UP, randomSeed, ring, irregular, Facets } from './geometry.js'
import { smooth, mix } from './flight.js'
import { way, stream, breadth, river, wall, arches, waterfalls, caveLight } from './route.js'
import { landscapeMaterial } from './sky.js'

const stone = [0x946951, 0xaa7c59, 0x855d52, 0x8c6b67, 0x796065, 0xac7356, 0xbb8b69]
const lichen = [0x568241, 0x739741, 0x9fb343, 0x89b244, 0x9fb348]
const bark = 0x523c33
const choose = (arr, rng) => arr[Math.floor(arr.length * rng())]
function pine(type) {
  const tree = new Facets(),
    rand = randomSeed(type + 104)
  const n = type === 1 ? 6 : 5
  const [angles, r] = irregular(n, rand)
  const rad = type === 1 ? 0.226 : type === 0 ? 0.177 : 0.157
  const col = [0x206856, 0x478050, 0x1d5152][type]
  const top = vec(0.018, 0.85, 0)
  const foot = ring(0, -0.116, 0, 0.033, 0.033, angles, r)
  for (let i = 0; i < n; i++) tree.tri(foot[i], foot[(i + 1) % n], top, bark, foot[i])
  for (let k = 0; k < 4; k++) {
    const y = 0.115 + k * 0.192,
      radius = rad * (1 - 0.18 * k)
    const lower = ring(0.007 * k, y, 0, radius, radius, angles, r, 0.019)
    const upper = ring(0.007 * k, y + 0.062, 0, radius * 0.98, radius * 0.98, angles, r, 0.018)
    const tip = vec(0.007 * k, y + 0.5 - 0.06 * k, 0)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      lower[i].y -= rand() * 0.044
      const color = tint(col, 0.69 + k * 0.17 + rand() * 0.18)
      tree.tri(lower[i], upper[j], tip, color, foot[i], [0.66, 0.86, 1.34])
      tree.tri(lower[i], lower[j], upper[j], color, foot[i], [0.66, 0.66, 0.86])
      tree.tri(lower[i], lower[j], vec(0, y + 0.031, 0), tint(col, 0.29))
    }
  }
  return tree.geometry()
}

function ridgeBackdrop(scene) {
  const rand = randomSeed(160),
    group = new T.Group(),
    b = new Facets()
  for (let i = 0; i < 48; i++) {
    const a = (2 * Math.PI * i) / 48,
      r = 1260 + rand() * 520,
      peak = 74 + rand() * 213
    const cx = r * Math.sin(a),
      d = r * Math.cos(a)
    const width = 150 + rand() * 231
    const [angles, irreg] = irregular(15, rand)
    const base = ring(cx, -350, d, width, width, angles, irreg)
    const x = cx + width * (rand() - 0.5) * 0.81,
      top = vec(x, peak, -d)
    const summit = ring(x, peak - 59, d, 67, 61, angles, irreg)
    const mid = ring((cx + x) * 0.5, peak * 0.405, d, width * 0.48, width * 0.45, angles, irreg)
    for (let j = 0; j < 15; j++) {
      summit[j].y += rand() * 57 - 42
      mid[j].y += rand() * 123 - 73
      summit[j].x += rand() * 61 - 29
      mid[j].x += rand() * 95 - 40
    }
    for (let j = 0; j < 15; j++) {
      const k = (j + 1) % 15,
        normal = base[j]
          .clone()
          .sub(vec(cx, -350, -d))
          .normalize()
      const c = rand() < 0.52 ? 0xb5c6db : 0x9cb1c9
      b.tri(summit[j], summit[k], top, 0xeaffff, UP)
      b.tri(mid[j], summit[k], summit[j], rand() < 0.79 ? 0xe7f7ff : c, normal)
      b.tri(mid[j], mid[k], summit[k], rand() < 0.23 ? 0xd4eaff : c, normal)
      b.quad(base[j], base[k], mid[k], mid[j], 0x75889d, normal)
    }
  }
  b.commit(group, landscapeMaterial)
  scene.add(group)
  return group
}

export function buildCanyon(scene, collisions) {
  const rng = randomSeed(55001),
    detail = randomSeed(79)
  const geo = new Facets(collisions)
  const peakGroup = ridgeBackdrop(scene)
  peakGroup.visible = false
  const trees = [pine(0), pine(1), pine(2)]
  // Sunlit larch stands follow the shelves in patches rather than a uniform
  // scattering of differently coloured pines.
  const larch = pine(1)
  const foliage = larch.attributes.color
  for (let i = 0; i < foliage.count; i++) {
    const green = foliage.getY(i)
    foliage.setXYZ(i, green * 4.3, green * 1.65, green * 0.17)
  }
  trees.push(larch)

  const lowTrees = trees.map((_, i) => {
    const g = new Facets(),
      [a, r] = irregular(5, randomSeed(312)),
      base = ring(0, 0.034, 0, 0.2, 0.2, a, r)
    for (let j = 0; j < 5; j++)
      g.tri(
        base[j],
        base[(j + 1) % 5],
        vec(0, 1, 0),
        [0x1d6951, 0x4a804b, 0x20515a, 0xe89c2a][i],
        base[j],
        [0.6, 0.6, 1.32],
      )
    return g.geometry()
  })
  const batches = trees.map(() => []),
    tiles = []
  let group = new T.Group()
  const dummy = new T.Object3D()
  function plant(p, h, shadow = true) {
    let i = rng() < 0.36 ? 1 : rng() < 0.51 ? 2 : 0
    const larches = Math.sin(p.x * 0.109) + Math.sin(p.z * 0.145) + Math.cos(p.y * 0.03)
    if (larches > 1.61 && detail() < 0.74) {
      i = 3
      h *= 0.86
    }
    const w = h * (0.68 + rng() * 0.59)
    dummy.position.copy(p)
    dummy.rotation.y = (rng() - 0.5) * 0.97
    dummy.scale.set(w, h, w)
    dummy.updateMatrix()
    batches[i].push([dummy.matrix.clone(), tint(0xffffff, 0.64 + 0.55 * rng())])
    if (shadow) {
      const o = vec(p.x, p.y + 0.13, p.z)
      geo.tri(
        o.clone().add(vec(-0.22 * h, 0, -0.08 * h)),
        o.clone().add(vec(0.13 * h, 0, 0.13 * h)),
        o.clone().add(vec(-0.56 * h, 0, 0.48 * h)),
        0x395333,
        UP,
      )
    }
    // A trunk and crown proxy for trees large enough to hit in flight.
    if (h > 4) {
      const tip = vec(p.x, p.y + h, p.z),
        a = h * 0.117
      collisions.add(vec(p.x - a, p.y, p.z), vec(p.x + a, p.y, p.z), tip, '松林')
      collisions.add(vec(p.x, p.y, p.z - a), vec(p.x, p.y, p.z + a), tip, '松林')
    }
  }
  function sprinkle(a, b, c, count, h) {
    for (let i = 0; i < count; i++) {
      const u = Math.sqrt(rng()),
        v = rng()
      const p = a
        .clone()
        .multiplyScalar(1 - u)
        .addScaledVector(b, u * v)
        .addScaledVector(c, u * (1 - v))
      plant(p, h * (0.42 + 0.85 * rng()), false)
    }
  }
  function flush(s, end = s) {
    geo.commit(group, landscapeMaterial)
    batches.forEach((batch, i) => {
      if (!batch.length) return
      const inst = new T.InstancedMesh(trees[i], landscapeMaterial, batch.length)
      batch.forEach(([m, c], j) => {
        inst.setMatrixAt(j, m)
        inst.setColorAt(j, c)
      })
      inst.userData.variant = i
      inst.computeBoundingSphere()
      group.add(inst)
      batch.length = 0
    })
    tiles.push({ group, s, end })
    scene.add(group)
    group = new T.Group()
  }
  function crag(
    x,
    s,
    y,
    w,
    depth,
    h,
    { green = false, forest = 0, floating = false, baseColor, kind = '岩壁', sides = 8 } = {},
  ) {
    const [ang, r] = irregular(sides, rng)
    const lean = (rng() - 0.5) * w * 0.53,
      leanZ = (rng() - 0.5) * depth * 0.4
    const layers = floating
      ? [
          [0, 0.087],
          [0.26, 0.51],
          [0.69, 0.955],
          [0.9, 1],
          [0.96, 0.89],
          [1, 0.83],
        ]
      : h > 26
        ? [
            [0, 1.31],
            [0.31, 1.11],
            [0.73, 1],
            [0.902, 0.93],
            [0.973, 0.74],
            [1, 0.67],
          ]
        : [
            [0, 1.15],
            [0.58, 0.99],
            [0.944, 0.707],
            [1, 0.483],
          ]
    const color = baseColor || choose(stone, rng),
      turf = choose(lichen, rng)
    const top = vec(x + lean, y + h, -s - leanZ)
    let prev
    for (let k = 0; k < layers.length; k++) {
      const [u, radius] = layers[k]
      const pts = ring(x + lean * u, y + h * u, s + leanZ * u, w * radius, depth * radius, ang, r)
      const last = k === layers.length - 1
      for (let j = 0; j < sides; j++) {
        const t = pts[j]
        if (!last) {
          t.y += Math.min(h * 0.11, w * 0.36) * (rng() - 0.5)
          t.x += (rng() - 0.5) * 0.1 * w
          t.z += (rng() - 0.5) * 0.09 * depth
        }
      }
      if (prev)
        for (let j = 0; j < sides; j++) {
          const l = (j + 1) % sides
          const norm = vec(Math.cos(ang[j]), last ? 0.35 : 0, Math.sin(ang[j]))
          const c = last && green ? tint(turf, 0.74 + rng() * 0.28) : tint(color, 0.75 + 0.34 * rng())
          const ao = mix(0.41, 1, u)
          geo.quad(prev[j], prev[l], pts[l], pts[j], c, norm, kind, [ao * 0.84, ao * 0.84, ao, ao])
          if (last) geo.tri(pts[j], pts[l], top, green ? turf : tint(color, 1.17), UP, kind)
          if (floating && k === 1) geo.tri(prev[j], prev[l], vec(x, y, -s), 0x554650)
        }
      prev = pts
    }
    for (let j = 0; j < forest; j++) {
      const a = rng() * Math.PI * 2,
        r = rng() * 0.543
      plant(
        vec(top.x + r * w * Math.sin(a), top.y, top.z + r * depth * Math.cos(a)),
        (4 + rng() * 12) * Math.min(1, w / 18),
      )
    }
    return top
  }

  function crest(s, side) {
    let high =
      168 + 46 * Math.sin(0.014 * s + side * 2.7) + 30 * Math.sin(0.038 * s + side) + 17 * Math.cos(s * 0.076)
    const opening = 1 - smooth(270, 640, s)
    high = mix(
      high,
      (side === -1 ? 153 : 158) + 22 * Math.sin(s * 0.044) + 16 * Math.cos(0.067 * s + side * 3),
      opening,
    )
    for (const [sign, d, h] of waterfalls)
      if (sign === side) high = mix(high, h, 1 - smooth(18, 68, Math.abs(s - d)))
    return high
  }
  function crossSection(s, side) {
    const y = river(s),
      shore = stream(s) + side * breadth(s),
      x = wall(s, side)
    const high = crest(s, side),
      offset = side * (8 + rng() * 13)
    const spur = side * (8 + rng() * 19)
    const p = (u, v, jitter = 0) => vec(u, y + v, -s + (rng() - 0.5) * jitter)
    const ledge = high * (0.21 + 0.068 * Math.sin(s * 0.042) + rng() * 0.1)
    const above = high * (0.52 + 0.096 * Math.sin(s * 0.06) + rng() * 0.092)
    const toe = side > 0 ? Math.max(shore + 15, x - offset) : Math.min(shore - 15, x - offset)
    return [
      p(shore - 4 * side, -4),
      p(shore + side * rng() * 3, 0.58 + rng() * 1.7),
      p(shore + side * (4 + rng() * 8), 2.3 + rng() * 3.2),
      p(mix(shore, toe, 0.64), 5 + rng() * 9, 5),
      p(toe, 10 + rng() * 12, 7),
      p(x - spur * 0.44, ledge - 4, 9),
      p(x - spur * 0.24, ledge, 9),
      p(x + spur * 0.86, ledge + 2, 9),
      p(x + offset * 0.9, above, 9),
      p(x + offset * 1.25, above + 5, 9),
      p(x + offset * 2.22, above + 9, 9),
      p(x + offset * 2.21, high - 8, 8),
      p(x + offset * 2.67, high, 7),
      p(x + side * 119, high + 9, 10),
      p(x + side * 230, high + 34, 8),
      p(x + side * 372, high - 125, 7),
    ]
  }
  for (const side of [-1, 1]) {
    let prev = crossSection(-144, side)
    for (let s = -128; s <= 4000; s += 16) {
      const row = crossSection(s, side)
      const cave = caveLight(s)
      const N = vec(-side, 0, 0)
      for (let j = 0; j < row.length - 1; j++) {
        const a = prev[j],
          b = prev[j + 1],
          c = row[j + 1],
          d = row[j]
        const meadow = [2, 3, 6, 9, 12, 13].includes(j)
        const col = j === 0 ? 0xc1b499 : j === 1 ? 0xad9b75 : meadow ? choose(lichen, rng) : choose(stone, rng)
        const light = (side === 1 ? 0.89 : 1) * (1 - 0.68 * cave)
        const ao = [0.46, 0.92, 1, 0.84, 0.48, 0.8, 0.93, 0.62, 0.9, 1, 0.65, 0.95, 1, 0.92, 1, 0.81]
        geo.quad(a, b, c, d, tint(col, light), meadow || j < 2 ? UP : N, '山坡', [
          ao[j],
          ao[j + 1],
          ao[j + 1],
          ao[j],
        ])
        if (meadow && cave < 0.4 && rng() < 0.78 && (j !== 3 || side * (b.x - a.x) > 3)) {
          const num = j === 12 ? 6 : j === 3 ? 9 : j === 13 ? 2 : 1,
            h = j < 4 ? 11 : 13
          sprinkle(a, b, d, rng() * num, h)
          sprinkle(b, c, d, rng() * num, h)
        }
      }
      if (rng() < 0.86) {
        const x = stream(s) + side * (breadth(s) + rng() * 8 - 5)
        const r = 1 + rng() ** 2 * 6
        crag(x, s, river(s) - r * 0.71, r * 1.35, r, r * (1 + rng()), { sides: 5, kind: '礁石' })
      }
      prev = row
      if (s % 288 === 0 || s === 4000) flush(s - 288, s)
    }
    // Buttresses mask the regular spacing of the stepped wall. Keep an
    // opening at the lip of each cascade.
    for (let s = -45; s < 3800; ) {
      const start = s
      for (; s < start + 260; s += 15 + rng() * 26) {
        const x = wall(s, side),
          top = crest(s, side)
        const falls = waterfalls.some(([k, a, , w]) => side === k && Math.abs(s - a) < w * 0.74 + 25)
        const h = top * (0.31 + rng() * 0.66)
        if (!falls)
          crag(x + side * (rng() * 18 + 1), s, river(s) - 13, 15 + rng() * 27, 18 + rng() * 29, h + 8, {
            green: true,
            forest: 2 + Math.floor(rng() * 8),
          })
        if (rng() < 0.73 && !falls) {
          const tall = top + 7 + rng() * (29 + 75 * smooth(341, 696, s))
          crag(x + side * (55 + rng() * 86), s, river(s) + 12, 32 + rng() * 37, 37 + rng() * 65, tall, {
            green: rng() < 0.58,
            forest: 7,
          })
        }
        if (rng() < 0.58) {
          crag(
            x + side * (235 + rng() * 114),
            s,
            river(s) - 33,
            114 + rng() * 68,
            122 + rng() * 89,
            173 + rng() * 147 + 103 * smooth(280, 510, s),
            { green: false, baseColor: 0x756e70 },
          )
        }
      }
      flush(start, s)
    }
  }

  // Stone spans have a continuous, solid inner vault and irregular voussoirs
  // on the entrance. The longer spans become two mountain tunnels.
  for (const { s, depth, half, rise, crown } of arches) {
    const tunnel = depth > 90
    const n = 18,
      bands = tunnel ? 12 : 5
    const shape = Array.from({ length: n + 1 }, () => rng() - 0.5)
    let prevIn, prevOut
    for (let i = 0; i <= bands; i++) {
      const off = i / bands,
        dist = s + (off - 0.5) * depth,
        lip = i === 0 || i === bands
      const y = river(dist) - 5,
        x = way(dist)
      const inner = [],
        outer = []
      for (let j = 0; j <= n; j++) {
        const a = (Math.PI * j) / n,
          t = Math.sin(a),
          c = Math.cos(a),
          cut = shape[j] * 12
        const radial = half + cut + (lip ? 6 : 0) + rng() * 6
        inner.push(vec(x + radial * c, y + (rise + cut + rng() * 7) * t ** 0.8, -dist + rng() * 6))
        outer.push(
          vec(
            x + (half + (tunnel ? 118 : 51) + rng() * 15) * c,
            y + (rise + crown + cut + rng() * 15) * t ** 0.64,
            -dist + (off - 0.5) * rng() * 14,
          ),
        )
      }
      for (let j = 0; j < n; j++) {
        const a = (Math.PI * (j + 0.5)) / n
        const normal = vec(Math.cos(a), Math.sin(a), 0)
        if (lip) {
          const color = tint(choose(stone, rng), 0.9 + rng() * 0.2)
          const aa = inner[j],
            bb = outer[j],
            cc = outer[j + 1],
            dd = inner[j + 1]
          const b = aa.clone().lerp(bb, 0.57),
            c = dd.clone().lerp(cc, 0.57)
          b.z += i === 0 ? 6 : -6
          c.z += i === 0 ? 6 : -6
          geo.quad(aa, b, c, dd, color, vec(0, 0, i === 0 ? 1 : -1), '岩拱', [0.53, 1, 1, 0.53])
          geo.quad(b, bb, cc, c, tint(color, 1.12), vec(0, 0, i === 0 ? 1 : -1), '岩拱')
        }
        if (!i) continue
        const center = j >= 5 && j < 13
        const rock = tint(choose(stone, rng), tunnel ? 0.355 : 0.41)
        geo.quad(prevIn[j], inner[j], inner[j + 1], prevIn[j + 1], rock, normal.clone().negate(), '洞壁')
        const top = center ? choose(lichen, rng) : choose(stone, rng)
        geo.quad(prevOut[j], outer[j], outer[j + 1], prevOut[j + 1], top, normal, '岩拱')
        if (center) {
          sprinkle(prevOut[j], outer[j], prevOut[j + 1], tunnel ? 3 : 2, 10)
          sprinkle(prevOut[j + 1], outer[j], outer[j + 1], tunnel ? 3 : 2, 10)
        }
      }
      prevIn = inner
      prevOut = outer
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const d = s - depth * 0.47 - 12 + rng() * 33
        const x = way(d) + side * (half + 12 + rng() * 47)
        const h = rise * (0.42 + rng() * 0.57)
        crag(x, d, river(d) - 6, 16 + rng() * 19, 17 + rng() * 17, h, { green: true, forest: 4 })
      }
    flush(s - depth, s + depth)
  }

  const islands = [
    [-196, 624, 219, 47],
    [247, 862, 218, 58],
    [-122, 687, 275, 14],
    [161, 980, 274, 24],
    [-232, 1390, 191, 67],
    [89, 1616, 175, 38],
    [-163, 1992, 201, 59],
    [125, 2171, 172, 40],
    [236, 2880, 152, 83],
    [-205, 3120, 186, 63],
    [59, 3550, 202, 53],
    [-84, 3620, 279, 28],
  ]
  const hanging = []
  for (const [off, s, alt, r] of islands) {
    const x = way(s) + off,
      y = river(s) + alt + r * 1.26
    crag(x, s, y, r, r * 0.79, r * 1.33, { floating: true, green: true, forest: r * 0.38, kind: '浮岛' })
    for (let i = 0; i < 7; i++) {
      const size = r * (0.19 + rng() * 0.285)
      const pos = x + (rng() - 0.5) * r * 1.65
      crag(pos, s + rng() * r * 0.33, y + r * (0.33 + rng() * 0.62), size, size * 0.86, r * 0.68, {
        green: true,
        forest: 3,
        floating: true,
        kind: '浮岛',
      })
    }
    for (let i = 0; i < 6; i++)
      crag(
        x + (rng() - 0.5) * r * 2,
        s - rng() * r,
        y + rng() * r * 0.42 - r * 0.2,
        r * 0.106,
        r * 0.11,
        r * 0.18,
        { sides: 5, floating: true, kind: '浮岛' },
      )
    if (r > 30) hanging.push([x - r * 0.33, s - r * 0.55, y + r * 1.28, r * 2.42, r * 0.113])
    flush(s - 95, s + 95)
  }

  // Slender eroded shelves and talus on each bank.
  for (const side of [-1, 1]) {
    for (let start = 0; start < 3550; start += 292) {
      for (let d = start; d < start + 290; d += 12 + detail() * 19) {
        const x = wall(d, side)
        const y = river(d)
        const height = crest(d, side) * (0.19 + 0.54 * detail())
        if (waterfalls.some(([k, a, , w]) => side === k && Math.abs(d - a) < w * 0.78 + 21)) continue
        const pinch = 8 + detail() * 15
        const face = x - side * (14 + detail() * 16)
        crag(face, d, y - 15, pinch * 0.72, pinch, height + 16, { green: true, forest: 3 + detail() * 6, sides: 7 })
        if (detail() < 0.6)
          crag(face + side * 7, d + 8, y - 11, pinch * 0.61, pinch * 0.87, height + 34, {
            green: true,
            forest: 4,
            sides: 7,
          })
        const r = 5 + detail() * 7
        crag(face - side * 5, d, y - 1, r * 2, r * 1.3, 9 + r, { sides: 6 })
      }
      flush(start, start + 300)
    }
  }
  for (const { s, depth, half, rise, crown } of arches) {
    const tunnel = depth > 90
    const front = s - depth * 0.5
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const w = (tunnel ? 18 : 11) + rng() * 8
        const offset = half * 0.84 + j * 7
        const h = (rise + crown) * (0.56 + rng() * 0.26)
        crag(way(front) + side * offset, front - 6, river(front) - 9, w, w * 0.81, h, {
          sides: 6,
          green: true,
          forest: 6,
        })
      }
    }
    if (!tunnel)
      for (let k = 0; k < 8; k++) {
        const dx = (k - 4) * 16
        const h = (rise + crown) * Math.sqrt(1 - (dx / (half + 51)) ** 2)
        const dh = 12 + detail() * 11
        crag(way(s) + dx, front + 12, river(s) + h - 15, 11 + rng() * 6, 13, dh, {
          sides: 7,
          green: true,
          forest: 3,
        })
      }
    flush(s - depth, s + depth)
  }

  // Rocky exit ledge with a timber launch platform.
  crag(0, -27, -112, 26, 23, 110, { green: true, forest: 0 })
  crag(0, -18, -34, 11, 14, 32, { green: true })
  for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++) plant(vec(s * (6 + rng() * 7), -2, -rng() * 8 + 26), 4 + rng() * 9)
    const x = s * 1.65
    geo.quad(vec(x, -1.04, 1.43), vec(x, -1.04, 10), vec(x, -1.34, 10), vec(x, -1.34, 1.43), 0x333746, vec(s, 0, 0))
    geo.tri(vec(x, -1.04, 1.43), vec(x, -1, 6), vec(x, -4, 6), 0x534035, vec(s, 0, 0))
  }
  for (let i = 0; i < 32; i++) {
    const z = 1.43 + i * 0.28
    geo.quad(
      vec(-1.69, -1.04, z),
      vec(1.69, -1.04, z),
      vec(1.69, -1.04, z + 0.276),
      vec(-1.69, -1.04, z + 0.276),
      tint(0xb78a60, 0.76 + rng() * 0.33),
      UP,
      '起飞台',
    )
    for (const s of [-1, 1])
      geo.quad(
        vec(1.54 * s, -1.035, z),
        vec(1.675 * s, -1.035, z),
        vec(1.675 * s, -1.035, z + 0.275),
        vec(1.54 * s, -1.035, z + 0.275),
        i % 2 === 0 ? 0xff5320 : 0xfff0cc,
        UP,
      )
  }
  for (let k = 0; k < 8; k++)
    for (const s of [-1, 1]) {
      const z = 1.62 + k * 0.85
      geo.quad(
        vec(0, -1.031, z),
        vec(s * 0.76, -1.031, z + 0.41),
        vec(s * 0.76, -1.031, z + 0.58),
        vec(0, -1.031, z + 0.17),
        0xffedc1,
        UP,
      )
    }
  flush(-50, 30)
  return {
    hanging,
    update(camera, d) {
      peakGroup.position.copy(camera.position)
      peakGroup.visible = true
      for (const t of tiles) {
        t.group.visible = t.end > d - 187 && t.s < d + 1450
        if (!t.group.visible) continue
        for (const obj of t.group.children)
          if (obj.isInstancedMesh) {
            obj.visible = t.s < d + 1110
            obj.geometry = (t.s < d + 333 ? trees : lowTrees)[obj.userData.variant]
          }
      }
    },
  }
}
