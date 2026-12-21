/**
 * Draws the home screen icons in public/icons from the pin in
 * public/favicon.svg, using the Chrome that's already installed.
 * Run it after changing the favicon: node scripts/build-icons.mjs
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const file = (path) => fileURLToPath(new URL(`../public/${path}`, import.meta.url))
const svg = readFileSync(file('favicon.svg'), 'utf8').replace(/<metadata>.*?<\/metadata>/s, '')
const circle = /<circle [^>]*fill="(#\w+)"\/>/
const colour = svg.match(circle)[1]
// Phones cut these to their own shape, so the colour goes right to the edges.
const filled = svg.replace(circle, `<rect width="32" height="32" fill="${colour}"/>`)

mkdirSync(file('icons'), { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const [name, size, drawing] of [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['maskable-512', 512, filled],
  ['apple-touch-icon', 180, filled],
]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>body { margin: 0 } svg { display: block; width: ${size}px; height: ${size}px }</style>${drawing}`)
  await page.screenshot({ path: file(`icons/${name}.png`), omitBackground: true })
}
await browser.close()
