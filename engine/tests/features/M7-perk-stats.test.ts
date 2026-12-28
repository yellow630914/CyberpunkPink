// 驗收測試：dev/work/M7-perk-stats.md（不變式 2320～2341；合併 AUDIT-dd2 DD6，收 AUDIT-skills S1、S2、S10、S11、AQ1～AQ5、AQ12；dev/adr/0041）。
// 特質是被動效果的來源（戰鬥的命中、迴避、先攻寫在 effects）、檢定的情境標籤登錄（k.stats.addCheckTags）、各功能發的標籤、特質的階層前綴、
// 戰鬥裡的豁免讀特質（ModQuery.attr／skill、run.checkTags）、V3 的數值（收入、休息、沉溺、輿論、場景、成癮）、取得時的一次性效果（grant）。
// 內容：完整的功能＋CORE_PACK（特質用 engine/data 的 29 筆），加上測試自帶的幾個特質（CHARACTER 4.5 其餘的寫法）；交易、建角、輿論用最小假資料。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleUnit, ContentPack, Feature, GameState, Kernel, PerkEntry } from '../../src'
import {
  ContentError, HURT_TAG, INCOME_MAX, INCOME_MIN, NET_TAG, PASSIVE_SOURCES, PASSIVE_SOURCE_NAMES, SYNC_DEEP_TAG, TEMPO_SOURCES,
  createKernel, effectCtx, incomeMult, incomePct, perkGrantChanges, readyFeatures, sinkRise, sinkStepOf,
} from '../../src'
import { CORE_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationFeature } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { doseResult } from '../../src/features/drugs'
import { favorsFeature } from '../../src/features/favors'
import { qualityParts } from '../../src/features/media'
import { opinionFeature } from '../../src/features/opinion'
import type { War } from '../../src/features/opinion'
import { PERK_BLOCKED_MODS, PERK_BLOCKED_STATS, perkTagMatch, perksFeature } from '../../src/features/perks'
import { breathDraft, sleepDraft } from '../../src/features/rest'
import { openingInit } from '../../src/features/scene'
import { settleSession } from '../../src/features/live'
import { payBasis, wageOf, workRules } from '../../src/features/work'
import type { JobEntry } from '../../src/features/work'
import { quote, tradeFeature } from '../../src/features/trade'
import { worldFeature } from '../../src/features/world'
import { METER_CONTENT, TEST_COMBAT, TEST_NET_COMBAT, laceUnit, makeActor, makeGame, makeState, meterFeature, netAvatar, testMeter } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'
import { arena, duel, foe, one } from '../helpers/battle'
import PERKS from '../../data/rules/perks.json'
import ACTIONS from '../../data/rules/actions.json'
import SKILLS from '../../data/rules/skills.json'

type Rec = Record<string, any>
const src = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

// ---- 測試自帶的特質（CHARACTER 4.5 其餘幾筆的引擎寫法） ----

const P = (id: string, more: Rec): Rec => ({ id, name: id, category: 'body', cost: 2, flaw: false, desc: `${id}。`, ...more })
const EXTRA: Rec[] = [
  P('pk_nimble', { name: '身手矯健', effects: [{ mod: 'evade', amount: 1, layer: 'meat' }] }),
  P('pk_net_shadow', { name: '網影', effects: [{ mod: 'evade', amount: 1, layer: 'net' }] }),
  P('pk_ice_breaker', { name: '破冰手', effects: [{ mod: 'hit', amount: 1, layer: 'net' }] }),
  P('pk_load_fades', { name: '感載退得快', effects: [{ stat: 'net_load_decay', amount: 2 }, { mod: 'decay', amount: 2, layer: 'meat' }] }),
  P('pk_fast_healer', { name: '好得快', stats: { rest_heal_pct: 50 } }),
  P('pk_slow_drift', { name: '不容易上癮', stats: { sink_gain: -1 } }),
  P('fl_fast_drift', { name: '容易上癮', flaw: true, stats: { sink_gain: 1 } }),
  P('fl_heavy_drinker', { name: '貪杯', flaw: true, cost: 1, stats: { addiction_gain: 1 } }),
  P('pk_opinion_edge', { name: '帶風向', stats: { opinion_first_edit: 1 } }),
  P('pk_takes_lead', { name: '掌控全場', stats: { scene_lead: 10 } }),
  P('pk_stamina', { name: '體力好', effects: [{ stat: 'load_cap', amount: 4, if: [{ kind: 'in_scene' }] }] }),
  P('pk_lace_numb', { name: '對蕾絲遲鈍', checks: { skills: ['composure'], tags: ['lace'], bonus: 2 } }),
  P('pk_camera_eye', { name: '好眼光', checks: { skills: ['investigate'], tags: ['footage'], bonus: 2 } }),
  P('pk_knot_hand', { name: '綁得漂亮', checks: { skills: ['seduce'], tags: ['position:束縛'], bonus: 2 } }),
  P('pk_exhibitionist', { name: '愛被看', checks: { skills: ['composure'], tags: ['watched'], bonus: 2 } }),
  P('pk_deep_sync', { name: '深同步穩', checks: { skills: ['sync'], tags: ['sync:deep'], bonus: 2 } }),
  P('pk_no_trace', { name: '不留痕跡', checks: { skills: ['stealth'], tags: ['net'], bonus: 2 } }),
  P('pk_pillow_talk', { name: '枕邊話', checks: { skills: ['negotiate'], tags: ['scene'], bonus: 2 } }),
  P('fl_short_fuse', { name: '一點就著', flaw: true, cost: 1, checks: { skills: ['composure'], tags: ['provoked'], bonus: -2 } }),
  P('pk_cool_headed', { name: '臨危不亂', checks: { skills: ['composure'], bonus: 2 } }),
  P('pk_passive_lace', { name: '被動的蕾絲', effects: [{ check: { tags: ['lace'] }, amount: 1 }] }),
  P('pk_trader', { name: '生意人', stats: { 'income_pct.trade': 10 } }),
  P('pk_greedy', { name: '貪財', stats: { 'income_pct.live': 500 } }),
  P('x_extreme_hi', { name: '很多', stats: { sink_gain: 99, rest_heal_pct: 999, rest_load_away_pct: 99, opinion_first_edit: 9, scene_lead: 99, addiction_gain: 99, 'income_pct.x': 999 } }),
  P('x_extreme_lo', { name: '很少', stats: { sink_gain: -99, rest_heal_pct: -999, rest_load_away_pct: -999, opinion_first_edit: -9, scene_lead: -99, addiction_gain: -99, 'income_pct.x': -999 } }),
]
const EXTRA_PACK: ContentPack = {
  id: 'm7_perk_stats', content: {
    perk: EXTRA,
    npc: [{ id: 'npc_cop', name: '警員', kind: 'staff', faction: 'police' }, { id: 'npc_suit', name: '經理', kind: 'staff', faction: 'hizakura' }, { id: 'npc_punk', name: '小混混', kind: 'citizen', faction: 'nora' }, { id: 'npc_plain', name: '路人' }],
    position: [{ id: 'pos_bind', name: '綁著', people: 2, roles: [{ id: 'top', upper: true }, { id: 'bottom', upper: false }], links: [{ from: ['top', 'hand'], to: ['bottom', 'front'] }], mult: { top: 1, bottom: 1 }, tag: '束縛' }],
  } as unknown as ContentPack['content'],
}

