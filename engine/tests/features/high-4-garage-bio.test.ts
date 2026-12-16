// 高優先第 4 項（docs/plan/PLAN.md 3.1）的驗收：車庫生技的便宜療程（同人眾的社團；CRAFTING 8.2「便宜、快、可能變異」）。
// 近似：設施種類的 bodywork 寫 { garage: true }（正式資料是同人攤 fan_stall）；規則表 bodywork_rule 多一段 garage：價錢是蜜腺的 price_pct%、每 days_per_step 天長一級、
// 不驗受體、不看蜜腺好感（只看同人眾敵對值）、只做療程不做手術；開始時擲 mutation_pct%，中了做完的那一次多長或縮一級（沒被選到、有級數、不含胸與臉的一格）。
// 內容一律用測試自帶的：大廳 F3 當車庫（加 bodywork: { garage: true }）、同人眾用測試世界的 f_gang 代替；資料檔的部分另外對正式資料（engine/data）。
// 硬規則：全員成年（H5）；不寫血腥與手術過程（H16）。
// 不變式 3697：車庫生技的療程不驗受體、不看蜜腺好感、不做手術；變異開始時就擲好（同一局同一刻結果一樣）、只在做完的那一次多長或縮一級、
//   候選欄位不含胸與臉（變異不會自己換性別）；停掉療程就沒有變異那一格。
// 跑法：npx vitest run tests/features/high-4-garage-bio.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack, Game, Report } from '../../src'
import { ActionBlocked, BODY_FIELDS, BODY_FIELD_LABELS, bodyOf, bodyValue } from '../../src'
import type { SurgeryPlan } from '../../src/features/bodywork'
import { DEFAULT_BODYWORK_RULE, bodyworkHere, bodyworkView, courseDraft, courseQuote, readBodywork, receptorDraft, stopDraft, surgeryDraft, surgeryQuote } from '../../src/features/bodywork'
import { join } from '../../src/features/roster'
import { BODY_BLOCKS, BODY_PC, HALL_MARKS, bodyWorld, makeActor, makeBodyGame, passTime, setMeter, standAt } from '../../src/testkit'
import { CORE_PACK, RULES_PACK } from '../../data'

type Rec = Record<string, any>

const HONEY = 'f_tw_honey'
const GANG = 'f_gang'
const DAY = 1440
const NPC = 'npc_t_lin'

const NECTAR_RULE: Rec = {
  id: 'default', faction: HONEY, favor: { course: 40, surgery: 80 }, refuse_hostility: 40,
  course: { max_cells: 3, days_per_step: 7, minutes: 240, price: { graded: 1200, face_gender: 2400, shape: 1800 }, discounts: [{ favor: 60, mult: 0.9 }, { favor: 80, mult: 0.85 }] },
  surgery: { minutes: 480, price: { add: 12000, remove: 12000, swap: 18000 }, recovery_days: 7, requires_tags: ['intimate_body'] },
  receptor: { genders: ['male'], price: 300, minutes: 60 },
}
const GARAGE = { faction: GANG, refuse_hostility: 40, price_pct: 40, days_per_step: 3, minutes: 90, mutation_pct: 30 }

const rulePack = (garage: Rec = {}, extra: Rec = {}): ContentPack => ({
  id: 'garage_rule',
  content: {
    bodywork_rule: [{ ...NECTAR_RULE, garage: { ...GARAGE, ...garage }, ...extra }],
    npc: [{ id: NPC, name: '林', kind: 'citizen', age: 27, gender: 'female', guard: 14, wealth: 1, haunts: [{ district: 'tw_ward', block: BODY_BLOCKS.clinics }] }],
  } as unknown as ContentPack['content'],
})

/** 大廳 F3 當車庫（bodywork: { garage: true }）。 */
const world = (garage = true): ContentPack => {
  const w = bodyWorld()
  const ft = (w.content.facility_type as unknown as Rec[]).find((e) => e.id === 'fac_tw_therapy')!
  ft.bodywork = garage ? { garage: true } : {}
  return w
}

interface Opts {
  seed?: number
  garage?: Rec
  gender?: 'female' | 'male'
  body?: Rec
  hostility?: number
  nectarFavor?: number
  nectar?: boolean
  companion?: boolean
  cred?: number
}

