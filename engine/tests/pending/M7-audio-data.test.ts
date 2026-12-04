// 驗收測試：dev/work/M7-audio-data.md（M7-plan 第 46 張，聲音線第二張）。內建的聲音對照（介面音與音效全部是合成音；音樂與環境音不寫）與聲音規則。
// 規格：docs/art/AUDIO.md 第 2、5 節；DATA 第 17 節；dev/work/M7-audio-core.md；DECISIONS「M7 第四批裁決」Q41（音效先用合成音、音樂先不放）、Q43（預設音量）。
// 工單做完之前照預期失敗（engine/data 還沒有 audio_asset、audio_rule，也沒有 SOURCES_M7_AUDIO）。完成後搬到 tests/data/M7-audio-data.test.ts。
// 跑法：npx vitest run --config vitest.pending.config.ts tests/pending/M7-audio-data.test.ts
import { describe, expect, it } from 'vitest'
import { BASE_PACK, CORE_PACK, RULES_PACK, SOURCES_M7_AUDIO } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import type { AudioAssetEntry, ContentEntry } from '../../src'
import {
  AUDIO_ASSET_KIND, AUDIO_RULE_KIND, AUDIO_SLOTS, BEAT_SLOTS, DEFAULT_AUDIO_RULE, Game, REPORT_SLOTS, ROLL_SLOTS, SYNTH_PREFIX, SYNTH_PRESETS,
  audioRuleOf, createKernel,
} from '../../src'
import { allFeatures } from '../../src/features'
import { consistencyText, schemaConsistency } from '../../src/testkit'

const assets = (): AudioAssetEntry[] => (CORE_PACK.content[AUDIO_ASSET_KIND] ?? []) as AudioAssetEntry[]
const byId = (): Map<string, AudioAssetEntry> => new Map(assets().map((a) => [a.id, a]))
const srcList = (a: AudioAssetEntry): string[] => (Array.isArray(a.src) ? a.src : [a.src])
const presetOf = (id: string): string => {
  const a = byId().get(id)
  if (!a) throw new Error(`沒有 ${id}`)
  return srcList(a)[0]!.slice(SYNTH_PREFIX.length)
}
const beatTargets = (): string[] => Object.values(BEAT_SLOTS).flatMap((row) => (typeof row === 'string' ? [row] : row ? [...row.cases.map((c) => c.slot), row.else] : [])).filter((x): x is string => x !== null)

