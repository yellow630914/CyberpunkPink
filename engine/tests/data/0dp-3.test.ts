// 0dp-3：九號塔線（oth_tower9）、何伯的秘密（dev/work/0dp-3.md；不變式（待編號）寫在那一張工單第 4 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「九號塔」；舊附錄 12.7 節（git show 9c83042b^:docs/world/STORY_QUESTS.md 第 285～526 行）；SITES 2.1、LAYOUTS 第 7 節；NPCS 何伯、三毛、佐伯遙；dev/work/0dp.md B1。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const Q = (): Rec => FORMAL.content.quest!.find((q) => q.id === 'oth_tower9')!
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const ev = (id: string): Rec => FORMAL.content.event!.find((e) => e.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

const ENTRY_FLAGS = ['site:t9:nora_guide', 'site:t9:hebo_map']
const ENDINGS = ['end_hold', 'end_off', 'end_open']
const ENDING_FLAGS = ['oth_tower9_end_hold', 'oth_tower9_end_off', 'oth_tower9_end_open']
const HEBO_FLAG = 'oth_tower9_hebo_secret'

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

/** 這條線每個地方立的旗標（任務點的結果與選項）。 */
function flagsSet(): Set<string> {
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (Array.isArray(v.set_flags)) for (const f of v.set_flags) out.add(String(f))
    Object.values(v).forEach(walk)
  }
  walk(Q().nodes)
  return out
}
/** 這條線讀的旗標：開頭、任務點與選項的 requires（flags、flag.key、any 裡的 flag），加上 text_if 讀的。 */
function flagsRead(opts: { startToo?: boolean } = {}): Set<string> {
  const out = new Set<string>()
  const cond = (c: unknown): void => {
    if (Array.isArray(c)) return c.forEach(cond)
    if (!isRec(c)) return
    if (Array.isArray(c.flags)) for (const f of c.flags) out.add(String(f))
    if (c.kind === 'flag' && typeof c.key === 'string') out.add(c.key)
    if (isRec(c.flag) && typeof c.flag.key === 'string') out.add(c.flag.key)
    Object.values(c).forEach(cond)
  }
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (isRec(v.requires)) cond(v.requires)
    if (Array.isArray(v.text_if)) for (const t of v.text_if) cond(t.requires)
    Object.values(v).forEach(walk)
  }
  walk(Q().nodes)
  if (opts.startToo) cond(Q().start.requires)
  return out
}
/** 事件選項寫成立的旗標。 */
function eventFlags(id: string): Set<string> {
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (v.kind === 'flag' && typeof v.key === 'string' && v.value !== false) out.add(v.key)
    Object.values(v).forEach(walk)
  }
  walk(ev(id).options)
  return out
}
/** 每個任務點「走完會立的旗標」：story／check 的 success、choice 的每個選項。 */
function givesOf(n: Rec): string[][] {
  const take = (r: Rec | undefined): string[] => (isRec(r) && Array.isArray(r.set_flags) ? r.set_flags.map(String) : [])
  if (Array.isArray(n.options)) return (n.options as Rec[]).map((o) => take(o.success))
  return [take(n.success)]
}
const needOf = (n: Rec): string[] => (isRec(n.requires) && Array.isArray(n.requires.flags) ? n.requires.flags.map(String) : [])

/** 從一個入口旗標出發，哪些旗標會立起（排除某個任務點時可以看它擋住什麼）。 */
function reach(skip?: string): Set<string> {
  const known = new Set<string>(['site:t9:nora_guide'])
  for (let again = true; again; ) {
    again = false
    for (const n of Q().nodes as Rec[]) {
      if (n.id === skip) continue
      if (!needOf(n).every((f) => known.has(f) || f === 'fx_lian_bought_t9')) continue
      for (const opt of givesOf(n)) for (const f of opt) if (!known.has(f)) (known.add(f), (again = true))
    }
  }
  return known
}

