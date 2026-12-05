// 碎片（永晝園與深海的敵人；M6-evergleam-foes；DATA 6.2 節、CYBERSPACE 8.7 與 8.9 節、dev/adr/0021 第十一節、W78）。
// 流竄 AI 留在海裡的一小片：寫成內海敵人（kind: 'program'），多三塊：
//   fragment  { source, axis, zone, tag, class, lord }：source 是流竄 AI 的 id（原點的首領是 null）、axis 是傾向的軸、zone 是園區、tag 是傾向標籤、class 是兩大類外表、lord 是標「主」的
//   form_a、form_b  { name, desc, attacks }：雙形象的另一種寫法；載入時（resolveEnemy）轉成既有的 forms: { a, b }（normalizeFragment）：
//                   desc 變成 look；attacks 照 constructs 的順序對到每一件構裝，moves 的鍵是構裝的 id；兩種寫法都寫是錯誤
//   constructs[].marks  效果記號（netcombat 的 marks.ts 做事）；adult  一律 true
// 這個檔案只有格式、檢查與正規化（沒有 import kinds 的函式，免得繞圈）；怎麼挑、篩選在 fragments.ts。

import type { EnemyEntry, EnemyForm, EnemyGender } from './kinds'

/** 傾向的四條軸（碎片在牠那一軸的園區出現）。 */
export const FRAGMENT_AXES = ['relation', 'sense', 'body', 'costume'] as const
/** 園區：歡迎回來廳、湯屋、標本室、遊行大道、原點。 */
export const FRAGMENT_ZONES = ['welcome', 'bath', 'specimen', 'parade', 'origin'] as const
/** 六個效果記號（CYBERSPACE 8.7 節）：縛、灌、挑、疊、範、染。 */
export const MARKS = ['bind', 'pour', 'tease', 'stack', 'area', 'taint'] as const
export type Mark = (typeof MARKS)[number]
export type FragmentAxis = (typeof FRAGMENT_AXES)[number]
export type FragmentZone = (typeof FRAGMENT_ZONES)[number]
/** 碎片的攻擊只打感載：傷害類型只有這兩種。 */
export const FRAGMENT_DAMAGE_TYPES = ['pleasure', 'neural'] as const

export interface EnemyFragment {
  source: string | null
  axis: FragmentAxis | null
  zone: FragmentZone
  tag: string | null
  class: 1 | 2
  lord: boolean
}
/** 雙形象的另一種寫法的一邊。points_at 與 neutral 是選填（DATA 6.2 節沒寫；篩選要靠它們才知道這個形象指向誰，沒寫照 class 推）。 */
export interface FragmentForm {
  name: string
  desc: string
  attacks: string[]
  points_at?: EnemyGender[]
  neutral?: boolean
}

const GENDERS: readonly string[] = ['male', 'female', 'femboy', 'trans_f', 'futa']
/** 沒寫 points_at 時：A 是女性的演出者（指向女性對象），B 是男性的演出者（指向男性對象）；CYBERSPACE 8.7 節「兩類怎麼對」。 */
export const DEFAULT_POINTS_AT = { a: ['female'], b: ['male'] } as const satisfies Record<'a' | 'b', readonly EnemyGender[]>

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const oneOf = (list: readonly unknown[], v: unknown): boolean => list.includes(v)

/** 這一筆是碎片嗎（有 fragment 欄位）。 */
export const isFragment = (e: { fragment?: unknown }): boolean => isRec(e.fragment)

/** 碎片的 fragment 欄位（格式合格才回傳；壞的資料當成沒有）。 */
export function fragmentOf(e: { fragment?: unknown }): EnemyFragment | undefined {
  const f = e.fragment
  if (!isRec(f) || fragmentFieldProblems(f).length) return undefined
  return f as unknown as EnemyFragment
}

