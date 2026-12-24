// 白箱 S3 批（dev/work/long-run-2026-12-23.md 第二節）：任務設計師（shell/ai/questDesigner.ts）。
// 玩家會遇到的：AI 回了壞格式、缺欄位；分批寫到一半斷線、按停；之後按「請 AI 再修一次」接著跑；目錄缺欄位。
// 規格：dev/adr/0125 決定第 2～6、8 節；PROMPTS 5 章 quest_designer。目錄與稿的 id 取自正式世界的蜂巢（和 QD-1 的測試同一份）。

import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, buildView, goodReply, inputOf, sectionOf } from '../../src'
import type { AiRequest, WorldContext } from '../../src'
import { editOutline, runFix, runOutline, runRest, startDesign } from '../../src/studio'
import { checkNodes, checkOutline, checkRewards, designerCatalogText, nearestIds, questDesignerSchema } from '../../src/shell/ai/questDesigner'
import type {
  DesignerCatalog, DesignerNode, DesignerNodesInput, DesignerOutline, DesignerOutlineInput, DesignerRewardsInput, DesignerRow, DesignerScene,
  DesignerSettings, DesignerSlot, DesignerSlotReward, QuestDesignerInput,
} from '../../src/shell/ai/questDesigner'
import { makeGame, makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { FIELD_TABLES } from '../../data/schemas'
import REAL from '../../packs/base/pack.json'
import { allFeatures } from '../../src/features'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

type Rec = Record<string, any>
type Check = { ok: true; value: unknown } | { ok: false; errors: string[] }
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const errorsOf = (r: Check): string[] => (r.ok ? [] : r.errors)

const row = (id: string, name: string, note = ''): DesignerRow => ({ id, name, note })
const CATALOG: DesignerCatalog = {
  districts: [row('hive', '蜂巢', '等級 1')],
  blocks: [
    { ...row('b_hive_atrium', '天井市場'), district: 'hive', facilities: [row('F1', '阿蓮雜貨'), row('F7', '牆報板')] },
    { ...row('b_hive_tower4', '四號塔'), district: 'hive', facilities: [row('F2', '何伯的樓長室')] },
  ],
  sites: [{ ...row('st_tower9', '九號塔'), district: 'hive', floors: 6 }],
  npcs: [row('npc_lian', '阿蓮', '蜂巢的中間人'), row('npc_hebo', '何伯', '樓長'), row('npc_haruka', '佐伯遙')],
  people: [{ id: 'npc_lian', name: '阿蓮', text: '說明：蜂巢的中間人' }],
  factions: [row('nora', '野貓'), row('lonestar', '孤星')],
  attrs: [row('body', '體魄'), row('intellect', '智識'), row('charm', '魅力')],
  skills: [row('brawl', '格鬥'), row('investigate', '調查'), row('negotiate', '交涉'), row('seduce', '誘惑'), row('intimidate', '威嚇')],
  enemies: [row('en_nora_pickpocket', '扒手'), row('en_nora_hound', '獵犬')],
  defeats: [],
  items: [row('it_medgel_1', '醫療凝膠'), row('it_coolant_1', '冷卻劑')],
  boardTextMax: 40,
}
const ADULT_CATALOG: DesignerCatalog = { ...CATALOG, defeats: [row('df_arrest_hizakura', '被帶走')] }
const SETTINGS: DesignerSettings = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: ['npc_lian'], tags: [] }
const ADULT_SETTINGS: DesignerSettings = { ...SETTINGS, tags: ['female_partner'] }

