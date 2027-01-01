import { LONG_GAME } from './rounds'
import { finalRanking, ordinal, roundRanking } from './roundRankings'

/** A square for how a round went, like a word game's: green 4,000 or more, yellow 2,000, orange any points. */
export function roundMark(round) {
  const score = round?.score ?? 0
  return score >= 4000 ? '🟩' : score >= 2000 ? '🟨' : score > 0 ? '🟧' : '⬛'
}

/**
 * What "Share my result" sends to a group chat: your place, your total and a
 * line a round (in a long game just its square, ten to a line), with the link. Nothing that gives away where the places are.
 * Empty until you're in the standings.
 */
export function resultText({ standings, uid, name, closed, link }) {
  const ranking = finalRanking(standings)
  const me = ranking.find((p) => p.id === uid)
  if (!me) return ''
  const tied = ranking.filter((p) => p.place === me.place).length > 1
  const place = `${tied ? 'Tied ' : ''}${ordinal(me.place)} of ${ranking.length}${closed ? '' : ' so far'}`
  const lines = [
    name ? `luke is n00b: ${name}` : 'luke is n00b challenge',
    `${place}, ${me.total.toLocaleString('en-US')} points${me.place === 1 ? ' 🏆' : ''}`,
  ]
  const long = me.rounds.length > LONG_GAME
  for (let i = 0; long && i < me.rounds.length; i += 10) lines.push(me.rounds.slice(i, i + 10).map(roundMark).join(''))
  if (!long) me.rounds.forEach((round, i) => {
    const won = roundRanking(standings, i).find((p) => p.id === uid)?.winner
    const score = round?.timedOut ? 'timed out' : (round?.score ?? 0).toLocaleString('en-US')
    lines.push(`R${i + 1} ${roundMark(round)} ${score}${won ? ' 🏆' : ''}`)
  })
  lines.push(closed ? `See the leaderboard: ${link}` : `Can you beat it? ${link}`)
  return lines.join('\n')
}
