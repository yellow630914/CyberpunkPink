// 0iw-B（dev/work/0iw-b.md；dev/adr/0120；DECISIONS 2026-12-16 ④）：分段的委託副本跨段記住開過的門。
// 一段做完時把那張地圖上打開的上鎖的門記進 Run.doors（地圖 id → 圖頁 id → 'x,y'），後面的段再開同一張地圖時寫回新的實例。
// 前半用測試自帶的最小假資料（兩張同樣版面的圖、三段各走一張）；後半用正式包的「押金」（fx_lian_c_1a）照玩家的路走到第 3 段。
// 不變式 3474–3479：見工單第三節，一條一個 it 的標題。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, Report } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { GridKernel } from '../../src/core'
import { Sheet, mapDef } from '../../src/core'
import { checkBlock, checkGoal, chooseBranch, chooseFace, commissionFeature, commissionView, readRun, replay, retreat } from '../../src/features/commission'
import { openedDoors } from '../../src/features/commission/doors'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { contactAct, contactView, doorView, exploreFeature, unlock, unlockBlock } from '../../src/features/explore'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questMarkers } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { TEST_COMBAT, fightOut, makeGame, walkTo } from '../../src/testkit'

type Rec = Record<string, any>
type Pt = [number, number]
vi.setConfig({ testTimeout: 300_000 })

// ===================================================================================================================
// 一、測試自帶的假資料
// ===================================================================================================================

/**
 * 一張 9×5 的小圖：左邊一間（入口 E1、門廳的桌子 T2、撤離點 X1、兩個遭遇點），右邊兩條走廊各隔一扇上鎖的門（(4,1) 通 T1、(4,3) 通 T3）。
 * 兩張地圖（A、B）版面一樣、id 不同：用來驗「不同地圖互不影響」。
 */
const HALL = {
  id: 'hall', name: '走廊', size: [9, 5],
  layout: ['#########', '#E1.%..T#', '#.T.#####', '#X2.%..T#', '#########'],
  cells: [
    { id: 'E1', at: [1, 1], mark: 'E', name: '大門' },
    { id: 'T1', at: [7, 1], mark: 'T', name: '北邊的盡頭' },
    { id: 'T2', at: [2, 2], mark: 'T', name: '門廳的桌子' },
    { id: 'X1', at: [1, 3], mark: 'X', name: '側門' },
    { id: 'T3', at: [7, 3], mark: 'T', name: '南邊的盡頭' },
  ],
  spots: [{ id: '!1', at: [2, 1], cover: 'dense' }, { id: '!2', at: [2, 3], cover: 'dense' }],
}
const MAP_A = { id: 'map_doors_a', name: '甲棟', kind: 'test_doors', size: [9, 5], sheets: [HALL] }
const MAP_B = { id: 'map_doors_b', name: '乙棟', kind: 'test_doors', size: [9, 5], sheets: [HALL] }
const NORTH: Pt = [4, 1]
const SOUTH: Pt = [4, 3]

const stage = (map: string, at: string) => ({ faces: { meat: { map, encounter: [], goal: { kind: 'reach', at }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } })
const COMMON = { kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {} }
/** 第 1 段甲棟（走到北邊，要過 (4,1)）→ 第 2 段乙棟（門廳的桌子，不必過門）→ 第 3 段甲棟（走到南邊，要過 (4,3)）。 */
const DEF = { id: 'cm_doors', name: '兩棟樓', ...COMMON, stages: [stage('map_doors_a', 'T1'), stage('map_doors_b', 'T2'), stage('map_doors_a', 'T3')] }
/** 另一件：第 1 段就在甲棟（門廳的桌子）。 */
const OTHER = { id: 'cm_doors_other', name: '另一件', ...COMMON, stages: [stage('map_doors_a', 'T2'), stage('map_doors_b', 'T2'), stage('map_doors_a', 'T2')] }

const SKILLS = ['mechanics', 'athletics', 'interface', 'stealth', 'negotiate', 'firearms'].map((id) => ({ id, attr: id === 'athletics' ? 'body' : id === 'interface' ? 'intellect' : 'tech', name: id, desc: `${id}。` }))
const PACK: ContentPack = {
  id: 'cm_0iw_b',
  content: {
    skill: SKILLS as never, faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }] as never,
    special_map: [MAP_A, MAP_B] as never, commission: [DEF, OTHER] as never,
  },
}
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5 } }
const ORIGIN = { by: 'fixer', ref: 'fx_1' }

