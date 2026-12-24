// 不變式 3203～3207 等（dev/work/0ih-batch7.md 第三節）。
// 0ih（不變式待編號，見 dev/work/0ih-batch7.md 第 3 節）：batch7 驗出來的引擎端小項。
// 路網（步行估算在規則表、換車不算走路、同名站合併、去過的站、深夜沒路寫幾點恢復）用正式世界包；其餘用最小假資料。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { DEFAULT_TRANSIT_RULES, networkView, routeBetween, stationKey, transitFeature } from '../../src/features/transit'
import { questLog } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { aidDraft, kitUses, medicalRules } from '../../src/features/medical'
import { worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }
const game = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

describe('路網（正式包）', () => {
  const g = game()
  const net = networkView(g.k as never, g.state)
  const find = (name: string) => net.stations.find((s) => s.name.includes(name))!

  it('步行估算的數字在規則表：每塊幾步、一步幾分、最多走幾塊、月台上等幾分都有值', () => {
    expect(DEFAULT_TRANSIT_RULES.walk_steps_per_block).toBeGreaterThan(0)
    expect(DEFAULT_TRANSIT_RULES.walk_step_minutes).toBeGreaterThan(0)
    expect(DEFAULT_TRANSIT_RULES.walk_max_blocks).toBeGreaterThan(0)
    expect(DEFAULT_TRANSIT_RULES.platform_minutes).toBeGreaterThan(0)
    const rules = (RULES_PACK.content as any).transit_rule?.find((r: any) => r.id === 'default')
    expect(rules.walk_steps_per_block).toBe(DEFAULT_TRANSIT_RULES.walk_steps_per_block)
  })

  it('沒有同一街區同名的兩筆站；骨場到遊艇碼頭不繞路也不把走路算成換車', () => {
    const seen = new Set<string>()
    for (const s of net.stations) { const id = `${s.block}:${s.name}`; expect(seen.has(id), id).toBe(false); seen.add(id) }
    const a = find('骨場')
    const b = find('遊艇碼頭')
    const r = routeBetween(g.k as never, g.state, a.key, b.key)
    expect(r.plan).not.toBeNull()
    expect(r.plan!.minutes).toBeLessThan(130)
    const rides = r.plan!.legs.filter((l) => l.kind === 'ride').length
    expect(r.plan!.transfers).toBe(Math.max(0, rides - 1))
  })

  it('去過的站：搭過的、或那一塊街區看過的都算；沒傳 seen 的才是「沒去過」', () => {
    const s = net.stations.find((x) => !x.visited)!
    expect(s).toBeTruthy()
    const v = networkView(g.k as never, g.state, [s.block])
    expect(v.stations.find((x) => x.key === s.key)!.visited).toBe(true)
  })
})

