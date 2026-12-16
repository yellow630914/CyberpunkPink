// 0ad（dev/work/0ad-lifepath.md；dev/adr/0085；不變式 2798～2803）：生命軌跡的結果加「附一則線索」（result.clue，提交時變成效果 rumor）
// 與「性經歷連到另一張表的那一位」（result.partner_from，主角的 sex_record.people）；每一條生成的人的 id 由建角決定（pick 的 npc_id）。
// 規格：CHARACTER 第 3 節、5.5 節；EVENTS 2.4 節的 rumor；DATA 第 8 節的 sex_record.people。內容一律用測試自帶的最小假資料；
// rumor 用一個最小的替身（真的 director 由 tests/long/formal-lifepath.test.ts 在正式世界驗）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Effect, Feature, Game } from '../../src'
import { ContentError } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { CLUE_EFFECT, buildCreationReport, creationFeature, lifepathPersonId, lifepathResults, partnerTimes } from '../../src/features/creation'
import { resultProblems } from '../../src/features/creation/lifepath'
import { lewdFeature } from '../../src/features/lewd'
import { npcsFeature } from '../../src/features/npcs'
import { rosterFeature } from '../../src/features/roster'
import { makeGame, meterFeature, testMeter } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, any>

const entry = (table: string, id: string, text: string, over: Rec = {}): Rec => ({ id, table, text, result: {}, ...over })

const ENTRIES: Rec[] = [
  entry('incident', 'inc_clue', '看見過一扇門開著', { result: { clue: { text: '那扇門每隔幾週會在夜裡開一次。' } } }),
  entry('incident', 'inc_clue_texts', '撿到一張紙條', { texts: { biker: '在車上撿到一張紙條' }, result: { clue: { text: '紙條上寫著一個地址。', texts: { biker: '紙條上寫著一個驛站的名字。' } } } }),
  entry('incident', 'inc_cash_clue', '分到一筆錢', { result: { effects: [{ kind: 'cash', amount: 100 }], clue: { text: '給錢的人留了一個名字。' } } }),
  entry('family', 'fam_clue_goal', '失散了，名字被唸過', { result: { goal: 'find_family', clue: { text: '深夜節目唸過你家人的名字。' } } }),
  entry('ex', 'ex_split', '分了', { result: { npc: { role: 'ex', affinity: 10 } } }),
  entry('ex', 'ex_gone', '對方不見了', { result: { goal: 'find_ex' } }),
  entry('friend', 'fr_old', '一起長大的', { result: { npc: { role: 'friend', affinity: 30 } } }),
  entry('sex', 'sex_none', '沒有', { result: { sex_record: { times: 0, partners: 0, service_times: 0 } } }),
  entry('sex', 'sex_few', '很少', { result: { sex_record: { times: 3, partners: 1, service_times: 0 }, partner_from: 'ex' } }),
  entry('sex', 'sex_rich', '豐富', { result: { sex_record: { times: 40, partners: 14, service_times: 20 }, partner_from: 'ex' } }),
  entry('sex', 'sex_friend', '和朋友', { result: { sex_record: { times: 12, partners: 4, service_times: 0 }, partner_from: 'friend' } }),
]

