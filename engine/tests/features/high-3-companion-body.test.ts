// 高優先第 3 項（docs/plan/PLAN.md 3.1）的驗收：夥伴（名冊上的人）的療程與手術。
// 規格：CHARACTER 1.3、1.4（療程與手術；原本只做主角，Q37）；核心掛點 body.of、body.patch（dev/adr/0024 D12）；規則表 bodywork_rule 多一段 companion。
// 設計書沒寫夥伴的同意，用近似：他對主角的親密度（npcs 的量表 affinity）要到門檻（療程 40、手術 60，放在規則表 companion.affinity）；他要在名冊上；錢與時間由主角出。
// 內容一律用測試自帶的：療養院用 bodyWorld 的大廳 F3（加 bodywork 欄位）、夥伴是一位固定 NPC（npcs 回答他的身體）加進 state.actors 與名冊。
// 硬規則：全員成年（H5）；不寫血腥與手術過程（H16）。
// 不變式 3696：一個人的身體只歸一個功能管——主角歸 creation、其餘的人歸 npcs（嚴格模式下兩邊不會回答同一個人）；夥伴做療程或手術要在名冊上、
//   對主角的親密度到規則表 companion.affinity 的門檻（他的同意），錢與時間由主角出，療程與休養記在他自己身上，夥伴的長不出主角用的 body_change 與每日事件。
// 跑法：npx vitest run tests/features/high-3-companion-body.test.ts

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Game, Report } from '../../src'
import { ActionBlocked, bodyOf, bodyPatch, toMinutes } from '../../src'
import type { SurgeryPlan } from '../../src/features/bodywork'
import { DEFAULT_BODYWORK_RULE, bodyPatients, bodyworkView, courseDraft, courseQuote, readBodywork, receptorDraft, stopDraft, surgeryDraft, surgeryQuote } from '../../src/features/bodywork'
import { join } from '../../src/features/roster'
import { npcOf } from '../../src/features/npcs'
import { BODY_BLOCKS, BODY_PC, HALL_MARKS, bodyWorld, makeActor, makeBodyGame, passTime, setMeter, standAt } from '../../src/testkit'

type Rec = Record<string, any>

const FACTION = 'f_tw_honey'
const DAY = 1440
const NPC = 'npc_t_lin'
const NPC2 = 'npc_t_wen'

const RULE: Rec = {
  id: 'default', faction: FACTION, favor: { course: 40, surgery: 80 }, refuse_hostility: 40,
  course: { max_cells: 3, days_per_step: 7, minutes: 240, price: { graded: 1200, face_gender: 2400, shape: 1800 }, discounts: [{ favor: 60, mult: 0.9 }, { favor: 80, mult: 0.85 }] },
  surgery: { minutes: 480, price: { add: 12000, remove: 12000, swap: 18000 }, recovery_days: 7, requires_tags: ['intimate_body'] },
  receptor: { genders: ['male'], price: 300, minutes: 60 },
}

const npcPack = (): ContentPack => ({
  id: 'comp_npcs',
  content: {
    bodywork_rule: [RULE],
    npc: [
      { id: NPC, name: '林', kind: 'citizen', age: 27, gender: 'female', guard: 14, wealth: 1, haunts: [{ district: 'tw_ward', block: BODY_BLOCKS.clinics }] },
      { id: NPC2, name: '文', kind: 'citizen', age: 30, gender: 'trans_f', guard: 14, wealth: 1, haunts: [{ district: 'tw_ward', block: BODY_BLOCKS.clinics }] },
    ],
  } as unknown as ContentPack['content'],
})

const world = (): ContentPack => {
  const w = bodyWorld()
  const ft = (w.content.facility_type as unknown as Rec[]).find((e) => e.id === 'fac_tw_therapy')!
  ft.bodywork = {}
  return w
}

interface Opts {
  affinity?: number
  /** 夥伴不進名冊 */
  outOfRoster?: boolean
  there?: boolean
  contentOff?: string[]
  favor?: number
}

