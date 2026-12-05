import './mute-auto.mjs'
// 人の速さの bot で採点の分布を見る。node sim.mjs 40 switch,dusterOnly,brushOnly,washerOnly,none（種の数・型）

import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const PORT = +(process.env.SPORT || 5485)
const srv = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } })
p.on('pageerror', e => console.log('ERR', e.message))
await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__dboReady, null, { timeout: 30000 })
const n = +(process.argv[2] || 6), types = (process.argv[3] || 'read,topRandom,bottomUp,none').split(',')
const out = await p.evaluate(({ n, types }) => {
  const res = {}
  for (const ty of types) { const a = []; for (let s = 1; s <= n; s++) a.push(dbo.simulate(s, ty)); res[ty] = a }
  return res
}, { n, types })
for (const [k, a] of Object.entries(out)) {
  const pc = a.map(r => r.pct).sort((x, y) => x - y), avg = pc.reduce((s, v) => s + v, 0) / pc.length
  console.log(k.padEnd(10), 'avg', avg.toFixed(1), 'min', pc[0], 'max', pc[pc.length - 1], 'coughs', (a.reduce((s, r) => s + r.coughs, 0) / a.length).toFixed(1), 'parts', (a.reduce((s, r) => s + r.parts, 0) / a.length).toFixed(1), 'water', Math.round(a.reduce((s, r) => s + r.water, 0) / a.length), 'mud', Math.round(a.reduce((s, r) => s + r.mud, 0) / a.length))
}
await b.close(); srv.kill()
