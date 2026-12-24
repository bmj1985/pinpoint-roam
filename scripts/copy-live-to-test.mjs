/**
 * Copies the live game's database to the test site's, so there is real history to try features on. Players other than
 * the ones named, or signed in to the test site, get a made-up name and ID with their real scores and guesses.
 * It only ever READS the live project, and only ever WRITES to the test one.
 *
 *   node scripts/copy-live-to-test.mjs EMAIL …           says what it would change
 *   node scripts/copy-live-to-test.mjs EMAIL … --write   changes it, after backing up the test database
 *   … --replace                                        makes the live copy win over what was played there
 *
 * EMAIL (or the part before its @) is someone whose real name to keep though they haven't signed in to the test site.
 * Whoever has signed in there gets their history under their account, matched by email: run it again for anyone who
 * signs in later. Made-up players are only records in the database, with no account, and each run makes them afresh.
 * Games played on the test site are kept, and win over the live copy where both have a record. With --replace the live
 * copy replaces them, so the two match. Only feedback, admins, and today's dailies and map counts there stay.
 *
 * Left out: today's and later dailies, so today's can still be played there and nobody sees a live one early, and
 * today's map counts and the map limit, which would close the test site's maps. Also other players' photos, feedback
 * and the titles they typed.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { fileURLToPath } from 'node:url'
import { CODE_CHARS } from '../src/lib/codes.js'

const LIVE = 'pinpoint-roam-8c75f'
const TEST = 'pinpoint-roam-test'

/** How many levels down each list's records are. A record is copied whole, never mixed from both databases. */
const LISTS = {
  admins: 1, soloDaily: 1, listedChallenges: 1, dailyAhead: 1,
  myChallenges: 2, hiddenChallenges: 2, singlePlayer: 2, soloResults: 2, checks: 2, feedback: 2, pageViews: 2, stats: 3,
  players: 3, challenges: 1,
}
const isTree = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Both trees' records, with `first`'s where both have one. */
function merge(first, second, depth) {
  if (first == null) return second
  if (second == null || !depth || !isTree(first) || !isTree(second)) return first
  return Object.fromEntries([...new Set([...Object.keys(second), ...Object.keys(first)])].map((key) => [key, merge(first[key], second[key], depth - 1)]))
}

/** Days since 2026 in a daily's code, or -1 for any other code (see src/lib/daily.js). */
const dayNumber = (code) => (code[0] === '9' ? [...code.slice(2)].reduce((n, c) => n * CODE_CHARS.length + CODE_CHARS.indexOf(c), 0) : -1)
const dayOf = (today) => Math.round((Date.parse(today) - Date.UTC(2026, 0, 1)) / 86_400_000)
const without = (tree, drop) => Object.fromEntries(Object.entries(tree ?? {}).filter(([key]) => !drop(key)))
const each = (tree, fn) => Object.fromEntries(Object.entries(tree ?? {}).map(([key, v]) => [key, fn(v)]))

/** The live data that's to be copied: everything but the day's own dailies and map counts. */
function toCopy(live, today) {
  const n = dayOf(today)
  const tooNew = (code) => dayNumber(code) >= n
  const { limit: _, daily, ...stats } = live.stats ?? {}
  const copy = { ...live, stats: { ...stats, daily: without(daily, (day) => day >= today) } }
  for (const list of ['challenges', 'soloDaily', 'dailyAhead', 'checks']) copy[list] = without(live[list], tooNew)
  for (const list of ['soloResults', 'myChallenges']) copy[list] = without(each(live[list], (mine) => without(mine, tooNew)), (id) => !Object.keys(live[list][id]).some((code) => !tooNew(code)))
  return copy
}

const MADE_UP = 'made-up-'
const FIRST = 'Ada Bea Cal Dot Eli Fay Gus Hal Ivy Jem Kit Lou Mae Ned Ola Pip Quin Ray Sal Tess Uma Vic Wes Xan Yara Zeb Abe Bo Cleo Dex Edie Finn Gwen Hugo Iris Jude Kai Lena Milo Nia'.split(' ')
const digest = (id) => createHash('sha256').update(id).digest('hex')
const madeUpId = (id) => MADE_UP + digest(id).slice(0, 20)
/** The same one every time for a player, e.g. "Milo T.". */
function madeUpName(id) {
  const n = parseInt(digest(id).slice(20, 28), 16)
  return `${FIRST[n % FIRST.length]} ${String.fromCharCode(65 + (Math.floor(n / FIRST.length) % 26))}.`
}

