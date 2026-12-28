// L6 功能：裝備。身上的四層（穿著 10 格、飾品 5 格、攜帶 3 格、快取格）、穿脫的規則、全身的護甲、
// 一把組好的武器的數字、藏匿量與掃描，並把武器與快取格帶進戰鬥。
// 規格：EQUIPMENT 第 1～4、6 節；COMBAT_SYSTEM 第 4、5 節。設計圖與零件兩種內容的格式在核心（M4-core-product，core/content/product.ts）。組裝與拆解是 M4-craft。
// dev/work/M1-gear.md；暫定值見 dev/adr/0013（D9：護甲捨去；D10：通用飾品格固定 3 格；D10 的「沒有重量的懲罰」在 M4 做了）。
//
// M4-gear-m4（dev/work/M4-gear-m4.md；dev/adr/0019 第一、二節）接上核心的地方：
//   數字  武器與護甲讀核心 productOf 的 stats（零件、drawback、帶著的怪癖、精工的 bonus 都在裡面；沒有這些時和 M1 一樣）
//   內容  gear_rule（規則表，overridable，id: default；rules.ts）：負重、超重的懲罰、風格一致的加成、曝露度的兩個定值、染色的價錢與時間；
//         設計圖（護甲與服裝）多讀 style、exposure、long；外皮零件多讀 style_tag 與 stats.style、stats.exposure；設施種類多讀 dye（店家代染）；物品（飾品）多讀 style
//         服裝物品（category clothing；M7-small-16，dev/adr/0072）多讀 covers、exposure、long、style（M7-small-18，ADR 0073 再多 conceal、armor、see_through）：寫了 covers 的當成「護甲 0、沒有槽的護甲設計圖」穿
//         （model.ts 的 clothingBlueprint；穿著格記物品 id，和飾品一樣）；標籤寫 acc:leg、acc:neck 的服裝（襪）戴在飾品格。欄位格式在核心（legal.ts 的 clothingWearProblems）
//   飾品  （0km-W14）acc_exposure（0～3；飾品算進全身曝露度，look.ts；核心不收飾品的 exposure，所以另用這一欄）、expires_days（1～365；戴上後幾天褪掉，expiry.ts：
//         起算記在 Gear.since、變更 gear.since，時間經過的掛鉤 time.passed 出報告 gear.expire）；數值 no_bridge_log（旗標：不留橋接紀錄，還沒有讀它的功能，只寫資料）
//   數值  exposure（0～3）、style_value、carry_load、carry_cap、carry_level（look.ts、weight.ts；零件的 carry 經核心的 partStatEffects 給 carry_level，0em）
//   條件  exposure { min?, max? }、style { tag, min? }（看得到的那幾件裡這個標籤的風格值合計，沒寫 min 是至少 1）；用到別人登記的：at_facility、at_home
//         has_outfit { style?, min? }（M7-skill-mech-a，IMP-28 IP2、DOC-NL-1 NL1-6）：背包裡有服裝（穿著的也算），寫了 style 要是那個風格的（outfit.ts）
//   被動  k.passives.register 來源 gear：超重時迴避 −2、stealth 檢定 −2、換位 +1 點（現實的戰場）；身上穿著的護甲與服裝、攜帶格的武器（設計圖與零件的 effects，
//         零件的數值鍵照核心的 partStatEffects，0em）和戴著的飾品（物品的 effects）一直生效（passive.ts）
//   掛點  creation.step（features/creation 宣告）：建角第 9 步的物品與武器、護甲（點數、等級、類別、出身）與出身白給的 kit_free（creation.ts）
//   起始  夥伴進名冊（roster.join）時給 npc.kit 寫的東西（report.after；kit.ts；報告 gear.kit，每位一次、旗標 kit_given:<npc>）
//   效果  gear_give（給一件用原廠零件組好的武器、義體、防具；give.ts；fix-long T1）、gear_take（拿走身上的裝備；都是內建的來源才收，ai: false）；掛點 defeat.gear 對它回答 true
//   變更  gear.dye（染色）；報告 gear.dye（dyeDraft）
// 對外：styleOf、carryLoadOf、carryCapBase、overweight、dyeBlock、dyeDraft、dyeOf、gearRules。

