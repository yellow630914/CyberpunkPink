// SD-3（dev/work/quest-designer-v2.md 6.1 節）：改過內容的世界包套得進現在這一局；做到一半的事開著時不換；拿掉或改掉的內容不弄壞這一局與存檔。
// 引擎用真的（正式世界）；包是寫世界包的人會寫的樣子：新人物、任務線、事件、線索、系列、物品。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { FakeProvider, Game, effectCtx } from '@engine/src'
import type { Change, WorldPack } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import WorldPackSwap from '../../src/components/WorldPackSwap.vue'
import DialogHost from '../../src/components/DialogHost.vue'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import type { DialogName } from '../../src/stores/ui'
import { memoryStorage } from '../../src/lib/packStore'
import { FORMAL_CONTENT } from '../../src/data/formal'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, render } from '../helpers/gapsWorld'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
type Rec = Record<string, any>

const person = (o: Rec = {}): Rec => ({
  id: 'npc_sd3_wakana', name: '若菜', kind: 'runner', gender: 'female', age: 26, occupation: '修船引擎的技師', note: '舊港的技師',
  home: { district: 'hive', block: 'b_hive_atrium' }, haunts: [{ district: 'hive', block: 'b_hive_atrium', time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'] }],
  paths: [{ path: 'fixer', slot: 'main', tier: 2 }], ...o,
})
const quest = (nodes?: Rec[], o: Rec = {}): Rec => ({
  id: 'fx_sd3', title: '最後一次進廠', summary: '陪她查一艘船。', line: 'fixer', start: { kind: 'auto' },
  nodes: nodes ?? [
    { id: 'n1', title: '舊帳本', kind: 'choice', text: '帳本攤在桌上。', options: [{ label: '翻一翻', success: { set_flags: ['fx_sd3_a'], text: '翻到了。' } }, { label: '不翻', success: { set_flags: ['fx_sd3_a'], text: '沒翻。' } }] },
    { id: 'n2', title: '出海紀錄', at: { where: 'block', block: 'b_hive_atrium' }, requires: { flags: ['fx_sd3_a'], affinity: { npc_sd3_wakana: { min: 5 } } }, kind: 'story', text: '她在等你。', success: { complete: 'end' } },
  ],
  endings: [{ id: 'end', title: '查完了' }], ...o,
})
const event = (o: Rec = {}): Rec => ({
  id: 'ev_sd3_engine', name: '冒煙的引擎', scope: 'street', triggers: ['walk', 'lead'], where: { block: 'b_hive_atrium' }, cast: [{ role: 'a', npc: 'npc_sd3_wakana' }],
  text: '$a蹲在冒煙的引擎旁邊。', stages: [{ options: [{ id: 'o1', text: '幫她扶著', ends: true, outcomes: { any: [{ kind: 'affinity', key: 'npc_sd3_wakana', amount: 2 }] } }, { id: 'o2', text: '看著', ends: true }] }], ...o,
})
const content = (): Record<string, Rec[]> => ({
  npc: [person()], quest: [quest()], event: [event()],
  lead: [{ id: 'l_sd3_buoy', name: '還亮著的浮標', kind: 'event', hint: '有一個浮標還亮著。', event: 'ev_sd3_engine', where: { district: 'hive', block: 'b_hive_atrium' } }],
  series: [{ id: 'sd3', name: '若菜與失蹤的船', kind: 'life', journal: { title: '若菜與失蹤的船', summary: '她在找一艘船。' }, members: [{ type: 'quest', id: 'fx_sd3' }, { type: 'event', id: 'ev_sd3_engine' }, { type: 'lead', id: 'l_sd3_buoy' }] }],
  item: [{ id: 'it_sd3_wrench', name: '她的扳手', category: 'consumable', desc: '一把扳手。', grade: 1, price: 10, legal: 'free', size: 0, trade_category: 'food', tags: ['food'] },
    { id: 'wear_sd3_coat', name: '修船外套', category: 'clothing', desc: '一件外套。', grade: 1, price: 10, legal: 'free', size: 1, covers: ['upper'], exposure: 0 }],
})
const pack = (c: Record<string, Rec[]> = content(), version = 1): WorldPack => ({ format: 'cpp-worldpack', id: 'sd3_pack', name: '若菜', version, role: 'player', content: c } as unknown as WorldPack)

/** 一局：包裡的人認識了、進了名冊；任務接了；物品在背包與身上；線索知道了；包裡的事件排著隊；eventOpen 是事件視窗開著 */
function played(o: { event?: boolean; node?: boolean } = {}): string {
  const g = new Game({ features: allFeatures(), content: FORMAL_CONTENT, packs: [pack()], fakeProvider: new FakeProvider(), ai: { ai: 0 } } as never)
  expect(g.loadReport.packs.at(-1)).toMatchObject({ id: 'sd3_pack', status: 'ok', excluded: [] })
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, packs: [pack()] })).toEqual([])
  expect(g.load(e.save())).toBeNull()
  const put = (changes: Change[]): void => void g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
  const fx = (list: Rec[]): void => { const r = g.k.effects.resolve(list as never, effectCtx(g.k, g.state, { source: 'builtin' })); expect(r.errors).toEqual([]); put(r.changes) }
  fx([{ kind: 'meet', npc: 'npc_sd3_wakana' }])
  fx([{ kind: 'affinity', key: 'npc_sd3_wakana', amount: 10 }, { kind: 'roster_add', who: 'npc_sd3_wakana', direct: true }, { kind: 'item', id: 'it_sd3_wrench', qty: 2 }, { kind: 'item', id: 'wear_sd3_coat', qty: 1 }, { kind: 'clue', lead: 'l_sd3_buoy' }])
  expect((g.state.ext.quest as Rec).active).toHaveProperty('fx_sd3')
  if (o.event) g.launch('event', { event: 'ev_sd3_engine', scope: 'street', trigger: 'walk' })
  if (o.node) put([{ op: 'map.at', to: null } as Change])
  if (o.node) g.launch('quest', { quest: 'fx_sd3', node: 'n1' })
  return g.save()
}

