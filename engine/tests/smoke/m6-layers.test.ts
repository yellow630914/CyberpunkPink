// 冒煙 M6・分層檢查（dev/work/M6-smoke.md 第 4 點）：
//   新功能（mech、quest、later、wreck、deep、colony、evergleam，加上 M6 改大的 sites）只 import 核心、彼此沒有互相 import、都在總表 FEATURES 裡；
//   不讀也不用變更寫別的功能的 state.ext（checkExtReads）。例外清單（EXT_READ_EXCEPTIONS）裡沒有 M6 的功能：M6 不需要例外。
//   網內的地圖實例的 ext.net（netrun 寫、deep 與 evergleam 只讀格式）是地圖實例的資料，不是 state.ext，不在這條規定裡（0021 第十三節的資料慣例）。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '../../src/features'
import { EXT_READ_EXCEPTIONS, checkCoreOnlyImports, checkExtReads, checkLayers } from '../../src/testkit'

const SRC = fileURLToPath(new URL('../../src', import.meta.url))

function readTree(dir: string, ext: RegExp, base: string, out: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) readTree(full, ext, base, out)
    else if (ext.test(name)) out[relative(base, full).replace(/\\/g, '/')] = readFileSync(full, 'utf8')
  }
  return out
}

const M6_FEATURES = ['mech', 'quest', 'later', 'wreck', 'deep', 'colony', 'evergleam', 'sites'] as const
/** 各功能自己的 state.ext 鍵（const EXT = '…'）。 */
const KEYS: Record<(typeof M6_FEATURES)[number], string> = { mech: 'mech', quest: 'quest', later: 'later', wreck: 'wreck', deep: 'deep', colony: 'colony', evergleam: 'evergleam', sites: 'sites' }

describe('M6 的分層', () => {
  const files = readTree(SRC, /\.ts$/, SRC)
  const mine = new Set<string>(M6_FEATURES)

  it('新功能都只 import 核心（自己的檔案與 core）、都有檔案可以掃、都在總表 FEATURES 裡、彼此沒有互相 import', () => {
    expect(checkCoreOnlyImports(files, M6_FEATURES).map((v) => v.message)).toEqual([])
    for (const f of M6_FEATURES) {
      expect(Object.keys(files).filter((p) => p.startsWith(`features/${f}/`)).length, f).toBeGreaterThan(3)
      expect(Object.keys(FEATURES), f).toContain(f)
    }
    expect(checkLayers(files).filter((v) => v.file.startsWith('features/') && mine.has(v.file.split('/')[1]!)).map((v) => v.message)).toEqual([])
  })

  it('不讀、不寫別的功能的 state.ext：沒有違規（讀別人的、或被別人讀的都沒有）；例外清單裡沒有 M6 的功能', () => {
    expect(checkExtReads(files).filter((v) => mine.has(v.feature) || mine.has(v.owner)).map((v) => v.message)).toEqual([])
    expect(EXT_READ_EXCEPTIONS.filter((e) => mine.has(e.feature))).toEqual([])
  })

  it('對照組：每個新功能的 state.ext 鍵都認得出主人（假的別的功能讀它會被抓到）', () => {
    for (const f of M6_FEATURES) {
      const fake = { ...files, 'features/zz_probe/index.ts': `export const peek = (state: { ext: Record<string, unknown> }) => state.ext.${KEYS[f]}\n` }
      const hits = checkExtReads(fake).filter((v) => v.feature === 'zz_probe')
      expect(hits.map((v) => v.owner), f).toEqual([f])
    }
  })
})
