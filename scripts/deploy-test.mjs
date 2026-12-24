/**
 * Publishes the checked-out branch, with its database rules, to the test site:
 * a Firebase project of its own, with its own players and scores.
 *
 *   npm run deploy:test                build and publish
 *   npm run deploy:test -- --dry-run   build and check only
 *
 * Its settings are in .env.test-site.local (see "Test site" in README.md). It
 * stops if any of them, or the finished build, is the live project's, and it
 * keeps its build and Firebase config apart from the live site's.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const ENV_FILE = '.env.test-site.local'
const CONFIG = 'firebase.test-site.json'
const FOLDER = 'dist-test'
const LIVE_SITE = 'lukeisn00b'
const NEEDED = ['API_KEY', 'AUTH_DOMAIN', 'DATABASE_URL', 'PROJECT_ID', 'APP_ID'].map((name) => `VITE_FIREBASE_${name}`)

/** The test project's ID, or an error if a setting is missing (Vite would use .env.local's, the live one) or live. */
export function checkSettings(settings, liveProject) {
  for (const name of NEEDED) {
    if (!settings[name]) throw new Error(`${name} is missing from ${ENV_FILE}.`)
    if ([liveProject, LIVE_SITE].some((live) => settings[name].includes(live))) throw new Error(`${name} in ${ENV_FILE} is the live project's.`)
  }
  return settings.VITE_FIREBASE_PROJECT_ID
}

/** Stops unless the built files use the test project, and only that. */
export function checkBuild(files, project, liveProject) {
  if (files.some((file) => file.includes(liveProject))) throw new Error('The build uses the live project. Nothing was published.')
  if (!files.some((file) => file.includes(project))) throw new Error(`The build doesn't use ${project}. Nothing was published.`)
}

/** firebase.json for the test project: the same rules and headers, its own folder, and the project's own address. */
export function hostingConfig({ database, hosting: { site, ...hosting } }) {
  return { database, hosting: { ...hosting, public: FOLDER } }
}

/** Names the browser tab and the installed app "TEST …", so nobody mixes them up. */
export const markAsTest = (text) => text.replaceAll('luke is n00b', 'TEST luke is n00b')

function main() {
  process.chdir(fileURLToPath(new URL('..', import.meta.url)))
  const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
  const run = (command, args, env) => execFileSync(command, args, { stdio: 'inherit', env: { ...process.env, ...env } })

  const liveProject = json('.firebaserc').projects.default
  if (!existsSync(ENV_FILE)) throw new Error(`${ENV_FILE} is missing. See "Test site" in README.md.`)
  const settings = parseEnv(readFileSync(ENV_FILE, 'utf8'))
  const project = checkSettings(settings, liveProject)

  // Passed as real environment variables, which win over every .env file.
  run('npx', ['vite', 'build', '--mode', 'test-site', '--outDir', FOLDER, '--emptyOutDir'], settings)
  for (const file of ['index.html', 'manifest.webmanifest', 'offline.html']) {
    writeFileSync(`${FOLDER}/${file}`, markAsTest(readFileSync(`${FOLDER}/${file}`, 'utf8')))
  }
  checkBuild(globSync(`${FOLDER}/**/*.{html,js}`).map((file) => readFileSync(file, 'utf8')), project, liveProject)
  writeFileSync(CONFIG, JSON.stringify(hostingConfig(json('firebase.json')), null, 2))

  const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim()
  if (process.argv.includes('--dry-run')) return console.log(`Checked: ${branch} would go to ${project}. Nothing was published.`)
  run('npx', ['--yes', 'firebase-tools@15', 'deploy', '--only', 'database,hosting', '--project', project, '--config', CONFIG])
  console.log(`${branch} is on the test site: https://${settings.VITE_FIREBASE_AUTH_DOMAIN}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
