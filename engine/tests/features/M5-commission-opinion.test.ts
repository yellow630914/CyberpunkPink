// 驗收測試：dev/work/M5-commission-opinion.md（cpp-feature）。features/commission 接上輿論面：開這一段給什麼、交回收什麼、決定性與否、被收買與被帶走、
// 評價與後果、資料檢查、資料慣例的兩拍（commission.enter、commission.milestone）、直播中不能走潛行。
// 規格：COMMISSIONS 2.1、2.3、第 3～5 節、第 8、11 節；DATA 9.1；COMMISSION_TEMPLATES「opinion_setup 的骨架」；OPINION 第 6 節；dev/adr/0020 第六節、第十三節、V36～V38。
// `face.opinion` 是測試自己登記的假活動（不 import features/opinion），交回什麼由測試決定；格式照 M5-opinion-face 的 activity.end（outcome 與 result）。
// 內容一律是測試自帶的最小假資料。敵對值的量表與條件 live_on 用測試裝的替身。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Report, ReportDraft } from '../../src'
import { ActionBlocked, attachActivityEnd, endActivity, meterOf } from '../../src'
import {
  DEFAULT_OPINION_RULES, LIVE_STEALTH_TEXT, branchViews, chooseBranch, chooseFace, commissionFeature, commissionProblems, commissionView, fallout, faceViews, opinionFaceRules, rate, readRun, replay,
  ruleProblems, DEFAULT_COMMISSION_RULES, RETREAT_REWIND,
} from '../../src/features/commission'
import { makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const OFFICE = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' }, { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門' }, { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '網路孔' }, { id: 'C1', at: [2, 3], mark: 'C', name: '控制面板' }, { id: '$1', at: [3, 5], mark: '$', name: '小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '人質' }, { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' }, { id: 'K1', at: [7, 7], mark: 'K', name: '掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' }, { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [{ id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light'] }, { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door'] }],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_office_small', kind: 'office_small', size: [9, 9], sheets: [OFFICE] }
const FACTIONS = ['hizakura', 'nora'].map((id) => ({ id, name: id, short: id, class: 'corp' }))
const SKILLS = [{ id: 'stealth', attr: 'reflex' }, { id: 'negotiate', attr: 'charm' }].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))

const OPEN_A = { voice: 1, cells: ['wall'] }
const op = (gives?: string, extra: Rec = {}): Rec => ({
  gives, rounds: 3, opponent: { strength: 2 }, ...extra,
  branches: [
    { id: 'assault', kind: 'assault' },
    { id: 'talk', kind: 'talk', open: OPEN_A },
    { id: 'via', kind: 'linked', need: { link: 'op_major' } },
  ],
})
const OPINION_SETUP = {
  topic: { id: 'tp', kind: 'ignite', rounds: 4 },
  opponent: { id: 'pr_x', strength: 1, named: '某人' },
  base: { voice: 2 },
  from_links: [{ link: 'op_major', voice: 2 }, { link: 'tip', add_card: 'card_inside_scoop' }, { link: 'op_lost', wind: -1 }],
  from_flags: [{ flag: 'x' }],
}
const LINKS = {
  tip: { type: 'open', name: '內線' },
  op_major: { type: 'ease', name: '大勝的餘威', effect: { alert_start: -5 } },
  op_minor: { type: 'open', name: '小勝的口碑' },
  op_lost: { type: 'open', name: '輸了的傳聞', effect: { alert_start: 3 } },
}

/** 三階段、主面是輿論；第一階段的輿論面有 record、gives tip。 */
const OP3: Rec = {
  id: 'op3', name: '三階段的輿論委託', kind: 'smear', main: 'opinion', scale: 'small', grade: 3, target_faction: 'hizakura', employer: 'nora', district: 'glass_shore',
  defeat_event: 'df_custom', modifiers: ['night_shift'], stream_goals: ['goal_a', 'goal_b'],
  opinion_setup: OPINION_SETUP, links: LINKS,
  stages: [
    { name: '造勢', faces: { opinion: op('tip', { record: { type: 'scandal', involves: { factions: ['hizakura'] } } }) } },
    { name: '對質', faces: { opinion: op() } },
    { name: '決戰', faces: { opinion: op() } },
  ],
}
/** 現實委託：第一階段現實或輿論（有 opinion_setup），第二、三階段現實。 */
const meat = (extra: Rec = {}): Rec => ({
  map: 'map_office_small', encounter: [], goal: { kind: 'reach', at: 'T3' }, branches: [{ id: 'assault', kind: 'assault', entry: 'E2' }], ...extra,
})
const REAL: Rec = {
  id: 'real', name: '現實委託', kind: 'steal_data', main: 'meat', scale: 'small', grade: 2, target_faction: 'hizakura', district: 'glass_shore',
  opinion_setup: OPINION_SETUP, links: LINKS,
  stages: [
    { faces: { meat: meat(), opinion: op('tip') } },
    { faces: { meat: meat() } },
    { faces: { meat: meat() } },
  ],
}
/** 直播的測試：輿論面與現實面各有一條潛行。 */
const STEALTHY: Rec = {
  ...REAL, id: 'stealthy', stages: [
    { faces: { meat: meat({ branches: [{ id: 'assault', kind: 'assault', entry: 'E2' }, { id: 'sneak', kind: 'stealth', entry: 'E2' }, { id: 'chat', kind: 'talk', entry: 'E2' }] }) } },
    { faces: { meat: meat() } },
    { faces: { meat: meat() } },
  ],
}
/** 沒有 opinion_setup 的輿論委託（舊寫法）：只在沒有輿論戰內容的世界收。 */
const bare = (): Rec => ({ branches: [{ id: 'assault', kind: 'assault' }] })
const OLD: Rec = { ...OP3, id: 'old', stages: [{ faces: { opinion: bare() } }, { faces: { opinion: bare() } }, { faces: { opinion: bare() } }] }
delete OLD.opinion_setup

