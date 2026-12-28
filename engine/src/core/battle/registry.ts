// L5 戰鬥：登錄表。核心只有引擎（站位、遮蔽、回合、命中與傷害的流程、感載與過載、狀態、敵人 AI 的骨架）；
// 「有哪些行動、每個行動做什麼」由功能註冊：現實戰鬥註冊射擊、近戰、換彈、監視、制伏……，內海戰鬥（M3）註冊它自己的那一組，
// 技能的功能把每個主動技能註冊成一個行動。功能之間不直接 import，都接在這張表上。dev/adr/0010。

import type { ActorId, AttrId, BattleHull, BattleImplant, BattleInput, BattleOverlay, BattleSide, BattleState, BattleTarget, BattleUnit, BattleWeapon, Change, GameState, HullEndWhy, ReportTrigger, RollPart, SkillId } from '../types'
import type { Probe } from '../state/probe'
import type { RulesKernel } from '../rules/kernel'
import { isRecord } from '../util/sanitize'
import { ifProblem, whoProblem } from './effects'
import { hullWeaponBlock, poolName, sameTarget, wielded } from './field'
import type { BattleMode, BattleNumbers, ModKind } from './rules'
import { FLASH, statusRuleOf } from './rules'
import type { BattleRun } from './run'
import type { UnitRef } from './units'
import type { BattleToken, BattleTokenSource } from './tokens'
import type { ContentRegistry } from '../content/registry'

/** 行動圓環的哪一圈（COMBAT_SYSTEM 第 10 節）：中心是技能，內環攻擊，中環補充與切換，外環戰術；system 是圓環外面那一列（結束回合、脫離、投降）。 */
export type BattleActionGroup = 'attack' | 'supply' | 'tactic' | 'skill' | 'system'
/** 這個行動要選什麼目標。mixed 是幾種混在一起（叫人：我方的格、敵方的格或一個敵人）；實際能選哪些一律以 targets 列的為準。 */
export type BattleTargetKind = 'none' | 'foe' | 'ally' | 'unit' | 'foe_slot' | 'ally_slot' | 'overlay' | 'node' | 'mixed'

/** 唯讀地看一場戰鬥：行動的條件、畫面的提示、AI 的打分都拿到這個（實際上是一個 BattleRun；這裡只列不改狀態的那幾樣）。 */
export interface BattleView {
  k: BattleKernel
  state: GameState
  battle: BattleState
  /** 這個戰場與它的數字 */
  mode: BattleMode
  n: BattleNumbers
  /** 命中率（%），夾在 5～95；不擲骰 */
  hitChance(attacker: BattleUnit, target: BattleUnit, weapon?: BattleWeapon, opts?: import('./run').AttackOpts): number
  /** 一個數字的所有加減（狀態、餘韻、重傷、功能註冊的修正）。base：這個數字在修正之前是多少（問 action_ap 時是行動自己算的行動點） */
  mods(kind: ModKind, unit: BattleUnit, other?: BattleUnit, weapon?: BattleWeapon, tags?: string[], base?: number): RollPart[]
  /**
   * 這個單位擲一次戰鬥裡的檢定時，情境裡有哪些標籤（M7-perk-stats；dev/adr/0041 第四節）：tags 在前，加上 net（內海層的戰場）、hurt（單位重傷）、
   * 單位自己的 sync:<檔> 與 sync:deep（深或全），再加 k.stats.checkTags 登記的（ctx.battle 為真、target 是 other 的角色；check 是這次檢定的屬性與基本功，
   * 沒給以定力問）。去重。不擲骰、不改狀態
   */
  checkTags(unit: BattleUnit, tags?: readonly string[], other?: BattleUnit, check?: { attr: AttrId; skill?: SkillId }): string[]
  /** 帶著「不能換位」的狀態嗎 */
  cannotMove(unit: BattleUnit): boolean
  /** 被釘在那一格嗎（狀態的 hold_slot：不補位、隊友不能和他換位；M7-skill-keys K13） */
  holdsSlot(unit: BattleUnit): boolean
  /** 這個單位現在吃到幾級遮蔽：他站的那一格本身的遮蔽，加上 cover_level 的修正（最高到掩體）；開著機體的人用不了遮蔽（永遠 0）。迴避、暴露、AI 都問它，不直接看那一格（技能的 in_cover、other_exposed 條件還看那一格本身的，見 dev/adr/0015 補記） */
  coverOf(unit: BattleUnit): import('../types').CoverLevel
  /** 站在暴露的格子上（有效遮蔽是 0；監視看的就是這個） */
  isExposed(unit: BattleUnit): boolean
  /** 行動點與其他的池夠不夠 */
  canAfford(unit: BattleUnit, cost: { ap?: number; [pool: string]: number | undefined }): boolean
  /**
   * 這一方現在叫得到的候補（k.battle.bench 登記的每個來源合在一起；dev/adr/0016 第五節）：同一個 id 只留第一筆，
   * 已經在這一場裡的人（上場的、在後方等的、倒下或退出的、叫了還沒進場的）不列。沒有人登記就是空的。
   * 每一筆的 blocks 是現在叫不了他的原因（一條一個條件）；叫不叫得進場另外看 run.callIn 有沒有空格
   */
  bench(side: BattleSide): BenchEntry[]
}

/**
 * 候補的一個人（k.battle.bench 的來源回答的每一筆）：這一方叫得到、但還不在這一場裡的人。
 * 核心不替來源決定「誰算候補」（名冊上有空的人、技能召來的幫手……）；只管合起來、去重、拿掉已經在場裡的。
 */
export interface BenchEntry {
  /** 候補的識別（同一個人在不同來源裡用同一個 id；合起來時只留第一筆）。名冊的人用角色的 id */
  id: string
  /** 叫他進場時交給 run.callIn 的那一筆（和開戰時的 UnitRef 同一種格式；名冊的人是 { from: 'actor', id }） */
  ref: UnitRef
  /** 給玩家看的名字 */
  name: string
  /** 現在叫不了他的原因，一條一個條件（給玩家看的完整句子）；空的就是叫得了。叫不了的照樣列出來：灰掉但看得到 */
  blocks: string[]
}
/** 一個候補的來源：回答「這一方現在叫得到誰」。拿到的 battle 是這一刻的戰鬥狀態，只讀。 */
export type BenchSource = (state: GameState, battle: BattleState, side: BattleSide) => BenchEntry[]

/** 一個可以選的目標，以及現在選不了的原因（一條一條列；空的就是可以選）。 */
export interface BattleTargetOption {
  target: BattleTarget
  blocks: string[]
  /** 給畫面的提示（命中率、距離……） */
  hint?: Record<string, unknown>
}

/**
 * 目標以外，這一步還要玩家選的東西（BattleInput.pick 裡的一個鍵）：用哪個道具、換上哪一把、放哪一台無人機、打誰、放在哪一格……
 * 行動在註冊時用 picks 宣告，battleOptions 原樣交給畫面：畫面照宣告列出來讓玩家選，不必認得每個行動（dev/adr/0014）。
 * 這是給畫面的說明；一步成不成立仍然由行動自己的 run 決定（不合的丟 BattleBlocked），兩邊對不對得上由測試守。
 */
export type BattlePickKind =
  /** 幾個選項挑一個（道具、武器、無人機、叫人做哪一件事、打哪個部位）：畫面列成一排按鈕 */
  | 'choice'
  /** 開或不開（掃射）：只有一個選項，value 是 true；不開就不送這個鍵 */
  | 'toggle'
  /** 場上的一個人：value 是單位 id，選項的 at 指到那個人 */
  | 'foe' | 'ally' | 'unit'
  /** 一格：value 是第幾格（1～4），選項的 at 指到那一格 */
  | 'foe_slot' | 'ally_slot'

