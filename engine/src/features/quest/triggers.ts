// L6 功能 quest：七種開頭的觸發（M6-quest-start；DATA 14.3、14.11；dev/adr/0021 第四節「開頭」、W31～W35）。
//
// | start.kind | 做法 |
// |---|---|
// | auto  | report.after：建角完成那一份（action creation.commit）與報告的時間跨過 08:00（dailyCrossings；一次跨好幾天只檢查一次，看現在的狀態）各檢查一次，條件成立的線開頭（via: 'auto'；有 start.notice 報告帶一句） |
// | npc   | 回答掛點 npcs.topics：這個人的線 → { id: 'quest:<線>', label: '談那件事', act: 'quest.talk' }（條件不成立灰掉帶原因）；入口 talkQuest：開頭，第一個開著的任務點在這個人身上時一併開那一點的視窗（launch 活動 quest） |
// | block | report.after：這一份報告把人帶進那個街區（設施）、條件成立、沒開頭 → 接一份草稿開「開頭那一幕」（state.ext.quest.intro；活動 quest 進行中）；答 acceptIntro（接下來）開頭，答 skipIntro（現在不管）記 skipped[線]（當天不再問，隔天進來才再問） |
// | door  | report.after：這一份報告是出門（action home.exit；0cg）、條件成立、沒開頭 → 接一份草稿開「開頭那一幕」（和 block 同一個 intro 流程；開頭的字 start.text，沒寫用線的 summary）；答「接下來」開頭（via: 'door'）、「現在不管」記 skipped（0co：當天不再問，隔天第一次出門才再問；遊戲時間的日）。待在家裡（休息、整理背包）不發這份報告，所以不彈 |
// | event | 只有效果 start_quest（start.ts）開；這裡不寫觸發 |
// | board | k.grid.usesOf：站在 board: true 的設施上列「看牆報」；視圖 boardPosts（views.ts）；入口 acceptPost（via: 'board'）；板上沒有任務貼文時再問掛點 quest.board_more（城市公告、線索貼文，0jr） |
// | rogue | 效果 start_quest（LURE 的事件）；或 k.grid.usesOf：站在格子標記 rogue_door: <id> 的那一格、start.rogue 對得上、條件成立 → 列「敲門」；入口 knockDoor |
// | bond  | 回答掛點 director.pool：point 是 bond 時每條 bond 開頭的線一筆合成候選（id qstart:<線>、權重 start.weight ?? 4、不寫冷卻） |
//
// 一條線只開頭一次（startBlock：進行中、完成、錯過都擋；repeatable 的完成可以再開）；開頭之後不再查開頭的條件。
// 不 import 別的 L6：npcs.topics、director.pool 只認名字與格式；設施種類的 board 欄位、格子標記的 rogue_door 欄位照 0021 第十三節的資料慣例讀。
// 同一份報告 tick（order −10）與這裡（order 0）各出一份草稿、ext.quest 都是整份換：這裡先在「套了 tick 的草稿之後」的狀態上算（afterTick），後面那份才不會蓋掉 tick 的。

import type { Change, GameState, GridUse, Kernel, Launch, MarkerDef, Report, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, MINUTES_PER_DAY, clone, dailyCrossings, effectCtx, endSentence, gridHere, isRecord, joinSentences, tagsAllowed } from '../../core'
import type { QuestEntry, QuestStore } from './model'
import { START_ACTION, activeOf, introOf, nowMinutes, peekStore, questEntries, questEntry, questOf, readStore, storeChange } from './model'
import { CITY_RETRY_DAYS, availability, cityWait, compiledNode, findNode, hereMatches, nodeList, titleOfEntry, waitForOf } from './nodes'
import { blockedFlags } from './exclusive'
import { forStory } from './prose'
import { convertRequires } from './convert'
import { QUEST_ACTIVITY, SEEN_ACTION, WINDOW_PLACES, currentMapKind, launchedNarration, nextStory, nodeOpenBlock, openNode, parseUseId, questUses, tick, windowOf } from './run'
import { notYetLine, startBlock, startPlan, startRequiresWhy } from './start'
import type { StartPlan } from './start'
import type { QuestPlace } from './views'
import { boardPosts, isBoardType } from './views'

const OWNER = 'quest'

export { START_ACTION }
/** 出門的那一份報告（home 功能的 exitDraft；只認名字、不 import）：door 開頭看它。 */
export const EXIT_ACTION = 'home.exit'
export const INTRO_ACTION = 'quest.intro'
export const SKIP_ACTION = 'quest.skip'
/** 報告的一拍的 tag（資料慣例）：quest.start data { quest, via }；quest.intro data { quest }；quest.skip data { quest } */
export const START_TAG = 'quest.start'
export const INTRO_TAG = 'quest.intro'
export const SKIP_TAG = 'quest.skip'
/** 對話選單的話題：topic.act 是 TALK_ACT，topic.id 是 `quest:<線>`（入口 talkQuest 收線的 id） */
export const TALK_ACT = 'quest.talk'
export const TALK_LABEL = '談那件事'
/**
 * 進行中的線上，開著的任務點掛在這個人身上（at.where 是 npc；回報與交件要當面）：對話選單的話題 act 是 NODE_ACT，id 照舊是 `quest:<線>`（介面照 id 呼叫 talkQuest）。
 * 沒有這個話題，掛在非顧店的人身上的任務點就沒有任何入口：格子上的項目只在標記格才列，這個人又不是設施的主人（0g9）。
 */
export const NODE_ACT = 'quest.node'
export const NODE_TALK_ACTION = 'quest.talk_node'
export const NODE_TALK_TAG = 'quest.talk_node'
const FACE_TO_FACE = '這要當面說。'
export const TOPIC_PREFIX = 'quest:'
/** 格子的「這裡」：看牆報（id）、敲門（id 是 `quest.knock:<線>`） */
export const BOARD_USE = 'quest.board'
export const KNOCK_USE = 'quest.knock'
export const BOARD_NAME = '看牆報'
export const KNOCK_NAME = '敲門'
/** 合成候選的 id 前綴（掛點 director.pool；「功能:…」的格式要小寫英文開頭） */
export const POOL_PREFIX = 'qstart:'
export const DEFAULT_BOND_WEIGHT = 4
/** 開頭那一幕的兩個選項 */
export const INTRO_ACCEPT = '接下來'
export const INTRO_SKIP = '現在不管'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const startOf = (e: QuestEntry): Record<string, unknown> | null => (isRecord(e.start) ? e.start : null)
const kindOf = (e: QuestEntry): string | null => { const s = startOf(e); return s && typeof s.kind === 'string' ? s.kind : null }

