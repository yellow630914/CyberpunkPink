// 白箱 S5b：畫面用的名稱表（ui/src/lib）對引擎的封閉清單與正式內容。只加測試、不改程式。
// 報告：dev/reports/whitebox/S5b.md（S5b-N 是報告的編號；`it.fails` 是還沒修的問題，旁邊一條前提測試會過）。
import { beforeAll, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ItemStack } from '@engine/src'
import { MOD_KINDS } from '@engine/src'
import { BRIDGE_PARAMS } from '@engine/src/features/npcs'
import { useEngine } from '../../src/stores/engine'
import { AFFINITY_NAME, MATERIAL_NAME, QUALITY_NAME, STATE_NAME, statLines } from '../../src/lib/craftView'
import { effectText, modName, statName } from '../../src/lib/bodyView'
import { BAG_FILTERS, CATEGORY_NAMES, LEGAL_NAMES, bagEntry, withOtherKinds } from '../../src/lib/gearView'
import { bridgeCapRows, itemInfoOf } from '../../src/lib/itemInfo'
import { partStatRows, partTags } from '../../src/lib/partsView'
import { knownRows } from '../../src/lib/peopleView'
import { CATEGORY_LABELS } from '../../src/lib/displayName'
import pack from '../../../engine/packs/base/pack.json'

type Rec = Record<string, any>
const C = (pack as unknown as { content: Record<string, Rec[]> }).content
const names = { attr: (x: string) => x, skill: (x: string) => x, status: () => undefined, brand: (x: string) => x, content: () => undefined, partType: (x: string) => x }
const PLACES = { tag: (x: string) => x, faction: (x: string) => x, path: (x: string) => x, item: (x: string) => x, place: () => '某處' }
let e: ReturnType<typeof useEngine>
beforeAll(() => {
  setActivePinia(createPinia())
  e = useEngine()
  e.newGame({ seed: 11 })
})

describe('親和的四個名字（docs/DOMAINS.md「零件」：現實、內海、社交、媒體）', () => {
  const ENGINE: Rec = { meat: '現實', net: '內海', social: '社交', media: '媒體' }
  it('前提：效果句（effectText）的四類親和是現實、內海、社交、媒體', () => {
    for (const [k, v] of Object.entries(ENGINE)) expect(effectText({ affinity: k, amount: 1 } as never, names)).toBe(`${v}親和 +1`)
  })
  it('前提：craftView 的名稱表除了社交，其他三類一樣；正式包有帶社交親和的零件', () => {
    for (const k of ['meat', 'net', 'media']) expect(AFFINITY_NAME[k]).toBe(ENGINE[k])
    expect(C.part!.filter((p) => p.affinity?.social).length).toBeGreaterThan(0)
  })
  it.fails('S5b-1a 組裝預覽的名稱表：社交親和要寫「社交」，不是「輿論」', () => {
    expect(AFFINITY_NAME.social).toBe('社交')
  })
  it.fails('S5b-1b 背包零件詳情：帶社交親和的零件列出「社交親和」', () => {
    const p = C.part!.find((x) => x.affinity?.social)!
    expect(partStatRows(p as never).map((r) => r.name)).toContain('社交親和')
  })
})

describe('橋參數的名字（引擎 core/rules/names.ts：敏感度、耐受、慾求、馴化；TalkDialog「已知的事」）', () => {
  const npc = { id: 'n1', name: '小夜', kind: 'commoner', bridge: { sensitivity: 60, tolerance: 40, craving: 55, docility: 30 } }
  const value = () => knownRows(npc as never, ['bridge'], PLACES).find((r) => r.key === 'bridge')
  it('前提：讀到橋參數時列出四個數字', () => {
    expect(BRIDGE_PARAMS).toHaveLength(4)
    const r = value()!
    expect(r.unknown).toBe(false)
    for (const n of ['60', '40', '55', '30']) expect(r.value).toContain(n)
    for (const [k, v] of [['bridge_sensitivity', '敏感度'], ['bridge_tolerance', '耐受'], ['bridge_craving', '慾求'], ['bridge_docility', '馴化']]) expect(statName(k!)).toBe(v)
  })
  it.fails('S5b-2 「已知的事」的橋參數要和身體分頁、夜班、調校同名', () => {
    const v = value()!.value
    for (const p of BRIDGE_PARAMS) expect(v).toContain(`${statName(`bridge_${p}`)} `)
  })
})

