// 白箱第 5b 批（W5b-9～W5b-13）：features/curtain 沒走到的分支（讀存檔的容錯、落幕之後各條路的擋法、帳與母帶、不在地圖上時的畫面、表與文化的小工具）。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CYBERSPACE 8.7、8.8 節（一趟的結構、點單、場熱、「打輸會怎樣」、記帳、檔期、母帶、敵人的文化）；dev/adr/0019 第十二節與 P58；
//       dev/work/M4-curtain-run.md、M4-curtain-fall.md、M5-live-houses.md；B042（記帳的上限）。一局：makeBodyGame（bodyWorld 帶簾後館的夜與文化）；
//       簾後館的狀態直接寫進 state.ext.curtain（存檔讀回來的樣子），不走完整的一趟。

import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { ActionBlocked } from '../../src'
import {
  accountView, buybackBlock, buybackDraft, callOffBlock, callOffDraft, curtainTableOf, curtainView, cultureFor, cultures, fallView, foeGradeOf, payTabBlock, payTabDraft, pathsOf, replayBlock, settleBlock,
} from '../../src/features/curtain'
import { readCurtain } from '../../src/features/curtain/model'
import { scaleByGrade } from '../../src/features/curtain/tables'
import { foeRefExtra } from '../../src/features/curtain/culture'
import { DEFAULT_RULES } from '../../src/features/curtain/model'
import { makeBodyGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const game = (): Game => makeBodyGame().game
const put = (g: Game, curtain: Rec) => { g.state.ext.curtain = curtain as never }
const FALL = (o: Rec = {}): Rec => ({ act: 1, heat: 20, tips: 450, full: 900, stage: 'choose', run: 'r1', night: 'n_x', tier: 'floor', deposit: 300, party: ['pc'], ...o })

describe('W5b-9 讀存檔：state.ext.curtain 壞掉的部分當成沒有、不丟錯；寫好的整份讀得回來（CYBERSPACE 8.8 節；DATA 第 5 節）', () => {
  it('寫好的每一欄都讀得回來（不丟資料）', () => {
    const full = {
      invite: { until: 100 },
      member: { tier: 'box', since: 1, paid_until: 2, suspended: true, clears: 3 },
      taste: ['a', 'b'],
      interview_at: 5,
      week: { index: 2, feature: 'n_x', tips: 10, runs: { d1: 1 }, drawn: { d1: ['n_x'] } },
      run: {
        id: 'r1', night: 'n_x', tier: 'floor', grade: 2, deposit: 300, feature: true, pure_stage: false, party: ['pc'], companions: ['mate'], at: 10, day: 3,
        map: 'm1', act: 1, orders: [{ kind: 'line', name: '台詞', state: 'done', act: 0, node: 'p1', stubs: 4 }],
        offer: { node: 'p2', act: 1, kind: 'duet', name: '合演', style: 'cos', partner: 'mate' },
        pending: { kind: 'skin', order: 0, style: 'cos' },
        sponsor: true, live: true, tips_mult: 1.5, downed: 2, over_turns: 1, double: true, docked: 1, cut: true, encore_open: true, encore: 1, signed: true,
        room: { act: 1, x: 3 }, booked: [0, 1], peak: 80, start_heat: 30,
        over: { outcome: 'clear', heat: 50, act: 3, prize: 900, tips: 400, tips_ratio: 0.5, refund: 0, forfeited: 0, stubs: 0, lines: ['好。'] },
        lost: { act: 1, heat: 0 }, lost_event: { event: 'df_x', kind: 'stage', version: 'v1' },
      },
      encore: { from: 'r0', night: 'n_x', tier: 'vip', grade: 4, party: ['pc'], feature: false, pure_stage: true, heat: 70, tips_mult: 2, day: 3, at: { block: 'b1', facility: 'F4' } },
      tab: { owed: 300, since: 9 },
      gig: { start: 1, until: 2, shows: { '0': 1 }, missed: 1, checked: 1 },
      fall: { ...FALL({ stage: 'replay', called_off: true, started: true, event: 'df_x', version: 'v1', live_mult: 2, tape: true }), replayed: { fit: 70, band: 'good', sink: 1, kept: 0, from: 450, to: 990, reported: true } },
      board: { weeks: [{ index: 1, tier: 'floor', mine: 10, rank: 2, others: [20, 5], names: ['甲', '乙'], prize: 100 }], month: { from: 1, mine: 10, others: [20] } },
      tapes: [{ id: 't1', leaked: true, price: 600, bought: true }, { id: 't2', leaked: false, price: 600 }],
    }
    expect(readCurtain({ ext: { curtain: structuredClone(full) } } as never)).toEqual(full)
  })

  it('形狀不對的整筆丟掉：不是物件、少必要欄、席次不認得、stage 不認得', () => {
    const r = readCurtain({ ext: { curtain: {
      invite: { until: 'x' }, member: { tier: 'king', since: 1, paid_until: 2 }, taste: 'a', week: { index: 1 }, run: { id: 'r1', night: 'n', tier: 'floor', grade: 1.5 },
      encore: { from: 'r', night: 'n', tier: 'floor' }, tab: { owed: 0 }, gig: { start: 1 }, fall: FALL({ stage: 'later' }), board: { weeks: 'x' }, tapes: { id: 't1' },
    } } } as never)
    expect(r).toEqual({ taste: [], tapes: [] })
    expect(readCurtain({ ext: { curtain: 'broken' } } as never)).toEqual({ taste: [], tapes: [] })
  })

  it('一筆裡壞掉的小欄位丟掉或用預設：點單、等著決定的點單、補演的結果、榜上的名字對不上、檔期的週、母帶', () => {
    const r = readCurtain({ ext: { curtain: {
      taste: ['a', 'a', 3, 'b'],
      run: { id: 'r1', night: 'n', tier: 'floor', grade: 1, deposit: -5, orders: [{ kind: 'nope', state: 'open', node: 'p', act: 0 }, { kind: 'line', state: 'open', node: 'p', act: 0 }], offer: { node: 'p', act: 0, kind: 'nope' }, pending: { kind: 'nope', order: 0 }, room: { act: 1 } },
      fall: FALL({ replayed: { fit: 1, band: 'great', sink: 0, kept: 0, from: 0, to: 0 }, live_mult: -1 }),
      board: { weeks: [{ index: 1, tier: 'floor', mine: 1, rank: 0 }, { index: 2, tier: 'floor', mine: -3, rank: 1, others: [1, 'x'], names: ['甲'] }] },
      gig: { start: 1, until: 2, shows: { '0': 0, '1': 2.5, '2': 1 } },
      tapes: [{ id: 't1', price: -1 }, { price: 3 }],
    } } } as never)
    expect(r.taste).toEqual(['a', 'b'])
    expect(r.run).toMatchObject({ deposit: 0, orders: [{ kind: 'line', name: 'line', state: 'open', node: 'p', act: 0 }] })
    expect(r.run!.offer).toBeUndefined()
    expect(r.run!.pending).toBeUndefined()
    expect(r.run!.room).toBeUndefined()
    expect(r.fall!.replayed).toBeUndefined()
    expect(r.fall!.live_mult).toBeUndefined()
    expect(r.board).toEqual({ weeks: [{ index: 2, tier: 'floor', mine: 0, rank: 1, others: [1, 0], prize: 0 }] })
    expect(r.gig).toEqual({ start: 1, until: 2, shows: { '2': 1 }, missed: 0, checked: 0 })
    expect(r.tapes).toEqual([{ id: 't1', leaked: false, price: 0 }])
  })
})

describe('W5b-10 落幕之後：補演、喊停、三條路做不成時的原因（CYBERSPACE 8.8 節「打輸會怎樣」；M4-curtain-fall；B042）', () => {
  it('沒有落幕：每一個都說「現在沒有落幕之後等著處理的事。」，畫面是 null、路是空的', () => {
    const g = game()
    const none = '現在沒有落幕之後等著處理的事。'
    expect(callOffBlock(g.k, g.state)).toBe(none)
    expect(replayBlock(g.k, g.state)).toBe(none)
    expect(settleBlock(g.k, g.state, 'pay')).toBe(none)
    expect(fallView(g.k, g.state)).toBeNull()
    expect(pathsOf(g.k, g.state)).toEqual([])
    expect(() => callOffDraft(g.k, g.state)).toThrow(ActionBlocked)
  })

  it('補演那一步：已經開演不能喊停也不能再開；還沒結束不能選路', () => {
    const g = game()
    put(g, { fall: FALL({ stage: 'replay', started: true }) })
    expect(callOffBlock(g.k, g.state)).toBe('補演已經開演了：場景裡要停就按「停下」。')
    expect(replayBlock(g.k, g.state)).toBe('補演已經開演了。')
    expect(settleBlock(g.k, g.state, 'tab')).toBe('補演還沒結束：先喊停，或把補演演完。')
  })

  it('補演沒有事件可演時說原因；喊停之後打賞歸零、進到選擇', () => {
    const g = game()
    put(g, { fall: FALL({ stage: 'replay' }) })
    expect(replayBlock(g.k, g.state)).toBe('這一次的戰敗事件沒有補演的場景。')
    g.commit(callOffDraft(g.k, g.state))
    expect(readCurtain(g.state).fall).toMatchObject({ stage: 'choose', tips: 0, called_off: true })
    expect(callOffBlock(g.k, g.state)).toBe('補演已經結束了。')
    expect(replayBlock(g.k, g.state)).toBe('補演已經結束了。')
  })

  it('付清：現金不夠時寫要多少、有多少（設備費與違約金 = 保證金 × fine_mult）', () => {
    const g = game()
    put(g, { fall: FALL({ deposit: 1000 }) })
    g.state.money.cash = 100
    expect(settleBlock(g.k, g.state, 'pay')).toMatch(/^現金不夠：設備費與違約金 .*500.*你只有 .*100/)
    g.state.money.cash = 500
    expect(settleBlock(g.k, g.state, 'pay')).toBeNull()
  })

  it('簽檔期：契約支配關掉時不開；已經簽著、還沒到期時不能再簽（到期就可以）', () => {
    const g = game()
    put(g, { fall: FALL() })
    g.state.rules = { ...g.state.rules, contentOff: [...g.state.rules.contentOff, 'contract_dom'] }
    expect(settleBlock(g.k, g.state, 'gig')).toBe('簽檔期的場內契約用到被你的內容篩選關掉的題材，這一條路不開。')
    expect(pathsOf(g.k, g.state).map((p) => p.id)).not.toContain('gig')
    const h = game()
    const now = h.state.time.day * 1440 + h.state.time.hour * 60 + h.state.time.minute
    put(h, { fall: FALL(), gig: { start: 0, until: now + 60, shows: {} } })
    expect(settleBlock(h.k, h.state, 'gig')).toBe('你已經簽著檔期了，先把它做完。')
    put(h, { fall: FALL(), gig: { start: 0, until: 0, shows: {} } })
    expect(settleBlock(h.k, h.state, 'gig')).toBeNull()
  })

  it('記帳：欠款加這一筆超過上限（席次保證金 × cap_mult）就擋；上限看會員的席次，沒有會員看落幕那一筆的（B042）', () => {
    const g = game()
    put(g, { fall: FALL({ deposit: 300 }), tab: { owed: 500, since: 0 } }) // 散座 300 × 2 = 600；500 + 150 > 600
    expect(settleBlock(g.k, g.state, 'tab')).toMatch(/^記帳會超過欠款的上限/)
    put(g, { fall: FALL({ deposit: 300 }), tab: { owed: 500, since: 0 }, member: { tier: 'vip', since: 0, paid_until: 0 } }) // 貴賓席 3300 × 2
    expect(settleBlock(g.k, g.state, 'tab')).toBeNull()
    put(g, { fall: FALL({ deposit: 300, tier: 'floor' }), tab: { owed: 400, since: 0 } })
    expect(settleBlock(g.k, g.state, 'tab')).toBeNull()
  })

  it('畫面：加演的幕從 1 數起；choose 才列路；帳、檔期、母帶、內場直播照存的', () => {
    const g = game()
    const acts = DEFAULT_RULES.act_defs.length
    put(g, { fall: FALL({ act: acts, live_mult: 2, tape: true }), tab: { owed: 100, since: 0 }, gig: { start: 0, until: 5, shows: { '0': 1 }, missed: 1 }, tapes: [{ id: 't1', leaked: true, price: 600 }] })
    const v = fallView(g.k, g.state)!
    expect(v.act.number).toBe(1)
    expect(v.paths.map((p) => p.id)).toEqual(expect.arrayContaining(['pay', 'tab']))
    expect(v.tab).toEqual({ owed: 100, cap: 600, weekly: 10 })
    expect(v.gig).toEqual({ until: 5, shows: { '0': 1 }, missed: 1 })
    expect(v.tapes).toEqual([{ id: 't1', leaked: true, price: 600, bought: false }])
    expect(v.house).toEqual({ live_mult: 2, tape: true })
    put(g, { fall: FALL({ stage: 'replay' }) })
    expect(fallView(g.k, g.state)!.paths).toEqual([])
  })
})

describe('W5b-11 帳與母帶：還款、買回做不成時的原因（CYBERSPACE 8.8 節；M4 收尾修正批）', () => {
  it('還款：沒有欠款、金額不是 1 以上的整數、超過欠的、現金不夠，各一句', () => {
    const g = game()
    expect(payTabBlock(g.k, g.state)).toBe('你沒有欠簾後館的錢。')
    put(g, { tab: { owed: 300, since: 0 } })
    expect(payTabBlock(g.k, g.state, { amount: 0 })).toBe('還的金額要是 1 以上的整數。')
    expect(payTabBlock(g.k, g.state, { amount: 1.5 })).toBe('還的金額要是 1 以上的整數。')
    expect(payTabBlock(g.k, g.state, { amount: 301 })).toMatch(/^你只欠 /)
    g.state.money.cash = 10
    expect(payTabBlock(g.k, g.state, { amount: 20 })).toMatch(/^現金不夠：要還 /)
  })

  it('還一部分欠款還留著；還清之後欠款整筆拿掉、每週利息不再算', () => {
    const g = game()
    g.state.money.cash = 1000
    put(g, { tab: { owed: 300, since: 0 } })
    g.commit(payTabDraft(g.k, g.state, { amount: 100 }))
    expect(readCurtain(g.state).tab?.owed).toBe(200)
    expect(g.state.money.cash).toBe(900)
    g.commit(payTabDraft(g.k, g.state))
    expect(readCurtain(g.state).tab).toBeUndefined()
    expect(accountView(g.k, g.state).tab).toBeNull()
  })

  it('買回：沒有那一支、已經買回、現金不夠，各一句；買回之後標成買回', () => {
    const g = game()
    put(g, { tapes: [{ id: 't1', leaked: false, price: 600 }] })
    expect(buybackBlock(g.k, g.state, { tape: 't9' })).toBe('沒有編號「t9」的母帶。')
    g.state.money.cash = 100
    expect(buybackBlock(g.k, g.state, { tape: 't1' })).toMatch(/^現金不夠：買回要 /)
    g.state.money.cash = 1000
    g.commit(buybackDraft(g.k, g.state, { tape: 't1' }))
    expect(readCurtain(g.state).tapes).toEqual([{ id: 't1', leaked: false, price: 600, bought: true }])
    expect(buybackBlock(g.k, g.state, { tape: 't1' })).toBe('這一支母帶已經買回來了。')
    expect(accountView(g.k, g.state).tapes).toEqual([{ id: 't1', leaked: false, price: 600, bought: true }])
  })
})

describe('W5b-12 不在簾後館的地圖上時的畫面（M4-curtain-run；M5-live-houses）', () => {
  const RUN = { id: 'r1', night: 'n_ghost', tier: 'floor', grade: 2, party: ['pc'], at: 0, day: 0 }

  it('沒有一趟、或已經結算過：null', () => {
    const g = game()
    expect(curtainView(g.k, g.state)).toBeNull()
    put(g, { run: { ...RUN, over: { outcome: 'clear', heat: 0, act: 0, prize: 0, tips: 0, tips_ratio: 0, refund: 0, forfeited: 0, stubs: 0, lines: [] } } })
    expect(curtainView(g.k, g.state)).toBeNull()
  })

  it('有一趟但人不在地圖上：近處能做的、包場、化妝室都沒有；夜查不到用 id；點單的說明照存的；加演的幕從 1 數起', () => {
    const g = game()
    const acts = DEFAULT_RULES.act_defs.length
    put(g, { run: { ...RUN, act: acts, encore: 1, orders: [{ kind: 'skin', name: '換裝', state: 'open', act: acts, node: 'p1' }], offer: { node: 'p2', act: acts, kind: 'rules', name: '守規矩' }, pending: { kind: 'skin', order: 0, style: '學園' } } })
    const v = curtainView(g.k, g.state)!
    expect(v.near).toEqual([])
    expect(v.free).toEqual([])
    expect(v.room).toBe(false)
    expect(v.night).toEqual({ id: 'n_ghost', name: 'n_ghost', culture: '', feature: false })
    expect(v.encore).toBe(true)
    expect(v.act.number).toBe(1)
    expect(v.act.total).toBe(DEFAULT_RULES.encore.names.length)
    expect(v.offer!.text).toBe('守規矩：下一場不能超頻、不能換檔。')
    expect(v.pending!.text).toBe('換裝：全隊穿「學園」風格的 SKIN（風格值 2 以上）打完下一場。')
    expect(v.heat.value).toBe(30) // 沒有地圖：場熱看預設的 30
  })
})

describe('W5b-13 表與文化的小工具（CYBERSPACE 8.8 節「敵人的文化」；dev/adr/0019 P58）', () => {
  it('tableOf：規則指定的表種類不對時是 null；沒指定拿這一種 id 最前面的', () => {
    const g = game()
    expect(curtainTableOf(g.k, 'order', { tables: { order: 'tb_ghost' } } as never)).toBeNull()
    const chest = curtainTableOf(g.k, 'chest', { tables: {} } as never)
    if (chest) expect(curtainTableOf(g.k, 'order', { tables: { order: chest.id } } as never)).toBeNull()
  })

  it('scaleByGrade：五個數字的陣列換成這一級的；巢狀的物件與陣列照樣換；其他原樣', () => {
    expect(scaleByGrade([1, 2, 3, 4, 5], 3)).toBe(3)
    expect(scaleByGrade({ a: [1, 2, 3, 4, 5], b: [[10, 20, 30, 40, 50]], c: 'x', d: [1, 2] }, 2)).toEqual({ a: 2, b: [20], c: 'x', d: [1, 2] })
  })

  it('cultureFor：小於 culture_own 是這一夜的；其餘照擲出來的位置平均分給別的文化（頭尾各對到第一個、最後一個）', () => {
    const g = game()
    const own = DEFAULT_RULES.culture_own
    expect(cultureFor(g.k, g.state, { culture: 'c_none' }, 0)).toBe('c_none')
    expect(cultureFor(g.k, g.state, { culture: 'c_none' }, own - 0.001)).toBe('c_none')
    const others = cultures(g.k, g.state)
    expect(others.length).toBeGreaterThan(0)
    expect(cultureFor(g.k, g.state, { culture: 'c_none' }, 0.9999)).toBe(others[others.length - 1])
    expect(cultureFor(g.k, g.state, { culture: 'c_none' }, own)).toBe(others[0])
  })

  it('foeGradeOf：加演的幕照 encore.grades（超過列表用最後一個），最高 V 級', () => {
    const rules = { encore: { names: ['a', 'b'], grades: [1, 2], prize: [1, 1] }, act_defs: [{}, {}, {}, {}] } as never
    expect(foeGradeOf(rules, { grade: 2 }, false, 3)).toBe(2)
    expect(foeGradeOf(rules, { grade: 2 }, true, 4)).toBe(3)
    expect(foeGradeOf(rules, { grade: 2 }, true, 9)).toBe(4)
    expect(foeGradeOf(rules, { grade: 4 }, true, 5)).toBe(5)
  })

  it('foeRefExtra：不是簾後館開的、沒帶夜與席次、夜或席次查不到都不答', () => {
    const g = game()
    const info = { layer: 1, sheet: 's', node: 'n', guard: false, ranks: ['minion'] }
    expect(foeRefExtra(g.k, g.state, { by: 'other' } as never, {}, info)).toBeUndefined()
    expect(foeRefExtra(g.k, g.state, { by: 'curtain', ext: {} } as never, {}, info)).toBeUndefined()
    expect(foeRefExtra(g.k, g.state, { by: 'curtain', ext: { curtain: { night: 'n_ghost', tier: 'floor' } } } as never, {}, info)).toBeUndefined()
  })
})
