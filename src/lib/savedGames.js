/**
 * Single player games in progress, kept in this browser so a reload carries
 * on where it was. A game is deleted when it's finished or left, or a week
 * after it was last played. If the browser won't store it, the game still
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

export function deleteOldGames() {
  quietly(() => {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    for (const key of keys) {
      if (key.startsWith(PREFIX) && !loadGame(key.slice(PREFIX.length))) localStorage.removeItem(key)
    }
  })
}
