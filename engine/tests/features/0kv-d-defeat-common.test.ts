// 驗收測試：dev/work/0kv-D.md。戰敗事件「共通的結果」續補：整件都套的五件、hostility_floor 真效果（含 days）、blacklace clinic 的 cred −1300。
// 規格：DEFEAT_EVENTS 各件的「共通的結果」。讀正式包；資料要重建才會綠。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { effectCtx, meterOf } from '../../src'
import { floorOf, securityFeature } from '../../src/features/security'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(process.env.CPP_0MA_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ev = (id: string): Rec => FORMAL.content.defeat_event!.find((e) => e.id === id)!
const opts = (e: Rec): Rec[] => e.versions.default.stages.flatMap((s: Rec) => s.options)
const lists = (o: Rec): Rec[][] => Object.values(o.outcomes) as Rec[][]
const effects = (e: Rec, id: string, k: string): Rec[] => opts(e).find((o) => o.id === id)!.outcomes[k]
const flag = (key: string) => ({ kind: 'flag', key, value: true })

describe('0kv-D：共通的結果續補', () => {
  it('lab 兩件：非取消的選項每格都帶 record_leak:nectar；steal、run 不帶', () => {
    for (const [id, cancel] of [['df_lab_sanatorium', 'steal'], ['df_lab_field', 'run']] as const) {
      for (const o of opts(ev(id))) {
        for (const l of lists(o)) {
          if (o.id === cancel) expect(l).not.toContainEqual(flag('record_leak:nectar'))
          else expect(l).toContainEqual(flag('record_leak:nectar'))
        }
      }
    }
  })

  it('df_quarantine_field：除了 slip，每格帶抑制劑療程 3 天與 3 天的敵對值下限；沒有舊的旗標', () => {
    for (const o of opts(ev('df_quarantine_field'))) {
      for (const l of lists(o)) {
        if (o.id === 'slip') { expect(l).not.toContainEqual({ kind: 'condition', id: 'cd_suppressant', days: 3 }); continue }
        expect(l).toContainEqual({ kind: 'condition', id: 'cd_suppressant', days: 3 })
        expect(l).toContainEqual({ kind: 'hostility_floor', key: 'suppress', amount: 10, days: 3 })
      }
    }
  })

  it('imprint 與 deep：第一段沒有自己寫沉溺的選項每格 sink +5，第二段不再加（0ma，C4-065）', () => {
    for (const id of ['df_polluted_imprint', 'df_polluted_deep']) {
      for (const o of ev(id).versions.default.stages[1].options as Rec[]) expect(lists(o).flat()).not.toContainEqual({ kind: 'sink', amount: 5 })
      for (const o of ev(id).versions.default.stages[0].options.filter((x: Rec) => x.need?.kind !== 'roster_has') as Rec[]) {
        if (lists(o).flat().some((x) => x.kind === 'sink' && x.amount !== 5)) continue
        for (const l of lists(o)) expect(l).toContainEqual({ kind: 'sink', amount: 5 })
      }
    }
  })

  it('整包沒有 hostility_floor 旗標；每筆 hostility_floor 效果都有 days，且同組的狀態一樣長', () => {
    const all: Rec[][] = []
    const walk = (n: any): void => {
      if (Array.isArray(n)) { if (n.some((x) => x && x.kind === 'hostility_floor')) all.push(n); n.forEach(walk) } else if (n && typeof n === 'object') Object.values(n).forEach(walk)
    }
    for (const e of FORMAL.content.defeat_event!) walk(e)
    expect(JSON.stringify(FORMAL.content.defeat_event)).not.toMatch(/hostility_floor:/)
    expect(all.length).toBeGreaterThan(5)
    for (const l of all) {
      const f = l.find((x) => x.kind === 'hostility_floor')!
      const c = l.find((x) => x.kind === 'condition' && ['cd_bridge_locked', 'cd_suppressant'].includes(x.id))
      // 0ma（C4-063）：隔離所「付錢，走」的療程天數在第一段判，這一格只剩下限（7 天）
      expect(f.days).toBe(c ? c.days : 7)
    }
  })

  it('hostility_floor 效果真的生效：正式包裡那一筆（suppress 10 天數 3）把下限推到 10，滿 3 天解除', () => {
    const factions = [{ id: 'suppress', name: '抑制隊', short: '抑制', class: 'public' }, { id: 'netvigil', name: '貞網局', short: '貞網', class: 'public' }]
    const pack: ContentPack = { id: 'kvd', content: { faction: factions, district: [{ id: 'test', name: '測試區' }] } as unknown as ContentPack['content'] }
    const districts: Feature = { id: 'kvd_districts', install: (k) => k.content.defineKind({ kind: 'district', owner: 'test', validate: () => [] }) }
    const g = makeGame({ features: [districts, securityFeature], content: [pack], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } } }).game
    const fx = effects(ev('df_quarantine_field'), 'again', 'any').find((x) => x.kind === 'hostility_floor')!
    const r = g.k.effects.resolve([fx], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    g.commit({ kind: 'event', action: 'test.give', location: { district: 'test' }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
    expect(floorOf(g.k, g.state, 'suppress')).toBe(10)
    expect(meterOf(g.k, g.state, 'hostility', 'suppress')).toBe(10)
  })

  it('df_polluted_blacklace：clinic 成敗兩格都先扣 cred 1300', () => {
    const clinic = opts(ev('df_polluted_blacklace')).find((o) => o.id === 'clinic')!
    for (const l of lists(clinic)) expect(l[0]).toEqual({ kind: 'cred', amount: -1300 })
  })
})
