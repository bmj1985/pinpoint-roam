import { defineConfig, devices } from '@playwright/test'

/** The built game, served as it is on the live site. Kept apart from dist, which is what gets deployed. */
const BUILD = 'node_modules/.e2e-build'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  // Uses the Chrome that's already installed, so there's no browser to download.
  use: { ...devices['Desktop Chrome'], channel: 'chrome' },
  projects: [
    { name: 'game', testIgnore: 'build.spec.js', use: { baseURL: 'http://localhost:5199' } },
    { name: 'build', testMatch: 'build.spec.js', use: { baseURL: 'http://localhost:5198' } },
  ],
  webServer: [
    { command: 'npx vite --config tests/support/vite.config.js', url: 'http://localhost:5199' },
    { command: `npx vite build --outDir ${BUILD} --emptyOutDir && npx vite preview --outDir ${BUILD} --port 5198 --strictPort`, url: 'http://localhost:5198' },
  ],
})
