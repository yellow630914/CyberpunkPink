// 長局六件的引擎部分（dev/work/fix-v014.md L1；dev/work/long6-triage.md 第 3～6 件）。
// 第 5 件的回報驗證在 tests/shell/fix-v014-L1-exchange.test.ts。正式的內容包、全部的功能。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, GameState, Report, ReportDraft } from '../../src'
import { clone, effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseOption, eventView } from '../../src/features/director'
import { readDive } from '../../src/features/dive'
import { enterDraft, insideOf, readHome, rentDraft } from '../../src/features/home'
import { logout } from '../../src/features/netrun'
import { closeDraft } from '../../src/features/netrun/close'
import { readRun } from '../../src/features/netrun/model'
import { importanceOf, memoriesOf } from '../../src/features/npcs'
import { sceneAct, sceneNext, sceneRawOf } from '../../src/features/scene'
import { taxi, taxiArrival, taxiBlock, taxiQuote } from '../../src/features/transit'
import { drive, driveArrival } from '../../src/features/vehicles'
import { arrive } from '../../src/features/world'
import { arrivalState } from '../../src/shell/arrival'
import { HERE_HOME_ROW } from '../../src/shell/ai/promptData'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
const C = clone((JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content)
const TO = 'b_hive_atrium'
// 平常的事件不插進來；只留測試自己的一件（選了就被帶到天井市場）
C.event = [...C.event!.map((e) => ({ ...e, requires: { kind: 'flag', key: 'l1_never' } })), { id: 'ev_l1', scope: 'street', triggers: ['enter_block'], where: { district: 'l1_never' }, text: '有人敲門。', options: [
  { id: 'go', text: '跟他走。', outcomes: { any: [{ kind: 'move', block: TO }] } },
  { id: 'stay', text: '不開門。', outcomes: { any: [] } },
] }]
const boot = () => {
  const g = makeGame({ scenario: 'specialist', actors: [makeActor({ id: 'npc_nana', name: '奈奈', role: 'npc' })], features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never }).game
  g.state.money = { cred: 5000, cash: 5000 }
  return g
}
type G = ReturnType<typeof boot>
const sys = (changes: Change[], action = 'test.setup'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '一件事。' } }) as ReportDraft
const lines = (rs: Report[]): string[] => rs.map((r) => `${r.action} ${r.outcome.summary}`)
const here = (g: G, s: GameState = g.state): string[] => g.k.prompts.data.get('here')!.rows(s, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' } as never)

describe('L7-⑯：在家開車、叫車、被事件帶走，離開住處併進那一份', () => {
  /** 站在家裡，有車、認得一站。 */
  const atHome = (): G => {
    const g = boot()
    const res = g.k.content.list<{ id: string; block: string; facility: string; start?: boolean }>('residence').find((r) => r.start)!
    g.commit(arrive(g.k, g.state, res.block, res.facility))
    if (!readHome(g.state).bases[res.id]) g.commit(rentDraft(g.k, g.state, res.id))
    const b = Object.values(readHome(g.state).bases)[0]!
    if (!insideOf(g.state)) g.commit(enterDraft(g.k, g.state, b.id))
    g.state.ext.vehicles = { seq: 1, active: 'v1', owned: [{ uid: 'v1', id: g.k.content.list<{ id: string; class: string }>('vehicle').find((v) => v.class === 'motorcycle')!.id, since: 0, cargo: [], mods: [] }] }
    expect(here(g)).toContain(HERE_HOME_ROW)
    return g
  }
  const home = (g: G): string => g.k.content.get<{ id: string; name: string }>('residence', readHome(g.state).bases[insideOf(g.state)!.base]!.residence)!.name

  it('開車：先寫離開住處、再寫開車、最後抵達，沒有另外一份 home.left；路上就不在屋裡', () => {
    const g = atHome()
    const name = home(g)
    const map = insideOf(g.state)!.map
    const block = g.state.location.block
    const ds = drive(g.k, g.state, TO)
    // 抵達的請求照「到了之後」寫，不帶「在家裡」（出發那一份還沒提交時也一樣）
    expect(here(g, arrivalState(g.k, g.state, ds[1]!)!)).not.toContain(HERE_HOME_ROW)
    const first = g.commit(ds[0]!)
    expect(lines(first)[0]).toMatch(new RegExp(`^vehicle\\.drive 你離開了${name}。你[開騎]著.+往天井市場。$`))
    expect(insideOf(g.state)).toBeNull()
    expect(g.state.maps.instances[map]).toBeUndefined()
    expect(g.state.location.block).toBe(block)
    expect(here(g)).not.toContain(HERE_HOME_ROW)
    const second = g.commit(driveArrival(g.k, g.state, TO))
    expect(lines(second)[0]).toBe('vehicle.drive 你到了天井市場。')
    expect([...first, ...second].map((r) => r.action)).not.toContain('home.left')
    expect(g.state.location.block).toBe(TO)
  })

  it('計程車：同樣的順序；兩份照出發前算好的提交也一樣', () => {
    const g = atHome()
    const name = home(g)
    const stations = g.k.content.list<{ id: string; facilities?: Rec }>('block').flatMap((b) => Object.keys(b.facilities ?? {}).map((f) => `${b.id}:${f}`))
    g.state.ext.transit = { ...(g.state.ext.transit as Rec ?? {}), visited: stations }
    const to = stations.find((s) => { try { return taxiBlock(g.k, g.state, s) === null && !s.startsWith(`${g.state.location.block}:`) } catch { return false } })!
    expect(to).toBeTruthy()
    const station = taxiQuote(g.k, g.state, to)!.station.name
    expect(here(g, arrivalState(g.k, g.state, taxiArrival(g.k, g.state, to))!)).not.toContain(HERE_HOME_ROW)
    const rs = taxi(g.k, g.state, to).flatMap((d) => g.commit(d))
    expect(rs.map((r) => r.action)).not.toContain('home.left')
    const mine = lines(rs.filter((r) => r.action === 'transit.taxi'))
    expect(mine[0]).toMatch(new RegExp(`^transit\\.taxi 你離開了${name}。你叫了一輛浮空計程車往${station}站`))
    expect(mine[1]).not.toContain('離開了')
    expect(insideOf(g.state)).toBeNull()
  })

  it('不在家時開車：不多那一句', () => {
    const g = atHome()
    g.commit(drive(g.k, g.state, TO)[0]!)
    g.commit(driveArrival(g.k, g.state, TO))
    const back = g.k.content.list<{ id: string }>('block').map((b) => b.id).find((b) => { try { return drive(g.k, g.state, b).length > 0 } catch { return false } })!
    expect(g.commit(drive(g.k, g.state, back)[0]!)[0]!.outcome.summary).toMatch(/^你[開騎]著/)
  })

  it('事件把人帶走：同一次提交沒有另外一份 home.left，家關掉；選了留下就還在屋裡', () => {
    for (const pick of ['go', 'stay']) {
      const g = atHome()
      g.launch('event', { event: 'ev_l1' } as never, { by: 'test' })
      expect(eventView(g.k, g.state)!.options.map((o) => o.id)).toEqual(['go', 'stay'])
      const d = chooseOption(g.k, g.state, pick)
      if (pick === 'go') expect(here(g, arrivalState(g.k, g.state, d)!)).not.toContain(HERE_HOME_ROW)
      const rs = g.commit(d)
      expect(rs.map((r) => r.action), pick).not.toContain('home.left')
      expect(insideOf(g.state) === null, pick).toBe(pick === 'go')
      if (pick === 'go') expect(g.state.location.block).toBe(TO)
    }
  })

  it('從家裡潛入、走進網內的街區：身體還在家，家不關', () => {
    const g = atHome()
    g.commit(sys([{ op: 'ext', key: 'dive', value: { since: 0, body: { location: clone(g.state.location), map: clone(g.state.maps.at!) }, access: { type: 'home', safe: 1, name: '接入艙' }, deck: 'own' } }]))
    const move = g.k.effects.resolve([{ kind: 'move', block: 'b_reef_whalefall', net: true }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(move.errors).toEqual([])
    g.commit(sys(move.changes, 'dive.go'))
    expect(g.state.location.block).toBe('b_reef_whalefall')
    expect(insideOf(g.state)).not.toBeNull()
    expect(here(g)).not.toContain(HERE_HOME_ROW)
  })
})

describe('L5-⑮：拔線只離開子網的時候不寫「登出」', () => {
  const run = (dive: boolean): G => {
    const g = boot()
    g.commit(sys(g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental' }], effectCtx(g.k, g.state, { source: 'builtin' })).changes))
    g.launch('netrun', { region: 'subnet', grade: 1, seed: 3, layers: ['a', 'b'], faction: 'none', encounter: [] } as never, { by: 'test' })
    if (dive) g.state.ext.dive = { since: 0, body: { location: clone(g.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' }
    expect(readRun(g.state)).not.toBeNull()
    return g
  }
  it('手動：潛入中寫回到內海、人還在潛入；不在潛入照舊寫登出', () => {
    const g = run(true)
    expect(g.commit(logout(g.k, g.state))[0]!.outcome.summary).toMatch(/^你離開了子網，回到內海：東西都帶走了。/)
    expect(readRun(g.state)).toBeNull()
    expect(readDive(g.state)).not.toBeNull()
    const a = run(false)
    expect(a.commit(logout(a.k, a.state))[0]!.outcome.summary).toMatch(/^你登出了：東西都帶走了。/)
  })
  it('事件拔線：事件那一份寫「拔線離開子網」，接著的收尾寫回到內海', () => {
    for (const dive of [true, false]) {
      const g = run(dive)
      const res = g.k.effects.resolve([{ kind: 'net_logout' }], effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(res.lines).toEqual([dive ? '拔線離開子網' : '拔線登出'])
      const rs = g.commit({ ...sys(res.changes, 'event.close'), kind: 'event' })
      const end = rs.find((r) => r.action === 'netrun.logout')!
      expect(end.outcome.summary.startsWith(dive ? '你離開了子網，回到內海' : '你登出了')).toBe(true)
    }
  })
  it('委託的內海段撤退：寫這一段撤退、回到進去之前', () => {
    for (const dive of [true, false]) {
      const g = run(dive)
      const d = closeDraft(g.k, g.state, { ...readRun(g.state)!, kind: 'face.net' }, 'retreat', 'netrun.logout')
      expect(d.outcome.summary.startsWith(`${dive ? '你們離開了子網' : '你們登出了'}：委託的這一段撤退，回到進去之前。`)).toBe(true)
    }
  })
  it('迷宮館：開頭照館方自己的那一句，不管在不在潛入裡', () => {
    const g = run(true)
    g.k.hooks.on('netrun.close' as never, 'l1_maze', (() => ({ changes: [], lines: ['你被送回了館方的回復室。'], head: '你拔線退出了比賽。' })) as never)
    expect(g.commit(logout(g.k, g.state))[0]!.outcome.summary).toBe('你拔線退出了比賽。你被送回了館方的回復室。')
  })
})

describe('L4-①：成人場景只在收尾記一筆共同記憶', () => {
  const scene = (): G => {
    const g = boot()
    g.commit(sys([{ op: 'npcs.meet', npc: 'npc_nana', time: { day: 1, hour: 8, minute: 0 } } as never]))
    g.launch('scene', { with: ['npc_nana'], nature: 'mutual' } as never, { by: 'core' })
    return g
  }
  it('開場、玩家的每一步、對方的每一步都不記；停下時記一筆，寫的是收尾', () => {
    const g = scene()
    const n = memoriesOf(g.state).length
    g.commit(sceneAct(g.k, g.state, { kind: 'talk', text: '你好' } as never))
    if (sceneRawOf(g.state)!.turn === g.state.pc) g.commit(sceneAct(g.k, g.state, { kind: 'end_turn' } as never))
    for (let i = 0; i < 20 && sceneRawOf(g.state) && sceneRawOf(g.state)!.turn !== g.state.pc; i++) g.commit(sceneNext(g.k, g.state))
    expect(sceneRawOf(g.state)).toBeTruthy()
    expect(memoriesOf(g.state).length).toBe(n)
    expect(memoriesOf(g.state).filter((m) => m.who.includes('npc_nana'))).toEqual([])
    const end = g.commit(sceneAct(g.k, g.state, { kind: 'stop' } as never))[0]!
    expect(end.action).toBe('scene.end')
    const mine = memoriesOf(g.state).filter((m) => m.who.includes('npc_nana'))
    expect(mine).toHaveLength(1)
    expect(mine[0]!.text).toBe(end.outcome.summary)
  })
  it('中間步驟真的改變關係階段：照記（2）；只動一點不記', () => {
    const g = scene()
    const d = (action: string, delta: number): ReportDraft => ({ ...sys([{ op: 'meter', kind: 'affinity', key: 'npc_nana', delta }], action), kind: 'social' })
    for (const a of ['scene.start', 'scene.act', 'scene.next']) {
      expect(importanceOf(g.k, g.state, d(a, 1), ['npc_nana']), a).toBe(0)
      expect(importanceOf(g.k, g.state, d(a, 60), ['npc_nana']), a).toBe(2)
    }
    expect(importanceOf(g.k, g.state, d('scene.end', 1), ['npc_nana'])).toBe(1)
  })
})
