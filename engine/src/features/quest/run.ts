// L6 功能 quest：任務線的執行器（M6-quest-run；DATA 14.4～14.6、14.10；dev/adr/0021 第四節「執行器」、W22～W30、W36）。
//
// 一個任務點在一個視窗裡做完：
//   quest.open   在「這裡」點了「任務：<任務點>」：開視窗（state.ext.quest.window = { quest, node, step: 'open' }）。story 開了就結算（不留視窗）。
//   quest.act    視窗裡做這一步：choice 選一個選項（label）；check 擲、combat／opinion／commission 開出去（step 變 wait，等活動交回結果）；opinion 可以帶 pick（誰坐編輯台、帶哪些料），併進 setup。
//   quest.node   結算（success／fail）：旗標、計數器、效果、歷練點、feed、later、extra、complete → 結局的 reward → 線轉 done。
//   quest.leave  先不做，把視窗關掉（任務點還開著）。
// 戰鬥、輿論戰、委託做完時交回：掛點 activity.end（origin.by 是 quest 的才處理），在結束那一份報告裡一起結算。
// 活動 quest（order 32）：視窗開著時只放行任務與玩法的報告；視窗在等它開出去的那一段（waitingOn，0eh）時，放行與原因都照那一段的白名單。
// 期限、互斥、「第一次被看到」、牆報第一次成立的記錄都在 report.after 的 tick（一份報告、一份草稿：ext 變更整份換掉，所以合成一份）。
//
// 報告的資料慣例（M6-dress 的期限讀它）：
//   quest.node  一拍 tag 'quest.node'，data { quest, node, branch（選了的選項 label，沒有是 null）, outcome（success、fail）}
//   quest.end   一拍 tag 'quest.end'，data { quest, ending }
// 不 import 別的 L6：用效果 xp、feed、later、dress 與活動 battle、opinion、commission、scene 都先問「有沒有人登記」。

import type { ActivityEndReturn, AssistPick, AttrId, BattleEntryBlock, BattleEscort, Change, ClampNote, Condition, ContentEntry, Effect, GameState, GridUse, Kernel, Launch, Report, ReportDraft, RollPart, TimelineBeat, UnitRank } from '../../core'
import {
  ActionBlocked, assistFrom, battleEntrants, battleEntryBlock, DEGREE_NAME, NET_TAG, ESCORT_EXT, checkParts, clone, computeDegree, dailyCrossings, dcFor, effectCtx, encounterPoints, endSentence, entryWho, isRecord, joinSentences, rollCheck, scaleEncounter, tagsAllowed, toMinutes,
} from '../../core'
import { convertFeed, convertOutcome, convertRequires, dressAt, emptyOutcome, requiresHold, textWith } from './convert'
import type { Outcome } from './convert'
import { counterChanges } from './counters'
import { cityClock, cityEventOn } from './deadline'
import type { Deadline } from './deadline'
import { blockedFlags, nodeBlocked } from './exclusive'
import type { Variant } from './legend'
import { NO_VARIANT, legendHint, pickVariant } from './legend'
import type { ActiveQuest, HeldStep, QuestStore, QuestWindow } from './model'
import { causeOfOption, fillPcNames, sceneCastOf, sceneCastOpen, sceneSetupOf, settlePcTokens } from './roles'
import type { SceneCast } from './roles'
import { mentionedHere, namedIn, openerInStep, whoName } from './who'
import { forStory, noAdultMark, writeHints } from './prose'
import { EXT, endingsOf, introOf, nowMinutes, peekStore, pushLog, questEntry, questRules, readStore, storeChange, storyFlag } from './model'
import type { ActionKind, CompiledNode, CompiledOption, Raw } from './nodes'
import {
  alliesMissing, alliesReason, availability, compiledNode, currentMapKind, escortEntryOpts, escortOf, fightMode, findNode, hereMatches, lackText, netArmed, netOutWhy, nodeAction, nodeList, optionVisible, playBlock, stepBlock, titleOfEntry, waitForOf,
} from './nodes'
import type { QuestEntry } from './model'
import type { QuestWhere } from './views'
import { nextTip, tipNote } from './tips'
import { applyPosted, whereOf } from './views'

export { currentMapKind } from './nodes'

export const QUEST_ACTIVITY = 'quest'
export const OPEN_ACTION = 'quest.open'
export const ACT_ACTION = 'quest.act'
export const NODE_ACTION = 'quest.node'
export const LEAVE_ACTION = 'quest.leave'
export const SEEN_ACTION = 'quest.seen'
/** 開出去的活動還在進行時，視窗不能先放著的原因（leaveNode 丟它、視窗視圖的 leaveBlock 給它）。 */
const WAIT_BLOCK = '這一步已經開出去了，先把它做完。'
export const CLOSED_ACTION = 'quest.closed'
export const DEADLINE_ACTION = 'quest.deadline'
export const POSTED_ACTION = 'quest.posted'
/** 報告的一拍的 tag（資料慣例；M6-dress 的期限讀它） */
export const NODE_TAG = 'quest.node'
export const END_TAG = 'quest.end'
export const DEADLINE_TAG = 'quest.deadline'

const OWNER = 'quest'
const own = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 「這裡」列的項目 id：quest.open:<線>:<點>。 */
export const useId = (quest: string, node: string): string => `quest.open:${quest}:${node}`
export function parseUseId(id: string): { quest: string; node: string } | null {
  const m = /^quest\.open:([^:]+):([^:]+)$/.exec(id)
  return m ? { quest: m[1]!, node: m[2]! } : null
}

// ---- 現在站在什麼地圖上 ----

// ---- 視窗 ----

/** 現在開著的任務點視窗（線不在進行中的視窗當作沒有）。 */
export function windowOf(state: Pick<GameState, 'ext'>): QuestWindow | null {
  const s = peekStore(state)
  const w = s.window
  return w && own(s.active, w.quest) ? w : null
}

/** 人所在的地方也是活動的那幾種（要地、群落與它底下的潛入）：任務視窗開在它們裡面，它們一直在進行（v0.1.7 C4）。 */
export const WINDOW_PLACES: readonly string[] = ['site', 'colony', 'dive', 'deep']
/**
 * 已經開出去的活動不在了（回到快照、撤退之後）：視窗退回「還沒做」的樣子。別的活動還在進行（打輸之後的戰敗事件……）就還不算；
 * 人所在的地方不算「別的活動」（不然在要地裡撤退之後視窗永遠停在等）。沒有 launched 的舊存檔照舊：有任何別的活動就當作還在等。
 */
function staleWait(k: Kernel, state: GameState, w: QuestWindow): boolean {
  return w.step === 'wait' && !k.activity.active(state).some((a) => a.kind !== QUEST_ACTIVITY && !(w.launched && WINDOW_PLACES.includes(a.kind)))
}

/**
 * 這一點走到成人場景前按過「先不做」（v0.1.7，Q6）：那一次選的選項已經擲過（打過）的，照它的結果走，不再來一次；沒擲沒打的（kind 是 null）沒有記。
 * heldFor：這個選項（沒選項的點給 null）有沒有。heldBlock：上一次沒成功的，別的選項不能再選（不然等於重擲）。
 */
const heldFor = (l: Loaded, opt: CompiledOption | null): HeldStep['branch'] | null => {
  const h = l.a.held?.[l.c.id]
  return h && h.option === (opt?.label ?? null) ? h.branch : null
}
function heldBlock(l: Loaded, opt: CompiledOption): string | null {
  const h = l.a.held?.[l.c.id]
  if (!h || h.branch !== 'fail' || h.option === opt.label || !l.c.options.some((o) => o.label === h.option)) return null
  return `你已經選過「${noAdultMark(h.option!)}」而且沒有成功，只能接著做那一個。`
}
function dropHeld(a: ActiveQuest, node: string): void {
  if (!a.held) return
  delete a.held[node]
  if (Object.keys(a.held).length === 0) delete a.held
}

interface Loaded { entry: QuestEntry; a: ActiveQuest; c: CompiledNode }

function load(k: Kernel, state: GameState, quest: string, nodeId: string): Loaded {
  const entry = questEntry(k, quest)
  if (!entry) throw new ActionBlocked('找不到這條任務線。')
  const s = peekStore(state)
  if (!own(s.active, quest)) throw new ActionBlocked('這條任務線現在沒有在進行。')
  const node = findNode(entry, nodeId)
  if (!node) throw new ActionBlocked('這條線上沒有這個任務點。')
  return { entry, a: s.active[quest]!, c: compiledNode(k, node) }
}

// ---- 一次結算：在複製的狀態上依序套用 ----

/**
 * 一次結算的工作台：每一步都套在複製的狀態（work）上再往下算，所以後面的步驟看得到前面的結果（效果 counters 與 start_quest 都整份換 ext.quest，
 * 最後一步的進度變更從 work 讀起，不會被前面的蓋掉）。strict：做不成就丟 ActionBlocked（玩家自己按的）；不 strict：略過做不成的（活動交回時，事情已經發生了）。
 */
class Run {
  work: GameState
  changes: Change[] = []
  lines: string[] = []
  clamps: ClampNote[] = []
  beats: TimelineBeat[] = []
  launch: Launch[] = []
  notes: string[] = []
  /** 玩家讀到的字（草稿的 narration.story → 寫正文的 <story>；0cn）：任務點、選了的選項、結果的那一句，一行一段 */
  story: string[] = []
  /** 這一步開出來的下一步（草稿的 narration.next → 寫正文的 <report> 的 next；0e1）：還沒發生的任務點，一行一點（nextStory） */
  next: string[] = []
  /** 開始結算之前的狀態（只讀；比對「這一步開出來的」任務點用） */
  readonly start: GameState
  /** 這一步不另外給任務點寫的歷練點（內嵌的委託做完時，歷練點由委託照規模給，不再給一次；0ia） */
  noXp = false
  /** 這一步不另外給任務點寫的、這些勢力增加的敵對值（內嵌的委託自己加的比較多；同一件事只算一份、取大的，v0.1.8 G2） */
  noHostility: ReadonlySet<string> = new Set()
  /** 正在結算的任務點約在這裡的人（targetIds）：歷練點那一行不寫他們「沒有同行」（效果 xp 的 here；v0.1.9 H12） */
  here: string[] = []
  constructor(readonly k: Kernel, state: GameState, readonly strict: boolean) { this.start = state; this.work = clone(state) }

  apply(cs: Change[]): void {
    if (cs.length === 0) return
    this.k.changes.applyAll(this.work, cs)
    this.changes.push(...cs)
  }

  store(fn: (s: QuestStore) => void): void {
    const s = readStore(this.work)
    fn(s)
    this.apply([storeChange(s)])
  }

  effects(list: Effect[]): void {
    // 主角代號（$pc.corp 等；roles.ts）：結算前換成 id，換不到的那一筆整筆略過
    list = settlePcTokens(this.k, this.work, list)
    if (this.noHostility.size > 0) list = list.filter((e) => !(e.kind === 'hostility' && Number((e as { amount?: unknown }).amount) > 0 && this.noHostility.has(String((e as { key?: unknown }).key))))
    if (list.length === 0) return
    // 敵對值也照寫的給：adjusted 是「量已經是修正過的」，不再乘主角當下站的區的倍率（使用者 2026-12-26，v0.1.7 決定 9；verify-v017-D 的 D2：寫 +10 變 +20 或 0）。
    // 只管任務點、結局、期限結果寫的這一份；事件、委託、輿論戰的結算照舊乘
    list = list.map((e) => (e.kind === 'hostility' && (e as { adjusted?: unknown }).adjusted === undefined ? ({ ...e, adjusted: true } as Effect) : e))
    // 任務點與結局寫好的獎勵照寫的給，不照區的等級夾錢（payout；使用者 2026-12-21，r47：蜂巢開場的 168 只拿到 120）
    const res = this.k.effects.resolve(list, effectCtx(this.k, this.work, { source: 'builtin', payout: true }))
    if (res.errors.length > 0) {
      if (this.strict) throw new ActionBlocked(`這一步現在做不成：${res.errors.join('；')}。`)
      this.notes.push(`有幾項結果沒有套上（${res.errors.join('；')}）`)
      return
    }
    this.apply(res.changes)
    this.lines.push(...res.lines.filter((l) => l.length > 0))
    this.clamps.push(...res.clamps)
  }

  /** 一份結果：旗標 → 計數器 → 效果 → 歷練點 → feed、later。 */
  outcome(o: Outcome, source: string, at?: { quest: string; node: string }): void {
    const k = this.k
    for (const f of o.flags) this.apply([{ op: 'flag', key: storyFlag(f), value: true }])
    if (Object.keys(o.counters).length > 0) this.apply(counterChanges(k, this.work, o.counters, source))
    // 任務點結果裡的 dress：沒寫 until 是這個任務點結束，並帶 quest、node（DATA 14.4）
    const list: Effect[] = clone(o.effects).map((e) => (at ? dressAt(e, at) : e))
    if (o.xp > 0 && !this.noXp && k.effects.has('xp')) list.push({ kind: 'xp', amount: o.xp, ...(this.here.length > 0 ? { here: [...this.here] } : {}) })
    for (const kind of ['feed', 'later'] as const) if (k.effects.has(kind)) list.push(...o[kind].map((x) => ({ kind, ...clone(x) }) as Effect))
    this.effects(list)
  }

