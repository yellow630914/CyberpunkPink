// M7-st-import 的整合測試：使用者給的兩份酒館預設（dev/fixtures-external/st/；DECISIONS 2026-12-04 Q8）。
// 數字對 dev/work/M7-st-import.md「兩份樣本裡有什麼」與驗收條件的表。檔案不在時跳過（不算失敗）。不變式 1481～1490。

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { applyStImport, blankPromptset, importSt, sanitizePromptset } from '../../../src'
import type { StImportResult } from '../../../src'

const path = (f: string): string => fileURLToPath(new URL(`../../../../dev/fixtures-external/st/${f}`, import.meta.url))
const IZUMI = path('Izumi_1029.json')
const MEOW = path('Meowssiah-2.1.7.json')

const load = (p: string): { text: string; result: StImportResult } => {
  const text = readFileSync(p, 'utf8')
  return { text, result: importSt({ file: p, text }) }
}

/** 兩份共通：不丟例外、ok、每一條都有 why、腳本與擴充的原文不在結果裡、沒有呼叫 fetch、經過 sanitizePromptset 不掉東西。 */
function common(p: string, scriptsOf: (raw: Record<string, any>) => string[]): StImportResult {
  const spy = vi.spyOn(globalThis, 'fetch')
  const { text, result } = load(p)
  expect(spy).not.toHaveBeenCalled()
  spy.mockRestore()
  expect(result.ok).toBe(true)
  const { report } = result
  for (const it of [...report.kept, ...report.adapted, ...report.skipped, ...report.warnings]) {
    expect(typeof it.why).toBe('string')
    expect(it.why.length).toBeGreaterThan(0)
    expect(JSON.stringify(it)).not.toMatch(/https?:\/\//)
  }
  // 腳本與 SPreset 放程式碼的位置的原文不在結果裡（取每一段的中間 60 字比對；
  // 那一段剛好也出現在條目或正則的原文裡的不算，例：Meowssiah 的 OutputPreprocessing 裡有一條和正則一樣的樣式）
  const s = JSON.stringify(result)
  const raw = JSON.parse(text) as Record<string, any>
  const legit = JSON.stringify([raw.prompts, raw.extensions?.regex_scripts])
  for (const code of scriptsOf(raw).filter((c) => c.length > 200)) {
    const mid = JSON.stringify(code.slice(Math.floor(code.length / 2), Math.floor(code.length / 2) + 60)).slice(1, -1)
    if (legit.includes(mid)) continue
    expect(s.includes(mid)).toBe(false)
  }
  const set = applyStImport(blankPromptset(), result)
  const clean = sanitizePromptset(JSON.parse(JSON.stringify(set)))
  expect(clean.notes.filter((n) => n.startsWith('regex') || n.startsWith('clean'))).toEqual([])
  expect(clean.set.regex).toHaveLength(result.regex.length)
  return result
}

const codeOf = (raw: Record<string, any>): string[] => {
  const ext = raw.extensions ?? {}
  const sp = ext.SPreset ?? {}
  return [
    ...(ext.tavern_helper?.scripts ?? []).map((x: any) => String(x?.content ?? '')),
    ...Object.values(sp.ToolBindings ?? {}).map((x: any) => String(x?.code ?? '')),
    String(sp.OutputPreprocessing?.script ?? ''), String(sp.OutputPreprocessing?.toolCallFormatter?.script ?? ''),
    String(sp.FinalRequestProcessing?.script ?? ''), String(sp.ChatSquash?.squashed_post_script ?? ''),
  ]
}

describe('兩份樣本', () => {
  it.skipIf(!existsSync(IZUMI))('Izumi_1029', () => {
    const r = common(IZUMI, codeOf)
    expect(r.report.counts).toMatchObject({
      prompts: 236, order: 201, enabled: 63, markers: 8, notInOrder: 35, late: 19, depth: 3, tooBig: 0,
      regex: 32, regexOff: 11, regexHtml: 16, regexBad: 0, scripts: 1, radioGroups: 0,
    })
    expect(r.block!.orderOf).toBe(100001)
    // 深度注入的三條全部關著
    const deep = r.block!.entries.filter((e) => typeof e.place === 'object')
    expect(deep).toHaveLength(3)
    expect(deep.every((e) => !e.on)).toBe(true)
    expect(r.block!.prefill).toBeUndefined()
    expect(r.block!.sampling.effort).toBe('medium')
    expect(r.block!.sampling.max_tokens).toBe(30000)
    expect(r.report.skipped.filter((x) => x.what === 'script')).toEqual([{ what: 'script', why: '有 1 個腳本，未執行。' }])
  })

  it.skipIf(!existsSync(MEOW))('Meowssiah-2.1.7', () => {
    const r = common(MEOW, codeOf)
    expect(r.report.counts).toMatchObject({
      prompts: 56, order: 54, enabled: 38, notInOrder: 2, tooBig: 1, late: 22, depth: 0,
      regex: 8, regexHtml: 4, regexBad: 0, scripts: 5, radioGroups: 4,
    })
    expect(r.block!.orderOf).toBe(100001)
    expect(r.report.skipped).toContainEqual({ what: 'entry', name: 'SPreset配置', why: '太大（超過 32000 字），略過', size: expect.any(Number) })
    expect(r.block!.entries.some((e) => e.name === 'SPreset配置')).toBe(false)
    expect(r.block!.prefill).toBeUndefined()
    expect(r.block!.sampling.top_k).toBe(64)
    expect(r.report.skipped.filter((x) => x.what === 'script')).toEqual([{ what: 'script', why: '有 5 個腳本，未執行。' }])
    // SPreset 的標記不留在任何條目的文字裡；四個 radio 組每組最多開一條
    expect(r.block!.entries.some((e) => e.text.includes('<<<|'))).toBe(false)
    const radio = new Map<string, number>()
    for (const e of r.block!.entries) if (e.group?.exclusive && e.on) radio.set(e.group.name, (radio.get(e.group.name) ?? 0) + 1)
    expect([...radio.values()].every((n) => n <= 1)).toBe(true)
    // LogUpload 的網址不在結果裡
    const raw = JSON.parse(readFileSync(MEOW, 'utf8'))
    expect(JSON.stringify(r)).not.toContain(raw.extensions.SPreset.LogUpload.url)
  })
})
