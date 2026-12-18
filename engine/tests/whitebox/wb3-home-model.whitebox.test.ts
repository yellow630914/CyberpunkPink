// 白箱第 3 批（W3-HM）：features/home/model.ts 的內容格式（住處、規則表、改裝、家務）與讀存檔時的退路。
// 不變式 4114（含 B123）：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（home/model.ts 沒走到 76 條，多半是格式檢查與存檔的讀法）。
// 規格：DOWNTIME 7.1～7.7 節、第 8、9 節（住處、升級、上限、用途、舒適度、改裝、家務）；DATA 的 residence、home_rule、home_mod、staff_job；
// GAME_DESIGN 3 第 13 條（讀存檔時形狀不對的部分丟掉，不丟錯）。住處與規則表是玩家可以匯入的內容，每一種壞寫法都要擋下並寫出是哪一格。

import { describe, expect, it } from 'vitest'
import { modProblems, readHome, residenceProblems, ruleProblems, staffJobProblems } from '../../src/features/home/model'

type Rec = Record<string, unknown>

describe('W3-HM1 住處的格式（DOWNTIME 7.1 節；residence）', () => {
  const ok: Rec = { name: '單位', district: 'd1', block: 'b1', level: 1, rent: 100 }
  it('合格的一筆沒有問題', () => expect(residenceProblems(ok)).toEqual([]))
  const cases: Array<[string, Rec, string[]]> = [
    ['少 district、block', { name: '單位', level: 1, rent: 100 }, ['要有 district（區的 id）', '要有 block（街區的 id）']],
    ['max_level 不是 0～3', { ...ok, max_level: 4 }, ['max_level 要是 0、1、2、3']],
    ['shop_ok 不是文字的陣列', { ...ok, shop_ok: ['bar', 3] }, ['shop_ok 要是店面種類的 id 陣列']],
    ['garage 不是布林', { ...ok, garage: 'yes' }, ['garage 要是布林值']],
    ['layouts 不是物件', { ...ok, layouts: ['m1'] }, ['layouts 要是 { 等級: special_map 的 id }']],
  ]
  for (const [name, e, msgs] of cases) it(`${name} → 擋下`, () => expect(residenceProblems(e)).toEqual(msgs))
  it('layouts：等級 0 或 4 的鍵、id 空白 → 各一句', () => {
    const p = residenceProblems({ ...ok, max_level: 2, layouts: { 0: 'm0', 1: 'm1', 2: '', 4: 'm4' } })
    expect(p).toEqual(expect.arrayContaining(['layouts.0：等級只有 1、2、3', 'layouts.2 要是 special_map 的 id', 'layouts.4：等級只有 1、2、3']))
  })
})

