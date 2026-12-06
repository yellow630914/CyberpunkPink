import type { Feature, GridKernel, WorldPack } from '@engine/src'
import { RULES_PACK } from '@engine/data'
import { planArrive } from '@engine/src/features/world'
import base from '@engine/packs/base/pack.json'

/**
 * 正式基本世界（UI-formal-load；dev/work/AUDIT-base-kinds.md 4.2）：engine/packs/base/pack.json，
 * 由 tools/import/build_all.py 從設計書轉出來（約 3.5 MB、4700 筆），規則包疊在它下面。
 * 引擎讀的是普通的世界包（role base）；介面只負責把它交給 Game 的 content。
 * 檔案很大，型別用 unknown 轉一次：不讓 TypeScript 去推整份 JSON 的型別。
 */
export const FORMAL_BASE = base as unknown as WorldPack
/** 正式世界的內建包（照疊的順序）：規則包、正式基本世界 */
export const FORMAL_CONTENT: WorldPack[] = [RULES_PACK, FORMAL_BASE]

/**
 * 開新局站在哪：正式世界裡標了 `start: true` 的住處（residence）所在的街區（引擎的 home 功能同時把主角記成租著它）。
 * 引擎目前不替開局決定「人站在哪」（只有 home 記住處），所以這一小段由介面接上：只讀內容、用引擎公開的 planArrive，不下任何判斷。
 * 找不到起始住處（例如玩家的包沒開、基本世界被換掉）就不動位置。
 */
export function formalStartFeature(): Feature {
  return {
    id: 'formal_start',
    install(kernel) {
      const k = kernel as unknown as GridKernel
      k.hooks.on('game.new', 'formal_start', ({ state }) => {
        const home = k.content.list<{ id: string; block?: string }>('residence').find((r) => (r as { start?: boolean }).start === true)
        return home?.block ? planArrive(k, state, home.block).changes : undefined
      })
    },
  }
}
