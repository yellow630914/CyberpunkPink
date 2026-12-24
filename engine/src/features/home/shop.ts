// L6 功能 home：店面（M5-shop；DOWNTIME 7.11、4.1b、7.3 節、5.1 節第 1、9 項；FIXER 第 9 節；dev/adr/0020 第十節、V51、V61；dev/work/M5-shop.md）。
// 三級據點的一樓：開店（選種類、付裝潢）、店長（名冊上的人或雇來的）、每週營收（帳單的收入與營運費）、附帶、在自己的店工作、結束營業。
//
// 讀法（設計書沒寫、先這樣做，見工單末尾的回報）：
//   - 每週營收照 5.1 的順序拆成兩項：營收（收入，先入帳）＝基礎 × 區倍率 × 經營結果 ×（1 ＋ 主角每滿一班的加成）× 區域狀態（1）［加盟再 ×（1 − 三成）］，
//     營運費（第 9 項，帳戶）＝基礎 × 0.4。式子的「營收 − 營運費」可以是負的：大失敗那一週就是賠錢（收入入帳、營運費照付），不夾在 0。
//   - 沒有店長、主角這一週也沒待滿一班：這一週不營業（沒有收入、不付營運費、沒有附帶）。
//   - 營運費沒付成：這一週不開店（記在 last，附帶不發）；收入已經先入帳，不收回（5.1 先收入、後扣款）。
//   - 在自己的店工作：一班 2、4、6、8 小時，擲一次經營的檢定（結果乘在獎勵機率上），獎勵一班只擲一次，每一項佔一段機率；機率 × 階段的倍率 × 時數比例 × 成功程度的倍率。
// 讀別人的東西只經由條件、衍生數值、量表、效果、k.content；不 import 別的功能，不讀別人的 state.ext。

import type { Change, CheckRoll, Condition, ContentEntry, ConditionCtx, Degree, Effect, GameState, Kernel, ReportDraft, ReportTrigger, RollPart, TimelineBeat } from '../../core'
import { ActionBlocked, busyBy, checkParts, computeDegree, dcFor, deriveRng, effectCtx, endSentence, formatAmount, joinSentences, makeCheck, rollCheck, tagsAllowed, toMinutes } from '../../core'
import { CONDITION_WORD, askCondition, nameOf } from './lodge'
import type { Base, HomeState, Pool, ShopLast, ShopRow } from './model'
import { POOL_NAME, basesHere, isText, launderTip, mainBase, nowOf, orderedBases, payFor, priceMultOf, readHome, residenceEntry, staffJob, writeHome } from './model'
import { activityBlock, draftOf } from './draft'
import { hireBlock } from './staff'
import type { ShopPartnerView } from './shopPartner'
import { shopPartnerBlocks, shopPartnerShift, shopPartnerViews } from './shopPartner'
import { gateChanges, onShopSheet, shopSheetOf } from './shopGate'
import type { ShopKindEntry, ShopReward, ShopStage } from './shopModel'
import {
  CLOSE_ACTION, DEGREES, DEGREE_TEXT, FLAG_FRANCHISE, FLAG_LICENSE, LINE_PREFIX, MANAGER_ACTION, OPEN_ACTION, SHIFT_ACTION, TROUBLE_ACTION, TROUBLE_OP, TROUBLE_POINT, UPKEEP_ORDER, WORK_POINT,
  shopKindOf, shopKindTable, shopRules, skillsOf,
} from './shopModel'

type Cx = Pick<Kernel, 'content'>

/** 名冊上的人當店長時不能有的狀況（他本來就在當這家店的店長時，busy 是我們自己給的，不算）。 */
const ABSENT = ['busy', 'injured', 'lying_low', 'arrested', 'recovering'] as const
const UNAVAILABLE = ['injured', 'lying_low', 'arrested', 'recovering'] as const
const MANAGER_JOB = 'manager'
/** 名冊上的人當店長時，身上 busy 的 by 與 note（給玩家看的「在忙什麼」；別的功能的原因句會引用：「鮑已經在店面的店長忙了。」）。 */
export const SHOP_BUSY_BY = 'home'
export const SHOP_BUSY_NOTE = '店面的店長'
const busyChange = (id: string): Change => ({ op: 'actor.condition', id, condition: 'busy', by: SHOP_BUSY_BY, note: SHOP_BUSY_NOTE })
const POLICE = 'police'

const hasCond = (state: Pick<GameState, 'actors' | 'time'>, id: string, cond: string): boolean => {
  const now = toMinutes(state.time)
  return !!state.actors[id]?.conditions.some((c) => c.id === cond && (c.until === undefined || c.until > now))
}

const placeOf = (k: Cx, b: Pick<Base, 'residence'>): string => residenceEntry(k, b.residence)?.name ?? b.residence
const skillLabel = (k: Pick<Kernel, 'stats'>, id: string): string => {
  try {
    return k.stats.skillName(id)
  } catch {
    return id
  }
}
const districtName = (k: Cx, id: string): string => k.content.get<ContentEntry & { name?: string }>('district', id)?.name ?? id

/** 條件成立嗎：沒有人註冊這種條件、或條件問不出來都當不成立。 */
function holds(k: Kernel, state: GameState, c: Condition | undefined): boolean {
  if (!c) return true
  try {
    return k.conditions.test(c, { state, stats: k.stats, timeRules: k.timeRules } satisfies ConditionCtx)
  } catch {
    return false
  }
}

// ---- 取店 ----

/** 開起來的店面（沒有是 null）。 */
export const storeOf = (b: Pick<Base, 'store'> | null | undefined): ShopRow | null => b?.store ?? null

/** 有店面的每一處（家排前面）。 */
export function shopBases(h: HomeState): Base[] {
  return orderedBases(h).filter((b) => b.store)
}

/**
 * 人現在站在自己的店裡的那一處：站在那個住處的設施上（街區地圖），或在那一處的家的地圖裡而且站在一樓店面那張圖上。
 * kind 是只認那一種店；base 是只認那一處。
 */
export function ownShopHere(k: Cx, state: GameState, kind?: string, base?: string): Base | null {
  const h = readHome(state)
  for (const b of basesHere(state)) {
    if (!b.store || (kind !== undefined && b.store.kind !== kind) || (base !== undefined && b.id !== base)) continue
    const inside = h.inside && h.inside.base === b.id && state.maps.at?.map === h.inside.map
    if (inside) {
      if (state.maps.at && onShopSheet(k, b, state.maps.at.sheet)) return b
      continue
    }
    return b
  }
  return null
}