  /**
   * extra：結算完之後，帶的標籤沒被關、requires 成立的每一筆再套一次。回傳成立的第一筆寫的 complete（true 或結局的 id；都沒寫是 null）：
   * 載入檢查（check.ts 的 canComplete）把 extra 的 complete 算成走得到結局，結算也照它結束線（v0.1.7；以前只套旗標與歷練，20 條線做完停在進行中）。
   */
  extras(list: CompiledNode['extra'], source: string, at?: { quest: string; node: string }): Outcome['complete'] {
    let complete: Outcome['complete'] = null
    for (const e of list) {
      if (!tagsAllowed(this.work.rules, e.tags)) continue
      if (!requiresHold(this.k, this.work, e.requires)) continue
      this.outcome(e.outcome, source, at)
      complete ??= e.outcome.complete
    }
    return complete
  }
}

const defaultEnding = (entry: QuestEntry): string => {
  const list = endingsOf(entry)
  return (list.find((e) => e.id === 'done') ?? list[0]!).id
}

/**
 * 走完整條線：結局的 reward 結算 → 線轉成 done、日誌留一筆結局。
 * 結局的字（v0.1.7）：reward.text，沒寫看結局的 summary。接在結局那一拍後面（結果小窗、紀錄看它），也放進寫正文的 <story>。
 * 物品與效果的規格字不在 reward.text（匯入時搬進走到這個結局的任務點的 design_note；tools/import/ending_text.py）。
 * reward: false：只記結局、不給結局寫的獎勵（補救停在進行中的舊存檔；tick）。
 */
function finishEnding(run: Run, entry: QuestEntry, endingId: string, o: { reward?: boolean } = {}): void {
  const e = endingsOf(entry).find((x) => x.id === endingId)
  const reward = e?.reward !== undefined ? convertOutcome(run.k, e.reward, { refs: false }).outcome : emptyOutcome()
  const text = named(run.k, run.work, reward.text ?? (isText(e?.summary) ? e.summary : undefined))
  if (o.reward !== false) run.outcome(reward, `${entry.id}.ending`)
  const rules = questRules(run.k)
  // 結局寫明失敗（failed: true）：線記成 closed、why 是 failed（日誌「任務失敗」，和錯過分開）；報酬照給
  const failed = e?.failed === true
  run.store((s) => {
    const a = s.active[entry.id]
    if (!a) return
    if (failed) s.closed[entry.id] = { why: 'failed', day: run.work.time.day }
    else s.done[entry.id] = { ending: endingId, day: run.work.time.day, picks: { ...a.picks } }
    delete s.active[entry.id]
    if (s.window?.quest === entry.id) delete s.window
    pushLog(s, rules, failed ? { day: run.work.time.day, quest: entry.id, node: null, kind: 'closed', branch: 'failed' } : { day: run.work.time.day, quest: entry.id, node: null, kind: 'ending', branch: endingId })
  })
  if (text !== undefined) run.story.push(endSentence(forStory(`結局${e?.title ? `「${e.title}」` : ''}：${text}`)))
  run.beats.push({
    layer: 'meat', text: `「${titleOfEntry(entry)}」${failed ? '失敗了' : '走到了結局'}${e?.title ? `：${e.title}` : ''}。${text !== undefined ? endSentence(text) : ''}`, tag: END_TAG, data: { quest: entry.id, ending: endingId, ...(failed ? { failed: true } : {}) },
  })
}

/** 走到結局那一拍的字（結局的名字與結局的字）：接進摘要與結果的句子，紀錄才看得到；這一份沒有走到結局是空的。 */
const endingLines = (run: Run): string[] => run.beats.filter((b) => b.tag === END_TAG).map((b) => b.text)

/** 活動交回時接進結束報告結果的句子：任務的結果與提醒，走到結局再加結局那一句（不帶句尾的句號，由收的人補）。 */
const returnLines = (run: Run): string[] => [...run.lines, ...run.notes, ...endingLines(run)].map((n) => n.replace(/。+$/, ''))

/** 這一點做完的版本：進入時記的 picked；記的不在了（世界包改過）就照現在的計數器重選。 */
function settledVariant(k: Kernel, state: GameState, l: Loaded): Variant | null {
  const list = l.c.variants
  if (!list) return null
  const id = readStore(state).active[l.entry.id]?.picked[l.c.id]
  return list.find((v) => v.id === id) ?? pickVariant(k, state, list)
}

type Branch = 'success' | 'fail' | 'alt'
const sceneWhen = (when: unknown, branch: Branch): boolean => when === 'always' || (when === 'fail' ? branch === 'fail' : branch !== 'fail')

/**
 * 這一條路徑上會開的成人場景設定（選了的選項帶的優先，沒有才看任務點的）與同一處的 cast（這一場的臨時對象；0is）：
 * 標籤沒被關、有人登記 scene、臨時對象的性別沒有全被內容篩選關掉（sceneCastOpen）才算；沒有是 null。
 * 不看 when 與成敗（那是 sceneWhen）。
 */
function openableScene(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null): { scene: Record<string, unknown>; cast: SceneCast[] } | null {
  const holder = opt && opt.raw.adult_scene !== undefined ? opt.raw : l.c.raw
  const scene = holder.adult_scene
  if (!isRecord(scene) || !k.activity.get('scene') || !tagsAllowed(state.rules, [...l.c.tags, ...(opt?.tags ?? [])])) return null
  const cast = sceneCastOf(holder.cast)
  return sceneCastOpen(state.rules, cast) ? { scene, cast } : null
}

/**
 * `adult_scene.when: always`（DATA 第 4 節：不論成敗都走向場景）而且場景真的開得了：檢定失敗又沒寫 `fail` 時不走 retry，照結算並開場景（0bs）。
 * 場景開不了（標籤被關、沒人登記 scene、臨時對象的性別全被關掉）時沒有「不論成敗」可言，維持原本的 retry。
 */
const failSettles = (k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null): boolean => openableScene(k, state, l, opt)?.scene.when === 'always'

/**
 * 這一點的對象（id；去重、保留順序；v0.1.7 起，verify-v017-B 的 B14）：
 *   1. 任務點掛在人身上的那個人；
 *   2. 場景設定列的人（不含主角）：選了的選項的，沒有就看任務點的；還沒選（opt 是 null）的選擇點看每一個選項的；
 *   3. 開頭的人（找人談的那個人、出門找你的人、敲門的那位流竄 AI）：這一步的字提到他才算（openerInStep）；
 *   4. 這一步的字提到、而且人就在主角身邊（或在隊上）的 NPC。
 * 這一步的字：任務點的名稱與 nodeOwnText、選了的選項的 label 與 optionText。寫正文的「在場的人」與算關係看的人（掛點 relate.cast 的回答，questCast；0cn）都照它，
 * 所以不相干的開頭人物不會被寫成對象、也不會加減好感。還不是角色的固定 NPC 也在（id 就是 NPC 的 id）；流竄 AI 是 rogue_ai 的 id（算關係只留 NPC，不收牠）。
 */
export function targetIds(k: Kernel, state: GameState, l: { entry: QuestEntry; c: CompiledNode }, opt: CompiledOption | null): string[] {
  const ids = fixedTargets(state, l, opt)
  const text = [titleNamed(k, state, l.c.title), nodeOwnText(k, state, l), ...(opt ? [causeOfOption(state, opt.label, k) ?? opt.label, optionText(k, state, opt)] : [])].filter(isText).join('\n')
  const opener = openerInStep(k, state, l.entry, text)
  // 流竄 AI 另有一筆同名的 NPC（場景用它）：已經在裡面就不重複列
  if (opener !== null && opener !== state.pc && !ids.some((id) => whoName(k, state, id) === whoName(k, state, opener))) ids.push(opener)
  for (const id of mentionedHere(k, state, text)) if (!ids.includes(id)) ids.push(id)
  return ids
}

/** 資料寫明的人（targetIds 的 1、2）：任務點掛在人身上的那個人、場景設定列的人。 */
function fixedTargets(state: GameState, l: { c: CompiledNode }, opt: CompiledOption | null): string[] {
  const ids: string[] = []
  // 代號（$pc、這一場的臨時對象 $a～$d）不是人：臨時對象生成之後才有 id，寫正文的對象由 questCast 從開出去的場景設定補（0is）
  const add = (v: unknown): void => { if (typeof v === 'string' && v !== '' && !v.startsWith('$') && v !== state.pc && !ids.includes(v)) ids.push(v) }
  const at = l.c.raw.at
  if (isRecord(at) && at.where === 'npc') add(at.npc)
  const own = opt?.raw.adult_scene ?? l.c.raw.adult_scene
  for (const scene of own === undefined && opt === null ? l.c.options.map((o) => o.raw.adult_scene) : [own]) {
    if (!isRecord(scene)) continue
    if (Array.isArray(scene.with)) scene.with.forEach(add)
    if (Array.isArray(scene.circles)) for (const c of scene.circles) if (Array.isArray(c)) c.forEach(add)
  }
  return ids
}

/**
 * 這一點的對象的名字（給摘要用）：targetIds 裡查得到名字的，去重、保留順序。檢定不看對象，資料也沒寫這一次是對誰做的，
 * 所以只列確定的：資料寫明的人（fixedTargets），以及選項的 label（不是選擇點的是任務點的名稱）寫出名字的人；
 * 只在敘述裡提到的（橘靜來要人，千早在旁邊）不寫成對象（v0.1.7 F19）。
 */
function targetNames(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null): string[] {
  const out: string[] = []
  const fixed = fixedTargets(state, l, opt)
  const what = opt ? causeOfOption(state, opt.label, k) ?? opt.label : titleNamed(k, state, l.c.title)
  for (const id of targetIds(k, state, l, opt)) {
    const name = whoName(k, state, id)
    if (name !== id && !out.includes(name) && (fixed.includes(id) || namedIn(k, state, id, what))) out.push(name)
  }
  return out
}

/**
 * 現在開著的任務點（視窗還沒關）約在這裡的人（id；v0.1.7 決定 13，verify-v017-C 第 6 節甲案）：這一步的對象（targetIds；等場景、戰鬥時照選了的選項）。
 * 不看作息、不擋任何事，只讓送給 AI 的請求把他寫成在場。沒有開著的任務點、或開出去的是委託（人已經離開去做那一趟）是空的。只讀。
 */
export function questHere(k: Kernel, state: GameState): string[] {
  const w = windowOf(state)
  if (!w || (w.step === 'wait' && w.launched === 'commission')) return []
  try {
    const l = load(k, state, w.quest, w.node)
    return targetIds(k, state, l, w.option !== undefined ? l.c.options.find((o) => o.label === w.option) ?? null : null)
  } catch (e) { if (e instanceof ActionBlocked) return []; throw e }
}

/** 這一步是什麼（給摘要用）：選了的選項的 label（$pc 換成主角的名字），非 choice 的任務點用任務點的名稱；後面接對象（有就接）。 */
function stepLabel(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null): string {
  const what = opt ? noAdultMark(causeOfOption(state, opt.label, k) ?? opt.label) : l.c.title
  const who = targetNames(k, state, l, opt)
  return `選了「${what}」${who.length > 0 ? `（對象：${who.join('、')}）` : ''}`
}

/** 寫正文的 next 最多列幾個任務點（暫定；0e1）。 */
export const NEXT_NODES_MAX = 3

/** 同一條線上，before 還做不了、after 做得了的任務點（availability；不含 self；照資料的順序）。after 裡線不在進行中是空的；before 裡線還沒開頭時，after 開著的都算。 */
function openedNodes(k: Kernel, before: GameState, after: GameState, entry: QuestEntry, self: string): CompiledNode[] {
  const a1 = peekStore(after).active[entry.id]
  if (!a1) return []
  const a0 = peekStore(before).active[entry.id]
  const blocked0 = blockedFlags(entry, before)
  const blocked1 = blockedFlags(entry, after)
  return nodeList(entry).filter((node) => String(node.id ?? '') !== self && availability(k, after, entry, a1, node, blocked1).open
    && !(a0 && availability(k, before, entry, a0, node, blocked0).open)).map((node) => compiledNode(k, node))
}

/**
 * 選了這個選項之後，新開的下一步是不是一定是成人場景（v0.1.7 決定 5；verify-v017-D 的 D18）：照成功的那一份結果立旗標、記這一點做完，
 * 新開的任務點至少一個、而且每一個都只能走進場景（任務點自己帶，或看得到的選項全部帶）才算；同時開出別的步驟的不算。
 * 只看旗標與任務點的進度（效果不試算）；會走完線的選項不算。只給畫面標記，不擋、不改任何規則。
 */
function leadsToScene(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption): boolean {
  const out = opt.success
  const extras = [...opt.extra, ...l.c.extra].filter((e) => tagsAllowed(state.rules, e.tags))
  if (!out && extras.length === 0) return false
  if (out?.complete) return false
  const after: GameState = { ...state, flags: { ...state.flags }, ext: { ...state.ext } }
  for (const f of out?.flags ?? []) after.flags[storyFlag(f)] = true
  for (const e of extras) {
    if (!requiresHold(k, after, e.requires)) continue
    if (e.outcome.complete) return false
    for (const f of e.outcome.flags) after.flags[storyFlag(f)] = true
  }
  const s = readStore(state)
  const a = s.active[l.entry.id]
  if (!a) return false
  a.nodes[l.c.id] = 'done'
  a.picks[l.c.id] = opt.label
  delete s.window
  after.ext[EXT] = s
  const opened = openedNodes(k, state, after, l.entry, l.c.id)
  if (opened.length === 0) return false
  const blocked = blockedFlags(l.entry, after)
  return opened.every((c) => {
    const next: Loaded = { entry: l.entry, a, c }
    if (c.kind !== 'choice') return openableScene(k, after, next, null) !== null
    const seen = c.options.filter((o) => optionVisible(k, after, o, blocked))
    return seen.length > 0 && seen.every((o) => openableScene(k, after, next, o) !== null)
  })
}

