// 0dp6b：傳奇「白槌之夜」（end_gavel；dev/work/0dp-6b.md；不變式 3560～3580寫在那一張工單第 4 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「傳奇的線 / 白槌之夜」；docs/world/STORY_QUESTS.md 第 2 節；docs/world/NPCS.md 10.5、10.7；DATA 14.8、14.9；dev/work/0dp.md A3、第 6 節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { DEFAULT_COUNTERS } from '../../src/features/quest/model'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const Q = (): Rec => FORMAL.content.quest!.find((q) => q.id === 'end_gavel')!
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const commission = (id: string): Rec => FORMAL.content.commission!.find((c) => c.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

const NODE_IDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
/** 每個任務點立的「這一點走過了」旗標；後一點的 requires 讀前一點的這個旗標。 */
const CHAIN = ['end_gavel_plum', 'end_gavel_money', 'end_gavel_preview', 'end_gavel_fire', 'end_gavel_one', 'end_gavel_lastrow', 'end_gavel_ferry', 'end_gavel_names', 'end_gavel_two']
const FINALES = ['end_gavel_c_loose', 'end_gavel_c_buy']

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

describe('0dp6b：白槌之夜進包', () => {
  it('不變式 3560 甲：end_gavel 在包裡、line 是 legend、十點、開頭 auto 要信譽傳說、沒有標籤（沒有成人場景）、每點有正文', () => {
    const q = Q()
    expect(q.line).toBe('legend')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(NODE_IDS)
    expect(q.start).toEqual({ kind: 'auto', requires: { rep: { min: 5 } } })
    expect(q.tags).toBeUndefined()
    for (const n of q.nodes) {
      expect(String(n.text ?? '').length, n.id).toBeGreaterThan(40)
      expect(n.adult_scene, n.id).toBeUndefined()
    }
  })

  it('不變式 3561 乙：傳奇線不寫 deadline、exclusive、missable、repeatable（DATA 14.9）', () => {
    const q = Q()
    for (const k of ['deadline', 'exclusive', 'missable', 'repeatable']) expect(q[k], k).toBeUndefined()
  })

  it('不變式 3562 丙：流程固定：任務一的五點（含 ⑤ 的調整）、任務二的四點（含 ⑨ 的調整），一點一點接下去；⑩ 讀 ⑨ 的旗標', () => {
    const q = Q()
    for (let i = 1; i < q.nodes.length; i++) {
      expect(q.nodes[i].requires?.flags, q.nodes[i].id).toEqual([CHAIN[i - 1]])
    }
    expect(q.nodes[0].requires).toBeUndefined()
  })

  it('不變式 3563 丁：載入檢查：這條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => String(p).includes('end_gavel'))).toEqual([])
    expect(allQuestProblems(g.k)).toEqual([])
  })
})

describe('0dp6b：旗標', () => {
  it('不變式 3564 戊：lg_akatobi_twelfth（①）、lg_carmen_clause（⑥）由這條線寫入；兩點都沒有分支；沒有硬寫 lg_hale_keys', () => {
    expect(node('1').success.set_flags).toContain('lg_akatobi_twelfth')
    expect(node('6').success.set_flags).toContain('lg_carmen_clause')
    for (const id of ['1', '6']) {
      expect(node(id).options, id).toBeUndefined()
      expect(node(id).fail, id).toBeUndefined()
    }
    for (const f of ['lg_akatobi_twelfth', 'lg_carmen_clause']) expect(idx.writers.has(f), f).toBe(true)
    expect(flagsOf(Q().nodes).has('lg_hale_keys')).toBe(false)
  })

  it('不變式 3565 己：這條線讀的旗標，本線或任務索引都有寫入者；本線立的串接旗標都在', () => {
    const set = flagsOf(Q().nodes)
    for (const f of CHAIN) {
      expect(set.has(f), f).toBe(true)
      expect(idx.writers.has(f), f).toBe(true)
    }
    for (const n of Q().nodes) for (const f of n.requires?.flags ?? []) expect(idx.writers.has(f), `${n.id} ${f}`).toBe(true)
  })

  it('不變式 3566 庚：結局旗標 end_gavel_loose、end_gavel_buy 由結局自己的 reward.set_flags 立', () => {
    const ends = Q().endings as Rec[]
    expect(ends.map((e) => e.id).sort()).toEqual(['buy', 'loose'])
    expect(ends.find((e) => e.id === 'loose')!.reward.set_flags).toEqual(['end_gavel_loose'])
    expect(ends.find((e) => e.id === 'buy')!.reward.set_flags).toEqual(['end_gavel_buy'])
    for (const f of ['end_gavel_loose', 'end_gavel_buy']) expect(idx.writers.has(f), f).toBe(true)
  })
})

