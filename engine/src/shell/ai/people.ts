// L7 外殼：給 AI 的人物資料裡「玩家自己寫的稱呼與外觀」（M4-followups-2 第 2 項）。
//   稱呼（NPC_SYSTEM 7.0 節）：npc 的人物狀態 call_them（你怎麼叫他）、call_me（他怎麼叫你），最多 12 字；正文與對話都照用。
//   化身描述（CYBERSPACE 4 節）：化身 avatar.text，最多 200 字；內海的正文照它寫，現實不帶。
// 玩家寫的文字原樣交給 AI：這一端不篩選、不改寫、不提示，不合規的由服務商擋（使用者 2026-11-25）。這裡只負責「讀出來、放進輸入」，不改任何東西。
// 兩個功能沒裝（沒有 npcs 或 deck）時讀不到東西，照樣回空的。
//
// 人物的描述（M6 收尾；dev/work/M6-fix-core.md 甲一第 12 項；AI_TASKS 第 2 節的「在場的人」）：profileFor 讀一個人的描述：
//   NPC：三段描述（features/npcs 的 npcDescOf；固定 NPC 才有）與關係標籤（npcView 的 rel 名字）；
//   主角與夥伴：外觀（features/creation 的 adultLookText：身體加私處）。私處只在請求走成人路由、而且內容篩選沒有關掉「身體的私密描寫」時給，
//   其餘用不含私處的 bodyText。外觀的來源：角色的 actor.ext.profile.look（建角寫的），沒有就看 npcs 的那一筆 look（名冊上的夥伴）。
// 長度照下面的上限截（AI_TASKS 沒有寫這幾欄的上限：暫定，見 dev/adr/0022 甲一的實作補記）。
// 描述與數字分開（M7-context-core；AI_TASKS 2.8 節）：寫正文 <report> 的 people（peopleFor）只留 id、名字與關係標籤；外觀與描述搬到場景層
// （主角與夥伴的外觀是外殼內建的 pc 描述，shell/ai/promptData.ts 的 registerBuiltinDescribers；NPC 的描述欄位由 npcs 登記，M7-context-features）。
//
// 身邊的人（M6-people-core；dev/adr/0023 P10；NPC_SYSTEM 5.3、PROMPTS 寫正文的 <bystanders>）：核心的 bystandersOf（視野內、依距離、最多 4 位），
// 名字與身分照下面的上限截；寫正文的輸入非空才帶 bystanders 這個鍵（bystandersFor）。
//
// 主角出身的中間人（0e5；dev/adr/0105）：originFixerName 給主角摘要（注入配方的 actor）的「出身的中間人：名字」那一行。
//
// 主角與夥伴現在的穿著（0ei；dev/adr/0108）：wearFor 給外殼內建的 pc 描述的 wear 欄（「現在穿著：名字（格位）、……」）。來源是核心的 seenWear
// （掛點 image.subject 的 gear.* 事實；別人看不到的不算：被外套蓋住、穿在裡面的內衣褲等，EQUIPMENT 第 5 節；和成人場景的開場交代 features/scene/intro.ts 同一份規則），最多 PERSON_WEAR_MAX 字（整件整件地截）；
// 主角在網內時不帶（網內看到的是化身；開場交代也只在現實那一層帶穿著）；什麼都沒穿或沒有人回答時沒有這一欄。

import type { ActorId, GameState, Kernel } from '../../core'
import { BYSTANDERS_MAX, CONTENT_TAG_INTIMATE_BODY, bystandersOf, contentAllowed, gridHere, gridPeople, isRecord, liveConditions, seenWear } from '../../core'
import { CONDITION_HABIT_ROW, conditionEntries, conditionName } from '../../features/condition'
import type { LookGender } from '../../features/creation'
import { SUBJECT_SEX, adultLookText, bodyText, lookGenderOf } from '../../features/creation'
import { avatarOf } from '../../features/deck'
import { PRONOUN_OF_GENDER } from '../../features/director'
import { bareOf, gearFeature, gearOf, heldOf } from '../../features/gear'
import { bridgeless, callNamesOf, mentionedIn, npcDescOf, npcOf, npcSame, npcView } from '../../features/npcs'
import { battlePlaceOf, readRun } from '../../features/commission'
import { STATE_NAME, frameOf, isMech, mechStateOf, mechsOf } from '../../features/mech'
import { questHere } from '../../features/quest'
import { readRun as readNetrun } from '../../features/netrun'
import { NET_ACTIVITIES } from '../../features/scene'
import { nameSaid, withoutPlain } from '../../features/social'
import { netFrameOf } from './net'
import { SLOT_NAME } from './vars'
import { segmentOf } from '../../core/util/time'

/** 稱呼：寫了才有這一欄。call_them 是主角怎麼叫他，call_me 是他怎麼叫主角（只有 NPC 有）。 */
export interface CallNames {
  call_them?: string
  call_me?: string
}

/** 這個人現在的稱呼（沒填的不出現）。 */
export const callsFor = (state: GameState, id: ActorId): CallNames => (state.ext ? callNamesOf(state, id) : {})

/** 化身的外觀描述（沒寫是 undefined）。 */
export function avatarTextFor(state: GameState, id: ActorId): string | undefined {
  const t = state.actors[id] ? avatarOf(state, id).text : undefined
  return t && t.length > 0 ? t : undefined
}

