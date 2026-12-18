// 核心物件（L5 的最上面）：所有的登錄表與掛鉤掛在一個 kernel 上。功能用 install(kernel) 把自己接上。

import { ActionRegistry, FREE_ACTION } from './action/kinds'
import type { ActionKernel } from './action/action'
import { ActivityRegistry } from './action/activity'
import { IntentRegistry } from './action/intents'
import { TextRegistry } from './action/texts'
import { FORM_FILL_ACTION, FormRegistry } from './action/forms'
import { PromptVarRegistry } from './action/promptVars'
import { PromptDataRegistry } from './action/promptData'
import { DescribeRegistry } from './action/describe'
import { ChainRouteRegistry } from './action/chainRoutes'
import { registerCoreActivities } from './action/coreActivities'
import { registerCoreBattleActions } from './battle/actions'
import { STATUS_TOKENS, statusTokens } from './battle/tokens'
import { onField, unitTracks } from './battle/field'
import { BattleRegistry } from './battle/registry'
import type { ModQuery } from './battle/registry'
import type { ActorId, AttrId, SkillId } from './types'
import { MOD_KINDS, PUMP_JAM, battleStatusContentProblems, registerBattleKinds, registerWeaponClassKind, statusRuleOf } from './battle/rules'
import { registerProductKinds } from './content/product'
import { registerAudioKinds } from './content/audio'
import { ContentError } from './content/registry'
import type { ContentProblem } from './content/problems'
import { problemOf } from './content/problems'
import { specialMapProblems } from './grid/model'
import { GridRegistry } from './grid/registry'
import { createRulesKernel } from './rules/kernel'
import { districtStateText } from './rules/district'
import { buzzText } from './rules/buzz'
import type { Probe } from './state/probe'
import { VS_TAG_PREFIX, passiveContentProblems } from './rules/passive'
import { styleWarnings } from './rules/styleRefs'
import type { Condition, ConditionRegistry } from './rules/conditions'
import { LACE_PINK_TAG, RESIST_LACE } from './rules/tags'

export interface Kernel extends ActionKernel {
  /** 戰鬥的登錄表：行動、掛點、修正、單位的來源（現實與內海共用同一套引擎；dev/adr/0010） */
  battle: BattleRegistry
  /** 活動的登錄表：誰開誰的東西、進行中擋住什麼、做完交回給誰（戰鬥與等著選的戰敗核心內建；dev/adr/0016） */
  activity: ActivityRegistry
  /** 格子地圖的登錄表：站上標記會發生什麼、門過不過得去（現實的固定版面與內海的隨機生成共用；dev/adr/0012） */
  grid: GridRegistry
  /** 判讀的登錄表：把玩家的一段文字判成功能宣告的封閉清單裡的值（外殼 Game.readIntent 執行；dev/adr/0020 第十一節） */
  intents: IntentRegistry
  /** 文字槽的登錄表：狀態裡程式寫的一段字，可以在背景被 AI 換成它寫的（報告的 texts 代辦；外殼執行；dev/adr/0020 第十一節） */
  texts: TextRegistry
  /**
   * 填表的登錄表（dev/adr/0027 第一節；M7-ai-wiring）：功能宣告一張表（從清單挑、範圍裡的整數、一段字、幾列同樣的欄），AI 照表交一份，
   * 引擎只驗格式與範圍；表的 id 就是 AI 任務的 id（commission_gen、npc_act、flavor_roster、flavor_shop、npc_news）。外殼的 Game.readForm 讀、報告的 forms 代辦背景填
   */
  forms: FormRegistry
  /**
   * 提示詞的登錄表（dev/adr/0024 D4；M7-core-prompts）：vars 是變數字典裡「從遊戲狀態算得出來」的那幾個（PROMPTS 2.9 節）。
   * 外殼在 Game.useKernel 登記內建的（主角、日期、時刻、時段、所在地）；功能可以加自己的。
   * data 是注入配方的資料種類（PROMPTS 3.2 節；dev/adr/0027 第六節）：每一種一個 rows；任務要哪幾類由外殼的配方決定。
   * desc 是描述欄位（dev/adr/0036；PROMPTS 3.5 節；DATA 1.4 節）：每一種內容（人、勢力、地點）給 AI 的事實怎麼讀；外殼的場景層照配方的 place_desc、person_desc、faction_desc 挑
   */
  prompts: { vars: PromptVarRegistry; data: PromptDataRegistry; desc: DescribeRegistry }
  /**
   * 任務鏈的路由（dev/adr/0029 第一節；M7-chains）：功能算好的報告草稿交給外殼寫正文（Game.commitNarrated）時，照草稿的 action 選 AI_TASKS 第 3 節的哪一條鏈
   * （移動、交易、休息、事件、委託……）。沒登記的走通用的 narrated。功能只登記「哪一種報告走哪一條」，鏈的步驟由外殼定
   */
  chainRoutes: ChainRouteRegistry
  /** 已經裝上的功能的 id */
  features: string[]
  /** 還沒跑第二段的功能 */
  pendingReady: Feature[]
  /** 會給內容警告的功能（Feature.warnings）；contentWarnings 照順序問它們 */
  warners: Feature[]
}

