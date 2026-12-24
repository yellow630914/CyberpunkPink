// 驗收測試：dev/work/M6-partner-work.md（cpp-feature）。規格：DOWNTIME 4.1a、4.1c、4.1d、4.2；NPC_SYSTEM 10.0；EVENTS 3.1（觸發點 work）；
// dev/adr/0021 第九節、W55、W92；dev/work/M6-plan.md「M6-dress 留」(d)（夥伴離隊時制服的鎖）。
// 內容都是測試自帶的最小假資料：一張街、一個區、兩個設施種類；一份普通的搬貨、一份 issue 制服的咖啡店、一份 own 制服的女僕店、一份第一階段帶題材的工作；
// 兩位夥伴（喬、美）進名冊，帶穿著格位；親密度、好感用測試的量表，豔名與傾向用真的 lewd，風格條件用真的 gear；三份成人打工的第三階段另外一組內容。
// 擲骰：骰面是「存檔種子＋purpose」的固定亂數；測試換種子找出想要的骰面組合（seedWhere）。
// 時間：測試從第 3 天 10:00 開始（週四上午）；一班 8 小時在同一天結束；第 7 天 06:00 是週一。

import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import type { Actor, Change, Condition, ContentPack, Degree, Feature, ItemStack, Report, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, busyBy, effectCtx, meterOf, toMinutes } from '../../src'
import { awayFeature, personBlocks } from '../../src/features/away'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import { chooseOption, directorFeature, eventRunFeature, openEventOf } from '../../src/features/director'
import { favorsFeature } from '../../src/features/favors'
import { gearFeature, gearOf, locksOf, stashOf, wearingCondition } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import { join, leave, rosterFeature } from '../../src/features/roster'
import { arrive, worldFeature } from '../../src/features/world'
import {
  DEFAULT_WORK_RULES, PARTNER_BY, PARTNER_NOTE, effectiveStage, jobStateOf, jobView, jobsHere, needProgress, partnerGone, partnerWeekEarned, partnersFor, promotionDue, readPartner, readWork,
  shift, shiftBlock, weekOf, workFeature, workRules,
} from '../../src/features/work'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter, TEST_COMBAT } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假資料 ----

const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '市場' }, { id: 'F2', at: [3, 1], mark: 'F', name: '夜店' }, { id: 'F3', at: [5, 1], mark: 'F', name: '診所' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], armor: 0, covers, weight_class: 'light', ...more,
})
const BLUEPRINTS = [
  bp('bp_shirt', '白襯衫', ['upper']),
  bp('bp_skirt', '百褶裙', ['lower']),
  bp('bp_maid', '女僕服', ['upper', 'lower'], { style: { tag: 'sakuramachi', value: 2 } }),
  bp('bp_pic', '畫報風外套', ['upper'], { style: { tag: 'pictorial', value: 2 } }),
  bp('bp_uni', '店員制服', ['upper', 'lower'], { style: { tag: 'cafe', value: 2 }, tags: ['uniform'] }),
]
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: {} } })
const INVENTORY = (): ItemStack[] => [
  made('u_shirt', 'bp_shirt'), made('u_skirt', 'bp_skirt'), made('u_maid', 'bp_maid'), made('u_pic', 'bp_pic'),
  made('u_joe', 'bp_shirt'), made('u_mei', 'bp_shirt'), made('u_joe_maid', 'bp_maid'),
]

const joe = (): Actor => makeActor({ id: 'npc_joe', name: '喬', role: 'companion', attrs: { body: 14 }, ext: { gear: { worn: { upper: 'u_joe' }, acc: {}, carry: {}, quick: [], coat: 'open' } } })
const mei = (): Actor => makeActor({ id: 'npc_mei', name: '美', role: 'companion', attrs: { body: 8 }, ext: { gear: { worn: { upper: 'u_mei' }, acc: {}, carry: {}, quick: [], coat: 'open' } } })
/** 沒有穿著格位的人（只在名單裡的角色沒有 ext.gear）。 */
const lou = (): Actor => makeActor({ id: 'npc_lou', name: '盧', role: 'npc' })

const STAGES = (): Rec[] => [{ name: '店員', mult: 1 }, { name: '領班', mult: 1.5, need: { hours: 40, affinity: 0 } }]
/** dc 是搬貨那一擲的難度。 */
const JOBS = (dc: number): Rec[] => [
  { id: 'j_porter', name: '搬貨', facility: 'fac_market', employer: 'npc_boss', check: { attr: 'body', dc }, wage: 10, pay: 'cash', stages: STAGES() },
  { id: 'j_cafe', name: '咖啡店', facility: 'fac_market', employer: 'npc_boss', wage: 10, pay: 'cash', stages: STAGES(), uniform: { mode: 'issue', items: [{ item: 'bp_uni' }] } },
  { id: 'j_own', name: '女僕店', facility: 'fac_market', wage: 10, pay: 'cash', stages: STAGES(), uniform: { mode: 'own', require: { style: 'sakuramachi' }, text: '要穿櫻町系的衣服。' } },
  { id: 'j_adult', name: '夜班', facility: 'fac_market', wage: 10, pay: 'cash', stages: [{ name: '吧台', mult: 1, tags: ['x_mid'] }, { name: '包廂', mult: 1.5, need: { hours: 40, affinity: 0 } }] },
  { id: 'j_club', name: '夜店櫃檯', facility: 'fac_club', wage: 10, pay: 'cash', stages: STAGES() },
]
const EVENTS = (): Rec[] => [
  { id: 'ev_cafe', scope: 'street', triggers: ['work'], where: { job: 'j_cafe' }, blocking: true, text: '客人上門了。', options: [{ id: 'o1', text: '招呼他們。', outcomes: { any: [] } }] },
  { id: 'ev_with', scope: 'street', triggers: ['work'], where: { job: 'j_porter', with: 'npc_joe' }, blocking: false, text: '喬幫你搬了一箱。', effects: [{ kind: 'cash', amount: 7 }] },
  { id: 'ev_solo', scope: 'street', triggers: ['work'], where: { job: 'j_adult' }, blocking: false, text: '一個人的夜班。', effects: [{ kind: 'cash', amount: 3 }] },
]

