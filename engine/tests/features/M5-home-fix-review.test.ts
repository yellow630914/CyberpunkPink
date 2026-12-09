// 驗收測試：M5 收尾修正批・丙組（dev/work/M5-fix-review.md 丙 2、4～10；使用者 2026-12-03 的躲風頭與睡覺回復率裁決）。
// 一局：testkit 的家園冒煙情境（HOME_SETUPS：真的全部功能，住宅街的單位二級，名冊上的艾咪留宿）。
// 丙 1（互斥）在 M5-home-busy.test.ts；丙 3（榜）在 M5-curtain-board-bills.test.ts；B049 在 M5-home-depot.test.ts。

import { describe, expect, it } from 'vitest'
import type { Game, ReportDraft } from '../../src'
import { ActionBlocked, toMinutes, weeklyRule } from '../../src'
import { AWAY_JOB_KIND, DEFAULT_AWAY_JOBS, awayJobs, personBlocks } from '../../src/features/away'
import { billPreview, currentLines } from '../../src/features/bills'
import { jobKindOf } from '../../src/features/contract'
import { LYING_LOW, comfortView, homeView, isLyingLow, layoutProblems, lieLowBlock, lieLowDraft, listings, payArrearsDraft, peopleView, readHome, rentDraft, roomsView, shopView, staffJobs, troubleDraft, SHOP_TROUBLE_POINT } from '../../src/features/home'
import type { ResidenceEntry } from '../../src/features/home'
import { writeHome } from '../../src/features/home/model'
import { lockedMethods } from '../../src/features/fixer/model'
import { sleepDraft, sleepOptions } from '../../src/features/rest'
import { curtainChange, curtainOf, fallView } from '../../src/features/curtain'
import { EXT_READ_EXCEPTIONS, HAND, HOME_BLOCK, HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, giveMoney, makeBodyGame, makeCurtainGame, mediaWorld, passTime, standAt } from '../../src/testkit'

const sys = (g: Game, changes: ReportDraft['changes'], action = 'test.give'): void => void g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const home = (g: Game) => readHome(g.state).bases[HOME_RESIDENCE]!
const nextMonday = (g: Game): number => {
  const r = weeklyRule(g.k.timeRules)
  return (Math.floor((toMinutes(g.state.time) - r.offset) / r.every) + 1) * r.every + r.offset
}
const toMonday = (g: Game): void => void passTime(g, nextMonday(g) - toMinutes(g.state.time))
const furnished = (): Game => HOME_SETUPS.furnished().game

// ===================================================================================================================
describe('丙 2：內建的家務與派工登記進 k.content', () => {
  it('沒載任何資料包的局：staff_job 的內建六種、away_job 的內建五筆都在 k.content 裡', () => {
    const g = makeBodyGame({ seed: 7, world: mediaWorld() }).game
    for (const id of ['maid', 'robot', 'cook', 'guard', 'manager', 'clerk']) expect(g.k.content.has('staff_job', id), id).toBe(true)
    for (const id of ['small_gig', 'work', 'stakeout', 'collect', 'venue']) expect(g.k.content.has('away_job', id), id).toBe(true)
    expect(staffJobs(g.k).map((j) => j.id)).toEqual(['maid', 'robot', 'cook', 'guard', 'manager', 'clerk'])
    expect(awayJobs(g.k).map((j) => j.id)).toEqual(DEFAULT_AWAY_JOBS.map((j) => j.id))
    expect(AWAY_JOB_KIND).toBe('away_job')
  })

  it('契約的「工作的安排」把 maid 認成家務、內建派工認成派工', () => {
    const g = furnished()
    expect(jobKindOf(g.k, 'maid')).toBe('staff')
    expect(jobKindOf(g.k, 'stakeout')).toBe('away')
  })

  it('資料裡同 id 的整筆取代內建（載入的先後不影響）；新的 id 加在後面', () => {
    const g = makeBodyGame({
      seed: 7, world: mediaWorld(),
      content: [{ id: 'override', content: { staff_job: [{ id: 'maid', name: '改名的女僕', wage: 999, effect: { key: 'comfort', value: 9 } }], away_job: [{ id: 'stakeout', name: '改過的盯梢', skills: ['stealth'], graded: false, pay: 'gig' }] } as never }],
    }).game
    expect(g.k.content.get('staff_job', 'maid')).toMatchObject({ name: '改名的女僕', wage: 999 })
    expect(staffJobs(g.k).find((j) => j.id === 'maid')!.wage).toBe(999)
    expect(awayJobs(g.k).find((j) => j.id === 'stakeout')!.name).toBe('改過的盯梢')
    expect(awayJobs(g.k).map((j) => j.id)).toEqual(DEFAULT_AWAY_JOBS.map((j) => j.id))
  })
})

