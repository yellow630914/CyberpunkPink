// L2 內容：聲音的固定槽與兩種內容（dev/work/M7-audio-core.md；dev/adr/0024 D13 與「實作補記：M7-audio-core」；docs/art/AUDIO.md；DATA 第 17 節）。
//
// 使用者第四批裁決（DECISIONS「M7 第四批裁決」Q40～Q43）：
// - 聲音的位置先定好、固定下來：哪個畫面、哪一拍、哪種報告結果、哪種情境放哪一槽，是這個檔裡的固定表（AUDIO_SLOTS、五族、BEAT_SLOTS、ROLL_SLOTS、REPORT_SLOTS、ACTIVITY_MUSIC）。
//   任務或事件的資料不能自己指定播放聲音；世界包只改「一槽放哪個檔」（audio_asset），不帶音檔。
// - 音效先用合成音（SYNTH_PRESETS）；音樂與環境音的槽先留空（播放層處理空槽）。
// - 最高準則：玩家匯入的音檔、世界包裡的素材原樣用，只查格式；授權欄不擋（內建資料的授權由資料測試要求）。
//
// 外殼（shell/audio）照這些表從報告與狀態推出「該放哪一槽」；播放層（ui/src/audio）照著播。都不進存檔、不用遊戲的亂數。
// 成人場景、直播、轉場的拍子和特效同一個分類（fx-1；core/content/fxCues.ts 的表、shell/fx/classify.ts），新的 19 槽與合成音也在這裡。

import type { BattleEvent, Degree, SegmentId } from '../types'
import { BATTLE_EVENTS, SEGMENT_IDS } from '../types'
import { isId, isRecord } from '../util/sanitize'
import type { ContentEntry, ContentRegistry } from './registry'

export const AUDIO_ASSET_KIND = 'audio_asset'
export const AUDIO_RULE_KIND = 'audio_rule'
/** 規則表的那一筆的 id。 */
export const AUDIO_RULE_ID = 'default'

/** 四個頻道：音樂、音效、介面、環境音。 */
export const AUDIO_CHANNELS = ['bgm', 'sfx', 'ui', 'amb'] as const
export type AudioChannel = (typeof AUDIO_CHANNELS)[number]

/** 預載的群組：播放層進那個情境之前先載（標題、介面、一般、戰鬥、內海、城裡、地點、活動）。 */
export const AUDIO_GROUPS = ['title', 'ui', 'common', 'battle', 'net', 'city', 'place', 'activity'] as const
export type AudioGroup = (typeof AUDIO_GROUPS)[number]

/** 一個固定的槽。label 是給玩家看的一句話：什麼時候放（設定的「聲音素材」頁與設計書的表照抄）。 */
export interface AudioSlotDef {
  id: string
  channel: AudioChannel
  group: AudioGroup
  label: string
}

const slot = (id: string, channel: AudioChannel, group: AudioGroup, label: string): AudioSlotDef => ({ id, channel, group, label })

/**
 * 固定的槽（docs/art/AUDIO.md 第 2 節）。id 照頻道加前綴：ui_、sfx_、bgm_、amb_。
 * 要加一槽：加在這裡、在推的表（或外殼的音樂順序）接上它、同步 AUDIO.md 與 DATA 第 17 節；資料與世界包加不了槽。
 */
