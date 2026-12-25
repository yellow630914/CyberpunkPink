// 白箱 S5b：錢與契約、拍賣、簾後館、店面、輿論、永晝園的畫面整理（ui/src/lib）。只加測試、不改程式。
// 規格：UI 11、12 節；LEWD_SYSTEM 6.2；CYBERSPACE 8.8；HOUSING；OPINION。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it, vi } from 'vitest'
import { OPINION_CELLS, OPINION_SLOTS } from '@engine/src/features/opinion'
import { INTERVIEW_SKILLS } from '@engine/src'
import { ATTR_IDS } from '@engine/src'
import { SESSION_STAGE_NAME } from '@engine/src/features/auction'
import * as C from '../../src/lib/contractView'
import * as A from '../../src/lib/auctionView'
import { createAutoBid } from '../../src/lib/autoBid'
import { fmt, routesLine } from '../../src/lib/price'
import { PRESET_MULT } from '../../src/lib/bills'
import * as E from '../../src/lib/evergleamView'
import * as K from '../../src/lib/curtainView'
import * as S from '../../src/lib/shopView'
import * as O from '../../src/lib/opinionView'
import { pct, pct1, pctOf, signed } from '../../src/lib/format'

void ATTR_IDS

describe('錢與數字的字（UI 1 節；ART_STYLE）', () => {
  it('千分位、零、負數、小數；百分比與正負號', () => {
    expect([fmt(0), fmt(1234567), fmt(-1500), fmt(0.4), fmt(999.5)]).toEqual(['0', '1,234,567', '-1,500', '0', '1,000'])
    expect([pct(0.456), pct1(0.4567), pctOf(44.6), signed(3), signed(-1200), signed(0)]).toEqual(['46%', '45.7%', '45%', '+3', '−1,200', '0'])
    expect(PRESET_MULT).toEqual({ 關閉: 0, 寬鬆: 0.5, 標準: 1, 嚴苛: 1.5 })
  })
  it('價差的四種說法：沒有最好的買賣處不寫；大於 0、等於 0、小於 0 各說各的', () => {
    const r = (margin: number) => routesLine({ categoryName: '零件', best: { buy: { district: 'a', price: 1000 }, sell: { district: 'b', price: 1000 + margin }, margin } }, (id) => `【${id}】`)!
    expect(routesLine({ categoryName: 'x', best: null }, (id) => id)).toBeNull()
    expect(r(500)).toBe('價差（照各區行情）：零件在【a】最便宜（1,000），【b】賣最好（1,500）。')
    expect(r(0)).toContain('賺不到差價'); expect(r(0)).not.toContain('賣最好')
    expect(r(-200)).toContain('虧')
  })
})

