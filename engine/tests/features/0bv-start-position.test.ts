// 0bv（dev/work/0bv-quest-start-position.md）：成人場景的開場體位照資料開（Q9）。不變式 2864。
// 內容：正式包整包掃描；bq_jo_3、os_selin 走真的任務結算（AI 關閉、gate 當 fixed）開出來的體位；gate 的 AI 交 nature／circles 之後仍帶資料的體位；起始體位的單元。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, placeOfState, questMarkers, windowView } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { readStore, storeChange } from '../../src/features/quest/model'
import { openingPositionOf, sceneRawOf, startPositionOf } from '../../src/features/scene'
import { applyGate, eventGateInput } from '../../src/shell/ai/eventGate'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

/** 眼前的事件走完（到街區、走路途中會開）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 照玩家的路走到任務點：把線寫成進行中（繞過開頭的條件）、前往街區、走到標記、開任務點。回傳任務點的視窗。 */
function openNode(g: Game, quest: string, node: string, block: string) {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
  if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); expect(r.status, r.reason).toBe('applied'); clearEvents(g) }
  g.launch(QUEST_ACTIVITY, { quest, node })
  return windowView(g.k, g.state)!
}



const withFlags = (g: Game, fs: string[], hour: number): void => {
  for (const f of fs) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
  g.state.time.hour = hour
}


type Pos = { id: string; name: string; people: number; tag?: string; tags?: string[] }

/** 整包所有種類裡有 start_position 的 dict：(種類, 筆的 id, 這個 dict) */
function scenesOf(content: Record<string, Rec[]>): Array<{ kind: string; rid: string; o: Rec }> {
  const out: Array<{ kind: string; rid: string; o: Rec }> = []
  const walk = (o: unknown, kind: string, rid: string): void => {
    if (Array.isArray(o)) { for (const x of o) walk(x, kind, rid); return }
    if (!o || typeof o !== 'object') return
    const r = o as Rec
    if (typeof r.start_position === 'string') out.push({ kind, rid, o: r })
    for (const v of Object.values(r)) walk(v, kind, rid)
  }
  for (const [kind, es] of Object.entries(content)) if (kind !== 'position') for (const e of es) walk(e, kind, String(e.id))
  return out
}

/** 成功為止：回傳走完結算的草稿（commit 之前）與遊戲。 */
function succeed(prepare: (g: Game) => ReturnType<typeof openNode>, pick: number, max = 60): { g: Game; d: ReturnType<typeof actNode> } {
  for (let seed = 1; seed <= max; seed++) {
    const g = formalGame(seed)
    const win = prepare(g)
    const d = actNode(g.k, g.state, win.options[pick]!.label)
    if (d.outcome.result.startsWith('success') && (d.launch ?? []).some((l) => l.kind === 'scene')) return { g, d }
  }
  throw new Error(`${max} 個種子都沒擲成功`)
}
const jo = (g: Game) => { withFlags(g, ['bq_jo_2', 'bq_wait_jo_2'], 23); return openNode(g, 'bq_jo', 'bq_jo_3', 'b_hive_east') }
const selin = (g: Game) => openNode(g, 'os_selin', 'os_selin_1', 'b_crown_plaza')

describe('0bv 正式包整包掃描：每一處 start_position 都對得上體位', () => {
  const POSITIONS = FORMAL.content.position as unknown as Pos[]
  const ids = new Set(POSITIONS.map((x) => x.id))
  const scenes = scenesOf(FORMAL.content)

  it('共 246 處（任務 191，0is 接上任務場景後多一處；事件 55；0e8 鏡廳 both 加了夾在中間），值都是體位 id（轉換器已把體位名換掉）', () => {
    expect(scenes.length).toBe(246)
    expect(scenes.filter((s) => s.kind === 'quest').length).toBe(191)
    expect(scenes.filter((s) => s.kind === 'event').length).toBe(55)
    expect(scenes.filter((s) => !ids.has(s.o.start_position)).map((s) => `${s.kind}:${s.rid}:${s.o.start_position}`)).toEqual([])
  })

  it('體位的人數和第一圈的人數一致（開場用得到；對不上會退回基本體位）', () => {
    const bad = scenes.filter((s) => Array.isArray(s.o.circles) && POSITIONS.find((x) => x.id === s.o.start_position)!.people !== (s.o.circles as unknown[][])[0]!.length)
    expect(bad.map((s) => `${s.kind}:${s.rid}:${s.o.start_position}`)).toEqual([])
  })

  it('每一處用 openingPositionOf 查得到同一個體位（不需要學過）', () => {
    const k = { content: { list: () => POSITIONS } } as never
    const state = { rules: { contentOff: [] } } as never
    for (const s of scenes) {
      const n = POSITIONS.find((x) => x.id === s.o.start_position)!.people
      expect(openingPositionOf(k, state, n, s.o.start_position)?.id, `${s.kind}:${s.rid}`).toBe(s.o.start_position)
    }
  })
})