describe('W3-HM2 家園的規則表（DOWNTIME 7.3、7.6、第 8 節；home_rule）', () => {
  it('upgrades、limits 不是物件；等級不對、值不對 → 各一句', () => {
    expect(ruleProblems({ upgrades: [1] })).toEqual(['upgrades 要是 { 目標等級: { cost, days } }'])
    expect(ruleProblems({ upgrades: { 0: { cost: 1, days: 1 }, 2: { cost: -1, days: 1 } } })).toEqual(['upgrades.0：目標等級只有 1、2、3', 'upgrades.2 要是 { cost: 0 以上的整數, days: 0 以上的整數 }'])
    expect(ruleProblems({ limits: 'x' })).toEqual(['limits 要是 { 等級: { residents, chores } }'])
    expect(ruleProblems({ limits: { 5: { residents: 1, chores: 1 }, 1: { residents: -1, chores: 1 } } })).toEqual(['limits.1 要是 { residents: 0 以上的整數, chores: 0 以上的整數 }', 'limits.5：等級只有 0～3'])
  })
  it('limits 的等級鍵寫成 "01"、"1.0" 或空字串：也要擋（查的時候用 String(level)，這種鍵整格沒有作用；B123）', () => {
    for (const key of ['01', '1.0', '']) expect(ruleProblems({ limits: { [key]: { residents: 3, chores: 3 } } })).toEqual([`limits.${key}：等級只有 0～3`])
  })
  it('uses：不是陣列或空的、一筆不是物件、每一欄都壞、id 重複 → 各一句', () => {
    expect(ruleProblems({ uses: [] })).toEqual(['uses 要是一串用途（越專門的越前面）'])
    expect(ruleProblems({ uses: [3] })).toEqual(['uses.0 要是一筆用途 { id, name, any?, min?, room?, guest?, tags? }'])
    expect(ruleProblems({ uses: [{ id: '', name: '', any: ['fly'], min: 0, room: 'attic', guest: 'y', tags: 'x', need: 1, effect: 2 }] })).toEqual([
      'uses.0.id 要是用途的 id', 'uses.0.name 要有名字', expect.stringMatching(/^uses\.0\.any 要是家具功能的陣列/), 'uses.0.min 要是 1～99 的整數',
      'uses.0.room 只能是 garage', 'uses.0.guest 要是布林值', 'uses.0.tags 要是標籤的陣列', 'uses.0.need 要是字串', 'uses.0.effect 要是字串',
    ])
    expect(ruleProblems({ uses: [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }] })).toEqual(['uses 裡的用途 id 不能重複'])
  })
  it('tiers：不是 1～9 段、一段不是物件、每一欄都壞、at 沒有由低到高 → 各一句', () => {
    expect(ruleProblems({ tiers: [] })).toEqual(['tiers 要是 1～9 段舒適度（由低到高）'])
    expect(ruleProblems({ tiers: Array(10).fill({}) })).toEqual(['tiers 要是 1～9 段舒適度（由低到高）'])
    expect(ruleProblems({ tiers: ['x'] })).toEqual(['tiers.0 要是一段 { at, name, recover_pct, load_cap, composure, sink_decay }'])
    expect(ruleProblems({ tiers: [{ at: 1.5, name: '', recover_pct: 0, load_cap: 0, composure: 0, sink_decay: 'x', bio_life: 1 }] })).toEqual([
      'tiers.0.at（舒適度的門檻）要是整數', 'tiers.0.name 要有名字', 'tiers.0.sink_decay 要是整數', 'tiers.0.bio_life 要是布林值',
    ])
    const t = (at: number) => ({ at, name: `${at}`, recover_pct: 0, load_cap: 0, composure: 0, sink_decay: 0 })
    expect(ruleProblems({ tiers: [t(0), t(5), t(5)] })).toEqual(['tiers 的 at 要由低到高'])
    expect(ruleProblems({ tiers: [t(0), t(5), t(9)] })).toEqual([])
  })
})

