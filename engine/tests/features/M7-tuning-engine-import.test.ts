// M7-tuning-engine 給轉換器的驗收（pending；交 IMP，dev/work/M7-tuning-engine.md 第 4.1 節）。
// 引擎這一半已經做完（dev/adr/0059）：有人在看（watched、audience:n）、豔名加倍（fame_double）、指定的人（target、$target、assist_vs.、docility_vs.）、
// 替他擋傷害（guard_target）、冰后的抵抗標籤（resist_lure、resist_lace）與兩個開關（no_intimacy_anchor、afterglow_none）、
// 共鳴的情境（carry、mech_active、ally_near）與搭檔過載（partner_overload）、反面的被動效果（cons）都有了。
// 這裡驗轉換器的產出（tools/import/out/tuning.pack.json）照 LEWD_SYSTEM 第 4 節第 1～10 條寫。轉換器改完、重跑之後這個檔全綠，搬到 tests/data/。
//
// 要做的（tools/import/tuning.py、dict/tuning_effects.json）：
// - dict 的每一筆多兩個可以寫的欄位：target（'person'｜'ally'）、cons（反面的被動效果，陣列）；tuning.py 有寫就照抄進產出（沒寫不出現）。
// - 聚光、忠犬、冰后、共鳴四筆照下面的 EXPECTED 寫，gaps 拿掉已經寫得出來的那幾句（忠犬「他死了或背叛時沉溺大漲」是事件的效果，可以留著）。
// - 「最後一段」的 EXPECTED 本身載得進引擎（現在就綠）：數字或寫法要改，先改這裡、確認綠，再改 dict。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CORE_PACK } from '../../data'
import { Game } from '../../src'
import type { ContentPack } from '../../src'
import { allFeatures } from '../../src/features'
import { runCli } from '../../scripts/check-pack'

type Rec = Record<string, unknown>
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const ENGINE = fileURLToPath(new URL('../../', import.meta.url))
const PACK_PATH = `${ROOT}tools/import/out/tuning.pack.json`
/**
 * 0ew-3 起載入時多兩句「入口在守衛視線裡」（fixer/reach.ts 的 sightWarnings；SITES 12.5 節、COMMISSIONS 第 9 節）：
 * 暫定世界（engine/data 的 BASE_PACK，--fill-legacy 補進來的就是它）有兩張圖的入口進圖那一格真的在守衛看得到的地方——
 * map_office_small 的二樓窗（E1）落地那一格就在主管室門口（G1）旁邊、map_club 的正門（E4）裡面就站著正門的守衛（G2）。
 * 改資料屬於 0ew-4；改完之後這兩句會消失，這裡跟著改回 0 個警告。
 */
const SIGHT_WARNINGS_0EW4 = ['special_map/map_office_small：圖頁 office 的入口 E1 在 G1 的視線裡', 'special_map/map_club：圖頁 dance 的入口 E4 在 G2 的視線裡']
const UNRESOLVED_PATH = `${ROOT}tools/import/out/tuning.unresolved.json`

const pack = (): { content: { tuning: Rec[] } } => JSON.parse(readFileSync(PACK_PATH, 'utf8'))
const tuning = (id: string): Rec => {
  const t = pack().content.tuning.find((x) => x.id === id)
  if (!t) throw new Error(`轉換器的產出沒有 ${id}`)
  return t
}
/** 只比機制的欄位（id、name、desc 由表讀，這裡不鎖句子） */
const mech = (t: Rec): Rec => ({ target: t.target, effects: t.effects ?? [], cons: t.cons ?? [], flags: [...((t.flags as string[] | undefined) ?? [])].sort() })

