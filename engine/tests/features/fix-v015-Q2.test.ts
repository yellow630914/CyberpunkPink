// v0.1.5 Q2（dev/work/fix-v015.md；dev/work/r53-triage.md 甲 1、3、4、10）：正式的內容包、全部的功能。
// 標「要重建包」的讀內容文件轉出來的字，pack.json 重建之後才會過。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ReportDraft } from '../../src'
import { clone, effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { placeName } from '../../src/features/contract/model'
import { openPending } from '../../src/features/defeat/flow'
import type { PendingDefeat } from '../../src/features/defeat/model'
import { chooseOption } from '../../src/features/director'
import { netEnd } from '../../src/features/commission'
import { introView } from '../../src/features/quest'
import { HOME_WHERE } from '../../src/features/quest/views'
import { feedView } from '../../src/features/social'
import { taxiBlock } from '../../src/features/transit'
import { driveBlock } from '../../src/features/vehicles'
import { promoteEvent } from '../../src/features/work'
import type { JobEntry } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
const C = clone((JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content)
// 平常的事件不插進來；只留測試自己的一件（擲骰、選項的字有代稱與句號）
C.event = [...C.event!.map((e) => ({ ...e, requires: { kind: 'flag', key: 'q2_never' } })), {
  id: 'ev_q2', scope: 'street', triggers: ['enter_block'], where: { district: 'q2_never' }, text: '第一段。', stages: [{ text: '第二段。', options: [
    { id: 'in', text: '讓{他}進來。', check: ['negotiate', 'charm', 'normal'], outcomes: { any: [] } },
  ] }], cast: [{ role: 'a', npc: 'npc_nana' }],
}]
const boot = () => {
  const g = makeGame({ scenario: 'specialist', actors: [makeActor({ id: 'npc_nana', name: '奈奈', role: 'npc' })], features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never }).game
  g.state.money = { cred: 5000, cash: 5000 }
  return g
}
const sys = (changes: Change[], action = 'test.setup'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '一件事。' } }) as ReportDraft
const ctxOf = (g: ReturnType<typeof boot>) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

describe('甲 1：蜜腺線接得到（要重建包）', () => {
  it('走進鏽帶東門外、條件成立就遇到開頭；好感不夠不遇到', () => {
    for (const favor of [39, 40]) {
      const g = boot()
      g.state.meters.favor = { ...(g.state.meters.favor ?? {}), nectar: favor }
      g.state.meters.rep = { _: 20 }
      g.commit(arrive(g.k, g.state, 'b_rustbelt_east_gate', 'E1'))
      expect(introView(g.k, g.state)?.quest ?? null).toBe(favor === 40 ? 'fc_nectar' : null)
    }
  })
})

describe('甲 3：投降不寫成倒下再醒來', () => {
  const pend = (o: Partial<PendingDefeat>): PendingDefeat => ({ event: 'df_generic', version: 'default', outcome: 'lose', fails_commission: false, lines: [], choices: ['accept', 'retry', 'stage'], view: 'never', skipped: true, stage: 'played', battle: 'bt', ...o })
  it('投降的那一份先寫「你投降了」，打輸的不寫；AI 收到的「經過」分得出來', () => {
    const g = boot()
    const spec = g.k.texts.get('defeat_cliffhanger')!
    const ask = (p: PendingDefeat): Rec => {
      const { out, next } = openPending(g.k, g.state, p)
      const s = clone(g.state)
      s.ext.defeat = next as never
      s.reports.push({ ...out, id: 'r_q2', time: { start: s.time, end: s.time } } as never)
      return { summary: out.outcome.summary, ctx: (spec.input(s, 'r_q2') as Rec).context }
    }
    const up = ask(pend({ outcome: 'surrender' }))
    expect(up.summary).toMatch(/^你投降了。/)
    expect(up.ctx.經過).toContain('投降')
    expect(up.ctx.經過).toContain('沒有被打倒')
    const lost = ask(pend({}))
    expect(lost.summary).not.toContain('投降')
    expect(lost.ctx.經過).toContain('倒下')
    expect(ask(pend({ net: true, located: true })).ctx.經過).not.toContain('倒下')
    expect(ask(pend({ entry: {} as never })).ctx).not.toHaveProperty('經過')
  })
  it('每一件戰敗事件的開場不寫醒來、倒下（要重建包；投降與打倒共用同一段）', () => {
    const bad = C.defeat_event!.flatMap((d) => Object.entries(d.versions as Rec).filter(([, v]) => /醒|倒下|倒在|昏迷/.test((v as Rec).text ?? '')).map(([v]) => `${d.id}/${v}`))
    expect(bad).toEqual([])
  })
})

describe('甲 4：只領一半的那一班問升階', () => {
  it('失敗的那一班不說做得不錯，其餘照舊', () => {
    const g = boot()
    const job = g.k.content.list<JobEntry>('job').find((j) => j.stages.length > 1)!
    const text = (d?: string): string => (promoteEvent(g.k, job, 0, 1, '店長', d as never) as Rec).text
    expect(text('fail')).not.toContain('做得不錯')
    expect(text('fail')).toContain('要不要換個更重要的位置？')
    for (const d of [undefined, 'success', 'critical']) expect(text(d)).toContain('你做得不錯')
  })
})