describe('0dp-3：九號塔線進包', () => {
  it('oth_tower9 在包裡、line 是 other、十一點、每點有正文、沒有標籤', () => {
    const q = Q()
    expect(q).toBeTruthy()
    expect(q.line).toBe('other')
    expect(q.nodes).toHaveLength(11)
    expect(q.nodes.every((n: Rec) => typeof n.text === 'string' && n.text.length > 40)).toBe(true)
    expect(q.tags).toBeUndefined()
  })

  it('開頭是 auto，讀兩個入口旗標任一個（flag.key，不是 flags 前綴）', () => {
    const s = Q().start
    expect(s.kind).toBe('auto')
    expect(s.requires).toEqual({
      all: [{ kind: 'any', of: ENTRY_FLAGS.map((key) => ({ kind: 'flag', key })) }],
    })
    expect(JSON.stringify(Q())).not.toContain('story:site')
  })

  it('兩個入口旗標各有 0dp-0 的一件事件寫它', () => {
    expect(eventFlags('ev_st_hive_roof_delivery').has('site:t9:nora_guide')).toBe(true)
    expect(eventFlags('ev_st_hive_hebo_cabinet').has('site:t9:hebo_map')).toBe(true)
  })

  it('立刻跑：兩個入口旗標都沒有時開頭不成立，立任一個就成立', () => {
    const ctx = (): never => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc ?? '' }) as never
    const cond = { kind: 'all', of: Q().start.requires.all } as never
    expect(g.k.conditions.test(cond, ctx())).toBe(false)
    const effects = (ev('ev_st_hive_hebo_cabinet').options as Rec[])[0]!.outcomes.any
    const r = g.k.effects.resolve(effects, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(r.errors).toEqual([])
    g.commit({ kind: 'action', action: 'test.0dp-3', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試' } } as never)
    expect(g.state.flags['site:t9:hebo_map']).toBe(true)
    expect(g.state.flags['site:t9:nora_guide']).toBeUndefined()
    expect(g.k.conditions.test(cond, ctx()), '只有何伯的圖也開').toBe(true)
  })

  it('旗標：讀的都有人寫（本線、事件、阿蓮線）；立的有人讀（含 text_if）或是結局；沒有舊附錄的 t9_ 旗標', () => {
    const set = flagsSet()
    const read = flagsRead()
    for (const f of read) {
      if (f === 'fx_lian_bought_t9') continue
      expect(set.has(f), `讀 ${f} 沒有人寫`).toBe(true)
    }
    for (const f of set) {
      if (ENDING_FLAGS.includes(f)) continue
      expect(read.has(f), `立 ${f} 沒有人讀、也不是結局`).toBe(true)
    }
    for (const f of [...set, ...read]) expect(f).not.toMatch(/^t9_|^story:/)
    for (const f of set) expect(f.startsWith('oth_tower9_'), f).toBe(true)
    expect(JSON.stringify(Q())).not.toMatch(/\bt9_(elevator|first_debt|delivery|records|relay|inside)\b/)
  })

  it('讀的旗標在任務索引裡都有寫入者（0iq 的規則）；阿蓮線寫 fx_lian_bought_t9', () => {
    for (const f of flagsRead()) expect(idx.writers.has(f), `讀 ${f}`).toBe(true)
    expect(idx.writers.has('fx_lian_bought_t9')).toBe(true)
  })

  it('載入檢查：這條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => p.includes('oth_tower9'))).toEqual([])
  })
})

