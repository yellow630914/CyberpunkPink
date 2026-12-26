// M7-engine-followups 的驗收，studio 與世界編輯器那一半（dev/work/M7-engine-followups.md 第 2、3、4、5、10、11 項；dev/adr/0024「實作補記：M7-engine-followups」）。
// 不變式 1470（lifeRowReach）、1471（沒宣告卻有人讀寫的計數器）、1472（blankField）、1473（效果與條件的種類清單、參數表）、
// 1478（工坊的樹與名字，studio 這一半）、1479（比較的每一列單獨恢復預設）、1480（文風的編輯）。外殼那一半在 tests/shell/M7-engine-followups.test.ts。
// 不做詞表檢查：只驗結構。

import { describe, expect, it } from 'vitest'
import type { FieldNode, FieldTable, FormField, ParamTable, Promptset, PromptTargetInfo, SchemaRoot } from '../../src'
import {
  CONDITION_GROUPS, FakeProvider, PARAM_TABLE_META, TASK_GROUPS, battleEffectKinds, blankEntry, blankField, buildUsage, buildView, checkEntry, checkNode, comparePrompts,
  conditionKinds, effectKinds, effectiveStyles, fieldsOfNode, formModel, hasTarget, kindCatalog, lifeRowReach, moveStyle, paramIndex, paramKey, paramTableProblems,
  promptTree, promptsCtx, resolveNode, sanitizePromptset, styleRows, targetLabel, undeclaredCounterMsg, usageOf, withStyle,
} from '../../src'
import { allFeatures } from '../../src/features'
import { whoHits } from '../../src/features/npcs/lifeRows'
import { makeGame, makePack } from '../../src/testkit'
import { BASE_PACK, CORE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, unknown>
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') for (const x of Object.values(v as Rec)) deepFreeze(x)
  return v && typeof v === 'object' ? Object.freeze(v) : v
}

/** 整組功能的一局（種類清單、工坊的樹都要真的登錄表）。 */
const fullGame = () => makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game