function setup() {
  return makeGame({ features: [exploreFeature, TEST_COMBAT, commissionFeature], content: [PACK], pc: STRONG as never }).game
}
type G = ReturnType<typeof setup>
const kx = (g: G | Game) => g.k as unknown as GridKernel
const runOf = (g: G | Game) => readRun(g.state)!
/** 現在這一段的地圖實例上，那一格是什麼（套上實例改過的格子）。 */
function kindHere(g: G | Game, at: Pt): string {
  const run = runOf(g)
  const inst = g.state.maps.instances[run.map!]!
  const sheetId = g.state.maps.at!.sheet
  const def = mapDef(kx(g), inst.def).sheets.find((s) => s.id === sheetId)!
  return new Sheet(def, inst.sheets[sheetId]?.cells ?? {}).kindAt(at[0], at[1])
}
/** 選現實面、走 assault 進圖；回傳選路那一份報告。 */
function enterStage(g: G | Game): Report[] {
  g.commit(chooseFace(g.k, g.state, 'meat'))
  return g.commit(chooseBranch(g.k, g.state, 'assault'))
}
/** 站在門旁邊（上下左右）用 how 開門，沒過就再試；回傳最後一份報告。 */
function openDoor(g: G | Game, door: Pt, how: 'pick' | 'break' | 'hack'): Report[] {
  let out: Report[] = []
  for (let i = 0; i < 20 && unlockBlock(kx(g), g.state, door, how) === null; i++) out = g.commit(unlock(kx(g), g.state, door, how))
  expect(unlockBlock(kx(g), g.state, door, how)).toBe('那一格不是上鎖的門。')
  return out
}
/** 走到 to；路上被那扇門擋下就停在門前（walkTo 會丟錯，這裡不丟）。 */
const walk = (g: G | Game, to: Pt) => g.gridMove(to)

