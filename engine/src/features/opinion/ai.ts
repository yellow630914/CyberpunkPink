// L6 功能 opinion 的 AI 接縫（M5-ai-media；dev/adr/0020 第十一節；OPINION 4.4 節；AI_TASKS 3.11、4.3 節的 pr_move、4.5 節）。一個判讀、一個文字槽：
//   判讀  pr_move  對手的回合裡「挑行動與要佔的格子」那一步。戰役的每一步是同步的報告，所以用「預先問」：玩家按「結束回合」之前，介面先
//                  game.readIntent('pr_move', foePlanText(k, state))，拿到 { actions, capture }（清單是程式算好的：付得起、條件成立的行動，與佔得了的格子），
//                  再把它當 endTurn 輸入的 foe_plan 傳進去；endTurn 照它做，每一步仍由程式驗花費、次數與條件，不合的那一步改照性格表（foe.ts 的 FoePlan）。
//                  沒給 foe_plan（AI 關著、判讀退路都是空的計畫）就是現在的性格表，逐位元組相同。mimic 的對手：清單就是程式這一回合開放的那三到四種（和對手回合裡開的是同一組：同一顆固定的亂數）。
//                  判讀只收清單裡的 id、不重複（核心的規矩），所以計畫裡每一種行動一次；沒花完的公關點照性格表花掉。收買、找上門、價錢不歸這個判讀（程式的條件）。
//   文字槽  pr_line  對手那一回合的一句公關說法（40 字以內）：opinion.turn（與回絕收買之後的 opinion.bribe）的報告帶代辦，ref 是 <戰役 id>#<那一回合>；
//                    寫進 war.foe_state.line（字串；line_ref 記是哪一回合的，文字槽不能寫數字），畫面顯示在對手那一回合的紀錄後面；不影響戰役的任何數字。
// 判讀是唯讀的：fields、fallback 都是純函式（同一個狀態同一個結果）。

import type { Change, GameState, Kernel } from '../../core'
import { clone } from '../../core'
import { capturable, scoreOf } from './board'
import { actionCost, discardable, foePlanOf, openSet, prPoints, whenVars } from './foe'
import type { FoePlan } from './foe'
import type { Cell } from './model'
import { CELL_NAME, EXT, OWNER, extValue, firstOf, prActions, readWar } from './model'
import { Run } from './run'
import { whenHolds } from './when'

export const MOVE_INTENT = 'pr_move'
export const LINE_SLOT = 'pr_line'
/** 公關說法的字數上限（AI_TASKS 4.3 節：40 字以內）。 */
export const LINE_MAX = 40
/** 判讀裡「不指定格子，照性格表挑」的值。 */
export const NO_CELL = 'none'
/** 對手的行動裡程式做得出來的（bribe、visit 另有每場一次的規則，不在這裡）。 */
export const FOE_DOABLE = ['release', 'deny', 'mute', 'counter', 'lawyer', 'takedown', 'chase', 'fuel', 'line', 'guard', 'shift', 'army', 'host'] as const

export interface FoePreview {
  /** 這一回合的公關點 */
  pts: number
  /** 現在付得起、條件成立、這一回合開放的行動（性格表的順序，每一種一次） */
  actions: Array<{ id: string; name: string; cost: number }>
  /** 現在佔得了的格子 */
  capture: Cell[]
}

/**
 * 對手這一回合開始時合法的行動與可佔的格子（純函式；不是玩家的回合、等著回應、已經結束、對手這一回合已經動過時是 null）。
 * 條件照「現在」的狀態算（結束回合只多記一句、預留的編輯點不影響對手），和對手回合一開始的狀態一樣；mimic 開放的招用同一顆固定的亂數算出來，和實際開放的是同一組。
 */
export function foePreview(k: Kernel, state: GameState): FoePreview | null {
  const war = readWar(state)
  if (!war || war.turn !== 'you' || war.pending !== undefined || war.foe_done === true) return null
  const run = new Run(k, state, war, 'turn')
  const w = run.w
  const pts = prPoints(run)
  const open = openSet(run)
  const defs = new Map(prActions(k).map((d) => [d.id, d]))
  const vars = whenVars(run)
  const out: FoePreview['actions'] = []
  for (const a of w.foe.actions) {
    if (!(FOE_DOABLE as readonly string[]).includes(a.do) || out.some((x) => x.id === a.do)) continue
    if (open && !open.has(a.do)) continue
    const def = defs.get(a.do)
    if (!def) continue
    const cost = actionCost(w, a.do, def.cost)
    if (cost > pts || (def.min_strength !== undefined && w.foe.strength < def.min_strength)) continue
    if (def.limit?.per === 'war' && (w.used[`war:${a.do}`] ?? 0) >= def.limit.n) continue
    if (!whenHolds(a.when, vars)) continue
    if (a.do === 'lawyer' && w.round >= w.rounds) continue
    if (a.do === 'takedown' && discardable(run).length === 0) continue
    out.push({ id: a.do, name: def.name ?? a.do, cost })
  }
  return { pts, actions: out, capture: capturable(w, 'foe', run.rules, run.env) }
}

