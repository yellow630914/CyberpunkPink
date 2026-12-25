// 0ho（內海戰鬥的構裝顯示）與 0hv（內海的去處與說明）的引擎面。dev/work/0ho-0hv.md。
// 不變式3088：①內海戰鬥與修理報告給玩家看的句子，構裝名（資料裡已經帶「構裝「…」」「程式「…」」「構裝體「…」」的框）不被再包一層；
//   ②武器構裝破損、身上還有沒破損的別把時，灰掉的原因句同一句帶「可以換構裝」；
//   ③潛入中放行 gear.dye（使用者 2026-12-10：網內可以染 SKIN 的顏色），染色本身的條件照舊；
//   ④潛入被擋在「這裡沒有接入點」時，原因句列出全城有接入艙的店；
//   ⑤迷宮館的擋下原因不把構裝名包兩層、不再說「館方發的」。

import { describe, expect, it } from 'vitest'
import type { BattleUnit, ContentEntry, ContentPack, Game } from '../../src'
import { BattleRun, clone } from '../../src'
import { DIVE_ALLOW, diveOptions, diveSpots } from '../../src/features/dive'
import { dyeDraft, dyeOf } from '../../src/features/gear'
import { enterBlocks } from '../../src/features/maze'
import { breakOne, fixOne, repairDraft } from '../../src/features/netcombat'
import { diveIn, makeDiveGame, makeNetBattleGame } from '../../src/testkit'

type G = ReturnType<typeof makeNetBattleGame>['game']
const NESTED = /「[^「」]*「/

const liveRun = (g: G): BattleRun => new BattleRun(g.k, g.state, g.state.battle!)
const pcOf = (g: G): BattleUnit => Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!
const sys = (g: Game, changes: unknown[]) => g.commit({ kind: 'system', action: 'test.set', location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: 't' } })

/** 把所有構裝的名字改成正式包的寫法（名字本身就帶框）。 */
function frameNames(g: G): void {
  for (const c of g.k.content.list<ContentEntry & { name?: string }>('construct')) if (typeof c.name === 'string' && !/「/.test(c.name)) c.name = `構裝「${c.name}」`
}

function startFight(g: G): BattleUnit {
  g.startBattle({
    mode: 'net', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }],
    foes: [{ from: 'enemy_pick', faction: 'f_gang', grade: 1, rank: 'minion', color: 'pink', seed: '0ho' }],
    origin: { escapable: true, place: '0ho', faction: 'f_gang' },
  } as never)
  return pcOf(g)
}

describe('0ho：構裝名不包兩層（內海戰鬥的紀錄與修理）', () => {
  it('破損、修好、換構裝、使用工具、修理的報告都不出現「構裝「構裝「…」」」', () => {
    const { game: g } = makeNetBattleGame({ noBattle: true })
    frameNames(g)
    startFight(g)
    const run = liveRun(g)
    const pc = pcOf(g)
    // 破損一次、修好
    expect(breakOne(run, pc)).not.toBeNull()
    expect(fixOne(run, pc)).not.toBeNull()
    // 換構裝（手上換成另一把）
    const swap = g.k.battle.getAction('net_swap')!
    swap.run!(run, pc, null, { pick: {} } as never)
    // 使用工具構裝
    const tool = g.k.battle.getAction('net_tool:cs_tw_probe')
    if (tool) tool.run!(run, pc, { unit: Object.values(g.state.battle!.units).find((u) => u.side === 'foe')!.id } as never, {} as never)
    const said = run.beats.map((b) => b.text)
    expect(said.some((t) => t.includes('破損了'))).toBe(true)
    expect(said.some((t) => t.includes('修好了'))).toBe(true)
    expect(said.some((t) => t.includes('換上'))).toBe(true)
    expect(said.filter((t) => NESTED.test(t))).toEqual([])
    expect(said.find((t) => t.includes('換上'))).toMatch(/換上構裝「[^「」]+」。$/)
  })

  it('帶著上一場沒修好的重創：開戰那句只出現一層框', async () => {
    const { game: g } = makeNetBattleGame({ noBattle: true })
    frameNames(g)
    startFight(g)
    const run = liveRun(g)
    breakOne(run, pcOf(g))
    // 再中一次是重的；指名工具（最後一件攻擊構裝不壞，改成少傷害骰，寫不出構裝名；fix-v015b R3）
    expect(breakOne(run, pcOf(g), undefined, 'cs_tw_probe')).toBe('cs_tw_probe')
    const pcId = pcOf(g).id
    for (let i = 0; i < 80 && g.battle; i++) {
      const o = g.battleOptions()
      if (!o || o.waiting === 'over') break
      if (o.waiting === 'ai') { g.battleNext(); continue }
      if (o.current === pcId) break
      g.battleAct({ action: 'end_turn' } as never)
    }
    g.battleAct({ action: 'net_jack_out' } as never)
    await g.finishBattle()
    startFight(g)
    const text = JSON.stringify(g.state.reports.at(-1))
    expect(text).toContain('帶著上一場沒修好的重創：構裝「')
    expect(text).not.toMatch(/構裝「構裝「|構裝構裝/)
    expect(text).not.toMatch(/重創：構裝「[^」]*」構裝/)
  })

  it('付錢修理的摘要：名字照原樣、不包兩層', () => {
    const { game: g } = makeDiveGame()
    for (const c of g.k.content.list<ContentEntry & { name?: string }>('construct')) if (typeof c.name === 'string' && !/「/.test(c.name)) c.name = `構裝「${c.name}」`
    // 潛艙店當成也有修理服務（和 M3-fix-whitebox 同一個做法）
    const t = g.k.content.get<ContentEntry & { functions: string[] }>('facility_type', 'fac_tw_pod')!
    t.functions = [...t.functions, 'repair_construct']
    sys(g, [{ op: 'actor.condition', id: 'pc', condition: 'net_broken' }, { op: 'actor.ext', id: 'pc', key: 'net_broken', value: ['cs_tw_gun', 'cs_tw_blade'] }])
    const d = repairDraft(g.k, g.state, 'pc')
    expect(d.outcome.summary).toMatch(/把構裝「[^「」]+」、構裝「[^「」]+」修好了/)
    expect(d.outcome.summary).not.toMatch(NESTED)
  })

  it('武器構裝破損、身上還有沒破損的別把：原因同一句帶「可以用「換構裝」換一把」；沒有別把就不帶', () => {
    const { game: g } = makeNetBattleGame({ noBattle: true })
    frameNames(g)
    const pc = startFight(g)
    expect(pc.weapons.length).toBeGreaterThanOrEqual(2)
    const wielded = pc.weapons[pc.wield]!
    pc.ext.net = { ...(pc.ext.net as object), broken: [wielded.id] }
    const attack = g.k.battle.getAction('net_attack')!
    const why = attack.blocks!(liveRun(g), pc).find((b) => b.includes('破損'))!
    expect(why).toBe(`${wielded.name}破損了，戰鬥結束前用不了；身上還有別的武器構裝，可以用「換構裝」換一把。`)
    expect(why).not.toMatch(NESTED)
    // 全部都破損：沒有別把可以換，不提
    pc.ext.net = { ...(pc.ext.net as object), broken: pc.weapons.map((w) => w.id) }
    const why2 = attack.blocks!(liveRun(g), pc).find((b) => b.includes('破損'))!
    expect(why2).toBe(`${wielded.name}破損了，戰鬥結束前用不了。`)
  })
})

