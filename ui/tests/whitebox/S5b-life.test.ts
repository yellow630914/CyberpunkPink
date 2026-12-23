// 白箱 S5b：商店、帳單、打工、休息、送禮、建角清單的畫面整理（ui/src/lib）。只加測試、不改程式。
// 規格：UI 8、9 節；ECONOMY；DOWNTIME 4、5 節。報告：dev/reports/whitebox/S5b.md。
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ItemSlot from '../../src/components/ItemSlot.vue'
import { bagEntry, withOtherKinds } from '../../src/lib/gearView'
import { useEngine } from '../../src/stores/engine'
import pack from '../../../engine/packs/base/pack.json'
import * as L from '../../src/lib/lifeView'
import { NO_FILTER, arrange, categoryChoices, exposureChoices, isFiltered, matchesQuery, replacedBy, slotChoices, slotRank, type PickCard } from '../../src/lib/gearPickView'
import { giftEntries, wearerNames } from '../../src/lib/wearers'

const content = (pack as unknown as { content: Record<string, Array<Record<string, any>>> }).content

describe('動作沒做成要說的話（UI 1.1 節）', () => {
  it('做成了是 null；停在半路、有原因、沒原因都有字', () => {
    expect(L.failText({ status: 'applied' }, 'x')).toBeNull()
    for (const r of [{ status: 'paused' }, { status: 'refused', reason: '沒錢。' }, { status: 'busy' }]) expect(L.failText(r, '現在不行。')).toMatch(/。$/)
  })
  it('格子上的項目開哪個畫面；認不得的是 null', () => {
    expect(['trade.shop:a:b', 'work.shift', 'shop.shift', 'rest.sleep', 'rest.breath', 'netcombat.repair', 'dive.exit', 'zz'].map((x) => L.lifeDialogOf(x)?.name ?? null)).toEqual(['shop', 'work', 'work', 'rest', 'rest', 'repair', 'dive', null])
    expect(L.lifeDialogOf('trade.shop:a:b')!.props).toEqual({ shopId: 'a:b' })
    expect([L.bodyRepairUse('deck.body_repair:shop:x:1'), L.bodyRepairUse('deck.body_repair:zz:x')]).toEqual([{ how: 'shop', id: 'x:1' }, null])
  })
  it('睡覺的時數由短到長、預設標起來；直接睡的結果', async () => {
    const got: number[] = []
    const c = L.sleepChoices({ id: 's', name: '睡一覺' }, [{ hours: 8, default: true }, { hours: 4, default: false }], (h) => got.push(h)); c.forEach((x) => x.run())
    expect([c.map((x) => x.name), c.map((x) => !!x.auto), got]).toEqual([['睡 4 小時', '睡 8 小時'], [false, true], [4, 8]])
    expect(L.sleepChoices({ id: 's', name: '床' }, [{ hours: 4, default: true }], () => {})[0]!.name).toBe('床（4 小時）')
    const said: unknown[] = []
    const rest = (status: string) => ({ sleep: async () => ({ status }), breath: async () => ({ status }) })
    expect([await L.runQuickRest('sleep', rest('applied'), (t, k) => said.push([t, k]), () => undefined), await L.runQuickRest('breath', rest('refused'), (t, k) => said.push([t, k]), () => undefined), await L.runQuickRest('breath', rest('applied'), (t, k) => said.push([t, k]), () => '好')]).toEqual([true, false, true])
    expect(said).toEqual([['睡了一覺。', undefined], ['現在喘不了口氣。', 'warn'], ['好', undefined]])
  })
})

