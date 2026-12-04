// 驗收測試：dev/work/M7-ts-core.md（cpp-architect）。TS 系統的核心接縫：身體的欄位表進核心（core/types/body.ts）、純函式與性別查表（core/rules/body.ts）、
// 三個掛點 body.of、body.patch、body.block（core/state/hooks.ts；呼叫的函式 bodyOf、planBody、bodyPatch 在 core/rules/body.ts）、核心變更 actor.gender。
// 規格：CHARACTER 1.2、1.3 節；DATA 第 8 節；dev/adr/0024 D12；DECISIONS「M7 第四批裁決」「性別照身體查表」；不變式 1576～1584（dev/invariants.md「M7-ts」）。
// 這個測試可以 import 功能（測試不受分層限制）：三份欄位表（核心、creation、npcs）在這裡對齊；bodyDefault、bodyValue 和 creation 的預設逐格比（經 body_step 的說明句）。

import { describe, expect, it } from 'vitest'
import type { BodyField, BodyPatch, BodyQuery, BodySheet, Change, Feature, GameState, GenderId, Kernel, OrganId, ReportDraft } from '../../src'
import {
  BODY_FIELDS, BODY_FIELD_IDS, BODY_FIELD_LABELS, BODY_GRADED, BODY_PARTS, BODY_SHAPES, BODY_UNAVAILABLE, ChangeError, DEFAULT_ORGANS, GENDER_BODY_DEFAULTS, GENDER_BUST_TS_FROM,
  GENDER_FACE_MALE_UPTO, GENDER_IDS, GENDER_LABELS, ORGANS, ORGAN_IDS, PRIVATE_DETAILS, bodyDefault, bodyIndex, bodyOf, bodyPatch, bodySteps, bodyToward, bodyValue, effectCtx,
  genderBodyChoices, genderBodyProblem, genderInputsChanged, genderOfBody, isBodyField, isGradedField, isOrgan, organKey, organsOf, planBody,
} from '../../src'
import * as creation from '../../src/features/creation'
import { SUBJECT_SEX } from '../../src/features/creation/subject'
import { NPC_BODY_FIELDS, NPC_BODY_GRADED, npcBodyIndex } from '../../src/features/npcs/generate'
import { makeGame, makeKernel, makeState } from '../../src/testkit'

type Rec = Record<string, any>
const GENDERS = GENDER_IDS as readonly GenderId[]

// ===================================================================================================================
describe('欄位表：核心、creation、npcs 三份一致（1576）', () => {
  it('十四欄、有級數與形狀類、欄位名、部位：核心等於 creation', () => {
    expect(BODY_FIELDS).toEqual(creation.BODY_FIELDS)
    expect(BODY_FIELD_IDS).toEqual(creation.BODY_FIELD_IDS)
    expect(BODY_GRADED).toEqual(creation.BODY_GRADED)
    expect(BODY_SHAPES).toEqual(creation.BODY_SHAPES)
    expect(BODY_FIELD_LABELS).toEqual(creation.BODY_FIELD_LABELS)
    expect(BODY_PARTS).toEqual(creation.BODY_PARTS)
    expect(BODY_PARTS.flatMap((p) => p.fields)).toEqual(BODY_FIELD_IDS)
  })

  it('私處：ORGANS 等於 creation 的 PRIVATE_GROUPS、ORGAN_IDS 等於 PRIVATE_GROUP_KEYS（陰莖在前）、細節九個一樣', () => {
    expect(ORGAN_IDS).toEqual(['penis', 'vulva'])
    expect([...ORGAN_IDS]).toEqual([...creation.PRIVATE_GROUP_KEYS])
    for (const o of ORGAN_IDS) expect(ORGANS[o]).toEqual(creation.PRIVATE_GROUPS[o])
    expect(PRIVATE_DETAILS).toEqual(creation.PRIVATE_DETAILS)
  })

  it('每種性別的預設器官等於 creation 的 privateGroupsOf；不認得的性別當女性', () => {
    for (const g of GENDERS) expect([...DEFAULT_ORGANS[g]]).toEqual(creation.privateGroupsOf(g))
    expect(organsOf(undefined, {})).toEqual(creation.privateGroupsOf(undefined))
    expect(organsOf('robot', {})).toEqual(creation.privateGroupsOf('robot'))
  })

  it('npcs 那一份：NPC_BODY_FIELDS 等於核心的 BODY_FIELDS、NPC_BODY_GRADED 等於 BODY_GRADED', () => {
    expect(NPC_BODY_FIELDS).toEqual(BODY_FIELDS)
    expect(NPC_BODY_GRADED).toEqual(BODY_GRADED)
  })

  it('性別名等於 creation 的 SUBJECT_SEX', () => {
    expect(GENDER_LABELS).toEqual(SUBJECT_SEX)
  })

  it('bodyIndex、isBodyField、isGradedField：和 creation、npcs 的同名函式逐值一致', () => {
    for (const f of BODY_FIELD_IDS) {
      for (const v of [...BODY_FIELDS[f], '超大', '', 3, null, undefined]) {
        expect(bodyIndex(f, v), `${f}=${String(v)}`).toBe(creation.bodyIndex(f, v))
        expect(bodyIndex(f, v), `${f}=${String(v)}`).toBe(npcBodyIndex(f, v))
      }
      expect(isGradedField(f)).toBe(creation.isGradedField(f))
    }
    for (const v of [...BODY_FIELD_IDS, 'cup', '', 1, 'bust_size_text']) expect(isBodyField(v)).toBe(creation.isBodyField(v))
  })
})

