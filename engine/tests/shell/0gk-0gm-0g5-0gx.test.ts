// 待修 0gk、0gm、0g5、0gx（dev/work/0gk-0gm-0g5-0gx.md）。不變式 3054～3062、3064（見工作紀錄第三節）。全部用假的服務商與測試自帶的最小假資料，不打真的 API。
//   0gk 自由行動買東西：付的錢照價錢。判定也帶 <goods>（理由與轉折寫付錢照標價）；算回報沒有標價可照時多帶 <prices>（同類食物的標價）；
//       AI 交了有標價的東西又交一筆付款時，付款換成標價 × 件數（reconcileSpend）；寫正文的金額只照 <results>。
//   0gm 「看看四周」多一行「警戒這一筆沒有算」（AI 自己多交的量表效果靜靜拿掉，玩家明說要的照舊提醒）；沒進場景那一行寫「這一次誘惑之前」的親密度；人情的日誌行寫勢力的名字。
//   0g5 沒有結果時的事實句（撤退的正文）：report 簡短時只寫那一刻的畫面、視角是你。
//   0gx 在家裡時 AI 與玩家要的前往不放行（出門是在家的畫面上走出大門）；內建的前往不受影響。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, ReportDraft } from '../../src'
import { Game, effectCtx } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { favorsFeature } from '../../src/features/favors'
import { HOME_INSIDE_MOVE_REASON, exitBlock, exitDraft, insideOf } from '../../src/features/home'
import { arrive } from '../../src/features/world'
import { FakeProvider, inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { JUDGE_GOODS_RULE, NO_RESULTS, REWARD_SPEND_RULE, GOODS_FLOW_RULE, splitStuckMoves, withoutRefusedMeters } from '../../src/shell/ai/freeAction'
import { reconcileSpend, rewardGoods, rewardStaples } from '../../src/shell/ai/rewardFormat'
import { CITY_PC, makeGame, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const readJson = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url)), 'utf8')) as Rec
const player = (quote: string) => ({ source: 'player', quote })

// ---- 0gk ----
const SHOP: ContentPack = {
  id: 'gk_shop',
  content: {
    district: [{ id: 'gk_d', name: '甜區', grade: 1, blocks: ['gk_sweet'] }],
    block: [{ id: 'gk_sweet', district: 'gk_d', name: '糖街', kind: 'block', map: 'm_tw_tower', facilities: { F1: { type: 'fac_shop', name: '販賣機' } } }],
    item: [
      { id: 'i_gk_soda', name: '汽水', desc: '一罐汽水。', category: 'consumable', trade_category: 'food', grade: 1, size: 0, legal: 'free', price: 5 },
      { id: 'i_gk_noodle', name: '街邊的麵', desc: '一碗麵。', category: 'consumable', trade_category: 'food', grade: 1, size: 0, legal: 'free', price: 5 },
      { id: 'i_gk_bento', name: '便當', desc: '一個便當。', category: 'consumable', trade_category: 'food', grade: 1, size: 0, legal: 'free', price: 20 },
      { id: 'i_gk_ration', name: '糰糧', desc: '一個糰糧。', category: 'consumable', trade_category: 'food', grade: 1, size: 0, legal: 'free', price: 8 },
      { id: 'i_gk_lamp', name: '頭燈', desc: '一個頭燈。', category: 'consumable', trade_category: 'daily', grade: 1, size: 0, legal: 'free', price: 30 },
    ],
  } as never,
}

function shop(items: Rec[]) {
  const reply = { json: { items } }
  const judge = (req: Parameters<typeof inputOf>[0]) => {
    const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
    return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '照骰子。', twist: '', minutes: 10 } }
  }
  const t = makeWorldGame({ content: [SHOP], pc: CITY_PC as never, promptDefaults: PROMPT_DEFAULTS, fake: { byTask: { judge: [judge as never, judge as never], reward: [reply as never, reply as never] } } })
  t.game.commit(arrive(t.game.k, t.game.state, 'gk_sweet', 'E1'))
  t.game.commit({ kind: 'event', action: 'test.cash', location: {}, party: [], timeline: [], changes: [{ op: 'cash', delta: 100 }], outcome: { result: 'ok', summary: '身上帶點零錢' } } as ReportDraft)
  return t
}

