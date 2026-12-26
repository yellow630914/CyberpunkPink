// v0.1.7 F4（dev/work/verify-v017-C.md 的 C1a、C1b、C2、C3、C4、C7、C8a、C8d、C8f；決定 12）：任務的入口與按鈕。不變式 4819～4828。
// 全部用正式內容包跑：開頭每週當面接得到、任務要的城市大事到時候會來、沒有標記的格子也列這一塊的任務點、要地與群落裡開得了任務點的輿論戰與委託、
// 指路避開封住的橋、備忘錄寫沉溺與認識、閘門盤查的「掉頭」真的回頭。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect, GameState, Report } from '../../src'
import { ActionBlocked, Game, clone, effectCtx, gridView } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { CITYEVENT_EXT, readCityEvents } from '../../src/features/cityevent'
import { chooseBranch, chooseFace, commissionView, readRun as commissionRun, retreat } from '../../src/features/commission'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { acceptDefeat } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { useNode } from '../../src/features/netrun'
import { nearBlock, nearbyPeople, npcOf, whereNow } from '../../src/features/npcs'
import { QUEST_ACTIVITY, actNode, availability, leaveNode, questLog, questMarkers, talkQuest, windowOf } from '../../src/features/quest'
import { convertRequires } from '../../src/features/quest/convert'
import { questEntry, readStore, storeChange } from '../../src/features/quest/model'
import { CITY_RETRY_DAYS, compiledNode, findNode } from '../../src/features/quest/nodes'
import { soughtNpcs, topicRows } from '../../src/features/quest/triggers'
import { startRequiresWhy } from '../../src/features/quest/start'
import { candidatesOf, joinBlock, recruitBlock } from '../../src/features/roster'
import { opinionView } from '../../src/features/opinion'
import { readRun as siteRun } from '../../src/features/sites'
import { arrive, bridgeClosed, bridgesOf } from '../../src/features/world'
import { doorReason } from '../../src/features/world/room'
import { routeToBlock } from '../../src/shell'
import { opinionPlay, surrender } from '../../src/testkit'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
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
  const favor = (g.k.content.get('origin', 'hive') as unknown as Rec).favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formal(seed = 11): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const sys = (g: Game, changes: Change[], kind: 'system' | 'event' = 'system'): Report[] =>
  g.commit({ kind, action: `${kind}.test`, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } })
const fx = (g: Game, effects: Effect[]): void => {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  sys(g, r.changes)
}
const go = (g: Game, block: string, at?: string): void => { g.commit(at ? arrive(g.k, g.state, block, at) : arrive(g.k, g.state, block)); clearEvents(g) }
/** 直接把一條線放進進行中，立好旗標。 */
function force(g: Game, quest: string, flags: string[], kind: 'system' | 'event' = 'system'): void {
  const store = readStore(g.state)
  store.active[quest] = { since: 0, via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  sys(g, [storeChange(store), ...flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true }))], kind)
}
const opens = (g: Game, quest: string, node: string): boolean => {
  const e = questEntry(g.k, quest)!
  return availability(g.k, g.state, e, readStore(g.state).active[quest]!, findNode(e, node)!).open
}
const openUses = (g: Game): string[] => g.gridView()!.here.uses.filter((u) => u.id.startsWith('quest.open:')).map((u) => u.id)
/** 站的這張圖上一格沒有標記、走得到的格子。 */
function toBareCell(g: Game): void {
  for (let tries = 0; tries < 12; tries++) {
    const v = g.gridView()!
    if (!v.here.marker) return
    const dir = (['north', 'south', 'east', 'west'] as const).find((d) => v.moves[d] === null)
    expect(dir).toBeTruthy()
    g.gridMove(dir!)
    clearEvents(g)
  }
}

// ---- C1a ----

describe('不變式 4819：C1a：掛在人身上的開頭每週都有當面接得到的時候', () => {
  it('零、千早、露露、阿蟹的開頭時段裡，那個人在、店開著（三個種子、各四週，每週至少八個小時）', () => {
    for (const seed of [1, 77, 555]) {
      const g = formal(seed)
      const st = clone(g.state) as GameState
      for (const id of ['bq_zero', 'bq_chihaya', 'bq_lulu', 'os_akani']) {
        const start = questEntry(g.k, id)!.start as Rec
        const hours = convertRequires(g.k, { hours: start.requires.hours }).conditions
        expect(hours, id).toHaveLength(1)
        for (let week = 0; week < 4; week++) {
          let meet = 0
          for (let day = 2 + week * 7; day < 9 + week * 7; day++) for (let h = 0; h < 24; h++) {
            st.time = { ...st.time, day, hour: h, minute: 30 }
            if (!hours.every((c) => g.k.conditions.test(c, { state: st, stats: g.k.stats, timeRules: g.k.timeRules }))) continue
            const at = whereNow(g.k, st, start.npc)
            if (!at) continue
            const f = at.facility ? ((g.k.content.get('block', at.block) as unknown as Rec).facilities ?? {})[at.facility] : null
            if (!f || doorReason(g.k, st, at.block, at.facility!, f) === null) meet++
          }
          expect(meet, `${id} 第 ${week + 1} 週`).toBeGreaterThanOrEqual(8)
        }
      }
    }
  })
})

// ---- C1b ----

