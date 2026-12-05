// 驗收測試：M7-lore（dev/work/M7-plan.md 第 22 張；cpp-feature）。掛點與組裝由 M7-core-prompts 定（dev/work/M7-core-prompts.md「給第 22 張」）。
// （已搬到 engine/tests/features/；補的不變式測試在 M7-lore-more.test.ts。）
// 規格：PROMPTS 9.2～9.6、13.1；DATA 第 15 節（世界包帶 lore_entry）。
//
// 功能要做的：登記內容種類 lore_entry（條目照 13.1 節的格式，加一個字串 id）、回答 ai.lore（LoreQuery → LoreHit[]）。
// 組裝那一側（常駐放 system 的 <lore>、觸發放場景層的 <lore name>（M7-context-core；原本是 <worldbook>）、成人的常駐只在成人路由、其他狀態不送）是核心的事，這裡只驗功能回答得對。
// 世界書預設關（M7-context-core），這裡的遊戲用預設資料把寫正文與判定的世界書打開。

import { describe, expect, it } from 'vitest'
import type { AiRequest, LoreHit } from '../../src'
import { FakeProvider, LORE_STATUSES } from '../../src'
import { sectionOf } from '../../src/shell/ai/fakeProvider'
import { loreFeature } from '../../src/features/lore'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

/** 一個條目（PROMPTS 13.1 節；id 是內容登錄表的鍵，uid 照酒館）。 */
const entry = (uid: number, o: { key?: string[]; content: string; order?: number; constant?: boolean; disable?: boolean; cpp?: Rec }) => ({
  id: `lore_${uid}`, uid, comment: `測試條目 ${uid}`, key: o.key ?? [], keysecondary: [], content: o.content, order: o.order ?? 100,
  constant: o.constant ?? false, disable: o.disable ?? false,
  extensions: { cpp: { mode: 'keyword', adult: false, topics: [], tasks: [], ...(o.cpp ?? {}) } },
})

const ENTRIES = [
  entry(1, { content: 'LORE_CONST', constant: true, cpp: { mode: 'constant' } }),
  entry(2, { key: ['霓虹招牌'], content: 'LORE_HIT' }),
  entry(3, { key: ['不會出現的字'], content: 'LORE_IDLE' }),
  entry(4, { key: ['霓虹招牌'], content: 'LORE_OFF', disable: true, cpp: { mode: 'off' } }),
  entry(5, { content: 'LORE_ADULT', constant: true, cpp: { mode: 'constant', adult: true } }),
  entry(6, { key: ['霓虹招牌'], content: 'LORE_TOPIC', cpp: { topics: ['tg_lore_test'] } }),
  entry(7, { key: ['霓虹招牌'], content: 'LORE_GATED', cpp: { gate: { flags: ['lore_secret_seen'] } } }),
  entry(8, { key: ['霓虹招牌'], content: 'LORE_JUDGE_ONLY', cpp: { tasks: ['judge'] } }),
]

// M7-context-core 第 4 項：世界書預設關，預設資料的 tasks[].lore.on 打開（這裡打開寫正文與判定）
const LORE_ON = { version: '0.1.0', shared: {}, tasks: [{ task: 'narrate', lore: { on: true } }, { task: 'judge', lore: { on: true } }] }
/** 觸發的條目：場景層一條一塊 <lore name>（M7-context-core；原本的 <worldbook> 拿掉）。回傳 user 訊息的全文。 */
const userOf = (r: AiRequest): string => r.messages.map((m) => m.content).join('\n')

const play = async (o: { entries?: unknown[]; contentOff?: string[]; flags?: Rec } = {}) => {
  const fake = new FakeProvider()
  const { game } = makeGame({
    fake, features: [loreFeature], content: [{ id: 'lore_test', content: { lore_entry: (o.entries ?? ENTRIES) as never } }], promptDefaults: LORE_ON,
    ...(o.contentOff ? { patch: { rules: { contentOff: o.contentOff } as never } } : {}),
  })
  if (o.flags) Object.assign(game.state.flags, o.flags)
  const r = await game.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })
  expect(r.status).toBe('applied')
  return { game, fake }
}
const last = (fake: FakeProvider, task: string): AiRequest => fake.requestsFor(task).at(-1)!
const statusOf = (hits: readonly LoreHit[], id: string) => hits.find((h) => h.id === id)?.status

