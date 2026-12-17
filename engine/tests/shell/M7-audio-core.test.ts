// M7-audio-core（dev/work/M7-audio-core.md 第 6 節）的驗收：固定的聲音槽清單、兩種內容的格式、外殼從報告與狀態推出該放哪一槽。
// 規格：docs/art/AUDIO.md；DATA 第 17 節；dev/adr/0024 D13 與文末「實作補記：M7-audio-core」；DECISIONS「M7 第四批裁決」Q39～Q43；不變式 1591～1600。
// 測試自帶最小的內容（假的區、設施種類、活動與兩個條件），不依賴第 46 張的資料。
// 跑法：npx vitest run tests/shell/M7-audio-core.test.ts
import { describe, expect, it } from 'vitest'
import type { Change, CheckRoll, Feature, GameState, Kernel, MusicContext, Report, ReportKind, TimelineBeat } from '../../src'
import {
  ACTIVITY_MUSIC, AUDIO_ASSET_KIND, AUDIO_CHANNELS, AUDIO_GROUPS, AUDIO_SLOTS, AUDIO_SLOT_FAMILIES, BATTLE_EVENTS, BEAT_SLOTS, DEFAULT_AUDIO_RULE,
  FX_LIVE_SLOTS, FX_SCENE_SLOTS, FX_TRANSITION_SLOTS,
  REPORT_SLOTS, ROLL_SLOTS, SYNTH_NOTES, SYNTH_PRESETS, audioManifest, audioRuleOf, audioSlotOf, cuesOf, musicContextOf, musicFor, segmentOf, toMinutes,
} from '../../src'
import { clone } from '../../src/core/util/clone'
import { allFeatures } from '../../src/features'
import { BATTLE_SETUPS, makeBattleGame, makeGame, makeKernel, makeState } from '../../src/testkit'

// ---- 測試自帶的最小內容 ----

/** 設施的標記 → 設施種類（假的 at_facility 照它答）。 */
const FACILITY_OF: Record<string, string> = { f_bar: 'bar', f_clinic: 'clinic' }
/** 假的活動（照 order；真的功能登記的是同樣的 kind）。 */
const ACTS: Array<[string, number]> = [['scene', 20], ['event', 30], ['netrun', 50], ['deep', 52], ['commission', 90]]

/** 區、設施種類兩種內容；at_home（block 是 home）、at_facility 兩個條件；幾種活動（旗標 act.<kind> 開著就在進行）。 */
const PLACES: Feature = {
  id: 'test_places',
  install(k) {
    k.content.defineKind({ kind: 'district', owner: 'test_places', validate: () => [] })
    k.content.defineKind({ kind: 'facility_type', owner: 'test_places', validate: () => [] })
    k.conditions.register({ kind: 'at_home', owner: 'test_places', validate: () => [], test: (_c, ctx) => ctx.state.location.block === 'home' })
    k.conditions.register<{ kind: 'at_facility'; types: string[] }>({
      kind: 'at_facility', owner: 'test_places', validate: () => [],
      test: (c, ctx) => {
        const f = ctx.state.location.facility
        return typeof f === 'string' && c.types.includes(FACILITY_OF[f] ?? '')
      },
    })
    for (const [kind, order] of ACTS) {
      k.activity.define({ kind, owner: 'test_places', order, active: (s) => (s.flags[`act.${kind}`] ? { id: kind, label: kind } : null), allow: [], reason: () => '測試的活動' })
    }
  },
}

function placesKernel(): Kernel {
  const k = makeKernel([PLACES])
  k.content.load('district', [{ id: 'neon', name: '霓虹區' }, { id: 'rust', name: '鏽帶' }])
  k.content.load('facility_type', [{ id: 'bar', name: '酒吧' }, { id: 'clinic', name: '診所' }])
  k.content.load('district_state', [
    { id: 'gang_war', name: '火拼', text: '兩個幫派在街上開火。', days: [2, 5], weight: 0 },
    { id: 'checkpoint', name: '臨檢', text: '路口設了臨檢。', days: [2, 4], weight: 0 },
  ])
  return k
}

/** 找一個時段在（或不在）夜晚的整點。 */
function hourWhere(k: Kernel, night: boolean): number {
  const rule = audioRuleOf(k.content)
  for (let h = 0; h < 24; h++) if (rule.night_segments.includes(segmentOf({ day: 3, hour: h, minute: 0 }, k.timeRules)) === night) return h
  throw new Error('找不到時段')
}

function stateIn(k: Kernel, o: { district?: string; block?: string; facility?: string; night?: boolean; acts?: string[] } = {}): GameState {
  const s = makeState({ patch: { time: { day: 3, hour: hourWhere(k, o.night ?? false), minute: 0 } } })
  s.location = { district: o.district ?? 'neon', block: o.block ?? 'street', scene: '街上', ...(o.facility ? { facility: o.facility } : {}) }
  for (const a of o.acts ?? []) s.flags[`act.${a}`] = true
  return s
}

const ctxOf = (o: Partial<MusicContext> = {}): MusicContext => ({
  title: false, activities: [], battle: null, district: null, block: null, facility: null, facility_type: null, facility_bgm: null, home: false,
  segment: 'morning', night: false, district_states: [], ...o,
})

// ---- 報告與拍子 ----

