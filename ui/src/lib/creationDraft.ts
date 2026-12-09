/**
 * 建角草稿的暫存（0ap U5）：建到一半重新整理，回到建角時把名字與選過的東西還原。
 * 存在 sessionStorage（只屬於這個分頁；關掉分頁就沒了，開新局成功後也清掉），不進存檔、不進引擎。
 * 這裡只管「存」與「讀回來」的格式與防呆，不判斷任何規則：選的東西合不合規則、點數夠不夠，還原之後仍然全由引擎在建角畫面上照常檢查。
 * 讀不到、壞掉、格式不對一律當沒有草稿（不丟錯）。
 */

export const DRAFT_KEY = 'cpp.creation-draft.v1'
export const DRAFT_VERSION = 1

/** 建角畫面上要記住的東西（全是玩家選的值；沒有引擎算出來的數字） */
export interface CreationSnapshot {
  v: typeof DRAFT_VERSION
  /** 目前在第幾個分頁（STEPS 的索引） */
  stepIdx: number
  world: 'formal' | 'demo'
  basic: Record<string, string>
  originId: string
  favor: string
  attrs: Record<string, number>
  attrBonus: Record<string, number>
  basics: Record<string, number>
  lifepath: Record<string, string>
  kinks: Array<{ tag: string; latent?: boolean }>
  /** undefined（還沒選）不寫進去；null 是「沒有橋」 */
  bridge?: string | null
  cyber: Array<{ blueprint: string; side?: 'l' | 'r' }>
  abilities: string[]
  gear: Array<{ id: string; qty?: number }>
  perks: string[]
  beastLine: string
  bodyPick: Record<string, string>
  privPick: Record<string, string>
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const strMap = (x: unknown): Record<string, string> => {
  const out: Record<string, string> = {}
  if (isObj(x)) for (const [k, v] of Object.entries(x)) if (typeof v === 'string') out[k] = v
  return out
}
const numMap = (x: unknown): Record<string, number> => {
  const out: Record<string, number> = {}
  if (isObj(x)) for (const [k, v] of Object.entries(x)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
  return out
}
const strList = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : [])

/** 讀回來的資料整理成草稿的形狀：欄位型別不對的丟掉，缺的給空的；整份不是物件、版本不對就是 null */
export function parseSnapshot(raw: unknown): CreationSnapshot | null {
  if (!isObj(raw) || raw.v !== DRAFT_VERSION) return null
  const out: CreationSnapshot = {
    v: DRAFT_VERSION,
    stepIdx: typeof raw.stepIdx === 'number' && Number.isInteger(raw.stepIdx) && raw.stepIdx >= 0 ? raw.stepIdx : 0,
    world: raw.world === 'demo' ? 'demo' : 'formal',
    basic: strMap(raw.basic),
    originId: typeof raw.originId === 'string' ? raw.originId : '',
    favor: typeof raw.favor === 'string' ? raw.favor : '',
    attrs: numMap(raw.attrs),
    attrBonus: numMap(raw.attrBonus),
    basics: numMap(raw.basics),
    lifepath: strMap(raw.lifepath),
    kinks: Array.isArray(raw.kinks) ? raw.kinks.filter((k): k is { tag: string; latent?: boolean } => isObj(k) && typeof k.tag === 'string').map(k => ({ tag: k.tag, ...(k.latent === true ? { latent: true } : {}) })) : [],
    cyber: Array.isArray(raw.cyber) ? raw.cyber.filter((c): c is { blueprint: string; side?: 'l' | 'r' } => isObj(c) && typeof c.blueprint === 'string').map(c => ({ blueprint: c.blueprint, ...(c.side === 'l' || c.side === 'r' ? { side: c.side } : {}) })) : [],
    abilities: strList(raw.abilities),
    gear: Array.isArray(raw.gear) ? raw.gear.filter((g): g is { id: string; qty?: number } => isObj(g) && typeof g.id === 'string').map(g => ({ id: g.id, ...(typeof g.qty === 'number' && Number.isFinite(g.qty) ? { qty: g.qty } : {}) })) : [],
    perks: strList(raw.perks),
    beastLine: typeof raw.beastLine === 'string' ? raw.beastLine : '貓',
    bodyPick: strMap(raw.bodyPick),
    privPick: strMap(raw.privPick),
  }
  if (raw.bridge === null) out.bridge = null
  else if (typeof raw.bridge === 'string') out.bridge = raw.bridge
  return out
}

const defaultStore = (): Storage | null => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage } catch { return null } }

/** 存起來（存不了就算了：不丟錯、不影響建角） */
export function writeDraft(s: CreationSnapshot, store: Pick<Storage, 'setItem'> | null = defaultStore()): void {
  try { store?.setItem(DRAFT_KEY, JSON.stringify(s)) } catch { /* 私密視窗、容量滿：沒有暫存也能照常建角 */ }
}

/** 讀回來；沒有、壞掉、版本不對都是 null */
export function readDraft(store: Pick<Storage, 'getItem'> | null = defaultStore()): CreationSnapshot | null {
  try {
    const raw = store?.getItem(DRAFT_KEY)
    return raw ? parseSnapshot(JSON.parse(raw)) : null
  } catch { return null }
}

/** 清掉（開新局成功之後） */
export function clearDraft(store: Pick<Storage, 'removeItem'> | null = defaultStore()): void {
  try { store?.removeItem(DRAFT_KEY) } catch { /* 沒得清就算了 */ }
}
