// 0lz：引擎——錢照給、被捕放人、把本人帶進事件、需要的人不在場就不抽（dev/work/fix-2026-12-23.md 第二波）。
// 用正式包的真事件與內容，AI 關著。
import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect } from '../../src'
import { effectCtx } from '../../src/core/rules/grades'
import { toMinutes } from '../../src/core'
import { eligibleEvents, scopeOf } from '../../src/features/director'
import { bindCandidates } from '../../src/features/director/model'
import { openEventOf } from '../../src/features/director/run'
import { payoffDraft, payoffQuote } from '../../src/features/contract'
import { pushOrderPlan } from '../../src/features/contract/plans'
import { arenaHere, arenaToday } from '../../src/features/arena/model'
import { enterDraft } from '../../src/features/arena/enter'
import { npcOf } from '../../src/features/npcs/model'
import { announceDraft, onBattleEnd } from '../../src/features/arena/settle'
import { arenaValue, readArena } from '../../src/features/arena/model'
import type { EventEntry } from '../../src/features/director/model'
import { closeEvents, commitChanges, packGame, pass } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000 })

const eventOf = (g: ReturnType<typeof packGame>, id: string): Rec => g.k.content.get('event', id) as Rec
/** 這件事某個選項某一格結果裡寫的效果 */
const written = (g: ReturnType<typeof packGame>, id: string, option: string, degree = 'any'): Effect[] =>
  (eventOf(g, id).options as Rec[]).find((o) => o.id === option)!.outcomes[degree] as Effect[]