describe('不變式 4820：C1b：蕾諾拉想談（si_ngc_lenora）談過就認識她，親密度記得上去、開頭能用傳訊談', () => {
  it('聽條件與自我介紹，成敗都認識；認識之後親密度到了，「談那件事」傳訊開得了頭', () => {
    const ev = FORMAL.content.event!.find((e) => e.id === 'si_ngc_lenora')!
    for (const id of ['o1', 'o2']) {
      const o = ev.options.find((x: Rec) => x.id === id)
      for (const b of ['success', 'fail']) expect(o.outcomes[b][0], `${id} ${b}`).toEqual({ kind: 'meet', npc: 'npc_lenora' })
    }
    const g = formal()
    expect(npcOf(g.k, g.state, 'npc_lenora')).toBeTruthy()
    const knows = (): boolean => g.k.conditions.test({ kind: 'knows', npc: 'npc_lenora' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc! })
    expect(knows()).toBe(false)
    fx(g, ev.options[0].outcomes.success.filter((x: Rec) => x.kind !== 'rumor'))
    expect(knows()).toBe(true)
    expect(g.state.meters.affinity!.npc_lenora).toBeGreaterThanOrEqual(3)
    const start = questEntry(g.k, 'bq_lenora')!.start as Rec
    fx(g, [{ kind: 'affinity', key: 'npc_lenora', amount: 90 } as Effect])
    sys(g, [...(start.requires.flags ?? []), ...(start.requires.flags_any ?? []).slice(0, 1)].map((f: string): Change => ({ op: 'flag', key: `story:${f}`, value: true })))
    sys(g, [{ op: 'time', minutes: (((20 - g.state.time.hour) * 60 - g.state.time.minute) + 1440) % 1440 }])
    clearEvents(g)
    g.commit(talkQuest(g.k, g.state, 'bq_lenora', { remote: true }))
    expect(readStore(g.state).active.bq_lenora).toBeTruthy()
  })
})

// ---- Q5 第五組：候選要認識、任務點的時段 × 營業時間 ----

describe('不變式 4821：名冊候選：還沒見過面的人列成候選時同時算認識；提示不露內部的 id', () => {
  const TO_ROSTER = FORMAL.content.quest!.flatMap((q) => [...JSON.stringify([q.nodes, q.endings ?? null]).matchAll(/"kind":"roster_add","who":"(npc_[a-z0-9_]+)"/g)].map((m) => [q.id as string, m[1]!] as const))

  it('任務給候選的每一位：效果套完就是角色、認識了、招募不再被「還不認識」擋', () => {
    for (const id of ['pth_gunner', 'fx_chihaya', 'fc_tokko', 'fc_angel', 'fc_suppress', 'oth_peach7', 'rg_silk', 'rg_lock', 'rg_onair', 'rg_awoo', 'rg_unfinished', 'rg_either']) expect(TO_ROSTER.map(([q]) => q), id).toContain(id)
    const g = formal()
    for (const [quest, who] of TO_ROSTER) {
      const r = g.k.effects.resolve([{ kind: 'roster_add', who } as Effect], effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.errors, quest).toEqual([])
      const st = clone(g.state) as GameState
      g.k.changes.applyAll(st, r.changes)
      expect(st.actors[who], `${quest} ${who}`).toBeTruthy()
      expect(candidatesOf(st).some((c) => c.who === who) || !!g.state.actors[who], who).toBe(true)
      expect(g.k.conditions.test({ kind: 'knows', npc: who } as never, { state: st, stats: g.k.stats, timeRules: g.k.timeRules, actor: st.pc! }), who).toBe(true)
      // 招募鈕按得下去（出身帶來、已經在名冊上的那一位除外）
      const why = recruitBlock(g.k, st, who)
      if (!g.state.actors[who]) expect([quest, who, why]).toEqual([quest, who, null])
      expect(why ?? '', who).not.toMatch(/不認識|查不到|npc_/)
      expect(r.clamps.map((c) => c.notice ?? '').join(''), who).not.toContain('npc_')
    }
  })

  it('還不認識的人：招募與進名冊的原因寫名字，不寫 npc_…', () => {
    const g = formal()
    for (const why of [recruitBlock(g.k, g.state, 'npc_shirayuri'), joinBlock(g.k, g.state, 'npc_shirayuri')]) {
      expect(why).toContain('白百合')
      expect(why).not.toContain('npc_')
    }
  })

  it('舊存檔：已經是候選卻還不認識的人，讀檔時補上認識，只補一次；同一次讀檔還有別的修復、後面接別的報告也讀得進來', () => {
    const g = formal()
    for (const who of ['npc_shirayuri', 'npc_mukuge']) {
      expect(g.state.actors[who], who).toBeUndefined()
      g.k.changes.applyAll(g.state, [{ op: 'roster.candidate', who, at: { ...g.state.time } } as unknown as Change])
    }
    const to = formal()
    // 讀檔那一份報告後面，別的功能先接一份（實際的舊存檔常有）：以前這時會把同一個人補兩次，整份讀不進來
    to.k.hooks.on('report.after', 'test', ({ state, report }) => (report.action === 'save.repair' ? [{ kind: 'system', action: 'system.test', location: clone(state.location), party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '（測試）' } }] : undefined) as never, -100)
    expect(to.load(g.save('manual', 't'))).toBeNull()
    for (const who of ['npc_shirayuri', 'npc_mukuge']) expect(to.state.actors[who], who).toBeTruthy()
    const again = formal()
    expect(again.load(to.save('manual', 't'))).toBeNull()
    expect(again.state.reports.filter((r) => r.action === 'save.repair').length).toBe(to.state.reports.filter((r) => r.action === 'save.repair').length)
  })
})

