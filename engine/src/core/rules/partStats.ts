// L4 規則核心：零件的數值鍵 → 被動效果（0em；dev/adr/0114；ITEMS 2.13 節的對照表、CRAFTING 5.2、5.5 節）。
//
// 零件表的「屬性」進資料時拆成 stats（數字）、affinity（四類親和）、drawback（代價，負數）。武器與護甲的戰鬥數字（damage、pierce、accuracy……）
// 由 gear 組武器、算護甲時讀；義體的 armor、sink 由 cyberware 讀；甲板的 firewall、ram 由 cyberware 的甲板讀；橋的 affinity 是容量（cyberware 的橋讀）。
// 剩下「身上有這件東西就一直生效」的鍵，照這一張表換成被動效果（core/rules/passive.ts 的五種），由身上那件東西的來源交出去：
// 義體（features/cyberware，來源 cyber）與穿著的護甲、攜帶格的武器（features/gear，來源 gear）都呼叫同一個 partStatEffects，不各自讀一次。
//
// 一件成品交一次：productOf().stats（零件的 stats 與 drawback、怪癖的 stats、精工的 bonus 已經逐鍵相加）與 productOf().affinity（零件的親和相加）。
//
// 鍵 → 被動效果（暫定的讀法寫在 dev/adr/0114；設計書 ITEMS 2.13 節「引擎怎麼讀」）：
//   check_body        { check: { attrs: ['body'] } }                         體格類檢定（用體格的檢定；內海體格由意志代替，所以內海不算）
//   check_perception  { check: { skills: 調查、街頭直覺, tags: ['perception'] } } 感知類檢定（和沉溺的微醺、藥的「感知類」同一個定義）
//   skill_<id>        { check: { skills: [<id>] } }                          單一基本功
//   conceal           { check: { skills: ['stealth'] } }                     隱匿的檢定（零件的「隱匿 +N」；不是設計圖與飾品的藏匿量）
//   initiative        { mod: 'initiative' }                                  先攻
//   affinity（不是橋） { check: { skills: AFFINITY_CHECK_SKILLS[類] } }       那一類相關基本功的檢定，親和 1 點＝檢定 +1（一類親和 ±1 是 0.5 格＝一類檢定 +1）
//   tolerance         { stat: 'bridge_tolerance' }                           耐受
//   sensitivity       { stat: 'bridge_sensitivity' }                         敏感度
//   load_max          { stat: 'load_cap' }                                   感載上限
//   sync_cap          { stat: 'sync_cap_bonus' }                             同步檔位的上限（核心 syncCapOf 讀；最高到全檔）
//   echo_cap          { stat: 'afterglow_cap' }                              承受層數
//   carry             { stat: 'carry_level' }                                負重的級數（gear 定義；一級是多少負重看 gear_rule 的 carry_per_level）
//   load_hurt_mult    { mod: 'load_taken_pct', amount: 值 × 100 }             受到的感載 ±%（戰鬥裡算，兩層都算）
//   heat_drive_pct    { stat: 'heat_drive_pct' }                             熱驅動的效果 ±%（0ic；cyberware 定義衍生數值並在戰鬥修正裡乘上去，只乘「照感載給」的那幾筆）
//
// 疊法：檢定、先攻這幾類（上表前六列）一次只用得到一件東西（ITEMS 2.5 節「用那條肢體的體格類檢定」；一隻眼、一層皮），
// 所以每一筆帶 best（`part:<鍵>`）：身上好幾件都給同一類時，正的只算最高的那一件，負的（代價）每一件都算（core/rules/passive.ts 的 best）。
// 其餘（耐受、敏感度、感載上限、同步上限、承受層數、負重、受到的感載）是全身的硬體規格，逐件相加；夾值照各衍生數值自己的上下限。
// 衍生數值與戰鬥修正是別的地方定義的，這裡只寫名字（和內容的 effects 寫 { stat } 一樣）：沒有人定義時照給，沒有人讀。
//
// 沒有接的鍵（沒有機制，或要總指揮決定；見 PART_STAT_UNREAD）：charge、output、非甲板的 firewall、ram_max、ram_regen。

