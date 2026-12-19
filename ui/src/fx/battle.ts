import type { FxBattleCue, FxHit } from '@engine/src'
import type { Box, Stage } from './types'
import { cellSel, centerOf, unitSel } from './types'

/** 戰鬥特效（樣品「戰鬥：攻擊屬性 × 動作類型 × 結果」）：落在 BattleBoard 的單位卡（data-unit）上；照 cue 的欄位畫，不在這裡判斷規則。 */

/** 屬性（傷害類型 id）→ 代幣；沒有屬性的拍子用物理的白。 */
const ELEM_TOKENS: Record<string, string[]> = {
  physical: ['--fx-phys', '--fx-phys-2'],
  thermal: ['--fx-heat', '--fx-heat-2', '--fx-heat-3'],
  em: ['--fx-em', '--fx-em-2', '--fx-em-3'],
  neural: ['--fx-neural', '--fx-neural-2', '--fx-neural-3'],
  pleasure: ['--fx-pleasure', '--fx-pleasure-2', '--fx-pleasure-3'],
}
export function elemColors(st: Stage, elem: string | null): { main: string; cols: string[] } {
  const cols = (ELEM_TOKENS[elem ?? ''] ?? ELEM_TOKENS.physical!).map((t) => st.color(t))
  return { main: cols[0]!, cols }
}

/** 單位卡的位置（找不到的略過） */
const boxOf = (st: Stage, id: string | null): Box | null => (id ? st.find(unitSel(id)) : null)

/** 出手的一邊到被打的一邊：彈道、斬擊、拋物線、碼流、光環。回傳「多久之後到」(ms)。 */
function travel(st: Stage, act: string, actor: string | null, from: Box | null, to: Box, col: string): number {
  const [x1, y1] = centerOf(to)
  const [x0, y0] = from ? centerOf(from) : [x1 - 180, y1]
  switch (act) {
    case 'shoot': {
      st.draw(0.12, (c, k) => {
        const t = Math.min(1, k * 3)
        c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 3; c.beginPath()
        c.moveTo(x0 + 30, y0 - 10); c.lineTo(x0 + 30 + (x1 - x0 - 30) * t, y0 - 10 + (y1 - y0 + 10) * t); c.stroke()
      })
      st.burst(x0 + 34, y0 - 10, 6, { col: st.color('--fx-gold'), angle: 0, spread: 0.5, min: 2, max: 4, life: 0.2 })
      return 90
    }
    case 'melee': {
      if (actor) st.lunge(unitSel(actor), (x1 - x0) * 0.35, (y1 - y0) * 0.35)
      st.later(170, () => st.draw(0.25, (c, k) => {
        c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 6 * (1 - k) + 1; c.beginPath()
        c.arc(x1, y1, 40, -2.2 + k * 0.6, -0.2 + k * 1.2); c.stroke()
      }))
      return 170
    }
    case 'area': {
      st.draw(0.35, (c, k) => {
        c.globalAlpha = 1; c.fillStyle = col; c.beginPath()
        c.arc(x0 + (x1 - x0) * k, y0 - 90 * Math.sin(Math.PI * k), 6, 0, 7); c.fill()
      })
      return 340
    }
    case 'hack': {
      const chars = '01アイウ<>/#'.split('')
      for (let i = 0; i < 14; i++) {
        st.later(i * 18, () => st.particle({
          x: x0 + 20, y: y0 - 20 + (Math.random() - 0.5) * 40, vx: (x1 - x0) / 26, vy: (Math.random() - 0.5) * 0.6,
          drag: 1, life: 0.45, col, size: 14, shape: 'glyph', ch: chars[i % chars.length],
        }))
      }
      return 420
    }
    case 'skill': {
      st.ring(x0, y0, 60, col, 0.35, 3)
      return 250
    }
    default:
      return 0
  }
}

