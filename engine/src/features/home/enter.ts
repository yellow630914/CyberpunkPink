// L6 功能 home：進門與出門（家是一張格子地圖的實例；dev/adr/0020 第十節、V47；DOWNTIME 7.4 節）。
// 進門時開那一級版面的實例（owner 是住處的 id、ext.home 記是哪一處哪一級）、站到大門 E、記下原本在街區地圖上的位置；
// 出門時關掉實例、站回去。location 不變（人還是在那個設施上）。在家的地圖上走路不花時間、不發街頭的觸發點（world 的處理函式只管自己開的街區實例）。
// 升級完工時人在裡面：把實例換成新一級的版面，位置不動（swapChanges）；看過的格子與家具的補丁（map.sheet 的 furniture 格）跟著帶過去。
// 進門時把這一處所有家具的格子一次補上（M5-home-furnish）。

import type { Change, GameState, Kernel, ReportBeforeAnswer, ReportDraft, ReportTrigger, SpecialMapEntry } from '../../core'
import { ActionBlocked, clone, closeMap, gridHere, openMap } from '../../core'
import { furnitureCells } from './furn'
import type { Base, HomeState } from './model'
import { basesHere, homeLayout, layoutDef, nowOf, readHome, residenceEntry, standingAt, writeHome } from './model'
import { activityBlock, draftOf } from './draft'
import { peopleWhere } from './people'
import { gatePatches } from './shopGate'

const nameOf = (k: Pick<Kernel, 'content'>, b: Pick<Base, 'residence'>): string => residenceEntry(k, b.residence)?.name ?? b.residence

/** 觸發點的 where：現在在哪一區哪一塊（有站在設施上就帶設施的標記）。 */
function whereOf(state: GameState): Record<string, string> {
  const { district, block, facility } = state.location
  return { ...(district ? { district } : {}), ...(block ? { block } : {}), ...(facility ? { facility } : {}) }
}

/** 現在在家裡面嗎（狀態記著、而且那份實例還在才算）。 */
export function insideOf(state: GameState): NonNullable<HomeState['inside']> | null {
  const i = readHome(state).inside
  return i && state.maps.instances[i.map] ? i : null
}

// ---- 進門 ----

/** 進門現在行不行；行是 null。不寫 base 是人現在所在的那一處（家排前面）。 */
export function enterBlock(k: Kernel, state: GameState, base?: string): string | null {
  const h = readHome(state)
  if (insideOf(state)) return '你已經在家裡了。'
  const b = base ? h.bases[base] : basesHere(state)[0]
  if (!b) return base ? `你沒有 ${base} 這個住處。` : '你不在自己的住處。'
  const name = nameOf(k, b)
  if (!standingAt(state, b)) return `你不在${name}。`
  const act = activityBlock(k, state, 'home.enter')
  if (act) return act
  if (b.locked) return '門鎖被換掉了，付清欠的房租才開。'
  // 每個住處每一級都有版面（住處自己的或內建的）；只有住處寫了版面而內容壞掉（載入檢查會擋）才會走到這裡
  if (!homeLayout(k, b, b.level)) return `${name}的版面讀不到，進不去。`
  return null
}

/** 進門：開那一級版面的實例、站到大門；報告帶觸發點 home（EVENTS 3.1 節）。 */
export function enterDraft(k: Kernel, state: GameState, base?: string): ReportDraft {
  const block = enterBlock(k, state, base)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = base ? h.bases[base]! : basesHere(state)[0]!
  const layout = layoutDef(k, b, b.level)!
  let opened: ReturnType<typeof openMap>
  try {
    opened = openMap(k, state, layout, { owner: b.id, ext: { home: { base: b.id, level: b.level } } })
  } catch (e) {
    throw new ActionBlocked(`${nameOf(k, b)}的版面打不開：${(e as Error).message}`)
  }
  h.inside = { base: b.id, map: opened.id, back: state.maps.at ? { ...state.maps.at } : null, since: nowOf(state) }
  const changes: Change[] = [...opened.changes, ...furniturePatches(k, opened.id, b), ...litChanges(opened.id, homeLayout(k, b, b.level)!), writeHome(h)]
  // 觸發點 home 的 where 多帶有哪些住戶與家務（M5-home-people：居家事件的條件看它）
  const triggers: ReportTrigger[] = [{ point: 'home', where: { ...whereOf(state), ...peopleWhere(k, state, b) } }]
  return draftOf(state, 'home.enter', changes, 'entered', `你進了${nameOf(k, b)}。`, { triggers, data: { base: b.id, level: b.level, map: opened.id } })
}

