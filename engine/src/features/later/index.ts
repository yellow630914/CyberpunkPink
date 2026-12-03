// L6 功能：延遲的世界結果與動態牆的貼文（M6-later；DATA 第 4 節；NPC_SYSTEM 9.1、9.2；MEDIA 13.2；dev/adr/0021 第五節、W39～W44）。
//
// 接上核心的地方：
//   內容  later_rule（規則表，overridable；id: default；passerby 路人的名字表、feed_max 存檔留幾則、knows_affinity）
//   效果  later（排一筆延遲的結果；ai: false）、feed（排一則貼文；ai: false）：effects.ts
//   掛鉤  time.passed（順序 18：NPC 16 之後、導演 20 之前）：到時間的每一筆各生效一次（fire.ts）
//   掛點  social.feed（social 宣告、later 回答）：到時間而且 audience 成立的貼文（feed.ts）
//   狀態  state.ext.later = { queue, posts, seq }：只經由效果與生效那一份報告寫（ext 變更）；排程跟著報告回退
// 報告：later.fire（kind downtime；有東西生效時一份）。
// 對外：laterOf、pendingLater、fireDraft、visiblePosts、laterRules。
//
// 不碰別的功能：生效時的 life、state、event 走別的功能註冊的效果 npc_news、npc_state、event_seed（有人註冊才給）；旗標用核心的 flag；
// 親密度只有 repeat_days 的 effects 收（affinity）；名冊只問條件 in_roster；不讀別人的 state.ext。
// 文字槽：貼文的 AI 改寫用 social 已經宣告的 feed_text（貼文 id 是 later:p<序號>），later 不另外宣告。

import type { Feature, GameState, Kernel } from '../../core'
import { registerEffects } from './effects'
import { fireDraft } from './fire'
import { visiblePosts } from './feed'
import type { FeedPost, LaterRow, LaterState } from './model'
import { OWNER, RULE_KIND, readLater, ruleProblems } from './model'

export { fireDraft } from './fire'
export { personKnown, withPost } from './effects'
export { visiblePosts } from './feed'
export {
  DEFAULT_LATER_RULES, EXT as LATER_EXT, FIRE_ACTION as LATER_FIRE_ACTION, MAX_FIRES as LATER_MAX_FIRES, MAX_QUEUE as LATER_MAX_QUEUE, OWNER as LATER_OWNER, RULE_KIND as LATER_RULE_KIND,
  blankLater, conditionsOf as laterConditionsOf, laterRules, readLater, slotStartMinutes,
} from './model'
export type { Audience as LaterAudience, FeedAs as LaterFeedAs, FeedPost as LaterFeedPost, FeedSpec as LaterFeedSpec, LaterRow, LaterRules, LaterState } from './model'

/** 排的記錄與貼文（給測試與除錯；畫面不看內容）。回傳的是複製的。 */
export const laterOf = (state: Pick<GameState, 'ext'>): LaterState => readLater(state)
/** 還沒生效的（照時間、序號排好；給測試與除錯）。 */
export const pendingLater = (state: Pick<GameState, 'ext'>): LaterRow[] => readLater(state).queue.sort((a, b) => a.at - b.at || a.seq - b.seq)
/** 存檔裡留著的貼文（包含還沒到時間的；給測試與除錯）。 */
export const allPosts = (state: Pick<GameState, 'ext'>): FeedPost[] => readLater(state).posts

export const laterFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    registerEffects(k)

    k.hooks.on('time.passed', OWNER, ({ state, to }) => {
      const draft = fireDraft(k, state, to)
      return draft ? [draft] : undefined
    }, 18)

    k.hooks.on('social.feed', OWNER, ({ state, since }) => {
      const posts = visiblePosts(k, state, since)
      return posts.length > 0 ? posts : undefined
    })
  },
}