describe('不變式 4819：任務點的時段和設施的營業時間有交集', () => {
  it('寫死時段的任務點與開頭：掛的設施一週至少開到八個小時（fd_mara 3「錢箱」以前永遠做不了）', () => {
    const g = formal()
    const st = clone(g.state) as GameState
    const bad: string[] = []
    for (const q of FORMAL.content.quest!) {
      for (const x of [{ id: 'start', at: q.start, requires: q.start.requires }, ...q.nodes] as Rec[]) {
        if (!x.requires?.hours || !x.at?.block || !x.at?.facility) continue
        const cond = convertRequires(g.k, { hours: x.requires.hours, ...(x.requires.weekday !== undefined ? { weekday: x.requires.weekday } : {}) }).conditions
        const f = (g.k.content.get('block', x.at.block) as unknown as Rec).facilities[x.at.facility]
        let open = 0
        for (let day = 2; day < 9; day++) for (let hour = 0; hour < 24; hour++) {
          st.time = { ...st.time, day, hour, minute: 30 }
          if (cond.every((c) => g.k.conditions.test(c, { state: st, stats: g.k.stats, timeRules: g.k.timeRules })) && doorReason(g.k, st, x.at.block, x.at.facility, f) === null) open++
        }
        if (open < 8) bad.push(`${q.id} ${x.id}：一週 ${open} 小時`)
      }
    }
    expect(bad).toEqual([])
  })
})

// ---- C2 ----

describe('不變式 4822：C2a：fx_lian 第 5 點', () => {
  it('兩個選項都不靠沒有人立的旗標', () => {
    const n = findNode(questEntry(formal().k, 'fx_lian')!, '5')!
    expect((n.options as Rec[]).map((o) => [o.label, o.requires])).toEqual([['四號塔', undefined], ['九號塔', undefined]])
  })
})

/** 要大事進行中的九個任務點：線、點、大事、前面的旗標。 */
const CITY_NODES: Array<[string, string, string, string[]]> = [
  ['fc_tokko', '4', 'new_year', ['fc_tokko_post_talked']],
  ['fc_festival', '3', 'summer_fest', ['fc_festival_picker_known']],
  ['fc_banquet', '3', 'masquerade', ['fc_banquet_prey']],
  ['fc_doujin', '3', 'scarlet_night', ['fc_doujin_mole_done']],
  ['fc_rose', '2', 'sandstorm', ['fc_rose_night']],
  ['pth_idol', '5', 'sakura_fest', ['pth_idol_signed']],
  ['pth_idol', '5a', 'scarlet_night', ['pth_idol_underground']],
  ['nb_pudding', 'nb_pudding_3', 'scarlet_night', ['nb_pudding_cabinet']],
  ['fx_eliza', '3', 'flood', ['fx_eliza_met']],
]
/** 除了大事以外的條件都弄成立（好感、親密度、名氣、信譽照任務點寫的最低）。 */
function satisfy(g: Game, req: Rec): void {
  const set = (kind: string, key: string, v: number): Change => ({ op: 'meter', kind, key, set: v }) as unknown as Change
  const out: Change[] = []
  for (const [key, r] of Object.entries((req.favor ?? {}) as Record<string, Rec>)) out.push(set('favor', key, r.min))
  for (const [key, r] of Object.entries((req.affinity ?? {}) as Record<string, Rec>)) {
    if (g.state.meters.affinity?.[key] === undefined) fx(g, [{ kind: 'meet', npc: key } as Effect])
    out.push(set('affinity', key, r.min))
  }
  if (req.popularity) out.push(set('popularity', req.popularity.key, req.popularity.min))
  if (req.rep) out.push(set('rep', '_', 100))
  sys(g, out)
}
const last = (id: string, day: number) => ({ op: 'ext', key: CITYEVENT_EXT, value: { soon: {}, on: {}, last: { [id]: day } } }) as unknown as Change
const pass = (g: Game, hours: number): void => { for (let left = hours; left > 0; left -= 6) { sys(g, [{ op: 'time', minutes: Math.min(6, left) * 60 }]); clearEvents(g) } }

