// L6 功能 idol 的出征（MEDIA 9.3「人氣 80：出征，當成一次派工，不必付錢」；dev/adr/0020 第八節；dev/work/M5-away.md「要做的」5）。
// 回答 away 宣告的掛點 away.jobs（不 import away，掛點用字串名字、回答的型別在這裡自己寫一份）：
//   主角或隊伍裡有偶像、而且親衛隊四級（人氣 80）時，對名冊上任何一個人多回一件 guard_march：不拿出場費（free）、錢照小委託同級（like: 'small_gig'，等級是主角現在接得到的最高等級）。
//   問的那個人是偶像本人不回。這一週親衛隊的動用次數用完了就回 block（列出來、灰掉）。
//   用了扣一次動用次數：派工的報告（away.assign）那一拍帶 owner、job、ref（偶像的 id），report.before 時併進 idol.guard（hooks.ts）。
// 讀法（暫定）：「當成一次派工，不必付錢」＝這一週多一件不拿出場費的事可以派；錢還是照等級進帳（不是「派了不收錢」）。叫回來不退次數。

import type { GameState, Kernel } from '../../core'
import { repGrade } from '../../core'
import { guardLimits } from './guard'
import { actorName, guardTier, idolRules, isIdol, popularityOf } from './model'

export const MARCH_ID = 'guard_march'
/** 出征的錢照 away 的哪一件內建的事算（away 不在或沒有這一筆就用回答給的 pay：0） */
const MARCH_LIKE = 'small_gig'

interface MarchAsk { state: GameState; who: string }
interface MarchAnswer {
  id: string
  owner: string
  name: string
  skills: string[]
  grade: number
  pay: number
  like: string
  free: true
  ref: string
  block?: string
}

/** 出征的偶像：主角或隊伍裡親衛隊四級以上的偶像裡人氣最高的一個（同分取先列的）；沒有是 null。 */
export function marchIdol(k: Kernel, state: GameState): string | null {
  const need = idolRules(k).tiers.length
  let best: string | null = null
  let bestPop = -1
  for (const who of [...new Set([...(state.pc ? [state.pc] : []), ...state.party])]) {
    if (!Object.hasOwn(state.actors, who) || !isIdol(k, state, who) || guardTier(k, state, who) < need) continue
    const pop = popularityOf(k, state, who)
    if (pop > bestPop) { best = who; bestPop = pop }
  }
  return best
}

export function marchAnswer(k: Kernel, ask: MarchAsk): MarchAnswer[] | undefined {
  const { state } = ask
  const idol = marchIdol(k, state)
  if (!idol || ask.who === idol) return undefined
  const block = guardLimits(k, state, idol)[0]
  return [{
    id: MARCH_ID, owner: 'idol', name: `${actorName(state, idol)}的親衛隊出征`, skills: ['streetwise', 'perform'],
    grade: Math.max(1, Math.min(5, repGrade(k, state))), pay: 0, like: MARCH_LIKE, free: true, ref: idol,
    ...(block ? { block } : {}),
  }]
}
