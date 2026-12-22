// 驗收：dev/work/M7-ui-editor-io.md（cpp-ui）。世界包存在瀏覽器（存取、建新、改名、刪除、切換、重新載入）、匯入壞檔不崩並列出問題、匯出、
// 開新局選包之後的載入報告、局 id（run）帶進引擎、imageDefaults 有接。規則（包讀不讀得進來、哪一筆被剔除、為什麼）全是引擎的；
// 這裡確認介面照引擎的結果排版、呼叫對的函式。IndexedDB 本身在瀏覽器裡由 Playwright 走過一遍（測試環境沒有 IndexedDB，用記憶體版）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { WorldPack } from '@engine/src'
import { IMAGE_DEFAULTS } from '@engine/data'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import { memoryStorage, freshPackId, readPrefs, writePrefs } from '../../src/lib/packStore'
import { moveId, saveNotes, excludedTotal } from '../../src/lib/packView'
import { makeRunId } from '../../src/lib/runId'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'
import NewGameScreen from '../../src/screens/NewGameScreen.vue'
import { mountHeadless } from '../helpers/headlessMount'
const BUILTIN_PACK_ID = 'base'
import { FORMAL_BASE } from '../../src/data/formal'
import WorldReport from '../../src/components/WorldReport.vue'

/** 沒有角色的格子讀不進來（0lm-a）：存讀檔的測試用建好的角色開局 */
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const mkRouter = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })

const mem = new Map<string, string>()
const fakeStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } }

const item = (id: string) => ({ id, name: '小東西', desc: '測試用。', category: 'consumable', grade: 1, size: 0, legal: 'free', price: 5, tags: [] })
const pack = (id: string, extra: Partial<WorldPack> = {}): WorldPack => ({ format: 'cpp-worldpack', id, name: `包 ${id}`, version: 1, role: 'player', content: { item: [item(`it_${id}_a`)] }, ...extra } as WorldPack)
/** 一個包：一筆好的、再拿一筆根本不存在的東西（remove 拿不掉，引擎會剔除這個動作） */
const badPack = (id: string): WorldPack => pack(id, { remove: { item: ['it_nope_nope'] } })

let ed: ReturnType<typeof useEditor>
/** 切到「物品」這一種（找它在哪個大類） */
function toItems(): void {
  const t = ed.allTabs.find(x => x.kinds.some(k => k.kind === 'item'))!
  ed.setCategory(t.id)
  ed.setKind('item')
}
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
  setActivePinia(createPinia())
  ed = useEditor()
  ed.useStorage(memoryStorage())
})

describe('存放（lib/packStore）', () => {
  it('讀寫與刪除：記憶體版與 IndexedDB 版同一個介面', async () => {
    const s = memoryStorage()
    expect(await s.list()).toEqual([])
    await s.put(pack('a'))
    await s.put(pack('b'))
    await s.put({ ...pack('a'), name: '改過' })
    const rows = await s.list()
    expect(rows.map(r => r.id).sort()).toEqual(['a', 'b'])
    expect(rows.find(r => r.id === 'a')!.pack.name).toBe('改過')
    await s.remove('a')
    expect((await s.list()).map(r => r.id)).toEqual(['b'])
  })
  it('存進去的是副本：改原物件不影響存的', async () => {
    const s = memoryStorage()
    const p = pack('a')
    await s.put(p)
    p.name = '被改了'
    expect((await s.list())[0]!.pack.name).toBe('包 a')
  })
  it('新包的 id 是引擎認得的寫法，不和已經有的撞', () => {
    expect(freshPackId(new Set())).toBe('pack')
    expect(freshPackId(new Set(['pack', 'pack_2']))).toBe('pack_3')
    expect(freshPackId(new Set(), 'My Pack!')).toBe('my_pack')
    expect(freshPackId(new Set(), '123')).toMatch(/^p_123/)
  })
  it('偏好放在 localStorage，壞掉的值不崩', () => {
    writePrefs({ active: 'x', selected: ['a', 'b'] })
    expect(readPrefs()).toEqual({ active: 'x', selected: ['a', 'b'] })
    mem.set('cpp-world-pack-prefs-v1', '{壞')
    expect(readPrefs()).toEqual({})
  })
  it('沒有 localStorage 也不崩', () => {
    delete (globalThis as { localStorage?: unknown }).localStorage
    expect(readPrefs()).toEqual({})
    expect(() => writePrefs({ active: 'x' })).not.toThrow()
  })
})

