import type { FxLiveCue } from '@engine/src/shell/fx'
import type { Box, Stage } from './types'
import { centerOf } from './types'

/** 直播特效（樣品「直播」）：落在直播列（data-fx="live"），找不到就用整個視窗。 */
const WORDS = ['8888', '♥♥♥', '！！', '草', '+1', '好耶']

export function liveBox(st: Stage): Box { return st.find('[data-live-bar]') ?? st.view() }

export function playLive(st: Stage, cue: FxLiveCue): void {
  const at = liveBox(st)
  const [x, y] = centerOf(at)
  const v = st.view()
  const gold = [st.color('--fx-gold'), st.color('--fx-gold-2')]
  switch (cue.act) {
    case 'tip':
      if (cue.size === 'big') {
        for (let i = 0; i < 30; i++) st.particle({ x: v.x + Math.random() * v.w, y: -10, vx: (Math.random() - 0.5), vy: 2 + Math.random() * 3, drag: 1, grav: 0.05, life: 1.6, col: gold[i % 2]!, size: 5 + Math.random() * 3, shape: 'coin' })
        st.cap(cue.amount ? `＄${cue.amount.toLocaleString('en-US')} 大額斗內！` : '大額斗內！', gold[0]!, { at, ms: 1000 })
      } else {
        st.burst(x, y, 8, { col: gold, shape: 'coin', min: 1, max: 3, grav: 0.1, life: 0.9, s0: 5, s1: 7 })
        if (cue.amount) st.float(at, `＄${cue.amount.toLocaleString('en-US')}`, gold[0]!, 18)
      }
      return
    case 'flood': {
      const cols = [st.color('--fx-phys'), st.color('--fx-pleasure-2'), st.color('--fx-em')]
      for (let i = 0; i < 22; i++) {
        st.later(i * 40, () => st.particle({ x: at.x + at.w + 20, y: at.y + 14 + Math.random() * Math.max(20, at.h * 0.8), vx: -(4 + Math.random() * 4), vy: 0, drag: 1, life: 1.6, col: cols[i % 3]!, size: 15, shape: 'glyph', ch: WORDS[i % WORDS.length] }))
      }
      return
    }
    case 'goal':
      st.veil(st.color('--fx-gold'), 700, 0.4, at)
      st.cap('今晚目標達成', gold[0]!, { at, ms: 1100 })
      st.burst(x, y, 30, { col: [gold[0]!, st.color('--a'), st.color('--fx-phys')], shape: 'shard', min: 2, max: 7, grav: 0.1, life: 1.3, spin: true })
      return
    case 'flame': {
      const red = st.color('--fx-heat-3')
      const hot = [red, st.color('--fx-heat')]
      st.veil(`linear-gradient(transparent, ${red})`, 1200, 0.7, at)
      for (let i = 0; i < 24; i++) st.particle({ x: at.x + Math.random() * at.w, y: at.y + at.h, vx: (Math.random() - 0.5) * 0.6, vy: -(1 + Math.random() * 2), drag: 0.99, life: 1.3, col: hot[i % 2]!, size: 3 + Math.random() * 4 })
      st.cap('留言區炎上中', st.color('--warn'), { at, ms: 1000 })
    }
  }
}