const OUTLINE: DesignerOutline = {
  title: '被偷的貨', summary: '阿蓮的一箱貨不見了。', slug: 'stolen_crate',
  start: { kind: 'npc', npc: 'npc_lian', block: '', facility: '', district: '', text: '' },
  beats: [
    { key: 'ask', title: '問問看', kind: 'check', at: { where: 'block', id: 'b_hive_atrium', facility: 'F1', floor: 0 }, who: ['npc_lian'], after: [], gist: '在雜貨店問出是誰拿的' },
    { key: 'deal', title: '談條件', kind: 'choice', at: { where: 'site', id: 'st_tower9', facility: '', floor: 2 }, who: [], after: ['ask'], gist: '找到扒手，談或打' },
    { key: 'back', title: '交貨', kind: 'story', at: { where: 'npc', id: 'npc_lian', facility: '', floor: 0 }, who: ['npc_lian'], after: ['deal'], gist: '把貨交回去' },
  ],
  endings: [{ key: 'done', title: '貨回來了', summary: '', failed: false }, { key: 'lost', title: '貨沒了', summary: '', failed: true }],
}
const NO_CHECK = { attr: '', skill: '', dc: 0 }
const NO_FIGHT = { foes: [], defeat: '' }
const NODES: DesignerNode[] = [
  { key: 'ask', text: '你在雜貨店門口問了一圈。', check: { attr: 'intellect', skill: 'investigate', dc: 13 }, fight: NO_FIGHT, options: [], success: '有人看到扒手往九號塔去了。', fail: '', ends: '', fail_ends: '' },
  {
    key: 'deal', text: '扒手縮在樓梯間。', check: NO_CHECK, fight: NO_FIGHT, success: '', fail: '', ends: '', fail_ends: '',
    options: [
      { label: '好好談', text: '', check: { attr: 'charm', skill: 'negotiate', dc: 13 }, fight: NO_FIGHT, success: '他把箱子推給你。', fail: '他跑了。', ends: '', fail_ends: 'lost' },
      { label: '動手', text: '', check: NO_CHECK, fight: { foes: [{ en: 'en_nora_pickpocket', n: 2 }], defeat: '' }, success: '箱子到手。', fail: '', ends: '', fail_ends: '' },
    ],
  },
  { key: 'back', text: '阿蓮打開箱子點了點。', check: NO_CHECK, fight: NO_FIGHT, options: [], success: '她點頭。', fail: '', ends: 'done', fail_ends: '' },
]
const NO_SCENE: DesignerScene = { when: '', nature: 'mutual', role: 'none', partner: '', partner_gender: '' }
/** 成人路由的稿：每個任務點與選項都多一個 scene（沒有場景是 when 空字串）。 */
const withScenes = (nodes: DesignerNode[]): DesignerNode[] => nodes.map((n) => ({ ...json(n), scene: NO_SCENE, options: n.options.map((o) => ({ ...json(o), scene: NO_SCENE })) }))
const SLOTS: DesignerSlot[] = ['end:done', 'end:lost', 'beat:ask', 'beat:deal:1', 'beat:deal:2', 'beat:back'].map((slot) => ({ slot, label: slot }))
const REWARDS: DesignerSlotReward[] = [
  { slot: 'end:done', xp: 20, effects: [{ kind: 'cash', who: '', amount: 120, item: '', qty: 0 }, { kind: 'affinity', who: 'npc_lian', amount: 3, item: '', qty: 0 }] },
  { slot: 'beat:deal:2', xp: 5, effects: [{ kind: 'item', who: '', amount: 0, item: 'it_medgel_1', qty: 1 }, { kind: 'favor', who: 'nora', amount: -1, item: '', qty: 0 }] },
  { slot: 'beat:ask', xp: 0, effects: [{ kind: 'time', who: '', amount: 1, item: '', qty: 0 }] },
]

const outlineIn = (o: Partial<DesignerOutlineInput> = {}): DesignerOutlineInput => ({ stage: 'outline', settings: SETTINGS, catalog: CATALOG, ...o })
const nodesIn = (o: Partial<DesignerNodesInput> = {}): DesignerNodesInput => ({ stage: 'nodes', settings: SETTINGS, catalog: CATALOG, outline: OUTLINE, keys: ['ask', 'deal', 'back'], ...o })
const rewardsIn = (o: Partial<DesignerRewardsInput> = {}): DesignerRewardsInput => ({ stage: 'rewards', settings: SETTINGS, catalog: CATALOG, outline: OUTLINE, nodes: NODES, slots: SLOTS, ...o })
const adultNodesIn = (o: Partial<DesignerNodesInput> = {}): DesignerNodesInput => nodesIn({ settings: ADULT_SETTINGS, catalog: ADULT_CATALOG, ...o })
// ---- 對合格的稿一處一處弄壞 ----

