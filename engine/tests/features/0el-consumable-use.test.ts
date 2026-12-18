// 0el：正式包的戰鬥消耗品、腳本、束帶、醫療包、特殊彈（匯入器 tools/import/consumables.py 的對照表）。
// 規格：ITEMS 5.1、5.2、6 節；COMBAT_SYSTEM 第 7 節；dev/work/盤點-道具效果落差.md 第 1～4、14 項；dev/work/0el-consumable-use.md。
// 內容用正式包 engine/packs/base/pack.json 的 item（疊在規則包上），行動由全部的功能裝；固定骰面、AI 關閉。
// 不變式（待編號）：正式包裡每一件有 use 的消耗品，在戰鬥裡看得到「用」，用了效果照資料寫的發生。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleTarget, BattleUnit, ItemEntry, Kernel } from '../../src'
import { performAction, readyFeatures } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { fxOf } from '../../src/features/combat/fx'
import { laceUnit, netAvatar, testWeapon } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { arena, duel, foe, netDuel, one } from '../helpers/battle'

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ITEMS = FORMAL.content.item as unknown as ItemEntry[]
const BY_ID = new Map(ITEMS.map((i) => [i.id, i]))
const dice = (...v: number[]) => [...v, ...Array(120).fill(1)]
const AP = { now: 99, max: 99, regen: 3 }

/** 規則包加正式包的物品（整包：規則表指到包裡的勢力、敵人）。 */
function load(k: Kernel): void {
  k.content.loadPack({ id: 'rules', content: RULES_PACK.content } as never)
  k.content.loadPack({ id: 'formal_items', content: FORMAL.content } as never)
  readyFeatures(k)
}
const meat = (allies: unknown[], foes: unknown[], cover?: { ally: number[]; foe: number[] }): Arena => arena(duel(allies, foes, cover), allFeatures(), load)
const net = (allies: unknown[], foes: unknown[]): Arena => arena(netDuel(allies, foes), allFeatures(), load)
const act = (a: Arena, u: BattleUnit, id: string, target?: BattleTarget, pick?: Record<string, unknown>, d: number[] = dice()) => {
  const run = a.run(d)
  const def = a.k.battle.getAction(id)!
  performAction(run, u, def, target ?? null, { action: id, ...(target ? { target } : {}), ...(pick ? { pick } : {}) })
  return run
}
const quick = (...items: Array<[string, number?]>) => items.map(([item, qty]) => ({ item, qty: qty ?? 1 }))
const cell = (slot: number, side: 'ally' | 'foe' = 'foe'): BattleTarget => ({ side, slot })
const pickItems = (a: Arena, u: BattleUnit, action: string) => (a.k.battle.getAction(action)!.picks!(a.run(), u).find((p) => p.key === 'item')?.options ?? []).map((o) => o.value)

const BATTLE_CONSUMABLES = ITEMS.filter((i) => i.use && i.category === 'consumable')