import type { Condition, ConditionCtx, ContentEntry, Feature, ItemEntry, Kernel } from '../../core'
import { ContentError, isRecord, isSafeInt, itemIsClothing, passiveProblems, styleName } from '../../core'
import { installBattle } from './battle'
import { battleUseProblems, installBattleUse } from './battleuse'
import { installChanges } from './changes'
import { answerCreation, catalogAnswer, lookAnswer } from './creation'
import { dressWarnings, installDress } from './dress'
import { expiredDrafts, expiresProblems } from './expiry'
import { isColor } from './dye'
import { installGive } from './give'
import { kitAfterJoin, repairKit, repairKitLines, repairKitWear } from './kit'
import { exposureSpec, styleOf, styleSpec, styleTagValue, styleValueOf } from './look'
import { outfitCount, outfitProblems } from './outfit'
import { OWNER, blueprintOf, clothingOnAccessorySlot, stackOf } from './model'
import { SCAN_BLOCK_STAT, armorOf, bodyArmorOf, scanFinds } from './numbers'
import { wornPassives } from './passive'
import { RULE_KIND, ruleProblems } from './rules'
import { installScene } from './scene'
import { staleWorn } from './stale'
import { installRide } from './ride'
import { SUBJECT_FROM, answerSubject } from './subject'
import { installTake } from './take'
import { installWearing } from './wearing'
import { CAP_STAT, LEVEL_STAT, LOAD_STAT, carryCapBase, carryLoadOf, weightPassives } from './weight'

export { equip, equipBlock, unequip, unequipBlock } from './equip'
export { QUICK_CATEGORIES, quickBlock } from './quick'
export { quickFor, quickTaken } from './battle'
export type { BlueprintEntry, Gear, PartEntry } from './model'
export { ACCESSORY_SLOTS, CARRY_SLOTS, QUICK_BASE, QUICK_MAX, WEAR_SLOTS, gearOf, quickCapacity } from './model'
export { SCAN_BLOCK_STAT, armorOf, bodyArmorOf, concealment, pieceArmor, scanFinds, stockFacts, weaponOf } from './numbers'
export { heldOf } from './held'
export { kitAfterJoin } from './kit'
export type { HeldWeapon } from './held'
export { DEFAULT_GEAR_RULES, RULE_KIND as GEAR_RULE_KIND, gearRules } from './rules'
export type { GearRules } from './rules'
export { bareOf } from './bare'
export { noWeaponCreationNote, weaponShopLine, weaponShops } from './weaponHint'
export type { WeaponShop } from './weaponHint'
export type { BareView } from './bare'
export { coveredSlots, exposureSpec, pieceLook, styleOf, styleSpec, styleTagValue, styleValueOf } from './look'
export type { SeenKind, SeenPiece, StyleInfo } from './look'
export { CAP_STAT, LEVEL_STAT, LOAD_STAT, carryCapBase, carryLoadOf, overweight, weightPassives } from './weight'
export { wornPassives } from './passive'
export { DYE_ACTION, DYE_TAG, dyeBlock, dyeDraft, dyeOf, dyeQuote, dyeProblems, dyeShopHere, isColor } from './dye'
export type { DyeBy, DyeColors, DyeOpts } from './dye'
export { reachBlock } from './reach'
export { GIVE_KIND } from './give'
export { TAKE_KIND } from './take'
export { DRESS_ACTION, EXCLUSIVE_KINDS, SCENE_KINDS, UNDRESS_ACTION, dressDraft, dressLockChange, dressPick, dressPickOptions, dressRules, dressView, locksOf, stashOf, undressDraft } from './dress'
export type { DressInput } from './dress'
export type { DressSlotView, DressView } from './wardrobe'
export { DESIGN_SLOTS, designOf, engineSlots, itemLockBlock, itemUseBlock } from './wardrobe'
export { wearingCondition, wearingHolds, wearingProblems } from './wearing'
export type { LockUntil, StashEntry, WardrobeLock } from './model'

type ExposureCondition = Condition & { min?: number; max?: number }
type StyleCondition = Condition & { tag: string; min?: number }
type Rec = Record<string, unknown>
/** 掛點 creation.step 是 features/creation 宣告的：這裡只認名字與格式，不 import。 */
type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void
const level = (v: unknown): boolean => isSafeInt(v) && v >= 0 && v <= 3

