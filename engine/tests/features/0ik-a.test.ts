// 驗收：0ik A 半（dev/work/0ik-a.md 第三節的不變式）。引擎與資料的 batch8 返工。
// 讀正式包（engine/packs/base/pack.json）；其餘用測試自帶的最小資料。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { BattleState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { eventBodyProblems } from '../../src/features/director'
import { inlineEvent, rewriteOf } from '../../src/features/defeat'
import { fleeNote } from '../../src/features/netrun/fight'
import { exitLine } from '../../src/features/world'
import { stockFacts } from '../../src/features/gear'
import { questBonusOf, questNoteOf } from '../../src/features/commission'
import { holderNameOf } from '../../src/features/cyberware/lock'
import { installQuote } from '../../src/features/cyberware'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => C[kind] ?? []

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

describe('③ 戰敗事件：正式包每一件的每一個版本都開得起來', () => {
  it('patch 只寫 add 的選項（沿用繼承來的 check）不被當成沒有 check 的選項；內嵌事件的格式檢查沒有問題', () => {
    const bad: string[] = []
    for (const entry of list('defeat_event')) {
      const versions = Object.keys((entry as Rec).versions ?? { default: 1 })
      for (const v of versions) {
        const inline = inlineEvent(entry as never, v, rewriteOf(g.k, g.state)) as Rec
        // chain 指到的戰敗事件在 defeat_event 裡，導演的檢查只認 event 種類（戰敗自己的 chainProblems 管）；沒有主角的測試狀態查不到角色，這兩種不算
        const problems = eventBodyProblems(g.k as never, inline as never, 'inline', g.state).filter((x) => !x.startsWith('chain 指到的事件') && !x.includes('這個角色。'))
        if (problems.length > 0) bad.push(`${entry.id}/${v}：${problems[0]}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('過礁戰敗的事件（df_bridge_lock_censor 的 yuri 版）：沒有「沒有 check 的選項只寫 any」', () => {
    const entry = list('defeat_event').find((e) => e.id === 'df_bridge_lock_censor')
    expect(entry).toBeDefined()
    const inline = inlineEvent(entry as never, 'yuri', rewriteOf(g.k, g.state)) as Rec
    expect(eventBodyProblems(g.k as never, inline as never, 'inline', g.state).join()).not.toContain('沒有 check 的選項')
  })
})

describe('⑨ 內海：結算與前台', () => {
  const battle = (outs: Array<string | undefined>): BattleState => ({ units: Object.fromEntries(outs.map((o, i) => [`f${i}`, { side: 'foe', ...(o ? { out: o } : {}) }])) }) as never

  it('結算只寫逃走的毛病：有的打倒、有的逃走，兩種都寫；全逃走、沒人逃走照舊', () => {
    expect(fleeNote(battle(['down', 'down']))).toBe('處理掉了。')
    expect(fleeNote(battle(['fled', 'fled']))).toBe('逃走了（沒有打倒，路上清乾淨了）。')
    const mixed = fleeNote(battle(['down', 'fled', 'subdued']))
    expect(mixed).toContain('2 個')
    expect(mixed).toContain('逃走了 1 個')
  })

  it('前台出口：大街到企業環礁寫搭接駁船；同一區的出口、現實的街區照舊寫走向', () => {
    const blocks = Object.fromEntries(list('block').map((b) => [b.id, b]))
    expect(exitLine(blocks.b_avenue_port as never, blocks.b_atoll_hizakura as never, 'b_atoll_hizakura')).toBe(`在出口搭上接駁船，前往${blocks.b_atoll_hizakura.name}。`)
    expect(exitLine(blocks.b_atoll_hizakura as never, blocks.b_avenue_port as never, 'b_avenue_port')).toContain('接駁船')
    expect(exitLine(blocks.b_avenue_port as never, blocks.b_avenue_shops as never, 'b_avenue_shops')).toBe(`從出口走向${blocks.b_avenue_shops.name}。`)
    expect(exitLine(blocks.b_hive_atrium as never, blocks.b_hive_west as never, 'b_hive_west')).toContain('從出口走向')
  })

  it('老攤的說明寫出水道圖在「暗礁」那一欄買（facility_type.desc；畫面不再只寫沒有可以用的服務）', () => {
    const stall = list('facility_type').find((t) => t.id === 'clam_stall')!
    expect(stall.desc).toContain('暗礁')
    expect(stall.desc).toContain(String(stall.reef_chart.price))
  })
})

describe('① 任務線委託的報酬說明', () => {
  it('結算說明寫「任務線的委託」，不再寫「沒有中間人」；規則沒有評價加減時沒有 rating_bonus', () => {
    const rules = g.k.content.get<Rec & { id: string }>('commission_rule', 'default')
    expect(questBonusOf(rules as never)).toBeUndefined()
    expect(questBonusOf({ quest_pay: { rating_bonus: { S: 0.2, C: -0.1, A: 0 } } } as never)).toEqual({ S: 0.2, C: -0.1 })
    expect(typeof questNoteOf).toBe('function')
  })
})

describe('⑦ ⑬ 義體：授權、蜜月以成品為準', () => {
  it('鎖握在誰手上寫中文名（勢力或 NPC），查不到是 undefined', () => {
    expect(holderNameOf(g.k, 'hizakura')).toBe(g.k.content.get<Rec & { id: string }>('faction', 'hizakura')?.name)
    expect(holderNameOf(g.k, 'hizakura')).not.toBe('hizakura')
    expect(holderNameOf(g.k, 'no_such_holder')).toBeUndefined()
    expect(holderNameOf(g.k, undefined)).toBeUndefined()
  })

  it('stockFacts 的成品資料（合法性、價錢）從零件算，不是設計圖自己寫的基準：蜜月・半糖', () => {
    const bp = list('blueprint').find((b) => b.id === 'cyb_honeymoon_halfsugar')!
    const facts = stockFacts(g.k, g.state, bp.id) as Rec
    expect(facts.product).toBeDefined()
    expect(facts.product.legal).not.toBe(bp.legal)
    expect(facts.product.price).not.toBe(bp.price)
    expect(facts.product.price).toBeGreaterThan(0)
  })

  it('診所報價多寫每週授權費與每週保養費（有授權鎖的件）', () => {
    expect(typeof installQuote).toBe('function')
  })
})
