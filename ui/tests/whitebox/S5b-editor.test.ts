// 白箱 S5b：AI 工坊與世界編輯器的純函式（ui/src/lib）。只加測試、不改程式。匯入的內容只看有沒有原樣留著，不看內容。
// 規格：PROMPTS 2.5、2.6、3.5、9、10.1 節；UI 15.2 節；features/lore/README.md。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it } from 'vitest'
import { baseEntry, keysOfText, lorePartsOf, loreRows, modeName, withLoreEdit, withLoreName, withNewLore, withoutAddedLore, withoutLoreOverride } from '../../src/lib/loreEdit'
import { isOneOrMany, modeOf, moveAt, setAt, switchMode } from '../../src/lib/oneOrMany'
import { PASSIVE_KIND_NAME, amountModeOf, blankPassive, isGrantField, isPassiveField, joinList, kindOfPassive, patchRow, splitList, withAmountMode, withKind, type PassiveKind } from '../../src/lib/passiveEdit'
import { edgePath, fit, layoutUsage } from '../../src/lib/usageGraph'
import { cleanRows, idOk, regexRows, sectionText, taskChanged, withBuiltinRegex, withClean, withCustom, withHard, withNewCustom, withNewRegex, withNewStyle, withPrePost, withRecipe, withRegex, withSection, withShared, withTaskLore, withVar, withoutCustom, withoutRegex, withoutStyle, withoutTask } from '../../src/lib/promptEdit'
import { CELLS, changedCells, hasCell, patchCell, resetCells } from '../../src/lib/imagePromptEdit'
import { descCountOf, descUnitOf, splitFields } from '../../src/lib/descView'
import { entryName, plainPath, splitReason } from '../../src/lib/packView'
import { breakMark, layerSections, sceneMark, sectionOf } from '../../src/lib/previewLayers'
import { countsLine, itemLine, reportCount, samplingLines, sentEntries, stInfo, whatName } from '../../src/lib/stView'

const emptySet = () => ({ id: 's', name: 's', tasks: {}, hard: {}, styles: [], shared: {}, vars: {}, custom: [], regex: [] }) as any
const base = [
  { id: 'w1', uid: 1, comment: '一', key: ['a'], content: '原文', order: 10, extensions: { cpp: { mode: 'keyword', districts: ['d1'] } } },
  { id: 'w2', uid: 2, comment: '二', key: [], content: '乙', order: 5, extensions: { cpp: { mode: 'constant' } } },
]

