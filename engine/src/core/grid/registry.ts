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

/** 站上一格之後要發生的事。 */
export interface GridEffect {
  /** 加進這一步的報告的變更 */
  changes?: Change[]
  /** 接著要提交的報告（開一場戰鬥、一件事件）。有這個的時候這一段路到這一格為止 */
  followUps?: ReportDraft[]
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

/** 這一格現在能做的事（畫面：走到上面立刻列出來，按 E 才做；UI 1.1 節）。 */
export interface GridUse {
  id: string
  name: string
  /** 做不到的原因；能做是 null */
  block: string | null
}
export type UseProvider = (ctx: GridCtx, marker: MarkerDef) => GridUse[]

export interface GridKernel extends RulesKernel {
  grid: GridRegistry
}

export class GridRegistry {
  private marks = new Map<string, Array<{ owner: string; fn: MarkTrigger }>>()
  private enters: Array<{ owner: string; fn: EnterHook }> = []
  private passes = new Map<string, Array<{ owner: string; fn: PassRule }>>()
  private uses: Array<{ owner: string; fn: UseProvider }> = []
  private sheets: Array<{ owner: string; fn: SheetHook }> = []
  private lights: Array<{ owner: string; fn: LightRule }> = []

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
}
