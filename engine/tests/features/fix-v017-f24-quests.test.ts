// v0.1.7 重驗 F24（任務線 Q5、Q6）：等城市大事的步驟寫出還要多久、選項要的大事也由任務排、替勢力自己做的委託不加它的敵對值、
// 引號收尾的句子補句號、內海戰的敘述不寫死隻數、舊存檔的零與澄拿得到構裝。不變式 4950～4954。全部用正式內容包跑。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { Game, clone, endSentence, joinSentences } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { CITYEVENT_EXT, readCityEvents } from '../../src/features/cityevent'
import { DEFAULT_ANNOUNCE_DAYS } from '../../src/features/cityevent/model'
import { failReturn, fallout, settleDone } from '../../src/features/commission/close'
import { commissionRules } from '../../src/features/commission/model'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { cyberOf } from '../../src/features/cyberware'
import { deckOf } from '../../src/features/deck'
import { chooseOption, eventView } from '../../src/features/director'
import { actorOf } from '../../src/features/npcs'
import { availability, questLog } from '../../src/features/quest'
import { questEntry, readStore, storeChange } from '../../src/features/quest/model'
import { CITY_RETRY_DAYS, findNode } from '../../src/features/quest/nodes'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const FORMAL = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const blank = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL }] as never, strict: true, ai: { ai: 0 } } as never)
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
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
function formal(): Game {
  const g = blank()
  g.newGame({ seed: 11, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const sys = (g: Game, changes: Change[]): Report[] =>
  g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } })
const reload = (g: Game): Game => {
  const next = blank()
  expect(next.load(g.save('manual', 't'))).toBeNull()
  return next
}
const meter = (kind: string, key: string, v: number): Change => ({ op: 'meter', kind, key, set: v }) as unknown as Change
const city = (value: Rec): Change => ({ op: 'ext', key: CITYEVENT_EXT, value: { soon: {}, on: {}, last: {}, ...value } }) as unknown as Change
/** 一條線放進進行中：done 的步驟做完、旗標立好。 */
function force(g: Game, quest: string, flags: string[], done: string[] = [], more: Change[] = []): void {
  const store = readStore(g.state)
  store.active[quest] = { since: 0, via: 'test', nodes: Object.fromEntries(done.map((d) => [d, 'done'])), picks: {}, clocks: {}, picked: {} } as never
  sys(g, [storeChange(store), ...flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true })), ...more])
}
const why = (g: Game, quest: string, node: string): string => {
  const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === quest)!
  return q.next?.find((n) => n.node === node)?.why ?? q.open.find((n) => n.node === node)?.waiting ?? ''
}
const pass = (g: Game, hours: number): void => { for (let left = hours; left > 0; left -= 6) { sys(g, [{ op: 'time', minutes: Math.min(6, left) * 60 }]); clearEvents(g) } }

