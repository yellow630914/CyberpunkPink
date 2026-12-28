// v0.1.8 C1（使用者 2026-12-28「都照建議」；dev/work/fix-v018-waves.md）：任務正文的規格句、技能說明對得上規則、空的設施種類拿掉、
// 救出來才找得到的人、輿論戰的回合數、夜市的攤子晚上開、店面事件的字不寫死時段。讀正式內容包。不變式 5030～5036。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Report } from '../../src'
import { Game, clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { eventView } from '../../src/features/director'
import { arrive } from '../../src/features/world'
import { npcsHere } from '../../src/features/npcs'
import { whereNowView } from '../../src/shell/whereabouts'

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
const put = (g: Game, changes: Rec[], more: Rec = {}): Report[] => g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' }, ...more } as never)
const openId = (g: Game): string | null => eventView(g.k, g.state)?.event ?? null
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; put(g, [{ op: 'ext', key: 'director', value: rest }], { kind: 'event', action: 'event.test' }) }
const calm = (g: Game): void => { for (let i = 0; i < 20 && openId(g); i++) shut(g) }
function formal(seed = 11): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  calm(g)
  put(g, arrive(g.k, g.state, 'b_hive_tower4', 'F1').changes)
  calm(g)
  return g
}
const fx = (g: Game, list: Rec[]): Rec => { const r = g.k.effects.resolve(list as never, effectCtx(g.k, g.state, { source: 'builtin' })); expect(r.errors).toEqual([]); return r }
const at = (g: Game, day: number, hour: number): void => { Object.assign(g.state.time, { day, hour, minute: 0 }) }
const quest = (id: string, node: string): Rec => C.quest!.find((q) => q.id === id)!.nodes.find((n: Rec) => n.id === node)

describe('v0.1.8 C1：內容', () => {
  it('不變式 5030：千早線 5d 的正文沒有規格句，規格留在設計備註', () => {
    const n = quest('fx_chihaya', '5d')
    expect(n.text).not.toContain('至少一票')
    expect(n.design_note).toContain('獨立要輿論戰贏了＋至少一票')
    expect(n.opinion.setup).toMatchObject({ strength: 1, topic: { rounds: 6 }, opens: [{ voice: 2, wind: 1 }] })
  })

  it('不變式 5031：「握握手」的說明和規則表的數字一致，不寫另外辦一場', () => {
    const text = String(C.ability!.find((a) => a.id === 'sk_idol_handshake')!.text)
    const s = (RULES_PACK.content as Record<string, Rec[]>).idol_rule![0]!.handshake.skill as { income_pct: number; pop: number; load_pct: number }
    expect(text).not.toContain('半天')
    expect(text).toContain('公演加開握手會')
    expect(text).toContain(`打賞再多 ${s.income_pct}%`)
    expect(text).toContain(`人氣多 ${s.pop}`)
    expect(text).toContain(`感載少 ${s.load_pct}%`)
  })

  it('不變式 5032：每一種設施都有地方擺（包裡有人用到它的 id）', () => {
    const used = new Set<string>()
    const walk = (v: unknown): void => { if (typeof v === 'string') used.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk) }
    for (const [kind, rows] of Object.entries(C)) if (kind !== 'facility_type' && kind !== 'shop_type') walk(rows)
    expect(C.facility_type!.map((f) => String(f.id)).filter((id) => !used.has(id))).toEqual([])
    expect(C.shop_type!.some((t) => t.id === 'bone_yard')).toBe(false)
  })

  it('不變式 5033：瑞救出來之前哪裡都找不到，救出來之後在刀巷；救她的那一步同時立旗標與進名冊候選', () => {
    const n = C.quest!.find((q) => q.id === 'rg_unfinished')!.nodes.find((x: Rec) => JSON.stringify(x.success ?? {}).includes('rg_unfinished_saved'))
    expect(JSON.stringify(n.success)).toContain('"who":"npc_rui"')
    const g = formal()
    put(g, arrive(g.k, g.state, 'b_kabuki42_knife_alley').changes)
    const day = g.state.time.day
    const seen = (): boolean[] => [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [6, 9, 13, 16, 20, 1].map((h) => { at(g, day + d, h); return whereNowView(g.k, g.state, 'npc_rui') !== null || npcsHere(g.k, g.state).some((x) => x.id === 'npc_rui') }))
    expect(seen().every((x) => !x)).toBe(true)
    at(g, day + 7, 13)
    put(g, fx(g, [{ kind: 'roster_add', who: 'npc_rui' }]).changes, { kind: 'event', action: 'event.test' })
    expect(whereNowView(g.k, g.state, 'npc_rui')).toMatchObject({ block: { id: 'b_kabuki42_knife_alley' }, here: true })
    expect(npcsHere(g.k, g.state).some((x) => x.id === 'npc_rui')).toBe(true)
  })

  it('不變式 5034：任務點的輿論戰照設計備註寫的回合數打（寫在「輿論戰」前面的也算）', () => {
    const NUM: Record<string, number> = { 四: 4, 六: 6, 4: 4, 6: 6 }
    const rows = C.quest!.flatMap((q) => q.nodes.filter((n: Rec) => n.kind === 'opinion').map((n: Rec) => {
      const m = /([四六46])\s*回合/.exec(String(n.design_note ?? ''))
      return { key: `${q.id}/${n.id}`, note: m ? NUM[m[1]!] : undefined, rounds: n.opinion.setup.topic.rounds }
    }))
    expect(rows.length).toBeGreaterThan(10)
    expect(rows.filter((r) => r.note !== undefined && r.note !== r.rounds)).toEqual([])
    expect(rows.find((r) => r.key === 'rg_everyone/4')!.rounds).toBe(4)
  })

  it('不變式 5035：夜市碼頭的攤子晚上都開；撈貨攤早上照樣開', () => {
    const f = C.block!.find((b) => b.id === 'b_oldport_night_market')!.facilities as Record<string, Rec>
    const times = (m: string): string[] | undefined => (f[m]!.open ?? C.facility_type!.find((t) => t.id === f[m]!.type)!.hours)?.time
    for (const m of Object.keys(f)) for (const t of ['prime', 'late']) expect(times(m) === undefined || times(m)!.includes(t), `${f[m]!.name} ${t}`).toBe(true)
    expect(f.F3!.name).toBe('撈貨攤')
    for (const t of ['morning', 'noon', 'afternoon']) expect(times('F3')).toContain(t)
  })

  it('不變式 5036：店面出事的事件不寫死晚上（週一早上的帳單結完才來，限定晚上就幾乎不會來）', () => {
    const rows = C.event!.filter((e) => e.triggers.includes('shop_trouble'))
    expect(rows.length).toBe(5)
    for (const e of rows) {
      expect(e.when, e.id).toBeUndefined()
      expect(e.text, e.id).not.toMatch(/今晚|今夜|深夜|半夜/)
    }
  })
})