describe('正式包：每一件有 use 的消耗品，戰鬥裡看得到「用」', () => {
  // 0km-FU3 讓誤報（假警報）有了 use（net.delay_reinforce），所以 68 → 70，沒有 use 的只剩迴圈攝影機。
  it('72 件戰鬥消耗品裡，70 件有 use（迴圈攝影機 2 件寫不出）；30 件腳本都有 script 標籤', () => {
    expect(BATTLE_CONSUMABLES.length).toBe(70)
    const scripts = ITEMS.filter((i) => i.id.startsWith('it_script_'))
    expect(scripts.length).toBe(30)
    for (const s of scripts) expect(s.tags, s.id).toContain('script')
    expect(scripts.filter((s) => !s.use).map((s) => s.id).sort()).toEqual(['it_script_loop_camera_1', 'it_script_loop_camera_2'])
  })

  it('載入檢查（checkItems）過：每一筆 use 的效果、ammo 都是引擎認得的格式', () => {
    const a = meat([one({ weapon: 'pistol' })], [foe()])
    expect(a.k.content.get('item', 'it_frag_grenade_2')).toBeTruthy()
  })

  for (const item of BATTLE_CONSUMABLES) {
    // 0km-FU2-net：十件腳本寫成只寫分層的 use: { meat, net }（modes 由層決定）。它們的現實那一半要有 quickhack 標籤的單位才用得了（0km-W14 的測試驗），這裡只走內海那一半
    const use = item.use as { modes?: string[]; meat?: unknown; net?: { effects: unknown[] } }
    const layered = use.modes === undefined && (use.meat !== undefined || use.net !== undefined) && !('ap' in use)
    const modes = use.modes ?? (layered ? (['net'] as string[]) : ['meat'])
    it(`${item.id}（${item.name}）：${modes.join('、')} 戰場的行動列出它`, () => {
      if (modes.includes('meat')) {
        const a = meat([one({ weapon: 'pistol', ap: AP, quick: quick([item.id]) }), one({ weapon: 'smg' }, 2)], [foe(), foe()])
        const u = a.ally(1)
        expect(pickItems(a, u, 'item')).toContain(item.id)
        const def = a.k.battle.getAction('item')!
        expect(def.blocks?.(a.run(), u) ?? []).toEqual([])
        // 至少有一個沒灰掉的目標可以用
        const opts = def.targets!(a.run(), u).filter((t) => t.blocks.length === 0)
        expect(opts.length, item.id).toBeGreaterThan(0)
      } else {
        const a = net([netAvatar(0, 1, { ap: AP, quick: quick([item.id]) })], [laceUnit(), laceUnit()])
        const u = a.ally(1)
        expect(pickItems(a, u, 'net_script')).toContain(item.id)
        const def = a.k.battle.getAction('net_script')!
        expect(def.blocks?.(a.run(), u) ?? []).toEqual([])
        // 追蹤度的腳本在沒有追蹤度的場地灰掉（這裡的場地沒有）；其餘至少一個目標可用
        if (!(layered ? use.net! : (item.use as { effects: unknown[] })).effects.some((e) => (e as { op: string }).op === 'net.trace')) {
          const opts = def.targets!(a.run(), u).filter((t) => t.blocks.length === 0)
          expect(opts.length, item.id).toBeGreaterThan(0)
        }
      }
    })
  }
})

describe('醫療：急救凝膠、冷卻劑、止血針、醒腦針', () => {
  it('0go：生命本來就滿的時候用急救凝膠：紀錄說「生命已經是滿的」，道具照樣用掉；有受傷時照寫「生命 +N」', () => {
    const a = meat([one({ weapon: 'pistol', ap: AP, quick: quick(['it_medgel_2', 2]) })], [foe()])
    const me = a.ally(1)
    const full = act(a, me, 'item', { unit: me.id }, { item: 'it_medgel_2' })
    expect(full.beats.map((b) => b.text).some((t) => t.includes('生命已經是滿的，沒有回復'))).toBe(true)
    expect(me.quick[0]!.qty).toBe(1)
    me.hp!.now = me.hp!.max - 3
    const hurt = act(a, me, 'item', { unit: me.id }, { item: 'it_medgel_2' })
    expect(hurt.beats.map((b) => b.text).some((t) => t.includes('生命 +3'))).toBe(true)
    expect(hurt.beats.map((b) => b.text).some((t) => t.includes('已經是滿的'))).toBe(false)
  })

  it('急救凝膠 II：回 12 點、解除流血；對相鄰隊友用花 2 點，自己用 1 點；用掉一件', () => {
    const a = meat([one({ weapon: 'pistol', ap: AP, quick: quick(['it_medgel_2', 2]) }), one({ weapon: 'smg' }, 2)], [foe()])
    const me = a.ally(1)
    me.hp!.now = 10
    a.run().applyStatus(me, 'bleeding', {})
    expect(me.statuses.map((s) => s.id)).toContain('bleeding')
    const before = me.ap.now
    act(a, me, 'item', { unit: me.id }, { item: 'it_medgel_2' })
    expect(me.hp!.now).toBe(22)
    expect(me.statuses.map((s) => s.id)).not.toContain('bleeding')
    expect(before - me.ap.now).toBe(1)
    expect(me.quick[0]!.qty).toBe(1)
    const mate = a.ally(2)
    mate.hp!.now = 5
    const b2 = me.ap.now
    act(a, me, 'item', { unit: mate.id }, { item: 'it_medgel_2' })
    expect(mate.hp!.now).toBe(17)
    expect(b2 - me.ap.now).toBe(2)
  })

  it('冷卻劑 IV：消兩層餘韻、排 12 點感載；吃一劑（成癮 2）', () => {
    const a = meat([one({ weapon: 'pistol', ap: AP, quick: quick(['it_coolant_4']), layers: 2, load: { now: 20, max: 40 } })], [foe()])
    const me = a.ally(1)
    act(a, me, 'item', { unit: me.id }, { item: 'it_coolant_4' })
    expect(me.layers).toBe(0)
    expect(me.load!.now).toBe(8)
  })

  it('止血針、醒腦針：各解除流血、暈眩', () => {
    const a = meat([one({ weapon: 'pistol', ap: AP, quick: quick(['it_stop_bleed'], ['it_wake_up']) })], [foe()])
    const me = a.ally(1)
    const r = a.run()
    r.applyStatus(me, 'bleeding', {})
    r.applyStatus(me, 'dazed', {})
    act(a, me, 'item', { unit: me.id }, { item: 'it_stop_bleed' })
    expect(me.statuses.map((s) => s.id)).toEqual(['dazed'])
    act(a, me, 'item', { unit: me.id }, { item: 'it_wake_up' })
    expect(me.statuses).toEqual([])
  })

  it('醫療的物品都帶 medical 標籤（醫療道具的技能加成認它）', () => {
    for (const id of ['it_medgel_1', 'it_coolant_3', 'it_stop_bleed', 'it_wake_up']) expect(BY_ID.get(id)!.tags, id).toContain('medical')
  })
})

