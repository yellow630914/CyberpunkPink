// M7-small-15：建角記下「前公司」與「出身的中間人」（條件 origin、屬性代號 $pc.corp 等）、訪客過夜的條件 home_visitor { overnight }。
// 規格：CHARACTER 第 2 節；DOC-Q2 Q-1 與總指揮審定；M7-small-14 Q4 與總指揮審定；DATA 1.3 節；dev/work/M7-small-15.md；dev/adr/0070；不變式 2676～2681。
// 內容與替身都是測試自帶的最小假資料：三個出身（企業、舊港、蜂巢）、兩家企業、兩位中間人；家的那一半沿用 M7-small-14 的小世界（一條街、一個兩級的住處）。

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Actor, Condition, ConditionCtx, ContentPack, Game, GameState, ReportDraft } from '../../src'
import { createKernel, effectCtx, fillPlaceholders, meterOf, toMinutes } from '../../src'
import { CORE_PACK } from '../../data'
import { PARAM_TABLES } from '../../data/schemas/params/index'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationFeature, originMarks, pcOriginMarks } from '../../src/features/creation'
import { chooseOption, roleAttrs, withRoleAttrs } from '../../src/features/director'
import { fixerFeature } from '../../src/features/fixer'
import { homeFeature, readHome, rentDraft, stayOverDraft } from '../../src/features/home'
import { billsFeature } from '../../src/features/bills'
import { restFeature } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, any>

// ===================================================================================================================
// 建角：前公司與出身的中間人
// ===================================================================================================================

/** 兩家企業、一個街頭勢力、三位具名 NPC、兩位中間人；三個出身（企業十二家選一的縮小版、舊港帶中間人、蜂巢不帶）。 */
const ORIGIN_PACK: ContentPack = {
  id: 'm7s15_origin',
  content: {
    faction: [
      { id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' },
      { id: 'starbelle', name: '星旗', short: '星旗', class: 'corp' },
    ],
    npc: [
      { id: 'npc_penny', name: '潘妮' },
      { id: 'npc_lian', name: '阿蓮' },
      { id: 'npc_lubo', name: '陸伯' },
    ],
    perk: [
      { id: 'origin_corp', name: '看得懂合約', category: 'origin', cost: 2, flaw: false, desc: '對企業的人，社交檢定 +2。' },
    ],
    origin: [
      {
        id: 'corp', name: '企業', line: '社宅出身，離開了公司', skill_bonus: { negotiate: 1 }, status: 'citizen', home: '蜂巢四號塔的單位',
        favor: { choose_one: ['hizakura', 'starbelle'], value: 25 }, perk: 'origin_corp', fixer: 'fx_alian', roster: ['npc_penny', 'npc_ray'],
      },
      {
        id: 'harbor', name: '舊港', line: '碼頭與黑市的人', skill_bonus: { stealth: 1 }, status: 'unregistered', home: '舊港的倉庫隔間',
        favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', fixer: 'fx_lubo', roster: ['npc_nana', 'npc_ray'],
      },
    ],
    fixer: [
      { id: 'fx_alian', name: '阿蓮', npc: 'npc_lian', district: 'hive', kinds: ['ct_x'], cut: 0.1 },
      { id: 'fx_lubo', name: '陸伯', npc: 'npc_lubo', district: 'oldport', kinds: ['ct_x'], cut: 0.1 },
    ],
  } as unknown as ContentPack['content'],
}

const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'corp', originChoice: { favor: 'hizakura' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, perform: 3, mechanics: 2, stealth: 2 },
  perks: [],
  ...over,
})

/** 還沒建角的一局（建角與中間人兩個功能；中間人的內容種類才有，$pc.fixer_npc 才查得到 npc）。 */
const mkCreate = (): Game => makeGame({ scenario: 'beforeCreation', features: [creationFeature, fixerFeature], content: [MINI_PACK, ORIGIN_PACK] }).game
/** 照草稿建好角的一局。 */
const created = (over: Partial<CreationDraft> = {}): Game => {
  const g = mkCreate()
  g.commit(buildCreationReport(g.k, g.state, draft(over)))
  return g
}
const ctxOf = (g: { k: Game['k']; state: GameState }, actor?: string): ConditionCtx => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor !== undefined ? { actor } : {}) } as ConditionCtx)
const test = (g: { k: Game['k']; state: GameState }, c: Rec, actor?: string): boolean => g.k.conditions.test(c as Condition, ctxOf(g, actor))
const originOf = (g: Game): Rec => g.state.actors[g.state.pc!]!.ext.origin as Rec

