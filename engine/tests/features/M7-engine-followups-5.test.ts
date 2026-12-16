// dev/work/M7-engine-followups-5.md（使用者已定案的一批引擎改動；2026-12-05）的驗收。不變式 2150～2172（2173～2179 保留）。
// 規格：dev/adr/0037；IMP-12-net-batch 第 7 節 U2～U11；import-plan 第 9 節 X4、X7、Y5、AC5 (a)；M7-plan 9.37 HC1、9.39 GP7、GP10、9.40 HE1。
// 跑法：npx vitest run tests/features/M7-engine-followups-5.test.ts

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, Change, ContentPack, Feature, Origin, Report, ReportDraft } from '../../src'
import { ContentError, effectCtx, meterOf, preferOf } from '../../src'
import { chooseBranch, chooseFace, commissionView, readRun, stageEffects, targetCast } from '../../src/features/commission'
import { attackParts } from '../../src/features/commission/model'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { acceptDefeat, defeatFeature, defeatOf, defeatView, winnersOf } from '../../src/features/defeat'
import { enemyMode, unitMode } from '../../src/features/enemies'
import { enemyUnit } from '../../src/features/enemies/stats'
import type { FixerEntry, Offer } from '../../src/features/fixer'
import { generate, modifierProblems } from '../../src/features/fixer'
import { traceDelta } from '../../src/features/netrun/common'
import type { Cell, War } from '../../src/features/opinion'
import { Run, answerBribe, endTurn, evalWhen, opinionFeature, parseWhen, playCard, whenVars } from '../../src/features/opinion'
import { securityFeature } from '../../src/features/security'
import { BATTLE_SETUPS, METER_CONTENT, TEST_NET_COMBAT, laceUnit, makeActor, makeCityGame, makeGame, makeWorldGame, meterFeature, observed, testMeter, testWorld } from '../../src/testkit'

