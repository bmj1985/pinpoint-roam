import { haversineKm } from './geo'

/** How far from the start a Move around round has to let you walk, in metres. */
export const MIN_STRETCH_M = 200
/** The most panos looked up to walk one section, so a dense square can't run on. */
export const MAX_LOOKUPS = 30
/** The most lookups for one spot, counting the sections across gaps. */
export const MAX_SEARCH_LOOKUPS = 60
// Where to look for another section past a dead end: points this far on, each searched within GAP_SEARCH_M.
const GAP_PROBES_M = [40, 90]
const GAP_SEARCH_M = 40
/** The furthest past a dead end that another section is looked for, in metres. */
export const MAX_GAP_M = GAP_PROBES_M.at(-1) + GAP_SEARCH_M

const METRES_PER_DEGREE = 111_195

/** The point `metres` on from `to`, heading the way from `from` to `to`. */
function onwards(from, to, metres) {
  const north = to.lat - from.lat
  const east = (to.lng - from.lng) * Math.cos((to.lat * Math.PI) / 180)
  const length = Math.hypot(east, north) * METRES_PER_DEGREE
  if (!length) return null
  const k = metres / length
  return { lat: to.lat + north * k, lng: to.lng + (to.lng - from.lng) * k }
}

/** Counts lookups against a limit, and treats a failed one as finding nothing. */
function budget(limit) {
  let used = 0
  return {
    get spent() { return used >= limit },
    async use(find) {
      used++
      return Promise.resolve().then(find).catch(() => null)
    },
  }
}

/**
 * Walks the section `start` is on by its links, always carrying on from the
 * pano furthest from the start, so along one road it looks up about one photo
 * per step. Resolves with { far } once a pano `minM` away turns up, else with
 * the section's dead ends, as [pano before, dead end] pairs.
 */
async function walk(start, lookup, minM, lookups) {
  const metresFromStart = (pano) => haversineKm(start, pano) * 1000
  const seen = new Set([start.pano])
  const cameFrom = new Map()
  const toExplore = [start]
  const deadEnds = []
  let own = 0
  while (toExplore.length) {
    toExplore.sort((a, b) => metresFromStart(a) - metresFromStart(b))
    const pano = toExplore.pop()
    const unseen = pano.links.filter((id) => !seen.has(id))
    for (const id of unseen) {
      if (lookups.spent || own++ === MAX_LOOKUPS) return { far: false, deadEnds: [] }
      seen.add(id)
      const next = await lookups.use(() => lookup(id))
      if (!next) continue
      if (metresFromStart(next) >= minM) return { far: true }
      cameFrom.set(next.pano, pano)
      toExplore.push(next)
    }
    if (!pano.links.some((id) => cameFrom.get(id) === pano) && cameFrom.has(pano.pano)) {
      deadEnds.push([cameFrom.get(pano.pano), pano])
    }
  }
  return { far: false, deadEnds, seen }
}

/**
 * Whether you can walk at least `minM` from `start` (as the crow flies) along
 * Street View's links. `start`, and what `lookup(panoId)` resolves with, are
 * { pano, lat, lng, links }, where links are pano ids; `lookup` may resolve
 * with null, or fail, for a pano it can't find.
 */
export async function stretchesFar(start, lookup, minM = MIN_STRETCH_M) {
  return (await walk(start, lookup, minM, budget(MAX_LOOKUPS))).far
}

/**
 * Where a Move around round can start near `start`, so it doesn't land on a
 * short, cut-off section of a few photos: `start` itself when its section
 * stretchesFar, else a pano on a longer section straight on from one of its
 * dead ends, at most MAX_GAP_M across, found with `nearby(point, radiusM)`.
 * Resolves with null when there's neither.
 */
export async function findStretch(start, lookup, nearby, minM = MIN_STRETCH_M) {
  const lookups = budget(MAX_SEARCH_LOOKUPS)
  const here = await walk(start, lookup, minM, lookups)
  if (here.far) return start
  for (const [before, end] of here.deadEnds) {
    for (const metres of GAP_PROBES_M) {
      if (lookups.spent) return null
      const point = onwards(before, end, metres)
      const across = point && (await lookups.use(() => nearby(point, GAP_SEARCH_M)))
      if (!across || here.seen.has(across.pano)) continue
      if ((await walk(across, lookup, minM, lookups)).far) return across
      break
    }
  }
  return null
}