/** 屬性的衝擊（樣品 impact）。 */
function impact(st: Stage, elem: string | null, act: string, crit: boolean, to: Box): void {
  const [x, y] = centerOf(to)
  const { main, cols } = elemColors(st, elem)
  switch (elem) {
    case 'thermal':
      st.burst(x, y, 22, { col: cols, min: 1, max: 4, grav: -0.08, life: 1.1, s0: 2, s1: 6 })
      st.burst(x, y + 30, 10, { col: cols[0]!, angle: -1.57, spread: 0.6, min: 1, max: 3, grav: -0.05, life: 1.4, s0: 1, s1: 3 })
      break
    case 'em':
      st.draw(0.35, (c, k) => {
        c.globalAlpha = 1 - k; c.strokeStyle = main; c.lineWidth = 2
        for (let j = 0; j < 3; j++) {
          let px = x - 50; let py = y + (Math.random() - 0.5) * 80
          c.beginPath(); c.moveTo(px, py)
          for (let s = 0; s < 6; s++) { px += 18; py += (Math.random() - 0.5) * 32; c.lineTo(px, py) }
          c.stroke()
        }
      })
      st.burst(x, y, 12, { col: cols, shape: 'spark', min: 3, max: 8, life: 0.4 })
      break
    case 'neural':
      for (let j = 0; j < 3; j++) st.later(j * 110, () => st.ring(x, y, 70, main, 0.6, 3))
      st.burst(x, y, 8, { col: cols, min: 0.5, max: 2, life: 1 })
      break
    case 'pleasure':
      st.burst(x, y, 14, { col: cols, shape: 'heart', min: 1, max: 3, grav: -0.06, life: 1.2, s0: 8, s1: 14, spin: true })
      st.ring(x, y, 60, main, 0.6, 3)
      break
    default:
      st.burst(x, y, crit ? 26 : 14, { col: cols, shape: 'shard', min: 2, max: 7, grav: 0.25, spin: true, life: 0.7 })
  }
  if (act === 'area') st.ring(x, y, 90, st.color('--fx-phys'), 0.5, 6)
}

/** 一個對象上的一擊結果：命中白閃與震動、要害、擦傷、沒打中（殘影）。 */
function land(st: Stage, cue: FxBattleCue, id: string, to: Box, result: string, amount: number | undefined, main: string, load?: number): void {
  const sel = unitSel(id)
  const num = amount !== undefined && amount > 0 ? `-${amount}` : ''
  // 感載上升不是扣血：自己的顏色、冒正數（和傷害的負數分開）
  const loadUp = (): void => { if (load !== undefined && load > 0) st.float(to, `感載 +${load}`, st.color('--load'), 16) }
  if (result === 'miss') {
    st.dodge(sel)
    st.float(to, '沒打中', st.color('--fx-soft'), 18)
    return
  }
  impact(st, cue.elem, cue.act, result === 'crit', to)
  if (result === 'graze') {
    st.float(to, num ? `擦傷 ${num}` : '擦傷', st.color('--fx-soft'), 18)
    loadUp()
    return
  }
  st.flash(sel)
  st.shake(sel)
  if (result === 'crit') {
    st.veil(st.color('--fx-phys'), 260, 0.4, to)
    st.cap('要害！', main, { at: to, size: 1.4 })
    if (num) st.float(to, num, main, 34)
    loadUp()
    return
  }
  if (num) st.float(to, num, main, cue.act === 'area' ? 20 : 24)
  loadUp()
}

