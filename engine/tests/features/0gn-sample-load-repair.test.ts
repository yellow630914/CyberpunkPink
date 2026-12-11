// 0gn（dev/work/0gn-sample-load-repair.md）：讀檔修復（world 的 save.loaded）遇到「存檔站的那張地圖這份內容裡沒有」要略過，不讓整份存檔讀不進來。
// 根因：repairStreetPosition 的 gridHere 在 try 之外，查不到地圖就丟錯，reloadState 把它當「修復失敗」擋下讀檔。不變式：(待編號)。

import { describe, expect, it } from 'vitest'
import { makeWorldGame } from '../../src/testkit'
import { arrive } from '../../src/features/world'
import { repairStreetPosition } from '../../src/features/world/repair'
import { clone } from '../../src/core'

type File = { state: { maps: { at: { map: string; sheet: string } | null; instances: Record<string, { def: string; gen?: unknown }> }; location: { block?: string } } }

function stood() {
  const { game: g } = makeWorldGame()
  g.commit(arrive(g.k, g.state, 'tw_market'))
  expect(g.state.maps.at).not.toBeNull()
  return g
}

describe('0gn：讀檔修復找不到地圖時略過', () => {
  it('存檔站的地圖這份內容裡沒有：讀檔成功、world 不修；repairStreetPosition 回 undefined', () => {
    const g = stood()
    const file = JSON.parse(g.save('manual', 't')) as File
    const inst = file.state.maps.instances[file.state.maps.at!.map]!
    expect(inst.gen).toBeUndefined()
    inst.def = 'm_ghost' // 換包、少了功能之後：實例記的地圖定義查不到
    expect(g.load(JSON.stringify(file))).toBeNull()
    // 別的功能的修復（例：橋參數）照常；world 的不動位置
    const ops = g.state.reports.filter((r) => r.action === 'save.repair').flatMap((r) => r.changes.map((c) => (c as { op: string }).op))
    expect(ops.filter((o) => o.startsWith('map.') || o.startsWith('location'))).toEqual([])
    expect(g.state.maps.at).toEqual(file.state.maps.at)
    expect(repairStreetPosition(g.k, clone(g.state))).toBeUndefined()
  })

  it('照舊：在街區上卻不在格子地圖上（舊的壞存檔）仍會被修回街區入口', () => {
    const g = stood()
    const file = JSON.parse(g.save('manual', 't')) as File
    file.state.maps.at = null
    expect(g.load(JSON.stringify(file))).toBeNull()
    expect(g.state.maps.at).not.toBeNull()
    expect(g.state.reports.filter((r) => r.action === 'save.repair')).toHaveLength(1)
  })
})
