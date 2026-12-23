// 白箱 S5a（dev/work/long-run-2026-12-23.md 第二節）：世界編輯器的 store——讀不到、存不了、改到一半離開、匯入（UI 15.2、15.3 節；M7-ui-editor-io；QD-8）。
// 找到的錯寫在 dev/reports/whitebox/S5a.md；it.fails 的名字帶報告裡的編號，旁邊都有一條會過的前提。玩家匯入的包只測讀不讀得進來，不看內容。

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { WorldPack } from '@engine/src'
import { memoryStorage, readPrefs } from '../../src/lib/packStore'
import type { PackStorage } from '../../src/lib/packStore'
import { useEditor } from '../../src/stores/editor'
import editorScreen from '../../src/screens/WorldEditorScreen.vue?raw'
import { fakeLocal } from './S5a-helper'

beforeEach(() => { vi.stubGlobal('localStorage', fakeLocal()); setActivePinia(createPinia()) })
afterEach(() => { vi.unstubAllGlobals() })

const item = (id: string, name: string) => ({ id, name })
const pack = (id: string, name = `包 ${id}`, items: unknown[] = [item('it_mine', '玩家做的東西')]): WorldPack => ({ format: 'cpp-worldpack', id, name, version: 1, role: 'player', content: { item: items } }) as never
async function browser(...ps: WorldPack[]): Promise<PackStorage> { const st = memoryStorage(); for (const p of ps) await st.put(p); return st }
const failOnce = (st: PackStorage): PackStorage => { const list = st.list; let n = 0; st.list = async () => { if (n++ === 0) throw new Error('UnknownError'); return list() }; return st }
const has = async (st: PackStorage, id: string, text: string): Promise<boolean> => JSON.stringify((await st.list()).find((r) => r.id === id) ?? null).includes(text)
/** 打開世界編輯器（WorldEditorScreen 的 setup：init、load、init） */
async function enter(ed: ReturnType<typeof useEditor>): Promise<void> { ed.init(); await ed.load(); ed.init() }
async function open(st: PackStorage) { const ed = useEditor(); ed.useStorage(st); await enter(ed); return ed }
/** 在編輯器裡新增一筆並存下來 */
function addSaved(ed: ReturnType<typeof useEditor>, kind = 'item'): string { ed.setKind(kind); expect(ed.add()).toBe(true); const id = ed.sel!.id; expect(ed.save()).not.toBeNull(); return id }

