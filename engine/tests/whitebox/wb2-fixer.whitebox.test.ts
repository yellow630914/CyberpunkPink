// 白箱第 2 批（W2-F）：features/fixer 的錯誤路徑與退路（變更的格式、營業時間的字、待處理清單、AI 接縫的退路）。
// 不變式 4012：見 dev/work/whitebox-2.md 的表（總指揮編號後改成正式號碼）。
// 範圍：dev/work/whitebox-plan.md 第 2 批；起點 dev/reports/whitebox/coverage-0.md（fixer 分支 89.5%；ai 58.5%、pending 64.3%、shop 69.4%、index 76.0%）。
// 規格：FIXER（中間人、踩點、召集、入帳）；LIFE 1.1、SITES 16.6「營業時間」（0in⑤、0jn）；UI 3.3（待處理清單）；AI_TASKS 3.17、4.3、PROMPTS 3.2（commission_pitch、commission_gen）；
//       GAME_DESIGN 第 3 節第 3、13 條（提交是原子的、格式錯誤擋下）。

import { describe, expect, it } from 'vitest'
import type { Change, GameState, Kernel, Report } from '../../src'
import { DEFAULT_TIME_RULES } from '../../src'
import type { Game } from '../../src/shell/game'
import { accept, board, jobsOf } from '../../src/features/fixer'
import { genRowOf } from '../../src/features/fixer/ai'
import { GEN_FORM, PITCH_SLOT } from '../../src/features/fixer/model'
import { pendingAnswer } from '../../src/features/fixer/pending'
import { presenceHoursText, shopClosedReason, shopHoursText } from '../../src/features/fixer/shop'
import { FIXER, STRONG_PC, makeRunner, makeWorldGame, stateHash } from '../../src/testkit'
import { arrive } from '../../src/features/world'

type Rec = Record<string, unknown>

function world(): Game {
  const g = makeWorldGame({ seed: 6, pc: STRONG_PC, actors: [makeRunner()], patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } } }).game
  g.commit(arrive(g.k, g.state, 'tw_market', 'E1'))
  return g
}
/** 接下桌上第一件，回傳那一件的 id。 */
function taken(g: Game): string {
  const row = board(g.k, g.state, FIXER).offers[0]!
  g.commit(accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
  return jobsOf(g.state)[0]!.id
}
const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } as never)

// ===================================================================================================================

