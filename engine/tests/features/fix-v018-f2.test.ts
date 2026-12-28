// v0.1.8 F2（dev/work/triage-r55.md）的引擎測試：學費從哪一種錢扣、自己動刀由隊上會的人來、迷宮館不借給沒有甲板的人、
// 內海「修好一個破損的構裝槽」照選的對象判斷、戰前佈置這類隨機的說明。內容用正式的基本世界包。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { BattleInput, BattleOptions, Change, GameState } from '../../src'
import { BattleBlocked, battleAct, battleOptions, clone, setupBattle } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { lessonBlock, lessonDraft, teachOptions } from '../../src/features/abilities'
import * as cyberware from '../../src/features/cyberware'
import { cleanQuote, cleanRoutes } from '../../src/features/malware'
import { enterBlocks, mazeRules } from '../../src/features/maze'
import { lendTo } from '../../src/features/maze/ops'
import { medicalView } from '../../src/features/medical'
import { laceUnit, makeActor, makeGame, netAvatar } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }
const { game: g } = makeGame({
  seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never, ext: { bridge: BRIDGE } } as never,
  actors: [['ray', '雷'], ['mei', '梅']].map(([id, name]) => makeActor({ id: id!, name: name!, role: 'companion', attrs: STATS as never, ext: { bridge: BRIDGE } } as never)),
})
g.state.party = [g.state.pc!, 'ray', 'mei']
const fresh = (): GameState => clone(g.state)
const apply = (st: GameState, changes: unknown[]): void => g.k.changes.applyAll(st, changes as Change[])

describe('不變式 5097：學費畫的是真的會扣的那一種錢，付過之後不再列付法', () => {
  const lesson = { skill: 'firearms', from: { npc: 'ray' }, pay: 'tuition' as const }
  const at = (money: { cred: number; cash: number }): GameState => {
    const st = fresh()
    st.money = money
    st.actors.ray!.skills.firearms = 6
    st.actors.pc!.skills.firearms = 4
    return st
  }
  const row = (st: GameState) => teachOptions(g.k, st, { npc: 'ray' }).find((o) => o.skill === 'firearms')!

  it('帳戶夠是帳戶；帳戶不夠、現金夠是現金，和真的扣的同一種；兩種都不夠是 null', () => {
    for (const [money, pool] of [[{ cred: 9000, cash: 9000 }, 'cred'], [{ cred: 10, cash: 9000 }, 'cash']] as const) {
      const st = at({ ...money })
      expect(row(st).pool).toBe(pool)
      apply(st, lessonDraft(g.k, st, lesson).changes)
      expect(st.money[pool]).toBeLessThan(money[pool])
      expect(st.money[pool === 'cred' ? 'cash' : 'cred']).toBe(money[pool === 'cred' ? 'cash' : 'cred'])
    }
    expect(row(at({ cred: 10, cash: 10 })).pool).toBeNull()
  })

  it('第一堂上過：paid 是 true、沒有要扣的錢，身上沒錢也上得了第二堂', () => {
    const st = at({ cred: 9000, cash: 0 })
    expect(row(st).paid).toBe(false)
    apply(st, lessonDraft(g.k, st, lesson).changes)
    st.money = { cred: 0, cash: 0 }
    expect(row(st)).toMatchObject({ paid: true, pool: null, ok: true })
    expect(lessonBlock(g.k, st, { skill: 'firearms', from: { npc: 'ray' } })).toBeNull()
  })
})

