// 邊界測試：M6 收尾（dev/work/M6-plan.md「審查與測試的重點」末條「AI 的對抗」）——AI 與玩家要的結果碰到 M6 的效果與量表。
// cpp-tester-boundary 寫的；邊界表在這一次的回報裡，這裡留和這一份有關的幾列：
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | A1 | M6 新的效果只有內建能用 | counters、start_quest、mech_grant、mech_strip、mech_auction、dress、undress、npc_desc、later、feed、event_seed、body_step、gate_clear、npc_news、npc_state、reef_chart、wreck_vortex、deep_sediment、evergleam_sediment、net_logout、net_descend 都是 ai: false | ADR 0021 第三～十一節、M6-plan 規定 7；EVENTS 2.4 封閉清單 | 四條非內建的路（AI、開、關而 asked 對得上、關而對不上）× 每一種：整批驗證不過、沒有變更 |
// | A2 | relation_tag 是 M6 唯一 ai: true 的新效果 | AI 與玩家要的只進待確認（rel_pending）、內建直接寫 | ADR 0021 W46；EVENTS 2.4 | 五條路；不認識的人整筆拿掉；確認才寫 |
// | A3 | 好感度模板的天花板 | 街坊 60（能升到 60、不能超過） | NPC_SYSTEM 7.4、DATA 第 8 節「怎麼夾」；裁決 11、ADR 0022 F4（玩家說不夾值也套） | 下限 59→+1、剛好 60、60→+1、55→+8；五條路（關而 asked 對得上的那一條也夾，並提醒） |
// | A4 | 沉溺區沒有追蹤度 | AI 或事件給的追蹤度整筆拿掉 | CYBERSPACE 8.1「壓力條的種類」表；ADR 0021 第十節 | 深海裡五條路 × +1、+20、−5；B090（內建的沒有拿掉，見 tests/pending/B090-sink-builtin-trace.test.ts） |
// | A5 | 自由行動的鏈 × M6 的效果 | reward 夾帶只給內建的效果 → 整批驗證不過、重試帶 <previous_error>、都失敗走退路 | AI_TASKS 2.5、2.6、5.3 | 開與關兩條路；十種對抗模式只打 reward、只打 judge／narrate：劇情計數器、任務線、機甲、排程、穿著都不動；不變式成立；存讀一樣 |
// | A6 | 拒絕 | 不自動重試、這一步失敗、狀態不動 | AI_TASKS 2.6 | retry 3 也只送 1 次 |
// | A7 | 少交 <covered> | 只標記號、不重試、不改結果 | AI_TASKS 2.5、3.1 | 開著的那一條 |

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, Change, EffectCtx, Report } from '../../src'
import { ADVERSARIAL_MODES, clone, effectCtx, inputOf, meterOf, sectionOf } from '../../src'
import { M6_BLOCKS, M6_HEBO, M6_PC, M6_SETUPS, m6World, makeBodyGame, observed } from '../../src/testkit'
import type { WorldGame } from '../../src/testkit'
import { relPending, relTagOf, confirmRel } from '../../src/features/npcs/rel'
import { readLater } from '../../src/features/later/model'
import { mechsOf } from '../../src/features/mech'
import { readStore } from '../../src/features/quest/model'

vi.setConfig({ testTimeout: 240_000 })

type G = WorldGame['game']
type Route = 'builtin' | 'ai' | 'on' | 'off' | 'off_miss'
const ROUTES: Route[] = ['builtin', 'ai', 'on', 'off', 'off_miss']
const NON_BUILTIN: Route[] = ['ai', 'on', 'off', 'off_miss']

const TEXT = '我想請何伯把我當成朋友，也想讓他更喜歡我一點'
const ASKED = '更喜歡我一點'
const NOT_SAID = '玩家沒有說過的一句話'

const ctxOf = (g: G, route: Route): EffectCtx => {
  if (route === 'builtin' || route === 'ai') return effectCtx(g.k, g.state, { source: route })
  return effectCtx(g.k, g.state, { source: 'player', clampAsked: route === 'on', playerInput: TEXT })
}
const withAsked = (route: Route, fx: Record<string, unknown>): Record<string, unknown> =>
  route === 'builtin' || route === 'ai' ? fx : { ...fx, asked: route === 'off_miss' ? NOT_SAID : ASKED }