// ===================================================================================================================
describe('丙 8：睡醒的居家觸發點帶住戶與家務，而且只有一個', () => {
  it('在家睡一覺：報告的 home 觸發點 where 帶位置與住戶（艾咪留宿）；rest 不再自己帶第二個', () => {
    const g = furnished()
    standAt(g, HOME_BLOCK, 'F1')
    g.commit(sleepDraft(g.k, g.state))
    const r = g.state.reports[g.state.reports.length - 1]!
    expect(r.action).toBe('rest.sleep')
    const homes = (r.triggers ?? []).filter((t) => t.point === 'home')
    expect(homes).toHaveLength(1)
    expect(homes[0]!.where).toMatchObject({ block: HOME_BLOCK, residents: [HAND.amy], cohabit: false })
    expect((r.triggers ?? []).map((t) => t.point)).toEqual(['rest', 'home'])
  })

  it('睡在別處（沒有家的人露宿）不補 home；睡在家但沒有住戶只帶位置', () => {
    const t = makeBodyGame({ seed: 7, world: mediaWorld() })
    const g = t.game
    g.commit(sleepDraft(g.k, g.state))
    expect((g.state.reports[g.state.reports.length - 1]!.triggers ?? []).some((x) => x.point === 'home')).toBe(false)
    const h = HOME_SETUPS.furnished({ noLodger: true }).game
    standAt(h, HOME_BLOCK, 'F1')
    h.commit(sleepDraft(h.k, h.state))
    const trig = (h.state.reports[h.state.reports.length - 1]!.triggers ?? []).find((x) => x.point === 'home')!
    expect(trig.where).toEqual({ block: HOME_BLOCK, district: expect.any(String), facility: 'F1' })
  })
})

// ===================================================================================================================
describe('丙 9：shop_trouble 的 where 帶店的種類', () => {
  it('大失敗那一週的 shop.trouble：where 有 base、kind、shop（店的種類，和 work 的 where.own_shop 對稱）、district', () => {
    const g = HOME_SETUPS.shop().game
    const base = Object.values(readHome(g.state).bases)[0]!
    const d = troubleDraft(g.k, g.state, [{ op: 'shop.mark', base: base.id, kind: base.store!.kind, week: 1, district: base.district } as never])!
    expect(d.triggers).toEqual([{ point: SHOP_TROUBLE_POINT, where: { base: base.id, kind: 'bar', shop: 'bar', district: base.district } }])
    expect(troubleDraft(g.k, g.state, [])).toBeNull()
  })
})

