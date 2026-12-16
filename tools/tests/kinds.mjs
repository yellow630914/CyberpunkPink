#!/usr/bin/env node
// 測試的分類（業務／程式；0do；dev/test-harness.md 第 8 節）。清單在 dev/tests-index.json，這裡只照它算、列、檢查。
// 只用 Node 內建模組；engine/tests/smoke/tests-index.test.ts 也 import 這一份跑同一套檢查。
//
// 用法（在 repo 根）：
//   node tools/tests/kinds.mjs                          每個資料夾兩類各幾檔
//   node tools/tests/kinds.mjs --kind code --pkg engine 列出 engine 的程式類（路徑從 engine/ 算；不給 --pkg 就從 repo 根算、列全部）
//   node tools/tests/kinds.mjs --json                   每一個測試檔的類、怎麼決定的、理由
//   node tools/tests/kinds.mjs --check                  檢查清單（路徑都在、混合檔的 describe 標記對得上……），有問題退出碼 1
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const KINDS = ['business', 'code']
export const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url))
export const INDEX_PATH = 'dev/tests-index.json'

// 測試檔在哪裡、長什麼樣子
const WALK = [
  { dir: 'engine/src', test: (n) => n.endsWith('.test.ts') },
  { dir: 'engine/tests', test: (n) => n.endsWith('.test.ts') },
  { dir: 'ui/src', test: (n) => n.endsWith('.test.ts') },
  { dir: 'ui/tests', test: (n) => n.endsWith('.test.ts') },
  { dir: 'tools/import/tests', test: (n) => /^test_.*\.py$/.test(n) },
  { dir: 'tools/import/pending', test: (n) => /^test_.*\.py$/.test(n) },
]

const posix = (p) => p.split(sep).join('/')

export function loadIndex(root = DEFAULT_ROOT) {
  return JSON.parse(readFileSync(join(root, INDEX_PATH), 'utf8'))
}

/** 全部的測試檔（repo 根算起、/ 分隔、排好序）。 */
export function testFiles(root = DEFAULT_ROOT) {
  const out = []
  const walk = (abs, test) => {
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue
      const p = join(abs, e.name)
      if (e.isDirectory()) walk(p, test)
      else if (test(e.name)) out.push(posix(relative(root, p)))
    }
  }
  for (const w of WALK) if (existsSync(join(root, w.dir))) walk(join(root, w.dir), w.test)
  return out.sort()
}

// glob → RegExp：* 不跨資料夾、** 跨任意層（「**/」也可以是零層）、? 一個字。
export function globToRegExp(glob) {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2 } else { re += '.*'; i += 1 }
    } else if (c === '*') re += '[^/]*'
    else if (c === '?') re += '[^/]'
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

const ruleCache = new WeakMap()
function rulesOf(index) {
  let r = ruleCache.get(index)
  if (!r) { r = (index.rules ?? []).map((x) => ({ ...x, re: globToRegExp(x.glob) })); ruleCache.set(index, r) }
  return r
}

/** 只看 rules 與 default 的類（不看 files、mixed）。 */
export function ruleKindOf(index, path) {
  const hit = rulesOf(index).find((r) => r.re.test(path))
  return hit ? { kind: hit.kind, by: `rule ${hit.glob}`, why: hit.why ?? '' } : { kind: index.default, by: 'default', why: '' }
}

/** 一個檔的類：files → mixed → rules → default。 */
export function kindOf(index, path) {
  for (const k of KINDS) {
    const why = index.files?.[k]?.[path]
    if (why !== undefined) return { kind: k, by: 'files', why }
  }
  const m = index.mixed?.[path]
  if (m) return { kind: m.kind, by: 'mixed', why: m.why ?? '', tags: m.tags ?? [] }
  return ruleKindOf(index, path)
}

/** 每一個測試檔的分類。 */
export function classify(root = DEFAULT_ROOT, index = loadIndex(root)) {
  return testFiles(root).map((path) => ({ path, pkg: path.split('/')[0], ...kindOf(index, path) }))
}

