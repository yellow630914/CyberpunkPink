// L6 功能 vehicles：載具（dev/work/M7-vehicles.md；dev/adr/0024 D8；DECISIONS 2026-12-04 Q11、M7 第二、三批裁決）。
// 玩家自己的車做五件事：快速旅行（開到城裡的一個街區）、後車廂（臨時的倉庫）、叫進戰鬥當掩體（編隊）、被打爛要修（暫定，Q29）、改裝（詞綴式，每台最多 3 個）。
// 隨時叫得到自己的車：沒有停車位置、叫車費、拖車、養車費。沒有「買二手」：二手車店只是另一筆 vehicle_shop，賣另外幾筆資料。
//
// 接上核心的地方：
//   內容  vehicle（型號）、vehicle_mod（改裝的詞綴）、vehicle_shop（車店：id 就是設施種類的 id）、vehicle_rule（規則表，overridable，id default）
//   存檔  state.ext.vehicles：{ seq, active?, owned: [{ uid, id, since, cargo, mods, wrecked? }] }（讀的時候夾值；readVehicles）
//   變更  vehicle.add（得到一台，uid 在套用時發）、vehicle.wreck（標成打爛，戰後的報告用）；其餘寫存檔經核心的 ext 變更（照 home 的寫法）
//   報告  vehicle.buy、vehicle.sell、vehicle.pick、vehicle.repair、vehicle.mod、vehicle.drive（出發與抵達各一份）、vehicle.stash（system）
//   觸發點 vehicle_drive（where: phase 是 depart 或 arrive、class、district、block）
//   條件  vehicle_owned { class? }（有一台資料還在的車；打爛的也算）、has_vehicle（現在開的那一台資料還在、沒打爛、載得下機甲；mech 的「放上車」問它）
//   效果  vehicle_grant { id }（ai: false）
//   被動  k.passives.register 來源 gear（0km-W10）：主角擁有的每一台載具（打爛的也算，同條件 vehicle_owned；使用者 2026-12-18「夜櫻擁有就算」），它的 effects（夜櫻：在櫻町表演與威嚇 +1）；同一款的幾台（新車與二手）用同一個 best，不疊
//   掛點  summons.vehicle（回答：主角學會編隊、現在開的那一台資料還在而且沒打爛、浮空車不在室內 → { ref: uid, name, hp: 掩體耐久, on_call? }）、
//         summons.vehicle_end（回答：叫進來的那一台打爛了 → vehicle.wreck 與一行字）；兩個掛點由 summons 宣告，這裡不 import summons。
// 不讀別的功能的 state.ext。

import type { Condition, Effect, Feature, GameState, Kernel, PassiveEffect } from '../../core'
import { ContentError, clone, indoorHere, isSafeInt, passiveProblems } from '../../core'
import { answerCreation, originVehicleProblems } from './creation'
import { DRIVE_POINT, drive, driveArrival, driveBlock, driveQuote, driveTargets } from './drive'
import { buyBlock, buyDraft, modBlock, modDraft, modPrice, pickBlock, pickDraft, repairBlock, repairDraft, repairHere, sellBlock, sellDraft, shopHere } from './shop'
import { stashBlock, stashDraft, stashView } from './stash'
import { vehiclesView } from './view'
import {
  CLASS_NAME, CLASS_SET, DEFAULT_VEHICLE_RULE, EXT, MOD_EFFECT_KEYS, MOD_KIND, OLD_FIELDS, OWNER, RULE_KIND, SHOP_KIND, VEHICLE_KIND,
  activeOf, mechCarryOf, modProblems, modSlotsOf, readVehicles, ruleOf, ruleProblems, shopProblems, specOf, vehicleEntry, vehicleProblems,
} from './model'
import type { VehicleClass, VehicleEntry, VehicleModEntry, VehicleShopEntry } from './model'

export {
  CLASS_NAME, DEFAULT_VEHICLE_RULE, activeOf, modSlotsOf, readVehicles, specOf, vehicleEntry,
  buyBlock, buyDraft, sellBlock, sellDraft, pickBlock, pickDraft, repairBlock, repairDraft, modBlock, modDraft, modPrice, repairHere, shopHere,
  stashBlock, stashDraft, stashView, drive, driveArrival, driveBlock, driveQuote, driveTargets, vehiclesView, DRIVE_POINT,
}
export type { OwnedVehicle, VehicleStore, VehicleRule, VehicleEntry, VehicleModEntry, VehicleShopEntry, Spec } from './model'
export type { ModInput } from './shop'
export type { StashInput } from './stash'
export type { DriveGroup, DriveQuote, DriveTarget } from './drive'
export type { OwnedView, ShopModView, ShopVehicleView, VehiclesView } from './view'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isRecordLike = (v: unknown): boolean => typeof v === 'object' && v !== null && !Array.isArray(v)

