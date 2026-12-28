// v0.1.7 SD-3：進行中的東西存著內容的 id，之後那一筆內容不見了（拿掉、改掉世界包）再讀檔。不變式 4888～4893：
//   1. 事件視窗開著、那件事件（或開到的那一段）不在了：讀檔收掉視窗，紀錄寫是哪一件，之後做得了別的事；事件的內容整筆存在存檔裡的不動。
//   2. 任務點的視窗開著、那條線或那個任務點不在了：讀檔收掉視窗，紀錄寫是哪一件；線的進度留著。
//   3. 等著接受的戰敗、它的事件不在了：接受得了，照常交回發起的人，沒有效果可以結算。
//   4. 在要地、任務區域、網內的群落裡，那一處不在了：讀檔收掉那一趟，人站得到地方；沒有別的地方可以站的回到街上。
//   5. 記著敵對值的勢力不在了：時間照樣過得了，記著的數字留著（包裝回來還在）。
//   6. 成人場景用的體位不在了：讀檔換成這一圈挑得到的，場景照樣走得下去、停得下來；這個人數一個都沒有也停得下來。
//   內容都在的存檔讀進來，一份修復報告都不出。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { Game, gridView, meterOf, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { readVisit } from '../../src/features/colony'
import { acceptDefeat, defeatEntryLaunch, defeatOf, watchDefeat } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, windowOf, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { readRun } from '../../src/features/sites'
import { sceneAct, sceneNext, sceneRawOf, sceneView } from '../../src/features/scene'
import { arrive } from '../../src/features/world'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
type Rec = Record<string, any>
const BASE = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content

const option = (id: string, o: Rec = {}): Rec => ({ id, text: id, outcomes: { any: [] }, ...o })
const node = (id: string, title: string): Rec => ({ id, title, kind: 'choice', options: [{ label: '做', success: { set_flags: [`fx_lost_${id}`] } }, { label: '不做', success: { set_flags: [`fx_lost_no_${id}`], complete: 'done' } }] })
const EVENT: Rec = { id: 'fx_lost_ev', name: '巷口的賣花人', scope: 'street', triggers: ['enter_block'], versions: { default: { text: '有人叫住你。', stages: [{ options: [option('o1')] }, { text: '她遞來一朵花。', options: [option('o1')] }] } } }
const LINE: Rec = { id: 'fx_lost', title: '花的下落', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'auto' }, nodes: [node('a', '第一步'), node('b', '第二步')], endings: [{ id: 'done', title: '完成' }] }

/** full：兩件事件、任務線都在；bare：整筆都拿掉；cut：線還在、任務點 a 改掉了，事件剩一段。 */
let full: Game, bare: Game, cut: Game
function build(extra: Rec): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: BASE }, { id: 'fx', content: extra }] as never, ai: { ai: 0 } } as never)
  g.newGame({ seed: 11 })
  return g
}
beforeAll(() => {
  full = build({ event: [EVENT], quest: [LINE] })
  bare = build({})
  cut = build({ event: [{ ...EVENT, versions: { default: { text: '有人叫住你。', stages: [EVENT.versions.default.stages[0]] } } }], quest: [{ ...LINE, nodes: [node('b', '第二步')] }] })
})

let BASELINE = 0
function fresh(g: Game): void {
  g.newGame({ seed: 11 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '測試', role: 'pc', gender: 'female' } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  g.commit(arrive(g.k, g.state, 'b_rustbelt_factory_town'))
  closeEvents(g)
  // 測試直接寫的主角缺的東西先補好：之後的讀檔報告只剩這個檔要看的
  expect(g.load(g.save('manual'))).toBeNull()
  BASELINE = g.state.reports.length
}
function closeEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.find((x) => !x.locked)!.id))
}
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'test.set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const active = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind)
/** 讀檔之後的紀錄文字（讀檔時接上的那幾份）。 */
const said = (g: Game): string => g.state.reports.slice(BASELINE).filter((r) => r.action === 'save.repair').map((r) => r.outcome.summary).join('')
/** 存檔裡提到這一筆內容的地方全部換成一個內容裡沒有的 id（等於那一筆被拿掉了）。 */
const without = (g: Game, id: string): string => g.save('manual').split(`"${id}"`).join('"fx_gone"')
/** 沒有任何活動擋著、站在一張地圖上、時間過得了。 */
function free(g: Game): void {
  expect(active(g)).toEqual([])
  expect(gridView(g.k, g.state)).not.toBeNull()
  commit(g, [{ op: 'time', minutes: 30 } as Change])
}

