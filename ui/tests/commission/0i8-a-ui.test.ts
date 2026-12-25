// 0i8 A 半的畫面（委託、副本）：batch3～6 重驗的新發現。不變式 3166～3174：見 dev/work/0i8-a.md 第三節。
// 純函式與原始碼的接線：★ 在霧裡也畫、副本地圖只留 ★ 那一個目標或人質、攻與談共用入口的預覽、連動用掉了路還在的說法、
// 接案前的報酬與預付、「警戒 +1　設為 0」只留 +1、內海戰敗的標題。

import { describe, expect, it } from 'vitest'
import type { Change, Report } from '@engine/src'
import { payLine, linkWhere, runCellKind, markLegend } from '../../src/lib/commissionView'
import { previewLayers } from '../../src/lib/commissionFlow'
import { logEntryOf, withoutMeterReset } from '../../src/lib/engineView'
import gridSrc from '../../src/components/GridMap.vue?raw'
import combatSrc from '../../src/screens/CombatScreen.vue?raw'
import takeSrc from '../../src/components/commission/TakePanel.vue?raw'
import hereSrc from '../../src/components/commission/RunHere.vue?raw'
import questSrc from '../../src/dialogs/QuestDialog.vue?raw'
import stageSrc from '../../src/components/commission/StageDialog.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

describe('0i8 副本地圖：多個 T 與 & 只留 ★ 那一個', () => {
  it('有 ★ 時，不是 ★ 的目標與人質格畫成地板；★ 那一格照舊；沒有 ★ 照引擎給的', () => {
    expect(runCellKind('target', false, true)).toBe('floor')
    expect(runCellKind('hostage', false, true)).toBe('floor')
    expect(runCellKind('target', true, true)).toBe('target')
    expect(runCellKind('hostage', true, true)).toBe('hostage')
    expect(runCellKind('target', false, false)).toBe('target')
    expect(runCellKind('wall', false, true)).toBe('wall')
    // 圖例跟著：被當成地板的 T、& 不再列在圖例上
    const kinds = [['floor', 'target', 'hostage'], ['wall', 'floor', 'floor']].map((row, y) => row.map((k, x) => runCellKind(k, x === 1 && y === 0, true)))
    expect(markLegend(kinds).map((l) => l.mark)).toEqual(['T'])
  })

  it('主畫面的副本地圖用它（格子與圖例）', () => {
    expect(mainSrc).toContain('runCellKind(')
  })
})

describe('0i8 ★ 在霧裡也畫出來', () => {
  it('GridMap 的 hidden 格子也有 ly-star（只畫 ★，其餘的層不畫）', () => {
    expect(gridSrc).toMatch(/v-else-if="c\.l\?\.star" class="ly-star in-fog"/)
  })
})

describe('0i8 預覽地圖：攻與談共用同一個入口格', () => {
  it('同一格的幾條路合成一個標籤（攻談），滑過任何一條都亮，提示寫全部的路', () => {
    const at: [number, number] = [4, 8]
    const p = { entries: [{ branch: 'assault', marker: 'E3', at, scouted: false }, { branch: 'talk', marker: 'E3', at, scouted: false }, { branch: 'stealth', marker: 'E2', at: [0, 2] as [number, number], scouted: false }], guards: [], goal: null }
    const lab = (id: string): string => ({ assault: '攻', talk: '談', stealth: '潛' } as Record<string, string>)[id]!
    const hoverAssault = previewLayers(p, 'assault', lab, (id) => id)(4, 8)
    expect(hoverAssault?.entry).toMatchObject({ label: '攻談', hot: true })
    expect(hoverAssault?.entry?.title).toContain('assault')
    expect(hoverAssault?.entry?.title).toContain('talk')
    expect(previewLayers(p, 'talk', lab, (id) => id)(4, 8)?.entry?.hot).toBe(true)
    expect(previewLayers(p, 'stealth', lab, (id) => id)(4, 8)?.entry?.hot).toBe(false)
    expect(previewLayers(p, 'stealth', lab, (id) => id)(0, 2)?.entry).toMatchObject({ label: '潛', hot: true })
  })

  it('預覽下面的說明照這一段真的有的路寫，不固定寫「攻、潛、談」', () => {
    expect(stageSrc).toContain('入口（{{ entryKinds }}）')
    expect(stageSrc).not.toContain('入口（攻、潛、談）')
  })

  it('手機上預覽地圖高度小於外框，下半不再被切掉', () => {
    expect(stageSrc).toContain('--pv-fit: 26dvh')
    expect(stageSrc).toContain('min(62dvh, var(--pv-fit, 62dvh))')
  })
})

describe('0i8 連動：效果用掉了、後面還有路', () => {
  const row = (o: Partial<Parameters<typeof linkWhere>[0]>) => ({ id: 'l', name: '找到藏款', type: 'open', from: 1, face: 'net', stage: 1, effect: {}, used: true, route_stages: [], opinion_stages: [], ...o }) as Parameters<typeof linkWhere>[0]
  it('用掉了而且後面的階段還有借它走的路：分開講；沒有路就只說用掉了；沒用掉不加', () => {
    expect(linkWhere(row({ route_stages: [2] }))).toContain('效果用掉了；第 2 階段還能借它走一條路')
    expect(linkWhere(row({ route_stages: [] }))).toContain('（用掉了）')
    expect(linkWhere(row({ used: false, route_stages: [2] }))).not.toContain('用掉')
    // 長局第二輪 L12 ⑨：後面還有會算它的輿論戰，列出是哪幾場；自己另有效果的那一階段照寫
    expect(linkWhere(row({ used: false, opinion_stages: [2, 3] }))).toBe('第 1 階段・內海面拿到，對第 2、3 階段的輿論戰')
    expect(linkWhere(row({ used: false, stage: 2, effect: { stage: 2, alert_start: -5 }, opinion_stages: [3] }))).toContain('第 2 階段、第 3 階段的輿論戰')
  })
})