// ---- 草稿 ----

function draftOf(state: GameState, kind: 'event' | 'system', action: string, result: string, summary: string, changes: Change[], beats: TimelineBeat[], extra: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind, action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: beats, changes,
    outcome: { result, summary }, ...extra,
  }
}

const startBeat = (state: GameState, quest: string, via: string, title: string): TimelineBeat => ({
  layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: `「${title}」開始了。`, tag: START_TAG, data: { quest, via },
})

/** 這一份報告之後，tick 會接的草稿套完的狀態（複製）；tick 沒有動作就是原狀態的複製。 */
function afterTick(k: Kernel, state: GameState, report: Report): GameState {
  const base = clone(state)
  for (const d of tick(k, state, report)) k.changes.applyAll(base, d.changes)
  return base
}

// ---- 一、auto ----

/** 條件成立的 auto 線（照內容的順序）。 */
export function autoCandidates(k: Kernel, state: GameState): string[] {
  return questEntries(k).filter((e) => kindOf(e) === 'auto' && startBlock(k, state, e.id) === null).map((e) => e.id)
}

/**
 * 一次檢查：照順序開頭每一條成立的 auto 線（一份草稿；後面的線在前面開頭之後的狀態上查條件）。沒有就是 null。
 * 有 start.notice 的線，報告多一句通知。摘要（日誌顯示的那一行）接著寫每一條線第一步的標題與內容（v0.1.7；不送寫正文，不補就只看得到「…開始了」）。
 */
export function autoDraft(k: Kernel, state: GameState): ReportDraft | null {
  const work = clone(state)
  const changes: Change[] = []
  const beats: TimelineBeat[] = []
  const notices: string[] = []
  const told: string[] = []
  for (const e of questEntries(k)) {
    if (kindOf(e) !== 'auto') continue
    const plan = startPlan(k, work, e.id, 'auto')
    if (!plan) continue
    const first = firstSteps(k, work, e, plan.changes).map((t) => t.replace(`任務「${titleOfEntry(e)}」的下一個任務點`, '第一步'))
    k.changes.applyAll(work, plan.changes)
    changes.push(...plan.changes)
    const beat = startBeat(state, e.id, 'auto', plan.title)
    beats.push(beat)
    told.push(`${beat.text}${first.join('')}`)
    const notice = startOf(e)?.notice
    if (isText(notice)) notices.push(notice)
  }
  if (changes.length === 0) return null
  const lines = notices.map((n) => n.replace(/。+$/, ''))
  return draftOf(state, 'system', START_ACTION, 'started', `${told.join('')}${joinSentences(lines)}`, changes, beats, lines.length > 0 ? { narration: { results: lines } } : {})
}

// ---- 二、block：開頭那一幕 ----

const sameSpot = (loc: { block?: string; facility?: string } | undefined, block: string, facility: unknown): boolean =>
  loc?.block === block && (typeof facility !== 'string' || loc.facility === facility)

const spotOf = (s: Record<string, unknown>): { where: 'block'; block: string; facility?: string } | null =>
  isText(s.block) ? { where: 'block', block: s.block, ...(isText(s.facility) ? { facility: s.facility } : {}) } : null

/** 遊戲時間的「日」（0co；日曆的第幾天，和畫面上的日期一樣，午夜換日；不看真實時間）。 */
const gameDayOfMinutes = (minutes: number): number => Math.floor(minutes / MINUTES_PER_DAY) + 1

/** 選過「現在不管」的線，**當天**（遊戲時間的日）不再自動跳（0co 的 door；v0.1.7 F16 起 block 同一條）；skipped 記的是那一幕彈出的總分鐘。備忘錄「先放著的」隨時可以再拿出來。 */
const skippedToday = (state: GameState, skipped: QuestStore['skipped'], id: string): boolean =>
  skipped[id] !== undefined && gameDayOfMinutes(skipped[id]!) === gameDayOfMinutes(nowMinutes(state))

/** 這一份報告把人帶進了哪些 block 線的地方（報告帶 location 變更、報告之前不在、現在在；條件成立、沒開頭、今天沒選過「現在不管」）。 */
export function enteredLines(k: Kernel, state: GameState, report: Pick<Report, 'changes' | 'location'>): string[] {
  if (!report.changes.some((c) => c.op === 'location')) return []
  const mapKind = currentMapKind(k, state)
  const skipped = readStore(state).skipped
  const out: string[] = []
  for (const e of questEntries(k)) {
    const s = startOf(e)
    const spot = s && s.kind === 'block' ? spotOf(s) : null
    if (!s || !spot) continue
    if (sameSpot(report.location, spot.block, s.facility)) continue
    if (!hereMatches(k, state, spot, mapKind)) continue
    if (skippedToday(state, skipped, e.id) || startBlock(k, state, e.id) !== null) continue
    out.push(e.id)
  }
  return out
}

/**
 * 這一份報告是出門（home.exit）時，哪些 door 線開得了頭（條件成立、沒開頭、題材沒關）。其他報告是空的。
 * 0co：選過「現在不管」的線，**當天**（遊戲時間的日）不再問；隔天第一次出門才再問（skipped 記的是那一幕彈出的總分鐘）。
 */
export function doorLines(k: Kernel, state: GameState, report: Pick<Report, 'action'>): string[] {
  if (report.action !== EXIT_ACTION) return []
  const skipped = readStore(state).skipped
  return questEntries(k)
    .filter((e) => kindOf(e) === 'door' && startBlock(k, state, e.id) === null)
    .filter((e) => !skippedToday(state, skipped, e.id))
    .map((e) => e.id)
}

/** 開頭那一幕的字：start.text，沒有就是 start.notice（找人談的開頭寫在這裡），再沒有是線的 summary、線名。 */
export function introText(entry: QuestEntry): string {
  const s = startOf(entry)
  return isText(s?.text) ? s.text : isText(s?.notice) ? s.notice : isText(entry.summary) ? entry.summary : titleOfEntry(entry)
}