const full = (o: Parameters<typeof makeGame>[0] = {}) => makeGame({ features: allFeatures(), content: [CORE_PACK, EXTRA_PACK], ...o }).game
let FULL: ReturnType<typeof full> | null = null
/** 共用一份完整的 kernel（只讀；每個測試自己 makeState） */
const K = (): Kernel => (FULL ??= full()).k as Kernel
const withPerks = (perks: string[], o: Parameters<typeof makeState>[0] = {}): GameState => makeState({ ...o, pc: { perks, ...(o.pc || {}) } })
const labels = (parts: Array<{ label: string }>): string[] => parts.map((p) => p.label)
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { return e instanceof ContentError ? e.problems.join('\n') : e instanceof Error ? e.message : String(e) }
  return ''
}

// 小 kernel：只有特質（ready 的檢查）
const perkKernel = (perks: Rec[], features: Feature[] = []): Kernel => {
  const k = createKernel([...features, perksFeature])
  k.content.load('skill', structuredClone(SKILLS) as never)
  k.content.load('perk', perks as never)
  return k
}

// =================================================================================================================================

describe('不變式 2320：特質是被動效果的來源 perk（DD6）', () => {
  it('PASSIVE_SOURCES 有 perk（名字「特質」），不在節奏資源的來源裡；perks 登記了這個來源', () => {
    expect(PASSIVE_SOURCES).toContain('perk')
    expect(PASSIVE_SOURCE_NAMES.perk).toBe('特質')
    expect(TEMPO_SOURCES as readonly string[]).not.toContain('perk')
    expect(K().passives.registered()).toContainEqual({ owner: 'perks', source: 'perk' })
  })

  it('stats 轉成 { stat }、effects 照寫，來源 perk、名字是特質名；衍生數值的組成照舊是「耐打 +5」', () => {
    const k = K()
    const s = withPerks(['tough', 'pk_load_fades'])
    expect(k.stats.statParts(s, 'pc', 'max_hp')).toContainEqual({ label: '耐打', value: 5, source: 'perk' })
    const mine = k.passives.of(s, 'pc').filter((e) => e.source === 'perk')
    expect(mine).toEqual(expect.arrayContaining([
      expect.objectContaining({ stat: 'max_hp', amount: 5, label: '耐打', owner: 'perks' }),
      expect.objectContaining({ stat: 'net_load_decay', amount: 2, label: '感載退得快' }),
      expect.objectContaining({ mod: 'decay', amount: 2, layer: 'meat', label: '感載退得快' }),
    ]))
  })
})

describe('不變式 2321：戰鬥的命中、迴避、先攻寫在 effects，經核心的被動效果戰鬥修正生效（AQ5、S11）', () => {
  const meat = (perks: string[]) => {
    const a = arena(duel([one({ actor: 'pc' } as never)], [foe()]), [TEST_COMBAT, perksFeature], (k) => { k.content.load('perk', [...structuredClone(PERKS), ...EXTRA] as never) })
    a.state.actors.pc!.perks = perks
    return a
  }
  const net = (perks: string[]) => {
    const a = arena(duel([netAvatar(1, 1, { actor: 'pc' } as never)], [laceUnit()], undefined, { mode: 'net' }), [TEST_NET_COMBAT, perksFeature], (k) => { k.content.load('perk', [...structuredClone(PERKS), ...EXTRA] as never) })
    a.state.actors.pc!.perks = perks
    return a
  }

  it('手穩：現實的命中 +1，內海沒有；破冰手反過來', () => {
    const m = meat(['steady_hands', 'pk_ice_breaker'])
    expect(m.run().mods('hit', m.ally(1))).toContainEqual({ label: '手穩', value: 1, source: 'perk' })
    expect(labels(m.run().mods('hit', m.ally(1)))).not.toContain('破冰手')
    const n = net(['steady_hands', 'pk_ice_breaker'])
    expect(n.run().mods('hit', n.ally(1))).toContainEqual({ label: '破冰手', value: 1, source: 'perk' })
    expect(labels(n.run().mods('hit', n.ally(1)))).not.toContain('手穩')
  })

  it('嗅得到麻煩：先攻 +3（run.mods initiative）；身手矯健、網影：迴避 +1 各在自己那一層', () => {
    const m = meat(['smells_trouble', 'pk_nimble', 'pk_net_shadow'])
    expect(m.run().mods('initiative', m.ally(1))).toContainEqual({ label: '嗅得到麻煩', value: 3, source: 'perk' })
    expect(labels(m.run().mods('evade', m.ally(1)))).toEqual(['身手矯健'])
    const n = net(['pk_nimble', 'pk_net_shadow'])
    expect(labels(n.run().mods('evade', n.ally(1)))).toEqual(['網影'])
  })
})

