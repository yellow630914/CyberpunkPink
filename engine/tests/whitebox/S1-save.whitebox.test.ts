// 白箱 S1（dev/work/long-run-2026-12-23.md 第二節）：shell/save.ts、shell/undo.ts，與 Game 的存檔、讀檔、回到快照的錯誤路徑。
// 不變式 4428。找到的錯寫在 dev/reports/whitebox/S1.md；測試名帶報告裡的編號。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { Game, SAVE_FORMAT, SAVE_VERSION, UndoStack, blankState, markersInLayout, packSave, saveMeta, unpackSave, validateState } from '../../src'
import { originIdOf, sanitizeSaveImages } from '../../src/shell/save'
import { makeCityGame, makeGame, makePack, makeState, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>
const note = (o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'action', action: 's1.note', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '做了一件事。' }, ...o })

/** 一份存檔的物件，改掉幾樣再變回文字。 */
function edited(raw: string, edit: (state: Rec, file: Rec) => void): string {
  const file = JSON.parse(raw) as Rec
  edit(file.state as Rec, file)
  return JSON.stringify(file)
}
/** 舊版的存檔：狀態照現在的，版本改舊，再照 edit 改。 */
const oldSave = (version: number, edit: (state: Rec) => void): string => edited(packSave(makeState(), saveMeta(makeState(), 'manual', '')), (s, f) => {
  f.version = version
  edit(s)
})
const opened = (raw: string): { state: GameState; fromVersion: number } => {
  const r = unpackSave(raw)
  if (!r.ok) throw new Error(r.error)
  return { state: r.file.state, fromVersion: r.fromVersion }
}

describe('S1 舊版的存檔升上來（不變式 4428；MIGRATION「敘事、狀態與介面」；dev/adr/0022 甲一第 3 項）', () => {
  it('第 4 版：NPC 的日子三鍵與穿著鎖搬進存檔規則，搬完刪掉舊的鍵，ext 其餘不動', () => {
    const { state, fromVersion } = opened(oldSave(4, (s) => {
      delete s.logArchive
      s.ext = { npcs: { life: { npcLifeEvery: 3, npcLifeIntimate: false }, keep: 1 }, gear: { dress_lock: false, worn: { a: 1 } }, other: { x: 2 } }
    }))
    expect(fromVersion).toBe(4)
    expect(state.version).toBe(SAVE_VERSION)
    expect(state.rules.dressLock).toBe(false)
    expect(state.ext).toEqual({ npcs: { keep: 1 }, gear: { worn: { a: 1 } }, other: { x: 2 } })
    expect(state.logArchive.entries).toEqual([])
  })

  it('第 4 版：life 不是物件、規則與 ext 不是物件、dress_lock 開著——不丟錯，壞的回預設', () => {
    const bad = opened(oldSave(4, (s) => { s.ext = { npcs: { life: 'x' }, gear: { dress_lock: true } } })).state
    expect(bad.ext).toEqual({ npcs: {}, gear: {} })
    expect(bad.rules.dressLock).toBe(true)
    const none = opened(oldSave(4, (s) => { s.rules = 'x'; s.ext = [] })).state
    expect(none.rules).toEqual(blankState(0).rules)
    expect(none.ext).toEqual({})
    // npcs、gear 不是物件：原樣留著，讀檔不管它
    expect(opened(oldSave(4, (s) => { s.ext = { npcs: 3, gear: 'g' } })).state.ext).toEqual({ npcs: 3, gear: 'g' })
  })

  it('第 1 版：規則不是物件、沒有戰鬥與地圖的欄位照樣讀得進來', () => {
    const { state } = opened(oldSave(1, (s) => {
      s.rules = null
      for (const k of ['battle', 'maps', 'snapshots', 'meters', 'logArchive']) delete s[k]
    }))
    expect(state).toMatchObject({ battle: null, maps: { instances: {}, at: null }, snapshots: [], meters: {} })
    expect(state.rules.defeatMoneyLoss).toBe(1)
  })
})

