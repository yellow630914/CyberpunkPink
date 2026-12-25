// v0.1.5 上版前 R1（dev/work/fix-v015b.md；r54-triage.md 甲節 R1、l9-l12-verify-A.md）：給 AI 的請求。
//   <input> 不再放第二份 report；<continuity>：「之後：」照發生的順序、只到這一份之前、連著相同的併成一行、不帶每週結算、結尾從完整的句子開始；
//   換錢被擋時算關係的記憶也不收；同名同身分的路人併成一行；人在副本裡時不列外面的店與物價、兩段之間寫人還在哪、走到目標那一格寫明人已經在那裡。
import { describe, expect, it } from 'vitest'
import { REPORT_SELF, reportProse } from '../../src'
import type { AiRequest, ContentPack, Feature, GameState, ReportDraft } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { chooseBranch, chooseFace, commissionFeature, readRun } from '../../src/features/commission'
import { exploreFeature } from '../../src/features/explore'
import { npcsFeature, readNpcs } from '../../src/features/npcs'
import { bystanderLines } from '../../src/shell/ai/freeAction'
import { FakeProvider, inputOf, requestReport, sectionOf } from '../../src/shell/ai/fakeProvider'
import { nearbyRows } from '../../src/shell/ai/people'
import { SETTLEMENT_ACTIONS, hereRunProgressRow, proseTail } from '../../src/shell/ai/promptData'
import { recipeData } from '../../src/shell/ai/recipe'
import { TEST_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

const rep = (summary: string, more: Rec = {}): ReportDraft => ({ kind: 'action', action: 'toy.step', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary }, ...more }) as unknown as ReportDraft
const lines = (req: AiRequest, tag: string): string[] => (sectionOf(req, tag) ?? '').split('\n').filter((x) => x !== '')
/** 照配方取的 continuity（筆數、字數截過，照送出的順序）。 */
const sent = (g: G, count: number, chars = 2000, state: GameState = g.state): string[] => {
  const got = recipeData(g.k, state, [{ kind: 'continuity', count: [count, 0, 50], chars }], {}, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' })
  return got[0]?.[1].split('\n') ?? []
}

describe('寫正文的 <input> 不放第二份報告', () => {
  it('報告只在 <report>；假的服務商照 <report> 寫第一句', async () => {
    const { game, fake } = makeGame({ fake: true, promptDefaults: PROMPT_DEFAULTS })
    await game.act({ kind: 'free', text: '看看四周' })
    await game.textIdle()
    const req = fake!.requestsFor('narrate')[0]!
    expect(requestReport<Rec>(req).input).toBe('看看四周')
    expect(inputOf<Rec>(req)).not.toHaveProperty('report')
    expect(req.messages.map((m) => m.content).join('\n').split('"input": "看看四周"')).toHaveLength(2)
    expect(game.state.reports.at(-1)!.narration!.text).toContain(`${requestReport<Rec>(req).actor}${requestReport<Rec>(req).action}`)
  })
})

describe('<continuity> 的「之後：」', () => {
  it('照發生的順序；截筆數與字數時留最近的', () => {
    const { game } = makeGame({})
    game.commit(rep('開頭', { narration: { text: '她笑了。', results: [] } }))
    for (const x of ['一', '二', '三', '四']) game.commit(rep(x))
    expect(sent(game, 9)).toEqual(['上一段的結尾：她笑了。', '之後：一', '之後：二', '之後：三', '之後：四'])
    expect(sent(game, 3)).toEqual(['上一段的結尾：她笑了。', '之後：三', '之後：四'])
    expect(sent(game, 9, 22)).toEqual(['上一段的結尾：她笑了。', '之後：三', '之後：四'])
    // 還沒有任何正文：沒有第一行，一樣照發生的順序
    const plain = makeGame({}).game
    for (const x of ['一', '二', '三']) plain.commit(rep(x))
    expect(sent(plain, 2)).toEqual(['之後：二', '之後：三'])
  })

  it('連著相同的併成一行（×N），中間隔著別的不併；併起來算一筆', () => {
    const { game } = makeGame({})
    for (const x of ['走了 1 格', '走了 1 格', '走了 1 格', '門開了', '走了 1 格']) game.commit(rep(x))
    expect(sent(game, 9)).toEqual(['之後：走了 1 格（×3）', '之後：門開了', '之後：走了 1 格'])
    expect(sent(game, 3)).toHaveLength(3)
  })

  it('敵對值衰減與週帳單這類每週結算不列；隔在中間的兩行相同照樣併', () => {
    const { game } = makeGame({})
    game.commit(rep('走了 1 格'))
    for (const action of SETTLEMENT_ACTIONS) game.commit(rep(`${action} 結算`, { kind: 'downtime', action }))
    game.commit(rep('走了 1 格'))
    expect(SETTLEMENT_ACTIONS).toEqual(expect.arrayContaining(['security.decay', 'bill.settle']))
    expect(sent(game, 20)).toEqual(['之後：走了 1 格（×2）'])
  })
})

describe('上一段的結尾從完整的句子開始', () => {
  it('切在句子中間：從切點後第一個完整的句子開始；對白中間不算句子的開頭', () => {
    const tail = `雷點頭。${'走'.repeat(20)}。`
    expect(proseTail(`${'前'.repeat(50)}，${'後'.repeat(5)}。${tail}`, tail.length + 3)).toBe(tail)
    // 0061：切點落在對白裡（「別急。我認得他們。」雷的手……）：從對白之後的那一句開始
    expect(proseTail(`奈奈說：「先別急，我認得他們。別動手。」雷的手離開了槍套。`, 22)).toBe('雷的手離開了槍套。')
    // 段落的開頭也算
    expect(proseTail(`沒有句號的一行\n第二行的字`, 8)).toBe('第二行的字')
  })
  it('切點剛好在句子的開頭、不必切、找不到句子的開頭：照舊', () => {
    expect(proseTail('第一句。第二句。', 4)).toBe('第二句。')
    expect(proseTail('短短一句。', 300)).toBe('短短一句。')
    expect(proseTail('甲'.repeat(20), 5)).toBe('甲'.repeat(5))
    expect(proseTail(`${'甲'.repeat(20)}。`, 5)).toBe(`${'甲'.repeat(4)}。`)
  })
  it('請求裡的那一行照它', () => {
    const { game } = makeGame({})
    game.commit(rep('聊', { narration: { text: `${'長'.repeat(290)}。她把杯子推過來。${'天'.repeat(280)}。`, results: [] } }))
    expect(sent(game, 1)[0]).toBe(`上一段的結尾：${'她把杯子推過來。'}${'天'.repeat(280)}。`)
  })
})

describe('寫一份已經提交的報告：前文只到它之前', () => {
  const SLOT = 'r1_open'
  const prose: Feature = {
    id: 'r1_prose', install(k) {
      k.texts.define(reportProse({ id: SLOT, owner: 'r1_prose', describe: '事件的開頭。', mode: 'event_open', max: 200, context: (_s, r) => ({ 開頭: r.outcome.summary }) }))
    },
  }
  const rig = () => makeGame({ features: [prose], fake: true, promptDefaults: PROMPT_DEFAULTS })

  it('散文槽：不帶這一份自己的開頭，也不帶同一次接著提交的下一步', async () => {
    const { game, fake } = rig()
    game.commit(rep('你投降了。'))
    game.commit(rep('你被帶到大桌旁。', { kind: 'event', action: 'toy.event', texts: [{ slot: SLOT, ref: REPORT_SELF }] }))
    await game.textsIdle()
    expect(lines(fake!.requestsFor('narrate')[0]!, 'continuity')).toEqual(['之後：你投降了。'])
  })

  it('接著寫、重寫舊的一份：它自己的舊正文與之後發生的事都不進前文', async () => {
    const { game, fake } = rig()
    game.commit(rep('前一段', { narration: { text: '前一段的正文。', results: [] } }))
    game.commit(rep('走到門口。'))
    const [mine] = game.commit(rep('門開了。', { narration: { text: '門開了的正文。', results: [] } }))
    game.commit(rep('荷官把牌推過來。', { narration: { text: '之後那一段的正文。', results: [] } }))
    game.commit(rep('再之後。'))
    expect((await game.moreText(mine!.id, { mode: 'rewrite', direction: '短一點' })).status).toBe('applied')
    expect(lines(fake!.requestsFor('narrate')[0]!, 'continuity')).toEqual(['上一段的結尾：前一段的正文。', '之後：走到門口。'])
    expect(inputOf<Rec>(fake!.requestsFor('narrate')[0]!)).not.toHaveProperty('at')
    game.rewriteText(mine!.id)
    await game.textsIdle()
    expect(lines(fake!.requestsFor('narrate').at(-1)!, 'continuity')).toEqual(['上一段的結尾：前一段的正文。', '之後：走到門口。'])
  })
})

describe('換錢被擋下時，算關係寫的記憶也不收', () => {
  const LIE = '她從自己的帳戶轉了同樣的數目給你。'
  const run = async (reward: Rec[], text: string) => {
    const t = makeGame({
      features: [characterFeature, npcsFeature], actors: [makeActor({ id: 'npc_nana', name: '奈奈', role: 'npc' })],
      patch: { money: { cred: 500, cash: 500 } } as never,
      fake: { byTask: { reward: [{ json: { items: reward.map((e) => ({ from: { source: 'degree' }, ...e })) } }], relate: [{ json: { items: [{ id: 'npc_nana', amount: 2, memory: LIE }] } }] } } as never,
    })
    const r = await t.game.act({ kind: 'free', text, target: 'npc_nana' } as never)
    expect(r.status).toBe('applied')
    await t.game.textIdle()
    return { ...t, r: r.reports[0]!, memories: (readNpcs(t.game.state).memories ?? []).map((m) => m.text) }
  }
  it('記憶裡沒有那一句，這一步改由報告的摘要記；結果與給寫正文的 <results> 也沒有；好感照算', async () => {
    const bad = await run([{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 100 }], '請奈奈轉帳給我')
    expect(bad.game.state.money).toEqual({ cred: 500, cash: 500 })
    expect(bad.memories.join('\n')).not.toContain(LIE)
    expect(bad.memories.join('\n')).toContain('錢沒有動')
    expect(JSON.stringify([bad.r.narration!.results, bad.r.outcome.summary, sectionOf(bad.fake!.requestsFor('narrate')[0]!, 'results')])).not.toContain('記下了一件事')
    expect(bad.r.changes.some((c) => c.op === 'meter' && (c as Rec).kind === 'affinity')).toBe(true)
  })
  it('沒有被擋的照收', async () => {
    const good = await run([{ kind: 'cash', amount: -20 }], '請奈奈喝一杯')
    expect(good.memories).toContain(LIE)
  })
})

describe('同名同身分的路人併成一行', () => {
  const crowd: Feature = {
    id: 'r1_crowd', install: (k) => k.grid.peopleOn('r1_crowd', () => [
      { id: 'w1', name: '上班族', at: [2, 1], role: '路人' }, { id: 'w2', name: '上班族', at: [3, 1], role: '路人' }, { id: 'w3', name: '上班族', at: [4, 1], role: '警衛' },
    ] as never),
  }
  const map = { id: 'map_r1', kind: 'block', size: [7, 3], sheets: [{ id: 's', name: '圖', size: [7, 3], layout: ['#######', 'E.....#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] }] }
  it('here 的「身邊」與 <bystanders>', async () => {
    const { game, fake } = makeGame({ features: [crowd], content: [{ id: 'r1', content: { special_map: [map] } } as unknown as ContentPack], fake: true, promptDefaults: PROMPT_DEFAULTS })
    game.enterMap('map_r1')
    expect(nearbyRows(game.k, game.state)).toEqual(['上班族（路人） ×2', '上班族（警衛）'])
    await game.act({ kind: 'free', text: '看看四周' })
    await game.textIdle()
    const req = fake!.requestsFor('narrate')[0]!
    expect(lines(req, 'bystanders')).toEqual(['上班族（路人） ×2', '上班族（警衛）'])
    expect(lines(req, 'here').filter((l) => l.startsWith('身邊：'))).toEqual(['身邊：上班族（路人） ×2', '身邊：上班族（警衛）'])
  })
  it('只有一個人、名字不同：照舊', () => {
    expect(bystanderLines([{ name: '甲' }, { name: '乙', role: '路人' }])).toBe('甲\n乙（路人）')
  })
})

describe('人在副本裡', () => {
  const HALL = {
    id: 'hall', name: '二樓的走廊', size: [7, 3], layout: ['#######', '#E12T.#', '#######'],
    cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '大門' }, { id: 'T1', at: [4, 1], mark: 'T', name: '保險櫃' }],
    spots: [{ id: '!1', at: [2, 1], cover: 'dense' }, { id: '!2', at: [3, 1], cover: 'dense' }],
  }
  const stage = (name: string, goal: Rec) => ({ name, faces: { meat: { map: 'map_r1_run', encounter: [], goal, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } })
  const PACK = {
    id: 'r1_run', content: {
      skill: ['mechanics', 'athletics', 'interface', 'stealth', 'negotiate', 'firearms'].map((id) => ({ id, attr: 'tech', name: id, desc: `${id}。` })),
      faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }],
      item: [{ id: 'i_soda', name: '汽水', desc: '汽水。', category: 'misc', trade_category: 'food', price: 5, size: 1, legal: 'free' }],
      special_map: [{ id: 'map_r1_run', name: '辦公室', kind: 'test_r1', size: [7, 3], sheets: [HALL] }],
      commission: [{
        id: 'cm_r1', name: '押金', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {},
        stages: [stage('找到人', { kind: 'reach', at: 'T1' }), stage('開櫃子', { kind: 'check', at: 'T1', basic: 'mechanics' }), stage('收走', { kind: 'reach', at: 'E1' })],
      }],
    },
  } as unknown as ContentPack
  const rig = () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ features: [characterFeature, exploreFeature, TEST_COMBAT, commissionFeature], content: [PACK], promptDefaults: PROMPT_DEFAULTS, fake } as never)
    game.state.location = { ...game.state.location, district: 'glass_shore', block: 'b_out', facility: 'F1' } as never
    game.launch('commission', { def: 'cm_r1' }, { by: 'fixer', ref: 'fx_1' })
    return { game, fake }
  }
  const enter = (g: G): void => { g.commit(chooseFace(g.k, g.state, 'meat')); g.commit(chooseBranch(g.k, g.state, 'assault')) }
  const here = (g: G): string[] => g.k.prompts.data.get('here')!.rows(g.state, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' })

  it('還沒進去：照舊寫「在：」；進去之後不列副本外的店與物價，委託現場不必再補一句', () => {
    const { game } = rig()
    expect(here(game).some((l) => l.startsWith('在：'))).toBe(true)
    expect(here(game)).toContain('物價：汽水 5')
    expect(here(game).some((l) => l.startsWith('委託現場：'))).toBe(false)
    enter(game)
    expect(here(game).filter((l) => l.startsWith('在：') || l.startsWith('物價：'))).toEqual([])
    expect(here(game)).toContain('委託現場：「押金」第 1 階段「找到人」，人在二樓的走廊裡')
  })

  it('兩段之間（剛做完一段、還沒選下一段）：寫人還在那一段的圖裡，一樣不列外面的店', () => {
    const { game } = rig()
    enter(game)
    expect(game.gridMove([4, 1]).status).toBe('applied')
    expect(readRun(game.state)).toMatchObject({ stage: 2, step: 'face' })
    expect(here(game)).toContain('委託現場：「押金」第 1 階段「找到人」剛做完，人還在二樓的走廊裡')
    expect(here(game).filter((l) => l.startsWith('在：') || l.startsWith('物價：'))).toEqual([])
  })

  it('走到目標那一格、還沒做：寫明人已經在那裡；離開之後照舊寫還沒達成', () => {
    const { game } = rig()
    enter(game)
    game.gridMove([4, 1])
    enter(game)
    game.gridMove([4, 1])
    expect(readRun(game.state)).toMatchObject({ stage: 2, step: 'play' })
    expect(hereRunProgressRow(game.k, game.state)).toContain('（人已經在那裡，還沒做成）')
    game.gridMove([3, 1])
    expect(hereRunProgressRow(game.k, game.state)).toContain('（還沒達成）')
  })
})