describe('0i8 接案前的報酬與預付', () => {
  it('payLine 寫報酬、預付比例與金額、尾款、評價加減；沒有預付寫沒有預付', () => {
    // 0ik①：預設任務線的委託不看評價，畫面不寫「看評價加減」；規則有加減（rating_bonus）才寫
    expect(payLine({ reward: 190, pct: 30, advance: 57, balance: 133 })).toBe('報酬 C$190：接下就先付 30%（C$57），尾款 C$133；做完照這個數字入帳，不看評價。')
    expect(payLine({ reward: 190, pct: 30, advance: 57, balance: 133, rating_bonus: { S: 0.2, A: 0.1, C: -0.1 } })).toBe('報酬 C$190：接下就先付 30%（C$57），尾款 C$133；做完看評價加減（S +20%、A +10%、C −10%）。')
    expect(payLine({ reward: 1440, pct: 0, advance: 0, balance: 1440 })).toContain('沒有預付')
    expect(payLine({ reward: 12000, pct: 30, advance: 3600, balance: 8400 })).toContain('C$12,000')
  })

  it('任務視窗的單一動作與選項都顯示它', () => {
    expect(questSrc).toContain('data-quest-pay')
    expect(questSrc.match(/payLine\(/g)?.length).toBe(2)
  })
})

describe('0i8 日誌：同一份報告「警戒 +1　設為 0」只留 +1', () => {
  const at = { map: 'm4' }
  it('先加減、後設值的同一個量表，後面那筆設值不顯示；單獨的設值（開地圖的起始警戒）照常', () => {
    const add = { op: 'meter', kind: 'alert', key: 'm4', delta: 1 } as Change
    const reset = { op: 'meter', kind: 'alert', key: 'm4', set: 0 } as Change
    const start = { op: 'meter', kind: 'alert', key: 'm9', set: 15 } as Change
    expect(withoutMeterReset([add, reset])).toEqual([add])
    expect(withoutMeterReset([start])).toEqual([start])
    expect(withoutMeterReset([add, { op: 'meter', kind: 'alert', key: 'm5', set: 3 } as Change])).toHaveLength(2)
    expect(at.map).toBe('m4')
  })

  it('logEntryOf 吃它：describe 只看到 +1', () => {
    const report = {
      id: 'r1', kind: 'system', action: 'x', time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } }, location: {}, party: [], timeline: [],
      changes: [{ op: 'meter', kind: 'alert', key: 'm4', delta: 1 }, { op: 'meter', kind: 'alert', key: 'm4', set: 0 }], outcome: { result: 'ok', summary: '做了一件事。' },
    } as unknown as Report
    const seen: Change[][] = []
    logEntryOf(report, (c) => { seen.push(c); return c.map((x) => ((x as { set?: number }).set !== undefined ? '警戒 設為 0' : '警戒 +1')) })
    expect(seen[0]).toHaveLength(1)
  })

  it('擲骰的名字：基本功 0 級時骰值沒有那一項，拍上帶的 skill_name 補上（機械不再寫成技術）', () => {
    const report = {
      id: 'r2', kind: 'action', action: 'commission.check', time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } }, location: {}, party: [],
      timeline: [{ layer: 'meat', tag: 'commission.roll', text: '在保險櫃動手', data: { skill: 'mechanics', skill_name: '機械', dc: 12 }, roll: { dice: '1d20', natural: 13, parts: [{ label: '技術', value: -1, source: 'attr' }], total: 12, dc: 12, degree: 'success', verdict: 'ok', margin: 0 } }],
      changes: [], outcome: { result: 'ok', summary: '成功。' },
    } as unknown as Report
    expect(logEntryOf(report, () => []).roll?.skill).toBe('機械')
    // 有基本功那一項就用它的；都沒有名字時退回屬性名
    const withSkill = JSON.parse(JSON.stringify(report))
    withSkill.timeline[0].roll.parts.push({ label: '機械', value: 2, source: 'skill' })
    expect(logEntryOf(withSkill, () => []).roll?.skill).toBe('機械')
    const bare = JSON.parse(JSON.stringify(report))
    delete bare.timeline[0].data.skill_name
    expect(logEntryOf(bare, () => []).roll?.skill).toBe('技術')
  })
})

describe('0i8 其他畫面句子', () => {
  it('接案頁：不在店裡時右邊不再寫「不肯見你」', () => {
    expect(takeSrc).not.toContain('她不肯見你。')
    expect(takeSrc).toContain('現在見不到')
  })

  it('內海的戰敗頁標題寫「內海戰鬥」，不寫「現實戰鬥」', () => {
    expect(combatSrc).toContain("defeatNet.value ? '內海戰鬥' : '現實戰鬥'")
  })

  it('守衛卡的「先動手」用引擎給的原因（不再寫死 null）', () => {
    expect(hereSrc).toContain(':reason="m.ask" data-ask-guard')
  })

  it('「任務等待中」不再貼在左下角（蓋住狀態列與縮小後的階段底欄）', () => {
        expect(questSrc).toMatch(/\.qbadge \{[^}]*left: 50%; transform: translateX\(-50%\);[^}]*bottom: calc\(var\(--space-5\) \+ var\(--stage-bar-h, 44px\)\)/) // 0ik：改放正中，不蓋右欄
    expect(stageSrc).toContain('min-height: var(--stage-bar-h, 44px)')
  })
})
