// 驗收：dev/work/M6-private-fields.md（cpp-feature）。規格：CHARACTER 1.1 節「身體」最後一列、1.2 節「私處的欄位」；DATA 第 8 節。
// 內容一律用測試自帶的最小假資料（MINI_PACK）；建角用 creation。

import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { CONTENT_TAG_INTIMATE_BODY, GENDER_IDS } from '../../src'
import type { CreationDraft } from '../../src/features/creation'
import {
  BODY_FIELDS, PRIVATE_DETAILS, PRIVATE_GROUPS, PRIVATE_TEXT_MAX,
  adultLookText, bodyText, buildCreationReport, creationBlocks, creationFeature, creationLook, lookBlock, normalizePrivate, privateBlock, privateGroupsOf, privateOf, privateOptions, privateText, readPrivate,
} from '../../src/features/creation'
import { makeGame } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

const setup = (rules: Record<string, unknown> = {}): Game => makeGame({ scenario: 'beforeCreation', features: [creationFeature], content: [MINI_PACK], patch: { rules: rules as never } }).game

const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
  ...over,
})

const lookOf = (g: Game): Record<string, unknown> => (g.state.actors.pc!.ext.profile as { look: Record<string, unknown> }).look
const create = (over: Partial<CreationDraft> = {}, rules: Record<string, unknown> = {}) => {
  const g = setup(rules)
  const reports = g.commit(buildCreationReport(g.k, g.state, draft(over)))
  return { g, report: reports[0]! }
}
const reasonOf = (look: unknown, gender: string): string | undefined => {
  const g = setup()
  return creationBlocks(g.k, g.state, draft({ gender, look: look as never }))[0]?.reason
}

/** 各性別一條收得下的私處。 */
const VULVA = { size: '大', shape: '微微露出' }
const PENIS = { size: '巨', shape: '上翹' }
const ONE: Record<string, Record<string, unknown>> = {
  female: { vulva: VULVA, detail: '光滑', text: '有一顆痣。' },
  male: { penis: PENIS, detail: '自然' },
  femboy: { penis: { size: '小', shape: '細長' }, detail: '剃得乾乾淨淨' },
  trans_f: { penis: { size: '中', shape: '包皮蓋著' }, detail: '做過的（換了的）' },
  futa: { penis: PENIS, vulva: VULVA, detail: '私處有光紋刺青', text: '兩組都有。' },
}

describe('M6-private-fields：選項表（CHARACTER 1.2 節）', () => {
  it('四張清單照設計書的字與順序；細節九個；補充 60 字', () => {
    expect(PRIVATE_GROUPS.vulva.size).toEqual(['小', '中', '大', '很大'])
    expect(PRIVATE_GROUPS.vulva.shape).toEqual(['小而緊閉', '微微露出', '花瓣狀', '豐厚'])
    expect(PRIVATE_GROUPS.penis.size).toEqual(['小', '中', '大', '巨'])
    expect(PRIVATE_GROUPS.penis.shape).toEqual(['直', '上翹', '粗短', '細長', '包皮蓋著'])
    expect(PRIVATE_DETAILS).toEqual(['剃得乾乾淨淨', '修成一小撮', '自然', '毛很多', '雷射除過毛', '光滑', '私處有光紋刺青', '私密義體（感官強化）', '做過的（換了的）'])
    expect(PRIVATE_DETAILS).not.toContain('扶他：陰莖之下還有一道縫')
    expect(PRIVATE_TEXT_MAX).toBe(60)
    for (const t of Object.values(PRIVATE_GROUPS)) {
      expect(new Set(t.size).size).toBe(t.size.length)
      expect(new Set(t.shape).size).toBe(t.shape.length)
    }
  })

  it('性別有哪幾組：女性 vulva、男性／男娘／TS 只有 penis、扶他兩組（陰莖在前）、沒有性別當女性', () => {
    expect(privateGroupsOf('female')).toEqual(['vulva'])
    for (const g of ['male', 'femboy', 'trans_f']) expect(privateGroupsOf(g)).toEqual(['penis'])
    expect(privateGroupsOf('futa')).toEqual(['penis', 'vulva'])
    expect(privateGroupsOf('')).toEqual(['vulva'])
    expect(privateGroupsOf(undefined)).toEqual(['vulva'])
    expect(GENDER_IDS.every((g) => privateGroupsOf(g).length >= 1)).toBe(true)
  })
})