function fragmentFieldProblems(f: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(f)) if (!['source', 'axis', 'zone', 'tag', 'class', 'lord'].includes(key)) p.push(`fragment.${key} 不是可以用的鍵（只有 source、axis、zone、tag、class、lord）`)
  if (!oneOf(FRAGMENT_ZONES, f.zone)) p.push(`fragment.zone 只能是 ${FRAGMENT_ZONES.join('、')}`)
  // 原點的首領不屬於任何一位流竄 AI：source、axis、tag 可以是 null；其他園區都要寫
  const origin = f.zone === 'origin'
  if (!(isText(f.source) || (origin && f.source === null))) p.push(origin ? 'fragment.source 要是流竄 AI 的 id，或 null' : 'fragment.source 要是流竄 AI 的 id（只有原點可以是 null）')
  if (!(oneOf(FRAGMENT_AXES, f.axis) || (origin && f.axis === null))) p.push(origin ? `fragment.axis 要是 ${FRAGMENT_AXES.join('、')} 其中一個，或 null` : `fragment.axis 要是 ${FRAGMENT_AXES.join('、')} 其中一個（只有原點可以是 null）`)
  if (!(isText(f.tag) || (origin && f.tag === null))) p.push(origin ? 'fragment.tag 要是傾向標籤，或 null' : 'fragment.tag 要是傾向標籤（只有原點可以是 null）')
  if (f.class !== 1 && f.class !== 2) p.push('fragment.class 要是 1（可愛性感）或 2（針對版）')
  if (typeof f.lord !== 'boolean') p.push('fragment.lord 要是 true 或 false（標「主」的可以當層主）')
  return p
}

/** 一邊形象（form_a、form_b）的格式。constructCount 是 constructs 的件數（沒有就不比對）。 */
function formSideProblems(v: unknown, at: string, constructCount: number | undefined): string[] {
  if (!isRec(v)) return [`${at} 要是 { name, desc, attacks }`]
  const p: string[] = []
  if (!isText(v.name)) p.push(`${at}.name 要是名稱`)
  if (!isText(v.desc)) p.push(`${at}.desc 要是外觀的描寫（一句話）`)
  if (!isTextList(v.attacks)) p.push(`${at}.attacks 要是攻擊的名字的陣列（與 constructs 同順序，一一對應）`)
  else if (constructCount !== undefined && v.attacks.length !== constructCount) p.push(`${at}.attacks 有 ${v.attacks.length} 個名字，constructs 有 ${constructCount} 件：要一一對應`)
  if (v.points_at !== undefined && !(Array.isArray(v.points_at) && v.points_at.every((g) => oneOf(GENDERS, g)))) p.push(`${at}.points_at 要是性別的陣列，只能用 ${GENDERS.join('、')}`)
  if (v.neutral !== undefined && typeof v.neutral !== 'boolean') p.push(`${at}.neutral 要是 true 或 false`)
  for (const key of Object.keys(v)) if (!['name', 'desc', 'attacks', 'points_at', 'neutral'].includes(key)) p.push(`${at}.${key} 不是可以用的鍵（只有 name、desc、attacks，選填 points_at、neutral）`)
  return p
}

/** constructs[].marks 的格式（每一件構裝；沒寫 marks 的不查）。 */
export function marksProblems(marks: unknown, at: string): string[] {
  if (!Array.isArray(marks)) return [`${at}.marks 要是效果記號的陣列（${MARKS.join('、')}）`]
  const p: string[] = []
  const seen = new Set<unknown>()
  marks.forEach((m, i) => {
    if (!oneOf(MARKS, m)) p.push(`${at}.marks[${i}] 只能是 ${MARKS.join('、')}`)
    else if (seen.has(m)) p.push(`${at}.marks[${i}]：${String(m)} 重複`)
    else seen.add(m)
  })
  return p
}

/**
 * 碎片的格式（空的就是合格）。partial 是「有 base 但 base 還找不到」：只檢查寫了的欄位，不查必填與互相對照。
 * 規則（DATA 6.2 節）：kind 是 program；rank 只有 minion 或 elite（boss 只有原點的首領）；adult 一律 true；傷害類型只有 pleasure、neural；
 * 不寫 pinned（碎片不釘住）；雙形象用 form_a／form_b 或 forms 其中一種寫法，不能兩種都寫；attacks 與 constructs 一一對應。
 */