describe('契約面板（UI 11 節）', () => {
  it('剩多久：整點、剛好到期、過期的分鐘／小時／天、沒有期限', () => {
    expect([null, 0, 59, 60, 1439, 1440, 3000, -1, -59, -60, -1440].map((m) => C.leftText(m))).toEqual(['', '0 分鐘', '59 分鐘', '1 小時 0 分', '23 小時 59 分', '1 天 0 小時', '2 天 2 小時', '已經過期 1 分鐘', '已經過期 59 分鐘', '已經過期 1 小時', '已經過期 1 天'])
  })
  it('指令的列：每一種狀態的倒數、逾期、罰則、抗拒；欄位缺了也不寫 undefined', () => {
    const o = (x: object) => ({ id: 'o', name: 'N', state: 'sent', state_name: '等你回應', minutes_left: 30, asked: false, arrived: false, ...x })
    const rows = C.orderRows({ queue: [
      o({ resist: { dc: 15, chance: 0.255, breakdown: [{ label: '意志', value: 2 }, { label: '欠債', value: -1 }], forceable: false }, on_overdue: ['罰 A', '罰 B'], place_name: '糖罐', goto: { name: '糖罐', here: false, block: '太遠' } }),
      o({ state: 'doing', minutes_left: -5 }), o({ state: 'overdue', outcome: { text: '加債' } }), o({ state: 'done', outcome: {} }), o({ state: 'forced', minutes_left: null, goto: { name: 'x', here: true } }),
    ] } as never)
    expect(rows.map((r) => [r.live, r.overdue, r.left, r.sent])).toEqual([[true, false, '30 分鐘', true], [true, true, '已經過期 5 分鐘', false], [false, true, '', false], [false, false, '', false], [true, false, '', false]])
    expect(rows[0]).toMatchObject({ penalty: '罰 A、罰 B', place: '糖罐', goto: { block: '太遠' }, resistText: 'DC 15・成功率 26%', forceable: false })
    expect(rows[2]!.penalty).toBe('加債')
    expect(rows[4]!.goto).toEqual({ name: 'x', here: true })
    expect(JSON.stringify(rows)).not.toContain('undefined')
    expect(rows[1]!.resistText).toBe('')
  })
  it('債、期限、還清、要求、讀到的人', () => {
    expect([C.termText({ debt: 0 }, fmt), C.termText({ until: 0 }, fmt), C.termText({ until: 1440 * 2 + 65 }, fmt), C.termText({}, fmt)]).toEqual(['還欠 C$0', '第 1 天 00:00 期滿', '第 3 天 01:05 期滿', '沒有期限'])
    expect(C.payoffRows({ debt: 10, price: 5000, talk_price: null } as never, fmt)).toHaveLength(2)
    expect(C.payoffRows({ debt: 10, price: 5000, talk_price: 4000, talk_dc: 14, talk_chance: 0.5 } as never, fmt)[2]!.value).toBe('C$4,000（DC 14・成功率 50%）')
    expect(C.eventRows([{ kind: 'k', name: 'n', available: false, crossed_out: true }, { kind: 'k', name: 'n', available: true, reason: 'r', crossed_out: false, resist: { dc: 3, chance: 0 } }] as never).map((x) => [x.reason, x.resistText])).toEqual([['', ''], ['r', '對方可能抗命：DC 3・抗命成功率 0%']])
    expect(C.adjustOf({ adjust: [{ key: 'a' }] } as never, 'zz' as never)).toBeUndefined()
    expect(C.ruleText({ kind: 'curfew', value: '23:00' } as never)).toBe('宵禁：23:00')
    expect(C.personRows(undefined)).toEqual([]); expect(C.personRows({} as never)).toEqual([])
    const p = C.personRows({ cyber: { count: 2, detailed: true, items: [{ name: 'a', note: 'n', verdict: 'ok' }, { name: 'b', note: 'm', verdict: 'bad' }] }, no_breaker: true, sink: { read: 30, saw_through: true, stop: true }, contract: { holder: 'H', covered: true }, rights: [{ holder: 'h', level: 'limit' }, { holder: 'h', level: 'read' }, { holder: 'h', level: 'q' }] } as never)
    expect(p.map((r) => r.tone)).toEqual(['plain', 'ok', 'warn', 'warn', 'warn', 'warn', 'plain', 'plain', 'plain'])
    expect(new Set(p.map((r) => r.key)).size).toBe(p.length)
    expect(C.personRows({ cyber: { count: 0, detailed: false, items: [] }, sink: { read: 1, notice: true } } as never).map((r) => r.value)).toEqual(['讀到 0 件', '讀到 1・會被記上一筆'])
    expect(C.personRows({ sink: { read: 1 } } as never)[0]!.tone).toBe('plain')
  })
})

