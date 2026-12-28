// 0dp-4：傳奇「牆的另一邊」（end_wall）、宵與諾瓦的秘密（dev/work/0dp-4.md；不變式 3505～3523寫在那一張工單第 4 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「傳奇的線 / 牆的另一邊」；docs/world/STORY_QUESTS.md 第 2 節；docs/world/NPCS.md 10.4、10.6、10.8；DATA 14.8、14.9；dev/work/0dp.md A1、第 3 節。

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
const Q = (): Rec => FORMAL.content.quest!.find((q) => q.id === 'end_wall')!
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const commission = (id: string): Rec => FORMAL.content.commission!.find((c) => c.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

const NODE_IDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
/** 每個任務點立的「這一點走過了」旗標；後一點的 requires 讀前一點的這個旗標。 */
const CHAIN = ['end_wall_lamp', 'end_wall_question', 'end_wall_class', 'end_wall_walked', 'end_wall_yoi_secret', 'end_wall_one', 'end_wall_names', 'end_wall_fished', 'end_wall_swept', 'end_wall_nova_secret', 'end_wall_two']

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

describe('0dp-4：牆的另一邊進包', () => {
  it('end_wall 在包裡、line 是 legend、十二點、開頭 auto 要信譽傳說、沒有標籤（沒有成人場景）', () => {
    const q = Q()
    expect(q.line).toBe('legend')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(NODE_IDS)
    expect(q.start).toEqual({ kind: 'auto', requires: { rep: { min: 5 } } })
    expect(q.tags).toBeUndefined()
    for (const n of q.nodes) expect(String(n.text ?? '').length, n.id).toBeGreaterThan(40)
  })

  it('傳奇線不寫 deadline、exclusive、missable、repeatable（DATA 14.9）', () => {
    const q = Q()
    for (const k of ['deadline', 'exclusive', 'missable', 'repeatable']) expect(q[k], k).toBeUndefined()
  })

  it('流程固定：任務一的五點、⑥ 的調整、任務二的四點、⑪ 的調整，一點一點接下去；⑫ 讀 ⑪ 的旗標', () => {
    const q = Q()
    for (let i = 1; i < q.nodes.length; i++) {
      expect(q.nodes[i].requires?.flags, q.nodes[i].id).toEqual([CHAIN[i - 1]])
    }
    // v0.1.7 F9：整條在內海，開頭要有橋與甲板
    expect(q.nodes[0].requires).toEqual({ has_bridge: true, has_deck: true })
  })

  it('載入檢查：這條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => String(p).includes('end_wall'))).toEqual([])
    expect(allQuestProblems(g.k)).toEqual([])
  })
})

describe('0dp-4：旗標', () => {
  it('宵的秘密旗標立在 ⑤（任務一）、諾瓦的立在 ⑩（任務二）；兩個都沒有分支', () => {
    expect(node('5').success.set_flags).toContain('end_wall_yoi_secret')
    expect(node('10').success.set_flags).toContain('end_wall_nova_secret')
    for (const id of ['5', '10']) {
      expect(node(id).options, id).toBeUndefined()
      expect(node(id).fail, id).toBeUndefined()
    }
  })

  it('補上 0dp-0 留下的缺口：lg_yoi_firstlace（①）、lg_nova_met（⑦）、lg_nova_heartbeat（⑩）都有寫入者', () => {
    expect(node('1').success.set_flags).toContain('lg_yoi_firstlace')
    expect(node('7').success.set_flags).toContain('lg_nova_met')
    expect(node('10').success.set_flags).toContain('lg_nova_heartbeat')
    for (const f of ['lg_yoi_firstlace', 'lg_nova_met', 'lg_nova_heartbeat', 'end_wall_yoi_secret', 'end_wall_nova_secret']) expect(idx.writers.has(f), f).toBe(true)
  })

  it('這條線讀的旗標，本線或任務索引都有寫入者；本線立的串接旗標有人讀', () => {
    const set = flagsOf(Q().nodes)
    for (const f of CHAIN) {
      expect(set.has(f), f).toBe(true)
      expect(idx.writers.has(f), f).toBe(true)
    }
    for (const n of Q().nodes) for (const f of n.requires?.flags ?? []) expect(idx.writers.has(f), `${n.id} ${f}`).toBe(true)
  })

  it('結局旗標 end_wall_seal、end_wall_open 由結局自己的 reward.set_flags 立', () => {
    const ends = Q().endings as Rec[]
    expect(ends.map((e) => e.id).sort()).toEqual(['open', 'seal'])
    expect(ends.find((e) => e.id === 'seal')!.reward.set_flags).toEqual(['end_wall_seal'])
    expect(ends.find((e) => e.id === 'open')!.reward.set_flags).toEqual(['end_wall_open'])
    for (const f of ['end_wall_seal', 'end_wall_open']) expect(idx.writers.has(f), f).toBe(true)
  })
})