describe('世界書的編輯（PROMPTS 第 9 節）', () => {
  it('壞的 lore 當空的；列照 order 排，標出改過哪幾欄', () => {
    for (const lore of [undefined, null, 3, [], { overrides: 'x', added: 3 }, { overrides: [null, 3], added: ['x'] }]) expect(lorePartsOf({ lore } as never)).toEqual({ overrides: [], added: [] })
    const set = { ...emptySet(), lore: { overrides: [{ uid: 1, content: '改', disable: true, extensions: { cpp: { mode: 'off' } } }] } }
    const rows = loreRows(base, set)
    expect(rows.map((r) => [r.id, r.changed, r.fields])).toEqual([['w2', false, []], ['w1', true, ['content', 'mode']]])
    expect(baseEntry(base, 'w1')!.content).toBe('原文')
    expect(baseEntry(base, 'nope')).toBeNull()
    expect([modeName('off'), modeName('x' as never)]).toEqual(['停用', 'x'])
  })
  it('改一欄、改回原樣就不留；停用再改回原本的方式也不留；原本的組不動', () => {
    const s0 = emptySet()
    const s1 = withLoreEdit(s0, base, 'w1', { content: '新' })
    expect(s1.lore).toEqual({ overrides: [{ uid: 1, content: '新' }] })
    expect(s0.lore).toBeUndefined()
    expect(withLoreEdit(s1, base, 'w1', { content: '原文' }).lore).toBeUndefined()
    const off = withLoreEdit(s1, base, 'w1', { mode: 'off' })
    expect(loreRows(base, off).find((r) => r.id === 'w1')!.entry).toMatchObject({ mode: 'off', content: '新' })
    expect(withLoreEdit(off, base, 'w1', { mode: 'keyword' }).lore).toEqual({ overrides: [{ uid: 1, content: '新' }] })
    expect(loreRows(base, withLoreEdit(withLoreEdit(s0, base, 'w1', { key: ['x'] }), base, 'w1', { order: 0 }))[0]).toMatchObject({ id: 'w1', entry: { key: ['x'], order: 0 } })
    expect(withoutLoreOverride(off, 1).lore).toBeUndefined()
  })
  it('新增的：uid 不撞、改得到、刪得掉；沒有 id 的照 user_<uid> 認', () => {
    const a = withNewLore(emptySet(), base)
    const b = withNewLore(a.set, [...base, { id: 'z', uid: 999_999 }])
    expect([a.id, b.id]).toEqual(['user_900001', 'user_1000000'])
    const c = withLoreName(withLoreEdit(b.set, base, a.id, { mode: 'constant' }), a.id, '名')
    expect((c.lore as any).added[0]).toMatchObject({ comment: '名', disable: false, extensions: { cpp: { mode: 'constant' } } })
    expect(withoutAddedLore(withoutAddedLore(c, a.id), b.id).lore).toBeUndefined()
    const raw = { ...emptySet(), lore: { added: [{ uid: 7, content: 'x' }] } }
    expect((withLoreEdit(raw, base, 'user_7', { content: 'y' }).lore as any).added).toEqual([{ uid: 7, content: 'y' }])
    expect(withoutAddedLore(raw, 'user_7').lore).toBeUndefined()
    expect(keysOfText(' a, b、，c\n')).toEqual(['a', 'b', 'c'])
  })
  // 匯入或手寫的組可以覆寫任何一欄、用 id 或 uid 指（features/lore/README.md；PROMPTS 第 9 節「覆寫」）
  const wide = { ...emptySet(), lore: { overrides: [{ uid: 1, comment: '新名字', extensions: { cpp: { districts: ['d9'] } } }] } }
  const byId = { ...emptySet(), lore: { overrides: [{ id: 'w1', content: '用 id 指的' }] } }
  it('前提：引擎認得這兩種覆寫，畫面的列也標成改過', () => {
    const w = loreRows(base, wide).find((r) => r.id === 'w1')!
    expect([w.changed, w.entry.districts]).toEqual([true, ['d9']])
    expect(w.fields).toEqual(['comment', 'districts'])
    expect(loreRows(base, byId).find((r) => r.id === 'w1')!.entry.content).toBe('用 id 指的')
  })
  it('S5b-8a 改這一條的內容，同一筆覆寫裡別的欄位（名字、區）要留著', () => {
    const w = loreRows(base, withLoreEdit(wide, base, 'w1', { content: '新' })).find((r) => r.id === 'w1')!
    expect(w.entry.content).toBe('新')
    expect(w.entry.districts).toEqual(['d9'])
  })
  it('不變式 4476：改世界書的一欄之後，用 id 指的覆寫併成一筆、別的欄位留著；改回原樣只拿掉那一欄', () => {
    const one = withLoreEdit(byId, base, 'w1', { content: '新' })
    expect((one.lore as any).overrides).toEqual([{ id: 'w1', content: '新' }])
    const two = withLoreEdit({ ...emptySet(), lore: { overrides: [{ uid: 1, comment: '名' }, { id: 'w1', content: '甲' }] } }, base, 'w1', { content: '原文' })
    expect((two.lore as any).overrides).toEqual([{ uid: 1, id: 'w1', comment: '名' }])
    const off = withLoreEdit(wide, base, 'w1', { mode: 'off' })
    expect(loreRows(base, withLoreEdit(off, base, 'w1', { mode: 'keyword' })).find((r) => r.id === 'w1')!.entry).toMatchObject({ mode: 'keyword', districts: ['d9'] })
  })
  it('S5b-8b 用 id 指的覆寫也恢復得了世界的樣子（「恢復」按了要有反應）', () => {
    // 「恢復」那一列的 uid 與 id 都給（只有 uid 認不出用 id 指的覆寫）
    expect(loreRows(base, withoutLoreOverride(byId, 1, 'w1')).find((r) => r.id === 'w1')!.entry.content).toBe('原文')
  })
})