/** 用內建的身分套效果（事件選項同一條路） */
const applyEffects = (g: ReturnType<typeof packGame>, effects: Effect[]) => {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  const rep = g.commit({ kind: 'event', action: 'event.test', location: { ...g.state.location }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試用的效果。' } })
  return { reports: rep, clamps: r.clamps }
}
/** 讓固定 NPC 在場上（和事件登場同一條路：director.cast） */
const bringNpc = (g: ReturnType<typeof packGame>, npc: string): void => {
  if (g.state.actors[npc]) return
  const hit = g.k.hooks.run('director.cast', { state: g.state, event: 'test', role: 'a', spec: { npc } })[0]!.result as { changes?: Change[] }
  commitChanges(g, hit.changes!)
}
/** 一天一天過，收集每一天報告寫的字 */
const passDays2 = (g: ReturnType<typeof packGame>, days: number): string[] => {
  const out: string[] = []
  for (let i = 0; i < days; i++) out.push(...pass(g, 1440).map((r) => r.outcome.summary))
  return out
}
const passDays = (g: ReturnType<typeof packGame>, days: number): void => void passDays2(g, days)

describe('0lz-1 內建事件寫多少錢給多少', () => {
  it('不變式 4488：伊甸園的出價 4000 照給（地方等級 I 級也不夾），付出去與拿到都照寫的', () => {
    const g = packGame(101)
    const money = written(g, 'ct_h_eden_offer', 'o1').filter((e) => e.kind === 'cred')
    expect(money).toEqual([{ kind: 'cred', amount: 4000 }])
    const before = g.state.money.cred
    const { clamps } = applyEffects(g, money)
    expect(g.state.money.cred - before).toBe(4000)
    expect(clamps).toEqual([])
  })

  it('不變式 4488：AI 與玩家要的錢照舊夾在上限；效果物件上自己寫的欄位冒充不了內建', () => {
    const g = packGame(102)
    const forged = [{ kind: 'cred', amount: 100000, source: 'builtin', payout: true, level: 'floor' }] as unknown as Effect[]
    for (const source of ['ai', 'player'] as const) {
      const ctx = effectCtx(g.k, g.state, { source, clampAsked: true })
      const r = g.k.effects.resolve(forged, ctx)
      const got = r.changes.reduce((n, c) => n + (c.op === 'cred' ? (c as unknown as { delta: number }).delta : 0), 0)
      expect(got).toBeLessThanOrEqual(120)
    }
  })
})

describe('0lz-2 被捕的人出得來', () => {
  const NPC = 'npc_akari'
  const condOf = (g: ReturnType<typeof packGame>) => g.state.actors[NPC]!.conditions.find((c) => c.id === 'arrested')
  const arrested = (seed: number, until?: number) => {
    const g = packGame(seed)
    bringNpc(g, NPC)
    applyEffects(g, [{ kind: 'affinity', key: NPC, amount: 40 }])
    closeEvents(g)
    commitChanges(g, [{ op: 'actor.condition', id: NPC, condition: 'arrested', ...(until === undefined ? {} : { until }) } as Change])
    return g
  }

  it('不變式 4489：舊存檔裡沒記日期的被捕，下一次時間往前走就補上期限（14 天），到期放出來、有近況', () => {
    const g = arrested(103)
    expect(condOf(g)).toBeDefined()
    pass(g, 60)
    const until = condOf(g)!.until!
    expect(until - toMinutes(g.state.time)).toBeLessThanOrEqual(14 * 1440)
    expect(until - toMinutes(g.state.time)).toBeGreaterThan(13 * 1440)
    passDays(g, 13)
    expect(condOf(g)).toBeDefined()
    const reports = passDays2(g, 2)
    expect(condOf(g)).toBeUndefined()
    expect(reports.join('')).toContain('放出來了')
  })

  it('不變式 4489：npc_release 把人放出來；沒被關著時落空並寫原因；AI 不能用', () => {
    const g = arrested(104)
    applyEffects(g, [{ kind: 'npc_release', npc: NPC }])
    expect(condOf(g)).toBeUndefined()
    const again = applyEffects(g, [{ kind: 'npc_release', npc: NPC }])
    expect(again.clamps.map((c) => c.notice).join('')).toContain('沒有被關著')
    const r = g.k.effects.resolve([{ kind: 'npc_release', npc: NPC }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(r.changes).toEqual([])
  })
})

describe('0lz-4 需要的人不在場就不抽', () => {
  // 街頭的關係事件（最小內容；正式包的 ev_st_rel_* 第三波改成這個寫法）
  const REL = {
    id: 'x_rel_favor', scope: 'street', triggers: ['enter_block'], weight: 1, text: '{a.他}在街口等你。',
    cast: [{ role: 'a', pick: { gate_waiting: true }, known: { requires: { kind: 'npc_here' } } }],
    options: [{ id: 'o1', text: '走過去。', outcomes: { any: [] } }],
  }
  const drawable = (g: ReturnType<typeof packGame>, entry: unknown = REL): boolean => {
    const e = entry as EventEntry
    return eligibleEvents(g.k, g.state, scopeOf(g.k, 'street')!, 'enter_block', { extra: [e], only: new Set([e.id]) }).length === 1
  }

  it('不變式 4490：cast 要認識的人（known、pick），挑不到就不抽；有人符合才抽', () => {
    const g = packGame(105)
    expect(drawable(g)).toBe(false)
    // 生成一位認識的人（街坊的門檻在 60：只有生成的人有要關係事件的門檻）
    const gen = g.k.hooks.run('director.cast', { state: g.state, event: 'test', role: 'a', spec: { gen: { gender: 'female' } } })[0]!.result as { actor: string; changes: Change[] }
    commitChanges(g, gen.changes)
    applyEffects(g, [{ kind: 'meet', npc: gen.actor }])
    for (let i = 0; i < 6; i++) applyEffects(g, [{ kind: 'affinity', key: gen.actor, amount: 40 }])
    closeEvents(g)
    const waiting = () => g.k.conditions.test({ kind: 'gate_waiting', who: gen.actor } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: gen.actor } as never)
    expect(waiting()).toBe(true)
    // 認識、好感停在門檻上，但不在身邊：還是不抽
    expect(drawable(g)).toBe(false)
    commitChanges(g, [{ op: 'party', id: gen.actor } as Change])
    expect(drawable(g)).toBe(true)
  })

  it('不變式 4490：npc_here 沒寫 npc 時看被測的那個人（known.requires 用）', () => {
    const g = packGame(106)
    bringNpc(g, 'npc_akari')
    expect(g.k.conditions.validate({ kind: 'npc_here' }, 'requires')).toEqual([])
    const test = (actor: string) => g.k.conditions.test({ kind: 'npc_here' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor } as never)
    expect(test('npc_akari')).toBe(false)
    commitChanges(g, [{ op: 'party', id: 'npc_akari' } as Change])
    expect(test('npc_akari')).toBe(true)
  })
})

/** 照導演的做法：問 director.bind 拿代號，開事件視窗，回傳登場角色（cast） */
const castOf = (g: ReturnType<typeof packGame>, id: string, point: string, where?: Record<string, unknown>): Record<string, string> => {
  const e = g.k.content.get('event', id) as EventEntry
  const tokens = bindCandidates(g.k, g.state, e.scope, point, where, e)[0]!
  for (const d of g.k.activity.start(g.k, g.state, 'event', { event: id, ...(Object.keys(tokens).length > 0 ? { tokens } : {}) }, { by: 'director' })) g.commit(d)
  return openEventOf(g.state)!.cast
}

describe('0lz-3 事件裡登場的人是本人', () => {
  const lover = (g: ReturnType<typeof packGame>, id = 'npc_akari') => {
    bringNpc(g, id)
    applyEffects(g, [{ kind: 'meet', npc: id }])
    applyEffects(g, [{ kind: 'relation_tag', npc: id, tag: 'lover' }])
    closeEvents(g)
  }

  it('不變式 4491：requires 要戀人、cast 寫「某個人」的事件，$a 是戀人本人（ev_ad_bond_lover_jealous、ev_ad_out_remote_vibe）', () => {
    for (const id of ['ev_ad_bond_lover_jealous', 'ev_ad_out_remote_vibe']) {
      const g = packGame(107)
      lover(g)
      expect(castOf(g, id, 'home').a).toBe('npc_akari')
    }
  })

  it('不變式 4491：戀人不在場上（還不是角色）也是他本人', () => {
    const g = packGame(108)
    lover(g)
    commitChanges(g, [{ op: 'actor.remove', id: 'npc_akari' } as Change])
    expect(g.state.actors.npc_akari).toBeUndefined()
    expect(castOf(g, 'ev_ad_bond_lover_jealous', 'home').a).toBe('npc_akari')
    expect(g.state.actors.npc_akari).toBeDefined()
  })

  it('不變式 4491：requires 要同行的人（in_party）的事件，$a 是同行的那一位', () => {
    const g = packGame(109)
    bringNpc(g, 'npc_akari')
    applyEffects(g, [{ kind: 'meet', npc: 'npc_akari' }])
    applyEffects(g, [{ kind: 'affinity', key: 'npc_akari', amount: 40 }])
    closeEvents(g)
    commitChanges(g, [{ op: 'party', id: 'npc_akari' } as Change])
    for (const id of ['ev_ad_transit_squeeze', 'ev_ad_am_drive_in_date']) {
      expect(castOf(g, id, 'rest').a).toBe('npc_akari')
      closeEvents(g)
    }
  })

  it('不變式 4491：ev_ad_out_chastity_check 的鑰匙主人是持約人（沒有持約人時是戀人）', () => {
    const g = packGame(110)
    lover(g, 'npc_jo')
    expect(castOf(g, 'ev_ad_out_chastity_check', 'weekly').a).toBe('npc_jo')
    // 另一局：同時有戀人與個人持約人，鑰匙在持約人手上
    const h = packGame(110)
    lover(h, 'npc_jo')
    bringNpc(h, 'npc_akari')
    applyEffects(h, [{ kind: 'contract_sign', holder: 'npc_akari', type: 'debt', debt: 100 }])
    closeEvents(h)
    expect(castOf(h, 'ev_ad_out_chastity_check', 'weekly').a).toBe('npc_akari')
  })

  it('不變式 4491：剛打倒的敵人（foe_sunk）登場時同名、同勢力，$faction 是他的勢力', () => {
    const g = packGame(111)
    const where = { enemy: 'en_honey_bouncer', name: '保鏢甲', rank: 'mook', faction: 'honey', a_name: '保鏢甲', a_faction: 'honey' }
    const cast = castOf(g, 'ev_ad_cap_choice', 'foe_sunk', where)
    expect(g.state.actors[cast.a!]!.name).toBe('保鏢甲')
    expect(npcOf(g.k, g.state, cast.a!)!.faction).toBe('honey')
  })

  it('不變式 4491：擂台打贏的對手，之後在擂台遇到的還是他（rematch），版本照他的性別', () => {
    const g = packGame(112)
    const before = readArena(g.state)
    commitChanges(g, [{ op: 'ext', key: 'arena', value: arenaValue({ ...before, beaten: { name: '鐵手阿坤', gender: 'male' } }) } as Change])
    const where = { facility: 'arena' }
    for (let seed = 0; seed < 3; seed++) {
      const cast = castOf(g, 'ev_ad_venue_well_rematch', 'enter_facility', where)
      expect(g.state.actors[cast.a!]).toMatchObject({ name: '鐵手阿坤', gender: 'male' })
      closeEvents(g)
    }
  })

  it('不變式 4491：擂台結算的觸發點帶對手（名字與性別），贏了記下來', () => {
    const g = packGame(113)
    const announce = { won: true, void: false, stake: 0, odds: 1, delta: 0, foe: '蜜糖會的保鏢', grade: 1, who: 'en_honey_bouncer', gender: 'female' }
    const before = announceDraft({ ...g.state, ext: { ...g.state.ext, arena: { wins: 1, losses: 0, announce } } })!
    expect(before.triggers![0]!.where).toMatchObject({ won: 'true', a_name: '蜜糖會的保鏢', a_gender: 'female' })
    // 打完一場的結算把對手記下來
    const done = onBattleEnd(g.k, g.state, { by: 'arena', ext: { arena: { stake: 0, odds: 1, grade: 1, foe: '蜜糖會的保鏢', who: 'en_honey_bouncer', gender: 'female' } } }, 'win') as { changes: Change[] }
    commitChanges(g, done.changes)
    expect(readArena(g.state).beaten).toEqual({ name: '蜜糖會的保鏢', gender: 'female' })
  })
})

describe('0lz-5 事件的「拔線」在公開內海也作用', () => {
  it('不變式 4492：潛入中（沒有一趟 netrun）套 net_logout，事件收掉之後自動登出、押金照退', () => {
    const g = packGame(114)
    const dive = { since: 0, body: { location: g.state.location }, access: { type: 'ft_dive_pod', safe: 0 }, deck: 'none', paid: { fee: 0, deposit: 50 } }
    commitChanges(g, [{ op: 'ext', key: 'dive', value: dive } as Change])
    const before = g.state.money.cash
    const { reports } = applyEffects(g, [{ kind: 'net_logout' }])
    expect(g.state.ext.dive ?? null).toBeNull()
    expect(g.state.money.cash - before).toBe(50)
    expect(reports.map((r) => r.outcome.summary).join('')).toContain('你登出了')
  })
})

describe('0lz-6 文字寫了的好處', () => {
  const holderOf = (g: ReturnType<typeof packGame>) => {
    bringNpc(g, 'npc_akari')
    applyEffects(g, [{ kind: 'contract_sign', holder: 'npc_akari', type: 'debt', debt: 1000 }])
    closeEvents(g)
  }

  it('不變式 4493：ct_negotiate 談成的價（ct:buyout_rate）還清時真的用到；契約結束就清掉（C2-082）', () => {
    const g = packGame(115)
    holderOf(g)
    const full = payoffQuote(g.k, g.state)!.price
    expect(full).toBe(1500)
    const written70 = ((eventOf(g, 'ct_negotiate').options as Rec[]).find((o) => o.id === 'o1')!.outcomes.success) as Effect[]
    applyEffects(g, written70)
    expect(payoffQuote(g.k, g.state)!.price).toBe(1050)
    expect(payoffQuote(g.k, g.state)!.talk_price ?? 0).toBeLessThanOrEqual(1050)
    commitChanges(g, [{ op: 'cash', delta: 5000 } as Change])
    g.commit(payoffDraft(g.k, g.state))
    expect(g.state.flags['ct:buyout_rate']).toBeFalsy()
  })

  it('不變式 4494：先看過錄影（wk:ring_first_strike、ct:ring_first_ap）擂台開打時我方佔先機，用過就清掉（C2-096）', () => {
    for (const key of ['wk:ring_first_strike', 'ct:ring_first_ap']) {
      const g = packGame(116)
      commitChanges(g, [{ op: 'location', to: { district: 'kabuki42', block: 'b_kabuki42_mid_south', facility: 'F3' } } as Change])
      const here = arenaHere(g.k, g.state)
      expect(here, '井在這一格').toBeTruthy()
      const foe = arenaToday(g.k, g.state)[0]!.foe
      const plain = enterDraft(g.k, g.state, { foe, stake: 0 })
      expect((plain.launch![0] as Rec).setup.edge).toBeUndefined()
      commitChanges(g, [{ op: 'flag', key, value: key.startsWith('ct') ? 1 : true } as Change])
      const d = enterDraft(g.k, g.state, { foe, stake: 0 })
      expect((d.launch![0] as Rec).setup.edge).toBe('ally')
      expect(d.changes).toContainEqual({ op: 'flag', key, value: false })
    }
  })

  it('不變式 4495：指令種類在規則裡排了地點（order_places），派下來的指令寫明去哪裡、走到才能做（C2-065）', () => {
    const g = packGame(117)
    holderOf(g)
    const content = g.k.content
    const patched = Object.create(content) as typeof content
    patched.get = ((kind: string, id: string) => (kind === 'contract_rule' && id === 'default'
      ? { ...(content.get(kind, id) as Rec), order_places: { work: [{ block: 'b_hive_tower4' }] } }
      : content.get(kind, id))) as typeof content.get
    const k = { ...g.k, content: patched } as typeof g.k
    const plan = pushOrderPlan(k, g.state, { kind: 'work', now: toMinutes(g.state.time) })!
    expect(plan.order.place).toEqual({ block: 'b_hive_tower4' })
    expect(plan.text).toContain('地點是')
    expect(pushOrderPlan(k, g.state, { kind: 'errand', now: toMinutes(g.state.time) })!.order.place).toBeUndefined()
  })
})
