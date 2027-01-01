// With .js, so scripts/build-coverage.mjs can load this file in plain Node.
import { STREET_VIEW_COUNTRIES } from './streetViewCountries.js'
import { NO_MOVE_EXTRAS } from './noMoveCountries.js'
import { NO_MOVE } from './movement.js'
import { decodeCells } from './coverage.js'

/**
 * How strongly bigger places are favoured: each country (or US state) is
 * picked with weight area ** WEIGHT_EXPONENT. 1 would be "in proportion to
 * size", 0 "every place equally"; 0.5 gives small countries much better odds
 * than their size alone would, without making them as common as big ones.
 * A region can weigh its places its own way, like the World below.
 */
export const WEIGHT_EXPONENT = 0.5

/**
 * How the World weighs a country, in normal and No move rounds: its size
 * counts, but levels off. Germany is about 2.5 times as likely as Monaco, and
 * Russia only slightly ahead of Germany, so neither the many tiny countries
 * nor the few giants take over.
 */
export const worldWeight = (area) => 0.35 + (0.65 * area) / (area + 100_000)

/** Countries under this many km² are small. */
export const SMALL_KM2 = 50_000
/** The most small countries a World game of so many rounds can have: 1 of 3, 2 of 5, 4 of 10. */
export const mostSmall = (rounds) => Math.max(1, Math.round(rounds * 0.4))

const EARTH_RADIUS_KM = 6371
const RAD = Math.PI / 180

/**
 * The places each region picks from, and the area the spot must stay inside
 * ([south, west, north, east]): a country only partly in a region, such as
 * Russia in Europe, only counts for that part. With `varied`, small countries
 * and those of the last rounds are held back too (see pickPlace); the other
 * regions have too few places for that.
 */
export const PICK_AREAS = {
  world: { file: 'countries', names: STREET_VIEW_COUNTRIES, weigh: worldWeight, varied: true },
  usa: {
    file: 'us-states',
    // All 50 states and DC, Alaska and Hawaii included.
    exclude: new Set([
      'Puerto Rico', 'United States Virgin Islands', 'Guam', 'Commonwealth of the Northern Mariana Islands',
      'American Samoa',
    ]),
    // Panos may land on the coast just outside the simplified state lines, but
    // never inside Canada or Mexico.
    parent: 'United States of America',
  },
  europe: {
    file: 'countries',
    clip: [32, -32, 72, 60],
    names: new Set([
      'United Kingdom', 'Ireland', 'Iceland', 'Norway', 'Sweden', 'Finland', 'Denmark', 'Estonia', 'Latvia',
      'Lithuania', 'Poland', 'Germany', 'Netherlands', 'Belgium', 'Luxembourg', 'France', 'Spain', 'Portugal',
      'Italy', 'Switzerland', 'Austria', 'Czechia', 'Slovakia', 'Hungary', 'Slovenia', 'Croatia',
      'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Macedonia', 'Albania', 'Greece', 'Bulgaria', 'Romania',
      'Ukraine', 'Russia', 'Kosovo', 'Turkey', 'Cyprus',
      'Malta', 'Andorra', 'Monaco', 'San Marino', 'Liechtenstein', 'Faeroe Is.', 'Isle of Man', 'Jersey',
      'Åland',
    ]),
  },
  asia: {
    file: 'countries',
    clip: [-11, 25.5, 56, 150],
    names: new Set([
      'Turkey', 'Georgia', 'Israel', 'Palestine', 'Jordan', 'Lebanon', 'United Arab Emirates', 'Qatar', 'Oman',
      'Kazakhstan', 'Kyrgyzstan', 'Mongolia', 'India', 'Sri Lanka', 'Bangladesh', 'Bhutan', 'Nepal',
      'Thailand', 'Cambodia', 'Laos', 'Vietnam', 'Malaysia', 'Singapore', 'Indonesia', 'Philippines',
      'Japan', 'South Korea', 'Taiwan', 'Hong Kong', 'Macao',
    ]),
  },
  africa: {
    file: 'countries',
    // France counts only for Réunion and Mayotte, the parts inside this box.
    clip: [-36, -26, 38, 60],
    names: new Set([
      'South Africa', 'Lesotho', 'eSwatini', 'Botswana', 'Namibia', 'Kenya', 'Uganda', 'Rwanda',
      'Ghana', 'Nigeria', 'Senegal', 'Tunisia', 'São Tomé and Principe', 'France',
    ]),
    // Mostly outside the region, so the guess map keeps France itself grey.
    shadeGrey: new Set(['France']),
  },
}

