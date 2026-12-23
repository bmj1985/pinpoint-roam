/**
 * Copies a few players' own data from the live game's database to the test site's, so there is something to try features on.
 * It only ever READS the live project, and only ever WRITES to the test one.
 *
 *   node scripts/copy-players-to-test.mjs EMAIL [EMAIL …]           says what it would copy
 *   node scripts/copy-players-to-test.mjs EMAIL [EMAIL …] --write   copies it, after backing up what the test site has for them
 *
 * Players are matched by email (the whole address, or the part before the @), as a player's ID differs between the two projects: each must have signed in to the
 * test site once. Someone who hasn't is reported and left out. Other players' names, results and IDs are never copied.
 * What the test site already has wins, except the streak, so running it again does no harm.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIVE = 'pinpoint-roam-8c75f'
const TEST = 'pinpoint-roam-test'
const OWN = ['players', 'myChallenges', 'hiddenChallenges', 'singlePlayer', 'soloResults']

/** Every value in a tree by its path, down to `depth` levels. */
function leaves(value, path, depth) {
  if (value == null) return []
  if (typeof value !== 'object' || !depth) return [[path, value]]
  return Object.entries(value).flatMap(([key, v]) => leaves(v, `${path}/${key}`, depth - 1))
}
const at = (tree, path) => path.split('/').reduce((o, key) => o?.[key], tree)

/**
 * The update to make to the test database. `ids` maps live player IDs to test ones; `skip` are codes left out, so
 * today's dailies can still be played there.
 */
export function plan(live, test, ids, skip = []) {
  const left = new Set(skip)
  const update = {}
  const add = (path, value) => value != null && at(test, path) == null && (update[path] = value)
  for (const [from, to] of Object.entries(ids)) {
    for (const [path, value] of leaves(live.players?.[from], `players/${to}`, 3)) add(path, value)
    // One streak is one fact: its count, best and last day go together.
    const streak = live.players?.[from]?.streak
    if (streak) for (const [key, value] of Object.entries(streak)) update[`players/${to}/streak/${key}`] = value
    for (const list of OWN.slice(1)) {
      for (const [code, value] of Object.entries(live[list]?.[from] ?? {})) if (!left.has(code)) add(`${list}/${to}/${code}`, value)
    }
    for (const code of Object.keys(live.soloResults?.[from] ?? {})) if (!left.has(code)) add(`soloDaily/${code}`, withoutOthers(live.soloDaily?.[code], ids))
  }
  for (const [code, challenge] of Object.entries(live.challenges ?? {})) {
    if (left.has(code)) continue
    const results = Object.fromEntries(Object.entries(challenge.results ?? {}).filter(([id]) => ids[id]).map(([id, r]) => [ids[id], r]))
    if (!Object.keys(results).length && !ids[challenge.createdBy]) continue
    if (test.challenges?.[code]) {
      for (const [id, r] of Object.entries(results)) add(`challenges/${code}/results/${id}`, r)
    } else {
      const { results: _, ...rest } = withoutOthers(challenge, ids)
      update[`challenges/${code}`] = Object.keys(results).length ? { ...rest, results } : rest
    }
  }
  return update
}

/** With its creator's test ID, or nobody's if it was made by someone who isn't being copied. */
function withoutOthers(saved, ids) {
  if (!saved) return null
  const { createdBy, creatorName, listed, ...rest } = saved
  return ids[createdBy] ? { ...rest, createdBy: ids[createdBy], ...(creatorName && { creatorName }) } : { ...rest, createdBy: 'someone-else' }
}

function main() {
  const write = process.argv.includes('--write')
  const emails = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((e) => e.toLowerCase())
  if (!emails.length) throw new Error('Give at least one email, or the part before its @.')
  const folder = mkdtempSync(join(tmpdir(), 'copy-players-')) // only this user can read it
  try {
    const cli = (...args) => execFileSync('npx', ['--yes', 'firebase-tools@15', ...args], { encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'inherit'] })
    const get = (project, path) => {
      const file = join(folder, 'get.json')
      cli('database:get', path, '--project', project, '--output', file)
      return JSON.parse(readFileSync(file, 'utf8') || 'null')
    }
    const users = (project) => {
      const file = join(folder, 'users.json')
      cli('auth:export', file, '--format=json', '--project', project)
      return new Map(JSON.parse(readFileSync(file, 'utf8')).users.filter((u) => u.email).map((u) => [u.email.toLowerCase(), u.localId]))
    }
    const [liveUsers, testUsers] = [users(LIVE), users(TEST)]
    const ids = {}
    for (const email of emails) {
      const full = [...liveUsers.keys()].filter((e) => e === email || e.split('@')[0] === email)
      if (full.length > 1) throw new Error(`${email} fits more than one live account. Give the whole address.`)
      const [from, to] = [liveUsers.get(full[0]), testUsers.get(full[0])]
      if (!from) console.log(`LEFT OUT ${email}: no account with that email in the live game.`)
      else if (!to) console.log(`LEFT OUT ${email}: hasn't signed in to the test site yet.`)
      else ids[from] = to
    }
    if (!Object.keys(ids).length) return console.log('Nobody to copy. Nothing was changed.')
    const read = (project, uids) => {
      const tree = { challenges: get(project, '/challenges') ?? {}, soloDaily: get(project, '/soloDaily') ?? {} }
      for (const list of OWN) tree[list] = Object.fromEntries(uids.map((uid) => [uid, get(project, `/${list}/${uid}`)]))
      return tree
    }
    const live = read(LIVE, Object.keys(ids))
    const test = read(TEST, Object.values(ids))
    // Today's dailies stay unplayed on the test site.
    const day = new Date()
    const today = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())).toISOString().slice(0, 10)
    const skip = new Set(Object.entries(live.challenges).filter(([, c]) => c.daily === today).map(([code]) => code))
    for (const uid of Object.keys(ids)) for (const [code, r] of Object.entries(live.soloResults[uid] ?? {})) if (r.day === today) skip.add(code)
    const update = plan(live, test, ids, [...skip])
    const counts = {}
    for (const path of Object.keys(update)) counts[path.split('/')[0]] = (counts[path.split('/')[0]] ?? 0) + 1
    console.log(`${Object.keys(ids).length} player(s) matched. To add on ${TEST}:`, counts)
    if (!write) return console.log('Nothing was changed. Add --write to copy.')
    const backups = join(homedir(), 'Documents/pinpoint-roam-extras/backups', `${new Date().toISOString().replace(/[:.]/g, '-')}-test-site-before-copy`)
    mkdirSync(backups, { recursive: true, mode: 0o700 })
    writeFileSync(join(backups, 'test-site.json'), JSON.stringify(test), { mode: 0o600 })
    const file = join(folder, 'update.json')
    writeFileSync(file, JSON.stringify(update))
    cli('database:update', '/', file, '--project', TEST, '--force')
    const now = read(TEST, Object.values(ids))
    const missing = Object.keys(update).filter((path) => at(now, path) == null)
    console.log(missing.length ? `CHECK: ${missing.length} paths are missing after the copy.` : 'Copied, and every path is there.', `Backup: ${backups}`)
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