describe('M6-private-fields：五種性別各一條收得下', () => {
  for (const gender of GENDER_IDS) {
    it(`${gender}：建角收下、原樣存進 actor.ext.profile.look.private、存讀之後還在`, () => {
      const priv = ONE[gender]!
      const d = draft({ gender, look: { hair: '黑色短髮', private: priv as never } })
      const g = setup()
      expect(creationBlocks(g.k, g.state, d)).toEqual([])
      const before = JSON.stringify(d)
      g.commit(buildCreationReport(g.k, g.state, d))
      expect(JSON.stringify(d)).toBe(before)
      expect(lookOf(g).private).toEqual(priv)
      expect(lookOf(g).hair).toBe('黑色短髮')
      expect(g.load(g.save())).toBeNull()
      expect(lookOf(g).private).toEqual(priv)
      expect(privateOf(g.state, 'pc')).toEqual(priv)
    })
  }

  it('扶他兩組都收（缺一組、缺一格也行）；每一格都可以只寫一部分', () => {
    for (const priv of [{ penis: { size: '大' } }, { vulva: { shape: '豐厚' } }, { penis: { shape: '直' }, vulva: { size: '小' } }, { detail: '自然' }, { text: '只有補充' }]) {
      expect(reasonOf({ private: priv }, 'futa')).toBeUndefined()
    }
  })

  it('什麼都沒選（或全是空的）：不存 private', () => {
    for (const priv of [{}, { text: '' }, { penis: {} }, { vulva: { size: undefined } }]) {
      const { g } = create({ gender: 'futa', look: { hair: '黑色短髮', private: priv as never } })
      expect(lookOf(g)).toEqual({ hair: '黑色短髮' })
    }
    expect(lookOf(create({ look: { hair: '黑色短髮' } }).g)).toEqual({ hair: '黑色短髮' })
  })
})

