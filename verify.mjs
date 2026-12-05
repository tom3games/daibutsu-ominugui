import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 検証。node verify.mjs（音は出さない）
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = +(process.env.VPORT || 5476)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
const results = []
async function t(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) }
  catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) }
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }
async function open(browser, opts = {}, lang = 'ja-JP') {
  const ctx = await browser.newContext({ locale: lang, viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { localStorage.clear() } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) p.errs.push('reqfail ' + r.url()) })
  await p.goto(URL0); await p.waitForFunction(() => window.__dboReady, null, { timeout: 30000 })
  await p.waitForTimeout(600)
  return p
}
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('main:not([hidden]) *, #vHow:not([hidden]) *')) {
    if (el.closest('[hidden]') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('main:not([hidden]) button, main:not([hidden]) a, #vHow:not([hidden]) button')) { const r = el.getBoundingClientRect(); if (!r.height) continue; if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.className) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom)) }
  return { H, over: over.slice(0, 6) }
})
// 2つの物の重なり（px²）
const overlapPx = (p, a, b) => p.evaluate(([a, b]) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B || A.closest('[hidden]') || B.closest('[hidden]')) return 0; const r = A.getBoundingClientRect(), s = B.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(r.right, s.right) - Math.max(r.left, s.left)) * Math.max(0, Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top))) }, [a, b])
// 本物の指（Chromium の CDP でタッチを送る）
async function fingerDrag(p, pts, stepMs = 16) {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] })
  for (const [x, y] of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await p.waitForTimeout(stepMs) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
function zigPts(cx, cy, w, h, rows = 6, n = 12) { const pts = []; for (let r = 0; r < rows; r++) { const y = cy - h / 2 + h * r / (rows - 1); for (let k = 0; k <= n; k++) { const u = k / n; pts.push([cx + (r % 2 ? 1 - u : u) * w - w / 2, y]) } } return pts }
const SIZES = [[360, 640, 'small'], [390, 844, 'phone'], [430, 932, 'large'], [1440, 900, 'pc']]

await t('後読みの正規表現が無い（古い iOS で起動しない）', async () => {
  const bad = ['game.js', 'data.js', 'statue.js', 'sfx.js', 'support.js'].filter(f => /\(\?<[=!]/.test(readFileSync(ROOT + '/' + f, 'utf8')))
  expect(!bad.length, bad.join(','))
})

const browser = await chromium.launch(MUTE_LAUNCH)
const p = await open(browser, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない（viewport・ピンチ・Ctrl+ホイール・Ctrl+プラス）', async () => {
  const r = await p.evaluate(() => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    const k = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(k)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, key: k.defaultPrevented, ta: getComputedStyle(document.documentElement).touchAction, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.key && r.ta === 'manipulation' && r.us === 'none', JSON.stringify(r))
})
await t('OGP 一式と noindex がある', async () => {
  const r = await p.evaluate(() => ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(k => !!document.querySelector(`meta[property="${k}"]`)).concat(!!document.querySelector('meta[name="twitter:card"]'), /noindex/.test(document.querySelector('meta[name=robots]')?.content || '')))
  expect(r.every(Boolean), JSON.stringify(r))
})
await t('タイトル: ほこりをかぶった大仏さま（0%）', async () => {
  const r = await p.evaluate(() => ({ state: dbo.state, pct: dbo.pct(), title: document.getElementById('tTitle').textContent }))
  expect(r.state === 'title' && r.pct === 0 && r.title === '大仏さまのお掃除バイト', JSON.stringify(r))
})
await t('遊び方が開いて閉じる（事実の一言・東大寺と関係ない旨）', async () => {
  await p.tap('#bHow'); await p.waitForTimeout(200)
  const r = await p.evaluate(() => ({ open: !document.getElementById('vHow').hidden, fact: document.getElementById('hFact').textContent, note: document.getElementById('hNote').textContent }))
  await p.screenshot({ path: ROOT + '/shots/how.png' })
  await p.tap('#bHowClose'); await p.waitForTimeout(150)
  const closed = await p.evaluate(() => document.getElementById('vHow').hidden)
  expect(r.open && closed && /8月7日/.test(r.fact) && /170人/.test(r.fact) && /関係ありません/.test(r.note) && /想像/.test(r.note), JSON.stringify(r))
})
await p.tap('#bStart'); await p.waitForFunction(() => dbo.state === 'play', null, { timeout: 5000 })
await t('始めると上（螺髪）から始まり、言語ボタンは隠れる', async () => {
  const r = await p.evaluate(() => ({ cy: Math.round(dbo.cam.y), langVisible: !!document.getElementById('bLang').offsetParent }))
  expect(r.cy < 500 && !r.langVisible, JSON.stringify(r)); return r
})
await t('本物の指でなぞると、なぞった所のほこりが落ちる', async () => {
  const probe = () => p.evaluate(() => { const [x, y] = dbo.s2w(195, 330); const S = dbo.S, i = Math.floor(y / 4) * S.GW + Math.floor(x / 4); return { t: dbo.C.t[i], pct: dbo.pct(), part: S.part[i], cloth: (Snd.played.cloth || 0), particles: dbo.C.P.n } })
  const before = await probe()
  await fingerDrag(p, zigPts(195, 330, 160, 90, 6, 10), 20)
  await p.waitForTimeout(300)
  const after = await probe()
  await p.screenshot({ path: ROOT + '/shots/wipe.png' })
  expect(before.part > 0 && after.t < before.t * 0.5 && after.pct > before.pct && after.cloth > 0 && after.particles > 0, JSON.stringify({ before, after }))
  return { t: [+before.t.toFixed(2), +after.t.toFixed(2)], pct: +after.pct.toFixed(2) }
})
await t('指の案内は、なぞったら消える（次は移動の案内だけ）', async () => { const r = await p.evaluate(() => { const e = document.getElementById('tut'); return { hidden: e.hidden, text: e.textContent } }); expect(r.hidden || r.text === 'ここを押して移動' || r.text === '黒いすすは 水かブラシで', JSON.stringify(r)); return r })
await t('右上の小さな大仏さまを本物の指で押すと、ゴンドラがそこへ動く', async () => {
  const [x, y] = await p.evaluate(() => dbo.mmXY(500, 1250))
  await p.touchscreen.tap(x, y); await p.waitForTimeout(2500)
  const r = await p.evaluate(() => ({ y: Math.round(dbo.cam.y), ty: Math.round(dbo.cam.ty) }))
  expect(r.y > 900 && Math.abs(r.y - r.ty) < 20, JSON.stringify(r)); return r
})
await t('払ったほこりは下に落ちて積もる（上の部位を払うと膝が汚れる）', async () => {
  const r = await p.evaluate(() => { const C = dbo.Core(dbo.S, 5); C.quiet = true; const lap0 = C.pCur[11]; for (let k = 0; k < 40; k++) { C.wipe(380, 380 + k * 6, 620, 380 + k * 6, 0.25) } for (let k = 0; k < 400; k++) C.update(1 / 60); return { lap0: Math.round(lap0), lap1: Math.round(C.pCur[11]), dep: Math.round(C.deposited) } })
  expect(r.dep > 0 && r.lap1 > r.lap0, JSON.stringify(r)); return r
})
await t('一気に払うとむせる（ゆっくりならむせない）', async () => {
  const r = await p.evaluate(() => {
    const fast = dbo.Core(dbo.S, 9); fast.quiet = true
    for (let k = 0; k < 120; k++) { const y = 700 + (k % 20) * 10; fast.wipe(380, y, 620, y, 1 / 60); fast.update(1 / 60) }
    const slow = dbo.Core(dbo.S, 9); slow.quiet = true
    for (let k = 0; k < 120; k++) { const y = 700 + (k % 20) * 10; slow.wipe(480, y, 490, y, 1 / 60); slow.update(1 / 60) }
    return { fast: fast.coughs, slow: slow.coughs }
  })
  expect(r.fast >= 1 && r.slow === 0, JSON.stringify(r)); return r
})
await t('部位をほぼ払いきると、残りがまとめて落ちる', async () => {
  const r = await p.evaluate(() => { const C = dbo.Core(dbo.S, 3); C.quiet = true; for (let pass = 0; pass < 12 && !C.done.has(2); pass++) for (let y = 330; y < 650; y += 14) { C.wipe(330, y, 670, y, 0.5); C.update(1 / 60) } return { done: C.done.has(2), left: C.partLeft(2), mass: C.massLeft(2) } })
  expect(r.done && r.left === 0 && r.mass < 0.001, JSON.stringify(r)); return r
})
await t('道具のボタンを本物の指で押すと持ち替わる（高圧洗浄機）', async () => {
  const b = await p.evaluate(() => { const r = document.querySelector('#tools [data-tool=washer]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })
  await p.touchscreen.tap(b[0], b[1]); await p.waitForTimeout(150)
  const r = await p.evaluate(() => ({ on: document.querySelector('#tools button.on').dataset.tool }))
  expect(r.on === 'washer', JSON.stringify(r)); return r
})
await t('高圧洗浄機: 指を当てている間、すすが抜けて水が減り、濡れる', async () => {
  const r0 = await p.evaluate(() => { const C = dbo.C, S = dbo.S; let best = -1; for (let i = 0; i < C.s.length; i++) if (C.s[i] > 0.6 && C.t[i] < 0.1) { best = i; break } return best })
  // すすだけの所を作ってから当てる（ほこりは先に払った想定）
  const pt = await p.evaluate(() => { const C = dbo.C, S = dbo.S; const [x, y] = dbo.s2w(195, 400); const gx = Math.floor(x / 4), gy = Math.floor(y / 4); for (let yy = gy - 14; yy <= gy + 14; yy++) for (let xx = gx - 18; xx <= gx + 18; xx++) { const i = yy * S.GW + xx, d = Math.hypot((xx - gx) / 18, (yy - gy) / 14) + 0.18 * Math.sin(xx * 0.7) * Math.sin(yy * 0.9); if (S.part[i] && d < 1) C.setCell(i, 0, 1.0) } const i = gy * S.GW + gx; return { i, s: C.s[i], water: C.water, part: S.part[i] } })
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 400 }] })
  for (let k = 0; k < 25; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195 + (k % 2), y: 400 }] }); await p.waitForTimeout(30) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const r = await p.evaluate(i => ({ s: dbo.C.s[i], w: dbo.C.w[i], water: dbo.C.water, spray: Snd.played.splash || 0 }), pt.i)
  await p.screenshot({ path: ROOT + '/shots/washer.png' })
  expect(pt.part > 0 && r.s < 0.1 && r.w > 0.5 && r.water < pt.water && r.spray > 0, JSON.stringify({ pt, r })); return { s: [pt.s, +r.s.toFixed(2)], water: +r.water.toFixed(1) }
})
await t('乾いたほこりに水を当てると泥（すす）になって周りに広がる', async () => {
  const r = await p.evaluate(() => { const C = dbo.Core(dbo.S, 4); C.quiet = true; let s0 = 0; for (const v of C.s) s0 += v; for (let k = 0; k < 30; k++) C.use('washer', 480, 760, 520, 760, 1 / 30); let s1 = 0; for (const v of C.s) s1 += v; return { s0: Math.round(s0), s1: Math.round(s1), mud: Math.round(C.mud) } })
  expect(r.mud > 0, JSON.stringify(r)); return r
})
await t('でこぼこの部位のすすは、はたきよりブラシが早い', async () => {
  const r = await p.evaluate(() => { const run = tool => { const C = dbo.Core(dbo.S, 6); C.quiet = true; for (let i = 0; i < C.t.length; i++) if (dbo.S.part[i] === 1) C.setCell(i, 0, 1) ; for (let k = 0; k < 40; k++) { const y = 140 + (k % 10) * 20; C.use(tool, 400, y, 600, y, 0.3) } return C.massLeft(1) }; return { brush: +run('brush').toFixed(2), duster: +run('duster').toFixed(2) } })
  expect(r.brush < r.duster * 0.6, JSON.stringify(r)); return r
})
await t('濡れた所を布で拭くと、つやが出る', async () => {
  const r = await p.evaluate(() => { const C = dbo.Core(dbo.S, 7); C.quiet = true; for (let i = 0; i < C.t.length; i++) if (dbo.S.part[i] === 2) { C.setCell(i, 0, 0); C.w[i] = 1 } const before = C.shine(); for (let k = 0; k < 16; k++) { const y = 360 + k * 18; C.use('cloth', 360, y, 640, y, 0.3) } return { before: +before.toFixed(3), after: +C.shine().toFixed(3) } })
  expect(r.after > r.before + 0.02, JSON.stringify(r)); return r
})
await t('音: 鳴らす操作のあとも実際は無音（Chromium）', async () => { const r = await p.evaluate(() => window.__muteOk()); expect(r, r) })
await p.evaluate(() => dbo.setTime(dbo.TIME))
await p.waitForFunction(() => dbo.state === 'result', null, { timeout: 9000 }); await p.waitForTimeout(900)
await t('結果: 割合・拭き残しの場所・仕上げた部位・もう一回・X', async () => {
  const r = await p.evaluate(() => ({ pct: document.getElementById('rPct').textContent, stats: document.getElementById('rStats').textContent, again: !!document.getElementById('bAgain').offsetParent, post: !!document.getElementById('bPost').offsetParent }))
  await p.screenshot({ path: ROOT + '/shots/result-ja.png' })
  expect(/%/.test(r.pct) && /拭き残し/.test(r.stats) && /仕上げた部位/.test(r.stats) && r.again && r.post, JSON.stringify(r)); return r
})
await t('結果の共有画像は給料明細（1080x1350）', async () => {
  const r = await p.evaluate(async () => { const b = await new Promise(res => { const k = setInterval(() => { if (window.__shareBlobReady) { clearInterval(k); res(window.__shareBlobReady) } }, 50); setTimeout(() => { clearInterval(k); res(null) }, 4000) }); if (!b) return null; const bm = await createImageBitmap(b); return [bm.width, bm.height, b.size] })
  expect(r && r[0] === 1080 && r[1] === 1350 && r[2] > 20000, JSON.stringify(r)); return r
})
await t('給料明細: 押すと大きく開いて、押すと閉じる', async () => {
  await p.tap('#rcv'); await p.waitForTimeout(300)
  const a = await p.evaluate(() => !document.getElementById('vSlip').hidden)
  await p.screenshot({ path: ROOT + '/shots/slip.png' })
  await p.tap('#vSlip'); await p.waitForTimeout(150)
  const b = await p.evaluate(() => document.getElementById('vSlip').hidden)
  expect(a && b, JSON.stringify({ a, b }))
})
await t('もう一回で新しい回が始まる（ほこりは元どおり・0%）', async () => {
  await p.tap('#bAgain'); await p.waitForFunction(() => dbo.state === 'play', null, { timeout: 5000 })
  const r = await p.evaluate(() => ({ pct: dbo.pct(), time: dbo.C.time < 1, coughs: dbo.C.coughs }))
  expect(r.pct === 0 && r.time && r.coughs === 0, JSON.stringify(r)); return r
})
await t('何もしないと最低の結果（0%・ほこりのまま・手取り0円・座り直さない）', async () => {
  await p.evaluate(() => dbo.setTime(dbo.TIME)); await p.waitForFunction(() => dbo.state === 'result', null, { timeout: 9000 }); await p.waitForTimeout(700)
  const r = await p.evaluate(() => ({ pct: document.getElementById('rPct').firstChild.textContent, rank: document.getElementById('rRank').textContent, net: document.getElementById('rNet').textContent, seated: dbo.seated }))
  expect(r.pct === '0' && r.rank === 'ほこりのまま' && /手取り0円/.test(r.net) && !r.seated, JSON.stringify(r)); return r
})
await t('きれいにできたら（63%以上）大仏さまが座り直し、結果と明細の写真も座り直した姿', async () => {
  await p.tap('#bAgain'); await p.waitForFunction(() => dbo.state === 'play', null, { timeout: 5000 })
  await p.evaluate(() => { dbo.forceClean([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); dbo.setTime(dbo.TIME) })
  let maxE = 0
  for (let k = 0; k < 40; k++) { await p.waitForTimeout(250); const e = await p.evaluate(() => dbo.seatE()); if (e != null) maxE = Math.max(maxE, e); if (k === 22) await p.screenshot({ path: ROOT + '/shots/seat-mid.png' }) }
  await p.waitForFunction(() => dbo.state === 'result', null, { timeout: 15000 }); await p.waitForTimeout(800)
  const r = await p.evaluate(() => ({ seated: dbo.seated, pct: document.getElementById('rPct').firstChild.textContent, stats: document.getElementById('rStats').textContent }))
  await p.screenshot({ path: ROOT + '/shots/seat-result.png' })
  expect(r.seated && maxE === 1 && +r.pct >= 63 && /座り直した/.test(r.stats), JSON.stringify({ r, maxE })); return { pct: r.pct, maxE }
})
await t('起動からここまでエラーなし（Chromium）', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await p.close()

const pe = await open(browser, {}, 'en-US')
await t('英語: タイトルと結果が英語', async () => {
  const a = await pe.evaluate(() => document.getElementById('tTitle').textContent)
  await pe.click('#bStart'); await pe.waitForFunction(() => dbo.state === 'play')
  await pe.evaluate(() => dbo.setTime(dbo.TIME)); await pe.waitForFunction(() => dbo.state === 'result', null, { timeout: 9000 }); await pe.waitForTimeout(700)
  const b = await pe.evaluate(() => ({ rank: document.getElementById('rRank').textContent, stats: document.getElementById('rStats').textContent, again: document.getElementById('bAgain').textContent, home: document.getElementById('tmHome')?.textContent }))
  await pe.screenshot({ path: ROOT + '/shots/result-en.png' })
  expect(a === 'Great Buddha Cleaning Job' && b.rank === 'Still dusty' && /Missed/.test(b.stats) && b.again === 'Play again' && !/[ぁ-ん]/.test(b.stats + b.home), JSON.stringify({ a, b })); return b
})
await pe.close()

for (const [w, h, name] of SIZES) {
  const mob = w < 800
  const q = await open(browser, { viewport: { width: w, height: h }, hasTouch: mob, isMobile: mob, deviceScaleFactor: mob ? 2 : 1 })
  const views = {}, ov = {}
  views.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-title.png` })
  ov.subBtn = await overlapPx(q, '#ttl p', '#bStart')
  await q.click('#bHow'); await q.waitForTimeout(150); views.how = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-how.png` }); await q.click('#bHowClose')
  await q.click('#bStart'); await q.waitForFunction(() => dbo.state === 'play'); await q.waitForTimeout(400)
  await q.evaluate(() => dbo.autoplay('switch', 2)); await q.waitForTimeout(5000)
  views.play = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-play.png` })
  ov.clockMm = await overlapPx(q, '#clock', '#mmWrap'); ov.muteMm = await overlapPx(q, '#bMuteP', '#mmWrap'); ov.clockMute = await overlapPx(q, '#clock', '#bMuteP')
  await q.evaluate(() => dbo.setTime(dbo.TIME)); await q.waitForFunction(() => dbo.state === 'result', null, { timeout: 9000 }); await q.waitForTimeout(900)
  views.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-result.png` })
  for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${name} ${w}x${h} ${v}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
  await t(`${name}: 部品が重ならない`, async () => { expect(Object.values(ov).every(v => v === 0), JSON.stringify(ov)) })
  await t(`${name}: はみ出し・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !q.errs.length, JSON.stringify(o) + q.errs.join('|')) })
  await q.close()
}
{
  const q = await open(browser, { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true })
  await q.goto(URL0 + '?inapp=x'); await q.waitForFunction(() => window.__dboReady); await q.waitForTimeout(400)
  const r1 = await q.evaluate(() => { const b = document.getElementById('bStart').getBoundingClientRect(); return Math.round(innerHeight - b.bottom) })
  await q.click('#bStart'); await q.waitForFunction(() => dbo.state === 'play')
  await q.evaluate(() => dbo.setTime(dbo.TIME)); await q.waitForFunction(() => dbo.state === 'result', null, { timeout: 9000 }); await q.waitForTimeout(900)
  const r2 = await q.evaluate(() => { const b = document.getElementById('bAgain').getBoundingClientRect(); return Math.round(innerHeight - b.bottom) })
  await q.screenshot({ path: `${ROOT}/shots/inapp-result.png` })
  await t('X のアプリの中: 下 52px にボタンが入らない', async () => { expect(r1 >= 52 && r2 >= 52, JSON.stringify({ r1, r2 })); return { r1, r2 } })
  await q.close()
}
await browser.close()

const wb = await webkit.launch(), wp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await t('WebKit: 2本指の touchmove を止める', async () => {
  const r = await wp.evaluate(() => { const e = new Event('touchmove', { cancelable: true, bubbles: true }); Object.defineProperty(e, 'touches', { value: [{}, {}] }); document.body.dispatchEvent(e); return e.defaultPrevented })
  expect(r, r)
})
await wp.tap('#bStart'); await wp.waitForFunction(() => dbo.state === 'play', null, { timeout: 5000 })
await t('WebKit: なぞるとほこりが落ちる', async () => {
  const before = await wp.evaluate(() => dbo.pct())
  await wp.evaluate(async () => {
    const cv = document.getElementById('cv'), id = 7
    const ev = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }))
    ev('pointerdown', 120, 300)
    for (let r = 0; r < 6; r++) for (let k = 0; k <= 10; k++) { ev('pointermove', 120 + (r % 2 ? 10 - k : k) * 16, 300 + r * 16); await new Promise(z => setTimeout(z, 16)) }
    ev('pointerup', 120, 400)
  })
  await wp.waitForTimeout(300)
  const after = await wp.evaluate(() => dbo.pct())
  await wp.screenshot({ path: ROOT + '/shots/webkit-wipe.png' })
  expect(after > before, JSON.stringify({ before, after })); return +after.toFixed(2)
})
await t('WebKit: 実際には無音', async () => { const r = await wp.evaluate(() => window.__muteOk()); expect(r, r) })
await t('WebKit: 結果まで通る', async () => {
  await wp.evaluate(() => dbo.setTime(dbo.TIME)); await wp.waitForFunction(() => dbo.state === 'result', null, { timeout: 9000 }); await wp.waitForTimeout(800)
  await wp.screenshot({ path: ROOT + '/shots/webkit-result.png' })
  const r = await wp.evaluate(() => !!document.getElementById('bAgain').offsetParent); expect(r, r)
})
await t('WebKit: エラーなし', async () => { expect(wp.errs.length === 0, wp.errs.join('|')) })
await wb.close()
server.kill()
console.log(results.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
