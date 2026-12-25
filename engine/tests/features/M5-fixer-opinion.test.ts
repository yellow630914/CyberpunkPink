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
import { faceStartPreview, opinionFeature } from '../../src/features/opinion'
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

// ===================================================================================================================
// 哪些類型生得出來
// ===================================================================================================================

describe('有沒有登記 face.opinion', () => {
  it('沒登記：爆料等主面是輿論的類型不列；暗殺的第一階段沒有輿論面；沒有類型欄位的類型也一樣', () => {
    const g = setup({ rep: 75, opinion: false })
    expect(registeredFaces(g.k)).toEqual(['meat'])
    const ids = eligibleTypes(g.k, fixerOf(g)).map((t) => t.id).sort()
    expect(ids).toEqual(['t_bare', 't_hit'])
    // 第一個階段只剩零個面的類型（純輿論）這一次不生
    expect(ids).not.toContain('t_pure')
    for (const type of ids) {
      for (const seed of SEEDS) {
        const o = gen(g, seed, type)
        expect(opinionFaces(o), `${type} ${seed}`).toEqual([])
        expect(o.commission.opinion_setup).toBeUndefined()
        expect(commissionProblems(o.commission as never)).toEqual([])
      }
    }
    // 桌面上也只有現實的
    for (let day = 0; day < 8; day++) for (const o of offersFor(g.k, g.state, fixerOf(g), day)) expect(o.commission.main).toBe('meat')
    for (const r of board(g.k, g.state, 'fx_a').offers) expect(r.offer.commission.main).toBe('meat')
  })

  it('登記之後：爆料等主面輿論的類型抽得到、暗殺的第一階段有輿論面；沒有 opinion 欄的類型階段還是拿掉輿論', () => {
    const g = setup({ rep: 75 })
    expect(registeredFaces(g.k)).toEqual(['meat', 'opinion'])
    expect(eligibleTypes(g.k, fixerOf(g)).map((t) => t.id).sort()).toEqual(['t_bare', 't_douse', 't_expose', 't_frame', 't_hit', 't_pure', 't_smear', 't_white'])
    let hitWith = 0
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_hit')
      expect(faceKeys(stagesOf(o)[0]!)).toEqual(['meat', 'opinion'])
      hitWith += opinionFaces(o).length
      expect(opinionFaces(gen(g, seed, 't_bare')), 'bare').toEqual([])
    }
    expect(hitWith).toBeGreaterThan(0)
  })
})

// ===================================================================================================================
// 爆料：主面是輿論
// ===================================================================================================================

