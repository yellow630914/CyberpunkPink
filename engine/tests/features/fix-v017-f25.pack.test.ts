// v0.1.7 F25（dev/work/fix-v017-waves.md；第 1 組之三，Q7～Q9 重驗）：讀正式內容包。不變式 4955～4961。
// 一：任務點寫了要地的樓層，地圖上就有「!」的格子（那一層沒有任何標記的也有）。二：打倒守衛的段，人已經在 ★ 那裡時目標寫還差什麼。
// 三：內海追蹤度不寫負數，寫 0 與還有多少緩衝。四：進不了內海的原因寫缺哪一樣。五：預估的敵對值是乘過區倍率的。六：檢定的骰子各段各自獨立。
// 七：隊友在任務的戰鬥裡倒下，忠誠掉了的原因寫在那一則紀錄。八：第一週這種開場的線，很久的舊局不開、開了的過期自己結束（期限 from 可以寫線外的旗標）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, GameState } from '../../src'
import { Game, Sheet, clone, deriveRng, endBattle, meterOf, pointKey, sightOf } from '../../src'
import { allFeatures } from '../../src/features'
import { chooseBranch, chooseFace, commissionRules, commissionView, readRun } from '../../src/features/commission'
import { fallout } from '../../src/features/commission/close'
import { standNear } from '../../src/features/commission/guards'
import { runChange } from '../../src/features/commission/model'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { questMarkers } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { traceText } from '../../src/features/netrun/model'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const get = (kind: string, id: string): Rec => C[kind]!.find((x) => x.id === id)!
const newFormal = (content = C): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, strict: true, ai: { ai: 0 } } as never)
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
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.filter((x) => !x.locked).at(-1)!.id))
}
function formal(seed = 11, content = C): Game {
  const g = newFormal(content)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const sys = (g: Game, changes: Change[]): void => { g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } }) }
