// 不變式 3233、3234（dev/work/0il-deep-sea.md 第三節）。
// 驗收測試：dev/work/0il-deep-sea.md（0il 的引擎端）。0s 做的強角色存檔（tests/fixtures/deep-sea/，正式包）讀進來：
// ⑤ 往更深處：全隊每個人的沉溺都 ≥ 100 才列（帶一個沉溺 99 的夥伴不列、100 才列；沒有夥伴的主角照列）；
// ③ 無燈海一進來就可能抽到「不想走了」（wa_col_stay，群落的觸發點 colony 本來就是走進來那一刻發）：選「往出口走」「找居民送你到出口」不會把人帶出群落，要自己走到入口按「回到海流」；
// ④ 居民名字是流竄 AI 的自稱（rogue_ai.name），「@all_eyes」本來就是牠的帳號式自稱（NPCS 8.3 節），不是程式代號。
// 不變式（待編號）：見 dev/work/0il-deep-sea.md 第三節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { ActionBlocked, Game } from '../../src'
import type { Change } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { colonyView } from '../../src/features/colony'
import { optionsOf, readDeep, useDeep } from '../../src/features/deep'
import { chooseOption, eventView } from '../../src/features/director'
import { useNode } from '../../src/features/netrun'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 280_000 })

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
function load(name: string): Game {
  const g = newFormal()
  const raw = JSON.parse(readFileSync(fileURLToPath(new URL(`../fixtures/deep-sea/${name}`, import.meta.url)), 'utf8')) as { engine: string }
  expect(g.load(raw.engine)).toBeNull()
  return g
}
const sys = (g: Game, action: string, changes: Change[]): void => void g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } })
/** 帶一個夥伴進隊（沉溺指定）：在閘門前就帶，之後照常「通過出口」 */
function withMate(g: Game, sink: number): void {
  sys(g, 'netrun.test_mate', [{ op: 'actor.add', actor: makeActor({ id: 'mate_0il', name: '同行的人', role: 'companion', sink }) } as Change, { op: 'party', id: 'mate_0il' } as unknown as Change])
}
const ids = (g: Game): string[] => optionsOf(g.k, g.state).map((o) => o.id)
const pass = (g: Game): void => void g.commit(useNode(g.k, g.state, 'pass'))

describe('存檔夾具：強角色・沉溺 100，站在深海第一個海域的閘門上', () => {
  it('讀得進來；人在深海的網內、全隊只有主角、沉溺 134；走出閘門就是三選一', () => {
    const g = load('strong-sink100.json')
    expect(g.state.party).toEqual([g.state.pc])
    expect(g.state.actors[g.state.pc!]!.sink).toBe(134)
    expect(readDeep(g.state).run?.pending).toBeUndefined()
    pass(g)
    expect(readDeep(g.state).run?.pending).toBe('current')
  })
})

describe('⑤ 往更深處：全隊每個人的沉溺都要 ≥ deep_sink', () => {
  it('沒有夥伴、主角 134：三選一列「往更深處」', () => {
    const g = load('strong-sink100.json')
    pass(g)
    expect(ids(g)).toEqual(['surface', 'current', 'colony', 'ferry', 'deeper'])
  })
  it('隊上有人沉溺 99：不列；原因是沒列（不灰掉），直接用也被擋', () => {
    const g = load('strong-sink100.json')
    withMate(g, 99)
    pass(g)
    expect(ids(g)).not.toContain('deeper')
    expect(ids(g)).toEqual(['surface', 'current', 'colony', 'ferry'])
    expect(() => useDeep(g.k, g.state, 'deep.deeper')).toThrow(ActionBlocked)
    expect(() => useDeep(g.k, g.state, 'deep.deeper')).toThrow('海流底下沒有你們走得進去的路。')
  })
  it('夥伴 100：列；夥伴 0（沒碰過沉溺）：不列', () => {
    const a = load('strong-sink100.json')
    withMate(a, 100)
    pass(a)
    expect(ids(a)).toContain('deeper')
    const b = load('strong-sink100.json')
    withMate(b, 0)
    pass(b)
    expect(ids(b)).not.toContain('deeper')
  })
  it('夥伴 99 但不在隊上（名冊裡的人）不算：只看 state.party', () => {
    const g = load('strong-sink100.json')
    sys(g, 'netrun.test_mate', [{ op: 'actor.add', actor: makeActor({ id: 'mate_off', name: '沒跟來的人', role: 'companion', sink: 99 }) } as Change])
    pass(g)
    expect(ids(g)).toContain('deeper')
  })
})

describe('③ 無燈海的「不想走了」（wa_col_stay）', () => {
  function enterAbyss(): Game {
    const g = load('strong-sink100.json')
    pass(g)
    g.commit(useDeep(g.k, g.state, 'deep.deeper'))
    return g
  }
  it('走進群落那一刻就發觸發點 colony（rogue_ai 範圍 50%），這個存檔的種子抽到了它；開場寫「已經走了很久」是規格的原文', () => {
    const g = enterAbyss()
    expect(colonyView(g.k, g.state)?.deep).toBe(true)
    const ev = eventView(g.k, g.state)
    expect(ev?.event).toBe('wa_col_stay')
    expect(ev?.options.map((o) => o.text)).toEqual(['往出口走', '找一個熟的居民送你到出口', '再待一會兒'])
  })
  it('選「找一個熟的居民送你到出口」：事件結束，人還在無燈海，要自己走到入口按「回到海流」', () => {
    const g = enterAbyss()
    g.commit(chooseOption(g.k, g.state, 'o2'))
    expect(eventView(g.k, g.state)).toBeNull()
    expect(colonyView(g.k, g.state)?.deep).toBe(true)
    expect(readDeep(g.state).run?.pending).toBe('current')
  })
  it('選「往出口走」：接著是定力檢定的「往出口走」事件，成功也只是事件結束，人還在無燈海', () => {
    const g = enterAbyss()
    g.commit(chooseOption(g.k, g.state, 'o1'))
    const next = eventView(g.k, g.state)
    expect(next?.event).toBe('wa_col_stay_leave')
    expect(next?.options.every((o) => o.text === '走出去')).toBe(true)
    g.commit(chooseOption(g.k, g.state, next!.options[0]!.id))
    expect(colonyView(g.k, g.state)?.deep).toBe(true)
  })
})

describe('④ 無燈海的居民', () => {
  it('五位中間人的門，名字是 rogue_ai 的自稱；@all_eyes 是牠的帳號式自稱（資料裡 name 就是這樣），id 是 ai_lens', () => {
    const g = load('strong-sink100.json')
    pass(g)
    g.commit(useDeep(g.k, g.state, 'deep.deeper'))
    const v = colonyView(g.k, g.state)!
    expect(v.residents.map((r) => [r.rogue, r.name])).toEqual([['ai_lens', '@all_eyes'], ['ai_persona', 'Ａ子'], ['ai_sovereign', '陛下'], ['ai_endless', '夜后'], ['ai_morph', '還沒好']])
    const lens = FORMAL.content.rogue_ai!.find((r) => r.id === 'ai_lens')!
    expect(lens.name).toBe('@all_eyes')
    expect(v.axis).toBeNull()
    expect(v.wall).toBeUndefined()
    expect(v.deep).toBe(true)
  })
})
