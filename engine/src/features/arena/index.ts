// L6 功能：感官擂台（LEWD_SYSTEM 第 6 節的表；EVENTS 4.7 節「擂台的邀約」；CORE_RULES 4.2 節過載；dev/adr/0019 P62、第十四節；dev/work/M4-venues.md）。
// 兩個人接上同一條線，比誰先過載：用戰鬥規則（現實戰場的一對一），雙方手上只有擂台發的一件神經武器，先過載的輸；可以押自己那一場。
// 場邊的下注、線上版、轉播、擂台的對手與邀約事件的內容是資料或之後的事，不在這裡。
//
// 接上核心的地方：
//   內容  arena_rule（規則表，overridable；id: default；model.ts 的 DEFAULT_ARENA_RULES）；arena_foe（擂台的常客，每天抽 daily 個當今天的對手）；
//         arena_field（競技場的場地，不可蓋；field.ts：報名時抽一張，cover、field、nodes、soft 帶進開戰）；
//         設施種類的欄位 arena: { grades, stake_max?, tags?, rule?, mode?, fee?, fields?, ladder? }（facility_type；ready 時查格式；0cs-5：
//           rule ko ＝ 一方全員退出就輸；mode net ＝ 網內戰；fee ＝ 報名費；fields ＝ 限定場地；ladder ＝ 排名賽，每週一 06:00 照名次給獎金）
//   條件  at_facility（問腳下是不是擂台；沒有人註冊就沒有擂台）
//   格子  站在擂台那一格設施上：項目 arena.enter（報名；不能報名時帶 arenaBlock 的原因）
//   戰鬥  掛點 overload（第一次過載就分出勝負）、battle.result（自然分出的結果記輸贏）、onEnd（丟掉開打前的快照：輸了也不走戰敗的三選一）
//   掛點  activity.end（kind battle、origin.by arena：結算押的錢與豔名）、report.after（寫 arena.result）、time.passed（ladder.ts：週一的排名獎金）；
//         director.fight（只問不答：網內擂台問它要 origin.ext.net）
//   狀態  state.ext.arena：{ wins, losses, announce, ladder? }（形狀見 model.ts；只經由報告裡的 ext 變更寫）
// 報告：arena.enter（報名，帶 launch 開戰）、arena.result（帶觸發點 arena_result，where.won 是 'true' 或 'false'；輸的一方的後續交給事件與場景的 scene_gate；
//       擂台寫了 rule 才多 rule、抽到場地才多 field、有排名賽才多 rank）、arena.prize（排名賽的每週獎金）。
// 對外：arenaOptions、arenaBlock、enterBlock、enterProblems、enterQuote、enterDraft、arenaView、arenaToday、arenaRules、oddsOf、readArena。
// 內容篩選：擂台的 tags、對手的 tags 有一個被玩家關掉，擂台不開給他報名、那個對手不會被抽到（LEWD_SYSTEM 第 9 節）。
//
// 不碰別的功能：和 work 不互相 import；豔名只經由效果 fame（用登錄表跑，沒有量表就不加）。

import type { ContentEntry, Feature, GameState, GridUse, Kernel } from '../../core'
import { ContentError } from '../../core'
import type { ArenaFieldEntry } from './field'
import { FIELD_KIND, fieldProblems, missingFields } from './field'
import { weeklyDrafts } from './ladder'
import type { ArenaFoeEntry } from './model'
import { ENTER_ACTION, FACILITY_TYPE_KIND, FOE_KIND, OWNER, RULE_KIND, arenaHere, facilityFieldProblems, foeProblems, readArena, ruleProblems } from './model'
import { arenaBlock } from './enter'
import { announceDraft, installBattle, onBattleEnd, personWhere } from './settle'

export { arenaBlock, arenaOptions, arenaView, enterBlock, enterDraft, enterProblems, enterQuote, oddsOf } from './enter'
export type { ArenaOptions, ArenaQuote, ArenaRow, ArenaView, EnterOpts, LadderView } from './enter'
export { FIELD_KIND as ARENA_FIELD_KIND, fieldFor, fieldProblems } from './field'
export type { ArenaFieldEntry } from './field'
export { PRIZE_ACTION as ARENA_PRIZE_ACTION, ladderAfter, ladderOf } from './ladder'
export {
  DEFAULT_ARENA_RULES, ENTER_ACTION as ARENA_ENTER_ACTION, EXT as ARENA_EXT, FIELD_KEY as ARENA_FIELD, OWNER as ARENA_OWNER, RESULT_ACTION as ARENA_RESULT_ACTION,
  FOE_KIND as ARENA_FOE_KIND, RESULT_POINT as ARENA_RESULT_POINT, RULE_KIND as ARENA_RULE_KIND, arenaHere, arenaRules, arenaToday, blankArena, readArena,
} from './model'
export { prizeOf as arenaPrizeOf, rankOf as arenaRankOf } from './model'
export type { Announce as ArenaAnnounce, ArenaFacility, ArenaFoeEntry, ArenaLadder, ArenaModeKind, ArenaOdds, ArenaRuleKind, ArenaRules, ArenaState, ArenaToday, ArenaWeapon, LadderRank, LadderRec } from './model'

