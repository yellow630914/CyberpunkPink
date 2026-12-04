// L6 功能：永晝園（M6-evergleam；CYBERSPACE 8.9 節「M6 的範圍」與 8.7 節；NETRUNNING 第 7 節；DATA 第 10 節、6.2 節；dev/adr/0021 第十一節、W70～W77；dev/work/M6-evergleam.md）。
//
// 從群落的園門走進去（colony 判斷門開不開；這裡用同一份條件重算，在門開著的那一格列「走進去」）：四層（前庭、園區 A、園區 B、原點）、歡迎回來廳與湯屋的給與取、
// 休息室與「留一會兒」、出口鈴（層 1、2）、原點的接待員、60 以上溫和、戰敗（_plain）、不能直播。整趟是 netrun 的四層（區是 evergleam_rule.region：沉溺區 pressure: sink）。
// 不做：標本室與遊行大道（colony_rule.open_zones 預設只開歡迎回來廳與湯屋）、園區 C、原點首領的具名構裝、舊母帶的買賣。
//
// 接上核心與別的功能的地方：
//   內容  evergleam_rule（規則表，overridable，id: default：region、layers、doors、bells、stay、defeat、calm_at、sediment、foes）、
//         evergleam_zone（園區的給與取，overridable：歡迎回來廳與湯屋各一筆；{ id, axis, give, take }，鍵是封閉的）
//   效果  evergleam_sediment（ai: false，只有內建的來源收）：站的這一格擲一份沉積（區的檔案庫表只有這一列）
//   狀態  state.ext.evergleam：形狀見 model.ts；地圖實例的 ext 多 no_live: true、taint: true（資料慣例：live 與 netcombat 讀）
//   放行  netrun、colony、deep、dive 進行中放行 commit:evergleam.
//   掛點  用 netrun 宣告的：netrun.foe_ref（遭遇的敵人）、netrun.finish_request（出口鈴、打贏接待員收掉這一趟）、netrun.round（湯屋每 3 個探索回合）、netrun.close（戰敗丟東西 d6 1～4）、netrun.descend_block（帳沒結清不能往下一層）；
//         report.before（記地圖、湯屋短休回滿、歡迎回來廳開戰前補生命）、report.after（evergleam.layer、evergleam.end、evergleam.close）、activity.end（netrun 收掉、戰敗被接受）、
//         k.battle.on('battle.start' | 'round.start' | 'attack.after')、k.battle.modifier（hit、load_taken_pct、ai_target_pct）、k.battle.onEnd、k.grid.usesOf（園門、出口鈴、休息室、閘門）
//   衍生數值  net_load_decay：湯屋這一層（不在戰鬥裡）一律 0（探索回合不消退感載；戰鬥裡照常，battle.start 把單位的消退量抄回真正的值）
//   條件  不登記
// 報告（kind netrun）：evergleam.enter、.layer、.stay、.toll、.bell、.close、.end。
// 對外：evergleamView、useHere、doorOpen、enterDraft／stayDraft／bellDraft／tollDraft、foeRefOf／pickLord／pickReceptionist、rollSediment、readEvergleam、evRules。

import type { Feature, GameState, Kernel, ReportDraft } from '../../core'
import { ContentError } from '../../core'
import { mods, onAttack, onBattleStart, onEnd, onRoundStart, linkOf } from './battle'
import { foeRefOf } from './foes'
import {
  ACT_COLONY, ACT_DEEP, ACT_DIVE, ACT_NETRUN, ENEMY_KIND, ITEM_KIND, OWNER, RULE_KIND, SEDIMENT_EFFECT, ZONE_KIND, evRules, readEvergleam, ruleProblems, zoneAtLayer, zoneOf, zoneProblems,
} from './model'
import { registerSediment } from './sediment'
import { afterReport, beforeReport, closeLoss, descendHold, finishRequest, onActivityEnd, roundSink, usesOf, useHere } from './trip'
import { layerNow } from './view'