/** 主角現在在內海嗎（進行中的活動是潛入、竄網或面對面的內海戰）：化身的描述只在這時候進輸入。 */
export const inNetNow = (k: Pick<Kernel, 'activity'>, state: GameState): boolean => k.activity.active(state).some((a) => (NET_ACTIVITIES as readonly string[]).includes(a.kind))

/** 隊上進不了內海的人：沒有橋的；team 是這一趟限定進去的人（委託的內海面：有橋、有甲板的），有給時不在裡面的也算。 */
export const staysOut = (state: GameState, team?: unknown): ActorId[] =>
  state.party.filter((id) => id !== state.pc && (bridgeless(state, id) || (Array.isArray(team) && !team.includes(id))))
/** 主角在內海時，沒跟進來的隊友：進不了內海的人，人在艙外。主角不在內海時是空的。 */
export const leftOutside = (k: Pick<Kernel, 'activity'>, state: GameState): ActorId[] =>
  (Array.isArray(state?.party) && inNetNow(k, state) ? staysOut(state, readNetrun(state)?.setup?.party) : [])
/** 留在內海外面的原因。 */
export const outsideWhy = (state: GameState, id: ActorId): string => (bridgeless(state, id) ? '沒有橋' : '沒有甲板')

/** 人在委託的現實副本裡（這一段剛做完、下一段還沒開始也算）：state.location 還是進副本前的店，那裡的貨架與街區都不在手邊。 */
export function inMeatRun(k: Kernel, state: GameState): boolean {
  try {
    return battlePlaceOf(k, state) !== undefined
  } catch {
    return false
  }
}

/**
 * 人在委託的現實副本裡，但這一段的地圖沒有開著（選好面還沒進去、剛做完還沒出發去下一段）：格子上的位置還是副本外的街區，那裡的人不在身邊（r55 0020、0021）。
 */
export function offGridInRun(k: Kernel, state: GameState): boolean {
  if (!inMeatRun(k, state)) return false
  const run = readRun(state)
  return !(run?.step === 'play' && run.map !== undefined && state.maps.at?.map === run.map)
}

/** 開著的任務點約在這裡的人（v0.1.7 決定 13）：不看作息、不看格子，請求裡一律當成在場。沒有開著的任務點是空的。 */
export const arrangedHere = (k: Kernel, state: GameState): ActorId[] => (k.features.includes('quest') ? questHere(k, state).filter((id) => id !== state.pc) : [])

/** 對象不在身邊時，請求寫明是哪一種（v0.1.7；<cast> 與 here 同一句）。 */
export const MSG_NOTE = '用傳訊談，人不在身邊'
export const CALLED_NOTE = '約在這裡'

/** 約在這裡、但不在格子上的人（arranged 是約的人；隊友不算）：<cast> 與「身邊」都標 CALLED_NOTE。 */
export function calledOnly(k: Kernel, state: GameState, arranged: readonly ActorId[]): ActorId[] {
  if (arranged.length === 0) return []
  const on = new Set(gridPeople(k, state).map((p) => p.id))
  return [...new Set(arranged)].filter((id) => id !== state.pc && !state.party?.includes(id) && !on.has(id))
}

/**
 * 話裡提到、人就在這裡的認識的人（exclude 是已經算進來的人；照話裡提到的順序）：問的是他時，他就是在場的人。
 * 隊友跟著主角，提到就算在場（留在艙外的不算）；開著的任務點約在這裡的人（arrangedHere）也算；其餘不在隊上的人要看得到（不因為提到名字就變成在場）。
 */
export function saidHere(k: Kernel, state: GameState, text: string | undefined, exclude: ReadonlyArray<string | undefined> = []): ActorId[] {
  if (!text || !state?.location || !k.features.includes('npcs')) return []
  const called = arrangedHere(k, state)
  const mate = (id: ActorId): boolean => state.party.includes(id) || called.includes(id)
  const outside = leftOutside(k, state)
  const ids = mentionedIn(k, state, text).filter((id) => !exclude.includes(id) && !outside.includes(id) && (mate(id) ? state.actors[id] !== undefined : state.actors[id]?.role === 'npc'))
  if (ids.every(mate)) return ids
  if (offGridInRun(k, state)) return ids.filter(mate)
  if (gridHere(k, state) === null) return ids.filter((id) => mate(id) || npcSame(k, state, id))
  const seen = new Set(gridPeople(k, state).filter((p) => p.seen).map((p) => p.id))
  return ids.filter((id) => mate(id) || seen.has(id))
}

/** 不在狀態表（condition_def）上的狀況的名字：只列看得出來、會影響怎麼寫這個人的。 */
const STATUS_NAME: Readonly<Record<string, string>> = {
  injured: '受傷', arrested: '被抓', net_burn: '網內倒下的燒傷', recovering: '手術後休養中', wound_recovering: '手術後休養中',
  wound_limb: '肢體重創', wound_head: '頭部重創', wound_torso: '軀幹重創',
}
const STATUS_MAX = 4

/**
 * 一個人現在的狀況（待修 fix-long 12）：重傷（生命低於一半）、受傷、休養、身上的暫時狀態、主角在內海時人在艙外。沒有就是空的。
 * outside 是這一份請求裡留在內海外面的隊友（PromptDataQuery.outside）；沒給就照狀態算。
 */