// describe／it／test 的第二個參數寫了 { tags: [...] } 的那幾處（只認寫在標題後面的選項物件，不認行動定義之類的 tags）
const TAGGED = /\b(?:describe|it|test)(?:\.\w+)*\(\s*(?:'[^'\n]*'|"[^"\n]*"|`[^`\n]*`)\s*,\s*\{\s*tags:\s*\[([^\]]*)\]/g
export function describeTags(text) {
  const out = new Set()
  for (const m of text.matchAll(TAGGED)) for (const t of m[1].matchAll(/['"`]([^'"`]+)['"`]/g)) out.add(t[1])
  return [...out].sort()
}

/** 清單的問題（空陣列＝沒問題）。每一條是一句給人看的話。 */
export function indexProblems(root = DEFAULT_ROOT) {
  const out = []
  let index
  try { index = loadIndex(root) } catch (e) { return [`${INDEX_PATH} 讀不進來：${e.message}`] }
  for (const k of KINDS) if (typeof index.kinds?.[k] !== 'string') out.push(`kinds 少了 ${k} 的定義`)
  if (!KINDS.includes(index.default)) out.push(`default 要是 ${KINDS.join('／')} 之一（寫的是 ${index.default}）`)
  const files = testFiles(root)
  const isTest = new Set(files)
  for (const [i, r] of (index.rules ?? []).entries()) {
    if (!KINDS.includes(r.kind)) out.push(`rules 第 ${i + 1} 條（${r.glob}）的 kind 不是 ${KINDS.join('／')}`)
    else if (!files.some((f) => globToRegExp(r.glob).test(f))) out.push(`rules 第 ${i + 1} 條（${r.glob}）一個檔都沒對到：拿掉或改寫`)
  }
  const seen = new Map()
  const note = (path, where) => {
    if (seen.has(path)) out.push(`${path} 同時寫在 ${seen.get(path)} 與 ${where}`)
    else seen.set(path, where)
    if (!isTest.has(path)) out.push(`${where} 的 ${path} 不是現有的測試檔（搬了、改名了或刪了就跟著改清單）`)
  }
  for (const k of KINDS) for (const path of Object.keys(index.files?.[k] ?? {})) {
    note(path, `files.${k}`)
    if (isTest.has(path) && ruleKindOf(index, path).kind === k) out.push(`files.${k} 的 ${path} 照 rules 本來就是 ${k}：從 files 拿掉`)
  }
  for (const [path, m] of Object.entries(index.mixed ?? {})) {
    note(path, 'mixed')
    if (!KINDS.includes(m.kind)) out.push(`mixed 的 ${path}：kind 不是 ${KINDS.join('／')}`)
    const want = [...new Set(m.tags ?? [])].sort()
    if (!want.length || want.some((t) => !KINDS.includes(t))) out.push(`mixed 的 ${path}：tags 要寫標了哪幾類（${KINDS.join('／')}）`)
    if (want.includes(m.kind)) out.push(`mixed 的 ${path}：整檔已經是 ${m.kind}，describe 不必再標 ${m.kind}`)
    if (isTest.has(path) && path.endsWith('.ts')) {
      const got = describeTags(readFileSync(join(root, path), 'utf8'))
      if (got.join() !== want.join()) out.push(`mixed 的 ${path}：清單寫標了 [${want.join(', ')}]，檔裡的 describe 標的是 [${got.join(', ')}]`)
    }
  }
  for (const path of files) {
    if (!path.endsWith('.ts') || index.mixed?.[path]) continue
    const got = describeTags(readFileSync(join(root, path), 'utf8'))
    if (got.length) out.push(`${path} 有 describe 標記 [${got.join(', ')}]，但沒列在 ${INDEX_PATH} 的 mixed`)
  }
  return out
}

function summary(rows) {
  const by = new Map()
  for (const r of rows) {
    const parts = r.path.split('/')
    const dir = parts[0] === 'tools' ? parts.slice(0, 3).join('/') : parts.slice(0, Math.min(3, parts.length - 1)).join('/')
    const row = by.get(dir) ?? { business: 0, code: 0, mixed: 0 }
    row[r.kind]++
    if (r.by === 'mixed') row.mixed++
    by.set(dir, row)
  }
  const lines = ['資料夾\t業務\t程式\t（其中混合）']
  const total = { business: 0, code: 0, mixed: 0 }
  for (const [dir, row] of [...by].sort()) {
    lines.push(`${dir}\t${row.business}\t${row.code}\t${row.mixed || ''}`)
    for (const k of Object.keys(total)) total[k] += row[k]
  }
  lines.push(`合計\t${total.business}\t${total.code}\t${total.mixed || ''}`)
  return lines.join('\n')
}

function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined }
  const root = arg('--root') ?? DEFAULT_ROOT
  if (argv.includes('--check')) {
    const probs = indexProblems(root)
    for (const p of probs) console.log(p)
    console.log(probs.length ? `${INDEX_PATH}：${probs.length} 個問題` : `${INDEX_PATH}：沒有問題`)
    return probs.length ? 1 : 0
  }
  let rows = classify(root)
  const pkg = arg('--pkg')
  if (pkg) rows = rows.filter((r) => r.pkg === pkg)
  if (argv.includes('--json')) { console.log(JSON.stringify(rows, null, 2)); return 0 }
  const kind = arg('--kind')
  if (kind) {
    if (!KINDS.includes(kind)) { console.error(`--kind 要是 ${KINDS.join('／')}`); return 2 }
    for (const r of rows.filter((x) => x.kind === kind)) console.log(pkg ? r.path.slice(pkg.length + 1) : r.path)
    return 0
  }
  console.log(summary(rows))
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
