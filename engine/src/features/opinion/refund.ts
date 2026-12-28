// 「重來這一場」把開戰時扣掉的素材次數退回去（M7-media-gaps 第二節；OPINION 第 3 節；暫定）。
// 開戰時 bring 的每件料經 media.spend（how 'deck'）扣一次，扣的變更在 opinion 快照之後；重來回到快照時 media 保留回去之前的素材庫，次數不會自己回來，
// 介面再用快照的 setup 開一次又扣一次。這裡回答 media 的掛點 media.refund（字串名字掛，不 import media）：
//   這一步裡有一份沒被收回的報告帶 rewind、種類是 opinion 快照（= 重來這一場；回到階段而副本沒有階段快照時也是這種），就答最近一份 opinion 快照 setup 的 bring。
// M7-media-followups CV：玩家在三選一選「回到這個階段開始」（opinion.back、rewind 種類 stage）也退，理由同重來（回去之後介面照樣再開、再扣一次）。
// v0.1.8 S4：被對手帶走之後三選一在戰敗畫面，那裡的「回到這個階段開始時」（defeat.stage；只有從輿論戰來的戰敗有）一樣退。
// 其他的回到快照（撤退、失敗、別的功能回到階段 stage、讀檔回退）不退。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { BACK_ACTION, OPINION_SNAPSHOT } from './model'

type OnAny = (name: string, owner: string, fn: (payload: unknown) => unknown, order?: number) => void

/** 最近一份 opinion 快照的 setup.bring（字串陣列；沒有快照、沒帶料是空陣列）。 */
export function retryRefunds(state: Pick<GameState, 'snapshots'>): string[] {
  const slot = [...state.snapshots].reverse().find((s) => s.kind === OPINION_SNAPSHOT)
  const setup = slot?.data?.setup
  const bring = isRecord(setup) ? setup.bring : undefined
  return Array.isArray(bring) ? [...new Set(bring.filter((x): x is string => typeof x === 'string' && x !== ''))] : []
}

/** 回到階段開始也退的報告：輿論戰自己的三選一，和被帶走之後戰敗畫面的（features/defeat 的 stageDefeat；字串名字，不 import）。 */
const STAGE_BACK: readonly string[] = [BACK_ACTION, 'defeat.stage']

/** 回答 media.refund：回到快照的這一步裡有「重來這一場」、或 STAGE_BACK 回到階段開始的報告，才退。 */
export function refundAnswer(current: GameState, restored: GameState): string[] | undefined {
  const asked = current.reports.slice(restored.reports.length).some((r) => !r.retracted && (r.rewind?.kind === OPINION_SNAPSHOT || (STAGE_BACK.includes(r.action ?? '') && r.rewind?.kind === 'stage')))
  if (!asked) return undefined
  const refs = retryRefunds(current)
  return refs.length > 0 ? refs : undefined
}

export function installRefund(k: Kernel, owner: string): void {
  ;(k.hooks.on as unknown as OnAny).call(k.hooks, 'media.refund', owner, (p) => {
    const a = p as { current: GameState; restored: GameState }
    return isRecord(a) && isRecord(a.current) && isRecord(a.restored) ? refundAnswer(a.current, a.restored) : undefined
  })
}