/** 店面所在的那一處：給了 id 就是它；沒給是人現在所在、有店的那一處，再來是家，再來是第一間有店的。 */
function pickShopBase(state: GameState, id?: string): Base | null {
  const h = readHome(state)
  if (id !== undefined) return h.bases[id] ?? null
  const here = basesHere(state).find((b) => b.store)
  if (here) return here
  const main = mainBase(state)
  if (main?.store) return main
  return shopBases(h)[0] ?? null
}

// ---- 店長 ----

export interface ManagerInfo {
  /** roster 是名冊上的人、hired 是雇來的、none 是沒有 */
  kind: 'roster' | 'hired' | 'none'
  npc?: string
  name?: string
  /** 這一週擲得了（沒有受傷、被抓、躲風頭、休養） */
  ok: boolean
  why?: string
  /** 雇來的店長每週的工錢 */
  wage?: number
}

/** 這一處現在的店長。名冊上的人優先；沒有再看家務裡的 manager（雇來的，可以是認識的人）。 */
export function managerOf(_k: Cx, state: GameState, b: Base): ManagerInfo {
  const row = b.store
  if (row?.manager) {
    const name = nameOf(state, row.manager)
    if (!state.actors[row.manager]) return { kind: 'roster', npc: row.manager, ok: false, why: '找不到這個人。' }
    const bad = UNAVAILABLE.find((c) => hasCond(state, row.manager!, c))
    return { kind: 'roster', npc: row.manager, name, ok: !bad, ...(bad ? { why: `${name}現在狀況不好，這一週顧不了店。` } : {}) }
  }
  const hired = b.staff.find((s) => s.job === MANAGER_JOB)
  if (hired) {
    const name = hired.npc ? nameOf(state, hired.npc) : undefined
    return { kind: 'hired', ...(hired.npc ? { npc: hired.npc, name } : {}), ok: true, wage: hired.wage }
  }
  return { kind: 'none', ok: false }
}

/** 名冊上的人當店長：檢查（行是 null）。要是這家店現在的店長就略過「正在忙」。 */
function rosterBlock(k: Kernel, state: GameState, b: Base, kind: ShopKindEntry, npc: string): string | null {
  if (!state.actors[npc]) return '找不到這個人。'
  const name = nameOf(state, npc)
  if (npc === state.pc) return '店長是別人，你自己直接在店裡工作就好。'
  const inRoster = askCondition(k, state, { kind: 'in_roster', who: npc })
  if (inRoster === undefined) return '還沒有名冊，指定不了名冊上的人當店長。'
  if (inRoster === false) return `${name}不在你的名冊上。`
  if (state.party.includes(npc)) return `${name}在你的隊伍裡，要先讓對方離隊才能當店長。`
  const mine = b.store?.manager === npc
  for (const other of shopBases(readHome(state))) {
    if (other.id !== b.id && other.store?.manager === npc) return `${name}已經是${placeOf(k, other)}的店長了。`
  }
  if (!mine) {
    for (const c of ABSENT) {
      if (c === 'busy') {
        // 一個人一週只做一件事（MEDIA 4.5、DOWNTIME 7.11）：別的功能放的 busy 寫了 note 就說他在忙什麼；自己放的（by 是 home）不算擋自己
        const info = busyBy(state, npc, nowOf(state))
        if (!info || info.by === SHOP_BUSY_BY) continue
        return info.note ? `${name}已經在${info.note}忙了。` : `${name}正在忙別的事，現在沒空。`
      }
      if (!hasCond(state, npc, c)) continue
      return `${name}現在狀況不好（${CONDITION_WORD[c]}），顧不了店。`
    }
  }
  if (kind.manager) {
    const have = state.actors[npc]!.skills[kind.manager.skill] ?? 0
    if (have < kind.manager.min) return `${kind.name}的店長要${skillLabel(k, kind.manager.skill)} ${kind.manager.min} 級以上，${name}只有 ${have} 級。`
  }
  return null
}

export interface ManagerOpts {
  base?: string
  /** 名冊上的人當店長 */
  npc?: string
  /** 雇一個店長（家務裡的 manager，每週工錢照 staff_job） */
  hire?: boolean
  /** 不要店長了（名冊上的人放回去、雇來的辭掉） */
  clear?: boolean
}

export function setManagerBlock(k: Kernel, state: GameState, o: ManagerOpts): string | null {
  const b = pickShopBase(state, o.base)
  if (!b || !b.store) return '你還沒有開店。'
  const act = activityBlock(k, state, MANAGER_ACTION)
  if (act) return act
  const kind = shopKindOf(k, b.store.kind)
  if (!kind) return `${b.store.kind}這種店面的資料找不到。`
  const picks = [o.npc !== undefined, o.hire === true, o.clear === true].filter(Boolean).length
  if (picks !== 1) return '要指定店長：名冊上的人（npc）、雇一個（hire），或不要店長了（clear）。'
  if (o.clear) return managerOf(k, state, b).kind === 'none' ? '現在沒有店長。' : null
  if (o.npc !== undefined) return rosterBlock(k, state, b, kind, o.npc)
  // 雇一個：家務是家的，名額與錢照家務的規矩
  const main = mainBase(state)
  if (!main || main.id !== b.id) return '雇來的店長算家務，只有家的店面才雇得了；別處的店面要指定名冊上的人。'
  if (b.staff.some((s) => s.job === MANAGER_JOB) && !b.store.manager) return '你已經雇了一個店長。'
  return hireBlock(k, state, MANAGER_JOB)
}

