// L7 外殼：存檔與讀檔（做法照搬 ElondiaRPG 的 stores/saves 與介面第四版的 lib/save.ts）。純函式，不碰 localStorage：
// 存到哪裡（格子、檔案）是 ui 的事，這裡只管一份存檔的文字怎麼打包、怎麼讀回來。
//
// - 存檔是一份 JSON：{ format, version, meta, state }。格式版本從 1 開始（MIGRATION「敘事、狀態與介面」）。
// - 讀檔：解析 → 認格式 → 照遷移步驟表一版一版升上來 → 補缺的欄位 → 檢查結構 → 年齡的底線。
// - 有低於 18 的年齡，整筆拒絕，不自動改成 18。
// - 讀檔修復（ElondiaRPG 寫在狀態層的 load 裡）改成 save.loaded 掛鉤，由 Game.load 在讀完之後跑。

import type { GameState, LogArchive, PackRef } from '../core/types'
import { STATE_VERSION } from '../core/types'
import { genMapProblems } from '../core/grid/model'
import { blankState } from '../core/state/blank'
import { isRunId } from '../core/state/run'
import { battleProblems, mapPlaceProblems, underageAt, validateActor } from '../core/state/coreChanges'
import { sanitizeRules } from '../core/state/saveRules'
import { clone, isShared, shareFrozen } from '../core/util/clone'
import { holdArchive, logArchiveProblems, sealArchive } from '../core/state/archive'
import { isRecord } from '../core/util/sanitize'
import { formatTime, isValidTime } from '../core/util/time'
import type { ImageVersionMeta } from './image/types'

/** 引擎的存檔格式。和介面第四版的假存檔（cyberpunkpink-save，版本 1～4）分開，兩邊不會互相誤讀（dev/adr/0005）。 */
export const SAVE_FORMAT = 'cyberpunkpink-engine-save'
export const SAVE_VERSION = STATE_VERSION

export interface SaveMeta {
  label: string
  day: number
  time: string
  place: string
  /** 存檔的時刻（由外面給；引擎不看時鐘） */
  savedAt: string
  kind: 'manual' | 'auto' | 'snapshot'
  /** 主角的摘要：名字與出身（取代 ElondiaRPG 存檔摘要裡的種族、職業、等級）。origin 是出身的 id，originName 是給玩家看的名字 */
  pc?: { name: string; origin?: string; originName?: string }
}

export interface SaveFile {
  format: string
  version: number
  meta: SaveMeta
  state: GameState
  /**
   * 帶著的圖（選填，不升版；0ek-E，M1：玩家匯出時勾「帶圖」，預設不帶）：這一局每一張立繪與插圖目前的那一版。
   * data 是介面換好的文字（data URL）；引擎只看形狀，不看內容（最高準則：不審核玩家匯入的東西）。還原用 GameImages.importImages。
   */
  images?: SaveImage[]
}

/** 存檔裡的一張圖：版本的 meta 與圖的文字（介面換好的 data URL）。 */
export interface SaveImage {
  meta: ImageVersionMeta
  data: string
}

/** 存檔裡的圖只留形狀對的：meta 是物件、key 與 version 是文字、data 是文字。壞的那幾筆丟掉，不擋讀檔。 */
export function sanitizeSaveImages(raw: unknown): SaveImage[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((x): SaveImage[] => {
    if (!isRecord(x) || !isRecord(x.meta) || typeof x.data !== 'string' || typeof x.meta.key !== 'string' || typeof x.meta.version !== 'string') return []
    return [{ meta: clone(x.meta) as unknown as ImageVersionMeta, data: x.data }]
  })
}

/** 一步遷移：把 from 版的狀態升到 from + 1 版。 */
export interface Migration {
  from: number
  note: string
  run(state: Record<string, unknown>): Record<string, unknown>
}

/**
 * 遷移步驟表。狀態的形狀一改：STATE_VERSION 加一，在這裡加一步，
 * 並在 engine/tests/fixtures/saves/ 留一份舊版的存檔當回歸測試（v1-m0.json 是第 1 版）。
 */
