// 0cy 2C-a：正式世界加假服務商的內容（測試專用）。
// store 的正式世界沒有假服務商（fakeProvider 為 null），但 newGame 傳 testProvider 會走「核心包加測試自帶內容」的路徑；
// 所以把正式內容（規則包、正式基本世界）裡核心包已經有的筆（同種類同 id）拿掉，當 testContent 傳進去，
// 就得到「完整的正式世界、AI 開著時回合格的假回應」。用法：
//   e.newGame({ seed, draft, testContent: FORMAL_FAKE_CONTENT, testProvider: new FakeProvider() })
import type { ContentPack } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { FORMAL_CONTENT } from '../../src/data/formal'

type Table = Record<string, Array<{ id?: string }>>
const core = CORE_PACK.content as unknown as Table
const have = (kind: string): Set<string> => new Set((core[kind] ?? []).map((r) => String(r.id)))

export const FORMAL_FAKE_CONTENT: ContentPack[] = FORMAL_CONTENT.map((p) => ({
  ...p,
  content: Object.fromEntries(Object.entries(p.content as unknown as Table).map(([kind, rows]) => {
    const dup = have(kind)
    return [kind, dup.size === 0 ? rows : rows.filter((r) => !dup.has(String(r.id)))]
  })),
})) as unknown as ContentPack[]