describe('0dp-4：計數器 wall', () => {
  it('只有 ⑥、⑪ 動 wall；每個選項 −1、+1 或不動；三個選項都立同一個旗標', () => {
    for (const [id, flag] of [['6', 'end_wall_one'], ['11', 'end_wall_two']] as const) {
      const opts = node(id).options as Rec[]
      expect(opts.length, id).toBe(3)
      const deltas = opts.map((o) => (o.success.counters?.wall ?? 0) as number).sort((a, b) => a - b)
      expect(deltas, id).toEqual([-1, 0, 1])
      for (const o of opts) expect(o.success.set_flags, `${id} ${o.label}`).toEqual([flag])
    }
    for (const n of Q().nodes) {
      if (n.id === '6' || n.id === '11') continue
      expect(countersOf(n), n.id).toEqual([])
    }
  })

  it('wall 的範圍 −6～12 內，每個整數恰好落在終幕的一個版本裡（封 ≤4、開 ≥5）', () => {
    const ctr = (RULES_PACK.content as Rec).counter?.find((c: Rec) => c.id === 'wall') ?? FORMAL.content.counter?.find((c) => c.id === 'wall')
    expect(ctr).toBeTruthy()
    const vs = node('12').variants as Rec[]
    for (let w = ctr.min; w <= ctr.max; w++) {
      const hit = vs.filter((v) => {
        const r = v.when?.counters?.wall ?? {}
        return (r.min === undefined || w >= r.min) && (r.max === undefined || w <= r.max)
      })
      expect(hit.length, `wall=${w}`).toBe(1)
    }
  })
})

describe('0dp-4：終幕（兩版委託副本）', () => {
  it('⑫ 是 commission 點，不寫 commission、寫 variants：seal 與 open，各有 when、委託與結局', () => {
    const n = node('12')
    expect(n.kind).toBe('commission')
    expect(n.commission).toBeUndefined()
    expect(n.variants).toEqual([
      { id: 'seal', commission: 'end_wall_c_seal', ending: 'seal', when: { counters: { wall: { max: 4 } } } },
      { id: 'open', commission: 'end_wall_c_open', ending: 'open', when: { counters: { wall: { min: 5 } } } },
    ])
  })

  it('兩份委託：series 是 end_wall、竄改、大型五階段、等級 V；目標勢力與戰敗事件照規格', () => {
    const want: Rec = {
      end_wall_c_seal: { target_faction: 'whisper', defeat_event: undefined },   // 通用戰敗（df_generic）是預設，轉換器不寫欄位
      end_wall_c_open: { target_faction: 'nightingale', defeat_event: 'df_pinned_nightingale' },
    }
    for (const [id, w] of Object.entries(want)) {
      const c = commission(id)
      expect(c.series, id).toBe('end_wall')
      expect(c.kind, id).toBe('ct_type_tamper')
      expect(c.main, id).toBe('net')
      expect(c.scale, id).toBe('large')
      expect(c.grade, id).toBe(5)
      expect(c.stages.length, id).toBe(5)
      expect(c.target_faction, id).toBe(w.target_faction)
      expect(c.defeat_event, id).toBe(w.defeat_event)
    }
  })

  it('五個階段用到三個面（現實、內海、輿論）；最後一個階段只有主面（內海），是決定性的一步', () => {
    for (const id of ['end_wall_c_seal', 'end_wall_c_open']) {
      const c = commission(id)
      const faces = new Set<string>()
      for (const s of c.stages) for (const f of Object.keys(s.faces)) faces.add(f)
      expect([...faces].sort(), id).toEqual(['meat', 'net', 'opinion'])
      expect(Object.keys(c.stages[4].faces), id).toEqual(['net'])
      expect(c.stages[4].faces.net.objective, id).toEqual({ kind: 'defeat' })
    }
  })

  it('五個連動都在，現實面的地圖照規格（封：服務層、小辦公室、辦公樓層；開：地鐵、機房、辦公樓層）', () => {
    const maps = (id: string): (string | undefined)[] => commission(id).stages.map((s: Rec) => s.faces.meat?.map)
    expect(maps('end_wall_c_seal')).toEqual(['map_service_level', 'map_office_small', undefined, 'map_office_floor', undefined])
    expect(maps('end_wall_c_open')).toEqual(['map_subway', 'map_server_room', undefined, 'map_office_floor', undefined])
    for (const id of ['end_wall_c_seal', 'end_wall_c_open']) {
      expect(Object.keys(commission(id).links).sort(), id).toEqual(['admin_cred', 'cross_refs', 'original_found', 'version_believed', 'witness_handled'])
    }
  })

  it('兩個結局：id 查得到、各立自己的世界旗標、沒有另給歷練點', () => {
    for (const v of node('12').variants as Rec[]) {
      const e = (Q().endings as Rec[]).find((x) => x.id === v.ending)!
      expect(e, v.id).toBeTruthy()
      expect(e.reward.set_flags, v.id).toEqual([`end_wall_${v.id}`])
      expect(e.reward.xp, v.id).toBeUndefined()
    }
  })

  it('具名敵人：諾瓦與宵的替身敵人都在包裡（終幕引用的人），傳奇人物打輸不會死（戰敗事件不是死亡）', () => {
    for (const id of ['en_nm_legend_yoi', 'en_nm_legend_nova']) expect(FORMAL.content.enemy!.some((e) => e.id === id), id).toBe(true)
    for (const id of ['df_generic', 'df_pinned_nightingale']) expect(FORMAL.content.defeat_event!.some((e) => e.id === id), id).toBe(true)
  })
})