/** A tree without the made-up players from an earlier run. */
function prune(tree) {
  if (!isTree(tree)) return tree
  const left = Object.entries(tree).filter(([key]) => !key.startsWith(MADE_UP)).map(([key, v]) => [key, prune(v)])
  return Object.fromEntries(left.filter(([, v]) => !isTree(v) || Object.keys(v).length))
}

/** The data with a made-up name for everyone but the `real` players, and without what they typed or their photos. */
function disguise(copy, real) {
  const named = (id, record) => {
    if (real.has(id) || !isTree(record)) return record
    const { photoURL, ...rest } = record
    return { ...rest, name: madeUpName(id) }
  }
  const byPlayer = (tree, fn) => Object.fromEntries(Object.entries(tree ?? {}).map(([id, v]) => [id, fn(id, v)]))
  return {
    ...copy,
    singlePlayer: byPlayer(copy.singlePlayer, (id, games) => each(games, (game) => named(id, game))),
    feedback: without(copy.feedback, (id) => !real.has(id)),
    challenges: byPlayer(copy.challenges, (code, { results, creatorName, name, ...challenge }) => {
      const own = real.has(challenge.createdBy)
      return {
        ...challenge,
        ...(name && { name: own || code[0] === '9' ? name : `Challenge ${code}` }),
        ...(creatorName && { creatorName: own ? creatorName : madeUpName(challenge.createdBy) }),
        ...(results && { results: byPlayer(results, named) }),
      }
    }),
  }
}

/** What stays of the test site's own data when the live copy replaces it: only what that copy never brings. */
function toKeep(own, today) {
  const n = dayOf(today)
  const old = (code) => dayNumber(code) < n
  const kept = { admins: own.admins, feedback: own.feedback, stats: { ...own.stats && { limit: own.stats.limit }, daily: without(own.stats?.daily, (day) => day < today) } }
  for (const list of ['challenges', 'soloDaily', 'dailyAhead', 'checks']) kept[list] = without(own[list], old)
  for (const list of ['soloResults', 'myChallenges']) kept[list] = each(own[list], (mine) => without(mine, old))
  return prune(kept)
}

/** Everyone in the data by their ID, including those whose account is gone. */
function everyone(live) {
  const ids = new Set(['admins', 'players', 'myChallenges', 'hiddenChallenges', 'singlePlayer', 'soloResults', 'feedback'].flatMap((list) => Object.keys(live[list] ?? {})))
  for (const list of ['checks', 'pageViews']) for (const v of Object.values(live[list] ?? {})) Object.keys(v).forEach((id) => ids.add(id))
  for (const list of ['challenges', 'soloDaily', 'dailyAhead']) for (const v of Object.values(live[list] ?? {})) {
    if (v.createdBy) ids.add(v.createdBy)
    Object.keys(v.results ?? {}).forEach((id) => ids.add(id))
  }
  return [...ids]
}

/**
 * The update to make to the test database: { "players/ID": value, … }, with null to delete. `ids` maps the live player
 * IDs of whoever has signed in there to their test ones, and `keep` are the live IDs of others whose name stays.
 * With `replace`, the live copy takes the place of what was played there.
 */
