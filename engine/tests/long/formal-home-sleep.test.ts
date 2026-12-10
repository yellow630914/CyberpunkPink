// 長冒煙：正式世界七個出身開局都能在家睡覺、家有地圖（IMP-57；待修清單 0i）。
// 每個出身：建角 → 開局的住處有自己寫的版面（介面讀的是 layoutOf，不是內建的預設）→ 進門（家的格子地圖開得起來、站在大門）→ 睡一覺（時間往前、回復）→ 出門。
// 另外：九個住處每一級的版面都過資料檢查（layoutProblems）、版面讀得到（homeLayout）。
// 用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）；固定種子、AI 關閉。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-home-sleep

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { defOfRow, enterBlock, enterDraft, exitBlock, exitDraft, footprint, hereUses, homeLayout, homeView, insideOf, layoutOf, layoutProblems, maxLevelOf, readHome, roomsView, shopKinds } from '../../src/features/home'
import type { Base } from '../../src/features/home'
import { sleepBlock, sleepDraft } from '../../src/features/rest'
import { leaveHome } from '../helpers/leaveHome'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function newFormal(): Game {
  return new Game({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    strict: true,
    ai: { ai: 0 },
  } as never)
}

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
  const origin0 = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = origin0?.favor?.choose_one?.[0]
  const sg = (g.k.content.get<{ id: string; suggested?: { gear?: Array<{ id: string; qty?: number }>; bridge?: string } }>('origin', origin))?.suggested
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}),
  } as CreationDraft
}

describe('正式世界的家（IMP-57）', () => {
  it('九個住處每一級都有自己的版面，過資料檢查', () => {
    const g = newFormal()
    const res = FORMAL.content.residence ?? []
    expect(res.length).toBe(9)
    for (const r of res as Array<{ id: string; level: number; layouts?: Record<string, string> }>) {
      const e = g.k.content.get('residence', r.id)
      expect(layoutProblems(g.k, e as never), r.id).toEqual([])
      for (let lv = Math.max(1, r.level); lv <= maxLevelOf(r as never); lv++) {
        const base = { residence: r.id } as never
        expect(layoutOf(g.k, base, lv), `${r.id} ${lv} 級沒有自己的版面（介面讀 layoutOf）`).not.toBeNull()
        const map = homeLayout(g.k, base, lv)
        expect(map?.kind, `${r.id} ${lv} 級`).toBe('home')
      }
    }
  })

  for (const origin of ORIGINS) {
    it(`出身 ${origin}：開局的家有地圖，進得了門，睡得了覺`, () => {
      const g = newFormal()
      const draft = draftFor(g, origin)
      expect(creationBlocks(g.k, g.state, draft)).toEqual([])
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })

      // 家：排第一的住處，版面是住處自己寫的
      const bases = homeView(g.k, g.state)
      expect(bases.length, '開局沒有住處').toBeGreaterThan(0)
      const home = bases[0]!
      expect(home.has_layout, `${home.id} 沒有版面`).toBe(true)
      const b = readHome(g.state).bases[home.id]!
      expect(layoutOf(g.k, b, b.level), `${home.id} 第 ${b.level} 級沒有自己寫的版面（介面會顯示「還沒有畫好地圖」）`).not.toBeNull()
      const map = homeLayout(g.k, b, b.level)!
      expect(map.kind).toBe('home')
      expect(map.sheets[0]!.layout.length).toBeGreaterThan(0)

      // 0cg：開局人就在家裡面、站在大門；先出門（出門時出身線的開頭那一幕彈出來就略過），再照原本的流程進門
      expect(insideOf(g.state)?.base).toBe(home.id)
      leaveHome(g)
      expect(insideOf(g.state)).toBeNull()

      // 睡覺：不進門也能睡（站在住處的設施上）
      expect(sleepBlock(g.k, g.state)).toBeNull()

      // 進門：家的格子地圖開起來、站在大門
      expect(enterBlock(g.k, g.state)).toBeNull()
      g.commit(enterDraft(g.k, g.state))
      const inside = insideOf(g.state)
      expect(inside?.base).toBe(home.id)
      const grid = g.gridView()
      expect(grid).not.toBeNull()
      const door = map.sheets[0]!.cells!.find((c) => c.mark === 'E')!
      expect(grid!.at).toEqual(door.at)

      // 在家睡一覺：時間往前
      const before = JSON.stringify(g.state.time)
      g.commit(sleepDraft(g.k, g.state))
      expect(JSON.stringify(g.state.time)).not.toBe(before)

      // 出門（睡醒可能先跳居家事件，眼前有事就先不出門；出得了就要真的出去）
      if (exitBlock(g.k, g.state) === null) {
        g.commit(exitDraft(g.k, g.state))
        expect(insideOf(g.state)).toBeNull()
      }
    })
  }
})

