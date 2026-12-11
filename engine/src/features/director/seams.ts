// L6 功能 director 的接縫：事件內文的 feed／later 在結算那一刻換成效果（M6-director-seams；DATA 第 4 節、dev/adr/0021 第五節、W44）。
// 純函式，不碰登錄表的登記。feed、later 兩種效果由別的功能（later）註冊；沒有人註冊時這裡的每一個函式都當它們不存在，
// 內文寫了也只是略過（格式只查是不是陣列），報告和沒寫時一模一樣。
//
// 寫在哪裡收得到：
//   選項          option.feed／option.later：選了這個選項就排（不分成功程度）
//   結果          outcomes 每一組的陣列裡，直接放效果 { kind: 'feed', ... }／{ kind: 'later', ... }：只在那一組成立時排
//   事件本身      event.feed／event.later：事件收尾時排一次（選了選項才算；選「我要做別的」不排）；不擋的通知事件放行時也排

import type { EffectCtx, Kernel } from '../../core'
import { isRecord, placeholderIn, placeholderKey, usesPlaceholder } from '../../core'

export const SEAM_KINDS = ['feed', 'later'] as const
export type SeamKind = (typeof SEAM_KINDS)[number]

export const isSeam = (e: unknown): e is Record<string, unknown> & { kind: SeamKind } => isRecord(e) && (SEAM_KINDS as readonly unknown[]).includes(e.kind)

/** 字串（整份結構往下找）裡有沒有 $ 開頭的代號，或結尾的 _$鍵（旗標名、計數器名；物件的鍵也算；M7-engine-A）。 */
export const hasToken = (v: unknown): boolean => usesPlaceholder(v) || (typeof v === 'string' ? v.startsWith('$') : Array.isArray(v) ? v.some(hasToken) : isRecord(v) ? Object.values(v).some(hasToken) : false)

/** 效果清單裡沒有人註冊的 feed／later 拿掉（其餘原樣）。 */
export function dropIdleSeams<T>(k: Pick<Kernel, 'effects'>, list: readonly T[]): T[] {
  return list.filter((e) => !(isSeam(e) && !k.effects.has(e.kind)))
}

/**
 * 句子裡的代號換成給人看的名字（M7-tuning-engine Q1；dev/work/UI-ENGINE-I-1.md）：先認屬性代號 $a.faction、$a.quest（names 有 'a.faction' 這個鍵才換），
 * 再認 $a、$chaser。names 沒有那個屬性、但有那個代號的，照舊只換代號（「名字.faction」，和以前一樣）；兩個都沒有的原樣留著。
 * 事件的正文、選項的字、通知的字、接縫的句子都用它。
 */
export function fillNames(text: string, names: Readonly<Record<string, string>>): string {
  return fillPronouns(text.replace(/\$([a-z][a-z0-9_]*)(?:\.([a-z][a-z0-9_]*))?/g, (m, role: string, attr: string | undefined) => {
    if (attr !== undefined) {
      const full = names[`${role}.${attr}`]
      if (full !== undefined) return full
      const base = names[role]
      return base !== undefined ? `${base}.${attr}` : m
    }
    return names[role] ?? m
  }), names)
}

// ---- 人稱代換（0h7；EVENTS 2.1 節「文字裡的人稱」）----

/** 性別 → 單數人稱代名詞（和 npcs 的 `looks.pronoun` 預設同一張：女性、TS、扶他寫「她」，男性、男娘寫「他」）。 */
export const PRONOUN_OF_GENDER: Readonly<Record<string, string>> = { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' }
/** 性別不明（沒有這個人、這個人沒有性別、代號對不上）時代換成的字：不分男女、前後都接得上（「對方說」「對方的手」「陪對方」）。 */
export const NEUTRAL_PRONOUN = '對方'
/** 文字裡的人稱代號：`{他}` 是 $a 的、`{b.他}` 是 $b 的；寫「他」或「她」都一樣（換成什麼只看那個人的性別）。 */
const PRONOUN_TOKEN = /\{(?:([a-z][a-z0-9_]*)\.)?[他她]\}/g

/** names 裡放某個登場角色人稱的鍵（`namesOf` 照登場角色的性別放；不放就是性別不明）。 */
export const pronounKey = (role: string): string => `${role}.他`

/** 這個性別的人稱；沒有性別或查不到的是中性的「對方」。 */
export const pronounOfGender = (gender: string | undefined): string => (gender !== undefined ? PRONOUN_OF_GENDER[gender] : undefined) ?? NEUTRAL_PRONOUN

/**
 * 文字裡的 `{他}`、`{b.他}` 換成那位登場角色的人稱（names[`${role}.他`]，`{他}` 的 role 是 a）；names 沒有那一格就換成「對方」，不會把代號原樣留給玩家或 AI。
 * `$a` 換名字照 fillNames，這裡只管人稱；沒有 `{…}` 代號的字串原樣回傳。
 */
export function fillPronouns(text: string, names: Readonly<Record<string, string>>): string {
  if (!text.includes('{')) return text
  return text.replace(PRONOUN_TOKEN, (_m, role: string | undefined) => names[pronounKey(role ?? 'a')] ?? NEUTRAL_PRONOUN)
}

/** 整份結構（效果、選項……）往下找，字串裡的人稱代號換掉（記憶、傳聞這類效果的 text）；鍵不動。回傳新的，不改傳進來的。 */
export function fillPronounsIn<T>(value: T, names: Readonly<Record<string, string>>): T {
  if (typeof value === 'string') return fillPronouns(value, names) as T
  if (Array.isArray(value)) return value.map((v) => fillPronounsIn(v, names)) as unknown as T
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, fillPronounsIn(v, names)])) as T
  return value
}