describe('0dp6b：計數器 contract', () => {
  it('不變式 3567 辛：只有 ⑤、⑨ 動 contract；每個選項 −1、+1 或不動；三個選項都立同一個旗標', () => {
    for (const [id, flag] of [['5', 'end_gavel_one'], ['9', 'end_gavel_two']] as const) {
      const opts = node(id).options as Rec[]
      expect(opts.length, id).toBe(3)
      const deltas = opts.map((o) => (o.success.counters?.contract ?? 0) as number).sort((a, b) => a - b)
      expect(deltas, id).toEqual([-1, 0, 1])
      for (const o of opts) expect(o.success.set_flags, `${id} ${o.label}`).toEqual([flag])
    }
    for (const n of Q().nodes) {
      if (n.id === '5' || n.id === '9') continue
      expect(countersOf(n), n.id).toEqual([])
    }
  })

  it('不變式 3568 壬：contract 的範圍內每個整數恰好落在終幕的一個版本裡（鬆綁 ≤0、擴張 ≥1）', () => {
    const ctr = DEFAULT_COUNTERS.find((c) => c.id === 'contract')!
    expect([ctr.min, ctr.max]).toEqual([-3, 3])
    const vs = node('10').variants as Rec[]
    for (let w = ctr.min; w <= ctr.max; w++) {
      const hit = vs.filter((v) => {
        const r = v.when?.counters?.contract ?? {}
        return (r.min === undefined || w >= r.min) && (r.max === undefined || w <= r.max)
      })
      expect(hit.length, `contract=${w}`).toBe(1)
    }
  })
})

