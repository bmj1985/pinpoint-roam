import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * Makes the one file to upload to Cloud Shell: the setup script with the job's
 * own code inside it, so nothing has to be fetched from the private repository.
 *   node job/build-setup.mjs [where to save it]
 */
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')

export const buildSetup = () =>
  read('setup.template.sh').replace(/^@@(.+)@@$/gm, (_, name) => read(name).trimEnd())

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2] ?? 'setup-rolling-limit.sh'
  writeFileSync(file, buildSetup())
  console.log(`Saved ${file}`)
}
