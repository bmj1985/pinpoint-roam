import { countryAt, loadOutlines, loadPickArea } from './pickAreas'
import { MOVEMENTS } from './movement'
import { fullCountryName } from './places'
import { dayOf, pickKey } from './usage'
import { addDays } from './adminStats'

/**
 * The places games have been to, added up by country for the admin page. A
 * place counts once someone has played its round: once as a place, however
 * many people play it, and once per person as a round.
 *
 * Challenges and dailies save their places. Single player doesn't, so its
 * rounds are counted by country as they're played (countPick in usage.js).
 */

/**
 * When every country in World got the same odds. Before, bigger ones came up more, so older places can't be compared
 * with even odds. Since the end of December 2026 larger ones are more likely again (worldWeight in pickAreas.js) and
 * recent ones sit out. In a simulation of 100 to 300 Move around places, that came within 3 countries of even odds.
 */
export const EVEN_ODDS_SINCE = Date.parse('2026-12-20T01:23:00Z')
/** "Your daily" can be played until this long after it opens (see soloResults in database.rules.json). */
const SOLO_OPEN_MS = 48 * 3_600_000

const entries = (v) => Object.entries(v ?? {}).filter(([, x]) => x)

/** The places of one saved game that were played, from each player's rounds. */
function playedPlaces({ locations, results, ...game }) {
  return entries(locations).flatMap(([i, { lat, lng }]) => {
    const scores = results.map((r) => r.rounds?.[i]).filter(Boolean).map((r) => r.score ?? 0)
    return scores.length ? [{ ...game, lat, lng, places: 1, rounds: scores.length, scored: scores.length, points: scores.reduce((a, b) => a + b, 0) }] : []
  })
}

/**
 * Every place played, with its country. Games the owner (`me`) could still
 * play are left out, as their countries would be a hint. `soloPlaces` is each
 * played "Your daily" by code, with its places.
 */
export async function loadPicks({ challenges, solo, daily }, soloPlaces, me, now = Date.now()) {
  const saved = [
    ...entries(challenges)
      .filter(([, c]) => c.closesAt <= now || c.results?.[me]?.finishedAt)
      .flatMap(([, c]) => playedPlaces({
        at: c.createdAt ?? 0, day: dayOf(c.createdAt ?? now), region: c.settings.region, movement: c.settings.movement ?? 'move',
        locations: c.locations, results: Object.values(c.results ?? {}),
      })),
    ...entries(soloPlaces)
      .filter(([code, d]) => d.opensAt + SOLO_OPEN_MS <= now || solo?.[me]?.[code]?.finishedAt)
      .flatMap(([code, d]) => playedPlaces({
        at: d.opensAt, day: dayOf(d.opensAt), region: 'world', movement: 'move',
        locations: d.locations, results: Object.values(solo ?? {}).map((results) => results[code]).filter(Boolean),
      })),
  ]
  const placed = await Promise.all(saved.map(async (p) => ({ ...p, country: await countryAt(p) })))

  const names = new Map()
  for (const { name } of await loadOutlines('countries')) names.set(pickKey({}, name).split('-').at(-1), name)
  const single = entries(daily).flatMap(([day, counts]) =>
    entries(counts).filter(([key]) => key.startsWith('pick-')).map(([key, n]) => {
      const [, region, movement, country] = key.split('-')
      return { at: Infinity, day, region, movement, country: names.get(country), places: n, rounds: n, scored: 0, points: 0 }
    }),
  )
  return [...placed, ...single].filter((p) => p.country)
}

/** How many countries can come up in World, by movement. */
export async function worldSizes() {
  const sizes = await Promise.all(Object.keys(MOVEMENTS).map(async (m) => [m, (await loadPickArea('world', m)).places.length]))
  return Object.fromEntries(sizes)
}

/** How many different countries `n` places would be in, on average, with even odds among `size`. */
export const expectedCountries = (n, size) => size * (1 - (1 - 1 / size) ** n)

const sum = (items, key) => items.reduce((s, x) => s + x[key], 0)

/** Places by country, in the last `span` days (0 for all time), and World's compared with even odds. */
export function summarisePicks(picks, sizes, span, now = Date.now()) {
  const first = span ? addDays(dayOf(now), 1 - span) : ''
  const shown = picks.filter((p) => p.day >= first)
  const byCountry = new Map()
  for (const p of shown) byCountry.set(p.country, [...(byCountry.get(p.country) ?? []), p])
  const countries = [...byCountry]
    .map(([name, list]) => {
      const scored = sum(list, 'scored')
      return {
        name: fullCountryName(name), places: sum(list, 'places'), rounds: sum(list, 'rounds'),
        average: scored ? Math.round(sum(list, 'points') / scored) : null,
      }
    })
    .sort((a, b) => b.places - a.places || b.rounds - a.rounds || a.name.localeCompare(b.name))
  const world = Object.entries(MOVEMENTS).map(([movement, label]) => {
    const even = shown.filter((p) => p.region === 'world' && p.movement === movement && p.at >= EVEN_ODDS_SINCE)
    const places = sum(even, 'places')
    return {
      label, places, size: sizes[movement],
      different: new Set(even.map((p) => p.country)).size,
      expected: Math.round(expectedCountries(places, sizes[movement])),
    }
  })
  return { places: sum(shown, 'places'), rounds: sum(shown, 'rounds'), countries, world: world.filter((w) => w.places) }
}
