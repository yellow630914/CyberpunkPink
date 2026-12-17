// fx-D：減少動態只有一個判斷、keyframes 不重名
import { describe, it, expect, afterEach, vi } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { reducedMotion } from '../../src/lib/motion'

const env = (setting: boolean, system: boolean): void => {
  vi.stubGlobal('document', { documentElement: { dataset: setting ? { reduceMotion: 'true' } : {} } })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: system }) })
}
afterEach(() => vi.unstubAllGlobals())

describe('reducedMotion', () => {
  it('預設為假', () => { env(false, false); expect(reducedMotion()).toBe(false) })
  it('設定開時為真', () => { env(true, false); expect(reducedMotion()).toBe(true) })
  it('系統開時為真', () => { env(false, true); expect(reducedMotion()).toBe(true) })
})

function walk(d: string, out: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(vue|css)$/.test(n)) out.push(p)
  }
  return out
}

describe('keyframes', () => {
  it('只在 motion.css 定義，名字不重複', () => {
    const names: string[] = []
    for (const f of walk(join(__dirname, '../../src'))) {
      const hits = [...readFileSync(f, 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]!)
      if (hits.length && !f.endsWith('motion.css')) throw new Error(`${f} 自己定義了 keyframes：${hits.join(',')}`)
      if (f.endsWith('motion.css')) names.push(...hits)
    }
    expect(names.length).toBeGreaterThan(0)
    expect(new Set(names).size).toBe(names.length)
  })
})
