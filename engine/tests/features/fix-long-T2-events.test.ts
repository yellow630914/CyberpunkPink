// fix-long T2 補（docs/content/EVENTS_CITY.md）：事件臨時生的人加了親密度要留得住；帶傷來躲的人只收受傷的，不收還關著的。用正式包；要重建過 engine/packs/base/pack.json。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { EVENT_ACTIVITY, chooseOption, openEventOf } from '../../src/features/director'
import { eligibleEvents } from '../../src/features/director/model'
import type { Scope } from '../../src/features/director/model'
import { insideOf } from '../../src/features/home'

vi.setConfig({ testTimeout: 180_000 })
type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function newFormal(content: Record<string, Record<string, unknown>[]> = FORMAL.content): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

const newGame = (): Game => { const g = newFormal(); g.newGame({ seed: 20261224, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'hive')) }); return g }

/** 開一件事件、選一個選項走完；回傳 $a 的 id 與結束後他在不在、親密度多少 */
function run(event: Rec, option: string): { kept: boolean; affinity: number | undefined } {
  const g = newGame()
  while (openEventOf(g.state)) g.commit(chooseOption(g.k, g.state, 'o1'))
  for (const id of ['tool_medkit_1', 'it_medgel_1']) g.state.inventory.push({ id, qty: 1 } as never)
  const before = new Set(Object.keys(g.state.actors))
  g.launch(EVENT_ACTIVITY, { inline: event })
  const a = Object.keys(g.state.actors).find((id) => !before.has(id))!
  expect(a, '事件生了一個人').toBeDefined()
  g.commit(chooseOption(g.k, g.state, option))
  expect(openEventOf(g.state)).toBeNull()
  return { kept: a in g.state.actors, affinity: (g.state.meters as Rec).affinity?.[a] }
}

describe('fix-long T2 補：事件資料', () => {
  it.each([['hm_nb_borrow', 'o1'], ['hm_nb_borrow', 'o2'], ['hm_nb_borrow', 'o3'], ['ev_st_42_hanmu_lockout', 'o3']])('%s 選項 %s：那個人在事件之後還在，親密度留著', (id, option) => {
    const ev = structuredClone(FORMAL.content.event!.find((e) => e.id === id)!)
    for (const o of ev.options) delete o.need   // 只看結果，不管這一局付不付得起
    const got = run(ev, option)
    expect(got.kept).toBe(true)
    expect(got.affinity).toBeGreaterThan(0)
    // 對照：拿掉 meet，同一個選項走完人就不見了
    const bare = structuredClone(ev)
    for (const o of bare.options) for (const [k, fx] of Object.entries(o.outcomes as Record<string, Rec[]>)) o.outcomes[k] = fx.filter((e) => e.kind !== 'meet')
    expect(run(bare, option).kept).toBe(false)
  })

  it('hm_res_hiding：在自己家，名冊上的人受傷才會來，被捕的不會', () => {
    const g = newGame()
    expect(insideOf(g.state)).not.toBeNull()
    const scope = { id: 'home', events_as: {}, repeat_days: 0 } as unknown as Scope
    const ids = (what: string): string[] => eligibleEvents(g.k, g.state, scope, 'npc_life', { where: { npc: 'npc_ray', what } }).map((e) => e.id)
    expect(ids('injured')).toContain('hm_res_hiding')
    expect(ids('arrested')).not.toContain('hm_res_hiding')
  })
})
