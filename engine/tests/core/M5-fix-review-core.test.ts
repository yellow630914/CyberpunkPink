// 驗收測試：dev/work/M5-fix-review.md 甲組（cpp-architect 角色）的核心介面：
//   第 2 項（BATTLE_EVENTS 多一個 media）、第 7 項（report.before 的回答可以帶 texts、triggers）、第 8 項的核心那一半（rest.done 帶 spot）、
//   第 9 項（戰鬥中、等著三選一時放行 text.fill）、第 10 項（IntentDef.askWithoutText、判讀收重複值）、第 11 項（TextLimit.lines 可以是 0、limits 可以是函式）、
//   第 12 項（apply 回空陣列時不提交）、第 13 項（狀況 busy 帶 by 與 note、busyBy）、B045（名字被可以出現的名字蓋住才算沒事）、B050（原型上的名字不算多的欄）。
// 規格：dev/adr/0020 第十一節與「實作補記：M5 收尾修正批・甲組」；DOWNTIME 2.3、4.3、7.11；MEDIA 2.2、4.5；AI_TASKS 4.8。
// 內容一律用測試自帶的玩具功能；AI 用假的服務商。

import { describe, expect, it } from 'vitest'
import type { Change, Feature, ReportDraft } from '../../src'
import {
  BATTLE_EVENTS, BUSY_NOTE_MAX, ChangeError, FakeProvider, TEXT_FILL_ACTION, agendaProblems, busyBy, checkIntentPicks, checkTextOut, limitsOf, restDone, sectionOf, toMinutes,
} from '../../src'
import { sentLimits } from '../../src/shell/ai/fakeProvider'
import { NO_TEXT_LINE } from '../../src/shell/ai/intentTask'
import { eventsOf } from '../../src/features/live/events'
import { highlightHeat, highlightsOf } from '../../src/features/curtain/heat'
import { DEFAULT_RULES as DEFAULT_CURTAIN_RULES } from '../../src/features/curtain/model'
import { BATTLE_SETUPS, TEST_COMBAT, makeActor, makeBattleGame, makeGame, playOut } from '../../src/testkit'

const draft = (changes: Change[], action = 'toy.note', extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `${action}。` }, ...extra,
})

// ===================================================================================================================
describe('第 2 項：BATTLE_EVENTS 多一個 media（攝影臂收合、展開、夾上、收回），聽事件的人不會因此多算', () => {
  it('清單裡有 media，沒有重複', () => {
    expect(BATTLE_EVENTS).toContain('media')
    expect(new Set(BATTLE_EVENTS).size).toBe(BATTLE_EVENTS.length)
  })

  const mediaBeat = { layer: 'meat', text: '攝影臂收合起來。', tag: 'media', data: { unit: 'a1', arm: 'fold' } } as const
  const crit = { layer: 'meat', text: '要害！', tag: 'crit', data: { attacker: 'a1', target: 'f1' } } as const

  it('直播（features/live/events）：一拍 media 不產生亮點；夾在別的事件之間也不改結果', () => {
    const { game } = makeBattleGame()
    const only = eventsOf(game.state, { action: 'battle.step', timeline: [mediaBeat] })
    expect(only).toEqual([])
    const plain = eventsOf(game.state, { action: 'battle.step', timeline: [crit] })
    expect(plain).toEqual(['crit'])
    expect(eventsOf(game.state, { action: 'battle.step', timeline: [mediaBeat, crit, mediaBeat] })).toEqual(plain)
  })

  it('簾後館的場熱（features/curtain/heat）：一拍 media 不算亮點、不改場熱', () => {
    const { game } = makeBattleGame()
    const battle = game.state.battle!
    const step = (timeline: ReportDraft['timeline']) => [{ id: 'r1', timeline }]
    battle.steps = ['r1']
    expect(highlightsOf(step([mediaBeat]), battle)).toEqual({ crits: 0, overloads: 0, doubles: 0, total: 0 })
    const withCrit = highlightsOf(step([crit]), { ...battle, units: { ...battle.units, a1: { ...battle.units.a1!, side: 'ally' } } })
    const mixed = highlightsOf(step([mediaBeat, crit, mediaBeat]), { ...battle, units: { ...battle.units, a1: { ...battle.units.a1!, side: 'ally' } } })
    expect(mixed).toEqual(withCrit)
    expect(highlightHeat(DEFAULT_CURTAIN_RULES, highlightsOf(step([mediaBeat]), battle))).toBe(0)
  })
})

