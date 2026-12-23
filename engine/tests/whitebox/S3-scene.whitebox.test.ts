// 白箱 S3 批（dev/work/long-run-2026-12-23.md 第二節）：成人場景的任務鏈與任務（shell/ai/sceneChains.ts、sceneTasks.ts）。
// 玩家會遇到的：場景進行中斷線、按取消、讀檔、換頁（存檔讀進新的一局）、被打斷；AI 收尾交了缺欄位的東西。
// 規格：AI_TASKS 第 4 節（場景的任務與收尾）；PROMPTS 第 4 節 H14；SCENE_SYSTEM；dev/adr/0084、0088。所有角色都是成年人。
// 假內容照抄 tests/shell/M4-scene-ai.test.ts（測試自帶的最小資料）。

import { describe, expect, it, vi } from 'vitest'
import type { ActResult, ContentPack, Feature, Report } from '../../src'
import { FakeProvider } from '../../src'
import type { FakeReply } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneRaw, SceneSetup } from '../../src/features/scene'
import { sceneFeature, sceneRawOf } from '../../src/features/scene'
import { sceneRewardCheck, sceneRewardFallback, sceneRewardPrompt } from '../../src/shell/ai/sceneTasks'
import type { SceneRewardInput } from '../../src/shell/ai/sceneTasks'
import { stayOutNotice } from '../../src/shell/ai/sceneChains'
import type { ActorOverrides } from '../../src/testkit'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

// ---- 假內容 ----

const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: true }]
const POSITIONS = [
  {
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }],
  },
  {
    id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1.5, c: 1 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [
      { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] },
      { from: ['c', 'hand_l'], to: ['b', 'back'] }, { from: ['c', 'front'], to: ['b', 'front'] }, { from: ['b', 'hand_r'], to: ['c', 'front'] }, { from: ['b', 'hand_l'], to: ['a', 'front'] },
    ],
  },
]
const skill = (id: string, name: string, tag: string | null, scene: Record<string, unknown>) => ({ id, name, ...(tag ? { tag } : {}), scene })
const PACK: ContentPack = {
  id: 'scene_ai_test',
  content: {
    night_skill: [
      skill('nt_a', '搭手', null, { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} }),
      skill('nt_b', '貼近', null, { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { fit: 1 }, link: {} }),
      skill('nt_hit', '用力一按', null, { ap: 1, my_part: ['hand_r'], their_part: ['chest'], on_use: { their_load: '1d6' }, link: {} }),
      skill('nt_off', '禁忌的招式', 'tg_off', { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { fit: 1 }, link: {} }),
      skill('nt_reach', '伸手過去', null, { ap: 1, my_part: ['hand_r'], their_part: ['front'], on_use: { their_load: '2d6', fit: 3 }, link: { their_load: '1d6' } }),
    ],
    position: POSITIONS,
    item: [],
    tendency_tag: [
      { id: 'tg_a', name: '支配', axis: 'relation' }, { id: 'tg_c', name: '主導', axis: 'relation' },
      { id: 'tg_s', name: '親吻', axis: 'sense' }, { id: 'tg_off', name: '被關掉的題材', axis: 'body' },
    ],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const TENDENCY = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }
const PEOPLE: Record<string, { name: string; skills: string[] }> = {
  npc_ann: { name: '安', skills: ['nt_reach', 'nt_b', 'nt_off'] }, npc_bo: { name: '波', skills: [] }, npc_cy: { name: '西', skills: [] }, npc_di: { name: '迪', skills: [] },
}

type G = ReturnType<typeof makeGame>['game']
interface Opts {
  /** 假的服務商（沒給就是 AI 關著） */
  fake?: FakeProvider
  ai?: Record<string, unknown>
  contentOff?: string[]
  pc?: ActorOverrides
  seed?: number
  extra?: Feature[]
  /** 多放的內容包（夜課共鳴等） */
  more?: ContentPack[]
  /** 安的 ext 多寫的東西（傾向軸等級決定夜課的階數） */
  ann?: ActorOverrides
  /** 場景規則表（scene_rule/default）要蓋的欄位 */
  sceneRule?: Record<string, unknown>
}