// =================================================================================================================================
describe('不變式 1470：lifeRowReach（npc_life 的一列會擲到世界裡的哪幾個 NPC；和執行時同一條比對）', () => {
  const npc = (id: string, kind?: string, name?: string) => ({ id, layers: [{ entry: { id, ...(kind !== undefined ? { kind } : {}), ...(name !== undefined ? { name } : {}) } }] })
  const view = {
    kinds: {
      npc: [npc('n_run', 'runner', '跑者'), npc('n_cit', 'citizen'), npc('n_staff', 'staff', '店員'), npc('n_old'), npc('n_odd', 'alien'),
        // 後面的層蓋前面的：生效的是最後一層
        { id: 'n_two', layers: [{ entry: { id: 'n_two', kind: 'citizen', name: '舊' } }, { entry: { id: 'n_two', kind: 'runner', name: '新' } }] }],
    },
  }

  it('沒寫 who 是所有人（runtime）；寫了 id、身分類照 whoHits；沒寫 kind 或寫錯算 citizen；點名但世界裡沒有的列進 missing', () => {
    const all = lifeRowReach(view, { id: 'nl_a', p: 0.1, result: {} })
    expect(all).toMatchObject({ all: true, classes: [], missing: [], runtime: true })
    expect(all.npcs.map((n) => n.id)).toEqual(['n_run', 'n_cit', 'n_staff', 'n_old', 'n_odd', 'n_two'])
    expect(all.npcs.every((n) => n.by.length === 0)).toBe(true)
    const r = lifeRowReach(view, { who: ['runner', 'n_staff', 'n_gone', 'n_staff'] })
    expect(r.npcs.map((n) => [n.id, n.kind, n.by])).toEqual([['n_run', 'runner', ['runner']], ['n_staff', 'staff', ['n_staff']], ['n_two', 'runner', ['runner']]])
    expect(r.npcs.find((n) => n.id === 'n_two')!.name).toBe('新')
    expect(r).toMatchObject({ all: false, classes: ['runner'], missing: ['n_gone'], runtime: true })
    const c = lifeRowReach(view, { who: 'citizen' })
    expect(c.npcs.map((n) => n.id)).toEqual(['n_cit', 'n_old', 'n_odd'])
    expect(c.npcs.find((n) => n.id === 'n_old')!.name).toBe('n_old')
    const only = lifeRowReach(view, { who: 'n_cit' })
    expect(only).toMatchObject({ all: false, classes: [], missing: [], runtime: false })
    expect(only.npcs.map((n) => n.id)).toEqual(['n_cit'])
  })

  it('寫了空的 who（[]、空字串）是誰都不擲，和執行時一樣；不是物件的列當作沒寫 who；沒有 npc 這一種也不崩', () => {
    for (const who of [[], '', [''], 3]) {
      const r = lifeRowReach(view, { who })
      expect(r, JSON.stringify(who)).toMatchObject({ all: false, npcs: [], classes: [], missing: [], runtime: false })
    }
    expect(lifeRowReach(view, null).all).toBe(true)
    expect(lifeRowReach({ kinds: {} }, { who: 'runner' })).toEqual({ all: false, npcs: [], classes: ['runner'], missing: [], runtime: true })
  })

  it('和執行時同一條：每一個 NPC、每一種 who，「被列出」等於 whoHits 有對上（沒寫 who 是全部）', () => {
    const whos: unknown[] = [undefined, 'runner', 'citizen', 'staff', 'n_cit', ['runner', 'staff'], ['n_old', 'citizen'], [], ['nope']]
    for (const who of whos) {
      const listed = new Set(lifeRowReach(view, who === undefined ? {} : { who }).npcs.map((n) => n.id))
      for (const e of view.kinds.npc) {
        const top = e.layers[e.layers.length - 1]!.entry as Rec
        const kind = ['citizen', 'runner', 'staff'].includes(top.kind as string) ? (top.kind as string) : 'citizen'
        const hit = who === undefined || whoHits(who, { id: e.id, kind, runner: kind === 'runner' }).length > 0
        expect(listed.has(e.id), `${JSON.stringify(who)} ${e.id}`).toBe(hit)
      }
    }
  })

  it('真的世界：buildView 的 WorldView 直接傳得進去（基本世界的 NPC 沒寫 kind，都算 citizen；行者是執行時才生成的）', () => {
    const v = buildView({ builtin: [RULES_PACK, BASE_PACK], packs: [] })
    const n = v.kinds.npc!.length
    expect(n).toBeGreaterThan(0)
    expect(lifeRowReach(v, {}).npcs).toHaveLength(n)
    expect(lifeRowReach(v, { who: 'citizen' }).npcs).toHaveLength(n)
    expect(lifeRowReach(v, { who: 'runner' })).toMatchObject({ npcs: [], classes: ['runner'], runtime: true })
    const one = v.kinds.npc![0]!.id
    expect(lifeRowReach(v, { who: [one] }).npcs.map((x) => x.id)).toEqual([one])
  })
})