describe('爆料：主面是輿論的三階段', () => {
  it('最後一個階段只有輿論面、rounds 是 6；沒有遭遇與目標；opinion_setup 對、links 有 op_major；過副本的資料檢查', () => {
    for (const g of gamesAllScales()) {
      for (const seed of SEEDS) {
        const o = gen(g, seed, 't_expose')
        expect(offerProblems(o)).toEqual([])
        expect(commissionProblems(o.commission as never)).toEqual([])
        expect(g.k.content.validate('commission', [o.commission])).toEqual([])
        expect(o.commission.main).toBe('opinion')
        const st = stagesOf(o)
        const last = st.at(-1)!
        expect(faceKeys(last)).toEqual(['opinion'])
        expect(last.faces.opinion!.rounds).toBe(6)
        expect(last.faces.opinion!.encounter).toBeUndefined()
        expect(last.faces.opinion!.goal).toBeUndefined()
        const s = setupOf(o)
        expect(s.topic.kind).toBe('ignite')
        expect(s.topic.id).toBe(`tp_${o.commission.id}`)
        expect(s.topic.rounds).toBe(6)
        expect(s.topic.involves.factions).toEqual([o.commission.target_faction])
        expect(s.topic.involves.types).toEqual(['crime', 'scandal'])
        expect(s.topic.scores).toEqual({ kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 })
        const links = o.commission.links as Rec
        expect(links.op_major).toEqual({ type: 'open', name: '大勝的餘威' })
        expect(Object.keys(links)).toEqual(expect.arrayContaining(['op_major', 'op_minor', 'op_lost']))
        expect(s.base).toEqual({ voice: 1, wind: 0, cells: ['relay'] })
        // 開場表：模板寫的結果連動留著、拿不到的連動（lk_unused）拿掉、拿得到的連動留著
        const fl = (s.from_links as Array<{ link: string }>).map((l) => l.link)
        expect(fl).toContain('op_major')
        expect(fl).not.toContain('lk_unused')
        for (const id of fl) expect(Object.keys(links)).toContain(id)
        // 每個輿論面：沒有潛行；有強攻；交涉照模板；rounds 最後 6 其餘 4
        for (const { last: isLast, face } of opinionFaces(o)) {
          const kinds = (face.branches as Array<{ kind: string }>).map((b) => b.kind)
          expect(kinds).not.toContain('stealth')
          expect(kinds[0]).toBe('assault')
          expect(kinds.filter((x) => x === 'talk')).toHaveLength(1)
          expect(face.rounds).toBe(isLast ? 6 : 4)
        }
      }
    }
  })

  it('輿論的階段多的時候（中型、大型）前面的短戰對手強度比決定性那一場少 1（下限 1），蓋在面的 opponent 上', () => {
    let short = 0
    for (const g of gamesAllScales()) {
      for (const seed of SEEDS) {
        const o = gen(g, seed, 't_expose')
        const main = setupOf(o).opponent.strength as number
        for (const { last, face } of opinionFaces(o)) {
          if (last) { expect(face.opponent).toBeUndefined(); continue }
          short += 1
          const lower = Math.max(1, main - 1)
          if (lower === main) expect(face.opponent).toBeUndefined()
          else expect(face.opponent).toEqual({ strength: lower })
        }
      }
    }
    expect(short).toBeGreaterThan(0)
  })

  it('同一個種子生成兩次一樣；二十個不同的種子都過 commission 的資料檢查，換種子結果不同', () => {
    const g = setup({ rep: 55 })
    for (const seed of SEEDS) expect(gen(g, seed, 't_expose')).toEqual(gen(g, seed, 't_expose'))
    const all = SEEDS.map((s) => JSON.stringify(gen(g, s, 't_expose').commission))
    expect(new Set(all).size).toBeGreaterThan(5)
    for (const seed of SEEDS) {
      const t = generateTrace(g.k, g.state, { fixer: { ...fixerOf(g), kinds: ['t_expose'] } as FixerEntry, seed })
      expect(t.tries[0], seed).toBeNull()
      expect(g.k.content.validate('commission', [t.offer!.commission])).toEqual([])
    }
  })

  it('生成的結果不改狀態；連動開的路（linked）與踩點開的路（scouted）長在輿論面上，踩點的路帶 open', () => {
    const g = setup({ rep: 75 })
    const before = JSON.stringify(g.state)
    let linked = 0
    let scouted = 0
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_expose')
      for (const { stage, face } of opinionFaces(o)) {
        for (const b of face.branches as Array<{ id: string; kind: string; need?: Rec; open?: Rec; entry?: string }>) {
          expect(b.entry).toBeUndefined()
          if (b.kind === 'linked') { linked += 1; expect(b.id).toBe(`via_${b.need!.link}`); expect(Object.keys(o.commission.links as Rec)).toContain(b.need!.link) }
          if (b.kind === 'scouted') { scouted += 1; expect(b.open).toEqual({ voice: 2 }); expect(b.need).toEqual({ scouted: `route_s${stage}` }) }
        }
      }
      // 每一個「路」類的未知，揭開的鍵都對得到一個 scouted 分支
      const keys = new Set<string>()
      for (const st of stagesOf(o)) for (const f of Object.values(st.faces)) for (const b of (f.branches ?? []) as Array<{ kind: string; need?: { scouted?: string } }>) if (b.kind === 'scouted') keys.add(b.need!.scouted!)
      for (const u of o.unknowns.filter((x) => x.cat === 'path')) expect(keys.has((u.reveal as { branch: string }).branch)).toBe(true)
    }
    expect(linked).toBeGreaterThan(0)
    expect(scouted).toBeGreaterThan(0)
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('輿論面的 gives 是模板寫的連動；前面階段的輿論面 gives 對得到 links', () => {
    const g = setup({ rep: 75 })
    let gave = 0
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_expose')
      for (const { face } of opinionFaces(o)) {
        if (face.gives === undefined) continue
        gave += 1
        expect(face.gives).toBe('lk_buzz')
        expect(Object.keys(o.commission.links as Rec)).toContain('lk_buzz')
      }
    }
    expect(gave).toBeGreaterThan(0)
  })
})

// ===================================================================================================================
// 暗殺：主面現實，第一階段可以選輿論
// ===================================================================================================================

describe('暗殺：前面的階段可以選輿論', () => {
  it('第一階段的輿論面 rounds 是 4、gives 是模板寫的連動、沒有潛行；副本過檢查；對手強度是短戰的', () => {
    let gave = 0
    for (const g of gamesAllScales()) {
      for (const seed of SEEDS) {
        const o = gen(g, seed, 't_hit')
        expect(commissionProblems(o.commission as never)).toEqual([])
        expect(g.k.content.validate('commission', [o.commission])).toEqual([])
        const op = opinionFaces(o)
        expect(op.length).toBeGreaterThan(0)
        for (const { face, last } of op) {
          expect(last).toBe(false)
          expect(face.rounds).toBe(4)
          expect((face.branches as Array<{ kind: string }>).map((b) => b.kind)).not.toContain('stealth')
          if (face.gives !== undefined) { gave += 1; expect(face.gives).toBe('lk_lured') }
        }
        const s = setupOf(o)
        expect(s.topic.kind).toBe('smear')
        expect(s.topic.rounds).toBe(4)
        expect(s.topic.involves.types).toEqual(['scandal', 'intimate'])
        expect(s.topic.scores.whisper).toBe(3)
        expect(s.opponent.strength).toBe(opponentStrength(DEFAULT_FIXER_OPINION_RULES, o.commission.grade as number, { large: o.commission.scale === 'large', short: true }))
        // 只有模板寫的 lost 結果連動
        expect(Object.keys(o.commission.links as Rec).filter((x) => x.startsWith('op_'))).toEqual(['op_lost'])
        // 現實面不受影響：每一個現實面有入口、守備、地圖
        for (const st of stagesOf(o)) { expect(st.faces.meat!.map).toBe('map_room'); expect(st.faces.meat!.encounter).toBeDefined() }
        // 最後一個階段只有現實，goal 還是取走的目標
        expect(stagesOf(o).at(-1)!.faces.meat!.goal).toEqual({ kind: 'take', at: 'T1' })
      }
    }
    expect(gave).toBeGreaterThan(0)
  })

  it('沒有輿論面的類型（階段沒列輿論）與有沒有登記 face.opinion 無關：同一個種子一模一樣', () => {
    const noOp = { ...TYPE_HIT, id: 't_hit', stages: TYPE_HIT.stages.map((s) => ({ ...s, faces: s.faces.filter((f) => f !== 'opinion') })), gives: { meat: ['lk_key', 'lk_door'] }, opinion: undefined }
    const content = [pack({ commission_type: [noOp] })]
    const a = setup({ rep: 55, content, opinion: false })
    const b = setup({ rep: 55, content })
    for (const seed of SEEDS) expect(gen(a, seed, 't_hit').commission).toEqual(gen(b, seed, 't_hit').commission)
  })
})

