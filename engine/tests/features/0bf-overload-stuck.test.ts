// 回歸測試：dev/work/0bf-overload-stuck.md（使用者 2026-12-09：「成人場景主角三次過載後，直接卡在場景中」）。
// 規格：LEWD_SYSTEM 3.5 節第六點（強制結束：主角餘韻疊滿之後又高潮，主角失神，場景結束）、CORE_RULES 4.2 節（承受層數：主角基礎 3 層，疊滿再過載就倒下）。
// 不變式 2848： 成人場景裡主角過載到餘韻疊滿（第三次）之後場景還在、行動與「停下」都做得到；再過載一次（第四次）一定以 pc_out 收尾，回到沒有活動的狀態；AI 開著時收尾鏈照常。
//
// 調查紀錄（沒有重現出「卡住」）：固定種子、AI 關，讓主角連續過載到失神，引擎每一步都照規格——第三次過載之後餘韻 3／3、輪到誰、可做的行動、「停下」都正常，
// 第四次過載由 climax() 設 ended = 'pc_out'，endDraft 結算、activity 結束。這份測試把這條路釘住（AI 關、AI 的 closing 與 full 都走一遍），之後若有人動壞，這裡會先紅。
// 內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState } from '../../src'
import { FakeProvider } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { sceneFeature, sceneOptions, sceneRawOf } from '../../src/features/scene'
import type { SceneSetup } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const PACK: ContentPack = {
  id: 'overload_stuck',
  content: {
    night_skill: [],
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
      links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'front'], to: ['b', 'front'] }],
    }],
    item: [],
    tendency_tag: [],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const SETUP: SceneSetup = { with: ['npc_ann'], nature: 'mutual', mode: 'simple' } as SceneSetup

function game(o: { fake?: FakeProvider; sceneAi?: 'closing' | 'full' } = {}) {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { ...BRIDGE, sensitivity: 100 } } })
  return makeGame({
    seed: 11,
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge: BRIDGE, scene: { skills: [], positions: [] } } },
    actors: [ann],
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.sceneAi ? { sceneAi: o.sceneAi } : {}) } } : { ai: { ai: 0 } }),
  }).game
}
type G = ReturnType<typeof game>

const pcOf = (g: G) => g.state.actors.pc!
const raw = (g: G) => sceneRawOf(g.state)!
const stateOf = (g: G): GameState => g.state

/** 把主角的感載墊到只差一點就過載，再讓場景往下走（撫摸接上之後挑逗＋連接每回合加感載），直到主角的餘韻多了一層或場景結束。 */
async function overloadOnce(g: G): Promise<void> {
  if (raw(g).turn !== raw(g).pc) throw new Error('不是主角的回合')
  const before = pcOf(g).afterglow
  // 直接把感載推到上限前一點（測試直接改狀態；場景進行中不收別的報告）：測的是過載之後的流程，不是感載怎麼算
  pcOf(g).load = 34
  const o = sceneOptions(g.k, g.state)!
  const touch = o.basics.find((b) => b.blocks.length === 0)
  // 還沒碰到彼此：先撫摸；已經接觸：挑逗（雙方感載各加骰）也會讓主角過載
  const input = touch && raw(g).links.length === 0 ? touch.input : ({ kind: 'tease' } as const)
  for (let i = 0; i < 12 && sceneRawOf(g.state) && pcOf(g).afterglow === before; i++) {
    const r = await g.sceneStep(raw(g).turn === raw(g).pc ? input : undefined)
    expect(r.status, r.reason).toBe('applied')
    if (sceneRawOf(g.state) && raw(g).turn === raw(g).pc && pcOf(g).afterglow === before) g.state.actors.pc!.load = Math.max(pcOf(g).load, 34)
  }
}

