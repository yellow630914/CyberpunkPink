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
  // 0is-B（不變式（待編號））補的字眼：規則句、機率、旗標與導演這類寫給設計的詞（來源 dev/work/0is-b.md；工單 0is-B 掃整包任務文字抓到的）。
  const DESIGN_0IS_B = /擲|失敗照「|照第.{1,3}行|算完成|仍算|照走|照給|下限|不低於|事件導演|不進場景|沒有場景|用得到|權重|計數器|沒有標籤時|標籤不變|\d+ 天冷卻|冷卻變|數值照|這一版|只給 AI/
  // 白名單：先把這些片段從文字裡拿掉再檢查。每一條都要寫理由，而且要真的在包裡用到（下面的測試擋住死條目）。
  const ALLOW: Array<{ strip: RegExp; reason: string }> = [
    { strip: /[IV]+ 級委託報酬[上下]限/g, reason: '「II 級委託報酬下限」是規格的金額級距（DECISIONS 2026-12-11：I～V 級與 DC 照規格留在玩家文字），不是設計說明。' },
  ]
  const DESIGN = new RegExp(`${/擇一|二擇一|三選一(?!檢定)|兩個選項|同樣的[三二兩]個選項|這個選項|選項關閉|新手期|好感決定|見本節|第 \d+ 步多一個選項|任務點的場景|這一點觸發|從事件表裡拿掉|照原本|原文寫/.source}|${DESIGN_0IS_B.source}`)
  const allowed = (t: string): string => ALLOW.reduce((s, a) => s.replace(a.strip, ''), t)
  const texts = (o: unknown, out: string[]): void => {
    if (Array.isArray(o)) o.forEach((v) => texts(v, out))
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o as Rec)) { if (k === 'text' && typeof v === 'string') out.push(v); else if (k !== 'design_note' && k !== 'check') texts(v, out) }
  }
  it('所有任務點的 text（含選項、結果、text_if）不含選項設計說明等', () => {
    const bad: string[] = []
    for (const q of FORMAL.content.quest!) for (const n of q.nodes) { const out: string[] = []; texts(n, out); for (const t of out) if (DESIGN.test(allowed(t))) bad.push(`${q.id}/${n.id}：${t.slice(0, 50)}`) }
    expect(bad).toEqual([])
  })

  // 0is-B（不變式（待編號））：白名單每一條有理由、也真的用到（沒用到就是死條目，要刪）。
  it('白名單每條都有理由，而且在包裡真的用到', () => {
    const all: string[] = []
    for (const q of FORMAL.content.quest!) for (const n of q.nodes) texts(n, all)
    for (const a of ALLOW) {
      expect(a.reason.length, a.strip.source).toBeGreaterThan(10)
      expect(all.some((t) => new RegExp(a.strip.source).test(t)), `白名單沒用到：${a.strip.source}`).toBe(true)
    }
  })

  // 0is-B（不變式（待編號））：規則句進 design_note、敘事留在 text；機制（check、旗標、場景）不動。
  it('被清掉的規則句在 design_note，玩家文字是敘事', () => {
    const node = (qid: string, nid: string) => FORMAL.content.quest!.find((x) => x.id === qid)!.nodes.find((x: Rec) => x.id === nid) as Rec
    const note = (qid: string, nid: string) => String(node(qid, nid).design_note ?? '')
    const ex: Array<[string, string, string]> = [
      ['fc_nectar', '2', '沉溺不低於下限'], ['rg_hands', '4', '另擲 10%'], ['rg_lock', '4', '深時 DC −3'], ['rg_onemore', '5', '照第十四行'],
      ['rg_roam', '4', '事件導演'], ['rg_onair', '5', '主角所在的區'], ['rg_treat', '4', '失敗仍算完成'], ['fc_chrome', '2', '關掉相關細項時'],
      ['rg_mommy', '1', '沒有標籤時'], ['cp_mashiro', '3', '敵對值下限取消'], ['pth_idol', '4', '人氣的上限 100'], ['fc_nectar', '2c', '線照走'],
    ]
    for (const [q, n, frag] of ex) expect(note(q, n), `${q}/${n}`).toContain(frag)
    // 敘事還在
    expect(node('rg_lock', '4').options[1].fail.text).toContain('你說服她')
    expect(node('rg_hands', '4').options[0].success.text).toContain('好多隻手')
    expect(node('rg_roam', '4').options[0].success.text).toContain('星空下')
    // 機制不動
    const lock = node('rg_lock', '4').options[1]
    expect(lock.check).toMatchObject({ dc: 19, skill: 'negotiate' })
    expect(lock.adult_scene.when).toBe('success')
    expect(lock.success.set_flags).toEqual(['rg_lock_end_crack', 'rg_lock_is_wall'])
    expect(node('rg_hands', '4').options[0].success.set_flags).toContain('rg_hands_end_stay')
  })
})
