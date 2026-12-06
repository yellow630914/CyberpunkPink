// 潛網者：主控（SKILL_TREES 潛網者一節的內海欄）。路數 id 是 netrunner（和 features/hack 的 DEFAULT_TREE、features/netrun 規則表的 master_path 預設對過，一致）；
// 招牌 sk_netrunner_master 是專屬構裝：管理行動的基數是樹階、標籤 admin、構裝槽 +2（佔一個槽）、RAM 上限 +3 回復 +1、回填 +1、管理行動的檢定 +⌈樹階÷2⌉。
// 技能做的管理行動（use.net.admin）：自己做一次檢定（對地圖的 DC：7 + 3 × 等級，和 netcombat 的七個管理行動一樣是 10、13、16、19、22）；
// 追蹤度 +1 寫死在效果裡（netcombat 沒有給技能用的「管理行動的追蹤度」效果：吃不到修正 trace_admin，要靠 cpp-architect 補）。

import type { Tree } from './util'
import { buff, treeOf } from './util'

const T = treeOf({
  id: 'netrunner', name: '潛網者', tree: '主控', category: 'net', signature: 'sk_netrunner_master', domains: { meat: 'mid', net: 'strong', opinion: 'none' },
  resonance: [
    { tier: 1, cells: 1, text: '介面檢定 +2（快駭與管理行動都用介面）。', effect: { mods: [{ kind: 'save', value: 2, tags_any: ['admin', 'hack'] }] } },
    { tier: 2, cells: 1, text: '每場網內戰鬥你第一次換位不花行動點。', effect: { free_move: { per_fight: 1 } } },
    { tier: 3, cells: 1, text: 'RAM 上限 +1。', effect: { pool: { ram: { max: 1 } } } },
    { tier: 4, cells: 1, text: '感載上限 +4。', effect: { load_max: 4 } },
    { tier: 5, cells: 1, text: '釘住的檢定 +2。', effect: { mods: [{ kind: 'save', value: 2, tags: ['pin'] }] } },
  ],
}, 'net')

const n = (id: string) => `sk_netrunner_${id}`
const MA = 'sk_netrunner_master'
/** 管理行動的檢定（對地圖的 DC）：7 + 3 × 等級。tags 帶 admin 與那個行動的名字，主控、值機、根權限的檢定加值才吃得到。 */
const ADMIN_CHECK = (name: string, label: string): Rec => ({ op: 'check', attr: 'intellect', skill: 'interface', vs: { base: 7, per_grade: 3 }, tags: ['admin', `admin:${name}`], label, stop: true })
/** 這一個管理行動加的追蹤度（技能做的：寫死 1）。 */
const ADMIN_TRACE: Rec = { op: 'net.trace', amount: 1 }
type Rec = Record<string, unknown>

// ================================ 1 階 ================================
T.skill(MA, '主控', 1, 'sig', 'passive', 3, 0, undefined,
  '管理行動：每回合的次數＝樹階；能用駭入程式；構裝槽 +2；RAM 上限 +3、每回合 RAM 回復 +1；回填回 3 RAM；管理行動的檢定 +⌈樹階÷2⌉。', 'done',
  '專屬構裝（unique：佔一個槽、淺檔不生效）：admin: tier、標籤 admin、slots 2、pool.ram max +3 regen +1、修正 refill +1、save +half_tier_up（tags admin）。「能用駭入程式」由標籤 admin 加甲板給（netcombat 的 programsOf）',
  {
    net: {
      unique: true, admin: 'tier', tags: ['admin'], slots: 2, pool: { ram: { max: 3, regen: 1 } },
      mods: [{ kind: 'refill', value: 1 }, { kind: 'save', value: 'half_tier_up', tags: ['admin'] }],
    },
  })

T.skill(n('break_ice'), '破冰', 1, 'front', 'active', 1, 1, MA,
  '用手上的武器構裝打一次攻擊，這一擊無視 2 點防護；打防火牆節點時遮蔽倍率 ×2。', 'done', 'attack.pierce 2；遮蔽倍率 ×2 寫成 attack.cover_mult 2（遮蔽倍率再乘，M7-skill-mech-a K2；取代原本的 cover_mult_min 1）',
  { use: { net: { ap: 2, ram: 2 } }, net: { target: 'enemy', do: [{ op: 'attack', pierce: 2, cover_mult: 2 }] } })

