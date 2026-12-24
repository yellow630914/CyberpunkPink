// L6 功能：打工（DOWNTIME 第 4 節：4.1 的表只看欄位、4.1a 階段、4.2 結算；EVENTS 3.1 節 work、3.3 節打工那一列；AI_TASKS 3.13 節（程式的步驟）；
// LEWD_SYSTEM 第 9 節；UI 3.12 節；dev/adr/0016 第一、六節與 G15；dev/work/M2-work.md）。
//
// 一份工作在一個設施上，一班 2、4、6、8 小時，擲一次、照公式拿錢與附帶的東西；做久了、和雇主熟了可以升階段，雇主問一次（事件視窗）。
// 十九份工作的內容是資料，不在這裡；成人階段的事件與場景也是事件的資料，這裡只帶觸發點 work。
//
// 接上核心的地方：
//   內容  job（格式見 model.ts；載入之後 ready 查效果與條件的種類、設施與區在不在、基本功在不在）、work_rule（id: default，蓋掉內建的規則數字）
//   條件  job_stage { job, min?, max? }：那份工作現在在第幾階段（從 1 起算；被內容篩選卡住的算前一階；沒做過是第 1 階）
//   掛點  activity.end（升階的事件做完，選了升就換階段；只認 origin.by 是自己的）、report.after（剛升階就寫一份 work.promote）、
//         director.cast（事件的登場角色 { trigger: 'employer' } 是觸發點 where.job 那份工作的雇主；M7-engine-H BO1。寫 employer_role 的工作還沒有雇主時在這裡生一位，M7-small-6）
//   問的  npc.spawn（生成的雇主；employer.ts、dev/adr/0062）
//   格子  usesOf：人站在對的設施上列「打工」（灰掉的帶原因）
//   狀態  state.ext.work：{ jobs: { [工作 id]: { shifts, minutes, stage, asked, last, modes, employer? } }, announce }（形狀見 model.ts；只經由報告裡的 ext 變更寫；升階看 minutes 累計時數，不看班數）
// 讀的：meterOf 的 affinity（雇主的親密度；沒有人定義時是 0）、k.effects（附帶效果與大失敗的親密度）、k.conditions（extra）、k.activity（有活動進行時擋；有人登記 event 才問升階）、
//       k.content（block、facility_type、npc）、state.rules.contentOff（階段的 tags）。
// 報告：work.shift（kind downtime；帶觸發點 work，where 有 district、block、facility（設施的種類）、job、stage（從 1 起算））、work.promote（kind downtime）。
//
// 結算報告的形狀（M4-followups；契約人的收入歸屬、之後的派工靠它認，功能之間不 import，只認這個格式；有測試守著：M4-followups.test.ts「打工報告的形狀」）：
//   report.action        'work.shift'（SHIFT_ACTION）；kind 'downtime'；report.actor 是主角
//   錢的那一筆變更       changes 裡 { op: 'cred' | 'cash', delta: 領到的錢 }，op 就是工作寫的那一種錢（job.pay），delta 是正的整數；領 0 元（大失敗等）沒有這一筆
//   其餘                 changes 裡 { op: 'time', minutes } 一筆（一班的時間）、{ op: 'ext', key: 'work', ... } 一筆（班數與累計分鐘）；
//                        report.timeline[0].data 是 { job, stage（從 1 起算）, hours, degree（沒有檢定是 null）, amount, pay, mode? }；report.outcome.result 是成功程度（沒有檢定是 'done'）
//   amnesia 的那一班     outcome.amnesia 是 true，結果只有兩句；錢的那一筆照舊
// 對外：shift、shiftBlock、jobsHere、jobView、promotionDue、needProgress、checkPlan、chancesOf、wageOf、readWork、jobStateOf、effectiveStage、workRules。
// M4-venues：工作多讀 modes（人偶館的戴晶片與清醒；shift 的入口多收 mode）、cut（店家的分帳與晶片租金）、wage_formula（公式型的時薪）；
//   amnesia 的那一班報告的 outcome 多 amnesia: true（共同記憶、性經歷之類聽 report.after 的功能要不要略過是它們的事）。對外多：modeCheck、hourlyWage、payBasis、openModes、hasModes。
//
// M6-partner-work（DOWNTIME 4.1d、4.1c；dev/adr/0021 第九節、W55）：shift 與 shiftBlock 多收 with（夥伴的 id，見 partner.ts）：他自己擲、錢另算一份給他（記在他 actor.ext.work，不進主角的帳）、
//   那一班他 busy（by: work、note: 一起打工）、每天第一班親密度 +1、issue 的制服也換上；觸發點 work 的 where 多 with；jobView 多 partners；規則 work_rule 多 partner_affinity（40）；
//   班中他離隊或不同意或有事，他那一道制服的鎖當場換回（uniform.ts 的 partnerGone）。報告：party 是他、timeline 多 work.partner（與 work.partner_roll）兩種拍子。
//
// 不在這裡（DOWNTIME 第 4 節）：4.1b 自己的店面、4.3 派別人去打工（M5）、契約人的收入歸屬（M4）、區域狀態的修正（這一步是 1）、小費與玩家寫做法的主動行動（AI_TASKS 3.13 第 2、5、6 步）。

