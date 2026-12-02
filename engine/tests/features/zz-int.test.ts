// 驗收測試：dev/work/M5-fixer-opinion.md（cpp-feature）。中間人生成帶輿論面的委託：主面是輿論的類型、前面的階段可以選輿論的類型；opinion_setup 的骨架、對手的強度、
// 結果連動、直播目標；踩點揭開輿論階段的對手與議題；簡報的提示。
// 規格：COMMISSIONS 第 7 節（★ ◐ ○）、7.1、第 9 節；COMMISSION_TEMPLATES「opinion_setup 的骨架」；OPINION 3.2、5.1；DATA 6.3、9.1；dev/adr/0020 第六節。
// 內容一律是測試自帶的最小假資料：兩種類型（爆料：三階段、主面輿論；暗殺：三階段、主面現實而第一階段可以選輿論）、兩個勢力、一個中間人。
// face.opinion 用假活動登記（不 import opinion）；副本的資料檢查經由 k.content.validate('commission', …)（也直接用 commission 的檢查函式）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { effectCtx, meterOf } from '../../src'
import { commissionFeature, commissionProblems } from '../../src/features/commission'
import { defeatFeature } from '../../src/features/defeat'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import {
  DEFAULT_FIXER_OPINION_RULES, board, buyIntel, eligibleTypes, fixerFeature, fixerOpinionRules, generate, generateTrace, genProblems, go, jobOf, offerProblems, offersFor, opinionRuleProblems, opinionTemplateProblems,
  opponentStrength, registeredFaces, ruleProblems, scoutView, typeProblems,
} from '../../src/features/fixer'
import type { FixerEntry, Offer } from '../../src/features/fixer'
import { opinionFeature, faceStartPreview } from '../../src/features/opinion'
import { securityFeature } from '../../src/features/security'
import { summonsFeature } from '../../src/features/summons'
import { TEST_COMBAT, makeGame, testWeapon } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = [
  { id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }, { id: 'composure', attr: 'resolve' }, { id: 'stealth', attr: 'reflex' }, { id: 'negotiate', attr: 'charm' },
  { id: 'seduce', attr: 'charm' }, { id: 'perform', attr: 'charm' }, { id: 'mechanics', attr: 'tech' }, { id: 'interface', attr: 'intellect' }, { id: 'athletics', attr: 'body' },
  { id: 'investigate', attr: 'intellect' }, { id: 'streetwise', attr: 'intellect' },
].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = ['f_a', 'f_b'].map((id) => ({ id, name: `勢力${id}`, short: `${id}社`, class: 'corp' }))
const enemy = (id: string, rank: string, faction: string): Rec => ({
  id, name: `${faction}的${rank}`, desc: '測試用的敵人。', faction, rank, grades: [1, 5], kind: 'human', mods: { hp: 0.5, evade: -30, attack: -8 },
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
})
const ENEMIES = (['f_a', 'f_b'] as const).flatMap((f) => (['minion', 'elite', 'boss'] as const).map((r) => enemy(`en_${f}_${r}`, r, f)))

const room = (sheet: string): Rec => ({
  id: sheet, name: '小房間', size: [9, 5],
  layout: ['####E####', '#..1.G..#', 'E...T...E', '#..2....#', '###X#####'],
  zones: ['####a####', '#aaaaaaa#', 'aaaaaaaaa', '#aaaaaaa#', '###a#####'],
  cells: [
    { id: 'E1', at: [4, 0], mark: 'E', kind: 'front', name: '北門' }, { id: 'E2', at: [0, 2], mark: 'E', kind: 'back', name: '西門' }, { id: 'E3', at: [8, 2], mark: 'E', kind: 'side', name: '東門' },
    { id: 'G1', at: [5, 1], mark: 'G', name: '守衛的位置' }, { id: 'T1', at: [4, 2], mark: 'T', name: '目標' }, { id: 'X1', at: [3, 4], mark: 'X', name: '撤離點' },
  ],
  spots: [{ id: '!1', at: [3, 1], cover: 'dense' }, { id: '!2', at: [3, 3], cover: 'medium' }],
})
const TYPE_IDS = ['t_expose', 't_hit', 't_douse', 't_white', 't_smear', 't_frame', 't_bare', 't_pure']
const MAP = { id: 'map_room', kind: 'room', size: [9, 5], fits: TYPE_IDS, district_weight: {}, sheets: [room('room_a')] }