T.skill(n('no_peeking'), '非請勿看', 1, 'front', 'reaction', 1, 2, MA,
  '你被程式、蕾絲或潛網者攻擊時：這一下的感載 −4；對方沒打中的話，你立刻回打一次 1d6＋魅力調整值的感載。', 'done',
  'react.damage −4（attacked 的傷害加減）；沒打中就回打：react.on_miss（M7-skill-mech-a K3，被攻擊時記下、那一擊沒打中才做；做的人是你、目標是攻擊的人），1d6＋魅力調整值的感載',
  { use: { net: { ram: 1, per_turn: 1 } }, net: { trigger: { on: 'attacked', who: 'self' }, react: { damage: -4, on_miss: [{ op: 'load', who: 'attacker', amount: '1d6+mod:charm' }] } } })

T.skill(n('seize'), '接管', 1, 'front', 'active', 1, 1, MA,
  '接管的管理行動加強：接管來的守衛程式 3 回合是我方的（原本一回合），照守衛程式的規則掛在我方一格，由你花 1 行動點指揮。', 'done',
  '1 次管理行動＋3 RAM；對防火牆的檢定（標籤 admin、admin:seize）＋ hack.takeover turns 3；追蹤度 +1',
  {
    use: { net: { admin: 1, ram: 3 } },
    net: {
      target: 'foe_overlay',
      do: [ADMIN_TRACE, { op: 'check', attr: 'intellect', skill: 'interface', vs: { firewall: true, elite: 2, boss: 4 }, tags: ['admin', 'admin:seize'], label: '接管', stop: true }, { op: 'hack.takeover', turns: 3 }],
    },
  })

T.skill(n('loop'), '迴圈', 1, 'back', 'active', 1, 1, n('break_ice'),
  '持續型的攻擊：目標每回合開始時受 2d6 感載，共 3 回合。', 'done', '快駭（action_tags hack）：hack.check（神經）＋ hack.dot 2d6、3 回合；同一個目標的持續型最多疊 3 層（M7-DD4）',
  { use: { net: { ap: 2, ram: 3 } }, net: { target: 'enemy', action_tags: ['hack'], do: [{ op: 'hack.check', class: 'neural', stop: true }, { op: 'hack.dot', amount: '2d6', turns: 3 }] } })

T.skill(n('not_home'), '我不在家喔', 1, 'back', 'active', 1, 1, n('no_peeking'),
  '擦痕跡的管理行動加強：追蹤度 −10（原本 −5）。', 'done', '1 次管理行動＋1 RAM；檢定（admin:wipe）成功才 net.trace −10；追蹤度 +1',
  { use: { net: { admin: 1, ram: 1 } }, net: { target: 'none', do: [ADMIN_TRACE, ADMIN_CHECK('wipe', '擦痕跡'), { op: 'net.trace', amount: -10 }] } })

T.skill(n('bandwidth'), '頻寬', 1, 'back', 'passive', 2, 1.5, n('seize'),
  'RAM 上限 +1；構裝槽 +1。', 'done', 'pool.ram max +1、slots 1',
  { net: { pool: { ram: { max: 1 } }, slots: 1 } })

// ================================ 2 階 ================================
T.skill(n('overheat'), '過熱', 2, 'front', 'active', 1, 2, n('loop'),
  '用武器構裝打一次攻擊；命中時另外讓目標一個構裝停用一回合（干擾，由你選類別）。', 'done', 'attack ＋ net.jam（類別是玩家選的 pick.jam：choose 三種，停用的狀態是 jam_weapon／jam_defense／jam_tool）',
  {
    use: { net: { ap: 2, ram: 2 } },
    net: {
      target: 'enemy', picks: [{ key: 'jam', label: '停用哪一類構裝', kind: 'choice', required: true }], do: [{ op: 'attack' }],
      choose: [
        { key: 'weapon', label: '武器構裝', do: [{ op: 'net.jam', if: 'hit' }] },
        { key: 'defense', label: '防護構裝', do: [{ op: 'net.jam', if: 'hit' }] },
        { key: 'tool', label: '工具構裝', do: [{ op: 'net.jam', if: 'hit' }] },
      ],
    },
  })

T.skill(n('silence'), '靜默', 2, 'front', 'stance', 1, 2, n('not_home'),
  '開著時，網內戰鬥每回合加的追蹤度從 +3 改成 +1；管理行動不加追蹤度（檢定失敗照加 +5）。', 'done', '修正 trace_round −2、trace_admin −1（netcombat 問的）',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'trace_round', value: -2 }, { kind: 'trace_admin', value: -1 }] } })

