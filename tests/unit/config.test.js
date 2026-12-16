import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { TIME_LIMITS } from '../../src/lib/movement'
import { NAME_LENGTH } from '../../src/lib/openChallenges'

const json = (file) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'))
const { hosting } = json('firebase.json')
const { rules } = json('database.rules.json')

describe('hosting', () => {
  test('every address opens the game', () => expect(hosting.rewrites).toEqual([{ source: '**', destination: '/index.html' }]))
  test.each(['/', '/play/**', '/challenge', '/c/**', '/admin', '/index.html'])('%s always checks for a new version', (source) => {
    const entry = hosting.headers.find((h) => h.source === source)
    expect(entry?.headers).toEqual([{ key: 'Cache-Control', value: 'no-cache' }])
  })
  test('search engines are told to stay away', () =>
    expect(hosting.headers).toContainEqual({ source: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }))
})

describe('database rules', () => {
  test.each(TIME_LIMITS.map((t) => [t.label, t.seconds]))('accept the "%s" time limit', (_, seconds) => {
    const counter = rules.stats.daily.$date.$key['.write'].match(/\$key\.matches\(\/(.*?)\/\) &&/)[1]
    expect(`limit-${seconds}`).toMatch(new RegExp(counter))
    expect(rules.singlePlayer.$uid.$game.timeLimit['.validate']).toContain(`newData.val() === ${seconds}`)
  })
  test('accept names as long as the game allows', () =>
    expect(rules.challenges.$code.name['.validate']).toContain(`length <= ${NAME_LENGTH}`))
})
