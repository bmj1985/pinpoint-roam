/**
 * One-time: takes countries off players' counts (players/UID/countries) that
 * they were given before a country needed their pin in it, and the country
 * badges they no longer have enough for. Goes by the guesses saved with
 * finished challenges. Only takes away; running it twice does no harm.
 * Put the site with the new rule live first, or players can earn them back.
 *
 *   npx firebase-tools database:get /challenges > challenges.json
 *   npx firebase-tools database:get /players > players.json
 *   node scripts/recount-countries.mjs challenges.json players.json > changes.json
 *   npx firebase-tools database:update / changes.json
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The update to make: { "players/UID/countries/KEY": null }. `lib` is src/lib/badges.js and countryFound. */
export async function recount({ challenges, players }, { COUNTRY_STEPS, PICKABLE_COUNTRIES, countriesFound, countryFound, countryKey }) {
  const right = {} // the countries each player has pinned right
  for (const { locations, results } of Object.values(challenges ?? {})) {
    for (const [uid, result] of Object.entries(results ?? {})) {
      if (!result.finishedAt) continue
      for (const [i, guess] of Object.entries(result.rounds ?? {})) {
        const name = guess && locations?.[i] && (await countryFound(guess, locations[i]))
        if (name) (right[uid] ??= new Set()).add(countryKey(name))
      }
    }
  }
  const changes = {}
  const steps = { ...Object.fromEntries(COUNTRY_STEPS.map((n) => [`countries-${n}`, n])), 'countries-all': PICKABLE_COUNTRIES.size }
  for (const [uid, saved] of Object.entries(players ?? {})) {
    const keys = Object.keys(saved.countries ?? {})
    const kept = keys.filter((key) => right[uid]?.has(key))
    for (const key of keys) if (!kept.includes(key)) changes[`players/${uid}/countries/${key}`] = null
    const left = countriesFound({ countries: Object.fromEntries(kept.map((key) => [key, true])) })
    for (const [id, needed] of Object.entries(steps)) if (saved.badges?.[id] && left < needed) changes[`players/${uid}/badges/${id}`] = null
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
    const lib = { ...(await vite.ssrLoadModule('/src/lib/badges.js')), ...(await vite.ssrLoadModule('/src/lib/places.js')) }
    const players = read(process.argv[3])
    const changes = await recount({ challenges: read(process.argv[2]), players }, lib)
    console.log(JSON.stringify(changes))
    const paths = Object.keys(changes)
    let n = 0
    for (const [uid, saved] of Object.entries(players ?? {})) {
      const before = Object.keys(saved.countries ?? {}).length
      const lost = paths.filter((p) => p.startsWith(`players/${uid}/countries/`)).length
      const badges = paths.filter((p) => p.startsWith(`players/${uid}/badges/`)).map((p) => p.split('/')[3])
      if (before) console.error(`Player ${++n}: ${before} countries before, ${before - lost} after${badges.length ? `, loses ${badges.join(', ')}` : ''}`)
    }
  } finally {
    await vite.close()
  }
}
