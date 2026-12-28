// 0dp-6c：傳奇「母帶」（end_tape）、lg_hale_keys 的寫入者（dev/work/0dp-6c.md；不變式 3581～3602寫在那一張工單第四節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「傳奇的線 / 母帶」；docs/world/STORY_QUESTS.md 第 2 節；docs/world/NPCS.md 10.2、10.3；DATA 14.8、14.9；dev/work/0dp.md A4、第 3 節、第 6 節；dev/work/0dp-5b.md 第三節。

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
const Q = (): Rec => FORMAL.content.quest!.find((q) => q.id === 'end_tape')!
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const commission = (id: string): Rec => FORMAL.content.commission!.find((c) => c.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const repoFile = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8')

const NODE_IDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
/** 每個任務點立的「這一點走過了」旗標；後一點的 requires 讀前一點的這個旗標。 */
const CHAIN = ['end_tape_run', 'end_tape_range', 'end_tape_mint', 'end_tape_keys', 'end_tape_one', 'end_tape_rain', 'end_tape_room', 'end_tape_plan', 'end_tape_cut', 'end_tape_two']
const BLAST_ENDS = ['oth_blast_end_public', 'oth_blast_end_walker', 'oth_blast_end_sell', 'oth_blast_end_sink']
const VERSIONS = ['end_tape_c_drown', 'end_tape_c_seen']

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

describe('0dp-6c：母帶進包', () => {
  it('不變式 3581～3602：end_tape 在包裡、line 是 legend、十一點、開頭 auto 要信譽傳說、沒有標籤（沒有成人場景）、每點有正文', () => {
    const q = Q()
    expect(q).toBeTruthy()
    expect(q.line).toBe('legend')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(NODE_IDS)
    expect(q.start).toEqual({ kind: 'auto', requires: { rep: { min: 5 } } })
    expect(q.tags).toBeUndefined()
    for (const n of q.nodes as Rec[]) if (!n.text_if) expect(String(n.text ?? '').length, n.id).toBeGreaterThan(40)
    for (const n of q.nodes as Rec[]) expect(String(n.text ?? '').length, n.id).toBeGreaterThan(20)
  })

  it('不變式 3581～3602：傳奇線不寫 deadline、exclusive、missable、repeatable（DATA 14.9）', () => {
    const q = Q()
    for (const k of ['deadline', 'exclusive', 'missable', 'repeatable']) expect(q[k], k).toBeUndefined()
  })

  it('不變式 3581～3602：流程固定：任務一（黑爾）五點、任務二（嵐與剪帶）五點，一點一點接下去；⑪ 讀 ⑩ 的旗標；第一點沒有條件', () => {
    const q = Q()
    for (let i = 1; i < q.nodes.length; i++) {
      expect(q.nodes[i].requires?.flags, q.nodes[i].id).toEqual([CHAIN[i - 1]])
    }
    expect(q.nodes[0].requires).toBeUndefined()
  })

  it('不變式 3581～3602：載入檢查：這條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => String(p).includes('end_tape'))).toEqual([])
    expect(allQuestProblems(g.k)).toEqual([])
  })

  it('不變式 3581～3602：沒有戰鬥點、沒有成人場景與標籤、正文沒有血腥與懷孕的字眼；四千人只是背景', () => {
    for (const n of Q().nodes as Rec[]) expect(['combat', 'netfight'], n.id).not.toContain(n.kind)
    const visible = JSON.stringify(Q(), (k, v) => (k === 'design_note' ? undefined : v))
    for (const w of ['血', '懷孕', '流產', 'adult_scene']) expect(visible, w).not.toContain(w)
  })

  it('不變式 3581～3602：設計備註用「工單 0dp6c」（沒有連字號），搬進 design_note；玩家文字裡沒有備註括號', () => {
    const notes = (Q().nodes as Rec[]).filter((n) => n.design_note)
    expect(notes.length).toBeGreaterThan(0)
    for (const n of notes) expect(n.design_note, n.id).not.toContain('0dp-6c')
    const visible = JSON.stringify(Q(), (k, v) => (k === 'design_note' ? undefined : v))
    expect(visible).not.toContain('設計備註')
    expect(visible).not.toContain('工單')
    for (const id of ['1', '4', '6', '7', '8']) expect(node(id).design_note, id).toContain('工單 0dp6c 設計備註')
  })
})