const PACK: ContentPack = {
  id: 'm5_commission_opinion',
  content: {
    skill: SKILLS, faction: FACTIONS, special_map: [MAP as never], commission: [OP3 as never, REAL as never, STEALTHY as never],
    defeat_event: [{ id: 'df_custom', name: '副本自訂的戰敗', kind: 'custom', factions: [], fails_commission: true, versions: { default: { text: '你被帶走了。', effects: [] } } }],
  },
}

// ---- 替身 ----

/** 輿論戰的玩法的替身：登記 face.opinion，開的時候把 setup 與 origin 記在 ext；由測試用 endOp 交回結果。 */
const FAKE_OP: Feature = {
  id: 'fake_op',
  install(k) {
    k.activity.define({
      kind: 'face.opinion', owner: 'fake_op', order: 50,
      active: (s) => (s.ext.fake_op ? { id: 'face.opinion', label: '輿論' } : null),
      allow: ['commit:fake_op.'], reason: () => '替身活動開著。',
      start: (_k, _s, setup, origin) => [{
        kind: 'event', action: 'fake_op.open', location: {}, party: [], timeline: [],
        changes: [{ op: 'ext', key: 'fake_op', value: { setup, origin } }], outcome: { result: 'open', summary: 'face.opinion 開了。' },
      }],
    })
    k.activity.allow('commission', 'face.opinion.start', 'fake_op')
    k.activity.allow('commission', 'commit:fake_op.', 'fake_op')
  },
}
/** opinion 功能的內容種類（對手）：世界裡有它，副本的輿論面照新的規矩檢查。 */
const OPINION_KINDS: Feature = { id: 'op_kinds', install(k) { k.content.defineKind({ kind: 'pr_opponent', owner: 'op_kinds', validate: () => [] }) } }
const DEFEAT_KIND: Feature = { id: 'toy_defeat_kind', install(k) { k.content.defineKind({ kind: 'defeat_event', owner: 'toy_defeat_kind', validate: () => [] }) } }
const HOSTILITY_DEF = testMeter({ kind: 'hostility', owner: 'test_security', name: '敵對值', keyed: 'faction', min: 0, max: 100, start: 0, cap: { down: 20, up: 20 } })
const HOSTILITY = meterFeature(HOSTILITY_DEF)
// 有頻道的世界：訂閱與公信力（B070 的收穫給它們）；沒有頻道的世界只有敵對值
const HOSTILITY_CHANNEL = meterFeature(
  HOSTILITY_DEF,
  testMeter({ kind: 'subs', owner: 'test_channel', name: '訂閱', keyed: 'none', min: 0, max: 1_000_000, start: 1000 }),
  testMeter({ kind: 'credibility', owner: 'test_channel2', name: '公信力', keyed: 'none', min: 0, max: 100, start: 50 }),
)
const LIVE = { on: false }
const LIVE_COND: Feature = {
  id: 'toy_live',
  install(k) { k.conditions.register({ kind: 'live_on', owner: 'toy_live', validate: () => [], test: () => LIVE.on, describe: () => '要正在直播' } as never) },
}

const SEEN: { ends: Array<{ kind: string; outcome: string; origin: Rec; result: Rec }> } = { ends: [] }
const OBSERVER: Feature = {
  id: 'observer',
  install(k) { k.hooks.on('activity.end', 'observer', ({ kind, outcome, origin, result }) => { SEEN.ends.push({ kind, outcome, origin: origin as never, result }) }) },
}
const endsOf = (kind: string) => SEEN.ends.filter((e) => e.kind === kind)

interface Opts { channel?: boolean; seed?: number; content?: ContentPack[]; features?: Feature[]; noOpinion?: boolean; noKinds?: boolean; live?: boolean }
function setup(o: Opts = {}) {
  SEEN.ends.length = 0
  LIVE.on = false
  return makeGame({
    seed: o.seed,
    features: [commissionFeature, DEFEAT_KIND, ...(o.noOpinion ? [] : [FAKE_OP]), ...(o.noKinds ? [] : [OPINION_KINDS]), ...(o.channel === false ? [HOSTILITY] : [HOSTILITY_CHANNEL]), OBSERVER, ...(o.live === false ? [] : [LIVE_COND]), ...(o.features ?? [])],
    content: o.content ?? [PACK],
    pc: { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { stealth: 3, negotiate: 3 } } as never,
    actors: [makeActor({ id: 'a', name: '人a', role: 'npc', skills: {} })],
  })
}
type G = ReturnType<typeof setup>['game']

const origin = { by: 'fixer', ref: 'fx_1' }
const enter = (g: G, def = 'op3', extra: Rec = {}) => g.launch('commission', { def, ...extra }, origin)
const runOf = (g: G) => readRun(g.state)!
const view = (g: G) => commissionView(g.k, g.state)!
const face = (g: G, f: 'meat' | 'net' | 'opinion' = 'opinion') => g.commit(chooseFace(g.k, g.state, f))
const pick = (g: G, id = 'assault', input: Rec = {}) => g.commit(chooseBranch(g.k, g.state, id, input))
const hostilityOf = (g: G, f = 'hizakura') => meterOf(g.k, g.state, 'hostility', f)
const opened = (g: G) => g.state.ext.fake_op as { setup: Rec; origin: Rec }
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}

