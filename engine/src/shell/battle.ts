// L7 外殼：戰鬥結束的任務鏈（AI_TASKS 3.9 節「戰鬥結束」）。
//
//   戰鬥的結算（程式）→ 算關係（在場有具名的人才跑；M2）→ 寫正文（combat：照 timeline 寫）→ 套用
//
// 戰鬥中的每一步不經過任務鏈：玩家與 AI 的行動由程式結算，直接提交（Game.battleAct、Game.battleNext）；
// 寫正文預設不跑，戰鬥結束時整場寫一次。AI 關閉時只顯示戰報（報告的摘要）。

import type { GameState, Report, ReportDraft, TimelineBeat } from '../core/types'
import type { TextSlotDef } from '../core/action/texts'
import { reportProse } from '../core/action/texts'
import { isRecord } from '../core/util/sanitize'
import { joinSentences } from '../core/util/text'
import { OUTCOME_NAME, endBattle } from '../core/battle/step'
import { unitBaseName } from '../core/battle/names'
import type { ChainCtx, ChainDef, ChainTemplate } from './ai/chain'
import type { NarrateInput, NarrateOutput, RelateInput, RelateOutput } from './ai/freeAction'
import { outsideField, proseFields, relateCast, relateEnabled } from './ai/freeAction'
import { narrateNetOf, netReportPart } from './ai/net'
import { leftOutside, narrateFrame, peopleFor, relateFrame } from './ai/people'

export const BATTLE_END_TEMPLATE: ChainTemplate = {
  chain: 'battle_end',
  name: '戰鬥結束',
  steps: [
    { id: 'settle', kind: 'code', run: 'battle_settle' },
    { id: 'relate', kind: 'ai', task: 'relate', needs: ['settle'], when: 'cast_present' },
    { id: 'text', kind: 'ai', task: 'narrate', needs: ['settle', 'relate'], mode: 'combat' },
    { id: 'apply', kind: 'apply' },
  ],
}

/** 寫正文收到的 timeline 最多幾拍（太長時保留頭尾；AI_TASKS 3.9 節）。 */
export const NARRATE_BEATS = { head: 20, tail: 40 }

/** 寫正文收到的 timeline：太長時保留頭尾，中間寫「略過幾拍」（NARRATE_BEATS）。 */
export function clipBeats(beats: string[]): string[] {
  const { head, tail } = NARRATE_BEATS
  return beats.length <= head + tail ? beats : [...beats.slice(0, head), `（中間略過 ${beats.length - head - tail} 拍）`, ...beats.slice(-tail)]
}

/** 這條鏈的輸入：沒有就是 null；玩家寫的寫法指令（COMBAT_SYSTEM 8.3 節；最多 200 字）原樣放進寫正文的 <direction>，只影響經過與文風，不改結果與分支。 */
export interface BattleEndInput {
  direction?: string
}

/** 這一場打的具名 NPC（單位帶 actor、角色是 npc；照單位的順序）：算關係的 <cast>。 */
function fighters(ctx: ChainCtx): RelateInput['cast'] {
  return relateCast(ctx.state, Object.values(ctx.state.battle?.units ?? {}).map((u) => u.actor))
}

/**
 * 這一場是誰、為什麼在這裡（dev/adr/0111 第五節；AI_TASKS 3.18 節）：開戰的功能寫在戰鬥的 origin.ext.foe（現實面委託的一組守衛，explore 的 battleFor 寫），
 * 寫正文的 report 帶它。name 要是不空的字串才算有；why 不空才帶。沒有就是 undefined（report 沒有這個鍵，其他戰鬥的請求逐位元組不變）。
 * 讀的是任務鏈開始時的狀態（結算那一步還沒套用，戰鬥還在；和 narrateFrame、算關係的 fighters 同一份）。字原樣照抄。
 */
export function battleFoeOf(state: Pick<GameState, 'battle'> | undefined): { name: string; why?: string } | undefined {
  const foe = state?.battle?.origin.ext?.foe
  if (!isRecord(foe) || typeof foe.name !== 'string' || !foe.name.trim()) return undefined
  return { name: foe.name, ...(typeof foe.why === 'string' && foe.why.trim() ? { why: foe.why } : {}) }
}