describe('0gk reconcileSpend：付的錢照標價', () => {
  const soda = { id: 'i_gk_soda', name: '汽水', price: 5 }
  it('有標價的東西 ×2 又只有一筆付款：付款換成標價 × 件數；其他欄位不動', () => {
    const out = reconcileSpend([{ kind: 'cash', amount: -2, from: player('買') }, { kind: 'item', id: 'i_gk_soda', qty: 2 }], [soda])
    expect(out[0]).toEqual({ kind: 'cash', amount: -10, from: player('買') })
    expect(out[1]).toEqual({ kind: 'item', id: 'i_gk_soda', qty: 2 })
  })
  it('金額本來就對、沒有付款、有好幾筆付款、拿到的東西有一件沒標價、沒有東西、付款是正的：原樣', () => {
    const pay = (amount: number) => ({ kind: 'cash', amount })
    const item = { kind: 'item', id: 'i_gk_soda', qty: 1 }
    const noPrice = { kind: 'item', id: 'i_unknown', qty: 1 }
    expect(reconcileSpend([pay(-5), item], [soda])).toEqual([pay(-5), item])
    expect(reconcileSpend([item], [soda])).toEqual([item])
    expect(reconcileSpend([pay(-1), pay(-2), item], [soda])).toEqual([pay(-1), pay(-2), item])
    expect(reconcileSpend([pay(-3), item, noPrice], [soda])).toEqual([pay(-3), item, noPrice])
    expect(reconcileSpend([pay(-3)], [soda])).toEqual([pay(-3)])
    expect(reconcileSpend([pay(3), item], [soda])).toEqual([pay(3), item])
    expect(reconcileSpend([pay(-3), item], [])).toEqual([pay(-3), item])
  })
  it('cred 的付款也換；不改傳進來的陣列', () => {
    const items = [{ kind: 'cred', amount: -1 }, { kind: 'item', id: 'i_gk_soda', qty: 1 }]
    const out = reconcileSpend(items, [soda])
    expect(out[0]).toEqual({ kind: 'cred', amount: -5 })
    expect(items[0]).toEqual({ kind: 'cred', amount: -1 })
  })
})

describe('0gk 整條鏈：扣款照標價、請求帶價錢的來源', () => {
  it('AI 交 cash −2 與汽水：實際扣 5、結果兩行都在（C11：同一件 2／15／3 不一）', async () => {
    const { game } = shop([{ kind: 'cash', amount: -2, from: player('買一罐汽水') }, { kind: 'item', id: 'i_gk_soda', qty: 1, from: player('買一罐汽水') }])
    const cash = game.state.money.cash
    const r = await game.act({ kind: 'free', text: '在販賣機買一罐汽水' })
    expect(r.status).toBe('applied')
    expect(game.state.money.cash).toBe(cash - 5)
    expect(r.reports[0]!.narration!.results).toEqual(expect.arrayContaining(['失去：現金 5', '拿到：汽水']))
  })

  it('judge 的請求：玩家的話提到的物品帶 <goods>（含標價），system 有 JUDGE_GOODS_RULE；沒提到物品就沒有這一段', async () => {
    const { game, fake } = shop([])
    await game.act({ kind: 'free', text: '在販賣機買一罐汽水' })
    const judge = fake!.requestsFor('judge')[0]!
    expect(sectionOf(judge, 'goods')).toBe('i_gk_soda：汽水（標價 5 元）')
    expect(judge.system).toContain(JUDGE_GOODS_RULE)
    const t = shop([])
    await t.game.act({ kind: 'free', text: '四處看看' })
    expect(sectionOf(t.fake!.requestsFor('judge')[0]!, 'goods')).toBeNull()
  })

  it('reward 的請求：<goods> 有標價時沒有 <prices>；話裡的東西資料裡沒有（熱咖啡）時 <prices> 列最便宜的三樣食物（同價照 id）；system 有 REWARD_SPEND_RULE', async () => {
    const a = shop([])
    await a.game.act({ kind: 'free', text: '在販賣機買一罐汽水' })
    const priced = a.fake!.requestsFor('reward')[0]!
    expect(sectionOf(priced, 'goods')).toBe('i_gk_soda：汽水（標價 5 元）')
    expect(sectionOf(priced, 'prices')).toBeNull()
    const b = shop([])
    await b.game.act({ kind: 'free', text: '在販賣機買一罐熱咖啡' })
    const unpriced = b.fake!.requestsFor('reward')[0]!
    expect(sectionOf(unpriced, 'goods')).toBeNull()
    expect(sectionOf(unpriced, 'prices')).toBe('i_gk_noodle：街邊的麵（標價 5 元）\ni_gk_soda：汽水（標價 5 元）\ni_gk_ration：糰糧（標價 8 元）')
    expect(unpriced.system).toContain(REWARD_SPEND_RULE)
    expect(rewardStaples(b.game.k).map((g) => g.id)).toEqual(['i_gk_noodle', 'i_gk_soda', 'i_gk_ration'])
  })

  it('rewardGoods 與 rewardStaples：沒有物品目錄時是空的，不丟錯', () => {
    const { game } = makeGame({ features: [favorsFeature], content: [] })
    expect(rewardGoods(game.k, ['買汽水'])).toEqual([])
    expect(rewardStaples(game.k)).toEqual([])
  })
})