describe('不變式 4822：C2b、決定 12：任務要的城市大事到時候會來', () => {
  it.each(CITY_NODES)('%s %s：「%s」在冷卻中，好感還沒到不排；其他條件一到就排上，大事開始那天這一點開得了', (quest, node, event, flags) => {
    const g = formal()
    sys(g, [last(event, g.state.time.day)])
    const req = findNode(questEntry(g.k, quest)!, node)!.requires as Rec
    const early = Object.keys(req).some((x) => ['favor', 'affinity', 'popularity', 'rep'].includes(x))
    force(g, quest, flags)
    if (early) {
      expect(readCityEvents(g.state).soon[event], '條件還沒到').toBeUndefined()
      // 備忘錄的下一步寫得出來，也寫在等那件大事
      satisfy(g, req)
    }
    sys(g, [])
    const soon = readCityEvents(g.state).soon[event]
    expect(soon, '排上了').toBeTruthy()
    expect(opens(g, quest, node)).toBe(false)
    for (let i = 0; i < 30 && !readCityEvents(g.state).on[event]; i++) pass(g, 6)
    expect(readCityEvents(g.state).on[event], '開始了').toBeTruthy()
    // 大事那幾天的好感可能被別的事扣掉一點：補回門檻再看
    satisfy(g, req)
    expect(opens(g, quest, node)).toBe(true)
  })

  it('下一步的說明寫在等哪一件大事（備忘錄看得到這一步）', () => {
    const g = formal()
    sys(g, [last('new_year', g.state.time.day)])
    force(g, 'fc_tokko', ['fc_tokko_post_talked'])
    for (const id of ['1', '2', '2a', '2b', '3', '3a', '3b']) { const s = readStore(g.state); s.active.fc_tokko!.nodes[id] = 'done'; sys(g, [storeChange(s)]) }
    const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'fc_tokko')!
    expect(q.next?.map((n) => n.node)).toEqual(['4'])
    expect(q.next![0]!.why).toContain('要等「新年參拜」開始')
    // 布丁的「決賽」（測試 Q7）：一樣寫得出在等緋夜祭
    force(g, 'nb_pudding', ['nb_pudding_licensed', 'nb_pudding_cabinet'])
    const s = readStore(g.state)
    for (const id of ['nb_pudding_1', 'nb_pudding_2']) s.active.nb_pudding!.nodes[id] = 'done'
    sys(g, [storeChange(s)])
    const p = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'nb_pudding')!
    expect(p.next?.map((n) => n.node)).toEqual(['nb_pudding_3'])
    expect(p.next![0]!.why).toContain('要等「緋夜祭」開始')
  })

  it('大事來過、玩家沒去做：不會馬上再開；隔 CITY_RETRY_DAYS 天才再排', () => {
    const g = formal()
    force(g, 'nb_pudding', ['nb_pudding_cabinet'])
    sys(g, [])
    for (let i = 0; i < 40 && !readCityEvents(g.state).on.scarlet_night; i++) pass(g, 6)
    sys(g, [])
    expect(readStore(g.state).active.nb_pudding!.nodes.nb_pudding_3).toBe('open')
    for (let i = 0; i < 40 && readCityEvents(g.state).on.scarlet_night; i++) pass(g, 6)
    const ended = readCityEvents(g.state).last.scarlet_night!
    sys(g, [])
    expect(readCityEvents(g.state).soon.scarlet_night).toBeUndefined()
    sys(g, [last('scarlet_night', ended - CITY_RETRY_DAYS)])
    sys(g, [])
    expect(readCityEvents(g.state).soon.scarlet_night).toBeTruthy()
  })

  it('效果 city_event 的 cooldown_days：沒寫照大事自己的冷卻，寫 0 不看冷卻；end 不能同時寫', () => {
    const g = formal()
    sys(g, [last('new_year', g.state.time.day)])
    const run = (e: Rec) => g.k.effects.resolve([{ kind: 'city_event', id: 'new_year', ...e } as Effect], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(run({}).changes).toEqual([])
    expect(run({ cooldown_days: 0 }).changes.length).toBeGreaterThan(0)
    expect(run({ cooldown_days: -1 }).errors.length).toBeGreaterThan(0)
    expect(run({ end: true, cooldown_days: 0 }).errors.length).toBeGreaterThan(0)
  })
})

// ---- C3 ----

describe('不變式 4823：C3：沒有標記的格子也列這一塊、這一間的任務點', () => {
  it('街上：站在沒有標記的格子也列「任務：…」，而且只列任務點；開得了', () => {
    const g = formal()
    go(g, 'b_kabuki42_mid_north')
    const node = FORMAL.content.quest!.flatMap((q) => q.nodes.map((n: Rec) => ({ q, n }))).find(({ q, n }) => n.at?.where === 'block' && !n.at.facility && n.kind === 'choice' && !n.requires && !q.tags && !n.tags && !n.allies)!
    force(g, node.q.id, [])
    go(g, node.n.at.block)
    toBareCell(g)
    expect(g.gridView()!.here.marker).toBeNull()
    expect(openUses(g)).toContain(`quest.open:${node.q.id}:${node.n.id}`)
    expect(g.gridView()!.here.uses.every((u) => u.id.startsWith('quest.open:'))).toBe(true)
    g.launch(QUEST_ACTIVITY, { quest: node.q.id, node: node.n.id })
    expect(windowOf(g.state)?.node).toBe(node.n.id)
    // 視窗開著（或別的事進行中）就不列，不留一排按不動的
    expect(openUses(g)).toEqual([])
  })

  it('核心的 gridView 沒給 placeUses 時照舊是空的（別的功能的用途不會跑出來）；掛在人身上的任務點不列在格子上', () => {
    const g = formal()
    go(g, 'b_hive_atrium')
    toBareCell(g)
    expect(gridView(g.k, g.state)!.here.uses).toEqual([])
    const npc = FORMAL.content.quest!.flatMap((q) => q.nodes.map((n: Rec) => ({ q, n }))).find(({ n }) => n.at?.where === 'npc' && !n.requires && !n.tags)!
    force(g, npc.q.id, [])
    expect(openUses(g)).not.toContain(`quest.open:${npc.q.id}:${npc.n.id}`)
  })
})

// ---- C4 ----

/** 站進要地的一層（不走街上的入口）。 */
function intoSite(g: Game, site: string, floor?: number): void {
  const s = FORMAL.content.site!.find((x) => x.id === site)!
  g.launch('site', { site, floor: s.floors[(floor ?? 1) - 1].id })
  // 進門的事件：選最後一個（不離開要地的那種）
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.filter((x) => !x.locked).at(-1)!.id))
  expect(siteRun(g.state)?.id).toBe(site)
}
const spot = (g: Game) => clone(g.state.maps.at)

