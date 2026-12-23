import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const errors: string[] = []
test.beforeEach(({ page, baseURL }) => {
  errors.length = 0; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(new URL(baseURL!).origin) && !/^(data|blob):/.test(r.url())) errors.push(`outside request: ${r.url()}`) })
})
test.afterEach(() => { expect(errors).toEqual([]) })
/** Start the way a visitor does: open the link and pick a role. */
const enter = async (page: Page, role: RegExp) => { await page.goto('./'); await page.getByRole('button', { name: role }).first().click(); await expect(page.locator('#page-title')).toContainText('Good') }
const OWNER = /^A?\s*Owner/, MANAGER = /as manager/, CALLER = /^M?\s*Caller/
const to = async (page: Page, hash: string) => { await page.evaluate((h) => { location.hash = `#/${h}` }, hash); await expect(page.locator('#page-title')).toBeVisible() }
const toast = (page: Page, t: string | RegExp) => expect(page.locator('.toast').filter({ hasText: t })).toBeVisible()

test('manager reviews a Tamil call: listens, edits, approves, gets tasks, and it survives a reload', async ({ page }) => {
  await enter(page, MANAGER); await to(page, 'calls'); await page.getByRole('link', { name: /Kavitha R/ }).click()
  await expect(page.getByText('வணக்கம், அறம் சிட் ஃபண்ட்ஸ். நான் மீனா')).toBeVisible()
  await page.getByRole('button', { name: 'Play recording' }).click(); await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(0.4); await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('button', { name: /Play from 0:1\d/ }).first().click(); await expect(page.locator('.line.now')).toHaveCount(1); await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('button', { name: 'Edit summary' }).click(); await page.getByLabel('Summary text').fill('Kavitha wants a 25-month group.'); await page.getByRole('button', { name: 'Save summary' }).click(); await toast(page, 'Draft updated')
  await page.getByRole('button', { name: 'தமிழ்' }).click(); await expect(page.getByText(/அழைப்பின் பொருள்/)).toBeVisible()
  await page.getByRole('button', { name: /^Dismiss: Send the written/ }).click(); await page.getByRole('button', { name: 'Approve draft' }).click(); await toast(page, 'Approved. 1 task created.')
  await page.reload(); await expect(page.getByText('Kavitha wants a 25-month group.')).toBeVisible(); await expect(page.getByText('Approved', { exact: true })).toBeVisible()
  await to(page, 'tasks'); await expect(page.locator('.li').filter({ hasText: 'Call back as agreed' }).filter({ hasText: 'Kavitha R' })).toBeVisible()
})

test('logging a call: consent gate, Tamil analysis, workflow task, withdrawal deletes content', async ({ page }) => {
  await enter(page, OWNER); await page.getByRole('button', { name: 'Log a call' }).click(); const d = page.getByRole('dialog')
  await d.getByLabel('Person').selectOption({ label: 'Naveen T' }); await expect(d.getByLabel(/^Transcript/)).toHaveCount(0)
  await d.getByLabel('Yes, they said yes on the call').check(); await d.getByRole('button', { name: 'Use a sample Tamil transcript' }).click()
  await d.getByLabel(/^Recording/).setInputFiles({ name: 'demo.mp3', mimeType: 'audio/mpeg', buffer: readFileSync('public/audio/s6.mp3') }); await d.getByRole('button', { name: 'Save call' }).click()
  await expect(page.locator('#page-title')).toHaveText('Naveen T'); await expect(page.getByText(/sounded unhappy, so the call was flagged/)).toBeVisible(); await expect(page.getByText('Check the payment receipt')).toBeVisible()
  await page.getByRole('button', { name: 'Play recording' }).click(); await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(0.2); await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('button', { name: 'Withdraw consent' }).click(); await page.getByRole('button', { name: 'Withdraw and delete' }).click()
  await expect(page.getByText(/recording and transcript were deleted/)).toBeVisible(); await expect(page.getByRole('heading', { name: 'Transcript' })).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('aram-crm-audio', 1); r.onsuccess = () => { const q = r.result.transaction('audio').objectStore('audio').count(); q.onsuccess = () => ok(q.result) } }))).toBe(0)
})

