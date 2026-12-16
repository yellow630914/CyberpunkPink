// 0dp-1：在既有任務線補節點，接上 5 個秘密（dev/work/0dp-1.md；不變式（待編號）寫在那份工單第三節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
//
// 補的東西：緋櫻線 ⑤ 拆成挑人（5）與每人一組方法（5b／5c／5d），正嗣的調校（5e）、家規錦袋（5f）；
// fc_guard 3d 團長的託付；fc_bare 2c 約拿的過去；cp_shiori 1d 最大額的打賞。
// 旗標有沒有人寫由 0iq-flag-writers.test.ts 管；這裡管形狀、每條路都走得到秘密、世界書揭露條目的門。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, nid: string): Rec => quest(qid).nodes.find((n: Rec) => n.id === nid)!
const option = (qid: string, nid: string, label: string): Rec => node(qid, nid).options.find((o: Rec) => o.label === label)!
const flagsOf = (o: Rec | undefined): string[] => (o?.set_flags ?? []) as string[]

/**
 * 從某個狀態出發，走遍所有「任務點的順序、選項、成功或失敗」的組合（只看旗標條件：flags、flags_any、flags_none，
 * 好感、信譽、檢定的難度都略過），回傳每一條走到 complete 的路徑結束時的旗標集合。
 */
function endings(qid: string, start: string[], skip: string[]): Array<Set<string>> {   // skip：已經走完的點（沒寫條件的開頭點會一直開著，要排除）
  const q = quest(qid)
  const out: Array<Set<string>> = []
  const seen = new Set<string>()
  const ok = (req: Rec | undefined, f: Set<string>): boolean => {
    if (!req) return true
    if ((req.flags ?? []).some((x: string) => !f.has(x))) return false
    if (req.flags_any && !req.flags_any.some((x: string) => f.has(x))) return false
    if ((req.flags_none ?? []).some((x: string) => f.has(x))) return false
    return true
  }
  const walk = (f: Set<string>, done: Set<string>): void => {
    const key = [...f].sort().join(',') + '|' + [...done].sort().join(',')
    if (seen.has(key)) return
    seen.add(key)
    for (const n of q.nodes as Rec[]) {
      if (done.has(n.id) || !ok(n.requires, f)) continue
      const branches: Array<{ r: Rec | undefined; opt?: Rec }> = []
      if (n.kind === 'choice') {
        for (const o of (n.options ?? []) as Rec[]) {
          if (!ok(o.requires, f)) continue
          branches.push({ r: o.success, opt: o })
          if (o.fail) branches.push({ r: o.fail, opt: o })
        }
      } else {
        branches.push({ r: n.success })
        if (n.fail) branches.push({ r: n.fail })
      }
      for (const b of branches) {
        const nf = new Set(f)
        for (const x of flagsOf(b.r)) nf.add(x)
        if (b.r?.complete) { out.push(nf); continue }
        walk(nf, new Set([...done, n.id]))
      }
    }
  }
  walk(new Set(start), new Set(skip))
  return out
}