describe('0gk 預設資料與規則的字', () => {
  it('judge.json 的 goods、reward.json 的第 6 點、narrate.json 的第 2 條和程式一字不差；版本 0.3.26', () => {
    expect(readJson('tasks/judge.json').sections.goods).toBe(JUDGE_GOODS_RULE)
    expect((readJson('tasks/reward.json').sections.framework as string[]).find((l) => l.startsWith('6.'))).toBe(`6. ${REWARD_SPEND_RULE}`)
    expect((readJson('tasks/narrate.json').sections.framework as string[]).some((l) => l.includes(GOODS_FLOW_RULE))).toBe(true)
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(readJson('version.json').version)
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
  })
  it('規則的內容：標價就是金額、沒有標價照 <prices>、金額只照 <results>', () => {
    expect(REWARD_SPEND_RULE).toContain('<goods> 有標價的東西，金額就是標價')
    expect(REWARD_SPEND_RULE).toContain('<prices>')
    expect(JUDGE_GOODS_RULE).toContain('金額照標價寫')
    expect(GOODS_FLOW_RULE).toContain('以 <results> 為準')
  })
})

// ---- 0gm ----
describe('0gm withoutRefusedMeters：AI 自己多交的、這個鍵不收的量表效果靜靜拿掉', () => {
  const k = { meters: { get: (kind: string) => (kind === 'alert' ? { keyed: 'map', accepts: () => '警戒只在委託副本裡有。' } : kind === 'loyalty' ? { keyed: 'npc', accepts: (_s: unknown, key: string) => (key === 'npc_a' ? null : '只有名冊上的人有。') } : undefined) } } as never
  const state = {} as never
  it('alert（不收、沒有 asked）拿掉；有 asked 的留著（由量表的 clamp 提醒玩家）；別的種類、沒有量表的種類原樣', () => {
    const list = [{ kind: 'alert', amount: 5 }, { kind: 'alert', amount: 5, asked: '警戒 +5' }, { kind: 'cash', amount: 3 }, { kind: 'hp', amount: 1 }]
    expect(withoutRefusedMeters(k, state, list)).toEqual([list[1], list[2], list[3]])
  })
  it('npc 的量表沒寫 key 時不判斷（交給驗證）；寫了 key 的照 accepts', () => {
    expect(withoutRefusedMeters(k, state, [{ kind: 'loyalty', amount: 1 }])).toHaveLength(1)
    expect(withoutRefusedMeters(k, state, [{ kind: 'loyalty', key: 'npc_b', amount: 1 }, { kind: 'loyalty', key: 'npc_a', amount: 1 }])).toEqual([{ kind: 'loyalty', key: 'npc_a', amount: 1 }])
  })
})

describe('0hl withoutRefusedMeters：沒寫 key 的效果照量表的預設鍵問 accepts（追蹤度不能因為 key 空著被當成別座網拿掉）', () => {
  const k = { meters: { get: (kind: string) => (kind === 'trace' ? { keyed: 'map', accepts: (_s: unknown, key: string) => (key === 'm2' ? null : '追蹤度只能動這一趟的那座網。') } : undefined) } } as never
  const state = { maps: { at: { map: 'm2' } } } as never
  it('沒寫 key：預設是現在這張地圖，這一趟的網收，留著', () => {
    expect(withoutRefusedMeters(k, state, [{ kind: 'trace', amount: -5 }])).toHaveLength(1)
  })
  it('寫了別座網的 key 照舊拿掉；空白的 key 是格式錯誤，留給驗證退回重試', () => {
    expect(withoutRefusedMeters(k, state, [{ kind: 'trace', key: 'm9', amount: -5 }])).toEqual([])
    expect(withoutRefusedMeters(k, state, [{ kind: 'trace', key: '', amount: -5 }])).toHaveLength(1)
  })
})

