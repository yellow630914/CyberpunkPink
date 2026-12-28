// 驗收：dev/work/M6-body.md（cpp-feature）。規格：CHARACTER 1.2 節（十四個欄位與可選值）；DATA 第 8 節（look.body、{欄位}_text）；NPC_SYSTEM 4.3、13.9、13.10 節；
// BOND_QUESTS 莫雷蒂線第 2 步「關於這個身體變化」；dev/adr/0021 第七節、W51、W52。
// 內容一律用測試自帶的最小假資料。建角用 creation 與 MINI_PACK；生成用 npcs 加兩個區的名單規則。
// 機率與亂數：生成用固定的存檔種子；「三格裡隨機挑 1～2 格」用 body_step 的 pick 參數（固定亂數：存檔種子＋from＋seq）。
// 補（總指揮追加）：npcs 的條件 look 認 field: 'body.<欄位>'（含 min／max）讓 NPC 也能比身體欄；body_step 加 pick。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Game, Kernel, ReportDraft } from '../../src'
import { CONTENT_TAG_INTIMATE_BODY, Rng, effectCtx, openExt } from '../../src'
import type { CreationDraft } from '../../src/features/creation'
import {
  BODY_FIELDS, BODY_FIELD_IDS, BODY_FIELD_LABELS, BODY_GRADED, BODY_PARTS, BODY_SHAPES, BODY_TEXT_MAX,
  bodyBlock, bodyDefaults, bodyOf, bodyOptions, bodyText, buildCreationReport, creationBlocks, creationFeature, creationLook, lookBlock, normalizeBody,
} from '../../src/features/creation'
import { FIGURES, NPC_BODY_FIELDS, drawLookBody, generateNpc } from '../../src/features/npcs/generate'
import { npcOf, npcsFeature, readNpcs } from '../../src/features/npcs'
import { makeGame } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

// ---- 建角的一局 ----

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

const bodyIn = (g: Game): Record<string, unknown> => ((g.state.actors.pc!.ext.profile as { look?: { body?: Record<string, unknown> } }).look?.body ?? {})
const create = (over: Partial<CreationDraft> = {}, rules: Record<string, unknown> = {}) => {
  const g = setup(rules)
  const reports = g.commit(buildCreationReport(g.k, g.state, draft(over)))
  return { g, report: reports[0]! }
}

/** 每個欄位挑一個合法值（第二個選項）：十四個欄位一次給齊。 */
const FULL = Object.fromEntries(BODY_FIELD_IDS.map((f) => [f, BODY_FIELDS[f][1]!])) as Record<string, string>

describe('M6-body：欄位表（CHARACTER 1.2 節）', { tags: ['code'] }, () => {
  it('十四個欄位、順序照表、六組有級數的之外是形狀類；每個欄位的值不重複、至少兩個', () => {
    expect(BODY_FIELD_IDS).toEqual([
      'bust_size', 'bust_shape', 'waist_size', 'waist_shape', 'hip_size', 'hip_shape', 'thigh_size', 'thigh_tone', 'foot_size', 'foot_arch', 'hand_size', 'finger_length', 'face_gender', 'face_shape',
    ])
    expect(BODY_GRADED).toEqual(['bust_size', 'waist_size', 'hip_size', 'thigh_size', 'thigh_tone', 'foot_size', 'foot_arch', 'hand_size', 'finger_length', 'face_gender'])
    expect(BODY_SHAPES).toEqual(['bust_shape', 'waist_shape', 'hip_shape', 'face_shape'])
    for (const f of BODY_FIELD_IDS) {
      expect(new Set(BODY_FIELDS[f]).size).toBe(BODY_FIELDS[f].length)
      expect(BODY_FIELDS[f].length).toBeGreaterThanOrEqual(3)
      expect(BODY_FIELD_LABELS[f]).toBeTruthy()
    }
    expect(BODY_FIELDS.bust_size).toEqual(['平', '小', '中', '大', '巨', '爆'])
    expect(BODY_FIELDS.face_gender).toEqual(['陽剛', '偏陽剛', '中性', '偏女性化', '女性化'])
    expect(BODY_PARTS.flatMap((p) => p.fields)).toEqual(BODY_FIELD_IDS)
  })

  it('npcs 生成用的那一份欄位表和 creation 的一模一樣（兩個功能各留一份，這裡對齊）', () => {
    expect(NPC_BODY_FIELDS).toEqual(BODY_FIELDS)
  })

  // M7-ts-body：性別照「胸 × 性器官 × 臉」查表，下拉先選性別、只列這個性別允許的胸與臉；預設照 GENDER_BODY_DEFAULTS（男性多了臉「偏陽剛」、男娘多了胸「平」）
  it('給畫面的下拉：十四列，值與順序照表（男性的胸與臉只列允許的），男性的預設是胸「平」、臉「偏陽剛」，女性沒有預設', () => {
    const rows = bodyOptions('male')
    expect(rows.map((r) => r.field)).toEqual(BODY_FIELD_IDS)
    for (const r of rows) {
      expect(r.options).toEqual(r.field === 'bust_size' ? ['平'] : r.field === 'face_gender' ? ['陽剛', '偏陽剛'] : [...BODY_FIELDS[r.field]])
      expect(r.graded).toBe(BODY_GRADED.includes(r.field))
    }
    expect(rows.filter((r) => r.default !== null).map((r) => [r.field, r.default])).toEqual([['bust_size', '平'], ['face_gender', '偏陽剛']])
    expect(bodyOptions('female').every((r) => r.default === null)).toBe(true)
    expect(bodyOptions('female').map((r) => r.options)).toEqual(BODY_FIELD_IDS.map((f) => [...BODY_FIELDS[f]]))
    // creationLook 帶著它（照草稿的性別）
    const g = setup()
    expect(creationLook(g.k, g.state, draft({ gender: 'male' })).body).toEqual(bodyOptions('male'))
    expect(creationLook(g.k, g.state, draft()).body).toEqual(bodyOptions('female'))
  })
})