T.skill(n('rewrite_terrain'), '改寫地形', 2, 'front', 'active', 1, 2, n('seize'),
  '造牆或拆牆一次做相鄰的兩格；或斷路持續到對方的下一回合結束。', 'done',
  '三選一（目標是任何一格：choose 的 side 分我方與敵方）：拆牆、造牆都是檢定（admin:breach、admin:wall）成功就 cover 一級，加玩家選的相鄰的另一格（cover.also，M7-skill-mech-a K1）；斷路是檢定（admin:cut）成功就 net.cut { rounds: 1 }。「到對方的下一回合結束」照輪數近似成一輪（MA2）',
  {
    use: { net: { admin: 1, ram: 2 } },
    net: {
      target: 'any_slot',
      picks: [
        { key: 'way', label: '用法', kind: 'choice', required: true },
        { key: 'also_foe', label: '相鄰的另一格（同時拆）', kind: 'foe_slot', required: false, for_choice: 'breach' },
        { key: 'also_ally', label: '相鄰的另一格（同時造）', kind: 'ally_slot', required: false, for_choice: 'wall' },
      ],
      choose: [
        { key: 'breach', label: '拆牆（可以同時拆相鄰的另一格）', side: 'foe', do: [ADMIN_TRACE, ADMIN_CHECK('breach', '拆牆'), { op: 'cover', levels: -1, also: 'also_foe' }] },
        { key: 'wall', label: '造牆（可以同時造相鄰的另一格）', side: 'ally', do: [ADMIN_TRACE, ADMIN_CHECK('wall', '造牆'), { op: 'cover', levels: 1, also: 'also_ally' }] },
        { key: 'cut', label: '斷路（到下一輪結束）', side: 'foe', do: [ADMIN_TRACE, ADMIN_CHECK('cut', '斷路'), { op: 'net.cut', rounds: 1 }] },
      ],
    },
  })

T.skill(n('stare'), '盯上', 2, 'back', 'passive', 3, 1.5, n('overheat'),
  '武器構裝與神經快駭的命中 +1；目標正在閃斷時，再 +1。', 'done', '修正 hit +1；when.other_status flash 再 +1',
  { net: { mods: [{ kind: 'hit', value: 1 }, { kind: 'hit', value: 1, when: { other_status: 'flash' } }] } })

T.skill(n('backflow'), '逆流', 2, 'back', 'reaction', 1, 5, n('silence'),
  '你過載時不閃斷，RAM 反而回滿。不花行動點。', 'done', 'react.flash { ram: full, end }；每場一次',
  { use: { net: { ap: 0, per_fight: 1 } }, net: { trigger: { on: 'overload', who: 'self' }, react: { flash: { ram: 'full', end: true } } } })

// ================================ 3 階 ================================
T.skill(n('inject'), '灌頂', 3, 'front', 'active', 2, 3, n('overheat'),
  '一次攻擊造成 4d6 感載；目標這一回合已經過載過的話，再 +1d6。', 'done', '快駭：hack.check（神經）＋ branch needs.overloaded round（目標這一輪已經過載過，M7-skill-mech-a K10）：是的話 4d6＋1d6，不是 4d6',
  {
    use: { net: { ap: 2, ram: 4 } },
    net: { target: 'enemy', action_tags: ['hack'], do: [{ op: 'hack.check', class: 'neural', stop: true }, { op: 'branch', needs: { overloaded: 'round' }, do: [{ op: 'load', amount: '4d6' }, { op: 'load', amount: '1d6' }], else: [{ op: 'load', amount: '4d6' }] }] },
  })

T.skill(n('backdoor'), '後門', 3, 'front', 'prep', 2, 3, n('silence'),
  '（預備，踩點時 1 時段，每件委託一次）這次潛入的追蹤度從 −15 起算（追蹤度要先漲回 0 才開始累積），而且下次可以從這一層的後門直接進來，不必從訪客層走。', 'approx',
  '預備：prep.net.trace_start −15（衍生數值 net_trace_start 給 netrun 開那一趟時讀）；net 欄是 null；「下次從後門直接進來」是 netrun 的安全點（後門）的事，技能格式沒有對應的鍵',
  { use: { slot: 1 }, prep: { slot: 1, scope: 'commission', net: { trace_start: -15 } } })

