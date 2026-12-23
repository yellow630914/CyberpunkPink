// 白箱 S5b：存檔、世界包、提示詞組、用量的瀏覽器儲存與建角草稿（ui/src/lib）。只加測試、不改程式。
// 規格：UI 14、15 節；DATA 15.5；PROMPTS 2.6、2.11、10.9。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it, vi } from 'vitest'
import { migrateSave, packSave, rollbackKeeping, snapshotUse, underageAt, unpackSave, type Snapshot } from '../../src/lib/save'
import { LEGACY_KEYS, idbSaveStorage, memorySaveStorage, migrateLegacy, saveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { legacyProblem, packBundle, savedWorldOf, unpackBundle, worldRetiredWhy } from '../../src/lib/engineSave'
import { defaultStorage, freshPackId, idbStorage, memoryStorage, readPrefs, writePrefs } from '../../src/lib/packStore'
import { defaultPromptsets, freshSetId, freshSetName, idbPromptsets, memoryPromptsets, readActive, writeActive } from '../../src/lib/promptStore'
import { defaultUsage, idbUsage, memoryUsage } from '../../src/lib/usageStore'
import { blobOfDataUrl, dataUrlOf, restoreItemsOf, saveImagesOf } from '../../src/lib/imageData'
import { runOfSaveText } from '../../src/lib/imageSave'
import { clearDraft, parseSnapshot, readDraft, writeDraft } from '../../src/lib/creationDraft'
import { KNOBS, KNOB_KEYS, knobNext, knobRange, knobText } from '../../src/lib/creationKnobs'
import { runStImport, type StWorkerLike } from '../../src/lib/stImport'

/** 假的 IndexedDB：一個 store；可以指定打不開、被擋住、請求失敗，或「請求成功但交易最後中止」（空間不夠時瀏覽器就是這樣） */
type Mode = 'ok' | 'openError' | 'blocked' | 'reqError' | 'abort'
function fakeIdb(auto = false) {
  const st = { mode: 'ok' as Mode, opens: 0, rows: new Map<unknown, unknown>() }
  let key = 0
  const later = (f: () => void) => queueMicrotask(f)
  const factory = { open: () => {
    st.opens++
    const mode = st.mode
    const r: Record<string, any> = {}
    const names = new Set<string>()
    r.result = {
      objectStoreNames: { contains: (n: string) => names.has(n) }, createObjectStore: (n: string) => { names.add(n) },
      transaction: () => {
        const undo = new Map(st.rows)
        const tx: Record<string, any> = { error: null }
        const req = (value: unknown) => {
          const q: Record<string, any> = { result: value, error: null }
          later(() => { if (st.mode === 'reqError') { q.error = null; q.onerror?.() } else q.onsuccess?.() })
          return q
        }
        // 交易在請求都回來之後才結束
        setTimeout(() => {
          if (st.mode === 'abort') { st.rows = undo; tx.onabort?.() }
          else if (st.mode === 'reqError') { st.rows = undo; tx.onerror?.() }
          else tx.oncomplete?.()
        }, 5)
        tx.objectStore = () => ({
          getAll: () => req([...st.rows.values()]),
          put: (v: { id: unknown }) => { st.rows.set(v.id, v); return req(v.id) },
          add: (v: unknown) => { st.rows.set(++key, v); return req(key) },
          delete: (id: unknown) => { st.rows.delete(id); return req(undefined) },
          clear: () => { st.rows.clear(); return req(undefined) },
        })
        return tx
      },
    }
    later(() => { if (mode === 'openError') r.onerror?.(); else if (mode === 'blocked') r.onblocked?.(); else { r.onupgradeneeded?.(); r.onsuccess?.() } })
    return r
  } }
  void auto
  return { st, factory: factory as unknown as IDBFactory }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('存檔的打包與讀回（UI 15 節；save.ts）', () => {
  const meta = { label: 'x', day: 1, time: '', place: '', savedAt: '' }
  it('讀不出來的七種：每一種都說得出原因，不丟錯', () => {
    const bad = ['', '{', 'null', '3', '[]', '{}', JSON.stringify({ format: 'cyberpunkpink-save', version: 99, state: {} }), JSON.stringify({ format: 'cyberpunkpink-save', version: 'x', state: {} }), JSON.stringify({ format: 'cyberpunkpink-save', version: 4 })]
    for (const raw of bad) { const r = unpackSave(raw); expect(r.ok, raw).toBe(false); if (!r.ok) expect(r.error, raw).toMatch(/。$/) }
  })
  it('舊版升級補空的欄位、不蓋掉已經有的；原本的物件不動', () => {
    const f = { format: 'f', version: 1, meta, state: { home: { a: 1 } } as Record<string, unknown> }
    expect(migrateSave(f)).toMatchObject({ version: 4, state: { home: { a: 1 }, subnet: null, dyes: {} } })
    expect(f.version).toBe(1)
    const v1 = unpackSave(JSON.stringify({ day: 3, minutes: 5 }))
    expect(v1.ok && v1.file.meta.label).toBe('第 3 天')
    const now = unpackSave(packSave({ a: 1 }, meta))
    expect(now.ok && now.file.state).toEqual({ a: 1 })
  })
  it('年齡低於 18 整筆不讀、寫出位置；18 可以、不是數字的不判斷（UI 14 節既有的年齡限制）', () => {
    expect(underageAt({ a: [{ age: 17 }], age: 18, b: { age: '9' }, c: null })).toEqual(['a[0].age'])
    expect(underageAt({ age: 5 })).toEqual(['age'])
    expect(underageAt(JSON.parse('{"__proto__":{"age":3}}'))).toHaveLength(1)
    const r = unpackSave(packSave({ npcs: [{ age: 1 }, { age: 2 }, { age: 3 }, { age: 4 }] }, meta))
    expect(!r.ok && r.error).toContain('npcs[2].age）')
  })
  it('回退保留紀錄、性經歷、記憶；快照裡沒有那個人就不加；不共用物件', () => {
    const cur = { log: ['新'], sexRecord: { n: 2 }, npcs: { a: { memories: ['m2'] }, gone: { memories: ['x'] } } }
    const snap = { log: ['舊'], sexRecord: { n: 1 }, npcs: { a: { memories: [] } }, money: 5 }
    const out = rollbackKeeping(cur as never, snap as never, '收回') as unknown as typeof snap
    expect(out).toEqual({ log: ['收回', '新'], sexRecord: { n: 2 }, npcs: { a: { memories: ['m2'] } }, money: 5 })
    out.log.push('z')
    expect(cur.log).toEqual(['新'])
    expect(rollbackKeeping({ log: [] }, { log: ['a'] })).toEqual({ log: [] })
  })
  it('快照能不能用：舊的階段灰掉而且有原因', () => {
    const s = (id: string, kind: string) => ({ id, kind }) as Snapshot
    const list = [s('0', '入口'), s('1', '階段'), s('2', '階段'), s('3', '戰鬥')]
    expect(list.map((x) => snapshotUse(list, x).reason === null)).toEqual([true, false, true, true])
    expect(snapshotUse(list, list[1]!).reason).toMatch(/。$/)
    expect(snapshotUse([], s('9', '階段')).reason).not.toBeNull()
  })
  it('外層的存檔：舊的假存檔、別的遊戲、比較新、缺內容、未成年各有原因；世界欄只認 formal（0cy）', () => {
    const ok = packBundle('{}', {}, meta)
    expect(unpackBundle(ok).ok).toBe(true)
    const chg = (o: object) => unpackBundle(JSON.stringify({ ...JSON.parse(ok), ...o }))
    const errs = [unpackBundle('x'), unpackBundle('null'), chg({ format: 'cyberpunkpink-save' }), chg({ version: 2 }), chg({ version: '1' }), chg({ engine: 3 }), chg({ legacy: null }), chg({ legacy: { a: { age: 3 } } })]
    for (const r of errs) expect(!r.ok && r.error).toMatch(/。$/)
    expect([savedWorldOf({}), savedWorldOf({ world: 'demo' }), savedWorldOf({ world: 'formal' })]).toEqual(['demo', 'demo', 'formal'])
    expect([worldRetiredWhy({ world: 'formal' }), worldRetiredWhy({}) !== null]).toEqual([null, true])
  })
  it('舊資料那一半的形狀：每一種壞法都指得出欄位', () => {
    expect(legacyProblem({})).toBeNull()
    for (const [l, k] of [[{ dyes: [] }, 'dyes'], [{ party: {} }, 'party'], [{ money: { fav: 'x' } }, 'money'], [{ coatClosed: 1 }, 'coatClosed'], [{ npcs: null }, 'npcs']] as const) expect(legacyProblem(l)).toContain(k)
  })
  it('從存檔文字讀是哪一局：壞的、缺的是 null', () => {
    for (const t of ['', '{', 'null', '{}', '{"state":3}', '{"state":{}}', '{"state":{"rng":1}}']) expect(runOfSaveText(t), t).toBeNull()
    expect(runOfSaveText('{"state":{"rng":{"seed":7}}}')).toBe('7')
    expect(runOfSaveText('{"state":{"run":"r9","rng":{"seed":7}}}')).toBe('r9')
  })
})

describe('存檔放在 IndexedDB（0ke-S）', () => {
  const row = { id: 'slot-0', label: 'a', data: 'x' }
  it('寫、讀、刪；空的一批不開交易；資料庫只開一次', async () => {
    const { st, factory } = fakeIdb()
    const s = idbSaveStorage(factory)
    await s.apply([])
    expect(st.opens).toBe(0)
    await s.apply([{ put: row }, { put: { ...row, id: 'quick' } }])
    await s.apply([{ remove: 'quick' }])
    expect(await s.getAll()).toEqual([row])
    expect(st.opens).toBe(1)
  })
  it('打不開、被擋住：丟錯而且下一次會重開；請求失敗、交易中止（空間不夠）：丟錯，不說存好了', async () => {
    const { st, factory } = fakeIdb()
    const s = idbSaveStorage(factory)
    st.mode = 'openError'; await expect(s.getAll()).rejects.toThrow('打不開')
    st.mode = 'blocked'; await expect(s.getAll()).rejects.toThrow('擋住')
    st.mode = 'ok'; expect(await s.getAll()).toEqual([])
    st.mode = 'reqError'
    await expect(s.getAll()).rejects.toThrow('出錯')
    await expect(s.apply([{ put: row }])).rejects.toThrow('出錯')
    st.mode = 'abort'; await expect(s.apply([{ put: row }])).rejects.toThrow('中止')
    st.mode = 'ok'; expect(await s.getAll()).toEqual([])
  })
  it('舊的 localStorage 搬過來：壞的 JSON 與形狀不留、已經有的格子不蓋、寫不進去就留著下次再試', async () => {
    const make = (o: Record<string, string>) => { const m = new Map(Object.entries(o)); return { m, ls: { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k) } } } }
    const old = { [LEGACY_KEYS.slots]: JSON.stringify([{ label: 'A', data: '1' }, null, { label: 'C', data: '3', savedAt: 't' }]), [LEGACY_KEYS.autos]: '{"x":1}', [LEGACY_KEYS.quick]: '{壞', [LEGACY_KEYS.current]: JSON.stringify({ data: 5 }) }
    const s = memorySaveStorage()
    s.rows.set('slot-0', { id: 'slot-0', label: '新', data: '9' })
    const a = make(old)
    s.failWrites = true
    expect(await migrateLegacy(s, a.ls)).toBe(0)
    expect(a.m.size).toBe(4)
    s.failWrites = false
    expect(await migrateLegacy(s, a.ls)).toBe(1)
    expect(s.rows.get('slot-0')!.data).toBe('9')
    expect(s.rows.get('slot-2')).toEqual({ id: 'slot-2', label: 'C', data: '3', savedAt: 't' })
    expect([...a.m.keys()].sort()).toEqual([LEGACY_KEYS.autos, LEGACY_KEYS.quick].sort())
    expect(await migrateLegacy(s, undefined)).toBe(0)
    expect(await migrateLegacy(s, make({}).ls)).toBe(0)
    expect(await migrateLegacy({ ...s, getAll: async () => { throw new Error('x') } }, make(old).ls)).toBe(0)
  })
  it('沒有 IndexedDB 的環境退回記憶體，整頁共用同一份；測試換掉後會還原', async () => {
    setSaveStorage()
    expect(saveStorage()).toBe(saveStorage())
    expect(saveStorage().kind).toBe('memory')
    const mine = memorySaveStorage()
    setSaveStorage(mine)
    expect(saveStorage()).toBe(mine)
    setSaveStorage()
    expect(saveStorage()).not.toBe(mine)
  })
})

