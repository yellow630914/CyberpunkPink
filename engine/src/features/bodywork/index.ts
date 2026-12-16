// L6 功能：身體療程與生殖器手術（CHARACTER 1.3、1.4 節；DATA 第 8 節末；DECISIONS「M7 第四批裁決」Q30～Q38；dev/adr/0024 D12；dev/work/M7-ts-bodywork.md；M7-plan 第 42 張）。
// 主角在蜜腺療養院（設施種類有 bodywork 欄位）做身體療程（每 7 天每格長一級）、生殖器手術（裝、拆、換），男性主角第一次療程前驗受體。
// 改身體一律經過核心的 bodyPatch（性別由核心照表換）；這個功能不直接寫 profile、不直接改 gender。主角之外只替名冊上的夥伴做（下面）。
//
// 接上核心的地方：
//   內容  bodywork_rule（規則表，overridable；id: default）：model.ts 的 DEFAULT_BODYWORK_RULE；載入時檢查格式（每個欄位都要寫）；
//         設施種類（facility_type）多讀 bodywork: {}（物件就算；載入之後 ready 檢查格式）
//   條件  用別人登記的：at_facility（站在哪種設施）、in_roster（夥伴在不在名冊上）
//   量表  用別人登記的：affinity（夥伴對主角的親密度，他的「同意」）
//   狀態  主角的 actor.ext.bodywork：{ course?, receptor? }（形狀見 model.ts；只經由報告裡的 actor.ext 變更寫）；狀況 bodywork_growing（療程期間）、bodywork_recovery（術後休養，帶 until），只給描寫用
//   掛鉤  time.passed 順序 18（在 NPC 的日子 16 之後、導演 20 之前；time.ts）：長與每日事件；進行中的活動不放行 commit:bodywork.grow 時先不長（G3）
//   身體  用核心的 bodyOf／planBody／bodyPatch（creation 回答 body.of、body.patch，cyberware 回答 body.block）
// 報告：bodywork.course、bodywork.grow（system；每一格帶 body_change）、bodywork.day（system；帶 bodywork_day）、bodywork.stop、bodywork.receptor、bodywork.surgery（帶 body_change）。
// 對外：bodyworkHere、readBodywork、bodyPatients、companionProblem、courseQuote／courseDraft、stopDraft、receptorDraft、surgeryQuote／surgeryDraft、bodyworkView。
//
// 夥伴（高優先第 3 項）：療程、手術、受體檢驗、停療程都可以指定對象 who（名冊上的人；身體由 npcs 回答 body.of、body.patch）：他的療程記在他自己的 actor.ext.bodywork，
//   他對主角的親密度要到規則表 companion.affinity 的門檻（療程 40、手術 60）才同意；錢與時間由主角出；夥伴的長不出 body_change 與每日事件（那些事件是寫主角自己的身體）。
// 車庫生技（高優先第 4 項；CRAFTING 8.2）：設施種類的 bodywork 寫 { garage: true }（現在是同人攤）：只做療程，價錢是蜜腺的 price_pct%、每 days_per_step 天長一級、
//   不驗受體、不看蜜腺好感（只看同人眾的敵對值）；開始時擲 mutation_pct%：中了做完的那一次多長或縮一級（沒被選到、有級數、不含胸與臉的一格）。
//
// 沒有做：分期與退錢；每日事件的內容與事件範圍（第 43 張的資料）；畫面（第 44 張）。

import type { ContentEntry, Feature, Kernel } from '../../core'
import { ContentError, isRecord } from '../../core'
import { timeDrafts } from './time'
import { BODYWORK_RULE_KIND, FACILITY_TYPE_KIND, OWNER, ruleProblems } from './model'

export { bodyworkHere, companionProblem, courseDraft, courseQuote, receptorDraft, stopDraft } from './course'
export type { BodyworkHere, CourseQuote, CourseQuoteCell, CourseCellInput, PayOpts } from './course'
export { surgeryDraft, surgeryQuote } from './surgery'
export type { SurgeryPlan, SurgeryQuote } from './surgery'
export { bodyPatients, bodyworkView } from './view'
export type { BodyPatient, BodyworkView, CourseViewCell } from './view'
export {
  BODYWORK_DAY_POINT, BODYWORK_RULE_KIND, BODY_CHANGE_POINT, COURSE_ACTION as BODYWORK_COURSE_ACTION, DAY_ACTION as BODYWORK_DAY_ACTION, DEFAULT_BODYWORK_RULE, GROWING as BODYWORK_GROWING,
  GROW_ACTION as BODYWORK_GROW_ACTION, RECEPTOR_ACTION as BODYWORK_RECEPTOR_ACTION, RECOVERY as BODYWORK_RECOVERY, STOP_ACTION as BODYWORK_STOP_ACTION, SURGERY_ACTION as BODYWORK_SURGERY_ACTION,
  OWNER as BODYWORK_OWNER, bodyworkRule, readBodywork,
} from './model'
export type { BodyworkExt, BodyworkRule, CourseRec } from './model'

export const bodyworkFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: BODYWORK_RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 順序 18：在 NPC 的日子（16）之後、導演（20）之前
    k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
      const drafts = timeDrafts(k, state, from, to)
      return drafts.length > 0 ? drafts : undefined
    }, 18)
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    if (k.content.hasKind(FACILITY_TYPE_KIND)) {
      for (const t of k.content.list<ContentEntry & { bodywork?: unknown }>(FACILITY_TYPE_KIND)) {
        if (t.bodywork !== undefined && !isRecord(t.bodywork)) problems.push(`${FACILITY_TYPE_KIND}/${t.id}：bodywork 要是物件（現在可以是空的 {}）`)
      }
    }
    // 載入了規則表：勢力要查得到（沒載入用預設，預設的勢力在不在不查）
    const rule = k.content.hasKind(BODYWORK_RULE_KIND) ? k.content.get<ContentEntry & { faction?: unknown; garage?: unknown }>(BODYWORK_RULE_KIND, 'default') : undefined
    if (rule && typeof rule.faction === 'string' && k.content.hasKind('faction') && !k.content.has('faction', rule.faction)) problems.push(`${BODYWORK_RULE_KIND}/default：faction 的勢力 ${rule.faction} 查不到`)
    // 車庫的勢力：明寫了才查（沒寫用預設，預設的勢力在不在不查）
    const gf = isRecord(rule?.garage) ? rule!.garage.faction : undefined
    if (typeof gf === 'string' && k.content.hasKind('faction') && !k.content.has('faction', gf)) problems.push(`${BODYWORK_RULE_KIND}/default：garage.faction 的勢力 ${gf} 查不到`)
    if (problems.length > 0) throw new ContentError(problems)
  },
}