export const MIGRATIONS: Migration[] = [
  {
    from: 1,
    note: 'M1：多了 battle（進行中的戰鬥）、maps（格子地圖）與 snapshots（快照）；存檔規則多了敵人的係數、戰敗扣錢的金額上限、重創要不要留傷勢。'
      + '第 1 版的「戰敗最多扣多少錢」預設寫成 0（當時沒有地方可以改它），照 COMBAT_SYSTEM 8.3 節的預設改成 1（最多 100%）。',
    run: (state) => {
      const rules = isRecord(state.rules) ? { ...state.rules } : {}
      if (rules.defeatMoneyLoss === 0 || rules.defeatMoneyLoss === undefined) rules.defeatMoneyLoss = 1
      return { ...state, rules, battle: state.battle ?? null, maps: isRecord(state.maps) ? state.maps : { instances: {}, at: null, seq: 0 }, snapshots: Array.isArray(state.snapshots) ? state.snapshots : [] }
    },
  },
  {
    from: 2,
    note: 'M2：多了 meters（量表：照種類與對象分開記、有範圍的數字；dev/adr/0016 第三節）。第 2 版的存檔讀進來補一張空的表。',
    run: (state) => ({ ...state, meters: isRecord(state.meters) ? state.meters : {} }),
  },
  {
    from: 3,
    note: 'M3：地圖實例可以自己帶定義（maps.instances[].gen：生成的地圖，整份存在實例裡；dev/adr/0018 第五節）。多的是一個選填的欄位，第 3 版讀進來不用補東西。',
    run: (state) => state,
  },
  {
    from: 4,
    note: 'M6 收尾：NPC 的日子三鍵與穿著鎖搬進存檔規則（dev/work/M6-fix-core.md 甲一第 3 項）。ext.npcs.life 的 npcLifeEvery、npcLifeCatchup、npcLifeIntimate '
      + '與 ext.gear.dress_lock 搬到 rules（npcLifeEvery…、dressLock），搬完刪掉那兩個鍵；ext.npcs、ext.gear 的其餘不動。壞的值由 sanitizeRules 回預設。',
    run: migrateRulesFromExt,
  },
  {
    from: 5,
    note: 'M7（M7-log-memory；dev/adr/0034）：多了 logArchive（日誌的封存：精簡的紀錄與它們的 token 合計）。第 5 版讀進來補一份空的封存，報告一則都不動'
      + '（超過保留數的下一步做完才整理）。',
    run: (state) => ({ ...state, logArchive: isRecord(state.logArchive) ? state.logArchive : { entries: [], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } } }),
  },
]

/**
 * 第 4 版升第 5 版：**一次性的遷移，M6 收尾**。這是核心唯一讀寫功能 ext 的地方（npcs 的 life、gear 的 dress_lock；dev/adr/0022 甲一第 3 項）：
 * 那兩個功能原本自己存這幾個設定（核心的存檔規則當時沒有這幾個鍵），之後改讀 state.rules。
 * 玩家調過的才有值：ext.npcs.life 只有調過的鍵；ext.gear.dress_lock 只有關掉時是 false（沒寫是開）。
 */
function migrateRulesFromExt(state: Record<string, unknown>): Record<string, unknown> {
  const rules: Record<string, unknown> = isRecord(state.rules) ? { ...state.rules } : {}
  const ext: Record<string, unknown> = isRecord(state.ext) ? { ...state.ext } : {}
  const npcs = isRecord(ext.npcs) ? { ...ext.npcs } : null
  if (npcs && 'life' in npcs) {
    const life = isRecord(npcs.life) ? npcs.life : {}
    for (const key of ['npcLifeEvery', 'npcLifeCatchup', 'npcLifeIntimate'] as const) if (Object.hasOwn(life, key)) rules[key] = life[key]
    delete npcs.life
    ext.npcs = npcs
  }
  const gear = isRecord(ext.gear) ? { ...ext.gear } : null
  if (gear && 'dress_lock' in gear) {
    rules.dressLock = gear.dress_lock !== false
    delete gear.dress_lock
    ext.gear = gear
  }
  return { ...state, rules, ext }
}

/**
 * 角色的出身放在 actor.ext.origin：一個物件，至少有 id（出身的 id；建角寫的還有 favor、status、home、roster），
 * 舊的寫法只放 id 的字串也收。這是核心與功能之間約定的形狀：存檔摘要、之後讀出身的功能都照這個讀。
 */
export function originIdOf(actor: { ext: Record<string, unknown> } | undefined): string | undefined {
  const o = actor?.ext.origin
  if (typeof o === 'string') return o || undefined
  return isRecord(o) && typeof o.id === 'string' && o.id ? o.id : undefined
}

