// M7-small-5 給下游的驗收（dev/work/M7-small-5.md 第 3 節；IMP-34 轉綠後搬進 features）。引擎這一半已經做完（dev/adr/0060）：
//   - 同一個選項可以同時寫 adult_scene 與 chain（場景做完再接續）；戰敗事件可以 chain 到另一件戰敗事件。
//   - start_commission 收 on_done（委託做完之後要跑的效果）；參數表已經有這個欄位。
//   - 調校的 cons 寫得出 { stat: 'sink_floor', amount: 2 }（裝著時沉溺的下限 +2）與 { stat: 'sink_weekly_gain', amount: 2 }（沉溺每週 +2）。
// 這裡驗轉換器的產出（tools/import/out/all.pack.json、tuning.pack.json 與 unresolved）。轉換器重跑之後要維持全綠。
// 跑法（engine/）：npx vitest run tests/features/M7-small-5-downstream.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
import { effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const OUT = `${ROOT}tools/import/out/`
const read = (name: string): any => JSON.parse(readFileSync(`${OUT}${name}`, 'utf8'))
const allPack = (): { content: Record<string, Rec[]> } => read('all.pack.json')
const entry = (kind: string, id: string): Rec => {
  const e = (allPack().content[kind] ?? []).find((x) => x.id === id)
  if (!e) throw new Error(`轉換器的產出沒有 ${kind}/${id}`)
  return e
}
/** 一個物件裡（遞迴）所有 kind 是 k 的物件 */
const findKind = (v: unknown, k: string): Rec[] => {
  if (Array.isArray(v)) return v.flatMap((x) => findKind(x, k))
  if (v && typeof v === 'object') {
    const r = v as Rec
    return [...(r.kind === k ? [r] : []), ...Object.values(r).flatMap((x) => findKind(x, k))]
  }
  return []
}
const unresolvedText = (name: string): string => JSON.stringify(read(name))

// =================================================================================================================================
// 文件單（DEFEAT_EVENTS）＋轉換器：df_handedover_maids_delivery 第二、三段的「讓她們檢查」「被綁好」補回 chain
// =================================================================================================================================

describe('M7-small-5 下游 A：交貨之前（df_handedover_maids_delivery）做完場景再交人', () => {
  const PRIVATE = { kind: 'chain', event: 'df_handedover_private' }
  const stages = () => entry('defeat_event', 'df_handedover_maids_delivery').versions.default.stages as Rec[]
  const optionOf = (stage: Rec, id: string): Rec => {
    const o = (stage.options as Rec[]).find((x) => x.id === id)
    if (!o) throw new Error(`第 ${stages().indexOf(stage) + 1} 段沒有選項 ${id}`)
    return o
  }

  it('第二段的 check、bound：保留 adult_scene，結果裡多 chain df_handedover_private', () => {
    for (const id of ['check', 'bound']) {
      const o = optionOf(stages()[1]!, id)
      expect(o.adult_scene, id).toBeTruthy()
      expect(findKind(o.outcomes, 'chain'), id).toContainEqual(PRIVATE)
    }
  })

  it('第三段的 check3、bound3（照抄第二段）也一樣', () => {
    for (const id of ['check3', 'bound3']) {
      const o = optionOf(stages()[2]!, id)
      expect(o.adult_scene, id).toBeTruthy()
      expect(findKind(o.outcomes, 'chain'), id).toContainEqual(PRIVATE)
    }
  })

  it('接手的 df_handedover_private 自己不再 chain（只能連一層）', () => {
    expect(findKind(entry('defeat_event', 'df_handedover_private'), 'chain')).toEqual([])
  })
})

// =================================================================================================================================
// 轉換器（IMP-26B 追加）：start_commission 的 on_done
// =================================================================================================================================

describe('M7-small-5 下游 B：委託通知的收尾效果寫成 start_commission 的 on_done', () => {
  const EXPECTED: Record<string, Rec[]> = {
    wa_mm_queen_thin: [{ kind: 'item', id: 'cs_demolition_crew_2', qty: 1 }, { kind: 'flag', key: 'story:queen_wall_1', value: true }],
    wa_mm_majesty_scepter: [{ kind: 'flag', key: 'ai:陛下:throne_once', value: true }, { kind: 'item', id: 'part_standard_chip_200', qty: 1 }],
    wa_mm_ako_persona: [{ kind: 'flag', key: 'ako_persona', value: true }, { kind: 'rumor' }, { kind: 'item', id: 'cs_decoy_2', qty: 1 }],
  }

  it('三件委託通知的 start_commission 帶 on_done（內容照原文）', () => {
    for (const [id, onDone] of Object.entries(EXPECTED)) {
      const starts = findKind(entry('event', id), 'start_commission')
      expect(starts.length, id).toBeGreaterThan(0)
      expect(starts.some((s) => JSON.stringify(s.on_done) === JSON.stringify(onDone)), id).toBe(true)
    }
  })

  it('wa_mm_queen_registry 也帶 on_done（原文的「敵對值 suppress −10」那一條）', () => {
    const starts = findKind(entry('event', 'wa_mm_queen_registry'), 'start_commission')
    expect(starts.some((s) => Array.isArray(s.on_done) && s.on_done.length > 0)).toBe(true)
  })

  it('每一個 on_done 都過得了引擎的效果檢查（內建的來源）', () => {
    // on_done 可以給物品（高-1 的耳語委託報酬），物品要查得到：連正式包一起載
    const base = JSON.parse(readFileSync(`${ROOT}engine/packs/base/pack.json`, 'utf8')) as { content: Rec }
    const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: base.content }] } as never).game
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    const bad: string[] = []
    for (const e of allPack().content.event ?? []) {
      for (const s of findKind(e, 'start_commission')) {
        if (s.on_done === undefined) continue
        // 觸發點帶來的代號（$visit）放行時才換：拿事件自己 where 寫的第一個勢力代進去驗（v0.1.7 F20）
        const visit = (e as Rec).where?.visit?.[0]
        const done = JSON.parse(JSON.stringify(s.on_done).replaceAll('"$visit"', JSON.stringify(visit ?? '$visit')))
        bad.push(...g.k.effects.validate(done, ctx, 'on_done').map((m) => `${e.id}：${m}`))
      }
    }
    expect(bad).toEqual([])
  })

  it('unresolved 不再有「start_commission 沒有 on_done 欄位」', () => {
    expect(unresolvedText('event.unresolved.json').includes('start_commission 沒有 on_done 欄位')).toBe(false)
  })
})

