// 白箱 S3 批（dev/work/long-run-2026-12-23.md 第二節）：提示詞組、匯入的 SillyTavern 對話、正則與輸出清理、變數
// （shell/ai/promptset.ts、stchat.ts、regex.ts、vars.ts）。
// 玩家會遇到的：匯入或從瀏覽器讀回來的檔缺欄位、型別不對、有不認得的東西。只測讀不讀得進來、會不會丟錯，不看文字內容（最高準則）。
// 規格：PROMPTS 2.6、2.9、2.10、6.8、13.2～13.4；dev/adr/0024 D7。

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CLEAN_TAGS, FakeProvider, ST_BRIDGE, ST_CHAR_FALLBACK, blankPromptset, readImported, sanitizePromptDefaults, sanitizePromptset, setStEntry, setStImported,
} from '../../src'
import type { Feature, GameState, Report } from '../../src'
import { deriveRng } from '../../src/core/util/rng'
import { applyRegex, cleanOutput, compileRegex, effectiveRegex, processProse, regexApplies, wrapNet } from '../../src/shell/ai/regex'
import { composeSt, reportUserLine, stActionLine, stActive, stChatOf, stHistoryRegex, stMacros, stParams } from '../../src/shell/ai/stchat'
import { fillVars, unknownVars, varsIn } from '../../src/shell/ai/vars'
import { makeGame, makePack } from '../../src/testkit'

type Rec = Record<string, any>
/** 只登記內容種類（驗證什麼都收）的功能：測「資料缺欄位」用。 */
const kinds = (...ids: string[]): Feature => ({ id: 's3_kinds', install(k) { for (const kind of ids) k.content.defineKind({ kind, owner: 's3', validate: () => [] }) } })
const FORMAT = blankPromptset().format

/** 任何型別的壞資料。 */
const JUNK: unknown[] = [undefined, null, 0, -1, 1.5, NaN, true, '', 'x', [], [null], ['x'], {}, { id: 3 }, { id: 'ok' }, [[]], [{ id: 'Bad Id' }]]

describe('不變式 4434：提示詞組的任何一欄是任何型別的壞資料，都讀得進來、不丟錯，讀出來再讀一次結果相同（PROMPTS 13.2）', () => {
  const KEYS = ['name', 'basedOn', 'hard', 'tasks', 'styles', 'custom', 'shared', 'vars', 'regex', 'clean', 'lore', 'image', 'imported', 'routing', 'keys']

  it('整份換成壞資料：當成空的提示詞組，有一條提醒', () => {
    for (const j of JUNK.filter((x) => typeof x !== 'object' || x === null || Array.isArray(x))) {
      const { set, notes } = sanitizePromptset(j)
      expect(set).toMatchObject({ format: FORMAT, name: '未命名', tasks: {}, styles: [], custom: [], regex: [], keys: null })
      expect(notes.join('')).toContain('不是一個物件')
    }
  })

  it('每一欄換成每一種壞資料：不丟錯，再清一次一樣', () => {
    for (const key of KEYS) {
      for (const j of JUNK) {
        const at = `${key} ← ${JSON.stringify(j)}`
        const { set } = sanitizePromptset({ format: FORMAT, name: '我的', [key]: j })
        expect(set.keys, at).toBeNull()
        expect(sanitizePromptset(set).set, at).toEqual(set)
      }
    }
  })

  it('每一條任務、文風、自訂、正則裡面的欄位換成壞資料：不丟錯，其他好的那一條還在', () => {
    const good = { tasks: { narrate: { rules: { diff: [{ at: 'role', replace: '好' }] } } }, styles: [{ id: 's_ok', text: '好' }], custom: [{ id: 'c_ok', text: '好' }], regex: [{ id: 'r_ok', find: 'a' }] }
    const parts: Array<[string, string[]]> = [['tasks', ['rules', 'pre', 'post', 'recipe', 'retries', 'lore']], ['styles', ['name', 'text', 'on', 'applies', 'adult']], ['custom', ['name', 'text', 'on', 'tasks', 'position', 'adult']],
      ['regex', ['name', 'find', 'replace', 'flags', 'builtin', 'places', 'scope', 'tasks', 'minDepth', 'maxDepth', 'trimStrings', 'substituteRegex', 'from', 'note', 'on']]]
    for (const [part, fields] of parts) {
      for (const f of fields) {
        for (const j of JUNK) {
          const raw = part === 'tasks' ? { ...good.tasks, judge: { [f]: j } } : [...(good as Rec)[part], { id: 'bad_one', text: '字', find: 'b', [f]: j }]
          const { set } = sanitizePromptset({ format: FORMAT, name: 'x', [part]: raw })
          const kept = part === 'tasks' ? set.tasks.narrate : (set as unknown as Rec)[part][0]
          expect(kept, `${part}.${f} ← ${JSON.stringify(j)}`).toBeDefined()
          expect(sanitizePromptset(set).set).toEqual(set)
        }
      }
    }
  })
})