describe('S1 存檔壞掉（不變式 4428；dev/invariants.md 第 6 條：讀檔失敗時狀態不變、回傳原因）', () => {
  it('檔案被截斷、空的、是別的東西：一句原因，這一局與能回退的步數都不動', () => {
    const { game } = makeGame()
    game.commit(note())
    const raw = game.save(), before = stateHash(game.state)
    for (const bad of [raw.slice(0, raw.length / 2), '', 'null', '[]', '"x"', '{}', JSON.stringify({ format: SAVE_FORMAT, version: 1.5, state: {} }), JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, state: [] })]) {
      expect(game.load(bad)).toMatch(/存檔/)
      expect(stateHash(game.state)).toBe(before)
      expect(game.undo.size).toBe(1)
    }
  })

  it('每一個最外層的欄位換成各種壞的型別：不是回原因就是讀得進來，不丟錯；回原因時這一局不動', () => {
    const { game } = makeGame()
    game.commit(note())
    const raw = game.save(), before = stateHash(game.state)
    const target = makeGame().game
    for (const key of Object.keys(JSON.parse(raw).state as Rec)) {
      for (const junk of [null, 5, -1, 'x', true, [], {}]) {
        const text = edited(raw, (s) => { s[key] = junk })
        expect(() => target.load(text), `${key} = ${JSON.stringify(junk)}`).not.toThrow()
        if (game.load(text) !== null) expect(stateHash(game.state), key).toBe(before)
        else {
          expect(validateState(game.state)).toEqual([])
          expect(game.load(raw)).toBeNull()
        }
      }
    }
  })

  it('maps、地圖實例的地點寫壞：列出是哪一個', () => {
    const at = (edit: (s: Rec) => void) => validateState((() => { const s = JSON.parse(JSON.stringify(makeState())) as Rec; edit(s); return s })()).join('；')
    expect(at((s) => { s.maps = 5 })).toContain('maps：要有 instances 與 at')
    expect(at((s) => { s.maps = { instances: {}, at: 'x', seq: 0 } })).toContain('maps：要有 instances 與 at')
    expect(at((s) => { s.maps = { instances: { m1: { id: 'm1', def: 'd', sheets: {}, gen: { map: { sheets: [null, { id: 'a' }] } }, place: 5 } }, at: null, seq: 1 } })).toContain('maps.instances.m1')
  })

  it('S1-5：日誌、任務鏈的清單裡有一筆是 null 的存檔：那一筆略過，讀得進來、之後提交得了、日誌畫得出來（不變式 4462）', async () => {
    const { game } = makeGame()
    const r = await game.commitNarrated(note(), { mode: 'new' })
    const kept = game.state.reports.map((x) => x.id)
    expect(game.load(edited(game.save(), (s) => { (s.reports as unknown[]).unshift(null, {}); (s.chains as unknown[]).unshift(null, 5) }))).toBeNull()
    expect(game.state.reports.map((x) => x.id)).toEqual(kept)
    expect(game.state.chains.every((c) => typeof c.id === 'string')).toBe(true)
    expect(() => game.commit(note())).not.toThrow()
    expect(() => game.textInfo(r.reports[0]!.id)).not.toThrow()
  })

  it('S1-5：任務鏈細節的步驟不是清單的存檔：讀進來之後日誌要畫得出來，或擋下', async () => {
    const { game } = makeGame()
    const r = await game.commitNarrated(note(), { mode: 'new' })
    const err = game.load(edited(game.save(), (s) => { for (const c of s.chains as Rec[]) c.detail = { steps: 'x' } }))
    if (err === null) expect(() => game.textInfo(r.reports[0]!.id)).not.toThrow()
  })

  it('S1-5：主角、隊伍指到物件原型上的名字（constructor）要算「不在 actors 裡」', () => {
    const { game } = makeGame()
    expect(game.load(edited(game.save(), (s) => { s.pc = 'constructor'; s.party = [] }))).toMatch(/主角不在/)
  })

  it('S1-5：站的那一張圖在地圖裡查不到（maps.at.sheet 壞掉）：讀進來之後地圖要畫得出來，或擋下', () => {
    const { game } = makeCityGame()
    expect(game.gridView()).not.toBeNull()
    const err = game.load(edited(game.save(), (s) => { ((s.maps as Rec).at as Rec).sheet = 'nope' }))
    if (err === null) expect(() => game.gridView()).not.toThrow()
  })
})

