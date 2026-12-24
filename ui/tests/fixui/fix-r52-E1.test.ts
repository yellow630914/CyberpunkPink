// 工單 fix-r52 的 E1：設定「遊戲」頁的存檔規則。每一項都送得到引擎的 state.rules；一局進行中畫的、改的是這個存檔；沒有對應規則的設定拿掉。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack, Feature } from '@engine/src'
import { DIFFICULTY_ENEMY_COEF } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { rulesFromUi, uiFromRules, type UiRules } from '../../src/lib/engineView'
import { copyPreset } from '../../src/lib/difficulty'
import { presetOf } from '../../src/lib/bills'
import { settingsOfRun } from '../../src/lib/entry'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import DifficultyDialog from '../../src/dialogs/DifficultyDialog.vue'
import fieldsSrc from '../../src/components/RuleFields.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const PACK: ContentPack = {
  id: 'r52_e1',
  content: {
    enemy: [{ id: 'en_k', name: '打手', desc: '。', faction: 'hizakura', rank: 'elite', grades: [1, 5], kind: 'human', position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 } }],
    encounter: [{ id: 'enc_k', name: '巷口', grade: 2, cover: 'sparse', foes: [{ enemy: 'en_k' }] }],
    defeat_event: [{ id: 'df_k', name: '被放倒', kind: 'generic', factions: [], fails_commission: false, versions: { default: { text: '被放倒了。', stages: [{ options: [{ id: 'o', text: '爬起來。', outcomes: { any: [] } }] }] } } }],
  } as unknown as ContentPack['content'],
}
/** 每週一筆 100 的帳單（接 bills 的掛點） */
const DUE: Feature = { id: 'due_test', install: (k) => { k.hooks.on('bill.collect', 'due_test', () => [{ id: 'due', owner: 'due_test', name: '測試的帳', kind: 'due', amount: 100, order: 5, pay: 'cred' }]) } }
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
function start(rules: Record<string, unknown> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, rules, testContent: [PACK], testFeatures: [DUE] })).toEqual([])
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown>, path = '/'): Promise<string> {
  const page = { template: '<div />' }
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: page }, { path: '/title', component: page }, { path: '/newgame', component: page }] })
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
/** 哪一格難度是選著的 */
const picked = (h: string) => [...h.matchAll(/<button[^>]*data-diff="([^"]+)"[^>]*>/g)].filter((m) => /aria-pressed="true"/.test(m[0])).map((m) => m[1])
async function lose(e: ReturnType<typeof useEngine>) {
  const base = BATTLE_SETUPS.hopeless()
  e.startBattle({ ...base, origin: { ...base.origin, ext: { defeat_event: 'df_k' } } })
  for (let i = 0; i < 500 && e.battleOptions()?.waiting !== 'over'; i++) {
    if (e.battleOptions()?.waiting === 'ai') e.battleNext()
    else e.battleAct({ action: 'surrender' })
  }
}

/** 每一項：設定頁的值 → 引擎的 state.rules */
const ITEMS: Array<[Partial<UiRules>, Record<string, unknown>]> = [
  [{ difficulty: '困難' }, { difficulty: 'hard', dcOffset: 1, prOffset: 1, enemyCoef: DIFFICULTY_ENEMY_COEF.hard }],
  [{ difficulty: '自訂', customDiff: { ...copyPreset('簡單'), dc: -3, pr: 2 } }, { difficulty: 'custom', dcOffset: -3, prOffset: 2, enemyCoef: DIFFICULTY_ENEMY_COEF.easy }],
  [{ xpMult: 1.5 }, { xpMult: 1.5 }],
  [{ billMult: 0 }, { billMult: 0 }],
  [{ defeatView: '可以跳過' }, { defeatView: 'skippable' }],
  [{ defeatView: '不看' }, { defeatView: 'never' }],
  [{ defeatTakeGear: false }, { defeatTakeGear: false }],
  [{ rosterDeath: true }, { rosterDeath: true }],
  [{ fastTravel: false }, { fastTravel: false }],
]

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

