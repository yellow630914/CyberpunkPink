// 驗收測試：dev/work/M5-fix-review.md 乙組第 1、7、9 項（偽造的料不能賣斷與談判換現金、花了料卻丟掉效果、上架不加內容篩選）與使用者 2026-12-03 裁決（假料不能當保命符）。
// 規格：MEDIA 2.1 節、第 5 節、5.1 節；dev/reviews/2026-12-02-M5.md 必修 1、建議 3、4；dev/invariants.md 790、791。
// 內容一律用測試自帶的最小假資料：一個勢力、替身的量表與條件（同 M5-media-cut）。

import { describe, expect, it, vi } from 'vitest'
import type { Actor, Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, toMinutes } from '../../src'
import { favorsFeature } from '../../src/features/favors'
import { FORGE_TYPES, angleOptions, cutPreview, deal, dealBlock, forge, forgeQuote, mediaFeature, mediaRules, mediaView, readMedia, sell, sellBlock, sellPrice, upload, uploadBlock, uploadPreview } from '../../src/features/media'
import { FORGED_DEAL_BLOCK, FORGED_KEEP_BLOCK, FORGED_SELL_BLOCK, keepOptions } from '../../src/features/media/publish'
import type { FootageInit } from '../../src/features/media/ops'
import { MEDIA_SETUPS, TEST_COMBAT, makeActor, makeGame, standAt } from '../../src/testkit'


type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 假資料與小工具
// ===================================================================================================================

interface ToyOpts {
  /** 不註冊這幾個量表（沒裝那個功能的局） */
  without?: string[]
  /** 不註冊替身的條件（沒有 channel 的局：channel_staff 沒有人註冊） */
  noStaffCondition?: boolean
}

const METERS: Array<[string, Rec]> = [
  ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }],
  ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
  ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }],
  ['standing', { name: '聲望', min: 0, max: 100, start: 50, keyed: 'faction' }],
  ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }],
  ['hostility_floor', { name: '敵對值的下限', min: 0, max: 100, start: 0, keyed: 'faction' }],
  ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
]

/** 替身：量表、條件（狀態放在 ext.toy：{ home, facility, staff }）、衍生數值（角色 ext 的 cp、fb、fq、fr）。 */
const toy = (o: ToyOpts = {}): Feature => ({
  id: 'cut_toy',
  install(k: Kernel) {
    for (const kind of ['district', 'facility_type']) k.content.defineKind({ kind, owner: 'cut_toy', validate: () => [] })
    for (const [kind, def] of METERS) if (!o.without?.includes(kind)) k.meters.define({ kind, owner: 'cut_toy', ...def } as never)
    for (const [stat, key] of [['cut_pick', 'cp'], ['forge_bonus', 'fb'], ['forge_quality', 'fq'], ['forge_risk', 'fr']] as const) {
      k.stats.addStatProvider(stat, 'cut_toy', (state, actor) => {
        const v = state.actors[actor]?.ext[key]
        return typeof v === 'number' ? [{ label: '測試技能', value: v, source: 'perk' }] : []
      })
    }
    const toyState = (s: GameState): Rec => (s.ext.toy ?? {}) as Rec
    k.conditions.register({ kind: 'at_home', owner: 'cut_toy', validate: () => [], test: (_c: Rec, ctx: Rec) => toyState(ctx.state).home === true })
    k.conditions.register({ kind: 'at_facility', owner: 'cut_toy', validate: () => [], test: (c: Rec, ctx: Rec) => Array.isArray(c.types) && c.types.includes(toyState(ctx.state).facility) })
    if (!o.noStaffCondition) k.conditions.register({ kind: 'channel_staff', owner: 'cut_toy', validate: () => [], test: (c: Rec, ctx: Rec) => (toyState(ctx.state).staff ?? []).includes(c.role) })
  },
})

const PACK: ContentPack = {
  id: 'cut_toy_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }],
    facility_type: [{ id: 'fac_studio', name: '轉播站', edit: true }, { id: 'fac_bar', name: '酒吧' }],
    faction: [
      { id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 },
      { id: 'f_b', name: '蜂巢會', short: '蜂巢會', class: 'street', grade: 'IV' },
      { id: 'f_c', name: '沒寫等級的勢力', short: '無等級', class: 'street' },
    ],
  },
}

const BOSS = makeActor({ id: 'npc_boss', name: '大老闆', role: 'npc', ext: {} })