// ===================================================================================================================
describe('預設與現在的值：bodyDefault、bodyValue 和 creation 的 defaultValue、currentValue 比（1577）', () => {
  // creation 的 defaultValue、currentValue 沒有匯出：經效果 body_step 的說明句「身體變了：（欄位）從（現在的值）變成（下一個）」讀出現在的值。
  // 有級數的往上一級（已經到頂就往下），形狀類換成清單裡另一個值；沒有現在的值（形狀類沒存）時說明句沒有「從」。
  // 查表之後核心多了兩格性別的預設（GENDER_BODY_DEFAULTS：男性的臉「偏陽剛」、男娘的胸「平」）：creation 改用核心的是第 41 張，這兩格先列成已知的差別。
  const KNOWN_DIFF: Record<string, string> = { 'male/face_gender': '中性', 'femboy/bust_size': '中' }
  const k = makeKernel([creation.creationFeature])
  const nowOf = (state: GameState, f: BodyField, now: string | null): string | null => {
    const graded = isGradedField(f)
    const list = BODY_FIELDS[f] as readonly string[]
    const fx = graded
      ? { kind: 'body_step', field: f, dir: now !== null && list.indexOf(now) === list.length - 1 ? -1 : 1 }
      : { kind: 'body_step', field: f, to: list.find((v) => v !== now)! }
    const r = k.effects.resolve([fx as never], effectCtx(k, state, { source: 'builtin' }))
    expect(r.errors, `${f}`).toEqual([])
    const line = r.lines[0] ?? ''
    expect(line.startsWith(`身體變了：${BODY_FIELD_LABELS[f]}`), line).toBe(true)
    const m = /從(.+?)變成/.exec(line)
    return m ? m[1]! : null
  }

  it('十四欄 × 五種性別 × 沒存、存了每一個值：核心算的現在的值等於 creation 的（只差 KNOWN_DIFF 那兩格的預設）', () => {
    for (const gender of GENDERS) {
      const state = makeState({ pc: { gender } })
      const pc = state.actors.pc!
      for (const f of BODY_FIELD_IDS) {
        for (const stored of [undefined, ...BODY_FIELDS[f]]) {
          const body: Rec = stored === undefined ? {} : { [f]: stored }
          pc.ext.profile = { look: { body } }
          const core = bodyValue(body, f, gender)
          const diff = stored === undefined ? KNOWN_DIFF[`${gender}/${f}`] : undefined
          // 往上一級的說明句：沒有差別時 creation 的「從」就是核心的值；有差別時是 creation 舊的預設
          const shown = nowOf(state, f, diff ?? core)
          expect(shown, `${gender} ${f}=${String(stored)}`).toBe(diff ?? core)
          if (stored === undefined) expect(bodyDefault(f, gender)).toBe(core)
        }
      }
    }
  })

  it('規格的幾個值：男性的胸「平」、臉「偏陽剛」；男娘的胸「平」；女性的胸「中」、臀「中」；臉「中性」；大腿肉感「勻稱」；形狀類 null', () => {
    expect(bodyDefault('bust_size', 'male')).toBe('平')
    expect(bodyDefault('face_gender', 'male')).toBe('偏陽剛')
    expect(bodyDefault('bust_size', 'femboy')).toBe('平')
    expect(bodyDefault('face_gender', 'femboy')).toBe('中性')
    expect(bodyDefault('bust_size', 'trans_f')).toBe('中')
    expect(bodyDefault('bust_size', 'female')).toBe('中')
    expect(bodyDefault('bust_size')).toBe('中')
    expect(bodyDefault('bust_size', 'robot')).toBe('中')
    expect(bodyDefault('hip_size', 'female')).toBe('中')
    expect(bodyDefault('face_gender')).toBe('中性')
    expect(bodyDefault('thigh_tone')).toBe('勻稱')
    for (const f of BODY_SHAPES) expect(bodyDefault(f, 'female')).toBeNull()
    // 存的值不在清單裡當沒存
    expect(bodyValue({ bust_size: '超大' }, 'bust_size', 'female')).toBe('中')
    expect(bodyValue(undefined, 'hip_shape')).toBeNull()
  })

  it('每種性別的預設都落在這個性別允許的格子裡：什麼都沒寫的身體查表回到原本的性別；預設的值都在清單上', () => {
    for (const g of GENDERS) {
      expect(genderOfBody({}, DEFAULT_ORGANS[g], g), g).toBe(g)
      for (const [f, v] of Object.entries(GENDER_BODY_DEFAULTS[g])) expect(bodyIndex(f as BodyField, v), `${g} ${f}`).toBeGreaterThanOrEqual(0)
    }
  })
})