/** 一個 L6 的功能：只往下 import 核心，用登錄表與掛鉤把自己接上。功能之間不直接 import。 */
export interface Feature {
  id: string
  /** 第一段：註冊登錄表與掛鉤（內容種類、變更、效果、條件、衍生數值、檢定修正、行動種類……）。這時內容還沒載入 */
  install(kernel: Kernel): void
  /** 第二段（可以沒有）：內容載入之後呼叫一次。要讀內容才能註冊的東西放這裡（例：照資料註冊行動種類） */
  ready?(kernel: Kernel): void
  /**
   * 資料檢查的警告（可以沒有）：內容載入之後問，回傳一串完整的句子（寫出是哪一筆內容、哪裡不對勁、為什麼要緊）。
   * 警告不擋載入、不丟錯：只是「格式合格、但多半不是你要的」（例：網內的敵人沒有武器構裝，進內海之後打不了任何人）。唯讀，不改任何東西。
   */
  warnings?(kernel: Kernel): string[]
}

export interface KernelOptions {
  /** 要共用的探針：外殼逐筆剔除世界包時每一輪重建 kernel、玩到一半換包時，都傳同一個（M7-core-pack）。沒給就新建一個 */
  probe?: Probe
}

export function createKernel(features: Feature[] = [], opts: KernelOptions = {}): Kernel {
  const base = createRulesKernel(opts.probe)
  const actions = new ActionRegistry(base.probe)
  actions.register(FREE_ACTION)
  registerBattleKinds(base.content)
  registerWeaponClassKind(base.content)
  // 設計圖、零件、怪癖（義體、組裝、交易、建角共用的格式；dev/adr/0019 第一節）
  registerProductKinds(base.content)
  // 聲音：一槽放哪個檔、總設定（固定的槽與推的表在 content/audio.ts；dev/work/M7-audio-core.md）
  registerAudioKinds(base.content)
  const battle = new BattleRegistry(base.probe)
  registerCoreBattleActions(battle)
  // 代幣的第一個來源：核心的戰鬥狀態（M7-DD4；功能登記的來源排在它後面）
  battle.tokens(STATUS_TOKENS, 'core', statusTokens)
  registerPassiveBattle(base, battle)
  // 條件 ally_near（M7-tuning-engine E10；共鳴「和搭檔同一場、距離 1 以內」）：讀 state.battle 的單位，現實與內海同一套
  registerBattleConditions(base.conditions)
  // 地圖的定義（DATA 9.3 節：一個模板一筆，裡面一到幾張圖）
  base.content.defineKind({ kind: 'special_map', owner: 'core', validate: specialMapProblems })
  const activity = new ActivityRegistry(base.probe)
  registerCoreActivities(activity)
  const k: Kernel = Object.assign(base, { actions, battle, activity, grid: new GridRegistry(base.probe), intents: new IntentRegistry(base.probe), texts: new TextRegistry(base.probe), forms: new FormRegistry(base.probe), prompts: { vars: new PromptVarRegistry(base.probe), data: new PromptDataRegistry(base.probe), desc: new DescribeRegistry(base.probe) }, chainRoutes: new ChainRouteRegistry(base.probe), features: [] as string[], pendingReady: [] as Feature[], warners: [] as Feature[] })
  // 區域狀態給 AI 讀（DOWNTIME 第 6 節「AI 只讀」；PROMPTS 2.9 節）：主角所在那一區進行中的狀態，一個一行。get_here 做好之後也從這裡讀
  k.prompts.vars.define({ id: 'district_state', owner: 'core', name: '主角所在那一區正在發生的事（區域狀態，一個一行）', example: '火拼（剩 2 天）：兩個幫派在街上開火，兩成的店拉下鐵門。', volatile: true, value: (s) => districtStateText(k, s) })
  // 閒話給 AI 讀（MEDIA 13.3 節；PROMPTS 2.9 節；dev/adr/0026 7.3 節）：傳到主角所在那一區的最多 3 則，略過玩家關掉的內容標籤
  k.prompts.vars.define({ id: 'buzz', owner: 'core', name: '傳到主角所在那一區的閒話（最多 3 則，一行一則）', example: '聽說有人在碼頭被拍到了。', volatile: true, value: (s) => buzzText(k, s) })
  // 填表寫回去的那一份 system 報告（form.fill）：戰鬥與等著選的戰敗以外的每一種活動裡都放行（dev/adr/0027 第一節）。
  // 戰鬥與戰敗裡不放行：那時候回來的就丟掉（填表的觸發點——進店、見到新的人、重逢、接委託——都不在戰鬥裡）
  activity.allowEverywhere(`commit:${FORM_FILL_ACTION}`, 'core', ['battle', 'defeat'])
  for (const f of features) installFeature(k, f)
  return k
}

