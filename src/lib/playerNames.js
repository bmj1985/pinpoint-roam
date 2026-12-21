/** A last word that is already just an initial, as in a name chosen in Settings ("Mary Ann J."). */
const INITIAL = /^\p{L}\.$/u
const wordsOf = (name) => (name || '').trim().split(/\s+/).filter(Boolean)

/**
 * How a player's name shows in lists: the first name and the last name's
 * initial ("Brandon J."), so two players called Brandon differ. A one-word
 * name shows as it is, and so does one chosen in Settings.
 */
export function shortName(name, { lastInitial = true } = {}) {
  const words = wordsOf(name)
  if (!words.length) return 'Player'
  const last = words.at(-1)
  if (words.length > 1 && INITIAL.test(last)) return (lastInitial ? words : words.slice(0, -1)).join(' ')
  const first = words[0]
  if (!lastInitial || words.length === 1) return first
  // "Player 2" stays as it is: a number has no initial.
  if (!/^\p{L}/u.test(last)) return `${first} ${last}`
  return `${first} ${last[0].toUpperCase()}.`
}

export const FIRST_NAME_LENGTH = 20

/** A name as Settings edits it: { first, initial }. */
export function splitName(name) {
  const words = shortName(name).split(' ')
  if (words.length < 2 || !INITIAL.test(words.at(-1))) return { first: words.join(' '), initial: '' }
  return { first: words.slice(0, -1).join(' '), initial: words.at(-1)[0] }
}

/** The name to save for what was typed in Settings, as { name, error }. */
export function chosenName({ first, initial }) {
  const start = wordsOf(first).join(' ')
  const letter = (initial || '').trim()
  const fail = (error) => ({ name: '', error })
  if (!/[\p{L}\p{N}]/u.test(start)) return fail('Enter a first name.')
  if ([...start].length > FIRST_NAME_LENGTH) return fail(`Keep the first name to ${FIRST_NAME_LENGTH} characters.`)
  if (letter && !/^\p{L}$/u.test(letter)) return fail('The last initial must be a letter.')
  return { name: letter ? `${start} ${letter.toUpperCase()}.` : start, error: '' }
}