// ---- 店面種類（IMP-59；DOWNTIME 7.11） ----
describe('正式世界的店面種類（IMP-59）', () => {
  const KINDS = ['bar', 'clinic', 'doll', 'relay', 'workshop']

  /** 把住處當成三級的樣子（只給 shopKinds 讀：等級、區、住處 id）。 */
  const level3 = (g: Game, residence: string): Base => {
    const r = g.k.content.get<{ id: string; district: string; block: string }>('residence', residence)!
    const base = readHome(g.state).bases[Object.keys(readHome(g.state).bases)[0]!]!
    return { ...base, id: residence, residence, district: r.district, block: r.block, level: 3, max_level: 3, construction: null, store: undefined, shop: undefined } as Base
  }

  it('正式包有店面種類五種（出處 DOWNTIME 7.11）', () => {
    const rows = (FORMAL.content.shop_kind ?? []) as Array<{ id: string; name: string; fitting: number; base: number; districts?: string[] }>
    expect(rows.map((r) => r.id).sort()).toEqual([...KINDS].sort())
    const by = Object.fromEntries(rows.map((r) => [r.id, r]))
    expect([by.bar!.fitting, by.clinic!.fitting, by.doll!.fitting, by.relay!.fitting, by.workshop!.fitting]).toEqual([8000, 15000, 20000, 10000, 6000])
    expect([by.bar!.base, by.clinic!.base, by.doll!.base, by.relay!.base, by.workshop!.base]).toEqual([600, 900, 1500, 200, 500])
    expect(by.relay!.districts, '轉播站任何區都行').toBeUndefined()
    expect(by.doll!.districts).toEqual(['kabuki42'])
  })

  it('三級住處列得出可開的店面種類（錢夠的話）', () => {
    const g = newFormal()
    const draft = draftFor(g, 'hive')
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
    g.state.money.cred = 1_000_000
    const res = (FORMAL.content.residence ?? []) as Array<{ id: string; max_level?: number; level?: number; shop_ok?: string[] }>
    const lv3 = res.filter((r) => (r.max_level ?? r.level ?? 0) >= 3)
    expect(lv3.map((r) => r.id).sort()).toEqual(['rs_glass_shore_villa', 'rs_hive_high_unit', 'rs_kabuki42_lower_flat', 'rs_rustbelt_garage'])
    // 使用者 2026-12-09 裁決的 shop_ok（DOWNTIME 7.11）
    const WANT: Record<string, string[]> = {
      rs_hive_high_unit: ['bar', 'clinic', 'relay', 'workshop'],
      rs_kabuki42_lower_flat: ['bar', 'clinic', 'doll', 'relay'],
      rs_rustbelt_garage: ['relay', 'workshop'],
      rs_glass_shore_villa: ['bar', 'clinic', 'doll', 'relay'],
    }
    for (const r of lv3) {
      expect([...(r.shop_ok ?? [])].sort(), `${r.id} 的 shop_ok`).toEqual(WANT[r.id])
      const all = shopKinds(g.k, g.state, level3(g, r.id))
      // 每一處都列得出五種（不能開的有原因）
      expect(all.map((o) => o.id).sort(), r.id).toEqual([...KINDS].sort())
      for (const o of all) if (!o.ok) expect(o.why, `${r.id} ${o.id}`).toBeTruthy()
      // shop_ok 以外的種類一定擋住
      for (const o of all.filter((x) => !WANT[r.id]!.includes(x.id))) expect(o.ok, `${r.id} 不能開 ${o.id}`).toBe(false)
      // shop_ok 裡的種類一定開得了：住處明寫的種類蓋過「能開在」的區限制（IMP-59 審定）
      for (const o of all.filter((x) => WANT[r.id]!.includes(x.id))) expect(o.ok, `${r.id} 開得了 ${o.id}：${o.why}`).toBe(true)
    }
    // 不受區限制的種類，打通戶與下城公寓一定開得了
    const okIds = (id: string): string[] => shopKinds(g.k, g.state, level3(g, id)).filter((o) => o.ok).map((o) => o.id)
    expect(okIds('rs_hive_high_unit').sort()).toEqual(['bar', 'clinic', 'relay', 'workshop'])
    expect(okIds('rs_kabuki42_lower_flat').sort()).toEqual(['bar', 'clinic', 'doll', 'relay'])
  })
})