describe('PROMPTS 13.2：讀提示詞組時，丟掉的那一格說得出是哪一格', () => {
  const notesOf = (o: Rec): string => sanitizePromptset({ format: FORMAT, name: 'x', ...o }).notes.join('\n')

  it('任務、文風、自訂、正則、清理的格式不對', () => {
    expect(notesOf({ tasks: { 'Bad Key': {}, judge: 'x' } })).toMatch(/tasks\.Bad Key：格式不對[\s\S]*tasks\.judge：格式不對/)
    expect(notesOf({ tasks: { judge: { rules: { diff: [null, { at: 'role', replace: 3 }, { at: 'hard.H5', replace: 'x' }] } } } })).toMatch(/diff\[0\]：要有段落 id[\s\S]*diff\[1\]：replace 要是文字[\s\S]*diff\[2\]：硬規則/)
    expect(notesOf({ styles: [null, { id: 'a' }, { id: 'a' }] })).toMatch(/styles\[0\]：要有 id[\s\S]*styles\[2\]：id a 重複/)
    expect(notesOf({ custom: [{ id: 'a' }, 'x'] })).toMatch(/custom\[0\]：text 要是文字[\s\S]*custom\[1\]：要有 id/)
    expect(notesOf({ regex: [{}, { id: 'r', find: '' }, { id: 'r2', find: 'x'.repeat(4001) }] })).toMatch(/regex\[0\]：正則要有 id[\s\S]*regex\[1\]：find[\s\S]*regex\[2\]：find/)
    expect(notesOf({ clean: 'x' })).toContain('clean：格式不對')
    expect(notesOf({ format: 'other' })).toContain('format：不是')
  })

  it('文風與自訂的開關、成人、適用任務照寫的收；內建正則只看開關', () => {
    const { set } = sanitizePromptset({
      format: FORMAT, name: 'x', basedOn: 'defaults@0.1.0',
      styles: [{ id: 's1', name: '名', text: '字', on: false, applies: ['narrate', 3], adult: true }],
      custom: [{ id: 'c1', name: ' ', text: '字', on: false, position: 'end', adult: true, tasks: ['judge'] }],
      regex: [{ id: 'b', builtin: 'think', on: false }, { id: 'r', name: '名', find: 'a', replace: 'b', flags: 'gi', places: ['input', 'x'], scope: 'prompt', tasks: ['narrate'], minDepth: 0, maxDepth: 3, trimStrings: ['z'], substituteRegex: 1, from: 'f', note: 'n' }],
    })
    expect(set.basedOn).toBe('defaults@0.1.0')
    expect(set.styles[0]).toEqual({ id: 's1', name: '名', text: '字', on: false, applies: ['narrate'], adult: true })
    expect(set.custom[0]).toEqual({ id: 'c1', name: 'c1', text: '字', on: false, position: 'end', adult: true, tasks: ['judge'] })
    expect(effectiveRegex(set.regex).find((r) => r.builtin === 'think')!.on).toBe(false)
    expect(set.regex[1]).toMatchObject({ places: ['input'], scope: 'prompt', minDepth: 0, maxDepth: 3, trimStrings: ['z'], substituteRegex: 1, from: 'f', note: 'n' })
  })

  it('清理的標籤：一份清單、{ strip, unwrap } 兩份清單都收；名字有空白或角括號的不收', () => {
    const clean = (c: unknown) => sanitizePromptset({ format: FORMAT, name: 'x', clean: c }).set.clean
    expect(clean([{ tag: 'a', mode: 'strip' }, { tag: 'b', mode: 'unwrap', on: false }, { tag: 'c d', mode: 'strip' }, { tag: 'e', mode: 'x' }, null])).toEqual([{ tag: 'a', mode: 'strip', on: true }, { tag: 'b', mode: 'unwrap', on: false }])
    expect(clean({ strip: ['a', '<b>'] })).toEqual([{ tag: 'a', mode: 'strip', on: true }])
    expect(clean({ unwrap: ['u', 3] })).toEqual([{ tag: 'u', mode: 'unwrap', on: true }])
    expect(clean({})).toBeUndefined()
  })
})

