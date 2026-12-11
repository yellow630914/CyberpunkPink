// 不變式 3175、3177～3179（dev/work/0i8-b.md 第 3 節）。
// 驗收測試：0i8 B 半（cpp-feature）：重擲只換骰面、買不成功錢不動、夥伴身上穿著的算穿著、建角點數超支。打烊不開新班在 M6-partner-work.test.ts，一半現金一半帳戶在 M4-creation-body.test.ts 等建角測試。
// 內容用測試自帶的最小假資料（chain.test.ts 的乞討、FIX-scene-log 的成人場景縮小版）；AI 用假的服務商。
import { describe, expect, it } from 'vitest'
import type { ActionKindDef, AiRequest, Feature, GameState } from '../../src'
import { inputOf } from '../../src'
import { dropFailedPayments } from '../../src/shell/ai/rewardFormat'
import { wornCount, wornUid } from '../../src/features/trade'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { creationLimits, cyberStepBlock, pointsOverBlock, startMoney } from '../../src/features/creation'
import { readClosing } from '../../src/features/scene/close'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 重擲：屬性、基本功與 DC 照上一次的 ----
const beg: ActionKindDef = {
  id: 'beg', owner: 'test', name: '乞討', attr: 'charm', skill: 'perform', dc: 'easy', minutes: 60, maxMinutes: 120, reportKind: 'action',
}
const begFeature: Feature = { id: 'test_actions_0i8', install: (k) => k.actions.register(beg) }
const TEXT = '我跪下來求那個穿西裝的人'

describe('0i8：重擲只換骰面，不換考的是什麼', () => {
  it('第二次判定 AI 想改成別的基本功與 DC：不收，照第一次的；成功程度照新的骰面', async () => {
    let n = 0
    const judge = (req: AiRequest) => {
      const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
      n++
      // 第一次：自己選的 DC（參考值 +1）；之後每次都想換掉
      return { json: n === 1
        ? { degree: i.roll.degree, attr: 'charm', skill: 'perform', dc: i.ref_dc + 1, reason: '一', twist: '', minutes: 60 }
        : { degree: i.roll.degree, attr: 'wits', skill: 'streetwise', dc: i.ref_dc - 3, reason: '二', twist: '', minutes: 60 } }
    }
    const { game, fake } = makeGame({ features: [begFeature], pc: { attrs: { charm: 18 }, skills: { perform: 6 } }, fake: { byTask: { judge: [judge, judge, judge] } } })
    const first = await game.act({ kind: 'beg', text: TEXT })
    const j1 = first.reports[0]!.timeline[0]!.roll!
    const again = await game.reroll()
    const j2 = again.reports[0]!.timeline[0]!.roll!
    expect(fake!.requestsFor('judge')).toHaveLength(2)
    expect(j2.dc).toBe(j1.dc)
    expect(j2.skill).toBe('perform')
    expect(j2.attr).toBe('charm')
    expect(j2.rerolls).toBe(1)
  })
})

// ---- 付款失敗不扣錢 ----
describe('0i8（0i4）：買不成功，錢不動', () => {
  const pay = [{ kind: 'cash', amount: -40, from: { source: 'degree', quote: 'fail' } }]
  const bought = [{ kind: 'item', id: 'it_x', qty: 1 }, { kind: 'cash', amount: -40 }]
  it('玩家說要買、結果失敗：付款拿掉', () => {
    for (const degree of ['fail', 'fumble'] as const) {
      const r = dropFailedPayments(pay as never, degree, '我想買一罐罐頭')
      expect(r.items).toEqual([])
      expect(r.dropped).toBe(1)
    }
  })
  it('成功、或不是買東西、或東西已經拿到：不動', () => {
    expect(dropFailedPayments(pay as never, 'success', '我想買一罐罐頭').dropped).toBe(0)
    expect(dropFailedPayments(pay as never, 'fail', '我跟他聊天').dropped).toBe(0)
    expect(dropFailedPayments(bought as never, 'fail', '我想買一罐罐頭').dropped).toBe(0)
  })
})

// ---- 夥伴身上的東西不能賣（不在隊上也算） ----
describe('0i8：不在隊上的夥伴身上穿著的，也算穿著', () => {
  const g = makeGame({ actors: [makeActor({ id: 'npc_far', name: '遠', role: 'npc', ext: { gear: { worn: { top: 'wear_shirt', mid: 'uid_1' } } } })] }).game
  const state = g.state as GameState
  it('wornCount 與 wornUid 看所有角色，不只隊員', () => {
    expect(state.party).not.toContain('npc_far')
    expect(wornCount(state, 'wear_shirt')).toBe(1)
    expect(wornUid(state, 'uid_1')).toBe(true)
    expect(wornUid(state, 'uid_none')).toBe(false)
  })
})

// ---- 建角：點數超過看得到（別的原因先擋時也是） ----
describe('0i8：建角第 6 步，點數不夠的件不能再選', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
  it('沒有橋時裝標準義眼-300：第一個原因是「要接在橋上」，點數超過另外問得到', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    const draft = { name: 'a', gender: 'female', age: 24, origin: 'pleasure', attrPick: {}, attrBonus: {}, skills: {}, perks: [], bridge: null, cyber: [{ blueprint: 'cyb_standard_eye_300' }] } as never
    expect(cyberStepBlock(g.k, g.state, draft)!.reason).not.toContain('超過')
    expect(pointsOverBlock(g.k, g.state, draft, 'cyber')).toMatch(/義體點數超過了 \d+ 點/)
    const none = { ...(draft as object), cyber: [] } as never
    expect(pointsOverBlock(g.k, g.state, none, 'cyber')).toBeNull()
  })
})

describe('0i8：開局的錢一半現金一半帳戶（使用者 2026-12-11）', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
  it('兩份相加等於總額；現金 = round(總額 × start_cash_share)，比例讀規則表', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    const m = startMoney(g.k, g.state, { cyberSpent: 0, gearSpent: 0 } as never) as unknown as { total: number; cash: number; cred: number }
    const share = creationLimits(g.k, g.state).startCashShare
    expect(share).toBe(0.5)
    expect(m.cash + m.cred).toBe(m.total)
    expect(m.cash).toBe(Math.round(m.total * share))
    expect(m.cred).toBeGreaterThan(0)
  })
})

describe('0i8：收尾的「真心／被迫」與沉溺變化方向一致', () => {
  it('真心卻往下推、被迫卻往回拉：改記「其他」並留備註；交易帶數字歸 0；方向對的不動', () => {
    const notes: unknown[] = []
    const r1 = readClosing({ sink: { kind: 'anchor', amount: 5 } }, 'willing' as never, [], notes as never)
    expect(r1.sink).toEqual({ kind: 'other', amount: 5 })
    const r2 = readClosing({ sink: { kind: 'trade', amount: 3 } }, 'willing' as never, [], notes as never)
    expect(r2.sink).toEqual({ kind: 'trade', amount: 0 })
    expect(notes.length).toBe(2)
    const r3 = readClosing({ sink: { kind: 'anchor', amount: -4 } }, 'willing' as never, [], notes as never)
    expect(r3.sink).toEqual({ kind: 'anchor', amount: -4 })
    expect(notes.length).toBe(2)
  })
})