export function plan(live, test, ids, today, keep = [], { replace = false } = {}) {
  const real = new Set([...Object.keys(ids), ...keep])
  const newId = new Map(everyone(live).map((id) => [id, ids[id] ?? madeUpId(id)]))
  // An ID is always a whole key or value, wherever it's saved.
  const renamed = (tree) => {
    if (typeof tree === 'string') return newId.get(tree) ?? tree
    if (Array.isArray(tree)) return tree.map(renamed)
    return isTree(tree) ? Object.fromEntries(Object.entries(tree).map(([key, v]) => [newId.get(key) ?? key, renamed(v)])) : tree
  }
  const copy = renamed(disguise(toCopy(live, today), real))
  copy.admins = without(copy.admins, (id) => id.startsWith(MADE_UP))
  const own = replace ? toKeep(prune(test ?? {}), today) : prune(test ?? {})
  const update = {}
  for (const [list, depth] of Object.entries(LISTS)) {
    const made = merge(own[list], copy[list], depth) ?? {}
    for (const [key, value] of Object.entries(made)) {
      const [mine, theirs] = [own[list]?.[key], copy[list]?.[key]]
      if (!mine || !theirs) continue
      if (list === 'challenges' && (mine.results || theirs.results)) made[key] = { ...theirs, results: { ...theirs.results, ...mine.results } }
      else if (list === 'challenges') made[key] = theirs
      // One streak is one fact: its count, best and last day go together.
      if (list === 'players' && mine.streak && theirs.streak) value.streak = mine.streak.count > theirs.streak.count ? mine.streak : theirs.streak
    }
    for (const key of new Set([...Object.keys(made), ...Object.keys(test?.[list] ?? {})])) {
      if (!isDeepStrictEqual(made[key], test?.[list]?.[key])) update[`${list}/${key}`] = made[key] ?? null
    }
  }
  return update
}

function main() {
  const folder = mkdtempSync(join(tmpdir(), 'copy-live-')) // only this user can read it
  try {
    const cli = (...args) => execFileSync('npx', ['--yes', 'firebase-tools@15', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
    const read = (project) => {
      const file = join(folder, 'data.json')
      cli('database:get', '/', '--project', project, '--output', file)
      return JSON.parse(readFileSync(file, 'utf8')) ?? {}
    }
    const accounts = (project) => {
      const file = join(folder, 'accounts.json')
      cli('auth:export', file, '--format=json', '--project', project)
      return new Map(JSON.parse(readFileSync(file, 'utf8')).users.filter((u) => u.email).map((u) => [u.email.toLowerCase(), u.localId]))
    }
    const [liveAccounts, testAccounts] = [accounts(LIVE), accounts(TEST)]
    const ids = Object.fromEntries([...liveAccounts].filter(([email]) => testAccounts.has(email)).map(([email, id]) => [id, testAccounts.get(email)]))
    const keep = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((given) => {
      const found = [...liveAccounts].filter(([email]) => email === given.toLowerCase() || email.split('@')[0] === given.toLowerCase())
      if (found.length !== 1) throw new Error(`"${given}" fits ${found.length} live accounts, not one.`)
      return found[0][1]
    })
    const [live, test] = [read(LIVE), read(TEST)]
    const now = new Date()
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10)
    const update = plan(live, test, ids, today, keep, { replace: process.argv.includes('--replace') })
    const counts = {}
    for (const path of Object.keys(update)) counts[path.split('/')[0]] = (counts[path.split('/')[0]] ?? 0) + 1
    const other = Object.keys(live).filter((list) => !(list in LISTS))
    console.log(`${liveAccounts.size} live accounts, ${Object.keys(ids).length} of them signed in on the test site, ${keep.filter((id) => !ids[id]).length} more keeping their name. To change on ${TEST}:`, counts)
    if (other.length) console.log('Lists this script does not know, left out:', other)
    if (!process.argv.includes('--write')) return console.log('Nothing was changed. Add --write to copy.')
    const backup = join(homedir(), 'Documents/pinpoint-roam-extras/backups', `${now.toISOString().replace(/[:.]/g, '-')}-test-site-before-copy`)
    mkdirSync(backup, { recursive: true, mode: 0o700 })
    writeFileSync(join(backup, 'test-site.json'), JSON.stringify(test), { mode: 0o600 })
    const file = join(folder, 'update.json')
    writeFileSync(file, JSON.stringify(update))
    cli('database:update', '/', file, '--project', TEST, '--force')
    const after = read(TEST)
    const missing = Object.entries(update).filter(([path, value]) => {
      const [list, key] = path.split('/')
      return (after[list]?.[key] == null) !== (value == null)
    })
    console.log(missing.length ? `CHECK: ${missing.length} records aren't as planned.` : 'Copied, and every record is there.', `Backup: ${backup}`)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
