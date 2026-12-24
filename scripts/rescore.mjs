/**
 * Scores every saved guess again with the rules a new game with the same settings gets today: in challenges, the
 * dailies and "Your daily". Totals follow, and saved wins move with a closed challenge's winner. A badge the new scores
 * earn is added, and none is taken away. Running it twice does no harm.
 * A game someone may be in the middle of is left for a later run, because the open page would keep its old rules and
 * a round played meanwhile would be lost. For the same reason read, work out and write within a minute or so.
 * Other single player games are saved without their guesses, so they can't be scored again.
 *
 *   npx firebase-tools database:get / --project PROJECT > data.json        (private player data: keep it out of the repository, and as the backup)
 *   node scripts/rescore.mjs data.json > changes.json                      (says what changes, without names)
 *   npx firebase-tools database:update / changes.json --project PROJECT
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** A game not finished this long after it started, or after its last round started, is no longer being played. */
const PLAYING_MS = 12 * 3_600_000
/** What scoring adds to a round. Everything else, like the pin, stays. */
const PARTS = ['score', 'distanceScore', 'seconds', 'multiplier', 'countryBonus', 'continentBonus', 'countryPenalty', 'continentPenalty', 'latitudeBonus', 'latitudeOff']
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
const entries = (rounds) => Object.entries(rounds ?? {}).filter(([, round]) => round)

