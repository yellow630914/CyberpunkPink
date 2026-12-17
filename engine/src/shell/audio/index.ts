// L7 外殼：聲音的接口（dev/work/M7-audio-core.md 第 3 節；dev/adr/0024 D13 與「實作補記：M7-audio-core」；docs/art/AUDIO.md）。
//
// 照核心的固定表（core/content/audio.ts）從報告與狀態推出「該放哪一槽」：
// - cuesOf：一串新提交的報告 → 音效提示（整份報告的、逐拍的）。
// - musicContextOf：狀態 → 音樂的情境；musicFor：情境 → 候選的音樂槽與環境音槽（照順序；播放層放第一個有素材或玩家換過的）。
// - audioManifest：每一槽、它的素材、預載群組、總設定、製作名單（給播放層與設定頁）。
// 都是唯讀的純函式：不進 GameState、不進存檔、不產生變更、不用遊戲的亂數（同一份報告每次推出同樣的提示）。

import type { Kernel } from '../../core/kernel'
import type { Change, GameState, Report, SegmentId, TimelineBeat } from '../../core/types'
import type { AudioAssetEntry, AudioChannel, AudioGroup, AudioLicense, AudioLoop, AudioRule, BeatSlotSplit, ReportCueOn } from '../../core/content/audio'
import {
  ACTIVITY_MUSIC, AUDIO_ASSET_KIND, AUDIO_GROUPS, AUDIO_SLOTS, AUDIO_SLOT_FAMILIES, BEAT_SLOTS, FACILITY_BGM_TARGET, REPORT_SLOTS, ROLL_SLOTS, SYNTH_PREFIX,
  audioRuleOf, audioSlotOf, familySlotId, isBattleEvent,
} from '../../core/content/audio'
import type { ContentRegistry } from '../../core/content/registry'
import { FX_LIVE_SLOTS, FX_SCENE_SLOTS, FX_TRANSITION_SLOTS } from '../../core/content/fxCues'
import { initSwapsOf, isBattleFold, liveGoalsOf, liveHitsOf, reportTransitions, sceneActOf, transitionOfBeat } from '../fx/classify'
import { modeOf } from '../../core/battle/rules'
import { districtStatesAt, isStandingState } from '../../core/rules/district'
import { segmentOf } from '../../core/util/time'
import { compareNatural, compareText } from '../../core/util/compare'
import { isId, isRecord } from '../../core/util/sanitize'

// ---- 音效提示 ----

export interface AudioCue {
  /** 槽的 id */
  slot: string
  channel: AudioChannel
  /** 素材的 gain；這一槽沒有素材是 1 */
  gain: number
  /** 報告的 id */
  report: string
  /** 第幾拍；整份報告的是 -1 */
  beat: number
  /** 為什麼（除錯用，設定的「聲音紀錄」）：「拍子 hit」「骰 fail」「錢變多」…… */
  why: string
  /** 素材的冷卻（毫秒；播放層執行）。沒有素材或是 0 不寫 */
  cooldown_ms?: number
}

const REPORT_WHY: Record<ReportCueOn, string> = { money_in: '錢變多', money_out: '錢變少', level_up: '升級', item_in: '拿到東西' }

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** 這份報告的整份的音碰到哪幾個（照 REPORT_SLOTS 的順序）。特效（shell/fx）的錢、成長、拿到東西用同一個判斷。 */
export function reportOns(report: Report, pc: string | null): ReportCueOn[] {
  const changes: readonly Change[] = Array.isArray(report.changes) ? report.changes : []
  let money = 0
  let level = false
  let item = false
  for (const c of changes) {
    if (c.op === 'cred' || c.op === 'cash') money += num(c.delta)
    else if (c.op === 'actor.skill' && pc !== null && c.id === pc && num(c.delta) > 0) level = true
    else if (c.op === 'actor.perk' && pc !== null && c.id === pc && !c.remove) level = true
    else if (c.op === 'item' && num(c.qty) > 0) item = true
  }
  const on = new Set<ReportCueOn>()
  if (money > 0) on.add('money_in')
  if (money < 0) on.add('money_out')
  if (level) on.add('level_up')
  if (item) on.add('item_in')
  return REPORT_SLOTS.filter((r) => on.has(r.on)).map((r) => r.on)
}