describe('0dp6b：終幕（兩版委託副本）', () => {
  it('不變式 3569 癸：⑩ 是 commission 點，不寫 commission、寫 variants：loose 與 buy，各有 when、委託與結局', () => {
    const n = node('10')
    expect(n.kind).toBe('commission')
    expect(n.commission).toBeUndefined()
    expect(n.variants).toEqual([
      { id: 'loose', commission: 'end_gavel_c_loose', ending: 'loose', when: { counters: { contract: { max: 0 } } } },
      { id: 'buy', commission: 'end_gavel_c_buy', ending: 'buy', when: { counters: { contract: { min: 1 } } } },
    ])
  })

  it('不變式 3570 子：兩份委託：series 是 end_gavel、大型五階段、等級 V；類型、目標勢力與戰敗事件照設計', () => {
    const want: Rec = {
      end_gavel_c_loose: { kind: 'ct_type_rescue', target_faction: 'eden', defeat_event: 'df_pinned_eden' },
      end_gavel_c_buy: { kind: 'ct_type_escort', target_faction: 'none', defeat_event: 'df_legend_akatobi' },
    }
    for (const [id, w] of Object.entries(want)) {
      const c = commission(id)
      expect(c.series, id).toBe('end_gavel')
      expect(c.kind, id).toBe(w.kind)
      expect(c.main, id).toBe('meat')
      expect(c.scale, id).toBe('large')
      expect(c.grade, id).toBe(5)
      expect(c.stages.length, id).toBe(5)
      expect(c.target_faction, id).toBe(w.target_faction)
      expect(c.defeat_event, id).toBe(w.defeat_event)
      expect(FORMAL.content.defeat_event!.some((e) => e.id === w.defeat_event), id).toBe(true)
    }
  })

  it('不變式 3571 丑：最後一個階段只有主面（現實），是決定性的一步；鬆綁是首領戰＋走到出口，擴張是赤鳶', () => {
    for (const id of FINALES) {
      const c = commission(id)
      expect(Object.keys(c.stages[4].faces), id).toEqual(['meat'])
      expect(c.stages[4].faces.meat.goal.kind, id).toBe('reach')
    }
    expect(commission('end_gavel_c_loose').stages[4].faces.meat.encounter).toEqual(['boss', 'minion', 'minion'])
    expect(commission('end_gavel_c_buy').stages[4].faces.meat.encounter).toEqual(['boss'])
  })

  it('不變式 3572 寅：輿論面——鬆綁在第 2 階段（卡門在台上，對手 pr_eden）、擴張在第 1 階段（對手 pr_guard、強度 3）；沒有新的公關對手', () => {
    const loose = commission('end_gavel_c_loose')
    expect(Object.keys(loose.stages[1].faces).sort()).toEqual(['meat', 'opinion'])
    expect(loose.opinion_setup.opponent).toEqual({ id: 'pr_eden' })
    const buy = commission('end_gavel_c_buy')
    expect(Object.keys(buy.stages[0].faces).sort()).toEqual(['meat', 'net', 'opinion'])
    expect(buy.opinion_setup.opponent).toEqual({ id: 'pr_guard', strength: 3 })
    for (const id of ['pr_eden', 'pr_guard']) expect(FORMAL.content.pr_opponent!.some((e) => e.id === id), id).toBe(true)
  })

  it('不變式 3573 卯：連動與現實面的地圖照設計（鬆綁：俱樂部、倉庫、停車場 b1；擴張：俱樂部、停車場、貨櫃場）', () => {
    const maps = (id: string): (string | undefined)[] => commission(id).stages.map((s: Rec) => s.faces.meat?.map)
    expect(maps('end_gavel_c_loose')).toEqual(['map_club', 'map_club', 'map_warehouse', 'map_warehouse', 'map_parking'])
    expect(maps('end_gavel_c_buy')).toEqual(['map_club', 'map_parking', 'map_container_yard', 'map_container_yard', 'map_container_yard'])
    expect(commission('end_gavel_c_loose').stages[4].faces.meat.sheet).toBe('b1')
    expect(Object.keys(commission('end_gavel_c_loose').links).sort()).toEqual(['cell_found', 'crowd_held', 'doors_unlocked', 'floor_reached', 'guard_turned', 'shift_rigged'])
    expect(Object.keys(commission('end_gavel_c_buy').links).sort()).toEqual(['decoy_signal', 'gate_cleared', 'ledger_sealed', 'lots_counted', 'op_lost', 'op_major', 'public_ready', 'trail_lost'])
  })

  it('不變式 3574 辰：兩個結局：id 查得到、各立自己的世界旗標、沒有另給歷練點；擴張一次給 C$5,000（週繳改成一次獎勵），鬆綁沒有現金', () => {
    for (const v of node('10').variants as Rec[]) {
      const e = (Q().endings as Rec[]).find((x) => x.id === v.ending)!
      expect(e, v.id).toBeTruthy()
      expect(e.reward.set_flags, v.id).toEqual([`end_gavel_${v.id}`])
      expect(e.reward.xp, v.id).toBeUndefined()
    }
    const ends = Q().endings as Rec[]
    expect(ends.find((e) => e.id === 'buy')!.reward.effects.filter((x: Rec) => x.kind === 'cash')).toEqual([{ kind: 'cash', amount: 5000 }])
    expect(ends.find((e) => e.id === 'loose')!.reward.effects.every((x: Rec) => x.kind === 'npc_news')).toBe(true)   // 0mq：結局當下只多近況
  })

  it('不變式 3575 巳：近似處理沒有加系統：沒有新 NPC、沒有新敵人、沒有週繳的內容；赤鳶的具名替身與戰敗事件、卡門的公關都是原本就有的', () => {
    expect(FORMAL.content.npc!.length).toBe(146)
    expect(FORMAL.content.enemy!.length).toBe(326)   // fix-v017：多一筆戒律隊員的內海版（en_nm_rg_everyone_2），和這條線無關
    expect(FORMAL.content.enemy!.some((e) => e.id === 'en_nm_legend_akatobi')).toBe(true)
    expect(FORMAL.content.counter!.length).toBe(42)
    const text = JSON.stringify(Q())
    expect(text).not.toContain('weekly')
    expect(text).not.toContain('每週上繳')
  })
})