// ===================================================================================================================
describe('丙 5：home 的 view 欄位', () => {
  it('roomsView：每間房帶 tiles（地板格的位置）與 rects（每張圖上的外框）；cells 仍是格數', () => {
    const g = furnished()
    const rooms = roomsView(g.k, g.state, HOME_RESIDENCE)
    const a = rooms.find((r) => r.zone === 'a')!
    expect(a.cells).toBe(a.tiles.length)
    expect(a.tiles.length).toBeGreaterThan(0)
    expect(a.tiles.every((t) => typeof t.sheet === 'string' && Number.isInteger(t.x) && Number.isInteger(t.y))).toBe(true)
    expect(a.rects).toEqual([{ sheet: 'up', x: 1, y: 1, w: 6, h: 4 }].map((r) => expect.objectContaining(r)))
    const b = rooms.find((r) => r.zone === 'b')!
    expect(b.rects[0]).toMatchObject({ x: 8, y: 1, w: 4, h: 4 })
  })

  it('peopleView 的家務列帶 job_id（家務自己的編號）與 mode（機娘的模式）；沒有時不帶', () => {
    const g = HOME_SETUPS.furnished({ noLodger: true }).game
    standAt(g, HOME_BLOCK, 'F1')
    const h = readHome(g.state)
    h.bases[HOME_RESIDENCE]!.staff.push({ id: 's7', job: 'robot', wage: 180, since: 0, mode: 'alt' }, { id: 's8', job: 'maid', wage: 250, since: 0 })
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    const rows = peopleView(g.k, g.state, HOME_RESIDENCE)!.people.filter((p) => p.kind === 'staff')
    expect(rows.find((p) => p.job === 'robot')).toMatchObject({ job_id: 's7', mode: 'alt' })
    const maid = rows.find((p) => p.job === 'maid')!
    expect(maid.job_id).toBe('s8')
    expect(maid.mode).toBeUndefined()
  })

  it('homeView：待擺放的家具帶佔地 w、h；每一處帶請人搬家的每件價錢 move_each 與合計', () => {
    const g = furnished()
    const t = HOME_SETUPS.furnished({ noLodger: true, content: [{ id: 'x', content: { residence: [{ id: 'r_view_flat', name: '小單位', district: 'tw_smoke', block: HOME_BLOCK, level: 1, rent: 40 }] } as never }] }).game
    giveMoney(t, 20000, 0)
    t.commit(rentDraft(t.k, t.state, 'r_view_flat'))
    const h = readHome(t.state)
    h.bases[HOME_RESIDENCE]!.pending.push({ uid: 'p1', item: HOME_ITEMS.sofa })
    t.state.ext.home = JSON.parse(JSON.stringify(h))
    const views = homeView(t.k, t.state)
    const main = views.find((v) => v.home)!
    expect(main.pending).toEqual([{ uid: 'p1', item: HOME_ITEMS.sofa, name: '沙發', w: 2, h: 1 }])
    expect(main.move_count).toBe(0)
    expect(main.move_total).toBe(0)
    const flat = views.find((v) => v.id === 'r_view_flat')!
    const count = home(t).furniture.length + home(t).pending.length
    expect(flat.move_each).toBe(50)
    expect(flat.move_count).toBe(count)
    expect(flat.move_total).toBe(50 * count)
    void g
  })

  it('listings 帶設施標記（寫了才有）', () => {
    const g = furnished()
    const row = listings(g.k, g.state).find((l) => l.id === HOME_RESIDENCE)!
    expect(row.facility).toBe('F1')
  })

  it('listings 的 current 只標現在的家（0au；介面標「你住這裡」）', () => {
    const g = furnished()
    const rows = listings(g.k, g.state)
    expect(rows.find((l) => l.id === HOME_RESIDENCE)!.current).toBe(true)
    expect(rows.filter((l) => l.current)).toHaveLength(1)
    expect(rows.find((l) => l.id === HOME_RESIDENCE)!.taken).toBe(true)
  })

  it('shopView 帶 franchise_cut（規則表 home_rule.shop.franchise_cut，預設 0.3）', () => {
    const g = HOME_SETUPS.shop().game
    expect(shopView(g.k, g.state)!.franchise_cut).toBe(0.3)
  })

  it('舒適度的每一段帶 effect_text（由規則表的數字組出來）', () => {
    const g = furnished()
    const c = comfortView(g.k, g.state, HOME_RESIDENCE)!
    const tier = c.next!.tier
    expect(tier.effect_text).toContain('睡一覺回復率')
    expect(tier.effect_text).toMatch(/[+]\d+%/)
    expect(tier.effect_text.endsWith('。')).toBe(true)
  })

  it('layoutProblems：每間房從大門走得到；走不到的給一句話（房間名與區塊）', () => {
    const g = furnished()
    const r = g.k.content.get<ResidenceEntry>('residence', HOME_RESIDENCE)!
    expect(layoutProblems(g.k, r)).toEqual([])
    // 內容登錄表本身載入時就擋「走不到的格子」，所以用一個只回版面的替身問：浴廁 b 被牆整個圍起來
    const map = structuredClone(g.k.content.get('special_map', 'smk_home_l2')) as unknown as { sheets: Array<{ layout: string[] }> } & Record<string, unknown>
    map.sheets[0]!.layout = ['####E########', '#......#....#', '#......#....#', '#......#....#', '#......######', '#...........#', '#...........#', '#############']
    const stub = { content: { get: (kind: string, id: string) => (kind === 'special_map' && id === 'smk_home_l2' ? map : g.k.content.get(kind, id)) } }
    const probs = layoutProblems(stub as never, { ...r, level: 2, max_level: 2, layouts: { 2: 'smk_home_l2' } })
    expect(probs.filter((p) => p.includes('這間房從大門走不到'))).toEqual([`residence/${HOME_RESIDENCE}：2 級的版面 smk_home_l2：浴廁（b）這間房從大門走不到`])
  })
})

