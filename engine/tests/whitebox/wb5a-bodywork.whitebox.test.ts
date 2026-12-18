// 白箱第 5a 批（W5a-1～W5a-7）：features/bodywork 沒走到的分支（規則表的每一種壞寫法、付錢挑哪一種、讀存檔時 ext.bodywork 壞掉的部分、
// 受體檢驗與停療程與手術的擋法、夥伴的句子、載入時設施與勢力的檢查）。
// 不變式：見 dev/work/whitebox-5a.md（4119～4158）。範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CHARACTER 1.4 節（身體療程與生殖器手術）；DATA 第 8 節末（bodywork_rule、ext.bodywork、設施種類的 bodywork）；DECISIONS「M7 第四批裁決」Q30～Q38；
//       高優先第 3 項（夥伴）、第 4 項（車庫生技；CRAFTING 8.2）。內容一律是測試自帶的（照 tests/features/M7-ts-bodywork.test.ts、high-3、high-4 的最小一組）。
// 硬規則：全員成年；不寫手術過程。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Game, Report } from '../../src'
import { ActionBlocked, ContentError, toMinutes } from '../../src'
import { bodyPatients, bodyworkFeature, bodyworkView, courseDraft, courseQuote, receptorDraft, stopDraft, surgeryDraft, surgeryQuote } from '../../src/features/bodywork'
import { DEFAULT_BODYWORK_RULE, factionName, payPool, readBodywork, ruleProblems, standing, writeBodywork } from '../../src/features/bodywork/model'
import { payChange } from '../../src/features/bodywork/course'
import { recoveryUntil } from '../../src/features/bodywork/surgery'
import { join } from '../../src/features/roster'
import { BODY_BLOCKS, BODY_PC, HALL_MARKS, bodyWorld, makeActor, makeBodyGame, passTime, setMeter, standAt } from '../../src/testkit'

type Rec = Record<string, any>

const FACTION = 'f_tw_honey'
const NPC = 'npc_t_lin'
const DAY = 1440

const RULE: Rec = {
  id: 'default', faction: FACTION, favor: { course: 40, surgery: 80 }, refuse_hostility: 40,
  course: { max_cells: 3, days_per_step: 7, minutes: 240, price: { graded: 1200, face_gender: 2400, shape: 1800 }, discounts: [{ favor: 60, mult: 0.9 }, { favor: 80, mult: 0.85 }] },
  surgery: { minutes: 480, price: { add: 12000, remove: 12000, swap: 18000 }, recovery_days: 7, requires_tags: ['intimate_body'] },
  receptor: { genders: ['male'], price: 300, minutes: 60 },
}
const pack = (rule: Rec = RULE, extraFacility?: Rec): ContentPack => ({
  id: 'wb5a_bw',
  content: {
    bodywork_rule: [rule],
    npc: [{ id: NPC, name: '林', kind: 'citizen', age: 27, gender: 'male', guard: 14, wealth: 1, haunts: [{ district: 'tw_ward', block: BODY_BLOCKS.clinics }] }],
    ...(extraFacility ? { facility_type: [extraFacility] } : {}),
  } as unknown as ContentPack['content'],
})
const world = (bodywork: unknown = {}): ContentPack => {
  const w = bodyWorld()
  const ft = (w.content.facility_type as unknown as Rec[]).find((e) => e.id === 'fac_tw_therapy')!
  ft.bodywork = bodywork
  return w
}

interface Opts { garage?: boolean; gender?: 'female' | 'male'; companion?: boolean; affinity?: number; favor?: number; cred?: number; cash?: number; rule?: Rec; there?: boolean; body?: Rec }
function make(o: Opts = {}): Game {
  const { game } = makeBodyGame({
    world: world(o.garage ? { garage: true } : {}), content: [pack(o.rule ?? RULE)],
    pc: { ...BODY_PC, gender: o.gender ?? 'female', ext: { ...BODY_PC.ext, profile: { look: { body: o.body ?? { bust_size: '中' } } } } },
    ...(o.companion ? { actors: [makeActor({ id: NPC, name: '林', role: 'npc', gender: 'male', age: 27 })] } : {}),
    patch: { money: { cred: o.cred ?? 80000, cash: o.cash ?? 0 } },
  })
  if (o.there !== false) standAt(game, BODY_BLOCKS.hall, HALL_MARKS.therapy)
  setMeter(game, 'favor', o.favor ?? 80, FACTION)
  if (o.companion) {
    game.commit(join(game.k, game.state, NPC, { fixed: true }))
    setMeter(game, 'affinity', o.affinity ?? 60, NPC)
  }
  return game
}
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  throw new Error('沒有擋')
}
const setExt = (g: Game, who: string, value: unknown): Report[] =>
  g.commit({ kind: 'system', action: 'test.ext', location: {}, party: [], timeline: [], changes: [{ op: 'actor.ext', id: who, key: 'bodywork', value } as Change], outcome: { result: 'ok', summary: '測試用。' } })

