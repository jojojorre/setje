import { expect, test as base, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto('/')
    await page.getByRole('button', { name: 'Langer dan een jaar' }).click()
    await expect(page.getByRole('heading', { name: 'Vandaag' })).toBeVisible()
    await use(page)
    expect(errors).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets loopt buiten beeld').toBe(true)
  },
})
const DAY = 86_400_000
async function log(page: Page, weight: string | null, reps: string, rir: string) {
  if (weight !== null) await page.getByLabel(/^Gewicht \([^)]*\)$/).fill(weight)
  await page.getByLabel('Reps', { exact: true }).fill(reps)
  await page.getByRole('button', { name: rir, exact: true }).click()
  await page.getByRole('button', { name: 'Set klaar' }).click()
}
function backup(days: number[], reps = (i: number) => 8 + i, ex = 'bench-press-bankdrukken', weight = 60) {
  const workouts = days.map((d, i) => ({ id: `w${i}`, startedAt: Date.now() - d * DAY, endedAt: Date.now() - d * DAY + 3_600_000, plan: [] }))
  const sets = workouts.flatMap((w, i) => [0, 1, 2].map(n => ({ id: `s${i}-${n}`, workoutId: w.id, exerciseId: ex, machineId: ex, at: w.startedAt + n * 180_000, weight, reps: reps(i), rir: 1, warmup: false, pain: false })))
  return { app: 'setje', version: 1, workouts, sets, machines: [], exercises: [], cardio: [], prefs: [] }
}
async function restore(page: Page, content: unknown) {
  await page.goto('/#/instellingen')
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) })
}