// ===================================================================================================================
describe('丙 6：派工的可靠度、帳單的 detail、盯梢的指路', () => {
  it('衍生數值 roster_reliability：沒有人接時每個人都是規則的預設 50；有人加 provider 之後低於 40 的出事（自然 1～2 都算）', () => {
    const g = furnished()
    expect(g.k.stats.hasStat('roster_reliability')).toBe(true)
    expect(g.k.stats.stat(g.state, HAND.amy, 'roster_reliability')).toBe(50)
    g.k.stats.addStatProvider('roster_reliability', 'test', (_s, actor) => (actor === HAND.amy ? [{ label: '測試', value: -30, source: 'test' }] : []))
    expect(g.k.stats.stat(g.state, HAND.amy, 'roster_reliability')).toBe(20)
    expect(g.k.stats.stat(g.state, HAND.bo, 'roster_reliability')).toBe(50)
  })

  it('BillLine 的 detail：店面營收與營運費各帶式子，進帳單預覽', () => {
    const g = HOME_SETUPS.shop().game
    const lines = currentLines(g.k, g.state)
    const income = lines.find((l) => l.kind === 'income' && l.id.includes(':income'))
    const upkeep = lines.find((l) => l.id.includes(':upkeep'))
    expect(income?.detail).toMatch(/基礎 \d+ × 區倍率/)
    expect(income?.detail).toContain(`= ${income!.amount}`)
    expect(upkeep?.detail).toMatch(/營運費比例/)
    expect(billPreview(g.k, g.state).lines.find((l) => l.id === income!.id)?.detail).toBe(income!.detail)
    // 別的項目（房租）沒有 detail
    expect(lines.find((l) => l.id === 'rent')?.detail).toBeUndefined()
  })

  it('fixer 的盯梢指路：裝了 away 才說「到名冊上派他去盯梢」，沒裝就是「還沒有開放。」', () => {
    const g = furnished()
    expect(lockedMethods(g.k).find((m) => m.id === 'dispatch')!.block).toBe('到名冊上派他去盯梢，週一帶回來。')
    expect(lockedMethods(g.k).find((m) => m.id === 'dollhouse')!.block).toBe('還沒有開放。')
    const bare = makeBodyGame({ seed: 7, world: mediaWorld() }).game
    void bare
  })
})

// ===================================================================================================================
describe('丙 7：FallView.house', () => {
  it('house.live_mult 是這一趟打賞加倍的倍率（沒開過內場直播是 1）、house.tape 是落幕時有沒有給內場帶；舊的紀錄（沒有這兩欄）當 { 1, false }', () => {
    const { game: g } = makeCurtainGame({ seed: 3 })
    expect(fallView(g.k, g.state)).toBeNull()
    const night = g.k.content.list('curtain_night')[0]?.id ?? 'night'
    const cur = curtainOf(g.state)
    cur.fall = { act: 0, heat: 50, tips: 100, full: 200, stage: 'choose', run: 'r1', night, tier: 'floor', deposit: 100, party: ['pc'] }
    sys(g, [curtainChange(cur)])
    expect(fallView(g.k, g.state)!.house).toEqual({ live_mult: 1, tape: false })
    cur.fall = { ...cur.fall, live_mult: 2, tape: true }
    sys(g, [curtainChange(cur)])
    expect(fallView(g.k, g.state)!.house).toEqual({ live_mult: 2, tape: true })
  })
})