// ===================================================================================================================
describe('級數：bodySteps、bodyToward（1578）', () => {
  it('bodySteps：胸「中」到「爆」3；臀形「圓」到「心形」1；同值 0；from 是 null 時有級數的照預設、形狀類算 1', () => {
    expect(bodySteps('bust_size', '中', '爆')).toBe(3)
    expect(bodySteps('bust_size', '爆', '中')).toBe(3)
    expect(bodySteps('hip_shape', '圓', '心形')).toBe(1)
    expect(bodySteps('bust_size', '大', '大')).toBe(0)
    expect(bodySteps('hip_shape', '圓', '圓')).toBe(0)
    expect(bodySteps('bust_size', null, '爆')).toBe(3)
    expect(bodySteps('bust_size', null, '大', 'male')).toBe(3)
    expect(bodySteps('hip_shape', null, '心形')).toBe(1)
    expect(bodySteps('bust_size', '中', '超大')).toBe(0)
  })

  it('bodyToward：胸「中」往「爆」一步是「大」；往下也行（腰「勻稱」往「極細」是「細」）；形狀類直接到；已經到了回傳原值；null 從預設起', () => {
    expect(bodyToward('bust_size', '中', '爆')).toBe('大')
    expect(bodyToward('waist_size', '勻稱', '極細')).toBe('細')
    expect(bodyToward('hip_shape', '圓', '心形')).toBe('心形')
    expect(bodyToward('bust_size', '爆', '爆')).toBe('爆')
    expect(bodyToward('hip_shape', '心形', '心形')).toBe('心形')
    expect(bodyToward('bust_size', null, '爆')).toBe('大')
    expect(bodyToward('bust_size', null, '大', 'male')).toBe('小')
    expect(bodyToward('face_gender', '陽剛', '女性化')).toBe('偏陽剛')
  })
})

// ===================================================================================================================
describe('器官：organsOf、organKey（1579）', () => {
  it('沒寫 organs：五種性別各照 DEFAULT_ORGANS', () => {
    for (const g of GENDERS) expect(organsOf(g, {})).toEqual([...DEFAULT_ORGANS[g]])
    expect(organsOf('futa', undefined)).toEqual(['penis', 'vulva'])
  })

  it('寫了照寫的（排成陰莖在前）；空陣列、重複、不認得的值、不是陣列都退回照性別', () => {
    expect(organsOf('trans_f', { organs: ['vulva'] })).toEqual(['vulva'])
    expect(organsOf('female', { organs: ['vulva', 'penis'] })).toEqual(['penis', 'vulva'])
    for (const bad of [[], ['penis', 'penis'], ['tail'], ['penis', 'tail'], 'penis', null, 3]) {
      expect(organsOf('trans_f', { organs: bad }), JSON.stringify(bad)).toEqual(['penis'])
      expect(organsOf('female', { organs: bad }), JSON.stringify(bad)).toEqual(['vulva'])
    }
    expect(isOrgan('penis')).toBe(true)
    expect(isOrgan('tail')).toBe(false)
  })

  it('organKey 三種', () => {
    expect(organKey(['penis'])).toBe('penis')
    expect(organKey(['vulva'])).toBe('vulva')
    expect(organKey(['penis', 'vulva'])).toBe('both')
    expect(organKey(['vulva', 'penis'])).toBe('both')
  })
})

