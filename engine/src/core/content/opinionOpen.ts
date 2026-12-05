// L2 內容：輿論戰「開場的一列」的格式（M7-engine-C；dev/adr/0044 第四節）。
// 同一列寫在四處：委託的 opinion_setup.from_links（拿到那個連動才算；commission）、模板的 opinion.from_links（fixer）、
// 詞條的 effect.opinion（fixer 生成時寫進副本的 mod_fx[].opinion，commission 驗）、事件效果 commission_link 的 opinion（commission）；輿論戰（opinion）讀它。
// 功能之間不能 import，所以鍵表、範圍與檢查放在這裡（照 fx.ts 的先例）。**之後加鍵**：① OPINION_OPEN_KEYS 與 OpinionOpenRow 各加一個、
// ② 數字的在 OPINION_OPEN_INT 加範圍（別的型別在 opinionOpenProblems 加一條）、③ features/opinion/faceopen.ts 的 mk 與 start.ts 讀它。

import { isRecord } from '../util/sanitize'

/** 九個格子（features/opinion 的 CELLS；測試比對兩邊一樣）；murmur 是 whisper 的別名 */
export const OPINION_CELL_IDS = ['doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale', 'wall', 'whisper', 'relay'] as const
/** 對手的行動 id（features/opinion 的 ACTION_IDS；測試比對兩邊一樣） */
export const OPINION_ACTION_IDS = ['release', 'deny', 'mute', 'counter', 'lawyer', 'takedown', 'chase', 'bribe', 'visit', 'fuel', 'line', 'guard', 'shift', 'army', 'host'] as const

/** 一列開場的加減。正負：你的那幾個正的是幫你；opponent_ 開頭的正的是幫對手。 */
export interface OpinionOpenRow {
  /** 你的開場聲量 */
  voice?: number
  /** 開場風向（正的偏你） */
  wind?: number
  /** 你開場就佔著的格子（沒人的才佔） */
  cells?: string[]
  /** 牌庫多一張（opinion_card 的 id） */
  add_card?: string
  /** 對手第一回合的公關點加減（正的是多） */
  opponent_pr_first_round?: number
  /** 對手強度加減（加完夾在 1～3） */
  strength?: number
  /** 對手每回合的公關點加減（正的是多；加完每回合最少 1） */
  opponent_pr_per_round?: number
  /** 對手的開場聲量 */
  opponent_voice?: number
  /** 對手開場就佔著的格子（沒人的才佔） */
  opponent_cells?: string[]
  /** 對手那一種行動花幾點（蓋掉行動表與招牌的） */
  opponent_cost?: Record<string, number>
}

export const OPINION_OPEN_KEYS = [
  'voice', 'wind', 'cells', 'add_card', 'opponent_pr_first_round', 'strength', 'opponent_pr_per_round', 'opponent_voice', 'opponent_cells', 'opponent_cost',
] as const

/** 數字的鍵與範圍（整數） */
export const OPINION_OPEN_INT: Record<'voice' | 'wind' | 'opponent_pr_first_round' | 'strength' | 'opponent_pr_per_round' | 'opponent_voice', readonly [number, number]> = {
  voice: [-10, 10], wind: [-5, 5], opponent_pr_first_round: [-6, 6], strength: [-2, 2], opponent_pr_per_round: [-3, 3], opponent_voice: [-10, 10],
}
/** 行動花費的範圍 */
export const OPINION_OPEN_COST: readonly [number, number] = [0, 10]

const isCellId = (v: unknown): boolean => typeof v === 'string' && (v === 'murmur' || (OPINION_CELL_IDS as readonly string[]).includes(v))
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/**
 * 一列的問題（一條一句；空的是合格）。at 是訊息開頭的位置（例：`opinion_setup.from_links[0]`）；
 * extra 是這一處另外收的鍵（from_links 的 link、副本的 stage），這裡只放行、不檢查。
 */
export function opinionOpenProblems(raw: unknown, at: string, extra: readonly string[] = []): string[] {
  if (!isRecord(raw)) return [`${at} 要是 { ${OPINION_OPEN_KEYS.join('?、')}? }（輿論開場的一列）`]
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!(OPINION_OPEN_KEYS as readonly string[]).includes(key) && !extra.includes(key)) p.push(`${at}.${key} 不是可以用的鍵（${[...extra, ...OPINION_OPEN_KEYS].join('、')}）`)
  if (!OPINION_OPEN_KEYS.some((key) => raw[key] !== undefined)) p.push(`${at} 至少要寫一個加減（${OPINION_OPEN_KEYS.join('、')}）`)
  for (const [key, [lo, hi]] of Object.entries(OPINION_OPEN_INT)) {
    const v = raw[key]
    if (v !== undefined && !(isInt(v) && v >= lo && v <= hi)) p.push(`${at}.${key} 要是 ${lo}～${hi} 的整數`)
  }
  for (const key of ['cells', 'opponent_cells'] as const) {
    const v = raw[key]
    if (v !== undefined && !(Array.isArray(v) && v.length > 0 && v.every(isCellId))) p.push(`${at}.${key} 要是格子 id 的陣列（${OPINION_CELL_IDS.join('、')}）`)
  }
  if (raw.add_card !== undefined && !isText(raw.add_card)) p.push(`${at}.add_card 要是牌的 id`)
  const cost = raw.opponent_cost
  if (cost !== undefined) {
    const [lo, hi] = OPINION_OPEN_COST
    const ok = isRecord(cost) && Object.keys(cost).length > 0
      && Object.entries(cost).every(([id, n]) => (OPINION_ACTION_IDS as readonly string[]).includes(id) && isInt(n) && n >= lo && n <= hi)
    if (!ok) p.push(`${at}.opponent_cost 要是 { 行動 id: ${lo}～${hi} }（行動：${OPINION_ACTION_IDS.join('、')}）`)
  }
  return p
}

/** 這一列有沒有幫你的鍵（事件給的輿論連動照它定種類：有就是 ease，沒有是 trouble）。 */
export function opinionOpenHelps(row: OpinionOpenRow): boolean {
  return (row.voice ?? 0) > 0 || (row.wind ?? 0) > 0 || (row.cells?.length ?? 0) > 0 || row.add_card !== undefined
    || (row.opponent_pr_first_round ?? 0) < 0 || (row.strength ?? 0) < 0 || (row.opponent_pr_per_round ?? 0) < 0 || (row.opponent_voice ?? 0) < 0
}