// ===================================================================================================================
describe('W5a-1 規則表 bodywork_rule 的每一種壞寫法都列出（DATA 第 8 節末；CHARACTER 1.4）', () => {
  const bad = (patch: Rec): string[] => ruleProblems({ ...RULE, ...patch })
  it('格式對的沒有問題；companion、garage 兩段不寫也沒有問題（DATA 第 8 節末：選填）', () => {
    expect(ruleProblems(RULE)).toEqual([])
    expect(ruleProblems({ ...RULE, companion: DEFAULT_BODYWORK_RULE.companion, garage: DEFAULT_BODYWORK_RULE.garage })).toEqual([])
  })
  it.each([
    [{ faction: ' ' }, 'faction 要是勢力的 id'],
    [{ favor: 40 }, 'favor 要是 { course, surgery }'],
    [{ favor: { course: 101, surgery: 80 } }, 'favor.course 要是 0～100 的整數'],
    [{ favor: { course: 40, surgery: -1 } }, 'favor.surgery 要是 0～100 的整數'],
    [{ refuse_hostility: 1.5 }, 'refuse_hostility 要是 0～100 的整數'],
    [{ course: 'x' }, 'course 要是 {'],
    [{ course: { ...RULE.course, max_cells: 15 } }, 'course.max_cells 要是 1～14 的整數'],
    [{ course: { ...RULE.course, days_per_step: 0 } }, 'course.days_per_step 要是正整數'],
    [{ course: { ...RULE.course, minutes: 0 } }, 'course.minutes 要是正整數'],
    [{ course: { ...RULE.course, price: 1 } }, 'course.price 要是 { graded, face_gender, shape }'],
    [{ course: { ...RULE.course, price: { graded: 1, face_gender: -1, shape: 1 } } }, 'course.price.face_gender 要是 0 以上的整數'],
    [{ course: { ...RULE.course, discounts: {} } }, 'course.discounts 要是 [{ favor, mult }] 的陣列'],
    [{ course: { ...RULE.course, discounts: [{ favor: 60, mult: 0 }] } }, 'course.discounts[0] 要是 { favor'],
    [{ course: { ...RULE.course, discounts: [{ favor: 80, mult: 0.9 }, { favor: 60, mult: 0.8 }] } }, 'course.discounts[1] 要照 favor 由低到高排'],
    [{ surgery: null }, 'surgery 要是 {'],
    [{ surgery: { ...RULE.surgery, minutes: -5 } }, 'surgery.minutes 要是正整數'],
    [{ surgery: { ...RULE.surgery, price: [] } }, 'surgery.price 要是 { add, remove, swap }'],
    [{ surgery: { ...RULE.surgery, price: { add: 1, remove: 1, swap: 'x' } } }, 'surgery.price.swap 要是 0 以上的整數'],
    [{ surgery: { ...RULE.surgery, recovery_days: 0 } }, 'surgery.recovery_days 要是正整數'],
    [{ surgery: { ...RULE.surgery, requires_tags: [1] } }, 'surgery.requires_tags 要是字串的陣列'],
    [{ receptor: 'male' }, 'receptor 要是 { genders, price, minutes }'],
    [{ receptor: { ...RULE.receptor, genders: ['robot'] } }, 'receptor.genders 要是性別 id'],
    [{ receptor: { ...RULE.receptor, price: -1 } }, 'receptor.price 要是 0 以上的整數'],
    [{ receptor: { ...RULE.receptor, minutes: 'x' } }, 'receptor.minutes 要是 0 以上的整數'],
    [{ companion: { course: 40 } }, 'companion 要是 { affinity: { course, surgery } }'],
    [{ companion: { affinity: { course: 40, surgery: 200 } } }, 'companion.affinity.surgery 要是 0～100 的整數'],
    [{ garage: 1 }, 'garage 要是 {'],
    [{ garage: { ...DEFAULT_BODYWORK_RULE.garage, faction: '' } }, 'garage.faction 要是勢力的 id'],
    [{ garage: { ...DEFAULT_BODYWORK_RULE.garage, refuse_hostility: 101 } }, 'garage.refuse_hostility 要是 0～100 的整數'],
    [{ garage: { ...DEFAULT_BODYWORK_RULE.garage, price_pct: -1 } }, 'garage.price_pct 要是 0～100 的整數'],
    [{ garage: { ...DEFAULT_BODYWORK_RULE.garage, days_per_step: 0 } }, 'garage.days_per_step 要是正整數'],
    [{ garage: { ...DEFAULT_BODYWORK_RULE.garage, minutes: 0 } }, 'garage.minutes 要是正整數'],
    [{ garage: { ...DEFAULT_BODYWORK_RULE.garage, mutation_pct: 100.5 } }, 'garage.mutation_pct 要是 0～100 的整數'],
  ])('%j → 列出「%s」', (patch, msg) => {
    const p = bad(patch)
    expect(p.length).toBeGreaterThan(0)
    expect(p.some((x) => x.startsWith(msg))).toBe(true)
  })
  it('載入之後的檢查（ready）擋下：設施種類的 bodywork 不是物件、規則表的勢力或明寫的車庫勢力查不到（ContentError，寫出哪一筆）', () => {
    const kernel = (rule: Rec | undefined, bodywork: unknown, factions: string[]) => ({
      content: {
        hasKind: (kind: string) => kind === 'facility_type' || kind === 'faction' || (kind === 'bodywork_rule' && !!rule),
        list: () => [{ id: 'fac_x', bodywork }],
        get: () => rule,
        has: (_kind: string, id: string) => factions.includes(id),
      },
    }) as never
    const problems = (rule: Rec | undefined, bodywork: unknown = {}, factions = [FACTION, 'doujin']): string[] => {
      try { bodyworkFeature.ready!(kernel(rule, bodywork, factions)); return [] } catch (e) { expect(e).toBeInstanceOf(ContentError); return (e as ContentError).problems }
    }
    expect(problems(RULE)).toEqual([])
    expect(problems(undefined, undefined)).toEqual([])
    expect(problems(RULE, 'yes')).toEqual(['facility_type/fac_x：bodywork 要是物件（現在可以是空的 {}）'])
    expect(problems({ ...RULE, faction: 'f_nobody' })).toEqual(['bodywork_rule/default：faction 的勢力 f_nobody 查不到'])
    expect(problems({ ...RULE, garage: { ...DEFAULT_BODYWORK_RULE.garage, faction: 'f_ghost' } })).toEqual(['bodywork_rule/default：garage.faction 的勢力 f_ghost 查不到'])
  })
})

