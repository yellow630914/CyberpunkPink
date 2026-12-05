// L4 規則核心：有效屬性、衍生數值與檢定修正的登錄表。
// 沿用 ElondiaRPG 的 attrsOf 與 addAttrProvider：檢定讀有效屬性（基礎＋義體、藥物、狀態的加減），來源移除時自動回復。
// 核心不知道生命值怎麼算、特質加什麼：功能把公式與來源註冊進來（角色功能註冊 max_hp，特質功能註冊檢定修正）。

import type { ActorId, AttrId, GameState, RollPart, SkillId } from '../types'
import type { ContentRegistry } from '../content/registry'
import type { Probe } from '../state/probe'
import { clamp } from '../util/sanitize'

/** 有效屬性上限 24（CORE_RULES 第 1 節）。 */
export const EFFECTIVE_ATTR_MAX = 24
export const EFFECTIVE_ATTR_MIN = 1

export interface CheckCtx {
  attr: AttrId
  skill?: SkillId
  /**
   * 情境的標籤：發起檢定的功能給的（surgery、netrun、event……），問修正之前再併上 addCheckTags 登記的（place:hive、target:corp、hurt、net……；
   * M7-perk-stats，dev/adr/0041 第二節）。修正看到的是併好的那一份
   */
  tags: string[]
  target?: ActorId
  /**
   * 戰鬥裡的檢定（run.save 經 run.checkTags 問的；M7-perk-stats）：軌道值以戰鬥單位為準，核心自己發 hurt、net、sync:*。
   * 讀角色身上軌道值的標籤 provider（角色的 hurt）這時候不發
   */
  battle?: true
}

/**
 * 核心認得的幾個檢定情境標籤（M7-perk-stats；dev/adr/0041 第二節）：重傷（生命低於上限的一半）、人在內海、同步在深檔以上。
 * 戰鬥外由各功能發（角色的 hurt、潛網與 dive 的 net、場景的 sync:deep），戰鬥裡由核心照單位發（run.checkTags）。
 */
export const HURT_TAG = 'hurt'
export const NET_TAG = 'net'
export const SYNC_DEEP_TAG = 'sync:deep'

type AttrProvider = (state: GameState, actor: ActorId, attr: AttrId) => RollPart[]
type StatProvider = (state: GameState, actor: ActorId, stat: string) => RollPart[]
type CheckModifier = (state: GameState, actor: ActorId, ctx: CheckCtx) => RollPart[]
/** 檢定的情境標籤：這個人現在擲這個檢定時，情境裡還有哪些標籤（各功能只答自己知道的）。 */
type CheckTagger = (state: GameState, actor: ActorId, ctx: CheckCtx) => string[]

/**
 * 數值家族（M7-perk-stats）：id 以 prefix 開頭的任何一個衍生數值都算有定義（基礎、上下限同一組），例：income_pct.live、income_pct.black_market。
 * 讀的人不必先知道有哪幾個場合；給的人（特質、義體）寫完整的 id。和 defineStat 定義過的同名時，defineStat 的優先。
 */
export interface StatFamily {
  prefix: string
  owner: string
  name: string
  base: number
  min?: number
  max?: number
}

export interface StatDef {
  /** 例如 max_hp、load_cap、ap_max、ram_max、afterglow_cap */
  id: string
  owner: string
  name: string
  /** 基礎值（公式）。可以用 stats.effectiveAttr 讀有效屬性 */
  base(state: GameState, actor: ActorId, stats: StatRegistry): number
  min?: number
  max?: number
}

/** 一項屬性的來源明細（StatRegistry.attrBreakdown）。 */
export interface AttrBreakdown {
  /** 角色身上記的基礎值 */
  base: number
  /** 各來源的加減（義體、藥物、狀態、被動……），label 是給人看的名字，source 是來源的種類 */
  parts: RollPart[]
  /** 基礎加所有來源，還沒夾 */
  raw: number
  /** 有效值：夾在 EFFECTIVE_ATTR_MIN～EFFECTIVE_ATTR_MAX（和 effectiveAttr 一樣） */
  value: number
  /** raw 超出範圍、被夾過 */
  capped: boolean
}

const ATTR_NAME_FALLBACK: Record<AttrId, string> = { body: '體格', reflex: '反應', tech: '技術', intellect: '智識', resolve: '意志', charm: '魅力' }

