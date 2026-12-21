import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { buildSetup } from '../../job/build-setup.mjs'

/** Runs the setup with a stand-in for gcloud that only writes down what it was asked. */
function setup(answers) {
  const dir = mkdtempSync(join(tmpdir(), 'setup-'))
  const log = join(dir, 'log')
  writeFileSync(log, '')
  writeFileSync(join(dir, 'setup.sh'), buildSetup())
  writeFileSync(join(dir, 'gcloud'), `#!/bin/bash
echo "$*" >> "${log}"
case "$*" in
  *" describe "*serviceConfig.uri*) echo https://job.test ;;
  *" describe "*) exit 1 ;;
  "functions deploy"*) for a in "$@"; do case "$a" in --source=*) cp "\${a#--source=}/index.js" "${dir}/deployed.js" ;; esac; done ;;
  "functions call"*) echo '{"was":300,"limit":755}' ;;
  "config get-value account") echo owner@example.test ;;
  *"channels create"*) echo projects/p/notificationChannels/1 ;;
  *"policies create"*) for a in "$@"; do case "$a" in --policy-from-file=*) cp "\${a#--policy-from-file=}" "${dir}/policy.json" ;; esac; done ;;
esac
`)
  chmodSync(join(dir, 'gcloud'), 0o755)
  let status = 0
  try {
    execFileSync('bash', [join(dir, 'setup.sh')], { input: answers.join('\n') + '\n', env: { ...process.env, PATH: `${dir}:${process.env.PATH}` }, stdio: 'pipe' })
  } catch (e) {
    status = e.status
  }
  return { status, asked: readFileSync(log, 'utf8'), file: (name) => readFileSync(join(dir, name), 'utf8') }
}

describe('the setup script', () => {
  test('changes nothing without a yes', () => {
    const { status, asked } = setup(['no'])
    expect(status).toBe(1)
    expect(asked).toBe('')
  })
  test('tries the job out before asking to set the limit', () => {
    const { status, asked } = setup(['yes', 'yes', 'no'])
    expect(status).toBe(1)
    expect(asked).toContain('--data={"dry":true}')
    expect(asked).not.toContain('--data={}')
    expect(asked).not.toContain('scheduler jobs')
  })
  test('installs the job exactly as tested, private, on an hourly schedule, with an email when it fails', () => {
    const { status, asked, file } = setup(['yes', 'yes', 'yes', 'yes'])
    expect(status).toBe(0)
    expect(file('deployed.js')).toBe(readFileSync(new URL('../../job/index.js', import.meta.url), 'utf8'))
    expect(asked).toContain('--no-allow-unauthenticated')
    expect(asked).toMatch(/scheduler jobs create http .*--schedule=5 \* \* \* \*/)
    const policy = JSON.parse(file('policy.json'))
    expect(policy.notificationChannels).toEqual(['projects/p/notificationChannels/1'])
    expect(policy.conditions[0].conditionMatchedLog.filter).toContain('job_id="rolling-limit"')
  })
})
