/**
 * Dates every saved badge by the game that earned it: when the player finished that game, not when a board was opened or
 * the database was updated. Changes only dates that are wrong, never adds a badge; running it twice does no harm.
 *
 *   npx firebase-tools database:get / > live.json        (private player data: keep it out of the repository)
 *   node scripts/date-badges.mjs live.json > changes.json
 *   npx firebase-tools database:update / changes.json
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The first of some games, oldest first, to bring a total of `count(game)` to `at`. */
function reaching(games, count, at, start = 0) {
  let total = start
  return games.find((g) => (total += count(g)) >= at)
}

/** { changes: { "players/UID/badges/ID": time }, unknown: [paths with no date to be found] }. `lib` is src/lib/badges.js and countryFound. */
export async function badgeDates({ challenges, players, checks }, { TRACKS, countryFound, countryKey, gameBadges }) {
  const changes = {}
  const unknown = []
  /** When a game was played: when it was finished, else its last guess, else (played, but never saved as finished) when it closed. */
  const playedAt = (code, uid) => {
    const guesses = Object.values(checks?.[code]?.[uid] ?? {}).map((c) => c?.guessedAt).filter(Boolean)
    return challenges?.[code]?.results?.[uid]?.finishedAt ?? (guesses.length ? Math.max(...guesses) : null) ?? challenges?.[code]?.closesAt
  }
  for (const [uid, saved] of Object.entries(players ?? {})) {
    if (!saved.badges) continue
    const codes = new Set([...Object.keys(saved.right ?? {}), ...Object.keys(saved.close ?? {}), ...Object.keys(saved.wins ?? {})])
    for (const [code, c] of Object.entries(challenges ?? {})) if (c.results?.[uid]) codes.add(code)
    const games = []
    const lost = [] // games with no time left anywhere
    const pinned = new Set()
    for (const code of codes) {
      const { locations, results, settings } = challenges?.[code] ?? {}
      const result = results?.[uid]
      const rounds = Object.values(result?.rounds ?? {}).filter(Boolean)
      if (result && !result.finishedAt && rounds.length < (settings?.rounds ?? 1)) continue // never finished
      const countries = []
      for (const [i, guess] of Object.entries(result?.rounds ?? {})) {
        const country = guess && locations?.[i] ? await countryFound(guess, locations[i]) : null
        if (country && saved.countries?.[countryKey(country)]) countries.push(countryKey(country))
      }
      const at = playedAt(code, uid)
      if (at) countries.forEach((c) => pinned.add(c))
      ;(at ? games : lost).push({ code, at, countries, rounds, total: result?.total ?? 0 })
    }
    games.sort((a, b) => a.at - b.at)
    const seen = new Set()
    for (const g of games) {
      g.newCountries = g.countries.filter((c) => !seen.has(c) && seen.add(c)).length
      g.once = gameBadges({ ...g, countries: [] }, {}).badges
    }
    const counts = (track, g) => track.count({
      right: { a: saved.right?.[g.code] ?? 0 }, close: { a: saved.close?.[g.code] ?? {} }, wins: { a: saved.wins?.[g.code] ?? 0 },
    })
    const earnedBy = (id) => {
      if (id === 'first-win') return games.find((g) => saved.wins?.[g.code])
      if (id === 'spot-on' || id === 'perfect') return games.find((g) => g.once.includes(id))
      const track = TRACKS.find((t) => t.tiers.some((tier) => tier.id === id))
      if (!track) return null
      const { at } = track.tiers.find((tier) => tier.id === id)
      const places = track.id === 'countries'
      const count = places ? (g) => g.newCountries : (g) => counts(track, g)
      const missing = places ? track.count(saved) - pinned.size : lost.reduce((sum, g) => sum + count(g), 0)
      const game = reaching(games, count, at)
      // What a lost game added could have come first or last: only sure if that makes no difference.
      return game === reaching(games, count, at, missing) ? game : null
    }
    for (const [id, was] of Object.entries(saved.badges)) {
      const path = `players/${uid}/badges/${id}`
      const game = earnedBy(id)
      if (!game) unknown.push(path)
      else if (game.at !== was) changes[path] = game.at
    }
  }
  return { changes, unknown }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
  const root = fileURLToPath(new URL('../', import.meta.url))
  // The game's own code, loaded through Vite, with its outlines read from disk.
  globalThis.fetch = async (url) => ({ ok: true, json: async () => read(`${root}public${url.split('?')[0]}`) })
  const { createServer } = await import('vite')
  const vite = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const lib = { ...(await vite.ssrLoadModule('/src/lib/badges.js')), ...(await vite.ssrLoadModule('/src/lib/places.js')) }
    const live = read(process.argv[2])
    const { changes, unknown } = await badgeDates(live, lib)
    console.log(JSON.stringify(changes))
    const day = (at) => new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    for (const [uid, { badges }] of Object.entries(live.players ?? {})) {
      const name = Object.values(live.challenges ?? {}).map((c) => c.results?.[uid]?.name).find(Boolean) ?? uid
      for (const [id, was] of Object.entries(badges ?? {})) {
        const path = `players/${uid}/badges/${id}`
        console.error(`${name}, ${id}: ${day(was)}${changes[path] ? ` -> ${day(changes[path])}` : unknown.includes(path) ? ' (no date found, left)' : ' (right)'}`)
      }
    }
  } finally {
    await vite.close()
  }
}
