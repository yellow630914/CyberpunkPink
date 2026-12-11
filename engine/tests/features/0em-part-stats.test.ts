// 0em（dev/work/0em-part-stats.md；dev/adr/0114；不變式 3118（A）～E）：零件的數值鍵（check_*、skill_*、tolerance、sensitivity、load_max、sync_cap、echo_cap、
//   load_hurt_mult、carry、initiative、零件的 conceal、不是橋的 affinity）以前沒有人讀，數百件義肢、感測器、神經元等於擺設。
//   現在照核心的一張對照表（core/rules/partStats.ts）換成被動效果：義體（來源 cyber）與穿著的護甲、攜帶格的武器（來源 gear）都交同一份。
// 規格：ITEMS 2.13 節（屬性的詞對 stats 的鍵）、2.5 節（致動器「用那條肢體的體格類檢定」：一類一件）、2.12 節（隱匿 +1＝隱匿的檢定）；CRAFTING 5.2 節（親和＝相關基本功的檢定）；
//       EQUIPMENT 第 7 節（負重的級數）；CORE_RULES 第 5 節（同步上限不同來源可以疊，最高到全）。
// 用正式包（engine/packs/base/pack.json 疊在規則包上），建角照玩家的方式；之後的義體用內建來源的效果 cyber_install 裝上，裝備用效果 item 拿到再穿上。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { GameState } from '../../src'
import { Game, PART_SKILL_PREFIX, PART_STAT_KEYS, PART_STAT_UNREAD, syncCapOf, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { cyberOf, cyberView } from '../../src/features/cyberware'
import { CAP_STAT, LEVEL_STAT, equip, unequip } from '../../src/features/gear'
import { applyEffects } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

/** 建角草稿：出身的建議組合（裝備、橋），不買義體。 */
function draft(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = C.origin!.find((x) => x.id === origin)!
  const favor = o.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    gear: o.suggested.gear, bridge: o.suggested.bridge, cyber: [],
  } as CreationDraft
}

const started = (origin = 'hive'): Game => {
  const g = newFormal()
  g.newGame({ seed: 7, setup: (st, k) => buildCreationReport(k, st, draft(g, origin)) })
  return g
}

const install = (g: Game, effect: Rec): void => expect(applyEffects(g, [{ kind: 'cyber_install', ...effect }]).errors).toEqual([])
const stat = (g: Game, id: string, state: GameState = g.state): number => g.k.stats.stat(state, 'pc', id)
const sum = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)
/** 某一個檢定從某一個來源拿到的加減（只看 cyber 或 gear，不混進屬性、基本功、藥）。 */
const checkFrom = (g: Game, source: 'cyber' | 'gear', ctx: { skill?: string; attr?: (typeof ATTRS)[number]; tags?: string[] }, state: GameState = g.state) =>
  g.k.passives.checkParts(state, 'pc', { tags: [], ...ctx }).filter((p) => p.source === source)
const modFrom = (g: Game, source: 'cyber' | 'gear', kind: string, state: GameState = g.state) => g.k.passives.modParts(state, 'pc', kind).filter((p) => p.source === source)

/** 拿到一件原廠組合的成品（和建角第 9 步、店家放進背包的一樣：變更 item 帶 uid 與零件），回它的 uid。 */
function give(g: Game, id: string): string {
  const bp = C.blueprint!.find((b) => b.id === id)!
  const uid = `t0em_${id}`
  const change = { op: 'item', id, qty: 1, data: { uid, parts: structuredClone(bp.stock ?? {}), state: 'new' } }
  g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes: [change], outcome: { result: 'ok', summary: '測試：拿到一件。' } } as never)
  return uid
}
const wear = (g: Game, uid: string, slot?: string): void => { g.commit(equip(g.k, g.state, 'pc', uid, slot)) }

/** 改一份狀態裡的某一件義體（休養中、壞了、換橋）。 */
function editPiece(g: Game, bp: string, fn: (p: Rec) => void): GameState {
  const st = structuredClone(g.state)
  const piece = (st.actors.pc!.ext.cyber as { pieces: Rec[] }).pieces.find((p) => p.bp === bp)!
  fn(piece)
  return st
}
/** 換一座橋（不走手術：直接改狀態，零件用原廠組合）。 */
const withBridge = (g: Game, bp: string): GameState =>
  editPiece(g, cyberOf(g.state, 'pc').find((p) => p.slot === 'bridge')!.bp, (p) => { p.bp = bp; delete p.parts })