test('sets loggen, herladen, aanpassen, verwijderen en afronden', async ({ page }) => {
  await page.getByRole('button', { name: 'Training starten' }).click()
  await page.getByRole('link', { name: /^Bench press/ }).click()
  await page.getByRole('button', { name: 'Set klaar' }).click()
  await expect(page.getByRole('alert')).toHaveText('Vul eerst het gewicht in.')
  await page.getByLabel('Gewicht (kg met stang)', { exact: true }).fill('62,5')
  await page.getByLabel('Reps', { exact: true }).fill('8')
  await page.getByRole('button', { name: 'Set klaar' }).click()
  await expect(page.getByRole('alert')).toContainText('nog had gekund')
  await expect(page.getByText('Per kant: 20 + 1,25')).toBeVisible()
  await log(page, null, '8', '2')
  await expect(page.getByRole('heading', { name: 'Set 2' })).toBeVisible()
  await expect(page.getByRole('timer')).toContainText(/[12]:\d\d/)
  // Alles voor een set past boven de balk, ook met de timer erbij.
  await page.evaluate(() => scrollTo(0, 0))
  const [knop, balk] = [await page.getByRole('button', { name: 'Set klaar' }).boundingBox(), await page.locator('.rest').boundingBox()]
  expect(knop!.y + knop!.height).toBeLessThan(balk!.y)
  await page.screenshot({ path: 'test-results/set2.png' })
  // De volgende set kost twee tikken: gewicht en reps staan al klaar.
  await expect(page.getByLabel('Gewicht (kg met stang)', { exact: true })).toHaveValue('62,5')
  await page.getByRole('button', { name: '1', exact: true }).click()
  await page.getByRole('button', { name: 'Set klaar' }).click()
  await expect(page.getByRole('heading', { name: 'Set 3' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Set 3' })).toBeVisible()
  await expect(page.getByRole('timer')).toBeVisible()

  await page.getByRole('button', { name: /Set 1 · aanpassen/ }).click()
  await page.getByRole('dialog').getByLabel('Reps', { exact: true }).fill('9')
  await page.getByRole('button', { name: 'Opslaan' }).click()
  await expect(page.getByRole('button', { name: /62,5 kg × 9, RIR 2/ })).toBeVisible()
  await page.getByRole('button', { name: /Set 1 · aanpassen/ }).click()
  await page.getByRole('button', { name: 'Set verwijderen' }).click()
  await expect(page.getByRole('heading', { name: 'Set 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Ongedaan maken' }).click()
  await expect(page.getByRole('heading', { name: 'Set 3' })).toBeVisible()

  await page.getByRole('button', { name: 'Klaar met deze oefening' }).click()
  await page.getByRole('button', { name: 'Training afronden' }).click()
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible()
  await page.getByRole('link', { name: 'Geschiedenis' }).click()
  await expect(page.getByText(/^2 sets · /)).toBeVisible()
})

test('werkt volledig offline na het eerste bezoek', async ({ page, context }) => {
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.goto('/#/log/squat')
  await page.reload()
  await log(page, '80', '6', '2')
  await expect(page.getByRole('heading', { name: 'Set 2' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Set 2' })).toBeVisible()
})

test('back-up maken, alles wissen en terugzetten', async ({ page }) => {
  await page.goto('/#/log/squat')
  await log(page, '80', '6', '2')
  await expect(page.getByRole('heading', { name: 'Set 2' })).toBeVisible()
  await page.goto('/#/instellingen')
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Back-up maken' }).click()
  const text = readFileSync(await (await wait).path(), 'utf8')
  const csvWait = page.waitForEvent('download')
  await page.getByRole('button', { name: /CSV/ }).click()
  expect(readFileSync(await (await csvWait).path(), 'utf8')).toContain('"Squat";"";80;6;;2;nee;nee')

  await restore(page, '{"app":"iets anders"}')
  await expect(page.getByText(/geen geldig back-upbestand/)).toBeVisible()
  await restore(page, { ...JSON.parse(text), sets: [{ id: 'x', reps: 'veel' }] })
  await expect(page.getByText(/geen geldig back-upbestand/)).toBeVisible()

  page.on('dialog', d => d.accept())
  await page.getByRole('button', { name: 'Alles wissen' }).click()
  await page.getByRole('button', { name: 'Langer dan een jaar' }).click()
  await restore(page, text)
  await expect(page.getByText('Back-up teruggezet: 1 sets')).toBeVisible()
  await page.goto('/#/log/squat')
  await expect(page.getByRole('button', { name: /80 kg × 6/ })).toBeVisible()
})

test('voorstel, record, scores, grafiek en herhalen', async ({ page }) => {
  await restore(page, backup([12, 9, 6, 3], i => 7 + i))
  await expect(page.getByText('12 sets')).toHaveCount(21)
  await page.goto('/#/log/bench-press-bankdrukken')
  await expect(page.locator('.advice')).toContainText('62,5 kg × 6')
  await page.screenshot({ path: 'test-results/log.png', fullPage: true })
  await log(page, null, '10', '2')
  await expect(page.getByText(/Nieuw record/)).toBeVisible()
  await page.goto('/#/oefening/bench-press-bankdrukken')
  await expect(page.getByRole('img', { name: /in 5 trainingen/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/oefening.png' })
  await page.goto('/#/lichaam')
  await expect(page.getByRole('button', { name: /Borst.*7 van 12 sets/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/lichaam.png' })
  await page.getByRole('button', { name: 'Kracht', exact: true }).click()
  await page.getByRole('button', { name: /^Borst/ }).click()
  await expect(page.getByRole('button', { name: /^Borst.*10\d/ })).toBeVisible()
  await page.goto('/#/')
  await page.screenshot({ path: 'test-results/vandaag.png' })
  await page.getByRole('button', { name: 'Training afronden' }).click()
  await page.getByRole('button', { name: 'Herhaal training' }).first().click()
  await expect(page.getByText('nog te doen')).toBeVisible()
})

test('vergeten training stopt vanzelf en telt als vorige', async ({ page }) => {
  const b = backup([1])
  await restore(page, { ...b, workouts: b.workouts.map(w => ({ ...w, endedAt: null })) })
  await page.goto('/#/log/bench-press-bankdrukken')
  await expect(page.getByRole('heading', { name: /Set 1 van 3/ })).toBeVisible()
  await expect(page.locator('.advice')).toContainText('gisteren getraind')
})

test('merktoestel, plank, eigen oefening, pijn en cardio', async ({ page }) => {
  await page.goto('/#/kies')
  await page.getByLabel('Zoek een oefening').fill('matrix diverging lat')
  await page.getByRole('button', { name: /Diverging Lat Pulldown.*· Lat pulldown/ }).click()
  await expect(page.getByRole('combobox', { name: 'Toestel' }).locator('option:checked')).toHaveText('Matrix Diverging Lat Pulldown')
  await page.goto('/#/log/plank')
  await page.getByLabel('Seconden', { exact: true }).fill('40')
  await page.getByRole('button', { name: 'Set klaar' }).click()
  await expect(page.getByRole('button', { name: /40 s/ }).first()).toBeVisible()
  await page.goto('/#/kies/kuiten')
  await expect(page.getByRole('link', { name: /Seated calf raise/ })).toBeVisible()
  await page.getByRole('button', { name: 'Eigen oefening maken' }).click()
  await page.getByLabel('Naam').fill('Mijn oefening')
  await page.getByRole('button', { name: 'Oefening maken', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mijn oefening' })).toBeVisible()
  await page.getByLabel('Pijn').check()
  await log(page, '10', '8', '3')
  await expect(page.getByText(/, pijn/)).toBeVisible()
  await page.goto('/#/')
  await page.getByRole('button', { name: 'Cardio toevoegen' }).click()
  await page.getByRole('button', { name: 'Opslaan' }).click()
  await page.getByRole('link', { name: 'Geschiedenis' }).click()
  await expect(page.getByText('Loopband, 20 min')).toBeVisible()
})