describe('S5a 編輯器：瀏覽器裡的包讀不到、存不了（UI 15.3 節；M7-ui-editor-io）', () => {
  it('前提：讀得到時接上玩家的包', async () => {
    const st = await browser(pack('mine'))
    const ed = await open(st)
    expect(ed.pack.content!.item).toHaveLength(1)
    addSaved(ed); await ed.flush()
    expect(await has(st, 'mine', '玩家做的東西')).toBe(true)
  })

  it('S5a-11：打開編輯器時讀不到一次（畫面說只放在記憶體），存一筆不可以蓋掉瀏覽器裡玩家原本的包', async () => {
    const st = failOnce(await browser(pack('mine')))
    const ed = await open(st)
    expect(ed.storageNote).toMatch(/讀不了/)
    addSaved(ed); await ed.flush()
    expect(await has(st, 'mine', '玩家做的東西')).toBe(true)
  })

  it('S5a-11：讀不到一次之後建新包，不可以蓋掉瀏覽器裡同名的 id', async () => {
    const st = failOnce(await browser(pack('mine'), pack('mine_2', '第二包', [item('it_two', '第二包的東西')])))
    const ed = await open(st)
    await ed.create('新的')
    expect(await has(st, 'mine_2', '第二包的東西')).toBe(true)
  })

  it('不變式 4473：一直讀不到時什麼都不寫、不刪；之後讀得到了，這次做的另存一個 id', async () => {
    const st = await browser(pack('mine'))
    const list = st.list
    let fails = true
    st.list = async () => { if (fails) throw new Error('UnknownError'); return list() }
    const ed = await open(st)
    const id = addSaved(ed); await ed.flush()
    await ed.remove(ed.packId)
    expect(ed.storageNote).toMatch(/讀不了/)
    ed.importText('a.json', JSON.stringify(pack('brought', '匯入的', [item('it_other', '匯入的東西')])))
    expect(await ed.commitImport('replace', false)).toBeNull()
    fails = false
    expect((await list()).map((r) => r.id)).toEqual(['mine'])
    await enter(ed) // 再打開編輯器：重讀
    expect(await has(st, 'mine', '玩家做的東西')).toBe(true)
    expect(ed.packId).not.toBe('mine')
    expect(await has(st, ed.packId, id)).toBe(true)
    expect(ed.storageNote).toBeNull()
  })

  it('一直存不了：說一句、留在記憶體裡還能編；刪不掉、切不了也不丟例外', async () => {
    const st = await browser(pack('mine'), pack('other'))
    const ed = await open(st)
    st.put = async () => { throw new Error('滿了') }
    const id = addSaved(ed); await ed.flush()
    expect(ed.storageNote).toMatch(/存不了/)
    expect(JSON.stringify(ed.pack)).toContain(id)
    st.remove = async () => { throw new Error('x') }
    await ed.remove('other')
    expect(ed.storageNote).toMatch(/刪不掉/)
    st.list = async () => { throw new Error('x') }
    expect(await ed.open('other')).toBe(false)
    expect(await ed.rename('other', '新名')).toBe(false)
    expect(await ed.storedPacks()).toEqual([])
    await ed.warm()
    expect(ed.packById('mine')).toBeDefined()
  })

  it('S5a-12：存不進瀏覽器時匯入一個包：不可以回報「存進瀏覽器了」', async () => {
    const st = await browser(pack('mine'))
    const ed = await open(st)
    st.put = async () => { throw new Error('滿了') }
    ed.importText('a.json', JSON.stringify(pack('brought')))
    const id = await ed.commitImport('replace') // 畫面：有回 id 就說「存進瀏覽器了」
    expect(ed.storageNote).toMatch(/存不了/)
    expect(id).toBeNull()
  })

  it('第一次用（沒有任何包）：建一個預設的存起來；讀過一次之後 warm 不再讀', async () => {
    const st = memoryStorage()
    const ed = await open(st)
    expect((await st.list()).map((r) => r.id)).toEqual(['mine'])
    expect(ed.stored).toHaveLength(1)
    const list = vi.spyOn(st, 'list')
    await ed.warm()
    expect(list).not.toHaveBeenCalled()
  })

  it('記得的那個包已經不在了：開第一個；刪掉正在編的換到剩下的；刪光了開一個空的', async () => {
    localStorage.setItem('x', 'y')
    const st = await browser(pack('aa'), pack('bb'))
    const ed = await open(st)
    expect(await ed.open('bb')).toBe(true)
    expect(readPrefs().active).toBe('bb')
    await ed.remove('bb')
    expect(ed.packId).toBe('aa')
    expect(await ed.open('bb')).toBe(false)
    await ed.remove('aa')
    expect(ed.stored).toHaveLength(1)
    expect(await ed.rename(ed.packId, ' ')).toBe(false)
    expect(await ed.rename(ed.packId, '新名')).toBe(true)
    expect(ed.pack.name).toBe('新名')
  })
})

