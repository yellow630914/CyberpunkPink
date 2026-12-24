// L5 地圖：模型（MIGRATION E 的 grid、specialMaps；CODESCAN 2.2 節：把 ElondiaRPG 的 grid.ts 拆成地圖模型、生成器、移動尋路、踩格子後的結算四塊）。
// 這個檔是「地圖模型」與「尋路」：純函式，不碰遊戲狀態。版面的格式照 DATA 9.3 節與 COMMISSION_MAPS 第 1 節：
// 一格一個字元、圖例把字元對到格子的種類、區塊另外一張同樣大小的圖、標記一筆一筆列出來。
// 同一個模型給現實的固定版面（special_map）與內海的隨機生成（M3：生成器吐出同樣的 SheetDef）用。dev/adr/0012。

import type { CellKind, CellPatch, GridPoint, MapGen, MarkerDef, SheetDef, SpotDef, LinkDef } from '../types'
import { genShapeProblems } from '../state/coreChanges'
import { isId, isRecord } from '../util/sanitize'

/** 預設的圖例（COMMISSION_MAPS 1.1 節）：字元 → 格子的種類。 */
export const DEFAULT_LEGEND: Record<string, CellKind> = {
  '#': 'wall', '.': 'floor', ',': 'ground', '~': 'water', '+': 'door', '%': 'door_locked', '=': 'window', '^': 'vent',
  '<': 'stair_up', '>': 'stair_down', H: 'lift', O: 'cover', o: 'half_cover', '*': 'crowd', $: 'safe', '&': 'hostage',
  E: 'entry', T: 'target', D: 'data_port', C: 'control', G: 'guard', S: 'camera', K: 'credential', X: 'extract', F: 'facility',
  // 任務區域（地下城式；SITES 第 11 節、dev/adr/0021 W104；M6-sites-core）：遭遇、陷阱、藏貨、安全點
  M: 'lurk', P: 'snare', L: 'cache', R: 'rest_spot',
  // 設施的小地圖（0r；SITES 17.2）：服務點
  N: 'post',
  1: 'spot', 2: 'spot', 3: 'spot', 4: 'spot', 5: 'spot', 6: 'spot', 7: 'spot', 8: 'spot', 9: 'spot',
}

export interface CellTraits {
  /** 可以走上去 */
  walk: boolean
  /** 看得穿（不擋視線） */
  see: boolean
  /** 是標記：站上去會問登錄表「這裡能做什麼」。值是資料裡標記的字母（E、T、$、!……） */
  mark?: string
  /** 走得過去，但沒有人停在上面：挑人站的格子（standCells）不收它。主角照樣可以走上去、停在上面 */
  noStand?: boolean
  /** 要條件才過得去（上鎖的門）：條件由功能註冊（機械檢定、憑證、接管控制區） */
  locked?: boolean
  /** 要條件的格子沒有人註冊放行規則（或註冊的規則沒說原因）時，擋住的原因（給玩家看的句子）；沒寫是「門鎖著。」 */
  lockedReason?: string
}

/**
 * 每一種格子的性質。資料的 legend 只能把字元對到這張表裡有的種類（查不到的整張圖不收）；要新的種類就加在這裡，和其他的標記格一樣是核心的小改動。
 * facility 是城市街區上的設施（商店、診所、住處……；DISTRICTS 的設施）：走得上去、看得穿，標記 F，設施的種類與名字在街區的資料裡，不在格子的種類上。
 */