const OPINION_EXPOSE = {
  topic_kind: 'ignite', scores: 'preset_mass', base: { voice: 1, wind: 0, cells: ['relay'] },
  from_links: [
    { link: 'lk_foot', voice: 3 }, { link: 'lk_mail', add_card: 'card_inside_scoop' }, { link: 'lk_buzz', wind: 1 }, { link: 'lk_unused', voice: 9 },
    { link: 'op_major', cells: ['wall'], voice: 2 }, { link: 'op_minor', voice: 2 }, { link: 'op_lost', wind: -2 },
  ],
  results: { major: { type: 'open', name: '大勝的餘威' }, minor: { type: 'open', name: '小勝的口碑' }, lost: { type: 'open', name: '輸了的傳聞' } },
}
/** 爆料：主面輿論，三個階段；第二階段可以選輿論（先放風聲）。 */
const TYPE_EXPOSE = {
  id: 't_expose', name: '爆料', main: 'opinion', decisive: { kind: 'fight' },
  stages: [
    { name: '找證據', faces: ['meat'] },
    { name: '查證，或先放風聲', faces: ['meat', 'opinion'] },
    { name: '輿論戰', faces: ['opinion'] },
  ],
  extra: [{ name: '保護消息來源', faces: ['meat', 'opinion'] }, { name: '第二個來源', faces: ['meat'] }],
  branches: { stealth: 'stealth', talk: 'negotiate' },
  brief: '替{fixer}把{faction}的事爆出來，地點在{place}。',
  gives: { meat: ['lk_foot', 'lk_mail'], opinion: ['lk_buzz'] },
  opinion: OPINION_EXPOSE,
  stream_goals: ['goal_a', 'goal_b', 'goal_c', 'goal_d'],
}
/** 暗殺：主面現實，三個階段；第一階段可以選輿論（把他引到公開場合，短戰）。 */
const TYPE_HIT = {
  id: 't_hit', name: '暗殺', main: 'meat', decisive: { kind: 'take', at: 'T' },
  stages: [
    { name: '找到他', faces: ['meat', 'opinion'] },
    { name: '靠近他', faces: ['meat'] },
    { name: '動手', faces: ['meat'] },
  ],
  extra: [{ name: '他的護衛', faces: ['meat'] }, { name: '最後一道門', faces: ['meat'] }],
  branches: { stealth: 'stealth', talk: 'negotiate' },
  brief: '替{fixer}處理{faction}在{district}的一個人，地點在{place}。',
  gives: { meat: ['lk_key', 'lk_door'], opinion: ['lk_lured'] },
  opinion: { topic_kind: 'smear', scores: 'preset_street', from_links: [{ link: 'lk_lured', voice: 2 }], results: { lost: { type: 'open', name: '輸了的傳聞' } } },
}
const opinionVariant = (id: string, over: Rec): Rec => ({ ...TYPE_EXPOSE, id, name: id, stream_goals: undefined, opinion: { ...OPINION_EXPOSE, ...over } })
/** 滅火（守方）、洗白（守方）、抹黑、嫁禍（指定一格）：同一個骨架換議題類型。 */
const TYPE_DOUSE = opinionVariant('t_douse', { topic_kind: 'douse', scores: undefined })
const TYPE_WHITE = opinionVariant('t_white', { topic_kind: 'whitewash', scores: undefined })
const TYPE_SMEAR = opinionVariant('t_smear', { topic_kind: 'smear', scores: undefined })
const TYPE_FRAME = opinionVariant('t_frame', { topic_kind: 'frame', scores: undefined, target_cell: 'tape' })
/** 第一個與最後一個階段都只有輿論面：沒登記 face.opinion 時第一階段沒有面可選，這一型這一次不生 */
const TYPE_PURE = {
  ...TYPE_EXPOSE, id: 't_pure', name: '純輿論', stream_goals: undefined,
  stages: [{ name: '先放風聲', faces: ['opinion'] }, { name: '查證', faces: ['meat', 'opinion'] }, { name: '輿論戰', faces: ['opinion'] }],
  extra: [{ name: '保護消息來源', faces: ['meat', 'opinion'] }, { name: '第二個來源', faces: ['opinion'] }],
}
/** 沒有 opinion 欄的類型：階段列了輿論，但類型組不出 opinion_setup */
const TYPE_BARE = { ...TYPE_HIT, id: 't_bare', name: '沒有輿論欄', opinion: undefined }