T.skill(n('lockdown'), '封鎖', 3, 'front', 'active', 2, 6, n('rewrite_terrain'),
  '敵方整排這一回合不能換位、不能補位，而且每一格的遮蔽降一級。', 'done', '檢定（admin:cut）成功：敵方整排斷路一輪（net.cut { row, rounds: 1 }，K1）、每一格的遮蔽暫時降一級一輪（cover.rounds，K2）。「這一回合」照輪數近似成一輪（MA2）',
  { use: { net: { admin: 1, ram: 4, per_fight: 1 } }, net: { target: 'none', do: [ADMIN_TRACE, ADMIN_CHECK('cut', '封鎖'), { op: 'net.cut', who: 'foes', row: true, rounds: 1 }, { op: 'cover', who: 'foes', levels: -1, rounds: 1 }] } })

T.skill(n('thanks'), '謝謝招待', 3, 'back', 'passive', 4, 2, n('inject'),
  '你的攻擊讓目標過載時，你回 2 RAM，每回合一次。', 'done', '被動掛反應：overload／foe_by_self，use.net.per_turn 1，效果 net.ram +2',
  { use: { net: { ap: 0, per_turn: 1 } }, net: { trigger: { on: 'overload', who: 'foe_by_self' }, do: [{ op: 'net.ram', who: 'self', amount: 2 }] } })

T.skill(n('watch_duty'), '值機', 3, 'back', 'stance', 2, 2.5, n('lockdown'),
  '開著時，管理行動的檢定 +2；你造出來的牆（防火牆節點）受到的傷害減半。', 'done', '管理行動的檢定 +2（save，tags admin）；自己造的牆受傷減半：修正 cover_taken_pct −50（K2：遮蔽記做的人，受傷時照他的修正乘）',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'save', value: 2, tags: ['admin'] }, { kind: 'cover_taken_pct', value: -50 }] } })

// ================================ 4 階 ================================
T.skill(n('puppet'), '傀儡', 4, 'front', 'active', 2, 4, n('inject'),
  '有標記的化身或蕾絲，他下一回合的第一次攻擊由你指定目標，只能指定你的敵方，例如他自己的隊友。', 'done',
  '需要目標帶標記（needs.status_kind mark，K5）；給一個傀儡狀態（hijack：下一次單點攻擊改打 aim；status.aim pick:to），目標是玩家選的人，只能選敵方（picks to 的 kind foe；使用者 2026-12-06 D1）。「下一回合的第一次攻擊」寫成下一次攻擊（until next_attack）',
  {
    use: { net: { ap: 2, ram: 5 } },
    net: {
      target: 'enemy', needs: { status_kind: 'mark' },
      picks: [{ key: 'to', label: '改打誰', kind: 'foe', required: true }],
      do: [{ op: 'status', status: 'puppet', aim: 'pick:to' }],
    },
  })

T.skill(n('wrong_person'), '看錯人囉', 4, 'front', 'active', 2, 4, n('backdoor'),
  '一名隊友（含自己）掛上一層鏡像：他下一次被攻擊時，對方擲兩次命中取低的；那一下沒打中的話，他立刻反擊一次（照他手上的武器構裝，不花行動點與 RAM）。', 'done',
  '給一個鏡像狀態（mods.hit_adv_against −1：攻擊他的人命中擲兩次取低；on_missed：沒打中他就反擊攻擊的人；until next_attacked：被敵人打一次就用掉，K3、K4）；目標寫 ally_or_self（含自己，和現實欄同種）',
  { use: { net: { ap: 2, ram: 3 } }, net: { target: 'ally_or_self', do: [{ op: 'status', status: 'mirror' }] } })

T.skill(n('multitask'), '多工', 4, 'front', 'passive', 5, 3, n('watch_duty'),
  '管理行動每回合的次數 +1；每回合第一個管理行動的 RAM −1（最低 1）。', 'done', '修正 admin_uses +1、action_ram −1（tags admin、per_turn 1）',
  { net: { mods: [{ kind: 'admin_uses', value: 1 }, { kind: 'action_ram', value: -1, tags: ['admin'], per_turn: 1 }] } })

T.skill(n('broadcast'), '群播', 4, 'back', 'active', 2, 8, n('puppet'),
  '敵方整排的化身與蕾絲，下一回合各少 1 點行動點，並各受 4 點感載。', 'done', 'load 4 落在 foes；buff 落在 foes：修正 ap_regen −1，到他們的回合結束；每場一次',
  { use: { net: { ap: 2, ram: 6, per_fight: 1 } }, net: { target: 'none', action_tags: ['hack'], do: [{ op: 'load', who: 'foes', amount: 4 }, buff('broadcast', '群播', { who: 'foes', mods: [{ kind: 'ap_regen', value: -1 }] })] } })