export const CELL_TRAITS: Record<CellKind, CellTraits> = {
  wall: { walk: false, see: false },
  floor: { walk: true, see: true },
  ground: { walk: true, see: true },
  water: { walk: false, see: true },
  door: { walk: true, see: false },
  door_locked: { walk: false, see: false, locked: true },
  // （鍵加引號：分層檢查會把沒加引號的 window 當成瀏覽器的全域物件）
  'window': { walk: false, see: true },
  vent: { walk: true, see: false },
  stair_up: { walk: true, see: true },
  stair_down: { walk: true, see: true },
  lift: { walk: true, see: true },
  cover: { walk: false, see: false },
  half_cover: { walk: false, see: true },
  crowd: { walk: true, see: false },
  // 街上的擺設（攤位、貨箱、花台……；玩家回饋②）：走得過去、看得穿，只是畫面上看得出那裡有東西。沒有預設的字元：街區與橋接區的圖由轉換器在 legend 把 o、O 指過來；
  // 圖例沒寫的 o、O 照舊是擋路的掩體（副本、設施、車廂、任務區域，與玩家自己的世界包）。沒有人停在上面，所以街上的人站的格子和它還擋路的時候一樣（dev/adr/0140）
  scenery: { walk: true, see: true, noStand: true },
  // 標記站的那一格可以走（窗上的 E 也是）
  safe: { walk: true, see: true, mark: '$' },
  hostage: { walk: true, see: true, mark: '&' },
  entry: { walk: true, see: true, mark: 'E' },
  target: { walk: true, see: true, mark: 'T' },
  data_port: { walk: true, see: true, mark: 'D' },
  control: { walk: true, see: true, mark: 'C' },
  guard: { walk: true, see: true, mark: 'G' },
  camera: { walk: true, see: true, mark: 'S' },
  credential: { walk: true, see: true, mark: 'K' },
  extract: { walk: true, see: true, mark: 'X' },
  facility: { walk: true, see: true, mark: 'F' },
  spot: { walk: true, see: true, mark: '!' },
  // ---- 任務區域的四種格子（M6-sites-core；SITES 第 11 節、dev/adr/0021 W104）：都是走得上去、看得穿的標記。
  // M 遭遇、P 陷阱、L 藏貨的 MarkerDef.kind 對到任務區域資料的 encounters、traps、caches 的鍵（sites 讀）；R 是安全點（短休）。核心只有性質，站上去的事由 sites 註冊 ----
  lurk: { walk: true, see: true, mark: 'M' },
  snare: { walk: true, see: true, mark: 'P' },
  cache: { walk: true, see: true, mark: 'L' },
  rest_spot: { walk: true, see: true, mark: 'R' },
  // ---- 設施的小地圖（0r；SITES 17.2；dev/adr/0081 第一節）：服務點 N（櫃台）。顧店的人站在上面（人可以站在走不上去的格子上）、玩家站到旁邊；
  // 走不上去、看得穿，和 half_cover 一樣。標記的 post 說這一點站的是誰（現在只有 host）。站上去的事沒有（走不上去），用途掛在顧店的人身上（npcs） ----
  post: { walk: false, see: true, mark: 'N' },
  // ---- 網內的節點（M3；CYBERSPACE 8.1 節的「節點」表；dev/adr/0018 第五節）：標記用小寫字母，和現實的大寫不撞（C 是現實的控制面板、c 是網內的控制節點）。
  // 鏈路是 floor，不通的地方是 wall；全部看得穿。節點的規則（處理過改成什麼、放行的條件）由 netrun 這類功能註冊，核心只有這十三種的性質 ----
  net_gate: { walk: true, see: true, mark: 'g' },
  net_archive: { walk: true, see: true, mark: 'a' },
  net_control: { walk: true, see: true, mark: 'c' },
  // 遭遇節點、機關、單向鏈路走不上去（N6：站在旁邊才列出開戰、潛行繞過、交涉，點地圖尋路不會誤闖進一場戰鬥）：沒有人放行就過不去，處理完改成 floor
  net_foe: { walk: false, see: true, mark: 'f', locked: true, lockedReason: '有東西守在這個節點上。' },
  net_person: { walk: true, see: true, mark: 'p' },
  net_alarm: { walk: true, see: true, mark: 'w' },
  net_loop: { walk: true, see: true, mark: 'o' },
  net_puzzle: { walk: false, see: true, mark: 'm', locked: true, lockedReason: '這裡有一道機關擋著。' },
  net_imprint: { walk: true, see: true, mark: 'i' },
  net_rest: { walk: true, see: true, mark: 'r' },
  net_safe: { walk: true, see: true, mark: 'b' },
  // 單向的鏈路：放行規則拿到的 ctx.at 是現在站的那一格，功能靠它判斷從哪一邊來。沒有標記（版面上用 NET_LEGEND 的 v）
  net_valve: { walk: false, see: true, locked: true, lockedReason: '這條鏈路是單向的，從這一邊過不去。' },
  // 走過一次就斷的鏈路：走得上去；走過之後由功能把那一格改成 wall。沒有標記（版面上用 NET_LEGEND 的 x）
  net_bridge: { walk: true, see: true },
  // ---- 家園（M5；dev/adr/0020 第十節）：家具壓在家的地圖上的一格。走不上去（和掩體、水一樣繞過去）、看得穿（桌椅不擋視線）。沒有標記。
  // 它不進預設圖例，版面上不能畫（sheetProblems 擋）：只當成「實例上被改過的一格」的種類用，也就是 map.sheet 的 cells 補丁（{ kind: 'furniture' }）；
  // 拿掉補丁就恢復成版面原本的格子。哪幾格擺得了家具（不壓在標記與門口上、不把房間堵死）是家園功能的擺放檢查，不是這裡的事 ----
  furniture: { walk: false, see: true },
}