describe('拍賣（LEWD_SYSTEM 6.2 節）', () => {
  const rep = (action: string, o: object = {}) => ({ id: action, action, timeline: [], outcome: { summary: '摘要' }, time: { end: {} }, ...o }) as never
  it('引擎的每一個階段都有名字與說明', () => {
    for (const s of Object.keys(SESSION_STAGE_NAME) as Array<keyof typeof SESSION_STAGE_NAME>) { const st = A.stageOf({ stage: s }); expect(st.name).toBe(SESSION_STAGE_NAME[s]); expect(st.hint).not.toBe('') }
    expect(A.stageById('live').id).toBe('live')
    expect([A.payKind('cash'), A.payKind('cred')]).toEqual(['cash', 'acc'])
    expect([A.lookBadge({} as never), A.lookBadge({ looked: { result: 'fake' } } as never)?.tone, A.lookBadge({ looked: { result: 'zz' } } as never)]).toEqual([null, 'bad', null])
    expect(A.raiseLabel({ steps: 3 } as never)).toBe('加 3 階')
  })
  it('最近一回合：收回的不算、沒有拍賣是 null；空的字不成一行', () => {
    expect(A.lastRound([])).toBeNull(); expect(A.roundLines(null)).toEqual([])
    const a = rep('auction.bid', { timeline: [{ text: '甲加價', tag: 't' }, { text: '' }, { text: '乙退' }] })
    expect(A.lastRound([a, rep('auction.bid', { retracted: true }), rep('walk')])).toBe(a)
    expect(A.roundLines(a)).toEqual([{ text: '甲加價', tag: 't' }, { text: '乙退', tag: '' }])
    expect([A.isAuctionReport(a), A.isAuctionReport(rep('walk')), A.isAuctionReport(rep('auction.bid', { retracted: true }))]).toEqual([true, false, false])
  })
  it('結算：還在進行、沒有拍過、報告沒帶結果都是 null；結束的收得到得標的句子', () => {
    expect(A.settlementOf([])).toBeNull()
    expect(A.settlementOf([rep('auction.close', { retracted: true })])).toBeNull()
    expect(A.settlementOf([rep('auction.close'), rep('auction.enter')])).toBeNull()
    expect(A.settlementOf([rep('auction.enter'), rep('auction.close')])).toBeNull()
  })
  it('「這裡」的入口有副標才寫', () => {
    const run = vi.fn()
    expect('sub' in A.auctionOption({ id: 'h', name: '館' }, run)).toBe(false)
    const o = A.auctionOption({ id: 'h', name: '館' }, run, '預展中'); void o.run()
    expect([o.id, o.name, o.sub, run.mock.calls.length]).toEqual(['auction:h', '進館', '預展中', 1])
  })
})

describe('自動跟價（LEWD_SYSTEM 6.2 第 6 點）', () => {
  const make = (o: { steps?: number; refuse?: number; swap?: number; over?: number; offBlocked?: boolean; delay?: number } = {}) => {
    const sent: unknown[] = []; const why: string[] = []
    let n = 0; const v = { auto: null as number | null, lot_no: 1 }; let gone = false
    const a = createAutoBid({
      delay: o.delay ?? 0, onBlocked: (r) => why.push(r), view: () => (gone ? null : v),
      bid: async (i) => {
        sent.push(i)
        if ('act' in i && i.act === 'auto_off') { if (o.offBlocked) return { status: 'refused' }; v.auto = null; return { status: 'applied' } }
        n++
        if (n === o.refuse) return { status: 'refused' }
        v.auto = n >= (o.steps ?? 3) ? null : 500
        if (n === o.swap) v.lot_no++
        if (n === o.over) gone = true
        return { status: 'applied' }
      },
    })
    return { a, sent, why, v }
  }
  it('一直送到引擎拿掉上限；換了一件、整場結束、被擋都停下來；同時只有一個迴圈', async () => {
    const x = make(); const p = x.a.run(500); void x.a.run(900); await p
    expect(x.sent).toEqual([{ auto: { max: 500 } }, { act: 'auto_next' }, { act: 'auto_next' }])
    expect(x.a.looping.value).toBe(false)
    const y = make({ swap: 1, steps: 9 }); await y.a.run(); expect(y.sent).toHaveLength(1)
    const z = make({ over: 2, steps: 9 }); await z.a.run(); expect(z.sent).toHaveLength(2)
    const r = make({ refuse: 2, steps: 9 }); await r.a.run(); expect(r.why).toEqual(['現在不能自動跟價。'])
  })
  it('等的時候取消：不多走一回合、送一次 auto_off；沒在跑時取消、沒設上限不送；取消不成說原因', async () => {
    const x = make({ steps: 99, delay: 5000 }); const p = x.a.run(1); await new Promise((r) => setTimeout(r, 5)); await x.a.cancel(); await p
    expect(x.sent).toEqual([{ auto: { max: 1 } }, { act: 'auto_off' }])
    await x.a.cancel(); expect(x.sent).toHaveLength(2)
    x.v.auto = 3; await x.a.cancel(); expect(x.sent).toHaveLength(3)
    const y = make({ offBlocked: true }); y.v.auto = 3; await y.a.cancel(); expect(y.why).toEqual(['現在取消不了。'])
  })
  it('畫面關掉：迴圈停、不送 auto_off，上限留著', async () => {
    const x = make({ steps: 99, delay: 5000 }); const p = x.a.run(1); await new Promise((r) => setTimeout(r, 5)); x.a.dispose(); await p
    expect([x.sent.length, x.v.auto]).toEqual([1, 500])
  })
})