describe('編輯器的包存在瀏覽器', () => {
  it('第一次進來：沒有包就把預設的存起來；存下來的筆會留著，重新整理之後還在', async () => {
    await ed.load()
    expect(ed.stored.map(r => r.id)).toEqual(['mine'])
    toItems()
    ed.add()
    ed.setJson(JSON.stringify(item('it_saved_one')))
    ed.save()
    await ed.flush()
    expect(ed.stored[0]!.entries).toBe(1)
    // 重新整理：新的 pinia、同一份存放
    const shared = (await (async () => { const s = memoryStorage(); for (const r of await memoryStorageRowsOf(ed)) await s.put(r); return s })())
    setActivePinia(createPinia())
    const ed2 = useEditor()
    ed2.useStorage(shared)
    await ed2.load()
    expect(ed2.pack.id).toBe('mine')
    expect(ed2.pack.content.item?.map(e => e.id)).toEqual(['it_saved_one'])
  })
  it('建新包、改名、切換、刪除', async () => {
    await ed.load()
    const id = await ed.create('第二個')
    expect(id).not.toBe('mine')
    expect(ed.pack.name).toBe('第二個')
    expect(ed.stored.map(r => r.name).sort()).toEqual(['我的世界包', '第二個'].sort())
    expect(readPrefs().active).toBe(id)
    expect(await ed.rename(id, '改過名')).toBe(true)
    expect(ed.pack.name).toBe('改過名')
    expect(ed.pack.id).toBe(id)
    expect(await ed.rename(id, '   ')).toBe(false)
    expect(await ed.open('mine')).toBe(true)
    expect(ed.pack.id).toBe('mine')
    expect(await ed.open('不存在')).toBe(false)
    await ed.remove('mine')
    expect(ed.stored.map(r => r.id)).toEqual([id])
    expect(ed.pack.id).toBe(id)
    await ed.remove(id)
    expect(ed.stored).toHaveLength(1)
    expect(ed.pack.content).toEqual({})
  })
  it('切換包之後檢查與清單範圍用新的 id（不是寫死的 mine）', async () => {
    await ed.load()
    const id = await ed.create('另一個')
    toItems()
    ed.add()
    ed.setJson(JSON.stringify(item('it_other_pack')))
    ed.save()
    expect(ed.mine?.pack).toBe(id)
    ed.scope = 'pack'
    expect(ed.page.items.map(i => i.id)).toContain('it_other_pack')
    expect(ed.packRow?.id).toBe(id)
  })
  it('存取出事時只說一句話，編輯器照樣能用', async () => {
    ed.useStorage({ kind: 'indexeddb', list: async () => { throw new Error('no') }, put: async () => { throw new Error('no') }, remove: async () => { throw new Error('no') } })
    await ed.load()
    expect(ed.storageNote).toMatch(/只放在記憶體/)
    toItems()
    ed.add()
    ed.setJson(JSON.stringify(item('it_mem_only')))
    expect(ed.save()).not.toBeNull()
    await ed.flush()
    expect(ed.storageNote).toMatch(/存不了/)
    expect(ed.pack.content.item).toHaveLength(1)
  })
})
async function memoryStorageRowsOf(e: ReturnType<typeof useEditor>): Promise<WorldPack[]> { return e.storedPacks() }

