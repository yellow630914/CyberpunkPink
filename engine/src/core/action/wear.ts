// L5 行動核心：一個人看得到的穿著（0ei；dev/adr/0108；EQUIPMENT 第 5 節「外層蓋住內層」；PROMPTS 3.5、5.2、10.8 節）。
//
// 穿著的事實只有一個來源：管裝備的功能回答核心掛點 image.subject（features/gear/subject.ts：key 是 gear.worn.<第一格>、gear.acc.<格>，
// 值是「格位・名字」；外套扣上蓋住的那一件在值的後面加 WEAR_COVERED_MARK；別人看不到的那一件標 hidden，誰看不到照 EQUIPMENT 第 5 節，
// 由裝備功能判斷：被外套蓋住、穿在裡面的內衣褲、外套扣上時標了 under_coat 的通用飾品）。「看得到的穿著」怎麼讀只寫在這裡，用到的地方共用：
//   - 只看 key 是 WEAR_FACT_PREFIX（gear.）開頭的事實；標 hidden 的、值裡有 WEAR_COVERED_MARK 的不算；
//   - 標 adult 的事實照成人的過濾（成人路由、而且「身體的私密描寫」沒有關掉才算；和生圖的 sheetView 同一條，PROMPTS 10.8 節）。
//     裝備的事實現在都不標 adult：內衣、內褲是穿著，不是成人的事實（「身體的私密描寫」管的是私處與性別），看得到時（外面那一格空著）兩個路由都算；
//   - 值的第一個「・」前面是格位、後面整段是名字（名字自己可以有「・」，例：夾克・街）；沒有「・」時整段是名字、沒有格位；
//     同一個名字只列一次；照回答的順序（裝備：穿著格的順序，再接飾品格）。
// 用的地方：成人場景的開場交代（features/scene/intro.ts：只要名字，最多 INTRO_WEAR_MAX 件）、
// 寫正文的主角與夥伴的描述（外殼 shell/ai/promptData.ts 的 pc 描述的 wear 欄，shell/ai/people.ts 的 wearFor）。
// 只讀：問掛點、不改狀態（嚴格模式改了狀態丟錯，同 askSubject）。沒有人回答是空的（沒裝裝備功能、這個人沒有穿著格、什麼都沒穿）。
// 名字原樣（物品、設計圖或玩家取的名字），不篩選、不改寫。

import type { GameState, ImageSubjectFact, ImageSubjectRef } from '../types'
import type { HookBus } from '../state/hooks'
import { CONTENT_TAG_INTIMATE_BODY, contentAllowed } from '../state/saveRules'
import { readGuard } from '../util/clone'
import { isRecord } from '../util/sanitize'

/** 穿著的事實的 key 開頭（features/gear/subject.ts 的 gear.worn.<格>、gear.acc.<格>）。 */
export const WEAR_FACT_PREFIX = 'gear.'
/** 外套扣上蓋住的那一件，值的後面加這一段（features/gear/subject.ts 照寫；指紋跟著變，立繪才知道要不要重畫）。看得到的穿著不算它。 */
export const WEAR_COVERED_MARK = '（被外套蓋住）'
/** 值裡格位與名字之間的分隔。 */
export const WEAR_SLOT_SEP = '・'

/** 看得到的一件。 */
export interface SeenWear {
  /** 事實的 key（例：gear.worn.upper、gear.acc.neck） */
  key: string
  /** 格位的名字（例：上身、外套、內衣、頸）；值沒有「・」時是空字串 */
  slot: string
  /** 這一件的名字（原樣） */
  name: string
}

/**
 * 從人物資料的事實挑出看得到的穿著（純函式；規則見檔頭）。adultFacts：標 adult 的事實算不算（成人路由而且「身體的私密描寫」開著）。
 * 格式不對的事實（key、value 不是字串）略過。
 */
export function seenWearOf(facts: readonly unknown[], o: { adultFacts: boolean }): SeenWear[] {
  const out: SeenWear[] = []
  for (const f of facts) {
    if (!isRecord(f) || typeof f.key !== 'string' || typeof f.value !== 'string') continue
    if (!f.key.startsWith(WEAR_FACT_PREFIX) || f.hidden === true || f.value.includes(WEAR_COVERED_MARK)) continue
    if (f.adult === true && !o.adultFacts) continue
    const at = f.value.indexOf(WEAR_SLOT_SEP)
    const slot = at >= 0 ? f.value.slice(0, at).trim() : ''
    const name = (at >= 0 ? f.value.slice(at + WEAR_SLOT_SEP.length) : f.value).trim()
    if (name === '' || out.some((w) => w.name === name)) continue
    out.push({ key: f.key, slot, name })
  }
  return out
}

/**
 * 問掛點 image.subject，取這個人看得到的穿著（規則見檔頭）。subject 的 kind：主角是 player，其餘的人是 npc（和生圖、開場交代一樣）。
 * adult：這一份請求走成人路由（標 adult 的事實只在這時、而且「身體的私密描寫」沒有關掉時才算）。純讀：處理函式改了狀態，嚴格模式丟錯。
 */
export function seenWear(k: { hooks: HookBus; strict?: boolean }, state: GameState, subject: ImageSubjectRef, o: { adult: boolean }): SeenWear[] {
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('image.subject', { state, subject: { kind: subject.kind, id: subject.id } })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`image.subject 的掛鉤直接改了狀態：${paths.join('、')}`)
  const facts: ImageSubjectFact[] = []
  for (const { result } of answers) {
    for (const part of Array.isArray(result) ? result : [result]) if (isRecord(part) && Array.isArray(part.facts)) facts.push(...(part.facts as ImageSubjectFact[]))
  }
  return seenWearOf(facts, { adultFacts: o.adult && contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY) })
}