/**
 * 這一步開出來的下一步（寫正文的 <report> 的 next；0e1）：同一條線上，結算之前還做不了、結算之後做得了的任務點（availability；不含這一點），
 * 照資料的順序、最多 NEXT_NODES_MAX 個；一行一點「任務「線」的下一個任務點「名」：本文」（本文照結算之後的狀態讀 nodeOwnText，和那一點的視窗同一句；
 * 沒寫字只有名字）。線走完了、不在進行中、沒有新開的點是空的。只讀，不改狀態。
 * 例：第一週 ④ 選「下去打」只立旗標、開出 ④a（開戰那一點）——④ 的正文只寫決定下去，潛下去、在子網裡打是 ④a 的事。
 */
export function nextStory(k: Kernel, before: GameState, after: GameState, entry: QuestEntry, self: string): string[] {
  const out: string[] = []
  for (const c of openedNodes(k, before, after, entry, self).slice(0, NEXT_NODES_MAX)) {
    const body = nodeOwnText(k, after, { c })
    out.push(endSentence(forStory(`任務「${titleOfEntry(entry)}」的下一個任務點「${titleNamed(k, after, c.title)}」${body !== undefined ? `：${body}` : ''}`)))
  }
  return out
}

/**
 * 結算一個任務點的一支（success 或 fail）：照 DATA 14.6 的順序，寫進進度。own：結果有資料寫的字（沒有時那一拍是程式組的一句）。
 * chosen：玩家這一步在視窗裡按了選項（settleDraft；戰鬥、委託交回的結算不是，那一句照舊「做完了」）。
 * record：這一步做完請 media 記一則素材（0g2；預設跟著 chosen）：玩家在視窗裡做完的、和沒有動作自己結算的故事點才記；戰鬥、輿論戰、委託交回的結算
 * 那一段活動自己記過了，不再記。這一步開出別的活動（成人場景）時也不記（那一段活動自己記）。
 * 成人場景（0ki）：這一步要開場景時，結果（旗標、文字、獎勵）與結局獎勵都先不算：只開場景、視窗記下「等場景、照哪一支結算」，場景結束（activity.end）才回到這裡結算
 * （afterScene：這一次是場景結束後的結算，不再開場景）。以前先結算再開場景，結果文字與結局獎勵排在場景前面。
 * 失敗而結果寫了 retry：不算做完，走 settleRetry。
 */
function settleNode(run: Run, l: Loaded, opt: CompiledOption | null, branch: Branch, chosen = false, record = chosen, afterScene = false): { ending: string | null; own: boolean; retried?: { text: string | undefined } } {
  const k = run.k
  const holder = opt ?? l.c
  // alt（第三種結局）：只有選項或檢定明確導向才走；沒寫 alt 結果時當成功
  let out = branch === 'alt' ? holder.alt ?? holder.success : holder[branch]
  // always 的場景、檢定失敗又沒寫 fail（0bs）：這一步只寫了一份結果（success），失敗照樣結算它（旗標、extra、complete 一樣給，線才走得下去）；失敗的程度在 quest.roll 那一拍
  if (branch === 'fail' && !out && failSettles(k, run.work, l, opt)) out = holder.success
  const qid = l.entry.id
  // 委託交回的結算不算：人在委託那一趟，不在約的地方（同 questHere）
  run.here = windowOf(run.start)?.launched === 'commission' ? [] : targetIds(k, run.work, l, opt)
  // 傳奇終幕（M6-legend）：做完的那一版（進入時記的 picked）的 ending 就是結局；節點自己寫的 success 照樣先結算
  const variant = branch === 'success' && !opt && l.c.variants ? settledVariant(k, run.work, l) : null
  if (variant?.ending) out = { ...(out ?? emptyOutcome()), complete: variant.ending }
  const source = `${qid}.${l.c.id}`
  const picked = opt?.label ?? null
  const at = { quest: qid, node: l.c.id }
  // 成人場景：標籤沒被關、有人登記 scene、成功程度對得上 when 才進；不進時結果照給。
  // 只開這一條路徑上的那一個（M7-small-12；dev/adr/0067）：選了的選項帶了就開它的，沒選的選項的場景不看；
  // 選項沒帶就看任務點的（載入檢查擋「任務點與它的選項都帶」，所以兩者不會同時有）
  const open = afterScene ? null : openableScene(k, run.work, l, opt)
  if (open && sceneWhen(open.scene.when, branch)) {
    // 起因（0o 後續）：玩家選的那個選項的文字放進場景的 origin.ext.cause，開場的交代照它寫；任務點直接帶的（沒選項）或選項沒字就不帶，開場退回任務名
    const cause = causeOfOption(run.work, opt?.label, k)
    // 場景的對象：$pc 換成主角的 id（和事件一樣）；這一場的臨時對象（cast，0is）先生成；固定的 NPC 還不是角色時先經 director.cast 請他到場，
    // 變更排在這份報告裡（場景要求對象已經在場）。臨時對象生不出來就不開這一場，結果照給
    const setup = sceneSetupOf(k, run.work, open.scene, qid, open.cast)
    if (setup) {
      run.apply(setup.changes)
      run.launch.push({ kind: 'scene', setup: setup.setup, origin: { by: OWNER, ref: source, ext: { quest: qid, node: l.c.id, ...(cause !== undefined ? { cause } : {}) } } })
      run.store((s) => { s.window = { quest: qid, node: l.c.id, step: 'wait', ...(opt ? { option: opt.label } : {}), launched: 'scene', branch } })
      run.beats.push({
        layer: 'meat', ...(run.work.pc ? { actor: run.work.pc } : {}), text: `${l.c.title}：接下來是成人場景。`, tag: ACT_ACTION, data: { quest: qid, node: l.c.id, ...(opt ? { option: opt.label } : {}), action: 'scene' },
      })
      return { ending: null, own: false }
    }
    run.notes.push('這一場的對象生不出來，成人場景沒有開')
  }
  if (branch === 'fail' && out?.retry) return settleRetry(run, l, opt, out, chosen && !afterScene)
  // 結果的一句話：text 之後接上 text_if 現在成立的段落（0by）；在結算之前讀狀態，這一步自己立的旗標不會讓它的分支成立
  const outText = out ? named(k, run.work, textWith(k, run.work, out.text, out.text_if)) : undefined
  if (out) run.outcome(out, source, at)
  const extraEnd = run.extras([...(opt?.extra ?? []), ...l.c.extra], source, at)
  // 任務點自己的 feed、later 欄位（走完這一點之後出現／結算時排）
  const mine: Effect[] = []
  for (const kind of ['feed', 'later'] as const) {
    if (!k.effects.has(kind)) continue
    mine.push(...convertFeed(k, kind, l.c.raw[kind], { refs: false }).items.map((x) => ({ kind, ...x }) as Effect))
  }
  run.effects(mine)
  const rules = questRules(k)
  run.store((s) => {
    const a = s.active[qid]
    if (!a) return
    a.nodes[l.c.id] = 'done'
    dropHeld(a, l.c.id)
    if (picked !== null) a.picks[l.c.id] = picked
    if (s.window?.quest === qid && s.window.node === l.c.id) delete s.window
    pushLog(s, rules, { day: run.work.time.day, quest: qid, node: l.c.id, kind: 'node', branch: picked })
  })
  // 結果沒寫字時程式組的一句：選了選項的寫「選了哪一個」（0e1：任務點的名字常常是接下來那件事，例：第一週 ④「第一場內海的仗」選「下去打」只是決定下去、
  // 開出 ④a 去打，寫成「第一場內海的仗：做完了」會讓摘要與寫正文以為仗打完了）；沒有選項的照舊「做完了」，失敗「沒有成功」
  const chose = chosen && opt ? noAdultMark(causeOfOption(run.work, opt.label, k) ?? opt.label) : null
  const line = outText ?? (branch === 'fail' ? `${l.c.title}：沒有成功。` : chose !== null ? `${l.c.title}：選了「${chose}」。` : `${l.c.title}：做完了。`)
  // 寫正文的 <story>（0cn）：資料寫的結果那一句（含成立的 text_if）；沒寫 text 時是程式組的一句，不算玩家讀的敘事、不放
  if (outText !== undefined) run.story.push(endSentence(forStory(`結果：${outText}`)))
  run.beats.push({
    layer: 'meat', ...(run.work.pc ? { actor: run.work.pc } : {}), text: line, tag: NODE_TAG, data: { quest: qid, node: l.c.id, branch: picked, outcome: branch },
  })
  let ending: string | null = null
  // 結果自己寫的 complete 先，沒寫看成立的 extra
  const complete = out?.complete || extraEnd
  if (complete) {
    ending = complete === true ? defaultEnding(l.entry) : complete
    finishEnding(run, l.entry, ending)
  }
  // 這一步開出來、還沒發生的下一步（0e1）：寫正文的 <report> 的 next（不寫它發生）
  if (!ending) run.next.push(...nextStory(k, run.start, run.work, l.entry, l.c.id))
  if (record && run.launch.length === 0) run.apply(recordNode(k, run.work, `${qid}.${l.c.id}`, `${titleOfEntry(l.entry)}：${titleNamed(k, run.work, l.c.title)}`))
  return { ending, own: outText !== undefined }
}

/**
 * 失敗而結果寫了 retry（DATA 14.6；使用者 2026-12-23：檢定失敗照付代價、步驟留著可以再試）：旗標與效果照套，但這一點不算做完——
 * 不記 done、picks、日誌的任務點與素材，extra 與任務點自己的 feed、later 等真的做完才套。
 * stay：玩家在視窗裡按的，視窗留著直接再做（結果那一句接在擲骰那一拍，視窗看得到）。
 * 不是 stay（戰鬥、輿論戰、委託、場景交回的）：關掉視窗，任務點回到清單，那一拍照 quest.node 記（畫面的結果小窗看它；穿著照「這一點結束」脫掉，下次進來重新換上）。
 */
function settleRetry(run: Run, l: Loaded, opt: CompiledOption | null, out: Outcome, stay: boolean): { ending: null; own: boolean; retried: { text: string | undefined } } {
  const k = run.k
  const qid = l.entry.id
  const outText = named(k, run.work, textWith(k, run.work, out.text, out.text_if))
  run.outcome(out, `${qid}.${l.c.id}`, { quest: qid, node: l.c.id })
  if (outText !== undefined) run.story.push(endSentence(forStory(`結果：${outText}`)))
  if (stay) {
    const roll = run.beats.find((b) => b.tag === 'quest.roll')
    if (roll && outText !== undefined) roll.text = joinSentences([roll.text, outText])
  } else {
    run.store((s) => {
      if (s.window?.quest === qid && s.window.node === l.c.id) delete s.window
      const a = s.active[qid]
      if (!a) return
      if (l.c.variants) delete a.picked[l.c.id]
      if (a.dressed) a.dressed = a.dressed.filter((x) => x !== l.c.id)
    })
    run.beats.push({
      layer: 'meat', ...(run.work.pc ? { actor: run.work.pc } : {}), text: joinSentences([outText ?? `${l.c.title}：沒有成功。`, '這一步還可以再試。']),
      tag: NODE_TAG, data: { quest: qid, node: l.c.id, branch: opt?.label ?? null, outcome: 'fail', retry: true },
    })
  }
  run.next.push(...nextStory(k, run.start, run.work, l.entry, l.c.id))
  return { ending: null, own: outText !== undefined, retried: { text: outText } }
}

/**
 * 再做一次檢定要花幾小時：失敗的結果寫了 time 就照寫的（寫的是跳到星期幾時說不出小時數，回 null），沒寫是 retry_hours。
 */
function retryHours(k: Kernel, fail: Outcome | undefined): { written: boolean; hours: number | null } {
  const spent = (fail?.effects ?? []).filter((e) => e.kind === 'time')
  if (spent.length === 0) return { written: false, hours: questRules(k).retry_hours }
  const hours = spent.map((e) => e.hours)
  return { written: true, hours: hours.every((h): h is number => typeof h === 'number') ? hours.reduce((a, b) => a + b, 0) : null }
}

/** 任務點做完請 media 記一則（0g2）：掛點 media.record（字串名字問，沒裝 media 就沒有；來源種類 quest，類型照規則表 source_type.quest，預設日常）。 */
function recordNode(k: Kernel, state: GameState, ref: string, label: string): Change[] {
  const out: Change[] = []
  const ask = k.hooks.run as unknown as (name: string, payload: unknown) => Array<{ owner: string; result: unknown }>
  for (const a of ask.call(k.hooks, 'media.record', { state, source: { kind: 'quest', ref }, label })) if (Array.isArray(a.result)) out.push(...clone(a.result as Change[]))
  return out
}

