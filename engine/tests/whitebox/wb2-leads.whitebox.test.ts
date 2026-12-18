// 白箱第 2 批（W2-L）：features/leads 沒走到的分支、錯誤路徑與退路。
// 不變式 4009：見 dev/work/whitebox-2.md 的表（總指揮編號後改成正式號碼）。
// 範圍：dev/work/whitebox-plan.md 第 2 批；起點 dev/reports/whitebox/coverage-0.md（leads 分支 78.3%，全套最低）。
// 規格：SERIES 第 5 節（5.1 格式、5.2 池、5.3 得知、5.4 線索事件）；DATA 第 19 節；dev/work/0cs-2-leads.md。
// 每一條的名字寫它在驗哪一條規格；假資料照 tests/features/0cs-2-leads.test.ts 的寫法（蜂巢市場 tw_market 的隨機線索，來源寫死）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Effect, Report } from '../../src'
import type { Game } from '../../src/shell/game'
import { buyBlock, buyLeadDraft, leadBoard, leadLog, leadMarkers, poolOf, readLeadDraft, readLeads, sellsInfo } from '../../src/features/leads'
import { leadRules, retiredAt } from '../../src/features/leads/model'
import { expiryOf, pickUnknown } from '../../src/features/leads/know'
import { placeOf } from '../../src/features/leads/pool'
import { openEventOf } from '../../src/features/director'
import { BATTLE_SETUPS, CITY_PC, makeWorldGame, passTime, standAt, walkTo } from '../../src/testkit'

type Rec = Record<string, unknown>

