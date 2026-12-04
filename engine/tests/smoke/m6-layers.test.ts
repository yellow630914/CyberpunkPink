// 冒煙 M6・分層檢查（dev/work/M6-smoke.md 第 4 點）：
//   新功能（mech、quest、later、wreck、deep、colony、evergleam，加上 M6 改大的 sites）只 import 核心、彼此沒有互相 import、都在總表 FEATURES 裡；
//   不讀也不用變更寫別的功能的 state.ext（checkExtReads）。例外清單（EXT_READ_EXCEPTIONS）裡沒有 M6 的功能：M6 不需要例外。
//   網內的地圖實例的 ext.net（netrun 寫、deep 與 evergleam 只讀格式）是地圖實例的資料，不是 state.ext，不在這條規定裡（0021 第十三節的資料慣例）。
// M6 收尾甲二（dev/work/M6-fix-core.md 甲二第 1 項）：所有功能都不讀別的功能存在角色身上的東西（actor.ext.<鍵>；checkActorExtReads），例外逐筆寫理由。
// M6 收尾格甲二（dev/work/M6-people-core.md 格甲二第 2 項）：回答「誰站在這張圖上」（k.grid.peopleOn）的功能都受地圖守門管（checkGridWorldGuards）。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '../../src/features'
import { ACTOR_EXT_EXCEPTIONS, EXT_READ_EXCEPTIONS, actorExtOwners, checkActorExtReads, checkCoreOnlyImports, checkExtReads, checkGridWorldGuards, checkLayers, gridGuardFeatures } from '../../src/testkit'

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

  it('甲二：沒有功能讀別的功能存在角色身上的東西（actor.ext.<鍵>）；例外每一筆都有理由、都真的用到；work、contract 不再讀 ext.gear', () => {
    expect(checkActorExtReads(files).map((v) => v.message)).toEqual([])
    for (const e of ACTOR_EXT_EXCEPTIONS) expect(e.why.length, `${e.feature}/${e.key}`).toBeGreaterThan(10)
    // 每一筆例外拿掉之後都會被抓到（沒有用不到的例外）
    const all = checkActorExtReads(files, [])
    for (const e of ACTOR_EXT_EXCEPTIONS) expect(all.some((v) => v.feature === e.feature && v.key === e.key), `${e.feature}/${e.key}`).toBe(true)
    expect(all.filter((v) => v.feature === 'work' || v.feature === 'contract')).toEqual([])
    // 鍵的主人認得出來：gear、deck、scene 的鍵是它們的；cyber 是 cyberware 的（abilities 的 CYBER_EXT 只是認出別人的變更）
    expect(actorExtOwners(files)).toMatchObject({ gear: 'gear', deck: 'deck', scene: 'scene', cyber: 'cyberware', abilities: 'abilities' })
  })

  it('甲二・對照組：假的功能讀 actor.ext.gear、a.ext.deck、state.actors[id]?.ext[\'scene\'] 會被抓到；讀共用的 bridge 不會', () => {
    const src = [
      'export const a1 = (actor: { ext: Record<string, unknown> }) => actor.ext.gear',
      'export const a2 = (a: { ext: Record<string, unknown> }) => a.ext.deck',
      "export const a3 = (state: { actors: Record<string, { ext: Record<string, unknown> }> }, id: string) => state.actors[id]?.ext['scene']",
      'export const a4 = (actor: { ext: Record<string, unknown> }) => actor.ext.bridge',
      'export const a5 = (u: { ext: Record<string, unknown> }) => u.ext.gear',
    ].join('\n')
    const hits = checkActorExtReads({ ...files, 'features/zz_probe/index.ts': src }).filter((v) => v.feature === 'zz_probe')
    expect(hits.map((v) => `${v.key}:${v.owner}`).sort()).toEqual(['deck:deck', 'gear:gear', 'scene:scene'])
  })

  it('格甲二：npcs、home、transit、netrun、colony 都回答 k.grid.peopleOn，連同它們的每一個 k.grid 處理函式都先守門', () => {
    const guarded = gridGuardFeatures(files)
    for (const f of ['npcs', 'home', 'transit', 'netrun', 'colony']) expect(guarded, f).toContain(f)
    expect(checkGridWorldGuards(files).map((v) => v.message)).toEqual([])
  })
})
