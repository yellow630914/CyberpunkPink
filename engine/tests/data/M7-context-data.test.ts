// （已搬到 engine/tests/data/。）
// 驗收測試：dev/work/M7-context-data.md（cpp-data；M7-context-design 的第三張）。不變式 2230～2234。
// 規格：DATA 1.3、1.4 節；PROMPTS 3.5、6.1、9.6 節；dev/adr/0036；M7-plan 9.41 W10～W12。
// 跟工單不同的幾處（總指揮的派工說明）：欄位表的 maxLength 寫硬上限 4,000（list 寫 items.maxLength、不寫 maxItems），建議字數寫在 x-cpp.suggest；
// 用語規定的共用區塊鍵是 `terms`（W12），不是 `style`；sink 的 sink_kinds、sink_range 列進 volatile（W11）。
// 只驗結構、鍵與位置（不比對文字的內容）。

import { describe, expect, it } from 'vitest'
import { FIELD_TABLES } from '../../data/schemas'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { DESC_HARD_MAX, effectCtx, fieldsOf, sanitizePromptDefaults, sanitizeRecipe } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const RAW = PROMPT_DEFAULTS as unknown as { tasks: Rec[]; shared: Rec }
const D = sanitizePromptDefaults(PROMPT_DEFAULTS)
const game = () => makeGame({ features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never)

/** 欄位表的描述欄位（x-cpp.desc）：從 properties 的最上層找。 */
const descProps = (kind: string): Array<[string, Rec]> => Object.entries((FIELD_TABLES[kind] as Rec).properties as Record<string, Rec>).filter(([, p]) => p['x-cpp']?.desc === true)

// 這張單裡有欄位表的描述（pc 是外殼內建、沒有欄位表）
const TABLE_KINDS = ['npc', 'faction', 'district', 'block', 'site', 'facility_type', 'net_region']

describe('2230：欄位表與登記的描述一致', { tags: ['code'] }, () => {
  it('每一個登記的描述（不含 pc）都有欄位表；標 desc 的欄位 id 集合等於登記的欄位 id', () => {
    const { game: g } = game()
    const defs = g.k.prompts.desc.list().filter((d) => d.kind !== 'pc')
    expect(defs.map((d) => d.kind).sort()).toEqual([...TABLE_KINDS].sort())
    for (const def of defs) {
      expect(FIELD_TABLES[def.kind], def.kind).toBeDefined()
      expect(descProps(def.kind).map(([id]) => id).sort(), def.kind).toEqual(def.fields.map((f) => f.id).sort())
    }
  })

  it('每一欄：maxLength 是硬上限 4,000（list 寫 items.maxLength、不寫 maxItems）、suggest 等於登記的建議字數', () => {
    const { game: g } = game()
    for (const def of g.k.prompts.desc.list().filter((d) => d.kind !== 'pc')) {
      for (const f of def.fields) {
        const p = (FIELD_TABLES[def.kind] as Rec).properties[f.id] as Rec
        const where = `${def.kind}.${f.id}`
        expect(p['x-cpp'].desc, where).toBe(true)
        expect(p['x-cpp'].suggest, where).toBe(f.suggest)
        expect(p.maxItems, where).toBeUndefined()
        if (f.special === 'secret') {
          expect(p.type, where).toBe('object')
          expect(p.properties.text.maxLength, where).toBe(DESC_HARD_MAX)
          expect(Object.keys(p.properties.gate.properties).sort(), where).toEqual(['flags', 'minSink'])
        } else if (f.special === 'knows') {
          expect(p.type, where).toBe('array')
          expect(p.items.properties.npc['x-cpp'].ref, where).toBe('npc')
          expect(p.items.properties.rel.maxLength, where).toBe(DESC_HARD_MAX)
        } else if (f.list) {
          expect(p.type, where).toBe('array')
          expect(p.items.maxLength, where).toBe(DESC_HARD_MAX)
        } else {
          expect(p.type, where).toBe('string')
          expect(p.maxLength, where).toBe(DESC_HARD_MAX)
        }
        expect((FIELD_TABLES[def.kind] as Rec).required ?? [], where).not.toContain(f.id)
      }
    }
  })

  it('npc 的 note 說明不會送給 AI；沒有標 desc', () => {
    const note = (FIELD_TABLES.npc as Rec).properties.note
    expect(note['x-cpp'].desc).toBeUndefined()
    expect(note['x-cpp'].help).toBe('編輯用的備註，不會送給 AI。')
  })
})

describe('2231：場景層的配方', () => {
  // PROMPTS 3.5 節的表：任務 -> 種類 -> [預設, 下限, 上限, 一筆, 這一類]
  const TABLE: Record<string, Record<string, [number, number, number, number, number]>> = {
    judge: { place_desc: [4, 0, 4, 150, 500], faction_desc: [2, 0, 4, 150, 300], person_desc: [4, 0, 8, 300, 1200] },
    narrate: { place_desc: [4, 0, 5, 400, 1200], faction_desc: [3, 0, 5, 250, 750], person_desc: [6, 2, 10, 600, 3600] },
    reward: { place_desc: [2, 0, 3, 100, 200] },
    relate: { person_desc: [4, 0, 8, 250, 1000] },
    scene_gate: { place_desc: [1, 0, 2, 200, 200], person_desc: [4, 1, 6, 350, 1400] },
    scene_turn: { person_desc: [1, 1, 4, 400, 800] },
    scene_talk: { person_desc: [2, 1, 4, 250, 500] },
    'intent:pr_move': { faction_desc: [1, 0, 1, 300, 300] },
    commission_gen: { place_desc: [2, 0, 3, 300, 600], faction_desc: [2, 0, 4, 400, 800], person_desc: [3, 1, 6, 350, 1000] },
    npc_act: { faction_desc: [1, 0, 2, 150, 300], person_desc: [1, 1, 2, 400, 800] },
    flavor_roster: { place_desc: [1, 0, 2, 100, 200], faction_desc: [1, 0, 1, 250, 250] },
    flavor_shop: { place_desc: [2, 0, 2, 100, 200], person_desc: [1, 0, 1, 300, 300] },
    npc_news: { person_desc: [4, 1, 8, 300, 1200] },
    design_part: { faction_desc: [1, 0, 1, 250, 250] },
  }
  const SCENE_KINDS = ['place_desc', 'faction_desc', 'person_desc']

  it('每個任務檔的 recipe 過 sanitizeRecipe 不丟任何一筆', () => {
    for (const t of RAW.tasks) if (Array.isArray(t.recipe)) expect(sanitizeRecipe(t.recipe), t.task).toHaveLength(t.recipe.length)
  })

  it('3.5 節表上的每一格都有對應的一筆（數字相同），沒列的任務與種類不存在', () => {
    for (const t of RAW.tasks) {
      const got = Object.fromEntries((D.tasks[t.task]?.recipe ?? []).filter((r) => SCENE_KINDS.includes(r.kind)).map((r) => [r.kind, r]))
      const want = TABLE[t.task] ?? {}
      expect(Object.keys(got).sort(), t.task).toEqual(Object.keys(want).sort())
      for (const [kind, [def, lo, hi, each, chars]] of Object.entries(want)) {
        expect(got[kind]!.count, `${t.task}.${kind}`).toEqual([def, lo, hi])
        expect(got[kind]!.each, `${t.task}.${kind}`).toBe(each)
        expect(got[kind]!.chars, `${t.task}.${kind}`).toBe(chars)
      }
    }
    for (const id of Object.keys(TABLE)) expect(D.tasks[id], id).toBeDefined()
  })

  it('場景層每一個 fields 裡的欄位都是那個描述有登記的（pc 的 look 也算）', () => {
    const { game: g } = game()
    const reg = (kind: string): string[] => g.k.prompts.desc.get(kind)!.fields.map((f) => f.id)
    for (const [id, t] of Object.entries(D.tasks)) {
      for (const r of t.recipe ?? []) {
        if (!SCENE_KINDS.includes(r.kind)) continue
        const fields = fieldsOf(r, undefined) ?? {}
        expect(Object.keys(fields).length, `${id}.${r.kind}`).toBeGreaterThan(0)
        for (const [kind, ids] of Object.entries(fields)) for (const id of ids) expect(reg(kind), `${id}.${r.kind}.${kind}`).toContain(id)
      }
    }
  })
})

describe('2232：世界書的開關、黏著、共用區塊', () => {
  it('只有 narrate 寫了 lore.on: true；scene.cache 正好是那七個任務', () => {
    expect(Object.entries(D.tasks).filter(([, t]) => t.lore?.on === true).map(([id]) => id)).toEqual(['narrate'])
    expect(Object.entries(D.tasks).filter(([, t]) => t.scene?.cache === true).map(([id]) => id).sort())
      .toEqual(['judge', 'narrate', 'relate', 'reward', 'scene_gate', 'scene_talk', 'scene_turn'])
  })

  it('narrate、polish 的 shared 有 terms；blocks 有 terms 與 scene_note 而且不是空的；沒有叫 style 的區塊', () => {
    expect(D.tasks.narrate!.shared).toEqual(['terms'])
    expect(D.tasks.polish!.shared).toEqual(['terms'])
    for (const [id, t] of Object.entries(D.tasks)) if (id !== 'narrate' && id !== 'polish') expect(t.shared ?? [], id).toEqual([])
    expect(D.shared.terms!.trim().length).toBeGreaterThan(0)
    expect(D.shared.scene_note!.trim().length).toBeGreaterThan(0)
    expect(Object.keys(D.shared)).not.toContain('style')
  })
})

describe('2233：system 不隨請求變', () => {
  const VOLATILE = ['buzz', 'time', 'date', 'slot', 'district', 'block', 'facility', 'district_state', 'sink_kinds', 'sink_range']

  it('所有任務檔的段落、前段、後段都不含每次不同的變數', () => {
    for (const t of RAW.tasks) {
      const texts = [...Object.values(t.sections ?? {}), t.pre ?? '', t.post ?? ''].map((x) => (Array.isArray(x) ? x.join('\n') : String(x)))
      for (const v of VOLATILE) for (const x of texts) expect(x, `${t.task}.${v}`).not.toContain(`{{${v}}}`)
    }
  })

  it('narrate 有 volatile buzz；sink 的 volatile 是 sink_kinds、sink_range（W11）', () => {
    expect(D.tasks.narrate!.volatile).toEqual(['buzz'])
    expect(D.tasks.sink!.volatile).toEqual(['sink_kinds', 'sink_range'])
  })

  it('用外殼組 narrate 兩次（有沒有導演意圖與身邊的人、閒話不同），systemParts 逐字相同；direction、bystanders 的說明句開頭是「（有才有）」', async () => {
    const g = game()
    expect((await g.game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
    const input = g.game.prompts.recent('narrate')[0]!.input as Rec
    const base = g.game.prompts.preview('narrate', input)
    const v = g.game.prompts.preview('narrate', { ...input, direction: '慢慢寫', bystanders: [{ name: '路人', role: '店員' }] })
    expect(v.request.systemParts).toEqual(base.request.systemParts)
    const r = g.game.k.effects.resolve([{ kind: 'buzz', text: '聽說碼頭出事了。', pc: true }], effectCtx(g.game.k, g.game.state, { source: 'builtin' }))
    g.game.commit({ kind: 'system', action: 'test.buzz', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '閒話。' } } as never)
    expect(g.game.prompts.preview('narrate', input).request.systemParts).toEqual(base.request.systemParts)
    const s = D.tasks.narrate!.sections
    expect(s.direction).toMatch(/^<direction>（有才有）/)
    expect(s.bystanders).toMatch(/^<bystanders>（有才有）/)
    expect(D.tasks.sink!.sections.role).toContain('<sink_kinds>（有才有）')
    expect(D.tasks.sink!.sections.framework).toContain('<sink_range>（有才有）')
  })
})

describe('2234：世界書的短版欄位', () => {
  it('lore_entry 的欄位表有 extensions.cpp.brief（300 字、建議 150）；變體的物件也有', () => {
    const cpp = (FIELD_TABLES.lore_entry as Rec).properties.extensions.properties.cpp.properties
    expect(cpp.brief.type).toBe('string')
    expect(cpp.brief.maxLength).toBe(300)
    expect(cpp.brief['x-cpp'].suggest).toBe(150)
    expect(cpp.variants.items.properties.brief.maxLength).toBe(300)
  })

  it('301 字被欄位表擋、300 字不擋', async () => {
    const { checkEntry } = await import('../../src')
    const base = (n: number): Rec => ({ id: 'lore_x', name: 'x', uid: 1, content: '全文。', extensions: { cpp: { brief: '字'.repeat(n) } } })
    const probs = (n: number) => checkEntry(FIELD_TABLES.lore_entry as never, base(n)).map((p) => p.path)
    expect(probs(300)).toEqual([])
    expect(probs(301).some((p) => p.includes('brief'))).toBe(true)
  })
})