/** 一拍放哪一槽與原因；不出聲回傳 null。戰鬥事件只照 BEAT_SLOTS；其餘帶骰的照成功程度。 */
export function beatSlotOf(beat: TimelineBeat): { slot: string; why: string } | null {
  const tag = beat.tag
  if (isBattleEvent(tag)) {
    const row = BEAT_SLOTS[tag]
    if (row === undefined) return null
    if (typeof row === 'string') return { slot: row, why: `拍子 ${tag}` }
    const split = row as BeatSlotSplit
    for (const c of split.cases) {
      const v = beat.data?.[c.key]
      const hit = c.is === undefined ? v !== undefined && v !== null && v !== false && v !== 0 && v !== '' : v !== undefined && v !== null && String(v) === c.is
      if (hit) return c.slot === null ? null : { slot: c.slot, why: `拍子 ${tag}（${c.key}${c.is === undefined ? '' : `：${c.is}`}）` }
    }
    return split.else === null ? null : { slot: split.else, why: `拍子 ${tag}` }
  }
  const degree = beat.roll?.degree
  if (degree && ROLL_SLOTS[degree]) return { slot: ROLL_SLOTS[degree], why: `骰 ${degree}` }
  return null
}

/**
 * 成人場景、直播、轉場的拍子（fx-1；和特效同一個分類，shell/fx/classify.ts）：成人場景的報告（adult）照場景的動作，
 * 其餘的看轉場與收播那一拍的目標達成。都不是回傳 undefined（交給 beatSlotOf；成人場景的報告只剩骰）。
 */
function fxBeatSlot(report: Report, beat: TimelineBeat): { slot: string; why: string } | null | undefined {
  const tr = transitionOfBeat(beat)
  if (tr) return { slot: FX_TRANSITION_SLOTS[tr], why: `拍子 ${beat.tag}` }
  if (report.adult === true) {
    const act = sceneActOf(beat)
    if (act) return { slot: FX_SCENE_SLOTS[act], why: `場景 ${beat.tag}` }
    if (initSwapsOf(beat).length > 0) return { slot: FX_SCENE_SLOTS.init_swap, why: '場景 主動權易手' }
  }
  if (liveGoalsOf(beat) > 0) return { slot: FX_LIVE_SLOTS.goal, why: '直播 目標達成' }
  if (report.adult === true) {
    const degree = beat.roll?.degree
    return degree && ROLL_SLOTS[degree] ? { slot: ROLL_SLOTS[degree], why: `骰 ${degree}` } : null
  }
  return undefined
}

/**
 * 一串新提交的報告 → 音效提示，照報告與拍子的順序（同一份先整份、再逐拍）。被收回的報告（retracted）不出聲。
 * 每一拍最多一個；每份報告最多 audio_rule.max_report_cues 個整份的、max_beat_cues 個拍子的。種類是 system 的報告沒有整份的音。
 * 整份的照這個順序挑：轉場（潛入、拔線、進到另一個街區）、直播（打賞、彈幕暴增、炎上）、錢、升級、拿到東西（fx-1）。
 * 戰鬥結束收成的那一份（battle 的 fold）不逐拍出（每一步已經出過；fx-1 順手修）。
 * 不管這一槽有沒有素材都出（玩家可能換過；播放層找不到檔就不出聲）。
 */
