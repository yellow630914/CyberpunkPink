// L2 內容：特效提示的固定表（fx-1；dev/adr/0124；docs/art/AUDIO.md 第 7 節；DECISIONS 2026-12-17「動畫特效照樣品接進遊戲」）。
//
// 和聲音同一條原則（AUDIO 第 1 節）：哪一拍出哪一種特效寫死在這裡，任務、事件、委託的資料不能自己指定特效（拍子沒有特效的欄位）。
// 外殼（shell/fx）照這些表從新提交的報告推出「特效提示」；介面（fx-2）照提示播動畫；聲音（shell/audio）照同一個分類放槽。
// 都不進存檔、不產生變更、不用遊戲的亂數（同一份報告每次推出一樣的提示）。
//
// 七類：戰鬥（battle）、成人場景（scene）、直播（live）、檢定（check）、錢（money）、拿到東西（item）、成長（grow）、轉場（transition）。
// 戰鬥的「屬性」是傷害類型的 id（DAMAGE_TYPES：physical、thermal、em、neural、pleasure；樣品寫的 heat 就是 thermal），
// 「結果」是聲音槽的名字拿掉 sfx_（hit、crit、graze、miss、down、ally_down、overload……；照現有的槽分法），所以這裡不另列。

import { DAMAGE_TYPES } from '../types/battle'

/** 特效的七類（加上轉場）。 */
export const FX_FAMILIES = ['battle', 'scene', 'live', 'check', 'money', 'item', 'grow', 'transition'] as const
export type FxFamily = (typeof FX_FAMILIES)[number]

/** 戰鬥的屬性：傷害類型的 id。 */
export const FX_ELEMS = DAMAGE_TYPES

/** 戰鬥的動作類型（樣品的 KIND 加上遮蔽、移動、召喚、其他）。 */
export const FX_BATTLE_ACTS = ['melee', 'shoot', 'area', 'hack', 'skill', 'heal', 'status', 'cover', 'move', 'summon', 'other'] as const
export type FxBattleAct = (typeof FX_BATTLE_ACTS)[number]

/**
 * 行動的圖示（core/battle/registry.ts 的 actionIcon；dev/adr/0014 的圖示鍵）→ 動作類型。表上沒有的是 other。
 * 一擊（hit、crit、graze、miss）在行動的範圍裡、而且是做這個行動的人打的，照行動的這一格；範圍的一擊一律是 area。
 */
export const FX_ICON_ACTS: Readonly<Record<string, FxBattleAct>> = {
  melee: 'melee', subdue: 'melee', mech_hatch: 'melee',
  shoot: 'shoot', aim: 'shoot', burst: 'shoot', watch: 'shoot', mech_fire: 'shoot', mech_charge: 'shoot',
  hack: 'hack', script: 'hack', tool: 'hack', admin: 'hack', node: 'hack',
  skill: 'skill',
  pump: 'heal',
  cover: 'cover',
  move: 'move', drone_move: 'move', mech_shift: 'move', flee: 'move',
  drone_deploy: 'summon', drone_command: 'summon', drone_recall: 'summon', vehicle: 'summon', mech: 'summon', body: 'summon', mech_release: 'summon',
}

/**
 * 戰鬥事件（拍子的 tag）→ 固定的動作類型。不在表上的（damage、load、down、overload……）跟著打出它的那一擊或那個行動。
 * skill、support 帶 hack（快駭）或 construct（構裝）的是 hack（外殼看 data）。
 */
export const FX_TAG_ACTS: Readonly<Record<string, FxBattleAct>> = {
  heal: 'heal', revive: 'heal',
  status: 'status',
  'cover.raise': 'cover',
  move: 'move', push: 'move', pull: 'move', flee: 'move', 'flee.fail': 'move',
  overlay: 'summon', 'overlay.down': 'summon', reinforce: 'summon', call_in: 'summon',
  skill: 'skill', support: 'skill',
  jam: 'hack', break: 'hack', pin: 'hack', tether: 'hack', admin: 'hack', trace: 'hack', located: 'hack', shift: 'hack',
  'deep.call': 'status', 'deep.pollen': 'status', 'deep.tether': 'status',
}

/** 成人場景的動作類型（樣品的 LW；skill、item 是沒有接部位的技能與道具）。 */
export const FX_SCENE_ACTS = ['lead', 'yield', 'tease', 'hold', 'position', 'link', 'talk', 'climax', 'init_swap', 'skill', 'item'] as const
export type FxSceneAct = (typeof FX_SCENE_ACTS)[number]