test('people: add, bad number, segment, tag, export, erase', async ({ page }) => {
  await enter(page, OWNER); await to(page, 'people'); await page.getByRole('button', { name: 'Add a person' }).click(); const d = page.getByRole('dialog')
  await d.getByLabel('Name').fill('<img src=x onerror=alert(1)>'); await d.getByLabel('Phone number').fill('12'); await d.getByRole('button', { name: 'Add person' }).click(); await expect(d.getByRole('alert')).toContainText('10 to 14 digits')
  await d.getByLabel('Phone number').fill('+91 00000 98765'); await d.getByRole('button', { name: 'Add person' }).click(); await expect(page.locator('#page-title')).toHaveText('<img src=x onerror=alert(1)>')
  await to(page, 'people'); await page.getByRole('button', { name: 'New segment' }).click(); await page.getByLabel('Name').fill('Walk-in Tamil'); await page.getByRole('button', { name: 'Add rule' }).click(); await expect(page.getByText(/\d+ people/).last()).toBeVisible(); await page.getByRole('button', { name: 'Save segment' }).click()
  await expect(page.getByRole('button', { name: /Walk-in Tamil/ }).first()).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Select Kavitha R').check(); await page.getByLabel('Tag to add').fill('Priority'); await page.getByRole('button', { name: 'Add tag' }).click(); await toast(page, /Tagged 1/)
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: /^Export/ }).click(); expect(readFileSync(await (await dl).path(), 'utf8')).toContain('"Priority"'.replace(/"/g, '') )
  await page.getByRole('link', { name: /Kavitha R/ }).click(); await page.getByRole('button', { name: /Erase this person/ }).click(); await page.getByRole('button', { name: 'Erase for good' }).click(); await toast(page, /erased/)
  await expect(page.getByRole('link', { name: /Kavitha R/ })).toHaveCount(0); await to(page, 'audit'); await expect(page.getByText('Person erased').first()).toBeVisible(); await expect(page.getByText(/entries are intact/)).toBeVisible(); await expect(page.getByText('Kavitha')).toHaveCount(0)
})

test('pipeline: menu move, drag on desktop, and a reason is needed to close', async ({ page, isMobile }) => {
  await enter(page, MANAGER); await to(page, 'pipeline'); const lane = (n: string) => page.getByRole('region', { name: n, exact: true })
  await page.getByLabel('Stage for Revathi S').selectOption('meeting'); await expect(lane('Meeting booked').getByText('Revathi S')).toBeVisible()
  if (!isMobile) {
    // Move the mouse as a person does. dragTo() scrolls the tall column between press and move, which picks up a different card.
    const from = (await lane('New enquiry').locator('.card').filter({ hasText: 'Naveen T' }).boundingBox())!, to2 = (await lane('Contacted').boundingBox())!
    await page.mouse.move(from.x + 70, from.y + 28); await page.mouse.down(); await page.mouse.move(from.x + 90, from.y + 34, { steps: 4 }); await page.mouse.move(to2.x + 90, to2.y + 60, { steps: 8 }); await page.mouse.up()
    await expect(lane('Contacted').getByText('Naveen T')).toBeVisible(); await expect(lane('New enquiry').getByText('Saroja D')).toBeVisible()
  }
  await page.getByLabel('Stage for Saroja D').selectOption('closed'); await page.getByLabel(/^Reason/).fill('Moving house'); await page.getByRole('button', { name: 'Move to Not now' }).click(); await expect(lane('Not now').getByText('Moving house')).toBeVisible()
})

test('tasks: create, move, calendar file, complete, reopen', async ({ page }) => {
  await enter(page, MANAGER); await to(page, 'tasks'); await page.getByRole('button', { name: 'New task' }).click(); await page.getByLabel('What needs doing').fill('Print Tamil leaflets'); await page.getByRole('button', { name: 'Create task' }).click()
  const row = page.locator('.li').filter({ hasText: 'Print Tamil leaflets' }); await expect(row).toContainText('Tomorrow'); await row.getByRole('button', { name: /one day later/ }).click(); await expect(row).not.toContainText('Tomorrow')
  const dl = page.waitForEvent('download'); await row.getByRole('button', { name: /Add to calendar/ }).click(); expect(readFileSync(await (await dl).path(), 'utf8')).toContain('SUMMARY:Print Tamil leaflets')
  await row.getByRole('button', { name: /^Complete/ }).click(); await page.getByLabel(/What happened/).fill('Printed 50'); await page.getByRole('button', { name: 'Complete task' }).click(); await expect(row).toHaveCount(0)
  await page.getByRole('button', { name: 'Done', exact: true }).click(); await expect(row).toContainText('Printed 50'); await row.getByRole('button', { name: /Reopen/ }).click(); await expect(row).toHaveCount(0)
})

test('workflows: sample run stops at a person, and a "no" saves only a note', async ({ page }) => {
  await enter(page, MANAGER); await to(page, 'workflows'); await page.getByRole('button', { name: /caller says yes/ }).click(); await expect(page.getByText(/waiting for a person/)).toBeVisible({ timeout: 9000 }); await page.getByRole('link', { name: 'Open the call' }).click(); await expect(page.getByRole('button', { name: 'Approve draft' })).toBeVisible()
  await to(page, 'workflows'); await page.getByRole('button', { name: 'Caller says no' }).click(); await expect(page.getByText(/only a written note was saved/)).toBeVisible({ timeout: 9000 }); await page.getByRole('link', { name: 'Open the call' }).click(); await expect(page.getByText(/declined recording/)).toBeVisible()
  await to(page, 'workflows'); const sw = page.getByLabel('Missed call → call back, on or off'); await sw.click(); await expect(sw).not.toBeChecked(); await page.reload(); await expect(sw).not.toBeChecked()
})

