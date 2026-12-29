/**
 * 顯示用的名字表：戰鬥修正（被動效果的 { mod }）與衍生數值、成品數值鍵（{ stat }、成品 stats）的中文名。
 * 純對照，不含規則。畫面（身體、組裝、零件）一律問這裡，不自己維護一份（M4 收尾修正批；ui 的 bodyView、craftView 拿掉自己的表）。
 * 沒有名字的鍵回傳鍵本身。功能自己認的修正（abilities 的 FEATURE_MOD_KINDS）不在這張表裡，畫面用鍵本身。
 */

/** 戰鬥修正（MOD_KINDS）的名字：每一個核心認得的 mod 都有；tests/core/names.test.ts 對照 MOD_KINDS 擋住漏的。 */
export const MOD_NAMES: Readonly<Record<string, string>> = {
  hit: '命中', hit_against: '被命中', evade: '迴避', dice: '傷害骰', damage: '傷害', pierce: '穿甲', armor: '護甲', crit_margin: '要害門檻', save: '豁免', initiative: '先攻',
  ap_regen: '行動點回復', ram_regen: 'RAM 回復', load_dealt_pct: '造成的感載％', load_taken_pct: '受到的感載％', hp_dealt_pct: '造成的生命傷害％', hp_taken_pct: '受到的生命傷害％', decay: '感載消退', move_ap: '換位行動點', action_ap: '行動點花費',
  action_ram: 'RAM 花費', heal_dealt: '造成的回復', vent_dealt: '造成的排感載', ai_target_pct: '被挑中的機率％', see_dark: '夜視', firewall: '防火牆', wound_grade: '重創級數',
  overlay_hp: '重疊物的耐久', overlay_armor: '重疊物的護甲', overlay_evade: '重疊物的迴避', overlay_cap: '重疊物的上限', overlay_backlash: '重疊物被擊落的反噬', hull_backlash: '機體回灌', cover_level: '遮蔽級數',
  admin_uses: '管理行動次數', refill: '回填', trace_round: '每回合追蹤度', trace_hack: '快駭的追蹤度', trace_admin: '管理行動追蹤度', sync_cap: '同步檔位上限', sync_shifts: '換檔次數',
  // M7-skill-mech-a（dev/adr/0058）
  hit_adv: '命中的優勢', hit_adv_against: '被打的優勢', resist: '抵抗', cover_taken_pct: '造的遮蔽受到的傷害％', no_tether: '不被扣線', damage_taken: '受到的傷害', crit_margin_against: '被打的要害門檻',
}

