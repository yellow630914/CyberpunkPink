import type { WorldKind } from '../stores/engine'
import { demoDefaultOf } from './demoDefault'

/**
 * 開新局預設載哪個世界（UI-formal-load）：正式基本世界。
 * 兩種情況預設成示意世界：建置參數 VITE_WORLD_DEFAULT 寫 demo（測試的設定用它，舊的畫面測試都是在示意世界上寫的），
 * 或介面示意版（VITE_DEMO_DEFAULT 開著，見 demoDefault.ts）。玩家照樣可以在開新局的「世界」頁切換。
 */
export const worldDefaultOf = (world: string | undefined, demo: string | undefined): WorldKind => {
  if (world !== undefined && world.trim().toLowerCase() === 'demo') return 'demo'
  if (world !== undefined && world.trim().toLowerCase() === 'formal') return 'formal'
  return demoDefaultOf(demo) ? 'demo' : 'formal'
}
/** 現在這一版建置的預設（每次讀 import.meta.env，測試可以用 vi.stubEnv 改） */
export const worldDefault = (): WorldKind => worldDefaultOf(import.meta.env.VITE_WORLD_DEFAULT, import.meta.env.VITE_DEMO_DEFAULT)

/** 世界的顯示名（開新局「世界」頁、存檔覆蓋的提醒用同一組字） */
export const WORLD_NAME: Record<WorldKind, string> = { formal: '基本世界（正式）', demo: '示意世界' }