/**
 * 成人場景的拍子（features/scene 的 tag；只看 adult 的報告）→ 動作類型。skill、item 接了部位（data 有 my_part 與 their_part）的是 link。
 * 主動權易手（init_swap）不是一個 tag：拍子的 data.init_swap 有幾筆就多幾個提示。不在表上的（round、gear、call、scene.line……）沒有提示。
 */
export const FX_SCENE_TAGS: Readonly<Record<string, FxSceneAct>> = {
  dominate: 'lead', faster: 'lead',
  yield: 'yield',
  tease: 'tease', dress: 'tease',
  restrain: 'hold', slower: 'hold',
  switch: 'position', 'night.take_switch': 'position',
  talk: 'talk',
  climax: 'climax', out: 'climax',
  skill: 'skill', item: 'item',
  once: 'skill', 'night.active': 'skill', 'night.stance': 'skill', 'night.reaction': 'skill', 'night.item': 'item',
}

/** 成人場景的動作類型 → 聲音槽（skill、item 用戰鬥的那兩槽）。 */
export const FX_SCENE_SLOTS: Readonly<Record<FxSceneAct, string>> = {
  lead: 'sfx_scene_lead', yield: 'sfx_scene_yield', tease: 'sfx_scene_tease', hold: 'sfx_scene_hold', position: 'sfx_scene_position',
  link: 'sfx_scene_link', talk: 'sfx_scene_talk', climax: 'sfx_scene_climax', init_swap: 'sfx_scene_swap', skill: 'sfx_skill', item: 'sfx_item',
}

/** 直播的四種（開播算轉場 live，不在這裡）。 */
export const FX_LIVE_ACTS = ['tip', 'flood', 'goal', 'flame'] as const
export type FxLiveAct = (typeof FX_LIVE_ACTS)[number]

/**
 * 直播的數字（暫定）：一份報告的熱度加了 tip_big_heat 以上，打賞算大的。
 * 打賞＝這一份 live.add 的 tips 加上 live.heat 正的 delta；彈幕暴增＝觀看的檔次（冷清、熱、爆）往上一檔；炎上＝live.heat 的 delta 是負的；
 * 目標達成＝收播那一拍（live.end）有達成的目標。
 */
export const FX_LIVE_RULE = { tip_big_heat: 3 } as const

/** 直播 → 聲音槽（打賞分大小）。 */
export const FX_LIVE_SLOTS: Readonly<Record<FxLiveAct | 'tip_big', string>> = {
  tip: 'sfx_live_tip', tip_big: 'sfx_live_tip_big', flood: 'sfx_live_flood', goal: 'sfx_live_goal', flame: 'sfx_live_flame',
}

/** 轉場（樣品的 TR；沒有日夜切換）。 */
export const FX_TRANSITIONS = ['block', 'dive', 'jack_out', 'battle', 'scene', 'live', 'quest'] as const
export type FxTransition = (typeof FX_TRANSITIONS)[number]

/** 拍子的 tag → 轉場（開打、成人場景開始、開播、任務開始、戰鬥裡拔線）。 */
export const FX_TRANSITION_TAGS: Readonly<Record<string, FxTransition>> = {
  'battle.start': 'battle', 'scene.start': 'scene', 'live.go': 'live', 'live.start': 'live', 'quest.start': 'quest', jack_out: 'jack_out',
}

/** 報告的 action → 轉場（潛入內海、拔線離開）。進另一個街區看 location 變更，不在表上。 */
export const FX_TRANSITION_ACTIONS: Readonly<Record<string, FxTransition>> = {
  'dive.enter': 'dive', 'netrun.enter': 'dive',
  'dive.exit': 'jack_out', 'netrun.logout': 'jack_out', 'colony.unplug': 'jack_out',
  // 接中間人的委託、委託出發：也是任務開始（沒有任務 id；介面寫「任務開始」）
  'fixer.accept': 'quest', 'fixer.go': 'quest',
}

/** 轉場 → 聲音槽。 */
export const FX_TRANSITION_SLOTS: Readonly<Record<FxTransition, string>> = {
  block: 'sfx_enter_block', dive: 'sfx_dive', jack_out: 'sfx_net_jack_out', battle: 'sfx_battle_start', scene: 'sfx_scene_start', live: 'sfx_live_start', quest: 'sfx_quest_start',
}

/** 一份報告最多幾個特效提示（防呆；多的不出）。 */
export const FX_MAX_CUES = 24