describe('不變式 4824：C4：要地裡的任務點接輿論戰、委託，做完回到原地', () => {
  it('外海平台的爆料（fc_blackspring 3c）：開得了、打得完，人還在平台那一格', () => {
    const g = formal()
    force(g, 'fc_blackspring', ['fc_blackspring_got_deed'])
    intoSite(g, 'st_platform')
    const at = spot(g)
    g.launch(QUEST_ACTIVITY, { quest: 'fc_blackspring', node: '3c' })
    g.commit(actNode(g.k, g.state))
    expect(opinionView(g.k, g.state).active).toBe(true)
    opinionPlay(g)
    clearEvents(g)
    expect(opinionView(g.k, g.state).active).toBe(false)
    expect(windowOf(g.state)).toBeNull()
    expect(siteRun(g.state)?.id).toBe('st_platform')
    expect(spot(g)).toEqual(at)
    // 視窗收掉就回到要地原本的清單
    expect(g.k.activity.blockOf(g.state, 'opinion.start')).toContain('只能做這裡的事')
  })

  it('戰姬的骨架（pth_pilot 4b）：撤退回到本社那一格；做完也是', () => {
    const g = formal()
    force(g, 'pth_pilot', ['pth_pilot_pick_senki'])
    intoSite(g, 'st_hizakura_hq', 1)
    const at = spot(g)
    const enter = (): void => {
      g.launch(QUEST_ACTIVITY, { quest: 'pth_pilot', node: '4b' })
      g.commit(actNode(g.k, g.state))
      expect(commissionRun(g.state)).toBeTruthy()
    }
    // 真的走進副本的地圖再撤退（進副本之後人暫時不在要地的地圖上，這一趟不能被當成離開）
    const onMap = (): void => {
      g.commit(chooseFace(g.k, g.state, 'meat'))
      const free = commissionView(g.k, g.state)!.branches.find((b) => !b.block)!
      g.commit(chooseBranch(g.k, g.state, free.id))
      clearEvents(g)
      expect(g.state.maps.at!.map).not.toBe(at!.map)
      expect(siteRun(g.state)?.id).toBe('st_hizakura_hq')
    }
    enter()
    onMap()
    g.commit(retreat(g.k, g.state))
    clearEvents(g)
    expect(commissionRun(g.state)).toBeNull()
    expect(siteRun(g.state)?.id).toBe('st_hizakura_hq')
    expect(spot(g)).toEqual(at)
    // 撤退之後視窗退回「還沒做」：放得下，也能再做一次（以前要地一直在進行，視窗永遠停在等）
    expect(windowOf(g.state)?.node).toBe('4b')
    g.commit(leaveNode(g.k, g.state))
    expect(windowOf(g.state)).toBeNull()
    enter()
    g.commit(retreat(g.k, g.state))
    g.commit(actNode(g.k, g.state))
    expect(commissionRun(g.state)).toBeTruthy()
    onMap()
    // 副本裡做得了副本的事（選面）；直接擺到最後一段做完（那一段的地圖關了），副本自己接著結算
    expect(g.k.activity.blockOf(g.state, 'commit:commission.face')).toBeNull()
    sys(g, [{ op: 'map.at', to: null } as unknown as Change, { op: 'map.close', id: g.state.maps.at!.map } as unknown as Change, { op: 'ext', key: 'commission', value: { ...clone(commissionRun(g.state) as unknown as Rec), stage: commissionRun(g.state)!.def.stages.length + 1, step: 'done' } } as unknown as Change], 'event')
    clearEvents(g)
    expect(commissionRun(g.state)).toBeNull()
    expect(windowOf(g.state)).toBeNull()
    expect(g.state.flags['story:pth_pilot_frame_senki']).toBe(true)
    expect(siteRun(g.state)?.id).toBe('st_hizakura_hq')
    expect(spot(g)).toEqual(at)
  })
})

