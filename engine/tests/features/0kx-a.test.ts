// 0kx-A（dev/work/0kx-A.md；r41 重驗的引擎錯誤）：
//   第 2 項  大請託算到隊友身上：算關係收到的 report 沒有說這一次行動指向誰（cast 只有名單），多一個隊友在場時 AI 常把對象的事記到隊友頭上
//   第 4 項  網內換構裝默默跳過審判、懺悔：檔位不夠的構裝要列在選項裡（灰掉、寫原因），不能只在不指定時被略過
//   第 5 項  任務線「複製一份」的副本沿用原任務的旗標：副本自己寫出來的旗標換成新 id 底下的名字
//   第 7 項  「你的：。」：冒號收尾的引言不補句號
// 內容用 testkit 的世界與假服務商。

import { describe, expect, it } from 'vitest'
import type { BattleUnit } from '../../src'
import { sectionOf, BattleRun, clone, endSentence, joinSentences } from '../../src'
import { requestReport } from '../../src/shell/ai/fakeProvider'
import { copyEntry, renameQuestFlags } from '../../src/studio/world'
import { dealInput, meetNpc } from '../../src/features/npcs'
import { makeActor, makeCityGame, makeNetBattleGame } from '../../src/testkit'
import type { ContentEntry } from '../../src'

type Rec = Record<string, any>
type G = ReturnType<typeof makeCityGame>['game']

// =================================================================================================================================
describe('0kx-A 第 2 項：算關係的請求說明這一次行動指向誰', () => {
  // 兩個人都在隊上（隊友永遠算在旁邊，不必先走過去）：FRIEND 是這一次請託的對象，MATE 是另一位隊友
  const FRIEND = 'npc_tw_friend'
  const MATE = 'npc_kx_mate'
  const join = (game: G): void => {
    game.commit(meetNpc(game.k, game.state, FRIEND))
    game.commit({ kind: 'system', action: 'test.party', location: {}, party: [], timeline: [], changes: [{ op: 'party', id: FRIEND }, { op: 'party', id: MATE }], outcome: { result: 'ok', summary: '兩位歸隊。' } } as never)
  }
  const actors = () => [makeActor({ id: MATE, name: '隊友小麥', role: 'npc' })]
  const rig = () => {
    const t = makeCityGame({ fake: true, actors: actors() })
    join(t.game)
    return t
  }

  it('隊上有隊友、對 FRIEND 做大請託：cast 裡兩個人都在，report.target 是 FRIEND（不是隊友）', async () => {
    const { game, fake } = rig()
    expect(game.state.party).toContain(MATE)
    const out = await game.act({ ...dealInput(game.k, game.state, FRIEND, undefined), text: '請你幫我一個忙' } as never)
    expect(out.status, JSON.stringify((out as Rec).reason)).toBe('applied')
    await game.textIdle()
    const req = fake!.requestsFor('relate').at(-1)
    expect(req, '算關係要問 AI').toBeDefined()
    const cast = sectionOf(req!, 'cast')!.split('\n').map((l) => l.split('：')[0])
    const report = requestReport<Rec>(req!)
    expect(cast).toEqual(expect.arrayContaining([FRIEND, MATE]))
    expect(report.target).toMatchObject({ id: FRIEND })
    expect(report.target.id).not.toBe(MATE)
  })

  it('沒有對象的行動（自由行動）：report 沒有 target 這個鍵，請求和以前一樣', async () => {
    const { game, fake } = rig()
    await game.act({ kind: 'free', text: '和隊友聊聊' })
    await game.textIdle()
    const req = fake!.requestsFor('relate').at(-1)
    if (req) expect(requestReport<Rec>(req)).not.toHaveProperty('target')
  })

  it('AI 關著時親密度照規則表算在對象身上（隊友不動）', async () => {
    const { game } = makeCityGame({ actors: actors() })
    join(game)
    const r = await game.act({ kind: 'npc_chat', target: FRIEND } as never)
    const keys = r.reports.flatMap((x) => x.changes).filter((c: Rec) => c.op === 'meter' && c.kind === 'affinity').map((c: Rec) => c.key)
    expect(keys).not.toContain(MATE)
  })
})

