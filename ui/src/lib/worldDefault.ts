import type { WorldKind } from '../stores/engine'

/**
 * 開新局預設載哪個世界（UI-formal-load）：正式基本世界。
 * 只有建置參數 VITE_WORLD_DEFAULT 寫 demo 時是示意世界（vitest 的設定用它；0cy 之後玩家沒有示意世界的選項，測試夾具換完就拿掉）。
 */
export const worldDefaultOf = (world: string | undefined): WorldKind => {
  if (world !== undefined && world.trim().toLowerCase() === 'demo') return 'demo'
  return 'formal'
}
/** 現在這一版建置的預設（每次讀 import.meta.env，測試可以用 vi.stubEnv 改） */
export const worldDefault = (): WorldKind => worldDefaultOf(import.meta.env.VITE_WORLD_DEFAULT)

/** 世界的顯示名（開新局「世界」頁、存檔覆蓋的提醒用同一組字） */
export const WORLD_NAME: Record<WorldKind, string> = { formal: '基本世界（正式）', demo: '示意世界' }