export const AUDIO_SLOTS: readonly AudioSlotDef[] = [
  // ---- 介面（介面自己放，引擎不推）----
  slot('ui_click', 'ui', 'ui', '按一般的按鈕'),
  slot('ui_confirm', 'ui', 'ui', '送出行動、按「確定」'),
  slot('ui_cancel', 'ui', 'ui', '取消、返回、關掉視窗'),
  slot('ui_error', 'ui', 'ui', '按到灰掉的按鈕、行動被擋下'),
  slot('ui_open', 'ui', 'ui', '打開視窗、面板或選單'),
  slot('ui_notify', 'ui', 'ui', '跳出提醒（新的紀錄、通知）'),
  // ---- 一般：檢定（不是戰鬥事件的拍子帶的骰）與整份報告 ----
  slot('sfx_check_critical', 'sfx', 'common', '檢定大成功'),
  slot('sfx_check_success', 'sfx', 'common', '檢定成功'),
  slot('sfx_check_fail', 'sfx', 'common', '檢定失敗'),
  slot('sfx_check_fumble', 'sfx', 'common', '檢定大失敗'),
  slot('sfx_coin', 'sfx', 'common', '這一步讓錢變多（帳戶加現金）'),
  slot('sfx_pay', 'sfx', 'common', '這一步讓錢變少'),
  slot('sfx_item_get', 'sfx', 'common', '拿到東西'),
  slot('sfx_level_up', 'sfx', 'common', '主角的基本功升級、拿到特質'),
  // ---- 戰鬥（拍子的戰鬥事件）----
  slot('sfx_battle_start', 'sfx', 'battle', '開打'),
  slot('sfx_victory', 'sfx', 'battle', '打贏'),
  slot('sfx_defeat', 'sfx', 'battle', '打輸'),
  slot('sfx_battle_end', 'sfx', 'battle', '其他的結束：脫離、投降、拔線'),
  slot('sfx_hit', 'sfx', 'battle', '命中、受到傷害'),
  slot('sfx_crit', 'sfx', 'battle', '打中要害'),
  slot('sfx_graze', 'sfx', 'battle', '擦傷'),
  slot('sfx_miss', 'sfx', 'battle', '沒打中、脫離失敗'),
  slot('sfx_cover_hit', 'sfx', 'battle', '遮蔽擋下攻擊'),
  slot('sfx_cover_break', 'sfx', 'battle', '遮蔽被打掉一級'),
  slot('sfx_cover_raise', 'sfx', 'battle', '立起遮蔽'),
  slot('sfx_down', 'sfx', 'battle', '敵人倒下、被制伏、投降'),
  slot('sfx_ally_down', 'sfx', 'battle', '我方有人倒下'),
  slot('sfx_load', 'sfx', 'battle', '感載上升'),
  slot('sfx_overload', 'sfx', 'battle', '過載'),
  slot('sfx_heal', 'sfx', 'battle', '治療、救起'),
  slot('sfx_reload', 'sfx', 'battle', '換彈、換武器'),
  slot('sfx_item', 'sfx', 'battle', '戰鬥中用道具'),
  slot('sfx_status', 'sfx', 'battle', '上了狀態'),
  slot('sfx_skill', 'sfx', 'battle', '用技能、支援'),
  slot('sfx_move', 'sfx', 'battle', '移動、推、拉'),
  slot('sfx_flee', 'sfx', 'battle', '脫離戰鬥'),
  slot('sfx_reinforce', 'sfx', 'battle', '增援進場'),
  slot('sfx_summon', 'sfx', 'battle', '召喚物、無人機、機體上場'),
  slot('sfx_summon_down', 'sfx', 'battle', '召喚物、無人機、機體被打掉'),
  slot('sfx_camera', 'sfx', 'battle', '攝影臂收合、展開'),
  // ---- 內海 ----
  slot('sfx_net_shift', 'sfx', 'net', '換同步檔位'),
  slot('sfx_net_jam', 'sfx', 'net', '被干擾、構裝破損、被釘住、被扣線'),
  slot('sfx_net_trace', 'sfx', 'net', '追蹤度上升'),
  slot('sfx_net_located', 'sfx', 'net', '被定位（倒數開始）'),
  slot('sfx_net_jack_out', 'sfx', 'net', '拔線離開'),
  slot('sfx_net_admin', 'sfx', 'net', '管理行動'),
  slot('sfx_deep', 'sfx', 'net', '深海的地形：呼名、花粉、繫線'),
  // ---- 成人場景與直播（fx-1：和特效同一個分類，core/content/fxCues.ts）----
  slot('sfx_scene_lead', 'sfx', 'activity', '成人場景：主導、加快'),
  slot('sfx_scene_yield', 'sfx', 'activity', '成人場景：迎合'),
  slot('sfx_scene_tease', 'sfx', 'activity', '成人場景：挑逗、換衣服'),
  slot('sfx_scene_hold', 'sfx', 'activity', '成人場景：克制、放慢'),
  slot('sfx_scene_position', 'sfx', 'activity', '成人場景：換體位'),
  slot('sfx_scene_link', 'sfx', 'activity', '成人場景：部位接上（建立連接）'),
  slot('sfx_scene_talk', 'sfx', 'activity', '成人場景：說話'),
  slot('sfx_scene_climax', 'sfx', 'activity', '成人場景：高潮、失神'),
  slot('sfx_scene_swap', 'sfx', 'activity', '成人場景：主動權換手'),
  slot('sfx_live_tip', 'sfx', 'activity', '直播：收到打賞'),
  slot('sfx_live_tip_big', 'sfx', 'activity', '直播：收到一大筆打賞'),
  slot('sfx_live_flood', 'sfx', 'activity', '直播：彈幕暴增（觀看往上一檔）'),
  slot('sfx_live_goal', 'sfx', 'activity', '直播：目標達成'),
  slot('sfx_live_flame', 'sfx', 'activity', '直播：炎上（熱度往下掉）'),
  // ---- 轉場（fx-1；開打、拔線用戰鬥與內海的那兩槽）----
  slot('sfx_enter_block', 'sfx', 'common', '進到另一個街區'),
  slot('sfx_dive', 'sfx', 'common', '潛入內海'),
  slot('sfx_scene_start', 'sfx', 'common', '成人場景開始'),
  slot('sfx_live_start', 'sfx', 'common', '開始直播'),
  slot('sfx_quest_start', 'sfx', 'common', '任務開始'),
  // ---- 音樂 ----
  slot('bgm_title', 'bgm', 'title', '標題畫面'),
  slot('bgm_day', 'bgm', 'city', '在城裡（白天；沒有更細的槽時）'),
  slot('bgm_night', 'bgm', 'city', '在城裡（夜晚；沒有就用白天的）'),
  slot('bgm_home', 'bgm', 'place', '在自己的住處'),
  slot('bgm_battle', 'bgm', 'battle', '現實的戰鬥'),
  slot('bgm_battle_net', 'bgm', 'net', '內海的戰鬥（沒有就用現實的）'),
  slot('bgm_boss', 'bgm', 'battle', '首領戰（敵方的首領還站著；沒有就用那一層的戰鬥）'),
  slot('bgm_defeat', 'bgm', 'battle', '打輸之後、戰敗事件'),
  slot('bgm_scene', 'bgm', 'activity', '成人場景'),
  slot('bgm_net', 'bgm', 'net', '在網內（竄網、潛網、群落、礁）'),
  slot('bgm_deep', 'bgm', 'net', '深海（沒有就用網內的）'),
  slot('bgm_commission', 'bgm', 'activity', '委託副本'),
  slot('bgm_quest', 'bgm', 'activity', '任務線的行程（沒有就用委託的）'),
  slot('bgm_live', 'bgm', 'activity', '直播中'),
  slot('bgm_auction', 'bgm', 'activity', '拍賣會'),
  slot('bgm_opinion', 'bgm', 'activity', '輿論戰'),
  slot('bgm_site', 'bgm', 'activity', '要地'),
  slot('bgm_retreat', 'bgm', 'activity', '斷線靜修'),
  slot('bgm_ride', 'bgm', 'activity', '搭交通工具'),
  // ---- 環境音 ----
  slot('amb_city', 'amb', 'city', '城裡的室外（白天）'),
  slot('amb_night', 'amb', 'city', '城裡的室外（夜晚；沒有就用白天的）'),
  slot('amb_indoor', 'amb', 'place', '室內（站在設施上）'),
  slot('amb_net', 'amb', 'net', '網內'),
]

