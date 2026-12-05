// M7-engine-followups 第二輪（dev/work/M7-engine-followups.md 上半；dev/adr/0030）：核心這一半。
// 屬性來源（k.stats.attrBreakdown；1828）、共用的睡一覺（sleepGate、sleepChanges、掛點 rest.sleep_gate；1833）、
// 地圖生成的出口可以是樓梯（genProblems、genSpecProblems；1835）、填表的窄版放行（FormDef.numbers 的路徑樣式、numbersAllow；1837）。
// 內容用測試自帶的最小假資料。不做詞表檢查：只驗結構與數字。

import { describe, expect, it } from 'vitest'
import type { Change, Feature, FormDef, FormFields, GenSpec, Kernel } from '../../src'
import { clone, generateSheet, genSpecProblems, numbersAllow, sleepChanges, sleepCounterKey, sleepGate, weekNumberOf } from '../../src'
import { makeGame, makeKernel, makeState, observed } from '../../src/testkit'

/** 固定的 [0,1) 亂數（mulberry32）。 */
const rng = (seed: number) => { let t = seed >>> 0; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296 } }

// =================================================================================================================================
describe('不變式 1828：屬性來源（k.stats.attrBreakdown）', () => {
  const sources: Feature = {
    id: 'src_test',
    install(k: Kernel) {
      k.stats.addAttrProvider('src_test', (_state, _actor, attr) => (attr === 'reflex' ? [{ label: '反射增幅器', value: 3, source: 'cyberware' }, { label: '沒效的', value: 0 }] : attr === 'body' ? [{ label: '藥', value: 20, source: 'drug' }] : []))
    },
  }

  it('基礎、各來源（0 的不列）、加總、有效值（同 effectiveAttr）、有沒有被夾', () => {
    const k = makeKernel([sources])
    const s = makeState({ pc: { attrs: { reflex: 12, body: 10 } } })
    const r = k.stats.attrBreakdown(s, 'pc', 'reflex')
    expect(r).toEqual({ base: 12, parts: [{ label: '反射增幅器', value: 3, source: 'cyberware' }], raw: 15, value: 15, capped: false })
    expect(r.value).toBe(k.stats.effectiveAttr(s, 'pc', 'reflex'))
    const b = k.stats.attrBreakdown(s, 'pc', 'body')
    expect(b).toMatchObject({ base: 10, raw: 30, value: 24, capped: true })
    expect(b.value).toBe(k.stats.effectiveAttr(s, 'pc', 'body'))
    expect(k.stats.attrBreakdown(s, 'pc', 'charm')).toEqual({ base: 10, parts: [], raw: 10, value: 10, capped: false })
    expect(() => k.stats.attrBreakdown(s, 'nobody', 'charm')).toThrow()
  })
})

// =================================================================================================================================
describe('不變式 1833：共用的睡一覺（sleepGate、sleepChanges、掛點 rest.sleep_gate）', () => {
  const seen: unknown[] = []
  const gates: Feature = {
    id: 'gate_test',
    install(k: Kernel) {
      k.hooks.on('rest.sleep_gate', 'gate_test', ({ state, spot }) => (state.flags.tired === false ? `還不睏（${spot ?? '哪裡都一樣'}）。` : undefined))
      k.hooks.on('rest.sleep_gate', 'gate_blank', () => '   ')
      k.hooks.on('rest.done', 'gate_test', (q) => { seen.push(clone({ kind: q.kind, spot: q.spot, minutes: q.minutes })); return [{ op: 'flag', key: 'slept', value: true }] })
    },
  }

  it('sleepGate：照登記的順序回第一句；空白、不回答的略過；都沒擋是 null；spot 要是非空字串', () => {
    const k = makeKernel([gates])
    const s = makeState()
    expect(sleepGate(k, s)).toBeNull()
    s.flags.tired = false
    expect(sleepGate(k, s, 'camp')).toBe('還不睏（camp）。')
    expect(() => sleepGate(k, s, '')).toThrow()
    expect(makeKernel([]).hooks.owners('rest.sleep_gate')).toEqual([])
  })

  it('sleepChanges：這一週睡了幾次 +1（睡下去那一刻所在的週）＋ rest.done（sleep，帶 spot 與 minutes）的回答；格式不對丟錯', () => {
    const k = makeKernel([gates])
    const s = makeState({ patch: { time: { day: 9, hour: 23, minute: 0 } } })
    seen.length = 0
    const out: Change[] = sleepChanges(k, s, { spot: 'camp', minutes: 480 })
    expect(sleepCounterKey(k, s)).toBe(`sleeps:${weekNumberOf(s.time, k.timeRules)}`)
    expect(out).toEqual([{ op: 'counter', key: sleepCounterKey(k, s), delta: 1 }, { op: 'flag', key: 'slept', value: true }])
    expect(seen).toEqual([{ kind: 'sleep', spot: 'camp', minutes: 480 }])
    expect(() => sleepChanges(k, s, { spot: '', minutes: 480 })).toThrow()
    expect(() => sleepChanges(k, s, { spot: 'camp', minutes: -1 })).toThrow()
    expect(() => sleepChanges(k, s, { spot: 'camp', minutes: 1.5 })).toThrow()
  })
})

