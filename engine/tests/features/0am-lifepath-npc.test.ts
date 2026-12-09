// 0am（dev/待修清單.md 0am；dev/adr/0085 的後續；不變式 2805～2807）：生命軌跡與 npcs 的三件後續。
//   1. npcs 生成的人的 id 讀 pick 的 npc_id（規則只在建角一處；沒有 npc_id 才退回舊規則 gen_lp_<表>，存檔相容）。
//   2. 出身的 lifepath_extra 載入時查每個 id 都是存在的 lifepath_entry。
//   3. 性經歷連到那一位時，對方 NPC 也記一筆（actor.ext.sex_record，LEWD_SYSTEM 3.4 節「主角、夥伴、NPC 各有一份」）。
// 內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Game } from '../../src'
import { ContentError } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationFeature, lifepathPersonId } from '../../src/features/creation'
import { lewdFeature } from '../../src/features/lewd'
import { npcsFeature } from '../../src/features/npcs'
import { buildActor } from '../../src/features/npcs'
import { answerCreation, lifepathNpcId } from '../../src/features/npcs/creation'
import { rosterFeature } from '../../src/features/roster'
import { makeGame, meterFeature, testMeter } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, any>

const entry = (table: string, id: string, text: string, over: Rec = {}): Rec => ({ id, table, text, result: {}, ...over })

const ENTRIES: Rec[] = [
  entry('ex', 'ex_split', '分了', { result: { npc: { role: 'ex', affinity: 10 } } }),
  entry('ex', 'ex_gone', '對方不見了', { result: { goal: 'find_ex' } }),
  entry('friend', 'fr_old', '一起長大的', { result: { npc: { role: 'friend', affinity: 30 } } }),
  entry('sex', 'sex_few', '很少', { result: { sex_record: { times: 3, partners: 1, service_times: 0 }, partner_from: 'ex' } }),
  entry('sex', 'sex_rich', '豐富', { result: { sex_record: { times: 40, partners: 14, service_times: 20 }, partner_from: 'ex' } }),
  entry('sex', 'sex_friend', '和朋友', { result: { sex_record: { times: 12, partners: 4, service_times: 0 }, partner_from: 'friend' } }),
  entry('sex', 'sex_plain', '普通', { result: { sex_record: { times: 6, partners: 2, service_times: 0 } } }),
]

