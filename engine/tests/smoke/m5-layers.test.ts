// 冒煙 M5・分層檢查與掛點表（dev/work/M5-smoke.md 第 5 點；dev/adr/0020 第十三節）：
//   八個新功能（media、channel、live、social、opinion、idol、away、home）只 import 核心、彼此沒有互相 import；`features/` 沒有 import `shell/`；`ui/` 的引擎入口只經由 `@engine/src`；
//   掛點表上的每一個掛點名字對一次程式：宣告的那一方有 `declare module`、回答的那一方沒有 import 宣告的那一方（上一條的核心只 import 保證），問的與答的 id 對得上。
// 對不上的列：不改程式，記成 it.fails 並寫 bug 報告（dev/bugs/2026-12-02-B043；B044 已修，M5 收尾修正批乙）。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createKernel } from '../../src'
import { FEATURES, allFeatures } from '../../src/features'
import { checkCoreOnlyImports, checkLayers, importsOf } from '../../src/testkit'

const SRC = fileURLToPath(new URL('../../src', import.meta.url))
const UI_SRC = fileURLToPath(new URL('../../../ui/src', import.meta.url))

function readTree(dir: string, ext: RegExp, base: string, out: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) readTree(full, ext, base, out)
    else if (ext.test(name)) out[relative(base, full).replace(/\\/g, '/')] = readFileSync(full, 'utf8')
  }
  return out
}

const M5_FEATURES = ['media', 'channel', 'live', 'social', 'opinion', 'idol', 'away', 'home'] as const