describe('PROMPTS 13.4：預設提示詞的資料缺欄位時照樣載入', () => {
  it('整份不是物件：用空的預設；每一欄是壞資料都不丟錯，清理的清單至少有預設那一份', () => {
    for (const j of JUNK) {
      for (const key of ['version', 'hard', 'limits', 'shared', 'vars', 'tasks', 'styles', 'clean']) {
        const d = sanitizePromptDefaults({ [key]: j })
        expect(Array.isArray(d.clean) && typeof d.tasks === 'object' && Array.isArray(d.styles), `${key} ${JSON.stringify(j)}`).toBe(true)
      }
    }
    expect(sanitizePromptDefaults(null).clean).toEqual(DEFAULT_CLEAN_TAGS)
  })

  it('任務收陣列與物件；沒有 task 鍵的那一筆略過；文風重複的只留第一個', () => {
    const list = sanitizePromptDefaults({ tasks: [{ task: 'judge', pre: '前', scene: { cache: true }, volatile: ['actor', 'actor', 3], lore: { on: true, form: 'brief' } }, { pre: 'x' }, null], styles: [{ id: 'a', text: '一', adult: true }, { id: 'a', text: '二' }, { id: 'b' }] })
    expect(Object.keys(list.tasks)).toEqual(['judge'])
    expect(list.tasks.judge).toMatchObject({ pre: '前', scene: { cache: true }, volatile: ['actor'], lore: { on: true, form: 'brief' } })
    expect(list.styles).toEqual([{ id: 'a', name: 'a', text: '一', on: true, applies: [], adult: true }])
    expect(Object.keys(sanitizePromptDefaults({ tasks: { narrate: { sections: { role: '字' } }, judge: 3 } }).tasks)).toEqual(['narrate'])
  })
})

describe('PROMPTS 6.8、2.6：正文正則與輸出清理', () => {
  const at = { task: 'narrate', place: 'output', scope: 'store' } as const
  const rule = (o: Rec) => ({ id: 'r', find: 'a', replace: '', on: true, ...o }) as never

  it('編不過的正則跳過、其他照套；關著的、別的位置、別的任務不套；trimStrings 在取代之後拿掉', () => {
    expect(compileRegex({ find: '(' })).toBeNull()
    expect(compileRegex({ find: 'a', flags: 'gi' })!.flags).toBe('gi')
    expect(applyRegex('aAb', [rule({ find: '(' }), rule({ flags: 'i', replace: '[$&]', trimStrings: ['', '['] })], at)).toBe('a]A]b')
    expect(regexApplies(rule({ on: false }), at)).toBe(false)
    expect(regexApplies(rule({ places: ['input'] }), at)).toBe(false)
    expect(regexApplies(rule({ scope: 'display' }), at)).toBe(false)
    expect(regexApplies(rule({ tasks: ['judge'] }), at)).toBe(false)
  })

  it('關掉的清理標籤不動；清完是空的回原文；HTML 外殼、script、style 剝掉', () => {
    const tags = (on: boolean) => [{ tag: 'options', mode: 'strip' as const, on }]
    expect(cleanOutput('雨。<options>走</options>', tags(false))).toBe('雨。<options>走</options>')
    expect(cleanOutput('雨。<options>走</options>', tags(true))).toBe('雨。')
    expect(cleanOutput('<options>走</options>', tags(true))).toBe('<options>走</options>')
    expect(cleanOutput('<!DOCTYPE html><html><body>雨。<style>a{}</style><script>x()</script></body></html>', [])).toBe('雨。')
  })

  it('自己寫的正則把正文整段刪光：留原本的正文，<covered> 還在（不變式 1447）', () => {
    expect(processProse('雨下著。\n<covered>1</covered>', 'narrate', [rule({ find: '[\\s\\S]+' })], [])).toBe('雨下著。\n<covered>1</covered>')
    expect(processProse('', 'narrate', [], [])).toBe('')
  })

  it('網內的標記不成對：補成對的，字不動（PROMPTS 2.6；0e3）', () => {
    expect(wrapNet('字', undefined)).toBe('字')
    expect(wrapNet('  ', 'whole')).toBe('  ')
    expect(wrapNet('字</net>外', 'part')).toBe('<net>字</net>外')
    expect(wrapNet('<net>一<net>二</net>三</net>', 'part')).toBe('<net>一二</net>三')
    expect(wrapNet('外<net>一', 'part')).toBe('外<net>一\n</net>')
    expect(wrapNet('〔網〕一', 'whole')).toBe('〔網〕一')
  })
})

