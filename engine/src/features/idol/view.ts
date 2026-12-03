// L6 功能 idol 的畫面資料（dev/work/M5-idol.md「匯出」idolView）：人氣、親衛隊的級與樣子、這一週還能動用幾次、能叫他們做什麼與灰掉的原因。
// 純讀，不改狀態。畫面不自己算規則（CODESCAN 2.8）。

import type { GameState, Kernel } from '../../core'
import { guardBlocks, GUARD_WHAT_NAME } from './guard'
import { singBlocks } from './sing'
import { actorName, guardRow, guardTier, idolRules, isIdol, popularityOf, readIdol, shownThisWeek, usesLeft, usesMax } from './model'

export interface GuardJob {
  id: string
  name: string
  /** 要親衛隊幾級以上 */
  tier: number
  /** 這個工作歸誰做：guard 是這裡的動用（打聽、帶話）、opinion 是輿論戰的開場與水軍（opinion 回答的掛點）、away 是出征（派工那邊接） */
  where: 'guard' | 'opinion' | 'away'
  can: boolean
  /** 灰掉的第一條原因 */
  why: string | null
}

export interface IdolView {
  who: string
  name: string
  idol: boolean
  popularity: number
  /** 親衛隊的級（0～4） */
  tier: number
  /** 下一級的人氣門檻（已經最高級是 null） */
  next_at: number | null
  /** 親衛隊現在的樣子 */
  look: string
  uses: { max: number; used: number; left: number }
  went_too_far: number
  /** 這一週露過面了 */
  shown: boolean
  /** 人氣 60 以上而且這一週沒露面：做過頭的機會多一格 */
  restless: boolean
  /** 做過頭的門檻（規則表 far.unseen_pop）：人氣到這一級以上而且這一週沒露面，機率更高；介面的說明不再寫死 60 */
  far: { unseen_pop: number }
  jobs: GuardJob[]
  /** 唱出來現在行不行與原因 */
  sing: { can: boolean; why: string | null }
}

/** 一個人的偶像面板：who 沒給是主角。 */
export function idolView(k: Kernel, state: GameState, who?: string): IdolView {
  const id = who ?? state.pc ?? ''
  const rules = idolRules(k)
  const idol = readIdol(state)
  const pop = popularityOf(k, state, id)
  const tier = guardTier(k, state, id)
  const row = guardRow(idol, id)
  const shown = shownThisWeek(idol, id)
  const amIdol = isIdol(k, state, id)
  const tierWhy = (need: number): string | null => (tier >= need ? null : `親衛隊要到 ${need} 級（人氣 ${rules.tiers[need - 1]} 以上）。`)
  const jobs: GuardJob[] = [
    ...(['ask', 'errand'] as const).map((what): GuardJob => {
      const why = guardBlocks(k, state, id, what)[0] ?? null
      return { id: what, name: GUARD_WHAT_NAME[what], tier: 1, where: 'guard', can: why === null, why }
    }),
    { id: 'free_army', name: '不花點的水軍（輿論戰）', tier: rules.army.tier, where: 'opinion', can: tier >= rules.army.tier && usesLeft(k, state, id) >= 1 && amIdol, why: tierWhy(rules.army.tier) ?? (usesLeft(k, state, id) < 1 ? '這一週能動用親衛隊的次數用完了。' : amIdol ? null : '只有偶像的親衛隊會替你出水軍。') },
    { id: 'open', name: '開場佔應援圈（輿論戰）', tier: rules.open.tier, where: 'opinion', can: tier >= rules.open.tier && amIdol, why: tierWhy(rules.open.tier) ?? (amIdol ? null : '只有偶像的親衛隊會替你佔應援圈。') },
    { id: 'expedition', name: '出征', tier: 4, where: 'away', can: tier >= 4, why: tierWhy(4) },
  ]
  const singWhy = singBlocks(k, state, { who: id })
  return {
    who: id, name: actorName(state, id), idol: amIdol, popularity: pop, tier,
    next_at: tier >= rules.tiers.length ? null : rules.tiers[tier]!, look: rules.looks[tier] ?? '',
    uses: { max: usesMax(k, state, id), used: row.used, left: usesLeft(k, state, id) }, went_too_far: row.went_too_far, shown,
    restless: pop >= rules.far.unseen_pop && !shown, far: { unseen_pop: rules.far.unseen_pop }, jobs,
    // 唱出來：沒有選片時多一條「要選一支片」是正常的，畫面只看技能與簽約那兩條時用 can
    sing: { can: singWhy.length === 0, why: singWhy[0] ?? null },
  }
}