describe('不變式 2676：建角記下前公司——企業出身的 ext.origin.corp 是選的那一家，其他出身沒有', () => {
  it('企業出身：好感給哪一家，前公司就是哪一家（選另一家就是另一家）；origin { corp } 成立', () => {
    const a = created()
    expect(originOf(a)).toMatchObject({ id: 'corp', favor: 'hizakura', corp: 'hizakura' })
    expect(test(a, { kind: 'origin', corp: true })).toBe(true)
    expect(test(a, { kind: 'origin', corp: 'hizakura' })).toBe(true)
    expect(test(a, { kind: 'origin', corp: 'starbelle' })).toBe(false)
    expect(test(a, { kind: 'origin', id: 'corp', corp: 'hizakura' })).toBe(true)
    const b = created({ originChoice: { favor: 'starbelle' } })
    expect(originOf(b)).toMatchObject({ favor: 'starbelle', corp: 'starbelle' })
    expect(test(b, { kind: 'origin', corp: 'starbelle' })).toBe(true)
    expect(test(b, { kind: 'origin', corp: 'hizakura' })).toBe(false)
  })

  it('非企業出身（好感給的是街頭勢力）：沒有 corp，讀不到前公司', () => {
    for (const [origin, perks] of [['hive', []], ['harbor', []]] as Array<[string, string[]]>) {
      const g = created({ origin, originChoice: origin === 'hive' ? { favor: 'lonestar' } : undefined, skills: { streetwise: 3, perform: 3, mechanics: 2, stealth: 2 }, perks })
      expect(originOf(g)).not.toHaveProperty('corp')
      expect(test(g, { kind: 'origin', corp: true })).toBe(false)
      expect(test(g, { kind: 'origin', corp: 'hizakura' })).toBe(false)
      expect(pcOriginMarks(g.state).corp).toBeUndefined()
    }
  })

  it('說明句是完整的一句話；沒有主角、別人（ctx.actor）都不成立', () => {
    const g = created()
    expect(g.k.conditions.explain({ kind: 'origin', corp: true } as Condition, ctxOf(g))).toBeNull()
    const other = created({ origin: 'hive', originChoice: { favor: 'nora' } })
    expect(other.k.conditions.explain({ kind: 'origin', corp: true } as Condition, ctxOf(other))).toBe('要是企業出身（有前公司）')
    expect(other.k.conditions.explain({ kind: 'origin', corp: 'hizakura' } as Condition, ctxOf(other))).toBe('前公司要是緋櫻')
    expect(test(g, { kind: 'origin', corp: true }, 'npc_nobody')).toBe(false)
    expect(test(mkCreate(), { kind: 'origin', corp: true })).toBe(false)
  })

  it('originMarks：好感給的勢力是企業才記前公司（資料驅動，不看出身的 id）', () => {
    const g = mkCreate()
    const o = g.k.content.get('origin', 'corp') as never
    expect(originMarks(g.k, o, 'hizakura')).toEqual({ corp: 'hizakura', fixer: 'fx_alian' })
    expect(originMarks(g.k, o, 'rouge')).toEqual({ fixer: 'fx_alian' })
  })
})

