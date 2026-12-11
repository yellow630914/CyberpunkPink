// 0ca（dev/work/0ca-scene-gate-input-dedup.md）：scene_gate 的 <input> 不再重複獨立標籤裡已經有的東西。
// 不變式 2866。全部用假的服務商，不打真的 API。
// <input> 只剩 pc、cast、fixed；trigger、natures、goals、direction、forced 都只在各自的標籤裡（<trigger>、<natures>、<goals>、<direction>）。
// 0bt（leads）、0bu（leadsOk、cast）、0bi（玩家的原話、每一項的說明）的行為不變。

import { describe, expect, it } from 'vitest'
import type { ActionInput, AiRequest, Game } from '../../src'
import { FakeProvider, inputOf, prepareAction, sectionOf } from '../../src'
import { goodReply } from '../../src/shell/ai/fakeProvider'
import { sceneRawOf } from '../../src/features/scene'
import { gateShown, GOAL_HINT, NATURE_HINT } from '../../src/shell/ai/sceneTasks'
import type { GateInput } from '../../src/shell/ai/sceneTasks'
import { M6_BLOCKS, M6_HEBO, m6World, makeBodyGame, makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

/** 0g8：誘惑要親密度到門檻（預設 10，0gl；或傾向相合）才會問 scene_gate；這些測試要驗的是 scene_gate 之後的事，先把對象的親密度設到 20（高過預設門檻）。 */
const warm = (g: Game, id: string = M6_HEBO): void => {
  g.commit({ kind: 'action', action: 'test.affinity', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: id, set: 20 }], outcome: { result: 'ok', summary: '（測試）親密度 20' } } as never)
}

type Rec = Record<string, any>
const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
const KEYS_GONE = ['trigger', 'natures', 'goals', 'direction', 'forced']

const NATURES = [{ id: 'mutual', name: '兩情相悅' }, { id: 'trade', name: '交易' }, { id: 'forced', name: '被迫' }]
const GOALS = [{ id: 'info', name: '套話' }, { id: 'please', name: '取悅' }]
const gateInput = (o: Partial<GateInput> = {}): GateInput => ({
  pc: { id: 'pc', name: '你' }, cast: [{ id: 'npc_ann', name: '安', affinity: 25, tags: ['溫柔'] }],
  trigger: { action: '誘惑、搭訕', degree: 'success', summary: '安笑著靠了過來。', place: '酒吧後場', text: '我靠過去，笑著請她喝杯酒。' },
  natures: NATURES as GateInput['natures'], goals: GOALS as GateInput['goals'], forced: false, ...o,
})
const preview = (o: Partial<GateInput> = {}, defaults = false): AiRequest => {
  const { game: g } = makeGame(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {})
  return g.prompts.preview('scene_gate', gateInput(o) as never, { adult: true }).request
}
const count = (s: string, sub: string): number => s.split(sub).length - 1

// =================================================================================================================================
describe('0ca：scene_gate 的 <input> 只放別處沒有的東西（pc、cast、fixed）', () => {
  for (const defaults of [false, true]) {
    it(`${defaults ? '預設資料' : '程式的退路文字'}：沒有 trigger、natures、goals、direction、forced；標籤裡照舊有`, () => {
      const req = preview({ direction: '慢一點，不要急。', forced: true }, defaults)
      const input = inputOf<Rec>(req)
      expect(Object.keys(input).sort()).toEqual(['cast', 'pc'])
      for (const k of KEYS_GONE) expect(input, k).not.toHaveProperty(k)
      expect(input.cast).toMatchObject([{ id: 'npc_ann', name: '安', affinity: 25, tags: ['溫柔'] }])
      // 標籤裡都在
      const trigger = sectionOf(req, 'trigger')!
      expect(trigger).toContain('誘惑、搭訕（成功）：安笑著靠了過來。')
      expect(trigger).toContain('玩家寫的：我靠過去，笑著請她喝杯酒。')
      expect(trigger).toContain('場所：酒吧後場')
      expect(trigger).toContain('這個情境本來就是被迫的。')
      expect(sectionOf(req, 'natures')).toContain(`mutual：兩情相悅（${NATURE_HINT.mutual}）`)
      expect(sectionOf(req, 'natures')).toContain('forced：被迫')
      expect(sectionOf(req, 'goals')).toContain(`info：套話（${GOAL_HINT.info}）`)
      expect(sectionOf(req, 'direction')).toBe('慢一點，不要急。')
    })
  }

  it('同一件事在 user 訊息裡只有一份：摘要、玩家的原話、場所、性質與目的的名字、導演的話各出現一次', () => {
    const req = preview({ direction: '慢一點，不要急。' })
    const user = userText(req)
    for (const s of ['安笑著靠了過來。', '我靠過去，笑著請她喝杯酒。', '酒吧後場', '兩情相悅', '套話', '慢一點，不要急。']) expect(count(user, s), s).toBe(1)
  })

  it('<input> 比原來小：同一份輸入，拿掉重複的欄位之後 <input> 不到原本整份 JSON 的一半', () => {
    const req = preview()
    const full = JSON.stringify(gateInput(), null, 1).length
    expect(sectionOf(req, 'input')!.length).toBeLessThan(full / 2)
  })

  it('明寫的設定（fixed）還在 <input>；和 <trigger> 的場所一樣的 fixed.place 省掉，不一樣的留著', () => {
    const fixed = { nature: 'trade' as const, role: 'worker' as const, with: ['npc_ann'], place: '酒吧後場' }
    const same = inputOf<Rec>(preview({ fixed }))
    expect(same.fixed).toMatchObject({ nature: 'trade', role: 'worker', with: ['npc_ann'] })
    expect(same.fixed).not.toHaveProperty('place')
    expect(sectionOf(preview({ fixed }), 'trigger')).toContain('場所：酒吧後場')
    const other = inputOf<Rec>(preview({ fixed: { ...fixed, place: '後巷' } }))
    expect(other.fixed.place).toBe('後巷')
    // 性質被內容篩選關掉（清單裡沒有）的明寫設定不送
    expect(inputOf<Rec>(preview({ fixed: { nature: 'forced' }, natures: NATURES.filter((n) => n.id !== 'forced') as GateInput['natures'] }))).not.toHaveProperty('fixed')
  })

  it('gateShown：不改傳進去的輸入', () => {
    const input = gateInput({ fixed: { nature: 'mutual', place: '酒吧後場' } })
    const before = JSON.stringify(input)
    const shown = gateShown(input, true)
    expect(JSON.stringify(input)).toBe(before)
    expect(Object.keys(shown).sort()).toEqual(['cast', 'fixed', 'pc'])
    expect(Object.keys(gateShown(input, false)).sort()).toEqual(['cast', 'pc'])
  })

  it('被篩選關掉的性質：<natures>、<trigger>、<input> 都沒有它（0aq、0bi 的鎖不因為搬走而鬆）', () => {
    const req = preview({ forced: true, fixed: { nature: 'forced' }, natures: NATURES.filter((n) => n.id !== 'forced') as GateInput['natures'] })
    expect(userText(req)).not.toMatch(/forced|被迫/)
  })
})