describe('不變式 2322：特質的載入檢查（ready；每一條以 perk/<id>： 開頭）', () => {
  it('完整的功能＋CORE_PACK＋這裡的特質載得進去', () => {
    expect(() => K()).not.toThrow()
  })

  it('effects 照被動效果查（來源 perk）；不准給的衍生數值與戰鬥修正；stats 寫戰鬥修正的擋下並說怎麼寫；grant 的種類沒人註冊不擋', () => {
    expect(PERK_BLOCKED_STATS).toEqual(['ap_max', 'ap_regen', 'ram_regen', 'ep_bonus'])
    expect(PERK_BLOCKED_MODS).toEqual(['ap_regen', 'ram_regen'])
    const bad = [
      P('x_fmt', { effects: [{ mod: 'no_such_mod', amount: 1 }] }),
      P('x_stat', { stats: { ap_max: 1 } }),
      P('x_eff_stat', { effects: [{ stat: 'ram_regen', amount: 1 }] }),
      P('x_mod', { effects: [{ mod: 'ap_regen', amount: 1 }] }),
      P('x_hit', { stats: { hit: 1 } }),
      P('x_grant', { grant: [{ kind: 'no_such_effect' }] }),
    ]
    const msg = reason(() => readyFeatures(perkKernel(bad)))
    expect(msg).toMatch(/perk\/x_fmt：effects\[0\]\.mod/)
    expect(msg).toMatch(/perk\/x_stat：stats\.ap_max/)
    expect(msg).toMatch(/perk\/x_eff_stat：effects\[0\]\.stat/)
    expect(msg).toMatch(/perk\/x_mod：effects\[0\]\.mod/)
    expect(msg).toMatch(/perk\/x_hit：stats\.hit：hit 是戰鬥修正.*effects：\{ mod: 'hit', amount: 1 \}/)
    expect(msg).not.toContain('x_grant')
    expect(reason(() => readyFeatures(perkKernel([P('ok', { effects: [{ mod: 'hit', amount: 1, layer: 'meat' }] })])))).toBe('')
  })

  it('核心的格式：effects 不是陣列、grant 不是 { kind } 的陣列，載入時就擋', () => {
    expect(reason(() => perkKernel([P('x', { effects: { mod: 'hit' } })]))).toContain('effects 要是被動效果的陣列')
    expect(reason(() => perkKernel([P('x', { grant: [{ who: 'a' }] })]))).toContain('grant 要是效果的陣列')
  })

  it('警告：寫了沒有功能定義的衍生數值、grant 的種類沒有功能接得住（都不擋）；完整的局沒有特質的警告', () => {
    const k = perkKernel([P('x_unknown', { stats: { no_such_stat: 1 } }), P('x_grant', { grant: [{ kind: 'owed', who: 'npc_lian', size: 'small' }] })])
    readyFeatures(k)
    expect(perksFeature.warnings!(k as never)).toEqual([
      'perk/x_unknown：衍生數值 no_such_stat 沒有功能定義，這一筆現在不會生效。',
      'perk/x_grant：grant[0].kind「owed」沒有功能接得住，取得時這一筆不會算。',
    ])
    expect(FULL ? FULL.contentWarnings().filter((w) => w.startsWith('perk/')) : full().contentWarnings().filter((w) => w.startsWith('perk/'))).toEqual([])
  })
})

describe('不變式 2323：檢定的情境標籤登錄（AQ1、S1 能力 1）', () => {
  it('ctx.tags 在前、provider 照登記順序接、去重、空字串不收；provider 拿到原本的 ctx；檢定修正看到併好的', () => {
    const k = createKernel([])
    k.stats.addCheckTags('a', () => ['x', 'y', ''])
    k.stats.addCheckTags('b', (_s, _a, ctx) => [ctx.tags.includes('x') ? 'saw' : 'nosaw', 'y'])
    const seen: string[][] = []
    k.stats.addCheckModifier('m', (_s, _a, ctx) => { seen.push([...ctx.tags]); return [] })
    const s = makeState()
    expect(k.stats.checkTags(s, 'pc', { attr: 'charm', tags: ['t'] })).toEqual(['t', 'x', 'y', 'nosaw'])
    k.stats.checkModifiers(s, 'pc', { attr: 'charm', tags: ['t'] })
    expect(seen).toEqual([['t', 'x', 'y', 'nosaw']])
  })

  it('核心的幾個標籤名', () => {
    expect([HURT_TAG, NET_TAG, SYNC_DEEP_TAG]).toEqual(['hurt', 'net', 'sync:deep'])
  })
})

