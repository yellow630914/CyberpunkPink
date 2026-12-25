// 0h9（dev/work/0h9-partner-whereabouts.md）的畫面部分。新不變式 3084：
//   ③ 點跟著人走的任務列：說她現在在哪（引擎的 whereNowView），在這一塊走到她旁邊或她的設施、在別的街區走向通往她那邊的出口；查不到說不在；
//   ④ 這塊街區沒有任務標記時，右欄仍列進行中任務的下一步（日誌裡開著、有寫在哪的任務點）；
//   ⑤ 城市地圖點區，右欄的選擇（target）與地圖的選擇同步。
// 純函式直接測；元件看原始碼（畫面行為在瀏覽器驗）。
import { describe, expect, it } from 'vitest'
import type { QuestLogGroup } from '@engine/src/features/quest'
import { NEXT_STEPS_MAX, nextStepMarkers } from '../../src/lib/questNext'
import MainSrc from '../../src/screens/MainScreen.vue?raw'
import CityMapSrc from '../../src/components/CityMap.vue?raw'
import CityDialogSrc from '../../src/dialogs/CityDialog.vue?raw'


describe('0h9④：沒有標記時的下一步', () => {
  const log = (): QuestLogGroup[] => [{
    line: 'main' as never, name: '主線',
    quests: [
      { id: 'q1', title: '琥珀的桌子', summary: '', line: 'main' as never, status: 'active', since: 1, day: null, new: false, seen: true, done: [], missed: [], open: [
        { node: 'n1', title: '去半夢', where: { kind: 'npc', id: 'npc_amber', name: '跟著 琥珀', hint: '平常：19:00～03:00 在半夢' } },
        { node: 'n2', title: '沒寫在哪', where: null },
        { node: 'n3', title: '期限緊', where: { kind: 'block', id: 'b_x', name: '某街區' }, deadline: { kind: 'days', remaining_days: 1, urgent: true } as never },
      ] },
      { id: 'q2', title: '舊事', summary: '', line: 'main' as never, status: 'done', since: null, day: 3, new: false, seen: true, open: [{ node: 'z', title: '不列', where: { kind: 'block', id: 'b', name: 'b' } }], done: [], missed: [] },
    ],
  }]
  it('進行中的任務點都列（沒寫在哪的也列，v0.1.6 S4）；形狀同地圖標記（回報點）；緊的標紅；完成的不列', () => {
    const rows = nextStepMarkers(log())
    expect(rows.map((m) => m.node)).toEqual(['n1', 'n2', 'n3'])
    expect(rows[0]).toMatchObject({ quest: 'q1', role: 'report', status: 'active', title: '琥珀的桌子：去半夢' })
    expect(rows[0]!.where.hint).toBe('平常：19:00～03:00 在半夢')
    expect(rows[2]!.status).toBe('urgent')
  })
  it('最多 NEXT_STEPS_MAX 列；沒有任務是空的', () => {
    const many: QuestLogGroup[] = [{ line: 'main' as never, name: '主線', quests: [{ ...log()[0]!.quests[0]!, open: Array.from({ length: 9 }, (_, i) => ({ node: `n${i}`, title: `t${i}`, where: { kind: 'block' as const, id: 'b', name: 'b' } })) }] }]
    expect(nextStepMarkers(many)).toHaveLength(NEXT_STEPS_MAX)
    expect(nextStepMarkers([])).toEqual([])
  })
  it('MainScreen：下一步一節 data-quest-next 一直列（0hi：這塊街區已經有標記的任務點不重複，其餘照列），點一列走 pickMarker（0jw：只說在哪，不走）', () => {
    expect(MainSrc).toContain('nextStepMarkers(e.quest.log(), NEXT_STEPS_MAX, ')
    expect(MainSrc).not.toContain("questRows.value.length > 0 ? [] : ")
    expect(MainSrc).toMatch(/data-quest-next[\s\S]{0,400}QuestMarkerList :items="nextRows" @pick="pickMarker"/)
  })
})

describe('0h9⑤：城市地圖點區右欄跟著', () => {
  it('CityMap 點區 emit go（區、街區）；CityDialog 的 @go 更新右欄的 target，也回頭同步地圖選的區', () => {
    expect(CityMapSrc).toContain("emit('go', id, (here ?? d.blocks[0]!).id)")
    expect(CityMapSrc).toContain('watch(() => props.pickedDistrict')
    expect(CityDialogSrc).toContain('@go="pick"')
    expect(CityDialogSrc).toContain(':picked-district="target?.district ?? preset?.id ?? null"')
    expect(CityDialogSrc).toContain('function pick(d: string, block: string) { target.value = { district: d, block } }')
  })
})
