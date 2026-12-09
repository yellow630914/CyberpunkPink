// 待修 0af（cpp-architect；dev/work/0ae-0af.md；dev/adr/0084；不變式 2785～2787）：一段活動收合之後，被收掉的報告 id 找得到收它的那一份。
// 做法：提交時核心記下這一份收掉了哪幾份（Report.folded：id 與任務鏈），別處存著的 id 不改，查的時候經 resolveReport、resolveChainReport。
// 成人場景（report.fold）、戰鬥（battle fold）都一樣；媒體的錄影素材 source.report（戰鬥最後一步）、任務鏈的每一步都對得回結束那一則。
// 內容一律用測試自帶的最小假資料；describe 的標題以「不變式 <號碼>」開頭。

import { describe, expect, it } from 'vitest'
import type { Actor, ContentPack, Feature, GameState, Kernel, Report, ReportDraft } from '../../src'
import { FOLD_OP, FakeProvider, foldChange, foldRefsOf, foldedInto, isFoldEnd, resolveChainReport, resolveReport } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { mediaFeature, readMedia } from '../../src/features/media'
import type { SceneRaw, SceneSetup } from '../../src/features/scene'
import { sceneFeature, sceneRawOf } from '../../src/features/scene'
import { BATTLE_SETUPS, METER_CONTENT, TEST_COMBAT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type G = ReturnType<typeof makeGame>['game']

const sys = (o: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'system', action: 'toy.step', location: {}, party: [], timeline: [{ layer: 'meat', text: '一步。' }], changes: [], outcome: { result: 'ok', summary: '一步。' }, ...o,
})
const one = (g: G, d: ReportDraft): Report => g.commit(d)[0]!

// ======================================================================
describe('不變式 2785：提交時記下這一份收掉了哪幾份（Report.folded）', () => {
  it('report.fold：收掉的每一份照順序記 id 與任務鏈（有才有）；不相干的不記；收的那一份自己不在裡面', () => {
    const { game: g } = makeGame()
    const a = one(g, sys({ fold: 'toy:a', chain: 'c1' }))
    const other = one(g, sys({ action: 'toy.other', chain: 'c9' }))
    const b = one(g, sys({ fold: 'toy:a' }))
    const c = one(g, sys({ fold: 'toy:a', chain: 'c3' }))
    const end = one(g, sys({ action: 'toy.end', changes: [foldChange('toy:a')] }))
    expect(end.folded).toEqual([{ id: a.id, chain: 'c1' }, { id: b.id }, { id: c.id, chain: 'c3' }])
    // 狀態裡那一份也一樣（applyReport 照樣放進 reports）
    expect(g.state.reports.find((r) => r.id === end.id)!.folded).toEqual(end.folded)
    expect(g.state.reports.map((r) => r.id)).toEqual(expect.arrayContaining([other.id, end.id]))
    expect(g.state.reports.some((r) => r.id === a.id || r.id === b.id || r.id === c.id)).toBe(false)
  })

  it('沒收任何一份的沒有 folded 這個鍵（沒帶 fold 變更、帶了但沒有可收的）；草稿自己寫的 folded 不算', () => {
    const { game: g } = makeGame()
    const plain = one(g, sys())
    expect('folded' in plain).toBe(false)
    const empty = one(g, sys({ changes: [foldChange('toy:none')] }))
    expect('folded' in empty).toBe(false)
    const forged = one(g, { ...sys(), folded: [{ id: plain.id, chain: 'x' }] } as unknown as ReportDraft)
    expect('folded' in forged).toBe(false)
    expect(resolveReport(g.state, plain.id)!.id).toBe(plain.id)
    // 草稿寫了、這一份也真的收了：只記真的收掉的
    one(g, sys({ fold: 'toy:b' }))
    const real = one(g, { ...sys({ changes: [foldChange('toy:b')] }), folded: [{ id: 'r999' }] } as unknown as ReportDraft)
    expect(real.folded!.map((f) => f.id)).not.toContain('r999')
    expect(real.folded).toHaveLength(1)
  })

  it('收掉一份結束的報告：它收過的攤平接在它後面（巢狀的也找得到最外面那一份），同一個 id 只記一次', () => {
    const { game: g } = makeGame()
    const a = one(g, sys({ fold: 'toy:in', chain: 'ca' }))
    const inner = one(g, sys({ action: 'toy.inner_end', fold: 'toy:out', chain: 'cin', changes: [foldChange('toy:in')] }))
    const outer = one(g, sys({ action: 'toy.outer_end', changes: [foldChange('toy:out')] }))
    expect(outer.folded).toEqual([{ id: inner.id, chain: 'cin' }, { id: a.id, chain: 'ca' }])
    expect(resolveReport(g.state, a.id)!.id).toBe(outer.id)
    expect(resolveChainReport(g.state, 'ca')!.id).toBe(outer.id)
  })

  it('foldRefsOf 是純函式：只看「前有、後沒有」，不管是哪一種變更收的；什麼都沒少是 []', () => {
    const r = (id: string, chain?: string): Report => ({ ...sys(), id, time: { start: { day: 1, minute: 0 }, end: { day: 1, minute: 0 } }, ...(chain ? { chain } : {}) }) as unknown as Report
    const before = { reports: [r('r1', 'c1'), r('r2'), r('r3', 'c3')] }
    expect(foldRefsOf(before, { reports: before.reports })).toEqual([])
    expect(foldRefsOf(before, { reports: [before.reports[1]!] })).toEqual([{ id: 'r1', chain: 'c1' }, { id: 'r3', chain: 'c3' }])
    expect(FOLD_OP).toBe('report.fold')
  })
})

