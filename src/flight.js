// Distances in metres, time in seconds. The route advances towards -Z.
export const clamp = (x, min, max) => Math.max(min, Math.min(x, max))
export const mix = (a, b, q) => a + (b - a) * q
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt))
export const FINISH = 3240
export const TRIM = -Math.atan(0.222)
export const STEP = 1 / 120
const G = 9.81
export function launch() {
  return {
    x: 0,
    y: 0,
    d: 0,
    pitch: TRIM,
    yaw: 0,
    bank: 0,
    v: 42,
    climb: 0,
    boost: 1,
    burn: 0,
    time: 0,
    distance: 0,
    load: 1,
    stall: 0,
  }
}

export function boost(f) {
  if (f.boost < 0.999 || f.burn > 0) return
  f.burn = 1.32
  f.boost = 0
}

export function advance(f, turn, pull, dt) {
  f.time += dt
  f.burn = Math.max(0, f.burn - dt)
  if (!f.burn) f.boost = Math.min(1, f.boost + dt / 5.2)
  f.stall = 1 - smooth(18, 33, f.v)
  const roll = turn * 1.04 + f.stall * 0.16 * Math.sin(4.2 * f.time)
  f.bank = damp(f.bank, roll, 4.6 - 1.8 * f.stall, dt)
  // Flight path angle changes under the normal component of lift and weight.
  // Limit lift at low dynamic pressure so a sustained flare leads to a stall.
  const target = TRIM + (pull < 0 ? 0.8 : 0.86) * pull
  const liftDemand = G * Math.cos(f.pitch) + (target - f.pitch) * f.v * 0.98
  const lift = clamp(liftDemand / (1 - 0.4 * f.bank ** 2), 0, 0.0148 * f.v ** 2)
  f.load = lift / G
  f.pitch += ((lift * Math.cos(f.bank) - G * Math.cos(f.pitch)) * dt) / f.v
  f.pitch = clamp(f.pitch, -1.14, 0.7)
  const steering = lift * Math.sin(f.bank) + 4.8 * f.bank
  f.yaw += (steering * dt) / (Math.max(28, f.v) * Math.max(0.65, Math.cos(f.pitch)))
  f.yaw *= Math.exp(-dt * (turn === 0 ? 1.48 : 0.22))
  f.yaw = clamp(f.yaw, -1.13, 1.13)
  // Parasitic drag falls in a tuck. Induced drag increases with lift squared.
  const drag = f.v ** 2 * (pull < 0 ? 0.00065 : 0.000965) + (8.12 * lift ** 2) / f.v ** 2
  f.v = clamp(f.v + ((f.burn > 0 ? 16.4 : 0) - G * Math.sin(f.pitch) - drag) * dt, 14, 86)
  const planar = f.v * Math.cos(f.pitch)
  f.climb = f.v * Math.sin(f.pitch)
  f.x += planar * Math.sin(f.yaw) * dt
  f.y += f.climb * dt
  f.d += planar * Math.cos(f.yaw) * dt
  f.distance += f.v * dt
}