/**
 * 每一間設施自己的曲子那一族的對象（0r；SITES 17.7；AUDIO 2.3）：不是內容種類，是街區那一間的 bgm 欄位（block.facilities.<標記>.bgm），
 * shell 的 audioManifest 另外列舉（所有街區寫過的 bgm）。
 */
export const FACILITY_BGM_TARGET = 'facility_bgm'

/** 一族槽：前綴＋某一種內容的 id（例：bgm_d_<區>）。label 裡的 {name} 換成那一筆的名字（沒有名字用 id）。 */
export interface AudioSlotFamily {
  prefix: string
  /**
   * 對象是哪一種內容（district、facility_type、district_state）；FACILITY_BGM_TARGET（'facility_bgm'）不是內容種類，
   * 是街區那一間的 bgm 欄位，shell 的 audioManifest 另外列舉
   */
  kind: string
  channel: AudioChannel
  group: AudioGroup
  label: string
}

/**
 * 五族（對象不當成引用：核心包沒有區；查不到的只是不會出聲，清單上標 orphan。同 ADR 0025 對區的處理）。
 * 族的前綴不會是任何固定槽的開頭（bgm_d_ 對 bgm_day、bgm_defeat、bgm_deep；bgm_n_ 對 bgm_net）。
 */
export const AUDIO_SLOT_FAMILIES: readonly AudioSlotFamily[] = [
  { prefix: 'bgm_d_', kind: 'district', channel: 'bgm', group: 'city', label: '在{name}（白天）' },
  { prefix: 'bgm_n_', kind: 'district', channel: 'bgm', group: 'city', label: '在{name}（夜晚；沒有就用這一區白天的或城裡夜晚的）' },
  { prefix: 'bgm_p_', kind: FACILITY_BGM_TARGET, channel: 'bgm', group: 'place', label: '在{name}（這一間自己的曲子）' },
  { prefix: 'bgm_f_', kind: 'facility_type', channel: 'bgm', group: 'place', label: '站在{name}' },
  { prefix: 'amb_ds_', kind: 'district_state', channel: 'amb', group: 'city', label: '所在的區正在{name}（室外）' },
]

/** 族的槽的 id。 */
export const familySlotId = (prefix: string, target: string): string => `${prefix}${target}`

export interface AudioSlotInfo extends AudioSlotDef {
  /** 族的槽：前綴、對象的種類與 id */
  family?: { prefix: string; kind: string; target: string }
}

