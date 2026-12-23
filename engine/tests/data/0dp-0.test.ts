// 0dp-0：寫任務線之前補依賴（dev/work/0dp-0.md；不變式（待編號）寫在那一張工單第 3 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：NPCS 10.8（傳奇目擊）、SITES 2.1 與 LAYOUTS 第 7 節（九號塔入口旗標）、EVENTS_CITY 的 quest_hook 五件、dev/work/0dp.md 第 5、6 節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src/core'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildIndex, questProblems } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const ev = (id: string): Rec => FORMAL.content.event!.find((e) => e.id === id)!

/** 一件事件裡所有選項結果寫了（value 不是 false）的旗標。 */
function flagsWritten(e: Rec): Set<string> {
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (v.kind === 'flag' && typeof v.key === 'string' && v.value !== false && v.value !== null && v.value !== undefined) out.add(v.key)
    Object.values(v).forEach(walk)
  }
  walk(e.options)
  return out
}
/** 全包的事件：旗標 → 哪些事件寫它。 */
function eventWriters(): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const e of FORMAL.content.event!) for (const f of flagsWritten(e)) m.set(f, [...(m.get(f) ?? []), String(e.id)])
  return m
}

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

// ---- ② 傳奇目擊 ----

/** NPCS 10.8 表格逐列對到的事件（表格 12 列；雷鳥沒有列）。 */
const SIGHTINGS: Array<{ id: string; scope: string; name: string; met: boolean }> = [
  { id: 'ev_st_lg_arashi_graveyard', scope: 'street', name: 'arashi', met: false },
  { id: 'ev_st_lg_arashi_theater', scope: 'street', name: 'arashi', met: true },
  { id: 'ev_st_lg_hale_truckstop', scope: 'street', name: 'hale', met: true },
  { id: 'ev_st_lg_hale_uso', scope: 'street', name: 'hale', met: true },
  { id: 'nt_lg_yoi_lantern', scope: 'net', name: 'yoi', met: true },
  { id: 'nt_lg_yoi_roster', scope: 'net', name: 'yoi', met: false },
  { id: 'ev_st_lg_akatobi_crater', scope: 'street', name: 'akatobi', met: false },
  { id: 'ev_st_lg_akatobi_bar', scope: 'street', name: 'akatobi', met: true },
  { id: 'ev_st_lg_nova_relay', scope: 'street', name: 'nova', met: false },
  { id: 'cm_net_lg_nova_bird', scope: 'commission', name: 'nova', met: false },
  { id: 'ev_st_lg_carmen_eaves', scope: 'street', name: 'carmen', met: false },
  { id: 'ev_st_lg_carmen_barefoot', scope: 'street', name: 'carmen', met: true },
]