// ===================================================================================================================
describe('第 7 項：report.before 的回答可以帶 texts、triggers（接在這份報告自己的後面）', () => {
  const owner = 'toy_agenda'
  const feature: Feature = {
    id: owner,
    install(k) {
      k.hooks.on('report.before', owner, ({ draft: d }) => {
        if (d.action === 'toy.go') return { changes: [], texts: [{ slot: 'toy_a', ref: 'x1' }, { slot: 'toy_a', ref: 'x1' }], triggers: [{ point: 'rest', where: { spot: 'home' } }] }
        if (d.action === 'toy.bad_text') return { changes: [], texts: [{ slot: 5, ref: 'x' } as never] }
        if (d.action === 'toy.bad_ref') return { changes: [], texts: [{ slot: 'toy_a', ref: '' }] }
        if (d.action === 'toy.bad_point') return { changes: [], triggers: [{ point: '' }] }
        if (d.action === 'toy.bad_where') return { changes: [], triggers: [{ point: 'rest', where: [1] as never }] }
        if (d.action === 'toy.not_array') return { changes: [], texts: 'x' as never }
        return undefined
      })
    },
  }
  const make = () => makeGame({ features: [feature] }).game

  it('報告帶著自己的，再接上掛點補的（不去重）；沒有人補的報告照舊', () => {
    const g = make()
    const [r] = g.commit(draft([], 'toy.go', { texts: [{ slot: 'toy_a', ref: 'own' }], triggers: [{ point: 'sleep' }] }))
    expect(r!.texts).toEqual([{ slot: 'toy_a', ref: 'own' }, { slot: 'toy_a', ref: 'x1' }, { slot: 'toy_a', ref: 'x1' }])
    expect(r!.triggers).toEqual([{ point: 'sleep' }, { point: 'rest', where: { spot: 'home' } }])
    // 自己什麼都沒帶：掛點補的就是全部
    const [r2] = g.commit(draft([], 'toy.go'))
    expect(r2!.texts).toHaveLength(2)
    expect(r2!.triggers).toEqual([{ point: 'rest', where: { spot: 'home' } }])
    // 沒有人補：報告自己的鍵不變（沒有多出空陣列）
    const [r3] = g.commit(draft([], 'toy.plain'))
    expect(r3).not.toHaveProperty('texts')
    expect(r3).not.toHaveProperty('triggers')
  })

  it('壞格式（slot 不是字串、ref 空、point 空、where 不是物件、不是陣列）整份不收；訊息點名是哪個掛點的哪個功能；狀態不變', () => {
    const g = make()
    const before = JSON.stringify(g.state)
    for (const [action, re] of [
      ['toy.bad_text', /texts\[0\]/], ['toy.bad_ref', /texts\[0\]/], ['toy.bad_point', /triggers\[0\] 要有 point/], ['toy.bad_where', /where 要是物件/], ['toy.not_array', /texts 要是陣列/],
    ] as const) {
      let err: unknown
      try { g.commit(draft([{ op: 'flag', key: 'sneaky', value: true }], action)) } catch (e) { err = e }
      expect(err, action).toBeInstanceOf(ChangeError)
      expect((err as Error).message, action).toMatch(/report\.before（toy_agenda）/)
      expect((err as Error).message, action).toMatch(re)
      expect(JSON.stringify(g.state), action).toBe(before)
    }
  })

  it('agendaProblems 是純函式：沒有或空陣列沒事', () => {
    expect(agendaProblems(undefined, undefined)).toEqual([])
    expect(agendaProblems([], [])).toEqual([])
    expect(agendaProblems([{ slot: 'a', ref: 'b' }], [{ point: 'p' }, { point: 'q', where: {} }])).toEqual([])
    expect(agendaProblems(null, undefined)).toEqual(['texts 要是陣列'])
  })
})

