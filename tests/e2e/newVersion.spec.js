import { expect, field, newChallenge, test } from '../support/game.js'

// The reload itself is tested on the built game (installApp.spec.js). This is what the page shows after one.
const NOTE = 'The game just updated to a new version. Please press that button again.'
const after = (page, drafts) => page.addInitScript((d) => {
  if (sessionStorage.getItem('test:reloaded')) return
  sessionStorage.setItem('test:reloaded', 'yes')
  sessionStorage.setItem('pinpoint-roam:drafts', JSON.stringify(d))
  sessionStorage.setItem('pinpoint-roam:updated-at-start', 'true')
}, drafts)
const form = { code: '', name: 'Family night', listed: true, region: 'europe', movement: 'move', rounds: 10, noLimit: false, seconds: 600, speed: false, window: 24, customDays: 2 }

test('the new challenge form comes back open and filled in, with a note', async ({ page }) => {
  await after(page, { challenge: { form, creating: true } })
  await page.goto('/')
  await expect(page.getByRole('status').filter({ hasText: NOTE })).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue('Family night')
  await expect(field(page, 'Region')).toHaveValue('europe')
  await expect(field(page, 'Rounds')).toHaveValue('10')
  await expect(page.getByRole('spinbutton', { name: 'Minutes per round' })).toHaveValue('10')
  await expect(page.getByRole('checkbox', { name: 'List it for everyone' })).toBeChecked()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  await page.getByRole('status').filter({ hasText: NOTE }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText(NOTE)).toHaveCount(0)
  await page.reload() // an ordinary reload brings neither back
  await expect(newChallenge(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByText(NOTE)).toHaveCount(0)
})

test('choices the new version no longer has are left out', async ({ page }) => {
  await after(page, { challenge: { form: { ...form, region: 'atlantis' }, creating: true }, single: { region: 'atlantis', movement: 'move', rounds: 10, timeLimit: 60 } })
  await page.goto('/')
  await expect(field(page, 'Region')).toHaveValue('world')
  await page.goto('/single')
  await expect(field(page, 'Rounds')).toHaveValue('5')
})
