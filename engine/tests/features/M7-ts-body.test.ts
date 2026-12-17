// M7-ts-body（dev/work/M7-ts-body.md；M7-plan 第 41 張）的驗收（原 pending，做完搬到這裡）：creation 替主角回答身體的掛點，表改用核心的，建角與 NPC 生成照性別查表。
// 介面由 M7-ts-core 做好：core/types/body.ts（欄位表、器官、GENDER_BODY_DEFAULTS）、core/rules/body.ts（純函式、性別查表、bodyOf、planBody、bodyPatch）、
// 核心掛點 body.of、body.patch、body.block（core/state/hooks.ts）、核心變更 actor.gender。這一張只讓功能回答、改用核心的表，不改核心。
// 規格：CHARACTER 1.2、1.3；DATA 第 8 節（look.private.organs）；DECISIONS「M7 第四批裁決」「性別照身體查表」「M7 延後項目的處置」第 11 條；dev/adr/0024 D12；不變式 1585～1587（搬到 tests/features 時改 dev/invariants.md 的「哪裡驗」）。
//
// 分兩段（工單建議可以拆成 41a、41b 派，見工單）：
//   A（41a）creation 替主角回答 body.of、body.patch；look.private.organs；私處的組字、成人分頁、生圖的人物資料照器官；cyberware 回答 body.block；
//           creation、npcs 的欄位表改從核心匯入（同一個物件）；body_step 改身體之後照表重算性別。
//   B（41b）建角照性別查表擋（先選性別，再只列這個性別允許的胸與臉）；NPC 生成落在表允許的格子裡。
//
// 這一張一起改了期望值的舊測試（照新規則改期望值，不是刪）：
//   - tests/features/M6-body.test.ts「給畫面的下拉」（男性的胸只剩「平」、臉只剩陽剛兩級；預設多了男性的臉「偏陽剛」）；
//     「男性沒選胸的大小，預設「平」；可以改」（男性的胸不能選「大」了；男性沒寫的臉存「偏陽剛」；男娘沒寫的胸存「平」）；
//     「不改傳進來的草稿；存讀之後 look.body 還在」（男性多存臉「偏陽剛」）。
//   - 其他用男性、男娘、TS 建角而且寫了胸或臉的測試，照查表給合法的值（M7-image-subjects 的男性已經是平胸、陽剛）。
// 跑法：npx vitest run tests/features/M7-ts-body.test.ts

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Game, GenderId, ImageSubjectRef, ReportDraft } from '../../src'
import {
  BODY_FIELDS as CORE_BODY_FIELDS, BODY_FIELD_IDS as CORE_BODY_FIELD_IDS, BODY_FIELD_LABELS as CORE_BODY_FIELD_LABELS, BODY_GRADED as CORE_BODY_GRADED, BODY_PARTS as CORE_BODY_PARTS,
  BODY_SHAPES as CORE_BODY_SHAPES, DEFAULT_ORGANS, GENDER_BODY_DEFAULTS, GENDER_IDS, ORGANS, ORGAN_IDS, PRIVATE_DETAILS as CORE_PRIVATE_DETAILS, Rng,
  askSubject, bodyIndex as coreBodyIndex, bodyOf as bodySheetOf, bodyPatch, effectCtx, genderBodyChoices, genderOfBody, isBodyField as coreIsBodyField,
  isGradedField as coreIsGradedField, sheetView,
} from '../../src'
import type { CreationDraft } from '../../src/features/creation'
import * as creation from '../../src/features/creation'
import { FIGURES, NPC_BODY_FIELDS, NPC_BODY_GRADED, drawLookBody } from '../../src/features/npcs/generate'
import { BODY_PC, makeBodyGame, makeGame } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, any>
const GENDERS = GENDER_IDS as readonly GenderId[]
const PC: ImageSubjectRef = { kind: 'player', id: 'pc' }

// ---- 建角的一局（同 M6-body、M6-private-fields） ----