const errorsOf = (list: unknown[]): string[] => list.map((x) => (x as Error)?.stack ?? String(x))
let pinia: ReturnType<typeof createPinia>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })
async function swapPanel() {
  const m = mountHeadless(WorldPackSwap, {}, [pinia])
  await vi.waitFor(() => expect(m.setup().current.value ?? m.setup().current).toHaveLength(1), { timeout: 20_000 })
  return m
}
async function world(o: { event?: boolean; node?: boolean } = {}) {
  const e = useEngine(), ed = useEditor(), ui = useUi()
  const raw = played(o)
  const store = memoryStorage()
  await store.put(pack())
  ed.useStorage(store)
  await ed.warm()
  expect(e.load(raw, (id) => ed.packById(id))).toBeNull()
  return { e, ed, ui, store }
}
/** 這一局還能用：每個常開的視窗畫得出來、存檔讀得回來、時間走得下去 */
async function healthy(e: ReturnType<typeof useEngine>, ui: ReturnType<typeof useUi>): Promise<void> {
  const raw = e.save()
  expect(e.checkSave(raw)).toBeNull()
  for (const name of ['memo', 'relations', 'roster', 'bag', 'character', 'pending', 'talk', 'city', 'social', 'packs'] as DialogName[]) {
    ui.openRoot(name, name === 'talk' ? { npcId: 'npc_sd3_wakana' } : {})
    await render(pinia, DialogHost)
  }
  ui.closeAll()
  const g = new Game({ features: allFeatures(), content: FORMAL_CONTENT, packs: e.packsInUse(), fakeProvider: new FakeProvider(), ai: { ai: 0 } } as never)
  expect(g.load(raw)).toBeNull()
  for (let i = 0; i < 3; i++) g.commit({ kind: 'action', action: 'test.wait', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 900 }], outcome: { result: 'ok', summary: '時間過去了。' } } as never)
}