const SLOT_BY_ID = new Map(AUDIO_SLOTS.map((s) => [s.id, s]))

/** 這個 id 是哪一槽：固定的、或五族之一（前綴之後要是 id）；都不是回傳 null。族的 label 的 {name} 換成 id（要名字的用外殼的清單）。 */
export function audioSlotOf(id: string): AudioSlotInfo | null {
  const fixed = SLOT_BY_ID.get(id)
  if (fixed) return { ...fixed }
  for (const f of AUDIO_SLOT_FAMILIES) {
    if (!id.startsWith(f.prefix)) continue
    const target = id.slice(f.prefix.length)
    if (!isId(target)) return null
    return { id, channel: f.channel, group: f.group, label: f.label.replace('{name}', target), family: { prefix: f.prefix, kind: f.kind, target } }
  }
  return null
}

// ---- 推的固定表（外殼 shell/audio 照它們推；第四批裁決 Q40）----

/**
 * 同一個 tag 照 data 再分的一條：data[key] 寫成字等於 is 時對到 slot；沒寫 is 是「有寫、而且不是 false、0、空字」。slot 是 null 是不出聲。
 * 例：hull 這個 tag 掛上機體、機體受傷、機體解除與機甲的各種動作都用它，只有幾種出聲。
 */
export interface BeatSlotCase {
  key: string
  is?: string
  slot: string | null
}

/** 照順序看 cases，第一條對到的；都沒對到用 else（null 是不出聲）。 */
export interface BeatSlotSplit {
  cases: readonly BeatSlotCase[]
  else: string | null
}

/**
 * 戰鬥事件的拍子 → 槽（BATTLE_EVENTS 的 tag）。不在表上的戰鬥事件不出聲（round、turn、field、wound、node、watch……）。
 * 戰鬥事件的拍子不看骰（命中的那一拍帶著骰，照 tag 放）。
 */
export const BEAT_SLOTS: Partial<Record<BattleEvent, string | BeatSlotSplit>> = {
  'battle.start': 'sfx_battle_start',
  'battle.end': { cases: [{ key: 'outcome', is: 'win', slot: 'sfx_victory' }, { key: 'outcome', is: 'lose', slot: 'sfx_defeat' }], else: 'sfx_battle_end' },
  hit: 'sfx_hit', damage: 'sfx_hit',
  crit: 'sfx_crit',
  graze: 'sfx_graze',
  miss: 'sfx_miss', 'flee.fail': 'sfx_miss',
  'cover.hit': 'sfx_cover_hit',
  'cover.break': 'sfx_cover_break',
  'cover.raise': 'sfx_cover_raise',
  down: { cases: [{ key: 'side', is: 'ally', slot: 'sfx_ally_down' }], else: 'sfx_down' },
  subdue: 'sfx_down', surrender: 'sfx_down',
  load: 'sfx_load',
  overload: 'sfx_overload',
  heal: 'sfx_heal', revive: 'sfx_heal',
  reload: 'sfx_reload', swap: 'sfx_reload',
  item: 'sfx_item',
  status: 'sfx_status',
  skill: 'sfx_skill', support: 'sfx_skill',
  move: 'sfx_move', push: 'sfx_move', pull: 'sfx_move',
  flee: 'sfx_flee',
  reinforce: 'sfx_reinforce', call_in: 'sfx_reinforce',
  // overlay：召喚物、無人機的各種事；只有放出來（沒有其他記號的那一拍，或叫來的車）出召喚的聲音
  overlay: {
    cases: [
      { key: 'none', slot: null }, { key: 'orphan', slot: null }, { key: 'returned', slot: null }, { key: 'recalled', slot: null },
      { key: 'taken', slot: null }, { key: 'rewrite', slot: null }, { key: 'target', slot: null },
      { key: 'expired', slot: 'sfx_summon_down' }, { key: 'stun', slot: 'sfx_status' }, { key: 'stunned', slot: 'sfx_status' },
      { key: 'repair', slot: 'sfx_heal' }, { key: 'guard', slot: 'sfx_cover_raise' }, { key: 'from', slot: 'sfx_move' },
    ],
    else: 'sfx_summon',
  },
  // hull：機體的各種事（掛上、受傷、解除，加上機甲功能的充能、連結、回灌……）；只有掛上、損毀、受傷出聲
  hull: {
    cases: [{ key: 'mount', slot: 'sfx_summon' }, { key: 'end', is: 'break', slot: 'sfx_summon_down' }, { key: 'end', slot: null }, { key: 'amount', slot: 'sfx_hit' }],
    else: null,
  },
  'overlay.down': 'sfx_summon_down',
  media: 'sfx_camera',
  shift: 'sfx_net_shift',
  jam: 'sfx_net_jam', break: 'sfx_net_jam', pin: 'sfx_net_jam', tether: 'sfx_net_jam',
  trace: 'sfx_net_trace',
  located: 'sfx_net_located',
  jack_out: 'sfx_net_jack_out',
  admin: 'sfx_net_admin',
  'deep.call': 'sfx_deep', 'deep.pollen': 'sfx_deep', 'deep.tether': 'sfx_deep',
}

