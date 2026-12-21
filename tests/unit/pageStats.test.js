import { describe, expect, test } from 'vitest'
import { wherePlayersGo } from '../../src/lib/pageStats'

const NOW = Date.UTC(2026, 11, 21, 20) // noon in California
const DAY = 86_400_000
let id = 0
/** One player's page views, a minute apart, as the database keeps them. */
const visit = (uid, day, pages, at = Date.parse(`${day}T19:00:00Z`)) =>
  pages.map(([path, from, extra], i) => ({ day, uid, id: `v${id++}`, view: { path, from, device: 'phone', at: at + i * 60_000, ...extra } }))
const saved = (...visits) => {
  const all = {}
  for (const { day, uid, id, view } of visits.flat()) ((all[day] ??= {})[uid] ??= {})[id] = view
  return all
}
const invited = { invited: true }
const finish = [['/c/:code', 'entry', invited], ['/c/:code/play', '/c/:code', invited], ['/c/:code/leaderboard', '/c/:code/play', invited]]
const page = (stats, path) => stats.pages.find((p) => p.path === path)
const next = (stats, title) => Object.fromEntries(stats.after.find((g) => g.title.startsWith(title)).rows.map((r) => [r.label, r.value]))

describe('pages', () => {
  const data = saved(
    visit('ana', '2026-12-21', [['/', 'entry'], ['/single', '/'], ['/', '/single']]),
    visit('bo', '2026-12-20', [['/', 'entry']]),
    visit('cy', '2026-12-10', [['/', 'entry'], ['/single', '/']]),
    visit('di', '2026-10-01', [['/', 'entry']]),
  )
  test('how often each was opened, and by how many players', () => {
    expect(page(wherePlayersGo(data, 7, NOW), '/')).toMatchObject({ opened: 3, players: 2 })
    expect(page(wherePlayersGo(data, 7, NOW), '/single')).toMatchObject({ opened: 1, players: 1 })
    expect(page(wherePlayersGo(data, 30, NOW), '/')).toMatchObject({ opened: 4, players: 3 })
  })
  test('home and single player come first, and pages nobody opened are there too', () => {
    const { pages } = wherePlayersGo(data, 7, NOW)
    expect(pages.slice(0, 2).map((p) => p.path)).toEqual(['/', '/single'])
    expect(page({ pages }, '/badges')).toMatchObject({ opened: 0, players: 0 })
  })
  test('nothing saved yet', () => expect(wherePlayersGo(null, 7, NOW)).toMatchObject({ players: 0, after: [] }))
})

describe('after finishing a challenge', () => {
  const day = '2026-12-21'
  const board = '/c/:code/leaderboard'
  test('home, single player, the daily, somewhere else, or nowhere', () => {
    const stats = wherePlayersGo(saved(
      visit('ana', day, [...finish, ['/', board]]),
      visit('bo', day, [...finish, ['/single', board]]),
      visit('cy', day, [...finish, ['/badges', board]]),
      visit('di', day, finish),
      visit('flo', day, [...finish, ['/daily', board]]), // from the card on the leaderboard
      visit('ed', day, [...finish, ['/', 'entry']]), // closed it, and came back later
    ), 7, NOW)
    expect(next(stats, 'Challenges they were invited to')).toEqual({ Home: 1, 'Single player': 1, "Today's daily": 1, 'Another page': 1, 'Closed the game': 2 })
    expect(stats.after).toHaveLength(1)
  })
  test('challenges they created and dailies are counted on their own', () => {
    const stats = wherePlayersGo(saved(
      visit('ana', day, [[board, '/c/:code/play'], ['/', board]]),
      visit('ana', '2026-12-20', [['/daily/leaderboard', '/daily/play'], ['/single', '/daily/leaderboard']]),
    ), 7, NOW)
    expect(stats.after.map((g) => g.title)).toEqual(['Challenges they created', "Today's daily"])
    expect(next(stats, 'Challenges they created').Home).toBe(1)
    expect(next(stats, "Today's daily")['Single player']).toBe(1)
  })
  test('looking at a leaderboard again is not finishing', () =>
    expect(wherePlayersGo(saved(visit('ana', day, [[board, 'entry', invited], ['/', board]])), 7, NOW).after).toEqual([]))
  test("another player's next page is not theirs, and midnight does not cut a visit in two", () => {
    const late = Date.parse('2026-12-21T07:59:00Z') // 11:59 PM in California
    const stats = wherePlayersGo(saved(
      visit('ana', '2026-12-20', [[board, '/c/:code/play', invited]], late),
      visit('bo', '2026-12-20', [['/single', '/']], late + 1000),
      visit('ana', '2026-12-21', [['/', board]], late + 90_000),
    ), 7, NOW)
    expect(next(stats, 'Challenges they were invited to')).toMatchObject({ Home: 1, 'Single player': 0 })
  })
  test('pages opened in another tab meanwhile are not what came next', () => {
    const at = Date.parse(`${day}T19:00:00Z`)
    const stats = wherePlayersGo(saved(
      visit('ana', day, [[board, '/c/:code/play', invited], ['/', board]], at),
      visit('ana', day, [['/badges', '/']], at + 1000),
    ), 7, NOW)
    expect(next(stats, 'Challenges they were invited to')).toMatchObject({ Home: 1, 'Another page': 0 })
  })
  test('one from before the span is left out', () => {
    const old = saved(visit('ana', new Date(NOW - 7 * DAY).toISOString().slice(0, 10), finish))
    expect(wherePlayersGo(old, 7, NOW).after).toEqual([])
    expect(wherePlayersGo(old, 30, NOW).after).toHaveLength(1)
  })
})
