// L6 功能 cyberware 的保養費（CRAFTING 8.1「生體件要養」；DOWNTIME 5.1 表第 4 項「生體件營養劑（每件 40）」；FIXER 第 4 節；dev/work/0es-part-traits.md）。
//
//   bill.collect  主角身上每一件有要保養的零件（特性 upkeep）的義體各一行（id cyber_upkeep.<uid>、order 4、扣帳戶）：<義體名>保養。
//                 金額：設計圖自己寫了 upkeep_weekly（ITEMS 3.1 表「每週營養劑 N」；CRAFTING 14 節的資料樣子）就是整件的金額；沒寫的才數零件：
//                 每個要保養的零件按材質各收規則表 upkeep_weekly（生體 40、機械 0）的合計（0if：設計圖寫的取代零件合計，不是再加上去，免得雙算）。金額是 0 的不出。
//                 休養中、被鎖住的照收（養著它才長得好、才能撐到解鎖）。
//   bill.settled  （和訂閱的結算接在一起、一次寫）沒付成的：那一件的 upkeep 紀錄 { owed 加沒付的、missed 加 1 }；玩家停掉的不算欠、只記 missed +1；寬限中的不動；付清的把紀錄清掉。
//                 DOWNTIME 5.1 寫「沒付：成熟度 −1，連兩週降一級」、CRAFTING 8.1 寫「斷了會萎縮」：引擎還沒有生體件的成熟度，後果現在只記欠款與連續幾週（dev/work/0es-part-traits.md）。
// 掛點 bill.collect、bill.settled 是 features/bills 宣告的：這裡只認名字與格式（lock.ts 的 installLockHooks 一起掛）。

import type { BlueprintEntry, GameState, Kernel } from '../../core'
import { productOf } from '../../core'
import type { CyberPiece } from './model'
import { cyberOf, cyberRules } from './model'
import { pieceName, subscriptionPieces, writePieces } from './lock'

export const OWNER = 'cyberware'
export const UPKEEP_TRAIT = 'upkeep'
export const UPKEEP_PREFIX = 'cyber_upkeep.'
/** 帳單項目的順序：DOWNTIME 5.1 節那張表的第 4 項（生體件營養劑） */
export const UPKEEP_ORDER = 4

/** 一件義體每週的保養費與組成（要保養的零件有幾個、每個多少；設計圖寫了金額時 fixed 是整件的金額、零件數是 0）。 */
export interface UpkeepCost {
  amount: number
  bio: number
  mech: number
  /** 設計圖自己寫的 upkeep_weekly（寫了就是整件的金額，bio、mech 都是 0；沒寫是 0） */
  fixed: number
}

export function upkeepCost(k: Kernel, piece: CyberPiece): UpkeepCost {
  const none: UpkeepCost = { amount: 0, bio: 0, mech: 0, fixed: 0 }
  if (piece.kind_of === 'deck') return none
  const info = productOf(k.content, piece.bp, piece)
  if (!info) return none
  // 設計圖寫了每週的保養費：那就是整件的金額（甲殼背甲的甲殼零件沒有 upkeep 特性，數零件會是 0）
  const written = (info.bp as BlueprintEntry).upkeep_weekly
  if (typeof written === 'number') return { amount: written, bio: 0, mech: 0, fixed: written }
  const rates = cyberRules(k).upkeep_weekly
  let bio = 0
  let mech = 0
  for (const { part } of info.parts) {
    if (!part.traits?.includes(UPKEEP_TRAIT)) continue
    if (part.material === 'bio') bio++
    else mech++
  }
  return { amount: bio * rates.bio + mech * rates.mech, bio, mech, fixed: 0 }
}

interface UpkeepLine {
  id: string
  name: string
  kind: 'due'
  amount: number
  order: number
  pay: 'cred'
  detail: string
}

