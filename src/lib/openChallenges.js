import { MOVE, MOVEMENTS, shortLimit, speedCounts } from './movement'
import { REGIONS } from './regions'
import { creatorLine } from './creator'
import { hasFinished } from './roundRankings'
import { isDailyCode } from './daily'
import { removalFor } from './removeChallenge'

/** The longest name a challenge can have (also in database.rules.json). */
export const NAME_LENGTH = 40

/** A typed challenge name, tidied up to save: one line, single spaces. Empty if there's nothing to show. */
export function cleanName(raw) {
  return (raw ?? '')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .trim()
    .slice(0, NAME_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, '') // half an emoji, if the cut went through one
    .trim()
}

/** "5 rounds × 3 min", for the dailies. */
export const roundsAndTime = ({ rounds, timeLimit }) => (timeLimit ? `${rounds} rounds × ${timeLimit / 60} min` : `${rounds} rounds, no time limit`)

/** A challenge's settings in one line, e.g. "World · No move · 5 rounds · 2 min per round". */
export function describeSettings(saved) {
  const settings = { movement: MOVE, ...saved } // the first challenges had no Movement setting
  return [
    REGIONS[settings.region]?.label ?? settings.region,
    MOVEMENTS[settings.movement],
    `${settings.rounds} ${settings.rounds === 1 ? 'round' : 'rounds'}`,
    settings.timeLimit ? `${shortLimit(settings.timeLimit)} per round` : 'no time limit',
    speedCounts(settings) && 'speed counts',
  ].filter(Boolean).join(' · ')
}

/**
 * Which of a player's challenges are still open, soonest to close first, apart
 * from the daily, which has its own card. Leaves out
 * players and scores, which stay hidden until you've played, but says who created it. `mine` is how far
 * this player has got: 'new', 'started' or 'finished'. `removal` is whether
 * they can delete or hide it.
 */
export function openChallenges(data, uid, now) {
  return Object.entries(data ?? {})
    .filter(([code, c]) => c.closesAt > now && !isDailyCode(code))
    .sort(([, a], [, b]) => a.closesAt - b.closesAt)
    .map(([code, c]) => {
      const me = c.results?.[uid]
      return {
        code,
        name: c.name ?? '',
        creator: creatorLine(code, c, uid),
        closesAt: c.closesAt,
        about: describeSettings(c.settings),
        finished: Object.values(c.results ?? {}).filter((r) => hasFinished(r, c.settings?.rounds)).length,
        removal: removalFor(code, c, uid),
        listed: Boolean(c.listed),
        mine: me?.finishedAt ? 'finished' : me ? 'started' : 'new',
      }
    })
}

/**
 * The open challenges listed for everyone that this player isn't in yet, as
 * the rest are on their own list. A code left on the list by a deleted
 * challenge could later belong to a link-only one, so each must say it's listed.
 */
export const joinableChallenges = (data, uid, now) =>
  openChallenges(Object.fromEntries(
    Object.entries(data ?? {}).filter(([, c]) => c?.listed && c.createdBy !== uid && !c.results?.[uid]),
  ), uid, now)
