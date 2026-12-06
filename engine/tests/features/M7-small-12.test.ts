// M7-small-12：任務點的成人場景「一條路徑上最多一個」（dev/work/M7-small-12.md；dev/adr/0067；DATA 14.4、14.12；不變式 2666、2667）。
// 原本載入檢查把「任務點與選項合計」只收一個；BOND_QUESTS 的寫法是每個選項各帶一種場景、選項互斥，實際只走一條。
// 改成：任務點自己帶了，它的選項就不能再帶；任務點沒帶時，每個選項各自最多一個。執行時只開選中的那個選項的場景。
// 內容與替身都是測試自帶的最小假資料（街區、區；玩具的 scene 活動只把 setup 記進 ext）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Report } from '../../src'
import { clone } from '../../src'
import { actNode, questFeature, questProblems } from '../../src/features/quest'
import { SCENE_TWICE } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'm7s12_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'm7s12_stubs', ...INERT })
  },
}
const SUPPORT = { id: 'm7s12_support', content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }] } } as unknown as ContentPack

/** 玩具的成人場景：開場時把 setup 記進 ext.s12_scene（一個陣列，開幾次記幾筆）。 */
const toyScene: Feature = {
  id: 'm7s12_scene',
  install: (k) => {
    k.activity.define({
      kind: 'scene', owner: 'm7s12_scene', order: 26,
      active: (s) => (Array.isArray(s.ext.s12_scene) && s.ext.s12_scene.length > 0 ? { id: 's1', label: '場景' } : null),
      allow: ['scene.', 'commit:scene.'], reason: () => '場景中。',
      start: (_k, state, setup) => [{
        kind: 'event', action: 'scene.start', location: clone(state.location), party: [], timeline: [],
        changes: [{ op: 'ext', key: 's12_scene', value: [...((state.ext.s12_scene as unknown[] | undefined) ?? []), clone(setup)] } as unknown as Change],
        outcome: { result: 'started', summary: '場景開始。' },
      }],
    })
  },
}

const HOME = { where: 'block', block: 'blk_home' }
const LIE = { when: 'success', nature: 'consensual', start_position: 'lying' }
const LAP = { when: 'success', nature: 'consensual', start_position: 'lap' }
const NODE_SCENE = { when: 'success', nature: 'consensual', start_position: 'standing' }

/** 一條 BOND 寫法的線：第一點是 choice，選項各帶一種場景（躺平／膝上），第三個選項不帶。 */
const choiceNode = (o: Rec = {}): Rec => ({
  id: 'c', title: '今晚', kind: 'choice', at: HOME,
  options: [
    { label: '躺平', adult_scene: LIE, success: { set_flags: ['fx_lie'], complete: 'good' } },
    { label: '膝上', adult_scene: LAP, success: { set_flags: ['fx_lap'], complete: 'good' } },
    { label: '改天', success: { set_flags: ['fx_later'], complete: 'good' } },
  ],
  ...o,
})
const line = (node: Rec): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' },
  nodes: [node], endings: [{ id: 'good', title: '好結局' }],
})