/** 指定、換、或放掉店長。名冊上的人當店長的那一刻就算派出去了（他 busy）；雇來的是家務的一筆。 */
export function setManager(k: Kernel, state: GameState, o: ManagerOpts): ReportDraft {
  const block = setManagerBlock(k, state, o)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = pickShopBase(state, o.base)!
  const hb = h.bases[b.id]!
  const row = hb.store!
  const kind = shopKindOf(k, row.kind)!
  const changes: Change[] = []
  const lines: string[] = []
  const prev = row.manager
  const dropHired = (): void => {
    const gone = hb.staff.filter((s) => s.job === MANAGER_JOB)
    if (gone.length > 0) {
      hb.staff = hb.staff.filter((s) => s.job !== MANAGER_JOB)
      lines.push('雇來的店長辭掉了。')
    }
  }
  const releasePrev = (): void => {
    if (prev && state.actors[prev]) {
      changes.push({ op: 'actor.condition', id: prev, condition: 'busy', remove: true })
      lines.push(`${nameOf(state, prev)}不再當店長，空下來了。`)
    }
    delete row.manager
  }
  let result: string
  const data: Record<string, unknown> = { base: hb.id, kind: row.kind }
  if (o.clear) {
    releasePrev()
    dropHired()
    result = 'cleared'
    lines.unshift(`${placeOf(k, hb)}的${kind.name}現在沒有店長。`)
  } else if (o.npc !== undefined) {
    if (prev !== o.npc) releasePrev()
    dropHired()
    row.manager = o.npc
    changes.push(busyChange(o.npc))
    result = 'roster'
    data.npc = o.npc
    lines.unshift(`${nameOf(state, o.npc)}當了${placeOf(k, hb)}的${kind.name}店長，這一週起對方在店裡幫你（算派出去了，叫不出來）。`)
  } else {
    releasePrev()
    const job = staffJob(k, MANAGER_JOB)
    h.seq += 1
    const id = `s${h.seq}`
    const wage = job?.wage ?? 400
    hb.staff.push({ id, job: MANAGER_JOB, wage, since: toMinutes(state.time) })
    result = 'hired'
    data.staff = id
    data.wage = wage
    lines.unshift(`你雇了一個${kind.name}的店長，每週工錢 ${formatAmount(wage)}，從這一週的帳單起付。`)
  }
  changes.push(writeHome(h))
  return draftOf(state, MANAGER_ACTION, changes, result, lines.join(''), { kind: 'deal', data })
}

// ---- 種類與開店 ----

export interface KindOption {
  id: string
  name: string
  fitting: number
  /** 這一處開得了、錢也付得起 */
  ok: boolean
  /** 開不了的第一個原因（開得了是 null） */
  why: string | null
  /** 內容篩選關掉了這一種的題材：只能開清醒的店 */
  awake: boolean
}

/** 這個住處（base 的 id 或那一處）能開哪幾種店面與原因：照住處的 shop_ok、區、等級、現有的店與錢。 */
export function shopKinds(k: Kernel, state: GameState, base?: string | Base): KindOption[] {
  const h = readHome(state)
  const b = typeof base === 'string' ? h.bases[base] : (base ?? pickShopBase(state) ?? mainBase(state) ?? undefined)
  return shopKindTable(k).map((kind) => {
    const awake = !!kind.tags && !tagsAllowed(state.rules, kind.tags)
    const why = b ? openBlockFor(k, state, b, kind) : '你沒有自己的住處。'
    return { id: kind.id, name: kind.name, fitting: kind.fitting, ok: why === null, why, awake }
  })
}

/** 這一處開這一種現在有什麼擋著（沒有是 null）。 */
function openBlockFor(k: Kernel, state: GameState, b: Base, kind: ShopKindEntry, o: { pay?: Pool } = {}): string | null {
  const name = placeOf(k, b)
  if (b.level < 3) return `${name}只有 ${b.level} 級，要升到三級，一樓才開得了店。`
  if (b.construction) return `${name}還在施工，完工之前不能再動。`
  if (b.store) return `${name}的一樓已經開著${shopKindOf(k, b.store.kind)?.name ?? b.store.kind}了，要換種類先結束營業。`
  const r = residenceEntry(k, b.residence)
  if (r?.shop_ok && !r.shop_ok.includes(kind.id)) {
    const names = r.shop_ok.map((id) => shopKindOf(k, id)?.name ?? id)
    return names.length > 0 ? `${name}的一樓開不了${kind.name}，只能開：${names.join('、')}。` : `${name}的一樓開不了店。`
  }
  // 住處的 shop_ok 明寫了這一種，就不受種類的「能開在」限制（使用者 2026-12-09：薔薇驛車庫的工坊、臨海別墅的酒吧、診所、人偶館）
  if (kind.districts && !r?.shop_ok?.includes(kind.id) && !kind.districts.includes(b.district)) return `${kind.name}不能開在${districtName(k, b.district)}，只能開在：${kind.districts.map((d) => districtName(k, d)).join('、')}。`
  if (payFor(state.money, kind.fitting, o.pay) === null) {
    return `裝潢${kind.name}要 ${formatAmount(kind.fitting)}，帳戶有 ${formatAmount(state.money.cred)}、現金有 ${formatAmount(state.money.cash)}，不夠。${launderTip(state.money)}`
  }
  return null
}

export interface OpenOpts {
  /** 哪一處（不寫是人所在的那一處，再來是家） */
  base?: string
  /** 開哪一種（不寫是升級時選的那一種） */
  kind?: string
  pay?: Pool
}

function openTarget(k: Kernel, state: GameState, o: OpenOpts): { b: Base; kind: ShopKindEntry } | string {
  const h = readHome(state)
  const b = o.base !== undefined ? h.bases[o.base] : (basesHere(state)[0] ?? mainBase(state) ?? undefined)
  if (!b) return o.base ? `你沒有 ${o.base} 這個住處。` : '你沒有自己的住處。'
  const id = o.kind ?? b.shop
  if (!isText(id)) return '要先選一種店面。'
  const kind = shopKindOf(k, id)
  if (!kind) return `沒有「${id}」這種店面。`
  return { b, kind }
}

export function openShopBlock(k: Kernel, state: GameState, o: OpenOpts = {}): string | null {
  const t = openTarget(k, state, o)
  if (typeof t === 'string') return t
  const act = activityBlock(k, state, OPEN_ACTION)
  if (act) return act
  if (t.b.locked) return '門鎖被換掉了，付清欠的房租才開得了店。'
  return openBlockFor(k, state, t.b, t.kind, o)
}

/**
 * 開店：付裝潢費、一樓的店面圖進得去、住戶上限 +2。人偶館在內容篩選關掉「人偶晶片的失憶工作」時只能開清醒的店（存在店面的 awake）。
 * 報告 shop.open（deal）。
 */