describe('0dp-0 ② 傳奇的目擊事件（NPCS 10.8）', () => {
  it('表格十二列各一件事件，在對的範圍；包裡沒有多的 lg 目擊事件', () => {
    for (const s of SIGHTINGS) {
      expect(ev(s.id), s.id).toBeDefined()
      expect(ev(s.id).scope, s.id).toBe(s.scope)
      expect(ev(s.id).category, s.id).toBe('rumor')
    }
    const lgIds = FORMAL.content.event!.map((e) => String(e.id)).filter((id) => /^(ev_st_lg_|nt_lg_|cm_net_lg_)/.test(id)).sort()
    expect(lgIds).toEqual(SIGHTINGS.map((s) => s.id).sort())
  })

  it('每件都立 story:lg_<名字>_seen；有說話選項的另立 _met；旗標只有這兩種，沒有戰鬥', () => {
    for (const s of SIGHTINGS) {
      const flags = flagsWritten(ev(s.id))
      expect(flags.has(`story:lg_${s.name}_seen`), `${s.id} seen`).toBe(true)
      expect(flags.has(`story:lg_${s.name}_met`), `${s.id} met`).toBe(s.met)
      for (const f of flags) expect(f, s.id).toMatch(new RegExp(`^story:lg_${s.name}_(seen|met)$`))
      expect(JSON.stringify(ev(s.id).options), `${s.id} 不能有戰鬥`).not.toMatch(/"kind":"fight"/)
      // met 一定和 seen 在同一個選項裡（說上話的前提是看到了本人）
      for (const o of ev(s.id).options as Rec[]) {
        const f = flagsWritten({ options: [o] })
        if (f.has(`story:lg_${s.name}_met`)) expect(f.has(`story:lg_${s.name}_seen`), `${s.id}/${o.id}`).toBe(true)
      }
    }
  })

  it('旗標有人寫（任務索引的寫入者看得到）：五位有 _met，諾瓦的 _met 在 0dp-4 由 end_wall ⑦ 補上寫入者', () => {
    for (const n of ['arashi', 'hale', 'yoi', 'akatobi', 'nova', 'carmen']) expect(idx.writers.has(`lg_${n}_seen`), `lg_${n}_seen`).toBe(true)
    for (const n of ['arashi', 'hale', 'yoi', 'akatobi', 'carmen']) expect(idx.writers.has(`lg_${n}_met`), `lg_${n}_met`).toBe(true)
    expect(idx.writers.has('lg_nova_met')).toBe(true)   // 0dp-4：end_wall ⑦「最後五分鐘」
  })

  it('照表格寫的條件：一成的機會取權重 1、每月一次 30 天、每週一次 7 天、地點與時段', () => {
    expect(ev('cm_net_lg_nova_bird').weight).toBe(1)
    expect(ev('cm_net_lg_nova_bird').requires).toEqual({ kind: 'trace', min: 60 })
    expect(ev('ev_st_lg_carmen_barefoot').weight).toBe(1)
    expect(ev('ev_st_lg_arashi_graveyard').repeat_days).toBe(30)
    expect(ev('nt_lg_yoi_roster').repeat_days).toBe(7)
    expect(ev('ev_st_lg_arashi_graveyard').where).toEqual({ block: 'b_rustbelt_mech_graveyard' })
    expect(ev('ev_st_lg_arashi_theater').requires).toEqual({ kind: 'time', weekday: [6], segment: ['prime'] })
    expect(ev('ev_st_lg_hale_truckstop').where).toEqual({ block: 'b_rustbelt_east_gate' })
    expect(ev('ev_st_lg_akatobi_crater').where).toEqual({ block: 'b_oldport_crater_bay' })
    expect(ev('ev_st_lg_nova_relay').where).toEqual({ block: 'b_under_relay' })
  })

  it('諾瓦的鳥：兩個選項都把追蹤度 −10', () => {
    for (const o of ev('cm_net_lg_nova_bird').options as Rec[]) expect(o.outcomes.any, o.id).toContainEqual({ kind: 'trace', amount: -10 })
  })

  it('世界書條目數不變（328）、任務數 199（0dp-2 加了五條小線、0dp-3 加了九號塔、0dp-7 加了多莉的夾層、0dp-5 加了畢業、0dp-4 加了牆的另一邊、0dp-5b 加了那場爆炸、0dp-6c 加了母帶）', () => {
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.quest!.length).toBe(202)
  })
})

// ---- ① 九號塔入口旗標 ----