/**
 * The pick area for a region. No move rounds also use people's own 360°
 * photos, which open up many more countries (the USA region stays the same).
 */
export function pickAreaConfig(regionKey, movement) {
  const key = PICK_AREAS[regionKey] ? regionKey : 'world'
  const config = PICK_AREAS[key]
  if (movement !== NO_MOVE || !config.names) return config
  const extras = key === 'world' ? Object.values(NO_MOVE_EXTRAS).flat() : NO_MOVE_EXTRAS[key]
  return { ...config, names: new Set([...config.names, ...extras]) }
}

/** Rings come as whole hundredths of a degree: a start point, then steps. */
export const decodeRing = (flat) => decodeScaledRing(flat, 100)

/** A ring in whole 1/scale degrees: a start point, then steps. */
export function decodeScaledRing(flat, scale) {
  const ring = []
  let x = 0
  let y = 0
  for (let i = 0; i < flat.length; i += 2) {
    x += flat[i]
    y += flat[i + 1]
    ring.push([x / scale, y / scale])
  }
  return ring
}

/** Signed area in km² (sinusoidal projection: x = lng·cos(lat), y = lat). */
function ringAreaKm2(ring) {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[j]
    const [x2, y2] = ring[i]
    sum += x1 * Math.cos(y1 * RAD) * y2 - x2 * Math.cos(y2 * RAD) * y1
  }
  return (Math.abs(sum) / 2) * (RAD * EARTH_RADIUS_KM) ** 2
}

/** Even-odd test against every ring of a polygon (its outline and holes). */
function inRings(rings, lng, lat) {
  let inside = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

const inBox = ([s, w, n, e], lng, lat) => lat >= s && lat <= n && lng >= w && lng <= e

/** Sutherland-Hodgman clip of a ring to a box; fine for any ring shape. */
function clipRing(ring, [s, w, n, e]) {
  const edges = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((b[0] - a[0]) * (s - a[1])) / (b[1] - a[1]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((b[0] - a[0]) * (n - a[1])) / (b[1] - a[1]), n]],
  ]
  let out = ring
  for (const [inside, cross] of edges) {
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const cur = input[i]
      const prev = input[(i + input.length - 1) % input.length]
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur))
        out.push(cur)
      } else if (inside(prev)) out.push(cross(prev, cur))
    }
    if (out.length < 3) return null
  }
  return out
}

function ringBox(ring) {
  let s = 90, w = 180, n = -90, e = -180
  for (const [x, y] of ring) {
    if (x < w) w = x
    if (x > e) e = x
    if (y < s) s = y
    if (y > n) n = y
  }
  return [s, w, n, e]
}

/** A place: its polygons (each with its box and area), total area and pick weight. */
export function makePlace(name, polygons, clip, weigh = (area) => area ** WEIGHT_EXPONENT) {
  const parts = []
  for (let rings of polygons) {
    if (clip) {
      const outline = clipRing(rings[0], clip)
      if (!outline) continue
      rings = [outline, ...rings.slice(1).map((h) => clipRing(h, clip)).filter(Boolean)]
    }
    const [outline, ...holes] = rings
    const area = ringAreaKm2(outline) - holes.reduce((sum, h) => sum + ringAreaKm2(h), 0)
    if (area > 0) parts.push({ rings, box: ringBox(outline), area })
  }
  const area = parts.reduce((sum, p) => sum + p.area, 0)
  return { name, parts, area, weight: weigh(area) }
}

/** Whether a point is inside a place. Outlines across the antimeridian run past 180°. */
export const contains = (place, { lat, lng }) =>
  place.parts.some(
    (p) =>
      (inBox(p.box, lng, lat) && inRings(p.rings, lng, lat)) ||
      (lng < 0 && inBox(p.box, lng + 360, lat) && inRings(p.rings, lng + 360, lat)),
  )

/**
 * A file of outlines, by its name in public/geo without ".json". They're
 * cached for good (see firebase.json), so the address carries their version,
 * from vite.config.js: new outlines get a new address.
 */