export function statusOf(k: Kernel, state: GameState, id: ActorId, outside?: readonly ActorId[]): string[] {
  try {
    return readStatus(k, state, id, outside)
  } catch {
    return [] // 預覽的範例狀態缺欄位
  }
}
function readStatus(k: Kernel, state: GameState, id: ActorId, outside?: readonly ActorId[]): string[] {
  const a = state?.actors?.[id]
  if (!a) return []
  const out: string[] = []
  if ((outside ?? leftOutside(k, state)).includes(id)) out.push(`${outsideWhy(state, id)}，人在內海外面`)
  if (typeof a.hp === 'number' && k.stats.hasStat('max_hp') && a.hp * 2 < k.stats.stat(state, id, 'max_hp')) out.push('重傷')
  if (state.time) {
    for (const c of liveConditions(state, id, state.time)) if (STATUS_NAME[c.id]) out.push(STATUS_NAME[c.id]!)
    if (k.content.hasKind('condition_def')) for (const e of conditionEntries(k, state, id)) if (e.row.id !== CONDITION_HABIT_ROW) out.push(conditionName(k, e))
  }
  return [...new Set(out)].slice(0, STATUS_MAX)
}

/** { id, name } 加上稱呼：給 AI 的「出場的人」。 */
export const personFor = (state: GameState, id: ActorId): { id: ActorId; name: string } & CallNames => ({ id, name: state.actors[id]?.name ?? id, ...callsFor(state, id) })

// ---- 人物的描述（M6 收尾）----

/** 給 AI 的外觀一段最多幾個字（暫定）。主角與夥伴有現在的穿著時，外觀與穿著兩行（含欄名）合起來在這個數以內（外觀讓出位子，見 profileFor）。 */
export const PERSON_LOOK_MAX = 600
/** 給 AI 的現在穿著一段最多幾個字（暫定；0ei）：整件整件地放，放不下的那一件與之後的不放。 */
export const PERSON_WEAR_MAX = 200
/** 有自己的裝備紀錄的人（ext.gear：進名冊給的衣物、玩家穿脫過）：穿著是真的，看得到的穿著照它寫（0gz①）。 */
export const hasGearRecord = (a: { ext: Record<string, unknown> }): boolean => isRecord(a.ext.gear)
/** 外觀與現在穿著兩欄在場景層的欄名（外殼內建的 pc 描述，promptData.ts；profileFor 算外觀讓出的位子用同一個名字）。 */
export const PC_LOOK_FIELD = '外觀'
export const PC_WEAR_FIELD = '現在穿著'
/** 隨身武器在場景層的欄名（外殼內建的 pc 描述；0hm）。 */
export const PC_HOLD_FIELD = '隨身武器'
/** 給 AI 的隨身武器一段最多幾個字（0hm；一個人最多三格，放得下）。 */
export const PERSON_HOLD_MAX = 100
/** 一把武器都沒帶時的字（0hm；戰鬥裡是空手）。 */
export const HOLD_NONE = '沒有帶武器，空手'
/** 全裸時「現在穿著」的字（0fz）。 */
export const WEAR_NAKED = '全裸，身上沒有穿任何衣物'
/** 穿了一些時，看得到的地方沒穿的那一段的開頭（0fz）：「沒穿上衣、下裝、鞋」。 */
export const WEAR_BARE_HEAD = '沒穿'
/** 穿著外套時，外套現在的樣子（0ge）：「現在穿著」後面接一段，AI 不用自己猜是敞開還是拉好。 */
export const WEAR_COAT_OPEN = '外套敞開，沒有拉上或扣上'
export const WEAR_COAT_CLOSED = '外套已經扣上'
const GEAR_FEATURE = gearFeature.id
/** NPC 的描述每一段最多幾個字（暫定；和 npcs 的 DESC_TEXT_MAX 同一個數）。 */
export const PERSON_DESC_MAX = 600
/** 關係標籤的名字最多幾個字（暫定）。 */
export const PERSON_REL_MAX = 20

/** 一個人給 AI 的描述：有內容的欄才出現。 */
export interface PersonProfile {
  /** 主角與夥伴的外觀（身體；成人路由而且篩選開著時加私處） */
  look?: string
  /** 主角與夥伴現在看得到的穿著（0ei；wearFor）：「名字（格位）」用「、」接 */
  wear?: string
  /** 主角與夥伴身上帶的武器（0hm；holdFor）：「名字（攜帶格）」用「、」接，一把都沒有是 HOLD_NONE */
  hold?: string
  /** 固定 NPC 的三段描述（外觀、穿著、性格；空的那一段不出現） */
  desc?: { appearance?: string; outfit?: string; personality?: string }
  /** 主角和他的關係標籤（名字） */
  rel?: string
}

const clip = (s: string, max: number): string => {
  const chars = Array.from(s.trim())
  return chars.length > max ? chars.slice(0, max).join('') : chars.join('')
}

/** 這個人的外觀詞條（建角寫的 profile.look；沒有就看 npcs 的那一筆）。 */
function lookOf(k: Kernel, state: GameState, id: ActorId): unknown {
  const a = state.actors[id]
  const prof = a && isRecord(a.ext.profile) ? a.ext.profile : undefined
  if (prof && isRecord(prof.look)) return prof.look
  return k.features.includes('npcs') ? npcOf(k, state, id)?.look : undefined
}

