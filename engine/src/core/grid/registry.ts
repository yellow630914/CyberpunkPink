// L5 地圖：登錄表與「踩格子後的結算」。核心只管模型、位置、看過的格子與「走一步」；
// 站上一個標記會發生什麼（走進保全崗就開打、連接格換一張圖、資料埠、憑證、撤離點……）由功能註冊。
// 監視器、巡邏、門鎖的檢定（SITES 12.5 節）是 M2 的功能，掛在 pass 與 entered 上。

import type { BattleSetup } from '../battle/setup'
import type { Change, GameState, GridPos, Launch, MapInstance, MarkerDef, ReportDraft, ReportTrigger, SpecialMapEntry } from '../types'
import type { Probe } from '../state/probe'
import type { RulesKernel } from '../rules/kernel'
import type { Sheet } from './model'

export interface GridCtx {
  k: GridKernel
  state: GameState
  /** 現在這一張圖（已經套上這份實例改過的格子） */
  sheet: Sheet
  map: SpecialMapEntry
  /** 走到的位置 */
  at: GridPos
  /**
   * 這一段路走到的第幾格（從 1 起算；一個方向就是 1）。不是在走路的時候（畫面問這一格能做什麼、問過不過得去）是 0。
   * 走到連接格換了圖，後面的格子不走了，所以換圖那一格就是這一段的最後一格。
   */
  step: number
  /**
   * 這一格是不是這一段路計畫裡的最後一格（路過的不算）：「走到才發生」的事（進設施）看它，沿路經過的不觸發。
   * 一個方向永遠是 true；不是在走路的時候也是 true。路上被停下來（開打、事件、換圖）的那一格不是計畫的最後一格時是 false：
   * 沒有走到終點就不算到了。
   */
  last: boolean
}

/**
 * 接著要提交的一份報告（dev/adr/0088）：一份算好的草稿，或一個函式——外殼在同一筆提交裡，套完走路與前面幾份之後，用那時的狀態叫它算草稿。
 * 函式只讀狀態（嚴格模式替它把關）。用函式的時機：草稿裡的東西（報告的 location、要關掉的小地圖、時間）要以人已經站過去為準。
 */
export type GridFollowUp = ReportDraft | ((state: GameState) => ReportDraft)

/** 站上一格之後要發生的事。 */
export interface GridEffect {
  /** 加進這一步的報告的變更 */
  changes?: Change[]
  /**
   * 接著要提交的報告（開一場戰鬥、一件事件、走出出口到了某一區）。有這個的時候這一段路到這一格為止。
   * 草稿要照「走過去之後」的狀態算的（例：出口接著的到達，報告的 location、關掉的小地圖、時間都要是人站到出口之後的）寫成函式（GridFollowUp）。
   */
  followUps?: GridFollowUp[]
  /**
   * 這一格的 followUps 把人帶到別的地方（走出口換街區、走進或走出店；0ll-F，dev/adr/0137）：外殼先把走路那一份與接續的報告照順序都提交（人站到了最後的位置），
   * 再照同一個順序結算每一份的回合（turn.end 與 launch）。路上碰到的觸發點因此在人到了之後才由導演看，開出來的事件記的是到了的地方。
   * 沒寫（預設）照舊：走路那一份的回合結算完才提交接續。沒有 followUps 時不起作用
   */
  relocates?: boolean
  /** 和 relocates 一起用：這一段路上（連同這一格）收到的這些觸發點不發——人已經離開那裡，等到了才開的話，剛離開的地方的事會跳在到了的地方（4408） */
  leavesBehind?: readonly string[]
  /** 在這一格開打（走到敵人那一格就開打；COMBAT_SYSTEM 第 10 節）。這一段路到這一格為止；外殼提交完這一步之後照這份設定開戰 */
  battle?: BattleSetup
  /**
   * 這一步提交之後接著開的活動（事件視窗、成人場景、一場戰鬥……；dev/adr/0016）：併進走這一步的那份報告的 launch，
   * 外殼提交完照順序開；開不成整步不成立（人沒有走過去）。有這個的時候這一段路到這一格為止。
   * 開戰另有 battle 欄位（原本的寫法，等於 launch 一場戰鬥）。
   */
  launch?: Launch[]
  /** 這一步碰到的觸發點（和報告的 triggers 同一個形狀）：併進走這一步的那份報告，事件導演讀 */
  triggers?: ReportTrigger[]
  /** 這一段路到這一格為止（不再往下走） */
  stop?: boolean
  /** 給玩家看的一句話（接在這一步的摘要後面） */
  line?: string
}

/**
 * 換圖與照明的掛點拿到的（M6-sites-core）：GridCtx 加上這份地圖實例。openMap 時是還沒提交的那一份（state.maps 裡還沒有它），
 * 要知道這是哪一處、哪一層讀 instance.place，不要拿 ctx.at.map 去 state 裡找。
 */
export interface GridSheetCtx extends GridCtx {
  instance: MapInstance
}

