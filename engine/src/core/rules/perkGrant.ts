// L4 規則核心：特質取得時結算一次的效果（perk.grant；CHARACTER 4.5「欠著人情」；AUDIT-skills S10、AQ12；M7-perk-stats；dev/adr/0041 第六節）。
//
// 一個特質（或缺陷）可以帶 grant：效果的陣列，取得的那一刻用內建的來源落在取得的人身上結算一次（拿掉特質不退回）。
// 兩個入口共用這一支：效果 perk（features/perks 的 toChanges）與建角（features/creation，出身特質與買的特質）。
// 每一筆各自結算（一筆失敗不拖累別的）；結算好的變更先套進一份複製的狀態再結算下一筆（後面的看得到前面的）。
// 沒有人接得住的效果種類、套不上去的，寫一條提醒（ClampNote）不擋：特質照樣取得，只是那一筆沒有算。
// 提醒的句子玩家看得到（建角的紀錄、學會特質的那一行），不寫效果的代號與驗證的錯誤；種類在 from、錯誤在 limit。不改傳進來的 state。

import type { ActorId, Change, ClampNote, GameState } from '../types'
import type { PerkEntry } from '../content/kinds'
import { clone } from '../util/clone'
import { isRecord } from '../util/sanitize'
import { effectCtx } from './grades'
import type { RulesKernel } from './kernel'

export interface PerkGrantResult {
  changes: Change[]
  /** 一筆一句（給玩家看的定案結果） */
  lines: string[]
  notes: ClampNote[]
}

/**
 * 結算 perkIds 每一個特質的 grant（照順序；沒有 grant 的、內容裡找不到的略過）。state 是取得之前的狀態，actor 是取得的人
 * （建角時主角還不在 state 裡：呼叫的人先把建角到目前為止的變更套進複製的狀態再傳進來）。
 */
export function perkGrantChanges(k: Pick<RulesKernel, 'effects' | 'changes' | 'content' | 'meters' | 'stats'> & Partial<RulesKernel>, state: GameState, actor: ActorId, perkIds: readonly string[]): PerkGrantResult {
  const out: PerkGrantResult = { changes: [], lines: [], notes: [] }
  let work: GameState | null = null
  for (const id of perkIds) {
    const perk = k.content.get<PerkEntry>('perk', id)
    if (!perk || !Array.isArray(perk.grant) || perk.grant.length === 0) continue
    perk.grant.forEach((effect, i) => {
      const path = `perk.${id}.grant[${i}]`
      const kind = isRecord(effect) && typeof effect.kind === 'string' ? effect.kind : String((effect as { kind?: unknown })?.kind)
      if (!k.effects.has(kind)) {
        out.notes.push({ path, from: kind, to: null, notice: `「${perk.name}」帶的一項效果沒有功能接得住，沒有算。` })
        return
      }
      work ??= clone(state)
      const res = k.effects.resolve([effect], effectCtx(k as RulesKernel, work, { source: 'builtin', actor }), path)
      if (res.errors.length > 0) {
        out.notes.push({ path, from: kind, to: null, limit: res.errors[0], notice: `「${perk.name}」帶的一項效果套不上去，沒有算。` })
        return
      }
      k.changes.applyAll(work, res.changes)
      out.changes.push(...res.changes)
      out.lines.push(...res.lines)
      out.notes.push(...res.clamps.map((c) => ({ ...c, path })))
    })
  }
  return out
}
