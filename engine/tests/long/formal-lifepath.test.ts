// 長冒煙：正式世界七個出身建角第 5 步（生命軌跡），七張表都有選項（IMP-60；待修清單 0）。
// 每個出身：七張表（家人、那件事、朋友、仇人、舊情、想要的、性經歷）都列得出至少 4 條，說法照出身換；
// 每一條單獨選一次都過第 5 步的檢查、組得出建角報告，而且沒有「沒有功能接得住／套不上去」的提醒；
// 七張表各選一條走完 newGame，生成的人、旗標、性經歷記錄都落在狀態裡；性經歷的對象標籤關掉時那張表仍在。
// 0ad（dev/adr/0085；不變式 2804）：出身專屬的選項（origin.lifepath_extra）只有認領的出身看得到；性經歷連到舊情那一位；線索進摘要；寫了 lead 的得知線索池那一條（0cs-2），沒寫的經真的 director 的 rumor 進計數器。
// 用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）；固定種子、AI 關閉。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-lifepath

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits, lifepathProblems, lifepathResults, lifepathTables } from '../../src/features/creation'
import type { CreationDraft, LifepathEntry } from '../../src/features/creation'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const TABLES = ['family', 'incident', 'friend', 'enemy', 'ex', 'want', 'sex'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const ENTRIES = FORMAL.content.lifepath_entry as unknown as LifepathEntry[]
/** 出身專屬的選項（0ad）：條目 id → 認領它的出身 */
const CLAIMED = new Map((FORMAL.content.origin as unknown as Array<{ id: string; lifepath_extra?: string[] }>).flatMap((o) => (o.lifepath_extra ?? []).map((id) => [id, o.id] as const)))
const SHARED = ENTRIES.filter((e) => !CLAIMED.has(e.id))
const visibleTo = (origin: string) => ENTRIES.filter((e) => !CLAIMED.has(e.id) || CLAIMED.get(e.id) === origin)

function newFormal(): Game {
  return new Game({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    strict: true,
    ai: { ai: 0 },
  } as never)
}

function draftFor(g: Game, origin: string, lifepath?: Record<string, string>): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const origin0 = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = origin0?.favor?.choose_one?.[0]
  const sg = (g.k.content.get<{ id: string; suggested?: { gear?: Array<{ id: string; qty?: number }>; bridge?: string } }>('origin', origin))?.suggested
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}),
    ...(lifepath ? { lifepath } : {}),
  } as CreationDraft
}