const LINKS = [
  { id: 'lk_foot', name: '拍到現場', from: 'meat', to: 'opinion', type: 'open' },
  { id: 'lk_mail', name: '內部郵件', from: 'meat', to: 'opinion', type: 'open' },
  { id: 'lk_buzz', name: '先放風聲', from: 'opinion', to: 'opinion', type: 'open' },
  { id: 'lk_unused', name: '用不到的連動', from: 'meat', to: 'opinion', type: 'open' },
  { id: 'lk_lured', name: '他被引到公開場合', from: 'opinion', to: 'meat', type: 'open' },
  { id: 'lk_key', name: '門禁卡', from: 'meat', to: 'meat', type: 'open' },
  { id: 'lk_door', name: '接管控制節點', from: 'meat', to: 'meat', type: 'ease', effect: { encounter_half: true } },
]
const FIXERS = [
  { id: 'fx_a', name: '帳房', npc: 'npc_a', district: 'glass_shore', kinds: TYPE_IDS, cut: 0.1 },
  { id: 'fx_solo', name: '獨區的帳房', npc: 'npc_a', district: 'solo_d', kinds: TYPE_IDS, cut: 0.1 },
]
const DISTRICTS = [
  { id: 'glass_shore', name: '玻璃岸', grade: 3, blocks: [], factions: ['f_a', 'f_b'] },
  { id: 'solo_d', name: '獨區', grade: 3, blocks: [], factions: ['f_a'] },
]
const DEFEAT = [{ id: 'df_generic', name: '醒在巷子裡', kind: 'generic', factions: [], fails_commission: false, default: true, versions: { default: { text: '你醒來的時候人在巷子裡。', effects: [] } } }]
const GOALS = ['goal_a', 'goal_b', 'goal_c', 'goal_d'].map((id) => ({ id, text: id }))
const OPPONENTS = [{ id: 'pr_fa', name: 'A社的公關室', faction: 'f_a' }]

const ALL_TYPES = [TYPE_EXPOSE, TYPE_HIT, TYPE_DOUSE, TYPE_WHITE, TYPE_SMEAR, TYPE_FRAME, TYPE_BARE, TYPE_PURE]
const pack = (more: Record<string, unknown[]> = {}): ContentPack => ({
  id: 'm5_fixer_opinion',
  content: {
    skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, enemy: ENEMIES as never, special_map: [MAP] as never, district: DISTRICTS as never,
    npc: [{ id: 'npc_a', name: 'npc_a' }] as never, fixer: FIXERS as never, commission_type: ALL_TYPES as never, commission_link: LINKS as never,
    commission_modifier: [{ id: 'md_quiet', name: '安靜的夜', text: '今晚沒有特別的事。', effect: {} }] as never, defeat_event: DEFEAT as never, ...more,
  } as never,
})

const DISTRICT_KIND: Feature = { id: 'test_district', install(k) { k.content.defineKind({ kind: 'district', owner: 'test_district', validate: () => [] }) } }
/** 輿論戰的玩法的替身：登記 face.opinion 這種活動，再定義對手、議題類型、直播目標這幾種內容種類（有 opinion 與 live 的世界裡它們一定有）。 */
const FACE_OPINION: Feature = {
  id: 'test_face_opinion',
  install(k: Kernel) {
    k.activity.define({ kind: 'face.opinion', owner: 'test_face_opinion', order: 50, active: () => null, allow: [], reason: () => '替身活動。' })
  },
}
const KINDS: Feature = {
  id: 'test_kinds',
  install(k: Kernel) {
    for (const kind of ['pr_opponent', 'topic_kind']) k.content.defineKind({ kind, owner: 'test_kinds', validate: () => [] })
  },
}
const GOAL_KIND: Feature = { id: 'test_goal_kind', install(k: Kernel) { k.content.defineKind({ kind: 'stream_goal', owner: 'test_goal_kind', validate: () => [] }) } }
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5, 30)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3, investigate: 3, streetwise: 3, perform: 3 } }