describe('W5a-2 付錢挑哪一種、錢不夠的句子（CHARACTER 1.4「一次付清」；Q31）', () => {
  it('價錢 0：照指定的，沒指定是帳戶；指定的不夠回 null；沒指定先帳戶、不夠再現金', () => {
    expect(payPool({ cred: 0, cash: 0 }, 0)).toBe('cred')
    expect(payPool({ cred: 0, cash: 0 }, 0, 'cash')).toBe('cash')
    expect(payPool({ cred: 100, cash: 0 }, 50, 'cash')).toBeNull()
    expect(payPool({ cred: 10, cash: 100 }, 50)).toBe('cash')
    expect(payPool({ cred: 10, cash: 10 }, 50)).toBeNull()
  })
  it('指定用現金而現金不夠：擋下、句子寫「現金付不起」；價錢 0 不出錢的變更', () => {
    const g = make({ gender: 'male', cash: 100 })
    expect(reason(() => payChange(g.state, 300, { pay: 'cash' }, '受體檢驗'))).toBe('錢不夠：受體檢驗要 300，現金付不起。')
    expect(payChange(g.state, 0, undefined, '療程')).toEqual([])
    expect(reason(() => receptorDraft(g.k, g.state, { pay: 'cash' }))).toBe('錢不夠：受體檢驗要 300，現金付不起。')
    expect(g.state.money).toEqual({ cred: 80000, cash: 100 })
  })
})

