// L6 功能 home：開局的住處與位置（M7-small-16；dev/adr/0072；CHARACTER 第 2 節「每個出身從自己的住處開場」與 2.3 節的表；DOWNTIME 7.1 節「起點」）。
//
// 出身的資料多一個選填欄位 residence（住處的 id；CHARACTER 2.3 節的表轉進來）。核心的 OriginEntry 沒有這一欄，這裡用交集型別讀
//（和 creation 讀 fixer 同一個做法）。開局分兩步：
//   1. 掛鉤 game.new：內容裡標了 start 的住處，主角一開始就租著它、不收押金（沒有建角的開局也有家；原本的行為）。
//   2. 建角提交那一份報告（action creation.commit）的 report.before：照出身的 residence（沒寫用 start 的那一處）——
//      家    還是 game.new 給的那一份（或根本沒有家）、而且不是這一處 → 換成這一處（一樣不收押金）；家被別人改過的不動。
//      位置  人還沒站在任何街區（location.block 空的）、這份報告裡也沒有別人放的位置 → 用 world 的效果 move 站到家的街區
//            （換了家是這一處；家被別人改過就是那個家。住處寫了 facility 就站在那個設施上；沒寫站在版面的第一個入口）。
//            已經站在某處的開局（示意世界在 game.new 放人）不動。
//   兩樣都加在同一份報告裡：之後的 report.after（任務自動開始、名冊）看得到家與位置。沒有裝 world（沒有 move 這個效果）就只記家。
//   家具  出身寫了 start_furniture（[{ id, room? }]；FIX-start-bed；dev/adr/0083）：同一份報告裡把這幾件家具擺進家的那一間房（room 是版面 zones 的字母；
//         沒寫是版面的第一間房，就是主室），照版面從左上角一格一格找第一個放得下的位置（先不轉，再轉；擺放的檢查和玩家自己擺同一個 placeCheck）。
//         放不下、家沒有版面、這份報告裡別人寫了家、或根本沒有家：那一件放進背包，不丟錯。查不到、不是家具的 id 略過。
//   開局在家裡（0cg；使用者 2026-12-10「玩家的出身點直接改到自己家」）：建角提交那一份報告的 report.after——主角站在住處的設施上時，接一份進門（home.enter）：
//         開局人就在家的格子地圖裡、站在大門。出身的第一條線的開頭是 door（quest 的 start.kind；走出家門才開），在家休息、整理背包都不會觸發。
//         進門這一份不帶觸發點 home（開局不抽居家事件）。沒有住處、人不在住處的設施上（沒裝 world、住處被別人改過）就什麼都不做。
// ready：出身寫了 residence，要是住處的 id（查不到擋載入）。

import type { Change, ContentEntry, GameState, Kernel, OriginEntry, Report, ReportDraft } from '../../core'
import { effectCtx, isRecord } from '../../core'
import { enterBlock, enterDraft } from './enter'
import { furnDef, layoutAt } from './furn'
import type { HomeState, ResidenceEntry, Rot } from './model'
import { EXT, OWNER, RESIDENCE_KIND, blankHome, homeRules, isText, payKindOf, readHome, writeHome } from './model'
import { newBase } from './ops'
import { nextUid, placeCheck } from './place'

/** 出身資料多出來的兩欄：開局的住處（residence 的 id）、開局擺在家裡的家具（start_furniture）。 */
export type OriginWithResidence = OriginEntry & { residence?: unknown; start_furniture?: unknown }

/** 開局送的一件家具：物品的 id（要有 furniture 欄位）；room 是擺在哪一間房（版面 zones 的字母），沒寫是版面的第一間房（主室）。 */
export interface StartFurn {
  id: string
  room?: string
}

/** 這個出身開局送的家具（沒寫、格式不對的項目略過；查不到或不是家具的 id 也略過）。 */
export function startFurnitureOf(k: Pick<Kernel, 'content'>, originId: string | undefined): StartFurn[] {
  const origin = originId !== undefined && k.content.hasKind('origin') ? k.content.get<OriginWithResidence>('origin', originId) : undefined
  const raw = origin?.start_furniture
  if (!Array.isArray(raw)) return []
  const out: StartFurn[] = []
  for (const e of raw) {
    if (!isRecord(e) || !isText(e.id) || furnDef(k, e.id) === null) continue
    out.push({ id: e.id, ...(isText(e.room) ? { room: e.room } : {}) })
  }
  return out
}

/** 試擺的順序：先不轉，不行再轉 90 度（長條形的家具貼著牆放得下）。 */
const START_ROTS: readonly Rot[] = [0, 90]

/**
 * 把開局的家具擺進家（h 就地改：h.main 那一處的 furniture 與 h.seq）。放不下的 id 回傳（要放進背包）。
 * 擺放的檢查就是玩家自己擺的 placeCheck（超出地圖、壓牆、擋門、家具位、堵路……）；它要背包裡有那件，所以對一份試擺用的狀態副本問。
 */
