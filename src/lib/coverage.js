/**
 * The coverage map: for each country, a grid of squares and which of them
 * have Google's own Street View. Built once, offline, by
 * scripts/build-coverage.mjs into public/geo/coverage.json, so Move around
 * rounds can draw their random point only where there are photos, instead of
 * missing over and over in the empty parts of big countries.
 *
 * Squares are a fifteenth of a country's width (MIN_CELL_KM to MAX_CELL_KM
 * on a side), so every country has a few hundred at most. Each country's
 * entry is { s, w, dLat, dLng, rows, cols, bits }: the grid's south-west
 * corner, its square size in degrees, and one bit a square, row by row from
 * the south, in base64.
 */

export const MIN_CELL_KM = 2
export const MAX_CELL_KM = 50
const KM_PER_DEGREE = 111.195
const RAD = Math.PI / 180

const round = (v, places = 4) => Math.round(v * 10 ** places) / 10 ** places

/** The grid over a place made by makePlace, covering every part of it. */
export function gridFor(place) {
  let s = 90, w = Infinity, n = -90, e = -Infinity
  for (const { box } of place.parts) {
    s = Math.min(s, box[0]); w = Math.min(w, box[1]); n = Math.max(n, box[2]); e = Math.max(e, box[3])
  }
  const sideKm = Math.min(MAX_CELL_KM, Math.max(MIN_CELL_KM, Math.sqrt(place.area) / 15))
  const dLat = round(sideKm / KM_PER_DEGREE)
  // Squares stay about square on the ground at the grid's middle latitude.
  const dLng = round(dLat / Math.max(0.2, Math.cos(((s + n) / 2) * RAD)))
  return {
    s: round(s), w: round(w), dLat, dLng,
    rows: Math.max(1, Math.ceil(round((n - s) / dLat, 6))),
    cols: Math.max(1, Math.ceil(round((e - w) / dLng, 6))),
  }
}

/** Square `row`, `col` of a grid as [south, west, north, east]. */
export const cellBox = ({ s, w, dLat, dLng }, row, col) =>
  [round(s + row * dLat, 6), round(w + col * dLng, 6), round(s + (row + 1) * dLat, 6), round(w + (col + 1) * dLng, 6)]

/**
 * The squares (as row * cols + col) with any of the place in them: a 4×4 set
 * of points in the square is inside it, or one of its islands starts there.
 * `contains` is pickAreas' test, passed in to keep this file free of imports.
 */
export function cellsTouching(place, grid, contains) {
  const found = new Set()
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const [s, w, n, e] = cellBox(grid, row, col)
      for (let i = 0; i < 16 && !found.has(row * grid.cols + col); i++) {
        const point = { lat: s + ((Math.floor(i / 4) + 0.5) / 4) * (n - s), lng: w + (((i % 4) + 0.5) / 4) * (e - w) }
        if (contains(place, { lat: point.lat, lng: point.lng > 180 ? point.lng - 360 : point.lng })) {
          found.add(row * grid.cols + col)
        }
      }
    }
  }
  for (const { rings } of place.parts) {
    const [lng, lat] = rings[0][0]
    const row = Math.floor((lat - grid.s) / grid.dLat)
    const col = Math.floor((lng - grid.w) / grid.dLng)
    if (row >= 0 && row < grid.rows && col >= 0 && col < grid.cols) found.add(row * grid.cols + col)
  }
  return [...found].sort((a, b) => a - b)
}

/** A country's entry for the coverage file: its grid, and the squares with photos. */
export function encodeCells(grid, cells) {
  const bytes = new Uint8Array(Math.ceil((grid.rows * grid.cols) / 8))
  for (const i of cells) bytes[i >> 3] |= 1 << (i & 7)
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  const { s, w, dLat, dLng, rows, cols } = grid
  return { s, w, dLat, dLng, rows, cols, bits: btoa(text) }
}

/** The squares with photos in a country's entry, as [south, west, north, east]. */
export function decodeCells(entry) {
  const text = atob(entry.bits)
  const boxes = []
  for (let i = 0; i < entry.rows * entry.cols; i++) {
    if (text.charCodeAt(i >> 3) & (1 << (i & 7))) boxes.push(cellBox(entry, Math.floor(i / entry.cols), i % entry.cols))
  }
  return boxes
}
