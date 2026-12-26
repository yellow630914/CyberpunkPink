// 0bz（dev/work/0bz-commission-defeat-loop.md）：委託失敗、副本收掉（報告帶 rewind）時，背景補的字只取消「報告被這次 rewind 收回」的；
// 入口之前的報告（中間人的開場 commission_pitch）照常寫完、寫回去。被收回的報告照 dev/adr/0027 不寫，它的請求照樣取消。
// 沒有 rewind 的路徑不變。假服務商包一層計數（開始數、被 abort 數、各是哪一種寫法）。 不變式 2868。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { AiEvent, AiRequest, ContentPack, Report } from '../../src'
import { FakeProvider, Game, goodReply, modeLine, sectionOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { accept, board, go, latestJob } from '../../src/features/fixer'
import { payOptions } from '../../src/features/fixer/board'
import { acceptDefeat, defeatFeature } from '../../src/features/defeat'
import { chooseOption, directorFeature, eventRunFeature, eventView } from '../../src/features/director'
import { sceneAct } from '../../src/features/scene'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { BATTLE_SETUPS, TEST_COMBAT, fightOut, makeGame, playOut, stateHash, walkTo } from '../../src/testkit'
import type { Feature } from '../../src'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>

/** 假的服務商：寫正文都等一下才回（讓請求在被取消的時候還在飛），記下每一次請求的寫法與有沒有被 abort。 */
class Spy extends FakeProvider {
  readonly modes: string[] = []
  readonly aborted: string[] = []
  constructor(delayMs = 300) {
    super({ byTask: { narrate: Array.from({ length: 200 }, () => (req: AiRequest) => ({ ...(goodReply(req) as Rec), delayMs }) as never) } })
  }
  override async *request(req: AiRequest, signal: AbortSignal): AsyncIterable<AiEvent> {
    const mode = (sectionOf(req, 'mode') ?? req.task).split('：')[0]!
    this.modes.push(mode)
    signal.addEventListener('abort', () => { this.aborted.push(mode) }, { once: true })
    yield* super.request(req, signal)
  }
}

const textOf = (g: Game, id: string): string | undefined => g.state.reports.find((r) => r.id === id)?.narration?.text
const slotOf = (reports: Report[], slot: string) => reports.filter((r) => r.texts?.some((t) => t.slot === slot))

// ===================================================================================================================
// 正式世界：sakura 的第一件委託，第一階段打輸、接受（算失敗）
// ===================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Rec>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function formalGame(spy: Spy): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 1 }, fakeProvider: spy } as never)
}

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

function clearEvents(g: Game): void {
  for (let n = 0; eventView(g.k, g.state) && n < 20; n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

/** 接了委託、進副本、第一階段打輸，停在「等著接受戰敗」（背景的字還沒等）。 */
async function loseFirstStage(g: Game): Promise<void> {
  g.newGame({ seed: 4, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'sakura')) })
  clearEvents(g)
  const fixerId = String((FORMAL.content.origin!.find((o) => o.id === 'sakura') as Rec).fixer)
  const fixerRow = FORMAL.content.fixer!.find((x) => x.id === fixerId) as Rec
  type Row = { id: string; fixer: string; block?: string | null; offer: Rec }
  const rows = board(g.k, g.state, fixerId).offers as unknown as Row[]
  const row = rows.find((r) => !r.block && !!r.offer.commission?.stages?.[0]?.faces?.meat)!
  const opts = payOptions(g.k, row.offer as never, fixerRow.npc)
  g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0])!.id } as never))
  const job = latestJob(g.state)!
  const block = String((job.commission as unknown as Rec).block ?? '')
  if (block) {
    const district = String(FORMAL.content.block!.find((b) => b.id === block)?.district ?? '')
    g.commit({ kind: 'system', action: 'probe.place', location: {}, party: [], timeline: [], changes: [{ op: 'location', to: { district, block } }], outcome: { result: 'ok', summary: 'place' } } as never)
  }
  clearEvents(g)
  g.commit(go(g.k, g.state, job.id))
  clearEvents(g)
  g.commit(chooseFace(g.k, g.state, 'meat'))
  clearEvents(g)
  g.commit(chooseBranch(g.k, g.state, 'assault'))
  clearEvents(g)
  // v0.1.7 F2：敵人照委託等級之後，這一階段不再穩輸；這裡要的是「打輸」，直接讓主角帶傷進場
  g.state.actors.pc!.hp = 1
  const run = readRun(g.state)!
  const face = run.def.stages[run.stage - 1]!.faces.meat as unknown as { post?: string; goal?: { at: string } }
  // 0ew-2：被看到先跳遭遇卡；fightOut 遇到卡會選開戰再打
  let r = await fightOut(g)
  for (const at of [face.post, face.goal?.at]) {
    if (r?.outcome === 'lose' || !at || readRun(g.state)?.step !== 'play') continue
    walkTo(g, at)
    clearEvents(g)
    r = (await fightOut(g)) ?? r
  }
  expect(r?.outcome).toBe('lose')
}

/** 戰敗事件演完（選項選第一個選得了的）；不等背景的字。 */
function playDefeatEvent(g: Game): void {
  clearEvents(g)
  if ((g.state as unknown as { ext?: Rec }).ext?.scene) g.commit(sceneAct(g.k, g.state, { kind: 'stop' } as never))
  clearEvents(g)
}

