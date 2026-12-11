// L6 功能：深海（M6-deep；CYBERSPACE 8.6 節、8.1 節；NETRUNNING 第 7 節；DATA 第 10 節；dev/adr/0021 第十節、W64～W70；dev/work/M6-deep.md）。
//
// 一趟潛水：從牆進來 → 海域 d8 與海況 d8 → 每個海域兩層（第一層外圍、第二層中心；最後一場是首領）→ 海流與浮點 → 三選一（上浮、跟著海流往下、去群落、回渡口）。
// 每個海域開一次 netrun（區是 deep_rule.region：沉溺區 pressure: sink）。八種地形在 terrain.ts（M6-deep-seas）。
// 更深的地方（0ct；SPEC-0cl-sea 決定 9）：三選一的「往更深處」走進無燈海（群落的第三種，colony.deep；全隊沉溺到 colony_rule.deep_sink 才列）。
//
// 接上核心的地方：
//   內容  deep_rule（規則表，overridable，id: default：region、fragment_share、axis_share、float_layer1、calm_at、down_sink、habit_days、colony_sink、dream_foe、bosses、states、sediment、grade_by_depth）、
//         deep_sea（海域，overridable，八個各一筆：name、axis、terrain、sediment、habit、creatures；terrain 這一張只收格式）
//   效果  deep_sediment（ai: false，只有內建的來源收）：站的這一格擲一份沉積（deep 的 net_region 的檔案庫表只有這一列）
//   活動  deep（order 52）：進行中 = state.ext.deep.run 在；start 收 { from: 'wall' }（wreck 過牆之後發；沒有渡口時）與 { from: 'colony' }（渡口的「潛入深海」：新的一趟，深度 1）
//   狀態  state.ext.deep：形狀見 model.ts
//   放行  活動 deep 自己的清單見 trip.ts 的 DEEP_ALLOW；潛入（dive）進行中放行 commit:deep.、colony.start、commit:colony.（渡口的 deep.start 由 colony 放行）；網內的一趟（netrun）進行中放行 commit:deep.
//   掛點  用 netrun 宣告的：netrun.foe_ref（遭遇的敵人：碎片或生物、首領）、netrun.finish_request（站上浮點上浮時收掉這一趟）；
//         ai.net（核心；0cv）：給 AI 請求的網內地點，一趟潛水進行中時是哪一片海域（net.ts）
//         report.where（核心；0im ②，dev/adr/0116）：報告的地名，一趟潛水進行中時是深海的海域與層；開一趟的那一份照它寫進的那一趟（where.ts）
//         report.before（記地圖、第幾層）、netrun.event_sink（漲潮：事件給的沉溺每一筆多 +sink_plus）、report.after（run 清掉之後發 deep.end）、activity.end（netrun 收掉、戰敗被接受、從群落回來）、
//         k.battle.on('battle.start' | 'attack.after' | 'sink.before')、k.battle.modifier（ai_target_pct：溫和）、k.battle.onEnd（首領的沉積）、k.grid.usesOf（浮點）
//   地形  terrain.ts：report.before（一層開始與結束、離開海域；和 deep 自己的合成一個處理函式，因為同一個掛點的回答彼此看不到）、battle.start／round.start／moved、修正 hit／decay、onEnd、檢定修正、grid.onEnter（鏡面）；入口 resetShapeDraft（deep.reset_shape）、changeBackDraft（deep.change_back）
//   條件  不登記
// 報告（kind netrun）：deep.sea（進一個海域）、deep.choice（三選一；回渡口的 result 是 ferry，收尾 colony）、deep.surface（浮點上浮）、deep.end（這一趟結束）。
// 對外：deepView、optionsOf／choiceDraft／floatDraft／useDeep、rollSediment、pickFoe／foeRefOf、seaOpen／seasLeft、readDeep、deepRules。

import type { Feature, GameState, Kernel } from '../../core'
import { ContentError } from '../../core'
import { bossDrop, calmMod, onAttack, onBattleStart, onSinkBefore } from './battle'
import { foeRefOf } from './foes'
import {
  ACT_DEEP, ACT_DIVE, ACT_NETRUN, ENEMY_KIND, ITEM_KIND, OWNER, RULE_KIND, SEA_KIND, deepRuleProblems, deepRules, deepSeaProblems, mirrorFoes, readDeep, seasOf, terrainKeys,
} from './model'
import { netPlace } from './net'
import { reportWhere } from './where'
import { registerSediment } from './sediment'
import { installTerrain } from './terrain'
import { DEEP_ALLOW, afterReport, beforeReport, eventSinkPlus, finishRequest, onActivityEnd, startTrip, usesOf } from './trip'
import { SEDIMENT_EFFECT } from './model'