export function openShop(k: Kernel, state: GameState, o: OpenOpts = {}): ReportDraft {
  const block = openShopBlock(k, state, o)
  if (block) throw new ActionBlocked(block)
  const t = openTarget(k, state, o) as { b: Base; kind: ShopKindEntry }
  const h = readHome(state)
  const b = h.bases[t.b.id]!
  const pool = payFor(state.money, t.kind.fitting, o.pay)!
  const awake = !!t.kind.tags && !tagsAllowed(state.rules, t.kind.tags)
  b.shop = t.kind.id
  b.store = { kind: t.kind.id, ...(awake ? { awake: true } : {}), opened: toMinutes(state.time), week: { minutes: 0 }, stage: 0, minutes_total: 0 }
  const changes: Change[] = [...(t.kind.fitting > 0 ? [{ op: pool, delta: -t.kind.fitting } as Change] : []), writeHome(h)]
  // 人正在這一處的家裡面：一樓的入口馬上打開
  if (h.inside && h.inside.base === b.id && state.maps.instances[h.inside.map]) changes.push(...gateChanges(k, h.inside.map, b, true))
  const text = `你把${placeOf(k, b)}的一樓裝潢成${t.kind.name}，花了 ${formatAmount(t.kind.fitting)}（${POOL_NAME[pool]}）。${awake ? '你的內容篩選關掉了「人偶晶片的失憶工作」，這家店只開清醒的場子。' : ''}要有店長，或你自己每週在店裡待滿 ${shopRules(k).shift_hours} 小時，店才營業。`
  return draftOf(state, OPEN_ACTION, changes, 'opened', text, { kind: 'deal', data: { base: b.id, kind: t.kind.id, cost: t.kind.fitting, pool, ...(awake ? { awake: true } : {}) } })
}

// ---- 結束營業 ----

export function closeShopBlock(k: Kernel, state: GameState, base?: string): string | null {
  const b = pickShopBase(state, base)
  if (!b || !b.store) return '你還沒有開店。'
  const act = activityBlock(k, state, CLOSE_ACTION)
  if (act) return act
  const h = readHome(state)
  const at = state.maps.at
  const shop = shopSheetOf(k, b)
  // 人還站在一樓的店面圖上：先走出來，免得入口補成牆把人關在裡面（版面只有一張圖時分不出樓上樓下，不擋）
  if (shop !== null && h.inside && h.inside.base === b.id && at?.map === h.inside.map && at.sheet === shop) return '你還在店裡，先走出一樓再結束營業。'
  return null
}

/** 結束營業：店面收掉（裝潢費不退）、店長放走、雇來的辭掉；一樓的入口關起來。 */
export function closeShop(k: Kernel, state: GameState, base?: string): ReportDraft {
  const block = closeShopBlock(k, state, base)
  if (block) throw new ActionBlocked(block)
  const b = pickShopBase(state, base)!
  const h = readHome(state)
  const hb = h.bases[b.id]!
  const row = hb.store!
  const kind = shopKindOf(k, row.kind)
  const changes: Change[] = []
  if (row.manager && state.actors[row.manager]) changes.push({ op: 'actor.condition', id: row.manager, condition: 'busy', remove: true })
  hb.staff = hb.staff.filter((s) => s.job !== MANAGER_JOB)
  delete hb.store
  changes.push(writeHome(h))
  if (h.inside && h.inside.base === hb.id && state.maps.instances[h.inside.map]) changes.push(...gateChanges(k, h.inside.map, hb, false))
  const text = `你結束了${placeOf(k, hb)}的${kind?.name ?? row.kind}，裝潢費不退；店長都放走了。`
  return draftOf(state, CLOSE_ACTION, changes, 'closed', text, { kind: 'deal', data: { base: hb.id, kind: row.kind, minutes_total: row.minutes_total } })
}

// ---- 檢定 ----

/** 經營的檢定：兩項基本功取高（同一顆骰子，加值高的算數）；基本功對不上時退回只擲屬性。 */
function rollManagement(k: Kernel, state: GameState, kind: ShopKindEntry, actor: string, purpose: string, dc: number): CheckRoll {
  let best: CheckRoll | null = null
  for (const skill of skillsOf(kind)) {
    try {
      const r = rollCheck(k.stats, state, { actor, attr: kind.check.attr, skill, dc, purpose, tags: ['shop', 'work'] })
      if (!best || r.total > best.total) best = r
    } catch {
      // 這項基本功沒有人定義：略過
    }
  }
  return best ?? rollCheck(k.stats, state, { actor, attr: kind.check.attr, dc, purpose, tags: ['shop', 'work'] })
}

/** 雇來的店長（沒有角色可以擲）：骰面照用途導出，加值是規則的 hired_bonus。 */
function rollHired(k: Kernel, state: GameState, purpose: string, dc: number): CheckRoll {
  const parts: RollPart[] = [{ label: '雇來的店長', value: shopRules(k).hired_bonus, source: 'staff' }]
  return makeCheck({ natural: deriveRng(state.rng, purpose).int(1, 20), parts, dc })
}

/** 經營的檢定加值（擲骰面以外的合計）；算不出來是 null。 */
function bonusOf(k: Kernel, state: GameState, kind: ShopKindEntry, actor: string): { bonus: number; skill?: string } | null {
  if (!state.actors[actor]) return null
  let best: { bonus: number; skill?: string } | null = null
  for (const skill of skillsOf(kind)) {
    try {
      const bonus = checkParts(k.stats, state, actor, { attr: kind.check.attr, skill, tags: ['shop', 'work'] }).reduce((n, p) => n + p.value, 0)
      if (!best || bonus > best.bonus) best = { bonus, skill }
    } catch {
      // 略過
    }
  }
  if (best) return best
  try {
    return { bonus: checkParts(k.stats, state, actor, { attr: kind.check.attr, tags: ['shop', 'work'] }).reduce((n, p) => n + p.value, 0) }
  } catch {
    return null
  }
}

const chancesOf = (bonus: number, dc: number): Record<Degree, number> => {
  const out: Record<Degree, number> = { critical: 0, success: 0, fail: 0, fumble: 0 }
  for (let n = 1; n <= 20; n++) out[computeDegree(n, n + bonus, dc)] += 1 / 20
  return out
}

// ---- 每週營收 ----

export interface WeekPlan {
  base: string
  kind: string
  week: number
  /** 這一週營業嗎 */
  operating: boolean
  /** 不營業的原因 */
  closed?: 'no_manager'
  /** 誰擲：主角（這一週待滿一班）、名冊上的店長、雇來的店長 */
  by: 'pc' | 'manager' | 'hired' | null
  roller?: string
  roll: CheckRoll | null
  degree: Degree | null
  /** 式子的每一項 */
  basic: number
  district_mult: number
  region: number
  result_mult: number
  /** 主角這一週待滿幾班 */
  shifts: number
  /** 每滿一班的加成（0～0.5） */
  bonus: number
  franchise: boolean
  gross: number
  upkeep: number
  net: number
}