export function placeStartFurniture(k: Kernel, state: GameState, h: HomeState, list: readonly StartFurn[]): string[] {
  const base = h.main !== null ? h.bases[h.main] : undefined
  const layout = base ? layoutAt(k, base, base.level, homeRules(k).slots_default) : null
  const spill: string[] = []
  for (const f of list) {
    const zone = layout ? (f.room ?? Object.keys(layout.rooms)[0]) : undefined
    if (!base || !layout || zone === undefined || !layout.rooms[zone]) {
      spill.push(f.id)
      continue
    }
    const probe = { ...state, ext: { ...state.ext, [EXT]: JSON.parse(JSON.stringify(h)) as Record<string, unknown> }, inventory: [...state.inventory, { id: f.id, qty: 1 }] } as GameState
    let found: { sheet: string; x: number; y: number; rot: Rot } | null = null
    search: for (const rot of START_ROTS) {
      for (const sheet of layout.order) {
        const s = layout.sheets[sheet]!
        for (let y = 0; y < s.h; y++) {
          for (let x = 0; x < s.w; x++) {
            if (s.zoneAt(x, y) !== zone) continue
            const r = placeCheck(k, probe, { base: base.id, item: f.id, sheet, x, y, rot })
            if (r.ok && r.room === zone) {
              found = { sheet, x, y, rot }
              break search
            }
          }
        }
      }
    }
    if (!found) {
      spill.push(f.id)
      continue
    }
    base.furniture.push({ uid: nextUid(h), item: f.id, ...found })
  }
  return spill
}

/** 建角提交的報告（features/creation 的 buildCreationReport）。 */
export const CREATION_ACTION = 'creation.commit'

/** 內容裡標了 start 的住處（第一個）：沒有建角的開局、出身沒寫 residence 時的起點。 */
export function defaultStartResidence(k: Pick<Kernel, 'content'>): ResidenceEntry | undefined {
  return k.content.list<ResidenceEntry>(RESIDENCE_KIND).find((r) => r.start === true)
}

/** 這個出身開局住哪：出身寫了 residence（而且查得到）就是它，沒寫是 start 的那一處；都沒有是 undefined。 */
export function startResidenceOf(k: Pick<Kernel, 'content'>, originId: string | undefined): ResidenceEntry | undefined {
  const origin = originId !== undefined && k.content.hasKind('origin') ? k.content.get<OriginWithResidence>('origin', originId) : undefined
  const own = origin && isText(origin.residence) ? k.content.get<ResidenceEntry>(RESIDENCE_KIND, origin.residence) : undefined
  return own ?? defaultStartResidence(k)
}

/** 開局的家：只有這一處、它是家、不收押金。 */
function freshHome(r: ResidenceEntry): ReturnType<typeof blankHome> {
  const h = blankHome()
  h.bases[r.id] = newBase(r, { home: true })
  h.main = r.id
  return h
}

/** 掛鉤 game.new 的變更：start 的那一處當成家（沒有 start 的住處是空的）。 */
export function newGameHomeChanges(k: Pick<Kernel, 'content'>): Change[] {
  const start = defaultStartResidence(k)
  return start ? [writeHome(freshHome(start))] : []
}

/** 家還是開局給的那一份（或根本沒有家）：照讀檔的整理比，一字不差才算。 */
function untouchedHome(k: Pick<Kernel, 'content'>, state: GameState): boolean {
  const now = readHome(state)
  if (Object.keys(now.bases).length === 0) return true
  const start = defaultStartResidence(k)
  if (!start) return false
  const fresh = readHome({ ext: { [EXT]: JSON.parse(JSON.stringify(freshHome(start))) as Record<string, unknown> } })
  return JSON.stringify(now) === JSON.stringify(fresh)
}

/** 建角報告裡放進來的主角的出身 id（actor.add 的 ext.origin.id）；沒有是 undefined。 */
export function draftOriginId(draft: Pick<ReportDraft, 'changes'>): string | undefined {
  for (const c of draft.changes) {
    if (c.op !== 'actor.add' || !isRecord(c.actor)) continue
    const ext = (c.actor as { ext?: unknown }).ext
    const origin = isRecord(ext) ? ext.origin : undefined
    if (isRecord(origin) && isText(origin.id)) return origin.id
  }
  return undefined
}

/**
 * 建角提交時要補的變更（report.before 的回答）：照出身換家、把家具擺進家、把人放到住處的街區。都不用補時是空的。
 * state 是提交當下的工作副本（主角還沒放進去）；draft 是建角那一份報告。
 */