export const gearFeature: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    installChanges(k)
    installRide(k)
    installGive(k)
    installTake(k)
    installWearing(k)
    installDress(k)
    // 穿著格裡已經不在背包的服裝與飾品自動脫下（賣掉再買回來不會自己穿上；M7-small-18）
    k.hooks.on('report.after', OWNER, ({ state }) => staleWorn(k, state))
    // 有期限的飾品（item.expires_days；0km-W14）：時間走到了就褪掉
    k.hooks.on('time.passed', OWNER, ({ state, to }) => {
      const drafts = expiredDrafts(k, state, to)
      return drafts.length > 0 ? drafts : undefined
    })
    // 夥伴進名冊時帶著自己的起始裝備（npc.kit；0dc、B120）：只認 roster.join 變更，不 import roster
    k.hooks.on('report.after', OWNER, ({ state, report }) => kitAfterJoin(k, state, report.changes))
    // 舊存檔：給過起始裝備卻沒穿任何東西的夥伴補穿她的起始衣物（0g1；只補一次）
    k.hooks.on('save.loaded', OWNER, ({ state }) => [...(repairKitWear(k, state) ?? []), ...(repairKit(k, state) ?? [])])
    k.hooks.on('report.before', OWNER, ({ state, draft }) => repairKitLines(k, state, draft))
    // 戰鬥的單位與報告讀同一個數字：全身的護甲（義體上的板材值在 M4 加進來）
    k.stats.defineStat({ id: 'armor', owner: OWNER, name: '護甲值', base: (state, actor) => (state.actors[actor] ? armorOf(k, state, actor) : 0) })
    // 全身的護甲裡身上那一件的份：軀幹的重創只讓這一份失效，頭盔與（M4 之後）義體上的板材不受影響
    k.stats.defineStat({ id: 'armor_body', owner: OWNER, name: '身上那件護甲', base: (state, actor) => (state.actors[actor] ? bodyArmorOf(k, state, actor) : 0) })
    // 別人看到的樣子與負重（看得到的那幾件：外套扣上時上身與護甲不算）
    k.stats.defineStat({ id: 'exposure', owner: OWNER, name: '曝露度', base: (state, actor) => (state.actors[actor] ? styleOf(k, state, actor).exposure : 0), max: 3 })
    k.stats.defineStat({ id: 'style_value', owner: OWNER, name: '風格值', base: (state, actor) => (state.actors[actor] ? styleValueOf(k, state, actor) : 0) })
    // 防掃描（0km-W12）：基礎 0，戴著的飾品與背包裡的工具的 effects 用 { stat: 'scan_block', amount: 1 } 加；身上攜帶的小型武器掃不到最小的那 N 把（numbers.ts 的 scanFinds）
    k.stats.defineStat({ id: SCAN_BLOCK_STAT, owner: OWNER, name: '防掃描', base: () => 0, min: 0, max: 9 })
    // 不留橋的紀錄（0km-W14；板子 tool_board 的被動 { stat: 'no_bridge_log' }）：基礎 0，大於 0 就是「用這件終端查東西，橋上不留紀錄」。現在還沒有功能會留下查詢的紀錄，先定義好數值，等讀它的功能接上
    k.stats.defineStat({ id: 'no_bridge_log', owner: OWNER, name: '不留橋的紀錄', base: () => 0, min: 0, max: 1 })
    k.stats.defineStat({ id: LOAD_STAT, owner: OWNER, name: '身上的重量', base: (state, actor) => carryLoadOf(k, state, actor) })
    // 負重的級數（0em）：基礎 0，零件的 carry 經被動效果加上來；可以是負的（夾在 −10～10），carry_cap 的基礎讀它
    k.stats.defineStat({ id: LEVEL_STAT, owner: OWNER, name: '負重的級數', base: () => 0, min: -10, max: 10 })
    k.stats.defineStat({ id: CAP_STAT, owner: OWNER, name: '負重的上限', base: (state, actor) => carryCapBase(k, state, actor) })
    // 來源 gear：超重的迴避、潛行、換位，加上身上穿著、帶著與戴著的東西的 effects（passive.ts）
    k.passives.register(OWNER, 'gear', (state, actor) => [...weightPassives(k, state, actor), ...wornPassives(k, state, actor)], '裝備')
    k.conditions.register<ExposureCondition>({
      kind: 'exposure', owner: OWNER,
      validate(raw) {
        const p: string[] = []
        if (raw.min === undefined && raw.max === undefined) p.push('min 與 max 至少要寫一個')
        for (const f of ['min', 'max'] as const) if (raw[f] !== undefined && !level(raw[f])) p.push(`${f} 要是 0～3 的整數`)
        if (level(raw.min) && level(raw.max) && (raw.min as number) > (raw.max as number)) p.push('min 不能大於 max')
        return p
      },
      test(c, { state, actor, stats }: ConditionCtx) {
        const id = actor ?? state.pc
        if (!id || !state.actors[id]) return false
        const v = stats.stat(state, id, 'exposure')
        return (c.min === undefined || v >= c.min) && (c.max === undefined || v <= c.max)
      },
    })
    k.conditions.register<StyleCondition>({
      kind: 'style', owner: OWNER,
      validate(raw) {
        const p: string[] = []
        if (typeof raw.tag !== 'string' || !raw.tag.trim()) p.push('要有 tag（風格標籤）')
        if (raw.min !== undefined && !(isSafeInt(raw.min) && raw.min >= 1)) p.push('min 要是 1 以上的整數')
        return p
      },
      test(c, { state, actor }: ConditionCtx) {
        const id = actor ?? state.pc
        if (!id || !state.actors[id]) return false
        return styleTagValue(k, state, id, c.tag) >= (c.min ?? 1)
      },
      // 名字查風格表（核心的規則表 style_tag；M7-small-7），查不到用通用句，不露標籤 id（M6 收尾修正批・乙 10）
      describe(c) {
        const name = styleName(k.content, c.tag)
        return name ? `要有「${name}」的打扮` : '要有合適風格的打扮'
      },
      // 寫到的風格：核心的載入檢查對風格表（M7-small-7）
      styles: (raw) => (typeof raw.tag === 'string' ? [raw.tag] : []),
    })
    // 背包裡有服裝（M7-skill-mech-a）：換成你喜歡的「背包裡任何一件服裝」、變身「帶著魔法少女的服裝」
    k.conditions.register<Condition & { style?: string; min?: number }>({
      kind: 'has_outfit', owner: OWNER,
      validate: (raw) => outfitProblems(raw),
      test: (c, { state }: ConditionCtx) => outfitCount(k, state, c.style) >= (c.min ?? 1),
      describe(c) {
        const name = c.style === undefined ? null : styleName(k.content, c.style)
        return c.style === undefined ? '背包裡要有一件服裝' : name ? `要帶著「${name}」風格的服裝` : '要帶著那個風格的服裝'
      },
      styles: (raw) => (typeof raw.style === 'string' ? [raw.style] : []),
    })
    installBattle(k)
    // 戴著的飾品與背包裡的工具的戰鬥動作（item.battle_use；0km-W12）
    installBattleUse(k)
    // 成人場景（0kn-S3）：戴著的飾品的 scene_passive 與 part_sense（掛點 scene.passives、scene.body 由 features/scene 宣告，這裡只認名字）
    installScene(k, OWNER)
    // 建角的第 9 步（M4-creation-body）：物品與武器、護甲的設計圖（掛點 creation.step 由 features/creation 宣告，這裡只認名字）
    ;(k.hooks.on.bind(k.hooks) as unknown as AnyHook)('creation.step', OWNER, ((p: Parameters<typeof answerCreation>[1]) => answerCreation(k, p)) as never)
    // 建角的目錄（物品與武器、護甲）與外觀（穿著的風格）：features/creation 宣告掛點，這裡只認名字（M4 收尾修正批）
    ;(k.hooks.on.bind(k.hooks) as unknown as AnyHook)('creation.catalog', OWNER, ((p: Parameters<typeof catalogAnswer>[1]) => catalogAnswer(k, p)) as never)
    ;(k.hooks.on.bind(k.hooks) as unknown as AnyHook)('creation.look', OWNER, ((p: Parameters<typeof lookAnswer>[1]) => lookAnswer(k, p)) as never)
    // 生圖的人物資料（M7-image-subjects）：身上穿著的每一件一條
    k.hooks.on('image.subject', SUBJECT_FROM, ({ state, subject }) => answerSubject(k, state, subject))
    // 掃橋（EQUIPMENT 6.3 節）：身上攜帶格裡這一級掃得到的武器（掛點 scan.carried 由 security 宣告；兩邊不互相 import）
    k.hooks.on('scan.carried', OWNER, ({ state, actor, strength }) => {
      const out: Array<{ item: string; name: string; legal: string; uid: string }> = []
      for (const uid of scanFinds(k, state, actor, strength)) {
        const stack = stackOf(state, uid)
        const bp = blueprintOf(k, stack)
        if (stack && bp) out.push({ item: stack.id, name: bp.name, legal: bp.legal, uid })
      }
      return out.length > 0 ? out : undefined
    })
  },

  // 服裝物品穿不上（M7-small-16）：沒寫 covers、也不是戴在飾品格的（標籤 acc:leg、acc:neck）。只警告：東西照樣能買、能帶，只是 equip 擋下
  warnings: (k) => [
    ...dressWarnings(k),
    ...k.content.list<ItemEntry>('item').filter((e) => itemIsClothing(e) && !(Array.isArray(e.covers) && e.covers.length > 0) && !clothingOnAccessorySlot(e)).map((e) => `item/${e.id}：服裝沒寫 covers（穿在哪幾個穿著格），也不是戴在飾品格的（標籤 acc:leg、acc:neck），穿不上`),
  ],

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    const colorProblems = (at: string, e: Rec): void => {
      for (const f of ['primary_color', 'secondary_color']) if (e[f] !== undefined && !isColor(e[f])) problems.push(`${at}：${f} 要是色票的 id（dye_ 開頭）或 #RRGGBB`)
    }
    for (const e of k.content.list<ContentEntry & Rec>('blueprint')) {
      const at = `blueprint/${e.id}`
      if (e.style !== undefined && styleSpec(e.style) === null) problems.push(`${at}：style 要是 { tag, value } 或 "from_skin"`)
      if (e.exposure !== undefined && exposureSpec(e.exposure) === null) problems.push(`${at}：exposure 要是 0～3 的整數或 "from_skin"`)
      if (e.long !== undefined && typeof e.long !== 'boolean') problems.push(`${at}：long 要是 true 或 false`)
      colorProblems(at, e)
    }
    for (const e of k.content.list<ContentEntry & Rec>('part')) {
      if (e.style_tag !== undefined && !(typeof e.style_tag === 'string' && e.style_tag.trim())) problems.push(`part/${e.id}：style_tag 要是風格標籤（字串）`)
    }
    for (const e of k.content.list<ContentEntry & Rec>('item')) {
      if (e.style !== undefined && (styleSpec(e.style) === null || e.style === 'from_skin')) problems.push(`item/${e.id}：style 要是 { tag, value }`)
      // 服裝物品的小屬性（M7-small-18；dev/adr/0073）：藏匿量 conceal（服裝與飾品）、護甲 armor、透明外套 see_through（只有服裝）
      if (e.conceal !== undefined && !(isSafeInt(e.conceal) && e.conceal >= 0)) problems.push(`item/${e.id}：conceal（藏匿量）要是 0 以上的整數`)
      if (e.conceal !== undefined && !(e.category === 'clothing' || e.category === 'accessory')) problems.push(`item/${e.id}：conceal 只有服裝（category: clothing）與飾品能寫`)
      if (e.armor !== undefined && !(isSafeInt(e.armor) && e.armor >= 0)) problems.push(`item/${e.id}：armor（護甲）要是 0 以上的整數`)
      if (e.see_through !== undefined && typeof e.see_through !== 'boolean') problems.push(`item/${e.id}：see_through 要是 true 或 false`)
      // 飾品的曝露度 acc_exposure（0～3；0km-W14）與期限 expires_days（只有飾品）
      if (e.acc_exposure !== undefined && !(isSafeInt(e.acc_exposure) && e.acc_exposure >= 0 && e.acc_exposure <= 3)) problems.push(`item/${e.id}：acc_exposure（飾品的曝露度）要是 0～3 的整數`)
      if (e.acc_exposure !== undefined && e.category !== 'accessory') problems.push(`item/${e.id}：acc_exposure 只有飾品（category: accessory）能寫（服裝寫 exposure）`)
      problems.push(...expiresProblems(e as unknown as ItemEntry).map((m) => `item/${e.id}：${m}`))
      if ((e.armor !== undefined || e.see_through !== undefined) && e.category !== 'clothing') problems.push(`item/${e.id}：armor、see_through 只有服裝（category: clothing）能寫`)
      // 飾品的 effects 是來源 gear 的被動效果：格式、條件、每回合回復只能寫戰鬥的修正
      if (e.effects !== undefined) problems.push(...passiveProblems(k, e.effects, 'effects', 'gear').map((m) => `item/${e.id}：${m}`))
      problems.push(...battleUseProblems(k, e as unknown as ItemEntry).map((m) => `item/${e.id}：${m}`))
    }
    if (k.content.hasKind('facility_type')) {
      for (const e of k.content.list<ContentEntry & Rec>('facility_type')) {
        if (e.dye !== undefined && !(e.dye === true || e.dye === false || isRecord(e.dye))) problems.push(`facility_type/${e.id}：dye 要是 true（店家代染）`)
      }
    }
    if (problems.length) throw new ContentError(problems)
  },
}
