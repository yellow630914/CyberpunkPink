// @vitest-environment node
// 不變式 4450：還沒看過的格子上，進行中任務的目的地照樣標在走路用的地圖上；還沒接的開頭不標，也不說那一格是什麼（使用者 2026-12-23）。
import { describe, expect, it } from 'vitest'
import { createPinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { QuestMarker } from '@engine/src/features/quest'
import GridMap from '../../src/components/GridMap.vue'
import type { CellView, FogState } from '../../src/components/GridMap.vue'
import { foggedGoal, markerLayout } from '../../src/lib/questView'

const here = { map: 'm', sheet: 's' }
const mark = (quest: string, role: 'start' | 'report', status = 'active'): QuestMarker =>
  ({ quest, role, status, priority: 'quest', title: quest, where: { kind: 'block', id: 'b', name: '街' }, at: { map: 'm', sheet: 's', x: 1, y: 0 } }) as unknown as QuestMarker
const group = (...l: QuestMarker[]) => markerLayout(l, here).cells['1,0']!
const draw = (fog: FogState, cell: CellView) => renderToString(createSSRApp({ render: () => h(GridMap, { w: 2, h: 1, cell: (x: number) => (x === 1 ? cell : { kind: 'floor' }) as CellView, fog: (x: number) => (x === 1 ? fog : 'visible') as FogState, label: '圖' }) }).use(createPinia()))

describe('不變式 4450：霧裡的任務目的地', () => {
  it('只給進行中的目的地：開頭不標、數量不算開頭；急的照標', () => {
    expect(foggedGoal(group(mark('甲', 'start', 'available')))).toBeNull()
    const g = foggedGoal(group(mark('甲', 'start', 'available'), mark('乙', 'report', 'urgent')))!
    expect(g.quest).toEqual({ icon: 'report', count: 1, urgent: true })
    expect(g.title).toBe('接著：乙\n（還沒看過的地方）')
  })
  it('地圖畫出標記，那一格是什麼不畫', async () => {
    const html = await draw('hidden', { ...foggedGoal(group(mark('乙', 'report')))!, icon: 'i-shop', mark: '店' } as CellView)
    expect(html).toContain('data-in-fog')
    expect(html).toContain('接著：乙')
    expect(html).not.toContain('店')
  })
  it('對照：霧裡沒有任務的格子什麼都不畫，說明也不給', async () => {
    const html = await draw('hidden', { kind: 'floor', mark: '店', title: '阿蓮雜貨' } as CellView)
    expect(html).not.toContain('data-quest-mark')
    expect(html).not.toContain('阿蓮雜貨')
  })
})