/** 主角這一週待滿幾班（累計每滿 shift_hours 小時算一班；V61）。 */
export const shiftsOf = (k: Cx, row: Pick<ShopRow, 'week'>): number => Math.floor(row.week.minutes / (shopRules(k).shift_hours * 60))

/** 算這一家店這一週的營收（式子的每一項）。degree 給了就不擲（預估用）；沒給是照固定亂數擲（和結算同一個算法）。 */
export function weekPlan(k: Kernel, state: GameState, b: Base, week: number, o: { degree?: Degree } = {}): WeekPlan {
  const row = b.store!
  const kind = shopKindOf(k, row.kind)
  const rules = shopRules(k)
  const basic = kind?.base ?? 0
  const shifts = shiftsOf(k, row)
  const bonus = Math.round(Math.min(rules.shift_bonus_max, shifts * rules.shift_bonus) * 1000) / 1000
  const mgr = managerOf(k, state, b)
  const franchise = row.kind === 'doll' && state.flags[FLAG_FRANCHISE] === true
  const base: WeekPlan = {
    base: b.id, kind: row.kind, week, operating: false, by: null, roll: null, degree: null, basic, district_mult: priceMultOf(k, b.district), region: 1, result_mult: 0, shifts, bonus, franchise,
    gross: 0, upkeep: 0, net: 0,
  }
  const by: WeekPlan['by'] = shifts >= 1 ? 'pc' : mgr.ok ? (mgr.kind === 'roster' ? 'manager' : 'hired') : null
  if (!kind || by === null) return { ...base, closed: 'no_manager' }
  const dc = dcFor(rules.dc, state.rules)
  const purpose = `shop.week/${b.id}/${week}`
  let roll: CheckRoll | null = null
  let roller: string | undefined
  if (o.degree === undefined) {
    if (by === 'pc' && state.pc) {
      roller = state.pc
      roll = rollManagement(k, state, kind, roller, purpose, dc)
    } else if (mgr.kind === 'roster' && mgr.npc) {
      roller = mgr.npc
      roll = rollManagement(k, state, kind, roller, purpose, dc)
    } else if (mgr.kind === 'hired' && mgr.npc && state.actors[mgr.npc]) {
      roller = mgr.npc
      roll = rollManagement(k, state, kind, roller, purpose, dc)
    } else {
      roll = rollHired(k, state, purpose, dc)
    }
  }
  const degree: Degree = o.degree ?? roll!.degree
  const resultMult = rules.mult[degree]
  const cut = franchise ? 1 - rules.franchise_cut : 1
  const gross = Math.max(0, Math.round(basic * base.district_mult * resultMult * (1 + bonus) * base.region * cut))
  const upkeep = Math.round(basic * rules.upkeep)
  return { ...base, operating: true, by, ...(roller ? { roller } : {}), roll, degree, result_mult: resultMult, gross, upkeep, net: gross - upkeep }
}

/** 這一家店這一週實際的營收（照固定亂數擲；結算用的就是它）。不寫 base 是人所在的那一處或家。week 是帳單的週編號（不寫是 0，只影響骰面）。 */
export function weekIncome(k: Kernel, state: GameState, base?: string, week = 0): WeekPlan | null {
  const b = pickShopBase(state, base)
  return b?.store ? weekPlan(k, state, b, week) : null
}

export const incomeLineId = (b: Pick<Base, 'id'>): string => `${LINE_PREFIX}${b.id}:income`
export const upkeepLineId = (b: Pick<Base, 'id'>): string => `${LINE_PREFIX}${b.id}:upkeep`

type ShopLine = { id: string; owner: string; name: string; kind: 'income' | 'due'; amount: number; order: number; pay: 'cred'; detail?: string }

/** 每週帳單：每家店一筆收入（先入帳）與一筆營運費（第 9 項，帳戶）；不營業的那一週什麼也沒有。 */
export function shopLines(k: Kernel, state: GameState, week: number): ShopLine[] {
  const out: ShopLine[] = []
  for (const b of shopBases(readHome(state))) {
    const plan = weekPlan(k, state, b, week)
    if (!plan.operating) continue
    const name = shopKindOf(k, plan.kind)?.name ?? plan.kind
    // detail：帳單「?」旁邊的式子（DOWNTIME 5.1：營收＝基礎 × 區倍率 × 經營結果 ×（1 ＋ 班數加成）× 區域狀態［加盟 × （1 − 抽成）］；營運費＝基礎 × upkeep）
    const cut = shopRules(k).franchise_cut
    const income = `基礎 ${plan.basic} × 區倍率 ${plan.district_mult} × 經營結果 ${plan.result_mult} × （1 + 班數加成 ${plan.bonus}） × 區域狀態 ${plan.region}${plan.franchise ? ` × （1 − 加盟抽成 ${cut}）` : ''} = ${plan.gross}`
    if (plan.gross > 0) out.push({ id: incomeLineId(b), owner: 'home', name: `${placeOf(k, b)}的${name}營收`, kind: 'income', amount: plan.gross, order: 1, pay: 'cred', detail: income })
    if (plan.upkeep > 0) out.push({ id: upkeepLineId(b), owner: 'home', name: `${placeOf(k, b)}的${name}營運費`, kind: 'due', amount: plan.upkeep, order: UPKEEP_ORDER, pay: 'cred', detail: `基礎 ${plan.basic} × 營運費比例 ${shopRules(k).upkeep} = ${plan.upkeep}` })
  }
  return out
}

// ---- 效果的範本 ----

/** 範本裡 $guest、$manager、$pc 換成角色的 id；換不出來（沒有這個人）回 null。 */
function substitute(e: Effect, who: Record<string, string | undefined>): Effect | null {
  const out: Record<string, unknown> = {}
  for (const [key, v] of Object.entries(e)) {
    if (typeof v === 'string' && v.startsWith('$')) {
      const id = who[v.slice(1)]
      if (!id) return null
      out[key] = id
    } else out[key] = v
  }
  return out as unknown as Effect
}

/** 一串範本：有人註冊、格式合格才給變更；一個一個各自解，壞掉的略過。 */
function resolveTemplates(k: Kernel, state: GameState, list: Effect[], who: Record<string, string | undefined>, tail: Change[] = []): { changes: Change[]; lines: string[] } {
  const out: { changes: Change[]; lines: string[] } = { changes: [], lines: [] }
  const ctx = effectCtx(k, state, { source: 'builtin', tail: [...tail] })
  for (const raw of list) {
    const e = substitute(raw, who)
    if (!e || !k.effects.has(e.kind) || k.effects.validate([e], ctx).length > 0) continue
    const res = k.effects.resolve([e], ctx)
    if (res.errors.length > 0) continue
    out.changes.push(...res.changes)
    out.lines.push(...res.lines)
  }
  return out
}