describe('0dp-6c：旗標與 lg_hale_keys', () => {
  it('不變式 3581～3602：lg_hale_keys 由 ④（鑰匙總表）寫，任務索引有寫入者；每條路都經過 ④', () => {
    expect(node('4').success.set_flags).toEqual(['end_tape_keys', 'lg_hale_keys'])
    expect(idx.writers.has('lg_hale_keys')).toBe(true)
    expect(node('4').options).toBeUndefined()
    expect(node('4').fail).toBeUndefined()
    // 後面每一點都（直接或間接）讀 ④ 的旗標：⑤ 讀它，其餘串在 ⑤ 後面
    expect(node('5').requires.flags).toEqual(['end_tape_keys'])
  })

  it('不變式 3581～3602：這條線讀的旗標，本線或任務索引都有寫入者；本線立的串接旗標有人讀', () => {
    const set = flagsOf(Q().nodes)
    for (const f of CHAIN) {
      expect(set.has(f), f).toBe(true)
      expect(idx.writers.has(f), f).toBe(true)
    }
    for (const n of Q().nodes as Rec[]) for (const f of n.requires?.flags ?? []) expect(idx.writers.has(f), `${n.id} ${f}`).toBe(true)
  })

  it('不變式 3581～3602：結局旗標 end_truth_drown、end_truth_seen 由結局自己的 reward.set_flags 立；結局 id 是 drown、seen', () => {
    const ends = Q().endings as Rec[]
    expect(ends.map((e) => e.id).sort()).toEqual(['drown', 'seen'])
    expect(ends.find((e) => e.id === 'drown')!.reward.set_flags).toEqual(['end_truth_drown'])
    expect(ends.find((e) => e.id === 'seen')!.reward.set_flags).toEqual(['end_truth_seen'])
    for (const f of ['end_truth_drown', 'end_truth_seen']) expect(idx.writers.has(f), f).toBe(true)
  })
})

