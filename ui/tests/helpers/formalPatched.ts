// 測試用：正式包載入時被內容驗證擋下的任務、委託（DOC-Q5 還在改 rg 任務線，pack.json 暫時載入不過），在記憶體裡剔掉再交給引擎。
// 做法照 M7-small-16：只動記憶體裡的複本，不改 engine/packs/base/pack.json、不改任務資料。
// 自己會收斂：照引擎報的「種類/id：」把被擋的整筆拿掉、重試，直到載得進來（最多 8 輪）；包本身沒問題時什麼都不剔。DOC-Q5 收尾重建之後這個檔就可以刪。
import { RULES_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { previewWorld, type WorldPack } from '@engine/src'

export const DROPPED: string[] = []

export function patchedFormal(actual: { FORMAL_BASE: WorldPack; FORMAL_CONTENT: WorldPack[] }): { FORMAL_BASE: WorldPack; FORMAL_CONTENT: WorldPack[] } {
  let content = { ...(actual.FORMAL_BASE.content as Record<string, Array<{ id: string }>>) }
  const make = (): WorldPack => ({ ...actual.FORMAL_BASE, content }) as unknown as WorldPack
  for (let round = 0; round < 8; round++) {
    try { previewWorld([], { features: allFeatures(), content: [RULES_PACK, make()] }); break } catch (e) {
      const bad = new Set<string>()
      for (const m of String((e as Error).message).matchAll(/^(\w+)\/(\S+?)：/gm)) bad.add(`${m[1]}/${m[2]}`)
      if (bad.size === 0) break
      content = Object.fromEntries(Object.entries(content).map(([k, list]) => [k, list.filter((x) => !bad.has(`${k}/${x.id}`))]))
      DROPPED.push(...bad)
    }
  }
  const FORMAL_BASE = make()
  return { FORMAL_BASE, FORMAL_CONTENT: [actual.FORMAL_CONTENT[0]!, FORMAL_BASE] }
}