// ---- 開局送的床（FIX-start-bed；使用者 2026-12-09；dev/adr/0083；不變式 2757；CHARACTER 2.3 節「開局的家具」） ----
// 七個出身開局：家裡主室已經擺著那個出身的床，進門站在床旁邊列得出「睡一覺」，睡得了；背包裡沒有那張床。
const START_BED: Record<(typeof ORIGINS)[number], string> = {
  hive: 'fu_hive_foldbed', corp: 'fu_bunk', nomad: 'fu_capsule', pleasure: 'fu_futon', oldport: 'fu_mattress', sakura: 'fu_futon', under: 'fu_mattress',
}

describe('正式世界開局送的床（FIX-start-bed）', () => {
  it('七個出身的資料都寫了 start_furniture，是有 furniture 欄位、功能是床的物品', () => {
    const items = new Map((FORMAL.content.item ?? []).map((e) => [e.id as string, e as { furniture?: { function?: unknown } }]))
    const origins = FORMAL.content.origin as Array<{ id: string; start_furniture?: Array<{ id: string; room?: string }>; kit_free?: Array<{ id: string }> }>
    expect(origins.map((o) => o.id).sort()).toEqual([...ORIGINS].sort())
    for (const o of origins) {
      const want = START_BED[o.id as (typeof ORIGINS)[number]]
      expect(o.start_furniture, `${o.id} 的 start_furniture`).toEqual([{ id: want }])
      const f = items.get(want)?.furniture
      expect(f, `${want} 不是家具`).toBeDefined()
      expect([f!.function].flat(), `${want} 不是床`).toContain('bed')
      // 家具不寫在白給裡（白給只收物品與 SKIN）
      expect((o.kit_free ?? []).map((x) => x.id), `${o.id} 的 kit_free 不該有家具`).not.toContain(want)
    }
  })

  for (const origin of ORIGINS) {
    it(`出身 ${origin}：開局家裡主室擺著 ${START_BED[origin]}，站旁邊列得出睡一覺，背包裡沒有它`, () => {
      const g = newFormal()
      const draft = draftFor(g, origin)
      expect(creationBlocks(g.k, g.state, draft)).toEqual([])
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      const bed = START_BED[origin]

      // 家裡主室有那張床（只有它一件），沒有進背包、也不是待擺放
      const home = readHome(g.state).bases[readHome(g.state).main!]!
      expect(home.furniture.map((r) => r.item), `${origin} 家裡的家具`).toEqual([bed])
      const main = roomsView(g.k, g.state, home.id).find((r) => r.zone === 'm') // 每個住處的第一間房（主室；防空室叫主廳）
      expect(main?.furniture.map((f) => f.item), `${origin} 的主室`).toEqual([bed])
      expect(g.state.inventory.filter((s) => s.id === bed), `${origin} 的背包不該有 ${bed}`).toEqual([])
      expect(home.pending).toEqual([])

      // 進門（0cg：開局已經在家裡，先出門再進），站到床旁邊的一格：列得出睡一覺
      leaveHome(g)
      expect(enterBlock(g.k, g.state)).toBeNull()
      g.commit(enterDraft(g.k, g.state))
      const row = readHome(g.state).bases[home.id]!.furniture[0]!
      const fp = footprint(defOfRow(g.k, row), row.rot)
      const around: Array<[number, number]> = []
      for (let dy = 0; dy < fp.h; dy++) around.push([row.x - 1, row.y + dy], [row.x + fp.w, row.y + dy])
      for (let dx = 0; dx < fp.w; dx++) around.push([row.x + dx, row.y - 1], [row.x + dx, row.y + fp.h])
      const stood = around.find((p) => p[0] >= 0 && p[1] >= 0 && g.gridMove(p).status === 'applied')
      expect(stood, `${origin}：床旁邊沒有站得到的格子`).toBeDefined()
      expect(hereUses(g.k, g.state).map((u) => [u.id, u.item])).toContainEqual(['sleep', bed])

      // 睡一覺：時間往前
      expect(sleepBlock(g.k, g.state)).toBeNull()
      const before = JSON.stringify(g.state.time)
      g.commit(sleepDraft(g.k, g.state))
      expect(JSON.stringify(g.state.time)).not.toBe(before)
    })
  }
})
