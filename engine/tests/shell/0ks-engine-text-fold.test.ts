// 工單 0ks-engine（繁簡轉換的引擎那一半；dev/adr/0129；docs/art/UI.md 1.1 節「繁簡轉換」）：
// AI 的輸出語言是簡體時，ui 把送出的請求整份逐字轉成簡體，AI 回傳的名字與照抄的一段字也是簡體；引擎拿來比的是資料、存檔裡的繁體原文。
// 引擎不帶字典：比對鍵（TextFold）由外殼注入（GameOptions.textFold → k.textFold），這裡用 testkit 的 TEST_TEXT_FOLD（一小張繁→簡的表）。
//   1. core/util/script.ts 的比對（原文優先、再比比對鍵；只有英數不換；比對鍵壞掉當成沒有）。
//   2. Game 把比對鍵放進每一個 kernel（換包重建的也帶）。
//   3. AI 回傳的名字：算回報的人（normalizeReward）、前往的街區與店名（normalizeMove）、狀態表的名字（效果 condition）。
//   4. AI 照抄的一段字：H14 的引用（quoteFound、場景收尾的 sceneRewardCheck）、asked（效果的夾值與判定的免夾）。
// 不變式 3974–3980（dev/invariants.md）。

import { describe, expect, it } from 'vitest'
import type { ActionKindDef, ContentPack, Feature } from '../../src'
import {
  askedMatches, canonicalName, computeDegree, createKernel, effectCtx, effectLevel, foldText, matchByName, normalizeReward, prepareAction, quoteFound,
  sameText, sanitizeJudgment, textHas, textIndexOf,
} from '../../src'
import { characterFeature } from '../../src/features/character'
import { conditionFeature } from '../../src/features/condition'
import { resolveRef } from '../../src/features/condition/model'
import { arrive, normalizeMove } from '../../src/features/world'
import { sceneRewardCheck } from '../../src/shell/ai/sceneTasks'
import { CITY_PC, TEST_TEXT_FOLD, makeBodyGame, makeGame, makeState, makeWorldGame, tableFold } from '../../src/testkit'

type Rec = Record<string, any>
const F = TEST_TEXT_FOLD

// =================================================================================================================================
describe('0ks-engine 1：比對（core/util/script.ts）', () => {
  it('原文對得上就用原文；對不上、而且給了比對鍵，才兩邊換成比對鍵再比', () => {
    expect(textHas('糖罐的販賣機', '販賣機')).toBe(true)
    expect(textHas('糖罐的販賣機', '贩卖机')).toBe(false)
    expect(textHas('糖罐的販賣機', '贩卖机', F)).toBe(true)
    expect(textIndexOf('糖罐的販賣機', '贩卖机', F)).toBe(3)
    expect(textHas('糖罐', '', F)).toBe(true)
    expect(textHas(undefined, '糖', F)).toBe(false)
    expect(sameText('小鳴', '小鸣', F)).toBe(true)
    expect(sameText('小鳴', '小鸣')).toBe(false)
  })

  it('名字：寫法一樣的優先；沒有才比比對鍵（「后巷」有原樣的那一筆時不會配到「後巷」）', () => {
    const list = [{ id: 'a', name: '後巷' }, { id: 'b', name: '后巷' }, { id: 'c', name: '鐵門' }]
    expect(matchByName(list, '后巷', (x) => x.name, F).map((x) => x.id)).toEqual(['b'])
    expect(matchByName(list, '铁门', (x) => x.name, F).map((x) => x.id)).toEqual(['c'])
    expect(matchByName(list, '铁门', (x) => x.name).map((x) => x.id)).toEqual([])
    // 比對鍵讓兩個名字撞在一起：兩筆都回，要「只有一筆」的呼叫的人自己不猜
    expect(matchByName([{ n: '乾杯' }, { n: '幹杯' }], '干杯', (x) => x.n, F)).toHaveLength(2)
    expect(matchByName(list, '', (x) => x.name, F)).toEqual([])
    expect(canonicalName('治疗药水', ['乾糧', '治療藥水'], tableFold('療疗藥药'))).toBe('治療藥水')
    expect(canonicalName('治療藥水', ['治療藥水'], F)).toBe('治療藥水')
    expect(canonicalName('新东西', ['治療藥水'], F)).toBe('新东西')
  })

  it('只有英數的詞不換（id 照舊）；比對鍵丟錯或回傳的不是字串，當成沒有這把鍵', () => {
    let calls = 0
    const counting = (s: string): string => { calls++; return F(s) }
    expect(textHas('糖罐 fp_sweet', 'fp_sweet', counting)).toBe(true)
    expect(textHas('糖罐', 'fp_sweet', counting)).toBe(false)
    expect(calls).toBe(0)
    const broken = (): string => { throw new Error('壞掉') }
    expect(textHas('販賣機', '贩卖机', broken)).toBe(false)
    expect(textHas('販賣機', '販賣機', broken)).toBe(true)
    expect(foldText('販賣機', (() => 3) as never)).toBe('販賣機')
  })
})