let reportN = 0
function rep(o: { kind?: ReportKind; timeline?: TimelineBeat[]; changes?: unknown[]; retracted?: boolean } = {}): Report {
  const t = { day: 3, hour: 12, minute: 0 }
  return {
    id: `r${++reportN}`, kind: o.kind ?? 'combat', time: { start: t, end: t }, location: { district: 'neon', block: 'street', scene: '街上' },
    party: [], timeline: o.timeline ?? [], changes: (o.changes ?? []) as Change[], outcome: { result: 'ok', summary: '' },
    ...(o.retracted ? { retracted: true } : {}),
  } as unknown as Report
}
function beat(tag?: string, data?: Record<string, unknown>, degree?: CheckRoll['degree']): TimelineBeat {
  return { layer: 'meat', text: tag ?? '一句敘述', ...(tag ? { tag } : {}), ...(data ? { data } : {}), ...(degree ? { roll: { degree } as CheckRoll } : {}) }
}
const slotsOf = (cues: Array<{ slot: string }>): string[] => cues.map((c) => c.slot)

/** 特效同一個分類推的槽（fx-1：成人場景、直播、轉場；core/content/fxCues.ts）。 */
const fxTargets = (): string[] => [...Object.values(FX_SCENE_SLOTS), ...Object.values(FX_LIVE_SLOTS), ...Object.values(FX_TRANSITION_SLOTS)]
/** BEAT_SLOTS 一列的每一個槽（分的那一種是 map 的值與 else）。 */
const beatTargets = (): string[] => Object.values(BEAT_SLOTS).flatMap((row) => (typeof row === 'string' ? [row] : row ? [...row.cases.map((c) => c.slot), row.else] : [])).filter((x): x is string => x !== null)

// ---- 測試 ----

describe('固定的清單（1591）', () => {
  it('每一槽的 id 有頻道的前綴、不重複；群組與頻道都在清單上；族的前綴不是任何固定槽的開頭', () => {
    const ids = AUDIO_SLOTS.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const s of AUDIO_SLOTS) {
      expect(s.id.startsWith(`${s.channel}_`), s.id).toBe(true)
      expect(AUDIO_CHANNELS).toContain(s.channel)
      expect(AUDIO_GROUPS).toContain(s.group)
      expect(s.label.trim().length).toBeGreaterThan(0)
      expect(audioSlotOf(s.id)).toMatchObject({ id: s.id, channel: s.channel, group: s.group })
      expect(audioSlotOf(s.id)!.family).toBeUndefined()
    }
    for (const f of AUDIO_SLOT_FAMILIES) {
      expect(f.prefix.startsWith(`${f.channel}_`)).toBe(true)
      expect(ids.filter((id) => id.startsWith(f.prefix))).toEqual([])
      expect(audioSlotOf(`${f.prefix}some_id`)).toMatchObject({ channel: f.channel, group: f.group, family: { prefix: f.prefix, kind: f.kind, target: 'some_id' } })
      expect(audioSlotOf(f.prefix)).toBeNull()
      expect(audioSlotOf(`${f.prefix}Bad Id`)).toBeNull()
    }
    expect(audioSlotOf('sfx_nope')).toBeNull()
    expect(audioSlotOf('bgm_custom_song')).toBeNull()
  })

  it('固定表指到的槽都在清單上而且頻道對；表的 tag 都是戰鬥事件；每一個合成音都有說明', () => {
    for (const [tag] of Object.entries(BEAT_SLOTS)) expect(BATTLE_EVENTS as readonly string[]).toContain(tag)
    for (const id of [...beatTargets(), ...Object.values(ROLL_SLOTS), ...REPORT_SLOTS.map((r) => r.slot), ...fxTargets()]) expect(audioSlotOf(id)?.channel, id).toBe('sfx')
    for (const m of Object.values(ACTIVITY_MUSIC)) {
      for (const id of m.bgm ?? []) expect(audioSlotOf(id)?.channel, id).toBe('bgm')
      for (const id of m.amb ?? []) expect(audioSlotOf(id)?.channel, id).toBe('amb')
    }
    for (const m of Object.values(ACTIVITY_MUSIC)) for (const kind of m.over ?? []) expect(Object.keys(ACTIVITY_MUSIC)).toContain(kind)
    expect(Object.keys(ACTIVITY_MUSIC)).not.toContain('battle')
    expect(Object.keys(ACTIVITY_MUSIC)).not.toContain('event')
    for (const p of SYNTH_PRESETS) expect(SYNTH_NOTES[p]?.trim().length, p).toBeGreaterThan(0)
  })

  it('活動表的每一種都是裝了全部功能時真的有人登記的活動（字打錯就永遠不會放）；over 的那一種 order 比較小', () => {
    const k = makeKernel(allFeatures())
    const order = new Map(k.activity.list().map((d) => [d.kind, d.order]))
    expect(Object.keys(ACTIVITY_MUSIC).filter((kind) => !order.has(kind))).toEqual([])
    for (const [kind, m] of Object.entries(ACTIVITY_MUSIC)) for (const inner of m.over ?? []) expect(order.get(inner)!, `${kind} over ${inner}`).toBeLessThan(order.get(kind)!)
  })

  it('介面以外的每一槽都推得到：音效從固定表、音樂與環境音從 musicFor 的順序', () => {
    const k = makeKernel()
    const reached = new Set<string>([...beatTargets(), ...Object.values(ROLL_SLOTS), ...REPORT_SLOTS.map((r) => r.slot), ...fxTargets()])
    const add = (c: MusicContext): void => {
      const p = musicFor(k, c)
      for (const id of [...p.bgm, ...p.amb]) reached.add(id)
    }
    add(ctxOf({ title: true }))
    for (const layer of ['meat', 'net'] as const) for (const boss of [true, false]) add(ctxOf({ battle: { layer, boss } }))
    for (const kind of Object.keys(ACTIVITY_MUSIC)) add(ctxOf({ activities: [kind] }))
    for (const night of [true, false]) {
      add(ctxOf({ night }))
      add(ctxOf({ night, district: 'neon' }))
      add(ctxOf({ night, home: true, facility: 'f_home' }))
    }
    const missing = AUDIO_SLOTS.filter((s) => s.channel !== 'ui' && !reached.has(s.id)).map((s) => s.id)
    expect(missing).toEqual([])
    // 族：區（白天、夜晚）、設施種類、區域狀態
    expect(musicFor(k, ctxOf({ district: 'neon', night: true })).bgm).toContain('bgm_n_neon')
    expect(musicFor(k, ctxOf({ district: 'neon' })).bgm).toContain('bgm_d_neon')
    expect(musicFor(k, ctxOf({ facility: 'f_bar', facility_type: 'bar' })).bgm).toContain('bgm_f_bar')
    expect(musicFor(k, ctxOf({ district: 'neon', district_states: ['gang_war'] })).amb).toContain('amb_ds_gang_war')
  })
})

