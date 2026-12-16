// L6 功能 director 的效果 event_seed { id, p? }（M6-director-seams；W42；dev/adr/0021 第五節）：讓一件事件「長出來」。
// later 的 event、NPC 日子的 spawn、事件結果都用它。照 p 擲（沒寫是 1；固定亂數＝存檔種子＋事件 id＋那一筆的序號），
// 中了把事件 id 記進 state.ext.director.seeded；那件事件下一次它的觸發點出現時，導演直接放行（flow.ts 的 collect）：
// 略過範圍的機率與冷卻、通知的每回合上限，requires、where、when 與內容篩選照查；放行一次就拿掉。一直沒有觸發的不過期。
// ai: false：AI 與玩家要的結果不能用（封閉清單，B022）。
//
// 欄位：id（資料裡的事件 id，要查得到）、p（0～1，選填）、seq（選填的整數，給同一件事件同一份報告裡擲好幾次的人錯開亂數；沒寫用報告的序號）、
// text（選填，給玩家看的一句話，200 字以內；0iw-A，使用者 2026-12-16）、
// tokens（選填；0js-A）：{ 代號: 值 }（例 { a: $a }，登場角色換成 id）記在那一筆上，放行時當觸發點的代號帶過去，
// cast 寫 gen 的那一位就是同一個人（代號綁到的人還在場、性別對得上；run.ts 的 boundActor）：歡場代班「那位編輯」每一班是同一位。要讓他留得下來，那個選項要讓他升格（meet）。
// 已經在 seeded 裡的同一件不重複記；沒擲中的整筆拿掉。沒寫 text 時沒有白話、沒有提醒（看不見的機制）；
// 寫了 text，這一筆成立時（擲中，或那件本來就已經排著）它就是這一筆的白話（describe），進報告的結果（narration.results）與摘要，
// 介面照一般的結果行顯示（例：歡場代班談不成「這一班沒談出結果，下一班那位編輯還會再來。」）。沒擲中的不寫（事情不會發生）。

import type { Change, Effect, Kernel } from '../../core'
import { clone, deriveRng, isRecord, isSafeInt, toMinutes } from '../../core'
import { EVENT_KIND, EXT, OWNER, directorOf } from './model'

export const EVENT_SEED = 'event_seed'

// 導演專用的變更（apply 時讀「現況」合併，不是整份覆蓋）：
// 別的功能（later，time.passed 順序 18）和導演（順序 20）在同一個 time.passed 裡從同一份舊狀態各算草稿，
// 導演整份寫 state.ext.director 會蓋掉前者剛記進 seeded 的那一筆。所以 seeded 只經由這三種變更改：
//   director.seed   { id, since }：記一件長出來的事件（已經有就不重複）
//   director.unseed { id }：放行了，拿掉
//   director.save   { value }：導演自己的整份（value 不帶 seeded），套用時保留現況的 seeded
export const SEED_OP = 'director.seed'
export const UNSEED_OP = 'director.unseed'
export const SAVE_OP = 'director.save'
/** 會動到 state.ext.director 的導演專用變更。 */
export const DIRECTOR_OPS: readonly string[] = [SEED_OP, UNSEED_OP, SAVE_OP]

function registerOps(k: Kernel): void {
  const writeSeeded = (s: Parameters<typeof directorOf>[0], seeded: Array<{ id: string; since: number }>): void => {
    const d = directorOf(s)
    if (seeded.length > 0) d.seeded = seeded
    else delete d.seeded
    s.ext[EXT] = clone(d)
  }
  k.changes.register<Change & { id: string; since: number; tokens?: Record<string, string> }>({
    op: SEED_OP, owner: OWNER,
    validate: (_s, c) => [...(typeof c.id === 'string' && c.id ? [] : ['id 要是事件的 id']), ...(isSafeInt(c.since) ? [] : ['since 要是總分鐘（整數）'])],
    apply: (s, c) => {
      const cur = directorOf(s).seeded ?? []
      if (cur.some((x) => x.id === c.id)) return
      writeSeeded(s, [...cur, { id: c.id, since: c.since, ...(c.tokens && Object.keys(c.tokens).length > 0 ? { tokens: { ...c.tokens } } : {}) }])
    },
    describe: () => null,
  })
  k.changes.register<Change & { id: string }>({
    op: UNSEED_OP, owner: OWNER,
    validate: (_s, c) => (typeof c.id === 'string' && c.id ? [] : ['id 要是事件的 id']),
    apply: (s, c) => {
      const cur = directorOf(s).seeded ?? []
      if (cur.some((x) => x.id === c.id)) writeSeeded(s, cur.filter((x) => x.id !== c.id))
    },
    describe: () => null,
  })
  k.changes.register<Change & { value: Record<string, unknown> }>({
    op: SAVE_OP, owner: OWNER,
    validate: (_s, c) => (isRecord(c.value) ? [] : ['value 要是導演的狀態']),
    apply: (s, c) => {
      const keep = directorOf(s).seeded
      const next: Record<string, unknown> = { ...clone(c.value) }
      delete next.seeded
      if (keep && keep.length > 0) next.seeded = clone(keep)
      s.ext[EXT] = next
    },
    describe: () => null,
  })
}