// =================================================================================================================================
describe('0ks-engine 2：Game 把比對鍵放進每一個 kernel', () => {
  it('GameOptions.textFold → k.textFold；換包重建的 kernel 也帶；沒給就沒有', () => {
    const { game } = makeGame({ textFold: F })
    expect(game.k.textFold).toBe(F)
    expect(game.setPacks([])).toBeNull()
    expect(game.k.textFold).toBe(F)
    expect(makeGame().game.k.textFold).toBeUndefined()
    // 效果的情境從 kernel 帶過去（asked 對玩家的話時用）
    expect(effectCtx(game.k, game.state, { source: 'player' }).textFold).toBe(F)
  })
})

// =================================================================================================================================
describe('0ks-engine 3：AI 回傳的名字（寫法一樣優先，再來繁簡不分；換成資料的 id）', () => {
  it('算回報的人：<people> 的名字寫成簡體也換成 id；兩位對得上同一把鍵時不猜', () => {
    const k = { ...createKernel([]), textFold: F }
    const ctx = { form: 'general' as const, judgment: '', player: '', people: [{ id: 'npc_ming', name: '小鳴' }, { id: 'npc_bo', name: '波' }] }
    const out = normalizeReward(k, { items: [{ kind: 'bond', key: '小鸣', amount: 1 }, { kind: 'bond', who: ['波', '小鸣'], amount: 1 }] }, ctx) as Rec
    expect(out.items[0].key).toBe('npc_ming')
    expect(out.items[1].who).toEqual(['npc_bo', 'npc_ming'])
    // 沒有比對鍵：照舊對不上，原樣留給驗證
    expect((normalizeReward(createKernel([]), { items: [{ kind: 'bond', key: '小鸣', amount: 1 }] }, ctx) as Rec).items[0].key).toBe('小鸣')
    const twins = { ...ctx, people: [{ id: 'npc_a', name: '乾哥' }, { id: 'npc_b', name: '幹哥' }] }
    expect((normalizeReward(k, { items: [{ kind: 'bond', key: '干哥', amount: 1 }] }, twins) as Rec).items[0].key).toBe('干哥')
  })

  const extra: ContentPack = {
    id: 'ks_extra',
    content: {
      district: [{ id: 'ks_d', name: '燈區', grade: 1, blocks: ['ks_neon', 'ks_back', 'ks_back2'] }],
      block: [
        { id: 'ks_neon', district: 'ks_d', name: '霓虹東街', kind: 'block', map: 'm_tw_tower', facilities: { F1: { type: 'fac_shop', name: '鳴音藥局' }, F2: { type: 'fac_shop', name: '販賣機' } } },
        { id: 'ks_back', district: 'ks_d', name: '乾巷', kind: 'block', map: 'm_tw_yard', facilities: {} },
        { id: 'ks_back2', district: 'ks_d', name: '幹巷', kind: 'block', map: 'm_tw_yard', facilities: {} },
      ],
    } as never,
  }
  const world = (fold = true) => {
    const { game } = makeWorldGame({ content: [extra], pc: CITY_PC as never, ...(fold ? { textFold: F } : {}) })
    game.commit(arrive(game.k, game.state, 'ks_neon', 'E1'))
    return game
  }

  it('前往：街區名、店名（block 或 at）寫成簡體也換成 id 與標記；撞在一起的兩塊不猜；沒有比對鍵照舊', () => {
    const g = world()
    expect(normalizeMove(g.k, { kind: 'move', block: '霓虹东街' })).toEqual({ kind: 'move', block: 'ks_neon' })
    expect(normalizeMove(g.k, { kind: 'move', block: '鸣音药局' })).toEqual({ kind: 'move', block: 'ks_neon', at: 'F1' })
    expect(normalizeMove(g.k, { kind: 'move', block: 'ks_neon', at: '贩卖机' })).toEqual({ kind: 'move', block: 'ks_neon', at: 'F2' })
    expect(normalizeMove(g.k, { kind: 'move', block: '干巷' })).toEqual({ kind: 'move', block: '干巷' })
    // 寫法完全一樣的優先
    expect(normalizeMove(g.k, { kind: 'move', block: '乾巷' })).toEqual({ kind: 'move', block: 'ks_back' })
    expect(normalizeMove(world(false).k, { kind: 'move', block: '霓虹东街' })).toEqual({ kind: 'move', block: '霓虹东街' })
  })

  const CONDITIONS = [
    { id: 'cd_ks_tired', name: '疲勞', text: '檢定 −1', effects: [{ check: { attrs: ['body'] }, amount: -1 }], duration: { hours: 24 } },
    { id: 'cd_ks_back', name: '後勁', text: '檢定 −1', effects: [{ check: { attrs: ['body'] }, amount: -1 }], duration: { hours: 24 } },
    { id: 'cd_ks_back2', name: '后勁', text: '檢定 −1', effects: [{ check: { attrs: ['body'] }, amount: -1 }], duration: { hours: 24 } },
    { id: 'cd_ks_dry', name: '乾咳', text: '檢定 −1', effects: [{ check: { attrs: ['body'] }, amount: -1 }], duration: { hours: 24 } },
    { id: 'cd_ks_dry2', name: '幹咳', text: '檢定 −1', effects: [{ check: { attrs: ['body'] }, amount: -1 }], duration: { hours: 24 } },
  ]
  const condGame = (fold = true) => makeGame({ features: [characterFeature, conditionFeature], content: [{ id: 'ks_cond', content: { condition_def: CONDITIONS } } as unknown as ContentPack], ...(fold ? { textFold: F } : {}) }).game

  it('狀態：效果 condition 的 id 寫簡體的名字也對得到那一列（身上記列的 id）；寫法一樣的優先；比對鍵撞兩列不猜；沒有比對鍵照舊對不到', () => {
    const g = condGame()
    expect(resolveRef(g.k, '疲劳')?.id).toBe('cd_ks_tired')
    expect(resolveRef(g.k, '后勁')?.id).toBe('cd_ks_back2')
    // 只靠比對鍵對上兩列（乾咳、幹咳都是干咳）：不猜；寫法一樣的照對
    expect(resolveRef(g.k, '干咳')).toBeNull()
    expect(resolveRef(g.k, '幹咳')?.id).toBe('cd_ks_dry2')
    const r = g.k.effects.resolve([{ kind: 'condition', id: '疲劳', hours: 2 }], effectCtx(g.k, g.state, { source: 'ai' }), 'reward.items')
    expect(r.errors).toEqual([])
    expect(JSON.stringify(r.changes)).toContain('cd_ks_tired')
    expect(resolveRef(condGame(false).k, '疲劳')).toBeNull()
  })
})

