/**
 * Single player games in progress, kept in this browser so a reload carries
 * on where it was, and one that was exited waits, paused, with its clock
 * stopped. A game is deleted when it's finished, or a week after it was last
 * played. If the browser won't store it, the game still
 * works, but a reload loses it.
 */
const PREFIX = 'pinpoint-roam:game:'
const KEEP_MS = 7 * 86_400_000

function quietly(fn) {
  try {
    return fn()
  } catch {
    return null
  }
}

export const saveGame = (code, state) =>
  quietly(() => localStorage.setItem(PREFIX + code, JSON.stringify({ ...state, savedAt: Date.now() })))

export const deleteGame = (code) => quietly(() => localStorage.removeItem(PREFIX + code))

/** A saved game, or null if there isn't one (or it's too old or damaged). */
export function loadGame(code) {
  const game = quietly(() => JSON.parse(localStorage.getItem(PREFIX + code)))
  const ok = game?.settings && game.rounds?.length && ['playing', 'result'].includes(game.phase)
  return ok && Date.now() - game.savedAt < KEEP_MS ? game : null
}

/** Every saved game's place in the browser's storage. */
const keys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((key) => key.startsWith(PREFIX))

/** The games that were exited, latest first. `pausedAfter` is how long their round had been going, in milliseconds. */
export const pausedGames = () =>
  (quietly(keys) ?? [])
    .map((key) => ({ code: key.slice(PREFIX.length), ...loadGame(key.slice(PREFIX.length)) }))
    .filter((game) => game.pausedAfter != null)
    .sort((a, b) => b.savedAt - a.savedAt)

export function deleteOldGames() {
  quietly(() => {
    for (const key of keys()) {
      if (!loadGame(key.slice(PREFIX.length))) localStorage.removeItem(key)
    }
  })
}