describe('M6-private-fields：錯性別的組與不在清單裡的值擋下並說原因', () => {
  it('女性沒有陰莖那一組；男性、男娘、TS 沒有陰部那一組；擋在第 1 步', () => {
    expect(reasonOf({ private: { penis: { size: '小' } } }, 'female')).toBe('女性沒有陰莖那一組。')
    expect(reasonOf({ private: { vulva: { size: '小' } } }, 'male')).toBe('男性沒有陰部那一組。')
    expect(reasonOf({ private: { vulva: { size: '小' } } }, 'femboy')).toBe('男娘沒有陰部那一組。')
    expect(reasonOf({ private: { vulva: { size: '小' } } }, 'trans_f')).toBe('TS沒有陰部那一組。')
    const g = setup()
    expect(creationBlocks(g.k, g.state, draft({ look: { private: { penis: { size: '小' } } } as never }))).toEqual([{ step: 'basics', reason: '女性沒有陰莖那一組。' }])
    // 空的組也算寫了；undefined 不算
    expect(reasonOf({ private: { penis: {} } }, 'female')).toBe('女性沒有陰莖那一組。')
    expect(reasonOf({ private: { penis: undefined } }, 'female')).toBeUndefined()
    // 擋下就整份不收
    expect(() => buildCreationReport(g.k, g.state, draft({ look: { private: { penis: { size: '小' } } } as never }))).toThrow('女性沒有陰莖那一組。')
  })

  it('值不在清單裡：說是哪一格、哪一個值（陰蒂的大小沒有「巨」）', () => {
    expect(reasonOf({ private: { vulva: { size: '巨' } } }, 'female')).toBe('陰蒂的大小沒有「巨」這個選項。')
    expect(reasonOf({ private: { vulva: { shape: '直' } } }, 'female')).toBe('陰唇的類型沒有「直」這個選項。')
    expect(reasonOf({ private: { penis: { size: '很大' } } }, 'male')).toBe('陰莖的大小沒有「很大」這個選項。')
    expect(reasonOf({ private: { penis: { shape: '花瓣狀' } } }, 'male')).toBe('陰莖的類型沒有「花瓣狀」這個選項。')
    expect(reasonOf({ private: { penis: { size: 3 } } }, 'male')).toBe('陰莖的大小沒有「3」這個選項。')
    expect(reasonOf({ private: { detail: '扶他：陰莖之下還有一道縫' } }, 'futa')).toBe('私處的細節沒有「扶他：陰莖之下還有一道縫」這個選項。')
    expect(reasonOf({ private: { detail: 'shaved' } }, 'female')).toBe('私處的細節沒有「shaved」這個選項。')
    // 同一個詞在另一組合法：值照那一組的清單
    expect(reasonOf({ private: { penis: { size: '大' }, vulva: { size: '很大' } } }, 'futa')).toBeUndefined()
    expect(reasonOf({ private: { penis: { size: '很大' }, vulva: { size: '很大' } } }, 'futa')).toBe('陰莖的大小沒有「很大」這個選項。')
  })

  it('格式不對：不是物件、多了欄位、補充不是字串', () => {
    expect(privateBlock('剃得很乾淨')).toBe('私處的外觀格式不對。')
    expect(privateBlock(['a'])).toBe('私處的外觀格式不對。')
    expect(privateBlock(null)).toBe('私處的外觀格式不對。')
    expect(privateBlock({ color: '紅' })).toBe('私處沒有「color」這個欄位。')
    expect(privateBlock({ penis: '大' }, 'male')).toBe('陰莖那一組的格式不對。')
    expect(privateBlock({ penis: { length: 3 } }, 'male')).toBe('陰莖那一組沒有「length」這個欄位。')
    expect(privateBlock({ text: 5 })).toBe('私處的補充要是一段字。')
    expect(privateBlock(undefined)).toBeNull()
    // 沒給性別（或性別不認得）只查格式與值，不查組
    expect(privateBlock({ penis: { size: '大' }, vulva: { size: '大' } })).toBeNull()
    expect(privateBlock({ penis: { size: '大' } }, 'robot')).toBeNull()
    expect(lookBlock({ private: { penis: { size: '大' } } } as never, 'female')).toBe('女性沒有陰莖那一組。')
    expect(lookBlock({ private: { penis: { size: '大' } } } as never)).toBeNull()
  })

  it('原型鍵與怪值不會穿過檢查', () => {
    expect(privateBlock(JSON.parse('{"__proto__":{"x":1}}'))).toBe('私處沒有「__proto__」這個欄位。')
    expect(privateBlock({ penis: { size: 'constructor' } }, 'male')).toBe('陰莖的大小沒有「constructor」這個選項。')
    expect(privateBlock({ detail: 'toString' })).toBe('私處的細節沒有「toString」這個選項。')
  })
})

describe('M6-private-fields：補充（text）照 look.body 的 _text 規則', () => {
  it('原樣存（不 trim、不篩選）；剛好 60 字不動；超過截斷到 60 字並在報告 clamps 提醒；字數照碼位算', () => {
    const odd = create({ look: { private: { vulva: { size: '小' }, text: '  前後有空白　<b>原樣</b> ' } } })
    expect((lookOf(odd.g).private as { text: string }).text).toBe('  前後有空白　<b>原樣</b> ')
    expect(odd.report.clamps).toBeUndefined()

    const exact = create({ look: { private: { text: '字'.repeat(PRIVATE_TEXT_MAX) } } })
    expect((lookOf(exact.g).private as { text: string }).text).toBe('字'.repeat(PRIVATE_TEXT_MAX))
    expect(exact.report.clamps).toBeUndefined()

    const over = create({ look: { private: { text: `${'字'.repeat(PRIVATE_TEXT_MAX)}多出來的` } } })
    expect((lookOf(over.g).private as { text: string }).text).toBe('字'.repeat(PRIVATE_TEXT_MAX))
    expect(over.report.clamps).toHaveLength(1)
    expect(over.report.clamps![0]).toMatchObject({ path: 'look.private.text', from: PRIVATE_TEXT_MAX + 4, to: PRIVATE_TEXT_MAX, limit: PRIVATE_TEXT_MAX })
    expect(over.report.clamps![0]!.notice).toBe('私處的補充超過 60 個字，只留前 60 個字。')

    const emoji = create({ look: { private: { text: '🙂'.repeat(PRIVATE_TEXT_MAX + 1) } } })
    expect((lookOf(emoji.g).private as { text: string }).text).toBe('🙂'.repeat(PRIVATE_TEXT_MAX))
  })

  it('和 look.body 的提醒各算各的，同一份報告兩邊都有', () => {
    const { report } = create({ look: { body: { bust_size_text: '字'.repeat(61) }, private: { text: '字'.repeat(61) } } })
    expect(report.clamps!.map((c) => c.path).sort()).toEqual(['look.body.bust_size_text', 'look.private.text'])
  })
})