/**
 * 網內地圖的圖例（生成器用；M3-core-mapgen）：# 牆、. 地板（鏈路）、E 入口，加上面十三種格子各一個字元
 * （標記的字母本身；net_valve 用 v、net_bridge 用 x，它們沒有標記）。寫進每一張生成的圖的 legend：
 * 其中的 o（迴圈碎片）蓋掉預設圖例的 o（半掩體），所以網內的圖一定要帶它。
 */
export const NET_LEGEND: Record<string, CellKind> = {
  '#': 'wall', '.': 'floor', E: 'entry',
  g: 'net_gate', a: 'net_archive', c: 'net_control', f: 'net_foe', p: 'net_person', w: 'net_alarm', o: 'net_loop', m: 'net_puzzle',
  i: 'net_imprint', r: 'net_rest', b: 'net_safe', v: 'net_valve', x: 'net_bridge',
}

/** 視野的半徑：平常 5 格；整張沒有燈（排水道、隧道）的圖只剩腳下與相鄰的格（SITES 第 11 節）。SheetDef.sight 可以蓋掉它。 */
export const SIGHT = { lit: 5, dark: 1 }

/** 一張圖的視野半徑：有寫 sight 用它（1～9），否則沒有燈是 1、平常是 5。 */
export function sightOf(def: SheetDef): number {
  return typeof def.sight === 'number' && Number.isInteger(def.sight) && def.sight >= 1 && def.sight <= 9 ? def.sight : def.dark ? SIGHT.dark : SIGHT.lit
}

export const pointKey = (x: number, y: number): string => `${x},${y}`
const DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const GRID_DIRS = { east: [1, 0], west: [-1, 0], south: [0, 1], north: [0, -1] } as const
export type GridDir = keyof typeof GRID_DIRS

/** 過不過得去：(x, y) 是要走進的那一格，from 是從哪一格過來（沒有時是 undefined）。 */
export type PassFn = (x: number, y: number, from?: GridPoint) => boolean

/** 一張讀好的圖：每一格的種類，加上查詢。patch 是這一份實例上被改過的格子（門開了）。 */
export class Sheet {
  readonly w: number
  readonly h: number
  private kinds: CellKind[][]
  private markers = new Map<string, MarkerDef>()

  constructor(readonly def: SheetDef, patch: Record<string, CellPatch> = {}) {
    this.w = def.size[0]
    this.h = def.size[1]
    const legend = { ...DEFAULT_LEGEND, ...(def.legend ?? {}) }
    this.kinds = def.layout.map((row, y) => [...row].map((ch, x) => patch[pointKey(x, y)]?.kind ?? legend[ch] ?? 'wall'))
    for (const m of def.cells ?? []) this.markers.set(pointKey(m.at[0], m.at[1]), m)
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h
  }

  kindAt(x: number, y: number): CellKind {
    return this.inBounds(x, y) ? (this.kinds[y]?.[x] ?? 'wall') : 'wall'
  }

  traitsAt(x: number, y: number): CellTraits {
    return CELL_TRAITS[this.kindAt(x, y)] ?? CELL_TRAITS.wall!
  }

  /** 走得上去（上鎖的門不算；過不過得去另外問登錄表）。 */
  walkable(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.traitsAt(x, y).walk
  }

  zoneAt(x: number, y: number): string | undefined {
    const z = this.def.zones?.[y]?.[x]
    return z && /[a-z]/.test(z) ? z : undefined
  }

  markerAt(x: number, y: number): MarkerDef | undefined {
    return this.markers.get(pointKey(x, y))
  }

  marker(id: string): MarkerDef | undefined {
    return (this.def.cells ?? []).find((m) => m.id === id)
  }

  spotAt(x: number, y: number): SpotDef | undefined {
    return (this.def.spots ?? []).find((s) => s.at[0] === x && s.at[1] === y)
  }

  linkAt(x: number, y: number): LinkDef | undefined {
    return (this.def.links ?? []).find((l) => l.at.some(([lx, ly]) => lx === x && ly === y))
  }

