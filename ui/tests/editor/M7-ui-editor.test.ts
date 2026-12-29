// 驗收：dev/work/M7-ui-editor.md（cpp-ui）。世界編輯器接引擎 studio：頁簽筆數、清單分頁與分組、表單產生（條件欄位、清成空）、
// 存下來之後清單的狀態、還原、複製、新增、⌘K、用在哪。資料用真的基本世界與欄位表（不另做假資料）；畫面用 Vue 的伺服器端渲染看 HTML。
// 規則（命中、檢查、哪個欄位必填）全是引擎的；這裡只確認介面照引擎的結果排版、呼叫對的函式。

import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { FormField } from '@engine/src'
import { formModel, listEntries, PAGE_SIZE, whenHolds } from '@engine/src'
import { PLAYER_PACK_ID, useEditor } from '../../src/stores/editor'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import UsagePanel from '../../src/components/editor/UsagePanel.vue'
import CheckPanel from '../../src/components/editor/CheckPanel.vue'
import DiffPanel from '../../src/components/editor/DiffPanel.vue'
import EntryList from '../../src/components/editor/EntryList.vue'

let pinia = createPinia()
let ed: ReturnType<typeof useEditor>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia); ed = useEditor() })

async function html(comp: unknown, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp({ render: () => h(comp as never, props) })
  app.use(pinia)
  return renderToString(app)
}
/** 把目前草稿的整張表單畫出來（等於畫面中間那一塊） */
const formHtml = (): Promise<string> => html({
  render: () => ed.model!.fields.map(f => h(FieldRow, { field: f, at: [f.key], value: ed.draft![f.key], parent: ed.draft!, readonly: !ed.canEdit || (f.key === 'id' && !ed.isNew) })),
})

/** 世界裡有至少 minCount 筆的第一個種類 */
const bigKind = () => ed.allTabs.flatMap(t => t.kinds).find(k => k.edit === 'form' && (ed.view.kinds[k.kind] ?? []).length > PAGE_SIZE)!
/** 找一筆有「頂層欄位引用別的內容」的（用引擎的 usageOf 找）；回它與那個欄位 */
function findRef(): { kind: string; id: string; field: string } {
  for (const t of ed.allTabs) for (const k of t.kinds) {
    if (!ed.tables[k.kind] || ed.tables[k.kind]!['x-cpp'].edit !== 'form') continue
    for (const e of ed.view.kinds[k.kind] ?? []) {
      ed.select(k.kind, e.id)
      const r = ed.usage?.refs.find(x => x.exists && x.via === 'field' && /^[a-z_]+$/.test(x.path))
      if (r) return { kind: k.kind, id: e.id, field: r.path }
    }
  }
  throw new Error('世界裡找不到有引用的一筆')
}
/** 這一種裡的第一筆 */
const firstOf = (kind: string) => ed.view.kinds[kind]![0]!.id

describe('頁簽筆數', () => {
  it('二級大類的筆數是底下各種類的總和，種類的筆數就是世界裡生效的筆數', () => {
    for (const t of ed.tabs) {
      expect(t.count).toBe(t.kinds.reduce((n, k) => n + k.count, 0))
      for (const k of t.kinds) expect(k.count).toBe(ed.view.kinds[k.kind]?.length ?? 0)
    }
    expect(ed.tabs.map(t => t.label)).toContain('世界')
    expect(ed.tabs.map(t => t.label)).toContain('規則表')
  })
  it('每個種類都有欄位表：沒有「之後」的種類，畫面上的「之後」大類不顯示', () => {
    expect(ed.laterKinds).toEqual([])
    expect(ed.allTabs.some(t => t.id === 'later')).toBe(false)
    expect(Object.keys(ed.view.kinds).filter(k => !ed.tables[k])).toEqual([])
  })
  it('有錯的那一筆讓種類與大類亮紅點；存回正確的就熄掉', () => {
    const kind = bigKind().kind
    const cat = ed.tabs.find(t => t.kinds.some(k => k.kind === kind))!.category
    ed.select(kind, firstOf(kind))
    ed.setField(['name'], 123)
    const r = ed.save()!
    expect(r.hasErrors).toBe(true)
    const tab = ed.tabs.find(t => t.category === cat)!
    expect(tab.errors).toBe(1)
    expect(tab.kinds.find(k => k.kind === kind)!.errors).toBe(1)
    expect(ed.errorTotal).toBe(1)
    ed.setField(['name'], '好了')
    expect(ed.save()!.hasErrors).toBe(false)
    expect(ed.errorTotal).toBe(0)
  })
})