describe('M6-body：建角第 1 步收 look.body（CHARACTER 1.2 節；DATA 第 8 節）', () => {
  it('十四個欄位各給一個合法值：每一個都收得進去（每個選項都試過）', () => {
    for (const f of BODY_FIELD_IDS) {
      for (const v of BODY_FIELDS[f]) {
        const g = setup()
        const look = { body: { [f]: v } }
        expect(lookBlock(look)).toBeNull()
        expect(creationBlocks(g.k, g.state, draft({ look }))).toEqual([])
      }
    }
    const { g } = create({ look: { hair: '黑色短髮', body: FULL } })
    expect(bodyIn(g)).toEqual(FULL)
    // 讀得回來：bodyOf 是複製
    const got = bodyOf(g.state, 'pc')
    expect(got).toEqual(FULL)
    got.bust_size = '爆'
    expect(bodyOf(g.state, 'pc').bust_size).toBe(FULL.bust_size)
    // 其他外觀照舊
    expect((g.state.actors.pc!.ext.profile as { look: Record<string, unknown> }).look.hair).toBe('黑色短髮')
  })

  it('不合法的欄位與值各自擋下，原因句是「（欄位）沒有（值）這個選項。」；擋在第 1 步（basics）', () => {
    const g = setup()
    const blocks = (body: unknown) => creationBlocks(g.k, g.state, draft({ look: { body } as never }))
    expect(blocks({ bust_size: '超大' })).toEqual([{ step: 'basics', reason: '胸的大小沒有「超大」這個選項。' }])
    expect(blocks({ face_shape: '三角' })[0]!.reason).toBe('臉型沒有「三角」這個選項。')
    // 值要在「那一欄」的清單：「圓」是胸的類型，不是胸的大小
    expect(blocks({ bust_size: '圓' })[0]!.reason).toBe('胸的大小沒有「圓」這個選項。')
    expect(blocks({ bust_shape: '中' })[0]!.reason).toBe('胸的類型沒有「中」這個選項。')
    // 欄位不在表上
    expect(blocks({ bust_cup: 'D' })[0]!.reason).toBe('身體細節沒有「bust_cup」這個欄位。')
    expect(blocks({ foo_text: '字' })[0]!.reason).toBe('身體細節沒有「foo_text」這個欄位。')
    // 值不是字串、_text 不是字串、body 不是物件
    expect(blocks({ bust_size: 3 })[0]!.reason).toBe('胸的大小沒有「3」這個選項。')
    expect(blocks({ bust_size_text: 3 })[0]!.reason).toBe('胸的大小的補充要是一段字。')
    expect(blocks('大')[0]!.reason).toBe('身體細節的格式不對。')
    expect(blocks(['大'])[0]!.reason).toBe('身體細節的格式不對。')
    expect(blocks(null)[0]!.reason).toBe('身體細節的格式不對。')
    // 擋下就不能提交
    expect(() => buildCreationReport(g.k, g.state, draft({ look: { body: { bust_size: '超大' } } }))).toThrow('胸的大小沒有「超大」這個選項。')
    // 沒給 body、給空的 body 都不算錯
    expect(blocks(undefined)).toEqual([])
    expect(blocks({})).toEqual([])
    expect(bodyBlock(undefined)).toBeNull()
  })

  // M7-ts-body：男性沒寫的臉存「偏陽剛」、男娘沒寫的胸存「平」（GENDER_BODY_DEFAULTS）；男性的胸不能選「大」了（只能平胸），改成可以把臉改成「陽剛」
  it('男性沒選胸與臉，預設「平」與「偏陽剛」；臉可以改（胸只能平）；男娘預設胸「平」；其他性別沒有預設（沒給 body 就不寫 body）', () => {
    const male = create({ gender: 'male' })
    expect(bodyIn(male.g)).toEqual({ bust_size: '平', face_gender: '偏陽剛' })
    expect(male.report.clamps ?? []).toEqual([])
    // 給了別的欄位，胸與臉仍補預設
    expect(bodyIn(create({ gender: 'male', look: { body: { waist_size: '細' } } }).g)).toEqual({ bust_size: '平', face_gender: '偏陽剛', waist_size: '細' })
    // 可以改（只能改到表允許的）
    expect(bodyIn(create({ gender: 'male', look: { body: { face_gender: '陽剛' } } }).g)).toEqual({ bust_size: '平', face_gender: '陽剛' })
    expect(() => create({ gender: 'male', look: { body: { bust_size: '大' } } })).toThrow('男性只能是平胸。')
    // 男娘沒寫的胸存「平」
    expect(bodyIn(create({ gender: 'femboy' }).g)).toEqual({ bust_size: '平' })
    // 其他性別沒有預設
    for (const gender of ['female', 'trans_f', 'futa']) {
      const { g } = create({ gender, look: { hair: '黑色短髮' } })
      expect(bodyIn(g)).toEqual({})
      expect(bodyDefaults(gender)).toEqual({})
    }
    expect(bodyDefaults('male')).toEqual({ bust_size: '平', face_gender: '偏陽剛' })
    expect(bodyDefaults('femboy')).toEqual({ bust_size: '平' })
    const none = create({ gender: 'female' })
    expect((none.g.state.actors.pc!.ext.profile as { look?: unknown }).look).toBeUndefined()
  })

  it('<欄位>_text：原樣存（不 trim、不篩選）；超過 60 字截斷並提醒；剛好 60 字不動', () => {
    const raw = '  有一道舊疤，  \n另一行　全形空白與 <b>標記</b> 與 emoji 🙂 都原樣  '
    const { g, report } = create({ look: { body: { bust_size: '大', bust_size_text: raw, hand_size_text: '' } } })
    expect(bodyIn(g).bust_size_text).toBe(raw)
    expect(bodyIn(g).hand_size_text).toBe('')
    expect(report.clamps ?? []).toEqual([])

    const exactly = '字'.repeat(BODY_TEXT_MAX)
    expect(bodyIn(create({ look: { body: { face_shape_text: exactly } } }).g).face_shape_text).toBe(exactly)

    const over = create({ look: { body: { waist_size: '細', waist_size_text: `${'字'.repeat(BODY_TEXT_MAX)}多出來的` } } })
    expect(bodyIn(over.g).waist_size_text).toBe(exactly)
    expect(over.report.clamps).toHaveLength(1)
    expect(over.report.clamps![0]).toMatchObject({ path: 'look.body.waist_size_text', from: BODY_TEXT_MAX + 4, to: BODY_TEXT_MAX })
    expect(over.report.clamps![0]!.notice).toBe('腰的粗細的補充超過 60 個字，只留前 60 個字。')

    // 字數照字（碼位）算：一個 emoji 算一個字，不會切成半個
    const emoji = create({ look: { body: { foot_size_text: '🙂'.repeat(BODY_TEXT_MAX + 1) } } })
    expect(bodyIn(emoji.g).foot_size_text).toBe('🙂'.repeat(BODY_TEXT_MAX))
  })

  it('不受「身體的私密描寫」篩選：關掉之後私處不寫，身體細節照寫（它不是私處）', () => {
    const look = { hair: '黑色短髮', body: { bust_size: '大', bust_size_text: '偏左一點有顆痣' }, private: { options: ['shaved'], text: '私處的描寫' } }
    const { g } = create({ look }, { contentOff: [CONTENT_TAG_INTIMATE_BODY] })
    const prof = g.state.actors.pc!.ext.profile as { look: Record<string, unknown> }
    expect(prof.look.private).toBeUndefined()
    expect(prof.look.body).toEqual({ bust_size: '大', bust_size_text: '偏左一點有顆痣' })
    // 沒關的時候兩個都在
    const on = create({ look }).g.state.actors.pc!.ext.profile as { look: Record<string, unknown> }
    expect(on.look.private).toBeDefined()
    expect(on.look.body).toBeDefined()
  })

  it('不改傳進來的草稿；存讀之後 look.body 還在', () => {
    const d = draft({ gender: 'male', look: { body: { bust_size_text: '字'.repeat(70) } } })
    const before = JSON.stringify(d)
    const g = setup()
    g.commit(buildCreationReport(g.k, g.state, d))
    expect(JSON.stringify(d)).toBe(before)
    expect(g.load(g.save())).toBeNull()
    expect(bodyOf(g.state, 'pc')).toEqual({ bust_size: '平', face_gender: '偏陽剛', bust_size_text: '字'.repeat(60) })
  })

  it('normalizeBody 是純函式：沒有 body 也沒有預設就是 undefined', () => {
    expect(normalizeBody(undefined, 'female')).toEqual({ body: undefined, notes: [] })
    expect(normalizeBody(undefined, 'male').body).toEqual({ bust_size: '平', face_gender: '偏陽剛' })
    const input = { bust_size: '中' }
    normalizeBody(input, 'male')
    expect(input).toEqual({ bust_size: '中' })
  })
})

describe('M6-body：bodyText 組字（CHARACTER 1.2 節：先量再形）', () => {
  it('每個部位一句：先大小再類型，自由輸入接在那一格後面；沒寫的格與部位略過', () => {
    expect(bodyText({})).toBe('')
    expect(bodyText({ bust_size: '中', bust_shape: '水滴' })).toBe('胸：大小中、類型水滴。')
    expect(bodyText({ bust_shape: '水滴', bust_size: '中', hip_size: '大' })).toBe('胸：大小中、類型水滴。臀：大小大。')
    expect(bodyText({ waist_size: '細', waist_size_text: '很細', waist_shape: '沙漏' })).toBe('腰：粗細細（很細）、類型沙漏。')
    // 整份 look 也行（取裡面的 body）
    expect(bodyText({ hair: '黑', body: { face_gender: '中性', face_shape: '鵝蛋' } })).toBe('臉：氣質中性、臉型鵝蛋。')
    // 不認得的值不進句子
    expect(bodyText({ bust_size: '超大' })).toBe('')
    // 十四格全給：七個部位七句
    expect(bodyText(FULL).split('。').filter(Boolean)).toHaveLength(7)
    expect(bodyText(null)).toBe('')
  })
})

