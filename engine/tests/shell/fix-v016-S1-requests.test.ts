// v0.1.6 的 S1（dev/work/fix-v016.md；l9-l12-verify-A.md、待修清單 r55-A）：給 AI 的請求。
//   場景層不拿路人補外觀、睡在自己的住處、副本往前走了一步、副本裡的算回報、戰鬥中與內海戰鬥、守備縮減那一句、進名冊那一步的穿著。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, Report, ReportDraft } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { checkGoal, chooseBranch, chooseFace, commissionFeature, readRun } from '../../src/features/commission'
import { exploreFeature } from '../../src/features/explore'
import { gearFeature } from '../../src/features/gear'
import { homeFeature, rentDraft } from '../../src/features/home'
import { npcsFeature } from '../../src/features/npcs'
import { restFeature, sleepDraft } from '../../src/features/rest'
import { join, rosterFeature } from '../../src/features/roster'
import { vehiclesFeature } from '../../src/features/vehicles'
import { worldFeature } from '../../src/features/world'
import { FakeProvider, requestReport, sectionOf } from '../../src/shell/ai/fakeProvider'
import { narrateNetOf } from '../../src/shell/ai/net'
import { battleLineup } from '../../src/shell/battle'
import { BATTLE_SETUPS, METER_CONTENT, TEST_COMBAT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

const rep = (summary: string, more: Rec = {}): ReportDraft => ({ kind: 'action', action: 'toy.step', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary }, ...more }) as unknown as ReportDraft
const lines = (req: AiRequest, tag: string): string[] => (sectionOf(req, tag) ?? '').split('\n').filter((x) => x !== '')
const whole = (req: AiRequest): string => [req.system ?? '', ...req.messages.map((m) => m.content)].map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n')
const here = (g: G, adult = false): string[] => g.k.prompts.data.get('here')!.rows(g.state, { task: 'narrate', target: 'narrate', who: [], adult, scan: '' })
/** 街上看得到的兩個人：一個是認識的安，一個是路人。 */
const crowd: Feature = {
  id: 's1_crowd', install: (k) => k.grid.peopleOn('s1_crowd', () => [{ id: 'npc_ann', name: '安', at: [2, 1] }, { id: 'w1', name: '上班族', at: [3, 1], role: '路人' }] as never),
}
const ANN = makeActor({ id: 'npc_ann', name: '安', role: 'npc' })

