// v0.1.7 平衡分析：內海的玩家與隊友（每一級一套合理的裝備；價錢與等級都照商店買得到的），直接放進狀態（不經手術與購物）。
import type { Game } from '@engine/src'
import { makeActor } from '@engine/src/testkit/factory'

const N = <T>(g: number, a: T[]): T => a[Math.min(a.length, g) - 1]!

export interface BuildOpts { abilities?: boolean; scripts?: boolean; slots?: (g: number) => string[]; sink?: number }

/** 主角：專心走內海的人（反應最高、同步與槍械優先）。 */
export function pcOf(g: number, o: BuildOpts = {}) {
  return makeActor({
    id: 'pc', name: '主角', role: 'pc', hp: 46,
    attrs: { body: 10, reflex: N(g, [16, 16, 17, 18, 19]), tech: 8, intellect: N(g, [13, 13, 14, 15, 16]), resolve: N(g, [14, 14, 15, 16, 17]), charm: N(g, [12, 12, 12, 13, 14]) },
    skills: { firearms: N(g, [3, 4, 5, 5, 6]), interface: N(g, [2, 3, 4, 5, 6]), sync: N(g, [2, 3, 3, 4, 5]), composure: N(g, [1, 2, 3, 3, 4]) } as never,
    sink: o.sink ?? 20,
    ext: { bridge: { sensitivity: 45, tolerance: 30, craving: 30, docility: 30 }, ...(o.abilities ? { abilities: abilitiesFor(g) } : {}) } as never,
  })
}

/** 隊友：BALANCE 2.2 節同級的主力（命中 +4／+6／+8／+10／+12），不靠技能。 */
export function mateOf(i: number, g: number, o: BuildOpts = {}) {
  return makeActor({
    id: `m${i}`, name: `隊友${i}`, role: 'companion', hp: 46,
    attrs: { body: 12, reflex: N(g, [15, 15, 16, 17, 19]), tech: 10, intellect: 12, resolve: N(g, [12, 12, 13, 14, 15]), charm: 12 },
    skills: { firearms: N(g, [2, 3, 4, 5, 6]), sync: N(g, [2, 3, 3, 4, 4]), composure: N(g, [1, 1, 2, 2, 3]) } as never,
    sink: o.sink ?? 20,
    ext: { bridge: { sensitivity: 45, tolerance: 30, craving: 30, docility: 30 } } as never,
  })
}

export function abilitiesFor(g: number) {
  const list = [
    ['sk_netrunner_master', 'sk_netrunner_bandwidth', 'sk_netrunner_break_ice', 'sk_netrunner_loop'],
    ['sk_netrunner_overheat', 'sk_netrunner_stare'],
    ['sk_netrunner_inject', 'sk_netrunner_thanks'],
    ['sk_netrunner_broadcast', 'sk_netrunner_multitask'],
    ['sk_netrunner_black_ice', 'sk_netrunner_backup'],
  ].slice(0, g).flat()
  return { xp: 0, learned: [...list], equipped: [...list], spent: { netrunner: [60, 200, 400, 600, 800][g - 1] } }
}

const DECK = ['cyb_starter_deck_100', 'cyb_deepwater_deck_goodnight', 'cyb_deepwater_deck_midnight', 'cyb_deepwater_deck_silent_night', 'cyb_deepwater_deck_silent_night']
const BRIDGE = ['cyb_hive_generic_100', 'cyb_hive_generic_200', 'cyb_orihime_standard_300', 'cyb_orihime_standard_400', 'cyb_orihime_standard_400']
/** 一般的構裝：近距離一把、遠距離一把、防護一件，槽有剩再加散熱。 */
export const SLOTS = (g: number): string[] => {
  const c = Math.min(4, g)
  return [['cs_support_hotline_1', 'cs_night_patrol_1', 'cs_heat_shroud_1'],
    ['cs_support_hotline_2', 'cs_night_patrol_2', 'cs_holy_shield_2', 'cs_heat_shroud_2'],
    ['cs_support_hotline_3', 'cs_night_patrol_3', 'cs_holy_shield_3', 'cs_heat_shroud_3', 'cs_barrage_3'],
    ['cs_support_hotline_4', 'cs_night_patrol_4', 'cs_holy_shield_4', 'cs_heat_shroud_3', 'cs_barrage_4', 'cs_static_4']][c - 1]!
}

/** 把隊伍放進一局：主角加 mates 個隊友。 */
export function party(game: Game, g: number, mates: number, o: BuildOpts = {}): void {
  const s = game.state as any
  const people = [pcOf(g, o), ...Array.from({ length: mates }, (_, i) => mateOf(i + 1, g, o))]
  const slots = (o.slots ?? SLOTS)(g)
  const script = `it_script_cooldown_patch_${Math.min(4, g)}`
  s.actors = {}
  s.inventory = []
  for (const a of people) {
    a.ext.cyber = { pieces: [
      { uid: `${a.id}_d`, bp: DECK[g - 1], slot: 'brain', parts: {}, sink: 0, at: 0 },
      { uid: `${a.id}_b`, bp: BRIDGE[g - 1], slot: 'bridge', parts: {}, sink: 0, at: 0 },
    ] } as never
    a.ext.deck = { slots: [...slots], scripts: o.scripts === false ? [] : [{ item: script, qty: 2 }] } as never
    s.actors[a.id] = a
  }
  for (const id of new Set(slots)) s.inventory.push({ id, qty: people.length })
  if (o.scripts !== false) s.inventory.push({ id: script, qty: 2 * people.length })
  s.pc = 'pc'
  s.party = people.map((p) => p.id)
}
