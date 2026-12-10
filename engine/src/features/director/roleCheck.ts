// L6 功能 director：事件用到的 `$a`～`$d` 在那個版本有沒有人（0e4；0dx 的引擎端）。
//
// 為什麼要查：事件開起來時只有「這一版合併後的 cast」與「chain 前一件帶過來的人」換得到 `$角色`（run.ts 的 resolveCast）。
// 其餘的 `$a`：效果整筆略過，場景（adult_scene.circles）被 scene 拒絕「找不到對象（$a）」，事件關不掉（0dx 的 E2）。
// 載入之後（Feature.ready）查一次，寫出是哪一件、哪一版、哪一處；只在文字裡用到的只是畫面上留著「$a」，算警告（Feature.warnings）。
//
// 一件事件的一個版本「有人」的角色：
//   - 這一版合併後的 cast（castForVersion：版本的 cast 照 role 蓋事件本身的、新的接在後面；{ trigger: 'with' | 'employer' } 的也是 cast 的一位）；
//   - 範圍 contract 的 `$a`：觸發點綁的對方（director.bind，contract/bind.ts；EVENTS 第 4.5 節「代號」；觸發點 where.npc 也是他）；
//   - chain 前一件帶得到的：指到它的每一條 chain（每件前一件的每個版本）各自帶得到的角色取交集，連它們自己沿用的也算；
//     沒有任何事件 chain 到它就只有自己的 cast（chain_only 的事件沒有前一件時，用到的角色全部要自己有 cast）。
// 只看 `$a`～`$d`：`$faction`、`$with`、`$employer`、`$caller` 等是觸發點的代號（tokens.ts），不在這裡查。
//
// 查的範圍：資料裡的事件（event）與戰敗事件（defeat_event；兩邊都開事件視窗、chain 帶人的規則一樣）。
// 戰敗事件沒有別的功能供應 `$d`（來救你的人）：轉換器在 cast 補 `{ role: d, known: { stage: familiar } }`，這裡照 cast 查。
// 這是格式檢查，不看內容寫了什麼（最高準則）；玩家的世界包照既有的載入檢查處理（逐筆剔除，不另外擋）。
//
// 邏輯與 tools/import/lib/ev_roles.py 的 scan() 同一套；差別：用引擎自己的 resolveBody 解開 inherit／swap／patch，
// 每個版本看的是真的會開出來的內容；chain 的邊精確到「哪一件的哪一版」。

import type { ContentEntry, Kernel } from '../../core'
import { castForVersion, isRecord } from '../../core'
import type { EventBodyFields, ResolvedBody } from './body'
import { resolveBody } from './body'
import { EVENT_KIND } from './model'

/** 戰敗事件的內容種類（features/defeat 的 KIND；功能之間不能 import，這裡只認名字，同 quest/check.ts 的作法）。 */
const DEFEAT_KIND = 'defeat_event'
/** 查的代號：登場角色的慣例代號。 */
const ROLES: ReadonlySet<string> = new Set(['a', 'b', 'c', 'd'])
/** 同 body.ts 的 ROLE_TOKEN：引擎怎麼認 `$代號`（`$a你` 是 a、`$ab` 是 ab、`$a.faction` 是 a、結尾的 `_$a` 也算）。 */
const ROLE_TOKEN = /\$([a-z][a-z0-9_]*)/g
/** 這些欄位的字串是給人看的字（換不到只是沒換成名字，不會讓效果略過或場景被拒）。 */
const TEXT_KEYS: ReadonlySet<string> = new Set(['text', 'name', 'label', 'desc', 'show_locked'])

interface Use {
  role: string
  path: string
  /** 只是文字（text 這類欄位） */
  text: boolean
}

interface Node {
  key: string
  kind: string
  id: string
  entry: EventBodyFields
  /** 有幾個版本（沒分版本的只有 default） */
  versions: string[]
  /** 分版本的事件說「X 版」，沒分的不說 */
  named: boolean
  /** 引擎自己供應的角色（範圍 contract 的 $a） */
  supplied: ReadonlySet<string>
  /** 每個版本解開之後的內文；解不開的是 null（別處的檢查會報，這裡略過） */
  bodies: Map<string, ResolvedBody | null>
}

export interface RoleCheck {
  /** 非文字的用法（效果、條件、需求、場景對象）換不到人：載入錯誤，訊息開頭是「kind/id：」 */
  errors: string[]
  /** 只在文字裡用到、卻沒有人的 `$角色` */
  warnings: string[]
}