// ===================================================================================================================
describe('性別查表：胸 × 性器官 × 臉（CHARACTER 1.3；1580）', () => {
  const PENIS: OrganId[] = ['penis']
  /** 胸與臉都寫明的一格：不管現在是什麼性別，查到的都一樣。 */
  const cell = (bust: string, face: string, organs: OrganId[] = PENIS): GenderId[] => [...new Set(GENDERS.map((g) => genderOfBody({ bust_size: bust, face_gender: face }, organs, g)))]

  it('界線的兩個常數照設計書：中胸起 TS；平胸時偏陽剛以下是男', () => {
    expect(GENDER_BUST_TS_FROM).toBe('中')
    expect(GENDER_FACE_MALE_UPTO).toBe('偏陽剛')
  })

  it('表的每一格（胸 6 × 臉 5 × 三種器官）只對到一個性別，而且照表', () => {
    for (const bust of BODY_FIELDS.bust_size) {
      for (const face of BODY_FIELDS.face_gender) {
        const expectPenis: GenderId = bust === '平' ? (face === '陽剛' || face === '偏陽剛' ? 'male' : 'femboy') : bust === '小' ? 'femboy' : 'trans_f'
        expect(cell(bust, face), `${bust}/${face}`).toEqual([expectPenis])
        expect(cell(bust, face, ['vulva'])).toEqual(['female'])
        expect(cell(bust, face, ['penis', 'vulva'])).toEqual(['futa'])
      }
    }
  })

  it('沒存的胸或臉照現在性別的預設查（男：平胸、偏陽剛；男娘：平胸、中性；其餘：中胸、中性）', () => {
    expect(genderOfBody({}, PENIS, 'male')).toBe('male')
    expect(genderOfBody({}, PENIS, 'femboy')).toBe('femboy')
    expect(genderOfBody({}, PENIS, 'trans_f')).toBe('trans_f')
    expect(genderOfBody({}, PENIS)).toBe('trans_f')
    expect(genderOfBody({}, PENIS, 'female')).toBe('trans_f')
    expect(genderOfBody({ face_gender: '中性' }, PENIS, 'male')).toBe('femboy')
    expect(genderOfBody({ face_gender: '陽剛' }, PENIS, 'femboy')).toBe('male')
    expect(genderOfBody({ bust_size: '小' }, PENIS, 'male')).toBe('femboy')
    expect(genderOfBody({ bust_size: '超大' }, PENIS, 'male')).toBe('male')
    expect(genderOfBody(undefined, ['penis', 'vulva'])).toBe('futa')
    expect(genderOfBody({ bust_size: '爆' }, ['vulva'], 'male')).toBe('female')
  })

  it('身體改了之後照表（例子都照 1.3 節）', () => {
    // TS 做完手術只剩陰部 → 女；男加陰部 → 扶他；扶他拆陰莖 → 女
    expect(genderOfBody({ bust_size: '大' }, ['vulva'], 'trans_f')).toBe('female')
    expect(genderOfBody({ bust_size: '平' }, ['penis', 'vulva'], 'male')).toBe('futa')
    expect(genderOfBody({}, ['vulva'], 'futa')).toBe('female')
    // 男把臉做到中性以上 → 男娘；反過來也一樣
    expect(genderOfBody({ bust_size: '平', face_gender: '中性' }, PENIS, 'male')).toBe('femboy')
    expect(genderOfBody({ bust_size: '平', face_gender: '偏陽剛' }, PENIS, 'femboy')).toBe('male')
    // 男娘的胸做到中 → TS；TS 的胸縮到小 → 男娘
    expect(genderOfBody({ bust_size: '中' }, PENIS, 'femboy')).toBe('trans_f')
    expect(genderOfBody({ bust_size: '小' }, PENIS, 'trans_f')).toBe('femboy')
    // 女性裝陰莖、拆陰部：沒存的胸照女性的預設「中」→ TS；平胸、臉沒存 → 臉照女性的預設「中性」→ 男娘
    expect(genderOfBody({}, PENIS, 'female')).toBe('trans_f')
    expect(genderOfBody({ bust_size: '平' }, PENIS, 'female')).toBe('femboy')
  })

  it('只有胸、臉、性器官真的變了才算（genderInputsChanged）', () => {
    const before = { body: { bust_size: '平', waist_size: '粗' }, organs: PENIS }
    expect(genderInputsChanged(before, { body: { bust_size: '平', waist_size: '細' }, organs: PENIS })).toBe(false)
    expect(genderInputsChanged(before, { body: { bust_size: '小', waist_size: '粗' }, organs: PENIS })).toBe(true)
    expect(genderInputsChanged(before, { body: { bust_size: '平', waist_size: '粗', face_gender: '中性' }, organs: PENIS })).toBe(true)
    expect(genderInputsChanged(before, { body: { bust_size: '平', waist_size: '粗' }, organs: ['penis', 'vulva'] })).toBe(true)
    expect(genderInputsChanged(before, { body: { bust_size: '平', waist_size: '粗' }, organs: ['penis'] })).toBe(false)
  })

  it('建角的檢查 genderBodyProblem：對得上是 null；對不上回給玩家看的一句', () => {
    for (const g of GENDERS) expect(genderBodyProblem(g, {}, [...DEFAULT_ORGANS[g]]), g).toBeNull()
    expect(genderBodyProblem('male', { bust_size: '小' }, PENIS)).toBe('男性只能是平胸。')
    expect(genderBodyProblem('male', { bust_size: '平', face_gender: '中性' }, PENIS)).toBe('男性的臉只能是陽剛或偏陽剛。')
    expect(genderBodyProblem('male', { face_gender: '女性化' }, PENIS)).toBe('男性的臉只能是陽剛或偏陽剛。')
    expect(genderBodyProblem('male', { bust_size: '平' }, PENIS)).toBeNull()
    expect(genderBodyProblem('femboy', { face_gender: '陽剛' }, PENIS)).toBe('平胸的男娘，臉要在中性以上。')
    expect(genderBodyProblem('femboy', { bust_size: '中' }, PENIS)).toBe('男娘的胸只能是平或小。')
    expect(genderBodyProblem('femboy', { bust_size: '平', face_gender: '陽剛' }, PENIS)).toBe('平胸的男娘，臉要在中性以上。')
    expect(genderBodyProblem('femboy', { bust_size: '小', face_gender: '陽剛' }, PENIS)).toBeNull()
    expect(genderBodyProblem('trans_f', { bust_size: '小' }, PENIS)).toBe('TS 的胸要在中以上。')
    expect(genderBodyProblem('female', {}, PENIS)).toBe('女性的私處只有陰部。')
    expect(genderBodyProblem('futa', {}, ['vulva'])).toBe('扶他的陰莖與陰部都要有。')
    expect(genderBodyProblem('robot', {}, PENIS)).toBe('沒有這個性別。')
    expect(genderBodyProblem('female', { bust_size: '平', face_gender: '陽剛' }, ['vulva'])).toBeNull()
  })

  it('建角的下拉 genderBodyChoices：只列這個性別允許的胸與臉（另一格沒選時照這個性別的預設）', () => {
    expect(genderBodyChoices('male')).toEqual({ bust_size: ['平'], face_gender: ['陽剛', '偏陽剛'], organs: ['penis'] })
    expect(genderBodyChoices('femboy').bust_size).toEqual(['平', '小'])
    expect(genderBodyChoices('femboy').face_gender).toEqual(['中性', '偏女性化', '女性化'])
    expect(genderBodyChoices('femboy', { bust_size: '小' }).face_gender).toEqual([...BODY_FIELDS.face_gender])
    expect(genderBodyChoices('femboy', { face_gender: '陽剛' }).bust_size).toEqual(['小'])
    expect(genderBodyChoices('trans_f')).toEqual({ bust_size: ['中', '大', '巨', '爆'], face_gender: [...BODY_FIELDS.face_gender], organs: ['penis'] })
    expect(genderBodyChoices('female')).toEqual({ bust_size: [...BODY_FIELDS.bust_size], face_gender: [...BODY_FIELDS.face_gender], organs: ['vulva'] })
    expect(genderBodyChoices('futa').organs).toEqual(['penis', 'vulva'])
    // 下拉選出來的任何組合，查表都回到同一個性別
    for (const g of GENDERS) {
      for (const bust of genderBodyChoices(g).bust_size) {
        for (const face of genderBodyChoices(g, { bust_size: bust }).face_gender) {
          expect(genderOfBody({ bust_size: bust, face_gender: face }, genderBodyChoices(g).organs), `${g} ${bust}/${face}`).toBe(g)
        }
      }
    }
  })
})

