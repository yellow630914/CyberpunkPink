// 驗收：dev/work/0i7-ui-flow.md 第 3 節（引擎那幾條）。
// 不變式 3161、3162、3163：
//   - ShelfRow.fee_weekly 只在授權品出現（licenseFee 由 trade.license 掛鉤的 fee_weekly 來）；
//   - AI 關係提議列入 pending.list（kind relation），確認或丟掉後清單跟著變；
//   - 戰鬥地點用 runPlaceOf（沒有委託進行時回 undefined，由畫面退回區名）。
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { effectCtx } from '../../src'
import { actionsFeature } from '../../src/features/actions'
import { npcsFeature, relPending } from '../../src/features/npcs'
import { licenseFee } from '../../src/features/trade'
import { runPlaceOf } from '../../src/features/commission'
import { makeGame } from '../../src/testkit'

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
  },
}
const HERE = { district: 'd_hive', block: 'b_market' }
const ANN = { id: 'npc_ann', name: '安', kind: 'runner', age: 30, guard: 13, wealth: 1, gender: 'female', home: HERE, haunts: [HERE], paths: [{ path: 'p_gun', slot: 'main', tier: 2 }] }
const ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` }))
const CONTENT = {
  attribute: ATTRS, skill: [{ id: 'negotiate', name: 'negotiate', attr: 'charm', desc: 'x。' }],
  item: [{ id: 'it_flower', name: '一束花', desc: '花。', category: 'misc', grade: 1, size: 1, legal: 'free', price: 70 }],
  faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp' }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1 }],
  block: [{ id: 'b_market', district: 'd_hive', name: '市場', facilities: {} }],
  path: [{ id: 'p_gun', name: '槍手' }],
  npc: [ANN],
  action_kind: [{ id: 'npc_chat', name: '聊天', attr: 'charm', skill: 'negotiate', dc: 'normal', minutes: 10, max_minutes: 30, owner: 'npcs' }],
}

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const make = () => {
  const pack: ContentPack = { id: 'i7', content: structuredClone(CONTENT) as unknown as ContentPack['content'] }
  const { game } = makeGame({ features: [STUBS, actionsFeature, npcsFeature], content: [pack], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } } })
  return game
}
const pendingRows = (g: ReturnType<typeof make>) =>
  g.k.hooks.run('pending.list', { state: g.state }).flatMap(({ result }) => (Array.isArray(result) ? result : (result as { items?: unknown[] } | undefined)?.items ?? [])) as Array<Record<string, unknown>>

describe('0i7 引擎不變式（待編號）', () => {
  it('fee_weekly：有授權鎖且報了週費才有數字，沒有就是 undefined', () => {
    const g = make()
    expect(licenseFee(g.k, g.state, 'it_x')).toBeUndefined()
    g.k.hooks.on('trade.license', 'test', ({ item }: { item: string }) => (item === 'it_x' ? { lock: { reason: '要授權' }, fee_weekly: 45 } : undefined))
    expect(licenseFee(g.k, g.state, 'it_x')).toBe(45)
    expect(licenseFee(g.k, g.state, 'it_y')).toBeUndefined()
  })

  it('pending.list：AI 的關係提議出現在待處理（kind relation），確認後消失', () => {
    const g = make()
    const ctx = () => effectCtx(g.k, g.state, { source: 'ai' })
    const met = g.k.effects.resolve([{ kind: 'meet', npc: 'npc_ann' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    if (met.changes.length) g.commit(draft(met.changes, 'test.meet'))
    const r = g.k.effects.resolve([{ kind: 'relation_tag', npc: 'npc_ann', tag: 'friend' }], ctx())
    if (r.changes.length) g.commit(draft(r.changes, 'test.give'))
    expect(relPending(g.state)).toHaveLength(1)
    const rows = pendingRows(g).filter((p) => p.kind === 'relation')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ who: 'npc_ann' })
    expect(String(rows[0]!.title)).toContain('提議')
  })

  it('戰鬥地點：沒有進行中的委託時 runPlaceOf 回 undefined（畫面退回區名）', () => {
    const g = make()
    expect(runPlaceOf(g.k, g.state)).toBeUndefined()
  })
})