describe('S5a 編輯器：改到一半離開（QD-8：會丟掉未存草稿的事先問）', () => {
  it('前提：編輯器的畫面每次打開都重新 load；選別筆、按新增時有未存的新一筆會先問，按「留著」草稿還在', async () => {
    expect(editorScreen).toContain('void ed.load().then(() => ed.init())')
    const ed = await open(await browser(pack('mine')))
    ed.setKind('item'); ed.add()
    ed.setField(['name'], '寫到一半')
    expect(ed.guard(() => ed.select('item', 'it_mine'))).toBe(false)
    ed.keepDraft()
    expect(ed.draft).toMatchObject({ name: '寫到一半' })
    ed.guard(() => ed.select('item', 'it_mine')); ed.confirmDrop()
    expect(ed.sel).toEqual({ kind: 'item', id: 'it_mine' })
  })

  for (const [what, begin] of [
    ['新增還沒存的一筆', (ed: ReturnType<typeof useEditor>) => { ed.setKind('item'); ed.add() }], ['改過還沒存的一筆', (ed: ReturnType<typeof useEditor>) => { ed.select('item', 'it_mine') }],
  ] as const) it(`S5a-13：${what}，離開編輯器去看一眼遊戲再回來，草稿要還在`, async () => {
    const ed = await open(await browser(pack('mine')))
    begin(ed)
    ed.setField(['name'], '寫到一半')
    expect(ed.dirty).toBe(true)
    await enter(ed) // 回到編輯器：畫面重新掛上
    expect(ed.draft).toMatchObject({ name: '寫到一半' })
  })

  it('S5a-14：在上面換一個包、匯入一個包時，有還沒存的新一筆要先問，不可以直接丟掉', async () => {
    const ed = await open(await browser(pack('mine'), pack('other')))
    ed.setKind('item'); ed.add(); ed.setField(['name'], '寫到一半')
    await ed.open('other') // 畫面的下拉直接呼叫這個（WorldEditorScreen 的 data-switch-pack）
    expect(editorScreen).toContain('@change="ed.open(')
    expect(ed.draft ?? (ed.pendingDrop ? { name: '寫到一半' } : null)).toMatchObject({ name: '寫到一半' })
  })

  it('不變式 4474：換包先問時按「留著」包與草稿都不動；建新包、匯入後換去編也先問，匯入的包照樣存進去', async () => {
    const st = await browser(pack('mine'), pack('other'))
    const ed = await open(st)
    ed.select('item', 'it_mine'); ed.setField(['name'], '寫到一半')
    expect(await ed.open('other')).toBe(false)
    expect(ed.pendingDrop).not.toBeNull(); expect(ed.pendingPack).toBe(true)
    ed.keepDraft()
    expect([ed.packId, ed.draft!.name]).toEqual(['mine', '寫到一半'])
    expect(await ed.create('新的')).toBe('')
    expect((await st.list()).map((r) => r.id).sort()).toEqual(['mine', 'other'])
    ed.keepDraft()
    ed.importText('a.json', JSON.stringify(pack('brought')))
    expect(await ed.commitImport('replace')).toBe('brought')
    expect(await has(st, 'brought', '玩家做的東西')).toBe(true)
    expect([ed.packId, ed.draft!.name]).toEqual(['mine', '寫到一半'])
    ed.confirmDrop()
    expect([ed.packId, ed.draft]).toEqual(['brought', null])
  })

  it('不變式 4475：覆蓋匯入正在編的那一包：之後再打開編輯器、存一筆，匯入的內容還在', async () => {
    const st = await browser(pack('mine'))
    const ed = await open(st)
    ed.importText('a.json', JSON.stringify(pack('mine', '匯入的', [item('it_new_one', '匯入進來的')])))
    expect(await ed.commitImport('replace', false)).toBe('mine') // 開新局畫面的匯入
    await enter(ed)
    addSaved(ed); await ed.flush()
    expect(await has(st, 'mine', '匯入進來的')).toBe(true)
  })

  it('S5a-15：換了包之後，上一份草稿附的話要清掉', async () => {
    const ed = await open(await browser(pack('mine'), pack('other')))
    expect(ed.openDraft('item', item('it_ai', 'AI 起草的') as never, ['設計師留下的話'])).toBe(true)
    expect(ed.draftNotes).toHaveLength(1)
    await ed.open('other')
    ed.confirmDrop() // 有沒存的新一筆：換包先問（S5a-14），按「丟掉」才換
    expect(ed.packId).toBe('other')
    expect(ed.draftNotes).toEqual([])
  })
})