const PACK: ContentPack = {
  id: 'lifepath_0am',
  content: {
    origin: [{ id: 'biker', name: '車族', line: '荒地上的人', skill_bonus: { stealth: 1 }, status: 'unregistered', home: 'd_port', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'] }],
    district: [{ id: 'd_port', name: '舊港' }],
    lifepath_entry: ENTRIES,
  },
} as unknown as ContentPack

const districtKind: Feature = { id: 'lp_district', install(k) { k.content.defineKind({ kind: 'district', owner: 'lp_district', validate: () => [] }) } }
const hostility = meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' }))
const FULL: Feature[] = [characterFeature, lewdFeature, npcsFeature, rosterFeature, billsFeature, districtKind, hostility, creationFeature]

const setup = (features: Feature[] = FULL, extra: ContentPack[] = []): Game =>
  makeGame({ scenario: 'beforeCreation', features, content: [MINI_PACK, PACK, ...extra], seed: 11 }).game

const draft = (lifepath: Record<string, string>): CreationDraft => ({
  name: '露', gender: 'female', age: 22, origin: 'biker',
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
  lifepath,
})

const added = (changes: Array<{ op: string }>): string[] => changes.filter((c) => c.op === 'actor.add').map((c) => (c as Rec).actor.id as string)

// ===================================================================================================================

describe('不變式 2805：npcs 生成的人的 id 讀 pick 的 npc_id（規則只在建角一處），沒有時才退回舊規則', () => {
  const answer = (g: Game, pick: Rec) =>
    answerCreation(g.k, { state: g.state, draft: { origin: 'biker' }, step: 'lifepath', picks: [pick] }, { buildActor: (n) => buildActor(g.k, n) })

  it('pick 帶 npc_id：用它（不管表叫什麼）；人、關係、名冊都用這個 id', () => {
    const g = setup()
    const a = answer(g, { table: 'ex', entry: 'ex_split', text: '分了', npc: { role: 'ex', affinity: 10, roster: true }, npc_id: 'gen_custom_one' })!
    expect(added(a.changes!)).toEqual(['gen_custom_one'])
    expect(a.roster).toEqual(['gen_custom_one'])
    expect(a.changes).toContainEqual({ op: 'npcs.promote', npc: 'gen_custom_one' })
    expect(a.changes).toContainEqual({ op: 'meter', kind: 'affinity', key: 'gen_custom_one', delta: 10 })
    expect(JSON.stringify(a.changes)).not.toContain('gen_lp_ex')
  })

  it('pick 沒帶 npc_id（舊的呼叫端）：退回 gen_lp_<表>，和以前一樣', () => {
    const g = setup()
    const a = answer(g, { table: 'ex', entry: 'ex_split', text: '分了', npc: { role: 'ex' } })!
    expect(added(a.changes!)).toEqual(['gen_lp_ex'])
    expect(lifepathNpcId('friend')).toBe('gen_lp_friend')
  })

  it('整條路：建角報告放進去的人，id 就是建角算的 lifepathPersonId', () => {
    const g = setup()
    const r = buildCreationReport(g.k, g.state, draft({ ex: 'ex_split', friend: 'fr_old' }))
    expect(added(r.changes).filter((id) => id !== 'pc').sort()).toEqual([lifepathPersonId('ex'), lifepathPersonId('friend')].sort())
  })
})

describe('不變式 2806：出身的 lifepath_extra 載入時查每個 id 都是存在的 lifepath_entry', () => {
  const origin = (extra: unknown): ContentPack => ({ id: 'extra_origin', content: { origin: [{ id: 'dock', name: '碼頭', line: '碼頭的人', skill_bonus: { stealth: 1 }, status: 'citizen', home: 'd_port', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'], lifepath_extra: extra }] } }) as unknown as ContentPack

  it('每個 id 都查得到：載入通過；沒寫或空陣列也過', () => {
    expect(() => setup(FULL, [origin(['ex_gone', 'fr_old'])])).not.toThrow()
    expect(() => setup(FULL, [origin([])])).not.toThrow()
  })

  it('寫錯的 id（拼錯、條目不存在）擋下，訊息寫出身與那個 id；好的 id 不受影響', () => {
    let err: unknown
    try { setup(FULL, [origin(['ex_gone', 'ex_gnoe', 'nope'])]) } catch (e) { err = e }
    expect(err).toBeInstanceOf(ContentError)
    const msg = (err as Error).message
    expect(msg).toContain('origin/dock：lifepath_extra 引用了不存在的生命軌跡選項 ex_gnoe')
    expect(msg).toContain('origin/dock：lifepath_extra 引用了不存在的生命軌跡選項 nope')
    expect(msg).not.toContain('ex_gone')
  })
})

describe('不變式 2807：性經歷連到那一位時，對方 NPC 也記一筆（actor.ext.sex_record，和主角的 people 對得上）', () => {
  const record = (g: Game, id: string) => g.state.actors[id]?.ext.sex_record as Rec | undefined

  it('舊情那位：partners 1、times 是主角那邊記的那個數、people 的鍵是主角', () => {
    const g = setup()
    g.commit(buildCreationReport(g.k, g.state, draft({ ex: 'ex_split', sex: 'sex_rich' })))
    const id = lifepathPersonId('ex')
    const mine = (g.state.actors.pc!.ext.sex_record as Rec).people[id]
    expect(mine).toBe(3)
    expect(record(g, id)).toEqual({ partners: 1, times: mine, service_times: 0, people: { pc: mine } })
  })

  it('次數照條目算（40 次 14 人記 3 次；3 次 1 人記 3 次）；指向朋友時記在朋友身上、舊情沒有', () => {
    const g = setup()
    g.commit(buildCreationReport(g.k, g.state, draft({ ex: 'ex_split', friend: 'fr_old', sex: 'sex_friend' })))
    expect(record(g, lifepathPersonId('friend'))).toEqual({ partners: 1, times: 3, service_times: 0, people: { pc: 3 } })
    expect(record(g, lifepathPersonId('ex'))).toBeUndefined()
    const h = setup()
    h.commit(buildCreationReport(h.k, h.state, draft({ ex: 'ex_split', sex: 'sex_few' })))
    expect(record(h, lifepathPersonId('ex'))).toMatchObject({ times: 3, people: { pc: 3 } })
  })

  it('不連的時候不記：那張表跳過、選了沒有人的條目、性經歷沒寫 partner_from', () => {
    const cases: Array<Record<string, string>> = [{ sex: 'sex_few' }, { ex: 'ex_gone', sex: 'sex_few' }, { ex: 'ex_split', sex: 'sex_plain' }, { ex: 'ex_split' }]
    for (const lp of cases) {
      const g = setup()
      g.commit(buildCreationReport(g.k, g.state, draft(lp)))
      expect(record(g, lifepathPersonId('ex')), JSON.stringify(lp)).toBeUndefined()
    }
  })

  it('建角給的 pick：partner_times 只在帶 partner_from 的那一條，值是 partnerTimes', () => {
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
    buildCreationReport(g.k, g.state, draft({ ex: 'ex_split', sex: 'sex_rich' }))
    buildCreationReport(g.k, g.state, draft({ sex: 'sex_plain' }))
    expect(seen.map((p) => [p.table, p.partner_times])).toEqual([['ex', undefined], ['sex', 3], ['sex', undefined]])
  })

  it('沒有生成那位時 npcs 什麼都不寫（pick 帶了 partner_times 也一樣）', () => {
    const g = setup()
    const picks = [
      { table: 'sex', entry: 'sex_few', text: '很少', sex_record: { times: 3, partners: 1 }, partner_from: 'ex', partner_times: 3 },
      { table: 'ex', entry: 'ex_gone', text: '對方不見了', goal: 'find_ex' },
    ]
    const a = answerCreation(g.k, { state: g.state, draft: { origin: 'biker' }, step: 'lifepath', picks }, { buildActor: (n) => buildActor(g.k, n) })
    expect(a).toBeUndefined()
  })

  it('沒裝 npcs：沒有人可記，建角照舊（主角那邊的提醒由建角寫）', () => {
    const g = setup(FULL.filter((f) => f !== npcsFeature && f !== rosterFeature))
    expect(() => g.commit(buildCreationReport(g.k, g.state, draft({ ex: 'ex_split', sex: 'sex_few' })))).not.toThrow()
    expect(g.state.actors[lifepathPersonId('ex')]).toBeUndefined()
  })
})
