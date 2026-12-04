// 驗收測試：dev/work/M7-post-core.md（cpp-architect；完成，從 tests/pending 搬來）。發文的後果與閒話的核心那一半：閒話清單（state.buzz）、變更 buzz.add、唯一的查詢入口 buzzList、
// buzzView、效果與條件 buzz、提示詞變數 {{buzz}}、願意上鏡 willingOnCamera、往一個範圍裡推量表 meterPushWithin。
// 規格：dev/adr/0026 第五、六、七節；MEDIA 13.2 節；NPC_SYSTEM 7.3 節；EVENTS 2.2、2.4 節；PROMPTS 2.9 節；不變式 1532～1539。
// 內容用測試自帶的最小假資料：兩個區（玩具功能定義 district 種類）、兩個勢力、兩個人；量表用 testkit 的替身。

import { describe, expect, it } from 'vitest'
import type { BuzzEntry, Feature, GameState, Kernel } from '../../src'
import {
  BUZZ_MAX, BUZZ_SPREAD_MINUTES, BUZZ_TEXT_MAX, MINUTES_PER_DAY, buzzKeepDays, buzzList, buzzLogOf, buzzText, buzzView, effectCtx, meterOf, meterPushWithin, packSave, saveMeta, toMinutes,
  unpackSave, validateState, willingOnCamera,
} from '../../src'
import { makeActor, makeKernel, makeState, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
const DAY = MINUTES_PER_DAY

const PLACES: Feature = {
  id: 'buzz_places',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'buzz_places', validate: () => [] })
  },
}

function kernel(features: Feature[] = []): Kernel {
  const k = makeKernel([PLACES, ...features])
  k.content.load('district', [{ id: 'test', name: '測試區' }, { id: 'other', name: '別區' }])
  k.content.load('faction', [{ id: 'f_a', name: '甲幫全名', short: '甲幫', class: 'street' }, { id: 'f_b', name: '乙公司', short: '乙', class: 'corp' }])
  k.content.load('npc', [{ id: 'npc_ann', name: '安' }, { id: 'npc_ray', name: '雷', stream_ok: true }])
  return k
}

const at = (day: number, hour = 12): GameState['time'] => ({ day, hour, minute: 0 })
const stateAt = (day: number, hour = 12, o: Rec = {}): GameState => makeState({ seed: 7, patch: { time: at(day, hour), ...o } })
const now = (s: GameState) => toMinutes(s.time)
const builtin = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'builtin' })
const ai = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'ai' })
const condCtx = (k: Kernel, s: GameState) => ({ state: s, stats: k.stats, timeRules: k.timeRules })

/** 直接加一則（buzz.add）。o 蓋掉預設：在測試區、熱度 1、關於安、真的、來源 event。 */
function add(k: Kernel, s: GameState, o: Partial<Omit<BuzzEntry, 'key'>> = {}): void {
  k.changes.applyAll(s, [{ op: 'buzz.add', entry: { at: now(s), district: 'test', heat: 1, about: { people: ['npc_ann'], factions: [] }, text: '聽說安昨晚在碼頭。', fact: true, source: 'event', ...o } } as never])
}
/** 往後走 minutes 分鐘（直接改時間；查詢照時間現算）。第 1 天 00:00 是 0 分鐘，所以天數要加 1。 */
function wait(s: GameState, minutes: number): void {
  const t = now(s) + minutes
  s.time = { day: Math.floor(t / DAY) + 1, hour: Math.floor((t % DAY) / 60), minute: t % 60 }
}

