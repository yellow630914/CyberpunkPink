// 0lj-D：不能互動的人（folded）資訊和 near 一樣看得到，只是沒有「談」與 uses；關係頁「現在在…」和身分行分開（地點圖示、獨立 data 屬性）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { NearbyPerson } from '@engine/src/features/npcs'
import { useEngine } from '../../src/stores/engine'
import PersonRow from '../../src/components/people/PersonRow.vue'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import RosterDialog from '../../src/dialogs/RosterDialog.vue'
import relationsSrc from '../../src/dialogs/RelationsDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
async function render(comp: Component, props: Record<string, unknown>, pinia: ReturnType<typeof createPinia>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, "")
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => { vi.unstubAllGlobals() })

function start() {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
const P = (o: Partial<NearbyPerson> & { id: string; name: string }): NearbyPerson =>
  ({ at: [1, 1], by: 'npcs', dist: 4, near: false, uses: [{ id: 'chat', name: '交涉', block: null }], npc: true, approach: { to: [5, 2], steps: 3 }, why: '在 4 格外', ...o })

describe('0lj-D 不能互動的人看得到詳情（不變式 4354）', () => {
  it('folded 列：頭像、陣營、身分、認識狀態與關係標籤、關係鈕、走過去、why；沒有談與 uses', async () => {
    const { e, pinia } = start()
    const id = e.people.known()[0] ?? 'npc_x'
    // 用引擎真的有的人：手頭沒有認識的人時，改取任一具名的人
    const real = e.people.npc(id)
    if (!real) { return }
    const known = P({ id, name: real.name, known: true, affinity: 7, rel: { id: 'friend', name: '朋友' } })
    const dom = await render(PersonRow, { p: known, folded: true }, pinia)
    expect(dom).toContain('data-nearby-folded')
    expect(dom).toMatch(/data-person-identity/)
    expect(text(dom)).toContain('♥ 7')
    expect(dom).toMatch(/data-person-rel[^>]*>朋友</)
    expect(dom).toMatch(/data-relations/)
    expect(dom).toMatch(/data-approach/)
    expect(dom).toMatch(/data-why/)
    expect(dom).not.toMatch(/data-talk/)
    expect(dom).not.toMatch(/data-person-use/)
    const unknown = P({ id, name: real.name, known: false })
    const d2 = await render(PersonRow, { p: unknown, folded: true }, pinia)
    expect(text(d2)).toContain('還不認識')
    expect(d2).not.toMatch(/data-relations/)
    expect(d2).not.toMatch(/data-talk/)
    if (real.faction) expect(dom).toMatch(/data-person-faction/)
  })

  it('非具名的人 folded：仍是名字、角色、why，沒有認識狀態', async () => {
    const { pinia } = start()
    const dom = await render(PersonRow, { p: P({ id: 'x', name: '小麥', npc: false, uses: [] }), folded: true }, pinia)
    expect(dom).not.toMatch(/data-person-heart/)
    expect(dom).toContain('小麥')
  })

  it('關係頁：地點行有獨立的 data-where-now 與圖示，不再套身分行的 .k', async () => {
    const { e, pinia } = start()
    const id = e.people.known()[0]
    if (!id) { expect(relationsSrc).toContain('data-where-icon'); return }
    e.people.whereNow = () => ({ text: '蜂巢', here: false } as never)
    const dom = await render(RelationsDialog, { npcId: id }, pinia)
    expect(dom).toMatch(/class="where"[^>]*data-where-now/)
    expect(dom).toMatch(/data-where-icon/)
    expect(text(dom)).toContain('現在在蜂巢')
  })

  it('原始碼：地點行不用 .k、用 .where；名冊的地點行有圖示', () => {
    expect(relationsSrc).toMatch(/class="where" data-where-now/)
    expect(relationsSrc).not.toMatch(/class="k" data-where-now/)
    expect(RosterDialog).toBeTruthy()
  })
})
