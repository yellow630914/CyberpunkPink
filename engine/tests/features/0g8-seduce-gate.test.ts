// 0g8（dev/work/0g8-seduce-gate.md；dev/adr/0087 第五節）：誘惑成功之後，引擎先判斷「可能」才問 scene_gate。
// 規格：NPC_SYSTEM 6.5 節、LEWD_SYSTEM 3.1 節、AI_TASKS 3.5 節。不變式 3006。
//
// 可能 ＝ 對方的親密度 20 以上（看行動開始之前的值），或對方有／深的傾向標籤與主角的傾向或穿著風格相合（潛在不算）。
// 不可能：不問 scene_gate、不進場景，日誌寫一句玩家看得懂的原因（AI 開著、本來會問的時候才寫）。AI 關著：行為和以前一樣。
// 全部用假的服務商，不打真的 API。

import { describe, expect, it } from 'vitest'
import type { ActionInput, Game } from '../../src'
import { FakeProvider, meterOf, prepareAction } from '../../src'
import { interactInput, meetNpc, npcOf, seduceGate, SCENE_AFFINITY, sharedTendency } from '../../src/features/npcs'
import { sceneRawOf } from '../../src/features/scene'
import { M6_BLOCKS, M6_HEBO, m6World, makeBodyGame } from '../../src/testkit'

const AFFINITY = 'affinity'

function make(o: { ai?: Record<string, unknown>; fake?: FakeProvider } = {}) {
  const fake = o.fake ?? new FakeProvider()
  const t = makeBodyGame({ seed: 6, world: m6World(), fake, at: { block: M6_BLOCKS.lane, marker: 'F1' }, ...(o.ai ? { ai: o.ai } : {}) } as never)
  return { g: t.game, fake }
}

/** 把量表設成某個值（親密度是照人分開記的量表，對象還不是角色也設得進去）。 */
function setAffinity(g: Game, n: number, id: string = M6_HEBO): void {
  g.commit({ kind: 'action', action: 'test.affinity', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: AFFINITY, key: id, set: n }], outcome: { result: 'ok', summary: `（測試）親密度 ${n}` } } as never)
}

/** 讓何伯成為角色，再給他與主角一樣的傾向標籤（對方的狀態可以是 has／deep／latent）。 */
function giveTags(g: Game, npcTags: Record<string, string>, pcTags: Record<string, string> = {}): void {
  g.commit(meetNpc(g.k, g.state, M6_HEBO))
  const tend = (a: { ext: Record<string, unknown> }, tags: Record<string, string>): void => {
    const old = (a.ext.tendency ?? {}) as Record<string, unknown>
    a.ext.tendency = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, ...old, tags }
  }
  tend(g.state.actors[M6_HEBO]!, npcTags)
  tend(g.state.actors[g.state.pc!]!, pcTags)
}

/** 擲到「成功」的種子（誘惑的判定）。 */
function seedSuccess(g: Game, input: ActionInput): void {
  for (let seed = 1; seed < 4000; seed++) {
    g.state.rng.seed = seed
    const deg = prepareAction(g.k, g.state, input).roll.degree
    if (deg === 'success' || deg === 'critical') return
  }
  throw new Error('找不到判定成功的種子')
}

/** 對何伯用誘惑（資料裡的 npc_seduce），判定一定成功。 */
async function seduce(g: Game, kind: 'npc_seduce' | 'flirt' = 'npc_seduce') {
  const input: ActionInput = kind === 'npc_seduce' ? interactInput(g.k, g.state, 'npc_seduce', M6_HEBO) : { kind: 'flirt', target: M6_HEBO, text: '搭訕' }
  seedSuccess(g, input)
  return g.act(input)
}

const gateNotices = (r: { reports: Array<{ clamps?: Array<{ path: string; notice: string }> }> }): string[] =>
  r.reports.flatMap((x) => (x.clamps ?? []).filter((c) => c.path === 'chain.gate').map((c) => c.notice))

