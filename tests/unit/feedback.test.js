import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const saved = vi.hoisted(() => ({ mine: null, writes: [], admin: false, asked: [] }))
vi.mock('../../src/lib/firebase', () => ({
  currentUser: { value: { uid: 'me', name: 'Test Player' } },
  getDb: () => ({}),
  database: {
    ref: (_, path) => path,
    get: async (what) => {
      if (what.path) {
        saved.asked.push(what)
        if (!saved.admin) throw new Error('Permission denied')
      }
      return { val: () => saved.mine }
    },
    query: (path, order, from) => ({ path, order, from }),
    orderByKey: () => 'key',
    startAt: (key) => key,
    update: async (path, values) => void saved.writes.push([path, values]),
    serverTimestamp: () => 'now',
  },
}))
const { belongsOnTestSite, feedbackList, MOST_REPORTS, nextId, sendFeedback, setDone, TEXT_LENGTH } = await import('../../src/lib/feedback')

const { rules } = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'))

describe('sending', () => {
  beforeEach(() => {
    Object.assign(saved, { mine: null, writes: [] })
    vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 })
  })
  test('a bug goes with the browser and window size', async () => {
    await sendFeedback('bug', '  The map is blank \n')
    const [[path, values]] = saved.writes
    expect(path).toBe('feedback/me/r1')
    expect(values).toEqual({ kind: 'bug', text: 'The map is blank', name: 'Test Player', at: 'now', browser: expect.any(String), size: '390x844' })
  })
  test('an idea goes without them, in the next free place', async () => {
    saved.mine = { r1: {}, r3: {} }
    await sendFeedback('idea', 'More badges')
    expect(saved.writes).toEqual([['feedback/me/r2', { kind: 'idea', text: 'More badges', name: 'Test Player', at: 'now' }]])
  })
  test('there is a most each player can send', async () => {
    saved.mine = Object.fromEntries(Array.from({ length: MOST_REPORTS }, (_, i) => [`r${i + 1}`, {}]))
    expect(nextId(saved.mine)).toBeNull()
    await expect(sendFeedback('idea', 'One more')).rejects.toThrow(`${MOST_REPORTS}`)
    expect(saved.writes).toEqual([])
  })
  test('the owner marks one done, or opens it again', async () => {
    await setDone({ uid: 'ana', id: 'r2' }, true)
    await setDone({ uid: 'ana', id: 'r2' }, false)
    expect(saved.writes).toEqual([['feedback/ana/r2', { done: 'now' }], ['feedback/ana/r2', { done: null }]])
  })
})

describe("the owner's own", () => {
  beforeEach(() => Object.assign(saved, { admin: true, asked: [] }))
  afterEach(() => vi.unstubAllEnvs())
  test('belong on the test site, which takes no reading of the list to tell', async () => {
    expect(await belongsOnTestSite()).toBe(true)
    expect(saved.asked).toEqual([{ path: 'feedback', order: 'key', from: '~' }])
  })
  test("are sent as usual from the test site, as are players' from anywhere", async () => {
    vi.stubEnv('MODE', 'test-site')
    expect(await belongsOnTestSite()).toBe(false)
    vi.unstubAllEnvs()
    saved.admin = false
    expect(await belongsOnTestSite()).toBe(false)
  })
})

test('the owner sees the newest first', () => {
  expect(feedbackList(null)).toEqual([])
  expect(feedbackList({ ana: { r1: { at: 1 }, r2: { at: 3 } }, bo: { r1: { at: 2 } } }).map((f) => `${f.uid}/${f.id}`)).toEqual(['ana/r2', 'bo/r1', 'ana/r1'])
})

