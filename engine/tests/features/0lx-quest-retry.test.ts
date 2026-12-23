// 0lx（使用者 2026-12-23）：任務的失敗寫了 retry：照付代價、步驟留著可以再試；失敗的結果沒寫花多少時間的補 retry_hours（預設 1）小時。
// 內容用測試自帶的最小假資料；戰敗用真的 defeatFeature，輿論戰與委託是玩具活動（和 M6-quest-run 一樣照 endActivity 交回）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Report } from '../../src'
import { attachActivityEnd, clone, endActivity, meterOf, toMinutes } from '../../src'
import { NODE_TAG, actNode, questFeature, storyFlag, windowOf, windowView } from '../../src/features/quest'
import { readStore } from '../../src/features/quest/model'
import { acceptDefeat, defeatFeature } from '../../src/features/defeat'
import { TEST_COMBAT, TEST_SERIALIZE, enemyUnit, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const INERT = { validate: () => [] as string[] }
const DEFEATS = [{ id: 'df_any', name: '醒在巷子裡', kind: 'generic', factions: [], fails_commission: false, default: true, versions: { default: { text: '你醒來的時候人在巷子裡。', effects: [] } } }]
const SUPPORT = {
  id: 'lx_support',
  content: {
    block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], enemy: [{ id: 'en_thug', name: '打手' }], commission: [{ id: 'cm_x', series: 'fx_t' }],
    skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }],
  },
} as unknown as ContentPack
const DEFEAT_PACK = { id: 'lx_defeat', content: { defeat_event: DEFEATS } } as unknown as ContentPack

const STUBS: Feature = {
  id: 'lx_stubs',
  install(k) {
    for (const kind of ['block', 'district', 'enemy', 'commission']) k.content.defineKind({ kind, owner: 'lx_stubs', ...INERT })
    k.meters.define({ kind: 'favor', owner: 'lx_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'none' })
    k.battle.unitSource('enemy', 'lx_stubs', (ref, ctx) => enemyUnit('minion', ctx.grade as 1, { name: String(ref.id) }))
    k.effects.register({
      kind: 'xp', owner: 'lx_stubs', ...INERT,
      toChanges: (e, ctx) => [{ op: 'ext', key: 't_xp', value: [...((ctx.state.ext.t_xp as unknown[] | undefined) ?? []), clone(e)] } as unknown as Change],
      describe: () => '歷練',
    })
  },
}

const toy = (kind: 'opinion' | 'commission'): Feature => ({
  id: `lx_toy_${kind}`,
  install(k) {
    const key = `lx_${kind}`
    k.activity.define({
      kind, owner: `lx_toy_${kind}`, order: 25,
      active: (s) => (s.ext[key] ? { id: `${kind}1`, label: kind } : null),
      allow: [`${kind}.`, `commit:${kind}.`],
      reason: () => `${kind} 進行中。`,
      start: (_k, state, setup, origin) => {
        const changes: Change[] = [{ op: 'ext', key, value: { setup: clone(setup), origin: clone(origin) } } as unknown as Change]
        if (kind === 'commission') changes.push({ op: 'snapshot.add', slot: { id: `entry${state.seq.uid}`, kind: 'entry', label: '委託入口', raw: TEST_SERIALIZE(state) } } as unknown as Change)
        return [{ kind: 'event', action: `${kind}.start`, location: clone(state.location), party: [], timeline: [], changes, outcome: { result: 'started', summary: `${kind} 開始。` } }]
      },
    })
  },
})

const HOME = { where: 'block', block: 'blk_home' }
const chk = (dc: number): Rec => ({ attr: 'charm', skill: 'persuade', dc })
const line = (node: Rec): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
  nodes: [{ id: 'n', title: '說服', at: HOME, ...node }],
  endings: [{ id: 'good', title: '好結局' }],
})