// =================================================================================================================================
describe('0g8：誘惑成功之後的「可能」判斷（AI 開著）', () => {
  it('親密度 19：不可能。不問 scene_gate、不進場景，日誌寫原因（名字、親密度、要到幾點）', async () => {
    const { g, fake } = make()
    setAffinity(g, SCENE_AFFINITY - 1)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run!.template.chain).toBe('adult_action')
    expect(r.run!.steps.find((s) => s.id === 'gate')!.status).toBe('skipped')
    expect(fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(sceneRawOf(g.state)).toBeNull()
    const notices = gateNotices(r)
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatch(/^這一次沒有進場景：/)
    expect(notices[0]).toContain(npcOf(g.k, g.state, M6_HEBO)!.name)
    expect(notices[0]).toContain('親密度 19')
    expect(notices[0]).toContain('20')
    expect(notices[0]).not.toMatch(/tg_|chain\.|gate/) // 給玩家看的句子，不露 id 與欄位
    // 誘惑本身照常：判定成功的親密度 +3（19 → 22）
    expect(meterOf(g.k, g.state, AFFINITY, M6_HEBO)).toBeGreaterThan(19)
  })

  it('親密度 20：可能。問 scene_gate（假的服務商說進）、場景開起來、不寫「沒進」的那一行', async () => {
    const { g, fake } = make()
    setAffinity(g, SCENE_AFFINITY)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run!.steps.find((s) => s.id === 'gate')!.status).toBe('done')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    expect(sceneRawOf(g.state)).toMatchObject({ nature: 'mutual', origin: { by: 'adult_action' } })
    expect(gateNotices(r)).toEqual([])
  })

  it('親密度 20、AI 說不進：照 0g4，問了、日誌是 AI 給的理由（不是引擎的那一句）', async () => {
    const fake = new FakeProvider({ byTask: { scene_gate: [{ json: { enter: false, reason: '對方笑著把話題岔開了。' } }] } })
    const { g } = make({ fake })
    setAffinity(g, SCENE_AFFINITY)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    expect(sceneRawOf(g.state)).toBeNull()
    expect(gateNotices(r)).toEqual(['這一次沒有進場景：對方笑著把話題岔開了。'])
  })

  it('資料裡的 flirt（誘惑、搭訕）也一樣：19 不問、20 問', async () => {
    const low = make()
    setAffinity(low.g, 19)
    const r1 = await seduce(low.g, 'flirt')
    expect(r1.status, r1.reason).toBe('applied')
    expect(low.fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(gateNotices(r1)).toHaveLength(1)
    const ok = make()
    setAffinity(ok.g, 20)
    const r2 = await seduce(ok.g, 'flirt')
    expect(r2.status, r2.reason).toBe('applied')
    expect(ok.fake.requestsFor('scene_gate')).toHaveLength(1)
  })

  it('傾向相合：親密度 0，對方有的標籤主角也有 → 可能，問 scene_gate、場景開起來', async () => {
    const { g, fake } = make()
    giveTags(g, { tg_dom: 'has' }, { tg_dom: 'has', tg_sub: 'deep' })
    expect(meterOf(g.k, g.state, AFFINITY, M6_HEBO)).toBeLessThan(SCENE_AFFINITY)
    expect(sharedTendency(g.k, g.state, M6_HEBO)).toEqual(['tg_dom'])
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    expect(sceneRawOf(g.state)).not.toBeNull()
    expect(gateNotices(r)).toEqual([])
  })

  it('傾向「深」也算相合', async () => {
    const { g, fake } = make()
    giveTags(g, { tg_dom: 'deep' }, { tg_dom: 'has' })
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
  })

  it('傾向不相合：對方有、主角沒有（或主角有、對方沒有）→ 不可能', async () => {
    for (const [npc, pc] of [[{ tg_dom: 'has' }, { tg_sub: 'has' }], [{ tg_dom: 'has' }, {}], [{}, { tg_dom: 'has' }]] as Array<[Record<string, string>, Record<string, string>]>) {
      const { g, fake } = make()
      giveTags(g, npc, pc)
      const r = await seduce(g)
      expect(r.status, r.reason).toBe('applied')
      expect(fake.requestsFor('scene_gate')).toHaveLength(0)
      expect(gateNotices(r)).toHaveLength(1)
      expect(sceneRawOf(g.state)).toBeNull()
    }
  })

  it('對方的「潛在」傾向（本人還沒察覺）不算相合', async () => {
    const { g, fake } = make()
    giveTags(g, { tg_dom: 'latent' }, { tg_dom: 'has' })
    expect(sharedTendency(g.k, g.state, M6_HEBO)).toEqual([])
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(0)
  })

  it('主角穿著對方有的風格也算相合（扮相軸直接用服裝風格；條件 style）', () => {
    const { g } = make()
    giveTags(g, { st_maid: 'has' }, {})
    expect(sharedTendency(g.k, g.state, M6_HEBO)).toEqual([]) // 沒有穿：風格值是 0
    // 這一局沒有給主角穿風格的服裝（noGear）：換一個只有 st_maid 成立的 style 條件（其餘照真的 kernel）
    const k = Object.create(g.k, { conditions: { value: { kinds: () => ['style'], test: (c: { tag?: string }) => c.tag === 'st_maid' } } })
    expect(sharedTendency(k, g.state, M6_HEBO)).toEqual(['st_maid'])
    expect(seduceGate(k, g.state, { kind: 'npc_seduce', target: M6_HEBO } as ActionInput)).toMatchObject({ possible: true, via: 'tendency' })
    expect(seduceGate(g.k, g.state, { kind: 'npc_seduce', target: M6_HEBO } as ActionInput)).toMatchObject({ possible: false })
  })

  it('判定沒成功：照舊不問（也不寫引擎的那一句）', async () => {
    const { g, fake } = make()
    setAffinity(g, 0)
    const input = interactInput(g.k, g.state, 'npc_seduce', M6_HEBO)
    for (let seed = 1; seed < 4000; seed++) {
      g.state.rng.seed = seed
      const deg = prepareAction(g.k, g.state, input).roll.degree
      if (deg !== 'success' && deg !== 'critical') break
    }
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(gateNotices(r)).toEqual([])
  })
})

