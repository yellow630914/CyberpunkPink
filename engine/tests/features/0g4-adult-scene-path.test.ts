// 0g4（dev/work/0g4-adult-scene-path.md）：新角色走到成人場景的最快路，用正式包（engine/packs/base/pack.json）重現。
// 不變式 2995。
//
// 兩條路：
//  A. 歡場出身的開場任務 org_pleasure → 半夢打工 → 事件「代班接待那位編輯」（adult_scene.gate: fixed、when: always）：AI 關著也開場景，不靠骰運氣的進場（進場只看選了那個選項）。
//  B. 對附近的人用誘惑：成功之後引擎先判斷可能（親密度到門檻〔設定項，預設 10，0gl〕或傾向相合，0g8），可能才問 scene_gate（AI），AI 說進才開場景。AI 關著（或場景 AI 設成 off）誘惑只有親密度變化、不開場景（NPC_SYSTEM 6.5、LEWD_SYSTEM 3.1）。
// 全部用假的服務商，不打真的 API。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { FakeProvider, Game } from '../../src'
import { RULES_PACK } from '../../data'
import { gridHere, gridPeople, gridWalk, segmentOf } from '../../src/core'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { interactInput, meetNpc, nearbyPeople } from '../../src/features/npcs'
import { actNode, windowOf } from '../../src/features/quest/run'
import { startBlock, startPlan } from '../../src/features/quest/start'
import { sceneRawOf } from '../../src/features/scene'
import { arrive } from '../../src/features/world/arrive'
import { shift, shiftBlock } from '../../src/features/work'

vi.setConfig({ testTimeout: 120_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 正式世界；ai 給 0 是 AI 關著，給 1 並帶假的服務商是 AI 開著（場景 AI 用預設 closing）。 */
function newFormal(fake?: FakeProvider, ai: Record<string, unknown> = { ai: fake ? 1 : 0 }): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai, ...(fake ? { fakeProvider: fake } : {}) } as never)
}

/** 建角草稿：六個屬性依上限平分、自由點數輪流加、不買技能與特質（和 tests/long/formal-npcs 同一份）。 */
function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

/** 開局之後把眼前的事件走完。 */
function clear(g: Game): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function start(origin: string, fake?: FakeProvider, ai?: Record<string, unknown>): Game {
  const g = newFormal(fake, ai)
  const draft = draftFor(g, origin)
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
  clear(g)
  return g
}

const systemDraft = (action: string, changes: unknown[], summary: string) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } })

/** 前往一個街區（與設施）：world.arrive，和玩家按「前往」同一個動作。 */
function goTo(g: Game, block: string, facility?: string): void {
  g.commit(arrive(g.k, g.state, block, facility))
  clear(g)
}

/** 時間往後推到某個時段（每次 30 分鐘；最多推兩天）。 */
function waitFor(g: Game, segment: string): void {
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== segment; i++) {
    g.commit(systemDraft('test.time', [{ op: 'time', minutes: 30 }], '（測試）時間往後') as never)
    clear(g)
  }
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe(segment)
}

/** 走到某個人旁邊（格子地圖上；店裡要靠近才看得到人）：試他四邊的格子，走得上去的那一格。 */
function walkBeside(g: Game, id: string): void {
  const at = gridPeople(g.k, g.state).find((p) => p.id === id)?.at
  expect(at, `${id} 不在這張圖上`).toBeTruthy()
  for (const to of [[at![0] - 1, at![1]], [at![0], at![1] + 1], [at![0], at![1] - 1], [at![0] + 1, at![1]]] as Array<[number, number]>) {
    try { g.commit(gridWalk(g.k, g.state, to).draft) } catch { continue }
    if (gridPeople(g.k, g.state).find((p) => p.id === id)?.near) return
  }
  throw new Error(`走不到 ${id} 旁邊`)
}

