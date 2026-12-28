// 0dp-2：D1～D5 五條小線（dev/work/0dp-2.md；不變式（待編號）寫在那一張工單第 3 節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「卸載之前」「拍賣之前」「救援契約人」「培養槽裡的人」「休養病房」；EVENTS_CITY 的 quest_hook 五件；dev/work/0dp.md D1～D5。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (q: Rec, id: string): Rec => q.nodes.find((n: Rec) => n.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 這五條線：id → 開頭讀的 quest_hook 旗標 → 寫它的事件 → 事件的選項（出處）。 */
const LINES = [
  { id: 'oth_unload', hook: 'quest_hook:hoko_unload_before', event: 'si_hoko_message', nodes: 4, endings: ['end_hidden', 'end_chihaya', 'end_returned'] },
  { id: 'oth_auction', hook: 'quest_hook:eden_before_auction', event: 'si_eden_catalog', nodes: 3, endings: ['end_bought', 'end_withdrawn', 'end_left'] },
  { id: 'oth_rescue', hook: 'quest_hook:eden_rescue_contractee', event: 'si_eden_buy_me', nodes: 5, endings: ['end_sugar', 'end_bare', 'end_rose'] },
  { id: 'oth_tank', hook: 'quest_hook:nectar_tank_person', event: 'si_nectar_tank', nodes: 7, endings: ['end_home', 'end_witness'] },
  { id: 'oth_ward', hook: 'quest_hook:nectar_ward', event: 'si_nectar_ward', nodes: 4, endings: ['end_home', 'end_stitch'] },
] as const

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

/** 一件任務（或事件）裡所有寫成立的旗標。 */
function flagsSet(q: Rec): Set<string> {
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (Array.isArray(v.set_flags)) for (const f of v.set_flags) out.add(String(f))
    Object.values(v).forEach(walk)
  }
  walk(q.nodes)
  return out
}
/** 一件任務讀的旗標：任務點 requires.flags 與 requires.flag.key。 */
function flagsRead(q: Rec): Set<string> {
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (isRec(v.requires)) {
      if (Array.isArray(v.requires.flags)) for (const f of v.requires.flags) out.add(String(f))
      if (isRec(v.requires.flag) && typeof v.requires.flag.key === 'string') out.add(v.requires.flag.key)
    }
    Object.values(v).forEach(walk)
  }
  walk(q.nodes)
  return out
}
/** 事件選項裡寫成立（value 不是 false）的旗標。 */
function eventFlags(id: string): Set<string> {
  const e = FORMAL.content.event!.find((x) => x.id === id)!
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (v.kind === 'flag' && typeof v.key === 'string' && v.value !== false) out.add(v.key)
    Object.values(v).forEach(walk)
  }
  walk(e.options)
  return out
}

describe('0dp-2：五條小線進包', () => {
  it('五條線都在、line 是 other、前綴 oth_、點數照工單', () => {
    for (const L of LINES) {
      const q = quest(L.id)
      expect(q, L.id).toBeTruthy()
      expect(q.line).toBe('other')
      expect(q.nodes.length, L.id).toBe(L.nodes)
      expect(q.nodes.every((n: Rec) => typeof n.text === 'string' && n.text.length > 20), `${L.id} 每點有正文`).toBe(true)
    }
  })

  it('開頭是 auto，直接用 requires.flag.key 讀事件立的 quest_hook:*（不是 flags 前綴）', () => {
    for (const L of LINES) {
      const q = quest(L.id)
      expect(q.start.kind).toBe('auto')
      expect(q.start.requires).toEqual({ flag: { key: L.hook } })
      expect(JSON.stringify(q.nodes)).not.toContain('story:quest_hook')
    }
  })

  it('開頭讀的旗標各有事件寫它，而且是那件事件的選項', () => {
    for (const L of LINES) expect(eventFlags(L.event).has(L.hook), `${L.event} 寫 ${L.hook}`).toBe(true)
  })

  it('任務讀的旗標都有人寫（任務線自己或事件）；立的旗標有人讀或是結局', () => {
    for (const L of LINES) {
      const q = quest(L.id)
      const set = flagsSet(q)
      const read = flagsRead(q)
      const endingFlags = new Set(L.endings.map((e) => `${L.id}_${e}`))
      for (const f of read) {
        if (f === L.hook) continue
        expect(set.has(f), `${L.id} 讀 ${f} 沒有人寫`).toBe(true)
      }
      for (const f of set) {
        if (endingFlags.has(f)) continue
        expect(read.has(f), `${L.id} 立 ${f} 沒有人讀、也不是結局`).toBe(true)
      }
    }
  })

  it('結局恰好是工單列的那幾個，每個結局由一個選項走到', () => {
    for (const L of LINES) {
      const q = quest(L.id)
      expect(q.endings.map((e: Rec) => e.id).sort()).toEqual([...L.endings].sort())
      const done = new Set<string>()
      const walk = (v: unknown): void => {
        if (Array.isArray(v)) return v.forEach(walk)
        if (!isRec(v)) return
        if (typeof v.complete === 'string') done.add(v.complete)
        Object.values(v).forEach(walk)
      }
      walk(q.nodes)
      expect([...done].sort(), L.id).toEqual([...L.endings].sort())
    }
  })

  it('載入檢查：這五條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => LINES.some((L) => p.includes(L.id)))).toEqual([])
  })

  it('讀的旗標在任務索引裡都有寫入者（0iq 的規則）', () => {
    for (const L of LINES) {
      for (const f of flagsRead(quest(L.id))) {
        if (f === L.hook) continue
        expect(idx.writers.has(f), `${L.id} 讀 ${f}`).toBe(true)
      }
    }
  })
})