export interface BattlePickOption {
  /** 選了它，input.pick[key] 就放這個值 */
  value: string | number | boolean
  /** 給玩家看的名字 */
  label: string
  /** 現在選不了的原因，一條一個條件（完整的句子）；空的就是可以選。選不了的照樣列出來：灰掉但看得到 */
  blocks: string[]
  /** 這個選項是場上的哪個東西（選人、選格的那幾種才有）：畫面可以讓玩家直接點場上的那一個 */
  at?: BattleTarget
  /**
   * 只有這一步的目標是這幾個當中的一個時才適用；沒寫就是不管目標是誰都適用（還沒選目標時，每個選項都先算適用）。
   * 兩個方向都用它：先選了目標，這一項只剩適用的選項（指揮無人機：攻擊型才要選敵人）；先選了選項，目標只剩 for 裡的（煙霧彈只能放在格子上）
   */
  for?: BattleTarget[]
  /** 不在 for 裡的目標為什麼用不上這一項（一個目標一份原因）：選了那個目標時照樣列出來、灰掉寫原因；沒寫的目標就是不列 */
  off?: Array<{ target: BattleTarget; blocks: string[] }>
  /** 給畫面的提示（花幾點、命中率……） */
  hint?: Record<string, unknown>
}

export interface BattlePick {
  /** BattleInput.pick 裡的鍵 */
  key: string
  /** 給玩家看的名字（「道具」「換上」「掃射」「打誰」） */
  label: string
  kind: BattlePickKind
  /**
   * 一定要選：對這一步的目標有適用的選項時，沒選就做不成。false 是可以不選，行動照自己的預設做（換武器換到下一把）。
   * 對這一步的目標一個適用的選項都沒有，這一項就不用選（醫療無人機不用選敵人）
   */
  required: boolean
  options: BattlePickOption[]
  /**
   * 這一項只在另一項選了某個值時才要選（M7-skill-keys：封鎖選了「放防爆門」才要選放在哪一格）：
   * 另一項（pick[when.key]）不是 when.value 時，這一項不必選、選了也不算（pickProblems 不問它）。沒寫就是一直算數。
   */
  when?: { key: string; value: string | number | boolean }
}

/** 這個選項對這個目標適不適用（看 for）。還沒選目標（target 是空的）時每個選項都算適用：還沒有東西可以把它排除。 */
export function pickApplies(option: BattlePickOption, target: BattleTarget | null | undefined): boolean {
  return !option.for || !target || option.for.some((t) => sameTarget(t, target))
}

/** 這個目標用不上這個選項的原因（off）；沒有寫原因、或還沒選目標是空的。 */
export function pickOff(option: BattlePickOption, target: BattleTarget | null | undefined): string[] {
  return (target && option.off?.find((x) => sameTarget(x.target, target))?.blocks) || []
}

/**
 * 照宣告看這一步選的東西齊不齊：回傳每一個問題（一條一句）；空的就是照宣告看沒有問題。
 * 畫面在送出之前用它提示玩家還缺什麼；核心不照它擋（行動的 run 才是依據）。
 */
export function pickProblems(picks: readonly BattlePick[], target: BattleTarget | null | undefined, chosen: Record<string, unknown> | undefined): string[] {
  const out: string[] = []
  for (const p of picks) {
    if (p.when && chosen?.[p.when.key] !== p.when.value) continue
    const options = p.options.filter((o) => pickApplies(o, target))
    const value = chosen?.[p.key]
    // 開關：沒開（沒送，或送 false）就是不選
    if (value === undefined || (p.kind === 'toggle' && value === false)) {
      if (p.required && options.length) out.push(`要選${p.label}。`)
      continue
    }
    const found = options.find((o) => o.value === value)
    const off = found ? [] : p.options.filter((o) => o.value === value).flatMap((o) => pickOff(o, target))
    if (!found) out.push(...(off.length ? off : [`${p.label}：沒有這個選項。`]))
    else out.push(...found.blocks)
  }
  return out
}

export interface BattleActionDef {
  id: string
  owner: string
  /** 給玩家看的名字 */
  name: string
  /** 泡泡訊息裡的說明（完整的句子） */
  desc: string
  group: BattleActionGroup
  /**
   * 圖示的鍵（一個字串；畫面自己對照到圖，沒有圖的鍵由畫面決定怎麼退）。現在用到的鍵與哪些還沒有圖見 dev/adr/0014。
   * 沒寫的話：技能那一圈用 'skill'（晶片），其他圈用行動自己的 id
   */
  icon?: string
  /**
   * 行動的標籤：問花費的修正（action_ap）與行動做完的掛點（action.done）都帶著，讓別的功能不必認得行動的 id。
   * 核心定的一個：weapon_attack——用手上那一把武器攻擊一次（射擊、近戰、內海的構裝攻擊）；
   * 「帶某個特性的武器開一槍少花幾點」這類減免看這個標籤與手上的武器，不看行動叫什麼
   */
  tags?: string[]
  /** 哪些戰場可以用；沒寫就是每一個戰場 */
  modes?: string[]
  target: BattleTargetKind
  /**
   * 照這一場的戰場回答目標的種類（M7-skill-keys K1：同一個技能的現實欄與內海欄可以選不同種類的目標）。沒寫就是 target。
   * 讀目標種類的地方一律問 actionTarget(def, view)，不直接讀 target。
   */
  targetIn?(view: Pick<BattleView, 'mode'>): BattleTargetKind
  /** 圓環上排第幾個（同一圈裡小的在前）；數字鍵照這個順序 */
  order?: number
  /** 長按才生效（脫離、投降） */
  hold?: boolean
  /** 這個單位有沒有這個行動：技能沒學、沒有那種裝備就沒有，圓環上不列。沒寫就是每個人都有 */
  has?(view: BattleView, unit: BattleUnit): boolean
  /** 花費：行動點與其他的池（ram）。可以看當下的狀態（狙擊槍的一槍 3 點） */
  cost(view: BattleView, unit: BattleUnit, input?: BattleInput): { ap: number; [pool: string]: number }
  /**
   * 照這一步的輸入多給幾個標籤（接在 actionTags 的最後面）：用的是哪一類道具、是不是治療。
   * 花費的減免（action_ap、action_ram）與 action.done 掛點靠它認得出「用醫療道具」，不必認得行動的 id（dev/adr/0015 第二節）
   */
  costTags?(view: BattleView, unit: BattleUnit, input?: BattleInput): string[]
  /**
   * 現在做不到的原因，一條一條列（每一條是給玩家看的完整句子，寫出缺的是哪個條件）。空的就是做得到。
   * 不看目標；行動點夠不夠、是不是輪到他、戰鬥結束了沒有，由核心檢查。
   */
  blocks?(view: BattleView, unit: BattleUnit): string[]
  /** 可以選的目標。每一個可以附現在選不了的原因：灰掉但看得到，泡泡寫出原因 */
  targets?(view: BattleView, unit: BattleUnit): BattleTargetOption[]
  /** 目標以外還要選的東西（run 會讀的每一個 input.pick 的鍵都要宣告，畫面才送得出來）。沒有就不寫 */
  picks?(view: BattleView, unit: BattleUnit): BattlePick[]
  /** 做這個行動。行動點與其他的池已經由核心扣好；彈匣這類的由行動自己扣 */
  run(run: BattleRun, unit: BattleUnit, target: BattleTarget | null, input: BattleInput): void
  /**
   * 當成反應自動做一次（監視觸發時）：不花行動點。做不到（彈匣空了、打不到）回傳 false，繼續等。
   * 有這個函式的行動才能當監視的動作。
   */
  auto?(run: BattleRun, unit: BattleUnit, target: BattleUnit): boolean
  /**
   * 敵人 AI 的打分（ENEMIES 4.3 節）：回傳 null 就是現在不列。target 是 AI 已經挑好的目標（不用選目標的行動是 null）。
   * 沒有這個函式的行動 AI 不會用。
   */
  aiScore?(view: BattleView, unit: BattleUnit, target: BattleUnit | null): number | null
  /** AI 用這個行動時的目標；沒寫就是 AI 挑的那個敵人（或 null） */
  aiTarget?(view: BattleView, unit: BattleUnit, target: BattleUnit | null): BattleTarget | null
  /**
   * AI 用這個行動時填的 picks（input.pick；0dd，dev/adr/0093）：換武器要換上哪一把這類。沒寫、或回傳 null 就是不選（照行動自己沒選時的做法）。
   * 填的鍵照樣要在 picks 宣告過（和玩家送的同一條路）
   */
  aiPick?(view: BattleView, unit: BattleUnit, target: BattleUnit | null): Record<string, unknown> | null
  /**
   * 敵人 AI 的位置分（ENEMIES 4.2 節）多加的一項：站在 slot 那一格，這個行動有沒有「一定要站在這裡才做得到」而且值得做的對象。
   * 有就回傳要加在那一格位置分上的分數（制伏回傳它的行動分 4）；沒有回傳 0。位置分其他的項大約在 −2～4 之間，換過去高出 1.5 以上才換位。
   * 只有受站位限制、又比一般攻擊值得的行動才要寫（制伏、內海的釘住）。有這個行動、付得起（要換過去的再加換位的 1 點）、
   * 行動自己的 blocks 是空的，核心才會問；核心取所有行動裡最高的那一個
   */
  aiSlotScore?(view: BattleView, unit: BattleUnit, slot: number): number
}

