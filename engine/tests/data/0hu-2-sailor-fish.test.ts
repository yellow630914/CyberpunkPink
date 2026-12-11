// 0hu-2：櫻町開局的水手服依性別（kit_free 的選填欄位 gender）、魚市貨架有魚。用正式包（engine/packs/base/pack.json 疊在規則包上）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { ContentPack } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { gearOf } from '../../src/features/gear'
import { GENDER_IDS, kitGivenTo } from '../../src/core'
import { checkWorld } from '../../src/studio'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const GIRL = 'wear_girl_sailor_top'
const BOY = 'wear_otokonoko_sailor_top'
const II = 'wear_sakuramachi_sailor_top'

const startedAs = (gender: string): Game => {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({
    seed: 7,
    setup: (st, k) => {
      const lim = creationLimits(k, st)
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
      const o = C.origin!.find((x) => x.id === 'sakura')!
      const draft = { name: '露', gender, age: 24, origin: 'sakura', originChoice: { favor: o.favor.choose_one[0] }, attrPick, attrBonus, skills: {}, perks: [] } as unknown as CreationDraft
      return buildCreationReport(k, st, draft)
    },
  })
  return g
}

const kitSakura = (): Array<{ id: string; gender?: string[] }> => C.origin!.find((o) => o.id === 'sakura')!.kit_free

describe('0hu-2 ① 櫻町開局的水手服依性別', () => {
  it('資料：新增 I 級女性剪裁上衣；II 級那件不在白給裡；gender 都是性別代號', () => {
    const it = C.item!.find((i) => i.id === GIRL)!
    expect(it.grade).toBe(1)
    expect(it.name).toBe('女性水手服上衣')
    const kit = kitSakura()
    expect(kit.find((e) => e.id === GIRL)?.gender).toEqual(['female', 'trans_f', 'futa'])
    expect(kit.find((e) => e.id === BOY)?.gender).toEqual(['male', 'femboy'])
    expect(kit.some((e) => e.id === II)).toBe(false)
    for (const o of C.origin!) for (const e of o.kit_free as Array<{ gender?: string[] }>) for (const gd of e.gender ?? []) expect(GENDER_IDS as readonly string[]).toContain(gd)
  })

  it('kitGivenTo：沒寫 gender 大家都給；寫了只給列出的', () => {
    expect(kitGivenTo({ id: 'x' }, 'male')).toBe(true)
    expect(kitGivenTo({ id: 'x' }, undefined)).toBe(true)
    expect(kitGivenTo({ id: 'x', gender: ['female'] }, 'female')).toBe(true)
    expect(kitGivenTo({ id: 'x', gender: ['female'] }, 'male')).toBe(false)
    expect(kitGivenTo({ id: 'x', gender: ['female'] }, undefined)).toBe(false)
  })

  const expectTop: Record<string, string> = { female: GIRL, trans_f: GIRL, futa: GIRL, male: BOY, femboy: BOY }
  for (const gender of GENDER_IDS) {
    it(`${gender}：背包只有 ${expectTop[gender]}，穿在上身；另一件與 II 級那件都沒給；其餘白給照舊`, () => {
      const g = startedAs(gender)
      const owned = (id: string): number => g.state.inventory.find((x) => x.id === id)?.qty ?? 0
      expect(owned(expectTop[gender]!)).toBe(1)
      const other = expectTop[gender] === GIRL ? BOY : GIRL
      expect(gearOf(g.state, 'pc').worn.upper).toBe(expectTop[gender])
      expect(owned(other)).toBe(0)
      expect(owned(II)).toBe(0)
      expect(gearOf(g.state, 'pc').worn.lower).toBe('wear_sakuramachi_pleated_skirt')
      expect(gearOf(g.state, 'pc').worn.shoes).toBe('wear_sakura_loafers')
    })
  }

  it('誰都可以穿任何剪裁：女性剪裁的上衣沒有性別限制欄位', () => {
    const it = C.item!.find((i) => i.id === GIRL)!
    expect(it.wear_gender ?? it.gender_lock ?? null).toBeNull()
  })

  const ctxOf = (origin: Rec) => ({
    tables: FIELD_TABLES, features: allFeatures(),
    builtin: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...FORMAL.content, origin: C.origin!.map((o) => (o.id === 'sakura' ? origin : o)) } }] as unknown as ContentPack[],
    packs: [],
  })
  const kitErrors = (kit: unknown): string[] => {
    const o = { ...C.origin!.find((x) => x.id === 'sakura')!, kit_free: kit }
    return checkWorld(ctxOf(o), { trial: false, schema: ['base'] }).problems.filter((p) => p.path.startsWith('kit_free')).map((p) => `${p.path}：${p.msg}`)
  }
  it('check-pack：正式包的 kit_free 沒有問題；gender 寫錯（不是性別代號、空陣列）報錯', () => {
    expect(kitErrors(kitSakura())).toEqual([])
    expect(kitErrors([{ id: 'tool_board', gender: ['female'] }])).toEqual([])
    expect(kitErrors([{ id: 'tool_board', gender: ['girl'] }]).length).toBeGreaterThan(0)
    expect(kitErrors([{ id: 'tool_board', gender: [] }]).length).toBeGreaterThan(0)
  })
})

describe('0hu-2 ② 魚市貨架有魚', () => {
  const fish = ['it_grilled_fish_skewer', 'it_fresh_fish']
  it('兩樣都是 I 級、自由、有價的食物物品', () => {
    for (const id of fish) {
      const it = C.item!.find((i) => i.id === id)!
      expect(it, id).toBeTruthy()
      expect(it.grade).toBe(1)
      expect(it.trade_category).toBe('food')
      expect(it.price).toBeGreaterThan(0)
      expect(it.price).toBeLessThanOrEqual(10)
    }
  })
  it('魚市（店名不改）固定上架兩樣魚，基本款還在', () => {
    const shop = C.shop!.find((s) => s.name === '魚市')!
    expect(shop).toBeTruthy()
    for (const id of fish) expect(shop.fixed).toContain(id)
    expect(shop.fixed).toContain('it_street_noodles')
  })
})
