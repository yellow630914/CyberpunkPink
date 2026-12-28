// 長局修正 T6（dev/work/fix-long.md 第 8、24、25、28、29、35、37～40 條）的引擎測試。
// 其餘幾條的測試放在有現成場地的檔：第 8 條的反應在 M1b-skill-gunner-broker、M5-skill-opinion-b；第 14 條在 M2-defeat；第 38 條在 core/meters、M7-engine-C、M7-engine-I、whitebox/wb3-bills。

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel } from '../../src'
import { Game, checkParts, statName, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { billPreview, setBill } from '../../src/features/bills'
import { favorLines } from '../../src/features/abilities/end'
import { favorsFeature } from '../../src/features/favors'
import { board, fixerAway, fixerFeature, fixerPronoun } from '../../src/features/fixer'
import { fixerEntry } from '../../src/features/fixer/board'
import { npcsFeature } from '../../src/features/npcs'
import { lieLowBlock, setManagerBlock } from '../../src/features/home'
import { onActivityEnd } from '../../src/features/media/record'
import { linkName } from '../../src/features/opinion/model'
import { launderBlock, launderRows, shopBlock } from '../../src/features/trade'
import { arrive, worldFeature } from '../../src/features/world'
import { HAND, HOME_SETUPS, joinRoster, makeCityGame, makeGame, makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 280_000 })
const give = (g: Game, changes: Change[]) => g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } } as never)
const FORMAL = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }

describe('第 8 條：這一場用掉的人情，結算有一行', () => {
  it('逐筆寫是誰欠的；同大小還有別筆時不會寫錯人；沒用掉就沒有', () => {
    const { game: g } = makeGame({ features: [npcsFeature, favorsFeature], content: [{ id: 'f8', content: { npc: [{ id: 'npc_a', name: '甲姐', kind: 'citizen' }, { id: 'npc_b', name: '乙哥', kind: 'citizen' }] } }] as never })
    give(g, [{ op: 'favor.add', dir: 'owed_to_pc', who: 'npc_a', size: 'small' }, { op: 'favor.add', dir: 'owed_to_pc', who: 'npc_b', size: 'small' }] as never)
    const ids = (g.state.ext.favors as Rec).owed_to_pc.map((f: Rec) => f.id) as string[]
    const spend = ids.map((id) => ({ op: 'favor.spend', dir: 'owed_to_pc', id }) as unknown as Change)
    const before = JSON.stringify(g.state)
    const one = favorLines(g.k as never, g.state, [spend[1]!])
    expect(one).toHaveLength(1)
    expect(one[0]).toContain('人情')
    const both = favorLines(g.k as never, g.state, spend)
    expect(both).toHaveLength(2)
    expect(both[1]).toBe(one[0])
    expect(both[0]).not.toBe(both[1])
    expect(JSON.stringify(g.state)).toBe(before)
    expect(favorLines(g.k as never, g.state, [{ op: 'cash', delta: -1 }])).toEqual([])
  })
})

describe('第 24 條：被贖回的說明寫清楚委託算失敗時錢等於沒付', () => {
  const { game } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never })
  const option = (origin: Rec, fails: boolean): Rec => {
    const state = { ...game.state, money: { cred: 0, cash: 5000 }, ext: { ...game.state.ext, ransom: { battle: 'b9', cost: 1000, by: '雷' } } } as GameState
    const all = (game.k.hooks as unknown as { run: (n: string, p: unknown) => Array<{ result: Rec[] }> }).run('defeat.options', { state, pending: { outcome: 'lose', battle: 'b9', fails_commission: fails, origin } })
    return all.flatMap((r) => r.result ?? []).find((x) => x?.id === 'ransom')!
  }
  it('委託算失敗：選之前與選了之後都寫回到進去之前、這筆錢等於沒付；不記現金的變更、不說付了多少（fix-v017 F14）', () => {
    const o = option({ by: 'commission' }, true)
    expect(o.desc).toBe('雷叫來的人把你們贖回來，跳過戰敗事件的內容（身上要有現金 1000 C$ 才叫得動人）。這一趟的委託照樣算失敗，回到進去之前，這筆錢等於沒付。')
    expect(o.summary).toBe('你們被贖回來了，沒有經歷戰敗事件。這一趟的委託算失敗，回到進去之前，贖金等於沒付。')
    expect([o.summary, ...o.lines].join('')).not.toMatch(/付了|付現金|退回/)
    expect(o.changes).toEqual([{ op: 'ext', key: 'ransom', value: null }])
  })
  it('委託不算失敗、不在委託裡：不寫退回', () => {
    expect(option({ by: 'commission' }, false).changes).toContainEqual({ op: 'cash', delta: -1000 })
    expect(option({ by: 'commission' }, false).desc).toMatch(/這一趟的委託還在，生命不到一半的人補到一半。$/)
    expect(option({ by: 'quest' }, true).desc).not.toMatch(/委託|退回/)
    expect(option({ by: 'quest' }, true).summary).toBe('你們被贖回來了，付了現金 1000 C$，沒有經歷戰敗事件。')
  })
})