/**
 * 開頭給玩家讀的字（草稿的 narration.story → 寫正文的 <story>；0cn）：線名與開頭那一幕的字（introText：開頭那一幕、牆報貼文的 start.text，
 * 找人談的 start.notice，都沒寫是線的 summary）；只有線名時只寫線名。
 */
export function startStory(entry: QuestEntry): string[] {
  const title = titleOfEntry(entry)
  const text = introText(entry)
  return [endSentence(forStory(text === title ? `任務「${title}」` : `任務「${title}」：${text}`))]
}

const storyPart = (story: string[], next: string[] = []): Partial<ReportDraft> =>
  (story.length > 0 || next.length > 0 ? { narration: { ...(story.length > 0 ? { story } : {}), ...(next.length > 0 ? { next } : {}) } } : {})

/** 線剛開頭、沒有接著開視窗時，第一步的標題與內容（草稿的 narration.next：還沒發生；v0.1.7 B7）。changes 是開頭要套的變更。只讀。 */
export function firstSteps(k: Kernel, state: GameState, entry: QuestEntry, changes: readonly Change[]): string[] {
  const after = clone(state)
  k.changes.applyAll(after, [...changes])
  return nextStory(k, state, after, entry, '')
}

/** 進門的那一份報告（home 功能的 enterDraft；只認名字、不 import）：開場白看開局是不是停在家裡。 */
export const ENTER_ACTION = 'home.enter'

/**
 * 掛點 narrate.opening 的回答（開場白；0cw，dev/adr/0095）：開局停在家裡（合成的報告最後一次進出門是進門）時，下一次出門會彈出的 door 開頭——
 * 那一幕的字（startStory：線名加 start.text）放 next（還沒發生，正文不寫它發生），找你的人（start.npc，有寫才有）放 people。
 * 判斷「會彈出」和出門時同一個函式（doorLines：條件成立、沒開頭、今天沒被略過）。開局不在家裡、沒有 door 開頭的線：不回答。只讀。
 */
export function questOpening(k: Kernel, state: GameState, reports: readonly Pick<Report, 'action'>[]): { next: string[]; people?: string[] } | undefined {
  const last = [...reports].reverse().find((r) => r.action === ENTER_ACTION || r.action === EXIT_ACTION)
  if (last?.action !== ENTER_ACTION) return undefined
  const ids = doorLines(k, state, { action: EXIT_ACTION })
  if (ids.length === 0) return undefined
  const next: string[] = []
  const people: string[] = []
  for (const id of ids) {
    const e = questEntry(k, id)!
    next.push(...startStory(e))
    const npc = startOf(e)?.npc
    if (isText(npc) && !people.includes(npc)) people.push(npc)
  }
  return { next, ...(people.length > 0 ? { people } : {}) }
}

/** 跳出開頭那一幕的草稿（走進來那一刻，ids 是成立的線；第一條先問、其餘排隊）。 */
function introDraft(k: Kernel, state: GameState, ids: string[]): ReportDraft {
  const store = readStore(state)
  for (const id of ids) delete store.skipped[id]
  store.intro = { quest: ids[0]!, at: nowMinutes(state), queue: ids.slice(1) }
  const entry = questEntry(k, ids[0]!)!
  const text = introText(entry)
  const beat: TimelineBeat = { layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: INTRO_TAG, data: { quest: entry.id } }
  return draftOf(state, 'system', INTRO_ACTION, 'intro', text, [storeChange(store)], [beat])
}

export interface IntroView {
  quest: string
  title: string
  text: string
  options: Array<{ id: 'accept' | 'skip'; label: string; locked: string | null }>
  /** 這一次走進來還有幾條線排在後面 */
  remaining: number
}

/** 開頭那一幕的畫面資料（純函式）；沒有在等回答的是 null。「接下來」現在開不了（條件變了）灰掉帶原因。 */
export function introView(k: Kernel, state: GameState): IntroView | null {
  const i = introOf(k, state)
  if (!i) return null
  const entry = questEntry(k, i.quest)!
  return {
    quest: i.quest, title: titleOfEntry(entry), text: introText(entry), remaining: i.queue.length,
    options: [{ id: 'accept', label: INTRO_ACCEPT, locked: startBlock(k, state, i.quest) }, { id: 'skip', label: INTRO_SKIP, locked: null }],
  }
}

/** 先放著的開頭（0i8）：選過「現在不管」、還沒開頭的線。 */
export interface SkippedIntro {
  quest: string
  title: string
  /** 開頭那一幕當初彈出的總分鐘 */
  at: number
  /** 現在能不能開：能是 null，不能是一句原因（條件變了、題材關掉、已經在進行…） */
  block: string | null
}

/**
 * 「現在不管」之後找得回來：列出放著的開頭，每一條現在開不開得了。只讀。
 * 已經開頭、走完、錯過、查不到的不列（放著之後從別的路開了的線，不用再問）；等著回答的那一條（intro）也不列。
 */
export function skippedIntros(k: Kernel, state: GameState): SkippedIntro[] {
  const store = readStore(state)
  const out: SkippedIntro[] = []
  for (const [id, at] of Object.entries(store.skipped)) {
    const entry = questEntry(k, id)
    if (!entry || typeof at !== 'number' || !unstarted(state, entry) || store.intro?.quest === id || store.intro?.queue.includes(id)) continue
    out.push({ quest: id, title: titleOfEntry(entry), at, block: startBlock(k, state, id) })
  }
  return out.sort((a, b) => b.at - a.at)
}

/**
 * 把放著的開頭再拿出來（0i8）：和走進來那一刻一樣彈出開頭那一幕，答「接下來」才開頭、答「現在不管」又放回去。
 * 不能的丟 ActionBlocked（原因一句話）：不是放著的、現在開不了、已經有一件等著你回答的。
 */
export function reopenIntro(k: Kernel, state: GameState, quest: string): ReportDraft {
  const store = readStore(state)
  if (store.skipped[quest] === undefined) throw new ActionBlocked('這件事沒有先放著。')
  if (store.intro) throw new ActionBlocked('現在有一件事等著你回答，先答它。')
  const why = startBlock(k, state, quest)
  if (why !== null) throw new ActionBlocked(why)
  return introDraft(k, state, [quest])
}