const setup = (rules: Rec = {}): Game => makeGame({ scenario: 'beforeCreation', features: [creation.creationFeature], content: [MINI_PACK], patch: { rules: rules as never } }).game
const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
  ...over,
})
const created = (over: Partial<CreationDraft> = {}, rules: Rec = {}): Game => {
  const g = setup(rules)
  g.commit(creation.buildCreationReport(g.k, g.state, draft(over)))
  return g
}
const lookOf = (g: Game): Rec => (g.state.actors.pc!.ext.profile as Rec).look
const apply = (g: Game, changes: Change[]) =>
  g.commit({ kind: 'system', action: 'test.body', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '改身體' } } as ReportDraft)
/** bodyPatch 一定要回傳變更（不是原因）；回傳原因時測試直接失敗並印出來。 */
const patchOk = (g: Game, patch: Parameters<typeof bodyPatch>[3]): Change[] => {
  const out = bodyPatch(g.k, g.state, 'pc', patch)
  if (typeof out === 'string') throw new Error(`bodyPatch 擋下：${out}`)
  return out
}

const TS_LOOK = { hair: '黑色長髮', body: { bust_size: '大', bust_size_text: '很挺', hip_shape: '心形' }, private: { penis: { size: '中', shape: '直' }, detail: '自然' } }
const SURGERY = { organs: ['vulva'] as const, private: { vulva: { size: '小', shape: '花瓣狀' }, penis: null } }

// ===================================================================================================================
describe('A：creation 替主角回答 body.of（41a 第 1 項）', () => {
  it('建角建出來的主角：owner 是 creation；body 是存的十四欄（不含 _text）；private 是存的大小與類型；沒寫 organs 照性別', () => {
    const g = created({ gender: 'trans_f', look: TS_LOOK as never })
    expect(bodySheetOf(g.k, g.state, 'pc')).toEqual({
      who: 'pc', owner: 'creation', gender: 'trans_f', organs: ['penis'], organsSet: false,
      body: { bust_size: '大', hip_shape: '心形' }, private: { penis: { size: '中', shape: '直' } },
    })
  })

  it('只替主角回答：主角有回答；別的角色、沒有這個人是 null（M7 只做主角，Q37）', () => {
    const g = created()
    g.state.actors.npc_x = { ...g.state.actors.pc!, id: 'npc_x', name: '甲', role: 'npc', ext: { profile: { look: { body: { bust_size: '爆' } } } } }
    expect(bodySheetOf(g.k, g.state, 'pc')).toMatchObject({ who: 'pc', owner: 'creation' })
    expect(bodySheetOf(g.k, g.state, 'npc_x')).toBeNull()
    expect(bodySheetOf(g.k, g.state, 'nobody')).toBeNull()
  })

  it('沒有 profile 的主角（工廠做的）也回答：身體是空的', () => {
    const { game } = makeBodyGame({ pc: { ...BODY_PC, gender: 'female' } })
    expect(bodySheetOf(game.k, game.state, 'pc')).toEqual({ who: 'pc', owner: 'creation', gender: 'female', organs: ['vulva'], organsSet: false, body: {}, private: {} })
  })
})

