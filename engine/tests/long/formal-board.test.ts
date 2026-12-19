// 正式世界的委託看板（B116 之後）：用正式包（engine/packs/base/pack.json）開局，七個出身各自的中間人，看板都要有件。
// special_map.fits 寫短碼、commission_type.id 是 ct_type_ 開頭（dev/adr/0074）；沒有修之前七個看板全是 0 件（under 的只有 salvage 兩件）。
// 放長冒煙（tests/long，不進主套件）；跑法：npx vitest run --config vitest.long.config.ts formal-board。建角照 tests/probe/formal-block.probe.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { board as fixerBoard } from '../../src/features/fixer'
import { chooseOption, eventView } from '../../src/features/director'

vi.setConfig({ testTimeout: 280_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

/** 開局之後把眼前的事件走完（開局的事件不擋看板，但先清掉免得狀態不乾淨）。 */
function clear(g: Game): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

describe('正式世界開局：七個出身的中間人看板', () => {
  for (const origin of ORIGINS) {
    it(`${origin}：看板開著、至少一件可以接`, () => {
      const g = newFormal()
      const draft = draftFor(g, origin)
      expect(creationBlocks(g.k, g.state, draft)).toEqual([])
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      clear(g)
      const fx = String((FORMAL.content.origin!.find((x) => x.id === origin) as { fixer: string }).fixer)
      // 0le-1：中間人的店有營業時間（半夢 19:00～07:00），看板在打烊時段會擋下；開局後的鐘點不一定開著，挑一個開著的鐘點再看（同 formal-full-game 的 acceptMeat）
      for (let h = 0; h < 24 && !fixerBoard(g.k, g.state, fx).open; h++) g.state.time = { ...g.state.time, hour: h, minute: 0 }
      const view = fixerBoard(g.k, g.state, fx)
      expect(view.open, `${fx}：${view.reason ?? ''}`).toBe(true)
      expect(view.offers.length, `${fx} 的看板是空的（${view.problems.join('；')}）`).toBeGreaterThan(0)
    })
  }

  it('正式包載入的警告裡，沒有「fits 都不含」的委託類型，除了已知的抹黑（smear，B118 補資料；補了之後這個例外拿掉）', () => {
    const g = newFormal()
    const w = g.contentWarnings().filter((x: string) => /^commission_type\/.*fits/.test(x))
    console.log('fits warnings', w)
    expect(w).toEqual([])
  })
})
