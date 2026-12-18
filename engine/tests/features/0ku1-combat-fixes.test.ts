// 0ku-1：測試 session 第 40 輪回報的戰鬥錯誤。
//   第 3 項  換彈：快取格裡裝不進手上武器的特殊彈要列出來、灰掉、寫原因
//   第 6 項  鎖槍類狀態不上在沒有槍（全是近戰）的目標，也不寫「槍被鎖住」
//   第 7 項  骰面自然 1 的豁免一律失敗、是大失敗；不是自然 1 的平手算過（核心 computeDegree，不改）
//   第 8 項  學了主控、構裝槽沒有程式：現實戰鬥出一個灰掉的「快駭」，原因寫清楚；裝了程式就不再列
//   第 14 項 自然 1 的失手：有炸膛的武器寫「炸膛了」，沒有的不寫
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleStatusEntry, ContentPack, Kernel } from '../../src'
import { performAction, readyFeatures } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { hackFeature } from '../../src/features/hack'
import { testWeapon } from '../../src/testkit'
import statuses from '../../data/rules/battle_statuses.json'
import type { Arena } from '../helpers/battle'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, unknown>
const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const content = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const QH = new Map(content.quickhack!.map((e) => [e.id as string, e]))
const dice = (...v: number[]) => [...v, ...Array(150).fill(1)]
const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const ITEM = (id: string, name: string, more: Rec = {}) => ({ id, name, desc: `${name}。`, category: 'consumable', grade: 1, size: 1, legal: 'free', ...more })

const PACK: ContentPack = {
  id: 'ku1_combat',
  content: {
    skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '快駭的介面。' }],
    battle_status: statuses as BattleStatusEntry[],
    quickhack: [{ ...(QH.get('cs_blind')!), brand: undefined }] as never,
    item: [
      ITEM('am_fire', '燃燒彈', { category: 'ammo', ammo: { fits: ['rifle', 'shotgun'], fx: { type: 'thermal' } } }),
      ITEM('am_ap', '穿甲彈', { category: 'ammo', ammo: { fits: ['smg', 'rifle'], fx: { pierce: 2 } } }),
    ],
  },
}

const hacker = (slots: string[]) => one({
  tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
  ap: { now: 30, max: 30, regen: 3 }, pools: { ram: { now: 60, max: 60, regen: 2 } },
  ext: { deck: { grade: 1, firewall: 12, slots }, abilities: { equipped: [], tiers: { netrunner: 1 } } },
  weapon: 'smg', quick: [{ item: 'am_fire', qty: 1 }, { item: 'am_ap', qty: 1 }],
} as never)

function world(slots: string[], foes: unknown[] = [foe('minion', { ...quiet, weapons: [testWeapon('pistol', 5)] })]): Arena {
  return arena(duel([hacker(slots)], foes), [combatFeature, hackFeature, abilitiesFeature], (k: Kernel) => {
    k.content.loadPack(PACK)
    readyFeatures(k)
  })
}

describe('0ku-1 第 3 項：換彈選單列出裝不進的特殊彈', () => {
  it('衝鋒槍：穿甲彈可選、燃燒彈灰掉並說只能用在哪些武器', () => {
    const a = world(['cs_blind'])
    a.ally(1).weapons[a.ally(1).wield]!.mag!.now = 0
    const opts = a.k.battle.getAction('reload')!.picks!(a.run(), a.ally(1))[0]!.options
    expect(opts.map((o) => o.value)).toEqual(['am_ap', 'am_fire'])
    expect(opts[0]!.blocks).toEqual([])
    expect(opts[1]!.blocks.join('')).toMatch(/燃燒彈裝不進.*只能用在/)
  })
  it('硬選裝不進的那種彈：被擋、快取格不扣', () => {
    const a = world(['cs_blind'])
    const me = a.ally(1)
    me.weapons[me.wield]!.mag!.now = 0
    const def = a.k.battle.getAction('reload')!
    expect(() => performAction(a.run(), me, def, null, { action: 'reload', pick: { ammo: 'am_fire' } })).toThrow()
    expect(me.quick.find((q) => q.item === 'am_fire')!.qty).toBe(1)
  })
})

