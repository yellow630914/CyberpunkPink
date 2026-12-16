// 驗收測試：dev/work/M7-ts-data.md（第 43 張，cpp-data）。身體療程與生殖器手術的正式資料：規則表 bodywork_rule、療養院的 bodywork 欄位、
// 事件範圍 bodywork 與身體感覺的事件（body_change、bodywork_day）。
// 規格：CHARACTER 1.4（規則與數字）、1.2（十四欄的可選值與級數順序）；DATA 第 8 節末、第 12 節；EVENTS 3.1、3.3；LEWD_SYSTEM 第 9 節；M7-plan 第 43 張與 9.4 U。
// 資料到齊之前這個檔照預期失敗；做完搬到 engine/tests/data/M7-ts-data.test.ts（import 的相對路徑不變）。
// 硬規則（測試只掃我們自己的內建資料，不處理任何玩家匯入的東西）：全員成年；不寫血腥與手術的過程；不寫懷孕。

import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { BODY_FIELDS, BODY_GRADED } from '../../src/features/creation'
import { allFeatures } from '../../src/features'
import { DEFAULT_BODYWORK_RULE } from '../../src/features/bodywork'
import { previewScope } from '../../src/features/director/flow'
import { BASE_PACK, CORE_PACK, PROVISIONAL_M7_TS, RULES_PACK, SOURCES_M7_TS } from '../../data'

type Rec = Record<string, any>
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const list = (kind: string): Rec[] => (CORE_PACK.content[kind] ?? []) as unknown as Rec[]
const plain = <T>(v: T): unknown => JSON.parse(JSON.stringify(v))
const FLUID_TAG = 'tendency:性別流動'
const bwEvents = (): Rec[] => list('event').filter((e) => e.scope === 'bodywork')

describe('M7-ts-data：載入與出處', () => {
  it('帶著全部功能載入整包資料沒有錯，引用都找得到', () => {
    expect(() => game()).not.toThrow()
    expect(game().k.content.checkRefs()).toEqual([])
  })

  it('每一批都寫了出處；暫定的格子都真的存在', () => {
    for (const key of ['bodywork_rule', 'facility_type/sanatorium', 'event_scope/bodywork', 'event']) expect(SOURCES_M7_TS[key], key).toMatch(/\S/)
    const g = game()
    for (const [kind, cells] of Object.entries(PROVISIONAL_M7_TS)) {
      expect(cells.length, kind).toBeGreaterThan(0)
      expect(g.k.content.hasKind(kind), kind).toBe(true)
    }
  })

  it('分包：規則表在規則包，事件在基本世界；兩包不重複', () => {
    expect([(RULES_PACK.content.bodywork_rule ?? []).length, (BASE_PACK.content.bodywork_rule ?? []).length]).toEqual([1, 0])
    const inBase = (BASE_PACK.content.event ?? []).filter((e) => (e as Rec).scope === 'bodywork').length
    expect(inBase).toBe(bwEvents().length)
    expect((RULES_PACK.content.event ?? []).length).toBe(0)
  })
})

describe('M7-ts-data：規則表 bodywork_rule', () => {
  it('一筆 default；除了名稱與 surgery.requires_tags，每一格等於程式內建的預設（每個欄位都寫）', () => {
    expect(list('bodywork_rule')).toHaveLength(1)
    const { id, name, ...rest } = game().k.content.get('bodywork_rule', 'default') as Rec
    expect([id, typeof name]).toEqual(['default', 'string'])
    const def = plain(DEFAULT_BODYWORK_RULE) as Rec
    const got = plain(rest) as Rec
    expect(Object.keys(got).sort()).toEqual(Object.keys(def).sort())
    const { requires_tags: gotTags, ...gotSurgery } = got.surgery
    const { requires_tags: defTags, ...defSurgery } = def.surgery
    expect({ ...got, surgery: gotSurgery }).toEqual({ ...def, surgery: defSurgery })
    expect(defTags).toEqual(['intimate_body'])
    expect(gotTags).toEqual(['intimate_body', FLUID_TAG])
  })

  it('性別流動的標籤 id 照題材標籤的寫法 tendency:<標籤>（BOND_QUESTS、LURE_EVENTS、QUESTS 的「篩選」同一寫法）', () => {
    expect(FLUID_TAG).toMatch(/^tendency:.+/)
    expect((list('bodywork_rule')[0]!.surgery as Rec).requires_tags).toContain(FLUID_TAG)
  })

  it('看好感的勢力 nectar 在資料裡，沒有重複新增', () => {
    expect(list('bodywork_rule')[0]!.faction).toBe('nectar')
    expect(game().k.content.has('faction', 'nectar')).toBe(true)
    expect(list('faction').filter((f) => f.id === 'nectar')).toHaveLength(1)
  })

  it('CHARACTER 1.4 的數字：好感 40／80、敵對 40、最多 3 格、7 天一級、4 小時、價錢、九折八五折、手術 8 小時與 7 天、受體 C$300 一小時', () => {
    const r = list('bodywork_rule')[0]!
    expect(r.favor).toEqual({ course: 40, surgery: 80 })
    expect(r.refuse_hostility).toBe(40)
    expect(r.course).toEqual({ max_cells: 3, days_per_step: 7, minutes: 240, price: { graded: 1200, face_gender: 2400, shape: 1800 }, discounts: [{ favor: 60, mult: 0.9 }, { favor: 80, mult: 0.85 }] })
    expect(r.surgery).toMatchObject({ minutes: 480, price: { add: 12000, remove: 12000, swap: 18000 }, recovery_days: 7 })
    expect(r.receptor).toEqual({ genders: ['male'], price: 300, minutes: 60 })
  })
})