type Rec = Record<string, any>
const worldWith = (patch: (c: Record<string, Rec[]>) => void, actors: ReturnType<typeof makeActor>[] = []) => {
  const pack = testWorld()
  patch(pack.content as unknown as Record<string, Rec[]>)
  return makeWorldGame({ world: pack, actors }).game
}
/** 三位夥伴（companion 一出生就在隊伍裡；加主角四人）：FIX-scale 之後不足四人遭遇會照人數縮減，這幾條要的是模板原樣的遭遇 */
const CREW = [1, 2, 3].map((i) => makeActor({ id: `crew_${i}`, name: `夥伴${i}`, role: 'companion' }))
let base: ReturnType<typeof worldWith> | undefined
/** 一筆敵人的格式問題（照載入時的檢查；寫了 base 的照 base 展開）。 */
const problems = (e: Rec): string => (base ??= worldWith(() => {})).k.content.validate('enemy', [e]).join('；')
/** 一隻網內的敵人（照 worldNet 的蕾絲改）。 */
const netFoe = (id: string, o: Rec = {}): Rec => ({
  id, name: id, desc: '測試用的網內敵人。', faction: 'none', rank: 'minion', grades: [1, 5], kind: 'program',
  position: { prefer: [1, 2], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
  constructs: [{ id: `cs_${id}`, class: 'pistol', type: 'neural', ram: 1 }], ...o,
})
const withFoe = (e: Rec) => (c: Record<string, Rec[]>) => { c.enemy = [...(c.enemy ?? []), e] }
const unitOf = (g: ReturnType<typeof worldWith>, id: string) => enemyUnit(g.k as never, g.state, { id }, { grade: 2, allyCount: 1, mode: 'net' })

// =================================================================================================================================
// 第 1 項：網內敵人的欄位
// =================================================================================================================================
describe('不變式 2150：構裝的 ram 收 0～6（0 是不花 RAM）', () => {
  it('ram 0 收、7 不收；單位的那一件 RAM 是 0', () => {
    expect(problems((netFoe('en_t_ram0', { constructs: [{ id: 'cs_r0', class: 'pistol', type: 'neural', ram: 0 }] })))).toBe('')
    expect(problems((netFoe('en_t_ram7', { constructs: [{ id: 'cs_r7', class: 'pistol', type: 'neural', ram: 7 }] })))).toContain('ram')
    const g = worldWith(withFoe(netFoe('en_t_ram0', { constructs: [{ id: 'cs_r0', class: 'pistol', type: 'neural', ram: 0 }] })))
    expect((unitOf(g, 'en_t_ram0').weapons[0] as Rec).pool).toEqual({ ram: 0 })
  })
})

describe('不變式 2151：ai.flee_below 選填，沒寫當 0（不撤退）', () => {
  it('沒寫照樣收；單位的 fleeBelow 是 0；寫錯照舊擋', () => {
    expect(problems((netFoe('en_t_nf', { ai: { prefer: 'weakest', focus: 1 } })))).toBe('')
    expect(problems((netFoe('en_t_nf2', { ai: { focus: 1, flee_below: 2 } })))).toContain('flee_below')
    const g = worldWith(withFoe(netFoe('en_t_nf', { ai: { prefer: 'weakest', focus: 1 } })))
    expect(unitOf(g, 'en_t_nf').ai!.fleeBelow).toBe(0)
  })
})

describe('不變式 2152：copy（開場複製一個入侵者）：寫了就可以不寫站位與武器', () => {
  it('copy 收 { pick: intruder, damage_type? }；單位先用預設站位、沒有武器；寫錯的擋', () => {
    const copy = netFoe('en_t_copy', { copy: { pick: 'intruder', damage_type: 'pleasure' }, position: undefined, constructs: undefined })
    expect(problems((copy))).toBe('')
    expect(problems((netFoe('en_t_copy2', { position: undefined })))).toContain('position')
    expect(problems((netFoe('en_t_copy3', { copy: { pick: 'someone' } })))).toContain('copy')
    const g = worldWith(withFoe(copy))
    const u = unitOf(g, 'en_t_copy')
    expect(u.weapons).toEqual([])
    expect(u.ai!.prefer_slots).toEqual([1, 2])
  })
})

describe('不變式 2153：打法多 none（不攻擊）與 employer（照雇主；這一批當 lethal）', () => {
  it('none：不能有武器構裝；employer：現實的敵人照 lethal', () => {
    expect(problems((netFoe('en_t_none', { mode: 'none', constructs: undefined })))).toBe('')
    expect(problems((netFoe('en_t_none2', { mode: 'none' })))).toContain('none')
    expect(problems((netFoe('en_t_none3', { ai: { focus: 1, mode: 'none' }, constructs: undefined })))).toBe('')
    expect(enemyMode({ kind: 'human', ai: { focus: 1, flee_below: 0 }, mode: 'employer' } as never)).toBe('employer')
    expect(unitMode({ kind: 'human', ai: { focus: 1, flee_below: 0 }, mode: 'employer' } as never)).toBe('lethal')
    expect(enemyMode({ kind: 'program', ai: { focus: 1, flee_below: 0 }, mode: 'none' } as never)).toBe('none')
  })
})

describe('不變式 2154：化身寫 kind human、human: true 加 constructs 維持合法', () => {
  it('收；沒有 weapons 也收', () => {
    expect(problems((netFoe('en_t_avatar', { kind: 'human', mode: 'capture' })))).toBe('')
  })
})

describe('不變式 2155：ai.prefer_by_color：單位照身上的 lace:<顏色> 標籤挑偏好（核心 preferOf）', () => {
  it('格式：鍵是蕾絲顏色、值是偏好；單位帶 ai.prefer_by_tag；preferOf 照標籤', () => {
    const flux = netFoe('en_t_flux', { kind: 'lace', color: 'pink', ai: { prefer: 'overloaded', prefer_by_color: { pink: 'overloaded', black: 'weakest' }, focus: 1.2, flee_below: 0 } })
    expect(problems((flux))).toBe('')
    expect(problems((netFoe('en_t_flux2', { ai: { focus: 1, prefer_by_color: { red: 'weakest' } } })))).toContain('prefer_by_color')
    expect(problems((netFoe('en_t_flux3', { ai: { focus: 1, prefer_by_color: { pink: 'kindest' } } })))).toContain('prefer_by_color')
    const g = worldWith(withFoe(flux))
    const u = unitOf(g, 'en_t_flux')
    expect(u.ai!.prefer_by_tag).toEqual({ 'lace:pink': 'overloaded', 'lace:black': 'weakest' })
    const as = (tags: string[]) => ({ tags, ai: { ...u.ai } }) as unknown as BattleUnit
    expect(preferOf(as(['lace', 'lace:pink']))).toBe('overloaded')
    expect(preferOf(as(['lace', 'lace:black']))).toBe('weakest')
    expect(preferOf({ tags: [], ai: { prefer: 'leader' } } as unknown as BattleUnit)).toBe('leader')
  })
})

// =================================================================================================================================
// 第 2 項：戰敗欄（U11）
// =================================================================================================================================
interface Heard { kind: string; origin: Origin; outcome: string; result: Record<string, unknown> }
const caller = (log: Heard[]): Feature => ({
  id: 'caller',
  install(k) {
    k.hooks.on('activity.end', 'caller', (p) => {
      if (p.kind !== 'defeat') return
      log.push({ kind: p.kind, origin: p.origin, outcome: p.outcome, result: p.result })
      return undefined
    })
  },
})
const enemyStub: Feature = { id: 'enemy_stub', install: (k) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }
const ev = (id: string, o: Rec = {}): Rec => ({
  id, name: id, kind: 'generic', factions: [], fails_commission: true,
  versions: { default: { text: `${id}：開頭。`, stages: [{ options: [{ id: 'plain', text: '繼續。', outcomes: { any: [] } }] }] } }, ...o,
})
const DEFEAT_PACK: ContentPack = {
  id: 'fu5_defeat',
  content: {
    faction: [{ id: 'a', name: '勢力甲', short: '甲', class: 'corp' }, { id: 'b', name: '勢力乙', short: '乙', class: 'corp' }],
    enemy: [
      { id: 'f_inherit', name: '跟班', kind: 'program', defeat: 'inherit' },
      { id: 'f_none', name: '不打人的', kind: 'program', defeat: 'none' },
      { id: 'f_lab', name: '寫種類的', kind: 'program', defeat: 'lab' },
      { id: 'f_dc', name: '斷線的', kind: 'program', defeat: { disconnect: true, sink: 5, deposit: true } },
      { id: 'f_two', name: '兩段的', kind: 'program', defeat: { event: 'pinned', then: 'lab' } },
    ],
    defeat_event: [ev('df_a', { factions: ['a'] }), ev('ev_pinned', { kind: 'pinned' }), ev('ev_lab_b', { kind: 'lab', factions: ['b'] }), ev('ev_lab_a', { kind: 'lab', factions: ['a'] }), ev('df_generic', { default: true })],
  },
} as unknown as ContentPack
const netSetup = (...foes: string[]): BattleSetup => {
  const s = BATTLE_SETUPS.net()
  return {
    ...s,
    foes: foes.map((enemy) => ({ from: 'unit', unit: laceUnit('minion', 1, { enemy, tags: ['program'] } as never) as unknown as Rec })),
    origin: { ...s.origin!, escapable: false, faction: 'a', ext: { by: 'caller', ref: 'r1' } },
  } as BattleSetup
}
function arena(setup: BattleSetup) {
  const log: Heard[] = []
  const { game } = makeGame({
    features: [defeatFeature, TEST_NET_COMBAT, directorFeature, eventRunFeature, enemyStub, caller(log)],
    content: [DEFEAT_PACK], seed: 2, pc: { gender: 'female' },
    patch: { money: { cred: 0, cash: 2000 }, rules: { defeatView: 'never' } as never },
  })
  game.startBattle(setup)
  return { g: game, log }
}
const down = (g: ReturnType<typeof arena>['g'], enemy: string) => { for (const u of Object.values(g.state.battle!.units)) if (u.enemy === enemy) u.out = 'down' }
async function lose(a: ReturnType<typeof arena>): Promise<Report[]> {
  a.g.state.battle!.result = { outcome: 'lose', text: '全隊倒下。' }
  const { result, violations } = await observed(a.g, () => a.g.finishBattle())
  expect(violations).toEqual([])
  return result.reports
}

describe('不變式 2156：defeat 寫 none 的不算贏的人；寫 inherit 的照同場的主人', () => {
  it('winnersOf：none 不列；只剩 inherit 站著時看同場其他（倒下的也算）敵人寫的', () => {
    const a = arena(netSetup('f_inherit', 'f_lab', 'f_none'))
    expect(winnersOf(a.g.k, a.g.state.battle!).enemies).toEqual(['lab'])
    down(a.g, 'f_lab')
    expect(winnersOf(a.g.k, a.g.state.battle!).enemies).toEqual(['lab'])
    const b = arena(netSetup('f_none', 'f_lab'))
    down(b.g, 'f_lab')
    expect(winnersOf(b.g.k, b.g.state.battle!)).toMatchObject({ enemies: [], faction: 'a' })
  })

  it('只剩 none 站著：照場地勢力的預設', async () => {
    const a = arena(netSetup('f_none', 'f_lab'))
    down(a.g, 'f_lab')
    await lose(a)
    expect(defeatOf(a.g.state)).toMatchObject({ event: 'df_a', tier: 'faction' })
  })
})

describe('不變式 2157：defeat 寫種類 id：找那個種類的事件，勢力對得上的優先', () => {
  it('lab：場地勢力是 a，選到 ev_lab_a（tier enemy）', async () => {
    const a = arena(netSetup('f_lab'))
    await lose(a)
    expect(defeatOf(a.g.state)).toMatchObject({ event: 'ev_lab_a', tier: 'enemy' })
  })
})

describe('不變式 2158：斷線：沒有事件視窗；接受時交回 disconnect、deposit', () => {
  it('等待中的戰敗帶 disconnect；接受之後 activity.end 的 result 有 disconnect: true、deposit: true', async () => {
    const a = arena(netSetup('f_dc'))
    await lose(a)
    const p = defeatOf(a.g.state)!
    expect(p).toMatchObject({ disconnect: { sink: 5, deposit: true }, skipped: true, stage: 'played' })
    // 0ih：斷線不拿現金也不拿裝備，戰敗頁的後果列照實寫
    expect(defeatView(a.g.k, a.g.state)!.accept).toMatchObject({ money_max: 0, gear_taken: false })
    const [rep] = a.g.commit(acceptDefeat(a.g.k, a.g.state))
    expect(a.log).toHaveLength(1)
    expect(a.log[0]!.result).toMatchObject({ disconnect: true, deposit: true, kind: 'disconnect' })
    expect(rep!.narration?.results?.join('')).toContain('斷線')
    expect(defeatOf(a.g.state)).toBeNull()
  })
})

describe('不變式 2159：兩段 { event, then }：先演 event；接受之後開戰敗入口演 then（發起的人只收第一段）', () => {
  it('pinned 之後是 lab', async () => {
    const a = arena(netSetup('f_two'))
    await lose(a)
    expect(defeatOf(a.g.state)).toMatchObject({ event: 'ev_pinned', then: 'lab' })
    const reports = a.g.commit(acceptDefeat(a.g.k, a.g.state))
    expect(a.log).toHaveLength(1)
    const second = defeatOf(a.g.state)
    expect(second).toMatchObject({ event: 'ev_lab_a' })
    expect(second!.origin).toMatchObject({ by: 'defeat' })
    expect(reports.length).toBeGreaterThan(0)
    a.g.commit(acceptDefeat(a.g.k, a.g.state))
    expect(a.log.filter((x) => x.origin.by === 'caller')).toHaveLength(1)
  })
})

describe('不變式 2160：defeat 的格式（敵人的檢查與欄位表）', { tags: ['code'] }, () => {
  it('收：事件或種類、陣列、inherit、none、disconnect、{ disconnect }、{ event, then }；不收：別的', () => {
    for (const d of ['lab', ['lab', 'fed'], 'inherit', 'none', 'disconnect', { disconnect: true }, { disconnect: true, sink: [5, 10], deposit: true }, { event: 'pinned', then: 'lab' }, { event: ['pinned'] }]) {
      expect(problems((netFoe('en_t_df', { defeat: d }))), JSON.stringify(d)).toBe('')
    }
    for (const d of [3, ['inherit'], { disconnect: false }, { disconnect: true, sink: -1 }, { disconnect: true, sink: [9, 2] }, { event: 'pinned', then: 3 }, { then: 'lab' }, { event: 'x', extra: 1 }]) {
      expect(problems((netFoe('en_t_df', { defeat: d }))), JSON.stringify(d)).toContain('defeat')
    }
    const schema = JSON.parse(readFileSync(new URL('../../data/schemas/enemy.json', import.meta.url), 'utf8')) as Rec
    expect(JSON.stringify(schema.properties.defeat)).toContain('disconnect')
  })
})

// =================================================================================================================================
// 第 3 項：scene 的 with: "target"（X4）
// =================================================================================================================================
const fixerOf = (g: { k: { content: { get: (k: string, id: string) => unknown } } }): FixerEntry => g.k.content.get('fixer', 'fx_tw_broker') as FixerEntry
const genMany = (g: ReturnType<typeof worldWith>, n = 20): Offer[] => Array.from({ length: n }, (_, i) => generate(g.k, g.state, { fixer: fixerOf(g), seed: `fu5_${i}` })).filter((o): o is Offer => o !== null && typeof o !== 'string')

describe('不變式 2161：decisive.with 寫 target：生成時換成這件委託的目標 id；演的時候不在就問 director.cast', () => {
  it('生成：commission.target 與決定性那一段的 goal.with', () => {
    const g = worldWith((c) => { c.commission_type = c.commission_type!.map((t) => ({ ...t, decisive: { kind: 'scene', with: 'target', goal: 'info' } })) })
    const offers = genMany(g)
    expect(offers.length).toBeGreaterThan(0)
    for (const o of offers) {
      const cm = o.commission as Rec
      expect(cm.target).toEqual({ id: `${cm.id}_target`, faction: cm.target_faction })
      const last = cm.stages.at(-1).faces.meat
      expect(last.goal).toMatchObject({ kind: 'scene', with: `${cm.id}_target` })
    }
  })

  it('targetCast：問 director.cast（npcs 照給的 id 生一個人）；已經在的不再問', () => {
    const g = worldWith(() => {})
    const def = { id: 'cm_x', target_faction: 'f_gang', target: { id: 'cm_x_target', faction: 'f_gang' } } as never
    const out = targetCast(g.k, g.state, def, 'cm_x_target')
    expect('changes' in out).toBe(true)
    const changes = (out as { changes: Change[] }).changes
    expect(changes.some((c) => c.op === 'actor.add' && (c as Rec).actor.id === 'cm_x_target')).toBe(true)
    g.state.actors.cm_x_target = makeActor({ id: 'cm_x_target', name: '目標' })
    expect(targetCast(g.k, g.state, def, 'cm_x_target')).toEqual({ changes: [] })
  })
})

// =================================================================================================================================
// 第 4、5、6、8 項
// =================================================================================================================================
describe('不變式 2162：special_map 的標記多三個選填布林 rogue_spot、colony_rest、colony_stall', () => {
  it('欄位表看得到', () => {
    const text = readFileSync(new URL('../../data/schemas/special_map.json', import.meta.url), 'utf8')
    for (const key of ['rogue_spot', 'colony_rest', 'colony_stall']) expect(text, key).toMatch(new RegExp(`"${key}": \\{\\s*"type": "boolean"`))
  })
})

describe('不變式 2163：log.keep（social）只留 action 對得上 feed.sources 的報告', () => {
  it('對不上的報告不在名單裡；對得上的在', () => {
    const { game } = makeCityGame()
    const d = (action: string): ReportDraft => ({ kind: 'event', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: action } })
    const [noise] = game.commit(d('test.noise'))
    const [close] = game.commit(d('event.close'))
    const got = game.k.hooks.run('log.keep', { state: game.state }).find((x) => x.owner === 'social')!.result as string[]
    expect(got).toContain(close!.id)
    expect(got).not.toContain(noise!.id)
  })
})