export { evergleamView, stayLine, zoneLine } from './view'
export type { EvergleamView } from './view'
export { doorOpen, doorUses, doorZoneOf, enterBlock, inColony, ownsTagOfAxis, rogueOfAxis, colonyDoorRules } from './doors'
export type { DoorOpen } from './doors'
export { bellBlock, bellDraft, closeLoss, enterDraft, netrunSetup, stayBlock, stayDraft, tollDraft, tollItemBlock, useHere } from './trip'
export { fragmentsAll, fragmentsOpen, foeRefOf, pickLord, pickOriginFoe, pickReceptionist, sourceAllowed, tagsOf } from './foes'
export { calmCount, itemOpen, lootDrops, rollSediment, sedimentChanges, sedimentCount, sedimentLine, withToll, zoneItems } from './sediment'
export { linkOf as evergleamLinkOf } from './battle'
export type { BattleLink as EvergleamBattleLink } from './battle'
export {
  ACTIONS as EVERGLEAM_ACTIONS, ATTACKED as EVERGLEAM_ATTACKED, AXES as EVERGLEAM_AXES, CLOSED_TODAY as EVERGLEAM_CLOSED_TODAY, DEFAULT_EVERGLEAM, DEFAULT_REGION as EVERGLEAM_DEFAULT_REGION,
  DEFAULT_ZONES as EVERGLEAM_DEFAULT_ZONES, EXT as EVERGLEAM_EXT, NOT_YET as EVERGLEAM_NOT_YET, NO_ROAD as EVERGLEAM_NO_ROAD, OWNER as EVERGLEAM_OWNER, RULE_KIND as EVERGLEAM_RULE_KIND,
  SEDIMENT_EFFECT as EVERGLEAM_SEDIMENT_EFFECT, SPOT as EVERGLEAM_SPOT, TOLL_BLOCK as EVERGLEAM_TOLL_BLOCK, USES as EVERGLEAM_USES, ZONES as EVERGLEAM_ZONES, ZONE_AXIS as EVERGLEAM_ZONE_AXIS, ZONE_KIND as EVERGLEAM_ZONE_KIND,
  ZONE_NAME as EVERGLEAM_ZONE_NAME, evAfter as evergleamAfter, evRules, evergleamChange, readEvergleam, ruleProblems as evergleamRuleProblems, zoneAtLayer, zoneAxis, zoneName, zoneOf, zoneProblems as evergleamZoneProblems,
} from './model'
export type { EndHow as EvergleamEndHow, EvLast, EvRules, EvRun, EvState, EvZone, SedimentRow, Zone as EvergleamZone, ZoneGive, ZoneTake } from './model'

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

/** 湯屋那種「這一層探索回合感載不消退」的衍生數值（deck 定義，這裡只給一個把它壓成 0 的來源）。 */
const DECAY_STAT = 'net_load_decay'