describe('投擲物、煙霧、立牌、紙鶴（現實）', () => {
  const thrower = (...items: Array<[string, number?]>) => one({ weapon: 'pistol', ap: AP, quick: quick(...items) })
  const hpOf = (u: BattleUnit) => u.hp!.now

  it('破片手榴彈 IV：打目標那一格與玩家選的相鄰一格，兩個人都受傷；花 2 點行動點', () => {
    const a = meat([thrower(['it_frag_grenade_4'])], [foe(), foe(), foe()])
    const hp = [hpOf(a.foe(1)), hpOf(a.foe(2)), hpOf(a.foe(3))]
    const ap = a.ally(1).ap.now
    act(a, a.ally(1), 'item', cell(1), { item: 'it_frag_grenade_4', also: 2 }, dice(15, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4))
    expect(hpOf(a.foe(1))).toBeLessThan(hp[0]!)
    expect(hpOf(a.foe(2))).toBeLessThan(hp[1]!)
    expect(hpOf(a.foe(3))).toBe(hp[2])
    expect(ap - a.ally(1).ap.now).toBe(2)
    expect(a.ally(1).quick).toEqual([])
  })

  it('祝融燃燒彈：命中的人燃燒（熱能類型自己帶）', () => {
    const a = meat([thrower(['it_incendiary_zhurong_1'])], [foe(), foe()])
    act(a, a.ally(1), 'item', cell(1), { item: 'it_incendiary_zhurong_1', also: 2 }, dice(15, 4, 4, 4, 4))
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('burning')
  })

  it('電磁手雷：命中後目標的義體失效', () => {
    const a = meat([thrower(['it_em_grenade_eg1_1'])], [foe('minion', { implants: [{ kind: 'arm', name: '義肢' }] }), foe()])
    act(a, a.ally(1), 'item', cell(1), { item: 'it_em_grenade_eg1_1', also: 2 }, dice(15, 4, 4, 4, 4))
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('off_generic')
  })

  it('蜜桃霧（神經）：對有橋的敵人造成感載、不傷生命', () => {
    const a = meat([thrower(['it_pheromone_smoke_peach_3'])], [foe(), foe()])
    const hp = hpOf(a.foe(1))
    act(a, a.ally(1), 'item', cell(1), { item: 'it_pheromone_smoke_peach_3', also: 2 }, dice(15, 4, 4, 4, 4, 4, 4, 4, 4))
    expect(a.foe(1).load!.now).toBeGreaterThan(0)
    expect(hpOf(a.foe(1))).toBe(hp)
  })

  it('聖餐霧（快感）：感載並沉溺 +1', () => {
    const a = meat([thrower(['it_pleasure_smoke_communion_1'])], [foe(), foe()])
    act(a, a.ally(1), 'item', cell(1), { item: 'it_pleasure_smoke_communion_1', also: 2 }, dice(15, 4, 4, 4, 4, 4))
    expect(a.foe(1).load!.now).toBeGreaterThan(0)
    expect(a.foe(1).sink).toBe(1)
  })

  it('閃光彈 I：定力檢定沒過的人下一回合少 1 點行動點；III 沒過的人暈眩', () => {
    const a = meat([thrower(['it_flashbang_1'])], [foe(), foe()])
    // 擲定力：1 號敵人 d20 = 1（失敗）、2 號 d20 = 20（成功）
    act(a, a.ally(1), 'item', cell(1), { item: 'it_flashbang_1', also: 2 }, dice(1, 20))
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('ap_minus_1')
    expect(a.foe(2).statuses.map((s) => s.id)).not.toContain('ap_minus_1')
    const b = meat([thrower(['it_flashbang_3'])], [foe(), foe()])
    act(b, b.ally(1), 'item', cell(1), { item: 'it_flashbang_3', also: 2 }, dice(1, 1))
    expect(b.foe(1).statuses.map((s) => s.id)).toContain('dazed')
  })

  it('一綑炸藥：打兩格、那兩格的遮蔽各降一級', () => {
    const a = meat([thrower(['it_dynamite_bundle'])], [foe(), foe(), foe()], { ally: [0, 0, 0, 0], foe: [2, 2, 1, 0] })
    act(a, a.ally(1), 'item', cell(1), { item: 'it_dynamite_bundle', also: 2 }, dice(20, 3, 3, 3, 3, 3, 3))
    expect(a.battle.cover.foe.map((c) => c.level)).toEqual([1, 1, 1, 0])
  })

  it('煙霧彈 I、III：一格、兩格變成打不破的半掩體', () => {
    const a = meat([thrower(['it_smoke_1'], ['it_smoke_3'])], [foe()])
    act(a, a.ally(1), 'item', cell(2, 'ally'), { item: 'it_smoke_1' })
    expect(a.battle.cover.ally.map((c) => !!c.soft)).toEqual([false, true, false, false])
    act(a, a.ally(1), 'item', cell(3, 'ally'), { item: 'it_smoke_3', also: 4 })
    expect(a.battle.cover.ally.map((c) => !!c.soft)).toEqual([false, true, true, true])
  })

  it('等身立牌：放在我方一格，下一次瞄準那一格的攻擊打在立牌上', () => {
    const a = meat([thrower(['it_lifesize_standee']), one({ weapon: 'smg' }, 2)], [foe()])
    act(a, a.ally(1), 'item', cell(2, 'ally'), { item: 'it_lifesize_standee' })
    expect(a.battle.overlays.some((o) => o.kind === 'decoy' && o.slot === 2)).toBe(true)
  })

  it('紙鶴 I、II：標記一個敵人；II 另外讓自己不受黑暗影響', () => {
    const a = meat([thrower(['it_scout_drone_paper_crane_1'], ['it_scout_drone_paper_crane_2'])], [foe(), foe()])
    const me = a.ally(1)
    act(a, me, 'item', { unit: a.foe(1).id }, { item: 'it_scout_drone_paper_crane_1' })
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('marked')
    act(a, me, 'item', { unit: a.foe(2).id }, { item: 'it_scout_drone_paper_crane_2' })
    expect(a.foe(2).statuses.map((s) => s.id)).toContain('marked')
    expect(me.statuses.map((s) => s.id)).toContain('see_dark')
  })
})