/** summons 宣告的兩個掛點問的事（這裡不 import summons；格式照 dev/work/M7-vehicles.md 第 9 項）。 */
interface CallQuery { state: GameState; actor: string }
interface EndQuery { state: GameState; actor: string; ref: string; wrecked: boolean }

/** 這個人這一場叫得來哪一台車：主角、學會編隊、現在開的那一台資料還在、沒打爛；浮空車只有室外叫得進來。 */
function callAnswer(k: Kernel, q: CallQuery): { ref: string; name: string; hp: number; on_call?: Array<Record<string, unknown>> } | undefined {
  const { state, actor } = q
  if (!state.pc || actor !== state.pc) return undefined
  if (k.conditions.kinds().includes('ability') && !k.conditions.test({ kind: 'ability', id: ruleOf(k).call_ability, who: actor }, { state, actor, stats: k.stats, timeRules: k.timeRules })) return undefined
  const o = activeOf(k, readVehicles(state, modSlotsOf(k)))
  const v = o ? vehicleEntry(k, o.id) : undefined
  if (!o || !v || o.wrecked) return undefined
  if (v.class === 'hover' && indoorHere(k, state)) return undefined
  return { ref: o.uid, name: v.name, hp: specOf(k, o).cover, ...(v.on_call?.length ? { on_call: clone(v.on_call) } : {}) }
}

/** 主角身上算數的載具被動：擁有、資料還在的每一台（打爛的也算），它的 effects。同款的幾台資料寫同一個 best（例 vehicle:yozakura），正的只留最大的一筆。 */
function vehiclePassives(k: Kernel, state: GameState, actor: string): PassiveEffect[] {
  if (!state.pc || actor !== state.pc || !k.content.hasKind(VEHICLE_KIND)) return []
  const out: PassiveEffect[] = []
  for (const o of readVehicles(state, modSlotsOf(k)).owned) {
    const v = vehicleEntry(k, o.id)
    if (v?.effects?.length) out.push(...(clone(v.effects) as unknown as PassiveEffect[]).map((e) => ({ label: v.name, ...e })))
  }
  return out
}

interface GrantEffect extends Effect { id: string }