/** 一份 JSON 裡每一個鍵與陣列元素的位置（不含最外層）。 */
function pathsOf(v: unknown, at: Array<string | number> = []): Array<Array<string | number>> {
  if (Array.isArray(v)) return v.flatMap((x, i) => [[...at, i], ...pathsOf(x, [...at, i])])
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => [[...at, k], ...pathsOf(x, [...at, k])])
  return []
}
const getAt = (v: any, p: Array<string | number>): any => p.reduce((o, k) => o[k], v)
/** 在 p 那裡做一件事，回新的一份。 */
function patched(v: unknown, p: Array<string | number>, f: (parent: any, key: string | number) => void): unknown {
  const c = json(v) as any
  f(getAt(c, p.slice(0, -1)), p.at(-1)!)
  return c
}
/** 和原本型別不一樣的幾個值。 */
const wrongFor = (v: unknown): unknown[] => [null, 1.5, 'x y', true, [], {}, [null], '9'].filter((x) => {
  if (Array.isArray(v)) return !Array.isArray(x)
  if (v !== null && typeof v === 'object') return x === null || typeof x !== 'object' || Array.isArray(x)
  if (typeof v === 'number') return typeof x !== 'number' || !Number.isInteger(x)
  return typeof x !== typeof v
})
const oneLine = (errs: string[]): void => {
  expect(errs.length).toBeGreaterThan(0)
  for (const e of errs) {
    expect(e.trim()).not.toBe('')
    expect(e).not.toMatch(/[\r\n]/)
  }
}

const FULL_NODES = (): { nodes: DesignerNode[] } => {
  const nodes = withScenes(NODES)
  nodes[0]!.scene = { when: 'success', nature: 'mutual', role: 'none', partner: 'npc_lian', partner_gender: '' } as DesignerScene
  nodes[1]!.options[1]!.fight = { foes: [{ en: 'en_nora_pickpocket', n: 2 }], defeat: 'df_arrest_hizakura' }
  return { nodes }
}
const CASES: Array<[string, unknown, (raw: unknown) => Check]> = [
  ['大綱', OUTLINE, (raw) => checkOutline(raw, outlineIn()) as Check],
  ['任務點', { nodes: NODES }, (raw) => checkNodes(raw, nodesIn()) as Check],
  ['任務點（成人路由）', FULL_NODES(), (raw) => checkNodes(raw, adultNodesIn()) as Check],
  ['報酬', { slots: REWARDS }, (raw) => checkRewards(raw, rewardsIn()) as Check],
]

describe('不變式 4433：AI 交的稿少任何一個欄位、任何一欄型別不對，都算驗證不過，不丟例外（dev/adr/0125 決定第 5 節第 1 點）', () => {
  for (const [name, good, check] of CASES) {
    it(`${name}：前提：沒弄壞的稿合格`, () => {
      expect(errorsOf(check(json(good)))).toEqual([])
    })

    it(`${name}：每一個欄位拿掉一次，都點名「少了這個欄位」；多一個欄位也是錯`, () => {
      for (const p of pathsOf(good)) {
        const parent = getAt(good, p.slice(0, -1))
        if (Array.isArray(parent)) continue
        const key = String(p.at(-1))
        const errs = errorsOf(check(patched(good, p, (o, k) => { delete o[k] })))
        oneLine(errs)
        expect(errs.some((e) => e.includes(key) && e.includes('少了這個欄位')), p.join('.')).toBe(true)
        oneLine(errorsOf(check(patched(good, p, (o) => { o.extra_field = 1 }))))
      }
    })

    it(`${name}：每一處換成別的型別（null、數字、字串、真假、陣列、物件），都是錯，錯誤一條一句`, () => {
      for (const p of pathsOf(good)) {
        for (const w of wrongFor(getAt(good, p))) {
          const errs = errorsOf(check(patched(good, p, (o, k) => { o[k] = w })))
          expect(errs.length, `${p.join('.')} ← ${JSON.stringify(w)}`).toBeGreaterThan(0)
          oneLine(errs)
        }
      }
    })

    it(`${name}：整份不是物件（null、陣列、一句話、數字）：說清楚要什麼`, () => {
      for (const w of [null, undefined, [], '好的，以下是任務', 3]) expect(errorsOf(check(w)).join('')).toContain('要是一個物件')
    })
  }
})

