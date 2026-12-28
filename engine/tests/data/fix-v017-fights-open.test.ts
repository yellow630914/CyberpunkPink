// fix-v017 第 2 項：正式包裡每一種會開戰的寫法，用引擎真的各開一場——放錯戰場的兵種（現實的人進內海、蕾絲進現實）、掛在格上的當單位、
// 挑不到人的勢力與位階，都會讓「開打」丟例外，玩家卡在那一步。只看資料看不出來的（base、等級範圍、挑敵的退路）這裡都照真的流程走。
//
//   任務線   每一個 combat、netfight（含選項裡的）：actNode 開出來的那一場
//   委託     每一件固定委託的每一個現實面（planGuards 的主遭遇、敵對值多的雜兵、增援；副本等級與警戒滿了高一級）與內海面（位階、t30 白蕾絲、t60 精英）
//   事件     每一個 fight 指示（沒寫勢力、$faction 的對每一個勢力各開一次；網內的事件開內海）
//   其他     任務區域、遭遇、擂台、深海、沉船與暗礁
import { describe, expect, it, vi } from 'vitest'
import { Game, Sheet, clone } from '../../src'
import type { GameState, UnitRef } from '../../src'
import { startBattle } from '../../src/core/battle/step'
import { battleSetupWithOrigin } from '../../src/core/action/coreActivities'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { guardFaction, planGuards } from '../../src/features/commission/guards'
import { gradeOf } from '../../src/features/commission/model'
import { buildCreationReport } from '../../src/features/creation'
import { defaultFoes } from '../../src/features/director/run'
import { actNode } from '../../src/features/quest'
import { fewerNetFoes } from '../../src/features/quest/run'
import { readStore, storeChange } from '../../src/features/quest/model'
import { byId, closeEvents, draftFor, listOf, nodes, packContent } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000 })

