import type { FxCue } from '@engine/src/shell/fx'
import { playBattle } from './battle'
import { playScene } from './scene'
import { liveBox, playLive } from './live'
import { playCheck, playGrow, playItem, playMoney } from './misc'
import { playTransition } from './transition'
import type { Box, FxNames, Stage } from './types'
import { partSel, personSel, unitSel } from './types'

/**
 * 特效播放器（fx-2）：引擎的 FxCue（Game.fx）→ 照欄位畫在 Stage 上。
 * - 只編排：哪一拍出哪種特效是引擎的固定表，這裡照 cue 的 family／act／elem／result／hits／parts 對到畫法，不判斷任何規則。
 * - 同一份報告的特效依拍子順序稍微錯開播（不全疊在同一瞬間）；找不到目標元素的那一筆略過；任何一筆出錯都不影響其他筆、也不丟出去。
 * - 「減少動態」（reduced() 為真）：不跑粒子、位移、淡出、轉場，只對目標留一個極短的純色提示（tint）；沒有目標的類（檢定、錢、轉場……）不做。
 * - 特效只是疊在上面的一層：不擋任何操作、不延後任何流程（play 立刻回來，排程用 Stage.later）。
 */
export interface FxPlayer {
  play(cues: readonly FxCue[]): void
  stop(): void
}

/** 一次 play 的錯開：每一筆晚一點點；總共不超過 MAX_SPAN 毫秒。 */
const STEP_MS = 240
const MAX_SPAN_MS = 2400
/** 減少動態的提示長度（毫秒）；沒有動畫，到時間就拿掉 */
export const TINT_MS = 160

export function createFxPlayer(o: { stage: Stage; reduced: () => boolean; names: FxNames; onError?: (e: unknown) => void }): FxPlayer {
  const st = o.stage
  return {
    play(cues) {
      if (cues.length === 0) return
      const reduced = o.reduced()
      // 戰鬥：倒下的卡這一步就從畫面上拿掉了；先在原位留殘影，命中與倒下的特效才有東西可打
      if (!reduced && cues.some((c) => c.family === 'battle')) { try { st.hold?.() } catch (e) { o.onError?.(e) } }
      const step = reduced ? 0 : Math.min(STEP_MS, MAX_SPAN_MS / cues.length)
      sorted(cues).forEach((cue, i) => {
        const run = (): void => {
          try { if (reduced) reducedCue(st, cue); else dispatch(st, cue, o.names) } catch (e) { o.onError?.(e) }
        }
        if (i === 0 || step === 0) run()
        else st.later(Math.round(i * step), run)
      })
    },
    stop() { st.clear() },
  }
}

/**
 * 開戰的轉場排在這一批的最後：報告的整份轉場在前、逐拍的檢定在後，檢定字會在轉場清字（sweepText）之後才出現，帶進戰鬥畫面。
 * 開戰排到最後，這一批的檢定字先出、開戰一出就清掉。其餘順序不動。
 */
function sorted(cues: readonly FxCue[]): FxCue[] {
  const isBattleStart = (c: FxCue): boolean => c.family === 'transition' && c.act === 'battle'
  return [...cues.filter((c) => !isBattleStart(c)), ...cues.filter(isBattleStart)]
}

function dispatch(st: Stage, cue: FxCue, names: FxNames): void {
  switch (cue.family) {
    case 'battle': return playBattle(st, cue)
    case 'scene': return playScene(st, cue)
    case 'live': return playLive(st, cue)
    case 'check': return playCheck(st, cue, names)
    case 'money': return playMoney(st, cue)
    case 'item': return playItem(st, cue, names)
    case 'grow': return playGrow(st, cue, names)
    case 'transition': return playTransition(st, cue, names)
  }
}

/** 減少動態：只留顏色提示。顏色是語意色（傷害 --hp、治療 --ok、場景 --a、直播的金／紅）。 */
function reducedCue(st: Stage, cue: FxCue): void {
  const tint = (box: Box | null, token: string): void => { if (box) st.tint(box, st.color(token), TINT_MS) }
  switch (cue.family) {
    case 'battle': {
      const token = cue.result === 'crit' ? '--warn' : cue.result === 'heal' ? '--ok' : cue.result === 'overload' ? '--load'
        : cue.result === 'down' || cue.result === 'ally_down' ? '--ink-3' : cue.result === 'hit' || cue.result === 'graze' ? '--hp' : null
      if (!token) return
      const ids = cue.hits ? cue.hits.filter((h) => h.result !== 'miss').map((h) => h.unit) : cue.targets
      for (const id of ids) tint(st.find(unitSel(id)), token)
      return
    }
    case 'scene': {
      const ids = [...(cue.act === 'climax' || cue.act === 'init_swap' ? [cue.actor] : cue.targets)]
      for (const id of ids) if (id) tint(st.find(personSel(id)), '--a')
      if (cue.act === 'link') for (const p of cue.parts ?? []) { tint(st.find(partSel(p.by, p.part)), '--a'); tint(st.find(partSel(p.to, p.their)), '--a') }
      return
    }
    case 'live':
      if (cue.act === 'flood') return
      tint(liveBox(st), cue.act === 'flame' ? '--danger' : '--fx-gold')
      return
    default:
  }
}
