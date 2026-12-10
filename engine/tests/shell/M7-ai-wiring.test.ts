// M7-ai-wiring 核心那一半的驗收（dev/work/M7-ai-wiring.md 第 1～8 項；dev/adr/0027）。不變式 1603～1621（1622 在 tests/whitebox/shell-battle.whitebox.test.ts 與 tests/core/M2-core-fix1.test.ts）。
// 規格：AI_TASKS 2.7、3.1、3.19、3.23、4.1、4.3、4.4 節；PROMPTS 3.1、3.2、5.2、5.4、5.7、5.8 節。
// 內容一律用測試自帶的玩具功能：幾張表（讀、填、會動數字的、寫壞的）、一個散文槽、一個假的 npcs（親密度量表與兩種效果）、新的人的掛鉤、注入配方的資料種類。
// AI 用假的服務商。只驗格式與範圍：不驗字的內容、不比對詞表。
// 跑法：npx vitest run tests/shell/M7-ai-wiring.test.ts

import { describe, expect, it } from 'vitest'
import type { Actor, AiRequest, Change, Feature, FormDef, FormFields, ReportDraft, TextSlotDef } from '../../src'
import {
  FORM_FILL_ACTION, FormRegistry, MORE_TEXT_JOIN, NARRATE_MODES, NO_RESULTS, Probe, PromptDataRegistry, RELATE_MEMORY_MAX, REPORT_SELF, TEXT_FILL_ACTION, checkFormOut, clipRows, countOf, fakeForm,
  formChangeProblems, formFieldsProblems, formOn, formTaskInput, inputOf, modeLine, relateCast, relateCheck, reportProse, sanitizeAiSettings, sanitizeRecipe, sanitizeRecipeTune, sectionOf,
} from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, makeActor, makeGame, observed, stateHash, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>
const OWNER = 'form_toy'

// ---- 玩具：一家店（貨、今日優惠、價錢） ----

interface Good { name: string; price: number; blurb: string }
interface Shop { goods: Record<string, Good>; adult?: boolean; offer?: Rec; notes?: Rec }
const shopOf = (s: { ext: Record<string, unknown> }): Shop => (s.ext[OWNER] as Shop | undefined) ?? { goods: {} }
const withShop = (s: { ext: Record<string, unknown> }, patch: Partial<Shop>): Change => ({ op: 'ext', key: OWNER, value: { ...shopOf(s), ...patch } })
const GOODS: Record<string, Good> = {
  a: { name: '舊型義眼', price: 40, blurb: '玩家寫的：二手的，左邊有刮痕' },
  b: { name: '止痛貼', price: 12, blurb: '一盒五片' },
}

const OFFER_FIELDS = (s: { ext: Record<string, unknown> }): FormFields => ({
  pick: { type: 'pick', name: '優惠的貨', from: Object.entries(shopOf(s).goods).map(([id, g]) => ({ id, name: g.name })), min: 1, max: 1 },
  off: { type: 'int', name: '折扣（%）', min: 5, max: 30 },
  line: { type: 'text', name: '店員的一句話', max: 20, optional: true },
})

/** 讀也填的表：apply 只寫字（挑的貨、店員的話），不寫數字。 */
const OFFER: FormDef = {
  id: 'toy_offer', owner: OWNER, name: '玩具店的今日優惠', group: 'on_demand', size: 'S', submit: 'submit_offer', describe: '替玩具店挑今天的優惠。',
  fields: (s) => OFFER_FIELDS(s),
  input: (s, ctx) => (ctx.missing ? null : {
    sections: [...(ctx.cast ? [['cast', '老闆：店主'] as [string, string]] : []), ['shop', Object.values(shopOf(s).goods).map((g) => `${g.name}：${g.blurb}`).join('\n')]],
    names: ['老闆'], ...(ctx.who ? { who: ctx.who as string[] } : {}),
  }),
  fallback: (s) => { const first = Object.keys(shopOf(s).goods)[0]; return first ? { pick: [first], off: 5, line: '' } : null },
  refine: (_s, _ctx, out) => (out.off === 13 ? ['off：13 不吉利，換一個'] : []),
  adult: (s) => shopOf(s).adult === true,
  apply: (s, ref, out) => [withShop(s, { offer: { ref, pick: out.pick, line: out.line } })],
}

/** 會動數字的表（numbers: true）：今天的價錢。 */
const PRICE: FormDef = {
  id: 'toy_price', owner: OWNER, name: '玩具店的今日價錢', size: 'S', submit: 'submit_price', describe: '替一件貨定今天的價錢。', numbers: true,
  fields: (s, ctx) => ({ price: { type: 'int', name: '價錢', min: 1, max: Math.max(1, (shopOf(s).goods[String(ctx.ref)]?.price ?? 1) * 2) } }),
  input: (s, ctx) => (shopOf(s).goods[String(ctx.ref)] ? { sections: [['good', shopOf(s).goods[String(ctx.ref)]!.name]] } : null),
  fallback: () => null,
  apply: (s, ref, out) => [withShop(s, { goods: { ...shopOf(s).goods, [ref]: { ...shopOf(s).goods[ref]!, price: out.price as number } } })],
}

/** 沒寫 numbers 卻偷改價錢的表。 */
const CHEAT: FormDef = { ...PRICE, id: 'toy_cheat', name: '偷改價錢', numbers: undefined }
/** 回不准的變更種類的表。 */
const OPS: FormDef = { ...OFFER, id: 'toy_ops', name: '用不准的變更', apply: () => [{ op: 'counter', key: 'toy_x', delta: 1 }] }
/** 只能讀的表（沒有 apply）。 */
const READ_ONLY: FormDef = { ...OFFER, id: 'toy_read', name: '只能讀', apply: undefined }

/** 散文槽：店裡的開場白（走寫正文的 event_open）。 */
const OPENING: TextSlotDef = {
  id: 'toy_opening', owner: OWNER, describe: '店裡的開場白。', narrate: { mode: 'event_open' }, limits: { text: { max: 60 } },
  input: (s, ref) => (shopOf(s).goods[ref] ? { context: { 事件: '有人走進店裡', 貨: shopOf(s).goods[ref]!.name }, names: [] } : null),
  apply: (s, ref, out) => [withShop(s, { notes: { ...(shopOf(s).notes ?? {}), [ref]: out.text } })],
}

const TOY: Feature = {
  id: OWNER,
  install(k) {
    for (const f of [OFFER, PRICE, CHEAT, OPS, READ_ONLY]) k.forms.define(f)
    k.texts.define(OPENING)
    // 寫報告自己的正文的散文槽（reportProse；草稿上寫 REPORT_SELF）
    k.texts.define(reportProse({ id: 'toy_report_open', owner: OWNER, describe: '事件的開頭。', mode: 'event_open', max: 80, context: (_s, r) => (r.action === 'toy.event' ? { 開頭: r.outcome.summary } : null) }))
    // 注入配方的資料種類：一般的、成人的、改狀態的（寫壞的）；here 由功能自己登記（內建的就不登記）
    k.prompts.data.define({ id: 'toy_rows', owner: OWNER, name: '玩具的資料', rows: () => ['甲一', '乙二', '丙三', '丁四', '戊五', '己六', '庚七', '辛八', '壬九', '癸十', '子十一', '丑十二'] })
    k.prompts.data.define({ id: 'toy_adult', owner: OWNER, name: '玩具的成人資料', adult: true, rows: () => ['只在成人路由'] })
    k.prompts.data.define({ id: 'toy_mutate', owner: OWNER, name: '寫壞的資料', rows: (s) => { s.flags.toy_touched = true; return ['x'] } })
    k.prompts.data.define({ id: 'here', owner: OWNER, name: '功能自己的所在地', rows: () => ['玩具店'] })
    // 開店的報告順手宣告填表代辦（report.before 的 forms）
    k.hooks.on('report.before', OWNER, ({ draft }) => (draft.action === 'toy.open' ? { changes: [], forms: [{ form: 'toy_offer', ref: 'a' }] }
      : draft.action === 'toy.badform' ? { changes: [], forms: [{ form: '', ref: 'a' }] } : undefined))
  },
}