describe('A：creation 回答 body.patch（41a 第 2～5 項）', () => {
  it('只改寫到的欄位：胸變「大」，其餘欄位、_text、外觀的其他部位、私處都不變；性別沒變不接 actor.gender', () => {
    const g = created({ look: { hair: '黑色短髮', body: { bust_size: '中', bust_size_text: '很挺', waist_size: '細' }, private: { vulva: { size: '中' } } } as never })
    const out = patchOk(g, { body: { bust_size: '大' } })
    expect(out.some((c) => c.op === 'actor.gender')).toBe(false)
    apply(g, out)
    expect(lookOf(g).body).toEqual({ bust_size: '大', bust_size_text: '很挺', waist_size: '細' })
    expect(lookOf(g).hair).toBe('黑色短髮')
    expect(lookOf(g).private).toEqual({ vulva: { size: '中' } })
  })

  it('欄位或值不在表上：回傳給玩家看的一句，不丟錯', () => {
    const g = created()
    expect(bodyPatch(g.k, g.state, 'pc', { body: { bust_size: '超大' } })).toBe('胸的大小沒有「超大」這個選項。')
    expect(bodyPatch(g.k, g.state, 'pc', { body: { cup: 'D' } } as never)).toBe('身體沒有「cup」這一格。')
  })

  it('手術的樣子：TS 換成只有陰部 → look.private.organs 明寫、陰部有值、陰莖那一組拿掉、細節照舊；性別照表換成女性（核心接的 actor.gender）', () => {
    const g = created({ gender: 'trans_f', look: TS_LOOK as never })
    const out = patchOk(g, SURGERY as never)
    expect(out.filter((c) => c.op === 'actor.gender')).toEqual([{ op: 'actor.gender', id: 'pc', gender: 'female' }])
    apply(g, out)
    expect(lookOf(g).private).toEqual({ organs: ['vulva'], vulva: { size: '小', shape: '花瓣狀' }, detail: '自然' })
    expect(g.state.actors.pc!.gender).toBe('female')
    expect(bodySheetOf(g.k, g.state, 'pc')).toMatchObject({ gender: 'female', organs: ['vulva'], organsSet: true, private: { vulva: { size: '小', shape: '花瓣狀' } } })
    // 存讀之後還在
    expect(g.load(g.save())).toBeNull()
    expect(lookOf(g).private.organs).toEqual(['vulva'])
  })

  it('性別換了：沒存的胸、臉照原本性別的預設寫進 look.body（男 → 男娘時臉寫「偏陽剛」）', () => {
    const g = created({ gender: 'male' })
    apply(g, patchOk(g, { body: { bust_size: '小' } }))
    expect(g.state.actors.pc!.gender).toBe('femboy')
    expect(lookOf(g).body).toMatchObject({ bust_size: '小', face_gender: '偏陽剛' })
  })

  it('沒有 profile 的主角改身體：建出 profile.look（不動別的 ext）', () => {
    const { game } = makeBodyGame({ pc: { ...BODY_PC, gender: 'female' } })
    const bridge = JSON.stringify(game.state.actors.pc!.ext.bridge)
    apply(game, patchOk(game, { body: { hip_size: '大' } }))
    expect((game.state.actors.pc!.ext.profile as Rec).look.body).toEqual({ hip_size: '大' })
    expect(JSON.stringify(game.state.actors.pc!.ext.bridge)).toBe(bridge)
  })
})

describe('A：私處照器官（41a 第 6、7 項）', () => {
  it('readPrivate 留著合格的 organs，不合格的略過', () => {
    expect(creation.readPrivate({ organs: ['vulva'], vulva: { size: '小' } })).toEqual({ organs: ['vulva'], vulva: { size: '小' } })
    expect(creation.readPrivate({ organs: ['vulva', 'penis'] })).toEqual({ organs: ['penis', 'vulva'] })
    for (const bad of [[], ['tail'], ['vulva', 'vulva'], 'vulva']) expect(creation.readPrivate({ organs: bad, detail: '自然' }), JSON.stringify(bad)).toEqual({ detail: '自然' })
  })

  it('privateText、adultLookText 照 organsOf：寫了 organs 就照它，不照性別', () => {
    const priv = { organs: ['vulva'], penis: { size: '大' }, vulva: { size: '小', shape: '花瓣狀' } }
    expect(creation.privateText(priv, 'trans_f')).toBe('私處：陰部陰蒂小、陰唇花瓣狀。')
    expect(creation.adultLookText({ body: { bust_size: '大' }, private: priv }, 'trans_f')).toBe('胸：大小大。私處：陰部陰蒂小、陰唇花瓣狀。')
    // 沒寫 organs：照性別，和以前一樣（扶他兩組、陰莖在前）
    expect(creation.privateText({ penis: { size: '大' }, vulva: { size: '小' } }, 'futa')).toBe('私處：陰莖大小大；陰部陰蒂小。')
    expect(creation.privateText({ penis: { size: '大' }, vulva: { size: '小' } }, 'male')).toBe('私處：陰莖大小大。')
  })

  it('手術之後：成人的組字、建角之後改私處（creation.private）都照新的器官；改私處不會把 organs 弄丟', () => {
    const g = created({ gender: 'trans_f', look: TS_LOOK as never })
    apply(g, patchOk(g, SURGERY as never))
    const text = creation.adultLookText(lookOf(g), g.state.actors.pc!.gender)
    expect(text).toContain('陰部')
    expect(text).not.toContain('陰莖')
    g.commit(creation.privateDraft(g.k, g.state, 'pc', { vulva: { size: '中', shape: '豐厚' }, detail: '光滑' }))
    expect(lookOf(g).private).toEqual({ organs: ['vulva'], vulva: { size: '中', shape: '豐厚' }, detail: '光滑' })
    expect(() => creation.privateDraft(g.k, g.state, 'pc', { penis: { size: '大' } })).toThrow('沒有陰莖那一組')
    // 玩家自己不能寫 organs（器官只由手術改）
    expect(creation.privateBlock({ organs: ['penis'] }, 'female')).toBe('私處沒有「organs」這個欄位。')
  })
})

