import { MOVE, MOVEMENTS, speedCounts } from './movement'
import { REGIONS } from './regions'

/** A challenge's settings in one line, e.g. "World · No move · 5 rounds · 2 min per round". */
export function describeSettings(saved) {
  const settings = { movement: MOVE, ...saved } // the first challenges had no Movement setting
  return [
    REGIONS[settings.region]?.label ?? settings.region,
    MOVEMENTS[settings.movement],
    `${settings.rounds} rounds`,
    settings.timeLimit ? `${settings.timeLimit / 60} min per round` : 'no time limit',
    speedCounts(settings) && 'speed counts',
  ].filter(Boolean).join(' · ')
}

/**
 * The challenges anyone can join right now, soonest to close first. Leaves out
 * names and scores, which stay hidden until you've played. `mine` is how far
 * this player has got: 'new', 'started' or 'finished'.
 */
export function openChallenges(data, uid, now) {
  return Object.entries(data ?? {})
    .filter(([, c]) => c.closesAt > now)
    .sort(([, a], [, b]) => a.closesAt - b.closesAt)
    .map(([code, c]) => {
      const me = c.results?.[uid]
      return {
        code,
        closesAt: c.closesAt,
        about: describeSettings(c.settings),
        finished: Object.values(c.results ?? {}).filter((r) => r.finishedAt).length,
        mine: me?.finishedAt ? 'finished' : me ? 'started' : 'new',
      }
    })
}