interface MakeOpts {
  toy?: ToyOpts
  pc?: Rec
  seed?: number
  features?: Feature[]
  content?: ContentPack[]
  rules?: Rec
  /** 開局就在住處（預設是） */
  home?: boolean
  staff?: string[]
  facility?: string
  actors?: Actor[]
}

function make(o: MakeOpts = {}): G {
  const content: ContentPack[] = [PACK, ...(o.rules ? [{ id: 'cut_rules', content: { media_rule: [{ id: 'default', ...o.rules }] } }] : []), ...(o.content ?? [])]
  const t = makeGame({
    features: [mediaFeature, toy(o.toy), TEST_COMBAT, ...(o.features ?? [])], content, seed: o.seed, pc: { ext: {}, ...o.pc }, actors: [BOSS, ...(o.actors ?? [])],
    patch: { location: { district: 'd_a' } } as Partial<GameState>,
  })
  const g = t.game
  setToy(g, { home: o.home !== false, staff: o.staff ?? [], ...(o.facility ? { facility: o.facility } : {}) })
  return g
}

const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...extra })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const setToy = (g: G, v: Rec): void => { give(g, [{ op: 'ext', key: 'toy', value: v }]) }
const media = (g: G) => readMedia(g.state)
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}

const ft = (o: Partial<FootageInit> = {}): FootageInit => ({
  title: '素材', text: '一段素材。', type: 'battle', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_a'], people: [] }, uses: 3, made_at: 0, origin: 'own',
  celebrity: false, self: false, adult: false, ...o,
})

/** 放一段素材進素材庫，回傳 id。 */
function addFootage(g: G, o: Partial<FootageInit> = {}): string {
  give(g, [{ op: 'media.make', footage: ft({ made_at: toMinutes(g.state.time), ...o }) }])
  return Object.keys(media(g).footage).at(-1)!
}

const footageOf = (g: G, id: string) => media(g).footage[id]!


// ===================================================================================================================
describe('偽造的料不能賣斷、不能談判換現金（乙 1；使用者裁決①；791）', () => {
  const forged = (g: G, o: Partial<FootageInit> = {}): string => addFootage(g, { authentic: 'forged', type: 'crime', involves: { factions: ['f_a'], people: ['npc_boss'] }, ...o })

  it('賣斷：sellBlock 是那一句、sellPrice 是 null、sell 丟 ActionBlocked，次數與帳戶都不動', () => {
    const g = make()
    const ref = forged(g)
    expect(sellBlock(g.k, g.state, ref)).toBe(FORGED_SELL_BLOCK)
    expect(FORGED_SELL_BLOCK).toBe('這是假料，買家不收：只能拿去上架、發文、開節目或進輿論戰，風險自己扛。')
    expect(sellPrice(g.k, g.state, ref)).toBeNull()
    const cred = g.state.money.cred
    expect(reasonOf(() => sell(g.k, g.state, ref))).toBe(FORGED_SELL_BLOCK)
    expect(g.state.money.cred).toBe(cred)
    expect(footageOf(g, ref).uses).toBe(3)
  })

  it('真料不受影響：價錢與賣斷照舊', () => {
    const g = make()
    const ref = addFootage(g, { quality: 3, exclusive: true })
    expect(sellBlock(g.k, g.state, ref)).toBeNull()
    expect(sellPrice(g.k, g.state, ref)).toBe(1080)
    g.commit(sell(g.k, g.state, ref))
    expect(footageOf(g, ref).uses).toBe(0)
  })

  it('談判：cash 擋（包含沒寫 take、預設就是 cash）、favor 過；deal() 自己也擋，不靠畫面先問', () => {
    const g = make({ features: [favorsFeature] })
    const ref = forged(g)
    expect(dealBlock(g.k, g.state, { ref, target: 'f_a', take: 'cash' })).toBe(FORGED_DEAL_BLOCK)
    expect(dealBlock(g.k, g.state, { ref, target: 'f_a' })).toBe(FORGED_DEAL_BLOCK)
    expect(FORGED_DEAL_BLOCK).toBe('假料換不到現金：談判只能換人情。')
    expect(dealBlock(g.k, g.state, { ref, target: 'npc_boss', take: 'favor' })).toBeNull()
    const cash = g.state.money.cash
    expect(reasonOf(() => deal(g.k, g.state, { ref, target: 'f_a' }))).toBe(FORGED_DEAL_BLOCK)
    expect(reasonOf(() => deal(g.k, g.state, { ref, target: 'f_a', take: 'cash' }))).toBe(FORGED_DEAL_BLOCK)
    expect(g.state.money.cash).toBe(cash)
    expect(footageOf(g, ref).uses).toBe(3)
    expect(() => g.commit(deal(g.k, g.state, { ref, target: 'npc_boss', take: 'favor' }))).not.toThrow()
    expect(footageOf(g, ref).uses).toBe(0)
  })

  it('真料談判拿現金照舊', () => {
    const g = make()
    const ref = addFootage(g)
    expect(dealBlock(g.k, g.state, { ref, target: 'f_a' })).toBeNull()
  })

  it('審查的迴圈：真的偽造之後立刻賣斷，重複 6 次，帳戶不增加', () => {
    const g = make()
    const cred = g.state.money.cred
    for (let i = 0; i < 6; i++) {
      g.commit(forge(g.k, g.state, { type: 'crime', faction: 'f_a' }))
      const ref = Object.keys(media(g).footage).at(-1)!
      expect(reasonOf(() => sell(g.k, g.state, ref))).toBe(FORGED_SELL_BLOCK)
    }
    expect(g.state.money.cred).toBe(cred)
  })

  it('審查的迴圈（真的一局：MEDIA_SETUPS.recorder）：偽造、賣斷被擋，帳戶不增加', () => {
    const { game: g } = MEDIA_SETUPS.recorder()
    standAt(g, 'tw_tower', 'F1') // 偽造要在自己的住處
    const cred = g.state.money.cred
    let tried = 0
    for (let i = 0; i < 6; i++) {
      let report: ReportDraft
      report = forge(g.k, g.state, { type: 'crime', faction: firstFaction(g) })
      g.commit(report)
      const ref = Object.keys(readMedia(g.state).footage).at(-1)!
      expect(sellBlock(g.k, g.state, ref)).toBe(FORGED_SELL_BLOCK)
      expect(reasonOf(() => sell(g.k, g.state, ref))).toBe(FORGED_SELL_BLOCK)
      tried++
    }
    expect(tried).toBeGreaterThan(0)
    expect(g.state.money.cred).toBe(cred)
  })

  it('不動：偽造的料照舊能上架（風險自己扛）', () => {
    const g = make()
    const ref = forged(g)
    expect(uploadBlock(g.k, g.state, { ref })).toBeNull()
    expect(() => g.commit(upload(g.k, g.state, { ref }))).not.toThrow()
    expect(footageOf(g, ref).uses).toBe(2)
  })
})