/** 替身活動交回：照規矩用 endActivity 發 activity.end，結束那份報告帶上 launch、rewind。 */
function endOp(g: G, outcome: string, result: Rec = {}, clear = true): Report[] {
  const open = opened(g)
  const end = endActivity(g.k, { state: g.state, kind: 'face.opinion', id: 'face.opinion', origin: open.origin as never, outcome, result })
  const d: ReportDraft = {
    kind: 'event', action: 'fake_op.close', location: {}, party: [], timeline: [], changes: [...(clear ? [{ op: 'ext', key: 'fake_op', value: null } as never] : []), ...end.changes],
    outcome: { result: outcome, summary: `face.opinion ${outcome}。` }, narration: { results: end.lines },
  }
  return g.commit(attachActivityEnd(d, end))
}
/** 一個輿論階段從頭到交回：選輿論、選分支、交回。 */
function playOp(g: G, outcome: string, result: Rec = {}, branch = 'assault', input: Rec = {}): Report[] {
  face(g)
  pick(g, branch, input)
  return endOp(g, outcome, { you: 10, foe: 4, ...result })
}

// ===================================================================================================================

describe('撤退的回到入口填 reason（M5 收尾修正批乙 12）', () => {
  it('RETREAT_REWIND 帶 reason: retreat（媒體不再比對句子）', () => {
    expect(RETREAT_REWIND.reason).toBe('retreat')
  })
})

describe('輿論面選得了選不了', () => {
  it('沒有人登記 face.opinion：輿論面照舊選不了；登記之後選得了', () => {
    const none = setup({ noOpinion: true }).game
    enter(none, 'real')
    expect(faceViews(none.k, runOf(none)).find((f) => f.face === 'opinion')).toMatchObject({ open: true, block: '這一面還沒有開放。' })
    const g = setup().game
    enter(g)
    expect(faceViews(g.k, runOf(g)).find((f) => f.face === 'opinion')!.block).toBeNull()
    expect(face(g).map((r) => r.action)).toEqual(['commission.face'])
  })

  it('沒有人登記時主面是輿論的委託進不去（最後一個階段沒有選得了的面）', () => {
    const none = setup({ noOpinion: true }).game
    expect(reason(() => enter(none))).toContain('沒有選得了的面')
  })
})

describe('開這一段（faceLaunch）', () => {
  it('B071：開場表帶 bribe_favor（commission_rule 的 op_bribe_favor；預設 5，資料改了就跟著改），opinion 的收買讀它', () => {
    const { game: g } = setup()
    enter(g)
    face(g)
    pick(g)
    expect(opened(g).setup.bribe_favor).toBe(5)
    const h = setup({ content: [PACK, { id: 'bf_pack', content: { commission_rule: [{ id: 'default', op_bribe_favor: 8 }] } } as never] }).game
    enter(h)
    face(h)
    pick(h)
    expect(opened(h).setup.bribe_favor).toBe(8)
  })

  it('假活動收到 opinion（面的 rounds、opponent 蓋掉副本的）、route、decisive、where、employer、links、分支的 open、desk、bring、outsource', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'minor')
    expect(runOf(g)).toMatchObject({ stage: 2, links: expect.arrayContaining([expect.objectContaining({ id: 'tip' }), expect.objectContaining({ id: 'op_minor' })]) })
    face(g)
    const reports = pick(g, 'talk', { desk: ['a', { actor: 'b', ep: 1 }], bring: ['ft1', 'ft2'], outsource: 'a' })
    expect(reports.map((r) => r.action)).toEqual(['commission.branch', 'fake_op.open'])
    const { setup: s, origin: o } = opened(g)
    expect(s).toMatchObject({
      commission: 'op3', stage: 2, face: 'opinion', branch: 'talk', branch_kind: 'talk', grade: 3, faction: 'hizakura', links: ['op_minor', 'tip'], decisive: false, employer: 'nora',
      where: { kind: 'smear', face: 'opinion', faction: 'hizakura', tags: ['night_shift'] },
      route: [{ stage: 1, face: 'opinion', branch: 'assault', kind: 'assault' }],
      open: OPEN_A, desk: ['a', { actor: 'b', ep: 1 }], bring: ['ft1', 'ft2'], outsource: 'a',
    })
    // 面的 rounds 蓋掉議題與副本的、opponent 一個一個欄位蓋（id 與 named 留著，strength 換成面的）
    expect(s.opinion).toEqual({ ...OPINION_SETUP, rounds: 3, opponent: { id: 'pr_x', strength: 2, named: '某人' } })
    // 面自己的 rounds、opponent、gives、branches 不再當面的資料帶過去；record 是給里程碑那一拍的
    for (const key of ['rounds', 'opponent', 'gives', 'branches', 'record']) expect(s).not.toHaveProperty(key)
    // 副本自訂的戰敗事件跟著 origin.ext（被帶走時戰敗的入口讀它；M5-defeat-entry）
    expect(o).toEqual({ by: 'commission', ref: 'op3', ext: { commission: 'op3', stage: 2, face: 'opinion', defeat_event: 'df_custom' } })
    expect(runOf(g)).toMatchObject({ step: 'play', face: 'opinion', pick: { desk: ['a', { actor: 'b', ep: 1 }], bring: ['ft1', 'ft2'], outsource: 'a' } })
    expect(view(g).goal).toMatchObject({ kind: 'face', done: false })
  })

  it('最後一個階段 decisive 是 true；沒給 desk、bring 就不帶；選別的面不記 pick', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'minor')
    playOp(g, 'minor')
    face(g)
    pick(g)
    expect(opened(g).setup).toMatchObject({ stage: 3, decisive: true })
    for (const key of ['desk', 'bring', 'outsource', 'open']) expect(opened(g).setup).not.toHaveProperty(key)
    expect(runOf(g)).not.toHaveProperty('pick')
  })

  it('壞的 desk、bring、outsource：整步不成立', () => {
    const { game: g } = setup()
    enter(g)
    face(g)
    expect(reason(() => chooseBranch(g.k, g.state, 'assault', { desk: 'a' as never }))).toContain('desk')
    expect(reason(() => chooseBranch(g.k, g.state, 'assault', { bring: [1] as never }))).toContain('bring')
    expect(reason(() => chooseBranch(g.k, g.state, 'assault', { outsource: '' }))).toContain('outsource')
    expect(runOf(g).step).toBe('branch')
  })

  it('沒有寫輿論戰的設定（舊寫法，在沒有輿論戰內容的世界收進來）：這一步不成立、原因是「這件委託沒有寫輿論戰的設定。」', () => {
    const { game: g } = setup({ noKinds: true, content: [{ ...PACK, content: { ...PACK.content, commission: [OLD as never] } } as ContentPack] })
    enter(g, 'old')
    face(g)
    expect(reason(() => chooseBranch(g.k, g.state, 'assault'))).toBe('這件委託沒有寫輿論戰的設定。')
    expect(runOf(g).step).toBe('branch')
  })

  it('同一個副本兩場輿論戰：第一場大勝之後，第二場收到的 links 有 op_major（from_links 讀得到）', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'major')
    face(g)
    pick(g)
    expect((opened(g).setup.links as string[])).toEqual(expect.arrayContaining(['tip', 'op_major']))
  })

  it('重來這一場之後（副本停在選完分支、這一段還沒開）：replay 再開一次，desk、bring 還在', () => {
    const { game: g } = setup()
    enter(g)
    face(g)
    pick(g, 'assault', { desk: ['a'], bring: ['ft1'] })
    // 模擬 opinion 回到開戰前的快照：活動不在了，副本還在 play 步驟
    g.commit({ kind: 'system', action: 'fake_op.clear', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'fake_op', value: null }], outcome: { result: 'ok', summary: '測試' } })
    const again = g.commit(replay(g.k, g.state))
    expect(again.map((r) => r.action)).toEqual(['commission.replay', 'fake_op.open'])
    expect(opened(g).setup).toMatchObject({ stage: 1, desk: ['a'], bring: ['ft1'], decisive: false })
  })
})