/**
 * 被動效果在戰鬥裡的三個接點（dev/adr/0019 第二節）：每一種戰鬥修正（單位有 actor 時，這個人身上 mod 類的每一筆變成一個 RollPart，source 是那一筆的來源；
 * 寫了 layer 的只在那一層的戰場算，看這一場的 mode.layer）、unit.ready（unit_tag 加到單位的標籤），
 * 與 battle.start（battle_status：開打時掛上那個戰鬥狀態；0km-W1 G10，照 features/condition 的 battle_status 的前例）。核心掛一次，功能不必自己掛。
 * 開打時掛的：有角色、還在場上的單位（雙方都算），資料查不到的狀態不掛；半路叫進場的人不掛（開打那一刻不在）。
 */
function registerPassiveBattle(k: Pick<Kernel, 'passives' | 'content'>, battle: BattleRegistry): void {
  k.passives.defineMods(MOD_KINDS)
  // （有的測試只給半個 view，沒有 state：沒有狀態就沒有被動效果）
  battle.modifier('passives', (q) => {
    if (!(q.unit.actor && q.view.state?.actors[q.unit.actor])) return []
    const state = q.view.state
    const tracks = unitTracks(q.unit)
    const parts = k.passives.modParts(state, q.unit.actor, q.kind, { layer: q.view.mode.layer, tags: q.tags, tracks })
    // 豁免（run.save：戰鬥裡自己擲的每一個檢定）也算被動效果的 { check }（M4-followups-2 第 6 項；M7-tuning-core TE-1，dev/adr/0061 第一節）：
    // 基本功、屬性、情境標籤、對象都看（saveCheckCtx），per 用單位當下的軌道值。沉溺分段的「抵抗控制」、聚光的 watched、共鳴的 carry 與「機甲中操縱 +2」、
    // 藥的「定力 −1」都從這裡進來
    if (q.kind === 'save') parts.push(...k.passives.checkParts(state, q.unit.actor, saveCheckCtx(q), tracks))
    // 斷藥（M4-followups-2 第 1 項；ITEMS 4.2 節「戰鬥藥的效果也暫停」）：帶著狀態 pump_jam 的單位，戰鬥外吃的藥（來源 drug）經這裡進來的修正先不算，狀態一過又回來。
    // 這一場吃的藥的修正由 features/drugs 自己掛、自己看 pump_jam；unit_tag 開打時就加好了，不隨狀態收放
    return q.unit.statuses?.some((s) => s.id === PUMP_JAM) ? parts.filter((p) => p.source !== 'drug') : parts
  })
  battle.on('unit.ready', 'passives', ({ run, unit }) => {
    if (!unit.actor || !run.state.actors[unit.actor]) return
    for (const tag of k.passives.unitTags(run.state, unit.actor)) if (!unit.tags.includes(tag)) unit.tags.push(tag)
  })
  battle.on('battle.start', 'passives', ({ run }) => {
    for (const u of Object.values(run.battle.units)) {
      if (!u.actor || !run.state.actors[u.actor] || u.out || u.slot < 1) continue
      for (const s of k.passives.battleStatuses(run.state, u.actor)) {
        if (u.out || run.over) break
        if (statusRuleOf(k.content, s.id)) run.applyStatus(u, s.id, s.turns !== undefined ? { turns: s.turns } : {})
      }
    }
  })
}

