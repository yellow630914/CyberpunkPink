// SD-1（dev/work/quest-designer-v2.md 2.2、6.1 節；使用者 2026-12-26 核准）：任務設計師的請求帶得到點名的人真正的介紹。
//   描述欄位 → 沒有就帶寫他的世界書條目 → 都沒有就一句話的身分；再附已經有他的任務線（名稱與一句摘要）。
//   出現條件與保密照遊戲裡的規則：設計師沒有局面，要旗標、沉溺才揭露的一律不送；成人的只在成人路由。長度有上限，不看內容。

import { describe, expect, it } from 'vitest'
import { buildView } from '../../src'
import type { ContentPack } from '../../src'
import { designerCatalog } from '../../src/studio'
import { DESIGNER_INTRO_FIRST, DESIGNER_INTRO_REST, DESIGNER_PERSON_QUESTS } from '../../src/studio/designer/types'
import type { DesignerSettings } from '../../src/shell/ai/questDesigner'
import REAL from '../../packs/base/pack.json'

type Rec = Record<string, unknown>
const lore = (id: string, name: string, o: Rec = {}, cpp: Rec = {}): Rec => ({ id, name, uid: 1, key: [name], content: `${id}的內容。`, extensions: { cpp }, ...o })
const quest = (id: string, o: Rec): Rec => ({ id, title: `線${id}`, summary: `${id}的摘要。`, start: { kind: 'auto' }, nodes: [], ...o })
const pack = (id: string, content: Rec): ContentPack => ({ id, content }) as unknown as ContentPack

function textOf(content: Rec, id: string, o: { tags?: string[]; mine?: Rec; people?: string[] } = {}): string {
  const view = buildView({ builtin: [pack('base', content)], packs: o.mine ? [pack('mine', o.mine)] : [] } as never)
  const settings: DesignerSettings = { request: '寫一條任務。', prefix: 'oth', districts: [], people: o.people ?? [id], tags: o.tags ?? [] }
  return designerCatalog(view, settings).people.find((p) => p.id === id)!.text
}
const AN = { id: 'npc_an', name: '小安', occupation: '修錶的人', note: '作者的備註' }

