// v0.1.9 H7 小修一批（引擎與內容；讀正式內容包）：原因句子寫武器種類、節點、對象的中文名；調校的鑰匙在勢力手上時寫勢力名；
// 假身分買得到、掃橋與兩件事件用得上；裝在橋上的設計圖不說自己有授權鎖。不變式 5141～5144。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { BattleUnit, BattleView, Origin, Report } from '../../src'
import { Game, clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { needsBlocks, whenBlocks } from '../../src/features/abilities/conditions'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { licenseAnswer } from '../../src/features/cyberware/license'
import { chooseOption, eventView } from '../../src/features/director'
import { scanView } from '../../src/features/security'
import { stockOf } from '../../src/features/trade/model'
import { quote } from '../../src/features/trade'
import { bridgeView } from '../../src/features/tuning'

vi.setConfig({ testTimeout: 280_000 })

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
const FAKE = 'it_fake_id'
const held = (g: Game): number => g.state.inventory.filter((s) => s.id === FAKE).reduce((n, s) => n + s.qty, 0)
const give = (g: Game): void => { put(g, [{ op: 'item', id: FAKE, qty: 1 }]) }
const opt = (g: Game, id: string): Rec | undefined => eventView(g.k, g.state)?.options.find((o) => o.id === id) as Rec | undefined
const CODE = /[a-z]{3,}/

describe('不變式 5141：技能做不到的原因寫中文名，不寫代號', () => {
  it('正式包技能用到的武器種類、控制節點、對象標籤，句子裡沒有英文代號', () => {
    const g = formal()
    const view = { k: g.k, battle: { nodes: [], round: 1, units: {} } } as unknown as BattleView
    const u = { id: 'x', name: '甲', tags: [], weapons: [], statuses: [], uses: {}, ext: {}, quick: [], pools: {} } as unknown as BattleUnit
    expect(whenBlocks(view, u, { wield: ['rifle', 'sniper'] })).toEqual(['手上要拿著步槍或狙擊槍類的武器才能用。'])
    expect(whenBlocks(view, u, { wield: 'melee' })).toEqual(['手上要拿著近戰類的武器才能用。'])
    expect(whenBlocks(view, u, { node_taken: 'door' })).toEqual(['要先接管一個控制節點（防爆門）才能用。'])
    const whens: Rec[] = []
    const needs: Rec[] = []
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) return o.forEach(walk)
      if (typeof o !== 'object' || o === null) return
      const r = o as Rec
      for (const w of [r.when, r.if]) if (w && typeof w === 'object') whens.push(w)
      if (r.needs && typeof r.needs === 'object') needs.push(r.needs)
      Object.values(r).forEach(walk)
    }
    walk(C.ability)
    const said = [
      ...whens.flatMap((w) => [...(w.wield ? [{ wield: w.wield }] : []), ...(w.node_taken ? [{ node_taken: w.node_taken }] : []), ...(w.other_tag ? [{ other_tag: w.other_tag }] : [])]).flatMap((w) => whenBlocks(view, u, w as never)),
      ...needs.flatMap((n) => [...(n.tag ? [needsBlocks(view, u, { tag: n.tag } as never)] : []), ...(n.no_tag ? [needsBlocks(view, { ...u, tags: [n.no_tag].flat() } as never, { no_tag: n.no_tag } as never)] : [])]).flat(),
    ]
    expect(said.length).toBeGreaterThan(5)
    expect(said.filter((s) => CODE.test(s))).toEqual([])
  })
})

