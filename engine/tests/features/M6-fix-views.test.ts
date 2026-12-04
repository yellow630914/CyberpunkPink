// 驗收測試：dev/work/M6-fix-review.md 庚組（畫面欄位；cpp-feature）。引擎補給介面的欄位，不加新玩法：
//   1 編輯台座位數開規則（opinion_rule.desk_max）  2 opinionView 的 reserve／passives 帶 need、out，對手步驟 steps 帶名字  3 通用公關的說明句 desc
//   4 頻道編制的候選人 staffCandidates  6 貞網局敵意的下限剩幾天 floor_days  7 要地與區域的標記清單 markers
//   （第 5 項 episodePreview.events 沒做：要導演的資料，見回報與 ADR 0022 補記）
// 規格：OPINION 4.3b、第 7 節；MEDIA 4.5；FACTIONS 6.3；SITES 10；dev/adr/0022。
// 內容一律用測試自帶的最小假資料（輿論戰沿用 M5-opinion-desk 的做法：替身量表、替身回答掛點、城市事件換成「沒事」）。

import { describe, expect, it } from 'vitest'
import { gridHere } from '../../src'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, toMinutes } from '../../src'
import { mediaFeature } from '../../src/features/media'
import {
  DEFAULT_OPINION_RULES, deskOptions, foeFor, opinionFeature, opinionRules, opinionView, seatsBlock, seatsOf, skeleton, startDraft,
} from '../../src/features/opinion'
import type { OpMove, OpOpen, OpPassive } from '../../src/features/opinion'
import { passiveText } from '../../src/features/opinion/describe'
import { staffCandidates } from '../../src/features/channel'
import { hostilityView, securityFeature } from '../../src/features/security'
import { areaView, markersOfSheet, siteView, sitesFeature } from '../../src/features/sites'
import { makeActor, makeGame, METER_CONTENT, M6_SETUPS, M6_BLOCKS, M6_CHUTE, M6_SITE, standAt, recorderGame } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

type Rec = Record<string, any>

const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })

// ===================================================================================================================
// 輿論戰的測試局
// ===================================================================================================================

const ANS: { moves: OpMove[]; passives: OpPassive[]; open: OpOpen[] } = { moves: [], passives: [], open: [] }
const answers: Feature = {
  id: 'views_answers',
  install(k: Kernel) {
    k.hooks.on('opinion.moves', 'views_answers', () => ANS.moves)
    k.hooks.on('opinion.passives', 'views_answers', () => ANS.passives)
    k.hooks.on('opinion.open', 'views_answers', () => ANS.open)
  },
}
const toy: Feature = {
  id: 'views_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'views_toy', validate: () => [] })
    for (const [kind, def] of [
      ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }],
      ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
      ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }],
      ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }],
      ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
    ] as Array<[string, Rec]>) k.meters.define({ kind, owner: 'views_toy', ...def } as never)
  },
}
const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: ['npc_ann'], types: ['scandal'] }
const CITY_NONE = ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout', 'city_quiet'].map((id) => ({ id, name: id, effect: { kind: 'none' } }))
const PACK = (extra: Rec = {}): ContentPack => ({
  id: 'views_test',
  content: {
    city_card: CITY_NONE,
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }],
    pr_opponent: [{ id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }, { do: 'deny', when: 'always' }], once: [{ do: 'bribe', when: 'round > 2', offer_per_grade: 100 }] }],
    ...extra,
  },
} as unknown as ContentPack)
const BUDDIES = ['b1', 'b2', 'b3', 'b4'].map((id) => makeActor({ id, name: `夥伴${id}`, role: 'companion', ext: {} }))

const make = (extra: Rec = {}, o: { party?: boolean } = {}): Game => {
  ANS.moves = []
  ANS.passives = []
  ANS.open = []
  const { game } = makeGame({
    features: [toy, mediaFeature, opinionFeature, answers],
    content: [METER_CONTENT, { id: 'views_district', content: { district: [{ id: 'd_a', name: '甲區' }] } } as unknown as ContentPack, PACK(extra)],
    seed: 7, actors: BUDDIES,
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' }, ...(o.party ? { party: ['pc', 'b1', 'b2', 'b3', 'b4'] } : {}) } as Partial<GameState>,
  })
  return game
}
const view = (g: Game) => opinionView(g.k, g.state) as Extract<ReturnType<typeof opinionView>, { active: true }>

// ===================================================================================================================
// 庚 1：編輯台座位數開規則
// ===================================================================================================================