describe('0dp6b：任務點照設計', () => {
  it('不變式 3576 午：檢定：② 調查、③ 街頭直覺、⑦ 表演，都是 V 級的暫定 DC 19', () => {
    expect(node('2').check).toEqual({ attr: 'intellect', skill: 'investigate', dc: 19 })
    expect(node('3').check).toEqual({ attr: 'intellect', skill: 'streetwise', dc: 19 })
    expect(node('7').check).toEqual({ attr: 'charm', skill: 'perform', dc: 19 })
  })

  it('不變式 3577 未：地點：① 彈坑灣、②④⑤ 夜市碼頭、③⑩ 俱樂部街（白槌）、⑥ 轉播站播音室、⑦⑧⑨ 夜市碼頭（舊渡船）', () => {
    expect(node('1').at).toMatchObject({ where: 'block', block: 'b_oldport_crater_bay' })
    for (const id of ['2', '4', '5', '7', '8', '9']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_oldport_night_market' })
    for (const id of ['3', '10']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_glass_shore_club_street' })
    expect(node('6').at).toMatchObject({ where: 'block', block: 'b_under_relay', facility: 'F1' })
  })
})

describe('0dp6b：秘密（世界書）', () => {
  it('不變式 3578 申：這條線不接新的揭露條目：赤鳶（NPCS:2517）仍接喬、卡門（NPCS:2564）仍接夜課；沒有 off 的（嵐由 0dp6a 接上）', () => {
    const gates = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/lore/reveal_gates.json', import.meta.url)), 'utf8')).gates as Rec
    expect(gates['NPCS:2517'].flags).toEqual(['cp_jo_secret'])
    expect(gates['NPCS:2564'].flags).toEqual(['os_carmen_done'])
    for (const gt of Object.values(gates)) expect((gt as Rec).quest, JSON.stringify(gt)).not.toBe('end_gavel')
    const lore = FORMAL.content.lore_entry!
    const off = lore.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off').map((e) => e.id)
    expect(off).toEqual([])
  })

  it('不變式 3579 酉：白槌之夜加在「傳奇的線」最後，排在後面的 reveal_gates.json 條目（何伯，九號塔）的 flag_source.line 跟著動，仍指到立旗標的那一行', () => {
    const gates = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/lore/reveal_gates.json', import.meta.url)), 'utf8')).gates as Rec
    const lines = readFileSync(fileURLToPath(new URL('../../../docs/content/QUESTS.md', import.meta.url)), 'utf8').split('\n')
    const gavelEnd = lines.findIndex((l) => l.startsWith('- **卡門**：輿論對手')) + 1   // 白槌之夜的最後一行（具名敵人那一段）
    expect(gavelEnd).toBeGreaterThan(0)
    let checked = 0
    for (const [key, gt] of Object.entries(gates) as [string, Rec][]) {
      if (gt.flag_source?.doc !== 'docs/content/QUESTS.md' || gt.basis !== 'line' || gt.flag_source.line <= gavelEnd) continue
      expect(lines[gt.flag_source.line - 1], key).toContain(`設 \`${gt.flags[0]}\``)
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(1)
  })
})

describe('0dp6b：筆數', () => {
  it('不變式 3580 戌：quest 198、commission 71、lore_entry 328、event 812；npc 146、counter 42 沒有增加', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.commission!.length).toBe(101) // 0cs-3C 系列加 26 件委託
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
    expect(FORMAL.content.npc!.length).toBe(146)
    expect(FORMAL.content.counter!.length).toBe(42)
  })
})