/** 一位客人：名單上不是主角的一個角色（照用途擲）；沒有是 undefined。 */
function guestOf(state: GameState, purpose: string): string | undefined {
  const ids = Object.values(state.actors).filter((a) => a.id !== state.pc && a.role === 'npc').map((a) => a.id).sort()
  return ids.length > 0 ? ids[deriveRng(state.rng, `${purpose}/guest`).int(0, ids.length - 1)] : undefined
}

// ---- 每週結算（bill.settled）：紀錄、附帶、店長 ----

export interface SettledLine {
  id: string
  owner: string
  paid: number
  unpaid: number
  skipped?: true
}

function withoutManager(b: Base): Base {
  const { manager: _manager, ...rest } = b.store!
  return { ...b, store: rest }
}

export interface ShopSettle {
  /** 在同一份家園狀態上改（和房租、家務的後果一起只寫一次）；改了回 true */
  apply(h: HomeState): boolean
  /** 其他功能的變更（附帶的效果、店長的 busy、標記）：接在家園那一筆後面 */
  changes: Change[]
}

/** 一週結算之後店面的後果。state 是這一週結算時的狀態（唯讀）。 */
export function shopSettled(k: Kernel, state: GameState, week: number, lines: SettledLine[]): ShopSettle {
  const bases = shopBases(readHome(state))
  const changes: Change[] = []
  const edits: Array<(h: HomeState) => void> = []
  let rolled = false
  for (const b of bases) {
    const kind = shopKindOf(k, b.store!.kind)
    const mgrNpc = b.store!.manager
    // 名冊上的店長不在名冊上了：放走
    let dropManager = false
    if (mgrNpc && askCondition(k, state, { kind: 'in_roster', who: mgrNpc }) === false) {
      dropManager = true
      if (state.actors[mgrNpc]) changes.push({ op: 'actor.condition', id: mgrNpc, condition: 'busy', remove: true })
    }
    const plan = weekPlan(k, state, dropManager ? withoutManager(b) : b, week)
    const upkeepLine = lines.find((l) => l.owner === 'home' && l.id === upkeepLineId(b))
    const unpaid = !!upkeepLine && (upkeepLine.unpaid > 0 || upkeepLine.skipped === true)
    const last: ShopLast = plan.operating
      ? {
        week, result: unpaid ? 'closed' : plan.degree!, ...(unpaid ? { closed: 'upkeep' as const } : {}), ...(plan.by ? { by: plan.by } : {}),
        ...(plan.roll ? { natural: plan.roll.natural, total: plan.roll.total, dc: plan.roll.dc } : {}), income: plan.gross, upkeep: plan.upkeep,
      }
      : { week, result: 'closed', closed: 'no_manager', income: 0, upkeep: 0 }
    if (plan.operating && plan.roll) rolled = true
    edits.push((h) => {
      const row = h.bases[b.id]?.store
      if (!row) return
      row.week = { minutes: 0 }
      row.last = last
      if (dropManager) delete row.manager
    })
    // 名冊上的店長每週一重新給 busy（away 沒裝、或別的功能拿掉了也補回去）
    if (!dropManager && mgrNpc && state.actors[mgrNpc]) changes.push(busyChange(mgrNpc))
    if (!plan.operating || unpaid || !kind) continue
    // 附帶
    const who = { pc: state.pc ?? undefined, manager: !dropManager ? mgrNpc : undefined, guest: guestOf(state, `shop.weekly/${b.id}/${week}`) }
    for (const w of kind.weekly ?? []) {
      if (w.unless && holds(k, state, w.unless)) continue
      if (w.chance !== undefined && !deriveRng(state.rng, `shop.weekly/${b.id}/${week}/${w.id}`).chance(w.chance)) continue
      changes.push(...resolveTemplates(k, state, w.effects, who, changes).changes)
    }
    if (plan.degree === 'fumble') changes.push({ op: TROUBLE_OP, base: b.id, kind: b.store!.kind, week, district: b.district } as Change)
  }
  if (rolled) changes.push({ op: 'rng', advance: 1 })
  return {
    apply(h) {
      for (const e of edits) e(h)
      return edits.length > 0
    },
    changes,
  }
}

/** 帳單那一份結完之後，有店出了大事（大失敗的那一週）：另接一份很短的報告帶觸發點 shop_trouble（away 的 away_trouble 同一個做法）。 */
export function troubleDraft(k: Kernel, state: GameState, changes: readonly Change[]): ReportDraft | null {
  const rows = changes.filter((c) => c.op === TROUBLE_OP) as Array<Change & { base: string; kind: string; week: number; district: string }>
  if (rows.length === 0) return null
  const text = rows.map((r) => `${shopKindOf(k, r.kind)?.name ?? r.kind}這一週大失敗，出了狀況。`).join('')
  const triggers: ReportTrigger[] = rows.map((r) => ({ point: TROUBLE_POINT, where: { base: r.base, kind: r.kind, shop: r.kind, district: r.district } }))
  return draftOf(state, TROUBLE_ACTION, [], 'trouble', text, { triggers, data: { bases: rows.map((r) => r.base) } })
}

// ---- 診所沒有執照：市警的上門 ----

/** 這一處算上門機率時，某個勢力的敵對值視同加幾：黑診所（沒有旗標 clinic_license）的市警。 */
export function visitBonusOf(k: Cx, state: Pick<GameState, 'flags'>, b: Pick<Base, 'store'>, faction: string): number {
  if (faction !== POLICE || b.store?.kind !== 'clinic') return 0
  const license = state.flags[FLAG_LICENSE]
  return license === undefined || license === false ? shopRules(k).black_clinic : 0
}

// ---- 住戶名額 ----

/** 這一處額外的住戶名額：有店面 +2（home_rule.shop.resident_extra）。 */
export const extraResidents = (k: Cx, b: Pick<Base, 'store'>): number => (b.store ? shopRules(k).resident_extra : 0)

// ---- 階段 ----