// ===================================================================================================================
// 議題與對手
// ===================================================================================================================

describe('對手的強度', () => {
  const R = DEFAULT_FIXER_OPINION_RULES
  it('等級 I、III、V 是 1、2、3（I～II 是 1、III～IV 是 2）', () => {
    expect([1, 2, 3, 4, 5].map((g) => opponentStrength(R, g, { large: false, short: false }))).toEqual([1, 1, 2, 2, 3])
  })
  it('大型 +1 夾在 3；短戰 −1 夾在 1；兩個同時：先加再減', () => {
    expect([1, 2, 3, 4, 5].map((g) => opponentStrength(R, g, { large: true, short: false }))).toEqual([2, 2, 3, 3, 3])
    expect([1, 2, 3, 4, 5].map((g) => opponentStrength(R, g, { large: false, short: true }))).toEqual([1, 1, 1, 1, 2])
    expect([1, 2, 3, 4, 5].map((g) => opponentStrength(R, g, { large: true, short: true }))).toEqual([1, 1, 2, 2, 2])
  })
  it('規則可以換（資料 fixer_rule/default 的 opinion 欄）：表、加減、上下限', () => {
    const g = setup({ content: [pack({ fixer_rule: [{ id: 'default', opinion: { strength: [2, 2, 2, 3, 3], large_plus: 0, short_minus: 2, strength_min: 1, strength_max: 3 } }] })] })
    const r = fixerOpinionRules(g.k)
    expect(r.strength).toEqual([2, 2, 2, 3, 3])
    expect(opponentStrength(r, 4, { large: true, short: false })).toBe(3)
    expect(opponentStrength(r, 4, { large: false, short: true })).toBe(1)
  })
  it('生成的副本：opinion_setup.opponent.strength 照等級、規模、主面（主面輿論是決定性那一場；其餘是短戰）', () => {
    for (const type of ['t_expose', 't_hit'] as const) {
      const seen = new Set<string>()
      for (const g of gamesAllScales()) {
        for (const seed of SEEDS) {
          const o = gen(g, seed, type)
          const want = opponentStrength(R, o.commission.grade as number, { large: o.commission.scale === 'large', short: type === 't_hit' })
          expect(setupOf(o).opponent.strength, `${type} ${seed}`).toBe(want)
          seen.add(`${o.commission.grade}/${o.commission.scale}/${want}`)
        }
      }
      expect(seen.size).toBeGreaterThan(3)
    }
  })
  it('沒有 pr_opponent 這種內容、或找不到勢力對得上的：寫 pr_generic；有對得上勢力的就用它的 id（只認目標勢力）', () => {
    const plain = setup({ rep: 55 })
    for (const seed of SEEDS) expect(setupOf(gen(plain, seed, 't_expose')).opponent.id).toBe('pr_generic')
    const g = setup({ rep: 55, ...WITH_KINDS() })
    let fa = 0
    let fb = 0
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_expose')
      if (o.commission.target_faction === 'f_a') { fa += 1; expect(setupOf(o).opponent.id).toBe('pr_fa') } else { fb += 1; expect(setupOf(o).opponent.id).toBe('pr_generic') }
      expect(g.k.content.validate('commission', [o.commission])).toEqual([])
    }
    expect(fa).toBeGreaterThan(0)
    expect(fb).toBeGreaterThan(0)
  })
})

