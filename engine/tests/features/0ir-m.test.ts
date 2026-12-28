// 0ir-M（0ip 小抽驗返工：其他）的引擎與資料那一半。不變式（待編號）寫在 dev/work/0ir-m.md 第三節。
// 讀正式包（engine/packs/base/pack.json）：夜后的門寫出委託從哪接、構裝都有說明、茶水間事件交代年輕社員是誰；輿論戰每回合花時間（測試自帶的最小假資料）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game, toMinutes } from '../../src'
import type { ContentPack } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { endTurn, concede, opinionFeature, opinionRules, readWar } from '../../src/features/opinion'
import type { War } from '../../src/features/opinion'
import { notYetLine } from '../../src/features/quest'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

describe('0ir-M 夜后的門寫出委託從哪裡接', () => {
  it('過牆之後門上的原因：要先做完『牆薄一點』的委託，並寫出誰、什麼條件、怎麼送來（資料：事件 wa_mm_queen_thin）', () => {
    g.state.flags['story:wall_crossed'] = true
    const line = notYetLine(g.k, g.state, 'rg_queen') ?? ''
    delete g.state.flags['story:wall_crossed']
    expect(line).toContain('牆薄一點')
    // 事件的條件：沉溺 100 以上、夜后的門開著；每天（daily）的通知
    expect(line).toContain('沉溺到 100 以上')
    expect(line).toContain('夜后')
    expect(line).toContain('耳語通知')
    expect(line).toContain('每天早上')
    const ev = C.event!.find((e) => e.id === 'wa_mm_queen_thin')!
    expect(ev.triggers).toContain('daily')
    expect(ev.requires.find((r: Rec) => r.kind === 'track')).toMatchObject({ track: 'sink', min: 100 })
  })
})

describe('0ir-M 構裝都有說明（背包與構裝槽點開看得到做什麼）', () => {
  it('正式包每一件構裝都有 desc，沒有設計時的開發註記', () => {
    for (const c of C.construct!) {
      expect(typeof c.desc, c.id).toBe('string')
      expect(c.desc.trim().length, c.id).toBeGreaterThan(0)
      expect(c.desc, c.id).not.toMatch(/近似：|資料 `|暫定|AUDIT|IMP-/)
    }
  })
  it('III 級起接上進階、IV 級接上終極（懺悔：II 只有基本、III 推兩格、IV 再加）', () => {
    const d = (id: string): string => C.construct!.find((c) => c.id === id)!.desc
    expect(d('cs_confession_2')).not.toContain('推兩格')
    expect(d('cs_confession_3')).toContain('推兩格')
    expect(d('cs_confession_3')).not.toContain('推出第 4 格')
    expect(d('cs_confession_4')).toContain('推出第 4 格')
    expect(d('cs_service_down')).toContain('往後推')
  })
})

describe('0ir-M 茶水間事件交代年輕社員是誰', () => {
  // 工單 0mc（V-C2 C2-043）：目標是幫派或個人時沒有「那家公司」，改成「在這裡上班的人」
  it('開場寫他是在這裡上班的人', () => {
    const ev = C.event!.find((e) => e.id === 'cm_civilian_witness')!
    expect(ev.text).toContain('年輕社員')
    expect(ev.text).toContain('在這裡上班的人')
  })
})

// ======================================================================
// 輿論戰每回合花時間（使用者 2026-12-16）：一回合一個時段，一個時段 4 小時（CORE_RULES 時間一節）
// ======================================================================

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const OP_PACK: ContentPack = {
  id: 'ir_m_op',
  content: {
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: { factions: ['f_alpha'], people: [], types: ['scandal'] } }],
    pr_opponent: [{ id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }],
    opinion_card: [{ id: 'card_fact', name: '查證過的報導', kind: 'line', cost: 2, wind: 2 }],
  },
}
const CRED = meterFeature(testMeter({ kind: 'credibility', owner: 'test', name: '公信力', min: 0, max: 100, start: 50 }))
function opGame() {
  return makeGame({
    features: [CRED, opinionFeature], content: [METER_CONTENT, OP_PACK], seed: 7,
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })],
    patch: { time: { day: 3, hour: 10, minute: 0 } },
  }).game
}

describe('0ir-M 輿論戰每回合花時間', () => {
  it('規則表：round_minutes 是 120（使用者 2026-12-16 從 240 改 120）；內建預設也是', () => {
    const rules = (RULES_PACK.content as Rec).opinion_rule as Rec[]
    expect(rules.find((r) => r.id === 'default')!.round_minutes).toBe(120)
    expect(opinionRules({ content: { hasKind: () => false } } as never).round_minutes).toBe(120)
  })
  it('結束一個回合，時鐘走 120 分鐘；一場六回合半天', () => {
    const o = opGame()
    o.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    // 一格搶不走的：不會被清空而提早結束
    ;(o.state.ext.opinion as { war: War }).war.cells.wall = { owner: 'you', guard: 99 }
    const t0 = toMinutes(o.state.time)
    o.commit(endTurn(o.k, o.state))
    expect(toMinutes(o.state.time) - t0).toBe(120)
    const w = readWar(o.state)!
    expect(w.round).toBe(2)
    // 報告的日誌那一行寫出過去多久
    const r = o.state.reports[o.state.reports.length - 1]!
    expect(r.timeline.some((b) => b.tag === 'opinion.time' && (b.data as Rec).minutes === 120)).toBe(true)
    for (let i = w.round; i < w.rounds && readWar(o.state)?.turn !== 'ended'; i++) o.commit(endTurn(o.k, o.state))
    o.commit(endTurn(o.k, o.state))
    expect(toMinutes(o.state.time) - t0).toBe(120 * w.rounds)
  })
  it('認輸不花時間', () => {
    const o = opGame()
    o.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    const t0 = toMinutes(o.state.time)
    o.commit(concede(o.k, o.state))
    expect(toMinutes(o.state.time) - t0).toBe(0)
  })
  it('規則表寫 0 就不花時間（數字在規則表，不寫死在程式）', () => {
    const z = makeGame({
      features: [CRED, opinionFeature], content: [METER_CONTENT, OP_PACK, { id: 'z', content: { opinion_rule: [{ id: 'default', name: '輿論規則', round_minutes: 0 }] } } as ContentPack], seed: 7,
      patch: { time: { day: 3, hour: 10, minute: 0 } },
    }).game
    z.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    const z0 = toMinutes(z.state.time)
    z.commit(endTurn(z.k, z.state))
    expect(toMinutes(z.state.time) - z0).toBe(0)
  })
})
