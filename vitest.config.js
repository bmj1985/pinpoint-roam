import { defineConfig } from 'vitest/config'

export default defineConfig({
  // No .env file is read, so tests can't reach the real keys or database.
  envDir: false,
  test: {
    include: ['tests/unit/**/*.test.js'],
    unstubGlobals: true,
    unstubEnvs: true,
    restoreMocks: true,
    coverage: {
      // Screens are covered by the browser tests instead.
      include: ['src/lib/**/*.js', 'src/stores/**/*.js'],
      reporter: ['text'],
    },
  },
})