describe('主角連續過載：第三次之後場景還在，第四次失神結束（AI 關）', () => {
  it('第一到第三次：餘韻 1、2、3，場景不結束，輪到主角時行動與停下都做得到；第四次：pc_out、場景收掉、沒有活動', async () => {
    const g = game()
    expect(g.sceneRoute()).toBe('pure')
    await g.sceneBegin(SETUP)
    for (let n = 1; n <= 3; n++) {
      await overloadOnce(g)
      expect(sceneRawOf(g.state), `第 ${n} 次過載之後場景要還在`).not.toBeNull()
      expect(pcOf(g).afterglow).toBe(n)
      // 對方的回合走完、交回主角：UI 的 partnerTurn 就是這樣走
      for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) expect((await g.sceneStep()).status).toBe('applied')
      expect(raw(g).turn).toBe(raw(g).pc)
      const o = sceneOptions(g.k, g.state)!
      expect(o.actions.find((a) => a.id === 'stop')!.blocks, '「停下」永遠做得到').toEqual([])
      expect(o.actions.some((a) => a.id !== 'stop' && a.blocks.length === 0) || o.end_turn.blocks.length === 0, '至少還有別的行動或結束回合').toBe(true)
    }
    expect(pcOf(g).afterglow).toBe(3)
    expect(raw(g).seats[0]!.climax).toBe(3)
    // 第四次：餘韻疊滿之後又高潮
    await overloadOnce(g)
    for (let i = 0; i < 40 && sceneRawOf(g.state); i++) await g.sceneStep(raw(g).turn === raw(g).pc ? { kind: 'end_turn' } : undefined)
    expect(sceneRawOf(g.state)).toBeNull()
    const end = g.state.reports.filter((r) => r.action === 'scene.end').at(-1)!
    expect(end.outcome.result).toBe('pc_out')
    expect(end.timeline.some((b) => b.text === '你失神了。')).toBe(true)
    expect(pcOf(g).afterglow).toBe(3)
    expect(pcOf(g).load).toBe(0)
    // 回到沒有活動的狀態：沒有進行中的成人場景，別的報告收得進來
    expect(g.k.activity.active(stateOf(g)).map((a) => a.kind)).not.toContain('scene')
    expect(g.blockOf('free_action')).toBeNull()
  })

  it('主角自己按「停下」在餘韻 3／3 時也照常結束（stop）', async () => {
    const g = game()
    await g.sceneBegin(SETUP)
    for (let n = 1; n <= 3; n++) {
      await overloadOnce(g)
      for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) await g.sceneStep()
    }
    expect(pcOf(g).afterglow).toBe(3)
    const r = await g.sceneFinish()
    expect(r.status).toBe('applied')
    expect(r.ended).toBe(true)
    expect(sceneRawOf(g.state)).toBeNull()
    expect(g.state.reports.filter((x) => x.action === 'scene.end').at(-1)!.outcome.result).toBe('stop')
  })
})

describe('AI 開著：收尾鏈照常（假的服務商）', () => {
  for (const route of ['closing', 'full'] as const) {
    it(`${route}：第四次過載讓場景失神結束，鏈套用、場景收掉；寫正文被拒絕也不擋場景結束`, async () => {
      const fake = new FakeProvider({ byTask: { narrate: [{ refusal: true }, { refusal: true }, { refusal: true }] } })
      const g = game({ fake, sceneAi: route })
      expect(g.sceneRoute()).toBe(route)
      await g.sceneBegin(SETUP)
      for (let n = 1; n <= 3; n++) {
        await overloadOnce(g)
        for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) expect((await g.sceneStep()).status).toBe('applied')
        expect(sceneRawOf(g.state)).not.toBeNull()
      }
      expect(pcOf(g).afterglow).toBe(3)
      let ended = false
      for (let i = 0; i < 60 && !ended; i++) {
        pcOf(g).load = Math.max(pcOf(g).load, 34)
        const turnPc = raw(g).turn === raw(g).pc
        const r = await g.sceneStep(turnPc ? { kind: 'tease' } : undefined)
        expect(r.status, r.reason).toBe('applied')
        ended = r.ended
      }
      expect(ended).toBe(true)
      expect(sceneRawOf(g.state)).toBeNull()
      expect(g.state.reports.filter((x) => x.action === 'scene.end').at(-1)!.outcome.result).toBe('pc_out')
      // 收尾的幾個任務都問過了（算性經歷、沉溺、傾向、算關係、寫正文）
      for (const t of ['sex_record', 'sink', 'tendency', 'relate', 'narrate']) expect(fake.requestsFor(t).length, t).toBeGreaterThan(0)
    })
  }
})