describe('不變式 4888：1. 事件視窗', () => {
  const openEvent = (): void => {
    fresh(full)
    full.launch('event', { event: 'fx_lost_ev' }, { by: 'director' })
    expect(eventView(full.k, full.state)?.text).toBe('有人叫住你。')
  }

  it('那件事件整筆不見：收掉、寫是哪一件，之後做得了別的事', () => {
    openEvent()
    expect(bare.load(full.save('manual'))).toBeNull()
    expect(eventView(bare.k, bare.state)).toBeNull()
    expect(said(bare)).toContain('fx_lost_ev')
    free(bare)
    // 冷卻、看過的事件這些導演的紀錄都留著，只少了開著的那一件
    const { open: _open, ...rest } = full.state.ext.director as Rec
    expect(bare.state.ext.director).toMatchObject({ recent: rest.recent, seen: rest.seen })
  })

  it('事件還在、開到的那一段不在了：一樣收掉；還讀得到的（那一段還在、版本退得回 default）照樣開著、不出報告', () => {
    openEvent()
    const before = full.save('manual')
    expect(cut.load(before)).toBeNull()
    expect(eventView(cut.k, cut.state)?.text).toBe('有人叫住你。')
    expect(said(cut)).toBe('')
    const file = JSON.parse(before) as Rec
    file.state.ext.director.open.stage = 1
    expect(full.load(JSON.stringify(file))).toBeNull()
    expect(eventView(full.k, full.state)?.text).toBe('她遞來一朵花。')
    expect(cut.load(JSON.stringify(file))).toBeNull()
    expect(said(cut)).toContain('巷口的賣花人')
    free(cut)
    file.state.ext.director.open = { ...file.state.ext.director.open, stage: 0, version: 'night' }
    expect(cut.load(JSON.stringify(file))).toBeNull()
    expect(eventView(cut.k, cut.state)?.text).toBe('有人叫住你。')
  })

  it('收著等成人場景做完的那一件不見了：場景做完不會卡在下一段', () => {
    openEvent()
    const file = JSON.parse(full.save('manual')) as Rec
    file.state.ext.director.open = { ...file.state.ext.director.open, stage: 1, after_scene: true }
    expect(bare.load(JSON.stringify(file))).toBeNull()
    expect(said(bare)).toContain('fx_lost_ev')
    commit(bare, [{ op: 'director.resume' } as Change])
    free(bare)
  })

  it('內容整筆存在存檔裡的事件（掃橋、戰敗、升階）不動', () => {
    fresh(full)
    full.launch('event', { inline: { ...EVENT, id: 'fx_inline' } }, { by: 'director' })
    expect(bare.load(full.save('manual'))).toBeNull()
    expect(eventView(bare.k, bare.state)?.text).toBe('有人叫住你。')
    expect(said(bare)).toBe('')
  })
})