  /**
   * 四方向的最短路（BFS）。回傳含起點與終點的路；走不到回傳 null。
   * pass 可以多放行幾種格子（已經打開的鎖）；第三個參數是「從哪一格往這一格走」（單向的鏈路要看從哪一邊來）：
   * 每個鄰格都用它的前一格問；起點等於終點時是起點自己。
   */
  findPath(from: GridPoint, to: GridPoint, pass: PassFn = (x, y) => this.walkable(x, y)): GridPoint[] | null {
    if (!this.inBounds(to.x, to.y)) return null
    if (from.x === to.x && from.y === to.y) return pass(to.x, to.y, from) ? [from] : null
    const prev = new Map<string, GridPoint>()
    const seen = new Set<string>([pointKey(from.x, from.y)])
    const queue: GridPoint[] = [from]
    while (queue.length) {
      const cur = queue.shift()!
      for (const [dx, dy] of DIRS) {
        const n = { x: cur.x + dx, y: cur.y + dy }
        const key = pointKey(n.x, n.y)
        if (seen.has(key) || !this.inBounds(n.x, n.y) || !pass(n.x, n.y, cur)) continue
        seen.add(key)
        prev.set(key, cur)
        if (n.x === to.x && n.y === to.y) {
          const path: GridPoint[] = [n]
          let p: GridPoint | undefined = cur
          while (p) {
            path.unshift(p)
            p = prev.get(pointKey(p.x, p.y))
          }
          return path
        }
        queue.push(n)
      }
    }
    return null
  }

  /** 從起點走得到的所有格子（'x,y'）。pass 的第三個參數和 findPath 一樣。 */
  reachable(from: GridPoint, pass: PassFn = (x, y) => this.walkable(x, y)): Set<string> {
    const seen = new Set<string>([pointKey(from.x, from.y)])
    const queue: GridPoint[] = [from]
    while (queue.length) {
      const cur = queue.shift()!
      for (const [dx, dy] of DIRS) {
        const x = cur.x + dx, y = cur.y + dy
        const key = pointKey(x, y)
        if (seen.has(key) || !this.inBounds(x, y) || !pass(x, y, cur)) continue
        seen.add(key)
        queue.push({ x, y })
      }
    }
    return seen
  }

  /**
   * 視野：距離 r 以內、而且沿著看得穿的格子連得到。擋視線的那一格本身看得到（牆的這一面）。
   * 圖寫了 see_all（設施的小地圖；0jv-7）時不看 r 與牆，回整張的每一格。
   */
  visibleFrom(from: GridPoint, r: number): Set<string> {
    if (this.def.see_all === true) {
      const all = new Set<string>()
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) all.add(pointKey(x, y))
      return all
    }
    const out = new Set<string>([pointKey(from.x, from.y)])
    const dist = new Map<string, number>([[pointKey(from.x, from.y), 0]])
    const queue: GridPoint[] = [from]
    while (queue.length) {
      const cur = queue.shift()!
      const d = dist.get(pointKey(cur.x, cur.y))!
      if (d >= r) continue
      for (const [dx, dy] of DIRS) {
        const x = cur.x + dx, y = cur.y + dy
        const key = pointKey(x, y)
        if (!this.inBounds(x, y) || dist.has(key)) continue
        dist.set(key, d + 1)
        out.add(key)
        if (this.traitsAt(x, y).see) queue.push({ x, y })
      }
    }
    return out
  }
}

/** 版面的標記照「由上到下、由左到右」數出來的 id（COMMISSION_MAPS 1.2 節）：E1、E2、T1、$1……遭遇點是 !<數字>。 */
export function markersInLayout(def: SheetDef): Array<{ id: string; at: [number, number]; mark: string }> {
  const legend = { ...DEFAULT_LEGEND, ...(def.legend ?? {}) }
  const count = new Map<string, number>()
  const out: Array<{ id: string; at: [number, number]; mark: string }> = []
  def.layout.forEach((row, y) => [...row].forEach((ch, x) => {
    const mark = CELL_TRAITS[legend[ch] ?? 'wall']?.mark
    if (!mark) return
    if (mark === '!') return void out.push({ id: `!${ch}`, at: [x, y], mark })
    const n = (count.get(mark) ?? 0) + 1
    count.set(mark, n)
    out.push({ id: `${mark}${n}`, at: [x, y], mark })
  }))
  return out
}

/**
 * 城市的街區地圖（world 的街區與橋接區）：special_map 的 kind 是這幾種之一，就不要求每張圖有 2 個遭遇點
 * （遭遇點是副本的模板才有的東西；街區上沒有人登記遭遇點的觸發，要放也可以）。
 */
export const STREET_MAP_KINDS: readonly string[] = ['block', 'bridge']

/** 這個種類的地圖是不是城市的街區地圖（不要求遭遇點）。 */
export const isStreetMapKind = (kind: unknown): boolean => typeof kind === 'string' && STREET_MAP_KINDS.includes(kind)