const PACK: ContentPack = {
  id: 'lifepath_0ad',
  content: {
    origin: [
      { id: 'biker', name: '車族', line: '荒地上的人', skill_bonus: { stealth: 1 }, status: 'unregistered', home: 'd_port', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'] },
      { id: 'dock', name: '碼頭', line: '碼頭的人', skill_bonus: { stealth: 1 }, status: 'citizen', home: 'd_port', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'] },
    ],
    district: [{ id: 'd_port', name: '舊港' }],
    lifepath_entry: ENTRIES,
  },
} as unknown as ContentPack

/** 效果 rumor 的替身（EVENTS 2.4 節的寫法：text 最多 80 字；計數器 rumor:heard +1；說明句「聽到一則傳聞：…」）。text 含「壞」的不收，給 ready 的測試用。 */
const rumorStub: Feature = {
  id: 'rumor_stub',
  install(k) {
    k.effects.register<Effect & { text?: string }>({
      kind: 'rumor', owner: 'rumor_stub',
      validate: (raw) => (typeof raw.text === 'string' && raw.text.includes('壞') ? ['text：替身不收「壞」'] : []),
      toChanges: () => [{ op: 'counter', key: 'rumor:heard', delta: 1 }],
      describe: (e) => (e.text !== undefined ? `聽到一則傳聞：${e.text}` : '聽到一則傳聞。'),
    })
  },
}
const districtKind: Feature = { id: 'lp_district', install(k) { k.content.defineKind({ kind: 'district', owner: 'lp_district', validate: () => [] }) } }
const hostility = meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' }))

const FULL: Feature[] = [characterFeature, lewdFeature, npcsFeature, rosterFeature, billsFeature, districtKind, hostility, rumorStub, creationFeature]
const NO_RUMOR: Feature[] = FULL.filter((f) => f !== rumorStub)
const NO_NPCS: Feature[] = FULL.filter((f) => f !== npcsFeature && f !== rosterFeature)

const setup = (features: Feature[] = FULL, extra: ContentPack[] = []): Game =>
  makeGame({ scenario: 'beforeCreation', features, content: [MINI_PACK, PACK, ...extra], seed: 11 }).game

const draft = (lifepath: Record<string, string>, over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'biker',
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
  lifepath,
  ...over,
})

const report = (g: Game, d: CreationDraft) => buildCreationReport(g.k, g.state, d)
const lifepathNotes = (r: { clamps?: Array<{ path: string; notice: string }> }) => (r.clamps ?? []).filter((c) => c.path.startsWith('lifepath')).map((c) => c.notice)

// ===================================================================================================================

describe('不變式 2798：線索 result.clue 的格式', () => {
  it('{ text } 與 { text, texts } 收；每張表都能寫', () => {
    for (const table of ['family', 'incident', 'friend', 'enemy', 'ex', 'want', 'sex', 'kink']) {
      expect(resultProblems({ clue: { text: '一句話' } }, table), table).toEqual([])
    }
    expect(resultProblems({ clue: { text: '一句話', texts: { hive: '蜂巢的一句' } } }, 'incident')).toEqual([])
  })

  it('沒有 text、超過 80 字、多寫的鍵、texts 的格式不對、不是物件，各自擋下', () => {
    const long = '字'.repeat(81)
    expect(resultProblems({ clue: { text: '字'.repeat(80) } }, 'incident')).toEqual([])
    expect(resultProblems({ clue: {} }, 'incident')).toEqual(['result.clue.text 要是一句話（最多 80 字）'])
    expect(resultProblems({ clue: { text: long } }, 'incident')).toEqual(['result.clue.text 要是一句話（最多 80 字）'])
    expect(resultProblems({ clue: { text: '一句', where: 'd_port' } }, 'incident')).toEqual(['result.clue.where：不認得（只收 text、texts、lead）'])
    expect(resultProblems({ clue: { text: '一句', texts: { hive: '' } } }, 'incident')).toEqual(['result.clue.texts 要是「出身的 id → 一句話（最多 80 字）」'])
    expect(resultProblems({ clue: { text: '一句', texts: { hive: long } } }, 'incident')).toEqual(['result.clue.texts 要是「出身的 id → 一句話（最多 80 字）」'])
    expect(resultProblems({ clue: '一句話' }, 'incident')).toEqual(['result.clue 要是 { text, texts? }'])
  })

  it('載入時 rumor 有人註冊，每一句照它的格式再驗（text 與每個 texts）；沒註冊的不擋載入', () => {
    const bad = (clue: Rec): ContentPack => ({ id: 'bad_clue', content: { lifepath_entry: [entry('incident', 'inc_bad', '壞的', { result: { clue } })] } } as unknown as ContentPack)
    expect(() => setup(FULL, [bad({ text: '壞掉的一句' })])).toThrow(ContentError)
    expect(() => setup(FULL, [bad({ text: '好的一句', texts: { biker: '壞掉的一句' } })])).toThrow(/result\.clue\.texts\.biker/)
    expect(() => setup(NO_RUMOR, [bad({ text: '壞掉的一句' })])).not.toThrow()
  })
})

describe('不變式 2799：線索在提交時變成效果 rumor（和 effects 同一條路），說明句接在摘要後面、各寫一拍', () => {
  it('計數器 rumor:heard +1；摘要後面接「聽到一則傳聞：…」；timeline 一拍 lifepath.clue；沒有提醒', () => {
    const g = setup()
    const r = report(g, draft({ incident: 'inc_clue' }))
    expect(r.changes).toContainEqual({ op: 'counter', key: 'rumor:heard', delta: 1 })
    expect(r.outcome.summary).toBe('露的故事從車族開始。聽到一則傳聞：那扇門每隔幾週會在夜裡開一次。')
    expect(r.timeline).toEqual([{ layer: 'meat', actor: 'pc', text: '聽到一則傳聞：那扇門每隔幾週會在夜裡開一次。', tag: 'lifepath.clue', data: { table: 'incident', entry: 'inc_clue' } }])
    expect(lifepathNotes(r)).toEqual([])
    g.commit(r)
    expect(g.state.counters['rumor:heard']).toBe(1)
  })

  it('texts 照出身換那一句；沒有這個出身的用 text', () => {
    const g = setup()
    expect(report(g, draft({ incident: 'inc_clue_texts' })).timeline[0]!.text).toBe('聽到一則傳聞：紙條上寫著一個驛站的名字。')
    expect(report(g, draft({ incident: 'inc_clue_texts' }, { origin: 'dock' })).timeline[0]!.text).toBe('聽到一則傳聞：紙條上寫著一個地址。')
  })

  it('同一條有 effects 的，effects 先、線索接在後面；兩張表都有線索時照表的順序；和個人目標並存', () => {
    const g = setup()
    const r = report(g, draft({ incident: 'inc_cash_clue', family: 'fam_clue_goal' }))
    expect(r.timeline.map((b) => (b.data as Rec).entry)).toEqual(['fam_clue_goal', 'inc_cash_clue'])
    expect(r.changes).toContainEqual({ op: 'flag', key: 'goal:find_family', value: true })
    const counters = r.changes.filter((c) => c.op === 'counter' && (c as Rec).key === 'rumor:heard')
    expect(counters).toHaveLength(2)
    const cash = r.changes.map((c) => c.op).lastIndexOf('cash')
    expect(cash).toBeGreaterThanOrEqual(0)
    expect(cash).toBeLessThan(r.changes.lastIndexOf(counters[1]!))
  })

  it('沒有線索：摘要和 timeline 跟以前一樣', () => {
    const r = report(setup(), draft({ ex: 'ex_gone' }))
    expect(r.outcome.summary).toBe('露的故事從車族開始。')
    expect(r.timeline).toEqual([])
  })

  it('沒有人註冊 rumor：不算、寫提醒（lifepath.<表>.clue），摘要不多字，不丟錯', () => {
    const g = setup(NO_RUMOR)
    const r = report(g, draft({ incident: 'inc_clue' }))
    expect(r.changes.some((c) => c.op === 'counter')).toBe(false)
    expect(r.outcome.summary).toBe('露的故事從車族開始。')
    expect(r.timeline).toEqual([])
    expect((r.clamps ?? []).filter((c) => c.path === 'lifepath.incident.clue').map((c) => c.notice)).toEqual(['「看見過一扇門開著」的線索（rumor）沒有功能接得住（這一局沒有裝那個功能），沒有算。'])
    expect(CLUE_EFFECT).toBe('rumor')
  })
})

describe('不變式 2800：連到那一位 result.partner_from 的格式', () => {
  it('只有性經歷那張表能寫；值要是會生成人的那六張表之一', () => {
    const rec = { sex_record: { times: 3, partners: 1 } }
    expect(resultProblems({ ...rec, partner_from: 'ex' }, 'sex')).toEqual([])
    expect(resultProblems({ ...rec, partner_from: 'friend' }, 'sex')).toEqual([])
    expect(resultProblems({ partner_from: 'ex' }, 'ex')).toContain('result.partner_from：只有「性經歷」那張表能寫（CHARACTER 5.5 節）')
    expect(resultProblems({ ...rec, partner_from: 'sex' }, 'sex')).toEqual(['result.partner_from 要是 family、incident、friend、enemy、ex、want 其中一張表'])
    expect(resultProblems({ ...rec, partner_from: 'kink' }, 'sex')).toEqual(['result.partner_from 要是 family、incident、friend、enemy、ex、want 其中一張表'])
  })

  it('要搭配 sex_record，對象數與次數都至少 1', () => {
    const msg = 'result.partner_from 要搭配 result.sex_record，而且 partners 與 times 都至少 1（沒有經驗連不到人）'
    expect(resultProblems({ partner_from: 'ex' }, 'sex')).toEqual([msg])
    expect(resultProblems({ sex_record: { times: 0, partners: 0 }, partner_from: 'ex' }, 'sex')).toEqual([msg])
    expect(resultProblems({ sex_record: { times: 3 }, partner_from: 'ex' }, 'sex')).toEqual([msg])
    expect(resultProblems({ sex_record: { partners: 1, times: 1 }, partner_from: 'ex' }, 'sex')).toEqual([])
  })
})

describe('不變式 2801：連到那一位在提交時寫進主角的 sex_record.people', () => {
  it('舊情選了有人的條目：主角的性經歷記下那一位（平均每位對象的次數），那個人真的放進了狀態', () => {
    const g = setup()
    g.commit(report(g, draft({ ex: 'ex_split', sex: 'sex_rich' })))
    const id = lifepathPersonId('ex')
    expect(g.state.actors[id]).toBeDefined()
    expect(g.state.actors.pc!.ext.sex_record).toEqual({ partners: 14, times: 40, service_times: 20, people: { [id]: 3 } })
  })

  it('次數：round(times ÷ partners)，夾在 1～times', () => {
    expect(partnerTimes({ partners: 1, times: 3 })).toBe(3)
    expect(partnerTimes({ partners: 4, times: 12 })).toBe(3)
    expect(partnerTimes({ partners: 14, times: 40 })).toBe(3)
    expect(partnerTimes({ partners: 9, times: 2 })).toBe(1)
    expect(partnerTimes({ partners: 0, times: 5 })).toBe(5)
  })

  it('可以指向別張表：朋友那一位', () => {
    const g = setup()
    g.commit(report(g, draft({ friend: 'fr_old', sex: 'sex_friend' })))
    expect((g.state.actors.pc!.ext.sex_record as Rec).people).toEqual({ [lifepathPersonId('friend')]: 3 })
  })

  it('舊情跳過、或選了沒有人的條目：不連、不提醒', () => {
    for (const ex of [undefined, 'skip', 'ex_gone']) {
      const g = setup()
      const r = report(g, draft({ ...(ex ? { ex } : {}), sex: 'sex_few' }))
      expect(lifepathNotes(r), String(ex)).toEqual([])
      g.commit(r)
      expect(g.state.actors.pc!.ext.sex_record, String(ex)).toEqual({ partners: 1, times: 3, service_times: 0 })
    }
  })

  it('那張表有人、但那個人沒有生成（npcs 沒裝）：不連，寫一句提醒', () => {
    const g = setup(NO_NPCS)
    const r = report(g, draft({ ex: 'ex_split', sex: 'sex_few' }))
    expect(lifepathNotes(r)).toContain('「很少」連不到「分了」那一位：那個人沒有生成。')
    g.commit(r)
    expect(g.state.actors.pc!.ext.sex_record).toEqual({ partners: 1, times: 3, service_times: 0 })
  })
})

describe('不變式 2802：每一條生成的人的 id 由建角決定，經 pick 的 npc_id 給回答的功能', () => {
  it('帶 npc 的 pick 多 npc_id＝gen_lp_<表>；npcs 放進的人就是這個 id；沒有 npc 的 pick 不帶', () => {
    const seen: Rec[] = []
    const spy: Feature = {
      id: 'spy',
      install(k) {
        ;(k.hooks.on.bind(k.hooks) as unknown as (n: string, o: string, f: (p: Rec) => unknown) => void)('creation.step', 'spy', (p) => {
          if (p.step === 'lifepath') seen.push(...p.picks)
          return undefined
        })
      },
    }
    const g = setup([...FULL, spy])
    const r = report(g, draft({ ex: 'ex_split', friend: 'fr_old', want: 'skip', incident: 'inc_clue' }))
    expect(seen.map((p) => [p.table, p.npc_id])).toEqual([['incident', undefined], ['friend', 'gen_lp_friend'], ['ex', 'gen_lp_ex']])
    const added = r.changes.filter((c) => c.op === 'actor.add').map((c) => (c as Rec).actor.id)
    expect(added).toEqual(expect.arrayContaining(['gen_lp_friend', 'gen_lp_ex']))
    expect(lifepathPersonId('family')).toBe('gen_lp_family')
  })
})

describe('不變式 2803：總覽頁多兩種結果（clue、partner）', () => {
  it('線索：「一則線索：<照出身換好的那句>」；連到那一位：那張表選的條目有人才寫', () => {
    const g = setup()
    const rows = lifepathResults(g.k, g.state, draft({ incident: 'inc_clue_texts', ex: 'ex_split', sex: 'sex_few' }))
    const by = Object.fromEntries(rows.map((r) => [r.table, r.outcomes]))
    expect(by.incident).toEqual([{ kind: 'clue', text: '一則線索：紙條上寫著一個驛站的名字。' }])
    expect(by.sex).toContainEqual({ kind: 'partner', text: '對象裡有那位舊情人' })
    const none = lifepathResults(g.k, g.state, draft({ ex: 'ex_gone', sex: 'sex_few' }))
    expect(none.find((r) => r.table === 'sex')!.outcomes.map((o) => o.kind)).toEqual(['sex_record'])
  })

  it('沒有人註冊 rumor：線索那一條寫明不會生效', () => {
    const g = setup(NO_RUMOR)
    const rows = lifepathResults(g.k, g.state, draft({ incident: 'inc_clue' }))
    expect(rows[0]!.outcomes).toEqual([{ kind: 'clue', text: '一則線索：這一局沒有功能接得住，不會生效。' }])
  })
})
