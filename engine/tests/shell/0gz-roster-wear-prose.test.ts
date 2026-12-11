// 0gz①（dev/work/0gz-0gj-0gg.md；測試 session 0g1 重驗 ✘）：脫掉夥伴的上衣再問，正文仍寫「領口」「袖口」。
// 根因：出身夥伴（小麥、琥珀……）是 role 'npc'（不是 'companion'），pc 描述器與 profileFor 只讀 pc／companion 的穿著，
// 所以名冊上的夥伴脫了衣服，請求裡沒有她現在穿著的事實，AI 照外觀與常見的穿法補上去。
// 修法：有自己的裝備紀錄（ext.gear）的人，不論 role，都帶「現在穿著」那一行（hasGearRecord；沒有紀錄的路人、居民照舊沒有，沒有資料不等於沒穿）。
// 不變式 3072：有裝備紀錄的名冊夥伴脫掉上衣之後，請求裡的穿著句寫「沒穿上衣…」，不再有上衣；沒有裝備紀錄的人不寫穿著。
// 內容一律用測試自帶的最小假資料；真的裝備功能，假的服務商。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ItemStack } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature, unequip } from '../../src/features/gear'
import { hasGearRecord, profileFor } from '../../src/shell/ai/people'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const bp = (id: string, name: string, covers: string[]): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [{ type: 'fiber' }], optional: [],
  armor: 0, covers, weight_class: 'light',
})
const PACK: ContentPack = {
  id: 'gz_wear',
  content: {
    blueprint: [bp('bp_shirt', '灰西裝白襯衫', ['upper']), bp('bp_skirt', '櫻町百褶裙', ['lower']), bp('bp_shoes', '樂福鞋', ['shoes'])],
    part: [{ id: 'pt_fiber0', name: '纖維', type: 'fiber', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 0, size: 1, state: 'new' }],
  } as unknown as ContentPack['content'],
}
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: { fiber: 'pt_fiber0' } } })

function rig() {
  const { game } = makeGame({
    features: [characterFeature, gearFeature], content: [PACK], promptDefaults: PROMPT_DEFAULTS,
    actors: [
      makeActor({ id: 'npc_amber', name: '琥珀', role: 'npc', gender: 'female', ext: { profile: { look: { body: { bust_size: '中' } } } } }),
      makeActor({ id: 'npc_walker', name: '路人甲', role: 'npc', gender: 'male' }),
    ],
    patch: { inventory: [made('shirt', 'bp_shirt'), made('skirt', 'bp_skirt'), made('shoes', 'bp_shoes')], time: { day: 2, hour: 10, minute: 0 } } as never,
  } as never)
  return game
}
type G = ReturnType<typeof rig>
const wear = (g: G, actor: string, ...uids: string[]): void => { for (const uid of uids) g.commit(equip(g.k, g.state, actor, uid)) }
const off = (g: G, actor: string, ...uids: string[]): void => { for (const uid of uids) g.commit(unequip(g.k, g.state, actor, uid)) }
const descWear = (g: G, id: string): string | undefined =>
  g.k.prompts.desc.get('pc')!.read(g.state, id, { task: 'narrate', target: 'narrate', adult: false })?.fields.find(([f]) => f === 'wear')?.[1] as string | undefined

describe('0gz①：role 是 npc 的名冊夥伴，穿著也帶進請求', () => {
  it('hasGearRecord：有 ext.gear 的人算（穿過、脫過都有紀錄），沒有的不算', () => {
    const g = rig()
    expect(hasGearRecord(g.state.actors.npc_amber!)).toBe(false)
    wear(g, 'npc_amber', 'shirt')
    expect(hasGearRecord(g.state.actors.npc_amber!)).toBe(true)
    expect(hasGearRecord(g.state.actors.npc_walker!)).toBe(false)
  })

  it('琥珀穿著上衣、下身、鞋：寫穿著的清單；脫掉上衣之後寫「沒穿上衣…」，清單裡沒有襯衫（正文沒有領口、袖口可以寫）', () => {
    const g = rig()
    wear(g, 'npc_amber', 'shirt', 'skirt', 'shoes')
    expect(descWear(g, 'npc_amber')).toBe('灰西裝白襯衫（上身）、櫻町百褶裙（下身）、樂福鞋（鞋）')
    off(g, 'npc_amber', 'shirt')
    const w = descWear(g, 'npc_amber')!
    expect(w).not.toContain('襯衫')
    expect(w).toContain('櫻町百褶裙（下身）')
    expect(w).toContain('沒穿上衣')
  })

  it('profileFor：夥伴的資料裡也有 wear 欄；沒有裝備紀錄的路人沒有（不寫沒有資料的東西）', () => {
    const g = rig()
    wear(g, 'npc_amber', 'skirt')
    off(g, 'npc_amber', 'skirt')
    const amber = profileFor(g.k, g.state, 'npc_amber') as Rec
    expect(JSON.stringify(amber)).toContain('全裸')
    const walker = profileFor(g.k, g.state, 'npc_walker') as Rec
    expect(JSON.stringify(walker ?? {})).not.toContain('現在穿著')
  })

  it('脫光的夥伴：全裸的事實句', () => {
    const g = rig()
    wear(g, 'npc_amber', 'shirt')
    off(g, 'npc_amber', 'shirt')
    expect(descWear(g, 'npc_amber')).toContain('全裸')
  })

  it('沒有裝備紀錄的 npc（路人甲）：pc 描述器不寫穿著（沒有資料不等於沒穿）', () => {
    const g = rig()
    expect(descWear(g, 'npc_walker')).toBeUndefined()
  })
})