/**
 * 網內的地圖（M3）：special_map 的 kind 是這幾種之一，就是網內的世界（子網、迷宮館、沉船帶、深海、永晝園），不要求每張圖有 2 個遭遇點
 * （遭遇是節點，不是遭遇點）。和街區地圖同一個做法：現實的探索（features/explore）看到網內的地圖一律不作用，netrun 只在網內的地圖上作用。
 * evergleam（永晝園）是 M6 加的（dev/adr/0021 第十一節）；暗礁的通路（reef）沒有地圖，不在這裡。
 */
export const NET_MAP_KINDS: readonly string[] = ['subnet', 'maze', 'wreck', 'deep', 'evergleam']

/** 這個種類的地圖是不是網內的地圖。 */
export const isNetMapKind = (kind: unknown): boolean => typeof kind === 'string' && NET_MAP_KINDS.includes(kind)

/**
 * 家的地圖（M5；dev/adr/0020 第十節）：special_map 的 kind 是這一種，就是住處的版面（房間是 zones、大門是 E、三級的一樓店面用連接格接另一張圖），
 * 不要求遭遇點。和街區地圖、網內的地圖同一個做法：現實的探索、城市、網內的行程在家的地圖上不作用（那些功能自己問 isHomeMapKind）。
 */
export const HOME_MAP_KINDS: readonly string[] = ['home']

/** 這個種類的地圖是不是家的地圖。 */
export const isHomeMapKind = (kind: unknown): boolean => typeof kind === 'string' && HOME_MAP_KINDS.includes(kind)

/**
 * 車廂與月台（transit 開；DISTRICTS 1.2.1；dev/adr/0023 P11）：special_map 的 kind 是這一種，就是搭車時站的那張圖（月台、車廂），
 * 不要求遭遇點。和街區、網內、家的地圖同一個做法：現實的探索在車廂上不作用（explore 自己問 isRideMapKind），transit 只在它開的實例上作用。
 */
export const RIDE_MAP_KINDS: readonly string[] = ['ride']

/** 這個種類的地圖是不是車廂（或月台）的地圖。 */
export const isRideMapKind = (kind: unknown): boolean => typeof kind === 'string' && RIDE_MAP_KINDS.includes(kind)

/**
 * 要地與任務區域的地圖（M6-sites-core；dev/adr/0021 W96、W104）：special_map 的 kind 是這幾種之一，就是要地（多層的固定地圖）或任務區域（地下城式），
 * 不要求遭遇點（遭遇是守衛 G 或任務區域的 M，不是遭遇點）。版面上**不能畫** F（設施）與 X（撤離點），見 specialMapProblems。
 * 和街區、網內、家的地圖同一個做法：用它的功能（sites）自己問 isSiteMapKind。
 */
export const SITE_MAP_KINDS: readonly string[] = ['site', 'area']

/** 這個種類的地圖是不是要地或任務區域的地圖。 */
export const isSiteMapKind = (kind: unknown): boolean => typeof kind === 'string' && SITE_MAP_KINDS.includes(kind)

/** 要地與任務區域的地圖不能畫的格子種類，與原因（一句）。 */
const SITE_FORBIDDEN: Record<string, string> = {
  facility: '要地與任務區域的地圖不能畫設施（F）：人在裡面時街區的設施記在 state.location.facility，同名的標記會讓別的功能以為人站在那個設施上。',
  extract: '要地與任務區域的地圖不能畫撤離點（X）：探索會把它當成離開委託副本的出口；要地與任務區域從入口 E 出去。',
}

/** 設施的小地圖（店裡；SITES 第 17 節；0r）。用它的功能（world、npcs）自己問 isFacilityMapKind。 */
export const FACILITY_MAP_KINDS: readonly string[] = ['facility']
/** 這個種類的地圖是不是設施的小地圖。 */
export const isFacilityMapKind = (kind: unknown): boolean => typeof kind === 'string' && FACILITY_MAP_KINDS.includes(kind)

/** 設施的小地圖每張圖的大小（SITES 17.2；載入檢查的上限）：寬 5～13、高 4～9。 */
const FACILITY_SHEET_SIZE = { w: [5, 13], h: [4, 9] } as const

/** 設施的小地圖不能畫的格子種類，與原因（一句）。 */
const FACILITY_FORBIDDEN: Record<string, string> = {
  facility: '設施的小地圖不能畫設施（F）：人在店裡時 state.location.facility 是街上那一間，同名的標記會讓別的功能以為人站在另一間上。',
  extract: '設施的小地圖不能畫撤離點（X）：店裡從門口 E 出去。',
}