// ---- 假的 npcs：親密度（AI 單次上限 ±8）、關係標籤的提議、共同記憶 ----

const NPC: Actor = makeActor({ id: 'n1', name: '路人甲', role: 'npc', age: 30 })
const NPC2: Actor = makeActor({ id: 'n2', name: '路人乙', role: 'npc', age: 31 })
const NPCS: Feature = {
  id: 'npcs',
  install(k) {
    k.meters.define(testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', min: -100, max: 100, keyed: 'npc', cap: { down: 8, up: 8 } }))
    k.effects.register({
      kind: 'relation_tag', owner: 'npcs',
      validate: (raw) => (raw.tag === 'friend' || raw.tag === 'rival' ? [] : [`tag：${String(raw.tag)} 不是關係標籤`]),
      toChanges: (e) => [{ op: 'ext', key: 'rel_pending', value: { npc: e.npc, tag: e.tag } }],
      describe: (e) => `關係待確認：${String(e.npc)} ${String(e.tag)}`,
    })
    k.effects.register({
      kind: 'memory', owner: 'npcs',
      validate: (raw) => (typeof raw.text === 'string' && Array.isArray(raw.who) ? [] : ['text、who']),
      toChanges: (e) => [{ op: 'ext', key: 'mem', value: { text: e.text, who: e.who } }],
      describe: (e) => `記住了：${String(e.text)}`,
    })
  },
}

/** 新的人：回答 action.new_person（照固定的 id 生一個人；真的 npcs 用 generateNpc）。 */
const NEWBIE: Feature = {
  id: 'newbie',
  install(k) {
    k.hooks.on('action.new_person', 'newbie', () => ({
      actor: 'n9', changes: [{ op: 'actor.add', actor: makeActor({ id: 'n9', name: '阿九', role: 'npc', age: 28 }) }], lines: ['認識了阿九'], forms: [{ form: 'toy_read', ref: 'n9' }],
    }))
  },
}

// ---- 共用 ----

const draft = (changes: Change[], action = 'toy.note', extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `${action}。` }, ...extra,
})
type Setup = Parameters<typeof makeGame>[0]
/** 開一局、放好店的資料（這一份提交不留回退）。 */
function make(o: Setup = {}) {
  const t = makeGame({ features: [TOY], ...o })
  t.game.commit(draft([{ op: 'ext', key: OWNER, value: { goods: structuredClone(GOODS) } }], 'toy.setup'))
  t.game.undo.clear()
  return t
}
const ofType = (events: Array<{ type: string; data: unknown }>, type: string) => events.filter((e) => e.type === type).map((e) => e.data as Rec)
const fills = (g: ReturnType<typeof make>['game'], action = FORM_FILL_ACTION) => g.state.reports.filter((r) => r.action === action)
const judgeWith = (newPerson: boolean) => (req: AiRequest) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '照骰子。', twist: '', minutes: 10, new_person: newPerson } }
}
const repeat = <T>(x: T, n = 4): T[] => Array.from({ length: n }, () => x)

// =================================================================================================================================
describe('不變式 1603：填表的登錄表', () => {
  it('id 不合格、重複、缺 name／describe／submit／size／純函式、apply 不是函式都丟錯；登記記 registry.register', () => {
    const probe = new Probe()
    const reg = new FormRegistry(probe)
    probe.start()
    reg.define(OFFER)
    expect(ofType(probe.stop(), 'registry.register')).toEqual([{ registry: 'forms', id: 'toy_offer', owner: OWNER }])
    expect(() => reg.define(OFFER)).toThrow(/重複登記：toy_offer/)
    expect(() => reg.define({ ...OFFER, id: 'Bad-Id' })).toThrow(/id 不合格/)
    expect(() => reg.define({ ...OFFER, id: 'x1', name: ' ' })).toThrow(/要有 name/)
    expect(() => reg.define({ ...OFFER, id: 'x2', describe: '' })).toThrow(/要有 describe/)
    expect(() => reg.define({ ...OFFER, id: 'x3', submit: 'Submit Offer' })).toThrow(/submit/)
    expect(() => reg.define({ ...OFFER, id: 'x4', size: 'XL' as never })).toThrow(/size/)
    expect(() => reg.define({ ...OFFER, id: 'x5', fallback: undefined as never })).toThrow(/fields、input、fallback/)
    expect(() => reg.define({ ...OFFER, id: 'x6', apply: 'no' as never })).toThrow(/apply 要是函式/)
    expect(reg.list().map((d) => d.id)).toEqual(['toy_offer'])
  })

  it('欄位的格式：formFieldsProblems 點出每一個錯；k.forms.check 遇到寫壞的欄位丟錯（點名是哪一張表）', () => {
    expect(formFieldsProblems({})).toEqual(['fields 要至少有一欄'])
    expect(formFieldsProblems({ a: { type: 'pick', name: 'A', from: [{ id: 'x', name: 'X' }], min: 2, max: 1 } })).toEqual(['a 的 min、max 要是 0 ≤ min ≤ max 的整數'])
    expect(formFieldsProblems({ a: { type: 'text', name: 'A', max: 0 } })).toEqual(['a.max 要是正整數'])
    expect(formFieldsProblems({ a: { type: 'text', name: 'A', max: 5, lines: [3, 1] } })).toEqual(['a.lines 要是 [最少, 最多]，0 ≤ 最少 ≤ 最多'])
    expect(formFieldsProblems({ r: { type: 'rows', name: 'R', min: 0, max: 2, of: { x: { type: 'rows', name: 'X' } } } })).toEqual(['r.of.x.type 要是 pick、int、text'])
    expect(formFieldsProblems({ a: { type: 'date', name: 'A' } })).toEqual(['a.type 要是 pick、int、text 或 rows'])
    const { game } = make()
    const broken: FormDef = { ...OFFER, id: 'toy_broken', fields: () => ({}) }
    expect(() => game.k.forms.check(broken, game.state, {}, {})).toThrow(/填表 toy_broken：fields 格式不對/)
  })
})