function draft(state: GameState, action: string, result: string, summary: string, run: Run | null, extra: Partial<ReportDraft> = {}): ReportDraft {
  const lines = run ? [...run.lines, ...run.notes.map((n) => n.replace(/。+$/, ''))] : []
  const story = run ? run.story : []
  const next = run ? run.next : []
  const narration = { ...(lines.length > 0 ? { results: lines } : {}), ...(story.length > 0 ? { story: [...story] } : {}), ...(next.length > 0 ? { next: [...next] } : {}) }
  const d: ReportDraft = {
    kind: 'event', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: run ? run.beats : [], changes: run ? run.changes : [],
    // 摘要的每一句照 endSentence 收尾再接（0cn：資料的結果句常常沒有句號，「…貼到主角的身邊親密度（小麥）：+4」黏在一起）
    // 走到結局時結局那一句（名字與結局的字）也接上：紀錄沒有正文時只畫摘要（v0.1.7）
    outcome: { result, summary: joinSentences([summary, ...(run ? endingLines(run) : []), ...lines]) },
    ...(Object.keys(narration).length > 0 ? { narration } : {}),
    ...(run && run.clamps.length > 0 ? { clamps: run.clamps } : {}),
    ...(run && run.launch.length > 0 ? { launch: run.launch, ...(run.launch.some((x) => x.kind === 'scene') ? { adult: true } : {}) } : {}),
    ...extra,
  }
  return d
}

// ---- 這一步現在做得了嗎 ----

/**
 * 玩家讀到的任務字裡的代號換成名字（0e2：$pc、$pc.fixer_npc 等；roles.ts 的 fillPcNames）。視窗、<story>、next、結果的那一句都走這一道，所以畫面、寫正文與報告讀到的是同一句。
 * 存檔不記換好的字：每次從內容現讀現換。
 */
const named = (k: Kernel, state: GameState, text: string | undefined): string | undefined => (text === undefined ? undefined : fillPcNames(k, state, text))

/** 任務點的名稱（顯示用；標題裡寫了代號也換，0e2）。 */
const titleNamed = (k: Kernel, state: GameState, title: string): string => fillPcNames(k, state, title)

/** 任務點自己寫的字：text 之後接上 text_if 現在成立的段落（0by）；兩者都沒有是 undefined。 */
const nodeOwnText = (k: Kernel, state: GameState, l: Pick<Loaded, 'c'>): string | undefined =>
  named(k, state, textWith(k, state, isText(l.c.raw.text) ? (l.c.raw.text as string) : undefined, l.c.text_if))

/** 任務點的一句話（視窗與開視窗那一拍）：nodeOwnText；兩者都沒有是程式組的一句。 */
const nodeText = (k: Kernel, state: GameState, l: Loaded): string => nodeOwnText(k, state, l) ?? `${titleOfEntry(l.entry)}：${titleNamed(k, state, l.c.title)}。`

/** 選項的一句話（視窗的選項）：選項的 text 之後接上 text_if 現在成立的段落（0by）；兩者都沒有是 undefined。 */
const optionText = (k: Kernel, state: GameState, o: CompiledOption): string | undefined =>
  named(k, state, textWith(k, state, isText(o.raw.text) ? (o.raw.text as string) : undefined, o.text_if))

/** 接著開的任務點給寫正文的 <story>（launchedNarration 的 story）。 */
export const nodeStoryOf = (k: Kernel, state: GameState, quest: string, node: string): string[] => launchedNarration(k, state, quest, node).story

/**
 * 玩家在任務視窗讀到的字（寫正文的 <story>；0cn；dev/adr/0091）：哪一條線的哪一個任務點與它的一段（nodeOwnText；沒寫字只有名字）、
 * 選了的選項（label 的 $pc 換成主角的名字，加上 optionText）。和視窗用同一組函式、同一刻的狀態（結算之前），所以和玩家讀到的一字不差。
 * 結果的那一句由 settleNode 接在後面。每一段照 endSentence 收尾。
 */
function nodeStory(k: Kernel, state: GameState, l: Pick<Loaded, 'entry' | 'c'>, opt: CompiledOption | null): string[] {
  const head = `任務「${titleOfEntry(l.entry)}」的任務點「${titleNamed(k, state, l.c.title)}」`
  const body = nodeOwnText(k, state, l)
  const out = [body !== undefined ? `${head}：${body}` : head]
  // 設計備註裡給 AI 的寫法指示（0hk）：玩家的視窗讀不到，寫正文的 <story> 帶
  for (const h of writeHints(l.c.raw.design_note)) out.push(`這一段的寫法：${h}`)
  if (opt) {
    const t = optionText(k, state, opt)
    out.push(`你選了「${noAdultMark(causeOfOption(state, opt.label, k) ?? opt.label)}」${t !== undefined ? `：${t}` : ''}`)
  }
  return out.map((t) => endSentence(forStory(t)))
}

/**
 * 接著開的任務點給寫正文的字（找人談的第一個任務點、談進行中的任務點；quest 的 triggers.ts）：story 是 nodeStory。線不在進行中、找不到這一點是空的。
 * 沒有動作的故事點一開就當場結算、不會另外送寫正文：結果那一句、結局的字與開出來的下一步一起給（照 openNode 會算出來的，只讀；v0.1.7）。
 */
export function launchedNarration(k: Kernel, state: GameState, quest: string, node: string): { story: string[]; next: string[] } {
  try {
    const l = load(k, state, quest, node)
    if (settlesOnOpen(l.c)) {
      try {
        const n = openNode(k, state, quest, node).narration
        return { story: [...(n?.story ?? [])], next: [...(n?.next ?? [])] }
      } catch (e) { if (!(e instanceof ActionBlocked)) throw e }
    }
    return { story: nodeStory(k, state, l, null), next: [] }
  } catch (e) { if (e instanceof ActionBlocked) return { story: [], next: [] }; throw e }
}

/** 任務點在「這裡」列出來時的灰掉原因（allies 沒到齊、玩法沒裝、choice 沒有選得了的選項）；做得了是 null。 */
function actionReason(k: Kernel, state: GameState, l: Loaded, blocked: ReadonlySet<string>): string | null {
  const miss = alliesMissing(state, l.c.allies)
  if (miss.length > 0) return alliesReason(k, miss)
  if (l.c.kind === 'choice') {
    const visible = l.c.options.filter((o) => optionVisible(k, state, o, blocked))
    if (visible.length === 0) return '現在沒有可以選的。'
    return stepBlock(k, state, l.c, blocked)
  }
  const why = stepBlock(k, state, l.c, blocked)
  if (why) return why
  // 傳奇終幕：現在選不出版本（when 讀了計數器以外的東西、剛好都不成立又沒有預設版）就灰掉
  if (l.c.variants && pickVariant(k, state, l.c.variants) === null) return NO_VARIANT
  return null
}

/** 街區開頭那一幕還等著回答（M6-quest-start）：先回答它，任務點不能開。 */
const INTRO_BUSY = '先回答眼前這件事（接下來，或現在不管）。'

/** 站在這個地方（格子地圖的種類 mapKind）時，這條線現在列得出來的任務點與灰掉的原因（k.grid.usesOf 的回答）。 */
export function questUses(k: Kernel, state: GameState, mapKind: string | null, marker?: string): GridUse[] {
  if (!state.pc) return []
  const store = peekStore(state)
  const out: GridUse[] = []
  const busy = k.activity.blockOf(state, `commit:${OPEN_ACTION}`) ?? (introOf(k, state) ? INTRO_BUSY : null)
  for (const qid of Object.keys(store.active)) {
    const entry = questEntry(k, qid)
    if (!entry || !tagsAllowed(state.rules, entry.tags)) continue
    const a = store.active[qid]!
    const blocked = blockedFlags(entry, state)
    for (const node of nodeList(entry)) {
      const c = compiledNode(k, node)
      if (!availability(k, state, entry, a, node, blocked).open) continue
      // 等別處立旗標才算做完的點（0jn wait_for）：按它沒有用，不列按鈕（它的進度寫在日誌與左欄）
      if (waitForOf(c.raw)) continue
      // 掛在人身上、而那個人在隊上：只在他的對話選單（triggers.ts 的 topicRows），不跟著站的那一格（設施、地標）出現（0ll-B-3：水塔旁的小麥）；
      // 人在店裡顧店（不在隊上）時照舊掛在顧店的人身上（0ju-A）
      if (isRecord(c.raw.at) && c.raw.at.where === 'npc' && typeof c.raw.at.npc === 'string' && state.party.includes(c.raw.at.npc)) continue
      if (!hereMatches(k, state, c.raw.at, mapKind, marker)) continue
      out.push({ id: useId(qid, c.id), name: `任務：${c.title}`, block: busy ?? actionReason(k, state, { entry, a, c }, blocked) })
    }
  }
  return out
}

// ---- 開視窗 ----

/**
 * 這個任務點現在開不開得了：先回第一個擋住的原因（一句完整的話），開得了是 null。openNode 的前置檢查（順序、字句都和它一樣），唯讀；
 * 話題列（對話選單的「任務：…」，triggers.ts 的 topicRows）用它寫灰掉的原因，不必真的組一份報告。線不在進行中、沒有這個任務點也是原因。
 */
export function nodeOpenBlock(k: Kernel, state: GameState, quest: string, nodeId: string): string | null {
  let l: Loaded
  try { l = load(k, state, quest, nodeId) } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return openBlockOf(k, state, l)
}

function openBlockOf(k: Kernel, state: GameState, l: Loaded): string | null {
  if (introOf(k, state)) return INTRO_BUSY
  const w = windowOf(state)
  if (w) {
    if (w.quest === l.entry.id && w.node === String(l.c.id)) return '這一步已經開著了。'
    const cur = questEntry(k, w.quest)
    return `「${cur ? titleOfEntry(cur) : w.quest}」正在進行，先把這一步做完。`
  }
  const blocked = blockedFlags(l.entry, state)
  const av = availability(k, state, l.entry, l.a, l.c.raw, blocked)
  if (!av.open) return av.reason
  if (!hereMatches(k, state, l.c.raw.at, currentMapKind(k, state))) return '你不在這個任務點的地方。'
  // 等別處立旗標才算做完的點（0jn wait_for）：按它沒有用，原因寫它在等什麼
  const wait = waitForOf(l.c.raw)
  if (wait) return `這一步不用按：${wait.text}。`
  return actionReason(k, state, l, blocked)
}

/** 沒有動作的故事點：開了就當場結算，沒有視窗。 */
const settlesOnOpen = (c: CompiledNode): boolean => nodeAction(c) === null && c.kind === 'story'

/**
 * 按下去會當場走到結局的任務點（故事點，沒有視窗）：回它的報告草稿（和 openNode 同一份），給畫面走「提交並寫正文」；
 * 其餘的點（開視窗的、結算了線還沒走完的、現在開不了的）是 null，照舊用活動 quest 開（v0.1.7 結局文字）。
 */
export function endingDraft(k: Kernel, state: GameState, quest: string, nodeId: string): ReportDraft | null {
  try {
    if (!settlesOnOpen(load(k, state, quest, nodeId).c)) return null
    const d = openNode(k, state, quest, nodeId)
    return d.timeline.some((b) => b.tag === END_TAG) ? d : null
  } catch (e) { if (e instanceof ActionBlocked) return null; throw e }
}

/** 開一個任務點的視窗（報告 quest.open；story 開了就結算，報告是 quest.node）。不成立丟 ActionBlocked（原因是一句完整的話）。 */
export function openNode(k: Kernel, state: GameState, quest: string, nodeId: string): ReportDraft {
  const l = load(k, state, quest, nodeId)
  const why = openBlockOf(k, state, l)
  if (why) throw new ActionBlocked(why)

  const run = new Run(k, state, true)
  const id = `quest:${quest}:${nodeId}`
  // 任務點的 dress：第一次處理這一點時套用（until 固定是這一點結束）；有人註冊 dress 效果才給
  let dressed = false
  if (isRecord(l.c.raw.dress) && k.effects.has('dress') && !l.a.dressed?.includes(nodeId)) {
    run.effects([{ ...clone(l.c.raw.dress), kind: 'dress', id, until: 'node' } as Effect])
    dressed = true
  }
  const story = settlesOnOpen(l.c)
  run.store((s) => {
    const a = s.active[quest]
    if (!a) return
    if (a.nodes[nodeId] === undefined) a.nodes[nodeId] = 'open'
    if (dressed) a.dressed = [...(a.dressed ?? []), nodeId]
    if (!story) s.window = { quest, node: nodeId, step: 'open' }
  })
  const text = nodeText(k, run.work, l)
  run.beats.unshift({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: OPEN_ACTION, data: { quest, node: nodeId } })
  run.story.push(...nodeStory(k, run.work, l, null))
  if (story) {
    const done = new Run(k, run.work, true)
    const { ending } = settleNode(done, { ...l, a: readStore(run.work).active[quest]! }, null, 'success', false, true)
    run.changes.push(...done.changes)
    run.lines.push(...done.lines)
    run.clamps.push(...done.clamps)
    run.beats.push(...done.beats)
    run.launch.push(...done.launch)
    run.story.push(...done.story)
    run.next.push(...done.next)
    return draft(state, NODE_ACTION, ending ? `success:${ending}` : 'success', joinSentences([text, done.beats.find((b) => b.tag === NODE_TAG)?.text ?? '']), run)
  }
  return draft(state, OPEN_ACTION, 'open', text, run)
}