function rig(node: Rec, seed = 2) {
  const content = [SUPPORT, DEFEAT_PACK, { id: 'lx_quests', content: { quest: [line(node)] } } as unknown as ContentPack]
  const g = makeGame({ features: [STUBS, questFeature, TEST_COMBAT, toy('opinion'), toy('commission'), defeatFeature], content, seed }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  g.launch('quest', { quest: 'fx_t', node: 'n' })
  return g
}
type G = ReturnType<typeof rig>

const minutes = (s: GameState): number => toMinutes(s.time)
const active = (g: G) => readStore(g.state).active.fx_t!
const flag = (g: G, name: string): boolean => g.state.flags[storyFlag(name)] === true
const favor = (g: G): number => meterOf(g.k, g.state, 'favor')
const nodeLogs = (g: G): number => readStore(g.state).log.filter((x) => x.kind === 'node').length
const xp = (g: G): number => ((g.state.ext.t_xp as unknown[] | undefined) ?? []).length
const beats = (rs: Report[]) => rs.flatMap((r) => r.timeline.filter((b) => b.tag === NODE_TAG))

const FAIL = { retry: true, set_flags: ['fx_tried'], effects: [{ kind: 'favor', key: '_', amount: -5 }], text: '她沒有答應。' }

describe('0lx：檢定的 fail.retry', () => {
  it('不變式 4452 失敗寫了 retry：旗標與代價照套、花 retry_hours 小時、任務點不算做完（不記 done、picks、日誌的任務點），extra 不套；可以一再失敗，每次都付代價', () => {
    const g = rig({ kind: 'check', check: chk(100), success: { complete: 'good' }, fail: FAIL, extra: [{ xp: 20 }] })
    for (const round of [1, 2]) {
      const t0 = minutes(g.state)
      const d = actNode(g.k, g.state)
      expect(d.outcome.result).toBe('retry')
      expect(d.outcome.summary).toContain('可以再試一次')
      expect(d.outcome.summary).toContain('花了 1 小時')
      expect(d.outcome.summary).toContain('她沒有答應')
      // 視窗看得到這一次發生了什麼
      expect(d.timeline.find((b) => b.tag === 'quest.roll')!.text).toContain('她沒有答應')
      g.commit(d)
      expect(minutes(g.state) - t0).toBe(60)
      expect(favor(g)).toBe(-5 * round)
      expect(flag(g, 'fx_tried')).toBe(true)
      expect(active(g).nodes.n).toBe('open')
      expect(active(g).picks).toEqual({})
      expect(nodeLogs(g)).toBe(0)
      expect(xp(g)).toBe(0)
      expect(windowOf(g.state)).toMatchObject({ node: 'n' })
    }
    expect(windowView(g.k, g.state)!.action!.retry).toBe('再試一次要花 1 小時。')
  })

  it('不變式 4453 失敗的結果寫了 time：照寫的時間，不另外加 retry_hours', () => {
    const g = rig({ kind: 'check', check: chk(100), success: { complete: 'good' }, fail: { retry: true, effects: [{ kind: 'time', hours: 3 }] } })
    expect(windowView(g.k, g.state)!.action!.retry).toBe('再試一次要花 3 小時。')
    const t0 = minutes(g.state)
    const d = actNode(g.k, g.state)
    expect(d.outcome.summary).toContain('花了 3 小時')
    g.commit(d)
    expect(minutes(g.state) - t0).toBe(180)
    expect(active(g).nodes.n).toBe('open')
  })

  it('選項的 fail.retry：選項不記 picks，可以改選另一個', () => {
    const g = rig({ kind: 'choice', options: [{ label: '硬說', check: chk(100), success: { complete: 'good' }, fail: FAIL }, { label: '算了', success: { complete: 'good' } }] })
    g.commit(actNode(g.k, g.state, '硬說'))
    expect(active(g).picks).toEqual({})
    expect(active(g).nodes.n).toBe('open')
    g.commit(actNode(g.k, g.state, '算了'))
    expect(readStore(g.state).done.fx_t).toMatchObject({ ending: 'good' })
  })

  it('沒寫 retry 的 fail 照舊：任務點做完', () => {
    const g = rig({ kind: 'check', check: chk(100), success: { complete: 'good' }, fail: { set_flags: ['fx_bad'] } })
    g.commit(actNode(g.k, g.state))
    expect(active(g).nodes.n).toBe('done')
  })

  it('不變式 4454 載入檢查：retry 只准寫在 fail；和 complete、xp、counters 一起寫要擋下', () => {
    const load = (node: Rec) => () => rig({ kind: 'check', check: chk(10), ...node })
    expect(load({ success: { retry: true, complete: 'good' } })).toThrow('retry')
    expect(load({ success: { complete: 'good' }, fail: { retry: true, complete: 'good' } })).toThrow('retry')
    expect(load({ success: { complete: 'good' }, fail: { retry: true, xp: 10 } })).toThrow('retry')
    expect(load({ success: { complete: 'good' }, fail: { retry: true, counters: { truth: 1 } } })).toThrow('retry')
    expect(load({ success: { complete: 'good' }, fail: { retry: 1 } })).toThrow('retry')
  })
})

describe('0lx：戰鬥、輿論戰、委託的 fail.retry（那一段自己花過時間，不另外加）', () => {
  const lose = async (fail: Rec) => {
    const g = rig({ kind: 'combat', combat: { foes: [{ en: 'en_thug', n: 1 }], grade: 1, defeat: 'df_any' }, success: { complete: 'good' }, fail })
    g.commit(actNode(g.k, g.state))
    g.state.battle!.result = { outcome: 'lose', text: '' } as never
    await g.finishBattle()
    const rs = g.commit(acceptDefeat(g.k, g.state))
    return { g, rs }
  }

  it('戰鬥打輸：接受戰敗之後照套失敗的代價，任務點還開著、視窗關掉、那一拍帶 retry，時間和一般的失敗一樣（不另外加）', async () => {
    const { g, rs } = await lose(FAIL)
    const plain = await lose({ set_flags: ['fx_tried'] })
    expect(minutes(g.state)).toBe(minutes(plain.g.state))
    expect(flag(g, 'fx_tried')).toBe(true)
    expect(favor(g)).toBe(-5)
    expect(active(g).nodes.n).toBe('open')
    expect(windowOf(g.state)).toBeNull()
    expect(beats(rs)[0]!.data).toMatchObject({ node: 'n', outcome: 'fail', retry: true })
    expect(beats(rs)[0]!.text).toContain('可以再試')
    // 回到任務點可以再打一次
    g.launch('quest', { quest: 'fx_t', node: 'n' })
    g.commit(actNode(g.k, g.state))
    expect(g.state.battle).not.toBeNull()
  })

  it.each([
    ['opinion', { kind: 'opinion', opinion: { setup: { topic: 'x' } } }, 'lose'],
    ['commission', { kind: 'commission', commission: 'cm_x' }, 'failed'],
  ] as const)('%s 失敗：照套失敗的旗標與代價、任務點還開著、視窗關掉、不另外花時間', (kind, node, outcome) => {
    const g = rig({ ...node, success: { complete: 'good' }, fail: FAIL })
    g.commit(actNode(g.k, g.state))
    const origin = (g.state.ext[`lx_${kind}`] as { origin: never }).origin
    const t0 = minutes(g.state)
    const end = endActivity(g.k, { state: g.state, kind, id: `${kind}1`, origin, outcome, result: {} })
    g.commit(attachActivityEnd({ kind: 'event', action: `${kind}.end`, location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'ext', key: `lx_${kind}`, value: null } as unknown as Change, ...end.changes], outcome: { result: outcome, summary: '沒成。' } }, end))
    expect(flag(g, 'fx_tried')).toBe(true)
    expect(favor(g)).toBe(-5)
    expect(active(g).nodes.n).toBe('open')
    expect(windowOf(g.state)).toBeNull()
    expect(minutes(g.state)).toBe(t0)
  })
})
