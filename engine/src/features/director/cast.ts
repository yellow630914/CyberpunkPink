// L6 功能 director 的登場角色（M7-engine-A；dev/adr/0040 第一～三節）：上限、`gen` 的格式、依版本的性別、內容篩選與版本的關係。純函式。
// 規格：EVENTS 2.1（cast）、第 6 節（內容篩選：那一種對象被關掉時先換別的性別，換不了才走替代）；DATA 第 1 節（性別與版本）、第 4 節（gen）；AUDIT-events E3、E7、E12。
//
// cast 的一位：{ role, npc? | known? | gen? | trigger? | home?, pick?, carry? }。gen 由回答 director.cast 的功能解讀（npcs），這裡只管導演要知道的：
//   gender      一個性別、性別的陣列，或 { default?, masc?, yuri? }（每一格又是一個或陣列）：照這次抽到的版本取那一格，沒寫那一格用 default，default 也沒寫是不限
//   occupation  文字（職業）
//   wealth_min  0～5（財富至少這一級）
//   age         18～75 的整數，或 [最少, 最多]
// 版本先定，再問 director.cast：gen.gender 換成「這一版、拿掉被篩選關掉的」陣列（空的不帶 gender）。一位登場角色的性別全被關掉，那一版就開不了（openVersions）。
// 版本物件可以寫自己的 cast（M7-engine-I IM5；dev/adr/0056 第一節）：同一個 role 整筆換掉、新的 role 接在後面（核心 castForVersion）。
// pick（M7-engine-I IM4／GG-9／BQ16；dev/adr/0056 第二節）：挑人的規則，npcs 回答；可以單獨寫（候選是主角認識的人），或和 known 一起寫（known 的篩選照算）：
//   roster: true          名冊上的人（條件 in_roster）
//   gate_waiting: true    親密度停在要一件關係事件的門檻上、還沒清（條件 gate_waiting）
//   relation_step: true｜N 親密度停在關係線的下一步（夥伴式模板讀 $line_N 的那一道；寫 N 只收那一步）
//   top_tag: <軸>         主角在那條軸上狀態最高的傾向標籤（深 > 有 > 心底）對應的流竄 AI（不必認識；同分照種子抽一位）
//   party: true｜false    true 只收現在同行的（隊上，或這一趟的同行）；false 只收人在別處、來得了的：不在隊上也不同行、沒住在主角家、沒有被抓、在忙、躲風頭（v0.1.7）
//   otherwise: <npc id>   都挑不到時用這一位固定 NPC
// carry: false（M7-engine-I BP3；dev/adr/0056 第三節）：chain 帶出來時這一位不沿用前一件同名的人，照自己的寫法重抽。

import type { GenderId, SaveRules } from '../../core'
import { GENDER_IDS, MIN_AGE, allowedGenders, castForVersion, castOpen, genderFor, isGender, isRecord, isSafeInt, openVersions, tagsAllowed } from '../../core'
import type { CastLike } from '../../core'

/** 登場角色最多幾位（EVENTS 2.1；M7-engine-A 從 2 改 4：$a～$d）。 */
export const MAX_CAST = 4
/** 分版本的事件有哪幾個版本。 */
export const VERSION_IDS = ['default', 'masc', 'yuri'] as const
/** 財富的級數（NPC_SYSTEM 第 4 節：0～5）。 */
export const WEALTH_MAX = 5
/** 生成的人的年齡範圍（H5：內容資料的年齡不能低於 18；上限照 npc_rule.age.max 的預設）。 */
export const GEN_AGE: readonly [number, number] = [MIN_AGE, 75]

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一格性別的寫法（一個或陣列）整理成陣列；格式不對回 null。 */
function genderList(v: unknown): GenderId[] | null {
  if (isGender(v)) return [v]
  if (Array.isArray(v) && v.length > 0 && v.every(isGender)) return [...new Set(v)]
  return null
}

// genderFor、allowedGenders、castOpen、openVersions 搬進核心（core/rules/versions.ts；M7-DD3：戰敗事件抽版本也用），這裡照舊匯出
export { allowedGenders, castForVersion, castOpen, genderFor, openVersions }

/**
 * 這件事件現在開得了嗎（導演挑候選、放行延後的與通知時用）：標籤沒被關掉，而且至少一個版本開得了。
 * 開不了的不進候選、排著的拿掉（和標籤被關掉一樣；改走 fallback 的只在事件視窗開的時候）。
 */
export const eventOpenable = (rules: Pick<SaveRules, 'contentOff'>, e: { tags?: readonly string[]; versions?: unknown; cast?: readonly CastLike[] }): boolean =>
  tagsAllowed(rules, e.tags) && openVersions(rules, e).length > 0