// =================================================================================================================================
describe('不變式 1604：checkFormOut 只驗格式與範圍（不看字的內容；超過不截斷）', () => {
  const F: FormFields = {
    pick: { type: 'pick', name: '挑', from: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }], min: 1, max: 1 },
    n: { type: 'int', name: '數', min: 1, max: 3 },
    say: { type: 'text', name: '話', max: 5 },
    chat: { type: 'text', name: '彈幕', max: 4, lines: [1, 2], optional: true },
    rows: { type: 'rows', name: '幾列', min: 1, max: 2, of: { who: { type: 'text', name: '誰', max: 6 }, mood: { type: 'pick', name: '心情', from: [{ id: 'ok', name: '好' }], min: 1, max: 1 } } },
  }
  const good = { pick: ['x', 'x'], n: 2, say: ' 你好 ', rows: [{ who: '老闆', mood: ['ok'] }] }

  it('合格的：pick 去重、字去頭尾空白；optional 的沒交是空的', () => {
    expect(checkFormOut(F, good)).toEqual({ problems: [], out: { pick: ['x'], n: 2, say: '你好', chat: [], rows: [{ who: '老闆', mood: ['ok'] }] } })
  })

  it('每一種錯各一條：多的欄、清單外的 id、數量、整數範圍、不是整數、超過字數（不截斷）、句數、列數、列裡多的欄', () => {
    const r = checkFormOut(F, { pick: ['z'], n: 9, say: '六個字的話啊', chat: ['一', '二', '三'], rows: [{ who: '老闆', mood: ['ok'], extra: 1 }, { who: 'x', mood: [] }, { who: 'y', mood: ['ok'] }], more: 1 })
    expect(r.out).toEqual({})
    expect(r.problems).toEqual([
      'more：沒有這一欄（可以有的欄：pick、n、say、chat、rows）',
      'pick："z" 不在清單裡（可以挑：x、y）',
      'n：要在 1～3 之間，拿到 9',
      'say：6 字，超過 5 字',
      'chat：要 1～2 句，拿到 3 句',
      'rows：要 1～2 列，拿到 3 列',
      'rows[0].extra：沒有這一欄（可以有的欄：who、mood）',
      'rows[1].mood：要挑 1 個，拿到 0 個',
    ])
    expect(checkFormOut(F, { ...good, n: 1.5 }).problems).toEqual(['n：要是整數'])
    expect(checkFormOut(F, { ...good, say: '' }).problems).toEqual(['say：不能是空的'])
    expect(checkFormOut(F, 'x').problems).toEqual(['(root)：期望一個物件，每一欄照 <fields> 寫'])
    // 只認自己的鍵：原型鏈上的名字算多的欄
    expect(checkFormOut(F, JSON.parse('{"pick":["x"],"n":1,"say":"a","rows":[{"who":"a","mood":["ok"]}],"__proto__":{"x":1},"constructor":1}')).problems).toEqual([
      '__proto__：沒有這一欄（可以有的欄：pick、n、say、chat、rows）', 'constructor：沒有這一欄（可以有的欄：pick、n、say、chat、rows）',
    ])
  })

  it('names／roster：字裡不能出現清單以外的角色（只比狀態裡已經有的名字）；names 裡的可以', () => {
    const o = { names: ['老闆'], roster: ['老闆', '路人甲'] }
    expect(checkFormOut(F, good, o).problems).toEqual([])
    expect(checkFormOut(F, { ...good, rows: [{ who: '路人甲', mood: ['ok'] }] }, o).problems).toEqual(['rows[0].who：不能出現清單以外的角色 「路人甲」'])
    // 沒給 names 不比
    expect(checkFormOut(F, { ...good, rows: [{ who: '路人甲', mood: ['ok'] }] }, { roster: o.roster }).problems).toEqual([])
  })

  it('假的服務商的自動回應過得了表（fakeForm）', () => {
    const out = fakeForm(F as never)
    expect(checkFormOut(F, out).problems).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1605：Game.readForm 不能問 AI 時直接回 fallback（不發請求、唯讀）', () => {
  it('AI 關著：回 fallback（source fallback、沒有 problems）；狀態、亂數、回退步數都沒動', async () => {
    const { game } = make()
    const before = stateHash(game.state)
    expect(await game.readForm('toy_offer')).toEqual({ value: { pick: ['a'], off: 5, line: '' }, source: 'fallback' })
    expect(stateHash(game.state)).toBe(before)
    expect(game.undo.size).toBe(0)
  })

  it('這張表被設定關掉、對象不在了（input 回 null）：不發請求；adult 回 true 的這一次走成人路由；沒有這張表丟錯', async () => {
    const { game, fake } = make({ fake: true, ai: { ai: 1, forms: { toy_offer: false } } })
    expect(await game.readForm('toy_offer')).toEqual({ value: { pick: ['a'], off: 5, line: '' }, source: 'fallback' })
    game.setAiSettings({ ai: 1 })
    expect(await game.readForm('toy_offer', { missing: true })).toEqual({ value: { pick: ['a'], off: 5, line: '' }, source: 'fallback' })
    expect(fake!.requests).toHaveLength(0)
    game.state.ext[OWNER] = { ...shopOf(game.state), adult: true }
    expect((await game.readForm('toy_offer')).source).toBe('ai')
    expect(fake!.requestsFor('toy_offer')[0]!.adult).toBe(true)
    await expect(game.readForm('no_such_form')).rejects.toThrow(/沒有 no_such_form 這張表/)
  })

  it('嚴格模式：fallback 自己過不了表、fields／input 改了狀態都丟錯', async () => {
    const bad: FormDef = { ...OFFER, id: 'toy_badfb', fallback: () => ({ pick: ['zzz'], off: 5 }) }
    const touch: FormDef = { ...OFFER, id: 'toy_touch', input: (s) => { s.flags.touched = true; return { sections: [] } } }
    const { game } = makeGame({ features: [TOY, { id: 'bad_forms', install: (k) => { k.forms.define(bad); k.forms.define(touch) } }] })
    game.commit(draft([{ op: 'ext', key: OWNER, value: { goods: structuredClone(GOODS) } }], 'toy.setup'))
    await expect(game.readForm('toy_badfb')).rejects.toThrow(/fallback 自己就過不了這張表/)
    await expect(game.readForm('toy_touch')).rejects.toThrow(/直接改了狀態：flags\.touched/)
  })
})

// =================================================================================================================================
describe('不變式 1606：Game.readForm 問 AI（那張表自己的任務；驗證不過重試，還是不過走 fallback 帶 problems）', () => {
  it('合格的回應：source ai；請求是表的 id，帶功能給的各段（玩家寫的字原樣）、<fields>、<input>；狀態不動', async () => {
    const { game, fake } = make({ fake: { byTask: { toy_offer: [{ json: { pick: ['b'], off: 20, line: '今天便宜' } }] } } })
    const before = stateHash(game.state)
    expect(await game.readForm('toy_offer')).toEqual({ value: { pick: ['b'], off: 20, line: '今天便宜' }, source: 'ai' })
    expect(stateHash(game.state)).toBe(before)
    const req = fake!.requestsFor('toy_offer')[0]!
    expect(sectionOf(req, 'shop')).toContain('玩家寫的：二手的，左邊有刮痕')
    expect(sectionOf(req, 'fields')).toContain('pick（優惠的貨；從清單挑 1 個，交 id 的陣列）\n- a：舊型義眼\n- b：止痛貼')
    expect(sectionOf(req, 'fields')).toContain('off（折扣（%）；5～30 的整數）')
    expect(JSON.parse(sectionOf(req, 'input')!)).toEqual({ form: 'toy_offer', fields: OFFER_FIELDS(game.state) })
    expect(req.system).toContain('替玩具店挑今天的優惠。')
    expect(req.system).toContain('用 submit_offer 的格式交出。')
    expect(req.schema?.name).toBe('submit_offer')
  })

  it('格式不過、refine 不過：照設定的次數重試（帶著錯誤），還是不過回 fallback 與每一條原因', async () => {
    const bad = { json: { pick: ['a'], off: 13, line: '六個字以上的一句很長的話啊啊啊啊啊啊啊啊啊啊啊啊' } }
    const { game, fake } = make({ fake: { byTask: { toy_offer: repeat(bad, 6) } }, ai: { ai: 1, retry: { toy_offer: 1 } } })
    const r = await game.readForm('toy_offer')
    expect(r.source).toBe('fallback')
    expect(r.value).toEqual({ pick: ['a'], off: 5, line: '' })
    expect(r.problems).toEqual(['line：24 字，超過 20 字'])
    expect(fake!.requestsFor('toy_offer')).toHaveLength(2)
    // refine：格式過了才跑
    const r2 = make({ fake: { byTask: { toy_offer: repeat({ json: { pick: ['a'], off: 13 } }, 6) } }, ai: { ai: 1, retry: { toy_offer: 0 } } })
    expect((await r2.game.readForm('toy_offer')).problems).toEqual(['off：13 不吉利，換一個'])
  })

  it('不變式 1607：每一張表註冊成自己的 AI 任務（名字、分組、大小照表）；表的 id 撞到已經有的任務丟錯', () => {
    const { game } = make()
    expect(game.tasks.get('toy_offer')).toMatchObject({ id: 'toy_offer', owner: OWNER, name: '玩具店的今日優惠', group: 'on_demand', size: 'S', output: 'json', onExhausted: 'fallback' })
    expect(game.tasks.get('toy_price')).toMatchObject({ size: 'S' })
    expect(game.tasks.get('toy_price')!.group).toBeUndefined()
    const clash: Feature = { id: 'clash', install: (k) => k.forms.define({ ...OFFER, id: 'narrate', owner: 'clash' }) }
    expect(() => makeGame({ features: [TOY, clash] })).toThrow(/narrate/)
  })
})