describe('兩種內容的格式（1592、1593）', () => {
  const k = makeKernel()
  const bad = (entry: Record<string, unknown>): string[] => k.content.validate(AUDIO_ASSET_KIND, [entry])

  it('src：synth: 要是有的合成音；blob:、file: 擋（播放層讀不了）；http:、https:、data:、相對路徑、../ 照收（最高準則）；陣列 1～4 個', () => {
    expect(bad({ id: 'sfx_hit', src: 'synth:hit' })).toEqual([])
    expect(bad({ id: 'sfx_hit', src: 'synth:nope' }).join()).toMatch(/合成音/)
    expect(bad({ id: 'sfx_hit', src: 'blob:abc' }).join()).toMatch(/blob/)
    expect(bad({ id: 'sfx_hit', src: 'file:///c/hit.ogg' }).join()).toMatch(/file/)
    for (const src of ['http://example.org/hit.ogg', 'https://example.org/hit.ogg', 'data:audio/ogg;base64,AAAA', 'sfx/hit.ogg', '../x.ogg', '/abs/hit.ogg']) expect(bad({ id: 'sfx_hit', src }), src).toEqual([])
    expect(bad({ id: 'sfx_hit', src: ['a.ogg', 'a.mp3'] })).toEqual([])
    expect(bad({ id: 'sfx_hit', src: [] }).length).toBeGreaterThan(0)
    expect(bad({ id: 'sfx_hit', src: ['1', '2', '3', '4', '5'] }).length).toBeGreaterThan(0)
    expect(bad({ id: 'sfx_hit', src: ['a.ogg', 'blob:x'] }).join()).toMatch(/src\[1\]/)
    expect(bad({ id: 'sfx_hit' }).join()).toMatch(/src/)
    expect(bad({ id: 'sfx_hit', src: '  ' }).length).toBeGreaterThan(0)
  })

  it('沒有這一槽擋；族的槽照收（對象查不到也收）；沒有 license 的檔照收；封閉的欄位與範圍', () => {
    expect(bad({ id: 'sfx_custom', src: 'x.ogg' }).join()).toMatch(/沒有這一槽/)
    expect(bad({ id: 'bgm_d_nowhere', src: 'x.ogg' })).toEqual([])
    expect(bad({ id: 'amb_ds_any_state', src: 'x.ogg' })).toEqual([])
    expect(bad({ id: 'bgm_day', src: 'day.ogg' })).toEqual([])
    expect(bad({ id: 'bgm_day', src: 'day.ogg', license: { name: 'CC0', author: 'A', url: 'https://example.org', note: 'n' } })).toEqual([])
    expect(bad({ id: 'bgm_day', src: 'day.ogg', license: { author: 'A' } }).join()).toMatch(/license\.name/)
    expect(bad({ id: 'bgm_day', src: 'day.ogg', license: { name: 'CC0', extra: 1 } }).join()).toMatch(/extra/)
    expect(bad({ id: 'bgm_day', src: 'day.ogg', mood: 'tense' }).join()).toMatch(/mood/)
    expect(bad({ id: 'bgm_day', src: 'day.ogg', gain: 2.1 }).length).toBe(1)
    expect(bad({ id: 'bgm_day', src: 'day.ogg', gain: 0 })).toEqual([])
    expect(bad({ id: 'bgm_day', src: 'day.ogg', loop: { start: 2, end: 1 } }).length).toBe(1)
    expect(bad({ id: 'bgm_day', src: 'day.ogg', loop: { start: 2 } })).toEqual([])
    expect(bad({ id: 'bgm_day', src: 'day.ogg', loop: 'yes' }).length).toBe(1)
    expect(bad({ id: 'sfx_hit', src: 'synth:hit', cooldown_ms: 60001 }).length).toBe(1)
    expect(bad({ id: 'sfx_hit', src: 'synth:hit', fade_ms: 1.5 }).length).toBe(1)
    // name 每一種都收（M7-names）
    expect(bad({ id: 'sfx_hit', name: '打中', src: 'synth:hit' })).toEqual([])
  })

  it('audio_rule：id 只能是 default、範圍、封閉的欄位、夜晚的時段；沒寫的照預設（defaults 逐鍵合併）', () => {
    const r = (e: Record<string, unknown>): string[] => k.content.validate('audio_rule', [e])
    expect(r({ id: 'default' })).toEqual([])
    expect(r({ id: 'other' }).length).toBe(1)
    expect(r({ id: 'default', fade_ms: 10001 }).length).toBe(1)
    expect(r({ id: 'default', max_beat_cues: 65 }).length).toBe(1)
    expect(r({ id: 'default', max_report_cues: 9 }).length).toBe(1)
    expect(r({ id: 'default', night_segments: ['late', 'late'] }).length).toBe(1)
    expect(r({ id: 'default', night_segments: ['midnight'] }).length).toBe(1)
    expect(r({ id: 'default', defaults: { bgm: 1.2 } }).length).toBe(1)
    expect(r({ id: 'default', defaults: { voice: 1 } }).length).toBe(1)
    expect(r({ id: 'default', max_voices: 0 }).length).toBe(1)
    expect(r({ id: 'default', decode_cache_mb: 4 }).length).toBe(1)
    expect(r({ id: 'default', override_cap_mb: 2001 }).length).toBe(1)
    expect(r({ id: 'default', adult_activities: ['scene'] }).length).toBe(1)
    // Q43 的預設音量
    expect(DEFAULT_AUDIO_RULE.defaults).toEqual({ master: 0.8, bgm: 0.6, sfx: 0.8, ui: 0.5, amb: 0.6 })
    expect(DEFAULT_AUDIO_RULE.override_cap_mb).toBe(200)
    const k2 = makeKernel()
    expect(audioRuleOf(k2.content)).toEqual(DEFAULT_AUDIO_RULE)
    k2.content.load('audio_rule', [{ id: 'default', fade_ms: 500, defaults: { bgm: 0.3 } }])
    expect(audioRuleOf(k2.content)).toEqual({ ...DEFAULT_AUDIO_RULE, fade_ms: 500, defaults: { ...DEFAULT_AUDIO_RULE.defaults, bgm: 0.3 } })
  })
})