describe('S5a 編輯器：存了又改、JSON 分頁（UI 15.2 節）', () => {
  it('存兩次、改了再存：瀏覽器裡是最後一次的；還原、整筆還原各回到對的樣子', async () => {
    const st = await browser(pack('mine'))
    const ed = await open(st)
    ed.select('item', 'it_mine')
    for (const n of ['一', '二', '三']) { ed.setField(['name'], n); ed.save() }
    await ed.flush()
    expect(await has(st, 'mine', '"name":"三"')).toBe(true)
    ed.setField(['name'], '四'); ed.discard()
    expect(ed.draft).toMatchObject({ name: '三' })
    expect(ed.dropMine()).toBe(true)
    expect(ed.sel).toBeNull()
    expect(ed.dropMine()).toBe(false)
    ed.discard()
    expect(ed.save()).toBeNull()
    expect(ed.copy()).toBe(false)
  })

  it('JSON 打到一半、不是物件、改了別人的 id：都不能存並說原因，草稿不動；改好就能存', async () => {
    const ed = await open(await browser(pack('mine')))
    ed.select('item', 'it_mine')
    for (const [t, why] of [['{"id":', /格式錯誤/], ['[]', /要是一個物件/], ['null', /要是一個物件/], ['{"id":"it_x"}', /id 不能改/]] as const) {
      ed.setJson(t)
      expect(ed.jsonError).toMatch(why)
      expect(ed.save()).toBeNull()
      expect(ed.draft).toMatchObject({ name: '玩家做的東西' })
    }
    ed.setJson('{"id":"it_mine","name":"改好了"}')
    expect(ed.jsonError).toBeNull()
    expect(ed.save()).not.toBeNull()
    ed.setKind('item'); ed.add()
    for (const t of ['{"name":"沒有 id"}', '{"id":""}', '{"id":5}']) { ed.setJson(t); expect(ed.save()).toBeNull() }
    ed.setJson('{"id":"it_new","name":"新的"}')
    expect(ed.sel!.id).toBe('it_new')
    expect(ed.save()).not.toBeNull()
  })

  it('S5a-16：新增一筆時把 id 打成自己包裡已經有的那一筆：存之前要擋下或有提醒，不可以無聲蓋掉', async () => {
    const ed = await open(await browser(pack('mine')))
    ed.setKind('item'); ed.add()
    ed.setJson('{"id":"it_mine","name":"新的這一筆"}')
    const warned = ed.jsonError !== null || JSON.stringify(ed.selfProblems).includes('it_mine')
    const saved = ed.save()
    expect(warned || saved === null || saved.self.some((p) => /已經有|重複|撞/.test(JSON.stringify(p))) || JSON.stringify(ed.pack).includes('玩家做的東西')).toBe(true)
  })
})