// =================================================================================================================================
// 轉換器（IMP，調校）：原型版的「裝著時沉溺的下限 +2」、渴求・Endless 的「沉溺每週 +2」
// =================================================================================================================================

describe('M7-small-5 下游 C：原型版的反面寫成 cons', () => {
  const tunings = (): Rec[] => read('tuning.pack.json').content.tuning
  const FLOOR = { stat: 'sink_floor', amount: 2 }
  const WEEKLY = { stat: 'sink_weekly_gain', amount: 2 }

  it('每一個 tn_*_proto 的 cons 都有 { stat: sink_floor, amount: 2 }', () => {
    const protos = tunings().filter((t) => String(t.id).endsWith('_proto'))
    expect(protos.length).toBeGreaterThan(0)
    for (const t of protos) expect(t.cons ?? [], t.id).toContainEqual(FLOOR)
  })

  it('有產出 tn_craving_proto（渴求・Endless）時，cons 另有 { stat: sink_weekly_gain, amount: 2 }', () => {
    const t = tunings().find((x) => x.id === 'tn_craving_proto')
    if (t) expect(t.cons ?? []).toContainEqual(WEEKLY)
  })

  it('unresolved 不再有「沉溺的下限」那一條 engine-gap', () => {
    expect(unresolvedText('tuning.unresolved.json').includes('引擎沒有「裝著時沉溺的下限」的欄位')).toBe(false)
  })
})