const AT = { district: 'tw_hive', block: 'tw_market' }
const L = (id: string, o: Rec = {}): Rec => ({ id, hint: `${id} 的消息。`, kind: 'info', effects: [{ kind: 'flag', key: `wb_${id}`, value: true }], random: true, where: AT, ...o })
const EV_LEAD = { id: 'ev_wb_lead', scope: 'street', triggers: ['lead'], category: 'opportunity', text: '巷子裡有個不該在這裡的人。', options: [{ id: 'ok', text: '上前。', outcomes: { any: [{ kind: 'flag', key: 'wb_lead_met', value: true }] } }] }
const LEADS: Rec[] = [
  L('l_wb_ev1', { kind: 'event', event: 'ev_wb_lead', effects: undefined, source: 'board' }),
  L('l_wb_st1', { kind: 'stash', effects: [{ kind: 'cash', amount: 10 }], source: 'board' }),
  L('l_wb_in1', { source: 'board' }),
  L('l_wb_in2', { source: 'fixer' }),
  L('l_wb_in3', { source: 'ask' }),
  { id: 'l_wb_fixed', hint: '指定的一條。', kind: 'info', effects: [{ kind: 'flag', key: 'wb_fixed', value: true }], where: { district: 'tw_hive' } },
]
const RULE = { id: 'default', cells: 6, empty_pct: 30, board_pct: 40, fixer_price: 50, ask_per_day: 1, informant_pct: 100, bridge_pct: 100, expire_note: false }
const SCOPE = { id: 'street', triggers: { walk: 1, enter_block: 1, enter_bridge: 1, lead: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }
const SHOP_INFO = { id: 'fac_shop', name: '商店', functions: ['buy', 'info'] }

const pack = (o: { leads?: Rec[]; rule?: Rec; events?: Rec[] } = {}): ContentPack => ({
  id: 'wb_leads',
  content: { lead: o.leads ?? LEADS, lead_rule: [{ ...RULE, ...o.rule }], event: o.events ?? [EV_LEAD], event_scope: [SCOPE], facility_type: [SHOP_INFO] },
} as unknown as ContentPack)
const world = (o: { seed?: number; leads?: Rec[]; rule?: Rec; events?: Rec[]; money?: { cred: number; cash: number } } = {}): Game =>
  makeWorldGame({ seed: o.seed ?? 7, content: [pack(o)], pc: CITY_PC, patch: { money: o.money ?? { cred: 500, cash: 300 } } }).game

const commit = (g: Game, changes: Change[], action = 'test.setup', extra: Rec = {}): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' }, ...extra } as never)
const resolve = (g: Game, list: Effect[]) => g.k.effects.resolve(list, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
const apply = (g: Game, list: Effect[]): Report[] => {
  const r = resolve(g, list)
  expect(r.errors).toEqual([])
  return commit(g, r.changes, 'event.test')
}
const known = (g: Game): string[] => Object.keys(readLeads(g.state).known).sort()
const cond = (g: Game, c: Rec): boolean => g.k.conditions.test({ kind: 'lead', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
const leadProblemsOf = (g: Game, e: Rec): string => g.k.content.validate('lead', [e]).join('\n')
const ok = { id: 'l_wb_ok', hint: '一句。', kind: 'info', effects: [{ kind: 'flag', key: 'x', value: true }] }

// ===================================================================================================================

describe('W2-L1 線索的格式（SERIES 5.1；DATA 19.1）：每一種壞寫法都擋', () => {
  const g = world()
  const cases: Array<[string, Rec, RegExp]> = [
    ['多寫一欄', { ...ok, points_to: 'x' }, /points_to：沒有這個欄位/],
    ['id 不是 l_ 開頭', { ...ok, id: 'wb_x' }, /id 要以 l_ 開頭/],
    ['hint 空白', { ...ok, hint: '  ' }, /hint 要是一句話/],
    ['hint 超過 60 字', { ...ok, hint: '字'.repeat(61) }, /hint 最多 60 字/],
    ['kind 不在清單', { ...ok, kind: 'trap' }, /kind 要是 event、stash、info/],
    ['event 種類沒寫 event', { ...ok, kind: 'event', effects: undefined }, /event 要是事件的 id/],
    ['event 種類寫了 effects', { ...ok, kind: 'event', event: 'ev_wb_lead' }, /effects 只給 stash 與 info/],
    ['info 種類寫了 event', { ...ok, event: 'ev_wb_lead' }, /event 只給 kind 是 event/],
    ['stash 種類 effects 是空的', { ...ok, kind: 'stash', effects: [] }, /effects 要是至少一筆/],
    ['on_known 不是效果陣列', { ...ok, on_known: [{ nokind: 1 }] }, /on_known 要是效果的陣列/],
    ['where 不是物件', { ...ok, where: 'tw_hive' }, /where 要是 \{ district/],
    ['where 多一欄', { ...ok, where: { district: 'tw_hive', floor: 2 } }, /where\.floor：沒有這個欄位/],
    ['where.district 空白', { ...ok, where: { district: '' } }, /where\.district 要是區的 id/],
    ['where.block 不是字', { ...ok, where: { block: 3 } }, /where\.block 要是街區的 id/],
    ['where.cell 負數', { ...ok, where: { cell: [-1, 2] } }, /where\.cell 要是 \[x, y\]/],
    ['where.cell 三個數', { ...ok, where: { cell: [1, 2, 3] } }, /where\.cell 要是 \[x, y\]/],
    ['truth 超過 200 字', { ...ok, truth: '真'.repeat(201) }, /truth 要是一句話/],
    ['source 不在清單', { ...ok, source: 'ai' }, /source 要是 board/],
    ['expires 是 0', { ...ok, expires: 0 }, /expires 要是 1～3650/],
    ['expires 超過 3650', { ...ok, expires: 3651 }, /expires 要是 1～3650/],
    ['series 空白', { ...ok, series: '' }, /series 要是系列的 id/],
    ['random 不是布林', { ...ok, random: 'yes' }, /random 要是 true 或 false/],
    ['random 沒寫 where.district', { ...ok, random: true }, /random 的線索要寫 where\.district/],
    ['random 與 series 一起寫', { ...ok, random: true, where: { district: 'tw_hive' }, series: 'cs_x' }, /random 與 series 不能同時寫/],
    ['weight 是 0', { ...ok, weight: 0 }, /weight 要是大於 0/],
    ['weight 超過 1000', { ...ok, weight: 1001 }, /weight 要是大於 0/],
    ['requires 不是條件', { ...ok, requires: 'flag' }, /requires 要是條件/],
    ['tags 不是字的陣列', { ...ok, tags: [1] }, /tags 要是題材標籤 id 的陣列/],
  ]
  for (const [name, e, re] of cases) {
    it(`${name} → 擋下（${re.source}）`, () => {
      expect(leadProblemsOf(g, e)).toMatch(re)
    })
  }
  it('合格的一筆沒有問題', () => {
    expect(leadProblemsOf(g, ok)).toBe('')
  })
})

describe('W2-L2 規則表 lead_rule 的格式（DATA 19.2）與預設', () => {
  const g = world()
  const rule = (o: Rec): string => g.k.content.validate('lead_rule', [{ id: 'default', ...o }]).join('\n')
  it('每個欄位的壞值都擋：多一欄、cells 0 或 13、百分比 101、價錢負數、ask_per_day 2、expire_note 不是布林', () => {
    expect(rule({ foo: 1 })).toMatch(/foo：沒有這個欄位/)
    expect(rule({ cells: 0 })).toMatch(/cells 要是 1～12/)
    expect(rule({ cells: 13 })).toMatch(/cells 要是 1～12/)
    for (const key of ['empty_pct', 'board_pct', 'informant_pct', 'bridge_pct']) expect(rule({ [key]: 101 })).toMatch(new RegExp(`${key} 要是 0～100`))
    expect(rule({ fixer_price: -1 })).toMatch(/fixer_price 要是 0 以上/)
    expect(rule({ ask_per_day: 2 })).toMatch(/ask_per_day 要是 0 或 1/)
    expect(rule({ expire_note: 'yes' })).toMatch(/expire_note 要是 true 或 false/)
    expect(rule({ cells: 4, expire_note: true })).toBe('')
  })
  it('資料寫的規則蓋掉內建的預設（只寫的那幾欄）', () => {
    const r = leadRules(world({ rule: { fixer_price: 0, expire_note: true } }).k)
    expect(r.fixer_price).toBe(0)
    expect(r.expire_note).toBe(true)
    expect(r.cells).toBe(6)
  })
})

describe('W2-L3 載入時的檢查（leads ready；SERIES 5.4、DATA 19.1）', () => {
  it('event 線索指的事件 triggers 沒有 lead：載入擋下（走到那一格才開得起來）', () => {
    expect(() => world({ events: [{ ...EV_LEAD, triggers: ['walk'] }] })).toThrow(/ev_wb_lead 的 triggers 要有 lead/)
  })
  it('on_found 寫了不存在的效果種類：載入擋下，訊息帶線索 id 與欄位', () => {
    expect(() => world({ leads: [...LEADS, { ...ok, id: 'l_wb_bad', on_found: [{ kind: 'no_such_effect' }] }] })).toThrow(/lead\/l_wb_bad：/)
  })
  it('requires 寫了不存在的條件種類：載入擋下', () => {
    expect(() => world({ leads: [...LEADS, { ...ok, id: 'l_wb_bad', requires: { kind: 'no_such_cond' } }] })).toThrow(/lead\/l_wb_bad：/)
  })
})

describe('W2-L4 線索事件開不開得起來（SERIES 5.4；0jr：開不起來不記 done）', () => {
  /** 只留一條 event 線索（牆報），指到的事件換成 ev；找一週池裡有它。 */
  function only(ev: Rec): { g: Game; cell: [number, number] } {
    const g = world({ leads: [LEADS[0]!, LEADS[2]!], events: [{ ...EV_LEAD, ...ev }] })
    for (let i = 0; i < 40; i++) {
      const hit = poolOf(g.k, g.state, 'tw_hive').find((c) => c.lead === 'l_wb_ev1')
      if (hit?.place) {
        standAt(g, 'tw_market', 'E1')
        return { g, cell: hit.place.cell }
      }
      passTime(g, 7 * 1440)
    }
    throw new Error('40 週裡池裡都沒有 l_wb_ev1')
  }

  it('事件的 where 寫別的區：走到那一格只回一句「換個時間再來」、不記 done、線索留著', () => {
    const { g, cell } = only({ where: { district: 'tw_rust' } })
    apply(g, [{ kind: 'clue', lead: 'l_wb_ev1' } as Effect])
    const r = walkTo(g, cell)
    expect(JSON.stringify(r)).toContain('這裡現在沒什麼動靜，換個時間再來。')
    expect(openEventOf(g.state)).toBeFalsy()
    expect(readLeads(g.state).done.l_wb_ev1).toBeUndefined()
    expect(cond(g, { id: 'l_wb_ev1', status: 'active' })).toBe(true)
  })

  it('事件的 requires 不成立：一樣不記 done；旗標立了之後再走過去才開', () => {
    const { g, cell } = only({ requires: { kind: 'flag', key: 'wb_gate', value: true } })
    walkTo(g, cell)
    expect(openEventOf(g.state)).toBeFalsy()
    expect(readLeads(g.state).done.l_wb_ev1).toBeUndefined()
    commit(g, [{ op: 'flag', key: 'wb_gate', value: true }])
    standAt(g, 'tw_market', 'E1')
    walkTo(g, cell)
    expect(openEventOf(g.state)?.event).toBe('ev_wb_lead')
    expect(readLeads(g.state).done.l_wb_ev1).toBeDefined()
  })

  it('事件的 where 寫這一區：照開（觸發點帶的 district 對得上）', () => {
    const { g, cell } = only({ where: { district: 'tw_hive' } })
    walkTo(g, cell)
    expect(openEventOf(g.state)?.event).toBe('ev_wb_lead')
    expect(readLeads(g.state).done.l_wb_ev1).toBeDefined()
  })
})

describe('W2-L5 過期（SERIES 5.1 expires、5.2 最後一點）', () => {
  it('寫了 expires 的指定線索：得知後照天數過期（gone）、套 on_expire；備忘錄的剩幾天照天數進位', () => {
    const fixed = { ...LEADS[5]!, expires: 2, on_expire: [{ kind: 'flag', key: 'wb_expired', value: true }] }
    const g = world({ leads: [...LEADS.slice(0, 5), fixed] })
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'clue', lead: 'l_wb_fixed' } as Effect])
    expect(leadLog(g.k, g.state).known.find((r) => r.id === 'l_wb_fixed')?.days_left).toBe(2)
    passTime(g, 1440 + 60)
    expect(leadLog(g.k, g.state).known.find((r) => r.id === 'l_wb_fixed')?.days_left).toBe(1)
    const r = passTime(g, 1440)
    expect(r.some((x) => x.action === 'lead.expire')).toBe(true)
    expect(cond(g, { id: 'l_wb_fixed', status: 'gone' })).toBe(true)
    expect(cond(g, { id: 'l_wb_fixed', status: 'known' })).toBe(false)
    expect(g.state.flags.wb_expired).toBe(true)
    // 過期的列在 gone 段；from 不記
    expect(leadLog(g.k, g.state).gone).toEqual([expect.objectContaining({ id: 'l_wb_fixed', days_left: null, from: null })])
  })

  it('規則 expire_note 開著：過期那份報告寫「線索過期了：<hint>」；關著寫件數', () => {
    const run = (note: boolean): string => {
      const g = world({ leads: [...LEADS.slice(0, 5), { ...LEADS[5]!, expires: 1 }], rule: { expire_note: note } })
      standAt(g, 'tw_market', 'E1')
      apply(g, [{ kind: 'clue', lead: 'l_wb_fixed' } as Effect])
      const r = passTime(g, 1440 + 1).find((x) => x.action === 'lead.expire')
      return r?.outcome.summary ?? ''
    }
    expect(run(true)).toBe('線索過期了：指定的一條。')
    expect(run(false)).toBe('1 條線索過期了。')
  })

  it('expiryOf：沒寫 expires、不是隨機池的（系列的）不過期；查不到的線索是 null', () => {
    const g = world()
    expect(expiryOf(g.k, 'l_wb_fixed', 0)).toBeNull()
    expect(expiryOf(g.k, 'l_nosuch', 0)).toBeNull()
  })

  it('做完的線索不會過期（known 留著、done 有記，過週一不變 gone）', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'clue', lead: 'l_wb_in1' } as Effect])
    commit(g, [{ op: 'lead.done', id: 'l_wb_in1', at: 1 } as Change])
    passTime(g, 8 * 1440)
    expect(readLeads(g.state).gone.l_wb_in1).toBeUndefined()
    expect(leadLog(g.k, g.state).done.map((r) => [r.id, r.from])).toEqual([['l_wb_in1', 'event']])
  })
})

