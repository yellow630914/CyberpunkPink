// 0ej（dev/work/0ej-recording-trait.md；dev/adr/0109；不變式 (待編號) A～E）：內建錄影的特性 recording 接到錄影等級 rec_grade。
//   使用者在瀏覽器回報：裝著「標準義眼-100」，「素材與剪片」卻說沒有任何鏡頭。根因：媒體只認 rec_grade，正式包沒有任何東西給它；
//   設計（MEDIA 2.2 節、ITEMS 2.13、3.1 節）是零件或設計圖的特性 recording 就是錄影義體，等級是義體的等級（設計圖的等級）。
//   標準義眼照使用者裁決 B（2026-12-10）：不算錄影義體，說明拿掉「也能把自己看到的畫面錄下來」。
// 用正式包（engine/packs/base/pack.json 疊在規則包上），建角照玩家的方式（出身蜂巢、買標準義眼-100），之後的義體用內建來源的效果 cyber_install 裝上（事件與契約用的同一條路）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { GameState } from '../../src'
import { Game, productOf, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { RECORDING_TRAIT, cyberOf, cyberView, traitEffects } from '../../src/features/cyberware'
import { MEDIA_REC_STAT, isRecording, lensesOf, mediaView, readMedia, recorderOf } from '../../src/features/media'
import { applyEffects } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

/** 建角草稿：出身蜂巢、建議組合，第 6 步買一隻標準義眼-100（使用者截圖的那一局）。 */
function draft(g: Game, cyber: string[] = ['cyb_standard_eye_100']): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = C.origin!.find((x) => x.id === 'hive')!
  const favor = o.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    gear: o.suggested.gear, bridge: o.suggested.bridge, cyber: cyber.map((blueprint) => ({ blueprint })),
  } as CreationDraft
}

const started = (cyber?: string[]): Game => {
  const g = newFormal()
  g.newGame({ seed: 7, setup: (st, k) => buildCreationReport(k, st, draft(g, cyber)) })
  return g
}

const recGrade = (g: Game, state: GameState = g.state, who = 'pc'): number => g.k.stats.stat(state, who, MEDIA_REC_STAT)
const install = (g: Game, effect: Rec): void => expect(applyEffects(g, [{ kind: 'cyber_install', ...effect }]).errors).toEqual([])
const bpIds = (g: Game): string[] => cyberOf(g.state, 'pc').map((p) => p.bp)

/** 正式包裡帶 recording 的零件（ITEMS 2.6 節錄影眼、特寫、反光板……；2.3 節播報員、聚光 Take 3；第 13 節以後的具名零件）。 */
const RECORDING_PARTS = [
  'part_announcer_final_take', 'part_announcer_take_2', 'part_announcer_take_3', 'part_closeup_final_take', 'part_closeup_take_3', 'part_cole_eye', 'part_first_post',
  'part_intern_badge', 'part_recording_eye_take_2', 'part_recording_eye_take_3', 'part_reflector', 'part_spotlight_take_3', 'part_thousand_eyes', 'part_voice_recorder',
]
/** 原廠組合（stock）就是錄影義體的設計圖與錄影等級（＝設計圖的等級）。聚光橋兩張的 recording 寫在設計圖上（ITEMS 3.1 節「聚光的錄影是設計圖的一部分」）。 */
const RECORDING_STOCK: Record<string, number> = {
  cyb_footage_vault_take_3: 3, cyb_kaleido_spotlight_final_take: 4, cyb_kaleido_spotlight_take_3: 3, cyb_lens_final_take: 4, cyb_lens_take_2: 2, cyb_lens_take_3: 3, cyb_live_scene_take_3: 3,
}

describe('0ej 盤點：正式包裡會帶 recording 的零件與設計圖', () => {
  const g = newFormal()
  it('帶 recording 的零件就是這 14 個；標準義眼的三個零件不帶（裁決 B）', () => {
    const got = C.part!.filter((p) => Array.isArray(p.traits) && p.traits.includes(RECORDING_TRAIT)).map((p) => p.id).sort()
    expect(got).toEqual(RECORDING_PARTS)
    for (const id of ['part_standard_sensor_array_100', 'part_standard_chip_100', 'part_balanced_alloc_100']) expect(C.part!.find((p) => p.id === id)!.traits ?? []).not.toContain(RECORDING_TRAIT)
  })
  it('設計圖上的 traits：只有兩張聚光橋寫 recording', () => {
    // 武器設計圖另有 unhackable（0km-W8b）與 smart（0km-W19）；這裡只看 recording
    const got = C.blueprint!.filter((b) => Array.isArray(b.traits) && b.traits.includes(RECORDING_TRAIT)).map((b) => [b.id, b.traits])
    expect(got).toEqual([['cyb_kaleido_spotlight_take_3', ['recording']], ['cyb_kaleido_spotlight_final_take', ['recording']]])
  })
  it('原廠組合帶 recording 的義體與它的錄影等級（＝設計圖的等級）；標準義眼不在裡面', () => {
    const got: Record<string, number> = {}
    for (const b of C.blueprint!) {
      if (b.kind !== 'cyberware') continue
      const info = productOf(g.k.content, b.id)
      const e = info ? traitEffects(info).find((x) => x.stat === MEDIA_REC_STAT) : undefined
      if (e) got[b.id] = e.amount
    }
    expect(got).toEqual(RECORDING_STOCK)
    for (const id of ['cyb_standard_eye_100', 'cyb_standard_eye_200', 'cyb_standard_eye_300']) {
      expect(productOf(g.k.content, id)!.traits).not.toContain(RECORDING_TRAIT)
      expect(C.blueprint!.find((b) => b.id === id)!.desc).not.toContain('錄')
    }
  })
})