// ---- 檢定 ----

interface CheckSpec { attr: AttrId; skill: string; dc: number; dc_if: Array<{ requires: Condition[]; dc: number }> }

function checkSpecOf(k: Kernel, raw: unknown): CheckSpec | null {
  if (!isRecord(raw) || !isText(raw.skill) || !isText(raw.attr) || typeof raw.dc !== 'number') return null
  const dcIf = Array.isArray(raw.dc_if)
    ? raw.dc_if.filter(isRecord).map((d) => ({ requires: convertRequires(k, d.requires, { refs: false }).conditions, dc: Number(d.dc) }))
    : []
  return { attr: raw.attr as AttrId, skill: raw.skill as string, dc: raw.dc, dc_if: dcIf }
}

interface Plan { spec: CheckSpec; dc: number; roller: string; assist: boolean; situation: RollPart[]; tags: string[] }

/**
 * 這一次檢定誰擲、難度多少（W23；照事件：director 的 planCheck 同一套，不 import）：
 * 主角身上的事由主角擲；點或選項寫了 allies 時，由隊上這一項最好的人擲（一樣好的照隊伍的順序），另一位有同一項 2 級以上時協力 +2（挑加值最高的一位：assist_vs.<擲的人> 另加）。
 * DC ＝ dc_if 由上而下第一個成立的（沒有就是 dc）加存檔規則的難度偏移。
 */
function planCheck(k: Kernel, state: GameState, entry: QuestEntry, spec: CheckSpec, team: boolean): Plan {
  const tags = ['quest', ...(entry.tags ?? [])]
  const total = (actor: string): number => checkParts(k.stats, state, actor, { attr: spec.attr, skill: spec.skill, tags }).reduce((s, p) => s + p.value, 0)
  const pc = state.pc ?? 'pc'
  let roller = pc
  let help: AssistPick | null = null
  if (team) {
    // 主角在內海時只算也在內海的人（檢定標籤 net；netrun、dive 發的）：沒有橋、留在艙外的隊友不擲也不協助
    const inNet = (id: string): boolean => k.stats.checkTags(state, id, { attr: spec.attr, skill: spec.skill, tags }).includes(NET_TAG)
    const members = state.party.filter((id) => state.actors[id] && (!inNet(pc) || inNet(id)))
    let best = -Infinity
    for (const id of members) {
      const t = total(id)
      if (t > best) { best = t; roller = id }
    }
    // 協力挑加值最高的一位（一般 +2；assist_vs.<擲的人> 再加，調校「忠犬」；M7-tuning-engine E5；core/rules/vs.ts）
    help = assistFrom(k.stats, state, roller, members, spec.skill)
  }
  const assist = help !== null
  const hit = spec.dc_if.find((d) => requiresHold(k, state, d.requires))
  return { spec, dc: dcFor(hit ? hit.dc : spec.dc, state.rules), roller, assist, situation: help ? [{ label: '協力', value: help.value, source: 'situation' }] : [], tags }
}

function chanceOf(k: Kernel, state: GameState, p: Plan): number {
  const bonus = checkParts(k.stats, state, p.roller, { attr: p.spec.attr, skill: p.spec.skill, tags: p.tags }, p.situation).reduce((s, x) => s + x.value, 0)
  let ok = 0
  for (let n = 1; n <= 20; n++) {
    const d = computeDegree(n, n + bonus, p.dc)
    if (d === 'success' || d === 'critical') ok += 1
  }
  return Math.round((ok / 20) * 100)
}

export interface CheckView {
  skill: string
  skill_name: string
  attr: string
  attr_name: string
  dc: number
  roller: string
  roller_name: string
  assist: boolean
  /** 成功率（%） */
  chance: number
}

function checkView(k: Kernel, state: GameState, l: Loaded, raw: Raw, team: boolean): CheckView | undefined {
  const spec = checkSpecOf(k, raw.check)
  if (!spec) return undefined
  const p = planCheck(k, state, l.entry, spec, team)
  return {
    skill: spec.skill, skill_name: k.stats.skillName(spec.skill), attr: spec.attr, attr_name: k.stats.attrName(spec.attr), dc: p.dc, roller: p.roller,
    roller_name: state.actors[p.roller]?.name ?? p.roller, assist: p.assist, chance: chanceOf(k, state, p),
  }
}

// ---- 做這一步 ----

const ACTIVITY_OF: Record<string, string> = { combat: 'battle', netfight: 'battle', opinion: 'opinion', commission: 'commission' }

/** 開出去的活動的 origin：做完交回時照 by 與 ext 對回這一個任務點。 */
function originOf(l: Loaded, opt: CompiledOption | null, more: Record<string, unknown> = {}): Launch['origin'] {
  return { by: OWNER, ref: `${l.entry.id}.${l.c.id}`, ext: { quest: l.entry.id, node: l.c.id, ...(opt ? { option: opt.label } : {}), ...more } }
}

/** combat.map（special_map 的 id）：場地的名字進戰鬥的 place；地圖定義裡選填的 battle { cover, field } 是這個場地開打的遮蔽與場地效果。 */
function mapPart(k: Kernel, id: unknown): Record<string, unknown> {
  if (!isText(id) || !k.content.hasKind('special_map')) return {}
  const m = k.content.get<{ id: string; name?: string; battle?: { cover?: unknown; field?: unknown } }>('special_map', id)
  if (!m) return {}
  const b = isRecord(m.battle) ? m.battle : {}
  return {
    place: typeof m.name === 'string' ? m.name : id,
    ...(typeof b.cover === 'string' || isRecord(b.cover) ? { cover: clone(b.cover) } : {}), ...(isRecord(b.field) ? { field: clone(b.field) } : {}),
  }
}

/** 任務點寫好的一個敵人；grade 是 foes 那一組自己寫的等級（v0.1.8 S4），沒寫就照這一場的等級夾在他的範圍裡。 */
interface WrittenFoe { id: string; grade?: number }

/**
 * netfight 寫好的敵人照進場的人數縮減（v0.1.7 F17；ENEMIES 第 13 節）：和委託同一套點數與砍法（核心的 scaleEncounter），四個人以上原樣。
 * 那一套從尾巴砍，委託的組合一律把最重的寫在最前面；任務點的不一定，所以先把位階高的、同位階裡具名的排到前面再砍，留下來的照原本的順序。
 */
function fewerFoes(k: Kernel, foes: readonly WrittenFoe[], squad: number): WrittenFoe[] {
  const rows = foes.map(({ id }, i) => {
    const e = k.content.hasKind('enemy') ? k.content.get<ContentEntry & { rank?: UnitRank; named?: boolean }>('enemy', id) : undefined
    return { id, i, rank: e?.rank ?? ('minion' as UnitRank), named: e?.named === true }
  })
  const weight = (r: { rank: UnitRank; named: boolean }): number => encounterPoints([r.rank]) * 2 + (r.named ? 1 : 0)
  rows.sort((a, b) => weight(b) - weight(a) || a.i - b.i)
  return scaleEncounter(rows, encounterPoints(rows.map((r) => r.rank)), squad).foes.sort((a, b) => a.i - b.i).map((r) => foes[r.i]!)
}

/** 只給 id 的那一種（量平衡的程式與測試用）。 */
export const fewerNetFoes = (k: Kernel, foes: readonly string[], squad: number): string[] => fewerFoes(k, foes.map((id) => ({ id })), squad).map((f) => f.id)

/**
 * combat 與 netfight：戰鬥在人現在站的地方開（任務點要先到要地就先走 move 效果，開戰不傳送）。
 * combat 是現實戰（meat），netfight 直接開一場內海戰（net，不靠潛網；打完回到任務點，掉線照 jack_out 算脫離）。
 * 我方是隊上上得了這個戰場的人（核心的 battleEntrants；0dk）：內海只帶有橋、有甲板的，其餘留在外面（out，開戰那一拍寫出來）；
 * 現實沒有門檻，等於整隊。一個都上不了時 playBlock 早就擋下，這裡再擋一次（同一句）。
 * netfight 寫了 escort（0dn；dev/adr/0099）：沒有甲板的主角由帶的人帶潛照樣上場（escorted），借來的位置寫進開戰設定的 origin.ext.escort
 * （核心 BattleEscort；features/deck 在 unit.ready 裝到單位上，只在這一場）。主角本來就有甲板時不帶潛；甲板上沒裝武器構裝的，一樣寫進 escort.to，只借武器構裝（v0.1.6 S4）。
 * foes 的一組可以自己寫 grade（v0.1.8 S4）：照寫的算，不夾在那個敵人的範圍裡（features/enemies 的 enemy 來源）。
 * netfight 的敵人照進場的人數縮減（fewerFoes；被帶潛的也算一個），縮了就在開戰那一拍說一句（cut）；combat 照寫的放。
 */
function fightLaunch(k: Kernel, l: Loaded, state: GameState, opt: CompiledOption | null, raw: Raw, kind: 'combat' | 'netfight'): { launch: Launch; out: BattleEntryBlock[]; escort: BattleEscort | null; cut: string } {
  const spec = kind === 'netfight' ? escortOf(k, state, raw) : null
  const entrants = battleEntrants(k, state, state.party, fightMode(kind)!, escortEntryOpts(state, spec))
  if (entrants.in.length === 0 && entrants.out.length > 0) throw new ActionBlocked(kind === 'netfight' ? netOutWhy(k, state, entrants.out) : entrants.out.map((x) => x.why).join(''))
  const lendTo = spec ? [...(entrants.escorted ?? []), ...entrants.in.filter((id) => id === state.pc && !entrants.escorted?.includes(id) && !netArmed(k, state, id))] : []
  const escort: BattleEscort | null = spec && lendTo.length > 0
    ? { by: spec.by, to: lendTo, grade: spec.grade, firewall: spec.firewall, constructs: [...spec.constructs] }
    : null
  const c = isRecord(raw[kind]) ? raw[kind] as Raw : {}
  const written: WrittenFoe[] = []
  for (const f of Array.isArray(c.foes) ? c.foes.filter(isRecord) : []) {
    const n = typeof f.n === 'number' && f.n >= 1 ? Math.floor(f.n) : 1
    for (let i = 0; i < n; i++) written.push({ id: String(f.en), ...(typeof f.grade === 'number' ? { grade: f.grade } : {}) })
  }
  const squad = entrants.in.length
  const kept = kind === 'netfight' ? fewerFoes(k, written, squad) : written
  const foes = kept.map((f) => ({ from: 'enemy', ...f }))
  const cut = kept.length < written.length ? `進網的只有 ${squad} 人，對手照人數縮減：${written.length} 個減成 ${kept.length} 個。` : ''
  const grade = typeof c.grade === 'number' ? c.grade : typeof l.c.raw.grade === 'number' ? l.c.raw.grade : undefined
  const map = kind === 'combat' ? mapPart(k, c.map) : {}
  const { place, ...rest } = map
  const launch: Launch = {
    kind: 'battle',
    setup: {
      mode: fightMode(kind)!, allies: entrants.in.map((id) => ({ from: 'actor', id })), foes,
      ...(grade !== undefined ? { grade } : {}), ...rest,
      origin: { escapable: true, ...(place !== undefined ? { place } : {}), ...(escort ? { ext: { [ESCORT_EXT]: escort } } : {}) },
    },
    origin: originOf(l, opt, { ...(isText(c.defeat) ? { defeat_event: c.defeat } : {}), ...(isText(c.map) ? { map: c.map } : {}) }),
  }
  return { launch, out: entrants.out, escort, cut }
}

/** 開打輿論戰時選填的（和委託選路時的 desk、bring 同一種）：坐編輯台的人、帶進牌庫的料。沒給就照任務點的 setup；成不成立由輿論戰的開場檢查。 */
export interface OpinionPick {
  desk?: string[]
  bring?: string[]
}

/** 視窗裡做這一步（報告 quest.act 或 quest.node）。choice 要給選項的 label；開輿論戰的可以帶 pick；不成立丟 ActionBlocked。 */
export function actNode(k: Kernel, state: GameState, option?: string, pick: OpinionPick = {}): ReportDraft {
  const w = windowOf(state)
  if (!w) throw new ActionBlocked('現在沒有開著的任務點。')
  if (w.step === 'wait' && !staleWait(k, state, w)) throw new ActionBlocked(WAIT_BLOCK)
  const l = load(k, state, w.quest, w.node)
  const blocked = blockedFlags(l.entry, state)
  const av = availability(k, state, l.entry, l.a, l.c.raw, blocked)
  if (!av.open) throw new ActionBlocked(av.reason)
  const miss = alliesMissing(state, l.c.allies)
  if (miss.length > 0) throw new ActionBlocked(alliesReason(k, miss))
  let opt: CompiledOption | null = null
  if (l.c.kind === 'choice') {
    opt = l.c.options.find((o) => o.label === option && optionVisible(k, state, o, blocked)) ?? null
    if (!opt) throw new ActionBlocked('現在沒有這個選項。')
  }
  const raw: Raw = opt ? opt.raw : l.c.raw
  const kind: ActionKind | null = opt ? opt.action : nodeAction(l.c)
  const held = heldFor(l, opt)
  const why = opt ? heldBlock(l, opt) ?? (held ? null : playBlock(k, state, kind, opt)) : held ? null : playBlock(k, state, kind, l.c)
  if (why) throw new ActionBlocked(why)
  const team = (opt ? opt.allies : l.c.allies).length > 0 || l.c.allies.length > 0

  if (held) return settleDraft(k, state, l, opt, held, [], [])
  if (kind === null) return settleDraft(k, state, l, opt, opt?.raw.goes === 'alt' && opt.alt ? 'alt' : 'success', [], [])
  if (kind === 'check') return checkDraft(k, state, l, opt, raw, team)
  return launchDraft(k, state, l, opt, raw, kind, pick)
}

