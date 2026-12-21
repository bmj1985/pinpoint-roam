/**
 * Stands in for src/lib/googleMaps.js, so the tests never load Google Maps
 * (its free daily allowance is shared with the live site). Street View has a
 * photo at every point asked for, and clicking the map gives the latitude and
 * longitude under the pointer. `window.testMaps` counts what Google would bill.
 * A test can set its `pin` (where the next click on the map lands) and
 * `noPhotos` (Street View finds nothing). `lookups` counts what Street View
 * was asked. `flashed` lists the countries the map has highlighted.
 */
// A test can set testMaps before the page loads (with addInitScript), e.g. { noPhotos: true }.
const loads = (window.testMaps = { maps: 0, viewers: 0, lookups: 0, ...window.testMaps })
const latLng = ({ lat, lng }) => ({ lat: () => lat, lng: () => lng })
const nothing = () => {}

class Listens {
  handlers = {}
  addListener(event, fn) {
    const list = (this.handlers[event] ??= new Set())
    list.add(fn)
    return { remove: () => list.delete(fn) }
  }
  fire(event, detail) {
    this.handlers[event]?.forEach((fn) => fn(detail))
  }
}

/** Google can animate these; the game should jump with moveCamera instead. `testMaps.animated` lists the ones it used. */
const animated = (name) => (loads.animated ??= []).push(name)
const mercatorY = (lat) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)

class Map extends Listens {
  data = {
    forEach: nothing, remove: nothing, setStyle: nothing, revertStyle: nothing,
    addGeoJson: ({ features }) => features.map(({ properties }) => ({ getProperty: (key) => properties[key] })),
    overrideStyle: (feature) => (loads.flashed ??= []).push(feature.getProperty('name')),
  }
  setOptions(options) {
    if ('zoom' in options || 'center' in options) animated('setOptions')
    if (options.mapTypeId) this.mapTypeId = options.mapTypeId
    if ('streetViewControl' in options) this.streetViewControl = options.streetViewControl
    if ('minZoom' in options) this.minZoom = options.minZoom
    if ('streetViewControlOptions' in options) this.streetViewCorner = options.streetViewControlOptions?.position
  }
  /** The map's own Street View, opened by dropping the figure on the map. Tests open it with setVisible(true). */
  streetView = Object.assign(new Listens(), {
    visible: false,
    getVisible() { return this.visible },
    setVisible(visible) {
      this.visible = visible
      this.fire('visible_changed')
    },
  })
  getStreetView() { return this.streetView }
  /** Map, satellite and so on: 'roadmap' until the game picks another. */
  mapTypeId = 'roadmap'
  getMapTypeId() { return this.mapTypeId }
  setMapTypeId(id) { this.mapTypeId = id }
  center = { lat: 20, lng: 0 }
  /** Jumps without animation: the game should use this, not setZoom or setCenter. */
  moveCamera({ zoom, center }) {
    this.jumping = true
    if (zoom != null) this.setZoom(zoom)
    if (center) this.setCenter(center)
    this.jumping = false
  }
  getCenter() { return latLng(this.center) }
  setCenter({ lat, lng }) {
    if (!this.jumping) animated('setCenter')
    // Google takes a LatLng (with lat() and lng()) or a plain { lat, lng }.
    this.center = typeof lat === 'function' ? { lat: lat(), lng: lng() } : { lat, lng }
  }
  zoom = 1
  getZoom() { return this.zoom }
  setZoom(zoom) {
    this.zoom = loads.zoom = zoom
    loads.zooms = (loads.zooms ?? 0) + 1
    // setZoom on a real map animates; counted so tests can tell the game never uses it.
    if (!this.jumping) {
      loads.animatedZooms = (loads.animatedZooms ?? 0) + 1
      animated('setZoom')
    }
  }
  panBy() { animated('panBy') }
  panTo() { animated('panTo') }
  fitBounds() { animated('fitBounds') }
  getDiv() { return this.element }
  /** Where a point is on the map, in pixels from its top left corner, so tests can check it's in view. */
  screen({ lat, lng }) {
    const world = 256 * 2 ** this.zoom
    let dx = (lng - this.center.lng) / 360
    dx -= Math.round(dx)
    return {
      x: this.element.clientWidth / 2 + dx * world,
      y: this.element.clientHeight / 2 + (mercatorY(lat) - mercatorY(this.center.lat)) * world,
    }
  }
  constructor(element) {
    super()
    this.element = element
    loads.maps++
    // For tests that act as the player panning and zooming.
    window.testMap = this
    element.dataset.testid = 'map'
    element.addEventListener('click', ({ offsetX: x, offsetY: y }) => {
      const { clientWidth: w, clientHeight: h } = element
      this.fire('click', { latLng: latLng(loads.pin ?? { lat: 90 - (180 * y) / h, lng: (360 * x) / w - 180 }) })
    })
  }
}