describe('0bv startPositionOf／openingPositionOf（單元）', () => {
  const L = [{ id: 'pos_kneel', name: '跪姿' }, { id: 'pos_wall', name: '靠牆' }]
  it('id、名字、名字後接說明都對得上；查不到、不是字串是 undefined', () => {
    expect(startPositionOf(L, 'pos_kneel')?.id).toBe('pos_kneel')
    expect(startPositionOf(L, '跪姿')?.id).toBe('pos_kneel')
    expect(startPositionOf(L, ' 靠牆 ')?.id).toBe('pos_wall')
    expect(startPositionOf(L, '靠牆；她用主播的明亮聲音一直講到最後一句')?.id).toBe('pos_wall')
    expect(startPositionOf(L, '跪姿（她跪在面前）')?.id).toBe('pos_kneel')
    expect(startPositionOf(L, '站著')).toBeUndefined()
    expect(startPositionOf(L, '')).toBeUndefined()
    expect(startPositionOf(L, undefined)).toBeUndefined()
    expect(startPositionOf(L, 3)).toBeUndefined()
  })
  it('openingPositionOf：人數不符、內容篩選關掉的標籤是 undefined；其餘照資料', () => {
    const list: Pos[] = [{ id: 'pos_kneel', name: '跪姿', people: 2, tag: '服從' }, { id: 'pos_sandwich', name: '夾在中間', people: 3 }]
    const k = { content: { list: () => list } } as never
    const on = { rules: { contentOff: [] } } as never
    const off = { rules: { contentOff: ['服從'] } } as never
    expect(openingPositionOf(k, on, 2, '跪姿')?.id).toBe('pos_kneel')
    expect(openingPositionOf(k, on, 3, '跪姿')).toBeUndefined()
    expect(openingPositionOf(k, on, 3, '夾在中間')?.id).toBe('pos_sandwich')
    expect(openingPositionOf(k, off, 2, '跪姿')).toBeUndefined()
  })
})

describe('0bv 正式世界：任務場景開局的體位照資料（AI 關閉）', () => {
  it('bq_jo_3「用平穩的口氣下令」開出來是跪姿；開場交代寫「跪姿」；主角沒學過跪姿', () => {
    const { g, d } = succeed(jo, 0)
    expect((d.launch!.find((l) => l.kind === 'scene')!.setup as Rec).start_position).toBe('pos_kneel')
    g.commit(d)
    const s = sceneRawOf(g.state)!
    expect(s.position).toBe('pos_kneel')
    expect(s.intro?.text).toContain('跪姿')
    expect((g.state.actors[g.state.pc!]!.ext as Rec).scene?.positions ?? []).not.toContain('pos_kneel')
  })
  it('bq_jo_3「換我立正」跪姿、「讓她反過來叫你長官」騎乘', () => {
    const a = succeed(jo, 2)
    a.g.commit(a.d)
    expect(sceneRawOf(a.g.state)!.position).toBe('pos_kneel')
    const b = succeed(jo, 1)
    b.g.commit(b.d)
    expect(sceneRawOf(b.g.state)!.position).toBe('pos_ride')
  })
  it('os_selin 兩個選項：靠牆、交纏', () => {
    const a = succeed(selin, 0)
    a.g.commit(a.d)
    expect(sceneRawOf(a.g.state)!.position).toBe('pos_wall')
    const b = succeed(selin, 1)
    b.g.commit(b.d)
    expect(sceneRawOf(b.g.state)!.position).toBe('pos_entwine')
  })
  it('玩家關掉「服從」（跪姿的標籤）：bq_jo_3 退回基本體位（內容篩選照舊生效）', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = formalGame(seed)
      g.state.rules.contentOff = ['服從']
      const win = jo(g)
      const d = actNode(g.k, g.state, win.options[0]!.label)
      if (!d.outcome.result.startsWith('success') || !(d.launch ?? []).some((l) => l.kind === 'scene')) continue
      g.commit(d)
      expect(sceneRawOf(g.state)!.position).toBe('pos_face_to_face')
      return
    }
    throw new Error('60 個種子都沒擲成功')
  })
})

describe('0bv gate 不蓋掉資料的開場體位', () => {
  it('scene_gate 的 AI 交 nature／circles／goal 之後，applyGate 出來的 setup 仍帶 start_position；照它開是跪姿', () => {
    const { g, d } = succeed(jo, 0)
    const input = eventGateInput(g.k, g.state, d)
    const jid = input.cast.find((c) => c.id === 'npc_jo')!.id
    const out = applyGate(g.k, g.state, d, { enter: true, nature: 'mutual', goal: 'please', circles: [[g.state.pc!, jid]], reason: '順著情境' })
    const setup = out.launch!.find((l) => l.kind === 'scene')!.setup as Rec
    expect(setup).toMatchObject({ nature: 'mutual', goal: 'please', gate: 'fixed', start_position: 'pos_kneel' })
    g.commit({ ...d, launch: out.launch! })
    expect(sceneRawOf(g.state)!.position).toBe('pos_kneel')
  })
  it('AI 把 circles 驗證不過退回照寫的設定時，start_position 也還在', () => {
    const { g, d } = succeed(jo, 0)
    const out = applyGate(g.k, g.state, d, { enter: true, nature: 'mutual', circles: [[g.state.pc!, 'npc_nobody']], reason: 'x' })
    expect((out.launch!.find((l) => l.kind === 'scene')!.setup as Rec).start_position).toBe('pos_kneel')
  })
})
