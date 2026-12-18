// L6 功能 scene 的掛載（0kn-S4；dev/work/0kn-scene-items.md「使用者的決定」；LEWD_SYSTEM「掛載」）。
// 掛載是道具的連接（LinkRec kind 'item'）多幾個性質，不是新系統：資料寫 scene.mount（model.ts 的 MountDef）。
//   不佔手（by 的部位不被這條連接佔住）、換體位不斷、不算「碰到彼此」；
//   帶出場：場景結束時存在戴的人身上（actor.ext.scene_mounts，這個檔的 MountRec），變成場外的狀況；下一場開始自動接回（用出一次、0 行動點）；
//   上鎖：lock_dc／key；解開沿用行動 unstate（加 link 鍵），場外用 unmountDraft；
//   帶標籤（grants）：掛點 scene.grants，wearing 與 scene_vs_beast 這類條件經它讀；
//   保養（upkeep_per_use）：每次用出扣錢；高潮（drop_on_climax）：寫了才拿掉。
// 這裡放：場外也用得到的東西（存在角色身上的紀錄、標籤、解開、畫面資料）。場景裡的結算在 play.ts。
// 場外每天的效果先不做，只記錄與顯示。

import type { Actor, ActorId, GameState, Kernel, ReportDraft } from '../../core'
import { checkParts, clone, deriveRng, isRecord, makeCheck } from '../../core'
import type { LinkRec, MountDef } from './model'
import { beat, partName, sceneDefOf, sceneRawOf } from './model'

/** actor.ext 的鍵：帶出場的掛載（MountRec 的陣列）。和 actor.ext.scene（誰會什麼）分開放，夜課那邊整份重寫時不會洗掉它。 */
export const MOUNT_EXT = 'scene_mounts'

/** 身上掛著的一件（存在戴的人身上）：哪件道具、誰放的、放的人用的部位、掛在戴的人的哪個部位。 */
export interface MountRec { item: string; by: ActorId; mine: string; theirs: string }

