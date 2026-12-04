// pending：M7-image-subjects（dev/work/M7-plan.md 第 34 張；cpp-feature）的驗收。現在是紅的：還沒有功能回答 image.subject。
// 介面已經由 M7-image-core 做好：核心掛點 image.subject（core/state/hooks.ts）、ImageSubjectPart（core/types/image.ts）、
// 合併與年齡的檢查 askSubject（shell/image/subject.ts）。這一張只加回答，不改規則。
// 規格：PROMPTS 10.8 節；dev/work/M7-image-core.md「人物（核心掛點 image.subject）」；CHARACTER 1.2（look.body 十四欄）；DATA 第 8 節（look.private）。
// 回答的寫法（給做的人）：
//   - k.hooks.on('image.subject', '<功能 id>', ({ state, subject }) => ...)；from 寫功能的 id；只讀狀態、不改；不認得這個人物就不回。
//   - creation：主角（subject.kind 是 'player'）的名字、性別（sex）、年齡（age）、look.body 的十四欄（key 是 `look.body.<欄位>`，值照存的中文詞），
//     私處 look.private 的每一條標 adult: true（key 以 `look.private.` 開頭）。
//   - npcs：NPC（subject.kind 是 'npc'）的名字、年齡、look.body（npcs 自己那一份欄位表）。隊伍成員也是 'npc'。
//   - cyberware：裝著的每一件義體一條（key 以 `cyberware` 開頭，例：`cyberware.<部位>`，值寫「左臂・軍規」這類給人看的詞）。
//   - gear：穿著的每一件一條（key 以 `gear` 開頭）。
//   - deck：有化身的人一條（key 以 `deck.avatar` 開頭）。
//   - 年齡：Actor.age（核心的欄位）由 creation（主角）與 npcs（NPC）各自帶；小於 18 的由外殼擋（不畫），回答的功能照實回。
// 跑法：npx vitest run --config vitest.pending.config.ts tests/pending/M7-image-subjects.test.ts
import { describe, expect, it } from 'vitest'
import type { ContentPack, Game, ImageSubjectRef, ItemStack, SubjectSheet } from '../../src'
import { SEX_FACT_KEY, askSubject, sheetView } from '../../src'
import type { CreationDraft } from '../../src/features/creation'
import { BODY_FIELDS, BODY_FIELD_IDS, buildCreationReport, creationFeature } from '../../src/features/creation'
import { characterFeature } from '../../src/features/character'
import { deckFeature } from '../../src/features/deck'
import { equip, gearFeature } from '../../src/features/gear'
import { HOLDER_NPC, applyEffects, makeActor, makeBodyGame, makeGame } from '../../src/testkit'
import { npcOf } from '../../src/features/npcs'
import { NPC_BODY_FIELDS } from '../../src/features/npcs/generate'
import { MINI_PACK } from '../helpers/miniContent'

const PC: ImageSubjectRef = { kind: 'player', id: 'pc' }
const sheetOf = (g: Game, s: ImageSubjectRef) => {
  const ask = askSubject(g.k, g.state, s)
  if (!ask.ok) throw new Error(`畫不了 ${s.kind}:${s.id}：${ask.reason}`)
  return ask.sheet
}

/** 每個欄位挑一個合法值（第二個選項）。 */
const FULL = Object.fromEntries(BODY_FIELD_IDS.map((f) => [f, BODY_FIELDS[f][1]!])) as Record<string, string>

const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
  ...over,
})

const created = (over: Partial<CreationDraft> = {}, rules: Record<string, unknown> = {}): Game => {
  const g = makeGame({ scenario: 'beforeCreation', features: [creationFeature], content: [MINI_PACK], patch: { rules: rules as never } }).game
  g.commit(buildCreationReport(g.k, g.state, draft(over)))
  return g
}