describe('W5a-3 讀存檔時 ext.bodywork 壞掉的部分當成沒有、不丟錯（DATA 第 8 節末 ext.bodywork）', () => {
  it('不是物件、療程的欄位壞掉、格子全壞：當成沒有療程；receptor 不是 true 不算', () => {
    const g = make()
    for (const bad of [5, 'x', null, { receptor: 'yes' }, { course: { start: 'a', grown: 0, price: 1, cells: [] } }, { course: { start: 0, grown: -1, price: 1, cells: [{ field: 'bust_size', to: '大', steps: 1 }] } }, { course: { start: 0, grown: 0, price: 1, cells: [{ field: 'wing', to: '大', steps: 1 }, 'x', { field: 'bust_size', to: 3, steps: 1 }, { field: 'bust_size', to: '大', steps: -1 }] } }]) {
      setExt(g, 'pc', bad)
      expect(readBodywork(g.state)).toEqual({})
    }
  })
  it('壞掉的格子丟掉、好的留下；from 不是字串當 null；days 小於 1、mutate 壞掉的不讀', () => {
    const g = make()
    setExt(g, 'pc', { receptor: true, course: { start: 10, grown: 0, price: 5, days: 0, mutate: { field: 'wing', to: '大' }, cells: [{ field: 'bust_size', from: 7, to: '大', steps: 1 }, { field: 'nope' }] } })
    expect(readBodywork(g.state)).toEqual({ receptor: true, course: { start: 10, grown: 0, price: 5, cells: [{ field: 'bust_size', from: null, to: '大', steps: 1 }] } })
  })
  it('沒有主角時讀到空的；查不到的人也是空的；寫回全空是 null（整個拿掉）', () => {
    expect(readBodywork({ actors: {}, pc: null } as never)).toEqual({})
    expect(readBodywork({ actors: {}, pc: 'pc' } as never, 'ghost')).toEqual({})
    expect(writeBodywork({ pc: null } as never, {})).toEqual({ op: 'actor.ext', id: '', key: 'bodywork', value: null })
  })
  it('壞掉的療程讀成沒有之後，可以重新報價、時間往前走也不丟錯', () => {
    const g = make()
    setExt(g, 'pc', { course: { start: 0, grown: 0, price: 1, cells: ['x'] } })
    expect(() => passTime(g, 3 * DAY)).not.toThrow()
    expect(typeof courseQuote(g.k, g.state, [{ field: 'bust_size', to: '大' }])).toBe('object')
  })
})

describe('W5a-4 勢力名與好感的退路（CHARACTER 1.4 的原因句）', () => {
  const content = (has: boolean, entry?: Rec) => ({ content: { hasKind: () => has, get: () => entry } }) as never
  it('沒有勢力這一種內容回 id；有 short 用 short、只有 name 用 name、都沒有回 id', () => {
    expect(factionName(content(false), 'f_x')).toBe('f_x')
    expect(factionName(content(true, { id: 'f_x', short: '短' }), 'f_x')).toBe('短')
    expect(factionName(content(true, { id: 'f_x', name: '長名' }), 'f_x')).toBe('長名')
    expect(factionName(content(true, { id: 'f_x', short: ' ', name: '' }), 'f_x')).toBe('f_x')
    expect(factionName(content(true, undefined), 'f_x')).toBe('f_x')
  })
  it('沒有登記好感、敵對值的量表時都當 0', () => {
    expect(standing({ meters: { has: () => false } } as never, {} as never, FACTION)).toEqual({ favor: 0, hostility: 0 })
  })
})

