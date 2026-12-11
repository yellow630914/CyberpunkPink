// L6 功能：暗礁的通路與沉船帶、牆（M6-reef-wreck；CYBERSPACE 8.4、8.5 節與 8.5 末尾「M6 的最小版」的表、8.6 節開頭；DATA 第 10 節；NETRUNNING 7.1 節；dev/adr/0021 第十節、W59～W63；dev/work/M6-reef-wreck.md）。
//
// 目的只有一個：保證玩家走得到深海。只做貼牆那一條路：買水道圖（蚌殼市）→ 過礁三段（活動 reef）→ 沉船帶一座「無名的船」（四層）→ 船心的接縫 → 牆。
// 不做：近岸、中段、八種船、詞條、守礁人、具名 V 級、牆語者的前哨與嚮導、自己找水道（8.5 最小版的「不做」欄）。
//
// 接上核心的地方：
//   內容  reef_rule（規則表，overridable，id: default：reach.wall、chart_days、assist、events d6 六列、back_dc）、
//         wreck_rule（規則表，overridable，id: default：ship、region、trace、wall）；設施種類（facility_type）多讀 reef_chart: { price, reach }
//   效果  reef_chart { reach, days }（ai: false，只有內建的來源收）：拿到一張水道圖（state.ext.wreck.chart，到期失效）；wreck_vortex（ai: false）：碰到快感漩渦的碎片，沉船帶這一趟追蹤度 +wreck_rule.trace.vortex_trace（M6-trace-scope）
//   活動  reef（order 55）：暗礁的通路；開始在潛入裡、站在帶 reef: true 的街區（資料）、有一張有效的水道圖；回程由沉船帶開（back: true）
//   狀態  state.ext.wreck：形狀見 model.ts
//   放行  潛入（dive）進行中放行 commit:reef.、commit:wreck.、reef.start；網內的一趟（netrun）進行中放行 commit:wreck.
//   掛點  用 netrun 宣告的：netrun.foe_ref（遭遇的兵種）、netrun.finish_request（過牆、走回程時收掉這一趟）；
//         activity.end（這一趟收掉之後：過牆開深海、走回程開暗礁的回程；戰敗被接受清帳；過礁的戰鬥）、report.before（往下一層追蹤度 +15、撈到的東西記下來）、
//         report.after（netrun.enter 之後記這一趟的地圖與接縫）、k.battle.onEnd（首領必掉）、k.grid.onMark（錨點）、k.grid.usesOf（穿過接縫、走回程）；
//         report.where（核心；0im ②，dev/adr/0116）：報告的地名，過礁時是暗礁的通路或回程、沉船帶裡是船名與層（where.ts）
//   條件  只用別人登記的：at_facility（站在賣水道圖的設施；沒有人登記就沒有商店）
//   和 deep／colony 的交接  { kind: 'colony', setup: { from: 'wall' }, origin: { by: 'wreck', ref: 'wall' } }（內容裡有渡口、有人登記活動 colony）；否則退回 { kind: 'deep', setup: { from: 'wall' }, 同樣的 origin }：沒有人登記活動 deep 就只剩「勸回頭」，不丟錯
// 報告（kind netrun）：reef.buy、reef.start、reef.leg、reef.event、reef.done、wreck.enter、wreck.wall、wreck.back。
// 對外：buyDraft／buyBlock、reefStartBlock、legDraft／legBlock、chooseDraft／chooseBlock、reefView、wreckView、seamDraft、backDraft、useWreck、lackingOf。

import type { ContentEntry, Feature, GameState, Kernel } from '../../core'
import { ContentError } from '../../core'
import { chartDefProblems, registerChart } from './chart'
import { REEF_ALLOW, onFightEnd, startReef } from './reef'
import {
  ACT_COLONY, ACT_DEEP, ACT_DIVE, ACT_NETRUN, ACT_REEF, FACILITY_TYPE_KIND, OWNER, REEF_RULE_KIND, WRECK_RULE_KIND, readWreck, reefRuleProblems, reefRules, wreckRuleProblems, wreckRules,
} from './model'
import { afterReport, anchorMark, beforeReport, bossDrop, finishRequest, foeRefOf, netrunEnd, registerVortex, usesOf } from './ship'
import { reportWhere } from './where'