describe('A：生圖的人物資料帶器官（41a 第 11 項）', () => {
  const sheetOf = (g: Game) => {
    const ask = askSubject(g.k, g.state, PC)
    if (!ask.ok) throw new Error(ask.reason)
    return ask.sheet
  }

  it('organs 明寫時多一條 look.private.organs（值是 penis、vulva、both；標 adult）；私處的組照器官', () => {
    const g = created({ gender: 'trans_f', look: TS_LOOK as never })
    // 還沒動過手術（organs 沒明寫）：沒有這一條，舊存檔的人物資料指紋不變
    expect(sheetOf(g).facts.some((f) => f.key === 'look.private.organs')).toBe(false)
    apply(g, patchOk(g, SURGERY as never))
    const facts = sheetOf(g).facts
    expect(facts).toContainEqual({ key: 'look.private.organs', value: 'vulva', adult: true })
    expect(facts.some((f) => f.key.startsWith('look.private.vulva.'))).toBe(true)
    expect(facts.some((f) => f.key.startsWith('look.private.penis.'))).toBe(false)
    // 一般路由、關掉「身體的私密描寫」都看不到
    expect(sheetView(sheetOf(g), { adult: false, rules: g.state.rules }).facts.some((f) => f.key === 'look.private.organs')).toBe(false)
    const off = { ...g.state.rules, contentOff: ['intimate_body'] }
    expect(sheetView(sheetOf(g), { adult: true, rules: off }).facts.some((f) => f.key === 'look.private.organs')).toBe(false)
  })
})

describe('A：cyberware 回答 body.block（41a 第 12 項）', () => {
  const bp = (id: string, slot: string, over: Rec = {}) => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 2, legal: 'register', price: 900, require: [], optional: [], invasiveness: 'invasive', sink_cost: 4, slot, ...over })
  const PACK = { id: 'ts_cyber', content: { blueprint: [bp('bp_priv', 'intimate', { name: '私密模組' }), bp('bp_priv2', 'intimate', { name: '私密模組二' }), bp('bp_arm', 'arm', { name: '軍規臂' })] } } as unknown as ContentPack
  const piece = (uid: string, id: string, slot: string, over: Rec = {}) => ({ uid, bp: id, slot, parts: {}, sink: 2, at: 0, registered: true, ...over })
  const gameWith = (pieces: Rec[]): Game => {
    const { game } = makeBodyGame({ base: [PACK], pc: { ...BODY_PC, gender: 'trans_f' } })
    ;(game.state.actors.pc!.ext as Rec).cyber = { pieces }
    return game
  }

  it('私密部位裝著義體：改器官或私處的大小類型都擋，原因列出每一件（含休養中、不生效的）；只改 body 的不擋', () => {
    const g = gameWith([piece('a', 'bp_priv', 'intimate'), piece('b', 'bp_arm', 'arm_l'), piece('c', 'bp_priv2', 'intimate', { off: { why: 'manual' } })])
    const why = '私密部位還裝著私密模組、私密模組二，要先拆下來。'
    expect(bodyPatch(g.k, g.state, 'pc', SURGERY as never)).toBe(why)
    expect(bodyPatch(g.k, g.state, 'pc', { private: { penis: { size: '大' } } })).toBe(why)
    expect(Array.isArray(bodyPatch(g.k, g.state, 'pc', { body: { bust_size: '大' } }))).toBe(true)
  })

  it('私密部位沒有義體（只有手臂）：照樣改得動', () => {
    const g = gameWith([piece('b', 'bp_arm', 'arm_l')])
    apply(g, patchOk(g, SURGERY as never))
    expect(g.state.actors.pc!.gender).toBe('female')
  })
})