/** 衍生數值與成品數值鍵的名字（兩邊合在一張：armor、sink 這種兩邊都有的鍵意思一樣）。 */
export const STAT_NAMES: Readonly<Record<string, string>> = {
  // 衍生數值（k.stats）
  max_hp: '生命上限', armor: '護甲', load_cap: '感載上限', sink_floor: '沉溺的下限', ap_max: '行動點上限', ram_max: 'RAM 上限', ram_regen: 'RAM 回復', afterglow_cap: '承受層數',
  net_load_decay: '內海感載消退', cyber_count: '義體件數', bridge_sensitivity: '敏感度', bridge_tolerance: '耐受', bridge_craving: '慾求', bridge_docility: '馴化',
  bridge_cap_meat: '現實容量', bridge_cap_net: '內海容量', bridge_cap_social: '社交容量', bridge_cap_media: '媒體容量', surgery_sink_pct: '手術的沉溺成本％', carry_cap: '負重',
  hp_blur: '生命值顯示模糊', sink_weekly_gain: '沉溺每週的上升', sync_cap_bonus: '同步檔位上限', carry_level: '負重的級數',
  // 鏡頭的等級（features/media 定義；名字和 defineStat 的一樣）：rec_grade 由義體的內建錄影給（0ej），arm_rec 由攝影臂、drone_rec 由錄影無人機給
  rec_grade: '錄影等級', arm_rec: '攝影臂的等級', drone_rec: '錄影無人機的等級',
  // 內容的一直生效用到的其餘衍生數值（L1-10、r51-B-1：藥與義體的詳情露出 sink_shown、sleep_recover_pct）；內容用到的每一個鍵都要有名字，tests/features/fix-long-T6.test.ts 擋
  sink_shown: '別人看到的沉溺', sleep_recover_pct: '睡眠回復％', decay_pct: '感載消退％', addiction_gain: '每劑的成癮', style_value: '風格值', no_bridge_log: '不留橋的紀錄', deck_firewall: '防火牆',
  bench_anywhere: '工作台以外換零件', cyber_strip_anywhere: '不用工作台拆義體', sync_cap_max: '同步檔位的最高檔', aux_roll: '輔助面擲骰', away_roll: '派工擲骰', roster_cap: '名冊容量',
  footage_cap: '素材品質的上限', live_record_quality: '直播紀錄的品質', ep_bonus: '輿論戰每回合的編輯點', open_hand_bonus: '輿論戰的開場手牌', opinion_first_edit: '輿論戰第一回合的編輯點',
  mech_hull_bonus: '機體耐久', mech_hull_battle: '這一場的機體耐久', mech_turns_bonus: '機甲持續回合', mech_backlash_pct: '機甲回灌％',
  // 特質用的（v0.1.9 E2d）
  rest_heal_pct: '休息回的生命％', rest_load_away_pct: '不在自己床上睡時退的感載％', scene_fit_start: '開場契合', scene_lead: '開場主動權', sink_gain: '沉溺每次的上升',
  // 成品與零件的數值鍵
  damage: '傷害', hit: '命中', range_far: '遠射程', range_near: '近射程', sink: '沉溺', style: '風格', exposure: '曝露度', weight: '重量',
  mag: '彈匣', pierce: '穿透', conceal: '隱匿', evade: '迴避', capacity: '容量', suppress_dc: '壓制 DC',
  // 武器零件與防護零件的數值鍵（0hd：背包的詞條露出 cover_mult、scan_block 這種程式用的鍵）
  cover_mult: '遮蔽倍率', scan_block: '防掃描', accuracy: '命中', damage_dice: '傷害骰', firewall: '防火牆', initiative: '先攻',
  // 零件的數值鍵（0em；core/rules/partStats.ts 換成被動效果的那幾個，與還沒有機制的電量、出力、熱驅動）：零件的詳情與組裝畫面列 stats 用
  check_body: '體格類檢定', check_perception: '感知類檢定', tolerance: '耐受', sensitivity: '敏感度', load_max: '感載上限', sync_cap: '同步檔位上限',
  echo_cap: '承受層數', load_hurt_mult: '受到的感載倍率', carry: '負重（級）', charge: '電量', output: '出力', heat_drive_pct: '熱驅動的效果％',
}

/** 帶對象的衍生數值（k.stats.defineFamily）：照前綴認，後面的對象不寫。 */
const STAT_FAMILY_NAMES: ReadonlyArray<readonly [prefix: string, name: string]> = [
  ['income_pct.', '收入加成％'], ['assist_vs.', '協力時多的加值'], ['docility_vs.', '對這個人的馴化'], ['path_tier.', '路數的階'],
]

/** 戰鬥修正的名字（沒有的用鍵本身）。 */
export const modName = (id: string): string => MOD_NAMES[id] ?? id
/** 衍生數值或成品數值鍵的名字（沒有的用鍵本身）。 */
export const statName = (id: string): string => STAT_NAMES[id] ?? STAT_FAMILY_NAMES.find(([prefix]) => id.startsWith(prefix))?.[1] ?? id
/** 事件範圍的一個觸發點叫什麼（v0.1.9 E2d）：名字寫在那個範圍自己的 trigger_names；沒寫的用原字。 */
export const triggerName = (scope: { trigger_names?: unknown; [k: string]: unknown } | undefined, point: string): string => {
  const name = (scope?.trigger_names as Record<string, unknown> | undefined)?.[point]
  return typeof name === 'string' && name !== '' ? name : point
}