// ---- 人站在玩家的包帶來的地圖上，之後那個包拿掉了 ----
function mapOf(id: string): SpecialMapEntry {
  const sheet = { id: 'one', name: '一樓', size: [5, 3], layout: ['#####', 'E...#', '#####'] } as unknown as SheetDef
  const marks = markersInLayout(sheet)
  return { id, kind: 'block', size: sheet.size, sheets: [{ ...sheet, cells: marks.map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}` })) }] } as unknown as SpecialMapEntry
}
const base = (): ContentPack => ({ id: 'core', content: { special_map: [mapOf('map_home')] } as unknown as ContentPack['content'] })
const mine = () => makePack('player', { special_map: [mapOf('map_mine')] }, { id: 'mine', name: '我的包' })

describe('S1 拿掉世界包之後讀檔、換包（不變式 4428；DATA 15.5「不見或版本不同只提醒、不擋」）', () => {
  it('人站在內建的地圖上：包不見了只提醒，地圖照樣畫得出來', () => {
    const a = new Game({ content: [base()], packs: [mine()] })
    a.newGame({ seed: 1 })
    a.enterMap('map_home')
    const b = new Game({ content: [base()] })
    expect(b.load(a.save())).toBeNull()
    expect(b.loadReport.save!.missing).toEqual([{ id: 'mine', version: 1 }])
    expect(b.gridView()?.name).toBe('一樓')
  })

  for (const [what, use] of [['地圖要畫得出來（gridView）', (g: Game) => g.gridView()], ['要走得動或說明原因（gridMove）', (g: Game) => g.gridMove('east')]] as const) it(`不變式 4461 S1-1：人站在那個包的地圖上，讀檔成功之後${what}`, () => {
    const a = new Game({ content: [base()], packs: [mine()] })
    a.newGame({ seed: 1 })
    a.enterMap('map_mine')
    expect(a.gridView()?.name).toBe('一樓')
    const b = new Game({ content: [base()] })
    const err = b.load(a.save())
    // 擋下（一句原因）或讀進來之後能用，兩種都可以；不能讀進來卻整張地圖丟錯
    if (err === null) expect(() => use(b)).not.toThrow()
  })

  it('不變式 4461 S1-1：玩到一半把包拿掉（setPacks）也一樣', () => {
    const a = new Game({ content: [base()], packs: [mine()] })
    a.newGame({ seed: 1 })
    a.enterMap('map_mine')
    if (a.setPacks([]) === null) expect(() => a.gridView()).not.toThrow()
  })
})

describe('S1 存檔的摘要與帶著的圖（不變式 4428；GAME_DESIGN 第 9 節）', () => {
  it('出身是空字串、沒有 id 的物件：當沒有；查不到名字只放 id', () => {
    expect(originIdOf({ ext: { origin: '' } })).toBeUndefined()
    expect(originIdOf({ ext: { origin: { name: 'x' } } })).toBeUndefined()
    expect(originIdOf(undefined)).toBeUndefined()
    const s = makeState({ pc: { ext: { origin: { id: 'o_x' } } } })
    expect(saveMeta(s, 'auto', 't', undefined, () => undefined).pc).toEqual({ name: '測試主角', origin: 'o_x' })
  })

  it('images：形狀壞的筆丟掉、不擋讀檔；一筆都不剩就沒有這個欄位；空的清單不寫進存檔', () => {
    const good = { meta: { key: 'k', version: 'v1' }, data: 'data:x' }
    expect(sanitizeSaveImages([good, null, { meta: {}, data: 'x' }, { meta: good.meta, data: 5 }])).toEqual([good])
    expect(sanitizeSaveImages('x')).toEqual([])
    const { game } = makeGame()
    expect(game.save('manual', '', undefined, [])).toBe(game.save())
    const r = unpackSave(edited(game.save(), (_s, f) => { f.images = [null] }))
    expect(r.ok && 'images' in r.file).toBe(false)
  })
})

describe('S1 回退的堆疊（不變式 4428；GAME_DESIGN 第 9 節「回退最多 5 步」）', () => {
  it('空的時候 drop 什麼都不做；擠掉的那一步只放回去一次', () => {
    const u = new UndoStack(2)
    u.drop()
    expect(u.size).toBe(0)
    for (const l of ['a', 'b', 'c']) u.push(makeState(), l)
    expect(u.labels()).toEqual(['b', 'c'])
    u.drop()
    expect(u.labels()).toEqual(['a', 'b'])
    u.drop()
    expect(u.labels()).toEqual(['a'])
  })

  it('peek：只收 1～步數的整數', () => {
    const u = new UndoStack()
    u.push(makeState(), 'a')
    expect(u.peek(1)).not.toBeNull()
    for (const i of [0, 2, 1.5, -1, Number.NaN]) expect(u.peek(i)).toBeNull()
  })
})

describe('S1 回到快照（不變式 4428；SERIES 第 6 節；dev/adr/0016 第二節）', () => {
  it('沒有那一份、沒有那一種、快照壞了：一句原因，狀態與回退不動', () => {
    const { game } = makeGame()
    game.commit(note())
    const before = stateHash(game.state)
    expect(game.rewindTo('nope', { summary: 'x' })).toBe('沒有這份快照。')
    expect(game.rewindToKind('stage', 'x')).toContain('stage')
    expect(game.rewind('{', { summary: 'x' })).toMatch(/JSON/)
    expect(game.rewindToStage()).toMatch(/沒有在等/)
    expect(game.retryBattle()).toMatch(/快照/)
    expect(stateHash(game.state)).toBe(before)
    expect(game.undo.size).toBe(1)
  })

  it('快照比現在長（別的局、讀了更早的存檔）：不能用', () => {
    const { game } = makeGame()
    const short = game.save()
    game.commit(note())
    const long = game.save()
    expect(game.load(short)).toBeNull()
    expect(game.rewind(long, { summary: 'x' })).toMatch(/不是這一局更早的狀態/)
  })

  it('fresh：回去之後亂數接在現在的後面，不會擲出同一批骰', () => {
    const { game } = makeGame()
    const raw = game.save(), cursor = game.state.rng.cursor
    game.commit(note())
    expect(game.rewind(raw, { summary: '回去。', fresh: true })).toBeNull()
    expect(game.state.rng.cursor).toBeGreaterThan(cursor)
    expect(game.state.reports.map((r) => [r.action, !!r.retracted])).toEqual([['game.new', false], ['s1.note', true], ['rewind', false]])
    expect(game.undoSteps()).toBe(false)
  })
})
