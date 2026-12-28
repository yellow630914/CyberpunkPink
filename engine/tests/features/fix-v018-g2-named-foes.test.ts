// v0.1.8 G2：委託寫的遭遇能指定哪一位敵人（面的 encounter_who；DATA 9.5 節、COMMISSIONS 2.3 節）。用正式基本包開場。
// 不變式 4987：
//   1. 面寫了 encounter_who（敵人 id 的陣列，照順序對 encounter 的前幾位）：現實面的守衛、內海面守閘門的那一場，那幾位就是他們本人（名字、位階是他自己的，等級是副本的等級夾進他的範圍）；
//      照人數縮減、連動少幾個都從尾巴砍，排在第一位的一定在。遭遇卡、戰鬥裡看到的是同一個人。
//   2. 沒寫的一字不變；指定的人查不到、或進不了那個戰場，那一位照位階抽，整件委託照樣開得起來（玩家與匯入的世界包）。
//   3. 內建委託裡寫了名字的敵人（下面的名單），那一段真的是他站在那裡。
import { describe, expect, it, vi } from 'vitest'
import type { Game } from '../../src'
import { EXT as COMMISSION, chooseBranch, commissionProblems } from '../../src/features/commission'
import { commissionWarnings } from '../../src/features/commission/warn'
import { contactAct, contactView } from '../../src/features/explore'
import { fightDraft } from '../../src/features/netrun/fight'
import { readRun as netRun } from '../../src/features/netrun/model'
import { byId, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
type Face = 'meat' | 'net'
const com = (id: string): Rec => structuredClone(byId('commission').get(id)!)

/** 開這件委託、站進第 stage 段的 face 面（走強攻）；team 是出戰人數，links 是手上的連動。 */
function enter(def: string | Rec, stage: number, face: Face, o: { team?: number; links?: string[]; edit?: (raw: Rec) => void } = {}): Game {
  const g = packGame(5)
  const stat = g.k.stats.stat.bind(g.k.stats)
  g.k.stats.stat = ((st: never, who: never, key: string) => (key === 'deck_grade' ? 1 : stat(st, who, key as never))) as never
  for (let i = 1; i < (o.team ?? 1); i++) {
    const id = `g2_mate_${i}`
    g.state.actors[id] = makeActor({ id, name: `隊友${i}`, role: 'companion' } as never)
    g.state.party.push(id)
  }
  g.launch('commission', { def } as never)
  delete g.state.ext.director
  const x = g.state.ext[COMMISSION] as Rec
  const raw = (x.run ?? x) as Rec
  Object.assign(raw, { stage, step: 'branch', face, links: (o.links ?? []).map((id) => ({ id, from: stage - 1, face: 'net' })) })
  o.edit?.(raw)
  const branches = raw.def.stages[stage - 1].faces[face].branches as Rec[]
  g.commit(chooseBranch(g.k, g.state, (branches.find((b) => b.kind === 'assault') ?? branches[0]!).id as string))
  delete g.state.ext.director
  return g
}
interface NetHere { map: string; sheet: string; node: string; foes: Rec[] }
/** 內海面守閘門的那一場 */
function gate(g: Game): NetHere {
  const map = Object.keys(g.state.maps.instances).find((m) => (g.state.maps.instances[m]!.ext as Rec)?.net)!
  const all = Object.entries((g.state.maps.instances[map]!.ext as Rec).net.foes as Rec).flatMap(([sheet, nodes]) => Object.entries(nodes as Rec).map(([node, v]) => ({ map, sheet, node, ...(v as Rec) }))) as unknown as Array<NetHere & { gate?: boolean }>
  return all.find((f) => f.gate)!
}
const foesOf = (g: Game, face: Face): Rec[] => (face === 'net' ? gate(g).foes : (g.state.maps.instances[g.state.maps.at!.map]!.ext as Rec).guards?.main?.foes ?? [])

/** 真的打起來：現實翻開守衛的遭遇卡開戰、內海對守閘門的節點開戰；回卡上看到的名字與戰場上的敵人。 */
function fight(g: Game, face: Face): { card: string[]; units: Rec[] } {
  let card: string[] = []
  if (face === 'net') {
    const at = gate(g)
    const net = (g.state.maps.instances[at.map]!.ext as Rec).net
    const run = netRun(g.state)
    g.commit(fightDraft(g.k, g.state, run!, net, at.sheet, { id: at.node, name: '閘門', mark: 'f', at: [0, 0] } as never))
  } else {
    const at = g.state.maps.at!
    const ext = g.state.maps.instances[at.map]!.ext as Rec
    ext.contact = { group: 'main', by: ext.guards.main.members[0].post, how: 'ask', at: [at.x, at.y] }
    card = contactView(g.k as never, g.state)!.foes.map((f) => f.name)
    g.commit(contactAct(g.k as never, g.state, 'engage'))
  }
  return { card, units: Object.values(g.battle!.units as unknown as Rec).filter((u) => (u as Rec).side === 'foe') as Rec[] }
}

describe('不變式 4987：面的 encounter_who', () => {
  const named = (o: Rec = {}): Rec => { const c = com('fx_monroe_c_fourth'); Object.assign(c.stages[3].faces.meat, { encounter: ['elite', 'elite', 'minion'], encounter_who: ['en_nm_fx_monroe_1'] }, o); return c }
  it('現實面：第一位是他本人，其餘照位階抽；一個人與四個人都是', () => {
    for (const team of [1, 4]) {
      const foes = foesOf(enter(named(), 4, 'meat', { team }), 'meat')
      expect([team, foes.length]).toEqual([team, team === 1 ? 1 : 3])
      expect(foes[0]).toMatchObject({ from: 'enemy', id: 'en_nm_fx_monroe_1', name: '回收組長「白線」', rank: 'elite', grade: 2 })
      for (const f of foes.slice(1)) expect(f.from).toBe('enemy_pick')
    }
  })
  it('等級夾進他自己的範圍：副本 V 級，他是 II 級的人就照 II 級', () => {
    expect(foesOf(enter({ ...named(), grade: 5 }, 4, 'meat'), 'meat')[0]).toMatchObject({ id: 'en_nm_fx_monroe_1', grade: 2 })
  })
  it('內海面：守閘門的那一場第一位是他本人', () => {
    const c = com('fx_eliza_c_wall')
    Object.assign(c.stages[4].faces.net, { encounter: ['boss', 'minion', 'minion'], encounter_who: ['en_nm_fx_eliza_1'] })
    for (const team of [1, 4]) expect([team, foesOf(enter(c, 5, 'net', { team }), 'net')[0]]).toEqual([team, expect.objectContaining({ from: 'enemy', id: 'en_nm_fx_eliza_1', rank: 'boss', grade: 3 })])
  })
  it('沒寫：和原本一字不變（種子、位階、勢力都一樣）；只有第二位以後的人不受影響', () => {
    const bare = named()
    delete bare.stages[3].faces.meat.encounter_who
    const a = foesOf(enter(bare, 4, 'meat', { team: 4 }), 'meat')
    expect(a.map((f) => [f.from, f.rank, f.seed, f.stable])).toEqual([['enemy_pick', 'elite', 'fx_monroe_c_fourth/4/1', true], ['enemy_pick', 'elite', 'fx_monroe_c_fourth/4/2', true], ['enemy_pick', 'minion', 'fx_monroe_c_fourth/4/3', true]])
    const { mates: _m, ...second } = foesOf(enter(named(), 4, 'meat', { team: 4 }), 'meat')[1]!
    expect(second).toEqual(a[1])
  })
  it('查不到的人、進不了那個戰場的人：那一位照位階抽，委託照樣開得起來；載入時提醒，不擋', () => {
    const bare = named()
    delete bare.stages[3].faces.meat.encounter_who
    const want = foesOf(enter(bare, 4, 'meat', { team: 4 }), 'meat')
    for (const who of ['en_no_such_one', 'en_nm_fx_eliza_1']) expect([who, foesOf(enter(named({ encounter_who: [who] }), 4, 'meat', { team: 4 }), 'meat')]).toEqual([who, want])
    const c = com('fx_eliza_c_wall')
    c.stages[4].faces.net.encounter_who = ['en_no_such_one']
    expect(foesOf(enter(c, 5, 'net'), 'net')[0]!.from).toBe('enemy_pick')
    const g = packGame(5)
    const list = g.k.content.list.bind(g.k.content)
    g.k.content.list = ((kind: string) => (kind === 'commission' ? [named({ encounter_who: ['en_no_such_one'] })] : list(kind as never))) as never
    expect(commissionWarnings(g.k).filter((w) => w.includes('en_no_such_one'))).toHaveLength(1)
  })
  it('前面的段在同一張圖把崗位都清光了，指定的人還是在；沒指定的照舊不放新的守備；他不會站在主角腳下', () => {
    const cleared = (raw: Rec): void => {
      raw.cleared = { map_doll_house: { chips: ['G1'] } }
      const sheet = byId('special_map').get('map_doll_house')!.sheets.find((s: Rec) => s.id === 'chips')
      raw.last_pos = { stage: 3, map: 'map_doll_house', page: 'chips', sheet: 'chips', at: sheet.cells.find((c: Rec) => c.id === 'G1').at }
    }
    const g = enter(named(), 4, 'meat', { edit: cleared })
    expect(foesOf(g, 'meat')[0]).toMatchObject({ id: 'en_nm_fx_monroe_1' })
    const at = g.state.maps.at!
    const post = byId('special_map').get('map_doll_house')!.sheets.find((s: Rec) => s.id === 'chips').cells.find((c: Rec) => c.id === 'G1').at
    expect([at.x, at.y]).not.toEqual(post)
    const bare = named()
    delete bare.stages[3].faces.meat.encounter_who
    expect(foesOf(enter(bare, 4, 'meat', { edit: cleared }), 'meat')).toEqual([])
  })
  it('格式：非空文字的陣列，不能比 encounter 長；現實與內海同一個規則；沒寫是合格的', () => {
    const bad = (face: Face, v: unknown): string[] => {
      const c = com(face === 'meat' ? 'fx_monroe_c_fourth' : 'fx_eliza_c_wall')
      const st = c.stages[face === 'meat' ? 3 : 4].faces[face]
      st.encounter = ['elite']
      if (v === undefined) delete st.encounter_who
      else st.encounter_who = v
      return commissionProblems(c).filter((p) => p.includes('encounter_who'))
    }
    for (const face of ['meat', 'net'] as const) {
      for (const v of ['en_x', [''], [1], ['a', 'b']]) expect([face, v, bad(face, v).length]).toEqual([face, v, 1])
      for (const v of [undefined, [], ['en_x']]) expect([face, v, bad(face, v)]).toEqual([face, v, []])
    }
  })
})

/** 內建委託裡寫了名字的敵人：委託、階段、面、他是誰、名字、位階、等級 */
const CAST = [
  ['pth_pilot_c_takeoff', 5, 'meat', 'en_nm_pth_pilot_1', '老鴉', 'elite', 3], ['pth_idol_c_bigstage_under', 4, 'meat', 'en_nm_pth_idol_1', '鐵板', 'boss', 2],
  ['fx_monroe_c_fourth', 4, 'meat', 'en_nm_fx_monroe_1', '回收組長「白線」', 'elite', 2], ['fx_eliza_c_wall', 5, 'net', 'en_nm_fx_eliza_1', '閘門守衛「門房」', 'boss', 3],
  ['cp_cheng_c_coldstore', 3, 'meat', 'en_nm_cp_cheng_1', '拆件師傅「老溫」', 'elite', 2], ['cp_mashiro_c_seventh', 5, 'meat', 'en_nm_cp_mashiro_1', '家政課第七席', 'boss', 2],
  ['cp_ray_c_2', 2, 'meat', 'en_nm_cp_ray_1', '採樣主任「沃斯」', 'elite', 3], ['cp_yuzu_c_tear', 1, 'meat', 'en_nm_cp_yuzu_1', '樓面經理「蜜價」', 'elite', 2],
  ['rg_majesty_c_3', 3, 'net', 'en_nm_rg_majesty_1', '登記簿', 'boss', 4], ['rg_roam_c_3', 3, 'meat', 'en_nm_rg_roam_1', '回頭彎', 'elite', 3],
  ['rg_unfinished_c_field', 4, 'meat', 'en_nm_rg_unfinished_1', '柊', 'elite', 3], ['rg_ako_c_standin', 2, 'meat', 'en_nm_rg_ako_1', '莉莉絲', 'elite', 3],
  ['rg_headmaid_c_clean', 2, 'meat', 'en_nm_rg_headmaid_1', '朝霧', 'elite', 2], ['rg_paladin_c_bathhouse', 4, 'meat', 'en_nm_rg_paladin_1', '鐵門・葛瑞絲', 'boss', 2],
  ['rg_queen_c_comment', 5, 'net', 'en_nm_rg_queen_1', '註解的守門人', 'boss', 3], ['fc_starbelle_c_ledger', 5, 'meat', 'en_nm_fc_starbelle_1', '軍需官「鐵帳」布魯克少校', 'boss', 3],
  ['fc_chrome_c_photo', 5, 'meat', 'en_nm_fc_chrome_2', '「熔爐」', 'boss', 3], ['fc_rose_c_2', 3, 'meat', 'en_nm_fc_rose_1', '「沙蝮」', 'elite', 3],
  ['fc_sweetheart_c_line14', 3, 'meat', 'en_nm_fc_sweetheart_1', '料理長「糖霜夫人」', 'boss', 2], ['fc_suppress_c_lily', 4, 'meat', 'en_nm_fc_suppress_1', '首席淨化官白百合', 'boss', 2],
  ['pth_gunner_c_6', 3, 'meat', 'en_kl_senior', '師姐', 'boss', 3],
  ['end_fest_c_loosen', 5, 'meat', 'en_nm_legend_arashi', '嵐', 'boss', 5], ['end_fest_c_hold', 5, 'meat', 'en_pilot_ace', '王牌機師', 'boss', 5],
  ['end_gavel_c_buy', 5, 'meat', 'en_nm_legend_akatobi', '赤鳶', 'boss', 5], ['end_gavel_c_loose', 5, 'meat', 'en_ed_white', '樂園的白衣', 'boss', 4],
  ['end_wall_c_seal', 5, 'net', 'en_nm_legend_nova', '諾瓦', 'boss', 5], ['end_wall_c_open', 5, 'net', 'en_nm_legend_yoi', '宵', 'boss', 5],
] as const

describe('不變式 4987：內建委託寫了名字的敵人都出得了場', () => {
  it.each(CAST)('%s 第 %i 段（%s）：%s %s', (id, stage, face, foe, name, rank, grade) => {
    for (const team of [1, 4]) {
      const g = enter(id, stage, face, { team })
      const foes = foesOf(g, face)
      expect([team, foes[0]]).toEqual([team, expect.objectContaining({ from: 'enemy', id: foe, name, rank, grade })])
      expect([team, foes.filter((f) => f.id === foe).length]).toEqual([team, 1])
      const { card, units } = fight(g, face)
      if (face === 'meat') expect(card).toContain(name)
      expect(units.map((u) => [u.enemy, u.name, u.grade])).toContainEqual([foe, name, grade])
    }
  })
  it('前面的每一段都強攻清光了，他還在（現實面）', () => {
    for (const [id, stage, face, foe] of CAST) {
      if (face !== 'meat') continue
      const c = byId('commission').get(id)!
      const gs = Object.fromEntries((byId('special_map').get(c.stages[stage - 1].faces.meat.map)!.sheets as Rec[]).map((s) => [s.id, (s.cells as Rec[]).filter((x) => x.mark === 'G').map((x) => x.id)]))
      const g = enter(id, stage, face, { edit: (raw) => { raw.cleared = { [c.stages[stage - 1].faces.meat.map]: gs } } })
      expect([id, foesOf(g, face)[0]?.id]).toEqual([id, foe])
    }
  })
  it('手上有任何一個連動，他都還在（被連動整段略過的不算）', () => {
    for (const [id, stage, face, foe] of CAST) {
      const c = byId('commission').get(id)!
      const links = Object.keys((c.links ?? {}) as Rec)
      if (links.length === 0) continue
      const foes = foesOf(enter(id, stage, face, { links }), face)
      if (foes.length > 0) expect([id, foes[0]!.id]).toEqual([id, foe])
    }
  })
})