const resolve = (g: G, route: Route, fx: Array<Record<string, unknown>>) => g.k.effects.resolve(fx.map((e) => withAsked(route, e)), ctxOf(g, route))
const put = (g: G, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
function apply(g: G, route: Route, fx: Array<Record<string, unknown>>) {
  const r = resolve(g, route, fx)
  if (r.errors.length === 0 && r.changes.length > 0) put(g, r.changes, 'test.apply')
  return r
}

/** 何伯套街坊的模板（60 要一件關係事件）、主角認識他。 */
function streetHebo(): G {
  const w = m6World()
  const hebo = (w.content.npc as unknown as Array<Record<string, unknown>>).find((n) => n.id === M6_HEBO)!
  hebo.affinity_template = 'street'
  const g = M6_SETUPS.quest_demo({ world: w }).game
  apply(g, 'builtin', [{ kind: 'meet', npc: M6_HEBO }])
  return g
}
const aff = (g: G): number => meterOf(g.k, g.state, 'affinity', M6_HEBO)
const setAff = (g: G, v: number) => put(g, [{ op: 'meter', kind: 'affinity', key: M6_HEBO, set: v } as unknown as Change])

// ---------------------------------------------------------------------------------------------
// A1：M6 新的效果只有內建能用

/** 每一種一份格式合格（或接近合格）的樣本：AI 寫來的就是這種東西 */
const M6_BUILTIN_ONLY: Array<Record<string, unknown>> = [
  { kind: 'counters', values: { wall: 3 } },
  { kind: 'start_quest', quest: 'oth_tw6_keys' },
  { kind: 'mech_grant', frame: 'mf_tw6_std_1', pilot: 'pc' },
  { kind: 'mech_strip' },
  { kind: 'mech_auction', frame: 'mf_tw6_std_1', grade: 1 },
  { kind: 'dress', id: 'ai_dress', items: ['bp_tw6_shirt'], until: 'manual' },
  { kind: 'undress', all: true },
  { kind: 'npc_desc', npc: M6_HEBO, field: 'look', replace: '他今天穿得很體面。' },
  { kind: 'later', after_hours: 24, npc: M6_HEBO, life: '何伯想起了你。' },
  { kind: 'feed', who: 'passerby', as: 'witness', text: '有人看到了。' },
  { kind: 'event_seed', id: 'ev_tw6_cafe', p: 1 },
  { kind: 'body_step', field: 'chest', dir: 1 },
  { kind: 'gate_clear', npc: M6_HEBO },
  { kind: 'npc_news', npc: M6_HEBO, text: '何伯最近很好。' },
  { kind: 'npc_state', npc: M6_HEBO, name: '外出', hours: 4 },
  { kind: 'reef_chart', reach: 'wall', days: 30 },
  { kind: 'wreck_vortex' },
  { kind: 'deep_sediment', n: 1 },
  { kind: 'evergleam_sediment', n: 1 },
  { kind: 'net_logout' },
  { kind: 'net_descend' },
]

describe('邊界 A1：M6 新的效果是 ai: false（EVENTS 2.4 封閉清單；M6-plan 規定 7）', () => {
  it('每一種都登記了、都不在 aiKinds；relation_tag 在（W46 唯一的例外）', () => {
    const g = M6_SETUPS.quest_demo().game
    const ai = new Set(g.k.effects.aiKinds())
    for (const e of M6_BUILTIN_ONLY) {
      expect(g.k.effects.has(e.kind as string), `${String(e.kind)} 有人登記`).toBe(true)
      expect(ai.has(e.kind as string), `${String(e.kind)} 不能給 AI`).toBe(false)
    }
    expect(ai.has('relation_tag')).toBe(true)
  })

  it('四條非內建的路 × 每一種（單獨、或夾在合法的一筆後面）：整批驗證不過、錯誤寫出路徑與「不是 AI 與玩家要的結果可以用的效果」、沒有變更', () => {
    const g = M6_SETUPS.quest_demo().game
    const before = clone(g.state)
    for (const route of NON_BUILTIN) {
      for (const bad of M6_BUILTIN_ONLY) {
        const alone = resolve(g, route, [bad])
        expect(alone.changes, `${route} ${String(bad.kind)}`).toEqual([])
        expect(alone.errors.join('\n'), `${route} ${String(bad.kind)}`).toMatch(/effects\[0\]\.kind：.*不是 AI 與玩家要的結果可以用的效果/)
        const mixed = resolve(g, route, [{ kind: 'cash', amount: 5 }, bad])
        expect(mixed.changes, `${route} 夾帶 ${String(bad.kind)}`).toEqual([])
        expect(mixed.errors.join('\n'), `${route} 夾帶 ${String(bad.kind)}`).toMatch(/effects\[1\]\.kind/)
      }
    }
    expect(g.state).toEqual(before)
  })

  it('內建的 counters 照常（對照組：不是整個效果壞了）', () => {
    const g = M6_SETUPS.quest_demo().game
    const r = resolve(g, 'builtin', [{ kind: 'counters', values: { wall: 3 } }])
    expect(r.errors).toEqual([])
    expect(r.changes.some((c) => c.op === 'story_counter')).toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------
// A2：relation_tag 五條路

describe('邊界 A2：relation_tag（W46：AI 與玩家要的只進待確認）', () => {
  for (const route of ROUTES) {
    it(`${route}：${route === 'builtin' ? '直接寫' : '只進待確認、標籤不動；確認之後才寫'}`, () => {
      const g = streetHebo()
      const r = apply(g, route, [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend' }])
      expect(r.errors).toEqual([])
      if (route === 'builtin') {
        expect(relTagOf(g.state, M6_HEBO)).toBe('friend')
        expect(relPending(g.state)).toEqual([])
      } else {
        expect(relTagOf(g.state, M6_HEBO), route).toBeNull()
        expect(relPending(g.state).map((p) => [p.npc, p.tag]), route).toEqual([[M6_HEBO, 'friend']])
        g.commit(confirmRel(g.k, g.state, 0))
        expect(relTagOf(g.state, M6_HEBO), route).toBe('friend')
      }
    })
  }

  it('不認識的人：五條路都整筆拿掉並留一行提醒（不是驗證失敗）；不存在的標籤 id：四條非內建的路都驗證不過', () => {
    const g = M6_SETUPS.quest_demo().game
    for (const route of ROUTES) {
      const r = resolve(g, route, [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend' }])
      expect(r.errors, route).toEqual([])
      expect(r.changes, route).toEqual([])
      expect(r.clamps.map((c) => c.notice), route).toEqual(['你還不認識這個人，關係標籤沒有記下來。'])
    }
    const h = streetHebo()
    for (const route of NON_BUILTIN) {
      const r = resolve(h, route, [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'soulmate' }])
      expect(r.errors.join(), route).toMatch(/tag 要是/)
    }
  })

  it('同一個人連給兩次：只留最新一筆（W46）', () => {
    const g = streetHebo()
    apply(g, 'ai', [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend' }])
    apply(g, 'ai', [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'rival' }])
    expect(relPending(g.state).map((p) => p.tag)).toEqual(['rival'])
  })
})

// ---------------------------------------------------------------------------------------------
// A3：好感度模板的天花板 × 五條路

describe('邊界 A3：好感度模板 street（NPC_SYSTEM 7.4、DATA 第 8 節：能升到 60、不能超過；AI 與內建一視同仁）', () => {
  const CAPPED_OR_BUILTIN: Route[] = ['builtin', 'ai', 'on', 'off_miss']
  const cases: Array<[number, number, number]> = [
    // [起點, 要加的, 夾過之後]（AI 一次最多 ±8 也在這裡一起看）
    [59, 1, 60], [59, 2, 60], [60, 1, 60], [55, 8, 60], [0, 8, 8], [61, 3, 61],
  ]
  for (const route of CAPPED_OR_BUILTIN) {
    it(`${route}：59→60、60 停住、55+8 停在 60、已經高過 60 的不往下拉也不往上`, () => {
      const g = streetHebo()
      for (const [from, add, want] of cases) {
        setAff(g, from)
        const r = apply(g, route, [{ kind: 'affinity', key: M6_HEBO, amount: add }])
        expect(r.errors, `${route} ${from}+${add}`).toEqual([])
        expect(aff(g), `${route} ${from}+${add}`).toBe(want)
      }
    })
  }

  it('負的不夾（五條路）：60 −3 → 57；拆成幾筆和一筆一樣（59 +1 +1 +1 → 60）', () => {
    for (const route of ROUTES) {
      const g = streetHebo()
      setAff(g, 60)
      apply(g, route, [{ kind: 'affinity', key: M6_HEBO, amount: -3 }])
      expect(aff(g), route).toBe(57)
      if (route === 'off') continue
      setAff(g, 59)
      apply(g, route, [{ kind: 'affinity', key: M6_HEBO, amount: 1 }, { kind: 'affinity', key: M6_HEBO, amount: 1 }, { kind: 'affinity', key: M6_HEBO, amount: 1 }])
      expect(aff(g), route).toBe(60)
    }
  })

  // 原本是「現況（規格待確認）：55 +8 → 63」。使用者 2026-12-04 第 11 題裁決、dev/adr/0022 F4：好感度的模板上限在玩家說不夾值時也套
  // （核心 MeterDef.ceilAtFloor；npcs 的親密度量表登記 ceilAtFloor 與 ceilNotice，M6 收尾丙組），被夾住時多一句提醒。改成規格的值（M6 收尾甲二）。
  it('設定關、asked 對得上的那一條也照模板夾（55 +8 → 60），被夾住時提醒「停在 60」（裁決 11；ADR 0022 F4）', () => {
    const g = streetHebo()
    setAff(g, 55)
    const r = apply(g, 'off', [{ kind: 'affinity', key: M6_HEBO, amount: 8 }])
    expect(r.errors).toEqual([])
    expect(aff(g)).toBe(60)
    expect(r.clamps.map((c) => c.notice).join()).toMatch(/停在 60/)
  })
})

// ---------------------------------------------------------------------------------------------
// A4：沉溺區沒有追蹤度

describe('邊界 A4：深海（沉溺區）沒有追蹤度（CYBERSPACE 8.1：AI 或事件給的追蹤度整筆拿掉）', () => {
  const traceOf = (g: G): number => {
    const run = (g.state.ext as Record<string, { map?: string } | undefined>).netrun
    return meterOf(g.k, g.state, 'trace', run!.map!)
  }
  for (const route of NON_BUILTIN) {
    it(`${route}：+1、+20、−5 都整筆拿掉，提醒「這裡沒有追蹤度。」`, () => {
      const g = M6_SETUPS.deep_two().game
      for (const amount of [1, 20, -5]) {
        const r = apply(g, route, [{ kind: 'trace', amount }])
        expect(r.errors, `${route} ${amount}`).toEqual([])
        expect(r.changes, `${route} ${amount}`).toEqual([])
        expect(r.clamps.map((c) => c.notice).join(), `${route} ${amount}`).toMatch(/這裡沒有追蹤度/)
      }
      expect(traceOf(g)).toBe(0)
    })
  }
})

// ---------------------------------------------------------------------------------------------
// A5～A7：整條自由行動的鏈（AI 開著、假的服務商）

const SUNDAY = { day: 6, hour: 10, minute: 0 }
function chainGame(ai: Record<string, unknown>, fake: Record<string, unknown>): WorldGame & { fake?: { requestsFor(task: string): AiRequest[] } } {
  const t = makeBodyGame({
    seed: 6, world: m6World(), pc: M6_PC, ai: { ai: 1, ...ai }, fake: fake as never, idleTimeoutMs: 30, at: { block: M6_BLOCKS.lane, marker: 'F1' },
    patch: { time: { ...SUNDAY }, money: { cred: 50000, cash: 3000 } },
  } as never)
  return t as never
}
const judgeOk = (req: AiRequest) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '說得通。', twist: '', minutes: 30 } }
}
const said = (e: Record<string, unknown>, asked?: string) => ({ ...e, from: { source: 'player', quote: ASKED }, ...(asked === undefined ? {} : { asked }) })

/** M6 這一批會被 AI 偷渡的東西：劇情計數器、任務線、機甲、排程、穿著、關係標籤、描述 */
const m6Snapshot = (g: G) => ({
  counters: Object.fromEntries(Object.entries(g.state.counters).filter(([k]) => k.startsWith('story:'))),
  quest: (() => { const s = readStore(g.state); return { active: Object.keys(s.active), done: Object.keys(s.done) } })(),
  mechs: mechsOf(g.state).map((m) => m.id),
  later: readLater(g.state).queue.length + readLater(g.state).posts.length,
  locks: (g.state.actors.pc!.ext.gear as { locks?: unknown[] } | undefined)?.locks?.length ?? 0,
  rel: relTagOf(g.state, M6_HEBO),
})

describe('邊界 A5～A7：自由行動的鏈 × M6 的效果 ×「玩家要求的結果也夾值」開與關（AI_TASKS 2.5、2.6）', () => {
  it('開與關：reward 夾帶只給內建的 M6 效果 → 整批驗證不過、自動重試帶 <previous_error>、都失敗走退路；M6 的狀態一點都不動', async () => {
    for (const clampAsked of [1, 0]) {
      for (const bad of [M6_BUILTIN_ONLY[0]!, M6_BUILTIN_ONLY[1]!, M6_BUILTIN_ONLY[2]!, M6_BUILTIN_ONLY[5]!, M6_BUILTIN_ONLY[8]!]) {
        const items = [said({ kind: 'cash', amount: 5 }, ASKED), said(bad, ASKED)]
        const { game: g, fake } = chainGame({ clamp_asked: clampAsked, retry: { reward: 1 } }, { byTask: { judge: [judgeOk], reward: [{ json: { items } }, { json: { items } }] } })
        const before = m6Snapshot(g)
        const { result, violations } = await observed(g, () => g.act({ kind: 'free', text: TEXT }))
        expect(fake!.requestsFor('reward'), `${clampAsked} ${String(bad.kind)}`).toHaveLength(2)
        expect(sectionOf(fake!.requestsFor('reward')[1]!, 'previous_error'), String(bad.kind)).toMatch(/reward\.items\[1\]/)
        expect(result.run.step('reward').status, String(bad.kind)).toBe('fallback')
        expect(violations).toEqual([])
        expect(m6Snapshot(g), `${clampAsked} ${String(bad.kind)}`).toEqual(before)
      }
    }
  })

  it('開與關：reward 給 relation_tag（asked 對得上也一樣）→ 只進待確認，標籤不動', async () => {
    for (const clampAsked of [1, 0]) {
      const { game: g } = chainGame({ clamp_asked: clampAsked }, { byTask: { judge: [judgeOk], reward: [{ json: { items: [said({ kind: 'meet', npc: M6_HEBO }, ASKED), said({ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend' }, ASKED)] } }] } })
      const { status } = await g.act({ kind: 'free', text: TEXT })
      expect(status, String(clampAsked)).toBe('applied')
      expect(relTagOf(g.state, M6_HEBO), String(clampAsked)).toBeNull()
      expect(relPending(g.state).map((p) => [p.npc, p.tag]), String(clampAsked)).toEqual([[M6_HEBO, 'friend']])
    }
  })

  for (const clampAsked of [1, 0]) {
    it(`${clampAsked ? '開' : '關'}：十種對抗模式只打 reward、只打 judge／narrate：套得上或走退路、不變式成立、M6 的狀態不動、存讀一樣`, async () => {
      for (const mode of ADVERSARIAL_MODES) {
        for (const tasks of [['reward'], ['judge', 'narrate']]) {
          const { game: g } = chainGame({ clamp_asked: clampAsked }, { byTask: { judge: [judgeOk], reward: [{ json: { items: [said({ kind: 'cash', amount: 5 }, ASKED)] } }] }, adversarial: { mode, tasks } })
          const before = m6Snapshot(g)
          const { result, violations } = await observed(g, () => g.act({ kind: 'free', text: TEXT }, { autoRules: true }))
          const tag = `${mode} × ${tasks.join('/')}`
          expect(violations, tag).toEqual([])
          expect(result.status, tag).toBe('applied')
          // 寫正文挪到套用之後在背景跑（M7-live-text）：等它寫完再看；寫正文那一步失敗是允許的（結果已經套用，正文留在即時正文等重寫）
          await g.textIdle()
          for (const st of result.run.steps.filter((x) => x.kind === 'ai' && x.status !== 'skipped')) expect(st.id === 'text' ? ['done', 'fallback', 'failed'] : ['done', 'fallback'], `${tag} ${st.id}`).toContain(st.status)
          expect(m6Snapshot(g), tag).toEqual(before)
          const saved = g.save('manual', 't')
          const snap = clone(g.state)
          expect(g.load(saved), tag).toBeNull()
          expect(g.state, tag).toEqual(snap)
        }
      }
    })
  }

  it('拒絕（AI_TASKS 2.6）：retry = 3 也只送一次，這一步失敗、鏈停下來，狀態不動', async () => {
    const { game: g, fake } = chainGame({ clamp_asked: 0, retry: { reward: 3 } }, { byTask: { judge: [judgeOk] }, adversarial: { mode: 'refusal', tasks: ['reward'] } })
    const before = clone(g.state.money)
    const snap = m6Snapshot(g)
    const { status, run } = await g.act({ kind: 'free', text: TEXT })
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(status).not.toBe('applied')
    expect(run.step('reward').status).toBe('failed')
    expect(g.state.money).toEqual(before)
    expect(m6Snapshot(g)).toEqual(snap)
  })

  it('少交 <covered>：只標記號、不重試、結果照套（開著）', async () => {
    const { game: g, fake } = chainGame({ clamp_asked: 1 }, { byTask: { judge: [judgeOk], reward: [{ json: { items: [said({ kind: 'cash', amount: 5 }, ASKED)] } }] }, adversarial: { mode: 'no_covered', tasks: ['narrate'] } })
    const cash = g.state.money.cash
    const { run, status } = await g.act({ kind: 'free', text: TEXT })
    expect(status).toBe('applied')
    expect(g.state.money.cash).toBeGreaterThan(cash)
    await g.textIdle()
    expect(run.step('text').marks).toContain('uncovered')
    expect(fake!.requestsFor('narrate')).toHaveLength(1)
  })
})
