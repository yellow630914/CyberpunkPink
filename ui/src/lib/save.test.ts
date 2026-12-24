import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { packSave, unpackSave, underageAt, migrateSave, SAVE_VERSION } from './save'
import { useGame } from '../stores/game'

describe('存檔的打包與讀回', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('整份狀態存了再讀回來一模一樣', () => {
    const g = useGame()
    g.money.acc = 1234
    g.learned.push('gun:看我的！')
    g.basics['bs_resolve'] = 7
    const raw = packSave(g.serialize(), g.saveMeta())
    const before = g.serialize()
    setActivePinia(createPinia())
    const g2 = useGame()
    expect(g2.money.acc).not.toBe(1234)
    const r = unpackSave<ReturnType<typeof g2.serialize>>(raw)
    expect(r.ok).toBe(true)
    if (r.ok) g2.hydrate(r.file.state)
    expect(g2.serialize()).toEqual(before)
    expect(g2.learned).toContain('gun:看我的！')
  })
  it('第一版的存檔照樣讀得回來', () => {
    const v1 = JSON.stringify({ day: 20, minutes: 600, money: { acc: 1, cash: 2, fav: 3 }, inventory: [], equip: {}, loc: { district: 'hive', block: '四號塔', pos: { x: 1, y: 2 }, facility: null }, npcs: {}, log: [] })
    const r = unpackSave(v1)
    expect(r.ok).toBe(true)
    // 讀進來時照 migrateSave 升到現在的版本：家園與子網補成 null（不動現在的）
    if (r.ok) { expect(r.file.version).toBe(4); expect((r.file.state as Record<string, unknown>).home).toBeNull() }
  })
  it('有低於 18 的年齡，整筆拒絕', () => {
    const bad = packSave({ npcs: { a: { age: 30 }, b: { age: 17 } } }, { label: '', day: 1, time: '', place: '', savedAt: '' })
    const r = unpackSave(bad)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('18')
    expect(underageAt({ x: [{ age: 16 }] })).toEqual(['x[0].age'])
  })
  it('格式不對、版本太新都讀不了', () => {
    expect(unpackSave('not json').ok).toBe(false)
    expect(unpackSave(JSON.stringify({ hello: 1 })).ok).toBe(false)
    expect(unpackSave(JSON.stringify({ format: 'cyberpunkpink-save', version: 99, state: {} })).ok).toBe(false)
  })
})

describe('第 3 版：家園跟著存檔與快照走', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('v2 的存檔升到現在（v4）：補上 home、subnet（舊欄位，null）與空的染色表', () => {
    const f = migrateSave({ format: 'cyberpunkpink-save', version: 2, meta: { label: '', day: 1, time: '', place: '', savedAt: '' }, state: { day: 3 } as Record<string, unknown> })
    expect(SAVE_VERSION).toBe(4)
    expect(f.version).toBe(4)
    expect(f.state).toMatchObject({ day: 3, home: null, subnet: null, dyes: {} })
  })
  it('舊存檔裡的家園欄位讀進來略過（家園搬進引擎之後不再存在畫面的 store），存出去的也不再有它', () => {
    const g = useGame()
    const state = { ...g.serialize(), home: { tier: 2, safehouses: ['container'] } }
    expect(() => g.hydrate(state)).not.toThrow()
    expect('home' in g.serialize()).toBe(false)
  })
  it('舊存檔裡的子網欄位讀進來略過（子網搬進引擎之後不再存在畫面的 store）', () => {
    const g = useGame()
    const state = { ...g.serialize(), subnet: { trace: 50 } }
    expect(() => g.hydrate(state)).not.toThrow()
    expect('subnet' in g.serialize()).toBe(false)
  })
})