describe('M7-ts-data：療養院', () => {
  it('療養院（sanatorium）有 bodywork 欄位（空物件）；車庫生技的同人攤（fan_stall）寫 garage: true（高優先第 4 項）；其他設施沒有；原本的欄位不動', () => {
    const sana = list('facility_type').find((f) => f.id === 'sanatorium')!
    expect(sana.bodywork).toEqual({})
    expect(sana).toMatchObject({ name: '療養院', functions: ['heal', 'train'], therapy: { kind: 'counsel' } })
    expect(list('facility_type').find((f) => f.id === 'fan_stall')!.bodywork).toEqual({ garage: true })
    expect(list('facility_type').filter((f) => f.bodywork !== undefined).map((f) => f.id).sort()).toEqual(['fan_stall', 'sanatorium'])
  })
})

describe('M7-ts-data：事件範圍 bodywork', () => {
  it('收 body_change 與 bodywork_day，機率各在 30～50%', () => {
    const scope = list('event_scope').find((s) => s.id === 'bodywork')!
    expect(Object.keys(scope.triggers).sort()).toEqual(['body_change', 'bodywork_day'])
    for (const p of Object.values(scope.triggers) as number[]) {
      expect(p).toBeGreaterThanOrEqual(0.3)
      expect(p).toBeLessThanOrEqual(0.5)
    }
  })
})