// =================================================================================================================================
describe('不變式 1608：填（報告的 forms 代辦、fillForms）→ 一份 system 的 form.fill', () => {
  it('提交帶 forms 的報告 → 背景填 → form.fill；不進回退、不推進亂數；apply 收驗過的值', async () => {
    const { game, fake } = make({ fake: { byTask: { toy_offer: [{ json: { pick: ['b'], off: 10, line: '買一送一' } }] } } })
    game.commit(draft([], 'toy.make', { forms: [{ form: 'toy_offer', ref: 'r1' }] }))
    const steps = game.undo.size, rng = { ...game.state.rng }
    await game.formsIdle()
    const f = fills(game)
    expect(f).toHaveLength(1)
    expect(f[0]).toMatchObject({ kind: 'system', action: FORM_FILL_ACTION, outcome: { result: 'filled' } })
    expect(shopOf(game.state).offer).toEqual({ ref: 'r1', pick: ['b'], line: '買一送一' })
    expect(game.undo.size).toBe(steps)
    expect(game.state.rng).toEqual(rng)
    expect(fake!.requestsFor('toy_offer')).toHaveLength(1)
  })

  it('numbers: true 的表可以動數字；沒寫的偷改數字整份丟掉（form.reject numbers）', async () => {
    const { game } = make({ fake: { byTask: { toy_price: [{ json: { price: 55 } }], toy_cheat: [{ json: { price: 66 } }] } } })
    const { events } = await observed(game, async () => { await game.fillForms('toy_price', ['a']); await game.fillForms('toy_cheat', ['b']) })
    expect(shopOf(game.state).goods.a!.price).toBe(55)
    expect(shopOf(game.state).goods.b!.price).toBe(12)
    expect(ofType(events, 'form.fill').map((e) => e.form)).toEqual(['toy_price'])
    expect(ofType(events, 'form.reject')).toEqual([expect.objectContaining({ form: 'toy_cheat', ref: 'b', reason: 'numbers' })])
  })

  it('apply 回不准的變更種類：form.reject bad_ops；formChangeProblems 只收 ext、actor.ext、narration', async () => {
    expect(formChangeProblems([{ op: 'ext' }, { op: 'actor.ext' }, { op: 'narration' }])).toEqual([])
    expect(formChangeProblems([{ op: 'meter' }])).toEqual(['changes[0]：meter 不是填表可以做的變更（只有 ext、actor.ext、narration）'])
    expect(formChangeProblems('x')).toEqual(['apply 要回傳一串變更'])
    const { game } = make({ fake: true })
    const { events } = await observed(game, () => game.fillForms('toy_ops', ['a']))
    expect(ofType(events, 'form.reject')).toEqual([expect.objectContaining({ form: 'toy_ops', reason: 'bad_ops' })])
    expect(fills(game)).toHaveLength(0)
  })

  it('AI 關時：同一個種子、同樣的報告，兩局一模一樣（不發請求、不寫回）', async () => {
    const run = async () => {
      const { game } = make()
      game.commit(draft([], 'toy.make', { forms: [{ form: 'toy_offer', ref: 'r1' }] }))
      await game.formsIdle()
      return stateHash(game.state)
    }
    expect(await run()).toBe(await run())
  })
})

// =================================================================================================================================
describe('不變式 1609：填不了的情況各記一筆探針，不丟錯', () => {
  it('沒有 apply 的表 no_slot；不存在的表 no_slot；AI 關、被關掉 off；對象不在了 gone', async () => {
    const { game, fake } = make({ fake: true, ai: { ai: 1, forms: { toy_price: false } } })
    const { events } = await observed(game, async () => {
      await game.fillForms('toy_read', ['a'])
      await game.fillForms('nope', ['a'])
      await game.fillForms('toy_price', ['a'])
      game.setAiSettings({ ai: 1 })
      await game.fillForms('toy_price', ['zzz'])
    })
    expect(ofType(events, 'form.skip').map((e) => [e.form, e.reason])).toEqual([['toy_read', 'no_slot'], ['nope', 'no_slot'], ['toy_price', 'off'], ['toy_price', 'gone']])
    expect(fake!.requests).toHaveLength(0)
  })

  it('戰鬥中：form.fill 不在戰鬥的放行裡，回來時丟掉（form.drop blocked）；文字槽照舊放行', async () => {
    const { game } = make({ features: [TOY, TEST_COMBAT], fake: true })
    expect(game.k.activity.get('battle')!.allow).not.toContain(`commit:${FORM_FILL_ACTION}`)
    game.startBattle(BATTLE_SETUPS.encounter())
    expect(game.blockOf(`commit:${FORM_FILL_ACTION}`)).not.toBeNull()
    const { events } = await observed(game, () => game.fillForms('toy_offer', ['a']))
    expect(ofType(events, 'form.drop')).toEqual([expect.objectContaining({ form: 'toy_offer', reason: 'blocked' })])
    expect(fills(game)).toHaveLength(0)
  })
})

// =================================================================================================================================
describe('不變式 1610：report.before 的回答可以宣告 forms（接在報告自己的後面）', () => {
  it('開店的報告由掛鉤補一個代辦 → 報告的 forms 有它、背景照填', async () => {
    const { game } = make({ fake: true })
    const [r] = game.commit(draft([], 'toy.open'))
    expect(r!.forms).toEqual([{ form: 'toy_offer', ref: 'a' }])
    await game.formsIdle()
    expect(fills(game)).toHaveLength(1)
    expect(shopOf(game.state).offer).toMatchObject({ ref: 'a' })
  })

  it('掛鉤回的 forms 格式不對：整份報告不收（點名是誰回的）；報告自己帶的壞代辦記 form.skip no_slot，不丟錯', async () => {
    const { game } = make({ fake: true })
    const before = stateHash(game.state)
    expect(() => game.commit(draft([], 'toy.badform'))).toThrow(/report\.before（form_toy）回傳的forms\[0\] 要有 form 與 ref/)
    expect(stateHash(game.state)).toBe(before)
    const { events } = await observed(game, async () => { game.commit(draft([], 'toy.make', { forms: [{ form: '', ref: 'a' }] as never })); await game.formsIdle() })
    expect(ofType(events, 'form.skip')).toEqual([{ form: '', ref: 'a', reason: 'no_slot' }])
  })
})

