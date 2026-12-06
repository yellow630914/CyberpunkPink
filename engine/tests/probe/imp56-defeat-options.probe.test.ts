// 探針（IMP-56 C）：戰敗事件每一個版本展開之後（flatStages：inherit、swap、patch、more）每一段的選項數不能超過 4。
// 唯讀：只讀 engine/packs/base/pack.json，不改 engine/src。
// 跑法：cd engine && npx vitest run tests/probe/imp56-defeat-options.probe.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { flatStages, normalVersion } from '../../src/features/defeat/body'

const PACK = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { defeat_event: Array<Record<string, unknown>> } }

describe('IMP-56 戰敗事件選項數', () => {
  it('每個版本展開之後每一段 ≤ 4 個選項、展開得開', () => {
    const bad: string[] = []
    let versions = 0
    for (const raw of PACK.content.defeat_event) {
      const entry = raw as never as { id: string; versions: Record<string, unknown> }
      for (const [vid, v] of Object.entries(entry.versions ?? {})) {
        if (typeof v !== 'object' || v === null || normalVersion(v as never).stages === undefined) continue
        versions++
        const flat = flatStages(entry as never, vid)
        if (typeof flat === 'string') { bad.push(`${entry.id}.${vid}：${flat}`); continue }
        flat.forEach((s, i) => { if (s.options.length > 4 || s.options.length === 0) bad.push(`${entry.id}.${vid}.stages[${i}]：${s.options.length} 個選項`) })
      }
    }
    console.log(`defeat_event ${PACK.content.defeat_event.length} 筆、有自己段落的版本 ${versions} 個；問題 ${bad.length}`)
    for (const b of bad) console.log(b)
    expect(bad).toEqual([])
  })
})
