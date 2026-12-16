// 0iu-C（dev/work/0iu-c.md）：0ir／0h5 抽驗的 16 件小事。新不變式（待編號）見 dev/work/0iu-c.md。
// 資料要重建 pack.json 才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { SEGMENT_IDS, fromMinutes, toMinutes } from '../../src/core'
import { allFeatures } from '../../src/features'
import { crossLine } from '../../src/features/explore/alert'
import { mergeFlat } from '../../src/features/opinion/after'
import { SLOTS, slotNameAt } from '../../src/features/opinion/model'
import { questLog } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const nodeOf = (qid: string, nid: string): Rec => (quest(qid).nodes as Rec[]).find((n) => n.id === nid)!

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
function newGame(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  return g
}

describe('0iu-C 項 1：被內容篩選藏掉的選項，敘述不先數有幾條路', () => {
  it('不變式（待編號）：正式包的任務點，只要有選項掛了內容篩選標籤，敘述裡就不寫「也可以」「兩條路」', () => {
    const bad: string[] = []
    for (const q of FORMAL.content.quest!) {
      for (const n of (q.nodes ?? []) as Rec[]) {
        const opts = (n.options ?? []) as Rec[]
        if (!opts.some((o) => Array.isArray(o.tags) && o.tags.length > 0)) continue
        if (/也可以|兩條路|兩種選擇|二選一/.test(String(n.text ?? ''))) bad.push(`${q.id}#${n.id}`)
      }
    }
    expect(bad).toEqual([])
  })
  it('蜜腺 ②、夜鶯 2a、黑泉 2b 的敘述改成「由你決定」，不在玩家的字裡留設計備註', () => {
    const hits = [['fc_nectar', '流動體驗'], ['fc_nightingale', '留客'], ['fc_blackspring', '格窗']] as const
    for (const [qid, word] of hits) {
      const ns = ((quest(qid)?.nodes ?? []) as Rec[]).filter((n) => String(n.text ?? '').includes(word))
      expect(ns.length, qid).toBeGreaterThan(0)
      for (const n of ns) {
        expect(n.text, `${qid}#${n.id}`).toContain('由你決定')
        expect(n.text).not.toContain('0iu-C')
      }
    }
  })
})

describe('0iu-C 項 2：代班的編輯沒談成，玩家知道下一班他還會來', () => {
  it('不變式（待編號）：org_pleasure 的「代班」任務點敘述寫明「這一班沒談出結果，下一班他還會再來」', () => {
    const n = nodeOf('org_pleasure', '3c')
    expect(n.text).toContain('下一班')
    expect(n.text).toContain('還會再來')
  })
})

describe('0iu-C 項 3：夜鶯 2a 兩個選項的結果寫法一致', () => {
  it('不變式（待編號）：2a 的「讓它留客」與「掙脫，結束測試」成功時的結果文字相同、都不是空的', () => {
    const n = nodeOf('fc_nightingale', '2a')
    const opts = n.options as Rec[]
    expect(opts.length).toBe(2)
    const t = opts.map((o) => o.success?.text)
    expect(typeof t[0]).toBe('string')
    expect(t[0]).not.toBe('')
    expect(t[1]).toBe(t[0])
  })
})

describe('0iu-C 項 10：押金第二階段的對講機事件不提玩家沒見過的人與地方', () => {
  it('不變式（待編號）：cm_body_found 的開場與選項沒有「保全」「儲藏室」「綁」，也不寫「手還按在門板上」', () => {
    const ev = FORMAL.content.event!.find((e) => e.id === 'cm_body_found')!
    const all = JSON.stringify([ev.name, ev.text, (ev.options as Rec[]).map((o) => o.text)])
    for (const w of ['保全', '儲藏室', '綁', '門板']) expect(all, w).not.toContain(w)
  })
})

describe('0iu-C 項 13：警戒到 100 的那一句說明後果', () => {
  it('不變式（待編號）：crossLine 跨過 100 時寫「最後一個階段的遭遇升一級」「檢定變難」「評價扣分」；沒跨過是空字串', () => {
    const line = crossLine(95, 100)
    expect(line).toContain('最後一個階段')
    expect(line).toContain('變難')
    expect(line).toContain('評價')
    expect(crossLine(10, 20)).toBe('')
    expect(crossLine(100, 100)).toBe('')
  })
})

describe('0iu-C 項 8：輿論戰的時段名跟著實際的時鐘', () => {
  it('不變式（待編號）：slotNameAt 照開戰的時刻加上每回合 120 分鐘算（09:12 起：上午、中午、中午、下午、下午、黃金時段）', () => {
    const g = newGame()
    const day = g.state.time.day
    const at = (hour: number, minute: number) => ({ ...g.state, time: { day, hour, minute } })
    const names = [0, 1, 2, 3, 4, 5].map((i) => slotNameAt(g.k, at(9, 12), i * 120))
    expect(names).toEqual(['上午', '中午', '中午', '下午', '下午', '黃金時段'])
    // 名字是時段表的名字，順序跟 SEGMENT_IDS 一致
    expect(SLOTS.length).toBe(SEGMENT_IDS.length)
    // 跨過午夜：23:30 起是深夜，過了 03:00 換成清晨
    expect(slotNameAt(g.k, at(23, 30), 0)).toBe('深夜')
    expect(slotNameAt(g.k, at(23, 30), 240)).toBe('清晨')
    expect(toMinutes(fromMinutes(toMinutes({ day, hour: 9, minute: 12 }) + 120))).toBe(toMinutes({ day, hour: 11, minute: 12 }))
  })
})

describe('0iu-C 項 14：任務日誌的下一步，缺好幾個條件時用「；」分開', () => {
  it('不變式（待編號）：next 的 why 是各條說明句用「；」接起來（只有一條時沒有「；」）', () => {
    const g = newGame()
    const s = readStore(g.state)
    s.active.fx_lian = { since: 0, via: 'test', nodes: { '1': 'done', '1a': 'done' }, picks: {}, clocks: {}, picked: {} }
    g.state.flags['story:fx_lian_terms'] = true
    g.state.flags['story:fx_lian_first_job'] = true
    g.state.flags['story:fx_lian_rules'] = true
    g.commit({ kind: 'gig', action: 'quest.act', location: structuredClone(g.state.location), party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'x', summary: '（測試）' } } as never)
    const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'fx_lian')!
    const why = q.next![0]!.why
    expect(why).toContain('親密度')
    expect(why).not.toMatch(/。[^；]/) // 兩句之間不能緊貼在一起
  })
})

describe('0iu-C 項 9：輿論戰結算同一種數字只寫一行', () => {
  it('不變式（待編號）：mergeFlat 把沒有對象的公信力、訂閱各加總成一筆（−3 與 +1 變 −2）；有對象的與別種不動；合起來是 0 的拿掉', () => {
    const out = mergeFlat([
      { kind: 'credibility', amount: -3 }, { kind: 'standing', key: 'a', amount: 2 }, { kind: 'credibility', amount: 1 },
      { kind: 'subs', amount: 5 }, { kind: 'subs', amount: -5 }, { kind: 'popularity', key: 'n1', amount: 1 }, { kind: 'popularity', key: 'n1', amount: 1 },
    ])
    expect(out).toEqual([{ kind: 'credibility', amount: -2 }, { kind: 'standing', key: 'a', amount: 2 }, { kind: 'popularity', key: 'n1', amount: 1 }, { kind: 'popularity', key: 'n1', amount: 1 }])
  })
})