describe('M7-audio-data：內建的聲音對照', () => {
  it('介面音與音效的每一槽剛好一筆，全部是一個合成音（synth:<名字>，名字在 SYNTH_PRESETS）；音樂與環境音、四族都不寫', () => {
    const want = AUDIO_SLOTS.filter((s) => s.channel === 'ui' || s.channel === 'sfx').map((s) => s.id).sort()
    const ids = assets().map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual(want)
    for (const a of assets()) {
      const src = srcList(a)
      expect(src, a.id).toHaveLength(1)
      expect(src[0]!.startsWith(SYNTH_PREFIX), a.id).toBe(true)
      expect(SYNTH_PRESETS as readonly string[], a.id).toContain(src[0]!.slice(SYNTH_PREFIX.length))
    }
  })

  it('每一筆都有中文的 name（世界編輯器與設定頁列出來的名字）', () => {
    expect(assets().length).toBeGreaterThan(0)
    for (const a of assets()) {
      const name = (a as ContentEntry & { name?: unknown }).name
      expect(typeof name === 'string' && /[一-鿿]/.test(name), a.id).toBe(true)
    }
  })

  it('不是合成音的內建素材一定寫授權，而且只收 CC0、CC BY、買斷或 AI 服務的條款（不收 NC、ND；Q41）。世界包與玩家的檔不查：這一條只管我們自己的資料', () => {
    for (const a of assets()) {
      if (srcList(a).every((s) => s.startsWith(SYNTH_PREFIX))) continue
      expect(a.license?.name, a.id).toBeTruthy()
      expect(a.license!.name, a.id).not.toMatch(/\b(NC|ND)\b/)
    }
  })

  it('聽得出不同：成對的槽不用同一個合成音；同一個合成音最多用在 4 槽', () => {
    const pairs: Array<[string, string]> = [
      ['sfx_victory', 'sfx_defeat'], ['sfx_check_success', 'sfx_check_fail'], ['sfx_check_critical', 'sfx_check_success'], ['sfx_check_fumble', 'sfx_check_fail'],
      ['sfx_hit', 'sfx_crit'], ['sfx_hit', 'sfx_miss'], ['sfx_coin', 'sfx_pay'], ['sfx_down', 'sfx_ally_down'], ['ui_confirm', 'ui_cancel'], ['ui_click', 'ui_error'],
      ['sfx_cover_hit', 'sfx_cover_break'], ['sfx_net_trace', 'sfx_net_located'], ['sfx_heal', 'sfx_status'],
    ]
    for (const [a, b] of pairs) expect(presetOf(a), `${a} 與 ${b}`).not.toBe(presetOf(b))
    const uses = new Map<string, number>()
    for (const a of assets()) uses.set(presetOf(a.id), (uses.get(presetOf(a.id)) ?? 0) + 1)
    for (const [p, n] of uses) expect(n, p).toBeLessThanOrEqual(4)
  })

  it('聲音規則：一筆 default，數字等於 DEFAULT_AUDIO_RULE（Q43 的音量：總 0.8、音樂 0.6、音效 0.8、介面 0.5、環境 0.6）', () => {
    const rules = CORE_PACK.content[AUDIO_RULE_KIND] ?? []
    expect(rules.map((r) => r.id)).toEqual(['default'])
    const k = createKernel(allFeatures())
    k.content.loadPack(CORE_PACK)
    expect(audioRuleOf(k.content)).toEqual(DEFAULT_AUDIO_RULE)
  })

  it('兩種都在規則包（可蓋）、不在基本世界；整包載得進去', () => {
    expect(RULES_PACK.content[AUDIO_ASSET_KIND]?.length).toBe(assets().length)
    expect(RULES_PACK.content[AUDIO_RULE_KIND]?.length).toBe(1)
    expect(BASE_PACK.content[AUDIO_ASSET_KIND]).toBeUndefined()
    expect(BASE_PACK.content[AUDIO_RULE_KIND]).toBeUndefined()
    const k = createKernel(allFeatures())
    expect(() => k.content.loadPack(CORE_PACK)).not.toThrow()
  })

  it('欄位表照真的資料過得了（一致性 (f)）', () => {
    expect(assets().length).toBeGreaterThan(0)
    const k = createKernel(allFeatures())
    for (const kind of [AUDIO_ASSET_KIND, AUDIO_RULE_KIND]) {
      expect(schemaConsistency(k, kind, FIELD_TABLES[kind], CORE_PACK.content[kind] ?? []).map(consistencyText), kind).toEqual([])
    }
  })

  it('出處：SOURCES_M7_AUDIO 寫了兩種（合成音是暫定，等之後換成真的音檔）', () => {
    expect(Object.keys(SOURCES_M7_AUDIO).sort()).toEqual(['audio_asset', 'audio_rule'])
    for (const v of Object.values(SOURCES_M7_AUDIO)) expect(v).toMatch(/暫定/)
  })

  it('裝了全部功能、載入內建資料：固定表推得出來的每一槽都有聲音；音樂與環境音的槽都是空的', () => {
    const game = new Game({ features: allFeatures(), content: [CORE_PACK] })
    const m = game.audio.manifest()
    const slots = new Map(m.slots.map((s) => [s.id, s]))
    for (const id of [...beatTargets(), ...Object.values(ROLL_SLOTS), ...REPORT_SLOTS.map((r) => r.slot)]) {
      expect(slots.get(id)?.asset?.src[0]?.startsWith(SYNTH_PREFIX), id).toBe(true)
    }
    for (const s of m.slots) {
      if (s.channel === 'bgm' || s.channel === 'amb') expect(s.asset, s.id).toBeNull()
      else expect(s.asset, s.id).not.toBeNull()
      if (s.asset) expect(s.pack, s.id).toBe('core')
    }
    expect(m.credits).toEqual([])
    expect(m.rule).toEqual(DEFAULT_AUDIO_RULE)
  })
})
