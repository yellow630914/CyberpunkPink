// fix-long T8（dev/work/fix-long.md；玩家回饋②）：街上的擺設（引擎的 scenery）看得出那一格有東西，但不像擋路的格子，也不寫「過不去」。
// 正式包的那一條要重建正式包之後才會過（和 engine/tests/data/fix-long-T8-street-walk.test.ts 一樣）。
import { describe, expect, it } from 'vitest'
import { CELL_TRAITS, Sheet, isStreetMapKind } from '@engine/src/core/grid/model'
import { FORMAL_BASE } from '../../src/data/formal'
import { BLOCKED_CELL, SCENERY_CELL, cellInfo, rideCellOf } from '../../src/lib/worldView'
import { markLegend } from '../../src/lib/commissionView'
import gridMapSrc from '../../src/components/GridMap.vue?raw'

type Rec = Record<string, any>
const grid = (kind: string) => ({ cells: [[kind]], at: [9, 9], size: [1, 1], sheet: 's', people: [], here: { uses: [] } }) as never
const WORLD = { facilities: [], exits: [], facility: null } as never
const look = (kind: string) => cellInfo(0, 0, grid(kind), WORLD)

describe('fix-long T8：街上的擺設的畫法', () => {
  it('和空的街道不一樣，寫「擺設」；不是任何一種擋路的樣子，也沒有「過不去」', () => {
    expect(CELL_TRAITS.scenery!.walk).toBe(true)
    const v = look('scenery')
    expect(v).toEqual(SCENERY_CELL)
    expect(v).not.toEqual(look('ground'))
    expect(v.title).toBe('擺設')
    expect(v.mark && v.tint).toBeTruthy()
    expect(Object.values(BLOCKED_CELL).map((b) => b.kind)).not.toContain(v.kind)
    expect(gridMapSrc).toContain(`.k-${v.kind} {`)
    expect(rideCellOf('scenery')).toEqual(SCENERY_CELL)
    expect(BLOCKED_CELL.scenery).toBeUndefined()
  })

  it('圖例：擺設不算掩體；玩家的世界包沒寫圖例的 o、O 照舊畫成擋路的', () => {
    expect(markLegend([['scenery', 'ground']])).toEqual([])
    expect(look('half_cover').title).toBe('半掩體（過不去）')
    expect(look('cover').title).toBe('掩體（過不去）')
  })

  it('正式包：每一張街區圖上寫「過不去」的只剩水', () => {
    const titles = new Set<string>()
    let props = 0
    for (const m of (FORMAL_BASE.content as Rec).special_map as Rec[]) {
      if (!isStreetMapKind(m.kind)) continue
      for (const def of m.sheets) {
        const sh = new Sheet(def)
        for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) {
          const kind = sh.kindAt(x, y)
          if (kind === 'scenery') props++
          const t = look(kind).title
          if (t?.includes('過不去')) titles.add(t)
        }
      }
    }
    expect([...titles].sort()).toEqual(['水（過不去）'])
    expect(props).toBe(193)
  })
})