describe('不變式 2164：敵對值的區倍率分勢力：勢力的 hostility_mult → 區照勢力寫的 → 區的 * → 1', () => {
  const FACTIONS = [
    { id: 'f_corp', name: '公司', short: '公司', class: 'corp', hostility_mult: { oldport: 0 } },
    { id: 'f_gang', name: '幫派', short: '幫派', class: 'street' },
    { id: 'f_eden', name: '伊甸園', short: '伊甸', class: 'corp', hostility_mult: { kabuki42: 1 } },
  ]
  const DISTRICTS = [{ id: 'oldport', name: '舊港' }, { id: 'kabuki42', name: '四十二番街', hostility_mult: { '*': 0.5 } }]
  const DISTRICT_KIND: Feature = { id: 'fu5_districts', install: (k) => k.content.defineKind({ kind: 'district', owner: 'fu5', validate: () => [] }) }
  const at = (district: string, faction: string, amount = 6): number => {
    const g = makeGame({
      features: [DISTRICT_KIND, securityFeature], content: [{ id: 'fu5_sec', content: { faction: FACTIONS, district: DISTRICTS } } as unknown as ContentPack],
      patch: { location: { district, block: 'x', scene: '一個地方' } },
    }).game
    const r = g.k.effects.resolve([{ kind: 'hostility', key: faction, amount }], effectCtx(g.k, g.state, { source: 'builtin' }))
    g.commit({ kind: 'event', action: 'test.give', location: { district }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
    return meterOf(g.k, g.state, 'hostility', faction)
  }
  it('舊港：公司 0、幫派照加；四十二番街：一般 ×0.5、伊甸園 ×1', () => {
    expect(at('oldport', 'f_corp')).toBe(0)
    expect(at('oldport', 'f_gang')).toBe(6)
    expect(at('kabuki42', 'f_gang')).toBe(3)
    expect(at('kabuki42', 'f_eden')).toBe(6)
  })
  it('格式：hostility_mult 要是 { 區: 0 以上的數字 }', () => {
    const bad = (v: unknown) => () => makeGame({ features: [DISTRICT_KIND, securityFeature], content: [{ id: 'x', content: { faction: [{ id: 'f', name: 'f', short: 'f', class: 'corp', hostility_mult: v }] } } as unknown as ContentPack] })
    expect(bad({ oldport: -1 })).toThrow(ContentError)
    expect(bad(2)).toThrow(ContentError)
    expect(bad({ oldport: 0 })).not.toThrow()
  })
})

// ---- 委託（照 testWorld 的辦公室副本；mod_fx 直接寫在副本上） ----
const officeWith = (modFx: Rec[], links: Rec = {}) => worldWith((c) => {
  c.commission = c.commission!.map((m) => (m.id === 'cm_tw_office' ? { ...m, mod_fx: modFx, links: { ...m.links, ...links } } : m))
}, CREW)
const enter = (g: ReturnType<typeof worldWith>, branch = 'assault'): Report[] => {
  // 潛行的分支要隱匿 2 級
  g.state.actors[g.state.pc!]!.skills.stealth = 2
  g.launch('commission', { def: 'cm_tw_office' }, { by: 'fixer', ref: 'fx_1' })
  g.commit(chooseFace(g.k, g.state, 'meat'))
  return g.commit(chooseBranch(g.k, g.state, branch, {}))
}
const mapExt = (g: ReturnType<typeof worldWith>): Rec => g.state.maps.instances[readRun(g.state)!.map!]!.ext as Rec

describe('不變式 2170：commission.view 的 LinkRow 帶 major_only', () => {
  it('拿到的連動寫了 major_only：那一列 major_only: true；沒寫的不帶', () => {
    const g = officeWith([], { lk_big: { type: 'ease', name: '大勝的內線', major_only: true }, lk_small: { type: 'ease', name: '小內線' } })
    enter(g)
    ;(g.state.ext.commission as Rec).links.push({ id: 'lk_big', from: 1, face: 'meat' }, { id: 'lk_small', from: 1, face: 'meat' })
    const rows = commissionView(g.k, g.state)!.links
    expect(rows.find((r) => r.id === 'lk_big')).toMatchObject({ major_only: true })
    expect(rows.find((r) => r.id === 'lk_small')!.major_only).toBeUndefined()
  })
})

// =================================================================================================================================
// 第 7 項：委託詞條的效果（GP10）
// =================================================================================================================================
describe('不變式 2165：詞條的 stage 收 pick、decisive；lock_face.stage 收 pick；生成時定好寫進 mod_fx', () => {
  it('modifierProblems', () => {
    const m = (effect: Rec) => modifierProblems({ name: 'x', text: 'x。', effect })
    expect(m({ stage: 'pick', foes_minus: 1 })).toEqual([])
    expect(m({ stage: 'decisive', foes_add: ['elite'] })).toEqual([])
    expect(m({ lock_face: { stage: 'pick', face: 'net' } })).toEqual([])
    expect(m({ alert_start: -10, alert_rise: -5, trace_start: 15, trace_rise: -2 })).toEqual([])
    expect(m({ checks: [{ skills: ['stealth'], face: 'meat', tier: 1, bonus: -2 }], attack: { bonus: -2, range_min: 5 } })).toEqual([])
    expect(m({ extra_encounter: { ranks: ['minion', 'minion'] }, reinforce: { faction: 'police', count: 0 } })).toEqual([])
    expect(m({ foes_plus: 1, also: [{ stage: 'decisive', foes_add: ['elite'] }] })).toEqual([])
    for (const bad of [{ stage: 'later' }, { lock_face: { stage: 'decisive', face: 'net' } }, { foes_add: ['king'] }, { alert_rise: 30 }, { checks: [{ tier: 3 }] }, { attack: { range_min: 2 } }, { also: [{ lock_face: { stage: 1, face: 'net' } }] }, { reinforce: { count: 9 } }]) {
      expect(m(bad), JSON.stringify(bad)).not.toEqual([])
    }
  })

  it('生成：pick 定成一個有現實面的階段、decisive 是最後一個；foes_add 加進那一段的遭遇', () => {
    const g = worldWith((c) => {
      c.commission_modifier = [
        { id: 'm_pick', name: '挑一段', text: '挑一段。', effect: { stage: 'pick', alert_rise: 5 } },
        { id: 'm_dec', name: '決定性', text: '決定性。', effect: { stage: 'decisive', foes_add: ['elite'], extra_encounter: { ranks: ['minion'] } } },
      ]
    })
    const offers = genMany(g)
    expect(offers.length).toBeGreaterThan(0)
    for (const o of offers) {
      const cm = o.commission as Rec
      const total = cm.stages.length
      for (const fx of cm.mod_fx ?? []) {
        expect(Number.isInteger(fx.stage), JSON.stringify(fx)).toBe(true)
        if (fx.id === 'm_dec') expect(fx.stage).toBe(total)
        expect(cm.stages[fx.stage - 1].faces.meat).toBeDefined()
      }
      if ((cm.modifiers ?? []).includes('m_dec')) {
        expect(cm.stages[total - 1].faces.meat.encounter).toContain('elite')
        expect(cm.mod_fx.find((x: Rec) => x.id === 'm_dec')).toMatchObject({ extra_encounter: { ranks: ['minion'] } })
        expect(cm.mod_fx.find((x: Rec) => x.id === 'm_dec').foes_add).toBeUndefined()
      }
    }
  })
})

describe('不變式 2165（續）：lock_face 與 stage 都寫 pick 時落在同一個階段', () => {
  it('內海的類型：鎖成只有現實的那一段，就是 mod_fx 的那一段', () => {
    const g = worldWith((c) => {
      c.commission_modifier = [{ id: 'm_black', name: '停電', text: '停電。', effect: { lock_face: { stage: 'pick', face: 'meat' }, stage: 'pick', alert_rise: -5 } }]
    })
    const fixer = g.k.content.get('fixer', 'fx_tw_netbroker') as FixerEntry
    const offers = Array.from({ length: 30 }, (_, i) => generate(g.k, g.state, { fixer, seed: `fu5_lock_${i}` })).filter((o): o is Offer => o !== null && typeof o !== 'string')
    const used = offers.filter((o) => ((o.commission as Rec).modifiers ?? []).includes('m_black'))
    expect(used.length).toBeGreaterThan(0)
    for (const o of used) {
      const cm = o.commission as Rec
      const fx = cm.mod_fx.find((x: Rec) => x.id === 'm_black')
      expect(Object.keys(cm.stages[fx.stage - 1].faces)).toEqual(['meat'])
    }
  })
})

describe('不變式 2166：mod_fx 在那一段生效：遭遇少幾個、多一場遭遇、增援、警戒起始', () => {
  it('第 1 段：遭遇 3 → 2、第二個保全崗多一場、沒有增援、警戒 +10；from 記 mod:<id>', () => {
    const g = officeWith([{ id: 'm1', stage: 1, foes_minus: 1, extra_encounter: { ranks: ['minion'] }, reinforce: { count: 0 }, alert_start: 10 }])
    enter(g)
    const ext = mapExt(g)
    // 0ew-3 起守衛記成「組」：主遭遇 guards.main（站崗位 G1），詞條多出來的一場 guards.extra（站另一個崗位 G2）
    expect(ext.guards.main.foes).toHaveLength(2)
    expect(ext.guards.main.members).toEqual([{ post: 'G1', count: 2 }])
    expect(ext.guards.extra.foes).toHaveLength(1)
    expect(ext.guards.extra.members).toEqual([{ post: 'G2', count: 1 }])
    expect(ext.reinforce).toEqual([])
    expect(meterOf(g.k, g.state, 'alert', readRun(g.state)!.map!)).toBe(10)
    expect(stageEffects(g.state)!.from).toContain('mod:m1')
  })

  it('別的階段不生效；reinforce.faction 換增援的勢力', () => {
    const g = officeWith([{ id: 'm2', stage: 2, foes_minus: 1 }, { id: 'm3', reinforce: { faction: 'f_corp' } }])
    enter(g)
    const ext = mapExt(g)
    expect(ext.guards.main.foes).toHaveLength(3)
    expect(ext.guards.extra).toBeUndefined()
    expect(ext.reinforce.length).toBeGreaterThan(0)
    for (const r of ext.reinforce) expect(r.faction).toBe('f_corp')
  })
})

describe('不變式 2167：checks：那一段副本自己擲的檢定照基本功與面改 DC（tier × 3、再減 bonus）', () => {
  const dcOf = (rs: Report[]): number => (rs.flatMap((r) => r.timeline).find((b) => b.tag === 'commission.roll')!.data as Rec).dc
  it('潛行分支：stealth 高一檔、+1 → DC +2；對不上的基本功不改', () => {
    const plain = dcOf(enter(officeWith([]), 'duct'))
    expect(dcOf(enter(officeWith([{ id: 'm4', stage: 1, checks: [{ skills: ['stealth'], tier: 1, bonus: 1 }] }]), 'duct'))).toBe(plain + 2)
    expect(dcOf(enter(officeWith([{ id: 'm5', checks: [{ skills: ['negotiate'], tier: 2 }] }]), 'duct'))).toBe(plain)
    expect(dcOf(enter(officeWith([{ id: 'm6', checks: [{ face: 'net', tier: 2 }] }]), 'duct'))).toBe(plain)
  })
})

describe('不變式 2168：alert_rise、trace_rise：每次上漲加減（最少 0；下降不動）', () => {
  it('警戒：那一段的地圖警戒 +10 變 +15；下降照舊', () => {
    const g = officeWith([{ id: 'm7', alert_rise: 5 }])
    enter(g)
    const map = readRun(g.state)!.map!
    const before = meterOf(g.k, g.state, 'alert', map)
    g.commit({ kind: 'event', action: 'grid.test_alert', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'alert', key: map, delta: 10 }], outcome: { result: 'ok', summary: '警戒' } })
    expect(meterOf(g.k, g.state, 'alert', map)).toBe(before + 15)
    g.commit({ kind: 'event', action: 'grid.test_alert', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'alert', key: map, delta: -4 }], outcome: { result: 'ok', summary: '警戒' } })
    expect(meterOf(g.k, g.state, 'alert', map)).toBe(before + 11)
  })

  it('追蹤度：fx.trace_rise 在減半之後加減，最少 0', () => {
    const run = (fx: Rec) => ({ setup: { grade: 1, fx } }) as never
    expect(traceDelta(run({ trace_rise: -2 }), 5)).toBe(3)
    expect(traceDelta(run({ trace_rise: -2, trace_half: true }), 5)).toBe(1)
    expect(traceDelta(run({ trace_rise: -9 }), 5)).toBe(0)
    expect(traceDelta(run({ trace_rise: 3 }), -4)).toBe(-4)
  })
})