/** 這個行動的圖示的鍵：有寫用寫的；沒寫的話技能那一圈是 'skill'，其他圈是行動自己的 id。 */
export function actionIcon(def: Pick<BattleActionDef, 'id' | 'group' | 'icon'>): string {
  return def.icon ?? (def.group === 'skill' ? 'skill' : def.id)
}

/**
 * 問花費的修正、行動做完的掛點帶的標籤：[行動的 id, 'group:<圈>', 行動自己宣告的標籤…]；目標是自己以外的人時再多一個 'other'；
 * 最後接行動的 costTags（照這一步的輸入多給的；要給 view 才問，沒給就沒有）。
 */
export function actionTags(unit: BattleUnit, def: BattleActionDef, input?: BattleInput, view?: BattleView): string[] {
  const t = input?.target
  return [def.id, `group:${def.group}`, ...(def.tags ?? []), ...(t && 'unit' in t && t.unit !== unit.id ? ['other'] : []), ...(view && def.costTags ? def.costTags(view, unit, input) : [])]
}

/**
 * 一個行動實際要花多少：行動自己算的花費，加上修正（action_ap：技能的減免；action_ram：只在這個行動本來就花 RAM 時，最少 1）。行動點最少 0。
 * 畫面顯示的、核心檢查夠不夠的、實際扣的、AI 算的，都是這一個數字。
 * 問修正時帶著：行動的標籤（actionTags）、手上那一把武器、行動自己算的行動點或 RAM（base）。
 */
/** 這個行動在這一場的目標種類：行動有 targetIn 就問它（照戰場），沒有就是 target。 */
export function actionTarget(def: Pick<BattleActionDef, 'target' | 'targetIn'>, view: Pick<BattleView, 'mode'>): BattleTargetKind {
  return def.targetIn?.(view) ?? def.target
}

export function actionCost(view: BattleView, unit: BattleUnit, def: BattleActionDef, input?: BattleInput): { ap: number; [pool: string]: number } {
  const base = def.cost(view, unit, input)
  const tags = actionTags(unit, def, input, view)
  const weapon = wielded(unit)
  const delta = view.mods('action_ap', unit, undefined, weapon, tags, base.ap).reduce((sum, p) => sum + p.value, 0)
  const ram = base.ram ?? 0
  const ramDelta = ram > 0 ? view.mods('action_ram', unit, undefined, weapon, tags, ram).reduce((sum, p) => sum + p.value, 0) : 0
  if (!delta && !ramDelta) return base
  return { ...base, ...(delta ? { ap: Math.max(0, base.ap + delta) } : {}), ...(ramDelta ? { ram: Math.max(1, ram + ramDelta) } : {}) }
}

/**
 * 閃斷的那一回合只能做不花 RAM 的事（CYBERSPACE 6.2 節；dev/adr/0018 N3；使用者 2026-11-24：可以回填，不能用花 RAM 的攻擊）：
 * 這個單位帶著閃斷的狀態（flash）、行動的花費裡有 flashPool 那一池（內海是 RAM）時，這個行動做不了；回傳灰掉的原因（給玩家看的完整句子），沒事回傳 null。
 * 回填（只花行動點）、換位、換構裝、腳本（不花 RAM）照做，回填補回來的 RAM 留到下一個回合用。步驟的條件、AI 挑行動、performAction 都問它。
 */
export function flashBlock(view: Pick<BattleView, 'mode'>, u: BattleUnit, cost: { ap: number; [pool: string]: number }): string | null {
  const pool = view.mode.flashPool
  if (!pool || !u.statuses.some((s) => s.id === FLASH) || !((cost[pool] ?? 0) > 0)) return null
  return `閃斷中：這個回合只能做不花 ${poolName(pool)} 的事（換位、換構裝、回填）。`
}

/**
 * 機體的武器不能開火時（dev/adr/0021 第一節；M6-core-hull）：用手上那一把攻擊一次的行動（標籤 weapon_attack）做不了——
 * 機體停機了（「機甲停機了，武器不能用。」），或手上那一把被打掉了（在 hull.off 裡：「這一件被打掉了。」）。
 * 沒有機體、或行動不是 weapon_attack 回傳 null。步驟的條件（battleOptions）、AI 挑行動、performAction 都問它，和 flashBlock 一樣。
 */
export function hullBlock(u: BattleUnit, def: Pick<BattleActionDef, 'tags'>): string | null {
  if (!u.hull || !def.tags?.includes('weapon_attack')) return null
  return hullWeaponBlock(u, wielded(u))
}

/**
 * 狀態不准做的行動（戰鬥狀態的 no_tags；0km-W1 G6-c）：u 身上有一筆狀態的 no_tags 和這個行動的標籤（actionTags）對上一個，回傳灰掉的原因
 * 「某某鎖槍中，不能射擊。」；沒事回傳 null。步驟的條件、AI 挑行動、performAction 都問它，和 flashBlock 一樣。input 有給就連 costTags 一起看。
 */
export function noTagsBlock(view: BattleView, u: BattleUnit, def: BattleActionDef, input?: BattleInput): string | null {
  let tags: string[] | undefined
  for (const s of u.statuses) {
    const rule = statusRuleOf(view.k.content, s.id)
    if (!rule?.noTags?.length) continue
    tags ??= actionTags(u, def, input, view)
    if (rule.noTags.some((t) => tags!.includes(t))) return `${u.name}${rule.name}中，不能${def.name}。`
  }
  return null
}

/** 問一個數字的修正時帶的情境。 */
export interface ModQuery {
  kind: ModKind
  view: BattleView
  /** 問的是誰的數字 */
  unit: BattleUnit
  /** 對手（攻擊時是目標，迴避時是攻擊者） */
  other?: BattleUnit
  weapon?: BattleWeapon
  /** 情境的標籤：aimed、burst、reaction、watch、melee、first_round…… */
  tags: string[]
  /** 這個數字在修正之前是多少。只有問 action_ap 時有：行動自己算的行動點（「改成只花 N 點」的減免要知道原價） */
  base?: number
  /** 這次檢定用的屬性（換算過的）與基本功。只有問 save 時有（run.save 帶進來；特質的 checks 要對基本功；M7-perk-stats） */
  attr?: AttrId
  skill?: SkillId
}

export type BattleModifier = (q: ModQuery) => RollPart[]

/**
 * sink.before 的 out（run.gainSink；W56）。block 直接設；倍率與上限只能「乘上去」與「取最小」：
 * 多個處理函式各自呼叫 mul、capAt 時，倍率相乘、上限取最小；mult、cap 是到目前為止的合計（唯讀，沒有人給是 undefined）。
 * gainSink 在發完掛點之後：block → 0；否則 v = ceil(v × mult)（先四捨五入到小數六位再進位），再 v = min(v, cap)。
 * mul 收 0 以上的有限數字、capAt 收 0 以上的整數，別的丟錯。
 */
export interface SinkBeforeOut {
  block?: boolean
  readonly mult?: number
  readonly cap?: number
  /** 倍率乘上 m（相乘；1.5 是 ×1.5） */
  mul(m: number): void
  /** 上限取 min(目前的上限, c) */
  capAt(c: number): void
}

