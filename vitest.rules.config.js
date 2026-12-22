import { defineConfig } from 'vitest/config'

/** The database rules, tried on Firebase's own emulator: see "Scripts" in README.md. */
export default defineConfig({
  envDir: false,
  test: { include: ['tests/rules/**/*.test.js'], fileParallelism: false },
})
