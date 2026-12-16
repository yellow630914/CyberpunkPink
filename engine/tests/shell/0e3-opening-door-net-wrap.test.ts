// 0e3（dev/work/0e3-opening-door-net-wrap.md；dev/adr/0102；待修 0e3，測試 session 重驗 0cv）：開場白的最後一個畫面、內海的正文包 <net>。不變式 2936～2939。
// O1：開場白的結尾 7 個出身有 3 個寫到主角碰門把或門框（「門還沒開」字面上沒違反）。模式 opening 寫出最後一個畫面的正面樣子：
//     主角在屋裡原本待著的地方做自己的事、聽見門外的跡象、人還在原處、還沒往門口去。execution 收尾的例子不再用門（「門開了一條縫」換掉）。
// <net> 漏包（colony.talk 1、colony.unplug 2、colony.dive 1）：輸入都有 net（talk 照結束時、dive 與 unplug 照開始時），是提示詞的問題——
//     包的要求埋在 NET_RULE 一長句的中間、execution 那一條綁在請求看不到的 layer 上、輸出格式沒提。修法：
//   1. 輸出格式多一句 NET_WRAP_RULE（system 的最後、<covered> 那一句前面；一直都在）：有 where、沒有 edge 時整段包，有 edge 時只包網內那幾段。
//   2. 報告的 net 多 edge：enter（開始時不在網內、結束時在）、leave（開始時在、結束時不在；草稿帶 launch 時不標）。
//   3. 引擎補包（regex.ts 的 wrapNet，在正則之前）：整段在網內而正文一個 <net> 都沒有時整段包起來；沒關的 <net> 補成成對的。
//   unplug 的判斷：照 ADR 0098 的規則（有 where 就是網內），渡口拔線之後人還在潛入裡（CYBERSPACE 8.6 節），所以要包；
//   測試 session 的繞過（沒有潛入、直接開渡口）拔線之後才真的離開網內，那一份是 leave。
// 組 1：程式的字與預設資料。組 2：最小資料（測試自帶一個回答 ai.net 的功能）。組 3：正式包的渡口。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Feature, GameState, ReportDraft } from '../../src'
import { Game } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { diveDraft, unplugDraft } from '../../src/features/colony'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { FakeProvider, inputOf } from '../../src/shell/ai/fakeProvider'
import { COVERED_RULE, NARRATE_MODES, NARRATE_PROMPT, NET_RULE, NET_WRAP_RULE, PROSE_OUTPUT } from '../../src/shell/ai/freeAction'
import { netWrapOf } from '../../src/shell/ai/net'
import { BUILTIN_REGEX, NET_MARK, effectiveRegex, processProse, wrapNet } from '../../src/shell/ai/regex'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeGame } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>
type Net = { where?: string[]; edge?: string; beings?: unknown[] }

const NARRATE_JSON = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/prompts/tasks/narrate.json', import.meta.url)), 'utf8')) as { sections: Record<string, any> }

// ---- 組 1：程式的字與預設資料 ----

describe('0e3 O1：開場白的最後一個畫面', () => {
  const opening = NARRATE_MODES.opening!
  it('寫出最後一個畫面：主角在屋裡原本待著的地方做自己的事，聽見門外的跡象，人還在原處、還沒往門口去', () => {
    expect(opening).toContain('最後一個畫面是主角在屋裡原本待著的地方')
    expect(opening).toContain('做自己的事')
    expect(opening).toContain('主角聽見了')
    expect(opening).toContain('人還在原處、還沒往門口去')
    // 0cv 的要求照樣在
    for (const w of ['屋裡', '門還沒開', '還沒出門', '跡象']) expect(opening).toContain(w)
  })

  it('寫正文的 execution 收尾的例子不用門（預設資料）', () => {
    const ex = (NARRATE_JSON.sections.execution as string[]).join('\n')
    expect(ex).not.toContain('門開了一條縫')
    expect(ex).toContain('每一段收尾停在玩家可以行動的畫面，例如電話還在響')
  })
})

