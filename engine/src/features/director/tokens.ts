// L6 功能 director：觸發點帶來的代號（M6-data-seams 第 2 項；DATA 第 4 節「事件指觸發點的東西」）。
//
// 事件的效果與指示可以寫 $鍵，換成觸發這件事的觸發點 where 裡同一個鍵的字串值。最常用的是 $faction：
// 網內的觸發點（enter_floor、trace、pressure）帶這一趟的企業（netrun 填 where.faction），環礁與委託子網的事件用它寫「那家企業的敵對值」「那家的雜兵」。
//   觸發點 where { face: 'net', region: 'subnet', faction: 'starbelle', layer: '員工層' }
//   → 代號 { face: 'net', region: 'subnet', faction: 'starbelle', layer: '員工層' }
//   → 事件寫 { kind: 'hostility', key: '$faction', amount: 2 } 結算成 { kind: 'hostility', key: 'starbelle', amount: 2 }
// 登場角色（$a、$b、$pc）優先：同名時用角色。只收字串值、鍵是小寫英數與底線（數字與布林不當代號）。
// 代號跟著事件走：排隊（Queued.tokens）、開事件視窗（setup.tokens → OpenEvent.tokens）、chain 帶出來的下一件。
//
// 換不到（這件事不是從帶這個鍵的觸發點來的，例：測試直接開事件視窗）：
//   效果整筆略過（不擋選項：「那家企業的敵對值 +2」找不到那家就不加）；
//   戰鬥指示裡敵人的 faction 換成 none（「那家的雜兵」退成沒有勢力的雜兵）、指示自己的 faction 拿掉；指示裡別的還換不到的鍵原樣留著。

import type { Kernel } from '../../core'
import { isRecord } from '../../core'

export type Tokens = Record<string, string>

const TOKEN_KEY = /^[a-z][a-z0-9_]*$/
/** 整個字串剛好是一個代號（$faction、$a）：換過之後還是這個樣子就是換不到。句子裡夾著的 $（例：「$500」）不算。 */
const TOKEN_VALUE = /^\$[a-z][a-z0-9_]*$/

/** 這個值（整份結構往下找）還有沒有換不到的代號。 */
export const leftToken = (v: unknown): boolean => (typeof v === 'string' ? TOKEN_VALUE.test(v) : Array.isArray(v) ? v.some(leftToken) : isRecord(v) ? Object.values(v).some(leftToken) : false)

/** 觸發點的 where 裡可以當代號的（字串值、鍵是小寫英數與底線）；一個都沒有是 undefined。 */
export function tokensOf(where: unknown): Tokens | undefined {
  if (!isRecord(where)) return undefined
  const out: Tokens = {}
  for (const [key, v] of Object.entries(where)) if (TOKEN_KEY.test(key) && typeof v === 'string' && v.length > 0) out[key] = v
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * 登場角色 { trigger: 'with' } 要看這一次放行的觸發點帶的代號（打工帶的夥伴在 where.with）。事件視窗是同步開起來的，
 * 放行的那一刻把代號記在這裡、開完還原；director.cast 的回答（index.ts）讀它。掛點 director.cast 的 payload 之後若直接帶 tokens（run.ts），優先用那個。
 */
let casting: Tokens | undefined
export function withCastTokens<T>(tokens: Tokens | undefined, fn: () => T): T {
  const before = casting
  casting = tokens
  try { return fn() } finally { casting = before }
}
export const castTokens = (): Tokens | undefined => casting

/** 存檔裡的代號（排隊、開著的事件）讀回來：形狀不對當沒有。 */
export const readTokens = (raw: unknown): Tokens | undefined => (isRecord(raw) ? tokensOf(raw) : undefined)

/** 代號 → 給句子用的名字：值是勢力的 id 就用勢力的名字，其餘原樣。 */
export function tokenNames(k: Pick<Kernel, 'content'>, tokens: Tokens | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  const factions = k.content.hasKind('faction')
  for (const [key, v] of Object.entries(tokens ?? {})) {
    const f = factions ? k.content.get<{ id: string; name?: unknown }>('faction', v) : undefined
    out[key] = f && typeof f.name === 'string' && f.name ? f.name : v
  }
  return out
}

/** 戰鬥指示裡換不到的代號：敵人的 faction 換成 none、指示自己的 faction 拿掉。 */
function settleFight(d: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...d }
  if (leftToken(out.faction)) delete out.faction
  if (Array.isArray(out.foes)) out.foes = out.foes.map((f) => (isRecord(f) && leftToken(f.faction) ? { ...f, faction: 'none' } : f))
  return out
}

/**
 * 換過代號之後還換不到的：效果整筆略過，戰鬥指示退成沒有勢力（見檔頭）。isDirective 由呼叫的人給（指示的判斷在 body.ts）；
 * feed、later（接縫）不在這裡處理（句子裡的代號換名字、整個值是代號的照舊留著，見 seams.ts 的 fillSeam）。
 */
export function settleTokens(list: Array<Record<string, unknown>>, isDirective: (e: Record<string, unknown>) => boolean, isSeam: (e: unknown) => boolean): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  for (const e of list) {
    if (isSeam(e) || !leftToken(e)) out.push(e)
    else if (isDirective(e)) out.push(e.kind === 'fight' ? settleFight(e) : e)
  }
  return out
}