describe('M6-private-fields：內容篩選關掉「身體的私密描寫」整份不寫', () => {
  const look = { hair: '黑色短髮', body: { bust_size: '大' }, private: { vulva: VULVA, detail: '光滑', text: '有一顆痣。' } }

  it('關掉：不寫私處，其他的外觀（含 look.body）照存，不算錯誤；開著：照寫', () => {
    const off = create({ look: look as never }, { contentOff: [CONTENT_TAG_INTIMATE_BODY] })
    expect(lookOf(off.g)).toEqual({ hair: '黑色短髮', body: { bust_size: '大' } })
    expect(JSON.stringify(off.g.state)).not.toContain('有一顆痣')
    expect(lookOf(create({ look: look as never }).g).private).toEqual(look.private)
  })

  it('關掉時不查私處（寫錯性別、超過字數也不擋、不提醒）；其他的外觀格式照擋', () => {
    const g = setup({ contentOff: [CONTENT_TAG_INTIMATE_BODY] })
    const wrong = { hair: '黑色短髮', private: { penis: { size: '巨' }, text: '字'.repeat(80) } }
    expect(creationBlocks(g.k, g.state, draft({ look: wrong as never }))).toEqual([])
    const reports = g.commit(buildCreationReport(g.k, g.state, draft({ look: wrong as never })))
    expect(reports[0]!.clamps).toBeUndefined()
    expect(lookOf(g)).toEqual({ hair: '黑色短髮' })
    const g2 = setup({ contentOff: [CONTENT_TAG_INTIMATE_BODY] })
    expect(creationBlocks(g2.k, g2.state, draft({ look: { hair: 3 } as never }))[0]!.reason).toBe('外觀的每一項都要是一段字。')
  })

  it('只有私處被關掉；關別的標籤不影響私處', () => {
    const { g } = create({ look: look as never }, { contentOff: ['ntr', 'blacktape'] })
    expect(lookOf(g).private).toEqual(look.private)
  })
})

