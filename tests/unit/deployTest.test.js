import { describe, expect, test } from 'vitest'
import { checkBuild, checkSettings, hostingConfig, markAsTest } from '../../scripts/deploy-test.mjs'

const LIVE = 'pinpoint-roam-8c75f'
const settings = (change = {}) => ({
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'roam-test.firebaseapp.com',
  VITE_FIREBASE_DATABASE_URL: 'https://roam-test-default-rtdb.firebaseio.com',
  VITE_FIREBASE_PROJECT_ID: 'roam-test',
  VITE_FIREBASE_APP_ID: '1:2:web:3',
  ...change,
})

describe('the test site can never be the live one', () => {
  test('takes a project of its own', () => expect(checkSettings(settings(), LIVE)).toBe('roam-test'))
  test('refuses the live project', () =>
    expect(() => checkSettings(settings({ VITE_FIREBASE_PROJECT_ID: LIVE }), LIVE)).toThrow(/live/))
  test.each([
    ['VITE_FIREBASE_DATABASE_URL', `https://${LIVE}-default-rtdb.firebaseio.com`],
    ['VITE_FIREBASE_AUTH_DOMAIN', 'lukeisn00b.web.app'],
    ['VITE_FIREBASE_AUTH_DOMAIN', `${LIVE}.firebaseapp.com`],
  ])('refuses a %s of %s', (name, value) => expect(() => checkSettings(settings({ [name]: value }), LIVE)).toThrow(name))
  test.each(Object.keys(settings()))('refuses a missing %s, which would come from the live settings', (name) =>
    expect(() => checkSettings(settings({ [name]: '' }), LIVE)).toThrow(name))
  test('refuses a build that names the live project, or not the test one', () => {
    expect(() => checkBuild(['a="roam-test"'], 'roam-test', LIVE)).not.toThrow()
    expect(() => checkBuild(['a="roam-test"', `b="${LIVE}"`], 'roam-test', LIVE)).toThrow(/live/)
    expect(() => checkBuild(['a'], 'roam-test', LIVE)).toThrow(/roam-test/)
  })
})

test('publishes a folder of its own, to the project\'s own address, with the live site\'s rules and headers', () => {
  const live = { database: { rules: 'database.rules.json' }, hosting: { site: 'lukeisn00b', public: 'dist', headers: [1], rewrites: [2] } }
  expect(hostingConfig(live)).toEqual({ database: { rules: 'database.rules.json' }, hosting: { public: 'dist-test', headers: [1], rewrites: [2] } })
  expect(live.hosting.site).toBe('lukeisn00b')
})

test('the tab and the installed app say TEST', () => {
  expect(markAsTest('<title>luke is n00b</title>')).toBe('<title>TEST luke is n00b</title>')
  expect(markAsTest('content="luke is n00b" />')).toBe('content="TEST luke is n00b" />')
  expect(JSON.parse(markAsTest('{"name": "luke is n00b", "short_name": "luke is n00b"}'))).toEqual({ name: 'TEST luke is n00b', short_name: 'TEST luke is n00b' })
})
