// v0.1.7 F16（dev/work/fix-v017-waves.md；Q7 第二組）：讀正式內容包。不變式 4870、4875～4878。
// 一：任務點寫了要地的樓層，那一層從入口走得到，站上去就列得出「在這裡做的事」（沒有標記的層也一樣）。
// 二：流竄 AI 的夢與「半夜叫你登入」只在真的剛睡醒時抽。三：零傷害的敵方招式每回合一次。四：蕾諾拉有出沒，開頭當面接得到。五：帶他走當場開線。
// 六：選項有條件時，正文不預告它。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Condition, Effect } from '../../src'
import { Game, clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { nearbyPeople, whereNow } from '../../src/features/npcs'
import { questEntry, readStore, storeChange } from '../../src/features/quest/model'
import { breathDraft, sleepDraft } from '../../src/features/rest'
import { readRun as siteRun } from '../../src/features/sites'
import { arrive } from '../../src/features/world'
import { doorReason } from '../../src/features/world/room'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const get = (kind: string, id: string): Rec => C[kind]!.find((x) => x.id === id)!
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
function force(g: Game, quest: string, flags: string[]): void {
  const store = readStore(g.state)
  store.active[quest] = { since: 0, via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  sys(g, [storeChange(store), ...flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true }))])
}
const met = (g: Game, c: Condition): boolean => g.k.conditions.test(c, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

const FLOORED = C.quest!.flatMap((q) => (q.nodes as Rec[]).filter((n) => n.at?.where === 'site' && n.at.floor).map((n) => ({ q: q.id as string, n })))

describe('不變式 4875：F16：任務點寫了要地的樓層', () => {
  it('那一層從入口沿著樓梯走得到', () => {
    expect(FLOORED.length).toBeGreaterThan(30)
    for (const { q, n } of FLOORED) {
      const site = get('site', n.at.site)
      const map = get('special_map', site.map ?? `map_${site.id}`)
      const want = site.floors[n.at.floor - 1]
      expect(want, `${q} ${n.id}`).toBeTruthy()
      // 從第一張圖的入口（E）起步，牆以外的格子都能走；樓梯接到寫好的那張圖
      const sheets = new Map<string, Rec>((map.sheets as Rec[]).map((s) => [s.id as string, s]))
      const seen = new Set<string>()
      const queue: Array<[string, number, number]> = []
      const push = (s: string, x: number, y: number): void => {
        const c = sheets.get(s)?.layout[y]?.[x]
        if (c === undefined || c === '#' || c === ' ' || seen.has(`${s}|${x}|${y}`)) return
        seen.add(`${s}|${x}|${y}`)
        queue.push([s, x, y])
      }
      const first = map.sheets[0] as Rec
      ;(first.layout as string[]).forEach((row, y) => [...row].forEach((c, x) => { if (c === 'E') push(first.id, x, y) }))
      expect(queue.length, `${map.id} 的入口`).toBeGreaterThan(0)
      while (queue.length > 0) {
        const [s, x, y] = queue.shift()!
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) push(s, x + dx, y + dy)
        for (const l of (sheets.get(s)!.links ?? []) as Rec[]) {
          if (!(l.at as number[][]).some(([a, b]) => a === x && b === y)) continue
          const to = sheets.get(l.to)!
          const back = ((to.links ?? []) as Rec[]).filter((b) => b.to === s).flatMap((b) => b.at as number[][])
          for (const [a, b] of back.length > 0 ? back : []) push(l.to, a!, b!)
        }
      }
      expect([...seen].some((c) => c.startsWith(`${want.sheet ?? want.id}|`)), `${q} ${n.id}：${site.id} ${want.id}`).toBe(true)
    }
  })

  it('站在那一層就列得出來（只差旗標的任務點全部試；九號塔的 2F、3F 沒有標記也一樣）', () => {
    const raw = formal().save()
    const g = newFormal()
    const tried: string[] = []
    const missing: string[] = []
    for (const { q, n } of FLOORED) {
      const req = (n.requires ?? {}) as Rec
      if (Object.keys(req).some((k) => k !== 'flags' && k !== 'flags_any')) continue
      expect(g.load(raw)).toBeNull()
      force(g, q, [...(req.flags ?? []), ...(req.flags_any ?? []).slice(0, 1)])
      g.launch('site', { site: n.at.site, floor: get('site', n.at.site).floors[n.at.floor - 1].id })
      clearEvents(g)
      // 有固定入口的要地（水下殘骸）一律落在入口那一層：再換到要的那一層
      const want = get('site', n.at.site).floors[n.at.floor - 1].id as string
      if (siteRun(g.state)?.floor !== want) {
        g.launch('site', { site: n.at.site, floor: want })
        clearEvents(g)
      }
      expect(siteRun(g.state)?.floor, `${q} ${n.id}`).toBe(want)
      expect(siteRun(g.state)?.id, `${q} ${n.id}`).toBe(n.at.site)
      tried.push(`${q} ${n.id}`)
      if (!g.gridView()!.here.uses.some((u) => u.id === `quest.open:${q}:${n.id}`)) missing.push(`${q} ${n.id}`)
    }
    expect(tried).toEqual(expect.arrayContaining(['oth_tower9 3', 'oth_tower9 4']))
    expect(missing).toEqual([])
  })
})