function make(o: Opts = {}): Game {
  const { game } = makeBodyGame({
    world: world(), content: [npcPack()],
    pc: { ...BODY_PC, gender: 'female', ext: { ...BODY_PC.ext, profile: { look: { body: { bust_size: '中' } } } } },
    actors: [makeActor({ id: NPC, name: '林', role: 'npc', gender: 'female', age: 27 }), makeActor({ id: NPC2, name: '文', role: 'npc', gender: 'trans_f', age: 30 })],
    patch: { money: { cred: 80000, cash: 0 }, ...(o.contentOff ? { rules: { contentOff: o.contentOff } as never } : {}) },
  })
  if (o.there !== false) standAt(game, BODY_BLOCKS.hall, HALL_MARKS.therapy)
  setMeter(game, 'favor', o.favor ?? 80, FACTION)
  if (!o.outOfRoster) {
    game.commit(join(game.k, game.state, NPC, { fixed: true }))
    game.commit(join(game.k, game.state, NPC2, { fixed: true }))
  }
  setMeter(game, 'affinity', o.affinity ?? 60, NPC)
  setMeter(game, 'affinity', o.affinity ?? 60, NPC2)
  return game
}

/** 先把那位的身體寫進 npcs（look.body／gender），像生成的人一樣有十四欄的值。 */
const seed = (g: Game, id: string, patch: Rec): Report[] =>
  g.commit({ kind: 'system', action: 'test.npc', location: {}, party: [], timeline: [], changes: [{ op: 'npcs.patch', npc: id, patch } as unknown as Change], outcome: { result: 'ok', summary: '測試用。' } })

const lookOf = (g: Game, id: string): Rec => npcOf(g.k, g.state, id)!.look as Rec
const bodyOfNpc = (g: Game, id: string): Rec => lookOf(g, id).body ?? {}
const conds = (g: Game, id: string): string[] => g.state.actors[id]!.conditions.map((c) => c.id)
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    return e instanceof ActionBlocked ? e.message : String(e)
  }
  return ''
}
const PROCESS_WORDS = ['刀', '切開', '血', '縫合', '麻醉', '傷口']
const allText = (r: Report): string => [r.outcome.summary, ...r.timeline.map((b) => b.text), ...(r.narration?.results ?? [])].join('\n')
const now = (g: Game): number => toMinutes(g.state.time)

describe('高優先 3：npcs 回答 body.of、body.patch', () => {
  it('夥伴的身體讀得到（沒寫的欄位不在裡面）；主角仍歸 creation；查不到資料的人沒有人回答', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小', hip_shape: '心形' } } })
    expect(bodyOf(g.k, g.state, NPC)).toMatchObject({ who: NPC, owner: 'npcs', gender: 'female', organs: ['vulva'], organsSet: false, body: { bust_size: '小', hip_shape: '心形' }, private: {} })
    expect(bodyOf(g.k, g.state, 'pc')!.owner).toBe('creation')
    expect(bodyOf(g.k, g.state, 'nobody')).toBeNull()
  })

  it('改身體：寫進 npcs 自己的資料（look），其他欄位不動；性別沒換就不動 gender', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' }, figure: '勻稱' } })
    const r = bodyPatch(g.k, g.state, NPC, { body: { bust_size: '中' } })
    expect(Array.isArray(r)).toBe(true)
    g.commit({ kind: 'system', action: 'test.patch', location: {}, party: [], timeline: [], changes: r as Change[], outcome: { result: 'ok', summary: '測試用。' } })
    expect(lookOf(g, NPC)).toMatchObject({ figure: '勻稱', body: { bust_size: '中' } })
    expect(g.state.actors[NPC]!.gender).toBe('female')
  })

  it('改器官：照查表換性別，npcs 的 gender 與角色的 gender 一起換；拿掉的器官那一組也拿掉', () => {
    const g = make()
    seed(g, NPC2, { look: { body: { bust_size: '大' }, private: { penis: { size: '中', shape: '直' } } } })
    const r = bodyPatch(g.k, g.state, NPC2, { organs: ['vulva'], private: { penis: null, vulva: { size: '小', shape: '花瓣狀' } } })
    expect(typeof r).not.toBe('string')
    g.commit({ kind: 'system', action: 'test.patch', location: {}, party: [], timeline: [], changes: r as Change[], outcome: { result: 'ok', summary: '測試用。' } })
    expect(lookOf(g, NPC2).private).toEqual({ organs: ['vulva'], vulva: { size: '小', shape: '花瓣狀' } })
    expect(npcOf(g.k, g.state, NPC2)!.gender).toBe('female')
    expect(g.state.actors[NPC2]!.gender).toBe('female')
  })
})

