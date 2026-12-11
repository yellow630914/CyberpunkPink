import type { GridUse, GridView } from '@engine/src'
import type { ChoiceView, ReefView, WreckView } from '@engine/src/features/wreck'
import type { DeepView } from '@engine/src/features/deep'
import type { ColonyView } from '@engine/src/features/colony'
import type { CellOut } from './netrunView'
import type { HereOption } from './here'
import { sinkText, LINK_MARK, NODE_INFO } from './netrunView'

/**
 * 牆外的檢視整理（M6-ui-outside）：把引擎的 reefView、wreckView、deepView、colonyView 排成畫面要的樣子。
 * 只做整理與排序：沉溺、DC、成功率、門開不開、三選一灰不灰與原因，一律是引擎給的；這裡沒有規則。
 * 圖示用畫面現有的圖標，顏色用設計代幣。
 */

// ---- 沉溺條（畫面正中） ----

export interface SinkBar { id: string; name: string; text: string; ratio: number; over: boolean; calm: boolean; marks: number; costume: string | null; dc: number | null }

/** 深海的沉溺條：長度夾在 0～100%，數字與超出的部分（100＋N）、溫和、標記數、臨時外觀都是引擎的 deepView.party */
export function deepSinkBars(v: Pick<DeepView, 'party'>): SinkBar[] {
  return v.party.map((p) => ({ id: p.id, name: p.name, text: sinkText(p), ratio: Math.max(0, Math.min(100, p.value)), over: p.over100 > 0, calm: p.calm, marks: p.marks, costume: p.costume, dc: null }))
}

// ---- 暗礁 ----

/** 過礁一段的標題：去程「第 N／M 段」、回程另標；DC 與大件的提醒是引擎給的 */
export function legTitle(p: NonNullable<ReefView['passage']>): string {
  return `${p.back ? '回程' : '去程'}・第 ${Math.min(p.leg + 1, p.legs)}／${p.legs} 段`
}

/** 成功率的顯示：引擎固定給 0～1 的小數（不含協助的 chance、有人協助的 chance_with），這裡只換成百分比字樣 */
export const chanceText = (c: number): string => `${Math.round(c * 100)}%`

/** 這一格擲法現在要顯示的成功率：選了協助的人（而且他在這個人的 assisters 裡、引擎給了 chance_with）就顯示 chance_with，否則 chance */
export function rollChance(o: { chance: number; chance_with: number | null }, roller: { id: string; assisters: string[] }, assist: string): number {
  return assist && assist !== roller.id && roller.assisters.includes(assist) && o.chance_with !== null ? o.chance_with : o.chance
}

/** 事件的選項按鈕上的字：付錢寫金額（引擎的 cost） */
export function choiceLabel(c: ChoiceView): string {
  return c.cost !== undefined && c.cost > 0 ? `${c.label}（${c.cost}）` : c.label
}

/** 水道圖的一句話：有效就寫還剩幾天幾小時（只換算引擎給的分鐘），沒有寫沒有 */
export function chartLine(chart: ReefView['chart']): string {
  if (!chart) return '手上沒有水道圖。'
  const m = Math.max(0, chart.minutesLeft)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  return `貼牆的水道圖，還剩 ${d > 0 ? `${d} 天 ` : ''}${h} 小時。`
}

// ---- 沉船帶抬頭 ----

export interface WreckHead { ship: string; layer: string; anchors: string; big: string[]; seam: { here: boolean; block: string | null; need: number } }

export function wreckHead(w: WreckView): WreckHead {
  return {
    ship: w.ship, layer: `第 ${w.layer.index}／${w.layer.total} 層${w.layer.name ? `・${w.layer.name}` : ''}`,
    anchors: `錨點 ${w.anchors.used}／${w.anchors.total} 用過`, big: w.big.map((b) => b.name),
    seam: { here: w.seam.here, block: w.seam.block, need: w.seam.need },
  }
}

// ---- 深海抬頭 ----

/** 八種地形：機制的名字（海域本身的名字由引擎給） */
export const TERRAIN_NAME: Readonly<Record<string, string>> = { tether: '繫線', call: '呼名', warm: '溫水', silent: '無聲', shape: '塑形', pollen: '花粉', wardrobe: '換裝', mirror: '鏡面' }

export interface DeepHead { sea: string; state: string; depth: string; layer: string; grade: string; boss: string | null; terrain: string[]; notes: string[] }