/** 零件的 stats 與 drawback 裡，這張表以外、有別的功能讀的鍵（gear 組武器與算護甲、重量、外觀；cyberware 的沉溺成本；核心的防掃描）。 */
const READ_ELSEWHERE = ['armor', 'damage', 'damage_dice', 'pierce', 'accuracy', 'hit', 'range_far', 'cover_mult', 'mag', 'suppress_dc', 'weight', 'style', 'exposure', 'scan_block', 'sink']

describe('0em 盤點：正式包零件的每一個數值鍵都有人讀，或明列為沒有機制', () => {
  it('stats 與 drawback 的鍵：在核心的表裡、是 skill_<基本功>、有別的功能讀、或在 PART_STAT_UNREAD', () => {
    const skills = new Set((RULES_PACK.content as Record<string, Rec[]>).skill!.map((s) => s.id))
    const keys = new Set<string>()
    for (const p of C.part!) for (const f of ['stats', 'drawback']) for (const key of Object.keys(p[f] ?? {})) keys.add(key)
    const loose: string[] = []
    for (const key of keys) {
      if (PART_STAT_KEYS.includes(key) || READ_ELSEWHERE.includes(key) || PART_STAT_UNREAD.includes(key)) continue
      if (key.startsWith(PART_SKILL_PREFIX) && skills.has(key.slice(PART_SKILL_PREFIX.length))) continue
      loose.push(key)
    }
    expect(loose).toEqual([])
    // 沒有機制的鍵真的出現在正式包裡（清單不是過期的）
    for (const key of PART_STAT_UNREAD) expect(keys.has(key), key).toBe(true)
  })
})