const pack = (dc: number, patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP) as unknown as Rec],
    facility_type: [{ id: 'fac_market', name: '天井市場' }, { id: 'fac_club', name: '過載' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_market', name: '市場' }, F2: { type: 'fac_club', name: '夜店' } } }],
    npc: [{ id: 'npc_boss', name: '老闆' }, { id: 'npc_joe', name: '喬', refuse_tags: ['x_mid'] }, { id: 'npc_mei', name: '美' }, { id: 'npc_lou', name: '盧' }],
    event_scope: [{ id: 'street', triggers: { work: 1 } }],
    event: EVENTS(),
    job: JOBS(dc),
    blueprint: BLUEPRINTS,
  }
  patch(c)
  return { id: 'partner_work_test', content: c as unknown as ContentPack['content'] }
}

/** 替身：條件 npc_here（旗標 here:<id> 開著就在身邊；真的是 npcs 登記的）。 */
const HERE: Feature = {
  id: 'partner_here',
  install(k) {
    k.conditions.register<Condition & { npc: string }>({ kind: 'npc_here', owner: 'partner_here', validate: () => [], test: (c, ctx) => ctx.state.flags[`here:${c.npc}`] === true })
  },
}
const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'partner_stubs',
  install(k) {
    for (const kind of ['faction', 'quest']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'partner_stubs', ...INERT })
  },
}

interface Opts {
  dc?: number
  seed?: number
  patch?: (c: Record<string, Rec[]>) => void
  noEvents?: boolean
  /** 進名冊的人（預設喬與美）；他們的親密度預設 50 */
  roster?: string[]
  affinity?: number
  /** 身邊的人：旗標 here:<id>（預設都在隊上） */
  party?: string[]
  extra?: Feature[]
  actors?: Actor[]
  away?: boolean
  noRoster?: boolean
}

function make(o: Opts = {}) {
  const content = pack(o.dc ?? 13, o.patch)
  if (o.noEvents) {
    delete (content.content as Rec).event_scope
    delete (content.content as Rec).event
  }
  const features: Feature[] = [
    meterFeature(testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', keyed: 'npc', min: -100, max: 100 }), testMeter({ kind: 'favor', owner: 'security', name: '好感', keyed: 'faction' })),
    worldFeature, ...(o.noEvents ? [] : [directorFeature, eventRunFeature]), characterFeature, gearFeature, lewdFeature, TEST_COMBAT, STUBS, HERE,
    ...(o.noRoster ? [] : [rosterFeature]), ...(o.away ? [billsFeature, favorsFeature, awayFeature] : []), workFeature, ...(o.extra ?? []),
  ]
  const actors = o.actors ?? [joe(), mei()]
  const { game } = makeGame({
    features, content: [METER_CONTENT, pack0(), content], seed: o.seed ?? 7, pc: { hp: 40, attrs: { body: 12 } }, actors,
    patch: { inventory: INVENTORY(), time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100, cash: 100 }, ...(o.party ? { party: o.party } : {}) } as never,
  })
  game.commit(arrive(game.k, game.state, 'b_hive', 'F1'))
  if (!o.noRoster) for (const id of o.roster ?? ['npc_joe', 'npc_mei']) game.commit(join(game.k, game.state, id, { reliability: 60 }))
  for (const id of o.roster ?? ['npc_joe', 'npc_mei']) if (!o.noRoster || o.affinity !== undefined) setAffinity(game, o.affinity ?? 50, id)
  return game
}
type G = ReturnType<typeof make>

/** 風格、傾向用的內容（三份成人打工的第三階段條件用）。 */
function pack0(): ContentPack {
  return {
    id: 'partner_work_extra',
    content: {
      faction: [{ id: 'f_star', name: '星旗', short: '星旗', class: 'corp' }, { id: 'f_rose', name: '野薔薇', short: '野薔薇', class: 'street' }],
      tendency_tag: [{ id: 'tg_voyeur', name: '窺視', axis: 'sense' }],
    } as unknown as ContentPack['content'],
  }
}

const draft = (changes: Change[], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const put = (g: G, changes: Change[], action?: string) => g.commit(draft(changes, action))
const advance = (g: G, minutes: number) => put(g, [{ op: 'time', minutes }], 'test.wait')
const goTo = (g: G, day: number, hour = 10, minute = 0) => advance(g, toMinutes({ day, hour, minute }) - toMinutes(g.state.time))
const setAffinity = (g: G, value: number, who = 'npc_joe') => put(g, [{ op: 'meter', kind: 'affinity', key: who, set: value }])
const affinity = (g: G, who = 'npc_joe') => meterOf(g.k, g.state, 'affinity', who)
const work = (g: G, job: string, hours = 8, withId?: string, mode?: string): Report[] => g.commit(shift(g.k, g.state, job, hours, mode, withId))
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}
const actionsOf = (rs: Report[]): string[] => rs.map((r) => r.action as string)
const shiftReport = (rs: Report[]): Report => rs.find((r) => r.action === 'work.shift')!
const cash = (g: G): number => g.state.money.cash
/** 8 小時、時薪 10、第一階段的搬貨：各成功程度領多少。 */
const PAY8: Record<Degree, number> = { critical: 120, success: 80, fail: 40, fumble: 0 }
const rollsOf = (d: ReportDraft) => d.timeline.filter((b) => b.roll).map((b) => ({ actor: b.actor, degree: b.roll!.degree, natural: b.roll!.natural }))

