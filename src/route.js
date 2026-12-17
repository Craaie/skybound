import { mix, smooth } from './flight.js'

// The valley, the stream and the lip of the canyon have independent meanders.
function profile(knots) {
  return (s) => {
    let i = 1
    while (i < knots.length - 1 && s > knots[i][0]) i++
    const [a, x] = knots[i - 1],
      [b, y] = knots[i]
    return mix(x, y, smooth(a, b, s))
  }
}

export const way = profile([
  [-100, 0],
  [90, 0],
  [205, -16],
  [420, 52],
  [676, -32],
  [920, 48],
  [1170, 108],
  [1380, 54],
  [1680, -62],
  [1980, -148],
  [2220, -96],
  [2460, 8],
  [2660, -14],
  [2930, 80],
  [3240, 12],
  [3900, 0],
])
export const width = profile([
  [-100, 98],
  [110, 105],
  [235, 150],
  [375, 115],
  [535, 109],
  [750, 90],
  [913, 130],
  [1140, 94],
  [1280, 84],
  [1510, 132],
  [1700, 92],
  [1960, 105],
  [2210, 115],
  [2360, 86],
  [2670, 148],
  [2920, 108],
  [3280, 154],
  [4020, 96],
])
const offset = profile([
  [-100, 0],
  [25, 8],
  [143, -63],
  [250, 23],
  [330, 39],
  [420, 0],
  [550, -38],
  [704, 8],
  [810, 25],
  [964, -42],
  [1100, 12],
  [1280, 4],
  [1470, 50],
  [1650, -24],
  [1780, 22],
  [1900, 0],
  [2110, -33],
  [2270, 25],
  [2400, 0],
  [2690, 60],
  [2880, -29],
  [3000, 0],
  [3200, 40],
  [3760, 0],
])
const channel = (s) => way(s) + offset(s) + 5 * Math.sin(0.047 * s)
const channelWidth = (s) =>
  26 +
  6 * Math.sin(s * 0.022 + 1.4) +
  3.2 * Math.sin(s * 0.043) +
  9 * smooth(110, 228, s) * (1 - smooth(242, 300, s))
export const river = (s) => -106 - s * 0.215 + Math.sin(s * 0.008) * 4
export const wall = (s, side) =>
  way(s) + side * (width(s) + 10 * Math.sin(s * 0.034 + side * 2) + 7 * Math.cos(s * 0.053))
export const arches = [
  { s: 420, half: 93, rise: 148, depth: 32, crown: 34 },
  { s: 1215, half: 66, rise: 145, depth: 175, crown: 139 },
  { s: 1890, half: 74, rise: 153, depth: 44, crown: 48 },
  { s: 2400, half: 71, rise: 148, depth: 236, crown: 172 },
  { s: 3010, half: 86, rise: 153, depth: 39, crown: 28 },
]
export const waterfalls = [
  [-1, 248, 168, 31],
  [1, 365, 101, 13],
  [1, 825, 179, 26],
  [-1, 1080, 171, 18],
  [-1, 1510, 267, 32],
  [1, 1720, 142, 22],
  [1, 2133, 215, 34],
  [-1, 2770, 201, 43],
  [1, 3150, 190, 20],
]
// Enlarge the bank on the falling-water side only. Both the solid ground and
// the moving water share these cross-sections, including the plunge pools.
function pool(d) {
  let opening = 0
  for (const [side, s, , w] of waterfalls) {
    const delta = d - s + 11 + w * 0.215
    if (Math.abs(delta) > 104) continue
    const radius = 18 + w * 0.82
    const edge = wall(s, side) - side * 22
    const gap = Math.max(0, side * (edge - channel(d)) - channelWidth(d))
    opening += side * gap * Math.exp(-((delta / radius) ** 2)) * smooth(104, 75, Math.abs(delta))
  }
  return opening * 0.5
}
export const stream = (s) => channel(s) + pool(s)
export const breadth = (s) => channelWidth(s) + Math.abs(pool(s))

export function caveLight(s) {
  let dim = 0
  for (const a of arches)
    if (a.depth > 100) dim = Math.max(dim, 1 - smooth(a.depth * 0.5 - 18, a.depth * 0.5 + 22, Math.abs(s - a.s)))
  return dim
}
