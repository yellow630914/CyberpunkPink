import { defineStore } from 'pinia'
import { nextTick, watch } from 'vue'
import type { Report } from '@engine/src/core'
import type { FxCue } from '@engine/src'
import { useEngine } from './engine'
import { createFxPlayer, type FxPlayer } from '../fx/player'
import { createDomStage } from '../fx/domStage'
import type { FxNames, Stage } from '../fx/types'
import { reducedMotion } from '../lib/motion'

/**
 * 特效層（fx-2；dev/work/fx-plan.md）：和音效（stores/audio.ts）同一個入口——新提交的報告（engine.feed）才播，讀檔與回退不播。
 * 這裡只編排：把報告交給引擎的 Game.fx 換成特效提示，再交給播放器（ui/src/fx/player.ts）；怎麼畫、畫在哪是播放器與 Stage 的事。
 * 特效只是疊在畫面上的一層（pointer-events: none），不擋操作、不延後流程；「減少動態」任一來源開著時只留極短的顏色提示。
 */
export function fxNames(e: ReturnType<typeof useEngine>): FxNames {
  const by = (kind: string) => (id: string): string | undefined => e.contentName(kind, id)
  return { block: by('block'), district: by('district'), quest: by('quest'), item: by('item'), skill: by('skill'), perk: by('perk'), actor: (id) => e.state.actors[id]?.name }
}

const hasDom = typeof window !== 'undefined' && typeof document !== 'undefined'

export const useFx = defineStore('fx', () => {
  const engine = useEngine()
  let player: FxPlayer | null = null
  /** 交給播放器的提示，最近一批（除錯與測試看；不進存檔） */
  let lastCues: FxCue[] = []
  let custom = false
  let stage: Stage | null = null

  /** 播放器：沒有瀏覽器（測試、伺服端）時不建 */
  function playerOf(): FxPlayer | null {
    if (player || custom || !hasDom) return player
    stage = createDomStage()
    player = createFxPlayer({ stage, reduced: reducedMotion, names: fxNames(engine) })
    return player
  }
  /** 目前的舞台（沒有瀏覽器、換了播放器的測試是 null）。第一次要記單位卡時才建 */
  function playerStage(): Stage | null {
    if (!stage && !custom && hasDom) playerOf()
    return stage
  }

  /** 把一批新提交的報告換成提示交給播放器；回傳交出去的提示。介面的播放器可以換（測試傳假的）。 */
  function onReports(reports: readonly Report[], using: FxPlayer | null = playerOf()): FxCue[] {
    let cues: FxCue[] = []
    try { cues = engine.fx.cues(reports) } catch { cues = [] }
    lastCues = cues
    // 戰鬥與場景的特效畫在頁面上：這時開著的設定、讀檔等視窗要蓋住它。買東西、檢定這些在視窗裡做的照舊畫在最上面
    stage?.under?.(engine.inBattle || engine.scene.active())
    if (cues.length > 0) using?.play(cues)
    return cues
  }

  // 新的報告套用到畫面之前，先記下單位卡的位置與樣子（倒下的卡這一步就從畫面上拿掉，特效要靠這個記錄找位置、留殘影）
  watch(() => engine.feed.seq, () => { try { playerStage()?.snapshot?.() } catch { /* 沒有畫面就不記 */ } }, { flush: 'pre' })
  // 新提交的報告才播（engine.feed 只在提交時換；讀檔、開新局、回退不經過這裡）。等這一步的畫面更新完（單位卡、場景人物卡都換成新的）再找目標
  watch(() => engine.feed.seq, () => {
    const reports = engine.feed.reports
    void nextTick(() => { onReports(reports) })
  }, { flush: 'post' })

  /** 換播放器（測試傳假的；null 是不播） */
  function use(p: FxPlayer | null): void { player = p; custom = true }

  return { onReports, use, last: () => lastCues, stop: () => player?.stop() }
})