// =================================================================================================================================
describe('0kx-A 第 4 項：換構裝把檔位不夠的構裝列在選項裡', () => {
  const setup = () => {
    const { game: g } = makeNetBattleGame()
    const run = new BattleRun(g.k, g.state, clone(g.state.battle!))
    const pc = Object.values(run.battle.units).find((u) => u.actor === 'pc')! as BattleUnit
    return { g, run, pc, def: g.k.battle.getAction('net_swap')! }
  }
  const lock = (pc: BattleUnit, i: number) => { pc.weapons[i]!.traits = [...pc.weapons[i]!.traits, 'min_gear:deep'] }
  const gear = (pc: BattleUnit, sync: string) => { (pc.ext.net as Rec).sync = sync }

  it('三個構裝、一個要深檔、標準檔：出選項（原本剩一個能換就直接送出，審判被默默跳過）；要深檔的那一個灰掉並寫原因，另一個選得了', () => {
    const { run, pc, def } = setup()
    pc.wield = 0
    expect(pc.weapons.length).toBe(3)
    lock(pc, 1)
    gear(pc, 'standard')
    const picks = def.picks!(run, pc)
    expect(picks).toHaveLength(1)
    const opts = picks[0]!.options!
    expect(opts[1]!.blocks!.join('')).toMatch(/要深檔以上才能用（現在是標準檔）/)
    expect(opts[2]!.blocks).toEqual([])
    expect(def.blocks!(run, pc)).toEqual([])
    // 不指定時仍然跳過檔位不夠的那一把
    def.run!(run, pc, null, {} as never)
    expect(pc.wield).toBe(2)
  })

  it('深檔：兩個都選得了；兩個構裝（只有一個別的）：不出選項，直接換（0i9）', () => {
    const { run, pc, def } = setup()
    pc.wield = 0
    lock(pc, 1)
    gear(pc, 'deep')
    expect(def.picks!(run, pc)[0]!.options!.every((o, i) => i === 0 || (o.blocks ?? []).length === 0)).toBe(true)
    pc.weapons.splice(2)
    expect(def.picks!(run, pc)).toEqual([])
  })

  it('一個破損、一個檔位不夠、一個能用：破損的不算選項（照 0i9 直接換）', () => {
    const { run, pc, def } = setup()
    pc.wield = 0
    pc.weapons.push(clone(pc.weapons[2]!))
    pc.weapons[3]!.id = 'extra_w'
    lock(pc, 1)
    gear(pc, 'standard')
    ;(pc.ext.net as Rec).broken = [pc.weapons[2]!.id]
    // 不破損、不上鎖的別的構裝：剩 extra_w 一個 + 上鎖的一個，所以有兩個非破損的別的構裝，要出選項
    expect(def.picks!(run, pc)).toHaveLength(1)
    expect(def.desc).toMatch(/檔位不夠的跳過/)
  })
})

