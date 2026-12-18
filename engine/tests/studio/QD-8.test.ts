// QD-8：任務設計師給玩家看的錯誤字（shown）與點名名單分組。
// 不變式：3818～3818
import { describe, expect, it } from 'vitest'
import { designerErrorLines } from '../../src'
import type { WorldProblem } from '../../src'

const base = { level: 'error', source: 'load', kind: 'quest', id: 'oth_x', pack: 'p' } as const
const OUTLINE = { beats: [{ key: 'empty_bench', title: '', kind: 'story', gist: '', after: [] }, { key: 'deal', title: '談價', kind: 'check', gist: '', after: [] }] } as never
const catalog = { npcs: [], blocks: [], districts: [], sites: [], enemies: [], defeats: [], skills: [], items: [], factions: [] } as never

describe('不變式 3818：shown 不露代號與英文欄位名；line 照舊給 AI', () => {
  it('標題空的寫第 n 點與「標題」；有標題的寫標題；選項與檢定欄位中文', () => {
    const [a, b] = designerErrorLines([
      { ...base, path: 'nodes[0].title', msg: '要寫一段文字（不能是空的）。' },
      { ...base, path: 'nodes[1].options[0].check.dc', msg: 'dc 要是整數。' },
    ] as WorldProblem[], { outline: OUTLINE, catalog }, 'oth_x')
    expect(a!.shown).toBe('第 1 點 標題：要寫一段文字（不能是空的）。')
    expect(a!.line).toContain('任務點「empty_bench」')
    expect(b!.shown).toBe('第 2 點「談價」 第 1 個選項 檢定 難度：dc 要是整數。')
    expect(b!.shown).not.toMatch(/deal|options|check\b/)
  })
})