// ===================================================================================================================
describe('第 8 項（核心）：restDone 帶 spot 給 rest.done 的處理函式（只有睡覺帶）', () => {
  it('帶了就交給處理函式；沒帶的（喘口氣、階段之間）payload 裡沒有 spot 這個鍵；空字串、不是字串丟錯', () => {
    const seen: Array<{ kind: string; keys: string[]; spot?: string }> = []
    const { game } = makeGame({ features: [{ id: 'spy', install: (k) => k.hooks.on('rest.done', 'spy', (p) => { seen.push({ kind: p.kind, keys: Object.keys(p).sort(), ...(p.spot !== undefined ? { spot: p.spot } : {}) }) }) }] })
    restDone(game.k, game.state, 'sleep', 'wild')
    restDone(game.k, game.state, 'breath')
    restDone(game.k, game.state, 'stage')
    expect(seen).toEqual([{ kind: 'sleep', keys: ['kind', 'spot', 'state'], spot: 'wild' }, { kind: 'breath', keys: ['kind', 'state'] }, { kind: 'stage', keys: ['kind', 'state'] }])
    expect(() => restDone(game.k, game.state, 'sleep', '')).toThrow(/spot/)
    expect(() => restDone(game.k, game.state, 'sleep', 5 as never)).toThrow(/spot/)
  })
})

// ===================================================================================================================
describe('第 9 項：戰鬥中、等著三選一時放行 commit:text.fill（system 的 text.fill 不能動數字）', () => {
  const FIGHTING = '正在戰鬥，先把這一場打完。'
  const WAITING = '先在戰敗的三個選擇裡選一個：接受結果、重來這場戰鬥，或回到這個階段開始時。'

  // 玩具的文字槽：資料放在 ext.toy_say.<ref>.line
  const toySay: Feature = {
    id: 'toy_say',
    install(k) {
      k.texts.define({
        id: 'toy_say', owner: 'toy_say', describe: '重寫一句話。', limits: { line: { max: 12 } },
        input: (s, ref) => (s.ext.toy_say && (s.ext.toy_say as Record<string, unknown>)[ref] !== undefined ? { context: {}, names: [] } : null),
        apply: (s, ref, out) => [{ op: 'ext', key: 'toy_say', value: { ...(s.ext.toy_say as Record<string, unknown>), [ref]: out.line as string } }],
      })
    },
  }
  const setup = (battle: 'encounter' | 'hopeless', seed = 2) => makeBattleGame({ battle, seed, features: [TEST_COMBAT, toySay], fake: true, patch: { ext: { toy_say: { a: '原本的字' } } } })

  it('戰鬥進行中：commit:text.fill 放行，別的照舊有原因；AI 補的字寫得回去，戰鬥狀態逐位元組不變、報告多一份 text.fill', async () => {
    const { game } = setup('encounter')
    expect(game.battle).not.toBeNull()
    expect(game.blockOf('commit:text.fill')).toBeNull()
    for (const no of ['commit:toy.note', 'commit:grid.move', 'chain:free_action']) expect(game.blockOf(no), no).toBe(FIGHTING)
    const battle = JSON.stringify(game.state.battle)
    const reports = game.state.reports.length
    await game.fillTexts('toy_say', ['a'])
    expect((game.state.ext.toy_say as Record<string, string>).a).not.toBe('原本的字')
    expect(JSON.stringify(game.state.battle)).toBe(battle)
    expect(game.state.reports.length).toBe(reports + 1)
    expect(game.state.reports.at(-1)!.action).toBe(TEXT_FILL_ACTION)
  })

  it('等著三選一：commit:text.fill 放行，重來與接受結果的規則照舊；字寫回之後仍在等著選', async () => {
    const { game } = setup('hopeless')
    playOut(game)
    await game.finishBattle()
    expect(game.pendingDefeat).not.toBeNull()
    expect(game.blockOf('commit:text.fill')).toBeNull()
    for (const no of ['commit:toy.note', 'chain:free_action', 'battle.start']) expect(game.blockOf(no), no).toBe(WAITING)
    expect(game.blockOf('battle.retry')).toBeNull()
    const snapshot = game.pendingDefeat!.snapshot
    await game.fillTexts('toy_say', ['a'])
    expect((game.state.ext.toy_say as Record<string, string>).a).not.toBe('原本的字')
    expect(game.state.reports.at(-1)!.action).toBe(TEXT_FILL_ACTION)
    expect(game.pendingDefeat?.snapshot).toBe(snapshot)
  })

  it('核心登記的兩筆活動的白名單就是這樣寫的', () => {
    const { game } = setup('encounter')
    expect(game.k.activity.get('battle')!.allow).toContain('commit:text.fill')
    expect(game.k.activity.get('defeat')!.allow).toEqual(['commit:text.fill'])
    // 開一場新的戰鬥、走地圖這類不因此放行
    expect(game.blockOf('battle.start')).toBe(null) // battle.start 本來就是戰鬥的前綴
    expect(BATTLE_SETUPS.encounter().mode).toBe('meat')
  })
})

