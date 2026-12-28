// 0dp-7：多莉的夾層線（oth_dolly；dev/work/0dp-7.md；不變式 3489～3494 寫在那一張工單第四節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「多莉的夾層」；NPCS 多莉（秘密、鉤子）；DECISIONS 2026-12-16 最後一條第 ②。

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
const Q = (): Rec => FORMAL.content.quest!.find((q) => q.id === 'oth_dolly')!
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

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
function flagsRead(): Set<string> {
  const out = new Set<string>()
  const cond = (c: unknown): void => {
    if (Array.isArray(c)) return c.forEach(cond)
    if (!isRec(c)) return
    for (const k of ['flags', 'flags_any', 'flags_none']) if (Array.isArray(c[k])) for (const f of c[k]) out.add(String(f))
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
  return out
}
const take = (r: Rec | undefined): string[] => (isRec(r) && Array.isArray(r.set_flags) ? r.set_flags.map(String) : [])
const gives = (n: Rec): Array<{ ok: string[]; bad: string[] }> =>
  Array.isArray(n.options) ? (n.options as Rec[]).map((o) => ({ ok: take(o.success), bad: take(o.fail) })) : [{ ok: take(n.success), bad: take(n.fail) }]
const needAll = (n: Rec): string[] => (isRec(n.requires) && Array.isArray(n.requires.flags) ? n.requires.flags.map(String) : [])
const needAny = (n: Rec): string[] => (isRec(n.requires) && Array.isArray(n.requires.flags_any) ? n.requires.flags_any.map(String) : [])
const openedBy = (n: Rec, known: Set<string>): boolean => needAll(n).every((f) => known.has(f)) && (needAny(n).length === 0 || needAny(n).some((f) => known.has(f)))

/** 從開頭出發、每個任務點每個選項各走成功或失敗，看哪些旗標會立起；pickFail 為 true 時只走失敗那一支（沒有失敗支的選項不算）。 */
function reach(pickFail: boolean, skip: string[] = []): Set<string> {
  const known = new Set<string>()
  for (let again = true; again; ) {
    again = false
    for (const n of Q().nodes as Rec[]) {
      if (skip.includes(n.id) || !openedBy(n, known)) continue
      for (const o of gives(n)) for (const f of pickFail ? o.bad : o.ok) if (!known.has(f)) (known.add(f), (again = true))
    }
  }
  return known
}

const ENDINGS = ['end_done', 'end_run']

describe('0dp-7：多莉的夾層線進包', () => {
  it('oth_dolly 在包裡、line 是 other、八個點、每點有正文、沒有標籤', () => {
    const q = Q()
    expect(q).toBeTruthy()
    expect(q.line).toBe('other')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(['1', '2', '3', '4', '4a', '5', '6', '7'])
    expect(q.nodes.every((n: Rec) => typeof n.text === 'string' && n.text.length > 40)).toBe(true)
    expect(q.tags).toBeUndefined()
  })

  it('開頭：npc 多莉在薔薇驛，讀多莉親密度 20 以上', () => {
    const s = Q().start
    expect(s.kind).toBe('npc')
    expect(s.npc).toBe('npc_dolly')
    expect(s.where).toEqual({ where: 'block', block: 'b_rustbelt_rose_station' })
    expect(s.requires).toEqual({ affinity: { npc_dolly: { min: 20 } } })
  })

  it('旗標：讀的都有人寫（任務索引有寫入者）；立的有人讀或是結局；全部 oth_dolly_ 開頭；載入檢查沒有問題', () => {
    const set = flagsSet()
    const read = flagsRead()
    for (const f of read) {
      expect(set.has(f), `讀 ${f} 沒有人寫`).toBe(true)
      expect(idx.writers.has(f), `索引沒有 ${f} 的寫入者`).toBe(true)
    }
    for (const f of set) {
      if (f.startsWith('oth_dolly_end_')) continue
      expect(read.has(f), `立 ${f} 沒有人讀、也不是結局`).toBe(true)
    }
    for (const f of set) expect(f.startsWith('oth_dolly_'), f).toBe(true)
    expect(allQuestProblems(g.k).filter((p) => p.includes('oth_dolly'))).toEqual([])
  })
})

describe('0dp-7：檢查哨（大綱第 2 點）', () => {
  it('② 四個辦法：交涉、亮身分、塞錢、製造騷動；有檢定的失敗都立 seized、成功都立 passed', () => {
    const opts = node('2').options as Rec[]
    expect(opts).toHaveLength(4)
    expect(opts[0].check).toMatchObject({ skill: 'negotiate', dc: 16 })
    expect(opts[1].check).toMatchObject({ skill: 'negotiate', dc: 13 })
    expect(opts[1].requires).toEqual({ favor: { blackspring: { min: 40 } } })
    expect(opts[2].check).toBeUndefined()
    expect(opts[2].success.effects).toContainEqual({ kind: 'cash', amount: -1200 })
    expect(opts[3].check).toMatchObject({ skill: 'piloting', dc: 16 })
    for (const o of opts) expect(o.success.set_flags).toEqual(['oth_dolly_passed'])
    for (const o of opts.filter((x) => x.check)) expect(o.fail.set_flags).toEqual(['oth_dolly_seized'])
  })

  it('地點：檢查哨在骨場、私兵崗與傳教所在廠前鎮、出車與結局在薔薇驛', () => {
    expect(node('1').at).toMatchObject({ where: 'block', block: 'b_rustbelt_rose_station' })
    expect(node('2').at).toMatchObject({ where: 'block', block: 'b_rustbelt_boneyard' })
    expect(node('3').at).toMatchObject({ where: 'block', block: 'b_rustbelt_boneyard' })
    for (const id of ['4', '4a', '5', '6']) expect(node(id).at.block, id).toBe('b_rustbelt_factory_town')
    expect(node('7').at.block).toBe('b_rustbelt_rose_station')
  })
})

describe('0dp-7：失敗與後續（大綱第 3 點）', () => {
  it('③ 夾層被翻開要 seized、立 held；④ 要 held；沒有血腥與懷孕的字眼', () => {
    expect(needAll(node('3'))).toEqual(['oth_dolly_seized'])
    expect(node('3').success.set_flags).toEqual(['oth_dolly_held'])
    expect(needAll(node('4'))).toEqual(['oth_dolly_held'])
    expect(JSON.stringify(Q())).not.toMatch(/血|懷孕|屍/)
  })

  it('④ 救人：談判 DC 19、付贖金 C$6000、闖進去走 4a；4a 是戰鬥，四名私兵、III 級、戰敗事件是 farm 一類', () => {
    const opts = node('4').options as Rec[]
    expect(opts).toHaveLength(3)
    expect(opts[0].check).toMatchObject({ skill: 'negotiate', dc: 19 })
    expect(opts[0].fail).toBeUndefined()
    expect(opts[1].success.effects).toContainEqual({ kind: 'cash', amount: -6000 })
    expect(opts[2].success.set_flags).toEqual(['oth_dolly_pick_fight'])
    for (const o of opts.slice(0, 2)) expect(o.success.set_flags).toEqual(['oth_dolly_freed'])
    const c = node('4a')
    expect(c.kind).toBe('combat')
    expect(needAll(c)).toEqual(['oth_dolly_pick_fight'])
    expect(c.combat.foes).toEqual([{ en: 'en_bs_trooper', n: 4 }])
    expect(c.combat.grade).toBe(3)
    expect(String(c.combat.defeat)).toMatch(/^df_farm/)
    expect(c.success.set_flags).toEqual(['oth_dolly_freed'])
  })
})

describe('0dp-7：成功與結局（大綱第 4 點）', () => {
  it('⑤ 傳教所接人：passed 或 freed 都到；正文只在 freed 時多一句；⑥ 介紹給農場出來的人，多莉親密度 +5', () => {
    expect(needAny(node('5')).sort()).toEqual(['oth_dolly_freed', 'oth_dolly_passed'])
    expect(node('5').success.set_flags).toEqual(['oth_dolly_arrived'])
    expect(node('5').text_if).toEqual([{ requires: { flags: ['oth_dolly_freed'] }, text: expect.any(String) }])
    expect(node('6').success.set_flags).toEqual(['oth_dolly_introduced'])
    expect(node('6').success.effects).toContainEqual({ kind: 'affinity', key: 'npc_dolly', amount: 5 })
  })

  it('結局恰好兩個，各由 ⑦ 的一個選項走到；歷練點 35；不碰計數器', () => {
    const q = Q()
    expect(q.endings.map((e: Rec) => e.id).sort()).toEqual(ENDINGS)
    const opts = node('7').options as Rec[]
    expect(opts.map((o) => o.success.complete).sort()).toEqual(ENDINGS)
    for (const e of q.endings) expect(e.reward.xp).toBe(35)
    expect(JSON.stringify(q)).not.toContain('"counters"')
    const run = q.endings.find((e: Rec) => e.id === 'end_run')
    expect(run.reward.effects).toContainEqual({ kind: 'affinity', key: 'npc_jonah', amount: 5 })
    expect(run.reward.effects).toContainEqual({ kind: 'favor', key: 'bare', amount: 3 })
  })

  it('路線可達：全成功走得到結局；任何一次檢查哨失敗也走得到（經過 ③、④）；失敗路線一定經過 ④ 才到 ⑤', () => {
    const win = reach(false)
    for (const f of ['oth_dolly_passed', 'oth_dolly_arrived', 'oth_dolly_introduced', 'oth_dolly_end_run', 'oth_dolly_end_done']) expect(win.has(f), f).toBe(true)
    expect(win.has('oth_dolly_seized'), '② 的失敗支立 seized').toBe(false)
    // 失敗只立 seized；之後 ③、④ 讀成功支走完
    const afterFail = new Set<string>(['oth_dolly_ask', 'oth_dolly_seized'])
    for (let again = true; again; ) {
      again = false
      for (const n of Q().nodes as Rec[]) {
        if (n.id === '2' || !openedBy(n, afterFail)) continue
        for (const o of gives(n)) for (const f of o.ok) if (!afterFail.has(f)) (afterFail.add(f), (again = true))
      }
    }
    for (const f of ['oth_dolly_held', 'oth_dolly_freed', 'oth_dolly_arrived', 'oth_dolly_end_run']) expect(afterFail.has(f), f).toBe(true)
    expect(afterFail.has('oth_dolly_passed')).toBe(false)
    // 沒有 ④ 與 4a 時，被扣的路到不了傳教所
    const noRansom = new Set<string>(['oth_dolly_ask', 'oth_dolly_seized'])
    for (let again = true; again; ) {
      again = false
      for (const n of Q().nodes as Rec[]) {
        if (['2', '4', '4a'].includes(n.id) || !openedBy(n, noRansom)) continue
        for (const o of gives(n)) for (const f of o.ok) if (!noRansom.has(f)) (noRansom.add(f), (again = true))
      }
    }
    expect(noRansom.has('oth_dolly_arrived')).toBe(false)
  })

  it('沒有成人場景、不寫 adult_scene', () => {
    expect(JSON.stringify(Q())).not.toContain('adult_scene')
  })
})

describe('0dp-7：設計書與筆數', () => {
  it('NPCS 多莉的 TODO 已指到這條線', () => {
    const t = readFileSync(fileURLToPath(new URL('../../../docs/world/NPCS.md', import.meta.url)), 'utf8')
    expect(t).not.toContain('TODO：夾層裡的人要過黑泉私兵的檢查哨')
    expect(t).toContain('oth_dolly_')
  })

  it('quest 202（0dp-5、0dp-4、0dp-5b、0ix、0dp6a 各加一條、0dp6b 加了白槌之夜、0dp6c 加了母帶）、lore_entry 328、event 812', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0cs-3C 系列加 17 件事件、0js-A 新年參拜 1 件、0kq-XC 詞條的四件事件（cm_*）進包
  })
})