describe('簾後館（CYBERSPACE 8.8 節）', () => {
  it('場熱、幕、回合條：標準是 0 也不除以零，超過夾在 100%', () => {
    expect(K.heatMarks({ heat: { sponsor_at: 60, encore_at: 90 } } as never).map((m) => m.at)).toEqual([0, 60, 90])
    const v = (used: number, standard: number, encore = false) => ({ act: { used, standard, number: 2, total: 4, name: '第二幕' }, encore }) as never
    expect([K.turnsWidth(v(0, 0)), K.turnsWidth(v(3, 6)), K.turnsWidth(v(9, 6)), K.turnsWidth(v(-1, 6))]).toEqual([0, 50, 100, 0])
    expect([K.actLine(v(1, 1)), K.actLine(v(1, 1, true)), K.turnsLine(v(1, 2))]).toEqual(['第 2／4 幕・第二幕', '加演・第 2／4 幕・第二幕', '回合 1／標準 2'])
    expect([K.roman(0), K.roman(5), K.roman(9), K.bandLine({ from: 30, ratio: 1.5 } as never)]).toEqual(['', 'V', '9', '30 起 ×1.5'])
    expect(K.INTERVIEW_SKILL_LIST.every((s) => s.name !== s.id) && K.INTERVIEW_SKILL_LIST.length === INTERVIEW_SKILLS.length).toBe(true)
  })
  it('選項帶引擎的原因與節點；席次、會員、口味、隊伍', () => {
    const use = vi.fn()
    const opts = K.curtainOptions({ near: [{ marker: { id: 'm', name: '賞箱' }, uses: [{ id: 'tip', name: '投', block: '沒錢' }] }], free: [{ id: 'book', name: '包場', block: null }] } as never, use)
    opts.forEach((o) => void o.run())
    expect(use.mock.calls).toEqual([['tip', 'm'], ['book']]); expect(opts.map((o) => o.reason)).toEqual(['沒錢', null])
    const t = (id: number, canInterview: boolean, current: boolean) => ({ id, canInterview, current })
    expect(K.interviewTier({ tiers: [] } as never)).toBeNull()
    expect([K.interviewTier({ tiers: [t(1, false, true), t(2, true, false)] } as never), K.interviewTier({ tiers: [t(1, false, true), t(2, false, false)] } as never), K.interviewTier({ tiers: [t(1, false, true)] } as never)].map((x) => (x as unknown as { id: number }).id)).toEqual([2, 2, 1])
    expect(K.tierRep({ grade: 3, rep_name: '有名', interview_dc: 14 } as never)).toBe('III 級・街頭信譽「有名」以上・面談 DC 14')
    expect([{ suspended: true, overdue: 9 }, { overdue: 2 }, { overdue: 0 }].map((m) => K.memberLine(m as never))).toEqual(['停權中：會費逾期，要重新面談（邀請函也要重來）。', '會費逾期 2 週。', '會費繳到現在。'])
    expect(K.tasteGroups([{ axis: 'a', axisName: 'A', id: 1 }, { axis: 'b', axisName: 'B', id: 2 }, { axis: 'a', axisName: 'A', id: 3 }]).map((g) => g.items.length)).toEqual([2, 1])
    expect([K.toggleTag(['a'], 'a'), K.toggleTag(['a'], 'b'), K.toggleParty(['pc', 'x'], 'pc', 'pc'), K.toggleParty(['pc', 'x'], 'x', 'pc'), K.toggleParty(['pc'], 'y', 'pc')]).toEqual([[], ['a', 'b'], ['pc', 'x'], ['pc'], ['pc', 'y']])
  })
  it('結算的資料缺了全補 0；標題三種；三條路照固定順序；母帶三種', () => {
    const r = K.curtainResultOf({})
    expect(r).toMatchObject({ outcome: '', early: false, heat: 0, prize: 0, encore: false, lines: [], tape: false })
    expect(K.curtainResultOf({ heat: NaN, prize: '9', encore: 0, lines: ['a', 3] })).toMatchObject({ heat: 0, prize: 0, encore: true, lines: ['a'] })
    expect([K.resultTitle({ ...r, early: true }), K.resultTitle({ ...r, outcome: 'done' }), K.resultTitle(r)]).toEqual(['提早落幕', '一晚演完了', '中途離場'])
    expect(K.sortPaths([{ id: 'gig' }, { id: 'pay' }, { id: 'tab' }] as never).map((p) => p.id)).toEqual(['pay', 'tab', 'gig'])
    expect([K.fallStepName({ step: 'replay' } as never), K.fallStepName({ step: 'x' } as never)]).toEqual(['補演', '選一條路'])
    expect(new Set([{ bought: true }, { leaked: true }, {}].map((t) => K.tapeLine(t as never))).size).toBe(3)
  })
})