function settleDraft(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null, branch: Branch, pre: Change[], beats: TimelineBeat[], head = ''): ReportDraft {
  const run = new Run(k, state, true)
  run.beats.push(...beats)
  // 玩家在視窗讀到的字（0cn）：照按下去那一刻的狀態，和視窗一樣
  run.story.push(...nodeStory(k, state, l, opt))
  if (pre.length > 0) run.apply(pre)
  const { ending, own: wrote, retried } = settleNode(run, { ...l, a: readStore(run.work).active[l.entry.id] ?? l.a }, opt, branch, true)
  if (retried) return retryDraft(k, state, l, opt, head, retryHours(k, (opt ?? l.c).fail).hours, retried.text, run)
  const text = run.beats.find((b) => b.tag === NODE_TAG || (b.tag === ACT_ACTION && b.data?.action === 'scene'))?.text ?? ''
  // 失敗的結算（0bs）：摘要帶這一步是什麼與對象，寫正文的請求才知道失敗的是哪一件事、對誰。
  // 成功而結果沒寫字：那一拍已經是「<任務點>：選了「<選項>」。」（0e1），不再重複選項
  const what = branch === 'fail' ? stepLabel(k, state, l, opt) : opt && wrote ? causeOfOption(state, opt.label, k) ?? opt.label : ''
  // 每一句照 endSentence 收尾再接（0cn：結果句沒有句號時不和後面黏在一起）
  return draft(state, NODE_ACTION, ending ? `${branch}:${ending}` : branch, joinSentences([head, what, text]), run)
}

function checkDraft(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null, raw: Raw, team: boolean): ReportDraft {
  const spec = checkSpecOf(k, raw.check)
  if (!spec) throw new ActionBlocked('這一步的檢定資料壞了，做不了。')
  const plan = planCheck(k, state, l.entry, spec, team)
  const roll = rollCheck(k.stats, state, {
    actor: plan.roller, attr: spec.attr, skill: spec.skill, dc: plan.dc, purpose: `quest/${l.entry.id}/${l.c.id}${opt ? `/${opt.label}` : ''}`, situation: plan.situation, tags: plan.tags,
  })
  const ok = roll.degree === 'success' || roll.degree === 'critical'
  const beats: TimelineBeat[] = [{
    layer: 'meat', actor: plan.roller, roll, tag: 'quest.roll', data: { quest: l.entry.id, node: l.c.id, ...(opt ? { option: opt.label } : {}), degree: roll.degree },
    text: `${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`,
  }]
  const rng: Change = { op: 'rng', advance: 1 }
  const holder = opt ?? l.c
  // 檢定明確導向 alt：check.alt_on 寫了這一次的結果（critical、fumble）而且這裡有寫 alt
  const altOn = Array.isArray(raw.check) ? [] : isRecord(raw.check) ? ([] as unknown[]).concat(raw.check.alt_on ?? []) : []
  if (holder.alt && altOn.includes(roll.degree)) return settleDraft(k, state, l, opt, 'alt', [rng], beats, `${DEGREE_NAME[roll.degree]}。`)
  if (ok || holder.fail || failSettles(k, state, l, opt)) {
    // 再試的失敗沒寫花多少時間：補 retry_hours（只補玩家自己擲的檢定；戰鬥、輿論戰、委託那一段自己花過時間了）
    const extraTime: Change[] = !ok && holder.fail?.retry && !retryHours(k, holder.fail).written ? [{ op: 'time', minutes: Math.round(questRules(k).retry_hours * 60) }] : []
    return settleDraft(k, state, l, opt, ok ? 'success' : 'fail', [rng, ...extraTime], beats, `${DEGREE_NAME[roll.degree]}。`)
  }
  // 沒有寫 fail：任務點還開著，這一次花 retry_hours 小時，可以再試
  const hours = questRules(k).retry_hours
  const run = new Run(k, state, true)
  run.beats.push(...beats)
  run.story.push(...nodeStory(k, state, l, opt))
  run.apply([rng, { op: 'time', minutes: Math.round(hours * 60) }])
  return retryDraft(k, state, l, opt, `${DEGREE_NAME[roll.degree]}。`, hours, undefined, run)
}

/** 同一個任務點（同一個選項）先前沒成功、再試過幾次：從紀錄數，紀錄被收掉的不算。 */
function retriesBefore(state: GameState, l: Loaded, opt: CompiledOption | null): number {
  const same = (d: unknown): boolean => isRecord(d) && d.quest === l.entry.id && d.node === l.c.id && (d.option ?? null) === (opt?.label ?? null)
  return state.reports.filter((r) => !r.retracted && r.action === ACT_ACTION && r.outcome.result === 'retry' && r.timeline.some((b) => same(b.data))).length
}

/** 這一次沒成功、任務點還開著的那一份報告（沒寫 fail 與 fail.retry 共用）。第二次起寫第幾次（L11：撐住連線擲了 5 次，請求每一次都一樣）。 */
function retryDraft(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null, head: string, hours: number | null, text: string | undefined, run: Run): ReportDraft {
  const spent = hours === null || hours <= 0 ? '' : `花了 ${hours} 小時，`
  const nth = retriesBefore(state, l, opt) + 1
  return draft(state, ACT_ACTION, 'retry', joinSentences([`${head}${stepLabel(k, state, l, opt)}，${nth > 1 ? `第 ${nth} 次` : '這一次'}沒成功，${spent}可以再試一次。`, ...(text !== undefined ? [text] : [])]), run)
}

declare module '../../core' {
  interface HookMap {
    /**
     * 接下內嵌的委託之前：問報酬與預付是多少（0i8：畫面在接案前顯示「報酬 C$X：預付 N%（C$Y），尾款 C$Z」）。
     * 副本的功能回答（報酬是它的公式）；沒有人回答（沒裝委託功能、算不出來）就不顯示。terms 是 launch 時會帶的條件（預付比例）。
     */
    'quest.pay_preview': [{ state: GameState; commission: string; terms?: Record<string, unknown> }, QuestPayPreview | void]
    /** 甲板（deck）、武器構裝（weapon）在哪裡買得到：任務線自己回答一句（「甲板在……買得到。」），背包裡已經有、沒有店賣就是空字串。委託的內海面也問它（v0.1.9 H8）。 */
    'quest.net_tip': [{ state: GameState; what: 'deck' | 'weapon' }, string | void]
  }
}

/** 內嵌的委託的報酬預覽：報酬（C$，基本的；規則有加減時結算看評價 ±，見 rating_bonus）、預付比例（%）與金額、尾款 */
export interface QuestPayPreview {
  reward: number
  pct: number
  advance: number
  balance: number
  /** 報酬看評價加減時才有（{ S: 0.2, … }，不為 0 的）；沒有就是不看評價（0ik①） */
  rating_bonus?: Record<string, number>
}

/** 這一個內嵌的委託的報酬預覽（沒有人回答是 undefined） */
function payPreview(k: Kernel, state: GameState, raw: Raw): QuestPayPreview | undefined {
  if (typeof raw.commission !== 'string') return undefined
  const terms = commissionTerms(k, state, raw.commission).terms
  const out = k.hooks.run('quest.pay_preview', { state, commission: raw.commission, ...(terms ? { terms } : {}) }).map((h) => h.result).find((r): r is QuestPayPreview => !!r)
  return out ? { ...out } : undefined
}

/**
 * 內嵌的委託開出去時帶的條件（0ia）：預付的比例。委託資料寫了 advance（{ pct, flags? }）：flags 裡有旗標成立的取最大的那一個比例，否則用 pct；
 * 沒寫就不帶（委託那邊用預設的三成）。委託的報酬與付錢是 commission 的事，這裡只問旗標。
 */
function commissionTerms(k: Kernel, state: GameState, id: unknown): { terms?: Record<string, unknown> } {
  const entry = typeof id === 'string' ? k.content.get<{ id: string; advance?: unknown }>('commission', id) : undefined
  const adv = isRecord(entry?.advance) ? entry.advance : undefined
  if (!adv || typeof adv.pct !== 'number') return {}
  let pct = adv.pct
  if (isRecord(adv.flags)) for (const [flag, v] of Object.entries(adv.flags)) if (typeof v === 'number' && flagOn(state, flag) && v > pct) pct = v
  return { terms: { advance_pct: pct } }
}

function launchDraft(k: Kernel, state: GameState, l: Loaded, opt: CompiledOption | null, raw: Raw, kind: 'combat' | 'netfight' | 'opinion' | 'commission', pick: OpinionPick): ReportDraft {
  let launch: Launch
  let variant: Variant | null = null
  // 戰鬥時留在外面的人（內海進不去的；0dk）：開戰那一拍接一句「{誰}{缺的}，這一場留在外面。」
  // 帶潛（0dn）：先接一句「{帶的人}帶{誰}潛，借來的構裝槽只在這一場算數。」
  let stayOut: BattleEntryBlock[] = []
  let escort: BattleEscort | null = null
  let cut = ''
  if (kind === 'combat' || kind === 'netfight') ({ launch, out: stayOut, escort, cut } = fightLaunch(k, l, state, opt, raw, kind))
  else if (kind === 'opinion') {
    const o = isRecord(raw.opinion) ? raw.opinion : {}
    launch = { kind: 'opinion', setup: { ...clone(isRecord(o.setup) ? o.setup : {}), ...(pick.desk?.length ? { desk: [...pick.desk] } : {}), ...(pick.bring?.length ? { bring: [...pick.bring] } : {}) }, origin: originOf(l, opt) }
  } else if (l.c.variants) {
    // 傳奇終幕（M6-legend）：進入這一刻讀計數器選版，picked 與 launch 在同一份報告（W37）
    variant = pickVariant(k, state, l.c.variants)
    if (!variant) throw new ActionBlocked(NO_VARIANT)
    launch = { kind: 'commission', setup: { def: variant.commission, ...commissionTerms(k, state, variant.commission) }, origin: originOf(l, opt, { variant: variant.id }) }
  } else launch = { kind: 'commission', setup: { def: raw.commission, ...commissionTerms(k, state, raw.commission) }, origin: originOf(l, opt) }
  const run = new Run(k, state, true)
  run.store((s) => {
    s.window = { quest: l.entry.id, node: l.c.id, step: 'wait', ...(opt ? { option: opt.label } : {}), launched: ACTIVITY_OF[kind]! }
    const a = s.active[l.entry.id]
    if (variant && a) a.picked[l.c.id] = variant.id
  })
  const verb = kind === 'combat' || kind === 'netfight' ? '動手了' : kind === 'opinion' ? '開始了這一場輿論戰' : '接下了這件委託'
  const outs = stayOut.map((x) => `${kind === 'netfight' ? lackText(k, state, x) : `${entryWho(state, x.id)}${x.lack}`}，這一場留在外面。`).join('')
  const carried = escort ? escort.to.map((id) => (battleEntryBlock(k, state, id, 'net') ? `${escort!.by}帶${entryWho(state, id)}潛，借來的構裝槽只在這一場算數。` : `${escort!.by}借${entryWho(state, id)}武器構裝，只在這一場算數。`)).join('') : ''
  const text = `${opt ? endSentence(causeOfOption(state, opt.label, k) ?? opt.label) : ''}${l.c.title}：${verb}。${carried}${outs}${cut}`
  run.story.push(...nodeStory(k, state, l, opt))
  run.beats.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: ACT_ACTION, data: { quest: l.entry.id, node: l.c.id, ...(opt ? { option: opt.label } : {}), action: kind } })
  run.launch.push(launch)
  return draft(state, ACT_ACTION, 'launch', text, run)
}

// ---- 先不做 ----

/** 把視窗關掉，任務點還開著（報告 quest.leave）。已經開出去的活動還在進行時不能離開。 */
export function leaveNode(k: Kernel, state: GameState): ReportDraft {
  const w = windowOf(state)
  if (!w) throw new ActionBlocked('現在沒有開著的任務點。')
  if (w.step === 'wait' && !staleWait(k, state, w)) throw new ActionBlocked(WAIT_BLOCK)
  const run = new Run(k, state, true)
  run.store((s) => { delete s.window })
  const entry = questEntry(k, w.quest)
  const node = entry ? findNode(entry, w.node) : undefined
  const text = `你先放下了「${node ? compiledNode(k, node).title : w.node}」，之後再來。`
  run.beats.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: LEAVE_ACTION, data: { quest: w.quest, node: w.node } })
  return draft(state, LEAVE_ACTION, 'leave', text, run)
}

/**
 * 走到成人場景前先不做（掛點 scene.cancel；v0.1.7，Q6）：視窗正等著這一場時，把這一點放回還沒選的樣子——有選項、有動作的點視窗退回來重選（可以「先放著」），
 * 沒有的（按下去就進場景的故事點）關掉視窗、點還開著。擲過、打過才走到的記住那一次的結果（held）。這一步的結果本來就等場景結束才給，沒有東西要收回。
 */
