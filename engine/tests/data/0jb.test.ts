// 0jb：五件資料／文件小修（dev/work/0jb.md；不變式 3617～3621寫在那一張工單第四節）。使用者 2026-12-16 逐項定案，見 docs/log/DECISIONS.md 最後一條 ④～⑧。
// 讀正式包（engine/packs/base/pack.json）與設計書原文；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md（畢業、野良、夜鶯系統）；docs/world/NPCS.md 各人的鉤子；SITES 5.2、LAYOUTS 第 24 節；dev/work/0dp-3.md 第二節第 5 點；dev/work/0iq-c.md 第四節 3；dev/work/0dp.md D6。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const GATES = JSON.parse(read('../../../tools/import/lore/reveal_gates.json')) as { gates: Record<string, Rec> }
const QUESTS_MD = read('../../../docs/content/QUESTS.md')
const NPCS_MD = read('../../../docs/world/NPCS.md')

const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, nid: string): Rec => quest(qid).nodes.find((n: Rec) => n.id === nid)!

let g: Game
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
})

describe('0jb 1：光與冬華的世界書秘密改掛畢業線', () => {
  const lore = (id: string): Rec => FORMAL.content.lore_entry!.find((e) => e.id === id)!
  it('lore_secret_039（光）讀 oth_graduation_echo，lore_secret_040（冬華）讀 oth_graduation_toka，不再讀一夜情旗標', () => {
    expect(lore('lore_secret_039').extensions.cpp.gate).toEqual({ flags: ['story:oth_graduation_echo'] })
    expect(lore('lore_secret_040').extensions.cpp.gate).toEqual({ flags: ['story:oth_graduation_toka'] })
    expect(lore('lore_secret_039').extensions.cpp.mode).toBe('keyword')
    expect(lore('lore_secret_040').extensions.cpp.mode).toBe('keyword')
  })

  it('reveal_gates：兩條都是 basis line、quest oth_graduation，flag_source 的行指到 QUESTS 裡立那個旗標的那一行', () => {
    const lines = QUESTS_MD.split('\n')
    const cases: [string, string][] = [['039', 'oth_graduation_echo'], ['040', 'oth_graduation_toka']]
    for (const [num, flag] of cases) {
      const key = Object.keys(GATES.gates).find((k) => GATES.gates[k].flags?.[0] === flag)!
      expect(key, `lore_secret_${num} 的條目`).toBeTruthy()
      const gate = GATES.gates[key]
      expect(gate.basis).toBe('line')
      expect(gate.quest).toBe('oth_graduation')
      expect(gate.flag_source.doc).toBe('docs/content/QUESTS.md')
      expect(gate.flag_source.section).toBe('畢業（`oth_graduation_`）')
      expect(lines[gate.flag_source.line - 1]).toContain(`成功：設 \`${flag}\``)
    }
  })

  it('這兩個旗標在畢業線 ⑤⑥ 有人立', () => {
    expect(node('oth_graduation', '5').success.set_flags).toEqual(['oth_graduation_echo'])
    expect(node('oth_graduation', '6').success.set_flags).toEqual(['oth_graduation_toka'])
  })
})

describe('0jb 2：三毛的野良線結局接九號塔（fc_nora）', () => {
  const ids = ['3a', '3b']
  it('兩個結局點（保住、被拆）各多一段 text_if，讀九號塔線的 oth_tower9_relay，文字提到三毛與九號塔', () => {
    for (const id of ids) {
      const n = node('fc_nora', id)
      expect(n.kind).toBe('story')
      expect(n.text_if).toHaveLength(1)
      expect(n.text_if[0].requires).toEqual({ flags: ['oth_tower9_relay'] })
      expect(n.text_if[0].text).toContain('三毛')
      expect(n.text_if[0].text).toContain('九號塔')
    }
  })

  it('沒有那個旗標時正文不變：text 不含九號塔；結局的旗標、條件與效果沒有改，沒有新增任務點', () => {
    expect(node('fc_nora', '3a').text).toBe('三毛的合約拿回來了，她當著你的面把它撕掉。拆遷也被擋了下來，屋頂村保得住。')
    expect(node('fc_nora', '3b').text).toBe('合約拿回來了，三毛還是謝你，可是拆遷擋不住。屋頂村要變成工地，野良只好搬進地下層的月台市。')
    expect(node('fc_nora', '3a').success.set_flags).toEqual(['fc_nora_end_kept'])
    expect(node('fc_nora', '3b').success.set_flags).toEqual(['fc_nora_end_moved'])
    expect(node('fc_nora', '3a').requires).toEqual({ flags: ['fc_nora_contract_back', 'fc_nora_stalled'] })
    expect(quest('fc_nora').nodes.map((n: Rec) => n.id)).not.toContain('tower9')
  })

  it('oth_tower9_relay 在九號塔線有人立（旗標讀得到）', () => {
    expect(node('oth_tower9', '9').success.set_flags).toContain('oth_tower9_relay')
  })
})