export function cuesOf(k: Kernel, state: GameState, reports: readonly Report[]): AudioCue[] {
  const rule = audioRuleOf(k.content)
  const out: AudioCue[] = []
  const pc = state.pc
  const live = liveHitsOf(k, state, reports)
  const cue = (slot: string, report: Report, beat: number, why: string): AudioCue => {
    const info = audioSlotOf(slot)!
    const asset = k.content.get<AudioAssetEntry>(AUDIO_ASSET_KIND, slot)
    const cooldown = asset?.cooldown_ms ?? 0
    return { slot, channel: info.channel, gain: asset?.gain ?? 1, report: report.id, beat, why, ...(cooldown > 0 ? { cooldown_ms: cooldown } : {}) }
  }
  for (const report of reports) {
    if (!report || report.retracted) continue
    if (report.kind !== 'system') {
      const whole: Array<{ slot: string; why: string }> = [
        ...reportTransitions(report).map((t) => ({ slot: FX_TRANSITION_SLOTS[t.act], why: `轉場 ${t.act}` })),
        ...(live.get(report.id) ?? []).map((h) => ({ slot: h.act === 'tip' && h.size === 'big' ? FX_LIVE_SLOTS.tip_big : FX_LIVE_SLOTS[h.act], why: `直播 ${h.act}` })),
        ...reportOns(report, pc).map((on) => ({ slot: REPORT_SLOTS.find((r) => r.on === on)!.slot, why: REPORT_WHY[on] })),
      ]
      for (const w of whole.slice(0, rule.max_report_cues)) out.push(cue(w.slot, report, -1, w.why))
    }
    if (isBattleFold(report)) continue
    let beats = 0
    const timeline = Array.isArray(report.timeline) ? report.timeline : []
    for (let i = 0; i < timeline.length && beats < rule.max_beat_cues; i++) {
      const fx = fxBeatSlot(report, timeline[i]!)
      const hit = fx === undefined ? beatSlotOf(timeline[i]!) : fx
      if (!hit) continue
      out.push(cue(hit.slot, report, i, hit.why))
      beats++
    }
  }
  return out
}

// ---- 音樂的情境與挑選 ----

export interface MusicContext {
  /** 標題畫面 */
  title: boolean
  /** 進行中的活動 kind，越內層越前面（k.activity.active） */
  activities: string[]
  /** 在打仗：戰場是哪一層、敵方有沒有還站著的首領 */
  battle: { layer: 'meat' | 'net'; boss: boolean } | null
  district: string | null
  block: string | null
  /** 設施的標記（state.location.facility） */
  facility: string | null
  /** 所在設施的種類：條件 at_facility 問出來的（照設施種類的 id，第一個對到的）；沒有人登記這個條件是 null */
  facility_type: string | null
  /** 這一間設施自己的曲子（block.facilities[標記].bgm；SITES 17.7；不是 id 格式、沒寫、不在設施上是 null） */
  facility_bgm: string | null
  /** 在自己的住處（條件 at_home；沒有人登記是 false） */
  home: boolean
  segment: SegmentId
  /** segment 在 audio_rule.night_segments 裡 */
  night: boolean
  /** 所在的區（與街區）正在發生的區域狀態 id，照 id 排、不重複 */
  district_states: string[]
}

/** 問一個條件；沒有人登記、或測的時候丟錯，都當成不成立。 */
function asks(k: Kernel, state: GameState, cond: { kind: string; [key: string]: unknown }): boolean {
  if (!k.conditions.kinds().includes(cond.kind)) return false
  try {
    return k.conditions.test(cond, { state, stats: k.stats, timeRules: k.timeRules })
  } catch {
    return false
  }
}

