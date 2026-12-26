// L6 功能 npcs：遠端傳訊（M6-people 子組補充；使用者 2026-12-04「NPC 格子制的七點」第 3 點；docs/DECISIONS.md；dev/adr/0023 文末「實作補記：M6-people・子」）。
//
// 認識（關係頁上「認識」以上，有關係條目）的人不在身邊也能用傳訊互動，只開這幾種：
//   npcs.msg.chat  傳訊聊天：照聊天的規則（同一個 DC、同一張結果表），親密度的變動照規則表 msg.chat_pct 打折（暫定 50％＝一半）；每人每天一次，
//                  也算當天的聊天（當面再聊不會再加親密度）。
//   npcs.msg.news  問近況：照聊天的 DC；成功揭開一則他「最近去過哪」（已知的事 recent:<地方>，和快駭讀橋的近況同一份，不必甲板），大成功兩則；每人每天一次。
//   npcs.msg.meet  約見面：照聊天的 DC；成功之後他在那塊街區待 msg.meet_hours 小時（變更 npcs.life.state，名字「約見面:<街區>」；whereIs 讀它）；每人每天一次。
//                  地點是輸入的 where（街區 id），沒寫是主角現在站的街區。
//   話題           任務話題（掛點 npcs.topics 的回答）：規則表 msg.topic_acts 列的入口（預設 quest.talk「談那件事」）可以遠端談，由回答的功能處理（quest 的 talkQuest
//                  帶 { remote: true }）；其他的話題（交件、回報）灰掉，原因句「這要當面說。」。
// 送禮、主動行動、親密、招募、請教與上課一律要相鄰（nearBlock），不在這裡。
//
// 行動種類 npcs.msg.* 不受相鄰限制：action.target 的回答（interact.ts）直接略過 MSG_PREFIX 開頭的種類（不必寫進 far_kinds）。
// 三種傳訊都從資料裡 owner 是 npcs 的 npc_chat 那一筆衍生（屬性、基本功、標籤照它，時間改成 msg.minutes，不帶資料的參考範圍）；資料沒有 npc_chat 時三種都不存在。
// 入口：messageOptions（給關係頁的「傳訊」選單：每一項能不能做、原因、DC、成功率）、messageInput（組出要交給 Game.act 的輸入）。

import type { ActionInput, ActionKindDef, ActionKindEntry, Change, Effect, FallbackCtx, GameState, HintCtx, Kernel } from '../../core'
import { dcFor, fallbackReward, toMinutes } from '../../core'
import type { Degree, DcMod, NpcActionInput } from './interact'
import { MSG_PREFIX, difficulty, interactRules, revealFacts, successChance, tableEffects } from './interact'
import { AFFINITY, MEET_STATE, OWNER, absent, doneToday, knows, npcOf, whereNow } from './model'
import type { Npc } from './model'
import { TOPIC_KIND, topicsOf } from './topics'

export const MSG_CHAT = `${MSG_PREFIX}chat`
export const MSG_NEWS = `${MSG_PREFIX}news`
export const MSG_MEET = `${MSG_PREFIX}meet`
export const MSG_KINDS = [MSG_CHAT, MSG_NEWS, MSG_MEET] as const
export type MsgKind = (typeof MSG_KINDS)[number]
const isMsg = (id: unknown): id is MsgKind => (MSG_KINDS as readonly unknown[]).includes(id)

/** 每一種傳訊在今天的記錄裡叫什麼（npcs.did 的 what）。 */
const DID: Record<MsgKind, string> = { [MSG_CHAT]: 'msg_chat', [MSG_NEWS]: 'msg_news', [MSG_MEET]: 'msg_meet' }
const NAME: Record<MsgKind, string> = { [MSG_CHAT]: '傳訊聊天', [MSG_NEWS]: '問近況', [MSG_MEET]: '約見面' }

/** 傳訊的話題裡「要當面」的原因句。 */
export const FACE_ONLY = '這要當面說。'

/** 傳訊的輸入：行動輸入加上約見面的地點（街區 id）。 */
export interface MsgActionInput extends NpcActionInput {
  where?: string
}

type Cx = Pick<Kernel, 'content' | 'timeRules' | 'meters' | 'stats' | 'actions' | 'effects' | 'conditions' | 'hooks'>

/** 傳訊用哪一筆資料衍生：資料裡 owner 是 npcs 的 npc_chat（沒有就沒有傳訊）。 */
const chatEntry = (k: Pick<Kernel, 'content'>): ActionKindEntry | undefined => {
  const e = k.content.get<ActionKindEntry>('action_kind', 'npc_chat')
  return e && e.owner === OWNER ? e : undefined
}

/** 約見面的地點：輸入的 where，沒寫是主角現在的街區。 */
const placeOf = (state: Pick<GameState, 'location'>, input: MsgActionInput | null): string | undefined => (typeof input?.where === 'string' && input.where ? input.where : state.location.block)