describe('寫正文的場景層不拿看得到的人補（A⑤a）', () => {
  const map = { id: 'map_s1', kind: 'block', size: [7, 3], sheets: [{ id: 's', name: '圖', size: [7, 3], layout: ['#######', 'E.....#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] }] }
  const npc = { id: 'npc_ann', name: '安', kind: 'citizen', personality: '安的個性描述。' }
  it('判定照舊帶在場的人的描述；寫正文只在「身邊」與 <bystanders> 有名字', async () => {
    const { game, fake } = makeGame({ features: [npcsFeature, crowd], actors: [ANN], content: [{ id: 's1', content: { special_map: [map], npc: [npc] } } as unknown as ContentPack], fake: true, promptDefaults: PROMPT_DEFAULTS })
    game.enterMap('map_s1')
    await game.act({ kind: 'free', text: '看看四周' })
    await game.textIdle()
    const [judge, narrate] = [fake!.requestsFor('judge')[0]!, fake!.requestsFor('narrate')[0]!]
    expect(whole(judge)).toContain('安的個性描述。')
    expect(whole(narrate)).not.toContain('安的個性描述。')
    expect(lines(narrate, 'bystanders').join()).toContain('安')
  })
})

describe('睡在自己的住處（A③、L12 0572）', () => {
  const STREET = {
    id: 'm_street', kind: 'street', size: [10, 5], sheets: [{
      id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
      cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
      spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
    }],
  }
  const PACK = {
    id: 's1_home', content: {
      special_map: [STREET], facility_type: [{ id: 'fac_home', name: '公寓' }], district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
      block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' } } }],
      residence: [{ id: 'r_unit', name: '四號塔的單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 1, rent: 100 }],
    },
  } as unknown as ContentPack
  it('沒有按進門就睡：請求寫人在自己的住處，不列屋外的人；站在門口還沒睡寫還沒進門', async () => {
    const { game, fake } = makeGame({
      features: [characterFeature, meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), worldFeature, homeFeature, restFeature, npcsFeature, crowd], content: [METER_CONTENT, PACK], actors: [ANN],
      patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_hive', block: 'b_hive', facility: 'F1' }, ext: { home: { bases: {}, main: null } } }, fake: true, promptDefaults: PROMPT_DEFAULTS,
    } as never)
    game.state.money.cred = 1000
    game.commit(rentDraft(game.k, game.state, 'r_unit'))
    game.enterMap('m_street')
    expect(here(game)).toContain('自己的住處「四號塔的單位」就在這裡，人還沒進門')
    expect(here(game).some((l) => l.startsWith('身邊：'))).toBe(true)
    const r = await game.commitNarrated(sleepDraft(game.k, game.state, { spot: 'home' }), { mode: 'new' })
    await game.textIdle()
    expect(r.reports![0]!.outcome.summary).toContain('自己的住處「四號塔的單位」')
    const req = fake!.requestsFor('narrate').at(-1)!
    expect(lines(req, 'here')).toContain('在家裡：人在自己的住處「四號塔的單位」的室內，不在街上')
    expect(lines(req, 'here')).toContain('屋裡沒有擺家具')
    expect(lines(req, 'here').filter((l) => l.startsWith('身邊：'))).toEqual([])
    expect(sectionOf(req, 'bystanders')).toBeNull()
  })
})

describe('委託的現實副本', () => {
  const HALL = {
    id: 'hall', name: '二樓的走廊', size: [7, 3], layout: ['#######', '#E12T.#', '#######'],
    cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '大門' }, { id: 'T1', at: [4, 1], mark: 'T', name: '保險櫃' }],
    spots: [{ id: '!1', at: [2, 1], cover: 'dense' }, { id: '!2', at: [3, 1], cover: 'dense' }],
  }
  const OUT = {
    id: 'm_out', kind: 'street', size: [10, 5], sheets: [{
      id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
      cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '店' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
      spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
    }],
  }
  const stage = (name: string, goal: Rec) => ({ name, faces: { meat: { map: 'map_s1_run', encounter: [], goal, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } })
  const PACK = {
    id: 's1_run', content: {
      skill: ['mechanics', 'athletics', 'interface', 'stealth', 'negotiate', 'firearms'].map((id) => ({ id, attr: 'tech', name: id, desc: `${id}。` })),
      faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }],
      item: [{ id: 'i_soda', name: '汽水', desc: '汽水。', category: 'misc', trade_category: 'food', price: 5, size: 1, legal: 'free' }],
      district: [{ id: 'glass_shore', name: '玻璃岸', grade: 1, blocks: ['b_out', 'b_side'] }],
      facility_type: [{ id: 'fac_bar', name: '酒吧' }],
      block: [
        { id: 'b_out', district: 'glass_shore', name: '外面的街', kind: 'block', map: 'm_out', exits: {}, facilities: { F1: { type: 'fac_bar', name: '門口的酒吧' } } },
        { id: 'b_side', district: 'glass_shore', name: '隔壁的街', kind: 'block', map: 'm_out', exits: {}, facilities: { F1: { type: 'fac_bar', name: '隔壁的酒吧' } } },
      ],
      special_map: [OUT, { id: 'map_s1_run', name: '辦公室', kind: 'test_s1', size: [7, 3], sheets: [HALL] }],
      commission: [{
        id: 'cm_s1', name: '押金', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {},
        stages: [stage('找到人', { kind: 'reach', at: 'T1' }), stage('開櫃子', { kind: 'check', at: 'T1', basic: 'mechanics' }), stage('收走', { kind: 'reach', at: 'E1' })],
      }],
    },
  } as unknown as ContentPack
  const rig = () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ features: [characterFeature, worldFeature, exploreFeature, TEST_COMBAT, commissionFeature, npcsFeature, crowd], content: [PACK], actors: [ANN], promptDefaults: PROMPT_DEFAULTS, fake } as never)
    game.state.location = { ...game.state.location, district: 'glass_shore', block: 'b_out' } as never
    game.enterMap('m_out')
    game.launch('commission', { def: 'cm_s1' }, { by: 'fixer', ref: 'fx_1' })
    return { game, fake }
  }
  const last = (fake: FakeProvider, task: string): AiRequest => fake.requestsFor(task as never).at(-1)!

  it('選好現實面的那一步：請求寫人已經在現場，不寫外面的街、不列街上的人（r55 A3）', async () => {
    const { game, fake } = rig()
    expect(here(game).some((l) => l.startsWith('身邊：'))).toBe(true)
    expect((await game.commitNarrated(chooseFace(game.k, game.state, 'meat'), { mode: 'new' })).status).toBe('applied')
    await game.textIdle()
    const rows = lines(last(fake, 'narrate'), 'here')
    expect(rows.some((l) => l.startsWith('委託現場：「押金」第 1 階段「找到人」'))).toBe(true)
    expect(rows.filter((l) => l.startsWith('在：') || l.startsWith('身邊：') || l.startsWith('物價：'))).toEqual([])
    expect(sectionOf(last(fake, 'narrate'), 'bystanders')).toBeNull()
  })

  it('做成了的那一步：進度寫這一步之後的，不再寫還沒做成（r55 A4）', async () => {
    const { game, fake } = rig()
    const enter = (): void => { game.commit(chooseFace(game.k, game.state, 'meat')); game.commit(chooseBranch(game.k, game.state, 'assault')) }
    enter()
    game.gridMove([4, 1])
    enter()
    game.gridMove([4, 1])
    expect(here(game).join('\n')).toContain('還沒做成')
    let done: Report | undefined
    for (let i = 0; i < 60 && !done; i++) {
      const r = await game.commitNarrated(checkGoal(game.k, game.state), { mode: 'new' })
      done = r.reports!.find(() => readRun(game.state)?.stage === 3)
    }
    expect(done).toBeDefined()
    await game.textIdle()
    expect(lines(last(fake, 'narrate'), 'here').join('\n')).not.toContain('還沒做成')
  })

  it('算回報不帶副本外的街區、店與物價；提到的物品照帶標價（r55 A2）', async () => {
    const { game, fake } = rig()
    const ask = async (): Promise<AiRequest> => {
      await game.act({ kind: 'free', text: '把汽水拿給守衛' })
      await game.textIdle()
      return last(fake, 'reward')
    }
    const outside = await ask()
    expect(sectionOf(outside, 'places')).toContain('隔壁的街')
    expect(sectionOf(outside, 'facilities')).toContain('門口的酒吧')
    game.commit(chooseFace(game.k, game.state, 'meat'))
    game.commit(chooseBranch(game.k, game.state, 'assault'))
    const inside = await ask()
    expect(sectionOf(inside, 'places')).toBeNull()
    expect(sectionOf(inside, 'facilities')).toBeNull()
    expect(sectionOf(inside, 'goods')).toContain('汽水')
    await game.act({ kind: 'free', text: '看看四周' })
    expect(sectionOf(last(fake, 'reward'), 'prices')).toBeNull()
  })
})

