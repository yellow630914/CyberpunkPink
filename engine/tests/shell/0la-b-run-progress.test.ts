// 0la-B（dev/work/0la-B.md；使用者 2026-12-19 決定；DECISIONS 最後一條）：分段委託寫正文時，給 AI 的請求帶「委託進度」的事實——
// 共幾段與段名、現在第幾段、這一段的目標與做到哪、做完哪幾段、後面還剩哪幾段。押金（fx_lian_c_1a）實玩：第二段的正文已經讓玩家和對象見面、像收尾了，後面還有一段。
// 只補事實（放在既有的 here 區塊裡），不新增提示規則句。
// 不變式（4265～4265）：見 dev/work/0la-B.md。內容一律用測試自帶的最小假資料；真的功能，假的服務商。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, ContentPack } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { chooseBranch, chooseFace, commissionFeature, readRun, runProgressOf } from '../../src/features/commission'
import { exploreFeature } from '../../src/features/explore'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { hereRunProgressRow } from '../../src/shell/ai/promptData'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000 })

const HALL = {
  id: 'hall', name: '走廊', size: [9, 5],
  layout: ['#########', '#E1.%..T#', '#.T.#####', '#X2.%..T#', '#########'],
  cells: [
    { id: 'E1', at: [1, 1], mark: 'E', name: '大門' },
    { id: 'T1', at: [7, 1], mark: 'T', name: '北邊的盡頭' },
    { id: 'T2', at: [2, 2], mark: 'T', name: '門廳的桌子' },
    { id: 'X1', at: [1, 3], mark: 'X', name: '側門' },
    { id: 'T3', at: [7, 3], mark: 'T', name: '南邊的盡頭' },
  ],
  spots: [{ id: '!1', at: [2, 1], cover: 'dense' }, { id: '!2', at: [2, 3], cover: 'dense' }],
}
const MAP = { id: 'map_la_b', name: '辦公室', kind: 'test_la', size: [9, 5], sheets: [HALL] }
const stage = (name: string, at: string) => ({ name, faces: { meat: { map: 'map_la_b', encounter: [], goal: { kind: 'reach', at }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } })
const DEF = {
  id: 'cm_la_b', name: '押金', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {},
  stages: [stage('找到人', 'T2'), stage('上門', 'X1'), stage('收走', 'T2')]  // 同一張圖接著走（0la-A）：相鄰兩段的終點不同，下一段才不會一進來就做完（第 2 段走到側門）,
}
const SKILLS = ['mechanics', 'athletics', 'interface', 'stealth', 'negotiate', 'firearms'].map((id) => ({ id, attr: id === 'athletics' ? 'body' : id === 'interface' ? 'intellect' : 'tech', name: id, desc: `${id}。` }))
const PACK: ContentPack = {
  id: 'cm_la_b',
  content: { skill: SKILLS as never, faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }] as never, special_map: [MAP] as never, commission: [DEF] as never },
}
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5 } }

function rig(fake = false) {
  const fp = fake ? new FakeProvider() : undefined
  const { game } = makeGame({
    features: [characterFeature, exploreFeature, TEST_COMBAT, commissionFeature], content: [PACK], pc: STRONG as never,
    promptDefaults: PROMPT_DEFAULTS, ...(fp ? { fake: fp } : {}),
  } as never)
  game.launch('commission', { def: 'cm_la_b' }, { by: 'fixer', ref: 'fx_1' })
  return { game, fake: fp }
}
type G = ReturnType<typeof rig>['game']
const row = (g: G): string | undefined => hereRunProgressRow(g.k, g.state)
const enter = (g: G) => { g.commit(chooseFace(g.k, g.state, 'meat')); g.commit(chooseBranch(g.k, g.state, 'assault')) }

const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
const hereBlock = (req: AiRequest): string[] => {
  const m = /<here>\n([\s\S]*?)\n<\/here>/.exec(userText(req))
  return m ? m[1]!.split('\n') : []
}