describe('不變式 3118（A）：義體的數值鍵換成被動效果（來源 cyber）', () => {
  it('M3 義臂（右臂）：體格類檢定 +4、耐受 +20、敏感度 −15；感載上限跟著耐受漲（20＋耐受÷2…）', () => {
    const g = started()
    const before = { tol: stat(g, 'bridge_tolerance'), sen: stat(g, 'bridge_sensitivity'), cap: stat(g, 'load_cap') }
    expect(checkFrom(g, 'cyber', { skill: 'brawl', attr: 'body' })).toEqual([])
    install(g, { blueprint: 'cyb_m3_prosthetic_arm', side: 'r' })
    expect(checkFrom(g, 'cyber', { skill: 'brawl', attr: 'body' })).toEqual([{ label: 'M3 義臂', value: 4, source: 'cyber' }])
    // 用體格的豁免（沒有基本功）也算；不用體格的不算
    expect(sum(checkFrom(g, 'cyber', { attr: 'body' }))).toBe(4)
    expect(checkFrom(g, 'cyber', { skill: 'firearms', attr: 'reflex' })).toEqual([])
    expect(stat(g, 'bridge_tolerance') - before.tol).toBe(20)
    expect(stat(g, 'bridge_sensitivity') - before.sen).toBe(-15)
    expect(stat(g, 'load_cap') - before.cap).toBe(10)
  })

  it('兩隻 M3 義臂：體格類檢定只算一件（+4，不是 +8）；耐受、敏感度逐件相加', () => {
    const g = started()
    const before = { tol: stat(g, 'bridge_tolerance'), sen: stat(g, 'bridge_sensitivity') }
    install(g, { blueprint: 'cyb_m3_prosthetic_arm', side: 'r' })
    install(g, { blueprint: 'cyb_m3_prosthetic_arm', side: 'l' })
    expect(cyberOf(g.state, 'pc').filter((p) => p.bp === 'cyb_m3_prosthetic_arm').map((p) => p.slot).sort()).toEqual(['arm_l', 'arm_r'])
    expect(sum(checkFrom(g, 'cyber', { skill: 'brawl', attr: 'body' }))).toBe(4)
    expect(stat(g, 'bridge_tolerance') - before.tol).toBe(40)
    expect(stat(g, 'bridge_sensitivity')).toBe(Math.max(0, before.sen - 30))
  })

  it('感知類（標準義眼-300）：調查、街頭直覺、帶 perception 標籤的檢定 +2；別的不算', () => {
    const g = started()
    install(g, { blueprint: 'cyb_standard_eye_300' })
    expect(sum(checkFrom(g, 'cyber', { skill: 'investigate', attr: 'intellect' }))).toBe(2)
    expect(sum(checkFrom(g, 'cyber', { skill: 'streetwise', attr: 'intellect' }))).toBe(2)
    expect(sum(checkFrom(g, 'cyber', { skill: 'athletics', attr: 'body', tags: ['perception'] }))).toBe(2)
    expect(checkFrom(g, 'cyber', { skill: 'negotiate', attr: 'charm' })).toEqual([])
  })

  it('不是橋的親和與先攻（月見・三分咲，耳喉）：先攻 +3、現實→槍械 +1、社交→交涉 +1；敏感度 +5', () => {
    const g = started()
    const sen = stat(g, 'bridge_sensitivity')
    install(g, { blueprint: 'cyb_moon_viewing_s3' })
    expect(sum(modFrom(g, 'cyber', 'initiative'))).toBe(3)
    expect(sum(checkFrom(g, 'cyber', { skill: 'firearms', attr: 'reflex' }))).toBe(1)
    // 0ib：設計圖本身的「情緒外洩」（誘惑與表演 +1、交涉 −1）也算進來：零件的交涉 +1 被抵銷、誘惑 1＋1
    expect(sum(checkFrom(g, 'cyber', { skill: 'negotiate', attr: 'charm' }))).toBe(0)
    expect(sum(checkFrom(g, 'cyber', { skill: 'seduce', attr: 'charm' }))).toBe(2)
    expect(stat(g, 'bridge_sensitivity') - sen).toBe(5)
  })

  it('負重 +1 級（M2 義腿）：負重的級數 1，負重上限 + gear_rule.carry_per_level（2）', () => {
    const g = started()
    const cap = stat(g, CAP_STAT)
    expect(stat(g, LEVEL_STAT)).toBe(0)
    install(g, { blueprint: 'cyb_m2_prosthetic_leg', side: 'l' })
    expect(stat(g, LEVEL_STAT)).toBe(1)
    expect(stat(g, CAP_STAT) - cap).toBe(2)
  })

  it('感載的受傷倍率 +10%（甲殼背甲・芽）：戰鬥修正 load_taken_pct +10；承受層數 +1（M4 重裝皮下）', () => {
    const g = started()
    install(g, { blueprint: 'cyb_shell_backplate_sprout' })
    expect(sum(modFrom(g, 'cyber', 'load_taken_pct'))).toBe(10)
    const echo = stat(g, 'afterglow_cap')
    install(g, { blueprint: 'cyb_m4_heavy_subdermal' })
    expect(stat(g, 'afterglow_cap') - echo).toBe(1)
  })

  it('角色畫面的那一件列出換成的效果（cyberView 的 effects）', () => {
    const g = started()
    install(g, { blueprint: 'cyb_m3_prosthetic_arm', side: 'r' })
    const piece = cyberView(g.k, g.state, 'pc').parts.flatMap((p) => p.pieces).find((p) => p?.bp === 'cyb_m3_prosthetic_arm')!
    expect(piece.effects).toEqual(expect.arrayContaining([
      { check: { attrs: ['body'] }, amount: 4, best: 'part:check_body' },
      { stat: 'bridge_tolerance', amount: 20 },
      { stat: 'bridge_sensitivity', amount: -15 },
    ]))
  })
})

describe('不變式 3119（B）：橋那一件的數值鍵照換，親和是容量、不換成檢定', () => {
  it('星旗 野戰 M3 橋：耐受 +15、敏感度 −15（和蜂巢通用型比）；沒有從橋來的檢定加值', () => {
    const g = started()
    const st = withBridge(g, 'cyb_starbelle_field_m3')
    expect(stat(g, 'bridge_tolerance', st) - stat(g, 'bridge_tolerance')).toBe(15)
    expect(stat(g, 'bridge_sensitivity', st)).toBe(Math.max(0, stat(g, 'bridge_sensitivity') - 15))
    for (const skill of ['firearms', 'interface', 'negotiate', 'perform']) expect(checkFrom(g, 'cyber', { skill, attr: 'reflex' }, st)).toEqual([])
  })

  it('拼裝橋 再版：同步檔位上限 +1 級（sync_cap_bonus），核心的 syncCapOf 往上一檔', () => {
    const g = started()
    const st = withBridge(g, 'cyb_jury_bridge_v2')
    expect(stat(g, 'sync_cap_bonus', st) - stat(g, 'sync_cap_bonus')).toBe(1)
    const order = ['shallow', 'standard', 'deep', 'full']
    expect(order.indexOf(syncCapOf(g.k, st, 'pc'))).toBe(Math.min(3, order.indexOf(syncCapOf(g.k, g.state, 'pc')) + 1))
  })
})