describe('0dp-3：任務點的位置與檢定照規格', () => {
  it('地點：遙在四號塔、封鎖線在東側、五層在九號塔 2～6F、中繼在機電層 B3、何伯在四號塔、結局在天井市場', () => {
    expect(node('1').at).toEqual({ where: 'block', block: 'b_hive_tower4', facility: 'F6' })
    expect(node('2').at).toEqual({ where: 'block', block: 'b_hive_east', facility: 'F10' })
    expect(['3', '4', '5', '6', '7'].map((id) => node(id).at)).toEqual([2, 3, 4, 5, 6].map((floor) => ({ where: 'site', site: 'st_tower9', floor })))
    expect(node('8').at).toEqual({ where: 'block', block: 'b_hive_tower4', facility: 'F2' })
    expect(node('9').at).toEqual({ where: 'site', site: 'st_mech_layer', floor: 3 })
    expect(node('10').at).toEqual({ where: 'site', site: 'st_tower9', floor: 6 })
    expect(node('11').at).toEqual({ where: 'block', block: 'b_hive_atrium', facility: 'F1' })
    const tower = FORMAL.content.site!.find((s) => s.id === 'st_tower9')!
    expect((tower.floors as Rec[]).length).toBeGreaterThanOrEqual(1)
  })

  it('檢定：遙交涉 10、封鎖線調查 13、3F 醫療 13、5F 介面 16、6F 同步 16（失敗感載 +10）、中繼機械 16、唱一晚同步 13', () => {
    const c = (id: string): Rec => node(id).check
    expect(c('1')).toMatchObject({ skill: 'negotiate', dc: 10 })
    expect(c('2')).toMatchObject({ skill: 'investigate', dc: 13 })
    expect(c('4')).toMatchObject({ skill: 'medicine', dc: 13 })
    expect(c('6')).toMatchObject({ skill: 'interface', dc: 16 })
    expect(c('7')).toMatchObject({ skill: 'sync', dc: 16 })
    expect(node('7').fail.effects).toContainEqual({ kind: 'load', amount: 10 })
    expect(c('9')).toMatchObject({ skill: 'mechanics', dc: 16 })
    expect(c('10')).toMatchObject({ skill: 'sync', dc: 13 })
    expect(node('3').kind).toBe('story')
    expect(node('5').kind).toBe('story')
    expect(node('8').kind).toBe('story')
  })

  it('一起唱一晚（舊附錄結局 D）只在沉溺 100 以上開、是選做：⑪ 不讀它的旗標當條件，只在正文分支讀', () => {
    expect(node('10').requires.immersion).toEqual({ min: 100 })
    expect(node('10').success.set_flags).toEqual(['oth_tower9_sang'])
    expect(needOf(node('11'))).not.toContain('oth_tower9_sang')
    expect(node('11').text_if).toEqual([{ requires: { flags: ['oth_tower9_sang'] }, text: expect.stringContaining('阿蓮') }])
  })

  it('沒有戰鬥、沒有成人場景、沒有計數器、沒有血腥與懷孕的字眼', () => {
    const s = JSON.stringify(Q())
    expect(Q().nodes.some((n: Rec) => n.kind === 'combat' || n.kind === 'netfight')).toBe(false)
    expect(s).not.toContain('adult_scene')
    expect(s).not.toContain('"counters"')
    expect(s).not.toMatch(/血腥|懷孕|懷了/)
  })
})

describe('0dp-3：結局', () => {
  it('結局恰好三個，各由 ⑪ 的一個選項走到；舊附錄的結局 D 不是結局', () => {
    const q = Q()
    expect(q.endings.map((e: Rec) => e.id).sort()).toEqual(ENDINGS)
    const opts = node('11').options as Rec[]
    expect(opts).toHaveLength(3)
    expect(opts.map((o) => o.success.complete).sort()).toEqual(ENDINGS)
    expect(opts.map((o) => o.success.set_flags[0]).sort()).toEqual(ENDING_FLAGS)
    // 結局之外沒有別的點寫 complete
    const done = JSON.stringify(q.nodes.filter((n: Rec) => n.id !== '11'))
    expect(done).not.toContain('"complete"')
  })

  it('蜂巢自己守要先有 fx_lian_bought_t9（阿蓮線買回九號塔）；另外兩個沒有額外條件', () => {
    const opts = node('11').options as Rec[]
    const by = (flag: string): Rec => opts.find((o) => o.success.set_flags[0] === flag)!
    expect(by('oth_tower9_end_hold').requires).toEqual({ flags: ['fx_lian_bought_t9'] })
    expect(by('oth_tower9_end_open').requires).toBeUndefined()
    expect(by('oth_tower9_end_off').requires).toBeUndefined()
  })

  it('報酬：每個結局歷練點 60（其他的線的大）、不改任何計數器；關燈的鄰里是 −5', () => {
    for (const e of Q().endings as Rec[]) {
      expect(e.reward.xp, e.id).toBe(60)
      expect(JSON.stringify(e.reward), e.id).not.toContain('counter')
    }
    const get = (id: string): Rec => (Q().endings as Rec[]).find((e) => e.id === id)!
    expect(get('end_open').reward.effects).toEqual([{ kind: 'neighborhood', amount: 3 }, { kind: 'hostility', key: 'hizakura', amount: 5 }])
    expect(get('end_off').reward.effects).toEqual([{ kind: 'neighborhood', amount: -5 }, { kind: 'favor', key: 'hizakura', amount: 3 }])
    expect(get('end_hold').reward.effects).toEqual([{ kind: 'neighborhood', amount: 3 }, { kind: 'favor', key: 'nora', amount: 3 }])
  })
})

