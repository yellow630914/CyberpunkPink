// 0ik 測試用：正式包的物品（成人道具與一般物品）。只讀 engine/packs/base/pack.json 的 item，不進遊戲。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

interface PackItem { id: string; name: string; category: string; desc?: string; tags?: string[]; uses?: number; consumable?: boolean; scene?: unknown; grade?: number; legal?: string; size?: number }
const pack = JSON.parse(readFileSync(join(__dirname, '../../../engine/packs/base/pack.json'), 'utf8')) as { content: { item: PackItem[] } }
export const PACK_JSON = { items: pack.content.item.filter((i) => i.category === 'toy') }
