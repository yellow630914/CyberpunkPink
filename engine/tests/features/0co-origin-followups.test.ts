// 0co（dev/work/0co-origin-followups.md）：出身線的三件後續（使用者 2026-12-10）。
//   1. 阿蓮線 fx_lian 不再開局掛著：第一次走進阿蓮雜貨（block 開頭）才彈出開頭那一幕。
//   2. 門口（door 開頭）選「現在不管」之後，當天（遊戲時間的日）不再問；隔天第一次出門才再問。
//   3. 桃桃七號（桃子屋蜂巢店）全天班：六個時段、每個星期都在店裡顧店，店全天營業。
// 不變式 2881。用正式包 engine/packs/base/pack.json；固定種子、AI 關閉。
// 資料包還沒重建、或想驗暫存的包時，用環境變數 CPP_0CO_PACK 指向包的路徑（只給開發時用，預設就是正式包）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, gridHere } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { enterDraft, exitDraft, insideOf } from '../../src/features/home'
import { acceptIntro, introView, skipIntro, skippedIntros, startBlock } from '../../src/features/quest'
import { readStore } from '../../src/features/quest/model'
import { sleepDraft } from '../../src/features/rest'
import { counterOf, whereIs, whereNow } from '../../src/features/npcs'
import { arrive, facilityOpen } from '../../src/features/world'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const PACK = process.env.CPP_0CO_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = JSON.parse(readFileSync(PACK, 'utf8')) as { content: Record<string, Rec[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const SEGMENTS = [['dawn', 4], ['morning', 8], ['noon', 12], ['afternoon', 16], ['prime', 20], ['late', 1]] as const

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

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

const active = (g: Game): string[] => Object.keys(readStore(g.state).active)
const startLogs = (g: Game, quest: string): number => readStore(g.state).log.filter((x) => x.quest === quest && x.kind === 'start').length
/** 出門（在家就出門；出門若彈出出身線的開頭那一幕，回傳它的線 id，沒有是 null）。 */
function goOut(g: Game): string | null {
  if (insideOf(g.state) !== null) g.commit(exitDraft(g.k, g.state))
  return introView(g.k, g.state)?.quest ?? null
}
/** 進門再出門（同一天再出門）。 */
function reEnterAndOut(g: Game): string | null {
  g.commit(enterDraft(g.k, g.state))
  return goOut(g)
}
const questOf = (id: string): Rec => FORMAL.content.quest!.find((x) => x.id === id)!

// ===================================================================================================================

describe('0co-1 阿蓮線 fx_lian：資料', () => {
  it('開頭是 block（蜂巢・天井市場的阿蓮雜貨 F1），有開頭那一幕的字；不再是 auto', () => {
    const q = questOf('fx_lian')
    expect(q.start.kind).toBe('block')
    expect(q.start.block).toBe('b_hive_atrium')
    expect(q.start.facility).toBe('F1')
    expect(typeof q.start.text === 'string' && q.start.text.trim().length > 0).toBe(true)
    // 那個設施真的是阿蓮雜貨
    const block = FORMAL.content.block!.find((b) => b.id === 'b_hive_atrium')!
    expect(block.facilities.F1.npc).toBe('npc_lian')
  })
})

describe('0co-1 阿蓮線 fx_lian：開局不掛著，第一次走進阿蓮雜貨才開頭', () => {
  for (const origin of ORIGINS) {
    it(`出身 ${origin}：開新局任務簿沒有阿蓮線，出門略過出身線之後也沒有`, () => {
      const g = newFormal(origin)
      expect(active(g), '開局任務簿').toEqual([])
      expect(startLogs(g, 'fx_lian')).toBe(0)
      expect(goOut(g)).toBe(`org_${origin}`)
      g.commit(skipIntro(g.k, g.state))
      expect(active(g)).toEqual([])
      expect(startBlock(g.k, g.state, 'fx_lian'), '還沒開頭、可以開頭').toBeNull()
    })
  }

  it('第一次走進阿蓮雜貨才彈出開頭那一幕；走進同一街區的別處不彈；接下來才開頭；只開一次', () => {
    const g = newFormal('nomad')
    goOut(g)
    g.commit(skipIntro(g.k, g.state))
    // 到天井市場（站在入口，不是阿蓮雜貨）：不彈
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    expect(introView(g.k, g.state), '街區入口不是阿蓮雜貨').toBeNull()
    // 走上阿蓮雜貨的 F1（有小地圖，走上去就進店）
    const f1 = gridHere(g.k, g.state)!.sheet.def.cells!.find((c) => c.id === 'F1' && c.mark === 'F')!
    const r = g.gridMove([f1.at[0], f1.at[1]])
    expect(r.status, r.reason).toBe('applied')
    const v = introView(g.k, g.state)!
    expect(v, '走進阿蓮雜貨').not.toBeNull()
    expect(v.quest).toBe('fx_lian')
    expect(v.text).toBe(questOf('fx_lian').start.text)
    expect(active(g)).toEqual([])
    g.commit(acceptIntro(g.k, g.state))
    expect(active(g)).toEqual(['fx_lian'])
    expect(readStore(g.state).active.fx_lian!.via).toBe('block')
    expect(startLogs(g, 'fx_lian')).toBe(1)
    // 離開再進來：不再問
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    g.commit(arrive(g.k, g.state, 'b_hive_atrium', 'F1'))
    clearEvents(g)
    expect(introView(g.k, g.state)).toBeNull()
    expect(startLogs(g, 'fx_lian')).toBe(1)
  })

  it('選「現在不管」：當天離開再進來不再問，隔天走進來才再問；備忘錄隨時拿得出來（v0.1.7 F16）', () => {
    const g = newFormal('hive')
    goOut(g)
    g.commit(skipIntro(g.k, g.state))
    g.commit(arrive(g.k, g.state, 'b_hive_atrium', 'F1'))
    expect(introView(g.k, g.state)?.quest).toBe('fx_lian')
    g.commit(skipIntro(g.k, g.state))
    expect(active(g)).toEqual([])
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    expect(introView(g.k, g.state)).toBeNull()
    g.commit(arrive(g.k, g.state, 'b_hive_atrium', 'F1'))
    clearEvents(g)
    expect(introView(g.k, g.state), '同一天再進來').toBeNull()
    expect(skippedIntros(g.k, g.state).find((x) => x.quest === 'fx_lian')?.block).toBeNull()
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    g.commit({ kind: 'system', action: 'test.wait', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 24 * 60 }], outcome: { result: 'ok', summary: '（測試）' } })
    clearEvents(g)
    g.commit(arrive(g.k, g.state, 'b_hive_atrium', 'F1'))
    expect(introView(g.k, g.state)?.quest, '隔天走進來').toBe('fx_lian')
  })
})