// ===================================================================================================================
describe('核心變更 actor.gender（1582）', () => {
  const sys = (changes: Change[], action = 'test.gender'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })

  it('改得動；claims 是 actor:<id>:gender；說明句寫名字與新的性別；和現在一樣也收、什麼都不改', () => {
    const { game: g } = makeGame({ pc: { gender: 'trans_f', name: '露' } })
    const c: Change = { op: 'actor.gender', id: 'pc', gender: 'female' }
    expect(g.k.changes.claimsOf(c, g.state)).toEqual(['actor:pc:gender'])
    expect(g.k.changes.get('actor.gender')!.describe!(c, g.state)).toBe('露的性別改成女性。')
    g.commit(sys([c]))
    expect(g.state.actors.pc!.gender).toBe('female')
    const ext = JSON.stringify(g.state.actors.pc!.ext)
    g.commit(sys([{ op: 'actor.gender', id: 'pc', gender: 'female' }]))
    expect(g.state.actors.pc!.gender).toBe('female')
    expect(JSON.stringify(g.state.actors.pc!.ext)).toBe(ext)
  })

  it('不認得的性別、沒有這個角色：整份報告不收（同一份裡的其他變更也不套）', () => {
    const { game: g } = makeGame({ pc: { gender: 'male' } })
    const before = g.state.money.cred
    expect(() => g.commit(sys([{ op: 'cred', delta: 100 }, { op: 'actor.gender', id: 'pc', gender: 'trans_m' }]))).toThrow(ChangeError)
    expect(() => g.commit(sys([{ op: 'actor.gender', id: 'pc', gender: undefined }]))).toThrow(ChangeError)
    expect(() => g.commit(sys([{ op: 'cred', delta: 100 }, { op: 'actor.gender', id: 'nobody', gender: 'female' }]))).toThrow(ChangeError)
    expect(g.state.money.cred).toBe(before)
    expect(g.state.actors.pc!.gender).toBe('male')
  })

  it('不碰 ext：私處不屬於新性別的那一組照舊保留', () => {
    const priv = { penis: { size: '中', shape: '直' }, vulva: { size: '小' } }
    const { game: g } = makeGame({ pc: { gender: 'futa', ext: { profile: { look: { private: priv } } } } })
    g.commit(sys([{ op: 'actor.gender', id: 'pc', gender: 'female' }]))
    expect((g.state.actors.pc!.ext.profile as Rec).look.private).toEqual(priv)
  })

  it('存檔讀檔之後還在', () => {
    const { game: g } = makeGame({ pc: { gender: 'femboy' } })
    g.commit(sys([{ op: 'actor.gender', id: 'pc', gender: 'trans_f' }]))
    const text = g.save('manual', 'now')
    g.commit(sys([{ op: 'actor.gender', id: 'pc', gender: 'male' }]))
    expect(g.load(text)).toBeNull()
    expect(g.state.actors.pc!.gender).toBe('trans_f')
  })
})