describe('0ku-1 第 6 項：鎖槍不上在沒有槍的目標', () => {
  const lock = (a: Arena) => a.run().effects([{ op: 'status', status: 'gun_locked' }], { user: a.ally(1), target: { unit: 'f1' }, source: { kind: 'item', id: 'it_x', name: '測試' }, pick: {}, n: {}, last: {} } as never)
  it('目標只有近戰武器（電擊爪）：沒有 gun_locked，紀錄說明沒有槍', () => {
    const a = world(['cs_blind'], [foe('minion', { ...quiet, weapons: [testWeapon('knife', 5)] })])
    const run = a.run()
    run.effects([{ op: 'status', status: 'gun_locked' }], { user: a.ally(1), target: { unit: 'f1' }, source: { kind: 'item', id: 'it_x', name: '測試' }, pick: {}, n: {}, last: {} } as never)
    expect(a.foe(1).statuses.map((s) => s.id)).not.toContain('gun_locked')
    const text = run.beats.map((b) => b.text).join('\n')
    expect(text).toMatch(/身上沒有槍/)
    expect(text).not.toMatch(/槍被鎖住/)
  })
  it('目標有槍：照常掛上', () => {
    const a = world(['cs_blind'])
    lock(a)
    const run = a.run()
    run.effects([{ op: 'status', status: 'gun_locked' }], { user: a.ally(1), target: { unit: 'f1' }, source: { kind: 'item', id: 'it_x', name: '測試' }, pick: {}, n: {}, last: {} } as never)
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('gun_locked')
  })
})

describe('0ku-1 第 8 項：有主控沒程式的現實戰鬥', () => {
  const noneDef = (a: Arena) => a.k.battle.getAction('hack.none')!
  it('構裝槽沒有程式：出一個灰掉的「快駭」，原因說要裝快駭程式；硬做被擋', () => {
    const a = world([])
    const def = noneDef(a)
    expect(def.has!(a.run(), a.ally(1))).toBe(true)
    expect(def.blocks!(a.run(), a.ally(1)).join('')).toMatch(/沒有裝快駭程式/)
    expect(() => performAction(a.run(), a.ally(1), def, null, { action: 'hack.none' })).toThrow()
  })
  it('裝了程式就不再列；沒有甲板或沒有 quickhack 標籤的人不列', () => {
    const a = world(['cs_blind'])
    expect(noneDef(a).has!(a.run(), a.ally(1))).toBe(false)
    const b = world([])
    b.ally(1).tags = b.ally(1).tags.filter((t) => t !== 'quickhack')
    expect(noneDef(b).has!(b.run(), b.ally(1))).toBe(false)
  })
})

describe('0ku-1 第 7 項：自然 1 的豁免', () => {
  const save = (d: number[], dc: number) => {
    const a = world(['cs_blind'])
    const run = a.run(d)
    return run.save(a.ally(1), 'resolve', 'composure', dc, '定力', [{ label: '加值', value: 15, source: 'test' }])
  }
  it('自然 1 加到剛好等於 DC 也是失敗、大失敗；自然 10 總和等於 DC 算過（平手過）', () => {
    const total1 = save(dice(1), 999).roll.total
    const bad = save(dice(1), total1)
    expect(bad.roll.total).toBe(bad.roll.dc)
    expect(bad.ok).toBe(false)
    expect(bad.roll.degree).toBe('fumble')
    const total10 = save(dice(10), 999).roll.total
    const tie = save(dice(10), total10)
    expect(tie.roll.total).toBe(tie.roll.dc)
    expect(tie.ok).toBe(true)
  })
})

describe('0ku-1 第 14 項：自然 1 的失手與炸膛', () => {
  const shoot = (traits: Rec | undefined) => {
    const a = arena(duel([one({ weapon: 'pistol', ap: { now: 9, max: 9, regen: 3 } })], [foe('minion', quiet as never)]), [combatFeature], (k) => { k.content.loadPack({ id: 'ku1_plain', content: { item: PACK.content.item! } }) })
    const w = a.ally(1).weapons[a.ally(1).wield]!
    if (traits) w.ext = { ...w.ext, fx: traits }
    const run = a.run(dice(1))
    performAction(run, a.ally(1), a.k.battle.getAction('shoot')!, { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' } })
    return run.beats.map((b) => b.text).join('\n')
  }
  it('自然 1：有炸膛的武器寫「炸膛了」；沒有的只寫失手', () => {
    expect(shoot({ on_use: { backfire: { dice: 1 } } })).toMatch(/炸膛了/)
    const plain = shoot(undefined)
    expect(plain).toMatch(/自然 1/)
    expect(plain).not.toMatch(/炸膛/)
  })
})