const TOKKO_DONE = ['1', '2', '2a', '2b', '3', '3b']
describe('不變式 4950：等城市大事的步驟寫得出還要等多久，舊存檔也等得到', () => {
  it('總長的決鬥：好感還沒到寫「別的條件都到了之後 3 天內」，到了就排上、寫還有幾天；存檔讀回來照樣排上，幾天內開始', () => {
    const old = formal()
    const today = old.state.time.day
    // 舊存檔：新年參拜剛結束、好感不夠
    force(old, 'fc_tokko', ['fc_tokko_post_talked'], TOKKO_DONE, [city({ last: { new_year: today } }), meter('favor', 'tokko', 60), meter('rep', '_', 100)])
    expect(why(old, 'fc_tokko', '4')).toContain(`要等「新年參拜」開始（別的條件都到了之後 ${DEFAULT_ANNOUNCE_DAYS} 天內開始）`)
    expect(readCityEvents(old.state).soon.new_year).toBeUndefined()
    const g = reload(old)
    sys(g, [meter('favor', 'tokko', 80)])
    expect(readCityEvents(g.state).soon.new_year).toBeTruthy()
    expect(why(g, 'fc_tokko', '4')).toBe(`要等「新年參拜」開始（再 ${DEFAULT_ANNOUNCE_DAYS} 天）`)
    pass(g, 24)
    expect(why(g, 'fc_tokko', '4')).toContain('（再 2 天）')
    const from = g.state.time.day
    for (let i = 0; i < 20 && !readCityEvents(g.state).on.new_year; i++) pass(g, 6)
    expect(g.state.time.day - from).toBeLessThanOrEqual(DEFAULT_ANNOUNCE_DAYS)
    sys(g, [meter('favor', 'tokko', 80)])
    const e = questEntry(g.k, 'fc_tokko')!
    expect(availability(g.k, g.state, e, readStore(g.state).active.fc_tokko!, findNode(e, '4')!).open).toBe(true)
  })

  it('大事來過、沒去做：寫最多還要幾天', () => {
    const g = formal()
    force(g, 'fc_tokko', ['fc_tokko_post_talked'], TOKKO_DONE, [meter('favor', 'tokko', 80), meter('rep', '_', 100)])
    const s = readStore(g.state)
    s.active.fc_tokko!.nodes['4'] = 'open'
    sys(g, [storeChange(s), city({ last: { new_year: g.state.time.day } })])
    expect(readCityEvents(g.state).soon.new_year).toBeUndefined()
    expect(why(g, 'fc_tokko', '4')).toBe(`要等「新年參拜」開始（最多再 ${CITY_RETRY_DAYS + DEFAULT_ANNOUNCE_DAYS} 天）`)
  })

  it('屋頂的演唱：只有「緋夜祭」那個選項在等大事，任務也替它排上', () => {
    const g = formal()
    force(g, 'pth_idol', ['pth_idol_cap_kei'], [], [meter('rep', '_', 100)])
    sys(g, [])
    expect(readCityEvents(g.state).soon.scarlet_night).toBeTruthy()
  })
})

describe('不變式 4951：委託人就是目標勢力自己時，這件委託不加它的敵對值', () => {
  const OWN: Array<[string, string]> = [['fc_starbelle_c_ledger', 'starbelle'], ['fc_kunlun_c_uplink', 'kunlun'], ['fc_eden_c_member', 'eden'], ['fc_chrome_c_photo', 'chrome']]
  const runOf = (def: Rec): never => ({
    def, setup: {}, origin: { by: 'quest', ref: 'x' }, stage: 1, step: 'play', alert: 0, peak: 0, trace: 60, net_peak: 60, net_located: true, links: [],
    route: [{ stage: 1, face: 'meat', kind: 'assault' }, { stage: 2, face: 'meat', kind: 'assault' }, { stage: 3, face: 'net', kind: 'assault' }],
  }) as never

  it.each(OWN)('%s：全程強攻、留了追蹤度、被定位，%s 的敵對值不動；換一個委託人就照舊加', (id, faction) => {
    const g = formal()
    const def = clone(FORMAL.commission!.find((c) => c.id === id)!)
    expect([def.employer, def.target_faction]).toEqual([faction, faction])
    const hostile = (changes: Change[]): Change[] => changes.filter((c) => (c as Rec).kind === 'hostility' && (c as Rec).key === faction)
    expect(fallout(runOf(def), commissionRules(g.k))).toMatchObject({ faction: null, delta: 0 })
    expect(hostile(settleDone(g.k, g.state, runOf(def)).changes)).toEqual([])
    expect(JSON.stringify(failReturn(g.k, runOf(def), {}, true))).not.toContain('"located":{')
    const other = { ...def }
    delete other.employer
    expect(hostile(settleDone(g.k, g.state, runOf(other)).changes)).toHaveLength(1)
    expect(JSON.stringify(failReturn(g.k, runOf(other), {}, true))).toContain('"located":{')
  })

  it('正式包：勢力線的委託目標是自己那個勢力的，只剩玩家自己決定去偷的那一件（甜心的配方）沒有寫委託人', () => {
    const own = FORMAL.commission!.filter((c) => c.series === `fc_${c.target_faction}` && c.employer !== c.target_faction).map((c) => c.id)
    expect(own).toEqual(['fc_sweetheart_c_line14'])
    for (const c of FORMAL.commission!) if (c.employer !== undefined) expect(OWN.map(([id]) => id), c.id).toContain(c.id)
  })
})