describe('M5 的分層', () => {
  it('八個新功能都只 import 核心（自己的檔案與 core）、都有檔案可以掃、都在總表 FEATURES 裡、彼此沒有互相 import', () => {
    const files = readTree(SRC, /\.ts$/, SRC)
    expect(checkCoreOnlyImports(files, M5_FEATURES).map((v) => v.message)).toEqual([])
    for (const f of M5_FEATURES) {
      expect(Object.keys(files).filter((p) => p.startsWith(`features/${f}/`)).length, f).toBeGreaterThan(3)
      expect(Object.keys(FEATURES), f).toContain(f)
    }
    const mine = new Set<string>(M5_FEATURES)
    expect(checkLayers(files).filter((v) => v.file.startsWith('features/') && mine.has(v.file.split('/')[1]!)).map((v) => v.message)).toEqual([])
  })

  it('features/ 沒有任何檔案 import shell/（外殼是最上層；也不 import testkit）', () => {
    const files = readTree(SRC, /\.ts$/, SRC)
    const bad = Object.entries(files)
      .filter(([p]) => p.startsWith('features/'))
      .flatMap(([p, text]) => importsOf(text).filter((i) => /(^|\/)(shell|testkit)(\/|$)/.test(i)).map((i) => `${p} → ${i}`))
    expect(bad).toEqual([])
  })

  it('ui/ 非測試的檔案不碰引擎的 shell、testkit、各功能的內部檔案：引擎入口是 @engine/src（含 @engine/src/features 與各功能的 index、@engine/src/core、@engine/data）', () => {
    const files = readTree(UI_SRC, /\.(ts|vue)$/, UI_SRC)
    const bad: string[] = []
    for (const [p, text] of Object.entries(files)) {
      if (/\.(test|whitebox\.test)\.ts$/.test(p)) continue
      for (const m of text.matchAll(/from\s+'(@engine\/[^']+)'/g)) {
        const spec = m[1]!
        if (/^@engine\/src\/(shell|testkit)(\/|$)/.test(spec)) bad.push(`${p} → ${spec}`)
      }
    }
    expect(bad).toEqual([])
  })

  // B043：ui 有兩個檔案直接 import 功能的內部檔案（features/away/model、features/abilities/types），不是各功能的 index
  it('B043：ui/ 非測試的檔案 import 引擎只用 @engine/src、@engine/src/features、@engine/src/features/<功能>（index）、@engine/src/core、@engine/data、@engine/data/schemas（欄位表，只給編輯器）、@engine/packs/base/pack.json（正式基本世界，只給 ui/src/data/formal.ts）：不深入功能的內部檔案', () => {
    const files = readTree(UI_SRC, /\.(ts|vue)$/, UI_SRC)
    const bad: string[] = []
    for (const [p, text] of Object.entries(files)) {
      if (/\.test\.ts$/.test(p)) continue
      for (const m of text.matchAll(/from\s+'(@engine\/[^']+)'/g)) {
        const spec = m[1]!
        if (spec === '@engine/packs/base/pack.json') { if (p !== 'data/formal.ts') bad.push(`${p} → ${spec}`); continue }
        if (!/^@engine\/(src|src\/features|src\/features\/[a-z]+|src\/core|data|data\/schemas)$/.test(spec)) bad.push(`${p} → ${spec}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('第十三節的掛點表', () => {
  const k = createKernel(allFeatures())
  const files = readTree(SRC, /\.ts$/, SRC)

  /** 這個掛點的名字出現在哪個功能的 `declare module '../../core'` 區塊裡 */
  const declaredIn = (hook: string): string[] => {
    const out = new Set<string>()
    for (const [p, text] of Object.entries(files)) {
      if (!p.startsWith('features/')) continue
      const at = text.indexOf("declare module '../../core'")
      if (at >= 0 && text.slice(at).includes(`'${hook}'`)) out.add(p.split('/')[1]!)
    }
    return [...out]
  }
  const owners = (hook: string): string[] => k.hooks.owners(hook as never)

  /** 列：掛點、宣告的功能、表上寫的答的人（沒有的是「之後」）。 */
  const ROWS: Array<{ hook: string; declare: string; answer: string[] }> = [
    { hook: 'media.materials', declare: 'media', answer: ['media'] },
    { hook: 'media.spend', declare: 'media', answer: ['media'] },
    { hook: 'media.record', declare: 'media', answer: ['media'] },
    { hook: 'media.cameras', declare: 'media', answer: ['media'] },
    { hook: 'channel.episode', declare: 'channel', answer: ['idol'] },
    { hook: 'social.feed', declare: 'social', answer: [] },
    { hook: 'opinion.passives', declare: 'opinion', answer: ['abilities', 'channel', 'idol'] },
    { hook: 'opinion.open', declare: 'opinion', answer: ['abilities', 'channel', 'idol'] },
    { hook: 'opinion.moves', declare: 'opinion', answer: ['abilities'] },
    { hook: 'opinion.check', declare: 'opinion', answer: ['opinion'] },
    { hook: 'away.jobs', declare: 'away', answer: ['home', 'idol'] },
    { hook: 'away.terms', declare: 'away', answer: ['contract'] },
    { hook: 'home.people', declare: 'home', answer: ['contract'] },
    { hook: 'craft.stock', declare: 'craft', answer: ['home'] },
    { hook: 'bill.collect', declare: 'bills', answer: ['home', 'away'] },
    { hook: 'bill.settled', declare: 'bills', answer: ['home', 'away'] },
    { hook: 'defeat.options', declare: 'defeat', answer: ['media'] },
  ]

  it.each(ROWS)('$hook：宣告的是 $declare（有 declare module）、答的人包含 $answer', ({ hook, declare, answer }) => {
    expect(declaredIn(hook)).toContain(declare)
    for (const a of answer) expect(owners(hook), `${hook} 的答覆`).toContain(a)
  })

  it('宣告的那一方不回答別人的、回答的那一方沒有 import 宣告的那一方（核心只 import 保證；這裡再掃一次掛點表上的每一對）', () => {
    const bad: string[] = []
    for (const { hook, declare, answer } of ROWS) {
      for (const a of answer.filter((x) => x !== declare)) {
        for (const [p, text] of Object.entries(files)) {
          if (!p.startsWith(`features/${a}/`)) continue
          for (const i of importsOf(text)) if (new RegExp(`(^|/)features/${declare}(/|$)|^\\.\\./${declare}(/|$)`).test(i)) bad.push(`${hook}：${p} import 了 ${declare}（${i}）`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  // B044（已修）：0020 第十三節的表照程式改過——channel.episode 只有 idol 答（abilities 走衍生數值 episode_bonus）、opinion.moves 只有 abilities 答（招是技能樹上的技能）；
  // channel 補答 opinion.passives（製作、公關、串流伺服器）與 opinion.open（線人）。
  it('B044：channel 答 opinion.passives、opinion.open；opinion.moves 只有 abilities；channel.episode 只有 idol', () => {
    for (const hook of ['opinion.passives', 'opinion.open']) expect(owners(hook), hook).toContain('channel')
    expect(owners('opinion.moves')).toEqual(['abilities'])
    expect(owners('channel.episode')).toEqual(['idol'])
  })
})
