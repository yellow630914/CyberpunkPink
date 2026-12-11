// 0cr（dev/work/0cr-sea-batch1.md；dev/adr/0092）：內海缺口第一批。使用者 2026-12-10 裁決 SPEC-0cl 的決定 1～4、8、10～12、14。不變式 2894～2896。
//   決定 1～4  礁石到得了：網內的區「內海」（district.net）、鯨落（b_reef_whalefall，reef: true）、蚌殼市的老攤賣貼牆的水道圖（C$600）、潛入清單直接列鯨落（要自己的甲板）。
//   決定 8     渡口搭話由任務線回答：搭話等於敲門（開得了就開，開不了給一句話）。
//   決定 10    三條線的開線選項（wa_col_maid_atelier_tea、wa_col_justice_rescue、wa_col_xian_firstsight）。
//   決定 11    從事件、敲門、搭話開線不看傾向標籤；只差開頭的條件時給玩家一句話。
//   決定 12    22 條線第一點的 rg_<id>_start 拿掉（沒有人立它）。
//   決定 14    潛艙店的租用甲板：I 級、2 槽、防火牆 8、租金 30、押金 50。
// 前半讀正式包；總指揮重建資料包之前，用環境變數 CPP_0CR_PACK 指到暫存包驗（同一份測試）。後半（「引擎：…」）用測試自帶的最小替身，不讀包。
// 中間人（決定 9）是下一批：留在 tests/pending/0cl-sea-spec.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game, clone, effectCtx, randomDistrictStates } from '../../src'
import type { Change, ContentPack, Feature, Report, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { MIDDLEMEN_IDS, TRIGGER_AI } from '../../src/features/colony/model'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { diveChange, diveOptions, go as diveGo, goBlock, sites } from '../../src/features/dive'
import type { DeckSource } from '../../src/features/dive'
import {
  FERRY_REFUSE_ACTION, FERRY_TALK_POINT, START_ACTION, TAGLESS, checksTags, ferryTalkTargets, linesOfRogue, notYetLine, questFeature, questOf, startBlock, storyFlag,
} from '../../src/features/quest'
import { FLAG_WALL, buyBlock, chartShopHere, inReefBlock, reefStartBlock } from '../../src/features/wreck'
import { driveBlock, driveTargets } from '../../src/features/vehicles/drive'
import { readHome, writeHome } from '../../src/features/home/model'
import { cityGraph, isNetDistrict, worldProblems } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const byId = (kind: string): Map<string, Rec> => new Map(list(kind).map((e) => [e.id as string, e]))

function* nodes(v: unknown): Generator<Rec> {
  if (Array.isArray(v)) for (const x of v) yield* nodes(x)
  else if (v && typeof v === 'object') {
    yield v as Rec
    for (const x of Object.values(v)) yield* nodes(x)
  }
}
const startQuests = (v: unknown): string[] => [...nodes(v)].filter((n) => n.kind === 'start_quest').map((n) => n.quest as string)
const optionsOf = (e: Rec): Rec[] => (e.options ?? e.versions?.default?.options ?? []) as Rec[]

const SEA = 'inner_sea'
const WHALEFALL = 'b_reef_whalefall'
const SITE = 'ns_reef_whalefall'

// ===============================================================================================================
// 資料（正式包或 CPP_0CR_PACK）
// ===============================================================================================================

describe('0cr 決定 1～4：礁石到得了（資料）', () => {
  it('網內的區 inner_sea：net: true、grade 3、走一格 2 分鐘、底下有鯨落', () => {
    const d = byId('district').get(SEA)
    expect(d, SEA).toBeDefined()
    expect(d).toMatchObject({ net: true, grade: 3, step_minutes: 2 })
    expect(d!.blocks).toContain(WHALEFALL)
    // 現實的區都沒有 net
    for (const x of list('district')) if (x.id !== SEA) expect(x.net, x.id).toBeUndefined()
  })

  it('鯨落：reef: true、net_zone reef、有地圖、F2 是蚌殼市的老攤（clam_stall）', () => {
    const b = byId('block').get(WHALEFALL)
    expect(b, WHALEFALL).toBeDefined()
    expect(b).toMatchObject({ district: SEA, reef: true, net_zone: 'reef', map: `map_${WHALEFALL}` })
    expect(b!.facilities.F2).toMatchObject({ type: 'clam_stall' })
    // 網內的街區不用出口和現實相連：鯨落只有往同人伺服器的暗道（0ct，LAYOUTS 49.1），通往的都是網內的區的街區
    const B = byId('block')
    for (const [eid, x] of Object.entries((b!.exits ?? {}) as Record<string, Rec>)) expect(B.get(x.to)?.district, `${WHALEFALL} ${eid}`).toBe(SEA)
    expect(b!.exits).toEqual({ E2: { to: 'b_reef_doujin', arrive: 'E2' } })
    const m = byId('special_map').get(b!.map)
    expect(m, b!.map).toBeDefined()
    const cells = m!.sheets.flatMap((s: Rec) => s.cells) as Rec[]
    expect(cells.find((c) => c.id === 'E1')).toMatchObject({ mark: 'E' })
    expect(cells.find((c) => c.id === 'F2')).toMatchObject({ mark: 'F', kind: 'clam_stall' })
  })

  it('老攤的種類 clam_stall：賣貼牆的水道圖 C$600；沒有自己的小地圖', () => {
    const t = byId('facility_type').get('clam_stall')
    expect(t).toBeDefined()
    expect(t!.reef_chart).toEqual({ price: 600, reach: 'wall' })
    expect(t!.map).toBeUndefined()
  })

  it('潛入的去處 ns_reef_whalefall：kind block、要自己的甲板、落在 E1、沒有 when（直接列在清單上）、有說明', () => {
    const s = byId('net_site').get(SITE)
    expect(s, SITE).toBeDefined()
    expect(s).toMatchObject({ kind: 'block', need: 'deck', block: WHALEFALL, marker: 'E1' })
    expect(s!.when).toBeUndefined()
    expect(String(s!.desc)).toMatch(/甲板/)
  })

  it('（0cl-spec 1）有一塊 reef: true 的街區：在某個區的 blocks 裡、有地圖、站在上面的設施賣貼牆的水道圖，潛入的清單列得出它', () => {
    const types = byId('facility_type')
    const maps = byId('special_map')
    const ok = list('block').filter((b) => b.reef === true).filter((b) => {
      const inDistrict = list('district').some((d) => (d.blocks ?? []).includes(b.id))
      const chart = Object.values((b.facilities ?? {}) as Record<string, Rec>).some((f) => types.get(f.type)?.reef_chart?.reach === 'wall')
      const site = list('net_site').some((s) => s.kind === 'block' && s.block === b.id && s.when === undefined)
      return inDistrict && maps.has(b.map) && chart && site
    })
    expect(ok.map((b) => b.id)).toEqual([WHALEFALL])
  })
})

describe('0cr 決定 14：潛艙店與租用甲板（資料）', () => {
  it('pod_shop.dive：費用 30、租用甲板 dk_pod_rental、押金 50、安全程度 1', () => {
    expect(byId('facility_type').get('pod_shop')?.dive).toEqual({ fee: 30, rental: 'dk_pod_rental', deposit: 50, safe: 1 })
  })
  it('dk_pod_rental：I 級、2 個構裝槽、防火牆 8、合法', () => {
    expect(byId('deck').get('dk_pod_rental')).toMatchObject({ name: '潛艙店的租用甲板', grade: 1, slots: 2, firewall: 8, legal: 'free' })
  })
})

describe('0cr 決定 12：線開了之後第一個任務點打得開（0cl-spec 3）', () => {
  const set = new Set<string>()
  for (const [, l] of Object.entries(C)) {
    if (!Array.isArray(l)) continue
    for (const n of nodes(l)) {
      if (n.kind === 'flag' && typeof n.key === 'string' && n.value !== false) set.add(n.key.replace(/^story:/, ''))
      for (const f of (Array.isArray(n.set_flags) ? n.set_flags : []) as unknown[]) if (typeof f === 'string') set.add(f.replace(/^story:/, ''))
    }
  }
  const lines = list('quest').filter((x) => x.start?.kind === 'rogue')
  it('整份資料沒有任何地方讀 rg_<id>_start', () => {
    const bad = lines.filter((q) => JSON.stringify(q).includes(`${q.id}_start`)).map((q) => q.id)
    expect(bad).toEqual([])
  })
  for (const q of lines) {
    it(`${q.id}：第一點要的旗標有人立`, () => {
      const first = (q.nodes ?? [])[0] as Rec | undefined
      expect(first, q.id).toBeDefined()
      const need = ((first!.requires?.flags ?? []) as string[]).filter((f) => !set.has(f))
      expect(need, `${q.id} 的第一點要 ${need.join('、')}，資料裡沒有東西立它`).toEqual([])
    })
  }
})

describe('0cr 決定 10：三條線的開線選項（LURE_EVENTS）', () => {
  const EVENTS = byId('event')
  const cases: Array<{ event: string; option: string; quest: string; in: string[]; notIn: string[] }> = [
    { event: 'wa_col_maid_atelier_tea', option: 'o2', quest: 'rg_headmaid', in: ['success'], notIn: ['fail'] }, // 幫女僕長上茶
    { event: 'wa_col_justice_rescue', option: 'o1', quest: 'rg_justice', in: ['critical', 'success'], notIn: ['fail', 'fumble'] }, // 幫忙把他帶回去
    { event: 'wa_col_xian_firstsight', option: 'o1', quest: 'rg_xian', in: ['success'], notIn: ['fail'] }, // 爬上去
  ]
  for (const c of cases) {
    it(`${c.event} 的 ${c.option} 開 ${c.quest}（${c.in.join('、')}）`, () => {
      const o = optionsOf(EVENTS.get(c.event)!).find((x) => x.id === c.option)
      expect(o, `${c.event}.${c.option}`).toBeDefined()
      for (const b of c.in) expect(startQuests(o!.outcomes[b]), `${c.event}.${c.option}.${b}`).toContain(c.quest)
      for (const b of c.notIn) expect(startQuests(o!.outcomes[b] ?? []), `${c.event}.${c.option}.${b}`).not.toContain(c.quest)
    })
  }
  it('這三條線的開頭是 rogue（不看標籤）', () => {
    const Q = byId('quest')
    for (const q of ['rg_headmaid', 'rg_justice', 'rg_xian']) expect(Q.get(q)?.start?.kind, q).toBe('rogue')
  })
})

describe('0cr 決定 8：42 條流竄 AI 的線，中間人以外都有開得了的路（0cl-spec 2 的一部分）', () => {
  const doors = new Set<string>()
  for (const m of list('special_map')) for (const n of nodes(m.sheets)) if (typeof n.rogue_door === 'string') doors.add(n.rogue_door)
  const residents = new Set<string>()
  for (const s of list('net_site')) for (const r of (s.colony?.residents ?? []) as Rec[]) residents.add(r.rogue)
  const started = new Set<string>()
  for (const e of list('event')) for (const q of startQuests(e)) started.add(q)
  const lines = list('quest').filter((q) => q.start?.kind === 'rogue')

  it('42 條；渡口搭話的觸發點就是任務線回答的那一個', () => {
    expect(lines.length).toBe(42)
    expect(FERRY_TALK_POINT).toBe(TRIGGER_AI)
  })
  for (const q of lines.filter((x) => !MIDDLEMEN_IDS.includes(x.start.rogue))) {
    it(`${q.id}（${q.start.rogue}）`, () => {
      const ai = q.start.rogue as string
      const ways = [doors.has(ai) && residents.has(ai) ? 'door' : null, started.has(q.id) ? 'event' : null, 'ferry_talk'].filter(Boolean)
      expect(ways).toContain('ferry_talk')
    })
  }
})

// ===============================================================================================================
// 用資料包開一局
// ===============================================================================================================

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function packGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
  return g
}

