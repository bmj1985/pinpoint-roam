import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import base from '../../vite.config.js'

/**
 * Runs the real game for the browser tests, with stand-ins for everything
 * outside it: Google Maps, Google sign-in and the database. The game itself
 * has no test mode; the swaps are only made here. No .env file is read, so
 * the real keys and database address can't be reached from a test.
 */
const here = (file) => fileURLToPath(new URL(file, import.meta.url))
const STAND_INS = [
  [/^firebase\/database$/, here('./database.js')],
  [/\/firebase(\.js)?$/, here('./firebase.js')],
  [/\/googleMaps(\.js)?$/, here('./googleMaps.js')],
]
const LIVE_ONLY = /export const isLiveSite = \(\) =>\n[^\n]+\n/

process.env.VITE_FIREBASE_DATABASE_URL = 'https://stats.test'

export default mergeConfig(base, defineConfig({
  root: here('../..'),
  envDir: false,
  cacheDir: here('../../node_modules/.vite-e2e'),
  server: { port: 5199, strictPort: true, hmr: false },
  plugins: [{
    name: 'stand-ins',
    enforce: 'pre',
    resolveId: (id, from) => (from?.includes('/src/') && STAND_INS.find(([name]) => name.test(id))?.[1]) || null,
    transform(code, id) {
      if (!id.endsWith('/src/lib/usage.js')) return
      // Count games as the live site does; the tests catch what it sends.
      if (!LIVE_ONLY.test(code)) throw new Error('isLiveSite has changed: update tests/support/vite.config.js')
      return code.replace(LIVE_ONLY, 'export const isLiveSite = () => true\n')
    },
  }],
}))