describe('0gm 人情的日誌行寫勢力的名字，不露代號', () => {
  it('owed_to_pc 的 who 是勢力：變更的 describe 寫勢力的名字；who 是狀態裡的角色時不多帶 name', () => {
    const { game } = makeGame({ features: [favorsFeature], content: [{ id: 'gm_f', content: { faction: [{ id: 'doujin', name: '同人眾', short: '同人眾', class: 'street' }] } as never }] })
    const r = game.k.effects.resolve([{ kind: 'owed_to_pc', who: 'doujin', size: 'mid' }], effectCtx(game.k, game.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.changes[0]).toMatchObject({ op: 'favor.add', who: 'doujin', name: '同人眾' })
    expect(game.k.changes.describe(game.state, [r.changes[0]!])).toEqual(['人情：記下同人眾欠你一個中人情'])
    // 沒有 name 的寫法（直接寫變更）：從內容查得到名字
    expect(game.k.changes.describe(game.state, [{ op: 'favor.add', dir: 'owed_to_pc', who: 'doujin', size: 'mid' } as never])).toEqual(['人情：記下同人眾欠你一個中人情'])
  })
})

// ---- 0g5 ----
describe('0g5 沒有結果時的事實句', () => {
  it('NO_RESULTS：report 簡短時只寫那一刻的畫面、視角是你、不用說明正文怎麼寫', () => {
    expect(NO_RESULTS).toContain('report 很簡短時')
    expect(NO_RESULTS).toContain('視角是「你」')
    expect(NO_RESULTS).toContain('不用說明正文怎麼寫')
    expect(NO_RESULTS).toContain('只照 report 的經過與摘要寫')
  })
})

// ---- 0gx ----
describe('0gx 在家裡時 AI 與玩家要的前往不放行', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
  function homeGame(): Game {
    const g = new Game({
      features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
      ai: { ai: 0 }, fakeProvider: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS, now: () => 1, idleTimeoutMs: 200,
    } as never)
    g.newGame({
      seed: 5, setup: (state, k) => {
        const lim = creationLimits(k, state)
        const arr = [...lim.attrArray].sort((a, b) => b - a)
        const attrs = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
        const attrPick: CreationDraft['attrPick'] = {}
        attrs.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
        const attrBonus: CreationDraft['attrBonus'] = {}
        let free = lim.attrFree
        for (let i = 0; free > 0 && i < 60; i++) { const a = attrs[i % attrs.length]!; if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue; attrBonus[a] = (attrBonus[a] ?? 0) + 1; free-- }
        const o = k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
        const favor = o?.favor?.choose_one?.[0]
        return buildCreationReport(k, state, { name: '露', gender: 'female', pronoun: '她', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft)
      },
    })
    return g
  }

  it('開局人在家裡：玩家與 AI 的 move 到別的街區都擋下、原因是 HOME_INSIDE_MOVE_REASON；內建的 move 照放；出門之後放行', () => {
    const g = homeGame()
    expect(insideOf(g.state)).not.toBeNull()
    const other = (FORMAL.content.block as Rec[]).find((b) => b.id !== g.state.location.block && b.kind === 'block' && b.district === 'kabuki42')!.id as string
    const move = { kind: 'move', block: other }
    for (const source of ['player', 'ai'] as const) {
      const r = g.k.effects.resolve([move], effectCtx(g.k, g.state, { source }))
      expect(r.errors.join(), source).toContain(HOME_INSIDE_MOVE_REASON)
    }
    expect(g.k.effects.resolve([move], effectCtx(g.k, g.state, { source: 'builtin' })).errors).toEqual([])
    // 自由行動的 reward 走 splitStuckMoves：不整批退回重試，換成一行「沒去成」，人還在屋裡
    const out = splitStuckMoves(g.k, [move], effectCtx(g.k, g.state, { source: 'player' }))
    expect(out.kept).toEqual([])
    expect(out.stuck[0]).toContain(`沒去成：${HOME_INSIDE_MOVE_REASON}`)
    // 前往現在站的那一塊（沒寫 at）：不是移動，照舊放行（夾值那一步拿掉）
    expect(g.k.effects.resolve([{ kind: 'move', block: g.state.location.block }], effectCtx(g.k, g.state, { source: 'player' })).errors).toEqual([])
    // 走出大門之後同一筆放行
    expect(exitBlock(g.k, g.state)).toBeNull()
    g.commit(exitDraft(g.k, g.state))
    expect(insideOf(g.state)).toBeNull()
    expect(g.k.effects.resolve([move], effectCtx(g.k, g.state, { source: 'player' })).errors.join()).not.toContain(HOME_INSIDE_MOVE_REASON)
  })
})
