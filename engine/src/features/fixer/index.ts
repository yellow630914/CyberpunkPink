// L6 功能：中間人與委託的前兩拍與出發（FIXER 第 1、2 節；COMMISSIONS 2.3、第 4 節；LIFE 1.1 節；CORE_RULES 第 8 節；UI 7.1、7.2 節；
// dev/adr/0016 第三節與 G18；dev/work/M2-fixer.md）。
//
// 中間人手上有今天的委託（向掛點 fixer.offers 拿，委託的生成與特殊任務回答）、簡報、三種付法、接案前的一輪交涉；接了案之後踩點（五種手段，
// 揭開未知清單）、買情報；出發時這份報告開委託副本（活動 commission），帶著踩到的東西。副本做完或失敗只把手上那一件標起來（錢、信譽在 M2-fixer-pay）。
//
// 接上核心的地方：
//   內容  fixer（中間人）、fixer_rule（id: default，蓋掉內建的規則數字）
//   量表  rep（街頭信譽：0～100、AI ±3）；同名的效果與條件核心自動有。衍生數值 rep_grade（用核心的 repTierOf 與 gradeOfRepTier）
//   掛點  fixer.offers（這個功能宣告，生成委託的功能回答）；activity.end（kind commission、origin.by 是自己）
//   變更  fixer.take、fixer.status、fixer.depart（出發過的記號）、fixer.drop、fixer.table、fixer.scout、fixer.reveal
//   效果  scout_reveal { job?, cat?, count? }：替手上的一件委託揭開未知；job 寫委託的 id 或它的副本的 id；沒寫：人在副本裡是正在做的那一件（不是中間人的委託就不揭），不在副本裡是最近接的那一件
//   報告  fixer.accept、fixer.haggle、fixer.scout、fixer.buy_intel、fixer.go、fixer.drop（kind gig）
// 召集與入帳（M2-fixer-pay；hire.ts、pay.ts）：
//   變更  fixer.hire、fixer.unhire、fixer.bond_fail（請人與退人、靠交情失敗）、fixer.pend、fixer.settle（副本交回來之後等著結算的事）
//   報告  fixer.hire、fixer.unhire、fixer.payout（kind gig）
//   掛鉤  activity.end（commission）：做完或失敗記下 pending、撤退記下 retreat；report.after：有 pending 就接著提交 fixer.payout；
//         rewind.keep：撤退回到進副本之前之後，把請的人全退掉（付出去的錢回來、busy 拿掉、借來的人移除）
//   規則  fixer_rule 多：rating_bonus、rep_same／rep_higher／rep_lower／rep_top／rep_failed／rep_abandon_early／rep_abandon（街頭信譽，見 rep.ts）、borrow_base、borrow_mult、boss_shares、aux_max、bond_*、trip_*（見 model.ts 的 FixerRules）
//   讀別人的：衍生數值 roster_fee（沒有人註冊當 0）、條件 in_roster、has_favor、變更 favor.spend、效果 owed、owed_to_pc、cash、cred、rep、hostility、loyalty、affinity（沒有人註冊就略過）
// 委託的生成（M2-commission-gen；gen.ts）：
//   內容  commission_type（模板）、commission_modifier（詞條）、commission_link（常見的連動）；規則放在 commission_rule/default 的另一部分（reward_range、scales_by_tier、encounters）
//   掛點  回答自己宣告的 fixer.offers：每個中間人每天三件，seed 是「中間人／日子／第幾件」；有人註冊 enemy_pick 時挑不到敵人的組合重抽（最多三次），還是不行少給一件
//   對外  generate、generateTrace、offersFor、eligibleTypes、genProblems（載入之後查模板，ready 時一起查）
//   生成的副本寫 block（中間人那一塊街區，go 會檢查）、詞條帶的 alert_start（go 併進警戒的起始值）
// 內海面（M3-fixer-net；gen.ts、scout.ts、board.ts；dev/adr/0018 第九節、N16）：
//   模板  commission_type 多選填的 net: { facility?, objectives?, airgap?, lace? }；階段的面列了 net 就生成內海那一面（layer、lace、facility、encounter、強攻加潛行加連動開的路、
//         主面是內海時最後一個階段的 objective、airgap 的機率把決定性的面加 locked_by 並讓前面一個階段只開現實給鑰匙連動）；沒有人登記 face.net 時主面是內海的類型抽不到
//   規則  fixer_rule 多（另放 DEFAULT_FIXER_NET_RULES、fixerNetRules 讀；資料檔之後由 M3-data-rules 補）trace_start: { noted, wanted, scout_alert }、net_layers（內海階段數 → 各用哪一層）、net_branch_skills（內海潛行分支看哪幾項基本功）
//   出發  go 算 setup.trace_start：目標勢力的敵對值（問條件 hostility_tier：記名以上 noted、通緝 wanted；委託有內海階段才算）與踩點驚動的取最高的；traceStartOf 是同一個算法
//   未知  內海階段多蕾絲、守備、路的未知（UnknownItem.face 標 net；scoutView 的 UnknownRow.face 照面標出來）；簡報 BoardRow.net 給「主面是內海」的一句話與「要有甲板」的提醒（衍生數值 deck_grade）
// 輿論面（M5-fixer-opinion；opinion.ts、gen.ts、scout.ts、board.ts；dev/adr/0020 第六節）：
//   模板  commission_type 多選填的 opinion: { topic_kind, scores?, target_cell?, types?, from_links?, base?, results? }（主面是輿論的類型一定要寫；decisive 可以不寫）與 stream_goals（直播目標的候選）；
//         階段的面列了 opinion、類型有 opinion 欄、世界裡有人登記 face.opinion 才生成輿論面；沒有登記或類型沒有欄位時每個階段的輿論選項拿掉（主面是輿論的類型因此抽不到）
//   生成  faces.opinion：{ branches（assault、模板的 talk、連動開的路、踩點開的路；沒有潛行）、rounds（最後一個階段 6、其餘 4）、gives、opponent?（主面是輿論時前面的短戰蓋較低的強度）}；
//         副本的 opinion_setup：topic（id tp_<委託 id>、kind、rounds、scores、involves：攻方是目標勢力、守方〔滅火、洗白〕是委託人 commission.employer，沒有委託人退回目標勢力）、
//         opponent（pr_opponent 有 faction 是目標勢力的就用它的 id，沒有 pr_generic；強度＝等級表 I～II 1、III～IV 2、V 3，大型 +1 上限 3，短戰 −1 下限 1）、base、from_links（只留拿得到的連動）；
//         links 多 op_major／op_minor／op_lost（模板的 results 有寫才放）；stream_goals（模板有候選、世界裡有人定義 stream_goal 才寫，一到三個）
//   規則  fixer_rule/default 的 opinion 欄（DEFAULT_FIXER_OPINION_RULES、fixerOpinionRules 讀；資料檔由 M5-data-rules 補）：strength、large_plus、short_minus、strength_min／max、rounds、short_rounds、
//         presets（OPINION 3.2 的四列分數）、kind_scores（每一型挑哪幾列）、kind_types、scout_open、stream_goals
//   踩點  輿論階段多對手與強度（守備那一類，UnknownItem.face 標 opinion）、整件委託一項議題哪幾格值錢（目標那一類）、可能多一條踩點開出來的路（open 聲量）；簡報 BriefView.main_hint 寫「可以帶素材或片進去」
//   亂數  這一批的抽籤各用自己的用途字串（commission_gen/<標籤>/opinion/scores、…/opinion/scout、…/stream），沒有輿論面的委託與以前一模一樣
// 報酬欄多的一樣東西（M4-part-sources；board.ts、gen.ts、pay.ts）：
//   掛點  fixer.reward（這個功能宣告，別的功能回答；寫法照 scan.carried）：
//         [{ state, phase: 'offer' | 'payout', fixer, commission: { id, kind?, grade, employer? }, seed, rating? }, RewardExtra | void]
//         RewardExtra = { by, label, cash_pct?, effects }：label 是簡報報酬欄多的那一句、cash_pct（0～1）只在 offer 看、effects 結算時用內建的來源跑
//   offer  offersFor 每生成一件問一次（游標固定在 0 的狀態、那一件的 seed）；第一個格式合格的回答算：offer.extra 存下、reward 乘 cash_pct（四捨五入到十位）。別的功能經 fixer.offers 給的委託不問，可以自己帶 extra
//   接案  Terms.extra 抄過來；BriefView、BoardRow 帶 extra_label；交涉加價加在乘過之後的數字上；三種付法照舊只算現金的那一部分
//   結算  做完（done）：terms.extra 逐個跑 effects（沒給成多一句「<label>這一次沒有給成。」）；沒有 terms.extra 就問一次 payout（帶評價），有回答照跑、句子開頭「雇主多給了一樣東西：」、不扣現金。
//         失敗與撤退不給；評價的加成、抽成、分紅都不算這一樣東西；PayoutRecord.extra 記那幾句
// AI（M7-ai-wiring-a；ai.ts）：散文槽 commission_pitch（fixer.accept 宣告）、讀表 commission_gen（accept 的 opts.gen 再驗一次，不合格照模板接；Job.stage_lines）、注入配方的資料種類 commission。
// 這個功能不 import 別的功能：人情、敵對值、街區只經由效果、條件、變更的登錄表（沒有人註冊就不列、不檢查）。
// 對外：board、briefOf、payOptions、haggle、accept、drop、scout、scoutView、buyIntel、intelOptions、scoutedOf、go、readFixer、jobOf、jobsOf；
//   hireOptions、hireBlocks、borrowOption、hire、unhire、splitPreview。