/**
 * 問 director.cast 的 spec：gen.gender 換成這一版、拿掉被關掉的之後的陣列；拿掉之後是空的（呼叫的人指定了版本，那一版的性別又全被關掉）就不帶 gender（放寬）。
 * 其餘原樣（不認得的鍵照舊交給回答的人）。不改傳進來的。
 */
export function castSpecFor(spec: Record<string, unknown>, version: string, rules: Pick<SaveRules, 'contentOff'>): Record<string, unknown> {
  if (!isRecord(spec.gen) || spec.gen.gender === undefined) return spec
  const { gender: raw, ...rest } = spec.gen
  const list = genderFor(raw, version)
  const left = list ? allowedGenders(rules, list) : []
  return { ...spec, gen: { ...rest, ...(left.length > 0 ? { gender: left } : {}) } }
}

/** gen 的格式（只看導演定的四個鍵；其餘交給回答的功能）。 */
function genProblems(gen: Record<string, unknown>, at: string): string[] {
  const p: string[] = []
  if (gen.gender !== undefined) {
    const g = gen.gender
    if (isRecord(g)) {
      const keys = Object.keys(g)
      if (keys.length === 0) p.push(`${at}.gender：照版本寫時至少要有一格（default、masc、yuri）`)
      for (const key of keys) {
        if (!(VERSION_IDS as readonly string[]).includes(key)) p.push(`${at}.gender.${key}：版本只有 ${VERSION_IDS.join('、')}`)
        else if (genderList(g[key]) === null) p.push(`${at}.gender.${key} 要是性別（${GENDER_IDS.join('、')}）或它們的陣列`)
      }
    } else if (genderList(g) === null) p.push(`${at}.gender 要是性別（${GENDER_IDS.join('、')}）、它們的陣列，或照版本寫的 { default?, masc?, yuri? }`)
  }
  if (gen.occupation !== undefined && !isText(gen.occupation)) p.push(`${at}.occupation 要是職業（一段文字）`)
  if (gen.wealth_min !== undefined && !(isSafeInt(gen.wealth_min) && gen.wealth_min >= 0 && gen.wealth_min <= WEALTH_MAX)) p.push(`${at}.wealth_min 要是 0～${WEALTH_MAX} 的整數`)
  if (gen.age !== undefined) {
    const a = gen.age
    const inAge = (n: unknown): n is number => isSafeInt(n) && n >= GEN_AGE[0] && n <= GEN_AGE[1]
    const ok = inAge(a) || (Array.isArray(a) && a.length === 2 && inAge(a[0]) && inAge(a[1]) && a[0] <= a[1])
    if (!ok) p.push(`${at}.age 要是 ${GEN_AGE[0]}～${GEN_AGE[1]} 的整數，或 [最少, 最多]（所有登場角色都是成年人）`)
  }
  return p
}

/**
 * cast 的 trigger 認得哪幾種：with 是觸發點 where 帶的人（打工帶的夥伴；導演自己答）；
 * employer 是觸發點 work 的那份工作的雇主（work 答 director.cast；M7-engine-H BO1；寫 employer_role 的工作是生成、固定留著的那一位，M7-small-6）。沒有人答就照臨時角色。
 */
export const CAST_TRIGGERS = ['with', 'employer'] as const

/** cast 的 pick 認得的鍵（M7-engine-I；dev/adr/0056 第二節）。 */
export const PICK_KEYS = ['roster', 'gate_waiting', 'relation_step', 'top_tag', 'party', 'otherwise'] as const
/** 關係線最多幾步（夥伴式模板是 $line_0～$line_3；留到 9） */
export const RELATION_STEP_MAX = 9