/** 式子（帳單旁邊「?」的提示）：要保養的零件各幾個、每個多少。 */
function detailOf(k: Kernel, c: UpkeepCost): string {
  const rates = cyberRules(k).upkeep_weekly
  const parts: string[] = []
  if (c.bio > 0 && rates.bio > 0) parts.push(`生體零件 ${c.bio} 個 × ${rates.bio}`)
  if (c.mech > 0 && rates.mech > 0) parts.push(`機械零件 ${c.mech} 個 × ${rates.mech}`)
  if (c.fixed > 0) parts.push(`這件的營養劑與保養 ${c.fixed}`)
  return `每週的營養劑與保養：${parts.join(' ＋ ')}`
}

/** 主角身上要保養的義體，每一件一行。 */
export function upkeepLines(k: Kernel, state: GameState): Array<UpkeepLine & { uid: string }> {
  const pc = state.pc
  if (!pc || !state.actors[pc]) return []
  const out: Array<UpkeepLine & { uid: string }> = []
  for (const piece of cyberOf(state, pc)) {
    const cost = upkeepCost(k, piece)
    if (cost.amount <= 0) continue
    out.push({ uid: piece.uid, id: `${UPKEEP_PREFIX}${piece.uid}`, name: `${pieceName(k, piece)}保養`, kind: 'due', amount: cost.amount, order: UPKEEP_ORDER, pay: 'cred', detail: detailOf(k, cost) })
  }
  return out
}

interface SettledLine {
  id: string
  owner: string
  kind: string
  paid: number
  unpaid: number
  skipped?: true
  why?: string
}

/** 結算完：沒付成的記欠款與連續沒養的週數，付清的清掉。給身上的義體，回傳改過的（沒有要改的是 null）。 */
export function upkeepPieces(pieces: readonly CyberPiece[], lines: readonly SettledLine[]): CyberPiece[] | null {
  const mine = new Map(lines.filter((l) => l.owner === OWNER && l.kind === 'due' && l.id.startsWith(UPKEEP_PREFIX)).map((l) => [l.id, l]))
  if (mine.size === 0) return null
  let touched = false
  const next = pieces.map((piece) => {
    const line = mine.get(`${UPKEEP_PREFIX}${piece.uid}`)
    if (!line) return piece
    const old = piece.upkeep ?? { owed: 0, missed: 0 }
    let upkeep: { owed: number; missed: number } | undefined
    if (line.skipped) {
      // 寬限中：不動。玩家停掉的：不算欠，但這一週沒養
      if (line.why !== 'stopped') return piece
      upkeep = { owed: old.owed, missed: old.missed + 1 }
    } else if (line.unpaid > 0) upkeep = { owed: old.owed + line.unpaid, missed: old.missed + 1 }
    if (upkeep === undefined && piece.upkeep === undefined) return piece
    touched = true
    const { upkeep: _u, ...rest } = piece
    void _u
    return (upkeep ? { ...rest, upkeep } : rest) as CyberPiece
  })
  return touched ? next : null
}

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

/** 掛上掛點 bill.collect、bill.settled（features/bills 宣告的：這裡只認名字與格式）。 */
export function installUpkeepHooks(k: Kernel): void {
  const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
  on('bill.collect', OWNER, (({ state }: { state: GameState }) => {
    const lines = upkeepLines(k, state).map(({ uid: _uid, ...line }) => ({ ...line, owner: OWNER }))
    return lines.length > 0 ? lines : undefined
  }) as never)
  // 訂閱（lock.ts）與保養接在一起、一次寫：兩邊各自寫整份義體，分開寫後面的會蓋掉前面的
  on('bill.settled', OWNER, (({ state, lines }: { state: GameState; lines: SettledLine[] }) => {
    const pc = state.pc
    if (!pc || !state.actors[pc]) return undefined
    const pieces = cyberOf(state, pc)
    const sub = subscriptionPieces(pieces, lines)
    const up = upkeepPieces(sub ?? pieces, lines)
    const next = up ?? sub
    return next ? [writePieces(state, pc, next)] : undefined
  }) as never)
}
