// 機師：編隊的現實欄，合成一份（M7-drone-tree；SKILL_TREES 機師一節）。
// 以前分在兩個測試裡：M1b-skill-pilot 的 PILOT（無人機那一半，機甲的部分標「要 M6」）與 M6-mech-skills 的 SKILLS（機甲那一半，無人機的部分標「要 summons」）。
// 這裡一筆技能一份：沒有機甲時是無人機的版本，機甲狀態下用 alter（when.hull）改成機甲的版本，兩半在同一場戰鬥都對。
// 內海欄（構裝體）在 pilot.ts（net 欄）；id 照 sk_pilot_<英文名>。共 27 筆（招牌加 26 個技能）。
// 內容一律是測試自帶的假資料，不讀 engine/data（cpp-data 照這份改寫）。

type Rec = Record<string, unknown>

export const PILOT_PATH = {
  id: 'pilot', name: '機師', tree: '機師：編隊', category: 'meat', signature: 'sk_pilot_formation', domains: { meat: 'strong', net: 'weak', opinion: 'none' },
  resonance: [
    { tier: 1, cells: 1, text: '你的無人機耐久 +5。', effect: { mods: [{ kind: 'overlay_hp', value: 5 }] } },
    { tier: 2, cells: 1, text: '你的無人機護甲 +1。', effect: { mods: [{ kind: 'overlay_armor', value: 1 }] } },
    { tier: 3, cells: 1, text: '你的機甲的機體耐久 +5。', effect: { stats: [{ stat: 'mech_hull_bonus', amount: 5 }] } },
    { tier: 4, cells: 1, text: '你指揮無人機時，命中 +1。', effect: { mods: [{ kind: 'hit', value: 1, tags: ['drone'] }] } },
    { tier: 5, cells: 1, text: '你的無人機迴避 +1。', effect: { mods: [{ kind: 'overlay_evade', value: 1 }] } },
  ],
}

/** 技能的七個欄位之外都一樣：機師樹、現實型、前置照給。 */
const sk = (id: string, name: string, tier: number, layer: 'signature' | 'front' | 'back', kind: string, cap: number, more: Rec = {}): Rec => ({
  id, name, path: 'pilot', category: 'meat', tier, layer, kind, cap, xp: tier * 20, cells: 1, after: layer === 'signature' ? undefined : 'sk_pilot_formation', text: `${name}。`, net: null, opinion: null, meat: null, ...more,
})
const ID = (name: string) => `sk_pilot_${name}`
/** 這一筆技能自己改自己的 meat（機甲版）：條件是 when.hull。 */
const selfAlter = (name: string, set: Rec, when: Rec = { hull: true }): Rec[] => [{ ability: ID(name), set, when }]

/** pilot() 預設帶的五台，pick.drone 是它在這個順序裡的索引。 */
const GOOD_KID_DO = [{ op: 'drone.deploy', drone: 'drone' }, { op: 'drone.act', which: 'target', at: 'pick:at', hit: 1 }]
const DRONE_PICK = { key: 'drone', label: '放出哪一台', kind: 'drone', required: true } as const
const AT = { key: 'at', label: '打誰', kind: 'foe', required: false } as const
const AT_REQUIRED = { key: 'at', label: '打誰', kind: 'foe', required: true } as const

