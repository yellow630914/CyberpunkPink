// dev/work/M7-engine-followups-3.md 第二部分（2026-12-05；M7-plan 9.24～9.31 使用者核可的後續）的驗收。不變式 1990～2007（2008～2019 保留）。
// 規格：dev/adr/0033；AI_TASKS 3.2、3.4、3.24 節；COMBAT_SYSTEM 第 10 節；CHARACTER 5.6 節；OPINION 第 8 節；DATA（閒話、待處理）。
// 外殼的兩項（第 3 項「先不管」、第 6 項沒過格式檢查）在 tests/shell/M7-engine-followups-3.test.ts。
// 跑法：npx vitest run tests/features/M7-engine-followups-3.test.ts

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleUnit, BuzzEntry, ContentPack, Feature, GameState, Kernel, Report, ReportDraft, ReportTrigger } from '../../src'
import { ActionBlocked, RENAMED_CHAINS, buzzEndTargets, buzzLogOf, clone, effectCtx, pendingEntryProblems, revealKey, shownBar, shownBattle, toMinutes } from '../../src'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import type { CreationDraft } from '../../src/features/creation'
import { creationBlocks, creationFeature, skillBlock, skillOverage } from '../../src/features/creation'
import { callEvent, callEventBlock, directorFeature, directorOf } from '../../src/features/director'
import { perksFeature } from '../../src/features/perks'
import { boardsHere, isBoardType } from '../../src/features/quest'
import { createKernel, readyFeatures } from '../../src/core'
import { laceUnit, makeGame, makeKernel, makeState, netAvatar } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { arena, duel, foe, netArena, netDuel, one } from '../helpers/battle'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, any>
const make = (o: { fake?: true } = {}) => makeGame({ features: allFeatures(), content: [CORE_PACK], ...o } as never)
const bare = (action: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'downtime', action, location: {}, party: [], timeline: [{ layer: 'meat', text: `${action} 的經過` }], changes: [],
  outcome: { result: 'ok', summary: `${action}。` }, narration: { results: [`${action} 的結果`] }, ...extra,
})
const tail = (g: { state: { reports: Report[] } }): Report => g.state.reports[g.state.reports.length - 1]!

