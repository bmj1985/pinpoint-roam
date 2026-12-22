import { readFileSync } from 'node:fs'

/**
 * Firebase's database emulator, over plain requests. It runs the real rules on
 * made-up data on this computer, and never reaches the live database.
 */
const HOST = `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000'}`
const SPACE = 'rules-test'

const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
/** A sign-in the emulator takes without checking its signature. The live database never would. */
const signIn = (uid, { provider = 'google.com', ...claims } = {}) =>
  [part({ alg: 'none' }), part({ sub: uid, user_id: uid, iat: 1, exp: 9_999_999_999, name: uid, firebase: { sign_in_provider: provider }, ...claims }), ''].join('.')

const ask = (path, { uid, claims, owner, ...options } = {}) =>
  fetch(`${HOST}/${path}.json?ns=${SPACE}${uid ? `&auth=${signIn(uid, claims)}` : ''}`, {
    ...options, headers: owner ? { Authorization: 'Bearer owner' } : {},
  })

export async function loadRules() {
  const body = readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8')
  const answer = await ask('.settings/rules', { owner: true, method: 'PUT', body })
  if (!answer.ok) throw new Error(await answer.text())
}

/** Replaces everything in the emulator's database, past the rules. */
export const seed = (value) => ask('', { owner: true, method: 'PUT', body: JSON.stringify(value) })

async function allowed(answer) {
  if (answer.ok) return true
  const text = await answer.text()
  if (!/permission denied/i.test(text)) throw new Error(`${answer.status} ${text}`)
  return false
}
/** Whether the rules take a write from a player, as the game's set() and update() send them. */
export const set = async (path, value, who = { uid: 'me' }) => allowed(await ask(path, { ...who, method: 'PUT', body: JSON.stringify(value) }))
export const update = async (path, values, who = { uid: 'me' }) => allowed(await ask(path, { ...who, method: 'PATCH', body: JSON.stringify(values) }))
export const reads = async (path, who = { uid: 'me' }) => allowed(await ask(path, who))
export const NOW = { '.sv': 'timestamp' }