describe('不變式 2324：world、npcs、character 發的標籤（place:、target:、hurt）', () => {
  it('place:<區>：主角與隊上的人；不在隊上的人沒有', () => {
    const k = K()
    const s = withPerks(['origin_hive'], { actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' }), makeActor({ id: 'npc_x', name: '路人', role: 'npc' })], patch: { location: { district: 'hive' } } })
    expect(k.stats.checkTags(s, 'pc', { attr: 'intellect', tags: [] })).toContain('place:hive')
    expect(k.stats.checkTags(s, 'bud', { attr: 'intellect', tags: [] })).toContain('place:hive')
    expect(k.stats.checkTags(s, 'npc_x', { attr: 'intellect', tags: [] })).not.toContain('place:hive')
    // 巷子裡的眼睛：在蜂巢才加
    expect(labels(k.stats.checkModifiers(s, 'pc', { attr: 'intellect', skill: 'streetwise', tags: [] }))).toContain('巷子裡的眼睛')
    const away = withPerks(['origin_hive'], { patch: { location: { district: 'oldport' } } })
    expect(labels(k.stats.checkModifiers(away, 'pc', { attr: 'intellect', skill: 'streetwise', tags: [] }))).not.toContain('巷子裡的眼睛')
  })

  it('target:<類>、target:authority（corp、public）、target:<勢力>：對象是有勢力的 NPC 才發', () => {
    const k = K()
    const s = withPerks(['looks_reliable', 'origin_corp'])
    const t = (target: string) => k.stats.checkTags(s, 'pc', { attr: 'charm', tags: [], target })
    expect(t('npc_cop')).toEqual(expect.arrayContaining(['target:public', 'target:authority', 'target:police']))
    expect(t('npc_suit')).toEqual(expect.arrayContaining(['target:corp', 'target:authority', 'target:hizakura']))
    expect(t('npc_punk')).toEqual(expect.arrayContaining(['target:street', 'target:nora']))
    expect(t('npc_punk')).not.toContain('target:authority')
    expect(t('npc_plain').filter((x) => x.startsWith('target:'))).toEqual([])
    const mods = (target: string) => labels(k.stats.checkModifiers(s, 'pc', { attr: 'charm', skill: 'negotiate', tags: [], target }))
    expect(mods('npc_cop')).toEqual(['看起來可靠'])
    expect(mods('npc_suit').sort()).toEqual(['看起來可靠', '看得懂合約'].sort())
    expect(mods('npc_punk')).toEqual([])
  })

  it('hurt：戰鬥外重傷時 character 發；ctx.battle 時不發（核心照單位發）；怕痛跟著 −2', () => {
    const k = K()
    const hurt = withPerks(['afraid_of_pain'], { pc: { hp: 1 } })
    expect(k.stats.checkTags(hurt, 'pc', { attr: 'resolve', tags: [] })).toContain(HURT_TAG)
    expect(k.stats.checkTags(hurt, 'pc', { attr: 'resolve', tags: [], battle: true })).not.toContain(HURT_TAG)
    expect(k.stats.checkModifiers(hurt, 'pc', { attr: 'resolve', tags: [] })).toContainEqual({ label: '怕痛', value: -2, source: 'perk' })
    const fine = withPerks(['afraid_of_pain'])
    expect(labels(k.stats.checkModifiers(fine, 'pc', { attr: 'resolve', tags: [] }))).not.toContain('怕痛')
  })
})

describe('不變式 2325：netrun、dive、scene 發的標籤（net、scene、position:、watched、sync:deep）與條件 in_scene', () => {
  const scene = (o: Rec = {}): Rec => ({ v: 2, id: 'sc1', layer: 'meat', seats: [{ id: 'pc', gear: 'standard' }], circles: [], position: 'pos_bind', ...o })

  it('潛網中（ext.netrun）、潛入（ext.dive）：主角發 net；不留痕跡跟著 +2', () => {
    const k = K()
    const run = withPerks(['pk_no_trace'], { patch: { ext: { netrun: { id: 'r1', map: 'm1' } } } })
    expect(k.stats.checkTags(run, 'pc', { attr: 'reflex', tags: [] })).toContain(NET_TAG)
    expect(labels(k.stats.checkModifiers(run, 'pc', { attr: 'reflex', skill: 'stealth', tags: [] }))).toContain('不留痕跡')
    const dive = withPerks([], { patch: { ext: { dive: { body: { location: {} }, access: { type: 'booth' } } } } })
    expect(k.stats.checkTags(dive, 'pc', { attr: 'reflex', tags: [] })).toContain(NET_TAG)
    expect(k.stats.checkTags(withPerks([]), 'pc', { attr: 'reflex', tags: [] })).not.toContain(NET_TAG)
  })

  it('成人場景：scene、體位的 position:<tag>、有人在看的 watched、深檔以上的 sync:deep；不在這一場的人沒有', () => {
    const k = K()
    const s = withPerks(['pk_knot_hand', 'pk_pillow_talk', 'pk_exhibitionist', 'pk_deep_sync'], { patch: { ext: { scene: scene({ audience: true, seats: [{ id: 'pc', gear: 'deep' }] }) } } })
    expect(k.stats.checkTags(s, 'pc', { attr: 'charm', tags: [] })).toEqual(expect.arrayContaining(['scene', 'position:束縛', 'watched', SYNC_DEEP_TAG]))
    expect(labels(k.stats.checkModifiers(s, 'pc', { attr: 'charm', skill: 'seduce', tags: [] }))).toContain('綁得漂亮')
    expect(labels(k.stats.checkModifiers(s, 'pc', { attr: 'charm', skill: 'negotiate', tags: [] }))).toContain('枕邊話')
    expect(labels(k.stats.checkModifiers(s, 'pc', { attr: 'resolve', skill: 'composure', tags: [] }))).toContain('愛被看')
    expect(labels(k.stats.checkModifiers(s, 'pc', { attr: 'resolve', skill: 'sync', tags: [] }))).toContain('深同步穩')
    const calm = withPerks([], { patch: { ext: { scene: scene() } } })
    const tags = k.stats.checkTags(calm, 'pc', { attr: 'charm', tags: [] })
    expect(tags).toContain('scene')
    expect(tags).not.toContain('watched')
    expect(tags).not.toContain(SYNC_DEEP_TAG)
    expect(k.stats.checkTags(withPerks([]), 'pc', { attr: 'charm', tags: [] })).not.toContain('scene')
  })

  it('條件 in_scene { layer? }；體力好的感載上限 +4 只在場景裡', () => {
    const k = K()
    const ctx = (state: GameState) => ({ state, actor: 'pc', stats: k.stats, timeRules: k.timeRules })
    const inside = withPerks(['pk_stamina'], { patch: { ext: { scene: scene() } } })
    expect(k.conditions.test({ kind: 'in_scene' }, ctx(inside))).toBe(true)
    expect(k.conditions.test({ kind: 'in_scene', layer: 'meat' } as never, ctx(inside))).toBe(true)
    expect(k.conditions.test({ kind: 'in_scene', layer: 'net' } as never, ctx(inside))).toBe(false)
    expect(k.conditions.validate({ kind: 'in_scene', layer: 'moon' }, 'x').join('')).toContain('layer')
    const outside = withPerks(['pk_stamina'])
    expect(k.stats.stat(inside, 'pc', 'load_cap') - k.stats.stat(outside, 'pc', 'load_cap')).toBe(4)
  })
})

describe('不變式 2326：功能發起檢定時多帶的標籤、行動種類的 tags（AQ2、S1 能力 2～3）', () => {
  it('行動種類：扒竊與偷竊 steal、殺價 trade、打聽 rumor、撬鎖 unlock、甩掉追的人 flee、修理 repair、急救 first_aid', () => {
    const want: Record<string, string[]> = { pickpocket: ['steal'], npc_steal: ['steal'], bargain: ['trade'], rumor: ['rumor'], lockpick: ['unlock'], escape: ['flee'], repair: ['repair'], first_aid: ['first_aid'] }
    for (const [id, tags] of Object.entries(want)) expect((ACTIONS as Rec[]).find((a) => a.id === id)!.tags, id).toEqual(tags)
    const k = K()
    expect(k.actions.get('lockpick')?.tags).toEqual(['unlock'])
  })

  it('發起檢定的那一行多一個字（cyber:work、unlock、scan、stage、write、provoked；長期議價讀殺價的 tags）', () => {
    for (const f of ['cyberware/surgery.ts', 'cyberware/modify.ts', 'cyberware/repair.ts', 'cyberware/crack.ts', 'cyberware/battle.ts']) expect(src(`features/${f}`), f).toContain("'cyber:work'")
    expect(src('features/explore/uses.ts')).toContain("['explore', 'open', 'unlock']")
    // v0.1.7 F2 起管理檢定共用 adminRoll：netrun、admin 由它加，破解多帶 crack、unlock
    expect(src('features/netrun/nodes.ts')).toContain("['netrun', 'admin', ...tag]")
    expect(src('features/netrun/nodes.ts')).toContain("['crack', 'unlock']")
    expect(src('features/security/scan.ts')).toMatch(/tags: \[SCAN_TAG\], options/)
    expect(src('features/channel/episode.ts')).toContain("show.venue === 'stage' ? ['stage'] : []")
    expect(src('features/media/publish.ts').match(/tags: \['deal', 'write'\]/g)).toHaveLength(2)
    // 掃射的壓制檢定 0km-W1 G4 搬進核心的 run.sweepSave（內海的掃射也叫它），features/combat/attack.ts 只呼叫它；標籤改在核心檢查（舊測試掃 attack.ts，過時）
    expect(src('core/battle/run.ts')).toContain("['resist:suppressed', 'provoked']")
    expect(src('features/combat/attack.ts')).toContain('run.sweepSave(')
    expect(src('features/abilities/suppress.ts')).toContain("['resist:suppressed', 'provoked']")
    expect(src('features/trade/bargain.ts')).toContain('tags: [...(k.actions.get(BARGAIN_KIND)?.tags ?? [])]')
  })
})

describe('不變式 2327：特質的標籤用階層前綴比對；被動效果的 check.tags 照舊逐字', () => {
  it('perkTagMatch', () => {
    expect(perkTagMatch('lace', ['lace:pink'])).toBe(true)
    expect(perkTagMatch('lace', ['lace'])).toBe(true)
    expect(perkTagMatch('lace:pink', ['lace'])).toBe(false)
    expect(perkTagMatch('place:hive', ['place:hive2'])).toBe(false)
  })

  it('對蕾絲遲鈍（lace）對上 lace:pink；被動效果 { check: { tags: [lace] } } 對不上', () => {
    const k = K()
    const s = withPerks(['pk_lace_numb', 'pk_passive_lace'])
    const at = (tags: string[]) => labels(k.stats.checkModifiers(s, 'pc', { attr: 'resolve', skill: 'composure', tags }))
    expect(at(['lace:pink'])).toEqual(['對蕾絲遲鈍'])
    expect(at(['lace']).sort()).toEqual(['對蕾絲遲鈍', '被動的蕾絲'].sort())
  })
})

describe('不變式 2328：戰鬥裡的豁免讀特質（AQ4、S2）', () => {
  const seen: Rec[] = []
  const tagged: Rec[] = []
  const mk = (perks: string[], foes: unknown[] = [foe()], ally: Rec = {}) => {
    seen.length = 0
    tagged.length = 0
    const a = arena(duel([one({ actor: 'pc', ...ally } as never)], foes), [TEST_COMBAT, perksFeature], (k) => {
      k.content.load('perk', [...structuredClone(PERKS), ...EXTRA] as never)
      k.battle.modifier('probe', (q) => { seen.push({ kind: q.kind, attr: q.attr, skill: q.skill }); return [] })
      k.stats.addCheckTags('probe', (_s, _a, ctx) => { tagged.push({ battle: ctx.battle, target: ctx.target, attr: ctx.attr, skill: ctx.skill }); return ['from_feature'] })
    })
    a.state.actors.pc!.perks = perks
    return a
  }

  it('ModQuery 在 save 時帶 attr（換算過的）與 skill；別的修正沒有', () => {
    const a = mk([])
    const run = a.run([10])
    run.save(a.ally(1), 'resolve', 'composure', 10, '定力')
    expect(seen.find((x) => x.kind === 'save')).toEqual({ kind: 'save', attr: 'resolve', skill: 'composure' })
    seen.length = 0
    run.mods('hit', a.ally(1))
    expect(seen).toEqual([{ kind: 'hit', attr: undefined, skill: undefined }])
  })

  it('run.checkTags：tags 在前，加 hurt（單位重傷）、單位的 sync:<檔> 與 sync:deep、登記的（battle: true、target 是對手的角色）', () => {
    const a = mk([], [foe('minion', { actor: 'npc_cop' } as never)], { tags: ['sync:full'] })
    const u = a.ally(1)
    u.hp = { now: 1, max: u.hp!.max }
    const tags = a.run().checkTags(u, ['x'], a.foe(1), { attr: 'resolve', skill: 'composure' })
    expect(tags[0]).toBe('x')
    expect(tags).toEqual(expect.arrayContaining([HURT_TAG, 'sync:full', SYNC_DEEP_TAG, 'from_feature']))
    expect(tags).not.toContain(NET_TAG)
    expect(tagged.at(-1)).toEqual({ battle: true, target: 'npc_cop', attr: 'resolve', skill: 'composure' })
  })

  it('內海層的戰場發 net', () => {
    const a = arena(duel([netAvatar(1, 1, { actor: 'pc' } as never)], [laceUnit()], undefined, { mode: 'net' }), [TEST_NET_COMBAT, perksFeature])
    expect(a.run().checkTags(a.ally(1))).toContain(NET_TAG)
  })

  it('豁免：基本功要對上；標籤在 run.checkTags＋對手的單位標籤裡（前綴）；被動效果在豁免裡也看對手的單位標籤（M7-tuning-core TE-1）', () => {
    const a = mk(['pk_cool_headed', 'fl_short_fuse', 'pk_lace_numb', 'weak_to_pink_lace', 'pk_passive_lace'], [foe(), laceUnit('minion', 1, { tags: ['lace', 'lace:pink'] })])
    const run = a.run(Array(12).fill(10))
    const parts = (skill: string | undefined, tags: string[], other?: BattleUnit) => labels(run.save(a.ally(1), 'resolve', skill, 10, '定力', [], tags, other).roll.parts.filter((p) => p.source === 'perk'))
    expect(parts('composure', [])).toEqual(['臨危不亂'])
    expect(parts('composure', ['resist:suppressed', 'provoked']).sort()).toEqual(['一點就著', '臨危不亂'].sort())
    expect(parts(undefined, ['provoked'])).toEqual([])
    // 特質的被動效果 { check: { tags: ['lace'] } }（來源也是 perk）：M7-tuning-core TE-1 起豁免照特質的做法看 run.checkTags＋對手的單位標籤，對蕾絲也算
    expect(parts('composure', [], a.foe(2)).sort()).toEqual(['對粉蕾絲沒抵抗力', '對蕾絲遲鈍', '臨危不亂', '被動的蕾絲'].sort())
    expect(parts('composure', [], a.foe(1))).toEqual(['臨危不亂'])
    const passive = run.save(a.ally(1), 'resolve', 'composure', 10, '定力', [], [], a.foe(2)).roll.parts.filter((p) => p.label === '被動的蕾絲')
    expect(passive.map((p) => p.value)).toEqual([1])
    expect(run.save(a.ally(1), 'resolve', 'composure', 10, '定力', [], [], a.foe(1)).roll.parts.filter((p) => p.label === '被動的蕾絲')).toEqual([])
  })
})

describe('不變式 2329：數值家族 income_pct.<場合>（V3 收入）', () => {
  it('任何場合都有定義（基礎 0，夾 −90～300）；incomePct 每個場合只算一次；incomeMult 夾 0.1～4', () => {
    const k = K()
    expect(k.stats.hasStat('income_pct.anything')).toBe(true)
    expect(k.stats.hasStat('income_pct.')).toBe(false)
    expect([INCOME_MIN, INCOME_MAX]).toEqual([-90, 300])
    const s = withPerks(['black_market_regular', 'pk_trader'])
    expect(k.stats.stat(s, 'pc', 'income_pct.black_market')).toBe(15)
    expect(incomePct(k.stats, s, 'pc', ['trade', 'black_market', 'trade', undefined, ''])).toBe(25)
    expect(incomeMult(k.stats, s, 'pc', ['trade'])).toBeCloseTo(1.1)
    expect(incomeMult(k.stats, s, null, ['trade'])).toBe(1)
    const rich = withPerks(['pk_greedy'])
    expect(k.stats.stat(rich, 'pc', 'income_pct.live')).toBe(300)
    expect(incomeMult(k.stats, rich, 'pc', ['live'])).toBe(4)
  })

  it('defineFamily：prefix 要以 . 結尾、不能重複', () => {
    const k = createKernel([])
    expect(() => k.stats.defineFamily({ prefix: 'abc', owner: 't', name: 'x', base: 0 })).toThrow('.')
    expect(() => k.stats.defineFamily({ prefix: 'income_pct.', owner: 't', name: 'x', base: 0 })).toThrow('重複')
  })
})

describe('不變式 2330：交易、直播、打工的收入加成', () => {
  const item = (id: string, more: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
  const MAP = {
    id: 'm_street', kind: 'street', size: [14, 5],
    sheets: [{
      id: 'street', name: '街', size: [14, 5],
      layout: ['##############', '#F...........#', 'E.1........2.E', '#............#', '##############'],
      cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '攤位' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
      spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
    }],
  }
  const tradeGame = (perks: string[]) => makeGame({
    features: [meterFeature(testMeter({ kind: 'favor', owner: 't', name: '好感', keyed: 'faction' }), testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }), testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100 })), worldFeature, tradeFeature, perksFeature],
    content: [METER_CONTENT, { id: 'trade_m7', content: {
      special_map: [MAP], facility_type: [{ id: 'fac_shop', name: '商店' }, { id: 'fac_black', name: '黑市' }],
      district: [{ id: 'd_a', name: '甲區', grade: 1, blocks: ['b_a'] }],
      block: [{ id: 'b_a', district: 'd_a', name: '市場', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_shop', name: '店' } } }],
      item: [item('i_gun', { category: 'weapon', price: 100 })],
      shop_type: [
        { id: 't_gen', name: '雜貨店', catalog: ['weapon'], buys: ['weapon'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 },
        { id: 't_black', name: '黑市', catalog: ['weapon'], buys: ['weapon'], grade_max: 5, cash: 'only', shop_mult: 1, temper: 0, black: true },
      ],
      shop: [{ id: 's_gen', type: 't_gen', name: '雜貨店', district: 'd_a', block: 'b_a', facility: 'F1' }, { id: 's_black', type: 't_black', name: '黑市', district: 'd_a' }],
      perk: [...structuredClone(PERKS), ...EXTRA].filter((p) => ['black_market_regular', 'pk_trader'].includes(p.id)),
    } } as unknown as ContentPack],
    pc: { perks },
  }).game

  it('賣東西：最後一步「收入加成」（trade、設施種類、黑市的店另加 black_market）；買不加', () => {
    const plain = tradeGame([])
    expect(quote(plain.k, plain.state, 's_black', 'i_gun', 'sell').steps.map((x) => x.id)).not.toContain('income')
    const g = tradeGame(['black_market_regular'])
    const black = quote(g.k, g.state, 's_black', 'i_gun', 'sell')
    expect(black.steps.at(-1)).toMatchObject({ id: 'income', name: '收入加成', mult: 1.15 })
    expect(black.price).toBe(Math.round(black.steps.at(-2)!.value * 1.15))
    expect(quote(g.k, g.state, 's_gen', 'i_gun', 'sell').steps.map((x) => x.id)).not.toContain('income')
    expect(quote(g.k, g.state, 's_black', 'i_gun', 'buy').steps.map((x) => x.id)).not.toContain('income')
    const t = tradeGame(['pk_trader'])
    expect(quote(t.k, t.state, 's_gen', 'i_gun', 'sell').steps.at(-1)).toMatchObject({ id: 'income', mult: 1.1 })
  })

  it('直播收播的打賞 × 收入加成（上鏡 +15%）', () => {
    const k = K()
    const sess = { id: 'lv1', mode: 'activity', template: 'x', by: 'pc', where: {}, heat: 10, goals: [], counts: {}, peak: 0 } as never
    const base = settleSession(k as never, withPerks([]), sess, { outcome: 'win', early: false, lost: false }).entry.tips
    const more = settleSession(k as never, withPerks(['photogenic']), sess, { outcome: 'win', early: false, lost: false }).entry.tips
    expect(base).toBeGreaterThan(0)
    expect(more).toBe(Math.floor(base * 1.15 + 1e-9))
  })

  it('打工：工錢 × 收入加成（work、設施種類、工作的 kinds；看人臉色是 pleasure）', () => {
    const k = K()
    const job = { id: 'jb', name: '陪酒', facility: 'fac_bar', wage: 100, pay: 'cred', stages: [{ name: '新人', mult: 1 }], kinds: ['pleasure'] } as unknown as JobEntry
    const plainJob = { ...job, kinds: undefined } as unknown as JobEntry
    const s = withPerks(['origin_pleasure'])
    const pay = payBasis(k as never, s, job).pay
    expect(pay.income).toBeCloseTo(1.15)
    expect(payBasis(k as never, s, plainJob).pay.income).toBeUndefined()
    const rules = workRules(k as never)
    expect(wageOf(rules, job, job.stages[0]!, 4, 'success', pay)).toBe(Math.round(wageOf(rules, job, job.stages[0]!, 4, 'success', { ...pay, income: 1 }) * 1.15))
  })
})

describe('不變式 2331：休息的 rest_heal_pct、rest_load_away_pct', () => {
  it('好得快：喘口氣與睡一覺回的生命 ×1.5（無條件捨去）', () => {
    const k = K()
    const hp = (perks: string[], draft: (k: Kernel, s: GameState) => { changes: Rec[] }) => {
      const s = withPerks(perks, { pc: { hp: 1 } })
      return draft(k, s).changes.filter((c) => c.op === 'actor.track' && c.track === 'hp').reduce((n, c) => n + c.delta, 0)
    }
    const b0 = hp([], (kk, s) => breathDraft(kk as never, s) as never)
    expect(hp(['pk_fast_healer'], (kk, s) => breathDraft(kk as never, s) as never)).toBe(Math.floor(b0 * 1.5))
    const s0 = hp([], (kk, s) => sleepDraft(kk as never, s) as never)
    expect(s0).toBeGreaterThan(0)
    expect(hp(['pk_fast_healer'], (kk, s) => sleepDraft(kk as never, s) as never)).toBeGreaterThan(s0)
  })

  it('認床：不在自己的住處睡，感載只退一半（無條件捨去），多一拍 rest.load', () => {
    const k = K()
    const load = (perks: string[]) => {
      const d = sleepDraft(k as never, withPerks(perks, { pc: { load: 9 } }))
      return { cleared: -d.changes.filter((c) => c.op === 'actor.track' && (c as Rec).track === 'load').reduce((n, c) => n + (c as Rec).delta, 0), beats: d.timeline.map((b) => b.tag) }
    }
    expect(load([]).cleared).toBe(9)
    const picky = load(['picky_sleeper'])
    expect(picky.cleared).toBe(4)
    expect(picky.beats).toContain('rest.load')
  })
})

describe('不變式 2332：沉溺每次上升 sink_gain（核心 sinkRise、sinkStepOf）', () => {
  it('sinkRise：max(1, amount + step)；0 照舊 0；布林是 sink_resist 的舊寫法', () => {
    expect(sinkRise(3, -1)).toBe(2)
    expect(sinkRise(1, -3)).toBe(1)
    expect(sinkRise(2, 1)).toBe(3)
    expect(sinkRise(0, 1)).toBe(0)
    expect(sinkRise(3, true)).toBe(2)
    expect(sinkRise(3, false)).toBe(3)
  })

  it('sinkStepOf ＝ sink_gain（＋ sink_resist 的 −1）；效果 sink 照它算', () => {
    const k = K()
    expect(sinkStepOf(k.stats, withPerks(['pk_slow_drift']), 'pc', [])).toBe(-1)
    expect(sinkStepOf(k.stats, withPerks(['fl_fast_drift']), 'pc', ['sink_resist'])).toBe(0)
    expect(sinkStepOf(k.stats, undefined, 'pc', ['sink_resist'])).toBe(-1)
    const gain = (perks: string[]) => {
      const s = withPerks(perks)
      const r = k.effects.resolve([{ kind: 'sink', amount: 3 }], effectCtx(k, s, { source: 'builtin', actor: 'pc' }))
      return r.changes.filter((c) => c.op === 'actor.track' && (c as Rec).track === 'sink').reduce((n, c) => n + (c as Rec).delta, 0)
    }
    expect([gain([]), gain(['pk_slow_drift']), gain(['fl_fast_drift'])]).toEqual([3, 2, 4])
  })
})

describe('不變式 2333：輿論戰第一回合的編輯點 opinion_first_edit', () => {
  it('每場第一回合每個座位多 n 點；數值夾 0～3', () => {
    const PACK: ContentPack = {
      id: 'op_m7', content: {
        topic: [{ id: 'tp', name: '議題', kind: 'ignite', scores: { kaleido: 1, sakura: 1, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: [], people: [], types: ['scandal'] } }],
        pr_opponent: [{ id: 'pr', name: '公關', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] }],
        opinion_card: [{ id: 'card_fact', name: '報導', kind: 'line', cost: 2, wind: 2 }],
        perk: EXTRA.filter((p) => p.id === 'pk_opinion_edge'),
      } as unknown as ContentPack['content'],
    }
    const war = (perks: string[]): War => {
      const { game } = makeGame({ features: [opinionFeature, perksFeature], content: [METER_CONTENT, PACK], pc: { perks }, patch: { time: { day: 3, hour: 10, minute: 0 } } })
      game.launch('opinion', { topic: 'tp', foe: 'pr' })
      return (game.state.ext.opinion as { war: War }).war
    }
    const a = war([]).desk[0]!
    const b = war(['pk_opinion_edge']).desk[0]!
    expect(b.ep).toBe(a.ep + 1)
    const k = K()
    expect(k.stats.hasStat('opinion_first_edit')).toBe(true)
  })
})

describe('不變式 2334：場景開場主動權 scene_lead', () => {
  it('主角的加、對方的減', () => {
    const k = K()
    const o = { pc: 'pc', partner: 'bud', nature: 'mutual', role: 'none' } as const
    const bud = (perks: string[] = []) => makeActor({ id: 'bud', name: '對方', role: 'companion', perks })
    const base = openingInit(k as never, withPerks([], { actors: [bud()] }), o)
    expect(openingInit(k as never, withPerks(['pk_takes_lead'], { actors: [bud()] }), o)).toBe(Math.min(100, base + 10))
    expect(openingInit(k as never, withPerks([], { actors: [bud(['pk_takes_lead'])] }), o)).toBe(Math.max(0, base - 10))
  })
})

describe('不變式 2335：每劑的成癮 addiction_gain（AQ3）', () => {
  it('每劑 max(1, per_dose + n)：酒量好 −1、貪杯 +1', () => {
    const k = K()
    k.content.load('item', [{ id: 'dr_m7', name: '測試藥', desc: '測試。', category: 'consumable', grade: 1, size: 1, legal: 'free', drug: { addiction: { per_dose: 3, withdrawal: { days: 3, effects: [] } } } }, { id: 'dr_m7_1', name: '輕藥', desc: '測試。', category: 'consumable', grade: 1, size: 1, legal: 'free', drug: { addiction: { per_dose: 1, withdrawal: { days: 3, effects: [] } } } }] as never)
    const after = (perks: string[], id = 'dr_m7', count = 1) => doseResult(k as never, withPerks(perks), 'pc', [{ id, count }]).addiction[id]!.after
    expect([after([]), after(['holds_liquor']), after(['fl_heavy_drinker'])]).toEqual([3, 2, 4])
    expect(after(['holds_liquor'], 'dr_m7_1')).toBe(1)
    expect(after(['holds_liquor'], 'dr_m7', 2)).toBe(4)
  })
})

describe('不變式 2336：媒體的素材品質讀檢定修正（標籤 footage）', () => {
  it('基本功那一項 ＝ 每個人每一項的等級＋檢定修正，取最高（好眼光 +2 讓調查 1 級算 3 級）', () => {
    const k = K()
    const rec = { id: 'r1', at: 0, source: { kind: 'test' }, label: 'x', by: 'pc', grade: 5, type: 'daily', involves: {}, marks: [], exclusive: false, pov: { kind: 'self_pov' } } as never
    const part = (perks: string[]) => qualityParts(k as never, withPerks(perks, { pc: { skills: { investigate: 1 } } }), rec).parts.find((p) => p.label === '基本功')?.value ?? 0
    expect(part([])).toBe(0)
    expect(part(['pk_camera_eye'])).toBe(1)
  })
})

describe('不變式 2337：取得時結算一次 grant（AQ12、S10）', () => {
  it('perkGrantChanges：照順序、沒有 grant 的略過；種類沒有人註冊、套不上去的寫提醒不擋；不改傳進來的 state', () => {
    const k = K()
    const s = withPerks([])
    const before = JSON.stringify(s)
    const r = perkGrantChanges(k, s, 'pc', ['tough', 'owes_a_favor'])
    expect(r.changes).toContainEqual(expect.objectContaining({ op: 'favor.add', who: 'npc_lian', size: 'small' }))
    expect(r.lines.join('')).toContain('阿蓮')
    expect(JSON.stringify(s)).toBe(before)
    const kk = perkKernel([P('x_g', { grant: [{ kind: 'nope' }] }), P('x_bad', { grant: [{ kind: 'perk', id: 'no_such' }] })])
    const notes = perkGrantChanges(kk, makeState(), 'pc', ['x_g', 'x_bad']).notes
    expect(notes.map((n) => n.path)).toEqual(['perk.x_g.grant[0]', 'perk.x_bad.grant[0]'])
    expect(notes[0]!.notice).toContain('沒有功能接得住')
    expect(notes[1]!.notice).toContain('套不上去')
  })

  it('效果 perk：給的時候接上 grant 的變更（白話併在那一行）；拿掉不退回', () => {
    const k = K()
    const s = withPerks([])
    const r = k.effects.resolve([{ kind: 'perk', id: 'owes_a_favor' }], effectCtx(k, s, { source: 'builtin', actor: 'pc' }))
    expect(r.errors).toEqual([])
    expect(r.changes.map((c) => c.op)).toEqual(['actor.perk', 'favor.add'])
    expect(r.lines[0]).toMatch(/^染上：欠著人情（.*阿蓮.*）$/)
    const has = withPerks(['owes_a_favor'])
    const off = k.effects.resolve([{ kind: 'perk', id: 'owes_a_favor', remove: true }], effectCtx(k, has, { source: 'builtin', actor: 'pc' }))
    expect(off.changes.map((c) => c.op)).toEqual(['actor.perk'])
  })

  it('建角：出身特質與買的特質的 grant 在生命軌跡之後結算', () => {
    const PACK: ContentPack = { id: 'cr_m7', content: { perk: [{ id: 'fl_owes', name: '欠著人情', category: 'social', cost: 1, flaw: true, desc: '欠一個小人情。', grant: [{ kind: 'owed', who: 'npc_ray', size: 'small' }] }] } as unknown as ContentPack['content'] }
    const { game } = makeGame({ scenario: 'beforeCreation', features: [creationFeature, perksFeature, favorsFeature], content: [MINI_PACK, PACK] })
    const draft: CreationDraft = {
      name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
      attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
      skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'fl_owes'],
    }
    const r = buildCreationReport(game.k, game.state, draft)
    expect(r.changes.find((c) => c.op === 'favor.add')).toMatchObject({ who: 'npc_ray', size: 'small' })
    game.commit(r)
    expect(JSON.stringify(game.state.ext.favors ?? game.state)).toContain('npc_ray')
  })
})

