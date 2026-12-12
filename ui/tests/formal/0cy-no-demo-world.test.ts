// 驗收測試：dev/work/0cy-2d-back.md（0cy 2D 後半）。示意世界整個拿掉：程式碼、資料夾、開局捷徑、環境變數都沒有了。
// 掃原始碼（不跑引擎）：ui/src 與 ui/tests 沒有 data/demo 的 import、沒有 VITE_WORLD_DEFAULT、WorldKind 只有 formal、
// store 沒有示意模式的選項與動作、開新局頁／簾後館視窗／成人場景頁沒有示意入口。
// 示意世界的舊存檔拒絕載入的測試在 tests/formal/UI-formal-2.test.ts。
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'

const UI = fileURLToPath(new URL('../../', import.meta.url))
const SELF = '0cy-no-demo-world.test.ts'
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  if (n === 'node_modules') return []
  const p = join(dir, n)
  return statSync(p).isDirectory() ? walk(p) : /\.(ts|vue)$/.test(n) ? [p] : []
})
const read = (rel: string): string => readFileSync(join(UI, rel), 'utf8')
const files = [...walk(join(UI, 'src')), ...walk(join(UI, 'tests'))].filter((f) => !f.endsWith(SELF))
// 字串拆開寫，免得這個檔自己被自己的規則掃到
const DEMO_IMPORT = new RegExp(['data', 'demo'].join('/') + "(/|')")
const WORLD_ENV = ['VITE', 'WORLD', 'DEFAULT'].join('_')

describe('0cy：示意世界已經拿掉', () => {
  // 待編號
  it('ui/src/data 沒有示意世界的資料夾，lib 沒有 worldDefault', () => {
    expect(existsSync(join(UI, 'src', 'data', 'demo'))).toBe(false)
    expect(existsSync(join(UI, 'src', 'lib', 'worldDefault.ts'))).toBe(false)
  })
  it('ui/src 與 ui/tests 沒有任何檔 import 示意世界的資料夾或 worldDefault，也沒有 VITE_WORLD_DEFAULT', () => {
    const bad = files.filter((f) => { const s = readFileSync(f, 'utf8'); return DEMO_IMPORT.test(s) || /lib\/worldDefault/.test(s) || s.includes(WORLD_ENV) }).map((f) => relative(UI, f))
    expect(bad).toEqual([])
    expect(read('vite.config.ts')).not.toContain(WORLD_ENV)
  })
  it('WorldKind 只有 formal；store 沒有示意模式的選項、狀態與動作', () => {
    const s = read('src/stores/engine.ts')
    expect(s).toContain("export type WorldKind = 'formal'")
    for (const w of ['DemoOpts', 'demoMode', 'demoOn', 'startDemo', 'demoOpening', 'StartKind', 'seedChanges', 'withPeople', 'demoChanges']) expect(s, w).not.toContain(w)
    expect(s).not.toMatch(/invite_demo|ui\.demo_scene/)
    expect(read('src/stores/game.ts')).not.toContain('demoChanges')
  })
  it('開新局頁沒有示意模式與開局捷徑；簾後館視窗沒有領邀請函；成人場景頁沒有 ?scene= 示範入口', () => {
    const ng = read('src/screens/NewGameScreen.vue')
    for (const w of ['data-demo', 'demoOn', 'START_KINDS', 'startKind', 'DEMO_MECH_ENCOUNTER', "'demo'"]) expect(ng, w).not.toContain(w)
    const cd = read('src/dialogs/CurtainDialog.vue')
    expect(cd).not.toContain('demoMode')
    expect(cd).not.toContain('data-demo')
    expect(cd).not.toContain('giveInvite')
    const as = read('src/screens/AdultSceneScreen.vue')
    expect(as).not.toContain('query.scene')
    expect(as).not.toContain('startDemo')
    expect(as).toContain('route.query.solo')
  })
  it('舊存檔的世界欄只在存檔相容那一層（engineSave、saves）出現示意世界', () => {
    const hits = files.filter((f) => f.includes(`${join('UI', 'src')}`) || f.startsWith(join(UI, 'src'))).filter((f) => /'demo'/.test(readFileSync(f, 'utf8'))).map((f) => relative(UI, f).replace(/\\/g, '/')).sort()
    expect(hits).toEqual(['src/lib/engineSave.ts'])
  })
})