export { deepView } from './view'
export { reportWhere as deepWhere } from './where'
export type { DeepView } from './view'
export { DEEP_ALLOW, bossAlive, choiceDraft, colonySite, deeperSink, deeperSite, ferrySite, floatBlock, floatDraft, optionsOf, useDeep } from './trip'
export type { ChoiceId, ChoiceOption } from './trip'
export { axisWeights, fragmentPool, foeRefOf, pickBoss, pickFoe } from './foes'
export { calmCount, rollSediment, sedimentCount } from './sediment'
export {
  TERRAIN_ACTIONS as DEEP_TERRAIN_ACTIONS, TERRAIN_RUN_FIELDS as DEEP_TERRAIN_RUN_FIELDS, calledOf, changeBackBlock, changeBackDraft, costumeOf, mirrorOf, mirrorRoll, resetShapeBlock, resetShapeDraft, terrainBefore, terrainDc, terrainOf, tetherOf,
} from './terrain'
export type { Costume } from './terrain'
export { fragmentsAll, fragmentsOpen, netrunSetup, rollSea, seaOpen, seasLeft, sourceAllowed } from './seas'
export {
  ACTIONS as DEEP_ACTIONS, ACT_DEEP as DEEP_ACTIVITY, ATTACKED as DEEP_ATTACKED, DEFAULT_DEEP, DEFAULT_REGION as DEEP_DEFAULT_REGION, DEFEAT_EVENT as DEEP_DEFEAT_EVENT, EXT as DEEP_EXT,
  DEFAULT_TERRAIN as DEEP_DEFAULT_TERRAIN, ORIGIN_BY as DEEP_ORIGIN, RULE_KIND as DEEP_RULE_KIND, TERRAIN_KEYS as DEEP_TERRAIN_KEYS, SEA_KIND as DEEP_SEA_KIND, SEDIMENT_EFFECT as DEEP_SEDIMENT_EFFECT, USES as DEEP_USES, axisOf as deepAxisOf, deepChange, deepRuleProblems,
  deepRules, deepSeaProblems, gradeAt as deepGradeAt, mirrorFoeAt as deepMirrorFoeAt, readDeep, seaById as deepSeaById, seasOf as deepSeas, terrainKeys as deepTerrainKeys, terrainRuleProblems as deepTerrainRuleProblems,
} from './model'
export type { BossKind, DeepLast, DeepRules, DeepRun, DeepSea, DeepState, EndHow, StateEffects, StateRow, TerrainKey, TerrainRules } from './model'

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