/** 存檔的摘要。originName 是「出身的 id → 給玩家看的名字」（Game.save 用內容查；沒給就只放 id）。 */
export function saveMeta(state: GameState, kind: SaveMeta['kind'], savedAt: string, label?: string, originName?: (id: string) => string | undefined): SaveMeta {
  const pc = state.pc ? state.actors[state.pc] : undefined
  const place = [state.location.district, state.location.block, state.location.facility].filter(Boolean).join(' · ')
  const origin = originIdOf(pc)
  const name = origin ? originName?.(origin) : undefined
  return {
    label: label ?? `${pc?.name ?? '還沒建角'}・${formatTime(state.time)}`, day: state.time.day, time: formatTime(state.time), place, savedAt, kind,
    ...(pc ? { pc: { name: pc.name, ...(origin ? { origin } : {}), ...(name ? { originName: name } : {}) } } : {}),
  }
}

/** 存成文字。images 是要帶著的圖（0ek-E，M1；沒給或是空的就不帶）。 */
export function packSave(state: GameState, meta: SaveMeta, images?: readonly SaveImage[]): string {
  const rest = images?.length ? `,"images":${JSON.stringify(images)}` : ''
  return `{"format":${JSON.stringify(SAVE_FORMAT)},"version":${JSON.stringify(SAVE_VERSION)},"meta":${JSON.stringify(meta)},"state":${stateText(state)}${rest}}`
}

/** 封存的一筆、日誌的一份報告寫成的文字，照那一筆的物件記著（凍結的內容不會變；回退、整理、讀檔之後沿用的是同一筆）。 */
const entryTexts = new WeakMap<object, string>()

function entryText(e: object): string {
  let text = entryTexts.get(e)
  if (text === undefined) entryTexts.set(e, text = JSON.stringify(e))
  return text
}

/** 封存寫成文字：和 JSON.stringify(archive) 逐字相同，每一筆用記著的。 */
const archiveText = (archive: LogArchive): string =>
  `{${Object.entries(archive).map(([k, v]) => `${JSON.stringify(k)}:${k === 'entries' ? `[${archive.entries.map(entryText).join(',')}]` : JSON.stringify(v)}`).join(',')}}`

/**
 * 狀態寫成文字：和 JSON.stringify(state) 逐字相同，只有日誌的封存與凍結的報告用記著的那幾筆
 * （v0.1.7 E-13：每走一步都存檔，這兩塊佔長局存檔的八成以上）。
 */
function stateText(state: GameState): string {
  const out: string[] = []
  for (const [key, v] of Object.entries(state)) {
    let text: string | undefined
    if (key === 'logArchive' && isShared(v)) text = archiveText(state.logArchive)
    else if (key === 'reports' && Array.isArray(v)) text = `[${state.reports.map((r) => (isShared(r) ? entryText(r) : JSON.stringify(r) ?? 'null')).join(',')}]`
    else text = JSON.stringify(v)
    if (text !== undefined) out.push(`${JSON.stringify(key)}:${text}`)
  }
  return `{${out.join(',')}}`
}

/**
 * 某一個狀態存成一份快照的文字（快照裡不再包快照：存的那一份 snapshots 是空的）。k.serialize 就是它（Game 建好時注入；dev/adr/0016 第二節），
 * 戰鬥開打前的快照也用它。不改傳進來的狀態。日誌的封存只記到第幾筆，不整份抄進去（holdArchive）。
 */
export function snapshotText(state: GameState): string {
  const copy: GameState = { ...state, snapshots: [], logArchive: holdArchive(state) }
  return packSave(copy, saveMeta(copy, 'snapshot', ''))
}

export type Unpacked = { ok: true; file: SaveFile; fromVersion: number } | { ok: false; error: string }