/** pick 的格式：至少一條挑人的規則；roster、gate_waiting 只寫 true；party 是 true 或 false；relation_step 是 true 或 0～9；top_tag 是軸的 id；otherwise 是固定 NPC 的 id。 */
export function pickProblems(v: unknown, at: string): string[] {
  if (!isRecord(v)) return [`${at} 要是 { roster?, gate_waiting?, relation_step?, top_tag?, party?, otherwise? }`]
  const p: string[] = []
  for (const key of Object.keys(v)) if (!(PICK_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key}：沒有這個鍵（可以寫：${PICK_KEYS.join('、')}）`)
  if (!['roster', 'gate_waiting', 'relation_step', 'top_tag', 'party'].some((key) => v[key] !== undefined)) p.push(`${at}：至少要寫一條挑人的規則（roster、gate_waiting、relation_step、top_tag、party）`)
  for (const key of ['roster', 'gate_waiting'] as const) if (v[key] !== undefined && v[key] !== true) p.push(`${at}.${key} 只能寫 true`)
  if (v.party !== undefined && typeof v.party !== 'boolean') p.push(`${at}.party 要是 true（同行的人）或 false（人在別處、來得了的）`)
  const step = v.relation_step
  if (step !== undefined && step !== true && !(isSafeInt(step) && step >= 0 && step <= RELATION_STEP_MAX)) p.push(`${at}.relation_step 要是 true（下一步是哪一步都可以）或 0～${RELATION_STEP_MAX} 的整數`)
  if (v.top_tag !== undefined && !(isText(v.top_tag) && /^[a-z][a-z0-9_]*$/.test(v.top_tag))) p.push(`${at}.top_tag 要是傾向的軸（relation、sense、body、costume）`)
  if (v.otherwise !== undefined && !isText(v.otherwise)) p.push(`${at}.otherwise 要是固定 NPC 的 id（都挑不到時用他）`)
  return p
}

/** 一位登場角色的格式（cast 與版本物件的 cast 共用）。 */
function castEntryProblems(c: unknown, at: string): string[] {
  if (!isRecord(c)) return [`${at}：要是 { role, npc? | known? | gen? | trigger?, pick?, carry? }`]
  const p: string[] = []
  if (typeof c.role !== 'string' || !/^[a-z][a-z0-9_]*$/.test(c.role) || c.role === 'pc') p.push(`${at}.role 要是代號（小寫英文，例：a、b、c、d；pc 是主角，不能用）`)
  if ([c.npc, c.known, c.gen, c.trigger].filter((x) => x !== undefined).length > 1) p.push(`${at}：npc、known、gen、trigger 只能寫一個`)
  if (c.trigger !== undefined && !(CAST_TRIGGERS as readonly unknown[]).includes(c.trigger)) p.push(`${at}.trigger 只能是 ${CAST_TRIGGERS.map((t) => `'${t}'`).join('、')}（觸發點帶的人：with 是打工帶的夥伴、employer 是那份工作的雇主）`)
  if (c.gen !== undefined) {
    if (!isRecord(c.gen)) p.push(`${at}.gen 要是 { kind?, faction?, gender?, occupation?, wealth_min?, age?, ... }`)
    else p.push(...genProblems(c.gen, `${at}.gen`))
  }
  if (c.pick !== undefined) {
    if (c.npc !== undefined || c.gen !== undefined || c.trigger !== undefined) p.push(`${at}.pick 只能單獨寫或和 known 一起寫（不和 npc、gen、trigger 一起）`)
    p.push(...pickProblems(c.pick, `${at}.pick`))
  }
  if (c.carry !== undefined && c.carry !== false) p.push(`${at}.carry 只能寫 false（chain 帶出來時不沿用前一件同名的人；沒寫是沿用）`)
  return p
}

/** 事件 cast 的格式（M2-event-run；M7-engine-A：上限 4、gen 的四個鍵；M7-engine-I：pick、carry）。 */
export function castProblems(list: unknown, at = 'cast'): string[] {
  if (list === undefined) return []
  if (!Array.isArray(list) || list.length > MAX_CAST) return [`${at} 要是登場角色的陣列（0～${MAX_CAST} 位）`]
  const p: string[] = []
  const roles = new Set<string>()
  list.forEach((c, i) => {
    p.push(...castEntryProblems(c, `${at}[${i}]`))
    if (!isRecord(c) || typeof c.role !== 'string') return
    if (roles.has(c.role)) p.push(`${at}[${i}].role：代號 ${c.role} 重複`)
    else roles.add(c.role)
  })
  return p
}

/**
 * 版本物件的 cast（M7-engine-I IM5）：每一位照同樣的格式、版本裡 role 不重複；和事件本身的合併之後最多 MAX_CAST 位。
 * base 是事件本身的 cast（格式另外驗）。
 */
export function versionCastProblems(base: unknown, version: string, over: unknown): string[] {
  const at = `versions.${version}.cast`
  if (!Array.isArray(over) || over.length === 0) return [`${at} 要是登場角色的陣列（同一個 role 整筆換掉，新的 role 接在後面）`]
  const p = castProblems(over, at)
  if (p.length > 0) return p
  const merged = castForVersion({ cast: Array.isArray(base) ? (base as Array<Record<string, unknown>>) : [], versions: { [version]: { cast: over } } }, version)
  if (merged.length > MAX_CAST) p.push(`${at}：和事件本身的 cast 合起來是 ${merged.length} 位，最多 ${MAX_CAST} 位`)
  return p
}