T.skill(n('not_taking'), '不讓你帶走', 4, 'back', 'reaction', 2, 9, n('wrong_person'),
  '任何一格的隊友即將被釘住時，這次釘住自動失敗，動手的人受到一次 2d6＋魅力調整值的感載反擊。', 'done', '反應 out_before／self_or_ally，react.prevent how pinned；do 對攻擊的人 load；每場一次',
  { use: { net: { ram: 1, per_fight: 1 } }, net: { trigger: { on: 'out_before', who: 'self_or_ally' }, react: { prevent: { how: ['pinned'] } }, do: [{ op: 'load', who: 'attacker', amount: '2d6+mod:charm' }] } })

// ================================ 5 階 ================================
T.skill(n('black_ice'), '黑冰', 5, 'front', 'active', 3, 10, n('puppet'),
  '進攻的終極。一次攻擊，每花 1 點 RAM 擲一顆傷害骰；目標因為這一擊過載的話，他失去下一個回合，而且閃斷持續兩回合。', 'done',
  '花全部 RAM（至少 5）：傷害骰多（花掉的 RAM − 1）顆（和超頻同一個算法）；「因為這一擊過載」讀這一擊的 last.overloaded（K10）：後面兩個效果寫 if overloaded',
  {
    use: { net: { ap: 2, ram_all_min: 5, per_fight: 1 } },
    net: {
      target: 'enemy', attack: { spend: 'all', dice: 'spent_minus_1' },
      do: [{ op: 'status', status: 'lose_turn', if: 'overloaded' }, { op: 'status', status: 'flash', turns: 2, if: 'overloaded' }],
    },
  })

T.skill(n('backup'), '備份', 5, 'front', 'active', 3, 10, n('not_taking'),
  '防守的終極。我方整排每人排 8 點感載；到戰鬥結束，我方的人不會被釘住，倒下時也不會被扣線。', 'done', '每人排 8 點感載；到戰鬥結束不會被釘住、倒下不被扣線：net.untether { who: allies, pin: true }（K6）',
  { use: { net: { admin: 1, ram: 6, per_fight: 1 } }, net: { target: 'none', do: [ADMIN_TRACE, { op: 'vent', who: 'allies', amount: 8 }, { op: 'net.untether', who: 'allies', pin: true }] } })

T.skill(n('sysadmin'), '管理員', 5, 'front', 'active', 3, 10, n('multitask'),
  '改變規則的終極。接管這一場的地形：敵方整排的遮蔽降成暴露、我方整排的遮蔽升一級，場上所有的守衛程式 2 回合是我方的，追蹤度 −20。', 'done',
  '1 次管理行動＋全部 RAM（至少 6）：cover foes −2、cover allies +1、hack.takeover 落在每一個敵方守衛程式（foe_overlays）、net.trace −20',
  {
    use: { net: { admin: 1, ram_all_min: 6, per_fight: 1 } },
    net: { target: 'none', do: [ADMIN_TRACE, { op: 'cover', who: 'foes', levels: -2 }, { op: 'cover', who: 'allies', levels: 1 }, { op: 'hack.takeover', who: 'foe_overlays', turns: 2 }, { op: 'net.trace', amount: -20 }] },
  })

T.skill(n('root'), '根權限', 5, 'back', 'passive', 6, 3, n('sysadmin'),
  '管理行動的 RAM 一律 −1（最低 1），檢定 +2。', 'done', '修正 action_ram −1、save +2（tags admin）',
  { net: { mods: [{ kind: 'action_ram', value: -1, tags: ['admin'] }, { kind: 'save', value: 2, tags: ['admin'] }] } })

T.skill(n('deep_dive'), '深潛', 5, 'back', 'stance', 3, 3.5, n('black_ice'),
  '開著時，你的同步檔位上限 +1 級（最高「全」），換檔每回合可以兩次（仍然只在自己的回合）。', 'done', '修正 sync_cap +1、sync_shifts +1（netcombat 問的）',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'sync_cap', value: 1 }, { kind: 'sync_shifts', value: 1 }] } })

export const NETRUNNER: Tree = { path: T.path, abilities: T.abilities, notes: T.notes }