describe('0e3 <net>：提示詞', () => {
  it('NET_RULE 講 edge（enter 從現實接進網內、leave 從網內回到現實、沒有 edge 是整段在網內）；0cv 的要點照樣在；預設資料的 net 段是同一句', () => {
    for (const w of ['edge', 'enter 是從現實接進網內', 'leave 是從網內回到現實', '沒有 edge 時整段都在網內', '<net>', '不是實體世界', '不是人', '自稱', '牠']) expect(NET_RULE).toContain(w)
    expect(NARRATE_JSON.sections.net).toBe(NET_RULE)
  })

  it('輸出格式：NET_WRAP_RULE 接在 <covered> 那一句前面（寫正文）；潤色照舊只有 <covered> 那一句', () => {
    expect(NET_WRAP_RULE).toContain('正文的第一行寫 <net>')
    expect(NET_WRAP_RULE).toContain('寫 </net>')
    expect(NET_WRAP_RULE).toContain('只包網內的那幾段')
    expect(PROSE_OUTPUT).toBe(`${NET_WRAP_RULE}${COVERED_RULE}`)
    expect(NARRATE_PROMPT.output).toBe(PROSE_OUTPUT)
  })

  it('execution 的網內那一條看 net 的 where，不再說 layer（請求的 timeline 沒有 layer）', () => {
    const ex = NARRATE_JSON.sections.execution as string[]
    expect(ex.some((x) => x.startsWith('layer 是 net'))).toBe(false)
    expect(ex.some((x) => x.startsWith('<report> 有 net 的 where 時，網內的段落用網內的質感寫'))).toBe(true)
  })

  it('預設資料的版本是 0.3.16 以上', () => {
    const [a, b, c] = PROMPT_DEFAULTS.version.split('.').map(Number)
    expect(a! * 1_000_000 + b! * 1000 + c!).toBeGreaterThanOrEqual(3016)
  })
})

describe('0e3 <net>：引擎補包（wrapNet、processProse）', () => {
  const ON = effectiveRegex([])
  const OFF = effectiveRegex([{ ...BUILTIN_REGEX.find((r) => r.builtin === 'net')!, on: false }])

  it('整段在網內、正文一個 <net> 都沒有：整段包起來；有〔網〕記號、part、不在網內都不動', () => {
    expect(wrapNet('訊號是粉的。\n你往下沉。', 'whole')).toBe('<net>\n訊號是粉的。\n你往下沉。\n</net>')
    expect(wrapNet(`${NET_MARK}訊號是粉的。`, 'whole')).toBe(`${NET_MARK}訊號是粉的。`)
    expect(wrapNet('你的身體躺在艙裡。\n訊號是粉的。', 'part')).toBe('你的身體躺在艙裡。\n訊號是粉的。')
    expect(wrapNet('一段。', undefined)).toBe('一段。')
    expect(wrapNet('  ', 'whole')).toBe('  ')
  })

  it('有標記：沒關的補 </net>、開頭少了 <net> 補上；多的開頭與沒開的收尾拿掉；包好的不動', () => {
    expect(wrapNet('<net>\n訊號是粉的。', 'whole')).toBe('<net>\n訊號是粉的。\n</net>')
    expect(wrapNet('你的身體躺著。\n<net>訊號是粉的。', 'part')).toBe('你的身體躺著。\n<net>訊號是粉的。\n</net>')
    expect(wrapNet('訊號是粉的。\n</net>\n你醒了。', 'part')).toBe('<net>訊號是粉的。\n</net>\n你醒了。')
    expect(wrapNet('<net>一<net>二</net>三</net>', 'whole')).toBe('<net>一二</net>三')
    expect(wrapNet('<net>網內。</net>\n現實。', 'part')).toBe('<net>網內。</net>\n現實。')
  })

  it('processProse：補好的 <net> 經內建正則換成〔網〕；<covered> 照樣接在最後；不在網內時和以前一樣', () => {
    const raw = '訊號是粉的。\n你往下沉。\n<covered>1</covered>'
    expect(processProse(raw, 'narrate', ON, [], 'whole')).toBe(`${NET_MARK}訊號是粉的。\n${NET_MARK}你往下沉。\n<covered>1</covered>`)
    expect(processProse(raw, 'narrate', ON, [])).toBe(raw)
    expect(processProse(raw, 'narrate', ON, [], 'part')).toBe(raw)
  })

  it('玩家停用內建的 <net> 正則：存下的是包好的 <net>…</net>（和模型自己包的一樣）', () => {
    const raw = '訊號是粉的。\n<covered>1</covered>'
    expect(processProse(raw, 'narrate', OFF, [], 'whole')).toBe('<net>\n訊號是粉的。\n</net>\n<covered>1</covered>')
    expect(processProse('<net>訊號是粉的。\n<covered>1</covered>', 'narrate', OFF, [], 'whole')).toBe('<net>訊號是粉的。\n</net>\n<covered>1</covered>')
  })
})

// ---- 組 2：最小資料 ----