export const PILOT_MEAT: Rec[] = [
  // ---- 1 階 ----
  sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { tags: ['drone_link'], mods: [{ kind: 'hit', value: 'half_tier_up', tags: ['drone'] }] } }),
  sk('sk_pilot_good_kid', '出擊', 1, 'front', 'active', 1, {
    use: { ap: 1, per_fight: 1 },
    meat: { target: 'ally_slot', picks: [AT, DRONE_PICK], do: GOOD_KID_DO },
  }),
  sk('sk_pilot_cover_flight', '掩護飛行', 1, 'front', 'reaction', 1, { use: { ap: 1, per_turn: 1 }, meat: { trigger: { on: 'attacked', who: 'with_own_overlay' }, react: { hit: -2 } } }),
  sk('sk_pilot_multitask', '多工連結', 1, 'front', 'passive', 2, { meat: { mods: [{ kind: 'overlay_cap', value: 1, tags: ['support'] }] } }),
  sk('sk_pilot_one_more', '再來一輪', 1, 'back', 'active', 1, {
    use: { ap: 2 },
    meat: { target: 'own_overlay', picks: [AT], do: [{ op: 'drone.act', which: 'target', at: 'pick:at' }, { op: 'drone.act', which: 'target', at: 'pick:at', hit: 1, ignore_used: true }] },
  }),
  sk('sk_pilot_accompany', '派駐', 1, 'back', 'active', 1, {
    use: { ap: 1 },
    meat: {
      target: 'own_overlay', picks: [{ key: 'to', label: '移到哪一格', kind: 'ally_slot', required: true }],
      do: [{ op: 'drone.move', to: 'to', any: true }, { op: 'buff', who: 'slot', id: 'accompany', name: '派駐', turns: 1, until: 'source_turn_start', mods: [{ kind: 'evade', value: 1 }] }],
    },
  }),
  // ---- 2 階 ----
  // 沒有機甲：機師射一次，同一格的無人機一起射同一個目標；機甲狀態下：機甲的兩件武器各擲各的命中、兩下都 −1，無人機不射
  sk(ID('dual_fire'), '雙聯火控', 2, 'front', 'active', 1, {
    use: { ap: 2 },
    meat: {
      target: 'enemy', attack: {}, do: [{ op: 'drone.act', which: 'same_slot', at: 'target' }],
      alter: selfAlter('dual_fire', { attack: { each_weapon: true, hit: -1 }, do: [] }),
    },
  }),
  sk('sk_pilot_escort', '護航編隊', 2, 'front', 'stance', 1, { use: { ap: 1 }, meat: { do_on: [{ op: 'drone.escort', evade: 1, max: 2 }], do_off: [{ op: 'drone.escort', off: true }] } }),
  // 無人機被擊落感載 +2（overlay_backlash −3）；機甲的回灌 20% → 15%（衍生數值 mech_backlash_pct −5）
  sk(ID('feedback_buffer'), '回灌緩衝', 2, 'front', 'passive', 3, { meat: { mods: [{ kind: 'overlay_backlash', value: -3 }] }, stats: [{ stat: 'mech_backlash_pct', amount: -5 }] }),
  sk('sk_pilot_quick_repair', '就地維修', 2, 'back', 'active', 1, {
    use: { ap: 1 },
    meat: { target: 'own_overlay', picks: [{ key: 'to', label: '順便移到哪一格', kind: 'ally_slot', required: false }], do: [{ op: 'drone.repair', amount: 10 }, { op: 'drone.move', to: 'to' }] },
  }),
  // 沒有機甲：一台無人機撞上去；機甲狀態下：第 1 格、機甲的近戰武器、命中推一格、遮蔽的傷害加倍（不用選撞誰）
  sk(ID('ram_in'), '撞過去！', 2, 'back', 'active', 1, {
    use: { ap: 2 },
    meat: {
      target: 'own_overlay', picks: [{ key: 'at', label: '撞誰', kind: 'foe', required: true }], do: [{ op: 'drone.ram', who: 'pick:at', dice: '3d6', type: 'physical' }],
      alter: selfAlter('ram_in', {
        target: 'enemy', picks: [], do: [{ op: 'shift', dir: 'push', n: 1, if: 'hit' }], attack: { any_weapon: 'melee', cover_double: true }, range: [1, 1], when: { hull: true, slot: 1 },
      }),
    },
  }),
  // ---- 3 階 ----
  // 命中 +1 不帶標籤（無人機的射擊是機師打的，帶 drone 標籤，照樣吃到）；機甲狀態下近戰傷害多一顆骰
  sk(ID('assault'), '突擊姿態', 3, 'front', 'stance', 2, { use: { ap: 1 }, meat: { mods: [{ kind: 'hit', value: 1 }, { kind: 'evade', value: -1 }, { kind: 'dice', value: 1, when: { hull: true, wield: 'melee' } }] } }),
  // 機甲時護甲上限 8；後面那一格的遮蔽高一級；不能自己換位寫成狀態
  sk(ID('bastion'), '堡壘姿態', 3, 'front', 'stance', 2, {
    use: { ap: 1 },
    meat: { mods: [{ kind: 'armor', value: 1, when: { hull: false } }, { kind: 'armor', value: 1, armor_cap: 8, when: { hull: true } }, { kind: 'cover_level', value: 1, who: 'behind' }], do_on: [{ op: 'status', status: 'rooted' }], do_off: [{ op: 'unstatus', status: 'rooted' }] },
  }),
  sk(ID('sync_dash'), '同步衝刺', 3, 'front', 'active', 2, {
    use: { ap: 0, per_fight: 1 },
    meat: { when: { hull: true }, target: 'none', do: [{ op: 'ap', who: 'self', amount: 2, over_cap: true }, { op: 'hull.turns', who: 'self', amount: 1 }, { op: 'hull.backlash_mult', who: 'self', mult: 2 }] },
  }),
  sk('sk_pilot_saturation', '飽和攻擊', 3, 'back', 'active', 2, { use: { ap: 2, per_turn: 1 }, meat: { target: 'enemy', do: [{ op: 'drone.act', which: 'all', max: 3, at: 'target', hit: 1 }] } }),
  sk('sk_pilot_smoke_cover', '煙幕護航', 3, 'back', 'active', 2, { use: { ap: 1 }, meat: { target: 'own_overlay', do: [{ op: 'drone.smoke', rounds: 2 }] } }),
  sk(ID('neural_hardening'), '神經硬化', 3, 'back', 'passive', 4, { meat: { hull_load_max: 8 } }),
  // ---- 4 階 ----
  sk(ID('remote_fire'), '遠端火力', 4, 'front', 'active', 2, {
    use: { ap: 2, per_fight: 1 },
    meat: {
      when: { hull_idle: true }, target: 'none',
      picks: [{ key: 'cells', label: '標出哪兩格', kind: 'choice', required: true }],
      choose: [1, 2, 3].map((n) => ({ key: `c${n}`, label: `敵方第 ${n}、${n + 1} 格`, do: [{ op: 'strike_later', who: 'self', cells: [n, n + 1], dice: 4, type: 'physical', cover_mult: 2 }] })),
    },
  }),
  sk('sk_pilot_intercept', '攔截', 4, 'front', 'reaction', 2, { use: { ap: 1, per_turn: 1 }, meat: { trigger: { on: 'attacked', who: 'with_own_overlay' }, react: { redirect: 'overlay', reach: 1 } } }),
  sk(ID('resonant_pilot'), '共鳴駕駛', 4, 'front', 'passive', 5, { meat: { tags: ['copilot_link'] } }),
  sk('sk_pilot_precision', '精準導引', 4, 'back', 'active', 2, { use: { ap: 1 }, meat: { target: 'own_overlay', picks: [AT_REQUIRED], do: [{ op: 'drone.act', which: 'target', at: 'pick:at', hit: 2, pierce: 2 }] } }),
  // 下一場：無人機耐久 +6、護甲 +1；機甲啟動時機體耐久 +10（只在這一場）
  sk(ID('overhaul'), '整備', 4, 'back', 'prep', 2, {
    use: { slot: 1 },
    prep: { slot: 1, scope: 'next_battle', meat: { mods: [{ kind: 'overlay_hp', value: 6 }, { kind: 'overlay_armor', value: 1 }] }, stats: [{ stat: 'mech_hull_battle', amount: 10 }] },
  }),
  // ---- 5 階 ----
  sk('sk_pilot_swarm', '蜂群', 5, 'front', 'active', 3, {
    use: { ap: 3, per_fight: 1 },
    meat: {
      target: 'enemy',
      do: [
        { op: 'drone.deploy', kind: 'attack', turns: 3, over_cap: true, no_backlash: true },
        { op: 'drone.deploy', kind: 'attack', turns: 3, over_cap: true, no_backlash: true },
        { op: 'drone.act', which: 'all', at: 'target' },
      ],
    },
  }),
  sk('sk_pilot_dome', '穹頂', 5, 'front', 'active', 3, {
    use: { ap: 3, per_fight: 1 },
    meat: { target: 'none', do: [{ op: 'buff', who: 'allies', id: 'dome', name: '穹頂', turns: 1, until: 'source_turn_start', mods: [{ kind: 'evade', value: 2 }] }, { op: 'drone.guard', which: 'all' }] },
  }),
  sk(ID('valkyrie'), '女武神', 5, 'front', 'active', 3, {
    use: { ap: 0, per_fight: 1 },
    meat: {
      when: { hull: true }, target: 'none',
      do: [
        { op: 'hull.gear_max', who: 'self' },
        { op: 'hull.turns', who: 'self', cap: 3 },
        {
          op: 'buff', who: 'self', id: 'valkyrie', name: '女武神', hull: true, until: 'battle_end',
          mods: [{ kind: 'ap_regen', value: 1 }, { kind: 'hit', value: 2, when: { hull: true } }, { kind: 'crit_margin', to: 3 }],
          on_end: [{ op: 'load', amount: 'load_max', exact: true }, { op: 'sink', amount: 2 }],
        },
      ],
    },
  }),
  // who: self：被打的那一台可能就在這一擊被擊落了（核心不對已經擊落的做效果），所以不落在它身上；「其餘的」是照 ctx.target 排除那一台
  sk('sk_pilot_defend_kids', '敢打我家孩子？', 5, 'back', 'reaction', 3, {
    use: { ap: 1, per_turn: 1 },
    meat: { trigger: { on: 'after', who: 'own_overlay' }, do: [{ op: 'drone.act', who: 'self', which: 'others', max: 2, at: 'attacker' }] },
  }),
  sk(ID('man_machine'), '人機一體', 5, 'back', 'passive', 6, { meat: { mods: [{ kind: 'hit', value: 1, when: { hull: true } }] }, stats: [{ stat: 'mech_turns_bonus', amount: 1 }] }),
]