/**
 * 登場角色的代號換成實際的 id（W44）：整個字串剛好是 $a、$b、$pc 的換成那個人的 id；結尾是 _$a 的（旗標名「每個人一份」，`ntr_kuga_guilt_$a`）結尾換成 _<id>，
 * 物件的鍵也照結尾的規則換（later 的 flags；M7-engine-A，核心 placeholderIn）；夾在句子裡的（模板的 text）換成那個人的名字。
 * 對不上的 $ 字串原樣留著。回傳新的，不改傳進來的。
 */
export function fillSeam<T>(value: T, ids: Record<string, string>, names: Record<string, string>): T {
  if (typeof value === 'string') {
    const id = placeholderIn(value, ids)
    if (id !== null) return id as T
    return fillNames(value, names) as T
  }
  if (Array.isArray(value)) return value.map((v) => fillSeam(v, ids, names)) as unknown as T
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, v]) => [placeholderKey(key, ids), fillSeam(v, ids, names)])) as T
  return value
}

/**
 * feed／later 效果繼承事件的內容標籤（DATA 第 4 節，定案）：事件的標籤併進效果自己寫的 tags（聯集，自己寫的在前、保留）。
 * later 的 tags 由 later 傳給它生效時發的每一則貼文。不是 feed／later 的效果、事件沒有標籤時原樣回傳。不改傳進來的。
 */
export function inheritTags<T>(effect: T, tags: readonly string[] | undefined): T {
  if (!isSeam(effect) || !Array.isArray(tags) || tags.length === 0) return effect
  const own = Array.isArray(effect.tags) ? (effect.tags as unknown[]).filter((t): t is string => typeof t === 'string') : []
  return { ...effect, tags: [...own, ...tags.filter((t) => !own.includes(t))] } as T
}

/**
 * 一個選項或一件事件寫的 feed／later（兩個陣列）換成效果，feed 在前、later 在後；陣列裡每一筆各一個效果。
 * 沒有人註冊那個效果、或沒寫的略過。ids 是代號 → id，names 是代號 → 名字。tags 是要繼承的事件標籤（見 inheritTags）。
 */
export function seamEffects(k: Pick<Kernel, 'effects'>, src: { feed?: unknown; later?: unknown }, ids: Record<string, string>, names: Record<string, string>, tags?: readonly string[]): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  for (const kind of SEAM_KINDS) {
    const list = src[kind]
    if (!k.effects.has(kind) || !Array.isArray(list)) continue
    for (const item of list) if (isRecord(item)) out.push(inheritTags(fillSeam({ ...item, kind }, ids, names), tags))
  }
  return out
}

/** feed、later 兩個陣列的格式。ctx 是 null（內容載入那一刻，效果還沒全登記）時只查是不是物件的陣列；有 ctx 時有人註冊的就問它的 validate（含 $ 代號的等登場角色定了才驗得完整，這裡略過）。 */
export function seamProblems(k: Pick<Kernel, 'effects'>, src: Record<string, unknown>, path: string, ctx: EffectCtx | null): string[] {
  const at = (key: string): string => (path ? `${path}.${key}` : key)
  const p: string[] = []
  for (const key of SEAM_KINDS) {
    const list = src[key]
    if (list === undefined) continue
    if (!Array.isArray(list) || !list.every(isRecord)) {
      p.push(`${at(key)}：要是 { ... } 的陣列（每一筆一則${key === 'feed' ? '貼文' : '延遲的結果'}）`)
      continue
    }
    if (!ctx || !k.effects.has(key)) continue
    list.forEach((item, i) => {
      if (hasToken(item)) return
      const here = `${at(key)}[${i}]`
      p.push(...k.effects.validate([{ ...item, kind: key }], ctx, here).map((m) => m.replace(`${here}[0]`, here)))
    })
  }
  return p
}
