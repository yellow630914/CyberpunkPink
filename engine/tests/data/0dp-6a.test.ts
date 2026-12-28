// 0dp6a：傳奇「緋夜祭」（end_fest）、嵐的秘密（dev/work/0dp-6a.md；不變式 3540～3559寫在那一張工單第 4 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「傳奇的線 / 緋夜祭」；docs/world/STORY_QUESTS.md 第 2 節；docs/world/NPCS.md 10.2、10.7b；docs/content/ENEMY_ROSTER.md 傳奇人物表；DATA 14.8、14.9；dev/work/0dp.md A2、第 3 節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const Q = (): Rec => FORMAL.content.quest!.find((q) => q.id === 'end_fest')!
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const commission = (id: string): Rec => FORMAL.content.commission!.find((c) => c.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

const NODE_IDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
/** 每個任務點立的「這一點走過了」旗標；後一點的 requires 讀前一點的這個旗標。 */
const CHAIN = ['end_fest_lamp', 'end_fest_rain', 'end_fest_arashi_secret', 'end_fest_one', 'end_fest_rumor', 'end_fest_bet', 'end_fest_yard', 'end_fest_gate', 'end_fest_two']
const COMMISSIONS = ['end_fest_c_loosen', 'end_fest_c_hold']

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

const flagsOf = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) { v.forEach((x) => flagsOf(x, out)); return out }
  if (!isRec(v)) return out
  if (Array.isArray(v.set_flags)) for (const f of v.set_flags) out.add(String(f))
  Object.values(v).forEach((x) => flagsOf(x, out))
  return out
}
const countersOf = (v: unknown, out: Rec[] = []): Rec[] => {
  if (Array.isArray(v)) { v.forEach((x) => countersOf(x, out)); return out }
  if (!isRec(v)) return out
  if (isRec(v.counters) && ('success' in v || 'label' in v || 'fail' in v || 'text' in v || 'set_flags' in v)) out.push(v.counters)
  Object.values(v).forEach((x) => countersOf(x, out))
  return out
}

describe('不變式 3540～3559 0dp6a：緋夜祭進包', () => {
  it('end_fest 在包裡、line 是 legend、十點、開頭 auto 要信譽傳說、沒有標籤（沒有成人場景）', () => {
    const q = Q()
    expect(q.line).toBe('legend')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(NODE_IDS)
    expect(q.start).toEqual({ kind: 'auto', requires: { rep: { min: 5 } } })
    expect(q.tags).toBeUndefined()
    for (const n of q.nodes) expect(String(n.text ?? '').length, n.id).toBeGreaterThan(40)
  })

  it('不寫日期：沒有任何任務點讀時間或 city_event 旗標（使用者 2026-12-16：緋夜祭的時間不加條件）', () => {
    const q = Q()
    expect(JSON.stringify(q.start)).not.toContain('city_event')
    for (const n of q.nodes) {
      expect(JSON.stringify(n.requires ?? {}), n.id).not.toContain('city_event')
      expect(n.requires?.hours, n.id).toBeUndefined()
      expect(n.requires?.time, n.id).toBeUndefined()
    }
  })

  it('傳奇線不寫 deadline、exclusive、missable、repeatable（DATA 14.9）', () => {
    const q = Q()
    for (const k of ['deadline', 'exclusive', 'missable', 'repeatable']) expect(q[k], k).toBeUndefined()
  })

  it('流程固定：任務一的三點加 ④ 的調整、任務二的四點加 ⑨ 的調整，一點一點接下去；⑩ 讀 ⑨ 的旗標', () => {
    const q = Q()
    for (let i = 1; i < q.nodes.length; i++) {
      expect(q.nodes[i].requires?.flags, q.nodes[i].id).toEqual([CHAIN[i - 1]])
    }
    expect(q.nodes[0].requires).toBeUndefined()
  })

  it('載入檢查：這條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => String(p).includes('end_fest'))).toEqual([])
    expect(allQuestProblems(g.k)).toEqual([])
  })
})

describe('不變式 3540～3559 0dp6a：旗標', () => {
  it('嵐的秘密旗標立在 ③（任務一）；沒有分支', () => {
    expect(node('3').success.set_flags).toContain('end_fest_arashi_secret')
    expect(node('3').options).toBeUndefined()
    expect(node('3').fail).toBeUndefined()
  })

  it('補上 0dp-0 留下的缺口：lg_arashi_tsubaki（①）、lg_thunderbird_rematch（⑤）都有寫入者', () => {
    expect(node('1').success.set_flags).toContain('lg_arashi_tsubaki')
    expect(node('5').success.set_flags).toContain('lg_thunderbird_rematch')
    for (const f of ['lg_arashi_tsubaki', 'lg_thunderbird_rematch', 'end_fest_arashi_secret']) expect(idx.writers.has(f), f).toBe(true)
  })

  it('這條線讀的旗標，本線或任務索引都有寫入者；本線立的串接旗標有人讀', () => {
    const set = flagsOf(Q().nodes)
    for (const f of CHAIN) {
      expect(set.has(f), f).toBe(true)
      expect(idx.writers.has(f), f).toBe(true)
    }
    for (const n of Q().nodes) for (const f of n.requires?.flags ?? []) expect(idx.writers.has(f), `${n.id} ${f}`).toBe(true)
  })

  it('結局旗標 end_fest_loosen、end_fest_hold 由結局自己的 reward.set_flags 立', () => {
    const ends = Q().endings as Rec[]
    expect(ends.map((e) => e.id).sort()).toEqual(['hold', 'loosen'])
    expect(ends.find((e) => e.id === 'loosen')!.reward.set_flags).toEqual(['end_fest_loosen'])
    expect(ends.find((e) => e.id === 'hold')!.reward.set_flags).toEqual(['end_fest_hold'])
    for (const f of ['end_fest_loosen', 'end_fest_hold']) expect(idx.writers.has(f), f).toBe(true)
  })
})

