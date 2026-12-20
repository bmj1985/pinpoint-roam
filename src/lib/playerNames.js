/**
 * How a player's Google name shows in lists: the first name and the last
 * name's initial ("Brandon J."), so two players called Brandon differ.
 * A one-word name shows as it is.
 */
export function shortName(name, { lastInitial = true } = {}) {
  const words = (name || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'Player'
  const first = words[0]
  if (!lastInitial || words.length === 1) return first
  const last = words.at(-1)
  // "Player 2" stays as it is: a number has no initial.
  if (!/^\p{L}/u.test(last)) return `${first} ${last}`
  return `${first} ${last[0].toUpperCase()}.`
}