export interface SheetCheckOpts {
  /** 每一張至少要有幾個遭遇點；預設 2（COMMISSION_MAPS 第 1 節），街區地圖、網內的地圖、家、車廂、要地與設施的小地圖是 0 */
  minSpots?: number
}

const isGridPoint = (v: unknown): boolean => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n))

/** cells、spots、links 的形狀：每一個要是物件、id 與位置合格。回傳問題的清單（空的就是可以往下檢查內容）。 */
function sheetShapeProblems(def: SheetDef, at: string): string[] {
  const p: string[] = []
  const raw = def as unknown as Record<string, unknown>
  const rows = (key: 'cells' | 'spots' | 'links'): unknown[] => {
    const v = raw[key]
    if (v === undefined) return []
    if (!Array.isArray(v)) {
      p.push(`${at}：${key} 要是陣列`)
      return []
    }
    return v
  }
  rows('cells').forEach((m, i) => {
    if (!isRecord(m)) return void p.push(`${at}：cells[${i}] 要是物件`)
    if (typeof m.id !== 'string' || !m.id) p.push(`${at}：cells[${i}] 要有 id`)
    if (typeof m.mark !== 'string' || !m.mark) p.push(`${at}：cells[${i}]（${String(m.id)}）要有 mark`)
    if (!isGridPoint(m.at)) p.push(`${at}：cells[${i}]（${String(m.id)}）的 at 要是 [x, y] 兩個整數`)
    // 群落居民的門（MarkerDef.rogue_door）：寫了就要是流竄 AI 的 id（非空字串；查不查得到由 colony 的載入檢查管）
    if (m.rogue_door !== undefined && (typeof m.rogue_door !== 'string' || !m.rogue_door.trim())) p.push(`${at}：cells[${i}]（${String(m.id)}）的 rogue_door 要是流竄 AI 的 id（非空字串）`)
    // 服務點（MarkerDef.post；0r）：寫了就要是非空字串。每一種地圖都查（別的種類寫了只存、不讀）
    if (m.post !== undefined && (typeof m.post !== 'string' || !m.post.trim())) p.push(`${at}：標記 ${String(m.id)} 的 post 要是非空字串（現在只有 host）`)
  })
  rows('spots').forEach((s, i) => {
    if (!isRecord(s)) return void p.push(`${at}：spots[${i}] 要是物件`)
    if (typeof s.id !== 'string' || !s.id) p.push(`${at}：spots[${i}] 要有 id`)
    if (!isGridPoint(s.at)) p.push(`${at}：spots[${i}]（${String(s.id)}）的 at 要是 [x, y] 兩個整數`)
  })
  rows('links').forEach((l, i) => {
    if (!isRecord(l)) return void p.push(`${at}：links[${i}] 要是物件`)
    if (typeof l.to !== 'string' || !l.to) p.push(`${at}：links[${i}] 要有 to（接到的圖）`)
    if (!Array.isArray(l.at) || !l.at.every(isGridPoint)) p.push(`${at}：links[${i}] 的 at 要是 [x, y] 的陣列`)
    if (l.land !== undefined && !isGridPoint(l.land)) p.push(`${at}：links[${i}] 的 land 要是 [x, y] 兩個整數`)
  })
  return p
}