/** 測試自帶的網內：旗標 e3_net 立著時回答一個網內的地點。 */
const NETTY: Feature = {
  id: 'e3_net',
  install(k) {
    (k as Game['k']).hooks.on('ai.net', 'e3_net', ({ state }) => (state.flags.e3_net === true ? { place: { rank: 10, name: '內海', what: '網路空間' } } : undefined))
  },
}

const flagTo = (value: boolean | null, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'netrun', action: 'e3.step', location: {}, party: [], timeline: [{ layer: 'net', text: '一拍。' }],
  changes: [{ op: 'flag', key: 'e3_net', value }], outcome: { result: 'ok', summary: '一步。' }, narration: { results: [] }, ...extra,
})
const still = (): ReportDraft => ({
  kind: 'netrun', action: 'e3.step', location: {}, party: [], timeline: [{ layer: 'net', text: '一拍。' }],
  changes: [{ op: 'flag', key: 'e3_other', value: true }], outcome: { result: 'ok', summary: '一步。' }, narration: { results: [] },
})

function netGame(on: boolean, fake?: FakeProvider) {
  const t = makeGame({ features: [NETTY], ...(fake ? { fake } : {}) })
  if (on) t.game.state.flags.e3_net = true
  return t
}

describe('0e3 最小資料：報告的 net.edge', () => {
  const netOf = (g: Game, d: ReportDraft): Net | undefined => narrateInputOf(g.k, g.state, d, 'new').report.net as Net | undefined

  it('開始與結束都在網內：有 where、沒有 edge（整段在網內）；netWrapOf 是 whole', () => {
    const { game } = netGame(true)
    const net = netOf(game, still())!
    expect(net.where).toEqual(['內海：網路空間'])
    expect(net).not.toHaveProperty('edge')
    expect(netWrapOf({ net })).toBe('whole')
  })

  it('開始時不在、結束時在：enter；開始時在、結束時不在：leave；netWrapOf 是 part', () => {
    const { game: g1 } = netGame(false)
    const enter = netOf(g1, flagTo(true))!
    expect(enter).toEqual({ where: ['內海：網路空間'], edge: 'enter' })
    expect(netWrapOf({ net: enter })).toBe('part')
    const { game: g2 } = netGame(true)
    const leave = netOf(g2, flagTo(null))!
    expect(leave).toEqual({ where: ['內海：網路空間'], edge: 'leave' })
    expect(netWrapOf({ net: leave })).toBe('part')
  })

  it('草稿帶 launch：結束時看不到接著開的活動，不標 leave（照開始時的地點，整段在網內）', () => {
    const { game } = netGame(true)
    const net = netOf(game, flagTo(null, { launch: [{ kind: 'e3_next', setup: {} }] }))!
    expect(net.where).toEqual(['內海：網路空間'])
    expect(net).not.toHaveProperty('edge')
  })

  it('都不在網內：沒有 net；netWrapOf 是 undefined', () => {
    const { game } = netGame(false)
    expect(netOf(game, still())).toBeUndefined()
    expect(netWrapOf({})).toBeUndefined()
    expect(netWrapOf(undefined)).toBeUndefined()
    expect(netWrapOf({ net: { beings: [] } })).toBeUndefined()
  })
})

