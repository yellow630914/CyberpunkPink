// studio/world：編輯器換任務點的種類時，寫過的結果跟著搬；引擎不會讀的那幾格提醒（v0.1.9-hotfix I1）。
// 選擇只照選項的結果走，別的種類只照任務點自己的（quest/run.ts 的 settleNode）；寫在另一邊的不會發生。
// 搬不了的留在原地：動作、選項寫錯邊由載入檢查報錯，成功、失敗這些載入檢查不說，由 unreadWarnings 提醒。純函式。

import type { ContentEntry } from '../../core'
import { isRecord } from '../../core'
import { recs } from './endings'
import type { Rec } from './questPaths'
import { flagsIn, picks } from './questPaths'
import type { WorldProblem } from './types'

const ACTIONS = ['check', 'combat', 'netfight', 'opinion'] as const
const SIDES = ['success', 'fail', 'alt'] as const
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** 從 from 搬幾格到 to；to 已經寫了的不蓋 */
function move(from: Rec, to: Rec, keys: readonly string[]): void {
  for (const k of keys) if (from[k] !== undefined && to[k] === undefined) { to[k] = from[k]; delete from[k] }
}

/** 接下去走的是哪個選項：立接續旗標的，再來是走到不是失敗的結局的，再來是第一個寫了成功的 */
function mainOption(options: readonly unknown[], flags: readonly string[], failed: ReadonlySet<unknown>): Rec | undefined {
  const all = options.filter((o): o is Rec => isRecord(o) && o.goes !== 'alt' && isRecord(o.success))
  const win = (o: Rec): Rec => o.success as Rec
  return all.find((o) => flagsIn(win(o)).some((f) => flags.includes(f))) ?? all.find((o) => win(o).complete && !failed.has(win(o).complete)) ?? all[0]
}

/**
 * 換了種類、或選擇加了第一個選項：was 是改之前的這一步，now 是改之後的；flags 是後面的步驟等著的旗標，failed 是失敗的結局。不用搬就原樣回 now。
 * - 變成選擇：結果與動作搬進第一個還沒寫結果的選項；還沒有選項就留在任務點上，加了第一個選項再搬。
 * - 從選擇變成別的：接下去走的那個選項的成功搬回來，會失敗的種類連失敗，同一種動作連動作；別的選項原樣留著。
 * - 選項全部拿掉：接續的旗標與結局留在任務點上，等下一個選項。
 */
export function carryResults(was: unknown, now: unknown, flags: readonly string[], failed: ReadonlySet<unknown>): unknown {
  if (!isRecord(was) || !isRecord(now)) return now
  // 不是選擇的，留下來的選項拿光了：空的那一格也拿掉（載入檢查連空的都算錯，表單上沒有鈕清得掉）
  if (now.kind !== 'choice' && Array.isArray(now.options) && now.options.length === 0) { const { options: _none, ...rest } = now; return carryResults(was, rest, flags, failed) }
  if (now.wait_for !== undefined) return now
  const had = list(was.options), options = list(now.options), switched = was.kind !== now.kind
  if (now.kind === 'choice' && options.length > 0 && (switched || had.length === 0)) {
    // 剛搬走成功的那一個（還留著失敗、動作或條件）優先，再來是第一個還沒寫的
    const free = (o: unknown): o is Rec => isRecord(o) && o.goes === undefined && o.success === undefined
    const used = options.findIndex((o) => free(o) && Object.keys(o).some((k) => k !== 'label')), j = used >= 0 ? used : options.findIndex(free)
    if (j < 0 || ![...SIDES, ...ACTIONS].some((k) => now[k] !== undefined)) return now
    const node = { ...now }, opt = { ...(options[j] as Rec) }
    move(node, opt, SIDES)
    if (ACTIONS.every((k) => opt[k] === undefined)) move(node, opt, ACTIONS.filter((k) => node[k] !== undefined).slice(0, 1))
    return { ...node, options: options.map((o, x) => (x === j ? opt : o)) }
  }
  if (now.kind === 'choice') {
    if (switched || had.length === 0 || options.length > 0 || now.success !== undefined) return now
    const win = mainOption(had, flags, failed)?.success as Rec | undefined, kept = flagsIn(win).filter((f) => flags.includes(f))
    const success = { ...(kept.length > 0 ? { set_flags: kept } : {}), ...(win?.complete ? { complete: win.complete } : {}) }
    return Object.keys(success).length > 0 ? { ...now, success } : now
  }
  const from = was.kind === 'choice' && now.success === undefined ? mainOption(options, flags, failed) : undefined
  if (!from) return now
  const node: Rec = { ...now }, opt = { ...from }
  move(opt, node, now.kind === 'story' ? ['success'] : ['success', 'fail', ...ACTIONS.filter((k) => k === now.kind)])
  if (now.kind === 'check' && isRecord(node.check) && node.check.alt_on !== undefined) move(opt, node, ['alt'])
  // 搬空了、連字都沒打的選項不留
  const left = options.map((o) => (o === from ? opt : o)).filter((o) => !isRecord(o) || Object.entries(o).some(([k, v]) => k !== 'label' || (typeof v === 'string' && v.trim() !== '')))
  if (left.length > 0) node.options = left; else delete node.options
  return node
}

