// M6-fix-ui 己【先】3、9：示意包不整筆蓋掉 engine/data 的規則表與核心 NPC。
import { describe, expect, it } from 'vitest'
import { CORE_PACK } from '@engine/data'
import { demoPack } from '../../src/data/demo'

type Row = Record<string, unknown>
const core = (kind: string): Row[] => ((CORE_PACK.content as Record<string, unknown[]> | undefined)?.[kind] ?? []) as Row[]
const demo = (kind: string): Row[] => ((demoPack().content as Record<string, unknown[]> | undefined)?.[kind] ?? []) as Row[]
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** 示意包和 engine/data 同一個 kind／id 的那一筆，與核心不一樣的鍵 */
function diffs(): Array<{ kind: string; id: string; keys: string[] }> {
  const out: Array<{ kind: string; id: string; keys: string[] }> = []
  const kinds = Object.keys(demoPack().content ?? {})
  for (const kind of kinds) {
    const base = new Map(core(kind).map((r) => [String(r.id), r]))
    for (const r of demo(kind)) {
      const c = base.get(String(r.id))
      if (!c) continue
      const keys = [...new Set([...Object.keys(r), ...Object.keys(c)])].filter((k) => !same(r[k], c[k]))
      out.push({ kind, id: String(r.id), keys })
    }
  }
  return out
}

describe('示意包的去重', () => {
  it('DUMP', async () => { (await import('node:fs')).writeFileSync('/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/diffs.json', JSON.stringify(diffs(), null, 1)) })
})
import { FakeProvider, Game } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { demoStartFeature } from '../../src/data/demo'
describe('WARN', () => {
  it('dump', async () => {
    const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, demoPack()], fakeProvider: new FakeProvider() })
    ;(await import('node:fs')).writeFileSync('/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/warn.json', JSON.stringify(g.contentWarnings(), null, 1))
  })
})
