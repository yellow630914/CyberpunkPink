// 驗收測試：工單 0ma「戰敗事件」的資料部分（dev/work/fix-2026-12-23.md 第二波；V-C4.md C4-038～081）。
// 讀正式包（engine/packs/base/pack.json），或環境變數 CPP_0MA_PACK 指到的暫存包；戰敗事件要重建才會是新資料（python3 -I tools/import/build_all.py）。
// 兩件事：每一件戰敗事件都有辦法抽到；每一件的每個版本、每一段、每個選項都選得到、按下去走得完。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ContentPack, Game, GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { acceptDefeat, enterDefeat, watchDefeat } from '../../src/features/defeat'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { flatStages } from '../../src/features/defeat/body'
import { defeatRefsOf, pick } from '../../src/features/defeat/choose'
import { chooseOption, eventView } from '../../src/features/director'
import { sceneAct, sceneView } from '../../src/features/scene'
import { makeActor, makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 })

type Rec = Record<string, any>
const PACK_PATH = process.env.CPP_0MA_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }
const EVENTS = FORMAL.content.defeat_event!

let game: Game
let base: GameState
const reset = (s: GameState = base): void => {
  Object.assign(game.state, structuredClone(s))
  game.undo.clear()
}

beforeAll(() => {
  game = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as unknown as ContentPack[], seed: 7,
    patch: { location: { district: 'hive', block: 'b_hive_atrium' }, money: { cred: 100_000, cash: 100_000 }, time: { day: 3, hour: 10, minute: 0 }, rules: { defeatView: 'skippable' } as never },
  }).game
  // 標 bridge 的戰敗事件只挑給有橋的主角（v0.1.7 F9）：這裡要每一件都抽得到，主角裝著橋
  const pc = game.state.actors[game.state.pc!]! as unknown as Rec
  pc.ext = { ...pc.ext, bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } }
  base = structuredClone(game.state)
})

describe('不變式 4500 戰敗事件：每一件都有辦法抽到', () => {
  it('敵人的 defeat 欄、勢力（在不在內海）、天使會員、指名的 id、通用的保底，加起來涵蓋整包', () => {
    reset()
    const seen = new Set<string>()
    const rolls = Array.from({ length: 60 }, (_, i) => (i + 0.5) / 60)
    const angelState = { ...game.state, flags: { ...game.state.flags, angel_member: true } } as GameState
    const draw = (o: Rec): void => {
      for (const state of [game.state, angelState]) for (const net of [false, true]) for (const roll of rolls) {
        const r = pick(game.k, state, { ...o, net, roll } as never)
        if (r) seen.add(r.entry.id)
      }
    }
    for (const e of FORMAL.content.enemy!) {
      draw({ enemies: defeatRefsOf(e.defeat), winners: [e.id], ...(typeof e.faction === 'string' ? { faction: e.faction } : {}) })
    }
    for (const f of FORMAL.content.faction!) draw({ faction: f.id })
    draw({})
    // 別的內容（事件、任務、委託、敵人、別件戰敗事件的接續）直接寫出 id 的
    const named = new Set<string>()
    for (const [kind, list] of Object.entries(FORMAL.content)) {
      for (const item of list) {
        for (const m of JSON.stringify(item).matchAll(/"(df_[a-z0-9_]+)"/g)) if (!(kind === 'defeat_event' && m[1] === item.id)) named.add(m[1]!)
      }
    }
    for (const id of named) if (EVENTS.some((e) => e.id === id)) draw({ event: id })
    expect(EVENTS.map((e) => e.id as string).filter((id) => !seen.has(id))).toEqual([])
  })
})