describe('不變式 4825：C4：視窗什麼時候算「開出去的那一段不在了」（staleWait）', () => {
  /** 把視窗改成等某一種活動（launched 沒給＝舊存檔）。 */
  const waitFor = (g: Game, quest: string, node: string, launched?: string): void => {
    const s = readStore(g.state)
    s.window = { quest, node, step: 'wait', ...(launched ? { launched } : {}) } as never
    sys(g, [storeChange(s)], 'event')
  }
  const NO_SCENE_DEFEAT = FORMAL.content.defeat_event!.find((d) => !JSON.stringify(d).includes('adult_scene') && d.fails_commission !== false)?.id as string
  const acts = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind)

  it('要地裡委託打輸：戰敗還沒處理完時不能趁機重做或放下；接受之後委託失敗、人回到要地那一格，視窗沒有卡住', async () => {
    // 借任務點 fc_blackspring 3b 的那一場戰鬥，當成委託這一段發起的
    const other = formal()
    force(other, 'fc_blackspring', ['fc_blackspring_caught'])
    intoSite(other, 'st_platform')
    other.launch(QUEST_ACTIVITY, { quest: 'fc_blackspring', node: '3b' })
    const fight = clone(actNode(other.k, other.state).launch![0]!) as unknown as { kind: string; setup: Rec }
    const g = formal()
    force(g, 'pth_pilot', ['pth_pilot_pick_senki'])
    intoSite(g, 'st_hizakura_hq', 1)
    const at = spot(g)
    g.launch(QUEST_ACTIVITY, { quest: 'pth_pilot', node: '4b' })
    g.commit(actNode(g.k, g.state))
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, commissionView(g.k, g.state)!.branches.find((b) => !b.block)!.id))
    clearEvents(g)
    const run = commissionRun(g.state)!
    expect(run.step).toBe('play')
    fight.setup.origin = { ...(fight.setup.origin ?? {}), by: 'core', ext: { commission: run.def.id, stage: run.stage, defeat_event: NO_SCENE_DEFEAT } }
    // 戰敗用沒有成人場景的那種，接受之前不必演完一場
    g.launch(fight.kind, fight.setup)
    await surrender(g)
    expect(acts(g)).toContain('defeat')
    expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'commission' })
    expect(() => actNode(g.k, g.state)).toThrow(ActionBlocked)
    expect(() => leaveNode(g.k, g.state)).toThrow(ActionBlocked)
    for (let i = 0; i < 10 && eventView(g.k, g.state); i++) clearEvents(g)
    g.commit(acceptDefeat(g.k, g.state))
    clearEvents(g)
    expect(commissionRun(g.state)).toBeNull()
    expect(siteRun(g.state)?.id).toBe('st_hizakura_hq')
    expect(spot(g)).toEqual(at)
    if (!windowOf(g.state)) g.launch(QUEST_ACTIVITY, { quest: 'pth_pilot', node: '4b' })
    const back = clone(g.state)
    expect(() => leaveNode(g.k, back)).not.toThrow()
    g.commit(actNode(g.k, g.state))
    expect(commissionRun(g.state)).toBeTruthy()
  })

  it('任務點開的戰鬥打輸之後戰敗還在進行：不能趁機重做或放下（要地裡、街上都是）', async () => {
    const g = formal()
    force(g, 'fc_blackspring', ['fc_blackspring_caught'])
    intoSite(g, 'st_platform')
    g.launch(QUEST_ACTIVITY, { quest: 'fc_blackspring', node: '3b' })
    g.commit(actNode(g.k, g.state))
    expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'battle' })
    expect(() => actNode(g.k, g.state)).toThrow(ActionBlocked)
    await surrender(g)
    expect(acts(g)).toContain('defeat')
    expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'battle' })
    expect(() => actNode(g.k, g.state)).toThrow(ActionBlocked)
    expect(() => leaveNode(g.k, g.state)).toThrow(ActionBlocked)

    const s = formal()
    force(s, 'fc_blackspring', ['fc_blackspring_caught'])
    waitFor(s, 'fc_blackspring', '3b', 'battle')
    s.launch('event', { event: 'ev_st_bridge_crown_gate' })
    expect(acts(s)).toContain('event')
    expect(() => actNode(s.k, s.state)).toThrow(ActionBlocked)
    expect(() => leaveNode(s.k, s.state)).toThrow(ActionBlocked)
  })

  it('等成人場景（launched 是 scene）而場景還在進行：不算不在了；沒有 launched 的舊存檔在要地裡照舊當作還在等，在街上照舊可以重做', () => {
    const g = formal()
    force(g, 'pth_pilot', ['pth_pilot_pick_senki'])
    intoSite(g, 'st_hizakura_hq', 1)
    g.launch(QUEST_ACTIVITY, { quest: 'pth_pilot', node: '4b' })
    waitFor(g, 'pth_pilot', '4b', 'scene')
    const active = g.k.activity.active.bind(g.k.activity)
    const spy = vi.spyOn(g.k.activity, 'active').mockImplementation((s) => [...active(s), { kind: 'scene', owner: 'scene', id: 'x', label: '場景' }])
    expect(() => leaveNode(g.k, g.state)).toThrow(ActionBlocked)
    spy.mockRestore()
    expect(() => leaveNode(g.k, g.state)).not.toThrow()
    waitFor(g, 'pth_pilot', '4b')
    expect(() => leaveNode(g.k, g.state)).toThrow(ActionBlocked)

    const s = formal()
    force(s, 'pth_pilot', ['pth_pilot_pick_senki'])
    waitFor(s, 'pth_pilot', '4b')
    expect(() => leaveNode(s.k, s.state)).not.toThrow()
  })
})

// ---- C7 甲 ----