/** 答完之後排下一條（queue 裡還能開頭的第一條）；沒有就把 intro 拿掉。 */
function advanceIntro(k: Kernel, state: GameState, store: QuestStore, answered: string): void {
  const i = store.intro
  if (!i) return
  const rest = i.queue.filter((q) => q !== answered && startBlock(k, state, q) === null)
  if (rest.length > 0) store.intro = { quest: rest[0]!, at: i.at, queue: rest.slice(1) }
  else delete store.intro
}

/** 開頭那一幕答「接下來」：線開頭（via: 'block'）、排下一條。開不了丟 ActionBlocked（可以改答「現在不管」）。 */
export function acceptIntro(k: Kernel, state: GameState): ReportDraft {
  const i = introOf(k, state)
  if (!i) throw new ActionBlocked('現在沒有等著你回答的任務。')
  const why = startBlock(k, state, i.quest)
  if (why !== null) throw new ActionBlocked(why)
  // 開頭的種類：door（出門的相遇）記 'door'，其餘走進來的是 'block'
  const via = kindOf(questEntry(k, i.quest)!) === 'door' ? 'door' : 'block'
  const plan = startPlan(k, state, i.quest, via, (s) => advanceIntro(k, state, s, i.quest))!
  return draftOf(state, 'event', START_ACTION, 'started', `${INTRO_ACCEPT}。「${plan.title}」開始了。`, plan.changes, [startBeat(state, i.quest, via, plan.title)], storyPart(startStory(questEntry(k, i.quest)!), firstSteps(k, state, questEntry(k, i.quest)!, plan.changes)))
}

/** 開頭那一幕答「現在不管」：記 skipped[線] ＝ 那一次走進來的時間（當天不再問；block 隔天第一次走進來、door 隔天第一次出門才再問，0co、v0.1.7 F16）、排下一條。 */
export function skipIntro(k: Kernel, state: GameState): ReportDraft {
  const i = introOf(k, state)
  if (!i) throw new ActionBlocked('現在沒有等著你回答的任務。')
  const entry = questEntry(k, i.quest)!
  const store = readStore(state)
  store.skipped[i.quest] = i.at
  advanceIntro(k, state, store, i.quest)
  const text = `${INTRO_SKIP}。你先把「${titleOfEntry(entry)}」放著。`
  const beat: TimelineBeat = { layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: SKIP_TAG, data: { quest: i.quest } }
  return draftOf(state, 'event', SKIP_ACTION, 'skipped', text, [storeChange(store)], [beat])
}

/**
 * 「談那件事」被前一件事擋住、而那件事是自己選了「現在不管」放著的：原因多說一句「是你先放著的」和哪裡可以再開（0i8；
 * 以前只寫「要先完成……」，玩家想不起來它是什麼、也不知道可以拿回來）。擋的原因沒有提到放著的那幾條，照原句。
 */
function skippedWhy(k: Kernel, state: GameState, why: string | null): string | null {
  if (why === null) return null
  // 原因句裡的名字可能是那一條線的名字，也可能是線上某個任務點的名字（「要先完成『…』」）
  const hit = skippedIntros(k, state).find((x) => {
    const entry = questEntry(k, x.quest)
    const titles = [x.title, ...(entry ? nodeList(entry).map((raw) => compiledNode(k, raw).title) : [])].filter((t) => isText(t))
    return titles.some((t) => why.includes(t))
  })
  return hit ? `${why}（你先把「${hit.title}」放著了，到手機的任務頁「先放著的」可以現在開它。）` : why
}

// ---- 三、npc：對話選單的話題 ----

export interface TopicRow { id: string; label: string; block?: string; act: string }

/** 開過了（進行中、完成、錯過）不再列；repeatable 的完成可以再開。 */
const unstarted = (state: GameState, e: QuestEntry): boolean => {
  const rec = questOf(state, e.id)
  return rec === null || (rec.status === 'done' && e.repeatable === true)
}

/**
 * 這條進行中的線上，at 是這個人、現在開著的任務點（照任務點的順序）：id、名字、現在開不開得了（原因是一句話；可以開是 null）。
 * 開得了的排在前面（同一條線上有兩點都掛在他身上時，先給做得了的）。
 */
function nodesAt(k: Kernel, state: GameState, entry: QuestEntry, npc: string | null): Array<{ id: string; npc: string; title: string; block: string | null }> {
  const a = activeOf(state, entry.id)
  if (!a || !tagsAllowed(state.rules, entry.tags)) return []
  const blocked = blockedFlags(entry, state)
  const out: Array<{ id: string; npc: string; title: string; block: string | null }> = []
  for (const raw of nodeList(entry)) {
    const c = compiledNode(k, raw)
    const at = isRecord(c.raw.at) ? c.raw.at : null
    if (at?.where !== 'npc' || !isText(at.npc) || (npc !== null && at.npc !== npc)) continue
    if (!availability(k, state, entry, a, raw, blocked).open || waitForOf(c.raw)) continue
    // 不在旁邊的原因先照人說（「要站到對方旁邊」「那個人現在不在這裡」），再問任務點自己的擋（開著別的視窗、玩法沒裝……）
    out.push({ id: c.id, npc: at.npc, title: c.title, block: npcAbsent(k, state, at.npc) ?? nodeOpenBlock(k, state, entry.id, c.id) })
  }
  return [...out.filter((x) => x.block === null), ...out.filter((x) => x.block !== null)]
}

/**
 * npc 開頭寫的地點對不對得上：沒寫是哪裡都行；寫了街區裡的一間設施的，只要在同一塊街區（人就在旁邊才談得了）——
 * 設施是他常在的那一間，行程寫他這個時段在同一塊的街上或別間時照樣談得了（v0.1.7：霜黃金時段在書店街的街上）。
 */
function startHere(k: Kernel, state: GameState, where: unknown, mapKind: string | null): boolean {
  if (where === undefined) return true
  if (!isRecord(where) || where.where !== 'block' || where.facility === undefined) return hereMatches(k, state, where, mapKind)
  const { facility: _usual, ...block } = where
  return hereMatches(k, state, block, mapKind)
}