// ===================================================================================================================
describe('第 10 項：IntentDef.askWithoutText、判讀收重複值（先去重）', () => {
  const toy: Feature = {
    id: 'toy_intent',
    install(k) {
      const fields = () => ({ tag: { name: '標籤', from: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], min: 1, max: 2 } })
      k.intents.define({ id: 'ask_none', owner: 'toy_intent', describe: '沒有字也要問。', fields, fallback: () => ({ tag: ['a'] }), askWithoutText: true })
      k.intents.define({ id: 'ask_text', owner: 'toy_intent', describe: '要有字才問。', fields, fallback: () => ({ tag: ['a'] }) })
    },
  }
  const make = (ai: Record<string, unknown> = {}) => {
    const fake = new FakeProvider({ byTask: { intent: [{ json: { picks: { tag: ['b'] } } }, { json: { picks: { tag: ['b'] } } }] } })
    const { game } = makeGame({ features: [toy], fake, ai: { ai: 1, ...ai } })
    return { game, fake }
  }

  it('askWithoutText：玩家沒寫字（空、只有空白）也發請求，請求裡寫那一句；沒寫旗標的照舊直接走退路', async () => {
    const { game, fake } = make()
    expect(await game.readIntent('ask_none', '')).toEqual({ picks: { tag: ['b'] }, source: 'ai' })
    expect(sectionOf(fake.requestsFor('intent')[0]!, 'request')).toBe(NO_TEXT_LINE)
    expect(NO_TEXT_LINE).toBe('（玩家沒有寫字：照現況挑最合理的）')
    expect(await game.readIntent('ask_none', '   \n ')).toEqual({ picks: { tag: ['b'] }, source: 'ai' })
    expect(sectionOf(fake.requestsFor('intent')[1]!, 'request')).toBe(NO_TEXT_LINE)
    const before = fake.requests.length
    expect(await game.readIntent('ask_text', '')).toEqual({ picks: { tag: ['a'] }, source: 'fallback' })
    expect(fake.requests.length).toBe(before)
  })

  it('有寫字時照舊原樣放進 <request>；AI 關著或這個判讀被關掉時 askWithoutText 也走退路、不發請求', async () => {
    const { game, fake } = make()
    await game.readIntent('ask_none', '  今晚要熱鬧  ')
    expect(sectionOf(fake.requestsFor('intent')[0]!, 'request')).toBe('  今晚要熱鬧  ')
    const off = make({ ai: 0 })
    expect((await off.game.readIntent('ask_none', '')).source).toBe('fallback')
    const some = make({ intents: { ask_none: false } })
    expect((await some.game.readIntent('ask_none', '')).source).toBe('fallback')
    expect(off.fake.requests).toHaveLength(0)
    expect(some.fake.requests).toHaveLength(0)
  })

  it('checkIntentPicks：重複的值先去重（保留第一次出現的順序）再比數量與清單；去重之後仍不合格才算錯', () => {
    const f = { tag: { name: '標籤', from: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], min: 1, max: 2 } }
    expect(checkIntentPicks(f, { tag: ['b', 'a', 'b', 'a'] })).toEqual({ picks: { tag: ['b', 'a'] }, problems: [] })
    expect(checkIntentPicks(f, { tag: ['a', 'a', 'a'] })).toEqual({ picks: { tag: ['a'] }, problems: [] })
    expect(checkIntentPicks(f, { tag: ['a', 'b', 'c', 'a'] }).problems.join()).toContain('要挑 1～2 個，拿到 3 個')
    expect(checkIntentPicks(f, { tag: ['zz', 'zz'] }).problems.join()).toContain('不在清單裡')
    expect(checkIntentPicks({ tag: { ...f.tag, min: 2 } }, { tag: ['a', 'a'] }).problems.join()).toContain('拿到 1 個')
  })
})

