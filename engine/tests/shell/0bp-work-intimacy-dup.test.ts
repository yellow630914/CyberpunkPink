// 待修 0bp（dev/work/0bp-work-intimacy-dup.md）：測試 session 真 AI 長局的三個發現。
//   L6 打工同一人的親密度寫兩次（也真的加了兩次）。L7 自由行動正文照抄系統那一句傳聞。L5 正文混英文短句。
// 全部用假的服務商，不打真的 API。不變式 2857。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack } from '../../src'
import { meterOf, sectionOf } from '../../src'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { jobStateOf, shift } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { relateCheck } from '../../src/shell/ai/freeAction'
import { DRAFT_CHAIN_SPECS, settledAffinity } from '../../src/shell/draftChains'
import { CITY_PC, makeGame, makeWorldGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, any>

const ROLE_JOB: Rec = {
  id: 'j_bp_shop', name: '顧店', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash',
  employer_role: { title: '店長', gen: { gender: 'female', age: [30, 40] } },
  stages: [{ name: '店員', mult: 1 }, { name: '副店長', mult: 1.5, need: { hours: 16, affinity: 20 } }],
}
const PACK: ContentPack = { id: 'bp', content: { job: [ROLE_JOB] } as unknown as ContentPack['content'] }

/** relate 的假回應：照 <cast> 的第一個人回 amount（有 tag／memory 就一起給）。 */
const relateGives = (amount: number, extra: Rec = {}) => (req: AiRequest): FakeReply => {
  return { json: { items: [{ id: sectionOf(req, 'cast')!.split('：')[0], amount, ...extra }] } }
}
const make = (relate: (req: AiRequest) => FakeReply, ai: Rec = { ai: 1 }) => {
  const t = makeWorldGame({ content: [PACK], seed: 5, pc: CITY_PC, fake: { byTask: { relate: [relate, relate, relate] } }, ai })
  t.game.commit(arrive(t.game.k, t.game.state, 'tw_market', 'F1'))
  return t
}
const affinityLines = (lines: readonly string[] | undefined): string[] => (lines ?? []).filter((l) => l.includes('親密度'))
const affinityChanges = (changes: readonly Rec[], key: string): Rec[] => changes.filter((c) => c.op === 'meter' && c.kind === 'affinity' && c.key === key)

describe('0bp L6：打工的雇主親密度只加一次、摘要只寫一次', () => {
  it('2 小時一班（規則表給雇主 +1）：算關係也給 +1，只有班自己的那一筆；狀態 +1、摘要與 <results> 各一句', async () => {
    const { game } = make(relateGives(1))
    const d = shift(game.k, game.state, 'j_bp_shop', 2)
    const r = await game.commitNarrated(structuredClone(d), { mode: 'new' })
    expect(r.status).toBe('applied')
    const boss = jobStateOf(game.state, 'j_bp_shop').employer!
    const rep = r.reports[0]!
    expect(affinityChanges(rep.changes as Rec[], boss)).toHaveLength(1)
    expect(meterOf(game.k, game.state, 'affinity', boss)).toBe(1)
    expect(affinityLines(rep.narration?.results)).toHaveLength(1)
    expect(rep.outcome.summary.split('親密度').length - 1).toBe(1)
  })

  it('算關係給的數字和班不同（+3）也一樣：班的規則表是這件事的親密度，算關係的 amount 不算', async () => {
    const { game } = make(relateGives(3))
    const r = await game.commitNarrated(shift(game.k, game.state, 'j_bp_shop', 2), { mode: 'new' })
    const boss = jobStateOf(game.state, 'j_bp_shop').employer!
    expect(meterOf(game.k, game.state, 'affinity', boss)).toBe(1)
    expect(affinityChanges(r.reports[0]!.changes as Rec[], boss)).toHaveLength(1)
  })

  it('算關係的關係標籤與共同記憶照收（只有 amount 不算）', async () => {
    const { game } = make(relateGives(2, { memory: '她看你把貨架理得很整齊。' }))
    const r = await game.commitNarrated(shift(game.k, game.state, 'j_bp_shop', 2), { mode: 'new' })
    const rep = r.reports[0]!
    expect((rep.narration!.results ?? []).join('')).toContain('她看你把貨架理得很整齊')
    expect(JSON.stringify(rep.changes)).toContain('她看你把貨架理得很整齊')
    const boss = jobStateOf(game.state, 'j_bp_shop').employer!
    expect(affinityChanges(rep.changes as Rec[], boss)).toHaveLength(1)
  })

  it('relateCheck：settled 裡的人的 amount 不算，不在裡面的人照算（標籤、記憶照收）', async () => {
    const { game } = make(relateGives(0))
    await game.commitNarrated(shift(game.k, game.state, 'j_bp_shop', 2), { mode: 'new' })
    const boss = jobStateOf(game.state, 'j_bp_shop').employer!
    const cast = [{ id: boss, name: game.state.actors[boss]!.name }] as never
    const raw = { items: [{ id: boss, amount: 2, memory: '她點了點頭。' }] }
    const kept = relateCheck(game.k, raw, { cast, report: {}, state: game.state })
    const yielded = relateCheck(game.k, raw, { cast, report: {}, state: game.state, settled: [boss] })
    expect(kept.ok && affinityChanges(kept.value.changes as Rec[], boss)).toHaveLength(1)
    expect(yielded.ok && affinityChanges(yielded.value.changes as Rec[], boss)).toHaveLength(0)
    expect(yielded.ok && JSON.stringify(yielded.value.changes)).toContain('她點了點頭')
    expect(yielded.ok && affinityLines(yielded.value.lines)).toHaveLength(0)
    expect(kept.ok && affinityLines(kept.value.lines)).toHaveLength(1)
  })

  it('AI 關著：套用的和功能交的逐位元組相同（和以前一樣）', async () => {
    const { game } = make(relateGives(1), { ai: 0 })
    const d = shift(game.k, game.state, 'j_bp_shop', 2)
    const r = await game.commitNarrated(structuredClone(d), { mode: 'new' })
    expect(r.reports[0]!.changes.filter((c) => c.op !== 'chain')).toEqual(d.changes)
  })

  it('只有 work_shift 這條鏈這樣：事件、委託結束、輿論戰結束的算關係照舊相加（dev/adr/0088 第五節）', () => {
    expect(DRAFT_CHAIN_SPECS.filter((s) => s.relateYieldsAffinity).map((s) => s.chain)).toEqual(['work_shift'])
  })

  it('settledAffinity：只看親密度的 meter 變更，不看別的量表', () => {
    const d = { changes: [{ op: 'meter', kind: 'affinity', key: 'a', delta: 1 }, { op: 'meter', kind: 'rep', key: 'b', delta: 1 }, { op: 'time', minutes: 1 }] } as never
    expect(settledAffinity(d)).toEqual(['a'])
  })
})

describe('0bp L7、L5：寫正文的規則（提示詞 0.3.7）', () => {
  const narrate = () => PROMPT_DEFAULTS.tasks.find((t) => t.task === 'narrate')!.sections as Record<string, string | string[]>
  const joined = (v: string | string[] | undefined): string => (Array.isArray(v) ? v.join('\n') : (v ?? ''))
  const systemOf = (defaults: boolean): string => {
    const { game: g } = makeGame(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {})
    return g.prompts.preview('narrate', { mode: 'new', report: { action: '閒晃' }, results: ['蜂巢開始有人在傳：誰在樓梯間哭。'] } as never, {}).request.system
  }

  it('版本 0.3.7 或之後（0.3.8 起 0bq 另外鎖）', () => {
    expect(['0.3.7', '0.3.8', '0.3.9', '0.3.10', '0.3.11', '0.3.12', '0.3.13', '0.3.14', '0.3.15', '0.3.16', '0.3.17', '0.3.18', '0.3.19', '0.3.20', '0.3.21', '0.3.22', '0.3.23', '0.3.24', '0.3.25', '0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
  })

  it('L5：narrate 的規則寫明正文與對白全用{{language}}、不夾整句或片語的外語（專有名詞、招呼、口頭禪除外）；請求裡的{{language}}換成繁體中文', () => {
    const rules = joined(narrate().framework)
    expect(rules).toContain('{{language}}')
    expect(rules).toMatch(/不夾.*(英文|外語)/)
    for (const defaults of [true, false]) {
      const sys = systemOf(defaults)
      expect(sys, defaults ? '預設資料' : '退路').toContain('繁體中文')
      expect(sys).not.toContain('{{language}}')
    }
  })

  it('L7：narrate 的規則說明 <results> 與 summary 是系統記下的結果、不是要照抄的句子（例：「某地開始有人在傳」）；預設資料與退路都有', () => {
    const rules = joined(narrate().framework)
    expect(rules).toContain('不是要照抄的句子')
    expect(rules).toContain('開始有人在傳')
    for (const defaults of [true, false]) expect(systemOf(defaults), defaults ? '預設資料' : '退路').toContain('不是要照抄的句子')
  })

  it('不在程式裡偵測或改寫：AI 回的英文短句與照抄的傳聞照樣原樣寫進正文（最高準則；只調整給 AI 的規則）', async () => {
    const { game, fake } = makeWorldGame({
      content: [PACK], seed: 5, pc: CITY_PC, ai: { ai: 1 },
      fake: { byTask: { relate: [{ json: { items: [] } }], narrate: [{ text: '你看了一眼。He looked over once but said nothing. 蜂巢開始有人在傳：誰在樓梯間哭。\n<covered>1</covered>' }] } },
    })
    game.commit(arrive(game.k, game.state, 'tw_market', 'F1'))
    const r = await game.commitNarrated(shift(game.k, game.state, 'j_bp_shop', 2), { mode: 'new' })
    expect(r.status).toBe('applied')
    await game.textIdle()
    expect(fake!.requestsFor('narrate').length).toBeGreaterThan(0)
    expect(r.reports[0]!.narration?.text).toContain('He looked over once but said nothing.')
    expect(r.reports[0]!.narration?.text).toContain('蜂巢開始有人在傳：誰在樓梯間哭。')
  })
})