describe('M6-private-fields：舊格式讀得回來（{ options, text } 讀成 { detail, text }，不丟字）', () => {
  it('舊詞條在新清單裡：第一個成為 detail；其餘與不在清單裡的放進 text 前面，用「、」連，和原本的 text 之間用「。」', () => {
    expect(readPrivate({ options: ['光滑'], text: '' })).toEqual({ detail: '光滑' })
    expect(readPrivate({ options: ['shaved'], text: '左邊有一顆痣。' })).toEqual({ text: 'shaved。左邊有一顆痣。' })
    expect(readPrivate({ options: ['剃得很乾淨', '自然', '光滑'], text: '有痣' })).toEqual({ detail: '自然', text: '剃得很乾淨、光滑。有痣' })
    expect(readPrivate({ options: ['剃得很乾淨'], text: '' })).toEqual({ text: '剃得很乾淨' })
    expect(readPrivate({ options: [], text: '' })).toEqual({})
    expect(readPrivate({ options: [], text: '只有補充' })).toEqual({ text: '只有補充' })
  })

  it('建角收舊格式的草稿：存成新格式；舊格式不截斷（截斷會丟字）；篩選關掉照樣不寫', () => {
    const old = create({ look: { hair: '黑色短髮', private: { options: ['剃得很乾淨', '雷射除過毛'], text: '左邊大腿內側有一顆小痣。' } } })
    expect(lookOf(old.g).private).toEqual({ detail: '雷射除過毛', text: '剃得很乾淨。左邊大腿內側有一顆小痣。' })
    expect(old.report.clamps).toBeUndefined()
    const long = create({ look: { private: { options: [], text: '字'.repeat(90) } } })
    expect((lookOf(long.g).private as { text: string }).text).toHaveLength(90)
    const off = create({ look: { hair: '黑色短髮', private: { options: ['剃得很乾淨'], text: '小痣' } } }, { contentOff: [CONTENT_TAG_INTIMATE_BODY] })
    expect(lookOf(off.g)).toEqual({ hair: '黑色短髮' })
    // 舊格式的型別不對還是擋
    expect(reasonOf({ private: { options: 'shaved', text: '' } }, 'female')).toBe('私處的外觀格式不對。')
    expect(reasonOf({ private: { options: ['a'] } }, 'female')).toBe('私處的外觀格式不對。')
  })

  it('舊存檔裡存的是舊格式：privateOf 讀成新格式，狀態本身不動；讀存檔之後一樣', () => {
    const { g } = create({ look: { hair: '黑色短髮' } })
    const prof = g.state.actors.pc!.ext.profile as { look: Record<string, unknown> }
    prof.look.private = { options: ['光滑', '剃得很乾淨'], text: '有痣' }
    const snapshot = JSON.stringify(g.state)
    expect(privateOf(g.state, 'pc')).toEqual({ detail: '光滑', text: '剃得很乾淨。有痣' })
    expect(JSON.stringify(g.state)).toBe(snapshot)
    expect(g.load(g.save())).toBeNull()
    expect(privateOf(g.state, 'pc')).toEqual({ detail: '光滑', text: '剃得很乾淨。有痣' })
    // 組字也一樣讀得到（不丟字）
    expect(privateText(prof.look.private, 'female')).toBe('私處：細節光滑（剃得很乾淨。有痣）。')
  })

  it('壞掉的存檔不崩：不是物件、值不在清單裡的略過、沒有這個人', () => {
    expect(readPrivate(undefined)).toEqual({})
    expect(readPrivate('x')).toEqual({})
    expect(readPrivate(null)).toEqual({})
    expect(readPrivate({ penis: { size: '很大', shape: '直' }, vulva: 'x', detail: '亂寫', text: 5 })).toEqual({ penis: { shape: '直' } })
    expect(readPrivate({ options: 'x', text: 3 })).toEqual({})
    const g = setup()
    expect(privateOf(g.state, 'pc')).toEqual({})
    expect(privateOf(g.state, '__proto__')).toEqual({})
  })

  it('normalizePrivate 不改傳進來的東西', () => {
    const raw = { penis: { size: '大' }, text: '字'.repeat(70) }
    const before = JSON.stringify(raw)
    const out = normalizePrivate(raw)
    expect(JSON.stringify(raw)).toBe(before)
    expect(out.value!.text).toHaveLength(60)
    expect(out.notes).toHaveLength(1)
    expect(normalizePrivate(undefined)).toEqual({ value: undefined, notes: [] })
  })
})

describe('M6-private-fields：組字（私處一句「大小、類型、細節。」接在 look.body 的描寫之後）', () => {
  it('一句：每一組「大小、類型」，之後細節，補充放最後的括號裡；陰莖在前', () => {
    expect(privateText(ONE.female, 'female')).toBe('私處：陰部陰蒂大、陰唇微微露出；細節光滑（有一顆痣。）。')
    expect(privateText(ONE.male, 'male')).toBe('私處：陰莖大小巨、類型上翹；細節自然。')
    expect(privateText(ONE.futa, 'futa')).toBe('私處：陰莖大小巨、類型上翹；陰部陰蒂大、陰唇微微露出；細節私處有光紋刺青（兩組都有。）。')
    expect(privateText({ penis: { shape: '直' } }, 'trans_f')).toBe('私處：陰莖類型直。')
    expect(privateText({ text: '只有補充' }, 'male')).toBe('私處：只有補充。')
    expect(privateText({ detail: '毛很多' }, 'female')).toBe('私處：細節毛很多。')
  })

  it('沒寫就是空字串；性別換了：不屬於當下性別的組保留在資料裡、不描寫', () => {
    expect(privateText(undefined, 'female')).toBe('')
    expect(privateText({}, 'futa')).toBe('')
    const both = ONE.futa
    expect(privateText(both, 'female')).toBe('私處：陰部陰蒂大、陰唇微微露出；細節私處有光紋刺青（兩組都有。）。')
    expect(privateText(both, 'male')).toBe('私處：陰莖大小巨、類型上翹；細節私處有光紋刺青（兩組都有。）。')
    expect(privateText({ penis: PENIS }, 'female')).toBe('')
    // 資料沒有被刪
    expect(readPrivate(both)).toEqual(both)
  })

  it('adultLookText：look.body 的描寫（bodyText）在前、私處一句在後；沒有 body 或沒有 private 各自略過', () => {
    const look = { hair: '黑色短髮', body: { bust_size: '大', bust_shape: '水滴' }, private: ONE.male }
    expect(adultLookText(look, 'male')).toBe(`${bodyText(look)}${privateText(ONE.male, 'male')}`)
    expect(adultLookText(look, 'male')).toBe('胸：大小大、類型水滴。私處：陰莖大小巨、類型上翹；細節自然。')
    expect(adultLookText({ hair: 'x', private: ONE.male }, 'male')).toBe('私處：陰莖大小巨、類型上翹；細節自然。')
    expect(adultLookText({ body: { bust_size: '大' } }, 'male')).toBe('胸：大小大。')
    expect(adultLookText(undefined)).toBe('')
    // 存檔裡的主角：用 look 與性別
    const { g } = create({ gender: 'futa', look: { body: { hip_size: '大' }, private: ONE.futa as never } })
    const pc = g.state.actors.pc!
    const stored = (pc.ext.profile as { look: unknown }).look
    expect(adultLookText(stored, pc.gender)).toBe(`臀：大小大。${privateText(ONE.futa, 'futa')}`)
  })

  it('一般的外觀不組私處（bodyText 不含私處）', () => {
    expect(bodyText({ body: { bust_size: '大' }, private: ONE.male })).toBe('胸：大小大。')
    expect(BODY_FIELDS.bust_size).toContain('大')
  })
})