// =================================================================================================================================
describe('不變式 1471：計數器沒宣告卻有人讀寫（世界編輯器的提醒）', () => {
  const ev = (id: string, o: Rec) => ({ id, title: id, text: '一段。', ...o })
  const mine = (extra: Record<string, unknown[]> = {}) => makePack('player', {
    event: [
      ev('ev_ghost', { requires: { counters: { ghost: { min: 1 } } }, outcomes: { success: { counters: { ghost_w: 1, wall: 1 } } } }),
      ev('ev_feature', { requires: { kind: 'counter', key: 'arena:wins', min: 1 } }),
    ],
    ...extra,
  }, { id: 'mine' })

  it('基本世界自己沒有；玩家的包讀寫了沒宣告的就列出（照 id 排、帶讀的與寫的、一句提醒）；功能自己的（有冒號的）不算；宣告了就不列', () => {
    const plain = buildUsage(buildView({ builtin: [RULES_PACK, BASE_PACK], packs: [] }), FIELD_TABLES)
    expect(plain.undeclaredCounters).toEqual([])
    const idx = buildUsage(buildView({ builtin: [RULES_PACK, BASE_PACK], packs: [mine()] }), FIELD_TABLES)
    expect(idx.undeclaredCounters.map((u) => u.name)).toEqual(['ghost', 'ghost_w'])
    const ghost = idx.undeclaredCounters[0]!
    expect(ghost.readers.map((r) => [r.kind, r.id])).toEqual([['event', 'ev_ghost']])
    expect(ghost.writers).toEqual([])
    expect(idx.undeclaredCounters[1]!.writers.map((r) => [r.kind, r.id])).toEqual([['event', 'ev_ghost']])
    expect(ghost.msg).toBe(undeclaredCounterMsg('ghost'))
    expect(ghost.msg).toContain('ghost')
    // 這一筆的 usage 也列
    expect(usageOf(idx, 'event', 'ev_ghost')!.undeclaredCounters).toEqual(['ghost', 'ghost_w'])
    expect(usageOf(idx, 'event', 'ev_feature')!.undeclaredCounters).toEqual([])
    // 宣告了就不列
    const declared = buildUsage(buildView({ builtin: [RULES_PACK, BASE_PACK], packs: [mine({ counter: [{ id: 'ghost', name: '鬼', min: 0, max: 5, start: 0 }] })] }), FIELD_TABLES)
    expect(declared.undeclaredCounters.map((u) => u.name)).toEqual(['ghost_w'])
  })
})

// =================================================================================================================================
describe('不變式 1472：blankField（單格的空白值）', () => {
  const T = {
    kind: 't_blank', 'x-cpp': { edit: 'form', label: '空白', category: 'system', group: '測試' }, type: 'object',
    properties: {
      id: { type: 'string' },
      code: { type: 'string', minLength: 2, pattern: '^[a-z]+$', examples: ['ab'] },
      plain: { type: 'string' },
      n: { type: ['null', 'integer'], minimum: 3 },
      m: { type: ['integer', 'null'], minimum: 3 },
      mode: { enum: [null, 'fast', 'slow'] },
      tags: { type: 'array', items: { type: 'string' } },
      cond: { $ref: 'cpp:requires', 'x-cpp': { dialect: 'condition' } },
      story: { $ref: 'cpp:requires', 'x-cpp': { dialect: 'story' } },
      eff: { $ref: 'cpp:effects', 'x-cpp': { dialect: 'event' } },
      box: { type: 'object', properties: { a: { type: 'integer', default: 2 }, b: { type: 'string' } }, required: ['a'] },
      ref: { $ref: '#/$defs/pair' },
    },
    required: ['id'],
    $defs: { pair: { type: 'object', properties: { x: { type: 'number' } }, required: ['x'] } },
    examples: [{ id: 'x' }],
  } as unknown as FieldTable
  const root = T as unknown as SchemaRoot
  const node = (k: string) => (T.properties as Record<string, FieldNode>)[k]!

  it('照格式：字串、數字、列舉、陣列、物件（必填與 default）、$ref、條件（照 dialect）、效果；空白過不了這一格時用這一格自己的例子', () => {
    expect(blankField(root, node('plain'))).toBe('')
    expect(blankField(root, node('code'))).toBe('ab')
    expect(blankField(root, node('tags'))).toEqual([])
    expect(blankField(root, node('cond'))).toEqual({ kind: 'all', of: [] })
    expect(blankField(root, node('story'))).toEqual({})
    expect(blankField(root, node('eff'))).toEqual([])
    expect(blankField(root, node('box'))).toEqual({ a: 2 })
    expect(blankField(root, node('ref'))).toEqual({ x: 0 })
    for (const k of ['plain', 'code', 'tags', 'cond', 'story', 'eff', 'box', 'ref']) {
      const { node: n } = resolveNode(root, node(k))
      expect(checkNode(root, n, blankField(root, node(k))), k).toEqual([])
    }
  })

  it('可以是 null 的：照型別或列舉的第一個（null 在前就是 null）；notNull 給第一個不是 null 的（列舉的值、或拿掉 null 之後的型別）', () => {
    expect(blankField(root, node('n'))).toBeNull()
    expect(blankField(root, node('m'))).toBe(3)
    expect(blankField(root, node('mode'))).toBeNull()
    expect(blankField(root, node('n'), { notNull: true })).toBe(3)
    expect(blankField(root, node('mode'), { notNull: true })).toBe('fast')
  })

  it('收 formModel 的 FormField（用它的 default 與 dialect；陣列的一筆是 item）；回複本，改它不影響欄位表', () => {
    const DEF = { ...T, properties: { ...T.properties, list: { type: 'array', items: { type: 'object', properties: { k: { type: 'string', default: 'v' } }, required: ['k'] } }, d: { type: 'array', items: { type: 'string' }, default: ['一'] } } } as unknown as FieldTable
    const model = formModel(DEF)!
    const f = (key: string): FormField => model.fields.find((x) => x.key === key)!
    expect(blankField(DEF as unknown as SchemaRoot, f('cond'))).toEqual({ kind: 'all', of: [] })
    const d = blankField(DEF as unknown as SchemaRoot, f('d')) as string[]
    expect(d).toEqual(['一'])
    d.push('二')
    expect(blankField(DEF as unknown as SchemaRoot, f('d'))).toEqual(['一'])
    expect(blankField(DEF as unknown as SchemaRoot, f('list').item!)).toEqual({ k: 'v' })
  })

  it('真的欄位表：每一張可以用表單編的、每一個最上層的欄位都拿得到空白值，而且必填的那幾格和 blankEntry 的一樣（過得了檢查的）', () => {
    let n = 0
    for (const [kind, table] of Object.entries(FIELD_TABLES)) {
      const model = formModel(table)
      if (!model) continue
      const whole = blankEntry(table)
      expect(checkEntry(table, whole), kind).toEqual([])
      for (const f of model.fields) {
        expect(() => blankField(table as unknown as SchemaRoot, f), `${kind}.${f.key}`).not.toThrow()
        n++
      }
    }
    expect(n).toBeGreaterThan(100)
  })
})