function make(o: Opts = {}): Game {
  const { game } = makeBodyGame({
    seed: o.seed ?? 6, world: world(o.nectar !== true), content: [rulePack(o.garage)],
    pc: { ...BODY_PC, gender: o.gender ?? 'female', ext: { ...BODY_PC.ext, profile: { look: { body: o.body ?? { bust_size: '中' } } } } },
    ...(o.companion ? { actors: [makeActor({ id: NPC, name: '林', role: 'npc', gender: 'female', age: 27 })] } : {}),
    patch: { money: { cred: o.cred ?? 50000, cash: 0 } },
  })
  standAt(game, BODY_BLOCKS.hall, HALL_MARKS.therapy)
  setMeter(game, 'favor', o.nectarFavor ?? 0, HONEY)
  if (o.hostility !== undefined) setMeter(game, 'hostility', o.hostility, GANG)
  if (o.companion) {
    game.commit(join(game.k, game.state, NPC, { fixed: true }))
    setMeter(game, 'affinity', 60, NPC)
  }
  return game
}

const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    return e instanceof ActionBlocked ? e.message : String(e)
  }
  return ''
}
const bodyOfPc = (g: Game): Rec => (g.state.actors.pc!.ext.profile as Rec).look.body
const growReports = (rs: Report[]): Report[] => rs.filter((r) => r.action === 'bodywork.grow')
const allText = (r: Report): string => [r.outcome.summary, ...r.timeline.map((b) => b.text), ...(r.narration?.results ?? [])].join('\n')
const PROCESS_WORDS = ['刀', '切開', '血', '縫合', '麻醉', '傷口']
/** 有級數、可以變異的欄位（不含胸與臉）。 */
const MUTABLE = ['waist_size', 'hip_size', 'thigh_size', 'thigh_tone', 'foot_size', 'foot_arch', 'hand_size', 'finger_length']
/** 身體跟「預設」差在哪幾格（只看 MUTABLE）。 */
const diffs = (g: Game, id = 'pc'): string[] => {
  const sheet = bodyOf(g.k, g.state, id)!
  return MUTABLE.filter((f) => sheet.body[f as keyof typeof sheet.body] !== undefined)
}

describe('高優先 4：車庫的設施與報價', () => {
  it('設施種類寫 bodywork: { garage: true } 就是車庫（source: garage）；寫 {} 還是蜜腺的療養院（nectar）', () => {
    const g = make()
    expect(bodyworkHere(g.k, g.state)).toMatchObject({ type: 'fac_tw_therapy', source: 'garage' })
    const n = make({ nectar: true })
    expect(bodyworkHere(n.k, n.state)).toMatchObject({ source: 'nectar' })
  })

  it('價錢是蜜腺價的 40%（捨去）、不打折（就算蜜腺好感 80）、3 天一級、1.5 小時；胸「中 → 爆」3 級：3,600 → 1,440、9 天', () => {
    const g = make({ nectarFavor: 80 })
    expect(courseQuote(g.k, g.state, [{ field: 'bust_size', to: '爆' }])).toMatchObject({ base: 1440, mult: 1, price: 1440, days: 9, minutes: 90, source: 'garage', daysPerStep: 3, mutationPct: 30 })
    // 每格各自捨去：臉 1 級 2,400 → 960；形狀類 1 格 1,800 → 720
    expect(courseQuote(g.k, g.state, [{ field: 'hip_shape', to: '心形' }, { field: 'face_gender', to: '偏女性化' }])).toMatchObject({ price: 720 + 960 * 1, days: 3 })
    // 蜜腺的報價沒變
    const n = make({ nectar: true, nectarFavor: 40 })
    expect(courseQuote(n.k, n.state, [{ field: 'bust_size', to: '爆' }])).toMatchObject({ price: 3600, days: 21, minutes: 240, source: 'nectar', mutationPct: 0 })
  })

  it('不看蜜腺的好感（0 也行）；只看同人眾的敵對值，到 40 不接', () => {
    const ok = make({ nectarFavor: 0 })
    expect(typeof courseQuote(ok.k, ok.state, [{ field: 'bust_size', to: '大' }])).toBe('object')
    const angry = make({ hostility: 40 })
    expect(courseQuote(angry.k, angry.state, [{ field: 'bust_size', to: '大' }])).toMatch(/現在不接你的療程。$/)
    const calm = make({ hostility: 39 })
    expect(typeof courseQuote(calm.k, calm.state, [{ field: 'bust_size', to: '大' }])).toBe('object')
  })

  it('不驗受體：男性主角直接就能做；受體檢驗在車庫擋下', () => {
    const g = make({ gender: 'male', body: {} })
    expect(typeof courseQuote(g.k, g.state, [{ field: 'hip_shape', to: '心形' }])).toBe('object')
    expect(reasonOf(() => receptorDraft(g.k, g.state))).toBe('車庫不驗受體。')
    expect(bodyworkView(g.k, g.state).receptorNeeded).toBe(false)
    const n = make({ nectar: true, nectarFavor: 40, gender: 'male', body: {} })
    expect(courseQuote(n.k, n.state, [{ field: 'hip_shape', to: '心形' }])).toBe('第一次做療程，要先驗受體。')
  })

  it('只做療程：手術擋下（報價與直接呼叫都是同一句），不扣錢、畫面不提供手術', () => {
    const g = make({ gender: 'male', body: {} })
    const plan: SurgeryPlan = { organs: ['penis', 'vulva'], private: { vulva: { size: '小', shape: '花瓣狀' } } }
    expect(surgeryQuote(g.k, g.state, plan)).toBe('車庫只做身體療程，不動手術。')
    const cred = g.state.money.cred
    expect(reasonOf(() => surgeryDraft(g.k, g.state, plan))).toBe('車庫只做身體療程，不動手術。')
    expect(g.state.money.cred).toBe(cred)
    expect(bodyworkView(g.k, g.state).surgeryOffered).toBe(false)
  })

  it('規則表沒寫 garage 這一段就用預設；寫了但勢力查不到、格式不對，載入就擋下', () => {
    expect(DEFAULT_BODYWORK_RULE.garage).toEqual({ faction: 'doujin', refuse_hostility: 40, price_pct: 40, days_per_step: 3, minutes: 90, mutation_pct: 30 })
    expect(() => make({ garage: { faction: 'f_nowhere' } })).toThrow()
    expect(() => make({ garage: { mutation_pct: 101 } })).toThrow()
    expect(() => make({ garage: { days_per_step: 0 } })).toThrow()
  })
})