describe('匯入', () => {
  it('壞檔不崩：不是 JSON、不是物件、標頭錯、形狀錯，各自列出問題與 stage', () => {
    const notJson = ed.importText('a.json', '{壞掉')
    expect(notJson.ok).toBe(false)
    expect(notJson.problems[0]!.stage).toBe('parse')
    expect(ed.imported?.result.pack).toBeUndefined()
    expect(ed.importText('b.json', '[1,2]').problems[0]!.stage).toBe('manifest')
    const noHead = ed.importText('c.json', JSON.stringify({ content: {} }))
    expect(noHead.pack).toBeUndefined()
    expect(noHead.problems.length).toBeGreaterThan(0)
    expect(noHead.problems.every(p => p.stage === 'manifest')).toBe(true)
    const shape = ed.importText('d.json', JSON.stringify({ ...pack('d'), content: { item: [item('it_ok_one'), 5, { id: 'Bad Id' }] } }))
    expect(shape.pack?.content.item).toHaveLength(1)
    expect(shape.dropped).toBe(2)
    expect(shape.problems.map(p => p.stage)).toEqual(['shape', 'shape'])
  })
  it('讀得進來就存進瀏覽器；同 id 的覆蓋、另存換 id、撞到內建的一律換 id', async () => {
    await ed.load()
    ed.importText('x.json', JSON.stringify(pack('imp')))
    expect(ed.importClash).toBeNull()
    expect(await ed.commitImport('replace')).toBe('imp')
    expect(ed.pack.id).toBe('imp')
    ed.importText('x.json', JSON.stringify({ ...pack('imp'), name: '新版', version: 2 }))
    expect(ed.importClash).toBe('stored')
    expect(await ed.commitImport('replace')).toBe('imp')
    expect(ed.stored.find(r => r.id === 'imp')).toMatchObject({ name: '新版', version: 2 })
    ed.importText('x.json', JSON.stringify(pack('imp')))
    const copy = await ed.commitImport('copy')
    expect(copy).not.toBe('imp')
    expect(ed.stored.map(r => r.id)).toContain(copy)
    // 引擎自己保留的 id（core、rules、base）在匯入時就整包不收
    const reserved = ed.importText('x.json', JSON.stringify(pack('core')))
    expect(reserved.pack).toBeUndefined()
    expect(reserved.problems[0]!.stage).toBe('manifest')
  })
  it('沒有可以存的包時什麼都不做', async () => {
    ed.importText('x.json', 'nope')
    expect(await ed.commitImport()).toBeNull()
  })
})

describe('匯出', () => {
  it('整包寫成 JSON，讀回來一樣；有錯的筆列出來，照樣匯出', async () => {
    await ed.load()
    toItems()
    ed.add()
    ed.setJson(JSON.stringify({ ...item('it_bad_one'), grade: 'not-a-number' }))
    ed.save()
    ed.add()
    ed.setJson(JSON.stringify(item('it_good_one')))
    ed.save()
    const ex = ed.exported!
    expect(ex.count).toBe(2)
    expect(ex.bad.map(b => b.id)).toEqual(['it_bad_one'])
    expect(ex.bad[0]!.errors).toBeGreaterThan(0)
    const back = JSON.parse(ex.json) as WorldPack
    expect(back.id).toBe('mine')
    expect(back.content.item!.map(e => e.id)).toEqual(['it_bad_one', 'it_good_one'])
    // 匯出的檔案可以再匯入
    expect(ed.importText('again', ex.json).pack?.id).toBe('mine')
  })
})