describe('不變式 2677：出身的中間人——出身資料的 fixer 記進 ext.origin.fixer；沒寫的出身沒有', () => {
  it('有 fixer 的出身（企業、舊港）讀得到；蜂巢（資料沒寫）讀不到', () => {
    const corp = created()
    expect(originOf(corp).fixer).toBe('fx_alian')
    expect(test(corp, { kind: 'origin', fixer: true })).toBe(true)
    expect(test(corp, { kind: 'origin', fixer: 'fx_alian' })).toBe(true)
    expect(test(corp, { kind: 'origin', fixer: 'fx_lubo' })).toBe(false)

    const harbor = created({ origin: 'harbor', originChoice: undefined })
    expect(originOf(harbor)).toMatchObject({ id: 'harbor', favor: 'rouge', fixer: 'fx_lubo' })
    expect(originOf(harbor)).not.toHaveProperty('corp')
    expect(test(harbor, { kind: 'origin', fixer: 'fx_lubo' })).toBe(true)
    expect(test(harbor, { kind: 'origin', fixer: 'fx_alian' })).toBe(false)
    expect(test(harbor, { kind: 'origin', corp: true })).toBe(false)

    const hive = created({ origin: 'hive', originChoice: { favor: 'lonestar' } })
    expect(originOf(hive)).not.toHaveProperty('fixer')
    expect(test(hive, { kind: 'origin', fixer: true })).toBe(false)
    expect(test(hive, { kind: 'origin', fixer: 'fx_alian' })).toBe(false)
  })

  it('三個欄位一起寫要全部對上；id 只看出身的 id', () => {
    const g = created()
    expect(test(g, { kind: 'origin', id: 'corp', corp: true, fixer: 'fx_alian' })).toBe(true)
    expect(test(g, { kind: 'origin', id: 'corp', corp: true, fixer: 'fx_lubo' })).toBe(false)
    expect(test(g, { kind: 'origin', id: 'harbor', corp: true })).toBe(false)
    expect(test(g, { kind: 'origin', id: 'corp' })).toBe(true)
    expect(g.k.conditions.explain({ kind: 'origin', fixer: 'fx_lubo' } as Condition, ctxOf(g))).toBe('出身的中間人要是陸伯')
  })

  it('資料：engine/data 的七個出身都寫了 fixer（蜂巢與企業阿蓮、車族瑪拉、歡場夢露、舊港陸伯、櫻町千早、地下層伊萊莎）；總包建好的話，這些 id 都查得到', () => {
    const origins = CORE_PACK.content.origin as unknown as Array<{ id: string; fixer?: string }>
    expect(Object.fromEntries(origins.map((o) => [o.id, o.fixer]))).toEqual({
      hive: 'fx_alian', corp: 'fx_alian', nomad: 'fx_mara', pleasure: 'fx_monroe', oldport: 'fx_lubo', sakura: 'fx_chihaya', under: 'fx_bookshop',
    })
    const file = fileURLToPath(new URL('../../../tools/import/out/all.pack.json', import.meta.url))
    if (!existsSync(file)) return
    const fixers = new Set(((JSON.parse(readFileSync(file, 'utf8')) as { content: Record<string, Array<{ id: string }>> }).content.fixer ?? []).map((f) => f.id))
    for (const o of origins) expect(fixers.has(o.fixer!), `${o.id} → ${o.fixer}`).toBe(true)
  })

  it('不改舊的東西：沒有 fixer、不是企業的出身，ext.origin 還是原來那六個鍵', () => {
    const g = created({ origin: 'hive', originChoice: { favor: 'nora' } })
    expect(originOf(g)).toEqual({ id: 'hive', favor: 'nora', favorValue: 25, status: 'citizen', home: '蜂巢四號塔的單位', roster: ['npc_xiaomai', 'npc_ray'] })
  })
})

