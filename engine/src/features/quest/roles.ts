// L6 功能 quest：任務效果裡的主角屬性代號（M7-small-17；dev/adr/0071；ADR 0070 第三節）。
//
// 任務的效果可以寫 $pc.corp（前公司的勢力）、$pc.fixer（出身的中間人的 fixer id）、$pc.fixer_npc（他的 NPC id），例：["favor", "$pc.corp", 3]、["affinity", "$pc.fixer_npc", 5]。
// 和事件同一套機制：問掛點 director.role（掛點由 director 宣告、creation 替主角回答），換代號用核心的 fillPlaceholders；沒有那個屬性（非企業出身沒有 $pc.corp）就換不到、
// 那一筆整筆略過，不報錯（事件的規則，director/tokens.ts 的 settleTokens）。quest 不 import director（L6 之間不互相 import）：問掛點只要 k.hooks，換代號的函式在核心。
// 只認 $pc 與 $pc.<屬性>：任務沒有登場角色與觸發點的代號，別的 $ 字串（feed、later 的句子）原樣留著。

import type { Change, Effect, GameState, GenderId, Kernel, SaveRules } from '../../core'
import { GENDER_IDS, allowedGenders, clone, fillPlaceholders, isGender, isRecord } from '../../core'

const ATTR_KEY = /^[a-z][a-z0-9_]*$/
/** 主角代號：整個字串剛好是 $pc 或 $pc.<屬性>，或結尾是 _$pc.<屬性>（旗標名、計數器名）。 */
const WHOLE = /^\$pc(?:\.[a-z][a-z0-9_]*)?$/
const TAIL = /^[^\s$]+_\$pc(?:\.[a-z][a-z0-9_]*)?$/

const isPcToken = (s: string): boolean => WHOLE.test(s) || TAIL.test(s)

/** 這份結構（效果）裡有沒有主角代號（字串、物件的鍵）。 */
export function usesPcToken(value: unknown): boolean {
  if (typeof value === 'string') return isPcToken(value)
  if (Array.isArray(value)) return value.some(usesPcToken)
  if (isRecord(value)) return Object.entries(value).some(([key, v]) => (TAIL.test(key)) || usesPcToken(v))
  return false
}

/** 換代號用的表：$pc 換成主角的 id，加上問 director.role 得到的 $pc.corp 等（同一個掛點、同樣的回答格式：鍵是小寫英數與底線、值是不空的字串）。 */
export function pcIds(k: Pick<Kernel, 'hooks'>, state: GameState): Record<string, string> {
  const id = state.pc ?? 'pc'
  const out: Record<string, string> = {}
  if (Object.hasOwn(state.actors, id)) {
    for (const { result } of k.hooks.run('director.role', { state, actor: id })) {
      if (!isRecord(result)) continue
      for (const [key, v] of Object.entries(result)) {
        const at = `pc.${key}`
        if (ATTR_KEY.test(key) && typeof v === 'string' && v.length > 0 && out[at] === undefined) out[at] = v
      }
    }
  }
  return { ...out, pc: id }
}

/** feed、later 的句子裡夾著代號、結算時才換名字，不整筆略過（和事件的接縫一樣）。 */
const SEAMS = new Set(['feed', 'later'])

/**
 * 結算前把效果裡的主角代號換成 id：換得到的換掉；換不到（沒有那個屬性）的效果整筆略過、不報錯（feed、later 例外，照舊留著）。
 * 沒有用到主角代號的原樣回傳，不問掛點。
 */
export function settlePcTokens(k: Pick<Kernel, 'hooks'>, state: GameState, list: readonly Effect[]): Effect[] {
  if (!list.some(usesPcToken)) return [...list]
  const ids = pcIds(k, state)
  const out: Effect[] = []
  for (const e of list) {
    if (!usesPcToken(e)) { out.push(e); continue }
    const filled = fillPlaceholders(e, ids)
    if (SEAMS.has(e.kind) || !usesPcToken(filled)) out.push(filled)
  }
  return out
}

/** 句子裡的代號：$角色 或 $角色.屬性（和事件的 fillNames 同一個寫法）。 */
const NAME_TOKEN = /\$([a-z][a-z0-9_]*)(?:\.([a-z][a-z0-9_]*))?/g
/** 查不到名字時的退路（沒有那個屬性、或查不到那個人）：不露出代號，寫成這個稱呼。出身沒有中間人時 $pc.fixer_npc 讀起來就是「中間人」。 */
const NAME_FALLBACK: Readonly<Record<string, string>> = { fixer_npc: '中間人', fixer: '中間人' }

/**
 * 句子裡的代號換名字用的表（0e2）：$pc → 主角的名字（沒有名字用 id），$pc.<屬性> → 屬性值的名字：
 * 勢力的名字（$pc.corp）、角色的名字、NPC 資料的名字（$pc.fixer_npc 的那位中間人，還沒成為角色也查得到）、中間人資料的名字（$pc.fixer）；都查不到的，
 * 中間人類（fixer_npc、fixer）不放（由 NAME_FALLBACK 退成「中間人」），其餘照事件的做法用屬性值本身。沒有那個屬性的鍵不在表裡。
 */
