// 驗收測試：dev/work/M7-small-al-p.md（P：匯入的酒館預設條目改字與還原；不變式 1920～1923）。
// AL（「先不管」）停在核心的介面，沒有程式，所以這裡沒有它的測試（見工單第二節）。
// 最高準則：不做任何內容檢查；這裡只驗位置、欄位與格式，不比對任何文字「合不合適」。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  FakeProvider, ST_LIMITS, applyStImport, blankPromptset, editStEntry, exportPromptset, importSt, readImported, restoreStEntry, sanitizePromptset, stEditedIds,
} from '../../src'
import type { Promptset } from '../../src'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const E = (id: string, text: string, o: Rec = {}): Rec => ({ id, name: id, role: 'system', text, on: true, place: 'front', ...o })
const HISTORY: Rec = { id: 'chatHistory', name: 'Chat History', role: 'system', text: '', on: true, place: 'front', marker: 'chatHistory' }
const withBlock = (entries: Rec[]): Promptset => ({ ...blankPromptset('測試'), imported: { name: '測試預設', on: true, entries, sampling: {} } } as Promptset)
const entriesOf = (s: Rec): Rec[] => s.imported.entries
const entry = (s: Rec, id: string): Rec => entriesOf(s).find((e) => e.id === id)!
const ok = (r: ReturnType<typeof editStEntry>): Rec => {
  if (!r.ok) throw new Error(r.reason)
  return r.set as Rec
}

// =================================================================================================================================
describe('1920：改字只動這一條，第一次記原文', () => {
  it('第一次改記 orig；再改不動 orig；改回原文拿掉 orig；原物件不動', () => {
    const base = withBlock([E('A', '原文 A'), E('B', '原文 B')])
    const before = JSON.stringify(base)
    const s1 = ok(editStEntry(base, 'A', '第一次改'))
    expect(entry(s1, 'A').text).toBe('第一次改')
    expect(entry(s1, 'A').orig).toBe('原文 A')
    expect(entry(s1, 'B')).toEqual(entry(base, 'B'))
    const s2 = ok(editStEntry(s1 as Promptset, 'A', '第二次改'))
    expect(entry(s2, 'A').text).toBe('第二次改')
    expect(entry(s2, 'A').orig).toBe('原文 A')
    const s3 = ok(editStEntry(s2 as Promptset, 'A', '原文 A'))
    expect(entry(s3, 'A').text).toBe('原文 A')
    expect('orig' in entry(s3, 'A')).toBe(false)
    expect(JSON.stringify(base)).toBe(before)
  })

  it('其他欄位（開關、角色、位置、分組）不變', () => {
    const base = withBlock([E('G', '字', { on: false, role: 'user', place: { depth: 2 }, group: { name: '主文風', exclusive: true } })])
    const e = entry(ok(editStEntry(base, 'G', '新字')), 'G')
    expect(e).toMatchObject({ on: false, role: 'user', place: { depth: 2 }, group: { name: '主文風', exclusive: true }, text: '新字', orig: '字' })
  })
})

// =================================================================================================================================
describe('1921：不做內容檢查，只擋格式', () => {
  it('HTML、script、巨集、前後空白、空字串、換行原樣收', () => {
    const base = withBlock([E('A', 'x')])
    for (const t of ['<b>粗</b><script>alert(1)</script>', '{{user}} 遇見 {{char}} {{random::a::b}}', '  前後有空白\n\n', '', '\t', '<<<|catgodml|menu:天氣:雨>>>']) {
      expect(entry(ok(editStEntry(base, 'A', t)), 'A').text).toBe(t)
    }
  })

  it('只擋格式：沒有匯入、沒有這一條、槽位、不是字串、超過上限（上限剛好可以）', () => {
    const base = withBlock([E('A', 'x'), HISTORY])
    const bad = (r: ReturnType<typeof editStEntry>): string => (r.ok ? '' : r.reason)
    expect(bad(editStEntry(blankPromptset('空'), 'A', 'y'))).not.toBe('')
    expect(bad(editStEntry(base, 'nope', 'y'))).not.toBe('')
    expect(bad(editStEntry(base, 'chatHistory', 'y'))).not.toBe('')
    expect(bad(editStEntry(base, 'A', 123))).not.toBe('')
    expect(bad(editStEntry(base, 'A', 'x'.repeat(ST_LIMITS.entryChars + 1)))).not.toBe('')
    expect(editStEntry(base, 'A', 'x'.repeat(ST_LIMITS.entryChars)).ok).toBe(true)
  })
})

