// v0.1.9 E1：編輯器外殼。資料用真的基本世界與欄位表；畫面用伺服器端渲染看 HTML。
// 不變式 5137：「存下來」先寫進包、檢查後跑；檢查的結果和同步的 save 一樣。
// 不變式 5138：有錯的筆點得到那一格：試載入的位置對得上表單的格子，位置寫成表單上的名字。
// 不變式 5139：自己包裡的在清單最前、打字篩得到、跳過去的那一筆一定在清單上。
// 不變式 5140：表單裡有寫壞的 JSON 格就不能存，也算沒存的東西。
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ContentEntry, WorldPack } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { outward, pathKeys, pathLabel } from '../../src/lib/fieldPath'
import { useEditor } from '../../src/stores/editor'
import CheckPanel from '../../src/components/editor/CheckPanel.vue'
import EntryList from '../../src/components/editor/EntryList.vue'
import SearchPalette from '../../src/components/editor/SearchPalette.vue'
import screen from '../../src/screens/WorldEditorScreen.vue?raw'

const pack = (id: string, content: WorldPack['content'] = {}): WorldPack => ({ format: 'cpp-worldpack', id, name: id, version: 1, role: 'player', content })
const BAD = { id: 'oth_bad', title: '壞任務', line: 'other', start: { kind: 'auto' }, nodes: [{ id: '1', title: 'a', kind: 'combat', combat: { foes: ['zz'] } }], endings: [] } as unknown as ContentEntry
let pinia: Pinia
let ed: ReturnType<typeof useEditor>
beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  ed = useEditor()
  const st = memoryStorage()
  await st.put(pack('mine', { quest: [BAD] }))
  await st.put(pack('empty'))
  ed.useStorage(st)
  ed.useDesignStorage(memoryDesigns())
  await ed.load()
  await ed.open('mine')
})
async function html(c: Component, props: Record<string, unknown> = {}): Promise<string> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:x(.*)*', component: { template: '<i/>' } }] })
  return renderToString(createSSRApp(c, props).use(pinia).use(router))
}

describe('存下來', () => {
  it('saveSoon：先寫進包、結果和 save 一樣；不能存回 null', async () => {
    expect(ed.saveSoon()).toBeNull()
    ed.select('quest', 'oth_bad')
    ed.setField(['title'], '改過')
    const wait = ed.saveSoon()!
    expect([ed.checking, ed.dirty, ed.pack.content.quest![0]!.title]).toEqual([true, false, '改過'])
    const r = await wait
    expect(ed.checking).toBe(false)
    expect(r!.hasErrors).toBe(true)
    ed.setField(['title'], '再改')
    expect(ed.save()!.self).toEqual(r!.self)
  })
  it('寫壞的 JSON 格：說是哪一格、不能存、換筆要問；改好就能存', () => {
    ed.select('quest', 'oth_bad')
    ed.noteBadJson('nodes[0].combat', '少了括號')
    expect(ed.saveBlock).toContain('JSON')
    expect(ed.saveBlock).toContain(ed.labelOf('nodes[0].combat'))
    expect(ed.save()).toBeNull()
    ed.setKind('event')
    expect(ed.asking).toBe(true)
    ed.keepDraft()
    ed.noteBadJson('nodes[0].combat', null)
    expect(ed.saveBlock).toBe('沒有改動。')
    expect(ed.setKind('event')).toBe(true)
  })
})

describe('找到錯在哪', () => {
  it('試載入的錯可以按、位置寫成表單上的名字；按了記下要去的格子', async () => {
    ed.select('quest', 'oth_bad')
    ed.setField(['summary'], 'x')
    ed.save()
    const p = ed.selfProblems.find(x => x.at === 'nodes[0].success')!
    expect(ed.problemsAt('nodes[0].success')).toContain(p)
    const label = ed.labelOf(p.at!)
    expect(label).toMatch(/ 1・/)
    expect(label).not.toMatch(/nodes|success/)
    const out = await html(CheckPanel)
    expect(out).toMatch(/<button[^>]*data-self/)
    expect(out).toContain(label)
    ed.goField(p.at!)
    expect(ed.focusAt).toMatchObject({ path: 'nodes[0].success' })
    expect([ed.mode]).toEqual(['form'])
  })
  it('空的包：沒有其他地方、沒有「筆有錯」；有錯的包：頂端按下去列出有錯的筆', async () => {
    expect(ed.errorTotal).toBe(1)
    ed.openSearch(true)
    expect(ed.hits.map(h => `${h.kind}/${h.id}`)).toEqual(['quest/oth_bad'])
    expect(await html(SearchPalette)).toContain('壞任務')
    ed.closeSearch()
    expect(ed.packEntries).toMatchObject([{ kind: 'quest', id: 'oth_bad', title: '壞任務' }])
    await ed.open('empty')
    expect([ed.errorTotal, ed.elsewhere]).toEqual([0, []])
    expect(await html(CheckPanel)).not.toContain('data-elsewhere')
    expect(screen).toMatch(/v-if="ed\.errorTotal"[^>]*data-errors/)
  })
  it('位置的小工具', () => {
    expect(pathKeys('a[0].b_c')).toEqual(['a', 0, 'b_c'])
    expect(outward('a[0].b')).toEqual(['a[0].b', 'a[0]', 'a'])
    expect(pathLabel(null, 'a[1].b')).toBe('a 2・b')
  })
})

describe('清單與搜尋', () => {
  it('篩這份清單；換種類清掉；跳過去的那一筆在清單上（不在前 50 筆也列）', () => {
    ed.setKind('event')
    const far = ed.view.kinds.event!.at(-1)!
    const name = String(far.layers.at(-1)!.entry.name)
    expect(ed.page.items.some(i => i.id === far.id)).toBe(false)
    ed.select('event', far.id)
    expect(ed.page.items.some(i => i.id === far.id)).toBe(true)
    ed.listQuery = name
    expect(ed.page.items.some(i => i.id === far.id)).toBe(true)
    expect(ed.page.total).toBeLessThan(50)
    ed.listQuery = 'zz_沒有這個'
    ed.select('event', far.id)
    expect(ed.listQuery).toBe('')
    ed.listQuery = 'x'
    ed.setKind('npc')
    expect(ed.listQuery).toBe('')
  })
  it('自己包裡的在最前，分「這個世界包」「內建」兩段', async () => {
    ed.setKind('quest')
    expect(ed.page.items[0]!.id).toBe('oth_bad')
    const out = await html(EntryList)
    expect(out.indexOf('這個世界包')).toBeLessThan(out.indexOf('壞任務'))
  })
  it('搜尋列得出總共幾筆、可以只看一種', () => {
    ed.openSearch()
    ed.query = '阿蓮'
    const all = ed.hitKinds.reduce((n, k) => n + k.count, 0)
    expect(all).toBe(ed.hits.length + ed.moreHits)
    ed.hitKind = 'npc'
    expect(ed.hits.every(h => h.kind === 'npc')).toBe(true)
    expect(ed.hits.some(h => h.title === '阿蓮')).toBe(true)
  })
  it('引用：代號與名字都對得到', () => {
    const e = ed.view.kinds.npc!.find(x => x.layers.at(-1)!.entry.name === '阿蓮')!
    expect(ed.refTo(['npc'], '阿蓮')).toMatchObject({ kind: 'npc', id: e.id })
    expect(ed.refTo(['npc'], e.id)).toMatchObject({ name: '阿蓮' })
    expect(ed.refTo(['npc'], '沒有這個人')).toBeNull()
  })
})