describe('PROMPTS 2.6（匯入的 SillyTavern 預設）：讀匯入區塊', () => {
  it('不是物件、沒有條目：null；每一欄是壞資料：不丟錯，壞的條目丟掉，好的留著', () => {
    for (const j of [undefined, null, 'x', [], {}, { entries: {} }]) expect(readImported(j)).toBeNull()
    for (const key of ['id', 'name', 'role', 'text', 'on', 'place', 'marker', 'group']) {
      for (const j of JUNK) {
        const b = readImported({ on: true, entries: [{ id: 'a', text: '好', on: true }, { id: 'b', text: '字', on: true, [key]: j }], sampling: j, prefill: j, name: j })!
        expect(b.entries[0]).toMatchObject({ id: 'a', role: 'system', place: 'front', name: 'a' })
      }
    }
  })

  it('最多讀 1000 條；同一組單選開著兩條時只留第一條；深度是負的當前段', () => {
    const many = readImported({ on: true, entries: Array.from({ length: 1005 }, (_, i) => ({ id: `e${i}`, text: 'x', on: true })) })!
    expect(many.entries).toHaveLength(1000)
    const g = { name: '文風', exclusive: true }
    const b = readImported({ on: true, entries: [{ id: 'a', text: '1', on: true, group: g }, { id: 'b', text: '2', on: true, group: g }, { id: 'c', text: '3', on: true, place: { depth: -1 } }] })!
    expect(b.entries.map((e) => e.on)).toEqual([true, false, true])
    expect(b.entries[2]!.place).toBe('front')
  })

  it('只在寫正文生效；取樣範圍外的那一欄不用', () => {
    const set = { imported: { on: true, entries: [{ id: 'a', text: 'x', on: true }] } }
    expect(stActive(set, true)).not.toBeNull()
    expect(stActive(set, false)).toBeNull()
    expect(stActive({ imported: { ...set.imported, on: false } }, true)).toBeNull()
    expect(stParams('x')).toBeUndefined()
    expect(stParams({ temperature: 99, top_p: 0.9 }) ?? {}).not.toHaveProperty('temperature')
  })

  it('開關：沒有匯入、沒有這一條、條目壞掉時原樣回一份，不丟錯；原物件不動', () => {
    expect(setStEntry({}, 'a', true)).toEqual({})
    expect(setStImported({}, true)).toEqual({})
    const set = { imported: { on: false, entries: [null, { id: 'a', on: false, group: { name: 'g', exclusive: true } }, { id: 'b', on: true, group: { name: 'g', exclusive: true } }] } }
    expect(setStEntry(set, 'zz', true)).toEqual(set)
    const next = setStEntry(set, 'a', true) as typeof set
    expect((next.imported.entries as Rec[]).map((e) => e?.on)).toEqual([undefined, true, false])
    expect(set.imported.entries[1]).toMatchObject({ on: false })
    expect(setStImported(set, true).imported.on).toBe(true)
  })
})

