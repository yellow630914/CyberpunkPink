// 待修 0al（dev/work/0al.md）：功能自己註冊的變更摘要（describe）與條件說明句寫名稱，不寫 id（0w 把核心的 item 摘要換成名稱，這裡是功能那一半）。
// 不變式 2796：每一處都是「查得到名稱就寫名稱、查不到退回 id」（物品照 ContentRegistry.stackName；角色、勢力、住處、店面種類、改裝、車、帳單項目照各功能自己的名稱查找）。
// 做法：allFeatures() ＋ testkit 的假世界（f_corp 緋櫻、i_tw_pistol 街頭手槍、r_tw_unit 四號塔的單位、npc_tw_vendor 攤主阿柯）＋ 一份小的補充內容（一台車）。
// describe 的標題以「不變式 <號碼>」開頭。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, GameState } from '../../src'
import { allFeatures } from '../../src/features'
import { TEST_WORLD, makeActor, makeGame } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

const EXTRA: ContentPack = {
  id: 'names_0al',
  content: {
    vehicle: [{ id: 'vh_0al', name: '測試用的小車', class: 'car', brand: 'br_0al', grade: 1, price: 1000, trip_min: 30, cargo: 2, cover_hp: 20 }],
  } as unknown as ContentPack['content'],
}

const WORKER = 'a_0al_worker'
function rig(): Game {
  return makeGame({
    features: allFeatures(), content: [structuredClone(TEST_WORLD), structuredClone(EXTRA)],
    actors: [makeActor({ id: WORKER, name: '小員工', role: 'npc' })],
  }).game
}

const describeOf = (g: Game, ...changes: Change[]): string[] => g.k.changes.describe(g.state as GameState, changes)
const commit = (g: Game, ...changes: Change[]): void => void g.commit({
  kind: 'system', action: 'test.0al', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '0al 的測試。' }, changes,
})
const explain = (g: Game, c: Record<string, unknown>): string | null => g.k.conditions.explain(c as never, { state: g.state as GameState, stats: g.k.stats, timeRules: g.k.timeRules })

describe('不變式 2796：頻道的變更摘要寫名稱', () => {
  it('終止贊助：寫勢力的名稱（短名先）；查不到退回 id', () => {
    const g = rig()
    expect(describeOf(g, { op: 'channel.sponsor_end', faction: 'f_corp' })).toEqual(['終止 緋櫻 的贊助'])
    expect(describeOf(g, { op: 'channel.sponsor_end', faction: 'f_nobody' })).toEqual(['終止 f_nobody 的贊助'])
  })

  it('編制：位子寫製作／線人／公關、人寫名字；查不到的人退回 id；空位照寫', () => {
    const g = rig()
    expect(describeOf(g, { op: 'channel.staff', role: 'producer', staff: { who: WORKER, hired: true, wage: 10 } })).toEqual(['製作 的位子換成 小員工'])
    expect(describeOf(g, { op: 'channel.staff', role: 'pr', staff: { who: 'a_nobody', hired: true, wage: 10 } })).toEqual(['公關 的位子換成 a_nobody'])
    expect(describeOf(g, { op: 'channel.staff', role: 'source', staff: null })).toEqual(['線人 的位子空了'])
  })

  it('裝上設備：寫物品的名稱；查不到退回 id', () => {
    const g = rig()
    const gear = (item: string): Change => ({ op: 'channel.gear_add', gear: { uid: 'g1', item, cls: 'camera', grade: 1, portable: true } })
    expect(describeOf(g, gear('i_tw_pistol'))).toEqual(['裝上設備 街頭手槍'])
    expect(describeOf(g, gear('i_nothing'))).toEqual(['裝上設備 i_nothing'])
  })
})

describe('不變式 2796：帳單的變更摘要寫名稱', () => {
  it('這一週加減、寬限：新增的項目寫項目的名稱，查不到的項目退回 id；債寫債主勢力的名稱', () => {
    const g = rig()
    commit(g, { op: 'bills.extra', name: '測試的會費', amount: 50, weeks: 4, pay: 'cash' })
    expect(describeOf(g, { op: 'bills.tweak', item: 'x1', delta: 5 }, { op: 'bills.tweak', item: 'x1', delta: -5 })).toEqual(['帳單：測試的會費 這一週 +5', '帳單：測試的會費 這一週 −5'])
    expect(describeOf(g, { op: 'bills.tweak', item: 'x_gone', delta: 1 })).toEqual(['帳單：x_gone 這一週 +1'])
    expect(describeOf(g, { op: 'bills.grace', item: 'x1', until: 100 }, { op: 'bills.grace', item: 'x_gone', until: 100 })).toEqual(['帳單寬限：測試的會費', '帳單寬限：x_gone'])
    expect(describeOf(g, { op: 'bills.debt', to: 'f_gang', principal: 300, rate: 0.1, pay: 'cred' }, { op: 'bills.debt', to: 'f_nobody', principal: 300, rate: 0.1, pay: 'cred' }))
      .toEqual(['一筆新的債：300（野良幫）', '一筆新的債：300（f_nobody）'])
  })
})