describe('0dp-1 緋櫻線 ⑤：拆成挑人與每人一組方法', () => {
  it('⑤ 只挑人：三個選項各立一個互斥旗標，沒有檢定、沒有成人標籤、沒有場景', () => {
    const n = node('fc_hizakura', '5')
    expect(n.kind).toBe('choice')
    expect(n.options.map((o: Rec) => [o.label, flagsOf(o.success)])).toEqual([
      ['試橘靜', ['fc_hizakura_pick_shizuka']],
      ['試久我課長', ['fc_hizakura_pick_kuga']],
      ['試緋櫻正嗣', ['fc_hizakura_pick_masatsugu']],
    ])
    for (const o of n.options as Rec[]) {
      expect(o.check).toBeUndefined()
      expect(o.tags).toBeUndefined()
      expect(o.adult_scene).toBeUndefined()
    }
  })

  it('5b／5c／5d：每個人一組調查、威嚇、誘惑（DC 19）；誘惑帶 tendency:女僕，場景成功才開、對象是被試的那一位（固定 NPC，沒有 cast）', () => {
    const rows: Array<[string, string, string, string, string]> = [
      ['5b', 'fc_hizakura_pick_shizuka', 'npc_shizuka', '她', 'fc_hizakura_pick_tested'],
      ['5c', 'fc_hizakura_pick_kuga', 'npc_kuga', '他', 'fc_hizakura_pick_tested'],
      ['5d', 'fc_hizakura_pick_masatsugu', 'npc_masatsugu', '他', 'fc_hizakura_masatsugu_tested'],
    ]
    for (const [nid, pick, npc, pron, done] of rows) {
      const n = node('fc_hizakura', nid)
      expect(n.requires.flags, nid).toEqual([pick])
      expect(n.kind, nid).toBe('choice')
      const probe = option('fc_hizakura', nid, `調查${pron}`)
      const scare = option('fc_hizakura', nid, `威嚇${pron}`)
      const seduce = option('fc_hizakura', nid, `誘惑${pron}`)
      expect(probe.check).toEqual({ attr: 'intellect', skill: 'investigate', dc: 19 })
      expect(scare.check).toEqual({ attr: 'resolve', skill: 'intimidate', dc: 19 })
      expect(seduce.check).toEqual({ attr: 'charm', skill: 'seduce', dc: 19 })
      for (const o of [probe, scare, seduce]) {
        expect(flagsOf(o.success), nid).toEqual([done])
        expect(o.fail, nid).toBeUndefined()
      }
      expect(probe.tags).toBeUndefined()
      expect(scare.tags).toBeUndefined()
      expect(seduce.tags).toEqual(['tendency:女僕'])
      expect(seduce.adult_scene).toEqual({ when: 'success', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', npc]] })
      expect(seduce.cast).toBeUndefined()
    }
  })

  it('場景對象的 npc id 都在包裡', () => {
    const ids = new Set(FORMAL.content.npc!.map((x) => x.id))
    for (const id of ['npc_shizuka', 'npc_kuga', 'npc_masatsugu']) expect(ids.has(id), id).toBe(true)
  })

  it('5e 正嗣的調校：只有挑了正嗣才走得到，立秘密旗標與原本的 pick_tested；5f 錦袋立 house_rules；5a 讀 house_rules', () => {
    const e = node('fc_hizakura', '5e')
    expect(e.kind).toBe('story')
    expect(e.requires.flags).toEqual(['fc_hizakura_masatsugu_tested'])
    expect(flagsOf(e.success)).toEqual(['fc_hizakura_masatsugu_secret', 'fc_hizakura_pick_tested'])
    expect(e.text.length).toBeGreaterThan(40)
    const f = node('fc_hizakura', '5f')
    expect(f.kind).toBe('story')
    expect(f.requires.flags).toEqual(['fc_hizakura_pick_tested'])
    expect(flagsOf(f.success)).toEqual(['fc_hizakura_house_rules'])
    expect(f.text.length).toBeGreaterThan(40)
    expect(node('fc_hizakura', '5a').requires.flags).toEqual(['fc_hizakura_house_rules'])
  })

  it('每條走到結局（家臣、直言的人、替人說話）的路都經過家規 5f；挑了正嗣的路都經過 5e；沒挑正嗣的路沒有正嗣的旗標', () => {
    for (const tuned of ['fc_hizakura_tuned', 'fc_hizakura_untuned']) {
      const ends = endings('fc_hizakura', ['fc_hizakura_member', tuned], ['1', '1a', '2', '2a', '3', '3a', '4'])
      expect(ends.length).toBeGreaterThan(0)
      let masa = 0
      for (const f of ends) {
        expect(f.has('fc_hizakura_house_rules')).toBe(true)
        expect(f.has('fc_hizakura_pick_tested')).toBe(true)
        if (f.has('fc_hizakura_pick_masatsugu')) { masa++; expect(f.has('fc_hizakura_masatsugu_secret')).toBe(true) } else expect(f.has('fc_hizakura_masatsugu_secret')).toBe(false)
        const picks = ['fc_hizakura_pick_shizuka', 'fc_hizakura_pick_kuga', 'fc_hizakura_pick_masatsugu'].filter((x) => f.has(x))
        expect(picks.length).toBe(1)
      }
      expect(masa).toBeGreaterThan(0)
    }
  })

  it('原本的 fc_hizakura_pick_tested 保留：三個人的路都會立（正嗣的路在 5e 立），千歲的揭露條目照舊讀它', () => {
    const ends = endings('fc_hizakura', ['fc_hizakura_member', 'fc_hizakura_tuned'], ['1', '1a', '2', '2a', '3', '3a', '4'])
    for (const pick of ['fc_hizakura_pick_shizuka', 'fc_hizakura_pick_kuga', 'fc_hizakura_pick_masatsugu']) {
      expect(ends.some((f) => f.has(pick) && f.has('fc_hizakura_pick_tested')), pick).toBe(true)
    }
    expect(FORMAL.content.lore_entry!.find((e) => e.id === 'lore_secret_033')!.extensions.cpp.gate).toEqual({ flags: ['story:fc_hizakura_pick_tested'] })
  })
})

describe('0dp-1 fc_guard 3d、fc_bare 2c、cp_shiori 1d', () => {
  it('fc_guard 3d 團長的託付：3b 之後、3c 之前，story，立 fc_guard_che_secret；3c 改讀它；每條結局都經過', () => {
    const n = node('fc_guard', '3d')
    expect(n.kind).toBe('story')
    expect(n.requires.flags).toEqual(['fc_guard_fought'])
    expect(flagsOf(n.success)).toEqual(['fc_guard_che_secret'])
    expect(node('fc_guard', '3c').requires.flags).toEqual(['fc_guard_che_secret'])
    const ends = endings('fc_guard', ['fc_guard_fought'], ['1', '2', '2a', '2b', '3', '3a', '3b'])
    expect(ends.length).toBeGreaterThan(0)
    expect(new Set(ends.map((f) => [...f].filter((x) => x.startsWith('fc_guard_end_')).join())).size).toBe(3)
    for (const f of ends) expect(f.has('fc_guard_che_secret')).toBe(true)
  })

  it('fc_bare 2c 約拿的過去：兩次拔橋之後、金主（互斥結局）之前，立 fc_bare_jonah_secret；3 要有它；兩個結局都經過', () => {
    const n = node('fc_bare', '2c')
    expect(n.kind).toBe('story')
    expect(n.requires.flags_any).toEqual(['fc_bare_pull_stopped', 'fc_bare_pull_talked', 'fc_bare_pull_watched'])
    expect(flagsOf(n.success)).toEqual(['fc_bare_jonah_secret'])
    expect(node('fc_bare', '3').requires.flags).toEqual(['fc_bare_jonah_secret'])
    for (const start of ['fc_bare_pull_stopped', 'fc_bare_pull_talked', 'fc_bare_pull_watched']) {
      const ends = endings('fc_bare', [start], ['1', '2', '2a', '2b'])
      expect(ends.some((f) => f.has('fc_bare_end_free'))).toBe(true)
      expect(ends.some((f) => f.has('fc_bare_end_kept'))).toBe(true)
      for (const f of ends) expect(f.has('fc_bare_jonah_secret')).toBe(true)
    }
    expect(quest('fx_monroe')).toBeTruthy()   // 夢露線不動（沒有讀約拿的旗標）
    expect(JSON.stringify(quest('fx_monroe'))).not.toContain('fc_bare_jonah_secret')
  })

  it('cp_shiori 1d 最大額的打賞：停播一週之後、第十四條之前，story，立 cp_shiori_theo_secret；② 改讀它；三個結局都經過；不在 ntr_club', () => {
    const n = node('cp_shiori', '1d')
    expect(n.kind).toBe('story')
    expect(n.requires.flags).toEqual(['cp_shiori_dark_done'])
    expect(flagsOf(n.success)).toEqual(['cp_shiori_theo_secret'])
    expect(node('cp_shiori', '2').requires.flags).toEqual(['cp_shiori_theo_secret'])
    const ends = endings('cp_shiori', ['cp_shiori_dark_done'], ['1', '1a', '1b', '1c'])
    expect(ends.length).toBeGreaterThan(0)
    for (const f of ends) expect(f.has('cp_shiori_theo_secret')).toBe(true)
    expect(JSON.stringify(quest('ntr_club'))).not.toContain('cp_shiori_theo_secret')
  })

  it('三個新節點都有正文（不是空的），而且沒有成人場景（只有 ⑤b／⑤c／⑤d 的誘惑選項帶）', () => {
    for (const [q, id] of [['fc_hizakura', '5e'], ['fc_hizakura', '5f'], ['fc_guard', '3d'], ['fc_bare', '2c'], ['cp_shiori', '1d']] as const) {
      const n = node(q, id)
      expect(String(n.text ?? '').trim().length, `${q}/${id}`).toBeGreaterThan(40)
      expect(n.adult_scene, `${q}/${id}`).toBeUndefined()
    }
  })
})

describe('0dp-1 世界書的揭露條目接上旗標', () => {
  it('五條秘密的 gate 讀各自的旗標（story: 加在前面），mode keyword；剩下一條仍 off（0dp-4 之後；何伯在 0dp-3、宵與諾瓦在 0dp-4 接上） 沒有 gate', () => {
    const want: Record<string, string> = {
      lore_secret_034: 'story:fc_hizakura_house_rules',
      lore_secret_035: 'story:fc_hizakura_masatsugu_secret',
      lore_secret_060: 'story:fc_guard_che_secret',
      lore_secret_064: 'story:fc_bare_jonah_secret',
      lore_secret_068: 'story:cp_shiori_theo_secret',
    }
    const lore = FORMAL.content.lore_entry!
    for (const [id, flag] of Object.entries(want)) {
      const cpp = lore.find((e) => e.id === id)!.extensions.cpp
      expect(cpp.mode, id).toBe('keyword')
      expect(cpp.gate, id).toEqual({ flags: [flag] })
    }
    const off = lore.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off').map((e) => e.id).sort()
    expect(off).toEqual([])  // 0dp-3：何伯（009）接上 oth_tower9_hebo_secret；0dp-4：宵（077）、諾瓦（079）接上 end_wall；0dp6a：嵐（075）接上 end_fest
  })

  it('正式包的數量不變：quest 198（0dp-2 加了五條小線、0dp-3 加了九號塔、0dp-7 加了多莉的夾層、0dp-5 加了畢業、0dp-4 加了牆的另一邊、0dp-5b 加了那場爆炸）、lore_entry 328', () => {
    expect(FORMAL.content.quest!.length).toBe(200)
    expect(FORMAL.content.lore_entry!.length).toBe(328)
  })
})
