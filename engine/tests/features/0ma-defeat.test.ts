// 驗收測試：工單 0ma「戰敗事件」的引擎部分（dev/work/fix-2026-12-23.md 第二波；dev/reports/verify/V-C4.md C4-038、C4-047、C4-048）。
// 資料部分（匯入與內容）在 0ma-defeat.pack.test.ts 與 tools/import/tests/test_0ma_defeat.py。
// 規格：ENEMIES 第 6 節、COMBAT_SYSTEM 8.3 節（選事件的順序）；使用者 2026-12-23：同勢力有好幾件符合時照種子亂數挑。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { acceptDefeat, defeatFeature, defeatOf } from '../../src/features/defeat'
import { playSkipped } from '../../src/features/defeat/body'
import { pick, resolveDefeatRef } from '../../src/features/defeat/choose'
import type { PickOpts } from '../../src/features/defeat/choose'
import type { DefeatEventEntry } from '../../src/features/defeat/model'
import { TEST_COMBAT, makeBattleGame, makeGame, observed, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>
const FEATURES = [defeatFeature, TEST_COMBAT]
const ev = (id: string, over: Rec = {}): Rec => ({
  id, name: id, kind: 'k', factions: [], fails_commission: false, versions: { default: { text: '你醒了。', effects: [] } }, ...over,
})
const PACK = {
  id: 'ma_test',
  content: {
    faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }, { id: 'nora', name: '野良', short: '野良', class: 'street' }],
    defeat_event: [
      ev('df_a1', { factions: ['hizakura'], kind: 'arrest' }),
      ev('df_a2', { factions: ['hizakura'], kind: 'tuning' }),
      ev('df_net', { factions: ['hizakura'], kind: 'pinned', net: true }),
      ev('df_off', { factions: ['nora'], tags: ['pc_unwilling'] }),
      ev('df_on', { factions: ['nora'] }),
      ev('df_lace', { kind: 'polluted' }),
      ev('df_ghost', { kind: 'polluted', foes: ['en_ghost'] }),
      ev('df_deep', { kind: 'polluted', foes: [] }),
      ev('df_x1', { kind: 'taken' }),
      ev('df_x2', { kind: 'taken' }),
      ev('df_generic', { kind: 'generic', default: true }),
    ],
  },
} as unknown as ContentPack

const game = () => makeGame({ features: FEATURES, content: [PACK], seed: 3 }).game
/** 一百個骰值各選一次，回傳選到哪幾件（排序）。 */
function picked(g: ReturnType<typeof game>, o: Omit<PickOpts, 'roll'>): string[] {
  const out = new Set<string>()
  for (let i = 0; i < 100; i++) out.add(pick(g.k, g.state, { ...o, roll: (i + 0.5) / 100 })!.entry.id)
  return [...out].sort()
}

describe('不變式 4496 戰敗事件：同一層有好幾件符合時照骰值挑一件（C4-048）', () => {
  it('勢力層：兩件都抽得到；標 net 的只在內海打輸時進抽籤；通用的與別的勢力的不進', () => {
    const g = game()
    expect(picked(g, { faction: 'hizakura' })).toEqual(['df_a1', 'df_a2'])
    expect(picked(g, { faction: 'hizakura', net: true })).toEqual(['df_a1', 'df_a2', 'df_net'])
  })

  it('同一個骰值選到同一件（存檔重讀不會換一件）', () => {
    const g = game()
    for (const roll of [0.01, 0.37, 0.5, 0.99]) expect(pick(g.k, g.state, { faction: 'hizakura', roll })!.entry.id).toBe(pick(g.k, g.state, { faction: 'hizakura', roll })!.entry.id)
  })

  it('內容篩選關掉的那一件不進抽籤，抽另一件（不掉到通用的）', () => {
    const g = game()
    g.state.rules.contentOff = ['pc_unwilling']
    expect(picked(g, { faction: 'nora' })).toEqual(['df_on'])
  })

  it('種類：沒有勢力的好幾件也照骰值挑', () => {
    expect(picked(game(), { enemies: ['taken'] })).toEqual(['df_x1', 'df_x2'])
  })

  it('種類：寫 foes 的只有指名的敵人贏了才優先；空陣列只用 id 指名', () => {
    const g = game()
    expect(picked(g, { enemies: ['polluted'] })).toEqual(['df_lace'])
    expect(picked(g, { enemies: ['polluted'], winners: ['en_other'] })).toEqual(['df_lace'])
    expect(picked(g, { enemies: ['polluted'], winners: ['en_ghost'] })).toEqual(['df_ghost'])
    expect(resolveDefeatRef(g.k, 'df_deep')!.id).toBe('df_deep')
    expect(picked(g, { event: 'df_deep' })).toEqual(['df_deep'])
  })

  it('foes、net 的格式：foes 要是敵人 id 的陣列、net 要是布林', () => {
    const k = game().k
    expect(k.content.validate('defeat_event', [ev('df_bad', { foes: 'en_a' })]).join('\n')).toMatch(/foes/)
    expect(k.content.validate('defeat_event', [ev('df_bad', { net: 1 })]).join('\n')).toMatch(/net/)
    expect(k.content.validate('defeat_event', [ev('df_ok', { foes: [], net: true })])).toEqual([])
  })
})

