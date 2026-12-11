// 0fu（K15、K2）：開局可以不選武器、戰鬥裡空手，但要有提醒、說清楚去哪買。
// dev/work/0fu-start-weapon.md；CHARACTER 5.4 節（起始裝備自由選、白給的沒有武器、建議組合有武器）、TRADE 第 2 節（槍店、夜市碼頭的二手武器攤收現金）。
// 不變式 3002、3003：建角第 9 步身上（白給加這次選的）沒有任何武器時，summary.notes.gear 有一句提醒（說開局空手、沒花的點數換多少現金、買得到武器的店在哪，店從內容找）；有武器就沒有；
// 戰鬥裡手上只有「空手」時，換武器灰掉的原因說明先去買（有一把武器時照舊「只有一把武器。」）。
// 用正式包（engine/packs/base/pack.json）；店的幾條靠正式包的資料（舊港夜市碼頭的二手武器攤）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentEntry } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { creationSummary, suggestedKit } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { weaponShopLine, weaponShops } from '../../src/features/gear'
import { combatFeature } from '../../src/features/combat'
import { testWeapon } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, unknown>
const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf-8')) as { content: Record<string, Rec[]> }
const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)

function draftOf(origin: string, gear: CreationDraft['gear']): CreationDraft {
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick: {}, attrBonus: {}, skills: {}, perks: [], gear } as CreationDraft
}
const gearNotes = (d: CreationDraft): string[] => creationSummary(g.k, g.state, d).notes.gear

describe('0fu 建角第 9 步：沒有武器的提醒', () => {
  it('什麼都沒選：提醒開局會空手、沒花的點數換現金、去哪買（舊港夜市碼頭的二手武器攤，收現金）', () => {
    const notes = gearNotes(draftOf('hive', []))
    expect(notes).toHaveLength(1)
    expect(notes[0]).toContain('沒有武器')
    expect(notes[0]).toContain('空手')
    expect(notes[0]).toContain('C$250')
    expect(notes[0]).toContain('夜市碼頭的二手武器攤（收現金）')
  })

  it('照出身的建議組合選（有手槍）：沒有提醒；各出身的建議組合都帶武器（車族的霰彈槍框也是武器）所以都不提醒', () => {
    for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
      const d = draftOf(origin, [])
      const kit = suggestedKit(g.k, g.state, d)
      expect(gearNotes({ ...d, gear: kit.gear }), origin).toEqual([])
    }
  })

  it('只選了防具與消耗品：還是提醒；後來加選一把武器：提醒消失', () => {
    const bare = draftOf('hive', [{ id: 'arm_body_armor_1' }, { id: 'it_medgel_1', qty: 2 }])
    expect(gearNotes(bare)).toHaveLength(1)
    expect(gearNotes({ ...bare, gear: [...bare.gear!, { id: 'wpn_generic_pistol_frame_v1' }] })).toEqual([])
  })

  it('草稿沒給裝備（舊的給法）：不提醒（和點數一樣只在畫面問第 9 步時才算）', () => {
    const d = draftOf('hive', undefined)
    expect(gearNotes(d)).toEqual([])
  })

  it('提醒只是提醒：不擋下一步（blocks 裡沒有它）', () => {
    expect(creationSummary(g.k, g.state, draftOf('hive', [])).blocks.gear).toEqual([])
  })
})

describe('0fu 買得到武器的店（資料驅動）', () => {
  it('正式包：只有一般店（賣也收武器）算，黑市與原廠直營不算；收現金的在前', () => {
    const shops = weaponShops(g.k)
    expect(shops.length).toBeGreaterThan(0)
    expect(shops.map((s) => s.name)).toContain('二手武器攤')
    expect(shops.find((s) => s.name === '二手武器攤')).toMatchObject({ place: '舊港夜市碼頭', cash: true })
    // 0gd／0go：蜂巢東側的「星旗零件」照規格是槍店（0go 把店名從「星旗零件的黑市」改成「星旗零件」，pack.json 要重建才生效），名字裡不再有「黑市」
    expect(shops.map((s) => s.name)).toContain('星旗零件')
    expect(shops.filter((s) => /黑市|原廠|企業大廳|交易台/.test(s.name)).map((s) => s.name)).toEqual([])
    expect(weaponShopLine(g.k)).toContain('舊港夜市碼頭的二手武器攤（收現金）')
  })

  it('內容沒有店：句子是空的、提醒不寫「買得到武器的地方」，只剩一般說法', () => {
    const empty = { content: { hasKind: () => false, list: () => [], get: () => undefined } } as never
    expect(weaponShops(empty)).toEqual([])
    expect(weaponShopLine(empty)).toBe('')
  })
})

describe('0fu 戰鬥：空手時換武器灰掉的原因', () => {
  const field = () => arena(duel([one({ weapon: 'pistol' })], [foe('minion', { evade: 10 })], { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, {}), [combatFeature])
  it('手上只有「空手」：說明先去槍店買、到裝備頁帶上', () => {
    const a = field()
    const me = a.ally(1)
    me.weapons = [{ ...testWeapon('pistol', 4), id: 'unarmed', name: '空手' }]
    const why = a.k.battle.getAction('swap')!.blocks!(a.run(), me)
    expect(why).toHaveLength(1)
    expect(why[0]).toContain('沒有武器')
    expect(why[0]).toContain('槍店')
  })
  it('有一把武器：照舊「只有一把武器。」', () => {
    const a = field()
    expect(a.k.battle.getAction('swap')!.blocks!(a.run(), a.ally(1))).toEqual(['只有一把武器。'])
  })
})