describe('開新局選包與載入報告', () => {
  it('預設只有內建的：報告只有內建的列；選了包用 usePacks 疊上，報告每包一列、套了幾筆', () => {
    const e = useEngine()
    expect(e.report.packs.every(p => p.role !== 'player')).toBe(true)
    expect(e.usePacks([pack('p1'), pack('p2')])).toBeNull()
    const rows = e.report.packs.filter(p => p.role === 'player')
    expect(rows.map(r => r.id)).toEqual(['p1', 'p2'])
    expect(rows.every(r => r.status === 'ok' && r.applied === 1)).toBe(true)
    e.newGame({ seed: 5 })
    expect(e.state.packs).toEqual([{ id: 'p1', version: 1 }, { id: 'p2', version: 1 }])
  })
  it('被剔除的筆照引擎的原因列出；整包沒套上的列整包的問題', () => {
    const e = useEngine()
    expect(e.usePacks([badPack('bad'), { ...pack('rej'), role: 'rules' }])).toBeNull()
    const bad = e.report.packs.find(p => p.id === 'bad')!
    expect(bad.status).toBe('partial')
    expect(bad.excluded).toHaveLength(1)
    expect(bad.excluded[0]).toMatchObject({ kind: 'item', id: 'it_nope_nope', op: 'remove' })
    expect(bad.excluded[0]!.problems[0]).toBeTruthy()
    expect(excludedTotal(e.report)).toBe(1)
    const rej = e.report.packs.find(p => p.id === 'rej')!
    expect(rej.status).toBe('rejected')
    expect(rej.problems.length).toBeGreaterThan(0)
  })
  it('previewPacks 不動現在的這一局，報告和真的疊上去的一樣', () => {
    const e = useEngine()
    e.newGame({ seed: 5 })
    const before = JSON.stringify(e.state)
    const p = e.previewPacks([badPack('bad')])
    expect(p.error).toBeUndefined()
    expect(p.report!.packs.find(r => r.id === 'bad')!.excluded).toHaveLength(1)
    expect(JSON.stringify(e.state)).toBe(before)
    expect(e.report.packs.some(r => r.id === 'bad')).toBe(false)
    expect(e.usePacks([badPack('bad')])).toBeNull()
    expect(e.report.packs.find(r => r.id === 'bad')!.excluded).toEqual(p.report!.packs.find(r => r.id === 'bad')!.excluded)
  })
  it('同一組包再叫一次不重建；換成空的就回到只有內建的', () => {
    const e = useEngine()
    expect(e.usePacks([pack('p1')])).toBeNull()
    const first = e.report
    expect(e.usePacks([pack('p1')])).toBeNull()
    expect(e.report).toBe(first)
    expect(e.usePacks([])).toBeNull()
    expect(e.report.packs.some(p => p.role === 'player')).toBe(false)
    e.newGame({ seed: 5 })
    expect(e.state.packs).toBeUndefined()
  })
  it('存檔記的包現在對不上：讀檔之後報告有 missing、changed，提醒句寫名字與版本', () => {
    const e = useEngine()
    e.usePacks([pack('p1'), pack('p2')])
    e.newGame({ seed: 5 })
    const raw = e.save()
    e.usePacks([{ ...pack('p2'), version: 2 }])
    expect(e.load(raw)).toBeNull()
    expect(e.report.save!.missing.map(m => m.id)).toEqual(['p1'])
    expect(e.report.save!.changed).toEqual([{ id: 'p2', from: 1, to: 2 }])
    expect(saveNotes(e.report.save, id => `名字${id}`)).toEqual(['這份存檔用過的世界包「名字p1」現在找不到，這次照原版內容讀進來；已寫在紀錄裡的字不會改。', '這份存檔用過的世界包「名字p2」版本不一樣了（存檔記的是 v1，現在是 v2），這次用現在的版本讀進來；已寫在紀錄裡的字不會改。'])
    expect(saveNotes(undefined)).toEqual([])
  })
  it('讀檔對不上存檔記的包：提醒一次並打開載入報告（只提醒，不擋）', async () => {
    const e = useEngine()
    const sv = useSaves()
    await sv.whenReady
    const ui = useUi()
    e.usePacks([pack('p1')])
    e.newGame({ seed: 5, draft: DRAFT })
    const raw = sv.pack('手動').raw
    e.usePacks([])
    expect(sv.loadRaw(raw)).toBeNull()
    expect(ui.toasts.some(t => t.text.includes('「p1」現在找不到'))).toBe(true)
    expect(ui.stack.some(d => d.name === 'packs')).toBe(true)
    ui.closeAll()
    e.usePacks([])
    e.newGame({ seed: 5, draft: DRAFT })
    expect(sv.loadRaw(sv.pack('手動').raw)).toBeNull()
    expect(ui.stack.some(d => d.name === 'packs')).toBe(false)
  })
  it('載入報告的畫面：每包一列、狀態、被剔除的每一筆與原句、輪數', async () => {
    const e = useEngine()
    e.usePacks([badPack('bad')])
    const app = createSSRApp({ render: () => h(WorldReport, { report: e.report }) })
    const html = await renderToString(app)
    expect(html).toContain('data-pack="bad"')
    expect(html).toContain('部分套用')
    expect(html).toContain('item/it_nope_nope（remove）')
    expect(html).toContain(e.report.packs.find(p => p.id === 'bad')!.excluded[0]!.problems[0]!)
    expect(html).toContain('data-rounds')
    expect(html).toContain('data-pack="base"')
  })
  it('排順序的小工具：上移下移，到頭不動', () => {
    expect(moveId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveId(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(moveId(['a', 'b'], 'a', -1)).toEqual(['a', 'b'])
    expect(moveId(['a', 'b'], 'x', 1)).toEqual(['a', 'b'])
  })
})

describe('局 id 與 imageDefaults', () => {
  it('介面產生的局 id 是英數、底線、連字號，1～64 字，每次不同', () => {
    const ids = new Set(Array.from({ length: 20 }, () => makeRunId()))
    expect(ids.size).toBe(20)
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
  })
  it('run 帶進引擎：同一個種子、不同的 run，兩局的 run 不同；寫法不合格就從種子推', () => {
    const e = useEngine()
    e.newGame({ seed: 7, run: 'run-aaa' })
    expect(e.state.run).toBe('run-aaa')
    e.newGame({ seed: 7, run: 'run-bbb' })
    expect(e.state.run).toBe('run-bbb')
    e.newGame({ seed: 7, run: 'bad run!' })
    expect(e.state.run).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
  })
  it('建 Game 時接了 imageDefaults：引擎的預設就是資料的 IMAGE_DEFAULTS', () => {
    const e = useEngine()
    const d = e.imageDefaults()
    expect(d.style).toBeTruthy()
    expect(d.sizes).toEqual((IMAGE_DEFAULTS as { sizes: unknown }).sizes)
  })
})

describe('M7-ui-editor-io-fix', () => {
  it('開新局的「世界」頁：進出與選包只更新預覽，進行中的那一局不重建', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 5 })
    const before = e.report
    const stateBefore = JSON.stringify(e.state)
    const m = mountHeadless(NewGameScreen, {}, [pinia, mkRouter()])
    const s = m.setup()
    // 選包、離開世界頁（往下一步再回來）：以前這裡會對進行中的局 setPacks
    expect(s.step).toBe('world')
    s.bag = new Map([['p1', pack('p1')]])
    s.toggle('p1')
    expect(s.preview.report.packs.some((r: { id: string }) => r.id === 'p1')).toBe(true)
    s.next(); s.go(0)
    expect(m.errors).toEqual([])
    expect(e.report).toBe(before)
    expect(JSON.stringify(e.state)).toBe(stateBefore)
    // previewPacks 另外建引擎，也不動這一局
    expect(e.previewPacks([pack('p1')]).report!.packs.some(r => r.id === 'p1')).toBe(true)
    expect(e.report).toBe(before)
    expect(e.report.packs.some(r => r.id === 'p1')).toBe(false)
    m.unmount()
  })
  const chosenOf = (s: Record<string, any>): unknown[] => s.chosenPacks
  it('只有按開始（newGame 的 packs）才套用選的包', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    const ed2 = useEditor()
    ed2.useStorage(memoryStorage())
    await ed2.storedPacks()
    const m = mountHeadless(NewGameScreen, {}, [pinia, mkRouter()])
    const s = m.setup()
    const before = e.report
    s.bag = new Map([['p1', pack('p1')]])
    s.toggle('p1')
    s.next(); s.go(0)
    expect(e.report).toBe(before)
    expect(e.newGame({ seed: 5, packs: chosenOf(s) })).toEqual([])
    expect(e.report.packs.some(r => r.id === 'p1')).toBe(true)
    m.unmount()
  })
  it('編輯器的內建世界是規則包加正式基本世界（和開新局預設載的一樣）：清單看得到正式世界的街區、標成內建；內建包的 id 是保留的（UI-formal-load）', () => {
    const blockId = (FORMAL_BASE.content!.block as Array<{ id: string }>)[0]!.id
    expect(ed.ctx.builtin.map(p => p.id)).toEqual(['rules', 'base'])
    const t = ed.allTabs.find(x => x.kinds.some(k => k.kind === 'block'))!
    ed.setCategory(t.id)
    ed.setKind('block')
    const row = ed.page.items.find(i => i.id === blockId)
    expect(row).toBeTruthy()
    expect(row!.status).toBe('builtin')
    // 保留的 id（core、rules、base）：匯入時引擎直接擋下並說明
    const r = ed.importText('x', JSON.stringify(pack(BUILTIN_PACK_ID)))
    expect(r.pack).toBeUndefined()
    expect(r.problems.some(p => p.path === 'id' && p.msg.includes('保留'))).toBe(true)
  })
})