test('roles: caller and auditor see and do less', async ({ page }) => {
  await enter(page, CALLER); await to(page, 'calls'); await page.getByRole('button', { name: 'All calls' }).click(); await expect(page.getByRole('link', { name: /Prakash S/ })).toHaveCount(0)
  await to(page, 'calls/c1'); await expect(page.getByText('Waiting for a manager')).toBeVisible(); await expect(page.getByRole('button', { name: 'Approve draft' })).toHaveCount(0); await page.goto('./#/calls/c2'); await expect(page.getByText("This call isn't available")).toBeVisible(); await page.goto('./#/audit'); await expect(page.getByText("Your role can't open this page")).toBeVisible()
  await page.getByRole('button', { name: /Switch user/ }).click(); await page.getByRole('button', { name: /Farida/ }).click(); await expect(page.locator('#page-title')).toContainText('Farida'); await page.goto('./#/people/p1'); await expect(page.getByText(/•/).first()).toBeVisible(); await expect(page.getByText('10011')).toHaveCount(0)
  await page.goto('./#/calls/c1'); await expect(page.getByText(/not what was said/)).toBeVisible(); await expect(page.locator('audio')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Log a call' })).toHaveCount(0)
})

test('settings: role change, connector test, retention, backup, reset', async ({ page }) => {
  await enter(page, OWNER); await to(page, 'settings/team'); const box = page.getByLabel('Caller: Approve AI drafts'); await box.click(); await expect(box).toBeChecked()
  await to(page, 'settings/connectors'); await page.getByRole('button', { name: 'Run simulated test' }).first().click(); await toast(page, 'Nothing was contacted')
  await to(page, 'settings/data'); const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download backup' }).click(); const file = await (await dl).path()
  await to(page, 'settings/privacy'); await page.getByLabel('Recordings, in days').fill('1'); await page.getByRole('button', { name: 'Save retention' }).click(); await page.getByRole('button', { name: /delete old content/ }).click(); await toast(page, /Old content removed/); await to(page, 'calls/c5'); await expect(page.getByText(/Retention period ended/)).toBeVisible()
  await to(page, 'settings/data'); const bad = readFileSync(file, 'utf8').replace('Synthetic demo data loaded', 'Changed'); await page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(bad) }); await toast(page, /was altered/)
  await page.getByLabel('Backup file').setInputFiles(file); await toast(page, 'Backup restored'); await to(page, 'calls/c5'); await expect(page.getByRole('button', { name: 'Play recording' })).toBeVisible()
  await to(page, 'settings/data'); await page.getByRole('button', { name: 'Reset demo' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Reset demo' }).click(); await to(page, 'settings/team'); await expect(box).not.toBeChecked()
})

test('search by Tamil text and keyboard, and analytics filters', async ({ page }) => {
  await enter(page, MANAGER); const q = page.getByRole('combobox', { name: 'Search people and calls' }); await q.fill('ரசீது'); await expect(page.getByRole('option', { name: /Selvam M/ })).toBeVisible(); await q.fill('kavi'); await q.press('Enter'); await expect(page.locator('#page-title')).toHaveText('Kavitha R')
  await to(page, 'analytics'); await expect(page.locator('.kpi strong').first()).toHaveText('35'); await page.getByRole('button', { name: '7 days' }).click(); await expect(page.locator('.kpi strong').first()).not.toHaveText('35'); await page.getByRole('button', { name: 'Show table' }).click(); await expect(page.getByRole('cell', { name: /Dec|Jan|Nov/ }).first()).toBeVisible()
})

for (const [theme, mode] of [['kanchi', 'light'], ['kanchi', 'dark'], ['peacock', 'light'], ['peacock', 'dark'], ['marigold', 'light'], ['marigold', 'dark']]) test(`accessible and no sideways scroll: ${theme} ${mode}`, async ({ page }) => {
  test.setTimeout(60_000); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.addInitScript(([t, m]) => { localStorage.setItem('aram-theme', t); localStorage.setItem('aram-mode', m) }, [theme, mode]); await page.goto('./')
  const check = async (at: string) => {
    await expect(page.locator('#page-title')).toBeVisible(); await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))) // not mid-fade
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${at} scrolls sideways`).toBeLessThanOrEqual(0)
    // Cards must also fit: a clipped card would not show up as page scroll.
    expect(await page.evaluate(() => [...document.querySelectorAll('main .glass')].filter((e) => !e.closest('.row') && e.getBoundingClientRect().right > innerWidth + 1).length), `${at} has cards wider than the screen`).toBe(0)
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map((v) => `${at}: ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  }
  await check('welcome'); await page.getByRole('button', { name: OWNER }).first().click()
  for (const h of ['today', 'calls', 'calls/c3', 'people', 'people/p1', 'pipeline', 'tasks', 'analytics', 'workflows', 'settings/connectors', 'settings/team', 'audit']) { await to(page, h); await check(h) }
})