// ---- npcs：生成 ----

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string; npc?: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}
const GEN_PACK: ContentPack = {
  id: 'body_gen',
  content: {
    district: [{ id: 'd_a', name: '甲區', grade: 1 }],
    block: [],
    path: [],
    faction: [],
    name_pool: [{ id: 'np', family: ['陸', '周', '王', '李'], given: ['守仁', '曉雯', '志明', '小芬', '大偉', '佳怡'] }],
    npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 3, runners: 0, occupations: [], factions: [], names: ['np'] }],
    npc: [{ id: 'npc_fixed', name: '固定的人', kind: 'citizen', age: 30, gender: 'female', wealth: 2, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }] }],
  } as unknown as ContentPack['content'],
}
const npcGame = (seed = 7): Game => makeGame({ features: [STUBS, npcsFeature], content: [GEN_PACK], seed, actors: [], patch: { location: { district: 'd_a' } } }).game

const mean = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length
/** 大小類欄位的位置（0～1）。 */
const SIZE_FIELDS = ['waist_size', 'hip_size', 'thigh_size', 'thigh_tone', 'foot_size', 'hand_size']
const pos = (field: string, v: string): number => (NPC_BODY_FIELDS[field]!.indexOf(v)) / (NPC_BODY_FIELDS[field]!.length - 1)

describe('M6-body：生成時抽 look.body（NPC_SYSTEM 13.9、13.10 節）', () => {
  it('生成的人有身材帶與十四個欄位（值都在表上）；沒有 _text', () => {
    const g = npcGame()
    for (let i = 1; i <= 30; i++) {
      const n = generateNpc(g.k, g.state, 'd_a', i)!
      expect(FIGURES.map((f) => f[0])).toContain(n.look.figure)
      const body = n.look.body!
      expect(Object.keys(body)).toEqual(BODY_FIELD_IDS)
      for (const f of BODY_FIELD_IDS) expect(BODY_FIELDS[f]).toContain(body[f])
      expect(bodyBlock(body)).toBeNull()
      // 抽出來的是 creation 認得的格式：可以直接組字
      expect(bodyText(body).length).toBeGreaterThan(0)
    }
  })

  it('同一個種子同一個人抽到一樣的；換種子或換序號會不一樣；加了這一段不改變其他欄位的抽數', () => {
    const a = generateNpc(npcGame(7).k, npcGame(7).state, 'd_a', 5)!
    const b = generateNpc(npcGame(7).k, npcGame(7).state, 'd_a', 5)!
    expect(b).toEqual(a)
    const g7 = npcGame(7)
    const differs = Array.from({ length: 10 }, (_, i) => JSON.stringify(generateNpc(g7.k, g7.state, 'd_a', i + 1)!.look.body))
    expect(new Set(differs).size).toBeGreaterThan(5)
    const other = generateNpc(npcGame(8).k, npcGame(8).state, 'd_a', 5)!
    expect(JSON.stringify(other.look)).not.toBe(JSON.stringify(a.look))
    // 其他欄位不受身體細節影響（名字、年齡、屬性只跟 key 有關）：同種子的兩個人除了 look 以外逐欄位一樣是上面的 toEqual；這裡再確認 look 之外沒有多出欄位
    expect(Object.keys(a).sort()).toEqual(['age', 'attrs', 'body', 'bridge', 'faction', 'flags', 'gender', 'guard', 'haunts', 'home', 'id', 'kind', 'look', 'name', 'persona', 'paths', 'sink', 'skills', 'source', 'tendencies', 'wealth'].filter((x) => x in a).sort())
  })

  it('統計 200 人：纖細的大小欄位偏小、豐腴偏大、勻稱在中間；身材帶的比例大致是 30／45／25', () => {
    const g = npcGame()
    const by: Record<string, number[]> = { 纖細: [], 勻稱: [], 豐腴: [] }
    const count: Record<string, number> = { 纖細: 0, 勻稱: 0, 豐腴: 0 }
    for (let i = 1; i <= 200; i++) {
      const n = generateNpc(g.k, g.state, 'd_a', i)!
      const fig = n.look.figure as string
      count[fig]!++
      by[fig]!.push(mean(SIZE_FIELDS.map((f) => pos(f, n.look.body![f]!))))
    }
    const lean = mean(by['纖細']!), mid = mean(by['勻稱']!), full = mean(by['豐腴']!)
    expect(lean).toBeLessThan(mid)
    expect(mid).toBeLessThan(full)
    expect(lean).toBeLessThan(0.35)
    expect(full).toBeGreaterThan(0.65)
    expect(mid).toBeGreaterThan(0.4)
    expect(mid).toBeLessThan(0.6)
    expect(count['纖細']! + count['勻稱']! + count['豐腴']!).toBe(200)
    expect(count['勻稱']!).toBeGreaterThan(count['纖細']!)
    expect(count['纖細']!).toBeGreaterThan(20)
    expect(count['豐腴']!).toBeGreaterThan(20)
  })

  it('臉的陽剛↔女性化照性別偏向；男性的胸是「平」；男娘多半也是「平」；形狀類各個選項都會出現', () => {
    const rng = new Rng(2026)
    const face = (gender: string, body = 'fem', n = 200): number => mean(Array.from({ length: n }, () => pos('face_gender', drawLookBody(rng, gender, body, '勻稱').face_gender!)))
    expect(face('male', 'masc')).toBeLessThan(0.3)
    expect(face('female')).toBeGreaterThan(0.7)
    expect(face('femboy')).toBeGreaterThan(0.55)
    expect(face('male', 'masc')).toBeLessThan(face('femboy'))
    // 身體是 andro 偏中性
    const andro = face('female', 'andro')
    expect(andro).toBeGreaterThan(0.35)
    expect(andro).toBeLessThan(0.65)
    // 胸
    const busts = (gender: string, figure: (typeof FIGURES)[number][0]) => Array.from({ length: 300 }, () => drawLookBody(rng, gender, 'fem', figure).bust_size!)
    expect(busts('male', '豐腴').every((v) => v === '平')).toBe(true)
    const femboy = busts('femboy', '豐腴')
    const flatShare = femboy.filter((v) => v === '平').length / femboy.length
    expect(flatShare).toBeGreaterThan(0.6)
    expect(flatShare).toBeLessThan(0.85)
    expect(mean(busts('female', '豐腴').map((v) => pos('bust_size', v)))).toBeGreaterThan(mean(busts('female', '纖細').map((v) => pos('bust_size', v))) + 0.4)
    // 形狀類每個選項在幾百次裡都出現過
    const seen: Record<string, Set<string>> = {}
    for (let i = 0; i < 400; i++) {
      const b = drawLookBody(rng, 'female', 'fem', '勻稱')
      for (const f of BODY_SHAPES) (seen[f] ??= new Set()).add(b[f]!)
    }
    for (const f of BODY_SHAPES) expect([...seen[f]!].sort()).toEqual([...BODY_FIELDS[f]].sort())
  })

  it('名單裡的人帶著 look.body 存進存檔；讀舊存檔（沒有 look.body 的人）不補抽，固定 NPC 也沒有', () => {
    const g = npcGame()
    // 第一份報告在這一區提交時，npcs 自己建名單（report.before）
    g.commit({ kind: 'action', action: 'test.roster', location: { district: 'd_a' }, party: [], timeline: [], changes: [{ op: 'time', minutes: 1 } as Change], outcome: { result: 'ok', summary: '建名單' } } as ReportDraft)
    const ids = Object.keys(readNpcs(g.state).gen)
    expect(ids).toHaveLength(3) // 三個名額全給生成的人（固定的人不佔，ADR 0078）
    for (const id of ids) expect(npcOf(g.k, g.state, id)!.look.body).toBeDefined()
    // 存讀之後還在、而且一樣
    const kept = JSON.stringify(npcOf(g.k, g.state, ids[0]!)!.look)
    expect(g.load(g.save())).toBeNull()
    expect(JSON.stringify(npcOf(g.k, g.state, ids[0]!)!.look)).toBe(kept)
    // 舊存檔：把第一個人的 look 清掉（那時候還沒有這一格），存、讀、再過幾天，都不補
    openExt(g.state, 'npcs')
    readNpcs(g.state).gen[ids[0]!]!.look = {}
    expect(g.load(g.save())).toBeNull()
    g.commit({ kind: 'action', action: 'test.wait', location: { district: 'd_a' }, party: [], timeline: [], changes: [{ op: 'time', minutes: 3 * 1440 } as Change], outcome: { result: 'ok', summary: '過三天' } } as ReportDraft)
    expect(npcOf(g.k, g.state, ids[0]!)!.look).toEqual({})
    expect(npcOf(g.k, g.state, ids[1]!)!.look.body).toBeDefined()
    // 固定 NPC 沒有 body（描寫照舊讀單一的部位詞條）
    expect(npcOf(g.k, g.state, 'npc_fixed')!.look.body).toBeUndefined()
  })
})