describe('庚 1：opinion_rule.desk_max（編輯台座位數）', () => {
  it('預設 2：程式預設、資料與 deskOptions 的 max 都是 2；原因句和以前一樣', () => {
    expect(DEFAULT_OPINION_RULES.desk_max).toBe(2)
    const g = make()
    expect(opinionRules(g.k).desk_max).toBe(2)
    expect(deskOptions(g.k, g.state).every((o) => o.max === 2)).toBe(true)
    expect(seatsBlock(g.k, g.state, ['pc', 'b1', 'b2'], [])).toBe('編輯台最多坐 2 個人。')
    expect(reasonOf(() => seatsOf(g.k, g.state, ['pc', 'b1', 'b2'], []))).toBe('編輯台最多坐兩個人。')
  })

  it('desk_max: 3：可以坐三個人，第四個的原因句是「編輯台最多坐 3 個人。」；deskOptions 的 max 跟著是 3；開戰也坐得下三個', () => {
    const g = make({ opinion_rule: [{ id: 'default', desk_max: 3 }] }, { party: true })
    expect(opinionRules(g.k).desk_max).toBe(3)
    expect(deskOptions(g.k, g.state).every((o) => o.max === 3)).toBe(true)
    expect(seatsBlock(g.k, g.state, ['pc', 'b1', 'b2'], [])).toBeNull()
    expect(seatsOf(g.k, g.state, ['pc', 'b1', 'b2'], []).map((s) => s.actor)).toEqual(['pc', 'b1', 'b2'])
    expect(seatsBlock(g.k, g.state, ['pc', 'b1', 'b2', 'b3'], [])).toBe('編輯台最多坐 3 個人。')
    expect(reasonOf(() => seatsOf(g.k, g.state, ['pc', 'b1', 'b2', 'b3'], []))).toBe('編輯台最多坐 3 個人。')
    const setup = (desk: string[]) => ({ topic: 'tp_ignite', foe: 'pr_1', desk })
    expect(reasonOf(() => startDraft(g.k, g.state, setup(['pc', 'b1', 'b2', 'b3']), { by: 'shell' }))).toBe('編輯台最多坐 3 個人。')
    g.launch('opinion', setup(['pc', 'b1', 'b2']))
    expect(view(g).seats.map((s) => s.actor)).toEqual(['pc', 'b1', 'b2'])
  })

  it('desk_max: 1：只能一個人；格式不對（0、7、2.5）載入被擋', () => {
    const g = make({ opinion_rule: [{ id: 'default', desk_max: 1 }] })
    expect(seatsBlock(g.k, g.state, ['pc', 'b1'], [])).toBe('編輯台最多坐 1 個人。')
    for (const bad of [0, 7, 2.5, '2']) {
      let err: unknown
      try { make({ opinion_rule: [{ id: 'default', desk_max: bad }] }) } catch (e) { err = e }
      expect(err, String(bad)).toBeInstanceOf(ContentError)
      expect((err as ContentError).message).toContain('desk_max 要是 1～6 的整數')
    }
  })
})

// ===================================================================================================================
// 庚 2：reserve／passives 的 need 與 out、對手步驟的名字
// ===================================================================================================================

