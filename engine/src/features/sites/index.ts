// L6 功能：要地（SITES 1.3、10、10.1、15 節；DISTRICTS 1.3 節；EVENTS 2.4（move）、3.1（enter_floor）；DATA 14.4 節；dev/adr/0021 W93～W103；dev/work/M6-sites.md）。
//
// 內容種類 site：一處多層的要地（地圖是 special_map、樓層和它的 sheets 一一對應）、從街上或另一處要地進去的幾個入口、每一層的守衛。
// 從街上站在入口設施的標記上列「進入<要地>：<入口>」；進去之後是活動 site（run 在 ＝ 進行中）：在多層地圖裡走、走樓梯換層（守備換成新一層的、發 enter_floor）、
// 站在入口列「離開」、地下通道連到另一處要地、戰敗被接受之後被丟回入口外面。每次進去都重開一份實例（W98）。
// 「人在哪一處」看地圖實例的 place（核心的 placeOf）；state.location 不動（W95）。
//
// 接上核心與別的功能的地方：
//   內容   site（載入之後 ready 查：地圖、樓層、入口的落腳處、from、守衛、敵人的單位來源；warnings：入口少於兩個、每個入口都要先打）
//   狀態   state.ext.sites = { run?: { kind, id, map, entry, floor, since }, seq }
//   活動   site（order 60；放行見 model.ts 的 SITE_ALLOW；start 的 setup：{ site, entry } 或 { site, floor?, at? }）
//   格子   usesOf（街上的入口、離開、前往另一處）、onSheet（換層）
//   掛鉤   activity.end（入口先打一場：贏了再開一次活動 site）、report.after（戰敗被接受之後被丟出來；人被任何別的效果搬離這一趟的地圖就只清掉，0dq）、director.move（回答 site）、
//          director.grade（人在這一趟的地圖上時回答要地或任務區域的等級；M7-engine-H GG-8）
// 報告：sites.go（點了入口）、sites.gate（入口要先打一場）、sites.enter、sites.floor、sites.leave、sites.thrown；觸發點 enter_floor：where { place: 'site', site, district, floor }。
// 不碰別的功能：回街上用效果 move（world 註冊；沒有人註冊時離開灰掉）；守衛的格式照探索的地圖實例 ext 慣例寫（guards、grade、dc_base、origin），不 import。
//
// 任務區域那一半（M6-areas；areas.ts 資料與光線、areaRun.ts 進出與格子上的事、refresh.ts 重擺）：
//   內容   area（SITES 第 11 節；不 overridable）、area_rule（規則表，overridable，id default；DEFAULT_AREA_RULES）
//   活動   同一個 site：start 的 setup 有 area 就走任務區域；run.kind 是 area
//   格子   usesOf（街上的「進入<區>」、E 離開、L 翻找、R 短休）、onMark M 遭遇、P 陷阱、onSheet（換層發 enter_floor）、lightOf（光線）
//   掛鉤   battle.onEnd（打贏了那一格 used）、report.after（戰敗丟出來）、director.move（回答 area）
// 報告：sites.enter、sites.floor、sites.leave、sites.thrown（同要地）；sites.trap、sites.loot、sites.rest；觸發點 enter_floor、open、rest：where { place: 'area', area, district, floor }。

import type { Feature, GameState, GridUse, Kernel, ReportDraft } from '../../core'
import { ContentError, isRecord } from '../../core'
import { AREA_KIND, RULE_KIND, areaLight, areaOf, areaProblems, areaReadyProblems, areaRuleProblems, areaRules } from './areas'
import { onAlarmStep } from './alarm'
import { installDescribers, siteFieldProblems } from './describe'
import { onFloodStep } from './flood'
import { answerAreaMove, areaInsideUses, areaOnSheet, areaStreetUses, areaUseHere, isAreaSetup, onBattleEnd, onEncounter, onTrap, startArea, thrownAreaDraft } from './areaRun'
import { insideUses, placeName, startSite, streetUses, thrownDraft, useHere } from './enter'
import { onSheet } from './floors'
import { installLostPlace, lostPlaceDraft } from './lost'
import type { SiteEntity } from './model'
import { ACT_THROWN, ACTIVITY, KIND, OWNER, SITE_ALLOW, readRun, siteOf, siteProblems, siteReadyProblems, siteWarnings } from './model'
import { answerMove } from './move'