describe('零件的數值鍵都有名字（core/rules/names.ts 檔頭：畫面一律問這裡；docs/gear/CRAFTING.md 零件數值）', () => {
  const isSkill = (k: string) => k.startsWith('skill_')
  const keysOf = (p: Rec) => Object.keys({ ...p.stats, ...p.drawback })
  it('前提：正式包的零件數值鍵，除了 skill_*，都有中文名', () => {
    const keys = [...new Set(C.part!.flatMap(keysOf))]
    expect(keys.length).toBeGreaterThan(20)
    expect(keys.filter((k) => !isSkill(k) && statName(k) === k)).toEqual([])
    expect(keys.some(isSkill)).toBe(true)
  })
  it.fails('S5b-3a 屬性卡、鏡片這些給技能的零件：詳情不寫 skill_perform 這種程式用的鍵', () => {
    const bad = C.part!.filter((p) => partStatRows(p as never).some((r) => /skill_/.test(r.name))).map((p) => p.id)
    expect(bad).toEqual([])
  })
  it.fails('S5b-3b 組裝預覽的合計（statLines）也一樣', () => {
    expect(statLines({ skill_perform: 2 }).map((r) => r.name)).not.toContain('skill_perform')
  })
  it('同一件零件的效果（引擎換算的被動）寫得出技能名：資料認得，只是數值列沒翻', () => {
    expect(effectText({ check: { skills: ['perform'] }, amount: 2 } as never, { ...names, skill: (x) => e.contentName('skill', x) ?? '表演' })).toMatch(/檢定 \+2$/)
  })
})

describe('物品與零件的分類、狀態、合法性', () => {
  it('正式包每一種物品分類、合法性、材質、零件狀態都有名字（ITEMS 1 節）', () => {
    for (const i of C.item!) { expect(CATEGORY_NAMES[i.category] ?? CATEGORY_LABELS[i.category], i.id).toBeTruthy(); if (i.legal) expect(LEGAL_NAMES[i.legal], i.id).toBeTruthy() }
    for (const p of C.part!) { expect(MATERIAL_NAME[p.material], p.id).toBeTruthy(); if (p.state) expect(STATE_NAME[p.state], p.id).toBeTruthy(); if (p.legal) expect(LEGAL_NAMES[p.legal], p.id).toBeTruthy() }
    for (const q of ['fine', 'standard', 'flawed']) expect(QUALITY_NAME[q]).toBeTruthy()
  })
  it('前提：藥是戰鬥中用得掉的東西（內容寫了 use），分類的名字是「藥」', () => {
    const drugs = C.item!.filter((i) => i.category === 'drug')
    expect(drugs.length).toBeGreaterThan(20)
    expect(drugs.filter((d) => d.use && d.consumable !== false).length).toBeGreaterThan(20)
    expect(bagEntry(e.gear.look, { id: drugs[0]!.id, qty: 1 }).type).toBe('藥')
    expect(BAG_FILTERS.map((f) => f.id)).toContain('consumable')
  })
  it.fails('S5b-4 背包按「消耗品」要找得到藥（現在落在「雜物」）', () => {
    for (const d of C.item!.filter((i) => i.category === 'drug')) expect(bagEntry(e.gear.look, { id: d.id, qty: 1 }).filter, d.id).toBe('consumable')
  })
  it('零件的標籤：材質一定有，二手與未登錄另外標（partTags；同人、活的不標是現況）', () => {
    expect(partTags({ material: 'mech', state: 'new' } as never)).toEqual(['機械'])
    expect(partTags({ material: 'bio', state: 'used', unreg: true } as never)).toEqual(['生體', '二手', '未登錄'])
    expect(partTags({ material: 'bio', state: 'living' } as never)).toEqual(['生體'])
    expect(partTags({ material: 'mithril', state: 'new' } as never)).toEqual(['mithril'])
  })
})

describe('戰鬥修正的名字與查不到的鍵', () => {
  it('引擎的每一種戰鬥修正都有名字（MOD_KINDS）', () => {
    for (const m of MOD_KINDS) expect(modName(m), m).not.toBe(m)
  })
  it('橋的容量：四類都列，補到下限與零件親和是 0 就不寫；負的照寫', () => {
    const f = (share: number, floor: number, affinity: number) => ({ share, floor, affinity })
    const rows = bridgeCapRows({ chip: 12, split: { meat: 4, net: 3, social: 2, media: 0 }, from: { meat: f(4, 0, 0), net: f(2, 1, 0), social: f(3, 0, -1), media: f(0, 0, 0) } } as never)
    expect(rows.map((r) => r.value)).toEqual(['12', '4（分到 4）', '3（分到 2、補到下限 +1）', '2（分到 3、零件親和 -1）', '0（分到 0）'])
  })
  it('查不到內容：itemInfoOf 是 null；背包的格子不丟錯', () => {
    expect(itemInfoOf({}, names)).toBeNull()
    expect(e.gear.info('no_such_thing')).toBeNull()
    for (const id of ['no_such_thing', 'constructor', '__proto__', '']) {
      const b = bagEntry(withOtherKinds(e.gear.look, e.contentName, e.deck.program), { id, qty: 1 } as ItemStack)
      expect(b.type, id).toBe('雜物')
      expect(b.filter).toBe('misc')
    }
  })
})
