// M6 收尾邊界（cpp-tester-boundary）：私處的欄位 look.private 與身體細節 look.body 的值域（CHARACTER 1.1、1.2 節；DATA 第 8 節；不變式 1217～1221；M6-body）。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | P1 | look.private.text | 最多 60 個字（碼位）；超過只留前 60、報告 clamps | CHARACTER 1.2；不變式 1218 | 0（空字串不存）、1、59、60、61、200；表情符號（兩個 UTF-16 單位）60、61 個 |
// | P2 | 各組的值 | 清單上的值（陰蒂 4、陰唇 4、陰莖大小 4、陰莖類型 5、細節 9） | CHARACTER 1.2；不變式 1217 | 每一個值收得下；清單外（空字串、前後空白、數字、null）擋下 |
// | P3 | 性別與組 | 女性 vulva；男性、男娘、TS penis；扶他兩組 | 不變式 1217 | 五性別 × 兩組；空組 {} 也算寫了；undefined 不算 |
// | P4 | 舊格式 { options, text } | 只收這兩個欄位 | 不變式 1217（多了欄位擋下）、1220 | 舊格式夾帶別的欄位（B093） |
// | P5 | 性質 | 收得下的草稿 → normalizePrivate → 還是收得下、text ≤ 60；readPrivate 讀兩次一樣 | 不變式 1218、1220 | 隨機的合格草稿 |
// | B1 | look.body 的欄位值 | 十四個欄位、各自的清單（3～7 個值） | CHARACTER 1.2；M6-body | 每一個值收得下；清單外擋下；不在表上的欄位擋下 |
// | B2 | <欄位>_text | 最多 60 個字（碼位） | CHARACTER 1.2；BODY_TEXT_MAX | 59、60、61；不是字串擋下 |
// | B3 | 男性的胸 | 沒選補「平」，選了照選的 | CHARACTER 1.2 | male 空的、male 巨、female 空的 |
// | B4 | 性質 | 收得下的 body → normalizeBody → 還是收得下、每個 _text ≤ 60 | M6-body | 隨機的合格 body |

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { readFileSync } from 'node:fs'
import { GENDER_IDS } from '../../src'
import {
  BODY_FIELDS, BODY_FIELD_IDS, BODY_TEXT_MAX, PRIVATE_DETAILS, PRIVATE_GROUPS, PRIVATE_TEXT_MAX,
  bodyBlock, normalizeBody, normalizePrivate, privateBlock, privateGroupsOf, readPrivate,
} from '../../src/features/creation'

const A = (n: number) => '字'.repeat(n)
const E = (n: number) => '🍑'.repeat(n) // 一個碼位、兩個 UTF-16 單位

describe('邊界 P1：私處的補充 text（60 個碼位）', () => {
  it('0 不存；1、59、60 原樣、沒有提醒；61、200 只留 60 個字並提醒一筆（path look.private.text、from、to 60）', () => {
    expect(normalizePrivate({ text: '' })).toEqual({ value: undefined, notes: [] })
    for (const n of [1, 59, 60]) expect(normalizePrivate({ text: A(n) })).toEqual({ value: { text: A(n) }, notes: [] })
    for (const n of [61, 200]) {
      const r = normalizePrivate({ text: A(n) })
      expect(r.value).toEqual({ text: A(60) })
      expect(r.notes).toEqual([expect.objectContaining({ path: 'look.private.text', from: n, to: PRIVATE_TEXT_MAX, limit: PRIVATE_TEXT_MAX })])
    }
  })
  it('表情符號算一個字：60 個不截、61 個留 60 個（沒有切出半個字元）', () => {
    expect(normalizePrivate({ text: E(60) }).notes).toEqual([])
    const r = normalizePrivate({ text: E(61) })
    expect(r.value!.text).toBe(E(60))
    expect(Array.from(r.value!.text!).length).toBe(60)
    expect(r.value!.text!.length).toBe(120)
  })
  it('不 trim：只有空白的 text 照存；前後的空白算字數', () => {
    expect(normalizePrivate({ text: '   ' }).value).toEqual({ text: '   ' })
    const r = normalizePrivate({ text: ` ${A(59)} ` })
    expect(Array.from(r.value!.text!).length).toBe(60)
    expect(r.notes).toHaveLength(1)
  })
})

