// L6 功能 later 的動態牆（M6-later；MEDIA 13.2 節；DATA 第 4 節 feed；dev/adr/0021 W39、W40）：回答 social 宣告的掛點 social.feed。
// 純函式、只讀：不改任何狀態（呼叫前後逐位元組相同）。
//   出現：at <= 現在，而且 audience 成立（knows＝主角對他的親密度 >= knows_affinity，或他在名冊上；district＝主角現在在那一區；兩個都寫要兩個都成立）
//   內容篩選：帶被關掉的標籤的不出現；adult 的只留一句氛圍（回答帶 adult，social 換成固定的那一句）
//   路人（who: passerby）：沒有角色 id，名字在排的那一刻抽好（名字表 later_rule.passerby、固定亂數），這裡接在 text 前面（FeedAnswer 沒有名字欄）
// 貼文的字是底稿：AI 開著時由 social 的文字槽 feed_text 改寫成那個人的口氣（只改措辭、不超過 60 字、不加進沒有的事；social 已經宣告並處理，later 不重複宣告）。

import type { GameState, Kernel } from '../../core'
import { meterOf, tagsAllowed, toMinutes } from '../../core'
import type { FeedPost } from './model'
import { laterRules, readLater } from './model'

/** 這個人主角認識（W39 knows）：親密度到門檻，或在名冊上（條件 in_roster 有人註冊才問）。 */
function knows(k: Kernel, state: GameState, who: string, threshold: number): boolean {
  if (k.meters.has('affinity') && who !== state.pc && meterOf(k, state, 'affinity', who) >= threshold) return true
  if (k.conditions.kinds().includes('in_roster')) {
    try {
      return k.conditions.test({ kind: 'in_roster', who }, { state, stats: k.stats, timeRules: k.timeRules })
    } catch {
      return false
    }
  }
  return false
}

function audienceOk(k: Kernel, state: GameState, post: FeedPost, threshold: number): boolean {
  const a = post.audience
  if (!a) return true
  if (a.knows !== undefined && !knows(k, state, a.knows, threshold)) return false
  if (a.district !== undefined && (state.location as { district?: unknown }).district !== a.district) return false
  return true
}

/** 現在看得到的貼文（social.feed 的回答）。since 是 social 往回看的起點（總分鐘）。 */
export function visiblePosts(k: Kernel, state: GameState, since: number): Array<{ id: string; at: number; who?: string; source: 'party' | 'witness'; text: string; adult?: boolean }> {
  const now = toMinutes(state.time)
  const threshold = laterRules(k).knows_affinity
  const out: Array<{ id: string; at: number; who?: string; source: 'party' | 'witness'; text: string; adult?: boolean }> = []
  for (const p of readLater(state).posts) {
    if (p.at > now || p.at < since) continue
    if (!tagsAllowed(state.rules, p.tags)) continue
    if (!audienceOk(k, state, p, threshold)) continue
    const passerby = p.who === 'passerby'
    out.push({
      id: `p${p.seq}`, at: p.at, ...(passerby ? {} : { who: p.who }), source: p.as,
      text: passerby && p.name ? `${p.name}：${p.text}` : p.text, ...(p.adult ? { adult: true } : {}),
    })
  }
  return out
}