export function pcNames(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState): Record<string, string> {
  const named = (kind: string, id: string): string | undefined => {
    const e = k.content.hasKind(kind) ? k.content.get<{ id: string; name?: unknown }>(kind, id) : undefined
    return e && typeof e.name === 'string' && e.name !== '' ? e.name : undefined
  }
  const out: Record<string, string> = {}
  for (const [key, v] of Object.entries(pcIds(k, state))) {
    if (key === 'pc') { out.pc = state.actors[v]?.name || v; continue }
    const attr = key.slice('pc.'.length)
    const hit = named('faction', v) ?? (state.actors[v]?.name || undefined) ?? (attr === 'fixer_npc' ? named('npc', v) : undefined) ?? (attr === 'fixer' ? named('fixer', v) : undefined)
    if (hit !== undefined) out[key] = hit
    else if (!Object.hasOwn(NAME_FALLBACK, attr)) out[key] = v
  }
  return out
}

/**
 * 任務的字（任務點的 text、選項的 text、結果的 text、起因與 <story> 用的選項名字）裡的主角代號換成名字（0e2；和事件 director 的 fillNames 同一個寫法，quest 不 import director 所以這裡自己一份）：
 * $pc → 主角的名字；$pc.fixer_npc 等 → pcNames 查到的名字，查不到的中間人類退成「中間人」。別的角色代號（任務沒有登場角色）與對不上的屬性原樣留著。
 * 存檔裡不記換好的字：字從內容現讀，每次顯示、寫報告時才換（名字從出身的 ext.origin 與 NPC 資料查）。沒有 $ 的字不問掛點，原樣回傳。
 * 玩家匯入的任務走同一條路，不做任何內容處理。
 */
export function fillPcNames(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, text: string): string {
  if (!text.includes('$')) return text
  const names = pcNames(k, state)
  return text.replace(NAME_TOKEN, (m, role: string, attr: string | undefined) => {
    if (role !== 'pc') return m
    if (attr === undefined) return names.pc ?? m
    return names[`pc.${attr}`] ?? NAME_FALLBACK[attr] ?? m
  })
}

/**
 * 場景開場的起因文字（0o 後續）：玩家選的那個任務選項的 label，主角代號 $pc 換成主角的名字、去頭尾空白；沒有選項或沒有字是 undefined（不帶）。
 * 只認 $pc（任務沒有別的登場角色代號）；別的 $ 字串（例：「付他 C$2000」）原樣。照導演的做法放進場景的 origin.ext.cause，quest 不 import scene。
 * 給了 k（0e2）就和任務的字一樣換 $pc.<屬性>（fillPcNames）；沒給只換 $pc（舊的呼叫）。
 */
export function causeOfOption(state: GameState, label: string | null | undefined, k?: Pick<Kernel, 'hooks' | 'content'>): string | undefined {
  if (typeof label !== 'string') return undefined
  const name = (state.pc ? state.actors[state.pc]?.name : undefined) ?? ''
  const filled = k ? fillPcNames(k, state, label) : name !== '' ? label.replace(/\$pc(?![a-z0-9_])/g, name) : label
  const text = filled.trim()
  return text !== '' ? text : undefined
}

/** 場景設定裡列出的人（with、circles 的每個字串；去重、保留順序）。 */
function peopleOf(setup: Record<string, unknown>): string[] {
  const out: string[] = []
  const add = (v: unknown): void => { if (typeof v === 'string' && v !== '' && !out.includes(v)) out.push(v) }
  if (Array.isArray(setup.with)) setup.with.forEach(add)
  if (Array.isArray(setup.circles)) for (const c of setup.circles) if (Array.isArray(c)) c.forEach(add)
  return out
}

// ---- 這一場的臨時對象（0is；dev/adr/0119）：任務點或選項的 cast ----

/** 任務場景的臨時對象的代號（circles、with 裡的 $a～$d）。 */
export const SCENE_ROLES = ['a', 'b', 'c', 'd'] as const
/** cast 的 gen 收的鍵（和事件 cast 的 gen 同一套寫法的子集；npcs 照它生成）。 */
export const SCENE_GEN_KEYS = ['gender', 'occupation', 'wealth_min', 'age'] as const

/** 任務點或選項的 cast 的一位（載入時已驗過格式）：{ role, gen? }，只收生成的人。 */
export interface SceneCast {
  role: string
  gen?: Record<string, unknown>
}

/** holder（任務點或選項的原始資料）的 cast；沒寫或格式不對是空的（格式由載入檢查擋）。 */
export function sceneCastOf(raw: unknown): SceneCast[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((c): c is SceneCast => isRecord(c) && typeof c.role === 'string' && (c.gen === undefined || isRecord(c.gen)))
}