describe('正式世界的生命軌跡（IMP-60）', () => {
  it('正式包有七張表，共用的條目每張 4～6 條，每條都有七個出身的說法', () => {
    for (const t of TABLES) {
      const rows = SHARED.filter((e) => e.table === t)
      expect(rows.length, `${t} 的條目數`).toBeGreaterThanOrEqual(4)
      expect(rows.length, `${t} 的條目數`).toBeLessThanOrEqual(6)
    }
    expect(ENTRIES.filter((e) => e.table === 'kink').length, '潛在性癖不是表').toBe(0)
    for (const e of SHARED) expect(Object.keys(e.texts ?? {}).sort(), e.id).toEqual([...ORIGINS].sort())
  })

  it('不變式 2804：出身專屬的選項——每一條只被一個出身認領、沒有換說法表；試接線的兩條在蜂巢與地下層', () => {
    expect([...CLAIMED.entries()].sort()).toEqual([['lp_hive_tower_nine', 'hive'], ['lp_under_radio_names', 'under']])
    for (const id of CLAIMED.keys()) {
      const e = ENTRIES.find((x) => x.id === id)
      expect(e, id).toBeDefined()
      expect(e!.texts, id).toBeUndefined()
      expect(e!.result.clue?.text, id).toBeTruthy()
    }
    // 性經歷有經驗的三條連到舊情那一位
    for (const id of ['lp_sex_few', 'lp_sex_normal', 'lp_sex_rich']) expect(ENTRIES.find((e) => e.id === id)!.result.partner_from, id).toBe('ex')
    expect(ENTRIES.find((e) => e.id === 'lp_sex_none')!.result.partner_from).toBeUndefined()
  })

  for (const origin of ORIGINS) {
    it(`出身 ${origin}：七張表都有選項，說法照出身換，每一條單獨選都過`, () => {
      const g = newFormal()
      const base = draftFor(g, origin)
      expect(creationBlocks(g.k, g.state, base)).toEqual([])

      const views = lifepathTables(g.k, g.state, base)
      for (const t of TABLES) {
        const v = views.find((x) => x.table === t)
        expect(v, `${origin} 的 ${t} 這張表沒有列出來`).toBeDefined()
        expect(v!.options.length, `${origin} 的 ${t}`).toBeGreaterThanOrEqual(4)
        // 共用的在前、自己出身專屬的接在後面；別的出身的看不到（0ad）
        expect(v!.options.map((o) => o.id), `${origin} 的 ${t}`).toEqual(visibleTo(origin).filter((e) => e.table === t).map((e) => e.id))
        for (const o of v!.options) {
          const e = ENTRIES.find((x) => x.id === o.id)!
          expect(o.text, `${o.id} 照 ${origin} 換說法`).toBe(CLAIMED.has(e.id) ? e.text : e.texts![origin])
        }
      }
      expect(views.find((x) => x.table === 'kink'), '建角畫面不列潛在性癖這張表').toBeUndefined()

      // 別的出身專屬的選不了
      for (const [id, owner] of CLAIMED) {
        if (owner === origin) continue
        const e = ENTRIES.find((x) => x.id === id)!
        expect(lifepathProblems(g.k, g.state, draftFor(g, origin, { [e.table]: id })), `${origin} 選 ${id}`).toEqual([`「${e.text}」是別的出身才有的選項。`])
      }

      // 每一條看得到的單獨選一次：檢查過、報告組得出來、提醒裡沒有生命軌跡沒做成的事
      for (const e of visibleTo(origin)) {
        const draft = draftFor(g, origin, { [e.table]: e.id })
        expect(lifepathProblems(g.k, g.state, draft), `${origin} 選 ${e.id}`).toEqual([])
        expect(creationBlocks(g.k, g.state, draft), `${origin} 選 ${e.id}`).toEqual([])
        const report = buildCreationReport(g.k, g.state, draft)
        const lost = (report.clamps ?? []).filter((c) => String(c.path).startsWith('lifepath'))
        expect(lost.map((c) => c.notice), `${origin} 選 ${e.id} 有沒做成的結果`).toEqual([])
        const rows = lifepathResults(g.k, g.state, draft)
        expect(rows.length).toBe(1)
        for (const o of rows[0]!.outcomes) expect(o.text, `${e.id} 的結果`).not.toContain('不會生效')
        // 有效果、有人、有目標的，報告裡真的多出變更
        const plain = buildCreationReport(g.k, g.state, base)
        const r = e.result
        if (r.effects || r.npc || r.goal || r.clue) expect(report.changes.length, `${e.id} 沒有多出變更`).toBeGreaterThan(plain.changes.length)
        // 那一句接在摘要後面（0ad）；寫了 lead 的得知那一條、不另算傳聞（0cs-2，DATA 第 19 節「生命軌跡」），沒寫的是傳聞、計數器 +1
        if (r.clue) {
          const lead = (r.clue as { lead?: string }).lead
          const rumor = { op: 'counter', key: 'rumor:heard', delta: 1 }
          if (lead) {
            expect(report.changes, e.id).toContainEqual(expect.objectContaining({ op: 'lead.know', id: lead }))
            expect(report.changes, e.id).not.toContainEqual(rumor)
          } else expect(report.changes, e.id).toContainEqual(rumor)
          // 寫進摘要的那一句：線索池那一條的 hint（effects.ts 的「得知線索：…」）；沒有 lead 的是 clue.text
          const line = lead ? String(FORMAL.content.lead!.find((l) => l.id === lead)?.hint) : r.clue.text
          expect(report.outcome.summary, e.id).toContain(line)
          expect(report.timeline.map((b) => b.tag), e.id).toEqual(['lifepath.clue'])
        }
      }
    })

    it(`出身 ${origin}：七張表各選一條，走完開局`, () => {
      const g = newFormal()
      const pick: Record<string, string> = {}
      for (const t of TABLES) pick[t] = SHARED.find((e) => e.table === t && e.result.npc && (t === 'family' || t === 'friend' || t === 'enemy' || t === 'ex'))?.id
        ?? SHARED.find((e) => e.table === t)!.id
      pick.want = 'lp_want_truth'
      pick.sex = 'lp_sex_rich'
      const draft = draftFor(g, origin, pick)
      expect(creationBlocks(g.k, g.state, draft)).toEqual([])
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      const npcs = Object.keys(g.state.actors).filter((id) => id.startsWith('gen_lp_'))
      expect(npcs.sort()).toEqual(['gen_lp_enemy', 'gen_lp_ex', 'gen_lp_family', 'gen_lp_friend'])
      expect(g.state.flags['goal:find_truth']).toBeTruthy()
      // 性經歷連到舊情那一位（0ad）：豐富 40 次、14 位，和那一位 3 次
      const rec = g.state.actors.pc!.ext.sex_record as { times: number; partners: number; service_times: number }
      expect(rec).toEqual({ times: 40, partners: 14, service_times: 20, people: { gen_lp_ex: 3 } })
    })
  }

  it('蜂巢選九號塔那一條走完開局：摘要有那句線索、線索池得知那一條（0cs-2；不另算傳聞）；舊情跳過時性經歷不連人', () => {
    const g = newFormal()
    const draft = draftFor(g, 'hive', { incident: 'lp_hive_tower_nine', sex: 'lp_sex_few' })
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
    const created = g.state.reports.find((r) => r.action === 'creation.commit')!
    expect(created.outcome.summary).toContain('九號塔的門每隔幾週會在夜裡開一次')
    expect((g.state.ext.leads as { known: Record<string, unknown> }).known).toHaveProperty('l_hive_tower_nine')
    expect(g.state.counters['rumor:heard']).toBeUndefined()
    expect(g.state.actors.pc!.ext.sex_record).toEqual({ times: 3, partners: 1, service_times: 0 })
  })

  it('性經歷的對象標籤全關掉，這張表仍然有四條', () => {
    const g = newFormal()
    const state = { ...g.state, rules: { ...g.state.rules, contentOff: ['female_partner', 'male_partner', 'femboy_partner', 'trans_partner', 'futa_partner', 'ntr', 'intimate_body'] } }
    for (const origin of ORIGINS) {
      const v = lifepathTables(g.k, state, draftFor(g, origin)).find((x) => x.table === 'sex')
      expect(v?.options.map((o) => o.id).sort(), origin).toEqual(['lp_sex_few', 'lp_sex_none', 'lp_sex_normal', 'lp_sex_rich'])
    }
  })
})