import type { Change, Effect, EffectCtx, Feature, GameState, Kernel, ReportDraft } from '../../core'
import { ContentError, clone, gradeOfRepTier, isRecord, isSafeInt, meterOf, repTierOf } from '../../core'
import type { AuxEntry, AuxFace, Cat, FixerEntry as FixerEntryDef, Job, PayoutRecord, PendingEnd, ScoutEntry, TableEntry } from './model'
import {
  AUX_FACES, CATS, COMMISSION_ACTIVITY, DEGREES, EXT, HIRE_WAYS, KIND, OWNER, REP_METER, RULE_KIND, SCOUT_METHODS, auxList, endsOf, fixerProblems, hiddenUnknowns, jobByRef, jobOf, latestJob, opinionRewardOf, ratingPartsOf, readFixer, ruleProblems, slimJobs,
} from './model'
import { payoutDraft } from './pay'
import { retreatRefund } from './hire'
import { repNonCommissionCeil } from './rep'
import { LINK_KIND, MODIFIER_KIND, TYPE_KIND, genProblems, genWarnings, linkProblems, modifierProblems, offersFor, typeProblems } from './gen'
import { registerFixerAi } from './ai'
import { installPush, pushedFor } from './push'
import { pendingAnswer } from './pending'

export {
  AUX_FACES, AUX_FACE_NAME, FAVOR_SIZE_NAME, HIRE_NAME, HIRE_WAYS, RATING_KEYS, auxList,
  CATS, CAT_NAME, DEFAULT_FIXER_RULES, EXT, KIND, LOCKED_METHODS, OWNER, PAY_KINDS, PAY_NAME, REP_METER, RULE_KIND, SCOUT_METHODS,
  DEFAULT_FIXER_NET_RULES, HOSTILITY_TIER_RECORDED, HOSTILITY_TIER_WANTED, NET_LAYER_IDS,
  abandonRepOf, activeJobs, favorSizeOf, fixerNetRules, fixerProblems, fixerRules, gradeOf, hiddenUnknowns, jobByRef, jobOf, jobsOf, latestJob, methodOf, offerProblems, opinionRewardOf, ratingPartsOf, readFixer, repBlock, ruleProblems, scoutDc, scoutedOf, tableOf,
} from './model'
export { cleanExtra, rewardExtraProblems } from './model'
export type { OnDone, PushedOffer } from './model'
export { ON_DONE_MAX, PUSH_DAYS, PUSH_WHY_MAX, defaultFixer, pushedFor } from './push'
export { pendingAnswer as fixerPending } from './pending'
export type {
  RewardExtra,
  Aux, AuxEntry, AuxFace, FavorSize, HireCost, HireWay, OpinionReward, PayoutRecord, PendingEnd, Rating,
  Cat, CommissionDef, Degree, FixerEntry, FixerNetRules, FixerRules, FixerState, Job, JobStatus, Offer, PayKind, Reveal, ScoutEntry, ScoutMethod, Scouted, TableDay, TableEntry, Terms, UnknownItem,
} from './model'
export { accept, board, boardRow, briefOf, drop, firstFixer, fixerAway, fixerGate, fixerPronoun, fixersHere, haggle, haggledPurpose, netNoteOf, payOptions, rawOffers, revealedStages, unknownLine } from './board'
export type { AcceptOpts, BoardRow, BoardView, BriefStageRow, BriefView, FixerHere, NetNote, PayOption } from './board'
export { buyIntel, buyable, go, goBlock, hasNetStage, intelOptions, scout, scoutBlock, scoutPurpose, scoutView, traceStartOf } from './scout'
export type { IntelOption, IntelWith, MethodRow, ScoutView, UnknownRow } from './scout'
export { auxSetup, bondDc, bondPurpose, borrowOption, borrowPrice, feeOf as hireFeeOf, hire, hireBlocks, hireOptions, retreatRefund, unhire, unhireChanges } from './hire'
export type { HireInput, HireOption } from './hire'
export { CLIENT_UPSET_PART, WALLET_NAME, payoutDraft, splitOf, splitPreview } from './pay'
export { repChanges, repGainOf, repNonCommissionCeil } from './rep'
export type { RepGain, RepRelation } from './rep'
export {
  DEFAULT_FIXER_OPINION_RULES, DEFENDING_KINDS, OPINION_CELLS, OPINION_CELL_NAME, OPINION_KINDS, OPINION_KIND_NAME,
  buildOpinionSetup, fixerOpinionRules, opinionRuleProblems, opinionTemplateProblems, opponentIdFor, opponentStrength, scoresRowOf, valuableCells,
} from './opinion'
export type { FixerOpinionRules, FromLinkTemplate, OpinionBuild, OpinionKind, OpinionSetupDraft, OpinionTemplate, ResultLink } from './opinion'
export {
  DEFAULT_GEN_RULES, GEN_FACES, GEN_RETRIES, GEN_RULE_KIND, GEN_SCALES, LINK_KIND, MODIFIER_KIND, OFFERS_PER_DAY, TYPE_KIND,
  commissionIdOf, eligibleTypes, facesOf, generate, generateTrace, genProblems, genRuleProblems, genRules, genWarnings, linkFaces, linkProblems, mapFitsType, MODIFIER_KINDS, MODIFIER_ON, modifierProblems, offerIdOf, offerSeed, offersFor, registeredFaces, stagePlan, typeProblems, typeShortCode, TYPE_ID_PREFIX,
} from './gen'
export type { DecisiveDef, GenFace, GenOpts, GenRules, GenTrace, LinkEntry, ModifierEffect, ModifierEntry, NetTemplate, StageTemplate, TypeEntry } from './gen'
export type { Split, SplitOutside, SplitSegment, Wallet } from './pay'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