describe('M6-private-fields：creationLook(...).private（給畫面的選項）', () => {
  const opts = (gender: string) => {
    const g = setup()
    return creationLook(g.k, g.state, draft({ gender })).private
  }
  const vulva = { key: 'vulva', name: '陰部', sizeName: '陰蒂的大小', shapeName: '陰唇的類型', size: ['小', '中', '大', '很大'], shape: ['小而緊閉', '微微露出', '花瓣狀', '豐厚'] }
  const penis = { key: 'penis', name: '陰莖', sizeName: '陰莖的大小', shapeName: '陰莖的類型', size: ['小', '中', '大', '巨'], shape: ['直', '上翹', '粗短', '細長', '包皮蓋著'] }

  it('groups 依草稿的性別：女性一組陰部、男性／男娘／TS 一組陰莖、扶他兩組（陰莖在前）；沒有性別給女性的', () => {
    expect(opts('female').groups).toEqual([vulva])
    for (const g of ['male', 'femboy', 'trans_f']) expect(opts(g).groups).toEqual([penis])
    expect(opts('futa').groups).toEqual([penis, vulva])
    expect(opts('').groups).toEqual([vulva])
  })

  it('detail 各性別共用一張；不是同一份陣列（畫面改不到內建的表）', () => {
    for (const g of GENDER_IDS) expect(opts(g).detail).toEqual([...PRIVATE_DETAILS])
    const o = opts('futa')
    o.detail.push('亂加')
    o.groups[0]!.size.push('亂加')
    expect(opts('futa').detail).toEqual([...PRIVATE_DETAILS])
    expect(opts('futa').groups[0]!.size).toEqual(['小', '中', '大', '巨'])
  })

  it('privateOptions 的 organs 參數：有給就照它（陰莖在前、不認得的略過），沒給照性別（M7-engine-followups-3）', () => {
    expect(privateOptions('female', ['penis']).groups.map((g) => g.key)).toEqual(['penis'])
    expect(privateOptions('male', ['vulva', 'penis', 'x']).groups.map((g) => g.key)).toEqual(['penis', 'vulva'])
    expect(privateOptions('futa', ['vulva']).groups).toEqual(privateOptions('futa').groups.filter((g) => g.key === 'vulva'))
    expect(privateOptions('male').groups.map((g) => g.key)).toEqual(['penis'])
  })

  it('privateOptions 與 creationLook 給的一樣；每個選項都過得了 privateBlock', () => {
    expect(privateOptions('futa')).toEqual(opts('futa'))
    for (const gender of GENDER_IDS) {
      const o = opts(gender)
      for (const grp of o.groups) {
        for (const s of grp.size) expect(privateBlock({ [grp.key]: { size: s } }, gender)).toBeNull()
        for (const s of grp.shape) expect(privateBlock({ [grp.key]: { shape: s } }, gender)).toBeNull()
      }
      for (const d of o.detail) expect(privateBlock({ detail: d }, gender)).toBeNull()
    }
  })
})