describe('S5a 編輯器：匯入包（UI 15.3 節；只測讀不讀得進來）', () => {
  it('讀不進來的檔：有問題清單、存不了、不動正在編的包；清掉之後沒有東西', async () => {
    const ed = await open(await browser(pack('mine')))
    const now = ed.pack
    for (const t of ['', '你好', 'null', '5', '[]', '{}', '{"format":"cyberpunkpink-ui-save"}', JSON.stringify(pack('x')).slice(0, 40)]) {
      const r = ed.importText('壞的', t)
      if (!r.pack) { expect(r.problems.length, t).toBeGreaterThan(0); expect(await ed.commitImport()).toBeNull() }
      expect(ed.pack).toBe(now)
    }
    ed.clearImport()
    expect(ed.importClash).toBeNull()
    expect(await ed.commitImport()).toBeNull()
  })

  it('id 撞到存起來的：覆蓋或換新 id 另存；撞到內建的一律換 id；開新局匯入（不打開）不換正在編的包', async () => {
    const st = await browser(pack('mine'), pack('brought', '舊的'))
    const ed = await open(st)
    expect(await ed.open('mine')).toBe(true)
    const editing = ed.packId
    ed.importText('a', JSON.stringify(pack('brought', '新的')))
    expect(ed.importClash).toBe('stored')
    expect(await ed.commitImport('copy', false)).toBe('brought_2')
    expect(await has(st, 'brought', '舊的')).toBe(true)
    expect(ed.packId).toBe(editing)
    ed.importText('a', JSON.stringify(pack('brought', '新的')))
    expect(await ed.commitImport('replace')).toBe('brought')
    expect(await has(st, 'brought', '新的')).toBe(true)
    expect(ed.packId).toBe('brought')
    ed.importText('a', JSON.stringify(pack('base', '叫做內建的名字')))
    if (ed.importClash === 'builtin') expect(await ed.commitImport('replace')).not.toBe('base')
  })
})

describe('S5a 編輯器：沒有選東西、只能看的、別種內容（UI 15.2 節；QD-5）', () => {
  it('沒有選東西時每一個動作都不做、不丟例外', async () => {
    const ed = await open(await browser(pack('mine')))
    ed.setKind('item')
    ed.setField(['name'], 'x'); ed.setJson('{"id":"a"}'); ed.revertAt(['name']); ed.discard(); ed.confirmDrop()
    expect([ed.draft, ed.worldEntry, ed.usage, ed.valueIn(['name']), ed.seriesId, ed.save()]).toEqual([null, undefined, null, undefined, null, null])
    expect(ed.changes).toEqual([])
    expect(ed.selfProblems).toEqual([])
    expect(ed.guard(() => {})).toBe(true)
  })

  it('改內建的一筆：存成包裡的覆寫；一欄一欄還原、整筆還原都回到內建的樣子', async () => {
    const st = await browser(pack('mine'))
    const ed = await open(st)
    ed.setKind('item'); ed.scope = 'all'
    const it0 = ed.page.items.find((x) => x.id !== 'it_mine')!
    ed.select('item', it0.id)
    const name = ed.draft!.name
    ed.setField(['name'], '改掉內建的'); ed.save(); await ed.flush()
    expect(await has(st, 'mine', '改掉內建的')).toBe(true)
    expect(JSON.stringify(ed.changes)).toContain('改掉內建的')
    ed.revertAt(['name'])
    expect(ed.draft!.name).toBe(name)
    expect(ed.dropMine()).toBe(true); await ed.flush()
    expect(ed.sel).toEqual({ kind: 'item', id: it0.id })
    expect(ed.draft!.name).toBe(name)
    expect(await has(st, 'mine', '改掉內建的')).toBe(false)
  })

  it('AI 起草的放進來：不認得的種類不收；別種的會切過去；複製出來的是還沒存的新一筆', async () => {
    const ed = await open(await browser(pack('mine')))
    expect(ed.openDraft('沒有這種', item('a', 'b') as never)).toBe(false)
    ed.setKind('npc')
    expect(ed.openDraft('item', item('it_ai', 'AI 起草的') as never)).toBe(true)
    expect(ed.kind).toBe('item')
    ed.save()
    expect(ed.copy()).toBe(true)
    expect(ed.isNew).toBe(true)
    expect(ed.sel!.id).not.toBe('it_ai')
    ed.discard()
    expect(ed.sel).toBeNull()
    // 搜尋與跳過去、用在哪
    ed.openSearch(); ed.query = 'AI 起草的'
    ed.jump(ed.hits.find((h) => h.id === 'it_ai')!)
    expect(ed.searchOpen).toBe(false)
    expect(ed.draft).toMatchObject({ name: 'AI 起草的' })
    expect(ed.usage).not.toBeNull()
  })
})
