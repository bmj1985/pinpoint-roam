import { BORDER_ZONE_KM, contains, countryAt, loadFile, makePlace, PICK_AREAS } from './pickAreas'

/**
 * Works out whether a pin is in the right country (state, in the USA region)
 * and on the right continent, for No move scoring. Uses the same outlines
 * the game picks its spots from.
 */

const URALS = 60
/** A pin in the sea still counts for a continent this close to its coast. */
const SEA_REACH_KM = 200
/** The outlines are simplified, so a pin just off one can still be on land. */
const OUTLINE_SLACK_KM = 3

const CONTINENTS = {
  europe: [
    'United Kingdom', 'Ireland', 'Iceland', 'Norway', 'Sweden', 'Finland', 'Denmark', 'Estonia', 'Latvia',
    'Lithuania', 'Poland', 'Germany', 'Netherlands', 'Belgium', 'Luxembourg', 'France', 'Spain', 'Portugal', 'Italy',
    'Switzerland', 'Austria', 'Czechia', 'Slovakia', 'Hungary', 'Slovenia', 'Croatia', 'Bosnia and Herz.', 'Serbia',
    'Montenegro', 'Macedonia', 'Albania', 'Greece', 'Bulgaria', 'Romania', 'Ukraine', 'Kosovo', 'Belarus', 'Moldova',
    'Malta', 'Andorra', 'Monaco', 'San Marino', 'Liechtenstein', 'Faeroe Is.', 'Isle of Man', 'Jersey', 'Guernsey',
    'Åland',
    // On both continents, by one convention or another.
    'Turkey', 'Cyprus', 'N. Cyprus', 'Georgia', 'Armenia', 'Azerbaijan',
  ],
  asia: [
    'Turkey', 'Cyprus', 'N. Cyprus', 'Georgia', 'Armenia', 'Azerbaijan', 'Israel', 'Palestine', 'Jordan', 'Lebanon',
    'Syria', 'Iraq', 'Iran', 'Kuwait', 'Saudi Arabia', 'Bahrain', 'Qatar', 'United Arab Emirates', 'Oman', 'Yemen',
    'Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Turkmenistan', 'Uzbekistan', 'Afghanistan', 'Pakistan', 'India',
    'Siachen Glacier', 'Nepal', 'Bhutan', 'Bangladesh', 'Sri Lanka', 'Maldives', 'Br. Indian Ocean Ter.', 'China',
    'Mongolia', 'North Korea', 'South Korea', 'Japan', 'Taiwan', 'Hong Kong', 'Macao', 'Myanmar', 'Thailand', 'Laos',
    'Cambodia', 'Vietnam', 'Malaysia', 'Singapore', 'Brunei', 'Indonesia', 'Philippines', 'Timor-Leste',
    'Indian Ocean Ter.',
  ],
  africa: [
    'Morocco', 'W. Sahara', 'Algeria', 'Tunisia', 'Libya', 'Egypt', 'Sudan', 'S. Sudan', 'Ethiopia', 'Eritrea',
    'Djibouti', 'Somalia', 'Somaliland', 'Kenya', 'Uganda', 'Rwanda', 'Burundi', 'Tanzania', 'Malawi', 'Zambia',
    'Zimbabwe', 'Mozambique', 'Botswana', 'Namibia', 'South Africa', 'Lesotho', 'eSwatini', 'Angola', 'Congo',
    'Dem. Rep. Congo', 'Gabon', 'Eq. Guinea', 'Cameroon', 'Central African Rep.', 'Chad', 'Niger', 'Nigeria', 'Benin',
    'Togo', 'Ghana', "Côte d'Ivoire", 'Burkina Faso', 'Mali', 'Mauritania', 'Senegal', 'Gambia', 'Guinea',
    'Guinea-Bissau', 'Sierra Leone', 'Liberia', 'Cabo Verde', 'São Tomé and Principe', 'Madagascar', 'Mauritius',
    'Seychelles', 'Comoros', 'Saint Helena',
  ],
  // With Central America and the Caribbean.
  northAmerica: [
    'United States of America', 'Canada', 'Mexico', 'Greenland', 'St. Pierre and Miquelon', 'Bermuda', 'Guatemala',
    'Belize', 'El Salvador', 'Honduras', 'Nicaragua', 'Costa Rica', 'Panama', 'Cuba', 'Jamaica', 'Haiti',
    'Dominican Rep.', 'Puerto Rico', 'Bahamas', 'Turks and Caicos Is.', 'Cayman Is.', 'U.S. Virgin Is.',
    'British Virgin Is.', 'Anguilla', 'St-Martin', 'Sint Maarten', 'St-Barthélemy', 'St. Kitts and Nevis',
    'Antigua and Barb.', 'Montserrat', 'Dominica', 'Saint Lucia', 'St. Vin. and Gren.', 'Grenada', 'Barbados',
    'Trinidad and Tobago', 'Aruba', 'Curaçao',
  ],
  southAmerica: [
    'Colombia', 'Venezuela', 'Guyana', 'Suriname', 'Brazil', 'Ecuador', 'Peru', 'Bolivia', 'Paraguay', 'Uruguay',
    'Argentina', 'Chile', 'Falkland Is.', 'S. Geo. and the Is.',
  ],
  oceania: [
    'Australia', 'New Zealand', 'Papua New Guinea', 'Fiji', 'Solomon Is.', 'Vanuatu', 'New Caledonia', 'Samoa',
    'American Samoa', 'Tonga', 'Kiribati', 'Tuvalu', 'Nauru', 'Micronesia', 'Marshall Is.', 'Palau', 'Guam',
    'N. Mariana Is.', 'Cook Is.', 'Niue', 'Fr. Polynesia', 'Wallis and Futuna Is.', 'Pitcairn Is.', 'Norfolk Island',
    'Ashmore and Cartier Is.',
  ],
}

