// 驗收測試：dev/work/0ac-ui.md（cpp-ui）。待修清單 0ac。不變式 2791～2793（dev/invariants.md）。
// 2791 手機地圖分頁底下固定一條最新日誌；2792 沒有甲板時內海分頁也標穿著中的 SKIN；2793 出身卡寫出開局送的家具
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Game } from '@engine/src'
import { RULES_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { buildCreationReport, creationLimits } from '@engine/src/features/creation'
import type { CreationDraft } from '@engine/src/features/creation'
import { deckOf, deckView, wornSkin } from '@engine/src/features/deck'
import { latestLogLine } from '../../src/lib/logStrip'
import { withWornSkin } from '../../src/lib/deckView'
import { originCard } from '../../src/lib/originCard'
import { useEngine } from '../../src/stores/engine'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import netTabSrc from '../../src/dialogs/character/NetTab.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../../engine/packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function started(origin: string): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({
    seed: 7,
    setup: (st, k) => {
      const lim = creationLimits(k, st)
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
      return buildCreationReport(k, st, { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft)
    },
  })
  return g
}

describe('不變式 2791：手機地圖分頁底下固定一條最新日誌（0ac）', () => {
  const rows = [
    { time: '09:10', place: '蜂巢', summary: '你走進了店。', prose: ['長長的正文第一段'] },
    { time: '09:00', place: '蜂巢', prose: ['舊的'] },
  ]
  it('latestLogLine：新的在前，取最新一則的摘要（沒有摘要用正文第一段）；沒有日誌或沒字是 null', () => {
    expect(latestLogLine(rows)).toEqual({ meta: '09:10 · 蜂巢', text: '你走進了店。' })
    expect(latestLogLine([{ time: '1', place: 'p', prose: ['  兩\n行  '] }])?.text).toBe('兩 行')
    expect(latestLogLine([])).toBeNull()
    expect(latestLogLine([{ time: '1', place: 'p', prose: [] }])).toBeNull()
  })
  it('主畫面：只在手機的地圖分頁畫，點了切到日誌分頁；桌機（預設）display:none；顏色與間距用代幣', () => {
    expect(mainSrc).toContain("v-if=\"mobileTab === 'map' && stripLine\"")
    expect(mainSrc).toContain("@click=\"mobileTab = 'log'\"")
    expect(mainSrc).toContain('.mtabs, .logstrip { display: none; }')
    const strip = mainSrc.slice(mainSrc.indexOf('.logstrip { position: relative'), mainSrc.indexOf('.mtabs { position: relative'))
    expect(strip).toContain('var(--bg-term)')
    expect(strip).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
  })
})

describe('不變式 2792：沒有甲板的角色，內海分頁的 SKIN 也標穿著中（0ac）', () => {
  it('withWornSkin 只把穿著的那一套標成 worn，其餘不動；沒穿（null）不動', () => {
    const skins = [{ item: 'a', worn: false }, { item: 'b', worn: false }, { item: 'c', worn: true }]
    expect(withWornSkin(skins, 'b').map((s) => s.worn)).toEqual([false, true, true])
    expect(withWornSkin(skins, null)).toEqual(skins)
    expect(skins[1]!.worn).toBe(false)
  })
  it('七個出身：沒有甲板的，引擎的 skins[].worn 是 false 但 wornSkin 有；併進去之後恰好那一套標穿著中', () => {
    let noDeck = 0
    for (const origin of ORIGINS) {
      const g = started(origin)
      const id = wornSkin(g.k, g.state, 'pc')?.id ?? null
      expect(id).not.toBeNull()
      const merged = withWornSkin(deckView(g.k, g.state, 'pc').skins, id)
      expect(merged.filter((s) => s.worn).map((s) => s.item)).toEqual([id])
      if (!deckOf(g.k, g.state, 'pc').has) noDeck++
    }
    expect(noDeck).toBeGreaterThan(0)
  }, 120_000) // 正式包開七局，機器忙時超過預設 30 秒
  it('內海分頁讀 eng.deck.wornSkin（引擎的 wornSkin）併進列；store 沒有主角回 null', () => {
    expect(netTabSrc).toContain('withWornSkin(view.value?.skins ?? [], eng.deck.wornSkin())')
    expect(netTabSrc).toContain('v-for="s in skins"')
    setActivePinia(createPinia())
    expect(useEngine().deck.wornSkin()).toBeNull()
  })
})

describe('不變式 2793：出身卡寫出開局送的家具（0ac；FIX-start-bed）', () => {
  const nameOf = (id: string): string | undefined => (C.item ?? []).find((x) => x.id === id)?.name
  const base = { id: 'x', name: 'X', line: '', status: 'citizen', home: '某處' }
  it('originCard 帶 startFurniture：名稱從內容查，查不到顯示 id；沒給是空陣列', () => {
    expect(originCard(base, nameOf).startFurniture).toEqual([])
    expect(originCard(base, nameOf, ['fu_hive_foldbed', 'fu_nope']).startFurniture).toEqual([nameOf('fu_hive_foldbed'), 'fu_nope'])
    expect(nameOf('fu_hive_foldbed')).toBeTruthy()
  })
  it('正式包七個出身：每張卡都有床的名字（引擎的 startFurnitureOf 給 id）', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    void e
    for (const o of C.origin!) {
      const ids = (o.start_furniture as Array<{ id: string }> | undefined)?.map((f) => f.id) ?? []
      expect(ids.length).toBeGreaterThan(0)
      const card = originCard({ ...base, ...o } as never, nameOf, ids)
      expect(card.startFurniture.length).toBe(ids.length)
      for (const n of card.startFurniture) expect(n).not.toMatch(/^fu_/)
    }
  })
  it('建角畫面：用引擎的 creation.startFurniture 取 id，卡上多一列', () => {
    expect(newGameSrc).toContain('e.creation.startFurniture(eo.value.id)')
    expect(newGameSrc).toContain('data-origin-start-furniture')
  })
})
