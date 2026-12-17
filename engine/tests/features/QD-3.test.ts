// QD-3：任務線檢查的兩個缺口（dev/work/quest-designer-eval.md 1.4 節第 2、3 點）。
// 1. 任務結果裡 item 效果的 id 查不到，載入時要報問題（DATA 14.12：效果都在清單內、參數合法）；背包夠不夠仍然不在載入時查。
// 2. 任務線的警告字頭「任務線 <id>：」，parseProblem 要認得，警告才歸到那一筆（UI 15.2.3）。
// 內容是測試自帶的最小假資料；不讀 engine/data。不變式 3738～3740。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, WorldPack } from '../../src'
import { Game, checkEntryInPack, parseProblem } from '../../src'
import { packWarnings } from '../../src/shell/packs'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { questFeature, questProblems } from '../../src/features/quest'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const SUPPORT: ContentPack = {
  id: 'qd3_support',
  content: {
    npc: [{ id: 'npc_lian', name: '連' }],
    item: [{ id: 'it_key', name: '鑰匙', category: 'misc' }, { id: 'it_coin', name: '硬幣', category: 'misc' }],
  } as unknown as ContentPack['content'],
}

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'qd3_stubs',
  install(k) {
    for (const kind of ['enemy', 'commission', 'block', 'district', 'event']) k.content.defineKind({ kind, owner: 'qd3_stubs', ...INERT })
    k.meters.define({ kind: 'affinity', owner: 'qd3_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
  },
}

const quest = (success: Rec, extra: Rec = {}): Rec => ({
  id: 'fx_qd3', title: '測試線', summary: '給檢查用的一條線。', line: 'fixer',
  start: { kind: 'npc', npc: 'npc_lian' },
  nodes: [{ id: 'n1', title: '去見連', kind: 'story', success: { ...success, complete: 'good' } }],
  endings: [{ id: 'good', title: '收尾', reward: { set_flags: ['end_qd3_good'] } }],
  ...extra,
})

const rig = (): ReturnType<typeof makeGame>['game'] => makeGame({ features: [STUBS, questFeature], content: [SUPPORT] }).game

describe('QD-3 任務結果的 item 效果：id 查不到要報問題（不變式 3738）', () => {
  const g = rig()
  const probs = (q: Rec, phase: 'load' | 'ready' = 'ready'): string[] => questProblems(g.k, q, phase)

  it('查不到的物品 id：報問題，句子說得出任務點與 id', () => {
    const list = probs(quest({ effects: [['item', 'it_not_exist']] }))
    const hit = list.filter((m) => m.includes('it_not_exist'))
    expect(hit, list.join('\n')).toHaveLength(1)
    expect(hit[0]).toContain('fx_qd3')
    expect(hit[0]).toContain('n1')
    expect(hit[0]).toContain('查不到')
  })

  it('物件寫法、負數量（扣東西）也查', () => {
    expect(probs(quest({ effects: [{ kind: 'item', id: 'it_gone', qty: -1 }] })).join()).toMatch(/it_gone/)
  })

  it('查得到的物品（item、part 都算背包的種類）不報；扣東西不在載入時查背包夠不夠', () => {
    expect(probs(quest({ effects: [['item', 'it_key', 2], ['item', 'it_coin']] }))).toEqual([])
    expect(probs(quest({ effects: [['item', 'it_key', -5]] }))).toEqual([])
  })

  it('結局的報酬裡寫了查不到的物品，也報', () => {
    const q = quest({}, { endings: [{ id: 'good', title: '收尾', reward: { set_flags: ['end_qd3_good'], effects: [['item', 'it_ghost']] } }] })
    expect(probs(q).join()).toMatch(/it_ghost/)
  })

  it('load 階段（不查引用）不報；ready 階段才報', () => {
    expect(probs(quest({ effects: [['item', 'it_not_exist']] }), 'load')).toEqual([])
  })
})

describe('QD-3 任務線的警告歸到那一筆（不變式 3739）', () => {
  it('parseProblem 認得「任務線 <id>：」字頭；其他字頭不受影響', () => {
    expect(parseProblem('任務線 fx_lian：title 是空的（日誌上沒有名字）。')).toEqual({ kind: 'quest', id: 'fx_lian' })
    expect(parseProblem('quest/fx_lian：start.npc：查不到人 npc_x')).toEqual({ kind: 'quest', id: 'fx_lian' })
    expect(parseProblem('計數器 wall（牆）被宣告了，但沒有人推它。')).toEqual({})
    expect(parseProblem('任務線：沒有 id')).toEqual({})
  })

  it('世界編輯器 checkEntryInPack：這條任務線的警告在 self（kind、id 對），不落到「其他地方」', () => {
    const ctx = {
      tables: {},
      features: [STUBS, questFeature],
      builtin: [SUPPORT],
      packs: [] as WorldPack[],
    }
    // 沒有 title、summary：questWarnings 會各報一條
    const entry = { ...quest({}), title: '', summary: '' }
    const r = checkEntryInPack(ctx, 'mine', 'quest', entry)
    const mine = r.self.filter((p) => p.level === 'warning' && p.msg.startsWith('任務線 fx_qd3：'))
    expect(mine.length, JSON.stringify(r)).toBeGreaterThanOrEqual(2)
    for (const p of mine) { expect(p.kind).toBe('quest'); expect(p.id).toBe('fx_qd3') }
    expect(r.elsewhere.filter((p) => p.msg.startsWith('任務線 fx_qd3：'))).toEqual([])
  })
})

describe('QD-3 正式包照常載入（不變式 3740）', () => {
  it('正式世界（packs/base）嚴格載入不因為 item 檢查出錯；它的任務線警告都歸得到 quest 那一筆', () => {
    const formal = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, unknown[]> }
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: formal.content }] as never, strict: true, ai: { ai: 0 } } as never)
    expect(g.k.content.list('quest').length).toBeGreaterThan(0)
    // 正式世界有 10 筆任務結果給的是設計圖的 id（槍手、義體、母女線結局）：照樣通過，不報「查不到」
    const quest = g.k.content.list<{ id: string }>('quest').filter((q) => ['pth_gunner', 'pth_pilot', 'rg_mommy'].includes(q.id))
    expect(quest.length).toBe(3)
    const qw = packWarnings(g.k).filter((w) => w.msg.startsWith('任務線 '))
    expect(qw.length).toBeGreaterThan(0)
    for (const w of qw) expect(w.kind).toBe('quest')
  }, 120_000)
})