export const vehiclesFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    // 開車過去走移動那一條（M7-quiet-moves）：出發那一份沒換地方不寫，抵達新的街區才寫一段（本來每一份都寫）
    k.chainRoutes.route({ action: 'vehicle.drive', chain: 'move', owner: OWNER })

    // ---- 內容 ----
    k.content.defineKind<VehicleEntry>({ kind: VEHICLE_KIND, owner: OWNER, validate: vehicleProblems })
    k.content.defineKind<VehicleModEntry>({ kind: MOD_KIND, owner: OWNER, validate: modProblems })
    k.content.defineKind<VehicleShopEntry>({
      kind: SHOP_KIND, owner: OWNER, validate: shopProblems,
      refs: (e) => [...(e.sells ?? []).map((id): [string, string] => [VEHICLE_KIND, id]), ...(e.mods ?? []).map((id): [string, string] => [MOD_KIND, id])],
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: (e) => ruleProblems(k, e) })

    // ---- 被動：擁有的載具給的加成（夜櫻；0km-W10） ----
    k.passives.register(OWNER, 'gear', (state, actor) => vehiclePassives(k, state, actor), '載具')

    // ---- 變更 ----
    k.changes.register<{ op: string; id: string; since: number }>({
      op: 'vehicle.add', owner: OWNER,
      validate: (_s, c) => [...(isText(c.id) ? [] : ['id 要是型號的 id']), ...(isSafeInt(c.since) && c.since >= 0 ? [] : ['since 要是 0 以上的整數'])],
      apply(state, c) {
        const s = readVehicles(state, modSlotsOf(k))
        const uid = `v${s.seq + 1}`
        s.seq += 1
        s.owned.push({ uid, id: c.id, since: c.since, cargo: [], mods: [] })
        if (!s.active) s.active = uid
        state.ext[EXT] = JSON.parse(JSON.stringify(s)) as Record<string, unknown>
      },
      describe: (c) => `得到一台車：${vehicleEntry(k, c.id)?.name ?? c.id}`,
    })
    k.changes.register<{ op: string; uid: string }>({
      op: 'vehicle.wreck', owner: OWNER,
      validate: (_s, c) => (isText(c.uid) ? [] : ['uid 要是車的 uid']),
      apply(state, c) {
        const s = readVehicles(state, modSlotsOf(k))
        const o = s.owned.find((x) => x.uid === c.uid)
        if (!o) return
        o.wrecked = true
        state.ext[EXT] = JSON.parse(JSON.stringify(s)) as Record<string, unknown>
      },
      // 寫車的型號名稱（待修 0al）：找不到這台或型號查不到退回 uid
      describe(c, s) {
        const o = readVehicles(s, modSlotsOf(k)).owned.find((x) => x.uid === c.uid)
        return `車打爛了：${(o ? vehicleEntry(k, o.id)?.name : undefined) ?? c.uid}`
      },
    })

    // ---- 條件 ----
    k.conditions.register<Condition & { class?: string }>({
      kind: 'vehicle_owned', owner: OWNER,
      validate: (raw) => (raw.class === undefined || (typeof raw.class === 'string' && CLASS_SET.includes(raw.class)) ? [] : ['class 要是 motorcycle、car、hover 其中一類']),
      test: (c, { state }) => readVehicles(state, modSlotsOf(k)).owned.some((o) => {
        const v = vehicleEntry(k, o.id)
        return !!v && (c.class === undefined || v.class === c.class)
      }),
      describe: (c) => (c.class === undefined ? '要有一台車' : `要有一台${CLASS_NAME[c.class as VehicleClass]}`),
    })
    k.conditions.register<Condition>({
      kind: 'has_vehicle', owner: OWNER, validate: () => [],
      test(_c, { state }) {
        const o = activeOf(k, readVehicles(state, modSlotsOf(k)))
        const v = o ? vehicleEntry(k, o.id) : undefined
        return !!o && !!v && !o.wrecked && mechCarryOf(v)
      },
      describe: () => '有一台載得下機甲的車',
    })

    // ---- 效果 ----
    k.effects.register<GrantEffect>({
      kind: 'vehicle_grant', owner: OWNER, ai: false,
      validate: (raw, ctx) => [
        ...Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && f !== 'id').map((f) => `${f}：沒有這個欄位（可以寫：id）`),
        ...(!isText(raw.id) ? ['id 要是型號的 id'] : ctx.content.hasKind(VEHICLE_KIND) && ctx.content.has(VEHICLE_KIND, raw.id) ? [] : [`沒有 ${String(raw.id)} 這款車`]),
      ],
      toChanges: (e, ctx) => [{ op: 'vehicle.add', id: e.id, since: ctx.state.time.day }],
      describe: (e) => `得到一台車：${vehicleEntry(k, e.id)?.name ?? e.id}`,
    })

    // ---- 掛點：summons 問、vehicles 回答（掛點由 summons 宣告；兩個功能不互相 import，這裡不靠型別認它） ----
    const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    // 建角：出身開局就有的那一台（creation.ts）
    on('creation.step', OWNER, ((q: Parameters<typeof answerCreation>[1]) => answerCreation(k, q)) as (payload: never) => unknown)
    on('summons.vehicle', OWNER, ((q: CallQuery) => callAnswer(k, q)) as (payload: never) => unknown)
    on('summons.vehicle_end', OWNER, ((q: EndQuery) => {
      if (!q.wrecked) return undefined
      const o = readVehicles(q.state, modSlotsOf(k)).owned.find((x) => x.uid === q.ref)
      if (!o) return undefined
      return { changes: [{ op: 'vehicle.wreck', uid: o.uid }], lines: [`${vehicleEntry(k, o.id)?.name ?? o.id}被打爛了，修好之前不能開，也叫不來。`] }
    }) as (payload: never) => unknown)
  },

  ready(kernel) {
    const k = kernel as Kernel
    if (!k.content.hasKind(VEHICLE_KIND)) return
    // 載具的效果：戰鬥效果的種類與被動效果的條件要等功能都裝好才查得出（0km-W10）
    const problems: string[] = originVehicleProblems(k)
    for (const v of k.content.list<VehicleEntry>(VEHICLE_KIND)) {
      if (Array.isArray(v.on_call) && v.on_call.every(isRecordLike)) problems.push(...k.battle.effectProblems(v.on_call).map((m) => `${VEHICLE_KIND}/${v.id}：on_call：${m}`))
      if (Array.isArray(v.effects) && v.effects.every(isRecordLike)) problems.push(...passiveProblems(k, v.effects, 'effects', 'gear').map((m) => `${VEHICLE_KIND}/${v.id}：${m}`))
    }
    if (problems.length) throw new ContentError(problems)
  },

  warnings(kernel) {
    const k = kernel as Kernel
    const out: string[] = []
    if (k.content.hasKind(VEHICLE_KIND)) {
      for (const v of k.content.list<VehicleEntry>(VEHICLE_KIND)) {
        const raw = v as unknown as Record<string, unknown>
        for (const [field, why] of Object.entries(OLD_FIELDS)) if (raw[field] !== undefined) out.push(`${VEHICLE_KIND}/${v.id}：${field} 不用了，${why}。`)
      }
    }
    if (k.content.hasKind(MOD_KIND)) {
      for (const m of k.content.list<VehicleModEntry>(MOD_KIND)) {
        const extra = Object.keys(m.effect).filter((key) => !(MOD_EFFECT_KEYS as readonly string[]).includes(key))
        if (extra.length) out.push(`${MOD_KIND}/${m.id}：effect 的 ${extra.join('、')} 引擎不認得，不會有任何效果（可以寫：${MOD_EFFECT_KEYS.join('、')}）。`)
      }
    }
    return out
  },
}