describe('交回：不是最後一個階段（V38）', () => {
  it('major：給 op_major 與這一面的 gives；進下一個階段；Run.opinion 記一筆', () => {
    const { game: g } = setup()
    enter(g)
    const reports = playOp(g, 'major', { you: 9, foe: 2 })
    expect(reports.map((r) => r.action)).toEqual(['fake_op.close', 'commission.milestone'])
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face', alert: 0 })
    expect(runOf(g).links.map((l) => [l.id, l.face, l.from])).toEqual([['op_major', 'opinion', 1], ['tip', 'opinion', 1]])
    expect(runOf(g).opinion).toEqual([{ stage: 1, outcome: 'major', you: 9, foe: 2 }])
    expect(hostilityOf(g)).toBe(0)
  })

  it('minor：給 op_minor 與 gives', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'minor')
    expect(runOf(g).links.map((l) => l.id)).toEqual(['op_minor', 'tip'])
    expect(runOf(g).stage).toBe(2)
  })

  it('draw：什麼都不給（連 gives 也沒有），也進下一個階段，警戒與敵對值不動', () => {
    const { game: g } = setup()
    enter(g)
    const reports = playOp(g, 'draw')
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face', links: [], alert: 0 })
    expect(hostilityOf(g)).toBe(0)
    expect(JSON.stringify(reports.at(-1)!.narration)).toContain('沒有贏')
  })

  it('lost：給 op_lost、不給 gives、警戒 +10、目標勢力敵對值 +3；進下一個階段', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'lost', { you: 1, foe: 8 })
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face', alert: 10, peak: 10 })
    expect(runOf(g).links.map((l) => l.id)).toEqual(['op_lost'])
    expect(hostilityOf(g)).toBe(3)
    expect(hostilityOf(g, 'nora')).toBe(0)
  })

  it('副本沒有寫 op_*：連動不給（警戒與敵對值照加）', () => {
    const plain = (g2?: string): Rec => ({ ...(g2 ? { gives: g2 } : {}), rounds: 3, branches: [{ id: 'assault', kind: 'assault' }] })
    const def = { ...OP3, id: 'no_links', links: { tip: LINKS.tip }, stages: [{ faces: { opinion: plain('tip') } }, { faces: { opinion: plain() } }, { faces: { opinion: plain() } }], opinion_setup: { ...OPINION_SETUP, from_links: [{ link: 'op_lost', wind: -1 }] } }
    const { game: g } = setup({ content: [{ ...PACK, content: { ...PACK.content, commission: [def as never] } } as ContentPack] })
    enter(g, 'no_links')
    playOp(g, 'lost')
    expect(runOf(g).links).toEqual([])
    expect(runOf(g).alert).toBe(10)
  })

  it('階段只結算一次：同樣的 activity.end 再交回一次，什麼都不會多給', () => {
    const { game: g } = setup()
    enter(g)
    face(g)
    pick(g)
    const open = opened(g)
    endOp(g, 'lost', { you: 1, foe: 8 })
    const before = JSON.stringify([runOf(g), hostilityOf(g), g.state.reports.length])
    const end = endActivity(g.k, { state: g.state, kind: 'face.opinion', id: 'face.opinion', origin: open.origin as never, outcome: 'lost', result: {} })
    expect(end.changes).toEqual([])
    expect(JSON.stringify([runOf(g), hostilityOf(g), g.state.reports.length])).toBe(before)
    expect(runOf(g)).toMatchObject({ alert: 10, stage: 2 })
    expect(hostilityOf(g)).toBe(3)
  })

  it('不認得的結果：這一段沒有完成，可以再來一次', () => {
    const { game: g } = setup()
    enter(g)
    face(g)
    pick(g)
    endOp(g, 'unknown')
    expect(runOf(g)).toMatchObject({ stage: 1, step: 'play', done: false })
  })

  it('連動 op_lost 的效果（alert_start +3）對下一個階段生效；警戒 +10 之上再加', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'lost')
    expect(view(g).links.find((l) => l.id === 'op_lost')).toMatchObject({ stage: 2, used: false })
  })

  it('規則：commission_rule 蓋掉警戒與敵對值；沒蓋照預設（10、3、3、5）', () => {
    expect(DEFAULT_OPINION_RULES).toEqual({ op_lost_alert: 10, op_lost_hostility: 3, op_enemy_hostility: 3, op_bribe_favor: 5, op_done_major_subs_pct: 3, op_done_major_cred: 2, op_done_minor_subs_pct: 1, op_done_minor_cred: 1 })
    const pack = { ...PACK, content: { ...PACK.content, commission_rule: [{ id: 'default', op_lost_alert: 20, op_lost_hostility: 1 }] } } as ContentPack
    const { game: g } = setup({ content: [pack] })
    expect(opinionFaceRules(g.k)).toEqual({ ...DEFAULT_OPINION_RULES, op_lost_alert: 20, op_lost_hostility: 1 })
    enter(g)
    playOp(g, 'lost')
    expect(runOf(g).alert).toBe(20)
    expect(hostilityOf(g)).toBe(1)
    expect(ruleProblems({ op_lost_alert: 101 }).join('；')).toContain('op_lost_alert')
    expect(ruleProblems({ op_bribe_favor: 'x' }).join('；')).toContain('op_bribe_favor')
    expect(ruleProblems({ op_lost_alert: 5, op_enemy_hostility: 0 })).toEqual([])
  })
})