describe('0e3 最小資料：寫正文走一次', () => {
  const reply = (text: string) => new FakeProvider({ byTask: { narrate: [{ text }] } })
  const writeOnce = async (on: boolean, d: ReportDraft, text: string): Promise<{ g: Game; fake: FakeProvider; stored: string }> => {
    const fake = reply(text)
    const { game } = netGame(on, fake)
    const r = await game.commitNarrated(d, { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await game.textIdle()
    const rep = game.state.reports.find((x) => x.action === 'e3.step')!
    return { g: game, fake, stored: rep.narration?.text ?? '' }
  }

  it('整段在網內、模型沒包：存下的每一段都有〔網〕；system 的最後有 NET_WRAP_RULE', async () => {
    const { fake, stored } = await writeOnce(true, still(), '訊號是粉的。\n你往下沉。\n<covered></covered>')
    expect(stored.startsWith(`${NET_MARK}訊號是粉的。\n${NET_MARK}你往下沉。`)).toBe(true)
    const req = fake.requestsFor('narrate')[0]!
    expect(req.system).toContain(PROSE_OUTPUT)
    expect(inputOf<{ report: { net?: Net } }>(req).report.net?.edge).toBeUndefined()
  })

  it('跨界（enter）、模型沒包：不動（哪幾段在網內只有模型知道）；請求的 net 有 edge', async () => {
    const { fake, stored } = await writeOnce(false, flagTo(true), '你躺進艙裡。\n訊號是粉的。\n<covered></covered>')
    expect(stored).not.toContain(NET_MARK)
    expect(inputOf<{ report: { net?: Net } }>(fake.requestsFor('narrate')[0]!).report.net?.edge).toBe('enter')
  })

  it('不在網內：模型寫了沒關的 <net> 也不動（和以前一樣）', async () => {
    const { stored } = await writeOnce(false, still(), '<net>一段。\n<covered></covered>')
    expect(stored.startsWith('<net>一段。')).toBe(true)
  })
})

// ---- 組 3：正式包的渡口 ----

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

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

const sysDraft = (g: Game, changes: unknown[], summary: string): ReportDraft => ({
  kind: 'system', action: 'test.bypass', location: JSON.parse(JSON.stringify(g.state.location)) as GameState['location'], party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary },
})

/** 正式包的一局，立過牆的旗標（同 0cv）；dive 是 true 時先寫成潛入中（遊戲裡到渡口一定在潛入裡），再開渡口。 */
function ferryGame(seed: number, dive: boolean): Game {
  const fake = new FakeProvider()
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  leaveHome(g)
  clearEvents(g)
  g.commit(sysDraft(g, [{ op: 'flag', key: 'story:wall_crossed', value: true }], '（繞過）過牆。'), { turn: false })
  if (dive) {
    const body = { location: JSON.parse(JSON.stringify(g.state.location)) as unknown }
    g.commit(sysDraft(g, [{ op: 'ext', key: 'dive', value: { since: 0, body, access: { type: 'fac_pod', safe: 1 }, deck: 'own' } }], '（繞過）潛入中。'), { turn: false })
  }
  const rs = g.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
  expect(rs[0]!.action).toBe('colony.enter')
  clearEvents(g)
  return g
}

describe('0e3 正式包：渡口的拔線與潛入深海', () => {
  const netOf = (g: Game, d: ReportDraft): Net => narrateInputOf(g.k, g.state, d, 'new').report.net as Net

  it('潛入中拔線（遊戲裡的路）：拔完人還在潛入裡，整段在網內，沒有 edge（要整段包）', () => {
    let done = false
    for (let seed = 1; seed <= 30 && !done; seed++) {
      const g = ferryGame(seed, true)
      const d = unplugDraft(g.k, g.state)
      if (d.outcome.result !== 'unplugged') continue
      done = true
      const net = netOf(g, d)
      expect(net.where!.some((w) => w.startsWith('內海：')), `種子 ${seed}：潛入（內海）的地點還在`).toBe(true)
      expect(net, `種子 ${seed}`).not.toHaveProperty('edge')
    }
    expect(done, '找得到拔成的種子').toBe(true)
  })

  it('測試 session 的繞過（沒有潛入、直接開渡口）：拔成了完全離開網內，edge 是 leave；沒拔成人還在渡口，沒有 edge', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 30 && seen.size < 2; seed++) {
      const g = ferryGame(seed, false)
      const d = unplugDraft(g.k, g.state)
      if (seen.has(d.outcome.result)) continue
      seen.add(d.outcome.result)
      const net = netOf(g, d)
      expect(net.where!.length).toBeGreaterThan(0)
      if (d.outcome.result === 'unplugged') expect(net.edge, `種子 ${seed}`).toBe('leave')
      else expect(net, `種子 ${seed}`).not.toHaveProperty('edge')
    }
    expect([...seen].sort()).toEqual(['unplug_fail', 'unplugged'])
  })

  it('從渡口潛進深海（草稿帶 launch deep）：不標 leave，整段在網內', () => {
    for (const dive of [true, false]) {
      const g = ferryGame(5, dive)
      const net = netOf(g, diveDraft(g.k, g.state))
      expect(net.where!.length, `dive=${dive}`).toBeGreaterThan(0)
      expect(net, `dive=${dive}`).not.toHaveProperty('edge')
    }
  })
})

// 0jg（不變式 3638）：網內標記只留一個（模型在 <net> 裡自己寫了〔網〕時，引擎不再多加一個）。不變式（待編號）。
describe('0jg 網內標記不重複', () => {
  it('<net> 裡已經有〔網〕開頭的行：只留一個', () => {
    const out = processProse('岸上。<net>〔網〕他連上線。\n〔網〕〔網〕第二行\n第三行</net>', 'narrate', BUILTIN_REGEX, [])
    expect(out).not.toContain('〔網〕〔網〕')
    expect(out).toContain('〔網〕他連上線。')
    expect(out).toContain('〔網〕第二行')
    expect(out).toContain('〔網〕第三行')
  })
})