// =================================================================================================================================
describe('0g4 路 A：歡場出身 → 開場任務 → 半夢打工 → 代班事件開成人場景（AI 關著、開著都一樣）', () => {
  for (const aiOn of [false, true]) it(`${aiOn ? 'AI 開著（假的服務商，選項走 commitNarrated 像介面一樣）' : 'AI 關著'}：任務「歡場的開場」走到「代班」，上一班「半夢・人偶館」，事件「代班接待那位編輯」選「清醒地代班」就開場景`, async () => {
    const fake = aiOn ? new FakeProvider() : undefined
    const g = start('pleasure', fake)
    expect(g.state.location).toMatchObject({ district: 'kabuki42', block: 'b_kabuki42_lower' }) // 歡場出身住在帶子街的隔間
    expect(sceneRawOf(g.state)).toBeNull()

    // 1. 任務開場：startBlock 要 null（歡場出身的 perk origin_pleasure）；開了之後第一個任務點在半夢（b_kabuki42_mid_north／F1）
    expect(startBlock(g.k, g.state, 'org_pleasure')).toBeNull()
    const plan = startPlan(g.k, g.state, 'org_pleasure')
    expect(plan).not.toBeNull()
    g.commit(systemDraft('quest.start', plan!.changes, '開始 org_pleasure。') as never)

    /** 開一個任務點；check／choice 的窗做到關（檢定失敗可以再試，每次過一小時）。 */
    const play = (node: string, label?: string): void => {
      g.launch('quest', { quest: 'org_pleasure', node })
      clear(g)
      for (let t = 0; t < 8 && windowOf(g.state); t++) { g.commit(actNode(g.k, g.state, label)); clear(g) }
      expect(windowOf(g.state), `任務點 ${node} 沒做完`).toBeNull()
    }
    goTo(g, 'b_kabuki42_mid_north', 'F1')
    play('1')

    // 2. 琥珀只在晚上（黃金時段、深夜）待在半夢 F1：等到黃金時段再進去、走到她旁邊（店裡要靠近才看得到人）
    waitFor(g, 'prime')
    goTo(g, 'b_kabuki42_mid_north', 'F1')
    expect(gridHere(g.k, g.state)).not.toBeNull()
    walkBeside(g, 'npc_amber')
    play('2')
    walkBeside(g, 'npc_monroe')   // 0ju：任務點 3 掛在夢露身上，站到她旁邊才開得了
    play('3', '在半夢代班接待那位編輯，要打一班人偶館的班')
    // 0jn：事件在選「代班」的當下就種下去（event_seed）；3c 變成等打工那一班的事件，不用按

    // 3. 在半夢上一班（清醒模式、兩小時；不用晶片）。黃金時段與深夜才抽得到那件事。
    expect(shiftBlock(g.k, g.state, 'jb_hanmu_doll', 2, 'awake')).toBeNull()
    // 0jn：打到大失敗的那一班不接編輯（留到下一班）；別的打工事件先選過去
    let ev = null as ReturnType<typeof eventView>
    for (let i = 0; i < 6 && ev?.event !== 'ev_q_org_pleasure_editor'; i++) {
      if (ev) clear(g)
      g.commit(shift(g.k, g.state, 'jb_hanmu_doll', 2, 'awake'))
      ev = eventView(g.k, g.state)
    }
    expect(ev?.event).toBe('ev_q_org_pleasure_editor')
    const pick = ev!.options.find((o) => o.id === 'o2')!
    expect(pick.locked).toBeFalsy()

    // 4. 選「不戴晶片，清醒地代班」：adult_scene.gate 是 fixed、when 是 always，不問 AI、也不看檢定的結果就開場景
    if (aiOn) {
      const r = await g.commitNarrated(chooseOption(g.k, g.state, 'o2'), { mode: 'new' })
      expect(r.status, r.reason).toBe('applied')
      expect(fake!.requestsFor('scene_gate')).toHaveLength(0) // gate: fixed 不問 AI
    } else g.commit(chooseOption(g.k, g.state, 'o2'))
    const scene = sceneRawOf(g.state)
    expect(scene).not.toBeNull()
    expect(scene).toMatchObject({ nature: 'work', role: 'worker', goal: null, layer: 'meat', pc: 'pc' })
    expect(scene!.origin).toMatchObject({ by: 'director' })
  })
})

