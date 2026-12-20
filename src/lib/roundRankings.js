/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')
  return `${n}${suffix}`
}

/** Places for a list already sorted best first: the same value shares a place, and the next is skipped (1, 1, 3). */
function placed(list, valueOf) {
  let place = 0
  return list.map((item, i) => {
    if (i === 0 || valueOf(item) !== valueOf(list[i - 1])) place = i + 1
    return { ...item, place }
  })
}

/** The challenge's standings (best total first), each with its final place. */
export function finalRanking(standings) {
  return placed(standings, (p) => p.total)
}

/**
 * The standings ranked by one round's score. Each player keeps their final
 * place, and `round` is what they did in it. Anyone who didn't play the round
 * comes last, with no score or place. Equal scores stay in final order.
 */
export function roundRanking(standings, index) {
  const all = finalRanking(standings).map(({ place, ...p }) => {
    const round = p.rounds?.[index] ?? null
    return { ...p, round, score: round ? (round.score ?? 0) : null, finalPlace: place }
  })
  const played = all.filter((p) => p.round).sort((a, b) => b.score - a.score || a.finalPlace - b.finalPlace)
  const ranked = placed(played, (p) => p.score).map((p) => ({ ...p, winner: p.place === 1 && p.score > 0 }))
  const missing = all.filter((p) => !p.round).map((p) => ({ ...p, place: null, winner: false }))
  return [...ranked, ...missing]
}