function onSceneCancel(k: Kernel, p: { state: GameState; origin: { by: string; ext?: Record<string, unknown> } }): { changes: Change[]; beats: TimelineBeat[] } | undefined {
  const { state, origin } = p
  const w = windowOf(state)
  if (origin.by !== OWNER || !w || w.step !== 'wait' || w.launched !== 'scene' || w.quest !== origin.ext?.quest || w.node !== origin.ext?.node) return undefined
  let l: Loaded
  try { l = load(k, state, w.quest, w.node) } catch (e) { if (e instanceof ActionBlocked) return undefined; throw e }
  const opt = w.option !== undefined ? l.c.options.find((o) => o.label === w.option) ?? null : null
  const played = (opt ? opt.action : nodeAction(l.c)) !== null
  const run = new Run(k, state, false)
  run.store((s) => {
    const a = s.active[w.quest]!
    if (played) a.held = { ...a.held, [w.node]: { option: w.option ?? null, branch: w.branch ?? 'success' } }
    if (settlesOnOpen(l.c)) delete s.window
    else s.window = { quest: w.quest, node: w.node, step: 'open' }
  })
  const text = `你決定先不要，「${titleNamed(k, state, l.c.title)}」這一步還沒做。`
  return { changes: run.changes, beats: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: LEAVE_ACTION, data: { quest: w.quest, node: w.node, scene: true } }] }
}

// ---- 日誌看過 ----

/**
 * 日誌「看過」（報告 quest.seen、system）：這條線的日誌條目全部標成看過（存進 ext.quest；questLog 的 new 變 false、seen 變 true）。
 * 找不到線、或這條線沒有沒看過的條目丟 ActionBlocked（畫面先看 questLog 的 new）。
 */
export function seeQuest(k: Kernel, state: GameState, quest: string): ReportDraft {
  const entry = questEntry(k, quest)
  if (!entry) throw new ActionBlocked('找不到這條任務線。')
  if (!peekStore(state).log.some((x) => x.quest === quest && !x.seen)) throw new ActionBlocked('這條任務線的日誌都看過了。')
  const run = new Run(k, state, true)
  run.store((s) => { for (const x of s.log) if (x.quest === quest) x.seen = true })
  const text = `你翻過「${titleOfEntry(entry)}」的日誌。`
  run.beats.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: SEEN_ACTION, data: { quest } })
  return draft(state, SEEN_ACTION, 'seen', text, run, { kind: 'system' })
}

// ---- 視窗的畫面資料 ----

export interface WindowOptionView {
  label: string
  /** 選項的一句話（選填） */
  text?: string
  /** 接的動作（沒接是 null） */
  action: ActionKind | null
  /** 選不了的原因（完整的句子）；選得了是 null */
  locked: string | null
  check?: CheckView
  /** 這個選項接下的是內嵌的委託時：報酬與預付的預覽 */
  pay?: QuestPayPreview
  /**
   * 選了這個選項會開成人場景：選項或任務點帶 adult_scene、標籤沒被關、臨時對象開得了（0iu-B），或選了之後新開的下一步一定是成人場景（leadsToScene；v0.1.7 決定 5）。
   * 畫面在選項前加 🔞；只是標示，不擋。沒有就不寫
   */
  adult?: true
}

export interface WindowView {
  quest: string
  quest_title: string
  node: string
  title: string
  /** 一句話：任務點的 text（W36），沒寫是程式組的一句 */
  text: string
  where: QuestWhere | null
  /** 開出去的活動還在進行時是 wait；視窗退回「還沒做」是 open */
  step: 'open' | 'wait'
  /** 還沒帶齊的隊友 */
  allies_missing: string[]
  /** choice 的選項（看不到的不在清單裡）；其餘的任務點是空的 */
  options: WindowOptionView[]
  /** 非 choice 的任務點的動作（choice 的動作在選項上）；story 沒有 */
  action: { kind: ActionKind; locked: string | null; check?: CheckView; retry?: string; pay?: QuestPayPreview } | null
  /** 可以先離開 */
  can_leave: boolean
  /** 不能先離開的原因（一句完整的話）；能是 null（和 can_leave 同一件事，畫面照它灰掉「先放著」） */
  leaveBlock: string | null
  /** 傳奇終幕的入口預告（一句話，story_rule.legend_hint；不給數字、不列版本）。其餘的任務點沒有這個欄位 */
  hint?: string
}

/** 畫面要的視窗資料（純函式）；沒有視窗是 null。 */
export function windowView(k: Kernel, state: GameState): WindowView | null {
  const w = windowOf(state)
  if (!w) return null
  let l: Loaded
  try { l = load(k, state, w.quest, w.node) } catch { return null }
  const blocked = blockedFlags(l.entry, state)
  const waiting = w.step === 'wait' && !staleWait(k, state, w)
  const av = availability(k, state, l.entry, l.a, l.c.raw, blocked)
  const miss = alliesMissing(state, l.c.allies)
  const base = waiting ? WAIT_BLOCK : !av.open ? av.reason : miss.length > 0 ? alliesReason(k, miss) : null
  const team = l.c.allies.length > 0
  const options: WindowOptionView[] = l.c.kind !== 'choice' ? [] : l.c.options.filter((o) => optionVisible(k, state, o, blocked)).map((o) => {
    const action = heldFor(l, o) ? null : o.action
    const check = action === 'check' ? checkView(k, state, l, o.raw, team || o.allies.length > 0) : undefined
    const optText = optionText(k, state, o)
    const pay = action === 'commission' ? payPreview(k, state, o.raw) : undefined
    return { label: o.label, ...(optText !== undefined ? { text: optText } : {}), action, locked: base ?? heldBlock(l, o) ?? playBlock(k, state, action, o), ...(check ? { check } : {}), ...(pay ? { pay } : {}), ...(openableScene(k, state, l, o) || leadsToScene(k, state, l, o) ? { adult: true as const } : {}) }
  })
  const kind = heldFor(l, null) ? null : nodeAction(l.c)
  const check = kind === 'check' ? checkView(k, state, l, l.c.raw, team) : undefined
  const pay = kind === 'commission' ? payPreview(k, state, l.c.raw) : undefined
  const again = kind === 'check' && (l.c.fail ? l.c.fail.retry === true : !failSettles(k, state, l, null)) ? retryHours(k, l.c.fail).hours : null
  const retry = again !== null ? `再試一次要花 ${again} 小時。` : undefined
  return {
    quest: w.quest, quest_title: titleOfEntry(l.entry), node: w.node, title: titleNamed(k, state, l.c.title), text: nodeText(k, state, l), where: whereOf(k, l.c.raw.at, state), step: waiting ? 'wait' : 'open',
    allies_missing: miss, options, can_leave: !waiting, leaveBlock: waiting ? WAIT_BLOCK : null, ...(l.c.variants ? { hint: legendHint(k) } : {}),
    action: kind === null ? null : { kind, locked: base ?? playBlock(k, state, kind, l.c), ...(check ? { check } : {}), ...(retry ? { retry } : {}), ...(pay ? { pay } : {}) },
  }
}

// ---- 活動 quest ----

/**
 * 視窗在等它自己開出去的活動（0eh；dev/adr/0107）：step 是 wait、記了開出去的種類（launched）、而且那一種活動現在在進行中，回傳那一種；否則 null。
 * 視窗開出去的只會是 battle、opinion、commission（ACTIVITY_OF）與成人場景 scene（0ki），都是封閉的白名單。開出去的那一段結束了（交回、撤退、回到快照），
 * 這裡就是 null，視窗照原本的放行清單擋（staleWait 的視窗退回「還沒做」）。
 */
export function waitingOn(k: Kernel, state: GameState): string | null {
  const w = windowOf(state)
  if (!w || w.step !== 'wait' || !w.launched || w.launched === QUEST_ACTIVITY) return null
  return k.activity.get(w.launched)?.active(state) ? w.launched : null
}

function installActivity(k: Kernel): void {
  const titleOf = (state: GameState): string => {
    const w = windowOf(state)
    const e = w ? questEntry(k, w.quest) : questEntry(k, introOf(k, state)?.quest ?? '')
    return e ? titleOfEntry(e) : '任務'
  }
  // 視窗在等它開出去的活動時（0eh）：任務放行的就是那一段放行的（委託副本的走格子、內海面、輿論面、俘虜、換裝、吃藥、急救……
  // 都由副本與向副本登記的功能決定），擋下的原因也用那一段的。那一段自己照樣在 blockOf 裡把關，所以不會放得比它寬；
  // 它一結束（waitingOn 變 null）就回到下面的清單
  k.activity.define({
    kind: QUEST_ACTIVITY, owner: OWNER, order: 32,
    active: (state) => {
      const w = windowOf(state)
      if (w) return { id: `${w.quest}.${w.node}`, label: `任務進行中（${titleOf(state)}）` }
      // 街區開頭的開頭那一幕（M6-quest-start）也用這個活動：等玩家回答
      const i = introOf(k, state)
      return i ? { id: `${i.quest}.intro`, label: `任務（${titleOf(state)}）` } : null
    },
    allow: [
      'commit:quest.', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry', 'opinion.start', 'commit:opinion.', 'commission.start', 'commit:commission.',
      'scene.start', 'commit:scene.', 'event.start', 'commit:event.', 'commit:defeat.', 'chain:free_action',
    ],
    allows: (state, doing, draft, launch) => {
      const on = waitingOn(k, state)
      return on !== null && k.activity.permits(state, on, doing, draft, launch)
    },
    reason: (state, doing) => {
      const on = waitingOn(k, state)
      return on !== null ? k.activity.get(on)!.reason(state, doing) : `${titleOf(state)}正在進行，先把這一步做完。`
    },
    start: (kk, state, setup) => {
      const s = isRecord(setup) ? setup : {}
      if (!isText(s.quest) || !isText(s.node)) throw new ActionBlocked('開任務點的視窗要給 { quest, node }。')
      return [openNode(kk as Kernel, state, s.quest, s.node)]
    },
  })
}

// ---- 活動交回：戰鬥、戰敗、輿論戰、委託 ----

/**
 * 委託自己加的敵對值（activity.end 的 result.hostility_given，每個勢力實際的量）比這一份結算（changes）給同一個勢力的多、或一樣多的那幾個勢力。
 * 同一件事對同一個勢力只算一份、取大的（v0.1.8 G2）：這幾個由委託給，任務點的那一份不給；其餘的（任務點給得比較多的）委託自己不給（commission/close.ts 的 applyHostility）。
 */
function hostilityLess(changes: readonly Change[], result: unknown): Set<string> {
  const given = isRecord(result) && Array.isArray(result.hostility_given) ? result.hostility_given.filter(isRecord) : []
  return new Set(given.flatMap((g) => {
    const mine = changes.reduce((t, c) => (c.op === 'meter' && c.kind === 'hostility' && c.key === g.faction && typeof c.delta === 'number' ? t + c.delta : t), 0)
    return typeof g.faction === 'string' && typeof g.amount === 'number' && mine > 0 && mine <= g.amount ? [g.faction] : []
  }))
}

/** 打輸、輿論戰沒贏、委託失敗：寫了 fail 就結算 fail，沒寫就回到任務點（視窗關掉，任務點還開著）。 */
function onEnd(k: Kernel, p: { state: GameState; kind: string; origin: { by: string; ext?: Record<string, unknown> }; outcome: string; result?: unknown }): ActivityEndReturn | void {
  const { state, kind, origin, outcome } = p
  if (origin.by !== OWNER) return
  const w = windowOf(state)
  if (!w || w.quest !== origin.ext?.quest || w.node !== origin.ext?.node) return
  let what: 'success' | 'fail' | 'clear' | null = null
  // 成人場景結束（0ki）：視窗記著「等場景、照哪一支結算」（settleNode 開場景時寫的）；不論場景怎麼收（做完、停下、AI 沒讓進），這一點照記下的那一支結算
  if (kind === 'scene') {
    if (w.step !== 'wait' || w.launched !== 'scene') return
    try {
      const l = load(k, state, w.quest, w.node)
      const opt = w.option !== undefined ? l.c.options.find((o) => o.label === w.option) ?? null : null
      const run = new Run(k, state, false)
      settleNode(run, l, opt, w.branch ?? 'success', true, false, true)
      return {
        changes: run.changes, lines: returnLines(run), beats: run.beats, ...(run.launch.length > 0 ? { launch: run.launch } : {}),
      }
    } catch (e) {
      if (e instanceof ActionBlocked) return
      throw e
    }
  }
  if (kind === 'battle') what = outcome === 'win' ? 'success' : outcome === 'fled' || outcome === 'jack_out' ? 'clear' : null
  else if (kind === 'defeat') what = outcome === 'accept' ? 'fail' : null
  else if (kind === 'opinion') what = outcome === 'major' || outcome === 'minor' ? 'success' : 'fail'
  else if (kind === 'commission') what = outcome === 'done' ? 'success' : outcome === 'failed' ? 'fail' : null
  if (what === null) return
  try {
    const l = load(k, state, w.quest, w.node)
    const opt = w.option !== undefined ? l.c.options.find((o) => o.label === w.option) ?? null : null
    let run = new Run(k, state, false)
    if (what === 'clear' || (what === 'fail' && !(opt ?? l.c).fail)) {
      run.store((s) => {
        delete s.window
        // 傳奇終幕沒做成：這一次選的版本不留（下次進入重新讀計數器）
        const a = s.active[w.quest]
        if (a && l.c.variants) delete a.picked[w.node]
      })
    }
    else {
      // 內嵌的委託做完：歷練點委託自己照規模給了（commission 的 xp），任務點寫的那一份不再給第二次（0ia）
      const noXp = kind === 'commission' && what === 'success'
      run.noXp = noXp
      settleNode(run, l, opt, what)
      // 委託自己加的敵對值比較多的勢力：這一份不給，整份重算一次（結局的獎勵也在裡面）
      const less = kind === 'commission' ? hostilityLess(run.changes, p.result) : new Set<string>()
      if (less.size > 0) {
        run = new Run(k, state, false)
        run.noXp = noXp
        run.noHostility = less
        settleNode(run, l, opt, what)
      }
    }
    return {
      changes: run.changes, lines: returnLines(run), beats: run.beats, ...(run.launch.length > 0 ? { launch: run.launch } : {}),
    }
  } catch (e) {
    if (e instanceof ActionBlocked) return
    throw e
  }
}

