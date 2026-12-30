// v0.1.9 H8 小修一批（引擎與內容；讀正式內容包）：選項寫「先動手」「你們先手」的戰鬥真的是我方先手；正文與結果對得上的幾件小內容；
// 系列委託做完之後線索不再算過期；直播目標只挑這一件給得出來的；委託的內海面說甲板哪裡買。不變式 5167～5171。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, GameState, Report } from '../../src'
import { Game, clone, toMinutes } from '../../src'
import { passTime } from '../../src/testkit'
import { allFeatures } from '../../src/features'
import { faceViews } from '../../src/features/commission/run'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { offersFor } from '../../src/features/fixer/gen'
import { leadLog, readLeads } from '../../src/features/leads'
import { expireDrafts } from '../../src/features/leads/know'

vi.setConfig({ testTimeout: 110_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const favor = (g.k.content.get('origin', 'hive') as unknown as Rec).favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
const put = (g: Game, changes: Rec[]): Report[] => g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } } as never)
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; g.commit({ kind: 'event', action: 'event.test', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'ext', key: 'director', value: rest }], outcome: { result: 'ok', summary: '（測試設定）' } } as never) }
function formal(seed = 11): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) shut(g)
  return g
}
const eventOf = (id: string): Rec => C.event!.find((e) => e.id === id)!
const optionOf = (id: string, text: RegExp): Rec => eventOf(id).options.find((o: Rec) => text.test(o.text))
const kindsOf = (list: Rec[]): string[] => list.map((x) => x.kind)

describe('不變式 5167：事件的戰鬥指示寫了 ambush，開戰就是那一方先手', () => {
  /** 選了會直接開打、而說明寫我方先手的那幾件（事件、選項的字、哪一組結果）。 */
  const FIRST: Array<[string, RegExp, string]> = [
    ['cm_net_trace60', /先動手/, 'any'], ['si_wreck_divers', /先動手/, 'any'], ['cm_rival_crew', /先動手/, 'any'],
    ['nt_atoll_pink_lace', /開打/, 'any'], ['nt_wreck_ghost', /打散它/, 'any'], ['ev_st_sleep_strippers', /繼續裝睡/, 'success'],
    ['hm_door_assassin', /摸到武器/, 'success'], ['hm_door_assassin_awake', /摸到武器/, 'success'], ['wk_dock_s2_ambush', /下車看看/, 'success'],
  ]

  it('正式包：這幾個選項的戰鬥都帶 ambush: ally；選項寫「先動手」而會開打的一個都不漏', () => {
    for (const [id, text, key] of FIRST) expect([id, optionOf(id, text).outcomes[key].find((x: Rec) => x.kind === 'fight')?.ambush]).toEqual([id, 'ally'])
    const missed = C.event!.flatMap((e) => (e.options ?? []).filter((o: Rec) => o.text === '先動手').flatMap((o: Rec) => (Object.values(o.outcomes) as Rec[][]).flat().filter((x) => x.kind === 'fight' && x.ambush !== 'ally').map(() => e.id)))
    expect(missed).toEqual([])
  })

  it('選「先動手」：開戰的紀錄寫我方埋伏，戰鬥記著先手的那一方', () => {
    const g = formal()
    g.launch('event', { event: 'cm_rival_crew' }, { by: 'core' })
    const view = eventView(g.k, g.state)!
    const id = view.options.find((o) => o.text.includes('先動手'))!.id
    g.commit(chooseOption(g.k, g.state, id))
    expect(g.battle?.origin.ambush).toBe('ally')
    const foes = Object.values(g.battle!.units).filter((u) => u.side === 'foe' && u.slot >= 1)
    expect(foes.length).toBeGreaterThan(0)
    expect(g.state.reports.some((r) => r.timeline.some((b) => /我方埋伏/.test(b.text ?? '')))).toBe(true)
  })
})

describe('不變式 5168：正文、選項和結果對得上', () => {
  it('揹老太太下樓：成功和失敗都寫送到之後回到家裡；人不移動', () => {
    const o = optionOf('hm_nb_elevator', /揹老太太/)
    for (const key of ['success', 'fail']) {
      expect(o.outcomes[key].some((x: Rec) => x.kind === 'memory' && /回到家/.test(x.text))).toBe(true)
      expect(kindsOf(o.outcomes[key])).not.toContain('move')
    }
  })

  it('派工回來「收下錢」：拿得到現金', () => {
    const cash = optionOf('ct_h_work_back', /收下錢/).outcomes.any.find((x: Rec) => x.kind === 'cash')
    expect(cash?.amount).toBeGreaterThan(0)
  })

  it('線索的記憶不替主角編家人；路口的請託只在街上跳', () => {
    expect(JSON.stringify(C.lead)).not.toMatch(/你家人|你的家人/)
    expect(eventOf('ev_st_rel_favor').triggers).toEqual(['enter_block'])
  })
})