describe('購物車（ECONOMY；0lm-a、0ir、0iu-C）', () => {
  it('同一列加個數；優惠、指名的那一件、風格各自一列；0 個就拿掉；換成引擎的車不多帶東西', () => {
    let r = L.addRow([], 'buy', 'a'); r = L.addRow(r, 'buy', 'a', 2); r = L.addRow(r, 'buy', 'a', 1, undefined, true); r = L.addRow(r, 'buy', 'a', 1, undefined, false, ['s1']); r = L.addRow(r, 'sell', 'a', 1, 'u1')
    expect(r.map((x) => x.qty)).toEqual([3, 1, 1, 1]); expect(new Set(r.map(L.rowKey)).size).toBe(4)
    expect(L.toCart(r, 'cred')).toEqual({ buy: [{ item: 'a', qty: 3 }, { item: 'a', qty: 1, deal: true }, { item: 'a', qty: 1, styles: ['s1'] }], sell: [{ item: 'a', qty: 1, uid: 'u1' }], pay: 'cred' })
    expect([L.toCart([], 'cash'), L.toCart([], 'favor', { small: 0, mid: 2 }), L.toCart([], 'favor')]).toEqual([{ pay: 'cash' }, { pay: 'favor', favors: { mid: 2 } }, { pay: 'favor' }])
    expect([L.setQty(r, L.rowKey(r[0]!), 0).length, L.setQty(r, L.rowKey(r[0]!), 9)[0]!.qty, L.removeRow(r, 'none').length]).toEqual([3, 9, 4])
    expect([...L.rowProblems(r, (x) => (x.deal ? '賣完了。' : null)).values()]).toEqual(['賣完了。'])
  })
  it('賣價：車裡沒有賣的用原價；同類的照車上的順序問引擎；引擎沒算出來退回原價', () => {
    const plan = (c: { sell?: Array<{ item: string; uid?: string }> }) => ({ sell: (c.sell ?? []).map((x, i) => ({ item: x.item, uid: x.uid, prices: [100 - i * 3], quote: `q${i}` })) })
    expect(L.sellAmountInCart([], { item: 'b' }, 50, plan)).toBe(50)
    const rows = L.addRow([], 'sell', 'a')
    expect([L.sellAmountInCart(rows, { item: 'b' }, 50, plan), L.sellAmountInCart(rows, { item: 'a' }, 50, plan), L.sellQuoteInCart(rows, { item: 'b', uid: 'u' }, 'f', plan)]).toEqual([97, 100, 'q1'])
    expect(L.sellAmountInCart(rows, { item: 'b' }, 50, () => ({ sell: [] }))).toBe(50)
  })
  it('價格拆解的一步：漲、跌、不變、目錄價', () => {
    const s = (mult: number, id = 'x') => L.stepLine({ id, name: 'N', mult, value: 1234 } as never)
    expect([s(1.25), s(0.9), s(1), s(1, 'catalog')]).toEqual(['N ×1.25 ▲ +25% → 1,234', 'N ×0.90 ▼ −10% → 1,234', 'N ×1.00 → 1,234', 'N → 1,234'])
  })
  it('前提：背包裡的藥有自己的圖示', () => {
    setActivePinia(createPinia())
    const e = useEngine(); e.newGame({ seed: 11 })
    const drug = content.item!.find((i) => i.category === 'drug')!
    expect(bagEntry(e.gear.look, { id: drug.id, qty: 1 } as never).slotItem.icon).toBe('ic-drug')
  })
  const lost = (cat: (c: string) => boolean) => content.item!.filter((i) => cat(i.category)).filter((i) => L.slotItemOf({ item: i.id, name: i.name, grade: i.grade, category: i.category, tags: i.tags }).l2 === 'ic-unknown').map((i) => i.id)
  it('前提：藥以外的物品在商店都有圖示', () => { expect(lost((c) => c !== 'drug')).toEqual([]) })
  it('S5b-12a 商店貨架的藥也要有圖示，不畫「未知」（UI 8 節；背包有）', () => { expect(lost((c) => c === 'drug')).toEqual([]) })
  it('S5b-12b 商店貨架的構裝、SKIN、快駭程式也要有圖示（背包有 ic-net_tool、ic-skin）', () => {
    // ShopDialog 走 shopSlotOf：這三種不在物品表裡，分類照 look.other（withOtherKinds）
    setActivePinia(createPinia()); const e = useEngine(); e.newGame({ seed: 11 })
    const look = withOtherKinds(e.gear.look, e.contentName, e.deck.program)
    for (const kind of ['construct', 'skin', 'quickhack'] as const) {
      const c = content[kind]![0]!
      expect(L.shopSlotOf(look, c.id, c.name, undefined, c.grade ?? 1).l2, kind).not.toBe('ic-unknown')
    }
  })
  // ItemSlot：有 icon 用 icon；沒有、id 又以 it_ 開頭就拿 id 當圖號去 icons-items.svg 找（那份圖只有 it_ 加六個十六進位字的舊編號）
  const sprite = readFileSync(new URL('../../public/icons-items.svg', import.meta.url), 'utf8') + readFileSync(new URL('../../public/icons-sprite.svg', import.meta.url), 'utf8')
  const drawn = async (item: unknown): Promise<string> => { const app = createSSRApp(ItemSlot, { item, inert: true }); app.use(createPinia()); return /href="[^"]*#([^"]+)"/.exec(await renderToString(app))?.[1] ?? '' }
  const blank = async (list: Array<Record<string, any>>, slot: (i: Record<string, any>) => unknown): Promise<string[]> => { const out: string[] = []; for (const i of list) { const id = await drawn(slot(i)); if (!sprite.includes(`id="${id}"`)) out.push(`${i.id}→${id}`) } return out }
  const shopSlot = (i: Record<string, any>) => L.slotItemOf({ item: i.id, name: i.name, grade: i.grade, category: i.category, tags: i.tags })
  it('前提：不是 it_ 開頭的物品在商店畫得出圖；it_ 開頭的在背包也畫得出圖', async () => {
    setActivePinia(createPinia()); const e = useEngine(); e.newGame({ seed: 11 })
    expect(await blank(content.item!.filter((i) => !i.id.startsWith('it_')), shopSlot)).toEqual([])
    expect(await blank(content.item!.filter((i) => i.id.startsWith('it_')), (i) => bagEntry(e.gear.look, { id: i.id, qty: 1 } as never).slotItem)).toEqual([])
  })
  it('S5b-16 商店貨架上編號是 it_ 開頭的物品也要畫得出圖（UI 8 節、規則 1：沒有第 3 層就退回第 2 層）', async () => {
    const it_ = content.item!.filter((i) => i.id.startsWith('it_')); expect(it_.length).toBeGreaterThan(100)
    expect(await blank(it_, shopSlot)).toEqual([])
  })
  it('物品格：等級超出範圍當 1、飾品照標籤分頸與腿', () => {
    expect([L.slotItemOf({ item: 'a', name: 'n', grade: 0 }).grade, L.slotItemOf({ item: 'a', name: 'n', grade: 9 }).grade, L.slotItemOf({ item: 'a', name: 'n' }).grade, L.slotItemOf({ item: 'a', name: 'n', category: 'accessory', tags: ['x', 'acc:leg'] }).l2, L.slotItemOf({ item: 'a', name: 'n', category: 'accessory' }).l2]).toEqual([1, 1, 1, 'ic-acc_leg', 'ic-acc_neck'])
  })
})