import type { Change, Condition, ConditionCtx, ContentEntry, Feature, GameState, GridCtx, GridUse, Kernel } from '../../core'
import { ContentError, clone, formatCtx } from '../../core'
import type { JobEntry } from './model'
import {
  BLOCK_KIND, FACILITY_TYPE_KIND, JOB_KIND, OWNER, RULE_KIND, effectiveStage, isText, jobIsFacility, jobProblems, jobStateOf, jobsAt, onShiftJob, ruleProblems,
} from './model'
import { installChains } from './chains'
import { employerFor, meetEmployer, recordEmployer } from './employer'
import { announceDraft, jobBlock, onPromoteEnd } from './shift'
import { shiftEndMarker, uniformOff, uniformReady } from './uniform'

export { DEFAULT_WORK_RULES, DEGREES, EMPLOYER_TITLE_MAX, EXT as WORK_EXT, employerRoleProblems, JOB_KIND, OWNER as WORK_OWNER, PROMOTE_ACTION, RULE_KIND as WORK_RULE_KIND, SHIFT_ACTION, WORK_POINT, blankJob, blankWork, effectiveStage, facilityHere, hasModes, jobAtFacility, jobEntry, jobStateOf, jobsAt, openModes, readWork, stageHidden, workRules } from './model'
export type { EmployerRole, JobCheck, JobCut, JobEntry, JobState, LastShift, ModeDef, ModeEvery, Pool, StageDef, StageNeed, WageFormula, WorkRules, WorkState } from './model'
export { AMNESIA_RESIDUE, OPTION_PROMOTE, OPTION_STAY, chancesOf, checkPlan, hourlyWage, jobBlock, modeCheck, needProgress, payBasis, promoteEvent, promotionDue, shift, shiftBlock, wageOf } from './shift'
export type { CheckPlan, NeedProgress, PayOpts } from './shift'
export { jobView, jobsHere } from './view'
export { EMPLOYER_KIND, EMPLOYER_PREFIX, employerFor, employerGen, employerLabel, employerOf, recordEmployer } from './employer'
export type { EmployerPick } from './employer'
export { PARTNER_AFFINITY_GAIN, PARTNER_EXT, PARTNER_NOTE, PARTNER_ROLL_TAG, PARTNER_TAG, blankPartner, partnerBlocks, partnerGain, partnerShift, partnerWeekEarned, partnersFor, readPartner, rosterMembers, weekOf } from './partner'
export type { Money, PartnerRecord, PartnerShift, PartnerView } from './partner'
export { PARTNER_BY, SHIFT_END_ACTION, UNIFORM_OFF_ACTION, partnerGone, partnerUniformBlock, requireCondition, uniformBlock, uniformOf } from './uniform'
export type { UniformDef } from './uniform'
export type { JobView, ModeView, ShiftOptionView, StageView } from './view'