function game(o: Opts = {}): G {
  const npcs = Object.entries(PEOPLE).map(([id, d]) => makeActor({ id, name: d.name, role: 'npc', gender: 'female', ...(id === 'npc_ann' ? (o.ann ?? {}) : {}), ext: { bridge, scene: { skills: d.skills, positions: [] }, ...(id === 'npc_ann' ? (o.ann?.ext ?? {}) : {}) } }))
  return makeGame({
    seed: o.seed,
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature, ...(o.extra ?? [])],
    content: [PACK, METER_CONTENT, ...(o.more ?? []), ...(o.sceneRule ? [{ id: 'scene_rule_over', content: { scene_rule: [{ id: 'default', ...o.sceneRule }] } } as ContentPack] : [])],
    pc: { ...o.pc, ext: { bridge, scene: { skills: ['nt_a', 'nt_b', 'nt_hit', 'nt_reach'], positions: [] }, tendency: TENDENCY, ...(o.pc?.ext ?? {}) } },
    actors: npcs,
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.ai ?? {}) } } : { ai: o.ai ?? { ai: 0 } }),
    patch: o.contentOff ? ({ rules: { contentOff: o.contentOff } } as never) : undefined,
  }).game
}

const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
/** 一對一用精簡版（部位由引擎挑）；三人的一圈要完整版（玩家自己選部位）。 */
const mutual = (o: Record<string, unknown> = {}): SceneSetup => ({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'], ...o }) as SceneSetup
const group = (o: Record<string, unknown> = {}): SceneSetup => ({ with: ['npc_ann', 'npc_bo'], nature: 'mutual', mode: 'full', ...o }) as SceneSetup
const SKILL_A = { kind: 'skill', id: 'nt_a' } as const

const lastReport = (g: G): Report => g.state.reports[g.state.reports.length - 1]!
const CLOSING = ['reward', 'sex_record', 'sink', 'tendency', 'relate'] as const
const ALL_TASKS = [...CLOSING, 'scene_turn', 'scene_talk', 'narrate'] as const
const everyTask = (r: FakeReply): Record<string, FakeReply[]> => Object.fromEntries(ALL_TASKS.map((t) => [t, Array.from({ length: 80 }, () => r)]))
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))
const pick = { my_part: 'hand_l', their_part: 'chest' }

/** 走一場：玩家做一步、說一句、換對方；走 rounds 回合之後按結束。每一步都要成立。 */
async function play(g: G, setup: SceneSetup, rounds = 2): Promise<void> {
  expect((await g.sceneBegin(setup)).status).toBe('applied')
  for (let i = 0; i < rounds; i++) {
    for (let n = 0; sceneRawOf(g.state) && n < 12; n++) {
      if (raw(g).turn === raw(g).pc) { const r = await g.sceneStep(n === 0 && setup.mode === 'full' ? { ...SKILL_A, target: 'npc_ann', pick } : { kind: 'end_turn' }); expect(r.status, r.reason).toBe('applied'); if (n > 0 || setup.mode !== 'full') break }
    }
    for (let n = 0; sceneRawOf(g.state) && raw(g).turn !== raw(g).pc && n < 40; n++) { const r = await g.sceneStep(); expect(r.status, r.reason).toBe('applied') }
  }
  const r = await g.sceneFinish()
  expect(r.status, r.reason).toBe('applied')
  expect(r.ended).toBe(true)
  await g.textIdle()
}