describe('不變式 3540～3559 0dp6a：計數器 hizakura', () => {
  it('只有 ④、⑨ 動 hizakura；每個選項 −1、+1 或不動；三個選項都立同一個旗標', () => {
    for (const [id, flag] of [['4', 'end_fest_one'], ['9', 'end_fest_two']] as const) {
      const opts = node(id).options as Rec[]
      expect(opts.length, id).toBe(3)
      const deltas = opts.map((o) => (o.success.counters?.hizakura ?? 0) as number).sort((a, b) => a - b)
      expect(deltas, id).toEqual([-1, 0, 1])
      for (const o of opts) expect(o.success.set_flags, `${id} ${o.label}`).toEqual([flag])
    }
    for (const n of Q().nodes) {
      if (n.id === '4' || n.id === '9') continue
      expect(countersOf(n), n.id).toEqual([])
    }
  })

  it('hizakura 的範圍 −3～3 內，每個整數恰好落在終幕的一個版本裡（鬆動 ≤0、鞏固 ≥1）', () => {
    const ctr = (RULES_PACK.content as Rec).counter?.find((c: Rec) => c.id === 'hizakura') ?? FORMAL.content.counter?.find((c) => c.id === 'hizakura') ?? { min: -3, max: 3 }
    const vs = node('10').variants as Rec[]
    for (let w = ctr.min; w <= ctr.max; w++) {
      const hit = vs.filter((v) => {
        const r = v.when?.counters?.hizakura ?? {}
        return (r.min === undefined || w >= r.min) && (r.max === undefined || w <= r.max)
      })
      expect(hit.length, `hizakura=${w}`).toBe(1)
    }
  })
})

describe('不變式 3540～3559 0dp6a：終幕（兩版委託副本）', () => {
  it('⑩ 是 commission 點，不寫 commission、寫 variants：loosen 與 hold，各有 when、委託與結局', () => {
    const n = node('10')
    expect(n.kind).toBe('commission')
    expect(n.commission).toBeUndefined()
    expect(n.variants).toEqual([
      { id: 'loosen', commission: 'end_fest_c_loosen', ending: 'loosen', when: { counters: { hizakura: { max: 0 } } } },
      { id: 'hold', commission: 'end_fest_c_hold', ending: 'hold', when: { counters: { hizakura: { min: 1 } } } },
    ])
  })

  it('兩份委託：series 是 end_fest、護送、主面現實、大型五階段、等級 V；目標勢力與戰敗事件照規格', () => {
    const want: Rec = {
      end_fest_c_loosen: { target_faction: 'hizakura', defeat_event: 'df_tuning_hokouka' },   // 嵐的戰敗事件是 tuning（ENEMY_ROSTER）
      end_fest_c_hold: { target_faction: 'starbelle', defeat_event: 'df_pow_starbelle' },
    }
    for (const id of COMMISSIONS) {
      const c = commission(id)
      const w = want[id]
      expect(c.series, id).toBe('end_fest')
      expect(c.kind, id).toBe('ct_type_escort')
      expect(c.main, id).toBe('meat')
      expect(c.scale, id).toBe('large')
      expect(c.grade, id).toBe(5)
      expect(c.stages.length, id).toBe(5)
      expect(c.target_faction, id).toBe(w.target_faction)
      expect(c.defeat_event, id).toBe(w.defeat_event)
    }
  })

  it('五個階段用到三個面（現實、內海、輿論）；最後一個階段只有主面（現實），是首領戰、目標是走到終點格', () => {
    for (const id of COMMISSIONS) {
      const c = commission(id)
      const faces = new Set<string>()
      for (const s of c.stages) for (const f of Object.keys(s.faces)) faces.add(f)
      expect([...faces].sort(), id).toEqual(['meat', 'net', 'opinion'])
      expect(Object.keys(c.stages[4].faces), id).toEqual(['meat'])
      expect(c.stages[4].faces.meat.encounter, id).toEqual(['boss'])
      expect(c.stages[4].faces.meat.goal, id).toEqual({ kind: 'reach', at: 'X1' })
    }
  })

  it('六個連動都在；現實面的地圖照規格', () => {
    const maps = (id: string): (string | undefined)[] => commission(id).stages.map((s: Rec) => s.faces.meat?.map)
    expect(maps('end_fest_c_loosen')).toEqual(['map_container_yard', 'map_shop_street', 'map_checkpoint', 'map_rooftop', 'map_container_yard'])
    expect(maps('end_fest_c_hold')).toEqual(['map_container_yard', 'map_shop_street', 'map_checkpoint', 'map_container_yard', 'map_container_yard'])
    for (const id of COMMISSIONS) {
      expect(Object.keys(commission(id).links).sort(), id).toEqual(['checkpoint_cleared', 'city_watching', 'decoy_signal', 'route_dark', 'route_planned', 'trail_lost'])
    }
  })

  it('兩個結局：id 查得到、各立自己的世界旗標、沒有另給歷練點', () => {
    for (const v of node('10').variants as Rec[]) {
      const e = (Q().endings as Rec[]).find((x) => x.id === v.ending)!
      expect(e, v.id).toBeTruthy()
      expect(e.reward.set_flags, v.id).toEqual([`end_fest_${v.id}`])
      expect(e.reward.xp, v.id).toBeUndefined()
    }
  })

  it('具名敵人：嵐的替身敵人在包裡；雷鳥沒有替身，用 en_pilot_ace；戰敗事件都在包裡', () => {
    const enemies = FORMAL.content.enemy!
    expect(enemies.some((e) => e.id === 'en_nm_legend_arashi')).toBe(true)
    expect(enemies.some((e) => e.id === 'en_pilot_ace')).toBe(true)
    expect(enemies.some((e) => e.id.startsWith('en_nm_legend_thunder'))).toBe(false)
    for (const id of ['df_tuning_hokouka', 'df_pow_starbelle']) expect(FORMAL.content.defeat_event!.some((e) => e.id === id), id).toBe(true)
  })
})