describe('不變式 4826：C7：流竄 AI 的線沒寫地點的步驟，在那位居民的群落也做得了', () => {
  const load = (): Game => {
    const g = newFormal()
    const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/deep-sea/strong-sink100.json', import.meta.url)), 'utf8')) as { engine: string }
    expect(g.load(raw.engine)).toBeNull()
    g.commit(useNode(g.k, g.state, 'pass'))
    return g
  }
  const doorsOf = (map: string): string[] => FORMAL.content.special_map!.find((m) => m.id === map)!.sheets.flatMap((s: Rec) => (s.cells ?? []).filter((c: Rec) => c.rogue_door).map((c: Rec) => c.rogue_door))

  it('42 條線：沒寫 at 的步驟讀出來都帶門的地方（要開委託的除外），資料本身不動', () => {
    const lines = FORMAL.content.quest!.filter((q) => q.start?.kind === 'rogue')
    expect(lines.length).toBeGreaterThanOrEqual(42)
    const k = formal().k
    let n = 0
    for (const q of lines) for (const raw of q.nodes as Rec[]) {
      if (raw.at !== undefined) continue
      const at = compiledNode(k, findNode(questEntry(k, q.id)!, raw.id)!).raw.at as Rec | undefined
      const commission = raw.kind === 'commission' || (raw.options ?? []).some((o: Rec) => o.commission !== undefined)
      expect(at, `${q.id} ${raw.id}`).toEqual(commission ? undefined : { where: 'rogue_door', rogue: q.start.rogue })
      n++
    }
    expect(n).toBeGreaterThan(20)
  })

  it('在牠門所在的群落裡列得出、開得了，輿論戰也開得了；別的群落不列；街上照舊', () => {
    const g = load()
    clearEvents(g)
    const pick = (kind: string, inside: (rogue: string) => boolean, placed = false) => FORMAL.content.quest!.filter((q) => q.start?.kind === 'rogue' && inside(q.start.rogue)).flatMap((q) => q.nodes.map((n: Rec) => ({ q, n }))).find(({ n }) => (placed || n.at === undefined) && n.kind === kind)
    const axes = [['relation', 'map_colony_relation'], ['sense', 'map_colony_sense'], ['body', 'map_colony_body'], ['look', 'map_colony_look']] as const
    const withOpinion = axes.find(([, m]) => pick('opinion', (r) => doorsOf(m).includes(r), true))!
    const doors = doorsOf(withOpinion[1])
    g.launch('colony', { axis: withOpinion[0], back: 'deep' })
    clearEvents(g)
    const op = pick('opinion', (r) => doors.includes(r), true)!
    const far = pick('choice', (r) => !doors.includes(r))!
    const flagsOf = (n: Rec): string[] => [...(n.requires?.flags ?? []), ...(n.requires?.flags_any ?? []).slice(0, 1)]
    force(g, op.q.id, flagsOf(op.n), 'event')
    force(g, far.q.id, flagsOf(far.n), 'event')
    const uses = openUses(g)
    if (opens(g, op.q.id, op.n.id)) {
      expect(uses).toContain(`quest.open:${op.q.id}:${op.n.id}`)
      g.launch(QUEST_ACTIVITY, { quest: op.q.id, node: op.n.id })
      g.commit(actNode(g.k, g.state))
      expect(opinionView(g.k, g.state).active).toBe(true)
      const at = spot(g)
      opinionPlay(g)
      expect(spot(g)).toEqual(at)
    } else expect.fail(`${op.q.id} ${op.n.id} 的條件沒弄成立：${JSON.stringify(op.n.requires)}`)
    expect(uses.some((u) => u.startsWith(`quest.open:${far.q.id}:`))).toBe(false)

    // 街上照舊：沒寫地點的步驟在街上也列
    const s = formal()
    force(s, far.q.id, flagsOf(far.n))
    satisfy(s, far.n.requires ?? {})
    go(s, 'b_hive_atrium')
    expect(openUses(s)).toContain(`quest.open:${far.q.id}:${far.n.id}`)
  })
})

// ---- C8 ----

describe('不變式 4827：C8：指路、說明句、掉頭', () => {
  it('8a：路上的橋封住時換一條走得過去的；避不開才照最短的', () => {
    const g = formal()
    go(g, 'b_hive_atrium')
    const blocks = FORMAL.content.block!.filter((b) => b.kind !== 'bridge').map((b) => b.id as string)
    const bridgesIn = (path: Array<{ block: string }>): string[] => path.slice(1).map((p) => p.block).filter((b) => (g.k.content.get('block', b) as unknown as Rec).kind === 'bridge')
    const before = new Map(blocks.map((b) => [b, routeToBlock(g.k, g.state, b)!]))
    fx(g, [{ kind: 'district_state', state: 'blockade', district: 'hive', days: 3, source: 'test' } as unknown as Effect])
    const shut = bridgesOf(g.k, 'hive').filter((b) => bridgeClosed(g.k, g.state, b) !== null)
    expect(shut.length).toBeGreaterThan(0)
    let moved = 0
    for (const b of blocks) {
      const now = routeToBlock(g.k, g.state, b)!
      const old = before.get(b)!
      expect(now.hops === null, b).toBe(old.hops === null)
      const hit = bridgesIn(old.path).some((x) => shut.includes(x))
      if (!hit) expect(now.path, b).toEqual(old.path)
      else if (!bridgesIn(now.path).some((x) => shut.includes(x))) moved++
      else expect(now.path, `${b} 避不開`).toEqual(old.path)
    }
    // 封的不是全部的橋時，一定有地方換了路
    if (shut.length < bridgesOf(g.k, 'hive').length) expect(moved).toBeGreaterThan(0)
  })

  it('8d：備忘錄寫得出沉溺與「要先認識」', () => {
    const g = formal()
    const why = (quest: string, node: string): string => {
      const e = questEntry(g.k, quest)!
      const av = availability(g.k, g.state, e, readStore(g.state).active[quest]!, findNode(e, node)!)
      return av.open ? '' : av.reason
    }
    force(g, 'oth_tower9', ['oth_tower9_relay'])
    expect(why('oth_tower9', '10')).toBe('沉溺要在 100 以上')
    force(g, 'fx_mara', [])
    expect(why('fx_mara', '1')).toMatch(/^要先認識.+/)
  })

  it('8f：閘門盤查選「掉頭」，人回到來的那一塊街區；假身分失敗的結果也寫了送回去', () => {
    for (const [from, gate] of [['b_kabuki42_upper', 'br_crown_gate_south'], ['b_sakuramachi_theater', 'br_sakura_gate']] as const) {
      const g = formal()
      go(g, from)
      let hit = false
      for (let i = 0; i < 60 && !hit; i++) {
        g.commit(arrive(g.k, g.state, gate))
        hit = eventView(g.k, g.state)?.event === 'ev_st_bridge_crown_gate'
        if (hit) break
        clearEvents(g)
        pass(g, 6)
        go(g, from)
      }
      expect(hit, gate).toBe(true)
      g.commit(chooseOption(g.k, g.state, 'o2'))
      expect(g.state.location.block).toBe(from)
    }
    const ev = FORMAL.content.event!.find((e) => e.id === 'ev_st_bridge_crown_gate')!
    expect(ev.options[0].outcomes.fail).toContainEqual({ kind: 'move', block: '$from' })
  })
})

