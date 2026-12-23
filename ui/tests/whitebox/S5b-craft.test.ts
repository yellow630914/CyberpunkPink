// 白箱 S5b：組裝與染色、身體與診所、配方與路由參數、任務的街區對照的畫面整理（ui/src/lib）。只加測試、不改程式。
// 規格：EQUIPMENT 5、9 節；CYBERWARE；PROMPTS 2.13 節；UI 4 節。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it } from 'vitest'
import pack from '../../../engine/packs/base/pack.json'
import * as C from '../../src/lib/craftView'
import * as B from '../../src/lib/bodyView'
import * as R from '../../src/lib/routeView'
import * as RC from '../../src/lib/recipeView'
import { questsByBlock, moreText, blockOfWhere } from '../../src/lib/regionQuests'
import { overviewDistricts } from '../../src/lib/cityOverview'

const c = (o: unknown): never => o as never
const content = (pack as unknown as { content: Record<string, Array<Record<string, any>>> }).content

describe('組裝與染色（EQUIPMENT 5、9 節）', () => {
  it('時間、重量、數值的列：0 不列、記帳的重量不列、換前換後', () => {
    expect([-1, 0, 30, 60, 90, 1440].map(C.minutesText)).toEqual(['不花時間', '不花時間', '30 分鐘', '1 小時', '1 小時 30 分鐘', '24 小時'])
    expect([C.weightText(2), C.weightText(1.25), C.signed(0), C.signed(-2), C.pct(0.005), C.pct(1)]).toEqual(['2', '1.3', '0', '-2', '1%', '100%'])
    expect(C.statLines({ hp: 5, weight: 2, load: 0 }).map((x) => [x.key, x.text])).toEqual([['hp', '+5']]); expect(C.statLines({})).toEqual([])
    expect(C.statDiff({ hp: 5, a: 1 }, { hp: 2, load: 3, a: 1, weight: 9 }).map((x) => [x.key, x.delta])).toEqual([['hp', -3], ['a', 0], ['load', 3]]); expect(C.statDiff({ a: 0 }, {})).toEqual([])
  })
  it('放零件：單一格換掉、再按拿出來、多格接在後面、滿了換最後一個、同一種可以放好幾個', () => {
    expect([C.togglePick([], 'a', 1), C.togglePick(['a'], 'a', 1), C.togglePick(['a'], 'b', 1), C.togglePick(['a'], 'a', 2), C.togglePick(['a', 'b'], 'c', 2), C.removePick(['a', 'b', 'a'], 'a'), C.removePick(['a'], 'z')]).toEqual([['a'], [], ['b'], ['a', 'a'], ['a', 'c'], ['a', 'b'], ['a']])
    expect(C.partsArg({ a: [], b: ['x'], c: ['x', 'y'] })).toEqual({ b: 'x', c: ['x', 'y'] })
    expect([C.partKeyOf(c({ id: 'p', qty: 1 })), C.partKeyOf(c({ id: 'p', data: { uid: 'u' } })), C.inlinePartOf(c({ id: 'p', data: { part: null } })), C.inlinePartOf(c({ id: 'p', data: { part: { id: 1 } } }))]).toEqual(['p', 'u', undefined, { id: 1 }])
  })
  it('顏色：色票、自訂、不認得；染色表丟掉壞的；正式包每一種零件都有自己的圖標', () => {
    expect([C.colorName('dye_black'), C.colorName('#1a1521'), C.colorName('zz'), C.hexOf('dye_red'), C.hexOf('#abcdef'), C.hexOf('zz'), C.isColor('#12345'), C.isColor(null)]).toEqual(['黑', '偏黑的自訂色', '鐵灰', '#D8344A', '#ABCDEF', '#6E6878', false, false])
    for (const s of C.PALETTE) expect(C.nearest(s.hex).id).toBe(s.id)
    expect([C.dyeOfColors(null), C.dyeOfColors({}), C.dyeOfColors({ primary_color: 'dye_red' })]).toEqual([null, null, { primary: 'dye_red', secondary: 'dye_black' }])
    expect(C.sanitizeDyes({ 'uid:1': { primary: 'dye_red', secondary: '#000000' }, 'uid:2': null, 'zz:1': { primary: 'dye_red', secondary: 'dye_red' }, 'skin:1': { primary: 'x', secondary: 'dye_red' } })).toEqual({ 'uid:1': { primary: 'dye_red', secondary: '#000000' } }); expect(C.sanitizeDyes('x')).toEqual({})
    const types = new Set(content.part!.map((p) => p.type as string)); for (const t of types) if (t !== 'plate') expect(C.partIcon(t), t).not.toBe('ic-part_plate')
    expect([C.gradeOf('x'), C.gradeOf(9), C.gradeOf(3.7), C.bpIcon('weapon'), C.bpIcon('armor'), C.bpIcon('zz')]).toEqual([1, 1, 3, 'ic-carry_side', 'ic-slot_armor', 'ic-part_chip'])
  })
})

