// 測試基礎建設：種子重播用的 M5 具名情境與步驟（dev/test-harness.md 第 4 節；dev/work/M5-smoke.md 第 4 點）。
//
// 具名情境（repro.setup.named）：m5_recorder、m5_library、m5_idol、m5_opinion_basic、m5_opinion_hard、m5_commission、m5_commission_lose、m5_home、m5_away。
// 步驟（repro 的 { type: 'm5', do: 名字, ... }；M5_STEPS）：M4 的全部加上
//   battle { live? }（站到診所街、打一場小戰鬥並結算；live 為 true 就在第一輪開直播）、convert_last（最新一則還沒轉的紀錄轉成素材）、cut_last { angle }（站到自己的住處門口、把最新的素材剪成片）、
//   episode { show }（站到住處門口、用最新的片開一集）、post_last（用最新的素材發一篇文）、slot { kind, hours }（站到住處門口開時段直播並收播）、
//   opinion_start（自己發起的輿論戰：m5_opinion_* 的 setup）、opinion_play { until_round?, lost? }（照 opinionPlay 打；until_round 打到那一回合停）、retry_battle（重來這一場戰鬥）、
//   face { face, branch? }（委託：選面與分支）、go_job（出發）、play_stage（玩一個現實階段）

import type { Game } from '../shell/game'
import { chooseBranch, chooseFace } from '../features/commission'
import { airEpisode } from '../features/channel'
import { go, latestJob } from '../features/fixer'
import { goLive, slotEnd, slotStart } from '../features/live'
import { convertDraft, cut, readMedia } from '../features/media'
import { post } from '../features/social'
import type { WorldGame } from './scenarios'
import { passUntil } from './scenarios'
import { M4_STEPS, playStage } from './steps'
import { playOut } from './battle'
import { standAt } from './scenariosBody'
import { AWAY_SETUPS, HOME_SETUPS } from './scenariosHome'
import type { MediaSetupOptions } from './scenariosMedia'
import { MEDIA_SETUPS, SMOKE_BATTLE } from './scenariosMedia'
import { OPINION_SETUPS, opinionPlay, opinionSetupOf } from './opinionPlay'
import { BODY_BLOCKS } from './worldBody'

type Args = Record<string, unknown>

/** 種子重播用的 M5 具名情境。 */
export function makeM5Named(name: string, extra: { seed?: number; ai?: Record<string, unknown> }): WorldGame {
  const o: MediaSetupOptions = { ...(extra.seed !== undefined ? { seed: extra.seed } : {}), ...(extra.ai ? { ai: extra.ai } : {}) }
  switch (name) {
    case 'm5_recorder': return MEDIA_SETUPS.recorder(o)
    case 'm5_library': return MEDIA_SETUPS.library(o)
    case 'm5_idol': return MEDIA_SETUPS.idol(o)
    case 'm5_opinion_basic': return OPINION_SETUPS.basic(o)
    case 'm5_opinion_hard': return OPINION_SETUPS.hard(o)
    case 'm5_commission': return OPINION_SETUPS.commission(o)
    case 'm5_commission_lose': return OPINION_SETUPS.commission({ ...o, lose: true })
    case 'm5_home': return HOME_SETUPS.furnished(o)
    case 'm5_away': return AWAY_SETUPS.out(o)
    default: throw new Error(`沒有「${name}」這個 M5 的具名情境`)
  }
}

const str = (a: Args, key: string): string => {
  const v = a[key]
  if (typeof v !== 'string') throw new Error(`步驟缺少字串參數 ${key}`)
  return v
}

const commitAll = (g: Game, ...d: Parameters<Game['commit']>[0][]): void => void d.forEach((x) => g.commit(x))

export const M5_STEPS: Record<string, (game: Game, a: Args) => void | Promise<void>> = {
  ...M4_STEPS,
  battle: async (g, a) => {
    standAt(g, BODY_BLOCKS.clinics, 'E1')
    g.startBattle(structuredClone(SMOKE_BATTLE) as never)
    if (a.live === true) commitAll(g, goLive(g.k, g.state))
    playOut(g)
    await g.finishBattle()
  },
  convert_last: (g) => {
    const m = readMedia(g.state)
    const id = Object.values(m.records).reverse().find((r) => r.made === undefined && r.by !== null)?.id
    if (!id) throw new Error('convert_last：沒有可以轉的紀錄')
    commitAll(g, convertDraft(g.k, g.state, id))
  },
  cut_last: (g, a) => {
    standAt(g, 'tw_tower', 'F1')
    const m = readMedia(g.state)
    const ft = Object.values(m.footage).reverse().find((f) => f.uses >= 2)?.id
    if (!ft) throw new Error('cut_last：沒有還有 2 次以上的素材')
    commitAll(g, cut(g.k, g.state, { parts: [ft], angle: str(a, 'angle') }))
  },
  episode: (g, a) => {
    standAt(g, 'tw_tower', 'F1')
    const m = readMedia(g.state)
    const ref = Object.values(m.clips).reverse().find((c) => c.uses > 0)?.id ?? Object.values(m.footage).reverse().find((f) => f.uses > 0)?.id
    commitAll(g, airEpisode(g.k, g.state, { show: str(a, 'show'), ...(ref ? { materials: [ref] } : {}) }))
  },
  post_last: (g) => {
    const m = readMedia(g.state)
    const ft = Object.values(m.footage).reverse().find((f) => f.uses > 0)?.id
    if (!ft) throw new Error('post_last：沒有還有次數的素材')
    commitAll(g, post(g.k, g.state, ft))
  },
  slot: (g, a) => {
    standAt(g, 'tw_tower', 'F1')
    commitAll(g, slotStart(g.k, g.state, { kind: str(a, 'kind'), hours: typeof a.hours === 'number' ? a.hours : 2 }))
    commitAll(g, slotEnd(g.k, g.state))
  },
  opinion_start: (g, a) => {
    g.launch('opinion', opinionSetupOf(g, a.hard === true), { by: 'shell' })
  },
  opinion_play: (g, a) => {
    const stop = typeof a.until_round === 'number' ? a.until_round : null
    opinionPlay(g, { ...(stop !== null ? { until: (v) => v.round >= stop } : {}), lost: a.lost === 'retry' || a.lost === 'back' || a.lost === 'accept' ? a.lost : 'stop' })
  },
  retry_battle: (g) => void g.retryBattle(),
  go_job: (g) => commitAll(g, go(g.k, g.state, latestJob(g.state)!.id)),
  face: (g, a) => {
    g.commit(chooseFace(g.k, g.state, str(a, 'face') as never))
    g.commit(chooseBranch(g.k, g.state, typeof a.branch === 'string' ? a.branch : 'assault'))
  },
  play_stage: async (g) => void (await playStage(g)),
  pass_monday: (g, a) => void passUntil(g, { day: typeof a.day === 'number' ? a.day : 7, hour: 8 }),
}

/** 做一個 M5 的步驟（含 M4、M3、M2 的）。 */
export async function doStep5(game: Game, name: string, args: Args = {}): Promise<void> {
  const fn = M5_STEPS[name]
  if (!fn) throw new Error(`沒有「${name}」這個步驟（可以用的：${Object.keys(M5_STEPS).join('、')}）`)
  await fn(game, args)
}