describe('第 25 條：區域狀態讓店關門時，這間店也不洗錢', () => {
  const STATES = { id: 'ds_t6', content: { district_state: [{ id: 't_shut', name: '火拼', text: '一句話。', days: [1, 5], shops: [{ close: 1 }] }] } } as unknown as ContentPack
  const shopWorld = (): ContentPack => {
    const w = structuredClone(testWorld()) as ContentPack
    for (const s of (w.content as Rec).shop as Rec[]) if (s.id === 's_tw_stall') s.launder = 'street42'
    return w
  }
  it('關門時和買賣同一句；沒關門照舊', () => {
    const { game: g } = makeWorldGame({ content: [STATES], world: shopWorld() })
    const shop = g.k.content.get('shop', 's_tw_stall') as Rec
    g.commit(arrive(g.k, g.state, shop.block, shop.facility))
    const row = () => launderRows(g.k, g.state).find((r) => r.id === 'street42')!
    expect(row().block ?? '').not.toContain('沒開門')
    const from = toMinutes(g.state.time)
    g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state: 't_shut', district: shop.district, from, until: from + 72 * 60, source: 'test' } } as never])
    const shut = shopBlock(g.k, g.state, 's_tw_stall')
    expect(shut).toBe(`火拼：${shop.name}今天沒開門。`)
    expect(row().block).toBe(shut)
    expect(launderBlock(g.k, g.state, { site: 'street42', to: 'cred', amount: 100 } as never)).toBe(shut)
  })
})

// ---- 第 28、35 條：兩間店，中間人的店是 F1，別人的是 F2 ----