/**
 * Countries with parts on other continents: [continents, box] pairs, where
 * the first box a part's corner falls in decides. Anything else follows the
 * lists above.
 */
const FAR_PARTS = {
  France: [
    [['southAmerica'], [0, -56, 7, -50]], // French Guiana
    [['northAmerica'], [13, -63, 19, -60]], // Guadeloupe and Martinique
    [['africa'], [-30, 40, 0, 60]], // Réunion and Mayotte
  ],
  Netherlands: [[['northAmerica'], [11, -70, 19, -62]]], // Caribbean Netherlands
  Spain: [[['europe', 'africa'], [27, -19, 30, -13]]], // Canary Islands
  'United States of America': [[['northAmerica', 'oceania'], [18, -179, 29, -154]]], // Hawaii
}

const inBox = ([s, w, n, e], [x, y]) => y >= s && y <= n && x >= w && x <= e

function build(shapes) {
  /** Pieces of land with the continents they're on; a country can have several. */
  const pieces = []
  for (const { name, polygons } of shapes) {
    const add = (continents, polys, clip) => {
      const place = makePlace(name, polys, clip)
      if (place.area > 0) pieces.push({ ...place, continents })
    }
    if (name === 'Russia') {
      // The far east runs past 180°, or sits at the western edge of the map.
      add(['europe'], polygons, [-90, 0, 90, URALS])
      add(['asia'], polygons, [-90, URALS, 90, 540])
      add(['asia'], polygons, [-90, -180, 90, -0.01])
      continue
    }
    const usual = Object.keys(CONTINENTS).filter((c) => CONTINENTS[c].includes(name))
    const rest = []
    for (const rings of polygons) {
      const far = FAR_PARTS[name]?.find(([, box]) => inBox(box, rings[0][0]))
      if (far) add(far[0], [rings])
      else rest.push(rings)
    }
    if (rest.length) add(usual, rest)
  }
  return pieces
}