/** 直接套變更（委託進行中只能做副本裡的事，擺位置不走提交）。 */
const put = (g: Game, changes: Change[]): void => { g.k.changes.applyAll(g.state, changes) }
function force(g: Game, quest: string, flags: string[]): void {
  const store = readStore(g.state)
  store.active[quest] = { since: 0, via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  sys(g, [storeChange(store), ...flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true }))])
}
/** 開一件現實面的委託，走強攻。 */
function enter(g: Game, id: string): void {
  g.launch('commission', { def: id }, { by: 'fixer', ref: 'f25' } as never)
  if (readRun(g.state)!.step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
  g.commit(chooseBranch(g.k, g.state, 'assault'))
}

describe('不變式 4955：F25：任務點寫了要地的樓層，那一層的地圖上有記號', () => {
  it('九號塔 2F、3F（圖上沒有任何標記）：標在站得上去、不是樓梯的一格', () => {
    const g = formal()
    for (const [node, floor] of [['3', 'f2'], ['4', 'f3']] as const) {
      const flags = (get('quest', 'oth_tower9').nodes as Rec[]).find((n) => n.id === node)!.requires?.flags ?? []
      force(g, 'oth_tower9', flags as string[])
      const m = questMarkers(g.k, g.state, { site: 'st_tower9', floor }).find((x) => x.quest === 'oth_tower9' && x.node === node)
      expect(m, node).toBeTruthy()
      expect(m!.at, node).toMatchObject({ map: 'map_st_tower9', sheet: floor })
      const sheet = new Sheet(get('special_map', 'map_st_tower9').sheets.find((s: Rec) => s.id === floor))
      expect(sheet.walkable(m!.at!.x, m!.at!.y)).toBe(true)
      expect(sheet.linkAt(m!.at!.x, m!.at!.y)).toBeUndefined()
      // 從上一層下來（站在往上的樓梯）那一刻就看得到：地圖只畫看過的格子
      expect(sheet.visibleFrom({ x: 5, y: 0 }, sightOf(sheet.def)).has(pointKey(m!.at!.x, m!.at!.y))).toBe(true)
    }
  })
})

describe('不變式 4956：F25：打倒守衛的段，人已經在 ★ 那裡時寫還差什麼', () => {
  it('不在 ★：打倒誰、走到哪的 ★；站在 ★ 上或相鄰：到了，打倒誰就完成；打贏了還沒到：只寫走到哪', () => {
    const g = formal()
    enter(g, 'fx_kuga_c_1a')
    const goal = () => commissionView(g.k, g.state)!.goal!
    const star = goal().at!
    expect(goal().text).toMatch(/^打倒.*，走到.*的 ★。$/)
    const at = g.state.maps.at!
    put(g, [{ op: 'map.at', to: { map: at.map, sheet: star.sheet, x: star.at[0], y: star.at[1] } } as Change])
    expect(goal()).toMatchObject({ done: false })
    expect(goal().text).toMatch(/^已經到了.*的 ★，打倒.*就完成。$/)
    put(g, [{ op: 'map.at', to: at } as Change, runChange({ ...readRun(g.state)!, won: true })])
    expect(goal()).toMatchObject({ done: false })
    expect(goal().text).toMatch(/^走到.*的 ★。$/)
  })
})

describe('不變式 4957：F25：內海的字照實寫', () => {
  it('追蹤度是負的：寫 0 與還有多少緩衝', () => {
    expect([traceText(-10), traceText(0), traceText(35)]).toEqual(['0（還有 10 點緩衝）', '0', '35'])
  })
})

describe('不變式 4958：F25：預估的敵對值就是做完會加的數', () => {
  it('倍率不是 1 的區：目標勢力與管網路的勢力都乘過；結算用的原始數不變', () => {
    const g = formal()
    enter(g, 'fx_kuga_c_1a')
    const crown = C.district!.find((d) => d.hostility_mult?.['*'] === 2)!
    put(g, [{ op: 'location', to: { ...g.state.location, district: crown.id } } as Change])
    const run = readRun(g.state)!
    const raw = fallout(run, commissionRules(g.k))
    const def = g.k.meters.get('hostility')!
    const f = commissionView(g.k, g.state)!.close.fallout
    expect(f.faction).toBe('hizakura')
    expect(f.delta).toBe(Math.round(def.adjust!(g.state, 'hizakura', raw.delta)))
    expect(f.delta).toBeGreaterThan(raw.delta)
  })
})

describe('不變式 4959：F25：出發的檢定各段、各委託各自擲', () => {
  it('同一個種子、不同段與不同委託擲出同一個數字的次數和碰巧一樣（二十分之一上下）', () => {
    const die = (state: Pick<GameState, 'rng'>, p: string): number => deriveRng(state.rng, p).int(1, 20)
    const N = 20_000
    let stage = 0, job = 0
    for (let seed = 1; seed <= N; seed++) {
      const at = (cursor: number): Pick<GameState, 'rng'> => ({ rng: { seed, cursor } }) as never
      if (die(at(3), 'commission/pth_pilot_c_2/1/branch') === die(at(12), 'commission/pth_pilot_c_2/2/branch')) stage++
      if (die(at(3), 'commission/pth_pilot_c_2/1/branch') === die(at(3), 'commission/fx_kuga_c_1a/1/branch')) job++
    }
    for (const n of [stage, job]) { expect(n / N).toBeGreaterThan(0.042); expect(n / N).toBeLessThan(0.058) }
  })
})

describe('不變式 4960：F25：任務的戰鬥裡倒下的隊友，忠誠掉了的原因寫在那一則紀錄', () => {
  it('卸載門的「追出來的人」打贏、小麥倒下：戰鬥那一則的摘要寫她在戰鬥裡倒下，忠誠 −3', () => {
    const g = formal()
    if (!g.state.party.includes('npc_xiaomai')) put(g, [{ op: 'party', id: 'npc_xiaomai' } as Change])
    const node = (get('quest', 'oth_unload').nodes as Rec[]).find((n) => n.id === '2')!
    g.launch('battle', { mode: 'meat', allies: g.state.party.map((id) => ({ from: 'actor', id })), foes: node.combat.foes.map((f: Rec) => ({ from: 'enemy', id: f.en })), grade: node.combat.grade }, { by: 'quest', ref: 'oth_unload' } as never)
    const b = g.state.battle!
    const mai = Object.values(b.units).find((u) => u.actor === 'npc_xiaomai')!
    mai.out = 'down'
    b.result = { outcome: 'win', text: '敵人都倒下了。' } as never
    const before = meterOf(g.k, g.state, 'loyalty', 'npc_xiaomai')
    g.commit(endBattle(g.k, g.state))
    const end = g.state.reports.filter((r) => r.action === 'battle.end').at(-1)!
    expect(meterOf(g.k, g.state, 'loyalty', 'npc_xiaomai')).toBe(before - 3)
    expect(end.outcome.summary).toMatch(/小麥在戰鬥裡倒下，忠誠 -3/)
  })
})

describe('不變式 4961：F25：開場的線不在很久的舊局裡纏著人', () => {
  // 內容包要改的兩處寫在這裡驗（QUESTS.md 的 org_week1；交回給改內容包的人）：開頭加「第 15 天以後不開」、最後一點加期限
  const patched = (): typeof C => {
    const quest = clone(C.quest!)
    const q = quest.find((x) => x.id === 'org_week1')!
    q.start = { kind: 'auto', requires: { flags: ['org_done'], all: [{ kind: 'not', of: { kind: 'time', min_day: 15 } }] } }
    q.nodes.find((n: Rec) => n.id === '6').deadline = { kind: 'days', from: 'org_done', days: 14, on_expire: { close: true, complete: 'lapsed' } }
    if (!q.endings.some((e: Rec) => e.id === 'lapsed')) q.endings.push({ id: 'lapsed', title: '過去了' })
    return { ...C, quest }
  }
  const day = (g: Game, n: number, hour = 7): void => { sys(g, [{ op: 'time', minutes: ((n - g.state.time.day) * 24 + hour - g.state.time.hour) * 60 - g.state.time.minute } as unknown as Change]); clearEvents(g) }

  it('第 2 天照常開；第 71 天才做完開場的不開', () => {
    for (const [n, open] of [[2, true], [71, false]] as const) {
      const g = formal(11, patched())
      day(g, n - 1, 20)
      sys(g, [{ op: 'flag', key: 'story:org_done', value: true }])
      day(g, n, 9)
      expect(!!readStore(g.state).active.org_week1, `第 ${n} 天`).toBe(open)
    }
  })

  it('已經開著的舊存檔：從開始那天算十四天，沒滿的滿了才結束、早就過了的第一份報告就結束；沒有獎勵', () => {
    const opened = (since: number, now: number): Game => {
      const g = formal(11, patched())
      day(g, now)
      const store = readStore(g.state)
      store.active.org_week1 = { since: (since - 1) * 1440, via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
      put(g, [storeChange(store), { op: 'flag', key: 'story:org_done', value: true } as Change])
      sys(g, [])
      return g
    }
    const ended = (g: Game): boolean => readStore(g.state).done.org_week1?.ending === 'lapsed' && !readStore(g.state).active.org_week1
    const late = opened(2, 77)
    expect(ended(late)).toBe(true)
    const g = opened(8, 11)
    const cash = g.state.money.cash
    expect(ended(g)).toBe(false)
    day(g, 20, 9)
    expect(ended(g)).toBe(false)
    day(g, 23, 9)
    expect(ended(g)).toBe(true)
    expect(g.state.money.cash).toBeLessThanOrEqual(cash)
  })
})

describe('不變式 4971：F26：「要先動手嗎」還沒選之前，這一段不結算', () => {
  it('人已經站在要走到的那一格、卡還開著：不接里程碑；選完才接', () => {
    const g = formal()
    enter(g, 'fc_maids_c_1')
    const run = readRun(g.state)!
    put(g, [runChange({ ...run, stage: 3, step: 'face' })])
    g.commit(chooseFace(g.k, g.state, 'meat'))
    if (readRun(g.state)!.step === 'branch') g.commit(chooseBranch(g.k, g.state, 'assault'))
    const r = readRun(g.state)!
    expect(r).toMatchObject({ stage: 3, step: 'play' })
    const star = commissionView(g.k, g.state)!.goal!.at!
    put(g, [{ op: 'map.at', to: { map: r.map!, sheet: star.sheet, x: star.at[0], y: star.at[1] } } as Change])
    g.state.maps.instances[r.map!]!.ext = { ...g.state.maps.instances[r.map!]!.ext, contact: { group: 'main' } } as never
    // 走一格之後的 report.after：這一段有沒有接結算
    const settled = (): boolean => g.k.hooks.run('report.after', { state: g.state, report: { ...g.state.reports.at(-1)!, action: 'explore.step', changes: [], triggers: [] } } as never)
      .flatMap((h) => (h.result ?? []) as Rec[]).some((d) => d.action === 'commission.milestone')
    expect(settled()).toBe(false)
    const { contact: _c, ...ext } = g.state.maps.instances[r.map!]!.ext as Rec
    g.state.maps.instances[r.map!]!.ext = ext as never
    expect(settled()).toBe(true)
  })

  it('指到守衛旁邊時，有別格可站就不站在目標上；只剩那一格才站', () => {
    const open = new Sheet({ id: 's', size: [3, 3], layout: ['...', '...', '...'] } as never)
    expect(standNear(open, [1, 1])).toEqual([1, 0])
    expect(standNear(open, [1, 1], { goals: [[1, 0]], avoid: [[1, 0]] })).not.toEqual([1, 0])
    const one = new Sheet({ id: 's', size: [1, 2], layout: ['.', '.'] } as never)
    expect(standNear(one, [0, 1], { goals: [[0, 0]], avoid: [[0, 0]] })).toEqual([0, 0])
  })
})