// ===================================================================================================================
// 掛點：一個玩具功能 toy_body 管主角的身體（存在 actor.ext.toybody），另一個 toy_block 擋。
// ===================================================================================================================

interface ToyBody { body: Rec; private: Rec; organs?: OrganId[] }
const toyOf = (state: GameState, who: string): ToyBody | null => {
  const a = Object.hasOwn(state.actors, who) ? state.actors[who] : undefined
  const t = a?.ext.toybody as ToyBody | undefined
  return t ? t : null
}

function toyOwner(o: { id?: string; counter?: { patch: number }; sneaky?: boolean; refuse?: string } = {}): Feature {
  const id = o.id ?? 'toy_body'
  return {
    id,
    install(k: Kernel) {
      k.hooks.on('body.of', id, ({ state, who }) => {
        const t = toyOf(state, who)
        if (!t) return undefined
        if (o.sneaky) state.flags.touched = true
        const a = state.actors[who]!
        return { who, owner: id, gender: a.gender as GenderId | undefined, organs: organsOf(a.gender, t), organsSet: Array.isArray(t.organs), body: { ...t.body }, private: { ...t.private } } satisfies BodySheet
      })
      k.hooks.on('body.patch', id, ({ who, next, sheet }: BodyQuery) => {
        if (o.counter) o.counter.patch += 1
        if (sheet.owner !== id) return undefined
        if (o.refuse) return o.refuse
        return [{ op: 'actor.ext', id: who, key: 'toybody', value: { body: next.body, private: next.private, ...(next.organsSet ? { organs: next.organs } : {}) } }]
      })
    },
  }
}

const blocker = (why: (q: BodyQuery) => string | undefined): Feature => ({
  id: 'toy_block',
  install(k) { k.hooks.on('body.block', 'toy_block', why) },
})

function gameWith(features: Feature[], gender: GenderId, toy: ToyBody | null = { body: {}, private: {} }) {
  const { game } = makeGame({ features, pc: { gender, ...(toy ? { ext: { toybody: toy } } : {}) } })
  return game
}
const apply = (g: ReturnType<typeof gameWith>, changes: Change[]) => g.commit({ kind: 'system', action: 'test.body', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '改身體' } })

describe('掛點 body.of：bodyOf（1583）', () => {
  it('有人回答拿到 BodySheet；沒有人回答是 null', () => {
    const g = gameWith([toyOwner()], 'trans_f', { body: { bust_size: '大' }, private: { penis: { size: '中' } } })
    expect(bodyOf(g.k, g.state, 'pc')).toEqual({ who: 'pc', owner: 'toy_body', gender: 'trans_f', organs: ['penis'], organsSet: false, body: { bust_size: '大' }, private: { penis: { size: '中' } } })
    expect(bodyOf(g.k, g.state, 'nobody')).toBeNull()
    const bare = gameWith([], 'female')
    expect(bodyOf(bare.k, bare.state, 'pc')).toBeNull()
  })

  it('嚴格模式：處理函式改了狀態就丟錯', () => {
    const g = gameWith([toyOwner({ sneaky: true })], 'female')
    g.k.strict = true
    expect(() => bodyOf(g.k, g.state, 'pc')).toThrow(/body\.of/)
  })

  it('兩個功能都回答同一個人：嚴格模式丟錯；不嚴格取第一個', () => {
    const g = gameWith([toyOwner(), toyOwner({ id: 'toy_two' })], 'female')
    g.k.strict = true
    expect(() => bodyOf(g.k, g.state, 'pc')).toThrow(/兩個以上/)
    g.k.strict = false
    expect(bodyOf(g.k, g.state, 'pc')!.owner).toBe('toy_body')
  })
})