describe('每一項都送到引擎的 state.rules', () => {
  it.each(ITEMS)('%o：開新局帶進去；局中改也是同一個值，別的規則不動', (ui, want) => {
    const st = useSettings()
    Object.assign(st.s, structuredClone(ui))
    const { e } = start(rulesFromUi(st.s))
    expect(e.state.rules).toMatchObject(want)

    const live = start().e
    const before = structuredClone(live.state.rules) as unknown as Record<string, unknown>
    expect(live.saveRules.set(ui)).toBeNull()
    expect(live.state.rules).toMatchObject(want)
    const rest = Object.keys(before).filter((k) => !(k in want))
    for (const k of rest) expect((live.state.rules as unknown as Record<string, unknown>)[k], k).toEqual(before[k])
  })

  it('uiFromRules 是反方向：引擎的值換回設定頁的字', () => {
    const { e } = start(rulesFromUi({ difficulty: '傳奇', defeatView: '不看', xpMult: 0.7, billMult: 1.5, defeatTakeGear: false }))
    expect(e.saveRules.view()).toEqual(uiFromRules(e.state.rules))
    expect(e.saveRules.view()).toMatchObject({ difficulty: '傳奇', customDiff: copyPreset('傳奇'), defeatView: '不看', xpMult: 0.7, billMult: 1.5, defeatTakeGear: false, rosterDeath: false, fastTravel: true })
  })

  it('建角的起始數字不在局中改的範圍裡', () => {
    const { e } = start()
    expect(Object.keys(e.saveRules.view()!).filter((k) => /^start|trait/.test(k))).toEqual([])
  })
})

describe('改了之後結果真的不同', () => {
  it('帳單：關閉之後下一次結算應付 0', () => {
    const { e } = start()
    const due = () => { const m = e.bills.preview().money; return m.cred.due + m.cash.due }
    const full = due()
    expect(full).toBeGreaterThanOrEqual(100)
    expect(e.saveRules.set({ billMult: 0.5 })).toBeNull()
    expect(due()).toBe(full / 2)
    expect(e.saveRules.set({ billMult: 0 })).toBeNull()
    expect(due()).toBe(0)
  })

  it('難度：同一個遭遇的敵人，困難的血比普通多', () => {
    const hp = (d: UiRules['difficulty']) => {
      const { e } = start()
      expect(e.saveRules.set({ difficulty: d })).toBeNull()
      expect(e.startEncounter('enc_k').length).toBeGreaterThan(0)
      return Object.values(e.state.battle!.units).find((u) => u.side === 'foe')!.hp!.max
    }
    expect(hp('困難')).toBeGreaterThan(hp('普通'))
  })

  it('戰敗要不要看：不看就直接列結果，一律看會停在要演的那一步', async () => {
    const see = async (v: UiRules['defeatView']) => {
      const { e } = start()
      expect(e.saveRules.set({ defeatView: v })).toBeNull()
      await lose(e)
      await e.finishBattle()
      return e.defeatFlow.view()!
    }
    expect(await see('不看')).toMatchObject({ setting: 'never', skipped: true })
    expect(await see('可以跳過')).toMatchObject({ setting: 'skippable', skipped: false, step: 'ask' })
    expect(await see('一律看')).toMatchObject({ setting: 'always', skipped: false })
  })
})