describe('不變式 4889：2. 任務點的視窗', () => {
  const openNode = (): void => {
    fresh(full)
    const s = readStore(full.state)
    s.active.fx_lost = { since: toMinutes(full.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    commit(full, [storeChange(s) as Change])
    full.launch(QUEST_ACTIVITY, { quest: 'fx_lost', node: 'a' })
    expect(windowView(full.k, full.state)?.node).toBe('a')
  }

  it('線還在、任務點不在了：收掉視窗、寫是哪一點，線照樣進行中', () => {
    openNode()
    expect(cut.load(full.save('manual'))).toBeNull()
    expect(windowOf(cut.state)).toBeNull()
    expect(said(cut)).toContain('花的下落')
    expect(readStore(cut.state).active.fx_lost).toBeDefined()
    free(cut)
  })

  it('整條線不在了：收掉視窗、寫是哪一條，進度搬到旁邊留著', () => {
    openNode()
    expect(bare.load(full.save('manual'))).toBeNull()
    expect(windowOf(bare.state)).toBeNull()
    expect(readStore(bare.state).window).toBeUndefined()
    expect(said(bare)).toContain('fx_lost')
    expect(readStore(bare.state).orphans.some((o) => o.quest === 'fx_lost')).toBe(true)
    free(bare)
  })

  it('在等開出去的活動時任務點不見了：一樣收掉', () => {
    openNode()
    const file = JSON.parse(full.save('manual')) as Rec
    file.state.ext.quest.window = { quest: 'fx_lost', node: 'a', step: 'wait', launched: 'battle' }
    expect(cut.load(JSON.stringify(file))).toBeNull()
    free(cut)
  })

  it('內容都在：視窗照樣開著、不出報告', () => {
    openNode()
    expect(full.load(full.save('manual'))).toBeNull()
    expect(windowView(full.k, full.state)?.node).toBe('a')
    expect(said(full)).toBe('')
  })
})

describe('不變式 4890：3. 等著接受的戰敗', () => {
  it('戰敗事件不在了：接受得了，沒有效果可以結算', () => {
    for (const view of ['never', 'skippable'] as const) {
      fresh(full)
      full.state.rules = { ...full.state.rules, defeatView: view }
      full.commit({ kind: 'system', action: 'test.go', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' }, launch: [defeatEntryLaunch({ reason: 'capture', event: 'df_generic' } as never, { by: 'test' })] })
      const id = defeatOf(full.state)!.event
      expect(full.load(without(full, id))).toBeNull()
      expect(defeatOf(full.state)?.event).toBe('fx_gone')
      if (defeatOf(full.state)!.stage === 'ask' && !defeatOf(full.state)!.skipped) {
        // 選了要看：演不起來，改成直接看結果
        full.commit(watchDefeat(full.k, full.state))
      }
      full.commit(acceptDefeat(full.k, full.state))
      expect(defeatOf(full.state)).toBeNull()
      free(full)
    }
  })
})

describe('不變式 4891：4. 站在一處不見了的地方', () => {
  it('要地不在了：收掉那一趟，人回到街上', () => {
    fresh(full)
    full.launch('site', { site: 'st_mech_layer', entry: 'service' }, { by: 'sites' })
    expect(readRun(full.state)?.id).toBe('st_mech_layer')
    expect(full.load(without(full, 'st_mech_layer'))).toBeNull()
    expect(readRun(full.state)).toBeNull()
    expect(said(full)).toContain('fx_gone')
    free(full)
  })

  it('要地還在、它的地圖不在了：回到入口外面', () => {
    fresh(full)
    full.launch('site', { site: 'st_mech_layer', entry: 'service' }, { by: 'sites' })
    expect(full.load(without(full, 'map_st_mech_layer'))).toBeNull()
    expect(readRun(full.state)).toBeNull()
    expect(full.state.location.block).toBe('b_hive_tower4')
    free(full)
  })

  it('任務區域不在了：一樣', () => {
    fresh(full)
    full.launch('site', { area: 'ar_chute', via: 'street' }, { by: 'sites' })
    expect(readRun(full.state)?.id).toBe('ar_chute')
    expect(full.load(without(full, 'ar_chute'))).toBeNull()
    expect(readRun(full.state)).toBeNull()
    free(full)
  })

  it('群落不在了、或它的地圖不在了：收掉這一次造訪', () => {
    for (const gone of ['ns_wall_ferry', 'map_wall_ferry']) {
      fresh(full)
      full.launch('colony', { from: 'wall' }, { by: 'test' })
      expect(readVisit(full.state)?.site).toBe('ns_wall_ferry')
      expect(full.load(without(full, gone))).toBeNull()
      expect(readVisit(full.state)).toBeNull()
      expect(said(full)).not.toBe('')
      free(full)
    }
  })

  it('內容都在：這一趟照舊、不出報告', () => {
    fresh(full)
    full.launch('site', { site: 'st_mech_layer', entry: 'service' }, { by: 'sites' })
    expect(full.load(full.save('manual'))).toBeNull()
    expect(readRun(full.state)?.id).toBe('st_mech_layer')
    expect(said(full)).toBe('')
  })
})

describe('不變式 4892：5. 勢力不在了', () => {
  it('記著它的敵對值：過好幾週也過得了，數字留著', () => {
    fresh(full)
    commit(full, [{ op: 'meter', kind: 'hostility', key: 'eden', set: 40 }, { op: 'meter', kind: 'hostility', key: 'guard', set: 40 }] as Change[])
    expect(full.load(full.save('manual').split('"guard":').join('"fx_gone":'))).toBeNull()
    commit(full, [{ op: 'time', minutes: 14 * 1440 } as Change])
    expect(meterOf(full.k, full.state, 'hostility', 'eden')).toBeLessThan(40)
    expect((full.state.meters.hostility as Rec).fx_gone).toBe(40)
  })
})

describe('不變式 4893：6. 成人場景的體位', () => {
  const people = ['fx_a', 'fx_b']
  const openScene = (g: Game, n: number): void => {
    fresh(g)
    for (const id of people) g.state.actors[id] = makeActor({ id, name: id, role: 'npc', gender: 'female' } as never)
    expect(g.load(g.save('manual'))).toBeNull()
    BASELINE = g.state.reports.length
    g.launch('scene', { with: people.slice(0, n), nature: 'mutual', mode: 'full' }, { by: 'test' })
    expect(sceneRawOf(g.state)?.seats).toHaveLength(n + 1)
  }
  /** 走完一輪再停下。 */
  const finish = (g: Game): void => {
    g.commit(sceneAct(g.k, g.state, { kind: 'end_turn' }))
    for (let i = 0; i < 20 && sceneRawOf(g.state) && sceneRawOf(g.state)!.turn !== 'pc'; i++) g.commit(sceneNext(g.k, g.state))
    if (sceneRawOf(g.state)) g.commit(sceneAct(g.k, g.state, { kind: 'stop' }))
    expect(sceneRawOf(g.state)).toBeNull()
    closeEvents(g)
    free(g)
  }

  it('體位不在了：換成別的、寫一行紀錄，契合與回合照舊，走得下去也停得下來', () => {
    openScene(full, 1)
    const was = sceneRawOf(full.state)!
    expect(full.load(without(full, was.position))).toBeNull()
    const now = sceneRawOf(full.state)!
    expect(now).toMatchObject({ id: was.id, round: was.round, pairs: was.pairs, links: was.links })
    expect(full.k.content.has('position', now.position)).toBe(true)
    expect(sceneView(full.k, full.state)?.position.id).toBe(now.position)
    expect(said(full)).toContain('體位')
    finish(full)
  })

  it('這個人數一個體位都沒有：不換，照樣畫得出來、做得完', () => {
    openScene(full, 2)
    const file = without(full, sceneRawOf(full.state)!.position)
    const content = full.k.content
    const all = content.list.bind(content) as (kind: string) => Rec[]
    // 其他三個人的體位也當作拿掉了
    const list = vi.spyOn(content, 'list').mockImplementation(((kind: string) => all(kind).filter((e) => !(kind === 'position' && e.people === 3))) as never)
    try {
      expect(full.load(file)).toBeNull()
      expect(sceneRawOf(full.state)?.position).toBe('fx_gone')
      expect(sceneView(full.k, full.state)).not.toBeNull()
      finish(full)
    } finally {
      list.mockRestore()
    }
  })

  it('體位還在：不動、不出報告', () => {
    openScene(full, 1)
    const was = sceneRawOf(full.state)!
    expect(full.load(full.save('manual'))).toBeNull()
    expect(sceneRawOf(full.state)).toEqual(was)
    expect(said(full)).toBe('')
  })
})