describe('SD-3 套用改過內容的包', () => {
  it('不變式 4925：已經在用的包改了內容，套用鈕按得下去；套上之後讀得到新內容、按鈕又灰掉；別的視窗收掉、設定留著', async () => {
    const { e, ui, store } = await world()
    ui.open('talk'); ui.open('settings')
    const m = await swapPanel()
    expect(m.setup().same).toBe(true)
    await store.put(pack({ ...content(), quest: [quest(undefined, { title: '改過的標題' })] }))
    await m.setup().load()
    expect(m.setup().same).toBe(false)
    expect([...m.setup().edited]).toEqual(['sd3_pack'])
    m.setup().apply()
    expect(e.contentName('quest', 'fx_sd3') || e.quest.log().map((q: Rec) => q.title)).toBeTruthy()
    expect(JSON.stringify(e.packsInUse())).toContain('改過的標題')
    expect(m.setup().same).toBe(true)
    expect(ui.stack.map((d) => d.name)).toEqual(['settings'])
    expect(m.errors).toEqual([])
    ui.closeAll()
    await healthy(e, ui)
  })

  for (const what of ['event', 'node'] as const) {
    it(`不變式 4926：${what === 'event' ? '事件' : '任務點的'}視窗開著時不換：說原因、包與狀態都不動`, async () => {
      const { e, ui, store } = await world({ [what]: true })
      const m = await swapPanel()
      const before = JSON.stringify(e.state), packs = JSON.stringify(e.packsInUse())
      await store.put(pack({ ...content(), event: [], quest: [], lead: [], series: [] }))
      await m.setup().load()
      m.setup().apply()
      expect(ui.toasts.at(-1)).toMatchObject({ kind: 'warn' })
      expect(ui.toasts.at(-1)!.text).toMatch(/^世界包沒有換上：/)
      expect(JSON.stringify(e.state)).toBe(before)
      expect(JSON.stringify(e.packsInUse())).toBe(packs)
      expect(errorsOf(m.errors)).toEqual([])
    })
  }

  it('不變式 4927：新內容有套不上的筆：先列出來、什麼都不換；再按一次才套；改了選擇就重新來過', async () => {
    const { e, store } = await world()
    const m = await swapPanel()
    const before = JSON.stringify(e.state)
    await store.put(pack({ ...content(), quest: [quest(undefined, { line: '沒有這種' })] }))
    await m.setup().load()
    m.setup().apply()
    expect(m.setup().review.packs.find((p: Rec) => p.id === 'sd3_pack').excluded.map((x: Rec) => x.id)).toContain('fx_sd3')
    expect(JSON.stringify(e.state)).toBe(before)
    m.setup().toggle('sd3_pack')
    m.setup().toggle('sd3_pack')
    await nextTick()
    expect(m.setup().review).toBeNull()
    m.setup().apply()
    expect(m.setup().review).not.toBeNull()
    m.setup().apply()
    expect(m.setup().review).toBeNull()
    expect((e.state.ext.quest as Rec).active).not.toHaveProperty('fx_sd3')
    expect(errorsOf(m.errors)).toEqual([])
  })

  it('不變式 4928：包蓋掉的內建人物變成角色之後，改內容、拿掉、再套回去：屬性與基本功只照內建的補一次，不會越補越多', () => {
    const base = (FORMAL_CONTENT.flatMap((p) => ((p.content as Rec).npc ?? []) as Rec[])).find((n) => n.id === 'npc_xiaomai')!
    const { attrs, skills, ...plain } = structuredClone(base)
    const mine = (o: Rec): WorldPack => pack({ npc: [{ ...plain, ...o }] })
    const g = new Game({ features: allFeatures(), content: FORMAL_CONTENT, packs: [mine({})], fakeProvider: new FakeProvider(), ai: { ai: 0 } } as never)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT, packs: [mine({})] })).toEqual([])
    expect(g.load(e.save())).toBeNull()
    if (!g.state.actors.npc_xiaomai) {
      const r = g.k.effects.resolve([{ kind: 'meet', npc: 'npc_xiaomai' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
      g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試。' } })
    }
    const her = (): Rec => g.state.actors.npc_xiaomai as Rec
    const first = structuredClone(her())
    expect(first.attrs).not.toMatchObject(attrs)
    // 包裡改了內容：角色是存檔的東西，不動
    expect(g.setPacks([mine({ note: '改過', attrs: { ...attrs, body: 18 } })])).toBeNull()
    expect(her()).toEqual(first)
    // 拿掉包：讀到內建的人，補一次
    expect(g.setPacks([])).toBeNull()
    expect(her().attrs).toMatchObject(attrs)
    expect(her().skills).toMatchObject(skills)
    const once = structuredClone(her())
    for (const list of [[mine({})], [], [mine({ note: '又改' })], []]) {
      expect(g.setPacks(list)).toBeNull()
      expect(g.load(g.save())).toBeNull()
      expect(her()).toEqual(once)
    }
  })

  const cases: Array<[string, Record<string, Rec[]>]> = [
    ['任務點換掉、選項變少、人物改名、物品改名', { ...content(), npc: [person({ name: '若菜子', attrs: { body: 14 } })], quest: [quest([{ id: 'n9', title: '重來', at: { where: 'block', block: 'b_hive_atrium' }, kind: 'story', text: '重新開始。', success: { complete: 'end' } }])] }],
    ['任務、事件、線索、系列拿掉，人物留著', { npc: content().npc!, item: content().item! }],
    ['人物拿掉', { item: content().item! }],
    ['全部拿掉', {}],
  ]
  for (const [name, next] of cases) {
    it(`不變式 4929：${name}：套得上、存檔讀得回來、常開的視窗都畫得出來；認識的人還在，任務進度收進 orphans`, async () => {
      const { e, ui, store } = await world()
      const m = await swapPanel()
      await store.put(pack(next))
      await m.setup().load()
      const was = structuredClone(JSON.parse(JSON.stringify(e.state.actors.npc_sd3_wakana)))
      m.setup().apply()
      expect(ui.toasts.at(-1)!.text).toMatch(/這一局/)
      expect(ui.toasts.at(-1)!.kind).toBe('info')
      // 變成角色的人是存檔的東西：整筆留著，不照新內容改、也不拿掉
      expect(JSON.parse(JSON.stringify(e.state.actors.npc_sd3_wakana))).toEqual(was)
      const q = e.state.ext.quest as Rec
      if (!next.quest) expect(q.active).not.toHaveProperty('fx_sd3')
      if (name !== '任務點換掉、選項變少、人物改名、物品改名') expect(q.orphans.some((o: Rec) => o.quest === 'fx_sd3')).toBe(true)
      expect(errorsOf(m.errors)).toEqual([])
      await healthy(e, ui)
    })
  }
})