function rig(quests: Rec[], scene = true) {
  const content = [SUPPORT, { id: 'm7s12_quests', content: { quest: quests } } as unknown as ContentPack]
  const g = makeGame({ features: [STUBS, questFeature, ...(scene ? [toyScene] : [])], content }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  return g
}
type G = ReturnType<typeof rig>

const commit = (g: G, changes: Change[]): Report[] => g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const begin = (g: G): void => {
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  commit(g, r.changes)
}
const scenes = (g: G): Rec[] => (g.state.ext.s12_scene as Rec[] | undefined) ?? []
/** 開 choice 的視窗、選一個；回傳草稿裡要開的場景（launch 的 scene）與提交後的報告。 */
function pick(g: G, label: string): { launched: Rec[]; reports: Report[] } {
  g.launch('quest', { quest: 'fx_t', node: 'c' })
  const d = actNode(g.k, g.state, label)
  const launched = (d.launch ?? []).filter((l) => l.kind === 'scene').map((l) => l.setup as Rec)
  return { launched, reports: g.commit(d) }
}

// ===================================================================================================================
describe('不變式 2666：載入檢查，一條路徑上最多一個成人場景（DATA 14.4、14.12）', () => {
  const load = (node: Rec): string[] => questProblems(rig([]).k, line(node), 'load')

  it('任務點沒帶：每個選項各帶一個照收（load 與整包載入都過）', () => {
    expect(load(choiceNode())).toEqual([])
    // 整包載入（ready）也不擋：makeGame 有錯會丟 ContentError
    expect(() => rig([line(choiceNode())])).not.toThrow()
    // 四個選項全帶也照收
    const four = choiceNode({ options: ['甲', '乙', '丙', '丁'].map((label, i) => ({ label, adult_scene: LIE, success: i === 0 ? { complete: 'good' } : {} })) })
    expect(load(four)).toEqual([])
  })

  it('任務點自己帶了、選項都不帶：照收（選了哪一個都開任務點的那一場）', () => {
    const opts = [{ label: '好', success: { complete: 'good' } }, { label: '不好', success: {} }]
    expect(load(choiceNode({ adult_scene: NODE_SCENE, options: opts }))).toEqual([])
  })

  it('任務點帶了、選項又帶：擋，每個又帶的選項一條，訊息掛在那個選項的 adult_scene 上', () => {
    const p = load(choiceNode({ adult_scene: NODE_SCENE }))
    expect(p).toEqual([`nodes[0].options[0].adult_scene：${SCENE_TWICE}`, `nodes[0].options[1].adult_scene：${SCENE_TWICE}`])
    expect(SCENE_TWICE).toBe('任務點已經帶了成人場景，選項不能再帶（一條路徑上最多一個成人場景）')
    // 整包載入時這一條線整筆不收（內建的包整批擋）
    expect(() => rig([line(choiceNode({ adult_scene: NODE_SCENE }))])).toThrow(/任務點已經帶了成人場景/)
  })

  it('舊的訊息「任務點與選項合計」不再出現', () => {
    expect(load(choiceNode()).join()).not.toMatch(/合計/)
    expect(load(choiceNode({ adult_scene: NODE_SCENE })).join()).not.toMatch(/合計/)
  })
})

// ===================================================================================================================
describe('不變式 2667：執行時只開選中的那個選項的場景（DATA 14.4；run.ts settleNode）', () => {
  it('選「膝上」：只開膝上那一場（setup 是那個選項的 adult_scene 原樣），躺平的不開；報告標成人', () => {
    const g = rig([line(choiceNode())])
    begin(g)
    const { launched, reports } = pick(g, '膝上')
    expect(launched).toEqual([LAP])
    expect(scenes(g)).toEqual([LAP])
    expect(reports.some((r) => r.adult === true)).toBe(true)
  })

  it('選「躺平」：只開躺平那一場', () => {
    const g = rig([line(choiceNode())])
    begin(g)
    expect(pick(g, '躺平').launched).toEqual([LIE])
    expect(scenes(g)).toEqual([LIE])
  })

  it('選不帶場景的「改天」：一場都不開（別的選項的場景不看），結果照給', () => {
    const g = rig([line(choiceNode())])
    begin(g)
    const { launched, reports } = pick(g, '改天')
    expect(launched).toEqual([])
    expect(scenes(g)).toEqual([])
    expect(reports.some((r) => r.adult === true)).toBe(false)
    expect(g.state.flags['story:fx_later']).toBe(true)
  })

  it('任務點自己帶、選項不帶：選哪一個都開任務點的那一場，只開一次', () => {
    const opts = [{ label: '好', success: { complete: 'good' } }, { label: '不好', success: { complete: 'good' } }]
    for (const label of ['好', '不好']) {
      const g = rig([line(choiceNode({ adult_scene: NODE_SCENE, options: opts }))])
      begin(g)
      expect(pick(g, label).launched).toEqual([NODE_SCENE])
      expect(scenes(g)).toEqual([NODE_SCENE])
    }
  })

  it('沒有人登記 scene：選了帶場景的選項也不開，結果照給', () => {
    const g = rig([line(choiceNode())], false)
    begin(g)
    expect(pick(g, '躺平').launched).toEqual([])
    expect(g.state.flags['story:fx_lie']).toBe(true)
  })
})