describe('M7-lore：內容種類', () => {
  it('lore_entry 是 lore 登記的；格式不對的條目載入時丟錯（例：content 不是文字、mode 不認得）', () => {
    const { game } = makeGame({ features: [loreFeature], content: [{ id: 'lore_test', content: { lore_entry: ENTRIES as never } }] })
    expect(game.k.content.get('lore_entry', 'lore_1')).toBeDefined()
    expect(() => makeGame({ features: [loreFeature], content: [{ id: 'bad', content: { lore_entry: [{ ...ENTRIES[0], content: 3 }] as never } }] })).toThrow()
    expect(() => makeGame({ features: [loreFeature], content: [{ id: 'bad', content: { lore_entry: [entry(9, { content: 'x', cpp: { mode: 'sometimes' } })] as never } }] })).toThrow()
  })
})

describe('M7-lore：回答 ai.lore', () => {
  it('常駐進 system 的 <lore>；關鍵字命中進場景層的 <lore name>；沒命中、停用、成人（一般路由）、題材被關、沒揭露、限定別的任務的都不送', async () => {
    const { fake } = await play({ contentOff: ['tg_lore_test'] })
    const req = last(fake, 'narrate')
    expect(req.system).toContain('LORE_CONST')
    expect(sectionOf(req, 'worldbook')).toBeNull()
    expect(userOf(req)).toMatch(/<lore name="[^"]*">\nLORE_HIT\n<\/lore>/)
    expect(req.system).not.toContain('LORE_HIT')
    const all = JSON.stringify(req)
    for (const t of ['LORE_IDLE', 'LORE_OFF', 'LORE_ADULT', 'LORE_TOPIC', 'LORE_GATED', 'LORE_JUDGE_ONLY']) expect(all, t).not.toContain(t)
    // 限定 judge 的那一條在判定裡
    expect(JSON.stringify(last(fake, 'judge'))).toContain('LORE_JUDGE_ONLY')
  })

  it('預覽（explain）列出每一條與它的狀態；狀態只用 LORE_STATUSES 裡的', async () => {
    const { game } = await play({ contentOff: ['tg_lore_test'] })
    const input = game.prompts.recent('narrate')[0]!.input
    const hits = game.prompts.preview('narrate', input).composed.lore
    for (const h of hits) expect(LORE_STATUSES).toContain(h.status)
    expect(statusOf(hits, 'lore_1')).toBe('constant')
    expect(statusOf(hits, 'lore_2')).toBe('triggered')
    expect(statusOf(hits, 'lore_3')).toBe('idle')
    expect(statusOf(hits, 'lore_4')).toBe('off')
    expect(statusOf(hits, 'lore_5')).toBe('adult')
    expect(statusOf(hits, 'lore_6')).toBe('filtered')
    expect(statusOf(hits, 'lore_7')).toBe('gated')
    // 成人路由：成人的常駐照常
    const adult = game.prompts.preview('narrate', input, { adult: true })
    expect(statusOf(adult.composed.lore, 'lore_5')).toBe('constant')
    expect(adult.request.system).toContain('LORE_ADULT')
  })

  it('揭露條件達到（旗標都有）就照方式送；題材開著就照方式送', async () => {
    const { fake } = await play({ flags: { lore_secret_seen: true } })
    const wb = userOf(last(fake, 'narrate'))
    expect(wb).toContain('LORE_GATED')
    expect(wb).toContain('LORE_TOPIC')
  })

  it('預算：常駐超過 3,500 字時照 order 留前面的，超出的標 over_budget、不送', async () => {
    const big = (uid: number, order: number) => entry(uid, { content: `${'字'.repeat(2000)}#${uid}`, constant: true, order, cpp: { mode: 'constant' } })
    const { game, fake } = await play({ entries: [big(11, 10), big(12, 20)] })
    const hits = game.prompts.preview('narrate', game.prompts.recent('narrate')[0]!.input).composed.lore
    expect(hits.filter((h) => h.status === 'over_budget')).toHaveLength(1)
    expect(hits.filter((h) => h.status === 'constant')).toHaveLength(1)
    const sys = last(fake, 'narrate').system
    expect([sys.includes('#11'), sys.includes('#12')].filter(Boolean)).toHaveLength(1)
  })
})