describe('M7-image-subjects：主角（creation）', () => {
  it('名字、性別、年齡，與 look.body 的十四欄都在 facts（key 是 look.body.<欄位>）', () => {
    const g = created({ look: { body: FULL } as never })
    const sheet = sheetOf(g, PC)
    expect(sheet.from).toContain('creation')
    expect(sheet.name).toBe('露')
    expect(sheet.age).toBe(22)
    // 性別是成人的事實（PROMPTS 10.8；M7-image-fix 第 1 項）：成人路由（「身體的私密描寫」開著）有，一般路由沒有
    const sexOf = (s: SubjectSheet) => s.facts.find((x) => x.key === SEX_FACT_KEY)
    expect(sexOf(sheetView(sheet, { adult: true, rules: g.state.rules }))).toEqual({ key: SEX_FACT_KEY, value: '女性', adult: true })
    expect(sexOf(sheetView(sheet, { adult: false, rules: g.state.rules }))).toBeUndefined()
    expect(sheet).not.toHaveProperty('sex')
    for (const f of BODY_FIELD_IDS) expect(sheet.facts).toContainEqual(expect.objectContaining({ key: `look.body.${f}`, value: FULL[f] }))
    // 一般的身體欄位不是成人的事實
    expect(sheet.facts.filter((x) => x.key.startsWith('look.body.')).every((x) => x.adult !== true)).toBe(true)
  })

  it('私處（look.private）的每一條標 adult: true；關掉「身體的私密描寫」時建角不存，也就沒有', () => {
    const on = created({ look: { body: FULL, private: { vulva: { shape: '豐厚' } } } as never })
    const priv = sheetOf(on, PC).facts.filter((x) => x.key.startsWith('look.private.'))
    expect(priv.length).toBeGreaterThan(0)
    expect(priv.every((x) => x.adult === true)).toBe(true)
    const off = created({ look: { body: FULL, private: { vulva: { shape: '豐厚' } } } as never }, { contentOff: ['intimate_body'] })
    expect(sheetOf(off, PC).facts.some((x) => x.key.startsWith('look.private.'))).toBe(false)
  })
})

describe('M7-image-subjects：NPC 與隊伍成員（npcs）', () => {
  it('NPC 有回答：名字、至少一條事實', () => {
    const { game } = makeBodyGame()
    const sheet = sheetOf(game, { kind: 'npc', id: HOLDER_NPC })
    expect(sheet.from).toContain('npcs')
    expect(sheet.name).toBe(game.state.actors[HOLDER_NPC]?.name ?? sheet.name)
    expect(sheet.facts.length).toBeGreaterThan(0)
  })

  it('隊伍成員有回答：年齡照 Actor.age', () => {
    const mate = makeActor({ id: 'npc_mate', name: '阿伴', role: 'companion', age: 31 })
    const { game } = makeBodyGame({ actors: [mate] })
    expect(game.state.party).toContain('npc_mate')
    const sheet = sheetOf(game, { kind: 'npc', id: 'npc_mate' })
    expect(sheet.name).toBe('阿伴')
    expect(sheet.age).toBe(31)
  })
})

describe('M7-image-subjects：義體、裝備、化身各一條', () => {
  it('cyberware：裝著的義體一條（key 以 cyberware 開頭）', () => {
    const { game } = makeBodyGame()
    const before = sheetOf(game, PC).facts.filter((x) => x.key.startsWith('cyberware')).length
    expect(applyEffects(game, [{ kind: 'cyber_install', blueprint: 'bp_tw_eye' }]).errors).toEqual([])
    const sheet = sheetOf(game, PC)
    expect(sheet.from).toContain('cyberware')
    expect(sheet.facts.filter((x) => x.key.startsWith('cyberware')).length).toBe(before + 1)
  })

  it('gear：穿著的一件一條（key 以 gear 開頭）', () => {
    const PACK: ContentPack = {
      id: 'img_gear',
      content: {
        blueprint: [{ id: 'bp_shirt', kind: 'armor', name: '襯衫', desc: '一件襯衫。', brand: 'b', grade: 1, legal: 'free', price: 0, size: 1, weight: 1, require: [], optional: [], armor: 0, covers: ['upper'], weight_class: 'light' }],
      },
    } as unknown as ContentPack
    const inv: ItemStack[] = [{ id: 'bp_shirt', qty: 1, data: { uid: 's1', parts: {} } }]
    const g = makeGame({ features: [characterFeature, gearFeature], content: [PACK], patch: { inventory: inv } }).game
    g.commit(equip(g.k, g.state, 'pc', 's1'))
    const sheet = sheetOf(g, PC)
    expect(sheet.from).toContain('gear')
    expect(sheet.facts.filter((x) => x.key.startsWith('gear'))).toHaveLength(1)
  })

  it('deck：有化身的人一條（key 以 deck.avatar 開頭）', () => {
    const g = makeGame({ features: [deckFeature], pc: { ext: { deck: { avatar: { gender: 'female', parts: ['tail'] } } } } }).game
    const sheet = sheetOf(g, PC)
    expect(sheet.from).toContain('deck')
    expect(sheet.facts.filter((x) => x.key.startsWith('deck.avatar'))).toHaveLength(1)
  })
})

