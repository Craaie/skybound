import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { launch, advance, boost, FINISH, STEP } from '../src/flight.js'
import { CollisionMap } from '../src/geometry.js'
import { buildCanyon } from '../src/terrain.js'
import { makeWater } from '../src/water.js'
import { arches } from '../src/route.js'

function flyFor(seconds, turn, pull, f = launch()) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) advance(f, turn, pull, STEP)
  return f
}

test('trim is a steady descending glide, diving adds airspeed', () => {
  const base = flyFor(3, 0, 0),
    dive = flyFor(3, 0, -1)
  assert.ok(Math.abs(base.v - launch().v) < 0.1 && base.y < 0)
  assert.ok(dive.v > base.v + 5 && dive.y < base.y - 20)
})

test('flaring converts speed to height, a prolonged low-speed flare stalls', () => {
  const f = flyFor(2, 0, 1)
  assert.ok(f.y > 5 && f.v < launch().v && f.climb > 0)
  flyFor(4, 0, 1, f)
  assert.ok(f.stall > 0.9 && f.climb < 0)
  flyFor(6, 0, -1, f)
  assert.ok(f.stall < 0.1 && f.v > 33)
})

test('left and right banks are symmetric and relax on release', () => {
  const a = flyFor(1, 1, 0),
    b = flyFor(1, -1, 0)
  assert.ok(a.x > 3 && a.bank > 0.8 && a.yaw > 0)
  assert.equal(a.x, -b.x)
  assert.equal(a.bank, -b.bank)
  assert.ok(Math.abs(flyFor(1, 0, 0, a).bank) < 0.02)
})

test('a boost ends, cannot be stacked, and recharges', () => {
  const f = launch()
  boost(f)
  flyFor(0.8, 0, 0, f)
  const remaining = f.burn
  boost(f)
  assert.equal(f.burn, remaining)
  assert.ok(f.v > 50)
  flyFor(1, 0, 0, f)
  boost(f)
  assert.equal(f.burn, 0)
  flyFor(5, 0, 0, f)
  assert.equal(f.boost, 1)
  boost(f)
  assert.ok(f.burn > 0)
})

const scene = new Scene(),
  map = new CollisionMap()
const canyon = buildCanyon(scene, map)
makeWater(scene, canyon.hanging, map)

function replay(stick) {
  const f = launch()
  for (let frame = 0; frame < 120 * 100; frame++) {
    const [turn, pull] = stick(frame)
    advance(f, turn, pull, STEP)
    const collision = map.contact(f)
    if (collision || f.d >= FINISH) return { f, collision }
  }
  assert.fail('route timed out')
}

test('flying into the bank or diving into the river ends the flight', () => {
  const bank = replay(() => [-1, 0]),
    slope = replay(() => [0, -1])
  const dive = replay((frame) => [0, frame < 180 ? 0 : -1])
  assert.ok(bank.collision && bank.f.d > 50 && bank.f.d < 300)
  assert.equal(dive.collision, '水面')
  assert.equal(bank.collision, '岩壁')
  assert.equal(slope.collision, '山坡')
  const reset = launch()
  assert.equal(reset.d, 0)
  assert.equal(map.hit(new Vector3(0, 0, 0)), null)
})

test('the 3.24 km route is navigable through the stone spans using only steering', () => {
  // Keystroke windows are in tenths of a second. No direct position corrections.
  const strokes = [
    [194, 223, 1],
    [330, 360, -1],
    [400, 418, -1],
    [462, 485, -1],
    [587, 605, 1],
    [617, 644, 1],
    [732, 758, 1],
    [824, 844, -1],
  ]
  const { f, collision } = replay((frame) => {
    const time = frame / 12
    return [strokes.find(([start, end]) => time >= start && time < end)?.[2] ?? 0, 0]
  })
  assert.equal(collision, null)
  assert.ok(arches.every((a) => a.s + a.depth / 2 < f.d))
  assert.ok(f.d >= FINISH && f.time < 90)
})
