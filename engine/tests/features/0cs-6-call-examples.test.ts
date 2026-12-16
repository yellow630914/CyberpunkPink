// 驗收測試：0cs-6A 稱呼範例（內容種類 call_example 與視圖 callExamples）。
// 工單：dev/work/0cs-6-call-examples.md（「6A 引擎」的驗收 1～4；名稱照該檔「介面（0cs 第 0 波定）」）。
// 不變式 3658：範例只是可以點的字，不是白名單——玩家存的稱呼只看字數（≤ CALL_MAX），任意內容原樣存、原樣交給 AI（personFor、注入配方的 relations）；
//   範例被內容篩選關掉，同樣的字玩家照樣存得進去、照樣原樣用（最高準則的回歸測試）。
// 6A 已完成，從 pending 搬進主套件。整張的驗收（讀正式包）在 0cs-6-call-examples.pack.test.ts。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Game, ReportDraft } from '../../src'
import { ContentError } from '../../src'
import { CALL_MAX, callExamples, callNamesBlock, callNamesDraft, callNamesOf } from '../../src/features/npcs'
import { personFor } from '../../src/shell/ai/people'
import { CITY_PC, makeWorldGame, roundTrip } from '../../src/testkit'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>

const NPC = 'npc_tw_friend'

// 三種 side 各至少一筆；分兩組、組裡照 order；一筆帶成人細項的標籤（cs_kink）
const EXAMPLES: Rec[] = [
  { id: 'call_cs_senpai', name: '前輩', side: 'them', text: '前輩', group: '敬稱', order: 2 },
  { id: 'call_cs_boss', name: '老闆', side: 'them', text: '老闆', group: '敬稱', order: 1 },
  { id: 'call_cs_kitty', name: '小貓', side: 'me', text: '小貓', group: '暱稱', order: 1 },
  { id: 'call_cs_dear', name: '親愛的', side: 'both', text: '親愛的', group: '暱稱', order: 2 },
  { id: 'call_cs_master', name: '主人', side: 'both', text: '主人', group: '暱稱', order: 3, tags: ['cs_kink'] },
]
const pack = (list: Rec[] = EXAMPLES): ContentPack => ({ id: 'cs_call', content: { call_example: structuredClone(list) } as unknown as ContentPack['content'] })
const world = (o: { list?: Rec[]; contentOff?: string[] } = {}): Game =>
  // pc: CITY_PC：工廠做的主角沒有橋參數，第一次讀檔會被補上（save.repair），roundTrip 前後的狀態才不會不一樣
  makeWorldGame({ content: [pack(o.list)], pc: CITY_PC as never, ...(o.contentOff ? { patch: { rules: { contentOff: o.contentOff } as never } } : {}) }).game