describe('W2-L6 效果 clue 的格式與退路（SERIES 5.3；EVENTS 2.4）', () => {
  const g = world()
  const errs = (e: Rec): string => resolve(g, [{ kind: 'clue', ...e } as Effect]).errors.join('\n')
  it('多寫一欄、from 太長、district 查不到、lead 不是字：都是錯誤', () => {
    expect(errs({ who: 'x' })).toMatch(/who：沒有這個欄位/)
    expect(errs({ from: '長'.repeat(41) })).toMatch(/from 要是得知的管道/)
    expect(errs({ district: 'tw_nowhere' })).toMatch(/查不到區 tw_nowhere/)
    expect(errs({ district: '' })).toMatch(/district 要是區的 id/)
    expect(errs({ lead: 7 })).toMatch(/lead 要是線索的 id/)
  })

  it('規則 ask_per_day 是 0：打聽不給線索（夾掉，提醒「現在打聽不到線索。」），沒有新的已知', () => {
    const w = world({ rule: { ask_per_day: 0 } })
    standAt(w, 'tw_market', 'E1')
    const r = resolve(w, [{ kind: 'clue', from: 'ask' } as Effect])
    expect(JSON.stringify(r)).toContain('現在打聽不到線索。')
    commit(w, r.changes, 'event.test')
    expect(known(w)).toEqual([])
  })

  it('clue { lead } 指的那一條已經知道：夾掉（提醒「這一條線索你已經知道了。」），不重複得知', () => {
    const w = world()
    standAt(w, 'tw_market', 'E1')
    apply(w, [{ kind: 'clue', lead: 'l_wb_fixed' } as Effect])
    const r = resolve(w, [{ kind: 'clue', lead: 'l_wb_fixed' } as Effect])
    expect(JSON.stringify(r)).toContain('這一條線索你已經知道了。')
    expect(r.changes.filter((c) => c.op === 'lead.know')).toEqual([])
  })

  it('打聽沒有可揭的（池空了）：照樣記「今天打聽過了」、退回一則傳聞、沒有新的已知', () => {
    const w = world({ leads: [LEADS[5]!] }) // 只有指定的那一條：池是空的
    standAt(w, 'tw_market', 'E1')
    apply(w, [{ kind: 'clue', from: 'ask' } as Effect])
    expect(known(w)).toEqual([])
    expect(readLeads(w.state).asked).toBe(w.state.time.day)
  })
})

