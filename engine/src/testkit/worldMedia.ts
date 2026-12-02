// 測試基礎建設：M5 冒煙用的假內容（dev/test-harness.md 第 1 節；dev/work/M5-smoke.md）。載在 makeBodyGame 的 `content` 裡（pack 後面載入）。
//
//   SMOKE_STAGE       帶舞台的小地下室：一個街區 tw_smoke_stage、一個設施 F1（fac_smoke_basement，stage.size basement；公演與成人檔的舞台）
//   OP_FOE_BASIC      輿論戰的對手：強度 2、只放消息
//   OP_FOE_HARD       強度 3：追擊、收買（一次）、找上門（一次）
//   OP_COMMISSION     一件三階段、主面是輿論的委託（第一階段現實或輿論〔輿論短戰〕、第二階段現實、第三階段輿論）；TEST_OPINION_OFFER 讓中間人桌上有它
//
// 內容一律是最小的假資料；規則表由資料（dataRules）載。

import type { ContentPack } from '../core'
import { CM_OFFICE } from './world'
import { HOME_CONTENT } from './worldHome'
import { bodyWorld } from './worldBody'

export const OP_OFFER_ID = 'of_smoke_op'
export const OP_LOSE_OFFER_ID = 'of_smoke_op_lose'
export const OP_COMMISSION_ID = 'cm_smoke_op'
export const OP_LOSE_COMMISSION_ID = 'cm_smoke_op_lose'

const SCORES = {}
const releaseAlways = [{ do: 'release', when: 'always' }]

/** 強度 2、放消息要等到第 99 回合（也就是不放）：冒煙要「基本牌打得贏」的那一場；會動手的對手見 OP_FOE_HARD。 */
export const OP_FOE_BASIC = {
  id: 'pr_smoke_2', name: '冒煙公關', faction: 'f_gang', strength: 2, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }],
}
export const OP_FOE_HARD = {
  id: 'pr_smoke_3', name: '老練的公關', faction: 'f_gang', strength: 3, start: 'opposite', cell_priority: {},
  actions: [{ do: 'chase', when: 'always' }, ...releaseAlways, ...releaseAlways, ...releaseAlways],
  once: [{ do: 'bribe', when: 'round >= 2', offer_per_grade: 300 }, { do: 'visit', when: 'round >= 3' }],
}

const officeStage = (): Record<string, unknown> => structuredClone(CM_OFFICE.stages[1]!.faces.meat) as never
const opinionFace = (rounds: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  rounds, opponent: { ...OP_FOE_BASIC, strength: 1 }, ...extra, branches: [{ id: 'assault', kind: 'assault' }],
})

/** 對手什麼都不做（最後一階段「打贏」的那一條用：只要主角佔得到就贏）。 */
export const OP_FOE_IDLE = { id: 'pr_smoke_idle', name: '不動的對手', faction: 'f_gang', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] }

const commission = (id: string, finalFoe: Record<string, unknown>): Record<string, unknown> => ({
  id, name: '輿論戰的委託', kind: 'smear', main: 'opinion', scale: 'small', grade: 1, target_faction: 'f_gang', employer: 'f_corp', district: 'tw_hive',
  defeat_event: 'df_tw_pow',
  opinion_setup: { topic: { id: 'tp_smoke_cm', kind: 'smear', name: '委託的議題', scores: SCORES, involves: { factions: ['f_gang'], people: [], types: ['scandal'] } }, opponent: { ...OP_FOE_BASIC, strength: 1 } },
  stages: [
    { name: '造勢', faces: { opinion: opinionFace(2, { opponent: OP_FOE_IDLE }), meat: officeStage() } },
    { name: '現場', faces: { meat: officeStage() } },
    { name: '決戰', faces: { opinion: opinionFace(3, { opponent: finalFoe }) } },
  ],
  links: {},
})

/** 打得贏的那一件：最後一階段的對手什麼都不做。 */
export const OP_COMMISSION: Record<string, unknown> = commission(OP_COMMISSION_ID, OP_FOE_IDLE)
/** 打得輸的那一件：最後一階段的對手強度 3、追擊。 */
export const OP_COMMISSION_LOSE: Record<string, unknown> = commission(OP_LOSE_COMMISSION_ID, { ...OP_FOE_HARD, id: 'pr_smoke_3b', strength: 3, once: [], actions: [{ do: 'chase', when: 'always' }, ...releaseAlways, ...releaseAlways, ...releaseAlways] })