/**
 * 戰鬥裡一次豁免（run.save）的檢定情境，給被動效果的 { check } 對（M7-tuning-core TE-1，dev/adr/0061 第一節；照特質 features/perks 的做法）：
 *   tags    run.checkTags（這次檢定自己的標籤，加核心發的 net、hurt、sync:*，與 k.stats.addCheckTags 登記的 watched、audience:*、carry、mech……）
 *           再加對手的單位標籤（lace、lace:pink……）；對手帶 lace:pink（粉蕾絲）時另帶 resist_lace（M7-tuning-engine E7；冰后）。併成一份去重：
 *           同一筆 check.tags 寫了兩個抵抗標籤只算一次
 *   skill、attr  這次檢定的基本功與屬性（run.save 帶進來的，屬性是換算過的：內海的體格由意志代替）
 *   target  對手的角色（check.vs 對他）
 * 測試只給半個 view（沒有 checkTags）時只用這次檢定自己的標籤。
 */
function saveCheckCtx(q: ModQuery): { tags: string[]; skill: SkillId | undefined; attr?: AttrId; target?: ActorId } {
  const check = q.attr ? { attr: q.attr, ...(q.skill ? { skill: q.skill } : {}) } : undefined
  const tags = typeof q.view.checkTags === 'function' ? q.view.checkTags(q.unit, q.tags, q.other, check) : [...q.tags]
  for (const t of q.other?.tags ?? []) if (!tags.includes(t)) tags.push(t)
  // 對手的單位標籤也發成 target:<標籤>（0km-W1 G10）：check.vs 寫陣列（對方的標籤或陣營）對它；戰鬥外由 npcs 發 target:<勢力>
  for (const t of q.other?.tags ?? []) if (!tags.includes(`${VS_TAG_PREFIX}${t}`)) tags.push(`${VS_TAG_PREFIX}${t}`)
  if (q.other?.tags.includes(LACE_PINK_TAG) && !tags.includes(RESIST_LACE)) tags.push(RESIST_LACE)
  return { tags, skill: q.skill, ...(q.attr ? { attr: q.attr } : {}), ...(q.other?.actor ? { target: q.other.actor } : {}) }
}

/** ally_near 的距離上限（同一邊的格子差；1 是相鄰）。 */
export const ALLY_NEAR_MAX = 4

/**
 * 條件 ally_near { who, within? }（M7-tuning-engine E10；dev/adr/0059 第五節）：有進行中的戰鬥，這個人（ctx.actor，沒寫是主角）與 who（角色 id 或戰鬥單位的 id；
 * 調校裡寫 $target）都在場上（沒退出、站在格子上）、同一邊，格子差在 within 以內（沒寫是 1：相鄰）。戰鬥外一律不成立。唯讀。
 */
function registerBattleConditions(conditions: ConditionRegistry): void {
  conditions.register<Condition & { who: string; within?: number }>({
    kind: 'ally_near', owner: 'core',
    validate: (raw) => [
      ...(typeof raw.who === 'string' && raw.who.trim() ? [] : ['who 要是角色的 id 或戰鬥單位的 id（調校寫 $target）']),
      ...(raw.within === undefined || (Number.isInteger(raw.within) && (raw.within as number) >= 1 && (raw.within as number) <= ALLY_NEAR_MAX) ? [] : [`within 要是 1～${ALLY_NEAR_MAX} 的整數（同一邊的格子差）`]),
      ...Object.keys(raw).filter((f) => !['kind', 'who', 'within'].includes(f)).map((f) => `不認得的欄位 ${f}（只有 who、within）`),
    ],
    test(c, ctx) {
      const b = ctx.state.battle
      const me = ctx.actor ?? ctx.state.pc
      if (!b || !me || c.who === me) return false
      const units = Object.values(b.units)
      const mine = units.find((u) => u.actor === me && onField(u))
      const mate = units.find((u) => (u.id === c.who || u.actor === c.who) && u.id !== mine?.id && onField(u))
      return !!mine && !!mate && mine.side === mate.side && Math.abs(mine.slot - mate.slot) <= (c.within ?? 1)
    },
    describe: (c) => `要和搭檔在同一場戰鬥裡、站得夠近（格子差 ${c.within ?? 1} 以內）`,
  })
}