describe('不變式 2338：資料（engine/data 的 29 筆特質、行動種類、欄位表）', () => {
  const byId = (id: string): PerkEntry => (PERKS as unknown as PerkEntry[]).find((p) => p.id === id)!

  it('29 筆照 CHARACTER 4.5 的引擎寫法', () => {
    expect(PERKS).toHaveLength(29)
    expect(byId('steady_hands').effects).toEqual([{ mod: 'hit', amount: 1, layer: 'meat' }])
    expect(byId('steady_hands').stats).toBeUndefined()
    expect(byId('smells_trouble').effects).toEqual([{ mod: 'initiative', amount: 3 }])
    expect(byId('owes_a_favor').grant).toEqual([{ kind: 'owed', who: 'npc_lian', size: 'small' }])
    expect(byId('black_market_regular').stats).toEqual({ 'income_pct.black_market': 15 })
    expect(byId('photogenic').stats).toEqual({ 'income_pct.live': 15 })
    expect(byId('origin_pleasure').stats).toEqual({ 'income_pct.pleasure': 15 })
    expect(byId('holds_liquor').stats).toEqual({ addiction_gain: -1 })
    expect(byId('picky_sleeper').stats).toEqual({ rest_load_away_pct: -50 })
    expect(byId('sensitive_body').stats).toEqual({ scene_fit_start: 2 })
    expect(byId('looks_reliable').checks).toEqual({ tags: ['target:authority'], bonus: 2 })
    expect(byId('origin_corp').checks).toEqual({ tags: ['target:corp'], bonus: 2 })
    expect(byId('afraid_of_pain').checks).toEqual({ tags: ['hurt'], bonus: -2 })
    expect(byId('good_voice').checks).toEqual({ skills: ['perform'], tags: ['live'], bonus: 2 })
    expect(byId('weak_to_pink_lace').checks).toEqual({ skills: ['composure'], tags: ['lace:pink'], bonus: -2 })
    expect(byId('origin_oldport')).toMatchObject({ name: '懂碼頭的規矩', checks: { skills: ['negotiate'], tags: ['place:oldport'], bonus: 2 } })
    expect(byId('origin_under').checks).toEqual({ tags: ['scan'], bonus: 2 })
    // 每一筆 stats 都有功能定義
    const k = K()
    for (const p of PERKS as unknown as PerkEntry[]) for (const id of Object.keys(p.stats ?? {})) expect(k.stats.hasStat(id), `${p.id}.${id}`).toBe(true)
  })

  it('欄位表：perk 有 effects、grant（json）；job 有 kinds', () => {
    const perk = JSON.parse(readFileSync(new URL('../../data/schemas/perk.json', import.meta.url), 'utf8'))
    expect(perk.properties.effects['x-cpp'].widget).toBe('json')
    expect(perk.properties.grant['x-cpp'].widget).toBe('json')
    const job = JSON.parse(readFileSync(new URL('../../data/schemas/job.json', import.meta.url), 'utf8'))
    expect(job.properties.kinds.type).toBe('array')
  })
})

