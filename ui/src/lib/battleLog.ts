import type { LogBeat } from './netView'
import { logBeats } from './netView'

/**
 * 戰鬥紀錄的整理（UI-BATTLE-TOKEN-1；M7-DD4 的「之後要接的」）：純函式，不寫規則、不擲骰。
 * 三件事：
 *  1. 代幣操作的六種拍子分類（偷取、反轉、引爆、打不到；UI-BATTLE-TOKEN-2 加護衛的「擋下」、潛行等的「解除」）：照引擎寫在拍子裡的 tag 與 data 認，字是引擎的。
 *  2. 回合開始的發作（流血、燃燒、感載持續傷害……）排在「輪到某某」之後：引擎先發作、再記「輪到」，畫面把「輪到」提到前面，發作屬於新的回合。
 *     認的是引擎寫在拍子裡的 data.turnStart: true（M7-DD7 的 UT1），不看文字。
 *  3. 被護衛擋下的那一擊：護衛那一拍後面緊接的命中或落空，標「被 X 擋下」。
 */

/**
 * 代幣操作的拍子：steal 偷取、flip 反轉、detonate 引爆（結束那一拍與接著的扣血）、unreachable 打不到（落空的反擊）、
 * guard 護衛擋下（替人挨這一擊）、broken 解除（做了某件事就結束：潛行打出一擊、行動的標籤；和自然到期分開）
 */
export type TokenBeatKind = 'steal' | 'flip' | 'detonate' | 'unreachable' | 'guard' | 'broken'

export const TOKEN_BEAT_NAME: Record<TokenBeatKind, string> = { steal: '偷取', flip: '反轉', detonate: '引爆', unreachable: '打不到', guard: '擋下', broken: '解除' }
/** 解除的是潛行（狀態帶 stealth 旗標）時標籤寫「現形」 */
export const BROKEN_STEALTH_NAME = '現形'

/**
 * 一拍是不是代幣操作：
 * 偷取＝tag status 而 data.stolen；反轉＝tag status 而 data.flipped（反轉之後的名字）；引爆＝tag status.end 而 data.detonate，與緊接的 tag damage 而 data.detonate；
 * 打不到＝沒有 tag、data.unreachable（原因）、data.reaction（反應裡的攻擊）；
 * 擋下＝tag status 而 data.guard（護衛的人；data.target 是被保護的人、data.charges 剩幾次）；解除＝tag status.end 而 data.broken（對到的字）。都不是回傳 null。
 */
export function tokenBeat(b: { tag?: string; data?: Record<string, unknown> }): TokenBeatKind | null {
  const d = b.data
  if (!d) return null
  if (b.tag === 'status') {
    if (d.stolen === true) return 'steal'
    if (d.flipped !== undefined) return 'flip'
    if (typeof d.guard === 'string') return 'guard'
    return null
  }
  if (b.tag === 'status.end' && d.broken !== undefined) return 'broken'
  if ((b.tag === 'status.end' || b.tag === 'damage') && d.detonate !== undefined && d.detonate !== false) return 'detonate'
  if (!b.tag && d.unreachable !== undefined) return 'unreachable'
  return null
}

/** 紀錄的一行（畫面用）：文字、樣式、圖示、代幣操作的種類與標籤字、是不是回合開始的發作（屬於哪個單位的回合）、被護衛擋下的那一擊 */
export interface LogLine extends LogBeat {
  token: TokenBeatKind | null
  /** 代幣操作的標籤字（TOKEN_BEAT_NAME；解除潛行寫「現形」） */
  tokenName?: string
  /** 這一拍是 turnStart 單位的回合開始時發作的（已經排在他的「輪到」之後） */
  turnStart?: string
  /** 這一擊被護衛擋下：from 是原本的目標、to 是替他挨的人（引擎的 AttackResult.guard；從前一拍的護衛拍子接起來，見 logLines） */
  guard?: { from: string; to: string }
}

/**
 * 這一拍是不是「回合開始的發作」：引擎在回合開始的發作（數字的扣血、每回合感載、load_dot、on_turn_start 與它做出來的事）
 * 記的每一拍都帶 data.turnStart: true（M7-DD7 的 UT1）；「輪到」與到期的拍不帶。不看文字。
 */
const isTurnStartBeat = (b: LogBeat): boolean => b.data?.turnStart === true
/** 退出戰場的拍（引擎 run.ts 的 leave）：target 是退出的人 */
const OUT_TAGS: ReadonlySet<string> = new Set(['down', 'subdue', 'surrender', 'flee', 'jack_out', 'pin', 'leave'])