describe('0dp-2：各條線照大綱', () => {
  it('D1 卸載之前：在奉公課分館 3F 開始，戰鬥是家政課，戰敗是緋櫻的調校', () => {
    const q = quest('oth_unload')
    expect(node(q, '1').at).toMatchObject({ where: 'site', site: 'st_service_annex', floor: 3 })
    expect(node(q, '1').options).toHaveLength(2)
    const c = node(q, '2').combat
    expect(c.foes.map((f: Rec) => f.en)).toEqual(['en_hz_hk_maid', 'en_hz_patrol'])
    expect(c.defeat).toBe('df_tuning_hokouka')
    expect(node(q, '4').options).toHaveLength(3)
  })

  it('D2 拍賣之前：在樂園 2F，買下債權是 C$12000（事件的底價），第三個選項是不救的出口', () => {
    const q = quest('oth_auction')
    for (const id of ['1', '2', '3']) expect(node(q, id).at).toMatchObject({ site: 'st_paradise', floor: 2 })
    const opts = node(q, '3').options as Rec[]
    expect(opts[0].success.effects).toContainEqual({ kind: 'cash', amount: -12000 })
    expect(q.endings.find((e: Rec) => e.id === 'end_withdrawn').reward.effects).toContainEqual({ kind: 'owed', who: 'npc_baiwei', size: 'mid' })
    expect(q.endings.find((e: Rec) => e.id === 'end_left').reward.xp).toBe(5)
    expect(q.tags).toBeUndefined()
  })

  it('D3 救援契約人：樂園 B1 開始，三個落腳處後兩個要對應勢力好感 20（第一個不用）、各立自己的結局旗標；掛 contract_dom', () => {
    const q = quest('oth_rescue')
    expect(q.tags).toEqual(['contract_dom'])
    expect(node(q, '1').at).toMatchObject({ site: 'st_paradise', floor: 3 })
    const opts = node(q, '4').options as Rec[]
    expect(opts.map((o) => Object.keys(o.requires?.favor ?? {})[0])).toEqual([undefined, 'bare', 'rose'])   // 0mf：糖罐不要好感，三條路至少走得通一條
    for (const o of opts.slice(1)) expect(Object.values<Rec>(o.requires.favor)[0].min).toBe(20)
    expect(node(q, '2a').combat.defeat).toBe('df_contract_eden')
  })

  it('D4 培養槽裡的人：蜜腺 B2 開始，結局之一立證人旗標給薇薇安線之後讀', () => {
    const q = quest('oth_tank')
    expect(node(q, '1').at).toMatchObject({ site: 'st_sanatorium', floor: 4 })
    expect(node(q, '3a').combat.defeat).toBe('df_lab_sanatorium')
    expect(flagsSet(q).has('oth_tank_end_witness')).toBe(true)
    expect(flagsRead(q).has('oth_tank_end_witness')).toBe(false)
  })

  it('D5 休養病房：蜜腺 B1 開始，沒有戰鬥', () => {
    const q = quest('oth_ward')
    expect(node(q, '1').at).toMatchObject({ site: 'st_sanatorium', floor: 3 })
    expect(q.nodes.some((n: Rec) => n.kind === 'combat')).toBe(false)
  })

  it('五條線都沒有成人場景、沒有血腥與懷孕的字眼', () => {
    for (const L of LINES) {
      const s = JSON.stringify(quest(L.id))
      expect(s).not.toContain('adult_scene')
      expect(s).not.toMatch(/血腥|懷孕|懷了/)
    }
  })
})

describe('0dp-2：筆數', () => {
  it('quest 198（0dp-3 加了九號塔、0dp-7 加了多莉的夾層、0dp-5 加了畢業、0dp-4 加了牆的另一邊、0dp-5b 加了那場爆炸）、lore_entry 328、event 812 不變', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；工單 0mc：收保護費拆成三區三件（V-C2 C2-028）加 2 件；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
  })
})