describe('PROMPTS 2.6、2.9：酒館的巨集寫得不完整時原樣留著，不丟錯', () => {
  const ctx = () => ({ user: '米拉', char: '阿蓮', lastUserMessage: '嗨', time: '22:10', date: '第 3 天', vars: new Map<string, string>(), rng: deriveRng({ seed: 1, cursor: 0 }, 's3') })
  const m = (t: string) => stMacros(t, ctx())

  it('變數：沒有值的寫法、單冒號的寫法原樣留著；加到沒有的變數從 0 開始；文字的變數不加一', () => {
    expect(m('{{setvar::a}}|{{addvar::a}}')).toBe('{{setvar::a}}|{{addvar::a}}')
    expect(m('{{setvar:a:1}}')).toBe('{{setvar:a:1}}')
    expect(m('{{addvar::n::5}}{{addvar::n::2}}{{getvar::n}}')).toBe('7')
    expect(m('{{addvar::t::甲}}{{addvar::t::乙}}{{getvar::t}}')).toBe('甲乙')
    expect(m('{{incvar::n}}{{incvar::n}}')).toBe('12')
    expect(m('{{setvar::t::甲}}{{incvar::t}}{{getvar::t}}')).toBe('甲')
    expect(m('{{getvar::none}}')).toBe('')
  })

  it('括號沒收尾、多一個收尾、註解沒收尾、認不得的名字：原樣留著', () => {
    for (const t of ['{{user', '{{// 沒關', '{{pick::a::b}}', '{{setglobalvar::a::1}}']) expect(m(t)).toBe(t)
    expect(m('}}{{USER}}')).toBe('}}米拉')
    expect(m('{{// 註 {{user}} }}後{{newline}}{{noop}}完')).toBe('後\n完')
    expect(m('甲\n\n{{trim}}\n乙{{time}}{{date}}{{lastUserMessage}}')).toBe('甲乙22:10第 3 天嗨')
  })

  it('擲骰：寫錯的骰子是空字串，不丟錯；只寫數字當一顆那麼多面的', () => {
    expect(m('{{roll::xx}}')).toBe('')
    const n = Number(m('{{roll:6}}'))
    expect(n).toBeGreaterThanOrEqual(1)
    expect(n).toBeLessThanOrEqual(6)
    expect(['甲', '乙']).toContain(m('{{random:甲, 乙}}'))
  })
})

describe('PROMPTS 2.6「對話紀錄的轉接」：報告缺欄位、條目算完是空的', () => {
  const report = (o: Rec): Report => ({ id: 'r1', kind: 'action', action: 'x', outcome: { result: 'done', summary: '' }, ...o }) as unknown as Report
  const block = (entries: Rec[], o: Rec = {}) => readImported({ name: '測試', on: true, entries: entries.map((e) => ({ on: true, ...e })), ...o })!
  const HIST = { id: 'h', text: '', marker: 'chatHistory' }

  it('行動摘要：行動的名字、事件的名字、不像 id 的原字、報告種類的中文名，都沒有是空的', () => {
    const { k } = makeGame({ features: [kinds('event')], content: [makePack('base', { event: [{ id: 'ev_rain', name: '夜雨' }, { id: 'ev_bare' }] })] }).game
    expect(stActionLine(k, 'ev_rain', 'event')).toBe('（夜雨）')
    expect(stActionLine(k, 'ev_bare', 'event')).toBe('（事件）')
    expect(stActionLine(k, '看雨', 'zzz')).toBe('（看雨）')
    expect(stActionLine(undefined, undefined, undefined)).toBe('')
    expect(stActionLine(k, 'some.id', 'nope')).toBe('')
    expect(reportUserLine(k, report({ input: '  我走進去 ' }))).toBe('我走進去')
  })

  it('寫正文的輸入沒有報告、對象沒有名字：只給有的', () => {
    expect(stChatOf(undefined, {})).toEqual({})
    expect(stChatOf(undefined, { report: { target: { id: 'x' } }, direction: ' 慢一點 ' })).toEqual({ user: '慢一點' })
    expect(stChatOf(undefined, { report: { input: '嗨', target: { name: '阿蓮' } }, direction: 'x' })).toEqual({ user: '嗨', char: '阿蓮' })
  })

  it('歷史的正則：內建的略過；深度外的不套；沒有深度時只套存檔的', () => {
    const rules = [
      { id: 'b', builtin: 'think', find: '', replace: '', on: true },
      { id: 's', find: '甲', replace: '乙', on: true, places: ['input'], scope: 'store' },
      { id: 'p', find: '乙', replace: '丙', on: true, places: ['input'], scope: 'prompt', minDepth: 2 },
      { id: 'o', find: '丁', replace: '', on: true, scope: 'prompt', maxDepth: 1 },
    ] as never
    expect(stHistoryRegex('甲', 'user', null, rules, 'narrate')).toBe('乙')
    expect(stHistoryRegex('甲', 'user', 1, rules, 'narrate')).toBe('乙')
    expect(stHistoryRegex('甲', 'user', 2, rules, 'narrate')).toBe('丙')
    expect(stHistoryRegex('<think>丁</think>', 'assistant', 1, rules, 'narrate')).toBe('<think></think>')
    expect(stHistoryRegex('丁', 'assistant', 2, rules, 'narrate')).toBe('丁')
  })

  it('沒有狀態、沒有變數、沒有對話：組得出來；空的條目不送，沒有前段就沒有橋接句', () => {
    const r = composeSt({ block: block([{ id: 'a', text: '{{noop}}' }, { id: 'd', text: '{{// 空的}}', place: { depth: 1 } }, HIST, { id: 'l', text: '{{char}}{{user}}', place: 'late' }], { prefill: { text: ' ' } }), task: 'narrate', target: 'narrate', chat: undefined, vars: {}, regex: [] })
    expect(r.system).toEqual([])
    expect(r.before.map((b) => [b.id, b.text])).toEqual([['st.entry:l', ST_CHAR_FALLBACK]])
    expect(r.prefill).toBeUndefined()
    expect(r.lastUserMessage).toBe('')
  })

  it('歷史裡有沒有原話也沒有名字的一份：只帶正文；收回的、沒有正文的不帶；第一則是 AI 時前面補一則', () => {
    const state = { reports: [report({ id: 'r0', kind: 'zz', action: 'a.b', narration: { text: '第一段' } }), report({ id: 'r1', retracted: true, narration: { text: '收回' } }), report({ id: 'r2', narration: {} })], rng: { seed: 1, cursor: 0 } } as unknown as GameState
    const r = composeSt({ state, block: block([{ id: 'a', text: '前段' }, HIST, { id: 'd', text: '很深', place: { depth: 99 }, role: 'assistant' }]), task: 'narrate', target: 'narrate', chat: { user: ' ' }, vars: {}, regex: [] })
    expect(r.system.map((b) => b.text)).toEqual(['前段', ST_BRIDGE])
    expect(r.before.map((b) => b.id)).toEqual(['st.start', 'st.entry:d', 'st.history:r0:assistant'])
  })
})

