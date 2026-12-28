// L6 功能：探索（COMBAT_SYSTEM 第 10 節；COMMISSION_MAPS 1.3、1.5 節；SITES 12.5 節；dev/work/M1-explore.md、M2-explore.md、0ew-2-explore.md；dev/adr/0111）。
//
// 在格子地圖上走：走進有監視器的區塊警戒上升、被守衛看到（有距離：站崗 3、巡邏 2、黑暗再減 1）或走到守衛旁邊就跳遭遇卡（任何情況都不直接開戰；
// 潛行或交涉過了被看到只加警戒）、巡邏的守衛每一步往下一個區塊走、上鎖的門要憑證或接管（撬鎖與破門另外動手）、站在標記上能做的事（拿（只在 ext.take 寫的那個 T；0la-A）、插上、接管、打開、帶走、離開）、
// 警戒到 60 增援加進下一場、每一筆警戒都寫原因（ext.alert_log）。
// 守衛是一組一組的（一組一場戰鬥），分站的位置、潛行、DC、遭遇點、增援與帶進戰鬥的 origin 都由開地圖的功能寫在這份實例的 ext 上（見 ext.ts），
// 這個功能不知道委託是什麼，也不知道敵人的資料。
//
// 給畫面的純讀視圖：contactView（待選的遭遇卡）、guardView（每一組守衛）、doorView（一扇門的每一種開法）、doorsView（這一張圖頁每一扇門）、carryView（帶著的憑證與人）、cameras（監視器與它拍得到的格子）；動作：contactAct、askGuard、waitTurn（回報告草稿，由外殼或 store 提交）。
// 規則表 explore_rule（id default，可蓋）：站崗、巡邏、黑暗的視線距離（DATA 9.5 節）、委託地圖的保險箱裡有什麼（safe_loot；safe.ts）；沒有這一筆時用核心的預設（core/grid/sight.ts 的 GUARD_SIGHT）。
//
// 戰鬥外快駭（M7-netrun-ext 第二節；NETRUNNING 第 2 節裝置類）：隊上有人會「主控」（衍生數值 master_tier ≥ 1，最高的那一位擲）就能駭開上鎖的門（unlock 的 'hack'：智識＋介面對 DC 基準，失敗警戒 +5）
// 與迴圈監視器（loopBlock／loopCamera：站在那一區，成功記進 ext.looped、那一區走路不再加警戒，失敗警戒 +2）；不看甲板與程式、不加追蹤度。
// 這一格能做的事（usesAt）不列這兩件，介面直接呼叫這兩個函式。
//
// 還沒做的（SITES 12.5 節）：黑暗時察覺陷阱 DC +3（沒有陷阱）、「巡邏減半」以外的連動效果。

import type { BattleKernel, Change, Feature, GameState, GridKernel, ReportDraft } from '../../core'
import { EXPLORE_RULE_KIND, GUARD_SIGHT_LIMITS, Sheet, clone, instanceDef, pointKey } from '../../core'
import { reconcile } from './alert'
import { askGuard, contactAct, contactView, waitTurn } from './contact'
import { extOf, isRec, strList } from './ext'
import { sheetOfPost } from './guards'
import { safeLootProblems } from './safe'
import { patrolOf } from './sight'
import { cameras, loopBlock, loopCamera, masterOf, unlock, unlockBlock, useAt, usesAt } from './uses'
import { arrive, installWalk } from './walk'
import { carryView, doorView, doorsView, guardView } from './views'

export type { Contact, GuardPost } from './ext'
export { placeGuards } from './ext'
export type { AlertLogEntry, AlertWhy } from './alert'
export type { ContactChoice, ContactFoe, ContactView } from './contact'
export type { CarryItem, CarryView, DoorView, DoorWay, GroupView, MemberView } from './views'
export type { CameraView } from './uses'
export { arrive, askGuard, cameras, contactAct, carryView, contactView, doorView, doorsView, guardView, loopBlock, loopCamera, masterOf, unlock, unlockBlock, waitTurn }