// =================================================================================================================================
describe('0ks-engine 4：AI 照抄的一段字（H14 的引用、asked）', () => {
  it('quoteFound：引用寫成簡體，原文是繁體也算對上；標點與空白照舊不看；沒有比對鍵照舊對不上', () => {
    expect(quoteFound('「两人一起吃了宵夜」', '兩人一起吃了宵夜。', tableFold('兩两'))).toBe(true)
    expect(quoteFound('两人一起吃了宵夜', '兩人一起吃了宵夜。')).toBe(false)
    expect(quoteFound('', '兩人', F)).toBe(false)
  })

  it('場景收尾的算回報：log 的引用是簡體也收；player 的引用對 <said> 也一樣', () => {
    const fold = tableFold('兩两們们買买錢钱')
    const g = makeBodyGame({ textFold: fold }).game
    const input = { scene: { lines: ['兩人一起吃了宵夜。', '他們聊到很晚。'] } as never, said: '我想請你們買單', state: g.state, hint: [] }
    expect(sceneRewardCheck(g.k, { items: [{ kind: 'cash', amount: 5, from: { source: 'log', quote: '两人一起吃了宵夜' } }] }, input as never, false).ok).toBe(true)
    expect(sceneRewardCheck(g.k, { items: [{ kind: 'cash', amount: 5, from: { source: 'player', quote: '請你们买單' } }] }, input as never, false).ok).toBe(true)
    const plain = makeBodyGame().game
    const r = sceneRewardCheck(plain.k, { items: [{ kind: 'cash', amount: 5, from: { source: 'log', quote: '两人一起吃了宵夜' } }] }, { ...input, state: plain.state } as never, false)
    expect(r.ok).toBe(false)
  })

  it('asked：效果的夾值看 asked 對不對得上玩家的話，簡體的照抄也算（設定「玩家要求的也夾值」關著時才免夾）', () => {
    const { game } = makeGame({ textFold: F })
    const ctx = effectCtx(game.k, game.state, { source: 'player', clampAsked: false, playerInput: '我要買兩罐熱咖啡' })
    expect(askedMatches('买两罐热咖啡', '我要買兩罐熱咖啡', tableFold('買买兩两熱热'))).toBe(true)
    expect(effectLevel({ kind: 'cash', amount: 5, asked: '买兩罐热咖啡' }, ctx)).toBe('floor')
    expect(effectLevel({ kind: 'cash', amount: 5, asked: '买兩罐热咖啡' }, effectCtx(makeGame().game.k, game.state, { source: 'player', clampAsked: false, playerInput: '我要買兩罐熱咖啡' }))).toBe('cap')
  })

  it('判定的 asked：簡體的照抄對得上玩家的話時，設定關著就不夾 DC', () => {
    const BEG: ActionKindDef = { id: 'beg', owner: 'test', name: '乞討', attr: 'charm', skill: 'perform', dc: 'normal', minutes: 60, maxMinutes: 120, reportKind: 'action' }
    const feature: Feature = { id: 'ks_actions', install: (k) => { k.actions.register(BEG) } }
    const TEXT = '他心軟給了我一張金卡'
    const run = (fold: boolean) => {
      const k = createKernel([feature])
      if (fold) k.textFold = tableFold('軟软給给張张')
      const state = makeState({ pc: { attrs: { charm: 14 }, skills: { perform: 2 } } })
      const p = prepareAction(k, state, { kind: 'beg', text: TEXT })
      const dc = p.refDc + 8
      return sanitizeJudgment(k, state, p, { degree: computeDegree(p.roll.natural, p.roll.total, dc), dc, asked: '给了我一张金卡' }, { clampAsked: false }).judgment!.dc - p.refDc
    }
    expect(run(true)).toBe(8)
    expect(run(false)).toBe(3)
  })
})
