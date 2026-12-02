// L6 功能：家園的第一塊——住處（DOWNTIME 7.1～7.3 節、7.4 節的前三條、第 5、8、9 節；FIXER 第 9 節；UI 第 12 節；dev/adr/0020 第十節、V46、V47、D6；dev/work/M5-home-base.md）。
//
// 接手 rest 的住處：租、退、房租、欠繳與換鎖、開局送的住處；擴成「一個家加最多兩處安全屋」，加上買斷、押金、搬家、升級與工期、改裝五種；
// 進門時把家開成一張格子地圖的實例、出門時關掉。家具、住戶、店面在後三張（M5-home-furnish、M5-home-people、M5-shop）。
//
// 接上核心的地方：
//   內容  residence（從 rest 接手，多了 max_level、buy、conceal、comfort、pay、requires、shop_ok、garage、layouts）、home_rule（id: default，規則表）、home_mod（五種改裝，規則表）；
//         讀：block、district（price_mult）、special_map（版面，kind 要是 home）
//   條件  has_home（有任何一處）、at_home { level_min?, use?, base? }（站在自己住處的設施上、或在那一處的地圖裡；不寫 base 是任何一處、'main' 只認家；
//         level_min 看人所在那一處的等級；use 這一張先收格式、一律不成立）、home_level { min?, max? }（家的等級）、home_locked（人所在的那一處門鎖被換掉了；rest 用它灰掉「睡在家」）。
//         都是唯讀的純函式（M4 的契約會在推演的狀態上問）；都有 describe
//   掛點  bill.collect（每一處一項：家叫 rent、安全屋叫 rent:<id>；買斷的是管理費）、bill.settled（沒付成就累計欠繳週數，欠到 lock_weeks 週門鎖被換掉，付清才開）：
//         宣告在 features/bills，這裡只掛處理函式；
//   掛鉤  game.new（內容裡有 start 的住處，主角一開始就租著它、不收押金）、save.loaded（舊存檔的 ext.rest.home 搬成一個家，搬完清掉）、time.passed（工期到了：發 home.built）
//   格子  usesOf：人站在自己住處的設施上（而且那一級畫了版面）列「回家」（鎖著的灰掉）；在家的地圖上站在大門列「出門」
//   狀態  state.ext.home：{ bases: Record<id, Base>, main, seq, inside }（形狀見 model.ts；只經由報告裡的 ext 變更寫）
// 報告：kind downtime 的 home.rent、home.leave、home.move、home.upgrade、home.enter、home.exit、home.built、home.arrears；kind deal 的 home.buy、home.sell、home.mod。觸發點 home（進門）。
// 對外：rentDraft（rent）、leaveDraft（leave）、buyDraft（buy）、sellDraft（sell）、setMainDraft（setMain）、upgradeDraft（upgrade）、addModDraft（addMod）、enterDraft（enter）、exitDraft（exit）、
//       payArrearsDraft（payArrears）與各自的 …Block；homeView、listings、readHome、mainBase、homeOf、depositOf、residencePools、standingAt、concealOf、homeRules、layoutProblems。

import type { Change, Condition, ConditionCtx, ContentEntry, Feature, GridUse, Kernel, ReportDraft } from '../../core'
import { ContentError, isHomeMapKind, isRecord, isSafeInt, toMinutes } from '../../core'
import { enterBlock, exitBlock, swapChanges } from './enter'
import { layoutProblems } from './layouts'
import type { ResidenceEntry } from './model'
import {
  BLOCK_KIND, EXT, LEGACY_FIELD, LEGACY_SLOT, MOD_KIND, OWNER, RESIDENCE_KIND, RULE_KIND, basesHere, blankHome, isText, layoutOf, modEntry, modProblems, orderedBases, readHome,
  residenceEntry, residenceProblems, ruleProblems, writeHome, nowOf,
} from './model'
import { draftOf, finishedBases, newBase, rentLines, rentSettled } from './ops'

export { addModBlock, addModDraft, arrearsOwed, buyBlock, buyDraft, leaveBlock, leaveDraft, payArrearsBlock, payArrearsDraft, rentBlock, rentDraft, sellBlock, sellDraft, setMainBlock, setMainDraft, upgradeBlock, upgradeCostOf, upgradeDraft } from './ops'
export { rentDraft as rent, leaveDraft as leave, buyDraft as buy, sellDraft as sell, setMainDraft as setMain, upgradeDraft as upgrade, addModDraft as addMod, payArrearsDraft as payArrears } from './ops'
export type { BuyOpts, ModOpts, MoveOpts, RentOpts, UpgradeOpts } from './ops'
export { enterBlock, enterDraft, exitBlock, exitDraft, insideOf } from './enter'
export { enterDraft as enter, exitDraft as exit } from './enter'
export { layoutProblems } from './layouts'
export { homeView, listings } from './view'
export type { BaseView, Listing } from './view'
export {
  DEFAULT_HOME_RULES, DEFAULT_MODS, basesHere, buyPriceOf, concealOf, depositOf, homeOf, homeRules, layoutOf, legacyHome, mainBase, maxLevelOf, modTable, payKindOf, priceMultOf, readHome,
  residencePools, standingAt, weeklyCharge,
} from './model'
export type { Base, Construction, HomeInside, HomeRules, HomeState, LegacyHome, Level, ModEntry, PayKind, Pool, ResidenceEntry } from './model'