describe('the database rules', () => {
  const NOW = 1000
  const list = rules.feedback
  const mine = list?.$uid
  const node = (v, parent) => ({
    val: () => v ?? null, exists: () => v != null, isString: () => typeof v === 'string',
    child: (path) => node(String(path).split('/').reduce((o, k) => o?.[k], v), v), parent: () => node(parent),
    hasChildren: (keys) => keys.every((k) => v?.[k] !== undefined),
  })
  const run = (rule, { data, value, parent, uid = 'me', admin = false, provider = 'google.com', $id = 'r1' } = {}) => {
    const js = rule.replaceAll(/newData\.val\(\)\.matches\((\/.*?\/)\)/g, '$1.test(newData.val())')
    const auth = uid && { uid, token: { name: 'Test Player', firebase: { sign_in_provider: provider } } }
    return Boolean(new Function('$uid', '$id', 'root', 'data', 'newData', 'auth', 'now', `return ${js}`)(
      'me', { matches: (re) => re.test($id) }, node({ admins: admin ? { [uid]: true } : {} }), node(data), node(value, parent), auth, NOW))
  }
  const bug = { kind: 'bug', text: 'Blank', name: 'Test Player', at: NOW, browser: 'x', size: '1x1' }

  test('only an admin reads them all, and a player their own', () => {
    expect(run(list['.read'])).toBe(false)
    expect(run(list['.read'], { uid: null })).toBe(false)
    expect(run(list['.read'], { admin: true })).toBe(true)
    expect(run(mine['.read'])).toBe(true)
    expect(run(mine['.read'], { uid: 'luke' })).toBe(false)
  })
  test('a signed-in player adds their own, which never change', () => {
    const write = mine.$id['.write']
    expect(run(write, { value: bug })).toBe(true)
    expect(run(write, { value: bug, uid: 'luke' })).toBe(false)
    expect(run(write, { value: bug, uid: 'luke', admin: true })).toBe(false)
    expect(run(write, { value: bug, uid: null })).toBe(false)
    expect(run(write, { value: bug, provider: 'anonymous' })).toBe(false)
    expect(run(write, { value: bug, data: bug })).toBe(false)
    expect(run(write, { data: bug })).toBe(false)
  })
  test('Delete my data takes all of them away, and nothing less', () => {
    expect(run(mine['.write'], { data: { r1: bug } })).toBe(true)
    expect(run(mine['.write'], { data: { r1: bug }, uid: 'luke' })).toBe(false)
    expect(run(mine['.write'], { data: { r1: bug }, value: { r2: bug } })).toBe(false)
  })
  test('a player has only so many places, the ones the game uses', () => {
    const fits = ($id) => run(mine.$id['.validate'], { value: bug, $id })
    expect(Array.from({ length: MOST_REPORTS }, (_, i) => `r${i + 1}`).every(fits)).toBe(true)
    for (const id of ['r0', `r${MOST_REPORTS + 1}`, 'r01', 'x1', '1']) expect(fits(id), id).toBe(false)
  })
  test('each value is checked, and nothing else can be added', () => {
    const ok = (key, value) => run(mine.$id[key]['.validate'], { value, parent: bug })
    expect(ok('kind', 'bug') && ok('kind', 'idea')).toBe(true)
    expect(ok('kind', 'spam')).toBe(false)
    expect(ok('text', 'x'.repeat(TEXT_LENGTH))).toBe(true)
    for (const text of ['', 'x'.repeat(TEXT_LENGTH + 1), 5]) expect(ok('text', text)).toBe(false)
    expect(ok('name', 'Test Player')).toBe(true)
    expect(ok('name', 'Someone Else')).toBe(false)
    expect(ok('at', NOW)).toBe(true)
    expect(ok('at', 5)).toBe(false)
    expect(ok('browser', 'x'.repeat(301))).toBe(false)
    expect(ok('size', '390x844')).toBe(true)
    expect(ok('size', 'big')).toBe(false)
    expect(mine.$id.$other['.validate']).toBe(false)
  })
  test('only an admin marks one done', () => {
    const { done } = mine.$id
    expect(run(done['.write'], { value: NOW })).toBe(false)
    expect(run(done['.write'], { value: NOW, admin: true })).toBe(true)
    // Nor can a player send one that's done already.
    expect(run(done['.validate'], { value: NOW })).toBe(false)
    expect(run(done['.validate'], { value: NOW, admin: true, parent: bug })).toBe(true)
    expect(run(done['.validate'], { value: NOW, admin: true, parent: { done: NOW } })).toBe(false) // its sender deleted it
  })
})