/**
 * 現在能不能對這個人傳這種訊：回傳擋住的原因（給玩家看的完整句子），可以就是 null。
 * 要認識他（有關係條目）、他沒有失聯（被捕、躲風頭、在忙、外出）、今天沒傳過這一種；約見面還要有地點、他不是已經在那裡。input 是 null 是列選單用的（還沒選地點）。
 */
export function messageBlock(k: Cx, state: GameState, kind: MsgKind, npcId: string | undefined, input: MsgActionInput | null): string | null {
  if (npcId === undefined || npcId === '') return '要先指定對象。'
  const n = npcOf(k, state, npcId)
  if (!n || npcId === state.pc) return '查不到這個人。'
  if (!knows(state, npcId)) return `你還不認識${n.name}，沒辦法傳訊。`
  if (!state.party.includes(npcId) && absent(state, npcId)) return `${n.name}現在聯絡不上。`
  if (doneToday(state, npcId).includes(DID[kind])) {
    return kind === MSG_CHAT ? `你今天已經傳訊給${n.name}了。` : kind === MSG_NEWS ? `你今天已經問過${n.name}的近況了。` : `你今天已經和${n.name}約過了。`
  }
  if (kind === MSG_MEET) {
    const place = placeOf(state, input)
    if (place === undefined) return '要先指定在哪一塊街區見面。'
    if (!k.content.hasKind('block') || !k.content.has('block', place)) return '你不知道那個地方。'
    if (whereNow(k, state, npcId)?.block === place) return `${n.name}現在就在那裡。`
  }
  return null
}

/** 傳訊聊天的親密度變動打折：只動親密度那幾筆，無條件捨去到整數，變成 0 的拿掉。 */
function scaled(k: Pick<Kernel, 'content'>, list: Effect[]): Effect[] {
  const pct = interactRules(k).msg.chat_pct
  return list.flatMap((e) => {
    if (e.kind !== AFFINITY || typeof e.amount !== 'number') return [e]
    const amount = Math.sign(e.amount) * Math.floor((Math.abs(e.amount) * pct) / 100)
    return amount === 0 ? [] : [{ ...e, amount }]
  })
}

/** 這一種傳訊這一次的結果（照規則；AI 開著時是給 AI 的參考範圍，也是退路）。 */
export function messageEffects(k: Cx, state: GameState, kind: MsgKind, n: Npc, input: MsgActionInput, degree: Degree): Effect[] {
  const ok = degree === 'critical' || degree === 'success'
  switch (kind) {
    case MSG_CHAT: return scaled(k, tableEffects(k, state, 'npc_chat', n, input, degree))
    case MSG_NEWS: {
      if (!ok) return []
      const [one, two] = interactRules(k).read.reveal
      return revealFacts(state, n, 'recent', degree === 'critical' ? two : one).map((fact): Effect => ({ kind: 'npc_known', npc: n.id, fact }))
    }
    case MSG_MEET: return []
  }
}

function buildMsgDef(k: Kernel, base: ActionKindEntry, kind: MsgKind): ActionKindDef {
  const rules = interactRules(k)
  const entry: ActionKindEntry = { ...base, id: kind, name: NAME[kind], minutes: rules.msg.minutes, max_minutes: rules.msg.max_minutes }
  delete (entry as { hint?: unknown }).hint
  delete (entry as { hint_by_grade?: unknown }).hint_by_grade
  const def: ActionKindDef = {
    id: kind, owner: OWNER, name: NAME[kind], attr: entry.attr, dc: entry.dc, minutes: entry.minutes, maxMinutes: entry.max_minutes, reportKind: 'social',
    ...(entry.skill ? { skill: entry.skill } : {}), ...(entry.tags ? { tags: [...entry.tags] } : {}), ...(entry.chain ? { chain: entry.chain } : {}),
  }
  const npcOfInput = (state: GameState, input: ActionInput): Npc | undefined => (typeof input.target === 'string' ? npcOf(k, state, input.target) : undefined)
  def.block = (state, input) => messageBlock(k, state, kind, input.target, input as MsgActionInput)
  def.dc = (state, input) => {
    const n = npcOfInput(state, input)
    return n ? difficulty(k, state, 'npc_chat', n, base).dc : 12
  }
  def.hint = (ctx: HintCtx) => {
    const n = npcOfInput(ctx.state, ctx.input)
    return n ? messageEffects(k, ctx.state, kind, n, ctx.input as MsgActionInput, ctx.degree) : []
  }
  def.fallback = (ctx: FallbackCtx) => {
    const n = npcOfInput(ctx.state, ctx.input)
    return n ? [...messageEffects(k, ctx.state, kind, n, ctx.input as MsgActionInput, ctx.degree), ...fallbackReward([])] : []
  }
  return def
}

/** ready：資料有 npc_chat 時註冊三種傳訊（沒有就都不存在）。 */
export function registerMessages(k: Kernel): void {
  const base = chatEntry(k)
  if (!base) return
  for (const kind of MSG_KINDS) k.actions.register(buildMsgDef(k, base, kind))
}