describe('AI_TASKS 第 4 節：場景的每一個 AI 任務都失敗時，場景照走照結束，結果和 AI 關著一樣（不變式 330 的延伸：整場、八種失敗）', () => {
  const FAILS: Record<string, FakeReply> = {
    斷線: { networkError: '連不上服務。' }, 送得太快: { error: { kind: 'rate_limit', message: '太快了。', retryAfterMs: 1 } },
    被拒絕: { refusal: true }, 壞格式: { text: '這不是 JSON' }, 空的: { text: '' }, 空物件: { json: {} }, 串流斷掉: { text: '{"items": []}', breakAfter: 3 },
  }
  for (const [label, setup] of [['一對一', () => mutual({ goal: 'please' })], ['三人', () => group()], ['交易', () => mutual({ nature: 'trade', role: 'worker' })]] as const) {
    it(`${label}：${Object.keys(FAILS).join('、')}`, async () => {
      const off = game()
      await play(off, setup())
      for (const [why, reply] of Object.entries(FAILS)) {
        const fake = new FakeProvider({ byTask: everyTask(reply) })
        const g = game({ fake, ai: { sceneAi: 'full' } })
        await play(g, setup())
        expect(fake.requests.length, why).toBeGreaterThan(5)
        expect(sceneRawOf(g.state), why).toBeNull()
        expect(g.state.actors, why).toEqual(off.state.actors)
        expect(g.state.time, why).toEqual(off.state.time)
        expect(g.state.money, why).toEqual(off.state.money)
        expect(lastReport(g).changes.filter((c) => c.op !== 'chain'), why).toEqual(lastReport(off).changes)
      }
    })
  }
})

describe('AI_TASKS 第 4 節：場景中金鑰失效（設定的錯不走退路，停下來告訴玩家）', () => {
  it('對方的回合停在那一步、狀態不變；選用規則代替就接得下去，收尾也一樣，場景不會卡住', async () => {
    const fake = new FakeProvider({ byTask: everyTask({ error: { kind: 'auth', message: '金鑰不對。' } }) })
    const g = game({ fake, ai: { sceneAi: 'full' } })
    await g.sceneBegin(group())
    await g.sceneStep({ kind: 'end_turn' })
    const before = copy(g.state)
    let r: { status: string; run?: ActResult['run'] | null } = await g.sceneStep()
    expect(r.status).toBe('paused')
    expect(copy(g.state)).toEqual(before)
    for (let n = 0; n < 6 && r.status === 'paused'; n++) r = await g.useRules(r.run!.steps.find((s) => s.status === 'failed')!.id)
    expect(r.status).toBe('applied')
    expect(raw(g).turn).toBe(raw(g).pc)
    r = await g.sceneFinish()
    for (let n = 0; n < 12 && r.status === 'paused'; n++) r = await g.useRules(r.run!.steps.find((s) => s.status === 'failed')!.id)
    expect(r.status).toBe('applied')
    expect(sceneRawOf(g.state)).toBeNull()
  })
})