// =================================================================================================================================
// 第 1 項（DY）：喘口氣改成「日常」，所有日常小動作走它
// =================================================================================================================================
describe('不變式 1990：日常（daily）是不寫正文、不算一樓的草稿鏈；rest_short 不在了；睡一覺（rest_long）另外一條', () => {
  it('daily 只有套用一步、名字是「日常」、說得出為什麼不寫正文；rest_short 查不到；rest_long 照舊寫正文', () => {
    const { game } = make()
    const daily = game.chains.get('daily')!
    expect(daily.takes).toBe('draft')
    expect(daily.template.name).toBe('日常')
    expect(daily.template.steps.map((s) => s.id)).toEqual(['apply'])
    expect(daily.hasText).toBe(false)
    expect(daily.quiet).toBe('日常的小動作不寫正文，併進上一樓。')
    expect(game.chains.get('rest_short')).toBeUndefined()
    const long = game.chains.get('rest_long')!
    expect(long.template.steps.some((s) => s.kind === 'ai')).toBe(true)
    expect(game.chainFor(bare('rest.breath'))).toBe('daily')
    expect(game.chainFor(bare('rest.sleep'))).toBe('rest_long')
  })

  it('「用在哪」：chainUses(daily) 列得出喘口氣與日常小動作（進門、出門、改記憶、接下委託後的喘口氣……）；沒有任何路由指到 rest_short', () => {
    const { game } = make()
    const uses = game.chainUses('daily').actions
    for (const a of ['rest.breath', 'home.enter', 'home.exit', 'npc.memory', 'bill.set', 'commission.breathe', 'fixer.drop', 'roster.muster', 'away.assign', 'curtain.taste']) expect(uses, a).toContain(a)
    expect(uses).not.toContain('rest.sleep')
    expect(game.chainUses('rest_short').actions).toEqual([])
    expect(game.chainUses('rest_long').actions).toEqual(['rest.sleep'])
  })

  it('套用不叫 AI、不多一樓：AI 開著也不發寫正文的請求', async () => {
    const { game, fake } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    const floor = game.state.seq.floor
    const asked = fake!.requestsFor('narrate').length
    const r = await game.commitNarrated(bare('rest.breath'), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(asked)
    expect(game.state.seq.floor).toBe(floor)
  })
})

describe('不變式 1991：改名不留別名：還指到 rest_short 的路由開局就擋，錯誤說改名成什麼；舊存檔的紀錄照新的名字查', () => {
  it('RENAMED_CHAINS 記著 rest_short → daily；功能登記路由到 rest_short 時 Game 建不起來，訊息帶改名的提示', () => {
    expect(RENAMED_CHAINS).toEqual({ rest_short: 'daily' })
    const old: Feature = { id: 'toy_old', install(k) { k.chainRoutes.route({ action: 'toy.old', chain: 'rest_short', owner: 'toy_old' }) } }
    expect(() => makeGame({ features: [...allFeatures(), old], content: [CORE_PACK] } as never)).toThrow(/rest_short 已經改名為 daily/)
  })

  it('舊存檔的任務鏈紀錄寫 rest_short：textInfo 照 daily 說（不寫正文、名字是日常）', async () => {
    const { game } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    await game.commitNarrated(bare('rest.breath'), { mode: 'new' })
    const r = tail(game)
    game.state.chains = clone(game.state.chains)
    const slot = game.state.chains.find((c) => c.id === r.chain)!
    ;(slot.detail as Rec).chain = 'rest_short'
    expect(game.textInfo(r.id)).toMatchObject({ status: 'quiet', chain: 'daily', chainName: '日常', why: '日常的小動作不寫正文，併進上一樓。' })
  })
})

// =================================================================================================================================
// 第 2 項（EF）：傾城的「承受層數 −1」
// =================================================================================================================================
describe('不變式 1992：效果 layers_max 改這一場能承受的餘韻層數', () => {
  const SRC = { kind: 'ability', id: 'sk_x', name: '測試' } as const
  const dice = (): number[] => Array(80).fill(1)

  it('−1：上限少一層，疊著的超過新上限就夾下來；有下限 min（預設 0）；沒有感載或退出的人不動', () => {
    const a = arena(duel([one()], [foe('elite', { load: { now: 0, max: 40 }, layersMax: 3, layers: 3 } as never), foe('elite', { layersMax: 1 } as never)]), [combatFeature])
    const run = a.run(dice())
    const t = a.foe(1)
    run.effects([{ op: 'layers_max', amount: -1 }], { user: a.ally(1), source: SRC, target: { unit: t.id } })
    expect(t.layersMax).toBe(2)
    expect(t.layers).toBe(2)
    run.effects([{ op: 'layers_max', amount: -5, min: 1 }], { user: a.ally(1), source: SRC, target: { unit: t.id } })
    expect(t.layersMax).toBe(1)
    run.effects([{ op: 'layers_max', amount: 2 }], { user: a.ally(1), source: SRC, target: { unit: t.id } })
    expect(t.layersMax).toBe(3)
    expect(t.layers).toBe(1)
    t.out = 'down'
    run.effects([{ op: 'layers_max', amount: -1 }], { user: a.ally(1), source: SRC, target: { unit: t.id } })
    expect(t.layersMax).toBe(3)
  })

  it('接在快感傷害後面、if: overloaded：這一下打到過載才 −1，沒過載不動（每個落點各自算）', () => {
    const a = arena(duel([one()], [foe('elite', { load: { now: 35, max: 40 }, layersMax: 3 } as never), foe('elite', { load: { now: 0, max: 400 }, layersMax: 3 } as never)]), [combatFeature])
    const run = a.run(dice())
    const list = [{ op: 'damage', amount: 20, type: 'pleasure' }, { op: 'layers_max', amount: -1, if: 'overloaded' }]
    run.effects(list, { user: a.ally(1), source: SRC, target: { unit: 'f1' } })
    expect(a.foe(1).layersMax).toBe(2)
    run.effects(list, { user: a.ally(1), source: SRC, target: { unit: 'f2' } })
    expect(a.foe(2).layersMax).toBe(3)
  })
})

describe('不變式 1993：傾城的資料照設計書寫完（不再是近似）', () => {
  it('abilities.json 的 sk_socialite_city_fall：對有橋接的敵人逐一快感傷害，過載的那一個承受層數 −1；欄位表有 layers_max', () => {
    const rules = JSON.parse(readFileSync(new URL('../../data/rules/abilities.json', import.meta.url), 'utf8')) as Rec
    const list: Rec[] = Array.isArray(rules) ? rules : (rules.ability ?? rules.abilities ?? Object.values(rules).find(Array.isArray))
    const cf = list.find((x) => x.id === 'sk_socialite_city_fall')!
    expect(cf.net.do[0]).toMatchObject({ op: 'branch', who: 'foes_bridged', needs: { bridged: true } })
    expect(cf.net.do[0].do).toEqual([{ op: 'damage', amount: '2d6+mod:charm', type: 'pleasure' }, { op: 'layers_max', amount: -1, if: 'overloaded' }])
    expect(JSON.stringify(cf)).not.toMatch(/APPROX|近似/)
    const params = JSON.parse(readFileSync(new URL('../../data/schemas/params/battle/layers_max.json', import.meta.url), 'utf8')) as Rec
    expect(Object.keys(params.properties)).toEqual(expect.arrayContaining(['amount', 'min']))
  })
})

// =================================================================================================================================
// 第 4 項（EG）：超出幾點
// =================================================================================================================================
describe('不變式 1995：第 4 步的「超出幾點」：skillOverage、skillBlock 的句子、creationBlocks 的 over', () => {
  const kernelWith = (): Kernel => {
    const k = createKernel([creationFeature, characterFeature, perksFeature])
    k.content.loadPack(MINI_PACK)
    readyFeatures(k)
    return k
  }
  const good: CreationDraft = {
    name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
    attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { reflex: 2 },
    skills: { streetwise: 3, negotiate: 3 }, perks: ['smooth_talker'],
  }

  it('單項上限調低（3 → 1）：哪幾項、各超出幾級、一共超出幾級；over 是一共超出的級數', () => {
    const k = kernelWith()
    const s = makeState({ pc: false })
    s.rules.startSkillMax = 1
    const o = skillOverage(k, s, { streetwise: 3, negotiate: 2, perform: 1 })
    expect(o).toMatchObject({ spent: 6, total: s.rules.startSkillPoints, max: 1, cappedBy: 3, points: 0 })
    expect(o.capped.map((c) => [c.skill, c.level, c.by])).toEqual([['negotiate', 2, 1], ['streetwise', 3, 2]])
    expect(skillBlock(k, s, { streetwise: 3, negotiate: 2 })).toMatch(/^建角時單項最高 1 級：2 項超過，共超出 3 級（.+ 2 級，超出 1 級；.+ 3 級，超出 2 級）。$/)
    expect(creationBlocks(k, s, { ...good, skills: { streetwise: 3, negotiate: 2 } }).find((b) => b.step === 'skills')).toMatchObject({ over: 3 })
  })

  it('點數調低（10 → 4）：超出幾點、分配了幾點、有幾點；over 是超出的點數；沒超出沒有 over', () => {
    const k = kernelWith()
    const s = makeState({ pc: false })
    s.rules.startSkillPoints = 4
    expect(skillOverage(k, s, good.skills)).toMatchObject({ spent: 6, total: 4, left: -2, points: 2, capped: [], cappedBy: 0 })
    expect(skillBlock(k, s, good.skills)).toBe('基本功的點數超過了 2 點（分配了 6 點，只有 4 點）。')
    expect(creationBlocks(k, s, good).find((b) => b.step === 'skills')).toEqual({ step: 'skills', reason: '基本功的點數超過了 2 點（分配了 6 點，只有 4 點）。', over: 2 })
    s.rules.startSkillPoints = 10
    expect(skillOverage(k, s, good.skills)).toMatchObject({ points: 0, left: 4 })
    expect(creationBlocks(k, s, good).find((b) => b.step === 'skills')).toBeUndefined()
  })
})

// =================================================================================================================================
// 第 5 項（DR）：buzz.end 與效果 buzz_end
// =================================================================================================================================
const PLACES: Feature = { id: 'buzz_places', install(k: Kernel) { k.content.defineKind({ kind: 'district', owner: 'buzz_places', validate: () => [] }) } }
function buzzKernel(): Kernel {
  const k = makeKernel([PLACES])
  k.content.load('district', [{ id: 'test', name: '測試區' }, { id: 'other', name: '別區' }])
  k.content.load('faction', [{ id: 'f_a', name: '甲幫全名', short: '甲幫', class: 'street' }, { id: 'f_b', name: '乙公司', short: '乙', class: 'corp' }])
  k.content.load('npc', [{ id: 'npc_ann', name: '安' }, { id: 'npc_ray', name: '雷' }])
  return k
}
const buzzState = (): GameState => makeState({ seed: 7, patch: { time: { day: 3, hour: 12, minute: 0 }, location: { district: 'test' } } as never })
function addBuzz(k: Kernel, s: GameState, o: Partial<Omit<BuzzEntry, 'key'>> = {}): void {
  k.changes.applyAll(s, [{ op: 'buzz.add', entry: { at: toMinutes(s.time), district: 'test', heat: 1, about: { people: ['npc_ann'], factions: [] }, text: '聽說安的事。', fact: true, source: 'event', ...o } } as never])
}
const builtin = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'builtin' })