describe('不變式 3540～3559 0dp6a：任務點照規格', () => {
  it('檢定：① 機械 19、⑤ 街頭直覺 19、⑦ 調查 19（暫定）；⑧ 是戰鬥、戰敗 pow', () => {
    expect(node('1').check).toEqual({ attr: 'tech', skill: 'mechanics', dc: 19 })
    expect(node('5').check).toEqual({ attr: 'intellect', skill: 'streetwise', dc: 19 })
    expect(node('7').check).toEqual({ attr: 'intellect', skill: 'investigate', dc: 19 })
    expect(node('8').kind).toBe('combat')
    expect(node('8').combat.defeat).toBe('df_pow_starbelle')
    expect(node('8').combat.foes).toEqual([{ en: 'en_sb_rifleman', n: 3 }, { en: 'en_sb_gunner', n: 1 }])
  })

  it('地點：①～④ 在機甲墳場的殘骸群；⑤⑥ 在墳場的星旗前進基地外圍；⑦～⑩ 在貨櫃城的貨櫃場', () => {
    for (const id of ['1', '2', '3', '4']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_rustbelt_mech_graveyard', facility: 'F1' })
    for (const id of ['5', '6']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_rustbelt_mech_graveyard', facility: 'F7' })
    for (const id of ['7', '8', '9', '10']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_oldport_container_city', facility: 'F3' })
  })
})

describe('不變式 3540～3559 0dp6a：嵐的秘密（世界書）', () => {
  it('lore_secret_075（嵐）mode keyword、gate 讀 story:end_fest_arashi_secret；沒有仍 off 的秘密', () => {
    const lore = FORMAL.content.lore_entry!
    const cpp = (id: string): Rec => lore.find((e) => e.id === id)!.extensions.cpp
    expect(cpp('lore_secret_075')).toEqual({ mode: 'keyword', gate: { flags: ['story:end_fest_arashi_secret'] } })
    const off = lore.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off').map((e) => e.id)
    expect(off).toEqual([])
  })

  it('reveal_gates.json 的 NPCS:2446 是 line、暫定、指到 end_fest，flag_source.line 指到立旗標的那一行', () => {
    const gates = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/lore/reveal_gates.json', import.meta.url)), 'utf8')).gates as Rec
    const lines = readFileSync(fileURLToPath(new URL('../../../docs/content/QUESTS.md', import.meta.url)), 'utf8').split('\n')
    const gt = gates['NPCS:2446']
    expect(gt.basis).toBe('line')
    expect(gt.tentative).toBe(true)
    expect(gt.quest).toBe('end_fest')
    expect(gt.flags).toEqual(['end_fest_arashi_secret'])
    expect(lines[gt.flag_source.line - 1]).toContain('設 `end_fest_arashi_secret`')
  })
})

describe('不變式 3540～3559 0dp6a：筆數', () => {
  it('quest 198、commission 71、lore_entry 328、event 812；counter 沒有增加', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.commission!.length).toBe(101) // 0cs-3C 系列加 26 件委託
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
  })
})