describe('M7-image-subjects：拿掉其中一個功能不崩', () => {
  it('只裝 creation、只裝 deck、什麼都不裝：問 image.subject 不丟錯', () => {
    const only = created({ look: { body: FULL } as never })
    expect(() => askSubject(only.k, only.state, PC)).not.toThrow()
    const deckOnly = makeGame({ features: [deckFeature] }).game
    expect(() => askSubject(deckOnly.k, deckOnly.state, { kind: 'npc', id: 'npc_nobody' })).not.toThrow()
    const none = makeGame().game
    expect(askSubject(none.k, none.state, PC)).toEqual({ ok: false, reason: '這個人物沒有可以畫的資料。' })
  })
})

describe('M7-image-subjects：補的邊界（只讀、不越界、不寫年齡類的詞）', () => {
  it('生成的 NPC：look.body 十四欄與身材帶都在 facts；年齡照 Actor.age；不標成人', () => {
    const { game } = makeBodyGame()
    const base = npcOf(game.k, game.state, HOLDER_NPC)!
    const body = Object.fromEntries(Object.entries(NPC_BODY_FIELDS).map(([f, list]) => [f, list[0]!]))
    const gen = { ...base, id: 'npc_gen_t', name: '路人甲', source: 'gen' as const, age: 40, look: { figure: '勻稱', body } }
    game.commit({ kind: 'system', action: 'test.gen', location: {}, party: [], timeline: [], changes: [{ op: 'npcs.gen', npc: gen } as never], outcome: { result: 'ok', summary: '測試。' } })
    const sheet = sheetOf(game, { kind: 'npc', id: 'npc_gen_t' })
    expect(sheet.age).toBe(40)
    for (const f of Object.keys(NPC_BODY_FIELDS)) expect(sheet.facts).toContainEqual(expect.objectContaining({ key: `look.body.${f}`, value: body[f] }))
    expect(sheet.facts).toContainEqual(expect.objectContaining({ key: 'look.figure', value: '勻稱' }))
    // npcs 自己不標成人；性別由外殼合併成一條成人的事實（M7-image-fix 第 1 項），不算在內
    expect(sheet.facts.filter((x) => x.key !== SEX_FACT_KEY).every((x) => x.adult !== true)).toBe(true)
  })

  it('kind 不對、查不到的人不回答；主角不被 npcs 回答、NPC 不被 creation 回答', () => {
    const { game } = makeBodyGame()
    expect(askSubject(game.k, game.state, { kind: 'npc', id: 'npc_nobody' })).toEqual({ ok: false, reason: '這個人物沒有可以畫的資料。' })
    expect(askSubject(game.k, game.state, { kind: 'vehicle', id: 'pc' })).toEqual({ ok: false, reason: '這個人物沒有可以畫的資料。' })
    expect(sheetOf(game, PC).from).not.toContain('npcs')
    expect(sheetOf(game, { kind: 'npc', id: HOLDER_NPC }).from).not.toContain('creation')
  })

  it('化身只有性別時不回答（性別不從 deck 洩出去）；化身的一條不含成人的標記', () => {
    const only = makeGame({ features: [deckFeature], pc: { ext: { deck: { avatar: { gender: 'female' } } } } }).game
    expect(askSubject(only.k, only.state, PC)).toEqual({ ok: false, reason: '這個人物沒有可以畫的資料。' })
    const g = makeGame({ features: [deckFeature], pc: { ext: { deck: { avatar: { gender: 'female', parts: ['tail', 'extra'], text: '銀色的光紋' } } } } }).game
    const fact = sheetOf(g, PC).facts.find((x) => x.key === 'deck.avatar')!
    expect(fact.adult).toBeUndefined()
    expect(fact.value).toContain('尾')
    expect(fact.value).toContain('銀色的光紋')
    expect(fact.value).not.toContain('female')
  })

  it('義體同一部位兩件：key 不重複（cyberware.<部位>.<第幾件>）', () => {
    const { game } = makeBodyGame()
    expect(applyEffects(game, [{ kind: 'cyber_install', blueprint: 'bp_tw_eye' }]).errors).toEqual([])
    const keys = sheetOf(game, PC).facts.filter((x) => x.key.startsWith('cyberware')).map((x) => x.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.some((x) => /^cyberware\.eye\.1$/.test(x))).toBe(true)
  })
})