// =================================================================================================================================
describe('不變式 1835：地圖生成的出口可以是樓梯（不是標記的出口只照種類找）', () => {
  const base = (exitKind: string): GenSpec => ({
    id: 'f1', name: '第一層', size: [21, 15], carve: [25, 40], exit: { kind: exitKind as never, name: '往下的樓梯' },
    places: [{ kind: 'rest_spot' as never, count: [1, 1], where: 'any', name: '安全點' }, { kind: 'lurk' as never, count: [1, 3], where: 'far_half', name: '遭遇' }],
  })

  it('出口是 stair_down：生成得出來、版面上剛好一個 >，就在最遠的節點；標記的出口（extract）照舊照名字找', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = generateSheet(base('stair_down'), rng(seed))
      const stairs = r.sheet.layout.flatMap((row, y) => [...row].flatMap((c, x) => (c === '>' ? [[x, y]] : [])))
      expect(stairs).toHaveLength(1)
      expect(r.safe_path[r.safe_path.length - 1]).toEqual(stairs[0])
      expect((r.sheet.cells ?? []).some((m) => m.mark === 'X')).toBe(false)
      const x = generateSheet(base('extract'), rng(seed))
      expect((x.sheet.cells ?? []).filter((m) => m.mark === 'X').map((m) => m.name)).toEqual(['往下的樓梯'])
    }
  })

  it('genSpecProblems：不是標記的出口種類不能同時寫在 places（分不出哪一格是出口）；標記的可以', () => {
    const bad = { ...base('stair_down'), places: [...base('stair_down').places, { kind: 'stair_down' as never, count: [0, 1] as [number, number], where: 'any' as const }] }
    expect(genSpecProblems(bad)).toContain('exit：stair_down 不是標記，不能同時寫在 places 裡')
    expect(genSpecProblems(base('stair_down'))).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1837：填表的窄版放行（FormDef.numbers 的路徑樣式、numbersAllow）', () => {
  it('numbersAllow：* 剛好一段、結尾 ** 那一段之下全部（含它自己）、{ref} 換成這一格；不合格的樣式不算', () => {
    const allow = numbersAllow(['actors.{ref}.ext.npc_news.**', 'ext.toy.goods.*.price', 'bad..pattern'], 'npc_a')
    expect(allow('actors.npc_a.ext.npc_news')).toBe(true)
    expect(allow('actors.npc_a.ext.npc_news.upto.day')).toBe(true)
    expect(allow('actors.npc_b.ext.npc_news.upto.day')).toBe(false)
    expect(allow('actors.npc_a.ext.other')).toBe(false)
    expect(allow('ext.toy.goods.a.price')).toBe(true)
    expect(allow('ext.toy.goods.a.price.x')).toBe(false)
    expect(allow('ext.toy.goods.price')).toBe(false)
    expect(allow('money.cred')).toBe(false)
  })

  const fields = (): FormFields => ({ price: { type: 'int', name: '價錢', min: 1, max: 99 } })
  const toy = (id: string, numbers: FormDef['numbers'], extra = false): FormDef => ({
    id, owner: 'toy_n', name: '今天的價錢', size: 'S', submit: 'submit_price', describe: '替一件貨定今天的價錢。', numbers,
    fields, input: () => ({ sections: [['good', '一件貨']] }), fallback: () => ({ price: 42 }),
    apply: (s, ref, out) => {
      const shop = clone((s.ext.toy_n as { goods: Record<string, { price: number }>; seen?: number }) ?? { goods: {} })
      shop.goods[ref] = { price: out.price as number }
      if (extra) shop.seen = (shop.seen ?? 0) + 1
      return [{ op: 'ext', key: 'toy_n', value: shop }]
    },
  })
  const feature: Feature = {
    id: 'toy_n',
    install(k: Kernel) {
      k.forms.define(toy('toy_narrow', ['ext.toy_n.goods.{ref}.**']))
      k.forms.define(toy('toy_sneak', ['ext.toy_n.goods.{ref}.**'], true))
    },
  }

  it('define 擋壞的樣式：空陣列、不是文字、** 不在結尾、空的一段', () => {
    const k = makeKernel([])
    for (const bad of [[], [3], ['a.**.b'], ['a..b'], ['**'], 'x']) expect(() => k.forms.define(toy(`toy_bad_${Math.random().toString(36).slice(2, 7)}`, bad as never))).toThrow(/numbers/)
    expect(() => k.forms.define(toy('toy_ok', ['ext.*.goods.{ref}.price']))).not.toThrow()
  })

  it('寫回時：放行範圍裡的數字可以變；放行範圍外的數字一變整份丟掉（form.reject numbers，路徑列出來）', async () => {
    const { game } = makeGame({ features: [feature], fake: { byTask: { toy_narrow: [{ json: { price: 42 } }], toy_sneak: [{ json: { price: 43 } }] } } })
    game.commit({ kind: 'system', action: 'toy.setup', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'toy_n', value: { goods: { a: { price: 10 } }, seen: 0 } }], outcome: { result: 'ok', summary: '開店。' } })
    const { events } = await observed(game, async () => { await game.fillForms('toy_narrow', ['a']); await game.fillForms('toy_sneak', ['b']) })
    const shop = game.state.ext.toy_n as { goods: Record<string, { price: number }>; seen: number }
    expect(shop.goods.a!.price).toBe(42)
    expect(shop.goods.b).toBeUndefined()
    expect(shop.seen).toBe(0)
    const rejects = events.filter((e) => e.type === 'form.reject').map((e) => e.data as { form: string; reason: string; paths: string[] })
    expect(rejects).toEqual([expect.objectContaining({ form: 'toy_sneak', reason: 'numbers', paths: ['ext.toy_n.seen'] })])
  })
})
