import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

/** Changes whenever any of the outlines in public/geo do: browsers keep each version for good (see firebase.json). */
function geoVersion() {
  const cwd = fileURLToPath(new URL('./public/geo', import.meta.url))
  const hash = createHash('sha256')
  for (const file of globSync('**/*.json', { cwd }).sort()) hash.update(file).update(readFileSync(`${cwd}/${file}`))
  return hash.digest('hex').slice(0, 10)
}
process.env.VITE_GEO_VERSION = geoVersion()

export default defineConfig({
  plugins: [vue(), tailwindcss()],
})
