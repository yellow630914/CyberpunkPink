// 測試基礎建設：M5 的具名情境（dev/test-harness.md 第 1 節；dev/work/M5-smoke.md 第 1 點）。
//
//   MEDIA_SETUPS.recorder  主角裝著一隻能錄影的義眼（義體設計圖 effects: rec_grade +3）、有一處住處、開了頻道（訂閱 1,200、公信力 55）、隊上一位主播路數 2 階的夥伴
//   MEDIA_SETUPS.library   recorder 加上素材庫五段素材（六種類型裡的五種、品質 1～5、次數 3、2、1、0 各有）與兩支片（揭弊、煽情）
//   MEDIA_SETUPS.idol      一位偶像路數 3 階的夥伴、人氣 45、一個帶舞台的設施（主角站在那裡）
//   OPINION_SETUPS.basic / .hard / .commission   輿論戰的三個情境（opinion.ts）
//   HOME_SETUPS.furnished / .shop、AWAY_SETUPS.out   第二波的情境（scenariosHome.ts）
//
// 全部建在 M4 的假世界上（makeBodyGame）、走真正的功能與真正的提交；AI 一律關著。
// 錄影只認義體（使用者 2026-11-26 第 28 題）：義眼是一張 effects 寫 { stat: 'rec_grade', amount: 3 } 的義體設計圖，用 cyber_install 效果裝上去（和 M5-media-chain 的驗收測試同一個做法）。

import type { Change, Feature } from '../core'
import { fund, openChannel } from '../features/channel'
import { rentDraft } from '../features/home'
import { cut } from '../features/media'
import type { Game } from '../shell/game'
import type { ActorOverrides } from './factory'
import { makeActor } from './factory'
import type { BodyGameOptions } from './scenariosBody'
import { applyEffects, makeBodyGame, standAt } from './scenariosBody'
import type { WorldGame } from './scenarios'
import { CITY_HOME } from './scenarios'
import { mediaWorld } from './worldMedia'


/** 主播路數 2 階的夥伴（路數 streamer；隊上帶著）。 */
export const ANCHOR_BUDDY = 'a_smoke_anchor'
/** 偶像路數 3 階的夥伴。 */
export const IDOL_BUDDY = 'a_smoke_idol'

export const anchorBuddy = () => makeActor({ id: ANCHOR_BUDDY, name: '主播阿音', role: 'companion', ext: { paths: [{ path: 'streamer', slot: 'main', tier: 2 }] } })
export const idolBuddy = () => makeActor({ id: IDOL_BUDDY, name: '偶像小星', role: 'companion', ext: { paths: [{ path: 'idol', slot: 'main', tier: 3 }] } })

const commit = (game: Game, changes: Change[], action = 'test.give'): void => {
  game.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
}

/** 量表直接設到某個值（頻道的訂閱、公信力；人氣）。 */
export function setMeter(game: Game, kind: string, set: number, key = '_'): void {
  commit(game, [{ op: 'meter', kind, key, set } as unknown as Change], 'test.meter')
}

export interface MediaSetupOptions extends BodyGameOptions {
  /** 不開頻道 */
  noChannel?: boolean
}

/** 能錄影的一局：裝上義眼、租了家、開了頻道（訂閱 1,200、公信力 55）、隊上一位主播夥伴。 */
export function recorderGame(o: MediaSetupOptions = {}): WorldGame {
  const { noChannel, content, actors, ...rest } = o
  const t = makeBodyGame({ seed: 8, world: mediaWorld(), content: [...(content ?? [])], actors: [anchorBuddy(), ...(actors ?? [])], ...rest })
  const g = t.game
  const r = applyEffects(g, [{ kind: 'cyber_install', blueprint: 'bp_smoke_rec_eye' }])
  if (r.errors.length > 0) throw new Error(`recorderGame：裝義眼失敗：${r.errors.join('；')}`)
  g.commit(rentDraft(g.k, g.state, CITY_HOME))
  if (noChannel !== true) {
    g.commit(openChannel(g.k, g.state, '冒煙頻道'))
    setMeter(g, 'subs', 1200)
    setMeter(g, 'credibility', 55)
    // 頻道的自有預算：投 3,000 進去（節目的製作費從這裡扣）
    g.commit(fund(g.k, g.state, { purse: 'cred', amount: 3000 }))
  }
  return t
}