describe('內海：腳本與雜訊包（net_script）', () => {
  const avatar = (...items: Array<[string, number?]>) => netAvatar(0, 1, { ap: AP, quick: quick(...items) })
  const foeAt = (a: Arena, n = 1) => ({ unit: a.foe(n).id })

  it('回填包 III：RAM 回 4 點，不超過上限', () => {
    const a = net([avatar(['it_script_backfill_3'])], [laceUnit()])
    const me = a.ally(1)
    me.pools.ram = { now: 1, max: 5, regen: 2 }
    act(a, me, 'net_script', { unit: me.id }, { item: 'it_script_backfill_3' })
    expect(me.pools.ram!.now).toBe(5)
    expect(me.quick).toEqual([])
  })

  it('退熱貼 II：排掉自己 12 點感載', () => {
    const a = net([avatar(['it_script_cooldown_patch_2'])], [laceUnit()])
    const me = a.ally(1)
    me.load!.now = 20
    act(a, me, 'net_script', { unit: me.id }, { item: 'it_script_cooldown_patch_2' })
    expect(me.load!.now).toBe(8)
  })

  it('本子橡皮擦 II：追蹤度 −15；雜訊包：追蹤度 −10', () => {
    const a = net([avatar(['it_script_eraser_2'], ['it_noise_pack'])], [laceUnit()])
    a.battle.field.trace = 40
    const me = a.ally(1)
    act(a, me, 'net_script', { unit: me.id }, { item: 'it_script_eraser_2' })
    expect(a.battle.field.trace).toBe(25)
    act(a, me, 'net_script', { unit: me.id }, { item: 'it_noise_pack' })
    expect(a.battle.field.trace).toBe(15)
  })

  it('干擾彈 III：檢定過了，敵人的武器構裝停用兩回合；沒過沒有效果、腳本照樣用掉', () => {
    const a = net([avatar(['it_script_jammer_3', 2])], [laceUnit()])
    act(a, a.ally(1), 'net_script', foeAt(a), { item: 'it_script_jammer_3' }, dice(20))
    const st = a.foe(1).statuses.find((s) => s.id === 'jam_weapon')
    expect(st).toBeTruthy()
    expect((st!.until as { turns?: number }).turns).toBe(2)
    const b = net([avatar(['it_script_jammer_3'])], [laceUnit()])
    act(b, b.ally(1), 'net_script', foeAt(b), { item: 'it_script_jammer_3' }, dice(1))
    expect(b.foe(1).statuses.map((s) => s.id)).not.toContain('jam_weapon')
    expect(b.ally(1).quick).toEqual([])
  })

  it('斷藥 II：敵人帶斷藥兩回合，這段時間排不掉感載', () => {
    const a = net([avatar(['it_script_cut_dose_2'])], [laceUnit()])
    act(a, a.ally(1), 'net_script', foeAt(a), { item: 'it_script_cut_dose_2' }, dice(20))
    expect((a.foe(1).statuses.find((s) => s.id === 'pump_jam')?.until as { turns?: number } | undefined)?.turns).toBe(2)
  })

  it('現形：解除敵人的光學迷彩', () => {
    const a = net([avatar(['it_script_reveal_1'])], [laceUnit()])
    a.run().applyStatus(a.foe(1), 'cloaked', {})
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('cloaked')
    act(a, a.ally(1), 'net_script', foeAt(a), { item: 'it_script_reveal_1' }, dice(20))
    expect(a.foe(1).statuses.map((s) => s.id)).not.toContain('cloaked')
  })

  it('共振：敵人受 1d6 感載', () => {
    const a = net([avatar(['it_script_resonance_1'])], [laceUnit()])
    act(a, a.ally(1), 'net_script', foeAt(a), { item: 'it_script_resonance_1' }, dice(20, 4))
    expect(a.foe(1).load!.now).toBeGreaterThan(0)
  })

  it('開明：破解成功，全隊脫身（fled）；失敗不脫身', () => {
    const a = net([avatar(['it_script_enlighten_4'])], [laceUnit()])
    a.battle.field.trace = 0
    act(a, a.ally(1), 'net_script', { unit: a.ally(1).id }, { item: 'it_script_enlighten_4' }, dice(20))
    expect(a.battle.result?.outcome).toBe('fled')
    const b = net([avatar(['it_script_enlighten_1'])], [laceUnit()])
    b.battle.field.trace = 0
    act(b, b.ally(1), 'net_script', { unit: b.ally(1).id }, { item: 'it_script_enlighten_1' }, dice(1))
    expect(b.battle.result).toBeFalsy()
  })
})