export { buyBlock, buyDraft, chartShopHere, chartDefProblems } from './chart'
export { REEF_ALLOW, carriedBig, chooseBlock, chooseDraft, inReefBlock, legBlock, legDc, legDraft, netrunSetup, payCost, reefStartBlock } from './reef'
export type { LegOpts } from './reef'
export { backBlock, backDraft, lackingOf, seamBlock, seamDraft, useWreck } from './ship'
export { reefView, wreckView } from './view'
export { REEF_WHERE_RANK, WRECK_WHERE_RANK, reportWhere as wreckWhere, shipLayerIndex } from './where'
export type { ChoiceView, EventView, ReefView, RollerView, WreckView } from './view'
export { ATTR_NAME, REEF_ATTRS, chanceOf, modOf } from './check'
export type { ReefAttr } from './check'
export {
  ACTIONS as WRECK_ACTIONS, ACT_REEF as REEF_ACTIVITY, BIG_TAG, CHART_EFFECT as REEF_CHART_EFFECT, DEFAULT_REEF, DEFAULT_REGION as WRECK_DEFAULT_REGION, DEFAULT_WRECK, EXT as WRECK_EXT, FLAG_WALL,
  ORIGIN_BY as WRECK_ORIGIN, REEF_RULE_KIND, VORTEX_EFFECT as WRECK_VORTEX_EFFECT, WRECK_RULE_KIND, chartValid, isBigItem, readWreck, reefRuleProblems, reefRules, wreckChange, wreckRuleProblems, wreckRules,
} from './model'
export type { Chart, DebrisRow, DropRow, Passage, PendingEvent, ReachRule, ReefChoice, ReefEvent, ReefRules, Resolution, Ship, ShipRule, WallRule, WreckRules, WreckState } from './model'

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