describe('W3-HM3 改裝與家務的格式（DOWNTIME 7.3 節 home_mod；第 9 節 staff_job）', () => {
  it('改裝：每一欄都壞；effect.value 不是數字', () => {
    expect(modProblems({ cost: -1, days: 1.5 })).toEqual(['要有 name', 'cost 要是 0 以上的整數', 'days（工期，天）要是 0 以上的整數', 'effect 要是 { key, value? }'])
    expect(modProblems({ name: '暗格', cost: 1, days: 1, effect: { key: 'stash', value: 'big' } })).toEqual(['effect.value 要是數字'])
    expect(modProblems({ name: '暗格', cost: 1, days: 1, effect: { key: 'stash', value: 4 } })).toEqual([])
  })
  it('家務：每一個選填的欄位都壞', () => {
    const p = staffJobProblems({ name: '', wage: -1, effect: { key: 'nope' }, alt: { key: 'nope' }, wage_range: 5, needs: 'fly', spy_chance: 2, faction: '', spy_for: '', hackable: 1, contract: 'y' })
    expect(p).toEqual([
      '要有 name', 'wage（週薪）要是 0 以上的整數', expect.stringMatching(/^effect 要是 \{ key: /), 'alt 要是 { key, value? }', 'wage_range 要是 [最少, 最多]',
      expect.stringMatching(/^needs 要是家具的功能/), 'spy_chance 要是 0～1 的數字', 'faction 要是勢力的 id', 'spy_for 要是勢力的 id', 'hackable 要是布林值', 'contract 要是布林值',
    ])
  })
})

describe('W3-HM4 讀存檔（GAME_DESIGN 3 第 13 條：形狀不對的部分丟掉，不丟錯；model.ts readHome）', () => {
  const base = (more: Rec = {}): Rec => ({ residence: 'r1', block: 'b1', district: 'd1', level: 2, max_level: 3, ...more })
  it('住戶、家務、訪客、家具、待擺的、房間用途、箱子：壞的與重複的丟掉，好的留下', () => {
    const h = readHome({
      ext: {
        home: {
          main: 'r1',
          bases: {
            r1: base({
              residents: [{ npc: 'n1', kind: 'lodger', since: 1, room: 'a', gain: { week: 1, n: 2 } }, { npc: 'n1', kind: 'lodger', since: 2 }, { npc: 'n2', kind: 'king', since: 1 }, 'x'],
              staff: [{ id: 's1', job: 'clean', wage: 10, since: 1, spy: true, firmware: 'doujin' }, { id: 's1', job: 'clean', wage: 10, since: 1 }, { id: 's2', job: 'clean', wage: -1, since: 1 }],
              visitors: [{ npc: 'v1', until: 100, overnight: true }, { npc: 'v1', until: 200 }, { npc: 'v2', until: 1.5 }],
              asked: { n1: 3, '': 4, n2: 'x' },
              furniture: [
                { uid: 'f1', item: 'bed', sheet: 's', x: 1, y: 1, rot: 0 }, { uid: 'f1', item: 'bed', sheet: 's', x: 2, y: 2, rot: 0 },
                { uid: 'f2', item: 'bed', sheet: 's', x: -1, y: 1, rot: 0 }, { uid: 'f3', item: 'bed', sheet: 's', x: 1, y: 1, rot: 45 }, { uid: 'f4', item: 'box', sheet: 's', x: 3, y: 1, rot: 90, data: { c: 1 } },
              ],
              pending: [{ uid: 'p1', item: 'lamp' }, { uid: 'p1', item: 'lamp' }, { uid: 'p2' }, { uid: 'p3', item: 'box', data: { k: 2 } }],
              rooms: { a: { use: 'bedroom' }, b: { use: '' }, c: 'x' },
              stash: { f4: [{ id: 'i1', qty: 2 }, { id: 'i2', qty: 0 }, { id: '', qty: 1 }], f9: 'x', f8: [{ id: 'i3', qty: -1 }] },
            }),
          },
        },
      },
    } as never)
    const b = h.bases.r1!
    expect(b.residents).toEqual([{ npc: 'n1', kind: 'lodger', since: 1, room: 'a', gain: { week: 1, n: 2 } }])
    expect(b.staff).toEqual([{ id: 's1', job: 'clean', wage: 10, spy: true, since: 1, firmware: 'doujin' }])
    expect(b.visitors).toEqual([{ npc: 'v1', until: 100, overnight: true }])
    expect(b.asked).toEqual({ n1: 3 })
    expect(b.furniture.map((f) => f.uid)).toEqual(['f1', 'f4'])
    expect(b.furniture[1]!.data).toEqual({ c: 1 })
    expect(b.pending).toEqual([{ uid: 'p1', item: 'lamp' }, { uid: 'p3', item: 'box', data: { k: 2 } }])
    expect(b.rooms).toEqual({ a: { use: 'bedroom' } })
    expect(b.stash).toEqual({ f4: [{ id: 'i1', qty: 2 }] })
  })
  it('住處少欄位整筆丟掉；main 指到不在的那一處 → 換成標成家的、再沒有就第一處；inside 指到不在的那一處 → null', () => {
    const h = readHome({ ext: { home: { main: 'r_gone', bases: { r_bad: { residence: 'r', block: 'b' }, r2: base({ residence: 'r2' }), r3: base({ residence: 'r3', home: true }) }, inside: { base: 'r_gone', map: 'm' } } } } as never)
    expect(Object.keys(h.bases)).toEqual(['r2', 'r3'])
    expect(h.main).toBe('r3')
    expect(h.bases.r3!.home).toBe(true)
    expect(h.bases.r2!.home).toBe(false)
    expect(h.inside).toBeNull()
  })
  it('等級與上限：等級不認得當 0、上限比等級低就跟等級；施工中的欄位壞了當沒有施工', () => {
    const h = readHome({ ext: { home: { bases: { r1: base({ level: 7, max_level: 2, construction: { to: 3 } }), r2: base({ level: 3, max_level: 1, construction: { to: 3, done_at: 50 } }) } } } } as never)
    expect([h.bases.r1!.level, h.bases.r1!.max_level, h.bases.r1!.construction]).toEqual([0, 2, null])
    expect([h.bases.r2!.level, h.bases.r2!.max_level, h.bases.r2!.construction]).toEqual([3, 3, { to: 3, done_at: 50 }])
  })
  it('人在家裡面：回來的位置壞了是 null，since 負的不帶', () => {
    const h = readHome({ ext: { home: { bases: { r1: base() }, inside: { base: 'r1', map: 'm1', back: { map: 'x', sheet: 's', x: -1, y: 0 }, since: -5 } } } } as never)
    expect(h.inside).toEqual({ base: 'r1', map: 'm1', back: null })
  })
})