/** logLines 的選用資料：名字（單位 id → 名字）、狀態的旗標（狀態 id → 旗標；解除的是潛行時標「現形」） */
export interface LogLinesOpts {
  nameOf?: (unit: string) => string | undefined
  flagsOf?: (status: string) => readonly string[] | undefined
}

/**
 * 一份報告的拍子整理成紀錄的行：先照 logBeats 併狀態的「發動」，再把每個「輪到某某」（與「失去這一回合」）前面屬於他的回合開始發作，
 * 移到「輪到」之後，並標 turnStart。回合分隔（round）、別人的行動、別人的發作不動。
 * 護衛的拍子（token guard）後面緊接的同一個攻擊的人打向護衛的人的命中或落空，標 guard 並在字後補「（本來打 X，被 Y 擋下）」。
 */
export function logLines(timeline: ReadonlyArray<{ text: string; tag?: string; data?: Record<string, unknown> }>, opts: LogLinesOpts = {}): LogLine[] {
  const nm = (id: string): string => opts.nameOf?.(id) ?? id
  const beats: LogLine[] = logBeats(timeline).map((b) => {
    const token = tokenBeat(b)
    const status = typeof b.data?.status === 'string' ? b.data.status : undefined
    const stealth = token === 'broken' && status !== undefined && (opts.flagsOf?.(status) ?? []).includes('stealth')
    return { ...b, token, ...(token ? { tokenName: stealth ? BROKEN_STEALTH_NAME : TOKEN_BEAT_NAME[token] } : {}) }
  })
  // 被分成代幣操作的拍子，不要再套「新上身的狀態」的樣式
  for (const b of beats) if (b.token) b.status = null
  // 護衛擋下的那一擊（UT2-1）：命中、落空那一拍自己帶 data.guard（原本的目標；data.target 是替他挨的人）。
  // 只認 hit／crit／miss：護衛那一拍（tag status）的 data.guard 是護衛的人，意思不同。
  for (const b of beats) {
    if ((b.tag !== 'hit' && b.tag !== 'crit' && b.tag !== 'miss') || typeof b.data?.guard !== 'string' || typeof b.data.target !== 'string') continue
    b.guard = { from: b.data.guard, to: b.data.target }
    b.text = `${b.text}（本來打${nm(b.data.guard)}，被${nm(b.data.target)}擋下）`
  }
  // 退路：命中、落空那一拍沒帶 data.guard 時，緊接護衛那一拍的命中或落空（同一個攻擊的人、打的是護衛的人）
  for (let i = 0; i + 1 < beats.length; i++) {
    const g = beats[i]!
    if (g.token !== 'guard') continue
    const hit = beats[i + 1]!
    if (hit.guard) continue
    const gd = g.data!
    if ((hit.tag !== 'hit' && hit.tag !== 'crit' && hit.tag !== 'miss') || hit.data?.attacker !== gd.attacker || hit.data?.target !== gd.guard) continue
    hit.guard = { from: String(gd.target), to: String(gd.guard) }
    hit.text = `${hit.text}（本來打${nm(String(gd.target))}，被${nm(String(gd.guard))}擋下）`
  }
  for (let i = 0; i < beats.length; i++) {
    const head = beats[i]!
    if (head.tag !== 'turn' && head.tag !== 'turn.skip') continue
    const unit = head.data?.unit
    if (typeof unit !== 'string') continue
    // 往前收屬於他的發作。停在：已經排給別人的；在自己回合開始時退出的另一個人（他沒有「輪到」那一拍）的
    const open = (b: LogLine): boolean => isTurnStartBeat(b) && b.turnStart === undefined
    let from = i
    const gone = new Set<unknown>()
    for (let j = i - 1; j >= 0 && open(beats[j]!); j--) {
      const d = beats[j]!.data!
      if (OUT_TAGS.has(beats[j]!.tag ?? '') && d.target !== unit) gone.add(d.target)
    }
    while (from > 0 && open(beats[from - 1]!) && !gone.has(beats[from - 1]!.data!.target ?? beats[from - 1]!.data!.unit)) from--
    if (from === i) continue
    const block = beats.splice(from, i - from)
    for (const x of block) x.turnStart = unit
    // 「輪到」排在這一段前面；失去回合的那一句照舊排在後面（它是這一段發作的結果）
    beats.splice(head.tag === 'turn' ? from + 1 : from, 0, ...block)
    i = from + block.length
  }
  return beats
}