/**
 * 主角或夥伴現在看得到的穿著給 AI 的一段（0ei；dev/adr/0108）：核心的 seenWear（掛點 image.subject 的 gear.* 事實，別人看不到的不算：被外套蓋住、穿在裡面的內衣褲等），
 * 一件一個「名字（格位）」（沒有格位只寫名字），用「、」接；照回答的順序（穿著格的順序，再接飾品格），整件整件地放到 PERSON_WEAR_MAX 字為止
 * （第一件就超過時截在上限）。adult：這一份請求走成人路由（標 adult 的事實照「身體的私密描寫」的開關；裝備的事實現在都不標，內衣、內褲兩個路由都算）。
 * 主角在網內（掛點 ai.net 回了地點）時是空字串：網內看到的是化身。
 * 沒穿的也是事實（0fz；dev/work/0fz-naked-prose.md）：只列穿著的話，全裸時整行是空的，AI 沒有東西可以照、就自己補衣服。裝備功能（bareOf）回答時，
 * 全裸寫「全裸，身上沒有穿任何衣物」（只戴飾品時接在飾品後面、用「；」隔開）；穿了一些時，在穿著後面接「；沒穿上衣、下裝、鞋」（看得到的地方少了哪幾樣）；
 * 穿齊了沒有這一段。這一段的字數先留下，穿著的件數放在剩下的字裡。
 * 只有「知道這個人有沒有穿」才寫沒穿：主角一律算；夥伴要有自己的裝備紀錄（ext.gear；進名冊給的 kit 或玩家穿脫過）。
 * 沒裝裝備功能、夥伴沒有裝備紀錄時，沒有人回答就是空字串（沒有資料不等於沒穿）。
 * 穿著外套時（0ge）穿著後面接外套現在的樣子：敞開寫「外套敞開，沒有拉上或扣上」、扣上寫「外套已經扣上」（裝備紀錄的 coat；夾克敞開，正文卻寫「拉鍊拉好」）。純讀。
 */
export function wearFor(k: Kernel, state: GameState, id: ActorId, o: { adult?: boolean } = {}): string {
  if (!Object.hasOwn(state.actors, id)) return ''
  const actor = state.actors[id]!
  if (netFrameOf(k, state).places.length > 0) return ''
  const pieces = seenWear(k, state, { kind: id === state.pc ? 'player' : 'npc', id }, { adult: !!o.adult }).map((w) => (w.slot ? `${w.name}（${w.slot}）` : w.name))
  const known = k.features.includes(GEAR_FEATURE) && (id === state.pc || isRecord(actor.ext.gear))
  const view = known ? bareOf(k, state, id) : undefined
  const bare = !view ? '' : view.naked ? WEAR_NAKED : view.bare.length > 0 ? `${WEAR_BARE_HEAD}${view.bare.join('、')}` : ''
  // 外套穿著時它現在的樣子（0ge）：只在知道有裝備紀錄、而且外套那一格真的有東西時
  const gear = known ? gearOf(state, id) : undefined
  const coat = gear?.worn.outer ? (gear.coat === 'closed' ? WEAR_COAT_CLOSED : WEAR_COAT_OPEN) : ''
  const note = [coat, bare].filter((x) => x !== '').join('；')
  const room = PERSON_WEAR_MAX - (note ? Array.from(note).length + 1 : 0)
  let out = ''
  for (const p of pieces) {
    const next = out === '' ? p : `${out}、${p}`
    if (Array.from(next).length > room) {
      if (out === '' && !note) out = clip(p, PERSON_WEAR_MAX)
      break
    }
    out = next
  }
  return out && note ? `${out}；${note}` : out || note
}

/** 這個人背著摺起來的機甲（「背上背著摺起來的野馬 III，損毀」；完好的不寫狀態）。沒背、這一場正開著它是空字串。 */
function backMech(k: Kernel, state: GameState, id: ActorId): string {
  if (!k.features.includes('mech') || Object.values(state.battle?.units ?? {}).some((u) => u.actor === id && isMech(u))) return ''
  const m = mechsOf(state).find((x) => x.pilot === id && x.core !== undefined && x.where === 'carried')
  if (!m) return ''
  const how = mechStateOf(k, state, m)
  return `背上背著摺起來的${frameOf(k, m.frame)?.name ?? m.frame}${how === 'intact' ? '' : `，${STATE_NAME[how]}`}`
}

/**
 * 主角、夥伴身上帶的武器給 AI 的一段（待修 0hm；0fw K21、0gc P10：主角空手，正文寫「槍還在掌心裡」「槍還在腰側」；雷沒有盾，正文寫「雷把盾往前壓」）：
 * 攜帶格（主武器、副武器、近戰）裡的武器，一把一個「名字（攜帶格）」，用「、」接，最多 PERSON_HOLD_MAX 字（整把整把地放）；一把都沒有寫 HOLD_NONE
 * （戰鬥裡沒帶武器的人就是空手，核心的 unarmed；沒有裝備紀錄的夥伴也一樣，戰鬥照這個算）。主角在網內時是空字串（網內拿的是構裝，不是這些武器）。
 * 沒裝裝備功能（讀不到攜帶格）是空字串（沒有資料不等於空手）。背著摺起來的機甲時後面接一句（backMech；v0.1.7 F14）。純讀。
 */