/** 不是戰鬥事件的拍子（沒有 tag，或 tag 不在 BATTLE_EVENTS 裡）帶了骰：照成功程度。 */
export const ROLL_SLOTS: Readonly<Record<Degree, string>> = {
  critical: 'sfx_check_critical', success: 'sfx_check_success', fail: 'sfx_check_fail', fumble: 'sfx_check_fumble',
}

export const REPORT_CUE_ONS = ['money_in', 'money_out', 'level_up', 'item_in'] as const
export type ReportCueOn = (typeof REPORT_CUE_ONS)[number]

/**
 * 整份報告的音，照這個順序挑（每份最多 audio_rule.max_report_cues 個；種類是 system 的報告沒有）：
 * money_in／money_out：cred、cash 變更的 delta 合計大於 0／小於 0；level_up：主角的 actor.skill 有 delta > 0，或 actor.perk 加上一個；item_in：item 變更有 qty > 0。
 */
export const REPORT_SLOTS: ReadonlyArray<{ on: ReportCueOn; slot: string }> = [
  { on: 'money_in', slot: 'sfx_coin' },
  { on: 'money_out', slot: 'sfx_pay' },
  { on: 'level_up', slot: 'sfx_level_up' },
  { on: 'item_in', slot: 'sfx_item_get' },
]

/** 一種活動放的音樂與環境音（候選的槽，照順序）。stop：這一段之後不再往外找（沒有素材就安靜）。 */
export interface ActivityMusic {
  bgm?: string[]
  amb?: string[]
  stop?: true
  /**
   * 這一種進行中時，清單上的這幾種讓給它（不問）。活動的 order 不一定是巢狀的順序：深海（order 52）裡的每一片海是一段竄網（order 50），
   * 照 order 會先問到竄網；寫了 over 才放得到 bgm_deep。
   */
  over?: string[]
}

const NET: ActivityMusic = { bgm: ['bgm_net'], amb: ['amb_net'], stop: true }

/**
 * 進行中的活動（k.activity 的 kind；功能登記的字串，這裡只是字）→ 音樂。外殼照 k.activity.active 的順序（越內層越先）問。
 * 不在表上的（event、scan……）不換：往外找。戰鬥（battle）不在這裡，外殼照戰場另外排（首領、內海）。
 */
export const ACTIVITY_MUSIC: Readonly<Record<string, ActivityMusic>> = {
  scene: { bgm: ['bgm_scene'], stop: true },
  defeat: { bgm: ['bgm_defeat'], stop: true },
  'defeat.entry': { bgm: ['bgm_defeat'], stop: true },
  netrun: NET, 'face.net': NET, dive: NET, colony: NET, reef: NET,
  deep: { bgm: ['bgm_deep', 'bgm_net'], amb: ['amb_net'], stop: true, over: ['netrun'] },
  commission: { bgm: ['bgm_commission'] },
  quest: { bgm: ['bgm_quest', 'bgm_commission'] },
  live: { bgm: ['bgm_live'] },
  auction: { bgm: ['bgm_auction'] },
  opinion: { bgm: ['bgm_opinion'] }, 'face.opinion': { bgm: ['bgm_opinion'] },
  site: { bgm: ['bgm_site'] },
  retreat: { bgm: ['bgm_retreat'] },
  ride: { bgm: ['bgm_ride'] },
}

// ---- 合成音 ----

/**
 * 內建的合成音（播放層用程式產生，不佔檔案；`synth:<名字>`）。名字固定；每一個一句「聽起來像什麼」，第 47 張照著做，聽得出不同就好。
 * M7 的音效與介面音全部用它們；音樂與環境音沒有合成音（第四批裁決 Q41：音樂先不放）。
 */
export const SYNTH_PRESETS = [
  'click', 'confirm', 'cancel', 'error', 'open', 'notify',
  'success', 'fail', 'crit_success', 'fumble', 'coin', 'pay', 'pickup', 'levelup',
  'start', 'fanfare', 'defeat', 'hit', 'crit', 'graze', 'miss', 'block', 'break', 'shield', 'down', 'ally_down',
  'pulse', 'heal', 'reload', 'whoosh', 'status', 'skill', 'summon', 'beep', 'glitch', 'alarm', 'chime',
  // fx-1：成人場景、直播、轉場（fx-3 會重做；先聽得出不同）
  'sway', 'yield', 'tease', 'breath', 'shift', 'heartbeat', 'whisper', 'climax', 'flip',
  'tip', 'jackpot', 'chatter', 'goal', 'flame', 'arrive', 'dive', 'allure', 'onair', 'mission',
] as const
export type SynthPreset = (typeof SYNTH_PRESETS)[number]

