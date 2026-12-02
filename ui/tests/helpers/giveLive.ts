// 測試用：讓主角開得了直播——開好的頻道（幾百訂閱）加一顆內建錄影的義眼（M5-ui-live 的示意包做的事，這裡給自帶最小假資料的測試用）。
// LIVE_PACK 是要一起載入的最小內容（一個感測器零件、一張錄影義眼的設計圖）。
import type { ContentPack } from '@engine/src'
import { toMinutes } from '@engine/src'

type Rec = Record<string, unknown>
interface Eng {
  state: { pc: string | null; actors: Record<string, { ext: Rec }>; time: Parameters<typeof toMinutes>[0] }
  commit(r: { summary: string; changes: never[] }): string | null
}

export const LIVE_PACK: ContentPack = {
  id: 'ui_test_live',
  content: {
    part: [{ id: 'pt_l_lens', name: '感測器', type: 'sensor', material: 'mech', brand: 'star', grade: 2, price: 300, legal: 'free', cells: 1, stats: {}, weight: 0.5, size: 1, state: 'new' }],
    blueprint: [{ id: 'bp_l_eye', kind: 'cyberware', name: '錄影義眼', desc: '測試。', brand: 'star', grade: 2, legal: 'free', price: 500, size: 1, weight: 1, slot: 'eye', invasiveness: 'light', sink_cost: 1, effects: [{ stat: 'rec_grade', amount: 2 }], require: [{ type: 'sensor' }], optional: [], stock: { sensor: 'pt_l_lens' } }],
  },
} as unknown as ContentPack

/** 開好頻道（400 訂閱）、裝上錄影義眼；回傳 null 成功 */
export function giveLive(e: Eng, o: { channel?: boolean; eye?: boolean } = {}): string | null {
  const pc = e.state.pc
  if (!pc) return '還沒有主角。'
  if (o.eye !== false) {
    const raw = e.state.actors[pc]!.ext.cyber as { pieces?: Rec[] } | undefined
    const pieces = [...(Array.isArray(raw?.pieces) ? raw!.pieces.filter((p) => p.slot !== 'eye') : []), { uid: 'E_L', bp: 'bp_l_eye', kind_of: 'blueprint', slot: 'eye', parts: { sensor: 'pt_l_lens' }, sink: 1, at: 0, registered: true }]
    const why = e.commit({ summary: '錄影義眼', changes: [{ op: 'actor.ext', id: pc, key: 'cyber', value: { ...(raw ?? {}), pieces } }] as never[] })
    if (why) return why
  }
  if (o.channel !== false) {
    return e.commit({
      summary: '開頻道',
      changes: [{ op: 'channel.open', name: '夜班之後', at: toMinutes(e.state.time) }, { op: 'meter', kind: 'subs', key: '_', set: 400 }] as never[],
    })
  }
  return null
}