describe('制伏：束帶與鎖橋器的 restraint 標籤', () => {
  const setup = (item: string) => {
    const a = meat([one({ weapon: 'pistol', ap: AP, quick: quick([item]) })], [foe()])
    const t = a.foe(1)
    a.run().applyStatus(t, 'lose_turn', { force: true })
    return a
  }
  it('束帶：制伏成功，敵人退出戰鬥、用掉一條', () => {
    const a = setup('it_zip_tie')
    const me = a.ally(1)
    expect(a.k.battle.getAction('subdue')!.blocks!(a.run(), me)).toEqual([])
    act(a, me, 'subdue', { unit: a.foe(1).id }, undefined, dice(20))
    expect(a.foe(1).out).toBe('subdued')
    expect(me.quick).toEqual([])
  })
  it('鎖橋器：制伏成功，不會用掉', () => {
    const a = setup('it_bridge_lock')
    const me = a.ally(1)
    act(a, me, 'subdue', { unit: a.foe(1).id }, undefined, dice(20))
    expect(a.foe(1).out).toBe('subdued')
    expect(me.quick).toEqual(quick(['it_bridge_lock']))
  })
  it('快取格沒有束帶：灰掉', () => {
    const a = meat([one({ weapon: 'pistol', quick: [] })], [foe()])
    expect(a.k.battle.getAction('subdue')!.blocks!(a.run(), a.ally(1)).join('')).toMatch(/沒有束帶或鎖橋器/)
  })
})

