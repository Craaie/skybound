import * as T from 'three'
import { CollisionMap, SUN } from './geometry.js'
import { launch, advance, boost, STEP, damp, clamp, smooth, FINISH } from './flight.js'
import { caveLight } from './route.js'
import { createPilot } from './pilot.js'
import { buildCanyon } from './terrain.js'
import { atmosphere } from './sky.js'
import { makeWater } from './water.js'
import { airflow, createWind } from './effects.js'
import { bakeDaylight } from './sunlight.js'
import { $, telemetry, showMessage } from './hud.js'

const canvas = $('world')
if (!canvas.getContext('webgl2', { antialias: true, alpha: false })) {
  $('loading').textContent = '需要 WebGL 2，请启用浏览器图形加速。'
  throw Error('WebGL 2 unavailable')
}
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.04
renderer.outputColorSpace = T.SRGBColorSpace
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(59, innerWidth / innerHeight, 0.055, 2940)
camera.rotation.order = 'YXZ'
scene.add(camera)
const skyLight = new T.HemisphereLight(0xfffaff, 0x8992aa, 1.98)
const sun = new T.DirectionalLight(0xffedd5, 2.52)
sun.position.copy(SUN).multiplyScalar(5)
const fill = new T.DirectionalLight(0xfff5e1, 1.07)
fill.position.set(-5, 3, 4)
scene.add(skyLight, sun, fill)

const collisions = new CollisionMap()
const canyon = buildCanyon(scene, collisions)
bakeDaylight(renderer, scene)
const sky = atmosphere(scene)
const water = makeWater(scene, canyon.hanging, collisions)
const pilot = createPilot(scene)
const air = airflow(scene, camera, pilot)
const wind = createWind()

let f = launch(),
  mode = 'ready',
  beforePause = 'ready',
  collision = ''
let time = 0,
  carry = 0,
  last = 0,
  lastUI = 0
let yaw = 0,
  pitch = f.pitch,
  roll = 0,
  pull = 0,
  turn = 0,
  boostView = 0
let intro = 0
const keys = new Set()
function state(next) {
  mode = next
  if (mode !== 'flying') {
    keys.clear()
    carry = 0
  }
  showMessage(mode, f, collision)
  wind.tick(f, mode)
  telemetry(f, mode, keys)
}
function restart() {
  // A click can leave focus on the restart button until the next paint.
  // Return keyboard input immediately, even for an Enter pressed in that gap.
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  f = launch()
  collision = ''
  intro = 0
  yaw = turn = pull = roll = boostView = 0
  pitch = f.pitch
  state('ready')
}
function pause() {
  if (mode === 'paused') {
    last = 0
    state(beforePause)
  } else if (mode === 'ready' || mode === 'flying') {
    beforePause = mode
    state('paused')
  }
}
function start() {
  wind.start()
  if (mode === 'ready') state('flying')
}
function toggleSound() {
  const audible = wind.toggle()
  $('sound').classList.toggle('inactive', !audible)
  $('sound').setAttribute('aria-label', audible ? '关闭音效' : '开启音效')
  wind.tick(f, mode)
}
canvas.addEventListener('pointerdown', start)
$('launch').onclick = start
$('restart').onclick = () => (mode === 'paused' ? pause() : restart())
$('pause').onclick = pause
$('sound').onclick = toggleSound
const controls = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space']
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (![...controls, 'KeyR', 'Escape', 'KeyM', 'Enter'].includes(e.code)) return
  if (e.code === 'Enter' && e.target instanceof HTMLButtonElement && !e.target.closest('[hidden]')) return
  e.preventDefault()
  if (e.repeat) return
  if (e.code === 'KeyR') {
    restart()
    return
  }
  if (e.code === 'Escape') {
    pause()
    return
  }
  if (e.code === 'KeyM') {
    toggleSound()
    return
  }
  if (e.code === 'Enter') {
    if (mode === 'paused') pause()
    else start()
    return
  }
  start()
  if (mode !== 'flying') return
  keys.add(e.code)
  if (e.code === 'Space') boost(f)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  if (mode === 'flying') pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'flying') pause()
  last = 0
})

function resize() {
  camera.aspect = innerWidth / innerHeight
  renderer.setPixelRatio(Math.min(1.7, devicePixelRatio, Math.sqrt(2950000 / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.updateProjectionMatrix()
}
resize()
addEventListener('resize', resize)

function physics(dt) {
  carry += dt
  while (carry >= STEP && mode === 'flying') {
    carry -= STEP
    const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const y = Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
    turn = damp(turn, x, 7, STEP)
    pull = damp(pull, y, 7, STEP)
    advance(f, x, y, STEP)
    collision = collisions.contact(f)
    if (collision) state('crash')
    else if (f.d >= FINISH) state('finish')
  }
}
function chase(dt, idle) {
  const speed = smooth(39, 77, f.v)
  pitch = damp(pitch, f.pitch, 6.7, dt)
  yaw = damp(yaw, f.yaw, 4.4, dt)
  roll = damp(roll, f.bank, 4.7, dt)
  boostView = damp(boostView, Number(f.burn > 0), 4, dt)
  const bob = idle ? 0.027 * Math.sin(time * 1.76) : 0.004 * Math.sin(time * 4)
  pilot.root.position.set(f.x, f.y + bob, -f.d)
  pilot.pose(f, time, pull, turn)
  const jitter = (speed + 0.5 * boostView + f.stall) * 0.002
  const incline = clamp(0.86 * pitch - 0.007, -1.03, 0.31)
  const elevation = -incline + 0.148
  const reveal = (1 - smooth(0, 1.35, intro)) * (1 - smooth(0, 0.52, f.time))
  const radius = (4.0 + 2.3 * reveal + 0.31 * speed + 0.09 * boostView) * Math.max(1, 1.18 / camera.aspect)
  const flat = radius * Math.cos(elevation)
  camera.position.set(
    f.x - flat * Math.sin(yaw),
    f.y + radius * Math.sin(elevation) + bob * 0.5,
    -f.d + flat * Math.cos(yaw),
  )
  camera.rotation.set(
    incline + jitter * Math.sin(time * 37),
    -yaw + jitter * Math.sin(time * 29),
    -roll * 0.239,
    'YXZ',
  )
  camera.fov = 62 + speed * 14 + boostView * 6
  camera.updateProjectionMatrix()
}
function draw(dt) {
  const idle = mode === 'ready'
  chase(dt, idle)
  canyon.update(camera, f.d)
  const dark = caveLight(f.d)
  sun.intensity = 2.52 * (1 - 0.89 * dark)
  skyLight.intensity = 1.98 * (1 - 0.5 * dark)
  sky(time, camera, dark)
  water(time, f.d)
  air(f, time, dt, idle)
  if (time - lastUI > 0.048 || !lastUI) {
    telemetry(f, mode, keys)
    wind.tick(f, mode)
    lastUI = time
  }
  renderer.render(scene, camera)
}
function frame(now) {
  const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 1 / 60
  last = now
  if (mode === 'ready' || mode === 'flying') {
    time += dt
    intro += dt
    if (mode === 'flying') physics(dt)
    draw(dt)
  }
  requestAnimationFrame(frame)
}
addEventListener('resize', () => draw(0))
state('ready')
draw(0)
$('loading').hidden = true
requestAnimationFrame(frame)