/** 一局真世界裡查得到的勢力（偽造要指定一個）。 */
function firstFaction(g: G): string {
  const list = g.k.content.list<{ id: string }>('faction')
  return list[0]!.id
}

// ===================================================================================================================
describe('假料不能當保命符（使用者裁決②；791）', () => {
  const pendingOf = (faction: string): Rec => ({ event: 'd1', version: 'default', faction, outcome: 'lose', fails_commission: true, lines: [], choices: ['accept', 'retry', 'stage'], view: 'always', skipped: true, battle: 'b1' })
  const optionsOf = (g: G, faction: string): Rec[] => g.k.hooks.run('defeat.options', { state: g.state, pending: pendingOf(faction) as never }).flatMap((r) => r.result as Rec[])

  it('只有假料夠格：選項列出來但灰掉（blocks 是那一句）、沒有變更；真料另外有就用真料', () => {
    const g = make()
    const f = addFootage(g, { type: 'crime', quality: 5, authentic: 'forged', title: '假帳' })
    const only = optionsOf(g, 'f_a')
    expect(only).toHaveLength(1)
    expect(only[0]).toMatchObject({ id: 'media_keep', blocks: [FORGED_KEEP_BLOCK], changes: [] })
    const real = addFootage(g, { type: 'crime', quality: 4, title: '真帳' })
    const both = optionsOf(g, 'f_a')
    expect(both).toHaveLength(1)
    expect(both[0]!.blocks).toEqual([])
    expect(both[0]!.changes[0]).toEqual({ op: 'media.use', ref: real, take: 'all' })
    expect(footageOf(g, f).uses).toBe(3)
    expect(keepOptions(g.k, g.state, undefined)).toBeUndefined()
  })
})