// =================================================================================================================================
describe('不變式 1473：效果與條件的種類清單、參數表', () => {
  const FLAG: ParamTable = {
    of: 'effect', kind: 'flag', label: '記下旗標', help: 'AI 寫的要以 ai: 開頭。', type: 'object',
    properties: {
      key: { type: 'string', minLength: 1, 'x-cpp': { label: '旗標' } },
      value: { type: ['boolean', 'number', 'string', 'null'], default: true, 'x-cpp': { label: '值' } },
    },
    required: ['key', 'value'], additionalProperties: false,
    examples: [{ kind: 'flag', key: 'met_nana', value: true }],
  } as unknown as ParamTable
  const COUNTER: ParamTable = {
    of: 'condition', kind: 'counter', label: '計數器在範圍內', type: 'object',
    properties: { key: { type: 'string', minLength: 1, 'x-cpp': { label: '計數器' } }, min: { type: 'number' }, max: { type: 'number' }, text: { $ref: 'cpp:text' } },
    required: ['key'], examples: [{ kind: 'counter', key: 'wall', min: 1 }],
  } as unknown as ParamTable

  it('清單照 kernel 的登錄表：每一種都有 owner；效果帶 ai；all、any、not 不在條件清單裡；拿掉功能就沒有那個功能的種類', () => {
    const g = fullGame()
    const cat = kindCatalog(g.k)
    expect(cat.effects.map((e) => e.kind)).toEqual(g.k.effects.list().map((d) => d.kind))
    expect(cat.conditions.map((e) => e.kind)).toEqual(g.k.conditions.list().map((d) => d.kind))
    expect(cat.battle.map((e) => e.kind)).toEqual(g.k.battle.effectIds())
    expect(cat.effects.length).toBeGreaterThan(50)
    expect(cat.conditions.length).toBeGreaterThan(50)
    expect(cat.battle.length).toBeGreaterThan(20)
    for (const list of [cat.effects, cat.battle, cat.conditions]) {
      expect(new Set(list.map((x) => x.kind)).size).toBe(list.length)
      for (const x of list) {
        expect(x.owner, x.kind).toBeTruthy()
        expect(x.params).toBeNull()
        expect(x.fields).toBeNull()
        expect(x.label).toBe(x.kind)
      }
    }
    expect(cat.effects.every((x) => typeof x.ai === 'boolean')).toBe(true)
    expect(cat.conditions.every((x) => x.ai === undefined)).toBe(true)
    expect(cat.effects.find((x) => x.kind === 'flag')).toMatchObject({ owner: 'core', blank: { kind: 'flag' } })
    expect(cat.battle[0]!.blank).toEqual({ op: cat.battle[0]!.kind })
    for (const c of CONDITION_GROUPS) expect(cat.conditions.some((x) => x.kind === c)).toBe(false)
    // 只有核心：功能的種類都不在
    const core = makeGame({}).game
    const few = kindCatalog(core.k)
    expect(few.effects.length).toBeLessThan(cat.effects.length)
    expect(few.effects.every((x) => cat.effects.some((y) => y.kind === x.kind))).toBe(true)
    expect(effectKinds(core.k)).toEqual(few.effects)
    expect(conditionKinds(core.k)).toEqual(few.conditions)
    expect(battleEffectKinds(core.k)).toEqual(few.battle)
  })

  it('有參數表的種類：label、help、表單欄位（路徑從參數算起）、起手值（分辨的鍵加上必填與 default）；鍵或 of 對不上的參數表不用', () => {
    const g = fullGame()
    const params = paramIndex([FLAG, COUNTER])
    expect(Object.keys(params).sort()).toEqual([paramKey('condition', 'counter'), paramKey('effect', 'flag')])
    const cat = kindCatalog(g.k, params)
    const flag = cat.effects.find((x) => x.kind === 'flag')!
    expect(flag).toMatchObject({ label: '記下旗標', help: 'AI 寫的要以 ai: 開頭。', params: FLAG })
    expect(flag.fields!.map((f) => [f.key, f.path, f.required])).toEqual([['key', 'key', true], ['value', 'value', true]])
    expect(flag.blank).toEqual({ kind: 'flag', key: '', value: true })
    const counter = cat.conditions.find((x) => x.kind === 'counter')!
    expect(counter.label).toBe('計數器在範圍內')
    expect(counter.blank).toEqual({ kind: 'counter', key: '' })
    // 參數表的 of 不對（放在別的鍵底下）：不用
    const wrong = kindCatalog(g.k, { [paramKey('condition', 'flag')]: FLAG })
    expect(wrong.conditions.find((x) => x.kind === 'flag')!.params).toBeNull()
    // fieldsOfNode 與 formModel 同一套
    expect(fieldsOfNode(FLAG as unknown as SchemaRoot, { type: 'object', properties: FLAG.properties, required: FLAG.required } as FieldNode).map((f) => f.widget)).toEqual(flag.fields!.map((f) => f.widget))
  })

  it('參數表的格式（paramTableProblems）：合格的是空的；分辨的鍵不寫在 properties；例子要是完整的一筆而且照參數表合格；最外層的鍵照 PARAM_TABLE_META', () => {
    expect(paramTableProblems(FLAG, 'flag')).toEqual([])
    expect(paramTableProblems(COUNTER)).toEqual([])
    expect(PARAM_TABLE_META.required).toEqual(expect.arrayContaining(['of', 'kind', 'type', 'properties', 'required']))
    const bad = (t: Rec): string => paramTableProblems(t).map((p) => `${p.path} ${p.msg}`).join('\n')
    expect(paramTableProblems(FLAG, 'other').map((p) => p.path)).toContain('kind')
    expect(bad({ ...FLAG, properties: { ...FLAG.properties, kind: { type: 'string' } } })).toMatch(/properties\.kind/)
    expect(bad({ ...FLAG, examples: [{ kind: 'cash', key: 'a', value: true }] })).toMatch(/examples\[0\]\.kind/)
    expect(bad({ ...FLAG, examples: [{ kind: 'flag', key: 'a', value: {} }] })).toMatch(/examples\[0\]/)
    expect(bad({ ...FLAG, of: 'nope' })).toMatch(/of/)
    expect(bad({ ...FLAG, kind: 'Bad Kind' })).toMatch(/kind/)
    expect(bad({ ...FLAG, extra: 1 })).toMatch(/extra/)
    expect(bad({ ...FLAG, $defs: { unused: { type: 'string' } } })).toMatch(/unused/)
    expect(paramTableProblems(null)).toHaveLength(1)
    // 戰鬥效果的分辨鍵是 op
    const battle = { of: 'battle', kind: 'drone.act', type: 'object', properties: { power: { type: 'integer' } }, required: [], examples: [{ op: 'drone.act', power: 2 }] }
    expect(paramTableProblems(battle)).toEqual([])
    expect(bad({ ...battle, properties: { op: { type: 'string' } } })).toMatch(/properties\.op/)
  })
})