describe('不變式 (待編號) A：裝著標準義眼（照現況）沒有鏡頭；裝上錄影眼之後有一個錄影義體的鏡頭，錄得到', () => {
  it('建角買了標準義眼-100：rec_grade 0、沒有鏡頭、素材與剪片的鏡頭清單是空的、這一刻沒有在錄', () => {
    const g = started()
    expect(bpIds(g)).toContain('cyb_standard_eye_100')
    expect(recGrade(g)).toBe(0)
    expect(lensesOf(g.k, g.state)).toEqual([])
    expect(mediaView(g.k, g.state).lenses).toEqual([])
    expect(recorderOf(g.k, g.state)).toBeNull()
    expect(isRecording(g.k, g.state)).toBe(false)
  })

  it('裝上鏡頭 Take 3（錄影眼 Take 3＋聚光 Take 3，兩個零件都帶 recording）：rec_grade 3（義體的等級，不是 3＋3）、主角的 POV、錄得到', () => {
    const g = started()
    install(g, { blueprint: 'cyb_lens_take_3' })
    expect(recGrade(g)).toBe(3)
    const lenses = lensesOf(g.k, g.state)
    expect(lenses).toHaveLength(1)
    expect(lenses[0]).toMatchObject({ id: 'implant:pc', kind: 'implant', pov: { kind: 'self_pov', who: 'pc' }, by: 'pc', grade: 3, live: true })
    const view = mediaView(g.k, g.state)
    expect(view.lenses).toHaveLength(1)
    expect(view.recorder).toMatchObject({ id: 'pc', grade: 3 })
    expect(view.recording).toBe(true)
    expect(isRecording(g.k, g.state)).toBe(true)
    // 一件事（媒體的掛點 media.record，事件與直播用的那一條）：記下一則，拍的人是主角、等級 3、主角的 POV
    const before = Object.keys(readMedia(g.state).records).length
    const changes = g.k.hooks.run('media.record' as never, { state: g.state, source: { kind: 'event', ref: 'ev_0ej' }, label: '一件事' } as never).flatMap((r) => r.result as never[])
    g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試：記一則。' } } as never)
    const recs = Object.values(readMedia(g.state).records)
    expect(recs.length).toBe(before + 1)
    expect(recs.at(-1)).toMatchObject({ by: 'pc', grade: 3, pov: { kind: 'self_pov', who: 'pc' } })
  })

  it('角色畫面的那一件列出「錄影等級 3」（cyberView 的效果）；標準義眼那一件沒有', () => {
    const g = started()
    install(g, { blueprint: 'cyb_lens_take_3' })
    const pieces = cyberView(g.k, g.state, 'pc').parts.flatMap((p) => p.pieces).filter((p) => p !== null)
    expect(pieces.find((p) => p!.bp === 'cyb_lens_take_3')!.effects).toContainEqual({ stat: MEDIA_REC_STAT, amount: 3 })
    expect(pieces.find((p) => p!.bp === 'cyb_standard_eye_100')!.effects.some((e) => 'stat' in e && e.stat === MEDIA_REC_STAT)).toBe(false)
  })
})

describe('不變式 (待編號) B：錄影等級是義體的等級（設計圖的等級），不是零件的等級；組裝時裝了帶內建錄影的零件也算', () => {
  it('標準義眼-300（III）換上錄影眼 Take 2（II）當感測器：rec_grade 3', () => {
    const g = started([])
    install(g, { blueprint: 'cyb_standard_eye_300', parts: { sensor: 'part_recording_eye_take_2', chip: 'part_standard_chip_300', software: 'part_balanced_alloc_300' } })
    expect(recGrade(g)).toBe(3)
    expect(lensesOf(g.k, g.state).map((l) => [l.kind, l.grade])).toEqual([['implant', 3]])
  })
  it('標準義眼-100（I）換上第一則（II，超規）：rec_grade 1', () => {
    const g = started([])
    install(g, { blueprint: 'cyb_standard_eye_100', parts: { sensor: 'part_first_post', chip: 'part_standard_chip_100', software: 'part_balanced_alloc_100' } })
    expect(recGrade(g)).toBe(1)
  })
  it('錄影眼的設計圖換掉兩個帶 recording 的零件：不再是錄影義體（內建錄影是零件帶的）', () => {
    const g = started([])
    install(g, { blueprint: 'cyb_lens_take_3', parts: { sensor: 'part_standard_sensor_array_300', chip: 'part_mirror_core_take_3', software: 'part_balanced_alloc_300' } })
    expect(recGrade(g)).toBe(0)
    expect(lensesOf(g.k, g.state)).toEqual([])
  })
})