describe('甲 10：重複與沒換掉的字', () => {
  it('選完選項的摘要：代稱換掉、程度寫在句號前面', () => {
    const g = boot()
    g.launch('event', { event: 'ev_q2' } as never, { by: 'test' })
    expect(g.state.reports.at(-1)!.outcome.summary).toBe('第一段。\n第二段。')
    const s = chooseOption(g.k, g.state, 'in').outcome.summary
    expect(s).toMatch(/^讓[她他]進來（(大成功|成功|失敗|大失敗)）/)
    expect(s).not.toContain('）。。')
  })
  it('ai_open: false（戰敗事件）的那一份不再寫一次開頭', () => {
    const g = boot()
    g.launch('event', { event: 'ev_q2', ai_open: false } as never, { by: 'test' })
    expect(g.state.reports.at(-1)!.outcome.summary).toBe('第二段。')
    // 第一段沒有自己的字：寫事件的名字
    const h = boot()
    const ev = h.k.content.get<Rec & { id: string }>('event', 'ev_q2')!
    h.launch('event', { inline: { id: 'df_x', name: '輸了一場', scope: 'street', text: '第一段。', stages: [{ options: ev.stages[0].options }], cast: ev.cast }, ai_open: false } as never, { by: 'test' })
    expect(h.state.reports.at(-1)!.outcome.summary).toBe('「輸了一場」')
  })
  it('內海撤退：委託那一邊不再寫一句撤退', () => {
    const g = boot()
    const def = g.k.content.list('commission')[0]!
    const end = netEnd(g.k, g.state, { def, origin: { by: 'test' }, stage: 1, step: 'run', setup: {}, routes: [], links: [], alert: 0 } as never, 'retreat', {})
    expect((end.lines ?? []).join('')).not.toContain('撤退了')
    expect(end.rewind).toBeTruthy()
  })
  it('擋車的原因「<狀態>：<一句話>」：狀態的說明不以自己的名字開頭（沙暴：沙暴……）', () => {
    const states = boot().k.content.list<Rec & { id: string }>('district_state')
    expect(states.length).toBeGreaterThan(10)
    expect(states.filter((s) => s.no_drive && String(s.text).startsWith(s.name)).map((s) => s.id)).toEqual([])
    for (const [state, district, want] of [['sandstorm', 'rustbelt', '沙暴：'], ['protest', 'sakuramachi', '抗議（伊甸園）：']] as const) {
      const g = boot()
      const block = g.k.content.list<Rec & { id: string }>('block').find((b) => b.district === district)!.id
      g.commit(arrive(g.k, g.state, block, 'E1'))
      const r = g.k.effects.resolve([{ kind: 'district_state', state, district, days: 2, ...(state === 'protest' ? { vars: { faction: 'eden' } } : {}) }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.errors).toEqual([])
      g.commit(sys(r.changes))
      for (const why of [driveBlock(g.k, g.state, 'b_hive_atrium'), taxiBlock(g.k, g.state, 'b_hive_atrium:F1')]) {
        expect(why).toContain(want)
        expect(why).not.toContain('沙暴：沙暴')
      }
    }
  })
  it('量表條件：主角寫「你」，只在狀態裡的角色寫名字，別的照舊', () => {
    const g = boot()
    const say = (key: string): string | null => g.k.conditions.explain({ kind: 'popularity', key, min: 90 } as never, ctxOf(g))
    expect(say(g.state.pc!)).toBe('你的人氣要在 90 以上')
    g.state.actors.gen_x = { ...clone(g.state.actors.npc_nana!), id: 'gen_x', name: '小麥' }
    expect(say('gen_x')).toBe('小麥的人氣要在 90 以上')
    expect(say('npc_nobody')).toBe('npc_nobody的人氣要在 90 以上')
  })
  it('契約指令：指到設施的寫出是哪一間；沒指到的照舊寫街區', () => {
    const g = boot()
    expect(placeName(g.k, { district: 'kabuki42', block: 'b_kabuki42_upper', facility: 'F1' })).toBe('上城段的琉璃宮的正門')
    expect(placeName(g.k, { district: 'kabuki42', block: 'b_kabuki42_upper', facility: 'diner' })).toBe('上城段的企業接待用的料亭')
    expect(placeName(g.k, { district: 'kabuki42', block: 'b_kabuki42_upper', facility: 'landmark' })).toBe('上城段')
    expect(placeName(g.k, { district: 'kabuki42', block: 'b_kabuki42_upper' })).toBe('上城段')
  })
  it('動態牆：大事的預告與開始各只有一則', () => {
    const g = boot()
    for (const [id, action, phase] of [['flood', 'cityevent.soon', 'soon'], ['sandstorm', 'cityevent.start', 'on']] as const) {
      const text = id === 'flood' ? '淹水再過 3 天。' : '沙暴封了鏽帶的外環公路。'
      g.commit({ ...sys([], action), timeline: [{ layer: 'meat', text, tag: action, data: { event: id, phase, days: 3 } }], outcome: { result: 'ok', summary: text } } as ReportDraft)
      expect(feedView(g.k, g.state).filter((p) => p.text.includes(id === 'flood' ? '淹水' : '沙暴')), id).toHaveLength(1)
    }
  })
  it('缺「在自己的住處」的任務點：下一步指街上那一格', () => {
    expect(HOME_WHERE).toMatchObject({ kind: 'home', id: 'main' })
    expect(HOME_WHERE.name).toContain('街上')
  })
})