describe('0iw-B 假資料：同一件委託、同一張地圖，前面的段開過的門後面的段還開著', () => {
  it('不變式 3474 甲：第 1 段在甲棟撬開 (4,1)，做完時記進 Run.doors（地圖 id → 圖頁 → x,y）；第 3 段再開甲棟，(4,1) 一開始就是開的、(4,3) 照舊鎖著', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_doors' }, ORIGIN)
    expect(runOf(g).doors).toBeUndefined()
    // 第 1 段：甲棟，北邊的門擋路，撬開它再走到 T1
    enterStage(g)
    expect(kindHere(g, NORTH)).toBe('door_locked')
    const stopped = walk(g, [7, 1])
    expect(stopped.blocked?.at).toEqual([4, 1])
    openDoor(g, NORTH, 'pick')
    expect(kindHere(g, NORTH)).toBe('door')
    expect(openedDoors(g.k, g.state, runOf(g).map!)).toEqual({ hall: ['4,1'] })
    walk(g, [7, 1])
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face', doors: { map_doors_a: { hall: ['4,1'] } } })
    // 第 2 段：乙棟（版面一樣、id 不同）不受影響
    enterStage(g)
    expect(kindHere(g, NORTH)).toBe('door_locked')
    expect(kindHere(g, SOUTH)).toBe('door_locked')
    walk(g, [2, 2])
    expect(runOf(g)).toMatchObject({ stage: 3, step: 'face', doors: { map_doors_a: { hall: ['4,1'] } } })
    expect(runOf(g).doors!.map_doors_b).toBeUndefined()
    // 第 3 段：甲棟的新實例，北邊的門一開始就是開的；南邊沒開過，照舊鎖著
    const reports = enterStage(g)
    const branch = reports.find((r) => r.action === 'commission.branch')!
    expect(branch.narration?.results ?? []).toContain('前面的階段打開的那扇門還開著。')
    expect(kindHere(g, NORTH)).toBe('door')
    expect(kindHere(g, SOUTH)).toBe('door_locked')
    expect(doorView(kx(g), g.state, NORTH)).toMatchObject({ locked: false, opened: '門是開的' })
    expect(doorView(kx(g), g.state, SOUTH)).toMatchObject({ locked: true, opened: null })
    // 北邊直接走得過去（不必再開）；南邊照一般的門鎖擋下
    const north = walk(g, [6, 1])
    expect(north.status).toBe('applied')
    expect(north.blocked).toBeUndefined()
    expect(g.state.maps.at).toMatchObject({ x: 6, y: 1 })
  })

  it('不變式 3475 乙：怎麼開的都算（破門、駭開、拿著憑證或接管後走過去寫的都是同一個 { kind: door } 補丁）；本來就開著的門、用過的標記不算', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_doors' }, ORIGIN)
    enterStage(g)
    walk(g, [7, 1])
    openDoor(g, NORTH, 'break')
    const map = runOf(g).map!
    // 南邊的門：測試直接寫一個「接管之後走過去」會寫的補丁，另外加一個用過的標記
    g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'map.sheet', map, sheet: 'hall', cells: { '4,3': { kind: 'door' }, '2,2': { used: true } } }], outcome: { result: 'ok', summary: '測試' } })
    expect(openedDoors(g.k, g.state, map)).toEqual({ hall: ['4,1', '4,3'] })
  })

  it('不變式 3476 丙：存檔來回之後仍保持（Run.doors 跟著存檔走；第 3 段開的新實例照樣是開的）', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_doors' }, ORIGIN)
    enterStage(g)
    walk(g, [7, 1])
    openDoor(g, NORTH, 'pick')
    walk(g, [7, 1])
    enterStage(g)
    walk(g, [2, 2])
    expect(runOf(g)).toMatchObject({ stage: 3, step: 'face' })
    // 階段之間存檔，讀進一個新開的遊戲
    const raw = g.save()
    const h = setup()
    expect(h.load(raw)).toBeNull()
    expect(runOf(h).doors).toEqual({ map_doors_a: { hall: ['4,1'] } })
    enterStage(h)
    expect(kindHere(h, NORTH)).toBe('door')
    expect(kindHere(h, SOUTH)).toBe('door_locked')
    // 地圖裡再存一次、讀回來
    const inside = h.save()
    const i = setup()
    expect(i.load(inside)).toBeNull()
    expect(kindHere(i, NORTH)).toBe('door')
    expect(kindHere(i, SOUTH)).toBe('door_locked')
  })

  it('不變式 3477 丁：同一段重開地圖（撤離點離開再進）也照套前面的段記下的門；這一段裡才開的門不記（重來這一段）', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_doors' }, ORIGIN)
    enterStage(g)
    walk(g, [7, 1])
    openDoor(g, NORTH, 'pick')
    walk(g, [7, 1])
    enterStage(g)
    walk(g, [2, 2])
    enterStage(g)
    // 第 3 段：撬開南邊的門，然後從側門離開、再進去
    walk(g, [3, 3])
    openDoor(g, SOUTH, 'pick')
    expect(kindHere(g, SOUTH)).toBe('door')
    walk(g, [1, 3])
    g.commit(exploreFeature.useHere(kx(g), g.state, 'leave'))
    g.commit(replay(g.k, g.state))
    expect(kindHere(g, NORTH)).toBe('door')
    expect(kindHere(g, SOUTH)).toBe('door_locked')
    expect(runOf(g).doors).toEqual({ map_doors_a: { hall: ['4,1'] } })
  })

  it('不變式 3478 戊：換一件委託不繼承（做完一件、再接另一件用同一張地圖：門照版面鎖著，Run 沒有 doors）', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_doors' }, ORIGIN)
    enterStage(g)
    walk(g, [7, 1])
    openDoor(g, NORTH, 'pick')
    walk(g, [7, 1])
    enterStage(g)
    walk(g, [2, 2])
    enterStage(g)
    walk(g, [3, 3])
    openDoor(g, SOUTH, 'break')
    walk(g, [7, 3])
    expect(readRun(g.state), '第一件做完、副本收掉').toBeNull()
    // 另一件：第 1 段就在甲棟
    g.launch('commission', { def: 'cm_doors_other' }, ORIGIN)
    expect(runOf(g).doors).toBeUndefined()
    enterStage(g)
    expect(kindHere(g, NORTH)).toBe('door_locked')
    expect(kindHere(g, SOUTH)).toBe('door_locked')
    // 同一件再接一次也一樣
    walk(g, [2, 2])
    g.commit(retreat(g.k, g.state))
    g.launch('commission', { def: 'cm_doors' }, ORIGIN)
    expect(runOf(g).doors).toBeUndefined()
    enterStage(g)
    expect(kindHere(g, NORTH)).toBe('door_locked')
  })
})

// ===================================================================================================================
// 二、正式包的押金（fx_lian_c_1a）：第 2 段撬開的主管室門，第 3 段還開著
// ===================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const OFFICE_DOOR: Pt = [4, 2]
const PANTRY_DOOR: Pt = [4, 6]

/** 蜂巢出身、照建議的裝備與橋建角（和 0eh 的測試同一份）。 */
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

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
function formalGame(seed: number): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 照玩家的路接下「押金」（和 0eh 的測試同一條路）。 */
function takeDeposit(g: Game): void {
  if (g.state.location.block !== 'b_hive_atrium') { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === 'fx_lian')
  expect(mk?.at).toBeTruthy()
  expect(g.gridMove([mk!.at!.x, mk!.at!.y]).status).toBe('applied')
  clearEvents(g)
  expect(introView(g.k, g.state)?.quest).toBe('fx_lian')
  g.commit(acceptIntro(g.k, g.state))
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
  g.commit(actNode(g.k, g.state))
  clearEvents(g)
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
  g.commit(actNode(g.k, g.state))
  expect(readRun(g.state)!.def.id).toBe('fx_lian_c_1a')
}