describe('0la-B：委託進度（共幾段、現在第幾段、目標、做完與剩下的段名）', () => {
  it('4265 一開始（還沒選面）：共 3 段與段名、第 1 段還沒開始、後面還剩兩段；沒有目標那一句', () => {
    const { game } = rig()
    expect(runProgressOf(game.k, game.state)).toMatchObject({ total: 3, step: 'face', stage: 1, stageName: '找到人', finished: [], ahead: ['上門', '收走'] })
    expect(row(game)).toBe('委託進度：「押金」共 3 段（「找到人」、「上門」、「收走」）；第 1 段「找到人」還沒開始；後面還剩：「上門」、「收走」')
  })

  it('4265 進行中：現在第幾段、這一段的目標與做到沒有、已做完的與後面還剩的段名；第二段時第一段在「已做完」、第三段在「後面還剩」', () => {
    const { game } = rig()
    enter(game)
    expect(readRun(game.state)).toMatchObject({ stage: 1, step: 'play' })
    expect(row(game)).toBe('委託進度：「押金」共 3 段（「找到人」、「上門」、「收走」）；現在第 1 段「找到人」，這一段的目標：走到門廳的桌子（還沒達成）；後面還剩：「上門」、「收走」')
    expect(game.gridMove([2, 2]).status).toBe('applied')
    // 剛做完第 1 段、第 2 段還沒開始：已做完第 1 段、第 2 段還沒開始
    expect(readRun(game.state)).toMatchObject({ stage: 2, step: 'face' })
    expect(row(game)).toBe('委託進度：「押金」共 3 段（「找到人」、「上門」、「收走」）；第 2 段「上門」還沒開始；已做完：「找到人」；後面還剩：「收走」')
    enter(game)
    const mid = row(game)!
    expect(mid).toContain('現在第 2 段「上門」，這一段的目標：走到側門（還沒達成）')
    expect(mid).toContain('已做完：「找到人」')
    expect(mid).toContain('後面還剩：「收走」')
  })

  it('4265 最後一段：後面沒有了；全部做完：寫「3 段都做完了」；沒有進行中的委託沒有這一行', () => {
    const { game } = rig()
    enter(game); game.gridMove([2, 2])
    enter(game); game.gridMove([1, 3])
    enter(game)
    expect(readRun(game.state)).toMatchObject({ stage: 3, step: 'play' })
    const last = row(game)!
    expect(last).toContain('現在第 3 段「收走」')
    expect(last).toContain('已做完：「找到人」、「上門」')
    expect(last).toContain('後面沒有了，這是最後一段')
    expect(last).not.toContain('後面還剩')
    const run3 = readRun(game.state)!
    game.gridMove([2, 2])
    // 最後一段做完、收尾（commission.finish）之前：全部做完
    game.state.ext.commission = { ...run3, step: 'done', stage: 4 }
    expect(row(game)).toBe('委託進度：「押金」共 3 段（「找到人」、「上門」、「收走」），3 段都做完了')
    const none = rig().game
    none.state.ext.commission = undefined
    expect(runProgressOf(none.k, none.state)).toBeUndefined()
    expect(row(none)).toBeUndefined()
  })

  it('4265 別的面也有：內海面、輿論面的階段一樣列進度（目標句是那一面的一句話）；段沒有名字寫「第 N 階段」', () => {
    const { game } = rig()
    const run = readRun(game.state)! as Rec
    game.state.ext.commission = { ...run, step: 'play', face: 'net', stage: 2 }
    const net = row(game)!
    expect(net).toContain('現在第 2 段「上門」，這一段的目標：完成內海面這一段（還沒達成）')
    expect(net).toContain('已做完：「找到人」')
    const unnamed = { ...run, def: { ...run.def, stages: run.def.stages.map((s: Rec) => ({ ...s, name: undefined })) } }
    game.state.ext.commission = unnamed
    expect(row(game)).toContain('（「第 1 階段」、「第 2 階段」、「第 3 階段」）')
  })
})

describe('0la-B：請求裡有委託進度（只多事實、沒有新的規則句）', () => {
  it('4265 副本進行中寫正文與判定的請求，here 區塊有「委託進度：…」，帶目標與後面還剩的段名；寫在「委託現場」之後', async () => {
    const { game, fake } = rig(true)
    enter(game)
    game.gridMove([2, 2])
    enter(game)
    await game.act({ kind: 'free', text: '看看四周' })
    await game.textIdle()
    for (const task of ['narrate', 'judge']) {
      const reqs = fake!.requestsFor(task)
      expect(reqs.length, task).toBeGreaterThan(0)
      const here = hereBlock(reqs.at(-1)!)
      const i = here.findIndex((l) => l.startsWith('委託進度：'))
      expect(i, `${task}：here 要有委託進度`).toBeGreaterThanOrEqual(0)
      expect(here[i]).toContain('現在第 2 段「上門」')
      expect(here[i]).toContain('後面還剩：「收走」')
      expect(here[i]).toContain('已做完：「找到人」')
      expect(here.findIndex((l) => l.startsWith('委託現場：'))).toBeLessThan(i)
    }
  })

  it('4265 一段做完時寫的那一份正文（階段結算）：請求的 here 說下一段還沒開始、後面還剩哪些段，不是只有剛做完的這一段', async () => {
    const { game, fake } = rig(true)
    enter(game)
    game.gridMove([2, 2])
    // 一段做完的那一份報告寫正文時，狀態已經是「第 2 段還沒開始」（milestone 先改狀態、請求在報告提交之後才組）
    await game.commitNarrated({ kind: 'gig', action: 'commission.milestone', location: {}, party: [], timeline: [{ layer: 'meat', text: '找到人完成。' }], changes: [], outcome: { result: 'milestone', summary: '找到人完成，城裡過了 2 小時。' }, narration: { results: [] } }, { mode: 'new' })
    await game.textIdle()
    const reqs = fake!.requestsFor('narrate').filter((r) => hereBlock(r).some((l) => l.startsWith('委託進度：')))
    expect(reqs.length, '階段結算要寫正文').toBeGreaterThan(0)
    const here = hereBlock(reqs.at(-1)!).find((l) => l.startsWith('委託進度：'))!
    expect(here).toContain('第 2 段「上門」還沒開始')
    expect(here).toContain('已做完：「找到人」')
    expect(here).toContain('後面還剩：「收走」')
  })

  it('4265 提示詞資料沒動：narrate 的 sections 沒有新增段落（只加事實，不加規則）', () => {
    const readJson = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url)), 'utf8')) as Rec
    const narrate = readJson('tasks/narrate.json')
    expect(JSON.stringify(narrate.sections)).not.toContain('委託進度')
    expect(JSON.stringify(narrate.sections)).not.toContain('提前收尾')
  })
})
