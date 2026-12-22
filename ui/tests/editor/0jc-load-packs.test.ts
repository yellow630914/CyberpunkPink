// 0jc：讀檔時把那一局開局用的玩家世界包套回去。包原樣套上，不檢查不過濾（最高準則）。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { WorldPack } from '@engine/src'
import { BASE_PACK } from '@engine/data'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'
import { memoryStorage } from '../../src/lib/packStore'

/** 沒有角色的格子讀不進來（0lm-a）：存讀檔的測試用建好的角色開局 */
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }

const mem = new Map<string, string>()
const fakeStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } }

/** 一個覆寫基本世界第一個 NPC 名字的玩家包（改過的內容看得見） */
const baseNpc = (BASE_PACK.content as unknown as { npc: Array<{ id: string; name: string }> }).npc[0]!
const pack = (id: string, name: string, version = 1): WorldPack => ({ format: 'cpp-worldpack', id, name: `包 ${id}`, version, role: 'player', content: { npc: [{ ...baseNpc, name }] } } as WorldPack)
const nameNow = (e: ReturnType<typeof useEngine>) => e.contentName('npc', baseNpc.id)

async function fresh(...stored: WorldPack[]) {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
  setActivePinia(createPinia())
  const ed = useEditor()
  const s = memoryStorage()
  for (const p of stored) await s.put(p)
  ed.useStorage(s)
  await ed.warm()
  return { ed, e: useEngine(), sv: useSaves(), ui: useUi() }
}

describe('0jc 讀檔套回世界包', () => {
  beforeEach(() => { setActivePinia(createPinia()) })

  it('不變式 3622、3625：用世界包開局、存檔、換成不疊包的 store（模擬重新整理）再讀：內容是世界包的，再存一次包的記錄還在', async () => {
    const mine = pack('mine', '改過的名字')
    const a = await fresh(mine)
    a.e.newGame({ seed: 5, draft: DRAFT, packs: [mine] })
    expect(nameNow(a.e)).toBe('改過的名字')
    const raw = a.sv.pack('手動').raw
    // 重新整理：新的 pinia、新的引擎，沒有疊任何包；瀏覽器裡的包還在
    const b = await fresh(mine)
    expect(nameNow(b.e)).toBe(baseNpc.name)
    expect(b.sv.loadRaw(raw)).toBeNull()
    expect(nameNow(b.e)).toBe('改過的名字')
    expect(b.e.state.packs).toEqual([{ id: 'mine', version: 1 }])
    expect(b.e.report.save).toEqual({ missing: [], changed: [] })
    expect(b.ui.toasts.length).toBe(0)
    // 再存一次還是那一包
    expect(b.e.packsInUse()).toEqual([mine])
    const again = useSaves().pack('手動').raw
    const c = await fresh(mine)
    expect(c.sv.loadRaw(again)).toBeNull()
    expect(c.e.state.packs).toEqual([{ id: 'mine', version: 1 }])
  })

  it('不變式 3622：存檔沒記包：讀檔會把現有的包清掉（不沿用上一局的包）', async () => {
    const mine = pack('mine', '改過的名字')
    const a = await fresh(mine)
    a.e.newGame({ seed: 5, draft: DRAFT })
    const raw = a.sv.pack('手動').raw
    a.e.newGame({ seed: 6, draft: DRAFT, packs: [mine] })
    expect(nameNow(a.e)).toBe('改過的名字')
    expect(a.sv.loadRaw(raw)).toBeNull()
    expect(nameNow(a.e)).toBe(baseNpc.name)
    expect(a.e.packsInUse()).toEqual([])
    expect(a.e.state.packs).toBeUndefined()
  })

  it('不變式 3623：包找不到：照樣讀得進來，用原版內容，有一句提示並打開載入報告；版本不同也提示', async () => {
    const mine = pack('mine', '改過的名字')
    const a = await fresh(mine)
    a.e.newGame({ seed: 5, draft: DRAFT, packs: [mine] })
    const raw = a.sv.pack('手動').raw
    const b = await fresh()
    expect(b.sv.loadRaw(raw)).toBeNull()
    expect(nameNow(b.e)).toBe(baseNpc.name)
    expect(b.e.report.save!.missing).toEqual([{ id: 'mine', version: 1 }])
    expect(b.ui.toasts.some(t => t.text.includes('現在找不到'))).toBe(true)
    expect(b.ui.stack.some(d => d.name === 'packs')).toBe(true)
    // 版本不同：套現在存著的新版本，提示版本變了
    const c = await fresh(pack('mine', '新版名字', 2))
    expect(c.sv.loadRaw(raw)).toBeNull()
    expect(nameNow(c.e)).toBe('新版名字')
    expect(c.e.report.save!.changed).toEqual([{ id: 'mine', from: 1, to: 2 }])
    expect(c.ui.toasts.some(t => t.text.includes('版本不一樣了'))).toBe(true)
  })

  it('不變式 3624：讀檔失敗：現在的包換回原樣，那一局不受影響', async () => {
    const mine = pack('mine', '改過的名字')
    const other = pack('other', '另一個名字')
    const a = await fresh(mine, other)
    a.e.newGame({ seed: 6, draft: DRAFT, packs: [other] })
    expect(nameNow(a.e)).toBe('另一個名字')
    const day = a.e.state.seq.floor
    // 存檔看得懂、但進行中的戰鬥對不上內容：引擎讀檔失敗；包要換回 other
    const broken = JSON.parse(a.e.save())
    broken.state.packs = [{ id: 'mine', version: 1 }]
    broken.state.battle = { mode: 'no_such_mode', units: {} }
    const err = a.e.load(JSON.stringify(broken), id => (id === 'mine' ? mine : undefined))
    expect(err).toMatch(/存檔壞了/)
    expect(a.e.packsInUse()).toEqual([other])
    expect(nameNow(a.e)).toBe('另一個名字')
    expect(a.e.state.packs).toEqual([{ id: 'other', version: 1 }])
    expect(a.e.state.seq.floor).toBe(day)
    // 存檔文字本身壞掉：連包都不動
    expect(a.e.load('壞掉的存檔', id => (id === 'mine' ? mine : undefined))).toMatch(/不是存檔/)
    expect(a.e.packsInUse()).toEqual([other])
  })
})