/** LEWD_SYSTEM 第 4 節第 1～10 條（總指揮暫定）的寫法。flags 照字母序比。 */
const EXPECTED: Record<string, Rec> = {
  // 第 1～4 條：被注視 +2（直播冷清、人群中、地下室與 live house）、級距 1 +3（直播熱、劇場）、級距 2 +4（直播爆、祭典、巨蛋）；
  // audience:1、audience:2 是累加式的標籤，三筆各對上就各加一次，最多 +4。沒人看定力 −2；豔名每次上升 ×2
  tn_spotlight: {
    target: undefined,
    effects: [{ check: { tags: ['watched'] }, amount: 2 }, { check: { tags: ['audience:1'] }, amount: 1 }, { check: { tags: ['audience:2'] }, amount: 1 }],
    cons: [{ check: { skills: ['composure'] }, amount: -2, if: [{ kind: 'not', of: { kind: 'watched' } }] }],
    flags: ['fame_double'],
  },
  // 第 5 條：安裝時指定一個人。協力他 +4（一般 +2，assist_vs 多 2）、你對他擲的檢定 +4（只寫 vs）、每一輪給他一層護衛；反面：對他的馴化 +30
  tn_loyal_dog: {
    target: 'person',
    effects: [{ stat: 'assist_vs.$target', amount: 2 }, { check: { vs: '$target' }, amount: 4 }],
    cons: [{ stat: 'docility_vs.$target', amount: 30 }],
    flags: ['guard_target'],
  },
  // 第 6～8 條：誘惑與勸降（resist_lure）、粉蕾絲（resist_lace）寫成同一筆（一筆只要對上一個標籤就算、只算一次：被粉蕾絲誘惑時 +4，不是 +8）；
  // 沉溺不容易上升（sink_resist，原有）；親密關係不降低沉溺、餘韻沒有正面效果
  tn_ice_queen: {
    target: undefined,
    effects: [{ check: { tags: ['resist_lure', 'resist_lace'] }, amount: 4 }],
    cons: [],
    flags: ['afterglow_none', 'no_intimacy_anchor', 'sink_resist'],
  },
  // 第 9～10 條：安裝時指定一名隊友（搭檔）。帶潛、被帶潛時在內海的檢定 +2；開著機甲時操縱與同步 +2；和搭檔同一場、相鄰時命中 +2；搭檔過載時自己受一半
  tn_resonance: {
    target: 'ally',
    effects: [
      { check: { tags: ['carry'] }, amount: 2 },
      { check: { skills: ['piloting', 'sync'] }, amount: 2, if: [{ kind: 'mech_active' }] },
      { mod: 'hit', amount: 2, if: [{ kind: 'ally_near', who: '$target' }] },
    ],
    cons: [],
    flags: ['partner_overload'],
  },
}

describe('M7-tuning-engine（轉換器）：四筆寫不出來的調校寫得出了（LEWD_SYSTEM 第 4 節第 1～10 條）', () => {
  for (const id of Object.keys(EXPECTED)) {
    it(`${id}：target、effects、cons、flags 照 EXPECTED`, () => {
      expect(mech(tuning(id))).toEqual(EXPECTED[id])
    })
  }

  it('沒有 target、cons 的不寫這兩個欄位（不寫 null、空陣列）', () => {
    for (const t of pack().content.tuning) {
      if ('target' in t) expect(['person', 'ally']).toContain(t.target)
      if ('cons' in t) expect((t.cons as unknown[]).length).toBeGreaterThan(0)
    }
  })

  it('unresolved：聚光、冰后、共鳴沒有 engine-gap；忠犬只剩事件的那一句（他死了或背叛時沉溺大漲）', () => {
    const rows = (JSON.parse(readFileSync(UNRESOLVED_PATH, 'utf8')) as { unresolved: Rec[] }).unresolved.filter((r) => r.class === 'engine-gap')
    for (const id of ['tn_spotlight', 'tn_ice_queen', 'tn_resonance']) expect(rows.filter((r) => r.id === id).map((r) => r.reason)).toEqual([])
    const dog = rows.filter((r) => r.id === 'tn_loyal_dog').map((r) => String(r.reason))
    expect(dog.every((r) => r.includes('事件') && !r.includes('指定的人'))).toBe(true)
  })

  it('check-pack（--fill-legacy）0 錯；警告只有暫定世界入口在守衛視線裡那兩句（0ew-4 改資料後是 0）', () => {
    const r = runCli(['--fill-legacy', '--compact', PACK_PATH], ENGINE)
    const report = JSON.parse(r.stdout) as { errorCount: number; warningCount: number; errors: Array<{ msg: string }>; warnings: Array<{ msg: string }> }
    expect(report.errors.map((e) => e.msg)).toEqual([])
    expect(report.warnings.map((w) => w.msg)).toEqual(SIGHT_WARNINGS_0EW4)
    expect([report.errorCount, report.warningCount, r.code]).toEqual([0, SIGHT_WARNINGS_0EW4.length, 0])
  })
})

describe('M7-tuning-engine（轉換器）：EXPECTED 本身載得進引擎（現在就綠；改數字先改這裡）', () => {
  it('四筆照 EXPECTED 組成 tuning，allFeatures ＋ CORE_PACK 載入沒有問題', () => {
    const entries = Object.entries(EXPECTED).map(([id, m]) => ({
      id, name: id, desc: '測試。', effects: m.effects,
      ...(m.target ? { target: m.target } : {}), ...((m.cons as unknown[]).length ? { cons: m.cons } : {}), flags: m.flags,
    }))
    const extra = { id: 'tuning_engine_expected', content: { tuning: entries } } as unknown as ContentPack
    expect(() => new Game({ features: allFeatures(), content: [CORE_PACK, extra] })).not.toThrow()
  })
})