describe('A：「身體的私密描寫」關掉（41a 第 13 項）', () => {
  it('bodyPatch 照樣能改 organs（改身體不受篩選；手術能不能做是 bodywork 的事）；look.private 只寫 organs，不寫大小與類型', () => {
    const g = created({ gender: 'trans_f', look: { body: { bust_size: '大' } } as never }, { contentOff: ['intimate_body'] })
    expect(lookOf(g).private).toBeUndefined()
    apply(g, patchOk(g, SURGERY as never))
    expect(lookOf(g).private).toEqual({ organs: ['vulva'] })
    expect(g.state.actors.pc!.gender).toBe('female')
  })
})

describe('A：欄位表改從核心匯入（41a 第 8、10 項）', { tags: ['code'] }, () => {
  it('creation 照舊匯出同樣的名字，而且和核心的是同一個物件', () => {
    expect(creation.BODY_FIELDS).toBe(CORE_BODY_FIELDS)
    expect(creation.BODY_FIELD_IDS).toBe(CORE_BODY_FIELD_IDS)
    expect(creation.BODY_GRADED).toBe(CORE_BODY_GRADED)
    expect(creation.BODY_SHAPES).toBe(CORE_BODY_SHAPES)
    expect(creation.BODY_FIELD_LABELS).toBe(CORE_BODY_FIELD_LABELS)
    expect(creation.BODY_PARTS).toBe(CORE_BODY_PARTS)
    expect(creation.PRIVATE_GROUPS).toBe(ORGANS)
    expect(creation.PRIVATE_GROUP_KEYS).toBe(ORGAN_IDS)
    expect(creation.PRIVATE_DETAILS).toBe(CORE_PRIVATE_DETAILS)
    expect(creation.bodyIndex).toBe(coreBodyIndex)
    expect(creation.isBodyField).toBe(coreIsBodyField)
    expect(creation.isGradedField).toBe(coreIsGradedField)
    for (const g of GENDERS) expect(creation.privateGroupsOf(g)).toEqual([...DEFAULT_ORGANS[g]])
  })

  it('npcs 沒有自己的欄位表了：NPC_BODY_FIELDS、NPC_BODY_GRADED 就是核心的', () => {
    expect(NPC_BODY_FIELDS).toBe(CORE_BODY_FIELDS)
    expect(NPC_BODY_GRADED).toBe(CORE_BODY_GRADED)
  })
})