export class StatRegistry {
  private attrProviders: Array<{ owner: string; fn: AttrProvider }> = []
  private stats = new Map<string, StatDef>()
  private statProviders = new Map<string, Array<{ owner: string; fn: StatProvider }>>()
  private modifiers: Array<{ owner: string; fn: CheckModifier }> = []
  private taggers: Array<{ owner: string; fn: CheckTagger; late?: true }> = []
  private families: StatFamily[] = []

  constructor(private probe: Probe, private content: ContentRegistry) {}

  private reg(registry: string, id: string, owner: string): void {
    this.probe.emit('core/rules/stats', 'registry.register', { registry, id, owner })
  }

  /** 屬性的來源：義體、藥物、狀態。回傳這個角色這一項屬性的加減。 */
  addAttrProvider(owner: string, fn: AttrProvider): void {
    this.attrProviders.push({ owner, fn })
    this.reg('attrProviders', owner, owner)
  }

  attrParts(state: GameState, actor: ActorId, attr: AttrId): RollPart[] {
    return this.attrProviders.flatMap((p) => p.fn(state, actor, attr)).filter((p) => p.value !== 0)
  }

  /**
   * 一項屬性的來源明細（M7-engine-followups 第二輪第 6 項：角色卡的「加成從哪裡來」）：基礎值、各來源的加減（attrParts，0 的不列）、
   * 加總（raw，沒夾）、有效值（value，夾在 1～24，和 effectiveAttr 一樣）、有沒有被夾到（capped）。沒有這個角色丟錯。唯讀。
   */
  attrBreakdown(state: GameState, actor: ActorId, attr: AttrId): AttrBreakdown {
    const a = state.actors[actor]
    if (!a) throw new Error(`沒有 ${actor} 這個角色`)
    const parts = this.attrParts(state, actor, attr)
    const raw = a.attrs[attr] + parts.reduce((s, p) => s + p.value, 0)
    const value = clamp(raw, EFFECTIVE_ATTR_MIN, EFFECTIVE_ATTR_MAX)
    return { base: a.attrs[attr], parts, raw, value, capped: value !== raw }
  }

  /** 有效屬性：基礎加所有來源，夾在 1～24。 */
  effectiveAttr(state: GameState, actor: ActorId, attr: AttrId): number {
    const a = state.actors[actor]
    if (!a) throw new Error(`沒有 ${actor} 這個角色`)
    return clamp(a.attrs[attr] + this.attrParts(state, actor, attr).reduce((s, p) => s + p.value, 0), EFFECTIVE_ATTR_MIN, EFFECTIVE_ATTR_MAX)
  }

  defineStat(def: StatDef): void {
    if (this.stats.has(def.id)) throw new Error(`衍生數值重複註冊：${def.id}（已經由 ${this.stats.get(def.id)!.owner} 註冊）`)
    this.stats.set(def.id, def)
    this.reg('stats', def.id, def.owner)
  }

  hasStat(id: string): boolean {
    return this.stats.has(id) || this.familyOf(id) !== undefined
  }

  /** 定義一個數值家族（見 StatFamily）。prefix 要以 . 結尾，同一個 prefix 不能定義兩次。 */
  defineFamily(f: StatFamily): void {
    if (!f.prefix.endsWith('.')) throw new Error(`數值家族的 prefix 要以 . 結尾：${f.prefix}`)
    if (this.families.some((x) => x.prefix === f.prefix)) throw new Error(`數值家族重複定義：${f.prefix}`)
    this.families.push({ ...f })
    this.reg('statFamilies', f.prefix, f.owner)
  }

  private familyOf(id: string): StatFamily | undefined {
    return this.families.find((f) => id.startsWith(f.prefix) && id.length > f.prefix.length)
  }

  /** 定義（defineStat 的，或家族的）；都沒有是 undefined。 */
  private defOf(id: string): StatDef | undefined {
    const d = this.stats.get(id)
    if (d) return d
    const f = this.familyOf(id)
    return f ? { id, owner: f.owner, name: f.name, base: () => f.base, ...(f.min !== undefined ? { min: f.min } : {}), ...(f.max !== undefined ? { max: f.max } : {}) } : undefined
  }

  /** 衍生數值的來源：特質的「生命值上限 +5」、義體的加值。stat 給 '*' 就是每一個數值都問它（它自己看第三個參數是哪一個）。 */
  addStatProvider(stat: string, owner: string, fn: StatProvider): void {
    const list = this.statProviders.get(stat) ?? []
    list.push({ owner, fn })
    this.statProviders.set(stat, list)
    this.reg('statProviders', stat, owner)
  }

