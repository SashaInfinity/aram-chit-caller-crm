// Checks the self-hosted build in a real browser: node tools/server-check.mjs <url> <name> <password>
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const [url, name, password] = process.argv.slice(2); const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message))
await p.goto(url); await p.getByLabel('Name').fill(name); await p.getByLabel('Password').fill('wrong-password'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByText('do not match').waitFor()
await p.getByLabel('Password').fill(password); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByText(/^Good /).first().waitFor()
await p.goto(`${url}#/people`); await p.getByRole('button', { name: 'Add a person' }).click(); await p.getByLabel('Name').fill('Server Test'); await p.getByLabel('Phone number').fill('+91 00000 44444'); await p.getByRole('dialog').getByRole('button', { name: 'Add person' }).click(); await p.locator('#page-title', { hasText: 'Server Test' }).waitFor()
await p.getByRole('button', { name: 'Log a call' }).click(); await p.getByLabel('Yes, they said yes on the call').check(); await p.getByRole('button', { name: /sample Tamil/ }).click(); await p.getByLabel(/^Recording/).setInputFiles('public/audio/s6.mp3'); await p.getByRole('button', { name: 'Save call' }).click()
await p.getByRole('button', { name: 'Play recording' }).click(); await p.waitForFunction(() => document.querySelector('audio')?.currentTime > 0.3); await p.getByRole('button', { name: 'Approve draft' }).click(); await p.getByText(/Approved\. \d tasks? created/).waitFor()
await p.reload(); await p.getByText('Approved', { exact: true }).waitFor(); await p.goto(`${url}#/audit`); await p.getByText(/entries are intact/).waitFor()
await p.getByRole('button', { name: /Switch user/ }).click(); await p.getByRole('button', { name: 'Sign out' }).click(); await p.getByLabel('Password').waitFor(); assert.deepEqual(errs, []); console.log('self-hosted build: all steps passed'); await b.close()