/** What's next door to a photo: a road running north to south. A test can set testMaps.links to a function from [lat, lng] to other links. */
function neighbours(pano) {
  const [lat, lng] = pano.split(',').map(Number)
  if (loads.links) return loads.links([lat, lng])
  return [{ heading: 0, pano: `${lat + 1},${lng}` }, { heading: 180, pano: `${lat - 1},${lng}` }]
}

class StreetViewPanorama extends Listens {
  pov = { heading: 0, pitch: 0 }
  zoom = 0
  constructor(element, options) {
    super()
    loads.viewers++
    this.element = element
    element.dataset.testid = 'street-view'
    this.setOptions(options)
  }
  setOptions({ pano, pov }) {
    if (pov) this.setPov(pov)
    if (pano) this.setPano(pano)
  }
  setPano(pano) {
    this.arrive(pano)
    // Google glides there, and says it's there again at the end, even if it has been sent on since.
    // A test can turn that on with testMaps.glide (ms).
    if (loads.glide) setTimeout(() => this.getPano() !== pano && this.arrive(pano), loads.glide)
  }
  arrive(pano) {
    this.element.dataset.pano = pano
    this.fire('pano_changed')
    this.fire('position_changed')
    // The viewer's own links follow a moment later. Mid-glide they can be another spot's: testMaps.staleLinks.
    setTimeout(() => {
      this.links = loads.staleLinks ?? neighbours(this.getPano())
      this.fire('links_changed')
    }, loads.linksTake ?? 0)
  }
  links = []
  getLinks() { return this.links }
  getPano() { return this.element.dataset.pano }
  // Test places are named by where they are, "40,-83"; real ids (famous places) put it nowhere in particular.
  getPosition() {
    const [lat, lng] = this.getPano().split(',').map(Number)
    return latLng(Number.isFinite(lat + lng) ? { lat, lng } : { lat: 0, lng: 0 })
  }
  getPov() { return this.pov }
  /** The view's direction shows on the viewer, for tests to read. */
  setPov(pov) {
    this.pov = pov
    Object.assign(this.element.dataset, { heading: pov.heading, pitch: pov.pitch })
  }
  getZoom() { return this.zoom }
  setZoom(zoom) { this.zoom = zoom }
}

class StreetViewService {
  // Every photo is named after where it is, and links to its neighbours, far enough off
  // so a round always has somewhere to walk to.
  async getPanorama({ location, pano }) {
    loads.lookups++
    if (loads.linksTake) await new Promise((done) => setTimeout(done, loads.linksTake))
    if (loads.noPhotos) throw new Error('ZERO_RESULTS')
    const { lat, lng } = location ?? (([lat, lng]) => ({ lat, lng }))(pano.split(',').map(Number))
    return { data: {
      location: { pano: `${lat},${lng}`, latLng: latLng({ lat, lng }), description: '' },
      links: neighbours(`${lat},${lng}`), copyright: '© Google', tiles: { worldSize: { width: 8192, height: 4096 } },
    } }
  }
}

/** Markers and lines; the titles of the markers on a map are in testMaps.pins. */
class Drawn {
  constructor(options) {
    Object.assign(this, options)
    if (this.title) (loads.pins ??= new Set()).add(this)
  }
  setMap(map) { this.map = map }
}
window.testPins = () => [...(loads.pins ?? [])].filter((p) => p.map).map((p) => p.title)
class PinElement { element = document.createElement('div') }
class LatLngBounds { extend = nothing }

const maps = {
  Map, StreetViewPanorama, StreetViewService, Polyline: Drawn, AdvancedMarkerElement: Drawn, PinElement, LatLngBounds,
  StreetViewSource: {}, StreetViewPreference: {},
  ControlPosition: { LEFT_TOP: 'LEFT_TOP', LEFT_CENTER: 'LEFT_CENTER', RIGHT_TOP: 'RIGHT_TOP' },
  spherical: { computeDistanceBetween: () => 0 },
}
/** A test can make one of Google's libraries slow to arrive, as on a poor connection: testMaps.slow = { marker: 300 } (ms). */
const importLibrary = async (name) => {
  if (loads.slow?.[name]) await new Promise((done) => setTimeout(done, loads.slow[name]))
  return maps
}
export const loadGoogleMaps = async () => ({ importLibrary })
