// Bounding boxes with good Google Street View coverage. `weight` controls how
// often a region is picked in "World" mode, roughly in proportion to coverage.
// Boxes are [south, west, north, east].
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
      { name: 'South Korea/Taiwan', box: [22, 120, 38, 129.5], weight: 2 },
      { name: 'Southeast Asia', box: [-8, 95, 20, 125], weight: 6 },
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
}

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
  return { lat, lng }
}