/** 正式包開一局；任務點的條件、隊友與期限拿掉（這裡只問那一場開不開得了，不問走不走得到）。主角裝著甲板與一件構裝，進得了內海。 */
function openGame(): Game {
  const src = structuredClone(packContent()) as Record<string, Rec[]>
  for (const q of src.quest!) for (const nd of q.nodes as Rec[]) for (const o of [nd, ...((nd.options as Rec[]) ?? [])]) { delete o.requires; delete o.allies; delete o.deadline }
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: src }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 5, setup: (state, k) => buildCreationReport(k, state, draftFor(g, {})) })
  closeEvents(g)
  g.k.changes.applyAll(g.state, [
    { op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces: [{ uid: 'D1', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', sink: 0, at: 0, parts: {} }] } },
    { op: 'item', id: 'cs_starter_pistol_1', qty: 1 },
    { op: 'actor.ext', id: 'pc', key: 'deck', value: { slots: ['cs_starter_pistol_1'] } },
  ] as never)
  return g
}
const g = openGame()

/** 開一場；開不了回傳那一句（空的就是開了）。 */
function tryOpen(foes: UnitRef[], mode: 'meat' | 'net', grade: number, state: GameState = g.state): string {
  const st = clone(state)
  try {
    const b = startBattle(g.k, st, { mode, grade: grade as never, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes })
    g.k.changes.applyAll(st, b.changes)
    const up = Object.values(st.battle!.units).filter((u) => u.side === 'foe').length
    return up >= foes.length ? '' : `只上場 ${up} 個`
  } catch (e) {
    return (e as Error).message
  }
}

const FACTIONS = listOf('faction').map((f) => f.id as string)

describe('fix-v017：正式包的每一場都開得了', () => {
  it('任務線：每一個 combat、netfight 各開一次，戰場對、人數對（內海照進場人數縮）', () => {
    const bad: string[] = []
    const seen = { meat: 0, net: 0 }
    for (const q of listOf('quest')) for (const nd of q.nodes as Rec[]) {
      const from: Array<[string | undefined, Rec]> = nd.kind === 'choice' ? (nd.options as Rec[]).map((o) => [o.label as string, o]) : [[undefined, nd]]
      for (const [label, o] of from) {
        const fight = o.combat ?? o.netfight
        if (!fight) continue
        const at = `${q.id}/${nd.id}${label ? `/${label}` : ''}`
        const st = clone(g.state)
        const s = readStore(st)
        s.active[q.id as string] = { since: 0, via: 'auto', nodes: { [nd.id as string]: 'open' }, picks: {}, clocks: {}, picked: {} } as never
        s.window = { quest: q.id, node: nd.id, step: 'open' } as never
        g.k.changes.applyAll(st, [storeChange(s)])
        try {
          const l = actNode(g.k, st, label).launch!.find((x) => x.kind === 'battle')!
          g.k.changes.applyAll(st, startBattle(g.k, st, battleSetupWithOrigin(l.setup as never, l.origin as never)).changes)
          const want = o.combat ? 'meat' : 'net'
          const written = (fight.foes as Rec[]).flatMap((f) => Array.from({ length: (f.n as number) ?? 1 }, () => f.en as string))
          const n = o.combat ? written.length : fewerNetFoes(g.k, written, 1).length
          const foes = Object.values(st.battle!.units).filter((u) => u.side === 'foe')
          if (st.battle!.mode !== want || foes.length < n) bad.push(`${at}：開成 ${st.battle!.mode}、${foes.length} 人（要 ${want}、${n} 人）`)
          seen[want]++
        } catch (e) {
          bad.push(`${at}：${(e as Error).message}`)
        }
      }
    }
    expect(bad).toEqual([])
    expect(seen.meat).toBeGreaterThan(80)
    expect(seen.net).toBeGreaterThan(20)
  })

  it('固定委託：每一個現實面的守衛與增援、每一個內海面的遭遇，副本的等級與高一級都開得了', () => {
    const bad: string[] = []
    const maps = byId('special_map')
    let faces = 0
    for (const c of listOf('commission')) for (const [i, s] of (c.stages as Rec[]).entries()) {
      const grade = gradeOf(c.grade)!
      for (const gr of new Set([grade, Math.min(5, grade + 1)])) {
        const at = `${c.id}/${i + 1}/${gr}`
        const meat = s.faces.meat as Rec | undefined
        if (meat) {
          faces++
          const map = maps.get(meat.map as string)!
          const sheet = new Sheet((meat.sheet ? (map.sheets as Rec[]).find((x) => x.id === meat.sheet) : map.sheets[0]) as never)
          const run = { def: c, stage: i + 1, setup: { encounter_plus: 1 }, links: [], route: [], alert: 0 }
          for (const [key, group] of Object.entries(planGuards(g.k, g.state, run as never, meat as never, sheet, gr).guards)) {
            const why = tryOpen(group.foes, 'meat', gr)
            if (why) bad.push(`${at}/現實/${key}：${why}`)
          }
          // 縮減之前的整組與增援（四個人的隊伍、警戒叫來的）
          const ranks = [...((meat.encounter as string[]) ?? []), 'minion']
          const why = tryOpen(ranks.map((rank, n) => ({ from: 'enemy_pick', faction: guardFaction(g.k, g.state, c.target_faction as string, gr, rank as never), grade: gr, rank, seed: `${at}/${n}` })), 'meat', gr)
          if (why) bad.push(`${at}/現實/整組：${why}`)
        }
        const net = s.faces.net as Rec | undefined
        if (net) {
          faces++
          const pick = (rank: string, extra: Rec = {}): UnitRef => ({ from: 'enemy_pick', faction: c.target_faction, grade: gr, rank, seed: `${at}/${rank}`, ...extra })
          const why = tryOpen([...((net.encounter as string[]) ?? []).map((r) => pick(r, net.lace && r === 'minion' ? { color: net.lace } : {})), pick('minion', { color: 'white' }), pick('elite')], 'net', gr)
          if (why) bad.push(`${at}/內海：${why}`)
        }
      }
    }
    expect(bad).toEqual([])
    expect(faces).toBeGreaterThan(400)
  })

  it('終幕「守縫」的現實面：夜鶯的雜兵都是蕾絲，換成沒有勢力的（巡邏無人機那些），精英照舊是夜鶯的', () => {
    const c = byId('commission').get('end_wall_c_open')!
    expect(guardFaction(g.k, g.state, 'nightingale', 5, 'minion')).toBe('none')
    expect(guardFaction(g.k, g.state, 'nightingale', 5, 'elite')).toBe('nightingale')
    expect(guardFaction(g.k, g.state, 'hizakura', 2, 'minion')).toBe('hizakura')
    const face = c.stages[1].faces.meat as Rec
    const sheet = new Sheet(byId('special_map').get(face.map as string)!.sheets[0])
    const main = planGuards(g.k, g.state, { def: c, stage: 2, setup: {}, links: [], route: [], alert: 0 } as never, face as never, sheet, 5).guards.main!
    // 一個人出戰縮減過；這一組仍然算夜鶯的（敵對值、名牌照舊）
    expect(main.faction).toBe('nightingale')
    expect(main.foes.map((f) => [f.rank, f.faction])).toEqual(main.foes.map((f) => [f.rank, f.rank === 'minion' ? 'none' : 'nightingale']))
    expect(tryOpen(main.foes, 'meat', 5)).toBe('')
  })

  it('事件的 fight 指示：每一個都開得了；勢力看地方的（$faction）對每一個勢力各開一次', () => {
    const bad: string[] = []
    let n = 0
    for (const ev of listOf('event')) for (const d of nodes(ev)) {
      if (d.kind !== 'fight') continue
      n++
      const inNet = ev.scope === 'net' || (ev.where as Rec | undefined)?.face === 'net'
      for (const faction of d.faction === '$faction' ? ['none', ...FACTIONS] : [d.faction as string | undefined]) for (const grade of [1, 3, 5]) {
        const mode = inNet ? 'net' : 'meat'
        const base = { mode, grade, allies: [], foes: [] } as never
        const foes = (d.foes as UnitRef[] | undefined) ?? defaultFoes(g.k, g.state, ev.id as string, { ...d, ...(faction ? { faction } : { faction: undefined }) }, base).foes
        const why = tryOpen(foes, mode, grade)
        if (why) bad.push(`${ev.id}/${faction ?? '-'}/${mode}/${grade}：${why}`)
      }
    }
    expect([...new Set(bad)]).toEqual([])
    expect(n).toBeGreaterThan(100)
  })

  it('任務區域、遭遇、擂台、深海、沉船與暗礁寫的敵人都進得了那個戰場', () => {
    const bad: string[] = []
    const check = (at: string, foes: UnitRef[], mode: 'meat' | 'net', grade: number): void => { const why = tryOpen(foes, mode, grade); if (why) bad.push(`${at}：${why}`) }
    const enemies = (ids: string[], grade: number): UnitRef[] => ids.map((id) => ({ from: 'enemy', id, grade }))
    for (const a of listOf('area')) for (const [key, enc] of Object.entries((a.encounters as Record<string, Rec>) ?? {})) check(`area ${a.id}/${key}`, enc.foes as UnitRef[], 'meat', a.grade as number)
    for (const a of listOf('arena_foe')) check(`arena_foe ${a.id}`, enemies([a.foe as string], (a.grades as number[])[0]!), 'meat', (a.grades as number[])[0]!)
    for (const s of listOf('deep_sea')) for (const id of s.creatures as string[]) check(`deep_sea ${s.id}/${id}`, enemies([id], 3), 'net', 3)
    for (const r of listOf('deep_rule')) {
      for (const id of [r.dream_foe as string, ...Object.values(r.bosses as Record<string, string[]>).flat(), ...(((r.terrain as Rec | undefined)?.mirror_foe as string[]) ?? [])]) check(`deep_rule/${id}`, enemies([id], 3), 'net', 3)
    }
    // 規則檔（不在正式包裡，跟著引擎走）：沉船的船員與暗礁的打劫
    const rules = RULES_PACK.content as unknown as Record<string, Rec[]>
    const ship = rules.wreck_rule?.[0]?.ship as Rec | undefined
    for (const rank of ['minion', 'elite', 'boss']) for (const id of (ship?.[rank] as string[]) ?? []) check(`wreck/${id}`, enemies([id], 3), 'net', 3)
    for (const e of (rules.reef_rule?.[0]?.events as Rec[]) ?? []) if (e.fight) check(`reef/${e.id}`, e.fight.foes as UnitRef[], 'net', 4)
    expect(bad).toEqual([])
    expect(ship).toBeDefined()
  })
})
