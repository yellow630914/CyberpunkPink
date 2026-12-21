// 白箱測試：ui/src/stores/saves.ts（存檔的格子；M0-ui-engine 第五節第 3 步改成引擎存檔＋舊系統的資料）。
// 規格：dev/invariants.md 第 6、12 條；dev/adr/0005（舊的假存檔作廢）；UI 第 15 節（讀檔與存檔）。

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSaves } from './saves'
import { useGame } from './game'
import { useEngine } from './engine'

import { memorySaveStorage, setSaveStorage, LEGACY_KEYS } from '../lib/saveStore'

// 存檔放 IndexedDB（0ke-S）；測試沒有 IndexedDB，用記憶體版（同一個介面），可以讓它寫入失敗。舊版的 localStorage 用假的。
let db = memorySaveStorage()
const legacy = new Map<string, string>()
const fakeLocal = {
  getItem: (k: string) => legacy.get(k) ?? null,
  setItem: (k: string, v: string) => { legacy.set(k, v) },
  removeItem: (k: string) => { legacy.delete(k) },
}
const json = (v: unknown) => JSON.stringify(v)
const ids = () => [...db.rows.keys()].sort()
/** 建 store 並等它讀完 */
async function open() { const s = useSaves(); await s.whenReady; return s }

beforeEach(() => {
  legacy.clear()
  db = memorySaveStorage()
  setSaveStorage(db)
  ;(globalThis as { localStorage?: unknown }).localStorage = fakeLocal
  setActivePinia(createPinia())
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; setSaveStorage() })

describe('格子的讀取', () => {
  it('UI 第 15 節：瀏覽器裡沒有東西時，三個存檔格與兩個自動存檔格都是空的；讀完之前 ready 是 false', async () => {
    const s = useSaves()
    expect(s.ready).toBe(false)
    await s.whenReady
    expect(s.ready).toBe(true)
    expect(s.slots).toEqual([null, null, null])
    expect(s.autos).toEqual([null, null])
  })

  it('沒有 localStorage（私密視窗、節點環境）：格子是空的，不丟例外', async () => {
    delete (globalThis as { localStorage?: unknown }).localStorage
    expect((await open()).slots).toEqual([null, null, null])
  })

  it('IndexedDB 讀不出來：ready 還是會變 true、留下原因、格子是空的；清圖不刪任何東西', async () => {
    db.getAll = async () => { throw new Error('denied') }
    const s = await open()
    expect(s.ready).toBe(true)
    expect(s.loadError).toMatch(/讀不到/)
    expect(await s.pruneImages()).toBe(0)
  })

  it('一格一筆：存在 slot-1 的讀回第 2 格，其餘補成空的', async () => {
    db.rows.set('slot-1', { id: 'slot-1', label: 'a', data: 'x' })
    const s = await open()
    expect(s.slots).toEqual([null, { slot: 1, label: 'a', data: 'x', savedAt: undefined }, null])
  })

  it('dev/adr/0005：舊的假存檔格子（cpp-ui-saves-v1）不讀、也不刪', async () => {
    legacy.set('cpp-ui-saves-v1', json([{ slot: 0, label: '舊的', data: 'x' }]))
    const s = await open()
    expect(s.slots).toEqual([null, null, null])
    await s.saveTo(1)
    expect(legacy.get('cpp-ui-saves-v1')).toBe(json([{ slot: 0, label: '舊的', data: 'x' }]))
  })
})