describe('不變式 5142：調校的鑰匙在誰手上寫名字', () => {
  it('勢力的 id 換成勢力的名字，人物的 id 換成人名；本來就是一句名字的照舊', () => {
    for (const [by, name] of [['hizakura', C.faction!.find((f) => f.id === 'hizakura')!.name], ['npc_xiaomai', C.npc!.find((n) => n.id === 'npc_xiaomai')!.name], ['奉公課', '奉公課']] as Array<[string, string]>) {
      const g = formal()
      const r = g.k.effects.resolve([{ kind: 'tuning', id: C.tuning![0]!.id, locked_by: by }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.errors).toEqual([])
      put(g, r.changes as never)
      const lock = bridgeView(g.k, g.state, g.state.pc!).slots.find((s) => s.lock)!.lock!
      expect([lock.by, lock.by_name, lock.text]).toEqual([by, name, `這個調校的鑰匙在${name}手上。`])
    }
  })
})

describe('不變式 5143：假身分買得到、用得上', () => {
  it('II 級（淺層）、有標籤與價錢；夜市每天都有', () => {
    expect(C.item!.find((i) => i.id === FAKE)).toMatchObject({ grade: 2, legal: 'banned', price: 2000, tags: ['fake_id'] })
    const g = formal()
    for (let d = 1; d <= 5; d++) {
      const st = { ...g.state, time: { ...g.state.time, day: d } } as never
      expect(stockOf(g.k, st, 's_oldport_night_market_f1').some((r) => r.item === FAKE), `第 ${d} 天`).toBe(true)
    }
    expect(quote(g.k, g.state, 's_oldport_night_market_f1', FAKE, 'buy').price).toBeGreaterThan(0)
  })

  it('掃橋（強度 2）：帶著它就多「用假身分」，過關，東西還在', () => {
    const gate = { point: 'transit_gate', name: '閘門掃描', strength: 2, faction: 'hizakura' }
    const scan = (g: Game): void => { put(g, [{ op: 'meter', kind: 'hostility', key: 'hizakura', delta: 30 }]); g.launch('scan', gate as never, { by: 'caller', ref: 'gate1', ext: {} } as Origin) }
    const bare = formal()
    scan(bare)
    expect(scanView(bare.k, bare.state)).not.toBeNull()
    expect(opt(bare, 'fake')).toBeUndefined()
    const g = formal()
    give(g)
    scan(g)
    expect(opt(g, 'fake')).toMatchObject({ locked: null })
    g.commit(chooseOption(g.k, g.state, 'fake'))
    expect(eventView(g.k, g.state)).toBeNull()
    expect(g.state.reports.some((r) => r.action === 'event.close' && r.outcome.result === 'fake' && String(r.outcome.summary).includes('你用假身分過了閘門掃描。'))).toBe(true)
    expect(held(g)).toBe(1)
  })

  it('事件「進站掃橋」：沒有它時不列「用假身分重刷」；有它就選得下去，成功直接過、失敗進掃橋', () => {
    const id = 'ev_st_transit_gate_scan'
    const bare = formal()
    bare.launch('event', { event: id } as never)
    expect(eventView(bare.k, bare.state)!.event).toBe(id)
    expect(opt(bare, 'o4')).toBeUndefined()
    const ends = new Set<string>()
    for (let seed = 1; seed <= 12 && ends.size < 2; seed++) {
      const g = formal(seed)
      give(g)
      g.launch('event', { event: id } as never)
      expect(opt(g, 'o4')?.locked).toBeNull()
      g.commit(chooseOption(g.k, g.state, 'o4'))
      const last = [...g.state.reports].reverse().find((r) => r.action?.startsWith('event.') && JSON.stringify(r).includes(id))!
      ends.add(['success', 'critical'].includes(last.outcome.result as string) ? 'ok' : 'scan')
      expect(held(g)).toBe(1)
    }
    expect([...ends].sort()).toEqual(['ok', 'scan'])
  })

  it('事件「會員掃描卡住了」：帶著它在樂園一樓才會遇到，選得下去也收得掉', () => {
    const e = C.event!.find((x) => x.id === 'si_eden_scan')!
    const g = formal()
    const holds = (): boolean => g.k.conditions.test(e.requires as never, effectCtx(g.k, g.state, { source: 'builtin' }) as never)
    expect(holds()).toBe(false)
    give(g)
    expect(holds()).toBe(true)
    g.launch('event', { event: 'si_eden_scan' } as never)
    expect(eventView(g.k, g.state)!.event).toBe('si_eden_scan')
    expect(eventView(g.k, g.state)!.options.every((o) => o.locked === null)).toBe(true)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(eventView(g.k, g.state)?.event).not.toBe('si_eden_scan')
  })
})

describe('不變式 5144：說自己有授權鎖的設計圖，裝上去真的會掛', () => {
  it('全包的設計圖：說明提到授權鎖的都掛得上；槍的介紹不說有授權鎖', () => {
    const g = formal()
    const says = C.blueprint!.filter((b) => String(b.desc ?? '').includes('授權鎖'))
    expect(says.length).toBeGreaterThan(0)
    expect(says.filter((b) => !licenseAnswer(g.k, g.state, b.id)?.lock).map((b) => b.id)).toEqual([])
    expect(C.lore_entry!.find((l) => l.id === 'lore_life_007')!.content).not.toContain('制式以上有授權鎖')
  })
})
