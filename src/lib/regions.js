// Bounding boxes with good Google Street View coverage. `weight` controls how
// often a region is picked in "World" mode, roughly in proportion to coverage.
// Boxes are [south, west, north, east]. `unnamedRoads` marks places where
// Google gives most roads no name, so an unnamed spot there is still on land
// (elsewhere an unnamed spot is usually a boat, a beach or open water).
export const REGIONS = {
  world: {
    label: 'World',
    boxes: [
      { name: 'USA', box: [25.5, -124, 48.5, -70], weight: 16 },
      { name: 'Canada', box: [43, -123, 53, -64], weight: 5 },
      { name: 'Mexico', box: [16, -110, 31, -88], weight: 4 },
      { name: 'Brazil', box: [-30, -55, -3, -35], weight: 6 },
      { name: 'Argentina', box: [-45, -72, -23, -58], weight: 3 },
      { name: 'Chile', box: [-42, -74, -18, -69], weight: 2 },
      { name: 'Colombia/Ecuador/Peru', box: [-16, -81, 11, -70], weight: 3 },
      { name: 'Western Europe', box: [36, -9.5, 55, 15], weight: 14 },
      { name: 'British Isles', box: [50, -10, 58.5, 1.7], weight: 4 },
      { name: 'Nordics', box: [55, 5, 69, 30], weight: 4 },
      { name: 'Central/Eastern Europe', box: [42, 14, 55, 30], weight: 7 },
      { name: 'Turkey', box: [36, 26, 42, 44], weight: 2 },
      { name: 'Russia (west)', box: [50, 30, 60, 60], weight: 3 },
      { name: 'Japan', box: [31, 130, 43.5, 145], weight: 5 },
      { name: 'South Korea/Taiwan', box: [22, 120, 38, 129.5], weight: 2, unnamedRoads: true },
      // Southeast Asia in land-heavy pieces, so fewer random points land at sea.
      { name: 'Thailand/Cambodia', box: [6, 98, 20, 107], weight: 2 },
      { name: 'Malaysia/Singapore', box: [1.2, 100, 6.7, 104.5], weight: 1, unnamedRoads: true },
      { name: 'Indonesia (Java/Bali)', box: [-8.8, 105, -5.8, 115.7], weight: 1.5 },
      { name: 'Philippines', box: [5, 117, 19, 126.5], weight: 1.5 },
      { name: 'India/Sri Lanka', box: [7, 72, 30, 88], weight: 2 },
      { name: 'Australia', box: [-38.5, 114, -12, 153.5], weight: 6 },
      { name: 'New Zealand', box: [-46.5, 166.5, -34.5, 178.5], weight: 2 },
      { name: 'South Africa', box: [-34.5, 17, -22.5, 32.5], weight: 3 },
      { name: 'East Africa', box: [-12, 29, 5, 41], weight: 2 },
    ],
  },
  usa: {
    label: 'United States',
    boxes: [
      { name: 'Contiguous US', box: [25.5, -124, 48.5, -70], weight: 1 },
    ],
  },
  europe: {
    label: 'Europe',
    boxes: [
      { name: 'Western Europe', box: [36, -9.5, 55, 15], weight: 5 },
      { name: 'British Isles', box: [50, -10, 58.5, 1.7], weight: 2 },
      { name: 'Nordics', box: [55, 5, 69, 30], weight: 2 },
      { name: 'Central/Eastern Europe', box: [42, 14, 55, 30], weight: 3 },
    ],
  },
  asia: {
    label: 'Asia',
    boxes: [
      { name: 'Japan', box: [31, 130, 43.5, 145], weight: 5 },
      { name: 'South Korea', box: [34.5, 126, 38.3, 129.5], weight: 2, unnamedRoads: true },
      { name: 'Taiwan', box: [22, 120, 25.3, 122], weight: 1, unnamedRoads: true },
      { name: 'Thailand/Cambodia', box: [6, 98, 20, 107], weight: 2 },
      { name: 'Malaysia/Singapore', box: [1.2, 100, 6.7, 104.5], weight: 1.5, unnamedRoads: true },
      { name: 'Indonesia (Java/Bali)', box: [-8.8, 105, -5.8, 115.7], weight: 2 },
      { name: 'Philippines', box: [5, 117, 19, 126.5], weight: 2 },
      { name: 'India', box: [8, 72, 30, 88], weight: 2 },
      { name: 'Sri Lanka', box: [5.9, 79.6, 9.8, 81.9], weight: 0.5 },
      { name: 'Mongolia', box: [42, 88, 52, 120], weight: 0.5, unnamedRoads: true },
      { name: 'Turkey', box: [36, 26, 42, 44], weight: 1.5 },
      { name: 'Israel/Jordan', box: [29.5, 34.2, 33.3, 37], weight: 0.5, unnamedRoads: true },
      { name: 'UAE', box: [22.6, 51.5, 26.1, 56.4], weight: 0.5, unnamedRoads: true },
    ],
  },
  africa: {
    label: 'Africa',
    boxes: [
      { name: 'South Africa/Lesotho/Eswatini', box: [-34.5, 17, -22.5, 32.5], weight: 5 },
      { name: 'Botswana', box: [-26.5, 20, -18, 29], weight: 1.5 },
      { name: 'Namibia', box: [-28, 14, -17, 25], weight: 1 },
      { name: 'Kenya', box: [-4.7, 34, 4.5, 41.5], weight: 2 },
      { name: 'Uganda', box: [-1.5, 29.6, 4.2, 35], weight: 1.5 },
      { name: 'Rwanda', box: [-2.8, 28.9, -1.1, 30.9], weight: 0.5 },
      { name: 'Tanzania (Arusha to Dar es Salaam)', box: [-7.2, 36, -3, 39.5], weight: 1 },
      { name: 'Ghana', box: [4.7, -3.2, 11.2, 1.2], weight: 1.5 },
      { name: 'Nigeria (south)', box: [4.3, 2.7, 10, 9.5], weight: 1 },
      { name: 'Senegal', box: [12.3, -17.5, 16.7, -11.4], weight: 1 },
      { name: 'Tunisia (north)', box: [35, 8.5, 37.3, 11.2], weight: 1, unnamedRoads: true },
      { name: 'Réunion', box: [-21.4, 55.2, -20.9, 55.85], weight: 0.5, unnamedRoads: true },
    ],
  },
}

/** A random point in the region, with the box it came from: { lat, lng, box }. */
export function randomPointIn(regionKey) {
  const { boxes } = REGIONS[regionKey] ?? REGIONS.world
  const total = boxes.reduce((sum, b) => sum + b.weight, 0)
  let r = Math.random() * total
  const pick = boxes.find((b) => (r -= b.weight) < 0) ?? boxes[0]
  const [south, west, north, east] = pick.box
  // Sample latitude by area so points don't cluster near the poles.
  const sinS = Math.sin((south * Math.PI) / 180)
  const sinN = Math.sin((north * Math.PI) / 180)
  const lat = (Math.asin(sinS + Math.random() * (sinN - sinS)) * 180) / Math.PI
  const lng = west + Math.random() * (east - west)
  return { lat, lng, box: pick }
}