describe('「一個或一串」與被動效果的表單（dev/adr/0040、0041）', () => {
  it('認形狀、換形狀、移動出界原樣', () => {
    const n = (...oneOf: unknown[]) => ({ oneOf }) as never
    expect([isOneOrMany(undefined), isOneOrMany({} as never), isOneOrMany(n({ type: 'string' })), isOneOrMany(n({ type: 'string' }, { type: 'array', items: { type: 'number' } })), isOneOrMany(n({ type: 'array', items: { type: 'string' } }, { type: 'string' }))]).toEqual([false, false, false, false, true])
    expect([modeOf(undefined), modeOf([])]).toEqual(['one', 'many'])
    expect([switchMode('a', 'many'), switchMode('', 'many'), switchMode(undefined, 'many'), switchMode(['b'], 'many'), switchMode('a', 'one'), switchMode(['', 3, 'c'], 'one'), switchMode([], 'one')]).toEqual([['a'], [''], [''], ['b'], 'a', 'c', undefined])
    expect(setAt(['a', 3], 0, 'z')).toEqual(['z', '3'])
    expect([moveAt([1, 2], 0, -1), moveAt([1, 2], 1, 1), moveAt([1, 2], 0, 1)]).toEqual([[1, 2], [1, 2], [2, 1]])
  })
  it('七種被動換來換去：都認得回自己、if 與 label 留著、per 留著', () => {
    for (const k of Object.keys(PASSIVE_KIND_NAME) as PassiveKind[]) {
      const r = withKind({ mod: 'hit', per: { track: 'hp', every: 5, amount: 2 }, if: { x: 1 }, label: 'L' }, k)
      expect(kindOfPassive(r), k).toBe(k)
      expect(r, k).toMatchObject({ if: { x: 1 }, label: 'L' })
      expect(amountModeOf(withKind({ amount: 0 }, k)), k).toBe('amount')
    }
    expect(withKind({ amount: 'x' }, 'mod').amount).toBe(1)
    expect(kindOfPassive({ foo: 1 })).toBeNull()
    expect(blankPassive()).toEqual({ mod: 'hit', amount: 1 })
    expect(withAmountMode(withAmountMode({ mod: 'hit', amount: 3 }, 'per'), 'amount')).toEqual({ mod: 'hit', amount: 1 })
  })
  it('拆字串、改一格、認欄位', () => {
    expect([splitList('a，b、 ,\nc'), joinList(['a', 1]), joinList('a')]).toEqual([['a', 'b', 'c'], 'a、1', ''])
    expect([patchRow({ a: 1 }, 'a', ''), patchRow({ a: 1 }, 'a', []), patchRow({}, 'a', 0)]).toEqual([{}, {}, { a: 0 }])
    const f = { key: 'effects', widget: 'json', label: '被動效果' } as never
    expect([isPassiveField(f, 1), isPassiveField(f, 2), isGrantField({ key: 'grant', widget: 'json' } as never, 'perk', 1), isGrantField({ key: 'grant', widget: 'json' } as never, 'item', 1)]).toEqual([true, false, true, false])
  })
})

describe('「用在哪」的圖（UI 15.2.3）', () => {
  const use = (o: object) => ({ kind: 'npc', id: 'n', reads: { flags: [], counters: [] }, writes: { flags: [], counters: [] }, refs: [], usedBy: [], scheduledBy: [], ...o }) as never
  const opt = { width: 100, kindLabel: (k: string) => `「${k}」` }
  it('什麼都沒有也畫得出中間那一筆，寬度有下限，不出現負的寬', () => {
    const g = layoutUsage(use({}), opt)
    expect([g.nodes.length, g.edges.length, g.width]).toEqual([1, 0, 260])
    for (const n of g.nodes) expect(n.w > 0 && n.h > 0 && n.y >= 0).toBe(true)
  })
  it('同一筆只畫一個、沒人寫的標提醒、引用不存在的標出來；超過上限收成「還有 N 個」，總數對得上', () => {
    const e = { kind: 'quest', id: 'q' }
    const g = layoutUsage(use({ reads: { flags: [{ name: 'f', writers: [], readers: [] }], counters: [{ name: 'c', writers: [e], readers: [] }] }, usedBy: [e, e], scheduledBy: [e], refs: Array.from({ length: 15 }, (_, i) => ({ kind: 'item', id: `i${i}`, exists: i > 0 })), writes: { flags: [{ name: 'f', writers: [], readers: [] }], counters: [] } }), { ...opt, width: 900 })
    const L = g.nodes.filter((n) => n.side === 'left'), R = g.nodes.filter((n) => n.side === 'right')
    expect(L.map((n) => [n.type, n.unwritten])).toEqual([['flag', true], ['counter', false], ['entry', undefined]])
    expect(R).toHaveLength(10)
    expect(R[1]).toMatchObject({ type: 'missing' })
    expect([R[0]!.unwritten, R[9]!.label]).toEqual([false, '7 個'])
    expect(g.edges.filter((x) => x.warn)).toHaveLength(2)
    expect(edgePath(L[0]!, g.nodes.at(-1)!)).toMatch(/^M[\d.]+,[\d.]+ C.+/)
    // 節點不互相重疊、不超出高度
    for (const side of [L, R]) side.forEach((n, i) => { expect(n.y + n.h).toBeLessThanOrEqual(g.height); if (i) expect(n.y).toBeGreaterThanOrEqual(side[i - 1]!.y + n.h) })
  })
  it('截字：放得下原樣、放不下加刪節號、不切壞表情', () => {
    expect([fit('', 10), fit('中文', 22), fit('中文字', 22), fit('😀😀😀', 24)]).toEqual(['', '中文', '中文…', '😀😀…'])
  })
})