describe('身體與診所（CYBERWARE；M4-ui-body）', () => {
  const names = { attr: (i: string) => `<${i}>`, skill: (i: string) => `[${i}]` }
  const t = (e: object) => B.effectText(c(e), names)
  it('效果的每一種寫法：代號不外露、感知類合成一個、條件與同類最高有標', () => {
    expect([t({ attr: 'body', amount: 2 }), t({ attr: 'body', amount: -1, best: 'x' }), t({ attr: 'body', amount: 1, best: 'x' }), t({ affinity: 'net', amount: 0 }), t({ affinity: 'zz', amount: 1 }), t({ battle_status: 'x' }), t({ unit_tag: 'zz_top' }), t({ unit_tag: '會飛' }), t({ attr: 'a', amount: 1, if: [{}] })])
      .toEqual(['<body> +2', '<body> -1', '<body> +1（同類只算最高的一件）', '內海親和 0', 'zz親和 +1', '', '', '會飛', '<a> +1（有條件）'])
    expect([t({ check: { tags: ['perception'], skills: ['investigate', 'streetwise', 'hack'] }, amount: 1 }), t({ check: {}, amount: 1 }), t({ check: { tags: ['zz_code'], attrs: ['body'] }, amount: 1 }), t({ attr: 'a', per: { track: 'hp', every: 10, amount: -1 } }), t({ attr: 'a', per: { track: 'zz', every: 1, amount: 1 } })]).toEqual(['[hack]、感知類檢定 +1', '檢定檢定 +1', '<body>檢定 +1', '<a> 每 10 點生命 -1', '<a> 每 1 點zz +1'])
    expect([t({ mod: 'attack', amount: 1, layer: 'meat' }).endsWith('（現實）'), t({ mod: 'attack', amount: 1, layer: 'net' }).endsWith('（內海）')]).toEqual([true, true])
  })
  it('被動分組：空的效果不留空列、沉溺下限不列、只留要的來源、兩件一樣的標件數', () => {
    const p = (o: object) => ({ source: 's', label: 'L', amount: 1, attr: 'a', ...o })
    const g = B.groupPassives(c([p({}), p({}), p({ source: 'z' }), { source: 's', label: 'M', battle_status: 'x' }, { source: 's', label: 'N', stat: 'sink_floor', amount: 5 }]), (s) => `名${s}`, names, ['s'])
    expect(g).toEqual([{ source: 's', name: '名s', rows: [{ label: 'L', lines: ['<a> +1（2 件，每件都算）'] }] }]); expect(B.groupPassives([], (s) => s, names)).toEqual([])
    expect(B.collapseSame(['x（同類只算最高的一件）', 'x（同類只算最高的一件）'])).toEqual(['x（同類只算最高的一件）'])
  })
  it('狀態、下限、機率、時間、模糊生命', () => {
    const st = (o: object) => B.statusText(c({ status: 'off', ...o }))
    expect([st({ status: 'recovering' }), st({ off: { why: 'lock' } }), st({ off: { why: 'broken' } })]).toEqual(['休養中', '授權鎖鎖住', '壞了']); expect(st({})).not.toMatch(/undefined/)
    expect([B.floorRows([{ label: 'a', value: 0 }, { label: 'b', value: 3 }]), B.floorSum([]), B.chanceText({}), B.chanceText({ chance: 0.8549 }), B.pctText(0), B.spanText(0), B.spanText(-5)]).toEqual([[{ label: 'b', value: 3, source: '' }], 0, '', '・成功率 85.5%', '0%', '不用', '不用'])
    expect([[0, 10], [1, 100], [100, 100], [200, 100], [5, 0]].map(([h, m]) => B.hpBlur(h!, m!).filled)).toEqual([0, 1, 4, 4, 0])
    expect([B.slotItemOf(c({ name: 'n', grade: 9 })), B.slotItemOf(c({ uid: 'u', name: 'n', grade: 2 }), 'i')]).toEqual([{ id: '', name: 'n', grade: 1 }, { id: 'u', name: 'n', grade: 2, icon: 'i' }])
  })
  it('報價的列：付不起、不收錢、自己動刀不寫併發症、每週的錢、拆下就沒了', () => {
    const q = { price: 12000, fee: 0, pay: null, sink: 3, minutes: 60, recovery_minutes: 0, complication: 0, registered: false, via: 'clinic' }
    const r = (o: object) => Object.fromEntries(B.installRows(c({ ...q, ...o }), (s) => `[${s}]`).map((x) => [x.label, x.value]))
    expect(r({})).toMatchObject({ 目錄價: '12,000', 手術費: '不收錢', 沉溺成本: '+3', 休養: '不用', 併發症: '0%', 登記: '不登記' })
    expect(r({ fee: 1500 }).手術費).toBe('1,500（付不起）'); expect(r({ fee: 1500, pay: 'cash' }).手術費).toBe('1,500（現金）')
    const self = r({ via: 'self', self: { skill: 'medic', dc: 12, bonus: 2, chance: 0.5 }, weekly_license: 1200, weekly_upkeep: 50 })
    expect([self.自己動刀, '併發症' in self, self.每週授權費!.slice(0, 5), self.每週保養費!.slice(0, 2)]).toEqual(['[medic]對 DC 12・成功率 50%', false, '1,200', '50'])
    const d = (vanishes: boolean) => B.removeRows(c({ fee: 0, pay: null, minutes: 0, vanishes, via: 'x' }), (s) => s).at(-1)!.value
    expect([d(true), d(false)]).toEqual(['這一件沒有了', '收進背包（二手）'])
  })
})

