// 0cy 2C-a：直播畫面測試的情境（正式世界；取代示意包的「頻道與媒體開局」）。
// 開局是 gapsWorld 的 startGame（正式內容、假服務商、AI 關著），再用引擎的變更擺：開好的頻道（400 訂閱）、一顆內建錄影的義眼
// （正式的「鏡頭 Take 2」：零件帶 recording 特性，引擎從義體的特性算出錄影等級）。沒有任何能開直播的鏡頭，引擎不讓開播。
import { toMinutes } from '@engine/src'
import { expect } from 'vitest'
import type { Eng } from './gapsWorld'
import { startGame } from './gapsWorld'

type Rec = Record<string, unknown>
/** 正式世界的內建錄影義眼（萬華鏡的鏡頭）與它的原廠零件 */
export const REC_EYE = 'cyb_lens_take_2'
const REC_STOCK = { sensor: 'part_recording_eye_take_2', chip: 'part_mirror_core_take_2', software: 'part_spotlight_take_2' }

/** 主角裝上內建錄影的義眼（取代原有的眼睛） */
export function giveRecEye(e: Eng): void {
  const pc = e.state.pc!
  const raw = e.state.actors[pc]!.ext.cyber as { pieces?: Rec[] } | undefined
  const pieces = [...(raw?.pieces ?? []).filter((p) => p.slot !== 'eye'), { uid: 'E_REC', bp: REC_EYE, kind_of: 'blueprint', slot: 'eye', parts: REC_STOCK, state: 'new', sink: 3, at: 0, registered: true }]
  expect(e.commit({ summary: '錄影義眼', changes: [{ op: 'actor.ext', id: pc, key: 'cyber', value: { ...(raw ?? {}), pieces } }] as never[] })).toBeNull()
}

/** 開好頻道（400 訂閱） */
export function giveChannel(e: Eng): void {
  expect(e.commit({ summary: '開頻道', changes: [{ op: 'channel.open', name: '夜班之後', at: toMinutes(e.state.time) }, { op: 'meter', kind: 'subs', key: '_', set: 400 }] as never[] })).toBeNull()
}

/** 正式世界的新局；預設有頻道與錄影義眼（channel／media 傳 false 就不給）；AI 關著 */
export function startLive(o: { channel?: boolean; media?: boolean; seed?: number } = {}) {
  const s = startGame({ seed: o.seed ?? 11 })
  if (o.media !== false) giveRecEye(s.e)
  if (o.channel !== false) giveChannel(s.e)
  return s
}