// ---- 條件 look_body 與效果 body_step ----

/** 一局有主角的遊戲：主角的 profile.look.body 照給的放。 */
function pcGame(body: Record<string, string> | undefined, gender = 'female'): Game {
  const { game } = makeGame({ features: [creationFeature], content: [MINI_PACK], patch: { time: { day: 3, hour: 10, minute: 0 } } })
  const changes: Change[] = [{ op: 'actor.ext', id: 'pc', key: 'profile', value: { look: body ? { body } : {} } } as Change]
  void gender
  game.commit({ kind: 'action', action: 'test.body', location: { ...game.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '放身體' } } as ReportDraft)
  if (gender !== 'female') game.state.actors.pc!.gender = gender
  return game
}
const condOk = (g: Game, cond: Record<string, unknown>, actor?: string): boolean => g.k.conditions.test(cond as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor ? { actor } : {}) })
const condProblems = (g: Game, cond: Record<string, unknown>): string[] => g.k.conditions.validate(cond)

describe('M6-body：條件 look_body { field, eq?, min?, max?, who? }', () => {
  const g = pcGame({ bust_size: '大', bust_shape: '水滴', face_gender: '中性', hip_size: '中' })

  it('eq：一個值或一串值；min：在那一級以上；max：在那一級以下；min 與 max 一起是區間', () => {
    expect(condOk(g, { kind: 'look_body', field: 'bust_shape', eq: '水滴' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_shape', eq: '圓' })).toBe(false)
    expect(condOk(g, { kind: 'look_body', field: 'bust_shape', eq: ['圓', '水滴'] })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', eq: '大' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', min: '大' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', min: '巨' })).toBe(false)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', min: '平' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', max: '大' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', max: '中' })).toBe(false)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', min: '中', max: '巨' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', min: '巨', max: '爆' })).toBe(false)
    // 級數照表的順序，不是字面：偏女性化 > 中性
    expect(condOk(g, { kind: 'look_body', field: 'face_gender', min: '偏陽剛', max: '偏女性化' })).toBe(true)
    expect(condOk(g, { kind: 'look_body', field: 'face_gender', min: '偏女性化' })).toBe(false)
    // all／any／not 照常組合
    expect(condOk(g, { kind: 'all', of: [{ kind: 'look_body', field: 'bust_size', min: '大' }, { kind: 'not', of: { kind: 'look_body', field: 'hip_size', min: '大' } }] })).toBe(true)
  })

  it('沒有那個欄位（沒選、沒有主角的 profile）不成立，min 與 max 都不成立；who 指不認得的人不成立', () => {
    expect(condOk(g, { kind: 'look_body', field: 'waist_size', max: '厚實' })).toBe(false)
    expect(condOk(g, { kind: 'look_body', field: 'waist_size', min: '極細' })).toBe(false)
    expect(condOk(g, { kind: 'look_body', field: 'waist_size', eq: '細' })).toBe(false)
    const empty = pcGame(undefined)
    expect(condOk(empty, { kind: 'look_body', field: 'bust_size', min: '平' })).toBe(false)
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', min: '平', who: 'nobody' })).toBe(false)
  })

  it('who 沒寫是主角（或這一次條件問的那個人）；who 指的角色身上有 profile.look.body 就讀他的', () => {
    const t = pcGame({ bust_size: '小' })
    const other = { ...t.state.actors.pc!, id: 'npc_x', name: '甲', role: 'npc' as const, ext: { profile: { look: { body: { bust_size: '爆' } } } } }
    t.state.actors.npc_x = other
    expect(condOk(t, { kind: 'look_body', field: 'bust_size', eq: '小' })).toBe(true)
    expect(condOk(t, { kind: 'look_body', field: 'bust_size', eq: '爆', who: 'npc_x' })).toBe(true)
    expect(condOk(t, { kind: 'look_body', field: 'bust_size', eq: '爆' }, 'npc_x')).toBe(true)
    expect(condOk(t, { kind: 'look_body', field: 'bust_size', eq: '小', who: 'pc' }, 'npc_x')).toBe(true)
  })

  it('載入檢查：形狀類寫 min／max 是錯誤；值不在清單、欄位不在表上、什麼都沒寫、who 不是字串都是錯誤', () => {
    expect(condProblems(g, { kind: 'look_body', field: 'bust_shape', min: '圓' })[0]).toContain('沒有級數')
    expect(condProblems(g, { kind: 'look_body', field: 'face_shape', max: '圓' })[0]).toContain('沒有級數')
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size', min: '超大' })[0]).toContain('選項')
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size', eq: ['大', '超大'] })[0]).toContain('選項')
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size', eq: [] })).not.toEqual([])
    expect(condProblems(g, { kind: 'look_body', field: 'cup', eq: 'D' })[0]).toContain('欄位')
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size' })[0]).toContain('eq、min 或 max')
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size', eq: '大', who: 3 })[0]).toContain('who')
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size', eq: '大', extra: 1 })[0]).toContain('extra')
    // 合法的
    expect(condProblems(g, { kind: 'look_body', field: 'bust_shape', eq: ['圓', '水滴'] })).toEqual([])
    expect(condProblems(g, { kind: 'look_body', field: 'bust_size', min: '小', max: '巨', who: 'pc' })).toEqual([])
    // 內容裡的 requires 也走同一個檢查
    expect(g.k.conditions.validate({ kind: 'all', of: [{ kind: 'look_body', field: 'bust_shape', min: '圓' }] })).not.toEqual([])
  })

  it('說明句（requires 不成立時接成原因）', () => {
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.explain({ kind: 'look_body', field: 'bust_size', min: '巨' }, ctx)).toBe('胸的大小要在「巨」以上')
    expect(g.k.conditions.explain({ kind: 'look_body', field: 'bust_size', max: '中' }, ctx)).toBe('胸的大小要在「中」以下')
    expect(g.k.conditions.explain({ kind: 'look_body', field: 'bust_size', min: '小', max: '中' }, ctx)).toBe('胸的大小要在「小」到「中」之間')
    expect(g.k.conditions.explain({ kind: 'look_body', field: 'bust_shape', eq: ['圓', '錐'] }, ctx)).toBe('胸的類型要是「圓」或「錐」')
    expect(g.k.conditions.explain({ kind: 'look_body', field: 'bust_size', min: '小' }, ctx)).toBeNull()
  })
})