describe('庚 2：opinionView 的 reserve 與 passives 帶說明，對手步驟帶名字', () => {
  const passive = (id: string, o: Rec = {}): OpPassive => ({ id, owner: 'test', name: `被動${id}`, ...o }) as OpPassive

  it('reserve：need 是預留的編輯點，out 從效果的欄位組（對手搶格子時 讓那一步無效、風向 +1），數字不寫死', () => {
    const g = make()
    ANS.passives = [passive('r', { actor: 'pc', reacts: [{ on: 'foe.capture', cost: 2, effects: [{ kind: 'negate' }, { kind: 'wind', amount: 1 }], limit: { per: 'turn', n: 1 } }] })]
    g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    const [r] = view(g).reserve
    expect(r).toMatchObject({ key: 'r:0', cost: 2, need: '預留 2 點編輯點' })
    expect(r!.out).toBe('讓那一步無效，風向 +1')
  })

  it('reserve：花人情的反應 need 帶條件的原因，戰役外的後果進 out；什麼都不要的被動 need 是 null', () => {
    const g = make()
    ANS.passives = [
      passive('p', { actor: 'pc', reacts: [{ on: 'foe.capture', cost: 1, need: { kind: 'flag', key: 'favor_ok', text: '要欠對方一個人情' }, effects: [{ kind: 'negate' }], out: [{ kind: 'flag', key: 'paid', value: true }] }] }),
      passive('m', { mods: [{ kind: 'def_own', amount: 1 }, { kind: 'draw_extra', amount: 1 }] }),
    ]
    g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    const v = view(g)
    expect(v.reserve[0]!.need).toBe('預留 1 點編輯點，要欠對方一個人情')
    expect(v.reserve[0]!.out).toContain('讓那一步無效')
    expect(v.reserve[0]!.out.split('，').length).toBeGreaterThanOrEqual(2)
    const m = v.passives.find((p) => p.id === 'm')!
    expect(m.need).toBeNull()
    expect(m.out).toBe('你每一格的防守 +1；每回合多抽 1 張牌')
    const p = v.passives.find((x) => x.id === 'p')!
    expect(p.need).toBe('預留 1 點編輯點，要欠對方一個人情')
    expect(p.out).toContain('對手搶格子時：讓那一步無效')
  })

  it('數字照資料走：改了效果的 amount，句子跟著變（不寫死）；沒有效果可說的被動有備用句', () => {
    const g = make()
    ANS.passives = [passive('a', { mods: [{ kind: 'shield', what: ['lawyer', 'takedown'], n: 2 }, { kind: 'cred_line_at', amount: 40 }] })]
    g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    expect(view(g).passives.find((p) => p.id === 'a')!.out).toBe('抵銷對手的lawyer、takedown 2 次；公信力 40 以上，說法牌就算有加成')
    const h = make()
    ANS.passives = [passive('a', { mods: [{ kind: 'cred_line_at', amount: 25 }, { kind: 'def_cell', cell: 'whisper', amount: 2, once: true }] })]
    h.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    expect(view(h).passives[0]!.out).toBe('公信力 25 以上，說法牌就算有加成；「街上的耳語」防守 +2（只算第一次）')
    // 沒有東西可以說的被動有備用句
    expect(passiveText(h.k, h.state, passive('b'))).toEqual({ need: null, out: '沒有可以顯示的效果' })
  })

  it('對手的步驟：foe.steps 列行動表、每場一次的收買與佔領，名字照 pr_action 的 name（畫面不必自己對照）', () => {
    const g = make()
    g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
    expect(view(g).foe.steps).toEqual([{ id: 'release', label: '發稿' }, { id: 'deny', label: '否認' }, { id: 'bribe', label: '收買' }, { id: 'capture', label: '佔領' }])
  })
})

// ===================================================================================================================
// 庚 3：通用公關的說明句
// ===================================================================================================================

describe('庚 3：通用公關（pr_generic）的說明句由引擎給', () => {
  it('預設句在規則表；foeFor 的通用公關與 skeleton 的 foeDesc 都帶它；有專屬公關的對手 foeDesc 是 null（沒寫 desc）', () => {
    const g = make()
    const line = '沒有專屬公關的勢力，找一間通用的公關公司上場。'
    expect(DEFAULT_OPINION_RULES.generic.desc).toBe(line)
    expect(foeFor(g.k, 'f_nobody', 2)).toMatchObject({ id: 'pr_generic', desc: line })
    expect(skeleton(g.k, g.state, { topic: { kind: 'ignite', faction: 'f_zzz' } }, { by: 'shell' }).foeDesc).toBe(line)
    expect(skeleton(g.k, g.state, { topic: 'tp_ignite', foe: 'pr_1' }, { by: 'shell' }).foeDesc).toBeNull()
  })

  it('資料可以改句子（generic.desc），格式不對（空字串、太長）載入被擋', () => {
    const g = make({ opinion_rule: [{ id: 'default', generic: { desc: '街上找來的公關。' } }] })
    expect(foeFor(g.k, 'f_nobody', 1).desc).toBe('街上找來的公關。')
    for (const bad of ['', '字'.repeat(81), 3]) {
      let err: unknown
      try { make({ opinion_rule: [{ id: 'default', generic: { desc: bad } }] }) } catch (e) { err = e }
      expect(err, String(bad)).toBeInstanceOf(ContentError)
      expect((err as ContentError).message).toContain('generic.desc')
    }
  })
})

// ===================================================================================================================
// 庚 4：頻道編制的候選人
// ===================================================================================================================