describe('從 localStorage 搬到 IndexedDB（0ke-S）', () => {
  it('不變式 3755：第一次啟動把舊的四個鍵搬進 IndexedDB（一份一筆），成功後刪掉 localStorage 的鍵', async () => {
    legacy.set(LEGACY_KEYS.slots, json([{ slot: 0, label: 'm0', data: 'd0', savedAt: 't0' }, null, { slot: 2, label: 'm2', data: 'd2' }]))
    legacy.set(LEGACY_KEYS.autos, json([{ slot: 0, label: 'a0', data: 'da0' }, { slot: 1, label: 'a1', data: 'da1' }]))
    legacy.set(LEGACY_KEYS.quick, json({ slot: 0, label: 'q', data: 'dq' }))
    legacy.set(LEGACY_KEYS.current, json({ slot: 0, label: 'c', data: 'dc' }))
    const s = await open()
    expect(s.slots.map((x) => x?.label ?? null)).toEqual(['m0', null, 'm2'])
    expect(s.slots[0]?.savedAt).toBe('t0')
    expect(s.autos.map((x) => x?.label)).toEqual(['a0', 'a1'])
    expect(s.quick?.label).toBe('q')
    expect(s.current?.label).toBe('c')
    expect(ids()).toEqual(['auto-0', 'auto-1', 'current', 'quick', 'slot-0', 'slot-2'])
    expect(db.rows.get('slot-0')!.data).toBe('d0')
    expect([...legacy.keys()]).toEqual([])
  })

  it('不變式 3756：IndexedDB 寫不進去時舊資料留在 localStorage（不刪），下次啟動再搬', async () => {
    legacy.set(LEGACY_KEYS.quick, json({ slot: 0, label: 'q', data: 'dq' }))
    db.failWrites = true
    const s = await open()
    expect(s.quick).toBeNull()
    expect(legacy.has(LEGACY_KEYS.quick)).toBe(true)
    db.failWrites = false
    setActivePinia(createPinia())
    expect((await open()).quick?.label).toBe('q')
    expect(legacy.has(LEGACY_KEYS.quick)).toBe(false)
  })

  it('壞掉的舊資料不搬也不刪、不丟例外；IndexedDB 已有的格子不被舊資料蓋掉', async () => {
    legacy.set(LEGACY_KEYS.slots, '{壞掉')
    legacy.set(LEGACY_KEYS.quick, json({ slot: 0, label: '舊', data: 'old' }))
    db.rows.set('quick', { id: 'quick', label: '新', data: 'new' })
    const s = await open()
    expect(s.quick?.label).toBe('新')
    expect(legacy.get(LEGACY_KEYS.slots)).toBe('{壞掉')
    expect(legacy.has(LEGACY_KEYS.quick)).toBe(false)
  })
})

describe('存檔', () => {
  it('saveTo：寫進格子與 IndexedDB（slot-2 一筆，存檔文字原樣、沒有再包一層）；標籤用這一局的時間與地點', async () => {
    const s = await open()
    expect(await s.saveTo(2)).toBeNull()
    expect(s.slots[2]).toMatchObject({ slot: 2, label: expect.stringMatching(/^第 14 天 17:20・/) })
    expect(db.rows.get('slot-2')!.data).toBe(s.slots[2]!.data)
    expect(JSON.parse(db.rows.get('slot-2')!.data).format).toBe('cyberpunkpink-ui-save')
    expect(ids()).toEqual(['slot-2'])
  })

  it('不變式 3757：saveTo 寫不進瀏覽器：回傳一句話、格子維持原樣（不是只在記憶體裡有）', async () => {
    const s = await open()
    await s.saveTo(0)
    const before = s.slots[0]!.data
    useGame().advance(60)
    db.failWrites = true
    expect(await s.saveTo(0)).toMatch(/存不了/)
    expect(s.slots[0]!.data).toBe(before)
    expect(await s.saveTo(1)).toMatch(/存不了/)
    expect(s.slots[1]).toBeNull()
    expect(db.rows.get('slot-0')!.data).toBe(before)
  })

  it('autosave：最新的在第一格，只留兩份', async () => {
    startGame() // 0lm-a：沒有主角的局不存、也不讀（標題畫面沒有東西可以存）
    const s = await open()
    const g = useGame()
    await s.autosave()
    g.advance(60)
    await s.autosave()
    g.advance(60)
    await s.autosave()
    expect(s.autos.map((a) => a?.label.split('・')[0])).toEqual(['第 1 天 10:00', '第 1 天 09:00'])
    expect(ids()).toEqual(['auto-0', 'auto-1'])
  })

  it('不變式 3758：autosave 寫不進瀏覽器：不丟例外、回傳 false、自動格維持原樣', async () => {
    startGame() // 0lm-a：沒有主角的局不存、也不讀（標題畫面沒有東西可以存）
    const s = await open()
    await s.autosave()
    const before = s.autos[0]!.data
    db.failWrites = true
    expect(await s.autosave()).toBe(false)
    expect(s.autos[0]!.data).toBe(before)
    expect(s.autos[1]).toBeNull()
  })

  it('remove：清掉一格並寫回瀏覽器；寫不進去時格子還在', async () => {
    const s = await open()
    await s.saveTo(0)
    db.failWrites = true
    expect(await s.remove(0)).toMatch(/存不了/)
    expect(s.slots[0]).not.toBeNull()
    db.failWrites = false
    expect(await s.remove(0)).toBeNull()
    expect(s.slots[0]).toBeNull()
    expect(db.rows.has('slot-0')).toBe(false)
  })

  it('不變式 3759：自動存檔可以刪除；刪第一份後第二份往前補，下一次自動存檔不會丟掉它', async () => {
    startGame() // 0lm-a：沒有主角的局不存、也不讀（標題畫面沒有東西可以存）
    const s = await open()
    const g = useGame()
    await s.autosave()
    g.advance(60)
    await s.autosave()
    const second = s.autos[1]!.data
    expect(await s.removeAuto(0)).toBeNull()
    expect(s.autos[0]!.data).toBe(second)
    expect(s.autos[1]).toBeNull()
    expect(ids()).toEqual(['auto-0'])
    g.advance(60)
    await s.autosave()
    expect(s.autos[1]!.data).toBe(second)
    db.failWrites = true
    expect(await s.removeAuto(1)).toMatch(/存不了/)
    expect(s.autos[1]!.data).toBe(second)
  })

  it('重新整理（新的 store 從 IndexedDB 讀）：四種存檔都還在', async () => {
    const s = await open()
    startGame()
    await s.saveTo(1)
    await s.autosave()
    await s.quickSaveResult()
    await s.saveCurrent()
    setActivePinia(createPinia())
    const t = await open()
    expect(t.slots[1]?.data).toBe(s.slots[1]!.data)
    expect(t.autos[0]?.data).toBe(s.autos[0]!.data)
    expect(t.quick?.data).toBe(s.quick!.data)
    expect(t.current?.data).toBe(s.current!.data)
  })
})