/** 戰鬥裡的掛點。處理函式拿到正在算的這一步（BattleRun），可以用它的基本動作改戰鬥狀態；不可以碰 GameState。 */
export interface BattleHookMap {
  /**
   * 一個單位剛組好（開打時每個上場與在後方等的人各一次；還沒擲先攻、還沒輪到任何人；戰鬥中用 run.callIn 叫來的人在叫來的那一刻也發一次，
   * 那時他在後方、還沒有先攻）。功能把自己的資料掛到單位上：裝著的技能、義體、帶進來的東西。先攻的修正讀得到這裡掛上去的東西
   */
  'unit.ready': { run: BattleRun; unit: BattleUnit }
  /** 開打：單位都站好、先攻擲完之後。技能的開場效果、預備帶進來的東西放這裡。這一場不讓某人上場用 run.sitOut（只在這個掛點裡能用；run.opening 是 true） */
  'battle.start': { run: BattleRun }
  /**
   * 每一輪（全員輪過一次）開頭，第一輪也發；發的時候還沒有人行動（還沒輪到這一輪的第一個人）。
   * 沒有操作者、auto 的東西（巡邏的無人機、砲塔）每一輪自己做一個動作放這裡；倒數計時的東西（天使急救）也在這裡數。
   * 處理函式做完之後，核心替它收尾（run.settle：補位、看結果）
   */
  'round.start': { run: BattleRun; round: number }
  /**
   * 一個單位的回合開始：行動點已經回復、狀態已經結算。**失去回合的人也發**（lost: true；他的回合照樣開始，只是動不了）：
   * 計時類的東西（守著、臨時遮蔽、buff、持續型快駭、無人機的守著與停機）要照樣數，所以聽這個掛點就對了；
   * 要「替他做一件事」的處理函式（回合開始時的效果、自己動一次）先看 lost，失去的回合不做（dev/adr/0015 補記 M1b-review-core）。
   * 發的時候他的失去回合狀態已經拿掉（回合開始前就帶著的那一個）；處理函式裡讓他又過載的，失去的是下一個回合。失去回合的 turn.start 之後 battle.acting 沒有設
   */
  'turn.start': { run: BattleRun; unit: BattleUnit; lost?: boolean }
  /**
   * 一個單位的回合結束（還在場上的才發；回合裡自己退出的不發：他的計時由 out 結束，見 dev/adr/0015 補記）。
   * lost: true 是失去的那個回合（他沒有動，但 turn.start 與 turn.end 都照發，計時照數）
   */
  'turn.end': { run: BattleRun; unit: BattleUnit; lost?: boolean }
  /**
   * 擲命中之前：反應（掩護射擊、小心後面！）在這裡；可以改 opts（命中、迴避的加減）。
   * attacker 可能是替身（和人重疊的東西自己開火，run.overlayAttack；ext.overlay 是那一台的 id，不在 battle.units 裡）：
   * 要對攻擊者做攻擊以外的事（給狀態、推拉）的功能先看 ext.overlay（run.isStandIn）；run.attack 打替身會自動改打那一台的耐久
   */
  'attack.before': { run: BattleRun; attacker: BattleUnit; target: BattleUnit; weapon: BattleWeapon; opts: import('./run').AttackOpts }
  /**
   * 一次攻擊被 attack.before 的處理函式取消了（opts.cancel：卡彈、炸膛）：那一句話已經記成一拍、彈匣已經扣了，沒有擲任何骰、不發 attack.after。
   * 取消的後果放這裡（炸膛傷到開槍的人）；reason 就是 opts.cancel。attacker 可能是替身（見 attack.before）
   */
  'attack.cancel': { run: BattleRun; attacker: BattleUnit; target: BattleUnit; weapon: BattleWeapon; opts: import('./run').AttackOpts; reason: string }
  /**
   * 一次攻擊結算完（命中或沒中）：武器的特性與技能的後續（輕機槍的壓制、原樣奉還）。
   * 打和人重疊的東西（run.attackOverlay）也發，target 是那一台的替身；改打（opts.redirect）的那一擊不發，它發 attack.redirected。attacker 可能是替身（見 attack.before）
   */
  'attack.after': { run: BattleRun; attacker: BattleUnit; target: BattleUnit; weapon: BattleWeapon; opts: import('./run').AttackOpts; result: import('./run').AttackResult }
  /**
   * 改打（opts.redirect）的那一擊結算完：target 是原本的目標（沒有受影響），overlay 是吃下這一擊的那一台，result 是那一台的結果（redirected: true；
   * 打中、打空、被護甲擋光都發）。不發 attack.after：它的處理函式都假設 target 是被打中的人。立牌「吃了一擊就倒下」放在這裡
   */
  'attack.redirected': { run: BattleRun; attacker: BattleUnit; target: BattleUnit; overlay: import('../types').BattleOverlay; weapon: BattleWeapon; opts: import('./run').AttackOpts; result: import('./run').AttackResult }
  /**
   * 命中已經確定、傷害還沒算（只有打人的攻擊；打掛著的東西沒有）。roll 是這一擊的骰面與結果（wound：本來會重創）；
   * 處理函式改 out：negate 設成 true，這一擊不造成傷害、不重創、不推拉、不算要害（遮蔽照樣受傷，attack.after 照樣發）；
   * negateLine 是擋下時取代通用句「X 擋下了這一擊，沒有受到傷害。」的那一拍（功能給的完整一句；0ky-B）；wound 設成 false，重創改成一般的命中。
   * 問之前就確定擋下的（狀態的 negate：誘餌）roll.crit 已經是 false
   */
  'attack.hit': { run: BattleRun; attacker: BattleUnit; target: BattleUnit; weapon: BattleWeapon; opts: import('./run').AttackOpts; roll: { natural: number; total: number; evade: number; crit: boolean; wound: boolean }; out: import('./run').AttackHitOut }
  /**
   * 一筆生命傷害即將扣下去（run.damage：護甲、倍率都算過了，amount 是要扣在本人身上的量；打掛著的東西、感載類的傷害、被機體吃下的傷害不發）。
   * 處理函式把 out.toLoad 設成 N：這 N 點不扣生命，改加成目標的感載（不乘敏感度、標「痛覺轉譯」）；生命至少還要扣 1 點，
   * 目標沒有橋（沒有感載）就不轉。多個處理函式各自設就是後設的蓋掉前面的（要合計的自己讀 out.toLoad 再加）（M4-core-gaps 第 11 項）
   */
  'damage.hp': { run: BattleRun; target: BattleUnit; by?: BattleUnit; type: import('../types').DamageType; amount: number; out: { toLoad?: number } }
  /**
   * 一下傷害打下去之前（M7-skill-mech-a，dev/adr/0058 第五節）：run.damage 一開頭（任何類型、護甲與倍率都還沒算），和效果 load 帶 type 的 run.addLoad
   * （效果直接加的感載：戳戳你）。amount 是原始量（大於 0 才發）；處理函式在 out.add 加減（開震動 −8、媚態 +1d6），結果最少 0。
   * 回灌、分擔、持續傷害這類不帶 type 的 addLoad 不發。tags 是這一下的情境標籤（攻擊帶過來的；誘惑攻擊是 tease）
   */
  'damage.before': { run: BattleRun; target: BattleUnit; by?: BattleUnit; type: import('../types').DamageType; amount: number; tags?: string[]; out: { add: number } }
  /**
   * 感載加上去之前（M7-skill-mech-a K17）：run.addLoad 換算完敏感度與 load_taken_pct、還沒加（amount 大於 0 才發；回灌、分擔、持續傷害都發）。
   * 處理函式把 out.amount 改小就只加那麼多（最少 0；改大不算）：應援的分擔在這裡，被接上的隊友這一下就過載的也攔得到。
   * 處理函式自己再加別人的感載會再發一次，防連鎖由處理函式自己做
   */
  'load.before': { run: BattleRun; target: BattleUnit; by?: BattleUnit; amount: number; exact?: boolean; out: { amount: number } }
  /**
   * 一筆傷害實際扣到東西之後（run.damage 結算完：扣血、倒下、過載都做過了；M7-DD3，dev/adr/0043 第三節）。
   * amount 是 run.damage 回傳的 dealt（> 0 才發；打倒人的那一下是算好的量、不截在剩下的生命，被 out.before 擋下的是扣到 1 為止的那一段）；
   * track 是扣在哪：hp、load（本人）或 hull（被機體吃下）。tags 是那一擊的情境標籤（攻擊帶過來的才有）。
   * 發的時候這一筆之前就帶著的 until: next_hit_taken 狀態還在，掛點之後才拿掉（track 是 hp、load 才拿）。
   * 持續傷害（turn_start）、addLoad 直接加的感載、打掛著的東西不發。「他受了傷」這一刻：技能 buff 的 next_hit_taken、反擊與荊棘（DD2）聽這裡；
   * 處理函式自己再打傷害會再發一次，防連鎖由處理函式自己做
   */
  'damage.taken': { run: BattleRun; target: BattleUnit; by?: BattleUnit; type: import('../types').DamageType; amount: number; track: 'hp' | 'load' | 'hull'; tags?: string[] }
  /**
   * 一個單位的回合開始之前（行動點與狀態都算過了、輪到他而且沒有失去回合；發 turn.start 之前）：問有沒有人要遠端操控他這一回合
   * （傀儡絲「義肢偶爾不聽使喚、最後階段可以被遠端操控一回合」）。處理函式設 out.puppet = true（可帶 out.why：一句給玩家看的話）：
   * 他這一回合由敵方 AI 替他做（control 變成 ai，目標挑他自己這一方的別人，不挑自己；做完回合結束時還原）。已經是 AI 在操縱的單位也問，
   * 但不改 control（只是目標改成自己人）。沒有人設就什麼都不做（M4-core-gaps 第 14 項）
   * out.auto = true（M6-core-gaps；殘響接手 W106）：他這一回合由 AI 替他打，**敵我照舊**（目標還是對面；記在 u.autopilot，回合結束時還原）。
   * 已經是 ai 的單位設 auto 不做事、不說話；puppet 與 auto 同時設只當傀儡。只管這一回合：下一回合要再接手，回答的人再設一次
   */
  'turn.control': { run: BattleRun; unit: BattleUnit; out: { puppet?: boolean; auto?: boolean; why?: string } }
  /** 重創（自然 20，或瞄準過的射擊打出要害），目標不是雜兵：現實擲部位，內海是破損 */
  'wound': { run: BattleRun; attacker: BattleUnit; target: BattleUnit; aimed: boolean; part?: string }
  /**
   * 有人即將加沉溺（run.gainSink：傷害類型自己帶的、快感的感載效果）。處理函式把 out.block 設成 true 就不加（定力擋、免疫沉溺的人）；
   * 要改量用 out.mul(倍率)、out.capAt(上限)（牆外的沉溺區：DATA 第 10 節的 pleasure_mult、hit_cap；W56）。
   * amount 是改量之前的（sink_resist 已經算過）；type 是造成它的傷害類型；呼叫的人自己決定沉溺的（AttackOpts.noSink）不經過這裡。
   * 回答的人自己看這一場的 origin（例：origin.ext.net）決定答不答。exact 是 true 時量是規則已經算好的（gainSink 的 o.exact）：只有 block 有用，倍率與上限不套
   */
  'sink.before': { run: BattleRun; unit: BattleUnit; amount: number; type?: import('../types').DamageType; by?: BattleUnit; exact?: boolean; out: SinkBeforeOut }
  /**
   * 過載了（感載已經歸零、餘韻加了一層、沒有倒下；失去回合或閃斷已經照戰場的規則做了）。
   * 餘韻已經疊滿再過載（昏過去）的那一次不發這個，先發 out.before（how: burnout），有人擋下就到此為止：
   * 功能自己記的「到下次過載」的東西（until: next_overload）兩個都要聽（核心的狀態在 overload() 一開頭就拿掉了，不必管）。
   * flash：這個戰場的過載是閃斷（內海）時才有——歸零的是哪一池（pool）、歸零之前有多少（before）；那一池已經歸零、單位已經帶著狀態 flash。
   * 處理函式可以把池補回去（過載時 RAM 回滿、只減半：補的留著，flash 的 noRegen 只管下個回合開始的回復）、改 flash 的時間（閃斷持續兩回合）、拿掉它。
   * tags（M7-skill-keys K13）：讓他過載的那一下是 by 正在做的哪一種事（run.actingTags(by)：行動的標籤，或持續型快駭每回合跳的時候帶的標籤）；不知道是空的
   */
  'overload': { run: BattleRun; unit: BattleUnit; by?: BattleUnit; flash?: { pool: string; before: number }; tags?: string[] }
  /**
   * 有人即將退出（how：down、burnout、subdued、surrendered、fled……）。處理函式把 out.prevent 設成 true 就擋下：setOut 回傳 false、什麼都不做。
   * 因為生命歸零而來的（how 是 down），核心保證擋下之後生命至少 1；其餘的數字（感載、餘韻、狀態）由處理函式自己改。
   * out.as（M7-skill-mech-a K7）：不擋、改成另一種退出方式（rules.ts 的 OUT_AS_ALLOWED：jacked_out）；還不准睡讓網內倒下的隊友改成拔線。prevent 優先
   */
  'out.before': { run: BattleRun; unit: BattleUnit; how: string; by?: BattleUnit; out: { prevent?: boolean; as?: string } }
  /**
   * 倒下或退出（how：down、subdued、surrendered、fled……）。發的時候核心已經把「他給別人的、算他的回合的狀態」拿掉
   * （source_turn_start、source_turn_end）；功能自己記的計時（buff、臨時遮蔽、守著）也在這裡結束：他再也沒有回合了
   */
  'out': { run: BattleRun; unit: BattleUnit; how: string; by?: BattleUnit }
  /**
   * 倒下的人被救回來了（run.revive）：發的時候他已經回到場上（或排在後方）、生命已經給了、行動點 0、核心的狀態與姿態已經清空。
   * 「狀態清空」包括功能自己記在他身上的限時的東西（buff、持續型快駭……）：功能在這裡清自己的。
   * from（M7-skill-keys K11）：他原本是怎麼退出的（down 是救回來；pinned 是拆掉釘子拉回來，run.rejoin）
   */
  'revive': { run: BattleRun; unit: BattleUnit; from?: string }
  /**
   * 一個帶著 other（對誰擲的）的檢定（run.save）擲之前。**unit 是擲骰的人**（run.save 的 u：快駭與誘惑是丟程式、出手的人；
   * 對效果擲的豁免是被打的人），**other 是這個檢定對他擲的那個人**（拿 DC 的那一方：被快駭、被誘惑的人；豁免則是下手的人）。
   * other 那一邊的反應（非請勿看）在這裡改這一次的 DC 與加值（opts.dc、opts.bonus；DC 加是讓擲骰的 unit 更難、bonus 加是讓他更容易）。
   * 和 attack.before（attacker 擲命中、target 的反應）同一個方向。tags 是這個檢定的標籤（hack、seduce……）。沒有 other 的檢定不發（dev/adr/0015 補記）
   */
  'check.before': { run: BattleRun; unit: BattleUnit; other: BattleUnit; tags: string[]; opts: { dc: number; bonus: number } }
  /** 有人換了格（by：action 是自己換位，forced 是被推拉）。補位不算（補位發 compacted） */
  'moved': { run: BattleRun; unit: BattleUnit; from: number; to: number; by: 'action' | 'forced' }
  /**
   * 補位（run.compact）做完了：unit 從 from 格往前遞補到 to 格（to < from；這一次 compact 裡的淨移動，同一次補了兩格就是一個事件、from 是原本的格）。
   * 發的時候這一方的站位、遮蔽、掛著的東西都已經整理好。每個往前移動的單位各發一次；沒動的不發。
   * 「站在那一格的人往前補位」的反應（不准動）聽這個，不必每個動作做完去掃站位
   */
  'compacted': { run: BattleRun; side: BattleSide; unit: BattleUnit; from: number; to: number }
  /** 有人站上暴露的格子（換位、補位、被推拉、遮蔽被打成暴露）：監視之外的反應 */
  'exposed': { run: BattleRun; unit: BattleUnit }
  /**
   * 機體（機甲、構裝體）掛上了（run.mountHull）：武器已經換成機甲的、那一拍已經記了。hull 就是 unit.hull。
   * 開場就掛著的（墳場的殘骸）也是在開打之後由功能 mountHull，一樣發
   */
  'hull.mount': { run: BattleRun; unit: BattleUnit; hull: BattleHull }
  /**
   * 機體吃到一筆傷害（run.damage：生命類打在 track hp 的機體上、感載類打在 track load 的機體上；沒開艙）：amount 是機體實際扣掉的（溢出不算），
   * type 是傷害類型，part 是這一擊攻擊的人選的部位（AttackOpts.hullPart：arm、leg、sensor、link；核心不解讀，沒選是 undefined），
   * crit 是這一擊有沒有要害（不是攻擊來的傷害是 false）。發的時候回灌還沒加、機體歸零的 hull.break 與 dropHull('break') 還沒做：
   * 處理函式改 backlash（電磁讓回灌升一檔）會算進這一下的回灌
   */
  /** aimed：這一擊算瞄準過（AttackOpts.aimed、武器的 aimed 特性、tags 含 aimed 三者任一）；不是攻擊打出來的（效果直接打的）沒有 */
  'hull.hit': { run: BattleRun; unit: BattleUnit; by?: BattleUnit; amount: number; /** 0km-W15：這一筆比機體剩下的耐久多出來的量（沒有溢出不帶；核心照舊丟掉） */ overflow?: number; type: import('../types').DamageType; part?: string; crit: boolean; aimed?: boolean }
  /** 機體（機甲、構裝體）耐久歸零（hull.hit 之後）：發完核心接著 dropHull(unit, 'break') */
  'hull.break': { run: BattleRun; unit: BattleUnit; by?: BattleUnit }
  /**
   * 機體要拿下了（run.dropHull）：why 是 time、break、manual、eject、out、battle_end 之一。**發的時候 unit.hull 還在**（就是 hull）、
   * 單位的武器還是機甲的：處理函式在這裡記下剩的耐久（hull.hp.now）、彈匣、壞掉的武器；發完核心才把武器換回原本的、拿掉 unit.hull、記一拍。
   * 同一個單位的 dropHull 在處理函式裡再被叫（例：損毀的感載 +15 讓機師昏過去而退出）不會再發一次。
   * 戰鬥結束時還掛著的在 battle.result 之後拿下（why: battle_end），所以 k.battle.onEnd 的處理函式看到的單位已經沒有機體
   */
  'hull.end': { run: BattleRun; unit: BattleUnit; why: HullEndWhy; hull: BattleHull }
  /** 和人重疊的東西被擊落 */
  'overlay.down': { run: BattleRun; overlay: import('../types').BattleOverlay; by?: BattleUnit }
  /**
   * 一個花了行動點的行動做完了（玩家下的、AI 選的、功能用 performAction 替單位做的都算；監視的自動攻擊、反應、技能裡面附帶的攻擊不算）。
   * action 是行動的 id，tags 是 actionTags（含行動自己的 costTags，和問 action_ap 時帶的一樣；在行動做之前問好），cost 是實際扣的、base 是行動自己算的（修正之前），weapon 是行動開始時手上那一把。
   * 「每回合第一次才便宜」這類要記次數的東西掛這裡：修正（action_ap）只管算，用掉幾次在這裡記
   */
  'action.done': { run: BattleRun; unit: BattleUnit; action: string; tags: string[]; target: BattleTarget | null; input: BattleInput; cost: { ap: number; [pool: string]: number }; base: { ap: number; [pool: string]: number }; weapon?: BattleWeapon }
  /** AI 的回合，每一步之前：功能可以先替他做一件事（撤退、投降、啟動機體、招牌行動）。回傳 true 表示這一步做完了 */
  'ai.step': { run: BattleRun; unit: BattleUnit }
  /** 分出結果的那一刻（還在這一步裡） */
  'battle.result': { run: BattleRun; outcome: string }
}
export type BattleHookName = keyof BattleHookMap