/** 讓寫了條件的選項選得到：旗標照需要的立、名冊放一位、戴攝影臂；poor 是另一輪：身上沒錢、不立旗標。 */
function prepare(need: unknown, poor: boolean): void {
  const s = game.state as unknown as Rec
  if (poor) {
    s.money = { cred: 0, cash: 0 }
    return
  }
  s.money = { cred: 100_000, cash: 100_000 }
  const walk = (n: unknown, negated: boolean): void => {
    if (Array.isArray(n)) return n.forEach((x) => walk(x, negated))
    if (!n || typeof n !== 'object') return
    const r = n as Rec
    if (r.kind === 'flag') s.flags = { ...s.flags, [r.key]: negated ? false : true }
    for (const [k, v] of Object.entries(r)) walk(v, negated || (r.kind === 'not' && k === 'of'))
  }
  walk(need, false)
  s.actors = { ...s.actors, friend: makeActor({ id: 'friend', name: '名冊上的人', role: 'npc' as never }) }
  s.ext = { ...s.ext, roster: { members: { friend: { since: s.time, last_called: s.time, pay: 'share', reliability: 80 } }, candidates: [] } }
  const pc = s.actors[s.pc]
  s.actors[s.pc] = { ...pc, ext: { ...pc.ext, gear: { worn: {}, acc: { any1: 'tool_camera_arm' }, carry: {}, quick: [] } } }
}

/** 開一件戰敗事件的視窗（指定版本）；回傳開好的狀態，演不了視窗的（不開）回傳 null。 */
function open(id: string, version: string): GameState | null {
  reset()
  game.commit(enterDefeat(game.k, game.state, { reason: 'walk', event: id }, { by: 'walk' } as never))
  const pending = (game.state.ext as Rec).defeat as Rec | undefined
  if (!pending || pending.skipped) return null
  ;(game.state.ext as Rec).defeat = { ...pending, version }
  game.commit(watchDefeat(game.k, game.state))
  return structuredClone(game.state)
}

/** 一件事件一個版本：從第一段開始，每一段的每個選項按一次。回傳走不到或按不下去的。 */
function walkVersion(id: string, version: string): string[] {
  const entry = game.k.content.get<DefeatEventEntry>('defeat_event', id)!
  const stages = flatStages(entry, version)
  if (typeof stages === 'string') return [`${id}.${version}：${stages}`]
  const start = open(id, version)
  if (!start) return []
  const done = new Set<string>()
  const problems: string[] = []
  const visit = (at: GameState): void => {
    reset(at)
    const view = eventView(game.k, game.state)
    if (!view || view.event !== id) return
    const i = view.stage.index
    for (const def of stages[i]!.options as unknown as Rec[]) {
      const key = `${i}:${def.id}`
      if (done.has(key)) continue
      const poor = JSON.stringify(def.need ?? null).includes('"kind":"not","of":{"kind":"money"')
      // 有檢定、後面還有段落的選項換幾個亂數位置按，按到有一次走進下一段為止（場景在哪一個成功程度開，事件就在那裡收掉）
      const nexts = new Map<number, GameState>()
      for (let cursor = 0; cursor < (def.check && i < stages.length - 1 ? 16 : 1) && nexts.size === 0; cursor++) {
        reset(at)
        prepare(def.need, poor)
        ;(game.state as unknown as Rec).rng = { ...(game.state as unknown as Rec).rng, cursor }
        const o = eventView(game.k, game.state)!.options.find((x) => x.id === def.id)
        if (!o || o.locked !== null) break // 別的路（先立旗標的那一段）可能走得到，最後再對
        done.add(key)
        try {
          game.commit(chooseOption(game.k, game.state, def.id))
        } catch (e) {
          problems.push(`${id}.${version} 第 ${i + 1} 段 ${def.id}：${(e as Error).message}`)
          break
        }
        const next = eventView(game.k, game.state)
        if (next && next.event === id) {
          if (next.stage.index <= i) problems.push(`${id}.${version} 第 ${i + 1} 段 ${def.id}：沒有往後走`)
          else if (!nexts.has(next.stage.index)) nexts.set(next.stage.index, structuredClone(game.state))
        }
      }
      for (const next of nexts.values()) visit(next)
    }
  }
  visit(start)
  stages.forEach((s, i) => {
    for (const def of s.options as unknown as Rec[]) if (!done.has(`${i}:${def.id}`)) problems.push(`${id}.${version} 第 ${i + 1} 段 ${def.id}：沒走到`)
  })
  return problems
}