/** 把這一處所有家具的格子補在實例上（每一張圖一筆 map.sheet；沒有家具是空的）；三級而店面還沒開，順便把通往一樓店面的連接格補成牆（M5-shop）。 */
export function furniturePatches(k: Kernel, map: string, base: Pick<Base, 'furniture' | 'residence' | 'level' | 'store'>): Change[] {
  return [...Object.entries(furnitureCells(k, base.furniture)).map(([sheet, cells]) => ({ op: 'map.sheet', map, sheet, cells }) as Change), ...gatePatches(k, map, base)]
}

/**
 * 自己的家每一格都是看過的（W9）：進門時整個版面（每一張圖）標成看過，不必每次進門重新探索，擺設時也看得到整個房間。
 * 只動「看過」（視線的格子照舊，人看得到哪一格不變）；客人與別人的地方不走這裡。
 */
export function litChanges(map: string, entry: Pick<SpecialMapEntry, 'sheets'>): Change[] {
  return entry.sheets.map((def) => ({ op: 'map.sheet', map, sheet: def.id, seen: def.layout.map((row) => '1'.repeat([...row].length)) }) as Change)
}

/** 換實例時看過的格子帶過去：舊的看過的格子照原位置併進新的版面（新的版面比較大，多出來的格子沒看過）。 */
function seenChanges(state: GameState, oldId: string, opened: { id: string; changes: Change[] }, map: SpecialMapEntry): Change[] {
  const old = state.maps.instances[oldId]
  if (!old) return []
  const out: Change[] = []
  for (const def of map.sheets) {
    const oldSeen = old.sheets[def.id]?.seen
    if (!oldSeen || oldSeen.length === 0) continue
    const fresh = (opened.changes.find((c) => c.op === 'map.sheet' && c.sheet === def.id) as { seen?: string[] } | undefined)?.seen
    const rows = def.layout.map((row, y) => [...row].map((_, x) => (oldSeen[y]?.[x] === '1' || fresh?.[y]?.[x] === '1' ? '1' : '0')).join(''))
    out.push({ op: 'map.sheet', map: opened.id, sheet: def.id, seen: rows } as Change)
  }
  return out
}

// ---- 出門 ----

/** 出門現在行不行；行是 null。要站在大門（E）上。 */
export function exitBlock(k: Kernel, state: GameState): string | null {
  const h = readHome(state)
  if (!h.inside) return '你不在家裡面。'
  const act = activityBlock(k, state, 'home.exit')
  if (act) return act
  // 實例不在了（舊狀態壞掉）：不卡人，讓他出門把記的東西清掉
  if (!state.maps.instances[h.inside.map]) return null
  const here = gridHere(k, state)
  if (!here || here.at.map !== h.inside.map) return '你不在家的地圖上。'
  return here.sheet.markerAt(here.at.x, here.at.y)?.mark === 'E' ? null : '要走到大門才能出去。'
}

/** 站回街上：關掉家的實例、回到街區地圖上原本的那一格、清掉 inside。 */
function stepOut(state: GameState, h: HomeState): Change[] {
  const inside = h.inside!
  const changes: Change[] = []
  if (state.maps.instances[inside.map]) changes.push(...closeMap(state, inside.map))
  if (inside.back && state.maps.instances[inside.back.map]) changes.push({ op: 'map.at', to: { ...inside.back } })
  h.inside = null
  changes.push(writeHome(h))
  return changes
}

/** 出門：關掉家的實例、站回街區地圖上原本的那一格。 */
export function exitDraft(k: Kernel, state: GameState): ReportDraft {
  const block = exitBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const base = h.inside!.base
  const b = h.bases[base]
  return draftOf(state, 'home.exit', stepOut(state, h), 'exited', `你出了${b ? nameOf(k, b) : '家'}的門。`, { data: { base } })
}

/** world 開的街區與店的實例（owner 是 world、world:room）：home 不 import world，照名字認。 */
const isWorldMap = (owner: unknown): boolean => owner === 'world' || owner === 'world:room'

/**
 * 人在家裡面、卻被帶到了街上（事件或內容的 move 只換位置、不關家的實例；index.ts 的 world.enter_block 只擋 AI 與玩家要的前往）：當成出了門（B125）。
 * 不處理的話 insideOf 還說在屋裡：進門擋「你已經在家裡了」、出門擋「你不在家的地圖上」、AI 與玩家的前往擋「你人在自己家裡」，三邊都走不了，
 * 箱子、保險箱、寄放處也照「在屋裡」放行。關掉家的實例、inside 清掉；人留在他被帶到的地方（不站回 back）。
 * 只在人站在 world 開的街區或店的實例上、沒有戰鬥、沒有活動在進行時處理（別的功能開的地圖、副本兩段之間都不動）。回傳 null 是不用處理。
 * 平常由 leaveWith 併進帶走人的那一份；另外一份 home.left 只剩沒併到時的保險。
 */