describe('0dp-3：路線可達', () => {
  it('只靠一個入口旗標，十一點的旗標都立得起來（何伯的圖與野良帶路任一個都行；⑪ 除了「自己守」）', () => {
    const known = reach()
    for (const f of flagsSet()) {
      if (f === 'oth_tower9_end_hold') continue // 要阿蓮線的旗標
      expect(known.has(f), f).toBe(true)
    }
    expect(known.has('oth_tower9_end_open')).toBe(true)
    expect(known.has('oth_tower9_end_off')).toBe(true)
  })

  it('每條走到結局的路都經過 ⑧（何伯的秘密）：拿掉 ⑧，中繼與三個結局都到不了', () => {
    const without = reach('8')
    expect(without.has(HEBO_FLAG)).toBe(false)
    expect(without.has('oth_tower9_relay')).toBe(false)
    for (const f of ENDING_FLAGS) expect(without.has(f), f).toBe(false)
    expect(needOf(node('9'))).toEqual([HEBO_FLAG])
    expect(needOf(node('11'))).toEqual(['oth_tower9_relay'])
  })

  it('⑧ 要五層的旗標都有、何伯親密度 30 以上，立 oth_tower9_hebo_secret、何伯親密度 +5', () => {
    const n = node('8')
    expect(needOf(n).sort()).toEqual(['oth_tower9_choir', 'oth_tower9_fake', 'oth_tower9_meal', 'oth_tower9_rooms', 'oth_tower9_sleepers'])
    expect(n.requires.affinity).toEqual({ npc_hebo: { min: 30 } })
    expect(n.success.set_flags).toEqual([HEBO_FLAG])
    expect(n.success.effects).toEqual([{ kind: 'affinity', key: 'npc_hebo', amount: 5 }])
  })
})

describe('0dp-3：何伯的秘密（世界書）', () => {
  it('何伯的揭露條目（lore_secret_009）mode keyword、gate 讀 story:oth_tower9_hebo_secret', () => {
    const e = FORMAL.content.lore_entry!.find((x) => x.id === 'lore_secret_009')!
    expect(e.name).toContain('何伯')
    expect(e.extensions.cpp.mode).toBe('keyword')
    expect(e.extensions.cpp.gate).toEqual({ flags: ['story:' + HEBO_FLAG] })
    expect(e.content).toContain('九號塔中繼')
  })

  it('沒有仍 off 的秘密（0dp-4 接上宵與諾瓦、0dp6a 接上嵐）', () => {
    const off = FORMAL.content.lore_entry!.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off')
    expect(off.map((e) => e.id).sort()).toEqual([])
    for (const e of off) expect(e.extensions.cpp.gate).toBeUndefined()
  })

  it('reveal_gates.json 的何伯那條 basis 是 line、暫定、指到這條線', () => {
    const gates = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/lore/reveal_gates.json', import.meta.url)), 'utf8')).gates as Rec
    expect(gates['NPCS:363']).toMatchObject({ flags: [HEBO_FLAG], basis: 'line', tentative: true, quest: 'oth_tower9' })
    expect(gates['NPCS:363'].flag_source.section).toContain('九號塔')
  })

  it('QUESTS 裡 flag_source.line 指到立旗標的那一行', () => {
    const gates = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/lore/reveal_gates.json', import.meta.url)), 'utf8')).gates as Rec
    const lines = readFileSync(fileURLToPath(new URL('../../../docs/content/QUESTS.md', import.meta.url)), 'utf8').split('\n')
    expect(lines[gates['NPCS:363'].flag_source.line - 1]).toContain(`設 \`${HEBO_FLAG}\``)
  })
})

describe('0dp-3：筆數', () => {
  it('quest 198（0dp-7 加了多莉的夾層、0dp-5 加了畢業、0dp-4 加了牆的另一邊、0dp-5b 加了那場爆炸）、lore_entry 328、event 812 不變', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；工單 0mc：收保護費拆成三區三件（V-C2 C2-028）加 2 件；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
  })
})
