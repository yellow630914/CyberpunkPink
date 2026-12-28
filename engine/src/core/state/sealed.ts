// L3 狀態核心：整塊凍結、共用同一份的欄位（v0.1.8 P1；dev/adr/0146）。
//
// 越玩越大、走路時卻幾乎不變的幾塊（任務鏈、委託、生成的人與記憶、素材紀錄）：每提交一份報告就收成唯讀的一塊並登記成共用（util/clone.ts 的 shareFrozen），
// 之後複製整份狀態（提交、畫面的快照、回退）都放同一份，不逐筆複製。內容與寫成的存檔文字都不變。
//
// 規則：登錄的欄位只能整份換新的，或先用 openExt 拿可以改的那一份再改；直接改凍結的那一份會丟 TypeError。

import type { GameState } from '../types'
import { clone, frozenCopy, isShared, shareFrozen } from '../util/clone'

/** 收成凍結共用的一塊：已經是的原樣回傳；不是的先複製一份（別人手上的物件不會被一起凍住，值照存檔的語意）。 */
const seal = <T extends object>(v: T): T => (isShared(v) ? v : shareFrozen(clone(v)))

export class SealRegistry {
  private keys = new Map<string, string>()

  /** 登錄 state.ext[key]：這個功能的變更都是整份換掉它，或改之前先 openExt。 */
  ext(key: string, owner: string): void {
    const had = this.keys.get(key)
    if (had !== undefined) throw new Error(`凍結的欄位重複登錄：ext.${key}（已經由 ${had} 登錄）`)
    this.keys.set(key, owner)
  }

  /** 登錄了哪幾個 ext 欄位。 */
  list(): string[] {
    return [...this.keys.keys()]
  }

  /** 把任務鏈與登錄的 ext 欄位收成凍結共用的（提交一份報告之後叫）。 */
  apply(state: GameState): void {
    if (Array.isArray(state.chains)) state.chains = seal(state.chains)
    for (const key of this.keys.keys()) {
      const v = state.ext[key]
      if (typeof v === 'object' && v !== null) state.ext[key] = seal(v)
    }
  }
}

/** 變更要原地改 state.ext[key] 之前先叫它：凍結共用的那一份換成內容一樣、可以改的一份。 */
export function openExt(state: Pick<GameState, 'ext'>, key: string): void {
  const v = state.ext[key]
  if (isShared(v)) state.ext[key] = clone(v)
}

/**
 * 唯讀的讀法（畫面、掛鉤、格子每走一步都問的用）：read 把 state.ext[key] 讀成乾淨的一份；凍結共用的那一塊只讀一次就記著，之後回同一個凍結的物件，
 * 不可以改。沒有凍結的（讀檔之後第一次提交之前、測試自己放的）照舊每次讀。
 */
export function peekSealed<T extends object>(key: string, read: (state: Pick<GameState, 'ext'>) => T): (state: Pick<GameState, 'ext'>) => T {
  const kept = new WeakMap<object, T>()
  return (state) => {
    const raw = state.ext?.[key]
    if (!isShared(raw)) return read(state)
    let v = kept.get(raw as object)
    if (!v) kept.set(raw as object, v = frozenCopy(read(state)))
    return v
  }
}
