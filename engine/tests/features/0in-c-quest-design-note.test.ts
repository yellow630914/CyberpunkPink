// 不變式 3255（dev/work/0in-c.md 第三節）。
// 不變式（待編號）：任務日誌（視窗與開點的字）不帶 design_note，玩家文字不含選項設計說明。
// 工單 dev/work/0in-c.md：設計向的句子從 text 搬到 design_note（來源 docs/content/QUESTS.md、BOND_QUESTS.md 用「（工單 0in 設計備註：…）」圈起來，轉換器分流）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { OPEN_ACTION, QUEST_ACTIVITY, openNode, questFeature, windowView } from '../../src/features/quest'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'ti_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'ti_stubs', ...INERT })
  },
}
const SUPPORT = {
  id: 'ti_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], npc: [{ id: 'npc_x', name: '小叉' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }] },
} as unknown as ContentPack
const HOME = { where: 'block', block: 'blk_home' }
const NOTE = '〔旁註X7〕這一點只有兩個選項結果相同，13。'

const QUEST: Rec = {
  id: 'fx_dn', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
  nodes: [
    { id: 's', title: '開場', kind: 'story', at: HOME, text: '小叉在門口等你。', design_note: NOTE, success: { set_flags: ['fx_dn_s'], text: '她點點頭。' } },
    { id: 'c', title: '選一邊', kind: 'choice', at: HOME, text: '她把兩杯茶推過來。', design_note: NOTE, options: [{ label: '陪她', text: '坐在她旁邊。', success: { complete: 'good' } }, { label: '離開', success: { complete: 'good' } }] },
  ],
  endings: [{ id: 'good', title: '好結局' }],
}

function rig() {
  const content = [SUPPORT, { id: 'ti_quests', content: { quest: [QUEST] } } as unknown as ContentPack]
  const g = makeGame({ features: [STUBS, questFeature], content }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: QUEST.id }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  return g
}

describe('0in-C：任務日誌不帶 design_note', () => {
  it('視窗（windowView）的 text 與選項、開點的字都不含 design_note', () => {
    const g = rig()
    g.launch(QUEST_ACTIVITY, { quest: 'fx_dn', node: 'c' })
    const w = windowView(g.k, g.state)!
    expect(w.text).toBe('她把兩杯茶推過來。')
    expect(JSON.stringify(w)).not.toContain('旁註X7')
    expect(JSON.stringify(w)).not.toContain('旁註X7')
    const d = openNode(rig().k, rig().state, 'fx_dn', 's')
    const opened = d.timeline.find((b) => b.tag === OPEN_ACTION)?.text ?? ''
    expect(opened).toBe('小叉在門口等你。')
    expect(JSON.stringify(d.timeline)).not.toContain('旁註X7')
  })
})

describe('0in-C：正式包的任務文字沒有設計向的句子', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Rec>> }
  // 與 tools/import/tests/test_0in_c.py 的清單相同（DC、「檢定」、I 級照規格留在玩家文字）
  const DESIGN = /擇一|二擇一|三選一(?!檢定)|兩個選項|同樣的[三二兩]個選項|這個選項|選項關閉|新手期|好感決定|見本節|第 \d+ 步多一個選項|任務點的場景|這一點觸發|從事件表裡拿掉|照原本|原文寫/
  const texts = (o: unknown, out: string[]): void => {
    if (Array.isArray(o)) o.forEach((v) => texts(v, out))
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o as Rec)) { if (k === 'text' && typeof v === 'string') out.push(v); else if (k !== 'design_note' && k !== 'check') texts(v, out) }
  }
  it('所有任務點的 text（含選項、結果、text_if）不含選項設計說明等', () => {
    const bad: string[] = []
    for (const q of FORMAL.content.quest!) for (const n of q.nodes) { const out: string[] = []; texts(n, out); for (const t of out) if (DESIGN.test(t)) bad.push(`${q.id}/${n.id}：${t.slice(0, 50)}`) }
    expect(bad).toEqual([])
  })
})