describe('0jb 3：nightingale_island_open 有寫入者，入口讀得到', () => {
  it('寫入者：夜鶯線 ③ 完成時排 later，一小時後立不帶前綴的 nightingale_island_open', () => {
    const later = node('fc_nightingale', '3').success.later
    expect(later.flags).toEqual({ nightingale_island_open: true })
    expect(later.after_hours).toBeGreaterThan(0)
    expect(FORMAL.content.npc!.some((n) => n.id === later.npc)).toBe(true)
    expect(node('fc_nightingale', '3').success.set_flags).toEqual(['fc_nightingale_gate_done'])   // 原來的旗標沒動
  })

  it('入口：要地 st_night_core 夜鶯島的切入口讀同一個鍵', () => {
    const site = FORMAL.content.site!.find((s) => s.id === 'st_night_core')!
    const reads = (site.entries as Rec[]).filter((e) => e.requires?.kind === 'flag' && e.requires.key === 'nightingale_island_open')
    expect(reads).toHaveLength(1)
  })

  it('載入檢查：這兩條線沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => p.includes('fc_nightingale') || p.includes('fc_nora'))).toEqual([])
  })
})

describe('0jb 4：三位隊長的關係線不寫，TODO 刪掉', () => {
  it('設計書沒有「關係線〔之後寫〕」；NPCS 與 QUESTS 都沒有留親衛隊隊長的 TODO', () => {
    expect(QUESTS_MD).not.toContain('有自己的關係線〔之後寫〕')
    expect(NPCS_MD).not.toMatch(/隊長[^。\n]*(之後寫|TODO)/)
    // 第一支親衛隊（pth_idol ②）的三個選項與旗標沒有動
    expect(node('pth_idol', '2').options.map((o: Rec) => o.success.set_flags[0])).toEqual(['pth_idol_cap_kei', 'pth_idol_cap_rin', 'pth_idol_cap_owada'])
  })
})

describe('0jb 5：NPCS 鉤子把畢業、九號塔、那場爆炸寫成小線', () => {
  const hooks = NPCS_MD.split('\n').filter((l) => l.startsWith('- **鉤子**'))
  it('鉤子裡沒有「這條線」「任務線」「這條線的起點」之類的主線說法掛在三條線的名字上', () => {
    const bad = hooks.filter((l) => /(畢業|九號塔|那場爆炸)」?(這條線|的任務線|這條線的起點|這條線裡|的線)/.test(l))
    expect(bad).toEqual([])
    expect(hooks.filter((l) => /九號塔這條線|九號塔的任務線|「畢業」這條線|「那場爆炸」這條線|那場爆炸的線/.test(l))).toEqual([])
  })

  it('改過的鉤子都寫成「小線」，並對得上 QUESTS 的 oth_graduation／oth_tower9／oth_blast', () => {
    expect(hooks.filter((l) => l.includes('九號塔小線'))).toHaveLength(3)       // 阿蓮、何伯、三毛
    expect(hooks.filter((l) => l.includes('「畢業」小線'))).toHaveLength(2)     // 燈、真白
    expect(hooks.filter((l) => l.includes('那場爆炸小線') || l.includes('「那場爆炸」小線'))).toHaveLength(4)   // 黛比、喬、凱特·沃克、赤鳶
    for (const id of ['oth_graduation', 'oth_tower9', 'oth_blast']) expect(quest(id)).toBeTruthy()
    expect(NPCS_MD).toContain('真白')
    const mashiro = hooks.find((l) => l.includes('「畢業」小線的入口之一'))!
    expect(mashiro).toContain('玩家第一次走進碼頭時會認識她')
  })
})