// ===================================================================================================================
describe('存放與變更 buzz.add（1532）', () => {
  it('沒有閒話時 state.buzz 不存在、buzzLogOf 是空的；加一則發 key b1、b2…，seq 跟著加', () => {
    const k = kernel()
    const s = stateAt(10)
    expect(s.buzz).toBeUndefined()
    expect(buzzLogOf(s)).toEqual({ seq: 0, list: [] })
    add(k, s)
    add(k, s, { text: '第二則。' })
    expect(buzzLogOf(s).seq).toBe(2)
    expect(buzzLogOf(s).list.map((b) => b.key)).toEqual(['b1', 'b2'])
    expect(buzzLogOf(s).list[0]).toMatchObject({ key: 'b1', at: now(s), district: 'test', heat: 1, about: { people: ['npc_ann'], factions: [] }, text: '聽說安昨晚在碼頭。', fact: true, source: 'event' })
  })

  it('格式不對的不合法：沒有字、字超過 80、熱度不是 1～3、about 一個對象都沒有、多的欄位', () => {
    const k = kernel()
    const s = stateAt(10)
    expect(() => add(k, s, { text: '' })).toThrow()
    expect(() => add(k, s, { text: '字'.repeat(BUZZ_TEXT_MAX + 1) })).toThrow()
    expect(() => add(k, s, { heat: 4 as never })).toThrow()
    expect(() => add(k, s, { about: { people: [], factions: [] } })).toThrow()
    expect(() => add(k, s, { extra: 1 } as never)).toThrow()
    expect(BUZZ_TEXT_MAX).toBe(80)
  })

  it('套用時清掉到期的；還超過 30 則就丟最舊的', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { text: '舊的。' })
    wait(s, 8 * DAY)
    add(k, s, { text: '新的。' })
    expect(buzzLogOf(s).list.map((b) => b.text)).toEqual(['新的。'])
    for (let i = 0; i < BUZZ_MAX + 2; i++) { wait(s, 1); add(k, s, { text: `第 ${i} 則。` }) }
    const list = buzzLogOf(s).list
    expect(BUZZ_MAX).toBe(30)
    expect(list).toHaveLength(BUZZ_MAX)
    expect(list.map((b) => b.text)).not.toContain('新的。')
    expect(list.map((b) => b.text)).not.toContain('第 0 則。')
    expect(list.at(-1)!.text).toBe(`第 ${BUZZ_MAX + 1} 則。`)
  })

  it('存讀檔：state.buzz 照存照讀（不升存檔版本、存檔的檢查不擋）', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { tags: ['x'], adult: true, ref: 'sp1' })
    expect(validateState(s)).toEqual([])
    const r = unpackSave(packSave(s, saveMeta(s, 'manual', '2026-12-04T00:00:00Z')))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.file.state.buzz).toEqual(s.buzz)
    expect(buzzList(r.file.state)).toEqual(buzzList(s))
  })

  it('壞掉的 state.buzz 當空的讀；壞的單筆略過', () => {
    const k = kernel()
    const s = stateAt(10)
    ;(s as Rec).buzz = 'broken'
    expect(buzzLogOf(s)).toEqual({ seq: 0, list: [] })
    expect(() => buzzList(s)).not.toThrow()
    ;(s as Rec).buzz = { seq: 3, list: [{ key: 'b1' }, { key: 'b2', at: now(s), heat: 1, about: { people: ['npc_ann'], factions: [] }, text: '好的那一則。', fact: true, source: 'event', district: 'test' }] }
    expect(buzzList(s).map((b) => b.key)).toEqual(['b2'])
    add(k, s)
    expect(buzzLogOf(s).list.map((b) => b.key)).toEqual(['b2', 'b4'])
  })
})