import type { AffinityKey } from '../content/product'
import { AFFINITY_KEYS } from '../content/product'
import type { PassiveCheck, PassiveEffect } from './passive'

/** 感知類檢定：調查（主動找）與街頭直覺（被動察覺）兩項基本功，或檢定帶 perception 標籤（CORE_RULES 4.3 節微醺的「感知類」同一個定義；features/sink 的 PERCEPTION_SKILLS）。 */
export const PERCEPTION_CHECK: Readonly<Required<Pick<PassiveCheck, 'skills' | 'tags'>>> = { skills: ['investigate', 'streetwise'], tags: ['perception'] }

/** 體格類檢定：用體格的檢定（格鬥、運動、重裝與直接用體格的豁免）。 */
export const BODY_CHECK: Readonly<Required<Pick<PassiveCheck, 'attrs'>>> = { attrs: ['body'] }

/** 零件的「隱匿 +N」：隱匿這項基本功的檢定（ITEMS 2.12 節「隱匿 +1（隱匿的檢定）是 0.5 格」）。 */
export const CONCEAL_CHECK: Readonly<Required<Pick<PassiveCheck, 'skills'>>> = { skills: ['stealth'] }

/**
 * 不是橋的零件帶的親和，加在哪幾項基本功的檢定上（CRAFTING 5.2 節「相關基本功的檢定 +」；暫定，dev/adr/0114）：
 *   社交 → 交涉、誘惑（5.2 節的例子：外皮的社交親和加在交涉與誘惑上）
 *   現實 → 槍械、操縱（5.2 節的例子：瞄具的現實親和加在槍械上；機師的操縱）
 *   內海 → 介面（快駭、破解、網內的操作）
 *   媒體 → 表演（演戲、唱歌、直播）
 */
export const AFFINITY_CHECK_SKILLS: Readonly<Record<AffinityKey, readonly string[]>> = {
  meat: ['firearms', 'piloting'],
  net: ['interface'],
  social: ['negotiate', 'seduce'],
  media: ['perform'],
}

/** 單一基本功的鍵的前綴：skill_<基本功 id>（ITEMS 2.13 節）。 */
export const PART_SKILL_PREFIX = 'skill_'

/** 一類一件的檢定（帶 best）。 */
export const PART_STAT_CHECKS: Readonly<Record<string, PassiveCheck>> = {
  check_body: BODY_CHECK,
  check_perception: PERCEPTION_CHECK,
  conceal: CONCEAL_CHECK,
}

/** 逐件相加的衍生數值。 */
export const PART_STAT_STATS: Readonly<Record<string, string>> = {
  tolerance: 'bridge_tolerance',
  sensitivity: 'bridge_sensitivity',
  load_max: 'load_cap',
  sync_cap: 'sync_cap_bonus',
  echo_cap: 'afterglow_cap',
  carry: 'carry_level',
  heat_drive_pct: 'heat_drive_pct',
}

/** 戰鬥的修正：mod 是 MOD_KINDS 的哪一種、值乘幾倍、要不要帶 best（一類一件）。 */
export const PART_STAT_MODS: Readonly<Record<string, { mod: string; scale: number; best: boolean }>> = {
  initiative: { mod: 'initiative', scale: 1, best: true },
  load_hurt_mult: { mod: 'load_taken_pct', scale: 100, best: false },
}

/** 這張表讀的鍵（skill_<id> 另外照前綴；affinity 另外照 AFFINITY_KEYS）。 */
export const PART_STAT_KEYS: readonly string[] = [...Object.keys(PART_STAT_CHECKS), ...Object.keys(PART_STAT_STATS), ...Object.keys(PART_STAT_MODS)]