describe('高優先 3：夥伴的同意與門檻', () => {
  const cells = [{ field: 'bust_size', to: '大' }]

  it('療程：親密度 39 不同意、40 可以；原因句寫他的名字', () => {
    const low = make({ affinity: 39 })
    expect(courseQuote(low.k, low.state, cells, NPC)).toBe('林還不同意（親密度要 40）。')
    expect(reasonOf(() => courseDraft(low.k, low.state, cells, { who: NPC }))).toBe('林還不同意（親密度要 40）。')
    const ok = make({ affinity: 40 })
    expect(typeof courseQuote(ok.k, ok.state, cells, NPC)).toBe('object')
  })

  it('手術：親密度 59 不同意、60 可以', () => {
    const plan: SurgeryPlan = { organs: ['penis', 'vulva'], private: { penis: { size: '小', shape: '直' } } }
    const low = make({ affinity: 59 })
    expect(surgeryQuote(low.k, low.state, plan, NPC)).toBe('林還不同意（親密度要 60）。')
    const ok = make({ affinity: 60 })
    const q = surgeryQuote(ok.k, ok.state, plan, NPC)
    expect(q).toMatchObject({ kind: 'add', price: 12000, gender: 'futa' })
  })

  it('不在名冊上的人不能做（就算親密度夠）；查不到的人也不行', () => {
    const g = make({ outOfRoster: true })
    expect(courseQuote(g.k, g.state, cells, NPC)).toBe('林不在你的名冊上。')
    expect(courseQuote(g.k, g.state, cells, 'nobody')).toBe('查不到 nobody 這個人。')
  })

  it('療養院這一關照舊：蜜腺的好感不夠、不在療養院，夥伴也做不了', () => {
    const noFavor = make({ favor: 39 })
    expect(courseQuote(noFavor.k, noFavor.state, cells, NPC)).toContain('好感要 40')
    const away = make({ there: false })
    expect(courseQuote(away.k, away.state, cells, NPC)).toBe('這裡沒有做身體療程的地方。')
  })

  it('手術的內容篩選照舊：「身體的私密描寫」關掉就不提供', () => {
    const g = make({ contentOff: ['intimate_body'] })
    expect(surgeryQuote(g.k, g.state, { organs: ['penis', 'vulva'], private: { penis: { size: '小', shape: '直' } } }, NPC)).toBe('你在內容篩選裡關掉了這一類，這一項不提供。')
  })

  it('規則表沒寫 companion 這一段就用預設；內建預設是 40／60', () => {
    expect(DEFAULT_BODYWORK_RULE.companion).toEqual({ affinity: { course: 40, surgery: 60 } })
    const g = make({ affinity: 40 })
    expect(typeof courseQuote(g.k, g.state, cells, NPC)).toBe('object')
  })
})

