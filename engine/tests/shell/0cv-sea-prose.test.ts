// 0cv（dev/work/0cv-sea-prose.md；dev/adr/0098；待修 0cv，測試 session S10）：內海的寫正文請求要說「這是網內」，帶網內的地點與流竄 AI 的設定。不變式 2916。
// 1. 掛點 ai.net（核心）：功能回答主角所在的網內地點（潛入 10、網內的區 20、深海的海域 30、群落 40）與 who 裡網內的存在（流竄 AI）；
//    寫正文的報告多 net：where（外到內，一行「名字：是什麼」）、beings（自稱與設定：牠是什麼、軸、傾向、已經揭開的牠的事）。
// 2. 渡口的搭話（colony.talk）：對象（觸發點 colony_ai 的 rogue）經 relate.cast 進 report.people、不在 <bystanders>；net.beings 有牠。
// 3. 場景層的地點：有地點帶 ref 時只用那幾筆（現實的區與街區是身體躺著的地方，不送）；注入資料的 here 寫「在網內：」。
// 4. system 一直講 <report> 的 net 是什麼（NET_RULE）；沒有人回答 ai.net 時報告沒有 net、請求和以前一樣。
// 5. O1（0cw 的重驗）：開場白模式 opening 的寫法要求結尾主角還在屋裡、門還沒開、門外的事最多是跡象。
// 6. 提示詞預設資料 0.3.14。
// 組 1：正式包（渡口、深海）。組 2：測試自帶的最小資料（沒有人回答）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Feature, GameState, ReportDraft } from '../../src'
import { Game, gridPeople } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { COLONY_EXT, colonyFeature, startDraft } from '../../src/features/colony'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { BEING_LINE } from '../../src/features/lure/net'
import { WALL_WHAT } from '../../src/features/colony/net'
import type { AiRequest } from '../../src/shell/ai/provider'
import { FakeProvider, inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { NARRATE_MODES, NARRATE_PROMPT, NET_RULE } from '../../src/shell/ai/freeAction'
import { netFrameOf } from '../../src/shell/ai/net'
import { sceneHere } from '../../src/shell/ai/scene'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeGame } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>
type Net = { where?: string[]; beings?: Array<{ name: string; about: string[] }> }
type ReqReport = { action?: string; people?: Array<{ id: string; name: string }>; net?: Net }

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

const flagDraft = (g: Game, key: string): ReportDraft => ({
  kind: 'system', action: 'test.flag', location: JSON.parse(JSON.stringify(g.state.location)) as GameState['location'], party: [], timeline: [],
  changes: [{ op: 'flag', key, value: true }], outcome: { result: 'ok', summary: '（繞過）旗標。' },
})

/** 正式包的一局（假的服務商、預設的提示詞組、AI 開著）：建角、出門、清掉開局的事件，立過牆的旗標（遊戲裡走不到牆，同測試 session 的繞過）。 */
function formalGame(seed: number): { g: Game; fake: FakeProvider } {
  const fake = new FakeProvider()
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  leaveHome(g)
  clearEvents(g)
  g.commit(flagDraft(g, 'story:wall_crossed'), { turn: false })
  return { g, fake }
}

/** 開渡口（同 0cu：launch colony { from: 'wall' }，origin 是沉船帶過牆），清掉進渡口彈出的事件。 */
function toFerry(g: Game): void {
  const rs = g.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
  expect(rs[0]!.action).toBe('colony.enter')
  clearEvents(g)
}

/** 走到第一位流竄 AI 旁邊（相鄰一格），回傳牠（站在格子上的人）。 */
function besideFirstAi(g: Game): { id: string; name: string; ref: string } {
  const p = gridPeople(g.k, g.state).find((x) => x.role === 'rogue')
  expect(p, '渡口要有站著的流竄 AI').toBeDefined()
  if (!p!.near) {
    const [x, y] = p!.at
    const tries: Array<[number, number]> = [[x, y + 1], [x + 1, y], [x - 1, y], [x, y - 1], [x + 1, y + 1], [x - 1, y + 1], [x + 1, y - 1], [x - 1, y - 1]]
    const ok = tries.some((c) => g.gridMove(c).status === 'applied')
    expect(ok, '走得到牠旁邊').toBe(true)
    clearEvents(g)
  }
  return { id: p!.id, name: p!.name, ref: p!.ref! }
}

