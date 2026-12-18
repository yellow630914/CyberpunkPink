// 0kq-N：夜課共鳴 25 句與「深」欄補資料，用正式包（engine/packs/base/pack.json）驗收。（不變式 3981～3983）
// 規格：docs/content/NIGHT_LESSONS.md 各分支「共鳴」表與技能表「深」欄；轉換器 tools/import/night_resonance.py、night_skills.py。
// 做法：只放正式包的 night_resonance、night_skill、position、tendency_tag 四種進測試用的遊戲（其餘功能用 M4-night-resonance 同一套替身）；
//      骰子一律是最小值（int: (a) => a）。主角的標籤狀態、傾向軸、性經歷次數用 ext 直接給。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import { Play, sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { resonanceOf, sceneFor } from '../../src/features/scene/night'
import { sceneDefOf } from '../../src/features/scene/model'
import { makeActor, makeGame } from '../../src/testkit'
import { listOf } from '../helpers/0cs-pack'

const BRANCHES = ['common', 'relation', 'sense', 'body', 'costume'] as const
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const pack = (): ContentPack => ({
  id: 'night_pack_test',
  content: { night_resonance: listOf('night_resonance'), night_skill: listOf('night_skill'), position: listOf('position'), tendency_tag: listOf('tendency_tag') },
}) as unknown as ContentPack

/** 別的功能的替身（M4-night-resonance 同一套）：風格、契約、義體、曝露度。 */
const STUB: Feature = {
  id: 'night_pack_stub',
  install(k: Kernel) {
    const who = (c: { actor?: string }, state: GameState) => state.actors[c.actor ?? state.pc ?? '']
    for (const kind of ['style', 'skin_style']) k.conditions.register<{ kind: string; tag: string }>({ kind, owner: 'night_pack_stub', validate: () => [], test: (c, ctx) => who(ctx, ctx.state)?.ext.wear === c.tag })
    k.conditions.register<{ kind: string; side: string; npc?: string }>({ kind: 'contract', owner: 'night_pack_stub', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string; slot?: string }>({ kind: 'cyber', owner: 'night_pack_stub', validate: () => [], test: () => false })
    for (const kind of ['look', 'beast']) k.conditions.register<{ kind: string }>({ kind, owner: 'night_pack_stub', validate: () => [], test: () => false })
    k.stats.defineStat({ id: 'exposure', owner: 'night_pack_stub', name: '曝露度', base: () => 0, max: 3 })
  },
}

/** 各分支開到幾階：共通看性經歷次數（8、20、40、80），其餘四支看那一條軸的等級。 */
const COMMON_TIMES = [0, 8, 20, 40, 80]
const ext = (tier: Record<string, number>, more: Record<string, unknown> = {}): Record<string, unknown> => ({
  bridge: BRIDGE,
  tendency: { axes: Object.fromEntries(BRANCHES.filter((b) => b !== 'common').map((b) => [b, tier[b] ?? 0])), points: {}, tags: more.tags ?? {} },
  sex_record: { partners: 0, times: COMMON_TIMES[(tier.common ?? 1) - 1] ?? 0, service_times: 0, people: {}, positions: [], tags: [] },
  ...(more.scene ? { scene: more.scene } : {}),
})

function game(pcExt: Record<string, unknown>) {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { ...BRIDGE, docility: 30 } } })
  return makeGame({ features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature, STUB], content: [pack()], pc: { ext: pcExt }, actors: [ann] }).game
}
type Game = ReturnType<typeof game>
const dice = { int: (a: number) => a }
const raw = (g: Game) => sceneRawOf(g.state)!
const begin = (g: Game) => g.launch('scene', { with: ['npc_ann'], nature: 'mutual' }, { by: 'test' })
const play = (g: Game): Play => new Play(g.k, g.state, raw(g), dice)