export function leftHome(k: Kernel, state: GameState): ReportDraft | null {
  const h = readHome(state)
  const inside = h.inside
  if (!inside || !state.maps.instances[inside.map]) return null
  const at = state.maps.at
  if (!at || at.map === inside.map || !isWorldMap(state.maps.instances[at.map]?.owner)) return null
  if (state.battle || k.activity.active(state).length > 0) return null
  const b = h.bases[inside.base]
  h.inside = null
  return draftOf(state, 'home.left', [...closeMap(state, inside.map), writeHome(h)], 'left', `你離開了${b ? nameOf(k, b) : '家'}。`, { data: { base: inside.base } })
}

/** 這份報告是坐車離開（開車、計程車的出發）：觸發點的 where.phase 是 depart。照格式認，不 import vehicles、transit。 */
const departs = (draft: ReportDraft): boolean => (draft.triggers ?? []).some((t) => (t.where as { phase?: unknown } | undefined)?.phase === 'depart')

/**
 * 把離開住處併進帶走人的那一份報告（掛點 report.before；長局 L7-⑯：原本人到了之後才另外補一份 home.left，紀錄順序反了）：
 *   - 坐車出發：先出門（站回街上那一格），摘要最前面寫一句「你離開了X。」；路上的事件與抵達就都不在屋裡。
 *   - 這一份直接把人帶到街上（事件、內容的 move）：同一份關掉家的實例，條件和 leftHome 一樣（照套用之後的狀態問：還在戰鬥、還有活動的先不動，等做完的那一份）。
 *     不多寫一句：那一份自己寫了去哪。
 */
export function leaveWith(k: Kernel, state: GameState, draft: ReportDraft): ReportBeforeAnswer | undefined {
  const inside = insideOf(state)
  if (!inside || state.battle || draft.rewind) return undefined
  const here = !state.maps.at || state.maps.at.map === inside.map
  if (here && departs(draft)) {
    const h = readHome(state)
    const b = h.bases[inside.base]
    return { changes: stepOut(state, h), lead: [`你離開了${b ? nameOf(k, b) : '家'}。`] }
  }
  // 這一份做完人站在哪張地圖：沒離開家的、站在別的功能開的地圖上的（副本、子網）不用試套
  const at = draft.changes.filter((c) => c.op === 'map.at').at(-1)?.to as { map?: string } | null | undefined
  const map = at === undefined ? state.maps.at?.map : at?.map
  if (!map || map === inside.map || (state.maps.instances[map] && !isWorldMap(state.maps.instances[map]!.owner))) return undefined
  const after = clone(state)
  try {
    k.changes.applyAll(after, clone(draft.changes))
  } catch {
    return undefined
  }
  const left = leftHome(k, after)
  return left ? { changes: left.changes } : undefined
}

// ---- 升級完工時人在裡面 ----

/**
 * 升到 level 完工的時候，人在這一處的地圖裡：換成新一級版面的實例，位置不動（高一級的版面包含低一級的，左上角對齊；V47）。
 * 回傳要套的變更，並把 h.inside 改成新實例（呼叫的人最後寫 writeHome）。人不在裡面、沒有新一級的版面就什麼也不做。
 */
export function swapChanges(k: Kernel, state: GameState, h: HomeState, base: Base, level: number): Change[] {
  const inside = h.inside
  if (!inside || inside.base !== base.id) return []
  const layout = layoutDef(k, base, level)
  const entry = homeLayout(k, base, level)
  if (!layout || !entry) return []
  const old = state.maps.instances[inside.map]
  const standing = state.maps.at?.map === inside.map ? state.maps.at : null
  const ext = { home: { base: base.id, level } }
  let opened: ReturnType<typeof openMap> | null = null
  try {
    opened = openMap(k, state, layout, { owner: base.id, ...(standing ? { at: [standing.x, standing.y] as [number, number] } : {}), ext })
  } catch {
    try {
      opened = openMap(k, state, layout, { owner: base.id, ext })
    } catch {
      opened = null
    }
  }
  if (!opened) return []
  h.inside = { ...inside, map: opened.id }
  // 人不在裡面（站在別處）時不把他拉進新的實例
  return [
    ...opened.changes.filter((c) => standing || c.op !== 'map.at'), ...furniturePatches(k, opened.id, base), ...seenChanges(state, inside.map, opened, entry), ...litChanges(opened.id, entry),
    ...(old ? [{ op: 'map.close', id: inside.map } as Change] : []),
  ]
}