const geoUrl = (file) => {
  const { BASE_URL = '/', VITE_GEO_VERSION: version } = import.meta.env ?? {}
  return `${BASE_URL}geo/${file}.json${version ? `?v=${version}` : ''}`
}

const files = {}

/** Loads a shapes file from public/geo once (countries: about 110 KB gzipped). */
export function loadFile(file) {
  files[file] ??= fetch(geoUrl(file)).then((res) => {
    if (!res.ok) throw new Error(`Could not load ${file} outlines`)
    return res.json().then((shapes) =>
      shapes.map(({ name, polygons }) => ({ name, polygons: polygons.map((p) => p.map(decodeRing)) })),
    )
  })
  files[file].catch(() => delete files[file]) // let a later try fetch it again
  return files[file]
}

const outlines = {}

/** Every place in a shapes file, whole. Worked out once, as each region needs them, and the grey on the guess map too. */
export function loadOutlines(file) {
  outlines[file] ??= loadFile(file).then((shapes) => shapes.map((s) => makePlace(s.name, s.polygons)))
  outlines[file].catch(() => delete outlines[file])
  return outlines[file]
}

/** Gives a place its squares of the coverage map, which are only worked out once a round picks that place. */
function addCells(place, entry) {
  let cells
  Object.defineProperty(place, 'cells', {
    enumerable: true,
    get: () => (cells ??= decodeCells(entry)),
  })
}

let coverageFile

/** The coverage map (see coverage.js), or null when there is none. Fails if it can't be fetched, so a later try can. */
function loadCoverage() {
  coverageFile ??= fetch(geoUrl('coverage')).then((res) => (res.ok ? res.json() : null))
  coverageFile.catch(() => (coverageFile = undefined))
  return coverageFile
}

let bordersIndex
const borderTiles = {}

/** The index of the exact borders (see scripts/build-borders.mjs): the countries in them, and which tiles exist. */
function loadBordersIndex() {
  bordersIndex ??= fetch(geoUrl('borders/index')).then((res) =>
    res.ok ? res.json().then((index) => ({ ...index, countries: new Set(index.countries), tiles: new Set(index.tiles) })) : null,
  )
  bordersIndex.catch(() => (bordersIndex = undefined))
  return bordersIndex
}

const tileKey = ({ lat, lng }, size) => `t${Math.floor(lat / size) * size}_${Math.floor(lng / size) * size}`

/** One tile of exact borders: each country's part of it, as a place. Null where there's no land border, as on Réunion: the rough outlines do there. */
function loadTile(key, { scale, tiles }) {
  if (!tiles.has(key)) return Promise.resolve(null)
  borderTiles[key] ??= fetch(geoUrl(`borders/${key}`)).then((res) => {
    if (!res.ok) throw new Error(`Could not load the borders in ${key}`)
    return res.json().then((tile) =>
      Object.fromEntries(Object.entries(tile).map(([name, polygons]) =>
        [name, makePlace(name, polygons.map((p) => p.map((r) => decodeScaledRing(r, scale))))])),
    )
  })
  borderTiles[key].catch(() => delete borderTiles[key])
  return borderTiles[key]
}

/** How near a land border (by the rough outlines) a photo has to be for the exact borders to be fetched, in km. */
export const BORDER_ZONE_KM = 10

const PROBES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]]
const probesAround = ({ lat, lng }, km) => {
  const dLat = km / 111
  const dLng = dLat / Math.max(0.1, Math.cos(lat * RAD))
  return PROBES.map(([y, x]) => ({ lat: lat + y * dLat, lng: lng + x * dLng }))
}

/**
 * Gets a photo's country checks ready: near a land border, fetches the tiles
 * of exact borders around it, so belongsTo and onLandOf use them there. Deep
 * inside the place picked, the rough outlines will do and nothing is fetched.
 * Only for regions of countries; if the borders can't be fetched, the rough
 * outlines are used.
 */