describe('dev/adr/0125 決定第 5 節第 1 點：引用、空值與種類的規則，每一種錯點得出位置', () => {
  const outline = (patch: (o: Rec) => void, input: Partial<DesignerOutlineInput> = {}): string => {
    const o = json(OUTLINE) as Rec
    patch(o)
    return errorsOf(checkOutline(o, outlineIn(input)) as Check).join('\n')
  }
  const nodes = (patch: (n: Rec[]) => void, input: DesignerNodesInput = nodesIn(), base: DesignerNode[] = NODES): string => {
    const n = json(base) as Rec[]
    patch(n)
    return errorsOf(checkNodes({ nodes: n }, input) as Check).join('\n')
  }
  const rewards = (effect: Rec): string =>
    errorsOf(checkRewards({ slots: [{ slot: 'end:done', xp: 0, effects: [{ kind: 'cash', who: '', amount: 1, item: '', qty: 0, ...effect }] }] }, rewardsIn()) as Check).join('\n')

  it('大綱：設施沒寫街區、樓層負的、地點沒填 id、結局的 key 不合格、街區查不到', () => {
    expect(outline((o) => { o.start.facility = 'F1' })).toContain('寫了設施就要寫街區')
    expect(outline((o) => { o.beats[1].at.floor = -1 })).toContain('要是 0 以上的整數')
    expect(outline((o) => { o.beats[0].at = { where: 'block', id: '', facility: '', floor: 0 } })).toContain('where 是 block 時要填街區')
    expect(outline((o) => { o.beats[2].at.id = '' })).toContain('where 是 npc 時要填人')
    expect(outline((o) => { o.beats[1].at.id = '' })).toContain('where 是 site 時要填要地')
    expect(outline((o) => { o.endings[0].key = 'Good End' })).toContain('只能用小寫英文、數字、底線（拿到 Good End）')
    // 街區查不到：設施跟著查不到，只報街區那一條
    const e = outline((o) => { o.start = { kind: 'block', npc: '', block: 'b_nowhere', facility: 'F1', district: '', text: '' } })
    expect(e).toContain('查不到街區 b_nowhere')
    expect(e).not.toContain('設施')
  })

  it('大綱：先後指到不存在的點、任務點重複、兩圈各自點名；太長的 id 截短', () => {
    expect(outline((o) => { o.beats[1].after = ['zzz'] })).toContain('指到不存在的任務點 zzz；可以用：')
    const loops = outline((o) => {
      const b = (key: string, after: string[]) => ({ ...json(OUTLINE.beats[2]!), key, after })
      o.beats = [b('s', []), b('a', ['b', 'b']), b('b', ['a', 's']), b('c', ['d']), b('d', ['e']), b('e', ['c', 'a'])]
    })
    expect(loops).toContain('任務點 a、b 的 after 繞成一圈')
    expect(loops).toContain('任務點 c、d、e 的 after 繞成一圈')
    expect(outline((o) => { o.start.npc = `npc_${'x'.repeat(80)}` })).toMatch(/查不到人 npc_x{36}…；/)
  })

  it('任務點：檢定與戰鬥只填一半、敵人空白、戰鬥只寫了戰敗事件', () => {
    const c = (v: Rec) => nodes((n) => { n[0]!.check = { attr: 'intellect', skill: 'investigate', dc: 13, ...v } })
    expect(c({ attr: '' })).toContain('有檢定時要填屬性')
    expect(c({ skill: '' })).toContain('有檢定時要填基本功')
    expect(c({ dc: 0 })).toContain('要是 1 以上的整數（拿到 0）')
    const f = (v: Rec) => nodes((n) => { n[1]!.options[1].fight = v })
    expect(f({ foes: [{ en: '', n: 1 }], defeat: '' })).toContain('要填敵人')
    expect(f({ foes: [{ en: 'en_nora_hound', n: 0 }], defeat: '' })).toContain('要是 1 以上的整數')
    expect(nodes((n) => { n[1]!.options[1].fight = { foes: [], defeat: 'df_arrest_hizakura' } }, adultNodesIn(), withScenes(NODES))).toContain('有戰鬥時要填敵人')
  })

  it('任務點：每一種點帶了別種的動作都擋；沒有檢定卻寫了失敗、同一點交兩次、不在這一批', () => {
    const check = { attr: 'intellect', skill: 'investigate', dc: 13 }, fight = { foes: [{ en: 'en_nora_hound', n: 1 }], defeat: '' }
    expect(nodes((n) => { n[2]!.check = check })).toContain('story 的任務點不帶檢定')
    expect(nodes((n) => { n[2]!.fight = fight })).toContain('story 的任務點不帶戰鬥')
    expect(nodes((n) => { n[0]!.fight = fight })).toContain('check 的任務點不帶戰鬥')
    expect(nodes((n) => { n[1]!.check = check })).toContain('choice 的任務點本身不帶檢定')
    expect(nodes((n) => { n[1]!.fight = fight })).toContain('choice 的任務點本身不帶戰鬥')
    const combat = json(OUTLINE)
    combat.beats[0]!.kind = 'combat'
    expect(nodes(() => {}, nodesIn({ outline: combat }))).toMatch(/combat 的任務點要有戰鬥[\s\S]*combat 的任務點不帶檢定/)
    expect(nodes((n) => { n[1]!.options[1].fight = NO_FIGHT; n[1]!.options[1].fail = '跑了'; n[1]!.options[1].fail_ends = 'lost' })).toMatch(/fail 要寫空字串[\s\S]*fail_ends 要寫空字串/)
    expect(nodes((n) => { n.push(json(n[0]!)) })).toContain('這一批裡重複了')
    expect(nodes((n) => { n[0]!.key = 'other' })).toMatch(/other 不在這一批[\s\S]*少了任務點 ask/)
    expect(errorsOf(checkNodes({ nodes: NODES }, nodesIn({ keys: undefined as never })) as Check).join('\n')).toContain('這一批是 空的')
  })

  it('任務點：結局指錯時列得出可以用的；大綱沒有結局、缺標題時不丟錯', () => {
    expect(nodes((n) => { n[2]!.ends = 'dome' })).toContain('指到不存在的結局 dome；可以用：done')
    const bare = { ...json(OUTLINE), endings: [] }
    expect(nodes(() => {}, nodesIn({ outline: bare }))).toMatch(/指到不存在的結局 lost。/)
    const noTitle = { ...json(OUTLINE), endings: OUTLINE.endings.map((e) => ({ key: e.key })) } as never
    expect(nodes(() => {}, nodesIn({ outline: noTitle }))).toBe('')
  })

  it('報酬：每一種效果該填的沒填、不該填的填了；不看數字大小', () => {
    expect(rewards({ kind: 'item', qty: 1, amount: 0 })).toContain('item 要填候選物品的 id')
    expect(rewards({ kind: 'item', item: 'it_medgel_1', qty: 0, amount: 0 })).toContain('qty 要是不為 0')
    expect(rewards({ kind: 'favor' })).toContain('favor 要填勢力的 id')
    expect(rewards({ kind: 'affinity' })).toContain('affinity 要填人的 id')
    expect(rewards({ kind: 'favor', who: 'norra' })).toContain('查不到勢力 norra；可以用：nora（野貓）')
    expect(rewards({ who: 'npc_lian' })).toContain('cash 不填對象')
    expect(rewards({ kind: 'time', amount: 0 })).toContain('要是大於 0 的整數')
    expect(rewards({ amount: 999_999_999 })).toBe('')
    expect(errorsOf(checkRewards({ slots: [{ slot: 'end:none', xp: 0, effects: [] }] }, rewardsIn({ slots: [] })) as Check)).toEqual(['結果格 end:none 的 slot：<slots> 沒有這一格 end:none。'])
  })
})

