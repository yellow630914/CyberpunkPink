// L5 地圖：給畫面的這一張圖（gridView）。原本在 walk.ts；M6-people-core（dev/adr/0023 P4）加了「站在圖上的人」，
// 要用 people.ts 的 gridPeople，而 people.ts 要用 walk.ts 的 gridHere／sightHere：拆成這一檔，免得 walk.ts 與 people.ts 互相 import。

import type { GameState, MarkerDef } from '../types'
import type { GridDir } from './model'
import { GRID_DIRS } from './model'
import { passBlock } from './pass'
import type { PeopleOpt, PersonHere } from './people'
import { peopleIn } from './people'
import type { GridKernel, GridUse } from './registry'
import { gridHere, sightHere } from './walk'

export interface GridView {
  map: string
  sheet: string
  name: string
  /** 這張地圖定義的 kind（block、street、home、ride、subnet……）：介面認車廂與家用它（dev/adr/0023 P4） */
  kind: string
  size: [number, number]
  at: [number, number]
  /** 這一刻看得多遠（sightHere：圖的預設與照明的回答；M6-sites-core）。畫面要畫「光照得到的範圍」用它 */
  sight: number
  /** 每一格：看過的給種類，沒看過的是 null */
  cells: Array<Array<string | null>>
  /** 站的這一格的標記與現在能做的事（走到了就列出來，按了才做） */
  here: { marker: MarkerDef | null; uses: GridUse[]; zone?: string }
  /** 四個方向走不走得過去；走不過去的寫原因 */
  moves: Record<GridDir, string | null>
  /**
   * 站在這張圖上、看得到的人（gridPeople 裡 seen 的；照 gridPeople 的順序）。畫面畫人只讀這裡；
   * 不在視野裡的人不給（不劇透位置；不變式 1321）。同一格好幾個人時畫一個加角標。
   */
  people: Array<Pick<PersonHere, 'id' | 'name' | 'at' | 'role' | 'by' | 'dist' | 'near'>>
}

/** gridView 的選項：PeopleOpt，加上站的那一格沒有標記時要列的事（外殼給：這一塊、這一間的任務點；v0.1.7 C3）。沒給就是空的。 */
export interface GridViewOpt extends PeopleOpt {
  placeUses?: () => GridUse[]
}

/**
 * 給畫面的：現在這一張圖看過的格子、站的位置、這一格能做的事、四個方向能不能走、看得到的人。
 * o.people：同一份狀態已經算好的 gridPeople（0cc；見 PeopleOpt），沒給就自己算；結果一樣。
 */
export function gridView(k: GridKernel, state: GameState, o: GridViewOpt = {}): GridView | null {
  const here = gridHere(k, state)
  if (!here) return null
  const { sheet, at, sheetState } = here
  const marker = sheet.markerAt(at.x, at.y) ?? null
  const cells = Array.from({ length: sheet.h }, (_, y) => Array.from({ length: sheet.w }, (_, x) => (sheetState.seen[y]?.[x] === '1' ? sheet.kindAt(x, y) : null)))
  const zone = sheet.zoneAt(at.x, at.y)
  const people = peopleIn(k, state, o).filter((p) => p.seen).map((p) => ({ id: p.id, name: p.name, at: [p.at[0], p.at[1]] as [number, number], ...(p.role ? { role: p.role } : {}), by: p.by, dist: p.dist, near: p.near }))
  return {
    map: at.map, sheet: at.sheet, name: sheet.def.name, kind: here.map.kind, size: [sheet.w, sheet.h], at: [at.x, at.y], sight: sightHere(k, here), cells,
    here: { marker, uses: marker ? k.grid.listUses(here, marker) : (o.placeUses?.() ?? []), ...(zone ? { zone } : {}) },
    moves: Object.fromEntries(Object.entries(GRID_DIRS).map(([dir, [dx, dy]]) => [dir, passBlock(here, at.x + dx, at.y + dy)])) as Record<GridDir, string | null>,
    people,
  }
}