/** 傳訊選單的一項（關係頁每個人的「傳訊」入口）。kind 是 npcs.msg.* 的行動種類，或 npc_topic（話題；topic 帶 { id, act }，選了之後由回答的功能處理）。 */
export interface MessageView {
  kind: MsgKind | typeof TOPIC_KIND
  name: string
  ok: boolean
  /** 做不了的原因（給玩家看的完整句子）；做得了是 null */
  reason: string | null
  /** 這一次的 DC（含存檔的難度偏移）；話題是 null */
  dc: number | null
  mods: DcMod[]
  /** 成功（含大成功）的機率，0～1；話題是 null */
  chance: number | null
  attr: string
  skill: string | null
  /** 還要玩家選的：約見面的地點（街區；不選就是主角現在的街區） */
  needs: 'place' | null
  /** 做得了、但有一件事要先知道（傳訊聊天：今天已經當面聊過了，不會再加親密度） */
  note: string | null
  topic?: { id: string; act: string }
}

/** 這一刻對這個人，每一種傳訊能不能做、原因、DC 與成功率；話題接在後面（要當面的灰掉，原因句「這要當面說。」）。查不到這個人是空的。 */
export function messageOptions(k: Kernel, state: GameState, npc: string): MessageView[] {
  const n = npcOf(k, state, npc)
  if (!n || npc === state.pc) return []
  const out: MessageView[] = []
  const base = chatEntry(k)
  for (const kind of MSG_KINDS) {
    const def = k.actions.get(kind)
    if (!def || !base) continue
    const reason = messageBlock(k, state, kind, npc, null)
    const d = difficulty(k, state, 'npc_chat', n, base)
    const offset = dcFor(0, state.rules)
    const dc = d.dc + offset
    out.push({
      kind, name: def.name, ok: reason === null, reason, dc, mods: offset !== 0 ? [...d.mods, { label: '難度設定', value: offset }] : d.mods,
      chance: successChance(k, state, def, { kind, target: npc }, dc), attr: def.attr, skill: def.skill ?? null, needs: kind === MSG_MEET ? 'place' : null,
      note: kind === MSG_CHAT && reason === null && doneToday(state, npc).includes('chat') ? '今天已經當面聊過了，不會再加親密度。' : null,
    })
  }
  if (!knows(state, npc)) return out
  const acts = interactRules(k).msg.topic_acts
  for (const t of topicsOf(k, state, npc)) {
    const faceOnly = !acts.includes(t.act)
    out.push({
      kind: TOPIC_KIND, name: t.label, ok: !faceOnly && t.block === undefined, reason: faceOnly ? FACE_ONLY : (t.block ?? null),
      dc: null, mods: [], chance: null, attr: '', skill: null, needs: null, note: null, topic: { id: t.id, act: t.act },
    })
  }
  return out
}

/** 組出要交給 Game.act 的傳訊輸入。資料沒有這一種（沒有 npc_chat）或查不到對象丟錯（呼叫的人的錯）。 */
export function messageInput(k: Kernel, state: GameState, kind: MsgKind, npc: string, extra: { where?: string; text?: string } = {}): MsgActionInput {
  const def = k.actions.get(kind)
  if (!isMsg(kind) || !def || def.owner !== OWNER) throw new Error(`資料裡沒有 ${kind} 這種傳訊。`)
  const n = npcOf(k, state, npc)
  if (!n) throw new Error(`查不到 ${npc} 這個人。`)
  const verb: Record<MsgKind, string> = { [MSG_CHAT]: `傳訊給${n.name}閒聊`, [MSG_NEWS]: `傳訊問${n.name}最近怎麼樣`, [MSG_MEET]: `傳訊約${n.name}見面` }
  return { kind, target: npc, text: extra.text ?? verb[kind], ...(kind === MSG_MEET && extra.where !== undefined ? { where: extra.where } : {}) }
}

/** 照這一份報告的傳訊要加的變更：今天的記錄（傳訊聊天也算當天的聊天），約見面成功要記「約見面:<街區>」。 */
export function installMessages(k: Kernel): void {
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const kind = draft.action
    const args = draft.args as MsgActionInput | undefined
    if (!isMsg(kind) || !args || typeof args.target !== 'string') return
    const n = npcOf(k, state, args.target)
    if (!n) return
    const ok = draft.outcome.result === 'critical' || draft.outcome.result === 'success'
    const day = state.time.day
    const out: Change[] = [{ op: 'npcs.did', npc: n.id, what: DID[kind], day }]
    if (kind === MSG_CHAT && ok) out.push({ op: 'npcs.did', npc: n.id, what: 'chat', day })
    if (kind === MSG_MEET && ok) {
      const place = placeOf(state, args)
      if (place !== undefined && k.content.hasKind('block') && k.content.has('block', place)) {
        out.push({ op: 'npcs.life.state', npc: n.id, name: `${MEET_STATE}${place}`, until: toMinutes(state.time) + Math.round(interactRules(k).msg.meet_hours * 60) })
      }
    }
    return out
  })
}
