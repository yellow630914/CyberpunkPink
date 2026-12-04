// L7 外殼：注入配方的內建資料種類（PROMPTS 3.2 節的表；dev/adr/0027 第六節）。只靠核心狀態（與外殼讀人物的 people.ts）就算得出來的幾類；
// 其餘（relations、memories、faction、inventory、commission、board、stream……）由擁有那份資料的功能用 k.prompts.data.define 登記。
// 玩家自己寫的字（稱呼、描述）原樣放進去，不篩選、不改寫。

import type { ActorId, GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import { isRecord } from '../../core/util/sanitize'
import { bystandersFor, peopleFor } from './people'

const loc = (s: GameState): Record<string, unknown> => (isRecord(s.location) ? s.location : {})

/** 一個人的一行：id：名字（身分、關係、性格）。 */
function personLine(k: Kernel, state: GameState, id: ActorId): string | null {
  const a = state.actors[id]
  if (!a) return null
  const p = peopleFor(k, state, [id])[0]
  const bits = [p?.rel ? `關係：${p.rel}` : '', p?.desc?.personality ? `性格：${p.desc.personality}` : '', p?.desc?.appearance ? `外觀：${p.desc.appearance}` : ''].filter((x) => x !== '')
  return `${id}：${a.name}${bits.length ? `（${bits.join('；')}）` : ''}`
}

/**
 * 外殼內建的資料種類（Game.prepareKernel 呼叫；PROMPTS 3.2 節的表）：
 *   actor       主角摘要：名字、外觀一行、六屬性、基本功
 *   cast        這一次涉及的人（任務給的 who，不含主角）：一人一行「id：名字（關係、性格、外觀）」
 *   here        所在地：區、街區、設施一行，接著視野內的人（一人一行）
 *   continuity  上一段正文的結尾（最多 300 字）、之後沒寫成正文的紀錄（一份一行，最近的在前）
 * 已經有人登記同一個種類（功能自己的版本）就不登記內建的。
 */
export function registerBuiltinData(k: Kernel): void {
  const d = k.prompts.data
  const define = (def: Parameters<typeof d.define>[0]): void => { if (!d.has(def.id)) d.define(def) }
  define({
    id: 'actor', owner: 'shell', name: '主角摘要',
    rows: (s) => {
      const id = s.pc
      const a = id ? s.actors[id] : undefined
      if (!id || !a) return []
      const look = peopleFor(k, s, [id])[0]?.look
      const attrs = Object.entries(a.attrs ?? {}).map(([key, v]) => `${key} ${v}`).join('、')
      const skills = Object.entries(a.skills ?? {}).filter(([, v]) => typeof v === 'number' && v > 0).map(([key, v]) => `${key} ${v}`).join('、')
      return [`名字：${a.name}`, ...(look ? [`外觀：${look}`] : []), ...(attrs ? [`屬性：${attrs}`] : []), ...(skills ? [`基本功：${skills}`] : [])]
    },
  })
  define({
    id: 'cast', owner: 'shell', name: '出場的人',
    rows: (s, q) => q.who.filter((id) => id !== s.pc).flatMap((id) => { const l = personLine(k, s, id); return l ? [l] : [] }),
  })
  define({
    id: 'here', owner: 'shell', name: '所在地與身邊的人',
    rows: (s) => {
      const l = loc(s)
      const where = ['district', 'block', 'facility'].map((f) => (typeof l[f] === 'string' ? l[f] as string : '')).filter((x) => x !== '').join(' / ')
      const near = bystandersFor(k, s, s.pc ? [s.pc] : []).map((b) => (b.role ? `${b.name}（${b.role}）` : b.name))
      return [...(where ? [`在：${where}`] : []), ...near.map((n) => `身邊：${n}`)]
    },
  })
  define({
    id: 'continuity', owner: 'shell', name: '上一段的結尾',
    rows: (s) => {
      const reports = s.reports.filter((r) => !r.retracted && r.kind !== 'system')
      let at = -1
      for (let i = reports.length - 1; i >= 0; i--) if (reports[i]!.narration?.text) { at = i; break }
      const tail = at >= 0 ? Array.from(reports[at]!.narration!.text!).slice(-300).join('') : ''
      // 沒寫成正文的紀錄：最近的在前（筆數照配方截，留下的是最近的那幾份）
      const after = reports.slice(at + 1).map((r) => r.outcome.summary).filter((x) => x !== '').reverse()
      return [...(tail ? [`上一段的結尾：${tail}`] : []), ...after.map((x) => `之後：${x}`)]
    },
  })
}