export function holdFor(k: Kernel, state: GameState, id: ActorId): string {
  if (!Object.hasOwn(state.actors, id) || !k.features.includes(GEAR_FEATURE)) return ''
  if (netFrameOf(k, state).places.length > 0) return ''
  const list = heldOf(k, state, id).map((w) => `${w.name}（${w.slotName}）`)
  const back = backMech(k, state, id)
  const tail = back === '' ? '' : `；${back}`
  if (list.length === 0) return `${HOLD_NONE}${tail}`
  const max = PERSON_HOLD_MAX - Array.from(tail).length
  let out = ''
  for (const p of list) {
    const next = out === '' ? p : `${out}、${p}`
    if (Array.from(next).length > max) {
      if (out === '') out = clip(p, max)
      break
    }
    out = next
  }
  return `${out}${tail}`
}

/** 場景層一欄一行「欄名：內容」的字數（scene.ts 的 lineOf 與 clipLines 照這樣算）。 */
const lineChars = (field: string, text: string): number => Array.from(`${field}：${text}`).length

/**
 * 一個人給 AI 的描述（PersonProfile）。adult：這一份請求走成人路由（私處只在這時、而且篩選開著時給）。
 * 主角與夥伴有現在的穿著（wearFor）時，外觀讓出位子：「外觀：…」與「現在穿著：…」兩行（含換行）合起來在 PERSON_LOOK_MAX 字以內，
 * 寫正文一個人的上限（narrate 的 each 600）放得下兩行，穿著那一行不會被場景層整行拿掉（0ei）。
 * 純讀：不改狀態；功能沒裝（npcs、裝備）時那幾欄沒有。
 */
export function profileFor(k: Kernel, state: GameState, id: ActorId, o: { adult?: boolean } = {}): PersonProfile {
  const a = state.actors[id]
  if (!a) return {}
  const out: PersonProfile = {}
  // 現在穿著：主角、夥伴，以及有自己的裝備紀錄的名冊成員（0gz①；名冊成員的 role 是 npc，進名冊給的 kit 與玩家穿脫都寫 ext.gear）
  if (a.role === 'pc' || a.role === 'companion' || hasGearRecord(a)) {
    const wear = wearFor(k, state, id, o)
    if (wear) out.wear = wear
  }
  // 身上帶的武器（0hm）：和穿著同一批人；一把都沒有也是事實（HOLD_NONE）
  if (a.role === 'pc' || a.role === 'companion' || hasGearRecord(a)) {
    const hold = holdFor(k, state, id)
    if (hold) out.hold = hold
  }
  if (a.role === 'pc' || a.role === 'companion') {
    const wear = out.wear ?? ''
    const hold = out.hold ?? ''
    const look = lookOf(k, state, id)
    const intimate = !!o.adult && contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY)
    const text = look === undefined ? '' : intimate ? adultLookText(look, a.gender) : bodyText(look)
    // 有穿著、有武器：外觀最多 PERSON_LOOK_MAX −「現在穿著：…」一行 −「隨身武器：…」一行 − 換行 −「外觀：」（各行合起來不超過 PERSON_LOOK_MAX）
    const others = (wear ? lineChars(PC_WEAR_FIELD, wear) + 1 : 0) + (hold ? lineChars(PC_HOLD_FIELD, hold) + 1 : 0)
    const room = PERSON_LOOK_MAX - others - (others > 0 ? lineChars(PC_LOOK_FIELD, '') : 0)
    if (text.trim()) out.look = clip(text, Math.max(0, room))
    if (out.look === '') delete out.look
  }
  if (a.role !== 'pc' && k.features.includes('npcs')) {
    const d = npcDescOf(k, state, id)
    if (d) {
      const desc: NonNullable<PersonProfile['desc']> = {}
      for (const f of ['appearance', 'outfit', 'personality'] as const) if (d[f]?.trim()) desc[f] = clip(d[f], PERSON_DESC_MAX)
      if (Object.keys(desc).length > 0) out.desc = desc
    }
    const view = npcView(k, state, id)
    // 生成的人沒有三段描述：外貌句子（身體）與這一週的穿著補進去（UI-NPC-LOOK-1；NPC-GEN-1 的 npcView.look）
    if (!out.desc && view?.look) {
      const desc: NonNullable<PersonProfile['desc']> = {}
      if (view.look.body.trim()) desc.appearance = clip(view.look.body, PERSON_DESC_MAX)
      if (view.look.outfit.trim()) desc.outfit = clip(view.look.outfit, PERSON_DESC_MAX)
      if (Object.keys(desc).length > 0) out.desc = desc
    }
    const rel = view?.rel?.name
    if (rel?.trim()) out.rel = clip(rel, PERSON_REL_MAX)
  }
  return out
}

/** 寫正文 <report> 的一個人：id、名字、關係標籤（有才有）。 */
export interface PersonRef {
  id: ActorId
  name: string
  rel?: string
}

/**
 * 寫正文的「在場的人」（report.people；AI_TASKS 2.8 節，M7-context-core）：照順序的幾個人，每人 { id, name, rel? }（關係標籤的名字，有才有）；
 * 外觀與描述不在這裡（在場景層）。重複的 id 只列一次；寫正文的 build 照它填場景層的 who。純讀。
 * 不在狀態裡的人：管人的功能（npcs）查得到的固定 NPC 照它的名字與關係標籤列（0cn：任務的對象還沒變成角色，例：小麥線的小麥；dev/adr/0091），其餘略過。
 */