// =================================================================================================================================
describe('0g4 路 B：對附近的人用誘惑（AI 要開著；AI 說進才開）', () => {
  /** 走到附近一位具名的人旁邊，回傳他的 id。蜂巢出身 08:00 在住處附近沒有人，先去天井市場（b_hive_atrium）。 */
  function approachSomeone(g: Game): string {
    goTo(g, 'b_hive_atrium')
    const np = nearbyPeople(g.k, g.state)
    const cand = [...np.near, ...np.folded].find((p) => p.npc && p.approach && p.id.startsWith('gen_'))
    expect(cand, '天井市場附近沒有人').toBeTruthy()
    if (cand!.approach!.steps > 0) g.commit(gridWalk(g.k, g.state, cand!.approach!.to).draft)
    return cand!.id
  }
  /** 0g8：誘惑成功要親密度到門檻（預設 10，0gl；或傾向相合）才會問 scene_gate；新角色是 0，所以要驗「問 AI」那一段的測試先把他的親密度設到 20（超過預設門檻，不受門檻調整影響）（玩家要先把關係養起來）。 */
  const warmUp = (g: Game, id: string): void => {
    g.commit(meetNpc(g.k, g.state, id)) // 街上生的人要先認識，量表才有他這個鍵
    g.commit({ kind: 'action', action: 'test.affinity', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: id, set: 20 }], outcome: { result: 'ok', summary: '（測試）親密度 20' } } as never)
  }
  /** 誘惑的行動；給一個大加值讓這一次一定成功（真正玩的時候成功率約 15～40%，要多試幾次，見工作紀錄）。 */
  const seduce = (g: Game, id: string) => g.act({ ...interactInput(g.k, g.state, 'npc_seduce', id), situation: [{ label: '測試的加成', value: 40, source: 'situation' }] } as never)

  it('AI 開著：誘惑成功 → 問 scene_gate（AI）→ 進 → 場景開起來', async () => {
    const fake = new FakeProvider() // 預設的 scene_gate 回答是「進、兩情相悅」
    const g = start('hive', fake)
    const id = approachSomeone(g)
    warmUp(g, id)
    const r = await seduce(g, id)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run!.template.chain).toBe('adult_action')
    expect(r.run!.steps.find((s) => s.id === 'gate')!.status).toBe('done')
    expect(fake.requestsFor('scene_gate')).toHaveLength(1)
    const scene = sceneRawOf(g.state)
    expect(scene).not.toBeNull()
    expect(scene).toMatchObject({ nature: 'mutual', origin: { by: 'adult_action' } })
    expect(r.reports.map((x) => x.action).filter((a) => a !== 'guide.mark')).toEqual(['npc_seduce', 'scene.start'])
  })

  it('AI 開著、scene_gate 說不進：不開場景，日誌留一行 AI 給的理由', async () => {
    const fake = new FakeProvider({ byTask: { scene_gate: [{ json: { enter: false, reason: '這裡人來人往，對方只是笑笑把話題岔開。' } }] } })
    const g = start('hive', fake)
    const id = approachSomeone(g)
    warmUp(g, id)
    const r = await seduce(g, id)
    expect(r.status, r.reason).toBe('applied')
    expect(sceneRawOf(g.state)).toBeNull()
    const notices = r.reports.flatMap((x) => (x.clamps ?? []).filter((c) => c.path === 'chain.gate').map((c) => c.notice))
    expect(notices).toEqual(['這一次沒有進場景：這裡人來人往，對方只是笑笑把話題岔開。'])
  })

  it('AI 關著：誘惑成功只有親密度的變化，不開場景（規格：AI 關閉時不進，NPC_SYSTEM 6.5）', async () => {
    const g = start('hive')
    const id = approachSomeone(g)
    const r = await seduce(g, id)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run!.steps.find((s) => s.id === 'gate')!.status).not.toBe('done') // AI 關著：沒有問，走退路（沒有明寫的設定就不進）
    expect(sceneRawOf(g.state)).toBeNull()
    expect(r.reports.flatMap((x) => x.clamps ?? []).filter((c) => c.path === 'chain.gate')).toEqual([])
  })

  it('AI 開著、場景 AI 設成 off：一樣不問 scene_gate、不開場景', async () => {
    const fake = new FakeProvider()
    const g = start('hive', fake, { ai: 1, sceneAi: 'off' })
    const id = approachSomeone(g)
    const r = await seduce(g, id)
    expect(r.status, r.reason).toBe('applied')
    expect(fake.requestsFor('scene_gate')).toHaveLength(0)
    expect(sceneRawOf(g.state)).toBeNull()
  })
})