describe('深夜沒路', () => {
  // 兩塊街區只有一條會深夜停駛的地鐵連著，也沒有走道：夜裡就是沒路，原因要寫幾點恢復
  const MAP = {
    id: 'm_street', kind: 'street', size: [14, 5],
    sheets: [{ id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F...........#', 'E.1........2.E', '#............#', '##############'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '車站' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }] }],
  }
  const blk = (id: string, name: string) => ({ id, district: 'd_hive', name, kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_station', name: `${name}站` } } })
  const stop = (id: string, name: string, b: string) => ({ id, name, block: b, at: 'F1' })
  const pack = {
    id: 'night_test',
    content: {
      special_map: [MAP], facility_type: [{ id: 'fac_station', name: '車站' }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_a', 'b_b'] }],
      block: [blk('b_a', 'A'), blk('b_b', 'B')],
      transit_line: [{ id: 'l_metro', name: '地鐵紅線', kind: 'metro', stops: [stop('s_a', 'A', 'b_a'), stop('s_b', 'B', 'b_b')], minutes_per_stop: 5, wait: [2, 6], fare: { base: 2, per_stop: 1 }, pay: ['cred', 'cash'], night: false }],
      transit_rule: [{ id: 'default', km: [], taxi_same_km: 2 }],
    },
  } as unknown as ContentPack
  const mk = (hour: number) => makeGame({ scenario: 'withMoney', features: [worldFeature, transitFeature], content: [pack], patch: { time: { day: 1, hour, minute: 30 } } }).game

  it('夜裡 23:30：寫哪條線停駛、幾點恢復；白天同一對站找得到路', () => {
    const g = mk(23)
    const key = (b: string) => stationKey(b, 'F1')
    const r = routeBetween(g.k as never, g.state, key('b_a'), key('b_b'))
    expect(r.plan).toBeNull()
    expect(r.reason).toMatch(/地鐵紅線深夜停駛，要到 \d\d:00 才恢復/)
    const day = mk(12)
    expect(routeBetween(day.k as never, day.state, key('b_a'), key('b_b')).plan).not.toBeNull()
  })
})

describe('任務日誌的下一步帶路（0ih 項 1）', () => {
  it('下一點缺的是「在自己的住處」又沒寫在哪：next 的 where 是回家（where.kind = home）', () => {
    const g = game()
    g.newGame({ seed: 7 })
    const s = readStore(g.state)
    s.active.org_week1 = { since: 0, via: 'test', nodes: { '1': 'done', '2': 'done' }, picks: {}, clocks: {}, picked: {} }
    g.commit({ kind: 'gig', action: 'quest.act', location: structuredClone(g.state.location), party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'x', summary: '（測試）' } } as never)
    const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'org_week1')!
    const n3 = (q.next ?? []).find((n) => n.node === '3')
    expect(n3?.where).toEqual({ kind: 'home', id: 'main', name: '家門口（街上那一格）' })
  })

  it('不變式 4400：只差星期的任務點也列進「下一步」，說明寫要的那一天（櫻町的開場做完練團室之後）', () => {
    const g = game()
    g.newGame({ seed: 7 })
    const s = readStore(g.state)
    s.active.org_sakura = { since: 0, via: 'test', nodes: { '1': 'done', '2': 'done' }, picks: {}, clocks: {}, picked: {} }
    g.state.flags['story:org_sakura_chihaya'] = true
    g.state.flags['story:org_sakura_akari'] = true
    g.commit({ kind: 'gig', action: 'quest.act', location: structuredClone(g.state.location), party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'x', summary: '（測試）' } } as never)
    const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'org_sakura')!
    expect(q.next?.[0]).toMatchObject({ node: '3', why: '要在週日' })
  })
})

describe('醫療包的剩餘次數（0ih 項 6）', () => {
  it('一包用 kit_uses 次：前幾次只記次數、背包不變，最後一次才拿掉一包；摘要寫還剩幾次', () => {
    const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, pc: { hp: 40, skills: { medicine: 2 } } }).game
    const total = medicalRules(g.k).aid.kit_uses
    expect(total).toBeGreaterThan(1)
    g.state.inventory.push({ id: 'tool_medkit_1', qty: 1 } as never)
    expect(kitUses(g.k, g.state, 'tool_medkit_1')).toEqual({ total, left: total })
    const hurt = (): void => { g.state.actors.pc!.hp = 1; g.state.actors.pc!.conditions = g.state.actors.pc!.conditions.filter((c) => c.id !== 'aided') }
    for (let i = 1; i <= total; i++) {
      hurt()
      const d = aidDraft(g.k, g.state, { by: 'pc', target: 'pc' })
      const used = d.changes.some((c) => c.op === 'item' && (c as unknown as { qty: number }).qty === -1)
      expect(used, `第 ${i} 次`).toBe(i === total)
      expect(d.outcome.summary).toContain(i === total ? '用完了' : `還剩 ${total - i} 次`)
      g.commit(d)
    }
    expect(g.state.inventory.some((s) => s.id === 'tool_medkit_1' && s.qty > 0)).toBe(false)
    expect(g.state.counters['kit_use:tool_medkit_1'] ?? 0).toBe(0)
  })
})

describe('正式包的資料（0ih）', () => {
  it('阿蓮雜貨（b_hive_atrium F1）的營業時間跟著阿蓮的日程：facilities.F1.open.time 有寫、不含夜間', () => {
    const b = FORMAL.content.block!.find((x) => x.id === 'b_hive_atrium')!
    const f1 = b.facilities.F1
    expect(f1.open?.time).toBeTruthy()
    expect(f1.open.time).not.toContain('night')
    expect(f1.open.time.length).toBeGreaterThan(0)
  })

  it('委託事件（cm_ 開頭）都有 repeat_days：同一件委託不會三天內重複同一個事件', () => {
    const cms = FORMAL.content.event!.filter((e) => String(e.id).startsWith('cm_'))
    expect(cms.length).toBeGreaterThan(10)
    const bad = cms.filter((e) => !(typeof e.repeat_days === 'number' && e.repeat_days > 0)).map((e) => e.id)
    expect(bad).toEqual([])
  })

  it('破解器的說明寫明電子鎖也加（駭開的電子鎖才吃得到），不露代號', () => {
    const c = FORMAL.content.item!.find((x) => x.id === 'tool_cracker_2')!
    expect(c.desc).not.toMatch(/[a-z_]{4,}/)
    expect(c.desc).toContain('電子鎖')
  })
})