/**
 * 走上連接格、換到另一張圖的那一刻（gridWalk；M6-sites-core）：ctx 是新的那一張與落腳的那一格，from 是換過來之前那一張圖的 id。
 * 回傳的東西照 GridEffect 併進這一步（變更、觸發點、接著的報告、開打）；這一段路本來就停在換圖的那一格。openMap 不問（開的人自己處理第一層）。
 */
export type SheetHook = (ctx: GridSheetCtx & { from: string }) => GridEffect | void
/**
 * 照明（dev/adr/0021 W113；M6-sites-core）：這一刻看得多遠。看得多遠 ＝ max(圖的預設 sightOf, 每個回答)，夾在 1～9：
 * 回答**只能把視野調遠**（比圖的預設小的、不是有限數字的當沒有回答；小數往下取整）。不回答回傳 void。
 */
export type LightRule = (ctx: GridSheetCtx) => number | void

/** 站上帶某種標記的格子時呼叫。marker 是那一格的標記（遭遇點的 mark 是 '!'）。回傳 void 就是沒事。 */
export type MarkTrigger = (ctx: GridCtx, marker: MarkerDef) => GridEffect | void
/** 每走進一格都呼叫（監視器、巡邏、陷阱）。 */
export type EnterHook = (ctx: GridCtx) => GridEffect | void
/** 過不過得去（上鎖的門）：回傳 null 是放行；字串是擋住的原因（給玩家看的句子）。 */
export type PassRule = (ctx: GridCtx, x: number, y: number) => string | null
/**
 * 走進 (x, y) 之前問（任何走得上去的格子，不只要條件的格子；dev/adr/0111 第一節）：回傳字串就擋（原因是給玩家看的句子），null 是不管。
 * 用在「這一刻整張圖都不能走」（遭遇卡待選）與「有人站在那一格擋路」（守衛）。牆、版面外照舊是地形的原因，不問它；
 * 問過它才問上鎖的門的放行規則。尋路（findPath 繞開被擋的格子）、一個方向的一步、畫面的四個方向（gridView.moves）、approachOf 都照它。
 * 純函式：只讀 ctx.state（尋路時每一格都會問，要便宜）。ctx.at 是「從哪一格走過來」。
 */
export type StepRule = (ctx: GridCtx, x: number, y: number) => string | null

/** 這一格現在能做的事（畫面：走到上面立刻列出來，按 E 才做；UI 1.1 節）。 */
export interface GridUse {
  id: string
  name: string
  /** 做不到的原因；能做是 null */
  block: string | null
  /**
   * 站上這一格就自動做，不必按（例：要地的搜刮與休息點）。介面看到 auto 就在玩家走上這一格時代按一次；block 不是 null 時不代按。
   * 核心不解讀這個欄位，只存、只傳（listUses 原樣傳出；人身上的 uses 也照傳；M7-gaps-core）。
   */
  auto?: boolean
}
export type UseProvider = (ctx: GridCtx, marker: MarkerDef) => GridUse[]

/**
 * 一個站在格子上的人（k.grid.peopleOn 的回答；dev/adr/0023 P4）。位置是推導的（P1）：同一份狀態一定回同一份，不存檔。
 * 主角與隊友（state.party）不是 presence：他們和主角是同一個棋子、永遠算在旁邊；回答者自己排除他們（核心也會丟掉）。
 */
export interface Presence {
  /**
   * 這個人的 id：NPC 的 id；沒有 NPC 資料的人用 `<owner>:<自己的編號>`（例 `netrun:s2/p1`、`home:staff:s1`）。
   * 同一張圖上同一個 id 只算一個（照註冊順序取第一個，同一個回答者自己回重複的也一樣）。
   */
  id: string
  /** 給玩家看的名字 */
  name: string
  /** 站在這一張圖（ctx.sheet）的哪一格：[x, y]，圖內的整數座標。可以站在走不上去的格子上（床、節點）；人不擋路，可以好幾個人同一格 */
  at: [number, number]
  /**
   * 給畫面挑圖示與分組的字；核心不解讀。現在用到的：npc（街上與設施裡的 NPC）、resident（住戶）、visitor（訪客）、staff（家務的人）、
   * passenger（車上的乘客）、net（網內的人節點）、rogue（渡口的流竄 AI）。
   */
  role?: string
  /**
   * 當面能做的事（交涉、快駭、搭話）。不在旁邊（切比雪夫 > NEAR_RANGE）的人，核心把每一件 block 是 null 的換成「要站到<name>旁邊才行。」
   * （原本就有原因的保留原本的），所以「要相鄰」由核心一處保證。具名 NPC 的互動選單由 npcs 給，不放這裡。
   */
  uses?: GridUse[]
  /** 回答的功能自己認得的東西（netrun 的節點標記 id）：畫面做 uses 時原樣傳回給那個功能 */
  ref?: string
}