describe('W2-L7 條件 lead（DATA 19.3）', () => {
  const g = world()
  const v = (c: Rec): string => g.k.conditions.validate({ kind: 'lead', ...c }, 'x').join('\n')
  it('格式：多一欄、id 不是字、status 不在清單都擋', () => {
    expect(v({ id: 'l_wb_in1', who: 1 })).toMatch(/who：沒有這個欄位/)
    expect(v({ id: 3 })).toMatch(/id 要是線索的 id/)
    expect(v({ id: 'l_wb_in1', status: 'seen' })).toMatch(/status 要是 known、done、gone、active/)
  })
  it('說明句：四種 status 各一句；查不到的線索用 id', () => {
    // 新的一局什麼都沒得知：四種 status 都不成立，explain 回各自的說明句
    const ex = (c: Rec): string | null => g.k.conditions.explain({ kind: 'lead', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    expect(ex({ id: 'l_wb_in1' })).toBe('知道線索「l_wb_in1 的消息。」')
    expect(ex({ id: 'l_wb_in1', status: 'done' })).toBe('做完了線索「l_wb_in1 的消息。」')
    expect(ex({ id: 'l_wb_in1', status: 'gone' })).toBe('線索「l_wb_in1 的消息。」已經過期')
    expect(ex({ id: 'l_wb_in1', status: 'active' })).toBe('線索「l_wb_in1 的消息。」已知、還沒做、沒過期')
    expect(ex({ id: 'l_nosuch' })).toBe('知道線索「l_nosuch」')
  })
})

describe('W2-L8 中間人買消息（SERIES 5.3「中間人」）', () => {
  it('價錢是 0：不扣錢、句子不寫「付了」', () => {
    const g = world({ rule: { fixer_price: 0 } })
    standAt(g, 'tw_market', 'F1')
    const before = { ...g.state.money }
    const r = g.commit(buyLeadDraft(g.k, g.state))
    expect(g.state.money).toEqual(before)
    expect(r[0]!.outcome.summary).toMatch(/^中間人透了一條消息：/)
    expect(known(g)).toEqual(['l_wb_in2'])
  })

  it('帳戶不夠、現金夠：從現金付', () => {
    const g = world({ money: { cred: 10, cash: 300 } })
    standAt(g, 'tw_market', 'F1')
    g.commit(buyLeadDraft(g.k, g.state))
    expect(g.state.money).toEqual({ cred: 10, cash: 250 })
  })

  it('兩邊都不夠：用途灰掉、原因寫價錢；買了丟 ActionBlocked', () => {
    const g = world({ money: { cred: 10, cash: 10 } })
    standAt(g, 'tw_market', 'F1')
    expect(buyBlock(g.k, g.state)).toMatch(/^錢不夠：一條消息要 .*50。$/)
    expect(() => buyLeadDraft(g.k, g.state)).toThrow('錢不夠')
  })

  it('這一區這一批沒有中間人來源的線索：灰掉「現在沒有消息可賣」（買過唯一那一條之後也是）', () => {
    const g = world()
    standAt(g, 'tw_market', 'F1')
    g.commit(buyLeadDraft(g.k, g.state))
    expect(buyBlock(g.k, g.state)).toBe('這一區的中間人現在沒有消息可賣。')
  })

  it('不在賣情報的設施上：sellsInfo false、buyBlock 寫「這裡沒有人賣消息。」', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    expect(sellsInfo(g.k, g.state)).toBe(false)
    expect(buyBlock(g.k, g.state)).toBe('這裡沒有人賣消息。')
  })
})

describe('W2-L9 讀牆報的錯誤路徑（SERIES 5.3「牆報」）', () => {
  it('沒有這一條、不在牆報上（不是 board 來源）都丟 ActionBlocked', () => {
    const g = world()
    expect(() => readLeadDraft(g.k, g.state, 'l_nosuch')).toThrow('沒有這一條線索。')
    expect(() => readLeadDraft(g.k, g.state, 'l_wb_in2')).toThrow('牆報上沒有這一條')
    expect(() => readLeadDraft(g.k, g.state, 'l_wb_fixed')).toThrow('牆報上沒有這一條')
  })
  it('讀過的不在牆報上（不能讀第二次）', () => {
    const g = world()
    const first = leadBoard(g.k, g.state, { district: 'tw_hive' })[0]
    if (!first) return
    g.commit(readLeadDraft(g.k, g.state, first.id))
    expect(() => readLeadDraft(g.k, g.state, first.id)).toThrow('牆報上沒有這一條')
  })
})

describe('W2-L10 讀橋、線人、動態牆的不給路徑（SERIES 5.3）', () => {
  it('讀橋：對手全部 unbridged、或是內海戰：不給', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    g.startBattle(BATTLE_SETUPS.encounter(1))
    const b = structuredClone(g.state.battle!)
    for (const u of Object.values(b.units)) if (u.side === 'foe') u.tags = [...u.tags, 'unbridged']
    const extras = g.k.battle.endExtras({ k: g.k as never, state: g.state, battle: b, outcome: 'win' })
    expect(JSON.stringify(extras)).not.toContain('l_wb_')
  })

  it('線人那一拍沒有 channel.source：不給', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    commit(g, [], 'channel.weekly', { timeline: [{ tag: 'channel.other', text: '別的。', data: {} }] })
    expect(known(g)).toEqual([])
  })

  it('沒有區（null、undefined）：pickUnknown 是 null（rumor、讀橋、線人都退回不給）', () => {
    const g = world()
    expect(pickUnknown(g.k, g.state, null)).toBeNull()
    expect(pickUnknown(g.k, g.state, undefined)).toBeNull()
  })

  it('pickUnknown：prefer 的來源沒有就挑任何一條（不寫 exact）；寫 exact 是 null', () => {
    const g = world({ leads: [LEADS[2]!] }) // 只有 board 的一條
    let w = 0
    while (poolOf(g.k, g.state, 'tw_hive').every((c) => c.lead === null) && w++ < 40) passTime(g, 7 * 1440)
    expect(pickUnknown(g.k, g.state, 'tw_hive', 'bridge')?.id).toBe('l_wb_in1')
    expect(pickUnknown(g.k, g.state, 'tw_hive', 'bridge', true)).toBeNull()
  })
})

