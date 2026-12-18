// L6 功能 summons：把玩家的載具叫進戰鬥（vehicle.call 的資料來源與戰後的回報）。dev/work/M7-vehicles.md 第 9 項；dev/adr/0024 D8。
// summons 不知道車從哪來：宣告兩個掛點，誰回答由別的功能決定（vehicles 回答；兩邊不互相 import，格式照 transit/riders.ts 的 declare module）。
//   summons.vehicle      問：這個人這一場叫得來哪一台車。第一個有效的回答算數（ref、name 是非空文字，hp 是 1～999 的整數）；單位剛組好時我方、有角色、
//                        單位上還沒有 ext.summons.vehicle 的人各問一次，寫進 ext.summons.vehicle = { name, hp: [0, hp], ref }（保留 ext.summons 上的其他鍵：無人機）。
//                        hp 的第一個數是 0：打穿掩體直接變成暴露（ITEMS 14.3「打爛了直接變成暴露」）。內海沒有叫車，不問。
//   summons.vehicle_end  告訴：叫進來過的那一台車，這一場結束時打爛了沒有（叫進來的那一格掩體上的 tag 不在了、或那一格已經是暴露）。
//                        回答 { changes?, lines? } 接在戰鬥結束的報告上；ref 不是自己的就不回答。
//   on_call（0km-W10，plan G13）：回答可以再帶 on_call（戰鬥效果清單，{ op, … }；格式不對的整份不收，車照叫）；存進 ext.summons.vehicle.on_call，
//                        vehicle.call 把車叫進來之後（那一格掩體升起、說完話），對敵方第 1 格的人做一次（目標由 summons 選：沒有人就說一句、不做）。
// 單位上已經有 ext.summons.vehicle 的（測試、敵人自己帶的）不動、不問掛點；沒有 ref 的也不在戰後回報。

import type { BattleState, Change, GameState, Kernel } from '../../core'
import { clone, isRecord } from '../../core'
import { OWNER, layerOf, vehicleOf } from './drones'

declare module '../../core' {
  interface HookMap {
    /** 問：這個人這一場叫得來哪一台車。第一個有效的回答算數；ref 是回答者自己認得的記號，原樣在 summons.vehicle_end 傳回去。hp 是掩體的耐久。 */
    'summons.vehicle': [{ state: GameState; actor: string }, { ref: string; name: string; hp: number; on_call?: Array<Record<string, unknown>> } | void]
    /** 告訴：叫進來過的那一台車，這一場結束時打爛了沒有。回答 { changes?, lines? } 會接在戰鬥結束的報告上；ref 不是自己的就不回答。 */
    'summons.vehicle_end': [{ state: GameState; actor: string; ref: string; wrecked: boolean }, { changes?: Change[]; lines?: string[] } | void]
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
/** 叫進來的那一格掩體的記號（run.raiseCover 的第五個參數）。 */
export const coverTag = (unitId: string): string => `vehicle:${unitId}`

export function installVehicle(k: Kernel): void {
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (unit.side !== 'ally' || !unit.actor || vehicleOf(unit) || layerOf(run) !== 'meat') return
    for (const { result } of run.k.hooks.run('summons.vehicle', { state: run.state, actor: unit.actor })) {
      const a = result as unknown
      if (!isRecord(a) || !isText(a.ref) || !isText(a.name) || typeof a.hp !== 'number' || !Number.isInteger(a.hp) || a.hp < 1 || a.hp > 999) continue
      const cur = isRecord(unit.ext.summons) ? unit.ext.summons : {}
      const onCall = Array.isArray(a.on_call) && a.on_call.length > 0 && a.on_call.every(isRecord) ? (a.on_call as Array<Record<string, unknown>>) : undefined
      unit.ext.summons = { ...cur, vehicle: { name: a.name, hp: [0, a.hp], ref: a.ref, ...(onCall ? { on_call: clone(onCall) } : {}) } }
      return
    }
  })

  // 戰鬥結束：叫進來過的車，那一格掩體被打成暴露就是打爛了
  k.battle.onEnd(OWNER, ({ k: bk, state, battle }) => {
    const changes: Change[] = []
    const lines: string[] = []
    for (const u of Object.values(battle.units)) {
      const ref = vehicleOf(u)?.ref
      if (!u.uses['vehicle.call'] || !isText(ref)) continue
      const tag = coverTag(u.id)
      const wrecked = !standing(battle, u.side, tag)
      for (const { result } of bk.hooks.run('summons.vehicle_end', { state, actor: u.actor ?? '', ref, wrecked })) {
        const a = result as { changes?: Change[]; lines?: string[] } | undefined
        if (Array.isArray(a?.changes)) changes.push(...a.changes)
        if (Array.isArray(a?.lines)) lines.push(...a.lines.filter(isText))
      }
    }
    return changes.length || lines.length ? { changes, lines } : undefined
  })
}

/** 那一方還有沒有一格掩體帶這個記號而且沒被打成暴露。 */
const standing = (battle: BattleState, side: 'ally' | 'foe', tag: string): boolean => battle.cover[side].some((c) => c.tag === tag && c.level > 0)