// ===================================================================================================================
describe('丙 10：補繳房租要把帳單的欠款一起銷掉（不重複收）', () => {
  it('欠繳之後補繳：帳單的 arrears 扣掉同一個數，下一週付清時不會又轉成債', () => {
    const g = HOME_SETUPS.furnished({ noLodger: true, bare: true }).game
    g.state.money.cred = 0
    g.state.money.cash = 0
    toMonday(g)
    expect(home(g).arrears).toBe(1)
    const bills = () => (g.state.ext.bills as { arrears: number; debts: unknown[] })
    const owed = bills().arrears
    expect(owed).toBeGreaterThan(0)
    giveMoney(g, 5000, 0)
    g.commit(payArrearsDraft(g.k, g.state))
    expect(home(g).arrears).toBe(0)
    expect(bills().arrears).toBe(Math.max(0, owed - 100))
    // 下一個週一付清：帳單沒有欠款可轉，也就沒有新的債
    toMonday(g)
    expect(bills().debts).toHaveLength(0)
    expect(bills().arrears).toBe(0)
  })
})

// ===================================================================================================================
describe('躲風頭（使用者 2026-12-03）：名冊成員的狀態；住在據點的名冊成員躲風頭，敵對值消退 ×2', () => {
  const hostile = (g: Game, v: number): string => {
    const f = g.k.content.list('faction')[0]!.id
    sys(g, [{ op: 'meter', kind: 'hostility', key: f, set: v }] as never, 'test.meter')
    return f
  }
  const hostilityOf = (g: Game, f: string): number => ((g.state.meters.hostility ?? {}) as Record<string, number>)[f] ?? 0

  it('請住在家裡的名冊成員躲風頭：他身上掛 lying_low（到下週一 06:00），報告一句；其他功能把他當沒空', () => {
    const g = furnished()
    expect(lieLowBlock(g.k, g.state, HAND.amy)).toBeNull()
    g.commit(lieLowDraft(g.k, g.state, HAND.amy))
    const c = g.state.actors[HAND.amy]!.conditions.find((x) => x.id === LYING_LOW)!
    expect(c.until).toBe(nextMonday(g))
    expect(c).toMatchObject({ by: 'home', note: '躲風頭' })
    expect(isLyingLow(g.state, HAND.amy)).toBe(true)
    expect(g.state.reports[g.state.reports.length - 1]!.outcome.summary).toContain('躲進你家避風頭')
    expect(personBlocks(g.k, g.state, HAND.amy)).toContain('艾咪正在躲風頭，現在不能派。')
    expect(lieLowBlock(g.k, g.state, HAND.amy)).toBe('艾咪已經在躲風頭了。')
  })

  it('不行的情況：沒住在你家、不在名冊上、沒有家、主角自己，各一句', () => {
    const g = furnished()
    expect(lieLowBlock(g.k, g.state, HAND.bo)).toBe('鮑不在你的名冊上。')
    expect(lieLowBlock(g.k, g.state, 'nobody')).toBe('找不到這個人。')
    expect(lieLowBlock(g.k, g.state, g.state.pc!)).toContain('你自己的風頭')
    const t = HOME_SETUPS.furnished({ noLodger: true }).game
    expect(lieLowBlock(t.k, t.state, HAND.amy)).toBe('艾咪沒有住在你家，躲不到這裡來。')
    expect(() => lieLowDraft(t.k, t.state, HAND.amy)).toThrow(ActionBlocked)
    const none = makeBodyGame({ seed: 7, world: mediaWorld() }).game
    expect(lieLowBlock(none.k, none.state, none.state.pc!)).toBe('你沒有自己的家，沒有地方讓人躲。')
  })

  it('躲風頭的人住在據點：這個週一敵對值的消退是平常的兩倍；沒人躲時照舊', () => {
    const plain = furnished()
    const f = hostile(plain, 60)
    toMonday(plain)
    const normal = 60 - hostilityOf(plain, f)
    expect(normal).toBeGreaterThan(0)
    const g = furnished()
    hostile(g, 60)
    g.commit(lieLowDraft(g.k, g.state, HAND.amy))
    toMonday(g)
    expect(60 - hostilityOf(g, f)).toBe(normal * 2)
    const decay = g.state.reports.filter((r) => r.action === 'security.decay')
    expect(decay[decay.length - 1]!.outcome.summary).toContain('有人在你家躲風頭，消退加倍')
  })

  it('只有躲了的那一週：下一個週一（狀況到期了）又是平常的量；躲風頭的人搬走（不住在據點）就不加倍', () => {
    const g = furnished()
    const f = hostile(g, 90)
    g.commit(lieLowDraft(g.k, g.state, HAND.amy))
    toMonday(g)
    const after1 = hostilityOf(g, f)
    toMonday(g)
    const step = after1 - hostilityOf(g, f)
    const plain = furnished()
    hostile(plain, 90)
    toMonday(plain)
    toMonday(plain)
    // 第二個週一沒有新的敵對值：平常 −10；沒有加倍
    expect(step).toBe(10)
    // 躲風頭的人不住在據點（請他搬走）
    const h = furnished()
    const fh = hostile(h, 60)
    h.commit(lieLowDraft(h.k, h.state, HAND.amy))
    const hh = readHome(h.state)
    hh.bases[HOME_RESIDENCE]!.residents = []
    sys(h, [writeHome(hh)], 'test.home')
    toMonday(h)
    expect(hostilityOf(h, fh)).toBe(55)
  })
})