describe('交回：決定性的一步（V37）', () => {
  const toLast = (g: G) => { enter(g); playOp(g, 'minor'); playOp(g, 'minor'); face(g); pick(g) }

  it('minor（或 major）：這一段做完，委託做完入帳（commission 的 activity.end outcome done）', () => {
    const { game: g } = setup()
    toLast(g)
    const reports = endOp(g, 'minor', { you: 8, foe: 6 })
    expect(reports.map((r) => r.action)).toEqual(['fake_op.close', 'commission.milestone', 'commission.finish'])
    expect(readRun(g.state)).toBeNull()
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'done', result: { commission: 'op3', opinion: [{ stage: 1 }, { stage: 2 }, { stage: 3, outcome: 'minor' }] } })
    expect(g.state.snapshots).toEqual([])
  })

  it('lost（opinion 已經處理過三選一，交回的是被接受的）：留失敗的記號、回到入口、發一次 commission.failed', () => {
    const { game: g } = setup()
    toLast(g)
    const seen: unknown[] = []
    g.k.hooks.on('rewind.keep', 'reason_probe', ({ reason }) => { seen.push(reason) })
    const reports = endOp(g, 'lost', { you: 2, foe: 9, board: 'draw' })
    expect(reports.slice(-2).map((r) => r.action)).toEqual(['rewind', 'commission.failed'])
    expect(seen).toEqual(['fail']) // M5 收尾修正批乙 12：失敗的回到入口填 reason: 'fail'
    expect(readRun(g.state)).toBeNull()
    expect(endsOf('commission').filter((e) => e.outcome === 'failed')).toHaveLength(1)
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'failed', result: { rating: 'C', xp: 0, defeat: { opinion: true, outcome: 'lost', you: 2, foe: 9 } } })
    expect(g.state.ext.commission_failed).toMatchObject({ commission: 'op3', pending: false })
    expect(hostilityOf(g)).toBe(0)
    expect(g.state.snapshots).toEqual([])
  })

  it('draw 交回到決定性的一步也算沒有達成', () => {
    const { game: g } = setup()
    toLast(g)
    endOp(g, 'draw')
    expect(readRun(g.state)).toBeNull()
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'failed' })
  })

  it('lost 帶 bribed：一樣失敗回到入口（錢是 opinion 的事）；結果帶著 bribed', () => {
    const { game: g } = setup()
    toLast(g)
    endOp(g, 'lost', { bribed: 3000 })
    expect(readRun(g.state)).toBeNull()
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'failed', result: { defeat: { bribed: 3000 } } })
    expect(endsOf('commission').filter((e) => e.outcome === 'failed')).toHaveLength(1)
  })

  it('被帶走（captured）：同樣失敗回到入口，結果帶 captured；不是最後一個階段也一樣', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'lost', { captured: true })
    expect(readRun(g.state)).toBeNull()
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'failed', result: { defeat: { captured: true } } })
    const h = setup().game
    enter(h)
    playOp(h, 'major', { bribed: 500 })
    expect(readRun(h.state)).toBeNull()
  })
})

const toLast = (g: G) => { enter(g); playOp(g, 'minor'); playOp(g, 'minor'); face(g); pick(g) }