function engageCard(g: Game): void {
  if (contactView(kx(g), g.state)) g.commit(contactAct(kx(g), g.state, 'engage'))
}

/** 主管室的門鎖著：破門（沒過就再試）；途中跳卡就選開戰打完。 */
async function breakOffice(g: Game): Promise<void> {
  for (let i = 0; i < 12 && unlockBlock(kx(g), g.state, OFFICE_DOOR, 'break') === null; i++) {
    g.commit(unlock(kx(g), g.state, OFFICE_DOOR, 'break'))
    clearEvents(g)
    engageCard(g)
    if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    clearEvents(g)
  }
}

/** 走到 ★，路上碰到守衛就打；主管室的門擋路就破門（第 2 段的 ★ 在主管室的辦公桌）。 */
async function reachStar(g: Game): Promise<void> {
  for (let i = 0; i < 6; i++) {
    const goal = commissionView(g.k, g.state)?.goal
    if (readRun(g.state)?.step !== 'play' || !goal?.at || goal.done) break
    try {
      walkTo(g, goal.at.at)
    } catch (e) {
      if (!String(e).includes('鎖著')) throw e
      await breakOffice(g)
      continue
    }
    clearEvents(g)
    engageCard(g)
    if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    clearEvents(g)
  }
}

function enterFormal(g: Game): Report[] {
  if (readRun(g.state)!.step === 'face') {
    g.commit(chooseFace(g.k, g.state, 'meat'))
    clearEvents(g)
  }
  const out = g.commit(chooseBranch(g.k, g.state, 'assault'))
  clearEvents(g)
  return out
}

describe('0iw-B 押金（fx_lian_c_1a）：第 2 段打開的主管室門，第 3 段還開著', () => {
  it('不變式 3479 己：前兩段照玩家的路走（第 2 段破門進主管室）；存檔來回之後進第 3 段，主管室的門是開的、(4,6) 照舊鎖著，直接走到保險櫃動得了手；做完之後再接一次押金，第 1 段的門照版面鎖著', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    for (const n of [1, 2]) {
      expect(readRun(g.state)!.stage).toBe(n)
      enterFormal(g)
      await reachStar(g)
      clearEvents(g)
    }
    const run = readRun(g.state)!
    expect(run).toMatchObject({ stage: 3, step: 'face' })
    expect(run.doors?.map_office_small?.office).toContain('4,2')
    expect(run.doors?.map_office_small?.office ?? []).not.toContain('4,6')

    // 存檔來回（讀進一個新開的遊戲）
    const h = newFormal()
    expect(h.load(g.save())).toBeNull()
    expect(readRun(h.state)!.doors).toEqual(run.doors)

    const reports = enterFormal(h)
    expect(reports.find((r) => r.action === 'commission.branch')?.narration?.results ?? []).toContain('前面的階段打開的那扇門還開著。')
    expect(readRun(h.state)).toMatchObject({ stage: 3, step: 'play' })
    expect(kindHere(h, OFFICE_DOOR)).toBe('door')
    expect(kindHere(h, PANTRY_DOOR)).toBe('door_locked')
    expect(doorView(kx(h), h.state, OFFICE_DOOR)).toMatchObject({ locked: false, opened: '門是開的' })
    expect(unlockBlock(kx(h), h.state, OFFICE_DOOR, 'pick')).toBe('那一格不是上鎖的門。')

    // 不必拿憑證、不必再開門：直接走到牆上的保險櫃，動手
    walkTo(h, 'T1')
    clearEvents(h)
    if (h.battle) expect((await fightOut(h))?.outcome).toBe('win')
    expect(checkBlock(h.k, h.state)).toBeNull()
    for (let i = 0; i < 12 && readRun(h.state)?.step === 'play'; i++) {
      h.commit(checkGoal(h.k, h.state))
      clearEvents(h)
      if (h.battle) await fightOut(h)
    }
    expect(readRun(h.state), '押金做完、副本收掉').toBeNull()

    // 新的一件（同一件委託再接一次）：不繼承
    h.launch('commission', { def: 'fx_lian_c_1a' }, { by: 'fixer', ref: 'test' })
    clearEvents(h)
    expect(readRun(h.state)!.doors).toBeUndefined()
    // 0la-C：第 1 段（找到人）改在倉庫，不再是小辦公室；進到第 2 段（上門）的小辦公室，兩扇門照版面鎖著
    expect(readRun(h.state)!.stage).toBe(1)
    enterFormal(h)
    await reachStar(h)
    clearEvents(h)
    expect(readRun(h.state)).toMatchObject({ stage: 2, step: 'face' })
    enterFormal(h)
    expect(kindHere(h, OFFICE_DOOR)).toBe('door_locked')
    expect(kindHere(h, PANTRY_DOOR)).toBe('door_locked')
  })
})
