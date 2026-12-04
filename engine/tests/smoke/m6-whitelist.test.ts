// 冒煙 M6・白名單的掃描（dev/work/M6-smoke.md 第 2 點「白名單」）：四個新活動（quest、deep、colony、reef）各自進行中，
// 逐一試每一種報告的前綴（M6_ACTION_PREFIXES 的每一個，用 `commit:<前綴>.probe` 問 Game.blockOf），放行的只有該放行的；被擋的原因句對。
// 每一種活動都放行的（allowEverywhere：`commit:live.`、`commit:contract.choose`、`commit:text.fill`、`defeat.entry.start`）列在共同的那一段。
// deep、colony、reef 都疊在潛入（dive）上：Game.blockOf 要每一個進行中的活動都放行才算放行，所以掃出來的是交集。

import { describe, expect, it, vi } from 'vitest'
import { readDeep } from '../../src/features/deep'
import { readVisit } from '../../src/features/colony'
import { readWreck } from '../../src/features/wreck'
import type { Game } from '../../src/shell/game'
import { M6_ACTION_PREFIXES, M6_SETUPS, doStep6, m6World } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

const allowed = (g: Game): string[] => M6_ACTION_PREFIXES.filter((p) => g.blockOf(`commit:${p}.probe`) === null).sort()
const kinds = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind).sort()
/** 每一種活動都放行的前綴（M5 的直播）。 */
const EVERYWHERE = ['live']
/** 每一種活動都放行的整個動作（allowEverywhere；戰鬥與戰敗除外）。 */
const EVERYWHERE_DOINGS = ['commit:live.start', 'commit:contract.choose', 'commit:text.fill', 'defeat.entry.start']
/** 不該放行的幾件事（商店、睡覺、打工、媒體）。 */
const NEVER = ['commit:trade.checkout', 'commit:rest.sleep', 'commit:work.shift', 'commit:media.cut']

function expectEverywhere(g: Game): void {
  for (const d of EVERYWHERE_DOINGS) expect(g.blockOf(d), d).toBeNull()
}
function expectBlocked(g: Game, reason: string): void {
  for (const d of NEVER) expect(g.blockOf(d), d).toBe(reason)
}

describe('冒煙 M6：白名單的掃描', () => {
  it('對照組：沒有活動的時候每一個前綴都放行', () => {
    const { game: g } = M6_SETUPS.quest_demo()
    expect(kinds(g)).toEqual([])
    expect(allowed(g)).toEqual([...M6_ACTION_PREFIXES].sort())
  })

  it('quest（任務點的視窗開著）：放行 quest、戰鬥、戰敗、事件、場景、委託、輿論加共同的 live；走格子與其餘擋下，原因是「＜線＞正在進行」', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    await doStep6(g, 'quest_open', { node: 'lock', at: 'F2' })
    expect(kinds(g)).toEqual(['quest'])
    expect(allowed(g)).toEqual(['battle', 'commission', 'defeat', 'event', 'opinion', 'quest', 'scene', ...EVERYWHERE].sort())
    expectEverywhere(g)
    expectBlocked(g, '何伯的鑰匙正在進行，先把這一步做完。')
    expect(g.blockOf('commit:grid.move')).toBe('何伯的鑰匙正在進行，先把這一步做完。')
  })

  it('deep（兩個海域之間的三選一）：放行 deep、群落、網內、永晝園、戰鬥、戰敗、事件、場景加共同的 live；原因是「還在深海裡」', async () => {
    const { game: g } = M6_SETUPS.deep_two()
    await doStep6(g, 'deep_sea')
    expect(readDeep(g.state).run).toBeDefined()
    expect(kinds(g)).toEqual(['deep', 'dive'])
    expect(allowed(g)).toEqual(['battle', 'colony', 'deep', 'defeat', 'event', 'evergleam', 'netrun', 'scene', ...EVERYWHERE].sort())
    expectEverywhere(g)
    expectBlocked(g, '你還在深海裡，要先上浮。')
  })

  // quest：群落替任務線的開頭與任務點向潛入登記放行（B073，M6 收尾丁組；ADR 0022 補記・丁）
  it('colony（門町）：放行 colony、走格子、網內、永晝園、任務、戰鬥、戰敗、事件、場景加共同的 live；原因是「在群落裡」', () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    expect(readVisit(g.state)).not.toBeNull()
    expect(kinds(g)).toEqual(['colony', 'dive'])
    expect(allowed(g)).toEqual(['battle', 'colony', 'defeat', 'event', 'evergleam', 'grid', 'netrun', 'quest', 'scene', ...EVERYWHERE].sort())
    expectEverywhere(g)
    expectBlocked(g, '你在群落裡，先走回海流那裡。')
  })

  it('reef（水道裡）：放行 reef、wreck、戰鬥、戰敗、事件、場景加共同的 live；原因是「正在水道裡」', () => {
    const { game: g } = M6_SETUPS.reef_wall()
    g.launch('reef', {}, { by: 'core' })
    expect(readWreck(g.state).passage).toBeTruthy()
    expect(kinds(g)).toEqual(['dive', 'reef'])
    expect(allowed(g)).toEqual(['battle', 'defeat', 'event', 'reef', 'scene', 'wreck', ...EVERYWHERE].sort())
    expectEverywhere(g)
    expectBlocked(g, '你們正在水道裡：先把這一段走完。')
  })

  // B073（dev/bugs/2026-12-03-B073.md）：群落的白名單放行 quest（COLONY_ALLOW 有 quest.start、commit:quest.），但群落一定疊在潛入上，潛入不放行，所以群落裡的敲門與任務點都被擋下。
  // M6 收尾丁組修好（colony 替 quest 向潛入登記放行），甲二轉正
  it('colony：任務線的開頭與任務點（敲門、quest.start、commit:quest.）在群落裡放行（B073）', () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    expect(g.blockOf('quest.start')).toBeNull()
    expect(g.blockOf('commit:quest.start')).toBeNull()
  })

  // B072（dev/bugs/2026-12-03-B072.md）：start.rogue 照「人」（npc）查，DATA 說是流竄 AI（rogue_ai）的 id；群落居民的門（rogue_door）寫的是 rogue_ai 的 id，對得上的線載入就被濾掉。
  // M6 收尾丙組修好（start.rogue 查 rogue_ai），甲二轉正
  it('rogue 開頭的線：start.rogue 寫群落居民（流竄 AI）的 id，載入得進來（B072）', () => {
    const world = m6World()
    world.content.quest = [...(world.content.quest ?? []), {
      id: 'oth_tw6_knock', title: '披肩的人影', line: 'other', summary: '門町的一扇門。', start: { kind: 'rogue', rogue: 'rg_tw6_rel' },
      nodes: [{ id: 'n1', title: '聽她說', kind: 'story', at: { where: 'net', net: 'col_tw6_rel' }, text: '她說了很多。', success: { text: '好。', complete: 'done' } }],
      endings: [{ id: 'done', title: '聽完了' }],
    }] as never
    expect(M6_SETUPS.evergleam_door({ world }).droppedEntries).toEqual([])
  })
})
