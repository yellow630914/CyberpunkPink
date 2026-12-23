// 白箱 S5a（介面的 store；dev/work/long-run-2026-12-23.md 第二節）共用的小工具。全部是記憶體版的儲存與假的服務商：不碰真的 AI、不讀金鑰。
import { createPinia, setActivePinia } from 'pinia'
import { FakeProvider, goodReply } from '@engine/src'
import type { AiRequest, FakeReply } from '@engine/src'
import { PROVIDERS } from '../../src/ai/providers'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'

export type Eng = ReturnType<typeof useEngine>

export const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

/** 假的 localStorage：full 開著時寫入丟錯（空間滿了），broken 開著時讀寫都丟錯（網站資料被擋） */
export function fakeLocal() {
  const m = new Map<string, string>()
  const self = {
    map: m, full: false, broken: false,
    getItem: (k: string): string | null => { if (self.broken) throw new Error('SecurityError'); return m.get(k) ?? null },
    setItem: (k: string, v: string): void => { if (self.broken || self.full) throw new Error('QuotaExceededError'); m.set(k, v) },
    removeItem: (k: string): void => { if (self.broken) throw new Error('SecurityError'); m.delete(k) },
  }
  return self
}

export function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
export const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** 正文的回應：寫好並把該寫到的行都標上 */
export const prose = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => ({ ...goodReply(req), text: `${text}\n<covered>1,2,3,4,5,6,7,8,9</covered>`, json: undefined, ...extra })

let last: ReturnType<typeof useSaves> | null = null
/** 關掉上一頁：把它還沒到時間的節流寫入先做完（存檔 store 寫的時候才問用哪一份儲存，不收掉會寫進下一頁的那一份） */
async function closeLast(): Promise<void> { const sv = last; last = null; await sv?.flushCurrent().catch(() => false) }

/**
 * 開一個「重新整理過的頁面」：新的 pinia、正式世界的引擎。db 是瀏覽器裡的存檔（同一份 db 再開一次就是重新整理）。
 * fake：正式世界上接假的服務商（換掉 PROVIDERS 裡的一家，來源填假的金鑰），AI 開著。
 */
export async function page(o: { db?: ReturnType<typeof memorySaveStorage>; fake?: FakeProvider; start?: boolean; seed?: number } = {}) {
  await closeLast()
  const db = o.db ?? memorySaveStorage()
  setSaveStorage(db)
  const old = PROVIDERS.openai
  /** 每一次請求用的是哪個來源的哪個模型（假服務商自己不看來源，所以在這裡記） */
  const used: string[] = []
  const fake = o.fake
  if (fake) PROVIDERS.openai = (source) => ({ source, supports: fake.supports, request: (req, signal) => { used.push(source.model); return fake.request(req, signal) } })
  setActivePinia(createPinia())
  const e = useEngine()
  const g = useGame()
  const sv = useSaves()
  const ui = useUi()
  last = sv
  await sv.whenReady
  if (o.fake) {
    e.setAiSources([{ name: '假的', provider: 'openai', configs: { openai: { apiKey: 'fake', model: 'fake-1' } } }])
    e.setAi({ useAi: true, narrate: true })
  }
  if (o.start !== false) {
    if (e.newGame({ seed: o.seed ?? 7, run: `run_${o.seed ?? 7}`, draft: DRAFT as never, packs: [] }).length) throw new Error('建角被擋')
    if (o.fake) await e.textIdle()
  }
  return { db, e, g, sv, ui, used, undoProvider: () => { if (old) PROVIDERS.openai = old } }
}
