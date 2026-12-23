// Visual review: node tools/shots.mjs <out-dir> <desktop|mobile> [theme] [mode] [page ...]
import { chromium, devices } from '@playwright/test'
const [out, size, theme = 'kanchi', mode = 'light', ...only] = process.argv.slice(2)
const PAGES = { welcome: '', today: 'today', calls: 'calls', call: 'calls/c3', people: 'people', person: 'people/p1', pipeline: 'pipeline', tasks: 'tasks', analytics: 'analytics', workflows: 'workflows', privacy: 'settings/privacy', connectors: 'settings/connectors', team: 'settings/team', audit: 'audit' }
const b = await chromium.launch({ channel: 'chrome' }); const c = await b.newContext({ ...(size === 'mobile' ? devices['Pixel 7'] : { viewport: { width: 1440, height: 900 } }), locale: 'en-IN' })
await c.addInitScript(([t, m]) => { localStorage.setItem('aram-theme', t); localStorage.setItem('aram-mode', m); localStorage.setItem('aram-crm-user-v1', 'u1') }, [theme, mode])
await Promise.all((only.length ? only : Object.keys(PAGES)).map(async (k) => {
  const p = await c.newPage(); p.on('pageerror', (e) => console.log(k, 'ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(k, 'console', m.text()))
  await p.goto(`${process.env.DEMO_URL ?? 'http://localhost:4173/'}#/${PAGES[k]}`); await p.waitForTimeout(k === 'welcome' ? 4200 : 1500)
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) console.log(k, 'overflows by', over)
  await p.screenshot({ path: `${out}/${size}-${theme}-${mode}-${k}.png`, fullPage: size === 'desktop' && !['welcome'].includes(k) })
}))
await b.close()