const step = (g: Game, fx: Array<Record<string, unknown>>, source: 'builtin' | 'ai' | 'player' = 'builtin') => {
  const r = g.k.effects.resolve(fx, effectCtx(g.k, g.state, { source }))
  if (r.errors.length === 0 && r.changes.length > 0) {
    g.commit({ kind: 'action', action: 'test.step', location: { ...g.state.location }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '身體變化' } } as ReportDraft)
  }
  return r
}
const problems = (g: Game, fx: Record<string, unknown>): string[] => g.k.effects.validate([fx], effectCtx(g.k, g.state, { source: 'builtin' }))

describe('M6-body：效果 body_step { field, dir?, to?, text? }（W52）', () => {
  it('有級數的欄位：bust_size 從「中」+1 變「大」，再 −1 回「中」；其他欄位不動', () => {
    const g = pcGame({ bust_size: '中', bust_shape: '圓', bust_size_text: '補充' })
    const r = step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(r.errors).toEqual([])
    expect(bodyOf(g.state, 'pc')).toEqual({ bust_size: '大', bust_shape: '圓', bust_size_text: '補充' })
    expect(r.lines[0]).toBe('身體變了：胸的大小從中變成大')
    expect(r.clamps).toEqual([])
    step(g, [{ kind: 'body_step', field: 'bust_size', dir: -1 }])
    expect(bodyOf(g.state, 'pc').bust_size).toBe('中')
    // 一次一級：連兩筆就是兩級
    step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }, { kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(bodyOf(g.state, 'pc').bust_size).toBe('巨')
  })

  it('到頭（上限或下限）那一筆跳過並記一行「（欄位）已經是（值）了。」；沒有變更、不丟錯', () => {
    const g = pcGame({ bust_size: '爆', hip_size: '小' })
    const before = JSON.stringify(g.state.actors.pc!.ext)
    const up = step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(up.errors).toEqual([])
    expect(up.changes).toEqual([])
    expect(up.lines).toEqual([])
    expect(up.clamps).toHaveLength(1)
    expect(up.clamps[0]!.notice).toBe('胸的大小已經是爆了。')
    expect(up.clamps[0]).toMatchObject({ path: 'effects[0]', from: '爆', to: '爆' })
    const down = step(g, [{ kind: 'body_step', field: 'hip_size', dir: -1 }])
    expect(down.clamps[0]!.notice).toBe('臀的大小已經是小了。')
    expect(JSON.stringify(g.state.actors.pc!.ext)).toBe(before)
    // 同一批裡：「大」連兩筆 +1，第一筆到「巨」「爆」，第三筆到頭
    const h = pcGame({ bust_size: '巨' })
    const r = step(h, [{ kind: 'body_step', field: 'bust_size', dir: 1 }, { kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(bodyOf(h.state, 'pc').bust_size).toBe('爆')
    expect(r.lines).toHaveLength(1)
    expect(r.clamps.map((c) => [c.path, c.notice])).toEqual([['effects[1]', '胸的大小已經是爆了。']])
  })

  it('沒選過的有級數欄位從預設起算：一般是中間那一級（胸「中」），男性的胸是「平」', () => {
    const g = pcGame({})
    step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }, { kind: 'body_step', field: 'hip_size', dir: -1 }])
    expect(bodyOf(g.state, 'pc')).toEqual({ bust_size: '大', hip_size: '小' })
    const m = pcGame({}, 'male')
    expect(step(m, [{ kind: 'body_step', field: 'bust_size', dir: -1 }]).clamps[0]!.notice).toBe('胸的大小已經是平了。')
    step(m, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(bodyOf(m.state, 'pc').bust_size).toBe('小')
    // 沒有 profile 的主角：建出 profile.look.body，不動別的 profile 欄位
    const bare = pcGame(undefined)
    ;(bare.state.actors.pc!.ext.profile as Record<string, unknown>).pronoun = '她'
    step(bare, [{ kind: 'body_step', field: 'face_gender', dir: 1 }])
    expect(bare.state.actors.pc!.ext.profile).toEqual({ pronoun: '她', look: { body: { face_gender: '偏女性化' } } })
  })

  it('形狀類用 to：換成那個值；已經是那個值就跳過；dir 用在形狀類、to 用在有級數的欄位都是格式錯誤', () => {
    const g = pcGame({ bust_shape: '圓' })
    const r = step(g, [{ kind: 'body_step', field: 'bust_shape', to: '水滴' }])
    expect(r.errors).toEqual([])
    expect(bodyOf(g.state, 'pc').bust_shape).toBe('水滴')
    expect(r.lines[0]).toBe('身體變了：胸的類型從圓變成水滴')
    const same = step(g, [{ kind: 'body_step', field: 'bust_shape', to: '水滴' }])
    expect(same.changes).toEqual([])
    expect(same.clamps[0]!.notice).toBe('胸的類型已經是水滴了。')
    // 沒寫過的形狀類也能設
    step(g, [{ kind: 'body_step', field: 'face_shape', to: '方' }])
    expect(bodyOf(g.state, 'pc').face_shape).toBe('方')
    // 錯誤
    expect(problems(g, { kind: 'body_step', field: 'bust_shape', dir: 1 })[0]).toContain('形狀類')
    expect(problems(g, { kind: 'body_step', field: 'bust_shape' })[0]).toContain('to')
    expect(problems(g, { kind: 'body_step', field: 'bust_shape', to: '大' })[0]).toContain('選項')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', to: '大' }).join()).toContain('不能用 to')
    expect(problems(g, { kind: 'body_step', field: 'bust_size' })[0]).toContain('dir')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', dir: 2 })[0]).toContain('dir')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', dir: 0 })[0]).toContain('dir')
    expect(problems(g, { kind: 'body_step', field: 'cup', dir: 1 })[0]).toContain('欄位')
    expect(problems(g, { kind: 'body_step', dir: 1 })[0]).toContain('欄位')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', dir: 1, extra: 1 })[0]).toContain('extra')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', dir: 1, text: '' })[0]).toContain('text')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', dir: 1, text: '字'.repeat(121) })[0]).toContain('text')
    expect(problems(g, { kind: 'body_step', field: 'bust_size', dir: 1, text: '字'.repeat(120) })).toEqual([])
    // 格式錯誤整批不收：不會有任何變更
    const bad = step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }, { kind: 'body_step', field: 'bust_shape', dir: 1 }])
    expect(bad.errors).not.toEqual([])
    expect(bad.changes).toEqual([])
  })

  it('text 是選填的一句身體感覺，進報告的那一行（不存進角色）', () => {
    const g = pcGame({ hip_size: '中' })
    const r = step(g, [{ kind: 'body_step', field: 'hip_size', dir: 1, text: '褲頭忽然緊了一點。' }])
    expect(r.lines[0]).toBe('身體變了：臀的大小從中變成大。褲頭忽然緊了一點。')
    expect(JSON.stringify(g.state.actors.pc!.ext)).not.toContain('褲頭')
  })

  it('只改主角：效果落在別人身上、或主角以外的角色有 profile，都不動他們', () => {
    const g = pcGame({ bust_size: '小' })
    g.state.actors.npc_x = { ...g.state.actors.pc!, id: 'npc_x', name: '甲', role: 'npc', ext: { profile: { look: { body: { bust_size: '小' } } } } }
    const r = g.k.effects.resolve([{ kind: 'body_step', field: 'bust_size', dir: 1 }], effectCtx(g.k, g.state, { source: 'builtin', actor: 'npc_x' }))
    expect(r.errors).toEqual([])
    g.commit({ kind: 'action', action: 'test.step', location: { ...g.state.location }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '身體變化' } } as ReportDraft)
    expect(bodyOf(g.state, 'pc').bust_size).toBe('中')
    expect(bodyOf(g.state, 'npc_x').bust_size).toBe('小')
    // 還沒有主角：跳過並提醒，不丟錯
    const none = makeGame({ scenario: 'beforeCreation', features: [creationFeature], content: [MINI_PACK] }).game
    const n = none.k.effects.resolve([{ kind: 'body_step', field: 'bust_size', dir: 1 }], effectCtx(none.k, none.state, { source: 'builtin' }))
    expect(n.errors).toEqual([])
    expect(n.changes).toEqual([])
    expect(n.clamps[0]!.notice).toBe('還沒有主角，身體沒有變。')
  })

  it('AI 與玩家要的來源整批驗證不過（ai: false）；內建的才收；不在 AI 可用的清單裡', () => {
    const g = pcGame({ bust_size: '中' })
    expect(g.k.effects.aiKinds()).not.toContain('body_step')
    expect(g.k.effects.kinds()).toContain('body_step')
    for (const source of ['ai', 'player'] as const) {
      const r = step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }, { kind: 'cash', amount: 1 }], source)
      expect(r.errors.length).toBeGreaterThan(0)
      expect(r.errors.join()).toContain('body_step')
      expect(r.changes).toEqual([])
    }
    expect(bodyOf(g.state, 'pc').bust_size).toBe('中')
  })

  it('存讀之後身體還在；回退（上一步）回到變之前', () => {
    const g = pcGame({ bust_size: '中' })
    step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(g.load(g.save())).toBeNull()
    expect(bodyOf(g.state, 'pc').bust_size).toBe('大')
  })
})