describe('不變式 4436：場景的一步或收尾等 AI 時取消、讀檔、換頁，狀態不變，場景接得下去也結束得了（AI_TASKS 第 4 節、2.6）', () => {
  it('對方的回合問 AI 時取消：狀態不變；再按一次照走', async () => {
    const fake = new FakeProvider({ byTask: { scene_turn: [{ hang: true }] } })
    const g = game({ fake, ai: { sceneAi: 'full' } })
    await g.sceneBegin(group())
    await g.sceneStep({ kind: 'end_turn' })
    const before = copy(g.state)
    const p = g.sceneStep()
    await tick()
    g.cancelJudging()
    expect((await p).status).toBe('cancelled')
    expect(copy(g.state)).toEqual(before)
    expect((await g.sceneStep()).status).toBe('applied')
    expect(raw(g).turn).toBe(raw(g).pc)
  })

  for (const task of CLOSING) {
    it(`收尾的 ${task} 卡住時取消：場景還在、狀態不變；再按一次結束`, async () => {
      const fake = new FakeProvider({ byTask: { [task]: [{ hang: true }] } })
      const g = game({ fake })
      await g.sceneBegin(mutual({ nature: 'trade', role: 'worker' }))
      const before = copy(g.state)
      const p = g.sceneFinish()
      await tick()
      expect(fake.requestsFor(task)).toHaveLength(1)
      expect(copy(g.state)).toEqual(before)
      g.cancelJudging()
      const r = await p
      expect([r.status, r.ended ?? false]).toEqual(['cancelled', false])
      expect(copy(g.state)).toEqual(before)
      expect((await g.sceneFinish()).ended).toBe(true)
      expect(sceneRawOf(g.state)).toBeNull()
    })
  }

  it('收尾還在算時換頁（這時的存檔讀進新的一局）：讀回來的是結束之前的場景，接得下去，也結束得了', async () => {
    const g = game({ fake: new FakeProvider({ byTask: { sink: [{ hang: true }] } }) })
    await g.sceneBegin(mutual())
    const p = g.sceneFinish()
    await tick()
    const saved = g.save()
    const h = game({ fake: new FakeProvider() })
    expect(h.load(saved)).toBeNull()
    expect(raw(h)).toEqual(raw(g))
    expect((await h.sceneStep({ ...SKILL_A })).status).toBe('applied')
    expect((await h.sceneFinish()).ended).toBe(true)
    g.cancelJudging()
    await p
  })

  it('說話的判定還沒回來就讀檔：舊的那一步作廢，不寫進讀回來的狀態；讀回來的場景接得下去', async () => {
    const fake = new FakeProvider({ byTask: { scene_talk: [{ hang: true }] } })
    const g = game({ fake, ai: { sceneAi: 'full' } })
    await g.sceneBegin(group())
    const saved = g.save()
    const p = g.sceneStep({ kind: 'talk', target: 'npc_bo', text: '我喜歡你這樣。', pick: { my_part: 'mouth', their_part: 'mouth' } } as never)
    await tick()
    expect(g.load(saved)).toBeNull()
    const loaded = copy(g.state)
    expect((await p).status).toBe('cancelled')
    expect(copy(g.state)).toEqual(loaded)
    expect((await g.sceneStep({ kind: 'end_turn' })).status).toBe('applied')
  })

  it('正文寫到一半換頁：場景已經結束，讀回來沒有場景、可以重寫那一段正文', async () => {
    const g = game({ fake: new FakeProvider({ byTask: { narrate: [{ hang: true }] } }) })
    await g.sceneBegin(mutual())
    const p = g.sceneFinish()
    await tick(60)
    const saved = g.save()
    const h = game({ fake: new FakeProvider({ byTask: { narrate: [{ text: '燈暗了下來。' }] } }) })
    expect(h.load(saved)).toBeNull()
    expect(sceneRawOf(h.state)).toBeNull()
    expect(lastReport(h).action).toBe('scene.end')
    expect(h.rewriteText(lastReport(h).id)).toBeNull()
    await h.textIdle()
    expect(lastReport(h).narration?.text).toContain('燈暗了下來。')
    g.cancelJudging()
    void p
  })

  it('場景外、場景結束之後再走一步或再結束：擋下、不丟錯、不問 AI、狀態不變', async () => {
    const fake = new FakeProvider()
    const g = game({ fake })
    const before = copy(g.state)
    for (const run of [() => g.sceneStep({ kind: 'end_turn' }), () => g.sceneStep(), () => g.sceneFinish()]) expect((await run()).status).toBe('refused')
    expect(copy(g.state)).toEqual(before)
    expect(fake.requests).toHaveLength(0)
  })
})

describe('AI_TASKS 第 4 節：場景的另外幾種結束', () => {
  it('被外面打斷：照樣收尾，每個收尾任務問一次，報告記下是被打斷', async () => {
    const fake = new FakeProvider()
    const g = game({ fake })
    await g.sceneBegin(mutual())
    const r = await g.sceneFinish({ how: 'interrupt' })
    expect([r.status, r.ended]).toEqual(['applied', true])
    expect(lastReport(g).outcome.result).toBe('interrupted')
    for (const t of ['sex_record', 'sink', 'tendency', 'relate']) expect(fake.requestsFor(t)).toHaveLength(1)
  })

  it('主角自己的一步讓對方失神、場景結束：同一步接完收尾，四個任務各問一次', async () => {
    // 對方的感載差一點點就滿、餘韻已經疊滿：碰到之後主導，這一場就結束
    const fake = new FakeProvider()
    const g = game({ fake, ai: { sceneAi: 'full' }, ann: { load: 34, afterglow: 3 } as never })
    await g.sceneBegin(group({ with: ['npc_ann'] }))
    if (raw(g).turn !== raw(g).pc) expect((await g.sceneStep()).status).toBe('applied')
    expect((await g.sceneStep({ ...SKILL_A, target: 'npc_ann', pick } as never)).status).toBe('applied')
    expect(raw(g).turn).toBe(raw(g).pc)
    const r = await g.sceneStep({ kind: 'dominate', target: 'npc_ann', pick } as never)
    expect([r.status, r.ended, lastReport(g).action, lastReport(g).outcome.result]).toEqual(['applied', true, 'scene.end', 'partner_out'])
    for (const x of ['sex_record', 'sink', 'tendency', 'relate']) expect(fake.requestsFor(x), x).toHaveLength(1)
  })

  it('性經歷交了重複的人、空白的一句：結果只列每個人最後一筆有字的', async () => {
    const fake = new FakeProvider({ byTask: { sex_record: [{ json: { records: [{ with: 'npc_ann', note: '前一句。' }, { with: 'npc_ann', note: '後一句。' }] } }] } })
    const g = game({ fake })
    await g.sceneBegin(mutual())
    await g.sceneFinish()
    const lines = (lastReport(g).narration?.results ?? []).filter((l) => l.startsWith('安：'))
    expect(lines).toEqual(['安：後一句。'])
  })
})