/**
 * 這一場誰上場、誰沒上場（待修 0hm；0ea、0dk：內海戰鬥只有雷接得進去，正文卻寫「霜已經進去了」；0fw K21：主角空手，正文寫「槍還在掌心」，雷沒有盾，正文寫「雷把盾往前壓」）：
 * 報告原本的 party 是全隊（戰鬥結算那一刻的整個隊伍），沒有哪幾位真的打了這一場、各人手上拿著什麼、對面是誰。
 *   fighters  我方上場的單位，照單位的順序：{ name, hold? }；hold 是這個單位手上那一把（現實沒帶武器是「空手」；內海的是構裝名，沒有構裝就沒有這個鍵）。開戰時就留在場外的不算（absent）
 *   foes      敵方的單位名字（同名的合併成「名字 ×N」）
 *   sitting_out  隊伍裡沒有打這一場的人的名字（沒有上場的單位、或開戰時留在場外）
 * 讀的是任務鏈開始時的狀態（戰鬥還在，單位的 weapons 與 wield 是這一刻的）。沒有戰鬥是 undefined。純讀。
 * now（每一回合的小段用；L9 ⑦b：逃走、倒下的敵人還列在對面）：fighters、foes 只列還在場上的，已經退出的寫在 gone（「名字（倒下）」，同名同樣退出的合併）。
 */
export interface BattleLineup {
  fighters: Array<{ name: string; hold?: string }>
  foes: string[]
  sitting_out: string[]
  /** 打到一半退出的人與怎麼退出的；問的是 now 才有 */
  gone?: string[]
  /** 單位對到的角色（我方、敵方；寫正文的場景層用） */
  actors: string[]
}
/** 退出戰鬥的方式怎麼寫（core/battle 的 out；沒列到的寫「離開」）。 */
const GONE_NAME: Record<string, string> = { down: '倒下', burnout: '昏過去', subdued: '被制伏', surrendered: '投降', fled: '逃走', removed: '被帶走', jacked_out: '拔線離開', pinned: '被釘住' }
const counted = (names: readonly string[]): string[] => {
  const n = new Map<string, number>()
  for (const x of names) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n].map(([name, c]) => (c > 1 ? `${name} ×${c}` : name))
}
export function battleLineup(state: Pick<GameState, 'battle' | 'party' | 'actors' | 'pc'> | undefined, o: { now?: boolean } = {}): BattleLineup | undefined {
  const b = state?.battle
  if (!b?.units) return undefined
  const units = Object.values(b.units)
  const took = (u: (typeof units)[number]): boolean => u.out !== 'absent'
  const here = (u: (typeof units)[number]): boolean => (o.now ? !u.out : took(u))
  const fighters = units.filter((u) => u.side === 'ally' && here(u)).map((u) => {
    const w = u.weapons[u.wield]
    return { name: u.name, ...(w?.name ? { hold: w.name } : {}) }
  })
  // 同名的敵人照編號前的名字數（「保全 ×3」；0ky-B）
  const foes = counted(units.filter((u) => u.side !== 'ally' && here(u)).map((u) => unitBaseName(u)))
  const gone = o.now ? counted(units.filter((u) => u.out && took(u)).map((u) => `${unitBaseName(u)}（${GONE_NAME[u.out!] ?? '離開'}）`)) : undefined
  const played = new Set(units.filter((u) => u.side === 'ally' && took(u) && u.actor).map((u) => u.actor as string))
  const sitting_out = [...new Set(state!.party)].filter((id) => id !== state!.pc && !played.has(id) && state!.actors[id]).map((id) => state!.actors[id]!.name)
  const actors = [...new Set(units.filter((u) => took(u) && u.actor).map((u) => u.actor as string))]
  return { fighters, foes, sitting_out, ...(gone ? { gone } : {}), actors }
}

/** 算關係交出的（走了退路或略過是沒有）。 */
const relateOf = (ctx: ChainCtx): RelateOutput | undefined => ctx.draft.relate as RelateOutput | undefined

