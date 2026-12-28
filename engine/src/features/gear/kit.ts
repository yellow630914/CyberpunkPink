// L6 裝備：夥伴進名冊時帶著的起始裝備（0dc；B120；dev/work/0dc-partner-kit.md）。
// 資料：內容 npc 多讀 kit: [{ id, qty? }]（格式同出身的 kit_free；NPCS 第 4 節「夥伴的起始裝備」那張表匯入）。
// 掛 report.after：一份報告裡有 roster.join 變更，就看加入的那個人有沒有 kit：
//   - 每一位只給一次（旗標 kit_given:<npc>）；離開名冊再進來不再給
//   - 東西放進共用的背包（成品每一件各一疊、編號 kit_<npc>_<n>），武器放進那個人的攜帶格；格子已經有東西的不蓋掉（東西留在背包）
//   - 0g1：kit 裡穿得上的衣物（服裝物品、襪）直接穿在她身上（暫定：上身、下身、鞋，加過膝襪等；NPCS 第 4 節表）；一格已經有東西的不蓋掉；
//     有穿衣物的立旗標 kit_wear:<npc>。舊存檔：save.loaded 的 repairKitWear 只補「給過 kit、沒立 kit_wear、而且身上沒穿任何東西」的夥伴，補一次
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
export const KIT_WEAR_FLAG = 'kit_wear:'

interface KitLine { id: string; qty: number }
/** 讀檔補發的變更，與每個人一句「X帶著自己的Y。」 */
interface KitFix { changes: Change[]; lines: string[] }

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
  // 每一份報告都會問到這裡（走一步也是）：沒有人加入就不複製整份狀態
  if (!changes.some((c) => c.op === 'roster.join')) return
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
    const dressed: string[] = []
    let dressKit = false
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
        const name = k.content.get<ItemEntry>('item', id)?.name ?? id
        // 穿得上的衣物（0g1）：穿在身上（一件）；那一格已經有東西的不蓋掉，留在背包
        const w = wearOf(k, id, id)
        if (w) {
          dressKit = true
          if (w.slots.every((s) => !(g0[w.group] as Record<string, string | undefined>)[s] && !used.has(`${w.group}:${s}`))) {
            picks.push(w)
            for (const s of w.slots) used.add(`${w.group}:${s}`)
            dressed.push(name)
            continue
          }
        }
        names.push(name)
      }
    }
    if (given.length === 0) continue
    out.push(...given, ...wearChanges(picks, who), { op: 'flag', key: `${KIT_FLAG}${who}`, value: true })
    if (dressKit) out.push({ op: 'flag', key: `${KIT_WEAR_FLAG}${who}`, value: true })
    const who_ = entryWho(state, who)
    if (names.length > 0) timeline.push({ layer: 'meat', actor: who, text: `${who_}帶著自己的${[...new Set(names)].join('、')}。` })
    if (dressed.length > 0) timeline.push({ layer: 'meat', actor: who, text: `${who_}身上穿著${[...new Set(dressed)].join('、')}。` })
  }
  if (out.length === 0) return
  return [{
    kind: 'action', action: KIT_ACTION, location: clone(state.location), party: [], timeline, changes: out,
    outcome: { result: 'ok', summary: timeline.map((t) => t.text).join('') },
  }]
}

/**
 * 舊存檔的補穿（0g1；掛 save.loaded）：給過起始裝備（旗標 kit_given）、還沒補過衣物（沒有 kit_wear）、而且身上沒穿任何東西的夥伴，
 * 把 kit 裡穿得上的衣物放進背包並穿上，立旗標 kit_wear。穿著格有任何一件、或被鎖著的人不動（玩家自己脫光的、立過旗標的，也不會再補）。
 * 不是報告，只回變更（和 world 的 repairStreetPosition 一樣）；沒有要補的是 undefined。
 */
export const repairKitWear = (k: Kernel, state: GameState): Change[] | undefined => wearFix(k, state)?.changes

function wearFix(k: Kernel, state: GameState): KitFix | undefined {
  const out: Change[] = []
  const lines: string[] = []
  for (const who of Object.keys(state.actors)) {
    if (who === state.pc || !state.flags[`${KIT_FLAG}${who}`] || state.flags[`${KIT_WEAR_FLAG}${who}`]) continue
    const g = gearOf(state, who)
    if (Object.keys(g.worn).length > 0 || (g.locks ?? []).length > 0) continue
    const picks: WearPick[] = []
    const used = new Set<string>()
    const given: Change[] = []
    const names: string[] = []
    for (const { id, qty } of kitOfNpc(k, who)) {
      if (gearBlueprint(k, id) || !k.content.has('item', id)) continue
      const w = wearOf(k, id, id)
      if (!w || !w.slots.every((s) => !(g[w.group] as Record<string, string | undefined>)[s] && !used.has(`${w.group}:${s}`))) continue
      given.push(...giveChanges(k, id, qty, `kit_${who}_`, 0))
      picks.push(w)
      names.push(k.content.get<ItemEntry>('item', id)?.name ?? id)
      for (const s of w.slots) used.add(`${w.group}:${s}`)
    }
    if (picks.length === 0) continue
    out.push(...given, ...wearChanges(picks, who), { op: 'flag', key: `${KIT_WEAR_FLAG}${who}`, value: true })
    lines.push(`${entryWho(state, who)}身上穿著${[...new Set(names)].join('、')}。`)
  }
  return out.length > 0 ? { changes: out, lines } : undefined
}

/**
 * 舊存檔的補發（v0.1.7 F26；掛 save.loaded）：在名冊上、卻從來沒給過起始裝備（沒有 kit_given）的夥伴，照進名冊那一次的規矩補一次。
 * 沒有的話潛網者在現實戰裡兩手空空，每回合什麼都不做。格子已經有東西的不蓋掉，多的留在背包。不是報告，只回變更。
 */
export const repairKit = (k: Kernel, state: GameState): Change[] | undefined => kitFix(k, state)?.changes

function kitFix(k: Kernel, state: GameState): KitFix | undefined {
  if (!k.conditions.kinds().includes('in_roster')) return undefined
  const joined = Object.keys(state.actors).filter((who) => who !== state.pc && !state.flags[`${KIT_FLAG}${who}`]
    && k.conditions.test({ kind: 'in_roster', who } as never, { state, stats: k.stats, timeRules: k.timeRules }))
  const out = kitAfterJoin(k, state, joined.map((who) => ({ op: 'roster.join', who }) as Change))
  return out ? { changes: out.flatMap((r) => r.changes), lines: out.map((r) => r.outcome.summary) } : undefined
}

/**
 * 讀檔修復的報告（save.repair）加寫補給了誰（掛 report.before；v0.1.8 G4）：不寫的話紀錄只有「得到 通用手槍框 初版 ×1」，看起來像主角拿到。
 * 和 save.loaded 那一刻同一份狀態、同一個算法，所以寫的就是補的那幾樣。
 */
export function repairKitLines(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines: string[] } | undefined {
  if (draft.action !== 'save.repair') return undefined
  const lines = [wearFix(k, state), kitFix(k, state)].flatMap((x) => x?.lines ?? [])
  return lines.length > 0 ? { changes: [], lines } : undefined
}