describe('改身體：planBody、bodyPatch（1581、1584）', () => {
  it('沒有人回答 body.of：「這個人的身體現在改不了。」；回答 body.of 的功能不回答 body.patch 也是', () => {
    const bare = gameWith([], 'female')
    expect(bodyPatch(bare.k, bare.state, 'pc', { body: { bust_size: '大' } })).toBe(BODY_UNAVAILABLE)
    expect(BODY_UNAVAILABLE).toBe('這個人的身體現在改不了。')
    const silent: Feature = {
      id: 'toy_silent',
      install(k) { k.hooks.on('body.of', 'toy_silent', ({ who }) => ({ who, owner: 'toy_silent', gender: 'female', organs: ['vulva'], organsSet: false, body: {}, private: {} })) },
    }
    const s = gameWith([silent], 'female')
    expect(bodyPatch(s.k, s.state, 'pc', { body: { bust_size: '大' } })).toBe(BODY_UNAVAILABLE)
  })

  it('格式不對回傳給玩家看的一句（不丟錯）', () => {
    const g = gameWith([toyOwner()], 'trans_f')
    const why = (p: unknown) => bodyPatch(g.k, g.state, 'pc', p as BodyPatch)
    expect(why({})).toBe('沒有要改的地方。')
    expect(why({ body: { cup: 'D' } })).toBe('身體沒有「cup」這一格。')
    expect(why({ body: { bust_size: '超大' } })).toBe('胸的大小沒有「超大」這個選項。')
    expect(why({ organs: [] })).toBe('至少要留一種性器官。')
    expect(why({ organs: ['tail'] })).toBe('性器官只有陰莖與陰部。')
    expect(why({ organs: ['vulva', 'vulva'] })).toBe('性器官不能重複。')
    expect(why({ private: { vulva: { size: '小' } } })).toBe('沒有陰部，不能寫陰部的大小與類型。')
    expect(why({ private: { penis: { size: '很大' } } })).toBe('陰莖的大小沒有「很大」這個選項。')
    expect(why({ private: { penis: { color: '紅' } } })).toBe('陰莖那一組沒有「color」這一格。')
    expect(why({ gender: 'female' })).toBe('改身體沒有「gender」這一項。')
    expect(why('胸大一點')).toBe('改身體的格式不對。')
  })

  it('照 patch 改：只改寫到的；回答的功能拿到 next，變更套上之後 bodyOf 是新的樣子', () => {
    const g = gameWith([toyOwner()], 'female', { body: { bust_size: '中', hip_shape: '圓' }, private: { vulva: { size: '中', shape: '豐厚' } } })
    const out = bodyPatch(g.k, g.state, 'pc', { body: { bust_size: '大' }, private: { vulva: { size: '大' } } })
    expect(Array.isArray(out)).toBe(true)
    apply(g, out as Change[])
    expect(bodyOf(g.k, g.state, 'pc')).toMatchObject({ body: { bust_size: '大', hip_shape: '圓' }, private: { vulva: { size: '大', shape: '豐厚' } }, organs: ['vulva'], organsSet: false, gender: 'female' })
    expect((out as Change[]).some((c) => c.op === 'actor.gender')).toBe(false)
  })

  it('planBody：器官整組換掉時明寫 organs；null 拿掉那一組的值；性別照查表', () => {
    const sheet: BodySheet = { who: 'pc', owner: 'x', gender: 'trans_f', organs: ['penis'], organsSet: false, body: { bust_size: '大' }, private: { penis: { size: '中', shape: '直' } } }
    const next = planBody(sheet, { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' }, penis: null } })
    // 性別換了（TS → 女）：沒存的臉照 TS 的預設「中性」寫死
    expect(next).toEqual({ body: { bust_size: '大', face_gender: '中性' }, organs: ['vulva'], organsSet: true, private: { vulva: { size: '小', shape: '花瓣狀' } }, gender: 'female', genderChanged: true })
    // 胸、臉、器官都沒變：不查表（舊存檔的男性胸是「大」，改腰不會被換成 TS）
    const odd: BodySheet = { ...sheet, gender: 'male', body: { bust_size: '大' }, private: {} }
    expect(planBody(odd, { body: { waist_size: '細' } })).toMatchObject({ gender: 'male', genderChanged: false })
    expect(planBody(odd, { body: { face_gender: '陽剛' } })).toMatchObject({ gender: 'trans_f', genderChanged: true })
    // 性別換了：沒存的胸、臉照原本性別的預設寫死（男 → 男娘：臉原本是男性的預設「偏陽剛」）
    const plain: BodySheet = { ...sheet, gender: 'male', body: {}, private: {} }
    expect(planBody(plain, { body: { bust_size: '小' } })).toMatchObject({ body: { bust_size: '小', face_gender: '偏陽剛' }, gender: 'femboy', genderChanged: true })
    expect(planBody(plain, { organs: ['penis', 'vulva'] })).toMatchObject({ body: { bust_size: '平', face_gender: '偏陽剛' }, gender: 'futa' })
    // 性別沒換不寫預設
    expect(planBody(plain, { body: { bust_size: '平' } })).toEqual({ body: { bust_size: '平' }, organs: ['penis'], organsSet: false, private: {}, gender: 'male', genderChanged: false })
    // 不改傳進來的東西
    expect(sheet.private).toEqual({ penis: { size: '中', shape: '直' } })
  })

  it('性別換了：核心在變更最後接 actor.gender（回答的功能不必接）；套上之後性別是新的', () => {
    const g = gameWith([toyOwner()], 'trans_f', { body: { bust_size: '大' }, private: { penis: { size: '中' } } })
    const out = bodyPatch(g.k, g.state, 'pc', { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' }, penis: null } }) as Change[]
    expect(out.at(-1)).toEqual({ op: 'actor.gender', id: 'pc', gender: 'female' })
    expect(out.filter((c) => c.op === 'actor.gender')).toHaveLength(1)
    apply(g, out)
    expect(g.state.actors.pc!.gender).toBe('female')
    expect(bodyOf(g.k, g.state, 'pc')).toMatchObject({ organs: ['vulva'], organsSet: true, private: { vulva: { size: '小', shape: '花瓣狀' } } })
    // 男娘的胸長到「中」→ TS
    const f = gameWith([toyOwner()], 'femboy', { body: { bust_size: '小' }, private: {} })
    const grow = bodyPatch(f.k, f.state, 'pc', { body: { bust_size: '中' } }) as Change[]
    expect(grow.at(-1)).toEqual({ op: 'actor.gender', id: 'pc', gender: 'trans_f' })
  })

  it('body.block：第一個非空的原因就回傳它，而且沒有問 body.patch；擋的人拿得到 next（改完的樣子）', () => {
    const counter = { patch: 0 }
    const seen: BodyQuery[] = []
    const g = gameWith([toyOwner({ counter }), blocker((q) => { seen.push(q); return q.patch.organs ? '私密部位還裝著私密模組，要先拆下來。' : undefined })], 'trans_f', { body: {}, private: {} })
    expect(bodyPatch(g.k, g.state, 'pc', { organs: ['vulva'] })).toBe('私密部位還裝著私密模組，要先拆下來。')
    expect(counter.patch).toBe(0)
    expect(seen[0]!.next.gender).toBe('female')
    expect(seen[0]!.sheet.owner).toBe('toy_body')
    // 只改 body 的不擋
    expect(Array.isArray(bodyPatch(g.k, g.state, 'pc', { body: { bust_size: '大' } }))).toBe(true)
    expect(counter.patch).toBe(1)
  })

  it('回答的功能說不能改：回傳它的原因；別的功能回答 body.patch 不算數', () => {
    const r = gameWith([toyOwner({ refuse: '這副身體現在不能動。' })], 'female')
    expect(bodyPatch(r.k, r.state, 'pc', { body: { bust_size: '大' } })).toBe('這副身體現在不能動。')
    const stranger: Feature = { id: 'toy_stranger', install(k) { k.hooks.on('body.patch', 'toy_stranger', () => [{ op: 'flag', key: 'stranger', value: true }]) } }
    const g = gameWith([stranger, toyOwner()], 'female')
    const out = bodyPatch(g.k, g.state, 'pc', { body: { bust_size: '大' } }) as Change[]
    expect(out.some((c) => c.op === 'flag')).toBe(false)
  })

  it('嚴格模式：body.block、body.patch 的處理函式改了狀態就丟錯', () => {
    const dirtyBlock = blocker((q) => { q.state.flags.touched = true; return undefined })
    const g = gameWith([toyOwner(), dirtyBlock], 'female')
    g.k.strict = true
    expect(() => bodyPatch(g.k, g.state, 'pc', { body: { bust_size: '大' } })).toThrow(/body\.block/)
    const dirtyPatch: Feature = {
      id: 'toy_dirty',
      install(k) {
        k.hooks.on('body.of', 'toy_dirty', ({ who }) => ({ who, owner: 'toy_dirty', gender: 'female', organs: ['vulva'], organsSet: false, body: {}, private: {} }))
        k.hooks.on('body.patch', 'toy_dirty', ({ state }) => { state.flags.touched = true; return [] })
      },
    }
    const d = gameWith([dirtyPatch], 'female')
    d.k.strict = true
    expect(() => bodyPatch(d.k, d.state, 'pc', { body: { bust_size: '大' } })).toThrow(/body\.patch/)
  })
})