describe('不變式 (待編號) C：同一個人好幾件錄影義體，rec_grade 取最高的一件、不相加', () => {
  it('鏡頭 Take 2（II，眼）＋現場 Take 3（III，耳喉）：rec_grade 3，不是 5；只有一個錄影義體的鏡頭', () => {
    const g = started([])
    install(g, { blueprint: 'cyb_lens_take_2' })
    expect(recGrade(g)).toBe(2)
    install(g, { blueprint: 'cyb_live_scene_take_3' })
    expect(recGrade(g)).toBe(3)
    expect(lensesOf(g.k, g.state).filter((l) => l.kind === 'implant')).toHaveLength(1)
  })
})

describe('不變式 (待編號) D：壞掉、關掉、休養中、重創失效的義體不算', () => {
  it('授權鎖關掉（cyber_lock）：0；解開（cyber_unlock）：回到 3', () => {
    const g = started()
    install(g, { blueprint: 'cyb_lens_take_3' })
    expect(applyEffects(g, [{ kind: 'cyber_lock', bp: 'cyb_lens_take_3', on: true }]).errors).toEqual([])
    expect(recGrade(g)).toBe(0)
    expect(lensesOf(g.k, g.state)).toEqual([])
    expect(applyEffects(g, [{ kind: 'cyber_unlock', bp: 'cyb_lens_take_3' }]).errors).toEqual([])
    expect(recGrade(g)).toBe(3)
  })
  it('休養中（ready_at 在之後）、壞了（off.why broken）：0', () => {
    const g = started()
    install(g, { blueprint: 'cyb_lens_take_3' })
    const edit = (fn: (p: Rec) => void): GameState => {
      const st = structuredClone(g.state)
      const piece = (st.actors.pc!.ext.cyber as { pieces: Rec[] }).pieces.find((p) => p.bp === 'cyb_lens_take_3')!
      fn(piece)
      return st
    }
    const now = toMinutes(g.state.time)
    expect(recGrade(g, edit((p) => { p.ready_at = now + 600 }))).toBe(0)
    expect(recGrade(g, edit((p) => { p.off = { why: 'broken' } }))).toBe(0)
    expect(recGrade(g, edit(() => {}))).toBe(3)
  })
  it('頭的重創（狀況 wound_head）打壞眼睛那一件：0', () => {
    const g = started([])
    install(g, { blueprint: 'cyb_lens_take_3' })
    const st = structuredClone(g.state)
    const pc = st.actors.pc as Rec
    pc.conditions = [...(pc.conditions ?? []), { id: 'wound_head' }]
    expect(recGrade(g, st)).toBe(0)
  })
})

describe('不變式 (待編號) E：設計圖上的 recording（聚光橋）換零件也拿不掉', () => {
  /** 橋不能用 cyber_install 裝（換橋是另一種手術）：直接把一件橋放進狀態，只看被動效果。 */
  const withBridge = (g: Game, bp: string, parts?: Record<string, string>): GameState => {
    const st = structuredClone(g.state)
    const ext = st.actors.pc!.ext.cyber as { pieces: Rec[] }
    const stock = C.blueprint!.find((b) => b.id === bp)!.stock as Record<string, string>
    ext.pieces = [...ext.pieces.filter((p) => p.slot !== 'bridge'), { uid: 'pr_0ej', bp, kind_of: 'blueprint', slot: 'bridge', sink: 6, at: 0, registered: false, state: 'new', parts: parts ?? { ...stock } }]
    return st
  }
  it('聚光 Final Take（IV）：原廠的軟體 聚光 Final Take 不帶 recording，設計圖帶：rec_grade 4', () => {
    const g = started([])
    expect(C.part!.find((p) => p.id === 'part_spotlight_final_take')!.traits ?? []).not.toContain(RECORDING_TRAIT)
    expect(recGrade(g, withBridge(g, 'cyb_kaleido_spotlight_final_take'))).toBe(4)
  })
  it('聚光 Take 3（III）把軟體換成均衡配分：rec_grade 照樣 3', () => {
    const g = started([])
    expect(recGrade(g, withBridge(g, 'cyb_kaleido_spotlight_take_3', { chip: 'part_mirror_core_take_3', neuron: 'part_focus_take_3', software: 'part_balanced_alloc_300' }))).toBe(3)
  })
  it('蜂巢通用型-100（建議組合的橋）：0', () => {
    const g = started([])
    expect(bpIds(g)).toContain('cyb_hive_generic_100')
    expect(recGrade(g)).toBe(0)
  })
})