// =================================================================================================================================
describe('0g8：AI 關著時行為不變', () => {
  for (const [label, ai] of [['總開關關著', { ai: 0 }], ['場景 AI 設成 off', { ai: 1, sceneAi: 'off' }]] as Array<[string, Record<string, unknown>]>) {
    for (const aff of [0, 19, 20, 40]) {
      it(`${label}、親密度 ${aff}：不問 scene_gate、不進場景、日誌沒有 chain.gate 的那一行`, async () => {
        const { g, fake } = make({ ai })
        setAffinity(g, aff)
        const r = await seduce(g)
        expect(r.status, r.reason).toBe('applied')
        expect(fake.requestsFor('scene_gate')).toHaveLength(0)
        expect(r.run!.steps.find((s) => s.id === 'gate')!.status).not.toBe('done')
        expect(sceneRawOf(g.state)).toBeNull()
        expect(gateNotices(r)).toEqual([])
      })
    }
  }
})

// =================================================================================================================================
describe('0g8：seduceGate（純函式）', () => {
  it('不是誘惑、沒有對象、對象是主角自己或查不到的人：回 null（不在這裡判斷）', () => {
    const { g } = make()
    const at = (input: ActionInput) => seduceGate(g.k, g.state, input)
    expect(at({ kind: 'npc_chat', target: M6_HEBO } as ActionInput)).toBeNull()
    expect(at({ kind: 'flirt', text: '朝空氣放電' } as ActionInput)).toBeNull()
    expect(at({ kind: 'flirt', target: 'nobody_here' } as ActionInput)).toBeNull()
    expect(at({ kind: 'flirt', target: g.state.pc } as ActionInput)).toBeNull()
  })

  it('邊界：親密度 19 不可能、20 可能；via 記憑什麼；不改狀態', () => {
    const { g } = make()
    const before = JSON.stringify(g.state)
    const input = { kind: 'npc_seduce', target: M6_HEBO } as ActionInput
    setAffinity(g, 19)
    const mid = JSON.stringify(g.state)
    expect(seduceGate(g.k, g.state, input)).toMatchObject({ possible: false, affinity: 19, npc: M6_HEBO })
    expect(seduceGate(g.k, g.state, input)!.reason).toContain('親密度 19')
    expect(JSON.stringify(g.state)).toBe(mid)
    setAffinity(g, 20)
    expect(seduceGate(g.k, g.state, input)).toMatchObject({ possible: true, via: 'affinity', affinity: 20 })
    setAffinity(g, 100)
    expect(seduceGate(g.k, g.state, input)).toMatchObject({ possible: true, via: 'affinity' })
    expect(before).not.toBe(mid)
  })
})