/** 累計時數與條件到了第幾階段（從 0 起算；內容篩選關掉的階段與之後的都不算）。 */
export function stageOf(k: Kernel, state: GameState, kind: ShopKindEntry, minutes: number): number {
  let at = 0
  for (let i = 1; i < kind.stages.length; i++) {
    const s = kind.stages[i]!
    if (s.tags && !tagsAllowed(state.rules, s.tags)) break
    if (!s.need || minutes < s.need.hours * 60) break
    const extra = s.need.extra === undefined ? [] : Array.isArray(s.need.extra) ? s.need.extra : [s.need.extra]
    if (!extra.every((c) => holds(k, state, c))) break
    at = i
  }
  return at
}

export interface StageView {
  number: number
  name: string
  reached: boolean
  current: boolean
  /** 怎麼升上來（第一階段是 null） */
  need: { hours: { have: number; need: number; ok: boolean }; extra: boolean | null } | null
  hidden: boolean
}

function stageViews(k: Kernel, state: GameState, kind: ShopKindEntry, row: ShopRow): StageView[] {
  return kind.stages.map((s: ShopStage, i) => {
    const extra = s.need?.extra === undefined ? null : (Array.isArray(s.need.extra) ? s.need.extra : [s.need.extra]).every((c) => holds(k, state, c))
    return {
      number: i + 1, name: s.name, reached: i <= row.stage, current: i === row.stage, hidden: !!s.tags && !tagsAllowed(state.rules, s.tags),
      need: s.need ? { hours: { have: Math.floor(row.minutes_total / 60), need: s.need.hours, ok: row.minutes_total >= s.need.hours * 60 }, extra } : null,
    }
  })
}

// ---- 在自己的店工作 ----

export interface ShiftOpts {
  base?: string
  /** 帶一個名冊上的人一起顧店（NPC 的 id；M7-economy-gaps） */
  with?: string
}

/** 這一班現在能不能做（和做什麼無關）；能是 null。 */
export function shopShiftBlock(k: Kernel, state: GameState, hours: number, o: ShiftOpts = {}): string | null {
  if (!state.pc || !state.actors[state.pc]) return '還沒有主角。'
  const rules = shopRules(k)
  if (!Number.isInteger(hours) || !rules.hours.includes(hours)) return `在自己的店工作一次只能選 ${rules.hours.join('、')} 小時。`
  const act = activityBlock(k, state, SHIFT_ACTION)
  if (act) return act
  const b = ownShopHere(k, state, undefined, o.base)
  if (!b) return '你不在自己的店裡（要站在店面的一樓，或那個住處的門口）。'
  if (b.locked) return '門鎖被換掉了，付清欠的房租才進得了店。'
  if (!shopKindOf(k, b.store!.kind)) return `${b.store!.kind}這種店面的資料找不到。`
  if (o.with !== undefined) {
    const why = shopPartnerBlocks(k, state, o.with)
    if (why.length > 0) return why[0]!
  }
  return null
}

interface Drawn {
  reward: ShopReward
  changes: Change[]
  lines: string[]
}

/**
 * 每班的獎勵：一班只擲一次，每一項（效果有人註冊的）佔一段機率；機率 = 項目的機率 × 階段的倍率 × 時數比例 × 成功程度的倍率，加起來超過 1 就等比例縮到 1。
 * 沒擲中、或擲中的那一項解不出變更（效果沒有人註冊、角色換不出來）是 null。
 */
function drawReward(k: Kernel, state: GameState, b: Base, kind: ShopKindEntry, stage: number, hours: number, degree: Degree, purpose: string, tail: Change[]): Drawn | null {
  const rules = shopRules(k)
  const stageMult = rules.stage_mult[stage] ?? rules.stage_mult[rules.stage_mult.length - 1] ?? 1
  const who = { pc: state.pc ?? undefined, manager: b.store?.manager, guest: guestOf(state, purpose) }
  const usable = (kind.rewards ?? []).filter((r) => tagsAllowed(state.rules, r.tags)).map((r) => ({ r, res: resolveTemplates(k, state, r.effects, who, tail) })).filter((x) => x.res.changes.length > 0)
  if (usable.length === 0) return null
  const ps = usable.map((x) => x.r.chance * stageMult * (hours / rules.shift_hours) * rules.degree_reward[degree])
  const total = ps.reduce((n, p) => n + p, 0)
  const scale = total > 1 ? 1 / total : 1
  const u = deriveRng(state.rng, `${purpose}/reward`).next()
  let acc = 0
  for (let i = 0; i < usable.length; i++) {
    acc += ps[i]! * scale
    if (u < acc) return { reward: usable[i]!.r, changes: usable[i]!.res.changes, lines: usable[i]!.res.lines }
  }
  return null
}