// ===================================================================================================================

describe('0co-2 門口：選「現在不管」之後，當天不再問、隔天第一次出門才再問（遊戲時間的日）', () => {
  it('同一天進門再出門不問；睡過一覺（隔天）第一次出門再問', () => {
    const g = newFormal('hive')
    expect(goOut(g)).toBe('org_hive')
    g.commit(skipIntro(g.k, g.state))
    expect(active(g)).toEqual([])
    const day = g.state.time.day
    // 同一天：再進門再出門、好幾次都不問
    expect(reEnterAndOut(g), '同一天第二次出門').toBeNull()
    expect(reEnterAndOut(g), '同一天第三次出門').toBeNull()
    expect(g.state.time.day).toBe(day)
    expect(introView(g.k, g.state)).toBeNull()
    expect(active(g)).toEqual([])
    // 晚上才睡一覺（跨過午夜與 08:00，已經是隔天）：第一次出門再問
    g.commit(enterDraft(g.k, g.state))
    g.state.time = { day, hour: 23, minute: 0 }
    g.commit(sleepDraft(g.k, g.state))
    clearEvents(g)
    expect(g.state.time.day, '睡過一覺').toBeGreaterThan(day)
    expect(insideOf(g.state)).not.toBeNull()
    expect(goOut(g), '隔天第一次出門').toBe('org_hive')
    // 再略過一次：又是當天不再問
    g.commit(skipIntro(g.k, g.state))
    expect(reEnterAndOut(g)).toBeNull()
    // 這次接下來：開頭、之後不再問
    g.commit(enterDraft(g.k, g.state))
    g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
    expect(goOut(g)).toBe('org_hive')
    g.commit(acceptIntro(g.k, g.state))
    expect(active(g)).toEqual(['org_hive'])
    expect(readStore(g.state).active.org_hive!.via).toBe('door')
    expect(reEnterAndOut(g)).toBeNull()
    expect(startLogs(g, 'org_hive')).toBe(1)
  })

  it('用遊戲時間的日（日曆日、午夜換日）：同一天的深夜不再問，過了午夜才再問；不看真實時間', () => {
    const g = newFormal('under')
    g.state.time = { day: 3, hour: 23, minute: 30 }
    expect(goOut(g)).toBe('org_under')
    g.commit(skipIntro(g.k, g.state))
    expect(readStore(g.state).skipped.org_under).toBeGreaterThan(0)
    // 還是第 3 天 23:55：不問
    g.state.time = { day: 3, hour: 23, minute: 55 }
    expect(reEnterAndOut(g)).toBeNull()
    // 第 4 天 00:10（日曆換日）：再問
    g.state.time = { day: 4, hour: 0, minute: 10 }
    expect(reEnterAndOut(g)).toBe('org_under')
    // 真實時間不影響：把 Date 撥到別天也不改變同一個遊戲日的結果
    g.commit(skipIntro(g.k, g.state))
    const real = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * 86_400_000)
    try {
      g.state.time = { day: 4, hour: 9, minute: 0 }
      expect(reEnterAndOut(g), '遊戲日沒換，真實時間再久也不問').toBeNull()
    } finally { real.mockRestore() }
  })

  it('開頭那一幕還沒回答就換日不影響；回答「接下來」不受當天略過的限制', () => {
    const g = newFormal('sakura')
    expect(goOut(g)).toBe('org_sakura')
    g.commit(skipIntro(g.k, g.state))
    expect(reEnterAndOut(g)).toBeNull()
    // 當天略過之後，線仍然是「還能開頭」的（別的入口、之後的日子都開得了）
    expect(startBlock(g.k, g.state, 'org_sakura')).toBeNull()
  })
})

