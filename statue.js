// 大仏さまの絵（座像・正面）と、ほこり・部位・受け皿の地図を作る。写真や公式の素材は使わず、すべて手で形を描く
// 世界の大きさは 1000 x 1500（単位）。光は左上の正面から
'use strict'
;(function () {
  const W = 1000, H = 1500, CELL = 4, GW = W / CELL, GH = H / CELL
  // 部位。名前は像から見た左右（右手＝画面の左）
  const PARTS = [
    null,
    { id: 1, ja: '螺髪', en: 'Curls' },
    { id: 2, ja: 'お顔', en: 'Face' },
    { id: 3, ja: 'お耳', en: 'Ears' },
    { id: 4, ja: 'お胸', en: 'Chest' },
    { id: 5, ja: '右肩', en: 'Right shoulder' },
    { id: 6, ja: '左肩', en: 'Left shoulder' },
    { id: 7, ja: '右の御手', en: 'Raised hand' },
    { id: 8, ja: '左の御手', en: 'Lowered hand' },
    { id: 9, ja: '右の袖', en: 'Right sleeve' },
    { id: 10, ja: '左の袖', en: 'Left sleeve' },
    { id: 11, ja: 'お膝', en: 'Lap' },
    { id: 12, ja: '蓮弁 上', en: 'Upper petals' },
    { id: 13, ja: '蓮弁 下', en: 'Lower petals' },
  ]

  // ---------- 乱数とノイズ ----------
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
  function noiseCanvas(n, seed, oct, lo, hi, tint) {
    const c = mk(n, n), x = c.getContext('2d'), r = rng(seed), img = x.createImageData(n, n), d = img.data
    const layers = []
    for (let o = 0; o < oct; o++) { const g = 4 << o, a = new Float32Array((g + 1) * (g + 1)); for (let i = 0; i < a.length; i++) a[i] = r(); for (let k = 0; k <= g; k++) { a[k * (g + 1) + g] = a[k * (g + 1)]; a[g * (g + 1) + k] = a[k] } layers.push([g, a]) }
    for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) {
      let v = 0, amp = 1, tot = 0
      for (const [g, a] of layers) {
        const fx = xx / n * g, fy = y / n * g, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), w = g + 1
        const v00 = a[iy * w + ix], v10 = a[iy * w + ix + 1], v01 = a[(iy + 1) * w + ix], v11 = a[(iy + 1) * w + ix + 1]
        v += amp * ((v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy); tot += amp; amp *= 0.55
      }
      v /= tot; const k = (y * n + xx) * 4, t = lo + (hi - lo) * v
      d[k] = tint[0] * t; d[k + 1] = tint[1] * t; d[k + 2] = tint[2] * t; d[k + 3] = 255
    }
    x.putImageData(img, 0, 0); return c
  }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

  // ---------- 形（パス） ----------
  // すべて世界の単位。p は Path2D
  const P = {}
  function path(fn) { const p = new Path2D(); fn(p); return p }
  function mirrorPts(pts) { return pts.map(([x, y]) => [1000 - x, y]) }
  function smoothPath(p, pts, close) {
    // 点を Catmull-Rom でなめらかにつなぐ
    const n = pts.length; p.moveTo(pts[0][0], pts[0][1])
    const N = close ? n : n - 1
    for (let i = 0; i < N; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
      const q0 = !close && i === 0 ? p1 : p0, q3 = !close && i + 2 >= n ? p2 : p3
      p.bezierCurveTo(p1[0] + (p2[0] - q0[0]) / 6, p1[1] + (p2[1] - q0[1]) / 6, p2[0] - (q3[0] - p1[0]) / 6, p2[1] - (q3[1] - p1[1]) / 6, p2[0], p2[1])
    }
    if (close) p.closePath()
  }

  // 頭（螺髪の帽子＋肉髻）
  const capR = [[500, 108], [550, 112], [592, 130], [612, 160], [620, 180], [644, 200], [664, 238], [674, 292], [670, 344], [654, 378], [612, 354], [558, 340], [500, 336]]
  P.cap = path(p => smoothPath(p, capR.concat(mirrorPts(capR.slice(1, -1)).reverse()), true))
  // お顔
  const faceR = [[500, 330], [566, 334], [622, 348], [652, 378], [664, 432], [662, 494], [650, 550], [626, 594], [588, 626], [546, 644], [500, 650]]
  P.face = path(p => { smoothPath(p, faceR.concat(mirrorPts(faceR.slice(1, -1)).reverse()), true) })
  // お耳（左右）
  const earR = [[654, 392], [684, 386], [704, 414], [706, 480], [700, 560], [704, 632], [696, 680], [670, 690], [650, 656], [652, 584], [656, 504], [650, 432]]
  P.earR = path(p => smoothPath(p, earR, true))
  P.earL = path(p => smoothPath(p, mirrorPts(earR), true))
  // お首
  P.neck = path(p => smoothPath(p, [[444, 610], [556, 610], [576, 712], [500, 728], [424, 712]], true))
  // 体（肩から腰）
  const torsoR = [[500, 696], [584, 694], [664, 708], [744, 738], [804, 784], [832, 856], [842, 956], [840, 1046], [804, 1086], [680, 1098], [500, 1100]]
  P.torso = path(p => smoothPath(p, torsoR.concat(mirrorPts(torsoR.slice(1, -1)).reverse()), true))
  // お胸のはだけた所（衣の内側）
  P.chest = path(p => smoothPath(p, [[432, 704], [500, 716], [568, 704], [602, 786], [592, 884], [558, 972], [500, 1004], [442, 972], [408, 884], [398, 786]], true))
  // 肩（左右）: 地図だけに使う
  const shPts = [[584, 694], [664, 708], [744, 738], [804, 784], [832, 856], [840, 910], [760, 880], [650, 830], [604, 770]]
  P.shR = path(p => smoothPath(p, shPts, true))
  P.shL = path(p => smoothPath(p, mirrorPts(shPts), true))
  // 上げた右の御手（画面の左）: 前腕はまっすぐ上、手のひらは前
  P.forearmR = path(p => smoothPath(p, [[258, 1010], [342, 1010], [352, 930], [344, 846], [256, 846], [248, 930]], true))
  // 右の袖: 上げた腕から垂れる衣
  P.slvL = path(p => smoothPath(p, [[176, 830], [236, 806], [258, 880], [262, 1000], [300, 1048], [346, 1092], [310, 1140], [222, 1142], [154, 1090], [142, 980], [150, 890]], true))
  // 左の袖（画面の右）
  P.slvR = path(p => smoothPath(p, [[826, 826], [866, 884], [878, 980], [880, 1064], [858, 1104], [828, 1070], [826, 990], [812, 900]], true))
  P.forearmL = path(p => smoothPath(p, [[786, 966], [846, 958], [862, 1016], [836, 1070], [776, 1068], [764, 1014]], true))
  // お膝（組んだ脚と衣）
  const lapR = [[500, 1052], [660, 1058], [800, 1074], [900, 1112], [946, 1172], [940, 1228], [892, 1264], [760, 1282], [600, 1290], [500, 1292]]
  P.lap = path(p => smoothPath(p, lapR.concat(mirrorPts(lapR.slice(1, -1)).reverse()), true))
  // 蓮弁: 付け根は細く、中ほどが一番広く、先はとがって少し外へ反る
  function petal(p, cx, by, w, h, lean) {
    const tx = cx + lean, ty = by - h
    p.moveTo(cx - w * 0.2, by)
    p.bezierCurveTo(cx - w * 0.56, by - h * 0.2, cx - w * 0.54, by - h * 0.56, cx - w * 0.3 + lean * 0.45, by - h * 0.8)
    p.bezierCurveTo(cx - w * 0.16 + lean * 0.7, by - h * 0.92, tx - w * 0.05, ty + h * 0.05, tx + lean * 0.18, ty)
    p.bezierCurveTo(tx + w * 0.05, ty + h * 0.05, cx + w * 0.16 + lean * 0.7, by - h * 0.92, cx + w * 0.3 + lean * 0.45, by - h * 0.8)
    p.bezierCurveTo(cx + w * 0.54, by - h * 0.56, cx + w * 0.56, by - h * 0.2, cx + w * 0.2, by)
    p.closePath()
  }
  const PETAL_LO = [], PETAL_HI = [], PETAL_BK = []
  for (let i = 0; i < 9; i++) { const cx = 84 + i * 104, d = (cx - 500) / 416; PETAL_HI.push([cx, 1392, 150 - Math.abs(d) * 22, 236 - Math.abs(d) * 36, d * 58]) }
  for (let i = 0; i < 8; i++) { const cx = 136 + i * 104, d = (cx - 500) / 416; PETAL_BK.push([cx, 1320, 110, 170, d * 50]) }
  for (let i = 0; i < 8; i++) { const cx = 136 + i * 104, d = (cx - 500) / 364; PETAL_LO.push([cx, 1460, 138 - Math.abs(d) * 14, 176 - Math.abs(d) * 18, d * 36]) }
  P.petLo = path(p => { for (const a of PETAL_LO) petal(p, ...a) })
  P.petHi = path(p => { for (const a of PETAL_BK) petal(p, ...a); for (const a of PETAL_HI) petal(p, ...a) })
  // 手（開いた手のひら。dir=-1 で指が上、+1 で指が下）
  function handPath(cx, cy, s, dir, flip) {
    return path(p => {
      const f = -dir, m = flip ? -1 : 1
      const X = (x) => cx + x * s * m, Y = (y) => cy + y * s * f
      p.moveTo(X(-32), Y(40))
      p.bezierCurveTo(X(-40), Y(10), X(-38), Y(-20), X(-32), Y(-34))
      const fingers = [[-24, 60, 16], [-8, 70, 16.5], [8, 68, 16.5], [24, 56, 15.5]]
      for (const [fx, len, w] of fingers) {
        p.lineTo(X(fx - w / 2), Y(-34))
        p.bezierCurveTo(X(fx - w / 2 - 0.5), Y(-34 - len * 0.6), X(fx - w / 2 + 0.5), Y(-34 - len + w * 0.4), X(fx - w * 0.3), Y(-34 - len + w * 0.15))
        p.quadraticCurveTo(X(fx), Y(-34 - len - w * 0.25), X(fx + w * 0.3), Y(-34 - len + w * 0.15))
        p.bezierCurveTo(X(fx + w / 2 - 0.5), Y(-34 - len + w * 0.4), X(fx + w / 2 + 0.5), Y(-34 - len * 0.6), X(fx + w / 2), Y(-34))
      }
      p.bezierCurveTo(X(36), Y(-24), X(38), Y(-4), X(36), Y(8))
      p.bezierCurveTo(X(48), Y(-8), X(60), Y(-16), X(66), Y(-8))
      p.bezierCurveTo(X(70), Y(4), X(52), Y(24), X(40), Y(38))
      p.bezierCurveTo(X(34), Y(50), X(22), Y(58), X(0), Y(60))
      p.bezierCurveTo(X(-18), Y(60), X(-30), Y(54), X(-32), Y(40))
      p.closePath()
    })
  }
  const HAND_R = [300, 768, 1.4, -1, false], HAND_L = [806, 1112, 1.3, 1, true]
  P.handR = handPath(...HAND_R)
  P.handL = handPath(...HAND_L)

  // ---------- 色 ----------
  const BR = { base: '#3a2a1e', deep: '#1f150e', mid: '#5a3f2a', hi: '#b48352', spec: '#f0cf98' }

  // 立体感: 形の中に光と影のグラデーションを重ね、内側の縁を暗くする
  function shade(x, p, o) {
    x.save(); x.clip(p)
    x.fillStyle = o.base || BR.base; x.fill(p)
    // 光（左上）
    const g = x.createRadialGradient(o.lx, o.ly, 0, o.lx, o.ly, o.lr)
    g.addColorStop(0, o.hi || 'rgba(196,146,92,0.95)'); g.addColorStop(0.45, 'rgba(120,84,52,0.55)'); g.addColorStop(1, 'rgba(60,40,26,0)')
    x.fillStyle = g; x.fill(p)
    // 鋭い照り返し
    if (o.sx != null) {
      const s = x.createRadialGradient(o.sx, o.sy, 0, o.sx, o.sy, o.sr)
      s.addColorStop(0, 'rgba(255,226,170,0.75)'); s.addColorStop(0.35, 'rgba(240,190,120,0.25)'); s.addColorStop(1, 'rgba(240,190,120,0)')
      x.fillStyle = s; x.fill(p)
    }
    // 内側の縁を暗く（影）
    innerShadow(x, p, o.edge == null ? 'rgba(14,8,4,0.85)' : o.edge, o.eb || 26, o.ex || 6, o.ey || 8)
    x.restore()
  }
  function innerShadow(x, p, color, blur, ox, oy) {
    x.save(); x.clip(p)
    const big = new Path2D(); big.rect(-2000, -2000, 5000, 6000); big.addPath(p)
    x.shadowColor = color; x.shadowBlur = blur * SC; x.shadowOffsetX = ox * SC; x.shadowOffsetY = oy * SC
    x.fillStyle = '#000'; x.fill(big, 'evenodd')
    x.restore()
  }
  let SC = 1  // shadowBlur は拡大の影響を受けないので、拡大率を掛ける

  function line(x, pts, w, color) { const p = new Path2D(); smoothPath(p, pts, false); x.lineWidth = w; x.strokeStyle = color; x.lineCap = 'round'; x.stroke(p) }
  // 衣のひだ: 暗い溝と、その左上の明るい稜線
  function fold(x, pts, w) { line(x, pts.map(([a, b]) => [a - 2.5, b - 3]), w * 0.8, 'rgba(206,158,104,0.35)'); line(x, pts, w, 'rgba(16,10,5,0.62)') }

  // ---------- 背景（大仏殿の中・明るい朝） ----------
  function drawHall(x) {
    const g = x.createLinearGradient(0, -400, 0, H)
    g.addColorStop(0, '#5b3b26'); g.addColorStop(0.18, '#9c6c44'); g.addColorStop(0.55, '#c9a06c'); g.addColorStop(0.85, '#b38a5c'); g.addColorStop(1, '#8a6846')
    x.fillStyle = g; x.fillRect(-700, -500, W + 1400, H + 600)
    // 奥の壁の格子と貫（はり）
    x.globalAlpha = 0.18
    for (let yy = -300; yy < 1200; yy += 230) { x.fillStyle = '#4a2e1c'; x.fillRect(-700, yy, W + 1400, 26) }
    for (let xx = -700; xx < W + 700; xx += 54) { x.fillStyle = '#5a3a24'; x.fillRect(xx, -500, 6, 1700) }
    x.globalAlpha = 1
    // 柱
    for (const [px, pw] of [[-210, 150], [1060, 150], [-620, 170], [1450, 170]]) {
      const pg = x.createLinearGradient(px, 0, px + pw, 0)
      pg.addColorStop(0, '#3e2616'); pg.addColorStop(0.3, '#8a5a36'); pg.addColorStop(0.55, '#a8744a'); pg.addColorStop(1, '#3a2213')
      x.fillStyle = pg; x.fillRect(px, -500, pw, H + 500)
    }
    // 床（石）
    const fg = x.createLinearGradient(0, 1440, 0, H)
    fg.addColorStop(0, '#7d6a55'); fg.addColorStop(1, '#5d4c3c'); x.fillStyle = fg; x.fillRect(-700, 1440, W + 1400, 100)
    // 台座の石
    x.fillStyle = '#6b5b4a'; x.fillRect(60, 1420, 880, 40)
    x.fillStyle = 'rgba(255,240,210,0.18)'; x.fillRect(60, 1420, 880, 5)
  }
  // 光背（金色・後ろ）
  function drawHalo(x) {
    x.save()
    const cx = 500, cy = 640
    const outer = path(p => smoothPath(p, [[500, -60], [700, 10], [880, 200], [960, 480], [950, 820], [880, 1100], [760, 1250], [240, 1250], [120, 1100], [50, 820], [40, 480], [120, 200], [300, 10]], true))
    const g = x.createRadialGradient(cx, cy - 200, 40, cx, cy, 760)
    g.addColorStop(0, '#f3d593'); g.addColorStop(0.5, '#d4a85a'); g.addColorStop(0.85, '#a87a3a'); g.addColorStop(1, '#8a5f2c')
    x.fillStyle = g; x.fill(outer)
    x.clip(outer)
    // 輪の模様
    x.strokeStyle = 'rgba(110,70,30,0.35)'
    for (const [r, w] of [[250, 10], [330, 6], [520, 14], [640, 6]]) { x.lineWidth = w; x.beginPath(); x.ellipse(cx, cy - 120, r * 0.9, r * 1.05, 0, 0, Math.PI * 2); x.stroke() }
    // 唐草のような浮き彫りの帯（輪の間に、間隔とうねりをばらつかせる）
    const hr = rng(41)
    x.lineCap = 'round'
    for (const [rad, n] of [[420, 46], [560, 58]]) {
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2 + hr() * 0.05, a1 = a0 + (0.6 + hr() * 0.5) / n * Math.PI * 2
        const r0 = rad + (hr() - 0.5) * 30
        x.beginPath(); x.ellipse(cx, cy - 120, r0 * 0.9, r0 * 1.05, 0, a0, a1)
        x.lineWidth = 5 + hr() * 4; x.strokeStyle = 'rgba(255,236,186,0.35)'; x.stroke()
        x.lineWidth = 3; x.strokeStyle = 'rgba(96,60,24,0.35)'; x.beginPath(); x.ellipse(cx + 2, cy - 117, r0 * 0.9, r0 * 1.05, 0, a0, a1); x.stroke()
      }
    }
    // 金箔のむら
    x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.55; x.fillStyle = x.createPattern(HALO_NOISE, 'repeat'); x.fillRect(0, -100, W, 1400)
    x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.18; x.fillStyle = '#8a6a40'; x.fillRect(0, -100, W, 1400)
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1
    innerShadow(x, outer, 'rgba(60,32,10,0.6)', 60, 0, 0)
    x.restore()
  }

  // ---------- 像 ----------
  // 像は4つの層に分けて描く（座り直す演出で、膝だけ描き替えて体を持ち上げるため）
  function drawBack(x) {
    // 体
    shade(x, P.torso, { lx: 380, ly: 760, lr: 560, sx: 300, sy: 780, sr: 130 })
    // 肩の照り（左が明るい）
    x.save(); x.clip(P.torso)
    for (const [cx, cy, r, a] of [[262, 790, 120, 0.55], [740, 776, 110, 0.25]]) { const g = x.createRadialGradient(cx - 20, cy - 26, 4, cx, cy, r); g.addColorStop(0, `rgba(236,188,128,${a})`); g.addColorStop(1, 'rgba(236,188,128,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2) }
    x.restore()
    shade(x, P.chest, { lx: 462, ly: 770, lr: 280, sx: 448, sy: 790, sr: 80, edge: 'rgba(14,8,4,0.75)', eb: 20 })
    line(x, [[446, 846], [476, 866], [500, 868]], 5, 'rgba(18,10,6,0.42)')
    line(x, [[554, 846], [524, 866], [500, 868]], 5, 'rgba(18,10,6,0.5)')
    // 衣の縁（胸の両側の厚い衣）
    fold(x, [[600, 780], [604, 880], [580, 960], [552, 1030]], 11)
    fold(x, [[400, 780], [396, 880], [420, 960], [448, 1030]], 11)
    fold(x, [[650, 760], [676, 880], [672, 1000], [650, 1080]], 8)
    fold(x, [[720, 780], [752, 900], [760, 1040]], 7)
    fold(x, [[350, 770], [330, 900], [338, 1020]], 7)
    fold(x, [[440, 1004], [500, 1032], [560, 1004]], 8)
    fold(x, [[420, 1050], [500, 1074], [580, 1050]], 7)
    // お首
    shade(x, P.neck, { lx: 460, ly: 650, lr: 140, edge: 'rgba(14,8,4,0.75)', eb: 16 })
    for (const yy of [650, 674, 698]) line(x, [[436, yy - 6], [500, yy + 6], [564, yy - 6]], 4.5, 'rgba(18,10,6,0.6)')
    for (const yy of [645, 669, 693]) line(x, [[446, yy - 5], [500, yy + 5], [554, yy - 5]], 2.5, 'rgba(214,166,110,0.38)')
    // 袖
    shade(x, P.slvR, { lx: 830, ly: 900, lr: 160, hi: 'rgba(150,108,66,0.75)' })
    fold(x, [[840, 880], [856, 990], [852, 1080]], 7)
    shade(x, P.slvL, { lx: 200, ly: 880, lr: 260, sx: 196, sy: 900, sr: 70 })
    fold(x, [[214, 846], [214, 960], [236, 1080], [280, 1126]], 9); fold(x, [[176, 880], [170, 1000], [196, 1100]], 8); fold(x, [[250, 960], [290, 1050], [326, 1096]], 7)
    // 鋳継ぎの筋（横に薄く）
    x.save(); x.clip(P.torso); x.globalAlpha = 0.22
    for (let yy = 760; yy < 1100; yy += 96) line(x, [[150, yy + 6], [500, yy], [850, yy + 6]], 2.2, 'rgba(14,8,4,0.8)')
    x.restore()
  }
  function drawLap(x) {
    // お膝
    shade(x, P.lap, { lx: 360, ly: 1110, lr: 600, sx: 210, sy: 1140, sr: 120 })
    fold(x, [[150, 1150], [300, 1170], [470, 1188], [640, 1184]], 11)
    fold(x, [[130, 1210], [340, 1236], [540, 1246], [760, 1232], [900, 1204]], 11)
    fold(x, [[300, 1104], [440, 1128], [600, 1130], [760, 1116]], 9)
    fold(x, [[620, 1184], [770, 1160], [900, 1146]], 8)
    fold(x, [[912, 1130], [934, 1180], [918, 1232]], 7)
    fold(x, [[88, 1130], [66, 1180], [82, 1232]], 7)
  }
  // 正座の膝（膝をそろえて前に。体が少し上がった位置で描く）
  // 正座: 体が一段上がり（SEAT_RISE）、膝を前にそろえて太ももは平ら、足は体の下で見えない。横幅は狭い
  const SEAT_RISE = 130, SEAT_HAND_DX = -52
  const lapSR = [[500, 936], [596, 940], [684, 956], [742, 996], [764, 1052], [756, 1108], [724, 1148], [668, 1168], [604, 1162], [548, 1138], [500, 1124]]
  P.lapS = path(p => smoothPath(p, lapSR.concat(mirrorPts(lapSR.slice(1, -1)).reverse()), true))
  function drawLapSeiza(x) {
    // 座面に落ちる膝の影
    x.save(); x.fillStyle = 'rgba(30,18,8,0.45)'; x.beginPath(); x.ellipse(500, 1172, 290, 22, 0, 0, 7); x.fill(); x.restore()
    shade(x, P.lapS, { lx: 400, ly: 1000, lr: 420, sx: 360, sy: 1080, sr: 90 })
    // 太もも（平ら）と、両膝の間の深い谷
    fold(x, [[290, 990], [400, 1004], [600, 1004], [710, 990]], 8)
    fold(x, [[500, 1010], [500, 1070], [500, 1122]], 14)
    fold(x, [[262, 1040], [282, 1100], [330, 1150]], 8); fold(x, [[738, 1040], [718, 1100], [670, 1150]], 8)
    fold(x, [[420, 1020], [430, 1090], [452, 1140]], 6); fold(x, [[580, 1020], [570, 1090], [548, 1140]], 6)
    // ひざ頭の照り（丸く2つ）
    for (const [cx, a] of [[380, 0.5], [620, 0.28]]) { x.save(); x.clip(P.lapS); const g = x.createRadialGradient(cx - 16, 1118, 4, cx, 1128, 74); g.addColorStop(0, `rgba(240,192,132,${a})`); g.addColorStop(1, 'rgba(240,192,132,0)'); x.fillStyle = g; x.fillRect(cx - 80, 1040, 160, 140); x.restore() }
  }
  function drawHandL(x) {
    // 左の御手（膝の上・指が下）
    shade(x, P.forearmL, { lx: 790, ly: 990, lr: 110, edge: 'rgba(14,8,4,0.75)', eb: 16 })
    shade(x, P.handL, { lx: 776, ly: 1080, lr: 170, sx: 772, sy: 1100, sr: 56, edge: 'rgba(14,8,4,0.8)', eb: 14, ex: 4, ey: 6 })
    handLines(x, ...HAND_L)
  }
  function drawFront(x) { drawHandL(x); drawFrontRest(x) }
  function drawFrontRest(x) {
    // 右の御手（上げた手）
    shade(x, P.forearmR, { lx: 280, ly: 880, lr: 150, sx: 276, sy: 900, sr: 40, edge: 'rgba(14,8,4,0.75)', eb: 18 })
    shade(x, P.handR, { lx: 276, ly: 740, lr: 170, sx: 268, sy: 750, sr: 60, edge: 'rgba(14,8,4,0.8)', eb: 14, ex: 4, ey: 6 })
    handLines(x, ...HAND_R)
    // お耳
    shade(x, P.earL, { lx: 316, ly: 450, lr: 130, sx: 314, sy: 460, sr: 44, edge: 'rgba(14,8,4,0.85)', eb: 16 })
    shade(x, P.earR, { lx: 684, ly: 450, lr: 130, hi: 'rgba(150,110,66,0.8)', edge: 'rgba(14,8,4,0.85)', eb: 16 })
    for (const m of [1, -1]) {
      const X = v => m === 1 ? v : 1000 - v
      line(x, [[X(676), 414], [X(688), 450], [X(686), 530], [X(682), 600], [X(676), 640]], 5, 'rgba(14,8,4,0.6)')
      line(x, [[X(670), 644], [X(680), 662], [X(676), 670]], 4, 'rgba(14,8,4,0.5)')
    }
    // お顔
    shade(x, P.face, { lx: 440, ly: 450, lr: 300, sx: 430, sy: 470, sr: 100, edge: 'rgba(14,8,4,0.7)', eb: 34, ex: 10, ey: 10 })
    face(x)
    // 螺髪
    curls(x)
  }
  function drawPetals(x) {
    // 蓮弁（奥の列 → 上 → 下）
    for (const a of PETAL_BK) { const p = path(q => petal(q, ...a)); x.save(); x.globalAlpha = 1; shade(x, p, { base: '#24180f', lx: a[0], ly: a[1] - a[3] * 0.7, lr: a[3] * 0.7, hi: 'rgba(110,78,48,0.7)', edge: 'rgba(8,4,2,0.8)', eb: 14 }); x.restore() }
    for (const list of [PETAL_HI, PETAL_LO]) {
      for (const a of list) { const p = path(q => petal(q, ...a)); const [cx, by, w, h] = a; shade(x, p, { lx: cx - w * 0.22, ly: by - h * 0.62, lr: h * 0.95, sx: cx - w * 0.18, sy: by - h * 0.7, sr: h * 0.32, edge: 'rgba(14,8,4,0.85)', eb: 20 }); petalEngrave(x, a) }
    }
  }
  function drawStatue(x, noise) {
    drawBack(x); drawLap(x); drawFront(x); drawPetals(x)
    // 金属のむら（全体に薄く）
    { const sil = silhouette(SC), nc = mk(W * SC, H * SC), nx = nc.getContext('2d')
      nx.fillStyle = nx.createPattern(noise, 'repeat'); nx.fillRect(0, 0, nc.width, nc.height)
      nx.globalCompositeOperation = 'destination-in'; nx.drawImage(sil, 0, 0)
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.4; x.drawImage(nc, 0, 0); x.restore() }
  }
  // 座り直す演出の層（粗めの細かさで作る。終わりの引きの絵にしか使わない）
  function buildSeat(fs, noise) {
    const lay = fn => { const c = mk(W * fs, H * fs), x = c.getContext('2d'); x.scale(fs, fs); const keep = SC; SC = fs; fn(x); SC = keep
      const nc = mk(c.width, c.height), nx = nc.getContext('2d'); nx.fillStyle = nx.createPattern(noise, 'repeat'); nx.fillRect(0, 0, nc.width, nc.height); nx.globalCompositeOperation = 'destination-in'; nx.drawImage(c, 0, 0)
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.4; x.drawImage(nc, 0, 0); return c }
    const bg = mk(W * fs, H * fs), bx = bg.getContext('2d'); bx.scale(fs, fs); { const keep = SC; SC = fs; drawHall(bx); drawHalo(bx); SC = keep }
    return { sc: fs, rise: SEAT_RISE, handDx: SEAT_HAND_DX, bg, back: lay(drawBack), lap: lay(drawLap), lapS: lay(drawLapSeiza), hand: lay(drawHandL), front: lay(drawFrontRest), pet: lay(drawPetals) }
  }
  function handLines(x, cx, cy, s, dir, flip) {
    const m = flip ? -1 : 1, X = v => cx + v * s * m, Y = v => cy - v * s * dir
    for (const fx of [-16, 0, 16]) line(x, [[X(fx), Y(-32)], [X(fx), Y(-60)]], 2.6, 'rgba(14,8,4,0.6)')
    for (const fx of [-24, -8, 8, 24]) line(x, [[X(fx - 5), Y(-62)], [X(fx + 5), Y(-62)]], 1.8, 'rgba(14,8,4,0.3)')
    line(x, [[X(-24), Y(4)], [X(0), Y(16)], [X(28), Y(8)]], 2.4, 'rgba(14,8,4,0.42)')
    line(x, [[X(30), Y(32)], [X(10), Y(26)], [X(-14), Y(38)]], 2.2, 'rgba(14,8,4,0.35)')
  }
  function petalEngrave(x, [cx, by, w, h, lean]) {
    // 蓮弁の縁どりの細い線（線刻の中身は描かない）
    x.save()
    const q = new Path2D(); const k = 0.74
    q.moveTo(cx - w * 0.16, by - 6)
    q.bezierCurveTo(cx - w * 0.46 * k, by - h * 0.25, cx - w * 0.48 * k, by - h * 0.6, cx + lean * 0.4, by - h * 0.84)
    q.bezierCurveTo(cx + w * 0.48 * k, by - h * 0.6, cx + w * 0.46 * k, by - h * 0.25, cx + w * 0.16, by - 6)
    x.lineWidth = 2.4; x.strokeStyle = 'rgba(14,8,4,0.42)'; x.stroke(q)
    x.translate(-1.5, -2); x.lineWidth = 1.4; x.strokeStyle = 'rgba(232,184,124,0.3)'; x.stroke(q)
    x.translate(1.5, 2)
    line(x, [[cx, by - 10], [cx + lean * 0.2, by - h * 0.5], [cx + lean * 0.55, by - h * 0.88]], 3, 'rgba(232,184,124,0.22)')
    x.restore()
  }
  function face(x) {
    const S = (pts, w, c) => line(x, pts, w, c)
    x.save(); x.clip(P.face)
    // 右側（画面の右）を少し暗く
    const sg = x.createLinearGradient(420, 0, 670, 0)
    sg.addColorStop(0, 'rgba(20,12,6,0)'); sg.addColorStop(1, 'rgba(20,12,6,0.35)')
    x.fillStyle = sg; x.fillRect(330, 320, 350, 340)
    for (const m of [1, -1]) {
      const X = v => m === 1 ? v : 1000 - v
      // 眉の下のくぼみ
      const g = x.createRadialGradient(X(440), 446, 6, X(440), 444, 70)
      g.addColorStop(0, 'rgba(18,10,6,0.5)'); g.addColorStop(1, 'rgba(18,10,6,0)')
      x.fillStyle = g; x.beginPath(); x.ellipse(X(440), 444, 76, 32, 0, 0, Math.PI * 2); x.fill()
      // 頬の照り
      const cg = x.createRadialGradient(X(420), 528, 4, X(420), 528, 86)
      cg.addColorStop(0, m === 1 ? 'rgba(238,190,128,0.42)' : 'rgba(190,140,90,0.14)'); cg.addColorStop(1, 'rgba(200,150,100,0)')
      x.fillStyle = cg; x.fillRect(X(420) - 90, 440, 180, 180)
    }
    // 鼻の影（右へ落ちる）
    const nsh = x.createLinearGradient(504, 0, 548, 0)
    nsh.addColorStop(0, 'rgba(18,10,6,0.45)'); nsh.addColorStop(1, 'rgba(18,10,6,0)')
    x.fillStyle = nsh; x.beginPath(); x.moveTo(504, 420); x.lineTo(530, 520); x.lineTo(552, 540); x.lineTo(504, 536); x.closePath(); x.fill()
    // 鼻すじの光
    const ng = x.createLinearGradient(480, 0, 506, 0)
    ng.addColorStop(0, 'rgba(244,202,146,0)'); ng.addColorStop(0.6, 'rgba(244,202,146,0.55)'); ng.addColorStop(1, 'rgba(244,202,146,0.1)')
    x.fillStyle = ng; x.beginPath(); x.moveTo(488, 424); x.lineTo(504, 424); x.lineTo(508, 512); x.lineTo(482, 512); x.closePath(); x.fill()
    // 口の下とあごのくぼみ
    const mg = x.createRadialGradient(500, 588, 2, 500, 588, 36)
    mg.addColorStop(0, 'rgba(18,10,6,0.45)'); mg.addColorStop(1, 'rgba(18,10,6,0)')
    x.fillStyle = mg; x.fillRect(460, 560, 80, 60)
    x.restore()
    for (const m of [1, -1]) {
      const X = v => m === 1 ? v : 1000 - v
      // 眉（稜線の光と下の影）
      S([[X(492), 418], [X(466), 404], [X(430), 398], [X(394), 404], [X(370), 418]], 9, 'rgba(236,186,124,0.32)')
      S([[X(488), 425], [X(464), 414], [X(430), 410], [X(398), 415], [X(378), 426]], 2.4, 'rgba(14,8,4,0.32)')
      // まぶたのふくらみ
      S([[X(478), 448], [X(452), 440], [X(422), 439], [X(396), 446]], 7, 'rgba(232,182,120,0.3)')
      // 伏せた目
      S([[X(484), 458], [X(458), 452], [X(426), 451], [X(398), 456], [X(386), 462]], 4.2, 'rgba(10,6,3,0.88)')
      S([[X(480), 464], [X(452), 468], [X(424), 467], [X(402), 462]], 2, 'rgba(10,6,3,0.4)')
      S([[X(476), 476], [X(448), 482], [X(420), 478]], 2.4, 'rgba(230,180,120,0.3)')
    }
    // 小鼻
    S([[466, 522], [482, 530], [500, 532], [518, 530], [534, 522]], 4, 'rgba(14,8,4,0.6)')
    S([[464, 518], [470, 508], [480, 506]], 3.2, 'rgba(14,8,4,0.5)'); S([[536, 518], [530, 508], [520, 506]], 3.2, 'rgba(14,8,4,0.62)')
    S([[466, 512], [470, 500]], 3, 'rgba(236,190,130,0.35)')
    // 口
    S([[462, 562], [478, 566], [492, 565], [500, 567], [508, 565], [522, 566], [538, 562]], 3.6, 'rgba(10,6,3,0.75)')
    S([[470, 554], [488, 551], [500, 554], [512, 551], [530, 554]], 5, 'rgba(232,182,120,0.22)')
    S([[476, 580], [500, 586], [524, 580]], 6, 'rgba(232,182,120,0.3)')
    // あごの下のひだ
    S([[462, 630], [500, 638], [538, 630]], 2.6, 'rgba(14,8,4,0.22)')
    // 白毫
    const bg = x.createRadialGradient(495, 408, 1, 500, 412, 13)
    bg.addColorStop(0, '#f6dcaa'); bg.addColorStop(0.5, '#a9784a'); bg.addColorStop(1, '#2a1c12')
    x.fillStyle = bg; x.beginPath(); x.arc(500, 412, 11, 0, Math.PI * 2); x.fill()
  }
  function curls(x) {
    x.save(); x.clip(P.cap)
    x.fillStyle = BR.deep; x.fill(P.cap)
    const r = 11, dx = 23, dy = 20
    let row = 0
    for (let yy = 100; yy < 390; yy += dy, row++) {
      for (let xx = 320 + (row % 2) * dx / 2; xx < 690; xx += dx) {
        const lx = (xx - 420) / 260, ly = (yy - 170) / 260, lit = Math.max(0.12, 1 - Math.hypot(lx, ly) * 0.95)
        const g = x.createRadialGradient(xx - 3.5, yy - 4.5, 0.5, xx, yy, r)
        g.addColorStop(0, `rgba(${200 * lit + 40 | 0},${150 * lit + 30 | 0},${96 * lit + 20 | 0},1)`)
        g.addColorStop(0.55, '#3c2a1c'); g.addColorStop(1, '#120b06')
        x.fillStyle = g; x.beginPath(); x.arc(xx, yy, r, 0, Math.PI * 2); x.fill()
        x.strokeStyle = 'rgba(10,6,3,0.55)'; x.lineWidth = 1.4; x.beginPath(); x.arc(xx + 0.5, yy + 0.5, r * 0.5, 0.3, 4.4); x.stroke()
      }
    }
    // 肉髻の段の影
    line(x, [[392, 182], [440, 166], [500, 160], [560, 166], [608, 182]], 10, 'rgba(8,4,2,0.45)')
    innerShadow(x, P.cap, 'rgba(8,4,2,0.75)', 26, 6, 8)
    x.restore()
  }
  // 像の輪郭（形ごとに塗り重ねる。1つのパスにまとめると、向きが逆の形が重なった所が穴になる）
  const SIL_KEYS = ['cap', 'face', 'earR', 'earL', 'neck', 'torso', 'slvL', 'slvR', 'lap', 'forearmR', 'handR', 'forearmL', 'handL', 'petLo', 'petHi']
  function silhouette(scale, color) {
    const c = mk(W * scale, H * scale), x = c.getContext('2d'); x.scale(scale, scale); x.fillStyle = color || '#fff'
    for (const k of SIL_KEYS) x.fill(P[k])
    return c
  }

  // ---------- 地図（部位・受け皿） ----------
  function buildMaps() {
    const c = mk(GW, GH), x = c.getContext('2d'); x.scale(1 / CELL, 1 / CELL)
    // 後に描いた物が勝つ（手前の物を後に）
    const order = [[13, 'petLo'], [12, 'petHi'], [11, 'lap'], [4, 'torso'], [9, 'slvL'], [10, 'slvR'], [5, 'shL'], [6, 'shR'], [4, 'chest'], [4, 'neck'], [7, 'forearmR'], [7, 'handR'], [8, 'forearmL'], [8, 'handL'], [3, 'earL'], [3, 'earR'], [2, 'face'], [1, 'cap']]
    for (const [id, k] of order) { x.fillStyle = `rgb(${id * 18},0,0)`; x.fill(P[k]) }
    const d = x.getImageData(0, 0, GW, GH).data, part = new Uint8Array(GW * GH)
    for (let i = 0; i < part.length; i++) if (d[i * 4 + 3] > 140) part[i] = Math.max(1, Math.min(13, Math.round(d[i * 4] / 18)))
    // 受け皿: 上が像でなく、下が像の所（上を向いた面）。肩・膝・手・蓮弁の上
    const ledge = new Uint8Array(GW * GH)
    for (let gx = 0; gx < GW; gx++) for (let gy = 1; gy < GH; gy++) {
      const i = gy * GW + gx
      if (!part[i]) continue
      const pid = part[i]
      // 上向きの面になりやすい部位だけ
      const flat = pid === 5 || pid === 6 || pid === 11 || pid === 12 || pid === 13 || pid === 1 || pid === 8 || pid === 9 || pid === 10
      let open = 0
      for (let k = 1; k <= 3; k++) if (gy - k >= 0 && !part[(gy - k) * GW + gx]) open++
      // 手前の部位との境目（例: 膝の上に袖）も少し受ける
      const above = gy > 2 ? part[(gy - 3) * GW + gx] : 0
      if (flat && (open >= 1 || (above && above !== pid && pid === 11))) { for (let k = 0; k < 4 && gy + k < GH; k++) if (part[(gy + k) * GW + gx]) ledge[(gy + k) * GW + gx] = 2 }
    }
    // 面全体でも少し受ける（膝・蓮弁・肩）
    for (let i = 0; i < part.length; i++) if (!ledge[i] && (part[i] === 11 || part[i] === 12 || part[i] === 13 || part[i] === 5 || part[i] === 6)) ledge[i] = 1
    return { part, ledge }
  }

  // ---------- まとめて作る ----------
  let HALO_NOISE = null
  function build(scale) {
    SC = scale
    const noise = noiseCanvas(256, 7, 5, 0.35, 1.0, [255, 255, 255])
    HALO_NOISE = noiseCanvas(128, 23, 5, 0.2, 1.0, [255, 255, 255])
    // 背景＋光背＋像（きれいな状態）
    const base = mk(W * scale, H * scale), bx = base.getContext('2d')
    bx.scale(scale, scale); drawHall(bx); drawHalo(bx)
    // 像の影（光背に落ちる）
    bx.save(); bx.globalAlpha = 0.35; bx.drawImage(silhouette(0.5, '#3a2410'), 26, 18, W, H); bx.restore()
    drawStatue(bx, noise)
    // ほこりの絵: 像の明暗を残して白っぽく
    const dust = mk(W * scale, H * scale), dx = dust.getContext('2d')
    dx.drawImage(base, 0, 0); dx.scale(scale, scale)
    dx.globalCompositeOperation = 'saturation'; dx.fillStyle = 'rgb(128,128,128)'; dx.globalAlpha = 0.85; dx.fillRect(0, 0, W, H)
    dx.globalAlpha = 1; dx.globalCompositeOperation = 'screen'; dx.fillStyle = '#8f8676'; dx.fillRect(0, 0, W, H)
    dx.fillStyle = '#5a5246'; dx.fillRect(0, 0, W, H)
    const grain = noiseCanvas(128, 31, 4, 0.72, 1.0, [255, 250, 240])
    dx.globalCompositeOperation = 'multiply'; dx.fillStyle = dx.createPattern(grain, 'repeat'); dx.fillRect(0, 0, W, H)
    // 綿ぼこりの筋
    dx.globalCompositeOperation = 'source-over'
    const r = rng(99)
    for (let i = 0; i < 2600; i++) {
      const px = 90 + r() * 820, py = 100 + r() * 1350, len = 4 + r() * 12, a = r() * Math.PI
      dx.strokeStyle = r() < 0.5 ? 'rgba(236,230,216,0.35)' : 'rgba(120,110,96,0.25)'; dx.lineWidth = 0.8 + r()
      dx.beginPath(); dx.moveTo(px, py); dx.quadraticCurveTo(px + Math.cos(a) * len * 0.5 + r() * 4, py + Math.sin(a) * len * 0.5 - r() * 4, px + Math.cos(a) * len, py + Math.sin(a) * len); dx.stroke()
    }
    dx.setTransform(1, 0, 0, 1, 0, 0); dx.globalCompositeOperation = 'destination-in'; dx.drawImage(silhouette(scale), 0, 0)
    // 厚いほこり（半分の細かさ）: 白っぽい塊
    const thick = mk(W * scale / 2, H * scale / 2), tx = thick.getContext('2d')
    tx.scale(scale / 2, scale / 2)
    tx.fillStyle = '#cbc2b2'; tx.fillRect(0, 0, W, H)
    const lump = noiseCanvas(128, 57, 5, 0.55, 1.08, [255, 248, 236])
    tx.globalCompositeOperation = 'multiply'; tx.fillStyle = tx.createPattern(lump, 'repeat'); tx.fillRect(0, 0, W, H)
    tx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 900; i++) { const px = r() * W, py = r() * H; tx.fillStyle = r() < 0.5 ? 'rgba(250,246,236,0.5)' : 'rgba(150,140,124,0.35)'; tx.beginPath(); tx.arc(px, py, 1.5 + r() * 4, 0, 7); tx.fill() }
    // 像の明暗を少し残す
    tx.globalCompositeOperation = 'multiply'; tx.globalAlpha = 0.35; tx.drawImage(base, 0, 0, W, H); tx.globalAlpha = 1
    // すす（こびりついた黒い汚れ・泥）: 黒茶のむらと、垂れた筋
    const soot = mk(W * scale / 2, H * scale / 2), sx = soot.getContext('2d')
    sx.scale(scale / 2, scale / 2)
    sx.fillStyle = '#2a2018'; sx.fillRect(0, 0, W, H)
    const sn = noiseCanvas(128, 77, 5, 0.45, 1.25, [255, 236, 210])
    sx.globalCompositeOperation = 'multiply'; sx.fillStyle = sx.createPattern(sn, 'repeat'); sx.fillRect(0, 0, W, H)
    sx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 700; i++) { const px = r() * W, py = r() * H, len = 8 + r() * 40; sx.strokeStyle = r() < 0.5 ? 'rgba(70,56,40,0.35)' : 'rgba(10,8,5,0.4)'; sx.lineWidth = 1 + r() * 2.5; sx.beginPath(); sx.moveTo(px, py); sx.lineTo(px + (r() - 0.5) * 3, py + len); sx.stroke() }
    for (let i = 0; i < 500; i++) { sx.fillStyle = r() < 0.5 ? 'rgba(96,80,58,0.35)' : 'rgba(8,6,4,0.45)'; sx.beginPath(); sx.arc(r() * W, r() * H, 1 + r() * 3.5, 0, 7); sx.fill() }
    const maps = buildMaps()
    // 世界の外まで続く大仏殿（粗い絵。像の絵の外を埋める）
    const HW = 0.3, hall = mk(2400 * HW, 2100 * HW), hx = hall.getContext('2d'); hx.scale(HW, HW); hx.translate(700, 500); drawHall(hx)
    return { W, H, CELL, GW, GH, base, dust, thick, soot, part: maps.part, ledge: maps.ledge, PARTS, sil: silhouette(0.5), buildSeat: fs => buildSeat(fs, noise), hall, hallSc: HW, hallO: [-700, -500], P }
  }

  window.Statue = { build, W, H, CELL, GW, GH, PARTS, rng }
})()