describe('M7-ts-data：身體感覺的事件', () => {
  const g = game()
  const preview = (point: string, where: Rec) => previewScope(g.k, g.state, 'bodywork', point, where).events.map((e) => e.id)
  const textOf = (id: string): string => g.k.content.get<Rec & { id: string }>('event', id)!.text as string

  it('每一筆都是範圍 bodywork 的不擋的通知，只有一句 text；id 不重複；都有名稱', () => {
    const es = bwEvents()
    expect(es.length).toBeGreaterThan(0)
    expect(new Set(es.map((e) => e.id)).size).toBe(es.length)
    for (const e of es) {
      expect(e.id, e.id).toMatch(/^ev_bw_/)
      expect([e.blocking, typeof e.name, typeof e.text], e.id).toEqual([false, 'string', 'string'])
      expect(e.triggers, e.id).toHaveLength(1)
      expect(['body_change', 'bodywork_day']).toContain(e.triggers[0])
    }
  })

  it('有級數的十欄：每欄往上、往下各剛好一筆（where 帶 dir），句子不變（同一欄同一個方向一句、上下不同句）；每一個相鄰的級別、往上與往下都剛好對到那一筆', () => {
    expect([...BODY_GRADED].sort()).toEqual(['bust_size', 'face_gender', 'finger_length', 'foot_arch', 'foot_size', 'hand_size', 'hip_size', 'thigh_size', 'thigh_tone', 'waist_size'])
    const course = bwEvents().filter((e) => e.triggers[0] === 'body_change' && e.where.kind === 'course' && BODY_GRADED.includes(e.where.field))
    expect(course).toHaveLength(BODY_GRADED.length * 2)
    for (const f of BODY_GRADED) {
      const own = course.filter((e) => e.where.field === f)
      expect(own.map((e) => e.where.dir).sort(), f).toEqual(['down', 'up'])
      expect(own.map((e) => e.id).sort(), f).toEqual([`ev_bw_${f}_down`, `ev_bw_${f}_up`])
      for (const e of own) expect(Object.keys(e.where).sort(), e.id).toEqual(['dir', 'field', 'kind'])
      const levels = (BODY_FIELDS as unknown as Record<string, readonly string[]>)[f]!
      for (let i = 0; i + 1 < levels.length; i++) {
        const [a, b] = [levels[i]!, levels[i + 1]!]
        // 觸發點帶 from、to 與 dir（features/bodywork/time.ts）；事件的 where 只看 field、kind、dir
        expect(preview('body_change', { field: f, kind: 'course', from: a, to: b, dir: 'up' }), `${f} ${a}→${b}`).toEqual([`ev_bw_${f}_up`])
        expect(preview('body_change', { field: f, kind: 'course', from: b, to: a, dir: 'down' }), `${f} ${b}→${a}`).toEqual([`ev_bw_${f}_down`])
      }
      expect(textOf(`ev_bw_${f}_up`), f).not.toBe(textOf(`ev_bw_${f}_down`))
      // 沒帶 dir（舊的觸發點）就不對到
      expect(preview('body_change', { field: f, kind: 'course', from: levels[0], to: levels[1] }), `${f} 沒有 dir`).toEqual([])
    }
  })

  it('形狀類四欄：換成任何值都剛好對到一筆', () => {
    for (const f of ['bust_shape', 'waist_shape', 'hip_shape', 'face_shape']) {
      const levels = (BODY_FIELDS as unknown as Record<string, readonly string[]>)[f]!
      for (const to of levels) expect(preview('body_change', { field: f, kind: 'course', from: levels[0] === to ? levels[1] : levels[0], to }), `${f}→${to}`).toHaveLength(1)
    }
  })

  it('手術：penis、vulva、both 之間的六個走法各剛好一筆，都標 intimate_body；療程的事件不會被手術的觸發點對到', () => {
    const O = ['penis', 'vulva', 'both']
    for (const a of O) for (const b of O) {
      if (a === b) continue
      const got = preview('body_change', { field: 'organs', kind: 'surgery', from: a, to: b })
      expect(got, `${a}→${b}`).toHaveLength(1)
      expect(g.k.content.get<Rec & { id: string }>('event', got[0]!)!.tags, `${a}→${b}`).toEqual(['intimate_body'])
    }
    expect(preview('body_change', { field: 'bust_size', kind: 'surgery', from: '平', to: '小' })).toEqual([])
  })

  it('每日事件：療程第 1～35 天（最長 5 級 × 7 天）每一天剛好一筆；第 36 天沒有', () => {
    for (let day = 1; day <= 35; day++) expect(preview('bodywork_day', { day }), `第 ${day} 天`).toHaveLength(1)
    expect(preview('bodywork_day', { day: 36 })).toEqual([])
    expect(preview('bodywork_day', { day: 0 })).toEqual([])
  })

  it('一個觸發點不會對到另一個觸發點的事件', () => {
    expect(preview('bodywork_day', { field: 'bust_size', kind: 'course', from: '平', to: '小' })).toEqual([])
  })

  it('關掉「身體的私密描寫」時，手術的事件不出現；身形的事件照常', () => {
    const h = game()
    h.state.rules.contentOff = ['intimate_body']
    const at = (point: string, where: Rec) => previewScope(h.k, h.state, 'bodywork', point, where).events.map((e) => e.id)
    expect(at('body_change', { field: 'organs', kind: 'surgery', from: 'penis', to: 'both' })).toEqual([])
    expect(at('body_change', { field: 'bust_size', kind: 'course', from: '平', to: '小', dir: 'up' })).toHaveLength(1)
  })

  it('硬規則：不寫血腥與手術的過程、不寫懷孕、不寫幼態；每一句都是身體的感覺（有字、不太長）', () => {
    const bad = /[刀血縫]|切開|麻醉|傷口|手術刀|縫合|懷孕|孕|幼|蘿莉|未成年|少女|兒童|小孩/
    for (const e of bwEvents()) {
      expect(e.text as string, e.id).not.toMatch(bad)
      expect((e.text as string).length, e.id).toBeGreaterThan(10)
      expect((e.text as string).length, e.id).toBeLessThan(120)
    }
  })
})
