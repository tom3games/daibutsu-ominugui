import './mute-auto.mjs'
// og.png（1200x630）を作る。遊んでいる一番気持ちいい場面（螺髪を払いきってほこりがまとめて落ちる所）＋題名
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const ROOT = import.meta.dirname, PORT = +(process.env.OPORT || 5477)
const srv = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 }, locale: 'ja-JP' })
p.on('pageerror', e => console.log('ERR', e.message))
await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__dboReady, null, { timeout: 30000 })
await p.evaluate(() => { localStorage.setItem('dbo_tut', '2') })
await p.click('#bStart'); await p.waitForFunction(() => dbo.state === 'play'); await p.waitForTimeout(300)
await p.evaluate(() => {
  for (const id of ['clock', 'mmWrap', 'bMuteP', 'tut', 'toast']) document.getElementById(id).style.visibility = 'hidden'
  const cam = dbo.cam; cam.z = 1.02; cam.x = cam.tx = 790; cam.y = cam.ty = 470
  const C = dbo.C
  // 顔の左半分を斜めに払った跡
  for (let pass = 0; pass < 4; pass++) for (let y = 330; y < 660; y += 12) C.wipe(330, y, 670, y, 0.5)
  // 螺髪をほぼ払いきって、まとめて落とす
  for (let pass = 0; pass < 6 && !C.done.has(1); pass++) for (let y = 110; y < 380; y += 12) { C.wipe(330, y, 680, y, 0.5) }
  C.events.length = 0
})
await p.waitForTimeout(100)
await p.evaluate(() => { dbo.C.cloud = 0; dbo.C.stun = 0 })
// 落ちる途中まで進める
await p.waitForTimeout(650)
await p.evaluate(() => { dbo.dbg.pause(true); dbo.C.cloud = 0; dbo.C.stun = 0; const [x, y] = dbo.w2s(322, 500); dbo.setTip(x, y) })
await p.evaluate(() => {
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;right:0;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center;padding:0 56px 0 80px;box-sizing:border-box;background:linear-gradient(90deg,rgba(40,25,14,0),rgba(40,25,14,.78) 30%,rgba(34,21,12,.9));z-index:50;color:#fff8ea'
  d.innerHTML = '<div style="font-family:var(--mincho);font-weight:700;font-size:26px;letter-spacing:.3em;color:#ffe2a8">八月七日の朝</div><div style="font-family:var(--mincho);font-weight:900;font-size:66px;line-height:1.12;margin-top:10px;letter-spacing:.02em">大仏さまの<br>お身拭い</div><div style="font-weight:800;font-size:24px;margin-top:22px;color:#f3e2c4;line-height:1.5">高さ約15mの大仏さまを<br>ゴンドラから、はたきで払う</div>'
  document.body.appendChild(d)
})
await p.waitForTimeout(120)
await p.screenshot({ path: ROOT + '/og.png' })
await b.close(); srv.kill()
console.log('og.png')