/** 能錄影的義眼：一張義體設計圖（零件用假世界的皮膚板）。 */
export const REC_EYE: ContentPack = {
  id: 'smoke_rec_eye',
  content: {
    blueprint: [{
      id: 'bp_smoke_rec_eye', kind: 'cyberware', name: '錄影義眼', desc: '冒煙用：內建錄影的義眼。', brand: 'hz', grade: 3, legal: 'free', price: 900, require: [{ type: 'plate' }], optional: [], slot: 'eye',
      invasiveness: 'light', sink_cost: 2, needs_bridge: false, effects: [{ stat: 'rec_grade', amount: 3 }], stock: { plate: 'pt_tw_plate_skin' },
    } as never],
  },
}

export const SMOKE_STAGE: ContentPack = {
  id: 'smoke_stage',
  content: {
    facility_type: [{ id: 'fac_smoke_basement', name: '地下室', stage: { size: 'basement' } } as never],
    special_map: [{
      id: 'm_tw_smoke_stage', kind: 'street', size: [14, 5],
      sheets: [{
        id: 'street', name: '地下室的街', size: [14, 5],
        layout: ['##############', '#F...........#', 'E.1........2.E', '#............#', '##############'],
        cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '地下室' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
        spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
      }],
    } as never],
    district: [{ id: 'tw_smoke', name: '地下室區', grade: 1, price_mult: 1, blocks: ['tw_smoke_stage', 'tw_smoke_homes'], factions: ['f_gang'] } as never],
    block: [{ id: 'tw_smoke_stage', district: 'tw_smoke', name: '地下室的街', kind: 'block', map: 'm_tw_smoke_stage', exits: {}, facilities: { F1: { type: 'fac_smoke_basement', name: '地下室' } } } as never],
  },
}

/** 冒煙要用的假內容（舞台、輿論委託、家園的版面與家具）。 */
export const MEDIA_CONTENT: ContentPack = (() => {
  const content: ContentPack['content'] = {}
  for (const pack of [{ content: { ...SMOKE_STAGE.content, commission: [OP_COMMISSION as never, OP_COMMISSION_LOSE as never] } }, HOME_CONTENT]) {
    for (const [kind, entries] of Object.entries(pack.content)) content[kind] = [...(content[kind] ?? []), ...(entries as never[])]
  }
  return { id: 'smoke_media_content', content }
})()

/**
 * M5 冒煙的假世界：bodyWorld() 加 MEDIA_CONTENT（和能錄影的義眼設計圖 rec_eye）。給 makeBodyGame 的 `world`：
 * 這樣拿掉一個功能時，worldFor 會把它的內容種類與引用它的筆一起濾掉（放在 `content` 裡的包不會被濾，拿掉 home 時 residence 沒人定義會整包載不進）。每次給新的複本。
 */
export function mediaWorld(): ContentPack {
  const pack = bodyWorld()
  for (const extra of [MEDIA_CONTENT, REC_EYE]) {
    for (const [kind, entries] of Object.entries(structuredClone(extra.content))) pack.content[kind] = [...(pack.content[kind] ?? []), ...(entries as never[])]
  }
  // 假世界的區要列出新加的街區
  return pack
}

/**
 * 簾後館的規則：每一幕一場遭遇（和 bodyWorld 一樣）、把「內場直播開著，每場戰鬥結束場熱 +2」關掉（heat.live: 0）。
 * 開播與沒開播兩趟比館方的打賞時，場熱要一樣（打賞照場熱算）；場熱那一項在 M5-live-houses 的驗收測試單獨比。給 makeCurtainGame 的 content。
 */
export const CURTAIN_NO_LIVE_HEAT: ContentPack = {
  id: 'smoke_curtain_no_live_heat',
  content: {
    curtain_rule: [{
      id: 'default', heat: { live: 0 },
      acts: [
        { id: 'foyer', name: '序幕・迎賓廳', encounters: [1, 1], orders: [1, 1], chests: [1, 2], turns: 12 },
        { id: 'stage', name: '第一幕・舞台', encounters: [1, 1], orders: [1, 1], chests: [1, 2], boss: 'headliner', turns: 15 },
        { id: 'backstage', name: '第二幕・後台', encounters: [1, 1], orders: [1, 1], chests: [1, 2], boss: 'director', turns: 15, shortcut: true },
        { id: 'vip', name: '終幕・貴賓席', encounters: [1, 1], orders: [0, 0], chests: [0, 0], boss: 'host', turns: 12, prize_room: true },
      ],
    } as never],
  },
}