/** `lib` has the game's own rules, from src/lib. Returns { changes: { path: value }, report }. */
export function rescore({ challenges, soloResults, players }, lib, now = Date.now()) {
  const { newScoring, scoreGuess, speedCounts, board, soloSettings, trackOfCode, gameBadges, winBadges, hasFinished } = lib
  const playing = (r, rounds) => !hasFinished(r, rounds) && Math.max(r.startedAt ?? 0, r.roundStartedAt ?? 0) > now - PLAYING_MS
  const changes = {}
  const report = { games: 0, results: 0, rounds: 0, skipped: [], playing: [], totals: [], winners: [], places: 0, badges: [], lostSpotOn: [] }

  /** A result with its rounds scored again, or null if one lacks what that takes. */
  function again(result, settings) {
    const rounds = {}
    for (const [i, round] of entries(result.rounds)) {
      if (round.timedOut) rounds[i] = round
      else if (round.distanceKm == null || (speedCounts(settings) && round.seconds == null)) return null
      else {
        const kept = Object.fromEntries(Object.entries(round).filter(([part]) => !PARTS.includes(part)))
        rounds[i] = { ...kept, ...scoreGuess(round.distanceKm, settings, round.seconds) }
      }
    }
    return { ...result, rounds, total: Object.values(rounds).reduce((sum, r) => sum + (r.score ?? 0), 0) }
  }
  function save(path, before, after) {
    let changed = false
    for (const [i, round] of Object.entries(after.rounds)) {
      if (same(round, before.rounds[i])) continue
      changes[`${path}/rounds/${i}`] = round
      report.rounds++
      changed = true
    }
    if (after.total !== (before.total ?? 0)) {
      changes[`${path}/total`] = after.total
      report.totals.push(after.total - (before.total ?? 0))
      changed = true
    }
    if (changed) report.results++
  }

  const scored = { ...challenges }
  for (const [code, c] of Object.entries(challenges ?? {})) {
    if (!c.settings) continue
    const settings = { region: 'world', ...c.settings }
    settings.scoring = newScoring(settings)
    if (settings.scoring !== c.settings.scoring && Object.values(c.results ?? {}).some((r) => playing(r, settings.rounds))) {
      report.playing.push(code)
      continue
    }
    const results = Object.fromEntries(Object.entries(c.results ?? {}).map(([uid, r]) => [uid, again(r, settings)]))
    // One player's old points beside others' new ones would be unfair, so a challenge is scored again whole or not at all.
    if (Object.values(results).includes(null)) {
      report.skipped.push(code)
      continue
    }
    if (settings.scoring !== c.settings.scoring) {
      changes[`challenges/${code}/settings/scoring`] = settings.scoring
      report.games++
    }
    for (const [uid, r] of Object.entries(results)) save(`challenges/${code}/results/${uid}`, c.results[uid], r)
    scored[code] = { ...c, settings, results }
  }
  for (const [uid, games] of Object.entries(soloResults ?? {})) {
    for (const [code, result] of Object.entries(games)) {
      const settings = soloSettings(trackOfCode(code), result)
      settings.scoring = newScoring(settings)
      if (settings.scoring !== result.scoring && playing(result, settings.rounds)) {
        report.playing.push(code)
        continue
      }
      const after = again(result, settings)
      if (!after) {
        report.skipped.push(code)
        continue
      }
      // Results from before the choices were saved with them need all three, or their scoring alone would be taken for the old one.
      for (const part of ['timeLimit', 'speed', 'scoring']) if (result[part] !== settings[part]) changes[`soloResults/${uid}/${code}/${part}`] = settings[part]
      if (result.scoring !== settings.scoring) report.games++
      save(`soloResults/${uid}/${code}`, result, after)
    }
  }

  // Wins and badges, kept in step with the boards.
  const records = structuredClone(players ?? {})
  const award = (uid, ids, at) => {
    for (const id of ids) {
      if (!records[uid] || records[uid].badges?.[id]) continue
      ;(records[uid].badges ??= {})[id] = changes[`players/${uid}/badges/${id}`] = at
      report.badges.push(id)
    }
  }
  for (const [code, c] of Object.entries(scored)) {
    if (c === challenges[code]) continue
    const [was, is] = [board(challenges[code]), board(c)]
    const places = (list) => Object.fromEntries(list.map((p) => [p.id, p.place]))
    const [old, now_] = [places(was), places(is)]
    report.places += Object.keys(now_).filter((id) => now_[id] !== old[id]).length
    for (const { id, rounds, total, finishedAt } of is) {
      if (records[id]) award(id, gameBadges({ code, rounds, total }, records[id]).badges.filter((b) => b === 'spot-on' || b === 'perfect'), finishedAt ?? c.closesAt)
    }
    const winners = (list) => list.filter((p) => p.place === 1).map((p) => p.id).sort().join()
    if (winners(was) === winners(is)) continue
    report.winners.push(code)
    if (c.closesAt > now) continue
    for (const { id, place, finishedAt } of is) {
      if (!records[id]) continue
      if (place > 1 && records[id].wins?.[code]) {
        delete records[id].wins[code]
        changes[`players/${id}/wins/${code}`] = null
      }
      const { win, badges } = winBadges(code, { closed: true, players: is.length, myPlace: place }, records[id])
      if (!win) continue
      ;(records[id].wins ??= {})[code] = changes[`players/${id}/wins/${code}`] = is.length
      award(id, badges, finishedAt ?? c.closesAt)
    }
  }
  for (const [uid, saved] of Object.entries(players ?? {})) {
    if (!saved.badges?.['spot-on']) continue
    const played = Object.values(scored).flatMap((c) => entries(c.results?.[uid]?.rounds).map(([, r]) => r))
    if (!played.some((r) => r.score >= lib.MAX_ROUND_SCORE)) report.lostSpotOn.push(uid)
  }
  return { changes, report }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { createServer } = await import('vite')
  const vite = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, ws: false }, appType: 'custom' })
  try {
    const lib = {}
    for (const file of ['geo', 'movement', 'pastChallenges', 'soloDaily', 'daily', 'badges', 'roundRankings']) Object.assign(lib, await vite.ssrLoadModule(`/src/lib/${file}.js`))
    const { changes, report } = rescore(JSON.parse(readFileSync(process.argv[2], 'utf8')), lib)
    console.log(JSON.stringify(changes))
    const { totals, ...rest } = report
    console.error({ ...rest, totals: totals.length, up: totals.filter((n) => n > 0).length, down: totals.filter((n) => n < 0).length, changes: Object.keys(changes).length })
  } finally {
    await vite.close()
  }
}