/** 狀態 → 音樂的情境（唯讀）。o.title：在標題畫面（介面決定）。 */
export function musicContextOf(k: Kernel, state: GameState, o: { title?: boolean } = {}): MusicContext {
  const rule = audioRuleOf(k.content)
  const loc = state.location ?? {}
  let activities: string[] = []
  try {
    activities = k.activity.active(state).map((a) => a.kind)
  } catch {
    activities = []
  }
  let battle: MusicContext['battle'] = null
  if (state.battle) {
    const layer = modeOf(k.content, state.battle.mode)?.layer === 'net' ? 'net' : 'meat'
    const boss = Object.values(state.battle.units ?? {}).some((u) => u.side === 'foe' && u.rank === 'boss' && !u.out)
    battle = { layer, boss }
  }
  let facilityType: string | null = null
  if (loc.facility && k.content.hasKind('facility_type') && k.conditions.kinds().includes('at_facility')) {
    const types = k.content.list('facility_type').map((t) => t.id).sort(compareText)
    facilityType = types.find((t) => asks(k, state, { kind: 'at_facility', types: [t] })) ?? null
  }
  // 這一間自己的曲子（0r；SITES 17.7）：街區照內容種類的名字讀（核心與外殼都不 import world）
  let facilityBgm: string | null = null
  if (loc.block && loc.facility) {
    const facilities = k.content.get<{ id: string; facilities?: unknown }>('block', loc.block)?.facilities
    const f = isRecord(facilities) ? facilities[loc.facility] : undefined
    if (isRecord(f) && isId(f.bgm)) facilityBgm = f.bgm
  }
  const segment = segmentOf(state.time, k.timeRules)
  let states: string[] = []
  try {
    // 區與街區的常駐修正（M7-engine-E）不是「正在發生的事」，不列
    states = [...new Set(districtStatesAt(k, state).filter((s) => !isStandingState(s)).map((s) => s.id))].sort(compareText)
  } catch {
    states = []
  }
  return {
    title: o.title === true,
    activities,
    battle,
    district: loc.district ?? null,
    block: loc.block ?? null,
    facility: loc.facility ?? null,
    facility_type: facilityType,
    facility_bgm: facilityBgm,
    home: asks(k, state, { kind: 'at_home' }),
    segment,
    night: rule.night_segments.includes(segment),
    district_states: states,
  }
}

export interface MusicPick {
  /** 候選的音樂槽，照順序；播放層放第一個有素材（或玩家換過）的。全部沒有是安靜 */
  bgm: string[]
  /** 候選的環境音槽，同上 */
  amb: string[]
  /** 換的時候的淡入淡出（毫秒；素材自己寫了 fade_ms 的照素材） */
  fade_ms: number
}

const uniq = (list: string[]): string[] => [...new Set(list)]

/**
 * 情境 → 候選的槽（docs/art/AUDIO.md 第 3 節；工單第 3 節的順序）：
 * 標題 → 戰鬥（首領、內海、現實；不往外找）→ 活動（越內層越先，stop 的不再往外找；被別的活動 over 的不問）→
 * 地點（住處、這一間自己的曲子、設施種類、區與夜晚、城裡；AUDIO 第 3 節第 4 點）。
 * 環境音：內海的戰鬥與網內的活動是 amb_net；其餘照地點（室內 amb_indoor；室外照區域狀態、夜晚、城裡）。
 */
export function musicFor(k: Kernel, ctx: MusicContext): MusicPick {
  const rule = audioRuleOf(k.content)
  const pick = (bgm: string[], amb: string[]): MusicPick => ({ bgm: uniq(bgm), amb: uniq(amb), fade_ms: rule.fade_ms })
  if (ctx.title) return pick(['bgm_title'], [])
  const bgm: string[] = []
  const amb: string[] = []
  let bgmDone = false
  let ambDone = false
  if (ctx.battle) {
    if (ctx.battle.boss) bgm.push('bgm_boss')
    if (ctx.battle.layer === 'net') bgm.push('bgm_battle_net')
    bgm.push('bgm_battle')
    bgmDone = true
    if (ctx.battle.layer === 'net') {
      amb.push('amb_net')
      ambDone = true
    }
  }
  // 讓給外層的（ACTIVITY_MUSIC 的 over：深海裡的竄網放深海的）
  const yielded = new Set(ctx.activities.flatMap((kind) => ACTIVITY_MUSIC[kind]?.over ?? []))
  for (const kind of ctx.activities) {
    if (yielded.has(kind)) continue
    const m = ACTIVITY_MUSIC[kind]
    if (!m) continue
    if (!bgmDone && m.bgm) bgm.push(...m.bgm)
    if (!ambDone && m.amb) amb.push(...m.amb)
    if (m.stop) {
      bgmDone = true
      if (m.amb) ambDone = true
    }
  }
  if (!bgmDone) {
    if (ctx.home) bgm.push('bgm_home')
    if (ctx.facility_bgm) bgm.push(familySlotId('bgm_p_', ctx.facility_bgm))
    if (ctx.facility_type) bgm.push(familySlotId('bgm_f_', ctx.facility_type))
    const d = ctx.district
    if (d && ctx.night) bgm.push(familySlotId('bgm_n_', d), 'bgm_night', familySlotId('bgm_d_', d), 'bgm_day')
    else if (d) bgm.push(familySlotId('bgm_d_', d), 'bgm_day')
    else if (ctx.night) bgm.push('bgm_night', 'bgm_day')
    else bgm.push('bgm_day')
  }
  if (!ambDone) {
    if (ctx.facility) amb.push('amb_indoor')
    else {
      amb.push(...ctx.district_states.map((s) => familySlotId('amb_ds_', s)))
      if (ctx.night) amb.push('amb_night')
      amb.push('amb_city')
    }
  }
  return pick(bgm.filter((id) => audioSlotOf(id) !== null), amb.filter((id) => audioSlotOf(id) !== null))
}