// =================================================================================================================================
describe('不變式 1478（studio）：工坊的樹與名字照引擎的登記', () => {
  it('promptsCtx.targets：每一個任務、文字槽、判讀一個鍵，名字與分組照登記；樹照 TASK_GROUPS 的順序、通用的 text 與 intent 不列、槽與判讀照功能分', () => {
    const g = fullGame()
    const ctx = promptsCtx(g)
    const listed = g.tasks.ids().filter((id) => !g.tasks.get(id)!.unlisted) // 還沒接畫面的任務不列（SD-4）
    for (const id of listed) expect(ctx.targets.get(id)!.name).toBe(g.tasks.get(id)!.name)
    for (const d of g.k.texts.list()) expect(ctx.targets.get(`text:${d.id}`)).toMatchObject({ task: 'text', name: d.name, group: 'text', groupName: '文字槽', owner: d.owner })
    for (const d of g.k.intents.list()) expect(ctx.targets.get(`intent:${d.id}`)).toMatchObject({ task: 'intent', name: d.name, group: 'intent', groupName: '判讀' })
    expect(ctx.tasks.get('narrate')).toMatchObject({ name: '寫正文', group: 'turn' })
    const tree = promptTree(ctx)
    const order = tree.map((t) => TASK_GROUPS.indexOf(t.group as never))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(tree.map((t) => t.group)).toEqual(expect.arrayContaining(['turn', 'adult', 'tools', 'text', 'intent']))
    const keys = tree.flatMap((t) => t.keys)
    expect(keys).not.toContain('text')
    expect(keys).not.toContain('intent')
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(hasTarget(ctx, k), k).toBe(true)
    expect(keys.length).toBe(listed.length - 2 + ctx.textSlots.length + ctx.intents.length)
    // 文字槽照功能分：同一個功能的槽連在一起
    const slots = tree.find((t) => t.group === 'text')!.keys.map((k) => ctx.targets.get(k)!.owner)
    expect(slots.filter((o, i) => i > 0 && o !== slots[i - 1]).length).toBe(new Set(slots).size - 1)
  })

  it('targetLabel：不認得的鍵照 id 的那一段顯示；沒寫名字與分組的任務是 id 與「其他」；沒有登記通用任務時槽不列', () => {
    const ctx = promptsCtx(fullGame())
    expect(targetLabel(ctx, 'narrate')).toMatchObject({ name: '寫正文', groupName: '每一回合' })
    expect(targetLabel(ctx, 'no_such')).toMatchObject({ name: 'no_such', group: 'other', groupName: '其他' })
    expect(targetLabel(ctx, 'text:gone')).toMatchObject({ name: 'gone', group: 'text', task: 'text' })
    const t = (key: string, o: Partial<PromptTargetInfo> = {}): [string, PromptTargetInfo] => [key, { key, task: key.split(':')[0]!, name: key, group: 'other', groupName: '其他', owner: 'x', size: null, ...o }]
    expect(promptTree({ targets: new Map([t('mystery'), t('text:a', { group: 'text' })]) })).toEqual([{ group: 'other', name: '其他', keys: ['mystery'] }])
  })
})

