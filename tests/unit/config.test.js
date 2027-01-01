import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { NAME_LENGTH } from '../../src/lib/openChallenges'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayOfCode, dayStarts, FIRST_DAILY, nextDay, TRACK_IDS, TRACKS } from '../../src/lib/daily'
import { ALL_BADGES, CLOSE_TRACKS, countryKey, PICKABLE_COUNTRIES } from '../../src/lib/badges'
import { REGIONS } from '../../src/lib/regions'
import { PAGES } from '../../src/lib/pageNames'

const json = (file) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'))
const { hosting } = json('firebase.json')
const { rules } = json('database.rules.json')

describe('hosting', () => {
  // A file that's missing there, as some are for a moment during a deploy, mustn't come back as the page: a browser would keep that as the script.
  test('every address opens the game, except for files that are missing from /assets and /geo', () =>
    expect(hosting.rewrites).toEqual([{ source: '!/@(assets|geo)/**', destination: '/index.html' }]))
  // The answer for a missing file gets these headers too, so not "immutable": a browser would remember it as missing for a year.
  test('the script and styles are kept, and after an hour checked again while they are used', () => {
    const entry = hosting.headers.find((h) => h.source === '/assets/**')
    expect(entry?.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=31536000' }])
  })
  test('the outlines are kept the same way: their address has their version in it', () => {
    const entry = hosting.headers.find((h) => h.source === '/geo/**')
    expect(entry?.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=31536000' }])
  })
  test.each(['/', '/single', '/play/**', '/challenge', '/c/**', '/badges', '/past', '/settings', '/admin', '/index.html', '/sw.js', '/offline.html', '/manifest.webmanifest'])('%s always checks for a new version', (source) => {
    const entry = hosting.headers.find((h) => h.source === source)
    expect(entry?.headers).toEqual([{ key: 'Cache-Control', value: 'no-cache' }])
  })
  test('other sites can\'t show the game inside theirs, and Google\'s sign-in pages keep their own settings', () => {
    const { regex, headers } = hosting.headers.find((h) => h.regex)
    const has = Object.fromEntries(headers.map(({ key, value }) => [key, value]))
    expect(has['Content-Security-Policy']).toContain("frame-ancestors 'self'")
    expect(has['X-Content-Type-Options']).toBe('nosniff')
    for (const path of ['/', '/index.html', '/c/ABCDE', '/admin', '/assets/a.js']) expect(path).toMatch(new RegExp(regex))
    expect('/__/auth/iframe').not.toMatch(new RegExp(regex))
  })
  test('search engines are told to stay away', () =>
    expect(hosting.headers).toContainEqual({ source: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }))
})

describe('database rules', () => {
  const counter = new RegExp(rules.stats.daily.$date.$key['.write'].match(/\$key\.matches\(\/(.*?)\/\) &&/)[1])
  /** The saved game rule for a time limit, run on a value the way the database would. */
  const acceptsLimit = (val) => new Function('newData', `return ${rules.singlePlayer.$uid.$game.timeLimit['.validate']}`)(
    { val: () => val, isNumber: () => typeof val === 'number' })
  test.each([0, 10, 20, 30, 45, 59, 60, 120, 300, 5400, 10800])('accept a %d second time limit', (seconds) => {
    expect(`limit-${seconds}`).toMatch(counter)
    expect(acceptsLimit(seconds)).toBe(true)
  })
  test.each([-60, 1, 9, 10.5, 61, 90, 10860, '120', true])('refuse a time limit of %s', (value) => expect(acceptsLimit(value)).toBe(false))
  /** A rule run on a value the way the database would. */
  const accepts = (rule, val) => new Function('newData', `return ${rule}`)({ val: () => val, isString: () => typeof val === 'string' })
  test('a challenge play saves the device type and nothing else there', () => {
    const rule = rules.challenges.$code.results.$uid.device['.validate']
    expect(accepts(rule, 'phone')).toBe(true)
    expect(accepts(rule, 'wide')).toBe(true)
    expect(accepts(rule, 'tablet')).toBe(false)
    expect(accepts(rule, 1)).toBe(false)
  })
  test("anyone may read today's map and Street View loads, and no other counter", () => {
    const rule = rules.stats.daily.$date.$key['.read']
    const reads = (key) => new Function('$key', `return ${rule}`)(key)
    expect(reads('maps')).toBe(true)
    expect(reads('viewers')).toBe(true)
    expect(['visits', 'games', 'tz-America|Denver', 'points-move'].some(reads)).toBe(false)
  })
  test("anyone may read Google's limit for the day, and only the nightly job can set it", () => {
    expect(rules.stats.limit).toEqual({ '.read': true })
    expect(rules.stats['.write']).toBeUndefined()
    expect(rules['.write']).toBeUndefined()
  })
  describe('a daily challenge (a code starting with 9)', () => {
    const NOW = Date.parse('2026-12-21T18:00:00Z')
    const HOUR = 3_600_000
    const places5 = Array(5).fill({})
    /** The challenge rule, run on a new challenge the way the database would. */
    const accepts = (code, value, now = NOW) => {
      const node = (v) => ({
        val: () => v,
        exists: () => v != null,
        isNumber: () => typeof v === 'number',
        isString: () => typeof v === 'string',
        child: (path) => node(path.split('/').reduce((o, k) => o?.[k], v)),
        hasChildren: (keys) => keys.every((k) => v?.[k] !== undefined),
      })
      const $code = { matches: (re) => re.test(code), beginsWith: (p) => code.startsWith(p) }
      return new Function('$code', 'newData', 'now', `return ${rules.challenges.$code['.validate'].replaceAll('.val().matches(', '.val().match(')}`)($code, node(value), now)
    }
    const daily = (change = {}) => ({
      createdBy: 'me', daily: '2026-12-21', name: dailyName('2026-12-21'), closesAt: boardCloses('2026-12-21'), locations: places5, settings: { ...DAILY_SETTINGS, scoring: 7 }, ...change,
    })
    test("takes the day's settings", () => expect(accepts(dailyCode('2026-12-21'), daily())).toBe(true))
    describe.each(TRACK_IDS)('on the %s track', (track) => {
      const on = (settings, name = dailyName('2026-12-21', track)) => daily({ name, settings: { ...settings, scoring: 8 }, locations: Array(settings.rounds).fill({}) })
      const code = dailyCode('2026-12-21', track)
      test('takes its own settings and name', () => expect(accepts(code, on(TRACKS[track].settings))).toBe(true))
      test("refuses the other tracks' settings, and a name that isn't one of the games'", () => {
        for (const other of TRACK_IDS.filter((id) => id !== track)) {
          expect(accepts(code, on(TRACKS[other].settings))).toBeFalsy()
        }
        expect(accepts(code, on(TRACKS[track].settings, 'Luke rules · Mon, Dec 21'))).toBeFalsy()
      })
    })
    test('takes the name Daily from a copy of the game opened before there were tracks', () =>
      expect(accepts(dailyCode('2026-12-21'), daily({ name: 'Daily · Mon, Dec 21' }))).toBe(true))
    test('refuses a track there is none of', () => expect(accepts(dailyCode('2026-12-21').replace('9A', '9D'), daily())).toBeFalsy())
    test('takes 5 minutes a round too, from a copy of the game opened before it went down to 3', () =>
      expect(accepts(dailyCode('2026-12-21'), daily({ settings: { ...DAILY_SETTINGS, timeLimit: 300 } }))).toBe(true))
    test('open from the first place its day starts until the last where it ends', () => {
      const day = '2026-12-21'
      const at = (time) => accepts(dailyCode(day), daily(), Date.parse(time))
      expect(at('2026-12-20T10:00:00Z')).toBe(true) // Kiritimati, UTC+14
      expect(at('2026-12-20T09:00:00Z')).toBe(false)
    })
    test.each([
      ['another region', daily({ settings: { ...DAILY_SETTINGS, region: 'usa' } })],
      ['No move', daily({ settings: { ...DAILY_SETTINGS, movement: 'none' } })],
      ['3 rounds', daily({ settings: { ...DAILY_SETTINGS, rounds: 3 } })],
      ['a longer limit', daily({ settings: { ...DAILY_SETTINGS, timeLimit: 600 } })],
      ['a time between the two', daily({ settings: { ...DAILY_SETTINGS, timeLimit: 240 } })],
      ['no limit', daily({ settings: { ...DAILY_SETTINGS, timeLimit: 0 } })],
      ['speed counting', daily({ settings: { ...DAILY_SETTINGS, speed: true } })],
      ['open for days', daily({ closesAt: NOW + 52 * HOUR })],
      ['no day', daily({ daily: undefined })],
      ['too few places', daily({ locations: Array(4).fill({}) })],
      ['a name of its own', daily({ name: 'Anything' })],
    ])('refuses %s', (_, value) => expect(accepts(dailyCode('2026-12-21'), value)).toBeFalsy())
    describe("tomorrow's places, saved ahead", () => {
      const ahead = rules.dailyAhead.$code
      const run = (rule, { code = dailyCode('2026-12-22'), saved, value, uid = 'me' } = {}) => {
        const node = (v) => ({
          val: () => v ?? null,
          exists: () => v != null,
          isNumber: () => typeof v === 'number',
          child: (path) => node(path.split('/').reduce((o, k) => o?.[k], v)),
          hasChildren: (keys) => keys.every((k) => v?.[k] !== undefined),
        })
        const $code = { matches: (re) => re.test(code), beginsWith: (p) => code.startsWith(p) }
        const auth = { uid, token: { firebase: { sign_in_provider: 'google.com' } } }
        return new Function('$code', 'data', 'newData', 'now', 'auth', `return ${rule}`)($code, node(saved), node(value), NOW, auth)
      }
      const places = (change = {}) => ({ createdBy: 'me', opensAt: dayStarts('2026-12-22'), locations: places5, ready: true, ...change })
      test('are hidden until their day starts', () => {
        // The mark is midnight in Chicago; the first midnight anywhere is up to 20 hours before.
        expect(run(ahead['.read'], { saved: places({ opensAt: NOW + 20 * HOUR + 1 }) })).toBe(false)
        expect(run(ahead['.read'], { saved: places({ opensAt: NOW + 20 * HOUR }) })).toBe(true)
      })
      test('anyone signed in can see whether they are ready', () => expect(run(ahead.ready['.read'])).toBe(true))
      test('saved once, for the next day only', () => {
        expect(run(ahead['.write'], { value: places() })).toBe(true)
        expect(run(ahead['.write'], { saved: places(), value: places() })).toBe(false)
        expect(run(ahead['.validate'], { value: places() })).toBe(true)
        expect(run(ahead['.validate'], { value: places({ opensAt: NOW - 9 * HOUR }) })).toBe(false)
        expect(run(ahead['.validate'], { value: places({ opensAt: NOW + 46 * HOUR }) })).toBe(false)
        expect(run(ahead['.validate'], { value: places({ createdBy: 'luke' }) })).toBe(false)
        expect(run(ahead['.validate'], { code: 'ABCDE', value: places() })).toBe(false)
        expect(run(ahead['.validate'], { code: dailyCode('2026-12-23'), value: places() })).toBe(false)
      })
    })
    test('the rules read the day from any code, for the next 80 years', () => {
      const sum = rules.challenges.$code['.validate'].match(/closesAt'\)\.val\(\) === (\(1767225600000 .*?) \+ 36 \*/)[1]
      const read = new Function('$code', `return ${sum}`)
      for (let day = FIRST_DAILY; day < '2106'; day = nextDay(day)) {
        const code = dailyCode(day)
        if (dayOfCode(code) !== day) throw new Error(`${day} ${dayOfCode(code)}`)
        if (read({ matches: (re) => re.test(code) }) !== Date.parse(`${day}T00:00:00Z`) || !code.startsWith('9A')) throw new Error(`${day} ${code}`)
      }
    })
    test('other codes can have any settings', () =>
      expect(accepts('ABCDE', daily({ daily: undefined, settings: { ...DAILY_SETTINGS, region: 'usa' }, closesAt: NOW + 48 * HOUR }))).toBe(true))
  })
  describe("a player's streak and badges", () => {
    const player = rules.players.$uid
    const pattern = (rule) => new RegExp(rule.match(/\$\w+\.matches\(\/(.*?)\/\)/)[1])
    test('only the player writes them', () => expect(player['.write']).toContain('auth.uid === $uid'))
    test('every badge the game gives, and nothing else', () => {
      const ids = pattern(player.badges.$id['.validate'])
      for (const { id } of ALL_BADGES) expect(id).toMatch(ids)
      expect('made-up').not.toMatch(ids)
      expect(player.badges.$id['.validate']).toContain('!data.exists()')
    })
    test('a badge is dated by its game: from December 2026 to now, with a minute to spare for clocks', () => {
      const NOW = Date.parse('2027-01-10T12:00:00Z')
      const rule = new Function('$id', 'data', 'newData', 'now', `return ${player.badges.$id['.validate']}`)
      const ok = (at, exists = false) => rule({ matches: (re) => re.test('first-win') }, { exists: () => exists }, { isNumber: () => typeof at === 'number', val: () => at }, NOW)
      expect(ok(NOW) && ok(NOW + 30_000) && ok(Date.parse('2026-12-11T12:00:00Z'))).toBe(true)
      for (const at of [NOW + 61_000, Date.parse('2026-11-30T12:00:00Z'), 0, '5', true]) expect(ok(at)).toBe(false)
      expect(ok(NOW, true)).toBe(false) // never changed once saved
    })
    test('every country the game picks, as a key', () => {
      const rule = new Function('$c', 'newData', `return ${player.countries.$c['.validate']}`)
      for (const name of PICKABLE_COUNTRIES) expect(rule(countryKey(name), { val: () => true })).toBe(true)
      expect(rule('x'.repeat(61), { val: () => true })).toBe(false)
      expect(rule('France', { val: () => 1 })).toBe(false)
    })
    test('right guesses per challenge: a whole number, at most one a round', () => {
      const rule = new Function('$code', 'newData', `return ${player.right.$code['.validate']}`)
      const ok = (code, n) => rule({ matches: (re) => re.test(code) }, { isNumber: () => typeof n === 'number', val: () => n })
      expect(ok('ABCDE', 1) && ok('9ABCD', 10)).toBe(true)
      for (const [code, n] of [['ABCDE', 0], ['ABCDE', 213], ['ABCDE', 1.5], ['ABCDE', '3'], ['nope', 3]]) expect(ok(code, n)).toBe(false)
    })
    test('close guesses per challenge and range: a whole number, at most one a round', () => {
      const rule = new Function('$code', '$range', 'newData', `return ${player.close.$code.$range['.validate']}`)
      const key = (k) => ({ matches: (re) => re.test(k) })
      const ok = (code, range, n) => rule(key(code), key(range), { isNumber: () => typeof n === 'number', val: () => n })
      for (const { range } of CLOSE_TRACKS) expect(ok('9ABCD', range, 10)).toBe(true)
      for (const [code, range, n] of [['ABCDE', 'mi100', 0], ['ABCDE', 'mi100', 213], ['ABCDE', 'mi25', 1], ['nope', 'mi1', 1]]) expect(ok(code, range, n)).toBe(false)
    })
    test('wins per challenge: how many players it had, or true from an older version', () => {
      const rule = new Function('$code', 'newData', `return ${player.wins.$code['.validate']}`)
      const ok = (code, n) => rule({ matches: (re) => re.test(code) }, { isNumber: () => typeof n === 'number', val: () => n })
      for (const n of [2, 14, true]) expect(ok('ABCDE', n)).toBe(true)
      for (const [code, n] of [['ABCDE', 1], ['ABCDE', 2.5], ['ABCDE', '3'], ['nope', 3]]) expect(ok(code, n)).toBe(false)
    })
    test('nothing else under a player', () => expect(player.$other['.validate']).toBe(false))
  })
  describe('challenges are found by their link or code', () => {
    /** A rule run the way the database would: `saved` is the whole database before the write. */
    const run = (rule, { saved = {}, data, value, uid = 'me', admin = false, provider = 'google.com', $uid = 'me', $code = 'ABCDE' } = {}) => {
      const node = (v) => ({
        val: () => v ?? null, exists: () => v != null, isNumber: () => typeof v === 'number', isString: () => typeof v === 'string',
        child: (path) => node(String(path).split('/').reduce((o, k) => o?.[k], v)),
      })
      const auth = uid && { uid, token: { firebase: { sign_in_provider: provider } } }
      const key = { matches: (re) => re.test($code), beginsWith: (p) => $code.startsWith(p), toString: () => $code }
      return new Function('$uid', '$code', 'root', 'data', 'newData', 'auth', 'now', 'query', `return ${rule}`)(
        $uid, key, node({ admins: admin ? { [uid]: true } : {}, ...saved }), node(data), node(value), auth, 1000, { orderByChild: 'closesAt', startAt: 2000 })
    }
    const mine = rules.myChallenges.$uid
    test('nobody but an admin can list them all', () => {
      expect(run(rules.challenges['.read'])).toBe(false)
      expect(run(rules.challenges['.read'], { admin: true })).toBe(true)
    })
    test('anyone signed in can still open one by its code', () => expect(run(rules.challenges.$code['.read'])).toBe(true))
    test("a player's list is theirs alone", () => {
      expect(run(mine['.read'])).toBe(true)
      expect(run(mine['.read'], { uid: 'luke' })).toBe(false)
      expect(run(mine['.read'], { uid: null })).toBeFalsy()
      expect(run(mine.$code['.write'], { value: 5 })).toBe(true)
      expect(run(mine.$code['.write'], { value: 5, uid: 'luke' })).toBe(false)
    })
    test('it holds real challenges with their closing time, and no dailies', () => {
      const saved = { challenges: { ABCDE: { closesAt: 5 }, '9AAAB': { closesAt: 5 } } }
      expect(run(mine.$code['.validate'], { saved, value: 5 })).toBe(true)
      expect(run(mine.$code['.validate'], { saved, value: 6 })).toBe(false)
      expect(run(mine.$code['.validate'], { saved, value: 5, $code: 'ZZZZZ' })).toBe(false)
      expect(run(mine.$code['.validate'], { saved, value: 5, $code: '9AAAB' })).toBe(false)
    })
    test('its creator can delete one that nobody else has started, and only that', () => {
      const rule = rules.challenges.$code['.write']
      const data = { createdBy: 'me', closesAt: 5 }
      expect(run(rule, { data })).toBe(true)
      expect(run(rule, { data: { ...data, results: { luke: {} } } })).toBe(false)
      expect(run(rule, { data: { ...data, results: { luke: {} } }, admin: true })).toBe(false)
      expect(run(rule, { data, uid: 'luke' })).toBe(false)
      expect(run(rule, { data, uid: null })).toBeFalsy()
      expect(run(rule, { data, value: { ...data, closesAt: 9 } })).toBe(false) // no changing it
      expect(run(rule, { data, $code: '9AAAB' })).toBe(false) // a daily is everyone's
      expect(run(rule, {})).toBe(false)
      expect(run(rule, { value: data })).toBe(true) // creating still works
      expect(run(rule, { value: data, uid: 'luke' })).toBe(false)
    })
    test('a player can take one off their own list', () => {
      expect(run(mine.$code['.write'], { data: 5 })).toBe(true)
      expect(run(mine.$code['.write'], { data: 5, uid: 'luke' })).toBe(false)
    })
    describe('the list for everyone', () => {
      const all = rules.listedChallenges
      const flag = rules.challenges.$code.listed
      const challenge = { createdBy: 'me', closesAt: 5000, listed: true }
      /** Whether the database takes a write, as { path: value } from `before`, checking each path's rules. */
      const takes = (before, changes, { uid = 'me', $code = 'ABCDE' } = {}) => {
        const after = structuredClone(before)
        for (const [path, value] of Object.entries(changes)) {
          const keys = path.split('/')
          const last = keys.pop()
          keys.reduce((o, k) => (o[k] ??= {}), after)[last] = value
        }
        const node = (db, keys) => {
          const v = keys.reduce((o, k) => o?.[k], db)
          return {
            val: () => v ?? null, exists: () => v != null, isNumber: () => typeof v === 'number',
            child: (p) => node(db, [...keys, ...String(p).split('/')]), parent: () => node(db, keys.slice(0, -1)),
          }
        }
        const auth = uid && { uid, token: { firebase: { sign_in_provider: 'google.com' } } }
        const key = { beginsWith: (p) => $code.startsWith(p), toString: () => $code }
        return Object.entries(changes).every(([path, value]) => {
          const rule = path.startsWith('listedChallenges') ? all.$code : flag
          const ok = (kind) => new Function('$code', 'root', 'data', 'newData', 'auth', 'now', `return ${rule[kind]}`)(
            key, node(before, []), node(before, path.split('/')), node(after, path.split('/')), auth, 1000)
          return Boolean(ok('.write') && (value === null || ok('.validate')))
        })
      }
      const has = (c, entry) => ({ challenges: { ABCDE: c }, listedChallenges: { ABCDE: entry } })
      const on = { 'challenges/ABCDE/listed': true, 'listedChallenges/ABCDE': 5000 }
      const off = { 'challenges/ABCDE/listed': null, 'listedChallenges/ABCDE': null }
      const linkOnly = { ...challenge, listed: undefined }

      test('is there for anyone signed in to read', () => {
        expect(run(all['.read'], { uid: 'luke' })).toBe(true)
        expect(run(all['.read'], { uid: null })).toBeFalsy()
        expect(run(all['.read'], { provider: 'anonymous' })).toBe(false)
        expect(all['.indexOn']).toBe('.value')
        expect(all['.write']).toBeUndefined()
      })
      test('takes listed challenges from their creators only, with their closing time', () => {
        const add = { 'listedChallenges/ABCDE': 5000 }
        expect(takes(has(challenge), add)).toBe(true)
        expect(takes(has(challenge), add, { uid: 'luke' })).toBe(false)
        expect(takes(has(challenge), add, { uid: null })).toBe(false)
        expect(takes(has(challenge), { 'listedChallenges/ABCDE': 6000 })).toBe(false)
        expect(takes(has(linkOnly), add)).toBe(false)
        expect(takes({}, add)).toBe(false)
      })
      test('a creator can put an open challenge on it, or take it off again', () => {
        expect(takes(has(linkOnly), on)).toBe(true)
        expect(takes(has(challenge, 5000), off)).toBe(true)
        for (const uid of ['luke', null]) {
          expect(takes(has(linkOnly), on, { uid })).toBe(false)
          expect(takes(has(challenge, 5000), off, { uid })).toBe(false)
        }
      })
      test('but not once it has closed', () => {
        expect(takes(has({ ...linkOnly, closesAt: 900 }), { 'challenges/ABCDE/listed': true })).toBe(false)
        expect(takes(has({ ...challenge, closesAt: 900 }), { 'challenges/ABCDE/listed': null })).toBe(false)
      })
      test('one stays on it while it is listed, and goes when it no longer is, or is deleted', () => {
        const remove = { 'listedChallenges/ABCDE': null }
        expect(takes(has(challenge, 5000), remove)).toBe(false)
        expect(takes(has(linkOnly, 5000), remove)).toBe(true)
        expect(takes(has(undefined, 5000), remove)).toBe(true)
        expect(takes(has(undefined, 5000), remove, { uid: null })).toBe(false)
      })
      test('never a daily, and listed is true or nothing', () => {
        expect(run(flag['.validate'], { value: true })).toBe(true)
        expect(run(flag['.validate'], { value: false })).toBe(false)
        expect(run(flag['.validate'], { value: 'yes' })).toBe(false)
        expect(run(flag['.validate'], { value: true, $code: '9AAAB' })).toBe(false)
      })
    })
    test('what a player hides is theirs alone, and only challenges they created', () => {
      const hidden = rules.hiddenChallenges.$uid
      const saved = { challenges: { ABCDE: { createdBy: 'me' }, ZZZZZ: { createdBy: 'luke' } } }
      for (const kind of ['.read', '.write']) {
        expect(run(hidden[kind], { value: { ABCDE: true } })).toBe(true)
        expect(run(hidden[kind], { value: { ABCDE: true }, uid: 'luke' })).toBe(false)
      }
      expect(run(hidden.$code['.validate'], { saved, value: true })).toBe(true)
      expect(run(hidden.$code['.validate'], { saved, value: 'x' })).toBe(false)
      expect(run(hidden.$code['.validate'], { saved, value: true, $code: 'ZZZZZ' })).toBe(false)
    })
    test("a player's wins hold challenge codes, so others see only their streak", () => {
      expect(run(rules.players.$uid['.read'])).toBe(true)
      expect(run(rules.players.$uid['.read'], { uid: 'luke' })).toBe(false)
      expect(run(rules.players.$uid.streak['.read'], { uid: 'luke' })).toBe(true)
    })
  })
  describe('Delete my data', () => {
    const run = (rule, { data, value = null, uid = 'me', closesAt = 2000 } = {}) => {
      const node = (v) => ({ val: () => v ?? null, exists: () => v != null, child: (path) => node(String(path).split('/').reduce((o, k) => o?.[k], v)) })
      const auth = uid && { uid, token: { firebase: { sign_in_provider: 'google.com' } } }
      return new Function('$uid', '$code', 'root', 'data', 'newData', 'auth', 'now', `return ${rule}`)(
        'me', 'ABCDE', node({ challenges: { ABCDE: { closesAt } } }), node(data), node(value), auth, 1000)
    }
    const finished = { finishedAt: 5 }
    test.each(['players', 'myChallenges', 'hiddenChallenges', 'soloResults', 'singlePlayer'])('a player can remove all of their own %s, and nobody else can', (list) => {
      const rule = rules[list].$uid['.write']
      expect(run(rule, { data: { a: 1 } })).toBe(true)
      expect(run(rule, { data: { a: 1 }, uid: 'luke' })).toBe(false)
      expect(run(rule, { data: { a: 1 }, uid: null })).toBeFalsy()
    })
    test.each(['myChallenges', 'soloResults', 'singlePlayer'])('changing or thinning out %s still goes by its own rules', (list) =>
      expect(run(rules[list].$uid['.write'], { data: { a: 1, b: 1 }, value: { a: 1 } })).toBe(false))
    test('a player can take their result off a challenge, even finished or closed, but not change it', () => {
      const rule = rules.challenges.$code.results.$uid['.write']
      expect(run(rule, { data: finished, closesAt: 500 })).toBe(true)
      expect(run(rule, { data: finished, uid: 'luke' })).toBe(false)
      expect(run(rule, { data: finished, value: finished })).toBe(false)
      expect(run(rule, { data: {}, value: {}, closesAt: 500 })).toBe(false)
      expect(run(rule, { data: {}, value: {} })).toBe(true)
    })
  })
  describe('round checks and result times', () => {
    const NOW = 1000
    /** Runs a rule at `path` with the whole database before and after the write. */
    const run = (rule, path, { before = {}, after = before, uid = 'me', admin = false, provider = 'google.com' } = {}) => {
      const node = (db, keys) => {
        const v = keys.reduce((o, k) => o?.[k], db)
        return {
          val: () => v ?? null, exists: () => v != null, isNumber: () => typeof v === 'number',
          child: (p) => node(db, [...keys, ...String(p).split('/')]), parent: () => node(db, keys.slice(0, -1)),
          hasChildren: (names) => names.every((k) => v?.[k] !== undefined),
        }
      }
      const keys = path.split('/')
      const root = { ...before, admins: admin ? { [uid]: true } : {} }
      const auth = uid && { uid, token: { firebase: { sign_in_provider: provider } } }
      const $round = { matches: (re) => re.test(keys[3]), toString: () => keys[3] }
      return Boolean(new Function('$uid', '$code', '$round', 'root', 'data', 'newData', 'auth', 'now', `return ${rule}`)(
        'me', 'ABCDE', $round, node(root, []), node(before, keys), node(after, keys), auth, NOW))
    }
    const mine = rules.checks?.$code.$uid
    const round = mine?.$round
    const db = (check, { closesAt = 2000, result = { total: 0 } } = {}) => ({
      challenges: { ABCDE: { closesAt, settings: { rounds: 5 }, ...(result && { results: { me: result } }) } }, ...(check && { checks: { ABCDE: { me: { 0: check } } } }),
    })
    const AT = 'checks/ABCDE/me/0'
    test('only an admin can read them, not even the player', () => {
      expect(run(rules.checks['.read'], 'checks')).toBe(false)
      expect(run(rules.checks['.read'], 'checks', { admin: true })).toBe(true)
      for (const level of [rules.checks.$code, mine, round]) expect(level['.read']).toBeUndefined()
    })
    test('only the player writes theirs, while the challenge is open', () => {
      const after = db({ startedAt: NOW })
      expect(run(round['.write'], AT, { before: db(), after })).toBe(true)
      expect(run(round['.write'], AT, { before: db(), after, uid: 'luke' })).toBe(false)
      expect(run(round['.write'], AT, { before: db(), after, uid: null })).toBe(false)
      expect(run(round['.write'], AT, { before: db(null, { closesAt: 500 }), after })).toBe(false)
      expect(run(round['.write'], AT, { before: after, after: db() })).toBe(false) // no deleting one round
    })
    test('times are the database clock, and set once', () => {
      const start = round.startedAt['.validate']
      expect(run(start, `${AT}/startedAt`, { before: db(), after: db({ startedAt: NOW }) })).toBe(true)
      expect(run(start, `${AT}/startedAt`, { before: db(), after: db({ startedAt: 5 }) })).toBe(false)
      expect(run(start, `${AT}/startedAt`, { before: db({ startedAt: 5 }), after: db({ startedAt: NOW }) })).toBe(false)
      const guess = round.guessedAt['.validate']
      const started = db({ startedAt: 5 })
      expect(run(guess, `${AT}/guessedAt`, { before: started, after: db({ startedAt: 5, guessedAt: NOW }) })).toBe(true)
      expect(run(guess, `${AT}/guessedAt`, { before: started, after: db({ startedAt: 5, guessedAt: 9 }) })).toBe(false)
      expect(run(guess, `${AT}/guessedAt`, { before: db({ startedAt: 5, guessedAt: 9 }), after: db({ startedAt: 5, guessedAt: NOW }) })).toBe(false)
      expect(run(round['.validate'], AT, { after: db({ guessedAt: NOW }) })).toBe(false)
      expect(run(round['.validate'], 'checks/ABCDE/me/x1', { after: { checks: { ABCDE: { me: { x1: { startedAt: NOW } } } } } })).toBe(false)
    })
    test('time away is whole numbers, set once', () => {
      for (const key of ['away', 'awaySeconds']) {
        const ok = (value, saved) => run(round[key]['.validate'], `${AT}/${key}`, { before: db({ startedAt: 5, [key]: saved }), after: db({ startedAt: 5, [key]: value }) })
        expect(ok(0) && ok(604800)).toBe(true)
        for (const bad of [-1, 1.5, 604801, 'x']) expect(ok(bad)).toBe(false)
        expect(ok(0, 40)).toBe(false)
      }
      expect(round.$other['.validate']).toBe(false)
    })
    test('they go only together with the result, as Delete my data does', () => {
      const before = db({ startedAt: 5 })
      expect(run(mine['.write'], 'checks/ABCDE/me', { before, after: db(null, { result: null }) })).toBe(true)
      expect(run(mine['.write'], 'checks/ABCDE/me', { before, after: {} })).toBe(true) // the challenge is gone
      expect(run(mine['.write'], 'checks/ABCDE/me', { before, after: db() })).toBe(false)
      expect(run(mine['.write'], 'checks/ABCDE/me', { before, after: db(null, { result: null }), uid: 'luke' })).toBe(false)
    })
    test("a result's start and finish are the database clock", () => {
      const result = rules.challenges.$code.results.$uid
      const at = (key, before, value) => run(result[key]['.validate'], `challenges/ABCDE/results/me/${key}`, {
        before: db(null, { result: { [key]: before } }), after: db(null, { result: { rounds: Array(5).fill({}), [key]: value } }) })
      expect(at('startedAt', undefined, NOW) && at('startedAt', 5, 5) && at('finishedAt', undefined, NOW)).toBe(true)
      expect(at('startedAt', undefined, 5) || at('startedAt', 5, NOW) || at('finishedAt', undefined, 5)).toBe(false)
    })
  })
  describe('page views', () => {
    const NOW = 1000
    const views = rules.pageViews
    const mine = views?.$day.$uid
    const run = (rule, { data, value, parent, uid = 'me', admin = false, provider = 'google.com', $day = '2026-12-21', $id = '-OabcdefghijklmnopQ' + 'r' } = {}) => {
      const node = (v) => ({
        val: () => v ?? null, exists: () => v != null, isString: () => typeof v === 'string', isNumber: () => typeof v === 'number', isBoolean: () => typeof v === 'boolean',
        child: (path) => node(String(path).split('/').reduce((o, k) => o?.[k], v)), parent: () => node(parent),
        hasChildren: (keys) => keys.every((k) => v?.[k] !== undefined),
      })
      const text = (t) => ({ matches: (re) => re.test(t), toString: () => t })
      const auth = uid && { uid, token: { firebase: { sign_in_provider: provider } } }
      // In the rules a value has matches() too; in JavaScript only a string's test is close.
      const js = rule.replaceAll(/newData\.val\(\)\.matches\((\/.*?\/)\)/g, '$1.test(newData.val())')
      return Boolean(new Function('$uid', '$day', '$id', 'root', 'data', 'newData', 'auth', 'now', `return ${js}`)(
        'me', text($day), text($id), node({ admins: admin ? { [uid]: true } : {} }), node(data), node(value), auth, NOW))
    }
    const view = { path: '/', from: 'entry', device: 'phone', at: NOW }
    test('only an admin can read them, not even the player', () => {
      expect(run(views['.read'])).toBe(false)
      expect(run(views['.read'], { uid: null })).toBe(false)
      expect(run(views['.read'], { admin: true })).toBe(true)
      for (const level of [views.$day, mine, mine.$id]) expect(level['.read']).toBeUndefined()
    })
    test('a signed-in player adds their own, which never change, and the owner adds none', () => {
      const write = mine.$id['.write']
      expect(run(write, { value: view })).toBe(true)
      expect(run(write, { value: view, uid: 'luke' })).toBe(false)
      expect(run(write, { value: view, uid: null })).toBe(false)
      expect(run(write, { value: view, provider: 'anonymous' })).toBe(false)
      expect(run(write, { value: view, data: view })).toBe(false)
      expect(run(write, { data: view })).toBe(false)
      expect(run(write, { value: view, admin: true })).toBe(false)
    })
    test('Delete my data can take all of a day away, and nothing less', () => {
      expect(run(mine['.write'], { data: { a: view } })).toBe(true)
      expect(run(mine['.write'], { data: { a: view }, uid: 'luke' })).toBe(false)
      expect(run(mine['.write'], { data: { a: view }, value: { b: view } })).toBe(false)
    })
    test('only an admin can remove a whole day, and nobody can change one', () => {
      const rule = views.$day['.write']
      const data = { luke: { a: view } }
      expect(run(rule, { data, admin: true })).toBe(true)
      expect(run(rule, { data })).toBe(false)
      expect(run(rule, { data, uid: null })).toBe(false)
      expect(run(rule, { data, value: { me: { a: view } }, admin: true })).toBe(false)
      expect(views['.write']).toBeUndefined()
    })
    test('a real day, a real key and every field', () => {
      const rule = mine.$id['.validate']
      expect(run(rule, { value: view })).toBe(true)
      expect(run(rule, { value: view, $day: 'x' })).toBe(false)
      expect(run(rule, { value: view, $id: 'x' })).toBe(false)
      for (const key of Object.keys(view)) expect(run(rule, { value: { ...view, [key]: undefined } })).toBe(false)
      expect(mine.$id.$other['.validate']).toBe(false)
    })
    test('every page the game has, and nothing with a code or question mark in it', () => {
      for (const path of Object.keys(PAGES)) {
        expect(run(mine.$id.path['.validate'], { value: path }), path).toBe(true)
        expect(run(mine.$id.from['.validate'], { value: path }), path).toBe(true)
      }
      expect(run(mine.$id.from['.validate'], { value: 'entry' })).toBe(true)
      for (const bad of ['entry', '/c/ABCDE', '/?c=ABCDE', '/admin', '/singles', '', 5]) expect(run(mine.$id.path['.validate'], { value: bad }), String(bad)).toBe(false)
    })
    test("the device, whether they were invited or came from the daily's card, and the database's clock", () => {
      const ok = (key, value) => run(mine.$id[key]['.validate'], { value })
      expect(ok('device', 'phone') && ok('device', 'wide') && ok('invited', true) && ok('card', true) && ok('at', NOW)).toBe(true)
      expect(ok('device', 'tablet') || ok('invited', false) || ok('invited', 'yes') || ok('card', false) || ok('at', 5)).toBe(false)
    })
  })
  describe('your daily (single player)', () => {
    const DAY = 86_400_000
    const NOW = Date.parse('2026-12-21T18:00:00Z')
    const CODE = dailyCode('2026-12-21')
    const run = (rule, { saved = {}, data, value, parent, uid = 'me', $code = CODE, $round = '0', now = NOW } = {}) => {
      const node = (v, up) => ({
        val: () => v ?? null, exists: () => v != null, isNumber: () => typeof v === 'number', isBoolean: () => typeof v === 'boolean', isString: () => typeof v === 'string',
        child: (path) => node(String(path).split('/').reduce((o, k) => o?.[k], v)), parent: () => node(up),
        hasChildren: (keys) => keys.every((k) => v?.[k] !== undefined),
      })
      const text = (t) => ({ matches: (re) => re.test(t), beginsWith: (p) => t.startsWith(p), toString: () => t })
      const auth = uid && { uid, token: { firebase: { sign_in_provider: 'google.com' } } }
      return new Function('$uid', '$code', '$round', 'root', 'data', 'newData', 'auth', 'now', `return ${rule}`)(
        'me', text($code), text($round), node(saved), node(data), node(value, parent), auth, now)
    }
    const places = rules.soloDaily.$code
    const mine = rules.soloResults.$uid
    test('results can be read by their player and by an admin, who gets them all', () => {
      const admins = { admins: { me: true } }
      expect(run(rules.soloResults['.read'])).toBe(false)
      expect(run(rules.soloResults['.read'], { uid: null })).toBe(false)
      expect(run(rules.soloResults['.read'], { saved: admins, uid: 'luke' })).toBe(false)
      expect(run(rules.soloResults['.read'], { saved: admins })).toBe(true)
      expect(run(mine['.read'])).toBe(true)
      expect(run(mine['.read'], { uid: 'luke' })).toBe(false)
      expect(rules.soloResults['.read']).toBe(rules.singlePlayer['.read'])
    })
    const saved = (opensAt = NOW - 5) => ({ soloDaily: { [CODE]: { opensAt } } })
    test('its places are hidden until the day starts, and saved once', () => {
      expect(run(places['.read'], { data: { opensAt: NOW + (20 / 24) * DAY + 1 } })).toBe(false)
      expect(run(places['.read'], { data: { opensAt: NOW + (20 / 24) * DAY } })).toBe(true)
      const value = { createdBy: 'me', opensAt: dayStarts('2026-12-21'), locations: Array(5).fill({}), ready: true }
      expect(run(places['.write'], { value })).toBe(true)
      expect(run(places['.write'], { data: value, value })).toBe(false)
      expect(run(places['.validate'], { value })).toBe(true)
      expect(run(places['.validate'], { value: { ...value, opensAt: NOW + 2 * DAY } })).toBe(false)
      expect(run(places['.validate'], { value: { ...value, opensAt: NOW - 2 * DAY } })).toBe(false)
      expect(run(places['.validate'], { value, $code: 'ABCDE' })).toBe(false)
    })
    test.each(TRACK_IDS)('%s takes its own number of places, and results with its own settings only', (id) => {
      const $code = dailyCode('2026-12-21', id)
      const { rounds, timeLimit, speed } = TRACKS[id].settings
      const value = (n) => ({ createdBy: 'me', opensAt: dayStarts('2026-12-21'), locations: Array(n).fill({}), ready: true })
      for (const n of [1, 2, 3, 4, 5, 6]) expect(run(places['.validate'], { value: value(n), $code })).toBe(n === rounds)
      const rule = mine.$code
      const open = id === 'daily' // whose codes also hold results from when players chose
      expect(run(rule.timeLimit['.validate'], { value: timeLimit, $code })).toBe(true)
      expect(run(rule.timeLimit['.validate'], { value: 600, $code })).toBe(open)
      expect(run(rule.speed['.validate'], { value: speed, $code })).toBe(true)
      expect(run(rule.speed['.validate'], { value: !speed, $code })).toBe(open)
      const start = { day: 'x', startedAt: 1, total: 0 }
      expect(run(rule['.validate'], { value: start, $code })).toBe(open)
      expect(run(rule['.validate'], { value: { ...start, timeLimit, speed, scoring: 8 }, $code })).toBe(true)
      expect(run(rule.total['.validate'], { value: rounds * 5000, $code })).toBe(true)
      expect(run(rule.total['.validate'], { value: rounds * 5000 + 1, $code })).toBe(false)
      for (const n of [rounds - 1, rounds]) {
        expect(run(rule.rounds.$round['.validate'], { value: { score: 1 }, $code, $round: String(n) })).toBe(n < rounds)
        expect(run(rule.finishedAt['.validate'], { value: NOW, parent: { rounds: Array(n).fill({ score: 1 }) }, $code })).toBe(n === rounds)
      }
    })
    test.each([
      ['Kiritimati, first to start a day', 14], ['Tokyo', 9], ['London', 0], ['Chicago', -6], ['Denver', -7], ['Samoa', -11], ['the last to end it', -12],
    ])('%s can play both dailies from midnight to midnight, and find the next day ahead', (_, offset) => {
      for (const day of ['2026-12-21', '2026-07-04']) {
        const starts = Date.parse(`${day}T00:00:00Z`) - offset * 3_600_000
        for (const time of [starts, starts + DAY - 1]) {
          const today = dayStarts(day)
          const tomorrow = dayStarts(nextDay(day))
          const value = (opensAt) => ({ createdBy: 'me', opensAt, locations: Array(5).fill({}), ready: true })
          const at = { now: time, $code: dailyCode(day) }
          const next = { now: time, $code: dailyCode(nextDay(day)) }
          for (const { $code: list } of [rules.soloDaily, rules.dailyAhead]) {
            expect(run(list['.read'], { ...at, data: { opensAt: today } })).toBe(true)
            expect(run(list['.validate'], { ...next, value: value(tomorrow) })).toBe(true)
          }
          expect(run(places['.validate'], { ...at, value: value(today) })).toBe(true)
          expect(run(mine.$code['.write'], { ...at, saved: { soloDaily: { [at.$code]: { opensAt: today } } }, value: {} })).toBe(true)
        }
      }
    })
    test('your results are yours alone to read and write', () => {
      expect(run(mine['.read'])).toBe(true)
      expect(run(mine['.read'], { uid: 'luke' })).toBe(false)
      expect(run(mine.$code['.write'], { saved: saved(), value: {} })).toBe(true)
      expect(run(mine.$code['.write'], { saved: saved(), value: {}, uid: 'luke' })).toBe(false)
    })
    test("a daily's own time and scoring: whole minutes up to 180 or no limit, and fixed once it's started", () => {
      const { timeLimit, speed } = mine.$code
      for (const n of [0, 60, 300, 10800]) expect(run(timeLimit['.validate'], { value: n })).toBe(true)
      for (const n of [-60, 30, 90, 10860, '300', true]) expect(run(timeLimit['.validate'], { value: n })).toBe(false)
      expect(run(timeLimit['.validate'], { data: 300, value: 300 })).toBe(true)
      expect(run(timeLimit['.validate'], { data: 300, value: 60 })).toBe(false)
      for (const on of [true, false]) expect(run(speed['.validate'], { value: on })).toBe(true)
      expect(run(speed['.validate'], { value: 'yes' })).toBe(false)
      expect(run(speed['.validate'], { data: false, value: true })).toBe(false)
      const chosen = rules.players.$uid.daily
      for (const n of [0, 60, 10800]) expect(run(chosen.timeLimit['.validate'], { value: n })).toBe(true)
      for (const n of [-60, 90, 10860, '300']) expect(run(chosen.timeLimit['.validate'], { value: n })).toBe(false)
      expect(run(chosen.speed['.validate'], { value: true })).toBe(true)
      expect(run(chosen.speed['.validate'], { value: 1 })).toBe(false)
      expect(run(chosen['.validate'], { value: { timeLimit: 0, speed: false } })).toBe(true)
      expect(run(chosen['.validate'], { value: { speed: false } })).toBe(false)
      expect(chosen.$other['.validate']).toBe(false)
    })
    test('one play a day: no early start, none long after, and nothing changes once finished', () => {
      expect(run(mine.$code['.write'], { saved: saved(NOW + DAY), value: {} })).toBe(false)
      expect(run(mine.$code['.write'], { saved: saved(NOW - 3 * DAY), value: {} })).toBe(false)
      expect(run(mine.$code['.write'], { value: {} })).toBe(false)
      expect(run(mine.$code['.write'], { saved: saved(), data: { finishedAt: 1 }, value: {} })).toBe(false)
      expect(run(mine.$code.pausedAfter['.validate'], { value: 60_000 })).toBe(true)
      expect(run(mine.$code.pausedAfter['.validate'], { value: -1 })).toBe(false)
      expect(run(mine.$code.pausedAfter['.validate'], { value: 'x' })).toBe(false)
      const round = mine.$code.rounds.$round['.validate']
      expect(run(round, { value: { score: 5000 } })).toBe(true)
      expect(run(round, { value: { score: 5001 } })).toBe(false)
      expect(run(round, { data: { score: 1 }, value: { score: 5000 } })).toBe(false)
      expect(run(round, { value: { score: 1 }, $round: '5' })).toBe(false)
      const finish = mine.$code.finishedAt['.validate']
      expect(run(finish, { value: NOW, parent: { rounds: Array(5).fill({ score: 1 }) } })).toBe(true)
      expect(run(finish, { value: NOW, parent: { rounds: Array(4).fill({ score: 1 }) } })).toBe(false)
    })
  })
  test('every region can be counted and saved, famous places too', () => {
    const saved = new RegExp(rules.singlePlayer.$uid.$game.region['.validate'].match(/matches\(\/(.*?)\/\)/)[1])
    for (const region of Object.keys(REGIONS)) {
      expect(`region-${region}`).toMatch(counter)
      expect(region).toMatch(saved)
    }
    expect(Object.keys(REGIONS)).toContain('famous')
  })
  test('accept names as long as the game allows', () =>
    expect(rules.challenges.$code.name['.validate']).toContain(`length <= ${NAME_LENGTH}`))
})