// ---- 素材清單 ----

/** 素材（清單裡的；預設補好）。 */
export interface AudioAsset {
  id: string
  channel: AudioChannel
  /** 同一首的幾種格式（照順序；播放層挑第一個播得了的） */
  src: string[]
  gain: number
  loop: AudioLoop
  cooldown_ms: number
  fade_ms?: number
  license?: AudioLicense
  /** 給玩家看的名字（內容的 name） */
  name?: string
}

export interface AudioSlotView {
  id: string
  channel: AudioChannel
  group: AudioGroup
  /** 什麼時候放（族的槽把 {name} 換成對象的名字） */
  label: string
  /** 族的槽：前綴與對象的 id */
  family?: string
  target?: string
  /** 族的槽的對象在內容裡查不到（不會出聲） */
  orphan?: true
  /** 這一槽的素材；沒有是 null（空槽：音樂與環境音在 M7 都是） */
  asset: AudioAsset | null
  /** 最後寫這一筆素材的包（originOf）；沒有素材或沒記來源不寫 */
  pack?: string
}

export interface AudioCredit {
  license: string
  author?: string
  url?: string
  /** 用這個授權的槽 */
  slots: string[]
}

export interface AudioManifest {
  /** 每一槽：固定槽照 AUDIO_SLOTS 的順序，接著五族（照族的順序、對象的 id） */
  slots: AudioSlotView[]
  /** 預載群組 → 槽 id */
  groups: Record<AudioGroup, string[]>
  rule: AudioRule
  /** 製作名單：有 license 而且不全是合成音的素材，同一個授權、作者、網址併成一列（照授權、作者排） */
  credits: AudioCredit[]
}

const isSynth = (src: string): boolean => src.startsWith(SYNTH_PREFIX)

function assetView(e: AudioAssetEntry, channel: AudioChannel): AudioAsset {
  const src = Array.isArray(e.src) ? [...e.src] : [e.src]
  const name = (e as { name?: unknown }).name
  return {
    id: e.id, channel, src,
    gain: e.gain ?? 1,
    loop: e.loop === undefined ? channel === 'bgm' || channel === 'amb' : typeof e.loop === 'boolean' ? e.loop : { ...e.loop },
    cooldown_ms: e.cooldown_ms ?? 0,
    ...(e.fade_ms !== undefined ? { fade_ms: e.fade_ms } : {}),
    ...(e.license ? { license: { ...e.license } } : {}),
    ...(typeof name === 'string' ? { name } : {}),
  }
}

const nameOr = (name: unknown, id: string): string => (typeof name === 'string' && name.trim() ? name : id)

