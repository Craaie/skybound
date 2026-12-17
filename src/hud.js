import { way, stream, arches, width } from './route.js'
import { FINISH, clamp } from './flight.js'

export const $ = (id) => document.getElementById(id)
const compass = $('bearing').getContext('2d')
const map = $('map').getContext('2d')
const segments = Array.from({ length: 16 }, () => $('charge').appendChild(document.createElement('i')))
const keycaps = [...document.querySelectorAll('kbd')]
const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
function bearing(angle) {
  const g = compass
  g.clearRect(0, 0, 800, 110)
  g.textAlign = 'center'
  g.lineCap = 'round'
  g.lineWidth = 2
  g.fillStyle = g.strokeStyle = 'white'
  for (let i = -135; i <= 135; i += 5) {
    const x = 400 + 7.3 * (i - angle)
    if (x < 0 || x > 800) continue
    g.globalAlpha = clamp(1.7 - Math.abs(x - 400) / 210, 0, 1)
    g.beginPath()
    g.moveTo(x, 58)
    g.lineTo(x, i % 15 === 0 ? 78 : 68)
    g.stroke()
    if (i % 15) continue
    const major = i % 45 === 0
    g.font = major ? 'bold 30px Arial' : '500 21px Arial'
    g.fillText(major ? names[(i / 45 + 8) % 8] : (i + 360) % 360, x, 44)
  }
  g.globalAlpha = 1
  g.fillStyle = '#ff6b31'
  g.beginPath()
  g.moveTo(389, 102)
  g.lineTo(411, 102)
  g.lineTo(400, 85)
  g.fill()
}
function minimap(f) {
  const g = map
  g.clearRect(0, 0, 360, 360)
  g.save()
  g.translate(180, 180)
  function circle(r, color, w) {
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    if (w) {
      g.lineWidth = w
      g.strokeStyle = color
      g.stroke()
    } else {
      g.fillStyle = color
      g.fill()
    }
  }
  circle(173, 'rgba(9,34,47,.57)')
  g.clip()
  g.save()
  const scale = 0.54
  g.translate(0, 65)
  g.rotate(-f.yaw)
  const pt = (x, d) => [(x - f.x) * scale, (f.d - d) * scale]
  function path(fn, color, lineWidth) {
    g.beginPath()
    for (let i = -600; i < 600; i += 8) {
      const d = f.d + i
      g.lineTo(...pt(fn(d), d))
    }
    g.strokeStyle = color
    g.lineWidth = lineWidth
    g.stroke()
  }
  path(way, '#a9ccd329', 177)
  path(way, '#9cc7bb47', 121)
  path(stream, '#65e4f68c', 13)
  g.setLineDash([6, 8])
  path(way, '#efffffdf', 3.3)
  g.setLineDash([])
  for (const a of arches) {
    const points = pt(way(a.s), a.s)
    g.fillStyle = '#fbf6da'
    g.fillRect(points[0] - 17, points[1] - 3, 34, 6)
  }
  g.restore()
  for (let i = 0; i < 60; i++) {
    g.fillStyle = i % 15 === 0 ? '#fff' : '#ffffff77'
    g.fillRect(-1, 150, 2, i % 5 === 0 ? 12 : 5)
    g.rotate(Math.PI / 30)
  }
  circle(173, '#ffffffaf', 3)
  g.translate(0, 65)
  g.beginPath()
  g.moveTo(0, -29)
  g.lineTo(20, 19)
  g.lineTo(0, 10)
  g.lineTo(-20, 19)
  g.closePath()
  g.lineWidth = 4
  g.strokeStyle = 'white'
  g.stroke()
  g.fillStyle = '#ff6938'
  g.fill()
  g.restore()
}

export function telemetry(f, mode, keys) {
  bearing((f.yaw * 180) / Math.PI)
  minimap(f)
  $('speed').textContent = Math.round(f.v * 3.6)
  $('alt').textContent = Math.round(1280 + f.y).toLocaleString('en-US')
  $('progress').textContent = (Math.min(FINISH, f.d) / 1000).toFixed(2)
  $('cue').textContent =
    mode !== 'flying'
      ? ''
      : f.stall > 0.53
        ? '失速 · 轻压 W 俯冲'
        : f.burn
          ? '加速中'
          : Math.abs(f.x - way(f.d)) > width(f.d) * 0.95
            ? '返回峡谷'
            : ''
  segments.forEach((v, i) => v.classList.toggle('charged', i < Math.floor(f.boost * 16)))
  keycaps.forEach((k) =>
    k.classList.toggle('active', keys.has(k.innerText === 'Space' ? 'Space' : 'Key' + k.innerText)),
  )
}
export function showMessage(mode, f, collision) {
  const paused = mode === 'paused',
    finish = mode === 'finish'
  $('launch').hidden = mode !== 'ready'
  $('message').hidden = !['paused', 'crash', 'finish'].includes(mode)
  $('pause').classList.toggle('inactive', paused)
  $('pause').setAttribute('aria-label', paused ? '继续飞行' : '暂停游戏')
  $('pause').title = paused ? '继续 (Esc)' : '暂停 (Esc)'
  $('pause').hidden = mode === 'crash' || finish
  if ($('message').hidden) return
  $('status').textContent = paused ? 'PAUSED' : finish ? 'FLIGHT COMPLETE' : 'FLIGHT ENDED'
  $('title').textContent = paused ? '飞行暂停' : finish ? '穿越峡谷' : '飞行坠毁'
  $('stat').textContent = paused
    ? '沿河谷飞行，穿过岩拱和山洞'
    : (finish ? '抵达终点' : '撞上' + collision) +
      '　·　航程 ' +
      Math.min(FINISH, Math.round(f.d)) +
      ' m　·　' +
      f.time.toFixed(1) +
      ' s'
  $('restart').textContent = paused ? '继续飞行　Esc' : '重新开始　R'
}