describe('讀檔', () => {
  it('不變式第 6 條：存檔再讀檔，引擎的狀態一模一樣，舊系統的資料也回來', async () => {
    startGame() // 0lm-a：沒有主角的局不存、也不讀（標題畫面沒有東西可以存）
    const s = await open()
    const g = useGame()
    const e = useEngine()
    g.hostility['緋櫻'] = 70
    const engineBefore = json(e.state)
    await s.saveTo(0)
    g.advance(90)
    g.money.cash -= 100
    g.hostility['緋櫻'] = 10
    expect(s.loadFrom('slots', 0)).toBeNull()
    expect(json(e.state)).toBe(engineBefore)
    expect(g.hostility['緋櫻']).toBe(70)
  })

  it('loadFrom：空的格子回傳一句話', async () => {
    const s = await open()
    expect(s.loadFrom('slots', 1)).toBe('這一格是空的。')
    expect(s.loadFrom('autos', 0)).toBe('這一格是空的。')
  })

  it('不變式第 6 條；dev/adr/0005：舊的假存檔讀不了，兩邊的狀態都不變', async () => {
    const s = await open()
    const g = useGame()
    const e = useEngine()
    const before = json(e.state)
    const legacyBefore = json(g.serialize())
    expect(s.loadRaw(json({ format: 'cyberpunkpink-save', version: 2, state: { day: 3 } }))).toMatch(/作廢/)
    expect(json(e.state)).toBe(before)
    expect(json(g.serialize())).toBe(legacyBefore)
  })

  it('不變式第 6 條：外層對但引擎那一份壞掉，回傳引擎的錯誤，舊系統的資料不動', async () => {
    const s = await open()
    const g = useGame()
    const e = useEngine()
    const raw = JSON.parse(s.pack('手動').raw)
    raw.engine = '壞掉的引擎存檔'
    raw.legacy.hostility = { 緋櫻: 1 }
    const before = json(e.state)
    const legacyBefore = json(g.serialize())
    expect(s.loadRaw(json(raw))).toMatch(/不是存檔/)
    expect(json(e.state)).toBe(before)
    expect(json(g.serialize())).toBe(legacyBefore)
  })

  it('不變式第 12 條；UI 第 14 節：舊系統那一份有低於 18 的年齡，整筆拒絕，兩邊都不動', async () => {
    const s = await open()
    const g = useGame()
    const e = useEngine()
    const raw = JSON.parse(s.pack('手動').raw)
    raw.legacy.party = [{ name: 'x', age: 16 }]
    const before = json(e.state)
    expect(s.loadRaw(json(raw))).toMatch(/低於 18/)
    expect(json(e.state)).toBe(before)
    expect(json(g.party)).not.toContain('"age":16')
  })

  it('讀檔之後只有引擎存檔裡的報告：舊系統的錢和引擎一致時，讀檔不多出一份帳', async () => {
    startGame() // 0lm-a：沒有主角的局不存、也不讀（標題畫面沒有東西可以存）
    const s = await open()
    const e = useEngine()
    const raw = s.pack('手動').raw
    const n = e.state.reports.length
    expect(s.loadRaw(raw)).toBeNull()
    expect(e.state.reports).toHaveLength(n)
    expect(e.canUndo).toBe(false)
  })
})