/** 素材庫的五段素材：類型五種、品質 1～5、剩餘次數 3、2、1、0、3。 */
export const LIBRARY_FOOTAGE: Array<{ type: string; quality: number; title: string; uses: number; factions?: string[] }> = [
  { type: 'battle', quality: 1, title: '倉庫的槍戰', uses: 3 },
  { type: 'scandal', quality: 2, title: '議員的密會', uses: 2 },
  { type: 'crime', quality: 3, title: '碼頭的交易', uses: 1 },
  { type: 'daily', quality: 4, title: '早市的日常', uses: 0 },
  { type: 'celebrity', quality: 5, title: '名人的酒後', uses: 3 },
]

/** 素材庫的 id（照 LIBRARY_FOOTAGE 的順序）；方便測試取用 */
export function footageIds(game: Game): string[] {
  return Object.keys((game.state.ext.media as { footage: Record<string, unknown> }).footage)
}

/** 素材庫：五段素材（用 footage 效果給，再用掉幾次）加兩支片（揭弊、煽情）。 */
export function libraryGame(o: MediaSetupOptions = {}): WorldGame {
  const t = recorderGame(o)
  const g = t.game
  for (const f of LIBRARY_FOOTAGE) {
    const r = applyEffects(g, [{ kind: 'footage', type: f.type, quality: f.quality, title: f.title }])
    if (r.errors.length > 0) throw new Error(`libraryGame：給素材失敗：${r.errors.join('；')}`)
  }
  const ids = footageIds(g)
  // 先剪（剪的來源要還有 2 次以上）：站到自己的住處（塔下的 F1）剪、再站回街上
  standAt(g, 'tw_tower', 'F1')
  g.commit(cut(g.k, g.state, { parts: [ids[1]!], angle: 'sensational', title: '煽情的一支', intro: '冒煙用。' }))
  g.commit(cut(g.k, g.state, { parts: [ids[2]!], angle: 'expose', title: '揭弊的一支', intro: '冒煙用。' }))
  // 再把次數用到剩下的數字：素材 id 照給的順序是 ids[0..4]；剪過的兩段已經少 1 次
  const left = [3, 2, 1, 0, 3]
  const have = [3, 2, 2, 3, 3]
  left.forEach((n, i) => {
    const take = have[i]! - n
    if (take > 0) commit(g, [{ op: 'media.use', ref: ids[i]!, take } as unknown as Change], 'test.use')
  })
  return t
}

/** 偶像：夥伴偶像路數 3 階、人氣 45、站在一個帶舞台的設施。 */
export function idolGame(o: MediaSetupOptions = {}): WorldGame {
  const t = recorderGame({ ...o, actors: [idolBuddy(), ...(o.actors ?? [])] })
  setMeter(t.game, 'popularity', 45, IDOL_BUDDY) // 人氣是照人記的量表：鍵是夥伴的 id（B046）
  return t
}

export const MEDIA_SETUPS = {
  recorder: (o: MediaSetupOptions = {}) => recorderGame(o),
  library: (o: MediaSetupOptions = {}) => libraryGame(o),
  idol: (o: MediaSetupOptions = {}) => idolGame(o),
}

export type { ActorOverrides }


/**
 * 替身：義體的被動效果（角色 ext.rec 當 rec_grade）。錄影只認義體（使用者 2026-11-26 第 28 題），但潛艙店、迷宮館、簾後館的情境不是用 bodyWorld 做的（或不走診所裝義體），
 * 要有人錄得到時用它：`features: [RECORDER_STUB]`，再 `game.state.actors.pc.ext.rec = 1`（和 M5-live-houses 的驗收測試同一個做法）。
 */
export const RECORDER_STUB: Feature = {
  id: 'rec_stub',
  install(k) {
    k.stats.addStatProvider('rec_grade', 'rec_stub', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
    })
  },
}

/** 冒煙用的小戰鬥：主角一個人對兩個小混混（診所街的後巷）。 */
export const SMOKE_BATTLE = {
  mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy', id: 'en_tw_mook' }, { from: 'enemy', id: 'en_tw_mook' }], origin: { escapable: true, place: '診所街的後巷' },
} as const
