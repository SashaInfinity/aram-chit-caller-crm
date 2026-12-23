import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// axe can't judge text over blurred glass, so work out the worst case: every text colour on every panel over every background glow.
const css = readFileSync('src/styles/app.css', 'utf8')
type C = [number, number, number, number]
const hex = (h: string): C => { const x = h.slice(1); const n = (i: number) => parseInt(x.slice(i, i + 2) || 'ff', 16); return [n(0), n(2), n(4), n(6) / 255] }
const over = (a: C, b: C, k = 1): C => [0, 1, 2].map((i) => a[i] * a[3] * k + b[i] * (1 - a[3] * k)).concat(1) as C
const lum = (c: C) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: C, b: C) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const GLOW = Number(css.match(/opacity: (\.\d+); background: radial/)![1])
const block = (sel: string) => { const i = css.indexOf(`${sel} {`); return Object.fromEntries([...css.slice(i, css.indexOf('}', i)).matchAll(/--([\w-]+): (#[0-9a-f]{6,8})\b/g)].map((m) => [m[1], m[2]])) }

for (const theme of ['kanchi', 'peacock', 'marigold']) for (const mode of ['light', 'dark']) it(`text contrast is at least 4.5:1 everywhere: ${theme} ${mode}`, () => {
  const v = { ...block(`[data-theme='${theme}']`), ...block(`[data-mode='${mode}']`), ...(mode === 'dark' ? block(`[data-mode='dark'][data-theme='${theme}']`) : {}) }; const c = (k: string) => hex(v[k]); const low: string[] = []
  const say = (what: string, a: C, b: C) => { const r = ratio(a, b); if (r < 4.5) low.push(`${what} ${r.toFixed(2)}`) }
  for (const glow of ['base', 'b1', 'b2', 'b3']) {
    const sky = glow === 'base' ? c('base') : over(c(glow), c('base'), GLOW); const glass = over(c('glass'), sky)
    for (const t of ['ink', 'ink-2']) { say(`${t} on sky ${glow}`, c(t), sky); say(`${t} on glass ${glow}`, c(t), glass); for (const k of ['tint', 'tint-2', 'tint-3']) say(`${t} on ${k} on glass ${glow}`, c(t), over(c(k), glass)) }
    say(`link on sky ${glow}`, c('accent'), sky); say(`link on glass ${glow}`, c('accent'), glass)
    for (const k of ['good', 'bad', 'warn']) say(`${k} chip on glass ${glow}`, c(k), over(c(`${k}-bg`), glass))
  }
  say('button', c('on-accent'), c('accent')); expect(low.join("; ")).toBe("")
})
