// M7-st-import 的單元測試（dev/work/M7-st-import.md；PROMPTS 2.6、6.8、第 9 節、13.3；dev/adr/0024 D7）。不變式 1481～1490。
// 用自己寫的最小預設（fixtures/mini-preset.json、mini-worldbook.json）與測試裡組的小物件；兩份真的樣本在 M7-st-import-samples.test.ts。
// 只驗結構與對應，不檢查任何文字的內容（不做詞表檢查）。

import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ST_COUNT_KEYS, ST_LIMITS, applyStImport, blankPromptset, importSt, pickStOrder, sanitizePromptset, scanStMacros, splitStRegex, stSlowReason, stVolatileEntries, stripSpreset,
} from '../../../src'
import type { StEntry, StImportResult, StItem } from '../../../src'
import { applyOverrides, entryProblems } from '../../../src/features/lore/model'

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const run = (data: unknown, file = 'test.json'): StImportResult => importSt({ file, text: typeof data === 'string' ? data : JSON.stringify(data) })
const mini = (): StImportResult => importSt({ file: 'dir/mini-preset.json', text: fixture('mini-preset.json'), at: '2026-12-04T00:00:00Z' })
const entry = (r: StImportResult, id: string): StEntry => {
  const e = r.block!.entries.find((x) => x.id === id)
  if (!e) throw new Error(`沒有條目 ${id}`)
  return e
}
const items = (r: StImportResult): StItem[] => [...r.report.kept, ...r.report.adapted, ...r.report.skipped, ...r.report.warnings]
const prompt = (identifier: string, extra: Record<string, unknown> = {}) => ({ identifier, name: identifier, role: 'system', content: `${identifier} 的內容`, ...extra })