export const wreckFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: REEF_RULE_KIND, owner: OWNER, overridable: true, validate: reefRuleProblems })
    k.content.defineKind({ kind: WRECK_RULE_KIND, owner: OWNER, overridable: true, validate: wreckRuleProblems })
    registerChart(k)
    registerVortex(k)

    // ---- 活動 reef：暗礁的通路 ----
    k.activity.define({
      kind: ACT_REEF, owner: OWNER, order: 55,
      active: (state) => {
        const p = readWreck(state).passage
        return p ? { id: ACT_REEF, label: p.back ? '暗礁的回程' : '暗礁的通路' } : null
      },
      allow: [...REEF_ALLOW],
      reason: () => '你們正在水道裡：先把這一段走完。',
      start: (kk, state, setup, origin) => startReef(kk as Kernel, state, setup, origin),
    })
    // 潛入（dive）進行中：水道圖、過礁、接縫與回程的報告都要放行；開過礁（reef.start）也是
    k.activity.allow(ACT_DIVE, 'commit:reef.', OWNER)
    k.activity.allow(ACT_DIVE, 'commit:wreck.', OWNER)
    k.activity.allow(ACT_DIVE, 'reef.start', OWNER)
    // 過牆之後接著開深海（活動 deep；沒有人登記就沒有這一支）：潛入還在，這一個 launch 要放行
    k.activity.allow(ACT_DIVE, `${ACT_DEEP}.start`, OWNER)
    // 有渡口的內容時，過牆之後先開渡口（活動 colony；colony 自己也放行）
    k.activity.allow(ACT_DIVE, `${ACT_COLONY}.start`, OWNER)
    // 網內的一趟（netrun）進行中：接縫與回程在沉船帶裡做；wreck.enter 與收尾的報告也是這個前綴
    k.activity.allow(ACT_NETRUN, 'commit:wreck.', OWNER)

    // ---- netrun 宣告的掛點（只認名字與格式，不 import） ----
    const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
    on('netrun.foe_ref', OWNER, ((p: Parameters<typeof foeRefOf>[1]) => foeRefOf(k, p)) as never)
    on('netrun.finish_request', OWNER, (({ state, run }: { state: GameState; run: { map: string; origin: { by: string } } }) => finishRequest(state, run)) as never)
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome }) => {
      const a = netrunEnd(k, state, kind, origin, outcome)
      const b = onFightEnd(k, state, kind, origin, outcome)
      if (!a && !b) return undefined
      return {
        changes: [...(a?.changes ?? []), ...(b?.changes ?? [])], lines: [...(a?.lines ?? []), ...(b?.lines ?? [])], launch: [...(a?.launch ?? []), ...(b?.launch ?? [])],
      }
    })
    k.hooks.on('report.before', OWNER, ({ state, draft }) => beforeReport(k, state, draft))
    k.hooks.on('report.after', OWNER, ({ state, report }) => afterReport(k, state, report))
    // 報告的地名（掛點 report.where；0im ②；where.ts）：過礁與沉船帶期間日誌寫牆外的地名，不寫走進網內之前的接入點
    k.hooks.on('report.where', OWNER, ({ state }) => reportWhere(k, state))
    k.battle.onEnd(OWNER, ({ state, battle, outcome }) => bossDrop(k, state, battle, outcome))
    k.grid.onMark('b', OWNER, (ctx, marker) => anchorMark(k, ctx, marker))
    k.grid.usesOf(OWNER, (ctx, marker) => usesOf(k, ctx, marker))
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    if (k.content.hasKind(FACILITY_TYPE_KIND)) {
      for (const t of k.content.list<ContentEntry & { reef_chart?: unknown }>(FACILITY_TYPE_KIND)) {
        if (t.reef_chart !== undefined) problems.push(...chartDefProblems(t.reef_chart).map((m) => `${FACILITY_TYPE_KIND}/${t.id}：${m}`))
      }
    }
    const reef = reefRules(k)
    const wreck = wreckRules(k)
    const effectOf = (kind: unknown): boolean => typeof kind === 'string' && k.effects.has(kind)
    // 效果沒有人登記（M6-data-seams 第 7 項）：執行時本來就略過（util.ts 的 resolveEffects、netrun 的檔案庫表）。
    // 只有資料自己寫的那一欄才算錯（「reef_rule/default：」開頭，指得到是哪一筆；testkit 的 worldFor 據此整筆濾掉）；
    // 預設寫的（例：拿掉 security 之後預設的過礁事件用到 hostility）照樣載得起來，那一筆效果到時候略過。
    const raw = (kind: string): Record<string, unknown> | undefined => (k.content.hasKind(kind) ? k.content.get<ContentEntry & Record<string, unknown>>(kind, 'default') : undefined)
    const reefRaw = raw(REEF_RULE_KIND)
    const wreckRaw = raw(WRECK_RULE_KIND)
    const reefAt = `${REEF_RULE_KIND}/default`
    const wreckAt = `${WRECK_RULE_KIND}/default`
    if (reefRaw?.events !== undefined) {
      reef.events.forEach((ev, i) => {
        for (const e of ev.effects ?? []) if (!effectOf(e.kind)) problems.push(`${reefAt}：events[${i}].effects 的效果 ${String(e.kind)} 沒有人登記`)
        for (const e of ev.fail?.effects ?? []) if (!effectOf(e.kind)) problems.push(`${reefAt}：events[${i}].fail.effects 的效果 ${String(e.kind)} 沒有人登記`)
      })
    }
    const ship = wreckRaw?.ship
    if (ship !== null && typeof ship === 'object' && (ship as Record<string, unknown>).debris !== undefined) {
      wreck.ship.debris.forEach((row, i) => {
        for (const e of row.give) if (!effectOf(e.kind)) problems.push(`${wreckAt}：ship.debris[${i}] 的效果 ${String(e.kind)} 沒有人登記`)
      })
    }
    if (k.content.hasKind('item')) {
      for (const d of wreck.ship.drop) if (!k.content.has('item', d.item)) problems.push(`${wreckAt}：ship.drop 的物品 ${d.item} 不在內容裡`)
      for (const id of wreck.ship.big) if (!k.content.has('item', id)) problems.push(`${wreckAt}：ship.big 的物品 ${id} 不在內容裡`)
    }
    if (problems.length) throw new ContentError(problems)
  },
}