describe('提示詞組的編輯（PROMPTS 2.5、2.6）', () => {
  it('段落、前後段：寫了、改了、拿掉之後組和原來一樣', () => {
    const s0 = emptySet()
    const s1 = withSection(withSection(s0, 't', 'a', '一'), 't', 'a', '二')
    expect([sectionText(s1, 't', 'a'), sectionText(s1, 't', 'b'), sectionText(s0, 't', 'a'), taskChanged(s1, 't'), taskChanged(s0, 't')]).toEqual(['二', undefined, undefined, true, false])
    expect(s1.tasks.t!.rules.diff).toHaveLength(1)
    expect(withSection(s1, 't', 'a', null)).toEqual(s0)
    expect(withSection(s0, 'x', 'a', null)).toEqual(s0)
    const p = withPrePost(withPrePost(s0, 't', 'pre', ''), 't', 'post', '後')
    expect(p.tasks.t).toMatchObject({ pre: '', post: '後' })
    expect(withPrePost(withPrePost(p, 't', 'pre', null), 't', 'post', null)).toEqual(s0)
    expect(withPrePost(s0, 't', 'pre', null)).toEqual(s0)
    expect(withoutTask(p, 't')).toEqual(s0)
    expect(withoutTask(s0, 't')).toEqual(s0)
  })
  it('世界書設定：不給沿用、給 null 拿掉、match 一直留著', () => {
    const s0 = emptySet()
    const a = withTaskLore(s0, 't', { modes: [], maxChars: 0, on: false, form: 'brief' })
    expect(a.tasks.t!.lore).toEqual({ modes: [], maxChars: 0, on: false, form: 'brief' })
    expect(withTaskLore(a, 't', {}).tasks.t!.lore).toEqual({ on: false, form: 'brief' })
    expect(withTaskLore(a, 't', { on: null, form: null })).toEqual(s0)
    expect(withTaskLore(a, 't', null)).toEqual(s0)
    expect(withTaskLore(s0, 't', null)).toEqual(s0)
    const m = { ...emptySet(), tasks: { t: { rules: { diff: [] }, lore: { match: 'm', on: true } } } }
    expect(withTaskLore(m, 't', null).tasks.t!.lore).toEqual({ match: 'm' })
    expect(withTaskLore(m, 't', { maxChars: 5 }).tasks.t!.lore).toEqual({ maxChars: 5, on: true, match: 'm' })
  })
  it('配方：和預設一樣的不寫、什麼都沒剩就拿掉；別類的不動', () => {
    const item = { kind: 'k', count: [3, 0, 9], chars: 200, fields: { npc: ['a', 'b'] } } as never
    const s0 = emptySet()
    expect(withRecipe(s0, 't', 'k', { count: 3, off: false, chars: 200, each: 200, fields: { npc: ['b', 'a'] } }, item)).toEqual(s0)
    const a = withRecipe(s0, 't', 'k', { count: 0, off: true, chars: 100, each: 50, fields: { npc: ['a'] } }, item)
    expect(a.tasks.t!.recipe).toEqual({ k: { count: 0, off: true, chars: 100, each: 50, fields: { npc: ['a'] } } })
    const b = withRecipe(withRecipe(s0, 't', 'people', { count: 0 }), 't', 'places', { count: 1 })
    expect(Object.keys(b.tasks.t!.recipe as object).sort()).toEqual(['people', 'places'])
    expect(withRecipe(withRecipe(b, 't', 'places', null), 't', 'people', null)).toEqual(s0)
    expect(withRecipe(s0, 't', 'people', null)).toEqual(s0)
  })
  it('開關、共用、變數、文風、自訂條目、正則、清理：加了再拿掉都回到原樣，id 不撞', () => {
    const s0 = emptySet()
    expect(withHard(withHard(s0, 'H1' as never, false), 'H1' as never, true)).toEqual(s0)
    expect(withShared(withShared(s0, 'a', ''), 'a', null)).toEqual(s0)
    expect(withVar(withVar(s0, 'a', '1'), 'a', null)).toEqual(s0)
    const st = withNewStyle(s0, { styles: [{ id: 'style_1' }] } as never)
    expect(st.id).toBe('style_2'); expect(withoutStyle(st.set, 'style_2')).toEqual(s0)
    const c1 = withNewCustom(s0, { adult: true }), c2 = withNewCustom(c1.set)
    expect([c1.id, c2.id]).toEqual(['custom_1', 'custom_2'])
    expect('adult' in withCustom(c1.set, 'custom_1', { adult: false, text: 'x' }).custom[0]!).toBe(false)
    expect(withCustom(s0, 'none', { text: 'x' })).toEqual(s0)
    expect(withoutCustom(c1.set, 'custom_1')).toEqual(s0)
    const r = withNewRegex(withNewRegex(s0).set)
    expect(r.id).toBe('regex_2')
    expect(withRegex(r.set, 'regex_1', { find: '(' }).regex[0]!.find).toBe('(')
    const off = withBuiltinRegex(withBuiltinRegex(s0, 'think', true), 'think', false)
    expect(off.regex).toHaveLength(1)
    const bid = off.regex[0]!.id
    expect(withRegex(off, bid, { find: 'x' }).regex[0]!.find).toBe('')
    expect(withoutRegex(off, bid).regex).toHaveLength(1)
    expect(regexRows(off).filter((x) => x.builtin)).toHaveLength(2)
    expect(regexRows(off).find((x) => x.builtin === 'think')!.on).toBe(false)
    const d = { clean: [{ tag: 'a' }] } as never
    const ch = withClean(s0, d, [])
    expect([cleanRows(s0, d).length, cleanRows(ch, d).length]).toEqual([1, 0])
    expect(withClean(ch, d, [{ tag: 'a' }] as never)).toEqual(s0)
    expect([idOk('custom_1'), idOk('中文'), idOk('')]).toEqual([true, false, false])
  })
  it('生圖提示詞：每一格只寫和預設不同的；改回來連上一層一起拿掉；恢復預設留著 rules', () => {
    const dflt = { style: 's', tags: { body: 'b' }, negative: { general: 'g' } }
    for (const c of CELLS) {
      const raw = patchCell(undefined, dflt, c, '改')!
      expect(changedCells(raw), c).toEqual([c])
      const back = c.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dflt)
      expect(patchCell(raw, dflt, c, back), c).toBeUndefined()
    }
    expect(patchCell({ tags: 3, x: 1 }, dflt, 'tags.body', 'z')).toEqual({ tags: { body: 'z' }, x: 1 })
    expect([hasCell(null, 'style'), hasCell({ tags: [] }, 'tags.body')]).toEqual([false, false])
    expect([resetCells({ style: 'x' }), resetCells(null), resetCells({ style: 'x', rules: { a: 1 } })]).toEqual([undefined, undefined, { rules: { a: 1 } }])
  })
})

