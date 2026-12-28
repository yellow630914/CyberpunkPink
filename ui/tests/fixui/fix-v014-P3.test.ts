// fix-v014 P3（dev/work/fix-v014.md）：選的那一樣不在了就不改選別樣；手機版面的分頁列、抬頭、角色卡、存檔列、階段框、交談輸入列與建角的篩選列。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { nextTick, ref } from 'vue'
import type { Component } from 'vue'
import { usePick } from '../../src/lib/usePick'
import SalvagePane from '../../src/dialogs/craft/SalvagePane.vue'
import SwapPane from '../../src/dialogs/craft/SwapPane.vue'
import RoutesPanel from '../../src/components/garage/RoutesPanel.vue'
import PumpPanel from '../../src/components/body/PumpPanel.vue'
import ContractDialog from '../../src/dialogs/ContractDialog.vue'
import ScoutTab from '../../src/components/commission/ScoutTab.vue'
import { html, setup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (p: string): string => readFileSync(`src/${p}`, 'utf8')
type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const undo: Array<() => void> = []
afterEach(() => { while (undo.length) undo.pop()!() })
/** 畫一次元件並拿到它的 setup（沒有瀏覽器，點按鈕就是呼叫裡面的函式） */
async function draw(pinia: Parameters<typeof html>[0], c: unknown, props: Record<string, unknown>): Promise<{ p: Any; h: string }> {
  const comp = c as { setup: (a: object, b: object) => Any }
  const real = comp.setup
  let p: Any | null = null
  comp.setup = (a, b) => (p = real(a, b))
  undo.push(() => { comp.setup = real })
  const h = await html(pinia, c as Component, props)
  return { p: p!, h }
}
/** 把 store 的幾個問法換成假的（每個測試自己一份 pinia，不用換回來） */
const put = (o: object, patch: Any) => { Object.assign(o, patch) }

describe('usePick：選的那一樣', () => {
  const list = ref<string[]>([])
  const pick = (initial?: string) => usePick(() => list.value, (x) => x, initial)
  it('第一次帶第一樣；帶進來的在清單上就用它，不在就第一樣', () => {
    list.value = ['a', 'b']
    expect(pick().item.value).toBe('a')
    expect(pick('b').item.value).toBe('b')
    expect(pick('z').item.value).toBe('a')
  })
  it('不在清單上了是沒選，不換成別樣；reset 才重新帶第一樣；清單重排不換', async () => {
    list.value = ['a', 'b', 'c']
    const p = pick()
    list.value = ['c', 'b', 'a']; await nextTick()
    expect(p.item.value).toBe('a')
    list.value = ['c', 'b']; await nextTick()
    expect(p.item.value).toBeNull()
    p.reset()
    expect(p.item.value).toBe('c')
  })
  it('一開始是空的：第一次有東西才帶第一樣', async () => {
    list.value = []
    const p = pick()
    expect(p.item.value).toBeNull()
    list.value = ['x']; await nextTick()
    expect(p.item.value).toBe('x')
  })
})

describe('用掉、派走、買到之後接著按，不會做到別樣', () => {
  it('拆解：拆完停在沒選，結果留著；換零件同一個寫法', async () => {
    const { pinia, e } = setup()
    const list = ref([{ data: { uid: 'P1' } }, { data: { uid: 'P2' } }])
    const cut: string[] = []
    put(e.craft, {
      products: () => list.value, detail: () => null, crew: () => [],
      salvagePreview: (o: Any) => ({ uid: o.uid, blueprint: null, parts: [], problems: [], block: null }),
      salvage: (o: Any) => { cut.push(o.uid); list.value = list.value.filter((s) => s.data.uid !== o.uid); return { why: null, result: 'ok', lines: ['拆開了。'] } },
    })
    const { p } = await draw(pinia, SalvagePane, {})
    expect(p.preview.value?.uid).toBe('P1')
    p.salvage(); await nextTick()
    expect(cut).toEqual(['P1'])
    expect(p.preview.value).toBeNull()
    expect(p.done.value.lines).toEqual(['拆開了。'])
    const swap = await draw(pinia, SwapPane, { uid: 'P2' })
    expect(swap.p.stack.value?.data.uid).toBe('P2')
    list.value = [{ data: { uid: 'P3' } }]; await nextTick()
    expect(swap.p.stack.value).toBeNull()
  })
  it('備援路線：接了機甲的機師不在名單上，下一具要先選機師', async () => {
    const { pinia, e } = setup()
    const pilots = ref([{ id: 'npc_a', name: '甲' }, { id: 'npc_b', name: '乙' }])
    const bought: Any[] = []
    const offer = { route: 'yard', key: 'k1', name: '骨架', grade: 2, weapons: [], price: 1, upkeep: 0, block: null }
    put(e.garage, {
      routes: () => ({ pilots: pilots.value, yard: { block: null, offers: [offer] }, retire: { block: null, offers: [] }, auction: { block: null, offers: [] } }),
      buyBlock: () => null,
      buy: (o: Any) => { bought.push(o.pilot); pilots.value = pilots.value.filter((x) => x.id !== o.pilot); return { why: null, lines: ['買下了。'], result: 'ok' } },
    })
    const { p } = await draw(pinia, RoutesPanel, {})
    expect(p.blockOf(offer)).toBeNull()
    p.buy(offer); await nextTick()
    expect(p.blockOf(offer)).toBe('先選機師。')
    p.buy(offer)
    expect(bought).toEqual(['npc_a'])
    p.pilot.value = 'npc_b'
    expect(p.blockOf(offer)).toBeNull()
  })
  it('藥泵：這一種裝完了，不換成別種藥', async () => {
    const { pinia, e } = setup()
    const items = ref([{ item: 'd1', name: '甲', qty: 1, block: null }, { item: 'd2', name: '乙', qty: 3, block: null }])
    const got: string[] = []
    put(e.body, { pumps: () => [{ uid: 'u1', name: '藥泵', capacity: 2, loaded: null }], pumpItems: () => items.value, pumpBlock: () => null, pumpLoad: (o: Any) => { got.push(o.item); items.value = items.value.filter((i) => i.item !== o.item); return null } })
    const { p } = await draw(pinia, PumpPanel, {})
    p.load('u1', '藥泵'); p.load('u1', '藥泵')
    expect(got).toEqual(['d1', 'd1'])
  })
  it('契約：解約的那一位不在了，不換成下一位', async () => {
    const { pinia, e } = setup()
    const held = ref([{ id: 'npc_a' }, { id: 'npc_b' }])
    put(e.contract, { bound: () => null, held: () => held.value, nameOf: (id: string) => id })
    const { p } = await draw(pinia, ContractDialog, { entryId: 1, side: 'none' })
    expect(p.current.value).toBe('npc_a')
    held.value = [{ id: 'npc_b' }]; await nextTick()
    expect(p.current.value).toBeNull()
  })
  it('買情報：買到的那一項揭開了，再按不會買下一項', async () => {
    const { pinia, e } = setup()
    const open = ref<string[]>([])
    const list = ['u1', 'u2'].map((id) => ({ id, cat: 'route', cat_name: id, text: id, methods: [], face: null }))
    const asked: string[] = []
    put(e.fixer, {
      scoutView: () => ({ methods: [], locked: [], intel: [{ id: 'cash', name: '現金', cost: '', price: 1, block: null }], last: null, max: 0, done: 0, hard_from: 9, next_dc: 10, minutes: 60, trace_depart: 0, alert_start: 0, trace_start: 0, brief: { rows: [] }, unknowns: list.map((u) => ({ ...u, revealed: open.value.includes(u.id) })) }),
      buyIntel: async (_j: string, u: string) => { asked.push(u); open.value = [...open.value, u]; return { status: 'applied', reports: [] } },
    })
    const { p } = await draw(pinia, ScoutTab, { jobId: 'x' })
    expect(p.buyReason.value).toBeNull()
    await p.buy(); await nextTick(); await p.buy()
    expect(asked).toEqual(['u1'])
    expect(p.buyReason.value).toBe('先選要買哪一項。')
  })
  it('下拉寫的就是會派、會放的那一個', () => {
    expect(src('components/home/PeoplePanel.vue')).toContain(':value="jobSel?.id"')
    expect(src('components/home/DepotPanel.vue')).toContain(':value="target"')
  })
})

describe('手機版面', () => {
  it('分頁列放不下就折行；抬頭的附件放得下就同一排；開場小窗停在分頁列上面', () => {
    expect(src('components/Tabs.vue')).toMatch(/--bp-map-narrow\) \{ \.tabs \{ flex-wrap: wrap/)
    const d = src('components/Dialog.vue')
    expect(d).not.toContain('.extra { flex-basis: 100%')
    expect(d).toMatch(/\.overlay\.free \{[^}]*padding-bottom: calc\(var\(--mtabs\)/)
  })
  it('角色視窗：概要以外角色卡縮成一列（生命、感載、沉溺）', () => {
    const s = src('dialogs/CharacterDialog.vue')
    expect(s).toContain("slim: tab !== 'sum'")
    expect(s).toContain('.card.slim > :not(.keep) { display: none; }')
    for (const k of ['data-card-hp', 'data-card-load', 'data-card-sink']) expect(s, k).toMatch(new RegExp(`class="mt keep" ${k}`))
  })
  it('建角的篩選列黏在頂端；階段框的地圖有底色、不裁圖例', () => {
    expect(src('components/creation/PickBar.vue')).toMatch(/max-width: 960px\) \{ \.pickbar \{ position: sticky; top: 0/)
    const s = src('components/commission/StageDialog.vue')
    expect(s).toMatch(/\.pv \{ flex: none; background: var\(--bg-1\)/)
    expect(s).not.toMatch(/\.pv \{[^}]*overflow: hidden/)
  })
})