/** 戰鬥結束時每個功能要加進結束報告的東西。 */
export interface BattleEndExtra {
  changes?: Change[]
  /** 定案的結果，一行一筆（接在核心的後面）。行尾有沒有句號都可以：摘要用 joinSentences 接（core/util/text.ts；B083） */
  lines?: string[]
  /** 這份結束的報告要帶的觸發點（事件導演讀；照順序接在報告的 triggers 上；M4-core-gaps 第 18 項） */
  triggers?: ReportTrigger[]
}
export type BattleEndHandler = (ctx: { k: BattleKernel; state: GameState; battle: BattleState; outcome: string }) => BattleEndExtra | void

/** 把一筆「誰上場」變成戰鬥裡的單位（還沒有 id、站位、先攻）。 */
export type BattleUnitInit = Omit<BattleUnit, 'id' | 'side' | 'slot' | 'initiative'>
export interface UnitSourceCtx {
  k: BattleKernel
  state: GameState
  side: BattleSide
  mode: string
  grade: number
  /** 這一方上場的人數（對決的修正用） */
  allyCount: number
}
export type UnitSource = (ref: Record<string, unknown>, ctx: UnitSourceCtx) => BattleUnitInit

/** 角色帶進戰鬥的裝備：武器、護甲、迴避的修正、快取格、標籤。裝備的功能註冊。 */
export interface Loadout {
  weapons?: BattleWeapon[]
  armor?: number
  evade?: number
  quick?: Array<{ item: string; qty: number }>
  tags?: string[]
  /** 身上裝著的義體（M4 的義體功能給；在那之前主角這一邊是空的）。單位的 cyber 沒寫時用件數 */
  implants?: BattleImplant[]
}
export type LoadoutProvider = (state: GameState, actor: ActorId, mode: string) => Loadout | void

