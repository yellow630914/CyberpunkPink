// 0gs：正式包的設施種類把規則包同 id 的功能欄蓋掉（dev/work/0gs-facility-fields.md；不變式 3036）。
// 讀正式包 engine/packs/base/pack.json（資料來源 tools/import/facility_carry.py 從規則包帶回的功能欄）；重建正式包之前這裡會紅。
// 規格：DOWNTIME 2.3（睡在哪裡：旅館 25%、20 一晚）；SITES 16.1（服飾店）、16.2（旅館）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { dyeShopHere } from '../../src/features/gear'
import { sleepDraft, sleepOptions } from '../../src/features/rest'
import { arrive } from '../../src/features/world'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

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

function start(origin: string): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 20261211, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
  return g
}

describe('0gs 1：資料——正式包每種設施的功能欄至少包含規則包同 id 的', () => {
  const OWNED = new Set(['id', 'name', 'functions', 'hours', 'map', 'staff', 'reef_chart', 'dive'])
  it('每個鍵都在，值相同（版面與營業欄位由別的步驟照 SITES 寫，不比）', () => {
    const missing: string[] = []
    const rules = RULES_PACK.content.facility_type as Rec[]
    const formal = new Map(FORMAL.content.facility_type!.map((e) => [e.id, e]))
    for (const r of rules) {
      const f = formal.get(r.id)
      if (!f) continue
      for (const [k, v] of Object.entries(r)) {
        if (OWNED.has(k)) continue
        if (!(k in f)) missing.push(`${r.id}.${k}`)
        else if (JSON.stringify(f[k]) !== JSON.stringify(v)) missing.push(`${r.id}.${k}（值不同）`)
      }
    }
    expect(missing).toEqual([])
  })
})

describe('0gs 2：玩家路徑', () => {
  it('站在旅館裡能睡：膠囊旅館「繭」的睡處是 25%、20 一晚，現金付得起，睡了之後錢少了', () => {
    const g = start('hive')
    g.commit(arrive(g.k, g.state, 'b_hive_west', 'F1'))
    const opt = sleepOptions(g.k, g.state).find((o) => o.id === 'facility')
    expect(opt, '站在旅館裡沒有「睡在設施」這個選項').toBeTruthy()
    expect(opt).toMatchObject({ rate: 0.25, cost: 20 })
    expect(opt!.block).toBeNull()
    const money0 = g.state.money.cash + g.state.money.cred
    g.commit(sleepDraft(g.k, g.state, { spot: 'facility' }))
    expect(g.state.money.cash + g.state.money.cred).toBe(money0 - 20)
  })

  it('在服飾店能染色：櫻町劇場通的周邊商場是店家代染的地方，一般街區的設施不是', () => {
    const g = start('hive')
    g.commit(arrive(g.k, g.state, 'b_sakuramachi_theater', 'F3'))
    expect(dyeShopHere(g.k, g.state)).toBe(true)
    g.commit(arrive(g.k, g.state, 'b_hive_atrium', 'F2'))
    expect(dyeShopHere(g.k, g.state)).toBe(false)
  })
})