describe('帳單、打工、休息（DOWNTIME 4、5 節）', () => {
  it('帳單的五種狀態、收支分開、沒有項目也不丟錯；下坡路四格', () => {
    const l = (o: object) => ({ id: 'a', name: 'A', order: 1, pool: 'cred', pay: 'cred', kind: 'due', amount: 10, paid: 10, unpaid: 0, ...o })
    const p = { stopsAt: 'b', slope: 1, slopeIfShort: 2, lines: [l({}), l({ id: 'b', unpaid: 5, pay: 'either', detail: 'd' }), l({ id: 'c', unpaid: 5 }), l({ id: 'd', skipped: true }), l({ id: 'e', skipped: true, why: 'grace' }), l({ id: 'f', kind: 'income' })] } as never
    const r = L.billRows(p)
    expect(r.dues.map((x) => x.state)).toEqual(['paid', 'short', 'after', 'skipped', 'grace']); expect(r.dues[1]).toMatchObject({ cashOk: true, detail: 'd' }); expect(r.incomes).toHaveLength(1)
    expect(L.billRows({ lines: [], stopsAt: null } as never)).toEqual({ dues: [], incomes: [] })
    expect(L.slopeCells(p).map((c) => [c.now, c.next])).toEqual([[true, false], [false, true], [false, false], [false, false]])
    expect([L.rentPoolOf(p, 'a', 'cash'), L.rentPoolOf(p, 'zz', 'cash'), L.moneyKind('cred'), L.moneyKind('cash')]).toEqual(['cred', 'cash', 'acc', 'cash'])
    expect([L.settledRows(null), L.settledRows({ timeline: [{ tag: 'bill.line' }, { tag: 'bill.line', data: { id: 'x', name: 'n', kind: 'income', amount: 1, paid: 1, unpaid: 0 } }] } as never)[0]]).toEqual([[], { id: 'x', name: 'n', kind: 'income', amount: 1, paid: 1, unpaid: 0, skipped: false }])
    expect([L.billKindLabel('rent', '房租'), L.timeText({ day: 1, hour: 0, minute: 5 } as never)]).toEqual([null, '第 1 天 00:05'])
  })
  it('擲骰差多少：剛好、超過、差、自然 20 與 1', () => {
    const m = (die: number, mod: number, dc: number, result: string) => L.rollMargin({ die, mod, dc, result })
    expect([m(10, 2, 12, '成功'), m(10, 4, 12, '成功'), m(5, 2, 12, '失敗'), m(20, 0, 19, '大成功'), m(20, 9, 12, '大成功'), m(1, 9, 12, '大失敗'), m(4, 0, 12, '大失敗')]).toEqual(['剛好達到', '超過 2 點', '差 5 點', '擲出 20 一定大成功', '超過 17 點，5 點以上算大成功', '擲出 1 一定大失敗', '差 8 點，5 點以上算大失敗'])
  })
  it('升階還差什麼；睡覺的一拍一行', () => {
    const n = (met: boolean, extra?: boolean) => ({ met, hours: { have: 3, need: 10, ok: false }, affinity: { have: 20, need: 20, ok: true }, ...(extra === undefined ? {} : { extra }) }) as never
    expect([L.needRows(null), L.needLack(null), L.needLack(n(true)), L.needLack(n(false)), L.needLack(n(false, false))]).toEqual([[], '', '', '累計做滿的小時數還差 7', '累計做滿的小時數還差 7、另外的條件還沒達成'])
    expect([L.restBeats(undefined), L.restBeats({ timeline: [{ tag: 'rest.load', text: 'a' }, { text: '' }, { text: 'b' }] } as never)]).toEqual([[], [{ text: 'a', kind: 'load' }, { text: 'b', kind: 'other' }]])
  })
})

