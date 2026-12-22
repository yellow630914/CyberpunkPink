// 0jh：存檔保留找不到的世界包記錄（dev/work/0jh.md；dev/adr/0121）。測試 session 0jc-packs-load 的情形：
// 讀過一次「世界包不見」的存檔、再存，之後把世界包匯回來按「繼續」，要套得回去。只改引擎的記錄方式；包原樣套上，不檢查不過濾（最高準則）。
import { describe, expect, it } from 'vitest'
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

/** 覆寫基本世界第一個 NPC 名字的玩家包（套上了看得見） */
const baseNpc = (BASE_PACK.content as unknown as { npc: Array<{ id: string; name: string }> }).npc[0]!
const pack = (id: string, name: string, version = 1): WorldPack => ({ format: 'cpp-worldpack', id, name: `包 ${id}`, version, role: 'player', content: { npc: [{ ...baseNpc, name }] } } as WorldPack)
const nameNow = (e: ReturnType<typeof useEngine>) => e.contentName('npc', baseNpc.id)

/** 模擬重新整理：新的 pinia、新的引擎（沒有疊包）；瀏覽器裡存著 stored 這幾個包 */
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

describe('0jh 存檔保留找不到的世界包記錄', () => {
  it('不變式 3642：包刪了 → 讀檔（照提醒）→ 再存 → 包匯回來 → 讀檔：包套得回去、不再提醒', async () => {
    const mine = pack('mine', '改過的名字')
    const a = await fresh(mine)
    a.e.newGame({ seed: 5, draft: DRAFT, packs: [mine] })
    const raw = a.sv.pack('手動').raw

    // 玩家刪了這個包：照樣讀得進來、用原版內容、提醒一次
    const b = await fresh()
    expect(b.sv.loadRaw(raw)).toBeNull()
    expect(nameNow(b.e)).toBe(baseNpc.name)
    expect(b.e.report.save!.missing).toEqual([{ id: 'mine', version: 1 }])
    expect(b.ui.toasts.some(t => t.text.includes('現在找不到'))).toBe(true)
    // 存檔的記錄留著；畫面說「現在套上哪些包」的地方（載入報告、疊著的包）沒有它
    expect(b.e.state.packs).toEqual([{ id: 'mine', version: 1 }])
    expect(b.e.report.packs.some(r => r.id === 'mine')).toBe(false)
    expect(b.e.packsInUse()).toEqual([])
    // 再存一次：記錄還在
    const again = useSaves().pack('手動').raw

    // 包匯回來（重新整理後按「繼續」也是 loadRaw）：套得回去、沒有提醒
    const c = await fresh(mine)
    expect(c.sv.loadRaw(again)).toBeNull()
    expect(nameNow(c.e)).toBe('改過的名字')
    expect(c.e.report.save).toEqual({ missing: [], changed: [] })
    expect(c.ui.toasts.length).toBe(0)
    expect(c.e.packsInUse()).toEqual([mine])
    expect(c.e.state.packs).toEqual([{ id: 'mine', version: 1 }])
  })

  it('不變式 3642：兩個包只剩一個：找不到的留在原位，有的那個照樣套上；兩個都回來後照存檔的順序疊', async () => {
    const first = pack('first', '第一個')
    const second = pack('second', '第二個')
    const a = await fresh(first, second)
    a.e.newGame({ seed: 6, draft: DRAFT, packs: [first, second] })
    expect(nameNow(a.e)).toBe('第二個')
    const raw = a.sv.pack('手動').raw

    const b = await fresh(second)
    expect(b.sv.loadRaw(raw)).toBeNull()
    expect(nameNow(b.e)).toBe('第二個')
    expect(b.e.state.packs).toEqual([{ id: 'first', version: 1 }, { id: 'second', version: 1 }])
    expect(b.e.report.save!.missing).toEqual([{ id: 'first', version: 1 }])
    const again = useSaves().pack('手動').raw

    const c = await fresh(second, first)
    expect(c.sv.loadRaw(again)).toBeNull()
    expect(c.e.packsInUse()).toEqual([first, second])
    expect(nameNow(c.e)).toBe('第二個')
    expect(c.e.report.save).toEqual({ missing: [], changed: [] })
  })
})