/**
 * 零件 stats 裡這張表**不**接、也沒有別的功能讀的鍵（0em 盤點；要不要補機制由總指揮決定，dev/work/0em-part-stats.md）：
 * charge（電量）、output（出力）沒有機制（規格沒寫耗電與出力怎麼算；0ic 評估後仍列給使用者）；firewall、ram_max、ram_regen 只在甲板讀（cyberware 的 deck.ts；
 * 裝在別的義體與武器上算不算，規格沒寫，0ic 列給使用者）。heat_drive_pct 0ic 起接（cyberware 的熱驅動）。
 */
export const PART_STAT_UNREAD: readonly string[] = ['charge', 'output', 'firewall', 'ram_max', 'ram_regen']

/** 一類一件的分組鍵：part:<鍵>（親和是 part:affinity:<類>）。 */
export const partBestKey = (key: string): string => `part:${key}`

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export interface PartStatSource {
  /** productOf().stats：零件的 stats、drawback、怪癖的 stats、精工的 bonus 逐鍵相加 */
  stats?: Readonly<Record<string, unknown>>
  /** productOf().affinity：零件的親和相加 */
  affinity?: Readonly<Record<string, unknown>>
}

export interface PartStatOpts {
  /** 給玩家看的來源名字（那一件的名字） */
  label?: string
  /** 親和要不要換成檢定：橋的親和是容量（cyberware 的橋讀），橋那一件傳 false；其他都是 true（預設） */
  affinity?: boolean
}

/**
 * 一件成品的數值鍵換成的被動效果（照上面的表；0 的不列）。檢定與先攻的數字取整數（往 0 捨），受到的感載 % 四捨五入；
 * 一類一件的那幾筆帶 best: part:<鍵>。cyberware（每一件生效的義體）與 gear（穿著的護甲、攜帶格的武器）都用它；畫面列一件的效果也用它。
 */
export function partStatEffects(src: PartStatSource, opts: PartStatOpts = {}): PassiveEffect[] {
  const out: PassiveEffect[] = []
  const stats = src.stats ?? {}
  const withLabel = <T extends PassiveEffect>(e: T): T => (opts.label !== undefined ? { ...e, label: opts.label } : e)
  for (const [key, raw] of Object.entries(stats)) {
    if (key === '__proto__') continue
    const v = num(raw)
    if (v === 0) continue
    const check = PART_STAT_CHECKS[key]
    if (check) {
      const amount = Math.trunc(v)
      if (amount !== 0) out.push(withLabel({ check: { ...cloneCheck(check) }, amount, best: partBestKey(key) }))
      continue
    }
    if (key.startsWith(PART_SKILL_PREFIX) && key.length > PART_SKILL_PREFIX.length) {
      const amount = Math.trunc(v)
      if (amount !== 0) out.push(withLabel({ check: { skills: [key.slice(PART_SKILL_PREFIX.length)] }, amount, best: partBestKey(key) }))
      continue
    }
    const stat = PART_STAT_STATS[key]
    if (stat) {
      const amount = Math.trunc(v)
      if (amount !== 0) out.push(withLabel({ stat, amount }))
      continue
    }
    const mod = PART_STAT_MODS[key]
    if (mod) {
      const amount = mod.scale === 1 ? Math.trunc(v) : Math.round(v * mod.scale)
      if (amount !== 0) out.push(withLabel({ mod: mod.mod, amount, ...(mod.best ? { best: partBestKey(key) } : {}) }))
    }
  }
  if (opts.affinity !== false && src.affinity) {
    for (const cat of AFFINITY_KEYS) {
      const amount = Math.trunc(num(src.affinity[cat]))
      if (amount === 0) continue
      out.push(withLabel({ check: { skills: [...AFFINITY_CHECK_SKILLS[cat]] }, amount, best: partBestKey(`affinity:${cat}`) }))
    }
  }
  return out
}

function cloneCheck(c: PassiveCheck): PassiveCheck {
  return {
    ...(c.skills ? { skills: [...c.skills] } : {}),
    ...(c.tags ? { tags: [...c.tags] } : {}),
    ...(c.attrs ? { attrs: [...c.attrs] } : {}),
  }
}
