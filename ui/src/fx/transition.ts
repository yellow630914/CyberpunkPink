import type { FxTransitionCue } from '@engine/src/shell/fx'
import type { Box, FxNames, Stage } from './types'

/** 情境轉場（樣品「情境轉場」，不含日夜切換）。進街區落在地圖框（data-fx="map"）中間，其餘蓋整個視窗。 */
export function playTransition(st: Stage, cue: FxTransitionCue, names: FxNames): void {
  const v = st.view()
  // 換畫面：上一個畫面還沒播完的浮字不帶過去（過礁大失敗的字帶進戰鬥，和「遭遇！」疊在一起）
  st.sweepText?.()
  switch (cue.act) {
    case 'block': {
      const map: Box = st.find('[data-fx="map"]') ?? v
      const block = cue.block ? names.block(cue.block) : undefined
      const district = cue.district ? names.district(cue.district) : undefined
      // 大字寫街區名，小字寫它在哪一區（加區別）；只有一個名字就只寫那一個
      const title = block ?? district
      if (!title) return
      st.title(map, title, block && district ? district : '')
      return
    }
    case 'dive': {
      const net = st.color('--fx-net')
      const deep = st.color('--fx-dive')
      st.draw(1.1, (c, k, view) => {
        c.globalAlpha = 1; c.fillStyle = deep; c.globalAlpha = Math.min(1, k * 1.6); c.fillRect(view.x, view.y, view.w, view.h)
        c.strokeStyle = net; c.globalAlpha = 1 - k
        for (let i = 0; i < 8; i++) { const y = ((i / 8) * view.h + k * 600) % view.h; c.beginPath(); c.moveTo(0, y); c.lineTo(view.w, y); c.stroke() }
      })
      st.later(500, () => st.cap('// 內海 已連線', net, { ms: 900 }))
      return
    }
    case 'jack_out': {
      st.veil(st.color('--fx-black'), 700, 1)
      const white = st.color('--fx-phys')
      st.draw(0.2, (c, k, view) => { c.globalAlpha = 1; c.fillStyle = white; c.fillRect(0, view.h / 2 - 2 * (1 - k), view.w, 4 * (1 - k) + 1) })
      return
    }
    case 'battle':
      st.veil(st.color('--danger'), 500, 0.5)
      st.cap('遭遇！', st.color('--warn'), { ms: 500 })
      return
    case 'scene':
      st.veil(`radial-gradient(ellipse, color-mix(in srgb, ${st.color('--fx-pleasure')} 55%, transparent), ${st.color('--fx-scene-veil')})`, 1400, 1)
      st.cap('♥', st.color('--fx-pleasure'), { ms: 1000 })
      return
    case 'live':
      st.veil(st.color('--danger'), 400, 0.25)
      st.cap('● LIVE', st.color('--danger'), { ms: 900 })
      return
    case 'quest': {
      const q = cue.quest ? names.quest(cue.quest) : undefined
      st.banner(q ? `任務：${q}` : '任務開始', st.color('--fx-gold'))
    }
  }
}