describe('議題', () => {
  it('分數照模板指定的那一列；沒指定照類型的預設（規則表）：爆料與抹黑是大眾議題，滅火與洗白從偶像、大眾或小眾裡挑', () => {
    const R = DEFAULT_FIXER_OPINION_RULES
    const g = setup({ rep: 55 })
    for (const seed of SEEDS) {
      expect(setupOf(gen(g, seed, 't_hit')).topic.scores).toEqual(R.presets.preset_street)
      expect(setupOf(gen(g, seed, 't_smear')).topic.scores).toEqual(R.presets.preset_mass)
      const dous = setupOf(gen(g, seed, 't_douse')).topic.scores
      expect([R.presets.preset_idol, R.presets.preset_mass]).toContainEqual(dous)
      expect([R.presets.preset_idol, R.presets.preset_niche]).toContainEqual(setupOf(gen(g, seed, 't_white')).topic.scores)
    }
    const seen = new Set(SEEDS.map((s) => JSON.stringify(setupOf(gen(g, s, 't_douse')).topic.scores)))
    expect(seen.size).toBe(2)
  })

  it('有 topic_kind 這種內容就先看資料的那一列；沒有的列退回規則表', () => {
    const mine = { kaleido: 0, sakura: 0, nightingale: 0, tape: 0, doujin: 3, fanclub: 0, whisper: 0, wall: 0, relay: 3 }
    const g = setup({ rep: 55, features: [KINDS], content: [pack({ topic_kind: [{ id: 'preset_mass', scores: mine }] })] })
    for (const seed of SEEDS.slice(0, 5)) {
      expect(setupOf(gen(g, seed, 't_expose')).topic.scores).toEqual(mine)
      expect(setupOf(gen(g, seed, 't_hit')).topic.scores).toEqual(DEFAULT_FIXER_OPINION_RULES.presets.preset_street)
    }
  })

  it('每一種議題類型都生成得出來並過檢查；嫁禍帶 target_cell；類型照模板', () => {
    const g = setup({ rep: 75 })
    const want: Record<string, string> = { t_smear: 'smear', t_douse: 'douse', t_white: 'whitewash', t_frame: 'frame', t_expose: 'ignite', t_hit: 'smear' }
    const types: Record<string, string[]> = { t_smear: ['scandal', 'intimate'], t_douse: ['scandal'], t_white: ['scandal'], t_frame: ['scandal', 'intimate'], t_expose: ['crime', 'scandal'] }
    for (const [type, kind] of Object.entries(want)) {
      for (const seed of SEEDS.slice(0, 8)) {
        const o = gen(g, seed, type)
        expect(g.k.content.validate('commission', [o.commission]), `${type} ${seed}`).toEqual([])
        expect(setupOf(o).topic.kind).toBe(kind)
        if (types[type]) expect(setupOf(o).topic.involves.types).toEqual(types[type])
        if (type === 't_frame') expect(setupOf(o).topic.target_cell).toBe('tape')
        else expect(setupOf(o).topic.target_cell).toBeUndefined()
      }
    }
  })

  it('長局第二輪 L12 ⑧：守方與簡報寫了 {employer} 的，簡報與議題名稱寫委託人；替人拉聲量的叫「造勢」；攻方照舊寫目標', () => {
    // 造勢：同一個 ignite 的類型，只把簡報換成替委託人出面的
    const promote = { ...TYPE_EXPOSE, brief: '{fixer}要替{employer}拉風向；{faction}會跟你搶話題。' }
    const g = setup({ rep: 75, ...WITH_KINDS() })
    const h = setup({ rep: 75, features: [KINDS], content: [pack({ pr_opponent: OPPONENTS, commission_type: ALL_TYPES.map((t) => (t.id === 't_expose' ? promote : t)) })] })
    const nameOf = (id: string): string => String(g.k.content.get('faction', id)!.short)
    for (const seed of SEEDS.slice(0, 6)) {
      for (const [type, word] of [['t_douse', '滅火'], ['t_white', '洗白']] as const) {
        const o = gen(g, seed, type)
        expect(setupOf(o).topic.name, `${type} ${seed}`).toBe(`${word}：${nameOf(o.commission.employer as string)}`)
      }
      const p = gen(h, seed, 't_expose')
      expect(setupOf(p).topic.name).toBe(`造勢：${nameOf(p.commission.employer as string)}`)
      expect(p.brief).toContain(`替${nameOf(p.commission.employer as string)}拉風向；${nameOf(p.commission.target_faction as string)}會跟你搶話題`)
      const x = gen(g, seed, 't_expose')
      expect(setupOf(x).topic.name).toBe(`引爆：${nameOf(x.commission.target_faction as string)}`)
    }
  })

  it('決定⑦：抽目標時排除中間人自己的勢力；那一區只有他的勢力時照舊；沒有後台的照舊兩個都抽得到', () => {
    const g = setup({ rep: 55 })
    const targets = (backer: string | undefined, fixerId = 'fx_a'): Set<string> => new Set(SEEDS.map((seed) => {
      const { backer: _b, ...rest } = fixerOf(g, fixerId) as FixerEntry & { backer?: string }
      return generate(g.k, g.state, { fixer: { ...rest, kinds: ['t_hit'], ...(backer ? { backer } : {}) } as FixerEntry, seed })!.commission.target_faction as string
    }))
    expect(targets('f_a')).toEqual(new Set(['f_b']))
    expect(targets('f_b')).toEqual(new Set(['f_a']))
    expect(targets(undefined)).toEqual(new Set(['f_a', 'f_b']))
    expect(targets('f_a', 'fx_solo')).toEqual(new Set(['f_a']))
  })

  it('攻方的議題涉及目標勢力；守方（滅火、洗白）涉及委託人的勢力、對手是目標勢力的公關', () => {
    const g = setup({ rep: 75, ...WITH_KINDS() })
    for (const type of ['t_douse', 't_white'] as const) {
      for (const seed of SEEDS) {
        const o = gen(g, seed, type)
        const c = o.commission
        expect(c.employer, `${type} ${seed}`).toBeTypeOf('string')
        expect(c.employer).not.toBe(c.target_faction)
        expect(setupOf(o).topic.involves.factions).toEqual([c.employer])
        expect(setupOf(o).opponent.id).toBe(c.target_faction === 'f_a' ? 'pr_fa' : 'pr_generic')
      }
    }
    for (const type of ['t_expose', 't_smear', 't_frame'] as const) for (const seed of SEEDS) {
      const c = gen(g, seed, type).commission
      expect((c.opinion_setup as Rec).topic.involves.factions).toEqual([c.target_faction])
    }
  })

  it('守方的議題沒有委託人時退回目標勢力（那一區只有一個勢力，沒有別的勢力可以當委託人）', () => {
    const g = setup({ rep: 75 })
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_douse', 'fx_solo')
      expect(o.commission.employer).toBeUndefined()
      expect(setupOf(o).topic.involves.factions).toEqual([o.commission.target_faction])
      expect(g.k.content.validate('commission', [o.commission])).toEqual([])
    }
  })

  it('輿論的抽籤各用自己的亂數：沒有輿論面的委託（打掉輿論欄）不受影響，階段與報酬一樣', () => {
    // 同一個種子，登記與沒登記 face.opinion 的暗殺：除了輿論面，委託人、等級、規模、報酬一樣
    const a = setup({ rep: 55, opinion: false })
    const b = setup({ rep: 55 })
    for (const seed of SEEDS) {
      const oa = gen(a, seed, 't_hit')
      const ob = gen(b, seed, 't_hit')
      expect(oa.commission.employer).toBe(ob.commission.employer)
      expect(oa.commission.target_faction).toBe(ob.commission.target_faction)
    }
  })
})

