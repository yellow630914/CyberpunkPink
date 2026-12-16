// 0jj（dev/work/0jj.md；helper 從 0je-place-text.test.ts 複製）：說話面板的指路句，店沒開時不叫人走進去。
// 不變式 3650～3651。全部用正式包、AI 關著。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { segmentOf } from '../../src/core'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { hoursLabel } from '../../src/features/npcs/hours'
import { nearBlock, whereNow } from '../../src/features/npcs'
import { closedReason, facilityHours, hoursText } from '../../src/features/world'
import { arrive } from '../../src/features/world/arrive'

vi.setConfig({ testTimeout: 120_000 })

const SEED = 20261121
const BLOCK = 'b_kabuki42_mid_north'
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function newFormal(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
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
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

function clear(g: Game): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function start(): Game {
  const g = newFormal()
  const draft = draftFor(g, 'pleasure')
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
  clear(g)
  return g
}

const systemDraft = (action: string, changes: unknown[], summary: string) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } })

function waitFor(g: Game, segment: string): void {
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== segment; i++) {
    g.commit(systemDraft('test.time', [{ op: 'time', minutes: 30 }], '（測試）時間往後') as never)
    clear(g)
  }
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe(segment)
}



describe('0jj 人在打烊的店裡：說話面板寫店沒開，營業時間和門口同一份（不變式（待編號））', () => {
  it('上午奈奈在舊港碼頭的賭船「福星」（19:00～03:00 才開）：寫「店現在沒開（營業時間：…）」，不叫人走進去；營業時間與門口灰掉的那句同一個說法', () => {
    const g = start()
    g.commit(arrive(g.k, g.state, 'b_oldport_pier')); clear(g)
    expect(segmentOf(g.state.time, g.k.timeRules)).toBe('morning')
    expect(whereNow(g.k, g.state, 'npc_nana')).toMatchObject({ block: 'b_oldport_pier', facility: 'F2' })
    const block = g.k.content.get('block', 'b_oldport_pier') as unknown as { facilities: Record<string, { type: string; name: string; open?: Record<string, unknown> }> }
    const f = block.facilities.F2!
    const text = hoursText(facilityHours(g.k as never, f as never), g.k.timeRules)
    expect(text).toContain('（19:00～03:00）')
    const why = nearBlock(g.k, g.state, { id: 'npc_nana', name: '奈奈' })
    expect(why).toBe('奈奈在賭船「福星」裡，店現在沒開（營業時間：' + text + '）。')
    expect(why).not.toContain('走進去')
    // 門口灰掉的那句：「現在沒有開。營業時間：<同一段字>。」
    expect(closedReason(text)).toContain(text)
  })

  it('開著的店照舊寫「走進去找找」：黃金時段琥珀在半夢', () => {
    const g = start()
    g.commit(arrive(g.k, g.state, BLOCK)); clear(g)
    waitFor(g, 'prime')
    expect(nearBlock(g.k, g.state, { id: 'npc_amber', name: '琥珀' })).toBe('琥珀在半夢裡：走進去找找。')
  })

  it('雷清晨與上午住在小賭場樓上：出沒表不寫小賭場那一間（賭場 19:00 才開），他不在打烊的店裡', () => {
    const g = start()
    const ray = (g.k.content.get('npc', 'npc_ray') as unknown as { haunts: Array<{ block?: string; facility?: string; time?: string[] }> })
    const early = ray.haunts.filter((h) => h.block === 'b_kabuki42_mid_south' && (h.time ?? []).some((t) => t === 'dawn' || t === 'morning'))
    expect(early.length).toBe(1)
    expect(early[0]!.facility).toBeUndefined()
    expect(segmentOf(g.state.time, g.k.timeRules)).toBe('morning')
    expect(whereNow(g.k, g.state, 'npc_ray')).toMatchObject({ block: 'b_kabuki42_mid_south' })
    expect(whereNow(g.k, g.state, 'npc_ray')!.facility).toBeUndefined()
  })

  it('營業時間的字與 world 的 hoursText 一字不差：正式包每一種設施的 hours、每一間街區設施的 open', () => {
    const g = start()
    const seen = new Set<string>()
    const types = g.k.content.list('facility_type') as unknown as Array<{ id: string; hours?: Record<string, unknown> }>
    for (const t of types) if (t.hours) seen.add(JSON.stringify(t.hours))
    for (const b of g.k.content.list('block') as unknown as Array<{ facilities?: Record<string, { open?: Record<string, unknown> }> }>)
      for (const f of Object.values(b.facilities ?? {})) if (f.open) seen.add(JSON.stringify(f.open))
    expect(seen.size).toBeGreaterThan(3)
    for (const j of seen) {
      const h = JSON.parse(j) as { time?: string[]; weekday?: number[] }
      expect(hoursLabel(g.k, h), j).toBe(hoursText(h as never, g.k.timeRules))
    }
  })
})
