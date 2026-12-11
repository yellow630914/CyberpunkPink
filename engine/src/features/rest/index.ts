// L6 功能：休息（DOWNTIME 第 1、2 節；EVENTS 3.1 節；CORE_RULES 4.1、4.2 節；dev/adr/0016 第六節；dev/work/M2-rest-housing.md；dev/work/M5-home-base.md）。
//
// 喘口氣（60 分鐘）、睡一覺（可選 4、6、8 小時，預設 8 小時＝480 分鐘；回復率按時數比例；上次睡醒要過 6 小時才能再睡；0ht）、睡在哪裡的差別（露宿、有床位的設施、自己的住處）。
// 住處（租、退、房租、欠繳與換鎖、買斷、安全屋、升級、進出家門）在 M5-home-base 搬到 features/home：這裡問它註冊的條件 at_home（站在自己的住處）、has_home、home_level、home_locked 決定「睡在自己的住處」。
// 家具、舒適度、儲物、住戶不在這裡；治療、沉溺的消退、成癮是 M4。
//
// 接上核心的地方：
//   內容  rest_rule（id: default，蓋掉內建的規則數字；deposit_weeks、lock_weeks、rent_order 三個鍵搬到 home_rule 了，舊資料還寫著時給警告：warnings）；
//         設施的種類（world 的 facility_type）多讀一個欄位 sleep: { rate, cost }（載入之後 ready 檢查格式）
//   條件  slept_within { hours }；讀別人的 at_home { level_min }、has_home、home_level { min }、home_locked（沒有人註冊就沒有「睡在自己的住處」這一項）
//   衍生數值  sleep_recover_pct：這個功能定義，基礎 0；睡一覺的回復率再加這麼多個百分點（藥的被動效果加 provider，所有睡處都加）
//   掛點  rest.done：這個功能是發的人（喘口氣用核心的 restDone、睡一覺用共用的 sleepChanges）；睡覺時帶 spot（睡在哪：home、facility、wild）與 minutes，住處的加成只套在睡在家的時候；
//         也回答 rest.done（sleep）：誰睡的（含 sites 的營地 camp）都記上次睡醒的時間、喘口氣次數歸零（M7-engine-followups 第二輪第 10 項）
//         rest.sleep_gate（核心宣告）：回答「距上次睡一覺太近」（sleep_gap_hours）；營地與別處共用這個間隔
//         rest.sleep_bonus（這個功能宣告，home 回答）：{ state, who, spot } → { pct, label } | void；睡一覺時每個隊員問一次，回答的 pct 加進回復率（和 sleep_recover_pct 並列）
//   格子  usesOf：人站在自己住處的設施上列「睡一覺」「喘口氣」；站在有 sleep 的設施上列「睡一覺」；在家的地圖裡不列（那是 home 的格子）
//   狀態  state.ext.rest：{ lastSleep, breaths }（形狀見 model.ts；只經由報告裡的 ext 變更寫；舊存檔的 home 欄位由 home 在讀檔時搬走）
// 讀的：k.stats（max_hp；沒有人註冊時照 CORE_RULES 4.1 節）、actor.conditions 的共用狀況 treated（傷口處理過；M2 只讀）、k.activity.blockOf、k.content（block、facility_type）。
// 在家的診療室（at_home 的 use: clinic）睡一覺算傷口處理過（sleepOptions 的 treated；M5-home-links）。
// 報告（kind downtime）：rest.breath、rest.sleep；觸發點 rest、sleep_out（露宿）、home（睡在自己的住處）。
// 計數器：睡一覺的報告多一筆 { op: 'counter', key: 'sleeps:<週>', delta: 1 }（核心的 sleepChanges 給；睡下去那一刻所在的週；features/sink 週一讀上一週的，DOWNTIME 3.3 節的自然下降）。
// 對外：breathDraft、sleepDraft、sleepOptions（以及各自的 …Block）、readRest、restRules。

import type { Condition, ConditionCtx, ContentEntry, Feature, GridUse, Kernel } from '../../core'
import { ContentError, isHomeMapKind, toMinutes } from '../../core'
import { breathBlock, sleepBlock, sleepGapBlock, sleepOptions, sleptChanges } from './ops'
import { FACILITY_TYPE_KIND, OWNER, REST_HEAL_PCT, REST_LOAD_AWAY_PCT, RULE_KIND, SLEEP_RECOVER_PCT, readRest, ruleProblems, ruleWarnings, sleepProblems } from './model'

export { breathBlock, breathDraft, sleepBlock, sleepDraft, sleepGapBlock, sleepLengths, sleepOptions } from './ops'
export type { SleepLength, SleepOption, SleepOpts, SleepSpotId } from './ops'
export { DEFAULT_REST_RULES, blankRest, readRest, restRules, sleepFacilityAt } from './model'
export type { Level, RestRules, RestState, SleepDef } from './model'

