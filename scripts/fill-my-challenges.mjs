/**
 * One-time: puts challenges made before players had lists of their own
 * (myChallenges/UID) on the lists of whoever created or started them. Only
 * adds; running it twice does no harm.
 *
 *   npx firebase-tools database:get /challenges > challenges.json
 *   node scripts/fill-my-challenges.mjs challenges.json > lists.json
 *   npx firebase-tools database:update / lists.json
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The update to make: { "myChallenges/UID/CODE": closesAt }. Dailies (codes starting with 9) are left out. */
export function listsFrom(challenges) {
  const lists = {}
  for (const [code, c] of Object.entries(challenges ?? {})) {
    if (code.startsWith('9') || typeof c.closesAt !== 'number') continue
    for (const uid of new Set([c.createdBy, ...Object.keys(c.results ?? {})])) if (uid) lists[`myChallenges/${uid}/${code}`] = c.closesAt
  }
  return lists
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lists = listsFrom(JSON.parse(readFileSync(process.argv[2], 'utf8')))
  console.log(JSON.stringify(lists))
  console.error(`${Object.keys(lists).length} entries for ${new Set(Object.keys(lists).map((path) => path.split('/')[1])).size} players`)
}
