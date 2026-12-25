import { describe, expect, test } from 'vitest'
import { plan } from '../../scripts/copy-live-to-test.mjs'
import { dailyCode, nextDay, previousDay } from '../../src/lib/daily'

const TODAY = '2026-12-23'
const [NOW, OLD, NEXT] = [TODAY, previousDay(TODAY), nextDay(TODAY)].map((day) => dailyCode(day))
const live = {
  admins: { ann: true },
  players: { ann: { streak: { count: 4, best: 6 }, badges: { x: 1, y: 2 } }, zed: { streak: { count: 2 } } },
  myChallenges: { ann: { AAA22: 5, [NOW]: 6 } },
  soloResults: { ann: { [OLD]: { total: 3, rounds: [1, 2] }, [NOW]: { total: 1 } }, zed: { [NOW]: { total: 4 } } }, // zed's list ends up empty, which the database wouldn't store
  soloDaily: { [OLD]: { ready: true }, [NOW]: { ready: true }, [NEXT]: { ready: true } },
  challenges: { AAA22: { createdBy: 'zed', creatorName: 'Zed', name: "Zed's quiz", results: { ann: { name: 'Ann', total: 1 }, zed: { name: 'Zed', photoURL: 'zedface', total: 2 }, gone: { name: 'Zeddy', total: 3 } } }, [NOW]: { results: {} }, [OLD]: { daily: 'x' } },
  singlePlayer: { zed: { g1: { name: 'Zed', points: 9 } } }, feedback: { zed: { r1: { text: 'from zed' } } }, pageViews: { '2026-12-22': { zed: { p: { path: '/' } } } },
  stats: { limit: { loads: 9 }, daily: { [TODAY]: { maps: 300 }, [previousDay(TODAY)]: { maps: 5 } } },
}
/** The test database once an update is made. */
const after = (test, update) => {
  const made = structuredClone(test)
  for (const [path, value] of Object.entries(update)) {
    const [list, key] = path.split('/')
    made[list] ??= {}
    if (value === null) delete made[list][key]
    else made[list][key] = value
  }
  return made
}

describe('copying the live game to the test site', () => {
  const first = after({}, plan(live, {}, { ann: 'ANN' }, TODAY))
  const zed = Object.keys(first.players).find((id) => id !== 'ANN')
  test('someone signed in there gets their history under that account, and anyone else a made-up name and ID', () => {
    expect(first.admins).toEqual({ ANN: true })
    expect(zed).toMatch(/^made-up-/)
    expect(first.players[zed]).toEqual({ streak: { count: 2 } })
    const { results, ...quiz } = first.challenges.AAA22
    expect(quiz).toEqual({ createdBy: zed, creatorName: results[zed].name, name: 'Challenge AAA22' })
    expect(results.ANN).toEqual({ name: 'Ann', total: 1 })
    expect(results[zed]).toEqual({ name: expect.stringMatching(/^[A-Z][a-z]+ [A-Z]\.$/), total: 2 })
    expect(Object.values(results).map((r) => r.total).sort()).toEqual([1, 2, 3])
    expect(first.singlePlayer[zed].g1).toEqual({ name: results[zed].name, points: 9 })
    expect(first.soloResults).toEqual({ ANN: { [OLD]: { total: 3, rounds: [1, 2] } } })
  })
  test('nothing says who the others are', () => expect(JSON.stringify(first).replaceAll('Zeb', '')).not.toMatch(/zed|gone/i))
  test('a name can be kept for someone who has not signed in there', () => {
    const kept = after({}, plan(live, {}, { ann: 'ANN' }, TODAY, ['zed']))
    expect(kept.challenges.AAA22).toMatchObject({ createdBy: zed, creatorName: 'Zed', name: "Zed's quiz" })
    expect(kept.challenges.AAA22.results[zed].name).toBe('Zed')
  })
  test("today's and later dailies, today's map counts and the limit stay behind", () => {
    expect(JSON.stringify(first)).not.toMatch(new RegExp(`${NOW}|${NEXT}|limit|${TODAY}`))
    expect(Object.keys(first.challenges)).toEqual(['AAA22', OLD])
    expect(first.stats.daily[previousDay(TODAY)]).toEqual({ maps: 5 })
  })
  test('what was played on the test site is kept, and a record is never mixed from both', () => {
    const mine = {
      players: { ANN: { streak: { count: 1, best: 1 }, badges: { x: 9 } } }, soloResults: { ANN: { [OLD]: { total: 7 }, [NOW]: { total: 8 } } },
      challenges: { [NOW]: { results: { ANN: { total: 8 } } } }, feedback: { ANN: { r1: { text: 'hi' } } },
    }
    const made = after(mine, plan(live, mine, { ann: 'ANN' }, TODAY))
    expect(made.players.ANN).toEqual({ streak: { count: 4, best: 6 }, badges: { x: 9, y: 2 } })
    expect(made.soloResults.ANN).toEqual({ [OLD]: { total: 7 }, [NOW]: { total: 8 } })
    expect(made.challenges[NOW]).toEqual(mine.challenges[NOW])
    expect(made.feedback).toEqual(mine.feedback)
  })
  test('or the live copy replaces it, all but feedback, admins and what the copy never brings', () => {
    const mine = {
      admins: { ANN: true, NEW: true }, players: { ANN: { streak: { count: 9, best: 9 }, badges: { x: 9, z: 9 } }, NEW: { streak: { count: 1 } } },
      soloResults: { ANN: { [OLD]: { total: 7 }, [NOW]: { total: 8 } } }, feedback: { ANN: { r1: { text: 'hi' } } },
      challenges: { [NOW]: { results: { ANN: { total: 8 } } }, BBB22: { createdBy: 'ANN' }, AAA22: { results: { ANN: { total: 50 } } } },
      stats: { limit: { loads: 300 }, daily: { [TODAY]: { maps: 2 }, [previousDay(TODAY)]: { maps: 90 } } },
    }
    const made = after(mine, plan(live, mine, { ann: 'ANN' }, TODAY, [], { replace: true }))
    expect(made.players).toEqual(first.players)
    expect(made.challenges).toEqual({ ...first.challenges, [NOW]: mine.challenges[NOW] })
    expect(made.soloResults.ANN).toEqual({ [OLD]: { total: 3, rounds: [1, 2] }, [NOW]: { total: 8 } })
    expect([made.admins, made.feedback]).toEqual([mine.admins, mine.feedback])
    expect(made.stats).toEqual({ limit: { loads: 300 }, daily: { [TODAY]: { maps: 2 }, [previousDay(TODAY)]: { maps: 5 } } })
    expect(plan(live, made, { ann: 'ANN' }, TODAY, [], { replace: true })).toEqual({})
  })
  test('someone who signs in later gets their history when it runs again, and nothing else changes', () => {
    expect(plan(live, first, { ann: 'ANN' }, TODAY)).toEqual({})
    const joined = { ...first, players: { ...first.players, ZED: { badges: { new: 1 } } } }
    const made = after(joined, plan(live, joined, { ann: 'ANN', zed: 'ZED' }, TODAY))
    expect(made.players).toEqual({ ANN: first.players.ANN, ZED: { streak: { count: 2 }, badges: { new: 1 } } })
    expect(made.challenges.AAA22).toMatchObject({ createdBy: 'ZED', results: { ZED: { name: 'Zed', total: 2 } } })
    expect(JSON.stringify(made)).not.toContain(zed)
  })
})
