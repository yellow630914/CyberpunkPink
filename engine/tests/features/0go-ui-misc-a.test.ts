// 驗收測試：dev/work/ui-misc-a.md（畫面雜項批 A）。不變式 3047～3049。
//   0gq④ 夥伴帶著、穿著的成品，主角不能再拿（共用背包裡看得到，但 equipBlock 會說是誰帶著）；
//   0gq⑦ 技能名自己以標點結尾（小心後面！）時，戰鬥紀錄不再補一個句號；
//   0gq⑧ 空手提示不說「這一步挑」（第 9、10 步共用同一句），改指明第 9 步；
//   0gr   營業時間給時間規則時，時段名後面括號寫鐘點；
//   0go   戰鬥中用恢復道具、生命本來就滿的：紀錄說出來。
// 跑法：npx vitest run tests/features/0go-ui-misc-a.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack, ItemStack } from '../../src'
import { characterFeature } from '../../src/features/character'
import { equip, equipBlock, gearFeature, gearOf } from '../../src/features/gear'
import { noWeaponCreationNote } from '../../src/features/gear/weaponHint'
import { withStop } from '../../src/features/abilities/format'
import { hoursText } from '../../src/features/world'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

const bp = (id: string, kind: string, more: Record<string, unknown>) => ({ id, kind, name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const PACK: ContentPack = {
  id: 'ui_misc_a',
  content: {
    skill: ['firearms', 'brawl'].map((id) => ({ id, name: id, attr: id === 'firearms' ? 'reflex' : 'body', desc: `${id}。` })),
    weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: ['concealable'], attr: 'reflex', skill: 'firearms' }],
    blueprint: [bp('bp_pistol', 'weapon', { name: '手槍框', class: 'pistol', carry: 'side', require: [{ type: 'barrel' }] })],
    part: [{ id: 'pt_barrel_1', name: 'pt_barrel_1', type: 'barrel', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: { damage: 1 }, weight: 1, size: 1, state: 'new' }],
  },
}
const made = (uid: string): ItemStack => ({ id: 'bp_pistol', qty: 1, data: { uid, parts: { barrel: 'pt_barrel_1' } } })
const setup = () => makeGame({ features: [characterFeature, gearFeature, TEST_COMBAT], content: [PACK], pc: { attrs: { reflex: 14 }, skills: { firearms: 2 } }, patch: { inventory: [made('g1'), made('g2')] } }).game

describe('0gq④ 夥伴手上的槍，主角帶不了', () => {
  it('夥伴帶著 g1：主角 equipBlock 說是誰帶著；另一把 g2 照常能帶；夥伴自己照常', () => {
    const g = setup()
    const pc = g.state.pc!
    g.state.actors.mate = { ...structuredClone(g.state.actors[pc]!), id: 'mate', name: '小麥', role: 'companion', ext: { gear: { carry: { side: 'g1' } } } } as never
    g.state.party.push('mate')
    expect(gearOf(g.state, 'mate').carry.side).toBe('g1')
    expect(equipBlock(g.k, g.state, pc, 'g1')).toBe('手槍框現在在小麥身上，要先請她卸下。')
    expect(() => equip(g.k, g.state, pc, 'g1')).toThrow('小麥身上')
    expect(equipBlock(g.k, g.state, pc, 'g2')).toBeNull()
    expect(equipBlock(g.k, g.state, 'mate', 'g1')).toBeNull()
  })
})

describe('0gq⑦ 技能名自己有標點', () => {
  it('withStop：沒標點補句號；已經是！？。的不補', () => {
    expect(withStop('掩護射擊')).toBe('掩護射擊。')
    expect(withStop('小心後面！')).toBe('小心後面！')
    expect(withStop('真的嗎？')).toBe('真的嗎？')
    expect(withStop('好。')).toBe('好。')
  })
})

describe('0gq⑧ 空手提示', () => {
  it('不說「這一步挑」，也不寫第幾步（人可能已經在那一步），指明「錢與裝備」（0ll-C）', () => {
    const k = { content: { hasKind: () => false, list: () => [], get: () => undefined } } as never
    const t = noWeaponCreationNote(k, 250)
    expect(t).not.toContain('這一步')
    expect(t).not.toContain('第 9 步')
    expect(t).toContain('錢與裝備')
    expect(t).toContain('每點 C$250')
  })
})

describe('0gr 營業時間寫鐘點', () => {
  it('不給時間規則是原本的字；給了在時段名後面括號寫鐘點（連續的合成一段，深夜跨午夜）', () => {
    expect(hoursText({ time: ['prime', 'late'] })).toBe('黃金時段～深夜')
    expect(hoursText({ time: ['prime', 'late'] }, { dawnHour: 3 })).toBe('黃金時段～深夜（19:00～03:00）')
    expect(hoursText({ time: ['morning', 'noon', 'afternoon'] }, { dawnHour: 3 })).toBe('上午～下午（07:00～19:00）')
    expect(hoursText({ time: ['morning', 'late'] }, { dawnHour: 3 })).toBe('上午、深夜（07:00～11:00、23:00～03:00）')
    expect(hoursText({ weekday: [5], time: ['prime', 'late'] }, { dawnHour: 3 })).toBe('週六的黃金時段～深夜（19:00～03:00）')
    expect(hoursText({}, { dawnHour: 3 })).toBe('全天')
  })
})
