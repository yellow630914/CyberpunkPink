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
// ready：出身寫了 residence，要是住處的 id（查不到擋載入）。

import type { Change, ContentEntry, GameState, Kernel, OriginEntry, ReportDraft } from '../../core'
import { effectCtx, isRecord } from '../../core'
import type { ResidenceEntry } from './model'
import { EXT, OWNER, RESIDENCE_KIND, blankHome, isText, readHome, writeHome } from './model'
import { newBase } from './ops'

/** 出身資料多出來的一欄：開局的住處（residence 的 id）。 */
export type OriginWithResidence = OriginEntry & { residence?: unknown }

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
 * 建角提交時要補的變更（report.before 的回答）：照出身換家、把人放到住處的街區。都不用補時是空的。
 * state 是提交當下的工作副本（主角還沒放進去）；draft 是建角那一份報告。
 */
export function creationStartChanges(k: Kernel, state: GameState, draft: Pick<ReportDraft, 'changes'>): Change[] {
  const r = startResidenceOf(k, draftOriginId(draft))
  if (!r) return []
  const out: Change[] = []
  // 家：這份報告裡沒有別人寫家，家還是開局那一份、而且不是這一處
  const homeWritten = draft.changes.some((c) => c.op === 'ext' && c.key === EXT)
  const replace = !homeWritten && readHome(state).main !== r.id && untouchedHome(k, state)
  if (replace) out.push(writeHome(freshHome(r)))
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
}
