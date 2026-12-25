import { topThree } from './topThree'

/**
 * The reigning champ of one of the day's games: whoever won it yesterday, and how many days in a row they've now
 * won it. `boards` are the game's boards from yesterday back, newest first, as far as they've been loaded (a missing
 * day is null); `rounds` is how many the game has. Returns the champs as [{ id, name, photoURL, total, titles }]:
 * usually one, more after a shared first place, and none if nobody finished yesterday. A day somebody else won, or
 * nobody finished, ends the run.
 */
export function reign(boards, rounds) {
  const winners = (board) => topThree(board, rounds).filter((p) => p.place === 1)
  return winners(boards[0]).map((champ) => {
    let titles = 1
    while (titles < boards.length && winners(boards[titles]).some((p) => p.id === champ.id)) titles++
    return { ...champ, titles }
  })
}

/** Whether a champ's run reaches as far back as the boards loaded, so an older one could add to it. */
export const reignGoesOn = (boards, rounds) => reign(boards, rounds).some((champ) => champ.titles === boards.length)

/** "3× title holder" for a run of wins, or '' for a first one. */
export const titleNote = (titles) => (titles >= 2 ? `${titles}× title holder` : '')