/**
 * 「誰站在這張圖上」的回答者（k.grid.peopleOn；dev/adr/0023 P4）。ctx 是主角現在這一張圖（ctx.sheet、ctx.at 是主角的位置、ctx.instance 是這份實例）。
 * 只回**這一張圖**上的人；不是自己的地圖（種類、實例不對）回 []：處理函式的第一行先守門（isStreetMapKind、isHomeMapKind、isRideMapKind、
 * isBlockMapHere、isNetMapKind……；分層檢查會查）。純函式：只讀狀態，不改（嚴格模式下 gridPeople 會比對）。
 */
export type PeopleProvider = (ctx: GridSheetCtx) => Presence[] | void

export interface GridKernel extends RulesKernel {
  grid: GridRegistry
}

export class GridRegistry {
  private marks = new Map<string, Array<{ owner: string; fn: MarkTrigger }>>()
  private enters: Array<{ owner: string; fn: EnterHook }> = []
  private passes = new Map<string, Array<{ owner: string; fn: PassRule }>>()
  private steps: Array<{ owner: string; fn: StepRule }> = []
  private uses: Array<{ owner: string; fn: UseProvider }> = []
  private sheets: Array<{ owner: string; fn: SheetHook }> = []
  private lights: Array<{ owner: string; fn: LightRule }> = []
  private people: Array<{ owner: string; fn: PeopleProvider }> = []

  constructor(private probe: Probe) {}

  private reg(registry: string, id: string, owner: string): void {
    this.probe.emit('core/grid/registry', 'registry.register', { registry, id, owner })
  }

  /** 站上帶這個標記的格子時觸發（mark：E、T、D、C、G、S、K、X、F、$、&、!）。 */
  onMark(mark: string, owner: string, fn: MarkTrigger): void {
    this.marks.set(mark, [...(this.marks.get(mark) ?? []), { owner, fn }])
    this.reg('grid.marks', mark, owner)
  }

  markTriggers(mark: string): MarkTrigger[] {
    return (this.marks.get(mark) ?? []).map((x) => x.fn)
  }

  /** 每走進一格都觸發。 */
  onEnter(owner: string, fn: EnterHook): void {
    this.enters.push({ owner, fn })
    this.reg('grid.enter', owner, owner)
  }

  enterHooks(): EnterHook[] {
    return this.enters.map((x) => x.fn)
  }

  /** 某一種格子過不過得去（door_locked）。沒有人註冊的話，要條件的格子一律過不去。 */
  passRule(kind: string, owner: string, fn: PassRule): void {
    this.passes.set(kind, [...(this.passes.get(kind) ?? []), { owner, fn }])
    this.reg('grid.pass', kind, owner)
  }

  passRules(kind: string): PassRule[] {
    return (this.passes.get(kind) ?? []).map((x) => x.fn)
  }

  /** 走進任何一格之前問（見 StepRule；dev/adr/0111 第一節）。照註冊的順序，第一個回原因的算數。 */
  stepRule(owner: string, fn: StepRule): void {
    this.steps.push({ owner, fn })
    this.reg('grid.step', owner, owner)
  }

  stepRules(): StepRule[] {
    return this.steps.map((x) => x.fn)
  }

  /** 站在一個標記上能做的事（拿、插上、偷、接管、打開、帶走）。 */
  usesOf(owner: string, fn: UseProvider): void {
    this.uses.push({ owner, fn })
    this.reg('grid.uses', owner, owner)
  }

  listUses(ctx: GridCtx, marker: MarkerDef): GridUse[] {
    return this.uses.flatMap((x) => x.fn(ctx, marker))
  }

  /** 換到另一張圖的那一刻（走上連接格；要地換層時寫那一層的守備、發 enter_floor）。見 SheetHook。 */
  onSheet(owner: string, fn: SheetHook): void {
    this.sheets.push({ owner, fn })
    this.reg('grid.sheet', owner, owner)
  }

  sheetHooks(): SheetHook[] {
    return this.sheets.map((x) => x.fn)
  }

  /** 照明：看得多遠（只能調遠）。見 LightRule；核心照它算的是 walk.ts 的 sightHere。 */
  lightOf(owner: string, fn: LightRule): void {
    this.lights.push({ owner, fn })
    this.reg('grid.light', owner, owner)
  }

  lightRules(): LightRule[] {
    return this.lights.map((x) => x.fn)
  }

  /**
   * 誰站在這張圖上（dev/adr/0023 P4）：街上的 NPC（npcs）、家裡的人（home）、車上的乘客（transit）、網內的人節點（netrun）、渡口的流竄 AI（colony）。
   * 同一個 owner 再註冊是取代（照註冊的位置不變）。核心照它算的是 people.ts 的 gridPeople。見 PeopleProvider。
   */
  peopleOn(owner: string, fn: PeopleProvider): void {
    const at = this.people.findIndex((x) => x.owner === owner)
    if (at >= 0) this.people[at] = { owner, fn }
    else this.people.push({ owner, fn })
    this.reg('grid.people', owner, owner)
  }

  /** 每一個「誰站在這張圖上」的回答者與它的 owner（照註冊的順序）。 */
  peopleProviders(): Array<{ owner: string; fn: PeopleProvider }> {
    return this.people.map((x) => ({ ...x }))
  }
}