describe('dev/adr/0125 決定第 4 節：目錄缺欄位、輸入壞掉時照樣組得出請求、不丟錯', () => {
  it('nearestIds：空字串、空的名單、名字缺了、完全相同排最前', () => {
    const rows = [row('ab', '甲'), { id: 'abc' } as DesignerRow, row('', '')]
    expect(nearestIds('', rows).map((r) => r.id)).toEqual(['', 'ab', 'abc'])
    expect(nearestIds('ABC', rows, 1).map((r) => r.id)).toEqual(['abc'])
    expect(nearestIds('甲', rows, 1).map((r) => r.id)).toEqual(['ab'])
    expect(nearestIds('x', [])).toEqual([])
    expect(nearestIds('x', rows, -2)).toEqual([])
  })

  it('目錄的字：整份不是物件、有的組不是陣列、只有 id：組名都在，沒有的寫「（沒有）」，不出現 undefined', () => {
    for (const stage of ['outline', 'nodes', 'rewards'] as const) {
      for (const c of [null, 'x', {}, { npcs: 'x', blocks: [null, { id: 'b1', district: 'd1' }], sites: [{ id: 's1', district: 'd1', floors: 2, note: '等級 1' }], attrs: [{ id: 'body' }] }]) {
        const t = designerCatalogText(c as never, stage, true)
        expect(t, stage).toContain('（沒有）')
        expect(t).not.toContain('undefined')
      }
    }
    const t = designerCatalogText({ blocks: [{ id: 'b1', name: '', note: '夜市', district: 'd1', facilities: [{ id: 'F1' }] }], sites: [{ id: 's1', name: '', note: '等級 1', district: 'd1', floors: 2 }] } as never, 'outline', false)
    expect(t).toContain('b1（d1；夜市）：F1')
    expect(t).toContain('s1（d1，2 層；等級 1）')
  })

  it('請求：線的種類不認得、沒選區、標籤不認得、點名的人缺名字或描述，照原樣寫', () => {
    const { game } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
    const ask = (settings: unknown, catalog: unknown, extra: Rec = {}) => game.prompts.preview('quest_designer', { stage: 'outline', settings, catalog, ...extra } as unknown as QuestDesignerInput).request
    const a = ask({ prefix: 'zz', tags: ['tg_mine', 'female_partner'] }, { ...ADULT_CATALOG, people: [{ id: 'npc_x', name: '', text: '' }] })
    expect(sectionOf(a, 'settings')).toContain('zz（zz）')
    expect(sectionOf(a, 'settings')).toContain('（沒有選）')
    expect(sectionOf(a, 'settings')).toContain('tg_mine、female_partner（')
    expect(sectionOf(a, 'people')).toBe('npc_x')
    const b = ask({ ...SETTINGS, districts: ['hive', 'd_gone'] }, { ...CATALOG, people: undefined })
    expect(sectionOf(b, 'settings')).toContain('hive（蜂巢）、d_gone')
    expect(sectionOf(b, 'people')).toBe('（沒有點名的人）')
    expect(sectionOf(ask(SETTINGS, CATALOG, { stage: 'nodes', outline: OUTLINE }), 'batch') ?? '').toBe('')
  })

  it('stage 不認得：驗證說清楚，不丟錯；schema 回大綱那一份', () => {
    const { game } = makeGame({})
    const def = game.tasks.get('quest_designer') as unknown as { check: (raw: unknown, input: unknown) => Check }
    for (const input of [{ stage: 'nope' }, {}, null]) expect(errorsOf(def.check({}, input)).join('')).toContain('stage 要是 outline、nodes、rewards')
    expect(questDesignerSchema(null as never).name).toBe('submit_quest_outline')
  })
})