describe('W2-L11 狀態的讀法與位置（DATA 19.3；SERIES 5.2）', () => {
  it('readLeads：known 少欄位、done 不是整數、asked 不是整數的那幾筆丟掉', () => {
    const r = readLeads({ ext: { leads: { known: { a: { at: 1, from: 'x' }, b: { at: 'x', from: 'y' }, c: { at: 2 } }, done: { d: 3, e: 'x' }, gone: 'bad', asked: 1.5 } } } as never)
    expect(r).toEqual({ known: { a: { at: 1, from: 'x' } }, done: { d: 3 }, gone: {}, asked: null })
  })
  it('retiredAt：做完與過期都有記取早的', () => {
    expect(retiredAt({ known: {}, done: { a: 9 }, gone: { a: 4 }, asked: null }, 'a')).toBe(4)
    expect(retiredAt({ known: {}, done: {}, gone: {}, asked: null }, 'a')).toBeNull()
  })
  it('placeOf：寫了 where.cell 就用它；區裡沒有街區（只有橋接區）放不下是 null', () => {
    const g = world()
    expect(placeOf(g.k, 1, { id: 'l_x', hint: 'x', kind: 'stash', where: { district: 'tw_hive', block: 'tw_market', cell: [2, 3] } } as never, 1)).toEqual({ block: 'tw_market', cell: [2, 3] })
    expect(placeOf(g.k, 1, { id: 'l_x', hint: 'x', kind: 'stash', where: { district: 'tw_nowhere' } } as never, 1)).toBeNull()
  })
  it('已知的指定線索（不在池裡、stash）：標記放在固定的一格；走過去照樣找到', () => {
    const fixed = { id: 'l_wb_fst', hint: '固定的藏貨。', kind: 'stash', effects: [{ kind: 'cash', amount: 7 }], where: { district: 'tw_hive', block: 'tw_market' } }
    const g = world({ leads: [fixed] })
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'clue', lead: 'l_wb_fst' } as Effect])
    const marks = leadMarkers(g.k, g.state, 'tw_market')
    expect(marks.map((m) => m.lead)).toEqual(['l_wb_fst'])
    const cash = g.state.money.cash
    walkTo(g, marks[0]!.cell)
    expect(g.state.money.cash).toBe(cash + 7)
    expect(cond(g, { id: 'l_wb_fst', status: 'done' })).toBe(true)
    expect(leadMarkers(g.k, g.state, 'tw_market')).toEqual([])
  })
})