describe('不變式 1997：變更 buzz.end 拿掉指定的幾則', () => {
  it('拿掉 keys 列的那幾則，seq 不動；不存在的 key 略過；keys 不是 b<數字> 的陣列或是空的被擋', () => {
    const k = buzzKernel()
    const s = buzzState()
    addBuzz(k, s, { text: '一。' })
    addBuzz(k, s, { text: '二。' })
    addBuzz(k, s, { text: '三。' })
    k.changes.applyAll(s, [{ op: 'buzz.end', keys: ['b1', 'b3', 'b9'] } as never])
    expect(buzzLogOf(s)).toMatchObject({ seq: 3, list: [{ key: 'b2', text: '二。' }] })
    for (const keys of [[], ['x1'], 'b2', [2]]) expect(() => k.changes.applyAll(s, [{ op: 'buzz.end', keys } as never]), JSON.stringify(keys)).toThrow()
  })
})

describe('不變式 1998：效果 buzz_end 只有內建的能用；從最熱的開始平息；沒有可以平息的記一則提醒', () => {
  it('熱度高的先、同熱度新的先，取 count 則；沒寫 count 全部；npc、faction、pc、district 篩選', () => {
    const k = buzzKernel()
    const s = buzzState()
    addBuzz(k, s, { text: '冷的。', heat: 1 })
    addBuzz(k, s, { text: '最熱的。', heat: 3 })
    addBuzz(k, s, { text: '熱的。', heat: 2 })
    addBuzz(k, s, { text: '甲幫的。', heat: 3, about: { people: [], factions: ['f_a'] } })
    addBuzz(k, s, { text: '別區的安。', heat: 1, district: 'other' })
    expect(buzzEndTargets(s, { npc: 'npc_ann', count: 2 }).map((b) => b.text)).toEqual(['最熱的。', '熱的。'])
    expect(buzzEndTargets(s, { npc: 'npc_ann' }).map((b) => b.text)).toEqual(['最熱的。', '熱的。', '別區的安。', '冷的。'])
    expect(buzzEndTargets(s, { faction: 'f_a' }).map((b) => b.text)).toEqual(['甲幫的。'])
    expect(buzzEndTargets(s, { npc: 'npc_ann', district: 'test' }).map((b) => b.text)).toEqual(['最熱的。', '熱的。', '冷的。'])
    const r = k.effects.resolve([{ kind: 'buzz_end', npc: 'npc_ann', district: 'test', count: 2 }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['關於安的閒話平息了 2 則'])
    k.changes.applyAll(s, r.changes)
    expect(buzzLogOf(s).list.map((b) => b.text)).toEqual(['冷的。', '甲幫的。', '別區的安。'])
    const f = k.effects.resolve([{ kind: 'buzz_end', faction: 'f_a' }], builtin(k, s))
    k.changes.applyAll(s, f.changes)
    expect(buzzLogOf(s).list.map((b) => b.text)).toEqual(['冷的。', '別區的安。'])
  })

  it('AI 與玩家要的結果不能用（ai: false）；沒有對象、count 不合格、查不到的人被擋', () => {
    const k = buzzKernel()
    const s = buzzState()
    addBuzz(k, s)
    expect(k.effects.resolve([{ kind: 'buzz_end', npc: 'npc_ann' }], effectCtx(k, s, { source: 'ai' })).errors.join('')).toMatch(/buzz_end/)
    expect(buzzLogOf(s).list).toHaveLength(1)
    const bad = (e: Rec) => k.effects.resolve([{ kind: 'buzz_end', ...e }], builtin(k, s)).errors
    expect(bad({}).join('')).toMatch(/至少寫一個/)
    expect(bad({ npc: 'npc_ann', count: 0 }).join('')).toMatch(/count/)
    expect(bad({ npc: 'npc_nobody' }).join('')).toMatch(/查不到/)
    expect(bad({ npc: 'npc_ann', heat: 2 }).length).toBeGreaterThan(0)
  })

  it('一則都沒有：整筆拿掉、沒有變更、記一則提醒（沒有可以平息的閒話）', () => {
    const k = buzzKernel()
    const s = buzzState()
    addBuzz(k, s)
    const r = k.effects.resolve([{ kind: 'buzz_end', npc: 'npc_ray' }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(JSON.stringify(r)).toContain('沒有可以平息的閒話（關於雷）。')
  })
})

describe('不變式 1999：議題的 on_end 可以寫 buzz_end（OPINION 的範例），預設的後果表不加', () => {
  it('topic.json 有滅火議題的範例：major 平息全部、minor 平息一則；欄位表有 buzz_end（不是 AI 能用的）', () => {
    const topic = JSON.parse(readFileSync(new URL('../../data/schemas/topic.json', import.meta.url), 'utf8')) as Rec
    const ex = (topic.examples as Rec[]).find((e) => e.id === 'tp_demo_douse')!
    expect(ex.on_end).toEqual({ major: [{ kind: 'buzz_end', faction: 'hizakura' }], minor: [{ kind: 'buzz_end', faction: 'hizakura', count: 1 }] })
    const params = JSON.parse(readFileSync(new URL('../../data/schemas/params/effect/buzz_end.json', import.meta.url), 'utf8')) as Rec
    expect(Object.keys(params.properties)).toEqual(expect.arrayContaining(['npc', 'faction', 'pc', 'district', 'count']))
    expect(JSON.stringify(params)).not.toMatch(/"ai"\s*:\s*true/)
  })

  it('完整的局裡效果 buzz_end 登記在核心、只有內建的能用', () => {
    const { game } = make()
    expect(game.k.effects.list().find((d) => d.kind === 'buzz_end')).toEqual({ kind: 'buzz_end', owner: 'core', ai: false })
    expect(game.k.effects.aiKinds()).not.toContain('buzz_end')
  })
})

// =================================================================================================================================
// 第 7 項（EA）：畫面看到的戰鬥
// =================================================================================================================================
describe('不變式 2002：敵方沒攤開時藏狀態、buff、確切的耐久（只給量條）；自己這一方照實', () => {
  it('敵方：沒有狀態、重創、姿態、監視，生命與感載是 5% 一格的比例，hidden: true；我方原樣；功能登記的祕密照藏', () => {
    const a = arena(duel([one()], [foe('elite')]), undefined, (k) => {
      k.battle.secret('toy', 'toy', (v) => (v as Rec).public)
    })
    const f = a.foe(1)
    f.hp = { now: 7, max: 30 }
    f.load = { now: 13, max: 40 }
    f.statuses.push({ id: 'marked', until: 'battle_end' } as never)
    f.wounds = { arm: 1 }
    f.stance = 'sk_guard'
    f.watch = { action: 'shoot' }
    f.ext = { toy: { public: 'ok', secret: 'buff' }, other: 1 }
    a.ally(1).statuses.push({ id: 'dazed', until: 'battle_end' } as never)
    const before = JSON.stringify(a.battle)
    const v = shownBattle(a.battle, 'ally', (ext, u) => a.k.battle.hideExt(ext, u))
    expect(JSON.stringify(a.battle)).toBe(before) // 純函式
    const hf = v.units[f.id]!
    expect(hf).toMatchObject({ hidden: true, statuses: [], wounds: {}, hp: { now: 25, max: 100 }, load: { now: 35, max: 100 }, ext: { toy: 'ok', other: 1 } })
    expect(hf.stance).toBeUndefined()
    expect(hf.watch).toBeUndefined()
    expect(hf.layers).toBe(f.layers)
    expect(hf.ap).toEqual(f.ap)
    const ha = v.units[a.ally(1).id]!
    expect(ha.hidden).toBeUndefined()
    expect(ha.statuses.map((s) => s.id)).toEqual(['dazed'])
    expect(ha.hp).toEqual(a.ally(1).hp)
    expect(v.revealed).toEqual({ ally: true, foe: false })
    expect(v.viewer).toBe('ally')
  })

  it('量條：歸零是 0、滿是 100、其餘夾在 5～95（還有一點不畫成空的）', () => {
    expect(shownBar({ now: 0, max: 30 })).toEqual({ now: 0, max: 100 })
    expect(shownBar({ now: 30, max: 30 })).toEqual({ now: 100, max: 100 })
    expect(shownBar({ now: 1, max: 1000 })).toEqual({ now: 5, max: 100 })
    expect(shownBar({ now: 999, max: 1000 })).toEqual({ now: 95, max: 100 })
    expect(shownBar({ now: 5, max: 0 })).toEqual({ now: 0, max: 100 })
  })

  it('技能功能登記藏 buff（ext.abilities 的 buffs）；完整的局沒有戰鬥時 battleShown 是 null', () => {
    const { game } = make()
    expect(game.battleShown()).toBeNull()
    const u = { id: 'f1' } as BattleUnit
    expect(game.k.battle.hideExt({ abilities: { equipped: ['sk_a'], buffs: [{ id: 'x' }] }, net: { sync: 'standard' } }, u)).toEqual({ abilities: { equipped: ['sk_a'] }, net: { sync: 'standard' } })
  })
})

describe('不變式 2003：攤開（reveal:<方>）之後那一方全部照實；每一方各自記；內海一樣', () => {
  it('reveal:foe 之後敵方照實；從敵方看，我方是藏的', () => {
    const a = arena(duel([one()], [foe('elite')]))
    a.foe(1).statuses.push({ id: 'marked', until: 'battle_end' } as never)
    a.battle.field[revealKey('foe')] = true
    const v = shownBattle(a.battle)
    expect(v.revealed).toEqual({ ally: true, foe: true })
    expect(v.units.f1!.hidden).toBeUndefined()
    expect(v.units.f1!.statuses.map((s) => s.id)).toEqual(['marked'])
    const fromFoe = shownBattle(a.battle, 'foe')
    expect(fromFoe.revealed).toEqual({ ally: false, foe: true })
    expect(fromFoe.units.a1!.hidden).toBe(true)
  })

  it('內海：對面的蕾絲一樣藏（同一個函式）', () => {
    const a = netArena(netDuel([netAvatar(0)], [laceUnit()]))
    const f = Object.values(a.battle.units).find((u) => u.side === 'foe')!
    f.statuses.push({ id: 'marked', until: 'battle_end' } as never)
    const v = shownBattle(a.battle)
    expect(v.mode).toBe('net')
    expect(v.units[f.id]).toMatchObject({ hidden: true, statuses: [] })
    a.battle.field[revealKey('foe')] = true
    expect(shownBattle(a.battle).units[f.id]!.statuses).toHaveLength(1)
  })
})

// =================================================================================================================================
// 第 8 項：四個查詢
// =================================================================================================================================
describe('不變式 2004：textInfo 說得出這一份為什麼沒有正文、是不是併進上一樓', () => {
  it('寫了、照設計不寫（日常，併進上一樓）、系統的紀錄、AI 關著', async () => {
    const { game } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    await game.textIdle()
    const first = tail(game)
    expect(game.textInfo(first.id)).toMatchObject({ status: 'written', merged: false, why: null, chain: 'narrated' })
    await game.commitNarrated(bare('rest.breath'), { mode: 'new' })
    expect(game.textInfo(tail(game).id)).toEqual({ status: 'quiet', merged: true, why: '日常的小動作不寫正文，併進上一樓。', chain: 'daily', chainName: '日常' })
    game.commit(bare('toy.system', { kind: 'system' }))
    expect(game.textInfo(tail(game).id)).toMatchObject({ status: 'none', why: '這是系統的紀錄，不寫正文。' })
    expect(game.textInfo('r_nothing')).toBeNull()
    const off = make()
    await off.game.commitNarrated(bare('toy.first'), { mode: 'new' })
    expect(off.game.textInfo(tail(off.game).id)).toMatchObject({ status: 'off', why: '套用的時候 AI 或寫正文關著，沒有寫正文。' })
  })

  it('移動、輿論戰、接委託各有自己的一句（DraftChainSpec.quiet）', () => {
    const { game } = make()
    expect(game.chains.get('move')!.quiet).toMatch(/併進上一樓/)
    expect(game.chains.get('pr_round')!.quiet).toMatch(/整場結束時才寫一段/)
    expect(game.chains.get('commission_accept')!.quiet).toMatch(/中間人的開場/)
  })
})

describe('不變式 2005：boardsHere 列出這一個街區的牆報板（設施種類 board: true）', () => {
  const k = {
    content: {
      hasKind: (kind: string) => kind === 'block' || kind === 'facility_type',
      get: (kind: string, id: string) => ({
        block: { b_one: { facilities: { B1: { type: 'fac_board' }, F1: { type: 'fac_shop' }, B2: { type: 'fac_board' } } }, b_none: { facilities: { F1: { type: 'fac_shop' } } } },
        facility_type: { fac_board: { id: 'fac_board', board: true }, fac_shop: { id: 'fac_shop' } },
      } as Rec)[kind]?.[id],
    },
  } as never
  it('站的街區或指定的街區；沒有牆報板、沒有街區是空的；isBoardType 只認 board: true', () => {
    expect(boardsHere(k, { location: { block: 'b_one' } } as never)).toEqual(['B1', 'B2'])
    expect(boardsHere(k, { location: { block: 'b_none' } } as never, 'b_one')).toEqual(['B1', 'B2'])
    expect(boardsHere(k, { location: { block: 'b_none' } } as never)).toEqual([])
    expect(boardsHere(k, { location: {} } as never)).toEqual([])
    expect(isBoardType(k, 'fac_board')).toBe(true)
    expect(isBoardType(k, 'fac_shop')).toBe(false)
    expect(isBoardType(k, 3)).toBe(false)
  })

  it('完整的局（核心資料沒有牆報板）回空的，不丟錯', () => {
    const { game } = make()
    expect(boardsHere(game.k, game.state)).toEqual([])
  })
})

describe('不變式 2006：待處理清單的中間人推薦帶 who（中間人 id）', () => {
  it('fixer 的兩種：等入帳的（那件委託的中間人）、指名找你的（那位中間人）；核心照傳、不合格的被擋', () => {
    const game = makeGame({ features: allFeatures(), content: [], patch: { time: { day: 3, hour: 10, minute: 0 } } } as never).game
    const job: Rec = { id: 'cm_j1', seq: 1, fixer: 'fx_any', npc: 'npc_any', title: '搬一箱貨', brief: '。', commission: {}, unknowns: [], terms: {}, haggled: null, status: 'done', day: 1, revealed: [], scouts: 0, alert_start: 0, trace_start: 0, log: [], aux: {}, bond_failed: [], borrow_n: 0, payout: null }
    const until = toMinutes({ day: 5, hour: 0, minute: 0 })
    game.state.ext.fixer = clone({ seq: 1, jobs: [job], table: {}, pending: [{ job: 'cm_j1', outcome: 'done' }], pushed: [{ fixer: 'fx_two', offer: { id: 'of_1', title: '急件', brief: '。', reward: 100, commission: { id: 'cm_x', stages: [{}] }, unknowns: [] }, until, why: '缺人手' }] }) as never
    const rows = game.pendingList().filter((x) => x.owner === 'fixer')
    expect(rows.map((r) => [r.id, r.who]).sort()).toEqual([['fixer:end:cm_j1', 'fx_any'], ['fixer:pushed:fx_two:of_1', 'fx_two']])
    expect(pendingEntryProblems({ id: 'x:1', kind: 'commission', title: '一件', who: '' })).toEqual(['who 要是文字（人或中間人的 id）'])
    expect(pendingEntryProblems({ id: 'x:1', kind: 'commission', title: '一件', who: 'fx_any' })).toEqual([])
  })
})

// ---- 導演的替身（同 tests/features/M2-director.test.ts） ----
const STUB_EXT = 'event_stub'
const eventStub: Feature = {
  id: 'event_stub',
  install(k) {
    k.activity.define({
      kind: 'event', owner: 'event_stub', order: 30,
      active: (s) => (s.ext[STUB_EXT] ? { id: 'ev1', label: '事件視窗' } : null),
      allow: ['commit:event.', 'commit:test.'],
      reason: () => '先回應事件。',
      start(_k, _state, setup, origin) {
        return [{ kind: 'event', action: 'event.start', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: STUB_EXT, value: { setup, origin } }], outcome: { result: 'open', summary: '事件視窗開了。' } }]
      },
    })
  },
}
const scope = (id: string, o: Rec = {}) => ({ id, triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
const ev = (id: string, sc: string) => ({ id, scope: sc, triggers: ['enter_block'] })
const directorPack: ContentPack = { id: 'followups3_director', content: { event_scope: [scope('street', { lost: 'defer', defer_hours: 3 }), scope('other', { priority: 1 })], event: [ev('ev_a', 'street'), ev('ev_o', 'other')] } as never }
const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})

describe('不變式 2007：排隊的擋住型事件可以手動叫出來（callEvent），照導演的同一套開事件視窗', () => {
  it('事件視窗開著時說原因；關掉之後叫得出來：開那一件、從排隊拿掉、記一次放行；不在排隊的丟 ActionBlocked', () => {
    const { game } = makeGame({ features: [directorFeature, eventStub], content: [directorPack], patch: { time: { day: 3, hour: 10, minute: 0 } } })
    const triggers: ReportTrigger[] = [{ point: 'enter_block' }]
    game.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers }))
    const opened = () => (game.state.ext[STUB_EXT] as Rec | undefined)?.setup?.event ?? null
    expect(opened()).toBe('ev_o')
    expect(directorOf(game.state).deferred.map((q) => q.event)).toEqual(['ev_a'])
    expect(callEventBlock(game.k, game.state, 'ev_a')).toBe('先回應事件。')
    game.commit(draftOf('event.close', [{ op: 'ext', key: STUB_EXT, value: null }]), { turn: false })
    expect(callEventBlock(game.k, game.state, 'ev_a')).toBeNull()
    expect(callEventBlock(game.k, game.state, 'ev_o')).toBe('這件事已經不在排隊了。')
    expect(() => callEvent(game.k, game.state, 'ev_o')).toThrow(ActionBlocked)
    const row = game.pendingList().find((r) => r.owner === 'director' && r.ref === 'ev_a')!
    expect(row.blocking).toBe(false)
    for (const d of callEvent(game.k, game.state, row.ref!)) game.commit(d)
    expect(opened()).toBe('ev_a')
    const d = directorOf(game.state)
    expect(d.deferred).toEqual([])
    expect(Object.keys(d.scopes)).toEqual(expect.arrayContaining(['street']))
    expect(game.pendingList().filter((r) => r.owner === 'director' && r.id.startsWith('director:deferred:'))).toEqual([])
  })
})