describe('0dp-6c：怎麼讀那場爆炸線（oth_blast）', () => {
  it('不變式 3581～3602：入口與串接旗標都不要求走過爆炸線；這條線不寫爆炸線的任何旗標、不補 truth 的推手以外的計數器', () => {
    const q = Q()
    expect(JSON.stringify(q.start)).not.toContain('oth_blast')
    for (const n of q.nodes as Rec[]) {
      expect(JSON.stringify(n.requires ?? {}), n.id).not.toContain('oth_blast')
      expect(JSON.stringify(n.options?.map((o: Rec) => o.requires) ?? []), n.id).not.toContain('oth_blast')
    }
    for (const f of flagsOf(q)) expect(f.startsWith('oth_blast'), f).toBe(false)
    for (const c of countersOf(q)) expect(Object.keys(c), JSON.stringify(c)).toEqual(['truth'])
  })

  it('不變式 3581～3602：爆炸線的結局旗標與 oth_blast_twelfth 只在 text_if 裡讀：④ 讀沃克的答應與拒絕，⑧ 讀四個結局旗標，⑨ 讀第十二枚', () => {
    const read = (id: string): string[] => ((node(id).text_if ?? []) as Rec[]).flatMap((b) => [...(b.requires.flags ?? []), ...(b.requires.flags_any ?? [])])
    expect(read('4')).toEqual(['oth_blast_walker_accept', 'oth_blast_walker_refuse'])
    expect(read('8')).toEqual(['end_fest_arashi_secret', ...BLAST_ENDS])   // 0ja：⑧ 最前面多一對有／沒有 end_fest_arashi_secret（沒有的那一段是 flags_none，不在這串裡）
    expect(read('9')).toEqual(['oth_blast_twelfth'])
    for (const n of Q().nodes as Rec[]) if (!['4', '8', '9'].includes(n.id)) expect(n.text_if, n.id).toBeUndefined()
    // 每個被讀的旗標，爆炸線都有寫入者
    for (const f of [...read('4'), ...read('8'), ...read('9')]) expect(idx.writers.has(f), f).toBe(true)
    // 每一段只有 requires 與 text，text 是乾淨的敘事
    for (const id of ['4', '8', '9']) for (const b of node(id).text_if as Rec[]) {
      expect(Object.keys(b).sort(), id).toEqual(['requires', 'text'])
      expect(b.text, id).not.toMatch(/`|DC|旗標|選項|副本|[+＋−]\s?\d/)
    }
  })
})

describe('0dp-6c：計數器 truth', () => {
  it('不變式 3581～3602：只有 ⑤、⑩ 動 truth；每個選項 −1、+1 或不動；三個選項都立同一個旗標', () => {
    for (const [id, flag] of [['5', 'end_tape_one'], ['10', 'end_tape_two']] as const) {
      expect(node(id).kind, id).toBe('choice')
      const opts = node(id).options as Rec[]
      expect(opts.length, id).toBe(3)
      const deltas = opts.map((o) => (o.success.counters?.truth ?? 0) as number).sort((a, b) => a - b)
      expect(deltas, id).toEqual([-1, 0, 1])
      for (const o of opts) expect(o.success.set_flags, `${id} ${o.label}`).toEqual([flag])
    }
    for (const n of Q().nodes as Rec[]) {
      if (n.id === '5' || n.id === '10') continue
      expect(countersOf(n), n.id).toEqual([])
    }
  })

  it('不變式 3581～3602：truth 的範圍內每個整數恰好落在終幕的一個版本裡（被淹沒 ≤3、被看見 ≥4）', () => {
    const ctr = (RULES_PACK.content as Rec).counter?.find((c: Rec) => c.id === 'truth') ?? FORMAL.content.counter?.find((c) => c.id === 'truth')
    expect(ctr).toBeTruthy()
    const vs = node('11').variants as Rec[]
    for (let w = ctr.min; w <= ctr.max; w++) {
      const hit = vs.filter((v) => {
        const r = v.when?.counters?.truth ?? {}
        return (r.min === undefined || w >= r.min) && (r.max === undefined || w <= r.max)
      })
      expect(hit.length, `truth=${w}`).toBe(1)
    }
  })
})

describe('0dp-6c：終幕（兩版委託副本）', () => {
  it('不變式 3581～3602：⑪ 是 commission 點，不寫 commission、寫 variants：drown 與 seen，各有 when、委託與結局', () => {
    const n = node('11')
    expect(n.kind).toBe('commission')
    expect(n.commission).toBeUndefined()
    expect(n.variants).toEqual([
      { id: 'drown', commission: 'end_tape_c_drown', ending: 'drown', when: { counters: { truth: { max: 3 } } } },
      { id: 'seen', commission: 'end_tape_c_seen', ending: 'seen', when: { counters: { truth: { min: 4 } } } },
    ])
  })

  it('不變式 3581～3602：兩份委託：series 是 end_tape、爆料、主面輿論、大型五階段、等級 V；目標勢力星旗、戰敗事件 df_pow_starbelle', () => {
    for (const id of VERSIONS) {
      const c = commission(id)
      expect(c.series, id).toBe('end_tape')
      expect(c.kind, id).toBe('ct_type_expose')
      expect(c.main, id).toBe('opinion')
      expect(c.scale, id).toBe('large')
      expect(c.grade, id).toBe(5)
      expect(c.stages.length, id).toBe(5)
      expect(c.target_faction, id).toBe('starbelle')
      expect(c.defeat_event, id).toBe('df_pow_starbelle')
    }
  })

  it('不變式 3581～3602：五個階段用到三個面（現實、內海、輿論）；最後一個階段只有主面（輿論），六回合，是決定性的一步', () => {
    for (const id of VERSIONS) {
      const c = commission(id)
      const faces = new Set<string>()
      for (const s of c.stages) for (const f of Object.keys(s.faces)) faces.add(f)
      expect([...faces].sort(), id).toEqual(['meat', 'net', 'opinion'])
      expect(Object.keys(c.stages[4].faces), id).toEqual(['opinion'])
      expect(c.stages[4].faces.opinion.rounds, id).toBe(6)
    }
  })

  it('不變式 3581～3602：連動與現實面的地圖照規格（播出去：檢查哨、卡車休息站、小辦公室、公寓；放在一起：小辦公室、卡車休息站、機房、辦公樓層）', () => {
    const maps = (id: string): (string | undefined)[] => commission(id).stages.map((s: Rec) => s.faces.meat?.map)
    expect(maps('end_tape_c_drown')).toEqual(['map_checkpoint', 'map_truck_stop', 'map_office_small', 'map_apartment', undefined])
    expect(maps('end_tape_c_seen')).toEqual(['map_office_small', 'map_truck_stop', 'map_server_room', 'map_office_floor', undefined])
    for (const id of VERSIONS) {
      expect(Object.keys(commission(id).links).sort(), id).toEqual(['expose_verified', 'inside_mail', 'live_footage', 'op_major', 'op_minor', 'op_lost', 'second_source', 'source_credible', 'source_safe'].sort())
    }
  })

  it('不變式 3581～3602：輿論面的設定：議題進包、對手是星旗的公關（強度 3）；被看見的議題連緋櫻與嵐一起列', () => {
    const topics = FORMAL.content.topic!
    for (const [cid, tid] of [['end_tape_c_drown', 'tp_end_tape_c_drown'], ['end_tape_c_seen', 'tp_end_tape_c_seen']] as const) {
      const c = commission(cid)
      expect(c.opinion_setup.topic, cid).toBe(tid)
      expect(c.opinion_setup.opponent, cid).toEqual({ id: 'pr_starbelle', strength: 3 })
      const t = topics.find((x) => x.id === tid)!
      expect(t, tid).toBeTruthy()
      expect(t.kind).toBe('ignite')
      expect(t.rounds).toBe(6)
    }
    expect(topics.find((x) => x.id === 'tp_end_tape_c_drown')!.involves).toMatchObject({ factions: ['starbelle'], people: ['npc_hale'] })
    expect(topics.find((x) => x.id === 'tp_end_tape_c_seen')!.involves).toMatchObject({ factions: ['starbelle', 'hizakura'], people: ['npc_hale', 'npc_arashi'] })
  })

  it('不變式 3581～3602：兩個結局：id 查得到、各立自己的世界旗標、沒有另給歷練點；終幕沒有具名敵人（不是戰鬥）', () => {
    for (const v of node('11').variants as Rec[]) {
      const e = (Q().endings as Rec[]).find((x) => x.id === v.ending)!
      expect(e, v.id).toBeTruthy()
      expect(e.reward.set_flags, v.id).toEqual([`end_truth_${v.id}`])
      expect(e.reward.xp, v.id).toBeUndefined()
    }
    for (const id of VERSIONS) for (const s of commission(id).stages) for (const f of Object.values(s.faces) as Rec[]) expect(f.objective, id).toBeUndefined()
    for (const id of ['en_nm_legend_hale', 'en_nm_legend_arashi']) expect(FORMAL.content.enemy!.some((e) => e.id === id), id).toBe(true)
  })
})

describe('0dp-6c：任務點照規格', () => {
  it('不變式 3581～3602：檢定：①運動、③⑦交涉、⑨介面，都是 V 級的暫定 DC 19', () => {
    expect(node('1').check).toEqual({ attr: 'body', skill: 'athletics', dc: 19 })
    expect(node('3').check).toEqual({ attr: 'charm', skill: 'negotiate', dc: 19 })
    expect(node('7').check).toEqual({ attr: 'charm', skill: 'negotiate', dc: 19 })
    expect(node('9').check).toEqual({ attr: 'intellect', skill: 'interface', dc: 19 })
  })

  it('不變式 3581～3602：地點：黑爾的五點在機甲墳場・星旗前進基地外圍（F7）；白椿在殘骸群（F1）；教官室在緋櫻塔正門（F5）；剪帶與終幕在轉播站播音室（F1）', () => {
    for (const id of ['1', '2', '3', '4', '5']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_rustbelt_mech_graveyard', facility: 'F7' })
    expect(node('6').at).toMatchObject({ where: 'block', block: 'b_rustbelt_mech_graveyard', facility: 'F1' })
    for (const id of ['7', '8']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_crown_plaza', facility: 'F5' })
    for (const id of ['9', '10', '11']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_under_relay', facility: 'F1' })
  })
})

describe('0dp-6c：世界書與秘密', () => {
  const gates = (): Rec => JSON.parse(repoFile('tools/import/lore/reveal_gates.json')).gates as Rec

  it('不變式 3581～3602：這一單沒有掛任何秘密：黑爾（NPCS:2470）仍掛黛比的 bq_debbie_3（已掛在別的線，不重掛），沒有條目指到 end_tape；嵐的秘密照使用者的決定接緋夜祭任務一，不在這一條線', () => {
    const gt = gates()
    expect(gt['NPCS:2470']).toMatchObject({ flags: ['bq_debbie_3'], basis: 'near', quest: 'bq_debbie' })
    expect(Object.values(gt).filter((v) => (v as Rec).quest === 'end_tape')).toEqual([])
    for (const e of FORMAL.content.lore_entry!) {
      const flags: string[] = e.extensions?.cpp?.gate?.flags ?? []
      expect(flags.some((f) => f.startsWith('story:end_tape_')), e.id).toBe(false)
    }
  })

  it('不變式 3581～3602：reveal_gates.json 裡指到 QUESTS「傳奇的線」之後的 flag_source.line，每一條都指到立旗標的那一行（QUESTS 多了一節之後全部跟著位移）', () => {
    const lines = repoFile('docs/content/QUESTS.md').split('\n')
    const legend = lines.findIndex((l) => l.startsWith('## 傳奇的線')) + 1
    const rows = Object.entries(gates()).filter(([, v]) => (v as Rec).flag_source?.doc === 'docs/content/QUESTS.md' && (v as Rec).basis === 'line' && (v as Rec).flag_source.line > legend)
    expect(rows.map(([k]) => k)).toEqual(expect.arrayContaining(['NPCS:2494', 'NPCS:2541', 'NPCS:363', 'new:blast_2046']))
    for (const [key, v] of rows as [string, Rec][]) {
      const flag = v.flags[v.flags.length - 1]
      expect(lines[v.flag_source.line - 1], key).toContain(`設 \`${flag}\``)
    }
    // 在這一節後面的兩條：何伯與爆炸
    const after = lines.findIndex((l) => l.startsWith('## 其他的線')) + 1
    for (const key of ['NPCS:363', 'new:blast_2046']) expect(gates()[key].flag_source.line, key).toBeGreaterThan(after)
  })
})

describe('0dp-6c：筆數', () => {
  it('不變式 3581～3602：quest 199、commission 71、lore_entry 328、event 812；counter 沒有增加', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.commission!.length).toBe(101) // 0cs-3C 系列加 26 件委託
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
    expect(FORMAL.content.counter!.length).toBe(42)
  })
})