interface RevealEffect extends Effect { job?: string; cat?: Cat; count?: number }

function fixerState(state: GameState) {
  return readFixer(state)
}
const store = (state: GameState, f: ReturnType<typeof readFixer>): void => { state.ext[EXT] = f as unknown as Record<string, unknown> }

/** 一次揭開哪幾項：指定了 ids 就是那幾項；否則是這一類（沒寫是任何一類）裡還沒揭開的前 count 項。 */
function revealTargets(job: Pick<Job, 'unknowns' | 'revealed'>, c: { ids?: string[]; cat?: Cat; count?: number }): string[] {
  if (c.ids) return c.ids.filter((id) => !job.revealed.includes(id))
  return hiddenUnknowns(job, c.cat ? [c.cat] : undefined).slice(0, c.count ?? 1).map((u) => u.id)
}

export const fixerFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    // 委託的紀錄越玩越多：凍結共用，不每步複製（dev/adr/0146）。變更都是整份換掉（store）
    k.sealed.ext(EXT, OWNER)
    // 接委託走 commission_accept：鏈上不寫正文，正文只由散文槽 commission_pitch 寫一次（修掉 narrated 與散文槽「寫兩次」；M7-chains-a）
    k.chainRoutes.route({ action: 'fixer.accept', chain: 'commission_accept', owner: OWNER })
    // 放棄委託、退人：整理委託板，不寫正文、不算一樓（M7-quiet-moves-2）。踩點、買情報、出發、交涉照舊寫
    for (const action of ['fixer.drop', 'fixer.unhire']) k.chainRoutes.route({ action, chain: 'daily', owner: OWNER })
    k.content.defineKind<FixerEntryDef>({ kind: KIND, owner: OWNER, validate: fixerProblems, refs: (e) => (typeof e.backer === 'string' ? [['faction', e.backer]] : []) })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 委託的生成（gen.ts；M2-commission-gen）：模板、詞條、常見的連動是資料；規則放在 commission_rule 的另一部分（commission 的功能只讀它自己的欄位）
    k.content.defineKind({ kind: TYPE_KIND, owner: OWNER, validate: typeProblems })
    k.content.defineKind({ kind: MODIFIER_KIND, owner: OWNER, validate: modifierProblems })
    k.content.defineKind({ kind: LINK_KIND, owner: OWNER, validate: linkProblems })
    // 待處理清單（掛點 pending.list；pending.ts）：做完等入帳的委託、指名委託
    k.hooks.on('pending.list', OWNER, ({ state }) => pendingAnswer(k, state))
    // 回答自己宣告的掛點 fixer.offers：每個中間人每天三件，同一天回答一樣的東西
    k.hooks.on('fixer.offers', OWNER, ({ state, fixer, day }) => {
      // 事件開給主角的指名委託（沒過期的）排在每天的三件前面（push.ts；M7-event-effects）
      const offers = [...pushedFor(state, fixer.id), ...offersFor(k, state, fixer, day)]
      return offers.length > 0 ? offers : undefined
    })

    // 事件開出委託：變更 fixer.push、效果 start_commission（push.ts；M7-event-effects）
    installPush(k)

    // 散文槽 commission_pitch、讀表 commission_gen、資料種類 commission（M7-ai-wiring-a）
    registerFixerAi(k)

    // ---- 街頭信譽 ----
    // 非委託來源（事件、打工、媒體……）的正值最多加到下一階門檻的前一分、不能升階；扣的照扣；玩家明說要而且設定關著的是刻意作弊，不套。
    // 夾值放在這裡（量表的 ceilOf），走效果 rep 進來的來源都一樣（rep.ts）；委託的結算把算好的量帶 final: true，不被它管
    k.meters.define({
      kind: REP_METER, owner: OWNER, name: '街頭信譽', min: 0, max: 100, start: 0, keyed: 'none', cap: { down: 3, up: 3 },
      ceilOf: (state, key) => repNonCommissionCeil(meterOf(k, state, REP_METER, key)),
    })
    k.stats.defineStat({
      id: 'rep_grade', owner: OWNER, name: '街頭信譽的等級',
      base: (state, actor) => (actor === state.pc ? gradeOfRepTier(repTierOf(meterOf(k, state, REP_METER))) : 0),
    })

    // ---- 變更 ----
    k.changes.register<Change & { job: Omit<Job, 'seq'> }>({
      op: 'fixer.take', owner: OWNER,
      validate(state, c) {
        const j = c.job as unknown
        if (!isRecord(j) || !isText(j.id) || !isText(j.fixer) || !isRecord(j.terms) || !Array.isArray(j.unknowns) || !isRecord(j.commission)) return ['job 要是一件手上的委託（id、fixer、terms、unknowns、commission）']
        if (readFixer(state).jobs.some((x) => x.id === j.id)) return [`手上已經有 ${j.id} 這件委託了`]
        return []
      },
      apply(state, c) {
        const f = fixerState(state)
        f.seq += 1
        f.jobs.push({ ...clone(c.job), seq: f.seq } as Job)
        slimJobs(f)
        // 接下的是一件指名的委託：它不再留在板子上
        if (f.pushed) f.pushed = f.pushed.filter((p) => !(p.fixer === c.job.fixer && p.offer.id === c.job.id))
        store(state, f)
      },
      describe: (c) => `手上多了一件委託：${c.job.title}`,
    })

    k.changes.register<Change & { id: string; status: 'done' | 'failed' }>({
      op: 'fixer.status', owner: OWNER,
      validate(state, c) {
        if (c.status !== 'done' && c.status !== 'failed') return ['status 只能是 done 或 failed']
        return jobOf(state, c.id) ? [] : [`手上沒有 ${String(c.id)} 這件委託`]
      },
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.id)!
        j.status = c.status
        store(state, f)
      },
      describe: (c, state) => `委託「${jobOf(state, c.id)?.title ?? c.id}」${c.status === 'done' ? '做完了' : '失敗了'}`,
    })

    // 出發過了的記號（fixer.go 帶；撤退之後還在，放棄的信譽看它：dev/adr/0017 最後一批的補記）
    k.changes.register<Change & { id: string }>({
      op: 'fixer.depart', owner: OWNER,
      validate: (state, c) => (jobOf(state, c.id) ? [] : [`手上沒有 ${String(c.id)} 這件委託`]),
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.id)
        if (j) j.departed = true
        store(state, f)
      },
    })

    k.changes.register<Change & { id: string }>({
      op: 'fixer.drop', owner: OWNER,
      validate: (state, c) => (jobOf(state, c.id) ? [] : [`手上沒有 ${String(c.id)} 這件委託`]),
      apply(state, c) {
        const f = fixerState(state)
        f.jobs = f.jobs.filter((x) => x.id !== c.id)
        store(state, f)
      },
      describe: (c, state) => `放下委託「${jobOf(state, c.id)?.title ?? c.id}」`,
    })

    k.changes.register<Change & { fixer: string; day: number; offer: string; patch: TableEntry }>({
      op: 'fixer.table', owner: OWNER,
      validate(_state, c) {
        const p: string[] = []
        if (!isText(c.fixer)) p.push('fixer 要是中間人的 id')
        if (!isSafeInt(c.day) || c.day < 0) p.push('day 要是日子')
        if (!isText(c.offer)) p.push('offer 要是委託的 id')
        if (!isRecord(c.patch)) p.push('patch 要是物件')
        else {
          if (c.patch.haggle !== undefined && !(DEGREES as readonly unknown[]).includes(c.patch.haggle)) p.push(`patch.haggle 只能是 ${DEGREES.join('、')}`)
          if (c.patch.reward !== undefined && !(isSafeInt(c.patch.reward) && c.patch.reward >= 0)) p.push('patch.reward 要是 0 以上的整數')
          if (c.patch.banned !== undefined && c.patch.banned !== true) p.push('patch.banned 要是 true')
        }
        return p
      },
      apply(state, c) {
        const f = fixerState(state)
        // 別天的桌面沒有用了，順便清掉
        for (const [id, d] of Object.entries(f.table)) if (d.day !== c.day) delete f.table[id]
        const day = f.table[c.fixer] ?? { day: c.day, offers: {} }
        day.offers[c.offer] = { ...day.offers[c.offer], ...clone(c.patch) }
        f.table[c.fixer] = day
        store(state, f)
      },
    })

    k.changes.register<Change & { job: string; entry: ScoutEntry }>({
      op: 'fixer.scout', owner: OWNER,
      validate(state, c) {
        const job = jobOf(state, c.job)
        if (!job) return [`手上沒有 ${String(c.job)} 這件委託`]
        const e = c.entry as unknown
        if (!isRecord(e) || !isSafeInt(e.n) || e.n !== job.scouts + 1) return [`entry.n 要是下一次踩點（第 ${job.scouts + 1} 次）`]
        if (!SCOUT_METHODS.some((m) => m.id === e.method)) return ['entry.method 要是踩點的手段']
        if (!(DEGREES as readonly unknown[]).includes(e.degree)) return [`entry.degree 只能是 ${DEGREES.join('、')}`]
        if (!Array.isArray(e.revealed) || e.revealed.some((id) => !job.unknowns.some((u) => u.id === id) || job.revealed.includes(id as string))) return ['entry.revealed 要是這件委託還沒揭開的未知的 id']
        return []
      },
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.job)!
        j.scouts += 1
        j.revealed.push(...c.entry.revealed)
        j.alert_start = Math.min(100, j.alert_start + (c.entry.alert ?? 0))
        j.trace_start = Math.min(100, j.trace_start + (c.entry.trace ?? 0))
        j.log.push(clone(c.entry))
        store(state, f)
      },
      describe: (c, state) => `踩點：「${jobOf(state, c.job)?.title ?? c.job}」第 ${c.entry.n} 次`,
    })

    k.changes.register<Change & { job: string; ids?: string[]; cat?: Cat; count?: number }>({
      op: 'fixer.reveal', owner: OWNER,
      validate(state, c) {
        const job = jobOf(state, c.job)
        if (!job) return [`手上沒有 ${String(c.job)} 這件委託`]
        if (c.ids !== undefined && !(Array.isArray(c.ids) && c.ids.every((id) => job.unknowns.some((u) => u.id === id)))) return ['ids 要是這件委託的未知的 id']
        if (c.cat !== undefined && !(CATS as readonly unknown[]).includes(c.cat)) return [`cat 只能是 ${CATS.join('、')}`]
        if (c.count !== undefined && !(isSafeInt(c.count) && c.count >= 1 && c.count <= 20)) return ['count 要是 1～20 的整數']
        return []
      },
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.job)!
        j.revealed.push(...revealTargets(j, c))
        store(state, f)
      },
      describe(c, state) {
        const job = jobOf(state, c.job)
        if (!job) return null
        const ids = revealTargets(job, c)
        return ids.length > 0 ? `踩點：揭開了「${job.title}」的${ids.length}項未知` : null
      },
    })

    // ---- 召集與入帳的變更（M2-fixer-pay）----
    k.changes.register<Change & { job: string; face: AuxFace; entry: AuxEntry }>({
      op: 'fixer.hire', owner: OWNER,
      validate(state, c) {
        const job = jobOf(state, c.job)
        if (!job) return [`手上沒有 ${String(c.job)} 這件委託`]
        const e = c.entry as unknown
        if (!(AUX_FACES as readonly unknown[]).includes(c.face)) return [`face 只能是 ${AUX_FACES.join('、')}`]
        if (!isRecord(e) || !isText(e.actor) || !(HIRE_WAYS as readonly unknown[]).includes(e.way) || !isRecord(e.cost)) return ['entry 要是 { actor, way, cost }']
        if (auxList(job).some((x) => x.actor === e.actor)) return [`${e.actor} 已經在這件委託裡了`]
        if ((job.aux[c.face]?.length ?? 0) >= 2) return ['每一面最多請 2 個人']
        return []
      },
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.job)!
        j.aux[c.face] = [...(j.aux[c.face] ?? []), clone(c.entry)]
        if (c.entry.way === 'borrow') j.borrow_n += 1
        store(state, f)
      },
      describe: (c, state) => `請人：${state.actors[c.entry.actor]?.name ?? c.entry.actor} 去${c.face === 'meat' ? '現實' : c.face === 'net' ? '內海' : '輿論'}面`,
    })

    k.changes.register<Change & { job: string; actor: string }>({
      op: 'fixer.unhire', owner: OWNER,
      validate(state, c) {
        const job = jobOf(state, c.job)
        if (!job) return [`手上沒有 ${String(c.job)} 這件委託`]
        return auxList(job).some((x) => x.actor === c.actor) ? [] : [`這件委託沒有請 ${String(c.actor)}`]
      },
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.job)!
        for (const face of AUX_FACES) {
          const left = (j.aux[face] ?? []).filter((x) => x.actor !== c.actor)
          if (left.length > 0) j.aux[face] = left
          else delete j.aux[face]
        }
        store(state, f)
      },
      describe: (c, state) => `退人：${state.actors[c.actor]?.name ?? c.actor}`,
    })

    k.changes.register<Change & { job: string; actor: string }>({
      op: 'fixer.bond_fail', owner: OWNER,
      validate: (state, c) => (!jobOf(state, c.job) ? [`手上沒有 ${String(c.job)} 這件委託`] : isText(c.actor) ? [] : ['actor 要是角色的 id']),
      apply(state, c) {
        const f = fixerState(state)
        const j = f.jobs.find((x) => x.id === c.job)!
        if (!j.bond_failed.includes(c.actor)) j.bond_failed.push(c.actor)
        store(state, f)
      },
    })

    k.changes.register<Change & { entry: PendingEnd }>({
      op: 'fixer.pend', owner: OWNER,
      validate(_state, c) {
        const e = c.entry as unknown
        return isRecord(e) && isText(e.job) && (e.outcome === 'done' || e.outcome === 'failed' || e.outcome === 'retreat') ? [] : ['entry 要是 { job, outcome: done、failed 或 retreat }']
      },
      apply(state, c) {
        const f = fixerState(state)
        f.pending.push(clone(c.entry))
        store(state, f)
      },
    })

    k.changes.register<Change & { job: string; payout?: PayoutRecord }>({
      op: 'fixer.settle', owner: OWNER,
      validate: (_state, c) => (isText(c.job) ? [] : ['job 要是委託的 id']),
      apply(state, c) {
        const f = fixerState(state)
        f.pending = f.pending.filter((x) => x.job !== c.job || x.outcome === 'retreat')
        const j = f.jobs.find((x) => x.id === c.job)
        if (j && c.payout) j.payout = clone(c.payout)
        store(state, f)
      },
    })

    // ---- 效果：替手上的一件委託揭開未知（不花時間、不算踩點的次數）----
    // 不在 EVENTS 2.4 的 AI 效果表裡：AI 與玩家要的結果不能給（ai: false）；內建的事件資料照常能給
    // 沒寫 job：人在副本裡時是正在做的那一件（它不是中間人的委託，例：任務線的，就不揭）；不在副本裡是最近接的那一件（v0.1.7 F16）
    const revealJob = (e: { job?: string }, state: GameState): Job | null => {
      if (e.job) return jobByRef(state, e.job)
      const run = k.activity.active(state).find((a) => a.kind === COMMISSION_ACTIVITY)
      if (!run) return latestJob(state)
      const job = jobByRef(state, run.id)
      return job?.status === 'active' ? job : null
    }
    k.effects.register<RevealEffect>({
      kind: 'scout_reveal', owner: OWNER, ai: false,
      validate(raw, ctx: EffectCtx) {
        const p: string[] = []
        if (raw.job !== undefined && !isText(raw.job)) p.push('job 要是手上委託的 id')
        if (raw.cat !== undefined && !(CATS as readonly unknown[]).includes(raw.cat)) p.push(`cat 只能是 ${CATS.join('、')}`)
        if (raw.count !== undefined && !(isSafeInt(raw.count) && raw.count >= 1 && raw.count <= 20)) p.push('count 要是 1～20 的整數')
        // 只驗格式（載入時的空白狀態）不看手上有沒有委託（M7-engine-H BN10）
        if (p.length > 0 || ctx.formatOnly) return p
        if (isText(raw.job)) {
          const j = jobByRef(ctx.state, raw.job)
          return j && j.status === 'active' ? [] : [`手上沒有進行中的 ${raw.job} 這件委託`]
        }
        // 沒指定委託、手上也沒有中間人的委託（例：任務線的委託裡的插曲）：沒有東西可揭，不擋整個選項（擋了那個選項按下去就沒有反應；v0.1.7 F8）
        return []
      },
      // AI 給的一件事最多揭開一項（EVENTS 2.4 節的精神：未知清單是生成時就決定好的，這裡只是翻開）
      budget(e, ctx) {
        if (ctx.level !== 'cap') return null
        const count = e.count ?? 1
        return { group: 'scout_reveal', amount: count, min: -Infinity, max: 1, resize: (to) => ({ ...e, count: to }), notice: () => '一件事最多只替你揭開一項未知，多的沒有算。' }
      },
      toChanges(e, ctx): Change[] {
        const job = revealJob(e, ctx.state)?.id
        if (!job) return []
        return [{ op: 'fixer.reveal', job, ...(e.cat ? { cat: e.cat } : {}), count: e.count ?? 1 }]
      },
      describe(e, ctx) {
        const job = revealJob(e, ctx.state)
        if (!job) return ''
        const ids = revealTargets(job, { ...(e.cat ? { cat: e.cat } : {}), count: e.count ?? 1 })
        const lines = ids.map((id) => job.unknowns.find((u) => u.id === id)!.text)
        return lines.length > 0 ? `踩點：揭開了「${job.title}」的未知（${lines.join('；')}）` : `踩點：「${job.title}」沒有可以揭開的東西了`
      },
    })

    // ---- 副本做完、失敗或撤退：標起來並記下等著結算的事；錢在 report.after 接著提交的 fixer.payout（pay.ts）----
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome, result }) => {
      if (kind !== 'commission' || origin.by !== OWNER) return
      const job = isText(origin.ref) ? jobOf(state, origin.ref) : null
      if (!job || job.status !== 'active') return
      // 撤退：狀態跟著快照回到進副本之前，請的人由 rewind.keep 退掉
      if (outcome === 'retreat') return { changes: [{ op: 'fixer.pend', entry: { job: job.id, outcome: 'retreat' } } as Change] }
      if (outcome !== 'done' && outcome !== 'failed') return
      const rating = result.rating === 'S' || result.rating === 'A' || result.rating === 'B' || result.rating === 'C' ? result.rating : undefined
      // 輿論委託做完時給的訂閱與公信力：副本結果帶 opinion_reward（commission 給的實際數字），原樣記進結算（只做完才有；M6-fix-carry）
      const reward = outcome === 'done' ? opinionRewardOf(result.opinion_reward) : undefined
      // 評價的明細與雇主不滿：原樣記下，結算時進 PayoutRecord（M7-tuning-engine Q2）
      const parts = ratingPartsOf(result.rating_parts)
      const upset = result.client_upset === true
      return {
        changes: [
          { op: 'fixer.status', id: job.id, status: outcome } as Change,
          { op: 'fixer.pend', entry: { job: job.id, outcome, ...(rating ? { rating } : {}), ...(reward ? { opinion_reward: reward } : {}), ...(parts ? { rating_parts: parts } : {}), ...(upset ? { client_upset: true } : {}) } } as Change,
        ],
        lines: [outcome === 'done' ? `委託「${job.title}」做完了。` : `委託「${job.title}」失敗了。`],
      }
    })

    // 有等著結算的事（做完或失敗）：接著提交入帳。撤退的那一份自己帶 rewind，不在這裡處理。
    k.hooks.on('report.after', OWNER, ({ state, report }): ReportDraft[] | void => {
      if (report.rewind) return
      const p = endsOf(state).find((x) => x.outcome !== 'retreat')
      return p ? [payoutDraft(k, state, p)] : undefined
    })

    // 撤退回到進副本之前之後：請的人全退掉（付出去的錢回來、busy 拿掉、借來的人移除）；用掉的人情不退
    k.hooks.on('rewind.keep', OWNER, ({ current, restored }) => {
      const p = endsOf(current).find((x) => x.outcome === 'retreat')
      if (!p) return
      const out = retreatRefund(k, restored, p.job)
      return out.changes.length > 0 ? out.changes : undefined
    })
  },

  // 資料檢查的警告（不擋載入）：有現實面階段的委託類型沒有任何地圖的 fits 含它（B116 之後：短碼或全 id 都算）
  warnings(k: Kernel) {
    return genWarnings(k)
  },

  ready(k: Kernel) {
    const problems: string[] = []
    for (const f of k.content.list<{ id: string; npc: string; district: string; block?: string }>(KIND)) {
      if (k.content.hasKind('npc') && !k.content.has('npc', f.npc)) problems.push(`${KIND}/${f.id}：npc ${f.npc} 查不到`)
      if (k.content.hasKind('district') && !k.content.has('district', f.district)) problems.push(`${KIND}/${f.id}：district ${f.district} 查不到`)
      if (f.block !== undefined && k.content.hasKind('block') && !k.content.has('block', f.block)) problems.push(`${KIND}/${f.id}：block ${f.block} 查不到`)
    }
    problems.push(...genProblems(k))
    if (problems.length > 0) throw new ContentError(problems)
  },
}