describe('邊界 P2、P3：各組的值、性別與組', () => {
  it('每一個清單上的值都收得下（扶他寫兩組）；清單外的擋下', () => {
    for (const key of ['penis', 'vulva'] as const) {
      const t = PRIVATE_GROUPS[key]
      for (const size of t.size) expect(privateBlock({ [key]: { size } }, 'futa')).toBeNull()
      for (const shape of t.shape) expect(privateBlock({ [key]: { shape } }, 'futa')).toBeNull()
      for (const bad of ['', ` ${t.size[0]}`, `${t.size[0]} `, 1, null, true]) expect(privateBlock({ [key]: { size: bad } }, 'futa')).toMatch(/沒有「.*」這個選項/)
    }
    for (const d of PRIVATE_DETAILS) expect(privateBlock({ detail: d }, 'female')).toBeNull()
    for (const bad of ['', '自然 ', 0, null]) expect(privateBlock({ detail: bad }, 'female')).toMatch(/細節沒有/)
  })
  it('跨組的值不通：陰蒂沒有「巨」、陰莖沒有「很大」', () => {
    expect(privateBlock({ vulva: { size: '巨' } }, 'female')).toBe('陰蒂的大小沒有「巨」這個選項。')
    expect(privateBlock({ penis: { size: '很大' } }, 'male')).toBe('陰莖的大小沒有「很大」這個選項。')
  })
  it('五種性別 × 兩組：只有屬於那個性別的組收得下；空組 {} 也算寫了；undefined 不算', () => {
    for (const g of GENDER_IDS) {
      for (const key of ['penis', 'vulva'] as const) {
        const ok = privateGroupsOf(g).includes(key)
        expect(privateBlock({ [key]: { size: PRIVATE_GROUPS[key].size[0] } }, g) === null).toBe(ok)
        expect(privateBlock({ [key]: {} }, g) === null).toBe(ok)
        expect(privateBlock({ [key]: undefined }, g)).toBeNull()
      }
    }
  })
  it('多了欄位擋下：組裡的 color、私處的 options 以外的鍵', () => {
    expect(privateBlock({ vulva: { size: '小', color: '粉' } }, 'female')).toBe('陰部那一組沒有「color」這個欄位。')
    expect(privateBlock({ smell: 'x' }, 'female')).toBe('私處沒有「smell」這個欄位。')
  })
})

describe('邊界 P4：舊格式 { options, text } 只收這兩個欄位（B093）', () => {
  it('現況（對照）：純舊格式照收、讀成新格式；舊格式不截斷', () => {
    expect(privateBlock({ options: ['光滑', '有痣'], text: 'x' }, 'female')).toBeNull()
    expect(normalizePrivate({ options: ['光滑', '有痣'], text: A(80) }).value).toEqual({ detail: '光滑', text: `有痣。${A(80)}` })
  })
  // 重現：tests/boundary/fixtures/B093-private-legacy-extra-keys.json（三個案例）；dev/bugs/2026-12-03-B093.md。已修（M6 收尾修正批・丙；ADR 0022 F9）。
  const B093 = JSON.parse(readFileSync(new URL('./fixtures/B093-private-legacy-extra-keys.json', import.meta.url), 'utf8')) as { cases: Array<{ gender: string; private: unknown; why: string }> }
  for (const c of B093.cases) {
    it(`B093：舊格式夾帶別的欄位要擋下（${c.why}）`, () => {
      expect(privateBlock(c.private, c.gender)).not.toBeNull()
    })
  }
  it('B093 修好之後：夾帶的鍵整份擋下，原因句寫出多的那個鍵（建角收下之前先過 privateBlock）', () => {
    expect(privateBlock(B093.cases[0]!.private, 'female')).toBe('私處沒有「penis」這個欄位。')
    expect(privateBlock(B093.cases[2]!.private, 'female')).toBe('私處沒有「smell」這個欄位。')
  })
})

const groupArb = (key: 'penis' | 'vulva') => fc.record({ size: fc.constantFrom(...PRIVATE_GROUPS[key].size), shape: fc.constantFrom(...PRIVATE_GROUPS[key].shape) }, { requiredKeys: [] })
const draftArb = fc.constantFrom(...GENDER_IDS).chain((gender) => fc.record({
  gender: fc.constant(gender),
  priv: fc.record({
    ...(privateGroupsOf(gender).includes('penis') ? { penis: groupArb('penis') } : {}),
    ...(privateGroupsOf(gender).includes('vulva') ? { vulva: groupArb('vulva') } : {}),
    detail: fc.constantFrom(...PRIVATE_DETAILS),
    text: fc.oneof(fc.string({ maxLength: 80 }), fc.string({ unit: 'grapheme', maxLength: 80 })),
  }, { requiredKeys: [] }),
}))

