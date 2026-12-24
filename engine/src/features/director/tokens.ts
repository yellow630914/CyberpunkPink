// L6 功能 director：觸發點帶來的代號（M6-data-seams 第 2 項；DATA 第 4 節「事件指觸發點的東西」）。
//
// 事件的效果與指示可以寫 $鍵，換成觸發這件事的觸發點 where 裡同一個鍵的字串值。最常用的是 $faction：
// 網內的觸發點（enter_floor、trace、pressure）帶這一趟的企業（netrun 填 where.faction），環礁與委託子網的事件用它寫「那家企業的敵對值」「那家的雜兵」。
//   觸發點 where { face: 'net', region: 'subnet', faction: 'starbelle', layer: '員工層' }
//   → 代號 { face: 'net', region: 'subnet', faction: 'starbelle', layer: '員工層' }
//   → 事件寫 { kind: 'hostility', key: '$faction', amount: 2 } 結算成 { kind: 'hostility', key: 'starbelle', amount: 2 }
// 登場角色（$a～$d、$pc）優先：同名時用角色。結尾的 _$鍵（`ntr_kuga_accept_$a`）也換（核心 fillPlaceholders；M7-engine-A）。只收字串值、鍵是小寫英數與底線（數字與布林不當代號）。
// 代號跟著事件走：排隊（Queued.tokens）、開事件視窗（setup.tokens → OpenEvent.tokens）、chain 帶出來的下一件。
//
// 換不到（這件事不是從帶這個鍵的觸發點來的，例：測試直接開事件視窗）：
//   效果整筆略過（不擋選項：「那家企業的敵對值 +2」找不到那家就不加）；
//   戰鬥指示裡敵人的 faction 換成 none（「那家的雜兵」退成沒有勢力的雜兵）、指示自己的 faction 拿掉；指示裡別的還換不到的鍵原樣留著。

import type { GameState, Kernel } from '../../core'
import { isRecord, usesPlaceholder } from '../../core'
import { NEUTRAL_PRONOUN } from './seams'

export type Tokens = Record<string, string>

/**
 * 這個 id 不是勢力（fix-v014 L3）：none 是「沒有勢力」；館方的標籤（迷宮館的 maze：查不到這個勢力，敵人的 culture 寫它）只拿來挑敵人。
 * 其餘照寫的（世界包自己加的勢力、別人寫的名字都認）。
 */
const notFaction = (k: Pick<Kernel, 'content'>, id: string): boolean => id === 'none'
  || (k.content.hasKind('faction') && k.content.get('faction', id) === undefined && k.content.hasKind('enemy') && k.content.list<{ id: string; culture?: unknown }>('enemy').some((e) => e.culture === id))

/**
 * 效果用的代號（fix-v014 L3）：$faction 帶來的不是勢力（目標寫 none 的委託、迷宮館與簾後館的一趟）就當作換不到——那一筆效果略過，不是整個選項做不成。
 * 戰鬥指示照原本的代號換（館方的標籤挑得到館方的敵人），見 run.ts 的 fightIds。
 */
export function effectTokens(k: Pick<Kernel, 'content'>, tokens: Tokens | undefined): Tokens {
  const { faction, ...rest } = tokens ?? {}
  return faction !== undefined && !notFaction(k, faction) ? { ...rest, faction } : rest
}

const TOKEN_KEY = /^[a-z][a-z0-9_]*$/
/**
 * 這個值（整份結構往下找）還有沒有換不到的代號：整個字串剛好是一個代號（$faction、$a），或結尾是 _$鍵（旗標名「每個人一份」；物件的鍵也算；M7-engine-A）。
 * 換過之後還是這個樣子就是換不到。句子裡夾著的 $（例：「$500」）不算。
 */
export const leftToken = (v: unknown): boolean => usesPlaceholder(v)

/** 觸發點的 where 裡可以當代號的（字串值、鍵是小寫英數與底線）；一個都沒有是 undefined。 */
export function tokensOf(where: unknown): Tokens | undefined {
  if (!isRecord(where)) return undefined
  const out: Tokens = {}
  for (const [key, v] of Object.entries(where)) if (TOKEN_KEY.test(key) && typeof v === 'string' && v.length > 0) out[key] = v
  return Object.keys(out).length > 0 ? out : undefined
}

/** 存檔裡的代號（排隊、開著的事件）讀回來：形狀不對當沒有。 */
export const readTokens = (raw: unknown): Tokens | undefined => (isRecord(raw) ? tokensOf(raw) : undefined)

/**
 * 代號 → 給句子用的名字：值是勢力的 id 用勢力的名字；給了 state 而且值是在場角色的 id 用角色的名字（M7-engine-H BN14：$a 綁到持約人）；
 * 區、特殊地圖的 id 用內容的名字（BN1：stage 的 where 帶 district、map）；屬性代號 <代號>.quest 用任務線的標題（M7-small-3）；其餘原樣。
 */
export function tokenNames(k: Pick<Kernel, 'content'>, tokens: Tokens | undefined, state?: Pick<GameState, 'actors'>): Record<string, string> {
  const out: Record<string, string> = {}
  const named = (kind: string, id: string): string | undefined => {
    const e = k.content.hasKind(kind) ? k.content.get<{ id: string; name?: unknown }>(kind, id) : undefined
    return e && typeof e.name === 'string' && e.name ? e.name : undefined
  }
  // 屬性代號 $a.quest（M7-small-3）：值是任務線的 id，給句子用它的標題（quest 的 title；沒有載入或沒寫照 id）
  const questTitle = (id: string): string | undefined => {
    const e = k.content.hasKind('quest') ? k.content.get<{ id: string; title?: unknown }>('quest', id) : undefined
    return e && typeof e.title === 'string' && e.title ? e.title : undefined
  }
  for (const [key, v] of Object.entries(tokens ?? {})) {
    if (key.endsWith('.quest')) { out[key] = questTitle(v) ?? v; continue }
    // 不是勢力的（none、館方的標籤）不把代號寫給玩家看
    if (key === 'faction' && notFaction(k, v)) { out[key] = NEUTRAL_PRONOUN; continue }
    const actor = state?.actors[v]
    out[key] = named('faction', v) ?? (actor?.name || undefined) ?? (key === 'district' ? named('district', v) : key === 'map' ? named('special_map', v) : undefined) ?? v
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