describe('配方與模型參數（PROMPTS 2.13 節）', () => {
  it('參數：清掉一欄、整列空了不留、不是數字的擋下、別的任務不動', () => {
    expect([R.numberOf('', true), R.numberOf(' ', false), R.numberOf('abc', true), R.numberOf('1.6', true), R.numberOf('0', false), R.numberOf('-0.5', false), R.numberOf('1e3', true)]).toEqual([undefined, undefined, undefined, 2, 0, -0.5, 1000])
    const t0 = R.withParam({}, 'a', 'temperature', 0); expect(t0).toEqual({ a: { temperature: 0 } })
    expect([R.withParam(t0, 'a', 'temperature', undefined), R.withParam(t0, 'a', 'effort', ''), R.withParam(t0, 'b', 'effort', 'low'), R.paramCount(t0, 'a'), R.paramCount(t0, 'z')]).toEqual([{}, t0, { ...t0, b: { effort: 'low' } }, 1, 0])
    expect([R.paramFields('anthropic'), R.paramFields(null)]).toEqual([['effort', 'maxTokens'], ['temperature', 'effort', 'maxTokens']])
    const ctx = c({ tasks: new Map([['s', { id: 's', name: 'S', size: 'S' }], ['l', { id: 'l', name: 'L' }]]), targets: new Map() })
    expect([R.smallTasks(ctx), R.routeSmallTo({ l: 'x', s: 'y' }, ctx, ''), R.routeSmallTo({ l: 'x' }, ctx, 'q')]).toEqual([['s'], { l: 'x' }, { l: 'x', s: 'q' }])
    expect(R.routeRows(ctx, { taskSource: { s: 'k' }, taskFallback: {} }, () => '預設').map((r) => [r.source, r.size, r.group, r.defaultSource])).toEqual([['k', 'S', '其他', '預設'], ['', null, '其他', '預設']])
  })
  it('勾欄位：從全部拿掉一個、再勾回來變回預設、不是場面的種類不動、查不到的描述不動', () => {
    const kind = Object.keys((RC as Record<string, unknown>).SCENE_KIND_NAMES ?? {})[0] ?? 'people'
    const roles = ['person', 'place', 'faction', 'item', 'pc', 'npc'] as const
    const desc = (role: string) => c([{ role, kind: 'npc', name: '人', fields: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', adult: true }] }, { role, kind: 'actor', name: '主角', fields: [{ id: 'c', name: 'C' }] }])
    const item = c({ kind, count: [1, 0, 3], chars: 100 })
    for (const role of roles) {
      const off = RC.toggledFields(item, undefined, desc(role), 'npc', 'a', false)
      if (!off) continue
      expect(off).toEqual({ npc: ['b'], actor: ['c'] }); expect(RC.toggledFields(item, c({ fields: off }), desc(role), 'npc', 'a', true)).toBeUndefined(); expect(RC.toggledFields(item, undefined, desc(role), 'zz', 'a', true)).toBeUndefined()
    }
    expect(RC.toggledFields(c({ kind: 'zz_kind', count: [1, 0, 3], chars: 1 }), c({ fields: { x: ['y'] } }), [], 'npc', 'a', true)).toEqual({ x: ['y'] })
  })
})

describe('任務標到街區、區（UI 4 節；0lj-E、0li-B）', () => {
  const w = (kind: string, id: string) => ({ kind, id })
  it('街區：同一個任務點只列一次、開頭在前、沒位置的不標、住處與地點對到街區', () => {
    const inp = { placeBlock: (_k: string, id: string) => (id === 's' ? 'b2' : null), homeBlock: 'b3' }
    expect([w('block', 'b'), w('bridge', 'g'), w('site', 's'), w('area', 'z'), w('home', ''), w('npc', 'n')].map((x) => blockOfWhere(c(x), inp))).toEqual(['b', 'g', 'b2', null, 'b3', null]); expect(blockOfWhere(c(w('home', '')), {})).toBeNull(); expect(blockOfWhere(c(w('site', 's')), {})).toBeNull()
    const r = questsByBlock(c({ ...inp, hereBlock: 'b1', markers: [{ quest: 'q', node: 'n', role: 'report', status: 'active', title: 'T' }, { quest: 'q2', node: null, role: 'start', status: 'urgent', title: 'S' }], groups: [{ quests: [{ id: 'q', title: 'Q', status: 'active', open: [{ node: 'n', title: 'N', where: w('block', 'b1') }, { node: 'm', title: 'M', where: null }, { node: 'k', title: 'K', where: w('home', ''), waiting: '鑰匙', deadline: { urgent: true } }] }, { id: 'p', title: 'P', status: 'active', open: [], next: [{ node: '1', title: '1', where: w('site', 's'), why: '晚上' }, { node: '2', title: '2' }] }, { id: 'd', status: 'done', open: [{ node: 'x', where: w('block', 'b1') }] }] }] }))
    expect([r.b1!.count, r.b1!.icon, r.b1!.urgent, r.b1!.items[0]!.text, r.b3!.items[0], r.b2!.items[0]!.waiting]).toEqual([2, 'start', true, 'S', { key: 'q/k', role: 'report', urgent: true, text: 'Q：K', waiting: '鑰匙' }, '晚上'])
    expect([questsByBlock(c({ hereBlock: null, markers: [{ quest: 'q', title: 'x' }], groups: [] })), moreText(c({ count: 4 })), moreText(c({ count: 6 }))]).toEqual([{}, null, '還有 2 件'])
  })
  it('全城：你在這、住處、任務、線索；不認得的區略過、同名只列一次、沒有座標是 null', () => {
    const r = overviewDistricts(c({ graph: { districts: [{ id: 'd1', name: '一' }, { id: 'd2', name: '二' }], blocks: [{ id: 'b', district: 'd2' }] }, position: () => ({ x: null, y: null }), hereDistrict: 'd1', homeDistrict: 'd1', quests: [{ title: 'Q', open: [{ where: w('block', 'b') }, { where: w('district', 'd2') }, { where: w('district', 'zz') }, { where: null }] }, { title: 'N', open: [], next: [{ where: w('home', '') }] }, { title: 'S', open: [{ where: w('site', 's') }, { where: w('npc', 'n') }] }], leads: [{ hint: 'h', district: 'd2' }, { hint: 'x', district: null }] }))
    expect(r.map((d) => d.marks.map((m) => `${m.kind}${m.names.join('')}`))).toEqual([['here', 'home', 'questN'], ['questQ', 'leadh']]); expect(r[0]!.x).toBeNull()
  })
})
