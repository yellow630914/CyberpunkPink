// L6 功能 media 的戰鬥行動：攝影臂（MEDIA 2.2 節；ITEMS 第 6 節；dev/work/M5-media-cam.md 要做的 1）。
// 戴著攝影臂戰鬥不佔行動點、不扣回復；只有「收合或拆裝」花 cam.arm_ap（預設 1）點行動點：
//   收合／展開  身上戴著的攝影臂收起來（這一場不錄）、再展開
//   夾在這裡    背包裡沒戴著的攝影臂拆下來夾在這個地點（固定機位）；戰鬥中不能換地方，所以只有「夾在這裡」與「收回來」
//   收回來      夾在這個地點的攝影臂拆下來收進背包（不再錄）；夾在別處的收不了（照舊只收這裡的）
// 戰鬥中只改單位身上的記錄（unit.ext.media，格式 lens.ts 的 ArmUnitExt）；戰鬥結束時：
//   紀錄（record.ts 的 fromBattle）照 adjustOf 讀它：收合的人沒有隨身鏡頭、這一場夾上的多一台固定機位、收走的少一台；
//   狀態（onEnd）把夾上、收走寫進 media.cam，物品跟著進出背包（夾上 −1、收回 +1；W91；戰鬥中提交別的報告是被擋的，所以不能當場寫）。

import type { BattleActionDef, BattlePick, BattleRun, BattleUnit, BattleView, Change, GameState, Kernel } from '../../core'
import { BattleBlocked, countItem, toMinutes, unitTag } from '../../core'
import type { ArmUnitExt } from './lens'
import { armExtOf, armStock, camItem, placeNow, samePlace, wearers } from './lens'
import { CAM_NAME, OWNER, isText, mediaRules, readMedia } from './model'
import type { Placed } from './model'

export const ARM_ACTION = 'media_arm'

const kOf = (view: Pick<BattleView, 'k'>): Kernel => view.k as unknown as Kernel

interface Option { value: string; label: string; blocks: string[] }

/** 這一場所有我方單位已經記下的夾上與收走。 */
function pending(battle: Pick<BattleView['battle'], 'units'>): { clamp: string[]; unclamp: string[] } {
  const clamp: string[] = []
  const unclamp: string[] = []
  for (const u of Object.values(battle.units)) {
    if (u.side !== 'ally') continue
    const e = armExtOf(u)
    clamp.push(...(e.clamp ?? []))
    unclamp.push(...(e.unclamp ?? []))
  }
  return { clamp, unclamp }
}

/** 這個單位現在可以做的攝影臂動作（每一項的 blocks 是現在做不到的原因；空的就是做得到）。 */
function optionsOf(view: Pick<BattleView, 'k' | 'state' | 'battle'>, u: BattleUnit): Option[] {
  const k = kOf(view)
  const state: GameState = view.state
  if (u.side !== 'ally' || !u.actor || !state.actors[u.actor]) return []
  const out: Option[] = []
  const e = armExtOf(u)
  const worn = wearers(k, state)
  if (worn.includes(u.actor)) out.push(e.folded ? { value: 'unfold', label: '展開攝影臂', blocks: [] } : { value: 'fold', label: '收合攝影臂（這一場不錄）', blocks: [] })
  const pend = pending(view.battle)
  const m = readMedia(state)
  // 夾著的已經離開背包（W91）：背包裡的攝影臂只扣戴著的與這一場已經記下要夾的
  const arms: Placed[] = m.placed.filter((c) => c.kind === 'arm')
  const stock = armStock(k, state)
  const total = stock.reduce((n, a) => n + a.qty, 0)
  const free = total - worn.length - pend.clamp.length
  for (const a of stock) {
    const claimed = pend.clamp.filter((i) => i === a.item).length
    out.push({ value: `clamp:${a.item}`, label: `把${a.name}夾在這裡`, blocks: free <= 0 || a.qty <= claimed ? [`背包裡沒有多的${a.name}可以夾：戴著的與這一場已經夾上的都佔一件。`] : [] })
  }
  const here = placeNow(state)
  for (const c of arms) {
    if (pend.unclamp.includes(c.id)) continue
    const at = samePlace(c.at, here)
    out.push({ value: `unclamp:${c.id}`, label: `收回夾在${at ? '這裡' : '別處'}的${(c.item ? camItem(k, c.item)?.name : undefined) ?? CAM_NAME.clamp}`, blocks: at ? [] : ['那一台夾在別的地方，戰鬥中不能換地方，只能收回夾在這裡的。'] })
  }
  return out
}

const NONE = '身上沒有攝影臂，背包裡也沒有可以夾的，夾著的也不在這裡。'