// ===================================================================================================================
// 直播目標
// ===================================================================================================================

describe('直播目標（stream_goals）', () => {
  it('模板有候選、世界裡有人定義 stream_goal：挑一到三個寫進副本，都是候選裡的、不重複；同一個種子一樣；用另外的亂數', () => {
    const g = setup({ rep: 75, features: [GOAL_KIND], content: [pack({ stream_goal: GOALS })] })
    const sizes = new Set<number>()
    for (const gg of [g, ...gamesAllScales({ features: [GOAL_KIND], content: [pack({ stream_goal: GOALS })] })]) {
      for (const seed of SEEDS) {
        const o = gen(gg, seed, 't_expose')
        const list = o.commission.stream_goals as string[]
        expect(list.length).toBeGreaterThanOrEqual(1)
        expect(list.length).toBeLessThanOrEqual(3)
        expect(new Set(list).size).toBe(list.length)
        for (const id of list) expect(TYPE_EXPOSE.stream_goals).toContain(id)
        sizes.add(list.length)
        expect(commissionProblems(o.commission as never)).toEqual([])
        expect(gen(gg, seed, 't_expose')).toEqual(o)
      }
    }
    expect([...sizes].sort()).toEqual([1, 2, 3])
    // 模板沒寫候選的類型不寫
    expect(gen(g, 'x', 't_hit').commission.stream_goals).toBeUndefined()
  })

  it('沒有人定義 stream_goal 這種內容時不寫；只有一個候選時就是那一個', () => {
    const g = setup({ rep: 75 })
    for (const seed of SEEDS) expect(gen(g, seed, 't_expose').commission.stream_goals).toBeUndefined()
    const one = { ...TYPE_EXPOSE, stream_goals: ['goal_b'] }
    const h = setup({ rep: 75, features: [GOAL_KIND], content: [pack({ commission_type: [one], stream_goal: [GOALS[1]!] })] })
    for (const seed of SEEDS) expect(gen(h, seed, 't_expose').commission.stream_goals).toEqual(['goal_b'])
  })

  it('開直播目標的抽籤不動別的東西：有沒有定義 stream_goal，同一個種子的階段、報酬一樣', () => {
    const a = setup({ rep: 55 })
    const b = setup({ rep: 55, features: [GOAL_KIND], content: [pack({ stream_goal: GOALS })] })
    for (const seed of SEEDS) {
      const oa = gen(a, seed, 't_expose')
      const ob = gen(b, seed, 't_expose')
      expect(oa.commission.stages).toEqual(ob.commission.stages)
      expect(oa.reward).toBe(ob.reward)
      expect(oa.unknowns).toEqual(ob.unknowns)
    }
  })
})

// ===================================================================================================================
// 簡報與踩點
// ===================================================================================================================

function takeOffer(g: G, o: Offer): string {
  g.commit(sysDraft([{
    op: 'fixer.take',
    job: {
      id: o.id, fixer: 'fx_a', npc: 'npc_a', title: o.title, brief: o.brief, commission: o.commission, unknowns: o.unknowns, terms: { reward: o.reward, pay: 'cash', cut: 0.1 },
      haggled: null, status: 'active', day: g.state.time.day, revealed: [], scouts: 0, alert_start: 0, trace_start: 0, log: [], aux: {}, bond_failed: [], borrow_n: 0, payout: null,
    },
  } as never], 'test.take'))
  return o.id
}

describe('簡報', () => {
  it('主面是輿論：現有的一句「這是一件要打輿論戰的委託。」加「可以帶素材或片進去」；主面是現實沒有提示', () => {
    const g = setup({ rep: 75, content: [pack({ fixer: [{ ...FIXERS[0], kinds: ['t_expose'] }] })] })
    const rows = board(g.k, g.state, 'fx_a').offers
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) {
      expect(r.brief.main).toBe('opinion')
      expect(r.brief.main_text).toBe('這是一件要打輿論戰的委託。')
      expect(r.brief.main_hint).toMatch(/可以帶素材或片進去/)
    }
    const h = setup({ rep: 75, content: [pack({ fixer: [{ ...FIXERS[0], kinds: ['t_hit'] }] })] })
    for (const r of board(h.k, h.state, 'fx_a').offers) { expect(r.brief.main_hint).toBeNull(); expect(r.brief.main_text).toBe('這是一件要動手的委託。') }
  })
})