// ===================================================================================================================
describe('第 11 項：TextLimit.lines 最少可以是 0；limits 可以是照狀態算的函式（limitsOf）', () => {
  it('lines: [0, 3]：交空陣列算過；每一句各自不能是空字串、超過 3 句不過', () => {
    const lim = { c: { max: 5, lines: [0, 3] as [number, number] } }
    expect(checkTextOut(lim, { c: [] })).toEqual({ out: { c: [] }, problems: [] })
    expect(checkTextOut(lim, { c: ['好'] }).problems).toEqual([])
    expect(checkTextOut(lim, { c: ['好', ''] }).problems.join()).toContain('c[1]：不能是空的')
    expect(checkTextOut(lim, { c: ['1', '2', '3', '4'] }).problems.join()).toContain('要 0～3 句')
    expect(checkTextOut(lim, {}).problems.join()).toContain('少了這一欄') // 沒交這一欄和交空陣列不一樣
    expect(checkTextOut({ c: { max: 5, lines: [0, 0] as [number, number] } }, { c: [] }).problems).toEqual([])
  })

  const flagged = (s: { flags: Record<string, unknown> }): number => (typeof s.flags.n === 'number' ? s.flags.n : 1)
  const toy = (limits: unknown, onApply?: () => Change[]): Feature => ({
    id: 'toy_limits',
    install(k) {
      k.texts.define({
        id: 'toy_goal', owner: 'toy_limits', describe: '寫幾句。', limits: limits as never,
        input: (s, ref) => (ref === 'a' ? { context: { n: flagged(s) }, names: [] } : null),
        apply: () => onApply?.() ?? [{ op: 'flag', key: 'wrote', value: 'x' } as unknown as Change].filter(() => false),
      })
    },
  })

  it('函式型的 limits：隨狀態變；limitsOf 取現在的限制；登記時只驗它是函式', () => {
    const f = toy((s: { flags: Record<string, unknown> }) => ({ goals: { max: 10, lines: [flagged(s), flagged(s)] as [number, number] } }))
    const { game } = makeGame({ features: [f] })
    const def = game.k.texts.get('toy_goal')!
    expect(limitsOf(def, game.state, 'a')).toEqual({ goals: { max: 10, lines: [1, 1] } })
    game.state.flags.n = 3
    expect(limitsOf(def, game.state, 'a')).toEqual({ goals: { max: 10, lines: [3, 3] } })
    // 物件型的就是它自己
    expect(limitsOf({ id: 'x', limits: { t: { max: 4 } } }, game.state, 'a')).toEqual({ t: { max: 4 } })
    expect(() => makeGame({ features: [toy(() => ({}))] })).not.toThrow() // 函式回壞格式在登記時不管
  })

  it('函式丟錯或回壞格式：limitsOf 丟錯（點名文字槽）；外殼把這一格當現在寫不了：不發請求，探針記 text.skip（bad_limits）', async () => {
    for (const [name, bad] of [['丟錯', () => { throw new Error('壞了') }], ['空物件', () => ({})], ['max 不是正整數', () => ({ t: { max: 0 } })], ['lines 反了', () => ({ t: { max: 4, lines: [3, 1] } })], ['不是物件', () => 5]] as const) {
      const fake = new FakeProvider()
      const { game } = makeGame({ features: [toy(bad)], fake, ai: { ai: 1 } })
      expect(() => limitsOf(game.k.texts.get('toy_goal')!, game.state, 'a'), name).toThrow(/toy_goal/)
      game.k.probe.start()
      await game.fillTexts('toy_goal', ['a'])
      const skips = game.k.probe.stop().filter((e) => e.type === 'text.skip').map((e) => e.data)
      expect(skips, name).toMatchObject([{ slot: 'toy_goal', ref: 'a', reason: 'bad_limits' }])
      expect(fake.requestsFor('text'), name).toHaveLength(0)
    }
  })

  it('請求裡的 limits 是這一次算出來的；句數不等於函式要求的整批不收', async () => {
    const { game, fake } = (() => {
      const f = toy((s: { flags: Record<string, unknown> }) => ({ goals: { max: 10, lines: [flagged(s), flagged(s)] as [number, number] } }), () => [])
      const fp = new FakeProvider({ byTask: { text: [{ json: { goals: ['一', '二'] } }, { json: { goals: ['一', '二'] } }] } })
      const t = makeGame({ features: [f], fake: fp, ai: { ai: 1 } })
      return { game: t.game, fake: fp }
    })()
    game.state.flags.n = 3 // 這一次要 3 句，AI 交 2 句：不過、重試還是 2 句 → 走退路，不寫回
    game.k.probe.start()
    await game.fillTexts('toy_goal', ['a'])
    const events = game.k.probe.stop()
    expect(sentLimits(fake.requestsFor('text')[0]!)).toEqual({ goals: { max: 10, lines: [3, 3] } })
    expect(events.filter((e) => e.type === 'text.fill')).toHaveLength(0)
    expect(sectionOf(fake.requestsFor('text')[1]!, 'previous_error')).toMatch(/goals：要 3 句，拿到 2 句/)
  })
})