/** 一張圖的格式檢查（DATA 9.3 節的資料檢查）。回傳問題的清單。 */
export function sheetProblems(def: SheetDef, siblings: string[] = [], opts: SheetCheckOpts = {}): string[] {
  const p: string[] = []
  const at = `sheets/${String(def?.id)}`
  if (!def || typeof def.id !== 'string' || !def.id) return ['每一張圖要有 id']
  if (typeof def.name !== 'string' || !def.name.trim()) p.push(`${at}：要有 name`)
  if (!Array.isArray(def.size) || def.size.length !== 2 || !def.size.every((n) => Number.isInteger(n) && n > 0)) return [...p, `${at}：size 要是 [寬, 高]`]
  const [w, h] = def.size
  if (!Array.isArray(def.layout) || def.layout.length !== h) return [...p, `${at}：layout 要有 ${h} 列（拿到 ${Array.isArray(def.layout) ? def.layout.length : '不是陣列'}）`]
  const legend = { ...DEFAULT_LEGEND, ...(def.legend ?? {}) }
  // furniture 只能是擺上去的家具（實例上的補丁），版面的圖例不能把任何字元對到它
  for (const [ch, kind] of Object.entries(def.legend ?? {})) if (kind === 'furniture') p.push(`${at}：圖例的 ${JSON.stringify(ch)} 是 furniture。furniture 只能是擺上去的家具，不能畫在版面上。`)
  def.layout.forEach((row, y) => {
    if (typeof row !== 'string' || [...row].length !== w) p.push(`${at}：layout 第 ${y} 列的長度要是 ${w}`)
    else for (const ch of row) if (!legend[ch] || !CELL_TRAITS[legend[ch]!]) p.push(`${at}：layout 第 ${y} 列有圖例沒有的字元 ${JSON.stringify(ch)}`)
  })
  if (def.zones !== undefined && !(Array.isArray(def.zones) && def.zones.length === h && def.zones.every((row) => typeof row === 'string' && [...row].length === w))) p.push(`${at}：zones 要和 layout 一樣大`)
  if (def.sight !== undefined && !(Number.isInteger(def.sight) && def.sight >= 1 && def.sight <= 9)) p.push(`${at}：sight（視野的半徑）要是 1～9 的整數`)
  if (def.indoor !== undefined && typeof def.indoor !== 'boolean') p.push(`${at}：indoor（室內）要是 true 或 false`)
  if (def.see_all !== undefined && typeof def.see_all !== 'boolean') p.push(`${at}：see_all（整張看得到）要是 true 或 false`)
  if (p.length) return p
  // cells、spots、links 的形狀：資料寫壞時回問題清單，不丟例外（GAME_DESIGN 第 3 節第 13 條；B020）
  const shape = sheetShapeProblems(def, at)
  if (shape.length) return shape
  const sheet = new Sheet(def)
  // 標記：資料裡列的要和版面上的字元一一對應（id、位置、種類）
  const drawn = markersInLayout(def)
  const listed = [...(def.cells ?? []).map((m) => ({ id: m.id, at: m.at, mark: m.mark })), ...(def.spots ?? []).map((s) => ({ id: s.id, at: s.at, mark: '!' }))]
  for (const d of drawn) {
    const m = listed.find((x) => x.id === d.id)
    if (!m) p.push(`${at}：版面上的 ${d.id}（${d.at.join(',')}）沒有列在 ${d.mark === '!' ? 'spots' : 'cells'} 裡`)
    else if (m.at[0] !== d.at[0] || m.at[1] !== d.at[1] || m.mark !== d.mark) p.push(`${at}：${d.id} 寫的位置或種類和版面不一樣（版面在 ${d.at.join(',')}）`)
  }
  for (const m of listed) if (!drawn.some((d) => d.id === m.id)) p.push(`${at}：${m.id} 列在資料裡，版面上卻沒有`)
  for (const m of def.cells ?? []) if (typeof m.name !== 'string' || !m.name.trim()) p.push(`${at}：${m.id} 要有 name`)
  const minSpots = opts.minSpots ?? 2
  if ((def.spots ?? []).length < minSpots) p.push(`${at}：每一張至少要有 ${minSpots} 個遭遇點`)
  for (const l of def.links ?? []) {
    if (!siblings.includes(l.to)) p.push(`${at}：links 接到不存在的圖 ${l.to}`)
    for (const [x, y] of l.at ?? []) if (!sheet.walkable(x, y)) p.push(`${at}：連接格 ${x},${y} 走不上去`)
  }
  // 每個標記與地板都要從入口或連接格走得到（上鎖的門當成過得去）
  const starts: GridPoint[] = [...(def.cells ?? []).filter((m) => m.mark === 'E').map((m) => ({ x: m.at[0], y: m.at[1] })), ...(def.links ?? []).flatMap((l) => l.at.map(([x, y]) => ({ x, y })))]
  if (!starts.length) p.push(`${at}：沒有入口也沒有連接格，走不進來`)
  else {
    const pass = (x: number, y: number) => sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked
    const ok = new Set<string>()
    for (const s of starts) for (const key of sheet.reachable(s, pass)) ok.add(key)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (sheet.walkable(x, y) && !ok.has(pointKey(x, y))) p.push(`${at}：${x},${y}（${sheet.kindAt(x, y)}）從入口走不到`)
  }
  return p
}

