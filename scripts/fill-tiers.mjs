/**
 * One-time: adds up challenges finished before the badges with levels existed.
 * Saves each player's right guesses per challenge (players/UID/right/CODE)
 * and close ones (players/UID/close/CODE), the countries they were in, their wins (players/UID/wins/CODE), and the
 * levels reached, dated by the game that reached them. Only adds; running it twice does no harm. Put the site and the
 * database rules live first, so no finished game falls in between.
 *
 *   npx firebase-tools database:get /challenges > challenges.json
 *   npx firebase-tools database:get /players > players.json
 *   node scripts/fill-tiers.mjs challenges.json players.json > changes.json
 *   npx firebase-tools database:update / changes.json
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The update to make: { "players/UID/right/CODE": 3, … }. `lib` is src/lib/badges.js, countryFound and board. */
export async function fillTiers({ challenges, players, now = Date.now() }, { TRACKS, board, countryFound, countryKey, gameBadges, winBadges }) {
  const levels = new Set(TRACKS.flatMap((t) => t.tiers.map((tier) => tier.id)))
  const games = [] // every finished game, with the country of each round pinned right
  for (const [code, challenge] of Object.entries(challenges ?? {})) {
    const { locations, results, closesAt } = challenge
    const closed = closesAt <= now
    // Once it has closed, also those who played every round but never opened the leaderboard.
    const done = new Set(closed ? board(challenge).map((p) => p.id) : [])
    for (const [uid, result] of Object.entries(results ?? {})) {
      if (!result.finishedAt && !done.has(uid)) continue
      const countries = []
      for (const [i, guess] of Object.entries(result.rounds ?? {})) {
        countries.push(guess && locations?.[i] ? await countryFound(guess, locations[i]) : null)
      }
      games.push({ code, uid, at: result.finishedAt ?? closesAt, countries, rounds: Object.values(result.rounds ?? {}).filter(Boolean) })
    }
  }
  games.sort((a, b) => a.at - b.at)
  const changes = {}
  for (const uid of new Set(games.map((g) => g.uid))) {
    const mine = games.filter((g) => g.uid === uid)
    const saved = players?.[uid] ?? {}
    // Start from what came from challenges since deleted, then play the games again in order.
    const codes = new Set(mine.map((g) => g.code))
    const keys = new Set(mine.flatMap((g) => g.countries.filter(Boolean).map(countryKey)))
    const without = (from, drop) => Object.fromEntries(Object.entries(from ?? {}).filter(([key]) => !drop.has(key)))
    const so = { badges: { ...saved.badges }, right: without(saved.right, codes), close: without(saved.close, codes), countries: without(saved.countries, keys) }
    for (const { code, at, countries, rounds } of mine) {
      const earned = gameBadges({ code, rounds, total: 0, countries }, so)
      if (earned.right) so.right[code] = earned.right
      if (earned.right && saved.right?.[code] !== earned.right) changes[`players/${uid}/right/${code}`] = earned.right
      so.close[code] = earned.close
      for (const [range, n] of Object.entries(earned.close)) {
        if (saved.close?.[code]?.[range] !== n) changes[`players/${uid}/close/${code}/${range}`] = n
      }
      for (const key of earned.countries) {
        so.countries[key] = true
        if (!saved.countries?.[key]) changes[`players/${uid}/countries/${key}`] = true
      }
      for (const id of earned.badges.filter((id) => levels.has(id))) so.badges[id] = changes[`players/${uid}/badges/${id}`] = at
    }
  }
  const closed = Object.entries(challenges ?? {}).filter(([, c]) => c.closesAt <= now).sort(([, a], [, b]) => a.closesAt - b.closesAt)
  const records = {} // each winner's wins and badges so far
  for (const [code, challenge] of closed) {
    const standings = board(challenge)
    for (const { id: uid, place } of standings) {
      const so = (records[uid] ??= { wins: { ...players?.[uid]?.wins }, badges: { ...players?.[uid]?.badges } })
      const { win, badges } = winBadges(code, { closed: true, players: standings.length, myPlace: place }, so)
      if (!win) continue
      so.wins[code] = changes[`players/${uid}/wins/${code}`] = standings.length
      for (const id of badges) so.badges[id] = changes[`players/${uid}/badges/${id}`] = challenge.closesAt
    }
  }
  return changes
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
  const root = fileURLToPath(new URL('../', import.meta.url))
  // The game's own code, loaded through Vite, with its outlines read from disk.
  globalThis.fetch = async (url) => ({ ok: true, json: async () => read(`${root}public${url}`) })
  const { createServer } = await import('vite')
  const vite = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const { board } = await vite.ssrLoadModule('/src/lib/pastChallenges.js')
    const lib = { board, ...(await vite.ssrLoadModule('/src/lib/badges.js')), ...(await vite.ssrLoadModule('/src/lib/places.js')) }
    const changes = await fillTiers({ challenges: read(process.argv[2]), players: read(process.argv[3]) }, lib)
    console.log(JSON.stringify(changes))
    const paths = Object.keys(changes)
    for (const [n, uid] of [...new Set(paths.map((p) => p.split('/')[1]))].entries()) {
      const mine = (kind) => paths.filter((p) => p.startsWith(`players/${uid}/${kind}/`))
      const right = mine('right').reduce((sum, p) => sum + changes[p], 0)
      const close = [1, 10, 100].map((m) => mine('close').filter((p) => p.endsWith(`/mi${m}`)).reduce((sum, p) => sum + changes[p], 0))
      console.error(`Player ${n + 1}: adds ${right} right guesses, ${close.join('/')} within 1 / 1 to 10 / 10 to 100 miles, ${mine('countries').length} countries, ${mine('wins').length} wins, ${mine('badges').map((p) => p.split('/')[3]).join(', ') || 'no badges'}`)
    }
  } finally {
    await vite.close()
  }
}
