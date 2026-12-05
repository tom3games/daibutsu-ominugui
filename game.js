// 大仏さまのお身拭い 本体
'use strict'
;(function () {
  window.__jsUp = true
  const $ = id => document.getElementById(id)
  const T = window.TXT
  let L = 'ja'
  try { const s = localStorage.getItem('dbo_lang'); L = s || (/^ja/i.test(navigator.language || 'ja') ? 'ja' : 'en') } catch (e) {}
  const tx = () => T[L]
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} } }

  // ---------- 決まりの数字 ----------
  const TIME = 150            // 1回の秒数（2分30秒。時計は午前7時→9時）
  const SEAT_T = 63           // ここまできれいにすると、大仏さまが座り直す（使い分ける bot の上位2割ほどが届く所）
  const TOOLS = ['duster', 'washer', 'brush', 'cloth']
  // 道具ごとの大きさと、汚れごとの落ちやすさ（1回なぞった時）
  const TOOL = {
    duster: { r: 30, dust: 0.55, soot: 0.02 },
    washer: { r: 14 },                         // 水は時間で効く（当てている秒数）
    brush: { r: 18, dust: 0.25, soot: 0.32 },
    cloth: { r: 24, dust: 0.1, soot: 0.03 },
  }
  const ROUGH = new Set([1, 3, 7, 8, 12, 13])   // でこぼこの部位（螺髪・お耳・御手・蓮弁）
  const WASH = 24             // 高圧洗浄機: 当てた1秒で落ちる汚れ
  const WATER_USE = 3.5         // 高圧洗浄機: 1秒でタンクが減る％
  const MUD = 0.55            // 乾いたほこりに水を当てると、この割合が泥（黒い汚れ）になって周りに広がる
  const STREAK = 0.1          // 洗い流した汚れ水が下に垂れて筋になる割合
  const VMAX = 1100           // これより速く動かしても落ちる量は増えない
  const VCALM = 900           // これより速く振り回すと煙が増える
  const CLOUD_M = 0.0006      // 落とした量に対する煙
  const CLOUD_V = 0.0007      // 振り回しに対する煙
  const CLOUD_TAU = 1.25      // 煙が消える速さ（秒）
  const STUN = 1.3            // むせている間（秒）
  const DONE_T = 0.15         // 部位の汚れた面がこれ以下で「まとめて落ちる」
  const CLEAN_T = 0.08        // これより薄ければきれい（点は面積で数える）
  const DEP_P = 0.05          // 受け皿の上を通る時に積もる確率（1/60秒あたり）
  const MAXP = 2600

  // ---------- 遊びの計算（描画とは別。bot もこれを使う） ----------
  function Core(S, seed) {
    const { GW, GH, CELL } = S, N = GW * GH
    const part = S.part, ledge = S.ledge
    const r = Statue.rng(seed * 2654435761 + 17)
    const t = new Float32Array(N)   // 乾いたほこり
    const s = new Float32Array(N)   // すす（こびりついた黒い汚れ・泥）
    const w = new Float32Array(N)   // 濡れ
    const g = new Float32Array(N)   // つや（から拭き）
    const cells = []; for (let i = 0; i < N; i++) if (part[i]) cells.push(i)
    const blob = (n, r0, r1, a0, a1) => { const out = []; for (let k = 0; k < n; k++) { const i = cells[Math.floor(r() * cells.length)]; out.push([(i % GW + 0.5) * CELL, (Math.floor(i / GW) + 0.5) * CELL, r0 + r() * (r1 - r0), a0 + r() * (a1 - a0)]) } return out }
    const dBlobs = blob(5 + Math.floor(r() * 3), 45, 100, 0.9, 1.6), sBlobs = blob(7 + Math.floor(r() * 3), 45, 90, 0.8, 1.5)
    const ph = [r() * 6, r() * 6, r() * 6, r() * 6]
    for (const i of cells) {
      const x = (i % GW + 0.5) * CELL, y = (Math.floor(i / GW) + 0.5) * CELL, p = part[i]
      let v = 0.42 + 0.18 * Math.sin(x / 90 + ph[0]) * Math.sin(y / 120 + ph[1]) + 0.12 * Math.sin(x / 31 + y / 47 + ph[2])
      if (ledge[i]) v += 0.8
      if (p === 1) v += 0.35
      if (p === 12 || p === 13) v += 0.15
      for (const [bx, by, br, ba] of dBlobs) { const d = Math.hypot(x - bx, y - by); if (d < br) v += ba * Math.pow(1 - (d / br) ** 2, 1.4) }
      t[i] = Math.min(3.2, Math.max(0.25, v))
      // すす: でこぼこの溝にたまり、ところどころ塊になっている
      let q = ROUGH.has(p) ? Math.max(0, 0.9 * Math.sin(x / 23 + ph[3]) * Math.sin(y / 19 + ph[0]) + 0.05) : 0
      for (const [bx, by, br, ba] of sBlobs) { const d = Math.hypot(x - bx, y - by); if (d < br) q += ba * Math.pow(1 - (d / br) ** 2, 1.2) }
      s[i] = q > 0.12 ? Math.min(2.2, q) : 0
    }
    const pInit = new Float64Array(14), pCur = new Float64Array(14), pCells = Array.from({ length: 14 }, () => [])
    const pN = new Int32Array(14), pDirty = new Int32Array(14)
    const dirty = i => t[i] > CLEAN_T || s[i] > CLEAN_T
    for (const i of cells) { pInit[part[i]] += t[i] + s[i]; pCells[part[i]].push(i); pN[part[i]]++; if (dirty(i)) pDirty[part[i]]++ }
    pCur.set(pInit)
    let total0 = 0; for (let k = 1; k < 14; k++) total0 += pInit[k]
    const nCells = cells.length
    const P = { x: new Float32Array(MAXP), y: new Float32Array(MAXP), vx: new Float32Array(MAXP), vy: new Float32Array(MAXP), m: new Float32Array(MAXP), k: new Uint8Array(MAXP), life: new Float32Array(MAXP), sz: new Float32Array(MAXP), src: new Uint8Array(MAXP), n: 0 }
    const C = {
      S, t, s, w, g, pInit, pCur, pN, pDirty, total0, nCells, P, time: 0, cloud: 0, stun: 0, coughs: 0, done: new Set(), events: [], floorDust: 0, deposited: 0,
      water: 100, waterUsed: 0, mud: 0, wetAny: false,
      dirty: [GW, GH, -1, -1], dirtyG: false, rnd: r, quiet: false,
      pct() { let k2 = 0; for (let k = 1; k < 14; k++) k2 += pDirty[k]; return Math.max(0, Math.min(100, 100 * (1 - k2 / nCells))) },
      partLeft(k) { return pDirty[k] / pN[k] },
      massLeft(k) { return pCur[k] / pInit[k] },
      // つやの出た面（から拭き）の割合
      shine() { let n = 0; for (const i of cells) if (g[i] >= 0.5 && !dirty(i)) n++; return n / nCells },
      isDirty: dirty,
    }
    function mark(gx, gy) { const d = C.dirty; if (gx < d[0]) d[0] = gx; if (gy < d[1]) d[1] = gy; if (gx > d[2]) d[2] = gx; if (gy > d[3]) d[3] = gy }
    // 汚れを書き換える（数え直しつき）
    function setCell(i, nt, ns) {
      const p = part[i], was = dirty(i)
      if (ns !== s[i]) C.sootDirty = true
      pCur[p] += (nt - t[i]) + (ns - s[i]); t[i] = nt; s[i] = ns
      const now = dirty(i); if (was !== now) pDirty[p] += now ? 1 : -1
      mark(i % GW, (i / GW) | 0)
    }
    C.setCell = setCell
    function spawn(k, x, y, vx, vy, m, life, sz, src) {
      if (P.n >= MAXP) { if (k !== 0) return; for (let j = 0; j < P.n; j++) if (P.k[j] !== 0) { put(j); return } ; return }
      put(P.n++)
      function put(j) { P.x[j] = x; P.y[j] = y; P.vx[j] = vx; P.vy[j] = vy; P.m[j] = m; P.k[j] = k; P.life[j] = life; P.sz[j] = sz; P.src[j] = src || 0 }
    }
    C.spawn = spawn
    // 道具を当てる（a→b）。dt はこの動きにかかった秒。戻り値は落とした量
    C.use = function (tool, ax, ay, bx, by, dt) {
      if (dt <= 0) return 0
      if (tool === 'washer') return wash(ax, ay, bx, by, dt)
      if (C.stun > 0 && tool !== 'cloth') return 0
      const T0 = TOOL[tool], R = T0.r, R2 = R * R
      const len = Math.hypot(bx - ax, by - ay); if (len < 0.3) return 0
      const eff = Math.min(1, VMAX * dt / len)
      const steps = Math.max(1, Math.ceil(len / 3)), seg = len / steps, fr = seg / R * eff
      let removed = 0, mx = 0, my = 0, srcPart = 0
      for (let st = 1; st <= steps; st++) {
        const px = ax + (bx - ax) * st / steps, py = ay + (by - ay) * st / steps
        const gx0 = Math.max(0, Math.floor((px - R) / CELL)), gx1 = Math.min(GW - 1, Math.floor((px + R) / CELL))
        const gy0 = Math.max(0, Math.floor((py - R) / CELL)), gy1 = Math.min(GH - 1, Math.floor((py + R) / CELL))
        for (let gy = gy0; gy <= gy1; gy++) {
          const cy = (gy + 0.5) * CELL - py, row = gy * GW
          for (let gx = gx0; gx <= gx1; gx++) {
            const i = row + gx, p = part[i]; if (!p) continue
            const cx = (gx + 0.5) * CELL - px, d2 = cx * cx + cy * cy; if (d2 > R2) continue
            const fall = 1 - d2 / R2, rough = ROUGH.has(p)
            if (tool === 'cloth') {
              // から拭き: 汚れはほとんど落ちない。きれいな所につやが出る（濡れていると一段上）
              if (!dirty(i)) { const add = fr * fall * (0.08 + 2.2 * w[i]); if (add > 0) { g[i] = Math.min(1, g[i] + add); w[i] = Math.max(0, w[i] - fr * fall * 0.7); C.dirtyG = true; C.glossAny = true } }
            }
            if (t[i] <= 0 && s[i] <= 0) continue
            let kd = T0.dust * fr * fall, ks = T0.soot * fr * fall
            if (tool === 'duster' && rough) kd *= 0.5
            if (tool === 'brush' && rough) { kd *= 1.8; ks *= 1.8 }
            if (tool === 'cloth' && rough) { kd *= 0.6; ks *= 0.6 }
            let nt = t[i] - kd; if (nt < 0.03) nt = 0
            let ns = s[i] - ks; if (ns < 0.03) ns = 0
            const dr = (t[i] - nt) + (s[i] - ns); if (dr <= 0) continue
            setCell(i, nt, ns); removed += dr; mx += (gx + 0.5) * CELL * dr; my += (gy + 0.5) * CELL * dr; srcPart = p
            if (!dirty(i) && !C.quiet && r() < 0.012) spawn(2, (gx + 0.5) * CELL, (gy + 0.5) * CELL, 0, 0, 0, 0.5 + r() * 0.4, 3 + r() * 5, 0)
          }
        }
      }
      if (removed > 0) {
        mx /= removed; my /= removed
        const n = Math.min(10, Math.ceil(removed * 1.4)), m = removed / n
        for (let k = 0; k < n; k++) spawn(0, mx + (r() - 0.5) * R * 1.2, my + (r() - 0.5) * R, (bx - ax) / Math.max(dt, 0.016) * 0.05 + (r() - 0.5) * 40, -10 + r() * 30, m, 9, 2 + r() * 2.5, srcPart)
        if (!C.quiet) for (let k = 0; k < Math.min(14, removed * 3); k++) spawn(1, mx + (r() - 0.5) * R * 1.6, my + (r() - 0.5) * R * 1.2, (r() - 0.5) * 70, -30 + r() * 40, 0, 2 + r() * 2.5, 1 + r() * 2.2, 0)
      }
      if (tool === 'duster') C.cloud += removed * CLOUD_M + Math.max(0, len / dt - VCALM) * dt * CLOUD_V
      if (tool === 'brush') C.cloud += removed * CLOUD_M * 0.4
      return removed
    }
    C.wipe = (ax, ay, bx, by, dt) => C.use('duster', ax, ay, bx, by, dt)
    // 高圧洗浄機: 当てている時間で効く。すすはくっきり抜ける。乾いたほこりは泥になって周りに広がる。汚れ水は下へ垂れて筋になる
    function wash(ax, ay, bx, by, dt) {
      if (C.water <= 0) return 0
      const use = Math.min(C.water, WATER_USE * dt); C.water -= use; C.waterUsed += use
      const R = TOOL.washer.r, R2 = R * R, len = Math.hypot(bx - ax, by - ay)
      const steps = Math.max(1, Math.ceil(len / 3)), ex = WASH * dt / steps * (use / (WATER_USE * dt))
      let removed = 0, mud = 0, mx = 0, my = 0, n = 0
      for (let st = 1; st <= steps; st++) {
        const px = ax + (bx - ax) * st / steps, py = ay + (by - ay) * st / steps
        const gx0 = Math.max(0, Math.floor((px - R) / CELL)), gx1 = Math.min(GW - 1, Math.floor((px + R) / CELL))
        const gy0 = Math.max(0, Math.floor((py - R) / CELL)), gy1 = Math.min(GH - 1, Math.floor((py + R) / CELL))
        for (let gy = gy0; gy <= gy1; gy++) {
          const cy = (gy + 0.5) * CELL - py, row = gy * GW
          for (let gx = gx0; gx <= gx1; gx++) {
            const i = row + gx; if (!part[i]) continue
            const cx = (gx + 0.5) * CELL - px, d2 = cx * cx + cy * cy; if (d2 > R2) continue
            const f = ex * (1 - 0.5 * d2 / R2)
            w[i] = 1; C.dirtyG = true; C.wetAny = true
            if (t[i] <= 0 && s[i] <= 0) continue
            let nt = t[i] - f * 0.9; if (nt < 0.03) nt = 0
            let ns = s[i] - f; if (ns < 0.03) ns = 0
            mud += (t[i] - nt) * MUD; removed += (s[i] - ns) + (t[i] - nt)
            setCell(i, nt, ns)
          }
        }
        mx += px; my += py; n++
      }
      mx /= n; my /= n
      // 泥: 水の当たった縁の外に広がる
      if (mud > 0.001) {
        C.mud += mud
        const k = 10, each = mud / k
        for (let q = 0; q < k; q++) {
          const a = r() * Math.PI * 2, d = R + 4 + r() * 18, x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d * 0.7 + 6
          const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL); if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue
          for (const o of [0, 1, -1, GW]) { const i = gy * GW + gx + o; if (i >= 0 && i < N && part[i]) setCell(i, t[i], Math.min(2.4, s[i] + each * 0.25 * 3)) }
        }
      }
      // 汚れ水が下に垂れる（上から洗わないと、洗った所に筋が残る）
      if (removed > 0.01) {
        const gx = Math.floor((mx + (r() - 0.5) * R * 1.6) / CELL), gy0 = Math.floor((my + R) / CELL)
        let left = removed * STREAK
        for (let k = 0; k < 40 && left > 0.002; k++) {
          const gy = gy0 + k; if (gy >= GH || gx < 0 || gx >= GW) break
          const i = gy * GW + gx; if (!part[i]) continue
          const a = left * 0.08; left -= a; setCell(i, t[i], Math.min(2.4, s[i] + a * 2)); w[i] = Math.max(w[i], 0.7)
        }
      }
      if (!C.quiet) {
        for (let q = 0; q < 5; q++) spawn(3, mx + (r() - 0.5) * 10, my + (r() - 0.5) * 10, (r() - 0.5) * 360, -60 - r() * 220, 0, 0.35 + r() * 0.3, 1 + r() * 1.8, 0)
        if (r() < 0.5) spawn(4, mx + (r() - 0.5) * R * 2, my + R * 0.6, (r() - 0.5) * 6, 30 + r() * 30, 0, 1.6 + r() * 1.4, 1.6 + r() * 1.4, 0)
      }
      return removed
    }
    function deposit(i, m, src) {
      for (const [o, f] of [[0, 0.5], [-1, 0.25], [1, 0.25]]) {
        const j = i + o; if (j < 0 || j >= N || !part[j] || part[j] === src) continue
        const a = m * f * 0.6; setCell(j, Math.min(3.4, t[j] + a), s[j]); C.deposited += a
      }
    }
    function completePart(k) {
      C.done.add(k); C.events.push(['part', k])
      const acc = new Map()
      for (const i of pCells[k]) { if (t[i] <= 0 && s[i] <= 0) continue; const key = Math.floor((i % GW) / 3) + ',' + Math.floor(Math.floor(i / GW) / 3); const a = acc.get(key) || [0, 0, 0]; a[0] += t[i]; a[1] += i % GW; a[2] += Math.floor(i / GW); a.n = (a.n || 0) + 1; acc.set(key, a); setCell(i, 0, 0) }
      for (const a of acc.values()) {
        const x = (a[1] / a.n + 0.5) * CELL, y = (a[2] / a.n + 0.5) * CELL
        if (a[0] > 0) spawn(0, x, y, (r() - 0.5) * 30, r() * 20, a[0], 9, 2.5 + r() * 3, k)
        if (!C.quiet && r() < 0.7) spawn(1, x + (r() - 0.5) * 10, y, (r() - 0.5) * 50, r() * 30, 0, 2.5 + r() * 2, 1.5 + r() * 3, 0)
      }
      pCur[k] = Math.max(0, pCur[k])
    }
    let dryT = 0
    C.update = function (dt) {
      C.time += dt
      if (C.stun > 0) C.stun = Math.max(0, C.stun - dt)
      C.cloud *= Math.exp(-dt / CLOUD_TAU)
      if (C.cloud > 1 && C.stun <= 0) { C.stun = STUN; C.cloud = 0.3; C.coughs++; C.events.push(['cough']) }
      // 濡れは30秒ほどで乾く
      dryT += dt
      if (dryT > 0.25 && C.wetAny) { let any = false; for (const i of cells) if (w[i] > 0) { w[i] = Math.max(0, w[i] - dryT / 30); any = true } C.wetAny = any; C.dirtyG = true; dryT = 0 }
      const pd = 1 - Math.pow(1 - DEP_P, dt * 60), pd1 = 1 - Math.pow(1 - DEP_P * 0.035, dt * 60)
      for (let j = 0; j < P.n; j++) {
        const k = P.k[j]
        if (k === 2) { P.life[j] -= dt; if (P.life[j] <= 0) { kill(j); j-- } continue }
        const grav = k === 0 ? 260 : k === 3 ? 900 : 60, cap = k === 0 ? 190 + P.sz[j] * 10 : k === 3 ? 700 : k === 4 ? 70 : 55
        P.vy[j] = Math.min(P.vy[j] + grav * dt, cap)
        P.vx[j] *= 1 - 1.6 * dt
        P.x[j] += P.vx[j] * dt; P.y[j] += P.vy[j] * dt; P.life[j] -= dt
        if (k === 0) {
          const gx = Math.floor(P.x[j] / CELL), gy = Math.floor(P.y[j] / CELL)
          if (gx >= 0 && gx < GW && gy >= 0 && gy < GH) { const i = gy * GW + gx; const lg = ledge[i]; if (lg && part[i] !== P.src[j] && r() < (lg === 2 ? pd : pd1)) { deposit(i, P.m[j], P.src[j]); kill(j); j--; continue } }
          if (P.y[j] > 1462) { C.floorDust += P.m[j]; kill(j); j--; continue }
        } else if (P.life[j] <= 0 || P.y[j] > 1470) { kill(j); j--; continue }
      }
      for (let k = 1; k < 14; k++) if (!C.done.has(k) && pDirty[k] <= pN[k] * DONE_T) completePart(k)
    }
    function kill(j) { const n = --P.n; if (j === n) return; P.x[j] = P.x[n]; P.y[j] = P.y[n]; P.vx[j] = P.vx[n]; P.vy[j] = P.vy[n]; P.m[j] = P.m[n]; P.k[j] = P.k[n]; P.life[j] = P.life[n]; P.sz[j] = P.sz[n]; P.src[j] = P.src[n] }
    return C
  }

  // ---------- 人の速さの bot（考え方ごと） ----------
  // 指の速さ 600 単位/秒（高圧洗浄機はじっくり 300）。指を離す間・狙いのずれ・移動の判断の遅れも入れる
  const ORDER = [1, 2, 3, 5, 6, 4, 7, 9, 10, 8, 11, 12, 13]
  let PB = null
  function partBoxes(S) {
    if (PB) return PB; PB = []
    for (let k = 1; k < 14; k++) { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < S.part.length; i++) if (S.part[i] === k) { const x = (i % S.GW) * S.CELL, y = Math.floor(i / S.GW) * S.CELL; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y } PB[k] = [x0, y0, x1 + S.CELL, y1 + S.CELL] }
    return PB
  }
  function Bot(type, C, seed, view) {
    partBoxes(C.S)
    const r = Statue.rng(seed * 7919 + 3), S = C.S, { GW, CELL } = S
    let queue = [], wait = 0.5, navTo = null, toolTo = null
    const vw = view.w, vh = view.h
    function clampView(x, y) { return [Math.max(Math.min(vw / 2 + 40, 500), Math.min(Math.max(1000 - vw / 2 - 40, 500), x)), Math.max(vh / 2 + 40, Math.min(1490 - vh / 2, y))] }
    function zig(x0, y0, x1, y1, gap) {
      const pts = []; let dir = r() < 0.5
      for (let y = y0; y <= y1; y += gap) { const a = dir ? x0 : x1, b = dir ? x1 : x0; pts.push([a + (r() - 0.5) * 24, y + (r() - 0.5) * 24]); pts.push([b + (r() - 0.5) * 24, y + (r() - 0.5) * 24]); dir = !dir }
      return pts
    }
    // 道具ごとに狙う汚れ
    const want = {
      duster: i => C.t[i] > CLEAN_T ? 1 / (0.35 + C.t[i]) : 0,
      brush: i => (C.s[i] > CLEAN_T || C.t[i] > CLEAN_T) ? 1 : 0,
      washer: i => C.s[i] > CLEAN_T && C.t[i] <= CLEAN_T ? 1 : 0,
    }
    const B = {
      type, oi: 0, tool: type === 'washerOnly' ? 'washer' : type === 'brushOnly' ? 'brush' : 'duster',
      // dusterOnly: はたきだけ（ほこりだけを狙う。すすは落とせない）
      step(dt, cam) {
        if (type === 'none') return null
        if (wait > 0) { wait -= dt; return null }
        if (toolTo) { const t2 = toolTo; toolTo = null; B.tool = t2; B.finger = null; queue = []; wait = 0.4 + r() * 0.3; return { tool: t2 } }
        if (navTo) { const n = navTo; navTo = null; return { nav: n } }
        if (!queue.length) plan(cam)
        if (!queue.length) { wait = 0.3; return null }
        const cur = queue[0]
        if (cur.lift) { queue.shift(); wait = 0.12 + r() * 0.18; B.finger = null; return null }
        if (!B.finger) { B.finger = cur.slice(); queue.shift(); return null }
        const sp = B.tool === "washer" ? 380 : 600
        const dx = cur[0] - B.finger[0], dy = cur[1] - B.finger[1], d = Math.hypot(dx, dy), st = sp * dt
        const from = B.finger.slice()
        if (d <= st) { B.finger = cur.slice(); queue.shift() } else { B.finger[0] += dx / d * st; B.finger[1] += dy / d * st }
        return { from, to: B.finger.slice(), tool: B.tool }
      },
    }
    // その部位で、今の道具が狙う汚れの一番多い 120 の窓
    function bestWindow(k, fn) {
      let best = 0, wx = 0, wy = 0; const bb = PB[k]
      for (let y = bb[1] - 40; y <= bb[3] - 40; y += 30) for (let x = bb[0] - 40; x <= bb[2] - 40; x += 30) {
        let m = 0
        for (let gy = Math.max(0, Math.floor(y / CELL)); gy < Math.min(S.GH, Math.floor((y + 120) / CELL)); gy += 2) for (let gx = Math.max(0, Math.floor(x / CELL)); gx < Math.min(GW, Math.floor((x + 120) / CELL)); gx += 2) { const i = gy * GW + gx; if (S.part[i] === k) m += fn(i) }
        if (m > best) { best = m; wx = x; wy = y }
      }
      return [best, wx, wy]
    }
    function partCount(k, fn) { let n = 0; for (let i = 0; i < S.part.length; i += 3) if (S.part[i] === k && fn(i)) n++; return n * 3 / C.pN[k] }
    function plan(cam) {
      const x0 = cam.x - vw / 2 + 14, x1 = cam.x + vw / 2 - 14, y0 = cam.y - vh / 2 + 70, y1 = cam.y + vh / 2 - 150
      if (type === 'topRandom') {
        const stops = []
        for (const y of [380, 660, 940, 1220]) for (const x of [330, 670]) stops.push(clampView(x, y))
        if (B.stopUntil == null || C.time > B.stopUntil) { const s2 = stops[Math.min(B.si || 0, stops.length - 1)]; B.si = ((B.si || 0) + 1) % stops.length; B.stopUntil = C.time + TIME / stops.length; navTo = s2; wait = 0.5 + r() * 0.4; return }
        const pts = []; for (let k = 0; k < 4; k++) pts.push([x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)])
        queue = pts; queue.push({ lift: 1 }); return
      }
      // 部位を上から順に。使い分ける型は、乾いたほこりをはたき→残ったすすを洗浄機（でこぼこはブラシ）
      if (B.tool === 'duster' && C.cloud > 0.62) { wait = 0.45 + r() * 0.3; return }
      while (B.oi < ORDER.length && (C.done.has(ORDER[B.oi]) || C.partLeft(ORDER[B.oi]) < 0.02)) { B.oi++; B.phase = 0 }
      if (B.oi >= ORDER.length) { B.oi = 0; wait = 0.3; return }
      const k = ORDER[B.oi]
      // 読む型: 1つの部位に長くかかったら後回しにする（最後に戻ってくる）
      if (type === 'switch') { if (B.pk !== k) { B.pk = k; B.pStart = C.time } else if (C.time - B.pStart > 11 + C.pN[k] / 900) { B.oi++; B.pk = null; return } }
      let tool = B.tool
      if (type === 'switch') {
        const dustLeft = partCount(k, i => C.t[i] > CLEAN_T)
        if (dustLeft > 0.16) tool = 'duster'
        else tool = ROUGH.has(k) || C.water < 6 ? 'brush' : 'washer'
        if (tool !== B.tool) { toolTo = tool; return }
      }
      const fn = type === 'switch' || type === 'dusterOnly' ? want[tool] : (i => C.isDirty(i) ? 1 / (0.35 + C.t[i] + C.s[i]) : 0)
      const [best, wx, wy] = bestWindow(k, fn)
      if (best <= 3 || (tool === 'washer' && C.water <= 0)) { if (type === 'switch' && tool === 'duster') { toolTo = ROUGH.has(k) || C.water < 6 ? 'brush' : 'washer'; return } B.oi++; return }
      const mx = wx + 60, my = wy + 60
      const key = k + ':' + tool + ':' + Math.round(mx / 60) + ':' + Math.round(my / 60)
      if ((mx < x0 + 30 || mx > x1 - 30 || my < y0 + 30 || my > y1 - 30) && B.navFor !== key) { B.navFor = key; navTo = clampView(mx, my + 40); wait = 0.5 + r() * 0.4; return }
      const ax = Math.max(x0, Math.min(x1 - 120, wx)), ay = Math.max(y0 - 50, Math.min(y1 - 120, wy))
      queue = zig(ax, ay, ax + 120, ay + 120, tool === 'washer' ? 16 : 22); queue.push({ lift: 1 })
      B.tries = (B.tries || 0) + 1; if (B.tries > 40) { B.tries = 0; B.oi++ }
    }
    return B
  }

  // 頭の中だけで1回を回す（描画なし）
  function simulate(seed, type, view) {
    view = view || { w: 340, h: 736 }
    const C = Core(S, seed); C.quiet = true
    const bot = Bot(type, C, seed, view)
    const cam = { x: 500, y: view.h / 2 + 40, tx: 500, ty: view.h / 2 + 40 }
    const dt = 1 / 30
    let tool = bot.tool
    const tt = {}, pt = {}
    while (C.time < TIME) {
      const a = bot.step(dt, cam)
      if (a && a.nav) { cam.tx = a.nav[0]; cam.ty = a.nav[1] }
      if (a && a.tool) tool = a.tool
      if (a && a.from) { C.use(tool, a.from[0], a.from[1], a.to[0], a.to[1], dt); tt[tool] = (tt[tool] || 0) + dt }
      const kk = ORDER[bot.oi] || 0; pt[kk] = (pt[kk] || 0) + dt
      moveCam(cam, dt)
      C.update(dt)
    }
    for (let k = 0; k < 120; k++) C.update(dt)
    return { pct: Math.floor(C.pct()), coughs: C.coughs, parts: C.done.size, water: Math.round(C.waterUsed), mud: Math.round(C.mud), shine: +(C.shine() * 100).toFixed(1), tt, pt }
  }
  function moveCam(cam, dt) {
    for (const [a, b] of [['x', 'tx'], ['y', 'ty']]) { const d = cam[b] - cam[a], s = Math.min(Math.abs(d), (180 + 2.6 * Math.abs(d)) * dt); cam[a] += Math.sign(d) * s }
  }

  // ---------- 画面 ----------
  const cv = $('cv'), ctx = cv.getContext('2d')
  const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d')
  const mm = $('mm'), mctx = mm.getContext('2d')
  let S = null, TEX = 2, W = 0, H = 0, DPR = 1
  let maskA, maskB, mA, mB, mImgA, mImgB, partMasks = [], thumb
  let maskS, mS, mImgS, maskG, mG, mImgG, maskS2, mS2, sootUp = false
  let tool = 'duster', sprayOn = false, lastScrub = 0
  let C = null, state = 'load', seed = (Date.now() % 100000) | 0
  const cam = { x: 500, y: 760, z: 0.4, tx: 500, ty: 760 }
  let stateT = 0, paused = false, steps = 0
  let pointer = null, lastPt = null, navDown = false
  let toastT = 0, glints = [], shake = 0, tut = { stage: 0, t: 0 }, finale = null
  let hatakiTip = null, hatakiVel = [0, 0], mmFlash = 0

  let BOT = 0
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:var(--bot);pointer-events:none;visibility:hidden'; document.body.appendChild(probe)
  function resize() {
    BOT = probe.getBoundingClientRect().height || 0
    DPR = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer:coarse)').matches ? 1.6 : 2)
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR)
    tmp.width = cv.width; tmp.height = cv.height
  }
  function playZoom() { return Math.min(W / 340, H / 640) }
  function fitZoom() { return Math.min(W / 1060, (H - 40) / 1560) }
  function viewSize(z) { return { w: W / z, h: H / z } }
  function clampTarget(x, y, z) {
    const v = viewSize(z)
    const minx = Math.min(v.w / 2 + 40, 500), maxx = Math.max(1000 - v.w / 2 - 40, 500)
    return [Math.max(minx, Math.min(maxx, x)), Math.max(Math.min(v.h / 2 + 40, 760), Math.min(Math.max(1490 - v.h / 2, 760), y))]
  }

  // 世界の絵を画面に写す（はみ出す所は切る。Safari は絵の外を指すと何も描かない）
  function blit(c, img, sc, z, cx, cy, ox = 0, oy = 0, wo) {
    const vw = W / z, vh = H / z, wx0 = cx - vw / 2 - (wo ? wo[0] : 0), wy0 = cy - vh / 2 - (wo ? wo[1] : 0)
    let sx = wx0 * sc, sy = wy0 * sc, sw = vw * sc, sh = vh * sc, dx = 0, dy = 0, dw = W, dh = H
    const iw = img.width, ih = img.height
    if (sx < 0) { const f = -sx / sw; dx += dw * f; dw -= dw * f; sw += sx; sx = 0 }
    if (sy < 0) { const f = -sy / sh; dy += dh * f; dh -= dh * f; sh += sy; sy = 0 }
    if (sx + sw > iw) { const f = (sx + sw - iw) / sw; dw -= dw * f; sw = iw - sx }
    if (sy + sh > ih) { const f = (sy + sh - ih) / sh; dh -= dh * f; sh = ih - sy }
    if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return
    c.drawImage(img, sx, sy, sw, sh, dx + ox, dy + oy, dw, dh)
  }
  const w2s = (x, y) => [(x - cam.x) * cam.z + W / 2, (y - cam.y) * cam.z + H / 2]
  const s2w = (x, y) => [(x - W / 2) / cam.z + cam.x, (y - H / 2) / cam.z + cam.y]

  function buildMasks() {
    const { GW, GH } = S
    maskA = document.createElement('canvas'); maskA.width = GW; maskA.height = GH; mA = maskA.getContext('2d'); mImgA = mA.createImageData(GW, GH)
    maskB = document.createElement('canvas'); maskB.width = GW; maskB.height = GH; mB = maskB.getContext('2d'); mImgB = mB.createImageData(GW, GH)
    maskS = document.createElement('canvas'); maskS.width = GW; maskS.height = GH; mS = maskS.getContext('2d'); mImgS = mS.createImageData(GW, GH)
    // すすの網を2倍に引き伸ばした絵（2段で引き伸ばすと、網の目の段が見えない）
    maskS2 = document.createElement('canvas'); maskS2.width = GW * 2; maskS2.height = GH * 2; mS2 = maskS2.getContext('2d'); mS2.imageSmoothingEnabled = true; try { mS2.imageSmoothingQuality = 'high' } catch (e) {}
    maskG = document.createElement('canvas'); maskG.width = GW; maskG.height = GH; mG = maskG.getContext('2d'); mImgG = mG.createImageData(GW, GH)
    for (let k = 1; k < 14; k++) {
      const c = document.createElement('canvas'); c.width = GW; c.height = GH; const x = c.getContext('2d'), im = x.createImageData(GW, GH)
      let x0 = GW, y0 = GH, x1 = 0, y1 = 0
      for (let i = 0; i < S.part.length; i++) if (S.part[i] === k) { im.data[i * 4 + 3] = 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; const gx = i % GW, gy = (i / GW) | 0; if (gx < x0) x0 = gx; if (gx > x1) x1 = gx; if (gy < y0) y0 = gy; if (gy > y1) y1 = gy }
      x.putImageData(im, 0, 0); partMasks[k] = { c, b: [x0 * S.CELL, y0 * S.CELL, (x1 + 1) * S.CELL, (y1 + 1) * S.CELL] }
    }
    thumb = document.createElement('canvas'); thumb.width = 168; thumb.height = 252
    thumb.getContext('2d').drawImage(S.base, 0, 0, 168, 252)
  }
  let edgeNb = null
  function buildEdge() {
    const { GW, GH } = S, part = S.part; edgeNb = new Int32Array(GW * GH).fill(-1)
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const i = gy * GW + gx; if (part[i]) continue
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = gx + dx, y = gy + dy; if (x >= 0 && y >= 0 && x < GW && y < GH && part[y * GW + x]) { edgeNb[i] = y * GW + x; break } }
    }
  }
  function uploadMasks(full) {
    const { GW, GH } = S, t = C.t, d = C.dirty
    // 濡れとつや（乾いていくので、変わった時は全体を書き直す）
    if (C.dirtyG || full) {
      const G = mImgG.data, w = C.w, gg = C.g, part0 = S.part
      for (let i = 0; i < w.length; i++) { const j = part0[i] ? i : edgeNb[i]; G[i * 4 + 3] = j < 0 ? 0 : 255 * Math.min(1, Math.max(w[j] * 0.85, gg[j])) }
      mG.putImageData(mImgG, 0, 0); C.dirtyG = false
    }
    let x0 = d[0], y0 = d[1], x1 = d[2], y1 = d[3]
    if (full) { x0 = 0; y0 = 0; x1 = GW - 1; y1 = GH - 1 } else if (x1 >= x0) { x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(GW - 1, x1 + 1); y1 = Math.min(GH - 1, y1 + 1) }
    if (x1 < x0) return
    const A = mImgA.data, B = mImgB.data, SS = mImgS.data, part = S.part, so = C.s
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const i = gy * GW + gx
      // 像の外の縁は、隣の厚さを借りる（ほこりの絵が形で切ってあるので、輪郭がなめらかになる）
      let v = t[i], q = so[i]
      if (!part[i]) { const nb = edgeNb[i]; if (nb < 0) { A[i * 4 + 3] = 0; B[i * 4 + 3] = 0; SS[i * 4 + 3] = 0; continue } v = t[nb]; q = so[nb] }
      // すすは周り（3x3）と平均して境目をぼかす。網の目の角が見えないように
      { let sum = 0; for (let oy = -1; oy <= 1; oy++) { const yy = gy + oy; if (yy < 0 || yy >= GH) { sum += q * 3; continue } for (let ox = -1; ox <= 1; ox++) { const xx = gx + ox; if (xx < 0 || xx >= GW) { sum += q; continue } const j = yy * GW + xx; sum += part[j] ? so[j] : q } } const qa = sum / 9
        SS[i * 4 + 3] = qa <= 0.02 ? 0 : 255 * Math.pow(Math.min(1, qa / 0.7), 0.9) }
      // ほこりも周りと平均して縁をやわらかく（真ん中の重みを大きく）
      { let sum = v * 4, n = 4; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = gx + ox, yy = gy + oy; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) { sum += v; n++; continue } const j = yy * GW + xx; sum += part[j] ? t[j] : v; n++ } const va = sum / n
        A[i * 4 + 3] = va <= 0.01 ? 0 : 255 * Math.pow(Math.min(1, va / 0.36), 0.6) }
      B[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (v - 1.05) / 1.3))
    }
    mA.putImageData(mImgA, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1)
    mB.putImageData(mImgB, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1)
    mS.putImageData(mImgS, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1)
    if (C.sootDirty || full) { sootUp = true; C.sootDirty = false }
    d[0] = GW; d[1] = GH; d[2] = -1; d[3] = -1
  }

  // ---------- 描画 ----------
  function draw() {
    const c = ctx
    c.setTransform(DPR, 0, 0, DPR, 0, 0)
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 10 : 0, sy = shake > 0 ? (Math.random() - 0.5) * shake * 8 : 0
    // 天井（世界の上）
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#3e2818'); g.addColorStop(1, '#8a5f3c')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
    const [, topY] = w2s(0, 0)
    if (topY > 0) { c.fillStyle = 'rgba(30,18,10,0.5)'; for (let y = topY - 40; y > -40; y -= 46) c.fillRect(0, y, W, 12) }
    const ox = cam.x, oy = cam.y; cam.x -= sx / cam.z; cam.y -= sy / cam.z
    blit(c, S.hall, S.hallSc, cam.z, cam.x, cam.y, 0, 0, S.hallO)
    const se = seatE()
    if (se != null) drawSeated(c, se)
    else {
      blit(c, S.base, TEX, cam.z, cam.x, cam.y)
      drawSheen(c)
      // すす → ほこり（薄い層 → 厚い層） → 濡れとつや
      if (sootUp) { mS2.clearRect(0, 0, maskS2.width, maskS2.height); mS2.drawImage(maskS, 0, 0, maskS2.width, maskS2.height); sootUp = false }
      drawMasked(maskS2, 2 / S.CELL, S.soot, TEX / 2, 0.96)
      drawMasked(maskA, 1 / S.CELL, S.dust, TEX, 1)
      drawMasked(maskB, 1 / S.CELL, S.thick, TEX / 2, 0.8)
      drawGloss(c)
    }
    drawLight(c)
    drawParticles(c)
    drawGlints(c)
    drawFloorPeople(c)
    cam.x = ox; cam.y = oy
    if (state === 'play' || state === 'intro') drawGondola(c)
    if (finale) drawFinale(c)
    if (state === 'play' && tut.stage === 1) drawGhostFinger(c)
  }
  // ---------- 座り直す（きれいにできた時だけ） ----------
  let SEAT = null
  function ensureSeat() { if (!SEAT) SEAT = S.buildSeat(Math.max(0.5, Math.min(0.9, DPR * fitZoom() * 1.5))) }
  const SEAT_AT = 3.3, SEAT_DUR = 2.4
  // 座り直しの進み（0..1）。座り直さない時は null
  function seatE() {
    if (!finale || !finale.seat) return null
    const u = Math.max(0, Math.min(1, (finale.t - SEAT_AT) / SEAT_DUR))
    if (finale.t < SEAT_AT - 0.35) return null
    return u * u * (3 - 2 * u)
  }
  function drawSeated(c, e) {
    const L = SEAT, sc = L.sc, dy = -L.rise * e, z = cam.z
    blit(c, L.bg, sc, z, cam.x, cam.y)
    blit(c, L.back, sc, z, cam.x, cam.y, 0, 0, [0, dy])
    if (e < 1) { c.globalAlpha = 1 - e; blit(c, L.lap, sc, z, cam.x, cam.y); c.globalAlpha = 1 }
    if (e > 0) { c.globalAlpha = e; blit(c, L.lapS, sc, z, cam.x, cam.y); c.globalAlpha = 1 }
    blit(c, L.hand, sc, z, cam.x, cam.y, 0, 0, [L.handDx * e, dy])
    blit(c, L.front, sc, z, cam.x, cam.y, 0, 0, [0, dy])
    blit(c, L.pet, sc, z, cam.x, cam.y)
    // 座り直した後は、金の光が静かに残る
    if (e >= 1) { const [x, y] = w2s(500, 520), r = 620 * z, g = c.createRadialGradient(x, y, 10, x, y, r); g.addColorStop(0, 'rgba(255,226,160,0.08)'); g.addColorStop(1, 'rgba(255,226,160,0)'); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore() }
  }
  function seatComposite(w, h) {
    const cc = document.createElement('canvas'); cc.width = w; cc.height = h; const x = cc.getContext('2d'), L = SEAT, k = w / 1000
    x.drawImage(L.bg, 0, 0, w, h); x.drawImage(L.back, 0, -L.rise * k, w, h); x.drawImage(L.lapS, 0, 0, w, h); x.drawImage(L.hand, L.handDx * k, -L.rise * k, w, h); x.drawImage(L.front, 0, -L.rise * k, w, h); x.drawImage(L.pet, 0, 0, w, h)
    return cc
  }
  function drawMasked(mask, msc, tex, tsc, alpha) {
    const t = tctx
    t.setTransform(DPR, 0, 0, DPR, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H)
    t.imageSmoothingEnabled = true; t.imageSmoothingQuality = 'high'
    blit(t, mask, msc, cam.z, cam.x, cam.y)
    t.globalCompositeOperation = 'source-in'
    blit(t, tex, tsc, cam.z, cam.x, cam.y)
    ctx.globalAlpha = alpha; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(tmp, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 1
    // 揺れの分の移動は親の translate を使う
  }
  // 払った銅の照り: 画面に固定した光の帯が、ゴンドラが動くと像の上を滑る（金属の映り込み）
  function drawSheen(c) {
    if (state !== 'play' && state !== 'intro' && state !== 'finale') return
    const t = tctx
    t.setTransform(DPR, 0, 0, DPR, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H)
    blit(t, S.sil, 0.5, cam.z, cam.x, cam.y)
    t.globalCompositeOperation = 'source-in'
    // 画面に固定した光の帯（ゴンドラが動くと像の上を滑る）
    const ph = (cam.x * 0.9 + cam.y * 0.6) * cam.z
    const gr = t.createLinearGradient(-W * 0.2, 0, W * 1.2, H * 0.8)
    for (let k = 0; k < 3; k++) { const u = ((ph / (W * 1.6) + k / 3) % 1 + 1) % 1; gr.addColorStop(Math.max(0, u - 0.07), 'rgba(255,200,130,0)'); gr.addColorStop(u, 'rgba(255,214,150,0.38)'); gr.addColorStop(Math.min(1, u + 0.07), 'rgba(255,200,130,0)') }
    t.fillStyle = gr; t.fillRect(0, 0, W, H)
    // はたきの下は、払った銅が光る
    if (hatakiTip && state === 'play') {
      const [hx, hy] = hatakiTip, rr = 150 * Math.max(0.7, cam.z)
      const hg = t.createRadialGradient(hx, hy, 0, hx, hy, rr); hg.addColorStop(0, 'rgba(255,222,160,0.55)'); hg.addColorStop(1, 'rgba(255,222,160,0)')
      t.globalCompositeOperation = 'source-atop'; t.fillStyle = hg; t.fillRect(hx - rr, hy - rr, rr * 2, rr * 2)
    }
    // 汚れの残っている所は光らない
    t.globalCompositeOperation = 'destination-out'; blit(t, maskA, 1 / S.CELL, cam.z, cam.x, cam.y); blit(t, maskS, 1 / S.CELL, cam.z, cam.x, cam.y)
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.75; c.drawImage(tmp, 0, 0); c.restore()
  }
  // 濡れた所とつやの出た所: 一段暗く、白い照りが走る
  function drawGloss(c) {
    if (!C || (!C.wetAny && !C.glossAny)) return
    const t = tctx
    t.setTransform(DPR, 0, 0, DPR, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H)
    blit(t, maskG, 1 / S.CELL, cam.z, cam.x, cam.y)
    t.globalCompositeOperation = 'source-in'; t.fillStyle = 'rgba(16,10,6,0.28)'; t.fillRect(0, 0, W, H)
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(tmp, 0, 0); c.restore()
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H)
    blit(t, maskG, 1 / S.CELL, cam.z, cam.x, cam.y)
    t.globalCompositeOperation = 'source-in'
    const ph = (cam.x * 1.3 + cam.y * 0.4) * cam.z, gr = t.createLinearGradient(-W * 0.3, -H * 0.1, W * 1.3, H * 0.9)
    for (let k = 0; k < 5; k++) { const u = ((ph / (W * 1.4) + k / 5) % 1 + 1) % 1; gr.addColorStop(Math.max(0, u - 0.035), 'rgba(255,250,236,0.05)'); gr.addColorStop(u, 'rgba(255,250,236,0.75)'); gr.addColorStop(Math.min(1, u + 0.035), 'rgba(255,250,236,0.05)') }
    t.fillStyle = gr; t.fillRect(0, 0, W, H)
    t.globalCompositeOperation = 'destination-out'; blit(t, maskS, 1 / S.CELL, cam.z, cam.x, cam.y)
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55; c.drawImage(tmp, 0, 0); c.restore()
  }
  const DOT = (() => { const d = document.createElement('canvas'); d.width = d.height = 32; const x = d.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(236,228,212,1)'); g.addColorStop(0.45, 'rgba(214,204,186,0.75)'); g.addColorStop(1, 'rgba(214,204,186,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return d })()
  function drawLight(c) {
    // 朝の光（左上の窓から）。時間とともに少し傾きが変わる
    const k = C ? Math.min(1, C.time / TIME) : 0, now = performance.now() / 1000
    c.save(); c.globalCompositeOperation = 'lighter'
    for (const [bx, w0, w1, a] of [[-160, 90, 300, 0.06], [300, 120, 380, 0.045]]) {
      const shift = k * 120
      const p0 = w2s(bx + shift, -400), p1 = w2s(bx + shift + 900, 1500)
      const gw0 = w0 * cam.z, gw1 = w1 * cam.z
      const gr = c.createLinearGradient(p0[0], p0[1], p1[0], p1[1])
      const al = a * (0.85 + 0.15 * Math.sin(now * 0.7 + bx))
      gr.addColorStop(0, `rgba(255,236,190,${al})`); gr.addColorStop(1, `rgba(255,236,190,${al * 0.3})`)
      c.fillStyle = gr; c.beginPath(); c.moveTo(p0[0] - gw0, p0[1]); c.lineTo(p0[0] + gw0, p0[1]); c.lineTo(p1[0] + gw1, p1[1]); c.lineTo(p1[0] - gw1, p1[1]); c.closePath(); c.fill()
    }
    c.restore()
  }
  function drawParticles(c) {
    if (!C) return
    const P = C.P, z = cam.z
    c.save()
    for (let j = 0; j < P.n; j++) {
      const [x, y] = w2s(P.x[j], P.y[j]); if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue
      const k = P.k[j], s = P.sz[j] * Math.max(0.6, z)
      if (k === 3 || k === 4) {
        c.globalCompositeOperation = 'lighter'; c.fillStyle = k === 3 ? `rgba(220,236,255,${Math.min(0.8, P.life[j] * 2.4)})` : `rgba(200,220,240,${Math.min(0.55, P.life[j])})`
        if (k === 3) c.fillRect(x - s * 0.5, y - s * 0.5, s, s); else c.fillRect(x - s * 0.35, y - s * 1.4, s * 0.7, s * 2.8)
        c.globalCompositeOperation = 'source-over'
      } else if (k === 2) {
        const a = Math.min(1, P.life[j] * 2.5)
        c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,226,160,${a * 0.9})`
        c.fillRect(x - s, y - 0.6, s * 2, 1.2); c.fillRect(x - 0.6, y - s, 1.2, s * 2)
        c.fillStyle = `rgba(255,245,220,${a})`; c.fillRect(x - 1.2, y - 1.2, 2.4, 2.4)
        c.globalCompositeOperation = 'source-over'
      } else {
        c.globalAlpha = k === 0 ? 0.75 : Math.min(0.5, P.life[j] * 0.4)
        const d = s * 1.5; c.drawImage(DOT, x - d / 2, y - d / 2, d, d)
        c.globalAlpha = 1
      }
    }
    c.restore()
  }
  function drawGlints(c) {
    // 部位を仕上げた時、光の帯がその部位を斜めに走る
    for (let i = glints.length - 1; i >= 0; i--) {
      const gl = glints[i]; gl.t += 1 / 60
      if (gl.t > gl.dur) { glints.splice(i, 1); continue }
      const pm = gl.k ? partMasks[gl.k] : null, b = pm ? pm.b : [0, 0, 1000, 1500]
      const u = gl.t / gl.dur, [ax, ay] = w2s(b[0], b[1]), [bx, by] = w2s(b[2], b[3])
      const t = tctx
      t.setTransform(DPR, 0, 0, DPR, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H)
      if (pm) blit(t, pm.c, 1 / S.CELL, cam.z, cam.x, cam.y)
      else blit(t, S.sil, 0.5, cam.z, cam.x, cam.y)
      t.globalCompositeOperation = 'source-in'
      const cx = ax + (bx - ax) * (u * 1.6 - 0.3), cy = ay + (by - ay) * (u * 1.6 - 0.3), wdt = Math.max(60, (bx - ax) * 0.35)
      const gr = t.createLinearGradient(cx - wdt, cy - wdt * 0.6, cx + wdt, cy + wdt * 0.6)
      const a = gl.a * Math.sin(Math.PI * u)
      gr.addColorStop(0, 'rgba(255,220,150,0)'); gr.addColorStop(0.5, `rgba(255,236,190,${a})`); gr.addColorStop(1, 'rgba(255,220,150,0)')
      t.fillStyle = gr; t.fillRect(0, 0, W, H)
      // ほこりが残っている所は光らない
      t.globalCompositeOperation = 'destination-out'; blit(t, maskA, 1 / S.CELL, cam.z, cam.x, cam.y)
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'lighter'; c.drawImage(tmp, 0, 0); c.restore()
    }
  }
  function toScreenPath(p) { const m = new DOMMatrix([cam.z, 0, 0, cam.z, W / 2 - cam.x * cam.z, H / 2 - cam.y * cam.z]); const q = new Path2D(); q.addPath(p, m); return q }
  function drawFloorPeople(c) {
    // 床で掃く人（白い装束の後ろ姿。顔は描かない）
    // 遊んでいる間は出さない（手前のゴンドラの人と重なって二人に見える）
    if (state === 'play' || state === 'intro') return
    const [, fy] = w2s(0, 1462); if (fy > H + 40) return
    const now = performance.now() / 1000
    for (const [wx, ph] of [[150, 0], [430, 1.7], [820, 3.1]]) {
      const [x, y] = w2s(wx + Math.sin(now * 0.4 + ph) * 30, 1462), s = cam.z * 1.15
      person(c, x, y, s, Math.sin(now * 3 + ph) * 0.4, true)
    }
    // 床に落ちたほこり
    if (C && C.floorDust > 0) { const a = Math.min(0.5, C.floorDust / 4000); c.fillStyle = `rgba(220,210,190,${a})`; const [x0] = w2s(60, 0), [x1] = w2s(940, 0); c.fillRect(x0, fy - 3 * cam.z, x1 - x0, 5 * cam.z) }
  }
  // 人の後ろ姿（白装束）。x,y は足元。s は大きさ
  function person(c, x, y, s, swing, broom) {
    c.save(); c.translate(x, y); c.scale(s, s)
    c.fillStyle = 'rgba(40,26,16,0.25)'; c.beginPath(); c.ellipse(0, 0, 30, 6, 0, 0, 7); c.fill()
    if (broom) { c.strokeStyle = '#8a6a44'; c.lineWidth = 3; c.beginPath(); c.moveTo(-6, -70); c.lineTo(22 + swing * 30, -4); c.stroke(); c.fillStyle = '#c8b48a'; c.beginPath(); c.moveTo(14 + swing * 30, -8); c.lineTo(34 + swing * 30, -8); c.lineTo(38 + swing * 30, 0); c.lineTo(10 + swing * 30, 0); c.fill() }
    const gr = c.createLinearGradient(-24, 0, 24, 0); gr.addColorStop(0, '#1d283a'); gr.addColorStop(0.4, '#3d5373'); gr.addColorStop(1, '#172133')
    c.fillStyle = gr; c.beginPath(); c.moveTo(-15, 0); c.lineTo(-19, -40); c.lineTo(-26, -62 + swing * 6); c.quadraticCurveTo(-27, -92, -12, -98); c.lineTo(12, -98); c.quadraticCurveTo(27, -92, 26, -62 - swing * 6); c.lineTo(19, -40); c.lineTo(15, 0); c.closePath(); c.fill()
    c.strokeStyle = 'rgba(140,170,210,0.4)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-18, -42); c.lineTo(18, -42); c.stroke()
    c.fillStyle = '#2b2119'; c.beginPath(); c.ellipse(0, -110, 10, 12, 0, 0, 7); c.fill()
    c.restore()
  }
  function drawGondola(c) {
    // 手前のゴンドラ（画面の左下）。乗っている人は大仏さまの方を向いた後ろ姿
    const bot = BOT + toolbarH() + 6
    const drop = state === 'intro' ? (1 - Math.min(1, stateT / 1.6)) ** 2 * H * 0.6 : 0
    const bw = Math.min(150, W * 0.36), bh = bw * 0.34, bx = Math.max(10, W * 0.05), by = H - bot - bh - 10 - drop
    const t = performance.now() / 1000, sway = Math.sin(t * 1.1) * 2
    c.save(); c.translate(sway, 0)
    // 綱
    const rg = c.createLinearGradient(0, by * 0.35, 0, by); rg.addColorStop(0, 'rgba(60,42,28,0)'); rg.addColorStop(1, 'rgba(60,42,28,0.7)')
    c.strokeStyle = rg; c.lineWidth = 1.6
    c.beginPath(); c.moveTo(bx + 8, by * 0.35); c.lineTo(bx + 8, by + 4); c.moveTo(bx + bw - 8, by * 0.35); c.lineTo(bx + bw - 8, by + 4); c.stroke()
    // 人（腰から上）
    const coughing = C && C.stun > 0, trem = C && C.cloud > 0.7 ? Math.sin(t * 40) * 1.5 : 0
    const px = bx + bw * 0.42 + trem, py = by + 6, ps = bw / 150
    const tip = hatakiTip || [bx + bw * 0.95, by - bw * 0.9]
    const bend = coughing ? Math.sin(t * 18) * 4 + 10 : 0
    c.save(); c.translate(px, py + bend); c.scale(ps, ps)
    // 柄（道具ごと）。高圧洗浄機は先の手前で止め、そこから水が出る
    const shx = 14, shy = -78
    let tx = (tip[0] - px) / ps, ty = (tip[1] - py - bend) / ps
    const sx0 = shx - 6, sy0 = shy + 30, L0 = Math.hypot(tx - sx0, ty - sy0) || 1
    if (tool === 'washer') { const cut = Math.max(0, L0 - 70); tx = sx0 + (tx - sx0) * cut / L0; ty = sy0 + (ty - sy0) * cut / L0 }
    c.strokeStyle = tool === 'washer' ? '#3b4148' : '#a07a46'; c.lineWidth = tool === 'washer' ? 5.5 : 4.5; c.lineCap = 'round'
    c.beginPath(); c.moveTo(sx0, sy0); c.lineTo(tx, ty); c.stroke()
    c.strokeStyle = 'rgba(255,240,200,0.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(sx0 - 1, sy0 - 2); c.lineTo(tx - 1, ty - 1); c.stroke()
    if (tool === 'washer') { c.fillStyle = '#d8882a'; c.fillRect(sx0 + (tx - sx0) * 0.12 - 5, sy0 + (ty - sy0) * 0.12 - 5, 10, 10) }
    // 体（作業着の後ろ姿。顔は描かない）
    const gr = c.createLinearGradient(-40, 0, 40, 0); gr.addColorStop(0, '#1d283a'); gr.addColorStop(0.35, '#3d5373'); gr.addColorStop(0.7, '#30445f'); gr.addColorStop(1, '#172133')
    c.fillStyle = gr; c.beginPath(); c.moveTo(-32, 10); c.lineTo(-38, -40); c.quadraticCurveTo(-44, -84, -14, -94); c.quadraticCurveTo(0, -98, 14, -94); c.quadraticCurveTo(44, -84, 38, -40); c.lineTo(32, 10); c.closePath(); c.fill()
    // 衣のしわと帯
    c.strokeStyle = 'rgba(140,170,210,0.35)'; c.lineWidth = 1.6
    for (const [a, b, d] of [[-14, -86, -20], [10, -84, 16], [-24, -50, -28], [20, -46, 26]]) { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(d, b + 30, a + (d - a) * 0.3, b + 60); c.stroke() }
    c.fillStyle = 'rgba(12,18,28,0.6)'; c.fillRect(-36, -18, 72, 7)
    // 腕（竿へ）
    const ang = Math.atan2(ty - shy, tx - shx), ax = shx + Math.cos(ang) * 40, ay = shy + Math.sin(ang) * 40
    c.strokeStyle = '#33476a'; c.lineWidth = 13; c.beginPath(); c.moveTo(20, -80); c.lineTo(ax, ay); c.stroke()
    c.beginPath(); c.moveTo(-20, -80); c.lineTo(ax - 8, ay + 10); c.stroke()
    // 首に手ぬぐい・頭（後ろ）
    c.fillStyle = '#f1ece2'; c.beginPath(); c.ellipse(0, -96, 17, 5, 0, 0, 7); c.fill()
    const hg2 = c.createRadialGradient(-5, -118, 2, 0, -112, 18); hg2.addColorStop(0, '#4a3a2c'); hg2.addColorStop(1, '#1e1610')
    c.fillStyle = hg2; c.beginPath(); c.ellipse(0, -112, 15, 17, 0, 0, 7); c.fill()
    c.restore()
    // 道具の先
    drawToolHead(c, tip, [px + (sx0 + (tx - sx0)) * ps, py + bend + (sy0 + (ty - sy0)) * ps])
    // かご
    const wg = c.createLinearGradient(0, by, 0, by + bh); wg.addColorStop(0, '#8d623a'); wg.addColorStop(1, '#5a3a20')
    c.fillStyle = wg; c.fillRect(bx, by, bw, bh)
    c.fillStyle = 'rgba(255,220,170,0.35)'; c.fillRect(bx, by, bw, 3)
    c.strokeStyle = 'rgba(40,24,12,0.6)'; c.lineWidth = 1.5
    for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(bx, by + bh * i / 3); c.lineTo(bx + bw, by + bh * i / 3); c.stroke() }
    c.restore()
    // むせる煙
    if (C) {
      const a = Math.min(0.55, C.cloud * 0.45 + (C.stun > 0 ? 0.25 : 0))
      if (a > 0.02) {
        const hx = (hatakiTip || [px, py - 60])[0], hy = (hatakiTip || [px, py - 60])[1], rr = 70 + C.cloud * 90
        const hg = c.createRadialGradient(hx, hy, 4, hx, hy, rr); hg.addColorStop(0, `rgba(232,224,206,${a})`); hg.addColorStop(1, 'rgba(232,224,206,0)')
        c.fillStyle = hg; c.fillRect(hx - rr, hy - rr, rr * 2, rr * 2)
        if (C.stun > 0) { const rg = c.createRadialGradient(px, py - 70, 4, px, py - 70, 110); rg.addColorStop(0, 'rgba(232,224,206,0.6)'); rg.addColorStop(1, 'rgba(232,224,206,0)'); c.fillStyle = rg; c.fillRect(px - 110, py - 180, 220, 220) }
      }
    }
  }
  function drawToolHead(c, tip, from) {
    const [x, y] = tip, t = performance.now() / 1000
    if (tool === 'duster') return drawHataki(c, tip)
    if (tool === 'washer') {
      // 水の筋（出している間だけ）
      if (sprayOn) {
        const g2 = c.createLinearGradient(from[0], from[1], x, y); g2.addColorStop(0, 'rgba(235,245,255,0.95)'); g2.addColorStop(1, 'rgba(210,232,255,0.55)')
        c.strokeStyle = g2; c.lineCap = 'round'
        for (const [wdt, a] of [[7, 0.25], [3, 0.9]]) { c.globalAlpha = a; c.lineWidth = wdt; c.beginPath(); c.moveTo(from[0], from[1]); c.lineTo(x + Math.sin(t * 60) * 1.5, y); c.stroke() }
        c.globalAlpha = 1
        const rr = 34 + Math.sin(t * 30) * 4, hg = c.createRadialGradient(x, y, 2, x, y, rr); hg.addColorStop(0, 'rgba(240,248,255,0.75)'); hg.addColorStop(1, 'rgba(240,248,255,0)')
        c.fillStyle = hg; c.fillRect(x - rr, y - rr, rr * 2, rr * 2)
      } else { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.setLineDash([4, 5]); c.beginPath(); c.arc(x, y, 14 * Math.max(0.8, cam.z), 0, 7); c.stroke(); c.setLineDash([]) }
      return
    }
    const ang = Math.atan2(y - from[1], x - from[0])
    c.save(); c.translate(x, y); c.rotate(ang + Math.PI / 2)
    if (tool === 'brush') {
      c.fillStyle = '#7a5532'; c.fillRect(-16, 2, 32, 9)
      c.strokeStyle = '#d9c39a'; c.lineWidth = 2
      for (let i = -14; i <= 14; i += 3.5) { c.beginPath(); c.moveTo(i, 2); c.lineTo(i + Math.sin(t * 20 + i) * 1.2, -8); c.stroke() }
    } else {
      // 布（から拭き）
      c.fillStyle = '#f4efe4'; c.beginPath(); c.moveTo(-18, -6); c.quadraticCurveTo(0, -12, 18, -6); c.lineTo(15, 12); c.quadraticCurveTo(0, 16, -15, 12); c.closePath(); c.fill()
      c.strokeStyle = 'rgba(150,140,120,0.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-12, 0); c.lineTo(12, 2); c.stroke()
    }
    c.restore()
  }
  function drawHataki(c, tip) {
    const [x, y] = tip, t = performance.now() / 1000
    const vx = hatakiVel[0], vy = hatakiVel[1]
    c.save(); c.translate(x, y)
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + (i - 4) * 0.2 + Math.sin(t * 9 + i) * 0.08
      const len = 26 + (i % 3) * 5
      const ex = Math.cos(a) * len - Math.max(-60, Math.min(60, vx * 0.03)) * (1 + i % 2) * 0.5, ey = Math.sin(a) * len - Math.max(-40, Math.min(40, vy * 0.03))
      c.strokeStyle = i % 2 ? '#fffdf6' : '#ece4d2'; c.lineWidth = 5; c.lineCap = 'round'
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(ex * 0.5 + Math.sin(t * 7 + i) * 3, ey * 0.5, ex, ey); c.stroke()
    }
    c.fillStyle = '#6b4a28'; c.beginPath(); c.arc(0, 0, 4.5, 0, 7); c.fill()
    c.restore()
  }
  function drawGhostFinger(c) {
    const t = (performance.now() / 1000) % 2.2, u = t / 2.2
    const cx = W / 2, cy = H * 0.4, w = Math.min(130, W * 0.3)
    const x = cx - w + 2 * w * (u < 0.5 ? u * 2 : 2 - u * 2), y = cy + Math.sin(u * Math.PI * 4) * 16
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(x, y, 16, 0, 7); c.fill()
    c.strokeStyle = 'rgba(60,40,20,0.5)'; c.lineWidth = 2; c.stroke()
    const tu = $('tut'); tu.style.left = (cx - tu.offsetWidth / 2) + 'px'; tu.style.top = (cy + 40) + 'px'
  }
  function drawFinale(c) {
    // 終わりの絵: 払った所を上から下へ光が流れ、きれいなほど全体が金色に光る
    const f = finale, u = Math.max(0, Math.min(1, (f.t - 1.4) / 1.8))
    if (u <= 0 || (f.seat && f.t > SEAT_AT - 0.35)) return
    const t = tctx
    t.setTransform(DPR, 0, 0, DPR, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H)
    blit(t, S.sil, 0.5, cam.z, cam.x, cam.y)
    t.globalCompositeOperation = 'source-in'
    const [, y0] = w2s(0, 100), [, y1] = w2s(0, 1460), yy = y0 + (y1 - y0) * u * 1.2 - 80
    const gr = t.createLinearGradient(0, yy - 120, 0, yy + 120)
    const pk = 0.18 + 0.3 * f.k
    gr.addColorStop(0, 'rgba(255,220,150,0)'); gr.addColorStop(0.5, `rgba(255,236,190,${pk})`); gr.addColorStop(1, 'rgba(255,220,150,0)')
    t.fillStyle = gr; t.fillRect(0, 0, W, H)
    if (f.k > 0.85 && u > 0.6) { t.fillStyle = `rgba(255,214,140,${(u - 0.6) * 0.18 * f.k})`; t.fillRect(0, 0, W, H) }
    t.globalCompositeOperation = 'destination-out'; blit(t, maskA, 1 / S.CELL, cam.z, cam.x, cam.y)
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'lighter'; c.drawImage(tmp, 0, 0); c.restore()
  }
  function drawMinimap() {
    const c = mctx, w = mm.width, h = mm.height
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h)
    c.drawImage(thumb, 0, 0, w, h)
    // ほこり（白いほど厚い）
    const t = tctx
    t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, w, h)
    t.drawImage(maskA, 0, 0, w, h); t.globalCompositeOperation = 'source-in'; t.fillStyle = 'rgba(206,196,178,0.92)'; t.fillRect(0, 0, w, h)
    c.drawImage(tmp, 0, 0, w, h, 0, 0, w, h)
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, w, h)
    t.drawImage(maskB, 0, 0, w, h); t.globalCompositeOperation = 'source-in'; t.fillStyle = '#fffaf0'; t.fillRect(0, 0, w, h)
    c.drawImage(tmp, 0, 0, w, h, 0, 0, w, h)
    // 今見ている所
    const v = viewSize(cam.z), sx = w / 1000, sy = h / 1500
    c.strokeStyle = '#ffe6a8'; c.lineWidth = 3
    c.strokeRect((cam.x - v.w / 2) * sx, (cam.y - v.h / 2) * sy, v.w * sx, v.h * sy)
    if (mmFlash > 0) { mmFlash = Math.max(0, mmFlash - 1 / 30); c.fillStyle = `rgba(255,230,160,${mmFlash * 0.35})`; c.fillRect(0, 0, w, h) }
    if (Math.hypot(cam.tx - cam.x, cam.ty - cam.y) > 8) { c.strokeStyle = 'rgba(255,230,168,0.5)'; c.setLineDash([4, 4]); c.strokeRect((cam.tx - v.w / 2) * sx, (cam.ty - v.h / 2) * sy, v.w * sx, v.h * sy); c.setLineDash([]) }
  }

  // ---------- 音 ----------
  Snd.def({
    cloth: ['snd/cloth1.mp3', 'snd/cloth2.mp3', 'snd/cloth3.mp3', 'snd/cloth4.mp3'],
    creak: ['snd/creak1.mp3', 'snd/creak2.mp3'],
    whoosh: 'snd/whoosh.mp3', wood: 'snd/wood.mp3', chime: 'snd/chime.mp3',
    cough: ['snd/cough1.mp3', 'snd/cough2.mp3', 'snd/cough3.mp3', 'snd/cough4.mp3'],
    scrub: ['snd/scrub1.mp3', 'snd/scrub2.mp3', 'snd/scrub3.mp3', 'snd/scrub4.mp3'],
    splash: ['snd/splash1.mp3', 'snd/splash2.mp3'], spray: 'snd/spray.mp3',
  })
  Snd.muted = store.get('dbo_mute', false)
  let lastCloth = 0
  function setMuteIcon() {
    const on = !Snd.muted
    const svg = on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9c1.5 1.5 1.5 4.5 0 6M18.5 6.5c3 3 3 8 0 11"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6"/></svg>'
    $('bMute').innerHTML = svg; $('bMuteP').innerHTML = svg
  }
  function toggleMute() { Snd.init(); Snd.setMute(!Snd.muted); store.set('dbo_mute', Snd.muted); setMuteIcon() }
  function startBed() { Snd.init(); Snd.loop('amb', 'snd/cicada.mp3', 0.22); Snd.loop('bgm', 'snd/bgm.mp3', 0.16) }

  // ---------- 文言 ----------
  function applyLang() {
    const X = tx()
    document.documentElement.lang = L
    $('bLang').textContent = X.lang
    $('tTitle').innerHTML = X.title.replace(/^(大仏さまの|Great Buddha )/, '$1<br>'); $('tSub').textContent = X.sub; $('tKicker').textContent = X.kicker
    for (const b of document.querySelectorAll('#tools button')) b.querySelector('span').textContent = X.tools[b.dataset.tool]
    $('bStart').textContent = X.start; $('tHow').textContent = X.how; $('loadT').textContent = X.loading
    $('hT').textContent = X.howTitle
    $('hRules').innerHTML = X.rules.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')
    $('hNav').textContent = matchMedia('(pointer:fine)').matches ? X.rulesNavPc : X.rulesNav
    $('hPart').textContent = X.rulesPart; $('hSeat').textContent = X.rulesSeat(SEAT_T); $('hTools').textContent = X.rulesTools
    $('hFact').textContent = X.fact; $('hNote').textContent = X.note; $('bHowClose').textContent = X.close
    $('bAgain').textContent = X.again
    $('cAm').textContent = L === 'ja' ? '午前' : 'AM'
    const got = store.get('dbo_parts', [])
    $('coll').textContent = got.length ? X.collection(got.length, store.get('dbo_seated', 0)) : ''
  }

  // ---------- 画面の切り替え ----------
  function show(id) { for (const v of ['vTitle', 'vPlay', 'vResult']) $(v).hidden = v !== id }
  function toTitle() {
    state = 'title'; show('vTitle'); finale = null
    C = Core(S, seed); uploadMasks(true)
    const z = fitZoom(); cam.z = z; cam.x = cam.tx = 500; cam.y = cam.ty = 720
  }
  function startGame() {
    startBed(); Snd.play('wood', { vol: 0.7 })
    seed = (seed * 1103515245 + 12345) % 2147483647
    C = Core(S, seed); uploadMasks(true)
    glints = []; finale = null; pointer = null; lastPt = null; hatakiTip = null; autoBot = null; lastTank = -1
    setTool('duster'); $('tools').classList.remove('pulse')
    state = 'intro'; stateT = 0; show('vPlay'); $('vPlay').classList.remove('fin'); $('vResult').classList.remove('on')
    const z = playZoom(); const [tx0, ty0] = clampTarget(500, 0, z)
    introFrom = { x: cam.x, y: cam.y, z: cam.z }; introTo = { x: tx0, y: ty0, z }
    tut.stage = store.get('dbo_tut', 0) >= 2 ? 3 : 0; tut.t = 0; tut.toolShown = false
    Snd.play('creak', { vol: 0.5 })
  }
  let introFrom = null, introTo = null
  function endGame() {
    state = 'finale'; stateT = 0; pointer = null; hatakiTip = null; setSpray(false); $('vPlay').classList.add('fin'); $('tut').hidden = true; $('mmWrap').classList.remove('pulse'); $('tools').classList.remove('pulse')
    const pct = C.pct(), seat = Math.floor(pct) >= SEAT_T || C.done.size === 13
    if (seat) ensureSeat()
    finale = { t: 0, k: pct / 100, pct, seat, shine: C.shine(), water: C.waterUsed, mud: C.mud, coughs: C.coughs, done: C.done.size, from: { x: cam.x, y: cam.y, z: cam.z } }
    const X = tx(); toast(C.pct() >= 99.5 ? X.allDone : X.timeUp, 1.6)
  }
  function seatPuff(n, y0) {
    const r = Math.random
    for (let k = 0; k < n; k++) {
      const x = y0 ? 120 + r() * 760 : 300 + r() * 400, y = y0 ? y0 + r() * 40 : 300 + r() * 900
      C.spawn(1, x, y, (r() - 0.5) * 90, y0 ? -60 - r() * 60 : -20 + r() * 30, 0, 1.6 + r() * 1.6, 1.5 + r() * 3, 0)
    }
  }
  function showResult() {
    state = 'result'; show('vResult'); requestAnimationFrame(() => $('vResult').classList.add('on'))
    const X = tx(), f = finale || { pct: C.pct(), shine: C.shine(), water: C.waterUsed, mud: C.mud, coughs: C.coughs, done: C.done.size }
    const pct = Math.floor(f.pct), seated = !!(finale && finale.seat)
    const rk = X.ranks.find(r => pct >= r[0])
    $('rRank').textContent = rk[1]; $('rCom').textContent = rk[2]
    const best = store.get('dbo_best', 0)
    $('rPct').innerHTML = `${pct}<small>%</small><em>${X.clean}${best && pct > best ? '　' + X.record : ''}</em>`
    if (pct > best) store.set('dbo_best', pct)
    // 拭き残し（汚れた面の多い部位）
    const left = []
    for (let k = 1; k < 14; k++) left.push([C.pDirty[k] / C.nCells, k])
    left.sort((a, b) => b[0] - a[0])
    const miss = left.filter(a => a[0] > 0.004).slice(0, 3).map(a => a[1])
    const got = new Set(store.get('dbo_parts', [])), fresh = [...C.done].filter(k => !got.has(k))
    for (const k of C.done) got.add(k); store.set('dbo_parts', [...got])
    if (seated) store.set('dbo_seated', store.get('dbo_seated', 0) + 1)
    const plays = store.get('dbo_plays', 0) + 1; store.set('dbo_plays', plays)
    const nm = k => S.PARTS[k][L]
    $('rStats').innerHTML = `${X.left}: <b>${miss.length ? miss.map(nm).join('・') : X.none}</b><br>${X.parts} <b>${f.done}/13</b>` + (fresh.length ? `<br><span class="new">${X.newPart}: ${fresh.slice(0, 3).map(nm).join('・')}${fresh.length > 3 ? (L === 'ja' ? ' ほか' : ' +') + (fresh.length - 3) : ''}</span>` : '') + (seated ? `<br><span class="new">${X.seated}</span>` : '')
    // 給料明細
    const sl = X.slip, r10 = v => Math.round(v / 10) * 10
    const base = r10(2400 * pct / 100), pay = [], ded = []
    const shineP = Math.round(f.shine * 100)
    if (shineP > 0) pay.push({ label: sl.shine, note: sl.shineNote(shineP), yen: r10(1500 * f.shine) })
    if (f.done > 0) pay.push({ label: sl.parts, note: sl.partsNote(f.done), yen: f.done * 50 })
    const liters = Math.round(f.water * 2)
    if (liters > 0) ded.push({ label: sl.water, note: sl.waterNote(liters), yen: r10(liters * 1.5) })
    if (f.mud > 1) ded.push({ label: sl.mud, note: sl.mudNote, yen: Math.min(800, r10(f.mud * 0.8)) })
    if (f.coughs > 0) ded.push({ label: sl.cough, note: sl.coughNote(f.coughs), yen: f.coughs * 40 })
    // 手取りはマイナスにしない（何もしないのが最低の 0 円）
    const payT = base + pay.reduce((s2, x) => s2 + x.yen, 0); let dedT = ded.reduce((s2, x) => s2 + x.yen, 0)
    for (let k = ded.length - 1; k >= 0 && dedT > payT; k--) { const cut = Math.min(ded[k].yen, dedT - payT); ded[k].yen -= cut; dedT -= cut }
    const net = payT - dedT
    let comment = rk[4]
    if (f.mud > 250 && pct < 90) comment = X.bossMud; else if (f.coughs >= 4 && pct < 90) comment = X.bossCough
    const d = new Date(), date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
    slipData = { lang: L, no: plays, job: sl.job, date, base, baseLabel: L === 'ja' ? '歩合（きれいにした割合）' : 'Pay by result', baseNote: sl.baseNote(pct), wage: 1200, hours: 2, pay, ded, boss: sl.boss, comment, stamp: rk[3], photo: statuePhoto(300, 300, miss, seated), footer: 'tom3games.github.io/daibutsu-ominugui' }
    $('rNet').innerHTML = `${X.net}<b>${L === 'ja' ? '' : '¥'}${net.toLocaleString('en-US')}${L === 'ja' ? '円' : ''}</b>`
    drawSlip($('rcv'))
    lastResult = { pct, rank: rk[1], net, seated }
    shareBlob = null; window.__shareBlobReady = null
    const big = document.createElement('canvas'); if (drawSlip(big)) big.toBlob(b => { shareBlob = b; window.__shareBlobReady = b }, 'image/png')
    $('coll').textContent = X.collection(got.size, store.get('dbo_seated', 0))
  }
  let lastResult = null, shareBlob = null, slipData = null
  const SLIP_TH = { main: '#5a3a22', dark: '#2b1c12', accent: '#e0b871', bg: '#2a1a10' }
  // 給料明細を描く（payslip.js はモジュールなので、読み込みが遅れたら少し待つ）
  function drawSlip(target) {
    if (!window.Payslip || !slipData) { setTimeout(() => drawSlip(target), 120); return false }
    const big = window.Payslip.drawPayslip(target.id === 'rcv' ? null : target, slipData, SLIP_TH)
    if (target.id === 'rcv') { const c = target.getContext('2d'); c.clearRect(0, 0, target.width, target.height); c.drawImage(big, 0, 0, target.width, target.height) }
    return true
  }
  // 明細に貼る写真: 今の大仏さま（座り直した時はその姿）と拭き残しの丸
  function statuePhoto(w, h, miss, seated) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')
    x.fillStyle = '#2a1a10'; x.fillRect(0, 0, w, h)
    const sh = h, sw = sh * 1000 / 1500, ox = (w - sw) / 2
    if (seated) x.drawImage(seatComposite(Math.round(sw), Math.round(sh)), ox, 0)
    else {
      x.drawImage(thumb, ox, 0, sw, sh)
      const t = document.createElement('canvas'); t.width = Math.round(sw); t.height = sh; const tc = t.getContext('2d')
      tc.drawImage(maskS, 0, 0, sw, sh); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = 'rgba(30,22,14,0.92)'; tc.fillRect(0, 0, sw, sh)
      x.drawImage(t, ox, 0)
      tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, sw, sh); tc.drawImage(maskA, 0, 0, sw, sh); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = 'rgba(214,204,186,0.95)'; tc.fillRect(0, 0, sw, sh)
      x.drawImage(t, ox, 0)
    }
    x.lineWidth = 3; x.strokeStyle = '#ffd36e'
    miss.forEach(k => { const b = partMasks[k].b, up = seated && k <= 10 ? SEAT.rise : 0, cx = ox + (b[0] + b[2]) / 2 * sw / 1000, cy = ((b[1] + b[3]) / 2 - up) * sh / 1500, r = Math.max(10, Math.min(40, (b[2] - b[0]) * sw / 1000 * 0.45)); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke() })
    return c
  }
  function share() {
    const X = tx(), r = lastResult; if (!r) return
    const text = X.share(r.pct, r.net.toLocaleString('en-US')) + ' ' + X.tag
    const url = 'https://tom3games.github.io/daibutsu-ominugui/'
    const file = shareBlob && typeof File === 'function' ? new File([shareBlob], 'payslip.png', { type: 'image/png' }) : null
    if (file && navigator.canShare && matchMedia('(pointer:coarse)').matches && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], text: text + ' ' + url }).catch(() => {}); return }
    window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank', 'noopener')
  }
  $('rcv').addEventListener('click', () => { if (state !== 'result' || !slipData) return; drawSlip($('slipBig')); $('vSlip').hidden = false })
  $('vSlip').addEventListener('click', () => { $('vSlip').hidden = true })
  function toast(s, sec) { const e = $('toast'); e.textContent = s; e.classList.add('on'); toastT = sec || 1.3 }

  // ---------- 入力 ----------
  function onDown(e) {
    if (state !== 'play') return
    e.preventDefault()
    try { cv.setPointerCapture(e.pointerId) } catch (er) {}
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }
    lastPt = s2w(e.clientX, e.clientY); hatakiTip = [e.clientX, e.clientY]
    Snd.init()
  }
  function onMove(e) {
    if (!pointer || e.pointerId !== pointer.id || state !== 'play') return
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null
    const list = evs && evs.length ? evs : [e]
    for (const ev of list) moveTo(ev.clientX, ev.clientY, ev.timeStamp)
  }
  function moveTo(x, y, ts) {
    const now = performance.now(), dt = Math.max(0.004, Math.min(0.1, (now - pointer.t) / 1000))
    const w = s2w(x, y)
    // 高圧洗浄機は時間で効くので、毎フレームの処理（tick）で当てる
    const rem = tool === 'washer' ? 0 : C.use(tool, lastPt[0], lastPt[1], w[0], w[1], dt)
    hatakiVel = [(x - pointer.x) / dt, (y - pointer.y) / dt]
    pointer.x = x; pointer.y = y; pointer.t = now; if (tool !== 'washer') lastPt = w; hatakiTip = [x, y]
    toolSound(rem, now)
    if (tut.stage === 1 && (rem > 0 || tool === 'washer')) { tut.stage = 2; tut.t = 0; $('tut').hidden = true }
  }
  function onUp(e) { if (pointer && e.pointerId === pointer.id) { pointer = null; hatakiVel = [0, 0]; setSpray(false) } }
  function toolSound(rem, now) {
    if (tool === 'duster' && rem > 0.02 && now - lastCloth > 110) { lastCloth = now; Snd.play('cloth', { vol: Math.min(0.9, 0.3 + rem * 0.08), jitter: 0.08 }) }
    if (tool === 'brush' && rem > 0.01 && now - lastScrub > 160) { lastScrub = now; Snd.play('scrub', { vol: Math.min(0.9, 0.4 + rem * 0.1), jitter: 0.1 }) }
    if (tool === 'cloth' && now - lastCloth > 220 && pointer) { lastCloth = now; Snd.play('cloth', { vol: 0.35, rate: 0.8, jitter: 0.06 }) }
  }
  function setSpray(on) {
    if (on === sprayOn) return; sprayOn = on
    Snd.loop('spray', on ? 'snd/spray.mp3' : null, 0.5, on ? 0.05 : 0.15)
    if (on) Snd.play('splash', { vol: 0.45 })
  }
  // 道具を持ち替える
  function setTool(k) {
    if (!TOOLS.includes(k)) return
    tool = k; setSpray(false); if (pointer && C) lastPt = s2w(pointer.x, pointer.y)
    for (const b of document.querySelectorAll('#tools button')) b.classList.toggle('on', b.dataset.tool === k)
    Snd.play('wood', { vol: 0.3, rate: 1.6 })
    if (tut.stage === 5) { tut.stage = tut.prev || 3; store.set('dbo_tuttool', 1); $('tut').hidden = true; $('tools').classList.remove('pulse') }
  }
  function toolbarH() { const e = $('tools'); return e && !e.closest('[hidden]') ? e.getBoundingClientRect().height + 8 : 0 }
  cv.addEventListener('pointerdown', onDown, { passive: false })
  cv.addEventListener('pointermove', onMove)
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp)
  // 小さな大仏さま（ゴンドラを動かす）
  function mmNav(e) {
    const r = mm.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height
    const [x, y] = clampTarget(u * 1000, v * 1500, cam.z)
    if (Math.hypot(x - cam.tx, y - cam.ty) > 60) Snd.play('creak', { vol: 0.35 })
    cam.tx = x; cam.ty = y
    if (tut.stage === 2 || tut.stage === 1) { tut.stage = 3; store.set('dbo_tut', 2); $('tut').hidden = true; $('mmWrap').classList.remove('pulse') }
  }
  $('mmWrap').addEventListener('pointerdown', e => { if (state !== 'play') return; e.preventDefault(); navDown = true; try { $('mmWrap').setPointerCapture(e.pointerId) } catch (er) {} mmNav(e) })
  $('mmWrap').addEventListener('pointermove', e => { if (navDown && state === 'play') mmNav(e) })
  $('mmWrap').addEventListener('pointerup', () => { navDown = false }); $('mmWrap').addEventListener('pointercancel', () => { navDown = false })
  addEventListener('wheel', e => { if (state !== 'play' || e.ctrlKey) return; const [x, y] = clampTarget(cam.tx, cam.ty + e.deltaY * 0.8, cam.z); cam.tx = x; cam.ty = y }, { passive: true })

  for (const b of document.querySelectorAll('#tools button')) b.addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') setTool(b.dataset.tool) })
  addEventListener('keydown', e => { if (state !== 'play') return; const k = '1234'.indexOf(e.key); if (k >= 0) setTool(TOOLS[k]) })
  let lastTank = -1
  function updToolbar() { const v = Math.round(C.water); if (v !== lastTank) { lastTank = v; $('tankBar').style.transform = `scaleX(${v / 100})`; $('tools').querySelector('[data-tool=washer]').style.opacity = v <= 0 ? 0.45 : 1 } }
  $('bStart').addEventListener('click', () => { if (state === 'title') startGame() })
  $('bAgain').addEventListener('click', () => { if (state === 'result') startGame() })
  $('bPost').addEventListener('click', share)
  $('bHow').addEventListener('click', () => { $('vHow').hidden = false })
  $('bHowClose').addEventListener('click', () => { $('vHow').hidden = true })
  $('vHow').addEventListener('click', e => { if (e.target === $('vHow')) $('vHow').hidden = true })
  $('bLang').addEventListener('click', () => { L = L === 'ja' ? 'en' : 'ja'; store.set('dbo_lang', L); try { localStorage.setItem('dbo_lang', L) } catch (e) {} applyLang() })
  $('bMute').addEventListener('click', toggleMute); $('bMuteP').addEventListener('click', toggleMute)

  // ---------- 毎フレーム ----------
  let lastT = performance.now(), acc = 0
  function frame(now) {
    requestAnimationFrame(frame)
    if (cv.clientWidth !== W || cv.clientHeight !== H) { resize(); if (state === 'title' || state === 'result') { cam.z = fitZoom() } else if (state === 'play') { cam.z = playZoom(); const [x, y] = clampTarget(cam.tx, cam.ty, cam.z); cam.tx = x; cam.ty = y } }
    let dt = Math.min(0.1, (now - lastT) / 1000); lastT = now
    if (paused) dt = 0
    if (steps > 0) { dt = 1 / 60; steps-- }
    acc += dt
    while (acc >= 1 / 60) { tick(1 / 60); acc -= 1 / 60 }
    if (!S || !C) return
    uploadMasks(false)
    draw()
    if (state === 'play' || state === 'intro') drawMinimap()
  }
  function tick(dt) {
    if (!S || !C) return
    stateT += dt
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on') }
    if (shake > 0) shake = Math.max(0, shake - dt * 2.5)
    if (state === 'intro') {
      const u = Math.min(1, stateT / 1.6), e = u * u * (3 - 2 * u)
      cam.z = introFrom.z + (introTo.z - introFrom.z) * e; cam.x = introFrom.x + (introTo.x - introFrom.x) * e; cam.y = introFrom.y + (introTo.y - introFrom.y) * e
      cam.tx = cam.x; cam.ty = cam.y
      if (u >= 1) { state = 'play'; stateT = 0; if (tut.stage === 0) { tut.stage = 1; const tu = $('tut'); tu.textContent = tx().tutWipe; tu.hidden = false } }
      // 演出の間は持ち時間を減らさない
      C.update(dt); C.time = 0
      return
    }
    if (state === 'play') {
      // 指を止めていてもゴンドラが動けば、はたきの下は動く
      if (pointer) {
        const w = s2w(pointer.x, pointer.y)
        if (tool === 'washer') { const ok = C.water > 0; setSpray(ok); if (ok) C.use('washer', lastPt[0], lastPt[1], w[0], w[1], dt); lastPt = w }
        else if (Math.hypot(w[0] - lastPt[0], w[1] - lastPt[1]) > 1) { C.use(tool, lastPt[0], lastPt[1], w[0], w[1], dt); lastPt = w }
      } else setSpray(false)
      updToolbar()
      if (autoBot) runAutoBot(dt)
      moveCam(cam, dt)
      C.update(dt)
      for (const ev of C.events.splice(0)) {
        if (ev[0] === 'part') { const k = ev[1]; if (glints.length < 3) glints.push({ k, t: 0, dur: 1.3, a: 0.85 }); mmFlash = 0.8; Snd.play('whoosh', { vol: 0.55, rate: 1.15 }); Snd.play('chime', { vol: 0.7, offset: Math.random() * 1.2 }); Snd.duck(0.5, 1.6) }
        if (ev[0] === 'cough') { Snd.play('cough', { vol: 0.9, jitter: 0.04 }); shake = 1 }
      }
      if (tut.stage === 2) { tut.t += dt; if (tut.t > 6 || C.partLeft(1) < 0.45) { tut.stage = 4; $('mmWrap').classList.add('pulse'); const tu = $('tut'); tu.textContent = tx().tutNav; tu.hidden = false; const r = $('mmWrap').getBoundingClientRect(); tu.style.left = Math.max(8, r.left - 132) + 'px'; tu.style.top = (r.top + r.height / 2 - 10) + 'px' } }
      if (tut.stage === 4) { tut.t += dt; if (tut.t > 14) { tut.stage = 3; $('tut').hidden = true; $('mmWrap').classList.remove('pulse') } }
      // 道具の案内（はたきだけで15秒たったら一度だけ）
      if ((tut.stage === 3 || tut.stage === 2) && !tut.toolShown && tool === 'duster' && C.time > 15 && !store.get('dbo_tuttool', 0) && !autoBot) { tut.toolShown = true; tut.prev = tut.stage; tut.stage = 5; tut.t = 0; $('tools').classList.add('pulse'); const tu = $('tut'); tu.textContent = tx().tutTool; tu.hidden = false; const r = $('tools').getBoundingClientRect(); tu.style.left = Math.max(8, r.left + r.width / 2 - tu.offsetWidth / 2) + 'px'; tu.style.top = (r.top - 30) + 'px' }
      if (tut.stage === 5) { tut.t += dt; if (tut.t > 10) { tut.stage = tut.prev || 3; $('tut').hidden = true; $('tools').classList.remove('pulse') } }
      const el = Math.min(TIME, C.time)
      const min = 7 * 60 + Math.floor(el / TIME * 120)
      $('cT').textContent = (L === 'ja' ? Math.floor(min / 60) : Math.floor(min / 60)) + ':' + String(min % 60).padStart(2, '0')
      $('cBar').style.transform = `scaleX(${1 - el / TIME})`
      if (C.time >= TIME || C.pct() >= 99.5) endGame()
      return
    }
    if (state === 'finale') {
      finale.t += dt
      C.update(dt)
      const u = Math.min(1, finale.t / 1.3), e = u * u * (3 - 2 * u), z = fitZoom()
      cam.z = finale.from.z + (z - finale.from.z) * e; cam.x = finale.from.x + (500 - finale.from.x) * e; cam.y = finale.from.y + (720 - finale.from.y) * e
      if (finale.t > 1.4 && !finale.chimed) { finale.chimed = true; Snd.play('chime', { vol: 0.9 }); Snd.duck(0.4, 2.5) }
      if (finale.seat) {
        // 座り直す: 始めにほこりが少し舞い、最後にずしんと台座が揺れる
        if (finale.t > SEAT_AT - 0.35 && !finale.puff) { finale.puff = true; seatPuff(60); Snd.play('creak', { vol: 0.35, rate: 0.6 }) }
        if (finale.t > SEAT_AT + SEAT_DUR && !finale.thump) { finale.thump = true; shake = 0.45; Snd.play('wood', { vol: 0.9, rate: 0.55, jitter: 0 }); seatPuff(90, 1190) }
        if (finale.t > SEAT_AT + SEAT_DUR + 1.1) showResult()
      } else if (finale.t > 3.6) showResult()
      return
    }
    if (state === 'title' || state === 'result') {
      C.update(dt)
      if (state === 'result') { finale && (finale.t += dt) }
    }
  }

  // ---------- 自動で遊ぶ（撮影と検査用。人の速さの bot を画面の上で動かす） ----------
  let autoBot = null
  function runAutoBot(dt) {
    const a = autoBot.step(dt, cam)
    if (!a || !a.from) setSpray(false)
    if (!a) { pointer = null; return }
    if (a.tool && a.tool !== tool) setTool(a.tool)
    if (a.nav) { cam.tx = a.nav[0]; cam.ty = a.nav[1]; return }
    if (a.from) { if (tool === 'washer') setSpray(C.water > 0); const rem = C.use(tool, a.from[0], a.from[1], a.to[0], a.to[1], dt); toolSound(rem, performance.now()); const s = w2s(a.to[0], a.to[1]); hatakiTip = s; hatakiVel = [(a.to[0] - a.from[0]) / dt * cam.z, (a.to[1] - a.from[1]) / dt * cam.z] }
  }

  // ---------- 起動 ----------
  function loadStep(p) { $('loadBar').style.width = Math.round(p * 100) + '%' }
  async function boot() {
    resize(); applyLang(); setMuteIcon()
    loadStep(0.15)
    await new Promise(r => setTimeout(r, 30))
    // 絵の細かさ: 画面の細かさに合わせる（重い端末で作りすぎない）
    TEX = Math.max(1.25, Math.min(2, DPR * playZoom()))
    S = Statue.build(TEX); loadStep(0.75)
    await new Promise(r => setTimeout(r, 16))
    buildMasks(); buildEdge(); loadStep(0.9)
    toTitle(); uploadMasks(true)
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))])
    loadStep(1)
    window.__dboReady = true
    // 座り直しの絵は、遊び始める前の空いた時間に作っておく（終わりの瞬間に引っかからないように）
    setTimeout(() => { try { ensureSeat() } catch (e) {} }, 2500)
    const ld = $('vLoad'); ld.classList.add('out'); setTimeout(() => { ld.hidden = true }, 520)
  }
  requestAnimationFrame(frame)
  boot().catch(e => { console.error(e); throw e })
  // 遅い回線でも 12 秒で読み込み画面を消す
  setTimeout(() => { const ld = $('vLoad'); if (!ld.hidden && window.__dboReady) ld.hidden = true }, 12000)

  // ---------- 検査用の窓口 ----------
  window.dbo = {
    get state() { return state }, get C() { return C }, get cam() { return cam }, get S() { return S },
    TIME,
    simulate, Core,
    pct: () => C && C.pct(),
    w2s, s2w, mmXY(x, y) { const r = mm.getBoundingClientRect(); return [r.left + x / 1000 * r.width, r.top + y / 1500 * r.height] },
    autoplay(type, s) { autoBot = type ? Bot(type, C, s || 1, viewSize(cam.z)) : null; if (autoBot) setTool(autoBot.tool); if (type) { tut.stage = 3; $('tut').hidden = true; $('mmWrap').classList.remove('pulse') } },
    setTime(t) { if (C) C.time = t },
    seatPic(w, h) { ensureSeat(); return seatComposite(w, h).toDataURL() },
    get seated() { return !!(finale && finale.seat) }, seatE: () => seatE(), SEAT_T,
    forceClean(parts) { if (!C) return; const t = C.t, s = C.s, part = C.S.part, set = parts ? new Set(parts) : null; for (let i = 0; i < t.length; i++) if (part[i] && (!set || set.has(part[i]))) C.setCell(i, 0, 0) },
    setTip(x, y) { hatakiTip = [x, y] },
    setTool(k) { setTool(k) }, sprayVis(on) { sprayOn = on },
    glint(k) { glints.push({ k, t: 0, dur: 1.3, a: 0.85 }) },
    toResult() { if (state === 'play') { C.time = TIME } },
    dbg: { pause(v = true) { paused = v }, step(n = 1) { steps += n } },
    get tut() { return tut.stage },
    get muted() { return Snd.muted },
  }
})()