export { enterFloor, entryBlock, goDraft, leaveDraft, startSite, thrownDraft } from './enter'
export * from './model'
export { markersOfSheet, siteEntries, siteView } from './views'
export type { MarkerView, SiteEntryRow, SiteView } from './views'
export * from './areas'
export { areaBlock, areaWhere, campBlock, campDraft, exitAreaDraft, goAreaDraft, lootDraft, restDraft, startArea, thrownAreaDraft } from './areaRun'
export { alarmLeft } from './alarm'
export { floodActive, floodBlock, floodedFloors, tideHigh } from './flood'
export { hazardOf, hazardOnEnter } from './hazard'
export { genSpecOf, regenMap } from './regen'
export { refreshMap, refreshRoom, refreshSheet } from './refresh'

export const sitesFeature: Feature & { useHere(k: Kernel, state: GameState, id: string): ReportDraft } = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind<SiteEntity>({ kind: KIND, owner: OWNER, validate: (e) => siteProblems(k, e as unknown as Record<string, unknown>), fieldProblems: (e) => siteFieldProblems(e) })
    installDescribers(k)
    k.content.defineKind({ kind: AREA_KIND, owner: OWNER, validate: (e) => areaProblems(k, e as unknown as Record<string, unknown>) })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: (e) => areaRuleProblems(k, e as unknown as Record<string, unknown>) })

    k.activity.define({
      kind: ACTIVITY, owner: OWNER, order: 60,
      active: (state) => {
        const run = readRun(state)
        return run ? { id: run.id, label: `在${placeName(k, run)}裡` } : null
      },
      allow: [...SITE_ALLOW],
      reason: (state) => {
        const run = readRun(state)
        return `你在${run ? placeName(k, run) : '要地'}裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。`
      },
      start: (kk, state, setup) => (isAreaSetup(setup) ? startArea(kk as Kernel, state, setup) : startSite(kk as Kernel, state, setup)),
    })

    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => [...streetUses(k, ctx, marker), ...insideUses(k, ctx, marker), ...areaStreetUses(k, ctx, marker), ...areaInsideUses(k, ctx, marker)])
    k.grid.onSheet(OWNER, (ctx) => onSheet(k, ctx))
    k.grid.onSheet(OWNER, (ctx) => areaOnSheet(k, ctx))
    k.grid.lightOf(OWNER, (ctx) => areaLight(k, ctx))
    // 要地入口的警報（每一步花時間、時間到了增援）與任務區域的淹水（擋住通往淹水層的樓梯）：M7-world-gaps
    k.grid.onEnter(OWNER, (ctx) => onAlarmStep(k, ctx, areaRules(k).alarm_step_minutes))
    k.grid.onEnter(OWNER, (ctx) => onFloodStep(k, ctx))
    // 任務區域的格子：遭遇 M 踩到開打、陷阱 P 踩到先擲察覺（藏貨 L、安全點 R 是站上去才列的項目）
    k.grid.onMark('M', OWNER, (ctx, marker) => onEncounter(k, ctx, marker))
    k.grid.onMark('P', OWNER, (ctx, marker) => onTrap(k, ctx, marker))
    k.battle.onEnd(OWNER, ({ state, battle, outcome }) => onBattleEnd(state, battle, outcome))

    // 入口要先打一場：贏了再開一次活動 site（passed：不再打、不再查 requires）；輸了照戰敗走，人還在門外
    k.hooks.on('activity.end', OWNER, ({ kind, origin, outcome }) => {
      if (kind !== 'battle' || outcome !== 'win' || origin.by !== OWNER) return
      const s = isRecord(origin.ext?.sites) ? origin.ext!.sites : null
      if (!s || s.gate !== true || typeof s.site !== 'string' || typeof s.entry !== 'string') return
      return { launch: [{ kind: ACTIVITY, setup: { site: s.site, entry: s.entry, passed: true }, origin: { by: OWNER, ref: s.site } }] }
    })

    // 這一趟（run）還在、但人已經不在它的地圖上：收掉。兩種來路：
    //   戰敗被接受之後（人還在這份實例上 → 丟出來；戰敗的事件把人帶去別處了 → 只清掉）；
    //   任何別的把人搬走的報告（事件的效果 move 到街區、傳送、開車、乘車……沒有走入口離開，0dq）→ 只清掉：關掉那份實例、清 run、發 activity.end。
    // 用 report.after：效果（可能把人搬走）在接受那一份或事件視窗裡才套上，activity.end 時還看不到；只看「人在不在 run.map 上」，不認是誰搬的，之後新增的搬法也不會漏。
    // 回上一份要地實例（sites.enter 換掉 prev）或換層時 maps.at 還在 run.map 上，不會被當成搬走。
    k.hooks.on('report.after', OWNER, ({ state, report }) => {
      if (report.rewind) return
      const run = readRun(state)
      if (!run) return
      // 在這裡接下的委託（任務點開的副本；v0.1.7 C4）：人暫時站在副本的地圖上，做完、撤退、失敗會放回來這一格，這一趟留著；副本裡的戰敗由副本自己收
      if (k.activity.get('commission')?.active(state)) return
      // 那一處不在這份內容裡了（lost.ts；讀檔時正在戰鬥或委託裡，做完才收）
      const lost = lostPlaceDraft(k, state)
      if (lost) return [lost]
      const defeat = report.action === 'defeat.accept' || report.action === 'defeat.option'
      if (!defeat && state.maps.at?.map === run.map) return
      return [run.kind === 'area' ? thrownAreaDraft(k, state, run) : thrownDraft(k, state, run)]
    })

    // 讀檔時站的那一處不在這份內容裡了：收掉這一趟、人回到街上（lost.ts；v0.1.7 SD-3）
    installLostPlace(k)

    // 導演宣告的掛點：只認名字與格式（不 import director）
    const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    onHook('director.move', OWNER, (({ move }: { move: Record<string, unknown> }) => answerMove(k, move) ?? answerAreaMove(k, move)) as never)
    // director.grade（M7-engine-G GG-8，M7-engine-H 補上）：人站在這一趟要地或任務區域的地圖上時，事件的簡寫戰鬥照那一處的等級
    onHook('director.grade', OWNER, (({ state }: { state: GameState }) => runGrade(k, state)) as never)
  },

  ready(kernel) {
    const problems = [...siteReadyProblems(kernel as Kernel), ...areaReadyProblems(kernel as Kernel)]
    if (problems.length) throw new ContentError(problems)
  },

  warnings: (kernel) => siteWarnings(kernel as Kernel),

  useHere(k, state, id) {
    return areaUseHere(k, state, id) ?? useHere(k, state, id)
  },
}

export { ACT_THROWN as SITES_THROWN }

/** director.grade 的回答（GG-8）：這一趟（要地或任務區域）還開著、人站在它的地圖上，回那一處的 grade（1～5）；其餘不回。 */
export function runGrade(k: Pick<Kernel, 'content'>, state: GameState): { grade: number } | undefined {
  const run = readRun(state)
  if (!run || state.maps.at?.map !== run.map) return undefined
  const grade = run.kind === 'area' ? areaOf(k, run.id)?.grade : siteOf(k, run.id)?.grade
  return typeof grade === 'number' && Number.isInteger(grade) && grade >= 1 && grade <= 5 ? { grade } : undefined
}
