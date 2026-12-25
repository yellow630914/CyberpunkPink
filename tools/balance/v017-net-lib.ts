// v0.1.7 平衡分析：共用的小工具（載入正式世界、統計、同時跑很多場戰鬥）。只讀引擎，不改任何遊戲檔案。
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Game } from '@engine/src'
import { RULES_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'

export type Rec = Record<string, any>
export type Patch = (content: Record<string, Rec[]>, rules: Record<string, Rec[]>) => void

let formal: Record<string, Rec[]> | null = null
export function newGame(engine: string, seed: number, patch?: Patch): Game {
  formal ??= JSON.parse(readFileSync(path.join(engine, 'packs/base/pack.json'), 'utf8')).content
  let base = formal!
  let rules = RULES_PACK.content as Record<string, Rec[]>
  if (patch) { base = structuredClone(base); rules = structuredClone(rules); patch(base, rules) }
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: rules }, { id: 'base', content: base }] as never, strict: false, ai: { ai: 0 } } as never)
  g.newGame({ seed })
  return g
}

/** 比例的 95% 信賴區間（Wilson）。 */
export function wilson(x: number, n: number): [number, number] {
  if (!n) return [0, 1]
  const z = 1.96, p = x / n, d = 1 + z * z / n
  const c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
  return [Math.max(0, c - h), Math.min(1, c + h)]
}
export const pct = (x: number): string => `${Math.round(x * 100)}%`
export const winText = (x: number, n: number): string => { const [a, b] = wilson(x, n); return `${pct(x / n)}（${pct(a)}～${pct(b)}）` }
export const mean = (a: number[]): number => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length)
export const quant = (a: number[], q: number): number => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))] ?? 0 }

export function argsOf(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const a of argv) { const m = /^--?([^=]+)=?(.*)$/.exec(a); if (m) out[m[1]!] = m[2] === '' ? '1' : m[2]! }
  return out
}