describe('不變式 2678：origin 的格式、參數表、出身資料的 fixer', () => {
  const v = (g: Game, c: Rec): string[] => g.k.conditions.validate({ kind: 'origin', ...c })

  it('id、corp、fixer 至少寫一個；corp 與 fixer 只收 true 或不空的文字（false 不收，沒有前公司用 not）；多寫的欄位擋下', () => {
    const g = mkCreate()
    expect(v(g, { id: 'corp' })).toEqual([])
    expect(v(g, { corp: true })).toEqual([])
    expect(v(g, { corp: 'hizakura' })).toEqual([])
    expect(v(g, { fixer: true })).toEqual([])
    expect(v(g, { fixer: 'fx_alian', corp: true, id: 'corp' })).toEqual([])
    expect(v(g, {})).toEqual(['requires：id、corp 與 fixer 至少寫一個'])
    expect(v(g, { corp: false })).toEqual(['requires：corp 要是 true（有前公司），或前公司的勢力 id'])
    expect(v(g, { corp: '' })).toHaveLength(1)
    expect(v(g, { fixer: false })).toEqual(['requires：fixer 要是 true（有出身的中間人），或中間人的 fixer id'])
    expect(v(g, { id: 3 })).toEqual(['requires：id 要是出身的 id'])
    expect(v(g, { corp: true, extra: 1 })).toEqual(['requires：extra：沒有這個欄位（可以寫：id、corp、fixer）'])
  })

  it('參數表 params/condition/origin.json 登記在 PARAM_TABLES（三個欄位互相 requiredWhen、有指向勢力與中間人）；出身的欄位表多一欄 fixer', () => {
    const t = PARAM_TABLES.find((x) => x.of === 'condition' && x.kind === 'origin') as unknown as Rec
    expect(t).toBeDefined()
    expect(Object.keys(t.properties).sort()).toEqual(['corp', 'fixer', 'id'])
    expect(t.properties.corp['x-cpp'].ref).toBe('faction')
    expect(t.properties.fixer['x-cpp'].ref).toBe('fixer')
    for (const f of ['id', 'corp', 'fixer']) expect(Object.keys(t.properties[f]['x-cpp'].requiredWhen).sort()).toEqual(['corp', 'fixer', 'id'].filter((x) => x !== f))
    const origin = FIELD_TABLES.origin as unknown as Rec
    expect(origin.properties.fixer['x-cpp'].ref).toBe('fixer')
    expect(origin.required).not.toContain('fixer')
  })

  it('載入時：出身的 fixer 不是不空的文字擋載入；查不到那位中間人只警告（內容裡沒有任何中間人時連警告都沒有）', () => {
    const load = (patch: (c: Rec) => void, withFixer = true): { errors: string[]; warnings: string[] } => {
      const content = structuredClone(ORIGIN_PACK.content) as Rec
      patch(content)
      try {
        const g = makeGame({ scenario: 'beforeCreation', features: withFixer ? [creationFeature, fixerFeature] : [creationFeature], content: [MINI_PACK, { id: 'x', content } as ContentPack] }).game
        return { errors: [], warnings: g.contentWarnings().filter((w) => w.startsWith('origin/')) }
      } catch (e) {
        return { errors: (e as { problems?: string[] }).problems ?? [String(e)], warnings: [] }
      }
    }
    expect(load(() => {})).toEqual({ errors: [], warnings: [] })
    expect(load((c) => { c.origin[0].fixer = 'fx_nobody' })).toEqual({ errors: [], warnings: ['origin/corp：fixer 引用了不存在的中間人 fx_nobody'] })
    expect(load((c) => { c.origin[0].fixer = 7 }).errors.join('\n')).toContain('origin/corp：fixer 要是中間人（fixer）的 id')
    expect(load((c) => { c.origin[0].fixer = '' }).errors).toHaveLength(1)
    // 內容裡沒有中間人這一類（或一個都沒有）：認不得就不查
    expect(load((c) => { delete c.fixer }, false)).toEqual({ errors: [], warnings: [] })
    expect(load((c) => { c.fixer = [] })).toEqual({ errors: [], warnings: [] })
  })
})

// ===================================================================================================================
// 事件的屬性代號 $pc.corp、$pc.fixer、$pc.fixer_npc（director.role）
// ===================================================================================================================

