// 驗收測試：dev/work/M7-context-core.md（dev/adr/0036；dev/work/M7-context-design.md）的核心部分。
//   npc／faction 的描述欄位與檢查（core/content/desc.ts）、揭露（core/rules/reveal.ts 的 gateHolds）、meta-schema 的 desc／suggest。
// 不變式 2201～2203。場景層、組裝與其餘（2200、2204～2217）在 tests/shell/M7-context-core.test.ts。
// 不做詞表檢查：描述裡的字原樣收（最高準則）。

import { describe, expect, it } from 'vitest'
import { DESC_HARD_MAX, FACTION_DESC_FIELDS, NPC_DESC_FIELDS, clone, descFieldIssues, descFieldNotes, descFieldProblems, fieldTableProblems, gateHolds, knowsProblems, secretProblems } from '../../src'
import { loadWorld } from '../../src/shell/packs'
import { makeGame, makePack } from '../../src/testkit'

type Rec = Record<string, any>

// =================================================================================================================================
describe('2201：npc 與 faction 的描述欄位與檢查（只看格式與字數，不看內容）', () => {
  const npc = (o: Rec = {}): Rec => ({ id: 'npc_t', name: '測試', ...o })

  it('NPC_DESC_FIELDS 照 DATA 1.4 節的順序與上限；faction 的十欄', () => {
    expect(NPC_DESC_FIELDS.map((f) => f.id)).toEqual(['appearance', 'outfit', 'personality', 'background', 'work', 'wants', 'fears', 'leanings', 'hook', 'lines', 'pitch', 'adult_notes', 'secret', 'knows'])
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'appearance')).toMatchObject({ suggest: 150, max: 400 })
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'lines')).toMatchObject({ suggest: 40, max: 80, list: { suggest: 4, max: 6 } })
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'adult_notes')!.adult).toBe(true)
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'secret')).toMatchObject({ special: 'secret', name: '秘密', suggest: 120, max: 300 })
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'knows')).toMatchObject({ special: 'knows', name: '認識', max: 40, list: { max: 8 } })
    expect(FACTION_DESC_FIELDS.map((f) => f.id)).toEqual(['business', 'look', 'history', 'creed', 'leader', 'inside', 'hold', 'rival_notes', 'culture', 'voice'])
    for (const f of [...NPC_DESC_FIELDS, ...FACTION_DESC_FIELDS]) expect(f.suggest, f.id).toBeLessThanOrEqual(f.max)
  })

  // M7-plan 9.41 W10 (b)：建議字數與上限只在編輯器提醒（descFieldNotes），載入照收、送出時照配方的 each 截；
  // 載入只擋格式與硬上限 DESC_HARD_MAX（4,000 字），而且只丟那一欄
  it('載入檢查只看格式與硬上限：appearance 401 字不回錯、4,001 字回錯；lines 不是陣列回錯、7 句不回錯；secret.gate.minSink 101 回錯；knows 的 npc 不是 npc_ 開頭回錯、9 筆不回錯', () => {
    const p = (e: Rec) => descFieldProblems(e, NPC_DESC_FIELDS)
    expect(DESC_HARD_MAX).toBe(4_000)
    expect(p(npc({ appearance: '字'.repeat(401) }))).toEqual([])
    expect(p(npc({ appearance: '字'.repeat(4_000) }))).toEqual([])
    expect(p(npc({ appearance: '字'.repeat(4_001) }))).not.toEqual([])
    expect(p(npc({ appearance: 3 }))).not.toEqual([])
    expect(p(npc({ lines: Array(7).fill('一句。') }))).toEqual([])
    expect(p(npc({ lines: ['字'.repeat(81)] }))).toEqual([])
    expect(p(npc({ lines: Array(5).fill('字'.repeat(801)) }))).not.toEqual([])
    expect(p(npc({ lines: '一句。' }))).not.toEqual([])
    expect(secretProblems({ text: '秘密。', gate: { minSink: 101 } })).not.toEqual([])
    expect(secretProblems({ text: '秘密。', gate: { minSink: 100, flags: ['f_a'] } })).toEqual([])
    expect(secretProblems({ text: '字'.repeat(301), gate: {} })).toEqual([])
    expect(secretProblems('秘密')).not.toEqual([])
    expect(knowsProblems([{ npc: 'gen_x', rel: '朋友' }])).not.toEqual([])
    expect(knowsProblems([{ npc: 'npc_x', rel: '朋友' }])).toEqual([])
    expect(knowsProblems(Array(9).fill({ npc: 'npc_x', rel: '朋友' }))).toEqual([])
    expect(knowsProblems([{ npc: 'npc_x', rel: '字'.repeat(41) }])).toEqual([])
    expect(knowsProblems([{ npc: 'npc_x', rel: '' }])).not.toEqual([])
    // descFieldProblems 把 special 的兩欄交給 secretProblems、knowsProblems；每一個問題標是哪一欄
    expect(p(npc({ secret: { text: '秘密。', gate: { minSink: 101 } } }))).not.toEqual([])
    expect(p(npc({ knows: [{ npc: 'gen_x', rel: '朋友' }] }))).not.toEqual([])
    expect(p(npc({ secret: { text: '字'.repeat(4_001), gate: {} } }))).not.toEqual([])
    expect(descFieldIssues(npc({ appearance: 3, outfit: '字'.repeat(4_001), personality: '好。' }), NPC_DESC_FIELDS).map((x) => x.field)).toEqual(['appearance', 'outfit'])
  })

  it('編輯器的提醒 descFieldNotes：超過建議是 suggest、超過上限是 max；句數、秘密、認識的人照同樣兩級；格式不對的不提醒', () => {
    const n = (e: Rec) => descFieldNotes(e, NPC_DESC_FIELDS).map((x) => [x.field, x.level])
    expect(n(npc({ appearance: '字'.repeat(150) }))).toEqual([])
    expect(n(npc({ appearance: '字'.repeat(151) }))).toEqual([['appearance', 'suggest']])
    expect(n(npc({ appearance: '字'.repeat(401) }))).toEqual([['appearance', 'max']])
    expect(n(npc({ lines: Array(7).fill('一句。') }))).toEqual([['lines', 'max']])
    expect(n(npc({ lines: ['字'.repeat(81)] }))).toEqual([['lines', 'max']])
    expect(n(npc({ secret: { text: '字'.repeat(301), gate: {} } }))).toEqual([['secret', 'max']])
    expect(n(npc({ knows: Array(9).fill({ npc: 'npc_x', rel: '朋友' }) }))).toEqual([['knows', 'max']])
    expect(n(npc({ knows: [{ npc: 'npc_x', rel: '字'.repeat(41) }] }))).toEqual([['knows', 'max']])
    expect(n(npc({ appearance: 3, lines: '一句。' }))).toEqual([])
    for (const x of descFieldNotes(npc({ appearance: '字'.repeat(401) }), NPC_DESC_FIELDS)) expect(x.msg).toContain('appearance')
  })

  it('內容種類 npc 與 faction 接上這些檢查（問題帶 field）；超過上限不回錯、超過硬上限回錯；含任何字詞的描述都不回錯（不篩選）', () => {
    const { game } = makeGame()
    expect(game.k.content.validate('npc', [npc({ appearance: '字'.repeat(401) })])).toEqual([])
    expect(game.k.content.validate('npc', [npc({ appearance: '字'.repeat(4_001) })])).not.toEqual([])
    expect(game.k.content.validateEntries('npc', [npc({ appearance: '字'.repeat(4_001) })]).map((x) => x.field)).toEqual(['appearance'])
    expect(game.k.content.validateEntries('npc', [{ id: 'bad', name: 'x' }]).map((x) => x.field)).toEqual([undefined])
    expect(game.k.content.validate('npc', [npc({ secret: { text: '秘密。', gate: { minSink: 101 } } })])).not.toEqual([])
    const anything = '血、性、毒品、髒話、<script>alert(1)</script>、未審的字。'
    expect(game.k.content.validate('npc', [npc({ appearance: anything, personality: anything, adult_notes: anything, lines: [anything.slice(0, 40)], secret: { text: anything, gate: { flags: ['x'] } }, knows: [{ npc: 'npc_y', rel: '前任' }] })])).toEqual([])
    const fac = { id: 'f_t', name: '測試會', short: '測', class: 'street' }
    expect(game.k.content.validate('faction', [{ ...fac, look: '字'.repeat(301) }])).toEqual([])
    expect(game.k.content.validate('faction', [{ ...fac, look: '字'.repeat(4_001) }])).not.toEqual([])
    expect(game.k.content.validate('faction', [{ ...fac, look: anything, voice: anything }])).toEqual([])
  })

  it('玩家的包：描述欄位壞了只丟那一欄，這一筆照收（其餘欄位都在）；載入報告列在 dropped、狀態 partial；整筆的問題照舊剔除整筆', () => {
    const pack = makePack('player', {
      npc: [
        { id: 'npc_long', name: '長', appearance: '字'.repeat(4_001), personality: '話少。', lines: '不是陣列' },
        { id: 'npc_fine', name: '好', appearance: '字'.repeat(401) },
        { id: 'bad_id', name: '壞', personality: '好。' },
      ],
    }, { id: 'p_desc' })
    const w = loadWorld({ features: [], builtin: [], packs: [pack] })
    const long = w.k.content.get('npc', 'npc_long') as Rec
    expect(long).toBeDefined()
    expect(long.personality).toBe('話少。')
    expect('appearance' in long).toBe(false)
    expect('lines' in long).toBe(false)
    expect(Array.from((w.k.content.get('npc', 'npc_fine') as Rec).appearance as string)).toHaveLength(401)
    expect(w.k.content.get('npc', 'bad_id')).toBeUndefined()
    const row = w.report.packs.find((r) => r.id === 'p_desc')!
    expect(row.status).toBe('partial')
    expect(row.dropped!.map((d) => [d.id, d.field])).toEqual([['npc_long', 'appearance'], ['npc_long', 'lines']])
    expect(row.excluded.map((x) => x.id)).toEqual(['bad_id'])
    // 只丟了欄位、沒有剔除任何一筆時也是 partial
    const only = loadWorld({ features: [], builtin: [], packs: [makePack('player', { npc: [{ id: 'npc_a', name: 'A', outfit: 5 }] }, { id: 'p_only' })] })
    const r2 = only.report.packs.find((r) => r.id === 'p_only')!
    expect([r2.status, r2.excluded.length, r2.dropped!.map((d) => d.field)]).toEqual(['partial', 0, ['outfit']])
    expect(only.k.content.get('npc', 'npc_a')).toBeDefined()
  })
})