describe('描述欄位的字數與被剔除的原因（DATA 1.4、UI 14 節）', () => {
  const f = (o: object) => ({ key: 'd', widget: 'text', label: 'x', desc: true, ...o }) as never
  it('描述組照 keys 的順序、缺的略過；沒有描述組全是一般的', () => {
    const fields = [{ key: 'a' }, { key: 'b' }, { key: 'c' }] as never
    expect(splitFields({ fields })).toMatchObject({ plain: fields, desc: [], label: '' })
    const s = splitFields({ fields, descGroup: { keys: ['c', 'zz', 'a'], label: '描述' } as never })
    expect([s.plain.map((x) => x.key), s.desc.map((x) => x.key)]).toEqual([['b'], ['c', 'a']])
  })
  it('字數：沒寫是 0、剛好等於建議不算超過、多一個字就算；陣列逐句算；物件的筆用「筆」', () => {
    expect(descCountOf(f({ desc: false }), 'x', undefined)).toBeNull()
    expect(descCountOf(f({ suggest: 3 }), undefined, undefined)).toMatchObject({ text: '0／建議 3', over: false })
    expect([descCountOf(f({ suggest: 3 }), '三個字', undefined)!.over, descCountOf(f({ suggest: 3 }), '四個字了', undefined)!.over]).toEqual([false, true])
    expect(descCountOf(f({ suggest: 3 }), { text: '四個字了' }, undefined)!.over).toBe(true)
    const l = descCountOf(f({ suggest: 2, listSuggest: 2, item: { widget: 'group' } }), [{ rel: '三個字' }, 'a', 3], undefined)!
    expect(l).toMatchObject({ text: '3／建議 2 筆', over: true })
    expect(l.items.map((x) => x.over)).toEqual([true, false, false])
    expect(descCountOf(f({}), [], undefined)).toMatchObject({ text: '0 句', over: false })
    expect(descUnitOf(f({ item: { widget: 'x', fields: [1] } }))).toBe('筆')
  })
  it('原因的路徑換成白話、原路徑留在細節；沒有路徑的原樣；名字查不到是 undefined', () => {
    expect(plainPath('stages[0].options[2].outcomes.success[1]')).toMatch(/^第 1 段 › 第 3 個選項 › .+時的第 2 筆效果$/)
    expect(plainPath('zzz[0]')).toBe('zzz 欄第 1 筆')
    for (const m of ['', '隨便一句話。', '找不到東西']) expect(splitReason(m)).toEqual({ text: m })
    const p = splitReason('quest/a：stages[0].text 太長')
    expect(p.detail).toBe('stages[0].text')
    expect(p.text).toContain('第 1 段')
    const packs = [{ id: 'p', content: { npc: [null, 'x', { id: 'a', name: ' 甲 ' }, { id: 'b', name: ' ' }, { id: 'c' }] } }]
    expect(['a', 'b', 'c', 'd'].map((id) => entryName(packs as never, 'p', 'npc', id))).toEqual(['甲', undefined, undefined, undefined])
    expect([entryName(undefined, 'p', 'npc', 'a'), entryName(packs as never, 'q', 'npc', 'a'), entryName(packs as never, 'p', 'zz', 'a')]).toEqual([undefined, undefined, undefined])
  })
})