describe('高優先 3：夥伴的療程', () => {
  it('開始：錢與時間是主角的，療程與「長合中」記在夥伴身上，主角身上沒有', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' } } })
    const q = courseQuote(g.k, g.state, [{ field: 'bust_size', to: '大' }], NPC)
    expect(q).toMatchObject({ base: 2400, price: Math.floor(2400 * 0.85), days: 14, minutes: 240, source: 'nectar' })
    const cred = g.state.money.cred
    const t0 = now(g)
    const rs = g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    expect(rs[0]!.action).toBe('bodywork.course')
    expect(rs[0]!.outcome.summary).toContain('林')
    expect(g.state.money.cred).toBe(cred - (q as Rec).price)
    expect(now(g) - t0).toBe(240)
    expect(readBodywork(g.state, NPC).course).toMatchObject({ grown: 0, cells: [{ field: 'bust_size', from: '小', to: '大', steps: 2 }] })
    expect(conds(g, NPC)).toContain('bodywork_growing')
    expect(readBodywork(g.state).course).toBeUndefined()
    expect(conds(g, 'pc')).not.toContain('bodywork_growing')
  })

  it('每 7 天長一級：兩級就是 14 天，做完拿掉「長合中」；身體寫進夥伴的資料；沒有主角用的 body_change 觸發點與每日事件', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' } } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    const a = passTime(g, 7 * DAY)
    expect(bodyOfNpc(g, NPC).bust_size).toBe('中')
    expect(a.filter((r) => r.action === 'bodywork.grow')).toHaveLength(1)
    expect(a.flatMap((r) => r.triggers ?? [])).toEqual([])
    const b = passTime(g, 7 * DAY)
    expect(bodyOfNpc(g, NPC).bust_size).toBe('大')
    const last = b.filter((r) => r.action === 'bodywork.grow').at(-1)!
    expect(last.outcome.summary).toContain('療程做完了')
    expect(conds(g, NPC)).not.toContain('bodywork_growing')
    expect(readBodywork(g.state, NPC).course).toBeUndefined()
    // 主角的身體沒被動
    expect(bodyOf(g.k, g.state, 'pc')!.body).toEqual({ bust_size: '中' })
  })

  it('主角與夥伴各有一個療程，互不影響；同一個人同時只能有一個', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' } } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    expect(courseQuote(g.k, g.state, [{ field: 'hip_shape', to: '心形' }], NPC)).toBe('林已經有一個療程在做了，先做完或停掉。')
    g.commit(courseDraft(g.k, g.state, [{ field: 'hip_shape', to: '心形' }]))
    passTime(g, 7 * DAY)
    expect(bodyOfNpc(g, NPC).bust_size).toBe('中')
    expect((bodyOf(g.k, g.state, 'pc')!.body as Rec).hip_shape).toBe('心形')
  })

  it('停療程：不退錢、已經長的留著；停的是夥伴的，不是主角的', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' } } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '爆' }]))
    passTime(g, 7 * DAY)
    const cred = g.state.money.cred
    const rs = g.commit(stopDraft(g.k, g.state, NPC))
    expect(rs[0]!.outcome.summary).toContain('林')
    expect(g.state.money.cred).toBe(cred)
    expect(readBodywork(g.state, NPC).course).toBeUndefined()
    expect(readBodywork(g.state).course).toBeDefined()
    passTime(g, 14 * DAY)
    expect(bodyOfNpc(g, NPC).bust_size).toBe('中')
    expect(reasonOf(() => stopDraft(g.k, g.state, NPC))).toBe('現在沒有在做的療程。')
  })

  it('夥伴長到性別會換的格子：照查表換，角色的 gender 與 npcs 的 gender 一起換', () => {
    const g = make()
    seed(g, NPC2, { look: { body: { bust_size: '平', face_gender: '中性' } }, gender: 'femboy' })
    g.commit({ kind: 'system', action: 'test.g', location: {}, party: [], timeline: [], changes: [{ op: 'actor.gender', id: NPC2, gender: 'femboy' } as Change], outcome: { result: 'ok', summary: '測試用。' } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '中' }], { who: NPC2 }))
    passTime(g, 14 * DAY)
    expect(bodyOfNpc(g, NPC2).bust_size).toBe('中')
    expect(g.state.actors[NPC2]!.gender).toBe('trans_f')
    expect(npcOf(g.k, g.state, NPC2)!.gender).toBe('trans_f')
  })

  it('男性夥伴第一次做療程要先驗受體（記在他自己身上），驗過才能做', () => {
    const g = make()
    seed(g, NPC, { gender: 'male', look: { body: {} } })
    g.commit({ kind: 'system', action: 'test.g', location: {}, party: [], timeline: [], changes: [{ op: 'actor.gender', id: NPC, gender: 'male' } as Change], outcome: { result: 'ok', summary: '測試用。' } })
    const cells = [{ field: 'hip_shape', to: '心形' }]
    expect(courseQuote(g.k, g.state, cells, NPC)).toBe('林第一次做療程，要先驗受體。')
    const rs = g.commit(receptorDraft(g.k, g.state, { who: NPC }))
    expect(rs[0]!.outcome.summary).toContain('林')
    expect(readBodywork(g.state, NPC).receptor).toBe(true)
    expect(readBodywork(g.state).receptor).toBeUndefined()
    expect(typeof courseQuote(g.k, g.state, cells, NPC)).toBe('object')
  })

  it('錢不夠：不扣錢、不走時間', () => {
    const g = make()
    g.commit({ kind: 'system', action: 'test.m', location: {}, party: [], timeline: [], changes: [{ op: 'cred', delta: -g.state.money.cred } as Change], outcome: { result: 'ok', summary: '測試用。' } })
    const t0 = now(g)
    expect(reasonOf(() => courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))).toContain('錢不夠')
    expect(now(g)).toBe(t0)
    expect(readBodywork(g.state, NPC).course).toBeUndefined()
  })
})

