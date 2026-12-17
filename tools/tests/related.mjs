#!/usr/bin/env node
// 每次推送那一層的「改到的檔相關的測試」（0do；dev/test-harness.md 第 8 節）。在 engine/ 或 ui/ 底下跑（npm run test:push 會叫它）。
//
// 只算「直接」用到改動的測試：
//   1. 測試檔自己改了（新加的也算）；
//   2. 它直接 import、vi.mock、或用 new URL(…, import.meta.url) 讀的檔改了；
//   3. 它用到的檔在一個「單位」資料夾裡（repo 根算起第 4 層的資料夾，例 engine/src/features/bodywork、engine/src/core/battle、
//      ui/src/lib/scene、ui/src/components/scene），而那個資料夾裡有檔改了。
// 和 vitest --changed（npm run test:changed）不同：那個照整張依賴圖算，這個專案的測試幾乎都經過功能總表 allFeatures 或 engine 的入口，
// 改一個功能、一張規則表就等於整套；這裡不追間接的依賴，間接的留給每晚那一層。
//
// 用法（在 engine/ 或 ui/）：
//   node ../tools/tests/related.mjs [--since <ref>] [--list] [--exclude <glob>]... [-- <傳給 vitest 的參數>]
//   --since    和哪一版比。預設：環境變數 CPP_TEST_SINCE → 上游分支（@{u}）→ HEAD。工作區還沒提交的改動與新檔都算。
//   --list     只列出檔（從這個包的資料夾算），不跑。
//   --exclude  不要的測試（glob，從這個包的資料夾算；engine 的 test:push 用它略過已經整批跑過的冒煙、資料、分層）。
// 手動那一層的資料夾（tests/pending、long、bench、real-ai）一律不算：它們不在主套件裡，各有自己的設定。
// 跑的時候一次最多交 150 個檔給 vitest（Windows 的命令列長度），多的分幾批。
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { globToRegExp, testFiles } from './kinds.mjs'

const posix = (p) => p.split(sep).join('/')
const MANUAL = ['tests/pending/**', 'tests/long/**', 'tests/bench/**', 'tests/real-ai/**']
const CONFIGS = /^(package(-lock)?\.json|tsconfig\.json|vite\.config\.ts|vitest(\.[\w-]+)?\.config\.ts|vitest\.kinds\.ts)$/

function git(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

export function sinceRef(root, given) {
  if (given) return given
  if (process.env.CPP_TEST_SINCE) return process.env.CPP_TEST_SINCE
  try { git(root, ['rev-parse', '--verify', '--quiet', '@{u}']); return '@{u}' } catch { return 'HEAD' }
}

/** 和 since 比，改了的檔（repo 根算起；含還沒提交的與新檔）。 */
export function changedFiles(root, since) {
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean)
  return new Set([...lines(git(root, ['diff', '--name-only', since])), ...lines(git(root, ['ls-files', '--others', '--exclude-standard']))])
}

const SPEC = [
  /\bfrom\s*['"]([^'"\n]+)['"]/g,
  /\bimport\s*\(?\s*['"]([^'"\n]+)['"]/g,
  /\bvi\.mock\(\s*['"]([^'"\n]+)['"]/g,
  /new URL\(\s*['"`]([^'"`$\n]+)['"`]\s*,\s*import\.meta\.url/g,
]

/** 一個測試檔直接用到的檔（repo 根算起）。套件與解不出來的略過。 */
export function directDeps(root, testPath) {
  const text = readFileSync(join(root, testPath), 'utf8')
  const out = new Set()
  for (const re of SPEC) for (const m of text.matchAll(re)) {
    const spec = m[1].split('?')[0]
    let abs
    if (spec.startsWith('.')) abs = join(root, dirname(testPath), spec)
    else if (spec.startsWith('@engine/')) abs = join(root, 'engine', spec.slice('@engine/'.length))
    else continue
    abs = normalize(abs)
    const cands = [abs, `${abs}.ts`, `${abs}.vue`, `${abs}.json`, join(abs, 'index.ts'), abs.replace(/\.js$/, '.ts')]
    const hit = cands.find((c) => { try { return statSync(c).isFile() } catch { return false } })
    if (hit) out.add(posix(relative(root, hit)))
  }
  return out
}

/** 一個檔屬於哪個單位資料夾（第 4 層的資料夾）；淺的檔沒有單位，只認它自己。 */
const unitOf = (p) => { const s = p.split('/'); return s.length >= 5 ? s.slice(0, 4).join('/') : null }

/** 這個包（engine 或 ui）裡和改動直接相關的測試（repo 根算起）。 */
export function relatedTests(root, pkg, changed, exclude = []) {
  const units = new Set([...changed].map(unitOf).filter(Boolean))
  const skip = [...MANUAL, ...exclude].map((g) => globToRegExp(`${pkg}/${g}`))
  return testFiles(root).filter((t) => t.startsWith(`${pkg}/`) && !skip.some((re) => re.test(t))).filter((t) => {
    if (changed.has(t)) return true
    for (const d of directDeps(root, t)) {
      if (changed.has(d)) return true
      const u = unitOf(d)
      if (u && units.has(u)) return true
    }
    return false
  })
}

function main(argv) {
  const dash = argv.indexOf('--')
  const own = dash >= 0 ? argv.slice(0, dash) : argv
  const passOn = dash >= 0 ? argv.slice(dash + 1) : []
  const arg = (name) => { const i = own.indexOf(name); return i >= 0 ? own[i + 1] : undefined }
  const exclude = own.flatMap((a, i) => (own[i - 1] === '--exclude' ? [a] : []))
  const cwd = process.cwd()
  const root = git(cwd, ['rev-parse', '--show-toplevel']).trim()
  const pkg = posix(relative(root, cwd))
  if (!['engine', 'ui'].includes(pkg)) { console.error(`要在 engine/ 或 ui/ 底下跑（現在在 ${pkg || '根'}）`); return 2 }
  const since = sinceRef(root, arg('--since'))
  let changed
  try { changed = changedFiles(root, since) } catch (e) { console.error(`和 ${since} 比不出改了什麼：${String(e.stderr || e.message).trim()}`); return 2 }
  const configs = [...changed].filter((f) => f.startsWith(`${pkg}/`) && CONFIGS.test(f.slice(pkg.length + 1)))
  if (configs.length) console.error(`注意：${configs.join('、')} 改了，影響整套；建議另外跑 npm run test:nightly。`)
  const files = relatedTests(root, pkg, changed, exclude).map((t) => t.slice(pkg.length + 1))
  if (own.includes('--list')) { for (const f of files) console.log(f); return 0 }
  console.log(`和 ${since} 比改了 ${changed.size} 個檔；${pkg} 直接相關的測試 ${files.length} 個。`)
  if (!files.length) return 0
  const bin = join(cwd, 'node_modules', 'vitest', 'vitest.mjs')
  if (!existsSync(bin)) { console.error(`找不到 ${posix(relative(root, bin))}：先在 ${pkg}/ 跑 npm install`); return 2 }
  let code = 0
  for (let i = 0; i < files.length; i += 150) {
    const r = spawnSync(process.execPath, [bin, 'run', '--passWithNoTests', ...passOn, ...files.slice(i, i + 150)], { cwd, stdio: 'inherit' })
    if (r.status !== 0) code = r.status ?? 1
  }
  return code
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