describe('0dp-0 ① 九號塔入口旗標有寫入者', () => {
  it('st_tower9 每個入口 requires 讀的旗標都有事件寫它', () => {
    const site = FORMAL.content.site!.find((s) => s.id === 'st_tower9')!
    const writers = eventWriters()
    const read: string[] = []
    for (const e of site.entries as Rec[]) if (isRec(e.requires) && e.requires.kind === 'flag') read.push(e.requires.key)
    expect(read.sort()).toEqual(['site:t9:hebo_map', 'site:t9:nora_guide'])
    for (const f of read) expect(writers.get(f)?.length, f).toBe(1)
  })

  it('何伯的圖：何伯在場、親密度 30 以上、還沒拿到才發；野良帶路：野良好感 20 或小麥在隊、深夜、還沒被帶過', () => {
    const hebo = ev('ev_st_hive_hebo_cabinet')
    expect(hebo.where).toEqual({ block: 'b_hive_tower4', marker: 'F2' }) // 工單 0mc（V-C1 C1-100）：走進樓長室才出
    expect(hebo.requires.of).toEqual(
      expect.arrayContaining([
        { kind: 'npc_here', npc: 'npc_hebo' },
        { kind: 'affinity', key: 'npc_hebo', min: 30 },
        { kind: 'not', of: { kind: 'flag', key: 'site:t9:hebo_map' } },
      ]),
    )
    expect([...flagsWritten(hebo)]).toEqual(['site:t9:hebo_map'])
    const nora = ev('ev_st_hive_roof_delivery')
    expect(nora.where).toEqual({ block: 'b_hive_rooftop' })
    expect(nora.repeat_days).toBe(7)
    expect(nora.requires.of).toEqual(
      expect.arrayContaining([
        { kind: 'any', of: [{ kind: 'favor', key: 'nora', min: 20 }, { kind: 'in_party', who: 'npc_xiaomai' }] },
        { kind: 'time', segment: ['late'] },
        { kind: 'not', of: { kind: 'flag', key: 'site:t9:nora_guide' } },
      ]),
    )
    expect([...flagsWritten(nora)]).toEqual(['site:t9:nora_guide'])
  })

  it('實際跑：立起旗標之後九號塔的兩個入口條件成立', () => {
    const game = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
    const site = FORMAL.content.site!.find((s) => s.id === 'st_tower9')!
    const ctx = (): never => ({ state: game.state, stats: game.k.stats, timeRules: game.k.timeRules, actor: game.state.pc ?? '' }) as never
    for (const [flag, entry] of [['site:t9:nora_guide', 'roof'], ['site:t9:hebo_map', 'underground']] as const) {
      const cond = (site.entries as Rec[]).find((e) => e.id === entry)!.requires
      expect(game.k.conditions.test(cond, ctx()), `${entry} 一開始進不去`).toBe(false)
      const evId = flag.endsWith('nora_guide') ? 'ev_st_hive_roof_delivery' : 'ev_st_hive_hebo_cabinet'
      const effects = (ev(evId).options as Rec[])[0]!.outcomes.any
      const r = game.k.effects.resolve(effects, { state: game.state, stats: game.k.stats, rules: game.state.rules, source: 'builtin' } as never)
      expect(r.errors).toEqual([])
      game.commit({ kind: 'action', action: 'test.0dp-0', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試' } } as never)
      expect(game.state.flags[flag], flag).toBe(true)
      expect(game.k.conditions.test(cond, ctx()), `${entry} 立旗標之後`).toBe(true)
    }
  })
})

// ---- ③ quest_hook:* ----

const HOOKS: Array<[string, string]> = [
  ['quest_hook:hoko_unload_before', 'si_hoko_message'],
  ['quest_hook:eden_before_auction', 'si_eden_catalog'],
  ['quest_hook:eden_rescue_contractee', 'si_eden_buy_me'],
  ['quest_hook:nectar_tank_person', 'si_nectar_tank'],
  ['quest_hook:nectar_ward', 'si_nectar_ward'],
]

describe('0dp-0 ③ quest_hook:* 旗標任務可以直接讀', () => {
  it('五個旗標各有事件寫它（不帶 story:，值 true）', () => {
    const writers = eventWriters()
    for (const [f] of HOOKS) expect(writers.get(f)?.length, f).toBe(1)
  })

  it('任務線讀 quest_hook:*：載入檢查不算「讀了沒人寫」、也不算前綴錯；0iq 的前綴檢查（只看 story: 與不帶冒號的名字）碰不到它', () => {
    const probe: Rec = {
      id: 'oth_zzprobe',
      title: '探針',
      summary: '探針',
      line: 'other',
      start: { kind: 'auto', requires: { flag: { key: HOOKS[0]![0] } } },
      nodes: [{ id: '1', title: '一', kind: 'choice', text: '一', options: [{ label: '好', success: { complete: 'done' } }, { label: '不好', success: { complete: 'done' } }] }],
      endings: [{ id: 'done', title: '完', reward: { text: '無' } }],
    }
    const withProbe = buildIndex(g.k, probe)
    const c = withProbe.compiled.get('oth_zzprobe')!
    expect(c.problems).toEqual([])
    expect([...c.readFlags]).not.toContain(HOOKS[0]![0])
    expect([...c.readFlags].filter((f) => f.includes('quest_hook'))).toEqual([])
    expect(questProblems(g.k, probe, 'ready', withProbe).filter((p) => p.includes('quest_hook'))).toEqual([])
    // 0iq 檢查的「不帶前綴」判斷是名字裡沒有「:」：quest_hook:* 有冒號，不會被當成要補 story: 的名字
    expect(HOOKS.every(([f]) => f.includes(':') && !f.startsWith('story:'))).toBe(true)
  })

  it('現在包裡沒有任何任務線讀 quest_hook:*（D1～D5 還沒寫）；之後讀的人要在這裡被事件寫入者對上', () => {
    const writers = eventWriters()
    const reads: string[] = []
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(walk)
      if (!isRec(v)) return
      if (v.kind === 'flag' && typeof v.key === 'string' && v.key.startsWith('quest_hook:') && v.value === undefined) reads.push(v.key)
      if (isRec(v.flag) && typeof v.flag.key === 'string' && v.flag.key.startsWith('quest_hook:')) reads.push(v.flag.key)
      Object.values(v).forEach(walk)
    }
    FORMAL.content.quest!.forEach(walk)
    for (const f of reads) expect(writers.has(f), `${f} 任務讀了沒有事件寫`).toBe(true)
  })
})