describe('高優先 4：長與變異', () => {
  const BUST = [{ field: 'bust_size', to: '大' }]

  it('3 天長一級（不是 7 天）：胸「中 → 爆」第 3、6、9 天各長一級，做完掛的「長合中」拿掉；錢與 1.5 小時照報價', () => {
    const g = make({ garage: { mutation_pct: 0 } })
    const cred = g.state.money.cred
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '爆' }]))
    expect(g.state.money.cred).toBe(cred - 1440)
    expect(readBodywork(g.state).course).toMatchObject({ days: 3, grown: 0 })
    passTime(g, 2 * DAY)
    expect(bodyOfPc(g).bust_size).toBe('中')
    passTime(g, 1 * DAY)
    expect(bodyOfPc(g).bust_size).toBe('大')
    passTime(g, 3 * DAY)
    expect(bodyOfPc(g).bust_size).toBe('巨')
    const last = growReports(passTime(g, 3 * DAY)).at(-1)!
    expect(bodyOfPc(g).bust_size).toBe('爆')
    expect(last.outcome.summary).toContain('療程做完了')
    expect(g.state.actors.pc!.conditions.map((c) => c.id)).not.toContain('bodywork_growing')
    expect(bodyworkView(g.k, g.state).course).toBeNull()
  })

  it('變異 0%：做完什麼都不多；100%：開始時就記下一格（不是被選到的、不是胸與臉），做完的那一次多長或縮一級', () => {
    const none = make({ garage: { mutation_pct: 0 }, body: { bust_size: '中' } })
    none.commit(courseDraft(none.k, none.state, BUST))
    expect(readBodywork(none.state).course!.mutate).toBeUndefined()
    passTime(none, 3 * DAY)
    expect(bodyOfPc(none)).toEqual({ bust_size: '大' })

    const g = make({ garage: { mutation_pct: 100 }, body: { bust_size: '中' } })
    g.commit(courseDraft(g.k, g.state, BUST))
    const m = readBodywork(g.state).course!.mutate!
    expect(MUTABLE).toContain(m.field)
    // 還沒做完之前身體不變
    expect(bodyOfPc(g)).toEqual({ bust_size: '中' })
    const before = bodyValue(bodyOf(g.k, g.state, 'pc')!.body, m.field, 'female')!
    const list = BODY_FIELDS[m.field] as readonly string[]
    expect(Math.abs(list.indexOf(m.to) - list.indexOf(before))).toBe(1)
    const rs = growReports(passTime(g, 3 * DAY))
    expect(rs).toHaveLength(1)
    expect(bodyOfPc(g)).toEqual({ bust_size: '大', [m.field]: m.to })
    const text = allText(rs[0]!)
    expect(text).toContain('車庫的配方出了點岔子')
    expect(text).toContain(BODY_FIELD_LABELS[m.field])
    expect(text).toContain('療程做完了')
    for (const w of PROCESS_WORDS) expect(text, w).not.toContain(w)
    // 觸發點：選的那一格與變異的那一格各一個（事件照欄位聽）
    expect((rs[0]!.triggers ?? []).map((t) => (t.where as Rec).field).sort()).toEqual(['bust_size', m.field].sort())
  })

  it('變異不換性別：胸與臉不在候選，所以做完的性別還是原來的；男性主角也一樣', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = make({ seed, garage: { mutation_pct: 100 }, gender: 'male', body: {} })
      g.commit(courseDraft(g.k, g.state, [{ field: 'hip_shape', to: '心形' }]))
      const m = readBodywork(g.state).course!.mutate!
      expect(['bust_size', 'face_gender', 'hip_shape']).not.toContain(m.field)
      passTime(g, 3 * DAY)
      expect(g.state.actors.pc!.gender).toBe('male')
    }
  })

  it('同一局、同一刻擲出同樣的結果（可重播）；不同的種子會有的變異有的不變（50%）', () => {
    const run = (seed: number): unknown => {
      const g = make({ seed, garage: { mutation_pct: 50 } })
      g.commit(courseDraft(g.k, g.state, BUST))
      return readBodywork(g.state).course!.mutate ?? null
    }
    expect(run(11)).toEqual(run(11))
    const outcomes = Array.from({ length: 14 }, (_, i) => run(i + 1))
    expect(outcomes.some((x) => x !== null)).toBe(true)
    expect(outcomes.some((x) => x === null)).toBe(true)
  })

  it('停療程：沒做完就沒有變異那一格（變異跟著療程記錄，停了就沒了）', () => {
    const g = make({ garage: { mutation_pct: 100 } })
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '巨' }]))
    expect(readBodywork(g.state).course!.mutate).toBeDefined()
    passTime(g, 3 * DAY)
    g.commit(stopDraft(g.k, g.state))
    passTime(g, 9 * DAY)
    expect(bodyOfPc(g)).toEqual({ bust_size: '大' })
    expect(diffs(g)).toEqual([])
  })
})