// ---- 任務要找的人在行程時段找得到 ----

describe('不變式 4828：任務要找的人：行程寫他在這一塊的時段，一定找得到、談得了', () => {
  /** 開頭條件（親密度、旗標、信譽……）設好的一局：直接把 startRequiresWhy 說的條件補滿。 */
  function ready(quest: string, npc: string, flags: string[]): Game {
    const g = formal(77)
    sys(g, flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true })))
    sys(g, [{ op: 'meter', kind: 'affinity', key: npc, delta: 40 } as Change, { op: 'meter', kind: 'favor', key: 'netvigil', delta: 30 } as Change, { op: 'meter', kind: 'rep', key: '_', delta: 60 } as Change])
    expect(startRequiresWhy(g.k, g.state, questEntry(g.k, quest)!)).toBeNull()
    return g
  }
  it.each([
    ['os_carmen', 'npc_carmen', ['lg_carmen_clause'], 'b_oldport_night_market', [23, 0, 3, 9]],
    ['os_jess', 'npc_jess', ['cp_penny_end_win'], 'b_glass_shore_club_street', [16, 20, 1, 5]],
    ['fc_netvigil', 'npc_frost', [], 'b_under_bookstreet', [20, 22]],
    ['cp_jo', 'npc_jo', ['cp_jo_trust'], null, [4, 8, 13, 16, 20, 0]],
    ['cp_rei_trust_run', 'npc_kuga_rei', [], 'b_hive_tower4', [19, 21, 23, 1]],
    ['cp_shiori', 'npc_shiori', ['cp_shiori_trust'], 'b_kabuki42_hotel_slope', [15, 16, 17, 18]],
    ['cp_yuzu', 'npc_yuzu', ['cp_yuzu_trust'], 'b_hive_tower4', [4, 8, 10, 13]],
  ] as Array<[string, string, string[], string | null, number[]]>)('%s：在視野外也列在附近的人（走得過去），走到旁邊就談得了', (quest, npc, flags, block, hours) => {
    const g = ready(quest, npc, flags)
    let unseen = 0
    for (const day of [6, 9, 13]) {
      for (const hour of hours) {
        const st = clone(g.state) as GameState
        Object.assign(st.time, { day, hour, minute: 10 })
        const where = whereNow(g.k, st, npc)!
        if (block !== null) expect(where, `第 ${day} 天 ${hour} 點`).toEqual({ district: where.district, block })
        g.k.changes.applyAll(st, arrive(g.k, st, where.block).changes)
        expect(soughtNpcs(g.k, st)).toContain(npc)
        if (where.facility !== undefined) continue   // 在店裡：走進去找（不在街上的人）
        // 開頭的標記看得到，提示寫他在這一塊的時段
        const mark = questMarkers(g.k, st, { block: where.block }).find((m) => m.quest === quest)
        expect(mark?.where.hint).toMatch(/^平常：/)
        const at = nearbyPeople(g.k, st)
        const p = [...at.near, ...at.folded].find((x) => x.id === npc)!
        expect(p, `第 ${day} 天 ${hour} 點`).toBeTruthy()
        expect(p.approach).not.toBeNull()
        if (!g.k.grid || !gridView(g.k, st)!.people.some((x) => x.id === npc)) { unseen++; expect(p.why).toBe(`在 ${p.dist} 格外`) }
        // 走到旁邊：談那件事不再灰著
        st.maps!.at!.x = p.approach!.to[0]; st.maps!.at!.y = p.approach!.to[1]
        expect(topicRows(g.k, st, npc).find((t) => t.id === `quest:${quest}`)?.block).toBeUndefined()
        expect(() => talkQuest(g.k, st, quest)).not.toThrow()
      }
    }
    if (block !== null) expect(unseen, '這條測試不是空轉：確實有在視野外的時候').toBeGreaterThan(0)
  })
  it('沒有要找他的事：視野外照舊不列（不劇透位置）', () => {
    const g = formal(77)
    const st = clone(g.state) as GameState
    // 找一個她在這一塊、但在視野外的時刻
    for (let i = 0; i < 40; i++) {
      Object.assign(st.time, { day: 6 + i, hour: 23, minute: 10 })
      g.k.changes.applyAll(st, arrive(g.k, st, 'b_oldport_night_market').changes)
      if (!gridView(g.k, st)!.people.some((x) => x.id === 'npc_carmen')) break
    }
    expect(whereNow(g.k, st, 'npc_carmen')?.block).toBe('b_oldport_night_market')
    expect(soughtNpcs(g.k, st)).not.toContain('npc_carmen')
    expect(gridView(g.k, st)!.people.map((x) => x.id)).not.toContain('npc_carmen')
    expect(nearBlock(g.k, st, { id: 'npc_carmen', name: '卡門' })).toBe('卡門在這一塊裡，只是你現在看不到：走近一點找找。')
    expect([...nearbyPeople(g.k, st).near, ...nearbyPeople(g.k, st).folded].map((x) => x.id)).not.toContain('npc_carmen')
  })
})
