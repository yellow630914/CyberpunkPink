// L6 功能 commission：警戒起始值的明細（SITES 12.5 節「警戒從哪來」；dev/adr/0111 第四節）。純函式。
//
// 一段現實面開地圖時的警戒 = 前一段留下來的（或第一段進來時帶的）＋連動與詞條的加減＋選路時潛行或交涉沒過的加成，最後夾在 0～100。
// 這裡把每一筆分開寫成 AlertPart（為什麼、多少、一句話），加總一定等於夾值之後的起始警戒；畫面抬頭的警戒條點開就是這份明細。

import type { Kernel } from '../../core'
import type { AlertPart, CommissionEntry, Run } from './model'
import { clamp } from './model'

export const sumParts = (parts: readonly AlertPart[]): number => parts.reduce((s, p) => s + p.n, 0)

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n))

/**
 * 把明細夾到 target（加總要剛好等於它）：多出來的從最後一筆往前砍、不夠的從最後一筆往前補，夾值吃掉的量寫在最後一筆的 text。
 * n 是 0 的筆數丟掉（最後一筆留著，因為註記寫在它上面）。
 */
export function fitParts(parts: readonly AlertPart[], target: number): AlertPart[] {
  const out = parts.map((p) => ({ ...p }))
  let diff = sumParts(out) - target
  if (diff === 0) return out.filter((p) => p.n !== 0)
  const over = diff > 0
  for (let i = out.length - 1; i >= 0 && diff !== 0; i--) {
    const p = out[i]!
    if (over ? p.n <= 0 : p.n >= 0) continue
    const cut = over ? Math.min(p.n, diff) : -Math.min(-p.n, -diff)
    p.n -= cut
    diff -= cut
  }
  if (out.length === 0) out.push({ why: 'other', n: 0, text: '進來時的警戒' })
  // 還有剩（前面的都是同方向的筆）：直接讓最後一筆吸收
  if (diff !== 0) out[out.length - 1]!.n -= diff
  const last = out[out.length - 1]!
  last.text = `${last.text}（${over ? '到頂了，多的不算' : '到底了，多減的不算'}）`
  return out.filter((p, i) => p.n !== 0 || i === out.length - 1)
}

/** 詞條與連動對第 n 階段的警戒加減，一個來源一筆（加總等於 effectsFor 的 alertDelta；順序也一樣：連動先、詞條後）。 */
export function deltaParts(k: Pick<Kernel, 'content'>, run: Run, n: number): AlertPart[] {
  const out: AlertPart[] = []
  for (const l of run.links) {
    const ef = run.def.links[l.id]?.effect
    if (!ef || (ef.stage ?? (l.aux ? l.from : l.from + 1)) !== n || !ef.alert_start) continue
    out.push({ why: 'link', n: ef.alert_start, text: `連動「${run.def.links[l.id]?.name ?? l.id}」讓警戒${ef.alert_start > 0 ? '升高' : '降低'}（${signed(ef.alert_start)}）` })
  }
  for (const m of run.def.mod_fx ?? []) {
    if ((m.stage !== undefined && m.stage !== n) || !m.alert_start) continue
    const name = k.content.get('commission_modifier', m.id)?.name
    out.push({ why: 'modifier', n: m.alert_start, text: `${typeof name === 'string' && name ? `詞條「${name}」` : '這件委託的狀況'}讓警戒${m.alert_start > 0 ? '升高' : '降低'}（${signed(m.alert_start)}）` })
  }
  return out
}

/**
 * 進副本那一刻的起始警戒的明細：出發時帶的 alert_start（踩點驚動的、詞條帶的、追捕的；明細沒給時，詞條帶的 def.alert_start 算 modifier、其餘算 scout）＋惡意韌體的竊聽。
 * target 是夾值之後的起始警戒（enterDraft 算的）。
 */
export function startParts(def: Pick<CommissionEntry, 'alert_start'>, given: { alert_start: number; alert_parts?: readonly AlertPart[] }, leak: number, target: number): AlertPart[] {
  const parts: AlertPart[] = []
  if (given.alert_parts && given.alert_parts.length > 0) parts.push(...given.alert_parts)
  else {
    const mod = typeof def.alert_start === 'number' && Number.isSafeInteger(def.alert_start) ? clamp(def.alert_start, -100, 100) : 0
    if (mod !== 0) parts.push({ why: 'modifier', n: mod, text: `這件委託的狀況讓警戒${mod > 0 ? '升高' : '降低'}（${signed(mod)}）` })
    if (given.alert_start - mod !== 0) parts.push({ why: 'scout', n: given.alert_start - mod, text: '踩點時被看到了，對方有了防備' })
  }
  if (leak > 0) parts.push({ why: 'leak', n: leak, text: '身上的竊聽花把你的動靜傳了出去' })
  return fitParts(parts, target)
}

/**
 * 這一段的地圖還沒開時，run.alert 由哪幾筆組成：第 1 段從進來時的明細（alert_from）起算，之後的段是前一段留下來的（carry）；
 * 再接事件等在地圖開起來之前加減的（run.alert_pre，0h4）。run.alert 比這幾筆多出來的量（輔助面的壓力、打輸回來留下的）補一筆 other，
 * 讓加總一定等於 run.alert（沒開地圖的段才有意義；地圖開著時警戒看那張地圖的量表）。
 */
export function heldParts(run: Run, n: number = run.stage): AlertPart[] {
  const pre = run.alert_pre ?? []
  const base = run.alert - sumParts(pre)
  const parts: AlertPart[] = []
  if (n === 1) {
    const from = run.alert_from ?? []
    parts.push(...from)
    const rest = base - sumParts(from)
    if (rest !== 0) parts.push({ why: 'other', n: rest, text: from.length > 0 ? '開始之後加上的警戒' : '進來時的警戒' })
  } else if (base !== 0) parts.push({ why: 'carry', n: base, text: '前面的階段留下來的警戒' })
  parts.push(...pre.map((p) => ({ ...p })))
  return parts
}

/**
 * 第 n 段開地圖時的起始警戒的明細（start 是夾值之後的起始警戒）。第 1 段從進來時的明細起算，之後的段從前一段留下來的（carry）起算
 * （都含開地圖之前事件加減的，見 heldParts）；再加連動與詞條的加減、選路時潛行或交涉沒過的加成（extra）。
 */
export function stageParts(k: Pick<Kernel, 'content'>, run: Run, n: number, extra: number, start: number): AlertPart[] {
  const parts: AlertPart[] = [...heldParts(run, n)]
  parts.push(...deltaParts(k, run, n))
  if (extra !== 0) parts.push({ why: 'route_fail', n: extra, text: `選路時沒有成功，警戒 ${signed(extra)}` })
  return fitParts(parts, start)
}

/** 「再來一次」（replay）：照舊的明細，加一筆「上一次進去時加的」讓加總等於離開時的警戒。 */
export function replayParts(was: readonly AlertPart[] | undefined, startAlert: number, left: number): AlertPart[] {
  const base = was && was.length > 0 ? [...was] : startAlert !== 0 ? [{ why: 'other' as const, n: startAlert, text: '進來時的警戒' }] : []
  const n = left - sumParts(base)
  return n !== 0 ? [...base, { why: 'carry', n, text: '上一次進去時加的' }] : base
}