describe('不變式 3120（C）：壞掉、休養中的義體不給', () => {
  it('M3 義臂 off（壞了）或 ready_at 在之後：體格類檢定、耐受都回到裝之前', () => {
    const g = started()
    const tol = stat(g, 'bridge_tolerance')
    install(g, { blueprint: 'cyb_m3_prosthetic_arm', side: 'r' })
    const now = toMinutes(g.state.time)
    for (const st of [editPiece(g, 'cyb_m3_prosthetic_arm', (p) => { p.off = { why: 'broken' } }), editPiece(g, 'cyb_m3_prosthetic_arm', (p) => { p.ready_at = now + 600 })]) {
      expect(checkFrom(g, 'cyber', { skill: 'brawl', attr: 'body' }, st)).toEqual([])
      expect(stat(g, 'bridge_tolerance', st)).toBe(tol)
    }
  })
})

describe('不變式 3121（D）：穿著的護甲與攜帶格的武器（來源 gear）', () => {
  it('企業套裝-200（出身企業的建議組合）：隱匿 +1；蜂巢的通用手槍框 初版（瓦楞板吱吱響）：隱匿 −1', () => {
    expect(checkFrom(started('corp'), 'gear', { skill: 'stealth', attr: 'reflex' })).toEqual([{ label: '企業套裝-200', value: 1, source: 'gear' }])
    expect(sum(checkFrom(started('hive'), 'gear', { skill: 'stealth', attr: 'reflex' }))).toBe(-1)
  })

  it('面具 再版（隱匿 +2）疊在企業套裝（+1）上：隱匿只算最高的一件（+2）；脫下面具回到 +1', () => {
    const g = started('corp')
    const uid = give(g, 'arm_mask_2')
    wear(g, uid)
    expect(sum(checkFrom(g, 'gear', { skill: 'stealth', attr: 'reflex' }))).toBe(2)
    g.commit(unequip(g.k, g.state, 'pc', uid))
    expect(sum(checkFrom(g, 'gear', { skill: 'stealth', attr: 'reflex' }))).toBe(1)
  })

  it('修女服・女僕長：社交親和 2 → 交涉、誘惑 +2', () => {
    const g = started('corp')
    wear(g, give(g, 'arm_nun_habit_3'))
    expect(sum(checkFrom(g, 'gear', { skill: 'negotiate', attr: 'charm' }))).toBe(2)
    expect(sum(checkFrom(g, 'gear', { skill: 'seduce', attr: 'charm' }))).toBe(2)
  })

  it('攜帶格的武器：甜夢・半糖（內海親和 2 → 介面 +2）、雪見・五分咲（先攻 +3）；只在背包裡不算', () => {
    const g = started('corp')
    const dream = give(g, 'wpn_sweet_dream_halfsugar')
    const snow = give(g, 'wpn_snow_viewing_s5')
    expect(checkFrom(g, 'gear', { skill: 'interface', attr: 'intellect' })).toEqual([])
    expect(modFrom(g, 'gear', 'initiative')).toEqual([])
    wear(g, dream)
    wear(g, snow)
    expect(sum(checkFrom(g, 'gear', { skill: 'interface', attr: 'intellect' }))).toBe(2)
    expect(sum(modFrom(g, 'gear', 'initiative'))).toBe(3)
  })
})

describe('不變式 3122（E）：同一類的檢定與先攻，義體與裝備加起來也只算最高的一件', () => {
  it('M3 義臂（體格類 +4）＋M7 動力甲（體格類 +4）：體格類檢定合計 +4', () => {
    const g = started('hive')
    install(g, { blueprint: 'cyb_m3_prosthetic_arm', side: 'r' })
    wear(g, give(g, 'arm_power_armor_4'))
    const all = g.k.passives.checkParts(g.state, 'pc', { skill: 'brawl', attr: 'body', tags: [] }).filter((p) => p.source === 'cyber' || p.source === 'gear')
    expect(sum(all)).toBe(4)
    expect(all).toHaveLength(1)
  })
})
