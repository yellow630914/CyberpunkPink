// L6 功能：社交媒體——追蹤、用素材或片發文（算式照 MEDIA 13.1）、每週的轉換與流失、一面只有氛圍數字的動態牆（M5-social）
// （MEDIA 第 10 節、13 節、2.1 節；SERIES 5.3 節；LEWD_SYSTEM 第 5 節；dev/adr/0020 第四節、第十三節、V29、V30、V54；dev/work/M5-social.md）。
//
// 接上核心的地方：
//   內容  social_rule（規則表，overridable；id: default；model.ts 的 DEFAULT_SOCIAL_RULES；動態牆的來源對照表與路人的名字表 feed.passerby 也在裡面）
//         feed_template（動態牆的路人模板，不可蓋；template.ts：on、as、text、where、requires、weight、tags；沒有自己寫 feed 的報告在動態牆上的那一句）
//   量表  followers（追蹤，0 起、沒有上限；AI 一件事最多現值的 2%、最少 20）：同名的效果與條件自動有
//   變更  social.post、social.week（ops.ts；social.post 多帶 today：這一天已經算過的人、勢力、人氣、閒話）
//   判讀  post_take（take.ts；AI 對每個被提到的人與勢力從清單挑數字，AI 關著照素材種類的固定表）
//   掛點  social.feed（宣告並問：動態牆多的貼文；之後的線索池、npcs 回答）；問 media 的 media.spend（how 'post'；帶 blur，回答多 consent）
//   掛鉤  game.new（空的狀態）、time.passed（順序 11：週一 06:00 的結算）、log.keep（動態牆往回看的那幾天的報告不封存；M7-log-memory）
//   狀態  state.ext.social：形狀見 model.ts 的 SocialState；只經由 social.* 變更寫
// 報告：social.post（kind broadcast）、social.weekly（kind downtime）。
// 對外：postPreview、postBlock、post、postTake、postTakeText、postSources、socialView、feedView。
//
// 發文的後果（M7-post-social；ADR 0026，數字暫定）：發一篇文會動被提到的人的親密度（擅自發布另扣親密度與忠誠，media 判）、勢力的敵對值與聲望、偶像的人氣，
// 也可能放出一則閒話（核心的 state.buzz，只有字）。AI 開著時由判讀 post_take 對每一欄挑一個數字；AI 關著照素材種類查規則表 social_rule.take。每個人與勢力一天只算第一篇，
// 親密度只在 −49～39 之間推、敵對值往上推到 59 為止。打碼：人與勢力都不受影響、不放閒話、不算擅自發布。預覽（postPreview 的 take）與發文用同一份計算。
// 動態牆的「城市傳聞」就是傳到主角所在那一區的閒話。不給街頭信譽、不動公信力。
//
// 不碰別的功能：不讀別的功能的 state.ext；用料只走 media.spend；別人的量表（subs、reco、credibility、popularity、fame、affinity、loyalty、hostility、standing）只經 meterOf、
// meterPushWithin、效果 subs、fame 與量表的同名效果先問有沒有人註冊；名冊與認識只問條件 in_roster、knows；閒話只經效果 buzz 與核心的 buzzView。
// AI（M5-ai-media；ai.ts）：兩個文字槽 post_text（貼文的正文與留言）、feed_text（動態牆的字，快取在 state.ext.social.feed_text）只換字；判讀 post_take 只挑清單裡的數字。

import type { Feature, Kernel, MeterDef } from '../../core'
import { ContentError } from '../../core'
import { meterEffectDef, meterOf } from '../../core'
import { installAi } from './ai'
import { feedReportIds } from './feed'
import { TEMPLATE_KIND, templateConditionProblems, templateProblems } from './template'
import { installOps } from './ops'
import { weeklyDrafts } from './weekly'
import { blankSocial, EXT, FOLLOWERS, OWNER, RULE_KIND, ruleProblems, socialRules, socialValue } from './model'