// ======================================================================
describe('不變式 2786：被收掉的 id 找得到收它的那一份（resolveReport、resolveChainReport、foldedInto）', () => {
  it('resolveReport：還在就是它；被收掉了是收它的那一份；都沒有是 undefined。foldedInto 只回收它的那一份', () => {
    const { game: g } = makeGame()
    const a = one(g, sys({ fold: 'toy:a', chain: 'c1' }))
    const keep = one(g, sys({ action: 'toy.keep', chain: 'c2' }))
    const end = one(g, sys({ action: 'toy.end', chain: 'c3', changes: [foldChange('toy:a')] }))
    expect(resolveReport(g.state, a.id)!.id).toBe(end.id)
    expect(foldedInto(g.state, a.id)!.id).toBe(end.id)
    expect(resolveReport(g.state, keep.id)!.id).toBe(keep.id)
    expect(foldedInto(g.state, keep.id)).toBeUndefined()
    expect(resolveReport(g.state, 'r999')).toBeUndefined()
    // 任務鏈：收掉的那一步的鏈對到結束那一則；自己的鏈對到自己
    expect(resolveChainReport(g.state, 'c1')!.id).toBe(end.id)
    expect(resolveChainReport(g.state, 'c2')!.id).toBe(keep.id)
    expect(resolveChainReport(g.state, 'c3')!.id).toBe(end.id)
    expect(resolveChainReport(g.state, 'nope')).toBeUndefined()
  })

  it('戰鬥：錄影素材的 source.report 指到戰鬥的最後一步（被收掉了），resolveReport 找到戰鬥結束那一則；它的 folded 就是每一步', async () => {
    const g = mediaGame()
    g.startBattle(BATTLE_SETUPS.encounter())
    const b = structuredClone(g.state.battle!)
    b.result = { outcome: 'win', text: '結束。' }
    g.commit({ kind: 'combat', action: 'battle.step', location: {}, party: [], timeline: [{ layer: 'meat', text: '打完了。' }], changes: [{ op: 'battle', state: b, step: true }], outcome: { result: 'win', summary: '結束。' } }, { attach: true, turn: false })
    const steps = [...g.state.battle!.steps]
    expect(steps.length).toBeGreaterThan(0)
    const r = await g.finishBattle()
    expect(r.status, r.reason).toBe('applied')
    const rec = Object.values(readMedia(g.state).records).at(-1)!
    expect(rec.source.kind).toBe('battle')
    const ref = rec.source.report!
    expect(ref).toBe(steps.at(-1))
    expect(g.state.reports.some((x) => x.id === ref)).toBe(false)
    const end = resolveReport(g.state, ref)!
    expect(end).toBeDefined()
    expect(isFoldEnd(end)).toBe(true)
    expect(end.folded!.map((f) => f.id)).toEqual(steps)
  })

  it('成人場景：每一步是一條任務鏈；結束之後每一步的鏈與 id 都對到 scene.end 那一則', async () => {
    const g = sceneGame()
    expect((await g.sceneBegin(mutual())).status).toBe('applied')
    expect((await g.sceneStep({ kind: 'talk', target: 'npc_ann', text: '你好。' })).status).toBe('applied')
    for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) expect((await g.sceneStep()).status).toBe('applied')
    const key = `scene:${raw(g).id}`
    const stepsBefore = g.state.reports.filter((x) => x.fold === key).map((x) => ({ id: x.id, ...(x.chain ? { chain: x.chain } : {}) }))
    expect(stepsBefore.length).toBeGreaterThan(1)
    // full 模式的說話與對方的一步走 scene_round 這條鏈：報告帶鏈的 id（開場那一份不是鏈做的）
    const chained = stepsBefore.filter((s) => s.chain !== undefined)
    expect(chained.length).toBeGreaterThanOrEqual(1)
    const done = await g.sceneFinish()
    expect(done.status, done.reason).toBe('applied')
    await g.textIdle()
    const end = g.state.reports.find((x) => x.action === 'scene.end')!
    expect(end.folded).toEqual(stepsBefore)
    for (const s of stepsBefore) expect(resolveReport(g.state, s.id)!.id).toBe(end.id)
    for (const s of chained) expect(resolveChainReport(g.state, s.chain!)!.id).toBe(end.id)
    // 結束那一則自己的鏈對到自己
    expect(resolveChainReport(g.state, end.chain!)!.id).toBe(end.id)
  })
})

