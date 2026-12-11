// 0g8（dev/work/0g8-seduce-gate.md；dev/adr/0087 第五節）：誘惑成功之後，引擎先判斷「可能」才問 scene_gate。
// 規格：NPC_SYSTEM 6.5 節、LEWD_SYSTEM 3.1 節、AI_TASKS 3.5 節。不變式 3006。
//
// 可能 ＝ 對方的親密度到門檻（設定項，預設 SCENE_AFFINITY = 10；0gl 之前寫死 20；看行動開始之前的值），或對方有／深的傾向標籤與主角的傾向或穿著風格相合（潛在不算）。
// 不可能：不問 scene_gate、不進場景，日誌寫一句玩家看得懂的原因（AI 開著、本來會問的時候才寫）。AI 關著：行為和以前一樣。
// 全部用假的服務商，不打真的 API。

import { describe, expect, it } from 'vitest'
import type { ActionInput, Game } from '../../src'
import { FakeProvider, meterOf, prepareAction } from '../../src'
import { interactInput, lifeSettings, meetNpc, npcOf, sceneAffinityOf, seduceGate, setLifeSettings, SCENE_AFFINITY, SCENE_AFFINITY_RANGE, sharedTendency } from '../../src/features/npcs'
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
  it('親密度 9（預設門檻 10 少 1）：不可能。不問 scene_gate、不進場景，日誌寫原因（名字、親密度、要到幾點）', async () => {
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
    expect(notices[0]).toContain(`親密度 ${SCENE_AFFINITY - 1}`)
    expect(notices[0]).toContain(`要到 ${SCENE_AFFINITY} 以上`)
    expect(notices[0]).toContain('這一次誘惑之前')
    expect(notices[0]).not.toMatch(/tg_|chain\.|gate/) // 給玩家看的句子，不露 id 與欄位
    // 誘惑本身照常：判定成功的親密度 +3（9 → 12）
    expect(meterOf(g.k, g.state, AFFINITY, M6_HEBO)).toBeGreaterThan(SCENE_AFFINITY - 1)
  })

  it('親密度 10（預設門檻）：可能。問 scene_gate（假的服務商說進）、場景開起來、不寫「沒進」的那一行', async () => {
    const { g, fake } = make()
    setAffinity(g, SCENE_AFFINITY)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run!.steps.find((s) => s.id === 'gate')!.status).toBe('done')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    expect(sceneRawOf(g.state)).toMatchObject({ nature: 'mutual', origin: { by: 'adult_action' } })
    expect(gateNotices(r)).toEqual([])
  })

  it('親密度 10、AI 說不進：照 0g4，問了、日誌是 AI 給的理由（不是引擎的那一句）', async () => {
    const fake = new FakeProvider({ byTask: { scene_gate: [{ json: { enter: false, reason: '對方笑著把話題岔開了。' } }] } })
    const { g } = make({ fake })
    setAffinity(g, SCENE_AFFINITY)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    expect(sceneRawOf(g.state)).toBeNull()
    expect(gateNotices(r)).toEqual(['這一次沒有進場景：對方笑著把話題岔開了。'])
  })

  it('資料裡的 flirt（誘惑、搭訕）也一樣：9 不問、10 問', async () => {
    const low = make()
    setAffinity(low.g, SCENE_AFFINITY - 1)
    const r1 = await seduce(low.g, 'flirt')
    expect(r1.status, r1.reason).toBe('applied')
    expect(low.fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(gateNotices(r1)).toHaveLength(1)
    const ok = make()
    setAffinity(ok.g, SCENE_AFFINITY)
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
    for (const aff of [0, SCENE_AFFINITY - 1, SCENE_AFFINITY, 40]) {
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

  it('邊界：親密度 9 不可能、10 可能；via 記憑什麼；不改狀態', () => {
    const { g } = make()
    const before = JSON.stringify(g.state)
    const input = { kind: 'npc_seduce', target: M6_HEBO } as ActionInput
    setAffinity(g, SCENE_AFFINITY - 1)
    const mid = JSON.stringify(g.state)
    expect(seduceGate(g.k, g.state, input)).toMatchObject({ possible: false, affinity: SCENE_AFFINITY - 1, npc: M6_HEBO })
    expect(seduceGate(g.k, g.state, input)!.reason).toContain(`親密度 ${SCENE_AFFINITY - 1}`)
    expect(JSON.stringify(g.state)).toBe(mid)
    setAffinity(g, SCENE_AFFINITY)
    expect(seduceGate(g.k, g.state, input)).toMatchObject({ possible: true, via: 'affinity', affinity: SCENE_AFFINITY })
    setAffinity(g, 100)
    expect(seduceGate(g.k, g.state, input)).toMatchObject({ possible: true, via: 'affinity' })
    expect(before).not.toBe(mid)
  })
})

// =================================================================================================================================
// 0gl：門檻是設定項（設定頁「遊戲」分頁的成人相關一列），預設 10；存在這一局的 ext.npcs.seduceAt，沒有的（舊存檔）用預設。
describe('0gl：誘惑的親密度門檻可以在設定裡調', () => {
  /** 用設定的路徑改門檻（和設定頁一樣：setLifeSettings → 提交） */
  function setThreshold(g: Game, n: number): void {
    g.commit(setLifeSettings(g.k, g.state, { seduceAffinity: n }))
  }

  it('預設是 10（常數 SCENE_AFFINITY）；沒調過時 lifeSettings 不帶這個欄位、讀出來是預設', () => {
    const { g } = make()
    expect(SCENE_AFFINITY).toBe(10)
    expect(sceneAffinityOf(g.state)).toBe(10)
    expect(lifeSettings(g.state, g.k)).not.toHaveProperty('seduceAffinity')
  })

  it('預設 10：親密度 11 會問 AI（scene_gate）、場景開起來', async () => {
    const { g, fake } = make()
    setAffinity(g, 11)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    expect(sceneRawOf(g.state)).not.toBeNull()
    expect(gateNotices(r)).toEqual([])
  })

  it('改成 30：親密度 25 不問、日誌寫「要到 30 以上」；30 就問', async () => {
    const low = make()
    setThreshold(low.g, 30)
    expect(sceneAffinityOf(low.g.state)).toBe(30)
    expect(lifeSettings(low.g.state, low.g.k).seduceAffinity).toBe(30)
    setAffinity(low.g, 25)
    const r1 = await seduce(low.g)
    expect(r1.status, r1.reason).toBe('applied')
    expect(low.fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(sceneRawOf(low.g.state)).toBeNull()
    const notices = gateNotices(r1)
    expect(notices).toHaveLength(1)
    expect(notices[0]).toContain('親密度 25')
    expect(notices[0]).toContain('要到 30 以上')
    const ok = make()
    setThreshold(ok.g, 30)
    setAffinity(ok.g, 30)
    const r2 = await seduce(ok.g)
    expect(r2.status, r2.reason).toBe('applied')
    expect(ok.fake.requestsFor('scene_gate')).toHaveLength(1)
  })

  it('調低到 0：親密度 0 也問；調高時傾向相合照舊不受門檻管（親密度 0、門檻 100 也問）', async () => {
    const zero = make()
    setThreshold(zero.g, 0)
    setAffinity(zero.g, 0)
    const r0 = await seduce(zero.g)
    expect(r0.status, r0.reason).toBe('applied')
    expect(zero.fake.requestsFor('scene_gate')).toHaveLength(1)
    const tend = make()
    setThreshold(tend.g, 100)
    giveTags(tend.g, { tg_dom: 'has' }, { tg_dom: 'has' })
    expect(seduceGate(tend.g.k, tend.g.state, { kind: 'npc_seduce', target: M6_HEBO } as ActionInput)).toMatchObject({ possible: true, via: 'tendency' })
    const r1 = await seduce(tend.g)
    expect(r1.status, r1.reason).toBe('applied')
    expect(tend.fake.requestsFor('scene_gate')).toHaveLength(1)
  })

  it('範圍 0～100（夾值是引擎的）：999 → 100、−5 → 0；不是數字拒絕；報告 npc.life_rules 寫了新值', () => {
    const { g } = make()
    expect(SCENE_AFFINITY_RANGE).toEqual([0, 100])
    setThreshold(g, 999)
    expect(sceneAffinityOf(g.state)).toBe(100)
    setThreshold(g, -5)
    expect(sceneAffinityOf(g.state)).toBe(0)
    expect(() => setLifeSettings(g.k, g.state, { seduceAffinity: Number.NaN })).toThrow(/要是數字/)
    const draft = setLifeSettings(g.k, g.state, { seduceAffinity: 40 })
    expect(draft.action).toBe('npc.life_rules')
    expect(draft.outcome?.summary).toContain('親密度是 40')
    // 改別的日子規則不會順手動到門檻
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 5 }))
    expect(sceneAffinityOf(g.state)).toBe(0)
  })

  it('存檔：讀回來還是調過的值；舊存檔沒有這個欄位時是 10；壞的值（超出範圍、不是整數）也退回 10', () => {
    const { g } = make()
    setThreshold(g, 35)
    expect(g.load(g.save('manual', 't'))).toBeNull()
    expect(sceneAffinityOf(g.state)).toBe(35)
    expect(lifeSettings(g.state, g.k).seduceAffinity).toBe(35)
    // 舊存檔：存檔裡沒有 ext.npcs.seduceAt
    const raw = JSON.parse(g.save('manual', 't')) as { state: { ext: { npcs: Record<string, unknown> } } }
    expect(raw.state.ext.npcs.seduceAt).toBe(35)
    delete raw.state.ext.npcs.seduceAt
    expect(g.load(JSON.stringify(raw))).toBeNull()
    expect(sceneAffinityOf(g.state)).toBe(10)
    expect(lifeSettings(g.state, g.k)).not.toHaveProperty('seduceAffinity')
    for (const bad of [101, -1, 12.5, '30', null]) {
      raw.state.ext.npcs.seduceAt = bad
      expect(g.load(JSON.stringify(raw))).toBeNull()
      expect(sceneAffinityOf(g.state), String(bad)).toBe(10)
    }
  })

  it('舊存檔（沒有欄位）照預設 10 判斷：9 不問、10 問', async () => {
    const a = make()
    setThreshold(a.g, 50)
    const raw = JSON.parse(a.g.save('manual', 't')) as { state: { ext: { npcs: Record<string, unknown> } } }
    delete raw.state.ext.npcs.seduceAt
    expect(a.g.load(JSON.stringify(raw))).toBeNull()
    setAffinity(a.g, 9)
    const r9 = await seduce(a.g)
    expect(r9.status, r9.reason).toBe('applied')
    expect(a.fake.requestsFor('scene_gate')).toHaveLength(0)
    const b = make()
    expect(b.g.load(JSON.stringify(raw))).toBeNull()
    setAffinity(b.g, 10)
    const r10 = await seduce(b.g)
    expect(r10.status, r10.reason).toBe('applied')
    expect(b.fake.requestsFor('scene_gate')).toHaveLength(1)
  })

  it('AI 關著：門檻再低也不問、不進、不寫那一行（行為不變）', async () => {
    const { g, fake } = make({ ai: { ai: 0 } })
    setThreshold(g, 0)
    setAffinity(g, 50)
    const r = await seduce(g)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(sceneRawOf(g.state)).toBeNull()
    expect(gateNotices(r)).toEqual([])
  })
})