/** explore_rule 的格式檢查（DATA 9.5 節）：三個數字欄都是選填的整數，在範圍內（範圍與核心讀的是同一份 GUARD_SIGHT_LIMITS）；safe_loot 是每一級的物品清單。 */
export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = safeLootProblems(e.safe_loot)
  for (const [key, [lo, hi]] of Object.entries(GUARD_SIGHT_LIMITS)) {
    const v = e[key]
    if (v !== undefined && !(typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  }
  return p
}

const OWNER = 'explore'

export const exploreFeature: Feature & { useHere(k: GridKernel, state: GameState, id: string): ReportDraft } = {
  id: OWNER,
  install(k) {
    // 警戒：照地圖的實例記，0～100；AI 給的效果一件事合計最多 ±20，而且只在委託副本裡有（EVENTS 2.4）：不在副本裡時 AI 與玩家要的那一筆整筆拿掉。
    // 地圖實例要存在是格式（量表的鍵檢查）；是不是副本問活動的登錄表，這個功能不知道委託是什麼
    k.meters.define({
      kind: 'alert', owner: OWNER, name: '警戒', min: 0, max: 100, start: 0, keyed: 'map', cap: { down: 20, up: 20 },
      accepts: (state) => (k.activity.active(state).some((a) => a.kind === 'commission') ? null : '警戒只在委託副本裡有。'),
    })

    // 規則表（DATA 9.5 節）：守衛看多遠。核心的視線（core/grid/sight.ts）只讀這一筆，沒有就用預設
    k.content.defineKind({ kind: EXPLORE_RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })

    installWalk(k, OWNER)
    // 撬鎖、破門、駭開沒打開門的那幾次不寫正文、不送 AI（v0.1.7 A-8b；一扇門常常要試好幾次）；打開的那一次照常寫
    k.chainRoutes.route({ action: 'grid.unlock', chain: 'daily', owner: OWNER, when: (_s, draft) => draft.outcome.result === 'failed' })
    // 副本（或任何開地圖的功能）進圖後問一次：入口就被保全看到時開打或潛行警戒 +5（SITES 12.5）
    k.hooks.on('map.arrive', OWNER, ({ state }) => arrive(k, state) ?? undefined)

    // 每一筆警戒都有原因：別人加的（事件、AI 的效果、連動）由這裡對帳補一筆；排在所有功能的 report.before 之後（dev/adr/0111 第六節）
    k.hooks.on('report.before', OWNER, ({ state, draft }) => reconcile(k, state, draft), 1000)

    // 打贏了：這一組每一個成員都拿掉（站著的那一格記成 used；巡邏的記成 gone）
    k.battle.onEnd(OWNER, ({ state, battle, outcome }) => {
      const ext = battle.origin.ext
      if (outcome !== 'win' || !ext || typeof ext.guard !== 'string') return
      const map = ext.map
      const sheet = ext.sheet
      if (typeof map !== 'string' || typeof sheet !== 'string' || !state.maps.instances[map]) return
      return { changes: clearGroup(k, state, map, sheet, ext) }
    })

    k.grid.usesOf(OWNER, (ctx, marker) => usesAt(k, ctx, marker))

    // 探索進行中的行動放行（副本是封閉的活動：白名單；dev/adr/0016 第一節）
    k.activity.allow('commission', 'grid.', OWNER)
    k.activity.allow('commission', 'commit:grid.', OWNER)
  },

  useHere(k, state, id) {
    return useAt(k, state, id)
  },
}

/**
 * 打贏之後清掉守衛的變更：新的 origin.ext 帶 members（這一組每一個成員的 G 的 id），每一個都拿掉；
 * 舊的 origin.ext（沒有 group、members）照以前只清 guard 那一個（巡邏的記 gone、站著的記 used）。
 */
function clearGroup(k: GridKernel & BattleKernel, state: GameState, map: string, sheet: string, ext: Record<string, unknown>): Change[] {
  const instance = state.maps.instances[map]!
  const def = instanceDef(k, instance)
  const half = extOf(state, map).patrol_half === true
  const members = strList(ext.members)
  const guard = ext.guard as string
  const grouped = typeof ext.group === 'string' && members.length > 0
  // 舊的寫法沒有 group、members：戰鬥記下的位置壞掉（at 不是陣列）就不清，和以前一樣
  const posts = grouped ? members : Array.isArray(ext.at) ? [guard] : []
  const perSheet = new Map<string, { cells: Record<string, { used: boolean }>; movers: Record<string, unknown> }>()
  const slot = (id: string) => {
    let v = perSheet.get(id)
    if (!v) perSheet.set(id, (v = { cells: {}, movers: {} }))
    return v
  }
  for (const post of posts) {
    const found = sheetOfPost(def, state, map, post, sheet)
    if (found) {
      const s = new Sheet(found.def, instance.sheets[found.def.id]?.cells ?? {})
      const cur = instance.sheets[found.def.id]?.movers?.[post]
      if (patrolOf(s, post, found.marker.at, half)) {
        const mv = isRec(cur) && Array.isArray(cur.at) ? { at: clone(cur.at), leg: typeof cur.leg === 'number' ? cur.leg : 0 } : { at: [found.marker.at[0], found.marker.at[1]], leg: 0 }
        slot(found.def.id).movers[post] = { ...mv, gone: true }
      } else slot(found.def.id).cells[pointKey(found.marker.at[0], found.marker.at[1])] = { used: true }
      continue
    }
    // 舊的寫法（沒有 members）：照戰鬥記下的位置清那一個
    if (post !== guard) continue
    if (ext.patrol === true) {
      const cur = instance.sheets[sheet]?.movers?.[guard]
      const at = Array.isArray(ext.at) ? [Number(ext.at[0]), Number(ext.at[1])] : [0, 0]
      slot(sheet).movers[guard] = { at: isRec(cur) && Array.isArray(cur.at) ? clone(cur.at) : at, leg: isRec(cur) && typeof cur.leg === 'number' ? cur.leg : 0, gone: true }
    } else if (Array.isArray(ext.at)) slot(sheet).cells[pointKey(Number(ext.at[0]), Number(ext.at[1]))] = { used: true }
  }
  return [...perSheet].map(([id, v]) => ({
    op: 'map.sheet', map, sheet: id,
    ...(Object.keys(v.cells).length ? { cells: v.cells } : {}), ...(Object.keys(v.movers).length ? { movers: v.movers } : {}),
  }) as Change)
}