describe('庚 4：channel 的 staffCandidates', () => {
  it('列出隊伍裡的夥伴（不含主角），每一個帶這個位子現在坐不坐得上與原因（hireBlock 同一套）', () => {
    const t = recorderGame({ actors: [makeActor({ id: 'c_free', name: '閒人', role: 'companion' }), makeActor({ id: 'c_busy', name: '忙人', role: 'companion' })] })
    const g = t.game
    g.state.party.push('c_free', 'c_busy')
    g.commit(sys([{ op: 'actor.condition', id: 'c_busy', condition: 'busy', by: 'away', note: '外派的工作', until: toMinutes(g.state.time) + 600 } as Change]))
    const list = staffCandidates(g.k, g.state, 'producer')
    expect(list.map((c) => c.id)).not.toContain(g.state.pc)
    expect(list.find((c) => c.id === 'c_free')).toEqual({ id: 'c_free', name: '閒人', block: null })
    expect(list.find((c) => c.id === 'c_busy')).toEqual({ id: 'c_busy', name: '忙人', block: '忙人已經在外派的工作忙了。' })
  })

  it('位子已經有人時，其他候選人的原因是「位子已經有人」；沒有頻道時原因是「還沒有頻道。」', () => {
    const t = recorderGame({ actors: [makeActor({ id: 'c_a', name: '甲', role: 'companion' }), makeActor({ id: 'c_b', name: '乙', role: 'companion' })] })
    const g = t.game
    g.state.party.push('c_a', 'c_b')
    g.commit(sys([{ op: 'channel.staff', role: 'producer', staff: { who: 'c_a', hired: true, wage: 250 } } as Change]))
    expect(staffCandidates(g.k, g.state, 'producer').find((c) => c.id === 'c_b')!.block).toContain('位子已經有人')
    expect(staffCandidates(g.k, g.state, 'source').find((c) => c.id === 'c_b')!.block).toBeNull()
    const closed = recorderGame({ noChannel: true, actors: [makeActor({ id: 'c_a', name: '甲', role: 'companion' })] }).game
    closed.state.party.push('c_a')
    expect(staffCandidates(closed.k, closed.state, 'producer').find((c) => c.id === 'c_a')!.block).toBe('還沒有頻道。')
  })
})

// ===================================================================================================================
// 庚 6：貞網局敵意下限剩幾天
// ===================================================================================================================

describe('庚 6：hostilityView 每一列的 floor_days', () => {
  const secGame = (): Game => makeGame({
    features: [securityFeature],
    content: [METER_CONTENT, { id: 'views_faction', content: { faction: [{ id: 'f_x', name: '甲公司', short: '甲', class: 'corp', grade: 'III', bribe: true }, { id: 'f_y', name: '乙幫', short: '乙', class: 'street', grade: 5 }] } } as unknown as ContentPack],
    seed: 3,
  }).game
  const put = (g: Game, changes: Change[]): void => void g.commit(sys(changes))

  it('有期限的下限（比永久的高）：剩幾天，不滿一天算一天；時間走了數字跟著變；到期之後那一列沒有 floor_days', () => {
    const g = secGame()
    const now = toMinutes(g.state.time)
    put(g, [{ op: 'meter', kind: 'hostility', key: 'f_x', set: 30 } as Change, { op: 'security.floor', key: 'f_x', value: 20, until: now + 3 * 1440 } as Change])
    expect(hostilityView(g.k, g.state).find((r) => r.faction === 'f_x')).toMatchObject({ floor: 20, floor_days: 3 })
    g.state.time = { ...g.state.time, hour: g.state.time.hour + 5 > 23 ? 23 : g.state.time.hour + 5 }
    const left = Math.ceil((now + 3 * 1440 - toMinutes(g.state.time)) / 1440)
    expect(hostilityView(g.k, g.state).find((r) => r.faction === 'f_x')!.floor_days).toBe(left)
    g.state.time = { ...g.state.time, day: g.state.time.day + 4 }
    expect(hostilityView(g.k, g.state).find((r) => r.faction === 'f_x')!.floor_days).toBeNull()
  })

  it('永久的下限是 null；永久與有期限一樣高也是 null（永久的先）；有期限的比永久高才算；沒有下限的勢力是 null', () => {
    const g = secGame()
    const now = toMinutes(g.state.time)
    put(g, [
      { op: 'meter', kind: 'hostility', key: 'f_x', set: 40 } as Change, { op: 'meter', kind: 'hostility_floor', key: 'f_x', set: 5 } as Change,
      { op: 'meter', kind: 'hostility', key: 'f_y', set: 12 } as Change,
    ])
    const rows = () => Object.fromEntries(hostilityView(g.k, g.state).map((r) => [r.faction, r]))
    expect(rows().f_x).toMatchObject({ floor: 5, floor_days: null })
    expect(rows().f_y).toMatchObject({ floor: 0, floor_days: null })
    put(g, [{ op: 'security.floor', key: 'f_x', value: 5, until: now + 2 * 1440 } as Change])
    expect(rows().f_x).toMatchObject({ floor: 5, floor_days: null })
    put(g, [{ op: 'security.floor', key: 'f_x', value: 15, until: now + 2 * 1440 } as Change, { op: 'security.floor', key: 'f_x', value: 15, until: now + 6 * 1440 } as Change])
    expect(rows().f_x).toMatchObject({ floor: 15, floor_days: 6 })
  })
})