describe('PROMPTS 2.9、2.10：變數', () => {
  it('字典裡沒有的換成空字串；酒館的巨集與帶參數的原樣留著', () => {
    expect(fillVars('{{player}}{{nope}}{{user}}{{random::a}}', { player: '米拉' })).toBe('米拉{{user}}{{random::a}}')
    expect(varsIn('{{a}}{{a}}{{b}}')).toEqual(['a', 'b'])
    expect(unknownVars('{{a}}{{user}}{{b}}', ['a'])).toEqual(['b'])
  })

  it('狀態缺時間、位置、主角，內容沒有名字、街區查不到：值是空字串或 id，不丟錯', () => {
    const { game } = makeGame({ features: [kinds('district', 'block')], content: [makePack('base', { district: [{ id: 'd1' }], block: [{ id: 'b1', name: '井', facilities: { F1: { name: '店' }, F2: {} } }] })] })
    const value = (id: string, s: unknown): string => String(game.k.prompts.vars.get(id)!.value(s as never))
    const loc = (location: unknown) => ({ ...game.state, location })
    for (const id of ['player', 'date', 'time', 'slot', 'district', 'block', 'facility']) expect(value(id, { actors: {} }), id).toBe('')
    expect(value('player', { pc: 'gone', actors: {} })).toBe('')
    expect(value('district', loc({ district: 'd1' }))).toBe('d1')
    expect(value('block', loc({ block: 'b_gone' }))).toBe('b_gone')
    expect(value('facility', loc({ block: 'b1', facility: 'F1' }))).toBe('店')
    expect(value('facility', loc({ block: 'b1', facility: 'F2' }))).toBe('F2')
    expect(value('facility', loc({ facility: 'F9' }))).toBe('F9')
  })
})

describe('PROMPTS 2.6：整條走一次，匯入區塊壞掉時照沒有匯入寫', () => {
  it('imported 是壞資料：正文照寫，請求和沒有匯入時一樣', async () => {
    const run = async (imported: unknown) => {
      const fake = new FakeProvider()
      const { game } = makeGame({ fake, promptset: { ...blankPromptset('x'), ...(imported === undefined ? {} : { imported }) } as never })
      expect((await game.act({ kind: 'free', text: '看雨' })).status).toBe('applied')
      await game.textIdle()
      expect(game.state.reports.at(-1)!.narration?.text).toBeTruthy()
      const r = fake.requestsFor('narrate')[0]!
      return JSON.stringify([r.system, r.messages])
    }
    const base = await run(undefined)
    for (const j of [3, 'x', [], {}, { on: true, entries: 'x' }, { on: true, entries: [null, { id: 3 }] }]) expect(await run(j), JSON.stringify(j)).toBe(base)
  })
})
