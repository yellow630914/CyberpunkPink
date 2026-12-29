// v0.1.9 E1 壞 1。不變式 5136：任何換掉草稿的路（清單、換種類、換大類、搜尋、檢查欄、用在哪、新增、複製、放進起草的、換包、建包、匯入後換去編、用這個包開新局、關頁）
// 在有沒存的東西時都先問、什麼都不動；沒改過就不問；「存下來」存了再換，「不存」才丟，「留著」不換。
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ContentEntry, WorldPack } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { useEditor } from '../../src/stores/editor'

type Ed = ReturnType<typeof useEditor>
const pack = (id: string, content: WorldPack['content'] = {}): WorldPack => ({ format: 'cpp-worldpack', id, name: id, version: 1, role: 'player', content })
let ed: Ed
beforeEach(async () => {
  setActivePinia(createPinia())
  ed = useEditor()
  const st = memoryStorage()
  await st.put(pack('mine', { item: [{ id: 'it_mine', name: '我的東西', category: 'misc', price: 1 }] }))
  await st.put(pack('other'))
  ed.useStorage(st)
  ed.useDesignStorage(memoryDesigns())
  await ed.load()
  await ed.open('mine')
})
const others = (e: Ed) => e.view.kinds.npc!.map((x) => x.id)

/** 每一條會換掉草稿的路 */
const WAYS: Array<[string, (e: Ed) => unknown]> = [
  ['點清單的另一筆（檢查欄、用在哪、系列的跳過去走同一個）', (e) => e.select('npc', others(e)[2]!)],
  ['跳到別種的一筆', (e) => e.select('event', e.view.kinds.event![0]!.id)],
  ['換種類', (e) => e.setKind('npc_life')],
  ['換大類', (e) => e.setCategory('items')],
  ['搜尋跳過去', (e) => e.jump({ kind: 'event', id: e.view.kinds.event![0]!.id })],
  ['新增', (e) => e.add()],
  ['複製一份', (e) => e.copy()],
  ['放進起草的一筆', (e) => e.openDraft('quest', { id: 'oth_ai', title: 'AI 寫的' } as unknown as ContentEntry)],
  ['換包', (e) => e.open('other')],
  ['建新包', (e) => e.create('新的')],
  ['匯入之後換去編', async (e) => { e.importText('a', JSON.stringify(pack('brought'))); await e.commitImport('replace') }],
]
const DIRTY: Array<[string, (e: Ed) => void]> = [
  ['改過內建的', (e) => { e.select('npc', others(e)[0]!); e.setField(['nick'], '寫到一半') }],
  ['新增的寫了字', (e) => { e.setKind('npc'); e.add(); e.setField(['nick'], '寫到一半') }],
]

describe('有沒存的東西：每一條路都先問', () => {
  for (const [what, begin] of DIRTY) for (const [way, go] of WAYS) it(`${what}：${way}`, async () => {
    begin(ed)
    const key = ed.selKey
    await go(ed)
    expect(ed.asking).toBe(true)
    expect([ed.packId, ed.kind, ed.selKey, ed.draft!.nick]).toEqual(['mine', 'npc', key, '寫到一半'])
    ed.keepDraft()
    expect([ed.asking, ed.draft!.nick]).toEqual([false, '寫到一半'])
    await go(ed)
    ed.confirmDrop()
    await ed.flush()
    expect(ed.asking).toBe(false)
    if (way !== '複製一份') expect(ed.draft?.nick).not.toBe('寫到一半')
    expect(ed.packId === 'mine' ? ed.selKey : '').not.toBe(key)
    expect(JSON.stringify(ed.pack.content.npc ?? [])).not.toContain('寫到一半')
  })
  it('關頁：有沒存的才攔', () => {
    const leave = (): boolean => { let stopped = false; ed.onLeavePage({ preventDefault: () => { stopped = true } } as unknown as BeforeUnloadEvent); return stopped }
    expect(leave()).toBe(false)
    DIRTY[0]![1](ed)
    expect(leave()).toBe(true)
    ed.save()
    expect(leave()).toBe(false)
  })
  it('「存下來」：存進去再換；存不了就說原因、不換', () => {
    DIRTY[0]![1](ed)
    const [a, , c] = others(ed)
    ed.select('npc', c!)
    expect(ed.saveThenGo()).toBeNull()
    expect(ed.pack.content.npc!.find((x) => x.id === a)!.nick).toBe('寫到一半')
    expect(ed.sel!.id).toBe(c)
    ed.setJson('{ 壞')
    ed.select('npc', a!)
    expect(ed.asking).toBe(true)
    expect(ed.saveThenGo()).toMatch(/JSON/)
    expect(ed.sel!.id).toBe(c)
  })
})

describe('沒改過就不問', () => {
  for (const [what, begin] of [['只是點開看', (e: Ed) => e.select('npc', others(e)[0]!)], ['按了新增、一個字也沒寫', (e: Ed) => { e.setKind('npc'); e.add() }]] as const) for (const [way, go] of WAYS) it(`${what}：${way}`, async () => {
    begin(ed)
    await go(ed)
    expect(ed.asking).toBe(false)
  })
  it('再點一次正在改的那一筆、那一種：不問也不丟', () => {
    DIRTY[0]![1](ed)
    ed.select('npc', ed.sel!.id); ed.setKind('npc'); ed.setCategory('people')
    expect([ed.asking, ed.draft!.nick]).toEqual([false, '寫到一半'])
  })
})