/** 狀態的結構檢查。回傳問題的清單。 */
export function validateState(s: unknown): string[] {
  if (!isRecord(s)) return ['狀態要是一個物件']
  const p: string[] = []
  const int = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v)
  if (!isRecord(s.rng) || !int(s.rng.seed) || !int(s.rng.cursor)) p.push('rng：要有整數的 seed 與 cursor')
  if (!isValidTime(s.time)) p.push('time：不是合法的時間')
  if (!isRecord(s.money) || !int(s.money.cred) || !int(s.money.cash) || (s.money.cred as number) < 0 || (s.money.cash as number) < 0) p.push('money：帳戶與現金要是 0 以上的整數')
  if (!isRecord(s.actors)) p.push('actors：要是一個物件')
  else for (const [id, a] of Object.entries(s.actors)) {
    for (const e of validateActor(a)) p.push(`actors.${id}：${e}`)
    if (isRecord(a) && a.id !== id) p.push(`actors.${id}：id 和鍵不一樣`)
  }
  // 只認自己的鍵：constructor 這類物件原型上的名字不算「在 actors 裡」
  if (s.pc !== null && !(typeof s.pc === 'string' && isRecord(s.actors) && Object.hasOwn(s.actors, s.pc))) p.push('pc：主角不在 actors 裡')
  if (!Array.isArray(s.party) || (isRecord(s.actors) && s.party.some((id) => !Object.hasOwn(s.actors as object, String(id))))) p.push('party：隊伍裡有不存在的角色')
  if (!Array.isArray(s.inventory) || s.inventory.some((x) => !isRecord(x) || typeof x.id !== 'string' || !int(x.qty) || (x.qty as number) <= 0)) p.push('inventory：每一疊要有 id 與正整數的 qty')
  for (const k of ['flags', 'counters', 'ext', 'location', 'seq'] as const) if (!isRecord(s[k])) p.push(`${k}：要是一個物件`)
  for (const k of ['reports', 'chains'] as const) if (!Array.isArray(s[k])) p.push(`${k}：要是一個陣列`)
  // 進行中的戰鬥：和提交時同一套檢查（輪到誰指得到人、一格一個單位、每格最多一台無人機……）。
  // 壞掉的戰鬥讀進來會卡死：每一步都丟錯，又因為「正在戰鬥」什麼別的都不能做
  if (s.battle !== null && s.battle !== undefined) for (const e of battleProblems(s.battle)) p.push(`battle：${e}`)
  if (!isRecord(s.maps) || !isRecord(s.maps.instances) || !(s.maps.at === null || isRecord(s.maps.at))) p.push('maps：要有 instances 與 at')
  // 生成的地圖（第 4 版）：實例自己帶的定義要合格（形狀與版面；沒有 gen 的實例是第 3 版以前的寫法，合法）。壞掉的定義讀進來會讓走路與畫面當機
  else for (const [id, m] of Object.entries(s.maps.instances)) {
    if (isRecord(m) && m.gen !== undefined) for (const e of genMapProblems(m.gen, String(m.def))) p.push(`maps.instances.${id}：${e}`)
    // 這份實例是哪一個地點（M6-sites-core）：形狀；有 gen 的另外查 sheets 是定義的圖（沒有 gen 的定義在內容裡，這裡沒有內容）
    if (isRecord(m) && m.place !== undefined) {
      const gen = isRecord(m.gen) && isRecord(m.gen.map) && Array.isArray(m.gen.map.sheets) ? (m.gen.map.sheets as unknown[]).map((x) => (isRecord(x) ? x.id : undefined)).filter((x): x is string => typeof x === 'string') : undefined
      for (const e of mapPlaceProblems(m.place, gen)) p.push(`maps.instances.${id}：${e}`)
    }
  }
  if (!Array.isArray(s.snapshots) || s.snapshots.some((x) => !isRecord(x) || typeof x.id !== 'string' || typeof x.kind !== 'string' || typeof x.raw !== 'string' || (x.owner !== undefined && typeof x.owner !== 'string'))) p.push('snapshots：每一份要有 id、kind 與 raw（owner 有的話要是字串）')
  // 量表（第 3 版）：種類 → 鍵 → 整數。種類有沒有人定義、值在不在範圍內這裡不看（沒有 kernel）：沒有人定義的種類照樣留著
  // （那個功能這一局沒裝，之後裝上就接得起來），範圍由變更套用時夾
  // 日誌的封存（第 6 版；M7-log-memory）：每一筆的形狀、id 不重複、用量是 0 以上的整數
  for (const e of logArchiveProblems(s.logArchive)) p.push(e)
  if (!isRecord(s.meters)) p.push('meters：要是一個物件')
  else for (const [kind, row] of Object.entries(s.meters)) {
    if (!isRecord(row)) p.push(`meters.${kind}：要是一個物件（鍵 → 整數）`)
    else for (const [key, v] of Object.entries(row)) if (!key || !int(v)) p.push(`meters.${kind}.${key}：要有非空的鍵與整數的值`)
  }
  return p
}

/**
 * 存檔的 packs 欄位（DATA 15.5）清乾淨：要是陣列，每一筆 { id: 非空字串, version: 正整數 }，同一個 id 只留第一筆。不合格的筆丟掉。
 */
export function sanitizePackRefs(raw: unknown): PackRef[] {
  if (!Array.isArray(raw)) return []
  const out: PackRef[] = []
  for (const x of raw) {
    if (!isRecord(x) || typeof x.id !== 'string' || !x.id || typeof x.version !== 'number' || !Number.isSafeInteger(x.version) || x.version <= 0) continue
    if (out.some((p) => p.id === x.id)) continue
    out.push({ id: x.id, version: x.version })
  }
  return out
}