// =================================================================================================================================
describe('不變式 1479：和預設比較的每一列單獨恢復預設（CompareRow.restore）', () => {
  const g = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS }).game
  const ctx = promptsCtx(g)
  const style0 = PROMPT_DEFAULTS.styles[0]!.id
  const MINE = (): Promptset => sanitizePromptset({
    format: 'cpp-promptset', name: '我的', basedOn: `defaults@${ctx.defaults.version}`,
    hard: { H3: false },
    tasks: { narrate: { rules: { diff: [{ at: 'role', replace: '我的角色' }] }, post: '我的後段' }, judge: { rules: { diff: [{ at: 'framework', replace: '我的框架' }] } } },
    styles: [{ id: style0, on: false }, { id: 'own_style', name: '我的', text: '我的文風', on: true, applies: ['narrate'] }],
    custom: [{ id: 'c1', name: '偏好', text: '一句', on: true, tasks: [], position: 'system' }],
    shared: { city: '我的城市' }, vars: { mood: '陰' },
    regex: [{ id: 'r1', name: '去星號', find: '\\*\\*', replace: '', on: true }, { id: 'builtin_think', builtin: 'think', find: '', replace: '', on: false }],
    clean: [...ctx.defaults.clean.map((c, i) => (i === 0 ? { ...c, on: !c.on } : c)), { tag: 'extra', mode: 'strip', on: true }],
  }).set

  it('有寫的列 restorable；restore 只拿掉這一列（再比一次這一列不再是玩家改的），其他列不動；原物件不動；不可列舉（JSON、展開看不到）', () => {
    const set = deepFreeze(MINE())
    const before = json(set)
    const c = comparePrompts(ctx, set)
    const restorable = c.rows.filter((r) => r.restorable)
    expect(restorable.map((r) => r.key)).toEqual(expect.arrayContaining([
      'tasks.narrate.section.role', 'tasks.narrate.post', 'tasks.judge.section.framework', 'hard.H3', `styles.${style0}.on`, 'styles.own_style.text',
      'custom.c1', 'shared.city', 'vars.mood', 'regex.r1', 'regex.builtin_think', 'clean.extra',
    ]))
    for (const r of c.rows) {
      expect(Object.keys(r)).not.toContain('restore')
      expect(typeof r.restore).toBe('function')
    }
    const statusOf = (cmp: ReturnType<typeof comparePrompts>) => new Map(cmp.rows.map((r) => [r.key, r.status]))
    const was = statusOf(c)
    for (const r of restorable) {
      const out = r.restore(set)
      expect(json(set)).toEqual(before)
      const again = comparePrompts(ctx, out)
      const same = again.rows.find((x) => x.key === r.key)
      // 玩家自己的東西恢復就是刪掉：那一列不見；其他的變成沒改
      if (same) {
        expect(same.status, r.key).toBe('unchanged')
        expect(same.restorable, r.key).toBe(false)
      }
      // 別的列狀態不變（同一種文風的其他欄、同一份清理的其他標籤除外）
      for (const [k, s] of statusOf(again)) {
        if (k === r.key || (r.kind === 'style' && k.startsWith(`styles.${r.section}.`)) || (r.kind === 'clean' && k.startsWith('clean.'))) continue
        expect(s, `${r.key} → ${k}`).toBe(was.get(k))
      }
    }
    expect(json(c.rows)).toEqual(json(comparePrompts(ctx, set).rows))
  })

  it('一列一列全部恢復之後沒有任何玩家改的；改不到的列（任務的硬規則文字、內容界線）restore 回一樣的', () => {
    let set = MINE()
    for (let i = 0; i < 50; i++) {
      const r = comparePrompts(ctx, set).rows.find((x) => x.restorable)
      if (!r) break
      set = r.restore(set)
    }
    const end = comparePrompts(ctx, set)
    expect(end.counts.player + end.counts.both).toBe(0)
    expect(set.custom).toEqual([])
    expect(set.regex).toEqual([])
    expect(set.hard).toEqual({})
    expect(set.clean).toBeUndefined()
    const fixed = comparePrompts(ctx, MINE()).rows.filter((r) => r.kind === 'task_hard' || r.kind === 'limit')
    for (const r of fixed) {
      expect(r.restorable).toBe(false)
      expect(json(r.restore(MINE()))).toEqual(json(MINE()))
    }
  })
})