// =================================================================================================================================
describe('2202：揭露的條件 gateHolds', () => {
  it('旗標全部成立而且主角的沉溺到下限；filter:no_x 在篩選關掉 x 時成立；undefined、false、0、空字串是不成立', () => {
    const { game } = makeGame()
    const s = clone(game.state)
    s.flags = { f_a: true, f_b: 0, f_c: '', f_d: 'yes' }
    s.actors[s.pc!]!.sink = 30
    expect(gateHolds(s, {})).toBe(true)
    expect(gateHolds(s, { flags: ['f_a', 'f_d'] })).toBe(true)
    expect(gateHolds(s, { flags: ['f_a', 'f_b'] })).toBe(false)
    expect(gateHolds(s, { flags: ['f_c'] })).toBe(false)
    expect(gateHolds(s, { flags: ['f_missing'] })).toBe(false)
    expect(gateHolds(s, { minSink: 30 })).toBe(true)
    expect(gateHolds(s, { minSink: 31 })).toBe(false)
    expect(gateHolds(s, { flags: ['filter:no_tg_x'] })).toBe(false)
    s.rules.contentOff = ['tg_x']
    expect(gateHolds(s, { flags: ['filter:no_tg_x'] })).toBe(true)
    expect(gateHolds(s, { flags: ['filter:tg_x'] })).toBe(false)
  })
})

