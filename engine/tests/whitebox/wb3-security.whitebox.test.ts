// 白箱第 3 批（W3-S）：features/security 的格式、退路與畫面（敵對值、好感、掃橋）。
// 不變式 4111：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（security 分支 92.5%）。
// 規格：FACTIONS 第 5、6 節（敵對值、下限、消退、收買、區的倍率）；LIFE 2.1～2.3 節（身分、假身分）；UI 3.11 節（掃橋的框）；dev/adr/0016 G17。
// 內容一律用測試自帶的最小假資料（照 tests/features/0ee-scan-proceed-text.test.ts 的組法）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Origin, Report } from '../../src'
import { directorFeature, eventRunFeature, openEventOf } from '../../src/features/director'
import { districtMult, favorView, hostilityView, scanView, securityFeature } from '../../src/features/security'
import type { ScanSetup } from '../../src/features/security'
import { fakeIdsOf, ruleProblems } from '../../src/features/security/model'
import { personRulesFrom } from '../../src/features/security/personRules'
import { decayDraft } from '../../src/features/security/standing'
import { makeGame, passTime, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>
const FACTIONS = [
  { id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp', bribe: true },
  { id: 'f_beta', name: '貝塔幫', short: '貝塔', class: 'street', bribe: true, hostility_mult: { d_hot: 3 } },
  { id: 'f_gamma', name: '伽瑪會', short: '伽瑪', class: 'street', bribe: true },
]
const DISTRICTS = [
  { id: 'd_hot', name: '熱區', hostility_mult: { f_alpha: 2, '*': 1.5 } },
  { id: 'd_cold', name: '冷區' },
]
const SKILLS = [{ id: 'perform', name: '表演', attr: 'charm', desc: '演一個你不是的人。' }]
const item = (id: string, more: Rec = {}) => ({ id, name: id, desc: `${id}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
const ITEMS = [
  item('fake_a', { name: '假證甲', tags: ['fake_id'], grade: 2 }),
  item('fake_b', { name: '假證乙', tags: ['fake_id'], grade: 2 }),
  item('fake_big', { name: '假證特', tags: ['fake_id'], grade: 5 }),
  item('fake_one', { name: '假證一', tags: ['fake_id'] }),
]
const PACK: ContentPack = { id: 'wb3_security', content: { skill: SKILLS, faction: FACTIONS, district: DISTRICTS, item: ITEMS } as unknown as ContentPack['content'] }
const DISTRICT_KIND: Feature = { id: 'test_districts', install: (k) => k.content.defineKind({ kind: 'district', owner: 'test', validate: () => [] }) }
const caller: Feature = { id: 'caller', install: (k) => k.hooks.on('activity.end', 'caller', () => undefined) }

interface Opts { inv?: Array<{ id: string; qty: number }>; identity?: string; noPc?: boolean; time?: GameState['time'] }
const make = (o: Opts = {}) => makeGame({
  features: [DISTRICT_KIND, directorFeature, eventRunFeature, securityFeature, caller],
  content: [PACK], seed: 7,
  pc: { skills: { perform: 1 }, ...(o.identity ? { ext: { identity: { class: o.identity } } } : {}) } as never,
  patch: { money: { cred: 0, cash: 5000 }, time: o.time ?? { day: 3, hour: 10, minute: 0 }, ...(o.inv ? { inventory: o.inv } : {}) } as Partial<GameState>,
}).game
type G = ReturnType<typeof make>

const gate = (o: Partial<ScanSetup> = {}): ScanSetup => ({ point: 'gate_a', name: '企業大門', strength: 2, faction: 'f_alpha', ...o })
const scan = (g: G, setup: unknown = gate()): Report[] => g.launch('scan', setup as never, { by: 'caller', ref: 'gate1', ext: {} } as Origin)
const commit = (g: G, changes: Change[]): Report[] =>
  g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } as never)

// ===================================================================================================================

describe('W3-S1 security_rule 的格式（FACTIONS 第 5、6 節的規則表；M4-security-m4 personRules）', () => {
  it('favor_bands 不是五個遞增、從 0 起的整數 → 擋', () => {
    expect(ruleProblems({ favor_bands: [0, 20, 40, 60] })).toContain('favor_bands 要是五個遞增的整數，第一個是 0、最後不超過 100')
    expect(ruleProblems({ favor_bands: [5, 20, 40, 60, 80] })).toContain('favor_bands 要是五個遞增的整數，第一個是 0、最後不超過 100')
    expect(ruleProblems({ favor_bands: [0, 20, 20, 60, 80] })).toHaveLength(1)
    expect(ruleProblems({ favor_bands: [0, 20, 40, 60, 80] })).toEqual([])
  })
  it('decay_quiet 比 decay_weekly 小 → 擋（沒有新的敵對值只會消退得更多）；相等可以', () => {
    expect(ruleProblems({ decay_weekly: 5, decay_quiet: 3 })).toEqual(['decay_quiet 不能比 decay_weekly 小（沒有新的敵對值只會消退得更多）'])
    expect(ruleProblems({ decay_weekly: 5, decay_quiet: 5 })).toEqual([])
  })
  it('readers 不是物件、某一組不是物件、某一格不是整數、多的欄位 → 各擋一句', () => {
    expect(ruleProblems({ readers: ['cyber'] })).toEqual(['readers 要是 { 勢力的 id: [cyber、sink、contract] }'])
    expect(ruleProblems({ readers: { f_alpha: ['cyber', 'aura'] } })).toEqual(['readers.f_alpha 要是 cyber、sink、contract 的陣列'])
    expect(ruleProblems({ sink_see: 3 })).toEqual(['sink_see 要是 { per_strength, base, per_hide }'])
    expect(ruleProblems({ sink_see: { base: 0 } })).toEqual(['sink_see.base 要是 1 以上的整數'])
    expect(ruleProblems({ cyber_fine: { register: -1, extra: 1 } })).toEqual(['cyber_fine.extra 不是這一組的欄位（register、permit）', 'cyber_fine.register 要是 0 以上的整數'])
    expect(ruleProblems({ cyber_lock_hours: 0 })).toEqual(['cyber_lock_hours 要是 1 以上的整數'])
    expect(ruleProblems({ sink_notice: 50, sink_stop: 40 })).toEqual(['sink_stop 不能比 sink_notice 小'])
  })
  it('personRulesFrom：壞的那一格用預設，好的照收；readers 去重、壞的那一個勢力略過', () => {
    const r = personRulesFrom({ cyber_lock_hours: 0, sink_see: 'x', cyber_fine: { register: 99, permit: -1 }, readers: { f_alpha: ['sink', 'sink', 'cyber'], f_beta: ['aura'] } })
    const d = personRulesFrom(undefined)
    expect(r.cyber_lock_hours).toBe(d.cyber_lock_hours)
    expect(r.sink_see).toEqual(d.sink_see)
    expect(r.cyber_fine).toEqual({ ...d.cyber_fine, register: 99 })
    expect(r.readers).toEqual({ f_alpha: ['sink', 'cyber'] })
  })
})

describe('W3-S2 假身分的清單（LIFE 2.3 節；ADR G17：等級 1～3、挑等級夠的最低一張）', () => {
  it('同一種只算一次、等級夾在 1～3（物品等級 5 當 3）；照等級再照 id 排', () => {
    const g = make({ inv: [{ id: 'fake_b', qty: 1 }, { id: 'fake_a', qty: 1 }, { id: 'fake_big', qty: 1 }, { id: 'fake_b', qty: 2 }, { id: 'fake_one', qty: 1 }] })
    expect(fakeIdsOf(g.k, g.state)).toEqual([
      { item: 'fake_one', name: '假證一', grade: 1 },
      { item: 'fake_a', name: '假證甲', grade: 2 },
      { item: 'fake_b', name: '假證乙', grade: 2 },
      { item: 'fake_big', name: '假證特', grade: 3 },
    ])
  })
})

describe('W3-S3 有期限的下限（FACTIONS 6.1 節；floor.ts security.floor）：格式錯誤整份報告不套、狀態不動', () => {
  const cases: Array<[string, Rec, RegExp]> = [
    ['key 空白', { op: 'security.floor', key: '', value: 10, until: 100 }, /key 要是勢力的 id/],
    ['value 超過 100', { op: 'security.floor', key: 'f_alpha', value: 101, until: 100 }, /value 要是 1～100 的整數/],
    ['value 0', { op: 'security.floor', key: 'f_alpha', value: 0, until: 100 }, /value 要是 1～100 的整數/],
    ['until 負的', { op: 'security.floor', key: 'f_alpha', value: 10, until: -1 }, /until 要是 0 以上的整數/],
  ]
  for (const [name, change, re] of cases) {
    it(`${name} → 擋下`, () => {
      const g = make()
      const before = stateHash(g.state)
      expect(() => commit(g, [change as unknown as Change])).toThrow(re)
      expect(stateHash(g.state)).toBe(before)
    })
  }
})

describe('W3-S4 區的倍率（FACTIONS 6.2 節；M7-engine-followups-5 GP7）：勢力自己寫的 → 區寫的那個勢力 → 區的 * → 1', () => {
  it('沒有區、查不到的區、勢力自己寫的、區寫的、區的 *', () => {
    const g = make()
    expect(districtMult(g.k, undefined, 'f_alpha')).toBe(1)
    expect(districtMult(g.k, 'd_cold', 'f_alpha')).toBe(1)
    expect(districtMult(g.k, 'd_nope', 'f_alpha')).toBe(1)
    expect(districtMult(g.k, 'd_hot', 'f_beta')).toBe(3)
    expect(districtMult(g.k, 'd_hot', 'f_alpha')).toBe(2)
    expect(districtMult(g.k, 'd_hot', 'f_gamma')).toBe(1.5)
  })
})

describe('W3-S5 掃橋的身分（LIFE 2.1、2.2 節；UI 3.11 節的第一步）', () => {
  it('無籍到要市民以上的點：一律攔，句子寫「以上」；照常過與假身分都鎖著', () => {
    const g = make({ identity: 'unregistered' })
    scan(g, gate({ need_class: 'citizen' }))
    const v = scanView(g.k, g.state)!
    expect(v.steps[0]).toEqual({ id: 'identity', name: '身分', state: 'attention', note: '這裡要市民以上的身分才進得去，你是無籍，被攔了下來。' })
    expect(v.options.find((o) => o.id === 'proceed')!.locked).toBe('這裡要市民以上的身分才進得去，你是無籍，被攔了下來。')
  })
  it('無籍到沒寫 need_class、強度 1 以上的點：沒有橋 ID 可以掃', () => {
    const g = make({ identity: 'unregistered' })
    scan(g, gate({ strength: 1 }))
    expect(scanView(g.k, g.state)!.steps[0]!.note).toBe('你是無籍，沒有橋 ID 可以掃，進不了要掃橋的地方。')
  })
  it('社員到要市民以上的點（沒有東西也沒被認出來）：直接過，不開事件', () => {
    const g = make({ identity: 'member' })
    const rs = scan(g, gate({ need_class: 'citizen' }))
    expect(openEventOf(g.state)).toBeNull()
    expect(rs.some((r) => r.action === 'scan.pass')).toBe(true)
  })
  it('身分符合寫明要的那一級：「這裡要社員，符合」（社員不寫「以上」）、「這裡要市民以上，符合」', () => {
    const g = make({ identity: 'member', inv: [{ id: 'fake_a', qty: 1 }] })
    g.state.meters.hostility = { f_alpha: 30 } as never // 被認出來：要開事件
    scan(g, gate({ need_class: 'member' }))
    expect(scanView(g.k, g.state)!.steps[0]).toEqual({ id: 'identity', name: '身分', state: 'pass', note: '你是社員，這裡要社員，符合。' })
    const h = make({ inv: [{ id: 'fake_a', qty: 1 }] })
    h.state.meters.hostility = { f_alpha: 30 } as never
    scan(h, gate({ need_class: 'citizen' }))
    expect(scanView(h.k, h.state)!.steps[0]!.note).toBe('你的橋 ID 掃得過，這裡要市民以上，符合。')
  })
  it('設定壞掉（名字空白）→ 擋下、不開事件；沒有主角 → 擋下', () => {
    const g = make()
    expect(() => scan(g, { point: 'p', name: '  ', strength: 1 })).toThrow('掃橋的點要有名字（name）。')
    expect(openEventOf(g.state)).toBeNull()
    const h = make()
    h.state.pc = null as never
    expect(() => scan(h, gate())).toThrow('還沒有主角，沒有人可以掃。')
  })
})

describe('W3-S6 掃橋的敵對值那一步（FACTIONS 5.2 節：記名以上認得你的臉，最高一段一律攔）', () => {
  it('通緝（最高一段）：那一步寫通緝、照常過與假身分都鎖、句子寫勢力的短名', () => {
    const g = make({ inv: [{ id: 'fake_big', qty: 1 }] })
    g.state.meters.hostility = { f_alpha: 100 } as never
    scan(g)
    const v = scanView(g.k, g.state)!
    expect(v.steps[1]).toEqual({ id: 'hostility', name: '敵對值', state: 'attention', note: '阿爾法通緝著你（100），它的檢查哨一律攔你。' })
    expect(v.options.find((o) => o.id === 'proceed')!.locked).toBe('阿爾法通緝著你，它的檢查哨一律攔你，只有掉頭走得通。')
    expect(v.options.find((o) => o.id === 'fake')!.locked).toBe('阿爾法通緝著你，它的檢查哨一律攔你，只有掉頭走得通。')
    expect(v.options.find((o) => o.id === 'turn_back')!.locked).toBeNull()
  })
})

describe('W3-S7 敵對值與好感的清單（UI 3.11 節；FACTIONS 第 5、6 節）', () => {
  it('敵對值：0 而且沒有下限的不列；同分照勢力 id 排；只有下限的也列', () => {
    const g = make()
    g.state.meters.hostility = { f_gamma: 30, f_alpha: 30, f_beta: 0 } as never
    g.state.meters.hostility_floor = { f_beta: 0 } as never
    expect(hostilityView(g.k, g.state).map((r) => r.faction)).toEqual(['f_alpha', 'f_gamma'])
    g.state.meters.hostility_floor = { f_beta: 15 } as never
    expect(hostilityView(g.k, g.state).map((r) => [r.faction, r.floor])).toEqual([['f_alpha', 0], ['f_gamma', 0], ['f_beta', 15]])
  })
  it('好感：起始值的不列；同分照勢力 id 排', () => {
    const g = make()
    g.state.meters.favor = { f_gamma: 40, f_alpha: 40, f_beta: 10 } as never
    expect(favorView(g.k, g.state).map((r) => r.faction)).toEqual(['f_alpha', 'f_gamma'])
  })
})

describe('W3-S8 每週消退與下限（FACTIONS 6.1 節：每週一 −5，那一週沒有新的再 −5；不低於下限）', () => {
  it('那一週有新的敵對值、但敵對值已經在下限上：沒有勢力降，報告寫「沒有勢力的敵對值要消退」並清掉「這一週有新的」', () => {
    const g = make()
    g.state.meters.hostility_floor = { f_alpha: 10 } as never
    commit(g, [{ op: 'meter', kind: 'hostility', key: 'f_alpha', delta: 10 } as never])
    expect(g.state.meters.hostility?.f_alpha).toBe(10)
    const d = decayDraft(g.k, g.state, g.state.time, { day: 7, hour: 12, minute: 0 })
    expect(d).not.toBeNull()
    expect(d!.outcome.summary).toBe('過了一週，沒有勢力的敵對值要消退。')
    expect(d!.timeline).toEqual([])
    const rs = passTime(g, (7 - 3) * 1440 + 2 * 60)
    expect(rs.some((r) => r.action === 'security.decay')).toBe(true)
    expect(g.state.meters.hostility?.f_alpha).toBe(10)
    // 清掉之後下一週沒有新的：不再出報告（沒有勢力降、也沒有要清的）
    expect(decayDraft(g.k, g.state, g.state.time, { day: 14, hour: 12, minute: 0 })).toBeNull()
  })
  it('永久的下限用 set 抬高到比敵對值高：同一份報告裡敵對值跟上', () => {
    const g = make()
    g.state.meters.hostility = { f_alpha: 10 } as never
    commit(g, [{ op: 'meter', kind: 'hostility_floor', key: 'f_alpha', set: 30 } as never])
    expect(g.state.meters.hostility_floor?.f_alpha).toBe(30)
    expect(g.state.meters.hostility?.f_alpha).toBe(30)
  })
  it('下限用 set 降下來：敵對值不動', () => {
    const g = make()
    g.state.meters.hostility = { f_alpha: 40 } as never
    g.state.meters.hostility_floor = { f_alpha: 30 } as never
    commit(g, [{ op: 'meter', kind: 'hostility_floor', key: 'f_alpha', set: 10 } as never])
    expect(g.state.meters.hostility?.f_alpha).toBe(40)
  })
})