describe('不變式 4895：任務設計師點名的人帶得到介紹，出現條件與保密照舊', () => {
  it('有描述欄位用描述欄位，不帶世界書；編輯用的備註不送；認識的人寫名字', () => {
    const t = textOf({
      npc: [{ ...AN, personality: '話少。', background: '從外地來。', wants: '一間店。', lines: ['慢慢來。', '不急。'], knows: [{ npc: 'npc_bo', rel: '房東' }, { npc: 'npc_gone', rel: '誰' }] }, { id: 'npc_bo', name: '阿博' }],
      lore_entry: [lore('l1', '小安')],
    }, 'npc_an')
    expect(t.split('\n')).toEqual(['說明：修錶的人', '性格：話少。', '來歷：從外地來。', '想要：一間店。', '台詞：慢慢來。／不急。', '認識：阿博（房東）'])
  })

  it('秘密沒有條件才送；成人向只在選了題材標籤時送', () => {
    const npc = [{ ...AN, personality: '話少。', secret: { text: '他其實會飛。', gate: { flags: ['told'] } }, adult_notes: '成人的細節。' }]
    expect(textOf({ npc }, 'npc_an')).not.toMatch(/會飛|成人的細節/)
    expect(textOf({ npc }, 'npc_an', { tags: ['female_partner'] })).toContain('成人向：成人的細節。')
    expect(textOf({ npc: [{ ...npc[0]!, secret: { text: '他其實會飛。', gate: {} } }] }, 'npc_an')).toContain('秘密：他其實會飛。')
  })

  it('沒有描述欄位帶寫他的世界書條目；提到他的別的條目不算', () => {
    const t = textOf({ npc: [AN], lore_entry: [lore('l1', '小安'), lore('l2', '鐘錶街', { key: ['鐘錶街', '小安'] }), lore('l3', '「修錶」小安', { key: ['修錶', '小安'] })] }, 'npc_an')
    expect(t).toBe('說明：修錶的人\n介紹：l1的內容。\nl3的內容。')
  })

  it.each([
    ['要旗標', {}, { gate: { flags: ['met'] } }], ['要沉溺', {}, { gate: { minSink: 50 } }], ['停用', {}, { mode: 'off' }], ['酒館的停用', { disable: true }, {}],
    ['成人', {}, { adult: true }], ['限定別的任務', {}, { tasks: ['narrate'] }], ['依區', {}, { mode: 'district', districts: ['hive'] }],
  ] as Array<[string, Rec, Rec]>)('%s的條目不送', (_n, o, cpp) => {
    const t = textOf({ npc: [AN], lore_entry: [lore('l1', '小安', o, cpp)] }, 'npc_an')
    expect(t).toBe('說明：作者的備註')
  })

  it('成人的條目在選了題材標籤時送；沉溺寫 0 等於沒有條件', () => {
    expect(textOf({ npc: [AN], lore_entry: [lore('l1', '小安', {}, { adult: true })] }, 'npc_an', { tags: ['female_partner'] })).toContain('l1的內容。')
    expect(textOf({ npc: [AN], lore_entry: [lore('l1', '小安', {}, { gate: { flags: [], minSink: 0 } })] }, 'npc_an')).toContain('l1的內容。')
  })

  it('玩家匯入的人物與條目：什麼 cpp 欄位都沒有也收，字原樣；和內建同名時自己包裡的排前面', () => {
    const own = { id: 'l_own', uid: 9, comment: '小安', key: ['小安'], content: '<b>玩家寫的</b> 小安 17 個字都不改。' }
    const t = textOf({ lore_entry: [lore('l1', '小安')] }, 'npc_mine', { mine: { npc: [{ id: 'npc_mine', name: '小安' }], lore_entry: [own] } })
    expect(t).toBe(`介紹：${own.content}\nl1的內容。`)
  })

  it('長度有上限：第一位帶得多，後面的只帶前段，截在句尾；有短版的後面幾位用短版', () => {
    const long = '這是一句十個字的話啊。'.repeat(400)
    const c = { npc: [AN, { id: 'npc_bo', name: '阿博' }], lore_entry: [lore('l1', '小安', { content: long }), lore('l2', '阿博', { content: long })] }
    const people = ['npc_an', 'npc_bo']
    const body = (s: string): string => s.slice(s.indexOf('介紹：') + 3)
    const [a, b] = people.map((id) => body(textOf(c, id, { people })))
    expect(a!.length).toBeLessThanOrEqual(DESIGNER_INTRO_FIRST)
    expect(a!.length).toBeGreaterThan(DESIGNER_INTRO_FIRST - 20)
    expect(b!.length).toBeLessThanOrEqual(DESIGNER_INTRO_REST)
    for (const s of [a!, b!]) expect(s.endsWith('。')).toBe(true)
    const brief = { ...c, lore_entry: [c.lore_entry[0]!, lore('l2', '阿博', { content: long }, { brief: '短版。' })] }
    expect(body(textOf(brief, 'npc_bo', { people }))).toBe('短版。')
    // 沒有句尾的字也截得住
    expect(body(textOf({ npc: [AN], lore_entry: [lore('l1', '小安', { content: '字'.repeat(9000) })] }, 'npc_an')).length).toBe(DESIGNER_INTRO_FIRST)
    // 描述欄位一樣有上限
    expect(textOf({ npc: [{ ...AN, personality: long }] }, 'npc_an').length).toBeLessThan(DESIGNER_INTRO_FIRST + 20)
  })

  it('附已經有他的任務線：由他開頭的在前、再來是要找他的，其他提到的在後；有筆數上限', () => {
    const some = [
      quest('q_other', { nodes: [{ id: '1', success: { effects: [{ kind: 'affinity', key: 'npc_an', amount: 1 }] } }] }),
      quest('q_no', { nodes: [{ id: '1', text: '小安 npc_an 只寫在字裡' }] }),
      quest('q_at', { nodes: [{ id: '1', at: { where: 'npc', npc: 'npc_an' } }] }),
      quest('q_start', { start: { kind: 'npc', npc: 'npc_an' } }),
    ]
    const t = textOf({ npc: [AN], quest: some }, 'npc_an')
    expect(t).toBe('說明：作者的備註\n已經有這個人的任務線：\n- 線q_start：q_start的摘要。\n- 線q_at：q_at的摘要。\n- 線q_other：q_other的摘要。')
    const many = Array.from({ length: 30 }, (_, i) => quest(`q${i}`, { start: { kind: 'npc', npc: 'npc_an' } }))
    expect(textOf({ npc: [AN], quest: many }, 'npc_an').match(/^- /gm)).toHaveLength(DESIGNER_PERSON_QUESTS)
  })

  it('帶題材標籤的任務線：沒選題材標籤時只寫名稱（一般路由沒有成人的字，ADR 0125 第 6 節）', () => {
    const c = { npc: [AN], quest: [quest('q1', { start: { kind: 'npc', npc: 'npc_an' }, tags: ['female_partner'] })] }
    expect(textOf(c, 'npc_an')).toContain('- 線q1')
    expect(textOf(c, 'npc_an')).not.toContain('q1的摘要')
    expect(textOf(c, 'npc_an', { tags: ['female_partner'] })).toContain('- 線q1：q1的摘要。')
  })

  it('流竄 AI：寫明牠是流竄 AI；用 ai_ 的 id 開頭的線也算牠的', () => {
    const t = textOf({ npc: [{ id: 'npc_tether', name: '絲', rogue_ai: true }], quest: [quest('rg', { start: { kind: 'rogue', rogue: 'ai_tether' } })] }, 'npc_tether')
    expect(t).toBe('說明：流竄 AI\n已經有這個人的任務線：\n- 線rg：rg的摘要。')
  })

  it('欄位形狀不對也不丟錯', () => {
    const c = { npc: [{ id: 'npc_x', name: '壞', personality: 3, lines: 'x', knows: [1], secret: 'y' }], lore_entry: [{ id: 'l1', name: '壞', key: '壞', content: 5, extensions: [] }], quest: [{ id: 'q', start: 'npc_x', nodes: null, title: 1 }] }
    expect(() => textOf(c, 'npc_x')).not.toThrow()
  })

  it('正式世界：小麥、喬、澪有介紹、沒有秘密；有條目的人都帶得到，沒揭露的一條都不漏', () => {
    const view = buildView({ builtin: [REAL as unknown as ContentPack], packs: [] })
    const of = (id: string): string => designerCatalog(view, { request: 'x', prefix: 'oth', districts: [], people: [id], tags: [] }).people[0]!.text
    expect(of('npc_xiaomai')).toContain('她怕被關在室內')
    expect(of('npc_xiaomai')).toContain('小麥「不對的耳朵」')
    const rows = REAL.content.npc as unknown as Array<{ id: string }>
    const gated = (REAL.content.lore_entry as unknown as Array<{ content: string; extensions: { cpp: { gate?: unknown } } }>).filter((e) => e.extensions.cpp.gate !== undefined).map((e) => e.content)
    expect(gated.length).toBeGreaterThan(100)
    let withLore = 0
    for (const n of rows) {
      const t = of(n.id)
      if (t.includes('介紹：')) withLore++
      for (const s of gated) expect(t.includes(s.slice(0, 20)), n.id).toBe(false)
    }
    expect(withLore).toBeGreaterThan(75)
  })
})