  /** 一個衍生數值的組成：基礎與每個來源。 */
  statParts(state: GameState, actor: ActorId, id: string): RollPart[] {
    const def = this.defOf(id)
    if (!def) throw new Error(`沒有 ${id} 這個衍生數值（還沒有功能註冊它）`)
    return [{ label: '基礎', value: def.base(state, actor, this), source: 'base' }, ...[...(this.statProviders.get(id) ?? []), ...(this.statProviders.get('*') ?? [])].flatMap((p) => p.fn(state, actor, id)).filter((p) => p.value !== 0)]
  }

  stat(state: GameState, actor: ActorId, id: string): number {
    const def = this.defOf(id)
    if (!def) throw new Error(`沒有 ${id} 這個衍生數值（還沒有功能註冊它）`)
    const total = this.statParts(state, actor, id).reduce((s, p) => s + p.value, 0)
    return clamp(Math.floor(total), def.min ?? 0, def.max ?? Number.MAX_SAFE_INTEGER)
  }

  /** 檢定的修正：特質、狀態、重傷、餘韻、協力…… 每個功能註冊自己的那一批。 */
  addCheckModifier(owner: string, fn: CheckModifier): void {
    this.modifiers.push({ owner, fn })
    this.reg('checkModifiers', owner, owner)
  }

  /**
   * 修正的合計。問之前先把 addCheckTags 登記的情境標籤併進 ctx.tags（checkTags），每一個修正看到的都是併好的那一份
   * （特質、被動效果的 check.tags、區域狀態、暫時狀態都吃得到地點、對象、重傷、內海……；dev/adr/0041 第二節）。
   */
  checkModifiers(state: GameState, actor: ActorId, ctx: CheckCtx): RollPart[] {
    const full = this.taggers.length > 0 ? { ...ctx, tags: this.checkTags(state, actor, ctx) } : ctx
    return this.modifiers.flatMap((m) => m.fn(state, actor, full)).filter((p) => p.value !== 0)
  }

  /**
   * 檢定的情境標籤（M7-perk-stats；AUDIT-skills AQ1）：功能回答「這個人擲這個檢定時，情境裡還有哪些標籤」——world 的 place:<區>、
   * npcs 的 target:<類>、角色的 hurt、潛網的 net、場景的 position:<體位標籤>……。fn 拿到的是原本的 ctx（看不到別人加的），只答自己知道的；
   * 不要在裡面擲骰或改狀態。
   * late: true（M7-tuning-engine；dev/adr/0059 第五節）：排在第二輪，fn 拿到的 ctx.tags 是第一輪併好的那一份——要看別人發的標籤才答得出來的用它
   * （例：帶潛的 carry 要「人在內海」，內海的 net 是 netrun、dive 發的）。第二輪之間互相看不到。
   */
  addCheckTags(owner: string, fn: CheckTagger, opts: { late?: boolean } = {}): void {
    this.taggers.push({ owner, fn, ...(opts.late ? { late: true as const } : {}) })
    this.reg('checkTags', owner, owner)
  }

  /** 併好的情境標籤：ctx.tags 在前，各 provider 照登記的順序接上，去重；late 的在第二輪（看得到第一輪併好的）。沒有人登記時就是 ctx.tags 的複製。 */
  checkTags(state: GameState, actor: ActorId, ctx: CheckCtx): string[] {
    const out = [...ctx.tags]
    const add = (list: string[]) => { for (const tag of list) if (typeof tag === 'string' && tag !== '' && !out.includes(tag)) out.push(tag) }
    for (const t of this.taggers) if (!t.late) add(t.fn(state, actor, ctx))
    if (this.taggers.some((t) => t.late)) {
      const first = { ...ctx, tags: [...out] }
      for (const t of this.taggers) if (t.late) add(t.fn(state, actor, first))
    }
    return out
  }

  /** 屬性與基本功的中文名：有載入 attribute、skill 的內容就用內容的，沒有就用 id。 */
  attrName(attr: AttrId): string {
    return (this.content.get('attribute', attr)?.name as string | undefined) ?? ATTR_NAME_FALLBACK[attr]
  }

  skillName(skill: SkillId): string {
    return (this.content.get('skill', skill)?.name as string | undefined) ?? skill
  }
}