/** 在自己的店工作 hours 小時（2、4、6、8）：時間過、擲一次經營的檢定、這一週與累計的時數加上去、擲一次獎勵、可能升階；報告 shop.shift 帶觸發點 work（where.own_shop 是種類）。 */
export function workShift(k: Kernel, state: GameState, hours: number, o: ShiftOpts = {}): ReportDraft {
  const block = shopShiftBlock(k, state, hours, o)
  if (block) throw new ActionBlocked(block)
  const here = ownShopHere(k, state, undefined, o.base)!
  const h = readHome(state)
  const b = h.bases[here.id]!
  const row = b.store!
  const kind = shopKindOf(k, row.kind)!
  const rules = shopRules(k)
  const pc = state.pc!
  const minutes = hours * 60
  const purpose = `shop.shift/${b.id}/${toMinutes(state.time)}/${row.minutes_total}`
  const roll = rollManagement(k, state, kind, pc, purpose, dcFor(rules.dc, state.rules))
  const changes: Change[] = [{ op: 'time', minutes }]
  const lines: string[] = []

  const partner = o.with !== undefined ? shopPartnerShift(k, state, o.with, hours, row.kind) : null
  if (partner) changes.push(...partner.changes)

  const drawn = drawReward(k, state, b, kind, row.stage, hours, roll.degree, purpose, changes)
  if (drawn) {
    changes.push(...drawn.changes)
    lines.push(endSentence(`${drawn.reward.name}${drawn.lines.length > 0 ? `：${drawn.lines.join('、')}` : ''}`))
  }

  const before = row.stage
  row.week.minutes += minutes
  row.minutes_total += minutes
  const after = Math.max(before, stageOf(k, state, kind, row.minutes_total))
  row.stage = after
  if (after > before) lines.push(`${placeOf(k, b)}的${kind.name}升到了第 ${after + 1} 階：「${kind.stages[after]!.name}」。`)
  changes.push(writeHome(h), { op: 'rng', advance: 1 })

  const loc = state.location
  const where: Record<string, unknown> = {
    ...(loc.district ? { district: loc.district } : {}), ...(loc.block ? { block: loc.block } : {}), ...(loc.facility ? { facility: loc.facility } : {}),
    own_shop: row.kind, stage: String(after + 1), job: `shop:${row.kind}`,
  }
  const week = shiftsOf(k, row)
  const head = `你在${placeOf(k, b)}的${kind.name}顧了 ${hours} 小時的店（${DEGREE_TEXT[roll.degree]}）`
  if (partner) lines.push(...partner.lines)
  const text = joinSentences([head, ...lines, ...(week > 0 ? [`這一週你在店裡待滿了 ${week} 班，營收 +${Math.round(Math.min(rules.shift_bonus_max, week * rules.shift_bonus) * 100)}%`] : [])])
  const beats: TimelineBeat[] = [
    { layer: 'meat', actor: pc, text: `${head}。`, tag: SHIFT_ACTION, data: { base: b.id, kind: row.kind, hours, degree: roll.degree, stage: after + 1, ...(drawn ? { reward: drawn.reward.id } : {}) } },
    { layer: 'meat', actor: pc, text: `${DEGREE_TEXT[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'shop.roll', data: { kind: row.kind, degree: roll.degree } },
    ...lines.filter((l) => !partner?.lines.includes(l)).map((l): TimelineBeat => ({ layer: 'meat', actor: pc, text: l, tag: 'shop.reward' })),
    ...(partner ? partner.beats : []),
  ]
  const draft = draftOf(state, SHIFT_ACTION, changes, roll.degree, text, { beats, triggers: [{ point: WORK_POINT, where }], data: { base: b.id, kind: row.kind, hours, ...(partner ? { with: partner.data } : {}) } })
  return { ...draft, narration: { results: [`${head}。`, ...lines] } }
}

// ---- 檢視 ----

export interface ShopView {
  base: string
  place: string
  kind: string
  name: string
  /** 清醒的店（內容篩選關掉了失憶的那種） */
  awake: boolean
  stage: { index: number; name: string; stages: StageView[] }
  manager: ManagerInfo
  /** 主角這一週待了幾分鐘、待滿幾班、營收加成 */
  week: { minutes: number; shifts: number; bonus: number; pc_rolls: boolean }
  minutes_total: number
  /** 這一週的預估：式子的每一項（照「成功」算），與四種結果各是多少 */
  estimate: { plan: WeekPlan; by_degree: Record<Degree, { gross: number; net: number }>; roll: { by: 'pc' | 'manager' | 'hired'; actor?: string; skill?: string; dc: number; bonus: number; chances: Record<Degree, number> } | null }
  weekly: Array<{ id: string; text?: string; chance: number; skipped: boolean }>
  rewards: Array<{ id: string; name: string; chance: number }>
  franchise: boolean
  /** 加盟抽幾成營收（home_rule.shop.franchise_cut；畫面的「抽三成」讀它，不自己寫死） */
  franchise_cut: number
  unlicensed: boolean
  last: ShopLast | null
  hours: number[]
  /** 名冊上的人，現在帶不帶得了去顧店（M7-economy-gaps） */
  partners: ShopPartnerView[]
  can: { shift: string | null; close: string | null }
}

/** 店面的畫面資料；不寫 base 是人所在的那一處或家。沒有店是 null。 */
export function shopView(k: Kernel, state: GameState, base?: string): ShopView | null {
  const b = pickShopBase(state, base)
  const row = b?.store
  const kind = row ? shopKindOf(k, row.kind) : undefined
  if (!b || !row || !kind) return null
  const rules = shopRules(k)
  const mgr = managerOf(k, state, b)
  const plan = weekPlan(k, state, b, 0, { degree: 'success' })
  const shifts = shiftsOf(k, row)
  const by_degree = Object.fromEntries(DEGREES.map((d) => {
    const p = weekPlan(k, state, b, 0, { degree: d })
    return [d, { gross: p.operating ? p.gross : 0, net: p.operating ? p.net : 0 }]
  })) as Record<Degree, { gross: number; net: number }>
  const by: 'pc' | 'manager' | 'hired' | null = shifts >= 1 ? 'pc' : mgr.ok ? (mgr.kind === 'roster' ? 'manager' : 'hired') : null
  const actor = by === 'pc' ? state.pc ?? undefined : mgr.npc
  const dc = dcFor(rules.dc, state.rules)
  const bonusInfo = actor ? bonusOf(k, state, kind, actor) : by === 'hired' ? { bonus: rules.hired_bonus } : null
  const stageMult = rules.stage_mult[row.stage] ?? 1
  return {
    base: b.id, place: placeOf(k, b), kind: kind.id, name: kind.name, awake: row.awake === true,
    stage: { index: row.stage, name: kind.stages[row.stage]?.name ?? '', stages: stageViews(k, state, kind, row) }, manager: mgr,
    week: { minutes: row.week.minutes, shifts, bonus: plan.bonus, pc_rolls: shifts >= 1 }, minutes_total: row.minutes_total,
    estimate: {
      plan, by_degree,
      roll: by && bonusInfo ? { by, ...(actor ? { actor } : {}), ...(bonusInfo.skill ? { skill: bonusInfo.skill } : {}), dc, bonus: bonusInfo.bonus, chances: chancesOf(bonusInfo.bonus, dc) } : null,
    },
    weekly: (kind.weekly ?? []).map((w) => ({ id: w.id, ...(w.text ? { text: w.text } : {}), chance: w.chance ?? 1, skipped: !!w.unless && holds(k, state, w.unless) })),
    rewards: (kind.rewards ?? []).map((r) => ({ id: r.id, name: r.name, chance: Math.min(1, r.chance * stageMult) })),
    franchise: plan.franchise, franchise_cut: rules.franchise_cut, unlicensed: kind.id === 'clinic' && visitBonusOf(k, state, b, POLICE) > 0, last: row.last ?? null, hours: [...rules.hours], partners: shopPartnerViews(k, state),
    can: { shift: shopShiftBlock(k, state, rules.hours[0] ?? 2, { base: b.id }), close: closeShopBlock(k, state, b.id) },
  }
}

/** 站在店裡時能選的班（2、4、6、8 小時）。 */
export const shiftHours = (k: Cx): number[] => [...shopRules(k).hours]

/** 內容 districts 的名字（給畫面）。 */
export const kindDistricts = (k: Cx, kind: Pick<ShopKindEntry, 'districts'>): string[] | null => (kind.districts ? kind.districts.map((d) => districtName(k, d)) : null)