describe('邊界 P5：性質', () => {
  it('合格的草稿 → normalizePrivate：結果還是收得下、text ≤ 60 個碼位、有截斷才有提醒；readPrivate 讀兩次一樣；不改傳進來的', () => {
    fc.assert(fc.property(draftArb, ({ gender, priv }) => {
      expect(privateBlock(priv, gender)).toBeNull()
      const before = JSON.stringify(priv)
      const { value, notes } = normalizePrivate(priv)
      expect(JSON.stringify(priv)).toBe(before)
      if (value) {
        expect(privateBlock(value, gender)).toBeNull()
        if (value.text !== undefined) expect(Array.from(value.text).length).toBeLessThanOrEqual(PRIVATE_TEXT_MAX)
        expect(readPrivate(readPrivate(value))).toEqual(readPrivate(value))
      }
      const long = typeof priv.text === 'string' && Array.from(priv.text).length > PRIVATE_TEXT_MAX
      expect(notes.length).toBe(long ? 1 : 0)
    }), { numRuns: 400 })
  })
})

describe('邊界 B1～B3：look.body 的值域', () => {
  it('十四個欄位、每一個清單上的值都收得下；清單外、不在表上的欄位擋下', () => {
    expect(BODY_FIELD_IDS).toHaveLength(14)
    for (const f of BODY_FIELD_IDS) {
      for (const v of BODY_FIELDS[f]) expect(bodyBlock({ [f]: v })).toBeNull()
      for (const bad of ['', `${BODY_FIELDS[f][0]} `, 0, null, undefined]) expect(bodyBlock({ [f]: bad })).toMatch(/沒有「.*」這個選項/)
    }
    expect(bodyBlock({ bust: '大' })).toBe('身體細節沒有「bust」這個欄位。')
    expect(bodyBlock({ text: 'x' })).toBe('身體細節沒有「text」這個欄位。')
    expect(bodyBlock({ nope_text: 'x' })).toBe('身體細節沒有「nope_text」這個欄位。')
  })
  it('<欄位>_text：59、60 原樣；61 只留 60 並提醒一筆；不是字串擋下；空字串照存', () => {
    for (const n of [59, 60]) expect(normalizeBody({ hip_shape_text: A(n) }, 'female')).toEqual({ body: { hip_shape_text: A(n) }, notes: [] })
    const r = normalizeBody({ hip_shape_text: E(61) }, 'female')
    expect(r.body).toEqual({ hip_shape_text: E(60) })
    expect(r.notes).toEqual([expect.objectContaining({ path: 'look.body.hip_shape_text', from: 61, to: BODY_TEXT_MAX })])
    expect(bodyBlock({ hip_shape_text: 3 })).toBe('臀的形狀的補充要是一段字。')
    expect(bodyBlock({ hip_shape_text: '' })).toBeNull()
  })
  // M7-ts-body：預設照 GENDER_BODY_DEFAULTS（男性補胸「平」與臉「偏陽剛」、男娘補胸「平」）；normalizeBody 只補預設，不查表（查表在建角第 1 步）
  it('男性沒選胸與臉補「平」與「偏陽剛」、選了照選的；男娘補胸「平」；女性、TS、扶他不補', () => {
    expect(normalizeBody(undefined, 'male').body).toEqual({ bust_size: '平', face_gender: '偏陽剛' })
    expect(normalizeBody({ bust_size: '巨' }, 'male').body).toEqual({ bust_size: '巨', face_gender: '偏陽剛' })
    expect(normalizeBody(undefined, 'femboy').body).toEqual({ bust_size: '平' })
    for (const g of GENDER_IDS.filter((x) => x !== 'male' && x !== 'femboy')) expect(normalizeBody(undefined, g).body).toBeUndefined()
  })
})

const bodyArb = fc.record(Object.fromEntries(BODY_FIELD_IDS.flatMap((f) => [
  [f, fc.constantFrom(...BODY_FIELDS[f])],
  [`${f}_text`, fc.string({ unit: 'grapheme', maxLength: 70 })],
])) as Record<string, fc.Arbitrary<string>>, { requiredKeys: [] })

describe('邊界 B4：性質', () => {
  it('合格的 body（任意性別）→ normalizeBody：還是收得下、每個 _text ≤ 60 個碼位、欄位的值不動、提醒數 ＝ 超過的 _text 數', () => {
    fc.assert(fc.property(bodyArb, fc.constantFrom(...GENDER_IDS), (body, gender) => {
      expect(bodyBlock(body)).toBeNull()
      const { body: out, notes } = normalizeBody(body as never, gender)
      if (out) expect(bodyBlock(out)).toBeNull()
      let over = 0
      for (const [k, v] of Object.entries(body as Record<string, string>)) {
        if (k.endsWith('_text')) {
          if (Array.from(v).length > BODY_TEXT_MAX) over++
          expect(Array.from((out as Record<string, string>)[k]!).length).toBeLessThanOrEqual(BODY_TEXT_MAX)
        } else expect((out as Record<string, string>)[k]).toBe(v)
      }
      expect(notes).toHaveLength(over)
    }), { numRuns: 300 })
  })
})