export function battleEndChain(): ChainDef {
  return {
    template: BATTLE_END_TEMPLATE,
    code: 'combat',
    hasText: true,
    codeSteps: {
      battle_settle: (ctx) => endBattle(ctx.k, ctx.state),
    },
    whens: {
      // 算關係要等 NPC 與關係的系統（M2）
      cast_present: (ctx) => ctx.k.features.includes('npcs') && Object.values(ctx.state.battle?.units ?? {}).some((u) => !!u.actor && ctx.state.actors[u.actor]?.role === 'npc'),
    },
    // 算關係（M7-ai-wiring）：這一場有具名的 NPC 打過才問 AI
    aiEnabled: (step, ctx) => (step.task === 'narrate' ? ctx.settings.narrate : step.task === 'relate' ? relateEnabled && fighters(ctx).length > 0 : true),
    aiInput: (step, ctx) => {
      if (step.task === 'relate') {
        const draft = ctx.draft.settle as ReportDraft
        return {
          cast: fighters(ctx),
          report: { action: '戰鬥', outcome: draft.outcome.result, result: OUTCOME_NAME[draft.outcome.result] ?? draft.outcome.result, summary: draft.outcome.summary, timeline: clipBeats(draft.timeline.map((b) => b.text)), ...relateFrame(ctx.state) },
          state: ctx.state,
        } satisfies RelateInput
      }
      if (step.task !== 'narrate') throw new Error(`戰鬥結束的鏈不認得 ${String(step.task)} 這個任務`)
      const direction = (ctx.input as BattleEndInput | null)?.direction
      const draft = ctx.draft.settle as ReportDraft
      const timeline = clipBeats(draft.timeline.map((b) => b.text))
      const foe = battleFoeOf(ctx.state)
      // 誰上場、對面是誰（0hm）：戰鬥還在的狀態裡才讀得到（結算那一步還沒套用）；上場的人也列進 people，場景層才有他們的外觀、穿著與身上的武器
      const lineup = battleLineup(ctx.state)
      const people = ctx.state ? peopleFor(ctx.k, ctx.state, [...(ctx.state.pc ? [ctx.state.pc] : []), ...(lineup?.actors ?? []), ...(ctx.state.party ?? [])], { adult: !!draft.adult }) : []
      return {
        mode: step.mode ?? 'combat',
        // result 是結果給人看的名字（勝利、戰敗、脫離、投降）；outcome 是它的 id
        // net：網內的戰鬥（深海、竄網）時的地點（掛點 ai.net；0cv）；沒有人回答就沒有這個鍵
        // foe：現實面委託的這一組守衛的名字與交代（dev/adr/0111；AI_TASKS 3.18 節）；origin.ext.foe 沒寫就沒有這個鍵
        report: {
          kind: draft.kind, action: '戰鬥', outcome: draft.outcome.result, result: OUTCOME_NAME[draft.outcome.result] ?? draft.outcome.result, summary: draft.outcome.summary, party: draft.party, timeline, ...narrateFrame(ctx.state),
          ...(foe ? { foe } : {}),
          ...(lineup ? { fighters: lineup.fighters, ...(lineup.foes.length > 0 ? { foes: lineup.foes } : {}), ...(lineup.sitting_out.length > 0 ? { sitting_out: lineup.sitting_out } : {}) } : {}),
          ...(people.length > 0 ? { people } : {}),
          ...netReportPart(narrateNetOf(ctx.k, ctx.state, { ids: [] })),
        },
        // 定案的結果：戰鬥的結算，接著算關係交的（和報告的結果同一個順序）
        results: [...(draft.narration?.results ?? []), ...(relateOf(ctx)?.lines ?? [])],
        ...(direction ? { direction } : {}),
      } satisfies NarrateInput
    },
    apply: (ctx) => {
      const draft = ctx.draft.settle as ReportDraft
      const text = (ctx.draft.polish as NarrateOutput | undefined) ?? (ctx.draft.text as NarrateOutput | undefined)
      // 算關係交的變更與句子接在戰鬥的結算後面（沒有就和以前逐位元組相同）
      const rel = relateOf(ctx)
      const lines = rel?.lines ?? []
      const results = [...(draft.narration?.results ?? []), ...lines]
      return {
        ...draft,
        ...(rel?.changes.length ? { changes: [...draft.changes, ...rel.changes] } : {}),
        // 接句子照不變式 1252（行尾已經有句號、刪節號的不再補；U26）
        ...(lines.length ? { outcome: { ...draft.outcome, summary: `${draft.outcome.summary}${joinSentences(lines)}` } } : {}),
        narration: { ...draft.narration, ...(lines.length ? { results } : {}), ...proseFields(text), ...outsideField(ctx, draft, () => leftOutside(ctx.k, ctx.state)) },
      }
    },
  }
}

/** 戰鬥中每一回合的一小段正文（AI_TASKS 3.9 節第 4 步「設定可以改成每回合一小段」；dev/adr/0029 第五節）：散文槽的 id。 */
export const BATTLE_ROUND_SLOT = 'battle_round'
/** 一回合的那一小段最多幾個字。 */
export const BATTLE_ROUND_MAX = 300

const roundOf = (beat: { tag?: string; data?: unknown }): number | null => (beat.tag === 'round' && isRecord(beat.data) && typeof beat.data.round === 'number' ? beat.data.round : null)

/**
 * 這場戰鬥到 report 為止、每一回合的拍（不含「第 n 回合」那一拍；第 n 回合是那一拍之後、下一回合那一拍之前的）。
 * report 是開始第 next 回合的那一步：只讀到它的「第 next 回合」那一拍為止，之後已經提交的步不算（寫正文晚一點跑時不混進下一回合的拍；0dk）。
 * 不是這場戰鬥的一步、對不上回合（next 小於 2）、戰鬥已經結束：null。
 */
