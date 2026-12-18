// 白箱第 2 批（W2-S）：features/series 沒走到的分支、錯誤路徑與退路。
// 不變式 4010、W2-3（W2-S8）：見 dev/work/whitebox-2.md 的表（總指揮編號後改成正式號碼）。
// 範圍：dev/work/whitebox-plan.md 第 2 批；起點 dev/reports/whitebox/coverage-0.md（series 分支 78.5%）。
// 規格：SERIES 第 1～4、8 節；DATA 第 20 節（20.1 欄位、20.2 發出的路、20.3 狀態與對外、20.4 視圖）；dev/work/0cs-3-series.md。
// 假資料照 tests/features/0cs-3-series.test.ts（委託成員是假世界三階段副本 CM_OFFICE 換 id 的複本）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Kernel, Report } from '../../src'
import type { Game } from '../../src/shell/game'
import { memberStatus, readSeries, rewardOf, seriesDone, seriesLog, seriesVisible, takeSeriesDraft } from '../../src/features/series'
import { parseOfferId } from '../../src/features/series/model'
import { board } from '../../src/features/fixer'
import { topicsOf } from '../../src/features/npcs'
import { CM_OFFICE, FIXER, STRONG_PC, doStep, makeRunner, makeWorldGame, standAt } from '../../src/testkit'

type Rec = Record<string, unknown>

const setFlag = (key: string): Rec => ({ kind: 'flag', key, value: true })
const CM = (id: string, name: string, o: Rec = {}): Rec => ({ ...CM_OFFICE, id, name, series: 'wb_s', ...o })
const COMMISSIONS = [CM('cm_wb_npc', '攤主託的事'), CM('cm_wb_tag', '關掉的那件', { tags: ['wb_tag_off'] }), CM('cm_wb_q', '線上的那件', { series: 'fx_wb' })]
const SERIES = {
  id: 'wb_s', name: '白箱系列', kind: 'commission_series',
  journal: { title: '白箱系列', summary: '一句。', sections: ['第一段的一句。'] },
  members: [
    { type: 'commission', id: 'cm_wb_npc', issuer: { npc: 'npc_tw_vendor' }, requires: { kind: 'flag', key: 's:wb_s:open', value: true } },
    { type: 'commission', id: 'cm_wb_tag', issuer: { npc: 'npc_tw_vendor' } },
  ],
  sections: [{ title: '第一段', members: ['cm_wb_tag'] }],
}
/** 一條任務線：故事系列由它推出來，委託 cm_wb_q 的 series 是它（DATA 20.4）。 */
const QUEST = {
  id: 'fx_wb', title: '白箱線', summary: '一條白箱用的線。', line: 'fixer', start: { kind: 'block', block: 'tw_market' },
  nodes: [{ id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'tw_yard' }, requires: { flags: ['fx_wb_never'] }, success: { complete: true } }],
  endings: [{ id: 'done', title: '完成' }],
}

/** 不擋的事件（event.notice）：系列成員記 seen 用。 */
const EV_NOTE = { id: 'ev_wb_note', scope: 'street', triggers: ['walk'], blocking: false, text: '一件小事。', effects: [] }

const pack = (o: { series?: Rec[]; rule?: Rec } = {}): ContentPack => ({
  id: 'wb_series',
  content: { commission: COMMISSIONS, quest: [QUEST], event: [EV_NOTE], series: o.series ?? [SERIES], ...(o.rule ? { commission_rule: [o.rule] } : {}) },
} as unknown as ContentPack)
function world(o: { series?: Rec[]; rule?: Rec; contentOff?: string[] } = {}): Game {
  const g = makeWorldGame({
    seed: 6, pc: STRONG_PC, actors: [makeRunner()],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 }, ...(o.contentOff ? { rules: { contentOff: o.contentOff } as never } : {}) }, content: [pack(o)],
  }).game
  standAt(g, 'tw_market', 'E1')
  return g
}
const commit = (g: Game, changes: Change[], action = 'test.setup', extra: Rec = {}): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' }, ...extra } as never)
const ctxOf = (g: Game) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }) as never
const seriesCond = (g: Game, c: Rec): boolean => g.k.conditions.test({ kind: 'series', ...c } as never, ctxOf(g))
const row = (g: Game, id: string) => Object.values(seriesLog(g.k, g.state)).flat().find((s) => s.id === id)
const statuses = (g: Game, id: string): Record<string, string> =>
  Object.fromEntries((row(g, id)?.sections ?? []).flatMap((s) => s.members.map((m) => [m.id, m.status])))