/** 搭話，走玩家的路（commitNarrated），回傳這一份的寫正文請求。 */
async function talk(g: Game, fake: FakeProvider): Promise<{ ai: { id: string; name: string }; req: AiRequest }> {
  const ai = besideFirstAi(g)
  const d = colonyFeature.useHere(g.k, g.state, 'colony.talk', ai.ref)
  fake.requests.length = 0
  const r = await g.commitNarrated(d, { mode: 'new' })
  expect(r.status, r.reason).toBe('applied')
  await g.textIdle()
  const req = fake.requestsFor('narrate').filter((q) => inputOf<{ report?: ReqReport }>(q).report?.action === 'colony.talk')
  expect(req).toHaveLength(1)
  return { ai, req: req[0]! }
}

/** 請求裡場景層的地點塊（<place …>）的種類與名字。 */
const placesOf = (req: AiRequest): Array<{ kind: string; name: string }> => {
  const user = req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  return [...user.matchAll(/<place id="[^"]*" kind="([^"]*)" name="([^"]*)">/g)].map((m) => ({ kind: m[1]!, name: m[2]! }))
}

describe('0cv 正式包：渡口的搭話', () => {
  it('report.net.where 有渡口（網內的淺灘那一句）；system 講 net 是什麼', async () => {
    const { g, fake } = formalGame(5)
    toFerry(g)
    const { req } = await talk(g, fake)
    const report = inputOf<{ report: ReqReport }>(req).report
    expect(report.net?.where).toContain(`渡口：${WALL_WHAT}`)
    expect(req.system).toContain(NET_RULE)
    // 報告是在 <report> 那一段送的（不只是 <input>）
    expect(sectionOf(req, 'report')).toContain(WALL_WHAT)
  })

  it('搭話的流竄 AI 在 people、不在 <bystanders>；net.beings 有牠：第一行說牠是網內的存在，接著軸與傾向', async () => {
    const { g, fake } = formalGame(5)
    toFerry(g)
    const { ai, req } = await talk(g, fake)
    const report = inputOf<{ report: ReqReport }>(req).report
    expect(report.people).toContainEqual({ id: ai.id, name: ai.name })
    expect(sectionOf(req, 'bystanders') ?? '').not.toContain(ai.name)
    const being = report.net?.beings?.find((b) => b.name === ai.name)
    expect(being, `net.beings 有 ${ai.name}`).toBeDefined()
    expect(being!.about[0]).toBe(BEING_LINE)
    expect(being!.about.some((x) => x.startsWith('軸：'))).toBe(true)
    // 沒揭開的牠的事不寫（這一局沒有問過牠是誰）
    expect(being!.about.some((x) => /^(原名|想要|交情|住處)：/.test(x))).toBe(false)
  })

  it('身邊看得到的另外幾位流竄 AI 也在 net.beings（自稱只當名字用）', async () => {
    const { g, fake } = formalGame(5)
    toFerry(g)
    const { req } = await talk(g, fake)
    const seen = gridPeople(g.k, g.state).filter((p) => p.role === 'rogue' && p.seen).map((p) => p.name)
    const names = (inputOf<{ report: ReqReport }>(req).report.net?.beings ?? []).map((b) => b.name)
    for (const n of seen) expect(names).toContain(n)
  })

  it('場景層的地點不送現實的區與街區（身體在的地方）；注入資料的 here 是「在網內：渡口」', async () => {
    const { g, fake } = formalGame(5)
    toFerry(g)
    const { req } = await talk(g, fake)
    expect(placesOf(req).filter((p) => p.kind === 'district' || p.kind === 'block' || p.kind === 'site')).toEqual([])
    const user = req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
    expect(user).toContain('在網內：渡口')
    expect(user).not.toMatch(/\n在：/)
    // 場景的 here：渡口的 net_site 的 setup.region（深海）
    expect(sceneHere(g.k, g.state).map((h) => [h.def.kind, h.ids])).toEqual([['net_region', ['deep']]])
  })

  it('走進渡口的那一份（colony.enter，套過草稿才在渡口）：照結束時的狀態，where 有渡口', () => {
    const { g } = formalGame(5)
    const d = startDraft(g.k, g.state, { from: 'wall' } as never, { by: 'wreck', ref: 'wall' })
    expect(d.action).toBe('colony.enter')
    expect(netFrameOf(g.k, g.state).places).toEqual([])
    const net = narrateInputOf(g.k, g.state, d, 'new').report.net as Net
    expect(net.where).toContain(`渡口：${WALL_WHAT}`)
  })

  it('離開渡口的那一份（套過草稿就不在渡口了，例：從入口潛進深海）：照開始時的狀態，where 還是渡口', () => {
    const { g } = formalGame(5)
    toFerry(g)
    const d: ReportDraft = {
      kind: 'netrun', action: 'colony.probe_leave', location: { ...g.state.location }, party: [], timeline: [{ layer: 'net', text: '你們從渡口的入口潛進深海。' }],
      changes: [{ op: 'ext', key: COLONY_EXT, value: null }], outcome: { result: 'ok', summary: '你們從渡口的入口潛進深海。' },
    }
    const net = narrateInputOf(g.k, g.state, d, 'new').report.net as Net
    expect(net.where).toContain(`渡口：${WALL_WHAT}`)
  })

  it('不在網內時 ai.net 沒有地點，報告沒有 net', () => {
    const { g } = formalGame(5)
    expect(netFrameOf(g.k, g.state).places).toEqual([])
    const d: ReportDraft = { kind: 'system', action: 'test.look', location: { ...g.state.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '看看。' } }
    expect(narrateInputOf(g.k, g.state, d, 'new').report).not.toHaveProperty('net')
  })
})

/** 主角沒有甲板（正式包的蜂巢出身不給）：照測試 session 的繞過，把入門甲板直接放進腦部（深海那一層是 netrun，要隊上有人有甲板）。 */
function giveDeck(g: Game): void {
  const pc = g.state.pc!
  const raw = (g.state.actors[pc]!.ext.cyber ?? {}) as { pieces?: unknown[] }
  const piece = { uid: 'cd_sea', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', parts: { chip: ['part_standard_chip_100', 'part_standard_chip_100'], software: 'part_balanced_alloc_100', power: 'part_standard_battery_100' }, state: 'new', sink: 5, at: 480 }
  g.commit({
    kind: 'system', action: 'test.deck', location: JSON.parse(JSON.stringify(g.state.location)) as GameState['location'], party: [], timeline: [],
    changes: [{ op: 'actor.ext', id: pc, key: 'cyber', value: { ...raw, pieces: [...(raw.pieces ?? []), piece] } } as never], outcome: { result: 'ok', summary: '（繞過）甲板。' },
  }, { turn: false })
  expect(g.k.stats.stat(g.state, pc, 'deck_grade')).toBeGreaterThan(0)
}

describe('0cv 正式包：深海', () => {
  it('過牆直接進深海（沒有渡口的寫法 launch deep { from: wall }）：where 外到內是網內的區（深海）、這一片海域；場景的 here 只有 net_region', () => {
    const { g } = formalGame(7)
    giveDeck(g)
    g.launch('deep', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    clearEvents(g)
    const f = netFrameOf(g.k, g.state)
    const ranks = f.places.map((p) => p.rank)
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
    const sea = f.places.find((p) => p.rank === 30)
    expect(sea, '深海的海域').toBeDefined()
    expect(sea!.what).toContain('牆外深海的一片海域')
    expect(f.places.some((p) => p.rank === 20 && p.ref?.kind === 'net_region')).toBe(true)
    expect(sceneHere(g.k, g.state).map((h) => h.def.kind)).toEqual(['net_region'])
    const d: ReportDraft = { kind: 'netrun', action: 'deep.look', location: { ...g.state.location }, party: [], timeline: [{ layer: 'net', text: '你看了看四周。' }], changes: [], outcome: { result: 'ok', summary: '你看了看四周。' } }
    const net = narrateInputOf(g.k, g.state, d, 'new').report.net as Net
    expect(net.where!.some((x) => x.startsWith(`${sea!.name}：`))).toBe(true)
  })
})

describe('0cv 提示詞', () => {
  it('寫正文的宣告有 net 這一段（一直都在），預設資料的 narrate 也有同一句', () => {
    const extra = NARRATE_PROMPT.sections.find((s) => (s as { id?: string }).id === 'net') as { text?: string } | undefined
    expect(extra?.text).toBe(NET_RULE)
    const narrate = PROMPT_DEFAULTS.tasks.find((t) => (t as { task: string }).task === 'narrate') as { sections: Record<string, unknown> }
    expect(narrate.sections.net).toBe(NET_RULE)
    // 規則要點：網內不是實體世界、流竄 AI 不是人、自稱只當名字、包在 <net>
    for (const key of ['不是實體世界', '不是人', '自稱', '<net>', '牠']) expect(NET_RULE).toContain(key)
  })

  it('O1：opening 模式的寫法要求結尾主角還在屋裡、門還沒開、還沒出門；門外的事最多是跡象', () => {
    const line = NARRATE_MODES.opening!
    for (const key of ['屋裡', '門還沒開', '還沒出門', '跡象']) expect(line).toContain(key)
    expect(line).not.toContain('收在最後那個地方')
  })

  it('預設資料的版本是 0.3.14 以上', () => {
    const [maj, min, pat] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(maj * 1_000_000 + min * 1000 + pat).toBeGreaterThanOrEqual(3014)
  })
})

describe('0cv 最小資料：沒有人回答 ai.net', () => {
  const PLAIN: Feature = { id: 'cv_plain', install() {} }
  it('netFrameOf 是空的；寫正文的報告沒有 net 這個鍵', () => {
    const { game } = makeGame({ features: [PLAIN] })
    expect(game.k.hooks.owners('ai.net')).toEqual([])
    expect(netFrameOf(game.k, game.state)).toEqual({ places: [], refs: [], beings: [] })
    const d: ReportDraft = { kind: 'system', action: 'test.look', location: {}, party: [], timeline: [{ layer: 'net', text: '網內。' }], changes: [], outcome: { result: 'ok', summary: '看看。' } }
    expect(narrateInputOf(game.k, game.state, d, 'new').report).not.toHaveProperty('net')
  })

  it('回答的格式不對丟錯、點名是誰；改了狀態丟錯', () => {
    const bad: Feature = { id: 'cv_bad', install(k) { (k as Game['k']).hooks.on('ai.net', 'cv_bad', () => ({ place: { rank: 'x', name: '' } }) as never) } }
    const { game } = makeGame({ features: [bad] })
    expect(() => netFrameOf(game.k, game.state)).toThrow(/ai\.net（cv_bad）/)
    const dirty: Feature = { id: 'cv_dirty', install(k) { (k as Game['k']).hooks.on('ai.net', 'cv_dirty', ({ state }) => { (state.flags as Record<string, unknown>).x = true; return undefined }) } }
    const { game: g2 } = makeGame({ features: [dirty] })
    expect(() => netFrameOf(g2.k, g2.state)).toThrow(/ai\.net 的掛鉤直接改了狀態/)
  })

  it('地點照 rank 外到內排、ref 去重；存在照 who 的順序、同一個 id 只留第一個', () => {
    const a: Feature = {
      id: 'cv_a',
      install(k) {
        (k as Game['k']).hooks.on('ai.net', 'cv_a', ({ who }) => ({ place: { rank: 30, name: '內圈', what: '裡面', ref: { kind: 'net_region', id: 'r1' } }, beings: who.includes('b2') ? [{ id: 'b2', name: '二號', about: ['網內的存在'] }] : [] }))
      },
    }
    const b: Feature = {
      id: 'cv_b',
      install(k) {
        (k as Game['k']).hooks.on('ai.net', 'cv_b', ({ who }) => ({ place: { rank: 10, name: '外圈', ref: { kind: 'net_region', id: 'r1' } }, beings: who.filter((x) => x.startsWith('b')).map((id) => ({ id, name: id, about: [] })) }))
      },
    }
    const { game } = makeGame({ features: [a, b] })
    const f = netFrameOf(game.k, game.state, { who: ['b1', 'b2', 'x'] })
    expect(f.places.map((p) => p.name)).toEqual(['外圈', '內圈'])
    expect(f.refs).toEqual([{ kind: 'net_region', id: 'r1' }])
    expect(f.beings.map((x) => [x.id, x.name])).toEqual([['b1', 'b1'], ['b2', '二號']])
  })
})