describe('世界包、提示詞組、用量的儲存（DATA 15.5、PROMPTS 2.6、2.11）', () => {
  const pack = (id: string) => ({ id, name: id, content: {} }) as never
  const set = { name: 's', tasks: {} } as never
  it('三種 IndexedDB 版：放、列、刪；存進去的是複本，之後改原物件不影響', async () => {
    const p = { id: 'a', name: '一' }
    const ps = idbStorage(fakeIdb().factory)
    await ps.put(p as never); p.name = '二'
    expect((await ps.list())[0]!.pack).toMatchObject({ name: '一' })
    await ps.remove('a'); expect(await ps.list()).toEqual([])
    const ss = idbPromptsets(fakeIdb().factory)
    await ss.put('set_1', set); expect((await ss.list())[0]!.id).toBe('set_1')
    await ss.remove('set_1'); expect(await ss.list()).toEqual([])
    const us = idbUsage(fakeIdb().factory)
    await us.add([{ at: 5 }, { at: 1 }] as never); expect((await us.list()).map((r) => r.at)).toEqual([1, 5])
    await us.replace([{ at: 9 }] as never); expect((await us.list()).map((r) => r.at)).toEqual([9])
  })
  it('打不開、被擋住、請求失敗都丟錯，下一次再開；用量的交易中止也丟錯', async () => {
    for (const make of [idbStorage, idbPromptsets, idbUsage] as Array<(f: IDBFactory) => { list(): Promise<unknown[]> }>) {
      const { st, factory } = fakeIdb()
      const s = make(factory)
      st.mode = 'openError'; await expect(s.list()).rejects.toThrow('打不開')
      st.mode = 'blocked'; await expect(s.list()).rejects.toThrow('擋住')
      st.mode = 'reqError'; await expect(s.list()).rejects.toThrow('出錯')
      st.mode = 'ok'; expect(await s.list()).toEqual([])
    }
    const { st, factory } = fakeIdb()
    const u = idbUsage(factory)
    await u.list()
    st.mode = 'abort'; await expect(u.add([{ at: 1 }] as never)).rejects.toThrow('中止')
    st.mode = 'reqError'; await expect(u.replace([])).rejects.toThrow('出錯')
  })
  it('前提：空間不夠時交易中止，資料真的沒有留下來（世界包、提示詞組）', async () => {
    for (const run of [async (f: IDBFactory) => { const s = idbStorage(f); await s.put(pack('big')).catch(() => {}); await wait(15); return s.list() }, async (f: IDBFactory) => { const s = idbPromptsets(f); await s.put('set_1', set).catch(() => {}); await wait(15); return s.list() }]) {
      const { st, factory } = fakeIdb()
      st.mode = 'abort'
      expect(await run(factory)).toEqual([])
    }
  })
  it.fails('S5b-9a 世界包存不進去（交易中止）要丟錯，畫面才知道沒存到（0ke-S 對存檔的做法）', async () => {
    const { st, factory } = fakeIdb()
    st.mode = 'abort'
    await expect(idbStorage(factory).put(pack('big'))).rejects.toThrow()
  })
  it.fails('S5b-9b 提示詞組也一樣', async () => {
    const { st, factory } = fakeIdb()
    st.mode = 'abort'
    await expect(idbPromptsets(factory).put('set_1', set)).rejects.toThrow()
  })
  it('記憶體版：照存的先後排、拿到的是複本；沒有 IndexedDB 時的預設是記憶體', async () => {
    const m = memoryPromptsets()
    await m.put('b', set); await m.put('a', set)
    expect((await m.list()).map((x) => x.id)).toEqual(['b', 'a'])
    await m.remove('b'); expect(await m.list()).toHaveLength(1)
    const p = memoryStorage()
    await p.put(pack('x')); (await p.list())[0]!.pack.name = '改'
    expect((await p.list())[0]!.pack.name).toBe('x')
    await p.remove('x'); expect(await p.list()).toEqual([])
    const u = memoryUsage()
    await u.add([{ at: 3 }, { at: 2 }] as never); expect((await u.list()).map((x) => x.at)).toEqual([2, 3])
    await u.replace([]); expect(await u.list()).toEqual([])
    expect([defaultStorage().kind, defaultPromptsets().kind, defaultUsage().kind]).toEqual(['memory', 'memory', 'memory'])
  })
  it('偏好：沒有 localStorage、壞掉的 JSON、型別不對都當沒有；寫一半不洗掉另一半', () => {
    vi.stubGlobal('localStorage', undefined)
    expect([readPrefs(), readActive()]).toEqual([{}, null]); writePrefs({ active: 'a' }); writeActive('a')
    const m = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } })
    writePrefs({ active: 'p' }); writePrefs({ selected: ['p', 'q'] })
    expect(readPrefs()).toEqual({ active: 'p', selected: ['p', 'q'] })
    writeActive('set_2'); expect(readActive()).toBe('set_2')
    for (const v of ['{', 'null', '3', '{"active":3,"selected":[1,"a"]}']) { for (const k of [...m.keys()]) m.set(k, v); expect(readActive(), v).toBeNull(); expect(readPrefs().active, v).toBeUndefined() }
    expect(readPrefs().selected).toEqual(['a'])
    vi.unstubAllGlobals()
  })
  it('新的 id 與名字：全是中文、開頭是數字、撞名都做得出合法的', () => {
    expect([freshPackId(new Set(), '緋夜'), freshPackId(new Set(), '9 Lives!'), freshPackId(new Set(['pack', 'pack_2'])), freshPackId(new Set(), '__')]).toEqual(['pack', 'p_9_lives', 'pack_3', 'pack'])
    expect([freshSetId(new Set()), freshSetId(new Set(['set_2'])), freshSetId(new Set(['set_1', 'x', 'set_3']))]).toEqual(['set_1', 'set_3', 'set_4'])
    expect([freshSetName([], '  '), freshSetName(['a', 'a (2)'], 'a'), freshSetName([], '長'.repeat(200)).length]).toEqual(['未命名', 'a (3)', 70])
  })
})

