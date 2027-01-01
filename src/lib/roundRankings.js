/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')
  return `${n}${suffix}`
}

/** How many rounds a result has; Firebase gives lists as arrays or as objects keyed by index. */
export const roundsPlayed = (rounds) => (Array.isArray(rounds) ? rounds.filter(Boolean).length : Object.keys(rounds ?? {}).length)

/**
 * Whether a player's result counts in a challenge of `rounds` rounds: they
 * played every one. Opening the leaderboard afterwards (which saves
 * finishedAt) isn't needed, so closing the page on the last result, or the
 * challenge closing first, loses nobody their place.
 */
export const hasFinished = (result, rounds) =>
  Boolean(result?.finishedAt) || (rounds > 0 && roundsPlayed(result?.rounds) >= rounds)

/** A round with no guess counts as this far off: half way round the world, the farthest a pin can be. */
const FARTHEST_KM = Math.PI * 6371
const roundKm = (round) => (round && !round.timedOut && round.distanceKm != null ? round.distanceKm : FARTHEST_KM)
/** How far off a player was over the whole challenge, for splitting equal totals. */
export const totalKm = (player) => (player.rounds ?? []).reduce((sum, r) => sum + roundKm(r), 0)

/** Higher score first, and on the same score the shorter distance: the tiebreaker. */
const better = (a, b) => b.score - a.score || a.km - b.km

/**
 * Places for a list already sorted with `better`: only the same score and the
 * same distance share a place, and the next is skipped (1, 1, 3).
 */
function placed(list) {
  let place = 0
  return list.map((item, i) => {
    if (i === 0 || better(item, list[i - 1]) !== 0) place = i + 1
    return { ...item, place }
  })
}

/** Sorts players by total, then by the shorter total distance. Equal ones keep their order. */
export const byTotal = (players) =>
  players.map((p) => ({ p, score: p.total, km: totalKm(p) })).sort(better).map(({ p }) => p)

/** The challenge's standings (best total first, then shortest distance), each with its final place. */
export function finalRanking(standings) {
  const ranked = placed(byTotal(standings).map((p) => ({ ...p, score: p.total, km: totalKm(p) })))
  return ranked.map(({ score, km, ...p }) => p)
}

/**
 * The standings ranked by one round's score. Each player keeps their final
 * place, and `round` is what they did in it. Anyone who didn't play the round
 * comes last, with no score or place. Equal scores go to the shorter distance,
 * and stay in final order if that's the same too.
 */
export function roundRanking(standings, index) {
  const all = finalRanking(standings).map(({ place, ...p }) => {
    const round = p.rounds?.[index] ?? null
    return { ...p, round, score: round ? (round.score ?? 0) : null, km: roundKm(round), finalPlace: place }
  })
  const played = all.filter((p) => p.round).sort((a, b) => better(a, b) || a.finalPlace - b.finalPlace)
  const ranked = placed(played).map(({ km, ...p }) => ({ ...p, winner: p.place === 1 && p.score > 0 }))
  const missing = all.filter((p) => !p.round).map(({ km, ...p }) => ({ ...p, place: null, winner: false }))
  return [...ranked, ...missing]
}

/**
 * What the Final tab's map shows for each round: its answer, numbered, plus
 * your guess and the round winner's (every winner of a tie). Timed out rounds
 * have no pin, and a winning guess of yours shows once.
 */
export function finalMapPins(standings, locations, uid) {
  return locations.map(({ lat, lng }, index) => {
    const ranked = roundRanking(standings, index)
    const guesses = ranked
      .filter((p) => p.round && !p.round.timedOut && (p.id === uid || p.winner))
      .sort((a, b) => (b.id === uid) - (a.id === uid))
      .map((p) => ({ id: p.id, name: p.name, color: p.color, lat: p.round.lat, lng: p.round.lng, mine: p.id === uid, winner: p.winner }))
    return { label: String(index + 1), answer: { lat, lng }, guesses }
  })
}

/** The longest leaderboard that computers show in one column. */
const ONE_COLUMN = 10
/** A leaderboard's rows in one part, or a long one's (over `most` rows) in two of the same length, the left one first. */
export function inColumns(rows, most = ONE_COLUMN) {
  if (rows.length <= most) return [rows]
  const half = Math.ceil(rows.length / 2)
  return [rows.slice(0, half), rows.slice(half)]
}

/** How far up the Map / Satellite switch reaches from the map's bottom edge, with a margin. */
const SWITCH_ROOM = 56

/** Whether a card (as getBoundingClientRect gives it) runs down the map's left side. */
const onLeft = (card, map) => card.left - map.left < map.width * 0.1 && card.right - map.left < map.width / 2
/** A hidden card has no size: it counts as none. */
const shown = (card) => card && card.right - card.left > 0

/**
 * Padding that keeps a map's points clear of a card drawn over it (both
 * rectangles as getBoundingClientRect gives them) and of the Map / Satellite
 * switch: at the top right, or on a phone at the bottom. A card down the left side keeps the left clear; a
 * card along the bottom keeps the bottom clear, but always leaves 40% of the
 * map for the points.
 */
export function mapPadding(card, map, { switchAtBottom = false } = {}) {
  const pad = switchAtBottom ? { top: 40, left: 40, right: 40, bottom: 60 + SWITCH_ROOM } : { top: 60, left: 40, right: 40, bottom: 60 }
  if (!shown(card)) return pad
  if (onLeft(card, map)) return { ...pad, left: Math.round(card.right - map.left + 40) }
  const covered = map.bottom - card.top
  return { ...pad, bottom: Math.round(Math.min(Math.max(pad.bottom, covered + 40 + (switchAtBottom ? SWITCH_ROOM : 0)), map.height * 0.6)) }
}

/**
 * Where the Map / Satellite switch goes on a phone: the bottom centre of the map that
 * shows. Right of a card down the left side, or just above a card along the
 * bottom. x is its centre from the map's left edge; bottom is from the map's
 * bottom edge, both in pixels.
 */
export function switchSpot(card, map) {
  if (!shown(card)) return { x: map.width / 2, bottom: 24 }
  if (onLeft(card, map)) return { x: Math.round((card.right - map.left + map.width) / 2), bottom: 24 }
  return { x: map.width / 2, bottom: Math.round(map.bottom - card.top + 12) }
}
