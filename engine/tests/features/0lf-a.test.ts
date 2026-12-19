// 0lf-A（dev/work/0lf-a.md；實玩報告 r43 錯誤 1、2 與觀察「點 ★ 旁邊那一格就過段」；dev/adr/0135）。
//   ① 「前面的階段打開的那扇門還開著。」只在人出發的那一張圖頁上真的有寫回的門時才寫：換到同一張地圖的別層（貨櫃場 堆場 → 碼頭）不寫（門照舊寫回實例）。
//   ② 生成的委託的連動（代勞、減壓）真的生效：正式包的 commission_link 沒有寫 effect，生成照種類與幫到的那一面給預設的效果（linkEffectOf），
//      stage 是接上的那個階段。代勞的段出發就站在守衛旁邊、日誌摘要寫「連動生效」與「直接到了遭遇的地方」；沒有守衛的段（最後一段是動手的檢定）站到 ★ 旁邊。
//   ③ ★ 的判定（照舊，SITES 12.5 節）：走到、動手的檢定只算站上 ★；打倒守衛的段強攻打贏之後，站在 ★ 上下左右相鄰的一格也算；潛行、交涉過了要站上 ★。
// 不變式：4321～0lf-A-7，一條一個 it；編號由總指揮排進 dev/invariants.md。
// 內容：①③ 用測試自帶的假資料；② 用正式包（生成的委託，和實玩一樣）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Report, SheetDef } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { checkBlock, chooseBranch, chooseFace, commissionFeature, commissionView, readRun } from '../../src/features/commission'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { exploreFeature } from '../../src/features/explore'
import type { FixerEntry } from '../../src/features/fixer'
import { generateTrace } from '../../src/features/fixer'
import { GEN_LINK_EFFECT, linkEffectOf } from '../../src/features/fixer/gen'
import { TEST_COMBAT, clearStage, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type Pt = [number, number]
vi.setConfig({ testTimeout: 300_000 })

const ORIGIN = { by: 'fixer', ref: 'fx_1' }
const dist = (a: readonly number[], b: readonly number[]): number => Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!)
const branchOf = (reports: Report[]): Report => reports.find((r) => r.action === 'commission.branch')!

// ===================================================================================================================
// 假資料（①③）：一張兩層的圖，兩層同一個位置都有一扇上鎖的門
// ===================================================================================================================