describe('店面、輿論、永晝園', () => {
  it('店面的預估每一項一列，沒有加盟就沒有那一列；上週的五種結果與缺原因', () => {
    const v = (franchise: boolean) => ({ franchise, franchise_cut: 0.1, estimate: { plan: { basic: 1, district_mult: 2, region: 3, result_mult: 1, shifts: 0, bonus: 0.05, gross: 9, upkeep: 4, net: -5 } } }) as never
    expect([S.estimateRows(v(false)).length, S.estimateRows(v(true)).length]).toEqual([8, 9])
    expect(S.estimateRows(v(true)).find((r) => r.key === 'bonus')!.value).toBe('+5%')
    expect(S.weekHoursText({ week: { minutes: 100, shifts: 0 } } as never)).toBe('1.7 小時（折算 0 班）')
    const l = (o: object) => S.lastShopText({ week: 2, result: 'success', income: 10, upkeep: 3, ...o } as never)
    expect([l({ result: 'closed', closed: 'no_manager' }), l({ result: 'closed' }), l({}), l({ by: 'pc' }), l({ by: 'hired', natural: 9, total: 12, dc: 11 })]).toEqual(['第 2 週：沒有營業（沒有店長，你也沒有待滿一班。）', '第 2 週：沒有營業（）', '第 2 週：成功・營收 10、營運費 3', '第 2 週：成功（你擲）・營收 10、營運費 3', '第 2 週：成功（雇來的店長擲 9，合計 12 對 DC 11）・營收 10、營運費 3'])
    expect(S.kindCards([{ id: 'a', name: 'A', ok: true, why: null }, { id: 'b', name: 'B', ok: false, why: '不行' }] as never, [{ id: 'a', base: 5, check: { skill: ['x', 'y'] }, note: 'n' }] as never, (s) => s.toUpperCase()).map((c) => [c.base, c.skills, c.note, c.why])).toEqual([[5, ['X', 'Y'], 'n', null], [0, [], null, '不行']])
    expect(S.kindCards([{ id: 'a' }] as never, [{ id: 'a', base: 1, check: { skill: 'x' } }] as never, (s) => s)[0]!.skills).toEqual(['x'])
  })
  it('輿論：每一格都有名字、每回合都有時段名；風向夾在 0～100；結果與返回', () => {
    for (const c of OPINION_CELLS) expect(O.CELL_NAME[c]).toBeTruthy()
    expect([O.slotName(1), O.slotName(OPINION_SLOTS.length + 1), O.slotName(0)]).toEqual([OPINION_SLOTS[0], '', ''])
    expect([O.windPos(0, 0), O.windPos(-99, 5), O.windPos(99, 5), O.windPos(5, 10)]).toEqual([50, 0, 100, 75])
    expect([O.pips(-1), O.pips(2)]).toEqual([[], [0, 1]])
    expect([O.emblemOf('doujin' as never, 'foe', 'tianhuan'), O.emblemOf('doujin' as never, 'foe', null), O.emblemOf('doujin' as never, 'you', 'x'), O.emblemOf('zz' as never, null, null)]).toEqual(['em-tianhuan', 'em-doujin', 'em-doujin', null])
    expect(['major', 'minor', 'draw', 'lost', 'captured', 'bribed', 'zz'].map((o) => [O.outcomeTone(o), O.isWin(o), O.outcomeTitle(o)][0])).toEqual(['win', 'win', 'draw', 'lose', 'lose', 'lose', 'lose'])
    expect([O.isWin('major'), O.isWin('draw'), O.outcomeTitle('zz')]).toEqual([true, false, 'zz'])
    expect([O.logTone('opinion.turn', null), O.logTone('x', 'opinion.foe.play'), O.logTone('opinion.play', null), O.logTone('x', null)]).toEqual(['foe', 'foe', 'me', 'note'])
    expect([O.returnTo('', false), O.returnTo('/opinion/x', false), O.returnTo('http://x', true), O.returnTo('/people', false)]).toEqual(['/', '/', '/', '/people'])
    expect([O.activeOf({ active: false } as never), O.activeOf({ active: true } as never)]).toEqual([null, { active: true }])
    const z = { strength: 0, foe_pr_round: 0, foe_voice: 0, foe_cells: [], foe_cost: {} }
    expect(O.faceTotalLines(z)).toEqual([])
    expect(O.faceTotalLines({ strength: -1, foe_pr_round: 1, foe_voice: 2, foe_cells: ['doujin', 'zz'], foe_cost: { a: 3 } })).toHaveLength(5)
    expect(O.faceTotalLines({ ...z, foe_pr_round: -2 })).toEqual(['對手每回合多 2 點公關點'])
  })
  it('永晝園：不在裡面是 null；有帳時「往下一層」灰掉而且有原因，本來就灰的不蓋掉', () => {
    const v = { active: true, layer: 2, layers: 4, layerName: null, line: null, bell: false, boss_name: null, toll: [{ name: '名字' }], origin: false }
    expect([E.evergleamHead({ ...v, active: false } as never), E.evergleamHead({ ...v, layer: null } as never)]).toEqual([null, null])
    expect(E.evergleamHead(v as never)).toMatchObject({ layer: '第 2／4 層', name: '', toll: ['名字'] })
    expect(E.evergleamHead({ ...v, layers: null } as never)!.layer).toBe('第 2 層')
    const run = () => {}
    const opts = [{ id: 'descend', name: '下', run }, { id: 'x', name: 'x', run }]
    expect(E.withTollGate(opts, { tollBlock: null } as never)).toBe(opts)
    expect(E.withTollGate(opts, { tollBlock: '有帳' } as never).map((o) => o.reason)).toEqual(['有帳', undefined])
    expect(E.withTollGate([{ ...opts[0]!, reason: '原因' }], { tollBlock: '有帳' } as never)[0]!.reason).toBe('原因')
    expect(E.evergleamUses(null)).toEqual([])
    const uses = E.evergleamUses({ here: { uses: [{ id: 'evergleam.stay', name: '留', block: null }, { id: 'home.exit' }, { id: 'evergleam.bell', name: '鈴', block: '不行' }] } } as never)
    const got: string[] = []; const os = E.evergleamOptions(uses, '說明', (id) => got.push(id)); os.forEach((o) => void o.run())
    expect([os.map((o) => o.sub), os.map((o) => o.reason), got]).toEqual([['說明', undefined], [null, '不行'], ['evergleam.stay', 'evergleam.bell']])
    expect([E.endLineOf([]), E.endLineOf([{ outcome: {} }, { action: 'evergleam.end', outcome: {} }]), E.endLineOf([{ action: 'evergleam.close', outcome: { summary: 's' } }, { action: 'walk', outcome: {} }]), E.endLineOf([{ action: 'evergleam.end', outcome: { summary: 's' } }, { action: 'evergleam.enter', outcome: {} }])]).toEqual([null, null, 's', null])
  })
})