/** 掛點 npcs.sought 的回答：現在有事要當面找的人——開得了的 npc 開頭（地點對得上的）、進行中的線上掛在人身上而且開著的任務點。 */
export function soughtNpcs(k: Kernel, state: GameState): string[] {
  const out = new Set<string>()
  const mapKind = currentMapKind(k, state)
  for (const e of questEntries(k)) {
    const s = startOf(e)
    if (s && s.kind === 'npc' && isText(s.npc) && !out.has(s.npc) && startHere(k, state, s.where, mapKind) && startBlock(k, state, e.id) === null) out.add(s.npc)
    for (const n of nodesAt(k, state, e, null)) out.add(n.npc)
  }
  return [...out]
}

/** 掛點 npcs.topics 的回答：這個人身上的 npc 線（沒開頭、題材沒關、where 對得上）；條件不成立的灰掉帶原因。進行中的線上掛在他身上的任務點多一列「任務：<任務點>」（NODE_ACT）。 */
export function topicRows(k: Kernel, state: GameState, npc: string): TopicRow[] {
  const out: TopicRow[] = []
  const mapKind = currentMapKind(k, state)
  for (const e of questEntries(k)) {
    const s = startOf(e)
    if (s && s.kind === 'npc' && s.npc === npc && unstarted(state, e) && tagsAllowed(state.rules, e.tags)) {
      if (!startHere(k, state, s.where, mapKind)) continue
      const block = skippedWhy(k, state, startRequiresWhy(k, state, e))
      out.push({ id: `${TOPIC_PREFIX}${e.id}`, label: TALK_LABEL, act: TALK_ACT, ...(block !== null ? { block } : {}) })
      continue
    }
    const hit = nodesAt(k, state, e, npc)[0]
    if (hit) out.push({ id: `${TOPIC_PREFIX}${e.id}`, label: `任務：${hit.title}`, act: NODE_ACT, ...(hit.block !== null ? { block: hit.block } : {}) })
  }
  return out
}

/**
 * 談那件事要當面：先問 npc_near（相鄰；M6-people），沒有人註冊才退回 npc_here（同一處），兩個都沒有照舊當作在。
 * 不行時回原因：同一處但不相鄰「要站到對方旁邊才能談這件事。」，不在同一處「那個人現在不在這裡。」；可以是 null。隊友永遠算在。
 */
function npcAbsent(k: Kernel, state: GameState, npc: string): string | null {
  if (state.party.includes(npc)) return null
  const kinds = k.conditions.kinds()
  const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }
  const test = (kind: string): boolean => k.conditions.test({ kind, npc }, ctx)
  if (kinds.includes('npc_near')) {
    if (test('npc_near')) return null
    return kinds.includes('npc_here') && test('npc_here') ? '要站到對方旁邊才能談這件事。' : '那個人現在不在這裡。'
  }
  return kinds.includes('npc_here') && !test('npc_here') ? '那個人現在不在這裡。' : null
}

/** 開頭之後第一個開著的任務點在這個人身上、而且現在開得了：回它的 id（要 launch 開視窗），否則 null。 */
function firstNodeWith(k: Kernel, after: GameState, entry: QuestEntry, npc: string): string | null {
  const a = readStore(after).active[entry.id]
  if (!a) return null
  const blocked = blockedFlags(entry, after)
  for (const raw of nodeList(entry)) {
    if (!availability(k, after, entry, a, raw, blocked).open) continue
    const c = compiledNode(k, raw)
    const at = isRecord(c.raw.at) ? c.raw.at : null
    if (at?.where !== 'npc' || at.npc !== npc) return null
    try { openNode(k, after, entry.id, c.id) } catch (e) { if (e instanceof ActionBlocked) return null; throw e }
    return c.id
  }
  return null
}

/**
 * 當面談之前先認識他（0ki）：這個人還不認識（沒有關係條目；例：任務點綁在街上還不是角色的人身上）就先認識，談過了名牌才不會還寫「還不認識」。
 * 和 actions 的起手、npcs 的互動起手同一個做法：不 import npcs，經登錄表問條件 knows 與效果 meet，兩個都有才做；認識不了（查不到、meet 擋下）就什麼也不加。
 */