describe('W5a-5 受體檢驗與療程格子的擋法（CHARACTER 1.4；Q36；高優先第 4 項）', () => {
  it('車庫不驗受體；不用驗的性別擋；驗過的再驗擋（主角與夥伴各自的句子）', () => {
    const garage = make({ garage: true, gender: 'male', favor: 0 })
    expect(reason(() => receptorDraft(garage.k, garage.state))).toBe('車庫不驗受體。')
    const female = make({ gender: 'female' })
    expect(reason(() => receptorDraft(female.k, female.state))).toBe('不用驗受體。')
    const male = make({ gender: 'male', companion: true })
    male.commit(receptorDraft(male.k, male.state))
    expect(reason(() => receptorDraft(male.k, male.state))).toBe('你已經驗過受體了。')
    male.commit(receptorDraft(male.k, male.state, { who: NPC }))
    expect(reason(() => receptorDraft(male.k, male.state, { who: NPC }))).toBe('林已經驗過受體了。')
  })
  it('不在療養院時受體檢驗擋「這裡沒有做身體療程的地方。」、錢與時間不動', () => {
    const g = make({ gender: 'male', there: false })
    const t0 = toMinutes(g.state.time)
    expect(reason(() => receptorDraft(g.k, g.state))).toBe('這裡沒有做身體療程的地方。')
    expect(toMinutes(g.state.time)).toBe(t0)
  })
  it('格子不是物件：報價回「改身體的格式不對。」，開始擋同一句', () => {
    const g = make()
    expect(courseQuote(g.k, g.state, ['bust_size'] as never)).toBe('改身體的格式不對。')
    expect(reason(() => courseDraft(g.k, g.state, [null] as never))).toBe('改身體的格式不對。')
  })
  it('夥伴第一次做蜜腺的療程要先驗受體（句子寫他的名字）；夥伴已經有療程時再開擋', () => {
    const g = make({ companion: true })
    expect(courseQuote(g.k, g.state, [{ field: 'bust_size', to: '大' }], NPC)).toBe('林第一次做療程，要先驗受體。')
    g.commit(receptorDraft(g.k, g.state, { who: NPC }))
    g.commit(courseDraft(g.k, g.state, [{ field: 'thigh_size', to: '粗' }], { who: NPC }))
    expect(courseQuote(g.k, g.state, [{ field: 'bust_size', to: '大' }], NPC)).toBe('林已經有一個療程在做了，先做完或停掉。')
  })
})

describe('W5a-6 停療程（Q33：中途可停不退錢；夥伴的句子）', () => {
  it('沒有療程時停擋、狀態不動', () => {
    const g = make()
    const before = JSON.stringify(g.state.actors.pc)
    expect(reason(() => stopDraft(g.k, g.state))).toBe('現在沒有在做的療程。')
    expect(JSON.stringify(g.state.actors.pc)).toBe(before)
  })
  it('夥伴的療程：還沒長就停寫「身體照原來的樣子」；長過一級再停寫「已經長好的留著」；錢不退', () => {
    const g = make({ companion: true })
    g.commit(receptorDraft(g.k, g.state, { who: NPC }))
    g.commit(courseDraft(g.k, g.state, [{ field: 'thigh_size', to: '粗' }], { who: NPC }))
    const cred = g.state.money.cred
    const rs = g.commit(stopDraft(g.k, g.state, NPC))
    expect(rs.find((r) => r.action === 'bodywork.stop')!.outcome.summary).toBe('你停掉了林的療程：身體照原來的樣子，沒有變。')
    expect(g.state.money.cred).toBe(cred)
    g.commit(courseDraft(g.k, g.state, [{ field: 'hip_size', to: '大' }, { field: 'bust_size', to: '爆' }], { who: NPC }))
    passTime(g, 7 * DAY + 60)
    expect(readBodywork(g.state, NPC).course?.grown).toBe(1)
    const rs2 = g.commit(stopDraft(g.k, g.state, NPC))
    expect(rs2.find((r) => r.action === 'bodywork.stop')!.outcome.summary).toBe('你停掉了林的療程：已經長好的留著，沒長完的就不長了。')
    expect(readBodywork(g.state, NPC).course).toBeUndefined()
  })
})