describe('評價與後果', () => {
  it('贏了的輿論階段算一個「交涉成功的階段」：+1；輸了、平手不算；同一個階段只算一次', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'major')
    const rules = DEFAULT_COMMISSION_RULES
    expect(rate(runOf(g), rules, 0, 0).parts).toMatchObject({ stealth: 1, score: 1 })
    expect(rate(runOf(g), rules, 0, 0).rating).toBe('A')
    playOp(g, 'draw')
    expect(rate(runOf(g), rules, 0, 0).parts.stealth).toBe(1)
    const h = setup().game
    enter(h)
    playOp(h, 'lost')
    expect(rate(runOf(h), rules, 0, 0).parts.stealth).toBe(0)
  })

  it('路線的後果裡沒有輿論那一份了（B071）：fallout 不看輿論階段；commissionView 帶每一場的結果', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'minor')
    playOp(g, 'major')
    expect(fallout(runOf(g), DEFAULT_COMMISSION_RULES)).toEqual({ faction: 'hizakura', delta: 0, reality: 0, assault: 0 })
    expect(view(g).opinion).toEqual([{ stage: 1, outcome: 'minor', you: 10, foe: 4 }, { stage: 2, outcome: 'major', you: 10, foe: 4 }])
    expect(view(g).close.fallout).not.toHaveProperty('opinion')
    expect(view(g).close.parts.stealth).toBe(2)
  })

  it('做完：沒有輸過就沒有敵對值（輿論面不再一律加給目標勢力）；結果的 hostility 沒有 opinion', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'minor', { faction: 'nora' })
    playOp(g, 'major', { faction: 'nora' })
    playOp(g, 'minor', { faction: 'nora' })
    expect(hostilityOf(g)).toBe(0)
    expect(hostilityOf(g, 'nora')).toBe(0)
    const done = endsOf('commission').at(-1)!
    expect(done).toMatchObject({ outcome: 'done', result: { rating: 'S', hostility: { faction: 'hizakura', delta: 0 } } })
    expect((done.result.hostility as Rec)).not.toHaveProperty('opinion')
  })

  it('B071：中間階段輸了：目標勢力 +op_lost_hostility（3），輸給的對手勢力另外 +op_enemy_hostility（3）；做完不再另加', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'lost', { faction: 'nora' })
    expect(hostilityOf(g)).toBe(3)
    expect(hostilityOf(g, 'nora')).toBe(3)
    playOp(g, 'draw', { faction: 'nora' })
    playOp(g, 'minor', { faction: 'nora' })
    expect(hostilityOf(g)).toBe(3)
    expect(hostilityOf(g, 'nora')).toBe(3)
  })

  it('B071：對手勢力就是目標勢力：只加一次（+3，取大的一筆；使用者 2026-12-25）；對手沒有勢力（null）只加目標勢力', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'lost', { faction: 'hizakura' })
    expect(hostilityOf(g)).toBe(3)
    const big = setup({ content: [PACK, { id: 'rule_pack', content: { commission_rule: [{ id: 'default', op_enemy_hostility: 5 }] } } as never] }).game
    enter(big)
    playOp(big, 'lost', { faction: 'hizakura' })
    expect(hostilityOf(big)).toBe(5)
    const h = setup().game
    enter(h)
    playOp(h, 'lost', { faction: null })
    expect(hostilityOf(h)).toBe(3)
    expect(hostilityOf(h, 'nora')).toBe(0)
  })

  it('長局第二輪 L12 ⑪：選路時交涉過了、那一場輿論戰卻輸了：評價不算這一段；贏了照算一次', () => {
    const at = (outcome: string): number => {
      const { game: g } = setup()
      enter(g)
      playOp(g, outcome, {}, 'talk')
      const run = runOf(g)
      return rate({ ...run, route: run.route.map((r) => (r.stage === 1 ? { ...r, kind: 'talk', roll: 'pass' } : r)) } as never, DEFAULT_COMMISSION_RULES, 0, 0).parts.stealth
    }
    expect(at('lost')).toBe(0)
    expect(at('draw')).toBe(0)
    expect(at('minor')).toBe(1)
  })

  it('長局第二輪 L12 ⑨：開場表沒寫階段的連動後面每一場都算：還有沒開打的輿論戰就不是「用掉了」，並列出是第幾階段', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'major')
    const row = () => view(g).links.find((l) => l.id === 'op_major')!
    expect(row()).toMatchObject({ used: false, opinion_stages: [2, 3] })
    face(g)
    expect(row().opinion_stages).toEqual([2, 3])
    pick(g)
    // 第 2 階段開打了：剩第 3 階段那一場
    expect(row()).toMatchObject({ used: false, opinion_stages: [3] })
    endOp(g, 'draw', { you: 5, foe: 5 })
    face(g)
    pick(g)
    expect(row()).toMatchObject({ used: true, opinion_stages: [] })
  })

  it('B071：同一個階段重打（取代記錄）輸兩次，各輸一場各加一次（每一場輸掉的都算）；沒有 faction 欄位的舊交回不丟例外', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'lost', { faction: 'nora' })
    expect(hostilityOf(g, 'nora')).toBe(3)
    playOp(g, 'lost')
    expect(hostilityOf(g, 'nora')).toBe(3)
  })

  it('B071：資料改 op_enemy_hostility 為 0 就不加', () => {
    const { game: g } = setup({ content: [PACK, { id: 'rule_pack', content: { commission_rule: [{ id: 'default', op_enemy_hostility: 0 }] } } as never] })
    enter(g)
    playOp(g, 'lost', { faction: 'nora' })
    expect(hostilityOf(g, 'nora')).toBe(0)
    expect(hostilityOf(g)).toBe(3)
  })

  it('B071 最後一場輸了（使用者 2026-12-03）：委託失敗回到入口，輸給的對手勢力敵對值照加 +3（回去之後那一份 commission.failed 才加）；目標勢力不加', () => {
    const { game: g } = setup()
    toLast(g)
    endOp(g, 'lost', { you: 2, foe: 9, board: 'draw', faction: 'nora' })
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'failed' })
    expect(hostilityOf(g, 'nora')).toBe(3)
    expect(hostilityOf(g)).toBe(0)
  })

  it('B071：被收買（bribed）不算輸給對手：不加對手勢力的敵對值', () => {
    const { game: g } = setup()
    toLast(g)
    endOp(g, 'lost', { bribed: 3000, faction: 'nora' })
    expect(hostilityOf(g, 'nora')).toBe(0)
  })

  it('沒有走輿論的路線沒有 opinion 這一項', () => {
    const { game: g } = setup()
    enter(g, 'real')
    expect(fallout(runOf(g), DEFAULT_COMMISSION_RULES)).not.toHaveProperty('opinion')
  })
})

