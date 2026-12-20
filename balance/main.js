import { loadGoogleMaps } from '../src/lib/googleMaps'
import { createSearch } from '../src/lib/randomPanorama'
import { loadPickArea, pickPlace } from '../src/lib/pickAreas'

// Same constants as findRandomPanorama.
const MAX_ATTEMPTS = 48
const TRIES_PER_PLACE = 16

window.calls = 0
window.ready = (async () => {
  const maps = await loadGoogleMaps()
  const { StreetViewService } = await maps.importLibrary('streetView')
  const orig = StreetViewService.prototype.getPanorama
  StreetViewService.prototype.getPanorama = function (...a) { window.calls++; return orig.apply(this, a) }
  return true
})()

const searches = {}
/** One round, exactly as findRandomPanorama, but logging which countries were picked. */
window.round = async (movement) => {
  searches[movement] ??= createSearch('world', movement)
  const { area, tryIn } = await searches[movement]
  const picked = []
  let place = null
  const before = window.calls
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (area && attempt % TRIES_PER_PLACE === 0) { place = pickPlace(area); picked.push(place.name) }
    const pano = await tryIn(place)
    if (pano) return { picked, final: place.name, attempt: attempt + 1, lat: pano.lat, lng: pano.lng, panoId: pano.panoId, desc: pano.description }
  }
  return { picked, final: null, attempt: MAX_ATTEMPTS }
}
window.places = async (movement) => (await loadPickArea('world', movement)).places.map((p) => p.name)

/** One pick of a named place, like a round would try it: up to 16 lookups. */
window.tryPlace = async (name, movement, tries = 16) => {
  searches[movement] ??= createSearch('world', movement)
  const { area, tryIn } = await searches[movement]
  const place = area.places.find((p) => p.name === name)
  if (!place) return { missing: true }
  for (let i = 0; i < tries; i++) { const pano = await tryIn(place); if (pano) return { attempt: i + 1, ...pano } }
  return { found: null }
}

/** Raw answer for a point, for debugging. */
window.raw = async (lat, lng, radius, google = true) => {
  const maps = await loadGoogleMaps()
  const { StreetViewService, StreetViewSource, StreetViewPreference } = await maps.importLibrary('streetView')
  try {
    const { data } = await new StreetViewService().getPanorama({ location: { lat, lng }, radius, sources: [google ? StreetViewSource.GOOGLE : StreetViewSource.DEFAULT], preference: StreetViewPreference.NEAREST })
    return { pano: data.location.pano, lat: data.location.latLng.lat(), lng: data.location.latLng.lng(), desc: data.location.description, copyright: data.copyright, links: data.links?.length }
  } catch (e) { return { error: String(e).slice(0, 80) } }
}