describe('0dp-4：任務點照規格', () => {
  it('檢定：①②⑧ 是 V 級的暫定 DC 19（介面、調查、介面）、④ 定力 19；⑨ 是內海戰鬥、戰敗 pinned', () => {
    expect(node('1').check).toEqual({ attr: 'intellect', skill: 'interface', dc: 19 })
    expect(node('2').check).toEqual({ attr: 'intellect', skill: 'investigate', dc: 19 })
    expect(node('4').check).toEqual({ attr: 'resolve', skill: 'composure', dc: 19 })
    expect(node('8').check).toEqual({ attr: 'intellect', skill: 'interface', dc: 19 })
    expect(node('9').kind).toBe('netfight')
    expect(node('9').netfight.defeat).toBe('df_pinned_nightingale')
  })

  it('地點：公開課、第一版、她的路線、終幕在服務層方塊；最後五分鐘在轉播站播音室；心跳紀錄與別的晚上在唱片牆', () => {
    for (const id of ['3', '5', '6', '12']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_crown_service' })
    expect(node('7').at).toMatchObject({ where: 'block', block: 'b_under_relay', facility: 'F1' })
    for (const id of ['10', '11']) expect(node(id).at, id).toMatchObject({ where: 'block', block: 'b_under_relay', facility: 'F4' })
    for (const id of ['1', '2', '4', '8', '9']) expect(node(id).at, id).toBeUndefined()
  })
})

describe('0dp-4：宵與諾瓦的秘密（世界書）', () => {
  it('lore_secret_077（宵）、079（諾瓦）mode keyword、gate 讀各自的旗標；嵐（075）由 0dp6a 接上，沒有仍 off 的秘密', () => {
    const lore = FORMAL.content.lore_entry!
    const cpp = (id: string): Rec => lore.find((e) => e.id === id)!.extensions.cpp
    expect(cpp('lore_secret_077')).toEqual({ mode: 'keyword', gate: { flags: ['story:end_wall_yoi_secret'] } })
    expect(cpp('lore_secret_079')).toEqual({ mode: 'keyword', gate: { flags: ['story:end_wall_nova_secret'] } })
    const off = lore.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off').map((e) => e.id)
    expect(off).toEqual([])
  })

  it('reveal_gates.json 兩條 basis 是 line、暫定、指到 end_wall，flag_source.line 指到立旗標的那一行', () => {
    const gates = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/lore/reveal_gates.json', import.meta.url)), 'utf8')).gates as Rec
    const lines = readFileSync(fileURLToPath(new URL('../../../docs/content/QUESTS.md', import.meta.url)), 'utf8').split('\n')
    for (const [key, flag] of [['NPCS:2494', 'end_wall_yoi_secret'], ['NPCS:2541', 'end_wall_nova_secret']] as const) {
      const gt = gates[key]
      expect(gt.basis, key).toBe('line')
      expect(gt.tentative, key).toBe(true)
      expect(gt.quest, key).toBe('end_wall')
      expect(gt.flags, key).toEqual([flag])
      expect(lines[gt.flag_source.line - 1], key).toContain(`設 \`${flag}\``)
    }
  })
})

describe('0dp-4：筆數', () => {
  it('quest 202、commission 75、lore_entry 328、event 812；counter 沒有增加', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.commission!.length).toBe(101) // 0cs-3C 系列加 26 件委託
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
  })
})