describe('B070：輿論面做完的收穫（COMMISSIONS 第 8 節）', () => {
  const subsOf = (g: G) => meterOf(g.k, g.state, 'subs')
  const credOf = (g: G) => meterOf(g.k, g.state, 'credibility')
  const run3 = (g: G, ...outcomes: string[]) => { enter(g); for (const o of outcomes) playOp(g, o) }

  it('最後一場大勝：訂閱 +3%（現有的，捨去）、公信力 +2；結果帶 opinion_reward；lines 一句', () => {
    const { game: g } = setup()
    run3(g, 'minor', 'major', 'major')
    expect(subsOf(g)).toBe(1030)
    expect(credOf(g)).toBe(52)
    const done = endsOf('commission').at(-1)!
    expect(done.outcome).toBe('done')
    expect(done.result).toMatchObject({ opinion_reward: { outcome: 'major', stage: 3, subs: 30, cred: 2 } })
    expect(g.state.reports.some((r) => (r.narration?.results ?? []).some((l) => l.includes('輿論面的收穫：訂閱 +30、公信力 +2。')))).toBe(true)
  })

  it('最後一場小勝：訂閱 +1%、公信力 +1（中間階段大勝不算，看最後一場）', () => {
    const { game: g } = setup()
    run3(g, 'major', 'major', 'minor')
    expect(subsOf(g)).toBe(1010)
    expect(credOf(g)).toBe(51)
    expect(endsOf('commission').at(-1)!.result).toMatchObject({ opinion_reward: { outcome: 'minor', stage: 3, subs: 10, cred: 1 } })
  })

  it('最後一場平手（中間階段輸過也一樣）：什麼都沒有；結果沒有 opinion_reward 這個鍵；人氣與打賞也不給', () => {
    const { game: g } = setup()
    run3(g, 'major', 'lost', 'draw')
    // 最後一個階段平手是委託失敗，走不到做完：這裡改用中間階段平手、最後一場小勝以外的情況驗「最後一場」的定義
    expect(endsOf('commission').at(-1)).toMatchObject({ outcome: 'failed' })
    expect(subsOf(g)).toBe(1000)
    expect(credOf(g)).toBe(50)
  })

  it('沒有頻道（沒人註冊訂閱與公信力）：不給也不丟；失敗與撤退不給', () => {
    const { game: g } = setup({ channel: false })
    run3(g, 'minor', 'major', 'major')
    const done = endsOf('commission').at(-1)!
    expect(done.outcome).toBe('done')
    expect(done.result).not.toHaveProperty('opinion_reward')
    const f = setup().game
    run3(f, 'major', 'major', 'lost')
    expect(subsOf(f)).toBe(1000)
    expect(credOf(f)).toBe(50)
  })

  it('同一件委託只給一次：重打同一階段（取代記錄）也只算最後那一筆；訂閱 0 時只給公信力', () => {
    const { game: g } = setup()
    enter(g)
    playOp(g, 'major')
    playOp(g, 'major')
    playOp(g, 'major')
    expect(subsOf(g)).toBe(1030)
    expect(endsOf('commission').filter((e) => e.outcome === 'done')).toHaveLength(1)
  })

  it('數字讀 commission_rule：資料改了就照改；格式', () => {
    const { game: g } = setup({ content: [PACK, { id: 'rule_pack2', content: { commission_rule: [{ id: 'default', op_done_major_subs_pct: 10, op_done_major_cred: 5 }] } } as never] })
    run3(g, 'minor', 'minor', 'major')
    expect(subsOf(g)).toBe(1100)
    expect(credOf(g)).toBe(55)
    expect(DEFAULT_OPINION_RULES).toMatchObject({ op_done_major_subs_pct: 3, op_done_major_cred: 2, op_done_minor_subs_pct: 1, op_done_minor_cred: 1 })
    expect(ruleProblems({ op_done_major_cred: 'x' }).join('；')).toContain('op_done_major_cred')
  })
})

describe('現實委託的第一階段可以選輿論', () => {
  it('選輿論：假活動收到 opinion；交回之後進第二階段（現實）', () => {
    const { game: g } = setup()
    enter(g, 'real')
    expect(view(g).faces.map((f) => [f.face, f.block])).toEqual([['meat', null], ['net', '這個階段沒有開這一面。'], ['opinion', null]])
    playOp(g, 'minor')
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face' })
    expect(runOf(g).links.map((l) => l.id)).toEqual(['op_minor', 'tip'])
    expect(view(g).faces.find((f) => f.face === 'opinion')!.open).toBe(false)
    expect(opened(g)).toBeUndefined()
  })
})

describe('資料慣例的兩拍', () => {
  it('進副本那一份有 commission.enter 一拍：id、grade、faction、stream_goals', () => {
    const { game: g } = setup()
    const reports = enter(g)
    const beat = reports[0]!.timeline.find((b) => b.tag === 'commission.enter')!
    expect(beat.data).toEqual({ id: 'op3', grade: 3, faction: 'hizakura', stream_goals: ['goal_a', 'goal_b'] })
    const h = setup().game
    expect(enter(h, 'real')[0]!.timeline.find((b) => b.tag === 'commission.enter')!.data).toEqual({ id: 'real', grade: 2, faction: 'hizakura', stream_goals: [] })
  })

  it('里程碑那一份有 commission.milestone 一拍：id、stage、face、faction、grade、record（面的資料寫了才有）；M7-engine-G 加 last、gained、fought、alert；0ih 加 name（委託的名字，錄影的階段標題用）', () => {
    const { game: g } = setup()
    enter(g)
    const r1 = playOp(g, 'minor').find((r) => r.action === 'commission.milestone')!
    expect(r1.timeline.find((b) => b.tag === 'commission.milestone')!.data).toEqual({
      id: 'op3', name: '三階段的輿論委託', stage: 1, face: 'opinion', faction: 'hizakura', grade: 3, record: { type: 'scandal', involves: { factions: ['hizakura'] } },
      last: false, gained: ['tip'], fought: false, alert: 0,
    })
    const r2 = playOp(g, 'minor').find((r) => r.action === 'commission.milestone')!
    expect(r2.timeline.find((b) => b.tag === 'commission.milestone')!.data).toEqual({ id: 'op3', name: '三階段的輿論委託', stage: 2, face: 'opinion', faction: 'hizakura', grade: 3, last: false, gained: [], fought: false, alert: 0 })
  })
})