describe('存檔帶圖（PROMPTS 10.9；只換形狀，不看內容）', () => {
  it('三種位元組都換得成、再換得回來；很大的圖不爆；不是位元組是 null；怪的 mime 用 png', async () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 256)
    for (const d of [big, big.buffer, new Blob([big])]) {
      const url = (await dataUrlOf(d, 'image/webp'))!
      expect(url.startsWith('data:image/webp;base64,')).toBe(true)
      expect(new Uint8Array(await blobOfDataUrl(url)!.arrayBuffer())).toEqual(big)
    }
    expect(await dataUrlOf({ fake: true }, 'image/png')).toBeNull()
    expect(await dataUrlOf(new Uint8Array(), 'x";y')).toBe('data:image/png;base64,')
    expect(await dataUrlOf(new Uint8Array(), undefined)).toBe('data:image/png;base64,')
  })
  it('data URL 的壞樣子是 null；沒寫類型當 png；不是 base64 的照文字解；整批裡壞的略過、順序不變', async () => {
    for (const u of ['', 'http://x', 'data:image/png;base64', 'data:image/png;base64,***', 'data:text/plain,%E0%A4%A']) expect(blobOfDataUrl(u), u).toBeNull()
    expect(blobOfDataUrl('data:,abc')!.type).toBe('image/png')
    expect(await blobOfDataUrl('data:text/plain,%E5%A5%BD')!.text()).toBe('好')
    const meta = (k: string) => ({ key: k, mime: 'image/png' }) as never
    const out = await saveImagesOf([{ meta: meta('1'), data: new Uint8Array([1]) }, { meta: meta('2'), data: 3 }, { meta: meta('3'), data: new Uint8Array([3]) }] as never)
    expect(out.map((x) => (x.meta as unknown as { key: string }).key)).toEqual(['1', '3'])
    expect(restoreItemsOf([...out, { meta: meta('4'), data: 'x' }, { meta: meta('5'), data: 5 }] as never)).toHaveLength(2)
  })
})