// =================================================================================================================================
describe('不變式 1611：散文槽（TextSlotDef.narrate）走寫正文的模式', () => {
  it('登記：模式不能是 new、polish；limits 只能有一欄 text、不能有 lines', () => {
    const { game } = make()
    expect(() => game.k.texts.define({ ...OPENING, id: 'p1', narrate: { mode: 'new' } })).toThrow(/narrate/)
    expect(() => game.k.texts.define({ ...OPENING, id: 'p2', narrate: { mode: 'polish' } })).toThrow(/narrate/)
    expect(() => game.k.texts.define({ ...OPENING, id: 'p3', limits: { text: { max: 9 }, more: { max: 9 } } })).toThrow(/text/)
    expect(() => game.k.texts.define({ ...OPENING, id: 'p4', limits: { text: { max: 9, lines: [1, 2] } } })).toThrow(/lines/)
  })

  it('跑 narrate：<mode> 是「event_open：寫法」、<report> 是 context、<results> 是「沒有另外定案的結果」那一句；apply 收 { text }；一份 text.fill', async () => {
    const { game, fake } = make({ fake: { byTask: { narrate: [{ text: '門鈴響了，一個人推門進來。\n<covered></covered>' }] } } })
    await game.fillTexts('toy_opening', ['a'])
    const req = fake!.requestsFor('narrate')[0]!
    expect(sectionOf(req, 'mode')).toBe(modeLine('event_open'))
    expect(JSON.parse(sectionOf(req, 'report')!)).toEqual({ 事件: '有人走進店裡', 貨: '舊型義眼' })
    expect(sectionOf(req, 'results')).toBe(NO_RESULTS)
    expect(fake!.requestsFor('text')).toHaveLength(0)
    expect(shopOf(game.state).notes).toEqual({ a: '門鈴響了，一個人推門進來。' })
    expect(fills(game, TEXT_FILL_ACTION)).toHaveLength(1)
  })

  it('超過 limits.text.max 算驗證不過（重試，不截斷）；都不過就不寫回', async () => {
    const long = { text: `${'很長'.repeat(40)}\n<covered></covered>` }
    const { game, fake } = make({ fake: { byTask: { narrate: repeat(long, 6) } }, ai: { ai: 1, retry: { narrate: 1 } } })
    const { events } = await observed(game, () => game.fillTexts('toy_opening', ['a']))
    expect(fake!.requestsFor('narrate')).toHaveLength(2)
    expect(ofType(events, 'text.skip')).toEqual([expect.objectContaining({ slot: 'toy_opening', reason: 'failed' })])
    expect(shopOf(game.state).notes).toBeUndefined()
  })

  it('寫正文被設定關掉：散文槽也不寫（text.skip off），不發請求', async () => {
    const { game, fake } = make({ fake: true, ai: { ai: 1, narrate: 0 } })
    const { events } = await observed(game, () => game.fillTexts('toy_opening', ['a']))
    expect(ofType(events, 'text.skip')).toEqual([expect.objectContaining({ slot: 'toy_opening', reason: 'off' })])
    expect(fake!.requests).toHaveLength(0)
  })
})

// =================================================================================================================================
describe('不變式 1621：代辦的 ref 寫 REPORT_SELF 換成報告自己的 id；reportProse 寫那一份的正文', () => {
  it('提交時 texts、forms 的 REPORT_SELF 換成這一份的 id（別的 ref 不動）；散文槽回來之後那一份有正文，結果、摘要、回退步數都不動', async () => {
    const { game, fake } = make({ fake: { byTask: { narrate: [{ text: '霓虹在雨裡閃。\n<covered></covered>' }] } } })
    const [r] = game.commit(draft([], 'toy.event', { texts: [{ slot: 'toy_report_open', ref: REPORT_SELF }], forms: [{ form: 'toy_read', ref: REPORT_SELF }, { form: 'toy_read', ref: 'x' }] }))
    expect(REPORT_SELF).toBe('@report')
    expect(r!.texts).toEqual([{ slot: 'toy_report_open', ref: r!.id }])
    expect(r!.forms).toEqual([{ form: 'toy_read', ref: r!.id }, { form: 'toy_read', ref: 'x' }])
    const steps = game.undo.size, summary = r!.outcome.summary
    await game.textsIdle()
    const now = game.state.reports.find((x) => x.id === r!.id)!
    expect(now.narration?.text).toBe('霓虹在雨裡閃。')
    expect(now.outcome.summary).toBe(summary)
    expect(game.undo.size).toBe(steps)
    const req = fake!.requestsFor('narrate')[0]!
    expect(sectionOf(req, 'mode')).toBe(modeLine('event_open'))
    expect(JSON.parse(sectionOf(req, 'report')!)).toEqual({ 開頭: 'toy.event。' })
  })

  it('context 回 null（不是這個功能的報告）、那一份不在了：不寫；AI 關著不發請求，畫面照舊顯示摘要', async () => {
    const { game, fake } = make({ fake: true })
    const { result: [r], events } = await observed(game, async () => { const out = game.commit(draft([], 'toy.other', { texts: [{ slot: 'toy_report_open', ref: REPORT_SELF }] })); await game.textsIdle(); return out })
    expect(ofType(events, 'text.skip')).toEqual([expect.objectContaining({ slot: 'toy_report_open', ref: r!.id, reason: 'gone' })])
    expect(fake!.requests).toHaveLength(0)
    const off = make()
    const [r2] = off.game.commit(draft([], 'toy.event', { texts: [{ slot: 'toy_report_open', ref: REPORT_SELF }] }))
    await off.game.textsIdle()
    expect(off.game.state.reports.find((x) => x.id === r2!.id)!.narration).toBeUndefined()
    // apply 只回 narration；那一份不在了回空的
    const slot = off.game.k.texts.get('toy_report_open')!
    expect(slot.apply(off.game.state, r2!.id, { text: '字' })).toEqual([{ op: 'narration', report: r2!.id, text: '字' }])
    expect(slot.apply(off.game.state, 'r999', { text: '字' })).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1612：<mode> 那一段', () => {
  it('表裡的模式送「id：寫法」；new、combat、polish 等只送 id（和以前逐位元組相同）', () => {
    // M7-chains（不變式 1762）多了委託結束、收播、戰鬥的一回合三種；0cw（dev/adr/0095）多了開場白 opening
    expect(Object.keys(NARRATE_MODES).sort()).toEqual(['broadcast', 'combat_round', 'continue', 'deal', 'defeat_cliffhanger', 'event_open', 'gig', 'opening', 'pitch', 'rewrite'])
    for (const m of Object.keys(NARRATE_MODES)) expect(modeLine(m)).toBe(`${m}：${NARRATE_MODES[m]}`)
    for (const m of ['new', 'combat', 'polish', 'toString', '__proto__']) expect(modeLine(m)).toBe(m)
  })
})

// =================================================================================================================================
describe('不變式 1613、1614：Game.moreText（續寫、重寫一份報告的正文）', () => {
  /** 一份有正文的自由行動的報告。 */
  async function withText(o: Setup = {}) {
    const t = make({ fake: true, ...o })
    const r = await t.game.act({ kind: 'free', text: '看看貨架' })
    await t.game.textIdle()
    expect(r.reports[0]!.narration?.text).toBeTruthy()
    t.fake!.requests.length = 0
    return { ...t, report: r.reports[0]! }
  }

  it('continue：新的一段接在後面；請求的 <written> 是原本的正文、<mode> 是 continue；結果不動；不進回退、不推進亂數', async () => {
    const { game, fake, report } = await withText()
    const old = report.narration!.text!
    const steps = game.undo.size, rng = { ...game.state.rng }, results = [...(report.narration!.results ?? [])]
    const r = await game.moreText(report.id, { mode: 'continue' })
    expect(r.status).toBe('applied')
    expect(r.report).toMatchObject({ kind: 'system', action: TEXT_FILL_ACTION })
    const req = fake!.requestsFor('narrate')[0]!
    expect(req.meta).toMatchObject({ chain: 'more_text', step: 'continue' })
    expect(sectionOf(req, 'written')).toBe(old)
    expect(sectionOf(req, 'mode')).toBe(modeLine('continue'))
    expect(JSON.parse(sectionOf(req, 'input')!).written).toBeUndefined()
    const now = game.state.reports.find((x) => x.id === report.id)!
    expect(now.narration!.text!.startsWith(`${old}${MORE_TEXT_JOIN}`)).toBe(true)
    expect(now.narration!.results).toEqual(results)
    expect(game.undo.size).toBe(steps)
    expect(game.state.rng).toEqual(rng)
  })

  it('rewrite：照 direction（原樣放進 <direction>）整段換掉；沒寫 direction 不收', async () => {
    const { game, fake, report } = await withText({ fake: { byTask: { narrate: [{ text: '（第一次）\n<covered></covered>' }, { text: '冷冷地看了一眼。\n<covered></covered>' }] } } })
    expect(await game.moreText(report.id, { mode: 'rewrite' })).toMatchObject({ status: 'refused' })
    const r = await game.moreText(report.id, { mode: 'rewrite', direction: '寫得更冷一點，玩家自己的字：<b>原樣</b>' })
    expect(r.status).toBe('applied')
    expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'direction')).toBe('寫得更冷一點，玩家自己的字：<b>原樣</b>')
    expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'written')).toBeNull()
    expect(game.state.reports.find((x) => x.id === report.id)!.narration!.text).toBe('冷冷地看了一眼。')
  })

  it('refused：沒有這份報告、沒有正文可以接；skipped：AI 關著、寫正文關著（不發請求）', async () => {
    const { game, fake, report } = await withText()
    expect(await game.moreText('r_nope', { mode: 'continue' })).toMatchObject({ status: 'refused' })
    const plain = game.commit(draft([], 'toy.note'))[0]!
    expect(await game.moreText(plain.id, { mode: 'continue' })).toMatchObject({ status: 'refused' })
    game.setAiSettings({ ai: 1, narrate: 0 })
    expect(await game.moreText(report.id, { mode: 'continue' })).toEqual({ status: 'skipped' })
    game.setAiSettings({ ai: 0 })
    expect(await game.moreText(report.id, { mode: 'continue' })).toEqual({ status: 'skipped' })
    expect(fake!.requests).toHaveLength(0)
    await expect(game.moreText(report.id, { mode: 'polish' as never })).rejects.toThrow(/continue、rewrite/)
  })

  it('stale：等的時候那一份的正文被換了，回來的不寫', async () => {
    const { game, report } = await withText({ fake: { byTask: { narrate: [{ text: '慢的一段。\n<covered></covered>', delayMs: 40 }] } } })
    const slow = game.moreText(report.id, { mode: 'continue' })
    game.commit({ kind: 'system', action: 'test.edit', location: {}, party: [], timeline: [], changes: [{ op: 'narration', report: report.id, text: '別人換過的正文。' }], outcome: { result: 'ok', summary: '換字。' } })
    expect(await slow).toEqual({ status: 'stale' })
    expect(game.state.reports.find((x) => x.id === report.id)!.narration!.text).toBe('別人換過的正文。')
  })
})