interface SeedEffect extends Effect {
  id: string
  p?: number
  seq?: number
  /** 給玩家看的一句話（選填；0iw-A）：這一筆成立時當白話 */
  text?: string
  /** 放行時帶著的代號（選填；0js-A）：{ 代號: 值 }，例 { a: '$a' }（登場角色換成 id）；放行時當那件事件的觸發點代號，$a 就是同一位 */
  tokens?: Record<string, string>
}

/** text 的長度上限（同 npc_news、memory 的一則）。 */
export const SEED_TEXT_MAX = 200

const seededNow = (state: Parameters<typeof directorOf>[0], id: string): boolean => (directorOf(state).seeded ?? []).some((x) => x.id === id)

export function registerEventSeed(k: Kernel): void {
  registerOps(k)
  k.effects.register<SeedEffect>({
    kind: EVENT_SEED, owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (typeof raw.id !== 'string' || raw.id.trim().length === 0) p.push('id 要是事件的 id')
      else if (!ctx.content.has(EVENT_KIND, raw.id)) p.push(`id：沒有「${raw.id}」這件事件（event_seed 只能讓資料裡的事件長出來）`)
      if (raw.p !== undefined && !(typeof raw.p === 'number' && Number.isFinite(raw.p) && raw.p >= 0 && raw.p <= 1)) p.push('p 要是 0～1 的數字（沒寫是 1）')
      if (raw.seq !== undefined && !isSafeInt(raw.seq)) p.push('seq 要是整數')
      if (raw.text !== undefined && !(typeof raw.text === 'string' && raw.text.trim().length > 0 && [...raw.text].length <= SEED_TEXT_MAX)) {
        p.push(`text 要是給玩家看的一句話（不能是空白，${SEED_TEXT_MAX} 字以內）`)
      }
      if (raw.tokens !== undefined) {
        const t = raw.tokens
        if (!(isRecord(t) && Object.keys(t).length > 0 && Object.keys(t).length <= 4 && Object.entries(t).every(([key, v]) => /^[a-z][a-z0-9_]*$/.test(key) && typeof v === 'string' && v.length > 0))) {
          p.push('tokens 要是 { 代號: 字串 }（1～4 個；代號是小寫英數與底線；例：{ a: $a }）')
        }
      }
      return p
    },
    // 擲 p（固定亂數）；已經長出來的同一件不重複。寫了 text 的照樣留著這一筆，好讓那一句寫得出來（那件事本來就排著，句子仍然成立）：
    // 它的 director.seed 套用時看到已經有就不動（registerOps），等於不重複記
    clamp(e, ctx) {
      if (seededNow(ctx.state, e.id)) return { effect: e.text !== undefined ? e : null }
      const p = e.p ?? 1
      if (p >= 1) return { effect: e }
      if (p <= 0) return { effect: null }
      return deriveRng(ctx.state.rng, `director/event_seed/${e.id}/${e.seq ?? ctx.state.seq.report}`).chance(p) ? { effect: e } : { effect: null }
    },
    toChanges(e, ctx): Change[] {
      // 代號的值還是沒換到的（$a 找不到人）整個拿掉，當沒寫
      const tokens = e.tokens ? Object.fromEntries(Object.entries(e.tokens).filter(([, v]) => !v.startsWith('$'))) : {}
      return [{ op: SEED_OP, id: e.id, since: toMinutes(ctx.state.time), ...(Object.keys(tokens).length > 0 ? { tokens } : {}) }]
    },
    // 沒寫 text：看不見的機制，沒有白話（呼叫的人略過空字串）；寫了就是那一句
    describe: (e) => (typeof e.text === 'string' ? e.text.trim() : ''),
  })
}