/** Distance in km from a point to the nearest edge of a place, if under `limit`. */
function withinKm(place, { lat, lng }, limit) {
  const kmLat = 111.2
  const kmLng = kmLat * Math.max(0.05, Math.cos((lat * Math.PI) / 180))
  const padLat = limit / kmLat
  const padLng = limit / kmLng
  for (const shift of [0, 360, -360]) {
    const x = lng + shift
    for (const { box, rings } of place.parts) {
      const [s, w, n, e] = box
      if (lat < s - padLat || lat > n + padLat || x < w - padLng || x > e + padLng) continue
      for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const ax = (ring[j][0] - x) * kmLng
          const ay = (ring[j][1] - lat) * kmLat
          const dx = (ring[i][0] - x) * kmLng - ax
          const dy = (ring[i][1] - lat) * kmLat - ay
          const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
          if (Math.hypot(ax + t * dx, ay + t * dy) <= limit) return true
        }
      }
    }
  }
  return false
}

/** The piece of land a point is on: inside an outline, or just off one. */
const landAt = (pieces, point) =>
  pieces.find((p) => contains(p, point)) ?? pieces.find((p) => withinKm(p, point, OUTLINE_SLACK_KM))

/**
 * The same for countries, but near a land border by the exact borders, as the
 * picking does: the rough outlines put a strip of Rwanda in Tanzania.
 */
async function countryPieceAt(pieces, point) {
  const rough = landAt(pieces, point)
  if (!rough) return undefined // at sea
  const name = await countryAt(point).catch(() => rough.name)
  return name === rough.name ? rough : pieces.find((p) => p.name === name && (contains(p, point) || withinKm(p, point, BORDER_ZONE_KM))) ?? rough
}

const share = (a, b) => a.some((c) => b.includes(c))

let countries
let states

async function loadCountryPieces() {
  countries ??= build(await loadFile('countries'))
  return countries
}

async function loadStates() {
  states ??= (await loadFile('us-states')).map((s) => makePlace(s.name, s.polygons))
  return states
}

/** Fetches what comparePlaces needs, so it answers at once when the guess is made. */
export const preparePlaces = (regionKey) =>
  Promise.all([loadCountryPieces(), regionKey === 'usa' && loadStates()]).catch(() => {})

/**
 * Compares a guess with the answer: { rightContinent, rightCountry }. The
 * continent only counts in World, where it isn't already given away; in the
 * USA region `rightCountry` means the right state. Empty if the answer itself
 * can't be placed, so nobody gains or loses points over it.
 */
export async function comparePlaces(regionKey, guess, answer) {
  const pieces = await loadCountryPieces()
  if (regionKey === 'usa') {
    const list = await loadStates()
    const answerState = landAt(list, answer)
    if (!answerState) return {}
    const inState = landAt(list, guess)
    // Pins over the border in Canada or Mexico, however close, are out.
    const abroad = pieces.some((p) => p.name !== PICK_AREAS.usa.parent && contains(p, guess))
    return { rightContinent: false, rightCountry: !abroad && inState === answerState }
  }
  const [here, there] = await Promise.all([answer, guess].map((point) => countryPieceAt(pieces, point)))
  if (!here) return {}
  const onContinent = there
    ? share(there.continents, here.continents)
    : pieces.some((p) => share(p.continents, here.continents) && withinKm(p, guess, SEA_REACH_KM))
  return {
    rightContinent: regionKey === 'world' && onContinent,
    // France and French Guiana are one country, but not the same place.
    rightCountry: !!there && there.name === here.name && (there === here || onContinent || here.name === 'Russia'),
  }
}

/**
 * The country a round counts for on the country badges, by its Natural Earth
 * name: the answer's, if the pin was in it too. Else null, also with no pin.
 */
export async function countryFound(guess, answer) {
  if (guess?.lat == null || !(await comparePlaces('world', guess, answer)).rightCountry) return null
  return (await countryPieceAt(await loadCountryPieces(), answer)).name
}