// ---- BOND_QUESTS 莫雷蒂線第 2 步的例子 ----

/** 「配方」一段的身體變化（BOND_QUESTS 莫雷蒂線第 2 步）：從這三格往女性化的方向 +1 級。 */
const MORETTI_FIELDS = ['bust_size', 'hip_size', 'face_gender'] as const
/** 成立的條件：三格裡至少有一格還沒到上限（沒有格子可挑就視為不成立）。 */
const MORETTI_REQUIRES = {
  kind: 'any',
  of: MORETTI_FIELDS.map((field) => ({ kind: 'look_body', field, max: BODY_FIELDS[field][BODY_FIELDS[field].length - 2] })),
}
/** 事件的內文：結果是兩筆以內的 body_step。「隨機挑 1～2 格」事件的格式沒有這個參數，測試裡用固定亂數先挑好格子再寫成效果清單（見回報）。 */
const morettiEffects = (g: Game, seed: number): Array<Record<string, unknown>> => {
  const rng = new Rng(seed)
  const open = MORETTI_FIELDS.filter((f) => g.k.conditions.test({ kind: 'look_body', field: f, max: BODY_FIELDS[f][BODY_FIELDS[f].length - 2] } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }))
  const n = Math.min(open.length, rng.int(1, 2))
  const pool = [...open]
  const picked: string[] = []
  while (picked.length < n) picked.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!)
  return picked.map((field) => ({ kind: 'body_step', field, dir: 1 }))
}

describe('M6-body：BOND_QUESTS 莫雷蒂第 2 步「配方」的身體變化用事件的寫法跑得出來', () => {
  it('事件的 requires 與 effects 的格式都過載入檢查；三格各 +1 的效果與條件寫得出來', () => {
    const g = pcGame({ bust_size: '中', hip_size: '中', face_gender: '中性' })
    expect(g.k.conditions.validate(MORETTI_REQUIRES)).toEqual([])
    expect(g.k.effects.validate(MORETTI_FIELDS.map((field) => ({ kind: 'body_step', field, dir: 1 })), effectCtx(g.k, g.state, { source: 'builtin' }))).toEqual([])
    expect(condOk(g, MORETTI_REQUIRES)).toBe(true)
  })

  it('挑 1～2 格各 +1；到頂的跳過並記一行；其他欄位（胸的類型、腰、大腿……）一律不動', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const g = pcGame({ bust_size: '爆', hip_size: '中', face_gender: '偏女性化', bust_shape: '圓', waist_size: '細', thigh_size: '粗' })
      const fx = morettiEffects(g, seed)
      expect(fx.length).toBeGreaterThanOrEqual(1)
      expect(fx.length).toBeLessThanOrEqual(2)
      // 胸已經是「爆」：挑格子時就不會挑到它（到頂的跳過）
      expect(fx.map((e) => e.field)).not.toContain('bust_size')
      const before = bodyOf(g.state, 'pc')
      const r = step(g, fx)
      expect(r.errors).toEqual([])
      const after = bodyOf(g.state, 'pc')
      const changed = Object.keys(after).filter((f) => after[f as keyof typeof after] !== before[f as keyof typeof before])
      expect(changed.sort()).toEqual(fx.map((e) => e.field as string).sort())
      for (const e of fx) expect(bodyIndexOf(e.field as string, after)).toBe(bodyIndexOf(e.field as string, before) + 1)
      for (const f of ['bust_shape', 'waist_size', 'thigh_size', 'bust_size']) expect(after[f as keyof typeof after]).toBe(before[f as keyof typeof before])
    }
  })

  it('硬給到頂的那一格（沒有先挑掉）：那一筆跳過並提醒，其餘的照常 +1', () => {
    const g = pcGame({ bust_size: '爆', hip_size: '中', face_gender: '中性' })
    const r = step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }, { kind: 'body_step', field: 'hip_size', dir: 1 }])
    expect(r.lines).toHaveLength(1)
    expect(r.clamps.map((c) => c.notice)).toEqual(['胸的大小已經是爆了。'])
    expect(bodyOf(g.state, 'pc')).toMatchObject({ bust_size: '爆', hip_size: '大', face_gender: '中性' })
  })

  it('三格都到頂：條件不成立（挑不出格子就視為不成立）；差一格就成立', () => {
    expect(condOk(pcGame({ bust_size: '爆', hip_size: '巨', face_gender: '女性化' }), MORETTI_REQUIRES)).toBe(false)
    expect(condOk(pcGame({ bust_size: '爆', hip_size: '巨', face_gender: '偏女性化' }), MORETTI_REQUIRES)).toBe(true)
    expect(condOk(pcGame({ bust_size: '巨', hip_size: '巨', face_gender: '女性化' }), MORETTI_REQUIRES)).toBe(true)
    const full = pcGame({ bust_size: '爆', hip_size: '巨', face_gender: '女性化' })
    expect(full.k.conditions.explain(MORETTI_REQUIRES, { state: full.state, stats: full.k.stats, timeRules: full.k.timeRules })).toBe('胸的大小要在「巨」以下，或臀的大小要在「大」以下，或臉的陽剛↔女性化要在「偏女性化」以下')
    // 沒有可挑的格子：挑法回傳空的，效果不會被送出
    expect(morettiEffects(full, 3)).toEqual([])
  })

  it('同一個種子挑到一樣的格子', () => {
    const body = { bust_size: '中', hip_size: '中', face_gender: '中性' }
    for (const seed of [1, 2, 3]) expect(morettiEffects(pcGame(body), seed)).toEqual(morettiEffects(pcGame(body), seed))
    const seen = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(morettiEffects(pcGame(body), i + 1))))
    expect(seen.size).toBeGreaterThan(3)
  })
})

function bodyIndexOf(field: string, body: Record<string, unknown>): number {
  return (BODY_FIELDS[field as keyof typeof BODY_FIELDS] as readonly string[]).indexOf(body[field] as string)
}


