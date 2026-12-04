// 回答掛點 ai.lore（PROMPTS 9.3～9.6；dev/work/M7-core-prompts.md「給第 22 張」）：每一個條目在這一份請求裡是什麼狀態。
// 只讀狀態：嚴格模式下掛鉤改了狀態會被抓。同一份輸入同一個答案（預覽與試跑才對得上）。
//
// 一個條目的判斷順序（先成立的先算）：
//   1. 條目限定了任務（tasks）而這個請求不是那些任務 → 不回（對這個任務它不存在）
//   2. 停用（mode off 或 disable）→ off
//   3. 這個任務的世界書設定沒收這種方式（taskLore.modes）→ idle
//   4. 題材（topics）有被內容篩選關掉的 → filtered
//   5. 揭露條件（gate：旗標都要有、主角沉溺到下限）沒達到 → gated
//   6. 成人的條目、這一份請求不是成人路由 → adult
//   7. 看方式：constant → 常駐；keyword → 比對文字命中 key（有 keysecondary 的還要命中其中一個）；district → 所在的區在 districts；
//      layer → 現在在網內（有子網）對 net，不在對 meat。沒中的是 idle
//   8. 會送的（常駐、觸發）再過預算（9.6），超出的是 over_budget
// 預算：常駐 3,500、依區＋依層 2,000、關鍵字 5,000（常駐→依區依層→關鍵字依序再受合計 min(q.budget, taskLore.maxChars) 限制）；
// 成人的常駐 2,000 另計（只在成人路由才有，不算進合計）。常駐與依區依層依 order 留前面的；關鍵字先依命中次數（多的先）、再依 order。
// 超出就是超出：後面的不再塞，也不挑小的補（「依 order 保留前面的」）。
// q.explain 是 false 時只回 constant 與 triggered（其餘只給 AI 工坊的預覽看）。
//
// 變體（9.5）：flags 全部符合時第一個符合的生效；旗標讀 state.flags（`world:` 開頭的也是 state.flags 的鍵，例：`world:old_harbor_lockdown`）；
// `filter:no_<題材>` 是虛擬旗標，內容篩選關掉那個題材時成立。content 換整段，replace 換幾句（換的是 content 或變體換過之後的字）。

import type { GameState, Kernel, LoreHit, LoreQuery, LoreStatus } from '../../core'
import { CAPS, KIND, applyOverrides, readTaskLore } from './model'
import type { LoreEntry } from './model'
import { foldZh } from './zh'

/** 變體與揭露條件的旗標現在成不成立。 */
export function flagHolds(state: GameState, flag: string): boolean {
  if (flag.startsWith('filter:')) {
    const f = flag.slice('filter:'.length)
    return f.startsWith('no_') && state.rules.contentOff.includes(f.slice('no_'.length))
  }
  const v = state.flags[flag]
  return v !== undefined && v !== false && v !== 0 && v !== ''
}

/** 條目要送的字：套上第一個符合的變體。 */
export function textOf(state: GameState, e: LoreEntry): string {
  const v = e.variants.find((x) => x.flags.every((f) => flagHolds(state, f)))
  let text = v?.content ?? e.content
  for (const [from, to] of v?.replace ?? []) text = text.split(from).join(to)
  return text.trim()
}

/** 這個條目限定的任務（tasks）收不收這個請求。空的是全部；`任務:槽` 對文字槽（text:槽）與判讀（intent:槽）也算。 */
export function taskAllowed(e: LoreEntry, task: string, target: string): boolean {
  if (e.tasks.length === 0) return true
  return e.tasks.some((t) => {
    if (t === task || t === target) return true
    const i = t.indexOf(':')
    if (i < 0) return false
    const head = t.slice(0, i), slot = t.slice(i + 1)
    return head === task && (target === `text:${slot}` || target === `intent:${slot}`)
  })
}

const countIn = (hay: string, needle: string): number => {
  if (needle === '') return 0
  let n = 0
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) n++
  return n
}