/** 給判讀的一段情況（readIntent 的 text：pr_move 沒有玩家寫的字，用這一段；只有玩家在畫面上看得到的東西）。沒有輪到對手時是空字串（空字串不發請求）。 */
export function foePlanText(k: Kernel, state: GameState): string {
  const w = readWar(state)
  if (!w || foePreview(k, state) === null) return ''
  return `第 ${w.round}／${w.rounds} 回合結束，輪到對手「${w.foe.name}」（強度 ${w.foe.strength}）。議題：${w.topic.name}。比分：你 ${scoreOf(w, 'you')}、對手 ${scoreOf(w, 'foe')}；聲量：你 ${w.voice.you}、對手 ${w.voice.foe}；風向 ${w.wind}（正的偏你）。${w.round < w.rounds && firstOf(w.round + 1) === 'foe' ? '對手接連兩回合動：這一回合後手、下一回合先手。' : ''}`
}

/** 判讀的結果（picks）換成 endTurn 的 foe_plan。 */
export function foePlanFromPicks(picks: Record<string, string[]> | undefined): FoePlan | null {
  return foePlanOf(picks ?? null)
}

export function installAi(k: Kernel): void {
  k.intents.define({
    id: MOVE_INTENT, owner: OWNER, name: '對手的行動計畫', describe: '輿論戰裡輪到對手：照對手的性格，從合法的行動裡挑這一回合想做的（照你想的順序），再挑一格想佔的格子（沒有特別想佔的選「不指定」）。',
    fields: (state) => {
      const p = foePreview(k, state)
      const actions = p?.actions ?? []
      return {
        actions: { name: '想做的行動', from: actions.map((a) => ({ id: a.id, name: a.name, hint: `花 ${a.cost} 點公關點` })), min: 0, max: actions.length },
        capture: {
          name: '想佔的格子', min: 1, max: 2,
          from: [...(p?.capture ?? []).map((c) => ({ id: c as string, name: CELL_NAME[c] })), { id: NO_CELL, name: '不指定（照對手的性格）' }],
        },
      }
    },
    fallback: () => ({ actions: [], capture: [NO_CELL] }),
  })

  k.texts.define({
    id: LINE_SLOT, owner: OWNER, name: '對手的一句說法', describe: '輿論戰裡對手這一回合做完事之後，替對手的公關寫一句對外的說法（像新聞稿或公開談話，口氣符合對手的身分）。',
    limits: { line: { max: LINE_MAX } },
    input(state, ref) {
      const w = readWar(state)
      const at = ref.lastIndexOf('#')
      if (!w || at < 0 || w.id !== ref.slice(0, at)) return null
      const faction = w.foe.faction && k.content.hasKind('faction') ? k.content.get('faction', w.foe.faction) : undefined
      const factionName = [faction?.short, faction?.name].find((n): n is string => typeof n === 'string' && n !== '')
      return {
        context: { 對手: w.foe.name, ...(factionName ? { 對手的勢力: factionName } : {}), 議題: w.topic.name, 第幾回合: Number(ref.slice(at + 1)), 對手剛做了: [...(w.foe_state.last ?? [])] },
        names: [...new Set([w.foe.name, ...(factionName ? [factionName] : []), ...(state.pc && state.actors[state.pc] ? [state.actors[state.pc]!.name] : [])])],
      }
    },
    apply(state, ref, out) {
      const w = readWar(state)
      const at = ref.lastIndexOf('#')
      const round = Number(ref.slice(at + 1))
      if (!w || at < 0 || w.id !== ref.slice(0, at) || !Number.isInteger(round)) return []
      // 更晚的一回合已經有說法了就不蓋掉（字串裡的回合數：文字槽不能寫數字，所以記的是 ref）
      const have = Number(w.foe_state.line_ref?.slice(w.foe_state.line_ref.lastIndexOf('#') + 1))
      if (Number.isInteger(have) && have > round) return []
      const next = clone(w)
      next.foe_state.line = out.line as string
      next.foe_state.line_ref = ref
      return [{ op: 'ext', key: EXT, value: extValue(next) } as Change]
    },
  })
}