/** 戰敗事件轉成事件的格式（照 defeat/body.ts 的 normalVersion、inlineEvent：舊寫法 effects 是一段一個選項；沒有 default 的用第一個版本頂著；requires 戰敗不看）。 */
function defeatAsEvent(e: Record<string, unknown>): EventBodyFields {
  const versions: Record<string, Record<string, unknown>> = {}
  for (const [vid, v] of Object.entries(isRecord(e.versions) ? e.versions : {})) {
    if (!isRecord(v)) continue
    const out: Record<string, unknown> = {}
    if (typeof v.text === 'string') out.text = v.text
    if (Array.isArray(v.stages)) out.stages = v.stages
    else if (Array.isArray(v.options)) out.options = v.options
    else if (Array.isArray(v.effects)) out.stages = [{ options: [{ id: 'o1', text: '', outcomes: { any: v.effects } }] }]
    if (Array.isArray(v.cast)) out.cast = v.cast
    versions[vid] = out
  }
  const first = Object.values(versions)[0]
  if (versions.default === undefined && first) versions.default = first
  return { id: String(e.id), versions, ...(Array.isArray(e.cast) ? { cast: e.cast } : {}) } as unknown as EventBodyFields
}

function nodeOf(kind: string, raw: Record<string, unknown>): Node | null {
  if (raw.blocking === false) return null
  const entry = kind === DEFEAT_KIND ? defeatAsEvent(raw) : (raw as unknown as EventBodyFields)
  const versions = isRecord(entry.versions) ? Object.keys(entry.versions).filter((v) => isRecord((entry.versions as Record<string, unknown>)[v])) : ['default']
  const bodies = new Map<string, ResolvedBody | null>()
  for (const v of versions) {
    const body = resolveBody(entry, v)
    bodies.set(v, typeof body === 'string' ? null : body)
  }
  return {
    key: `${kind}/${String(raw.id)}`, kind, id: String(raw.id), entry, versions, named: isRecord(entry.versions), bodies,
    supplied: new Set(kind === EVENT_KIND && raw.scope === 'contract' ? ['a'] : []),
  }
}

/** 這一版合併後的 cast 的角色。 */
const castRoles = (n: Node, ver: string): Set<string> =>
  new Set(castForVersion(n.entry as { cast?: Array<{ role?: unknown }>; versions?: unknown }, ver).flatMap((c) => (isRecord(c) && typeof c.role === 'string' ? [c.role] : [])))

/** 一份內文裡 chain 指到的事件 id。 */
function chainTargets(x: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(x)) for (const v of x) chainTargets(v, out)
  else if (isRecord(x)) {
    if (x.kind === 'chain' && typeof x.event === 'string') out.add(x.event)
    for (const v of Object.values(x)) chainTargets(v, out)
  }
  return out
}

/** 這一版用到的 `$a`～`$d`：開頭與每一段的正文（文字）、每個選項整個（效果、條件、場景對象；選項自己的字是文字）、事件與這一版的 requires、事件寫的 feed／later。 */
function usesOf(n: Node, ver: string, body: ResolvedBody): Use[] {
  const out: Use[] = []
  const str = (s: unknown, path: string, text: boolean): void => {
    if (typeof s !== 'string') return // 壞資料交給格式檢查回報，這裡不丟例外
    for (const m of s.matchAll(ROLE_TOKEN)) if (ROLES.has(m[1]!)) out.push({ role: m[1]!, path, text })
  }
  const walk = (x: unknown, path: string, key: string): void => {
    if (typeof x === 'string') str(x, path, TEXT_KEYS.has(key))
    else if (Array.isArray(x)) x.forEach((v, i) => walk(v, `${path}[${i}]`, key))
    else if (isRecord(x)) for (const [k2, v] of Object.entries(x)) walk(v, path ? `${path}.${k2}` : k2, k2)
  }
  str(body.text, 'text', true)
  body.stages.forEach((s, i) => {
    str(s.text, `stages[${i}].text`, true)
    if (Array.isArray(s.options)) s.options.forEach((o, j) => walk(o, `stages[${i}].options[${j}]`, ''))
  })
  const e = n.entry
  walk(e.requires, 'requires', '')
  const v = isRecord(e.versions) ? e.versions[ver as keyof typeof e.versions] : undefined
  if (isRecord(v)) walk(v.requires, `versions.${ver}.requires`, '')
  walk(e.feed, 'feed', '')
  walk(e.later, 'later', '')
  return out
}