export function peopleFor(k: Kernel, state: GameState, ids: readonly ActorId[], _o: { adult?: boolean } = {}): PersonRef[] {
  const out: PersonRef[] = []
  for (const id of [...new Set(ids)]) {
    const a = state.actors[id]
    if (!a) {
      const v = k.features.includes('npcs') ? npcView(k, state, id) : undefined
      if (v && v.name.trim()) out.push({ id, name: v.name, ...(v.rel?.name?.trim() ? { rel: clip(v.rel.name, PERSON_REL_MAX) } : {}) })
      continue
    }
    const rel = a.role !== 'pc' && k.features.includes('npcs') ? npcView(k, state, id)?.rel?.name : undefined
    out.push({ id, name: a.name, ...(rel?.trim() ? { rel: clip(rel, PERSON_REL_MAX) } : {}) })
  }
  return out
}

// ---- 主角出身的中間人（0e5；dev/adr/0105）----

/**
 * 主角出身的中間人的名字（0e5；dev/adr/0105）：給 AI 的主角摘要（注入配方的 actor，promptData.ts）多一行「出身的中間人：名字」，
 * 寫正文與判定才不會替只寫「中間人」的他另外取名字（測試 session N5：AI 編過「任大勇」「加藤雅人」）。
 * 他是誰：問掛點 director.role（creation 替主角答 fixer_npc：出身資料的 fixer → 中間人資料的 npc 欄），和任務的字裡的 $pc.fixer_npc 同一條路（quest/roles.ts 的 pcIds）；
 * 名字照「場上角色的名字 → NPC 資料的名字」查，和任務的字（pcNames）同一個順序，所以兩邊讀到的是同一個名字。
 * 沒有出身的中間人（出身資料沒寫、掛點沒人答）、查不到名字：undefined（那一行不寫，不寫 id）。名字原樣，不篩選、不改寫。純讀。
 */
export function originFixerName(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState): string | undefined {
  const pc = state.pc
  if (!pc || !Object.hasOwn(state.actors, pc)) return undefined
  let id: string | undefined
  for (const { result } of k.hooks.run('director.role', { state, actor: pc })) {
    if (isRecord(result) && typeof result.fixer_npc === 'string' && result.fixer_npc !== '') { id = result.fixer_npc; break }
  }
  if (id === undefined) return undefined
  const npc = k.content.hasKind('npc') ? k.content.get<{ id: string; name?: unknown }>('npc', id) : undefined
  const name = (Object.hasOwn(state.actors, id) ? state.actors[id]!.name : '') || (typeof npc?.name === 'string' ? npc.name : '')
  return name.trim() !== '' ? name : undefined
}

/**
 * 主角出身的中間人的身分一句（0gg；測試 session 0f9 重驗：車族開場白寫「是瑪拉的筆跡」，玩家不知道瑪拉是誰）：NPC 資料的 occupation（例：鏽帶的中間人）。
 * 「出身的中間人」那一行寫成「瑪拉（鏽帶的中間人）」，寫正文第一次提到他時有身分可以帶一句。沒有出身的中間人、資料沒寫 occupation 是 undefined（那一行照舊只有名字）。字原樣，不篩選、不改寫。純讀。
 */
export function originFixerRole(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState): string | undefined {
  const pc = state.pc
  if (!pc || !Object.hasOwn(state.actors, pc) || !k.content.hasKind('npc')) return undefined
  for (const { result } of k.hooks.run('director.role', { state, actor: pc })) {
    if (isRecord(result) && typeof result.fixer_npc === 'string' && result.fixer_npc !== '') {
      const role = k.content.get<{ id: string; occupation?: unknown }>('npc', result.fixer_npc)?.occupation
      return typeof role === 'string' && role.trim() !== '' ? role.trim() : undefined
    }
  }
  return undefined
}

// ---- 主角的人稱代名詞（0ge）----

/** 建角選「自訂」時 profile.pronoun 存的字：這個字不是代名詞，不當事實送。 */
export const PRONOUN_CUSTOM = '自訂'

/**
 * 玩家扮演的主角建角時選的人稱代名詞（actor.ext.profile.pronoun：她、他、祂）；沒選、選「自訂」、不是主角時是 undefined。
 * 判定的 <input> 的 actor 用（只當事實送；判定的理由與轉折提到主角一律寫「你」，0ll-C；判定請求沒有外觀，AI 只能猜他或她，0fz 重驗 A1「他拍平夾克」）。字原樣，不改寫。純讀。
 */
export function pronounOf(state: GameState, id: ActorId): string | undefined {
  const a = state.actors[id]
  const prof = a && isRecord(a.ext.profile) ? a.ext.profile : undefined
  const v = prof && typeof prof.pronoun === 'string' ? prof.pronoun.trim() : ''
  return v !== '' && v !== PRONOUN_CUSTOM ? v : undefined
}

// ---- 性別與代稱（長局 L10；Q7）----

const LOOK_GENDER_NAME: Readonly<Record<LookGender, string>> = { female: '女性', male: '男性', neutral: '中性' }