describe('踩點：輿論階段', () => {
  /** 找一件未知清單裡有輿論階段的對手那一項的爆料 */
  function foeJob(g: G): { job: string; foe: Rec; topic: Rec; o: Offer } {
    g.state.money.cash = 100000
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_expose')
      const foe = o.unknowns.find((u) => u.cat === 'guard' && u.face === 'opinion')
      const topic = o.unknowns.find((u) => u.cat === 'target' && u.face === 'opinion')
      if (foe && topic) return { job: takeOffer(g, o), foe, topic, o }
    }
    throw new Error('二十個種子的未知清單裡都沒有輿論階段的對手與議題')
  }

  it('輿論階段的未知：對手（守備類、標 opinion）與議題（目標類）；一個輿論階段一項對手，整件委託一項議題；數量在 4～8', () => {
    const g = setup({ rep: 75 })
    let withFoe = 0
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_expose')
      expect(o.unknowns.length).toBeGreaterThanOrEqual(4)
      expect(o.unknowns.length).toBeLessThanOrEqual(8)
      const foes = o.unknowns.filter((u) => u.cat === 'guard' && u.face === 'opinion')
      const topics = o.unknowns.filter((u) => u.cat === 'target' && u.face === 'opinion')
      expect(topics.length).toBeLessThanOrEqual(1)
      expect(foes.length).toBeLessThanOrEqual(opinionFaces(o).length)
      withFoe += foes.length
      for (const u of foes) expect(u.reveal).toEqual({ flag: expect.stringMatching(/^opinion_foe_s\d$/) })
      for (const u of o.unknowns) expect(JSON.stringify(u.reveal)).not.toMatch(/undefined/)
    }
    expect(withFoe).toBeGreaterThan(0)
    // 沒有輿論面的委託沒有這幾項
    const h = setup({ rep: 75, opinion: false })
    for (const seed of SEEDS) for (const u of gen(h, seed, 't_hit').unknowns) expect(u.face).not.toBe('opinion')
  })

  it('買情報揭開輿論階段的對手：結果的句子有對手是誰與強度；scoutView 標 opinion；揭開的旗標進出發的 scouted', () => {
    const g = setup({ rep: 75, ...WITH_KINDS() })
    const { job, foe, o } = foeJob(g)
    const view0 = scoutView(g.k, g.state, job)
    expect(view0.unknowns.find((u) => u.id === foe.id)).toMatchObject({ revealed: false, face: 'opinion', text: null })
    const r = g.commit(buyIntel(g.k, g.state, job, foe.id, 'cash'))
    const line = r[0]!.narration?.results?.join('') ?? ''
    const stage = Number(/opinion_foe_s(\d)/.exec((foe.reveal as { flag: string }).flag)![1])
    const face = stagesOf(o)[stage - 1]!.faces.opinion!
    const strength = (face.opponent?.strength ?? setupOf(o).opponent.strength) as number
    expect(line).toContain('揭開了（守備）')
    expect(line).toContain(`第 ${stage} 階段的輿論面`)
    expect(line).toContain(`強度 ${strength}`)
    expect(line).toContain(o.commission.target_faction === 'f_a' ? 'A社的公關室' : '社的公關')
    const view = scoutView(g.k, g.state, job)
    expect(view.unknowns.find((u) => u.id === foe.id)).toMatchObject({ revealed: true, face: 'opinion' })
    const sc = (go(g.k, g.state, job).launch![0]!.setup as { scouted: { flags: string[] } }).scouted
    expect(sc.flags).toContain((foe.reveal as { flag: string }).flag)
  })

  it('買情報揭開議題：句子有議題類型與最值錢的格子（分數 2 以上，高的在前）', () => {
    const g = setup({ rep: 75 })
    const { job, topic } = foeJob(g)
    const r = g.commit(buyIntel(g.k, g.state, job, topic.id, 'cash'))
    const line = r[0]!.narration?.results?.join('') ?? ''
    expect(line).toContain('輿論戰的議題（引爆）')
    expect(line).toContain('萬華鏡（3 分）、緋櫻映畫（2 分）')
    expect(line).not.toContain('地下轉播站')
  })

  it('踩點開出來的輿論面的路：只有輿論面的階段也可以有（現實階段已經占滿兩條時沒有）；揭開之後進 scouted.branches，對得到面上的 scouted 分支', () => {
    // 小型（信譽 0）：純輿論的類型只有一個現實階段，輿論階段補上第二條路
    const g = setup({ rep: 0 })
    g.state.money.cash = 100000
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_pure')
      const path = o.unknowns.find((u) => u.cat === 'path' && u.face === 'opinion')
      if (!path) continue
      const job = takeOffer(g, o)
      g.commit(buyIntel(g.k, g.state, job, path.id, 'cash'))
      const sc = (go(g.k, g.state, job).launch![0]!.setup as { scouted: { branches: string[] } }).scouted
      const key = (path.reveal as { branch: string }).branch
      expect(sc.branches).toContain(key)
      expect(opinionFaces(o).some(({ face }) => (face.branches as Array<{ need?: { scouted?: string } }>).some((b) => b.need?.scouted === key))).toBe(true)
      expect(jobOf(g.state, job)!.revealed).toContain(path.id)
      return
    }
    throw new Error('二十個種子的未知清單裡都沒有輿論面的路')
  })
})