const setExt = (u: BattleUnit, next: ArmUnitExt): void => {
  const prev = (u.ext.media as Record<string, unknown> | undefined) ?? {}
  u.ext.media = { ...prev, ...next }
}

export const armAction: BattleActionDef = {
  id: ARM_ACTION, owner: OWNER, name: '攝影臂', desc: '收合或展開身上的攝影臂，或把背包裡的攝影臂夾在這個地點、把夾在這裡的收回來：花行動點（戴著不佔行動點）。',
  group: 'supply', icon: 'camera', modes: ['meat'], target: 'none', order: 44,
  has: (view, u) => optionsOf(view, u).length > 0,
  cost: (view) => ({ ap: mediaRules(kOf(view)).cam.arm_ap }),
  blocks: (view, u) => {
    const opts = optionsOf(view, u)
    if (opts.length === 0) return [NONE]
    return opts.every((o) => o.blocks.length > 0) ? [...new Set(opts.flatMap((o) => o.blocks))] : []
  },
  picks: (view, u): BattlePick[] => {
    const opts = optionsOf(view, u)
    if (opts.length === 0) return []
    return [{ key: 'arm', label: '攝影臂', kind: 'choice', required: true, options: opts.map((o) => ({ value: o.value, label: o.label, blocks: o.blocks })) }]
  },
  run: (run: BattleRun, u: BattleUnit, _t, input) => {
    const opts = optionsOf({ k: run.k, state: run.state, battle: run.battle } as unknown as BattleView, u)
    if (opts.length === 0) throw new BattleBlocked([NONE])
    const want = input.pick?.arm
    const found = opts.find((o) => o.value === want)
    if (!found) throw new BattleBlocked([want === undefined ? '要選做哪一件事。' : '現在做不了這件事。'])
    if (found.blocks.length > 0) throw new BattleBlocked(found.blocks)
    const e = armExtOf(u)
    const [what, ref] = [found.value.split(':')[0]!, found.value.slice(found.value.indexOf(':') + 1)]
    if (what === 'fold') { setExt(u, { ...e, folded: true }); run.say(`${unitTag(u)} 把攝影臂收合起來：這一場它不錄了。`, 'media', { unit: u.id, arm: 'fold' }, u) }
    else if (what === 'unfold') { const { folded: _f, ...rest } = e; u.ext.media = rest; run.say(`${unitTag(u)} 把攝影臂展開：它又開始錄了。`, 'media', { unit: u.id, arm: 'unfold' }, u) }
    else if (what === 'clamp') { setExt(u, { ...e, clamp: [...(e.clamp ?? []), ref] }); run.say(`${unitTag(u)} 把攝影臂拆下來夾在這裡。`, 'media', { unit: u.id, arm: 'clamp', item: ref }, u) }
    else { setExt(u, { ...e, unclamp: [...(e.unclamp ?? []), ref] }); run.say(`${unitTag(u)} 把夾在這裡的攝影臂收了回來。`, 'media', { unit: u.id, arm: 'unclamp', cam: ref }, u) }
  },
}

/** 戰鬥結束時：這一場夾上的（物品 −1、記進 placed）、收走的（拿掉那一筆、物品 +1）寫成變更（沒有就回 undefined）。 */
export function endChanges(k: Kernel, state: GameState, battle: Pick<BattleView['battle'], 'units'>): { changes: Change[]; lines: string[] } | undefined {
  const pend = pending(battle)
  if (pend.clamp.length + pend.unclamp.length === 0) return undefined
  const at = placeNow(state)
  const have = new Map(readMedia(state).placed.map((c) => [c.id, c]))
  const since = toMinutes(state.time)
  const taken = new Map<string, number>()
  const changes: Change[] = [
    ...pend.unclamp.flatMap((id): Change[] => {
      const c = have.get(id)
      return c ? [{ op: 'media.cam', drop: id }, ...(c.item ? [{ op: 'item', id: c.item, qty: 1 } as Change] : [])] : []
    }),
    ...pend.clamp.filter(isText).flatMap((item): Change[] => {
      // 打完這一場背包裡已經沒有那一件了（戰鬥中被用掉、被搶）：夾不上，略過
      const want = (taken.get(item) ?? 0) + 1
      if (countItem(state.inventory, item) < want) return []
      taken.set(item, want)
      const grade = camItem(k, item)?.grade ?? 1
      return [{ op: 'item', id: item, qty: -1 }, { op: 'media.cam', set: { kind: 'arm', item, grade, at: { ...at }, since } }]
    }),
  ]
  return changes.length > 0 ? { changes, lines: [] } : undefined
}