// ===================================================================================================================
describe('傳到哪裡、存多久（1533）', () => {
  it('熱度 1 只在產生的區；熱度 2 滿 24 小時之後全城；熱度 3 當下全城；沒有區的一律全城', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { heat: 1, text: '一。' })
    add(k, s, { heat: 2, text: '二。' })
    add(k, s, { heat: 3, text: '三。' })
    add(k, s, { heat: 1, district: undefined, text: '沒有區。' })
    const texts = (q: Rec) => buzzList(s, q).map((b) => b.text).sort()
    expect(texts({ district: 'test' })).toEqual(['一。', '三。', '二。', '沒有區。'].sort())
    expect(texts({ district: 'other' })).toEqual(['三。', '沒有區。'].sort())
    expect(texts({ district: null })).toEqual(['三。', '沒有區。'].sort())
    expect(BUZZ_SPREAD_MINUTES).toBe(24 * 60)
    wait(s, BUZZ_SPREAD_MINUTES - 1)
    expect(texts({ district: 'other' })).not.toContain('二。')
    wait(s, 1)
    expect(texts({ district: 'other' })).toContain('二。')
  })

  it('here：傳到主角所在的那一區；主角不在任何一區時只算全城的', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { heat: 1, district: 'other', text: '別區的。' })
    add(k, s, { heat: 1, text: '這一區的。' })
    expect(buzzList(s, { here: true }).map((b) => b.text)).toEqual(['這一區的。'])
    s.location = { ...s.location, district: 'other' }
    expect(buzzList(s, { here: true }).map((b) => b.text)).toEqual(['別區的。'])
    s.location = { scene: '海上' }
    expect(buzzList(s, { here: true })).toEqual([])
  })

  it('存 7 天、熱度 3 存 14 天，到期就不在任何查詢裡', () => {
    const k = kernel()
    const s = stateAt(10)
    expect([buzzKeepDays(1), buzzKeepDays(2), buzzKeepDays(3)]).toEqual([7, 7, 14])
    add(k, s, { heat: 2, text: '二。' })
    add(k, s, { heat: 3, text: '三。' })
    wait(s, 7 * DAY - 1)
    expect(buzzList(s).map((b) => b.text).sort()).toEqual(['三。', '二。'].sort())
    wait(s, 1)
    expect(buzzList(s).map((b) => b.text)).toEqual(['三。'])
    wait(s, 7 * DAY)
    expect(buzzList(s)).toEqual([])
  })
})

// ===================================================================================================================
describe('唯一的查詢入口 buzzList 與 buzzView（1534）', () => {
  it('條件：npc、faction、pc、min_heat、fact 寫了的都要對上；排序是熱度高的在前、同熱度新的在前；limit', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { heat: 1, text: 'a', about: { people: ['npc_ann'], factions: ['f_a'] } })
    wait(s, 5)
    add(k, s, { heat: 2, text: 'b', about: { pc: true, people: ['npc_ray'], factions: [] }, fact: false })
    wait(s, 5)
    add(k, s, { heat: 1, text: 'c', about: { people: [], factions: ['f_b'] } })
    expect(buzzList(s).map((b) => b.text)).toEqual(['b', 'c', 'a'])
    expect(buzzList(s, { npc: 'npc_ann' }).map((b) => b.text)).toEqual(['a'])
    expect(buzzList(s, { faction: 'f_a' }).map((b) => b.text)).toEqual(['a'])
    expect(buzzList(s, { pc: true }).map((b) => b.text)).toEqual(['b'])
    expect(buzzList(s, { min_heat: 2 }).map((b) => b.text)).toEqual(['b'])
    expect(buzzList(s, { fact: false }).map((b) => b.text)).toEqual(['b'])
    expect(buzzList(s, { npc: 'npc_ann', faction: 'f_b' })).toEqual([])
    expect(buzzList(s, { limit: 2 }).map((b) => b.text)).toEqual(['b', 'c'])
  })

  it('查詢唯讀：前後狀態逐位元組相同；同一刻查兩次一樣', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s)
    const before = JSON.stringify(s)
    const a = buzzList(s, { here: true })
    const b = buzzList(s, { here: true })
    buzzView(k, s, { pc: true })
    buzzText(k, s)
    expect(a).toEqual(b)
    expect(JSON.stringify(s)).toBe(before)
  })

  it('buzzView：名字、區名、剩多久（districtLeftText 的寫法）、有沒有全城；內容篩選關掉的標籤不列', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { heat: 3, text: '全城都知道。', about: { pc: true, people: ['npc_ann'], factions: ['f_a'] }, tags: ['ntr'] })
    add(k, s, { heat: 1, text: '只有這裡。' })
    const rows = buzzView(k, s)
    expect(rows[0]).toMatchObject({
      key: 'b1', text: '全城都知道。', heat: 3, district: 'test', districtName: '測試區', citywide: true, until: now(s) + 14 * DAY, left: 14 * DAY, leftText: '剩 14 天', source: 'event', adult: false,
      about: { pc: true, people: [{ id: 'npc_ann', name: '安' }], factions: [{ id: 'f_a', name: '甲幫' }] },
    })
    expect(rows[1]).toMatchObject({ key: 'b2', citywide: false, leftText: '剩 7 天' })
    s.rules = { ...s.rules, contentOff: ['ntr'] } as never
    expect(buzzView(k, s).map((r) => r.key)).toEqual(['b2'])
    // 條件與 buzzList 不看內容篩選
    expect(buzzList(s).map((b) => b.key)).toEqual(['b1', 'b2'])
  })
})

