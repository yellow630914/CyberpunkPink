// v0.1.7 F22：討債與勢力上門寫的是門口、走廊、貓眼，等玩家在自己的住處才跳（導演現有的延後）；一週都沒回家就在下一次週結前作廢。讀正式內容包。不變式 4922。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change } from '../../src'
import { Game, clone } from '../../src'
import { allFeatures } from '../../src/features'
import { readBills } from '../../src/features/bills'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { callEventBlock, chooseOption, directorPending, eventView } from '../../src/features/director'
import { readHome } from '../../src/features/home/model'
import { enterDraft } from '../../src/features/home'
import { arrive } from '../../src/features/world'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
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
/** 進門的事件：選最後一個沒鎖的（不離開要地的那種）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.filter((x) => !x.locked).at(-1)!.id))
}
function formal(seed = 11): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const sys = (g: Game, changes: Change[], kind: 'system' | 'event' = 'system'): void => { g.commit({ kind, action: `${kind}.test`, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } }) }


const MONDAY = (week: number): number => (7 * week) * 1440 + 6 * 60
const now = (g: Game): number => g.state.time.day * 1440 + g.state.time.hour * 60 + g.state.time.minute
const openId = (g: Game): string | null => eventView(g.k, g.state)?.event ?? null
const setHos = (g: Game, f: string, v: number): void => sys(g, [{ op: 'meter', kind: 'hostility', key: f, set: v }] as never, 'event')
/** 把開著的事件視窗收掉（不套結果）。 */
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; sys(g, [{ op: 'ext', key: 'director', value: rest }] as never, 'event') }
const rich = (g: Game): void => sys(g, [{ op: 'cred', delta: 50_000 }, { op: 'cash', delta: 5_000 }] as never)
/** 房租欠 n 週、沒有錢。 */
function broke(g: Game, home: number, bills: number): void {
  const h = readHome(g.state)
  h.bases[h.main!]!.arrears = home
  sys(g, [{ op: 'ext', key: 'home', value: h }, { op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: bills } }, { op: 'cred', delta: -g.state.money.cred }, { op: 'cash', delta: -g.state.money.cash }] as never)
}

const KINDS = ['debt', 'visit'] as const
const DOOR = /^hm_door_(collector|visit)/
/** 存檔裡的總分鐘從第 1 天起算（toMinutes）。 */
const stamp = (week: number): number => MONDAY(week) - 1440
const calm = (g: Game): void => { for (let i = 0; i < 20 && openId(g); i++) shut(g) }
const wait = (g: Game, minutes: number): string[] => {
  const came: string[] = []
  const to = now(g) + minutes
  for (;;) {
    for (let id = openId(g); id !== null; id = openId(g)) { came.push(id); shut(g) }
    if (now(g) >= to) return came.filter((id) => DOOR.test(id))
    sys(g, [{ op: 'time', minutes: Math.min(360, to - now(g)) }])
  }
}
const out = (g: Game): void => { sys(g, arrive(g.k, g.state, 'b_hive_atrium').changes); calm(g) }
const queue = (g: Game): Rec[] => (((g.state.ext.director as Rec | undefined)?.deferred ?? []) as Rec[]).filter((q) => DOOR.test(q.event))
/** 會來的樣子：討債＝房租欠兩週、沒錢；上門＝胭脂堂敵對 100、沒曝光（不會有人來搜）。 */
function ready(g: Game, kind: (typeof KINDS)[number]): void {
  if (kind === 'debt') broke(g, 2, 1)
  else { rich(g); setHos(g, 'rouge', 100) }
}
/** 人在街上跨過第一個會來的週一（上門要擲中，最多試六週）；回傳那是第幾週。 */
function mondayOut(g: Game, kind: (typeof KINDS)[number], from = 1): number {
  for (let w = from; w < from + 6; w++) {
    wait(g, MONDAY(w) - 60 - now(g))
    ready(g, kind)
    expect(wait(g, 90), `${kind} 第 ${w} 週人在街上`).toEqual([])
    if (queue(g).length > 0) return w
  }
  throw new Error('六週都沒有擲中')
}