describe('一局進行中的設定頁', () => {
  it('畫的是這個存檔的規則，不是瀏覽器的預設值；改了不動預設值，下一局照預設值', async () => {
    const { e, pinia } = start(rulesFromUi({ difficulty: '簡單' }))
    const st = useSettings()
    st.s.difficulty = '傳奇'
    expect(picked(await render(pinia, SettingsDialog, { tab: 'game' }))).toEqual(['簡單'])
    expect(e.saveRules.set({ difficulty: '困難', xpMult: 1.3 })).toBeNull()
    expect(picked(await render(pinia, SettingsDialog, { tab: 'game' }))).toEqual(['困難'])
    expect([st.s.difficulty, st.s.xpMult]).toEqual(['傳奇', 1])
  })

  it('標題與建角：後面還留著一局也是改預設值', async () => {
    const { pinia } = start(rulesFromUi({ difficulty: '簡單' }))
    useSettings().s.difficulty = '傳奇'
    for (const p of ['/title', '/newgame']) expect(picked(await render(pinia, SettingsDialog, { tab: 'game' }, p)), p).toEqual(['傳奇'])
    expect([settingsOfRun('/', true), settingsOfRun('/', false), settingsOfRun('/title', true), settingsOfRun('/newgame', true)]).toEqual([true, false, false, false])
  })

  it('沒有局：store 不收，畫面是預設值', () => {
    const e = useEngine()
    expect(e.saveRules.view()).toBeNull()
    expect(e.saveRules.set({ xpMult: 2 })).toBe('還沒有主角。')
  })

  it('戰鬥中、戰敗還在等選擇：灰掉並寫原因，送了也不改；標題那一邊不受影響', async () => {
    const { e, pinia } = start()
    await lose(e)
    for (const why of ['正在戰鬥', '戰敗的三個選擇']) {
      expect(e.saveRules.lock()).toContain(why)
      const h = await render(pinia, SettingsDialog, { tab: 'game' })
      expect(h).toMatch(/<fieldset[^>]*disabled/)
      expect(h.match(/data-rules-lock[^>]*>([^<]*)</)![1]).toContain(why)
      expect(e.saveRules.set({ difficulty: '故事' })).toContain(why)
      expect(e.state.rules.difficulty).toBe('normal')
      expect(await render(pinia, SettingsDialog, { tab: 'game' }, '/title')).not.toMatch(/data-rules-lock/)
      if (why === '正在戰鬥') await e.finishBattle()
    }
  })

  it('日誌不多一行；連著改好幾次只算一步回退，回退回到改之前', () => {
    const { e } = start()
    expect(e.ledger([{ op: 'cred', delta: 1 }])).toBeNull()
    const lines = e.log.length
    const steps = e.undoLabels().length
    for (const n of [1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7]) expect(e.saveRules.set({ xpMult: n })).toBeNull()
    expect(e.log.length).toBe(lines)
    expect(e.undoLabels().length).toBe(steps + 1)
    e.undo()
    expect(e.state.rules.xpMult).toBe(1)
  })

  it('存檔再讀回來：改過的規則還在；讀舊的存檔用它自己的規則', () => {
    const { e } = start()
    const old = e.save()
    expect(e.saveRules.set({ difficulty: '傳奇', billMult: 0.5 })).toBeNull()
    const now = e.save()
    e.load(old)
    expect(e.saveRules.view()).toMatchObject({ difficulty: '普通', billMult: 1 })
    e.load(now)
    expect(e.saveRules.view()).toMatchObject({ difficulty: '傳奇', billMult: 0.5 })
  })

  it('自訂的係數表：局中打開是這個存檔現在的係數', async () => {
    const { pinia } = start(rulesFromUi({ difficulty: '自訂', customDiff: { ...copyPreset('普通'), dc: 4 } }))
    expect(await render(pinia, DifficultyDialog, { run: true })).toMatch(/data-dc[^>]*>\+4</)
    expect(await render(pinia, DifficultyDialog, {})).toMatch(/data-dc[^>]*>\+0</)
  })
})

describe('沒有對應規則的設定拿掉', () => {
  it('畫面沒有報酬倍率與額外飾品格；設定的欄位也沒有', () => {
    expect(fieldsSrc).not.toMatch(/moneyMult|extraAccessory|報酬與戰利品|飾品格/)
    expect(Object.keys(useSettings().defaults).filter((k) => ['moneyMult', 'extraAccessory', 'billRule'].includes(k))).toEqual([])
  })

  it('瀏覽器裡舊的設定讀得進來：舊欄位丟掉，其餘照留', () => {
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => (k === 'cpp-ui-settings-v1' ? JSON.stringify({ moneyMult: 3, extraAccessory: true, billRule: '嚴苛', billMult: 1.5, xpMult: 1.2, difficulty: '殘酷' }) : null),
      setItem: () => {},
    })
    try {
      setActivePinia(createPinia())
      const s = useSettings().s
      expect(s).toMatchObject({ billMult: 1.5, xpMult: 1.2, difficulty: '傳奇' })
      expect(Object.keys(s).filter((k) => ['moneyMult', 'extraAccessory', 'billRule'].includes(k))).toEqual([])
      expect(start(rulesFromUi(s)).e.state.rules).toMatchObject({ billMult: 1.5, xpMult: 1.2, difficulty: 'legend' })
    } finally { vi.unstubAllGlobals() }
  })

  it('帳單檔位由倍率推出來：對不上任何一檔時四個都不亮', () => {
    expect([0, 0.5, 1, 1.5, 0.7].map(presetOf)).toEqual(['關閉', '寬鬆', '標準', '嚴苛', null])
  })
})