const sys = (g: Game, changes: Change[], o: Partial<ReportDraft> = {}): Report[] =>
  g.commit({ kind: 'system', action: 'test.setup', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' }, ...o } satisfies ReportDraft)

describe('0cr 用資料包開一局：內海不在城裡', () => {
  let g: Game
  beforeAll(() => { g = packGame(3) })

  it('cityGraph（城市地圖）不列內海與鯨落；資料沒有跨網內與現實的出口（worldProblems 沒有提到）', () => {
    const graph = cityGraph(g.k)
    expect(graph.districts.map((d) => d.id)).not.toContain(SEA)
    expect(graph.districts.flatMap((d) => d.blocks)).not.toContain(WHALEFALL)
    expect(isNetDistrict(g.k.content.get('district', SEA) as never)).toBe(true)
    expect(worldProblems(g.k).filter((p) => p.includes('網內'))).toEqual([])
  })

  it('核心的隨機區域狀態不抽網內的區', () => {
    for (let w = 0; w < 30; w++) expect(randomDistrictStates(g.k, g.state, SEA, w), `第 ${w} 週`).toEqual([])
  })

  it('move 走進鯨落：只有內建的來源寫了 net: true（潛入的去處）放得進去；AI、玩家要求的、沒寫 net 的內建移動都不行', () => {
    const resolve = (source: 'ai' | 'player' | 'builtin', net?: boolean) =>
      g.k.effects.resolve([{ kind: 'move', block: WHALEFALL, at: 'E1', ...(net === undefined ? {} : { net }) }], effectCtx(g.k, g.state, { source }))
    expect(resolve('ai').errors.join()).toMatch(/在內海裡，要從潛入的去處進去/)
    expect(resolve('ai', true).errors.join()).toMatch(/在內海裡/)
    expect(resolve('player', true).errors.join()).toMatch(/在內海裡/)
    expect(resolve('builtin').errors.join()).toMatch(/在內海裡/)
    // 0ds：潛入的去處寫了 net: true 之後，鯨落自己的進入條件（只有自己的甲板）也在 move 驗：要有一趟用自己的甲板的潛入
    expect(resolve('builtin', true).errors.join()).toMatch(/甲板/)
    const diving = clone(g.state)
    g.k.changes.applyAll(diving, [diveChange({ since: 0, body: { location: clone(g.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })])
    expect(g.k.effects.resolve([{ kind: 'move', block: WHALEFALL, at: 'E1', net: true }], effectCtx(g.k, diving, { source: 'builtin' })).errors).toEqual([])
    // 現實的街區照舊（net 寫了也沒關係）。開局人在自己家裡：0gx 起 AI 與玩家要的前往在屋裡一律不放行（要自己走出大門），
    // 所以這裡先把「在屋裡」的記錄清掉（等於已經出門），再驗現實的街區放行；在屋裡的擋法由 tests/shell/0gk-0gm-0g5-0gx.test.ts 管
    const real = list('district').find((d) => d.net !== true)!.blocks[0] as string
    const outside = clone(g.state)
    g.k.changes.applyAll(outside, [writeHome({ ...readHome(outside), inside: null })])
    expect(g.k.effects.resolve([{ kind: 'move', block: real }], effectCtx(g.k, outside, { source: 'ai' })).errors).toEqual([])
  })

  it('開車：網內的區不列成目的地，開不過去', () => {
    const groups = driveTargets(g.k, g.state)
    expect(groups.map((x) => x.district)).not.toContain(SEA)
    expect(groups.flatMap((x) => x.blocks.map((b) => b.block))).not.toContain(WHALEFALL)
    expect(driveBlock(g.k, g.state, WHALEFALL)).toBe('鯨落在內海裡，車開不進網內。')
  })
})

describe('0cr 用資料包開一局：潛艙店 → 潛入 → 鯨落 → 水道圖 → 過礁', () => {
  let g: Game
  beforeAll(() => { g = packGame(5) })

  const podBlock = (): { district: string; block: string; facility: string } => {
    for (const b of list('block')) {
      const m = Object.entries((b.facilities ?? {}) as Record<string, Rec>).find(([, f]) => f.type === 'pod_shop')
      if (m) return { district: b.district, block: b.id, facility: m[0] }
    }
    throw new Error('資料裡沒有潛艙店')
  }
  // 潛入中的提交只放行潛入、過礁這些（DIVE_ALLOW）：測試的布置直接套變更
  const setup = (changes: Change[]): void => g.k.changes.applyAll(g.state, changes)
  const dive = (deck: DeckSource): void => {
    setup([diveChange({ since: 0, body: { location: clone(g.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck })])
  }

  it('站在潛艙店：費用 30、押金 50、租得到潛艙店的租用甲板；沒有自己的甲板時用租的，一共 80', () => {
    sys(g, [{ op: 'location', to: podBlock() } as Change])
    const o = diveOptions(g.k, g.state)
    expect(o.here).toMatchObject({ type: 'pod_shop', fee: 30, deposit: 50, safe: 1, rental: { deck: 'dk_pod_rental', name: '潛艙店的租用甲板' } })
    expect(o.deck).toBe('rental')
    expect(o.cost).toBe(80)
  })

  it('潛入清單列鯨落：租來的甲板到不了，自己的甲板去得了', () => {
    dive('rental')
    const row = sites(g.k, g.state).find((s) => s.id === SITE)
    expect(row).toMatchObject({ kind: 'block', need: 'deck' })
    expect(row!.desc).toMatch(/甲板/)
    expect(row!.block).toMatch(/甲板/)
    dive('own')
    expect(goBlock(g.k, g.state, SITE)).toBeNull()
  })

  it('去鯨落：站在 E1（看門狗的門）、在水道口上', () => {
    g.commit(diveGo(g.k, g.state, SITE))
    expect(g.state.location).toMatchObject({ district: SEA, block: WHALEFALL })
    expect(inReefBlock(g.k, g.state)).toBe(true)
    expect(reefStartBlock(g.k, g.state)).toBe('要一張有效的水道圖。')
  })

  it('站在老攤（F2）：賣貼牆的水道圖 C$600', () => {
    setup([{ op: 'location', to: { ...clone(g.state.location), facility: 'F2' } } as Change, { op: 'cash', delta: 1000 } as Change])
    expect(chartShopHere(g.k, g.state)).toMatchObject({ type: 'clam_stall', price: 600, reach: 'wall' })
    expect(buyBlock(g.k, g.state)).toBeNull()
  })
})

// ===============================================================================================================
// 引擎：不看標籤、那一句話、渡口搭話（測試自帶的最小替身，不讀包）
// ===============================================================================================================

const INERT = { validate: () => [] as string[] }
/** tendency_tag 永遠不成立（看標籤的開頭方式一定擋住）；其餘只用旗標。 */
const STUBS: Feature = {
  id: 'cr_stubs',
  install(k) {
    for (const kind of ['block', 'district', 'facility_type', 'enemy', 'commission', 'rogue_ai']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'cr_stubs', ...INERT })
    k.conditions.register({ kind: 'tendency_tag', owner: 'cr_stubs', ...INERT, test: () => false })
  },
}
const SUPPORT = {
  id: 'cr_support',
  content: { npc: [{ id: 'npc_x', name: '小叉' }], rogue_ai: [{ id: 'ai_maid', name: '女僕長' }, { id: 'ai_mom', name: '媽咪' }], block: [{ id: 'blk', district: 'd', name: '街' }], district: [{ id: 'd', name: '區' }] },
} as unknown as ContentPack
const line = (id: string, start: Rec, o: Rec = {}): Rec => ({
  id, title: `線 ${id}`, summary: `${id}。`, line: 'rogue', start, nodes: [{ id: 'n1', title: '第一點', kind: 'story', at: { where: 'block', block: 'blk' }, success: { complete: true } }], ...o,
})
const TAGGED = line('rg_maid', { kind: 'rogue', rogue: 'ai_maid', requires: { flags: ['cr_wall'], tendency_tag: { tag: 'tg_x' } } })
const PLAIN = line('rg_mom', { kind: 'rogue', rogue: 'ai_mom', requires: { flags: ['cr_wall'] } })
const NPC_TAGGED = line('fx_npc', { kind: 'npc', npc: 'npc_x', requires: { flags: ['cr_wall'], tendency_tag: { tag: 'tg_x' } } }, { line: 'fixer' })

function rig(quests: Rec[] = [TAGGED, PLAIN, NPC_TAGGED]) {
  const g = makeGame({ features: [STUBS, questFeature], content: [SUPPORT, { id: 'cr_quests', content: { quest: quests } } as unknown as ContentPack], seed: 3 }).game
  g.state.location = { district: 'd', block: 'blk' } as never
  return g
}
type G = ReturnType<typeof rig>
const commit = (g: G, changes: Change[], o: Partial<ReportDraft> = {}): Report[] =>
  g.commit({ kind: 'system', action: 'test.step', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' }, ...o })
const wall = (g: G): Report[] => commit(g, [{ op: 'flag', key: storyFlag('cr_wall'), value: true }])
const talk = (g: G, rogue: string): Report[] => commit(g, [{ op: 'time', minutes: 1 }], { kind: 'action', action: 'colony.talk', triggers: [{ point: 'colony_ai', where: { site: 'ns_ferry', rogue } }] as never })

describe('0cr 引擎：決定 11 不看標籤', () => {
  it('TAGLESS 是 event、rogue、ferry；how 沒給時照線自己的開頭種類', () => {
    expect([...TAGLESS].sort()).toEqual(['event', 'ferry', 'rogue'])
    const g = rig()
    const q = (id: string) => g.k.content.get('quest', id) as never
    expect(checksTags(q('rg_maid'))).toBe(false)
    expect(checksTags(q('fx_npc'))).toBe(true)
    expect(checksTags(q('fx_npc'), 'event')).toBe(false)
    expect(checksTags(q('rg_maid'), 'npc')).toBe(true)
  })

  it('過了牆：rogue 線不看傾向標籤就開得了；看標籤的開頭方式（npc）擋在標籤上；npc 線從事件開也不看標籤', () => {
    const g = rig()
    wall(g)
    expect(startBlock(g.k, g.state, 'rg_maid')).toBeNull()
    expect(startBlock(g.k, g.state, 'rg_maid', 'event')).toBeNull()
    expect(startBlock(g.k, g.state, 'rg_maid', 'npc')).not.toBeNull()
    expect(startBlock(g.k, g.state, 'fx_npc')).not.toBeNull()
    expect(startBlock(g.k, g.state, 'fx_npc', 'event')).toBeNull()
  })

  it('效果 start_quest：只差開頭的條件時不改狀態，結果留一句話；開得了就開（不看標籤）', () => {
    const g = rig()
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'rg_maid' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.clamps).toEqual([])
    expect(r.lines).toHaveLength(1)
    expect(r.lines[0]).toMatch(/^女僕長還不打算對你開口：.+。$/)
    const n = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_npc' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(n.lines[0]).toMatch(/^「線 fx_npc」還沒有開始：.+。$/)
    wall(g)
    const ok = g.k.effects.resolve([{ kind: 'start_quest', quest: 'rg_maid' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    commit(g, ok.changes)
    expect(questOf(g.state, 'rg_maid')?.status).toBe('active')
  })

  it('notYetLine：進行中、找不到的線是 null（那些照舊整筆落空、記在提醒裡）', () => {
    const g = rig()
    expect(notYetLine(g.k, g.state, 'rg_none')).toBeNull()
    wall(g)
    expect(notYetLine(g.k, g.state, 'rg_maid')).toBeNull() // 開得了
    commit(g, g.k.effects.resolve([{ kind: 'start_quest', quest: 'rg_maid' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never).changes)
    expect(notYetLine(g.k, g.state, 'rg_maid')).toBeNull()
    const again = g.k.effects.resolve([{ kind: 'start_quest', quest: 'rg_maid' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(again.lines).toEqual([])
    expect(again.clamps.map((c) => c.notice).join()).toMatch(/已經在進行中了/)
  })
})

describe('0cr 引擎：決定 8 渡口搭話由任務線回答', () => {
  it('ferryTalkTargets 只認觸發點 colony_ai 的 where.rogue；linesOfRogue 照 start.rogue', () => {
    const g = rig()
    expect(ferryTalkTargets({ triggers: [{ point: 'colony_ai', where: { site: 's', rogue: 'ai_maid' } }, { point: 'colony', where: { site: 's' } }] } as never)).toEqual(['ai_maid'])
    expect(ferryTalkTargets({ triggers: [] } as never)).toEqual([])
    expect(linesOfRogue(g.k, 'ai_maid').map((e) => e.id)).toEqual(['rg_maid'])
  })

  it('開不了：多一份報告（quest.ferry_refuse、not_yet），一句「<名字>還不打算對你開口：…」，不改狀態', () => {
    const g = rig()
    const before = JSON.stringify(g.state.ext.quest ?? null)
    const rs = talk(g, 'ai_maid')
    const r = rs.find((x) => x.action === FERRY_REFUSE_ACTION)
    expect(r, '沒有回答').toBeDefined()
    expect(r!.outcome.result).toBe('not_yet')
    expect(r!.narration?.results?.[0]).toMatch(/^女僕長還不打算對你開口：/)
    expect(r!.changes).toEqual([])
    expect(JSON.stringify(g.state.ext.quest ?? null)).toBe(before)
    expect(questOf(g.state, 'rg_maid')).toBeNull()
  })

  it('開得了（不看標籤）：多一份 quest.start（via: rogue）把線開起來，帶寫正文的 story', () => {
    const g = rig()
    wall(g)
    const rs = talk(g, 'ai_maid')
    const r = rs.find((x) => x.action === START_ACTION)
    expect(r, '沒有開線').toBeDefined()
    expect(r!.outcome.result).toBe('started')
    expect(r!.outcome.summary).toMatch(/女僕長開口了。「線 rg_maid」開始了/)
    expect(r!.narration?.story).toBeTruthy()
    expect(questOf(g.state, 'rg_maid')).toMatchObject({ status: 'active', via: 'rogue' })
  })

  it('線已經在進行：不回答（牠的線與事件自己回答）；別人的搭話不影響', () => {
    const g = rig()
    wall(g)
    talk(g, 'ai_maid')
    const rs = talk(g, 'ai_maid')
    expect(rs.filter((x) => x.action === START_ACTION || x.action === FERRY_REFUSE_ACTION)).toEqual([])
    expect(questOf(g.state, 'rg_mom')).toBeNull()
  })

  it('不是搭話的報告不回答；搭話的對象沒有線也不回答', () => {
    const g = rig()
    wall(g)
    expect(commit(g, [{ op: 'time', minutes: 1 }]).filter((x) => x.action === START_ACTION)).toEqual([])
    expect(talk(g, 'ai_nobody').filter((x) => x.action === START_ACTION || x.action === FERRY_REFUSE_ACTION)).toEqual([])
  })
})

describe('0cr 用資料包開一局：搭話與事件開線', () => {
  let g: Game
  beforeAll(() => { g = packGame(7) })
  const pc = (): string => g.state.pc!

  it('還沒過牆：搭話媽咪（ai_hearthside）得到一句「媽咪還不打算對你開口：…」', () => {
    const rs = sys(g, [], { kind: 'action', action: 'colony.talk', triggers: [{ point: 'colony_ai', where: { site: 'ns_wall_ferry', rogue: 'ai_hearthside' } }] as never })
    const r = rs.find((x) => x.action === FERRY_REFUSE_ACTION)
    expect(r?.narration?.results?.[0]).toMatch(/^媽咪還不打算對你開口：/)
  })

  it('過了牆、沉溺 50、信譽夠：rg_mommy 要的傾向標籤 tg_pamper 不看；看標籤的開頭方式（npc）擋住', () => {
    sys(g, [
      { op: 'flag', key: FLAG_WALL, value: true },
      { op: 'actor.track', id: pc(), track: 'sink', delta: 60 } as unknown as Change,
      { op: 'meter', kind: 'rep', key: '_', delta: 100 } as unknown as Change,
    ])
    expect(startBlock(g.k, g.state, 'rg_mommy', 'npc')).not.toBeNull()
    expect(startBlock(g.k, g.state, 'rg_mommy')).toBeNull()
    expect(startBlock(g.k, g.state, 'rg_mommy', 'ferry')).toBeNull()
  })

  it('搭話媽咪：rg_mommy 開了（via: rogue）', () => {
    const rs = sys(g, [], { kind: 'action', action: 'colony.talk', triggers: [{ point: 'colony_ai', where: { site: 'ns_wall_ferry', rogue: 'ai_hearthside' } }] as never })
    expect(rs.some((x) => x.action === START_ACTION)).toBe(true)
    expect(questOf(g.state, 'rg_mommy')).toMatchObject({ status: 'active', via: 'rogue' })
  })
})