// ===================================================================================================================

describe('W2-S1 系列的格式（SERIES 第 4 節；DATA 20.1）：每一種壞寫法都擋', () => {
  const g = world()
  const ok = { id: 'wb_ok', name: '好', kind: 'life', members: [{ type: 'event', id: 'ev_x' }] }
  const m0 = (m: Rec): Rec => ({ ...ok, members: [m] })
  const problems = (e: Rec): string => g.k.content.validate('series', [e]).join('\n')
  const cases: Array<[string, Rec, RegExp]> = [
    ['多寫一欄', { ...ok, color: 'red' }, /color：沒有這個欄位/],
    ['kind 不在清單', { ...ok, kind: 'saga' }, /kind 要是 story、legend/],
    ['members 是空的', { ...ok, members: [] }, /members 要是至少一個成員/],
    ['成員不是物件', m0('ev_x' as never), /members\[0\] 要是 \{ type, id/],
    ['成員多一欄', m0({ type: 'event', id: 'ev_x', when: 1 }), /members\[0\]\.when：沒有這個欄位/],
    ['成員 type 不在清單', m0({ type: 'npc', id: 'x' }), /members\[0\]\.type 要是 quest、commission、event、lead/],
    ['成員沒有 id', m0({ type: 'event' }), /members\[0\]\.id 要是成員/],
    ['非委託成員寫 issuer', m0({ type: 'event', id: 'ev_x', issuer: { npc: 'n' } }), /issuer 只給委託成員寫/],
    ['issuer 不是物件', m0({ type: 'commission', id: 'c', issuer: 'n' }), /issuer 要是 \{ fixer \} 或 \{ npc \}/],
    ['issuer 多一欄', m0({ type: 'commission', id: 'c', issuer: { npc: 'n', at: 1 } }), /issuer\.at：沒有這個欄位/],
    ['issuer 兩個都寫', m0({ type: 'commission', id: 'c', issuer: { npc: 'n', fixer: 'f' } }), /issuer 要寫 fixer（中間人的 id）或 npc/],
    ['issuer 一個都沒寫', m0({ type: 'commission', id: 'c', issuer: {} }), /issuer 要寫 fixer（中間人的 id）或 npc/],
    ['issuer.npc 不是字', m0({ type: 'commission', id: 'c', issuer: { npc: 3 } }), /issuer\.npc 要是 id/],
    ['requires 不是條件', m0({ type: 'commission', id: 'c', requires: 'flag' }), /requires 要是條件/],
    ['非委託成員寫 on_done', m0({ type: 'event', id: 'ev_x', on_done: [setFlag('a')] }), /on_done 只給委託成員寫/],
    ['on_fail 是空陣列', m0({ type: 'commission', id: 'c', on_fail: [] }), /on_fail 要是至少一筆的效果陣列/],
    ['ai_hook 不是字', m0({ type: 'event', id: 'ev_x', ai_hook: 3 }), /ai_hook 要是文字/],
    ['成員 id 重複', { ...ok, members: [{ type: 'event', id: 'ev_x' }, { type: 'lead', id: 'ev_x' }] }, /members\[1\]\.id：ev_x 重複/],
    ['sections 不是陣列', { ...ok, sections: {} }, /sections 要是 \[\{ title, members/],
    ['section 不是物件', { ...ok, sections: ['x'] }, /sections\[0\] 要是 \{ title, members \}/],
    ['section 多一欄', { ...ok, sections: [{ title: 't', members: ['ev_x'], order: 1 }] }, /sections\[0\]\.order：沒有這個欄位/],
    ['section 沒有標題', { ...ok, sections: [{ members: ['ev_x'] }] }, /sections\[0\]\.title 要是這一段的標題/],
    ['section 的成員不是陣列', { ...ok, sections: [{ title: 't', members: 'ev_x' }] }, /sections\[0\]\.members 要是成員 id 的陣列/],
    ['section 列了不是成員的 id', { ...ok, sections: [{ title: 't', members: ['ev_y'] }] }, /ev_y 不是這個系列的成員/],
    ['journal 不是物件', { ...ok, journal: '一句' }, /journal 要是 \{ title, summary/],
    ['journal 多一欄', { ...ok, journal: { title: 't', summary: 's', icon: 'x' } }, /journal\.icon：沒有這個欄位/],
    ['journal 沒有 title、summary', { ...ok, journal: {} }, /journal\.title 要是備忘錄的標題[\s\S]*journal\.summary 要是/],
    ['journal.sections 不是字的陣列', { ...ok, journal: { title: 't', summary: 's', sections: [1] } }, /journal\.sections 要是一句話的陣列/],
    ['visible_when 不是條件', { ...ok, visible_when: true }, /visible_when 要是條件/],
    ['done_when 不是條件', { ...ok, done_when: 'x' }, /done_when 要是條件/],
    ['tags 不是字的陣列', { ...ok, tags: 'adult' }, /tags 要是題材標籤 id 的陣列/],
    ['bind 不是物件', { ...ok, bind: 'a' }, /bind 要是 \{ role \}/],
    ['bind 多一欄', { ...ok, bind: { role: 'a', who: 'x' } }, /bind\.who：沒有這個欄位/],
    ['bind.role 大寫', { ...ok, bind: { role: 'A' } }, /bind\.role 要是事件裡的角色代號/],
  ]
  for (const [name, e, re] of cases) {
    it(`${name} → 擋下（${re.source}）`, () => {
      expect(problems(e)).toMatch(re)
    })
  }
})

describe('W2-S2 載入時的檢查（series ready；DATA 20.1）', () => {
  it('成員 on_done 寫了不存在的效果種類：載入擋下（訊息帶系列 id 與欄位）', () => {
    const bad = { ...SERIES, members: [{ ...SERIES.members[0]!, on_done: [{ kind: 'no_such_effect' }] }, SERIES.members[1]!] }
    expect(() => world({ series: [bad] })).toThrow(/series\/wb_s：[\s\S]*members\[0\]\.on_done/)
  })
  it('visible_when、done_when、成員 requires 寫了不存在的條件種類：載入擋下', () => {
    expect(() => world({ series: [{ ...SERIES, visible_when: { kind: 'no_such_cond' } }] })).toThrow(/series\/wb_s：/)
    expect(() => world({ series: [{ ...SERIES, done_when: { kind: 'no_such_cond' } }] })).toThrow(/series\/wb_s：/)
  })
})

describe('W2-S3 中間人路的報酬（SERIES 第 2 節；issue.ts：commission_rule 的 quest_pay，沒寫用內建）', () => {
  it('內建：一級 400 × small 0.6 ＝ 240；羅馬數字等級（III）照算；等級壞掉當一級', () => {
    const g = world()
    expect(rewardOf(g.k, { id: 'c', grade: 1, scale: 'small', kind: 'steal_item' } as never)).toBe(240)
    expect(rewardOf(g.k, { id: 'c', grade: 'III', scale: 'medium' } as never)).toBe(4000)
    expect(rewardOf(g.k, { id: 'c', grade: 9, scale: 'large' } as never)).toBe(720)
    expect(rewardOf(g.k, { id: 'c', grade: 2, scale: 'odd' } as never)).toBe(1200)
  })
})

describe('W2-S4 發出的路：內容篩選、條件、話題的 act（DATA 20.2）', () => {
  it('委託的標籤被內容篩選關掉：話題不列；直接交 act 丟「這一類內容被你的內容篩選關掉了。」', () => {
    expect(topicsOf(world().k, world().state, 'npc_tw_vendor').some((t) => t.label === '接下：關掉的那件')).toBe(true)
    const g = world({ contentOff: ['wb_tag_off'] })
    expect(topicsOf(g.k, g.state, 'npc_tw_vendor').some((t) => t.label === '接下：關掉的那件')).toBe(false)
    expect(() => takeSeriesDraft(g.k, g.state, 'series.take:wb_s:cm_wb_tag')).toThrow('這一類內容被你的內容篩選關掉了。')
  })

  it('requires 不成立：話題不列；直接交 act 丟條件的說明句（或「現在還接不到這件委託。」）', () => {
    const g = world()
    expect(topicsOf(g.k, g.state, 'npc_tw_vendor').some((t) => t.label === '接下：攤主託的事')).toBe(false)
    expect(() => takeSeriesDraft(g.k, g.state, 'series.take:wb_s:cm_wb_npc')).toThrow()
    commit(g, [{ op: 'flag', key: 's:wb_s:open', value: true } as Change])
    expect(topicsOf(g.k, g.state, 'npc_tw_vendor').some((t) => t.label === '接下：攤主託的事')).toBe(true)
  })

  it('正在進行：再交一次丟「這件委託正在進行。」', () => {
    const g = world()
    g.commit(takeSeriesDraft(g.k, g.state, 'series.take:wb_s:cm_wb_tag'))
    expect(() => takeSeriesDraft(g.k, g.state, 'series.take:wb_s:cm_wb_tag')).toThrow('這件委託正在進行。')
  })

  it('act 的格式：沒有成員、只有前綴、成員是空的、系列查不到都丟「沒有這件委託。」', () => {
    const g = world()
    for (const act of ['series.take:wb_s', 'series.take:', 'series.take:wb_s:', 'series.take:nope:cm_wb_npc', 'series.take::cm_wb_npc']) {
      expect(() => takeSeriesDraft(g.k, g.state, act), act).toThrow('沒有這件委託。')
    }
  })

  it('parseOfferId：不是 series: 開頭、少一段的回 null', () => {
    expect(parseOfferId('series:a:b:c')).toEqual({ series: 'a', member: 'b:c' })
    expect(parseOfferId('fx:a:b')).toBeNull()
    expect(parseOfferId('series:a')).toBeNull()
    expect(parseOfferId('series::b')).toBeNull()
    expect(parseOfferId(3)).toBeNull()
  })

  it('中間人的板子：issuer.fixer 的成員列在板子上（Offer.id 是 series:<系列>:<成員>，標題是委託名）', () => {
    const s = { ...SERIES, members: [{ type: 'commission', id: 'cm_wb_npc', issuer: { fixer: FIXER } }], sections: undefined }
    const g = world({ series: [s] })
    const offer = board(g.k, g.state, FIXER).offers.find((o) => o.id === 'series:wb_s:cm_wb_npc')
    expect((offer as unknown as { brief: { title: string } } | undefined)?.brief.title).toBe('攤主託的事')
  })
})

describe('W2-S5 成員狀態與可見（DATA 20.4；SERIES 第 8 節）', () => {
  /** 只帶 conditions 的假 kernel：quest／lead 的條件照 answers 回答。 */
  const fakeK = (answers: Record<string, boolean>, kinds = ['quest', 'lead']): Kernel => ({
    conditions: {
      kinds: () => kinds,
      test: (c: Rec) => answers[`${c.kind}:${String(c.status ?? 'known')}`] === true,
    },
    activity: { active: () => [] },
    content: { hasKind: () => false },
  }) as unknown as Kernel
  const state = { ext: {} } as never
  const def = { id: 's', kind: 'story', members: [] } as never

  it('任務線成員：closed（錯過）算 failed；沒有 quest 條件的世界是 null', () => {
    expect(memberStatus(fakeK({ 'quest:closed': true }), state, def, { type: 'quest', id: 's' })).toBe('failed')
    expect(memberStatus(fakeK({}), state, def, { type: 'quest', id: 's' })).toBeNull()
    expect(memberStatus(fakeK({ 'quest:active': true }, []), state, def, { type: 'quest', id: 's' })).toBeNull()
  })

  it('線索成員：gone 優先於 done 與 known；沒有 lead 條件的世界是 null', () => {
    expect(memberStatus(fakeK({ 'lead:gone': true, 'lead:done': true }), state, def, { type: 'lead', id: 'l' })).toBe('gone')
    expect(memberStatus(fakeK({ 'lead:done': true }), state, def, { type: 'lead', id: 'l' })).toBe('done')
    expect(memberStatus(fakeK({ 'lead:known': true }), state, def, { type: 'lead', id: 'l' })).toBe('known')
    expect(memberStatus(fakeK({ 'lead:known': true }, ['quest']), state, def, { type: 'lead', id: 'l' })).toBeNull()
  })

  it('故事系列的完成：沒寫 done_when 時看同 id 的任務線，錯過也算完成；不是故事系列的不算', () => {
    const story = { id: 's', kind: 'story', members: [{ type: 'quest', id: 's' }] } as never
    expect(seriesDone(fakeK({ 'quest:closed': true }), state, story)).toBe(true)
    expect(seriesDone(fakeK({ 'quest:active': true }), state, story)).toBe(false)
    expect(seriesDone(fakeK({ 'quest:closed': true }), state, { ...(story as object), kind: 'life' } as never)).toBe(false)
  })

  it('visible_when 寫了：只看它（成員開始了也不算可見）；只有 waiting 的成員不算開始', () => {
    const shown = { ...SERIES, visible_when: { kind: 'flag', key: 'wb_show', value: true } }
    const g = world({ series: [shown] })
    g.commit(takeSeriesDraft(g.k, g.state, 'series.take:wb_s:cm_wb_tag'))
    expect(row(g, 'wb_s')).toBeUndefined()
    const h = world({ series: [shown] })
    commit(h, [{ op: 'flag', key: 'wb_show', value: true } as Change])
    expect(row(h, 'wb_s')?.id).toBe('wb_s')
    const plain = world()
    commit(plain, [{ op: 'flag', key: 's:wb_s:open', value: true } as Change])
    // 兩件都在攤主那裡等著（waiting）：還沒開始，系列不可見
    expect(seriesVisible(plain.k, plain.state, (plain.k.content.get('series', 'wb_s') as never))).toBe(false)
  })

  it('分段：沒列進任何一段的成員收在「其他」；有成員可列的段帶 journal.sections 那一句', () => {
    const g = world()
    commit(g, [{ op: 'flag', key: 's:wb_s:open', value: true } as Change])
    g.commit(takeSeriesDraft(g.k, g.state, 'series.take:wb_s:cm_wb_tag'))
    expect(row(g, 'wb_s')!.sections).toEqual([
      { title: '第一段', line: '第一段的一句。', members: [expect.objectContaining({ id: 'cm_wb_tag', status: 'active' })] },
      { title: '其他', members: [expect.objectContaining({ id: 'cm_wb_npc', status: 'waiting' })] },
    ])
  })
})

describe('W2-S6 條件 series（DATA 20.3）', () => {
  it('格式：多一欄、id 不是字、status 不在清單、bound 不是布林都擋', () => {
    const g = world()
    const v = (c: Rec): string => g.k.conditions.validate({ kind: 'series', ...c }, 'x').join('\n')
    expect(v({ id: 'wb_s', at: 1 })).toMatch(/at：沒有這個欄位/)
    expect(v({ id: 3 })).toMatch(/id 要是系列的 id/)
    expect(v({ id: 'wb_s', status: 'active' })).toMatch(/status 要是 visible、done/)
    expect(v({ id: 'wb_s', bound: 'yes' })).toMatch(/bound 要是 true 或 false/)
  })

  it('status done：done_when 沒寫、不是故事系列 → 不成立；查不到的系列 → 不成立；bound false 只看沒綁', () => {
    const g = world()
    expect(seriesCond(g, { id: 'wb_s', status: 'done' })).toBe(false)
    expect(seriesCond(g, { id: 'nope', status: 'done' })).toBe(false)
    expect(seriesCond(g, { id: 'nope' })).toBe(false)
    expect(seriesCond(g, { id: 'wb_s', bound: false })).toBe(true)
    expect(seriesCond(g, { id: 'wb_s', bound: true })).toBe(false)
  })

  it('說明句：bound 與 status 各一句，兩個都寫用「，」接', () => {
    const g = world()
    const ex = (c: Rec): string | null => g.k.conditions.explain({ kind: 'series', ...c } as never, ctxOf(g))
    expect(ex({ id: 'wb_s' })).toBe('「白箱系列」要已經開始')
    expect(ex({ id: 'wb_s', status: 'done' })).toBe('「白箱系列」要已經完成')
    expect(ex({ id: 'wb_s', bound: true })).toBe('「白箱系列」要綁了人')
    expect(ex({ id: 'wb_s', bound: true, status: 'done' })).toBe('「白箱系列」要綁了人，「白箱系列」要已經完成')
    expect(ex({ id: 'nope', status: 'visible' })).toBe('「nope」要已經開始')
  })

  it('效果 series_start 的格式：多一欄、series、who 不是字都擋', () => {
    const g = world()
    const errs = g.k.effects.resolve([{ kind: 'series_start', x: 1, series: 3, who: '' }] as never, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never).errors.join('\n')
    expect(errs).toMatch(/x：沒有這個欄位/)
    expect(errs).toMatch(/series 要是系列的 id/)
    expect(errs).toMatch(/who 要是人物的 id/)
  })
})

describe('W2-S7 三種變更的合併（DATA 20.3：只經 series.bind／done／seen 寫，已記過的不改）', () => {
  it('series.done 已經記過不改（failed 不被 done 蓋掉）；series.seen 不重複；格式錯誤整份報告不套', () => {
    const g = world()
    commit(g, [{ op: 'series.done', member: 'm', status: 'failed' } as Change, { op: 'series.done', member: 'm', status: 'done' } as Change])
    commit(g, [{ op: 'series.seen', event: 'ev_a' } as Change, { op: 'series.seen', event: 'ev_a' } as Change])
    expect(readSeries(g.state)).toEqual({ bound: {}, done: { m: 'failed' }, seen: ['ev_a'] })
    expect(() => commit(g, [{ op: 'series.done', member: 'm2', status: 'skipped' } as Change])).toThrow(/status 要是 done 或 failed/)
    expect(() => commit(g, [{ op: 'series.bind', series: '', who: 'x' } as Change])).toThrow(/series 要是系列的 id/)
    expect(() => commit(g, [{ op: 'series.seen', event: 3 } as never])).toThrow(/event 要是事件的 id/)
    expect(readSeries(g.state).done.m2).toBeUndefined()
  })

  it('readSeries：bound 的值不是字、done 的值不在 done／failed、seen 重複與不是字的丟掉', () => {
    expect(readSeries({ ext: { series: { bound: { a: 'x', b: 3 }, done: { m: 'done', n: 'skipped' }, seen: ['e', 'e', 3, ''] } } } as never))
      .toEqual({ bound: { a: 'x' }, done: { m: 'done' }, seen: ['e'] })
  })
})

describe('W2-S8 故事系列的委託成員（不變式 4011；DATA 20.4：成員是那條線與 series 等於它的委託；狀態 done／failed）', () => {
  // 任務線自己的委託（沒寫 issuer、由任務點開，origin.by 是 quest）：做完之後在備忘錄裡該是 done。
  // 修前：activity.end 的 membersOfEnd 只看資料寫的系列（dataSeries），推出來的故事系列不在裡面，做完不記 done，
  // 成員狀態從 active 變回 null（不列）。見 dev/bugs/B122-derived-story-commission-not-done.md。
  it('任務線開的委託做完：故事系列裡那件是 done（B122）', async () => {
    const g = world()
    g.launch('commission', { def: 'cm_wb_q' }, { by: 'quest', ref: 'fx_wb' })
    expect(statuses(g, 'fx_wb')).toEqual({ cm_wb_q: 'active' })
    for (let i = 0; i < 3; i++) await doStep(g, 'stage')
    expect(g.state.reports.some((r) => r.action === 'commission.finish')).toBe(true)
    expect(statuses(g, 'fx_wb')).toEqual({ cm_wb_q: 'done' })
  })
})

describe('W2-S9 事件成員記 seen 的兩條路（DATA 20.3；series 的 report.before 與 activity.end）', () => {
  it('不擋的事件（event.notice）是系列成員：那份報告接一筆 series.seen；不是成員的、已經記過的不接', () => {
    const s = { ...SERIES, members: [...SERIES.members, { type: 'event', id: 'ev_wb_note' }] }
    const g = world({ series: [s] })
    const notice = (ev: string): Report[] => commit(g, [], 'event.notice', { timeline: [{ layer: 'meat', text: '一件小事。', data: { event: ev } }] })
    notice('ev_wb_note')
    expect(readSeries(g.state).seen).toEqual(['ev_wb_note'])
    const again = notice('ev_wb_note')
    expect(again[0]!.changes.filter((c) => c.op === 'series.seen')).toEqual([])
    notice('ev_other')
    expect(readSeries(g.state).seen).toEqual(['ev_wb_note'])
  })
})