type StageCondition = Condition & { job: string; min?: number; max?: number }
type ShiftModeCondition = Condition & { job: string; mode: string }
type ShiftNotFumbleCondition = Condition & { job: string }

type WorksHereCondition = Condition & { block: string; facility: string; type: string }

const isStageNo =(v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 3

/** 在自己的店工作的入口 id（M5-shop：做是家園功能的 workShift，這裡只是把入口列出來；work 不 import home，靠條件 at_own_shop 相接）。 */
export const OWN_SHOP_USE = 'shop.shift'

/** 站著的這一格列「打工」：這個位置有工作就列；全部都現在不能做時灰掉，原因寫第一份的。人在自己的店門口（條件 at_own_shop 成立）再多列一項「在自己的店工作」。 */
function workUses(ctx: GridCtx, marker: { id: string }): GridUse[] {
  const k = ctx.k as Kernel
  if (ctx.state.location.facility !== marker.id) return []
  const out: GridUse[] = []
  const jobs = jobsAt(k, ctx.state)
  if (jobs.length > 0) {
    const blocks = jobs.map((j) => jobBlock(k, ctx.state, j))
    const open = blocks.some((b) => b === null)
    out.push({ id: 'work.shift', name: '打工', block: open ? null : (blocks[0] ?? null) })
  }
  const own = k.conditions.kinds().includes('at_own_shop') && k.conditions.test({ kind: 'at_own_shop' }, { state: ctx.state, stats: k.stats, timeRules: k.timeRules })
  if (own) out.push({ id: OWN_SHOP_USE, name: '在自己的店工作', block: k.activity.blockOf(ctx.state, 'commit:shop.shift') })
  return out
}

export const workFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind<JobEntry>({
      kind: JOB_KIND, owner: OWNER, validate: jobProblems,
      refs: (e) => {
        const gen = e.employer_role?.gen
        return [
          ...(typeof e.employer === 'string' ? [['npc', e.employer] as [string, string]] : []),
          ...(gen && typeof gen.faction === 'string' ? [['faction', gen.faction] as [string, string]] : []),
          ...(gen && typeof gen.district === 'string' ? [['district', gen.district] as [string, string]] : []),
        ]
      },
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    // 打工的一班走 work_shift（算關係看雇主、寫正文；M7-chains-a）
    installChains(k, OWNER)
    // 事件的登場角色 { trigger: 'employer' }（掛點 director.cast；M7-engine-H BO1、dev/adr/0054）：觸發點 work 的 where.job 那份工作的雇主（employer），他在狀態裡才算
    const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    // 寫 employer_role 的工作：還沒有生成的雇主（或不在了）就在這裡生一位，生人與記下的變更跟著回答（M7-small-6）
    onHook('director.cast', OWNER, (({ state, spec, tokens }: { state: GameState; spec: Record<string, unknown>; tokens?: Record<string, string> }) => employerCast(k, state, spec, tokens)) as never)

    k.conditions.register<StageCondition>({
      kind: 'job_stage', owner: OWNER,
      validate: (raw) => [
        ...(isText(raw.job) ? [] : ['job 要是工作的 id']),
        ...(raw.min === undefined && raw.max === undefined ? ['要寫 min 或 max（第幾階段，1～3）'] : []),
        ...(['min', 'max'] as const).filter((f) => raw[f] !== undefined && !isStageNo(raw[f])).map((f) => `${f} 要是 1～3 的整數（第幾階段）`),
      ],
      test(c, { state }: ConditionCtx) {
        const job = k.content.get<JobEntry>(JOB_KIND, c.job)
        if (!job) return false
        const stage = effectiveStage(state.rules, job, jobStateOf(state, c.job).stage) + 1
        return stage >= (c.min ?? 1) && stage <= (c.max ?? 3)
      },
    })

    // 條件 shift_mode（0hb）：某份有 modes 的打工最近一班選的做法是這一種。事件的選項照打工視窗選的做法出現（人偶館選了晶片就只問戴晶片、選了清醒就不問）。沒上過班是假
    k.conditions.register<ShiftModeCondition>({
      kind: 'shift_mode', owner: OWNER,
      validate: (raw) => [...(isText(raw.job) ? [] : ['job 要是工作的 id']), ...(isText(raw.mode) ? [] : ['mode 要是做法的 id'])],
      test: (c, { state }: ConditionCtx) => jobStateOf(state, c.job).last?.mode === c.mode,
    })

    // 條件 shift_not_fumble（0jn）：某份打工最近一班不是大失敗（沒上過班也算不是大失敗）。「接待編輯」這類靠打工帶出的事件用它：一毛錢都沒領到的那一班不接。
    k.conditions.register<ShiftNotFumbleCondition>({
      kind: 'shift_not_fumble', owner: OWNER,
      validate: (raw) => (isText(raw.job) ? [] : ['job 要是工作的 id']),
      test: (c, { state }: ConditionCtx) => jobStateOf(state, c.job).last?.degree !== 'fumble',
    })

    // 條件 works_here（world 打烊請出去時問；使用者 2026-12-09：打烊只請客人）：主角現在在班上（上班、加班、被這一班的事件留下），而且那份工作的設施就是這一間。
    // 欄位 block、facility（標記）、type（設施種類）由 world 帶；work 不 import world，型別自己宣告。受雇但沒在班上是假（算客人）
    k.conditions.register<WorksHereCondition>({
      kind: 'works_here', owner: OWNER,
      validate: (raw) => (['block', 'facility', 'type'] as const).filter((f) => !isText(raw[f])).map((f) => `${f} 要是字串`),
      test(c, { state }: ConditionCtx) {
        const id = onShiftJob(state)
        const job = id === null ? undefined : k.content.get<JobEntry>(JOB_KIND, id)
        return job !== undefined && jobIsFacility(job, c.block, c.facility, c.type)
      },
    })

    // 升階的事件做完：選了升就進下一階段
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, result }) => (kind === 'event' ? onPromoteEnd(k, state, origin, result) : undefined))
    // 剛升階：寫一份 work.promote
    k.hooks.on('report.after', OWNER, ({ state }) => {
      const draft = announceDraft(k, state)
      return draft ? [draft] : undefined
    })

    // 制服（M6-dress）：回合結束接一份標記報告（排在導演開的事件後面），這一班收尾了就換回（uniform.ts）
    k.hooks.on('turn.end', OWNER, ({ state, reports }) => shiftEndMarker(k, state, reports))
    k.hooks.on('report.after', OWNER, ({ state, report }) => uniformOff(k, state, report))

    k.grid.usesOf(OWNER, workUses)
  },

  ready(k) {
    const problems: string[] = []
    const hasSkills = k.content.list('skill').length > 0
    // 效果的格式要有一個狀態可以驗（量表的鍵之類在內容裡查，不看狀態）
    const ctx = formatCtx(k)
    for (const j of k.content.list<JobEntry>(JOB_KIND)) {
      const at = `${JOB_KIND}/${j.id}`
      if (j.perks) problems.push(...k.effects.validate(j.perks, ctx, 'perks').map((m) => `${at}：${m}`))
      if (j.facility.includes('/')) {
        const slash = j.facility.indexOf('/')
        const bid = j.facility.slice(0, slash)
        const marker = j.facility.slice(slash + 1)
        if (k.content.hasKind(BLOCK_KIND)) {
          const b = k.content.get<ContentEntry & { facilities?: Record<string, unknown> }>(BLOCK_KIND, bid)
          if (!b) problems.push(`${at}：facility ${j.facility} 的街區 ${bid} 找不到`)
          else if (!(b.facilities && Object.hasOwn(b.facilities, marker))) problems.push(`${at}：街區 ${bid} 沒有 ${marker} 這個設施`)
        }
      } else if (k.content.hasKind(FACILITY_TYPE_KIND) && !k.content.has(FACILITY_TYPE_KIND, j.facility)) {
        problems.push(`${at}：facility ${j.facility} 沒有這種設施（facility_type）；要指定某一間請寫「街區 id/標記 id」`)
      }
      if (j.district !== undefined && k.content.hasKind('district') && !k.content.has('district', j.district)) problems.push(`${at}：district ${j.district} 沒有這個區`)
      if (j.check?.skill && hasSkills && !k.content.has('skill', j.check.skill)) problems.push(`${at}：check.skill ${j.check.skill} 沒有這項基本功`)
      for (const [mid, m] of Object.entries(j.modes ?? {})) {
        const here = `${at}：modes.${mid}`
        if (m.perks) problems.push(...k.effects.validate(m.perks, ctx, 'perks').map((x) => `${here}.${x}`))
        m.every?.forEach((ev, n) => problems.push(...k.effects.validate(ev.effects, ctx, 'effects').map((x) => `${here}.every[${n}].${x}`)))
        if (m.check && hasSkills && m.check.skill && !k.content.has('skill', m.check.skill)) problems.push(`${here}.check.skill ${m.check.skill} 沒有這項基本功`)
      }
      problems.push(...uniformReady(k, j, ctx))
      j.stages.forEach((s, i) => {
        const here = `${at}：stages[${i}]`
        if (s.perks) problems.push(...k.effects.validate(s.perks, ctx, 'perks').map((m) => `${here}.${m}`))
        if (s.need?.extra !== undefined) {
          const list = Array.isArray(s.need.extra) ? s.need.extra : [s.need.extra]
          list.forEach((c, n) => problems.push(...k.conditions.validate(c, `need.extra[${n}]`).map((m) => `${here}.${m}`)))
        }
        if (s.need && s.need.affinity > 0 && j.employer === undefined && j.employer_role === undefined) problems.push(`${here}：need.affinity 是 ${s.need.affinity}，可是這份工作沒有 employer 也沒有 employer_role（親密度永遠是 0，升不上去）`)
      })
      // 生成的雇主要有人生（M7-small-6）：沒有功能回答掛點 npc.spawn 時一位都生不出來
      if (j.employer_role !== undefined && k.hooks.owners('npc.spawn').length === 0) problems.push(`${at}：employer_role 要有人回答掛點 npc.spawn（管人的功能 npcs 沒裝），生不出雇主`)
    }
    if (problems.length > 0) throw new ContentError(problems)
  },
}