export async function prepareBorders(area, place, position) {
  if (area.config.file !== 'countries') return
  const zone = probesAround(position, BORDER_ZONE_KM)
  const deep = zone.every((p) => contains(place, p)) && !area.others.some((o) => o.name !== place.name && zone.some((p) => contains(o, p)))
  if (deep) return
  const index = await loadBordersIndex().catch(() => null)
  if (!index) return
  // The tiles of the photo and of the points onLandOf tries around it.
  const keys = [...new Set(probesAround(position, COAST_KM).map((p) => tileKey(p, index.tile)))]
  const loaded = await Promise.all(keys.map((key) => loadTile(key, index).then((tile) => [key, tile], () => null)))
  area.borders ??= {
    tile: index.tile,
    tiles: new Map(),
    has: (name) => index.countries.has(name),
    // geoBoundaries counts a few places as part of a bigger country (Hong Kong and Macao in
    // China, Northern Cyprus in Cyprus): their own rough outlines, and a little off them, stay theirs.
    unlisted: area.others.filter((o) => !index.countries.has(o.name)),
  }
  for (const entry of loaded) if (entry) area.borders.tiles.set(...entry)
}

/**
 * Whether a point is inside a place: by the exact borders, where its tile has
 * been fetched (see prepareBorders), else by the rough outline. Stricter than
 * belongsTo, which also takes a coast just off every outline.
 */
export function within(area, place, position) {
  const borders = area.borders
  const tile = borders?.has(place.name) && borders.tiles.get(tileKey(position, borders.tile))
  if (!tile) return contains(place, position)
  if (!tile[place.name] || !contains(tile[place.name], position)) return false
  return !borders.unlisted.some((c) => c.name !== place.name && nearOutline(c, position))
}

/** Whether a point is in a place or within a few km of its outline. */
const nearOutline = (place, position) => probesAround(position, COAST_KM).some((p) => contains(place, p))

const regions = {}

/**
 * The places a region picks from, with their weights, plus the outlines a
 * spot must not land in (every other country, or for the USA every other
 * state and every country but the USA).
 */
export function loadPickArea(regionKey, movement) {
  const config = pickAreaConfig(regionKey, movement)
  const key = `${regionKey}:${movement === NO_MOVE}`
  regions[key] ??= (async () => {
    const shapes = await loadFile(config.file)
    const places = shapes
      .filter((s) => (!config.names || config.names.has(s.name)) && !config.exclude?.has(s.name))
      .map((s) => makePlace(s.name, s.polygons, config.clip, config.weigh))
      .filter((p) => p.area > 0)
    // Move around rounds draw points only in squares with Google's own photos, where the map has them.
    // A round can make do without the map, but then this area isn't kept, so the next round asks for it again.
    let complete = true
    const coverage = movement === NO_MOVE ? null : await loadCoverage().catch(() => ((complete = false), null))
    for (const place of places) {
      const entry = coverage?.countries?.[place.name]
      if (entry) addCells(place, entry)
    }
    const others = [...(await loadOutlines(config.file))]
    if (config.file !== 'countries') {
      others.push(...(await loadOutlines('countries')).filter((c) => c.name !== config.parent))
    }
    const totalWeight = places.reduce((sum, p) => sum + p.weight, 0)
    return { config, places, others, totalWeight, complete }
  })()
  // Only a complete area is kept for the visit. After a failed download (a bad
  // connection, say) the next round tries again, instead of every later round
  // falling back to the old boxes in regions.js.
  const loading = regions[key]
  const forget = () => regions[key] === loading && delete regions[key]
  loading.then((area) => area.complete || forget(), forget)
  return loading
}

/**
 * A place, with odds in proportion to its weight. `taken` names the places the
 * game already has, `recent` those of the rounds before it, and `rounds` is the
 * game's length: none of the taken or recent ones comes up, nor another small
 * one once the game has its share. When that leaves nothing, only the taken
 * ones are kept out, and when they're all taken, any will do.
 */
export function pickPlace({ places }, { taken = new Set(), recent = [], rounds = Infinity } = {}) {
  const small = (p) => p.area < SMALL_KM2
  const enoughSmall = places.filter((p) => small(p) && taken.has(p.name)).length >= mostSmall(rounds)
  const untaken = places.filter((p) => !taken.has(p.name))
  const fresh = untaken.filter((p) => !recent.includes(p.name) && !(enoughSmall && small(p)))
  const free = [fresh, untaken, places].find((list) => list.length)
  return drawByWeight(free)
}

/** One of a list, with odds in proportion to its weight. */
export function drawByWeight(list, random = Math.random) {
  let r = random() * list.reduce((sum, p) => sum + p.weight, 0)
  return list.find((p) => (r -= p.weight) < 0) ?? list[list.length - 1]
}