describe('不變式 4498 戰敗選項可以分成功程度決定要不要在這一段結束（C4-038，ends_on）', () => {
  const two = (ends: Rec): DefeatEventEntry => ev('df_two', {
    versions: { default: { text: 't', stages: [
      { options: [{ id: 'try', text: '試', check: ['bargaining', 10], outcomes: {}, ...ends }] },
      { options: [{ id: 'next', text: '下一段', outcomes: { any: [] } }] },
    ] } },
  }) as unknown as DefeatEventEntry
  const path = (g: ReturnType<typeof game>, e: DefeatEventEntry, i: number): { degree: string; path: string[] } => {
    const r = playSkipped(g.k as never, g.state, e, 'default', { roll: true, purpose: `p/${i}` })
    if (typeof r === 'string') throw new Error(r)
    return { degree: r.timeline[0]!.roll!.degree, path: r.path }
  }

  it('擲到清單裡的成功程度就停在這一段，其他的照常進下一段', () => {
    const g = game()
    const e = two({ ends_on: ['critical', 'success'] })
    const seen = new Set<string>()
    for (let i = 0; i < 80; i++) {
      const r = path(g, e, i)
      seen.add(r.degree)
      expect(r.path, r.degree).toEqual(r.degree === 'critical' || r.degree === 'success' ? ['try'] : ['try', 'next'])
    }
    expect(seen.has('success') && (seen.has('fail') || seen.has('fumble'))).toBe(true)
  })

  it('ends: true 不分成敗都停；沒寫的照常進下一段', () => {
    const g = game()
    for (let i = 0; i < 20; i++) {
      expect(path(g, two({ ends: true }), i).path).toEqual(['try'])
      expect(path(g, two({}), i).path).toEqual(['try', 'next'])
    }
  })

  it('ends_on 寫錯（不是成功程度、空陣列）載入時擋下', () => {
    for (const bad of [['great'], [], 'success']) {
      const pack = { id: 'ma_bad', content: { defeat_event: [two({ ends_on: bad })] } } as unknown as ContentPack
      expect(() => makeGame({ features: FEATURES, content: [pack] }), JSON.stringify(bad)).toThrow(/ends_on/)
    }
  })
})

describe('不變式 4497 劫囚的空檔與供出雇主的旗標只活到這一場戰敗結束（C4-047）', () => {
  const temp = (key: string): Rec => ({ kind: 'flag', key, value: true })
  const pack = { id: 'ma_temp', content: {
    faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }],
    defeat_event: [ev('df_t', { factions: ['hizakura'], versions: { default: { text: 't', effects: [temp('rescue_window'), temp('sold_out_client')] } } }), ev('df_generic', { kind: 'generic', default: true })],
  } } as unknown as ContentPack

  it('上一場留下來的旗標在打輸的那一刻清掉；這一場立的在接受之後清掉', async () => {
    const { game: g } = makeBattleGame({ features: FEATURES, content: [pack], battle: 'hopeless', seed: 2, patch: { rules: { defeatView: 'never' } as never } })
    g.state.battle!.origin.faction = 'hizakura'
    g.state.flags.rescue_window = true
    g.state.flags.sold_out_client = true
    playOut(g)
    await observed(g, () => g.finishBattle())
    expect(defeatOf(g.state)!.event).toBe('df_t')
    expect(g.state.flags.rescue_window).toBeUndefined()
    expect(g.state.flags.sold_out_client).toBeUndefined()
    g.commit(acceptDefeat(g.k, g.state))
    expect(g.state.flags.rescue_window).toBeUndefined()
    expect(g.state.flags.sold_out_client).toBeUndefined()
  })
})