const STUBS: Feature = {
  id: 't6_stubs',
  install(k: Kernel) {
    if (!k.content.hasKind('path')) k.content.defineKind({ kind: 'path', owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}
const ROOM = {
  id: 'map_t_shop', name: '店面', kind: 'facility', indoor: true, size: [9, 6],
  sheets: [{ id: 'main', name: '店裡', size: [9, 6], layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'], cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }] }],
}
const STREET = {
  id: 'm_t_market', kind: 'block', size: [14, 5],
  sheets: [{ id: 'street', name: 'm_t_market', size: [14, 5], layout: ['##############', '#F..........F#', 'E............E', '#............#', '##############'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: 'F1' }, { id: 'F2', at: [12, 1], mark: 'F', name: 'F2' }, { id: 'E1', at: [0, 2], mark: 'E', name: 'E1' }, { id: 'E2', at: [13, 2], mark: 'E', name: 'E2' }] }],
}
function shops(gender: string): Game {
  const pack = {
    id: 't6_shops',
    content: {
      special_map: [structuredClone(ROOM), structuredClone(STREET)],
      facility_type: [{ id: 'fac_shop', name: '雜貨店', map: 'map_t_shop', staff: '店員' }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market'] }],
      block: [{ id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_t_market', exits: {}, facilities: { F1: { type: 'fac_shop', name: '老陸雜貨', npc: 'npc_lu' }, F2: { type: 'fac_shop', name: '別人的店' } } }],
      path: [],
      npc: [{ id: 'npc_lu', name: '老陸', kind: 'citizen', age: 50, gender, guard: 12, wealth: 1, home: { district: 'd_hive' }, haunts: [{ district: 'd_hive', block: 'b_market', facility: 'F1', time: ['dawn', 'morning', 'noon'] }] }],
      fixer: [{ id: 'fx_lu', name: '老陸', npc: 'npc_lu', district: 'd_hive', block: 'b_market', kinds: ['a'], cut: 0.1 }],
    },
  } as unknown as ContentPack
  const { game: g } = makeGame({ features: [STUBS, worldFeature, npcsFeature, fixerFeature], content: [pack], seed: 7, patch: { time: { day: 3, hour: 16, minute: 0 }, money: { cred: 100, cash: 100 } } })
  g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
  return g
}

describe('第 28 條：站在別人的店裡，不查中間人本人在不在', () => {
  it('自己的店：本人不在就擋；別人的店、街上：不擋', () => {
    const g = shops('male')
    const fixer = fixerEntry(g.k, 'fx_lu')
    expect(fixerAway(g.k, g.state, fixer)).toBeNull()
    g.gridMove([1, 1])
    expect(g.state.location.facility).toBe('F1')
    expect(fixerAway(g.k, g.state, fixer)).toContain('老陸現在不在店裡')
    const h = shops('male')
    h.gridMove([12, 1])
    expect(h.state.location.facility).toBe('F2')
    expect(fixerAway(h.k, h.state, fixer)).toBeNull()
    expect(board(h.k, h.state, 'fx_lu').open).toBe(true)
  })
})

describe('第 35 條：中間人的代名詞照人物性別', () => {
  it('他／她；板子帶 pronoun；查不到寫「對方」', () => {
    for (const [gender, word] of [['male', '他'], ['femboy', '他'], ['female', '她'], ['futa', '她']] as const) {
      const g = shops(gender)
      g.gridMove([1, 1])
      const v = board(g.k, g.state, 'fx_lu')
      expect(v.pronoun, gender).toBe(word)
      expect(v.reason, gender).toContain(`（${word}平常在店裡的時間`)
    }
    const g = shops('male')
    expect(fixerPronoun(g.k, g.state, { npc: 'npc_nobody' })).toBe('對方')
  })
})

describe('第 29 條：收現金也收帳戶的項目，提示說可以改成扣帳戶', () => {
  const extra = (g: Game, name: string, amount: number, pay: string, cash = false): void => {
    give(g, [{ op: 'bills.extra', name, amount, weeks: 2, pay } as never])
    const id = (g.state.ext.bills as { extras: Array<{ id: string; name: string }> }).extras.find((x) => x.name === name)!.id
    if (cash) g.commit(setBill(g.k, g.state, id, { cash: true }))
  }
  it('設成付現金、現金不夠而帳戶夠：叫玩家換成扣帳戶', () => {
    const { game: g } = makeCityGame()
    g.state.money = { cred: 9000, cash: 20 }
    extra(g, '管理費', 60, 'either', true)
    expect(billPreview(g.k, g.state).hints).toEqual(['「管理費」也收帳戶，你的帳戶夠付：在那一列按「現金晶片」，換成扣帳戶。'])
  })
  it('差多少是扣掉手上的錢之後的，和表格的 short 一樣', () => {
    const { game: g } = makeCityGame()
    g.state.money = { cred: 9000, cash: 25 }
    extra(g, '保護費', 40, 'cash')
    const p = billPreview(g.k, g.state)
    expect(p.money.cash.short).toBe(15)
    expect(p.hints.join()).toContain('「保護費」要付現金晶片，現金差 C$15；')
  })
  it('兩種都不夠：不叫玩家白換', () => {
    const { game: g } = makeCityGame()
    g.state.money = { cred: 0, cash: 20 }
    extra(g, '管理費', 60, 'either', true)
    const hint = billPreview(g.k, g.state).hints.find((h) => h.startsWith('「管理費」'))!
    expect(hint).toContain('現金差 C$40，換成扣帳戶也不夠')
  })
})

describe('第 37 條：檢定的加減列得出重傷 −2（骰面用同一份 parts）', () => {
  it('生命值低於一半才有這一項；剛好一半沒有', () => {
    const { game: g } = makeWorldGame()
    const pc = g.state.actors[g.state.pc!]!
    const max = g.k.stats.stat(g.state, pc.id, 'max_hp')
    const parts = () => checkParts(g.k.stats, g.state, pc.id, { attr: 'body', skill: 'x', tags: [] } as never)
    pc.hp = max
    expect(parts().some((p) => p.label === '重傷')).toBe(false)
    pc.hp = Math.max(1, Math.floor(max / 2) - 1)
    expect(parts()).toContainEqual({ label: '重傷', value: -2, source: 'condition' })
  })
})

describe('第 39 條：內容用到的數值都有中文名', () => {
  it('正式內容裡每一個一直生效的數值、每一種零件的數值，都查得到名字', () => {
    const used = new Map<string, string>()
    const walk = (x: unknown, at: string, gear: boolean): void => {
      if (Array.isArray(x)) return x.forEach((v) => walk(v, at, gear))
      if (typeof x !== 'object' || x === null) return
      const o = x as Rec
      if (typeof o.stat === 'string') used.set(o.stat, at)
      if (gear && o.stats && typeof o.stats === 'object') for (const s of Object.keys(o.stats)) used.set(s, at)
      for (const v of Object.values(o)) walk(v, at, gear)
    }
    for (const [kind, list] of Object.entries(FORMAL.content)) for (const e of list) walk(e, `${kind}/${e?.id}`, ['part', 'product', 'blueprint'].includes(kind))
    expect(used.size).toBeGreaterThan(50)
    // skill_<技能> 的名字在內容裡（介面用技能名組）；其餘都要在引擎的名稱表
    const missing = [...used].filter(([s]) => !s.startsWith('skill_') && statName(s) === s)
    expect(missing).toEqual([])
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never })
    expect([...used.keys()].filter((s) => s.startsWith('skill_') && g.k.stats.skillName(s.slice(6)) === s.slice(6))).toEqual([])
    expect([statName('sink_shown'), statName('sleep_recover_pct'), statName('income_pct.x')]).toEqual(['別人看到的沉溺', '睡眠回復％', '收入加成％'])
  })
})

describe('第 40 條：輿論戰紀錄的連動用名稱', () => {
  it('內容有的用內容的名字；事件現做的寫通稱；不露 id', () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never })
    for (const l of FORMAL.content.commission_link ?? []) expect(linkName(g.k, l.id)).toBe(l.name)
    expect(linkName(g.k, 'ev_12_3')).toBe('事件給的連動')
    expect(linkName(g.k, 'op_major')).not.toContain('op_')
  })
})

describe('戰敗事件連下去的第二件：紀錄標題用事件的名字，不露代號', () => {
  it('正式內容的每一件戰敗事件，導演開的（origin 沒有 setup.name）也查得到名字', () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never })
    for (const e of FORMAL.content.defeat_event!) {
      const out = JSON.stringify(onActivityEnd(g.k, { state: g.state, kind: 'event', id: e.id, origin: { by: 'director', ext: { caller: 'defeat', chain: true } }, outcome: 'done', result: { event: e.id } } as never))
      expect(out).toContain(`"label":"${e.name}"`)
    }
  })
})

describe('家裡的人現在不行的原因：狀況用中文，不露代號', () => {
  it('躲風頭與當店長：受傷、被抓、手術後休養', () => {
    const g = HOME_SETUPS.furnished().game
    const npc = g.state.actors[HAND.amy]!
    for (const [id, word] of [['injured', '受傷'], ['arrested', '被抓'], ['recovering', '手術後休養中']] as const) {
      npc.conditions = [{ id }] as never
      expect(lieLowBlock(g.k, g.state, HAND.amy)).toBe(`${npc.name}現在的狀況不能躲風頭（${word}）。`)
    }
    const h = HOME_SETUPS.shop().game
    joinRoster(h, HAND.amy)
    const amy = h.state.actors[HAND.amy]!
    for (const [id, word] of [['injured', '受傷'], ['lying_low', '躲風頭'], ['arrested', '被抓'], ['recovering', '手術後休養中']] as const) {
      amy.conditions = [{ id }] as never
      expect(setManagerBlock(h.k, h.state, { npc: HAND.amy })).toBe(`${amy.name}現在狀況不好（${word}），顧不了店。`)
    }
  })
})