// =================================================================================================================================
describe('不變式 1480：文風的編輯（styleRows、withStyle、moveStyle；和組裝同一套規則）', () => {
  const defaults = PROMPT_DEFAULTS as unknown as { styles: Array<{ id: string; name: string; text: string; on: boolean; applies: string[]; adult?: boolean }> }
  const D = { styles: defaults.styles }
  const blank = (): Promptset => sanitizePromptset({ format: 'cpp-promptset', name: 'x' }).set

  it('styleRows 的順序與內容和 effectiveStyles 一樣（送得出去的那幾種）；玩家自己的、內容空的也列出來（sent 是 false）', () => {
    const set = sanitizePromptset({
      format: 'cpp-promptset', name: 'x',
      styles: [{ id: D.styles[2]!.id, on: !D.styles[2]!.on, text: '改過的' }, { id: 'own', name: '我的', text: '寫了', on: true, applies: ['judge'] }, { id: 'empty_own', name: '空的' }],
    }).set
    const rows = styleRows(set, D)
    const eff = effectiveStyles(PROMPT_DEFAULTS as never, set)
    expect(rows.filter((r) => r.sent).map((r) => r.id)).toEqual(eff.map((s) => s.id))
    for (const s of eff) {
      const r = rows.find((x) => x.id === s.id)!
      expect([r.name, r.text, r.on, r.applies, r.adult === true]).toEqual([s.name, s.text, s.on, s.applies, s.adult === true])
    }
    expect(rows.find((r) => r.id === D.styles[2]!.id)).toMatchObject({ builtin: true, mine: false, changed: ['text', 'on'] })
    expect(rows.find((r) => r.id === 'own')).toMatchObject({ builtin: false, mine: true, sent: true, changed: [] })
    expect(rows.find((r) => r.id === 'empty_own')).toMatchObject({ mine: true, sent: false, text: '', on: true })
    expect(rows.map((r) => r.id).slice(0, 3)).toEqual([D.styles[2]!.id, 'own', 'empty_own'])
  })

  it('withStyle：預設有的只寫改了的欄位，改回和預設一樣就拿掉那一欄；玩家自己的照寫；原物件不動', () => {
    const set = deepFreeze(blank())
    const id = D.styles[0]!.id
    const off = withStyle(set, D, id, { on: !D.styles[0]!.on })
    expect(off.styles).toEqual([{ id, on: !D.styles[0]!.on }])
    expect(set.styles).toEqual([])
    const back = withStyle(off, D, id, { on: D.styles[0]!.on })
    expect(back.styles).toEqual([{ id }])
    const adultSame = withStyle(blank(), D, id, { adult: D.styles[0]!.adult === true })
    expect(adultSame.styles).toEqual([{ id }])
    const own = withStyle(blank(), D, 'mine_new', { name: '新的', text: '內容' })
    expect(own.styles).toEqual([{ id: 'mine_new', name: '新的', text: '內容' }])
    expect(styleRows(own, D).find((r) => r.id === 'mine_new')).toMatchObject({ mine: true, sent: true })
  })

  it('moveStyle：把有效的順序整份寫進提示詞組；到頭了回原物件；組裝的順序跟著變', () => {
    const set = blank()
    const [a, b] = [D.styles[0]!.id, D.styles[1]!.id]
    const moved = moveStyle(set, D, a, 1)
    expect(styleRows(moved, D).map((r) => r.id).slice(0, 2)).toEqual([b, a])
    expect(effectiveStyles(PROMPT_DEFAULTS as never, moved).map((s) => s.id).slice(0, 2)).toEqual([b, a])
    expect(moveStyle(set, D, a, -1)).toBe(set)
    expect(moveStyle(set, D, 'nope', 1)).toBe(set)
    expect(set.styles).toEqual([])
  })
})