export const deepFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: deepRuleProblems })
    k.content.defineKind({ kind: SEA_KIND, owner: OWNER, overridable: true, validate: deepSeaProblems })
    registerSediment(k, OWNER)

    // ---- 活動 deep：一趟潛水 ----
    k.activity.define({
      kind: ACT_DEEP, owner: OWNER, order: 52,
      active: (state) => {
        const r = readDeep(state).run
        return r ? { id: r.id, label: `深海（第 ${r.depth} 個海域）` } : null
      },
      allow: [...DEEP_ALLOW],
      reason: () => '你還在深海裡，要先上浮。',
      start: (kk, state, setup, origin) => startTrip(kk as Kernel, state, setup, origin),
    })
    // 潛入（dive）進行中：深海的報告、去群落的入口要放行（過牆的 deep.start wreck 已經放行；這裡放行也無害）
    k.activity.allow(ACT_DIVE, 'commit:deep.', OWNER)
    k.activity.allow(ACT_DIVE, `${ACT_DEEP}.start`, OWNER)
    k.activity.allow(ACT_DIVE, 'colony.start', OWNER)
    k.activity.allow(ACT_DIVE, 'commit:colony.', OWNER)
    // 網內的一趟（netrun）進行中：站上浮點上浮的報告
    k.activity.allow(ACT_NETRUN, 'commit:deep.', OWNER)

    // ---- netrun 宣告的掛點（只認名字與格式，不 import） ----
    const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
    on('netrun.foe_ref', OWNER, ((p: Parameters<typeof foeRefOf>[1]) => foeRefOf(k, p)) as never)
    on('netrun.finish_request', OWNER, (({ state, run }: { state: GameState; run: { map: string; origin: { by: string } } }) => finishRequest(state, run)) as never)
    // 沉溺區裡事件給的沉溺，每一筆多給的量（海況漲潮；netrun 夾在 hit_cap；dev/adr/0022 F6）
    on('netrun.event_sink', OWNER, (({ state }: { state: GameState }) => eventSinkPlus(k, state)) as never)
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome }) => onActivityEnd(k, state, kind, origin, outcome))
    k.hooks.on('report.before', OWNER, ({ state, draft }) => beforeReport(k, state, draft))
    k.hooks.on('report.after', OWNER, ({ state, report }) => afterReport(state, report))
    // 給 AI 請求的網內地點（掛點 ai.net；0cv；net.ts）：一趟潛水進行中時是哪一片海域
    k.hooks.on('ai.net', OWNER, ({ state }) => netPlace(k, state))
    // 報告的地名（掛點 report.where；0im ②；where.ts）：一趟潛水進行中時日誌寫深海的海域與層，不寫走進網內之前的接入點
    k.hooks.on('report.where', OWNER, ({ state, draft }) => reportWhere(k, state, draft))

    // ---- 戰鬥 ----
    k.battle.on('battle.start', OWNER, ({ run }) => onBattleStart(k, run))
    k.battle.on('attack.after', OWNER, ({ run, attacker }) => onAttack(run, attacker))
    k.battle.on('sink.before', OWNER, ({ run, unit, amount, out }) => onSinkBefore(run, unit, amount, out))
    k.battle.modifier(OWNER, (q) => calmMod(q as never))
    k.battle.onEnd(OWNER, ({ state, battle, outcome }) => bossDrop(k, state, battle, outcome))

    // ---- 浮點 ----
    k.grid.usesOf(OWNER, (ctx, marker) => usesOf(k, ctx, marker))

    // ---- 八種地形（M6-deep-seas；報告之前的那一份在 trip.ts 的 beforeReport 裡和 deep 自己的合成一個）----
    installTerrain(k, OWNER)
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    const rules = deepRules(k)
    const items = k.content.hasKind(ITEM_KIND)
    const enemies = k.content.hasKind(ENEMY_KIND)
    // 規則表的問題寫成「deep_rule/default：」開頭（M6-data-seams）：指得到是哪一筆，testkit 的 worldFor 才能整筆濾掉（測試世界沒有 en_deep_*）；
    // 資料沒寫這一筆（用的是預設）時，預設的引用（預設的 bosses 是空的、倒影只在有鏡面的海域查）照查，開頭一樣
    const at = `${RULE_KIND}/default`
    rules.sediment.forEach((row, i) => {
      if (items) for (const id of row.items ?? []) if (!k.content.has(ITEM_KIND, id)) problems.push(`${at}：sediment[${i}] 的物品 ${id} 不在內容裡`)
    })
    if (enemies) {
      for (const [kind, list] of Object.entries(rules.bosses)) for (const id of list) if (!k.content.has(ENEMY_KIND, id)) problems.push(`${at}：bosses.${kind} 的敵人 ${id} 不在內容裡`)
      for (const sea of seasOf(k)) for (const id of sea.creatures ?? []) if (!k.content.has(ENEMY_KIND, id)) problems.push(`${SEA_KIND}/${sea.id}：creatures 的敵人 ${id} 不在內容裡`)
    }
    if (items) {
      for (const sea of seasOf(k)) {
        for (const id of Array.isArray(sea.sediment) ? sea.sediment : sea.sediment ? [sea.sediment] : []) if (!k.content.has(ITEM_KIND, id)) problems.push(`${SEA_KIND}/${sea.id}：sediment 的物品 ${id} 不在內容裡`)
      }
    }
    // 鏡潮：倒影要查得到（沒有鏡潮的海域不查）
    if (enemies && seasOf(k).some((sea) => terrainKeys(sea).includes('mirror'))) {
      for (const foe of mirrorFoes(rules.terrain)) if (!k.content.has(ENEMY_KIND, foe)) problems.push(`${at}：terrain.mirror_foe 的敵人 ${foe} 不在內容裡（有海域的地形是鏡面）`)
    }
    // 夢雨：那件事開的時候每一場遭遇多一隻浮游的殘夢（dream_foe）：有夢雨這個海況，那個敵人要查得到（B 同類：bosses、creatures）
    // （資料的規則表自己沒寫 dream_foe、用的是程式預設時不查：預設的指的是資料裡的敵人，假世界沒有它）
    if (enemies && k.content.get<{ id: string; dream_foe?: unknown }>(RULE_KIND, 'default')?.dream_foe !== undefined && rules.states.some((st) => st.effects.dream_rain === true) && !k.content.has(ENEMY_KIND, rules.dream_foe)) {
      problems.push(`${at}：dream_foe 的敵人 ${rules.dream_foe} 不在內容裡（有海況是夢雨）`)
    }
    if (!k.effects.has(SEDIMENT_EFFECT)) problems.push(`效果 ${SEDIMENT_EFFECT} 沒有登記`)
    if (problems.length) throw new ContentError(problems)
  },
}