/**
 * 檢查一批事件（純函式；測試也用）。nodes 的 id 查 chain 的對象：資料裡的事件優先，其次戰敗事件（同 chainTargetOf 的順序）。
 */
function check(nodes: Node[]): RoleCheck {
  const byId = new Map<string, Node>()
  for (const n of [...nodes].reverse()) byId.set(n.id, n) // 後面的先放、前面的蓋掉：event（先列）優先於 defeat_event
  // 每一件被 chain 指到的所有邊：從哪一件的哪一版來
  const incoming = new Map<string, Array<{ from: Node; version: string }>>()
  for (const n of nodes) {
    for (const [ver, body] of n.bodies) {
      if (!body) continue
      for (const target of chainTargets(body.stages)) {
        const t = byId.get(target)
        if (!t || t === n) continue
        incoming.set(t.key, [...(incoming.get(t.key) ?? []), { from: n, version: ver }])
      }
    }
  }
  const memo = new Map<string, Set<string>>()
  const avail = (n: Node, ver: string, stack: readonly string[]): Set<string> => {
    const key = `${n.key}@${ver}`
    const hit = memo.get(key)
    if (hit) return hit
    const got = new Set([...castRoles(n, ver), ...n.supplied])
    if (stack.includes(key)) return got
    const edges = incoming.get(n.key) ?? []
    if (edges.length > 0) {
      // 前一件的那一版盡量照同名的版本帶下來（run.ts 的 prefer_version）；對不上的版本（這件沒有那一版）哪一版都可能，不排除
      const same = edges.filter((x) => x.version === ver || !n.versions.includes(x.version))
      const sets = (same.length > 0 ? same : edges).map((x) => avail(x.from, x.version, [...stack, key]))
      for (const r of sets.reduce((acc, s) => new Set([...acc].filter((x) => s.has(x))))) got.add(r)
    }
    memo.set(key, got)
    return got
  }

  const errors: string[] = []
  const warnings: string[] = []
  for (const n of nodes) {
    for (const ver of n.versions) {
      const body = n.bodies.get(ver)
      if (!body) continue
      const have = avail(n, ver, [])
      const missing = usesOf(n, ver, body).filter((u) => !have.has(u.role))
      if (missing.length === 0) continue
      const at = n.named ? `${ver} 版` : ''
      const from = [...new Set((incoming.get(n.key) ?? []).map((x) => x.from.id))].sort()
      const hint = from.length > 0 ? `，chain 前一件（${from.join('、')}）也沒有每一件都帶來` : ''
      for (const role of [...new Set(missing.map((u) => u.role))].sort()) {
        const mine = missing.filter((u) => u.role === role)
        const hard = mine.filter((u) => !u.text)
        const first = (hard[0] ?? mine[0])!
        const times = (hard.length > 0 ? hard : mine).length
        const where = `${first.path}${times > 1 ? ` 等 ${times} 處` : ''}`
        if (hard.length > 0) {
          errors.push(`${n.key}：${at}${where} 用到 $${role}，可是這一版的 cast 沒有 ${role}${hint}（效果會整筆略過、場景會被拒「找不到對象」；要在 cast 或這一版的 cast 寫 { role: '${role}', ... }）`)
        } else {
          warnings.push(`${n.key}：${at}文字（${where}）寫了 $${role}，可是這一版的 cast 沒有 ${role}${hint}（只在文字裡，畫面上會直接留著「$${role}」；不擋載入）`)
        }
      }
    }
  }
  return { errors, warnings }
}

/** 載入之後的檢查：資料裡的事件與戰敗事件（有這個種類才查）。一件的檢查丟錯只算那一件的問題。 */
export function eventRoleCheck(k: Kernel): RoleCheck {
  const nodes: Node[] = []
  const errors: string[] = []
  for (const kind of [EVENT_KIND, DEFEAT_KIND]) {
    if (!k.content.hasKind(kind)) continue
    for (const raw of k.content.list<ContentEntry & Record<string, unknown>>(kind)) {
      try {
        const n = nodeOf(kind, raw)
        if (n) nodes.push(n)
      } catch (err) {
        errors.push(`${kind}/${String(raw.id)}：檢查登場角色時出錯了（${err instanceof Error ? err.message : String(err)}）；這是引擎的問題，不是內容寫錯`)
      }
    }
  }
  const r = check(nodes)
  return { errors: [...errors, ...r.errors], warnings: r.warnings }
}