/** The outlines shorten some names. These are the ones players see in full. */
const FULL_NAMES = {
  'Antigua and Barb.': 'Antigua and Barbuda', 'Bosnia and Herz.': 'Bosnia and Herzegovina',
  'Br. Indian Ocean Ter.': 'British Indian Ocean Territory', 'British Virgin Is.': 'British Virgin Islands',
  'Cayman Is.': 'Cayman Islands', 'Central African Rep.': 'Central African Republic', Congo: 'Republic of the Congo',
  'Cook Is.': 'Cook Islands', 'Dem. Rep. Congo': 'Democratic Republic of the Congo', 'Dominican Rep.': 'Dominican Republic',
  'Eq. Guinea': 'Equatorial Guinea', eSwatini: 'Eswatini', 'Faeroe Is.': 'Faroe Islands', 'Falkland Is.': 'Falkland Islands',
  'Fr. Polynesia': 'French Polynesia', 'Fr. S. Antarctic Lands': 'French Southern and Antarctic Lands',
  'Heard I. and McDonald Is.': 'Heard Island and McDonald Islands', 'Indian Ocean Ter.': 'Australian Indian Ocean Territories',
  Macedonia: 'North Macedonia', 'Marshall Is.': 'Marshall Islands', 'N. Cyprus': 'Northern Cyprus',
  'N. Mariana Is.': 'Northern Mariana Islands', 'Pitcairn Is.': 'Pitcairn Islands', 'S. Geo. and the Is.': 'South Georgia',
  'S. Sudan': 'South Sudan', 'Solomon Is.': 'Solomon Islands', 'St-Barthélemy': 'Saint Barthélemy', 'St-Martin': 'Saint Martin',
  'St. Kitts and Nevis': 'Saint Kitts and Nevis', 'St. Pierre and Miquelon': 'Saint Pierre and Miquelon',
  'St. Vin. and Gren.': 'Saint Vincent and the Grenadines', 'São Tomé and Principe': 'São Tomé and Príncipe',
  'Turks and Caicos Is.': 'Turks and Caicos Islands', 'U.S. Virgin Is.': 'U.S. Virgin Islands', 'W. Sahara': 'Western Sahara',
  'Wallis and Futuna Is.': 'Wallis and Futuna',
}
/** Said after a country's name for its parts far from home, by continent (see FAR_PARTS). */
const FAR_NAMES = {
  France: { southAmerica: 'South America', northAmerica: 'Caribbean', africa: 'Indian Ocean' },
  Netherlands: { northAmerica: 'Caribbean' },
}
/** A country's full name, from its name in the outlines. */
export const fullCountryName = (name) => FULL_NAMES[name] ?? name
function fullName(piece) {
  if (!piece) return ''
  const far = FAR_NAMES[piece.name]?.[piece.continents?.[0]]
  return `${fullCountryName(piece.name)}${far ? ` (${far})` : ''}`
}

/**
 * The country a round was in and the one the pin was in, as { answer, guess,
 * right }, for the result screens; states in the USA region. `guess` is empty
 * at sea or with no pin. Null if the answer itself can't be placed.
 */
export async function namePlaces(regionKey, guess, answer) {
  const pieces = await loadCountryPieces()
  const states = regionKey === 'usa' ? await loadStates() : null
  const pieceAt = (point) => (states ? landAt(states, point) : countryPieceAt(pieces, point))
  const here = await pieceAt(answer)
  if (!here) return null
  if (guess?.lat == null) return { answer: fullName(here), guess: '', right: false }
  const right = Boolean((await comparePlaces(regionKey, guess, answer)).rightCountry)
  const abroad = states && pieces.find((p) => p.name !== PICK_AREAS.usa.parent && contains(p, guess))
  const there = right ? here : abroad || (await pieceAt(guess))
  return { answer: fullName(here), guess: fullName(there), right }
}