const draft = (changes: ReportDraft['changes'], action = 'test.give'): ReportDraft => ({
  kind: 'action', action, location: { district: 'tw_hive' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
/** 認識這個人（效果 meet，內建來源）。 */
function know(g: Game, id: string): void {
  const r = g.k.effects.resolve([{ kind: 'meet', npc: id } as never], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  if (r.errors.length) throw new Error(r.errors.join('；'))
  g.commit(draft(r.changes))
}
/** 注入配方的 relations 那一行（交給 AI 的人物資料）。 */
const relationsRow = (g: Game, id: string): string => g.k.prompts.data.get('relations')!.rows(g.state, { task: 'relate', target: 'relate', who: [id], adult: false, scan: '' } as never)[0] ?? ''

// ===================================================================================================================

describe('1. callExamples：side、排序', () => {
  it('them 列出 them 與 both；me 列出 me 與 both；照 group（第一次出現的順序）、再照 order 排；形狀 { id, text, group }', () => {
    const g = world()
    expect(callExamples(g.k, g.state, 'them')).toEqual([
      { id: 'call_cs_boss', text: '老闆', group: '敬稱' },
      { id: 'call_cs_senpai', text: '前輩', group: '敬稱' },
      { id: 'call_cs_dear', text: '親愛的', group: '暱稱' },
      { id: 'call_cs_master', text: '主人', group: '暱稱' },
    ])
    expect(callExamples(g.k, g.state, 'me').map((e) => e.id)).toEqual(['call_cs_kitty', 'call_cs_dear', 'call_cs_master'])
  })

  it('沒寫 group 的排在最後（group 是 null）；沒寫 order 的排在組裡最後、再照 id', () => {
    const g = world({ list: [...EXAMPLES, { id: 'call_cs_z', name: '阿Z', side: 'them', text: '阿Z' }, { id: 'call_cs_y', name: '阿Y', side: 'them', text: '阿Y', group: '敬稱' }] })
    const them = callExamples(g.k, g.state, 'them')
    expect(them.map((e) => e.id)).toEqual(['call_cs_boss', 'call_cs_senpai', 'call_cs_y', 'call_cs_dear', 'call_cs_master', 'call_cs_z'])
    expect(them.at(-1)).toEqual({ id: 'call_cs_z', text: '阿Z', group: null })
  })

  it('沒有任何範例：空陣列', () => {
    const g = world({ list: [] })
    expect(callExamples(g.k, g.state, 'them')).toEqual([])
  })
})

describe('2. 載入錯誤', () => {
  it('text 超過 CALL_MAX 字、空字串；side 不認得；id 不是 call_ 開頭 → ContentError（訊息指出欄位）', () => {
    const bad = (e: Rec, field: RegExp) => {
      expect(() => world({ list: [e] })).toThrow(ContentError)
      expect(() => world({ list: [e] })).toThrow(field)
    }
    bad({ id: 'call_cs_long', name: '長', side: 'them', text: '長'.repeat(CALL_MAX + 1) }, /text/)
    bad({ id: 'call_cs_empty', name: '', side: 'them', text: '' }, /text/)
    bad({ id: 'call_cs_side', name: '你', side: 'you', text: '你' }, /side/)
    bad({ id: 'cs_noprefix', side: 'them', text: '你' }, /call_/)
    // 剛好 CALL_MAX 字可以
    expect(() => world({ list: [{ id: 'call_cs_max', name: '滿', side: 'me', text: '滿'.repeat(CALL_MAX) }] })).not.toThrow()
  })
})

describe('3. 內容篩選', () => {
  it('標籤被玩家關掉的範例不列', () => {
    const g = world({ contentOff: ['cs_kink'] })
    expect(callExamples(g.k, g.state, 'them').map((e) => e.id)).not.toContain('call_cs_master')
    expect(callExamples(g.k, g.state, 'me').map((e) => e.id)).toEqual(['call_cs_kitty', 'call_cs_dear'])
  })
})

describe('4. 不變式 3658：玩家寫的稱呼原樣存、原樣交給 AI（最高準則）', () => {
  // 不在範例裡、任意內容的字（標點、角括號、引號、符號、空白），長度剛好在 CALL_MAX 以內
  const RAW_THEM = '<主子>&"♡" ！'
  const RAW_ME = '　小狗狗 ~*'

  it('不在範例裡的任意稱呼：callNamesBlock 不擋；存進去、callNamesOf 原樣回來；存讀之後一樣', () => {
    const g = world()
    know(g, NPC)
    expect(RAW_THEM.length).toBeLessThanOrEqual(CALL_MAX)
    expect(callExamples(g.k, g.state, 'them').map((e) => e.text)).not.toContain(RAW_THEM)
    expect(callNamesBlock(g.state, NPC, { call_them: RAW_THEM, call_me: RAW_ME })).toBeNull()
    g.commit(callNamesDraft(g.k, g.state, NPC, { call_them: RAW_THEM, call_me: RAW_ME }))
    expect(callNamesOf(g.state, NPC)).toEqual({ call_them: RAW_THEM, call_me: RAW_ME })
    roundTrip(g, '稱呼')
    expect(callNamesOf(g.state, NPC)).toEqual({ call_them: RAW_THEM, call_me: RAW_ME })
  })

  it('交給 AI 的人物資料原樣：personFor 的 call_them、call_me；relations 那一行「你叫他「…」」「他叫你「…」」', () => {
    const g = world()
    know(g, NPC)
    g.commit(callNamesDraft(g.k, g.state, NPC, { call_them: RAW_THEM, call_me: RAW_ME }))
    expect(personFor(g.state, NPC)).toMatchObject({ id: NPC, call_them: RAW_THEM, call_me: RAW_ME })
    const row = relationsRow(g, NPC)
    expect(row).toContain(`你叫他「${RAW_THEM}」`)
    expect(row).toContain(`他叫你「${RAW_ME}」`)
  })

  it('範例被內容篩選關掉（主人）：玩家自己打同樣的字照樣存得進去、照樣原樣交給 AI', () => {
    const g = world({ contentOff: ['cs_kink'] })
    know(g, NPC)
    expect(callExamples(g.k, g.state, 'them').map((e) => e.text)).not.toContain('主人')
    expect(callNamesBlock(g.state, NPC, { call_them: '主人' })).toBeNull()
    g.commit(callNamesDraft(g.k, g.state, NPC, { call_them: '主人' }))
    expect(callNamesOf(g.state, NPC).call_them).toBe('主人')
    expect(personFor(g.state, NPC).call_them).toBe('主人')
    expect(relationsRow(g, NPC)).toContain('你叫他「主人」')
  })

  it('callNamesBlock 的規則沒變：只看字數（CALL_MAX + 1 擋下，原因照舊）', () => {
    const g = world()
    know(g, NPC)
    expect(callNamesBlock(g.state, NPC, { call_them: 'y'.repeat(CALL_MAX + 1) })).toBe(`「你怎麼叫對方」最多 ${CALL_MAX} 個字。`)
    expect(callNamesBlock(g.state, NPC, { call_them: 'y'.repeat(CALL_MAX) })).toBeNull()
  })
})