export function playBattle(st: Stage, cue: FxBattleCue): void {
  const { main, cols } = elemColors(st, cue.elem)
  const actorBox = boxOf(st, cue.actor)
  const res = cue.result
  const targets = cue.targets.map((id) => ({ id, box: boxOf(st, id) })).filter((t): t is { id: string; box: Box } => t.box !== null)
  const first = targets[0]

  // 範圍：一次打到 hits 的每一張卡
  if (cue.hits && cue.hits.length > 0) {
    const hits = cue.hits.map((h: FxHit) => ({ h, box: boxOf(st, h.unit) })).filter((x): x is { h: FxHit; box: Box } => x.box !== null)
    if (hits.length === 0) return
    const delay = travel(st, 'area', cue.actor, actorBox, hits[0]!.box, main)
    hits.forEach(({ h, box }, i) => st.later(delay + i * 70, () => land(st, cue, h.unit, box, h.result, h.amount, main, h.load)))
    return
  }

  if (res === 'hit' || res === 'crit' || res === 'graze' || res === 'miss') {
    if (!first) return
    const delay = travel(st, cue.act, cue.actor, actorBox, first.box, main)
    st.later(delay, () => land(st, cue, first.id, first.box, res, cue.amount, main, cue.load))
    return
  }

  if (res === 'heal') {
    for (const t of targets) {
      const [x, y] = centerOf(t.box)
      st.burst(x, y + 30, 16, { col: [st.color('--fx-heal'), st.color('--fx-heal-2')], angle: -1.57, spread: 0.5, min: 1, max: 3, grav: -0.02, life: 1.1 })
      st.flash(unitSel(t.id), st.color('--fx-heal'))
      if (cue.amount) st.float(t.box, `+${cue.amount}`, st.color('--fx-heal'), 22)
    }
    return
  }

  if (res === 'status') {
    const col = cue.elem ? main : st.color('--fx-lilac')
    for (const t of targets) {
      const [x, y] = centerOf(t.box)
      st.draw(0.3, (c, k) => { c.globalAlpha = 1 - k * 0.5; c.fillStyle = col; c.font = '900 26px sans-serif'; c.fillText('▼', x - 10, y - 110 + k * 60) })
      st.ring(x, y, 50, col, 0.4, 3)
    }
    return
  }

  // 遮蔽／防火牆：落在被打的那一格（照格子找，不看出手的人）
  if (res.startsWith('cover_')) {
    const cell = cue.cell ? cellSel(cue.cell.side, cue.cell.slot) : null
    const at = cell ? st.find(`${cell} [data-cover]`) ?? st.find(cell) : null
    if (!at) return
    const [x, y] = centerOf(at)
    if (res === 'cover_raise') {
      st.ring(x, y, 60, st.color('--ok'), 0.45, 3)
      st.flash(`${cell} [data-cover]`, st.color('--ok'))
      return
    }
    st.flash(`${cell} [data-cover]`, main)
    st.shake(`${cell} [data-cover]`)
    st.burst(x, y, res === 'cover_break' ? 18 : 8, { col: cols, shape: 'shard', min: 1.5, max: res === 'cover_break' ? 6 : 4, grav: 0.2, spin: true, life: 0.7 })
    st.ring(x, y, res === 'cover_break' ? 80 : 50, main, 0.4, 3)
    if (res === 'cover_hit' && cue.amount) st.float(at, `-${cue.amount}`, st.color('--fx-soft'), 18)
    return
  }

  // 倒下：卡片還在（殘影）的時候白閃、震一下、碎成碼，再淡出；這一步之後卡片才從戰場上拿掉
  if (res === 'down' || res === 'ally_down') {
    for (const t of targets) {
      const [x, y] = centerOf(t.box)
      const sel = unitSel(t.id)
      st.flash(sel)
      st.shake(sel)
      st.later(120, () => {
        st.fade(sel)
        st.burst(x, y, 20, { col: [st.color('--fx-neural-2'), st.color('--fx-phys')], shape: 'glyph', chars: '█▓▒░'.split(''), min: 0.5, max: 2, life: 1, s0: 10, s1: 16 })
      })
    }
    return
  }

  if (res === 'overload') {
    const col = st.color('--fx-pleasure')
    for (const t of targets) {
      st.veil(`radial-gradient(ellipse, transparent 40%, ${col})`, 900, 0.9, t.box)
      // 大字放卡片上半、小數字放下半（卡上本來就有感載與防火牆的數字，不要被大字蓋住）
      const half = t.box.h / 2
      st.cap('過載', col, { at: { x: t.box.x, y: t.box.y, w: t.box.w, h: half } })
      if (cue.amount) st.float({ x: t.box.x, y: t.box.y + half, w: t.box.w, h: half }, loadText(cue.amount), col, 22)
    }
    return
  }

  if (res === 'load') {
    for (const t of targets) if (cue.amount) st.float(t.box, loadText(cue.amount), st.color('--load'), 16)
    return
  }

  // 技能、支援與其他（遮蔽、移動、召喚、道具……）：出手的一邊亮一圈，對象有就也亮一圈，不寫數字
  const at = actorBox ?? first?.box
  if (!at) return
  const [x, y] = centerOf(at)
  st.ring(x, y, 60, cue.act === 'skill' ? main : st.color('--fx-soft'), 0.45, 3)
  if (cue.act === 'skill') st.burst(x, y, 8, { col: cols, min: 0.5, max: 2, life: 0.8, grav: -0.03 })
  if (first && first.box !== at) { const [tx, ty] = centerOf(first.box); st.later(200, () => st.ring(tx, ty, 50, main, 0.4, 3)) }
}

/** 感載飄字：正數寫「+N」、負數寫「−N」（0kx-C：以前負數接在固定的「+」後面成了「+-1」） */
export const loadText = (n: number): string => `感載 ${n < 0 ? '−' : '+'}${Math.abs(n)}`