describe('不變式 5169：線索指的委託接下了、做完了，或系列收掉了，線索不算過期', () => {
  const FLAG = (key: string): Rec => ({ op: 'flag', key, value: true })
  /** 得知一條系列線索，時間走到它過期之後（不經過 time.passed：直接問 expireDrafts）。 */
  const late = (g: Game, lead: string, more: Rec[] = []): GameState => {
    const st = clone(g.state)
    g.k.changes.applyAll(st, [{ op: 'lead.know', id: lead, at: toMinutes(st.time) - 30 * 1440, from: 'event' }, ...more] as unknown as Change[])
    return st
  }
  const goneOf = (g: Game, st: GameState): string[] => expireDrafts(g.k, st).flatMap((d) => d.changes.filter((c) => c.op === 'lead.gone').map((c) => String((c as Rec).id)))

  it('還沒做的照舊過期；接下、做完、失敗、系列收掉的都不過期', () => {
    const g = formal()
    expect(goneOf(g, late(g, 'l_drone_nest'))).toEqual(['l_drone_nest'])
    expect(goneOf(g, late(g, 'l_clinic'))).toEqual(['l_clinic'])
    const job = late(g, 'l_drone_nest')
    job.ext.fixer = { ...(job.ext.fixer as Rec ?? {}), jobs: [{ id: 'series:iou:c_drone_nest', status: 'active' }] }
    expect(goneOf(g, job)).toEqual([])
    for (const [lead, member] of [['l_drone_nest', 'c_drone_nest'], ['l_chip_stall', 'c_chip_buyback'], ['l_stalker', 'c_erase_photos'], ['l_engineer', 'c_escort_engineer'], ['l_clinic', 'c_rescue_runaway'], ['l_original', 'c_rescue_original']] as const) {
      for (const status of ['done', 'failed']) expect([lead, status, goneOf(g, late(g, lead, [{ op: 'series.done', member, status }]))]).toEqual([lead, status, []])
    }
    expect(goneOf(g, late(g, 'l_real_owner', [FLAG('s:photocopy:visit_done')]))).toEqual([])
    // 別的成員做完不算
    expect(goneOf(g, late(g, 'l_drone_nest', [{ op: 'series.done', member: 'c_collect', status: 'done' }]))).toEqual(['l_drone_nest'])
  })

  it('一路過時間：不立「錯過了」的旗標、不寫過期的紀錄；備忘錄收進做完的那一頁', () => {
    const g = formal()
    put(g, [{ op: 'lead.know', id: 'l_drone_nest', at: toMinutes(g.state.time), from: 'event' }, { op: 'series.done', member: 'c_drone_nest', status: 'done' }, FLAG('s:iou:nest_done')])
    for (let i = 0; i < 7; i++) { passTime(g, 1440); for (let j = 0; j < 5 && eventView(g.k, g.state); j++) shut(g) }
    expect(readLeads(g.state).gone.l_drone_nest).toBeUndefined()
    expect(g.state.flags['s:iou:nest_lost']).toBeUndefined()
    expect(g.state.reports.some((r) => r.action === 'lead.expire' && JSON.stringify(r.timeline).includes('l_drone_nest'))).toBe(false)
    const log = leadLog(g.k, g.state)
    expect(log.done.map((x) => x.id)).toContain('l_drone_nest')
    expect(log.known.map((x) => x.id)).not.toContain('l_drone_nest')
  })
})

describe('不變式 5170：直播目標只挑這一件委託給得出來的', () => {
  it('要拿到某個連動的目標，這一件一定有一個階段給得出那個連動；抽得到的時候照樣會抽到', () => {
    const g = formal()
    const need = new Map(C.stream_goal!.filter((x) => x.check.event === 'link_held').map((x) => [x.id as string, x.check.key as string]))
    expect(need.size).toBe(9)
    const bad: string[] = []
    let held = 0
    let seen = 0
    for (const fixer of C.fixer!) {
      for (let day = 1; day <= 8; day++) {
        for (const o of offersFor(g.k, g.state, fixer as never, day)) {
          const def = o.commission as unknown as Rec
          const gives = new Set((def.stages as Rec[]).flatMap((s) => Object.values(s.faces as Record<string, Rec>).map((f) => f.gives)))
          for (const id of def.stream_goals ?? []) {
            seen++
            if (!need.has(id)) continue
            held++
            if (!gives.has(need.get(id))) bad.push(`${o.id} ${id}`)
          }
        }
      }
    }
    expect(bad).toEqual([])
    expect(seen).toBeGreaterThan(50)
    expect(held).toBeGreaterThan(0)
  })
})

describe('不變式 5171：委託的內海面說甲板與武器構裝哪裡買得到', () => {
  const nameOf = (kind: string, id: string): string => C[kind]!.find((x) => x.id === id)!.name as string
  const RUN = { stage: 1, step: 'face', links: [], route: [], def: { id: 'cm_x', main: 'net', links: {}, stages: [{ name: '一', faces: { net: {} } }] } }
  const DECK = { uid: 'D1', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', sink: 0, at: 0, parts: {} }
  const withPieces = (g: Game, pieces: Rec[]): GameState => {
    const st = clone(g.state)
    g.k.changes.applyAll(st, [{ op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces } }] as unknown as Change[])
    st.inventory = st.inventory.filter((s) => !C.construct!.some((c) => c.id === s.id) && !C.blueprint!.some((b) => b.id === s.id && b.deck))
    return st
  }
  const why = (g: Game, st: GameState): string | null => faceViews(g.k, RUN as never, false, st).find((f) => f.face === 'net')!.block

  it('有橋、沒有甲板：接上賣甲板的那間店；連橋都沒有的不叫他先去買甲板', () => {
    const g = formal()
    const shop = C.shop!.find((s) => (s.fixed_products ?? []).some((id: string) => C.blueprint!.find((b) => b.id === id)?.deck))!
    const st = withPieces(g, [])
    expect(why(g, st)).toBe(`隊上沒有人有甲板（你有橋），進不了內海：先備齊再來，或選別的面。甲板在${nameOf('district', shop.district)}${nameOf('block', shop.block)}的${shop.name}買得到。`)
    st.actors.pc!.ext.bridge = null
    expect(why(g, st)).not.toMatch(/買得到/)
  })

  it('甲板上沒有武器構裝：接上賣武器構裝的店', () => {
    const g = formal()
    expect(why(g, withPieces(g, [DECK]))).toMatch(/^隊上的甲板都沒有裝武器構裝與腳本.*或選別的面。武器構裝在.+買得到。$/)
  })
})
