// M7-studio-prompts 的驗收（dev/work/M7-studio-prompts.md；PROMPTS 2.3～2.10、3.1～3.4、9.3～9.6、13.2～13.4；dev/adr/0024 D4）。
// AI 工坊的引擎那一半（engine/src/studio/prompts/）：預覽整理、三方比較與合併、變數字典、靜態檢查。
// 不變式 1459～1463。不做詞表檢查：這裡只驗結構，不比對任何文字的內容（有一條反向測試確認禁用的寫法不會被標出來）。
// 小的比較用測試自帶的最小假預設（純函式，不開遊戲）；預覽與變數用 PROMPT_DEFAULTS 加 makeGame。

import { describe, expect, it } from 'vitest'
import type { Feature, LoreHit, Promptset } from '../../src'
import {
  FakeProvider, PROMPT_BUDGETS, REGEX_LONG, blankPromptset, changedRows, checkPrompts, comparePrompts, hasTarget, mergeNewDefaults, previewProblems, previewView,
  problemCounts, promptTexts, promptVarsView, promptsCtx, rowsByGroup, sanitizePromptDefaults, sanitizePromptset, slowRegexReason, buildPreview, taskIdOf,
} from '../../src'
import type { PromptsCtx } from '../../src'
import * as studio from '../../src/studio'
import { loreFeature } from '../../src/features/lore'
import { makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, any>

// ---------------------------------------------------------------------------------------------------------------------------------
// 共用的小東西

const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') for (const x of Object.values(v as Rec)) deepFreeze(x)
  return v && typeof v === 'object' ? Object.freeze(v) : v
}
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const setOf = (raw: Rec): Promptset => sanitizePromptset({ format: 'cpp-promptset', name: '測試', ...raw }).set

/** 測試用的文字槽，讓 text:demo_slot 是一個真的目標。 */
const SLOT: Feature = {
  id: 'studio_prompts_slot',
  install(k) {
    k.texts.define({ id: 'demo_slot', owner: 'studio_prompts_slot', describe: '測試', limits: { line: { max: 20 } }, input: () => null, apply: () => [] })
  },
}

const loreEntry = (uid: number, o: { key?: string[]; content: string; constant?: boolean; adult?: boolean; mode?: string }) => ({
  id: `lore_${uid}`, uid, comment: `測試條目 ${uid}`, key: o.key ?? [], keysecondary: [], content: o.content, order: 100, constant: o.constant ?? false, disable: false,
  extensions: { cpp: { mode: o.mode ?? (o.constant ? 'constant' : 'keyword'), adult: o.adult ?? false, topics: [], tasks: [] } },
})
const LORE = [
  loreEntry(1, { content: '常駐的世界書一二三四五六七八九十', constant: true }),
  loreEntry(2, { key: ['霓虹招牌'], content: '觸發的世界書甲乙丙丁戊己庚辛' }),
  loreEntry(3, { key: ['不會出現的字'], content: '沒有命中的世界書子丑寅卯辰巳午未申酉戌亥' }),
  loreEntry(4, { content: '成人的常駐條目', constant: true, adult: true }),
]

const newGame = (o: { promptset?: unknown; defaults?: unknown; history?: unknown; lore?: boolean } = {}) =>
  makeGame({
    fake: new FakeProvider(), features: [loreFeature, SLOT], content: [{ id: 'sp_lore', content: { lore_entry: (o.lore === false ? [] : LORE) as never } }],
    promptDefaults: o.defaults ?? PROMPT_DEFAULTS, ...(o.history !== undefined ? { promptHistory: o.history } : {}), ...(o.promptset !== undefined ? { promptset: o.promptset } : {}),
  })

