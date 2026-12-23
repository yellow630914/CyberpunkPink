// 0ib（dev/work/0ib-items-content.md；不變式 3130）：義體設計圖的功能、正式局的怪癖、攝影臂的 camera、說明對齊實作。
// 規格：ITEMS 3.1 節、CYBERWARE 第 2.1、4、5 節、CRAFTING 第 4、5.5 節；對照表 tools/import/cyber_extra.py、quirks.py、desc_align.py。
// 用正式包（engine/packs/base/pack.json 疊在規則包上）嚴格載入：戰鬥與被動效果的格式由引擎的 ready 階段檢查。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { echoPool } from '../../src/features/cyberware/used'
import { complicationPool } from '../../src/features/cyberware/surgery'
import { quirkPool } from '../../src/features/craft/assemble'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const CYB = C.blueprint!.filter((b) => String(b.id).startsWith('cyb_'))
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

describe('0ib 義體設計圖', () => {
  it('正式包嚴格載入（battle、effects、look、scene_parts 的格式引擎都接受）', () => {
    expect(() => newFormal()).not.toThrow()
  })
  it('147 張義體設計圖：加速器、藥泵、迷彩、被動效果、外觀、場景部位都寫了', () => {
    expect(CYB).toHaveLength(147)
    const by = (f: string) => CYB.filter((b) => b[f] !== undefined).length
    expect(by('battle')).toBe(17)   // 加速器 4、藥泵 5、迷彩 4；0kq 起貓掌 3、銀色值勤包 1
    expect(by('scene_parts')).toBe(22)
    expect(by('effects')).toBe(36)   // 0kq 的近似補上兩件；0mn 再補花道 3、通用尾 2、收音義耳 2、生體爪 2
    expect(by('look')).toBeGreaterThanOrEqual(50)
    const toggles = CYB.filter((b) => b.battle?.toggle)
    expect(toggles.map((b) => b.id).sort()).toEqual(['cyb_early_bloom_full', 'cyb_early_bloom_s5', 'cyb_full_open_mod2', 'cyb_full_open_mod3'])
    for (const b of toggles) expect(b.battle.toggle.mods).toEqual([{ mod: 'ap_regen', amount: 1 }])
    expect(CYB.find((b) => b.id === 'cyb_drug_pump_300')!.battle.pump).toEqual({ doses: 2 })
    const camo = ['cyb_optical_camo_200', 'cyb_optical_camo_300', 'cyb_m3_camouflage', 'cyb_m4_camouflage']
    expect(camo.map((id) => CYB.find((b) => b.id === id)!.battle.actions[0].do[0].status)).toEqual(['cloaked', 'cloaked', 'cloaked', 'cloaked'])
    // 0kq 的近似另外給貓掌三件、銀色值勤包戰鬥行動（不是迷彩）
    expect(CYB.filter((b) => b.battle?.actions).map((b) => b.id).filter((id) => !camo.includes(id)).sort()).toEqual(['cyb_cat_paw_mod1', 'cyb_cat_paw_mod2', 'cyb_cat_paw_mod3', 'cyb_silver_duty_pack'])
  })
  it('scene_parts：「同上」的列照上一列；要玩家選部位的敏感肌不寫', () => {
    const sp = (id: string) => CYB.find((b) => b.id === id)!.scene_parts
    expect(sp('cyb_honeymoon_honey')).toEqual(sp('cyb_honeymoon_halfsugar'))
    expect(sp('cyb_sensitive_skin_v1')).toBeUndefined()
  })
})

describe('0ib 怪癖', () => {
  const g = newFormal()
  it('正式包有怪癖，id 不重複、種類齊全', () => {
    const q = C.quirk!
    expect(q.length).toBeGreaterThan(0)
    expect(new Set(q.map((x) => x.id)).size).toBe(q.length)
    for (const kind of ['echo', 'quirk', 'flaw', 'complication']) expect(q.some((x) => x.kind === kind), kind).toBe(true)
  })
  it('殘響、併發症、瑕疵、同人怪癖的池都抽得到', () => {
    expect(echoPool(g.k).length).toBeGreaterThan(0)
    expect(complicationPool(g.k).length).toBeGreaterThan(0)
    for (const kind of ['weapon', 'armor', 'cyberware']) {
      expect(quirkPool(g.k, 'flaw', kind).length, `flaw ${kind}`).toBeGreaterThan(0)
      expect(quirkPool(g.k, 'doujin', kind).length, `doujin ${kind}`).toBeGreaterThan(0)
    }
  })
})

describe('0ib 攝影臂與說明', () => {
  it('攝影臂三級都寫 camera: arm', () => {
    for (const id of ['tool_camera_arm', 'tool_camera_arm_2', 'tool_camera_arm_3']) expect(C.item!.find((i) => i.id === id)!.camera).toBe('arm')
  })
  it('零件的追逐標籤是 flee；服裝說明沒有「重量 ±N」', () => {
    expect(JSON.stringify(C.part)).not.toContain('"chase"')
    expect(C.part!.find((p) => p.id === 'part_dog_genome_bloom')!.effects).toContainEqual({ check: { tags: ['flee'] }, amount: 2 })
    const bad = C.item!.filter((i) => String(i.id).startsWith('wear_') && /重量 [+−-]\d/.test(i.desc ?? ''))
    expect(bad.map((i) => i.id)).toEqual([])
  })
})