/**
 * 效果（dev/adr/0015 第一節）：道具（use.effects）、技能、招牌行動、武器的附帶效果、快駭用同一張登錄表，每一筆資料是 { op, ... }，
 * 另外可以帶兩個核心解析的共同欄位：who（落在誰身上）、if（看上一筆的結果要不要做）。
 * 誰註冊什麼：features/combat 註冊通用的，features/summons、abilities、hack 各註冊自己的。
 */
export interface BattleEffectSource {
  /** status：戰鬥狀態自己帶的效果（M7-DD1 的 on_end；DD2 的 on_turn_start 等），id 是狀態的 id（run.statusEffects） */
  kind: 'item' | 'ability' | 'weapon' | 'hack' | 'field' | 'status'
  id: string
  name: string
}
/** 公式要代的數字：tier 樹階、grade 場景等級（沒給用這場戰鬥的）、spent 花掉的格數或 RAM。 */
export interface BattleEffectNumbers {
  tier?: number
  grade?: number
  spent?: number
}
/**
 * 上一筆攻擊或檢定的結果：做攻擊與檢定的 op 把結果寫進 ctx.last，後面的 if 看它（整串效果共用同一個物件）。
 * overloaded 是上一筆讓對象過載了（灌感載的 op 寫）；stop 設成 true，這一筆做完之後這一串效果都不做（檢定的 stop 用）。
 * 攻擊的 op 用 noteAttack 寫結果：沒有發生的一擊 hit 是 undefined，不是 false。
 */