async function narrateInput(g: ReturnType<typeof newGame>): Promise<unknown> {
  expect((await g.game.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
  return g.game.prompts.recent('narrate')[0]!.input
}

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1459：預覽整理（逐塊的位置、來源、字數、快取斷點、成人區塊，世界書與預算）', () => {
  it('每一塊一列、順序與 composed.blocks 一樣；字數是文字的長度；總字數是各列的和；各段的總和對得上', async () => {
    const g = newGame()
    const input = await narrateInput(g)
    const v = buildPreview(g.game, 'narrate', input)
    const blocks = v.preview.composed.blocks
    expect(v.rows.map((r) => r.id)).toEqual(blocks.map((b) => b.id))
    expect(v.rows.map((r) => r.index)).toEqual(blocks.map((_, i) => i))
    expect(v.rows.map((r) => r.where)).toEqual(blocks.map((b) => b.where))
    expect(v.rows.map((r) => r.source)).toEqual(blocks.map((b) => b.source))
    for (const r of v.rows) {
      expect(r.chars).toBe(r.text.length)
      expect(r.sourceLabel).toBeTruthy()
    }
    const sys = v.rows.filter((r) => r.where === 'system'), msg = v.rows.filter((r) => r.where === 'messages')
    expect(v.rows.map((r) => r.where)).toEqual([...sys.map(() => 'system'), ...msg.map(() => 'messages')])
    expect(v.chars.system).toBe(sys.reduce((n, r) => n + r.chars, 0))
    expect(v.chars.messages).toBe(msg.reduce((n, r) => n + r.chars, 0))
    expect(v.chars.total).toBe(v.chars.system + v.chars.messages)
    expect(v.groups.reduce((n, x) => n + x.chars, 0)).toBe(v.chars.total)
    expect(v.groups.reduce((n, x) => n + x.blocks, 0)).toBe(v.rows.length)
    expect(v.task).toBe('narrate')
    expect(v.hard).toEqual(v.preview.hard)
    // 引擎接的尾巴：output、h5 在 system 的最後，h5 是最後一列
    expect(sys.at(-1)!.id).toBe('h5')
    expect(sys.at(-2)!.id).toBe('output')
    expect(sys.at(-1)!.source).toBe('engine')
    // 來源：預設資料裡有的段落來源是 defaults
    expect(v.rows.find((r) => r.id === 'rules.role')!.source).toBe('defaults')
    expect(v.rows.find((r) => r.id === 'rules.role')!.group).toBe('rules')
  })

  it('快取斷點：標了 cache 的列和 systemParts 的 cache 一樣多、編號從 1 起；成人區塊在斷點①之後、一般路由沒有成人區塊', async () => {
    const g = newGame()
    const input = await narrateInput(g)
    const plain = buildPreview(g.game, 'narrate', input)
    // 場景層的斷點（M7-context-features）另算：標在場景層最後一塊（layer scene、cacheLabel 場景）
    const caches = plain.rows.filter((r) => r.cache && r.layer !== 'scene')
    expect(caches.map((r) => r.cacheNo)).toEqual(caches.map((_, i) => i + 1))
    expect(caches.length).toBe((plain.preview.composed.systemParts ?? []).filter((p) => p.cache).length)
    expect(caches.length).toBeLessThanOrEqual(3)
    expect(plain.rows.some((r) => r.adult)).toBe(false)
    expect(plain.adult).toBe(false)

    const adult = buildPreview(g.game, 'narrate', input, { adult: true })
    expect(adult.adult).toBe(true)
    const adultRows = adult.rows.filter((r) => r.adult)
    expect(adultRows.length).toBeGreaterThan(0)
    expect(adultRows.some((r) => r.id === 'adult.adult_scene')).toBe(true)
    const firstAdult = adult.rows.findIndex((r) => r.adult)
    const firstCache = adult.rows.findIndex((r) => r.cache)
    expect(firstCache).toBeLessThan(firstAdult)
    expect(adult.rows.filter((r) => r.cache && r.layer !== 'scene').length).toBe(2)
    // 一般路由的 1～4 一字不差（共用快取）：成人路由的前綴和一般路由的一樣
    const upToCache = (rows: typeof plain.rows) => rows.slice(0, rows.findIndex((r) => r.cache) + 1).map((r) => [r.id, r.text])
    expect(upToCache(adult.rows)).toEqual(upToCache(plain.rows))
  })

  // M7-context-core 第 4 項：世界書預設關（預設資料還沒寫 lore.on 的任務不送）；這裡用提示詞組把寫正文的世界書打開
  const LORE_ON = () => setOf({ tasks: { narrate: { lore: { on: true } } } })
  it('世界書的列：每一條一列、狀態照 composed.lore；送出的字數是送出的字，沒送的是原文的約數；成人條目在一般路由是 adult', async () => {
    const g = newGame()
    const input = await narrateInput(g)
    const v = buildPreview(g.game, 'narrate', input, { promptset: LORE_ON() })
    const hits: LoreHit[] = v.preview.composed.lore
    expect(v.lore.map((l) => [l.id, l.status])).toEqual(hits.map((h) => [h.id, h.status]))
    const by = (id: string) => v.lore.find((l) => l.id === id)!
    expect(by('lore_1')).toMatchObject({ status: 'constant', sent: true, approx: false, chars: LORE[0]!.content.length })
    expect(by('lore_2')).toMatchObject({ status: 'triggered', sent: true, chars: LORE[1]!.content.length })
    expect(by('lore_3')).toMatchObject({ status: 'idle', sent: false, approx: true, chars: LORE[2]!.content.length })
    expect(by('lore_4')).toMatchObject({ status: 'adult', sent: false, adult: true })
    for (const l of v.lore) expect(l.statusLabel).toBeTruthy()
    // 預算：常駐只算常駐的、觸發另算
    const b = (id: string) => v.budgets.find((x) => x.id === id)!
    expect(b('lore_constant').chars).toBe(LORE[0]!.content.length)
    expect(b('lore_triggered').chars).toBe(LORE[1]!.content.length)
    expect(b('lore_total').chars).toBe(b('lore_constant').chars + b('lore_triggered').chars)
    expect(b('lore_adult').chars).toBe(0)
    expect(v.budgets.map((x) => x.budget)).toEqual([PROMPT_BUDGETS.city, PROMPT_BUDGETS.constant, PROMPT_BUDGETS.triggered, PROMPT_BUDGETS.adult, PROMPT_BUDGETS.total])
    const city = v.rows.find((r) => r.id === 'city')!
    expect(b('city').chars).toBe(city.text.length - '<city>\n\n</city>'.length)
    expect(v.budgets.every((x) => !x.over)).toBe(true)
    expect(previewProblems(v)).toEqual([])
    // 成人路由：成人常駐算進 lore_adult，不算進合計
    const a = buildPreview(g.game, 'narrate', input, { adult: true, promptset: LORE_ON() })
    expect(a.lore.find((l) => l.id === 'lore_4')).toMatchObject({ status: 'constant', sent: true, adult: true })
    expect(a.budgets.find((x) => x.id === 'lore_adult')!.chars).toBe(LORE[3]!.content.length)
    expect(a.budgets.find((x) => x.id === 'lore_total')!.chars).toBe(b('lore_total').chars)
  })

  it('預算：任務頁的 lore.maxChars 取較小的；超出預算的條目與城市常駐過長都標出來（只提醒）', async () => {
    const g = newGame()
    const input = await narrateInput(g)
    const tight = setOf({ tasks: { narrate: { lore: { on: true, maxChars: 5 } } } })
    const v = buildPreview(g.game, 'narrate', input, { promptset: tight })
    expect(v.budgets.find((x) => x.id === 'lore_total')!.budget).toBe(5)
    expect(v.lore.filter((l) => l.status === 'over_budget').length).toBeGreaterThan(0)
    const probs = previewProblems(v)
    expect(probs.some((p) => p.code === 'lore_over_budget' && p.level === 'warning')).toBe(true)
    for (const p of probs) expect(p.message).toBeTruthy()

    const longCity = 'ㄅ'.repeat(PROMPT_BUDGETS.city + 50)
    const c = buildPreview(g.game, 'narrate', input, { promptset: setOf({ shared: { city: longCity } }) })
    expect(c.budgets.find((x) => x.id === 'city')).toMatchObject({ chars: longCity.length, over: true })
    expect(previewProblems(c).some((p) => p.code === 'over_budget' && p.path === 'preview.city')).toBe(true)
    // 目前用的提示詞組（use）也算
    g.game.prompts.use(tight)
    expect(buildPreview(g.game, 'narrate', input).budgets.find((x) => x.id === 'lore_total')!.budget).toBe(5)
  })

  it('previewView 是純函式：同一份預覽整理兩次一樣；不改傳進來的預覽', async () => {
    const g = newGame()
    const input = await narrateInput(g)
    const p = deepFreeze(json(g.game.prompts.preview('narrate', input)))
    const a = previewView(p), b = previewView(p)
    expect(a).toEqual(b)
    expect(a.rows.length).toBe(p.composed.blocks.length)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
/** 三方比較的最小假預設（形狀照 engine/data/prompts/README.md）。 */
const OLD = {
  version: '0.1.0',
  hard: { H1: 'OLD_H1', H4: 'OLD_H4' },
  limits: { tg_a: 'OLD_LIMIT_A' },
  shared: { city: 'OLD_CITY' },
  vars: { city: '舊城' },
  tasks: [
    { task: 'narrate', sections: { role: 'OLD_ROLE', framework: 'OLD_FW', execution: 'OLD_EXEC', negative: 'OLD_NEG' }, pre: 'OLD_PRE', post: '' },
    { task: 'judge', sections: { role: 'OLD_JUDGE' } },
  ],
  styles: [
    { id: 'neon', name: '霓虹', text: 'OLD_STYLE', on: true, applies: ['narrate'] },
    { id: 'term', name: '終端', text: 'OLD_TERM', on: false, applies: ['narrate'] },
  ],
  clean: [{ tag: 'options', mode: 'strip' }, { tag: 'story', mode: 'unwrap' }],
}
const NEW = {
  ...OLD,
  version: '0.2.0',
  hard: { H1: 'NEW_H1', H4: 'OLD_H4' },
  limits: { tg_a: 'OLD_LIMIT_A', tg_b: 'NEW_LIMIT_B' },
  tasks: [
    { task: 'narrate', sections: { role: 'NEW_ROLE', framework: 'OLD_FW', execution: 'NEW_EXEC', negative: 'OLD_NEG' }, pre: 'OLD_PRE', post: '' },
    { task: 'judge', sections: { role: 'OLD_JUDGE' } },
  ],
  styles: [
    { id: 'neon', name: '霓虹', text: 'NEW_STYLE', on: true, applies: ['narrate'] },
    { id: 'term', name: '終端', text: 'OLD_TERM', on: false, applies: ['narrate'] },
    { id: 'extra', name: '新增', text: 'NEW_EXTRA', on: true, applies: ['narrate'] },
  ],
  clean: [{ tag: 'options', mode: 'strip' }, { tag: 'story', mode: 'unwrap' }, { tag: 'think', mode: 'strip' }],
}

const mkCtx = (cur: unknown, history: unknown[] = []): Pick<PromptsCtx, 'defaults' | 'defaultsAt'> => {
  const defaults = sanitizePromptDefaults(cur)
  const olds = history.map(sanitizePromptDefaults)
  return { defaults, defaultsAt: (v) => { const x = v.replace('defaults@', ''); return x === defaults.version ? defaults : olds.find((d) => d.version === x) ?? null } }
}
const CTX = mkCtx(NEW, [OLD])

/** 玩家的提示詞組：framework 玩家改了；execution 兩邊都改成不一樣；role 寫了一份和舊預設一樣的（過時的覆寫）；文風改了開關；另有自訂與正則。 */
const MINE = () =>
  setOf({
    basedOn: 'defaults@0.1.0',
    hard: { H4: false },
    tasks: { narrate: { rules: { diff: [{ at: 'role', replace: 'OLD_ROLE' }, { at: 'framework', replace: 'MINE_FW' }, { at: 'execution', replace: 'MINE_EXEC' }] }, post: 'MINE_POST' } },
    styles: [{ id: 'neon', on: false }, { id: 'mine_style', name: '我的', text: 'MINE_STYLE', on: true, applies: ['narrate'] }],
    custom: [{ id: 'c1', name: '偏好', text: 'MINE_CUSTOM', on: true, tasks: ['narrate'], position: 'system' }],
    regex: [{ id: 'r1', name: '去星號', find: '\\*\\*', replace: '', on: true }, { id: 'builtin_think', builtin: 'think', find: '', replace: '', on: false }],
  })

const row = (c: ReturnType<typeof comparePrompts>, key: string) => c.rows.find((r) => r.key === key)!

describe('不變式 1460：三方比較與「套用新預設、保留我的」', () => {
  it('逐段分成 沒改／玩家改了／預設改了／兩邊都改（衝突）；衝突才算衝突', () => {
    const c = comparePrompts(CTX, MINE())
    expect(c.from).toBe('0.1.0')
    expect(c.to).toBe('0.2.0')
    expect(c.baseMissing).toBe(false)
    expect(c.defaultsChanged).toBe(true)
    // 任務的段落
    expect(row(c, 'tasks.narrate.section.role')).toMatchObject({ status: 'default', conflict: false, base: 'OLD_ROLE', theirs: 'NEW_ROLE', mine: 'OLD_ROLE', resolution: 'theirs', task: 'narrate', section: 'role' })
    expect(row(c, 'tasks.narrate.section.framework')).toMatchObject({ status: 'player', conflict: false, mine: 'MINE_FW', resolution: 'mine' })
    expect(row(c, 'tasks.narrate.section.execution')).toMatchObject({ status: 'both', conflict: true, base: 'OLD_EXEC', theirs: 'NEW_EXEC', mine: 'MINE_EXEC', resolution: 'open' })
    expect(row(c, 'tasks.narrate.section.negative')).toMatchObject({ status: 'unchanged', conflict: false, resolution: 'none' })
    expect(row(c, 'tasks.judge.section.role')).toMatchObject({ status: 'unchanged' })
    // 後段自訂
    expect(row(c, 'tasks.narrate.pre')).toMatchObject({ status: 'unchanged', base: 'OLD_PRE' })
    expect(row(c, 'tasks.narrate.post')).toMatchObject({ status: 'player', mine: 'MINE_POST', resolution: 'mine' })
    // 硬規則：文字只有預設會改，玩家只能開關（關掉的標 playerOff）
    expect(row(c, 'hard.H1')).toMatchObject({ status: 'default', theirs: 'NEW_H1', resolution: 'theirs' })
    expect(row(c, 'hard.H1').playerOff).toBeUndefined()
    expect(row(c, 'hard.H4')).toMatchObject({ status: 'unchanged', playerOff: true })
    expect(row(c, 'limits.tg_b')).toMatchObject({ status: 'default', theirs: 'NEW_LIMIT_B' })
    // 文風：一欄一列。玩家改開關、預設改內容，改的不是同一欄，不算衝突
    expect(row(c, 'styles.neon.on')).toMatchObject({ status: 'player', mine: 'false', base: 'true' })
    expect(row(c, 'styles.neon.text')).toMatchObject({ status: 'default', base: 'OLD_STYLE', theirs: 'NEW_STYLE' })
    expect(row(c, 'styles.extra.text')).toMatchObject({ status: 'default', theirs: 'NEW_EXTRA' })
    expect(row(c, 'styles.mine_style.text')).toMatchObject({ status: 'player', mine: 'MINE_STYLE' })
    // 輸出清理：新預設多了一個標籤；玩家沒有寫清單所以跟著預設
    expect(row(c, 'clean.think')).toMatchObject({ status: 'default', resolution: 'theirs' })
    // 玩家自己的（預設沒有）：自訂、正則（內建的兩條只有被停用的那條算「玩家改了」）
    expect(row(c, 'custom.c1')).toMatchObject({ status: 'player', kind: 'custom', mine: 'MINE_CUSTOM' })
    expect(row(c, 'regex.r1')).toMatchObject({ status: 'player', kind: 'regex' })
    expect(row(c, 'regex.builtin_think')).toMatchObject({ status: 'player', mine: '停用' })
    expect(row(c, 'regex.builtin_net')).toMatchObject({ status: 'unchanged' })
    // 共用區塊與變數沒變
    expect(row(c, 'shared.city')).toMatchObject({ status: 'unchanged', base: 'OLD_CITY' })
    // 統計與分組
    expect(c.counts.conflict).toBe(1)
    expect(c.counts.open).toBe(1)
    expect(c.counts.unchanged + c.counts.player + c.counts.default + c.counts.both).toBe(c.rows.length)
    expect(changedRows(c).every((r) => r.status !== 'unchanged')).toBe(true)
    const groups = rowsByGroup(c)
    expect(groups.map((g) => g.group)).toEqual(expect.arrayContaining(['section', 'hard', 'style', 'custom', 'regex', 'clean']))
    expect(groups.flatMap((g) => g.rows).length).toBe(changedRows(c).length)
    for (const r of c.rows) expect(r.label).toBeTruthy()
  })

  it('兩邊改成一樣的不算衝突；兩邊改的欄位不同的也不算', () => {
    const set = setOf({ basedOn: '0.1.0', tasks: { narrate: { rules: { diff: [{ at: 'execution', replace: 'NEW_EXEC' }] } } } })
    const c = comparePrompts(CTX, set)
    expect(row(c, 'tasks.narrate.section.execution')).toMatchObject({ status: 'both', conflict: false, resolution: 'mine' })
    expect(c.open).toEqual([])
  })

  it('合併：沒改的跟著新預設（過時的覆寫拿掉）、玩家改的保留、衝突沒選就保留玩家的、原物件不動', () => {
    const set = deepFreeze(MINE())
    const before = json(set)
    const r = mergeNewDefaults(CTX, set)
    expect(json(set)).toEqual(before)
    const m = r.set
    expect(m).not.toBe(set)
    const diff = m.tasks.narrate!.rules.diff
    expect(diff.find((d) => d.at === 'role')).toBeUndefined()
    expect(diff.find((d) => d.at === 'framework')!.replace).toBe('MINE_FW')
    expect(diff.find((d) => d.at === 'execution')!.replace).toBe('MINE_EXEC')
    expect(m.tasks.narrate!.post).toBe('MINE_POST')
    expect(m.styles.find((s) => s.id === 'neon')).toEqual({ id: 'neon', on: false })
    expect(m.styles.find((s) => s.id === 'mine_style')!.text).toBe('MINE_STYLE')
    expect(m.custom).toEqual(set.custom)
    expect(m.regex).toEqual(set.regex)
    expect(m.hard).toEqual(set.hard)
    expect(m.clean).toBeUndefined()
    // 還有衝突沒選：basedOn 不動（下次還會列出來）
    expect(r.open.map((x) => x.key)).toEqual(['tasks.narrate.section.execution'])
    expect(m.basedOn).toBe('defaults@0.1.0')
    expect(r.basedOn).toBe('defaults@0.1.0')
    expect(r.applied.map((x) => x.key)).toEqual(expect.arrayContaining(['tasks.narrate.section.role', 'hard.H1', 'styles.neon.text', 'clean.think']))
  })

  it('衝突選了就照選：換成新的（拿掉玩家那一筆）或保留自己的；都選完 basedOn 換成新版；全部拿完再比一次沒有衝突', () => {
    const theirs = mergeNewDefaults(CTX, MINE(), { 'tasks.narrate.section.execution': 'theirs' })
    expect(theirs.open).toEqual([])
    expect(theirs.set.tasks.narrate!.rules.diff.map((d) => d.at)).toEqual(['framework'])
    expect(theirs.set.basedOn).toBe('defaults@0.2.0')
    const mine = mergeNewDefaults(CTX, MINE(), { 'tasks.narrate.section.execution': 'mine' })
    expect(mine.open).toEqual([])
    expect(mine.set.tasks.narrate!.rules.diff.find((d) => d.at === 'execution')!.replace).toBe('MINE_EXEC')
    expect(mine.set.basedOn).toBe('defaults@0.2.0')
    // 合併之後的提示詞組和新預設比：不再有「預設改了」、沒有衝突
    const again = comparePrompts(CTX, mine.set)
    expect(again.counts.default).toBe(0)
    expect(again.counts.conflict).toBe(0)
    expect(again.defaultsChanged).toBe(false)
  })

  it('玩家寫過整份輸出清理：新預設的標籤補進來；和新預設一樣時就不再寫', () => {
    const old = [{ tag: 'options', mode: 'strip', on: true }, { tag: 'story', mode: 'unwrap', on: true }]
    const set = setOf({ basedOn: '0.1.0', clean: [{ ...old[0], on: false }, old[1]] })
    const c = comparePrompts(CTX, set)
    expect(row(c, 'clean.options')).toMatchObject({ status: 'player' })
    expect(row(c, 'clean.think')).toMatchObject({ status: 'default' })
    expect(c.merged.clean!.map((t) => t.tag)).toEqual(['options', 'story', 'think'])
    expect(c.merged.clean![0]!.on).toBe(false)
    const same = setOf({ basedOn: '0.1.0', clean: old })
    expect(comparePrompts(CTX, same).merged.clean).toBeUndefined()
  })

  it('basedOn 沒寫、找不到舊版、或就是現在這一版：只列玩家改了的，沒有預設改了與衝突', () => {
    for (const basedOn of [undefined, 'defaults@9.9.9', 'defaults@0.2.0']) {
      const c = comparePrompts(CTX, { ...MINE(), ...(basedOn ? { basedOn } : { basedOn: undefined }) } as Promptset)
      expect(c.baseMissing, String(basedOn)).toBe(basedOn !== 'defaults@0.2.0')
      expect(c.counts.default + c.counts.both + c.counts.conflict, String(basedOn)).toBe(0)
      expect(row(c, 'tasks.narrate.section.execution').status, String(basedOn)).toBe('player')
      expect(c.merged.basedOn).toBe('defaults@0.2.0')
    }
  })

  it('接到引擎：換上合併的結果，預覽的段落是新預設的、玩家改的還在（用 promptHistory 與 defaultsAt）', async () => {
    const g = newGame({ defaults: NEW, history: [OLD], lore: false })
    const ctx = promptsCtx(g.game)
    expect(ctx.defaultsAt('defaults@0.1.0')?.version).toBe('0.1.0')
    const c = comparePrompts(ctx, MINE())
    expect(c.from).toBe('0.1.0')
    g.game.prompts.use(c.merged)
    const input = await narrateInput(g)
    const v = buildPreview(g.game, 'narrate', input)
    const text = (id: string) => v.rows.find((r) => r.id === id)!
    expect(text('rules.role')).toMatchObject({ text: 'NEW_ROLE', source: 'defaults' })
    expect(text('rules.framework')).toMatchObject({ text: 'MINE_FW', source: 'promptset' })
    expect(text('rules.execution')).toMatchObject({ text: 'MINE_EXEC', source: 'promptset' })
    expect(v.rows.some((r) => r.text.includes('MINE_CUSTOM'))).toBe(true)
    // 全部拿新預設：執行段也變成新預設的
    g.game.prompts.use(mergeNewDefaults(ctx, MINE(), { 'tasks.narrate.section.execution': 'theirs' }).set)
    expect(buildPreview(g.game, 'narrate', input).rows.find((r) => r.id === 'rules.execution')).toMatchObject({ text: 'NEW_EXEC', source: 'defaults' })
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1461：變數字典（現在的值、字典外的變數）', () => {
  it('rows 就是 game.prompts.vars(task?)；給了任務只多那個任務自己的變數；值用預覽組出來的最後的值', async () => {
    const g = newGame()
    const ctx = promptsCtx(g.game)
    const all = promptVarsView(ctx)
    expect(all.rows).toEqual(g.game.prompts.vars())
    expect(all.ids).toEqual(all.rows.map((r) => r.id))
    expect(all.ids).toEqual(expect.arrayContaining(['player', 'city', 'currency', 'language', 'hard_rules', 'limits', 'style', 'sink_kinds', 'sink_range']))
    const narrate = promptVarsView(ctx, { task: 'narrate' })
    expect(narrate.rows).toEqual(g.game.prompts.vars('narrate'))
    expect(narrate.ids).not.toContain('sink_kinds')
    const sink = promptVarsView(ctx, { task: 'sink' })
    expect(sink.ids).toEqual(expect.arrayContaining(['sink_kinds', 'sink_range']))
    expect(sink.rows.find((r) => r.id === 'sink_kinds')!.owner).toBe('task:sink')
    // 文字槽的鍵 text:demo_slot 對到通用的 text 任務
    expect(promptVarsView(ctx, { task: 'text:demo_slot' }).rows).toEqual(g.game.prompts.vars('text'))
    // 值：沒給 values 時 hard_rules 是空的（每一份請求不同）；給預覽的變數就是那一份的值
    expect(narrate.rows.find((r) => r.id === 'hard_rules')!.value).toBe('')
    const input = await narrateInput(g)
    const p = buildPreview(g.game, 'narrate', input)
    const withValues = promptVarsView(ctx, { task: 'narrate', values: p.preview.composed.vars })
    expect(withValues.rows.find((r) => r.id === 'hard_rules')!.value).toBe(p.preview.composed.vars.hard_rules)
    expect(withValues.rows.find((r) => r.id === 'hard_rules')!.value).toContain('H5')
    expect(withValues.rows.find((r) => r.id === 'city')!.value).toBe(PROMPT_DEFAULTS.vars.city)
    expect(withValues.rows.length).toBe(narrate.rows.length)
    expect(withValues.outside).toEqual([])
  })

  it('字典外的變數：每一處列出（位置、任務、段落）；任務自己的變數只在那個任務算有；大寫與酒館的巨集（random::、註解）不是變數；世界書不查', () => {
    const g = newGame()
    const ctx = promptsCtx(g.game)
    const set = setOf({
      tasks: {
        narrate: { rules: { diff: [{ at: 'role', replace: '用 {{zzz}} 與 {{player}}，還有 {{sink_kinds}}' }] }, pre: '{{front}}' },
        sink: { rules: { diff: [{ at: 'role', replace: '{{sink_kinds}} {{sink_range}} {{yyy}}' }] } },
      },
      custom: [
        { id: 'c_all', name: '全部', text: '{{sink_kinds}}', tasks: [], position: 'end' },
        { id: 'c_sink', name: '只有 sink', text: '{{sink_kinds}} {{c_unknown}}', tasks: ['sink'], position: 'end' },
        { id: 'c_case', name: '大小寫', text: '{{City}} {{random::a::b}} {{// 註解}}', tasks: [], position: 'end' },
      ],
      styles: [{ id: 'neon_noir', text: '文風用了 {{style_unknown}}' }],
      shared: { city: '{{city}} 與 {{shared_unknown}}' },
      lore: { added: [{ uid: 9001, content: '世界書裡的 {{not_replaced}} 不查' }] },
    })
    const v = promptVarsView(ctx, { set })
    const got = v.outside.map((o) => [o.id, o.path]).sort()
    expect(got).toEqual([
      ['c_unknown', 'custom[1]'], ['front', 'tasks.narrate.pre'], ['shared_unknown', 'shared.city'], ['sink_kinds', 'custom[0]'], ['sink_kinds', 'tasks.narrate.rules.diff[0]'],
      ['style_unknown', 'styles[0]'], ['yyy', 'tasks.sink.rules.diff[0]'], ['zzz', 'tasks.narrate.rules.diff[0]'],
    ].sort())
    const zzz = v.outside.find((o) => o.id === 'zzz')!
    expect(zzz).toMatchObject({ task: 'narrate', section: 'role' })
    expect(zzz.message).toContain('{{zzz}}')
    expect(v.outside.find((o) => o.id === 'c_unknown')!.section).toBe('c_sink')
    expect(promptVarsView(ctx, { task: 'narrate' }).outside).toEqual([]) // 沒給提示詞組就不查
    expect(promptTexts(set).map((t) => t.path)).not.toContain('lore')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1462：靜態檢查（只提醒、不擋；不做詞表檢查）', () => {
  const ctxOf = (history: unknown[] = []) => promptsCtx(newGame({ history, lore: false }).game)
  // M7-context-features：預設資料的 sink 任務在規則段落裡用了 {{sink_kinds}}、{{sink_range}}（每次不同的變數）會被 volatile_in_rules 抓到；
  // W11（M7-plan 9.41）：M7-context-data 把它們改列進 sink 的 volatile 之後，拿掉這個例外
  const check = (...a: Parameters<typeof checkPrompts>) => checkPrompts(...a).filter((p) => !(p.code === 'volatile_in_rules' && p.task === 'sink' && p.path.startsWith('defaults.')))

  it('全部照預設的提示詞組沒有任何問題（預設資料自己也乾淨）', () => {
    expect(check(ctxOf(), blankPromptset())).toEqual([])
    expect(check(ctxOf(), blankPromptset('x', 'defaults@' + PROMPT_DEFAULTS.version))).toEqual([])
  })

  it('每一類問題都有、位置（任務、段落 id、path）與一句白話都在；嚴重度：字典外的變數與編不過的正則是錯誤', () => {
    const set = setOf({
      basedOn: 'defaults@0.0.1',
      hard: { H16: false, H17: false },
      tasks: {
        narrate: {
          rules: { diff: [{ at: 'execution', replace: '用 {{zzz}}' }, { at: 'negative', replace: '   ' }, { at: 'nope', replace: '沒這一段' }] },
          pre: '現在是 {{time}}', post: '{{time}} 在後段沒關係',
        },
        ghost: { rules: { diff: [{ at: 'role', replace: 'x' }] } },
      },
      custom: [
        { id: 'c1', name: '空的', text: '', on: true, tasks: ['narrate'], position: 'end' },
        { id: 'c2', name: '目標', text: 'ok', on: true, tasks: ['narrate', 'ghost2', 'text:demo_slot', 'text:nope', 'intent:nothing'], position: 'end' },
      ],
      styles: [{ id: 'no_such_style' }, { id: 'neon_noir', on: true }, { id: 'mine', text: '我的', applies: ['narrate', 'media', 'text:demo_slot', 'whatever'] }],
      regex: [
        { id: 'bad', name: '壞的', find: '(', replace: '' },
        { id: 'slow', name: '慢的', find: '(a+)+$', replace: '' },
        { id: 'long', name: '長的', find: 'a'.repeat(REGEX_LONG + 1), replace: '' },
        { id: 'fine', name: '好的', find: '\\*\\*', replace: '', tasks: ['narrate', 'text:nope'] },
      ],
      shared: { city: 'ㄅ'.repeat(PROMPT_BUDGETS.city + 1) },
    })
    const ctx = ctxOf([{ ...json(PROMPT_DEFAULTS), version: '0.0.1' }])
    const list = check(ctx, set)
    const codes = (c: string) => list.filter((p) => p.code === c)
    const one = (c: string, path: string) => {
      const p = list.find((x) => x.code === c && x.path === path)
      expect(p, `${c} @ ${path}`).toBeDefined()
      return p!
    }
    expect(one('unknown_var', 'tasks.narrate.rules.diff[0]')).toMatchObject({ level: 'error', task: 'narrate', section: 'execution' })
    expect(one('empty_section', 'tasks.narrate.rules.diff[1]')).toMatchObject({ level: 'warning', task: 'narrate', section: 'negative' })
    expect(one('empty_section', 'custom[0]')).toMatchObject({ section: 'c1' })
    expect(one('unknown_section', 'tasks.narrate.rules.diff[2].at')).toMatchObject({ task: 'narrate', section: 'nope' })
    expect(one('unknown_task', 'tasks.ghost')).toMatchObject({ task: 'ghost' })
    expect(codes('unknown_section').length).toBe(1) // ghost 這個任務不存在，不再報它的段落
    expect(codes('unknown_task').map((p) => p.path).sort()).toEqual([
      'custom[1].tasks[1]', 'custom[1].tasks[3]', 'custom[1].tasks[4]', 'regex[3].tasks[1]', 'styles[2].applies[3]', 'tasks.ghost',
    ].sort())
    expect(one('unknown_task', 'custom[1].tasks[1]')).toMatchObject({ task: 'ghost2', section: 'c2' })
    expect(one('unknown_style', 'styles[0].id')).toMatchObject({ section: 'no_such_style' })
    expect(codes('unknown_style').length).toBe(1)
    expect(one('regex_syntax', 'regex[0].find')).toMatchObject({ level: 'error', section: 'bad' })
    expect(one('regex_slow', 'regex[1].find')).toMatchObject({ level: 'warning', section: 'slow' })
    expect(one('regex_long', 'regex[2].find')).toMatchObject({ section: 'long' })
    expect(codes('regex_syntax').length + codes('regex_slow').length).toBe(2)
    expect(one('over_budget', 'shared.city')).toMatchObject({ section: 'city' })
    expect(one('based_on_old', 'basedOn').level).toBe('info')
    expect(one('hard_off', 'hard').message).toContain('H16')
    expect(one('hard_off', 'hard').message).toContain('H17')
    expect(one('hard_off', 'hard').message).not.toContain('H5')
    expect(one('volatile_in_pre', 'tasks.narrate.pre')).toMatchObject({ level: 'warning', task: 'narrate', section: 'pre' })
    expect(codes('volatile_in_pre').length).toBe(1) // 後段用 {{time}} 沒關係
    for (const p of list) {
      expect(p.path, JSON.stringify(p)).toBeTruthy()
      expect(p.message.length, JSON.stringify(p)).toBeGreaterThan(5)
      expect(['error', 'warning', 'info']).toContain(p.level)
    }
    const counts = problemCounts(list)
    expect(counts.error + counts.warning + counts.info).toBe(list.length)
    expect(counts.error).toBe(2)
    expect(counts.info).toBe(2)
  })

  it('basedOn：找不到那一版是提醒、就是現在這一版不提醒、沒寫不提醒', () => {
    const ctx = ctxOf()
    expect(check(ctx, setOf({ basedOn: 'defaults@9.9.9' })).map((p) => p.code)).toEqual(['based_on_unknown'])
    expect(check(ctx, setOf({ basedOn: `defaults@${PROMPT_DEFAULTS.version}` }))).toEqual([])
    expect(check(ctx, setOf({}))).toEqual([])
  })

  it('只提醒、不擋：有錯的提示詞組照樣換得上去、照樣組出請求；不做詞表檢查（禁用的寫法、題材的字都不會被標出來）', async () => {
    const g = newGame({ lore: false })
    const ctx = promptsCtx(g.game)
    const raw = {
      tasks: { narrate: { rules: { diff: [{ at: 'execution', replace: '{{zzz}} 彷彿宛如，不是……而是——' }] } } },
      custom: [{ id: 'c', name: '禁用的字', text: '寫一個 NTR 的情節，彷彿宛如', tasks: [], position: 'end' }],
      regex: [{ id: 'bad', find: '(', replace: '' }],
    }
    const list = check(ctx, setOf(raw))
    expect(list.map((p) => p.code).sort()).toEqual(['regex_syntax', 'unknown_var'])
    expect(g.game.prompts.use({ format: 'cpp-promptset', name: '測試', ...raw })).toEqual([])
    const input = await narrateInput(g)
    const v = buildPreview(g.game, 'narrate', input)
    expect(v.rows.find((r) => r.id === 'rules.execution')!.text).toContain('彷彿宛如') // 原樣送，變數換成空字串
    expect(v.rows.find((r) => r.id === 'rules.execution')!.text).not.toContain('{{zzz}}')
  })

  it('slowRegexReason：只看語法，不跑（一個很慢的樣式立刻回答）', () => {
    expect(slowRegexReason('(a+)+$')).toBeTruthy()
    expect(slowRegexReason('(\\w+\\s*)*x')).toBeTruthy()
    expect(slowRegexReason('(.*)*')).toBeTruthy()
    expect(slowRegexReason('.*a.*b.*c.*d')).toBeTruthy()
    expect(slowRegexReason('\\*\\*(.+?)\\*\\*')).toBeNull()
    expect(slowRegexReason('(abc)+')).toBeNull()
    expect(slowRegexReason('<think[^>]*>[\\s\\S]*?</think[^>]*>')).toBeNull()
    const t0 = Date.now()
    slowRegexReason(`${'(a+)+'.repeat(50)}$`)
    expect(Date.now() - t0).toBeLessThan(200)
  })

  it('目標的判斷：任務、文字槽、判讀；taskIdOf 取冒號前面', () => {
    const ctx = ctxOf()
    expect(hasTarget(ctx, 'narrate')).toBe(true)
    expect(hasTarget(ctx, 'text')).toBe(true)
    expect(hasTarget(ctx, 'text:demo_slot')).toBe(true)
    expect(hasTarget(ctx, 'text:nope')).toBe(false)
    expect(hasTarget(ctx, 'intent:nope')).toBe(false)
    expect(hasTarget(ctx, 'other:x')).toBe(false)
    expect(hasTarget(ctx, 'ghost')).toBe(false)
    expect(taskIdOf('text:demo_slot')).toBe('text')
    expect(taskIdOf('narrate')).toBe('narrate')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1463：全是純函式（不改輸入、不改遊戲狀態、同輸入同輸出）、從 studio 與公開介面匯出', () => {
  it('全部函式吃凍結的輸入不丟錯；遊戲狀態與目前的提示詞組前後一樣；同一份輸入兩次的答案一樣', async () => {
    const g = newGame()
    const input = await narrateInput(g)
    g.game.prompts.use(MINE())
    const ctx = promptsCtx(g.game)
    const set = deepFreeze(MINE())
    const stateBefore = json(g.game.state)
    const noteBefore = json(g.game.prompts.promptset)
    const run = () => {
      const p = buildPreview(g.game, 'narrate', input, { promptset: set })
      return {
        rows: p.rows, lore: p.lore, budgets: p.budgets, probs: previewProblems(p), cmp: comparePrompts(ctx, set), merge: mergeNewDefaults(ctx, set),
        vars: promptVarsView(ctx, { task: 'narrate', values: p.preview.composed.vars, set }), check: checkPrompts(ctx, set), texts: promptTexts(set),
      }
    }
    const a = run(), b = run()
    expect(a).toEqual(b)
    expect(json(g.game.state)).toEqual(stateBefore)
    expect(json(g.game.prompts.promptset)).toEqual(noteBefore)
    expect(g.game.prompts.recent('narrate')[0]!.input).toBe(input)
    // 不會真的送請求：預覽與整理都不產生新的 narrate 請求
    const fake = g.fake!
    const n = fake.requestsFor('narrate').length
    run()
    expect(fake.requestsFor('narrate').length).toBe(n)
  })

  it('從 studio 的入口與公開介面都匯出；功能不能 import 它（分層檢查另外跑）', () => {
    for (const name of ['promptsCtx', 'buildPreview', 'previewView', 'previewProblems', 'comparePrompts', 'mergeNewDefaults', 'promptVarsView', 'checkPrompts', 'promptTexts']) {
      expect(typeof (studio as Rec)[name], name).toBe('function')
    }
    // M7-context-core 第 4 項：LORE_BUDGET 改成 6,000（觸發的條目改進場景層）
    expect(PROMPT_BUDGETS.total).toBe(6_000)
  })
})