/** 清單裡壞掉的筆拿掉；任務鏈細節的 steps 不是清單的，細節整份拿掉（那一條照「沒有細節」看）。清單本身不是陣列的留給 validateState 擋。 */
function dropBrokenRecords(state: Record<string, unknown>): void {
  const ok = (x: unknown): x is Record<string, unknown> => isRecord(x) && typeof x.id === 'string'
  if (Array.isArray(state.reports)) state.reports = state.reports.filter(ok)
  if (!Array.isArray(state.chains)) return
  state.chains = state.chains.filter(ok).map((c) => {
    const detail = c.detail
    if (!isRecord(detail) || detail.steps === undefined) return c
    if (Array.isArray(detail.steps)) return { ...c, detail: { ...detail, steps: detail.steps.filter(isRecord) } }
    const { detail: _detail, ...rest } = c
    return rest
  })
}

export interface UnpackOpts {
  /** 遷移步驟表與現在的版本；測試用。正式的程式不用給 */
  migrations?: Migration[]
  version?: number
}

export function unpackSave(raw: string, opts: UnpackOpts = {}): Unpacked {
  const current = opts.version ?? SAVE_VERSION
  const migrations = opts.migrations ?? MIGRATIONS
  let d: unknown
  try {
    d = JSON.parse(raw)
  } catch {
    return { ok: false, error: '這不是存檔：JSON 讀不出來。' }
  }
  if (!isRecord(d) || d.format !== SAVE_FORMAT) return { ok: false, error: '這不是存檔：缺了格式標記。' }
  if (typeof d.version !== 'number' || !Number.isInteger(d.version) || d.version < 1) return { ok: false, error: '存檔的版本號不對。' }
  if (d.version > current) return { ok: false, error: `存檔格式 ${d.version} 比這個版本新，讀不了。` }
  if (!isRecord(d.state)) return { ok: false, error: '存檔裡沒有狀態。' }

  const fromVersion = d.version
  let state = clone(d.state) as Record<string, unknown>
  for (let v = fromVersion; v < current; v++) {
    const step = migrations.find((m) => m.from === v)
    if (!step) return { ok: false, error: `沒有從第 ${v} 版升上來的遷移步驟。` }
    state = step.run(state)
  }
  // 補缺的欄位（新版多出來、舊存檔沒有的），存檔規則另外清一次
  const blank = blankState(0) as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(blank)) if (state[k] === undefined) state[k] = v
  state.version = current
  state.rules = sanitizeRules(state.rules)
  state.seq = { ...(blank.seq as object), ...(isRecord(state.seq) ? state.seq : {}) }
  // 這一局用了哪些世界包（選填，不升版；DATA 15.5）：只是提醒用，壞的筆丟掉、一筆都不剩就拿掉這個欄位，不擋讀檔
  if (state.packs !== undefined) {
    const packs = sanitizePackRefs(state.packs)
    if (packs.length > 0) state.packs = packs
    else delete state.packs
  }
  // 這一局的 id（選填，不升版；M7-image-fix）：寫法不合格就拿掉，讀的人退回 String(rng.seed)，不擋讀檔
  if (state.run !== undefined && !isRunId(state.run)) delete state.run

  // 日誌、任務鏈清單裡壞掉的一筆略過（不是物件、沒有 id）：留著的話之後每一次提交都丟錯，整局卡死（S1-5）
  dropBrokenRecords(state)

  const problems = validateState(state)
  if (problems.length) return { ok: false, error: `存檔壞了（${problems.slice(0, 3).join('；')}）。` }
  const young = underageAt(state)
  if (young.length) return { ok: false, error: `存檔裡有低於 18 的年齡（${young.slice(0, 3).join('、')}）：所有角色都是成年人，整筆不讀。` }
  // 封存與日誌的每一份報告讀進來就收成唯讀的共用份：之後每一步複製狀態不再逐筆複製它們
  const loaded = state as unknown as GameState
  loaded.logArchive = sealArchive(loaded.logArchive)
  for (const r of loaded.reports) shareFrozen(r)
  const meta = isRecord(d.meta) ? (d.meta as unknown as SaveMeta) : saveMeta(state as unknown as GameState, 'manual', '')
  // 帶著的圖（0ek-E，M2）：只看形狀，壞的筆丟掉、一筆都不剩就沒有這個欄位
  const images = sanitizeSaveImages(d.images)
  return { ok: true, fromVersion, file: { format: SAVE_FORMAT, version: current, meta, state: state as unknown as GameState, ...(images.length ? { images } : {}) } }
}