export interface BattleEffectLast {
  /** 命中了嗎。沒有發生的一擊（aborted）留 undefined：`if: miss` 不成立（用 noteAttack 寫） */
  hit?: boolean
  crit?: boolean
  downed?: boolean
  overloaded?: boolean
  /** 上一擊的命中骰是自然 1（0km-W1 G6-a；if: fumble）：noteAttack 只在是的時候寫 true */
  fumble?: boolean
  ok?: boolean
  dealt?: number
  /** 這一筆做完之後這一串效果都不做（落在好幾個人身上的一筆，每個落點都做完才停） */
  stop?: boolean
  /** 上一擊沒有發生（卡彈、被取消、攻擊的人在反應裡倒下、目標已經不在）；noteAttack 寫 */
  aborted?: boolean
  /**
   * 這一串裡有一擊被護衛擋下（M7-DD7；noteAttack 寫 AttackResult.guard）：from 是原本的目標，to 是替他挨打的人。
   * 之後 who: target 指到 from 的效果改落在 to 身上（挨打的人吃下整個技能）
   */
  swap?: { from: string; to: string }
}
export interface BattleEffectCtx {
  run: BattleRun
  /** 做的人 */
  user: BattleUnit
  /** 玩家選的目標：可以是人、一格、一台、節點、沒有 */
  target: BattleTarget | null
  /** 這一筆落在哪個人身上（核心照 who 解析好的；who 是 target 而目標不是人時沒有） */
  unit?: BattleUnit
  /** 這一筆落在哪一台和人重疊的東西上（範圍打到掛著的東西時） */
  overlay?: BattleOverlay
  source: BattleEffectSource
  /** 來源是道具時等於 source.id（現有的道具效果讀這個） */
  item?: string
  /** 這一步其他的選擇（BattleInput.pick） */
  pick: Record<string, unknown>
  n: BattleEffectNumbers
  last: BattleEffectLast
  /** 反應裡：正在攻擊的人、被打的人（who: attacker、victim 看這兩個） */
  attacker?: BattleUnit
  victim?: BattleUnit
  /**
   * 這一筆是範圍的（M7-DD7）：who 落在好幾個人身上的那幾種（EFFECT_AREA_WHO：foes、area、allies……）。
   * 打的 op（attack、strike）帶上 AREA_TAG：範圍的一擊不被護衛改打
   */
  area?: true
}
/** run.effects 收的：ctx 裡呼叫的人給的那幾樣（run、unit、overlay 由核心補）。 */
export interface BattleEffectInput {
  user: BattleUnit
  target?: BattleTarget | null
  source: BattleEffectSource
  pick?: Record<string, unknown>
  n?: BattleEffectNumbers
  /** 沒給就是一個新的空物件；給了的話整串效果做完之後呼叫的人看得到最後的結果 */
  last?: BattleEffectLast
  attacker?: BattleUnit
  victim?: BattleUnit
}
export type BattleEffectOp = (ctx: BattleEffectCtx, effect: Record<string, unknown>) => void
export interface BattleEffectOpts {
  /** 這個效果自己的格式檢查：回傳給資料作者看的訊息（欄位的型別、不認得的欄位、公式用 amountProblems）；空的就是合格 */
  problems?(effect: Record<string, unknown>): string[]
}
export interface BattleEffectDef extends BattleEffectOpts {
  op: string
  owner: string
  fn: BattleEffectOp
}

/** 舊的道具效果的呼叫方式（只有道具的那幾個欄位）：getItemOp 收這個，補齊其餘的欄位再交給效果。 */
export interface BattleItemOpCtx {
  run: BattleRun
  user: BattleUnit
  target: BattleTarget
  unit?: BattleUnit
  item: string
}
/** 舊名：道具效果現在就是效果（BattleEffectOp）。 */
export type BattleItemOp = BattleEffectOp

export interface BattleKernel extends RulesKernel {
  battle: BattleRegistry
}

/** 畫面藏起來時，單位的一格功能資料（ext[key]）怎麼改（BattleRegistry.secret）：回傳藏過的值；undefined 是整格拿掉。 */
export type BattleSecret = (value: unknown, unit: BattleUnit) => unknown

export class BattleRegistry {
  private actions = new Map<string, BattleActionDef>()
  private hooks = new Map<string, Array<{ owner: string; order: number; fn: (p: unknown) => unknown }>>()
  private mods: Array<{ owner: string; fn: BattleModifier }> = []
  private ends: Array<{ owner: string; fn: BattleEndHandler }> = []
  private sources = new Map<string, { owner: string; fn: UnitSource }>()
  private loadouts: Array<{ owner: string; fn: LoadoutProvider }> = []
  private effects = new Map<string, BattleEffectDef>()
  private benches: Array<{ owner: string; fn: BenchSource }> = []
  private secrets = new Map<string, { owner: string; fn: BattleSecret }>()
  private tokenSources = new Map<string, { owner: string; def: BattleTokenSource }>()

  constructor(private probe: Probe) {}

  private reg(registry: string, id: string, owner: string): void {
    this.probe.emit('core/battle/registry', 'registry.register', { registry, id, owner })
  }

  /** 註冊一個行動。id 重複就丟錯。 */
  action(def: BattleActionDef): void {
    const old = this.actions.get(def.id)
    if (old) throw new Error(`戰鬥行動重複註冊：${def.id}（已經由 ${old.owner} 註冊）`)
    this.actions.set(def.id, def)
    this.reg('battle.actions', def.id, def.owner)
  }

  getAction(id: string): BattleActionDef | undefined {
    return this.actions.get(id)
  }

  /** 這個戰場的所有行動，照圈與順序排。 */
  actionsFor(mode: string): BattleActionDef[] {
    const rank: Record<BattleActionGroup, number> = { skill: 0, attack: 1, supply: 2, tactic: 3, system: 4 }
    return [...this.actions.values()].filter((a) => !a.modes || a.modes.includes(mode)).sort((a, b) => rank[a.group] - rank[b.group] || (a.order ?? 0) - (b.order ?? 0))
  }

  /** 掛上一個戰鬥裡的掛點。order 小的先跑。 */
  on<N extends BattleHookName>(name: N, owner: string, fn: (payload: BattleHookMap[N]) => boolean | void, order = 0): void {
    const list = this.hooks.get(name) ?? []
    list.push({ owner, order, fn: fn as (p: unknown) => unknown })
    list.sort((a, b) => a.order - b.order)
    this.hooks.set(name, list)
    this.reg('battle.hooks', name, owner)
  }

  /**
   * 呼叫一個掛點。回傳有沒有哪一個處理函式回傳 true（ai.step 用：這一步有人做了）。
   * attack.before 有人設了 opts.cancel 之後，後面的處理函式不再跑（這一擊已經不打了，反應不該對它起反應）。
   */
  emit<N extends BattleHookName>(name: N, payload: BattleHookMap[N]): boolean {
    let handled = false
    for (const h of this.hooks.get(name) ?? []) {
      const r = h.fn(payload)
      this.probe.emit('core/battle/registry', 'hook.call', () => ({ hook: `battle:${name}`, owner: h.owner, result: r === true }))
      if (r === true) {
        handled = true
        if (name === 'ai.step') break
      }
      if (name === 'attack.before' && (payload as BattleHookMap['attack.before']).opts.cancel !== undefined) break
    }
    return handled
  }

  /** 修正的來源：技能的被動、義體、特質。回傳這個情境下的加減。 */
  modifier(owner: string, fn: BattleModifier): void {
    this.mods.push({ owner, fn })
    this.reg('battle.modifiers', owner, owner)
  }

  modifiers(q: ModQuery): RollPart[] {
    return this.mods.flatMap((m) => m.fn(q)).filter((p) => p.value !== 0)
  }

  /** 戰鬥結束時要加進結束報告的變更（掉落、快取格用掉的東西、重的傷勢、俘虜……）。 */
  onEnd(owner: string, fn: BattleEndHandler): void {
    this.ends.push({ owner, fn })
    this.reg('battle.end', owner, owner)
  }

  endExtras(ctx: Parameters<BattleEndHandler>[0]): BattleEndExtra[] {
    return this.ends.map((e) => e.fn(ctx)).filter((x): x is BattleEndExtra => !!x)
  }

  /** 「誰上場」的來源：核心有 actor（角色）與 unit（直接給整個單位）；敵人的功能註冊 enemy。 */
  unitSource(kind: string, owner: string, fn: UnitSource): void {
    if (this.sources.has(kind)) throw new Error(`單位的來源重複註冊：${kind}（已經由 ${this.sources.get(kind)!.owner} 註冊）`)
    this.sources.set(kind, { owner, fn })
    this.reg('battle.unitSources', kind, owner)
  }

  getUnitSource(kind: string): UnitSource | undefined {
    return this.sources.get(kind)?.fn
  }