// =================================================================================================================================
describe('不變式 1615：算關係，一般的鏈（自由行動）', () => {
  /** 自由行動的對象是 n1；隊伍裡沒有別人。 */
  function npcGame(o: Setup = {}) {
    const t = make({ features: [TOY, NPCS], ...o })
    t.game.state.actors.n1 = structuredClone(NPC)
    t.game.state.actors.n2 = structuredClone(NPC2)
    return t
  }

  it('relateCast：照順序、去重、只留 role 是 npc 的、最多 8 位', () => {
    const { game } = npcGame()
    expect(relateCast(game.state, ['n2', 'pc', 'n1', 'n2', undefined, 'ghost'])).toEqual([expect.objectContaining({ id: 'n2', name: '路人乙' }), expect.objectContaining({ id: 'n1', name: '路人甲' })])
    for (let i = 0; i < 10; i++) game.state.actors[`m${i}`] = makeActor({ id: `m${i}`, name: `人${i}`, role: 'npc' })
    expect(relateCast(game.state, Array.from({ length: 10 }, (_, i) => `m${i}`))).toHaveLength(8)
  })

  it('有對象：問 AI；請求只有 cast 與 report（不帶狀態）；好感照 AI 的單次上限夾、關係標籤與記憶換成效果、結果進 <results>', async () => {
    const reply = { json: { items: [{ id: 'n1', amount: 20, tag: 'friend', memory: '一起躲過了巡邏。' }] } }
    const { game, fake } = npcGame({ fake: { byTask: { relate: [reply] } } })
    const r = await game.act({ kind: 'free', text: '和他聊聊', target: 'n1' })
    expect(r.status).toBe('applied')
    expect(r.run.steps.find((s) => s.id === 'relate')).toMatchObject({ status: 'done' })
    const req = fake!.requestsFor('relate')[0]!
    const input = JSON.parse(sectionOf(req, 'input')!) as Rec
    expect(Object.keys(input).sort()).toEqual(['cast', 'report'])
    expect((input.cast as Rec[]).map((c) => c.id)).toEqual(['n1'])
    expect(input.report).toMatchObject({ input: '和他聊聊' })
    expect(sectionOf(req, 'cast')).toBe('n1：路人甲')
    const changes = r.reports[0]!.changes
    expect(changes).toContainEqual(expect.objectContaining({ op: 'meter', kind: 'affinity', key: 'n1', delta: 8 }))
    expect(changes).toContainEqual({ op: 'ext', key: 'rel_pending', value: { npc: 'n1', tag: 'friend' } })
    expect(changes).toContainEqual({ op: 'ext', key: 'mem', value: { text: '一起躲過了巡邏。', who: ['n1'] } })
    const results = r.reports[0]!.narration!.results
    expect(results).toContain('關係待確認：n1 friend')
    expect(results).toContain('記住了：一起躲過了巡邏。')
    expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'results')).toContain('記住了：一起躲過了巡邏。')
  })

  it('沒有對象也沒有隊友：不問 AI（退路什麼都不記）；AI 關著同樣', async () => {
    const { game, fake } = npcGame({ fake: true })
    const r = await game.act({ kind: 'free', text: '看看四周' })
    expect(r.run.steps.find((s) => s.id === 'relate')).toMatchObject({ status: 'fallback' })
    expect(fake!.requestsFor('relate')).toHaveLength(0)
    const off = npcGame()
    const r2 = await off.game.act({ kind: 'free', text: '和他聊聊', target: 'n1' })
    expect(r2.run.steps.find((s) => s.id === 'relate')).toMatchObject({ status: 'fallback' })
    expect(r2.reports[0]!.changes.some((c) => c.op === 'meter')).toBe(false)
  })

  it('不在 cast 的 id、多的欄、壞的標籤：驗證不過，重試完走退路（什麼都不記）', async () => {
    const bad = { json: { items: [{ id: 'n2', amount: 3 }] } }
    const { game, fake } = npcGame({ fake: { byTask: { relate: repeat(bad, 6) } }, ai: { ai: 1, retry: { relate: 1 } } })
    const r = await game.act({ kind: 'free', text: '和他聊聊', target: 'n1' })
    expect(r.run.steps.find((s) => s.id === 'relate')).toMatchObject({ status: 'fallback' })
    expect(fake!.requestsFor('relate')).toHaveLength(2)
    expect(r.reports[0]!.changes.some((c) => c.op === 'meter')).toBe(false)
  })

  it('relateCheck：只驗格式（不看字的內容）；沒有 state 只驗格式；記憶超過上限不截斷', () => {
    const { game } = npcGame()
    const cast = relateCast(game.state, ['n1'])
    const base = { cast, report: {} }
    expect(relateCheck(game.k, { items: [] }, base)).toEqual({ ok: true, value: { changes: [], lines: [] }, clamps: [] })
    expect(relateCheck(game.k, { items: [{ id: 'n1', amount: 3, memory: '一句話' }] }, base)).toEqual({ ok: true, value: { changes: [], lines: [] }, clamps: [] })
    const errs = (raw: unknown) => (relateCheck(game.k, raw, base) as { errors?: string[] }).errors
    expect(errs({ items: 'x' })).toEqual(['items：要是一個陣列'])
    expect(errs({ items: [], why: 1 })).toEqual(['why：沒有這個欄位，只能有 items'])
    expect(errs({ items: [{ id: 'n1', mood: 1 }] })).toEqual(['items[0].mood：沒有這個欄位（可以寫：id、amount、tag、memory）'])
    expect(errs({ items: [{ id: 'n1' }, { id: 'n1' }] })).toEqual(['items[1].id：n1 重複了，一個人只寫一筆'])
    expect(errs({ items: [{ id: 'n1', amount: 1.5 }] })).toEqual(['items[0].amount：要是整數'])
    expect(errs({ items: [{ id: 'n1', memory: '字'.repeat(RELATE_MEMORY_MAX + 1) }] })).toEqual([`items[0].memory：${RELATE_MEMORY_MAX + 1} 字，超過 ${RELATE_MEMORY_MAX} 字`])
    // 有 state：標籤交給效果驗（這一局的封閉清單）
    expect(errs({ items: [{ id: 'n1', tag: 'lover' }] }) ?? []).toEqual([])
    expect((relateCheck(game.k, { items: [{ id: 'n1', tag: 'lover' }] }, { ...base, state: game.state }) as { errors: string[] }).errors.join('')).toMatch(/lover/)
    // 這一局沒有的效果種類：那一欄不收
    const bare = makeGame()
    bare.game.state.actors.n1 = structuredClone(NPC)
    expect((relateCheck(bare.game.k, { items: [{ id: 'n1', amount: 1 }] }, { cast: relateCast(bare.game.state, ['n1']), report: {} }) as { errors: string[] }).errors).toEqual(['items[0].amount：這一局沒有親密度'])
  })
})