describe('不變式 4952：引號收尾的一句照樣補句號', () => {
  it('引號裡面已經有句末標點的原樣，沒有的補在引號外面', () => {
    for (const s of ['她說：「走吧。」', '她說「走吧！」', '『還有……』', '「他說『好。』」']) expect(endSentence(s)).toBe(s)
    expect(joinSentences(['她說「老闆你是好人」', '「阿蟹『手臂』」走到了結局'])).toBe('她說「老闆你是好人」。「阿蟹『手臂』」走到了結局。')
    expect(joinSentences(['測試費給一件「客服腔」', '好感（夜鶯）：+10'])).toBe('測試費給一件「客服腔」。好感（夜鶯）：+10。')
  })
})

describe('不變式 4953：內海戰的敵人照進場人數縮減，敘述不寫死隻數與波數', () => {
  it('有 netfight 的任務點的字裡沒有「兩個戒律隊員」「第三波」這種寫法；2a 不說被釘住', () => {
    const bad = /第?[一二兩三四五六]波|一批一批|(?:[兩三四五六]|一群|一排)(?:個|隻|名|位)?[^，。]{0,6}(?:蕾絲|程式|遺魂|隊員|獵犬|劍靈)/
    for (const q of FORMAL.quest!) for (const n of q.nodes as Rec[]) {
      if (![n, ...((n.options ?? []) as Rec[])].some((h) => h.netfight)) continue
      expect(`${n.text ?? ''}${n.success?.text ?? ''}${n.fail?.text ?? ''}`, `${q.id} ${n.id}`).not.toMatch(bad)
    }
    const after = FORMAL.quest!.find((q) => q.id === 'fc_nightingale')!.nodes.find((n: Rec) => n.id === '2a').text as string
    expect(after).not.toMatch(/波|釘住/)
  })
})

describe('不變式 4954：v0.1.6 以前的存檔裡在名冊上的零與澄，讀檔後有甲板與構裝', () => {
  const GUN = 'cs_starter_pistol_1'
  const DECK = 'cyb_starter_deck_100'
  const count = (g: Game): number => g.state.inventory.filter((s) => s.id === GUN).reduce((n, s) => n + s.qty, 0)
  /** 舊存檔的樣子：在名冊上，沒給過構裝；deck 是有沒有甲板；bridge 是有沒有橋。 */
  const old = (deck: boolean, bridge: boolean): Game => {
    const g = formal()
    for (const id of ['npc_zero', 'npc_cheng']) {
      if (!g.state.actors[id]) sys(g, actorOf(g.k, g.state, id) as Change[])
      g.commit({ kind: 'action', action: 'npc_recruit', args: { target: id }, location: clone(g.state.location), party: [], timeline: [], changes: [], outcome: { result: 'success', summary: '測試' } } as never)
      expect(g.k.conditions.test({ kind: 'in_roster', who: id } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }), id).toBe(true)
      const a = g.state.actors[id]!
      delete a.ext.deck
      delete g.state.flags[`deck_kit:${id}`]
      if (!deck) {
        delete g.state.flags[`npc_deck:${id}`]
        const pieces = cyberOf(g.state, id).filter((p) => p.slot !== 'brain' && (bridge || p.slot !== 'bridge'))
        if (bridge) a.ext.cyber = { pieces } as never
        else { delete a.ext.cyber; a.ext.bridge = null as never }
      }
    }
    g.state.inventory = g.state.inventory.filter((s) => s.id !== GUN)
    return g
  }
  it.each([['有甲板', true, true], ['有橋沒有甲板', false, true], ['橋與甲板都沒有', false, false]])('%s：讀檔補上，再讀一次不重給', (_n, deck, bridge) => {
    const g = reload(old(deck, bridge))
    for (const id of ['npc_zero', 'npc_cheng']) {
      expect(cyberOf(g.state, id).map((p) => p.bp), id).toContain(DECK)
      expect(deckOf(g.k, g.state, id).equipped.map((p) => p.id), id).toEqual([GUN])
    }
    expect(count(g)).toBe(2)
    expect(count(reload(g))).toBe(2)
  })
})