describe('不變式 4870：F16：流竄 AI 的夢', () => {
  const DREAMS = C.event!.filter((e) => /^wa_.*_dream$/.test(e.id) || e.id === 'wa_kiss_onset_night')
  const slept = (e: Rec): Condition[] => (e.requires as Rec[]).filter((c) => c.kind === 'slept_within') as never

  it('四十幾件都有「剛睡醒」；坐著喘口氣不成立，睡一覺之後成立，再坐一小時又不成立', () => {
    expect(DREAMS.length).toBeGreaterThan(40)
    for (const e of DREAMS) expect(slept(e), e.id).toHaveLength(1)
    const g = formal()
    const all = (): boolean[] => DREAMS.map((e) => met(g, slept(e)[0]!))
    g.commit(breathDraft(g.k, g.state))
    expect(new Set(all())).toEqual(new Set([false]))
    g.commit(sleepDraft(g.k, g.state, { spot: 'wild' }))
    expect(new Set(all())).toEqual(new Set([true]))
    clearEvents(g)
    g.commit(breathDraft(g.k, g.state))
    expect(new Set(all())).toEqual(new Set([false]))
  })
})

describe('不變式 4876：F16：零傷害的敵方招式不能一回合連放', () => {
  it('只給自己人加成、只標記、只拿掩體的主動招式，每回合一次或一場有限（低血大招 unlock: low 每場一次）', () => {
    const HARMLESS = new Set(['buff', 'status', 'cover'])
    const free: string[] = []
    for (const a of C.ability!) {
      if (a.enemy !== true || a.kind !== 'active') continue
      const ops = [a.meat, a.net].flatMap((side: Rec | undefined) => (side?.do ?? []) as Rec[])
      if (ops.length === 0 || !ops.every((o) => HARMLESS.has(o.op))) continue
      const uses = [a.use, a.use?.net, a.use?.meat].filter(Boolean) as Rec[]
      if (!uses.some((u) => u.per_turn || u.per_fight || u.cooldown || u.per_battle) && a.ai?.unlock !== 'low') free.push(a.id)
    }
    expect(free).toEqual([])
    expect(C.ability!.filter((a) => /全員注意/.test(a.name)).map((a) => a.use.per_turn)).not.toContain(undefined)
  })
})

describe('不變式 4877：F16：蕾諾拉找得到、病房的老人帶得走', () => {
  it('開頭的時段（19～3 點）她在夜鶯核心機房，門開著，附近的人列得到她；白天不在', () => {
    const g = formal()
    const st = clone(g.state)
    const at = (hour: number) => { st.time = { ...st.time, day: 3, hour, minute: 30 }; return whereNow(g.k, st, 'npc_lenora') }
    for (const h of [19, 21, 23, 0, 2]) {
      expect(at(h), `${h} 點`).toMatchObject({ block: 'b_crown_service', facility: 'F8' })
      expect(doorReason(g.k, st, 'b_crown_service', 'F8', get('block', 'b_crown_service').facilities.F8), `${h} 點`).toBeNull()
      g.k.changes.applyAll(st, arrive(g.k, st, 'b_crown_service', 'F8').changes)
      st.time = { ...st.time, day: 3, hour: h, minute: 30 }
      const near = nearbyPeople(g.k, st)
      expect([...near.near, ...near.folded].map((x) => x.id), `${h} 點`).toContain('npc_lenora')
    }
    expect(at(10)).toBeNull()
  })

  it('選「帶他走」成功：當場開「休養病房」，第一步在同一層做得了', () => {
    const g = formal()
    g.launch('site', { site: 'st_sanatorium', floor: 'b1' })
    clearEvents(g)
    const done = readStore(g.state)
    delete done.active.oth_ward
    sys(g, [storeChange(done)], 'event')
    const o = get('event', 'si_nectar_ward').options.find((x: Rec) => x.text === '帶他走')
    const r = g.k.effects.resolve(o.outcomes.success as Effect[], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    sys(g, r.changes, 'event')
    expect(readStore(g.state).active.oth_ward).toBeTruthy()
    expect(g.gridView()!.here.uses.map((u) => u.id)).toContain('quest.open:oth_ward:1')
  })
})

describe('不變式 4878：F16：看不到的選項正文不預告', () => {
  it('檢查哨、稽核、金章女僕：條件不到的那一條只在條件到了才看得到，正文沒有提它', () => {
    const text = (q: string, n: string): string => (questEntry(probe.k, q)!.nodes as unknown as Rec[]).find((x) => x.id === n)!.text as string
    const probe = newFormal()
    expect(text('oth_dolly', '2')).not.toMatch(/名字|四個辦法/)
    expect(text('fx_lian', '3')).not.toMatch(/佐伯遙/)
    for (const n of ['5a', '5b', '5c']) expect(text('fx_chihaya', n)).not.toMatch(/人情/)
  })

  it('跟阿蓮借錢：結果說了八週', () => {
    const lend = (get('quest', 'fx_lian').nodes as Rec[]).find((n) => n.id === '2')!.options[0]
    expect(lend.success.text).toMatch(/八週/)
    expect(lend.success.text).not.toMatch(/fx_lian/)
  })
})