describe('高優先 3：夥伴的手術', () => {
  it('裝：多了器官、性別照表換（女 → 扶他）、掛術後休養、錢與 8 小時是主角的；報告不寫手術過程', () => {
    const g = make()
    const plan: SurgeryPlan = { organs: ['penis', 'vulva'], private: { penis: { size: '中', shape: '直' } } }
    const cred = g.state.money.cred
    const t0 = now(g)
    const rs = g.commit(surgeryDraft(g.k, g.state, plan, { who: NPC }))
    expect(rs[0]!.action).toBe('bodywork.surgery')
    expect(g.state.money.cred).toBe(cred - 12000)
    expect(now(g) - t0).toBe(480)
    expect(lookOf(g, NPC).private).toEqual({ organs: ['penis', 'vulva'], penis: { size: '中', shape: '直' } })
    expect(g.state.actors[NPC]!.gender).toBe('futa')
    expect(npcOf(g.k, g.state, NPC)!.gender).toBe('futa')
    expect(conds(g, NPC)).toContain('bodywork_recovery')
    expect(conds(g, 'pc')).not.toContain('bodywork_recovery')
    const text = allText(rs[0]!)
    expect(text).toContain('林')
    expect(text).toContain('扶他')
    for (const w of PROCESS_WORDS) expect(text, w).not.toContain(w)
    // 他休養中不能再做；主角不受影響
    expect(surgeryQuote(g.k, g.state, { organs: ['vulva'] }, NPC)).toBe('林還在術後休養，休養完再來。')
    passTime(g, 8 * DAY)
    expect(typeof surgeryQuote(g.k, g.state, { organs: ['vulva'] }, NPC)).toBe('object')
  })

  it('療程進行中不能動手術；手術被擋時不扣錢、不走時間', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' } } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    const cred = g.state.money.cred
    const t0 = now(g)
    const plan: SurgeryPlan = { organs: ['penis', 'vulva'], private: { penis: { size: '中', shape: '直' } } }
    expect(reasonOf(() => surgeryDraft(g.k, g.state, plan, { who: NPC }))).toBe('林的療程還在進行，先做完或停掉才能動手術。')
    expect(g.state.money.cred).toBe(cred)
    expect(now(g)).toBe(t0)
  })

  it('私密部位還裝著義體：照樣擋（body.block 對夥伴也問），原因句列出義體；不扣錢、不走時間', () => {
    const bp = { id: 'bp_priv', kind: 'cyberware', name: '私密模組', desc: '一件義體。', brand: 'hz', grade: 2, legal: 'register', price: 900, require: [], optional: [], invasiveness: 'invasive', sink_cost: 4, slot: 'intimate' }
    const plan: SurgeryPlan = { organs: ['penis', 'vulva'], private: { penis: { size: '中', shape: '直' } } }
    const h = (() => {
      const { game } = makeBodyGame({ world: world(), content: [npcPack(), { id: 'bw_cyber', content: { blueprint: [bp] } } as unknown as ContentPack], pc: BODY_PC, actors: [makeActor({ id: NPC, name: '林', role: 'npc', gender: 'female', age: 27 })], patch: { money: { cred: 80000, cash: 0 } } })
      standAt(game, BODY_BLOCKS.hall, HALL_MARKS.therapy)
      setMeter(game, 'favor', 80, FACTION)
      game.commit(join(game.k, game.state, NPC, { fixed: true }))
      setMeter(game, 'affinity', 60, NPC)
      game.state.actors[NPC]!.ext.cyber = { pieces: [{ uid: 'a', bp: 'bp_priv', slot: 'intimate', parts: {}, sink: 2, at: 0, registered: true }] }
      return game
    })()
    const why = '私密部位還裝著私密模組，要先拆下來。'
    expect(surgeryQuote(h.k, h.state, plan, NPC)).toBe(why)
    const cred = h.state.money.cred
    const t0 = now(h)
    expect(reasonOf(() => surgeryDraft(h.k, h.state, plan, { who: NPC }))).toBe(why)
    expect(h.state.money.cred).toBe(cred)
    expect(now(h)).toBe(t0)
  })
})

describe('高優先 3：畫面的資料', () => {
  it('bodyPatients：名冊上、身體有人管的夥伴，附親密度與兩個門檻；同意不夠的也列（畫面把原因灰掉）；不在名冊上的不列', () => {
    const g = make({ affinity: 10 })
    expect(bodyPatients(g.k, g.state).map((p) => [p.id, p.name, p.affinity, p.need, p.hasCourse])).toEqual([
      [NPC, '林', 10, { course: 40, surgery: 60 }, false],
      [NPC2, '文', 10, { course: 40, surgery: 60 }, false],
    ])
    const out = make({ outOfRoster: true })
    expect(bodyPatients(out.k, out.state)).toEqual([])
  })

  it('bodyworkView(…, who)：夥伴的療程進度', () => {
    const g = make()
    seed(g, NPC, { look: { body: { bust_size: '小' } } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    expect(bodyworkView(g.k, g.state, NPC).course).toMatchObject({ grown: 0, total: 2, cells: [{ field: 'bust_size', from: '小', now: '小', to: '大' }] })
    expect(bodyworkView(g.k, g.state).course).toBeNull()
    expect(bodyworkView(g.k, g.state, NPC).here?.source).toBe('nectar')
  })
})