// ======================================================================
describe('不變式 2787：存檔相容（Report.folded 是選填欄位）', () => {
  it('存讀一輪 folded 照樣在、照樣找得到；舊存檔（結束那一份沒有 folded）找不到，不丟錯；存檔格式的版本不變', () => {
    const { game: g } = makeGame()
    const version = g.state.version
    const a = one(g, sys({ fold: 'toy:a', chain: 'c1' }))
    const end = one(g, sys({ action: 'toy.end', changes: [foldChange('toy:a')] }))
    const raw0 = g.save()
    const { game: h } = makeGame()
    expect(h.load(raw0)).toBeNull()
    expect(h.state.version).toBe(version)
    expect(h.state.reports.find((r) => r.id === end.id)!.folded).toEqual([{ id: a.id, chain: 'c1' }])
    expect(resolveReport(h.state, a.id)!.id).toBe(end.id)
    // 舊存檔：收合是 0af 之前做的，結束那一份沒有 folded
    const old: GameState = structuredClone(h.state)
    delete old.reports.find((r) => r.id === end.id)!.folded
    expect(resolveReport(old, a.id)).toBeUndefined()
    expect(resolveChainReport(old, 'c1')).toBeUndefined()
    expect(foldedInto(old, a.id)).toBeUndefined()
  })
})

// ---- 戰鬥與媒體的最小假資料（照 tests/features/M5-media-chain.test.ts 縮小） ----

const REC_TOY: Feature = {
  id: 'rec_toy',
  install(k: Kernel) {
    k.stats.addStatProvider('rec_grade', 'rec_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
    })
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'rec_toy', validate: () => [] })
  },
}
const REC_PACK: ContentPack = { id: 'rec_toy_pack', content: { district: [{ id: 'd_a', name: '甲區' }] } }

function mediaGame(): G {
  return makeGame({ features: [mediaFeature, REC_TOY, TEST_COMBAT], content: [REC_PACK], pc: { ext: { rec: 1 } } }).game
}

// ---- 成人場景的最小假資料（照 tests/features/FIX-scene-said.test.ts 縮小） ----

const SCENE_PACK: ContentPack = {
  id: 'fix_0af_scene',
  content: {
    night_skill: [{ id: 'nt_a', name: '搭手', scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} } }],
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
      links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }],
    }],
    item: [],
    tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const TENDENCY = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }

function sceneGame(): G {
  const ann: Actor = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: ['nt_a'], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [SCENE_PACK, METER_CONTENT],
    pc: { ext: { bridge, scene: { skills: ['nt_a'], positions: [] }, tendency: TENDENCY } },
    actors: [ann],
    // 假的服務商、full 模式：玩家說話與對方的每一步都走 scene_round 這條任務鏈（closing 模式中途的步驟直接提交，沒有鏈）
    fake: new FakeProvider(), ai: { ai: 1, sceneAi: 'full' },
  }).game
}
const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
const mutual = (): SceneSetup => ({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'] }) as SceneSetup