// ---- 補一：npcs 的條件 look 認 'body.<欄位>' ----

/** 主角與生成的人同一局：npcs 的 look 條件兩邊都讀。 */
function mixedGame(): { g: Game; npc: string } {
  const { game } = makeGame({ features: [STUBS, npcsFeature, creationFeature], content: [GEN_PACK], seed: 7, patch: { location: { district: 'd_a' } } })
  game.commit({ kind: 'action', action: 'test.roster', location: { district: 'd_a' }, party: [], timeline: [], changes: [{ op: 'time', minutes: 1 } as Change], outcome: { result: 'ok', summary: '建名單' } } as ReportDraft)
  const npc = Object.keys(readNpcs(game.state).gen)[0]!
  // 把這個人的身體換成已知的（直接寫存檔裡的資料，免得靠亂數）
  openExt(game.state, 'npcs')
  readNpcs(game.state).gen[npc]!.look = { figure: '勻稱', body: { bust_size: '大', bust_shape: '水滴', face_gender: '中性', hip_size: '中' } }
  game.commit({ kind: 'action', action: 'test.body', location: { ...game.state.location }, party: [], timeline: [], changes: [{ op: 'actor.ext', id: 'pc', key: 'profile', value: { look: { body: { bust_size: '小', bust_shape: '圓' } } } } as Change], outcome: { result: 'ok', summary: '放身體' } } as ReportDraft)
  return { g: game, npc }
}

describe('M6-body 補：npcs 的條件 look 認 field: "body.<欄位>"（NPC 與主角都能比身體欄）', () => {
  const { g, npc } = mixedGame()
  const t = (c: Record<string, unknown>, who?: string) => condOk(g, { kind: 'look', ...(who ? { who } : {}), ...c })

  it('value 等於（或一串裡的一個）、min、max、區間；級數照表的順序', () => {
    expect(t({ field: 'body.bust_shape', value: '水滴' }, npc)).toBe(true)
    expect(t({ field: 'body.bust_shape', value: '圓' }, npc)).toBe(false)
    expect(t({ field: 'body.bust_shape', value: ['圓', '水滴'] }, npc)).toBe(true)
    expect(t({ field: 'body.bust_size', min: '大' }, npc)).toBe(true)
    expect(t({ field: 'body.bust_size', min: '巨' }, npc)).toBe(false)
    expect(t({ field: 'body.bust_size', max: '大' }, npc)).toBe(true)
    expect(t({ field: 'body.bust_size', max: '中' }, npc)).toBe(false)
    expect(t({ field: 'body.bust_size', min: '中', max: '巨' }, npc)).toBe(true)
    expect(t({ field: 'body.face_gender', min: '偏陽剛', max: '偏女性化' }, npc)).toBe(true)
    expect(t({ field: 'body.face_gender', min: '偏女性化' }, npc)).toBe(false)
    expect(t({ field: 'body.bust_size', value: '大', min: '中' }, npc)).toBe(true)
    expect(t({ field: 'body.bust_size', value: '小', min: '中' }, npc)).toBe(false)
  })

  it('who 沒寫是主角（讀 profile.look.body），這一次條件問的人也行；沒有這個欄位、沒有 body 的人（固定 NPC、舊存檔）、不認得的人不成立', () => {
    expect(t({ field: 'body.bust_size', value: '小' })).toBe(true)
    expect(t({ field: 'body.bust_size', min: '中' })).toBe(false)
    expect(condOk(g, { kind: 'look', field: 'body.bust_size', value: '大' }, npc)).toBe(true)
    expect(t({ field: 'body.waist_size', min: '極細' }, npc)).toBe(false)
    expect(t({ field: 'body.waist_size', max: '厚實' }, npc)).toBe(false)
    expect(t({ field: 'body.bust_size', min: '平' }, 'npc_fixed')).toBe(false)
    expect(t({ field: 'body.bust_size', min: '平' }, 'nobody')).toBe(false)
    const other = Object.keys(readNpcs(g.state).gen)[1]!
    openExt(g.state, 'npcs')
    readNpcs(g.state).gen[other]!.look = {}
    expect(t({ field: 'body.bust_size', min: '平' }, other)).toBe(false)
  })

  it('look_body 的 who 指沒有 profile 的 NPC 仍是不成立（照舊）；NPC 用 look 的點號寫法', () => {
    expect(condOk(g, { kind: 'look_body', field: 'bust_size', eq: '大', who: npc })).toBe(false)
    expect(condOk(g, { kind: 'look', field: 'body.bust_size', value: '大', who: npc })).toBe(true)
  })

  it('載入檢查：欄位不在表上、值不在清單、形狀類寫 min／max、什麼都沒寫、非身體的欄位寫 min／max 都是錯誤；舊寫法不變', () => {
    const v = (c: Record<string, unknown>) => condProblems(g, { kind: 'look', ...c })
    expect(v({ field: 'body.cup', value: 'D' })[0]).toContain('沒有「cup」')
    expect(v({ field: 'body.bust_size', value: '超大' })[0]).toContain('選項')
    expect(v({ field: 'body.bust_size', value: ['大', '超大'] })[0]).toContain('選項')
    expect(v({ field: 'body.bust_size', min: '超大' })[0]).toContain('選項')
    expect(v({ field: 'body.bust_shape', min: '圓' })[0]).toContain('沒有級數')
    expect(v({ field: 'body.face_shape', max: '圓' })[0]).toContain('沒有級數')
    expect(v({ field: 'body.bust_size' })[0]).toContain('value、min 或 max')
    expect(v({ field: 'hair', value: '黑', min: '中' })[0]).toContain('只能用在身體細節')
    expect(v({ field: 'hair' })[0]).toContain('value')
    expect(v({ field: 'body.bust_size', value: '大', who: 3 })[0]).toContain('who')
    expect(v({ field: 'body.bust_shape', value: ['圓', '水滴'] })).toEqual([])
    expect(v({ field: 'body.bust_size', min: '小', max: '巨', who: 'pc' })).toEqual([])
    expect(v({ field: 'hair', value: '黑色短髮' })).toEqual([])
  })
})

// ---- 補二：body_step 的 pick ----

const PICK3 = { from: ['bust_size', 'hip_size', 'face_gender'], n: [1, 2] }
const pickFx = (over: Record<string, unknown> = {}) => ({ kind: 'body_step', pick: PICK3, dir: 1, ...over })

