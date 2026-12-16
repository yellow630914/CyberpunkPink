// 0ip-B（batch10 返工：背包與內海）的引擎那一半。不變式（待編號）寫在 dev/work/0ip-b.md 第三節。
// 讀正式包（engine/packs/base/pack.json）：居民之門的原因說出是哪一件事、鯨落沒有叫「洗錢」的地標、網內店收備用構裝（收購的細節在 0ct-net-shop-goods.test.ts）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { notYetLine } from '../../src/features/quest'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

describe('0ip-B 居民之門的原因', () => {
  it('夜后的門：還沒做完的旗標寫出是哪一件事（牆薄一點的委託），不寫「需要的那件事」；沒過牆寫要先越過牆', () => {
    const none = notYetLine(g.k, g.state, 'rg_queen') ?? ''
    expect(none).toContain('夜后')
    expect(none).not.toContain('需要的那件事')
    expect(none).toContain('越過牆')
    g.state.flags['story:wall_crossed'] = true
    const line = notYetLine(g.k, g.state, 'rg_queen') ?? ''
    expect(line).toContain('牆薄一點')
    expect(line).not.toContain('需要的那件事')
    // 事件的委託做完要立的旗標和任務線讀的是同一個鍵（story: 前綴）
    const ev = C.event!.find((e) => e.id === 'wa_mm_queen_thin')!
    expect(JSON.stringify(ev)).toContain('"key":"story:queen_wall_1"')
    delete g.state.flags['story:wall_crossed']
  })

  it('資料裡所有居民的門的原因都沒有「需要的那件事」', () => {
    for (const q of C.quest!) {
      if (q.start?.kind !== 'rogue') continue
      const line = notYetLine(g.k, g.state, q.id)
      if (line !== null) expect(line, q.id).not.toContain('需要的那件事')
    }
  })
})

describe('0ip-B 鯨落與兌換', () => {
  it('鯨落沒有叫「洗錢櫃台」的地標（網內的店不開洗錢）；網內的店種都收構裝', () => {
    const wf = C.block!.find((b) => b.id === 'b_reef_whalefall')!
    const names = Object.values(wf.facilities as Rec).map((f: Rec) => f.name)
    expect(names).not.toContain('洗錢櫃台')
    expect(names).toContain('舊帳櫃台')
    for (const t of C.shop_type!.filter((x) => x.id.startsWith('net_') && x.id !== 'net_office')) expect(t.buys, t.id).toContain('construct')   // net_office（辦證窗口，0ij）不收貨
  })
})

describe('0ip-B 交通站表不列自己這一站', () => {
  it('環線：每個方向的目的地都沒有現在這一站（正式包的輕軌環線）', async () => {
    const { transitView } = await import('../../src/features/transit')
    const loops = C.transit_line!.filter((l) => l.loop === true)
    expect(loops.length).toBeGreaterThan(0)
    for (const line of loops) {
      for (const stop of line.stops as Rec[]) {
        const b = C.block!.find((x) => x.id === stop.block)!
        const st = { ...g.state, location: { ...g.state.location, district: b.district, block: stop.block } } as typeof g.state
        const v = transitView(g.k, st)
        const here = v.station?.lines.find((l) => l.id === line.id)
        if (!here) continue
        for (const d of here.directions) expect(d.stops.some((s) => s.id === stop.id), `${line.id}/${stop.id}`).toBe(false)
      }
    }
  })
})