// ===================================================================================================================
describe('第 12 項：apply 回空陣列時外殼不提交 text.fill（不提交空報告、不推進流水號）', () => {
  const toy: Feature = {
    id: 'toy_empty',
    install(k) {
      k.texts.define({ id: 'toy_none', owner: 'toy_empty', describe: '沒有東西要寫。', limits: { t: { max: 10 } }, input: () => ({ context: {}, names: [] }), apply: () => [] })
    },
  }

  it('apply 回 []：reports 與 seq.report 都不變、探針記 text.drop（reason: empty）；AI 的請求照樣發了', async () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ features: [toy], fake, ai: { ai: 1 } })
    const reports = game.state.reports.length
    const seq = game.state.seq.report
    const before = JSON.stringify(game.state)
    game.k.probe.start()
    await game.fillTexts('toy_none', ['x'])
    const drops = game.k.probe.stop().filter((e) => e.type === 'text.drop').map((e) => e.data)
    expect(fake.requestsFor('text')).toHaveLength(1)
    expect(drops).toMatchObject([{ slot: 'toy_none', ref: 'x', reason: 'empty' }])
    expect(game.state.reports.length).toBe(reports)
    expect(game.state.seq.report).toBe(seq)
    expect(JSON.stringify(game.state)).toBe(before)
  })
})