export function creationStartChanges(k: Kernel, state: GameState, draft: Pick<ReportDraft, 'changes'>): Change[] {
  const originId = draftOriginId(draft)
  const r = startResidenceOf(k, originId)
  const furn = startFurnitureOf(k, originId)
  if (!r && furn.length === 0) return []
  const out: Change[] = []
  // 家：這份報告裡沒有別人寫家，家還是開局那一份、而且不是這一處
  const homeWritten = draft.changes.some((c) => c.op === 'ext' && c.key === EXT)
  const replace = r !== undefined && !homeWritten && readHome(state).main !== r.id && untouchedHome(k, state)
  // 家具：擺進「之後住的那一處」（換了家是出身的這一處，沒換是現在的家）；這份報告裡別人寫了家就不動它，家具進背包
  const home: HomeState | null = replace ? freshHome(r!) : homeWritten ? null : readHome(state)
  const spill = furn.length === 0 ? [] : home ? placeStartFurniture(k, state, home, furn) : furn.map((f) => f.id)
  if (replace || (home && furn.length > spill.length)) out.push(writeHome(home!))
  for (const id of spill) out.push({ op: 'item', id, qty: 1 })
  if (!r) return out
  // 付法（0f9；使用者 2026-12-11 改）：開局的錢一半現金晶片、一半帳戶（CHARACTER 5.4 節）。房東收現金的家（pay: either），房租預設仍用現金付，
  // 帳戶的那一半留給只收帳戶的保養費與授權費（CYBERWARE 第 5 節）；玩家在帳單視窗可以改回扣帳戶。只收帳戶的家（pay: cred）不動，由開局的帳戶付。
  const homeAt = replace ? r : currentHomeResidence(k, state) ?? r
  const startCash = draft.changes.reduce((n, c) => (c.op === 'cash' && typeof c.delta === 'number' ? n + c.delta : n), 0)
  if (payKindOf(homeAt) === 'either' && startCash > 0 && state.money.cred === 0 && k.changes.ops().includes('bills.cash')) out.push({ op: 'bills.cash', item: 'rent', on: true } as Change)
  // 位置：人還沒站在任何街區，這份報告也沒有別人放的位置；沒有裝 world（沒有 move）就不放。
  // 站到「之後住的那一處」：換了家是出身的這一處；家被別人改過（沒換）就是現在的家（查不到才用出身的這一處）
  const placed = isText(state.location.block) || draft.changes.some((c) => c.op === 'location' || c.op === 'map.at')
  if (!placed && k.effects.kinds().includes('move')) {
    const at = replace ? r : currentHomeResidence(k, state) ?? r
    const res = k.effects.resolve([{ kind: 'move', block: at.block, ...(at.facility !== undefined ? { at: at.facility } : {}) }], effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length > 0) throw new Error(`開局的住處${at.name}（${at.id}）放不下人：${res.errors.join('；')}`)
    out.push(...res.changes)
  }
  return out
}

/** 現在的家（main）對到的住處資料；沒有家、或住處查不到是 undefined。 */
function currentHomeResidence(k: Pick<Kernel, 'content'>, state: GameState): ResidenceEntry | undefined {
  const h = readHome(state)
  const base = h.main !== null ? h.bases[h.main] : undefined
  return base ? k.content.get<ResidenceEntry>(RESIDENCE_KIND, base.residence) : undefined
}

/** ready 的檢查（擋載入）：出身寫了 residence，要是住處的 id。 */
export function originResidenceProblems(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('origin')) return []
  const out: string[] = []
  for (const o of k.content.list<OriginWithResidence & ContentEntry>('origin')) {
    if (o.residence === undefined) continue
    if (!isText(o.residence)) out.push(`origin/${o.id}：residence 要是住處（residence）的 id`)
    else if (!k.content.has(RESIDENCE_KIND, o.residence)) out.push(`origin/${o.id}：residence 引用了不存在的住處 ${o.residence}`)
  }
  return out
}

/**
 * 開局在家裡（0cg）：建角提交之後（report.after 的狀態，主角已站在住處）接一份進門的報告；不帶觸發點 home。
 * 進不了門（人不在住處、版面讀不到、有活動擋著）回 null，開局照舊站在街上。
 */
export function creationEnterDraft(k: Kernel, state: GameState, report: Pick<Report, 'action' | 'rewind' | 'retracted'>): ReportDraft | null {
  if (report.action !== CREATION_ACTION || report.rewind || report.retracted || !state.pc) return null
  if (enterBlock(k, state) !== null) return null
  const { triggers: _triggers, ...draft } = enterDraft(k, state)
  void _triggers
  return draft
}

/** 裝上：game.new 給 start 的那一處；建角提交時照出身換家、放人。 */
export function installStart(k: Kernel): void {
  k.hooks.on('game.new', OWNER, () => {
    const changes = newGameHomeChanges(k)
    return changes.length > 0 ? changes : undefined
  })
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    if (draft.action !== CREATION_ACTION) return undefined
    const changes = creationStartChanges(k, state, draft)
    return changes.length > 0 ? changes : undefined
  })
  // 開局在家裡（0cg）：建角提交之後接一份進門
  k.hooks.on('report.after', OWNER, ({ state, report }) => {
    const d = creationEnterDraft(k, state, report)
    return d ? [d] : undefined
  })
}