afterEach(() => vi.restoreAllMocks())

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1481：認格式與上限', () => {
  it('不是 chat completion 的預設：ok 是 false，報告寫原因，其餘欄位是空的', () => {
    for (const data of [
      { input_sequence: '### Instruction:', output_sequence: '### Response:' }, // instruct 樣板
      { story_string: '{{description}}', example_separator: '***' }, // context 樣板
      { spec: 'chara_card_v2', data: { name: 'x', character_book: { entries: [] } } }, // 角色卡
      [1, 2, 3],
      'null',
    ]) {
      const r = run(data)
      expect(r.ok).toBe(false)
      expect(r.block).toBeUndefined()
      expect(r.regex).toEqual([])
      expect(r.cleanTags).toEqual([])
      expect(r.lore).toEqual([])
      expect(r.report.skipped.map((x) => x.why)).toEqual(['這不是 chat completion 的預設，不支援'])
    }
    expect(run('{ not json').report.skipped[0]!.why).toBe('不是 JSON，讀不了')
  })

  it('整份超過 8 MB 不解析（不丟例外）', () => {
    const big = JSON.stringify({ prompts: [prompt('a', { content: 'x'.repeat(ST_LIMITS.fileBytes) })] })
    const r = run(big)
    expect(r.ok).toBe(false)
    expect(r.report.skipped[0]).toMatchObject({ what: 'file', why: '檔案太大（超過 8 MB），不解析' })
    expect(r.report.skipped[0]!.size).toBeGreaterThan(ST_LIMITS.fileBytes)
    // 多位元組的字：字元數沒超過但位元組超過
    const cjk = JSON.stringify({ prompts: [prompt('a', { content: '字'.repeat(Math.ceil(ST_LIMITS.fileBytes / 3) + 10) })] })
    expect(cjk.length).toBeLessThan(ST_LIMITS.fileBytes)
    expect(run(cjk).ok).toBe(false)
  })

  it('JSON 巢狀超過 64 層：更深的截掉（換成 null）並警告，其餘照常匯入', () => {
    let deep: unknown = { leaf: true }
    for (let i = 0; i < 100; i++) deep = { d: deep }
    const r = run({ prompts: [prompt('a', { extra: deep })], prompt_order: [{ character_id: 100001, order: [{ identifier: 'a', enabled: true }] }] })
    expect(r.ok).toBe(true)
    expect(r.report.counts.truncated).toBe(1)
    expect(r.report.warnings.some((w) => w.what === 'file' && w.why.includes('64'))).toBe(true)
    expect(entry(r, 'a').on).toBe(true)
  })

  it('條目超過 1000、正則超過 200：照上限截斷並警告', () => {
    const prompts = Array.from({ length: ST_LIMITS.prompts + 5 }, (_, i) => prompt(`p${i}`))
    const regex = Array.from({ length: ST_LIMITS.regex + 3 }, (_, i) => ({ id: `r${i}`, scriptName: `r${i}`, findRegex: `/a${i}/g`, replaceString: '', placement: [2] }))
    const r = run({ prompts, prompt_order: [], extensions: { regex_scripts: regex } })
    expect(r.report.counts.prompts).toBe(ST_LIMITS.prompts + 5)
    expect(r.block!.entries).toHaveLength(ST_LIMITS.prompts)
    expect(r.report.counts.regex).toBe(ST_LIMITS.regex)
    expect(r.regex).toHaveLength(ST_LIMITS.regex)
    expect(r.report.warnings.filter((w) => w.why.includes('只收前'))).toHaveLength(2)
  })

  it('舊的三鍵預設：main、nsfw、jailbreak 照順序變成三條', () => {
    const r = run({ main_prompt: '主要', nsfw_prompt: '', jailbreak_prompt: '最後', temperature: 0.7 })
    expect(r.ok).toBe(true)
    expect(r.kind).toBe('legacy')
    expect(r.block!.entries.map((e) => [e.id, e.on, e.place, e.role])).toEqual([
      ['main_prompt', true, 'front', 'system'], ['nsfw_prompt', false, 'front', 'system'], ['jailbreak_prompt', true, 'front', 'system'],
    ])
    expect(r.block!.sampling.temperature).toBe(0.7)
  })

  it('counts 一定有所有的鍵；名字去掉資料夾與副檔名；匯入時間原樣', () => {
    const r = mini()
    for (const k of ST_COUNT_KEYS) expect(typeof r.report.counts[k]).toBe('number')
    expect(r.block!.name).toBe('mini-preset')
    expect(r.block!.importedAt).toBe('2026-12-04T00:00:00Z')
    expect(r.kind).toBe('preset')
  })

  it('壞掉的輸入不丟例外', () => {
    for (const data of [{ prompts: [null, 1, 'x', { identifier: 5 }] , prompt_order: 'x', extensions: 7 }, { prompts: [], extensions: { SPreset: 1, tavern_helper: 'x', regex_scripts: [null, { findRegex: 5 }] } }]) {
      expect(() => run(data)).not.toThrow()
    }
    expect(() => importSt({ file: undefined as unknown as string, text: undefined as unknown as string })).not.toThrow()
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1482：條目與順序', () => {
  it('prompt_order 的三種選法：100001 → 100000 → 第一組', () => {
    const o = (id: number) => ({ character_id: id, order: [] })
    expect(pickStOrder([o(5), o(100000), o(100001)])!.character_id).toBe(100001)
    expect(pickStOrder([o(5), o(100000)])!.character_id).toBe(100000)
    expect(pickStOrder([o(7), o(5)])!.character_id).toBe(7)
    expect(pickStOrder([])).toBeUndefined()
    const r = mini()
    expect(r.block!.orderOf).toBe(100001)
    expect(entry(r, 'main').on).toBe(true) // 100000 那一組把它關掉，沒有用那一組
  })

  it('照順序與開關；marker 變成槽位（text 空、報告「由遊戲提供」）；不在順序裡的接在最後、停用', () => {
    const r = mini()
    const ids = r.block!.entries.map((e) => e.id)
    expect(ids[0]).toBe('main')
    expect(ids.at(-1)).toBe('orphan')
    expect(entry(r, 'orphan').on).toBe(false)
    expect(r.report.adapted).toContainEqual({ what: 'entry', name: '沒排進去的', why: '不在順序裡，匯入成停用' })
    const markers = r.block!.entries.filter((e) => e.marker)
    expect(markers.map((e) => [e.marker, e.text, e.role])).toEqual([['worldInfoBefore', '', 'system'], ['chatHistory', '', 'system']])
    expect(r.report.adapted.filter((x) => x.what === 'marker').every((x) => x.why.startsWith('由遊戲提供'))).toBe(true)
    expect(r.report.counts).toMatchObject({ prompts: 15, order: 14, enabled: 14, markers: 2, notInOrder: 1 })
  })

  it('位置：chatHistory 之前 front、之後 late、injection_position 1 是深度', () => {
    const r = mini()
    expect(entry(r, 'main').place).toBe('front')
    expect(entry(r, 'vars').place).toBe('front')
    expect(entry(r, 'late_roll').place).toBe('late')
    expect(entry(r, 'deep').place).toEqual({ depth: 2 })
    expect(r.report.counts.depth).toBe(1)
    expect(r.report.counts.late).toBe(2) // late_roll 與預填那一條（counts 是檔案的事實）
    // 沒有 chatHistory 時全部 front；沒有 prompt_order 時照條目自己的開關
    const n = run({ prompts: [prompt('a'), prompt('b', { enabled: false }), prompt('c', { injection_position: 1, injection_depth: 0 })] })
    expect(n.block!.entries.map((e) => [e.id, e.on, e.place])).toEqual([['a', true, 'front'], ['b', false, 'front'], ['c', true, { depth: 0 }]])
    expect(n.block!.orderOf).toBeUndefined()
  })

  it('中間的 assistant 條目照原樣保留', () => {
    const e = entry(mini(), 'mid_assistant')
    expect(e).toMatchObject({ role: 'assistant', on: true, place: 'front', text: '好的，我明白了。' })
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1483：單條上限、長度警告、預填', () => {
  it('單條超過 32,000 字不匯入，報告只寫名字與字數（不引用內容）', () => {
    const body = `${'秘'.repeat(ST_LIMITS.entryChars)}SECRET-BODY`
    const r = run({ prompts: [prompt('big', { name: '大條目', content: body }), prompt('ok')], prompt_order: [{ character_id: 100001, order: [{ identifier: 'big', enabled: true }, { identifier: 'ok', enabled: true }] }] })
    expect(r.block!.entries.map((e) => e.id)).toEqual(['ok'])
    expect(r.report.counts.tooBig).toBe(1)
    expect(r.report.skipped).toContainEqual({ what: 'entry', name: '大條目', why: `太大（超過 ${ST_LIMITS.entryChars} 字），略過`, size: body.length })
    expect(JSON.stringify(r)).not.toContain('SECRET-BODY')
  })

  it('開著的條目合計超過 40,000 字：警告前段很長', () => {
    const prompts = [0, 1].map((i) => prompt(`p${i}`, { content: 'x'.repeat(25_000) }))
    const r = run({ prompts, prompt_order: [{ character_id: 100001, order: prompts.map((p) => ({ identifier: p.identifier, enabled: true })) }] })
    expect(r.report.warnings.some((w) => w.why.includes('前段很長'))).toBe(true)
    const off = run({ prompts, prompt_order: [{ character_id: 100001, order: [{ identifier: 'p0', enabled: true }, { identifier: 'p1', enabled: false }] }] })
    expect(off.report.warnings.some((w) => w.why.includes('前段很長'))).toBe(false)
  })

  it('最後一條開著的是 assistant：拿出來放進 prefill；continue_prefill 列進略過', () => {
    const r = mini()
    expect(r.block!.prefill).toEqual({ text: '（雨聲）' })
    expect(r.block!.entries.some((e) => e.id === 'prefill')).toBe(false)
    expect(r.report.adapted).toContainEqual({ what: 'prefill', name: '預填', why: '預填：Anthropic 與部分服務不收，送出時改成指示' })
    expect(r.report.skipped).toContainEqual({ what: 'prefill', name: 'continue_prefill', why: '本遊戲沒有「繼續」，略過' })
  })

  it('assistant_prefill：沒有預填條目時用它；兩個都有時以條目為準、它列進略過；最後一條不是 assistant 時沒有預填', () => {
    const base = { prompts: [prompt('a'), prompt('b', { role: 'assistant', content: '開頭' })] }
    const order = (b: boolean) => [{ character_id: 100001, order: [{ identifier: 'a', enabled: true }, { identifier: 'b', enabled: b }] }]
    const only = run({ ...base, prompt_order: order(false), assistant_prefill: '前綴' })
    expect(only.block!.prefill).toEqual({ text: '前綴' })
    const both = run({ ...base, prompt_order: order(true), assistant_prefill: '前綴' })
    expect(both.block!.prefill).toEqual({ text: '開頭' })
    expect(both.report.skipped).toContainEqual({ what: 'prefill', name: 'assistant_prefill', why: '以最後一條條目的預填為準，這一個略過' })
    const none = run({ ...base, prompt_order: order(false) })
    expect(none.block!.prefill).toBeUndefined()
    expect(none.block!.entries.map((e) => e.id)).toEqual(['a', 'b'])
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1484：SPreset 的標記', () => {
  it('menu 與 radio 變成 group；標記那一行拿掉；條目名改成標記裡的名字', () => {
    const r = mini()
    expect(entry(r, 'menu_rain')).toMatchObject({ name: '多一點雨', group: { name: '天氣', exclusive: false }, text: '場景裡常常下雨。' })
    expect(entry(r, 'radio_cold')).toMatchObject({ name: '冷硬', group: { name: '主文風', exclusive: true }, text: '句子短，不帶形容詞。', on: true })
    expect(r.report.adapted.some((x) => x.what === 'group' && x.name === '雨' && x.why.includes('多一點雨'))).toBe(true) // 原名留在報告
    expect(r.report.counts.radioGroups).toBe(1)
  })

  it('同一個 radio 組開著兩條：只留順序最前的', () => {
    const r = mini()
    expect(entry(r, 'radio_warm').on).toBe(false)
    expect(r.report.counts.radioOff).toBe(1)
    expect(r.report.adapted.some((x) => x.what === 'group' && x.name === '溫柔' && x.why.includes('只能開一個'))).toBe(true)
  })

  it('其他標記：拿掉標記本身、留下其餘文字、依種類計數；拿掉後變空的停用', () => {
    const r = mini()
    expect(entry(r, 'thinking').text).toBe('思考時照下面的步驟：\n然後寫。')
    expect(entry(r, 'only_mark')).toMatchObject({ text: '', on: false })
    expect(r.report.counts).toMatchObject({ 'spreset.registerThinkingStep': 1, 'spreset.wiStart': 1, 'spreset.menu': 1, 'spreset.radio': 2, spresetMarks: 5, emptied: 1 })
    expect(r.report.adapted).toContainEqual({ what: 'spreset', name: '只有標記', why: '拿掉 SPreset 的標記之後是空的，匯入成停用' })
  })

  it('名字不寫死；不在開頭的 menu 也只是拿掉；行內的標記只拿掉它自己', () => {
    expect(stripSpreset('<<<|other|radio:組:名>>>\n內容')).toEqual({ text: '內容', group: { name: '組', label: '名', exclusive: true }, kinds: { radio: 1 } })
    expect(stripSpreset('前<<<|x|menu:組:名>>>後')).toEqual({ text: '前後', kinds: { menu: 1 } })
    expect(stripSpreset('一\n  <<<|x|wiEnd:after>>>  \n二').text).toBe('一\n二')
    expect(stripSpreset('沒有標記 <<|x|y>>').text).toBe('沒有標記 <<|x|y>>')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1485：巨集不展開，只計數與提醒', () => {
  it('原文照留在 text（不代換 {{user}}、{{char}}、setvar……）', () => {
    const r = mini()
    expect(entry(r, 'main').text).toContain('{{user}} 遇見 {{char}}')
    expect(entry(r, 'vars').text).toBe('{{setvar::mood::好}}心情是{{getvar::mood}}，天氣是{{getvar::weather}}。{{getglobalvar::x}}{{// 註解}}')
  })

  it('計數、認不得的警告', () => {
    const c = mini().report.counts
    expect(c).toMatchObject({ 'macro.user': 1, 'macro.char': 1, 'macro.random': 1, 'macro.roll': 1, 'macro.setvar': 1, 'macro.getvar': 2, 'macro.//': 1, 'macro.lastUserMessage': 1, unknownMacro: 1 })
    expect(mini().report.warnings).toContainEqual({ what: 'macro', name: 'getglobalvar', why: '認不得的巨集，保留原文（1 處）', size: 1 })
  })

  it('快取提醒：front 有 random 會警告，late 有 roll、lastUserMessage 不警告', () => {
    const w = mini().report.warnings.filter((x) => x.why.includes('快取'))
    expect(w).toHaveLength(1)
    expect(w[0]!.why).toContain('前段亂數')
    expect(w[0]!.why).not.toContain('後段骰子')
  })

  it('stVolatileEntries：開著、不是槽位、前段、有每次都不同的巨集才算；和匯入報告的快取提醒是同一份判斷（M7-engine-followups-3）', () => {
    const r = mini()
    const ids = stVolatileEntries(r.block!).map((e) => e.id)
    expect(ids).toContain('front_rand')
    expect(r.report.warnings.find((x) => x.why.includes('快取'))!.why).toContain(entry(r, 'front_rand').name)
    for (const e of stVolatileEntries(r.block!)) expect([e.on, e.marker, e.place]).toEqual([true, undefined, 'front'])
    // 關掉、換到後段／深度、變成槽位的，都不算
    const base = { id: 'a', name: 'a', role: 'system' as const, text: '{{random:甲,乙}}', on: true, place: 'front' as const }
    expect(stVolatileEntries({ entries: [base] })).toHaveLength(1)
    expect(stVolatileEntries({ entries: [{ ...base, on: false }, { ...base, place: 'late' as const }, { ...base, place: { depth: 2 } }, { ...base, marker: 'chatHistory' }] })).toEqual([])
    expect(stVolatileEntries({ entries: [{ ...base, text: '{{user}} 與 {{getglobalvar::x}}' }] })).toEqual([])
  })

  it('getvar 了沒有 setvar 過的變數：警告', () => {
    const w = mini().report.warnings.filter((x) => x.why.startsWith('getvar'))
    expect(w.map((x) => x.name)).toEqual(['weather'])
  })

  it('掃描：兩種 random 寫法、巢狀、大小寫、沒收尾的', () => {
    const ms = scanStMacros('{{random:a,b}}{{random::a::b}}{{setvar::x::{{getvar::y}}}}{{LastUserMessage}}{{oops')
    expect(ms.map((m) => [m.name, m.args])).toEqual([
      ['random', ['a,b']], ['random', ['a', 'b']], ['getvar', ['y']], ['setvar', ['x', '{{getvar::y}}']], ['lastUserMessage', []],
    ])
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1486：正則', () => {
  const rules = () => mini().regex
  const byId = (id: string) => rules().find((x) => x.id === id)

  it('/pattern/flags 拆對；欄位照原樣', () => {
    expect(splitStRegex('/a\\/b/gi')).toEqual({ pattern: 'a\\/b', flags: 'gi' })
    expect(splitStRegex('abc')).toEqual({ pattern: 'abc', flags: '' })
    expect(byId('st_r1')).toEqual({ id: 'st_r1', name: '刪星號', find: '\\*\\*', flags: 'gi', replace: '', on: true, places: ['output'], scope: 'store', from: 'SillyTavern', maxDepth: 3, trimStrings: ['x'], substituteRegex: 0 })
  })

  it('placement：1 玩家輸入、2 AI 輸出、兩個都有就兩個；其他值略過，一個都不剩整條略過', () => {
    expect(byId('st_r2')).toMatchObject({ places: ['input', 'output'], on: false, scope: 'display' })
    expect(byId('st_r3')).toBeUndefined()
    expect(mini().report.skipped.some((x) => x.name === '只在指令' && x.what === 'regex')).toBe(true)
    expect(byId('st_r8')).toMatchObject({ places: ['output'], scope: 'prompt' })
    expect(mini().report.adapted.some((x) => x.name === '混合位置' && x.why.includes('5'))).toBe(true)
  })

  it('編不過的略過（附錯誤訊息的第一行）；巢狀量詞停用；HTML 替換停用；空規則照匯入並註明', () => {
    const r = mini()
    expect(byId('st_r4')).toBeUndefined()
    expect(r.report.skipped.find((x) => x.name === '編不過')!.why).toMatch(/^編不過，略過：/)
    expect(byId('st_r5')).toMatchObject({ on: false })
    expect(byId('st_r5')!.note).toContain('可能很慢')
    expect(byId('st_r6')).toMatchObject({ on: false, scope: 'display' })
    expect(byId('st_r6')!.note).toContain('前端美化')
    expect(byId('st_r7:display')).toMatchObject({ scope: 'display', on: true })
    expect(byId('st_r7:prompt')).toMatchObject({ scope: 'prompt', on: true })
    expect(byId('st_r7:display')!.note).toContain('空規則')
    expect(r.report.counts).toMatchObject({ regex: 9, regexOff: 1, regexHtml: 1, regexBad: 1, regexSlow: 1 })
  })

  it('SPreset 的 RegexBinding 和 regex_scripts 重複的（同 id 或同 scriptName）只匯一次', () => {
    const ids = rules().map((x) => x.id)
    expect(ids.filter((x) => x === 'st_r1')).toHaveLength(1)
    expect(ids).not.toContain('st_other')
    expect(ids).toContain('st_r9')
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('可能很慢的檢查只看語法', () => {
    for (const p of ['(a+)+', '(.*)*', '(?:\\s*\\w+)*', '(a|ab)*', '(x+y)+z', '(?<n>a*)+']) expect(stSlowReason(p), p).not.toBeNull()
    for (const p of ['a+b*', '(?:(?!<x>)[\\s\\S])*?', '(?<!<a\\b[^>]*>\\s*)<b>', '(ab)+', '<(thought|os)>([\\s\\S]*?)<\\/x>', '[(a+)+]', '\\(a+\\)+', '(a{1,3})+']) {
      expect(stSlowReason(p), p).toBeNull()
    }
  })

  it('匯入的正則經過 sanitizePromptset 不掉任何一條', () => {
    const set = applyStImport(blankPromptset(), mini())
    const s = sanitizePromptset(JSON.parse(JSON.stringify(set)))
    expect(s.notes.filter((n) => n.startsWith('regex'))).toEqual([])
    expect(s.set.regex).toEqual(set.regex)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1487：取樣與請求設定', () => {
  it('照搬五個取樣值；openai_max_tokens 夾在 1～128000；min 換成 low', () => {
    const r = mini()
    expect(r.block!.sampling).toEqual({ temperature: 0.8, top_p: 0.9, top_k: 40, frequency_penalty: 0.1, presence_penalty: 0.2, max_tokens: 128_000, effort: 'low' })
    expect(r.report.warnings.some((w) => w.what === 'sampling' && w.why.includes('Anthropic'))).toBe(true)
    expect(run({ prompts: [], openai_max_tokens: 0 }).block!.sampling.max_tokens).toBe(1)
    expect(run({ prompts: [], openai_max_tokens: 4096 }).block!.sampling.max_tokens).toBe(4096)
  })

  it('reasoning_effort 的對法', () => {
    const eff = (v: unknown) => run({ prompts: [], reasoning_effort: v }).block!.sampling.effort
    expect(eff('low')).toBe('low')
    expect(eff('medium')).toBe('medium')
    expect(eff('high')).toBe('high')
    expect(eff('max')).toBe('max')
    expect(eff('min')).toBe('low')
    expect(eff('auto')).toBeUndefined()
    expect(eff('')).toBeUndefined()
    expect(eff('weird')).toBeUndefined()
  })

  it('squash_system_messages 或 SPreset 的 ChatSquash.enabled → squashSystem；其他鍵列進略過或改用遊戲的做法', () => {
    const r = mini()
    expect(r.block!.squashSystem).toBe(true)
    expect(run({ prompts: [], squash_system_messages: true }).block!.squashSystem).toBe(true)
    expect(run({ prompts: [] }).block!.squashSystem).toBeUndefined()
    expect(r.report.adapted).toContainEqual({ what: 'setting', name: 'function_calling', why: '預設的工具呼叫不執行，改用本遊戲自己的工具' })
    for (const k of ['names_behavior', 'show_thoughts']) expect(r.report.skipped).toContainEqual({ what: 'setting', name: k, why: '本遊戲沒有這個設定，略過' })
    expect(r.report.skipped.some((x) => x.name === 'SPreset.MacroNest')).toBe(true)
    expect(r.report.skipped.some((x) => x.name === 'SPreset.FixedPresetName')).toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1488：腳本不執行、不分類、不保存', () => {
  it('2 個 tavern_helper 腳本、1 個 ToolBindings 工具、1 段 FinalRequestProcessing → 報告只有一條「有 4 個腳本，未執行。」', () => {
    const r = mini()
    const scripts = items(r).filter((x) => x.what === 'script')
    expect(scripts).toEqual([{ what: 'script', why: '有 4 個腳本，未執行。' }])
    expect(r.report.counts.scripts).toBe(4)
  })

  it('結果序列化之後找不到腳本的原文、網址、主機名稱與擴充設定的值；報告沒有任何一條提到網址或主機', () => {
    const r = mini()
    const s = JSON.stringify(r)
    for (const bad of ['example.invalid', 'https://', 'fetch(', 'menu-script-body', 'tavern-variable-value', 'think_tool', 'MyPreset', '懸浮窗', 'tracker']) {
      expect(s, bad).not.toContain(bad)
    }
    for (const it of items(r)) expect(JSON.stringify(it)).not.toMatch(/https?:|www\.|\.invalid|\.com\b/)
    // 擴充與 SPreset 沒有對應的鍵：只列鍵名
    expect(r.report.skipped).toContainEqual({ what: 'extension', name: 'SPreset.LogUpload', why: '本遊戲沒有這個功能，略過' })
    expect(r.report.skipped).toContainEqual({ what: 'extension', name: 'tavern_helper.variables', why: '本遊戲沒有這個功能，略過' })
    expect(r.report.skipped).toContainEqual({ what: 'extension', name: 'extensions.mystery_ext', why: '不認得的擴充，略過' })
  })

  it('沒有腳本時不寫那一條；照位置數，不管開關與內容', () => {
    const none = run({ prompts: [] })
    expect(items(none).some((x) => x.what === 'script')).toBe(false)
    expect(none.report.counts.scripts).toBe(0)
    const pos = run({ prompts: [], extensions: { SPreset: {
      ChatSquash: { enabled: false, squashed_post_script: 'x' }, OutputPreprocessing: { enabled: false, script: '', toolCallFormatter: { enabled: false, script: 'y' } },
      FinalRequestProcessing: { enabled: false, script: '   ' }, ToolBindings: { a: {}, b: {} },
    }, tavern_helper: { scripts: [{}, {}, {}] } } })
    expect(pos.report.counts.scripts).toBe(2 + 3 + 1 + 1) // ToolBindings 2、tavern_helper 3、squashed_post_script 1、OutputPreprocessing 1；空白的 FinalRequestProcessing 不算
    expect(items(pos).filter((x) => x.what === 'script')).toEqual([{ what: 'script', why: '有 7 個腳本，未執行。' }])
  })

  it('整個匯入沒有呼叫 fetch', () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    mini()
    importSt({ file: 'w.json', text: fixture('mini-worldbook.json') })
    expect(spy).not.toHaveBeenCalled()
  })

  it('studio/st 的程式不用 eval、new Function、動態 import、fetch', () => {
    const dir = new URL('../../../src/studio/st/', import.meta.url)
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const code = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
      expect(code, f).not.toMatch(/\beval\s*\(|new\s+Function\b|\bimport\s*\(|\bfetch\s*\(|\bFunction\s*\(/)
    }
  })

  it('MessageInjections 有內容時變成深度條目', () => {
    const r = run({ prompts: [], extensions: { SPreset: { MessageInjections: { a: { content: '注入', depth: 3, role: 'user' }, b: 'x' } } } })
    expect(r.block!.entries).toEqual([{ id: 'spreset_injection_1', name: 'SPreset 訊息注入 1', role: 'user', text: '注入', on: true, place: { depth: 3 } }])
    expect(r.report.skipped.some((x) => x.name === 'SPreset.MessageInjections')).toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1489：輸出清理的標籤與放進提示詞組', () => {
  it('外殼剝殼、其餘整段剝；think 開頭的不加；報告列出每一個', () => {
    const r = mini()
    expect(r.cleanTags).toEqual([{ tag: 'game', mode: 'unwrap', on: true }, { tag: 'tucao', mode: 'strip', on: true }])
    expect(r.report.adapted.filter((x) => x.what === 'tag').map((x) => x.name)).toEqual(['game', 'tucao'])
    const t = run({ prompts: [prompt('a', { content: '<think_nya>x</think_nya><story>y</story><options>z</options><only>' })] })
    expect(t.cleanTags).toEqual([{ tag: 'story', mode: 'unwrap', on: true }, { tag: 'options', mode: 'strip', on: true }])
  })

  it('applyStImport：換掉之前匯入的區塊與正則、保留玩家自己的正則、清理清單只加沒有的、不改原物件', () => {
    const base = blankPromptset('我的')
    base.regex.push({ id: 'mine', find: 'x', replace: '', on: true })
    base.clean = [{ tag: 'tucao', mode: 'unwrap', on: false }]
    const frozen = JSON.stringify(base)
    const once = applyStImport(base, mini())
    expect(JSON.stringify(base)).toBe(frozen)
    expect((once.imported as { on: boolean; name: string }).on).toBe(true)
    expect((once.imported as { name: string }).name).toBe('mini-preset')
    expect(once.regex[0]!.id).toBe('mine')
    expect(once.clean).toEqual([{ tag: 'tucao', mode: 'unwrap', on: false }, { tag: 'game', mode: 'unwrap', on: true }])
    const twice = applyStImport(once, mini(), { on: false })
    expect(twice.regex).toEqual(once.regex)
    expect((twice.imported as { on: boolean }).on).toBe(false)
    expect(applyStImport(base, run('x'))).toEqual(base)
  })

  it('同一份輸入同一個結果', () => {
    expect(JSON.stringify(mini())).toBe(JSON.stringify(mini()))
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1490：世界書與 H5', () => {
  const wb = () => importSt({ file: 'mini-worldbook.json', text: fixture('mini-worldbook.json') })

  it('酒館世界書的 entries 變成 lore_entry；格式通過 entryProblems', () => {
    const r = wb()
    expect(r.ok).toBe(true)
    expect(r.kind).toBe('worldbook')
    expect(r.block).toBeUndefined()
    expect(r.lore.map((e) => e.id)).toEqual(['st_0', 'st_1', 'st_2', 'st_3', 'st_4'])
    for (const e of r.lore) expect(entryProblems(e as unknown as Record<string, unknown>)).toEqual([])
    expect(r.lore[0]).toEqual({
      id: 'st_0', name: '舊港', uid: 0, comment: '舊港', key: ['舊港', '碼頭'], keysecondary: ['夜'], content: '舊港的吊臂在霧裡像一排骨頭。', order: 210,
      constant: false, disable: false, extensions: { cpp: { mode: 'keyword', adult: false } },
    })
    expect(r.lore[1]!.extensions.cpp.mode).toBe('constant')
    expect(r.lore[2]).toMatchObject({ disable: true, extensions: { cpp: { mode: 'off' } } })
    expect(r.lore[2]!.keysecondary).toBeUndefined() // selective 是 false：酒館不看次關鍵字
    expect(r.report.counts.lore).toBe(5)
  })

  it('最高準則：不看年齡、不計數、不寫進報告；條目照一般的格式轉換', () => {
    const r = wb()
    expect(r.lore.some((e) => e.uid === 3)).toBe(true)
    expect(r.lore.some((e) => e.uid === 4)).toBe(true)
    expect(Object.keys(r.report.counts)).not.toContain('loreUnderage')
    const all = [...r.report.kept, ...r.report.adapted, ...r.report.skipped, ...r.report.warnings]
    expect(all.some((x) => /年齡|成年|\bage\b/.test(x.why))).toBe(false)
  })

  it('本遊戲沒有的設定列名字；次關鍵字邏輯不是 AND_ANY 的改用「再命中其中一個」', () => {
    const r = wb()
    expect(r.report.skipped.some((x) => x.name === 'sticky')).toBe(true)
    expect(r.report.skipped.some((x) => x.name === 'position')).toBe(true) // 有一條不是預設的 0
    expect(r.report.skipped.some((x) => x.name === 'probability' || x.name === 'displayIndex')).toBe(false)
    expect(r.report.adapted.some((x) => x.name === 'selectiveLogic')).toBe(true)
  })

  it('放進提示詞組的 lore.added，世界書照 overrides 的格式讀得到', () => {
    const set = applyStImport(blankPromptset(), wb())
    const loreSet = set.lore as { added: Array<Record<string, unknown>> }
    expect(loreSet.added.map((e) => e.id)).toEqual(['st_0', 'st_1', 'st_2', 'st_3', 'st_4'])
    expect(applyOverrides([], set.lore).map((e) => [e.id, e.mode])).toEqual([['st_0', 'keyword'], ['st_1', 'constant'], ['st_2', 'off'], ['st_3', 'keyword'], ['st_4', 'keyword']])
    // 再匯一次：id 相同整筆換掉，不重複
    const again = applyStImport(set, wb())
    expect((again.lore as { added: unknown[] }).added).toHaveLength(5)
  })
})