describe('不變式 5098：隊上有人會手術，擋下的原因是地點，不是「還沒有學會」', () => {
  const place = /要在(住處|有診療室)/
  /** 梅會手術；人在街上（不是診所也不是住處） */
  const at = (cut: string | null): GameState => {
    const st = fresh()
    if (cut) st.actors[cut]!.ext.abilities = { xp: 0, learned: ['sk_medic_scalpel', 'sk_medic_surgery'], equipped: ['sk_medic_scalpel', 'sk_medic_surgery'], spent: { medic: 40 } }
    return st
  }

  it('義體手術的入口', () => {
    expect(cyberware.surgeryGate(g.k, at(null), 'pc')).toContain('學會手術')
    for (const who of ['mei', 'pc']) {
      const why = cyberware.surgeryGate(g.k, at(who), 'pc')
      expect(why, who).toMatch(place)
      expect(why).not.toContain('學會')
    }
  })

  it('重創自己動手術：選的人不會就由會的隊友來', () => {
    const wound = (st: GameState): GameState => { apply(st, [{ op: 'actor.condition', id: 'pc', condition: 'wound_limb' }]); return st }
    const self = (st: GameState, by?: string) => medicalView(g.k, st, by ? { by } : {}).members.find((m) => m.id === 'pc')!.wounds[0]!.options.find((o) => o.via === 'self')!
    expect(self(wound(at(null))).block).toContain('學會手術')
    const o = self(wound(at('mei')))
    expect([o.by, /住處|診所/.test(o.block!), o.block!.includes('學會')]).toEqual(['mei', true, false])
  })

  it('清惡意韌體：沒指名就由會的隊友來，會的隊友那一條做得成', () => {
    const sick = (st: GameState): GameState => { st.actors.pc!.ext.malware = [{ id: 'mw_heat_worm', stage: 1, since: 0, next: 9e6, last_trigger: 0, known: true }]; return st }
    const cut = (st: GameState) => cleanRoutes(g.k, st, 'pc', 'mw_heat_worm').find((r) => r.via === 'surgeon')!
    expect(cut(sick(at(null))).block).toContain('手術')
    expect(cut(sick(at('mei')))).toMatchObject({ by: 'mei', block: null })
    expect(cleanQuote(g.k, sick(at('mei')), { actor: 'pc', id: 'mw_heat_worm', via: 'surgeon' })!.by).toBe('mei')
    expect(cut(sick(at('pc'))).by).toBe('pc')
  })
})

describe('不變式 5099：迷宮館不借構裝給沒有甲板的人', () => {
  const open = () => mazeRules(g.k).brackets.open!
  /** 這幾個人有甲板（租來的那一種，不用背包） */
  const at = (...who: string[]): GameState => {
    const st = fresh()
    st.money = { cred: 9000, cash: 9000 }
    for (const id of who) st.actors[id]!.ext.deck = { rental: { deck: 'dk_pod_rental' }, slots: [], scripts: [] }
    return st
  }

  it('公開組：只有有甲板的人借得到；沒有人有是一句沒有甲板', () => {
    expect(['pc', 'mei'].map((id) => g.k.stats.stat(at('pc'), id, 'deck_grade') > 0)).toEqual([true, false])
    expect(lendTo(g.k, at('pc'), open(), ['pc', 'ray', 'mei'])).toEqual(['pc'])
    expect(lendTo(g.k, at('pc', 'mei'), open(), ['pc', 'ray', 'mei'])).toEqual(['pc', 'mei'])
    expect(lendTo(g.k, at(), open(), ['pc', 'ray', 'mei'])).toEqual([])
    const why = (st: GameState): string[] => enterBlocks(g.k, st, 'open').filter((x) => /甲板|武器構裝|構裝/.test(x))
    expect(why(at())).toEqual([expect.stringContaining('甲板')])
    expect(why(at('pc'))).toEqual([])
  })

  it('館方發甲板的組別照舊每個人都借', () => {
    expect(lendTo(g.k, at(), { ...open(), deck: 'dk_pod_rental' }, ['pc', 'ray'])).toEqual(['pc', 'ray'])
  })
})