/** cast 的一位寫的性別（一個或陣列）；沒寫是 undefined（不限）。 */
function genderListOf(gen: Record<string, unknown> | undefined): GenderId[] | undefined {
  const g = gen?.gender
  if (isGender(g)) return [g]
  if (Array.isArray(g)) return g.filter(isGender)
  return undefined
}

/**
 * 這一場的臨時對象都生得出來嗎（內容篩選，LEWD_SYSTEM 第 9 節）：寫了性別的每一位至少留一種沒被關掉的；
 * 沒寫性別的照五種性別算，五種的對象篩選全關也生不出來。沒有 cast 的一律 true。
 */
export function sceneCastOpen(rules: Pick<SaveRules, 'contentOff'>, cast: readonly SceneCast[]): boolean {
  for (const c of cast) {
    const list = genderListOf(c.gen) ?? GENDER_IDS
    if (allowedGenders(rules, list).length === 0) return false
  }
  return true
}

/** 問 director.cast 的 spec：gen 的性別拿掉被篩選關掉的（沒寫的不帶，生成時照這一區的比例並避開關掉的），加上 scene_only（npcs 標成這一場的臨時對象）。 */
function sceneGenSpec(rules: Pick<SaveRules, 'contentOff'>, c: SceneCast): Record<string, unknown> | null {
  const rest = Object.fromEntries(Object.entries(c.gen ?? {}).filter(([key]) => key !== 'gender'))
  const list = genderListOf(c.gen)
  const left = list ? allowedGenders(rules, list) : undefined
  if (left && left.length === 0) return null
  return { gen: { ...clone(rest), ...(left ? { gender: left } : {}), scene_only: true } }
}

/**
 * 任務點帶的成人場景要開場時的設定（DATA 14.4、第 4 節 circles；0br）：
 * ① `$pc` 換成主角的 id（只認 $pc，和事件的 circles 同一套；整個字串剛好是 $pc 才換）；
 * ② 這一場的臨時對象（0is；dev/adr/0119）：cast 的每一位依序問掛點 director.cast（spec { gen: { …, gender: 沒被關掉的, scene_only: true } }，
 *    npcs 回答：生成一位、標成這一場的臨時對象，場景結束就丟），`$a`～`$d` 換成生出來的人的 id，最後推進一次 uid。
 *    一位的回答都要是新加的角色（actor.add 帶他）；有一位生不出來（沒有人答、內容篩選把能生的性別都關了）就回 null：這一場不開，前面生出來的也不加。
 *    後一位看得到前一位（在複製的狀態上依序套用，名字不重複）。
 * ③ 場景要求對象已經在場（state.actors）；固定的 NPC 還沒變成角色時，問掛點 director.cast（spec { npc: id }，和事件指定固定 NPC 同一條路；npcs 回答）請他到場，
 *    回傳的 actor.add 變更排在這份報告裡（場景開場時他已經在）。問不到的（查不到這個人）原樣留著，由場景自己擋並說原因。
 * quest 不 import npcs、scene：只問掛點；不改傳進來的。
 */
export function sceneSetupOf(k: Pick<Kernel, 'hooks' | 'changes'>, state: GameState, scene: Record<string, unknown>, quest: string, cast: readonly SceneCast[] = []): { setup: Record<string, unknown>; changes: Change[] } | null {
  const changes: Change[] = []
  const made = new Set<string>()
  const ids: Record<string, string> = { pc: state.pc ?? 'pc' }
  if (cast.length > 0) {
    const work = clone(state)
    for (const c of cast) {
      const spec = sceneGenSpec(work.rules, c)
      if (!spec) return null
      let got: { actor: string; changes: Change[] } | null = null
      for (const { result } of k.hooks.run('director.cast', { state: work, event: `quest:${quest}`, role: c.role, spec })) {
        const r = result as { actor?: unknown; changes?: Change[] } | undefined
        const actor = r?.actor
        if (typeof actor !== 'string' || Object.hasOwn(work.actors, actor)) continue
        if (!(r!.changes ?? []).some((ch) => ch.op === 'actor.add' && isRecord(ch.actor) && ch.actor.id === actor)) continue
        got = { actor, changes: clone(r!.changes ?? []) }
        break
      }
      if (!got) return null
      k.changes.applyAll(work, got.changes)
      changes.push(...got.changes)
      ids[c.role] = got.actor
      made.add(got.actor)
    }
    changes.push({ op: 'uid', advance: 1 })
  }
  const setup = fillPlaceholders(clone(scene), ids)
  for (const id of peopleOf(setup)) {
    if (id === state.pc || Object.hasOwn(state.actors, id) || made.has(id)) continue
    for (const { result } of k.hooks.run('director.cast', { state, event: `quest:${quest}`, role: 'scene', spec: { npc: id } })) {
      const r = result as { actor?: unknown; changes?: Change[] } | undefined
      if (!r || r.actor !== id) continue
      changes.push(...clone(r.changes ?? []))
      made.add(id)
      break
    }
  }
  return { setup, changes }
}