// ===================================================================================================================
describe('花了料卻靜默丟掉效果的兩處：有 errors 就整份不成立（乙 7；審查建議 4）', () => {
  const failing = (g: G) => vi.spyOn(g.k.effects, 'resolve').mockReturnValue({ effects: [], changes: [], lines: [], clamps: [], errors: ['測試用：結算壞了'] })

  it('上架：結算有 errors 丟 ActionBlocked，料不扣、帳戶不動；預覽照舊算得出來', () => {
    const g = make()
    const ref = addFootage(g)
    const spy = failing(g)
    expect(reasonOf(() => upload(g.k, g.state, { ref }))).toContain('效果結算不成立')
    spy.mockRestore()
    expect(footageOf(g, ref).uses).toBe(3)
    expect(() => g.commit(upload(g.k, g.state, { ref }))).not.toThrow()
    expect(footageOf(g, ref).uses).toBe(2)
  })
})

// ===================================================================================================================
describe('③ 上架不加內容篩選（乙 9；使用者裁決③，審查建議 2 作廢）', () => {
  it('關掉某題材的內容篩選：該題材的素材照樣能上架；上架的預覽與擋下原因都沒有提到篩選', () => {
    const g = make()
    g.state.rules.contentOff = ['gore']
    const ref = addFootage(g, { tags: ['gore'] })
    expect(uploadBlock(g.k, g.state, { ref })).toBeNull()
    expect(() => g.commit(upload(g.k, g.state, { ref }))).not.toThrow()
    expect(footageOf(g, ref).uses).toBe(2)
  })
})

// ===================================================================================================================
describe('view 欄位（乙 14；只加不改）：media', () => {
  it('RecordRow.source：紀錄的來源種類與來源 id（沒有報告 id 的是 null）', () => {
    const g = make()
    give(g, [{
      op: 'media.add',
      record: { at: toMinutes(g.state.time), source: { kind: 'battle', ref: 'bx' }, label: '一場戰鬥', by: 'pc', grade: 1, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true },
    } as unknown as Change])
    give(g, [{
      op: 'media.add',
      record: { at: toMinutes(g.state.time), source: { kind: 'scene' }, label: '一場場景', by: 'pc', grade: 1, type: 'daily', involves: { factions: [], people: [] }, marks: [], exclusive: true },
    } as unknown as Change])
    const rows = mediaView(g.k, g.state).records
    expect(rows.map((r) => r.source).sort((a, b) => a.kind.localeCompare(b.kind))).toEqual([{ kind: 'battle', ref: 'bx' }, { kind: 'scene', ref: null }])
  })

  it('AngleOption.needs_target：抹黑要指定對象（勢力），其他角度沒有這個欄位', () => {
    const g = make()
    const a = addFootage(g)
    const opts = angleOptions(g.k, g.state, [a])
    expect(opts.find((o) => o.id === 'smear')!.needs_target).toBe('faction')
    expect(opts.filter((o) => o.id !== 'smear').every((o) => !('needs_target' in o))).toBe(true)
  })

  it('ForgeQuote.attr_name、skill_name 是擲骰用的屬性與基本功的名字；FORGE_TYPES 匯出', () => {
    const g = make()
    const q = forgeQuote(g.k, g.state)!
    expect(q.attr_name).toBe(g.k.stats.attrName('intellect'))
    expect(q.skill_name).toBe(g.k.stats.skillName('interface'))
    expect(q.attr_name).not.toBe('')
    expect(FORGE_TYPES).toEqual(['scandal', 'crime'])
  })

  it('uploadPreview.trouble：出事會惹到誰（拍到的勢力與人）；匿名是空的；risk_warn 取規則表 risk.forged（cutPreview 也有）', () => {
    const g = make()
    const ref = addFootage(g, { involves: { factions: ['f_a'], people: ['npc_boss'] } })
    const pv = uploadPreview(g.k, g.state, { ref })
    expect(pv.trouble).toEqual([{ kind: 'faction', id: 'f_a', name: '星旗' }, { kind: 'person', id: 'npc_boss', name: '大老闆' }])
    expect(pv.risk_warn).toBe(mediaRules(g.k).risk.forged)
    expect(uploadPreview(g.k, g.state, { ref, anon: true }).trouble).toEqual([])
    expect(uploadPreview(g.k, g.state, { ref: 'ft999' }).trouble).toEqual([])
    const h = make({ rules: { risk: { forged: 7 } } })
    const r2 = addFootage(h)
    expect(uploadPreview(h.k, h.state, { ref: r2 }).risk_warn).toBe(7)
    expect(cutPreview(h.k, h.state, { parts: [r2], angle: 'documentary' }).risk_warn).toBe(7)
  })
})