// ===================================================================================================================
// 格式檢查與規則
// ===================================================================================================================

describe('模板與規則的格式', () => {
  it('好的模板沒有問題；genProblems 通過（分數列、from_links 的連動、stream_goals 都查得到）', () => {
    for (const t of ALL_TYPES) expect(typeProblems(t as never), t.id).toEqual([])
    const g = setup({ features: [GOAL_KIND], content: [pack({ stream_goal: GOALS })] })
    expect(genProblems(g.k)).toEqual([])
  })

  it('genProblems：查不到的分數列、查不到的連動、查不到的直播目標各一句', () => {
    const bad = { ...TYPE_EXPOSE, opinion: { ...OPINION_EXPOSE, scores: 'preset_nope', from_links: [{ link: 'lk_nope', voice: 1 }, { link: 'op_major', voice: 1 }] }, stream_goals: ['goal_nope'] }
    // 載入時（ready）就擋下來，原因是 genProblems 的那幾句
    let msg = ''
    try { setup({ features: [GOAL_KIND], content: [pack({ commission_type: [bad], stream_goal: GOALS })] }) } catch (e) { msg = String((e as Error).message) }
    expect(msg).toMatch(/preset_nope/)
    expect(msg).toMatch(/lk_nope/)
    expect(msg).toMatch(/goal_nope/)
    expect(msg).not.toMatch(/op_major.*查不到/)
  })

  it('壞的 opinion 欄：每一條一句', () => {
    const t = (o: unknown): string => opinionTemplateProblems(o).join('；')
    expect(t(5)).toMatch(/opinion 要是/)
    expect(t({ topic_kind: 'nope' })).toMatch(/topic_kind 只能是/)
    expect(t({ topic_kind: 'ignite', extra: 1 })).toMatch(/opinion\.extra/)
    expect(t({ topic_kind: 'frame' })).toMatch(/target_cell/)
    expect(t({ topic_kind: 'frame', target_cell: 'nope' })).toMatch(/target_cell 要是格子/)
    expect(t({ topic_kind: 'ignite', scores: 3 })).toMatch(/scores 要是/)
    expect(t({ topic_kind: 'ignite', types: [] })).toMatch(/types/)
    expect(t({ topic_kind: 'ignite', from_links: 'x' })).toMatch(/from_links 要是陣列/)
    expect(t({ topic_kind: 'ignite', from_links: [{ voice: 1 }] })).toMatch(/from_links\[0\]\.link/)
    expect(t({ topic_kind: 'ignite', from_links: [{ link: 'a', voice: 1.5 }] })).toMatch(/from_links\[0\]\.voice/)
    expect(t({ topic_kind: 'ignite', from_links: [{ link: 'a', cells: ['nope'] }] })).toMatch(/from_links\[0\]\.cells/)
    expect(t({ topic_kind: 'ignite', from_links: [{ link: 'a', zzz: 1 }] })).toMatch(/from_links\[0\]\.zzz/)
    expect(t({ topic_kind: 'ignite', base: { voice: 'x' } })).toMatch(/base\.voice/)
    expect(t({ topic_kind: 'ignite', results: { major: { type: 'nope', name: 'x' } } })).toMatch(/results\.major\.type/)
    expect(t({ topic_kind: 'ignite', results: { major: { type: 'open' } } })).toMatch(/results\.major\.name/)
    expect(t({ topic_kind: 'ignite', results: { draw: { type: 'open', name: 'x' } } })).toMatch(/results\.draw/)
    expect(t({ topic_kind: 'ignite', results: { major: { type: 'open', name: 'x', effect: { zzz: 1 } } } })).toMatch(/results\.major\.effect\.zzz/)
    expect(t(OPINION_EXPOSE)).toBe('')
    expect(t({ topic_kind: 'frame', target_cell: 'murmur' })).toBe('')
  })

  it('類型：主面是輿論一定要寫 opinion（decisive 可以不寫）；stream_goals 要是字串陣列；階段列輿論而沒有 opinion 欄是允許的', () => {
    const noOpinion = { ...TYPE_EXPOSE, opinion: undefined }
    expect(typeProblems(noOpinion as never).join('')).toMatch(/主面是輿論的類型要寫 opinion/)
    const noDecisive = { ...TYPE_EXPOSE, decisive: undefined }
    expect(typeProblems(noDecisive as never)).toEqual([])
    expect(typeProblems({ ...TYPE_HIT, decisive: undefined } as never).join('')).toMatch(/decisive/)
    expect(typeProblems({ ...TYPE_EXPOSE, stream_goals: [] } as never).join('')).toMatch(/stream_goals/)
    expect(typeProblems({ ...TYPE_EXPOSE, stream_goals: [3] } as never).join('')).toMatch(/stream_goals/)
    expect(typeProblems(TYPE_BARE as never)).toEqual([])
  })

  it('規則 fixer_rule 的 opinion 欄：每一條一句；格式不對的忽略、預設不變；好的蓋掉', () => {
    const p = (o: unknown): string => opinionRuleProblems({ opinion: o }).join('；')
    expect(p(5)).toMatch(/opinion 要是/)
    expect(p({ zzz: 1 })).toMatch(/opinion\.zzz/)
    expect(p({ strength: [1, 2] })).toMatch(/opinion\.strength/)
    expect(p({ strength: [1, 1, 2, 2, 0] })).toMatch(/opinion\.strength/)
    expect(p({ large_plus: -1 })).toMatch(/large_plus/)
    expect(p({ strength_min: 3, strength_max: 1 })).toMatch(/strength_min 不能大於/)
    expect(p({ presets: {} })).toMatch(/presets/)
    expect(p({ presets: { a: { nope: 1 } } })).toMatch(/presets\.a\.nope/)
    expect(p({ presets: { a: { kaleido: 9 } } })).toMatch(/presets\.a\.kaleido/)
    expect(p({ kind_scores: { nope: ['a'] } })).toMatch(/kind_scores\.nope/)
    expect(p({ kind_scores: { ignite: [] } })).toMatch(/kind_scores\.ignite/)
    expect(p({ kind_types: { ignite: [3] } })).toMatch(/kind_types\.ignite/)
    expect(p({ scout_open: { voice: 99 } })).toMatch(/scout_open\.voice/)
    expect(p({ stream_goals: { min: 3, max: 1 } })).toMatch(/stream_goals/)
    expect(p({ strength: [1, 1, 2, 2, 3], scout_open: { voice: 1 }, stream_goals: { min: 1, max: 2 } })).toBe('')
    expect(ruleProblems({ opinion: { zzz: 1 } }).join('')).toMatch(/opinion\.zzz/)
    // 格式不對的欄位不蓋
    const fake = { content: { get: () => ({ id: 'default', opinion: { strength: [1, 2], large_plus: 2, kind_scores: { nope: ['a'], smear: ['preset_niche'] } } }) } } as never
    const r = fixerOpinionRules(fake)
    expect(r.strength).toEqual([1, 1, 2, 2, 3])
    expect(r.large_plus).toBe(2)
    expect(r.kind_scores.smear).toEqual(['preset_niche'])
    expect(r.kind_scores.nope).toBeUndefined()
    expect(r.presets.preset_mass).toEqual(DEFAULT_FIXER_OPINION_RULES.presets.preset_mass)
  })

  it('規則換了：scout_open 與 stream_goals 的上限、回合數、分數列都跟著換', () => {
    const rule = { id: 'default', opinion: { rounds: 5, short_rounds: 3, scout_open: { voice: 1, wind: 1 }, kind_scores: { ignite: ['preset_niche'] }, presets: { preset_niche: { doujin: 3, relay: 3 } } } }
    const g = setup({ rep: 75, content: [pack({ fixer_rule: [rule], commission_type: [{ ...TYPE_EXPOSE, opinion: { ...OPINION_EXPOSE, scores: undefined } }] })] })
    let scouted = 0
    for (const seed of SEEDS) {
      const o = gen(g, seed, 't_expose')
      expect(setupOf(o).topic.scores).toEqual({ kaleido: 0, sakura: 0, nightingale: 0, tape: 0, doujin: 3, fanclub: 0, whisper: 0, wall: 0, relay: 3 })
      for (const { last, face } of opinionFaces(o)) {
        expect(face.rounds).toBe(last ? 5 : 3)
        for (const b of face.branches as Array<{ kind: string; open?: Rec }>) if (b.kind === 'scouted') { scouted += 1; expect(b.open).toEqual({ voice: 1, wind: 1 }) }
      }
    }
    expect(scouted).toBeGreaterThan(0)
  })
})