describe('不變式 4922：F22：討債與勢力上門等玩家在自己的住處才跳', () => {
  it('週一在街上不跳，過了六小時也留著；回到家就跳，只跳一件；排著的時候看得懂', () => {
    for (const kind of KINDS) {
      const g = formal(); out(g)
      const w = mondayOut(g, kind)
      expect(wait(g, 2 * 1440), kind).toEqual([])
      const [q] = queue(g)
      expect(q).toMatchObject({ home: true, until: stamp(w + 1) })
      expect(directorPending(g.k, g.state).find((p) => p.ref === q!.event), kind).toMatchObject({ body: '回到自己的住處才會來。', due: stamp(w + 1), blocking: false })
      expect(callEventBlock(g.k, g.state, q!.event), kind).toBe('要先回到自己的住處。')
      sys(g, arrive(g.k, g.state, 'b_hive_tower4', 'F1').changes)
      const came = [openId(g)]
      expect(came[0], kind).toBe(q!.event)
      shut(g)
      if (kind === 'visit') g.commit(enterDraft(g.k, g.state)) // 欠租滿三週門鎖換了，站到門口就碰到，不必進門
      expect(wait(g, 600), kind).toEqual([])
      expect(queue(g)).toEqual([])
    }
  })

  it('週一在委託裡擲中勢力上門：照樣排著，委託結束回到住處才跳（討債不用：帳單等委託結束才結）', () => {
    const g = formal(); out(g)
    const inside = (changes: unknown[]): void => { g.commit({ kind: 'system', action: 'commission.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } } as never) }
    for (let w = 1; w < 7 && queue(g).length === 0; w++) {
      wait(g, MONDAY(w) - 60 - now(g)); ready(g, 'visit')
      sys(g, [{ op: 'ext', key: 'commission', value: { def: { id: 'c_test', name: '試', stages: [{ faces: {} }, { faces: {} }] }, stage: 1, step: 'face', trace: 0, net_peak: 0, aux: {}, alert: 0, peak: 0 } }] as never)
      expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('commission')
      const from = g.state.reports.at(-1)!.id
      inside([{ op: 'time', minutes: 90 }])
      expect(openId(g)).toBeNull()
      // 週報告寫了有人上門，就一定排著
      const fresh = g.state.reports.slice(g.state.reports.findIndex((r) => r.id === from) + 1)
      expect(queue(g).length > 0).toBe(JSON.stringify(fresh).includes('的人找上門來了'))
      inside([{ op: 'ext', key: 'commission', value: null }])
      calm(g)
    }
    expect(queue(g)).toHaveLength(1)
    const event = queue(g)[0]!.event
    sys(g, arrive(g.k, g.state, 'b_hive_tower4', 'F1').changes)
    expect(openId(g)).toBe(event)
  })

  it('整週沒回家：下一次週結前作廢，不累積；下週只來一件。週四才回家碰到的，下個週一照樣再來', () => {
    const g = formal(); out(g)
    const w = mondayOut(g, 'debt')
    expect(wait(g, MONDAY(w + 1) - 60 - now(g))).toEqual([])
    expect(queue(g)).toHaveLength(1)
    ready(g, 'debt')
    expect(wait(g, 90)).toEqual([])
    expect(queue(g)).toHaveLength(1)
    expect(queue(g)[0]!.from).toBeGreaterThanOrEqual(stamp(w + 1))
    wait(g, 3 * 1440)
    sys(g, arrive(g.k, g.state, 'b_hive_tower4', 'F1').changes)
    expect(wait(g, 600)).toHaveLength(1)
    wait(g, MONDAY(w + 2) - 60 - now(g))
    ready(g, 'debt')
    expect(wait(g, 600)).toHaveLength(1)
    // 沒有要再來的（錢付清了）：排過的不會賴著
    const v = formal(); out(v)
    const x = mondayOut(v, 'visit')
    setHos(v, 'rouge', 0)
    wait(v, MONDAY(x + 1) + 60 - now(v))
    expect(queue(v)).toEqual([])
  })

  it('沒有住處的人：不會排；排著之後沒了住處，下一次週結前作廢', () => {
    const none = (g: Game): void => sys(g, [{ op: 'ext', key: 'home', value: { ...readHome(g.state), bases: {}, main: null } }] as never)
    for (const kind of KINDS) {
      const g = formal(); out(g); ready(g, kind); none(g)
      wait(g, MONDAY(1) - 60 - now(g))
      expect(wait(g, 600), kind).toEqual([])
      expect(queue(g), kind).toEqual([])
      const h = formal(); out(h)
      const w = mondayOut(h, kind); none(h)
      expect(wait(h, MONDAY(w + 1) + 60 - now(h)), kind).toEqual([])
      expect(queue(h), kind).toEqual([])
    }
  })
})