describe('cuesOf：報告 → 音效提示（1594、1595）', () => {
  it('戰鬥的三拍（hit、crit、沒有 tag）出兩個；命中那一拍帶著骰照 tag 放；round 不出聲', () => {
    const k = makeKernel()
    const s = makeState()
    const r = rep({ timeline: [beat('hit', { target: 'x' }, 'fail'), beat('crit'), beat(), beat('round')] })
    const cues = cuesOf(k, s, [r])
    expect(cues).toEqual([
      { slot: 'sfx_hit', channel: 'sfx', gain: 1, report: r.id, beat: 0, why: '拍子 hit' },
      { slot: 'sfx_crit', channel: 'sfx', gain: 1, report: r.id, beat: 1, why: '拍子 crit' },
    ])
  })

  it('battle.end 照結果、down 照一方', () => {
    const k = makeKernel()
    const s = makeState()
    const cues = cuesOf(k, s, [rep({
      timeline: [
        beat('battle.end', { outcome: 'win' }), beat('battle.end', { outcome: 'lose' }), beat('battle.end', { outcome: 'flee' }), beat('battle.end'),
        beat('down', { side: 'ally', target: 'a' }), beat('down', { side: 'foe', target: 'b' }),
      ],
    })])
    expect(slotsOf(cues)).toEqual(['sfx_victory', 'sfx_defeat', 'sfx_battle_end', 'sfx_battle_end', 'sfx_ally_down', 'sfx_down'])
    expect(cues[0]!.why).toBe('拍子 battle.end（outcome：win）')
    expect(cues[3]!.why).toBe('拍子 battle.end')
  })

  it('同一個 tag 好幾種意思的照 data 再分：hull 只有掛上、損毀、受傷出聲；overlay 放出來才是召喚', () => {
    const k = makeKernel()
    const cues = cuesOf(k, makeState(), [rep({
      timeline: [
        beat('hull', { target: 'a', mount: true, name: '機甲' }), beat('hull', { target: 'a', end: 'break' }), beat('hull', { target: 'a', end: 'battle_end' }),
        beat('hull', { target: 'a', amount: 6, left: 4 }), beat('hull', { target: 'a', amount: 0, left: 10 }), beat('hull', { charge: 1, side: 'ally' }),
        beat('overlay', { overlay: 'o1', kind: 'drone', slot: 2 }), beat('overlay', { overlay: 'o1', kind: 'drone', slot: 2, target: 'b' }),
        beat('overlay', { overlay: 'o1', kind: 'drone', slot: 2, expired: true }), beat('overlay', { overlay: 'o1', kind: 'drone', from: 2, slot: 3 }),
      ],
    })])
    expect(cues.map((c) => [c.beat, c.slot])).toEqual([
      [0, 'sfx_summon'], [1, 'sfx_summon_down'], [3, 'sfx_hit'], [6, 'sfx_summon'], [8, 'sfx_summon_down'], [9, 'sfx_move'],
    ])
    expect(cues[0]!.why).toBe('拍子 hull（mount）')
    expect(cues[1]!.why).toBe('拍子 hull（end：break）')
  })

  it('不是戰鬥事件的拍子照骰的成功程度；沒有骰不出聲', () => {
    const k = makeKernel()
    const cues = cuesOf(k, makeState(), [rep({ kind: 'action', timeline: [beat(undefined, undefined, 'critical'), beat('quest.goal', undefined, 'fumble'), beat('quest.goal'), beat(undefined, undefined, 'success'), beat(undefined, undefined, 'fail')] })])
    expect(slotsOf(cues)).toEqual(['sfx_check_critical', 'sfx_check_fumble', 'sfx_check_success', 'sfx_check_fail'])
    expect(cues[0]!.why).toBe('骰 critical')
  })

  it('整份報告的：錢變多、變少、主角升級、拿到東西；system 的不出；整份的先、拍子的後', () => {
    const k = makeKernel()
    const s = makeState()
    const gain = rep({ kind: 'gig', changes: [{ op: 'cred', delta: 300 }, { op: 'cash', delta: -50 }, { op: 'item', id: 'it_a', qty: 1 }], timeline: [beat('hit')] })
    expect(slotsOf(cuesOf(k, s, [gain]))).toEqual(['sfx_coin', 'sfx_item_get', 'sfx_hit'])
    expect(cuesOf(k, s, [gain])[0]).toMatchObject({ beat: -1, why: '錢變多' })
    expect(slotsOf(cuesOf(k, s, [rep({ kind: 'deal', changes: [{ op: 'cash', delta: -50 }, { op: 'item', id: 'it_a', qty: -1 }] })]))).toEqual(['sfx_pay'])
    expect(slotsOf(cuesOf(k, s, [rep({ kind: 'downtime', changes: [{ op: 'actor.skill', id: 'pc', skill: 'stealth', delta: 1 }] })]))).toEqual(['sfx_level_up'])
    expect(slotsOf(cuesOf(k, s, [rep({ kind: 'downtime', changes: [{ op: 'actor.perk', id: 'pc', perk: 'p_a' }] })]))).toEqual(['sfx_level_up'])
    expect(slotsOf(cuesOf(k, s, [rep({ kind: 'downtime', changes: [{ op: 'actor.perk', id: 'pc', perk: 'p_a', remove: true }, { op: 'actor.skill', id: 'npc_x', skill: 'stealth', delta: 1 }] })]))).toEqual([])
    expect(slotsOf(cuesOf(k, s, [rep({ kind: 'system', changes: [{ op: 'cred', delta: 1000 }] })]))).toEqual([])
  })

  it('上限：每份最多 max_report_cues 個整份的、max_beat_cues 個拍子的；每一拍最多一個', () => {
    const k = makeKernel()
    k.content.load('audio_rule', [{ id: 'default', max_beat_cues: 2, max_report_cues: 1 }])
    const r = rep({ kind: 'gig', changes: [{ op: 'cred', delta: 1 }, { op: 'item', id: 'it_a', qty: 1 }], timeline: [beat('hit', undefined, 'critical'), beat('miss'), beat('crit'), beat('heal')] })
    const cues = cuesOf(k, makeState(), [r, rep({ timeline: [beat('heal')] })])
    expect(slotsOf(cues)).toEqual(['sfx_coin', 'sfx_hit', 'sfx_miss', 'sfx_heal'])
    const perBeat = new Map<string, number>()
    for (const c of cues) if (c.beat >= 0) perBeat.set(`${c.report}:${c.beat}`, (perBeat.get(`${c.report}:${c.beat}`) ?? 0) + 1)
    expect([...perBeat.values()].every((n) => n === 1)).toBe(true)
  })

  it('被收回的報告不出聲；沒有素材也出（gain 1）；有素材帶 gain 與冷卻；state 不變、同一份每次一樣', () => {
    const k = makeKernel()
    const s = makeState()
    expect(cuesOf(k, s, [rep({ retracted: true, changes: [{ op: 'cred', delta: 9 }], timeline: [beat('hit')] })])).toEqual([])
    k.content.load(AUDIO_ASSET_KIND, [{ id: 'sfx_hit', src: 'synth:hit', gain: 0.5, cooldown_ms: 80 }, { id: 'sfx_miss', src: 'synth:miss', cooldown_ms: 0 }])
    const r = rep({ timeline: [beat('hit'), beat('miss'), beat('crit')] })
    const before = JSON.stringify(s)
    const cues = cuesOf(k, s, [r])
    expect(cues.map((c) => [c.slot, c.gain, c.cooldown_ms])).toEqual([['sfx_hit', 0.5, 80], ['sfx_miss', 1, undefined], ['sfx_crit', 1, undefined]])
    expect('cooldown_ms' in cues[1]!).toBe(false)
    expect(cuesOf(k, s, [r])).toEqual(cues)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('musicContextOf、musicFor：情境 → 候選的槽（1596、1597）', () => {
  it('標題：bgm_title、沒有環境音', () => {
    const k = placesKernel()
    const ctx = musicContextOf(k, stateIn(k), { title: true })
    expect(ctx.title).toBe(true)
    expect(musicFor(k, ctx)).toEqual({ bgm: ['bgm_title'], amb: [], fade_ms: DEFAULT_AUDIO_RULE.fade_ms })
  })

  it('兩區 × 白天夜晚：夜晚 bgm_n_<區> → bgm_night → bgm_d_<區> → bgm_day；白天 bgm_d_<區> → bgm_day；環境音照夜晚', () => {
    const k = placesKernel()
    for (const district of ['neon', 'rust']) {
      const day = musicContextOf(k, stateIn(k, { district }))
      expect(day).toMatchObject({ district, night: false, home: false, facility_type: null, activities: [], battle: null })
      expect(musicFor(k, day)).toEqual({ bgm: [`bgm_d_${district}`, 'bgm_day'], amb: ['amb_city'], fade_ms: 1500 })
      const night = musicContextOf(k, stateIn(k, { district, night: true }))
      expect(night.night).toBe(true)
      expect(audioRuleOf(k.content).night_segments).toContain(night.segment)
      expect(musicFor(k, night)).toEqual({ bgm: [`bgm_n_${district}`, 'bgm_night', `bgm_d_${district}`, 'bgm_day'], amb: ['amb_night', 'amb_city'], fade_ms: 1500 })
    }
    // 沒有區
    expect(musicFor(k, ctxOf({ night: true })).bgm).toEqual(['bgm_night', 'bgm_day'])
    expect(musicFor(k, ctxOf()).bgm).toEqual(['bgm_day'])
    // 規則表改夜晚的時段、淡入淡出
    const late = stateIn(k, { night: true })
    k.content.load('audio_rule', [{ id: 'default', night_segments: [], fade_ms: 300 }])
    const ctx = musicContextOf(k, late)
    expect(ctx.night).toBe(false)
    expect(musicFor(k, ctx)).toEqual({ bgm: ['bgm_d_neon', 'bgm_day'], amb: ['amb_city'], fade_ms: 300 })
  })

  it('戰鬥：首領 → bgm_boss、bgm_battle；首領倒下只剩 bgm_battle；內海 bgm_battle_net 與 amb_net；不往外找', () => {
    const boss = makeBattleGame({ battle: 'boss' }).game
    const bctx = boss.audio.context()
    expect(bctx.battle).toEqual({ layer: 'meat', boss: true })
    expect(bctx.activities[0]).toBe('battle')
    expect(boss.audio.music().bgm).toEqual(['bgm_boss', 'bgm_battle'])
    // 現實的戰鬥環境音照地點
    expect(boss.audio.music().amb).toEqual(['amb_city'])
    const down = clone(boss.state)
    for (const u of Object.values(down.battle!.units)) if (u.rank === 'boss') u.out = 'down'
    expect(musicContextOf(boss.k, down).battle).toEqual({ layer: 'meat', boss: false })
    expect(musicFor(boss.k, musicContextOf(boss.k, down)).bgm).toEqual(['bgm_battle'])
    const enc = makeBattleGame({ battle: BATTLE_SETUPS.encounter() }).game
    expect(enc.audio.music().bgm).toEqual(['bgm_battle'])
    const net = makeBattleGame({ battle: 'net' }).game
    expect(net.audio.context().battle).toEqual({ layer: 'net', boss: false })
    expect(net.audio.music()).toEqual({ bgm: ['bgm_battle_net', 'bgm_battle'], amb: ['amb_net'], fade_ms: 1500 })
    // 戰鬥時活動不再往外找（委託裡打仗還是戰鬥的音樂）
    expect(musicFor(boss.k, ctxOf({ battle: { layer: 'meat', boss: false }, activities: ['battle', 'commission'], district: 'neon' })).bgm).toEqual(['bgm_battle'])
  })

  it('活動：成人場景不往外找；委託裡的事件往外找到委託再到地點；網內不往外找、環境音是 amb_net；深海先 bgm_deep', () => {
    const k = placesKernel()
    const scene = musicContextOf(k, stateIn(k, { acts: ['scene', 'commission'] }))
    expect(scene.activities).toEqual(['scene', 'commission'])
    expect(musicFor(k, scene)).toEqual({ bgm: ['bgm_scene'], amb: ['amb_city'], fade_ms: 1500 })
    const ev = musicContextOf(k, stateIn(k, { acts: ['event', 'commission'] }))
    expect(musicFor(k, ev).bgm).toEqual(['bgm_commission', 'bgm_d_neon', 'bgm_day'])
    const net = musicContextOf(k, stateIn(k, { acts: ['netrun', 'commission'], night: true }))
    expect(musicFor(k, net)).toEqual({ bgm: ['bgm_net'], amb: ['amb_net'], fade_ms: 1500 })
    // 深海裡的每一片海是一段竄網（order 比深海小）：竄網讓給深海（over）
    const deep = musicContextOf(k, stateIn(k, { acts: ['deep', 'netrun'] }))
    expect(deep.activities).toEqual(['netrun', 'deep'])
    expect(musicFor(k, deep)).toEqual({ bgm: ['bgm_deep', 'bgm_net'], amb: ['amb_net'], fade_ms: 1500 })
    // 任務線的行程沒有素材就用委託的
    expect(musicFor(k, ctxOf({ activities: ['quest'] })).bgm).toEqual(['bgm_quest', 'bgm_commission', 'bgm_day'])
    // 表上沒有的活動不換
    expect(musicFor(k, ctxOf({ activities: ['scan'] })).bgm).toEqual(['bgm_day'])
  })

  it('住處、設施種類、區域狀態的環境音；去掉重複', () => {
    const k = placesKernel()
    const home = musicContextOf(k, stateIn(k, { block: 'home' }))
    expect(home.home).toBe(true)
    expect(musicFor(k, home).bgm).toEqual(['bgm_home', 'bgm_d_neon', 'bgm_day'])
    const bar = musicContextOf(k, stateIn(k, { facility: 'f_bar', night: true }))
    expect(bar).toMatchObject({ facility: 'f_bar', facility_type: 'bar' })
    expect(musicFor(k, bar)).toEqual({ bgm: ['bgm_f_bar', 'bgm_n_neon', 'bgm_night', 'bgm_d_neon', 'bgm_day'], amb: ['amb_indoor'], fade_ms: 1500 })
    // 不認得的設施：沒有種類，照區走；仍是室內
    const odd = musicContextOf(k, stateIn(k, { facility: 'f_unknown' }))
    expect(odd.facility_type).toBeNull()
    expect(musicFor(k, odd)).toEqual({ bgm: ['bgm_d_neon', 'bgm_day'], amb: ['amb_indoor'], fade_ms: 1500 })
    // 區域狀態：照 id 排
    const s = stateIn(k, { night: true })
    const now = toMinutes(s.time)
    k.changes.applyAll(s, [
      { op: 'district.add', inst: { state: 'gang_war', district: 'neon', from: now - 60, until: now + 1440, source: 'city' } },
      { op: 'district.add', inst: { state: 'checkpoint', district: 'neon', from: now - 60, until: now + 1440, source: 'city' } },
    ])
    const ctx = musicContextOf(k, s)
    expect(ctx.district_states).toEqual(['checkpoint', 'gang_war'])
    expect(musicFor(k, ctx).amb).toEqual(['amb_ds_checkpoint', 'amb_ds_gang_war', 'amb_night', 'amb_city'])
    expect(musicFor(k, ctxOf({ district: 'neon', home: true, district_states: ['gang_war', 'gang_war'] }))).toEqual({ bgm: ['bgm_home', 'bgm_d_neon', 'bgm_day'], amb: ['amb_ds_gang_war', 'amb_city'], fade_ms: 1500 })
  })

  it('at_facility、at_home 沒有人登記時不出錯：設施種類是 null、不在住處；條件丟錯當成不成立', () => {
    const k = makeKernel()
    const s = makeState()
    s.location = { district: 'neon', block: 'home', scene: '家', facility: 'f_bar' }
    const ctx = musicContextOf(k, s)
    expect(ctx).toMatchObject({ facility: 'f_bar', facility_type: null, home: false, district_states: [] })
    expect(musicFor(k, ctx)).toEqual({ bgm: ['bgm_d_neon', 'bgm_day'], amb: ['amb_indoor'], fade_ms: 1500 })
    const throwing: Feature = {
      id: 'throwing', install(k2) {
        k2.content.defineKind({ kind: 'facility_type', owner: 'throwing', validate: () => [] })
        k2.conditions.register({ kind: 'at_facility', owner: 'throwing', validate: () => [], test: () => { throw new Error('壞掉的條件') } })
        k2.conditions.register({ kind: 'at_home', owner: 'throwing', validate: () => [], test: () => { throw new Error('壞掉的條件') } })
      },
    }
    const k3 = makeKernel([throwing])
    k3.content.load('facility_type', [{ id: 'bar' }])
    expect(musicContextOf(k3, s)).toMatchObject({ facility_type: null, home: false })
  })
})

describe('audioManifest（1598、1599）', () => {
  it('預載群組：每一槽剛好在一個群組；固定槽照清單的順序在前；族的槽照內容展開、對象不在的標 orphan；label 換成名字', () => {
    const k = placesKernel()
    k.content.load(AUDIO_ASSET_KIND, [
      { id: 'sfx_hit', src: 'synth:hit' },
      { id: 'bgm_d_neon', src: ['neon.ogg', 'neon.mp3'], name: '霓虹區的白天' },
      { id: 'bgm_d_ghost', src: 'ghost.ogg' },
      { id: 'amb_ds_gang_war', src: 'war.ogg', loop: false },
    ])
    const m = audioManifest(k)
    expect(m.slots.slice(0, AUDIO_SLOTS.length).map((s) => s.id)).toEqual(AUDIO_SLOTS.map((s) => s.id))
    const famIds = m.slots.slice(AUDIO_SLOTS.length).map((s) => s.id)
    expect(famIds).toEqual([
      'bgm_d_ghost', 'bgm_d_neon', 'bgm_d_rust', 'bgm_n_neon', 'bgm_n_rust', 'bgm_f_bar', 'bgm_f_clinic', 'amb_ds_checkpoint', 'amb_ds_gang_war',
    ])
    const by = (id: string) => m.slots.find((s) => s.id === id)!
    expect(by('bgm_d_neon')).toMatchObject({ channel: 'bgm', group: 'city', family: 'bgm_d_', target: 'neon', label: '在霓虹區（白天）' })
    expect(by('bgm_d_neon').orphan).toBeUndefined()
    expect(by('bgm_d_neon').asset).toEqual({ id: 'bgm_d_neon', channel: 'bgm', src: ['neon.ogg', 'neon.mp3'], gain: 1, loop: true, cooldown_ms: 0, name: '霓虹區的白天' })
    expect(by('bgm_d_ghost')).toMatchObject({ orphan: true, target: 'ghost', label: '在ghost（白天）' })
    expect(by('bgm_d_rust').asset).toBeNull()
    expect(by('amb_ds_gang_war').asset!.loop).toBe(false)
    expect(by('sfx_hit').asset).toMatchObject({ src: ['synth:hit'], loop: false, gain: 1 })
    expect(by('bgm_title').asset).toBeNull()
    // 群組
    const all = Object.values(m.groups).flat()
    expect(all.length).toBe(m.slots.length)
    expect(new Set(all).size).toBe(all.length)
    expect(Object.keys(m.groups)).toEqual([...AUDIO_GROUPS])
    expect(m.groups.title).toEqual(['bgm_title'])
    expect(m.groups.ui).toEqual(AUDIO_SLOTS.filter((s) => s.channel === 'ui').map((s) => s.id))
    expect(m.groups.city).toEqual(expect.arrayContaining(['bgm_day', 'bgm_d_neon', 'amb_ds_gang_war']))
    expect(m.rule).toEqual(DEFAULT_AUDIO_RULE)
  })

  it('製作名單：有 license 而且不全是合成音的，同一個授權、作者、網址併成一列；合成音與沒寫授權的不進', () => {
    const k = placesKernel()
    k.content.load(AUDIO_ASSET_KIND, [
      { id: 'sfx_hit', src: 'synth:hit', license: { name: 'CC0' } },
      { id: 'bgm_day', src: 'day.ogg', license: { name: 'CC0', author: '甲' } },
      { id: 'bgm_night', src: ['synth:hit', 'night.ogg'], license: { name: 'CC0', author: '甲' } },
      { id: 'bgm_d_neon', src: 'neon.ogg', license: { name: 'CC BY 4.0', author: '乙', url: 'https://example.org/neon' } },
      { id: 'bgm_home', src: 'home.ogg' },
    ])
    const credits = audioManifest(k).credits
    expect(credits).toHaveLength(2)
    expect(credits).toEqual(expect.arrayContaining([
      { license: 'CC0', author: '甲', slots: ['bgm_day', 'bgm_night'] },
      { license: 'CC BY 4.0', author: '乙', url: 'https://example.org/neon', slots: ['bgm_d_neon'] },
    ]))
  })
})

describe('世界包只改對照；Game.audio 唯讀（1600）', () => {
  const BASE = { id: 'test_audio', content: { [AUDIO_ASSET_KIND]: [{ id: 'sfx_hit', src: 'synth:hit' }, { id: 'ui_click', src: 'synth:click' }] } }
  const PLAYER = {
    format: 'cpp-worldpack', id: 'my_sounds', name: '我的聲音', version: 1, role: 'player',
    content: { [AUDIO_ASSET_KIND]: [{ id: 'sfx_hit', src: 'hit.ogg' }, { id: 'bgm_day', src: 'https://example.org/day.ogg' }] },
  }

  it('疊一個包把 sfx_hit 換成 hit.ogg（沒有授權也收）；清單裡是新的、pack 是那個包；提示的槽不變', () => {
    const { game } = makeGame({ content: [BASE], packs: [PLAYER] })
    expect(game.loadReport.packs.at(-1)).toMatchObject({ id: 'my_sounds', status: 'ok' })
    const m = game.audio.manifest()
    const hit = m.slots.find((s) => s.id === 'sfx_hit')!
    expect(hit.asset!.src).toEqual(['hit.ogg'])
    expect(hit.pack).toBe('my_sounds')
    expect(m.slots.find((s) => s.id === 'ui_click')!.pack).toBe('test_audio')
    expect(m.slots.find((s) => s.id === 'bgm_day')!.asset!.src).toEqual(['https://example.org/day.ogg'])
    expect(m.credits).toEqual([])
    expect(slotsOf(game.audio.cues([rep({ timeline: [beat('hit')] })]))).toEqual(['sfx_hit'])
  })

  it('Game.audio 的每個函式都不改 game.state', () => {
    const { game } = makeBattleGame({ battle: 'boss' })
    const before = JSON.stringify(game.state)
    game.audio.cues([...game.state.reports, rep({ kind: 'gig', changes: [{ op: 'cred', delta: 5 }], timeline: [beat('hit')] })])
    const ctx = game.audio.context({ title: false })
    game.audio.music(ctx)
    game.audio.music()
    game.audio.manifest()
    expect(JSON.stringify(game.state)).toBe(before)
  })

  it('開打的那份報告推得出 battle.start 的音（真的報告）', () => {
    const { game } = makeBattleGame({ battle: 'encounter' })
    const last = game.state.reports.at(-1)!
    expect(slotsOf(game.audio.cues([last]))).toContain('sfx_battle_start')
  })
})