describe('不變式 2679：效果裡的 $pc.corp、$pc.fixer、$pc.fixer_npc 是主角的前公司、出身的中間人與他的 NPC', () => {
  it('director.role 只替主角答；沒有前公司或中間人的不給那一欄；NPC 與沒有記號的主角不答', () => {
    const g = created()
    expect(roleAttrs(g.k, g.state, { pc: 'pc' })).toEqual({ 'pc.corp': 'hizakura', 'pc.fixer': 'fx_alian', 'pc.fixer_npc': 'npc_lian' })
    const harbor = created({ origin: 'harbor', originChoice: undefined })
    expect(roleAttrs(harbor.k, harbor.state, { pc: 'pc' })).toEqual({ 'pc.fixer': 'fx_lubo', 'pc.fixer_npc': 'npc_lubo' })
    const hive = created({ origin: 'hive', originChoice: { favor: 'lonestar' } })
    expect(roleAttrs(hive.k, hive.state, { pc: 'pc' })).toEqual({})
    g.state.actors.npc_x = makeActor({ id: 'npc_x', role: 'npc', name: '路人', ext: { origin: { corp: 'starbelle' } } })
    expect(roleAttrs(g.k, g.state, { who: 'npc_x' })).toEqual({})
  })

  const opt = (id: string, text: string, any: Rec[] = []): Rec => ({ id, text, outcomes: { any } })
  const ev = (id: string, body: Rec): Rec => ({ id, name: id, scope: 'home', triggers: ['home'], ...body })
  const full = (events: Rec[]) => makeGame({
    features: allFeatures(),
    content: [CORE_PACK, {
      id: 'm7s15_ev',
      content: {
        npc: [{ id: 'npc_t1', name: '一號', kind: 'citizen', faction: 'hizakura', gender: 'female', age: 28 }],
        event: events,
      } as unknown as ContentPack['content'],
    }],
    seed: 11,
  } as never).game
  const EVENT = ev('ev_s15', {
    text: '前公司的人找上門。',
    options: [opt('o1', '回他。', [{ kind: 'hostility', key: '$pc.corp', amount: 3 }])],
  })
  const run = (g: ReturnType<typeof full>): void => {
    g.launch('event', { event: 'ev_s15' }, { by: 'test', ref: 'x' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
  }

  it('選項的效果 hostility { key: $pc.corp }：加在主角的前公司身上，別家不動', () => {
    const g = full([EVENT])
    g.state.actors[g.state.pc!]!.ext.origin = { id: 'corp', favor: 'starbelle', corp: 'starbelle' }
    const h0 = meterOf(g.k, g.state, 'hostility', 'starbelle')
    const h1 = meterOf(g.k, g.state, 'hostility', 'hizakura')
    run(g)
    expect(meterOf(g.k, g.state, 'hostility', 'starbelle')).toBe(h0 + 3)
    expect(meterOf(g.k, g.state, 'hostility', 'hizakura')).toBe(h1)
  })

  it('主角沒有前公司：換不到，整筆略過，不報錯、不動別家（導演的規則，和換不到的 $faction 一樣）', () => {
    const g = full([EVENT])
    g.state.actors[g.state.pc!]!.ext.origin = { id: 'hive', favor: 'nora' }
    const before = [meterOf(g.k, g.state, 'hostility', 'starbelle'), meterOf(g.k, g.state, 'hostility', 'hizakura')]
    run(g)
    expect([meterOf(g.k, g.state, 'hostility', 'starbelle'), meterOf(g.k, g.state, 'hostility', 'hizakura')]).toEqual(before)
  })

  it('$pc.fixer_npc 換成中間人的 NPC id（affinity { key: $pc.fixer_npc } 寫得出「第一個中間人的親密度 +1」）', () => {
    const g = created()
    const ids = withRoleAttrs(g.k, g.state, { pc: 'pc' })
    expect(fillPlaceholders({ kind: 'affinity', key: '$pc.fixer_npc', amount: 1 }, ids)).toEqual({ kind: 'affinity', key: 'npc_lian', amount: 1 })
    expect(fillPlaceholders({ kind: 'hostility', key: '$pc.corp', amount: 1 }, ids)).toEqual({ kind: 'hostility', key: 'hizakura', amount: 1 })
  })
})

// ===================================================================================================================
// 訪客過夜：條件 home_visitor { overnight }
// ===================================================================================================================

const STREET: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'F2', at: [3, 1], mark: 'F', name: '別處' }, { id: 'F3', at: [5, 1], mark: 'F', name: '野外' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const L2 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#......#....#', '#...........#', '####+########', '#...........#', '#...........#', '#############']
const ZONES2 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############', '#ccccccccccc#', '#ccccccccccc#', '#############']
const ROOMS2 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 }, c: { name: '客房間', slots: 6 } }
const homeMap = (): Rec => ({
  id: 'home_l2', kind: 'home', size: [13, 11], rooms: ROOMS2,
  sheets: [{ id: 'main', name: 'home_l2', size: [13, 11], layout: L2, zones: ZONES2, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const furn = (id: string, name: string, f: Rec): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', furniture: { comfort: 0, ...f } })
const homePack = (): ContentPack => ({
  id: 'm7s15_home',
  content: {
    special_map: [structuredClone(STREET), homeMap()],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' } } }],
    residence: [{ id: 'r_two', name: '四號塔的大單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 2, rent: 100, conceal: 2, layouts: { 2: 'home_l2' } }],
    item: [furn('bed2', '雙人床', { function: 'bed', beds: 2, size: [2, 2] })],
    bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
  } as unknown as ContentPack['content'],
})
const METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100 }),
]
const person = (id: string, name: string): Actor => makeActor({ id, name, role: 'npc' })
const mkHome = () => {
  const { game: g } = makeGame({
    features: [meterFeature(...METERS), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
    content: [METER_CONTENT, homePack()], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never,
    patch: { time: { day: 3, hour: 20, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  for (const a of [person('n_amy', '艾咪'), person('n_bo', '鮑')]) g.state.actors[a.id] = a
  g.commit(rentDraft(g.k, g.state, 'r_two'))
  g.commit(arrive(g.k, g.state, 'b_hive', 'F1'))
  const h = readHome(g.state)
  const b = h.bases[h.main!]!
  b.furniture.push({ uid: 'f1', item: 'bed2', sheet: 'main', x: 1, y: 1, rot: 0 })
  g.state.ext.home = JSON.parse(JSON.stringify(h))
  return g
}
type HG = ReturnType<typeof mkHome>
const draftOf = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advanceTo = (g: HG, day: number, hour: number) => g.commit(draftOf([{ op: 'time', minutes: toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time) }], 'test.wait'))
const bring = (g: HG, npc: string, hours = 3): void => {
  const res = g.k.effects.resolve([{ kind: 'home_visitor', npc, hours }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(res.errors).toEqual([])
  g.commit(draftOf(res.changes, 'test.visit'))
}
const VISIT_OVERNIGHT = { kind: 'home_visitor', overnight: true }
const VISIT_NOT = { kind: 'home_visitor', overnight: false }
const VISIT_ANY = { kind: 'home_visitor' }

describe('不變式 2680：home_visitor { overnight } 現算「家裡有訪客留下來過夜」', () => {
  it('反面：沒有家、沒有訪客、有訪客但他沒有要過夜，overnight: true 都不成立', () => {
    const { game: none } = makeGame({
      features: [meterFeature(...METERS), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
      content: [METER_CONTENT, homePack()], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never, patch: { time: { day: 3, hour: 20, minute: 0 } },
    })
    expect(test(none, VISIT_OVERNIGHT)).toBe(false)
    expect(test(none, VISIT_NOT)).toBe(false)
    expect(test(none, VISIT_ANY)).toBe(false)

    const g = mkHome()
    expect(test(g, VISIT_OVERNIGHT)).toBe(false)
    expect(test(g, VISIT_ANY)).toBe(false)
    expect(g.k.conditions.explain(VISIT_OVERNIGHT as Condition, ctxOf(g))).toBe('家裡要有訪客留下來過夜')
    bring(g, 'n_amy')
    expect(test(g, VISIT_ANY)).toBe(true)
    expect(test(g, VISIT_OVERNIGHT)).toBe(false)
    expect(test(g, VISIT_NOT)).toBe(true)
    expect(g.k.conditions.explain(VISIT_NOT as Condition, ctxOf(g))).toBeNull()
  })

  it('正面：留他過夜之後成立（同床也算）；不過夜的條件換成不成立；他留到隔天 08:00 離開之後又不成立', () => {
    const g = mkHome()
    bring(g, 'n_amy')
    g.commit(stayOverDraft(g.k, g.state, 'n_amy'))
    expect(readHome(g.state).bases[readHome(g.state).main!]!.visitors).toMatchObject([{ npc: 'n_amy', overnight: true }])
    expect(test(g, VISIT_OVERNIGHT)).toBe(true)
    expect(test(g, VISIT_NOT)).toBe(false)
    expect(test(g, VISIT_ANY)).toBe(true)
    expect(g.k.conditions.explain(VISIT_OVERNIGHT as Condition, ctxOf(g))).toBeNull()
    // 半夜還在
    advanceTo(g, 4, 3)
    expect(test(g, VISIT_OVERNIGHT)).toBe(true)
    // 隔天 08:00 離開：Visitor 那一筆整筆拿掉，引擎不記「上一次誰過夜」（最小讀法，見 ADR 0070）
    advanceTo(g, 4, 9)
    expect(readHome(g.state).bases[readHome(g.state).main!]!.visitors).toEqual([])
    expect(test(g, VISIT_OVERNIGHT)).toBe(false)
    expect(test(g, VISIT_ANY)).toBe(false)
  })

  it('兩位訪客一位過夜、一位不過夜：兩個方向各自成立；送走過夜的那位之後 overnight: true 不成立', () => {
    const g = mkHome()
    bring(g, 'n_amy', 10)
    bring(g, 'n_bo', 10)
    g.commit(stayOverDraft(g.k, g.state, 'n_bo', { shared: true }))
    expect(test(g, VISIT_OVERNIGHT)).toBe(true)
    expect(test(g, VISIT_NOT)).toBe(true) // 艾咪還在，而且沒有要過夜
    const h = readHome(g.state)
    h.bases[h.main!]!.visitors = h.bases[h.main!]!.visitors.filter((x) => x.npc !== 'n_bo')
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    expect(test(g, VISIT_OVERNIGHT)).toBe(false)
    expect(test(g, VISIT_NOT)).toBe(true)
  })
})

describe('不變式 2681：home_visitor 的格式與參數表；EVENTS_CITY 的 hm_res_jealous 用它', () => {
  it('overnight 只能是 true 或 false；不寫也行（有訪客就算）；多寫的欄位擋下', () => {
    const g = mkHome()
    const v = (c: Rec): string[] => g.k.conditions.validate({ kind: 'home_visitor', ...c })
    expect(v({})).toEqual([])
    expect(v({ overnight: true })).toEqual([])
    expect(v({ overnight: false })).toEqual([])
    expect(v({ overnight: 'yes' })).toEqual(['requires：overnight 要是 true 或 false'])
    expect(v({ npc: 'n_amy' })).toEqual(['requires：npc：沒有這個欄位（可以寫：overnight）'])
  })

  it('條件與效果同名不同種：登錄表各管各的，效果 home_visitor（帶人上門）照舊', () => {
    const g = mkHome()
    expect(g.k.conditions.validate({ kind: 'home_visitor', overnight: true })).toEqual([])
    expect(g.k.effects.kinds()).toContain('home_visitor')
    expect(g.k.conditions.kinds()).toContain('home_visitor')
  })

  it('參數表 params/condition/home_visitor.json 登記在 PARAM_TABLES（一個布林欄、有例子）', () => {
    const t = PARAM_TABLES.find((x) => x.of === 'condition' && x.kind === 'home_visitor') as unknown as Rec
    expect(t).toBeDefined()
    expect(Object.keys(t.properties)).toEqual(['overnight'])
    expect(t.properties.overnight.type).toBe('boolean')
    expect(t.required).toEqual([])
  })

  it('EVENTS_CITY 的 hm_res_jealous：條件寫 home_visitor { overnight: true }，旗標 home:guest_overnight 不再出現', () => {
    const md = readFileSync(fileURLToPath(new URL('../../../docs/content/EVENTS_CITY.md', import.meta.url)), 'utf8')
    const at = md.indexOf('`hm_res_jealous`')
    expect(at).toBeGreaterThan(0)
    const section = md.slice(at, md.indexOf('\n### ', at))
    expect(section).toContain('home_visitor { overnight: true }')
    expect(section).not.toContain('home:guest_overnight')
    expect(md).not.toContain('home:guest_overnight')
  })

  it('整組功能裝起來、內容載入後，兩個新條件都登記了', () => {
    const k = createKernel(allFeatures())
    expect(k.conditions.kinds()).toEqual(expect.arrayContaining(['origin', 'home_visitor']))
  })
})