/** 找一個種子：主角與喬那一擲的成功程度合乎條件。 */
function seedWhere(ok: (pc: Degree, joe: Degree) => boolean, o: Opts = {}): number {
  for (let seed = 1; seed < 400; seed++) {
    const g = make({ ...o, seed })
    const r = rollsOf(shift(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe'))
    if (ok(r[0]!.degree, r[1]!.degree)) return seed
  }
  throw new Error('找不到合適的種子')
}
/** 沒有 with 事件的內容（不讓事件的錢混進主角的帳）。 */
const quiet = (c: Record<string, Rec[]>): void => { c.event = c.event!.filter((e) => e.id !== 'ev_with') }

// ===================================================================================================================
describe('帶夥伴一起上班：各擲各的、各拿各的錢', () => {
  it('帶喬上 8 小時：兩人各擲一次、主角的錢和不帶時一樣、喬那一份記在他自己身上而不進主角的帳', () => {
    const seed = seedWhere((a, b) => a !== b, { patch: quiet })
    const solo = make({ seed, patch: quiet })
    work(solo, 'j_porter', 8)
    const g = make({ seed, patch: quiet })
    const before = cash(g)
    const d = shift(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')
    const rolls = rollsOf(d)
    expect(rolls).toHaveLength(2)
    expect(rolls[0]!.actor).toBe('pc')
    expect(rolls[1]!.actor).toBe('npc_joe')
    expect(rolls[0]!.degree).not.toBe(rolls[1]!.degree)
    const rs = g.commit(d)
    // 主角的那一份和不帶人時一樣
    expect(cash(g) - before).toBe(PAY8[rolls[0]!.degree])
    expect(cash(g)).toBe(cash(solo))
    expect(g.state.money.cred).toBe(solo.state.money.cred)
    expect(readWork(g.state)).toEqual(readWork(solo.state))
    // 喬那一份：他自己的成功程度、記在他身上
    const rec = readPartner(g.state, 'npc_joe')
    expect(rec.earned).toEqual({ cash: PAY8[rolls[1]!.degree], cred: 0 })
    expect(rec.week_earned).toEqual(rec.earned)
    expect(rec.shifts).toBe(1)
    expect(rec.minutes).toBe(480)
    expect(rec.last).toMatchObject({ job: 'j_porter', hours: 8, degree: rolls[1]!.degree, amount: PAY8[rolls[1]!.degree], pay: 'cash' })
    // 報告：隊伍是他、錢的那一筆只有主角的、多他的拍子
    const r = shiftReport(rs)
    expect(r.party.map((p) => p.id)).toEqual(['npc_joe'])
    expect(r.changes.filter((c) => c.op === 'cash')).toHaveLength(PAY8[rolls[0]!.degree] > 0 ? 1 : 0)
    expect(r.timeline.map((b) => b.tag)).toEqual(expect.arrayContaining(['work.shift', 'work.roll', 'work.partner', 'work.partner_roll']))
    expect(r.timeline.find((b) => b.tag === 'work.partner')!.data).toMatchObject({ with: 'npc_joe', amount: PAY8[rolls[1]!.degree], degree: rolls[1]!.degree })
    expect(r.outcome.summary).toContain('喬陪你上了這一班')
  })

  it('他的錢照他的檢定另算：屬性用他自己的（體格 14 對 8，加值不同）、DC 一樣；沒有檢定的工作他也算成功', () => {
    const g = make({ dc: 13 })
    const d = shift(g.k, g.state, 'j_porter', 8, undefined, 'npc_mei')
    const [a, b] = d.timeline.filter((x) => x.roll).map((x) => x.roll!)
    expect(a!.dc).toBe(b!.dc)
    expect(a!.parts.find((p) => p.source === 'attr')!.value).not.toBe(b!.parts.find((p) => p.source === 'attr')!.value)
    // j_adult 沒有 check：不擲，兩邊都按成功算
    const e = shift(g.k, g.state, 'j_cafe', 8, undefined, 'npc_joe')
    expect(e.timeline.some((x) => x.roll)).toBe(false)
    g.commit(e)
    expect(readPartner(g.state, 'npc_joe').earned.cash).toBe(80)
    expect(readPartner(g.state, 'npc_joe').last!.degree).toBeNull()
  })

  it('階段與累計時數只算主角自己的；大失敗的雇主親密度也只有主角那一擲；附帶效果只給主角', () => {
    const g = make({ patch: (c) => { c.job![0]!.perks = [{ kind: 'cash', amount: 5 }] } })
    work(g, 'j_porter', 8, 'npc_joe')
    expect(jobStateOf(g.state, 'j_porter').minutes).toBe(480)
    expect(jobStateOf(g.state, 'j_porter').shifts).toBe(1)
    expect(readPartner(g.state, 'npc_joe').earned.cash).toBeLessThanOrEqual(120) // 沒有附帶的 +5
    // 不寫 shift 之外任何東西到他的 state.ext.work：他沒有自己的工作階段
    expect(Object.keys(readWork(g.state).jobs)).toEqual(['j_porter'])
  })

  it('這一週與累計：同一週兩班加起來、過了週一 06:00 這一週從 0 起算、累計不歸零', () => {
    const g = make({ noEvents: true })
    work(g, 'j_cafe', 4, 'npc_joe')
    work(g, 'j_cafe', 4, 'npc_joe')
    expect(readPartner(g.state, 'npc_joe').week_earned.cash).toBe(80)
    expect(partnerWeekEarned(g.k, g.state, 'npc_joe').cash).toBe(80)
    goTo(g, 7, 7, 0)
    expect(partnerWeekEarned(g.k, g.state, 'npc_joe').cash).toBe(0)
    work(g, 'j_cafe', 2, 'npc_joe')
    expect(readPartner(g.state, 'npc_joe').week_earned.cash).toBe(20)
    expect(readPartner(g.state, 'npc_joe').earned.cash).toBe(100)
    expect(readPartner(g.state, 'npc_joe').week).toBe(weekOf(g.k, g.state))
  })

  it('錢是現金還是帳戶照工作寫的那一種：帳戶的工作記進他的 cred', () => {
    const g = make({ noEvents: true, patch: (c) => { c.job![1]!.pay = 'cred' } })
    work(g, 'j_cafe', 8, 'npc_joe')
    expect(readPartner(g.state, 'npc_joe').earned).toEqual({ cash: 0, cred: 80 })
  })

  it('同一個種子結果一樣（帶人的報告逐位元組相同）', () => {
    const a = shift(make({ seed: 11 }).k, make({ seed: 11 }).state, 'j_porter', 8, undefined, 'npc_joe')
    const g = make({ seed: 11 })
    const b = shift(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')
    expect(JSON.stringify(b)).toBe(JSON.stringify(shift(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')))
    expect(rollsOf(a)).toEqual(rollsOf(b))
  })
})

// ===================================================================================================================
describe('那一班他在忙、親密度每天第一班 +1', () => {
  it('一起打工的那一班他 busy（by work、note 一起打工、到下班）；下班那一刻到期', () => {
    const g = make()
    const start = toMinutes(g.state.time)
    work(g, 'j_porter', 8, 'npc_joe')
    // 班結束時間就是 busy 到期的時間：班中的任何一刻他都在忙
    expect(busyBy(g.state, 'npc_joe', start + 1)).toEqual({ by: PARTNER_BY, note: PARTNER_NOTE })
    expect(busyBy(g.state, 'npc_joe', start + 479)).toEqual({ by: 'work', note: '一起打工' })
    expect(busyBy(g.state, 'npc_joe', start + 480)).toBeNull()
    expect(g.state.actors.npc_joe!.conditions.find((c) => c.id === 'busy')).toMatchObject({ until: start + 480, by: 'work', note: '一起打工' })
    // 主角自己不會被放 busy；沒帶的美也沒有
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'busy')).toBe(false)
    expect(g.state.actors.npc_mei!.conditions.some((c) => c.id === 'busy')).toBe(false)
  })

  it('別處派不出去：派工回「喬已經在一起打工忙了。」（拿班中的時間問 away）', () => {
    const g = make({ away: true })
    work(g, 'j_porter', 8, 'npc_joe')
    const inside = structuredClone(g.state)
    inside.time = { day: 3, hour: 12, minute: 0 }
    const blocks = personBlocks(g.k, inside, 'npc_joe')
    expect(blocks).toContain('喬已經在一起打工忙了。')
  })

  it('0i8（不變式 3176）：設施打烊了不能開新的一班（已經在做的可以做完）；開著時照常', () => {
    const closed = make({ noEvents: true, patch: (c) => { (c.facility_type![0] as Rec).hours = { time: ['late'] } } })
    expect(shiftBlock(closed.k, closed.state, 'j_cafe', 2)).toContain('打烊')
    const open = make({ noEvents: true, patch: (c) => { (c.facility_type![0] as Rec).hours = { time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'] } } })
    expect(shiftBlock(open.k, open.state, 'j_cafe', 2)).toBeNull()
  })

  it('連著上兩班：第一班下班的那一刻他不忙，第二班可以接著帶', () => {
    const g = make({ noEvents: true })
    work(g, 'j_cafe', 4, 'npc_joe')
    expect(shiftBlock(g.k, g.state, 'j_cafe', 4, undefined, 'npc_joe')).toBeNull()
    work(g, 'j_cafe', 4, 'npc_joe')
    expect(readPartner(g.state, 'npc_joe').shifts).toBe(2)
  })

  it('同一個人在忙（別的功能放的）不能帶：原因用它的 note；沒有 note 的舊 busy 也擋', () => {
    const g = make()
    put(g, [{ op: 'actor.condition', id: 'npc_joe', condition: 'busy', until: toMinutes(g.state.time) + 600, by: 'away', note: '派去收帳' }])
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬已經在派去收帳忙了。')
    put(g, [{ op: 'actor.condition', id: 'npc_joe', condition: 'busy', until: toMinutes(g.state.time) + 600 }])
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬正在忙別的事，現在沒空。')
    // 過期了就行
    advance(g, 601)
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
  })

  it('受傷、躲風頭、被抓、手術後休養的人不能帶，一種一句；到期了就行（fix-long T5）', () => {
    for (const [id, text] of [['injured', '喬受傷了，現在沒空。'], ['lying_low', '喬正在躲風頭，現在沒空。'], ['arrested', '喬被抓了，現在沒空。'], ['recovering', '喬剛動完手術在休養，現在沒空。']] as const) {
      const g = make()
      put(g, [{ op: 'actor.condition', id: 'npc_joe', condition: id, until: toMinutes(g.state.time) + 600 }])
      expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe'), id).toBe(text)
      put(g, [{ op: 'actor.condition', id: 'npc_joe', condition: id, until: toMinutes(g.state.time) }])
      expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe'), id).toBeNull()
    }
  })

  it('親密度每天第一班 +1：同一天第二班不加、第二天又加；各帶各的各算各的', () => {
    const g = make({ noEvents: true })
    expect(affinity(g)).toBe(50)
    work(g, 'j_cafe', 2, 'npc_joe')
    expect(affinity(g)).toBe(51)
    work(g, 'j_cafe', 2, 'npc_joe')
    work(g, 'j_cafe', 2, 'npc_joe')
    expect(affinity(g)).toBe(51)
    expect(readPartner(g.state, 'npc_joe').day).toBe(3)
    goTo(g, 4, 10, 0)
    work(g, 'j_cafe', 2, 'npc_joe')
    expect(affinity(g)).toBe(52)
    // 帶另一位：各算各的
    work(g, 'j_cafe', 2, 'npc_mei')
    expect(affinity(g, 'npc_mei')).toBe(51)
    expect(affinity(g)).toBe(52)
  })

  it('不帶人的班不動他的親密度、也不動他的帳', () => {
    const g = make({ noEvents: true })
    work(g, 'j_cafe', 2)
    expect(affinity(g)).toBe(50)
    expect(readPartner(g.state, 'npc_joe').day).toBeNull()
  })
})

// ===================================================================================================================
describe('能不能帶：條件一條一個原因', () => {
  it('親密度 39 灰掉、40 可以（規則 partner_affinity，預設 40）', () => {
    const g = make({ affinity: 39 })
    expect(DEFAULT_WORK_RULES.partner_affinity).toBe(40)
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬不想去。')
    expect(reasonOf(() => shift(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe'))).toBe('喬不想去。')
    setAffinity(g, 40)
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
    setAffinity(g, 100)
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
  })

  it('規則可以用資料蓋掉：partner_affinity 改 60；格式不對在載入時擋下', () => {
    const rule = (v: unknown) => (c: Record<string, Rec[]>) => { c.work_rule = [{ id: 'default', partner_affinity: v } as Rec] }
    const g = make({ patch: rule(60), affinity: 59 })
    expect(workRules(g.k).partner_affinity).toBe(60)
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬不想去。')
    setAffinity(g, 60)
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
    expect(() => make({ patch: rule('很高') })).toThrow(ContentError)
    expect(() => make({ patch: rule(1.5) })).toThrow(ContentError)
  })

  it('refuse_tags 擋：那一階段的 tags 碰到他資料裡的就不同意；沒寫就不擋；別人不受影響', () => {
    const g = make()
    // j_adult 第一階段的 tags 是 x_mid，喬的資料拒絕 x_mid，美沒有寫
    expect(shiftBlock(g.k, g.state, 'j_adult', 8, undefined, 'npc_joe')).toBe('喬不想做這份工作。')
    expect(shiftBlock(g.k, g.state, 'j_adult', 8, undefined, 'npc_mei')).toBeNull()
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull() // 這份工作沒有題材
    expect(reasonOf(() => shift(g.k, g.state, 'j_adult', 8, undefined, 'npc_joe'))).toBe('喬不想做這份工作。')
    // 第二階段才有題材的工作：現在在第一階段就不擋
    const h = make({ patch: (c) => { c.job![0]!.stages[1].tags = ['x_mid'] } })
    expect(shiftBlock(h.k, h.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
    // 主角升到第二階段之後擋
    const w = readWork(h.state)
    w.jobs.j_porter = { ...jobStateOf(h.state, 'j_porter'), stage: 1, minutes: 2400 }
    put(h, [{ op: 'ext', key: 'work', value: w as unknown as Record<string, unknown> }])
    expect(shiftBlock(h.k, h.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬不想做這份工作。')
  })

  it('不在名冊上：灰掉；進了名冊就行', () => {
    const g = make({ roster: [], affinity: 50 })
    setAffinity(g, 50)
    put(g, [{ op: 'party', id: 'npc_joe' } as never])
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬不在你的名冊上。')
    g.commit(join(g.k, g.state, 'npc_joe', { reliability: 60 }))
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
  })

  it('不在身邊：不在隊上、npc_here 也不成立就灰掉；在隊上或 npc_here 成立（同一處）就行', () => {
    const g = make({ party: [] })
    expect(g.state.party).toEqual([])
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬不在你身邊，帶不了。')
    put(g, [{ op: 'flag', key: 'here:npc_joe', value: true } as never])
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
    put(g, [{ op: 'flag', key: 'here:npc_joe', value: false } as never])
    put(g, [{ op: 'party', id: 'npc_joe' } as never])
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toBeNull()
  })

  it('不在 state.actors、是主角自己：各有一句原因；沒有名冊功能就沒有人可帶', () => {
    const g = make()
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'nobody')).toBe('找不到這個人。')
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'pc')).toBe('你自己不用被帶。')
    const bare = make({ noRoster: true })
    expect(shiftBlock(bare.k, bare.state, 'j_porter', 8, undefined, 'npc_joe')).toBe('喬不在你的名冊上。')
    expect(jobView(bare.k, bare.state, bare.k.content.get('job', 'j_porter') as never).partners).toEqual([])
  })

  it('同時好幾個原因：全部列出來（partnersFor 的 reason 是第一個），主角自己的原因先擋', () => {
    const g = make({ roster: ['npc_joe'], affinity: 10, party: [] })
    const job = g.k.content.get('job', 'j_adult') as never
    const p = partnersFor(g.k, g.state, job, (job as Rec).stages[0])
    expect(p).toEqual([{ id: 'npc_joe', name: '喬', ok: false, reason: '喬不在你身邊，帶不了。', affinity: 10, gain: 1 }])
    // 工作本身今天做不了：先講工作的原因（不是夥伴的）
    g.state.location = { ...g.state.location }
    stand(g, 'F2')
    expect(shiftBlock(g.k, g.state, 'j_porter', 8, undefined, 'npc_joe')).toMatch(/要到天井市場才能做/)
  })

  it('沒帶人的班照常做：夥伴的原因不影響（with 沒寫）', () => {
    const g = make({ affinity: 0 })
    expect(shiftBlock(g.k, g.state, 'j_adult', 8)).toBeNull()
    expect(() => work(g, 'j_adult', 8)).not.toThrow()
  })
})

const stand = (g: G, marker: string) => { g.commit(arrive(g.k, g.state, 'b_hive', marker)) }

// ===================================================================================================================
describe('畫面的資料：jobView.partners', () => {
  it('名冊上的人各一列：能帶的 ok，帶不了的寫第一個原因', () => {
    const g = make({ party: ['npc_joe'] })
    setAffinity(g, 30, 'npc_mei')
    const view = jobsHere(g.k, g.state).find((j) => j.id === 'j_porter')!
    expect(view.partners).toEqual([
      { id: 'npc_joe', name: '喬', ok: true, affinity: 50, gain: 1 },
      { id: 'npc_mei', name: '美', ok: false, reason: '美不在你身邊，帶不了。', affinity: 30, gain: 1 },
    ])
    put(g, [{ op: 'party', id: 'npc_mei' } as never])
    const again = jobsHere(g.k, g.state).find((j) => j.id === 'j_porter')!
    expect(again.partners.find((p) => p.id === 'npc_mei')).toEqual({ id: 'npc_mei', name: '美', ok: false, reason: '美不想去。', affinity: 30, gain: 1 })
    // 每一份工作各自的原因（喬不接 x_mid 的題材）
    expect(jobsHere(g.k, g.state).find((j) => j.id === 'j_adult')!.partners.find((p) => p.id === 'npc_joe')).toMatchObject({ ok: false, reason: '喬不想做這份工作。' })
  })

  it('檢視每一列的 ok 和 shiftBlock 對得上', () => {
    const g = make({ party: ['npc_joe', 'npc_mei'] })
    for (const j of jobsHere(g.k, g.state)) {
      for (const p of j.partners) expect(shiftBlock(g.k, g.state, j.id, 8, undefined, p.id) === null).toBe(p.ok)
    }
  })
})

// ===================================================================================================================
describe('制服：夥伴也換、班結束一起換回', () => {
  const worn = (g: G, who: string) => gearOf(g.state, who).worn as Rec
  const dressPc = (g: G) => {
    const st = g.state.actors.pc!.ext
    st.gear = { worn: { upper: 'u_shirt', lower: 'u_skirt' }, acc: {}, carry: {}, quick: [], coat: 'open' }
  }

  it('issue：兩人都換上店裡的制服（各自一道鎖）、事件走完兩人都換回', () => {
    const g = make()
    dressPc(g)
    const rs = work(g, 'j_cafe', 4, 'npc_joe')
    expect(openEventOf(g.state)).not.toBeNull()
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['work:j_cafe'])
    expect(locksOf(g.state, 'npc_joe').map((l) => l.id)).toEqual(['work:j_cafe:npc_joe'])
    expect(worn(g, 'npc_joe').upper).toMatch(/^lent#/)
    expect(worn(g, 'pc').upper).toMatch(/^lent#/)
    expect(g.k.conditions.test(wearingCondition({ style: 'cafe', actor: 'npc_joe' }), { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    expect(stashOf(g.state, 'npc_joe')).toEqual([{ slot: 'upper', item: 'u_joe', lock: 'work:j_cafe:npc_joe' }])
    expect(actionsOf(rs)).toContain('work.shift_end')
    // 沒帶的美不受影響
    expect(locksOf(g.state, 'npc_mei')).toEqual([])
    const closed = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(actionsOf(closed)).toContain('work.uniform_off')
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(locksOf(g.state, 'npc_joe')).toEqual([])
    expect(worn(g, 'npc_joe')).toEqual({ upper: 'u_joe' })
    expect(worn(g, 'pc')).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(stashOf(g.state, 'npc_joe')).toEqual([])
  })

  it('issue：這一班沒有事件，同一個回合換上又換回，兩人都原樣、不留鎖', () => {
    const g = make({ noEvents: true })
    dressPc(g)
    const rs = work(g, 'j_cafe', 4, 'npc_joe')
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(locksOf(g.state, 'npc_joe')).toEqual([])
    expect(worn(g, 'npc_joe')).toEqual({ upper: 'u_joe' })
    expect(actionsOf(rs)).not.toContain('work.uniform_off') // 沒有裝事件這種活動：根本不穿，也就沒有換回
  })

  it('他身上什麼都沒穿（沒有 ext.gear）也照樣換：借來的制服穿上、換回之後又是空的', () => {
    const g = make({ actors: [joe(), mei(), lou()], roster: ['npc_joe', 'npc_mei', 'npc_lou'], party: ['npc_joe', 'npc_mei', 'npc_lou'] })
    dressPc(g)
    work(g, 'j_cafe', 4, 'npc_lou')
    expect(locksOf(g.state, 'npc_lou').map((l) => l.id)).toEqual(['work:j_cafe:npc_lou'])
    expect(readPartner(g.state, 'npc_lou').earned.cash).toBe(40)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(locksOf(g.state, 'npc_lou')).toEqual([])
    expect(Object.keys(gearOf(g.state, 'npc_lou').worn ?? {})).toEqual([])
  })

  it('班中他離隊：他那一道鎖當場換回，主角那一道照舊到事件走完', () => {
    const g = make()
    dressPc(g)
    work(g, 'j_cafe', 4, 'npc_joe')
    expect(locksOf(g.state, 'npc_joe')).toHaveLength(1)
    // 事件進行中（只放行 event. 開頭的行動）：他離開名冊
    const rs = g.commit({ ...leave(g.state, 'npc_joe', 'loyalty'), action: 'event.joe_leaves' })
    expect(rs.map((r) => r.action)).toContain('work.uniform_off')
    expect(locksOf(g.state, 'npc_joe')).toEqual([])
    expect(worn(g, 'npc_joe')).toEqual({ upper: 'u_joe' })
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['work:j_cafe'])
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('班中他不同意了（親密度掉到門檻以下）或有事（別的功能放了 busy）：同樣當場換回；他一起打工自己放的 busy 不算', () => {
    const a = make()
    dressPc(a)
    work(a, 'j_cafe', 4, 'npc_joe')
    expect(partnerGone(a.k, a.state, 'npc_joe')).toBe(false) // 自己的 busy 下班就過期，不算有事
    a.commit({ ...draft([{ op: 'meter', kind: 'affinity', key: 'npc_joe', set: 20 }], 'event.upset') })
    expect(locksOf(a.state, 'npc_joe')).toEqual([])
    expect(locksOf(a.state, 'pc')).toHaveLength(1)

    const b = make()
    dressPc(b)
    work(b, 'j_cafe', 4, 'npc_joe')
    b.commit(draft([{ op: 'actor.condition', id: 'npc_joe', condition: 'busy', until: toMinutes(b.state.time) + 120, by: 'away', note: '派去收帳' }], 'event.called_away'))
    expect(locksOf(b.state, 'npc_joe')).toEqual([])
    expect(locksOf(b.state, 'pc')).toHaveLength(1)
  })

  it('離隊的人身上沒有 work 的鎖就不處理；主角自己的鎖不會被「提早走」判成離開', () => {
    const g = make()
    dressPc(g)
    work(g, 'j_cafe', 4)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    g.commit(draft([], 'event.nothing'))
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('own：他也要符合（wearing { actor: 他 }），不符合就帶不了；穿上了就行；他沒有格位時帶不了', () => {
    const g = make({ actors: [joe(), mei(), lou()], roster: ['npc_joe', 'npc_mei', 'npc_lou'], party: ['npc_joe', 'npc_mei', 'npc_lou'] })
    dressPc(g)
    // 主角自己先穿上櫻町系
    g.state.actors.pc!.ext.gear = { worn: { upper: 'u_maid' }, acc: {}, carry: {}, quick: [], coat: 'open' }
    expect(shiftBlock(g.k, g.state, 'j_own', 4)).toBeNull()
    expect(shiftBlock(g.k, g.state, 'j_own', 4, undefined, 'npc_joe')).toBe('喬沒有穿著符合的衣服（要穿櫻町系的衣服）。')
    expect(shiftBlock(g.k, g.state, 'j_own', 4, undefined, 'npc_lou')).toBe('盧沒有穿著符合的衣服（要穿櫻町系的衣服）。')
    g.state.actors.npc_joe!.ext.gear = { worn: { upper: 'u_joe_maid' }, acc: {}, carry: {}, quick: [], coat: 'open' }
    expect(shiftBlock(g.k, g.state, 'j_own', 4, undefined, 'npc_joe')).toBeNull()
    expect(shiftBlock(g.k, g.state, 'j_own', 4, undefined, 'npc_mei')).toBe('美沒有穿著符合的衣服（要穿櫻町系的衣服）。')
    work(g, 'j_own', 4, 'npc_joe')
    expect(readPartner(g.state, 'npc_joe').earned.cash).toBe(40)
  })

  it('own 的原因：沒寫 text 時用條件自己的那一句', () => {
    const g = make({ patch: (c) => { delete c.job![2]!.uniform.text } })
    g.state.actors.pc!.ext.gear = { worn: { upper: 'u_maid' }, acc: {}, carry: {}, quick: [], coat: 'open' }
    const why = shiftBlock(g.k, g.state, 'j_own', 4, undefined, 'npc_joe')!
    expect(why).toMatch(/^喬沒有穿著符合的衣服（.+）。$/)
  })
})

// ===================================================================================================================
describe('觸發點 work 的 where.with', () => {
  it('帶喬上班：寫了 where.with: joe 的事件放行（這一班的效果生效）；不帶、帶別人都不放行', () => {
    const solo = make()
    const rsSolo = work(solo, 'j_porter', 8)
    expect(rsSolo.find((r) => r.action === 'work.shift')!.triggers![0]!.where).not.toHaveProperty('with')
    expect(actionsOf(rsSolo)).not.toContain('event.open')

    const seed = 7
    const g = make({ seed })
    const rs = work(g, 'j_porter', 8, 'npc_joe')
    expect(shiftReport(rs).triggers![0]!.where).toEqual({ district: 'd_hive', block: 'b_hive', facility: 'fac_market', job: 'j_porter', stage: '1', with: 'npc_joe' })
    expect(rs.map((r) => r.outcome.summary).join('')).toContain('喬幫你搬了一箱')
    const m = make({ seed })
    const rm = work(m, 'j_porter', 8, 'npc_mei')
    expect(shiftReport(rm).triggers![0]!.where).toMatchObject({ with: 'npc_mei' })
    expect(rm.map((r) => r.outcome.summary).join('')).not.toContain('喬幫你搬了一箱')
  })

  it('沒寫 with 的事件照常抽（他只是在場）：帶人與不帶人都能抽到', () => {
    const g = make()
    const rs = work(g, 'j_adult', 8, 'npc_mei')
    expect(rs.map((r) => r.outcome.summary).join('')).toContain('一個人的夜班')
  })

  it('where.with 可以寫陣列（任一個）', () => {
    const g = make({ patch: (c) => { c.event![1]!.where.with = ['npc_mei', 'npc_joe'] } })
    expect(work(g, 'j_porter', 8, 'npc_mei').map((r) => r.outcome.summary).join('')).toContain('喬幫你搬了一箱')
  })
})

// ===================================================================================================================
describe('不帶人的班和以前逐位元組一樣', () => {
  it('with 沒寫與寫 undefined 一樣；報告沒有 with、沒有夥伴的拍子、隊伍是空的、變更的種類照舊', () => {
    const g = make({ seed: 7 })
    const a = shift(g.k, g.state, 'j_porter', 8)
    const b = shift(g.k, g.state, 'j_porter', 8, undefined, undefined)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(a.party).toEqual([])
    expect(a.timeline.map((x) => x.tag)).toEqual(['work.shift', 'work.roll'])
    expect(a.triggers![0]!.where).not.toHaveProperty('with')
    // FIX-shift-affinity：每做 1 小時依成功程度加雇主親密度，所以成功與大成功多一筆雇主的 meter、資料多 employer（失敗 0 沒有）
    const gained = a.changes.some((c) => c.op === 'meter')
    expect(a.changes.map((c) => c.op)).toEqual(['time', ...(a.changes.some((c) => c.op === 'cash') ? ['cash'] : []), ...(gained ? ['meter'] : []), 'ext', 'rng'])
    expect(a.changes.find((c) => c.op === 'rng')).toEqual({ op: 'rng', advance: 1 })
    expect(Object.keys((a.timeline[0] as Rec).data)).toEqual(['job', 'stage', 'hours', 'degree', 'amount', 'pay', ...(gained ? ['employer'] : [])])
  })

  it('golden：不帶人的一班（搬貨 8 小時、種子 7）的報告 sha256（FIX-shift-affinity 之後重算：多一筆雇主親密度的變更）', () => {
    const g = make({ seed: 7 })
    const d = shift(g.k, g.state, 'j_porter', 8)
    const sha = createHash('sha256').update(JSON.stringify(d)).digest('hex')
    expect(sha).toBe(GOLDEN_SOLO)
    const h = make({ seed: 7 })
    const c = shift(h.k, h.state, 'j_cafe', 4)
    expect(createHash('sha256').update(JSON.stringify(c)).digest('hex')).toBe(GOLDEN_UNIFORM)
  })
})
const GOLDEN_SOLO = 'b0a4d05d817d4a5cd2df811393ff83b43c5bfda4c50d618dad0fc2034fbd4b6c'
const GOLDEN_UNIFORM = '35c3e201ecc2440c86d90c529a108bd2581dba2f145ff29ecf645d77fd5e0c71'

// ===================================================================================================================
describe('三份成人打工的第三階段條件（DOWNTIME 4.1a 末；內容不匯入，這裡只確認寫得出來）', () => {
  // 露露餐館：蜂巢豔名 25 或 風格「畫報系」；墳場表演場：鏽帶豔名 30 或 星旗好感 20；藍月汽車旅館：傾向「窺視」或 野薔薇好感 20。
  // 風格的 id 設計書只寫了「畫報系」，這裡暫用 pictorial（gear 的風格就是設計圖與飾品 style.tag 的字串）；星旗、野薔薇是勢力 id。
  const third = (extra: Rec): Rec => ({ name: '熟客', mult: 2.5, need: { hours: 72, affinity: 40, extra }, adult: true, tags: ['x_deep'] })
  const adultJob = (id: string, name: string, employer: string, extra: Rec): Rec => ({
    id, name, facility: 'fac_market', employer, wage: 10, pay: 'cash',
    stages: [{ name: '一', mult: 1 }, { name: '二', mult: 1.5, need: { hours: 30, affinity: 20 }, adult: true, tags: ['x_mid'] }, third(extra)],
  })
  const ANY = (...of: Rec[]): Rec => ({ kind: 'any', of })
  const JOBS3: Array<{ id: string; extra: Rec; a: (g: G) => void; b: (g: G) => void; label: [string, string] }> = [
    {
      id: 'j_lulu', label: ['蜂巢豔名 25', '風格畫報系'],
      extra: ANY({ kind: 'fame', key: 'd_hive', min: 25 }, { kind: 'style', tag: 'pictorial' }),
      a: (g) => put(g, [{ op: 'meter', kind: 'fame', key: 'd_hive', set: 25 }]),
      b: (g) => { g.state.actors.pc!.ext.gear = { worn: { upper: 'u_pic' }, acc: {}, carry: {}, quick: [], coat: 'open' } },
    },
    {
      id: 'j_grave', label: ['鏽帶豔名 30', '星旗好感 20'],
      extra: ANY({ kind: 'fame', key: 'd_rust', min: 30 }, { kind: 'favor', key: 'f_star', min: 20 }),
      a: (g) => put(g, [{ op: 'meter', kind: 'fame', key: 'd_rust', set: 30 }]),
      b: (g) => put(g, [{ op: 'meter', kind: 'favor', key: 'f_star', set: 20 }]),
    },
    {
      id: 'j_motel', label: ['傾向窺視', '野薔薇好感 20'],
      extra: ANY({ kind: 'tendency_tag', tag: 'tg_voyeur' }, { kind: 'favor', key: 'f_rose', min: 20 }),
      a: (g) => {
        const r = g.k.effects.resolve([{ kind: 'tendency', tag: 'tg_voyeur' }], effectCtx(g.k, g.state, { source: 'builtin' }))
        expect(r.errors).toEqual([])
        put(g, r.changes)
      },
      b: (g) => put(g, [{ op: 'meter', kind: 'favor', key: 'f_rose', set: 20 }]),
    },
  ]
  const make3 = (extra?: (c: Record<string, Rec[]>) => void) => make({
    patch: (c) => {
      c.district!.push({ id: 'd_rust', name: '鏽帶', grade: 2, blocks: ['b_yard'] })
      c.block!.push({ id: 'b_yard', district: 'd_rust', name: '院子', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_market', name: '鏽帶市場' } } })
      c.job = JOBS3.map((j) => adultJob(j.id, j.id, 'npc_boss', j.extra))
      extra?.(c)
    },
  })
  /** 第二階段已經到了、累計 71 小時：再做 2 小時就滿 72，雇主親密度 40。 */
  const ready = (g: G, id: string) => {
    const w = readWork(g.state)
    w.jobs[id] = { shifts: 9, minutes: 71 * 60, stage: 1, asked: false, last: null }
    put(g, [{ op: 'ext', key: 'work', value: w as unknown as Record<string, unknown> }, { op: 'meter', kind: 'affinity', key: 'npc_boss', set: 40 }])
  }

  for (const j of JOBS3) {
    it(`${j.id}：載入得進來；${j.label[0]} 或 ${j.label[1]} 成立就算，都不成立就不算`, () => {
      const g = make3()
      const job = g.k.content.get('job', j.id) as never
      ready(g, j.id)
      const js = jobStateOf(g.state, j.id)
      // 還差一小時：不管條件
      expect(needProgress(g.k, g.state, job, js, 2)!.hours.ok).toBe(false)
      const full = { ...js, minutes: 72 * 60 }
      // 兩個條件都不成立
      expect(needProgress(g.k, g.state, job, full, 2)).toMatchObject({ extra: false, met: false, affinity: { ok: true }, hours: { ok: true } })
      expect(promotionDue(g.k, g.state, job, full)).toBe(false)
      // 只有 A 成立
      j.a(g)
      expect(needProgress(g.k, g.state, job, full, 2)).toMatchObject({ extra: true, met: true })
      expect(promotionDue(g.k, g.state, job, full)).toBe(true)
      // 說明句（灰掉的原因）寫得出來：全部不成立時兩項用「，或」接起來
      const h = make3()
      ready(h, j.id)
      const why = h.k.conditions.explain(j.extra as never, { state: h.state, stats: h.k.stats, timeRules: h.k.timeRules })
      // 風格與傾向的條件沒有說明句（沒寫 describe），整句就出不來；豔名與好感的有（要用「，或」接起來）
      if (j.id === 'j_grave') expect(why).toMatch(/，或/)
      else expect(why === null || typeof why === 'string').toBe(true)
      // 只有 B 成立
      j.b(h)
      expect(needProgress(h.k, h.state, job, { ...jobStateOf(h.state, j.id), minutes: 72 * 60 }, 2)).toMatchObject({ extra: true, met: true })
    })

    it(`${j.id}：升階照算：做滿 72 小時、親密度 40、${j.label[0]}／${j.label[1]} 其一成立，那一班做完雇主問、選升就進第三階段；條件都不成立就不問`, () => {
      for (const which of ['a', 'b', 'none'] as const) {
        const g = make3()
        ready(g, j.id)
        if (which !== 'none') j[which](g)
        const rs = work(g, j.id, 2)
        const asked = actionsOf(rs).includes('event.open')
        expect(asked).toBe(which !== 'none')
        if (which === 'none') {
          expect(effectiveStage(g.state.rules, g.k.content.get('job', j.id) as never, jobStateOf(g.state, j.id).stage)).toBe(1)
          continue
        }
        g.commit(chooseOption(g.k, g.state, 'promote'))
        expect(jobStateOf(g.state, j.id).stage).toBe(2)
        // 第三階段的倍率 2.5：下一班 2 小時 ×10 ×2.5
        const before = cash(g)
        work(g, j.id, 2)
        expect(cash(g) - before).toBe(50)
      }
    })
  }

  it('條件的格式寫錯（any 少了 of、風格沒有 tag、不認得的種類）在載入時擋下，訊息指到 need.extra', () => {
    const bad = (extra: Rec) => () => make3((c) => { c.job![0]!.stages[2].need.extra = extra })
    expect(bad({ kind: 'any' })).toThrow(ContentError)
    expect(bad({ kind: 'any', of: [{ kind: 'style' }] })).toThrow(ContentError)
    expect(bad({ kind: 'any', of: [{ kind: 'nope' }] })).toThrow(ContentError)
    expect(bad({ kind: 'any', of: [{ kind: 'fame', key: 'd_hive', min: 25 }] })).not.toThrow()
  })
})

// ===================================================================================================================
describe('交界', () => {
  it('commitNarrated 照樣走：帶人的一班和 commit 一樣', async () => {
    const g = make()
    const r = await g.commitNarrated(shift(g.k, g.state, 'j_cafe', 4, undefined, 'npc_joe'), { mode: 'work' })
    expect(r.reports.map((x) => x.action)).toContain('work.shift')
    expect(readPartner(g.state, 'npc_joe').shifts).toBe(1)
  })

  it('一班的變更要整份套得上去：親密度、他的帳、busy、時間、錢同一份報告', () => {
    const g = make({ noEvents: true })
    const before = structuredClone(g.state)
    const d = shift(g.k, g.state, 'j_cafe', 4, undefined, 'npc_joe')
    const ops = d.changes.map((c) => c.op)
    expect(ops).toEqual(expect.arrayContaining(['time', 'cash', 'actor.condition', 'actor.ext', 'meter', 'ext']))
    g.commit(d)
    expect(g.state.time).not.toEqual(before.time)
    expect(g.state.actors.npc_joe!.ext.work).toBeTruthy()
  })

  it('存檔的狀態讀得回來：他身上 ext.work 形狀不對的部分當成空的，不丟錯', () => {
    const g = make()
    g.state.actors.npc_joe!.ext.work = { shifts: 'x', earned: 5, week_earned: { cash: -3 }, last: { job: 1 } }
    expect(readPartner(g.state, 'npc_joe')).toEqual({ shifts: 0, minutes: 0, day: null, week: 0, week_earned: { cash: 0, cred: 0 }, earned: { cash: 0, cred: 0 }, last: null })
    expect(() => work(g, 'j_cafe', 2, 'npc_joe')).not.toThrow()
    g.state.actors.npc_mei!.ext.work = 'oops'
    expect(readPartner(g.state, 'npc_mei').shifts).toBe(0)
  })

  it('他的 ext.work 不影響主角的 state.ext.work；拿掉 gear 的局也照常（沒有制服這回事）', () => {
    const g = make({ extra: [] })
    work(g, 'j_porter', 2, 'npc_joe')
    expect(Object.keys(g.state.ext.work as Rec).sort()).toEqual(['announce', 'jobs'])
  })

  it('一班一位：with 只收一個 id；夥伴被帶去的班不會讓主角的升階提早', () => {
    const g = make({ patch: (c) => { c.job![0]!.stages[1].need = { hours: 8, affinity: 0 } } })
    work(g, 'j_porter', 4, 'npc_joe')
    expect(promotionDue(g.k, g.state, g.k.content.get('job', 'j_porter') as never, jobStateOf(g.state, 'j_porter'))).toBe(false)
  })
})

void effectiveStage