describe('M6-body 補：body_step 的 pick { from, n }（固定亂數從還沒到頂的格子挑）', () => {
  it('挑 n 個（n 是整數或 [最少, 最多]）各 +1 級；只挑還沒到頂的；其他欄位不動；報告一行列出每一格', () => {
    const counts = new Set<number>()
    for (let seq = 1; seq <= 40; seq++) {
      const g = pcGame({ bust_size: '爆', hip_size: '中', face_gender: '中性', bust_shape: '圓', waist_size: '細' })
      const before = bodyOf(g.state, 'pc')
      const r = step(g, [pickFx({ seq })])
      expect(r.errors).toEqual([])
      const after = bodyOf(g.state, 'pc')
      const changed = Object.keys(after).filter((f) => after[f as keyof typeof after] !== before[f as keyof typeof before])
      counts.add(changed.length)
      expect(changed.length).toBeGreaterThanOrEqual(1)
      expect(changed.length).toBeLessThanOrEqual(2)
      expect(changed.every((f) => f === 'hip_size' || f === 'face_gender')).toBe(true) // 胸已經是「爆」，不會被挑到
      for (const f of changed) expect(bodyIndexOf(f, after)).toBe(bodyIndexOf(f, before) + 1)
      expect(after.bust_shape).toBe('圓')
      expect(after.waist_size).toBe('細')
      expect(r.lines).toHaveLength(1)
      expect(r.lines[0]).toMatch(/^身體變了：/)
      expect(r.clamps).toEqual([])
    }
    expect(counts).toEqual(new Set([1, 2])) // 兩種數量都出現過
    // n 寫整數：恰好挑那麼多
    const g = pcGame({ bust_size: '中', hip_size: '中', face_gender: '中性' })
    step(g, [pickFx({ pick: { ...PICK3, n: 3 } })])
    expect(bodyOf(g.state, 'pc')).toEqual({ bust_size: '大', hip_size: '大', face_gender: '偏女性化' })
    // 開著的格子比 n 少：有幾格挑幾格；dir −1 往下
    const h = pcGame({ bust_size: '爆', hip_size: '巨', face_gender: '中性' })
    step(h, [pickFx({ pick: { ...PICK3, n: 3 } })])
    expect(bodyOf(h.state, 'pc')).toEqual({ bust_size: '爆', hip_size: '巨', face_gender: '偏女性化' })
    const d = pcGame({ bust_size: '中', hip_size: '中' })
    step(d, [pickFx({ dir: -1, pick: { from: ['bust_size', 'hip_size'], n: 2 } })])
    expect(bodyOf(d.state, 'pc')).toEqual({ bust_size: '小', hip_size: '小' })
  })

  it('全部到頂：整筆跳過並記一行（列出所有欄位）；沒有變更、不丟錯', () => {
    const g = pcGame({ bust_size: '爆', hip_size: '巨', face_gender: '女性化' })
    const before = JSON.stringify(g.state.actors.pc!.ext)
    const r = step(g, [pickFx()])
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.lines).toEqual([])
    expect(r.clamps.map((c) => c.notice)).toEqual(['胸的大小、臀的大小、臉的陽剛↔女性化都已經到頭了，身體沒有變。'])
    expect(JSON.stringify(g.state.actors.pc!.ext)).toBe(before)
  })

  it('固定亂數：同一局同一個 seq 挑到一樣的；seq 不同挑得不一樣；沒寫 seq 用報告的序號', () => {
    const body = { bust_size: '中', hip_size: '中', face_gender: '中性' }
    const run = (seq?: number) => { const g = pcGame(body); step(g, [pickFx(seq === undefined ? {} : { seq })]); return JSON.stringify(bodyOf(g.state, 'pc')) }
    for (const seq of [1, 2, 3]) expect(run(seq)).toBe(run(seq))
    expect(run()).toBe(run())
    expect(new Set(Array.from({ length: 30 }, (_, i) => run(i + 1))).size).toBeGreaterThan(3)
  })

  it('同一批裡有兩筆：後面的看得到前面的結果（到頂了就不再挑）', () => {
    const g = pcGame({ bust_size: '巨', hip_size: '大', face_gender: '偏女性化' })
    const r = step(g, [pickFx({ pick: { ...PICK3, n: 3 }, seq: 1 }), pickFx({ pick: { ...PICK3, n: 3 }, seq: 2 })])
    expect(bodyOf(g.state, 'pc')).toEqual({ bust_size: '爆', hip_size: '巨', face_gender: '女性化' })
    expect(r.lines).toHaveLength(1)
    expect(r.clamps).toHaveLength(1)
  })

  it('格式錯誤整批不收：field 與 pick 同寫、沒寫 dir、寫 to、pick 裡有形狀類或重複或不在表上的欄位、n 不合法、seq 不是整數', () => {
    const g = pcGame({})
    const bad = (fx: Record<string, unknown>) => problems(g, fx)
    expect(bad({ kind: 'body_step', field: 'bust_size', ...{ pick: PICK3, dir: 1 } })[0]).toContain('只能寫一個')
    expect(bad({ kind: 'body_step', pick: PICK3 })[0]).toContain('dir')
    expect(bad(pickFx({ to: '大' })).join()).toContain('不能用 to')
    expect(bad(pickFx({ dir: 2 }))[0]).toContain('dir')
    expect(bad(pickFx({ pick: { from: ['bust_shape'], n: 1 } }))[0]).toContain('形狀類')
    expect(bad(pickFx({ pick: { from: ['bust_size', 'bust_size'], n: 1 } }))[0]).toContain('不能重複')
    expect(bad(pickFx({ pick: { from: ['cup'], n: 1 } }))[0]).toContain('pick.from')
    expect(bad(pickFx({ pick: { from: [], n: 1 } }))[0]).toContain('pick.from')
    expect(bad(pickFx({ pick: { from: 'bust_size', n: 1 } }))[0]).toContain('pick.from')
    expect(bad(pickFx({ pick: 3 }))[0]).toContain('pick 要是')
    for (const n of [0, 4, -1, 1.5, [2, 1], [0, 2], [1, 4], [1], 'a', undefined]) expect(bad(pickFx({ pick: { ...PICK3, n } }))[0]).toContain('pick.n')
    expect(bad(pickFx({ seq: 1.5 }))[0]).toContain('seq')
    expect(bad({ kind: 'body_step', field: 'bust_size', dir: 1, seq: 1 })[0]).toContain('seq')
    expect(bad(pickFx({ text: '' }))[0]).toContain('text')
    expect(bad(pickFx({ picked: ['bust_size'] }))[0]).toContain('picked')
    expect(bad(pickFx())).toEqual([])
    expect(bad(pickFx({ seq: 3, text: '身體有一點熱。' }))).toEqual([])
    const r = step(g, [pickFx(), pickFx({ dir: 5 })])
    expect(r.errors).not.toEqual([])
    expect(r.changes).toEqual([])
  })

  it('text 進報告那一行；不給 AI；沒有主角時跳過並提醒', () => {
    const g = pcGame({ hip_size: '中' })
    const r = step(g, [pickFx({ pick: { from: ['hip_size'], n: 1 }, text: '褲頭緊了。' })])
    expect(r.lines[0]).toBe('身體變了：臀的大小從中變成大。褲頭緊了。')
    expect(JSON.stringify(g.state.actors.pc!.ext)).not.toContain('褲頭')
    for (const source of ['ai', 'player'] as const) expect(step(g, [pickFx()], source).errors.join()).toContain('body_step')
    const none = makeGame({ scenario: 'beforeCreation', features: [creationFeature], content: [MINI_PACK] }).game
    const n = none.k.effects.resolve([pickFx()], effectCtx(none.k, none.state, { source: 'builtin' }))
    expect(n.changes).toEqual([])
    expect(n.clamps[0]!.notice).toBe('還沒有主角，身體沒有變。')
  })

  it('莫雷蒂「配方」用一筆 pick 寫得出來：1～2 格各 +1、到頂的不會被挑、其他欄位不動；三格都到頂整筆跳過', () => {
    const fx = [{ kind: 'body_step', pick: { from: ['bust_size', 'hip_size', 'face_gender'], n: [1, 2] }, dir: 1 }]
    const g = pcGame({ bust_size: '中', hip_size: '中', face_gender: '中性', bust_shape: '圓', thigh_size: '粗' })
    expect(g.k.effects.validate(fx, effectCtx(g.k, g.state, { source: 'builtin' }))).toEqual([])
    const before = bodyOf(g.state, 'pc')
    step(g, fx)
    const after = bodyOf(g.state, 'pc')
    const changed = Object.keys(after).filter((f) => after[f as keyof typeof after] !== before[f as keyof typeof before])
    expect(changed.length).toBeGreaterThanOrEqual(1)
    expect(changed.length).toBeLessThanOrEqual(2)
    expect(after.bust_shape).toBe('圓')
    expect(after.thigh_size).toBe('粗')
    const top = pcGame({ bust_size: '爆', hip_size: '巨', face_gender: '女性化' })
    expect(condOk(top, MORETTI_REQUIRES)).toBe(false)
    expect(step(top, fx).changes).toEqual([])
  })
})