// ===================================================================================================================
describe('效果 buzz（1535）', () => {
  it('內建：照寫；沒寫區是主角所在的區；from、ref 照寫；白話分三種', () => {
    const k = kernel()
    const s = stateAt(10)
    const r = k.effects.resolve([{ kind: 'buzz', text: '有人嗆了安。', npc: 'npc_ann', heat: 2, from: 'post', ref: 'sp3' }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['測試區開始有人在傳：有人嗆了安。'])
    k.changes.applyAll(s, r.changes)
    expect(buzzLogOf(s).list[0]).toMatchObject({ key: 'b1', at: now(s), district: 'test', heat: 2, about: { people: ['npc_ann'], factions: [] }, text: '有人嗆了安。', fact: true, source: 'post', ref: 'sp3' })
    expect(k.effects.resolve([{ kind: 'buzz', text: '全城的。', faction: 'f_a', heat: 3 }], builtin(k, s)).lines).toEqual(['全城都在傳：全城的。'])
    s.location = { scene: '海上' }
    const sea = k.effects.resolve([{ kind: 'buzz', text: '海上的。', pc: true, fake: true, adult: true, tags: ['x'] }], builtin(k, s))
    expect(sea.lines).toEqual(['城裡開始有人在傳：海上的。'])
    k.changes.applyAll(s, sea.changes)
    const b = buzzLogOf(s).list.at(-1)!
    expect(b.district).toBeUndefined()
    expect(b).toMatchObject({ about: { pc: true, people: [], factions: [] }, fact: false, adult: true, tags: ['x'], source: 'event', heat: 1 })
  })

  it('格式：text 必填且 80 字以內、至少一個對象、人與勢力與區要查得到、熱度 1～3、多的欄位都擋', () => {
    const k = kernel()
    const s = stateAt(10)
    const bad = (e: Rec) => k.effects.resolve([{ kind: 'buzz', ...e }], builtin(k, s)).errors
    expect(bad({ npc: 'npc_ann' })).not.toEqual([])
    expect(bad({ text: '字'.repeat(81), npc: 'npc_ann' })).not.toEqual([])
    expect(bad({ text: '沒有對象。' })).not.toEqual([])
    expect(bad({ text: '查不到。', npc: 'npc_nobody' })).not.toEqual([])
    expect(bad({ text: '查不到。', faction: 'f_nope' })).not.toEqual([])
    expect(bad({ text: '查不到。', npc: 'npc_ann', district: 'nowhere' })).not.toEqual([])
    expect(bad({ text: '熱度。', npc: 'npc_ann', heat: 0 })).not.toEqual([])
    expect(bad({ text: '多的。', npc: 'npc_ann', extra: 1 })).not.toEqual([])
    // 存檔裡的角色也算查得到
    const t = makeState({ seed: 7, patch: { time: at(10) }, actors: [makeActor({ id: 'gen_1', name: '路人甲', role: 'npc' as never })] })
    expect(k.effects.resolve([{ kind: 'buzz', text: '路人甲的事。', npc: 'gen_1' }], builtin(k, t)).errors).toEqual([])
  })

  it('AI：熱度夾成 1 並提醒；ref、from 拿掉；別的區或主角不在任何一區時整筆拿掉；一件事最多一則', () => {
    const k = kernel()
    const s = stateAt(10)
    const r = k.effects.resolve([{ kind: 'buzz', text: '聽說的。', npc: 'npc_ann', heat: 3, ref: 'sp1', from: 'post' }], ai(k, s))
    expect(r.errors).toEqual([])
    expect(r.clamps).toHaveLength(1)
    k.changes.applyAll(s, r.changes)
    const b = buzzLogOf(s).list[0]!
    expect(b).toMatchObject({ heat: 1, source: 'ai', district: 'test' })
    expect(b.ref).toBeUndefined()
    expect(k.effects.resolve([{ kind: 'buzz', text: '別區的。', npc: 'npc_ann', district: 'other' }], ai(k, s)).changes).toEqual([])
    const two = k.effects.resolve([{ kind: 'buzz', text: '一。', npc: 'npc_ann' }, { kind: 'buzz', text: '二。', faction: 'f_a' }], ai(k, s))
    expect(two.changes.filter((c) => c.op === 'buzz.add')).toHaveLength(1)
    s.location = { scene: '海上' }
    expect(k.effects.resolve([{ kind: 'buzz', text: '海上的。', npc: 'npc_ann' }], ai(k, s)).changes).toEqual([])
  })
})

// ===================================================================================================================
describe('條件 buzz 與提示詞變數 {{buzz}}（1536、1537）', () => {
  it('條件：沒寫是有任何一則；npc、faction、pc、here、min_heat、fact；說明句；多的欄位擋', () => {
    const k = kernel()
    const s = stateAt(10)
    const ctx = condCtx(k, s)
    expect(k.conditions.validate({ kind: 'buzz', npc: 'npc_ann' })).toEqual([])
    expect(k.conditions.validate({ kind: 'buzz', foo: 1 })).not.toEqual([])
    expect(k.conditions.test({ kind: 'buzz' }, ctx)).toBe(false)
    add(k, s, { heat: 1, district: 'other', about: { people: ['npc_ann'], factions: ['f_a'] }, fact: false })
    expect(k.conditions.test({ kind: 'buzz' }, ctx)).toBe(true)
    expect(k.conditions.test({ kind: 'buzz', npc: 'npc_ann' }, ctx)).toBe(true)
    expect(k.conditions.test({ kind: 'buzz', npc: 'npc_ray' }, ctx)).toBe(false)
    expect(k.conditions.test({ kind: 'buzz', faction: 'f_a', fact: false }, ctx)).toBe(true)
    expect(k.conditions.test({ kind: 'buzz', here: true }, ctx)).toBe(false)
    expect(k.conditions.test({ kind: 'buzz', min_heat: 2 }, ctx)).toBe(false)
    expect(k.conditions.test({ kind: 'buzz', pc: true }, ctx)).toBe(false)
    // 說明句只在不成立時才有（explain 成立時是 null）：在一份沒有閒話的狀態上問
    const empty = condCtx(k, stateAt(10))
    expect(k.conditions.explain({ kind: 'buzz', npc: 'npc_ann' }, ctx)).toBeNull()
    expect(k.conditions.explain({ kind: 'buzz', npc: 'npc_ann' }, empty)).toBe('要有關於安的閒話在傳')
    expect(k.conditions.explain({ kind: 'buzz', faction: 'f_a', here: true }, empty)).toBe('要有關於甲幫的閒話傳到這一區')
    expect(k.conditions.explain({ kind: 'buzz', pc: true }, empty)).toBe('要有關於你的閒話在傳')
    expect(k.conditions.explain({ kind: 'buzz' }, empty)).toBe('要有閒話在傳')
  })

  it('{{buzz}}：核心登記、volatile；傳到主角所在那一區的最多 3 則，一行一則「<字>」，熱度高的在前；沒有是空字串', () => {
    const k = kernel()
    const s = stateAt(10)
    const v = k.prompts.vars.get('buzz')
    expect(v).toMatchObject({ owner: 'core', volatile: true })
    expect(buzzText(k, s)).toBe('')
    add(k, s, { heat: 1, text: '一。' })
    add(k, s, { heat: 3, text: '三。' })
    add(k, s, { heat: 2, text: '二。' })
    add(k, s, { heat: 1, text: '另一。' })
    add(k, s, { heat: 1, district: 'other', text: '別區。' })
    expect(buzzText(k, s)).toBe('三。\n二。\n另一。')
    expect(v!.value(s)).toBe(buzzText(k, s))
  })
})

// ===================================================================================================================
describe('願意上鏡與往範圍裡推量表（1538、1539）', () => {
  it('willingOnCamera：npc 內容的 stream_ok 或角色的 ext.stream_ok 是 true；其他都不算', () => {
    const k = kernel()
    const s = makeState({ seed: 7, actors: [makeActor({ id: 'gen_ok', name: '願意的人', role: 'npc' as never, ext: { stream_ok: true } }), makeActor({ id: 'gen_no', name: '不願意的人', role: 'npc' as never, ext: { stream_ok: 'yes' } })] })
    expect(willingOnCamera(k, s, 'npc_ray')).toBe(true)
    expect(willingOnCamera(k, s, 'npc_ann')).toBe(false)
    expect(willingOnCamera(k, s, 'gen_ok')).toBe(true)
    expect(willingOnCamera(k, s, 'gen_no')).toBe(false)
    expect(willingOnCamera(k, s, 'nobody')).toBe(false)
  })

  it('meterPushWithin：往上推到 max、往下推到 min；已經在範圍外的推不動（null）；0 是 null；回傳 adjusted: true', () => {
    const k = kernel([meterFeature(testMeter({ kind: 'aff', name: '親密度', min: -100, max: 100, keyed: 'npc' }))])
    const s = stateAt(10)
    const set = (v: number) => k.changes.applyAll(s, [{ op: 'meter', kind: 'aff', key: 'npc_ann', set: v }])
    set(37)
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', 5, { min: -49, max: 39 })).toEqual({ kind: 'aff', key: 'npc_ann', amount: 2, adjusted: true })
    set(39)
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', 1, { min: -49, max: 39 })).toBeNull()
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', -3, { min: -49, max: 39 })).toEqual({ kind: 'aff', key: 'npc_ann', amount: -3, adjusted: true })
    set(-48)
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', -3, { min: -49, max: 39 })).toEqual({ kind: 'aff', key: 'npc_ann', amount: -1, adjusted: true })
    set(-60)
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', -3, { min: -49, max: 39 })).toBeNull()
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', 1, { min: -49, max: 39 })).toEqual({ kind: 'aff', key: 'npc_ann', amount: 1, adjusted: true })
    expect(meterPushWithin(k, s, 'aff', 'npc_ann', 0, {})).toBeNull()
    expect(meterPushWithin(k, s, 'nope', 'npc_ann', 1, {})).toBeNull()
  })

  it('meterPushWithin：先照量表的 adjust 修正再夾（敵對值的倍率先乘，再停在 59）；結果丟進 resolve 不再修正一次', () => {
    const k = kernel([meterFeature(testMeter({ kind: 'host', name: '敵對值', min: 0, max: 100, keyed: 'faction', adjust: (_s: GameState, _key: string, d: number) => (d > 0 ? d * 2 : d) }))])
    const s = stateAt(10)
    k.changes.applyAll(s, [{ op: 'meter', kind: 'host', key: 'f_a', set: 50 }])
    expect(meterPushWithin(k, s, 'host', 'f_a', 2, { max: 59 })).toEqual({ kind: 'host', key: 'f_a', amount: 4, adjusted: true })
    k.changes.applyAll(s, [{ op: 'meter', kind: 'host', key: 'f_a', set: 57 }])
    const e = meterPushWithin(k, s, 'host', 'f_a', 3, { max: 59 })!
    expect(e.amount).toBe(2)
    const r = k.effects.resolve([e], builtin(k, s))
    k.changes.applyAll(s, r.changes)
    expect(meterOf(k, s, 'host', 'f_a')).toBe(59)
  })
})

// ===================================================================================================================
describe('ADR 0026 沒寫到而先定的細節（M7-post-core 實作補記）', () => {
  it('buzzLogOf：key 重複的後一筆略過；seq 比清單裡最大的 key 小時補到那個數（下一則不撞號）；回傳的是複製', () => {
    const k = kernel()
    const s = stateAt(10)
    const good = (key: string, text: string) => ({ key, at: now(s), heat: 1, about: { people: ['npc_ann'], factions: [] }, text, fact: true, source: 'event', district: 'test' })
    ;(s as Rec).buzz = { seq: 1, list: [good('b5', '五。'), good('b5', '重複的五。'), good('b2', '二。')] }
    expect(buzzLogOf(s)).toMatchObject({ seq: 5 })
    expect(buzzLogOf(s).list.map((b) => b.text)).toEqual(['五。', '二。'])
    buzzLogOf(s).list[0]!.about.people.push('npc_ray')
    expect(buzzList(s, { npc: 'npc_ray' })).toEqual([])
    add(k, s)
    expect(buzzLogOf(s).list.map((b) => b.key)).toEqual(['b5', 'b2', 'b6'])
  })

  it('buzzView 與 {{buzz}}：limit 在略過內容篩選之後才算', () => {
    const k = kernel()
    const s = stateAt(10)
    add(k, s, { heat: 3, text: '關掉的一。', tags: ['ntr'] })
    add(k, s, { heat: 3, text: '關掉的二。', tags: ['ntr'] })
    add(k, s, { heat: 3, text: '關掉的三。', tags: ['ntr'] })
    add(k, s, { heat: 1, text: '看得到的。' })
    s.rules = { ...s.rules, contentOff: ['ntr'] } as never
    expect(buzzView(k, s, { limit: 1 }).map((r) => r.text)).toEqual(['看得到的。'])
    expect(buzzText(k, s)).toBe('看得到的。')
    expect(buzzList(s, { limit: 1 }).map((b) => b.text)).toEqual(['關掉的三。'])
  })

  it('效果 buzz：來源不是內建的（玩家明說要、夾值關著）照寫熱度與區，但 source 記 ai、ref 不寫', () => {
    const k = kernel()
    const s = stateAt(10)
    const ctx = effectCtx(k, s, { source: 'player', clampAsked: false, playerInput: '讓大家都知道安的事' })
    const r = k.effects.resolve([{ kind: 'buzz', text: '安的事。', npc: 'npc_ann', heat: 3, ref: 'sp9', from: 'post', asked: '讓大家都知道安的事' }], ctx)
    expect(r.errors).toEqual([])
    expect(r.clamps).toEqual([])
    k.changes.applyAll(s, r.changes)
    const b = buzzLogOf(s).list[0]!
    expect(b).toMatchObject({ heat: 3, source: 'ai' })
    expect(b.ref).toBeUndefined()
  })

  it('效果 buzz（AI）：熱度與區都有問題時只有「整筆拿掉」那一則提醒；不動任何量表', () => {
    const k = kernel([meterFeature(testMeter({ kind: 'aff', name: '親密度', min: -100, max: 100, keyed: 'npc' }))])
    const s = stateAt(10)
    const r = k.effects.resolve([{ kind: 'buzz', text: '別區的。', npc: 'npc_ann', heat: 3, district: 'other' }], ai(k, s))
    expect(r.changes).toEqual([])
    expect(r.clamps).toHaveLength(1)
    expect(r.clamps[0]!.notice).toBe('閒話只能從你現在所在的這一區傳出去，這一筆沒有算。')
    const ok = k.effects.resolve([{ kind: 'buzz', text: '這一區的。', npc: 'npc_ann', heat: 2 }], ai(k, s))
    expect(ok.clamps.map((c) => c.notice)).toEqual(['AI 放出的閒話熱度最多 1，這一筆照 1 算。'])
    expect(ok.changes.map((c) => c.op)).toEqual(['buzz.add'])
  })

  it('meterPushWithin：量表的 adjust 把量修正成 0 時是 null', () => {
    const k = kernel([meterFeature(testMeter({ kind: 'host', name: '敵對值', min: 0, max: 100, keyed: 'faction', adjust: () => 0.2 }))])
    const s = stateAt(10)
    expect(meterPushWithin(k, s, 'host', 'f_a', 1, { max: 59 })).toBeNull()
  })
})