/**
 * 掛點 director.cast 的回答（BO1）：cast 寫 { trigger: 'employer' } 的那一位，是這次觸發點 work 帶的 where.job 那份工作的雇主。
 * 固定的（job.employer）要在 state.actors 裡；寫 employer_role 的是生成的那一位（M7-small-6）：記著而且還在就是他，
 * 還沒有（或不在了）就經 npc.spawn 生一位，回答帶生人的變更與記在工作狀態上的那一筆（導演接在開事件的報告上）。
 * 還不認識他的（上班那一次雇主不在店裡、舊存檔）跟著記成認識。工作兩個都沒寫、生不出來、不是從打工來的（沒有 job 代號）都不回（導演照臨時角色）。
 */
export function employerCast(k: Kernel, state: GameState, spec: Record<string, unknown>, tokens: Record<string, string> | undefined): { actor: string; changes?: Change[] } | undefined {
  if (spec.trigger !== 'employer' || !tokens?.job) return undefined
  const job = k.content.get<JobEntry>(JOB_KIND, tokens.job)
  if (!job) return undefined
  if (job.employer !== undefined) {
    if (!state.actors[job.employer]) return undefined
    const met = meetEmployer(k, state, job.employer).changes
    return { actor: job.employer, ...(met.length > 0 ? { changes: met } : {}) }
  }
  if (!job.employer_role) return undefined
  const boss = employerFor(k, state, job)
  if (!boss) return undefined
  let after = state
  if (boss.spawned) {
    after = clone(state)
    k.changes.applyAll(after, boss.changes)
  }
  const changes = [...boss.changes, ...meetEmployer(k, after, boss.id).changes, ...(boss.spawned ? [recordEmployer(state, job.id, boss.id)] : [])]
  return { actor: boss.id, ...(changes.length > 0 ? { changes } : {}) }
}
