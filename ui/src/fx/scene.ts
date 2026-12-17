import type { FxSceneCue } from '@engine/src/shell/fx'
import type { Box, Stage } from './types'
import { centerOf, partSel, personSel } from './types'

/** 成人場景特效（樣品「成人場景：動作回饋」）：落在 ScenePerson 的人物卡（data-actor-id）與部位（data-part）上；柔和路線：光暈、心跳、愛心，不畫露骨圖像。 */

const pinks = (st: Stage): string[] => [st.color('--fx-pleasure'), st.color('--fx-pleasure-2'), st.color('--fx-pleasure-3')]
const personBox = (st: Stage, id: string | null): Box | null => (id ? st.find(personSel(id)) : null)
/** 部位的位置；這個部位畫不出來（精簡版、被收起來）就用人物卡 */
const partBox = (st: Stage, id: string, part: string): Box | null => st.find(partSel(id, part)) ?? personBox(st, id)

export function playScene(st: Stage, cue: FxSceneCue): void {
  const pk = pinks(st)
  const actor = personBox(st, cue.actor)
  const target = personBox(st, cue.targets[0] ?? null)
  const both = target ?? actor
  switch (cue.act) {
    case 'lead': {
      if (!both) return
      const [x, y] = centerOf(both)
      st.ring(x, y, 70, st.color('--fx-pleasure'), 0.5, 5)
      return
    }
    case 'yield': {
      const at = actor ?? target
      if (!at) return
      const [x, y] = centerOf(at)
      st.burst(x, y, 12, { col: [st.color('--fx-lilac'), st.color('--fx-pleasure-3')], min: 0.5, max: 2, grav: -0.03, life: 1.2 })
      return
    }
    case 'tease': {
      if (!both) return
      const [x, y] = centerOf(both)
      st.burst(x, y - 20, 8, { col: pk, shape: 'heart', min: 1, max: 2.5, grav: -0.05, life: 1, s0: 7, s1: 11, spin: true })
      return
    }
    case 'hold': {
      const at = actor ?? target
      if (!at) return
      const [x, y] = centerOf(at)
      const col = st.color('--fx-heal')
      st.draw(0.6, (c, k) => { c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 50 - k * 14, 0, 7); c.stroke() })
      return
    }
    case 'position': {
      const at = st.find('[data-position]') ?? st.view()
      st.veil(st.color('--fx-scene-veil'), 500, 0.7)
      st.cap('換體位', st.color('--fx-pleasure-2'), { at, ms: 500 })
      return
    }
    case 'link': return playLink(st, cue, pk)
    case 'talk': {
      const at = actor ?? target
      if (!at) return
      const [x, y] = centerOf(at)
      st.draw(0.9, (c, k) => { c.globalAlpha = 1 - k; c.fillStyle = pk[2]!; c.font = '700 18px sans-serif'; c.fillText('…♡', x + 20, y - 60 - k * 20) })
      return
    }
    case 'climax': {
      const at = actor ?? target
      if (!at) return
      const [x, y] = centerOf(at)
      st.veil(`radial-gradient(ellipse, ${pk[2]}, ${pk[0]} 60%, transparent)`, 1400, 0.9, at)
      for (let j = 0; j < 3; j++) st.later(j * 160, () => st.ring(x, y, 120, pk[0]!, 0.8, 4))
      st.burst(x, y, 26, { col: pk, shape: 'heart', min: 1, max: 5, grav: -0.04, life: 1.6, s0: 8, s1: 16, spin: true })
      st.cap('餘韻', pk[1]!, { at, ms: 1100 })
      return
    }
    case 'init_swap': {
      const at = actor ?? target
      if (!at) return
      const [x, y] = centerOf(at)
      st.ring(x, y, 60, st.color('--ok'), 0.5, 3)
      st.cap('主動權易手', st.color('--ok'), { at, ms: 800, size: 0.7 })
      return
    }
    default: {
      // 沒有接部位的技能與道具
      const at = target ?? actor
      if (!at) return
      const [x, y] = centerOf(at)
      st.ring(x, y, 60, pk[0]!, 0.5, 3)
      st.burst(x, y, 6, { col: pk, min: 0.5, max: 2, life: 0.9, grav: -0.03 })
    }
  }
}

/** 建立連接（樣品第 2 版）：雙方部位亮粉、光帶加流動光點、心跳脈衝、卡片泛紅、愛心。 */
function playLink(st: Stage, cue: FxSceneCue, pk: string[]): void {
  const list = cue.parts && cue.parts.length > 0 ? cue.parts : null
  if (!list) return
  let first = true
  for (const p of list) {
    const a = partBox(st, p.by, p.part)
    const b = partBox(st, p.to, p.their)
    if (!a || !b) continue
    const pa = centerOf(a)
    const pb = centerOf(b)
    st.glow(a, pk[0]!, 2600, 0.35)
    st.glow(b, pk[0]!, 2600, 0.35)
    if (first) {
      first = false
      const ca = personBox(st, p.by)
      const cb = personBox(st, p.to)
      if (ca) st.glow(ca, pk[0]!, 1400, 0.12)
      if (cb) st.glow(cb, pk[0]!, 1400, 0.12)
    }
    const cx = (pa[0] + pb[0]) / 2
    const cy = Math.min(pa[1], pb[1]) - 60
    st.draw(2.4, (c, k) => {
      const grow = Math.min(1, k * 2.2)
      const fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
      const bx = (t: number): number => (1 - t) ** 2 * pa[0] + 2 * (1 - t) * t * cx + t * t * pb[0]
      const by = (t: number): number => (1 - t) ** 2 * pa[1] + 2 * (1 - t) * t * (cy + Math.sin(k * 9) * 8) + t * t * pb[1]
      c.lineCap = 'round'
      for (const [w, col, al] of [[10, pk[0]!, 0.18], [5, pk[1]!, 0.4], [2, pk[2]!, 0.9]] as Array<[number, string, number]>) {
        c.globalAlpha = fade * al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pa[0], pa[1])
        for (let t = 0.04; t <= grow; t += 0.04) c.lineTo(bx(t), by(t))
        c.stroke()
      }
      c.globalAlpha = fade; c.fillStyle = pk[2]!
      for (let n = 0; n < 3; n++) { const t = ((k * 1.4 + n / 3) % 1) * grow; c.beginPath(); c.arc(bx(t), by(t), 3.5, 0, 7); c.fill() }
      for (const q of [pa, pb]) {
        const pulse = 1 + 0.35 * Math.max(0, Math.sin(k * 20))
        c.globalAlpha = fade * 0.35; c.fillStyle = pk[0]!; c.beginPath(); c.arc(q[0], q[1], 14 * pulse, 0, 7); c.fill()
      }
    })
    st.later(700, () => st.burst(pb[0], pb[1], 8, { col: pk, shape: 'heart', min: 0.5, max: 1.6, grav: -0.05, life: 1.4, s0: 6, s1: 10, spin: true }))
  }
}