/** 比對文字（已經折成比對的樣子）命中這個條目幾次；0 是沒中。 */
function hitsOf(scan: string, e: LoreEntry): number {
  const n = e.key.reduce((sum, k) => sum + countIn(scan, foldZh(k)), 0)
  if (n === 0) return 0
  if (e.keysecondary.length > 0 && !e.keysecondary.some((k) => countIn(scan, foldZh(k)) > 0)) return 0
  return n
}

type Group = 'constant' | 'adult' | 'region' | 'keyword'
interface Live { e: LoreEntry; group: Group; hits: number; text: string }

export function answerLore(k: Kernel, q: LoreQuery): LoreHit[] {
  const { state } = q
  const taskLore = readTaskLore(q.taskLore)
  const raws = k.content.list(KIND) as unknown as Array<Record<string, unknown>>
  const entries = applyOverrides(raws, q.overrides).sort((a, b) => a.order - b.order || a.uid - b.uid || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const scan = foldZh(q.scan)
  const sink = state.pc ? state.actors[state.pc]?.sink ?? 0 : 0
  const inNet = state.location.subnet !== undefined
  const out: LoreHit[] = []
  const live: Live[] = []

  const hit = (e: LoreEntry, status: LoreStatus, text = ''): void => {
    out.push({ id: e.id, name: e.name, text, status, ...(e.adult ? { adult: true } : {}) })
  }
  const skip = (e: LoreEntry, status: LoreStatus): void => {
    if (q.explain) hit(e, status)
  }

  for (const e of entries) {
    if (!taskAllowed(e, q.task, q.target)) continue
    if (e.mode === 'off') { skip(e, 'off'); continue }
    if (taskLore.modes !== undefined && !taskLore.modes.includes(e.mode)) { skip(e, 'idle'); continue }
    if (e.topics.some((t) => state.rules.contentOff.includes(t))) { skip(e, 'filtered'); continue }
    if (e.gate.minSink > sink || !e.gate.flags.every((f) => flagHolds(state, f))) { skip(e, 'gated'); continue }
    if (e.adult && !q.adult) { skip(e, 'adult'); continue }

    let on = false, hits = 0
    if (e.mode === 'constant') on = true
    else if (e.mode === 'keyword') { hits = hitsOf(scan, e); on = hits > 0 }
    else if (e.mode === 'district') on = state.location.district !== undefined && e.districts.includes(state.location.district)
    else if (e.mode === 'layer') on = (e.layer === 'net') === inNet
    if (!on) { skip(e, 'idle'); continue }
    const group: Group = e.mode === 'constant' ? (e.adult ? 'adult' : 'constant') : e.mode === 'keyword' ? 'keyword' : 'region'
    live.push({ e, group, hits, text: textOf(state, e) })
  }

  // 預算：照 常駐 → 依區依層 → 關鍵字 的順序，每一組各有上限，合計另有上限；成人常駐另計
  const total = Math.max(0, Math.min(q.budget, taskLore.maxChars ?? q.budget))
  let used = 0
  const take = (group: Group, cap: number, counted: boolean): void => {
    let inGroup = 0, full = false
    const list = live.filter((l) => l.group === group)
    if (group === 'keyword') list.sort((a, b) => b.hits - a.hits || a.e.order - b.e.order || a.e.uid - b.e.uid)
    for (const l of list) {
      const n = l.text.length
      if (!full && inGroup + n <= cap && (!counted || used + n <= total)) {
        inGroup += n
        if (counted) used += n
        hit(l.e, group === 'keyword' || group === 'region' ? 'triggered' : 'constant', l.text)
      } else {
        full = true
        skip(l.e, 'over_budget')
      }
    }
  }
  take('constant', CAPS.constant, true)
  take('adult', CAPS.adult, false)
  take('region', CAPS.region, true)
  take('keyword', CAPS.keyword, true)
  return out
}
