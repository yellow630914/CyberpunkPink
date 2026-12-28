// 工單 0lg：寫好的委託的連動逐一填效果（使用者 2026-12-19「請你讀寫好的委託，逐一回去填數字」）。
// 出處：tools/import/commission_link_effects.json（每一筆寫了委託、連動、效果、文件出處與理由）、tools/import/commission_link_effects.py；
//       正式包 engine/packs/base/pack.json（讀的是重建之後的包）。重建正式包之後才會過。
// 新不變式（4335～4338）：見 dev/work/0lg.md。
//   0lg-1 表上每一筆：連動在委託的 links 裡、種類沒變、正式包的 effect 就是表上那份；只用引擎認得的鍵，stage 在給它的階段之後，那一段開著鍵作用的面。
//   0lg-2 寫好的委託的每個代勞、減壓連動（輿論結果連動 op_* 與只走輿論開場 from_links 的減壓除外）都有 stage 以外的效果；代勞都有。
//   0lg-3 引擎的 effectsFor：拿到連動之後，作用的那一段 fx.from 有它、別的段沒有（效果真的算進去了）。
//   0lg-4 實跑：代勞（cp_cheng_c_coldstore 第 2 段）、減壓遭遇少一個（第 3 段）、警戒 −10（fc_nora_c_contract 第 4 段）、押金 fx_lian_c_1a 的門禁密碼（controls）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseBranch, chooseFace, commissionView, effectsFor, readRun } from '../../src/features/commission'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 300_000 })

const read = (rel: string): any => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'))
const FORMAL = read('../../packs/base/pack.json') as { content: Record<string, Rec[]> }
const TABLE = read('../../../tools/import/commission_link_effects.json') as { effects: Array<{ commission: string; link: string; effect: Rec; doc: string; reason: string }> }
const COMMISSIONS = new Map(FORMAL.content.commission!.map((c) => [c.id as string, c]))
const WRITTEN = [...COMMISSIONS.values()].filter((c) => Object.keys(c.links ?? {}).length > 0)
const KEYS = ['stage', 'encounter_half', 'foes_minus', 'skip_explore', 'alert_frozen', 'alert_start', 'trace_start', 'controls', 'trace_half', 'lace_down', 'gate_open', 'near_core']
/** 只有現實面用的鍵、只有內海面用的鍵；其餘兩面都用 */
const MEAT_ONLY = ['alert_start', 'alert_frozen', 'controls']
const NET_ONLY = ['trace_start', 'trace_half', 'gate_open', 'lace_down', 'near_core']

const giversOf = (c: Rec, id: string): number[] =>
  (c.stages as Rec[]).flatMap((s, i) => Object.values(s.faces as Rec).some((f: Rec) => f.gives === id) ? [i + 1] : [])
const fromLinks = (c: Rec): Set<string> => new Set(((c.opinion_setup?.from_links ?? []) as Rec[]).map((r) => r.link as string))
const nonStage = (ef: Rec | undefined): string[] => Object.keys(ef ?? {}).filter((k) => k !== 'stage')

