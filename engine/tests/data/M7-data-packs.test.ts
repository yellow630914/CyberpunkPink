// M7-data-packs 的驗收（pending；cpp-data）：把 CORE_PACK 拆成規則包 RULES_PACK 與基本世界 BASE_PACK（DATA 15.1 ⚠ 暫定 Q9；dev/adr/0024 D2；dev/work/M7-core-pack 第 9 項）。
// 做完之後搬到 tests/data/。
//
// 要做的（engine/data/index.ts）：
// - 匯出 RULES_PACK 與 BASE_PACK 兩個 WorldPack（core/content/pack.ts）：format 'cpp-worldpack'、id 'rules' 與 'base'、name 給玩家看的名字、version 正整數、
//   role 'rules' 與 'base'；不寫 remove。manifest 要通過 manifestProblems。
// - 怎麼分（暫定讀法；M7-core-pack 定）：
//   - RULES_PACK：可蓋（isOverridable）的種類，扣掉下面 CONTENT_OVERRIDABLE 那三種；加上不可蓋、但屬於規則的 RULES_FIXED 兩種（attribute、skill；IMP-6-rules-kinds，import-plan D10 (a)，
//     使用者 2026-12-05：規則表引用 skill，規則包要能單獨載入；它們仍不可蓋）。
//   - BASE_PACK：不可蓋的種類（出身、物品、敵人、事件……，含 maze_table、construct 這兩張不可蓋的表；扣掉 RULES_FIXED），加上 CONTENT_OVERRIDABLE。
//   - 一個種類只在一個包裡，每一種的筆和 CORE_PACK 的一模一樣（同樣的陣列內容、同樣的順序）。
// - CORE_PACK 留作兩者合併的別名：id 照舊是 'core'（玩家的包寫 needs.packs: ['base'] 時，疊了 core 也算有；core/content/pack.ts 的 PACK_ALIASES），
//   content 是兩包的 content 合起來；舊的測試不必改。
// - 不改 SOURCES、PROVISIONAL_* 的鍵（它們以種類為鍵，和包無關）。

import { describe, expect, it } from 'vitest'
import { BASE_PACK, CORE_PACK, RULES_PACK, RULES_PACK_FIXED } from '../../data'
import { Game, isWorldPack, manifestProblems, runPackCheck } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'
import { makePack } from '../../src/testkit'

/** 可蓋、但帶的是世界的清單內容，放基本世界（DATA 1.2「可蓋不等於規則表」）。 */
const CONTENT_OVERRIDABLE = ['npc', 'deep_sea', 'npc_life']

/** 不可蓋、但屬於規則、放規則包（import-plan D10 (a)）：attribute 與 skill（24 筆）。 */
const RULES_FIXED = ['attribute', 'skill']

const kindsOf = (p: { content: Record<string, unknown[]> }): string[] => Object.keys(p.content).sort()
const core = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const split = () => new Game({ features: allFeatures(), content: [RULES_PACK, BASE_PACK] })