describe('守備照人數縮減那一句不進請求（A⑤j）', () => {
  const CUT = '隊伍只有 1 人，守備照人數縮減：4 個減成 1 個（預算 5 點）。'
  it('摘要、結果與之後的前文都沒有；畫面上的報告照舊；沒寫到的行號照原本的結果算', async () => {
    const fake = new FakeProvider({ byTask: { narrate: [{ text: '門後的燈亮著。\n<covered>1</covered>' }, { text: '走廊很長。\n<covered></covered>' }] } } as never)
    const { game } = makeGame({ fake, promptDefaults: PROMPT_DEFAULTS } as never)
    const draft = (): ReportDraft => rep(`你進了門。${CUT}警戒滿了。`, { narration: { results: [CUT, '警戒滿了。'] } })
    const a = (await game.commitNarrated(draft(), { mode: 'new' })).reports![0]!
    await game.textIdle()
    const req = fake.requestsFor('narrate')[0]!
    expect(whole(req)).not.toContain('照人數縮減')
    expect(lines(req, 'results')).toEqual(['1. 警戒滿了。'])
    expect(requestReport<Rec>(req).summary).toBe('你進了門。警戒滿了。')
    const kept = (id: string): Report => game.state.reports.find((r) => r.id === id)!
    expect(kept(a.id).outcome.summary).toContain(CUT)
    expect(kept(a.id).narration!.results).toEqual([CUT, '警戒滿了。'])
    expect(kept(a.id).narration!.uncovered).toBeUndefined()
    const b = (await game.commitNarrated(draft(), { mode: 'new' })).reports![0]!
    await game.textIdle()
    expect(kept(b.id).narration!.uncovered).toEqual([2])
    game.commit(draft())
    expect(game.k.prompts.data.get('continuity')!.rows(game.state, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' }).join()).not.toContain('照人數縮減')
  })
  it('委託與潛入寫的就是這種句子', () => {
    const src = ['commission/run.ts', 'netrun/start.ts'].flatMap((f) => [...readFileSync(new URL(`../../src/features/${f}`, import.meta.url), 'utf8').matchAll(/`(隊伍只有[^`]*照人數縮減[^`]*)`/g)].map((m) => m[1]!.replace(/\$\{[^}]*\}/g, '3')))
    expect(src).toHaveLength(3)
    for (const s of src) expect(s).toMatch(/^隊伍只有 3 人，[^。]*照人數縮減[^。]*。$/)
  })
})

describe('報告', () => {
  it('party 是空的就不送這個鍵；有人照送', async () => {
    const { game, fake } = makeGame({ fake: true, promptDefaults: PROMPT_DEFAULTS })
    await game.commitNarrated(rep('一件事。'), { mode: 'new' })
    await game.commitNarrated(rep('一件事。', { party: [{ id: 'pc', name: '零' }] }), { mode: 'new' })
    await game.textIdle()
    const [a, b] = fake!.requestsFor('narrate')
    expect(requestReport<Rec>(a!)).not.toHaveProperty('party')
    expect(requestReport<Rec>(b!).party).toEqual([{ id: 'pc', name: '零' }])
  })
  it('判定的規則寫成功程度照骰值算，和引擎一致（0012）', () => {
    expect(JSON.stringify((PROMPT_DEFAULTS.tasks as Rec[]).find((t) => t.task === 'judge')!.sections)).toContain('成功程度照骰值算')
  })
})

describe('戰鬥', () => {
  const fight = (o: Rec = {}) => {
    const { game, fake } = makeGame({ features: [characterFeature, TEST_COMBAT, npcsFeature], fake: true, promptDefaults: PROMPT_DEFAULTS, ...o } as never)
    return { game, fake: fake! }
  }
  it('每回合的小段：對面只列還在場的，退出的另一行寫怎麼退出；整場的那一份照列全部（A⑦b）', () => {
    const { game } = fight()
    game.startBattle(BATTLE_SETUPS.encounter())
    const b = game.state.battle!
    const foes = Object.values(b.units).filter((u) => u.side === 'foe')
    expect(foes.length).toBeGreaterThan(1)
    foes[0]!.out = 'fled'
    const beat = (n: number, text: string): Rec[] => [{ layer: 'meat', text: `第 ${n} 回合`, tag: 'round', data: { round: n } }, { layer: 'meat', text, tag: 'hit' }]
    const step = (id: string, timeline: Rec[]): Report => ({ ...rep('一步'), id, action: 'battle.step', time: game.state.time, timeline }) as unknown as Report
    game.state.reports.push(step('bs1', beat(1, '有人跑了。')), step('bs2', beat(2, '下一回合。')))
    b.steps = ['bs1', 'bs2']
    const ctx = (game.k.texts.get('battle_round')!.input(game.state, 'bs2') as Rec).context as Rec
    expect(ctx['已經不在場上']).toEqual([`${foes[0]!.name.replace(/ \d+$/, '')}（逃走）`])
    const all = battleLineup(game.state)!.foes.join()
    expect(all).not.toBe(ctx['對面'].join())
    expect(ctx['我方']).toHaveLength(battleLineup(game.state)!.fighters.length)
  })

  it('打的那一場的每一步不列進「之後：」（r55 A1）', () => {
    const { game } = fight()
    game.commit(rep('戰鬥之前。'))
    game.startBattle(BATTLE_SETUPS.encounter())
    for (let i = 0; i < 3 && game.battle && !game.battle.result; i++) game.battleNext({ anyone: true })
    const steps = game.state.reports.filter((r) => game.state.battle!.steps.includes(r.id) && r.outcome.summary !== '')
    expect(steps.length).toBeGreaterThan(0)
    const rows = game.k.prompts.data.get('continuity')!.rows(game.state, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' })
    expect(rows).toContain('之後：戰鬥之前。')
    for (const s of steps) expect(rows).not.toContain(`之後：${s.outcome.summary}`)
  })

  it('任務直接開的內海戰鬥：沒有人回答人在哪時，地點是內海，不當成現實', () => {
    const { game } = fight()
    expect(narrateNetOf(game.k, game.state, { ids: [] }).places).toEqual([])
    game.startBattle(BATTLE_SETUPS.encounter())
    game.state.battle!.mode = 'net' as never
    expect(narrateNetOf(game.k, game.state, { ids: [] }).places.map((p) => p.name)).toEqual(['內海'])
    expect(here(game)).toContain('在網內：內海')
    expect(here(game).some((l) => l.startsWith('物價：'))).toBe(false)
  })
})

describe('車', () => {
  it('here 寫車的名字與種類；沒有車沒有這一行', () => {
    const PACK = { id: 's1_car', content: { vehicle: [{ id: 'vh_bike', name: '夜櫻 II', class: 'motorcycle', brand: 'zakura', grade: 2, price: 1, trip_min: 5, cargo: 10, cover_hp: 10 }] } } as unknown as ContentPack
    const { game } = makeGame({ features: [characterFeature, vehiclesFeature], content: [PACK] })
    expect(here(game).some((l) => l.startsWith('你的車：'))).toBe(false)
    game.state.ext.vehicles = { seq: 1, active: 'veh1', owned: [{ uid: 'veh1', id: 'vh_bike', since: 0, cargo: [], mods: [] }] }
    expect(here(game)).toContain('你的車：夜櫻 II（機車）')
  })
})

describe('進名冊的那一步（A⑦d）', () => {
  it('請求帶他馬上會穿著的起始裝備，不只有人物卡的平常打扮；狀態照舊由 gear.kit 那一份給', async () => {
    const CREAM = { id: 'wear_s1_heels', name: '香檳細跟鞋', category: 'clothing', desc: '鞋。', price: 260, legal: 'free', size: 1, covers: ['shoes'] }
    const npc = { id: 'npc_ann', name: '安', kind: 'runner', age: 25, paths: [{ path: 'gunner', slot: 'main', tier: 2 }], outfit: '細跟涼鞋。', kit: [{ id: CREAM.id }] }
    const { game, fake } = makeGame({
      features: [characterFeature, npcsFeature, rosterFeature, gearFeature], actors: [ANN], content: [{ id: 's1_kit', content: { item: [CREAM], npc: [npc] } } as unknown as ContentPack], fake: true, promptDefaults: PROMPT_DEFAULTS,
    } as never)
    const r = await game.commitNarrated({ ...join(game.k, game.state, 'npc_ann'), actor: 'npc_ann' }, { mode: 'new' })
    await game.textIdle()
    expect(r.reports!.map((x) => x.action)).toContain('gear.kit')
    expect(whole(fake!.requestsFor('narrate').at(-1)!)).toContain('香檳細跟鞋')
  })
})
