// L6 功能 director：一則傳聞（M7-event-effects；EVENTS 第 3 節的表、dev/adr/0025「後果」；不變式 1514）。
//   效果  rumor { text?, district? }：主角聽到一則傳聞（計數器 rumor:heard +1，報告一行）；AI 也能用
//   沒寫 text 時（M7-post-readers；dev/adr/0026 第八節、不變式 1556）：clamp 在第一次看到時從閒話（核心的 buzzView）挑一則當那一行的字——
//   區是 e.district，沒寫是主角所在的區（沒有區就只有全城的）；候選照核心的排序、已略過內容篩選關掉的；
//   挑 hash32(種子, 'rumor', 計數器 rumor:heard) 對候選數取餘（同一批第二筆看得到第一筆加過的計數器，所以挑不同的）；沒有候選就照舊「聽到一則傳聞。」。
//   閒話不是線索：不推進系列、不算「得知」（SERIES 5.3 節）；不另外過濾，只照現有的內容篩選。

import type { Change, Effect, EffectCtx, GameState, Kernel } from '../../core'
import { buzzView, hash32, isRecord } from '../../core'
import { OWNER } from './model'

// 掛點 director.rumor（線索池回答）：rumor 沒寫 text 時先問；回答 { changes, text }——text 是這一則傳聞的字，changes 是順便要落的變更（例如得知一條線索）。
//   第一個格式對的回答用，其餘略過；沒有回答就照舊挑閒話。
declare module '../../core' {
  interface HookMap {
    'director.rumor': [{ state: GameState; ctx: EffectCtx; district: string | null }, { changes: Change[]; text: string } | void]
  }
}

export const RUMOR_HEARD = 'rumor:heard'
export const RUMOR_MAX = 80

interface RumorEffect extends Effect { text?: string; district?: string; hook_changes?: Change[] }

export function registerRumor(k: Kernel): void {
  k.effects.register<RumorEffect>({
    kind: 'rumor', owner: OWNER,
    guide: { name: '傳聞', fields: { text: '一句話的傳聞（必填）', district: '區的 id（選填，不寫是現在這一區）' } },
    validate(raw, ctx) {
      const p = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && f !== 'text' && f !== 'district').map((f) => `${f}：沒有這個欄位（可以寫：text、district）`)
      if (raw.text !== undefined) {
        if (typeof raw.text !== 'string' || raw.text.trim().length === 0) p.push('text 要是非空的一句話')
        else if ([...raw.text].length > RUMOR_MAX) p.push(`text 最多 ${RUMOR_MAX} 字`)
      }
      if (raw.district !== undefined) {
        if (typeof raw.district !== 'string' || raw.district.trim().length === 0) p.push('district 要是區的 id')
        else if (ctx.content.hasKind('district') && !ctx.content.has('district', raw.district)) p.push(`district：查不到區 ${raw.district}`)
      }
      return p
    },
    clamp(e, ctx) {
      // 每一層（builtin、cap、floor）都會被叫到：已經有字的（事件、AI、前一層填的）原樣回傳，只在第一次填
      if (e.text !== undefined) return { effect: e }
      const district = e.district ?? ctx.state.location.district ?? null
      for (const a of k.hooks.run('director.rumor', { state: ctx.state, ctx, district })) {
        const r: unknown = a.result
        if (isRecord(r) && typeof r.text === 'string' && r.text.trim().length > 0 && Array.isArray(r.changes)) return { effect: { ...e, text: r.text, hook_changes: r.changes as Change[] } }
      }
      const pool = buzzView(ctx, ctx.state, { district })
      if (pool.length === 0) return { effect: e }
      const pick = pool[(hash32(ctx.state.rng.seed, 'rumor', ctx.state.counters[RUMOR_HEARD] ?? 0) >>> 0) % pool.length]!
      return { effect: { ...e, text: pick.text } }
    },
    toChanges: (e) => [{ op: 'counter', key: RUMOR_HEARD, delta: 1 }, ...(e.hook_changes ?? [])],
    describe: (e) => (e.text !== undefined ? `聽到一則傳聞：${e.text}` : '聽到一則傳聞。'),
  })
}