// ===================================================================================================================
// 庚 7：要地與區域的標記清單
// ===================================================================================================================

describe('庚 7：siteView、areaView 的 markers', () => {
  it('siteView：這一層所有標記都列（由上到下、由左到右）；走過、看過的給種類，還沒看過的只給 unknown；座標是 { x, y }', () => {
    const { game: g } = M6_SETUPS.site_floors()
    standAt(g, M6_BLOCKS.alley, 'F1')
    g.commit(sys([{ op: 'flag', key: `site:${M6_SITE}:vent_open`, value: true } as Change]))
    // 入口 vent 落在第 1 層的 E2：不必打正門
    g.commit(sitesFeature.useHere(g.k, g.state, `sites.enter:${M6_SITE}:vent`))
    const v = siteView(g.k, g.state)!
    const def = { cells: gridHere(g.k, g.state)!.sheet.def.cells! }
    expect(v.markers.map((m) => m.id).sort()).toEqual(def.cells.map((c) => c.id).sort())
    const ys = v.markers.map((m) => m.at.y * 1000 + m.at.x)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
    const standing = v.markers.find((m) => m.id === v.standing)
    expect(standing).toBeDefined()
    expect(standing!.mark).not.toBe('unknown')
    expect(v.markers.every((m) => typeof m.at.x === 'number' && typeof m.at.y === 'number' && m.id !== '')).toBe(true)
    // 看得到的（這一層很小，進來就全看到了）給真正的種類，和版面上的一樣
    for (const m of v.markers) expect(m.mark === 'unknown' || m.mark === def.cells.find((c) => c.id === m.id)!.mark).toBe(true)
  })

  it('areaView：走過的標記顯示種類，沒看過的 unknown；走到的那一格從 unknown 變成真的', async () => {
    const { game: g } = M6_SETUPS.chute()
    standAt(g, M6_BLOCKS.alley, 'F2')
    g.commit(sitesFeature.useHere(g.k, g.state, `sites.area:${M6_CHUTE}`))
    const v = areaView(g.k, g.state)!
    expect(v.markers.length).toBeGreaterThan(1)
    expect(v.markers.find((m) => m.id === v.standing)!.mark).not.toBe('unknown')
    const hidden = v.markers.filter((m) => m.mark === 'unknown')
    expect(hidden.length).toBeGreaterThan(0)
    // 走到另一個沒看過的標記上，它就解開（戰鬥、陷阱會停下來的標記不選，挑藏貨 L 或安全點 R 以外任何一個也行；這裡直接用第一個）
    const target = hidden[0]!
    g.gridMove([target.at.x, target.at.y])
    const after = areaView(g.k, g.state)!
    expect(after.markers.find((m) => m.id === target.id)!.mark).not.toBe('unknown')
    expect(after.markers.filter((m) => m.mark === 'unknown').length).toBeLessThan(hidden.length)
  })

  it('markersOfSheet：seen 沒給（還沒進來）全部是 unknown；seen 對上的才給種類', () => {
    const def = { id: 's', name: 's', size: [3, 1], layout: ['E.T'], cells: [{ id: 'E1', at: [0, 0], mark: 'E', name: '入口' }, { id: 'T1', at: [2, 0], mark: 'T', name: '寶箱' }] } as never
    expect(markersOfSheet(def, undefined)).toEqual([
      { id: 'E1', mark: 'unknown', at: { x: 0, y: 0 }, used: false, kind: 'unknown' }, { id: 'T1', mark: 'unknown', at: { x: 2, y: 0 }, used: false, kind: 'unknown' },
    ])
    // 看過的多 name、used（格子狀態沒給就是 false）、kind（圖例的種類；E 是入口）；沒看過的沒有 name
    expect(markersOfSheet(def, ['100'])).toEqual([
      { id: 'E1', mark: 'E', at: { x: 0, y: 0 }, name: '入口', used: false, kind: 'entry' }, { id: 'T1', mark: 'unknown', at: { x: 2, y: 0 }, used: false, kind: 'unknown' },
    ])
    expect(markersOfSheet(def, ['100'], { '0,0': { used: true } })[0]).toMatchObject({ used: true })
  })
})
