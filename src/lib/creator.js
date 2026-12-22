import { isDailyCode } from './daily'
import { shortName } from './playerNames'

/**
 * Who made a challenge, as shown beside its title: "Created by Luke B.".
 * Challenges made before the name was saved with them take it from the
 * creator's own result. '' if they never played it, if they deleted their
 * data, or for a daily, which nobody made.
 */
export function creatorLine(code, c, uid) {
  if (!c || isDailyCode(code)) return ''
  if (uid && c.createdBy === uid) return 'Created by you'
  const name = c.creatorName ?? c.results?.[c.createdBy]?.name
  return name ? `Created by ${shortName(name)}` : ''
}