/** 每一個合成音聽起來像什麼（第 47 張照著做；設計書 AUDIO 2.6 照抄）。 */
export const SYNTH_NOTES: Readonly<Record<SynthPreset, string>> = {
  click: '很短的一下輕敲', confirm: '往上的兩個音', cancel: '往下的兩個音', error: '低的一聲嗡', open: '輕輕往上掃', notify: '叮一聲',
  success: '明亮的短和弦', fail: '往下的短音', crit_success: '閃亮的往上琶音', fumble: '走音的往下滑',
  coin: '兩聲高的硬幣', pay: '收銀機的一聲', pickup: '撿起東西的短音', levelup: '往上的三個音',
  start: '重的一擊加往上掃', fanfare: '勝利的往上幾個音', defeat: '往下的低音',
  hit: '短的打擊（雜訊加低頻）', crit: '重的打擊加高頻', graze: '輕的擦過', miss: '一陣風切', block: '悶悶的擋下', break: '碎裂',
  shield: '立起來的嗡聲', down: '往下掉的重音', ally_down: '低沉的警示',
  pulse: '一下心跳般的低脈衝', heal: '柔和的往上', reload: '機械的兩下', whoosh: '移動的風聲', status: '怪異的顫音', skill: '亮的一聲',
  summon: '展開的機械聲', beep: '短嗶', glitch: '數位的雜訊', alarm: '警報', chime: '鐘聲',
  sway: '低的往上推一下', yield: '柔軟的往下滑', tease: '輕快的兩下撥弦', breath: '長的吐氣聲', shift: '翻身的布料摩擦',
  heartbeat: '兩下心跳加一聲亮的連上', whisper: '很輕的氣音', climax: '往上衝的琶音收在一個長音', flip: '一上一下的翻面',
  tip: '一聲清脆的投幣', jackpot: '一串往上的硬幣', chatter: '一陣密集的短嗶', goal: '亮的三連音', flame: '低沉的燒起來的雜訊',
  arrive: '到站的兩聲提示', dive: '往下沉的掃頻加水聲', allure: '慢的往上滑', onair: '開播的兩聲嗶加嗡聲', mission: '任務開始的號角',
}

export const SYNTH_PREFIX = 'synth:'

// ---- 兩種內容 ----

export interface AudioLicense {
  /** 授權的名字（例：CC0、CC BY 4.0、買斷；AI 生成的照那個服務的條款） */
  name: string
  author?: string
  url?: string
  note?: string
}

export type AudioLoop = boolean | { start: number; end?: number }

/** audio_asset：一槽放哪個檔（id 就是槽的 id）。 */
export interface AudioAssetEntry extends ContentEntry {
  /** 'synth:<名字>'、相對路徑（相對 ui/public/audio/）、http(s) 或 data: 網址；陣列是同一首的幾種格式（最多 4），播放層挑第一個播得了的 */
  src: string | string[]
  /** 0～2，預設 1 */
  gain?: number
  /** 循環：true 整首；{ start, end? } 是循環點（秒）。預設：bgm、amb 循環，其餘不循環 */
  loop?: AudioLoop
  /** 同一槽兩次之間至少隔多久（毫秒；播放層執行） */
  cooldown_ms?: number
  /** 換到這一槽時的淡入淡出（毫秒）；沒寫照 audio_rule.fade_ms */
  fade_ms?: number
  /** 授權（選填；有寫才查格式）。製作名單從它產生 */
  license?: AudioLicense
}

export interface AudioVolumes {
  master: number
  bgm: number
  sfx: number
  ui: number
  amb: number
}

/** audio_rule：總設定。 */
export interface AudioRule {
  fade_ms: number
  max_beat_cues: number
  max_report_cues: number
  /** 算夜晚的時段（音樂的 bgm_night、bgm_n_<區>，環境音的 amb_night） */
  night_segments: SegmentId[]
  /** 第一次開遊戲的音量（0～1）；玩家改過就照玩家的（存在介面，不進存檔） */
  defaults: AudioVolumes
  /** 同時最多幾個音效（多的丟最舊的） */
  max_voices: number
  /** 解碼的快取上限（MB；超過丟最久沒用的，正在播的不丟） */
  decode_cache_mb: number
  /** 玩家換的檔合計上限（MB；設定的「聲音素材」頁） */
  override_cap_mb: number
}