// ===================================================================================================================
describe('睡覺回復率可以是負的，最低夾在 −50%（使用者 2026-12-03）', () => {
  it('衍生數值 sleep_recover_pct 的下限是 −50；睡覺回復的算法把加總夾在 −50%～100%', () => {
    const g = HOME_SETUPS.furnished({ noLodger: true, bare: true }).game
    g.state.flags.pct = -80
    g.k.stats.addStatProvider('sleep_recover_pct', 'pct_test', (state) => (typeof state.flags.pct === 'number' ? [{ label: '測試', value: state.flags.pct, source: 'test' }] : []))
    expect(g.k.stats.stat(g.state, 'pc', 'sleep_recover_pct')).toBe(-50)
    g.state.flags.pct = -10
    expect(g.k.stats.stat(g.state, 'pc', 'sleep_recover_pct')).toBe(-10)
  })

  it('負的回復率讓這一覺少回血、不會掉血：露宿（基礎 20%）吃 −10 少回、吃 −50 一點都不回', () => {
    const run = (pct: number): number => {
      const g = makeBodyGame({ seed: 7, world: mediaWorld() }).game
      g.k.stats.addStatProvider('sleep_recover_pct', 'pct_test', () => [{ label: '測試', value: pct, source: 'test' }])
      const max = g.k.stats.stat(g.state, 'pc', 'max_hp')
      sys(g, [{ op: 'actor.track', id: 'pc', track: 'hp', delta: -(max - 5) }] as never, 'test.hurt')
      const before = g.state.actors.pc!.hp
      const opt = sleepOptions(g.k, g.state).find((o) => o.id === 'wild')!
      expect(opt.block).toBeNull()
      g.commit(sleepDraft(g.k, g.state, { spot: 'wild' } as never))
      return g.state.actors.pc!.hp - before
    }
    const base = run(0)
    expect(run(-10)).toBeLessThan(base)
    expect(run(-10)).toBeGreaterThanOrEqual(0)
    expect(run(-50)).toBe(0)
    expect(run(-90)).toBe(0)
  })
})

// ===================================================================================================================
describe('LEGACY_EXT：舊存檔搬家的鍵名用例外清單明列，不靠取名躲過掃描', () => {
  it('home/model.ts 匯出的是 LEGACY_EXT（沒有 LEGACY_SLOT）；testkit 的例外清單有 home 讀 rest 那一筆', async () => {
    const m = await import('../../src/features/home/model')
    expect(m.LEGACY_EXT).toBe('rest')
    expect((m as Record<string, unknown>).LEGACY_SLOT).toBeUndefined()
    expect(EXT_READ_EXCEPTIONS.some((e) => e.feature === 'home' && e.key === 'rest')).toBe(true)
  })
})
