// FIX-ui-3 0aa（dev/work/FIX-ui-3.md；dev/adr/0077 的後續；不變式 2726）：建角提交時，出身白給的預設化身 skin_default_avatar 開局穿上（actor.ext.deck.skin）；
//   選的飾品不自動戴（維持現狀）。用正式包（engine/packs/base/pack.json 疊在規則包上），七個出身各開一局。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { deckOf, deckView, wornSkin } from '../../src/features/deck'
import { gearOf } from '../../src/features/gear'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

function draftFor(g: Game, origin: string, suggested: boolean): CreationDraft {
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
  const o = C.origin!.find((x) => x.id === origin)!
  const favor = o.favor?.choose_one?.[0]
  const sg = suggested ? o.suggested : undefined
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}) } as CreationDraft
}
const started = (origin: string, suggested: boolean): Game => {
  const g = newFormal()
  g.newGame({ seed: 7, setup: (st, k) => buildCreationReport(k, st, draftFor(g, origin, suggested)) })
  return g
}

describe('不變式 2726：開局穿上預設化身（ext.deck.skin）', () => {
  for (const origin of ORIGINS) {
    for (const suggested of [false, true]) {
      it(`${origin}（${suggested ? '建議組合' : '只有白給'}）：穿著 skin_default_avatar，背包裡也有那一疊`, () => {
        const g = started(origin, suggested)
        expect((g.state.actors.pc!.ext.deck as Rec).skin).toBe('skin_default_avatar')
        expect(wornSkin(g.k, g.state, 'pc')?.id).toBe('skin_default_avatar')
        // 有甲板的出身，內海分頁的 SKIN 列也標「穿著中」（沒有甲板時 deckOf 的 skin 是 null，是既有行為；穿著與否以 wornSkin 為準）
        if (deckView(g.k, g.state, 'pc').decks !== undefined && deckOf(g.k, g.state, 'pc').has) expect(deckView(g.k, g.state, 'pc').skins.find((s) => s.item === 'skin_default_avatar')?.worn).toBe(true)
        expect(g.state.inventory.find((s) => s.id === 'skin_default_avatar')?.qty).toBe(1)
      })
    }
  }
  it('穿上預設化身不動甲板其餘的記載（槽、腳本）', () => {
    const g = started('hive', true)
    const d = g.state.actors.pc!.ext.deck as Rec
    expect(Array.isArray(d.slots)).toBe(true)
    expect(Array.isArray(d.scripts)).toBe(true)
  })
  it('選的飾品不自動戴（維持現狀）：開局 acc 格沒有選的戒指與耳環', () => {
    const g = started('pleasure', true)
    const acc = (gearOf(g.state, 'pc') as Rec).acc as Rec | undefined
    const worn = Object.values(acc ?? {}).filter(Boolean) as string[]
    for (const ref of worn) {
      const item = C.item!.find((i) => i.id === ref)
      expect(item?.category === 'accessory' && !(item.tags ?? []).some((t: string) => t.startsWith('acc:')), `${ref} 不是自動戴的飾品`).toBe(false)
    }
  })
})