/** 預設（第四批裁決 Q43 的音量；其餘暫定）。 */
export const DEFAULT_AUDIO_RULE: AudioRule = {
  fade_ms: 1500,
  max_beat_cues: 8,
  max_report_cues: 2,
  night_segments: ['prime', 'late'],
  defaults: { master: 0.8, bgm: 0.6, sfx: 0.8, ui: 0.5, amb: 0.6 },
  max_voices: 8,
  decode_cache_mb: 64,
  override_cap_mb: 200,
}

const VOLUME_KEYS = ['master', 'bgm', 'sfx', 'ui', 'amb'] as const
const ASSET_KEYS = ['id', 'src', 'gain', 'loop', 'cooldown_ms', 'fade_ms', 'license'] as const
const RULE_KEYS = ['id', 'fade_ms', 'max_beat_cues', 'max_report_cues', 'night_segments', 'defaults', 'max_voices', 'decode_cache_mb', 'override_cap_mb'] as const
/** 一筆素材最多列幾種格式。 */
export const AUDIO_SRC_MAX = 4

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isIntIn = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const closedKeys = (at: string, raw: Record<string, unknown>, keys: readonly string[]): string[] =>
  Object.keys(raw).filter((key) => !keys.includes(key)).map((key) => `${at}${key}：沒有這個欄位（可以寫的：${keys.join('、')}）`)

/** 網址種類（scheme）：`synth:`、`https:` 這類開頭；沒有是相對路徑。 */
const schemeOf = (src: string): string | null => /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(src)?.[1]?.toLowerCase() ?? null

/**
 * 一個 src 的問題（只查格式；最高準則：不查路徑長什麼樣、網址指到哪裡、有沒有授權、檔有多大）。
 * synth: 要是 SYNTH_PRESETS 裡的名字；http(s)、data: 網址與相對路徑（含 ../、開頭的 /）照收；其他網址種類（blob:、file:……）播放層讀不了，不收。
 * data: 照收是暫定（最高準則「拿不準時選不處理」；Q42 的「世界包不帶音檔」讀成包的格式沒有附檔，不另外擋；ADR 0024「實作補記：M7-audio-core」等使用者）。
 */
export function audioSrcProblem(src: unknown, at = 'src'): string | null {
  if (!isText(src)) return `${at} 要是不空的文字（synth:<名字>、相對路徑或 http(s) 網址）`
  const scheme = schemeOf(src)
  if (scheme === null) return null
  if (scheme === 'synth') {
    const name = src.slice(SYNTH_PREFIX.length)
    return (SYNTH_PRESETS as readonly string[]).includes(name) ? null : `${at}：沒有這個合成音 ${JSON.stringify(name)}（只有 ${SYNTH_PRESETS.join('、')}）`
  }
  if (scheme === 'http' || scheme === 'https' || scheme === 'data') return null
  return `${at}：播放層讀不了 ${scheme}: 網址（只收 synth:、http(s)、data: 網址或相對路徑；自己的檔在設定的「聲音素材」頁換）`
}

/** audio_asset 一筆的格式。 */
export function audioAssetProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (typeof e.id === 'string' && !audioSlotOf(e.id)) {
    p.push(`沒有這一槽 ${e.id}（槽是固定的清單 AUDIO_SLOTS，或五族 ${AUDIO_SLOT_FAMILIES.map((f) => `${f.prefix}<${f.kind}>`).join('、')}）`)
  }
  p.push(...closedKeys('', e, ASSET_KEYS))
  if (Array.isArray(e.src)) {
    if (e.src.length === 0 || e.src.length > AUDIO_SRC_MAX) p.push(`src 是陣列時要有 1～${AUDIO_SRC_MAX} 個（同一首的幾種格式）`)
    e.src.forEach((s, i) => {
      const bad = audioSrcProblem(s, `src[${i}]`)
      if (bad) p.push(bad)
    })
  } else {
    const bad = audioSrcProblem(e.src)
    if (bad) p.push(bad)
  }
  if (e.gain !== undefined && !(isNum(e.gain) && e.gain >= 0 && e.gain <= 2)) p.push('gain 要是 0～2 的數字')
  if (e.loop !== undefined && typeof e.loop !== 'boolean') {
    if (!isRecord(e.loop)) p.push('loop 要是 true、false，或 { start, end? }（循環點，秒）')
    else {
      p.push(...closedKeys('loop.', e.loop, ['start', 'end']))
      if (!(isNum(e.loop.start) && e.loop.start >= 0)) p.push('loop.start 要是 0 以上的數字（秒）')
      if (e.loop.end !== undefined && !(isNum(e.loop.end) && isNum(e.loop.start) && e.loop.end > e.loop.start)) p.push('loop.end 要是比 loop.start 大的數字（秒）')
    }
  }
  if (e.cooldown_ms !== undefined && !isIntIn(e.cooldown_ms, 0, 60_000)) p.push('cooldown_ms 要是 0～60000 的整數（毫秒）')
  if (e.fade_ms !== undefined && !isIntIn(e.fade_ms, 0, 10_000)) p.push('fade_ms 要是 0～10000 的整數（毫秒）')
  if (e.license !== undefined) {
    if (!isRecord(e.license)) p.push('license 要是 { name, author?, url?, note? }')
    else {
      p.push(...closedKeys('license.', e.license, ['name', 'author', 'url', 'note']))
      if (!isText(e.license.name)) p.push('license.name 要是不空的文字（授權的名字）')
      for (const key of ['author', 'url', 'note'] as const) if (e.license[key] !== undefined && !isText(e.license[key])) p.push(`license.${key} 要是不空的文字`)
    }
  }
  return p
}