// =================================================================================================================================
describe('2203：欄位表的 meta-schema 收 x-cpp.desc 與 x-cpp.suggest', () => {
  const table = (meta: Rec) => ({
    kind: 'faction', 'x-cpp': { category: 'world', group: '勢力', label: '勢力', edit: 'form', order: 1 },
    type: 'object', required: ['id', 'name'],
    properties: {
      id: { type: 'string', 'x-cpp': { label: 'id' } },
      name: { $ref: 'cpp:text', 'x-cpp': { label: '名字' } },
      look: { type: 'string', maxLength: 300, 'x-cpp': { label: '樣子', help: '這個勢力看起來的樣子，建議 100 字以內。', widget: 'longtext', ...meta } },
      lines: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 80 }, 'x-cpp': { label: '台詞', widget: 'list', desc: true, suggest: 40 } },
    },
    examples: [{ id: 'f_a', name: 'A' }, { id: 'f_b', name: 'B', look: '樣子。', lines: ['一句。'] }],
  })

  it('desc: true、suggest: 正整數 合格；desc 寫成字串、suggest 是 0 或小數被擋', () => {
    expect(fieldTableProblems(table({ desc: true, suggest: 100 }))).toEqual([])
    expect(fieldTableProblems(table({ desc: 'yes', suggest: 100 }))).not.toEqual([])
    expect(fieldTableProblems(table({ desc: true, suggest: 0 }))).not.toEqual([])
    expect(fieldTableProblems(table({ desc: true, suggest: 1.5 }))).not.toEqual([])
  })
})
