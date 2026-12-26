// 工單 0la-C：分段委託裡讀起來像換了地方的段，改配另一張圖（DECISIONS 2026-12-19「方案甲」）。
// 出處：tools/import/commission_maps.json（逐筆寫了委託、段、新圖與理由）、tools/import/commission_maps.py；
//       正式包 engine/packs/base/pack.json（靜態讀，不開局）。重建正式包之後才會過。
// 新不變式（4277～4278）：見 dev/work/0la-c.md。
//   0la-C-1：表上的每一段，正式包裡的現實面真的是表上的圖與圖頁、和上一個現實段不是同一張圖頁；
//            圖頁上有那一段需要的標記（每條分支的入口 E、有遭遇時的守衛崗位 G、reach 目標的標記，最後一段的 reach 在 X 上）。
//   0la-C-2：沒列在表上的段維持原樣：押金第 2、3 段還在小辦公室，主管室的門、門禁密碼與保險櫃都在同一張圖上。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>

const read = (rel: string): any => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'))
const FORMAL = read('../../packs/base/pack.json') as { content: Record<string, Rec[]> }
const TABLE = read('../../../tools/import/commission_maps.json') as { overrides: Array<{ commission: string; stage: number; map: string; sheet: string; goal_at?: string; reason: string; doc: string }> }
const MAPS = new Map((FORMAL.content.special_map ?? []).map((m) => [m.id as string, m]))
const COMMISSIONS = new Map((FORMAL.content.commission ?? []).map((c) => [c.id as string, c]))

const sheetOf = (mapId: string, sheetId: string | undefined): Rec | undefined => {
  const m = MAPS.get(mapId)
  return m?.sheets.find((s: Rec) => s.id === (sheetId ?? m.sheets[0].id))
}
/** 這一段之前最近的現實段（有現實面的）。 */
const previousMeat = (c: Rec, stage: number): Rec | undefined => {
  for (let i = stage - 2; i >= 0; i--) if (c.stages[i].faces.meat) return c.stages[i].faces.meat
  return undefined
}

describe('4277 讀起來像換了地方的段：換圖，而且圖上有這一段需要的標記', () => {
  it('表上有東西，而且每一筆都寫了出處與理由', () => {
    expect(TABLE.overrides.length).toBeGreaterThan(0)
    for (const o of TABLE.overrides) {
      expect(o.doc, `${o.commission} 第 ${o.stage} 段`).toBeTruthy()
      expect(o.reason, `${o.commission} 第 ${o.stage} 段`).toBeTruthy()
    }
  })

  for (const o of TABLE.overrides) {
    it(`${o.commission} 第 ${o.stage} 段：${o.map}／${o.sheet}，和上一個現實段不同圖頁，標記齊全`, () => {
      const c = COMMISSIONS.get(o.commission)!
      expect(c, `正式包有 ${o.commission}`).toBeDefined()
      const meat = c.stages[o.stage - 1].faces.meat as Rec
      expect(meat.map).toBe(o.map)
      expect(meat.sheet).toBe(o.sheet)
      // 換圖：上一個現實段不是同一張圖的同一頁（第一段沒有上一段，不比）
      // 整件換成對得上場景的圖（v0.1.7 D16）的不是「換了地方」：前後兩段本來就可以同一頁，不比
      const prev = o.reason.includes('D16') ? undefined : previousMeat(c, o.stage)
      if (prev) expect(`${prev.map}/${prev.sheet ?? MAPS.get(prev.map)!.sheets[0].id}`).not.toBe(`${meat.map}/${meat.sheet}`)
      const def = sheetOf(meat.map, meat.sheet)!
      expect(def, `${meat.map} 有圖頁 ${meat.sheet}`).toBeDefined()
      const cells = (def.cells ?? []) as Rec[]
      // 每條分支的入口是這一頁上的 E
      for (const b of meat.branches as Rec[]) {
        expect(cells.find((x) => x.id === b.entry)?.mark, `${b.kind} 的入口 ${b.entry}`).toBe('E')
      }
      // 有遭遇要有守衛崗位
      if ((meat.encounter ?? []).length > 0) expect(cells.some((x) => x.mark === 'G'), '有遭遇的段，圖頁要有守衛崗位 G').toBe(true)
      // 走到某處的目標：標記在這一張圖上；最後一段護送的終點是出口 X
      const goal = meat.goal as Rec | undefined
      if (goal?.at) {
        const m = (MAPS.get(meat.map)!.sheets as Rec[]).flatMap((s) => s.cells ?? []).find((x: Rec) => x.id === goal.at)
        expect(m, `目標標記 ${goal.at}`).toBeDefined()
        if (goal.kind === 'reach' && o.stage === c.stages.length) expect(cells.find((x) => x.id === goal.at)?.mark).toBe('X')
      }
      if (goal?.kind === 'take') expect(cells.some((x) => x.mark === 'X'), 'take 要有撤離點 X').toBe(true)
      if (goal?.kind === 'check') expect(cells.find((x) => x.id === goal.at)?.mark).toBe('T')
    })
  }

  it('護送類的「路上」「抵達」不和前一個現實段同圖頁（十件單圖護送都換了圖）', () => {
    const ids = ['fc_honey_c_2', 'fc_maids_c_1', 'fc_rose_c_2', 'fx_chihaya_c_3', 'fx_mara_c_2', 'fx_monroe_c_move', 'pth_gunner_c_6', 'pth_pilot_c_2', 'rg_either_c_escort', 'rg_roam_c_3']
    for (const id of ids) {
      const c = COMMISSIONS.get(id)!
      c.stages.forEach((st: Rec, i: number) => {
        const meat = st.faces.meat as Rec | undefined
        const prev = meat ? previousMeat(c, i + 1) : undefined
        if (!meat || !prev) return
        expect(`${meat.map}/${meat.sheet}`, `${id} 第 ${i + 1} 段（${st.name}）`).not.toBe(`${prev.map}/${prev.sheet}`)
      })
    }
  })
})

describe('4278 沒列在表上的段維持原樣：押金的上門、收走還在小辦公室', () => {
  it('fx_lian_c_1a：第 1 段（找到人）在倉庫，第 2、3 段在小辦公室；門禁密碼的連動還指小辦公室的主管室', () => {
    const c = COMMISSIONS.get('fx_lian_c_1a')!
    expect(c.stages.map((s: Rec) => s.faces.meat.map)).toEqual(['map_warehouse', 'map_office_small', 'map_office_small'])
    expect(c.stages[1].faces.meat.goal).toEqual({ kind: 'reach', at: 'T2' })
    expect(c.stages[2].faces.meat.goal).toEqual({ kind: 'check', at: 'T1', basic: 'mechanics' })
    expect(c.links.door_code.effect).toEqual({ stage: 2, controls: ['office:c'] })
  })
})