describe('0lg-1 表上每一筆都對得上正式包、引擎認得、作用的那一段開著對的面', () => {
  it('4335 表上有東西，每一筆都寫了出處與理由，沒有重複', () => {
    expect(TABLE.effects.length).toBeGreaterThan(100)
    const seen = new Set<string>()
    for (const r of TABLE.effects) {
      expect(r.doc, `${r.commission} ${r.link}`).toBeTruthy()
      expect(r.reason, `${r.commission} ${r.link}`).toBeTruthy()
      const key = `${r.commission}/${r.link}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
    }
  })

  for (const r of TABLE.effects) {
    it(`4335 ${r.commission} 的 ${r.link}：第 ${r.effect.stage} 段 ${JSON.stringify(Object.fromEntries(Object.entries(r.effect).filter(([k]) => k !== 'stage')))}`, () => {
      const c = COMMISSIONS.get(r.commission)!
      expect(c, '正式包有這件委託').toBeDefined()
      const l = c.links[r.link]
      expect(l, 'links 有這個連動').toBeDefined()
      expect(['skip', 'ease', 'open']).toContain(l.type)
      expect(l.effect, '正式包的 effect 就是表上那份').toEqual(r.effect)
      for (const k of Object.keys(r.effect)) expect(KEYS, `${k} 是引擎認得的鍵`).toContain(k)
      expect(nonStage(r.effect).length, 'stage 以外至少一個鍵').toBeGreaterThan(0)
      const st = r.effect.stage as number
      const stages = c.stages as Rec[]
      expect(Number.isInteger(st) && st >= 1 && st <= stages.length, 'stage 是存在的階段').toBe(true)
      const givers = giversOf(c, r.link)
      for (const g of givers) expect(st, `在給它的第 ${g} 段之後`).toBeGreaterThan(g)
      const faces = stages[st - 1]!.faces as Rec
      const keys = nonStage(r.effect)
      const meat = !!faces.meat
      const net = !!faces.net
      // 每一個鍵都有一個開著的面接得住（現實專用的鍵要有現實面，內海專用的要有內海面，共用的任一面）
      for (const k of keys) {
        if (MEAT_ONLY.includes(k)) expect(meat, `${k} 要現實面`).toBe(true)
        else if (NET_ONLY.includes(k)) expect(net, `${k} 要內海面`).toBe(true)
        else expect(meat || net, `${k} 要現實面或內海面`).toBe(true)
      }
      // 少遭遇的鍵：至少有一個開著的面遭遇在兩個以上（不然「至少留一個」讓它什麼都不變）
      if (r.effect.foes_minus || r.effect.encounter_half) {
        const most = Math.max(...['meat', 'net'].map((f) => ((faces[f]?.encounter ?? []) as unknown[]).length))
        expect(most, '那一段有遭遇在兩個以上的面').toBeGreaterThanOrEqual(2)
      }
    })
  }
})

describe('0lg-2 寫好的委託的代勞、減壓連動都有效果', () => {
  it('4336 代勞（skip）一律有 stage 以外的效果；減壓（ease）有，或是靠輿論開場 from_links 生效的；輿論結果連動與靠 locked_by 的不算', () => {
    let skip = 0
    let ease = 0
    let viaOpinion = 0
    for (const c of WRITTEN) {
      const fl = fromLinks(c)
      for (const [id, l] of Object.entries(c.links as Record<string, Rec>)) {
        if (id.startsWith('op_')) continue
        const where = `${c.id} ${id}`
        if (l.type === 'skip') {
          skip++
          expect(nonStage(l.effect).length, where).toBeGreaterThan(0)
        } else if (l.type === 'ease') {
          if (nonStage(l.effect).length > 0) { ease++; continue }
          expect(fl.has(id), `${where} 沒有效果，要走輿論開場 from_links`).toBe(true)
          viaOpinion++
        }
      }
    }
    expect(skip).toBeGreaterThan(30)
    expect(ease).toBeGreaterThan(40)
    expect(viaOpinion).toBeGreaterThan(30)
  })

  it('4336 開路（open）：沒有靠 locked_by／分支 need 的，都有效果或走輿論開場 from_links；靠 locked_by 的（插上資料埠）不另寫', () => {
    for (const c of WRITTEN) {
      const fl = fromLinks(c)
      const locks = new Set((c.stages as Rec[]).flatMap((s) => Object.values(s.faces as Rec).map((f: Rec) => f.locked_by as string | undefined).filter(Boolean)) as string[])
      for (const [id, l] of Object.entries(c.links as Record<string, Rec>)) {
        if (id.startsWith('op_') || l.type !== 'open') continue
        const gives = giversOf(c, id).length > 0
        if (!gives || locks.has(id) || fl.has(id) && nonStage(l.effect).length === 0) continue
        expect(nonStage(l.effect).length, `${c.id} ${id}`).toBeGreaterThan(0)
      }
    }
  })
})

describe('0lg-3 引擎的 effectsFor 真的把效果算進作用的那一段', () => {
  for (const r of TABLE.effects) {
    it(`4337 ${r.commission} 的 ${r.link}：拿到之後只有第 ${r.effect.stage} 段的 fx.from 有它`, () => {
      const c = COMMISSIONS.get(r.commission)!
      const giver = Math.max(1, ...giversOf(c, r.link))
      const run = { def: c, links: [{ id: r.link, from: giver, face: 'meat' }], event_mods: [], stage: giver + 1 } as never
      const n = (c.stages as Rec[]).length
      for (let s = 1; s <= n; s++) {
        const fx = effectsFor(run, s)
        if (s === r.effect.stage) expect(fx.from, `第 ${s} 段`).toContain(r.link)
        else expect(fx.from, `第 ${s} 段`).not.toContain(r.link)
      }
      const fx = effectsFor(run, r.effect.stage)
      if (r.effect.skip_explore) expect(fx.skip).toBe(true)
      if (r.effect.foes_minus) expect(fx.minus).toBeGreaterThanOrEqual(r.effect.foes_minus)
      if (r.effect.encounter_half) expect(fx.half).toBe(true)
      if (r.effect.alert_start) expect(fx.alertDelta).toBe(r.effect.alert_start)
      if (r.effect.alert_frozen) expect(fx.frozen).toBe(true)
      if (r.effect.trace_start) expect(fx.traceStart).toBe(r.effect.trace_start)
      if (r.effect.trace_half) expect(fx.traceHalf).toBe(true)
      if (r.effect.gate_open) expect(fx.gateOpen).toBe(true)
      if (r.effect.controls) expect(fx.controls).not.toBeNull()
    })
  }
})

// ===================================================================================================================
// 0lg-4 實跑（正式包；和 0lf-A 的實跑同一套工具）
// ===================================================================================================================

const ORIGIN = { by: 'fixer', ref: 'fx_1' }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const branchOf = (reports: Report[]): Report => reports.find((r) => r.action === 'commission.branch')!
const runOf = (g: Game) => readRun(g.state)! as Rec
const instOf = (g: Game) => g.state.maps.instances[runOf(g).map]!
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const jump = (g: Game, n: number, o: Rec = {}) => commit(g, [{ op: 'ext', key: 'commission', value: { ...runOf(g), stage: n, step: 'face', ...o } } as Change])
function enter(g: Game): Report[] {
  if (runOf(g).step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
  return g.commit(chooseBranch(g.k, g.state, 'assault'))
}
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
/** 開某件委託、跳到第 s 段，帶著（或不帶）一個連動，選現實面強攻進圖。 */
function playStage(id: string, s: number, link: { id: string; from: number } | null, o: Rec = {}): { g: Game; br: Report } {
  const g = formalGame(11)
  g.launch('commission', { def: id }, ORIGIN)
  jump(g, s, { ...(link ? { links: [{ id: link.id, from: link.from, face: 'meat' }] } : {}), ...o })
  const br = branchOf(enter(g))
  clearEvents(g)
  return { g, br }
}

describe('0lg-4 實跑：拿到連動之後那一段真的變了', () => {
  it('4338 代勞：cp_cheng_c_coldstore 第 1 段給的「找到保險庫」對第 2 段：日誌摘要寫連動生效與不必探索，出發站在守衛旁邊、ext.direct；不帶連動的同一段沒有', () => {
    const { g, br } = playStage('cp_cheng_c_coldstore', 2, { id: 'vault_located', from: 1 })
    expect(br.outcome.summary).toContain('連動生效：找到保險庫。')
    expect(br.outcome.summary).toContain('不必探索，直接到了遭遇的地方。')
    expect((instOf(g).ext as Rec).direct).toBe(true)
    expect(commissionView(g.k, g.state)!.links.find((l) => l.id === 'vault_located')).toMatchObject({ stage: 2, used: true })
    const plain = playStage('cp_cheng_c_coldstore', 2, null)
    expect(plain.br.outcome.summary).not.toContain('連動生效')
    expect((instOf(plain.g).ext as Rec).direct).toBeUndefined()
  })

  it('4338 減壓（遭遇少一個）：cp_cheng_c_coldstore 的「竄改班表」對第 3 段（老溫與兩個守衛；v0.1.8 G2）：守備只剩 2 個；不帶連動沒有這一句', () => {
    const { br } = playStage('cp_cheng_c_coldstore', 3, { id: 'shift_rigged', from: 2 })
    expect(br.outcome.summary).toContain('連動生效：竄改班表。')
    expect(br.narration?.results).toContain('守備只剩 2 個。')
    const plain = playStage('cp_cheng_c_coldstore', 3, null)
    expect(plain.br.narration?.results ?? []).not.toContain('守備只剩 2 個。')
  })

  it('4338 減壓（警戒 −10）：fc_nora_c_contract 的「關掉監視器」對第 4 段：起始警戒的明細多一筆連動 −10、起始警戒少 10', () => {
    const { g, br } = playStage('fc_nora_c_contract', 4, { id: 'cams_off', from: 3 }, { alert: 30 })
    expect(br.outcome.summary).toContain('連動生效：關掉監視器。')
    const run = runOf(g)
    expect(run.alert_parts).toContainEqual(expect.objectContaining({ why: 'link', n: -10 }))
    const plain = playStage('fc_nora_c_contract', 4, null, { alert: 30 })
    expect(runOf(plain.g).start_alert - run.start_alert).toBe(10)
  })

  it('4338 開路（押金 fx_lian_c_1a）：「門禁密碼」對第 2 段：主管室那一區（office:c）接管，ext.controlled 有它；沒拿到連動時沒有', () => {
    const { g, br } = playStage('fx_lian_c_1a', 2, { id: 'door_code', from: 1 })
    expect(br.outcome.summary).toContain('連動生效：門禁密碼。')
    expect((instOf(g).ext as Rec).controlled).toContain('office:c')
    const plain = playStage('fx_lian_c_1a', 2, null)
    expect((instOf(plain.g).ext as Rec).controlled ?? []).not.toContain('office:c')
  })

  it('4338 開路（接管控制區）：end_gavel_c_loose 的「接管控制節點」代勞加接管，對第 4 段：不必探索，ext.controlled 有那張圖的控制區', () => {
    const { g, br } = playStage('end_gavel_c_loose', 4, { id: 'doors_unlocked', from: 3 })
    expect(br.outcome.summary).toContain('連動生效：接管控制節點。')
    expect(br.outcome.summary).toContain('不必探索')
    expect(((instOf(g).ext as Rec).controlled as string[]).length).toBeGreaterThan(0)
  })
})