/** 抬頭：深度、海域的名字（不顯示軸的數字）、海況、這一層、敵人等級、首領、地形與它帶來的狀態 */
export function deepHead(v: DeepView, nameOf: (id: string) => string = (id) => id): DeepHead {
  const notes: string[] = []
  if (v.terrain.tether.length === 2) notes.push(`繫線：${v.terrain.tether.map(nameOf).join('、')}`)
  if (v.terrain.called.length) notes.push(`被帶走：${v.terrain.called.map(nameOf).join('、')}（第一場不在場）`)
  if (v.terrain.mirror > 0) notes.push(`鏡面的鏈路 ${v.terrain.mirror} 條`)
  const costumes = v.party.filter((p) => p.costume)
  if (costumes.length) notes.push(`臨時外觀：${costumes.map((p) => `${p.name}穿著「${p.costume}」`).join('、')}`)
  const marks = v.party.filter((p) => p.marks > 0)
  if (marks.length) notes.push(`塑形：${marks.map((p) => `${p.name} ${p.marks} 處`).join('、')}`)
  return {
    sea: v.sea?.name ?? '', state: v.state?.name ?? '', depth: `深度 ${v.depth}`, layer: v.layer.name ? `${v.layer.name}（${v.layer.index}／${v.layer.total}）` : '',
    grade: v.grade > 0 ? `敵人 ${v.grade} 級` : '', boss: v.boss === 'whale' ? '首領：鯨落' : v.boss === 'vortex' ? '首領：漩渦之心' : null,
    terrain: v.terrain.keys.map((k) => TERRAIN_NAME[k] ?? k), notes,
  }
}

/** 有沒有人穿著臨時外觀（換回的按鈕只在有的時候放；能不能換是引擎的 changeBackBlock） */
export const hasCostume = (v: Pick<DeepView, 'party'>): boolean => v.party.some((p) => !!p.costume)
/** 有沒有人身上有塑形的記號（SKIN 店的重設才有意義；能不能做是引擎的 resetShapeBlock） */
export const hasMarks = (v: Pick<DeepView, 'party'>): boolean => v.party.some((p) => p.marks > 0)

/** 三選一的圖示：只是畫面的字，順序與灰掉的原因是引擎的 options */
export const CHOICE_HINT: Readonly<Record<string, string>> = {
  surface: '抓住上浮的纜，東西都帶著，這一趟結束。',
  current: '跟著海流往更深的地方，下一個海域。',
  colony: '走海流旁邊那條固定的路，去這一軸的群落。',
  ferry: '沿著海流旁的路走回渡口，這一趟在那裡收尾。',
  deeper: '鬆開海流，往燈都熄掉的地方沉下去：無燈海，中間人住在那裡（全隊沉溺夠深才有這一條；0ct）。',
}

// ---- 格子上的事（沉船帶的接縫與回程、深海的浮點） ----

/**
 * 網內地圖的格子上，由牆外的功能列出的事（wreck.seam、wreck.back、deep.surface）：引擎的 gridView.here.uses 裡 wreck. 與 deep. 開頭的。
 * 其餘（開戰、短休、通過……）是 netrunView 的；這裡只補它沒有的。順序與灰掉的原因是引擎的。
 */
export function outsideUses(grid: Pick<GridView, 'here'> | null): GridUse[] {
  return (grid?.here.uses ?? []).filter((u) => u.id.startsWith('wreck.') || u.id.startsWith('deep.'))
}

export function outsideOptions(uses: GridUse[], run: (id: string) => void): HereOption[] {
  return uses.map((u) => ({ id: u.id, name: u.name, reason: u.block, run: () => run(u.id) }))
}

// ---- 群落的地圖 ----

export const COLONY_ICON = { entrance: 'ic-fac_gate', door: 'ic-net_defense', resident: 'ic-bs_negotiate', rest: 'ic-bs_resolve', stall: 'ic-cargo', route: 'ic-net_unique' } as const

const sameAt = (a: [number, number], x: number, y: number): boolean => a[0] === x && a[1] === y

/**
 * 群落一格長什麼樣子：入口、園門（開或關）、居民的門、流竄 AI 站的格子、長休格、攤子；其餘照網內地圖（鏈路）。
 * 位置與開關都是引擎的 colonyView；沒看過的格子由 fogOf 蓋住，這裡不給（不劇透）。
 */
