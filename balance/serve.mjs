import { readFileSync } from 'node:fs'
export function serve() {
  globalThis.fetch = async (url) => { const text = readFileSync(new URL(`../public${url}`, import.meta.url), 'utf8'); return { ok: true, json: async () => JSON.parse(text) } }
}