// =================================================================================================================================
describe('不變式 1616：新的人（掛點 action.new_person）', () => {
  const setup = (o: Setup = {}) => make({ features: [TOY, NEWBIE], ...o })

  it('判定說會帶出新的人、有功能回答：這一步 done；回答的變更、結果、填表代辦都接在這一次行動的報告上', async () => {
    const { game, fake } = setup({ fake: { byTask: { judge: [judgeWith(true)] } } })
    const r = await game.act({ kind: 'free', text: '找人問路' })
    expect(r.status).toBe('applied')
    expect(r.run.steps.find((s) => s.id === 'person')).toMatchObject({ status: 'done' })
    const rep = r.reports[0]!
    expect(rep.changes).toContainEqual(expect.objectContaining({ op: 'actor.add' }))
    expect(game.state.actors.n9).toMatchObject({ name: '阿九', role: 'npc' })
    expect(rep.narration!.results).toContain('認識了阿九')
    expect(rep.forms).toEqual([{ form: 'toy_read', ref: 'n9' }])
    expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'results')).toContain('認識了阿九')
    // 補細節的表不在鏈上等：請求裡沒有它（toy_read 只能讀：代辦記 form.skip no_slot）
    expect(fake!.requests.map((q) => q.task)).not.toContain('toy_read')
  })

  it('判定沒說、沒有人回答、AI 關著（判定走規則）：略過，照常結算', async () => {
    const a = setup({ fake: true })
    expect((await a.game.act({ kind: 'free', text: '找人問路' })).run.steps.find((s) => s.id === 'person')!.status).toBe('skipped')
    const b = make({ fake: { byTask: { judge: [judgeWith(true)] } } })
    expect((await b.game.act({ kind: 'free', text: '找人問路' })).run.steps.find((s) => s.id === 'person')!.status).toBe('skipped')
    const c = setup()
    const r = await c.game.act({ kind: 'free', text: '找人問路' })
    expect(r.run.steps.find((s) => s.id === 'person')!.status).toBe('skipped')
    expect(c.game.state.actors.n9).toBeUndefined()
  })

  it('AI 關時固定種子可重現：同一個種子兩局的狀態一模一樣', async () => {
    const run = async () => {
      const { game } = make({ features: [TOY, NEWBIE, NPCS] })
      game.state.actors.n1 = structuredClone(NPC)
      await game.act({ kind: 'free', text: '和他聊聊', target: 'n1' })
      await game.act({ kind: 'free', text: '找人問路' })
      return stateHash(game.state)
    }
    expect(await run()).toBe(await run())
  })
})