// ---- tick：每一份報告之後掃一次 ----

/**
 * 一條進行中的線，任務點全部做完了（沒有錯過的）卻沒有結束：做完的點（與選了的選項）現在成立、寫了 complete 的 extra 說的結局。
 * 沒有這種 extra（例：檢定失敗沒有寫結局）、還有點沒做完是 null，照舊停著：不替玩家猜走到哪個結局。
 */
function stuckEnding(k: Kernel, state: GameState, entry: QuestEntry, a: ActiveQuest): string | null {
  const nodes = nodeList(entry)
  if (nodes.length === 0 || !nodes.every((n) => a.nodes[String(n.id)] === 'done')) return null
  for (const raw of nodes) {
    const c = compiledNode(k, raw)
    const opt = c.options.find((o) => o.label === a.picks[c.id])
    for (const e of [...(opt?.extra ?? []), ...c.extra]) {
      if (!e.outcome.complete || !tagsAllowed(state.rules, e.tags) || !requiresHold(k, state, e.requires)) continue
      return e.outcome.complete === true ? defaultEnding(entry) : e.outcome.complete
    }
  }
  return null
}

interface Intent { qid: string; c: CompiledNode; d: Deadline }

const flagOn = (state: Pick<GameState, 'flags'>, name: string): boolean => {
  const v = state.flags[storyFlag(name)]
  return v !== undefined && v !== null && v !== false
}

/**
 * 每一份報告套用之後掃一次（report.after，一份草稿）：
 *   1. 期限的計時：days 的 from 旗標第一次立起來（不論誰立的）記 clocks；city_event 的大事開始記一筆。
 *   2. 互斥或可錯過把一個任務點關了 → closed、日誌一筆；一個任務點第一次開著 → nodes[id] = 'open'（「第一次被看到」）。
 *   3. 期限到了：on_expire 是 wait → 這一次作廢；是結果 → 結算它（close: true 才關掉那一點）。日誌一筆 deadline。
 *   4. 線上全部的點都做完或關了、而且沒有走到結局 → 線 closed（why：期限關的是 expired，其餘 missed）；一個都沒關、全部做完的（舊存檔）補結局、不給獎勵（stuckEnding；v0.1.7）。
 *   5. 牆報貼文第一次成立的時間（每天 08:00 跨過時更新）。
 *   6. 路數線的地點提示（tips.ts）：做完出身任務之後一天提一條，記進 told。
 * 開著視窗的任務點不動（先做完那一步）。線的標籤被關掉（W35）整條不動。沒有任何變化就沒有草稿。
 */
export function tick(k: Kernel, state: GameState, report: Pick<Report, 'time' | 'rewind' | 'retracted'>): ReportDraft[] {
  if (report.rewind || report.retracted) return []
  const pc = state.pc
  if (!pc || !state.actors[pc]) return []
  const store0 = peekStore(state)
  const advanced = toMinutes(report.time.end) > toMinutes(report.time.start)
  const crossings = advanced ? dailyCrossings(report.time.start, report.time.end) : []
  const now = nowMinutes(state)
  const tip = nextTip(k, state, store0, now)
  if (Object.keys(store0.active).length === 0 && crossings.length === 0 && !store0.window && tip === null) return []

  const rules = questRules(k)
  const day = state.time.day
  // 工作台要整份複製狀態，每走一步都會到這裡：有東西要套才開（v0.1.5 Q6）。還沒開之前沒有任何變更，要讀的就是現在的狀態
  let made = null as Run | null
  const bench = (): Run => (made ??= new Run(k, state, false))
  const seen = { nodes: false, closed: false, deadline: false, posted: false, told: false }
  const intents: Intent[] = []

  // ---- 一、二、三（wait）、五：只動進度，合成一個變更 ----
  const s = readStore(state)
  let changed = false
  if (s.window && !own(s.active, s.window.quest)) { delete s.window; changed = true }
  if (tip !== null) { s.told = { ...(s.told ?? {}), [tip]: now }; changed = true; seen.told = true }
  if (crossings.length > 0 && applyPosted(k, state, s, crossings[crossings.length - 1]!)) { changed = true; seen.posted = true }
  for (const qid of Object.keys(s.active)) {
    const entry = questEntry(k, qid)
    if (!entry || !tagsAllowed(state.rules, entry.tags)) continue
    const a = s.active[qid]!
    const blocked = blockedFlags(entry, state)
    for (const node of nodeList(entry)) {
      const c = compiledNode(k, node)
      if (s.window?.quest === qid && s.window.node === c.id) continue
      const d = c.deadline
      if (d?.kind === 'days' && a.clocks[d.from] === undefined && flagOn(state, d.from)) {
        // 旗標本身就是這條線的開頭條件（第一週的 org_done）：一定早於開始，從開始那一刻算；讀進舊存檔才第一次看到的不從讀檔那天重算（v0.1.7 抽驗）
        const needs = (entry.start as { requires?: { flags?: unknown } } | undefined)?.requires?.flags
        a.clocks[d.from] = Array.isArray(needs) && needs.includes(d.from) ? Math.min(now, a.since) : now
        changed = true; seen.nodes = true
      }
      const st = a.nodes[c.id]
      if (st === 'done' || st === 'closed') continue
      if (nodeBlocked(entry, c, state, blocked)) {
        a.nodes[c.id] = 'closed'
        pushLog(s, rules, { day, quest: qid, node: c.id, kind: 'closed', branch: null })
        changed = true; seen.closed = true
        continue
      }
      if (d && a.expired?.[c.id] === undefined) {
        if (d.kind === 'city_event') {
          const on = cityEventOn(k, state, d.events)
          const key = cityClock(c.id)
          if (on && a.clocks[key] === undefined) { a.clocks[key] = now; changed = true; seen.nodes = true }
          else if (!on && a.clocks[key] !== undefined) {
            // 大事結束了、這一點還沒做完
            if (d.wait) {
              delete a.clocks[key]
              pushLog(s, rules, { day, quest: qid, node: c.id, kind: 'deadline', branch: null })
              changed = true; seen.deadline = true
            } else intents.push({ qid, c, d })
          }
        } else {
          const clock = a.clocks[d.from]
          if (clock !== undefined && now - clock >= d.days * 1440) {
            if (d.wait) {
              // 這一次作廢；days 沒有下一次，維持關著
              a.expired = { ...(a.expired ?? {}), [c.id]: now }
              a.nodes[c.id] = 'closed'
              pushLog(s, rules, { day, quest: qid, node: c.id, kind: 'deadline', branch: null })
              changed = true; seen.deadline = true
              continue
            }
            intents.push({ qid, c, d })
            continue
          }
        }
      }
      const wait = waitForOf(node)
      const avail = st === undefined && availability(k, state, entry, a, node, blocked).open
      // 等別處立旗標的點（0jn wait_for）：旗標都立起來了就算做完（開著的、或這一刻才第一次開著的）
      if (wait && (st === 'open' || avail) && wait.flags.every((f) => flagOn(state, f))) {
        a.nodes[c.id] = 'done'
        pushLog(s, rules, { day, quest: qid, node: c.id, kind: 'node', branch: null })
        changed = true; seen.nodes = true
        continue
      }
      if (avail) { a.nodes[c.id] = 'open'; changed = true; seen.nodes = true }
    }
  }
  if (changed) bench().apply([storeChange(s)])

  // ---- 三（結果）：結算期限的結果，進度從 work 讀起 ----
  for (const it of intents) {
    const entry = questEntry(k, it.qid)
    if (!entry) continue
    const run = bench()
    if (!own(readStore(run.work).active, it.qid)) continue
    const out = it.d.outcome ?? emptyOutcome()
    run.outcome(out, `${it.qid}.${it.c.id}`, { quest: it.qid, node: it.c.id })
    run.store((s2) => {
      const a2 = s2.active[it.qid]
      if (!a2) return
      a2.expired = { ...(a2.expired ?? {}), [it.c.id]: now }
      if (it.d.kind === 'city_event') delete a2.clocks[cityClock(it.c.id)]
      if (out.close) a2.nodes[it.c.id] = 'closed'
      pushLog(s2, rules, { day, quest: it.qid, node: it.c.id, kind: 'deadline', branch: null })
      if (out.close) pushLog(s2, rules, { day, quest: it.qid, node: it.c.id, kind: 'closed', branch: null })
    })
    run.beats.push({ layer: 'meat', text: `「${it.c.title}」的期限到了。`, tag: DEADLINE_TAG, data: { quest: it.qid, node: it.c.id, close: out.close } })
    if (out.complete) finishEnding(run, entry, out.complete === true ? defaultEnding(entry) : out.complete)
    seen.deadline = true
  }

  // ---- 四之前：任務點全做完、線卻還在進行中（v0.1.7 以前的存檔：extra 的 complete 沒有結束線）：補結束，獎勵已經給過，不再給 ----
  const s4 = readStore(made?.work ?? state)
  for (const qid of Object.keys(s4.active)) {
    const entry = questEntry(k, qid)
    if (!entry || !tagsAllowed(state.rules, entry.tags) || s4.window?.quest === qid) continue
    const end = stuckEnding(k, made?.work ?? state, entry, s4.active[qid]!)
    if (end === null) continue
    finishEnding(bench(), entry, end, { reward: false })
    seen.nodes = true
  }

  // ---- 四：整條線停住 ----
  const s3 = readStore(made?.work ?? state)
  let closedLine = false
  for (const qid of Object.keys(s3.active)) {
    const entry = questEntry(k, qid)
    if (!entry || !tagsAllowed(state.rules, entry.tags)) continue
    const a = s3.active[qid]!
    const nodes = nodeList(entry)
    if (nodes.length === 0) continue
    const states = nodes.map((n) => a.nodes[String(n.id)])
    if (!(states.every((x) => x === 'done' || x === 'closed') && states.some((x) => x === 'closed'))) continue
    const why = Object.keys(a.expired ?? {}).some((id) => a.nodes[id] === 'closed') ? 'expired' : 'missed'
    s3.closed[qid] = { why, day }
    delete s3.active[qid]
    if (s3.window?.quest === qid) delete s3.window
    pushLog(s3, rules, { day, quest: qid, node: null, kind: 'closed', branch: why })
    closedLine = true
  }
  if (closedLine) { bench().apply([storeChange(s3)]); seen.closed = true }

  const run = made
  if (!run || run.changes.length === 0) return []
  const only = (seen.posted || seen.told) && !seen.nodes && !seen.closed && !seen.deadline
  const action = seen.deadline ? DEADLINE_ACTION : seen.closed ? CLOSED_ACTION : seen.nodes ? SEEN_ACTION : POSTED_ACTION
  const summary = only ? `${seen.posted ? '牆報上換了新的貼文。' : ''}${seen.told ? tipNote(k, state) : ''}` : seen.deadline ? '有任務點的期限到了。' : seen.closed ? '有任務點錯過了，不會再開。' : '任務日誌有了新的進度。'
  const lines = returnLines(run)
  return [{
    kind: 'system', action, location: clone(state.location), actor: pc, party: [], timeline: run.beats, changes: run.changes,
    outcome: { result: only ? 'posted' : action.slice('quest.'.length), summary: `${summary}${joinSentences(lines)}` },
    ...(lines.length > 0 ? { narration: { results: lines } } : {}),
    ...(run.clamps.length > 0 ? { clamps: run.clamps } : {}),
  }]
}

// ---- 掛上核心 ----

export function installRun(k: Kernel): void {
  installActivity(k)
  k.grid.usesOf(OWNER, (ctx, marker) => questUses(ctx.k as Kernel, ctx.state, ctx.map.kind ?? '', marker.id))
  k.hooks.on('activity.end', OWNER, (p) => onEnd(k, p))
  ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('scene.cancel', OWNER, ((p: Parameters<typeof onSceneCancel>[1]) => onSceneCancel(k, p)) as never)
  // 先於別的功能：同一份報告之後別人接的草稿若也整份換 ext.quest（start_quest），它們排在後面、以它們為準；我們掃的東西下一份報告會補回來
  k.hooks.on('report.after', OWNER, ({ state, report }) => {
    const out = tick(k, state, report)
    return out.length > 0 ? out : undefined
  }, -10)
}