describe('不變式 2339：工作的 kinds 欄位', () => {
  it('kinds 要是字串陣列', () => {
    const k = K()
    expect(reason(() => k.content.load('job', [{ id: 'jb_bad', name: '壞', facility: 'fac_bar', wage: 10, pay: 'cred', stages: [{ name: '新人', mult: 1 }], kinds: 'pleasure' }] as never))).toContain('kinds')
  })
})

describe('不變式 2340：衍生數值的定義與夾值（V3）', () => {
  it('每一個 V3 的數值都有人定義，給太多、太少照工單的範圍夾', () => {
    const k = K()
    const ranges: Array<[string, number, number]> = [['sink_gain', -5, 5], ['rest_heal_pct', -90, 200], ['rest_load_away_pct', -100, 0], ['opinion_first_edit', 0, 3], ['scene_lead', -50, 50], ['addiction_gain', -5, 5], ['income_pct.x', -90, 300]]
    const hi = withPerks(['x_extreme_hi'])
    const lo = withPerks(['x_extreme_lo'])
    for (const [id, min, max] of ranges) {
      expect(k.stats.hasStat(id), id).toBe(true)
      expect([k.stats.stat(lo, 'pc', id), k.stats.stat(hi, 'pc', id)], id).toEqual([min, max])
    }
  })
})

describe('不變式 2341：白箱「特質：重複…」的期望值補 over', () => {
  it('features.whitebox 的期望值有 over: 0', () => {
    expect(readFileSync(new URL('../whitebox/features.whitebox.test.ts', import.meta.url), 'utf8')).toContain("toEqual({ left: 2, perks: 1, flaws: 0, over: 0 })")
  })
})