function meetFirst(k: Kernel, state: GameState, npc: string): Change[] {
  if (!k.effects.has('meet') || !k.conditions.kinds().includes('knows')) return []
  if (k.conditions.test({ kind: 'knows', npc }, { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' })) return []
  const res = k.effects.resolve([{ kind: 'meet', npc }], effectCtx(k, state, { source: 'builtin' }))
  return res.errors.length > 0 ? [] : res.changes
}

/**
 * 談那件事（對話選單的話題 quest.talk）：線開頭（via: 'npc'）；開頭之後第一個開著的任務點在這個人身上時，同一份報告接著開那一點的視窗（launch 活動 quest）。
 * 有 start.notice 的，摘要接著寫它（和 auto 一樣）：關著 AI、或正文沒寫到時，玩家也看得到為什麼要去。
 * 不成立丟 ActionBlocked（原因是一句完整的話）。
 */
export function talkQuest(k: Kernel, state: GameState, quest: string, o: { remote?: boolean } = {}): ReportDraft {
  const entry = questEntry(k, quest)
  if (!entry) throw new ActionBlocked('找不到這條任務線。')
  // 已經開頭、進行中的線：談的是掛在這個人身上的任務點（NODE_ACT 的話題），不是開頭
  if (peekStore(state).active[quest]) return talkNode(k, state, entry, o)
  const s = startOf(entry)
  if (!s || s.kind !== 'npc' || !isText(s.npc)) throw new ActionBlocked('這件事不是找人談就能開始的。')
  const busy = k.activity.blockOf(state, `commit:${TALK_ACT}`)
  if (busy) throw new ActionBlocked(busy)
  // 遠端傳訊（npcs.msg.*；使用者 2026-12-04）：任務話題可以傳訊聊，不必當面、不看開頭寫的地點；對象要認識（條件 knows 有人註冊才問）
  if (o.remote) {
    if (k.conditions.kinds().includes('knows') && !k.conditions.test({ kind: 'knows', npc: s.npc }, { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' })) throw new ActionBlocked('你還不認識這個人，沒辦法傳訊。')
  } else {
    const absent = npcAbsent(k, state, s.npc)
    if (absent !== null) throw new ActionBlocked(absent)
    if (!startHere(k, state, s.where, currentMapKind(k, state))) throw new ActionBlocked('這裡不是談這件事的地方。')
  }
  const why = startBlock(k, state, quest)
  if (why !== null) throw new ActionBlocked(why)
  const plan = startPlan(k, state, quest, 'npc')!
  // 當面談才先認識（傳訊本來就要認識）
  const met = o.remote ? [] : meetFirst(k, state, s.npc)
  const after = clone(state)
  k.changes.applyAll(after, [...met, ...plan.changes])
  const node = firstNodeWith(k, after, entry, s.npc)
  const launch: Launch[] = node ? [{ kind: QUEST_ACTIVITY, setup: { quest, node }, origin: { by: OWNER, ref: quest } }] : []
  // 寫正文的 <story>（0cn）：線的開頭，加上接著開的第一個任務點（視窗和這一段正文同時出現，正文不要和它對不上）
  // 沒有接著開視窗的，第一步的內容放 next（還沒發生；v0.1.7 B7）
  const first = node ? launchedNarration(k, after, quest, node) : { story: [], next: nextStory(k, state, after, entry, '') }
  return draftOf(state, 'event', START_ACTION, 'started', `「${plan.title}」開始了。${isText(s.notice) ? endSentence(s.notice) : ''}`, [...met, ...plan.changes], [startBeat(state, quest, 'npc', plan.title)], { ...(launch.length > 0 ? { launch } : {}), ...storyPart([...startStory(entry), ...first.story], first.next) })
}

/**
 * 進行中的線，談掛在人身上的任務點（話題 NODE_ACT）：第一個現在開得了的任務點，同一份報告接著開那一點的視窗（launch 活動 quest）。
 * 沒有一點掛在人身上、或都開不了丟 ActionBlocked，原因照第一點的（要站到對方旁邊、那個人現在不在這裡、別的視窗開著……）。回報與交件要當面：傳訊（o.remote）談不了。
 */
function talkNode(k: Kernel, state: GameState, entry: QuestEntry, o: { remote?: boolean }): ReportDraft {
  if (o.remote) throw new ActionBlocked(FACE_TO_FACE)
  const busy = k.activity.blockOf(state, `commit:${TALK_ACT}`)
  if (busy) throw new ActionBlocked(busy)
  const nodes = nodesAt(k, state, entry, null)
  if (nodes.length === 0) throw new ActionBlocked('這條任務線現在沒有要當面談的任務點。')
  const hit = nodes[0]!
  if (hit.block !== null) throw new ActionBlocked(hit.block)
  const name = k.content.hasKind('npc') ? (k.content.get('npc', hit.npc) as { name?: unknown } | undefined)?.name : undefined
  const who = isText(name) ? name : hit.npc
  const text = `你找${who}談「${titleOfEntry(entry)}」的事：${hit.title}。`
  const beat: TimelineBeat = { layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: NODE_TALK_TAG, data: { quest: entry.id, node: hit.id, npc: hit.npc } }
  const launch: Launch[] = [{ kind: QUEST_ACTIVITY, setup: { quest: entry.id, node: hit.id }, origin: { by: OWNER, ref: entry.id } }]
  // 接著開的視窗的字給寫正文的 <story>（和線的開頭同一個寫法；L12 0004：正文和視窗同時出現，請求裡沒有視窗的字）
  const told = launchedNarration(k, state, entry.id, hit.id)
  return draftOf(state, 'event', NODE_TALK_ACTION, 'talk', text, meetFirst(k, state, hit.npc), [beat], { launch, ...storyPart(told.story, told.next) })
}

// ---- 四、board：牆報 ----

/** 現在這個地方（牆報視圖與地圖標記的 place）：照主角的位置。 */
export function placeOfState(state: GameState): QuestPlace {
  const { district, block, facility } = state.location
  return { ...(district ? { district } : {}), ...(block ? { block } : {}), ...(facility ? { facility } : {}) }
}

/**
 * 這一塊街區裡哪幾間是牆報板（委託板；M7-engine-followups-3 第 8 項：介面的地圖標記不再自己讀 facility_type）：設施的標記 id，照街區資料的順序。
 * block 沒寫是主角所在的街區；不在街區、查不到、沒有牆報板是空陣列。唯讀。
 */
export function boardsHere(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'location'>, block?: string): string[] {
  const id = block ?? state.location.block
  if (!id || !k.content.hasKind('block')) return []
  const b = k.content.get('block', id) as { facilities?: Record<string, { type?: unknown }> } | undefined
  return Object.entries(b?.facilities ?? {}).filter(([, f]) => isBoardType(k, f?.type)).map(([marker]) => marker)
}

/** 站的設施是牆報板嗎：設施種類（facility_type）有 board: true（W32）。 */
export function onBoard(k: Kernel, state: GameState): boolean {
  const { facility } = state.location
  return !!facility && boardsHere(k, state).includes(facility)
}

declare module '../../core' {
  interface HookMap {
    /**
     * 牆報板上還有任務以外的貼文嗎（0jr：城市公告、線索貼文）：問一次，有任何一個回答 true 就算有（「看牆報」不灰掉）。
     * 城市大事功能（預告中、進行中）與線索功能（這一區這一批公開的線索）回答；沒有人回答就只看任務貼文。
     */
    'quest.board_more': [{ state: GameState; place: QuestPlace }, boolean | void]
  }
}

/** 牆報板上除了任務貼文，還有別的貼文嗎（只問掛點 quest.board_more；quest 不認識城市大事與線索）。 */
function boardHasMore(k: Kernel, state: GameState): boolean {
  return k.hooks.run('quest.board_more', { state, place: placeOfState(state) }).some((a) => a.result === true)
}

/** 站在牆報板上的「這裡」：看牆報（板上任務貼文、城市公告、線索貼文都沒有時灰掉）。 */
export function boardUses(k: Kernel, state: GameState, marker: MarkerDef): GridUse[] {
  if (state.location.facility !== marker.id || !onBoard(k, state)) return []
  const busy = k.activity.blockOf(state, `commit:${START_ACTION}`)
  const none = boardPosts(k, state, placeOfState(state)).length === 0 && !boardHasMore(k, state)
  return [{ id: BOARD_USE, name: BOARD_NAME, block: busy ?? (none ? '牆報板上現在沒有新的貼文。' : null) }]
}

/** 在牆報板上接一則貼文（W32）：線開頭（via: 'board'），貼文撤下（不再成立）、日誌一筆。不成立丟 ActionBlocked。 */
export function acceptPost(k: Kernel, state: GameState, quest: string): ReportDraft {
  if (!onBoard(k, state)) throw new ActionBlocked('你不在牆報板前。')
  const busy = k.activity.blockOf(state, `commit:${START_ACTION}`)
  if (busy) throw new ActionBlocked(busy)
  if (!boardPosts(k, state, placeOfState(state)).some((p) => p.quest === quest)) throw new ActionBlocked(startBlock(k, state, quest) ?? '這塊板上沒有這則貼文。')
  const plan = startPlan(k, state, quest, 'board')
  if (!plan) throw new ActionBlocked(startBlock(k, state, quest) ?? '現在接不了這則貼文。')
  return draftOf(state, 'event', START_ACTION, 'started', `你接下了牆報上的一則：「${plan.title}」開始了。`, plan.changes, [startBeat(state, quest, 'board', plan.title)], storyPart(startStory(questEntry(k, quest)!), firstSteps(k, state, questEntry(k, quest)!, plan.changes)))
}

// ---- 五、rogue：敲門 ----

/** 格子標記的 rogue_door 欄位（資料慣例：流竄 AI 的 id；沒寫是 null）。 */
export const rogueDoorOf = (marker: MarkerDef | null | undefined): string | null => {
  const v = marker ? (marker as MarkerDef & { rogue_door?: unknown }).rogue_door : undefined
  return isText(v) ? v : null
}

/**
 * 站在居民的門前的「這裡」：每一條 rogue 線（start.rogue 對得上、沒開頭、條件成立）列一項「敲門」。
 * 0in：這一位的線都還只差開頭的條件（街頭信譽、沉溺……）時，列一項灰掉的「敲門」，原因是「<名字>還不打算對你開口：<原因>。」（和渡口搭話同一句；notYetLine）：
 * 以前整筆不列，玩家站在門上右欄只寫「站在路上」，看不出這是一扇要等條件的門。進行中、走完、錯過、題材關掉的線照舊不列。
 */
export function knockUses(k: Kernel, state: GameState, marker: MarkerDef): GridUse[] {
  const door = rogueDoorOf(marker)
  if (!door) return []
  const busy = k.activity.blockOf(state, `commit:${START_ACTION}`)
  const out: GridUse[] = []
  let notYet: GridUse | null = null
  for (const e of questEntries(k)) {
    const s = startOf(e)
    if (!s || s.kind !== 'rogue' || s.rogue !== door) continue
    if (startBlock(k, state, e.id) !== null) {
      const line: string | null = notYet ? null : notYetLine(k, state, e.id)
      if (line !== null) notYet = { id: `${KNOCK_USE}:${e.id}`, name: KNOCK_NAME, block: line }
      continue
    }
    out.push({ id: `${KNOCK_USE}:${e.id}`, name: KNOCK_NAME, block: busy })
  }
  if (out.length === 0 && notYet) out.push(notYet)
  return out
}

/** 敲門項目 id 的線；不是敲門的 id 是 null。 */
export const parseKnockId = (id: string): string | null => (id.startsWith(`${KNOCK_USE}:`) && id.length > KNOCK_USE.length + 1 ? id.slice(KNOCK_USE.length + 1) : null)

/** 敲門（W33）：站在那一格、線的 start.rogue 對得上、條件成立 → 開頭（via: 'rogue'）。不成立丟 ActionBlocked。 */
export function knockDoor(k: Kernel, state: GameState, quest: string): ReportDraft {
  const entry = questEntry(k, quest)
  if (!entry) throw new ActionBlocked('找不到這條任務線。')
  const s = startOf(entry)
  if (!s || s.kind !== 'rogue' || !isText(s.rogue)) throw new ActionBlocked('這扇門不是這件事的入口。')
  const here = gridHere(k, state)
  const marker = here ? here.sheet.markerAt(here.at.x, here.at.y) : null
  if (rogueDoorOf(marker) !== s.rogue) throw new ActionBlocked('你不在那扇門前。')
  const busy = k.activity.blockOf(state, `commit:${START_ACTION}`)
  if (busy) throw new ActionBlocked(busy)
  const why = startBlock(k, state, quest)
  if (why !== null) throw new ActionBlocked(why)
  const plan: StartPlan = startPlan(k, state, quest, 'rogue')!
  return draftOf(state, 'event', START_ACTION, 'started', `你敲了門。「${plan.title}」開始了。`, plan.changes, [startBeat(state, quest, 'rogue', plan.title)], storyPart(startStory(entry), firstSteps(k, state, entry, plan.changes)))
}

// ---- 六、bond：導演的合成候選 ----

/** 掛點 director.pool 的回答：point 是 bond 時，每條 bond 開頭的線（沒開頭、題材沒關）一筆合成候選；其他觸發點不回答。 */
export function bondPool(k: Kernel, state: GameState, scope: string, point: string): Array<Record<string, unknown>> | undefined {
  if (point !== 'bond') return undefined
  const out: Array<Record<string, unknown>> = []
  for (const e of questEntries(k)) {
    const s = startOf(e)
    if (!s || s.kind !== 'bond' || !unstarted(state, e) || !tagsAllowed(state.rules, e.tags)) continue
    const c = convertRequires(k, s.requires, { path: 'start.requires' })
    if (c.problems.length > 0) continue
    out.push({
      id: `${POOL_PREFIX}${e.id}`, scope, triggers: ['bond'], weight: typeof s.weight === 'number' ? s.weight : DEFAULT_BOND_WEIGHT,
      ...(c.conditions.length > 0 ? { requires: c.conditions } : {}),
      ...(isRecord(s.where) ? { where: clone(s.where) } : {}), ...(isRecord(s.when) ? { when: clone(s.when) } : {}),
      ...(Array.isArray(e.tags) && e.tags.length > 0 ? { tags: [...e.tags] } : {}),
      text: isText(s.notice) ? s.notice : `「${titleOfEntry(e)}」開始了。`,
      notice: [{ kind: 'start_quest', quest: e.id }],
    })
  }
  return out.length > 0 ? out : undefined
}

// ---- 掛上核心 ----

/**
 * 每一份報告之後（report.after，order 0，排在 tick 之後）：auto 的兩個時機、block 的走進。
 * 回退與撤回的報告不看；沒有主角不看。有東西要出才算 tick（afterTick）。
 */
/**
 * 任務點只差城市的大事（v0.1.7 C2b；使用者決定 12）：前面的步驟、好感、信譽……都到了，就把那件大事排上（照它自己的預告天數），不受冷卻擋。
 * 以前是前一步的結果直接開大事：在冷卻中什麼都不做，好感還沒到大事就過了，都要等它自己再來。
 * 只有某個選項在等大事的任務點也算（v0.1.7 重驗；cityWait）。
 * 這一點曾經開過（大事來過、玩家沒去做）的隔 CITY_RETRY_DAYS 天再排，免得不做的時候大事一直接著開。
 * 已經在預告、進行中的由效果自己擋（沒有變更就不出報告）；預告的報告由大事那邊補。不寫正文（和「翻日誌」同一條安靜的鏈）。
 */
export function cityEventDraft(k: Kernel, state: GameState): ReportDraft | null {
  if (!k.effects.has('city_event')) return null
  const store = peekStore(state)
  for (const qid of Object.keys(store.active)) {
    const entry = questEntry(k, qid)
    if (!entry) continue
    const a = store.active[qid]!
    const blocked = blockedFlags(entry, state)
    for (const node of nodeList(entry)) {
      const ids = cityWait(k, state, entry, a, node, blocked)
      if (ids.length === 0) continue
      const cooldown_days = a.nodes[String(node.id)] === undefined ? 0 : CITY_RETRY_DAYS
      const r = k.effects.resolve(ids.map((id) => ({ kind: 'city_event', id, cooldown_days })), effectCtx(k, state, { source: 'builtin' }))
      if (r.errors.length > 0 || r.changes.length === 0) continue
      return draftOf(state, 'system', SEEN_ACTION, 'city_event', `「${titleOfEntry(entry)}」的下一步快到了。`, r.changes, [])
    }
  }
  return null
}

export function onReport(k: Kernel, state: GameState, report: Report): ReportDraft[] {
  if (report.rewind || report.retracted) return []
  if (!state.pc || !state.actors[state.pc] || questEntries(k).length === 0) return []
  // 跨過 08:00 的那一份先不排：大事自己每天那一拍（time.passed）也整份換它的狀態，下一份報告再排
  if (dailyCrossings(report.time.start, report.time.end).length === 0) {
    const city = cityEventDraft(k, state)
    if (city) return [...startsOf(k, state, report), city]
  }
  return startsOf(k, state, report)
}

/** auto、block、door 的開頭（這一份報告之後）。 */
function startsOf(k: Kernel, state: GameState, report: Report): ReportDraft[] {
  const wantAuto = report.action === 'creation.commit' || dailyCrossings(report.time.start, report.time.end).length > 0
  const auto = wantAuto ? autoCandidates(k, state) : []
  const entered = [...new Set([...enteredLines(k, state, report), ...doorLines(k, state, report)])]
  if (auto.length === 0 && entered.length === 0) return []

  // tick 的草稿在同一輪也會被提交：在它套完的狀態上算，才不會把它的變更整份蓋掉
  let work = afterTick(k, state, report)
  const out: ReportDraft[] = []
  if (auto.length > 0) {
    const d = autoDraft(k, work)
    if (d) {
      out.push(d)
      work = clone(work)
      k.changes.applyAll(work, d.changes)
    }
  }
  if (entered.length > 0 && !readStore(work).window && !introOf(k, work) && k.activity.blockOf(work, `commit:${INTRO_ACTION}`) === null) {
    const ids = entered.filter((id) => startBlock(k, work, id) === null)
    if (ids.length > 0) out.push(introDraft(k, work, ids))
  }
  return out
}

/**
 * 站的那一格沒有標記時，這一塊街區（這一間、這一層）的任務點照樣列（v0.1.7 C3）：任務點說的是「這一塊」，不是門口那一格。
 * 只有任務點；看牆報、敲門、設施的事照舊要站到那一格。別的事進行中、現在開不了任務點時（委託的副本……）不列。掛在人身上的在他的對話選單裡，不列；寫了 marker 的要站到那個標記（hereMatches）。
 */
export function questPlaceUses(k: Kernel, state: GameState): GridUse[] {
  if (windowOf(state) || k.activity.blockOf(state, `${QUEST_ACTIVITY}.start`) !== null) return []
  return questUses(k, state, currentMapKind(k, state), '').filter((u) => {
    const p = parseUseId(u.id)
    const entry = p ? questEntry(k, p.quest) : undefined
    const at = entry ? findNode(entry, p!.node)?.at : undefined
    return !(isRecord(at) && at.where === 'npc')
  })
}

export function installTriggers(k: Kernel): void {
  // 要地、群落裡任務點接的輿論戰與委託（v0.1.7 C4）：這幾種活動的清單沒有它們，按了被「只能做這裡的事」擋下。
  // 視窗開著的時候任務的活動（QUEST_ACTIVITY）也在，做得了什麼由它與它開出去的那一段擋；視窗收掉就回到原本的清單
  for (const act of WINDOW_PLACES) k.activity.allow(act, '', OWNER, (state) => windowOf(state) !== null)
  k.hooks.on('report.after', OWNER, ({ state, report }) => {
    const out = onReport(k, state, report)
    return out.length > 0 ? out : undefined
  })
  // 別的功能宣告的掛點：只認名字與格式（不 import）
  const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
  onHook('npcs.topics', OWNER, (({ state, npc }: { state: GameState; npc: string }) => {
    const rows = topicRows(k, state, npc)
    return rows.length > 0 ? rows : undefined
  }) as never)
  onHook('npcs.sought', OWNER, (({ state }: { state: GameState }) => {
    const ids = soughtNpcs(k, state)
    return ids.length > 0 ? ids : undefined
  }) as never)
  onHook('director.pool', OWNER, (({ state, scope, point }: { state: GameState; scope: string; point: string }) => bondPool(k, state, scope, point)) as never)
  // 開場白（0cw）：開局停在家裡時，出門會遇到的出身線開頭那一幕與找你的人
  k.hooks.on('narrate.opening', OWNER, ({ state, reports }) => questOpening(k, state, reports))
  k.grid.usesOf(OWNER, (ctx, marker) => [...boardUses(ctx.k as Kernel, ctx.state, marker), ...knockUses(ctx.k as Kernel, ctx.state, marker)])
}