export function colonyCell(x: number, y: number, grid: GridView, view: ColonyView): CellOut {
  const kind = grid.cells[y]?.[x]
  if (!kind) return { kind: 'void' }
  if (kind === 'wall') return { kind: 'wall' }
  if (view.entrance && view.entrance.sheet === grid.sheet && sameAt(view.entrance.at, x, y)) return { kind: 'node', icon: COLONY_ICON.entrance, tint: 'var(--net)', title: '入口（回到海流）' }
  const door = view.doors.find((d) => d.sheet === grid.sheet && sameAt(d.at, x, y))
  if (door) return { kind: 'node', icon: COLONY_ICON.door, tint: door.open ? 'var(--ok)' : 'var(--ink-3)', title: `${door.zoneName}的園門（${door.open ? '開著' : '關著'}）`, ...(door.open ? {} : { mark: '×' }) }
  const res = view.residents.find((r) => r.sheet === grid.sheet && sameAt(r.at, x, y))
  if (res) return { kind: 'node', icon: COLONY_ICON.resident, tint: 'var(--sink)', title: `${res.name}的門` }
  const ai = view.ferry?.ais.find((a) => a.sheet === grid.sheet && sameAt(a.at, x, y))
  if (ai) return { kind: 'node', icon: COLONY_ICON.resident, tint: 'var(--sink)', title: `${ai.name}（流竄 AI）` }
  const f = view.ferry
  if (f?.rest && f.rest.sheet === grid.sheet && sameAt(f.rest.at, x, y)) return { kind: 'node', icon: COLONY_ICON.rest, tint: 'var(--ok)', title: '長休的地方', ...(f.rest.slept ? { mark: '✓' } : {}) }
  if (f?.stall && f.stall.sheet === grid.sheet && sameAt(f.stall.at, x, y)) return { kind: 'node', icon: COLONY_ICON.stall, tint: 'var(--ap)', title: '攤子' }
  // 走不過去的鏈路與節點（單向、遭遇、機關；FIX-ui-3 0h）：照子網的畫法，不退回鏈路
  const lm = LINK_MARK[kind]
  if (lm) return { kind: kind === 'net_valve' ? 'valve' : 'bridge', mark: lm.mark, title: lm.title }
  const ni = kind === 'net_foe' || kind === 'net_puzzle' ? NODE_INFO[kind] : undefined
  if (ni) return { kind: 'node', icon: ni.icon, tint: ni.color, title: ni.name }
  return { kind: 'link' }
}

/** 群落「這裡」的選項：引擎列的這一格能做的事（gridView.here.uses），做不到的灰掉並寫原因 */
export function colonyOptions(grid: Pick<GridView, 'here'> | null, run: (id: string) => void): HereOption[] {
  return (grid?.here.uses ?? []).map((u) => ({ id: u.id, name: u.name, reason: u.block, run: () => run(u.id) }))
}

/**
 * 子網頁的沉溺條（畫面正中）：netrunView.sink（每個人的沉溺、超出的部分與自己的拔線 DC）接上深海才有的溫和、塑形記號與臨時外觀（deepView.party）。
 * 數字都是引擎的；這裡只依人合併、換算長度。
 */
export function sinkBarsOf(rows: Array<{ id: string; name: string; text: string; ratio: number; over: boolean; dc: number }>, deep: Pick<DeepView, 'party' | 'active'> | null): SinkBar[] {
  return rows.map((r) => {
    const p = deep?.active ? deep.party.find((x) => x.id === r.id) : undefined
    return { id: r.id, name: r.name, text: r.text, ratio: r.ratio, over: r.over, calm: p?.calm ?? false, marks: p?.marks ?? 0, costume: p?.costume ?? null, dc: r.dc }
  })
}

// ---- 永晝園的散場結算（CYBERSPACE 8.9；evergleam.end、evergleam.close 的報告） ----

export interface SettleItem { item: string; name: string; qty: number }
export interface SettleSink { id: string; name: string; from: number; to: number }
/** 結算頁的資料：全是報告 data 的欄位（引擎收尾時寫的 EvLast），畫面不自己算 */
export interface EvergleamSettleData { how: 'bell' | 'clear' | 'logout' | 'defeat'; layer: number; max_layer: number; sink: SettleSink[]; got: SettleItem[]; lost: SettleItem[]; lines: string[] }
export const SETTLE_ACTIONS: readonly string[] = ['evergleam.end', 'evergleam.close']
/** 怎麼結束的（how 的名字） */
export const SETTLE_HOW: Readonly<Record<EvergleamSettleData['how'], string>> = { bell: '敲出口鈴出來', clear: '通關散場', logout: '拔線登出', defeat: '倒在園裡' }

/** 讀 evergleam.end／evergleam.close 這份報告的結算（報告那一拍的 data）；不是這兩種報告或資料不全是 null */
export function settleOf(r: { action?: string; timeline: ReadonlyArray<{ tag?: string; data?: Record<string, unknown> }>; narration?: { results?: string[] } }): EvergleamSettleData | null {
  if (!r.action || !SETTLE_ACTIONS.includes(r.action)) return null
  const d = r.timeline.find((b) => b.tag === r.action)?.data
  if (!d || typeof d.layer !== 'number' || typeof d.how !== 'string') return null
  const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
  return {
    how: d.how as EvergleamSettleData['how'], layer: d.layer, max_layer: typeof d.max_layer === 'number' ? d.max_layer : d.layer,
    sink: list<SettleSink>(d.sink), got: list<SettleItem>(d.got), lost: list<SettleItem>(d.lost), lines: [...(r.narration?.results ?? [])],
  }
}
