import { expect, test } from 'vitest'
import { reign, reignGoesOn, titleNote } from '../../src/lib/champ'

const result = (name, total, km = 100) => ({ name, total, finishedAt: 5, rounds: [{ score: total, distanceKm: km }] })
const board = (results) => ({ settings: { rounds: 1 }, results })
const lukeWins = board({ luke: result('Luke J', 4000), ana: result('Ana', 3000) })
const anaWins = board({ luke: result('Luke J', 2000), ana: result('Ana', 3000) })

test("yesterday's winner is the champ, with one title", () =>
  expect(reign([lukeWins], 1)).toEqual([{ id: 'luke', name: 'Luke J', photoURL: '', total: 4000, place: 1, titles: 1 }]))

test('every day in a row they won before that adds a title', () => {
  expect(reign([lukeWins, lukeWins, lukeWins, anaWins, lukeWins], 1)[0].titles).toBe(3)
  expect(reign([anaWins, lukeWins, lukeWins], 1).map((c) => [c.id, c.titles])).toEqual([['ana', 1]])
})

test('a day nobody finished, or with no board, ends the run', () => {
  expect(reign([lukeWins, board({}), lukeWins], 1)[0].titles).toBe(1)
  expect(reign([lukeWins, null, lukeWins], 1)[0].titles).toBe(1)
})

test('nobody finished yesterday: no champ', () => {
  expect(reign([board({ ana: { name: 'Ana', total: 10 } }), lukeWins], 1)).toEqual([])
  expect(reign([null], 1)).toEqual([])
  expect(reign([], 1)).toEqual([])
})

test('a shared first place has two champs, each with their own run', () => {
  const shared = board({ luke: result('Luke J', 4000), ana: result('Ana', 4000) })
  expect(reign([shared, lukeWins], 1).map((c) => [c.id, c.titles])).toEqual([['luke', 2], ['ana', 1]])
})

test('older boards are worth loading only while the run reaches the oldest one loaded', () => {
  expect(reignGoesOn([lukeWins], 1)).toBe(true)
  expect(reignGoesOn([lukeWins, lukeWins], 1)).toBe(true)
  expect(reignGoesOn([lukeWins, anaWins], 1)).toBe(false)
  expect(reignGoesOn([null], 1)).toBe(false)
})

test.each([[1, ''], [2, '2× title holder'], [3, '3× title holder'], [12, '12× title holder']])('%d in a row reads "%s"', (n, text) => expect(titleNote(n)).toBe(text))