// =================================================================================================================================
describe('1922：還原與改過的清單；改過的字送進寫正文的請求', () => {
  it('還原換回 orig 並拿掉；沒改過的原樣；stEditedIds 照條目順序', () => {
    const base = withBlock([E('A', 'a'), E('B', 'b'), E('C', 'c')])
    const s = ok(editStEntry(ok(editStEntry(base, 'C', 'c2')) as Promptset, 'A', 'a2')) as Promptset
    expect(stEditedIds(s)).toEqual(['A', 'C'])
    expect(stEditedIds(base)).toEqual([])
    const r = restoreStEntry(s, 'A') as Rec
    expect(entry(r, 'A').text).toBe('a')
    expect('orig' in entry(r, 'A')).toBe(false)
    expect(stEditedIds(r as Promptset)).toEqual(['C'])
    expect(restoreStEntry(base, 'B')).toEqual(base)
    expect(restoreStEntry(base, 'nope')).toEqual(base)
    expect(restoreStEntry(blankPromptset('空'), 'A')).toEqual(blankPromptset('空'))
  })

  it('讀匯入區塊（寫正文用的）只看 text，orig 不進去', () => {
    const base = withBlock([E('A', '原文')])
    const s = ok(editStEntry(base, 'A', '改後')) as Promptset
    const b = readImported(s.imported)!
    expect(b.entries[0]!.text).toBe('改後')
    expect(JSON.stringify(b)).not.toContain('原文')
  })

  it('改過的字真的送進 narrate 的請求，還原後回到原文', async () => {
    const MARK_OLD = 'OLD_ENTRY_TEXT_77', MARK_NEW = 'NEW_ENTRY_TEXT_88'
    const base = withBlock([E('A', MARK_OLD), HISTORY])
    const run = async (set: Promptset): Promise<string> => {
      const fake = new FakeProvider()
      const t = makeGame({ fake, promptset: set as unknown as Rec })
      const r = await t.game.act({ kind: 'free', text: '看看四周' })
      expect(r.status).toBe('applied')
      const req = fake.requestsFor('narrate').at(-1)!
      return `${req.system ?? ''}\n${req.messages.map((m) => m.content).join('\n')}`
    }
    const edited = ok(editStEntry(base, 'A', MARK_NEW)) as Promptset
    const a = await run(edited)
    expect(a).toContain(MARK_NEW)
    expect(a).not.toContain(MARK_OLD)
    const b = await run(restoreStEntry(edited, 'A'))
    expect(b).toContain(MARK_OLD)
    expect(b).not.toContain(MARK_NEW)
  })
})

// =================================================================================================================================
describe('1923：存檔來回與重新匯入', () => {
  it('改過的條目連同 orig 經匯出、sanitize 來回不丟', () => {
    const s = ok(editStEntry(withBlock([E('A', '原文'), E('B', 'b')]), 'A', '改後')) as Promptset
    const back = sanitizePromptset(JSON.parse(JSON.stringify(exportPromptset(s)))).set as Rec
    expect(entry(back, 'A')).toMatchObject({ text: '改後', orig: '原文' })
    expect(stEditedIds(back as Promptset)).toEqual(['A'])
    expect(entry(restoreStEntry(back as Promptset, 'A') as Rec, 'A').text).toBe('原文')
  })

  it('真的匯入的預設：改字、存下來再讀、還原都成立；重新匯入換掉整個區塊（改過的字不留）', () => {
    const text = readFileSync(new URL('../studio/st/fixtures/mini-preset.json', import.meta.url), 'utf8')
    const imp = importSt({ file: 'mini-preset.json', text })
    expect(imp.ok).toBe(true)
    const set = applyStImport(blankPromptset('測試'), imp)
    const target = (set.imported as Rec).entries.find((e: Rec) => !e.marker && e.text)!
    const edited = ok(editStEntry(set, target.id, '玩家改過的字')) as Promptset
    expect(entry(edited, target.id).orig).toBe(target.text)
    const saved = sanitizePromptset(JSON.parse(JSON.stringify(edited))).set as Rec
    expect(entry(saved, target.id)).toMatchObject({ text: '玩家改過的字', orig: target.text })
    const again = applyStImport(edited, imp)
    expect(entry(again as Rec, target.id).text).toBe(target.text)
    expect(stEditedIds(again)).toEqual([])
  })
})
