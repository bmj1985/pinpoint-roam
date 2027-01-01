/**
 * Saves each daily's streak with the results from before the game did so itself: how many days in a row the player had
 * finished that game, up to that day, worked out from everyone's finished results. Never changes one that's saved;
 * running it twice does no harm. It lists any that differ from the player's own saved streak.
 *
 *   npx firebase-tools database:get / > live.json        (private player data: keep it out of the repository)
 *   node scripts/fill-streaks.mjs live.json > changes.json
 *   npx firebase-tools database:update / changes.json
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * { changes: { "challenges/CODE/results/UID/streak": days }, differ: [{ uid, track, day, results, saved }] }.
 * `lib` is src/lib/daily.js, badges.js and roundRankings.js.
 */
export function pastStreaks({ challenges, players }, { dayOfCode, hasFinished, isDailyCode, previousDay, streakOf, streakOn, trackOfCode }) {
  const changes = {}
  const differ = []
  const runs = {} // by track and player: the last day finished and how long the run was then
  const dailies = Object.entries(challenges ?? {}).filter(([code]) => isDailyCode(code))
    .map(([code, c]) => ({ code, day: dayOfCode(code), track: trackOfCode(code), ...c })).sort((a, b) => (a.day < b.day ? -1 : 1))
  for (const { code, day, track, results, settings } of dailies) {
    for (const [uid, result] of Object.entries(results ?? {})) {
      if (!hasFinished(result, settings.rounds)) continue
      const before = runs[`${track}/${uid}`]
      const count = before?.day === previousDay(day) ? before.count + 1 : 1
      runs[`${track}/${uid}`] = { day, count }
      if (result.streak == null) changes[`challenges/${code}/results/${uid}/streak`] = count
      const saved = streakOn(streakOf(players?.[uid], track), day)
      if (saved && saved !== count) differ.push({ uid, track, day, results: count, saved })
    }
  }
  return { changes, differ }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // The game's own code, loaded through Vite.
  const { createServer } = await import('vite')
  const vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const lib = Object.assign({}, ...(await Promise.all(['daily', 'badges', 'roundRankings'].map((name) => vite.ssrLoadModule(`/src/lib/${name}.js`)))))
    const { changes, differ } = pastStreaks(JSON.parse(readFileSync(process.argv[2], 'utf8')), lib)
    console.log(JSON.stringify(changes))
    console.error(`${Object.keys(changes).length} streaks to save`)
    for (const d of differ) console.error(`${d.uid}, ${d.track}, ${d.day}: ${d.results} by the results, ${d.saved} by the saved streak`)
  } finally {
    await vite.close()
  }
}