// ===================================================================================================================
describe('第 13 項：狀況 busy 帶 by（哪個功能放的）與 note（給玩家看的「在忙什麼」）；busyBy', () => {
  const make = () => makeGame({ actors: [makeActor({ id: 'npc_x', name: '小乙', role: 'npc' })] }).game
  const now = (g: ReturnType<typeof make>): number => toMinutes(g.state.time)
  const put = (g: ReturnType<typeof make>, extra: Record<string, unknown>) => g.commit(draft([{ op: 'actor.condition', id: 'npc_x', condition: 'busy', ...extra } as Change]))

  it('actor.condition 寫得進 by、note；舊的沒有這兩個欄位的 busy 照舊有效（busyBy 回 {}）', () => {
    const g = make()
    expect(busyBy(g.state, 'npc_x', now(g))).toBeNull()
    put(g, { by: 'channel', note: '頻道的製作' })
    expect(g.state.actors.npc_x!.conditions).toEqual([{ id: 'busy', by: 'channel', note: '頻道的製作' }])
    expect(busyBy(g.state, 'npc_x', now(g))).toEqual({ by: 'channel', note: '頻道的製作' })
    put(g, {}) // 舊寫法：換成沒有 by、note 的
    expect(g.state.actors.npc_x!.conditions).toEqual([{ id: 'busy' }])
    expect(busyBy(g.state, 'npc_x', now(g))).toEqual({})
    put(g, { remove: true })
    expect(busyBy(g.state, 'npc_x', now(g))).toBeNull()
  })

  it('壞值整筆不收：by 不是非空字串、note 空的、超過 40 字、不是字串；狀態不變', () => {
    const g = make()
    const before = JSON.stringify(g.state)
    const bad: Array<Record<string, unknown>> = [{ by: '' }, { by: 5 }, { note: '' }, { note: 7 }, { note: '長'.repeat(BUSY_NOTE_MAX + 1) }, { by: 'home', note: null }]
    for (const extra of bad) {
      expect(() => put(g, extra), JSON.stringify(extra)).toThrow(ChangeError)
      expect(JSON.stringify(g.state)).toBe(before)
    }
    put(g, { by: 'home', note: '長'.repeat(BUSY_NOTE_MAX) }) // 剛好 40 字收
    expect(busyBy(g.state, 'npc_x', now(g))!.note).toHaveLength(BUSY_NOTE_MAX)
  })

  it('存讀之後留得住 by、note、until', () => {
    const g = make()
    put(g, { by: 'away', note: '派去收帳', until: now(g) + 600 })
    expect(g.load(g.save('manual', 'busy'))).toBeFalsy()
    expect(g.state.actors.npc_x!.conditions).toEqual([{ id: 'busy', until: now(g) + 600, by: 'away', note: '派去收帳' }])
    expect(busyBy(g.state, 'npc_x', now(g))).toEqual({ by: 'away', note: '派去收帳' })
  })

  it('busyBy 認得過期（until 到了就是沒有）；沒有這個人、原型上的名字都是 null；時間可以給總分鐘數或 GameTime', () => {
    const g = make()
    const t0 = now(g)
    put(g, { by: 'channel', note: '頻道的交接', until: t0 + 100 })
    expect(busyBy(g.state, 'npc_x', t0 + 99)).toEqual({ by: 'channel', note: '頻道的交接' })
    expect(busyBy(g.state, 'npc_x', t0 + 100)).toBeNull()
    expect(busyBy(g.state, 'npc_x', g.state.time)).toEqual({ by: 'channel', note: '頻道的交接' })
    expect(busyBy(g.state, 'npc_nobody', t0)).toBeNull()
    expect(busyBy(g.state, 'constructor', t0)).toBeNull()
    expect(busyBy(g.state, '__proto__', t0)).toBeNull()
    // 別的狀況不是 busy
    g.commit(draft([{ op: 'actor.condition', id: 'npc_x', condition: 'injured' } as Change]))
    put(g, { remove: true })
    expect(busyBy(g.state, 'npc_x', t0)).toBeNull()
  })
})