/**
 * 一個人的性別與代稱給 AI 的一段（注入資料 gender）。界線和生圖的人物資料同一條（features/creation/subject.ts）：一般路由只有外觀性別，
 * adult（成人路由）而且「身體的私密描寫」開著才寫五種性別的細節（和外觀相同時只寫一次）。
 * 代稱：主角照建角選的（選「自訂」不寫），沒選與其他人照性別的那張表。主角在網內時看到的是化身，化身有性別就照化身的。沒有性別的資料是空字串。純讀。
 */
export function genderTextFor(k: Kernel, state: GameState, id: ActorId, o: { adult?: boolean } = {}): string {
  const a = state.actors?.[id]
  const avatar = a && netFrameOf(k, state).places.length > 0 && !leftOutside(k, state).includes(id) ? avatarOf(state, id) : undefined
  const gender = avatar?.gender ?? a?.gender ?? (k.features.includes('npcs') ? npcOf(k, state, id)?.gender : undefined)
  const look = lookOf(k, state, id)
  const body = avatar?.gender !== undefined ? avatar.body : isRecord(look) && isRecord(look.body) ? look.body : undefined
  const seen = lookGenderOf(gender, body?.face_gender)
  if (gender === undefined || seen === undefined) return ''
  const outside = `外觀性別${LOOK_GENDER_NAME[seen]}`
  const sex = o.adult && contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY) ? SUBJECT_SEX[gender] : undefined
  const profile = id === state.pc && a && isRecord(a.ext.profile) ? a.ext.profile : undefined
  const pronoun = profile?.pronoun === PRONOUN_CUSTOM ? undefined : (profile && pronounOf(state, id)) ?? PRONOUN_OF_GENDER[gender]
  return `${sex === undefined ? outside : sex === LOOK_GENDER_NAME[seen] ? sex : `${sex}，${outside}`}${pronoun ? `（${pronoun}）` : ''}`
}

/**
 * 注入資料 gender 列哪些人：主角、這一次涉及的人（照給的順序）、隊伍，再來是請求的字裡提到的人（長局 L9 的雷；事件、戰敗、談案的開頭只有名字沒有 id）：
 * 認識的人照 mentionedIn，其餘的角色與固定 NPC 照全名（兩個字以上）。同一個名字已經列了、或好幾個人同名分不出是誰時，不照名字列。
 */
export function genderWho(k: Kernel, state: GameState, q: { who: readonly ActorId[]; scan?: string }): ActorId[] {
  const npcs = k.features.includes('npcs')
  // 名字就是平常說話的字詞的（「大家」）要加引號才算提到（v0.1.8 甲 11）
  const scan = q.scan === undefined ? undefined : withoutPlain(q.scan)
  const out = new Set<ActorId>([...(state.pc ? [state.pc] : []), ...q.who, ...(state.party ?? []), ...(npcs ? mentionedIn(k, state, scan) : [])])
  const named = new Map<string, ActorId[]>()
  const see = (id: ActorId, name: string | undefined): void => {
    if (name && [...name].length >= 2 && scan !== undefined && nameSaid(scan, name)) named.set(name, [...(named.get(name) ?? []), id])
  }
  for (const [id, a] of Object.entries(state.actors ?? {})) see(id, a.name)
  if (npcs) for (const n of k.content.list<{ id: string; name?: string }>('npc')) if (!state.actors?.[n.id]) see(n.id, n.name)
  for (const ids of named.values()) if (ids.length === 1 || ids.some((id) => out.has(id))) out.add(ids.find((id) => out.has(id)) ?? ids[0]!)
  return [...out]
}

/** 注入資料 gender 的每一行（genderWho 的順序）；沒有性別的不列。 */
export function genderRows(k: Kernel, state: GameState, q: { who: readonly ActorId[]; scan?: string; adult?: boolean }): string[] {
  const line = (id: ActorId, name: string | undefined): string[] => {
    const t = name ? genderTextFor(k, state, id, q) : ''
    return t !== '' ? [`${name}：${t}`] : []
  }
  return genderWho(k, state, q).flatMap((id) => line(id, id === state.pc ? '主角' : state.actors?.[id]?.name ?? (k.features.includes('npcs') ? npcOf(k, state, id)?.name : undefined)))
}

// ---- 寫正文的視角與時間（待修 0bi #28）----

/**
 * 寫正文 <report> 多的三個鍵：protagonist（玩家扮演的主角的名字）、pov（視角，預設 second：第二人稱，主角寫成「你」）、day（這個行動開始時是遊戲的第幾天）。
 * 原本報告只有 actor 與 people 裡的名字，AI 看不出哪一位是玩家、也沒人告訴它用什麼人稱，寫成「露在你單位的房間裡躺下」；
 * 也沒有天數，開局第一晚的睡覺被寫成「前幾天殘留的餘韻」（PROMPTS 6.7 節：視角預設第二人稱；{{pov}} 還沒有登記，先放在報告裡）。沒有主角時是空的。
 */
export function narrateFrame(state: Pick<GameState, 'pc' | 'actors' | 'time'> | undefined): { protagonist?: string; pov?: 'second'; day?: number } {
  // 預覽、範例輸入與測試的假環境可能沒有狀態：沒有就什麼都不加
  const name = state?.pc ? state.actors?.[state.pc]?.name : undefined
  if (!state || !name) return {}
  return { protagonist: name, pov: 'second', ...(state.time ? { day: state.time.day } : {}) }
}

