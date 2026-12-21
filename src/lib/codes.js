// No 0/O, 1/I/L, so codes read cleanly out loud and in a text message.
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 5

const pick = (chars) => chars[Math.floor(Math.random() * chars.length)]

/** A new code for a challenge or a game. Never one starting with 9, which daily challenges have (see daily.js). */
export function randomCode() {
  return pick(CODE_CHARS.replace('9', '')) + Array.from({ length: CODE_LENGTH - 1 }, () => pick(CODE_CHARS)).join('')
}