describe('W2-F1 中間人的變更：格式錯誤整份報告不套、狀態不動（GAME_DESIGN 3 第 3、13 條；FIXER 的手上委託）', () => {
  const g = world()
  const id = taken(g)
  const job = jobsOf(g.state)[0]!
  const unknown = job.unknowns[0]?.id ?? 'u_x'
  const cases: Array<[string, Rec, RegExp]> = [
    ['fixer.take 少欄位', { op: 'fixer.take', job: { id: 'x' } }, /job 要是一件手上的委託/],
    ['fixer.take 同一件再接一次', { op: 'fixer.take', job: { ...job, seq: undefined } }, new RegExp(`手上已經有 ${id}`)],
    ['fixer.status 不是 done／failed', { op: 'fixer.status', id, status: 'retreat' }, /status 只能是 done 或 failed/],
    ['fixer.status 手上沒有', { op: 'fixer.status', id: 'nope', status: 'done' }, /手上沒有 nope/],
    ['fixer.depart 手上沒有', { op: 'fixer.depart', id: 'nope' }, /手上沒有 nope/],
    ['fixer.drop 手上沒有', { op: 'fixer.drop', id: 'nope' }, /手上沒有 nope/],
    ['fixer.table 每一欄都壞', { op: 'fixer.table', fixer: '', day: -1, offer: '', patch: 'x' }, /fixer 要是中間人的 id[\s\S]*day 要是日子[\s\S]*offer 要是委託的 id[\s\S]*patch 要是物件/],
    ['fixer.table patch 的值壞', { op: 'fixer.table', fixer: FIXER, day: 3, offer: 'o', patch: { haggle: 'great', reward: -1, banned: false } }, /patch\.haggle 只能是[\s\S]*patch\.reward 要是 0 以上[\s\S]*patch\.banned 要是 true/],
    ['fixer.scout 手上沒有', { op: 'fixer.scout', job: 'nope', entry: {} }, /手上沒有 nope/],
    ['fixer.scout 次數跳號', { op: 'fixer.scout', job: id, entry: { n: 5 } }, /entry\.n 要是下一次踩點（第 1 次）/],
    ['fixer.scout 手段不在清單', { op: 'fixer.scout', job: id, entry: { n: 1, method: 'magic' } }, /entry\.method 要是踩點的手段/],
    ['fixer.reveal ids 不是這件的', { op: 'fixer.reveal', job: id, ids: ['u_nope'] }, /ids 要是這件委託的未知的 id/],
    ['fixer.reveal cat 不在清單', { op: 'fixer.reveal', job: id, cat: 'weather' }, /cat 只能是/],
    ['fixer.reveal count 超過 20', { op: 'fixer.reveal', job: id, count: 21 }, /count 要是 1～20/],
    ['fixer.reveal 手上沒有', { op: 'fixer.reveal', job: 'nope' }, /手上沒有 nope/],
    ['fixer.hire 面不在清單', { op: 'fixer.hire', job: id, face: 'sky', entry: {} }, /face 只能是/],
    ['fixer.hire entry 壞', { op: 'fixer.hire', job: id, face: 'meat', entry: { actor: 'a' } }, /entry 要是 \{ actor, way, cost \}/],
    ['fixer.unhire 沒請這個人', { op: 'fixer.unhire', job: id, actor: 'nobody' }, /這件委託沒有請 nobody/],
    ['fixer.unhire 手上沒有', { op: 'fixer.unhire', job: 'nope', actor: 'a' }, /手上沒有 nope/],
    ['fixer.bond_fail actor 空白', { op: 'fixer.bond_fail', job: id, actor: '' }, /actor 要是角色的 id/],
    ['fixer.bond_fail 手上沒有', { op: 'fixer.bond_fail', job: 'nope', actor: 'a' }, /手上沒有 nope/],
    ['fixer.pend outcome 不在清單', { op: 'fixer.pend', entry: { job: id, outcome: 'won' } }, /entry 要是 \{ job, outcome/],
    ['fixer.settle job 空白', { op: 'fixer.settle', job: '' }, /job 要是委託的 id/],
  ]
  for (const [name, change, re] of cases) {
    it(`${name} → 擋下，狀態不動`, () => {
      const before = stateHash(g.state)
      expect(() => commit(g, [change as Change])).toThrow(re)
      expect(stateHash(g.state)).toBe(before)
    })
  }
  it('fixer.scout 揭的不是這件的未知、或已經揭過的：擋下', () => {
    expect(() => commit(g, [{ op: 'fixer.scout', job: id, entry: { n: 1, method: 'stakeout', degree: 'success', revealed: ['u_nope'] } } as never])).toThrow(/entry\.(method|revealed)/)
    expect(unknown).toBeTruthy()
  })
})

describe('W2-F2 效果 scout_reveal 的格式與退路（FIXER 第 2 節；EVENTS 2.4）', () => {
  const ctx = (g: Game) => ({ state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin', content: g.k.content }) as never
  it('job 不是字、cat 不在清單、count 0：格式錯誤', () => {
    const g = world()
    const errs = g.k.effects.resolve([{ kind: 'scout_reveal', job: 3, cat: 'x', count: 0 }] as never, ctx(g)).errors.join('\n')
    expect(errs).toMatch(/job 要是手上委託的 id/)
    expect(errs).toMatch(/cat 只能是/)
    expect(errs).toMatch(/count 要是 1～20/)
  })
  it('手上沒有委託：什麼都不做、不擋整個選項（v0.1.7 F8）；指名的那件不在手上：「手上沒有進行中的…」', () => {
    const g = world()
    expect(g.k.effects.resolve([{ kind: 'scout_reveal' }] as never, ctx(g))).toMatchObject({ errors: [], changes: [], lines: [] })
    expect(g.k.effects.resolve([{ kind: 'scout_reveal', job: 'nope' }] as never, ctx(g)).errors.join('')).toMatch(/手上沒有進行中的 nope/)
  })
  it('手上有一件：揭開一項，句子寫揭開了哪一項；全揭完了寫「沒有可以揭開的東西了」', () => {
    const g = world()
    const id = taken(g)
    const n = jobsOf(g.state)[0]!.unknowns.length
    for (let i = 0; i < n; i++) {
      const r = g.k.effects.resolve([{ kind: 'scout_reveal' }] as never, ctx(g))
      expect(r.errors).toEqual([])
      expect(r.lines.join('')).toMatch(/踩點：揭開了/)
      commit(g, r.changes)
    }
    expect(jobsOf(g.state).find((j) => j.id === id)!.revealed).toHaveLength(n)
    expect(g.k.effects.resolve([{ kind: 'scout_reveal' }] as never, ctx(g)).lines.join('')).toMatch(/沒有可以揭開的東西了/)
  })
})

describe('W2-F3 中間人的店的營業時間（LIFE 1.1、SITES 16.6；0in⑤、0jn）', () => {
  /** 假的 kernel：一塊街區 b1，F1 是中間人 npc_f 的店。 */
  const fakeK = (facility: Rec, extra: { types?: Rec; haunts?: unknown } = {}): Pick<Kernel, 'content' | 'timeRules'> => {
    const blocks: Rec[] = [{ id: 'b0', facilities: { F1: { npc: 'someone' } } }, { id: 'b1', facilities: { F9: 'bad', F1: { npc: 'npc_f', ...facility } } }]
    const store: Record<string, Rec[]> = {
      block: blocks,
      facility_type: extra.types ? [extra.types] : [],
      npc: [{ id: 'npc_f', ...(extra.haunts !== undefined ? { haunts: extra.haunts } : {}) }],
    }
    return {
      timeRules: DEFAULT_TIME_RULES,
      content: {
        hasKind: (kind: string) => kind in store,
        get: (kind: string, id: string) => store[kind]?.find((e) => e.id === id),
        list: (kind: string) => store[kind] ?? [],
      },
    } as never
  }
  const fixer = { id: 'fx_f', name: '阿蓮', npc: 'npc_f', district: 'd', kinds: [] } as never
  const at = (hour: number, day = 3): GameState => ({ time: { day, hour, minute: 0 } }) as never

  it('營業時間只寫時段：沒開時「阿蓮雜貨現在沒有開。營業時間：19:00～15:00。」（跨午夜接成一段）；開著是 null', () => {
    const k = fakeK({ name: '阿蓮雜貨', open: { time: ['prime', 'late', 'dawn', 'morning', 'noon'] } })
    expect(shopClosedReason(k, at(16), fixer)).toBe('阿蓮雜貨現在沒有開。營業時間：19:00～15:00。')
    expect(shopClosedReason(k, at(20), fixer)).toBeNull()
    expect(shopHoursText(k, fixer)).toBe('19:00～15:00')
  })

  it('不連續的時段用「、」；只寫星期是「週六全天」；兩個都寫是「週五、週六的…」', () => {
    expect(shopHoursText(fakeK({ open: { time: ['dawn', 'noon'] } }), fixer)).toBe('03:00～07:00、11:00～15:00')
    const sat = fakeK({ open: { weekday: [5] } })
    expect(shopHoursText(sat, fixer)).toBe('週六全天')
    expect(shopClosedReason(sat, at(12, 1), fixer)).toMatch(/^阿蓮現在沒有開。營業時間：週六全天。$/)
    expect(shopHoursText(fakeK({ open: { weekday: [4, 5, 5, 9], time: ['prime'] } }), fixer)).toBe('週五、週六的19:00～23:00')
  })

  it('設施沒寫 open 就看種類的 hours；六段都有、空的、七天都有是「全天」；沒寫營業時間、查不到店是 null', () => {
    const typed = fakeK({ type: 'ft_bar' }, { types: { id: 'ft_bar', hours: { time: ['prime', 'late'] } } })
    expect(shopHoursText(typed, fixer)).toBe('19:00～03:00')
    expect(shopHoursText(fakeK({ open: { time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'], weekday: [0, 1, 2, 3, 4, 5, 6] } }), fixer)).toBe('全天')
    expect(shopHoursText(fakeK({}), fixer)).toBeNull()
    expect(shopClosedReason(fakeK({}), at(4), fixer)).toBeNull()
    expect(shopHoursText(fakeK({ open: {} }), { ...(fixer as object), npc: 'npc_other' } as never)).toBeNull()
  })

  it('fixer.block 寫了只看那一塊：那一塊沒有她的店就是 null', () => {
    const k = fakeK({ open: { time: ['prime'] } })
    expect(shopHoursText(k, { ...(fixer as object), block: 'b0' } as never)).toBeNull()
    expect(shopHoursText(k, { ...(fixer as object), block: 'b1' } as never)).toBe('19:00～23:00')
  })

  it('本人平常在店裡的時段（presenceHoursText）：合起出沒表這一間的幾列；有一列沒寫時段（全天）、沒有對上的列、沒有出沒表都是 null', () => {
    const rows = [{ block: 'b1', facility: 'F1', time: ['dawn', 'morning', 'noon'] }, { block: 'b1', facility: 'F1', time: ['prime'] }, { block: 'b0', facility: 'F1', time: ['late'] }]
    expect(presenceHoursText(fakeK({}, { haunts: rows }), fixer)).toBe('03:00～15:00、19:00～23:00')
    expect(presenceHoursText(fakeK({}, { haunts: [...rows, { block: 'b1', facility: 'F1' }] }), fixer)).toBeNull()
    expect(presenceHoursText(fakeK({}, { haunts: [{ block: 'b0', facility: 'F1', time: ['late'] }] }), fixer)).toBeNull()
    expect(presenceHoursText(fakeK({}), fixer)).toBeNull()
    // 同一段時間也可能在別處的不算（v016-S6）；每一段都可能在別處是 null
    const mara = [{ block: 'b1', facility: 'F1', time: ['morning', 'noon'] }, { block: 'b0', facility: 'F8', time: ['morning', 'noon'] }]
    expect(presenceHoursText(fakeK({}, { haunts: [...mara, { block: 'b1', facility: 'F1', time: ['prime'] }] }), fixer)).toBe('19:00～23:00')
    expect(presenceHoursText(fakeK({}, { haunts: mara }), fixer)).toBeNull()
  })
})

describe('W2-F4 待處理清單（UI 3.3；fixer 回答 pending.list）', () => {
  it('撤退等著的那一件：fixer:end:<委託>、標題帶委託名、who 是中間人；不擋路', () => {
    const g = world()
    const id = taken(g)
    commit(g, [{ op: 'fixer.pend', entry: { job: id, outcome: 'retreat' } } as Change])
    const title = jobsOf(g.state)[0]!.title
    expect(pendingAnswer(g.k, g.state)).toEqual([{ id: `fixer:end:${id}`, kind: 'commission', title: `${title}：等著入帳`, blocking: false, due: null, ref: id, who: FIXER }])
  })

  it('委託已經不在手上：標題退回「一件委託等著入帳」、沒有 who；指名的委託過期不列、沒過期的列期限與原因', () => {
    const g = world()
    const offer = board(g.k, g.state, FIXER).offers[0]!.offer
    const now = (g.state.time.day - 1) * 1440 + g.state.time.hour * 60
    const s = { ...g.state, ext: { ...g.state.ext, fixer: { seq: 0, jobs: [], table: {}, pending: [{ job: 'gone_job', outcome: 'retreat' }], pushed: [{ fixer: FIXER, offer, until: now + 60, why: '她說只信你。' }, { fixer: 'fx_nobody', offer, until: now }] } } } as GameState
    expect(pendingAnswer(g.k, s)).toEqual([
      { id: 'fixer:end:gone_job', kind: 'commission', title: '一件委託等著入帳', blocking: false, due: null, ref: 'gone_job' },
      { id: `fixer:pushed:${FIXER}:${offer.id}`, kind: 'commission', title: '市場的中間人指名找你', body: '她說只信你。', blocking: false, due: now + 60, ref: offer.id, who: FIXER },
    ])
  })
})

describe('W2-F5 AI 接縫的退路（AI_TASKS 3.17、4.3；PROMPTS 3.2）：AI 關著、ctx 壞掉、委託不在都不丟錯', () => {
  it('commission_gen：ctx 不對、查不到中間人、桌上沒有這件 → genRowOf 是 undefined、input 是 null、各階段的列數退回 1', () => {
    const g = world()
    const form = g.k.forms.get(GEN_FORM)!
    for (const ctx of [null, { fixer: FIXER }, { fixer: 'fx_nobody', offer: 'x' }, { fixer: FIXER, offer: 'nope' }]) {
      expect(genRowOf(g.k, g.state, ctx)).toBeUndefined()
      expect(form.input(g.state, ctx as never)).toBeNull()
      expect((form.fields(g.state, ctx as never) as Rec & { stages: { min: number } }).stages.min).toBe(1)
    }
    expect(form.fallback(g.state, null as never)).toBeNull()
  })

  it('commission_gen：桌上有的那一件，input 帶骨架（階段數、未知幾項不帶內容）與模板', () => {
    const g = world()
    const row = board(g.k, g.state, FIXER).offers[0]!
    const input = g.k.forms.get(GEN_FORM)!.input(g.state, { fixer: FIXER, offer: row.id } as never) as { sections: Array<[string, string]> }
    const skeleton = JSON.parse(input.sections.find(([k]) => k === 'skeleton')![1]) as Rec
    expect(skeleton.階段數).toBe(row.offer.commission.stages.length)
    expect(skeleton.未知幾項).toBe(row.offer.unknowns.length)
    expect(input.sections.find(([k]) => k === 'template')![1]).toContain(`標題：${row.offer.title}`)
  })

  it('commission_pitch 的 context：不是接案的報告、沒有 fixer.take、那一件已經放棄（不在手上）都是 null', () => {
    const g = world()
    const slot = g.k.texts.get(PITCH_SLOT)!
    // reportProse：input 找 state.reports 裡那一份、交給 context；context 是 null 時 input 也是 null（外殼記 skip）
    const ctxOf = (report: Rec): unknown => {
      const s = { ...g.state, reports: [...g.state.reports, { id: 'r_wb', timeline: [], ...report }] } as unknown as GameState
      return (slot.input(s, 'r_wb' as never) as { context?: unknown } | null)?.context ?? null
    }
    expect(ctxOf({ action: 'fixer.go', changes: [] })).toBeNull()
    expect(ctxOf({ action: 'fixer.accept', changes: [] })).toBeNull()
    expect(ctxOf({ action: 'fixer.accept', changes: [{ op: 'fixer.take', job: { id: 'gone' } }] })).toBeNull()
    const id = taken(g)
    expect(ctxOf({ action: 'fixer.accept', changes: [{ op: 'fixer.take', job: { id } }] })).toMatchObject({ 中間人: '市場的中間人' })
  })

  it('注入配方「手上的委託」：只列進行中的，最近接的在前；出發過的帶「已經出發」', () => {
    const g = world()
    const id = taken(g)
    commit(g, [{ op: 'fixer.depart', id } as Change])
    const rows = g.k.prompts.data.get('commission')!.rows(g.state, {} as never) as string[]
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatch(/中間人：市場的中間人；\d 段：.*；已經出發/)
    commit(g, [{ op: 'fixer.status', id, status: 'failed' } as Change])
    expect(g.k.prompts.data.get('commission')!.rows(g.state, {} as never)).toEqual([])
  })
})