/**
 * 算關係的報告多的一個鍵（待修 0hm；batch1-pleasure 問題 7：第 1 天的互動，AI 記下的共同記憶寫「第 2 天上午在蜜糖會的街口和緋聊天」）：
 * time 是這一次發生的時刻「第 1 天 11:26，上午」。算關係的請求原本沒有任何一處講現在是第幾天（配方只有人物、關係、記憶），一句話的共同記憶裡的天數是 AI 自己猜的；
 * 記憶的清單（資料 memories）自己會在每一則前面加「第 N 天：」，所以引擎給錯的不是天數，是沒給。沒有時間（預覽的範例狀態）時沒有這個鍵。
 */
export function relateFrame(state: Pick<GameState, 'time'> | undefined): { time?: string } {
  const t = state?.time
  if (!t) return {}
  const slot = SLOT_NAME[segmentOf(t)] ?? ''
  return { time: `第 ${t.day} 天 ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}${slot ? `，${slot}` : ''}` }
}

// ---- 身邊的人（M6-people-core）----

/** 給 AI 的人名最多幾個字（暫定：AI_TASKS 沒有寫；和 npc_life 的名字上限 20 同一個數）。 */
export const PERSON_NAME_MAX = 20
/** 身分（presence 的 role）最多幾個字（暫定）。 */
export const PERSON_ROLE_MAX = 20

/**
 * 寫正文的 <bystanders>（dev/adr/0023 P10）：核心 bystandersOf 的結果（看得到的、不在 exclude 裡的、依距離最多 4 位），名字與身分截在上限內。
 * exclude 是呼叫的人給的（主角、隊伍、報告裡做事的人與對象）。沒有人是空陣列；呼叫的人非空才放進輸入。人在副本裡、那一段的地圖沒開著時也是空的（offGridInRun）。
 */
export function bystandersFor(k: Kernel, state: GameState, exclude: readonly ActorId[]): Array<{ name: string; role?: string }> {
  if (offGridInRun(k, state)) return []
  return bystandersOf(k, state, exclude).map((b) => ({ name: clip(b.name, PERSON_NAME_MAX), ...(b.role ? { role: clip(b.role, PERSON_ROLE_MAX) } : {}) }))
}

/** 一模一樣的幾行併成一行，寫「×N」，照第一次出現的順序（街上的路人各抽一次樣式，會抽到同名同身分的）。 */
export function countRows(rows: readonly string[]): string[] {
  const n = new Map<string, number>()
  for (const r of rows) n.set(r, (n.get(r) ?? 0) + 1)
  return [...n].map(([r, c]) => (c > 1 ? `${r} ×${c}` : r))
}

/**
 * `here` 的「身邊」那幾行（主角以外的人）：名字（身分；性別與代稱；現在的狀況）。一模一樣的併成一行（countRows）。listed 是已經在 gender 那一段列過的人，性別不重複寫。
 * arranged 是約在這裡的人（任務點開著時的對象；決定 13）：不看作息，不在格子上也列，標「約在這裡」。msg 是正在用傳訊談的人：另有「傳訊：」一行，不列。
 * v0.1.7 B4：這一次涉及的人（who，照給的順序）排最前面、不被上限擠掉（人在這裡就列，站得遠或隔著牆也算），其餘看得到的依距離補到 BYSTANDERS_MAX 位；隊友不列（隊伍那一行已經有）。
 */
export function nearbyRows(k: Kernel, state: GameState, o: { adult?: boolean; listed?: readonly ActorId[]; who?: readonly ActorId[]; arranged?: readonly ActorId[]; msg?: ActorId } = {}): string[] {
  if (offGridInRun(k, state)) return []
  const mates = Array.isArray(state.party) ? state.party : []
  const around = gridPeople(k, state).map((p, i) => ({ p, i })).filter(({ p }) => p.id !== state.pc && p.id !== o.msg && !mates.includes(p.id))
  const called = [...new Set((o.arranged ?? []).filter((id) => id !== state.pc && id !== o.msg && !mates.includes(id)))]
  const absent = calledOnly(k, state, called)
  const first = [...new Set([...(o.who ?? []), ...called])].flatMap((id): Array<{ p: { id: ActorId; name: string; role?: string } }> => {
    const on = around.find(({ p }) => p.id === id)
    const name = on || !called.includes(id) ? undefined : peopleFor(k, state, [id])[0]?.name
    return on ? [on] : name ? [{ p: { id, name } }] : []
  })
  const rest = around.filter((x) => x.p.seen && !first.some((f) => f.p.id === x.p.id)).sort((a, b) => a.p.dist - b.p.dist || a.i - b.i)
  return countRows([...first, ...rest.slice(0, Math.max(0, BYSTANDERS_MAX - first.length))].map(({ p }) => {
    const name = clip(p.name, PERSON_NAME_MAX)
    const gender = o.listed?.includes(p.id) ? '' : genderTextFor(k, state, p.id, o)
    const notes = [...(p.role ? [clip(p.role, PERSON_ROLE_MAX)] : []), ...(gender ? [gender] : []), ...statusOf(k, state, p.id), ...(absent.includes(p.id) ? [CALLED_NOTE] : [])]
    return notes.length > 0 ? `${name}（${notes.join('；')}）` : name
  }))
}