describe('M7-data-packs：規則包與基本世界', () => {
  it('兩個都是合格的世界包：manifest、id、角色', () => {
    for (const [pack, id, role] of [[RULES_PACK, 'rules', 'rules'], [BASE_PACK, 'base', 'base']] as const) {
      expect(manifestProblems(pack)).toEqual([])
      expect(isWorldPack(pack)).toBe(true)
      expect(pack.id).toBe(id)
      expect(pack.role).toBe(role)
      expect(pack.name.trim().length).toBeGreaterThan(0)
      expect(Number.isSafeInteger(pack.version) && pack.version > 0).toBe(true)
      expect(pack.remove ?? {}).toEqual({})
    }
  })

  it('一個種類只在一個包裡；兩包合起來的種類與每一種的筆和 CORE_PACK 一模一樣', () => {
    const rules = kindsOf(RULES_PACK)
    const base = kindsOf(BASE_PACK)
    expect(rules.filter((k) => base.includes(k))).toEqual([])
    expect([...rules, ...base].sort()).toEqual(kindsOf(CORE_PACK))
    for (const kind of kindsOf(CORE_PACK)) expect(RULES_PACK.content[kind] ?? BASE_PACK.content[kind]).toEqual(CORE_PACK.content[kind])
  })

  it('照順序載入兩包：和載入 CORE_PACK 一樣多種、一樣多筆；兩列都是 ok', () => {
    const a = core().k.content
    const g = split()
    const b = g.k.content
    for (const kind of a.kindIds()) expect([kind, b.list(kind).length]).toEqual([kind, a.list(kind).length])
    expect(g.loadReport.packs.map((r) => [r.id, r.role, r.status])).toEqual([['rules', 'rules', 'ok'], ['base', 'base', 'ok']])
  })

  it('每一筆的 originOf 是兩者之一，而且就是它的種類所在的那一包', () => {
    const c = split().k.content
    for (const pack of [RULES_PACK, BASE_PACK]) {
      for (const [kind, list] of Object.entries(pack.content)) {
        for (const e of list) expect([kind, e.id, c.originOf(kind, e.id)]).toEqual([kind, e.id, pack.id])
      }
    }
    for (const kind of c.kindIds()) for (const e of c.list(kind)) expect(['rules', 'base']).toContain(c.originOf(kind, e.id))
  })

  it('規則表都在 RULES_PACK；內容類都在 BASE_PACK（可蓋但帶清單內容的三種也在 BASE_PACK）；attribute、skill 是不可蓋的規則種類，在 RULES_PACK', () => {
    const c = split().k.content
    for (const kind of kindsOf(RULES_PACK)) {
      expect([kind, c.isOverridable(kind) || RULES_FIXED.includes(kind)]).toEqual([kind, true])
      expect(CONTENT_OVERRIDABLE).not.toContain(kind)
    }
    for (const kind of kindsOf(BASE_PACK)) expect([kind, !c.isOverridable(kind) || CONTENT_OVERRIDABLE.includes(kind)]).toEqual([kind, true])
    for (const kind of kindsOf(BASE_PACK)) expect(RULES_FIXED).not.toContain(kind)
    for (const kind of CONTENT_OVERRIDABLE) if (CORE_PACK.content[kind]) expect(kindsOf(BASE_PACK)).toContain(kind)
  })

  it('2045 attribute、skill（24 筆）在規則包、不在基本世界；筆與順序和 CORE_PACK 一模一樣；仍是不可蓋的種類', () => {
    expect([...RULES_PACK_FIXED]).toEqual(RULES_FIXED)
    for (const kind of RULES_FIXED) {
      expect([kind, (RULES_PACK.content[kind] ?? []).length]).toEqual([kind, (CORE_PACK.content[kind] ?? []).length])
      expect(RULES_PACK.content[kind]).toEqual(CORE_PACK.content[kind])
      expect(BASE_PACK.content[kind]).toBeUndefined()
      expect([kind, split().k.content.isOverridable(kind)]).toEqual([kind, false])
    }
    expect(RULES_FIXED.reduce((n, k) => n + (RULES_PACK.content[k] ?? []).length, 0)).toBe(24)
  })

  it('2046 規則包單獨載入：指向 skill、attribute 的引用都接得上（以前 39 條全指向 skill）；剩下的斷引用只指向 faction、item、enemy（見工單 IMP-6 第 4 節，要使用者決定）', () => {
    const r = runPackCheck({ tables: FIELD_TABLES, features: allFeatures() }, [{ path: '@rules', value: RULES_PACK }], 'base', { stack: [] })
    const msgs = r.errors.map((e) => e.msg)
    expect(msgs.filter((m) => /skill|attribute/.test(m))).toEqual([])
    expect(r.errors.every((e) => e.source === 'load' && /的勢力 \S+ 查不到|的物品 \S+ 不在內容裡|的敵人 \S+ 不在內容裡/.test(e.msg))).toBe(true)
    expect(r.errors.length).toBe(27)
    const g = new Game({ features: allFeatures(), content: [RULES_PACK, { ...BASE_PACK, content: { faction: BASE_PACK.content.faction!, item: BASE_PACK.content.item!, enemy: BASE_PACK.content.enemy! } }] })
    for (const kind of RULES_FIXED) for (const e of g.k.content.list(kind)) expect([kind, e.id, g.k.content.originOf(kind, e.id)]).toEqual([kind, e.id, 'rules'])
  })

  it('2047 attribute、skill 換到規則包之後，疊法的行為和以前（放在基本世界）一樣：玩家的包照舊整筆取代同 id（DATA 15.3，玩家的包可取代任何內建的東西）；基本世界再放同 id 的 attribute／skill 照舊整批擋下', () => {
    const oldRules = { ...RULES_PACK, content: Object.fromEntries(Object.entries(RULES_PACK.content).filter(([k]) => !RULES_FIXED.includes(k))) }
    const oldBase = { ...BASE_PACK, content: { ...BASE_PACK.content, ...Object.fromEntries(RULES_FIXED.map((k) => [k, RULES_PACK.content[k]!])) } }
    const mine = (kind: string) => makePack('player', { [kind]: [{ ...(CORE_PACK.content[kind]![0] as Record<string, unknown>), name: '蓋掉' }] }, { id: `ov_${kind}` })
    for (const kind of RULES_FIXED) {
      const first = CORE_PACK.content[kind]![0]!
      const seen = (builtin: typeof oldBase[]): unknown => {
        const g = new Game({ features: allFeatures(), content: builtin, packs: [mine(kind)] })
        return [g.k.content.get(kind, first.id), g.loadReport.packs.at(-1)!.status]
      }
      expect([kind, seen([RULES_PACK, BASE_PACK])]).toEqual([kind, seen([oldRules, oldBase])])
      const dup = { ...BASE_PACK, id: 'base2', content: { [kind]: [first] } }
      expect(() => new Game({ features: allFeatures(), content: [RULES_PACK, BASE_PACK, dup] })).toThrow()
    }
  })

  it('CORE_PACK 是兩者合併的別名：id 是 core；玩家的包 needs base 時，疊 core 或疊兩包都成立', () => {
    expect(CORE_PACK.id).toBe('core')
    const player = makePack('player', {}, { id: 'needs_base', needs: { packs: ['base', 'rules'] } })
    expect(new Game({ features: allFeatures(), content: [CORE_PACK], packs: [player] }).loadReport.packs.at(-1)!.status).toBe('ok')
    expect(new Game({ features: allFeatures(), content: [RULES_PACK, BASE_PACK], packs: [player] }).loadReport.packs.at(-1)!.status).toBe('ok')
  })
})