export { FEED_SLOT as SOCIAL_FEED_SLOT, FEED_TEXT_MAX, POST_SLOT as SOCIAL_POST_SLOT, POST_TEXT_MAX, REMARK_LINE_MAX, feedFillRefs } from './ai'
export { FEED_TEXT_KEEP, REMARK_MAX, REMARK_PER_LIKES, remarkCount } from './model'
export { feedView } from './feed'
export { PLAIN_NAMES, nameSaid, withoutPlain } from './plain'
export type { FeedPost } from './feed'
export { TEMPLATE_AS as FEED_TEMPLATE_AS, TEMPLATE_KIND as FEED_TEMPLATE_KIND, TEMPLATE_TEXT_MAX as FEED_TEMPLATE_TEXT_MAX } from './template'
export type { FeedTemplate } from './template'
export { NO_LIBRARY as SOCIAL_NO_LIBRARY, TAG_OFF as SOCIAL_TAG_OFF, fameGain, post, postBlock, postPreview, postSources, sourceOf } from './post'
export type { FameGain, PostPreview } from './post'
export { POST_TAKE_INTENT, fixedTone, postTake, postTakeText } from './take'
export type { TakeBuzz, TakeConsent, TakeLine, TakeOpts, TakePlan, Tone } from './take'
export { settleWeek, weeklyDrafts } from './weekly'
export { socialView } from './view'
export type { SocialView } from './view'
export {
  DEFAULT_FEED_SOURCES, DEFAULT_SOCIAL_RULES, EXT as SOCIAL_EXT, FEED_SOURCES, FOLLOWERS as SOCIAL_FOLLOWERS, OWNER as SOCIAL_OWNER, POST_ACTION as SOCIAL_POST_ACTION, RULE_KIND as SOCIAL_RULE_KIND,
  WEEKLY_ACTION as SOCIAL_WEEKLY_ACTION, blankSocial, channelIndex, engagement, fameIndex, firstSentence, numbersOf, popularityOf, postText, readSocial, socialRules, todayOf,
} from './model'
export type { FeedAnswer, FeedAs, FeedRow, FeedSource, Numbers as SocialNumbers, Part as SocialPart, Post as SocialPost, SocialRules, SocialState, Source as SocialSource, TakeCell, TakeRules, Today as SocialToday } from './model'

const money = (n: number): string => n.toLocaleString('en-US')

export const socialFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 動態牆的路人模板（0cs-7A；template.ts；不可蓋）
    k.content.defineKind({ kind: TEMPLATE_KIND, owner: OWNER, validate: templateProblems })

    // 追蹤：AI 一件事合計最多現值的 ai_followers.pct %（最少 min）。同名的效果自己註冊（上限看現值算）：要在 k.meters.define 之前
    const followers: MeterDef = { kind: FOLLOWERS, owner: OWNER, name: '追蹤', min: 0, max: Infinity, start: 0, keyed: 'none', cap: { down: 20, up: 20 }, ownEffect: true }
    const base = meterEffectDef(followers, k.meters)
    k.effects.register({
      ...base,
      owner: OWNER,
      budget(e, ctx) {
        const b = base.budget?.(e, ctx)
        if (!b) return null
        const rules = socialRules(k)
        const cap = Math.max(rules.ai_followers.min, Math.floor((meterOf(k, ctx.state, FOLLOWERS) * rules.ai_followers.pct) / 100))
        return {
          ...b, min: -cap, max: cap,
          notice: (to) => (b.amount > 0
            ? (to === 0 ? `一次最多讓追蹤增加 ${money(cap)} 人，這一筆沒有再算。` : `一次最多讓追蹤增加 ${money(cap)} 人，實際增加了 ${money(to)} 人。`)
            : (to === 0 ? `一次最多讓追蹤減少 ${money(cap)} 人，這一筆沒有再算。` : `一次最多讓追蹤減少 ${money(cap)} 人，實際減少了 ${money(-to)} 人。`)),
        }
      },
    })
    k.meters.define(followers)

    installOps(k)
    installAi(k)

    k.hooks.on('game.new', OWNER, () => [{ op: 'ext', key: EXT, value: socialValue(blankSocial()) }])

    // 動態牆照報告一則一則讀往回 feed.days 天（feed.ts）：這段期間的報告整理日誌時先不封存（M7-log-memory；dev/adr/0034 第二節）
    k.hooks.on('log.keep', OWNER, ({ state }) => feedReportIds(k, state))

    // 每週的結算（順序 11：帳單 10 之後）
    k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
      const drafts = weeklyDrafts(k, state, from, to)
      return drafts.length > 0 ? drafts : undefined
    }, 11)
  },

  // 路人模板的 requires 條件寫得對不對（條件登錄表齊了才查）
  ready(kernel) {
    const problems = templateConditionProblems(kernel as Kernel)
    if (problems.length > 0) throw new ContentError(problems)
  },
}