interface Opts { seed?: number; features?: Feature[]; content?: ContentPack[]; rep?: number; opinion?: boolean }
function setup(o: Opts = {}): G {
  const base: Feature[] = [
    DISTRICT_KIND, exploreFeature, enemiesFeature, summonsFeature, defeatFeature, TEST_COMBAT, GEAR as never, securityFeature, commissionFeature, fixerFeature,
    ...(o.opinion === false ? [] : [FACE_OPINION]), ...(o.features ?? []),
  ]
  const g = makeGame({ seed: o.seed, features: base, content: o.content ?? [pack()], pc: STRONG as never }).game
  if (o.rep !== undefined) setRep(g, o.rep)
  return g
}

const sysDraft = (changes: ReportDraft['changes'], action = 'test.setup'): ReportDraft => ({
  kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
function setRep(g: G, n: number): void {
  const r = g.k.effects.resolve([{ kind: 'rep', amount: n - meterOf(g.k, g.state, 'rep'), final: true }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  g.commit(sysDraft(r.changes))
}
const fixerOf = (g: G, id = 'fx_a'): FixerEntry => g.k.content.get('fixer', id) as unknown as FixerEntry
const gen = (g: G, seed: string, type: string, fixerId = 'fx_a'): Offer => {
  const fixer = { ...fixerOf(g, fixerId), kinds: [type] } as FixerEntry
  const o = generate(g.k, g.state, { fixer, seed })
  expect(o, `${type} seed ${seed} 生成不出來`).not.toBeNull()
  return o!
}
type StageDef = { name?: string; faces: Record<string, Rec> }
const stagesOf = (o: Offer): StageDef[] => o.commission.stages as never
const faceKeys = (st: StageDef): string[] => Object.keys(st.faces)
const opinionFaces = (o: Offer): Array<{ stage: number; last: boolean; face: Rec }> => stagesOf(o).flatMap((st, i, all) => (st.faces.opinion ? [{ stage: i + 1, last: i === all.length - 1, face: st.faces.opinion }] : []))
const setupOf = (o: Offer): Rec => o.commission.opinion_setup as Rec
const REPS = [0, 30, 55, 75]
const SEEDS = Array.from({ length: 20 }, (_, i) => `o${i}`)
/** 每一種規模都生成得到：信譽階不同給的規模不同 */
const gamesAllScales = (o: Opts = {}): G[] => REPS.map((rep, i) => setup({ ...o, rep, seed: 100 + i }))
const WITH_KINDS = (): Opts => ({ features: [KINDS], content: [pack({ pr_opponent: OPPONENTS })] })


it('int', () => {
  const g = setup({ rep: 75, opinion: false, features: [opinionFeature as never], content: [pack({ pr_opponent: [{ id: 'pr_fa', name: 'A社', faction: 'f_a', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }] })] })
  console.log('reg', registeredFaces(g.k))
  const seen: string[] = []
  for (const seed of SEEDS.slice(0, 6)) {
    const o = gen(g, seed, 't_expose')
    const last = stagesOf(o).length
    const s = { commission: o.commission.id, stage: last, decisive: true, links: [], opinion: o.commission.opinion_setup, employer: o.commission.employer } as never
    const pv = faceStartPreview(g.k, g.state, s)
    seen.push(`${o.commission.target_faction} ${(o.commission.opinion_setup as any).opponent.id} block=${pv.block} foe=${JSON.stringify(pv.foe)} rounds=${pv.rounds}`)
    const o2 = gen(g, seed, 't_douse')
    const s2 = { commission: o2.commission.id, stage: stagesOf(o2).length, decisive: true, links: [], opinion: o2.commission.opinion_setup, employer: o2.commission.employer } as never
    const pv2 = faceStartPreview(g.k, g.state, s2)
    seen.push(`douse ${o2.commission.target_faction} ${(o2.commission.opinion_setup as any).opponent.id} block=${pv2.block} foe=${JSON.stringify(pv2.foe)} topic=${JSON.stringify(pv2.topic)}`)
    const o3 = gen(g, seed, 't_frame')
    const pv3 = faceStartPreview(g.k, g.state, { commission: o3.commission.id, stage: stagesOf(o3).length, decisive: true, links: [], opinion: o3.commission.opinion_setup } as never)
    seen.push(`frame block=${pv3.block}`)
  }
  console.log(seen.join('\n'))
})