describe('不變式 5100：內海修構裝的用法照選的對象判斷', () => {
  const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
  const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] })
  const unit = (i: number, ids: string[], net: Rec = {}, o: Rec = {}) => ({ from: 'unit', unit: netAvatar(i, 1, {
    ap: { now: 20, max: 20, regen: 3 }, ext: { abilities: { equipped: ids, tiers: { medic: 5 } }, net: NET(net), deck: DECK() }, ...o,
  } as never) as unknown as Rec })
  const fight = (ids: string[], broken: Record<number, Rec> = {}, o: Rec = {}): GameState => {
    const st = fresh()
    const s = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, field: { trace: 20 }, origin: { escapable: true },
      allies: [unit(1, ids, broken[1]), unit(2, [], broken[2], o), unit(3, [], broken[3], o)],
      foes: [{ from: 'unit', unit: laceUnit('minion', 1, { ext: { net: NET(), deck: DECK() } } as never) }] }
    const b = clone(setupBattle(g.k, st, s as never).battle)
    b.turn = b.order.indexOf('a1')
    b.units.a1!.ap.now = b.units.a1!.ap.max
    b.units.a1!.control = 'player'
    st.battle = b
    return st
  }
  const opt = (st: GameState, id: string): BattleOptions['actions'][number] => battleOptions(g.k, st)!.actions.find((x) => x.id === id)!
  const why = (st: GameState, input: BattleInput): string => { try { battleAct(g.k, st, input); return '' } catch (e) { if (e instanceof BattleBlocked) return e.reasons.join(''); throw e } }

  it('手術刀：有破損（或少了傷害骰）的人用得上；沒有的人寫原因，另一個用法照舊', () => {
    const st = fight(['sk_medic_scalpel'], { 2: { broken: ['cs_a'] }, 3: {} }, { load: { now: 10, max: 40 } })
    const fix = opt(st, 'sk_medic_scalpel').picks[0]!.options.find((o) => o.value === 'fix')!
    expect(fix.for).toEqual([{ unit: 'a2' }])
    expect(fix.off!.find((x) => (x.target as Rec).unit === 'a3')!.blocks).toEqual([expect.stringMatching(/沒有破損的構裝。$/)])
    expect(why(fight(['sk_medic_scalpel']), { action: 'sk_medic_scalpel', target: { unit: 'a2' }, pick: { choice: 'fix' } })).toMatch(/沒有破損的構裝。/)
    const dice = fight(['sk_medic_scalpel'], { 3: { dice_loss: 1 } })
    expect(opt(dice, 'sk_medic_scalpel').picks[0]!.options.find((o) => o.value === 'fix')!.for).toEqual([{ unit: 'a3' }])
  })

  it('戰地手術（內海）：只有破損的隊友能選，都沒有就灰掉', () => {
    const none = opt(fight(['sk_medic_scalpel', 'sk_medic_field_surgery']), 'sk_medic_field_surgery')
    expect([none.ok, none.targets.filter((t) => !t.blocks.length).length]).toEqual([false, 0])
    expect(none.targets.flatMap((t) => t.blocks).join('')).toContain('沒有破損的構裝。')
    const one = opt(fight(['sk_medic_scalpel', 'sk_medic_field_surgery'], { 2: { broken: ['cs_a'] } }), 'sk_medic_field_surgery')
    expect(one.targets.filter((t) => !t.blocks.length).map((t) => t.target)).toEqual([{ unit: 'a2' }])
  })
})

describe('不變式 5101：引擎隨機抽的技能，說明寫隨機', () => {
  const ab = (id: string): Rec => C.ability!.find((a) => a.id === id)!
  it('戰前佈置、情報網、黑市門路、戰鬥直覺', () => {
    for (const text of [ab('sk_fixer_prep').text, ab('sk_fixer_prep').prep.text] as string[]) {
      expect(text).not.toMatch(/三選一|兩選一/)
      expect(text).toContain('從三種裡隨機一種')
      expect(text).toContain('兩種隨機一種')
    }
    for (const text of [ab('sk_fixer_intel_net').text, ab('sk_fixer_intel_net').prep.text] as string[]) expect(text).toContain('隨機一名敵人開場就被標記')
    expect(ab('sk_fixer_black_market').text).toContain('隨機一名隊友')
    expect(ab('sk_gunner_instinct').text).toContain('隨機分到')
  })
})
