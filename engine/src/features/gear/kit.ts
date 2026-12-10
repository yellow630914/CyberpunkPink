// L6 裝備：夥伴進名冊時帶著的起始裝備（0dc；B120；dev/work/0dc-partner-kit.md）。
// 資料：內容 npc 多讀 kit: [{ id, qty? }]（格式同出身的 kit_free；NPCS 第 4 節「夥伴的起始裝備」那張表匯入）。
// 掛 report.after：一份報告裡有 roster.join 變更，就看加入的那個人有沒有 kit：
//   - 每一位只給一次（旗標 kit_given:<npc>）；離開名冊再進來不再給
//   - 東西放進共用的背包（成品每一件各一疊、編號 kit_<npc>_<n>），武器放進那個人的攜帶格；格子已經有東西的不蓋掉（東西留在背包）
//   - 認不得的 id 略過（資料檢查的事，不在這裡丟例外）；什麼都沒給就沒有報告
// 報告 gear.kit：每次提交一份，一行一個人（「X帶著自己的Y。」）。
// 不另開掛點、不加效果；這個檔只讀 npc 內容與自己的 ext.gear。

import type { Change, GameState, ItemEntry, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { clone, isRecord, entryWho } from '../../core'
import { gearBlueprint, giveChanges, wearChanges, wearOf } from './creation'
import type { WearPick } from './creation'
import { gearOf } from './model'

export const KIT_ACTION = 'gear.kit'
export const KIT_FLAG = 'kit_given:'

interface KitLine { id: string; qty: number }

/** 一位夥伴的 kit（格式不對的條目略過）。 */
function kitOfNpc(k: Kernel, who: string): KitLine[] {
  const raw = (k.content.has('npc', who) ? (k.content.get('npc', who) as unknown as { kit?: unknown }) : undefined)?.kit
  if (!Array.isArray(raw)) return []
  const out: KitLine[] = []
  for (const e of raw) {
    if (!isRecord(e) || typeof e.id !== 'string' || e.id.length === 0) continue
    out.push({ id: e.id, qty: Number.isInteger(e.qty) && (e.qty as number) >= 1 ? (e.qty as number) : 1 })
  }
  return out
}

const taken = (state: GameState, uid: string): boolean => state.inventory.some((s) => (s.data as { uid?: string } | undefined)?.uid === uid)

/** 這份報告裡加入名冊的人的起始裝備（沒有要給的回 undefined）。 */
export function kitAfterJoin(k: Kernel, state: GameState, changes: readonly Change[]): ReportDraft[] | void {
  const out: Change[] = []
  const timeline: TimelineBeat[] = []
  const sim = clone(state)
  const seen = new Set<string>()
  for (const c of changes) {
    if (c.op !== 'roster.join' || typeof c.who !== 'string') continue
    const who = c.who
    if (seen.has(who) || !state.actors[who] || state.flags[`${KIT_FLAG}${who}`]) continue
    seen.add(who)
    const given: Change[] = []
    const picks: WearPick[] = []
    const names: string[] = []
    let n = 0
    const free = (): string => {
      for (;;) {
        n++
        const uid = `kit_${who}_${n}`
        if (!taken(sim, uid) && !given.some((g) => g.op === 'item' && (g.data as { uid?: string } | undefined)?.uid === uid)) return uid
      }
    }
    const used = new Set<string>()
    const g0 = gearOf(state, who)
    for (const { id, qty } of kitOfNpc(k, who)) {
      const bp = gearBlueprint(k, id)
      const isItem = k.content.has('item', id)
      if (!bp && !isItem) continue
      if (bp) {
        for (let i = 0; i < qty; i++) {
          const uid = free()
          given.push(...giveChanges(k, id, 1, `kit_${who}_`, Number(uid.slice(`kit_${who}_`.length))))
          const w = wearOf(k, id, uid)
          const empty = w !== undefined && w.slots.every((s) => !(g0[w.group] as Record<string, string | undefined>)[s] && !used.has(`${w.group}:${s}`))
          if (w && empty) {
            picks.push(w)
            for (const s of w.slots) used.add(`${w.group}:${s}`)
          }
          names.push(bp.name)
        }
      } else {
        given.push(...giveChanges(k, id, qty, `kit_${who}_`, 0))
        names.push(k.content.get<ItemEntry>('item', id)?.name ?? id)
      }
    }
    if (given.length === 0) continue
    out.push(...given, ...wearChanges(picks, who), { op: 'flag', key: `${KIT_FLAG}${who}`, value: true })
    timeline.push({ layer: 'meat', actor: who, text: `${entryWho(state, who)}帶著自己的${[...new Set(names)].join('、')}。` })
  }
  if (out.length === 0) return
  return [{
    kind: 'action', action: KIT_ACTION, location: clone(state.location), party: [], timeline, changes: out,
    outcome: { result: 'ok', summary: timeline.map((t) => t.text).join('') },
  }]
}