// ===================================================================================================================
describe('B045：清單以外的角色，被可以出現的名字完整蓋住的才算沒事', () => {
  const lim = { t: { max: 40 } }
  const check = (text: string, names: string[], roster: string[]) => checkTextOut(lim, { t: text }, { names, roster }).problems

  it('蓋住的出現不算（可以出現「安娜貝爾」時裡面的「安娜」）；沒蓋住的出現照擋（可以出現「安娜」時的「安娜貝爾」「小安娜」）', () => {
    expect(check('安娜貝爾來了', ['安娜貝爾'], ['安娜', '安娜貝爾'])).toEqual([])
    expect(check('安娜貝爾來了', ['安娜'], ['安娜', '安娜貝爾'])).toHaveLength(1)
    expect(check('小安娜來了', ['安娜'], ['安娜', '小安娜'])).toHaveLength(1)
    // 同一段文字裡兩種都有：只要有一次沒被蓋住就擋
    expect(check('安娜貝爾和安娜來了', ['安娜貝爾'], ['安娜', '安娜貝爾']).join()).toContain('「安娜」')
    expect(check('安娜貝爾和安娜貝爾來了', ['安娜貝爾'], ['安娜', '安娜貝爾'])).toEqual([])
  })

  it('跨過兩個可以出現的名字的陌生名字不算被蓋住；一個字的名字照舊不比；沒給 roster 或 names 不檢查', () => {
    expect(check('甲乙丙丁', ['甲乙', '丙丁'], ['乙丙'])).toHaveLength(1)
    expect(check('凱來了', [], ['凱'])).toEqual([])
    expect(checkTextOut(lim, { t: '阿凱來了' }).problems).toEqual([])
    // 重疊的出現也找得到：「安安安貝」裡的「安安」有兩次，第二次被「安安貝」蓋住，第一次沒有
    expect(check('安安貝', ['安安貝'], ['安安'])).toEqual([])
    expect(check('安安安貝', ['安安貝'], ['安安'])).toHaveLength(1)
    expect(check('安安貝', ['安安'], ['安安', '安安貝'])).toHaveLength(1)
  })
})

// ===================================================================================================================
describe('B050：多的欄位只認自己的鍵（Object.hasOwn）：原型上的名字、JSON.parse 的自有鍵 __proto__ 都擋', () => {
  it('文字槽：constructor、toString、__proto__ 整份不收；少交的欄不會被原型上的同名值騙過去', () => {
    for (const raw of ['{"t":"好","constructor":5}', '{"t":"好","toString":1}', '{"t":"好","__proto__":{"a":1}}', '{"t":"好","hasOwnProperty":"x"}']) {
      const r = checkTextOut({ t: { max: 4 } }, JSON.parse(raw))
      expect(r.problems.length, raw).toBeGreaterThan(0)
      expect(r.out, raw).toEqual({})
    }
    // limits 裡真的有叫 constructor 的欄時，沒交它算「少了這一欄」，不是讀到原型上的函式
    const r = checkTextOut({ constructor: { max: 4 } } as never, JSON.parse('{}'))
    expect(r.problems.join()).toContain('少了這一欄')
  })

  it('判讀：同上；欄叫 toString 而沒交時是空陣列', () => {
    const f = { a: { name: 'a', from: [{ id: 'x', name: 'x' }], min: 0, max: 1 } }
    for (const raw of ['{"a":["x"],"toString":["y"]}', '{"a":["x"],"__proto__":["x"]}', '{"a":["x"],"constructor":["x"]}']) {
      const r = checkIntentPicks(f, JSON.parse(raw))
      expect(r.problems.length, raw).toBeGreaterThan(0)
      expect(r.picks, raw).toEqual({})
    }
    expect(checkIntentPicks({ toString: f.a }, JSON.parse('{}'))).toEqual({ picks: { toString: [] }, problems: [] })
  })
})
