// L6 功能 curtain 的內場直播（M5-live-houses；CYBERSPACE 8.8 節場熱表「內場直播開著，每場戰鬥結束 +2」、點單「返場」、獎勵的「素材」、連動的「媒體與直播」；dev/adr/0020 V53、V56）。
// 簾後館自己不 import live、media：只問條件 live_on（有人註冊才問）、請 media 記一則用掛點 media.record（字串名字問）、給素材用效果 footage（有人註冊才給）。
// 沒有裝 live 的局這裡每一個函式都等於沒有作用（M4 的行為原樣）。
//   進場那一拍 live.house 的參數：HOUSE（觀看數算一半、打賞倍率 0、不進頻道、館方不抽成、紀錄與素材帶 house:curtain）。
//   這一趟「開過」：run.live（netrun.round 與戰鬥打完時看到直播開著就記上；之後提早收播也還算）。
//   打賞加倍（V56）：只加倍館方照場熱算的那一筆（破關在 settle.ts 的 closeRun、落幕在 fall.ts 的 fallDraft）；一筆錢只加倍一次。
//   內場帶：破關或落幕時，開過內場直播的一趟給一段素材（類型親密、帶 house:curtain、品質照結算時場熱的那一段）；提早離場不給；它和落幕擲的母帶（外流、買回）是兩件事。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { effectCtx, isRecord } from '../../core'
import { heatBand } from './heat'
import type { CurtainRules, RunRecord } from './model'
import { readCurtain } from './model'
import { runPatch } from './patch'

/** 簾後館的直播參數（照 live 的資料慣例放在進場那一拍）：觀看數算一半、直播自己那一筆打賞不給（內場的打賞只有館方照場熱算的那一筆）、不進頻道、館方不抽成。 */
export const HOUSE = { id: 'curtain', viewers_mult: 0.5, tips_mult: 0, to_channel: false, cut: 0, tags: ['house:curtain'] } as const
/** 館方授權的素材標籤 */
export const HOUSE_TAG = 'house:curtain'

type AnyHook = (name: string, payload: unknown) => Array<{ owner: string; result: unknown }>

/** 現在在直播嗎：條件 live_on 有人註冊而且成立（沒裝 live 是 false）。 */
export function liveOn(k: Kernel, state: GameState): boolean {
  return k.conditions.kinds().includes('live_on') && k.conditions.test({ kind: 'live_on' }, { state, stats: k.stats, timeRules: k.timeRules })
}

/** 直播開著、而這一趟還沒記上「開過」：補一筆（沒有就是空的）。 */
export function markLive(k: Kernel, state: GameState, run: Pick<RunRecord, 'live'>): Change[] {
  return run.live !== true && liveOn(k, state) ? [runPatch({ set: { live: true } })] : []
}

/**
 * 掛點 report.before：開播那一份報告（那一拍 live.go 帶的館是 curtain）就記上「開過」——之後馬上提早收播也還算。
 * 別的直播（一般的子網、別的館）不算：看那一拍 data.house。
 */
export function onLiveOpened(state: GameState, draft: Pick<ReportDraft, 'timeline'>): Change[] | undefined {
  const r = readCurtain(state).run
  if (!r || r.over || r.live === true) return undefined
  const go = draft.timeline.find((b) => b.tag === 'live.go')
  return go && isRecord(go.data) && go.data.house === HOUSE.id ? [runPatch({ set: { live: true } })] : undefined
}

/** 這一趟的打賞再乘幾倍：開過內場直播（或結算這一刻直播還開著）是 live_tips_mult，其餘 1。 */
export function liveTipsMult(k: Kernel, state: GameState, rules: Pick<CurtainRules, 'live_tips_mult'>, run: Pick<RunRecord, 'live'>): number {
  return run.live === true || liveOn(k, state) ? rules.live_tips_mult : 1
}

/** 這一趟開過內場直播嗎（結算這一刻直播還開著也算）。 */
export const liveRan = (k: Kernel, state: GameState, run: Pick<RunRecord, 'live'>): boolean => run.live === true || liveOn(k, state)

/**
 * 內場帶：開過內場直播的一趟給一段素材（效果 footage；沒有人註冊就沒有）。類型親密（V53）、帶 house:curtain、品質照結算時場熱的那一段（heatBand 的 0～4 對到 1～5，暫定）。
 * 回傳的變更併進結算那一份報告。
 */
export function tapeFootage(k: Kernel, state: GameState, rules: Pick<CurtainRules, 'tips_edges'>, heat: number, title: string): { changes: Change[]; lines: string[] } {
  if (!k.effects.has('footage')) return { changes: [], lines: [] }
  const quality = Math.min(5, Math.max(1, heatBand(rules, heat) + 1))
  const res = k.effects.resolve([{ kind: 'footage', type: 'intimate', quality, title, tags: [HOUSE_TAG], origin: 'given' }], effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0) return { changes: [], lines: [] }
  return { changes: res.changes, lines: ['館方把你這一場的內場帶交給你：只能上內場直播或簾子後面，想上萬華鏡要過限幅，館拿四成。'] }
}

/** 請 media 記一則內場的紀錄（返場；類型親密、直播、帶館的標籤）：掛點 media.record 沒有人回答就是空的。 */
export function recordLive(k: Kernel, state: GameState, ref: string, label: string): Change[] {
  const out: Change[] = []
  const hint = { type: 'intimate', live: true, consent: 'aware', tags: [HOUSE_TAG] }
  for (const a of (k.hooks.run as unknown as AnyHook).call(k.hooks, 'media.record', { state, source: { kind: 'curtain', ref }, label, hint })) {
    if (Array.isArray(a.result)) out.push(...(JSON.parse(JSON.stringify(a.result)) as Change[]))
  }
  return out
}