export function installFeature(k: Kernel, f: Feature): void {
  if (k.features.includes(f.id)) throw new Error(`功能重複安裝：${f.id}`)
  f.install(k)
  k.features.push(f.id)
  if (f.ready) k.pendingReady.push(f)
  if (f.warnings) k.warners.push(f)
  k.probe.emit('core/kernel', 'feature.install', { id: f.id })
}

/**
 * 內容載入之後呼叫：跑每個功能的第二段，再做核心自己的整體檢查。可以重複呼叫，每個功能只跑一次。
 * 核心的檢查排在所有功能的第二段之後：設計圖、零件、怪癖的 effects 是被動效果，條件種類要等功能都裝上才知道（dev/adr/0019 第二節）；
 * 背包種類（bag）的 id 不能重複（功能的種類也都登記完了；M7-engine-D）；戰鬥狀態的 on_end 效果、on_max 與 opposite 指的狀態（M7-DD1；效果要等功能註冊完）；
 * 不合格的丟 ContentError，每一條以「<種類>/<id>：」開頭。
 *
 * 收集模式（`{ collect: true }`；世界包的逐筆剔除用，dev/adr/0024 D10）：不丟出，回傳問題的清單（stage 是 ready；kind、id 照 parseProblem 從訊息讀）。
 * 一個功能的 ready 丟錯時記下來、接著跑下一個（這個 kernel 有問題就不會被用，外殼用新的 kernel 重來）；丟的不是 ContentError 的，訊息寫成「<功能>：<訊息>」，歸屬不了。
 * 被動效果的整體檢查也一樣收集。
 */
export function readyFeatures(k: Kernel): void
export function readyFeatures(k: Kernel, opts: { collect: true }): ContentProblem[]
export function readyFeatures(k: Kernel, opts: { collect?: boolean } = {}): ContentProblem[] | void {
  if (!opts.collect) {
    for (const f of k.pendingReady.splice(0)) {
      f.ready!(k)
      k.probe.emit('core/kernel', 'feature.ready', { id: f.id })
    }
    const problems = [...passiveContentProblems(k), ...battleStatusContentProblems(k), ...k.content.bagProblems()]
    if (problems.length > 0) throw new ContentError(problems)
    return
  }
  const out: ContentProblem[] = []
  const caught = (who: string, e: unknown): void => {
    if (e instanceof ContentError) out.push(...e.problems.map((m) => problemOf('ready', m)))
    else out.push({ stage: 'ready', msg: `${who}：${e instanceof Error ? e.message : String(e)}` })
  }
  for (const f of k.pendingReady.splice(0)) {
    try {
      f.ready!(k)
    } catch (e) {
      caught(f.id, e)
      continue
    }
    k.probe.emit('core/kernel', 'feature.ready', { id: f.id })
  }
  try {
    out.push(...[...passiveContentProblems(k), ...battleStatusContentProblems(k), ...k.content.bagProblems()].map((m) => problemOf('ready', m)))
  } catch (e) {
    caught('core', e)
  }
  return out
}

/**
 * 內容載入之後問每個功能有沒有警告（資料檢查；Feature.warnings）：照功能安裝的順序、每個功能內部的順序接起來，
 * 最後接核心自己的：寫到的風格查不到（core/rules/styleRefs.ts；M7-small-7，dev/adr/0063）。沒有警告是空陣列。
 */
export function contentWarnings(k: Kernel): string[] {
  return [...k.warners.flatMap((f) => f.warnings!(k)), ...styleWarnings(k)]
}