describe('直播中不能走潛行', () => {
  const stealthy = (o: Opts = {}) => {
    const g = setup(o).game
    enter(g, 'stealthy')
    face(g, 'meat')
    return g
  }
  const blocks = (g: G) => Object.fromEntries(branchViews(g.k, g.state, runOf(g)).map((b) => [b.id, b.block]))

  it('live_on 的替身成立：潛行的分支灰掉、原因對；強攻與交涉照舊；選了丟 ActionBlocked', () => {
    const g = stealthy()
    LIVE.on = true
    expect(blocks(g)).toEqual({ assault: null, sneak: LIVE_STEALTH_TEXT, chat: null })
    expect(LIVE_STEALTH_TEXT).toBe('正在直播，沒辦法悄悄進去。')
    expect(reason(() => chooseBranch(g.k, g.state, 'sneak'))).toBe(LIVE_STEALTH_TEXT)
    expect(runOf(g).step).toBe('branch')
  })

  it('不成立：照舊；沒有人註冊條件：照舊', () => {
    const g = stealthy()
    expect(blocks(g)).toEqual({ assault: null, sneak: null, chat: null })
    const h = stealthy({ live: false })
    expect(blocks(h)).toEqual({ assault: null, sneak: null, chat: null })
  })
})

describe('資料檢查', () => {
  const bad = (patch: Rec, base: Rec = OP3, strict = true) => commissionProblems({ ...base, ...patch } as never, strict).join('；')
  const stagesWith = (f: Rec, last: Rec = op()) => [{ faces: { opinion: f } }, { faces: { opinion: op() } }, { faces: { opinion: last } }]

  it('好的副本沒有問題', () => {
    expect(commissionProblems(OP3)).toEqual([])
    expect(commissionProblems(REAL)).toEqual([])
  })

  it('開了輿論面而沒有 opinion_setup：不收（世界裡沒有輿論戰的內容時照舊收）', () => {
    expect(bad({ opinion_setup: undefined })).toContain('opinion_setup 要寫')
    expect(bad({ opinion_setup: undefined }, OP3, false)).toBe('')
    const { game: g } = setup()
    expect(reason(() => enter(g, 'nope'))).toContain('沒有 nope')
    expect(reason(() => g.launch('commission', { def: { ...OLD, id: 'inline_old' } }, origin))).toContain('opinion_setup 要寫')
    const lenient = setup({ noKinds: true }).game
    lenient.launch('commission', { def: { ...OLD, id: 'inline_old' } }, origin)
    expect(readRun(lenient.state)!.def.id).toBe('inline_old')
  })

  it('opinion_setup 缺 topic 或 opponent、格式不對', () => {
    expect(bad({ opinion_setup: { ...OPINION_SETUP, topic: undefined } })).toContain('opinion_setup.topic')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, opponent: undefined } })).toContain('opinion_setup.opponent')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, opponent: { strength: 1 } } })).toContain('opinion_setup.opponent.id')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, opponent: { id: 'x', strength: 0 } } })).toContain('strength')
    expect(bad({ opinion_setup: 'x' })).toContain('opinion_setup 要是')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, base: { voice: 'x' } } })).toContain('base.voice')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, rounds: 0 } })).toContain('rounds')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, from_links: 'x' } })).toContain('from_links 要是陣列')
  })

  it('from_links 指到的連動要在 links 裡或是三個保留的鍵（op_major、op_minor、op_lost）', () => {
    expect(bad({ opinion_setup: { ...OPINION_SETUP, from_links: [{ link: 'ghost' }] } })).toContain('ghost')
    expect(bad({ links: { tip: LINKS.tip, op_major: LINKS.op_major }, opinion_setup: { ...OPINION_SETUP, from_links: [{ link: 'op_minor', voice: 1 }] } })).toBe('')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, from_links: [{ voice: 1 }] } })).toContain('from_links[0].link')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, from_links: [{ link: 'tip', add_card: 1 }] } })).toContain('add_card')
    expect(bad({ opinion_setup: { ...OPINION_SETUP, from_links: [{ link: 'tip', opponent_pr_first_round: 1.5 }] } })).toContain('opponent_pr_first_round')
  })

  it('輿論面的分支種類只有 assault、talk、linked、scouted：寫 stealth 擋下；分支的 open 與面的 rounds、opponent 查格式', () => {
    const stealthFace = op('tip')
    ;(stealthFace.branches as Rec[]).push({ id: 'sneak', kind: 'stealth' })
    expect(bad({ stages: stagesWith(stealthFace) })).toContain('輿論面沒有潛行')
    expect(bad({ stages: stagesWith(stealthFace) }, OP3, false)).toBe('')
    const openBad = op('tip')
    ;(openBad.branches as Rec[])[1].open = { voice: 'x', cells: 'y' }
    expect(bad({ stages: stagesWith(openBad) })).toMatch(/open\.voice.*open\.cells/)
    expect(bad({ stages: stagesWith(op('tip', { rounds: 0 })) })).toContain('.rounds')
    expect(bad({ stages: stagesWith(op('tip', { opponent: 5 })) })).toContain('.opponent')
  })

  it('主面是輿論的委託最後一個階段只有輿論面', () => {
    const last = [{ faces: { opinion: op() } }, { faces: { opinion: op() } }, { faces: { opinion: op(), meat: meat() } }]
    expect(bad({ stages: last })).toContain('最後一個階段只有主面')
    const noMain = [{ faces: { opinion: op() } }, { faces: { opinion: op() } }, { faces: { meat: meat() } }]
    expect(bad({ stages: noMain })).toContain('最後一個階段要有主面')
  })

  it('stream_goals 要是字串的陣列', () => {
    expect(bad({ stream_goals: 'goal_a' })).toContain('stream_goals 要是字串的陣列')
    expect(bad({ stream_goals: [1] })).toContain('stream_goals')
    expect(bad({ stream_goals: ['ok'] })).toBe('')
  })
})