export const evergleamFeature: Feature & { useHere(k: Kernel, state: GameState, id: string): ReportDraft } = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: (e) => ruleProblems(e as unknown as Record<string, unknown>) })
    k.content.defineKind({ kind: ZONE_KIND, owner: OWNER, overridable: true, validate: (e) => zoneProblems(e as unknown as Record<string, unknown>) })
    registerSediment(k, OWNER)

    // ---- 放行：這個功能自己的報告（進園、留一會兒、結帳、出口鈴）在網內的一趟、群落、深海、潛入進行中都要放行 ----
    for (const act of [ACT_NETRUN, ACT_COLONY, ACT_DEEP, ACT_DIVE]) k.activity.allow(act, 'commit:evergleam.', OWNER)

    // ---- netrun 宣告的掛點（只認名字與格式，不 import） ----
    const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
    on('netrun.foe_ref', OWNER, ((p: Parameters<typeof foeRefOf>[1]) => foeRefOf(k, p)) as never)
    on('netrun.finish_request', OWNER, (({ state, run }: { state: GameState; run: Parameters<typeof finishRequest>[1] }) => finishRequest(state, run)) as never)
    on('netrun.descend_block', OWNER, (({ state, run }: { state: GameState; run: Parameters<typeof descendHold>[1] }) => descendHold(state, run)) as never)
    on('netrun.round', OWNER, (({ state, run }: { state: GameState; run: Parameters<typeof roundSink>[2] }) => roundSink(k, state, run)) as never)
    on('netrun.close', OWNER, ((p: Parameters<typeof closeLoss>[1]) => closeLoss(k, p)) as never)
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome }) => onActivityEnd(k, state, kind, origin, outcome))
    k.hooks.on('report.before', OWNER, ({ state, draft }) => beforeReport(k, state, draft))
    k.hooks.on('report.after', OWNER, ({ state, report }) => afterReport(k, state, report))

    // ---- 湯屋：這一層（不在戰鬥裡）感載不消退 ----
    let suspended = false
    const noDecayHere = (state: GameState): boolean => {
      const ev = readEvergleam(state).run
      if (!ev?.map || state.battle) return false
      return zoneOf(k, zoneAtLayer(ev, layerNow(state, ev)))?.take.no_load_decay === true
    }
    k.stats.addStatProvider(DECAY_STAT, OWNER, (state) => (!suspended && noDecayHere(state) ? [{ label: '湯屋的水不讓感載退', value: -1_000_000, source: 'zone' }] : []))

    // ---- 戰鬥 ----
    k.battle.on('battle.start', OWNER, ({ run }) => {
      onBattleStart(k, run)
      // 戰鬥裡的消退是戰鬥自己的事：單位開打時抄的消退量若被上面的來源壓成 0，抄回真正的值（探索回合不消退，戰鬥裡照常）
      if (!k.stats.hasStat(DECAY_STAT) || !linkOf(run.battle)) return
      suspended = true
      try {
        for (const u of Object.values(run.battle.units)) {
          if (u.side === 'ally' && u.actor && u.decay !== undefined) u.decay = Math.floor(k.stats.stat(run.state, u.actor, DECAY_STAT))
        }
      } finally {
        suspended = false
      }
    })
    k.battle.on('round.start', OWNER, ({ run, round }) => onRoundStart(run, round))
    k.battle.on('attack.after', OWNER, ({ run, attacker }) => onAttack(run, attacker))
    k.battle.modifier(OWNER, (q) => mods(q as never))
    k.battle.onEnd(OWNER, ({ state, battle, outcome }) => onEnd(k, state, battle, outcome))

    // ---- 格子：園門、出口鈴、休息室、閘門 ----
    k.grid.usesOf(OWNER, (ctx, marker) => usesOf(k, ctx, marker))
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    const rules = evRules(k)
    const items = k.content.hasKind(ITEM_KIND)
    const enemies = k.content.hasKind(ENEMY_KIND)
    if (items) {
      rules.sediment.forEach((row, i) => {
        for (const id of row.items ?? []) if (!k.content.has(ITEM_KIND, id)) problems.push(`${RULE_KIND}/default：sediment[${i}] 的物品 ${id} 不在內容裡`)
        for (const [zone, list] of Object.entries(row.zone ?? {})) for (const id of list) if (!k.content.has(ITEM_KIND, id)) problems.push(`${RULE_KIND}/default：sediment[${i}].zone.${zone} 的物品 ${id} 不在內容裡`)
      })
    }
    if (enemies) {
      for (const id of rules.foes.yard) if (!k.content.has(ENEMY_KIND, id)) problems.push(`${RULE_KIND}/default：foes.yard 的敵人 ${id} 不在內容裡`)
      for (const id of rules.foes.boss) if (!k.content.has(ENEMY_KIND, id)) problems.push(`${RULE_KIND}/default：foes.boss 的敵人 ${id} 不在內容裡`)
    }
    if (!k.effects.has(SEDIMENT_EFFECT)) problems.push(`效果 ${SEDIMENT_EFFECT} 沒有登記`)
    if (problems.length) throw new ContentError(problems)
  },

  useHere(k, state, id) {
    return useHere(k, state, id)
  },
}
