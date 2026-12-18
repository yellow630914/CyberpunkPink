import type { FxCheckCue, FxGrowCue, FxItemCue, FxMoneyCue } from '@engine/src/shell/fx'
import type { Box, FxNames, Stage } from './types'
import { centerOf, unitSel } from './types'

/** 檢定、錢、拿到東西、基本功提升與特質（樣品「檢定、錢與東西」）：沒有固定的目標元素，落在視窗中上方（錢落在狀態列的錢）。 */

function stageBox(st: Stage): Box {
  const v = st.view()
  return { x: v.x, y: v.y + v.h * 0.18, w: v.w, h: v.h * 0.3 }
}

/**
 * 檢定：只留大成功、大失敗。誰擲的要看得出來——
 * - 那個人在戰場上有卡（含敵人）：字與特效落在他的卡上；
 * - 沒有卡：隊伍裡的人（查得到名字）冒在中上方，字前面寫名字；沒有指定人（主角自己的一擲）照舊冒在中上方；
 * - 沒有卡又查不到名字（敵人不在畫面上）：不冒。
 */
export function playCheck(st: Stage, cue: FxCheckCue, names?: FxNames): void {
  if (cue.act !== 'critical' && cue.act !== 'fumble') return
  const card = cue.actor ? st.find(unitSel(cue.actor)) : null
  const who = cue.actor ? names?.actor?.(cue.actor) : undefined
  if (cue.actor && !card && !who) return
  const at = card ?? stageBox(st)
  const [x, y] = centerOf(at)
  const label = !card && who ? `${who}：` : ''
  const size = card ? 0.8 : 1
  switch (cue.act) {
    case 'critical':
      st.veil(st.color('--fx-gold'), 500, 0.3, card ?? undefined)
      st.cap(`${label}大成功`, st.color('--fx-gold'), { at, ms: 900, size })
      st.burst(x, y, card ? 18 : 30, { col: [st.color('--fx-gold'), st.color('--fx-phys'), st.color('--a')], shape: 'spark', min: 2, max: 8, life: 1 })
      return
    case 'fumble': {
      const cols = [st.color('--danger'), st.color('--fx-net'), st.color('--fx-phys')]
      const v = st.view()
      st.cap(`${label}大失敗`, st.color('--danger'), { at, ms: 900, size })
      st.draw(0.45, (c, k) => {
        c.globalAlpha = 1 - k
        for (let i = 0; i < 7; i++) { c.fillStyle = cols[i % 3]!; c.fillRect(v.x + Math.random() * v.w, v.y + Math.random() * v.h, 40 + Math.random() * 120, 2 + Math.random() * 6) }
      })
    }
  }
}

const moneyBox = (st: Stage): Box => st.find('[data-fx="money"]') ?? stageBox(st)

export function playMoney(st: Stage, cue: FxMoneyCue): void {
  const at = moneyBox(st)
  const [x, y] = centerOf(at)
  const n = Math.abs(cue.amount)
  const text = n > 0 ? n.toLocaleString('en-US') : ''
  if (cue.act === 'in') {
    st.burst(x, y + 20, 12, { col: [st.color('--fx-gold'), st.color('--fx-gold-2')], shape: 'coin', angle: -1.57, spread: 0.9, min: 2, max: 5, grav: 0.15, life: 1, s0: 5, s1: 7 })
    st.cap(text ? `＋${text}` : '＋', st.color('--money-acc'), { at: stageBox(st), ms: 700, size: 0.9 })
  } else {
    // 錢變少：狀態列的錢也有特效（比照拿到錢，反過來——金幣往下掉、紅色的減號浮出來）
    const red = st.color('--danger')
    st.burst(x, y, 10, { col: [red, st.color('--fx-heat-3')], shape: 'coin', angle: 1.57, spread: 0.9, min: 1, max: 3, grav: 0.18, life: 0.9, s0: 5, s1: 7 })
    st.glow(at, red, 700, 0.15)
    if (text) st.float(at, `−${text}`, red, 18, 'down')
    st.cap(text ? `−${text}` : '−', st.color('--money-cash'), { at: stageBox(st), ms: 700, size: 0.9 })
  }
}

export function playItem(st: Stage, cue: FxItemCue, names: FxNames): void {
  const at = stageBox(st)
  const [x, y] = centerOf(at)
  const first = cue.items[0]
  const name = first ? names.item(first) : undefined
  const more = cue.items.length > 1 ? `等 ${cue.items.length} 件` : ''
  st.cap(name ? `拿到：${name}${more}` : '拿到東西', st.color('--g3'), { at, ms: 800, size: 0.8 })
  st.ring(x, y, 90, st.color('--g3'), 0.5, 4)
}

export function playGrow(st: Stage, cue: FxGrowCue, names: FxNames): void {
  const at = stageBox(st)
  const v = st.view()
  const skill = cue.skills[0] ? names.skill(cue.skills[0]) : undefined
  const perk = cue.perks[0] ? names.perk(cue.perks[0]) : undefined
  const text = cue.act === 'skill' ? (skill ? `基本功提升：${skill}` : '基本功提升') : (perk ? `拿到特質：${perk}` : '拿到特質')
  const a = st.color('--a-hi')
  st.veil(`linear-gradient(transparent, ${st.color('--a')})`, 900, 0.5)
  st.cap(text, a, { at, ms: 1000 })
  const cols = [st.color('--a'), st.color('--fx-phys')]
  for (let i = 0; i < 24; i++) st.particle({ x: v.x + Math.random() * v.w, y: v.y + v.h, vy: -(2 + Math.random() * 3), drag: 0.99, life: 1.2, col: cols[i % 2]!, size: 2, shape: 'spark' })
}