describe('不變式 2169：attack：那一段我方的命中加減；寫了距離只在範圍內算', () => {
  it('attackParts', () => {
    const list = [{ bonus: -2, range_min: 5 }, { bonus: 1 }]
    expect(attackParts(list, 2).map((p) => p.value)).toEqual([1])
    expect(attackParts(list, 5).map((p) => p.value)).toEqual([-2, 1])
    expect(attackParts([{ bonus: 2, range_max: 1 }], 3)).toEqual([])
  })
})

// =================================================================================================================================
// 第 9 項：輿論對手的 when（AC5 (a)）
// =================================================================================================================================
describe('不變式 2171：when 的文法多 or（and 先算）與新變數；寫錯的變數照舊擋', () => {
  const base = { round: 3, wind: 0, voice: 4, your_voice: 2, score_gap: 0, can_capture: 1, hand: 3, cred: 50 }
  const holds = (src: string, more: Rec = {}): boolean => {
    const r = parseWhen(src)
    if (!r.ok) throw new Error(r.error)
    return evalWhen(r.when, { ...base, ...more })
  }
  it('or 與 and', () => {
    expect(holds('you_relay == 1 or you_doujin == 1', { you_doujin: 1 })).toBe(true)
    expect(holds('you_relay == 1 or you_doujin == 1')).toBe(false)
    expect(holds('you_army_war >= 1 and score_gap <= -4 or you_fake_war >= 1 and score_gap <= -4', { you_fake_war: 1, score_gap: -5 })).toBe(true)
    expect(holds('you_army_war >= 1 and score_gap <= -4 or you_fake_war >= 1 and score_gap <= -4', { you_fake_war: 1, score_gap: -2 })).toBe(false)
  })
  it('新變數都收；沒算的當 0；不認得的擋', () => {
    for (const v of ['strength', 'points', 'releases', 'foe_cells', 'your_cells', 'foe_kaleido', 'you_whisper', 'foe_row_street', 'you_row_main', 'near_your_start', 'you_line', 'you_fuel', 'you_fake', 'you_army', 'you_mute', 'you_shift', 'you_apology', 'you_captured', 'you_took', 'you_fake_war', 'you_army_war', 'bribe_refused', 'hired']) {
      expect(parseWhen(`${v} >= 0`).ok, v).toBe(true)
    }
    expect(holds('you_took == 0')).toBe(true)
    expect(parseWhen('foe_murmur == 1').ok).toBe(false)
    expect(parseWhen('foe_row_side == 1').ok).toBe(false)
    expect(parseWhen('always or round > 1').ok).toBe(false)
  })
})

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const OP_PACK: ContentPack = {
  id: 'fu5_op',
  content: {
    topic: [{ id: 'tp_fu5', name: '測試議題', kind: 'ignite', scores: SC, involves: { factions: ['f_alpha'], people: [], types: [] } }],
    pr_opponent: [
      { id: 'pr_line', name: '看說法的', faction: 'f_alpha', strength: 2, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'you_line >= 1' }] },
      { id: 'pr_hired', name: '被雇來的', faction: 'f_beta', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'bribe', when: 'bribe_refused == 0', offer_per_grade: 1000 }] },
    ],
    opinion_card: [{ id: 'card_fact', name: '查證過的報導', kind: 'line', cost: 2, wind: 2 }],
  },
} as unknown as ContentPack
const opGame = () => makeGame({
  features: [meterFeature(testMeter({ kind: 'credibility', owner: 'test', name: '公信力', min: 0, max: 100, start: 50 })), opinionFeature],
  content: [METER_CONTENT, OP_PACK], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } },
}).game
const W = (g: ReturnType<typeof opGame>): War => (g.state.ext.opinion as { war: War }).war