describe('不變式 2796：home 的變更與條件說明句寫名稱', () => {
  it('店面大失敗：住處與店面種類寫名稱；查不到退回 id', () => {
    const g = rig()
    const mark = (base: string, kind: string): Change => ({ op: 'shop.mark', base, kind, week: 1, district: 'tw_hive' })
    expect(describeOf(g, mark('r_tw_unit', 'bar'))).toEqual(['店面大失敗：四號塔的單位（酒吧）'])
    expect(describeOf(g, mark('r_gone', 'sk_gone'))).toEqual(['店面大失敗：r_gone（sk_gone）'])
  })

  it('home_has_item：寫物品的名稱（含數量）；查不到退回 id', () => {
    const g = rig()
    expect(explain(g, { kind: 'home_has_item', item: 'i_tw_pistol', qty: 2 })).toBe('箱子裡要有街頭手槍 ×2')
    expect(explain(g, { kind: 'home_has_item', item: 'i_nothing' })).toBe('箱子裡要有i_nothing')
  })

  it('home_mod：寫改裝的名稱；查不到退回 id', () => {
    const g = rig()
    expect(explain(g, { kind: 'home_mod', mod: 'hidden', base: 'main' })).toBe('家要裝了暗格')
    expect(explain(g, { kind: 'home_mod', mod: 'm_gone' })).toBe('這個住處要裝了m_gone')
  })
})

describe('不變式 2796：npcs 的變更摘要寫名稱', () => {
  it('稱呼：存檔裡的角色、內容裡的 NPC 寫名字；查不到退回 id', () => {
    const g = rig()
    expect(describeOf(g, { op: 'npcs.call', npc: WORKER, call_them: '老闆' })).toEqual(['稱呼改了：小員工'])
    expect(describeOf(g, { op: 'npcs.call', npc: 'npc_tw_vendor', call_me: '客人' })).toEqual(['稱呼改了：攤主阿柯'])
    expect(describeOf(g, { op: 'npcs.call', npc: 'npc_gone', call_me: '客人' })).toEqual(['稱呼改了：npc_gone'])
  })

  it('描述：人寫名字、欄位寫外觀／穿著／性格；查不到的人退回 id', () => {
    const g = rig()
    const desc = (npc: string, field: string): Change => ({ op: 'npcs.desc', npc, field, mode: 'append', text: '多一筆。' })
    expect(describeOf(g, desc('npc_tw_vendor', 'appearance'), desc('npc_tw_vendor', 'outfit'), desc(WORKER, 'personality')))
      .toEqual(['攤主阿柯 的描述改了（外觀）', '攤主阿柯 的描述改了（穿著）', '小員工 的描述改了（性格）'])
    expect(describeOf(g, desc('npc_gone', 'appearance'))).toEqual(['npc_gone 的描述改了（外觀）'])
  })

  it('關係標籤：人寫名字、標籤寫名稱（清除照寫）；查不到的標籤退回 id', () => {
    const g = rig()
    expect(describeOf(g, { op: 'npcs.rel', npc: 'npc_tw_vendor', tag: 'friend' }, { op: 'npcs.rel', npc: 'npc_tw_vendor', tag: null }, { op: 'npcs.rel', npc: 'npc_gone', tag: 'tag_gone' }))
      .toEqual(['關係標籤：攤主阿柯 → 朋友', '關係標籤：攤主阿柯（清除）', '關係標籤：npc_gone → tag_gone'])
  })
})

describe('不變式 2796：security 的有期限下限寫勢力名稱', () => {
  it('勢力寫名稱（短名先）；查不到退回 id', () => {
    const g = rig()
    expect(describeOf(g, { op: 'security.floor', key: 'f_gang', value: 10, until: 99 }, { op: 'security.floor', key: 'f_nobody', value: 10, until: 99 }))
      .toEqual(['敵對值（野良）的下限至少 10（有期限）', '敵對值（f_nobody）的下限至少 10（有期限）'])
  })
})

describe('不變式 2796：vehicles 的變更摘要寫名稱', () => {
  it('車打爛了：寫車的型號名稱；找不到那一台退回 uid', () => {
    const g = rig()
    commit(g, { op: 'vehicle.add', id: 'vh_0al', since: 1 })
    expect(describeOf(g, { op: 'vehicle.wreck', uid: 'v1' })).toEqual(['車打爛了：測試用的小車'])
    expect(describeOf(g, { op: 'vehicle.wreck', uid: 'v99' })).toEqual(['車打爛了：v99'])
  })
})

describe('不變式 2796：away 的變更摘要與條件說明句寫名字', () => {
  const entry = { job: 'small_gig', name: '小委託', skills: ['streetwise'], grade: 1, pay: 10, by: 'a_0al_worker' }

  it('派出、叫回、出事：寫角色的名字；查不到的人退回 id', () => {
    const g = rig()
    expect(describeOf(g, { op: 'away.assign', who: WORKER, entry }, { op: 'away.recall', who: WORKER, week: 1 }, { op: 'away.mark', who: WORKER }))
      .toEqual(['派工：小員工 派去小委託', '派工：小員工 叫回來了', '派工：小員工 這一週會出事'])
    expect(describeOf(g, { op: 'away.mark', who: 'a_gone' })).toEqual(['派工：a_gone 這一週會出事'])
  })

  it('條件 away_out：寫角色的名字；沒指定是原本的句子；查不到退回 id', () => {
    const g = rig()
    expect(explain(g, { kind: 'away_out', who: WORKER })).toBe('小員工要派在外面')
    expect(explain(g, { kind: 'away_out', who: 'a_gone' })).toBe('a_gone要派在外面')
    expect(explain(g, { kind: 'away_out' })).toBe('要有人派在外面')
  })
})