// ===================================================================================================================
// 對照真的 opinion（測試可以 import；fixer 本身不 import）
// ===================================================================================================================

describe('真的 opinion 認得生成的骨架', () => {
  const REAL_FOE = { id: 'pr_fa', name: 'A社的公關室', faction: 'f_a', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }
  it('對手對得上勢力時：五種議題類型的 opinion_setup 都開得了場（faceStartPreview 沒有擋）；議題、對手、強度、回合數對', () => {
    const g = setup({ rep: 75, opinion: false, features: [opinionFeature as never], content: [pack({ pr_opponent: [REAL_FOE] })] })
    expect(registeredFaces(g.k)).toEqual(['meat', 'opinion'])
    const kinds: Record<string, string> = { t_expose: 'ignite', t_smear: 'smear', t_douse: 'douse', t_white: 'whitewash', t_frame: 'frame' }
    let checked = 0
    for (const [type, kind] of Object.entries(kinds)) {
      for (const seed of SEEDS) {
        const o = gen(g, seed, type)
        if (o.commission.target_faction !== 'f_a') continue
        const last = stagesOf(o).length
        const pv = faceStartPreview(g.k, g.state, { commission: o.commission.id, stage: last, decisive: true, links: [], opinion: o.commission.opinion_setup, employer: o.commission.employer } as never)
        expect(pv.block, `${type} ${seed}`).toBeNull()
        expect(pv.topic).toMatchObject({ kind })
        expect(pv.foe).toMatchObject({ id: 'pr_fa', strength: setupOf(o).opponent.strength })
        expect(pv.rounds).toBe(6)
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(10)
  })
})