describe('醫療包的標籤', () => {
  it('tool_medkit_1～3 帶 medkit，就是規則表 aid.kit_tag 要的那個字', () => {
    for (const g of [1, 2, 3]) expect(BY_ID.get(`tool_medkit_${g}`)!.tags).toContain('medkit')
    const kit = (arena(duel([one()], [foe()]), allFeatures(), load).k.content.get('medical_rule', 'default') as { aid?: { kit_tag?: string } } | undefined)?.aid?.kit_tag ?? 'medkit'
    expect(kit).toBe('medkit')
  })
})

describe('特殊彈：ammo 裝得進彈匣、fx 照寫', () => {
  const ALL = ['ammo_ap_round', 'ammo_hollow_point', 'ammo_neural_round', 'ammo_em_round', 'ammo_incendiary_round', 'ammo_honey_round']
  const gun = (klass: string, ammo: string) => one({ weapons: [{ ...testWeapon(klass === 'shotgun' ? 'shotgun' : 'pistol', 6), class: klass }], wield: 0, ap: AP, quick: quick([ammo]) })

  it('六種都有 ammo.fits 與 fx', () => {
    for (const id of ALL) {
      const e = BY_ID.get(id) as unknown as { ammo?: { fits: string[]; fx: object } }
      expect(e.ammo?.fits.length, id).toBeGreaterThan(0)
      expect(e.ammo?.fx, id).toBeTruthy()
    }
  })

  const CLASS_OF: Record<string, string> = { ammo_ap_round: 'rifle', ammo_hollow_point: 'pistol', ammo_neural_round: 'pistol', ammo_em_round: 'pistol', ammo_incendiary_round: 'rifle', ammo_honey_round: 'pistol' }
  for (const id of ALL) {
    it(`${id}：換彈行動列出它、裝上之後彈匣滿、武器的 ammo 是它`, () => {
      const a = meat([gun(CLASS_OF[id]!, id)], [foe()])
      const me = a.ally(1)
      me.weapons[0]!.mag = { now: 0, max: 2 }
      const opts = a.k.battle.getAction('reload')!.picks!(a.run(), me).find((p) => p.key === 'ammo')!.options
      expect(opts.map((o) => o.value)).toEqual([id])
      act(a, me, 'reload', undefined, { ammo: id })
      expect(me.weapons[0]!.ammo).toBe(id)
      expect(me.weapons[0]!.mag!.now).toBe(2)
      expect(me.quick).toEqual([])
      expect(fxOf(a.k, me.weapons[0]!)).toBeTruthy()
    })
  }

  it('穿甲彈的 fx 是穿甲 +2；感官彈只裝不進感官彈槍、蜜彈裝得進', () => {
    const a = meat([gun('rifle', 'ammo_ap_round')], [foe()])
    const w = a.ally(1).weapons[0]!
    w.ammo = 'ammo_ap_round'
    expect(fxOf(a.k, w)).toMatchObject({ pierce: 2 })
    const fits = (id: string) => (BY_ID.get(id) as unknown as { ammo: { fits: string[] } }).ammo.fits
    expect(fits('ammo_neural_round')).not.toContain('neural_gun')
    expect(fits('ammo_honey_round')).toContain('neural_gun')
  })

  it('燃燒彈：打中之後目標燃燒（熱能類型自己帶）；感官彈：改成神經傷害，打在感載上', () => {
    const a = meat([gun('rifle', 'ammo_incendiary_round')], [foe()])
    const me = a.ally(1)
    me.weapons[0]!.mag = { now: 0, max: 3 }
    act(a, me, 'reload', undefined, { ammo: 'ammo_incendiary_round' })
    a.run(dice(15, 4, 4, 4, 4, 4, 4)).attack(me, a.foe(1))
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('burning')
    const b = meat([gun('pistol', 'ammo_neural_round')], [foe()])
    const m2 = b.ally(1)
    m2.weapons[0]!.mag = { now: 0, max: 2 }
    act(b, m2, 'reload', undefined, { ammo: 'ammo_neural_round' })
    const hp = b.foe(1).hp!.now
    b.run(dice(15, 4, 4, 4, 4, 4, 4)).attack(m2, b.foe(1))
    expect(b.foe(1).hp!.now).toBe(hp)
    expect(b.foe(1).load!.now).toBeGreaterThan(0)
  })
})