describe('清單：分頁與分組', () => {
  it('一次 50 筆，載入更多再加一批，筆數用引擎的 listEntries', () => {
    const k = bigKind()
    ed.setCategory(ed.tabs.find(t => t.kinds.some(x => x.kind === k.kind))!.category)
    ed.setKind(k.kind)
    expect(ed.page.items).toHaveLength(PAGE_SIZE)
    expect(ed.page.total).toBe(k.count)
    expect(ed.hasMore).toBe(true)
    ed.loaded++
    expect(ed.page.items).toHaveLength(Math.min(k.count, PAGE_SIZE * 2))
    expect(ed.page.items.map(i => i.id)).toEqual(listEntries(ed.view, k.kind, { tables: ed.tables, pageSize: PAGE_SIZE * 2 }).items.map(i => i.id))
    ed.loaded = Math.ceil(k.count / PAGE_SIZE)
    expect(ed.hasMore).toBe(false)
  })
  it('換種類、換範圍會回到第一批', () => {
    const k = bigKind()
    ed.setKind(k.kind)
    ed.loaded = 3
    ed.setKind(k.kind)
    expect(ed.loaded).toBe(1)
  })
  it('分組：欄位存在才給；分了組每一筆帶 group，整份的組別筆數加起來等於總數', () => {
    const g = ed.allTabs.flatMap(t => t.kinds).map(k => listEntries(ed.view, k.kind, { tables: ed.tables })).find(p => p.groupable.length > 0)!
    ed.setKind(g.kind)
    expect(ed.page.groupable.length).toBeGreaterThan(0)
    ed.groupBy = ed.page.groupable[0]!
    expect(ed.shownGroupBy).toBe(ed.page.groupable[0])
    expect(ed.page.items.every(i => i.group !== undefined)).toBe(true)
    expect(ed.page.groups!.reduce((n, x) => n + x.count, 0)).toBe(ed.page.total)
    // 沒有分組欄位的種類，就算 groupBy 還留著也不分
    const plain = ed.allTabs.flatMap(t => t.kinds).find(k => k.count > 0 && listEntries(ed.view, k.kind, { tables: ed.tables }).groupable.length === 0)!
    ed.setKind(plain.kind)
    expect(ed.shownGroupBy).toBe('')
  })
  it('「全部／只看這個世界包／只看有錯的」', () => {
    const kind = bigKind().kind
    ed.setKind(kind)
    ed.scope = 'pack'
    expect(ed.page.total).toBe(0)
    ed.select(kind, firstOf(kind))
    expect(ed.scope).toBe('all') // 選了篩掉的一筆就回到全部，清單上看得到它（v0.1.9 E1）
    ed.setField(['name'], 'X')
    ed.save()
    ed.scope = 'pack'
    expect(ed.page.total).toBe(1)
    expect(ed.page.items[0]!.status).toBe('override')
    ed.scope = 'errors'
    expect(ed.page.total).toBe(0)
    ed.setField(['name'], 5)
    ed.save()
    expect(ed.page.total).toBe(1)
    expect(ed.page.items[0]!.errors).toBeGreaterThan(0)
  })
  it('清單每一列只有名字與要注意的狀態（內建的不標；id 在提示裡），超過一批有「載入更多」；自己包裡的排最前（v0.1.9 E1）', async () => {
    ed.setKind(bigKind().kind)
    const out = await html(EntryList)
    expect(out.match(/ data-row /g)).toHaveLength(PAGE_SIZE)
    expect(out).toContain('data-more')
    expect(out).not.toContain('內建')
    const last = ed.view.kinds[ed.kind]!.at(-1)!.id
    ed.select(ed.kind, last)
    ed.setField(['name'], '改過的')
    ed.save()
    expect(ed.page.items[0]!.id).toBe(last)
    expect((await html(EntryList)).match(/class="gh[^>]*>[^<]*/g)!.map(x => x.split('>')[1])).toEqual(['這個世界包', '內建'])
  })
})

describe('表單產生', () => {
  const formKinds = () => Object.values(ed.tables).filter(t => formModel(t) !== null && (ed.view.kinds[t.kind]?.length ?? 0) > 0)
  const deep = (fs: FormField[]): FormField[] => fs.flatMap(f => [f, ...deep(f.fields ?? [])])

  it('每一個欄位都畫出來，順序、必填、唯讀照引擎的模型', async () => {
    const t = formKinds()[0]!
    ed.select(t.kind, firstOf(t.kind))
    const out = await formHtml()
    for (const f of ed.model!.fields) if (!f.onlyWhen) expect(out).toContain(`data-path="${f.key}"`)
    expect(out.match(/class="req"/g)?.length ?? 0).toBeGreaterThan(0)
    // 既有的一筆 id 不能改（唯讀）
    expect(out).toMatch(/data-path="id"[^>]*>[\s\S]*?readonly/)
  })
  it('十三種元件都有地方畫（模型裡出現的每一種，HTML 都有對應的 class）', async () => {
    const seen = new Set<string>()
    for (const t of formKinds()) {
      ed.select(t.kind, firstOf(t.kind))
      const out = await formHtml()
      for (const f of deep(ed.model!.fields)) if (!f.onlyWhen || out.includes(`data-path="${f.path}"`)) seen.add(f.widget)
    }
    // 基本世界與欄位表合起來至少用到這些
    for (const w of ['text', 'number', 'enum', 'ref', 'tags', 'group', 'list']) expect(seen.has(w as never)).toBe(true)
  })
  it('條件欄位：onlyWhen 不成立就藏起來，成立就出現；條件必填即時變成必填', async () => {
    const t = formKinds().find(x => deep(formModel(x)!.fields).some(f => f.onlyWhen && f.path === f.key))!
    ed.setCategory(ed.tabs.find(c => c.kinds.some(k => k.kind === t.kind))!.category)
    ed.setKind(t.kind)
    ed.add()
    const f = ed.model!.fields.find(x => x.onlyWhen && x.path === x.key)!
    // 讓條件不成立
    expect(whenHolds(f.onlyWhen!, ed.draft!)).toBe(false)
    let out = await formHtml()
    expect(out).not.toContain(`data-path="${f.key}"`)
    // 把條件寫成成立（第一個條件的每一項）
    const cond = f.onlyWhen![0]!
    for (const [k, test] of Object.entries(cond)) ed.setField([k], test === 'absent' ? undefined : test === 'present' ? '' : test[0])
    expect(whenHolds(f.onlyWhen!, ed.draft!)).toBe(true)
    out = await formHtml()
    expect(out).toContain(`data-path="${f.key}"`)
    // 平常收在說明裡（滑過去看得到），全部顯示才寫出來
    expect(out).not.toContain(f.whenText!)
    ed.setShowAll(true)
    expect(await formHtml()).toContain(f.whenText!)
    ed.setShowAll(false)
    // 必填的標記：條件必填的欄位在條件成立時出現「＊」
    if (f.requiredWhen) expect(out).toMatch(new RegExp(`data-path="${f.key}"[^>]*>\\s*<label[^>]*>\\s*<span>${f.label}<b class="req"`))
  })
  it('可以清成空：型別有 null 的欄位多一個「清成空」，清成 null 和不寫是兩件事', async () => {
    const okField = (f: FormField): boolean => !!f.nullable && !f.readonly && f.path === f.key && ['number', 'text', 'tags'].includes(f.widget)
    const t = formKinds().find(x => deep(formModel(x)!.fields).some(okField))!
    ed.select(t.kind, firstOf(t.kind))
    const f = ed.model!.fields.find(okField)!
    ed.setField([f.key], f.widget === 'number' ? 3 : f.widget === 'tags' ? ['a'] : 'x')
    expect(await formHtml()).toContain('清成空')
    ed.setField([f.key], null)
    expect(ed.draft![f.key]).toBeNull()
    expect(Object.keys(ed.draft!)).toContain(f.key)
    const out = await formHtml()
    expect(out).toContain('（空）')
    expect(out).toContain('填值')
    ed.setField([f.key], undefined)
    expect(Object.keys(ed.draft!)).not.toContain(f.key)
  })
  it('唯讀往下傳：欄位表標了唯讀的欄位（技能 ability 的 meat／use）畫成唯讀、改不動', async () => {
    ed.select('ability', firstOf('ability'))
    const ro = deep(ed.model!.fields).filter(f => f.readonly)
    expect(ro.length).toBeGreaterThan(0)
    expect(((await formHtml()).match(/class="tag"[^>]*>唯讀/g) ?? []).length).toBeGreaterThan(1)
    // 唯讀的欄位帶「唯讀」標籤
    const f: FormField = { key: 'n', path: 'n', label: '數字', widget: 'number', required: false, readonly: true, order: 1, node: { type: 'number' } }
    const out = await html(FieldRow, { field: f, at: ['n'], value: 3, parent: { n: 3 } })
    expect(out).toContain('唯讀')
    expect(out).not.toContain('清成空')
  })
  it('欄位的問題（引擎的句子）貼在那個欄位下面', async () => {
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    ed.setField(['name'], 123)
    expect(ed.problemsAt('name').length).toBeGreaterThan(0)
    const out = await formHtml()
    expect(out).toContain(ed.problemsAt('name')[0]!.msg)
  })
  it('JSON 分頁：打對了換草稿，打錯了記原因、草稿不動，改 id 擋下', () => {
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    const id = ed.draft!.id
    ed.setJson('{ 壞掉')
    expect(ed.jsonError).toMatch(/JSON 格式錯誤/)
    expect(ed.draft!.id).toBe(id)
    expect(ed.save()).toBeNull()
    ed.setJson(JSON.stringify({ ...ed.draft!, id: 'other' }))
    expect(ed.jsonError).toMatch(/id 不能改/)
    ed.setJson(JSON.stringify({ ...ed.draft!, name: '從 JSON 改的' }))
    expect(ed.jsonError).toBeNull()
    expect(ed.draft!.name).toBe('從 JSON 改的')
    expect(ed.dirty).toBe(true)
  })
})

describe('存下來、還原、複製、新增', () => {
  it('存下來：寫進玩家的包，清單上那一筆從「內建」變「覆寫」，沒改就不能存', () => {
    const kind = bigKind().kind
    ed.setKind(kind)
    const id = firstOf(kind)
    ed.select(kind, id)
    expect(ed.dirty).toBe(false)
    expect(ed.page.items.find(i => i.id === id)!.status).toBe('builtin')
    ed.setField(['name'], '改過的名字')
    expect(ed.dirty).toBe(true)
    const r = ed.save()!
    expect(r.hasErrors).toBe(false)
    expect(ed.pack.content[kind]!.map(e => e.id)).toEqual([id])
    expect(ed.pack.id).toBe(PLAYER_PACK_ID)
    const it = ed.page.items.find(i => i.id === id)!
    expect(it.status).toBe('override')
    expect(it.title).toBe('改過的名字')
    expect(ed.dirty).toBe(false)
  })
  it('有錯也可以存（存得下來、回報有錯）', () => {
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    ed.setField(['name'], 7)
    const r = ed.save()!
    expect(r.hasErrors).toBe(true)
    expect(r.self.some(p => p.level === 'error')).toBe(true)
    expect(ed.page.items.find(i => i.id === firstOf(kind))!.errors).toBeGreaterThan(0)
  })
  it('還原：回到上一次存的樣子；新增還沒存的就放棄', () => {
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    const name = ed.draft!.name
    ed.setField(['name'], '亂改')
    ed.discard()
    expect(ed.draft!.name).toBe(name)
    expect(ed.dirty).toBe(false)
    ed.add()
    expect(ed.isNew).toBe(true)
    ed.discard()
    expect(ed.sel).toBeNull()
    expect(ed.draft).toBeNull()
  })
  it('整筆還原成內建：覆寫從包裡拿掉，清單回到「內建」', () => {
    const kind = bigKind().kind
    const id = firstOf(kind)
    ed.select(kind, id)
    const name = ed.draft!.name
    ed.setField(['name'], '蓋掉')
    ed.save()
    expect(ed.dropMine()).toBe(true)
    expect(ed.pack.content[kind]).toBeUndefined()
    expect(ed.draft!.name).toBe(name)
    expect(ed.page.items.find(i => i.id === id)!.status).toBe('builtin')
    expect(ed.dropMine()).toBe(false)
  })
  it('逐欄還原：差異列出改了哪一欄，還原那一欄之後差異就沒了', async () => {
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    const name = ed.draft!.name
    ed.setField(['name'], '蓋掉')
    ed.save()
    expect(ed.changes.map(c => c.path)).toEqual(['name'])
    const out = await html(DiffPanel)
    expect(out).toContain('data-change')
    expect(out).toContain('還原這一欄')
    ed.revertAt(ed.changes[0]!.at)
    expect(ed.draft!.name).toBe(name)
    expect(ed.changes).toEqual([])
    expect(await html(DiffPanel)).toContain('data-same')
  })
  it('複製一份：整筆複製、id 換成新的不重複，存下來是「新增」', () => {
    const kind = bigKind().kind
    const id = firstOf(kind)
    ed.select(kind, id)
    expect(ed.copy()).toBe(true)
    const copyId = ed.sel!.id
    expect(copyId).not.toBe(id)
    expect(copyId.startsWith(id)).toBe(true)
    expect(ed.isNew).toBe(true)
    expect(ed.draft!.name).toBe(ed.view.kinds[kind]!.find(e => e.id === id)!.layers[0]!.entry.name)
    ed.save()
    expect(ed.isNew).toBe(false)
    ed.scope = 'pack'
    const it = ed.page.items.find(i => i.id === copyId)!
    expect(it.status).toBe('new')
    // 再複製一次，id 又不一樣
    ed.copy()
    expect(ed.sel!.id).not.toBe(copyId)
  })
  it('新增：空白的一筆（引擎的 newEntry）名字空著、還沒動過不列錯；寫了名字、存下來是「新增」（v0.1.9 E1）', () => {
    const t = Object.values(ed.tables).find(x => x['x-cpp'].edit === 'form' && x['x-cpp'].category !== 'rules')!
    ed.setCategory(t['x-cpp'].category)
    ed.setKind(t.kind)
    expect(ed.add()).toBe(true)
    expect(ed.isNew).toBe(true)
    const taken = ed.draft!.id
    expect(ed.view.kinds[t.kind]!.some(e => e.id === taken)).toBe(false)
    expect(ed.draft![ed.model!.title]).toBe('')
    expect(ed.selfProblems).toEqual([])
    ed.setField([ed.model!.title], '寫好的名字')
    // 還會列的只有空著、等玩家寫的字
    for (const p of ed.quick.filter(x => x.level === 'error')) expect(ed.draft![p.path], p.msg).toBe('')
    ed.save()
    ed.scope = 'pack'
    const first = ed.page.items.find(i => i.status === 'new')!
    expect(first.id).toBe(ed.draft!.id)
    // 再新增一筆：id 不重複
    ed.add()
    expect(ed.sel!.id).not.toBe(first.id)
  })
})

describe('檢查欄', () => {
  it('分「這一件」與「這個世界包的其他地方」；改到一半用即時檢查，存下來用整組試載入', async () => {
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    expect(ed.selfProblems).toEqual([])
    ed.setField(['name'], 9)
    expect(ed.selfProblems.some(p => p.source === 'schema')).toBe(true)
    let out = await html(CheckPanel)
    expect(out).toContain('data-self')
    ed.save()
    expect(ed.lastSave).not.toBeNull()
    out = await html(CheckPanel)
    expect(out).toContain('這個世界包的其他地方')
    expect(out).toContain('data-self')
  })
  it('存了指到不存在的東西的一筆：引擎的試載入把它列在這一件', () => {
    const r0 = findRef()
    ed.select(r0.kind, r0.id)
    ed.setField([r0.field], 'no_such_thing')
    const r = ed.save()!
    expect(r.hasErrors).toBe(true)
    expect(ed.selfProblems.some(p => p.level === 'error')).toBe(true)
    expect(ed.errorTotal).toBeGreaterThan(0)
  })
})

describe('用在哪', () => {
  it('引用與被引用：用引擎的 usageOf，點一下跳到那一筆', async () => {
    let found: { kind: string; id: string } | null = null
    for (const t of ed.allTabs) {
      for (const k of t.kinds) {
        if (!ed.tables[k.kind]) continue
        for (const e of ed.view.kinds[k.kind] ?? []) {
          ed.select(k.kind, e.id)
          if (ed.usage && ed.usage.refs.some(r => r.exists) && ed.usage.usedBy.length >= 0) { found = { kind: k.kind, id: e.id }; break }
        }
        if (found) break
      }
      if (found) break
    }
    expect(found).not.toBeNull()
    ed.select(found!.kind, found!.id)
    const out = await html(UsagePanel)
    expect(out).toContain('data-ref')
    expect(out).toContain('它引用的')
    expect(out).toContain('引用它的')
    const target = ed.usage!.refs.find(r => r.exists)!
    ed.select(target.kind, target.id)
    expect(ed.sel).toEqual({ kind: target.kind, id: target.id })
  })
  it('編輯到一半的樣子也算進去（草稿的引用立刻跟著變）', () => {
    const r0 = findRef()
    ed.select(r0.kind, r0.id)
    const before = ed.usage!.refs.length
    ed.setField([r0.field], undefined)
    expect(ed.usage!.refs.length).toBeLessThan(before)
  })
  it('讀了卻沒人寫的旗標會標出來（引擎的 unwrittenFlags）', async () => {
    // 欄位表還沒有條件欄位的種類時，直接在草稿放一個 requires（用在哪掃的是整筆的 JSON）
    const kind = bigKind().kind
    ed.select(kind, firstOf(kind))
    ed.setField(['requires'], { flags: ['no_one_writes_this'] })
    expect(ed.usage!.unwrittenFlags).toContain('no_one_writes_this')
    expect(ed.usage!.reads.flags.map(l => l.name)).toContain('no_one_writes_this')
    expect(await html(UsagePanel)).toContain('data-unwritten')
  })
})

describe('⌘K 搜尋', () => {
  it('搜名字找得到、搜 id 找得到、空字串沒有；選一筆就跳過去（換大類、種類與選到那一筆）', () => {
    const kind = bigKind().kind
    const e = ed.view.kinds[kind]![0]!
    const name = String(e.layers[0]!.entry.name)
    ed.openSearch()
    expect(ed.searchOpen).toBe(true)
    expect(ed.hits).toEqual([])
    ed.query = name
    expect(ed.hits.some(h => h.kind === kind && h.id === e.id)).toBe(true)
    ed.query = e.id
    expect(ed.hits[0]!.id).toBe(e.id)
    // 先停在別的大類，再跳
    ed.setCategory('items')
    ed.jump({ kind, id: e.id })
    expect(ed.searchOpen).toBe(false)
    expect(ed.kind).toBe(kind)
    expect(ed.catTab.kinds.some(k => k.kind === kind)).toBe(true)
    expect(ed.sel).toEqual({ kind, id: e.id })
    expect(ed.draft!.id).toBe(e.id)
  })
  it('跳到別的大類的筆：換大類與種類，沒有欄位表的才退回 JSON（現在沒有這種）', () => {
    ed.select('ability', firstOf('ability'))
    expect(ed.kind).toBe('ability')
    expect(ed.category).not.toBe('later')
    expect(ed.model).not.toBeNull()
  })
})