declare module '../../core' {
  interface HookMap {
    /**
     * 問一個人身上掛著的東西給了哪些標籤（掛點由 features/scene 宣告並回答；gear 的 wearing、cyberware 的 beast 只認名字來問，不 import）：
     * 回傳 [{ id: 物品 id, tags: 標籤 }]。場景進行中看場景裡的連接，沒有場景看帶出場的紀錄。
     */
    'scene.grants': [{ state: GameState; actor: ActorId }, Array<{ id: string; tags: string[] }> | void]
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 角色身上帶出場的掛載（格式不對的略過；只讀，不改）。 */
export function carriedMounts(actor: Actor | undefined): MountRec[] {
  const raw = actor?.ext[MOUNT_EXT]
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is MountRec => isRecord(x) && isText(x.item) && isText(x.by) && isText(x.mine) && isText(x.theirs)).map((x) => ({ item: x.item, by: x.by, mine: x.mine, theirs: x.theirs }))
}

/** 一條連接寫成帶出場的紀錄。 */
export const recOf = (l: Pick<LinkRec, 'source' | 'by' | 'mine' | 'theirs'>): MountRec => ({ item: l.source, by: l.by, mine: l.mine, theirs: l.theirs })

/** 這個人現在身上掛著的：場景進行中、而且這一場已經接過他的（SceneRaw.mounted）看場景裡的連接；否則看帶出場的紀錄。 */
export function liveMounts(state: GameState, id: ActorId): MountRec[] {
  const s = sceneRawOf(state)
  if (s && (s.mounted ?? []).includes(id)) return s.links.filter((l) => l.mount && l.to === id).map(recOf)
  return carriedMounts(state.actors[id])
}

/** 一件道具的掛載資料（沒有寫 scene.mount 是 undefined）。 */
export const mountOf = (k: Pick<Kernel, 'content'>, item: string): MountDef | undefined => sceneDefOf(k, 'item', item)?.def.mount

/** 鎖：寫了 lock_dc 或 key 就是鎖著的。 */
export function lockOf(def: MountDef | undefined): { locked: boolean; dc?: number; key?: string } {
  if (!def || (def.lock_dc === undefined && def.key === undefined)) return { locked: false }
  return { locked: true, ...(def.lock_dc !== undefined ? { dc: def.lock_dc } : {}), ...(def.key !== undefined ? { key: def.key } : {}) }
}

/** 持有這把鑰匙嗎：背包是主角的，所以只有主角拿得出鑰匙（NPC 沒有背包）。 */
export const holdsKey = (state: GameState, who: ActorId, key: string | undefined): boolean => key !== undefined && who === state.pc && state.inventory.some((x) => x.id === key && x.qty > 0)

/** 掛點 scene.grants 的回答：這個人身上掛著的東西給的標籤。 */
export function grantsOf(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId): Array<{ id: string; tags: string[] }> | undefined {
  const out: Array<{ id: string; tags: string[] }> = []
  for (const m of liveMounts(state, actor)) {
    const tags = mountOf(k, m.item)?.grants
    if (tags && tags.length > 0) out.push({ id: m.item, tags: [...tags] })
  }
  return out.length > 0 ? out : undefined
}

/** 畫面用的一條掛著的東西（場景裡的角色卡與座位、場外的角色卡）。 */
export interface MountInfo {
  item: string
  name: string
  /** 掛在戴的人的哪個部位 */
  part: string
  part_name: string
  by: ActorId
  /** 鎖著嗎、鎖的 DC（只有鑰匙的鎖沒有 DC）、鑰匙（物品 id 與名字）、主角有沒有那把鑰匙 */
  locked: boolean
  lock_dc?: number
  key?: string
  key_name?: string
  has_key: boolean
  /** 場景裡的連接 id（場外沒有） */
  link?: number
  /** 戴的人高潮時會拿掉 */
  drop_on_climax: boolean
  /** 掛著時給的標籤 */
  grants: string[]
}

/** 這個人身上掛著的每一件（沒有、或道具資料查不到的略過）。 */
export function mountInfos(k: Pick<Kernel, 'content'>, state: GameState, id: ActorId): MountInfo[] {
  const s = sceneRawOf(state)
  const live = s && (s.mounted ?? []).includes(id)
  const recs: Array<MountRec & { link?: number }> = live ? s!.links.filter((l) => l.mount && l.to === id).map((l) => ({ ...recOf(l), link: l.id })) : carriedMounts(state.actors[id])
  const out: MountInfo[] = []
  for (const m of recs) {
    const info = sceneDefOf(k, 'item', m.item)
    if (!info) continue
    const lock = lockOf(info.def.mount)
    out.push({
      item: m.item, name: info.name, part: m.theirs, part_name: partName(m.theirs), by: m.by, locked: lock.locked, ...(lock.dc !== undefined ? { lock_dc: lock.dc } : {}),
      ...(lock.key !== undefined ? { key: lock.key, key_name: (k.content.get(`item`, lock.key)?.name as string | undefined) ?? lock.key } : {}), has_key: holdsKey(state, state.pc ?? '', lock.key),
      ...(m.link !== undefined ? { link: m.link } : {}), drop_on_climax: info.def.mount?.drop_on_climax === true, grants: [...(info.def.mount?.grants ?? [])],
    })
  }
  return out
}

// ---- 場外解開（角色卡或背包的「解開」） ----

/** 場外的解開每試一次花幾分鐘（有鑰匙是 1 分鐘）；沒有行動點，所以用時間擋住一直重試。 */
export const UNMOUNT_MINUTES = { picked: 10, keyed: 1 } as const

/** 一個人身上這件掛著的東西，現在在場外解不解得開：解得開是 null，不能是原因（一句）。有場景進行中要在場景裡解。 */
export function unmountBlock(k: Kernel, state: GameState, id: ActorId, item: string): string | null {
  if (sceneRawOf(state)) return '成人場景進行中：要在場景裡解開。'
  if (!state.pc || !state.actors[state.pc]) return '還沒有主角。'
  const a = state.actors[id]
  if (!a) return '找不到這個人。'
  if (!carriedMounts(a).some((m) => m.item === item)) return '身上沒有掛著這一件。'
  const info = sceneDefOf(k, 'item', item)
  const lock = lockOf(info?.def.mount)
  if (lock.locked && lock.dc === undefined && !holdsKey(state, state.pc, lock.key)) return `「${info?.name ?? item}」鎖著：要有鑰匙「${(lock.key ? k.content.get('item', lock.key)?.name : undefined) ?? lock.key ?? ''}」才解得開。`
  return null
}

/**
 * 場外解開一件掛著的東西（0kn-S4）：有鑰匙免檢定（1 分鐘）；沒有鑰匙就由主角擲一次機械（技術屬性）的檢定，DC 照鎖寫（和場景裡的拿掉狀態同一個檢定），沒過東西還在、花 10 分鐘。
 * 不鎖的直接拿掉。骰子用途是 mount/<人>/<物品>/<第幾次>，同樣的種子與次數結果一樣；每次嘗試計數器加一。
 * 回傳一份報告草稿（scene.unmount）：變更是角色身上的紀錄與時間；被擋下丟 Error（呼叫的人先問 unmountBlock）。
 */
export function unmountDraft(k: Kernel, state: GameState, id: ActorId, item: string): ReportDraft {
  const why = unmountBlock(k, state, id, item)
  if (why) throw new Error(why)
  const pc = state.pc!
  const info = sceneDefOf(k, 'item', item)
  const name = info?.name ?? item
  const lock = lockOf(info?.def.mount)
  const key = `mount_try:${id}:${item}`
  const tries = state.counters[key] ?? 0
  const keyed = holdsKey(state, pc, lock.key)
  let check: ReturnType<typeof makeCheck> | null = null
  let ok = true
  if (lock.locked && !keyed) {
    const dice = deriveRng(state.rng, `mount/${id}/${item}/${tries}`)
    check = makeCheck({ natural: dice.int(1, 20), parts: checkParts(k.stats, state, pc, { attr: 'tech', skill: 'mechanics', tags: [] }), dc: lock.dc!, attr: 'tech', skill: 'mechanics' })
    ok = check.degree === 'success' || check.degree === 'critical'
  }
  const who = id === pc ? '你' : state.actors[id]?.name ?? id
  const text = ok ? `${pc === id ? '你' : '你幫' + who}把「${name}」${keyed ? '用鑰匙' : ''}解開了。` : `你試著解開${id === pc ? '' : who + '的'}「${name}」，沒打開。`
  const b = beat(pc, text, ok ? 'mount.remove' : 'mount.fail', { item, target: id, ...(check ? { degree: check.degree, dc: lock.dc } : {}), ...(keyed ? { key: lock.key } : {}) })
  if (check) b.roll = check
  const left = carriedMounts(state.actors[id]).filter((m) => m.item !== item)
  const changes: ReportDraft['changes'] = [
    { op: 'time', minutes: lock.locked && !keyed ? UNMOUNT_MINUTES.picked : UNMOUNT_MINUTES.keyed },
    ...(lock.locked && !keyed ? [{ op: 'counter', key, delta: 1 }] : []),
    ...(ok ? [{ op: 'actor.ext', id, key: MOUNT_EXT, value: left.length > 0 ? clone(left) : null }] : []),
  ]
  return { kind: 'system', action: 'scene.unmount', location: clone(state.location), actor: pc, party: [], timeline: [b], changes, outcome: { result: ok ? 'unmounted' : 'fail', summary: text } }
}