// ===================================================================================================================

describe('0co-3 桃桃七號：班表 24 小時，店全天營業', () => {
  const peach = (): Rec => FORMAL.content.npc!.find((n) => n.id === 'npc_peachy_7')!

  it('資料：出沒表是桃子屋蜂巢店（F2）、六個時段都有、寫了顧店；店的類型是超商、全天', () => {
    const n = peach()
    const slots = new Set<string>()
    for (const h of n.haunts as Rec[]) {
      expect(h.block).toBe('b_hive_atrium')
      expect(h.facility).toBe('F2')
      expect(h.weekday, '沒有星期限制（每天都在）').toBeUndefined()
      expect(h.post, '她是顧店的人').toBe('host')
      for (const t of h.time ?? SEGMENTS.map((s) => s[0])) slots.add(t)
    }
    expect([...slots].sort()).toEqual(SEGMENTS.map((s) => s[0]).sort())
    const block = FORMAL.content.block!.find((b) => b.id === 'b_hive_atrium')!
    const f2 = block.facilities.F2
    expect(f2.name).toBe('桃子屋蜂巢店')
    expect(f2.type).toBe('convenience_store')
    const type = FORMAL.content.facility_type!.find((t) => t.id === 'convenience_store')!
    // 營業時間：那一間寫了 open 就是它（{} 是全天），沒寫看種類；兩個都沒有限時段或星期
    const hours = f2.open ?? type.hours ?? {}
    expect(hours.time, '時段').toBeUndefined()
    expect(hours.weekday, '星期').toBeUndefined()
  })

  it('任何時段、任何星期：她都排在店裡（桃子屋蜂巢店 F2），店開著', () => {
    const g = newFormal('hive')
    const f2 = (g.k.content.get('block', 'b_hive_atrium') as Rec).facilities.F2
    for (let day = 3; day < 10; day++) {
      for (const [seg, hour] of SEGMENTS) {
        // 深夜的 01:00 算前一天的最後一段，星期照時段算；這裡只看「在不在店裡、店開不開」
        g.state.time = { day: hour < 3 ? day + 1 : day, hour, minute: 0 }
        const h = whereIs(g.k, g.state, 'npc_peachy_7')
        expect(h, `第 ${day} 天 ${seg}：她不在任何地方`).not.toBeNull()
        expect(h).toMatchObject({ block: 'b_hive_atrium', facility: 'F2', post: 'host' })
        expect(whereNow(g.k, g.state, 'npc_peachy_7'), `${day} ${seg}`).toMatchObject({ block: 'b_hive_atrium', facility: 'F2' })
        expect(facilityOpen(g.k, g.state, f2), `第 ${day} 天 ${seg}：店沒開`).toBe(true)
      }
    }
  })

  it('走進店裡：每一個時段，櫃檯後面顧店的都是桃桃七號本人（不是無名店員），店沒有打烊', () => {
    const g = newFormal('hive')
    goOut(g)
    g.commit(skipIntro(g.k, g.state))
    for (const [seg, hour] of SEGMENTS) {
      g.state.time = { day: hour < 3 ? 6 : 5, hour, minute: 0 }
      g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
      clearEvents(g)
      g.commit(arrive(g.k, g.state, 'b_hive_atrium', 'F2'))
      clearEvents(g)
      expect(g.state.location.facility, `${seg} 進不了店`).toBe('F2')
      const c = counterOf(g.k, g.state)
      expect(c, `${seg}：沒有顧店的人`).not.toBeNull()
      expect(c!.host, `${seg}：顧店的不是桃桃七號`).toMatchObject({ id: 'npc_peachy_7', name: '桃桃七號', kind: 'npc' })
    }
  })
})