describe('0kq-N 夜課共鳴：正式包 25 筆，學到哪一階就生效到哪一階', () => {
  it('資料：每個分支各五階，id 是 nr_<分支>_<階>', () => {
    const list = listOf('night_resonance')
    expect(list).toHaveLength(25)
    for (const b of BRANCHES) expect(list.filter((r) => r.branch === b).map((r) => r.tier).sort()).toEqual([1, 2, 3, 4, 5])
    for (const r of list) expect(r.id).toBe(`nr_${r.branch}_${r.tier}`)
  })

  for (const b of BRANCHES) {
    it(`${b}：開到第 N 階，resonanceOf 剛好列出第 1～N 階（第 N+1 階還沒有）`, () => {
      for (let n = b === 'common' ? 1 : 0; n <= 5; n++) {   // 共通 1 階不限（第一次之前也能學），一定有
        const g = game(ext({ [b]: n }))
        expect(resonanceOf(g.k, g.state, g.state.pc!, false).ids.filter((id) => id.startsWith(`nr_${b}_`)).sort()).toEqual(Array.from({ length: n }, (_, i) => `nr_${b}_${i + 1}`))
      }
    })
  }
  it('共通 3 階：高潮時主動權只掉 10（原本 15）；共通 2 階：第一次切換體位不花行動點', () => {
    const climax = (tier: number): number => {
      const g = game(ext({ common: tier }))
      begin(g)
      const p = play(g)
      const start = p.s.pairs['npc_ann']!.init
      p.climax('pc', 'pc')
      return p.s.pairs['npc_ann']!.init - start
    }
    expect(climax(3)).toBe(-10)
    expect(climax(2)).toBe(-15)
    const sw = (tier: number): number => {
      const g = game(ext({ common: tier }))
      begin(g)
      const before = raw(g).seats[0]!.ap
      g.commit(sceneAct(g.k, g.state, { kind: 'switch', position: 'pos_from_behind' }, { dice }))
      return before - raw(g).seats[0]!.ap
    }
    expect(sw(2)).toBe(0)
    expect(sw(1)).toBeGreaterThan(0)
  })

  it('共通 5 階：場景結束時契合 +5；身體 2 階：感載上限 +4；感官 4 階：克制再少 1d3', () => {
    const g5 = game(ext({ common: 5, body: 2, sense: 4 }))
    const r = resonanceOf(g5.k, g5.state, g5.state.pc!, false)
    expect(r.end_fit).toBe(5)
    expect(r.load_cap).toBe(4)
    expect(r.restrain_dice).toEqual(['1d3'])
    const g1 = game(ext({ common: 1, body: 1, sense: 3 }))
    const r1 = resonanceOf(g1.k, g1.state, g1.state.pc!, false)
    expect([r1.end_fit, r1.load_cap, r1.restrain_dice.length]).toEqual([0, 0, 0])
  })

  it('關係 2 階：束縛連接的條件寫的是標籤 id（tg_bind），不是中文名', () => {
    const g = game(ext({ relation: 2 }))
    expect(resonanceOf(g.k, g.state, g.state.pc!, false).per_round).toEqual([{ if: ['bind_link'], tag: 'tg_bind', effect: { fit: 0, init: 3, load_self: 0, load_other: 0 } }])
  })
})

describe('0kq-N 夜課「深」欄：標籤是「深」時數字變了', () => {
  const tags = (state: string, tag: string) => ({ tags: { [tag]: state }, scene: { skills: ['nt_camera', 'nt_rel_handprint_3', 'nt_costume_transform_3'] } })

  it('被動（對著鏡頭笑）：有 → 契合每回合 +1；深 → +2（deep.scene）', () => {
    const fit = (state: string): number => {
      const g = game(ext({}, tags(state, 'tg_exposure')))
      const r = resonanceOf(g.k, g.state, g.state.pc!, false)
      return r.per_round.find((e) => e.effect.fit !== 0)!.effect.fit
    }
    expect(fit('has')).toBe(1)
    expect(fit('deep')).toBe(2)
  })

  it('連接（留個手印）：對方有「痛」時契合 4，深 → 7（對方沒有「痛」仍是 −6）', () => {
    const fit = (state: string): number => {
      const g = game(ext({}, tags(state, 'tg_pain')))
      const info = sceneDefOf(g.k, 'skill', 'nt_rel_handprint_3', g.state.actors[g.state.pc!])!
      return info.def.on_use.fit
    }
    expect(fit('has')).toBe(4)
    expect(fit('deep')).toBe(7)
    const g = game(ext({}, tags('deep', 'tg_pain')))
    expect(sceneDefOf(g.k, 'skill', 'nt_rel_handprint_3', g.state.actors[g.state.pc!])!.def.on_use.fit_if).toEqual([{ when: [{ kind: 'not', of: { kind: 'scene_vs_tag', tag: 'tg_pain' } }], fit: -6 }])
  })

  it('主動（變身）：深 → 自己的感載多減 1d3（用 sceneFor 讀那一份 scene）', () => {
    const load = (state: string): unknown => {
      const g = game(ext({}, tags(state, 'magical_girl')))
      const e = g.k.content.get<{ id: string; tag: string; scene: unknown; deep?: unknown }>('night_skill', 'nt_costume_transform_3')!
      return (sceneFor(e, g.state.actors[g.state.pc!]) as { effect: { my_load: string[] } }).effect.my_load
    }
    expect(load('has')).toEqual(['-3d6'])
    expect(load('deep')).toEqual(['-3d6', '-1d3'])
  })
})