describe('不變式 2172：when 的變數從戰役算：格子、強度、你剛結束的這一回合、收買被拒、被雇來的', () => {
  it('格子與強度、被雇來的', () => {
    const g = opGame()
    g.launch('opinion', { topic: 'tp_fu5', foe: 'pr_hired' })
    const w = W(g)
    for (const c of Object.keys(w.cells) as Cell[]) w.cells[c] = { owner: c === 'relay' || c === 'wall' ? 'foe' : c === 'doujin' ? 'you' : null }
    const v = whenVars(new Run(g.k, g.state, w, 't')) as Rec
    expect(v).toMatchObject({ strength: 1, foe_relay: 1, foe_wall: 1, you_doujin: 1, foe_kaleido: 0, foe_row_street: 2, you_row_circle: 1, foe_cells: 2, your_cells: 1, hired: 1, you_line: 0, bribe_refused: 0 })
  })

  it('你出了說法牌：對手那一回合的 you_line 是 1，看說法的對手發稿；沒出就不發', () => {
    const run = (playLine: boolean): Report[] => {
      const g = opGame()
      g.launch('opinion', { topic: 'tp_fu5', foe: 'pr_line' })
      W(g).hand = ['card_fact', ...W(g).hand]
      if (playLine) g.commit(playCard(g.k, g.state, { index: 0 }))
      return g.commit(endTurn(g.k, g.state))
    }
    const released = (rs: Report[]) => rs.flatMap((r) => r.timeline).some((b) => b.tag === 'opinion.foe.release')
    expect(released(run(true))).toBe(true)
    expect(released(run(false))).toBe(false)
  })

  it('拒絕收買之後 bribe_refused 是 1：條件 bribe_refused == 0 的收買不再開', () => {
    const g = opGame()
    g.launch('opinion', { topic: 'tp_fu5', foe: 'pr_hired' })
    g.commit(endTurn(g.k, g.state))
    expect(W(g).pending).toBe('bribe')
    g.commit(answerBribe(g.k, g.state, { accept: false }))
    expect((whenVars(new Run(g.k, g.state, W(g), 't')) as Rec).bribe_refused).toBe(1)
  })
})

