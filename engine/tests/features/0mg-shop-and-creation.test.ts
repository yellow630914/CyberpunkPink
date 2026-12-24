// 0mg（V-C9、V-C10）：商品池不混進家具、任務限定品不上架、建角不能選；只寫了年齡的 id 表人物。不變式 4508～4510。
import { describe, expect, it } from 'vitest'
import { catalogAnswer } from '../../src/features/cyberware/creation'
import { npcEntryProblems } from '../../src/features/npcs/model'
import { candidatesOf } from '../../src/features/trade'

type Rec = Record<string, any>
const content = (c: Record<string, Rec[]>): any => ({
  content: {
    hasKind: (k: string) => k in c, list: (k: string) => c[k] ?? [],
    has: (k: string, id: string) => (c[k] ?? []).some((e) => e.id === id), get: (k: string, id: string) => (c[k] ?? []).find((e) => e.id === id),
  },
})
const type = (...catalog: string[]): any => ({ id: 't', name: '店', catalog, buys: [], grade_max: 5, cash: true, shop_mult: 1 })
const item = (id: string, over: Rec = {}): Rec => ({ id, name: id, desc: id, category: 'misc', grade: 1, size: 1, legal: 'free', price: 50, ...over })

describe('4508：家具只進 catalog 寫了 furniture 的店', () => {
  const k = content({ item: [item('i_toy'), item('fu_bed', { trade_category: 'furniture' })] })
  const ids = (...cat: string[]): string[] => candidatesOf(k, type(...cat)).map((x) => x.id)
  it('收雜物的店沒有床；家具行有', () => {
    expect(ids('misc')).toEqual(['i_toy'])
    expect(ids('furniture')).toEqual(['fu_bed'])
    expect(ids('misc', 'furniture').sort()).toEqual(['fu_bed', 'i_toy'])
  })
})

describe('4509：任務限定品（設計圖 no_shelf、creation: false）', () => {
  const part = { id: 'p1', name: '片', type: 'plate', material: 'mech', brand: 'hz', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new' }
  const bp = (id: string, over: Rec = {}): Rec => ({ id, name: id, desc: id, brand: 'hz', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, optional: [], require: [{ type: 'plate' }], stock: { plate: 'p1' }, ...over })
  it('不進商品池', () => {
    const vest = { kind: 'armor', armor: 1, covers: ['armor'], weight_class: 'medium' }
    const k = content({ item: [], part: [part], blueprint: [bp('b_open', vest), bp('b_quest', { ...vest, no_shelf: true })] })
    expect(candidatesOf(k, type('armor')).map((x) => x.id)).toEqual(['b_open'])
  })
  it('建角目錄不列', () => {
    const eye = { kind: 'cyberware', slot: 'eye', invasiveness: 'light', sink_cost: 1 }
    const k = content({ part: [part], blueprint: [bp('b_open', eye), bp('b_quest', { ...eye, creation: false })] })
    const all = JSON.stringify(catalogAnswer(k, { draft: {}, limits: { gearGradeMax: 5, gearKinds: [] } } as never))
    expect(all).toContain('b_open')
    expect(all).not.toContain('b_quest')
  })
})

describe('4510：只寫了年齡的 id 表人物', () => {
  it('不要求 kind；未滿 18 照樣擋；寫了別的欄位就要 kind', () => {
    expect(npcEntryProblems({ id: 'npc_a', name: '甲', age: 68 })).toEqual([])
    expect(npcEntryProblems({ id: 'npc_a', name: '甲', age: 17 })).not.toEqual([])
    expect(npcEntryProblems({ id: 'npc_a', name: '甲', age: 68, wealth: 2 }).join()).toContain('kind')
  })
})