/**
 * 每一間設施自己的曲子那一族的對象（0r；SITES 17.7）：所有街區（照 id 排）的 facilities（照標記的自然順序：F2 在 F10 前面）裡寫了合格 bgm（id 格式）的，
 * 曲子 id → 第一間寫了它的店名（沒有店名用曲子 id）。沒有街區這種內容是空的。
 */
function facilityTunes(content: ContentRegistry): Map<string, string> {
  const out = new Map<string, string>()
  if (!content.hasKind('block')) return out
  const blocks = content.list<{ id: string; facilities?: unknown }>('block').slice().sort((a, b) => compareText(a.id, b.id))
  for (const b of blocks) {
    if (!isRecord(b.facilities)) continue
    const facilities = b.facilities
    for (const marker of Object.keys(facilities).sort(compareNatural)) {
      const f = facilities[marker]
      if (!isRecord(f) || !isId(f.bgm) || out.has(f.bgm)) continue
      out.set(f.bgm, nameOr(f.name, f.bgm))
    }
  }
  return out
}

/** 每一槽、素材、預載群組、總設定、製作名單（給播放層與設定頁）。唯讀。 */
export function audioManifest(k: Kernel): AudioManifest {
  const content = k.content
  const view = (id: string, channel: AudioChannel, group: AudioGroup, label: string, extra: Partial<AudioSlotView> = {}): AudioSlotView => {
    const e = content.get<AudioAssetEntry>(AUDIO_ASSET_KIND, id)
    const pack = e ? content.originOf(AUDIO_ASSET_KIND, id) : undefined
    return { id, channel, group, label, ...extra, asset: e ? assetView(e, channel) : null, ...(pack !== undefined ? { pack } : {}) }
  }
  const slots: AudioSlotView[] = AUDIO_SLOTS.map((s) => view(s.id, s.channel, s.group, s.label))
  const assets = content.list<AudioAssetEntry>(AUDIO_ASSET_KIND)
  for (const f of AUDIO_SLOT_FAMILIES) {
    let targets = new Map<string, string>()
    // 每一間自己的曲子不是內容種類：從街區那一間的 bgm 欄位列舉
    if (f.kind === FACILITY_BGM_TARGET) targets = facilityTunes(content)
    else if (content.hasKind(f.kind)) {
      for (const t of content.list(f.kind)) targets.set(t.id, nameOr((t as { name?: unknown }).name, t.id))
    }
    const ids = new Set<string>(targets.keys())
    // 有素材、對象卻查不到的（世界包寫了別的區）：照列，標 orphan
    for (const a of assets) if (a.id.startsWith(f.prefix) && audioSlotOf(a.id)?.family?.prefix === f.prefix) ids.add(a.id.slice(f.prefix.length))
    for (const target of [...ids].sort(compareText)) {
      const id = familySlotId(f.prefix, target)
      const orphan = !targets.has(target)
      slots.push(view(id, f.channel, f.group, f.label.replace('{name}', targets.get(target) ?? target), { family: f.prefix, target, ...(orphan ? { orphan: true as const } : {}) }))
    }
  }
  const groups = Object.fromEntries(AUDIO_GROUPS.map((g) => [g, [] as string[]])) as Record<AudioGroup, string[]>
  for (const s of slots) groups[s.group].push(s.id)
  const credits = new Map<string, AudioCredit>()
  for (const s of slots) {
    const a = s.asset
    if (!a?.license || a.src.every(isSynth)) continue
    const key = JSON.stringify([a.license.name, a.license.author ?? '', a.license.url ?? ''])
    let row = credits.get(key)
    if (!row) credits.set(key, (row = { license: a.license.name, ...(a.license.author ? { author: a.license.author } : {}), ...(a.license.url ? { url: a.license.url } : {}), slots: [] }))
    row.slots.push(s.id)
  }
  const sorted = [...credits.values()].sort((x, y) => compareText(x.license, y.license) || compareText(x.author ?? '', y.author ?? '') || compareText(x.url ?? '', y.url ?? ''))
  return { slots, groups, rule: audioRuleOf(content), credits: sorted }
}