/** audio_rule 一筆的格式（id 只能是 default；每一欄選填）。 */
export function audioRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.id !== AUDIO_RULE_ID) p.push(`id 只能是 ${AUDIO_RULE_ID}（規則表只有一筆）`)
  p.push(...closedKeys('', e, RULE_KEYS))
  if (e.fade_ms !== undefined && !isIntIn(e.fade_ms, 0, 10_000)) p.push('fade_ms 要是 0～10000 的整數（毫秒）')
  if (e.max_beat_cues !== undefined && !isIntIn(e.max_beat_cues, 0, 64)) p.push('max_beat_cues 要是 0～64 的整數')
  if (e.max_report_cues !== undefined && !isIntIn(e.max_report_cues, 0, 8)) p.push('max_report_cues 要是 0～8 的整數')
  if (e.night_segments !== undefined) {
    const v = e.night_segments
    if (!(Array.isArray(v) && v.every((x) => (SEGMENT_IDS as readonly unknown[]).includes(x)) && new Set(v).size === v.length)) {
      p.push(`night_segments 要是時段的陣列（${SEGMENT_IDS.join('、')}），不重複`)
    }
  }
  if (e.defaults !== undefined) {
    if (!isRecord(e.defaults)) p.push('defaults 要是 { master?, bgm?, sfx?, ui?, amb? }（0～1）')
    else {
      p.push(...closedKeys('defaults.', e.defaults, VOLUME_KEYS))
      for (const key of VOLUME_KEYS) {
        const v = e.defaults[key]
        if (v !== undefined && !(isNum(v) && v >= 0 && v <= 1)) p.push(`defaults.${key} 要是 0～1 的數字`)
      }
    }
  }
  if (e.max_voices !== undefined && !isIntIn(e.max_voices, 1, 32)) p.push('max_voices 要是 1～32 的整數')
  if (e.decode_cache_mb !== undefined && !isIntIn(e.decode_cache_mb, 8, 1024)) p.push('decode_cache_mb 要是 8～1024 的整數（MB）')
  if (e.override_cap_mb !== undefined && !isIntIn(e.override_cap_mb, 1, 2000)) p.push('override_cap_mb 要是 1～2000 的整數（MB）')
  return p
}

/** 現在生效的總設定：資料 audio_rule/default 蓋掉預設（沒寫的欄位照預設；defaults 逐鍵合併）。 */
export function audioRuleOf(content: Pick<ContentRegistry, 'get'>): AudioRule {
  const e = content.get<ContentEntry & Partial<AudioRule>>(AUDIO_RULE_KIND, AUDIO_RULE_ID)
  const d = DEFAULT_AUDIO_RULE
  return {
    fade_ms: e?.fade_ms ?? d.fade_ms,
    max_beat_cues: e?.max_beat_cues ?? d.max_beat_cues,
    max_report_cues: e?.max_report_cues ?? d.max_report_cues,
    night_segments: [...(e?.night_segments ?? d.night_segments)],
    defaults: { ...d.defaults, ...(e?.defaults ?? {}) },
    max_voices: e?.max_voices ?? d.max_voices,
    decode_cache_mb: e?.decode_cache_mb ?? d.decode_cache_mb,
    override_cap_mb: e?.override_cap_mb ?? d.override_cap_mb,
  }
}

/** 登記兩種內容（createKernel 呼叫）。兩種都可以被後載入的包取代（世界包只改對照）。 */
export function registerAudioKinds(content: ContentRegistry): void {
  content.defineKind<AudioAssetEntry>({ kind: AUDIO_ASSET_KIND, owner: 'core', overridable: true, validate: audioAssetProblems })
  content.defineKind({ kind: AUDIO_RULE_KIND, owner: 'core', overridable: true, validate: audioRuleProblems })
}

/** 檢查用：BEAT_SLOTS 的鍵都是戰鬥事件（給測試）。 */
export const isBattleEvent = (tag: unknown): tag is BattleEvent => (BATTLE_EVENTS as readonly unknown[]).includes(tag)