const isLevel = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3

/** 舊存檔的搬家：ext.rest.home 有東西而 ext.home 還沒有，把那一處搬成一個家（等級、押金、欠繳、鎖照舊），並把舊的欄位清成 null。 */
function migrateLegacy(k: Kernel, state: { ext: Record<string, unknown> }): Change[] | undefined {
  const { ext } = state
  if (ext[EXT] !== undefined) return undefined
  const slot = ext[LEGACY_SLOT]
  if (!isRecord(slot)) return undefined
  const old = slot[LEGACY_FIELD]
  if (!isRecord(old) || !isText(old.id)) return undefined
  const r = residenceEntry(k, old.id)
  if (!r) return undefined
  const h = blankHome()
  h.bases[r.id] = newBase(r, {
    home: true, deposit: isSafeInt(old.deposit) && old.deposit > 0 ? old.deposit : 0, pool: old.pool === 'cash' ? 'cash' : 'cred',
    arrears: isSafeInt(old.arrears) && old.arrears > 0 ? old.arrears : 0, locked: old.locked === true,
  })
  h.main = r.id
  return [writeHome(h), { op: 'ext', key: LEGACY_SLOT, value: { ...slot, [LEGACY_FIELD]: null } }]
}

export const homeFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind<ResidenceEntry>({
      kind: RESIDENCE_KIND, owner: OWNER,
      validate: (e) => [...residenceProblems(e), ...(isRecord(e.requires) ? k.conditions.validate(e.requires, 'requires') : [])],
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: MOD_KIND, owner: OWNER, overridable: true, validate: modProblems })

    // ---- 條件（都是唯讀的純函式） ----
    k.conditions.register<Condition>({
      kind: 'has_home', owner: OWNER, validate: () => [],
      test: (_c, { state }: ConditionCtx) => Object.keys(readHome(state).bases).length > 0,
      describe: () => '要有自己的住處',
    })
    // at_home：人站在自己住處的設施上、或在那一處的地圖裡；不寫 base 是任何一處（家或安全屋），'main' 只認家，寫某一處的 id 只認那一處。
    // level_min（選填）是「人所在的那一處」的等級至少多少（組裝要有工作台的二級以上；M4）；use 先收格式、一律不成立（房間的用途是 M5-home-furnish 的事）
    k.conditions.register<Condition & { level_min?: number; use?: string; base?: string }>({
      kind: 'at_home', owner: OWNER,
      validate: (raw) => [
        ...(raw.level_min === undefined || isLevel(raw.level_min) ? [] : ['level_min 要是 0～3 的整數']),
        ...(raw.use === undefined || isText(raw.use) ? [] : ['use 要是房間用途的 id']),
        ...(raw.base === undefined || isText(raw.base) ? [] : ["base 要是住處的 id 或 'main'"]),
      ],
      test(c, { state }: ConditionCtx) {
        if (c.use !== undefined) return false
        const here = basesHere(state)
        const main = readHome(state).main
        const cands = c.base === undefined ? here : here.filter((b) => (c.base === 'main' ? b.id === main : b.id === c.base))
        return cands.some((b) => c.level_min === undefined || b.level >= c.level_min)
      },
      describe: (c) => `要在自己的${c.base === 'main' ? '家' : '住處'}${c.level_min !== undefined && c.level_min > 0 ? `（${c.level_min} 級以上）` : ''}`,
    })
    k.conditions.register<Condition & { min?: number; max?: number }>({
      kind: 'home_level', owner: OWNER,
      validate: (raw) => [
        ...(raw.min === undefined || isLevel(raw.min) ? [] : ['min 要是 0～3 的整數']),
        ...(raw.max === undefined || isLevel(raw.max) ? [] : ['max 要是 0～3 的整數']),
      ],
      test(c, { state }: ConditionCtx) {
        const h = readHome(state)
        const b = h.main ? h.bases[h.main] : undefined
        return !!b && (c.min === undefined || b.level >= c.min) && (c.max === undefined || b.level <= c.max)
      },
      describe: (c) => (c.min !== undefined && c.max !== undefined ? `家要在 ${c.min}～${c.max} 級` : c.min !== undefined ? `家要在 ${c.min} 級以上` : c.max !== undefined ? `家要在 ${c.max} 級以下` : '要有自己的家'),
    })
    // home_locked：人所在的那一處門鎖被換掉了（欠房租）。at_home 照樣成立；rest 用它把「睡在家」灰掉
    k.conditions.register<Condition>({
      kind: 'home_locked', owner: OWNER, validate: () => [],
      test: (_c, { state }: ConditionCtx) => basesHere(state).some((b) => b.locked),
      describe: () => '住處的門鎖要是開著的',
    })

    // ---- 每週帳單：每一處一項（房租、買斷的是管理費），order 預設 1 ----
    k.hooks.on('bill.collect', OWNER, ({ state }) => {
      const lines = rentLines(k, state)
      return lines.length > 0 ? lines : undefined
    })
    k.hooks.on('bill.settled', OWNER, ({ state, lines }) => {
      const changes = rentSettled(k, state, lines as Array<{ id: string; owner: string; paid: number; unpaid: number; skipped?: true }>)
      return changes.length > 0 ? changes : undefined
    })

    // ---- 開新局：有 start 的住處，主角一開始就租著它（不收押金） ----
    k.hooks.on('game.new', OWNER, () => {
      const start = k.content.list<ResidenceEntry>(RESIDENCE_KIND).find((r) => r.start === true)
      if (!start) return undefined
      const h = blankHome()
      h.bases[start.id] = newBase(start, { home: true })
      h.main = start.id
      return [writeHome(h)]
    })

    // ---- 讀檔：M2 的存檔把住處放在 ext.rest.home，搬成一個家 ----
    k.hooks.on('save.loaded', OWNER, ({ state }) => migrateLegacy(k, state))

    // ---- 工期到了：升級的等級 +1（人在裡面就換成新一級的版面）、改裝生效；一份 home.built ----
    k.hooks.on('time.passed', OWNER, ({ state, to }): ReportDraft[] | void => {
      const h = readHome(state)
      const done = finishedBases(h, toMinutes(to))
      if (done.length === 0) return
      const changes: Change[] = []
      const lines: string[] = []
      for (const b of done) {
        const c = b.construction!
        b.construction = null
        const name = residenceEntry(k, b.residence)?.name ?? b.residence
        if (typeof c.to === 'number') {
          b.level = Math.max(b.level, c.to) as typeof b.level
          lines.push(`${name}升到了 ${c.to} 級，新的房間可以用了。`)
          changes.push(...swapChanges(k, state, h, b, c.to))
        } else {
          if (!b.mods.includes(c.to)) b.mods.push(c.to)
          lines.push(`${name}的${modEntry(k, c.to)?.name ?? c.to}裝好了。`)
        }
      }
      changes.push(writeHome(h))
      return [draftOf(state, 'home.built', changes, 'built', lines.join(''), { data: { bases: done.map((b) => b.id), at: nowOf(state) } })]
    })

    // ---- 格子：站在自己住處的設施上列「回家」；在家的地圖上站在大門列「出門」 ----
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
      const kk = ctx.k as Kernel
      const st = ctx.state
      const h = readHome(st)
      if (isHomeMapKind(ctx.map.kind)) {
        return h.inside && ctx.at.map === h.inside.map && marker.mark === 'E' ? [{ id: 'home.exit', name: '出門', block: exitBlock(kk, st) }] : []
      }
      const out: GridUse[] = []
      for (const b of orderedBases(h)) {
        if (b.facility === undefined || b.facility !== marker.id || st.location.block !== b.block || st.location.facility !== marker.id) continue
        if (!layoutOf(kk, b, b.level)) continue
        const name = residenceEntry(kk, b.residence)?.name ?? b.residence
        out.push({ id: 'home.enter', name: b.id === h.main ? '回家' : `進${name}`, block: enterBlock(kk, st, b.id) })
      }
      return out
    })
  },

  ready(k) {
    const problems: string[] = []
    // 住處的街區與設施要真的在（block 是 world 的內容種類；沒有裝世界就不檢查）
    const hasBlocks = k.content.hasKind(BLOCK_KIND)
    for (const r of k.content.list<ResidenceEntry>(RESIDENCE_KIND)) {
      if (hasBlocks) {
        const b = k.content.get<ContentEntry & { district?: unknown; facilities?: Record<string, unknown> }>(BLOCK_KIND, r.block)
        if (!b) problems.push(`${RESIDENCE_KIND}/${r.id}：block ${r.block} 沒有這塊街區`)
        else {
          if (isText(b.district) && b.district !== r.district) problems.push(`${RESIDENCE_KIND}/${r.id}：district 是 ${r.district}，可是街區 ${r.block} 在 ${b.district}`)
          if (r.facility !== undefined && !(b.facilities && Object.hasOwn(b.facilities, r.facility))) problems.push(`${RESIDENCE_KIND}/${r.id}：街區 ${r.block} 沒有 ${r.facility} 這個設施`)
        }
      }
      problems.push(...layoutProblems(k, r))
    }
    if (problems.length) throw new ContentError(problems)
  },
}

export { EXT as HOME_EXT, OWNER as HOME_OWNER, RULE_KIND as HOME_RULE_KIND, RESIDENCE_KIND }