/** 一個地圖定義的格式檢查。 */
export function specialMapProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (typeof e.kind !== 'string' || !e.kind) p.push('要有 kind（模板的種類）')
  if (e.indoor !== undefined && typeof e.indoor !== 'boolean') p.push('indoor（室內）要是 true 或 false')
  if (!Array.isArray(e.sheets) || !e.sheets.length) return [...p, 'sheets 要有至少一張圖']
  const sheets = e.sheets as SheetDef[]
  const ids = sheets.map((s) => s?.id)
  if (new Set(ids).size !== ids.length) p.push('sheets 的 id 不能重複')
  const site = isSiteMapKind(e.kind)
  const facility = isFacilityMapKind(e.kind)
  const opts: SheetCheckOpts = isStreetMapKind(e.kind) || isNetMapKind(e.kind) || isHomeMapKind(e.kind) || isRideMapKind(e.kind) || site || facility ? { minSpots: 0 } : {}
  const drawnKinds = (s: SheetDef): Set<CellKind | undefined> => {
    const legend = { ...DEFAULT_LEGEND, ...(s.legend ?? {}) }
    return new Set(s.layout.flatMap((row) => [...row].map((ch) => legend[ch])))
  }
  const owns = sheets.map((s) => sheetProblems(s, ids as string[], opts))
  sheets.forEach((s, i) => {
    const own = owns[i]!
    p.push(...own)
    // 連接格寫了 land（B121；DATA 9.3 節）：那一格要站得上去。那一張自己有問題的先不看（它的問題已經報了）。
    // 沒寫 land、那一張也沒有接回來的連接格（單向）不擋讀取：走上去時 gridWalk 照「走不過去」拒絕（GridBlocked）
    if (!own.length) for (const l of s.links ?? []) {
      const j = sheets.findIndex((x) => x?.id === l.to)
      const to = sheets[j]
      if (!to || owns[j]!.length || l.land === undefined) continue
      if (!new Sheet(to).walkable(l.land[0], l.land[1])) p.push(`sheets/${s.id}：連接格接到 ${l.to} 的 land ${l.land.join(',')} 站不上去`)
    }
    // 要地與任務區域：不能畫設施與撤離點（每一種一張圖一句）
    if (site && !own.length) {
      const drawn = drawnKinds(s)
      for (const [kind, why] of Object.entries(SITE_FORBIDDEN)) if (drawn.has(kind)) p.push(`sheets/${s.id}：${why}`)
    }
    // 設施的小地圖（0r；SITES 17.2）：每張圖的大小、不能畫設施與撤離點
    if (facility && !own.length) {
      const [w, h] = s.size
      if (w < FACILITY_SHEET_SIZE.w[0] || w > FACILITY_SHEET_SIZE.w[1] || h < FACILITY_SHEET_SIZE.h[0] || h > FACILITY_SHEET_SIZE.h[1]) {
        p.push(`sheets/${s.id}：設施的小地圖每張圖寬 5～13、高 4～9（現在是 ${w}×${h}）`)
      }
      const drawn = drawnKinds(s)
      for (const [kind, why] of Object.entries(FACILITY_FORBIDDEN)) if (drawn.has(kind)) p.push(`sheets/${s.id}：${why}`)
    }
    // 第一張圖（進門站的那一張）：門口與顧店的服務點。這兩句不等 sheetProblems 沒問題才查：沒有門口時 sheetProblems 已經報「走不進來」，
    // 這裡再說清楚是設施的小地圖要的；只讀得到的標記（cells 不是陣列、某一筆不是物件就跳過那一筆）
    if (facility && i === 0 && isRecord(s)) {
      const cells = (Array.isArray(s.cells) ? s.cells : []).filter((m) => isRecord(m))
      if (!cells.some((m) => m.mark === 'E')) p.push(`sheets/${String(s.id)}：設施的小地圖的第一張圖至少要有一個門口（E）`)
      if (!cells.some((m) => m.mark === 'N' && m.post === 'host')) p.push(`sheets/${String(s.id)}：設施的小地圖的第一張圖至少要有一個寫了 "post": "host" 的服務點（N）`)
    }
  })
  return p
}

/**
 * 地圖實例自己帶的定義（MapInstance.gen）合不合格：形狀（genShapeProblems：是物件、map 的 id 等於 def、seed 是安全整數、by 是字串）
 * 加上定義本身過 specialMapProblems。存檔的驗證用它；提交 map.open 時 L3 沒有 L5 的檢查，改問內容登錄表的 special_map 種類（同一個函式）。
 */
export function genMapProblems(gen: unknown, def: string): string[] {
  const p = genShapeProblems(gen, def)
  if (p.length) return p
  const map = (gen as MapGen).map
  if (!isId(map.id)) p.push('gen.map.id 的格式不對（小寫英文、數字與底線）')
  return [...p, ...specialMapProblems(map as unknown as Record<string, unknown>)]
}