describe('AI_TASKS 第 4 節：沒有進場景的提醒（0g4）', () => {
  it('沒問過不寫；開不起來寫原因；有理由寫理由；理由空白時寫短的一句', () => {
    const gate = (reason?: unknown) => ({ enter: false, reason }) as never
    expect(stayOutNotice(undefined, { enter: false } as never)).toBeNull()
    expect(stayOutNotice(gate('x'), { enter: false, blocked: ['體力不夠', '他不在'] } as never)!.notice).toBe('這一次想進場景，但開不起來：體力不夠；他不在')
    expect(stayOutNotice(gate('她還在工作'), { enter: false, blocked: [] } as never)!.notice).toBe('這一次沒有進場景：她還在工作')
    for (const r of ['', '  ', undefined]) expect(stayOutNotice(gate(r), { enter: false } as never)!.notice).toBe('這一次沒有進場景。')
  })
})

describe('PROMPTS 第 4 節 H14：收尾的算回報每一筆都要有依據', () => {
  const g = game()
  const input = (o: Partial<SceneRewardInput> = {}): SceneRewardInput => ({ scene: { nature: 'trade', people: [{ id: 'npc_ann', name: '安' }], lines: ['她付了錢。'] }, state: g.state, hint: [], ...o }) as unknown as SceneRewardInput
  const errs = (raw: unknown, o: Partial<SceneRewardInput> = {}): string => { const r = sceneRewardCheck(g.k, raw, input(o), false); return r.ok ? '' : r.errors.join('／') }
  const cash = (from: unknown) => ({ items: [{ kind: 'cash', amount: 10, from }] })

  it('來源不合法、沒照抄、不是物件：擋下並說明能寫什麼；主角有說話才收 player', () => {
    for (const bad of [null, 'x', {}, { items: 'x' }]) expect(errs(bad)).toContain('要是一個陣列')
    expect(errs({ items: [3] })).toContain('要是一個物件')
    expect(errs(cash({ source: 'other', quote: '沒有的字' }))).toContain('只能是 settle 或 log')
    expect(errs(cash({ source: 'other', quote: '沒有的字' }), { said: '多給一點' })).toContain('settle、log 或 player')
    expect(errs(cash({ source: 'log', quote: '沒有的字' }))).toContain('沒有的字')
    expect(errs(cash({ source: 'log' }))).not.toBe('')
  })

  it('有依據的收下；沒有主角、沒有人的狀態不丟錯；退路是空的', () => {
    expect(errs(cash({ source: 'settle' }))).toBe('')
    expect(errs(cash({ source: 'log', quote: '她付了錢' }))).toBe('')
    expect(errs(cash({ source: 'player', quote: '多給一點' }), { said: '多給一點' })).toBe('')
    const bare = input({ state: { ...g.state, pc: null } as never })
    expect(sceneRewardFallback(g.k, bare).changes).toEqual([])
    expect(sceneRewardCheck(g.k, { items: [] }, bare, true).ok).toBe(true)
    expect(() => sceneRewardPrompt(g.k, input({ scene: { nature: 'trade', lines: [] } as never }))).not.toThrow()
  })
})