describe('A：body_step 改身體之後照表重算性別（41a 第 9 項；BOND_QUESTS 蜜腺戰敗的一次性變化也走這裡）', () => {
  const pcGame = (body: Rec | undefined, gender: GenderId): Game => {
    const { game } = makeGame({ features: [creation.creationFeature], content: [MINI_PACK], pc: { gender }, patch: { time: { day: 3, hour: 10, minute: 0 } } })
    apply(game, [{ op: 'actor.ext', id: 'pc', key: 'profile', value: { look: body ? { body } : {} } }])
    return game
  }
  const step = (g: Game, fx: Rec[]) => {
    const r = g.k.effects.resolve(fx as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    apply(g, r.changes)
    return r
  }

  it('男性的胸 +1（平 → 小）：變男娘；變更裡有 actor.gender；臉照男性的預設寫「偏陽剛」', () => {
    const g = pcGame({}, 'male')
    const r = step(g, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(r.changes).toContainEqual({ op: 'actor.gender', id: 'pc', gender: 'femboy' })
    expect(g.state.actors.pc!.gender).toBe('femboy')
    expect((g.state.actors.pc!.ext.profile as Rec).look.body).toEqual({ bust_size: '小', face_gender: '偏陽剛' })
  })

  it('男娘的胸長到「中」→ TS；女性改胸不換；改腰不查表（舊存檔的男性胸是「大」照舊是男性）', () => {
    const f = pcGame({ bust_size: '小' }, 'femboy')
    step(f, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(f.state.actors.pc!.gender).toBe('trans_f')
    const w = pcGame({ bust_size: '中' }, 'female')
    step(w, [{ kind: 'body_step', field: 'bust_size', dir: 1 }])
    expect(w.state.actors.pc!.gender).toBe('female')
    const old = pcGame({ bust_size: '大' }, 'male')
    const r = step(old, [{ kind: 'body_step', field: 'waist_size', dir: 1 }])
    expect(r.changes.some((c) => c.op === 'actor.gender')).toBe(false)
    expect(old.state.actors.pc!.gender).toBe('male')
  })
})

// ===================================================================================================================
describe('B：建角照性別查表（41b；CHARACTER 1.3「建角的順序」）', () => {
  const blocks = (gender: string, body: Rec) => {
    const g = setup()
    return creation.creationBlocks(g.k, g.state, draft({ gender, look: { body } as never }))
  }

  it('對不上查表的擋在第 1 步，原因是核心的那一句', () => {
    expect(blocks('male', { bust_size: '小' })).toEqual([{ step: 'basics', reason: '男性只能是平胸。' }])
    expect(blocks('male', { bust_size: '平', face_gender: '中性' })).toEqual([{ step: 'basics', reason: '男性的臉只能是陽剛或偏陽剛。' }])
    expect(blocks('femboy', { bust_size: '中' })[0]!.reason).toBe('男娘的胸只能是平或小。')
    expect(blocks('femboy', { bust_size: '平', face_gender: '陽剛' })[0]!.reason).toBe('平胸的男娘，臉要在中性以上。')
    expect(blocks('trans_f', { bust_size: '小' })[0]!.reason).toBe('TS 的胸要在中以上。')
    const g = setup()
    expect(() => creation.buildCreationReport(g.k, g.state, draft({ gender: 'male', look: { body: { bust_size: '大' } } as never }))).toThrow('男性只能是平胸。')
  })

  it('下拉列得出來的每一種組合都收得下；女性、扶他的胸與臉不限', () => {
    for (const gender of GENDERS) {
      for (const bust of genderBodyChoices(gender).bust_size) {
        for (const face of genderBodyChoices(gender, { bust_size: bust }).face_gender) {
          expect(blocks(gender, { bust_size: bust, face_gender: face }), `${gender} ${bust}/${face}`).toEqual([])
        }
      }
    }
    expect(genderBodyChoices('female').bust_size).toEqual([...CORE_BODY_FIELDS.bust_size])
    expect(genderBodyChoices('futa').face_gender).toEqual([...CORE_BODY_FIELDS.face_gender])
  })

  it('bodyOptions(性別, 已經選的)：胸與臉只列允許的（= genderBodyChoices）；預設照 GENDER_BODY_DEFAULTS；其餘欄位照舊全列', () => {
    for (const gender of GENDERS) {
      for (const picked of [{}, { bust_size: '小' }, { face_gender: '陽剛' }]) {
        const rows = creation.bodyOptions(gender, picked)
        const want = genderBodyChoices(gender, picked)
        const row = (f: string) => rows.find((r) => r.field === f)!
        expect(row('bust_size').options, `${gender} ${JSON.stringify(picked)}`).toEqual(want.bust_size)
        expect(row('face_gender').options).toEqual(want.face_gender)
        expect(row('waist_size').options).toEqual([...CORE_BODY_FIELDS.waist_size])
        expect(rows.filter((r) => r.default !== null).map((r) => [r.field, r.default])).toEqual(Object.entries(GENDER_BODY_DEFAULTS[gender]))
      }
    }
    // creationLook 帶著草稿已經選的
    const g = setup()
    expect(creation.creationLook(g.k, g.state, draft({ gender: 'femboy', look: { body: { bust_size: '小' } } as never })).body).toEqual(creation.bodyOptions('femboy', { bust_size: '小' }))
  })

  it('建角下拉的胸與臉（M7-fix-creation-start）：五種性別各自的清單寫死比對；男娘平胸與小胸兩種', () => {
    const opt = (gender: string, picked: Record<string, string>, f: string) => creation.bodyOptions(gender, picked).find((r) => r.field === f)!.options
    const FACE = ['陽剛', '偏陽剛', '中性', '偏女性化', '女性化']
    const BUST = ['平', '小', '中', '大', '巨', '爆']
    expect([opt('male', {}, 'bust_size'), opt('male', {}, 'face_gender')]).toEqual([['平'], ['陽剛', '偏陽剛']])
    expect([opt('female', {}, 'bust_size'), opt('female', {}, 'face_gender')]).toEqual([BUST, FACE])
    expect([opt('femboy', {}, 'bust_size'), opt('femboy', {}, 'face_gender')]).toEqual([['平', '小'], ['中性', '偏女性化', '女性化']])
    expect([opt('trans_f', {}, 'bust_size'), opt('trans_f', {}, 'face_gender')]).toEqual([['中', '大', '巨', '爆'], FACE])
    expect([opt('futa', {}, 'bust_size'), opt('futa', {}, 'face_gender')]).toEqual([BUST, FACE])
    // 男娘：平胸臉中性以上；小胸臉不限
    expect(opt('femboy', { bust_size: '平' }, 'face_gender')).toEqual(['中性', '偏女性化', '女性化'])
    expect(opt('femboy', { bust_size: '小' }, 'face_gender')).toEqual(FACE)
    // 臉選了陽剛，男娘的胸只剩小
    expect(opt('femboy', { face_gender: '陽剛' }, 'bust_size')).toEqual(['小'])
  })

  it('建角沒寫的胸與臉存這個性別的預設（GENDER_BODY_DEFAULTS）；bodyDefaults 就是它', () => {
    for (const gender of GENDERS) expect(creation.bodyDefaults(gender)).toEqual(GENDER_BODY_DEFAULTS[gender])
    expect(lookOf(created({ gender: 'male' })).body).toEqual({ bust_size: '平', face_gender: '偏陽剛' })
    expect(lookOf(created({ gender: 'femboy' })).body).toEqual({ bust_size: '平' })
    expect(lookOf(created({ gender: 'trans_f', look: { hair: '黑' } as never })).body).toBeUndefined()
  })
})

describe('B：NPC 生成落在表允許的格子裡（41b；DECISIONS「性別照身體查表」補）', () => {
  const draws = (gender: string, n = 400) => {
    const rng = new Rng(2026)
    const out: Array<Record<string, string>> = []
    for (let i = 0; i < n; i++) for (const body of ['fem', 'masc', 'andro']) for (const [figure] of FIGURES) out.push(drawLookBody(rng, gender, body, figure))
    return out
  }

  it('每一種性別抽出來的身體，查表都回到那個性別', () => {
    for (const gender of GENDERS) {
      for (const b of draws(gender, 60)) expect(genderOfBody(b, DEFAULT_ORGANS[gender], gender), `${gender} ${b.bust_size}/${b.face_gender}`).toBe(gender)
    }
  })

  it('男：平胸、臉只在陽剛兩級；男娘：胸只有平與小，小約三成；TS：胸從中以上抽', () => {
    const male = draws('male')
    expect(male.every((b) => b.bust_size === '平' && ['陽剛', '偏陽剛'].includes(b.face_gender!))).toBe(true)
    const femboy = draws('femboy')
    expect(femboy.every((b) => b.bust_size === '平' || b.bust_size === '小')).toBe(true)
    const small = femboy.filter((b) => b.bust_size === '小').length / femboy.length
    expect(small).toBeGreaterThan(0.2)
    expect(small).toBeLessThan(0.4)
    expect(femboy.filter((b) => b.bust_size === '平').every((b) => coreBodyIndex('face_gender', b.face_gender) >= coreBodyIndex('face_gender', '中性'))).toBe(true)
    const ts = draws('trans_f')
    expect(ts.every((b) => coreBodyIndex('bust_size', b.bust_size) >= coreBodyIndex('bust_size', '中'))).toBe(true)
    // TS 的胸照身材帶走：豐腴的平均比纖細的大
    const avg = (fig: string) => {
      const rng = new Rng(7)
      const xs = Array.from({ length: 300 }, () => coreBodyIndex('bust_size', drawLookBody(rng, 'trans_f', 'fem', fig as never).bust_size))
      return xs.reduce((s, x) => s + x, 0) / xs.length
    }
    expect(avg('豐腴')).toBeGreaterThan(avg('纖細'))
  })
})