// ---- 編排：斷線、按停、再續（真的世界，假的服務商） ----

const CTX = { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, REAL], packs: [makePack('player', {}, { id: 'mine' })] } as unknown as WorldContext
const VIEW = buildView(CTX)
const TASK = 'quest_designer'
const stageOf = (r: AiRequest): string => String(inputOf<Rec>(r).stage)
const keysOf = (r: AiRequest): string[] => inputOf<Rec>(r).keys as string[]
const gameWith = (script: Array<unknown> = []) => {
  const fake = new FakeProvider({ byTask: { [TASK]: script as never } })
  return { fake, game: makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game }
}
const seven = (): DesignerOutline => ({ ...json(OUTLINE), beats: Array.from({ length: 7 }, (_, i) => ({ ...json(OUTLINE.beats[2]!), key: `b${i}`, after: i === 0 ? [] : [`b${i - 1}`] })) })
const DOWN = { error: { kind: 'network', message: '連不上服務。ECONNRESET' } }

describe('dev/adr/0125 決定第 5、6 節：回了壞格式、斷線、按停之後，稿不會壞、按「再修一次」接得下去', () => {
  it('大綱三次都不是 JSON：這一階段失敗、有話可看；再按一次修好就接著跑完整條', async () => {
    const { fake, game } = gameWith([{ text: '好的，我先想想' }, { text: '{"title":' }, { json: [] }])
    const d1 = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d1.status).toEqual({ outline: 'failed', nodes: 'todo', rewards: 'todo' })
    expect(d1.outline).toBeNull()
    oneLine(d1.errors.outline)
    const d2 = await runFix(game, CTX, 'mine', d1)
    expect(d2.status.outline).toBe('done')
    expect(d2.outcome).toBe('done')
    const d3 = await runRest(game, CTX, 'mine', d2)
    expect(d3.quest).not.toBeNull()
    expect(d3.records).toHaveLength(fake.requestsFor(TASK).length)
  })

  it('任務點分兩批，第二批斷線：任務點記失敗、不留半套、大綱還在；再修一次兩批都重跑並跑完', async () => {
    const { fake, game } = gameWith([(r: AiRequest) => goodReply(r), DOWN, DOWN, DOWN, DOWN, DOWN, DOWN])
    const d1 = await runRest(game, CTX, 'mine', editOutline(startDesign(VIEW, SETTINGS), seven()))
    expect(d1.status).toEqual({ outline: 'done', nodes: 'failed', rewards: 'todo' })
    expect(d1.nodes).toBeNull()
    expect(d1.quest).toBeNull()
    expect(d1.outline!.beats).toHaveLength(7)
    oneLine(d1.errors.nodes)
    expect(d1.errors.nodes.join('')).not.toContain('ECONNRESET')
    expect(fake.requestsFor(TASK).length).toBeGreaterThan(1)
    const g2 = gameWith()
    const d2 = await runFix(g2.game, CTX, 'mine', d1)
    expect(d2.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'done' })
    expect(g2.fake.requestsFor(TASK).filter((r) => stageOf(r) === 'nodes').map(keysOf)).toEqual([['b0', 'b1', 'b2', 'b3'], ['b4', 'b5', 'b6']])
    expect(d2.nodes).toHaveLength(7)
    expect(d2.quest).not.toBeNull()
  })

  it('任務點寫好、報酬還在等的時候按停：任務點留著、報酬還沒跑、沒有組好的；再按一次只跑報酬', async () => {
    const ac = new AbortController()
    const { game } = gameWith([(r: AiRequest) => goodReply(r), { hang: true }])
    const p = runRest(game, CTX, 'mine', editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE)), { signal: ac.signal, onProgress: (x: Rec) => { if (x.stage === 'rewards') setTimeout(() => ac.abort(), 5) } })
    const d1 = await p
    expect(d1.outcome).toBe('cancelled')
    expect(d1.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'todo' })
    expect(d1.nodes).toHaveLength(3)
    expect(d1.quest).toBeNull()
    const g2 = gameWith()
    const d2 = await runFix(g2.game, CTX, 'mine', d1)
    expect(g2.fake.requestsFor(TASK).map(stageOf)[0]).toBe('rewards')
    expect(g2.fake.requestsFor(TASK).some((r) => stageOf(r) === 'nodes')).toBe(false)
    expect(d2.quest).not.toBeNull()
  })

  it('報酬那一步 AI 關著：outcome 是 unavailable，任務點留著、不丟錯', async () => {
    const d0 = editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))
    const on = gameWith()
    const done = await runRest(on.game, CTX, 'mine', d0)
    const off = makeGame({ promptDefaults: PROMPT_DEFAULTS }).game
    const d = await runFix(off, CTX, 'mine', { ...done, rewards: null, status: { ...done.status, rewards: 'todo' } })
    expect(d.outcome).toBe('unavailable')
    expect(d.nodes).toEqual(done.nodes)
    expect(d.status.nodes).toBe('done')
  })
})
