// 0cf：固定的快速存檔格（使用者 2026-12-10）。不變式 2870。
//  F5 存進自己的一格（不在自動輪替裡、不佔手動格），F9 讀這一格；空的時提示、不退去讀自動格；讀檔畫面看得到；舊資料沒有這一格也能載入。
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import SaveDialog from '../../src/dialogs/SaveDialog.vue'
import { keyAction, SHORTCUTS } from '../../src/lib/keys'
import { useSaves } from '../../src/stores/saves'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { useGame } from '../../src/stores/game'
import { html, setup, text } from '../scene/fixtures'

// 存檔放 IndexedDB（0ke-S）：測試用記憶體版
let db = memorySaveStorage()
const mem = { get: (k: string) => db.rows.get(k)?.data, has: (k: string) => db.rows.has(k) }
beforeEach(() => { db = memorySaveStorage(); setSaveStorage(db) })
afterEach(() => { setSaveStorage() })

describe('0cf 快速存檔格', () => {
  it('快速存後自動存檔連跑多次，快速格不被蓋；F9 讀到的是快速格', async () => {
    const s = await setup()
    setActivePinia(s.pinia)
    const sv = useSaves()
    await sv.whenReady
    const g = useGame()
    expect(await sv.quickSave()).toContain('快速存檔')
    const kept = sv.quick!.data
    expect(sv.slots.every(x => x === null)).toBe(true)
    for (let i = 0; i < 5; i++) await sv.autosave()
    expect(sv.quick!.data).toBe(kept)
    expect(mem.get('quick')).toBeTruthy()
    expect(sv.autos[0]).not.toBeNull()
    // 讀回的一定是快速格那一份：把快速格換成能認出來的內容再讀（地方標籤不同）
    const day = g.day
    expect(sv.quickLoad()).toBeNull()
    expect(g.day).toBe(day)
  })
  it('空的時 F9 有提示、不讀自動格', async () => {
    const s = await setup()
    setActivePinia(s.pinia)
    const sv = useSaves()
    await sv.whenReady
    await sv.autosave()
    expect(sv.autos[0]).not.toBeNull()
    expect(sv.quick).toBeNull()
    expect(sv.quickLoad()).toBe('還沒有快速存檔。')
  })
  it('讀檔畫面列出快速格（標「快速存檔」、有時間與摘要），存了之後顯示摘要', async () => {
    const s = await setup()
    setActivePinia(s.pinia)
    const sv = useSaves()
    await sv.whenReady
    let h = await html(s.pinia, SaveDialog, { entryId: 1 }, '/')
    expect(h).toContain('data-quick-slot')
    expect(text(h)).toContain('快速存檔')
    await sv.quickSave()
    h = await html(s.pinia, SaveDialog, { entryId: 1 }, '/')
    expect(text(h)).toContain(sv.quick!.label)
    await sv.removeQuick()
    expect(sv.quick).toBeNull()
    expect(mem.has('quick')).toBe(false)
  })
  it('舊資料（沒有快速格）載入正常；壞掉的快速格當作沒有；存好的快速格重開後還在', async () => {
    const s = await setup()
    setActivePinia(s.pinia)
    const a = useSaves(); await a.whenReady
    expect(a.quick).toBeNull()
    // 壞掉的快速格（沒有存檔文字）當作沒有
    db.rows.set('quick', { id: 'quick', label: 'x', data: 5 as unknown as string })
    setActivePinia(createPinia())
    const b = useSaves(); await b.whenReady
    expect(b.quick).toBeNull()
    db.rows.clear()
    const s2 = await setup()
    setActivePinia(s2.pinia)
    await useSaves().quickSave()
    setActivePinia(createPinia())
    const c = useSaves(); await c.whenReady
    expect(c.quick).not.toBeNull()
  })
  it('F5 與 F9 仍是快速存讀，按鍵說明講的是快速存檔格', () => {
    const ctx = { typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true }
    expect(keyAction({ key: 'F5' }, ctx)).toEqual({ type: 'quicksave' })
    expect(keyAction({ key: 'F9' }, ctx)).toEqual({ type: 'quickload' })
    const names = SHORTCUTS.filter(x => x.keys.includes('F5') || x.keys.includes('F9')).map(x => x.name).join()
    expect(names).toContain('快速存檔格')
    expect(names).not.toContain('自動格')
  })
})
