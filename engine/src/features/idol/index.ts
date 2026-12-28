// L6 功能：偶像——人氣（每個人一條的量表）怎麼漲怎麼掉、親衛隊（人氣的四個門檻、每週動用的次數、做過頭）、握手會（公演那一集的加開）、
// 輿論戰的開場與一次不花點的水軍、唱出來（M5-idol）
// （MEDIA 9.2～9.4、4.3a；OPINION 第 2、6 節；SKILL_TREES 偶像「預備與日常」；dev/adr/0020 第八節、第十三節、V42、V43；dev/work/M5-idol.md）。
//
// 接上核心的地方：
//   內容  idol_rule（規則表，overridable；id: default；model.ts 的 DEFAULT_IDOL_RULES）
//   量表  popularity（人氣；0～100、起始 0、照人記、AI ±3）：同名的效果與條件自動有
//   效果  guard_use { who?, what }（動用一次親衛隊，會擲做過頭）、guard_bonus { who?, amount }（這一週多幾次）：都只有內建的能用（ai: false）；條件 guard_tier { who?, min?, max? }
//   變更  idol.guard、idol.shown、idol.week（ops.ts）
//   掛點（回答，不 import 別的功能）  channel.episode（公演的握手會）、opinion.open（開場佔應援圈、風向 +1）、opinion.passives（free_army）、away.jobs（出征 guard_march，march.ts）；問 media 的 media.materials、media.spend（唱出來，how 'sing'）
//   掛鉤  game.new（空的狀態）、time.passed（順序 11：週一 06:00 的結算）、activity.end（live：露面與人氣；opinion、face.opinion：不花點的水軍扣次數）、report.before（開一集：露面）
//   狀態  state.ext.idol：形狀見 model.ts 的 IdolState；只經由 idol.* 變更寫
// 報告：idol.guard（動用：打聽、帶話；做過頭帶觸發點 guard_trouble）、idol.weekly（kind downtime）、idol.sing（唱出來；kind broadcast）。
// 對外：idolView、guardTier、useGuard、guardBlock、singOut、singBlock、singers。
//
// 不碰別的功能：不讀別的功能的 state.ext；別人的數字只經由量表、k.effects、k.conditions、k.content；聲援、動員、召集、公演、巨蛋是技能（V42）；
// 簽約與畢業、隊長、和別的親衛隊競爭、握手會的事件內容都不在這裡（出征只回答 away.jobs，錢與結算是 away 的）。

import type { Feature, Kernel } from '../../core'
import { defineMeters, installConditions, installEffects } from './effects'
import { installHooks } from './hooks'
import { installOps } from './ops'
import { weeklyDrafts } from './weekly'
import { EXT, OWNER, RULE_KIND, blankIdol, idolValue, ruleProblems } from './model'

export { GUARD_WHATS, GUARD_WHAT_NAME, districtFaction, guardBlock, guardBlocks, guardLimits, planGuard, useGuard } from './guard'
export type { GuardInput, GuardPlan, GuardWhat } from './guard'
export { singBlock, singBlocks, singNumbers, singOut, singers } from './sing'
export type { SingInput } from './sing'
export { HANDSHAKE_OPTION, episodeAnswer, freeArmyUsed, handshakeNumbers, openAnswer, passivesAnswer, pickIdol } from './hooks'
export { MAX_CATCH_UP, settleWeek, weeklyDrafts } from './weekly'
export { MARCH_ID, marchAnswer, marchIdol } from './march'
export { idolView } from './view'
export type { GuardJob, IdolView } from './view'
export {
  DEFAULT_IDOL_RULES, EXT as IDOL_EXT, GUARD_ACTION as IDOL_GUARD_ACTION, OWNER as IDOL_OWNER, POPULARITY as IDOL_POPULARITY, RULE_KIND as IDOL_RULE_KIND, SING_ACTION as IDOL_SING_ACTION,
  TROUBLE_TRIGGER as IDOL_TROUBLE_TRIGGER, WEEKLY_ACTION as IDOL_WEEKLY_ACTION,
  blankIdol, guardRow, guardTier, idolRules, idolTier, isIdol, popularityOf, readIdol, shownThisWeek, tierOfPopularity, usesLeft, usesMax,
} from './model'
export type { GuardRow, IdolRules, IdolState } from './model'

export const idolFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    defineMeters(k)
    installOps(k)
    installEffects(k)
    installConditions(k)
    installHooks(k, OWNER)

    k.hooks.on('game.new', OWNER, () => [{ op: 'ext', key: EXT, value: idolValue(blankIdol()) }])

    // 每週的結算（順序 11：帳單 10 之後）
    k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
      const drafts = weeklyDrafts(k, state, from, to)
      return drafts.length > 0 ? drafts : undefined
    }, 11)
  },
}