// 0f7：最近一局（重新整理不掉進度、繼續接上次玩的同一個角色）
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
/** 開一局有主角的（最近一局只在有主角時寫） */
function startGame() {
  const e = useEngine()
  e.newGame({ seed: 7 })
  e.createCharacter(DRAFT)
  expect(e.hasCharacter).toBe(true)
}

describe('最近一局（0f7）', () => {
  beforeEach(() => startGame())

  it('還沒有主角（標題畫面、建角中）不寫，免得蓋掉上一局', async () => {
    db.rows.clear()
    useEngine().newGame({ seed: 8 })
    const s = await open()
    expect(await s.saveCurrent()).toBe(false)
    expect(db.rows.has('current')).toBe(false)
  })

  it('saveCurrent：寫進固定的鍵，能用 loadFrom("current") 讀回；不佔手動格與自動格', async () => {
    const s = await open()
    const g = useGame()
    const e = useEngine()
    expect(s.current).toBeNull()
    expect(await s.saveCurrent()).toBe(true)
    expect(db.rows.has('current')).toBe(true)
    expect(s.slots).toEqual([null, null, null])
    expect(s.autos).toEqual([null, null])
    const before = json(e.state)
    g.advance(90)
    expect(s.loadFrom('current', 0)).toBeNull()
    expect(json(e.state)).toBe(before)
  })

  it('重新整理之後（新的 store 從瀏覽器讀）還在，而且是最後寫的那一份', async () => {
    const s = await open()
    const g = useGame()
    await s.saveCurrent()
    g.advance(60)
    await s.saveCurrent()
    const label = s.current!.label
    setActivePinia(createPinia())
    expect((await open()).current?.label).toBe(label)
  })

  it('空的時候 loadFrom 回傳一句話', async () => {
    expect((await open()).loadFrom('current', 0)).toBe('這一格是空的。')
  })

  it('瀏覽器存不了：不丟例外，留下原因，寫得進去時清掉', async () => {
    const s = await open()
    db.failWrites = true
    expect(await s.saveCurrent()).toBe(false)
    expect(s.currentWarning).toMatch(/存不了/)
    db.failWrites = false
    expect(await s.saveCurrent()).toBe(true)
    expect(s.currentWarning).toBeNull()
  })

  it('flushCurrent：狀態變了（走了一步）之後，離開頁面時立刻寫', async () => {
    const s = await open()
    const g = useGame()
    g.advance(30)
    await Promise.resolve()
    await s.flushCurrent()
    expect(s.current?.label).toContain(g.timeLabel)
  })

  it('開新局之前：最近一局備份進自動格第一格；同一份不重複存；自動格仍只有兩份', async () => {
    const s = await open()
    const e = useEngine()
    await s.saveCurrent()
    const old = s.current!
    e.newGame({ seed: 9 })
    expect(await s.backupCurrent()).toBe(true)
    expect(s.autos[0]?.data).toBe(old.data)
    expect(s.autos).toHaveLength(2)
    expect(await s.backupCurrent()).toBe(false)
    expect(db.rows.get('auto-0')!.data).toBe(old.data)
  })

  it('讀別格存檔之前不備份（使用者裁決）', async () => {
    const s = await open()
    await s.saveCurrent()
    await s.saveTo(0)
    expect(s.loadFrom('slots', 0)).toBeNull()
    expect(s.autos).toEqual([null, null])
  })

  it('沒有最近一局時開新局：不備份', async () => {
    const s = await open()
    db.rows.clear()
    setActivePinia(createPinia())
    const s2 = await open()
    useEngine().newGame({ seed: 10 })
    await Promise.resolve()
    await s2.backupCurrent()
    expect(s2.autos).toEqual([null, null])
    void s
  })
})