export function fragmentProblems(e: Record<string, unknown>, partial: boolean): string[] {
  const p: string[] = []
  const frag = e.fragment
  const hasForm = e.form_a !== undefined || e.form_b !== undefined
  if (frag === undefined) {
    if (hasForm) p.push('form_a／form_b 只有碎片（有 fragment 的敵人）可以寫；其他敵人的雙形象寫 forms')
    if (e.adult === true) p.push('adult: true 只有碎片可以寫（現實的敵人寫成人場景的標籤陣列或 null）')
    return p
  }
  if (!isRec(frag)) return ['fragment 要是 { source, axis, zone, tag, class, lord }']
  p.push(...fragmentFieldProblems(frag))
  if (!partial && e.kind !== 'program') p.push("碎片（寫了 fragment）的 kind 要是 'program'")
  if (e.rank !== undefined && !oneOf(['minion', 'elite'], e.rank) && !(e.rank === 'boss' && frag.zone === 'origin')) p.push("碎片的 rank 只能是 minion 或 elite（boss 只有原點的首領：fragment.zone 是 'origin'）")
  if (!partial && e.adult !== true) p.push('碎片的 adult 要寫 true（碎片是成人題材，受內容篩選管）')
  if (partial && e.adult !== undefined && e.adult !== true) p.push('碎片的 adult 要寫 true')
  // 戰敗欄的幾種寫法（M7-engine-followups-5 U11）：兩段的 { event, then } 兩段都看
  const d = e.defeat
  const defeat = Array.isArray(d) ? d : isRec(d) && !('disconnect' in d) ? [...(Array.isArray(d.event) ? d.event : [d.event]), d.then] : [d]
  if (defeat.includes('pinned')) p.push("碎片的 defeat 不寫 pinned（碎片不釘住、不扣線；寫 polluted）")
  const cs = Array.isArray(e.constructs) ? e.constructs : undefined
  if (!partial && !(cs && cs.length > 0)) p.push('碎片要有 constructs（至少一件武器構裝）')
  if (cs) cs.forEach((c, i) => {
    if (isRec(c) && c.type !== undefined && !oneOf(FRAGMENT_DAMAGE_TYPES, c.type)) p.push(`constructs[${i}].type：碎片的攻擊只打感載，只能是 ${FRAGMENT_DAMAGE_TYPES.join('、')}`)
  })
  if (hasForm && e.forms !== undefined) p.push('雙形象只能用一種寫法：form_a／form_b 或 forms，不能兩種都寫')
  if (hasForm) {
    if (e.form_a === undefined || e.form_b === undefined) p.push('form_a 與 form_b 要兩個都寫')
    const n = cs ? cs.length : undefined
    if (e.form_a !== undefined) p.push(...formSideProblems(e.form_a, 'form_a', n))
    if (e.form_b !== undefined) p.push(...formSideProblems(e.form_b, 'form_b', n))
  } else if (!partial && e.forms === undefined) p.push('碎片要有雙形象（form_a 與 form_b，或 forms）')
  return p
}

/**
 * 一筆敵人資料的雙形象正規化（W78）：有 form_a 與 form_b、沒有 forms 的，照 constructs 的順序把 attacks 對到每一件構裝的 id，轉成 forms: { a, b }
 * （name、look＝desc、moves；points_at 沒寫照 DEFAULT_POINTS_AT）。其他的原樣回傳（不改傳進來的物件）。
 */
export function normalizeFragment(e: EnemyEntry): EnemyEntry {
  if (e.forms !== undefined || !isRec(e.form_a) || !isRec(e.form_b)) return e
  const ids = (Array.isArray(e.constructs) ? e.constructs : []).map((c) => c.id)
  const side = (f: FragmentForm, def: readonly EnemyGender[]): EnemyForm => {
    const moves: Record<string, { name: string }> = {}
    ids.forEach((id, i) => {
      const name = f.attacks?.[i]
      if (typeof name === 'string' && name.trim()) moves[id] = { name }
    })
    return { name: f.name, look: f.desc, moves, ...(f.neutral === true ? { neutral: true } : { points_at: [...(f.points_at ?? def)] }) }
  }
  return { ...e, forms: { a: side(e.form_a as unknown as FragmentForm, DEFAULT_POINTS_AT.a), b: side(e.form_b as unknown as FragmentForm, DEFAULT_POINTS_AT.b) } }
}

/** 資料檢查的警告：標「主」的碎片，每一件構裝都要帶 taint（DATA 6.2 節「標「主」的每一個攻擊都帶 taint」）。 */
export function fragmentLordWarnings(e: EnemyEntry): string[] {
  const f = fragmentOf(e)
  if (!f?.lord || !Array.isArray(e.constructs)) return []
  return e.constructs
    .filter((c) => !(Array.isArray(c.marks) && (c.marks as unknown[]).includes('taint')))
    .map((c) => `敵人 ${e.id}（${e.name}）是標「主」的碎片，但構裝 ${c.id} 沒有帶 taint 記號：標「主」的每一個攻擊都要帶〔染〕。`)
}