export const arenaFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: FOE_KIND, owner: OWNER, validate: foeProblems })
    k.content.defineKind({ kind: FIELD_KIND, owner: OWNER, validate: fieldProblems })
    installBattle(k)
    // 站在擂台那一格設施上：報名（介面看到 arena.enter 就開擂台的對話框；能不能報名看 block）
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
      if (ctx.state.location.facility !== marker.id) return []
      const here = arenaHere(k, ctx.state)
      return here ? [{ id: ENTER_ACTION, name: `報名（${here.name}）`, block: arenaBlock(k, ctx.state) }] : []
    })
    k.hooks.on('activity.end', OWNER, ({ state, kind, origin, outcome }) => (kind === 'battle' ? onBattleEnd(k, state, origin, outcome) : undefined))
    // 在擂台上找上門的那個人（導演宣告的掛點 director.bind；0lz）：where 限在擂台的事件，cast 寫「某個人」時是最近一次打贏的那位
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('director.bind', OWNER, (({ state, event }: { state: GameState; event: { where?: Record<string, unknown> } }) => {
      const b = readArena(state).beaten
      const at = event.where?.facility
      return b && (Array.isArray(at) ? at : [at]).includes('arena') ? personWhere(state, b.name, b.actor, b.gender) : undefined
    }) as never)
    k.hooks.on('report.after', OWNER, ({ state }) => {
      const draft = announceDraft(state)
      return draft ? [draft] : undefined
    })
    // 排名賽：週一 06:00 照名次給獎金（順序 12：帳單 10、偶像 11 之後）
    k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
      const drafts = weeklyDrafts(k, state, from, to)
      return drafts.length > 0 ? drafts : undefined
    }, 12)
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    if (k.content.hasKind(FACILITY_TYPE_KIND)) {
      for (const t of k.content.list<ContentEntry & { arena?: unknown }>(FACILITY_TYPE_KIND)) {
        if (t.arena === undefined) continue
        const own = facilityFieldProblems(t.arena)
        problems.push(...own.map((m) => `${FACILITY_TYPE_KIND}/${t.id}：${m}`))
        // 限定的場地要找得到
        if (own.length === 0 && (t.arena as { fields?: string[] }).fields) problems.push(...missingFields(k, t.id, (t.arena as { fields: string[] }).fields))
      }
    }
    // 擂台的常客：venues 要是有 arena 欄位的設施種類
    const arenaTypes = new Set(k.content.hasKind(FACILITY_TYPE_KIND) ? k.content.list<ContentEntry & { arena?: unknown }>(FACILITY_TYPE_KIND).filter((t) => t.arena !== undefined).map((t) => t.id) : [])
    for (const e of k.content.list<ArenaFoeEntry>(FOE_KIND)) {
      for (const v of e.venues ?? []) if (!arenaTypes.has(v)) problems.push(`${FOE_KIND}/${e.id}：venues 的 ${v} 不是有 arena 欄位的設施種類`)
    }
    if (problems.length > 0) throw new ContentError(problems)
  },

  // 資料檢查的警告（不擋載入）：常客的 foe 在有敵人或人物資料時對不上任何一筆。角色也可以是只在狀態裡的人（開打時看 state.actors），所以只警告；
  // 今天的對手裡解不出的那一列，arenaView 的 block 會說「沒有這個對手」。
  warnings(kernel) {
    const k = kernel as Kernel
    const out: string[] = []
    // 場地的 facilities 要是有 arena 欄位的設施種類（只警告：設施種類可以之後才進來）
    if (k.content.hasKind(FIELD_KIND) && k.content.hasKind(FACILITY_TYPE_KIND)) {
      const arenaTypes = new Set(k.content.list<ContentEntry & { arena?: unknown }>(FACILITY_TYPE_KIND).filter((t) => t.arena !== undefined).map((t) => t.id))
      for (const f of k.content.list<ArenaFieldEntry>(FIELD_KIND)) {
        for (const v of f.facilities ?? []) if (!arenaTypes.has(v)) out.push(`${FIELD_KIND}/${f.id}：facilities 的 ${v} 不是有 arena 欄位的設施種類`)
      }
    }
    const kinds = ['enemy', 'npc'].filter((kind) => k.content.hasKind(kind))
    if (kinds.length === 0) return out
    return [...out, ...k.content.list<ArenaFoeEntry>(FOE_KIND)
      .filter((e) => !kinds.some((kind) => k.content.get(kind, e.foe) !== undefined))
      .map((e) => `${FOE_KIND}/${e.id}：foe 的 ${e.foe} 不是敵人也不是人物（只在狀態裡的角色開打時才找得到）`)]
  },
}