// =================================================================================================================================
describe('0kx-A 第 5 項：複製任務線時旗標換成自己的', () => {
  const quest = (): ContentEntry => ({
    id: 'oth_tower4_crates', title: '頂樓的貨箱', line: 'other', start: { kind: 'auto' },
    nodes: [
      { id: '1', title: '託付', kind: 'story', success: { set_flags: ['oth_tower4_crates_1'] } },
      { id: '2', title: '躲開', kind: 'check', requires: { flags: ['oth_tower4_crates_1'] }, success: { set_flags: ['oth_tower4_crates_2', 'end_wall_seen'] }, text_if: [{ when: { flag: 'oth_tower4_crates_1' }, text: 'x' }] },
      { id: '3', title: '送到', kind: 'choice', requires: { flags: ['oth_tower4_crates_2', 'quest_hook_other_line'] }, options: [{ label: 'a', success: { set_flags: ['done_early'], complete: 'e1' } }] },
    ],
    endings: [{ id: 'e1', title: '一箱不少', reward: { xp: 12, set_flags: ['oth_tower4_crates_e1'] } }],
    exclusive: [['oth_tower4_crates_2', 'done_early']],
  } as unknown as ContentEntry)
  const table = { kind: 'quest' } as never

  it('複製出來的任務：自己寫的旗標全換成新 id 底下的名字，讀它們的地方（requires、text_if、exclusive）跟著換；原版不動', () => {
    const src = quest()
    const before = JSON.stringify(src)
    const copy = copyEntry(table, src, new Set(['oth_tower4_crates'])) as Rec
    expect(JSON.stringify(src)).toBe(before)
    expect(copy.id).toBe('oth_tower4_crates_copy')
    const text = JSON.stringify(copy)
    expect(text).toContain('oth_tower4_crates_copy_1')
    expect(text).toContain('oth_tower4_crates_copy_2')
    expect(text).toContain('oth_tower4_crates_copy_e1')
    expect(copy.nodes[1].requires.flags).toEqual(['oth_tower4_crates_copy_1'])
    expect(copy.nodes[1].text_if[0].when.flag).toBe('oth_tower4_crates_copy_1')
    expect(copy.nodes[2].requires.flags).toEqual(['oth_tower4_crates_copy_2', 'quest_hook_other_line'])
    expect(copy.exclusive).toEqual([['oth_tower4_crates_copy_2', 'oth_tower4_crates_copy_done_early']])
    // 沒有舊旗標殘留（只讀不寫的外部旗標與傳奇世界旗標除外）
    expect(copy.nodes[0].success.set_flags).toEqual(['oth_tower4_crates_copy_1'])
    expect(copy.nodes[2].options[0].success.set_flags).toEqual(['oth_tower4_crates_copy_done_early'])
  })

  it('傳奇世界旗標（end_、lg_）與只讀不寫的旗標原樣；複製一次再複製：不會疊成 _copy_copy', () => {
    const copy = copyEntry(table, quest(), new Set(['oth_tower4_crates'])) as Rec
    expect(copy.nodes[1].success.set_flags).toContain('end_wall_seen')
    expect(copy.nodes[2].requires.flags).toContain('quest_hook_other_line')
    const again = copyEntry(table, copy as ContentEntry, new Set(['oth_tower4_crates', 'oth_tower4_crates_copy'])) as Rec
    expect(again.id).toBe('oth_tower4_crates_copy2')
    expect(again.nodes[0].success.set_flags).toEqual(['oth_tower4_crates_copy2_1'])
    expect(JSON.stringify(again)).not.toContain('copy_copy')
  })

  it('不是任務線的種類：照舊整筆複製，字串不動', () => {
    const e = { id: 'x', text: 'oth_a_1', flags: ['oth_a_1'] } as unknown as ContentEntry
    expect(copyEntry({ kind: 'item' } as never, e, new Set())).toMatchObject({ id: 'x_copy', text: 'oth_a_1', flags: ['oth_a_1'] })
    expect(renameQuestFlags(e, 'x', 'y')).toBe(e)
  })

  it('兩份副本各自推進：副本的旗標集合和原版沒有交集（只算 set_flags 寫的）', () => {
    const collect = (e: Rec): string[] => {
      const out: string[] = []
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) return n.forEach(walk)
        if (n && typeof n === 'object') for (const [k, v] of Object.entries(n)) { if (k === 'set_flags') out.push(...(v as string[])); else walk(v) }
      }
      walk(e)
      return out
    }
    const a = quest() as Rec
    const b = copyEntry(table, quest(), new Set(['oth_tower4_crates'])) as Rec
    const c = copyEntry(table, quest(), new Set(['oth_tower4_crates', b.id])) as Rec
    const mine = (e: Rec) => new Set(collect(e).filter((f) => !f.startsWith('end_')))
    for (const [x, y] of [[a, b], [a, c], [b, c]] as const) expect([...mine(x)].filter((f) => mine(y).has(f))).toEqual([])
  })
})

// =================================================================================================================================
describe('0kx-A 第 7 項：冒號收尾的引言不補句號', () => {
  it('endSentence：「…：」原樣；其他沒標點的照舊補「。」；已經收尾的原樣', () => {
    expect(endSentence('箱子裡的東西是你的：')).toBe('箱子裡的東西是你的：')
    expect(endSentence('prize:')).toBe('prize:')
    expect(endSentence('拿到一件東西')).toBe('拿到一件東西。')
    expect(endSentence('拿到了。')).toBe('拿到了。')
  })

  it('joinSentences：引言後面直接接內容，句尾才有句號（不是「你的：。比賽籌碼」）', () => {
    expect(joinSentences(['寶箱怪倒下了，箱子裡的東西是你的：', '比賽籌碼（大）'])).toBe('寶箱怪倒下了，箱子裡的東西是你的：比賽籌碼（大）。')
  })
})