describe('建角草稿與起始數字（0ap U5；CHARACTER 5.6 節）', () => {
  it('整份不對是 null；欄位型別不對丟掉、缺的給空的；橋沒選、沒有橋、選了三種分得出來', () => {
    for (const x of [null, 3, [], {}, { v: 2 }]) expect(parseSnapshot(x)).toBeNull()
    const s = parseSnapshot({ v: 1, stepIdx: -1, basic: { name: '露', age: 3 }, attrs: { body: '9', tech: 8, x: null }, kinks: [{ tag: 'a', latent: 1 }, { tag: 'b', latent: true }, 'x', {}], cyber: [{ blueprint: 'x', side: 'q' }, { side: 'l' }], gear: [{ id: 'g', qty: '2' }, { id: 'h', qty: 2 }], abilities: 'x', perks: [1, 'p'] })!
    expect(s).toMatchObject({ stepIdx: 0, basic: { name: '露' }, attrs: { tech: 8 }, kinks: [{ tag: 'a' }, { tag: 'b', latent: true }], cyber: [{ blueprint: 'x' }], gear: [{ id: 'g' }, { id: 'h', qty: 2 }], abilities: [], perks: ['p'], beastLine: '貓', originId: '' })
    expect('bridge' in s).toBe(false)
    expect([parseSnapshot({ v: 1, bridge: null })!.bridge, parseSnapshot({ v: 1, bridge: 'b' })!.bridge]).toEqual([null, 'b'])
  })
  it('存不了、讀到壞的、沒有儲存都不丟錯', () => {
    const boom = { setItem: () => { throw new Error('滿') }, getItem: () => '{', removeItem: () => { throw new Error('x') } }
    writeDraft({} as never, boom); clearDraft(boom)
    expect([readDraft(boom), readDraft(null), readDraft({ getItem: () => null })]).toEqual([null, null, null])
    writeDraft({} as never, null); clearDraft(null)
    const m = new Map<string, string>()
    const st = { setItem: (k: string, v: string) => { m.set(k, v) }, getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => { m.delete(k) } }
    writeDraft(parseSnapshot({ v: 1, originId: 'hive' })!, st)
    expect(readDraft(st)!.originId).toBe('hive')
    clearDraft(st); expect(readDraft(st)).toBeNull()
  })
  it('起始數字：從預設按到兩頭都到得了範圍的兩端，超過就回 null，範圍說得出來', () => {
    for (const k of KNOB_KEYS) {
      const kn = KNOBS[k]
      for (const dir of [1, -1] as const) {
        let v = kn.def
        for (let n = knobNext(k, v, dir), guard = 0; n !== null && guard < 999; n = knobNext(k, v, dir), guard++) v = n
        expect(v, `${k} ${dir}`).toBe(dir === 1 ? kn.hi : kn.lo)
      }
      expect(knobRange(k)).toMatch(/^範圍是 .+～.+。$/)
      expect(knobText(k, 0)).toMatch(/0/)
    }
    expect(knobText('startMoney', 12000)).toBe('C$12,000')
  })
})