/** A random point in a box, uniform by area on the ground; longitudes past 180° wrap round. */
function randomPointInBox([s, w, n, e]) {
  const sinS = Math.sin(s * RAD)
  const lat = Math.asin(sinS + Math.random() * (Math.sin(n * RAD) - sinS)) / RAD
  const lng = w + Math.random() * (e - w)
  return { lat, lng: lng > 180 ? lng - 360 : lng }
}

const cellWeights = new WeakMap()

/** A square of the coverage map, with odds by its area on the ground. */
function pickCell(cells) {
  let weights = cellWeights.get(cells)
  if (!weights) {
    weights = cells.map(([s, , n]) => Math.sin(n * RAD) - Math.sin(s * RAD))
    weights.total = weights.reduce((sum, x) => sum + x, 0)
    cellWeights.set(cells, weights)
  }
  let r = Math.random() * weights.total
  return cells[weights.findIndex((x) => (r -= x) < 0)] ?? cells[cells.length - 1]
}

const CELL_TRIES = 100

/**
 * A uniformly random point inside a place (by area). With a coverage map
 * (place.cells), only in its squares with photos, still inside the place.
 */
export function randomPointInPlace(place) {
  if (place.cells?.length) {
    for (let i = 0; i < CELL_TRIES; i++) {
      const point = randomPointInBox(pickCell(place.cells))
      if (contains(place, point)) return point
    }
  }
  let r = Math.random() * place.area
  const part = place.parts.find((p) => (r -= p.area) < 0) ?? place.parts[place.parts.length - 1]
  const [s, w, n, e] = part.box
  const sinS = Math.sin(s * RAD)
  const sinN = Math.sin(n * RAD)
  for (let i = 0; i < 500; i++) {
    const lat = Math.asin(sinS + Math.random() * (sinN - sinS)) / RAD
    const lng = w + Math.random() * (e - w)
    if (inRings(part.rings, lng, lat)) return { lat, lng: lng > 180 ? lng - 360 : lng }
  }
  // A sliver the sampling keeps missing: fall back to a corner of its outline.
  const [lng, lat] = part.rings[0][0]
  return { lat, lng: lng > 180 ? lng - 360 : lng }
}

/** How far to look for a pano around a point in this place, in metres. */
export const searchRadiusM = (place) => Math.min(100, Math.max(5, Math.sqrt(place.area) / 4)) * 1000


/**
 * Whether a pano belongs to the chosen place: inside its outline or, since the
 * outlines are simplified, off any outline (a coastline) but still in the
 * region and inside no other place.
 */
export function belongsTo(area, place, position) {
  if (within(area, place, position)) return true
  if (area.config.clip && !inBox(area.config.clip, position.lng, position.lat)) return false
  return !area.others.some((o) => o.name !== place.name && within(area, o, position))
}

const COAST_KM = 3

/**
 * A stricter check for people's own photos, which can be taken far out at sea:
 * inside the place's outline, or within a few km of it and in no other place.
 */
export function onLandOf(area, place, position) {
  if (within(area, place, position)) return true
  if (!belongsTo(area, place, position)) return false
  const dLat = COAST_KM / 111
  const dLng = dLat / Math.max(0.1, Math.cos(position.lat * RAD))
  return [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]].some(([y, x]) =>
    within(area, place, { lat: position.lat + y * dLat, lng: position.lng + x * dLng }),
  )
}

let everywhere

/**
 * The country a place is in, by its name in the outlines, or null out at sea.
 * Near a land border it goes by the exact borders, like the picking does.
 */
export async function countryAt(position) {
  const outs = await loadOutlines('countries')
  everywhere ??= { config: { file: 'countries' }, places: outs, others: outs }
  const near = (km) => outs.filter((o) => probesAround(position, km).some((p) => contains(o, p)))
  // Closer in too: Macao is small enough to slip between points 10 km apart.
  const around = [...new Set([...near(COAST_KM), ...near(BORDER_ZONE_KM)])]
  if (around.length < 2) return around[0]?.name ?? null
  await prepareBorders(everywhere, around[0], position)
  // The smallest, as China's exact borders take in Macao.
  const [inside] = around.filter((o) => within(everywhere, o, position)).sort((a, b) => a.area - b.area)
  const country = inside ?? around.find((o) => contains(o, position))
  return (country ?? near(COAST_KM)[0] ?? around[0]).name
}