  /**
   * 候補的來源（dev/adr/0016 第五節）：回答「這一方現在叫得到誰」，每個人一筆（BenchEntry）。名冊登記「名冊上有空、不在這一場裡的人」，
   * 技能的「增援」只問 view.bench、呼叫 run.callIn，不知道名冊。可以登記好幾個來源（來源之間不互相知道）；同一個 owner 也可以登記幾次。
   */
  bench(owner: string, fn: BenchSource): void {
    this.benches.push({ owner, fn })
    this.reg('battle.benches', owner, owner)
  }

  /**
   * 這一方現在叫得到的候補：每個來源照登記的順序回答，合起來。同一個 id 只留第一筆；已經在這一場裡的人不列：
   * 這一場有單位的 actor 等於他的 id（或 ref 是 { from: 'actor', id } 而 id 對得上）。不是角色的候補，來源拿到 battle、自己看有沒有已經在場裡。
   */
  benchOf(state: GameState, battle: BattleState, side: BattleSide): BenchEntry[] {
    const present = new Set<string>()
    for (const u of Object.values(battle.units)) if (u.actor) present.add(u.actor)
    const seen = new Set<string>()
    const out: BenchEntry[] = []
    for (const src of this.benches) {
      for (const e of src.fn(state, battle, side)) {
        if (seen.has(e.id)) continue
        seen.add(e.id)
        if (present.has(e.id) || (e.ref.from === 'actor' && typeof e.ref.id === 'string' && present.has(e.ref.id))) continue
        out.push(e)
      }
    }
    return out
  }

  /**
   * 畫面藏起來的功能資料（M7-engine-followups-3 第 7 項；dev/adr/0033 第七節；shown.ts 的 shownBattle）：單位的 ext[key] 對看的人藏起來時怎麼改。
   * fn 收那一格的值，回傳藏過的值（回 undefined 是整格拿掉）。沒有人登記的鍵原樣留著（核心不知道功能的資料哪些是祕密）。同一個鍵只能一個功能登記。
   * 只動畫面看到的複本，不動狀態、不影響規則。
   */
  secret(key: string, owner: string, fn: BattleSecret): void {
    const old = this.secrets.get(key)
    if (old) throw new Error(`戰鬥畫面藏資料的鍵重複登記：${key}（已經由 ${old.owner} 登記）`)
    this.secrets.set(key, { owner, fn })
    this.reg('battle.secrets', key, owner)
  }

  /**
   * 代幣的來源（M7-DD4，dev/adr/0051 第一節；tokens.ts）：單位身上「一段時間的東西」的一種（核心的戰鬥狀態是 STATUS_TOKENS，createKernel 登記；
   * 技能的 buff 由 abilities 登記 'buff'）。驅散、偷取、反轉、條件「帶著某一類」都經過這裡，功能之間不必互相 import。id 重複丟錯。
   */
  tokens(id: string, owner: string, def: BattleTokenSource): void {
    const old = this.tokenSources.get(id)
    if (old) throw new Error(`代幣的來源重複登記：${id}（已經由 ${old.owner} 登記）`)
    this.tokenSources.set(id, { owner, def })
    this.reg('battle.tokens', id, owner)
  }

  /** 這個人身上的每一個代幣：照登記的順序（核心的戰鬥狀態最先），每個來源照身上的順序。 */
  tokensOf(content: ContentRegistry, unit: BattleUnit): BattleToken[] {
    return [...this.tokenSources.values()].flatMap(({ def }) => def.list(content, unit))
  }

  getTokenSource(id: string): BattleTokenSource | undefined {
    return this.tokenSources.get(id)?.def
  }

  /** 已經登記的代幣來源的 id（照登記的順序）。 */
  tokenSourceIds(): string[] {
    return [...this.tokenSources.keys()]
  }

  /** 照登記的把一份 ext 藏過（回新的物件；不動傳進來的）。 */
  hideExt(ext: Record<string, unknown>, unit: BattleUnit): Record<string, unknown> {
    const out: Record<string, unknown> = { ...ext }
    for (const [key, { fn }] of this.secrets) {
      if (!(key in out)) continue
      const v = fn(out[key], unit)
      if (v === undefined) delete out[key]
      else out[key] = v
    }
    return out
  }

  /** 角色帶進戰鬥的裝備。 */
  loadout(owner: string, fn: LoadoutProvider): void {
    this.loadouts.push({ owner, fn })
    this.reg('battle.loadouts', owner, owner)
  }

  /**
   * 註冊一種效果（內容裡 { op, ... } 的 op）。op 重複就丟錯。核心自己不註冊任何效果：誰管那個領域誰註冊。
   * problems 是這個效果自己的格式檢查（effectProblems 會呼叫）。
   */
  effect(op: string, owner: string, fn: BattleEffectOp, opts: BattleEffectOpts = {}): void {
    this.addEffect(op, owner, fn, opts, '效果')
  }

  private addEffect(op: string, owner: string, fn: BattleEffectOp, opts: BattleEffectOpts, what: string): void {
    const old = this.effects.get(op)
    if (old) throw new Error(`${what}重複註冊：${op}（已經由 ${old.owner} 註冊）`)
    this.effects.set(op, { op, owner, fn, ...(opts.problems ? { problems: opts.problems } : {}) })
    this.reg('battle.effects', op, owner)
  }

  getEffect(op: string): BattleEffectDef | undefined {
    return this.effects.get(op)
  }

  /** 已經註冊的效果的 op。 */
  effectIds(): string[] {
    return [...this.effects.keys()]
  }

  /**
   * 檢查一串效果（每個來源載入內容時都用它查）：每一筆的 op 查不查得到、who 與 if 在不在清單裡，再加那個效果自己的 problems。
   * 回傳每一個問題（一句一條，寫出是哪個 op）；空的就是合格。
   */
  effectProblems(list: unknown): string[] {
    if (!Array.isArray(list)) return ['效果要是 { op, ... } 的陣列']
    const out: string[] = []
    list.forEach((e, i) => {
      if (!isRecord(e) || typeof e.op !== 'string' || !e.op) {
        out.push(`第 ${i + 1} 筆效果要是 { op, ... }`)
        return
      }
      const def = this.effects.get(e.op)
      if (!def) out.push(`不認得的效果 ${e.op}（還沒有功能註冊它；第 ${i + 1} 筆）`)
      for (const m of [whoProblem(e.who), ifProblem(e.if)]) if (m) out.push(`效果 ${e.op}：${m}`)
      if (def?.problems) out.push(...def.problems(e).map((m) => `效果 ${e.op}：${m}`))
    })
    return out
  }

  /** 舊名：註冊一種道具效果（= effect；道具效果現在是效果的一種）。 */
  itemOp(op: string, owner: string, fn: BattleEffectOp, opts: BattleEffectOpts = {}): void {
    this.addEffect(op, owner, fn, opts, '道具效果')
  }

  /** 舊名：用舊的道具效果的呼叫方式叫一個效果（補齊 source、pick、n、last）。 */
  getItemOp(op: string): ((ctx: BattleItemOpCtx, effect: Record<string, unknown>) => void) | undefined {
    const def = this.effects.get(op)
    if (!def) return undefined
    return (ctx, effect) => def.fn({ source: { kind: 'item', id: ctx.item, name: ctx.item }, pick: {}, n: {}, last: {}, ...ctx }, effect)
  }

  /** 舊名：已經註冊的效果的 op（= effectIds）。 */
  itemOpIds(): string[] {
    return this.effectIds()
  }

  /** 合起來的裝備。implants 只在有義體的時候才有這個鍵（沒有義體的角色回傳的東西和以前一樣）。 */
  loadoutOf(state: GameState, actor: ActorId, mode: string): Required<Omit<Loadout, 'implants'>> & { implants?: BattleImplant[] } {
    const out: Required<Omit<Loadout, 'implants'>> = { weapons: [], armor: 0, evade: 0, quick: [], tags: [] }
    const implants: BattleImplant[] = []
    for (const p of this.loadouts) {
      const l = p.fn(state, actor, mode)
      if (!l) continue
      out.weapons.push(...(l.weapons ?? []))
      out.armor += l.armor ?? 0
      out.evade += l.evade ?? 0
      out.quick.push(...(l.quick ?? []))
      out.tags.push(...(l.tags ?? []))
      implants.push(...(l.implants ?? []))
    }
    return implants.length ? { ...out, implants } : out
  }
}
