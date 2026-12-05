// M7-engine-followups 第二輪（dev/work/M7-engine-followups.md 上半；dev/adr/0030）：功能的公開查詢這一半。
// 搭車途中換目的地與車上能做的事（transit；1824、1825）、設施種類的功能與中間人的店（world、fixer；1826）、mech 匯出 servicesHere（1827）、
// 夥伴這一班的好感（home、work；1829）、借來的甲板不能自己卸（deck；1830）、unlockBlock（explore；1831）、監視器清單（explore；1832）、
// 營地睡也算睡（rest 與 sites 共用間隔；1834）、npc_news 的窄版放行（npcs；1838）。
// 內容用測試自帶的最小假資料；不做詞表檢查：只驗結構與數字。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Kernel, ReportDraft, SpecialMapEntry } from '../../src'
import { ActionBlocked, clone, numbersAllow, sleepChanges, toMinutes } from '../../src'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { deckFeature, installBlock, lendDraft, removeBlock } from '../../src/features/deck'
import { cameras, exploreFeature, loopCamera, unlock, unlockBlock } from '../../src/features/explore'
import { fixerFeature, fixersHere } from '../../src/features/fixer'
import { SHOP_PARTNER_AFFINITY_GAIN, shopPartnerGain } from '../../src/features/home'
import { servicesHere } from '../../src/features/mech'
import { readRest, restFeature, sleepBlock, sleepDraft } from '../../src/features/rest'
import { campBlock, sitesFeature } from '../../src/features/sites'
import { DEST_ACTION, RIDE_ACTION_KINDS, advance, board, destBlock, rideUses, setDest, transitFeature, transitOf, wait } from '../../src/features/transit'
import { PARTNER_AFFINITY_GAIN, partnerGain } from '../../src/features/work'
import { arrive, worldFeature, worldView } from '../../src/features/world'
import { CORE_PACK } from '../../data'
import { TEST_COMBAT, TEST_NET_COMBAT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
const sys = (changes: Change[], action = 'test.setup'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

// ---- 街與車站（同 M2-transit 的形狀，縮小） ----

const STREET: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5],
    layout: ['##############', '#F.F.........#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '車站' }, { id: 'F2', at: [3, 1], mark: 'F', name: '店' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
} as unknown as SpecialMapEntry
const block = (id: string, name: string, shop: Rec = { type: 'fac_shop', name: `${name}的店` }) => ({ id, district: 'd_hive', name, kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_station', name: `${name}站` }, F2: shop } })
const stop = (id: string, name: string, b: string) => ({ id, name, block: b, at: 'F1' })
const LINE = {
  id: 'l_metro', name: '地鐵紅線', kind: 'metro', stops: [stop('s_a', 'A', 'b_a'), stop('s_b', 'B', 'b_b'), stop('s_c', 'C', 'b_c'), stop('s_d', 'D', 'b_d')],
  minutes_per_stop: 5, wait: [2, 6], fare: { base: 2, per_stop: 1 }, pay: ['cred', 'cash'],
}
/** 城市：transit 的版本有車；fixer 的版本 A 的店是阿蓮雜貨（店主 npc_lian），沒有車（那一局沒裝 transit）。 */
const CITY = (o: { fixer?: Rec[] } = {}): ContentPack => ({
  id: 'followups_city',
  content: {
    special_map: [clone(STREET)],
    facility_type: [{ id: 'fac_station', name: '車站', functions: ['travel'] }, { id: 'fac_shop', name: '雜貨店', functions: ['buy', 'sell'] }, { id: 'fixer_shop', name: '中間人的店', functions: ['job_board', 'info'] }, { id: 'fac_plain', name: '空店面' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_a', 'b_b', 'b_c', 'b_d'] }],
    block: [o.fixer ? block('b_a', 'A', { type: 'fixer_shop', name: '阿蓮雜貨', npc: 'npc_lian' }) : block('b_a', 'A'), block('b_b', 'B', { type: 'fac_plain', name: '空店面' }), block('b_c', 'C'), block('b_d', 'D')],
    ...(o.fixer ? { npc: [{ id: 'npc_lian', name: '阿蓮' }, { id: 'npc_other', name: '別人' }], fixer: o.fixer } : { transit_line: [clone(LINE)] }),
  } as unknown as ContentPack['content'],
})

// =================================================================================================================================
describe('不變式 1824：搭車途中換目的地（setDest、destBlock；報告 transit.dest）', () => {
  const ride = () => {
    const g = makeGame({ scenario: 'withMoney', features: [worldFeature, transitFeature], content: [CITY()], patch: { time: { day: 1, hour: 8, minute: 0 } } }).game
    g.commit(arrive(g.k, g.state, 'b_a', 'F1'))
    g.commit(board(g.k, g.state, { line: 'l_metro', pay: 'cred', dest: 's_c' }))
    return g
  }

  it('前面的站可以換、null 是不選；只改 dest：不花時間、不付錢、不擲骰', () => {
    const g = ride()
    expect(transitOf(g.state).trip!.dest).toBe('s_c')
    const before = clone(g.state)
    expect(destBlock(g.k, g.state, 's_d')).toBeNull()
    const [r] = g.commit(setDest(g.k, g.state, 's_d'))
    expect(r!.action).toBe(DEST_ACTION)
    expect(transitOf(g.state).trip!.dest).toBe('s_d')
    expect(g.state.time).toEqual(before.time)
    expect(g.state.money).toEqual(before.money)
    expect(g.state.rng).toEqual(before.rng)
    g.commit(setDest(g.k, g.state, null))
    expect(transitOf(g.state).trip!.dest).toBeNull()
    expect(destBlock(g.k, g.state, null)).toBe('你本來就沒有選目的地。')
  })

  it('換不了的原因：沒在搭車、沒有這一站、已經過了、就是現在這一站、和原本一樣', () => {
    const g = ride()
    expect(destBlock(g.k, g.state, 's_x')).toBe('地鐵紅線沒有 s_x 這一站。')
    expect(destBlock(g.k, g.state, 's_a')).toBe('車就停在A站，要去的話直接下車。')
    expect(destBlock(g.k, g.state, 's_c')).toBe('C站本來就是你的目的地。')
    g.commit(wait(g.k, g.state))
    g.commit(advance(g.k, g.state))
    expect(destBlock(g.k, g.state, 's_a')).toBe('A站已經過了，這班車照這個方向開不到那裡。')
    expect(() => setDest(g.k, g.state, 's_a')).toThrow(ActionBlocked)
    const none = makeGame({ features: [worldFeature, transitFeature], content: [CITY()] }).game
    expect(destBlock(none.k, none.state, 's_b')).toBe('你沒有在搭車。')
  })
})

// =================================================================================================================================
describe('不變式 1825：車上能做的事（rideUses、掛點 transit.ride_uses）', () => {
  const tape: Feature = {
    id: 'tape_test',
    install(k: Kernel) {
      k.hooks.on('transit.ride_uses', 'tape_test', ({ phase, kind }) => [
        { id: 'tape.watch', name: '看帶子', minutes: 30, block: phase === 'aboard' ? null : '還在月台上。' },
        { id: 'tape.watch', name: '重複的' },
        { id: 'Bad Id', name: '格式不對' },
        { id: 'tape.window', name: '看窗外', block: kind === 'light_rail' || kind === 'ferry' ? null : '地鐵在地底下，看不到外面。', hint: '輕軌與渡輪才看得到' },
        { id: 'transit.alight', name: '搶 transit 的 id' },
      ])
    },
  }
  const mk = () => {
    const g = makeGame({ scenario: 'withMoney', features: [...allFeatures().filter((f) => ['world', 'transit', 'actions'].includes(f.id)), tape], content: [CITY()], patch: { time: { day: 1, hour: 8, minute: 0 } } }).game
    g.commit(arrive(g.k, g.state, 'b_a', 'F1'))
    g.commit(board(g.k, g.state, { line: 'l_metro', pay: 'cred' }))
    return g
  }

  it('月台上：等車、下車、換目的地，接著是主動行動，再接別的功能的（格式不對、id 重複的丟掉，owner 是回答的功能）', () => {
    const g = mk()
    const uses = rideUses(g.k, g.state)
    expect(uses.slice(0, 3).map((u) => [u.id, u.owner, u.how, u.block])).toEqual([['transit.wait', 'transit', 'draft', null], ['transit.alight', 'transit', 'draft', null], [DEST_ACTION, 'transit', 'draft', null]])
    const acts = uses.filter((u) => u.how === 'action')
    expect(acts.every((u) => u.owner === 'transit' && RIDE_ACTION_KINDS.includes(u.kind!) && u.id === `action:${u.kind}`)).toBe(true)
    const theirs = uses.filter((u) => u.owner === 'tape_test')
    expect(theirs.map((u) => [u.id, u.block])).toEqual([['tape.watch', '還在月台上。'], ['tape.window', '地鐵在地底下，看不到外面。']])
    expect(theirs[0]!.minutes).toBe(30)
    expect(theirs[1]!.hint).toBe('輕軌與渡輪才看得到')
    expect(uses.filter((u) => u.id === 'transit.alight')).toHaveLength(1)
  })

  it('車上：坐一站取代等車；別的功能照 phase 回答；沒在搭車是空的', () => {
    const g = mk()
    g.commit(wait(g.k, g.state))
    const uses = rideUses(g.k, g.state)
    expect(uses[0]!.id).toBe('transit.advance')
    expect(uses.some((u) => u.id === 'transit.wait')).toBe(false)
    expect(uses.find((u) => u.id === 'tape.watch')!.block).toBeNull()
    const none = makeGame({ features: [worldFeature, transitFeature], content: [CITY()] }).game
    expect(rideUses(none.k, none.state)).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1826：設施種類的功能清單（worldView 的 functions、npc）與中間人的店（fixersHere）', () => {
  const FIXERS = [
    { id: 'fx_lian', name: '阿蓮', npc: 'npc_lian', district: 'd_hive', block: 'b_a', kinds: ['a'], cut: 0.1 },
    { id: 'fx_lian_b', name: '阿蓮的分店', npc: 'npc_lian', district: 'd_hive', block: 'b_b', kinds: ['a'], cut: 0.1 },
    { id: 'fx_lian_any', name: '阿蓮（沒寫街區）', npc: 'npc_lian', district: 'd_hive', kinds: ['a'], cut: 0.1, min_rep: 50 },
    { id: 'fx_other', name: '別人', npc: 'npc_other', district: 'd_hive', block: 'b_a', kinds: ['a'], cut: 0.1 },
  ]
  const mk = () => makeGame({ features: [worldFeature, fixerFeature], content: [CITY({ fixer: FIXERS })] }).game

  it('worldView：現在站的設施與這一塊的每一間都帶 functions（facility_type 的；沒寫是空的）；站的那一間帶 npc', () => {
    const g = mk()
    g.commit(arrive(g.k, g.state, 'b_a', 'F2'))
    const v = worldView(g.k, g.state)
    expect(v.facility).toMatchObject({ marker: 'F2', type: 'fixer_shop', functions: ['job_board', 'info'], npc: 'npc_lian' })
    expect(v.facilities.map((f) => [f.marker, f.functions])).toEqual([['F1', ['travel']], ['F2', ['job_board', 'info']]])
    g.commit(arrive(g.k, g.state, 'b_b', 'F2'))
    expect(worldView(g.k, g.state).facility).toMatchObject({ type: 'fac_plain', functions: [] })
    expect(worldView(g.k, g.state).facility!.npc).toBeUndefined()
  })

  it('fixersHere：這一間的 npc 是誰、哪幾位中間人是她（沒寫街區的、寫的就是這一塊的）；肯不肯見你照信譽；別處、不在設施上是空的', () => {
    const g = mk()
    expect(fixersHere(g.k, g.state)).toEqual([])
    g.commit(arrive(g.k, g.state, 'b_a', 'F2'))
    const here = fixersHere(g.k, g.state)
    expect(here.map((f) => [f.id, f.npc, f.open])).toEqual([['fx_lian', 'npc_lian', true], ['fx_lian_any', 'npc_lian', false]])
    expect(here[1]!.reason).toBeTruthy()
    g.commit(arrive(g.k, g.state, 'b_a', 'F1'))
    expect(fixersHere(g.k, g.state)).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1827：mech 匯出 servicesHere', () => {
  it('從功能的入口拿得到；沒有整備的地方是空的', () => {
    expect(typeof servicesHere).toBe('function')
    const g = makeGame({ features: allFeatures(), content: [CORE_PACK] }).game
    expect(servicesHere(g.k, g.state)).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1829：夥伴這一班的好感（partnerGain、shopPartnerGain；PartnerView、ShopPartnerView 的 gain 與 affinity）', () => {
  it('今天還沒陪過、有人定義親密度：一次的量；今天陪過、或沒有親密度：0', () => {
    const jo = makeActor({ id: 'jo', name: '喬', role: 'companion' } as never)
    const g = makeGame({ features: [meterFeature(testMeter({ kind: 'affinity', name: '親密度', keyed: 'none' }))], actors: [jo] }).game
    expect(PARTNER_AFFINITY_GAIN).toBe(1)
    expect(SHOP_PARTNER_AFFINITY_GAIN).toBe(1)
    expect(partnerGain(g.k, g.state, 'jo')).toBe(1)
    expect(shopPartnerGain(g.k, g.state, 'jo')).toBe(1)
    // 今天陪過（各自的帳記著今天）：這一班不再加
    const today = g.state.time.day
    g.commit(sys([{ op: 'actor.ext', id: 'jo', key: 'work', value: { shifts: 1, minutes: 480, day: today } }, { op: 'actor.ext', id: 'jo', key: 'shop_shift', value: { shifts: 1, minutes: 240, day: today } }]))
    expect(partnerGain(g.k, g.state, 'jo')).toBe(0)
    expect(shopPartnerGain(g.k, g.state, 'jo')).toBe(0)
    // 沒有人定義親密度
    const bare = makeGame({ actors: [jo] }).game
    expect(partnerGain(bare.k, bare.state, 'jo')).toBe(0)
    expect(shopPartnerGain(bare.k, bare.state, 'jo')).toBe(0)
  })
})

// =================================================================================================================================
describe('不變式 1830：借來的甲板不能自己卸（removeBlock 和 installBlock 同一句）', () => {
  const PACK = {
    id: 'followups_deck',
    content: {
      skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }],
      deck: [{ id: 'dk_ii', name: '二號甲板', desc: '甲板。', grade: 2, slots: 4, firewall: 12, legal: 'free', ram: { max: 3, regen: 1 } }],
      construct: [{ id: 'cs_g1', class: 'defense', name: '守一', grade: 1, legal: 'free', guard: 1 }],
    },
  } as unknown as ContentPack

  it('被帶的人卸借來的那一件：回「借來的槽不能自己換，要請……收回去。」；自己的甲板照舊', () => {
    const m1 = makeActor({ id: 'm1', name: '小葵', role: 'companion' } as never)
    const g = makeGame({
      features: [characterFeature, deckFeature, TEST_COMBAT, TEST_NET_COMBAT], content: [PACK], actors: [m1],
      pc: { ext: { deck: { uid: 'D1', slots: ['cs_g1'] } } } as never, patch: { inventory: [{ id: 'dk_ii', qty: 1, data: { uid: 'D1' } }, { id: 'cs_g1', qty: 1 }] as never },
    }).game
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_g1']))
    const line = `借來的槽不能自己換，要請${g.state.actors.pc!.name}收回去。`
    expect(installBlock(g.k, g.state, 'm1', 'cs_g1')).toBe(line)
    expect(removeBlock(g.k, g.state, 'm1', 'cs_g1')).toBe(line)
    expect(removeBlock(g.k, g.state, 'pc', 'cs_g1')).toBeNull()
  })
})

// =================================================================================================================================
// 辦公室（同 M7-netrun-ext 的形狀）：上鎖的門在 (4,2)、(4,6)；監視器 S1 在 b 區、S2 在 a 區
const OFFICE = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' }, { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門' }, { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '網路孔' }, { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' }, { id: '$1', at: [3, 5], mark: '$', name: '小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '檔案間' }, { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' }, { id: 'K1', at: [7, 7], mark: 'K', name: '外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' }, { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP_PACK: ContentPack = { id: 'followups_map', content: { special_map: [{ id: 'map_office_small', kind: 'office_small', size: [9, 9], sheets: [OFFICE] }] } } as unknown as ContentPack
const MASTER: Feature = { id: 'followups_master', install(k) { k.stats.defineStat({ id: 'master_tier', owner: 'followups_master', name: '主控', base: (s) => (s.flags['t.master'] ? 2 : 0), min: 0, max: 5 }) } }
const office = (master = true, dc = 60) => {
  const g = makeGame({ seed: 3, features: [exploreFeature, MASTER, TEST_COMBAT], content: [MAP_PACK], pc: { attrs: { intellect: 20 }, skills: { interface: 5 } } as never }).game
  g.enterMap('map_office_small', { at: 'E3', ext: { dc_base: dc } })
  if (master) g.commit(sys([{ op: 'flag', key: 't.master', value: true }]))
  return g
}
const stand = (g: ReturnType<typeof office>, x: number, y: number) => g.commit(sys([{ op: 'map.at', to: { map: 'm1', sheet: 'office', x, y } }]))

describe('不變式 1831：unlockBlock（unlock 先問它）', () => {
  it('原因照順序：方式不對、不在地圖上、不是上鎖的門、不在旁邊、駭開沒有人會主控；可以是 null；和 unlock 丟的一樣', () => {
    expect(unlockBlock(makeGame({ features: [exploreFeature] }).game.k, makeGame().game.state, [4, 6], 'pick')).toBe('現在不在格子地圖上。')
    const g = office(false)
    expect(unlockBlock(g.k, g.state, [4, 6], 'smash' as never)).toBe('只能撬鎖（pick）、破門（break）或駭開（hack）。')
    stand(g, 5, 6)
    expect(unlockBlock(g.k, g.state, [5, 5], 'pick')).toBe('那一格不是上鎖的門。')
    expect(unlockBlock(g.k, g.state, [4, 2], 'pick')).toBe('要站在上鎖的門旁邊才能動手。')
    expect(unlockBlock(g.k, g.state, [4, 6], 'pick')).toBeNull()
    expect(unlockBlock(g.k, g.state, [4, 6], 'hack')).toBe('沒有人會快駭（要有「主控」）。')
    expect(() => unlock(g.k, g.state, [4, 6], 'hack')).toThrow('沒有人會快駭（要有「主控」）。')
    const before = clone(g.state)
    unlockBlock(g.k, g.state, [4, 6], 'break')
    expect(g.state).toEqual(before)
  })
})

describe('不變式 1832：監視器清單（cameras）', () => {
  it('這張圖的每一支 S：id、名字、位置、所在區與名字、看過沒、迴圈或接管了沒、現在迴圈的原因；迴圈之後跟著變', () => {
    const g = office()
    stand(g, 6, 6)
    const list = cameras(g.k, g.state)
    expect(list.map((c) => [c.id, c.name, c.at, c.zone, c.zoneName])).toEqual([
      ['S1', '開放座位的監視器', [7, 1], 'b', '開放座位'],
      ['S2', '接待區的監視器', [7, 5], 'a', '接待區'],
    ])
    expect(list.map((c) => [c.looped, c.controlled])).toEqual([[false, false], [false, false]])
    expect(list[0]!.block).toBe('要站在「開放座位的監視器」拍得到的那一區。')
    expect(list[1]!.block).toBeNull()
    expect(typeof list[0]!.seen).toBe('boolean')
    // 迴圈（成功或失敗都一樣：成功的那一區記成 looped）
    // 迴圈成功之後：那一區記成 looped，原因變成「已經迴圈了」（DC 1：一定過）
    const easy = office(true, 1)
    stand(easy, 6, 6)
    const [r] = easy.commit(loopCamera(easy.k, easy.state, 'S2'))
    expect(r!.outcome.result).toBe('looped')
    const after = cameras(easy.k, easy.state).find((c) => c.id === 'S2')!
    expect(after).toMatchObject({ looped: true, controlled: false, block: '這支監視器已經迴圈了。' })
    expect(cameras(makeGame({ features: [exploreFeature] }).game.k, makeGame().game.state)).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1834：營地睡也算睡（rest 與 sites 共用間隔與喘口氣次數）', () => {
  /** 營地睡的替身：和 sites 的 campDraft 一樣，接核心的 sleepChanges（spot camp、480 分鐘）。 */
  const campLike = (g: ReturnType<typeof makeGame>['game']) => g.commit({ ...sys([{ op: 'time', minutes: 480 }, ...sleepChanges(g.k, g.state, { spot: 'camp', minutes: 480 })], 'sites.camp') })

  it('在營地睡過：rest 記上次睡醒的時間、喘口氣次數歸零；之後在別處睡被間隔擋住', () => {
    const g = makeGame({ features: [restFeature], patch: { time: { day: 3, hour: 22, minute: 0 } } }).game
    const start = toMinutes(g.state.time)
    expect(sleepBlock(g.k, g.state)).toBeNull()
    campLike(g)
    expect(readRest(g.state)).toMatchObject({ lastSleep: start + 480, breaths: 0 })
    expect(sleepBlock(g.k, g.state)).toMatch(/距上次睡一覺才過了/)
  })

  it('在別處睡過：營地的 campBlock 也被同一個間隔擋住（核心的 sleepGate）', () => {
    const g = makeGame({ features: [restFeature, sitesFeature], patch: { time: { day: 3, hour: 22, minute: 0 } } }).game
    expect(campBlock(g.k, g.state)).toBeNull()
    g.commit(sleepDraft(g.k, g.state))
    expect(readRest(g.state).lastSleep).toBe(toMinutes(g.state.time))
    expect(campBlock(g.k, g.state)).toMatch(/距上次睡一覺才過了/)
  })
})

// =================================================================================================================================
describe('不變式 1838：npc_news 的窄版放行（只放行這個人的 npc_news 那一格）', () => {
  it('表的 numbers 是路徑樣式，不是 true；放行範圍只有那個人的 actor.ext.npc_news', () => {
    const g = makeGame({ features: allFeatures(), content: [CORE_PACK] }).game
    const def = g.k.forms.get('npc_news')!
    expect(def.numbers).toEqual(['actors.{ref}.ext.npc_news.**'])
    const allow = numbersAllow(def.numbers as string[], 'npc_a')
    expect(allow('actors.npc_a.ext.npc_news.upto.day')).toBe(true)
    expect(allow('actors.npc_b.ext.npc_news.upto.day')).toBe(false)
    expect(allow('money.cred')).toBe(false)
  })
})