describe('0hv：內海的去處與說明', () => {
  it('C5：站在沒有接入艙的地方潛入，原因列出全城有接入艙的店', () => {
    const { game } = makeDiveGame()
    const st = clone(game.state)
    delete st.location.facility
    const o = diveOptions(game.k, st)
    expect(o.here).toBeNull()
    expect(o.block).toContain('這裡沒有接入點')
    expect(o.block).toContain('有接入艙的店：')
    const spots = diveSpots(game.k, st)
    expect(spots.length).toBeGreaterThan(0)
    expect(o.block).toContain(spots[0]!)
  })

  it('C9：DIVE_ALLOW 放行 commit:gear.dye；潛入中染 SKIN 的顏色成立，不花錢不花時間', () => {
    expect(DIVE_ALLOW).toContain('commit:gear.dye')
    const SKIN: ContentPack = {
      id: 'dye_skin_net',
      content: {
        skin: [{ id: 'sk_a', name: '見習騎士', style: 'knight', style_value: 2, exposure: 1, cut: 'female', primary_color: 'dye_pink' }],
        item: [{ id: 'sk_a', name: '見習騎士', desc: 'SKIN。', category: 'misc', grade: 1, size: 0, legal: 'free' }],
      } as never,
    }
    const { game: g } = makeDiveGame({ content: [SKIN] as never })
    sys(g, [{ op: 'item', id: 'sk_a', qty: 1 }])
    diveIn(g)
    expect(g.blockOf('commit:gear.dye')).toBeNull()
    const cash = g.state.money.cash
    const t0 = g.state.time
    g.commit(dyeDraft(g.k, g.state, { uid: 'sk_a', primary_color: 'dye_black' } as never))
    expect(dyeOf(g.k, g.state, 'sk_a')).toEqual({ primary_color: 'dye_black' })
    expect(g.state.money.cash).toBe(cash)
    expect(g.state.time).toEqual(t0)
  })

  it('C9：放行的只是活動這一關；網內染一般衣物（店家代染、自己染）的條件在網內不成立，照舊擋下', () => {
    const { game: g } = makeDiveGame()
    diveIn(g)
    const up = (by: 'shop' | 'self') => { try { dyeDraft(g.k, g.state, { uid: 'no_such_garment', primary_color: 'dye_black', by } as never); return null } catch (e) { return (e as Error).message } }
    expect(up('shop')).not.toBeNull()
    expect(up('self')).not.toBeNull()
    // 擋下的原因不是「先登出」（活動這一關已經放行）
    expect(up('shop')).not.toContain('先登出')
    expect(up('self')).not.toContain('先登出')
  })

  it('C8：迷宮館的擋下原因不說「館方發的」、不把構裝名包兩層', () => {
    const { game: g } = makeDiveGame()
    for (const c of g.k.content.list<ContentEntry & { name?: string }>('construct')) if (typeof c.name === 'string' && !/「/.test(c.name)) c.name = `構裝「${c.name}」`
    const why = enterBlocks(g.k, g.state, 'rookie').join('')
    expect(why).not.toContain('館方發')
    expect(why).not.toMatch(NESTED)
    expect(why).toMatch(/只能用比賽版構裝：.*裝著構裝「/)
  })
})