describe('高優先 4：夥伴也能在車庫做', () => {
  it('夥伴的療程記在他身上、變異也擲在他身上；親密度的同意照舊', () => {
    const g = make({ garage: { mutation_pct: 100 }, companion: true })
    expect(typeof courseQuote(g.k, g.state, [{ field: 'bust_size', to: '大' }], NPC)).toBe('object')
    g.commit(courseDraft(g.k, g.state, [{ field: 'bust_size', to: '大' }], { who: NPC }))
    expect(readBodywork(g.state, NPC).course).toMatchObject({ days: 3 })
    const field = readBodywork(g.state, NPC).course!.mutate!.field
    expect(readBodywork(g.state).course).toBeUndefined()
    const rs = growReports(passTime(g, 3 * DAY))
    expect(rs).toHaveLength(1)
    expect(allText(rs[0]!)).toContain('林')
    const sheet = bodyOf(g.k, g.state, NPC)!
    expect(sheet.owner).toBe('npcs')
    expect(Object.keys(sheet.body).sort()).toEqual(['bust_size', field].sort())
    expect(bodyOfPc(g)).toEqual({ bust_size: '中' })
    // 夥伴的車庫也要他同意
    const low = make({ companion: true })
    setMeter(low, 'affinity', 39, NPC)
    expect(courseQuote(low.k, low.state, [{ field: 'bust_size', to: '大' }], NPC)).toBe('林還不同意（親密度要 40）。')
  })
})

describe('高優先 4：正式資料', () => {
  const list = (kind: string): Rec[] => (CORE_PACK.content[kind] ?? []) as unknown as Rec[]

  it('規則表 default 帶 companion 與 garage，兩段都等於程式內建的預設', () => {
    const r = list('bodywork_rule')[0]!
    expect(JSON.parse(JSON.stringify(DEFAULT_BODYWORK_RULE.companion))).toEqual(r.companion)
    expect(JSON.parse(JSON.stringify(DEFAULT_BODYWORK_RULE.garage))).toEqual(r.garage)
    expect((RULES_PACK.content.bodywork_rule ?? []).length).toBe(1)
  })

  it('車庫的勢力 doujin 在資料裡；同人攤（fan_stall）寫 bodywork: { garage: true }，原本的欄位不動', () => {
    expect(list('bodywork_rule')[0]!.garage.faction).toBe('doujin')
    expect(list('faction').some((f) => f.id === 'doujin')).toBe(true)
    const fan = list('facility_type').find((f) => f.id === 'fan_stall')!
    expect(fan.bodywork).toEqual({ garage: true })
    expect(fan).toMatchObject({ name: '同人攤', functions: ['buy', 'sell'], craft: { by: 'doujin' } })
  })
})