describe('建角的裝備清單、穿戴的人、送禮', () => {
  const c = (id: string, o: Partial<PickCard> = {}): PickCard => ({ id, grade: 1, points: 1, price: 1, slots: [], block: null, ...o })
  const order = ['upper', 'lower']
  it('篩選與排序：同分照原順序、沒有曝露度的排最後、搜尋繁簡都認、全部不合是空的', () => {
    const cards = [c('a', { price: 5, slots: ['lower'], name: '長裙' }), c('b', { price: 5, slots: ['upper'], exposure: 0, name: '襯衫' }), c('d', { price: 1, exposure: 3, block: '沒貨', category: 'x' })]
    const ids = (s: never, f: object = {}) => arrange(cards, s, { ...NO_FILTER, ...f }, order).map((x) => x.id).join('')
    expect([ids('default' as never), ids('slot' as never), ids('price' as never), ids('points' as never), ids('exposure' as never)]).toEqual(['abd', 'bad', 'dab', 'abd', 'dba'])
    expect([ids('default' as never, { slot: 'upper' }), ids('default' as never, { exposure: 0 }), ids('default' as never, { onlyAvailable: true }), ids('default' as never, { category: 'x' }), ids('default' as never, { query: '长裙' }), ids('default' as never, { query: 'zz' })]).toEqual(['b', 'b', 'ab', 'd', 'a', ''])
    expect([isFiltered(NO_FILTER), isFiltered({ ...NO_FILTER, query: ' ' }), isFiltered({ ...NO_FILTER, exposure: 0 }), matchesQuery({ slots: [] }, 'x'), slotRank(order, c('z'))]).toEqual([false, false, true, false, 2])
    expect([slotChoices(cards, order).map((x) => x.id), slotChoices([c('q', { slots: ['zz', 'upper'] })], order).map((x) => x.id), exposureChoices(cards), categoryChoices(cards, (x) => `<${x}>`)]).toEqual([['upper', 'lower'], ['upper', 'zz'], [0, 3], [{ id: 'x', name: '<x>' }]])
  })
  it('會換下來的：部位重疊、同類沒有部位；配件衣服不算、自己不算', () => {
    const own = [{ id: 'a', name: 'A', category: 'clothing', slots: ['upper'], from: 'kit' as const }, { id: 'd', name: 'D', category: 'deck', from: 'pick' as const }, { id: 's', name: 'S', category: 'clothing', from: 'kit' as const }]
    const w = new Set(['deck', 'clothing'])
    expect([replacedBy({ id: 'x', category: 'clothing', slots: ['upper'] }, own, w), replacedBy({ id: 'x', category: 'deck', slots: [] }, own, w), replacedBy({ id: 'x', category: 'clothing', slots: [] }, own, w), replacedBy({ id: 'a', category: 'clothing', slots: ['upper'] }, own, w), replacedBy({ id: 'x', category: 'toy', slots: [] }, own, w)].map((l) => l.map((o) => o.id).join(''))).toEqual(['a', 'd', '', '', ''])
  })
  it('誰穿著：同一個人只寫一次、不在隊上標出來、查不到的人略過；送禮扣掉穿著的', () => {
    const m = wearerNames({ roster: () => ({ members: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', in_party: false }, { id: 'c', name: 'C' }] }), dress: (id) => (id === 'c' ? null : { slots: [{ item: 'u1' }, { item: null }, { item: 'u1' }], carry: [{ item: 'w' }] }) })
    expect([m.get('u1'), m.get('w'), m.has('')]).toEqual([['A', 'B（不在隊上）'], ['A', 'B（不在隊上）'], false])
    const g = (key: string, what: string | null, qty: number, id: string) => ({ key, what, qty, stack: { id }, name: id })
    expect(giftEntries([g('u1', 'u1', 1, 'x'), g('s', 's', 3, 's'), g('t', null, 2, 't'), g('u2', 'u2', 1, 's')], [{ slots: [{ item: 'u1' }, { item: 's' }, { item: null }] }, null])).toEqual([{ id: 's', qty: 3, name: 's' }, { id: 't', qty: 2, name: 't' }])
    expect(giftEntries([], [])).toEqual([])
  })
})