/** 一層（8×4）：入口 E1 (0,1)、上鎖的門 (4,1)、T1 (2,2)、X1 (6,2)、兩個遭遇點。兩層長得一樣（id 不同）。 */
const layer = (id: string, name: string, spot: number): SheetDef => ({
  id, name, size: [8, 4],
  layout: ['########', `E${spot}..%..#`, `#.T..${spot + 1}X#`, '########'],
  cells: [
    { id: 'E1', at: [0, 1], mark: 'E', kind: 'front', name: '入口' },
    { id: 'T1', at: [2, 2], mark: 'T', name: '櫃子' },
    { id: 'X1', at: [6, 2], mark: 'X', name: '後面的出口' },
  ],
  spots: [{ id: `!${spot}`, at: [1, 1], cover: 'dense' }, { id: `!${spot + 1}`, at: [5, 2], cover: 'medium' }],
} as SheetDef)
const MAP = { id: 'map_lfa', name: '兩層的倉庫', kind: 'warehouse', size: [8, 4], sheets: [layer('up', '上層', 1), layer('down', '下層', 3)] }
const SKILLS = ['firearms', 'stealth', 'negotiate', 'mechanics'].map((id) => ({ id, attr: id === 'mechanics' ? 'tech' : 'reflex', name: id, desc: `${id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }]
const reachStage = (name: string, sheet: string, o: Rec = {}) => ({ name, faces: { meat: { map: MAP.id, sheet, encounter: [], goal: { kind: 'reach', at: 'X1' }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }], ...o } } })
const DEF = {
  id: 'cm_lfa', name: '兩層的倉庫', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore',
  stages: [reachStage('上層', 'up'), reachStage('下層', 'down'), { name: '回到上層', faces: { meat: { map: MAP.id, sheet: 'up', encounter: [], goal: { kind: 'check', at: 'T1', basic: 'mechanics' }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } }],
  links: {},
}
const PACK: ContentPack = { id: 'cm_0lf_a', content: { skill: SKILLS as never, weapon_class: WEAPONS as never, faction: FACTIONS as never, special_map: [MAP] as never, commission: [DEF] as never } }

function setup() {
  return makeGame({ seed: 3, features: [exploreFeature, TEST_COMBAT, commissionFeature], content: [PACK] } as never).game
}
type G = ReturnType<typeof setup>
const runOf = (g: G | Game) => readRun(g.state)! as Rec
const instOf = (g: G | Game) => g.state.maps.instances[runOf(g).map]!
const commit = (g: G | Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
/** 跳到第 n 段（還沒選面）：o 是要蓋上去的 Run 欄位 */
const jump = (g: G | Game, n: number, o: Rec = {}) => commit(g, [{ op: 'ext', key: 'commission', value: { ...runOf(g), stage: n, step: 'face', ...o } } as Change])
function enter(g: G | Game): Report[] {
  if (runOf(g).step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
  return g.commit(chooseBranch(g.k, g.state, 'assault'))
}
const here = (g: G | Game): Pt => [g.state.maps.at!.x, g.state.maps.at!.y]

const DOOR = '前面的階段打開的那扇門還開著。'
const DOORS = { [MAP.id]: { up: ['4,1'] } }

describe('0lf-A ① 門還開著：只說人出發的那一張圖頁上的門', () => {
  it('4321 前面的段在上層撬開的門：下一段換到同一張地圖的下層（從入口開始）時，日誌摘要與給 AI 的結果都不寫「前面的階段打開的那扇門還開著。」（門照舊寫回上層的實例）；之後的段回到上層才寫', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_lfa' }, ORIGIN)
    jump(g, 2, { doors: DOORS })
    const down = branchOf(enter(g))
    expect(g.state.maps.at!.sheet).toBe('down')
    expect(down.outcome.summary).not.toContain('門還開著')
    expect(down.narration?.results ?? []).not.toContain(DOOR)
    // 上層那扇門照舊是開的（實例的補丁照寫；人走過連接格上去時它是開的）
    expect(instOf(g).sheets.up?.cells?.['4,1']).toMatchObject({ kind: 'door' })

    const g2 = setup()
    g2.launch('commission', { def: 'cm_lfa' }, ORIGIN)
    jump(g2, 3, { doors: DOORS })
    const up = branchOf(enter(g2))
    expect(g2.state.maps.at!.sheet).toBe('up')
    expect(up.outcome.summary).toContain(DOOR)
    expect(up.narration?.results).toContain(DOOR)
  })
})

// ===================================================================================================================
// ② 生成的委託的連動
// ===================================================================================================================

describe('0lf-A ② 生成的連動：沒寫效果的照種類給預設的', () => {
  it('4322 linkEffectOf：寫了效果（stage 以外至少一個鍵）照寫的；沒寫（或只寫 stage、空物件）照種類與幫到的那一面給預設的——代勞是不必探索、減壓是遭遇少一個加現實面警戒 −10 或內海面追蹤度減半；stage 一律是接上的階段；開路、麻煩、幫到輿論面的沒有效果', () => {
    expect(linkEffectOf({ type: 'skip', effect: { encounter_half: true, stage: 1 } }, 'meat', 3)).toEqual({ encounter_half: true, stage: 3 })
    expect(linkEffectOf({ type: 'skip' }, 'meat', 2)).toEqual({ skip_explore: true, stage: 2 })
    expect(linkEffectOf({ type: 'skip', effect: {} }, 'net', 3)).toEqual({ skip_explore: true, stage: 3 })
    expect(linkEffectOf({ type: 'skip', effect: { stage: 2 } }, 'meat', 3)).toEqual({ skip_explore: true, stage: 3 })
    expect(linkEffectOf({ type: 'ease' }, 'meat', 2)).toEqual({ foes_minus: 1, alert_start: -10, stage: 2 })
    expect(linkEffectOf({ type: 'ease' }, 'net', 2)).toEqual({ foes_minus: 1, trace_half: true, stage: 2 })
    expect(linkEffectOf({ type: 'open' }, 'meat', 2)).toBeUndefined()
    expect(linkEffectOf({ type: 'trouble' }, 'meat', 2)).toBeUndefined()
    expect(linkEffectOf({ type: 'ease' }, 'opinion', 2)).toBeUndefined()
    // 預設表不會被改到（回傳的是複本）
    const e = linkEffectOf({ type: 'skip' }, 'meat', 2)!
    e.skip_explore = false
    expect(GEN_LINK_EFFECT.skip!.meat).toEqual({ skip_explore: true })
  })

  it('4323 正式包：每一位中間人生成的委託，代勞、減壓的連動都有效果，stage 是接上的那個階段（那個階段開著連動幫到的那一面，在給它的階段之後）；代勞是 skip_explore、減壓是 foes_minus', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 5 })
    const linkDef = new Map(FORMAL.content.commission_link!.map((l) => [l.id as string, l]))
    let skip = 0
    let ease = 0
    for (const fixer of g.k.content.list<FixerEntry>('fixer')) {
      for (let i = 0; i < 12; i++) {
        const c = generateTrace(g.k, g.state, { fixer, seed: `lf-a/${i}` }).offer?.commission as Rec | undefined
        if (!c) continue
        const stages = c.stages as Rec[]
        for (const [id, l] of Object.entries(c.links as Record<string, Rec>)) {
          // 輿論戰的結果連動（op_major、op_minor、op_lost）不是挑的：效果照類型模板的 opinion.from_links 與 face.opinion 的結算，不在這裡
          if ((l.type !== 'skip' && l.type !== 'ease') || id.startsWith('op_')) continue
          const src = linkDef.get(id)
          const to = ([] as string[]).concat(src?.to ?? [])
          if (!to.includes('meat') && !to.includes('net')) continue
          const giver = stages.findIndex((s) => Object.values(s.faces).some((f) => (f as Rec | undefined)?.gives === id)) + 1
          const where = `${fixer.id} ${c.kind} ${id}`
          expect(l.effect, where).toBeDefined()
          expect(l.effect.stage, where).toBeGreaterThan(giver)
          expect(Object.keys(stages[l.effect.stage - 1].faces).some((f) => to.includes(f)), where).toBe(true)
          if (l.type === 'skip') { skip++; expect(l.effect.skip_explore, where).toBe(true) } else { ease++; expect(l.effect.foes_minus, where).toBe(1) }
        }
      }
    }
    expect(skip).toBeGreaterThan(0)
    expect(ease).toBeGreaterThan(0)
  })

  it('4324 正式包的生成委託實玩：第 1 段強攻做完拿到代勞的連動，第 2 段出發就站在守衛旁邊、進圖跳「要先動手嗎」；日誌摘要寫「連動生效：<名字>。」與「不必探索，直接到了遭遇的地方。」；右欄那一列對第 2 階段；選路時的預覽寫代勞站在守衛旁邊（preview.skip 是 guard）', async () => {
    const g = formalGame(11)
    const found = findGen(g, (c, id, l) => l.type === 'skip' && giverOf(c, id) === 1 && l.effect?.stage === 2 && meatFight(c, 2))
    expect(found, '找得到第 1 段現實面給代勞、對第 2 段的生成委託').toBeDefined()
    const { c, id } = found!
    g.launch('commission', { def: c }, ORIGIN)
    enter(g)
    clearEvents(g)
    const r = await clearStage(g, { between: () => clearEvents(g) })
    expect(r.lost).toBeNull()
    clearEvents(g)
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face' })
    expect((runOf(g).links as Rec[]).map((l) => l.id)).toContain(id)
    // 選路時的預覽：代勞對這一段生效，出發站在守衛旁邊（介面照它寫代勞的提示）
    g.commit(chooseFace(g.k, g.state, 'meat'))
    expect(commissionView(g.k, g.state)!.preview).toMatchObject({ skip: 'guard' })
    const reports = enter(g)
    const br = branchOf(reports)
    const name = (c.links as Rec)[id].name as string
    expect(br.outcome.summary).toContain(`連動生效：${name}。`)
    expect(br.outcome.summary).toContain('不必探索，直接到了遭遇的地方。')
    const ext = instOf(g).ext as Rec
    expect(ext.direct).toBe(true)
    // 站在崗位上下左右相鄰的一格、跳「要先動手嗎」（我方先機）
    const post = ext.guards.main.members[0].post as string
    const sheet = (g.k.content.get('special_map', (c.stages as Rec[])[1].faces.meat.map as string) as Rec).sheets.find((x: Rec) => x.id === g.state.maps.at!.sheet) as Rec
    const at = (sheet.cells as Rec[]).find((m) => m.id === post)!.at as Pt
    expect(dist(here(g), at)).toBe(1)
    expect(ext.contact).toMatchObject({ how: 'direct' })
    expect(commissionView(g.k, g.state)!.links.find((l) => l.id === id)).toMatchObject({ stage: 2, used: true })
  })

  it('4325 正式包的生成委託：拿到減壓（對現實面）的那一段，遭遇少一個、起始警戒的明細多一筆「連動「<名字>」讓警戒降低（−10）」，日誌摘要寫「連動生效：<名字>。」', () => {
    const g = formalGame(11)
    const found = findGen(g, (c, _id, l) => l.type === 'ease' && l.effect?.alert_start === -10 && meatFight(c, l.effect.stage) && ((c.stages as Rec[])[l.effect.stage - 1].faces.meat.encounter as unknown[]).length >= 3)
    expect(found, '找得到對現實面打倒守衛的段減壓的生成委託').toBeDefined()
    const { c, id, l } = found!
    const s = l.effect.stage as number
    g.launch('commission', { def: c }, ORIGIN)
    jump(g, s, { alert: 30, links: [{ id, from: s - 1, face: 'meat' }] })
    const br = branchOf(enter(g))
    clearEvents(g)
    const name = l.name as string
    expect(br.outcome.summary).toContain(`連動生效：${name}。`)
    const run = runOf(g)
    expect(run.alert_parts).toContainEqual(expect.objectContaining({ why: 'link', n: -10, text: `連動「${name}」讓警戒降低（-10）` }))
    // 遭遇少一個（照人數縮減之前）
    const enc = ((c.stages as Rec[])[s - 1].faces.meat.encounter as unknown[]).length
    expect(br.narration?.results).toContain(`守備只剩 ${enc - 1} 個。`)
    // 沒拿到連動的同一段：沒有這幾句、起始警戒照舊
    const g2 = formalGame(11)
    g2.launch('commission', { def: c }, ORIGIN)
    jump(g2, s, { alert: 30 })
    const plain = branchOf(enter(g2))
    clearEvents(g2)
    expect(plain.outcome.summary).not.toContain('連動生效')
    expect(plain.narration?.results ?? []).not.toContain(`守備只剩 ${enc - 1} 個。`)
    expect(runOf(g2).start_alert - run.start_alert, '起始警戒少 10').toBe(10)
  })

  it('4326 代勞的那一段沒有守衛（生成的討債最後一段是動手的檢定，不放主遭遇）：出發站在 ★ 上下左右相鄰的一格，日誌摘要寫「不必探索，直接到了目標的地方。」，不跳遭遇卡（以前是站到空的崗位旁邊）；選路時的預覽 preview.skip 是 goal', () => {
    const g = formalGame(11)
    const found = findGen(g, (c, _id, l) => l.type === 'skip' && l.effect?.stage === (c.stages as Rec[]).length && (c.stages as Rec[]).at(-1)!.faces.meat?.goal?.kind === 'check')
    expect(found, '找得到代勞對最後一段（動手的檢定）的生成委託').toBeDefined()
    const { c, id, l } = found!
    const s = l.effect.stage as number
    g.launch('commission', { def: c }, ORIGIN)
    jump(g, s, { links: [{ id, from: s - 1, face: 'meat' }] })
    g.commit(chooseFace(g.k, g.state, 'meat'))
    expect(commissionView(g.k, g.state)!.preview).toMatchObject({ skip: 'goal' })
    const br = branchOf(enter(g))
    clearEvents(g)
    expect(br.outcome.summary).toContain(`連動生效：${l.name}。`)
    expect(br.outcome.summary).toContain('不必探索，直接到了目標的地方。')
    expect(br.outcome.summary).not.toContain('直接到了遭遇的地方')
    const ext = instOf(g).ext as Rec
    expect(ext.direct).toBeUndefined()
    expect(ext.contact).toBeUndefined()
    const star = commissionView(g.k, g.state)!.goal!.at!
    expect(g.state.maps.at!.sheet).toBe(star.sheet)
    expect(dist(here(g), star.at)).toBe(1)
    expect(checkBlock(g.k, g.state)).toMatch(/^要先走到/)
  })
})

// ===================================================================================================================
// ③ ★ 的判定（照舊；SITES 12.5 節「每一段的目標」）
// ===================================================================================================================

describe('0lf-A ③ 站上 ★ 還是旁邊一格', () => {
  it('4327 走到（reach）與動手的檢定（check）只算站上 ★：站在 ★ 旁邊一格不算做完、也還不能動手；站上去才做完（走到）或能按動手（檢定）', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_lfa' }, ORIGIN)
    enter(g)
    const map = runOf(g).map as string
    const stand = (at: Pt) => commit(g, [{ op: 'map.at', to: { map, sheet: 'up', x: at[0], y: at[1] } }])
    stand([5, 2])
    expect(runOf(g).stage, 'X1 (6,2) 旁邊一格不算').toBe(1)
    stand([6, 2])
    expect(runOf(g).stage).toBe(2)
    // 第 3 段（上層的 T1，動手的檢定）
    const g2 = setup()
    g2.launch('commission', { def: 'cm_lfa' }, ORIGIN)
    jump(g2, 3)
    enter(g2)
    const map2 = runOf(g2).map as string
    commit(g2, [{ op: 'map.at', to: { map: map2, sheet: 'up', x: 3, y: 2 } }])
    expect(checkBlock(g2.k, g2.state)).toBe('要先走到櫃子才能動手。')
    commit(g2, [{ op: 'map.at', to: { map: map2, sheet: 'up', x: 2, y: 2 } }])
    expect(checkBlock(g2.k, g2.state)).toBeNull()
  })
})

// ===================================================================================================================
// 正式包的工具
// ===================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 蜂巢出身、照建議的裝備與橋建角（和 0la-A、0eh 的測試同一份）。 */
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
/** 第幾個階段的哪一面給這個連動（face.gives）；只看現實面。沒有是 0。 */
const giverOf = (c: Rec, id: string): number => (c.stages as Rec[]).findIndex((s) => s.faces.meat?.gives === id) + 1
/** 第 n 段的現實面是打倒守衛（沒寫目標或寫 fight）、有遭遇。 */
const meatFight = (c: Rec, n: number): boolean => {
  const m = (c.stages as Rec[])[n - 1]?.faces.meat as Rec | undefined
  return !!m && (m.goal === undefined || m.goal.kind === 'fight') && ((m.encounter as unknown[] | undefined)?.length ?? 0) > 0
}
/** 照中間人、種子的順序找第一件合條件的生成委託與連動。 */
function findGen(g: Game, ok: (c: Rec, id: string, l: Rec) => boolean): { c: Rec; id: string; l: Rec } | undefined {
  for (const fixer of g.k.content.list<FixerEntry>('fixer')) {
    for (let i = 0; i < 20; i++) {
      const c = generateTrace(g.k, g.state, { fixer, seed: `lf-a/${i}` }).offer?.commission as Rec | undefined
      if (!c) continue
      for (const [id, l] of Object.entries(c.links as Record<string, Rec>)) if (ok(c, id, l)) return { c, id, l }
    }
  }
  return undefined
}