describe('不變式 4500 戰敗事件：每一件的每個選項都選得到、按得下去、只往後走', () => {
  const CHUNKS = 5
  for (let c = 0; c < CHUNKS; c++) {
    it(`第 ${c + 1}／${CHUNKS} 批`, () => {
      const problems: string[] = []
      for (const e of EVENTS.filter((_, i) => i % CHUNKS === c)) {
        const entry = e as unknown as { id: string; versions: Record<string, unknown> }
        for (const [version, v] of Object.entries(entry.versions)) {
          if (v && typeof v === 'object') problems.push(...walkVersion(entry.id, version))
        }
      }
      expect(problems).toEqual([])
    })
  }
})

describe('不變式 4502 前面幾段的選項開了成人場景：場景做完接下一段，不是整件結束', () => {
  const list = EVENTS.flatMap((e) => Object.entries(e.versions as Record<string, unknown>).filter(([, v]) => v && typeof v === 'object').map(([v]) => [e.id as string, v] as const))
  it('每一件第一段寫 when: always 的選項：場景進行中沒有事件視窗、接受不了；停下場景之後是下一段，登場的人是同一批；走到底才收掉臨時的人', () => {
    const problems: string[] = []
    let seen = 0
    for (const [id, version] of list) {
      const stages = flatStages(game.k.content.get<DefeatEventEntry>('defeat_event', id)!, version)
      if (typeof stages === 'string' || stages.length < 2) continue
      for (const def of stages[0]!.options as unknown as Rec[]) {
        if (def.adult_scene?.when !== 'always' || def.ends === true || def.ends_on || def.check) continue
        if (JSON.stringify(def.outcomes ?? {}).includes('"kind":"chain"')) continue
        const start = open(id, version)
        if (!start) continue
        const at = `${id}.${version} ${def.id}`
        prepare(def.need, false)
        const cast = eventView(game.k, game.state)!.cast
        game.commit(chooseOption(game.k, game.state, def.id))
        if (!sceneView(game.k, game.state)) { problems.push(`${at}：場景沒有開`); continue }
        seen++
        if (eventView(game.k, game.state)) problems.push(`${at}：場景進行中還有事件視窗`)
        expect(() => acceptDefeat(game.k, game.state)).toThrow()
        game.commit(sceneAct(game.k, game.state, { kind: 'stop' }))
        const next = eventView(game.k, game.state)
        if (!next || next.stage.index !== 1) { problems.push(`${at}：場景做完沒有接下一段`); continue }
        expect(next.cast, at).toEqual(cast)
        for (let n = 0; n < 6 && eventView(game.k, game.state); n++) {
          const o = eventView(game.k, game.state)!.options.find((x) => x.locked === null)!
          game.commit(chooseOption(game.k, game.state, o.id))
          for (let m = 0; m < 3 && sceneView(game.k, game.state); m++) game.commit(sceneAct(game.k, game.state, { kind: 'stop' }))
        }
        if (Object.values(game.state.actors).some((a) => a.ext.event_temp === true)) problems.push(`${at}：做完還留著臨時的人`)
        if ((game.state.ext as Rec).defeat?.stage !== 'played') problems.push(`${at}：做完沒有回到接受`)
      }
    }
    expect(problems).toEqual([])
    expect(seen).toBeGreaterThan(10)
  })
})

describe('不變式 4502 問過要不要進場景、決定不進的（launch 被拿掉）：不用等場景，直接是下一段', () => {
  it('隔離所第一段 drain：拿掉場景之後視窗就是第二段（帳單）', () => {
    if (!open('df_quarantine_center', 'default')) throw new Error('視窗沒有開')
    const { launch, ...draft } = chooseOption(game.k, game.state, 'drain')
    expect(launch?.map((l) => l.kind)).toEqual(['scene'])
    game.commit(draft)
    expect(sceneView(game.k, game.state)).toBeNull()
    expect(eventView(game.k, game.state)!.stage.index).toBe(1)
  })
})