describe('0bz：委託失敗時背景補的字只取消被收回的', () => {
  it('sakura 第一階段輸了、字還在飛就接受（算失敗）：入口之前的 commission_pitch 不被取消、正文寫回；被收回的 event_open 照樣取消、不寫', async () => {
    const spy = new Spy()
    const g = formalGame(spy)
    await loseFirstStage(g)
    playDefeatEvent(g)
    // 接受之前：中間人的開場與副本裡的事件（以及戰敗的開頭）都還在飛
    const pitch = slotOf(g.state.reports, 'commission_pitch')[0]!
    const events = slotOf(g.state.reports, 'event_open')
    expect(pitch.retracted).toBeFalsy()
    expect(events.length).toBeGreaterThan(0)
    expect(textOf(g, pitch.id)).toBeUndefined()
    const reports = g.commit(acceptDefeat(g.k, g.state))
    expect(reports.map((r) => r.action)).toContain('commission.failed')
    await g.textsIdle()
    // pitch：沒被取消，正文寫回，而且那一份沒被收回
    expect(spy.aborted).not.toContain('pitch')
    expect(textOf(g, pitch.id)).toBeTruthy()
    expect(g.state.reports.find((r) => r.id === pitch.id)!.retracted).toBeFalsy()
    // 被收回的 event_open：請求取消、沒有正文
    expect(spy.aborted).toContain('event_open')
    for (const e of events) {
      expect(g.state.reports.find((r) => r.id === e.id)!.retracted).toBe(true)
      expect(textOf(g, e.id)).toBeUndefined()
    }
  })

  it('對照：接受之前先等字寫完，一個都不取消，pitch 照樣有正文', async () => {
    const spy = new Spy()
    const g = formalGame(spy)
    await loseFirstStage(g)
    playDefeatEvent(g)
    await g.textsIdle()
    g.commit(acceptDefeat(g.k, g.state))
    await g.textsIdle()
    expect(spy.aborted).toEqual([])
    expect(textOf(g, slotOf(g.state.reports, 'commission_pitch')[0]!.id)).toBeTruthy()
  })

  it('存讀檔往返：寫回 pitch 之後存檔、讀回，狀態雜湊與正文都一樣', async () => {
    const spy = new Spy()
    const g = formalGame(spy)
    await loseFirstStage(g)
    playDefeatEvent(g)
    g.commit(acceptDefeat(g.k, g.state))
    await g.textsIdle()
    const pitchId = slotOf(g.state.reports, 'commission_pitch')[0]!.id
    const text = textOf(g, pitchId)
    expect(text).toBeTruthy()
    const before = stateHash(g.state)
    const raw = g.save()
    const g2 = formalGame(new Spy())
    expect(g2.load(raw)).toBeNull()
    expect(stateHash(g2.state)).toBe(before)
    expect(textOf(g2, pitchId)).toBe(text)
  })
})

// ===================================================================================================================
// 沒有 rewind 的路徑：請求不變（接受不算失敗的戰敗，不回退；背景的字不取消）
// ===================================================================================================================

const opt = (id: string, text: string): Rec => ({ id, text, outcomes: { any: [] } })
const DEFEAT_PACK: ContentPack = {
  id: 'zbz_defeat',
  content: {
    faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    event_scope: [{ id: 'street', triggers: { enter_block: 1 } }],
    enemy: [{ id: 'en_plain', name: '保全', faction: 'hizakura', kind: 'human' }],
    defeat_event: [{
      id: 'df_generic', name: 'df_generic', kind: 'generic', factions: [], default: true, fails_commission: false,
      versions: { default: { text: '你醒來的時候人在別的地方。', stages: [{ options: [opt('o1', '繼續。')] }] } },
    }],
  } as unknown as ContentPack['content'],
}
const enemyStub: Feature = { id: 'enemy_stub', install: (k) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }

describe('0bz：沒有 rewind 的路徑不變', () => {
  it('接受不算失敗的戰敗（沒有 rewind）：還在飛的戰敗開頭不被取消，正文寫回', async () => {
    const spy = new Spy()
    const { game } = makeGame({
      features: [defeatFeature, TEST_COMBAT, directorFeature, eventRunFeature, enemyStub], content: [DEFEAT_PACK], seed: 2, fake: spy, idleTimeoutMs: 5000,
      pc: { gender: 'female', skills: { composure: 1 } }, patch: { money: { cred: 0, cash: 2000 }, time: { day: 3, hour: 10, minute: 0 } },
    })
    game.startBattle(BATTLE_SETUPS.hopeless())
    playOut(game)
    const { reports } = await game.finishBattle()
    const pending = reports.find((r) => r.action === 'defeat.pending')!
    for (let n = 0; eventView(game.k, game.state) && n < 5; n++) game.commit(chooseOption(game.k, game.state, eventView(game.k, game.state)!.options.find((o) => !o.locked)!.id))
    const out = game.commit(acceptDefeat(game.k, game.state))
    expect(out.some((r) => r.rewind)).toBe(false)
    await game.textsIdle()
    expect(spy.aborted).toEqual([])
    expect(modeLine('defeat_cliffhanger')).toBeTruthy()
    expect(spy.modes).toContain('defeat_cliffhanger')
    expect(game.state.reports.find((r) => r.id === pending.id)!.narration?.text).toBeTruthy()
  })
})