describe('SillyTavern 預設在 Worker 裡匯入（PROMPTS 2.6：有逾時）', () => {
  const fake = (o: Partial<StWorkerLike> = {}) => ({ postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null, ...o }) as StWorkerLike & { terminate: ReturnType<typeof vi.fn> }
  const input = { file: 'a.json', text: '{}', at: '' } as never
  it('沒有 Worker 的環境說不支援', async () => {
    expect(await runStImport(input, { make: () => null })).toEqual({ kind: 'unsupported' })
    expect(await runStImport(input)).toEqual({ kind: 'unsupported' })
  })
  it('回答的六種樣子都只結案一次，而且收掉 Worker', async () => {
    const go = async (f: (w: StWorkerLike) => void, o: Partial<StWorkerLike> = {}) => {
      const w = fake(o)
      const p = runStImport(input, { make: () => w, timeoutMs: 1000 })
      f(w)
      const r = await p
      expect(w.terminate).toHaveBeenCalledTimes(1)
      expect(w.onmessage).toBeNull()
      return r
    }
    expect(await go((w) => w.onmessage!({ data: { ok: true, result: { kind: 'preset' } } }))).toEqual({ kind: 'ok', result: { kind: 'preset' } })
    expect(await go((w) => w.onmessage!({ data: { ok: false, why: '壞檔' } }))).toEqual({ kind: 'error', why: '壞檔' })
    expect(await go((w) => w.onmessage!({ data: null }))).toMatchObject({ kind: 'error', why: '匯入沒有回應正確的結果。' })
    expect(await go((w) => w.onerror!({ message: '炸了' }))).toEqual({ kind: 'error', why: '炸了' })
    expect(await go((w) => w.onerror!(null))).toEqual({ kind: 'error', why: 'Worker 出錯了。' })
    expect(await go(() => {}, { postMessage: () => { throw new Error('太大') } })).toEqual({ kind: 'error', why: '太大' })
  })
  it('逾時就中止；取消就中止；收不掉也照樣結案', async () => {
    const w = fake({ terminate: () => { throw new Error('x') } })
    expect(await runStImport(input, { make: () => w, timeoutMs: 5 })).toEqual({ kind: 'timeout', ms: 5 })
    let cancel = () => {}
    const p = runStImport(input, { make: () => fake(), onCancel: (c) => { cancel = c } })
    cancel()
    expect(await p).toEqual({ kind: 'error', why: 'cancelled' })
  })
})
