import * as T from 'three'
import { vec, randomSeed } from './geometry.js'
import { clamp, smooth } from './flight.js'

export function airflow(scene, camera, pilot) {
  const rand = randomSeed(821)
  const count = 140,
    seeds = []
  const lines = new T.BufferGeometry()
  const pts = new T.BufferAttribute(new Float32Array(count * 6), 3)
  for (let i = 0; i < count; i++) seeds.push([rand() * 2 * Math.PI, 1 + rand() * 2.2, rand() * 12])
  lines.setAttribute('position', pts)
  const streaks = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({
      color: 0xe9fbff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  streaks.frustumCulled = false
  camera.add(streaks)
  const length = 23
  const trails = pilot.tips.map((tip, i) => {
    const g = new T.BufferGeometry(),
      colors = [],
      indices = []
    const pos = new T.BufferAttribute(new Float32Array(length * 6), 3)
    const pts = Array.from({ length }, () => vec())
    g.setAttribute('position', pos)
    for (let j = 0; j < length; j++) {
      const a = j * 2
      colors.push(1, 1, 1, (1 - j / length) ** 2, 1, 1, 1, (1 - j / length) ** 2)
      if (j > 0) indices.push(a - 2, a - 1, a, a, a - 1, a + 1)
    }
    g.setIndex(indices)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
    const strip = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        blending: T.AdditiveBlending,
      }),
    )
    strip.frustumCulled = false
    scene.add(strip)
    return { pos, strip, tip, pts, sign: i ? 1 : -1 }
  })
  // Small windborne glints have parallax even before the long high-speed
  // streaks appear. Wrap them far enough behind the eye to hide the reset.
  const particles = new T.BufferGeometry()
  const specks = new T.BufferAttribute(new Float32Array(126 * 3), 3)
  const offsets = Array.from({ length: 126 }, () => [(rand() - 0.5) * 46, (rand() - 0.5) * 26, rand() * 60])
  particles.setAttribute('position', specks)
  const motes = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xfff9ce,
      size: 0.046,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  motes.frustumCulled = false
  camera.add(motes)
  let travel = 0
  return (f, time, dt, ready) => {
    const fast = smooth(39, 70, f.v) + 0.26 * Number(f.burn > 0)
    travel += dt * (ready ? 0.66 : f.v * 0.72)
    for (let i = 0; i < offsets.length; i++) {
      const [x, y, z] = offsets[i]
      specks.setXYZ(
        i,
        x + Math.sin(z + time * 0.6) * 0.67,
        y + 0.42 * Math.cos(x + time * 0.83),
        ((z + travel) % 60) - 60.9,
      )
    }
    specks.needsUpdate = true
    for (let i = 0; i < count; i++) {
      const [a, r, t] = seeds[i]
      const x = Math.cos(a) * r * 1.65,
        y = Math.sin(a) * r,
        z = ((t + travel) % 12) - 12.5
      pts.setXYZ(2 * i, x, y, z)
      pts.setXYZ(2 * i + 1, x, y, z - (0.07 + fast * 0.78) * (1 + (i % 3) * 0.55))
    }
    pts.needsUpdate = true
    streaks.material.opacity = 0.027 + 0.39 * fast
    const dir = vec(-Math.sin(f.yaw) * Math.cos(f.pitch), -Math.sin(f.pitch), Math.cos(f.yaw) * Math.cos(f.pitch))
    for (const { pos, strip, tip, pts, sign } of trails) {
      tip.getWorldPosition(pts[0])
      strip.material.opacity = 0.39 + 0.29 * fast
      for (let j = 0; j < length; j++) {
        const d = j / length
        const p = pts[j]
        if (j > 0) {
          p.copy(pts[0]).addScaledVector(dir, d * (3.46 + fast * 2.7))
          p.x += sign * 0.087 * d + 0.052 * Math.sin(6 * d - time * 6) * d + f.bank * d * d * 0.23
          p.y += 0.16 * d + 0.043 * Math.sin(5 * d - time * 7) * d
        }
        const w = 0.009 + d * 0.015 + 0.012 * fast
        pos.setXYZ(2 * j, p.x - w, p.y, p.z)
        pos.setXYZ(2 * j + 1, p.x + w, p.y + 0.006, p.z)
      }
      pos.needsUpdate = true
    }
  }
}

export function createWind() {
  let ctx,
    volume,
    tone,
    rush,
    active = true
  function start() {
    if (!active) return
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume()
      return
    }
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    ctx = new Audio()
    const sample = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = sample.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource()
    source.buffer = sample
    source.loop = true
    tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.Q.value = 0.4
    volume = ctx.createGain()
    volume.gain.value = 0
    source.connect(tone).connect(volume).connect(ctx.destination)
    rush = ctx.createBiquadFilter()
    rush.type = 'bandpass'
    rush.Q.value = 1.1
    const hiss = ctx.createGain()
    hiss.gain.value = 0.18
    source.connect(rush).connect(hiss).connect(volume)
    source.start()
  }
  return {
    start,
    toggle() {
      active = !active
      start()
      return active
    },
    tick(f, mode) {
      if (!ctx) return
      const up = clamp(f.v / 65, 0, 1),
        t = ctx.currentTime
      tone.frequency.setTargetAtTime(82 + up ** 2 * 510 + 18 * Math.sin(t * 2.5), t, 0.14)
      rush.frequency.setTargetAtTime(380 + up * 810 + f.burn * 320, t, 0.18)
      volume.gain.setTargetAtTime(active && mode === 'flying' ? 0.066 + up * 0.19 + f.burn * 0.05 : 0, t, 0.11)
    },
  }
}
