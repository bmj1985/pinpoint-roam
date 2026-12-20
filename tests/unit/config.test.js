import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { NAME_LENGTH } from '../../src/lib/openChallenges'

const json = (file) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'))
const { hosting } = json('firebase.json')
const { rules } = json('database.rules.json')

describe('hosting', () => {
  test('every address opens the game', () => expect(hosting.rewrites).toEqual([{ source: '**', destination: '/index.html' }]))
  test("the script and styles are kept for a year: a new version has new file names", () => {
    const entry = hosting.headers.find((h) => h.source === '/assets/**')
    expect(entry?.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }])
  })
  test.each(['/', '/play/**', '/challenge', '/c/**', '/admin', '/index.html'])('%s always checks for a new version', (source) => {
    const entry = hosting.headers.find((h) => h.source === source)
    expect(entry?.headers).toEqual([{ key: 'Cache-Control', value: 'no-cache' }])
  })
  test('search engines are told to stay away', () =>
    expect(hosting.headers).toContainEqual({ source: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }))
})

describe('database rules', () => {
  const counter = new RegExp(rules.stats.daily.$date.$key['.write'].match(/\$key\.matches\(\/(.*?)\/\) &&/)[1])
  /** The saved game rule for a time limit, run on a value the way the database would. */
  const acceptsLimit = (val) => new Function('newData', `return ${rules.singlePlayer.$uid.$game.timeLimit['.validate']}`)(
    { val: () => val, isNumber: () => typeof val === 'number' })
  test.each([0, 60, 120, 300, 5400, 10800])('accept a %d second time limit', (seconds) => {
    expect(`limit-${seconds}`).toMatch(counter)
    expect(acceptsLimit(seconds)).toBe(true)
  })
  test.each([-60, 30, 90, 10860, '120', true])('refuse a time limit of %s', (value) => expect(acceptsLimit(value)).toBe(false))
  /** A rule run on a value the way the database would. */
  const accepts = (rule, val) => new Function('newData', `return ${rule}`)({ val: () => val, isString: () => typeof val === 'string' })
  test.each([
    ['a single player game', () => rules.singlePlayer.$uid.$game.device],
    ['a challenge play', () => rules.challenges.$code.results.$uid.device],
  ])('%s saves the device type and nothing else there', (_, at) => {
    expect(accepts(at()['.validate'], 'phone')).toBe(true)
    expect(accepts(at()['.validate'], 'wide')).toBe(true)
    expect(accepts(at()['.validate'], 'tablet')).toBe(false)
    expect(accepts(at()['.validate'], 1)).toBe(false)
  })
  test('accept names as long as the game allows', () =>
    expect(rules.challenges.$code.name['.validate']).toContain(`length <= ${NAME_LENGTH}`))
})
