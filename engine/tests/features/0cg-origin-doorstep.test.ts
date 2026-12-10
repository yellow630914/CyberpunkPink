// 0cg（dev/work/0cg-origin-doorstep.md）：出身線不在建角時掛上；開局主角站在自己家裡，第一次走出家門才有人堵門（開頭那一幕），選「接下來」才記進任務簿。
// 不變式 2875。用正式包 engine/packs/base/pack.json（出身線的 start 是 door）跑七個出身；固定種子、AI 關閉。
// 資料包還沒重建、或想驗暫存的包時，用環境變數 CPP_0CG_PACK 指向包的路徑（只給開發時用，預設就是正式包）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { enterDraft, exitBlock, exitDraft, insideOf, readHome } from '../../src/features/home'
import { startResidenceOf } from '../../src/features/home/start'
import { INTRO_ACCEPT, INTRO_SKIP, acceptIntro, introText, introView, questEntry, skipIntro, startBlock, startPlan } from '../../src/features/quest'
import { readStore } from '../../src/features/quest/model'
import { sleepBlock, sleepDraft } from '../../src/features/rest'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const PACK = process.env.CPP_0CG_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = JSON.parse(readFileSync(PACK, 'utf8')) as { content: Record<string, Rec[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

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
  const o = g.k.content.get('origin', origin) as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function newFormal(origin: string, seed = 20261210): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
  return g
}

/** 眼前的居家事件走完（睡醒可能跳出來）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

const orgActive = (g: Game): string[] => Object.keys(readStore(g.state).active).filter((q) => q.startsWith('org_'))
/** 報告裡出身線的「開始了」「彈出開頭那一幕」的拍子（別的線，例如阿蓮線 auto 開頭，不算）。 */
const orgBeats = (g: Game): string[] => g.state.reports.flatMap((r) => r.timeline).filter((b) => (b.tag === 'quest.start' || b.tag === 'quest.intro') && String((b.data as Rec | undefined)?.quest ?? '').startsWith('org_')).map((b) => `${b.tag}:${(b.data as Rec).quest}`)
const startLogs = (g: Game, quest: string): number => readStore(g.state).log.filter((x) => x.quest === quest && x.kind === 'start').length
const residenceOf = (origin: string): Rec => {
  const o = FORMAL.content.origin!.find((x) => x.id === origin)!
  return FORMAL.content.residence!.find((r) => r.id === o.residence)!
}

describe('0cg 正式包的資料：出身線的開頭是 door', () => {
  it('七條出身線 start.kind 是 door、條件是出身特質、有開頭那一幕的字；org_week1 仍是 auto', () => {
    for (const origin of ORIGINS) {
      const q = FORMAL.content.quest!.find((x) => x.id === `org_${origin}`)!
      expect(q.start.kind, q.id).toBe('door')
      expect(q.start.requires, q.id).toEqual({ has_perk: { perk: `origin_${origin}` } })
      expect(typeof q.start.text === 'string' && q.start.text.trim().length > 0, `${q.id} 沒有 start.text`).toBe(true)
      expect([...q.start.text].length, `${q.id} 的開頭那一幕太長`).toBeLessThanOrEqual(120)
    }
    expect(FORMAL.content.quest!.find((x) => x.id === 'org_week1')!.start.kind).toBe('auto')
  })

  it('七個出身都有家：origin.home 有字、residence 查得到', () => {
    for (const origin of ORIGINS) {
      const o = FORMAL.content.origin!.find((x) => x.id === origin)!
      expect(typeof o.home === 'string' && o.home.length > 0, `${origin} 沒有 home`).toBe(true)
      expect(residenceOf(origin), `${origin} 的 residence 查不到`).toBeTruthy()
    }
  })

  it('出身沒寫 residence 時從標了 start 的住處開場（沒有家的出身的退路）', () => {
    const g = newFormal('hive')
    const start = (FORMAL.content.residence as Rec[]).find((r) => r.start === true)!
    expect(startResidenceOf(g.k, 'no_such_origin')?.id).toBe(start.id)
    expect(startResidenceOf(g.k, undefined)?.id).toBe(start.id)
  })
})

for (const origin of ORIGINS) {
  describe(`0cg 出身 ${origin}：開局在家裡、出門才有人堵門`, () => {
    const line = `org_${origin}`

    it('開新局：主角在自己家裡（站在大門）、任務簿沒有出身任務、沒有開頭那一幕', () => {
      const g = newFormal(origin)
      const res = residenceOf(origin)
      const inside = insideOf(g.state)
      expect(inside, '開局沒有進門').not.toBeNull()
      expect(inside!.base).toBe(res.id)
      expect(readHome(g.state).main).toBe(res.id)
      expect(g.state.location).toMatchObject({ block: res.block, facility: res.facility })
      expect(g.state.maps.at?.map, '人不在家的地圖上').toBe(inside!.map)
      expect(exitBlock(g.k, g.state), '站在大門，現在出得了門').toBeNull()
      expect(orgActive(g)).toEqual([])
      expect(readStore(g.state).done[line]).toBeUndefined()
      expect(introView(g.k, g.state)).toBeNull()
      // 開局那一份報告之後接的是進門，沒有任務開頭的報告
      expect(g.state.reports.map((r) => r.action)).toContain('home.enter')
      expect(orgBeats(g)).toEqual([])
      // 條件成立但還沒有人堵門：這條線還沒開頭、可以開頭
      expect(startBlock(g.k, g.state, line)).toBeNull()
    })

    it('在家裡做事不觸發：睡一覺（跨過 08:00 的每日檢查）、在家裡走動都不會彈', () => {
      const g = newFormal(origin)
      expect(sleepBlock(g.k, g.state)).toBeNull()
      g.commit(sleepDraft(g.k, g.state))
      clearEvents(g)
      expect(insideOf(g.state)).not.toBeNull()
      expect(g.state.time.day, '睡了一覺').toBeGreaterThanOrEqual(1)
      expect(introView(g.k, g.state)).toBeNull()
      expect(orgActive(g)).toEqual([])
      const here = g.gridView()
      expect(here, '家的格子地圖').not.toBeNull()
      expect(orgBeats(g)).toEqual([])
    })

    it('第一次出門：彈出開頭那一幕（字照資料），選「接下來」才記進任務簿；只觸發一次', () => {
      const g = newFormal(origin)
      const entry = questEntry(g.k, line)!
      const reports = g.commit(exitDraft(g.k, g.state))
      expect(reports.map((r) => r.action)).toEqual(['home.exit', 'quest.intro'])
      expect(insideOf(g.state), '出門之後在街上').toBeNull()
      expect(g.state.location).toMatchObject({ block: residenceOf(origin).block })
      // 還沒有記進任務簿，等著回答
      expect(orgActive(g)).toEqual([])
      const v = introView(g.k, g.state)!
      expect(v.quest).toBe(line)
      expect(v.remaining, '別的出身的線不會一起問').toBe(0)
      expect(v.text).toBe(introText(entry))
      expect(v.text).toBe(FORMAL.content.quest!.find((x) => x.id === line)!.start.text)
      expect(v.options.map((o) => o.label)).toEqual([INTRO_ACCEPT, INTRO_SKIP])
      expect(v.options.every((o) => o.locked === null)).toBe(true)

      g.commit(acceptIntro(g.k, g.state))
      expect(orgActive(g)).toEqual([line])
      expect(readStore(g.state).active[line]!.via).toBe('door')
      expect(startLogs(g, line)).toBe(1)
      expect(introView(g.k, g.state)).toBeNull()

      // 再進門、再出門：不會再問，也不會再開一次
      g.commit(enterDraft(g.k, g.state))
      const again = g.commit(exitDraft(g.k, g.state))
      expect(again.map((r) => r.action)).toEqual(['home.exit'])
      expect(introView(g.k, g.state)).toBeNull()
      expect(orgActive(g)).toEqual([line])
      expect(startLogs(g, line)).toBe(1)
    })

    it('選「現在不管」：這次不記進任務簿，當天不再問、隔天第一次出門再問（0co）；接了之後就不問了', () => {
      const g = newFormal(origin)
      g.commit(exitDraft(g.k, g.state))
      g.commit(skipIntro(g.k, g.state))
      expect(orgActive(g)).toEqual([])
      expect(introView(g.k, g.state)).toBeNull()
      expect(startBlock(g.k, g.state, line), '略過的線還能開頭').toBeNull()

      // 同一天再出門：不問（0co；細節見 0co-origin-followups）
      g.commit(enterDraft(g.k, g.state))
      g.commit(exitDraft(g.k, g.state))
      expect(introView(g.k, g.state), '同一天第二次出門不問').toBeNull()
      // 隔天第一次出門再問
      g.commit(enterDraft(g.k, g.state))
      g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
      g.commit(exitDraft(g.k, g.state))
      expect(introView(g.k, g.state)?.quest, '隔天第一次出門再問').toBe(line)
      g.commit(acceptIntro(g.k, g.state))
      expect(orgActive(g)).toEqual([line])
      expect(startLogs(g, line)).toBe(1)
    })
  })
}

describe('0cg 舊存檔與其他', () => {
  it('舊存檔：出身線已經在進行中，出門不會再問、也不會重開', () => {
    const g = newFormal('hive')
    // 舊版的開局：建角時就掛上（via: auto）
    const plan = startPlan(g.k, g.state, 'org_hive', 'auto')!
    g.commit({ kind: 'system', action: 'test.legacy', location: { ...g.state.location }, party: [], timeline: [], changes: plan.changes, outcome: { result: 'ok', summary: '（舊存檔）出身線已經開頭。' } })
    const reports = g.commit(exitDraft(g.k, g.state))
    expect(reports.map((r) => r.action)).toEqual(['home.exit'])
    expect(introView(g.k, g.state)).toBeNull()
    expect(readStore(g.state).active.org_hive!.via).toBe('auto')
    expect(startLogs(g, 'org_hive')).toBe(1)
  })

  it('不是出身特質的人不會被堵門：別的出身的線不問', () => {
    const g = newFormal('hive')
    g.commit(exitDraft(g.k, g.state))
    const v = introView(g.k, g.state)!
    expect(v.quest).toBe('org_hive')
    expect(startBlock(g.k, g.state, 'org_corp'), '企業出身的線的條件不成立').not.toBeNull()
  })
})