describe('預覽的分段與酒館預設的畫面（PROMPTS 2.2、2.6）', () => {
  it('相鄰同一段放一起、來回切換分成好幾段；斷點與場景塊的字', () => {
    const r = (layer?: string) => ({ layer }) as never
    expect(layerSections([])).toEqual([])
    expect(layerSections([r('system'), r(), r('scene'), r('request'), r('scene')]).map((x) => [x.section, x.rows.length])).toEqual([['game', 2], ['scene', 1], ['request', 1], ['scene', 1]])
    expect(sectionOf('adult' as never)).toBe('game')
    expect([breakMark({} as never), breakMark({ cache: true, cacheLabel: '①' } as never), breakMark({ cache: true, cacheLabel: '場景' } as never), breakMark({ cache: true, cacheNo: 2 } as never)]).toEqual([null, '① 斷點', '場景斷點', '2 斷點'])
    expect([sceneMark({ scene: 'kept' } as never), sceneMark({ scene: 'new' } as never), sceneMark({})]).toEqual(['留著的', '這一次新加的', null])
  })
  it('沒有匯入、壞的匯入是 null；報告與預覽缺東西也有字', () => {
    for (const x of [undefined, null, 3, 'x', []]) expect(stInfo(x)).toBeNull()
    expect([samplingLines(null), samplingLines({ temperature: 0, top_k: 5, x: 1 })]).toEqual([[], ['溫度 0', 'top_k 5']])
    expect(itemLine({ what: 'entry', why: 'w', size: 12000 } as never)).toEqual({ name: '', why: 'w', size: '12,000' })
    expect(itemLine({ what: 'script', why: 'w', size: 5, name: 'n' } as never).size).toBe('')
    const rep = { kept: [1], adapted: [], skipped: [1, 2], warnings: [], counts: {} }
    expect(reportCount(rep as never)).toBe(3)
    expect([countsLine({ kind: 'worldbook', report: rep } as never), countsLine({ kind: 'preset', report: rep } as never)]).toEqual(['世界書條目 0 條', '條目 0、開著 0、正則 0、腳本 0'])
    expect(sentEntries(undefined, new Map())).toEqual({ items: [], history: 0 })
    expect(sentEntries({ system: [{ id: 'st.entry:a' }, { id: 'x' }], before: [{ id: 'st.history:1' }, { id: 'st.entry:b', role: 'user' }] } as never, new Map([['a', '甲']]))).toEqual({ items: [{ id: 'a', name: '甲', role: 'system' }, { id: 'b', name: 'b', role: 'user' }], history: 1 })
    expect([whatName('lore'), whatName('zz')]).toEqual(['世界書', 'zz'])
  })
})