describe('W5a-7 手術的擋法（CHARACTER 1.4 生殖器手術；Q34、Q35；高優先第 3 項）', () => {
  const ADD = { organs: ['penis', 'vulva'], private: { vulva: { size: '小', shape: '花瓣狀' } } }
  it('不在療養院、車庫：各一句', () => {
    const away = make({ gender: 'male', there: false })
    expect(surgeryQuote(away.k, away.state, ADD as never)).toBe('這裡沒有做身體療程的地方。')
    const garage = make({ gender: 'male', garage: true })
    expect(surgeryQuote(garage.k, garage.state, ADD as never)).toBe('車庫只做身體療程，不動手術。')
  })
  it('計畫不是物件或器官不認得：擋下回格式的句子，不丟錯', () => {
    const g = make({ gender: 'male' })
    expect(typeof surgeryQuote(g.k, g.state, null as never)).toBe('string')
    const wing = surgeryQuote(g.k, g.state, { organs: ['wing'] } as never)
    expect(typeof wing).toBe('string')
    expect(reason(() => surgeryDraft(g.k, g.state, { organs: ['wing'] } as never))).toBe(wing)
  })
  it('夥伴的療程還在進行、夥伴在術後休養：句子寫他的名字；主角自己在休養也擋', () => {
    const g = make({ companion: true, affinity: 80, gender: 'male' })
    g.commit(receptorDraft(g.k, g.state, { who: NPC }))
    g.commit(courseDraft(g.k, g.state, [{ field: 'thigh_size', to: '粗' }], { who: NPC }))
    expect(surgeryQuote(g.k, g.state, ADD as never, NPC)).toBe('林的療程還在進行，先做完或停掉才能動手術。')
    g.commit(stopDraft(g.k, g.state, NPC))
    g.commit(surgeryDraft(g.k, g.state, ADD as never, { who: NPC }))
    expect(recoveryUntil(g.state, NPC)).not.toBeNull()
    expect(surgeryQuote(g.k, g.state, { organs: ['penis'] } as never, NPC)).toBe('林還在術後休養，休養完再來。')
    g.commit(surgeryDraft(g.k, g.state, ADD as never))
    expect(surgeryQuote(g.k, g.state, { organs: ['penis'] } as never)).toBe('你還在術後休養，休養完再來。')
    passTime(g, 8 * DAY)
    expect(recoveryUntil(g.state)).toBeNull()
    expect(recoveryUntil(g.state, NPC)).toBeNull()
  })
  it('沒有主角時休養是 null、畫面資料不丟錯', () => {
    expect(recoveryUntil({ actors: {}, pc: null, time: { day: 1, hour: 8, minute: 0 } } as never)).toBeNull()
    const g = make()
    const v = bodyworkView(g.k, { ...g.state, pc: null } as never)
    expect(v.course).toBeNull()
    expect(v.recoveryUntil).toBeNull()
  })
})

describe('W5a-8 夥伴的長與畫面（高優先第 3 項：夥伴的長不出 body_change；UI 8.5）', () => {
  it('夥伴的身體已經是選的樣子：長的那一次寫「這一次沒有要長的地方，林的身體已經是選的樣子。」、不帶 body_change', () => {
    const g = make({ companion: true })
    g.commit(receptorDraft(g.k, g.state, { who: NPC }))
    g.commit(courseDraft(g.k, g.state, [{ field: 'thigh_size', to: '粗' }], { who: NPC }))
    // 開始之後才被別的事改成目標（例：事件）——長的那一次沒有要長的
    const c = readBodywork(g.state, NPC).course!
    const sheetTo = c.cells[0]!.to
    g.commit({ kind: 'system', action: 'test.npc', location: {}, party: [], timeline: [], changes: [{ op: 'npcs.patch', npc: NPC, patch: { look: { body: { thigh_size: sheetTo } } } } as unknown as Change], outcome: { result: 'ok', summary: '測試用。' } })
    const rs = passTime(g, 8 * DAY)
    const grow = rs.filter((r) => r.action === 'bodywork.grow')
    expect(grow).toHaveLength(1)
    expect(grow[0]!.outcome.summary).toBe('這一次沒有要長的地方，林的身體已經是選的樣子。療程做完了。')
    expect(grow[0]!.triggers ?? []).toEqual([])
  })
  it('沒有登記親密度量表時，夥伴名單的親密度當 0（同意不夠的也列出）', () => {
    const g = make({ companion: true })
    const k2 = { ...g.k, meters: { ...g.k.meters, has: (kind: string) => kind !== 'affinity' && g.k.meters.has(kind) } } as never
    const list = bodyPatients(k2, g.state)
    expect(list.map((p) => [p.id, p.affinity])).toEqual([[NPC, 0]])
  })
})
