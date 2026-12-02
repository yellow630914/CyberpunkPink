// 修正（OPINION 的被動）的讀法：開戰時問回來的被動存在 war.passives，這裡把它們的 mods 照種類取出來。
// 每一筆修正可以帶 when（和對手行動的 when 同一套文法，不能用 can_capture）：現在不成立就不算。純函式、不改任何東西。

import type { OpMod, OpModKind, OpPassive } from './hooks'
import type { War } from './model'
import { CELLS, MARK_WAR } from './model'
import type { WhenVars } from './when'
import { whenHolds } from './when'

/** 讀修正要知道的環境：現在的公信力（沒有量表當 50）。 */
export interface Env {
  cred: number
}
export const DEFAULT_ENV: Env = { cred: 50 }

/** when 看得到的數字（can_capture 在修正裡一律是 0）。 */
export function modVars(w: War, env: Env): WhenVars {
  let you = 0
  let foe = 0
  for (const c of CELLS) {
    const s = (w.topic.scores[c] ?? 0) + (w.bonus[c] ?? 0)
    if (w.cells[c].owner === 'you') you += s
    else if (w.cells[c].owner === 'foe') foe += s
  }
  return { round: w.round, wind: w.wind, voice: w.voice.foe, your_voice: w.voice.you, score_gap: foe - you, can_capture: 0, hand: w.hand.length, cred: env.cred }
}

/**
 * 這一筆被動現在算不算：不是姿態類的一律算；姿態類的看這個人現在開的是不是它（戰役的 stances）。
 * 還沒有戰役（stances 沒給：編輯台選項、帶料）看被動自己標的 open（開戰那一刻開著的姿態）。
 */
export const stanceOn = (p: Pick<OpPassive, 'stance' | 'actor' | 'open'>, stances?: Readonly<Record<string, string>> | null): boolean =>
  p.stance === undefined || (stances ? stances[p.actor ?? ''] === p.stance : p.open === true)

/** 戰役裡現在算數的被動（姿態類的只算開著的）。 */
export const livePassives = (w: Pick<War, 'passives' | 'stances'>): OpPassive[] => w.passives.filter((p) => stanceOn(p, w.stances))

/** 一串被動裡這一種修正的每一筆。有 when 的要給 vars 才算得出來（沒給就不算；開戰之前還沒有戰役，bring 與編輯台選項只看沒有 when 的）。stances 是戰役裡現在開著的姿態。 */
export function passiveMods(passives: readonly OpPassive[], kind: OpModKind, vars: (() => WhenVars) | null, stances?: Readonly<Record<string, string>> | null): OpMod[] {
  const out: OpMod[] = []
  let at: WhenVars | null = null
  for (const p of passives) {
    if (!stanceOn(p, stances)) continue
    for (const m of p.mods ?? []) {
      if (m.kind !== kind) continue
      if (m.when !== undefined) {
        if (!vars) continue
        at ??= vars()
        if (!whenHolds(m.when, at)) continue
      }
      out.push(m)
    }
  }
  return out
}

/** 這一種修正現在成立的每一筆。 */
export const modsOf = (w: War, kind: OpModKind, env: Env = DEFAULT_ENV): OpMod[] => passiveMods(w.passives, kind, () => modVars(w, env), w.stances)

export const modSum = (w: War, kind: OpModKind, env: Env = DEFAULT_ENV): number => modsOf(w, kind, env).reduce((s, m) => s + (m.amount ?? 0), 0)
export const modHas = (w: War, kind: OpModKind, env: Env = DEFAULT_ENV): boolean => modsOf(w, kind, env).length > 0

/** 效果 mark 的旗標現在有沒有立著：記在這一回合的，或記到整場結束的（scope: war）。 */
export const markOn = (w: Pick<War, 'marks' | 'round'>, key: string): boolean => w.marks[key] === w.round || w.marks[key] === MARK_WAR