function stepRounds(state: GameState, report: Report): { next: number; rounds: Map<number, TimelineBeat[]> } | null {
  const b = state.battle
  if (!b || report.action !== 'battle.step' || !b.steps.includes(report.id)) return null
  const next = report.timeline.map(roundOf).find((n): n is number => n !== null)
  if (next === undefined || next < 2) return null
  const ids = new Set(b.steps)
  const rounds = new Map<number, TimelineBeat[]>()
  let cur: TimelineBeat[] | null = null
  for (const r of state.reports) {
    if (!ids.has(r.id)) continue
    for (const x of r.timeline) {
      const n = roundOf(x)
      if (r.id === report.id && n === next) return { next, rounds }
      if (n !== null) {
        if (!rounds.has(n)) rounds.set(n, [])
        cur = rounds.get(n)!
      } else cur?.push(x)
    }
  }
  return null
}

/**
 * 剛打完的那一回合的每一拍（照順序）：這場戰鬥每一步的報告接起來，取「第 N−1 回合」那一拍之後、「第 N 回合」那一拍之前的；
 * report 是開始第 N 回合的那一步（它的 timeline 有第 N 回合的那一拍）。戰鬥已經結束（每一步收成一份）、對不上，回 null。
 */
export function roundBeats(state: GameState, report: Report): { round: number; beats: string[] } | null {
  const s = stepRounds(state, report)
  const beats = s?.rounds.get(s.next - 1)?.map((x) => x.text)
  return s && beats && beats.length > 0 ? { round: s.next - 1, beats: clipBeats(beats) } : null
}

/**
 * 沒有進展的拍（0dk；dev/adr/0097）：輪到、失去回合、宣告攻擊、沒打中、進入監視、換位、換武器、換彈、換同步檔位。
 * 一回合的每一拍都在這裡（或一拍都沒有）就是沒有進展的回合；沒有標籤的拍、其他事件（命中、傷害、倒下、遮蔽受損、狀態、增援、追蹤度、拔線……）都算有進展。
 */
export const QUIET_BEAT_TAGS: readonly string[] = ['turn', 'turn.skip', 'attack', 'miss', 'watch', 'move', 'swap', 'reload', 'shift']
const QUIET = new Set(QUIET_BEAT_TAGS)
/** 連著幾個沒有進展的回合還寫一小段（0dk）：再多就不寫，直到又有進展（雙方都打不動時不必每回合叫一次 AI）。 */
export const ROUND_PROSE_QUIET_MAX = 2

/** 到剛打完的那一回合為止，往前連著幾個回合沒有進展（那一回合有進展是 0）；report 是開始下一回合的那一步，對不上是 0。 */
export function quietRounds(state: GameState, report: Report): number {
  const s = stepRounds(state, report)
  if (!s) return 0
  let n = 0
  for (let r = s.next - 1; r >= 1; r--) {
    const beats = s.rounds.get(r)
    if (!beats || !beats.every((x) => typeof x.tag === 'string' && QUIET.has(x.tag))) break
    n++
  }
  return n
}

/**
 * 每一回合的一小段（外殼登記的散文槽；寫正文的 combat_round 模式）：寫在開始下一回合的那一步的報告上（narration 變更，結果與數字都不動）。
 * 設定的 combat_text 開著（預設關）時，Game 在一步跨過回合時宣告；戰鬥結束時每一步收成一份，這幾段不留（整場另外寫一次）。
 */
export function battleRoundProse(): TextSlotDef {
  return reportProse({
    id: BATTLE_ROUND_SLOT, owner: 'shell', name: '戰鬥的一回合', mode: 'combat_round', max: BATTLE_ROUND_MAX,
    describe: '戰鬥中剛打完的那一回合：照這一回合的幾拍寫三到五句，不寫回合以外的事。',
    context: (state, report) => {
      // 僵持：連著超過 ROUND_PROSE_QUIET_MAX 個回合沒有進展就不寫、不叫 AI（0dk；有進展的回合照寫）
      if (quietRounds(state, report) > ROUND_PROSE_QUIET_MAX) return null
      const r = roundBeats(state, report)
      if (!r) return null
      // 誰上場、對面是誰、誰沒上場（0hm；0ea 的「霜已經進去了」是這種每回合的小段）：有才有。這一回合打完時還在場上的，已經退出的另外一行
      const l = battleLineup(state, { now: true })
      return {
        回合: r.round, 經過: r.beats,
        ...(l && l.fighters.length > 0 ? { 我方: l.fighters.map((f) => (f.hold ? `${f.name}（手上：${f.hold}）` : f.name)) } : {}),
        ...(l && l.foes.length > 0 ? { 對面: l.foes } : {}),
        ...(l?.gone && l.gone.length > 0 ? { 已經不在場上: l.gone } : {}),
        ...(l && l.sitting_out.length > 0 ? { 沒上場: l.sitting_out } : {}),
      }
    },
  })
}