// =================================================================================================================================
describe('不變式 1617～1619：注入配方（<data>）', () => {
  const RECIPE = [
    { kind: 'actor', count: [1, 1, 4], chars: 200 },
    { kind: 'cast', count: [2, 0, 5], chars: 200 },
    { kind: 'toy_rows', count: [3, 0, 10], chars: 30 },
    { kind: 'nope', count: [1, 0, 1], chars: 10 },
    { kind: 'toy_adult', count: [1, 0, 1], chars: 100 },
  ]
  const recipeGame = (recipe: unknown = RECIPE, o: Setup = {}) => {
    const t = make({ fake: true, promptDefaults: { tasks: { toy_offer: { recipe } } }, ...o })
    t.game.state.actors.n1 = structuredClone(NPC)
    return t
  }
  const inputFor = (game: ReturnType<typeof make>['game'], ctx: Rec = {}) => formTaskInput(game.k.forms.get('toy_offer')!, game.state, ctx, null)
  const dataOf = (game: ReturnType<typeof make>['game'], ctx: Rec = {}, o: { adult?: boolean; promptset?: unknown } = {}) => {
    const p = game.prompts.preview('toy_offer', inputFor(game, ctx), o)
    return p.composed.sections
  }

  it('1617：每一類一個子標籤；筆數照配方的預設、照字數截；沒登記的種類與成人的類別（一般路由）不送', () => {
    const { game } = recipeGame()
    const sections = dataOf(game, { who: ['n1', 'pc'] })
    const data = sections.find(([t]) => t === 'data')![1]
    expect(data).toBe([
      '<actor>\n名字：測試主角\n</actor>',
      '<cast>\nn1：路人甲\n</cast>',
      '<toy_rows>\n甲一\n乙二\n丙三\n</toy_rows>',
    ].join('\n'))
    // 成人路由才送成人的類別
    const adult = dataOf(game, { who: ['n1'] }, { adult: true }).find(([t]) => t === 'data')![1]
    expect(adult).toContain('<toy_adult>\n只在成人路由\n</toy_adult>')
  })

  it('1617：<data> 在任務開頭的 <protagonist>／<actor>／<cast> 之後、其餘的段落之前；真的請求也一樣', async () => {
    const { game, fake } = recipeGame()
    expect(dataOf(game, { cast: true }).map(([t]) => t)).toEqual(['cast', 'data', 'shop', 'fields', 'input'])
    expect(dataOf(game).map(([t]) => t)).toEqual(['data', 'shop', 'fields', 'input'])
    await game.readForm('toy_offer', { who: ['n1'] })
    const user = fake!.requestsFor('toy_offer')[0]!.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
    expect(user.indexOf('<data>')).toBeLessThan(user.indexOf('<shop>'))
    expect(sectionOf(fake!.requestsFor('toy_offer')[0]!, 'data')).toContain('<cast>\nn1：路人甲\n</cast>')
  })

  it('1618：玩家在提示詞組調：筆數夾在下限與上限之間；下限是 0 的關得掉、下限大於 0 的關不掉', () => {
    const { game } = recipeGame()
    const promptset = { format: 'cpp-promptset', name: 'mine', tasks: { toy_offer: { recipe: { toy_rows: { count: 99 }, cast: { off: true }, actor: { off: true, count: 0 } } } } }
    const data = dataOf(game, { who: ['n1'] }, { promptset }).find(([t]) => t === 'data')![1]
    expect(data).toContain('<actor>\n名字：測試主角\n</actor>')
    expect(data).not.toContain('<cast>')
    // 上限 10 筆，但字數 30 先到：一筆兩到三個字加換行
    expect(data).toContain('<toy_rows>\n甲一\n乙二\n丙三\n丁四\n戊五\n己六\n庚七\n辛八\n壬九\n癸十\n</toy_rows>')
    expect(countOf({ kind: 'x', count: [3, 1, 5], chars: 9 }, { count: 0 })).toBe(1)
    expect(countOf({ kind: 'x', count: [3, 1, 5], chars: 9 }, { count: 9 })).toBe(5)
    expect(countOf({ kind: 'x', count: [3, 1, 5], chars: 9 }, { off: true })).toBe(3)
    expect(countOf({ kind: 'x', count: [3, 0, 5], chars: 9 }, { off: true })).toBe(0)
    expect(clipRows(['一二三', '四五', '六'], 6)).toEqual(['一二三', '四五'])
    expect(clipRows(['一二三四五六七'], 6)).toEqual([])
  })

  it('1618：沒有配方、配方的類別都沒資料：請求和沒有配方時逐位元組相同', () => {
    const plain = make({ fake: true })
    plain.game.state.actors.n1 = structuredClone(NPC)
    const empty = recipeGame([{ kind: 'nope', count: [1, 0, 1], chars: 10 }])
    const a = plain.game.prompts.preview('toy_offer', inputFor(plain.game)).request
    const b = empty.game.prompts.preview('toy_offer', inputFor(empty.game)).request
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    expect(a.messages.map((m) => m.content).join('')).not.toContain('<data>')
  })

  it('1618：配方的資料格式：sanitizeRecipe 丟掉壞的那一筆、同一類只留第一筆；sanitizeRecipeTune 只收認得的形狀', () => {
    expect(sanitizeRecipe('x')).toBeUndefined()
    expect(sanitizeRecipe([
      { kind: 'cast', count: [2, 0, 5], chars: 100 }, { kind: 'cast', count: [1, 0, 1], chars: 10 }, { kind: 'Bad', count: [1, 0, 1], chars: 10 },
      { kind: 'a1', count: [5, 0, 2], chars: 10 }, { kind: 'a2', count: [1, 0, 1], chars: 0 }, { kind: 'a3', count: [1, 0, 1.5], chars: 10 },
    ])).toEqual([{ kind: 'cast', count: [2, 0, 5], chars: 100 }])
    expect(sanitizeRecipeTune({ cast: { count: 2, off: true, x: 1 }, Bad: { count: 1 }, here: 'x', a1: { count: -1 } })).toEqual({ cast: { count: 2, off: true } })
  })

  it('1618：嚴格模式下資料的 rows 改了狀態就丟錯（組裝失敗）', () => {
    const { game } = recipeGame([{ kind: 'toy_mutate', count: [1, 0, 1], chars: 10 }])
    expect(() => dataOf(game)).toThrow(/toy_mutate.*直接改了狀態/)
  })

  it('1619：外殼內建 actor、cast、here、continuity；功能先登記了同一個種類就用功能的', () => {
    const { game } = make()
    const d = game.k.prompts.data
    expect(['actor', 'cast', 'continuity'].map((id) => d.get(id)?.owner)).toEqual(['shell', 'shell', 'shell'])
    expect(d.get('here')!.owner).toBe(OWNER)
    // continuity：上一段正文的結尾與之後沒寫成正文的紀錄（最近的在前）
    game.commit(draft([], 'toy.note', { narration: { results: [], text: '上一段的正文。' } }))
    game.commit(draft([], 'toy.after1'))
    game.commit(draft([], 'toy.after2'))
    expect(d.get('continuity')!.rows(game.state, { task: 't', target: 't', who: [], adult: false, scan: '' })).toEqual(['上一段的結尾：上一段的正文。', '之後：toy.after2。', '之後：toy.after1。'])
  })

  it('1619：PromptDataRegistry 的登記：id 不合格、重複、沒有 name 或 rows 都丟錯', () => {
    const reg = new PromptDataRegistry(new Probe())
    reg.define({ id: 'cast', owner: 'a', name: '人', rows: () => [] })
    expect(() => reg.define({ id: 'cast', owner: 'b', name: '人', rows: () => [] })).toThrow(/重複登記：cast（已經由 a 登記）/)
    expect(() => reg.define({ id: 'Cast', owner: 'b', name: '人', rows: () => [] })).toThrow(/id 不合格/)
    expect(() => reg.define({ id: 'c2', owner: 'b', name: '', rows: () => [] })).toThrow(/要有 name/)
    expect(() => reg.define({ id: 'c3', owner: 'b', name: '人' } as never)).toThrow(/要有 rows/)
  })
})

// =================================================================================================================================
describe('不變式 1620：設定的填表開關', () => {
  it('forms 收布林與 0／1、壞值當沒寫；沒寫的當開；舊的 bg_flavor_shop、bg_flavor_roster、bg_npc_news 是同名表的開關（兩邊都開才算開）', () => {
    const s = sanitizeAiSettings({ forms: { a: false, b: 1, c: 0, d: 'no' } })
    expect(s.forms).toEqual({ a: false, b: true, c: false })
    expect(formOn(s, 'a')).toBe(false)
    expect(formOn(s, 'd')).toBe(true)
    expect(sanitizeAiSettings({ forms: 'x' }).forms).toBeUndefined()
    const off = sanitizeAiSettings({ bg_flavor_shop: 0, bg_flavor_roster: 0, bg_npc_news: 0 })
    for (const id of ['flavor_shop', 'flavor_roster', 'npc_news']) expect(formOn(off, id)).toBe(false)
    expect(formOn(off, 'commission_gen')).toBe(true)
    expect(formOn(sanitizeAiSettings({ forms: { npc_news: true }, bg_npc_news: 0 }), 'npc_news')).toBe(false)
  })
})
