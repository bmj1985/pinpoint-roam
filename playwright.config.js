import { defineConfig, devices } from '@playwright/test'

/** The built game, served as it is on the live site. Kept apart from dist, which is what gets deployed. */
const BUILD = 'node_modules/.e2e-build'

/** The tests of the built game; the rest run on the dev server. */
const BUILT = ['build.spec.js', 'installApp.spec.js']

/**
 * Made-up Firebase settings for the built game, which only fetches Firebase when it has some. They win over
 * any in .env.local, so the tests run the same on every computer and never have the real ones.
 */
const FIREBASE = Object.fromEntries(
  ['API_KEY', 'AUTH_DOMAIN', 'DATABASE_URL', 'PROJECT_ID', 'APP_ID'].map((name) => [`VITE_FIREBASE_${name}`, name === 'DATABASE_URL' ? 'https://stats.test' : 'test']))

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  // Uses the Chrome that's already installed, so there's no browser to download.
  use: { ...devices['Desktop Chrome'], channel: 'chrome' },
  projects: [
    { name: 'game', testIgnore: BUILT, use: { baseURL: 'http://localhost:5199' } },
    { name: 'build', testMatch: BUILT, use: { baseURL: 'http://localhost:5198' } },
  ],
  webServer: [
    { command: 'npx vite --config tests/support/vite.config.js', url: 'http://localhost:5199' },
    { command: `npx vite build --outDir ${BUILD} --emptyOutDir && npx vite preview --outDir ${BUILD} --port 5198 --strictPort`, url: 'http://localhost:5198', env: FIREBASE },
  ],
})