const isHours = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

export const restFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    // 喘口氣不寫正文、不算一樓（日常 daily；dev/adr/0033）；睡一覺寫正文（rest_long）（M7-chains-a）
    k.chainRoutes.route({ action: 'rest.breath', chain: 'daily', owner: OWNER })
    k.chainRoutes.route({ action: 'rest.sleep', chain: 'rest_long', owner: OWNER })

    // 共用的睡一覺（M7-engine-followups 第二輪第 10 項；M7-plan §9.12 AS 選 b）：誰要讓人睡一覺都先問 rest.sleep_gate，這裡回答「距上次太近」；
    // 誰睡的（這個功能的睡一覺、sites 的營地）都發 rest.done（sleep），這裡記上次睡醒的時間、喘口氣次數歸零
    k.hooks.on('rest.sleep_gate', OWNER, ({ state }) => sleepGapBlock(k, state) ?? undefined)
    k.hooks.on('rest.done', OWNER, ({ state, kind, minutes }) => (kind === 'sleep' ? sleptChanges(state, minutes) : undefined))

    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })

    // 睡一覺的回復率再加幾個百分點（可以是負的，最低 −50；使用者 2026-12-03）：基礎 0，M4 的藥（被動效果、成癮的懲罰）加 provider；home 的舒適度走掛點 rest.sleep_bonus
    k.stats.defineStat({ id: SLEEP_RECOVER_PCT, owner: OWNER, name: '睡眠回復加成（百分點）', base: () => 0, min: -50, max: 100 })
    // 休息回的生命值多幾 %、不在自己的住處睡時感載退幾 %（M7-perk-stats；特質「好得快」、缺陷「認床」）
    k.stats.defineStat({ id: REST_HEAL_PCT, owner: OWNER, name: '休息回復的生命值加成（%）', base: () => 0, min: -90, max: 200 })
    k.stats.defineStat({ id: REST_LOAD_AWAY_PCT, owner: OWNER, name: '不在自己住處睡時感載少退（%）', base: () => 0, min: -100, max: 0 })

    // ---- 條件 ----
    k.conditions.register<Condition & { hours: number }>({
      kind: 'slept_within', owner: OWNER,
      validate: (raw) => (isHours(raw.hours) ? [] : ['hours 要是大於 0 的數字']),
      test(c, { state }: ConditionCtx) {
        const last = readRest(state).lastSleep
        return last !== null && toMinutes(state.time) - last <= c.hours * 60
      },
    })

    // ---- 站在自己住處的設施上：睡一覺與喘口氣；站在有 sleep 的設施上：睡一覺 ----
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
      if (isHomeMapKind(ctx.map.kind)) return []
      const kk = ctx.k as Kernel
      const st = ctx.state
      const options = () => sleepOptions(kk, st)
      // 站在自己的住處（at_home 成立）而且站的就是這一格設施
      if (st.location.facility === marker.id && kk.conditions.kinds().includes('at_home') && kk.conditions.test({ kind: 'at_home' }, { state: st, stats: kk.stats, timeRules: kk.timeRules })) {
        const home = options().find((o) => o.id === 'home')
        return [{ id: 'rest.sleep', name: '睡一覺', block: home?.block ?? sleepBlock(kk, st) }, { id: 'rest.breath', name: '喘口氣', block: breathBlock(kk, st) }]
      }
      if (st.location.facility === marker.id) {
        const fac = options().find((o) => o.id === 'facility')
        if (fac) return [{ id: 'rest.sleep', name: fac.cost > 0 ? `睡一覺（${fac.name}，${fac.cost}）` : `睡一覺（${fac.name}）`, block: fac.block }]
      }
      return []
    })
  },

  // 資料檢查的警告：舊資料包的 rest_rule 還寫著搬到 home_rule 的三個鍵（不擋載入）
  warnings(k) {
    return k.content.list<ContentEntry & Record<string, unknown>>(RULE_KIND).flatMap((e) => ruleWarnings(e))
  },

  ready(k) {
    const problems: string[] = []
    for (const t of k.content.list<ContentEntry & { sleep?: unknown }>(FACILITY_TYPE_KIND)) {
      if (t.sleep !== undefined) problems.push(...sleepProblems(t.sleep).map((m) => `${FACILITY_TYPE_KIND}/${t.id}：${m}`))
    }
    if (problems.length) throw new ContentError(problems)
  },
}

export { OWNER as REST_OWNER, RULE_KIND as REST_RULE_KIND }