// =================================================================================================================================
describe('0ca：0bt、0bu 的 <trigger> 行為不變（行在標籤裡，不在 <input>）', () => {
  it('0bt：leads（失敗也算）在 <trigger>，<input> 沒有 trigger.leads', () => {
    const req = preview({ trigger: { action: '事件', degree: 'fail', summary: '大失敗。', leads: true } })
    expect(sectionOf(req, 'trigger')).toContain('這一步寫好了：這個結果（失敗也算）本來就走向這一場，失敗本身不是不進的理由。')
    expect(userText(req)).not.toContain('"leads"')
  })
  it('0bu：leadsOk 在 <trigger>；有 leads 時只有 leads 那一行', () => {
    const ok = sectionOf(preview({ trigger: { action: '事件', degree: 'success', summary: '成了。', leadsOk: true } }), 'trigger')!
    expect(ok).toContain('這一步寫好了：這個結果本來就走向這一場。')
    expect(ok).not.toContain('失敗也算')
    expect(userText(preview({ trigger: { action: '事件', degree: 'success', summary: '成了。', leadsOk: true } }))).not.toContain('"leadsOk"')
  })
  it('0bu：任務場景的對象（cast）還在 <input>', () => {
    expect(inputOf<Rec>(preview()).cast.map((c: { id: string }) => c.id)).toEqual(['npc_ann'])
  })
})

// =================================================================================================================================
describe('0ca：假的服務商從 <natures> 讀性質，不依賴 <input> 的 natures', () => {
  it('自動模式：交清單的第一項；清單變了（第一項被篩掉）就跟著變；有 fixed 時照 fixed', () => {
    const nature = (o: Partial<GateInput>): string => (goodReply(preview(o)).json as Rec).nature
    expect(nature({})).toBe('mutual')
    expect(nature({ natures: [{ id: 'trade', name: '交易' }, { id: 'work', name: '工作' }] as GateInput['natures'] })).toBe('trade')
    expect(nature({ fixed: { nature: 'trade' } })).toBe('trade')
    const reply = goodReply(preview({ fixed: { nature: 'trade', goal: 'info', circles: [['pc', 'npc_ann']] } })).json as Rec
    expect(reply).toMatchObject({ enter: true, nature: 'trade', goal: 'info', circles: [['pc', 'npc_ann']] })
  })
})

// =================================================================================================================================
describe('0ca：真的鏈（flirt → adult_action → scene_gate）', () => {
  const seedSuccess = (g: Game, input: ActionInput) => {
    for (let seed = 1; seed < 2000; seed++) {
      g.state.rng.seed = seed
      if (prepareAction(g.k, g.state, input).roll.degree === 'success') return
    }
    throw new Error('找不到判定成功的種子')
  }
  for (const defaults of [true, false]) {
    it(`${defaults ? '預設資料' : '程式的退路文字'}：<input> 只有 pc 與 cast；假的服務商照 <natures> 交了合格的答案、場景開起來；user 訊息比 0bi 那時短`, async () => {
      const t = makeBodyGame({ seed: 6, world: m6World(), fake: new FakeProvider(), at: { block: M6_BLOCKS.lane, marker: 'F1' }, ...(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {}) } as never)
      const g = t.game
      warm(g)
      const input: ActionInput = { kind: 'flirt', target: M6_HEBO, text: '我靠過去，笑著請他喝杯酒。' }
      seedSuccess(g, input)
      const r = await g.act(input)
      expect(r.status).toBe('applied')
      const req = t.fake!.requestsFor('scene_gate')[0]!
      expect(Object.keys(inputOf<Rec>(req)).sort()).toEqual(['cast', 'pc'])
      expect(sectionOf(req, 'trigger')).toContain('玩家寫的：我靠過去，笑著請他喝杯酒。')
      // 假的服務商交的第一個性質是 <natures> 的第一項 mutual：場景開起來了
      expect(sceneRawOf(g.state)).toMatchObject({ nature: 'mutual' })
      // 0bi 量到的 user 訊息是 1,195 字（同一個請求）；拿掉重複之後 611 字
      const user = Array.from(userText(req)).length
      expect(user).toBeLessThan(700)
    })
  }
})