const filled = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : isRecord(v) && Object.keys(v).length > 0)
const NAME: Readonly<Record<string, string>> = { success: '成功', fail: '失敗', alt: '第三種結果', options: '選項', check: '檢定', combat: '現實戰鬥', netfight: '網內戰鬥', opinion: '輿論戰', adult_scene: '成人場景' }

/** 任務點與選項裡寫了、可是引擎不會讀、載入檢查也不說的結果。不算錯、不擋存。 */
export function unreadWarnings(quest: ContentEntry): WorldProblem[] {
  const out: WorldProblem[] = []
  list(quest.nodes).forEach((n, i) => {
    if (!isRecord(n)) return
    const title = typeof n.title === 'string' && n.title.trim() ? `任務點「${n.title.trim()}」` : `第 ${i + 1} 個任務點`
    const say = (path: string, msg: string): void => { out.push({ level: 'warning', source: 'warning', code: 'unread', path, msg }) }
    if (n.wait_for !== undefined) {
      for (const k of ['fail', 'alt', 'options', ...ACTIONS]) if (filled(n[k])) say(`nodes[${i}].${k}`, `${title}等別處做完，做完只照「成功」走，「${NAME[k]}」不會發生：清掉它，或拿掉「等別處做完」。`)
      return
    }
    /** 一處自己結算的結果：任務點自己，或一個選項 */
    const site = (at: Rec, path: string, who: string, kind: unknown): void => {
      const alt = at.goes === 'alt' || (isRecord(at.check) && at.check.alt_on !== undefined)
      const calm = kind === 'story' || kind === undefined
      if (at.goes === 'alt' && isRecord(at.alt) && filled(at.success)) say(`${path}.success`, `${who}直接走「第三種結果」，「成功」不會發生：清掉其中一個。`)
      if (calm && filled(at.fail)) say(`${path}.fail`, `${who}沒有檢定也沒有戰鬥，不會失敗，「失敗」不會發生：接一個會失敗的動作，或清掉它。`)
      if (!alt && filled(at.alt)) say(`${path}.alt`, `${who}沒有地方走到「第三種結果」，它不會發生：在檢定寫什麼時候走它，或清掉它。`)
      if (calm && isRecord(at.adult_scene) && at.adult_scene.when === 'fail') say(`${path}.adult_scene`, `${who}不會失敗，失敗才開的「成人場景」不會發生：改成別的時機，或清掉它。`)
    }
    const fights = [n, ...list(n.options)].some((o) => isRecord(o) && (o.combat !== undefined || o.netfight !== undefined))
    if (n.grade !== undefined && !fights) say(`nodes[${i}].grade`, `${title}沒有現實戰鬥也沒有網內戰鬥，用不到「等級」：清掉它。`)
    if (n.kind !== 'choice') { site(n, `nodes[${i}]`, title, n.kind); return }
    if (!picks(n)) return
    for (const k of SIDES) if (filled(n[k])) say(`nodes[${i}].${k}`, `${title}是選擇，只照選了的選項走，寫在任務點自己的「${NAME[k]}」不會發生：搬到選項裡，或清掉它。`)
    list(n.options).forEach((o, j) => {
      if (isRecord(o)) site(o, `nodes[${i}].options[${j}]`, `${title}的${typeof o.label === 'string' && o.label.trim() ? `選項「${o.label.trim()}」` : `第 ${j + 1} 個選項`}`, ACTIONS.find((k) => o[k] !== undefined))
    })
  })
  return out
}

/** 載入檢查說「這種任務點不用這一格」的那一句，寫成編輯器上的名字；別的訊息原樣。 */
export function plainKindMsg(quest: ContentEntry, msg: string, labels: Readonly<Record<string, string>>): string {
  const m = /：nodes\[(\d+)\]\.\w+：kind 是 (\w+) 的任務點不用 (\w+)$/.exec(msg.replace(/。$/, ''))
  if (!m) return msg
  const title = recs(quest.nodes)[Number(m[1])]?.title
  const who = typeof title === 'string' && title.trim() ? `任務點「${title.trim()}」` : `第 ${Number(m[1]) + 1} 個任務點`
  const names: Readonly<Record<string, string>> = { ...NAME, commission: '委託', variants: '傳奇終幕的版本' }
  return `${who}的種類是「${labels[m[2]!] ?? m[2]}」，用不到「${names[m[3]!] ?? m[3]}」：改回原本的種類，或清掉它。`
}
