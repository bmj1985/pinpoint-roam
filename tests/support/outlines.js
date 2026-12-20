import { readFile } from 'node:fs/promises'
import { vi } from 'vitest'

/** Serves the real country and state outlines from public/geo to unit tests. Anything else fails. */
export function serveOutlines() {
  vi.stubGlobal('fetch', async (url) => {
    if (!/^\/geo\/(borders\/)?[\w-]+\.json$/.test(url)) throw new Error(`A test tried to fetch ${url}`)
    const text = await readFile(new URL(`../../public${url}`, import.meta.url), 'utf8')
    return { ok: true, json: async () => JSON.parse(text) }
  })
}
