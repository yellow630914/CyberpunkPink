// 驗收測試：dev/work/M7-chains-ui.md（cpp-ui）。AI 工坊任務鏈分頁的「用在哪」與輸入；戰鬥紀錄每一回合的一小段。
// 引擎用真的；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { END_TURN, FakeProvider } from '@engine/src'
import type { BattleSetup } from '@engine/src'
import { enemyUnit, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { useBattle } from '../../src/lib/useBattle'
import ChainsPage from '../../src/components/workshop/ChainsPage.vue'
import CombatScreen from '../../src/screens/CombatScreen.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/combat', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: object, path = '/'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const strip = (s: string) => clean(s).replace(/<[^>]+>/g, '')

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

describe('任務鏈分頁：用在哪', () => {
  function setup() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testProvider: new FakeProvider() })
    expect(e.createCharacter(DRAFT)).toEqual([])
    return { e, pinia, ws: useWorkshop() }
  }

  it('自由行動與 narrated 收「其餘的」；有登記路由的列出報告 action；兩個都空的寫現在沒有功能用它', async () => {
    const { e, pinia, ws } = setup()
    const chains = e.prompts.chains().map((t) => t.chain)
    expect(e.prompts.chainUses('free_action').any).toBe(true)
    ws.chainId = 'free_action'
    let h = strip(await render(pinia, ChainsPage))
    expect(h).toContain('沒有寫鏈的行動')
    expect(h).toContain('沒有指定的都走這一條')
    ws.chainId = 'narrated'
    h = strip(await render(pinia, ChainsPage))
    expect(h).toContain('沒有登記路由的報告')
    // 路由接上之後，move 有報告 action，原樣顯示（含前綴的寫法）
    expect(chains).toContain('move')
    const move = e.prompts.chainUses('move')
    expect(move.any).toBe(false)
    expect(move.actions.length).toBeGreaterThan(0)
    ws.chainId = 'move'
    const raw = clean(await render(pinia, ChainsPage))
    expect(raw).toContain('data-uses-actions')
    for (const a of move.actions) expect(strip(raw)).toContain(a)
    // 沒有功能用它的鏈（外殼自己叫的）
    const idle = chains.find((c) => { const u = e.prompts.chainUses(c); return !u.any && u.actions.length === 0 && u.kinds.length === 0 })
    if (idle) {
      ws.chainId = idle
      expect(strip(await render(pinia, ChainsPage))).toContain('現在沒有功能用它')
    }
  })

  it('每一條鏈的輸入：draft 功能算好的結果、action 玩家的行動、沒有的引擎自己叫的；行動種類顯示名字', async () => {
    const { e, pinia, ws } = setup()
    for (const t of e.prompts.chains()) {
      const u = e.prompts.chainUses(t.chain)
      ws.chainId = t.chain
      const h = strip(await render(pinia, ChainsPage))
      expect(h, t.chain).toContain({ draft: '功能算好的結果', action: '玩家的行動', null: '引擎自己叫的' }[String(u.takes) as 'draft' | 'action' | 'null'])
      for (const k of u.kinds) expect(h, `${t.chain}/${k.id}`).toContain(k.name)
    }
    expect(e.prompts.chainUses('narrated').takes).toBeNull()
  })
})

describe('戰鬥紀錄：每一回合的一小段', () => {
  const setup = (): BattleSetup => ({
    mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
    allies: [partyUnit(0, 1)].map((u) => ({ from: 'unit', unit: u })), foes: [enemyUnit(1, {})].map((u) => ({ from: 'unit', unit: u })),
    origin: { escapable: false, place: '測試用的停機坪' },
  }) as unknown as BattleSetup

  function start() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7 })
    expect(e.createCharacter(DRAFT)).toEqual([])
    return { e, pinia }
  }
  async function probe(pinia: Pinia): Promise<ReturnType<typeof useBattle>> {
    let bt!: ReturnType<typeof useBattle>
    await render(pinia, defineComponent({ setup() { bt = useBattle({ from: () => '/', fast: () => true, enc: () => undefined, fallback: false }); return () => h('div') } }), '/combat')
    return bt
  }
  function toRoundTwo(e: Eng, bt: ReturnType<typeof useBattle>): string {
    e.startBattle(setup())
    for (let i = 0; i < 200 && e.battle && e.battle.round < 2 && !e.battle.result; i++) {
      const w = e.battleOptions()?.waiting
      const r = w === 'ai' ? e.battleNext() : e.battleAct({ action: END_TURN })
      expect(r.status).toBe('applied')
      void bt
    }
    expect(e.battle!.round).toBeGreaterThanOrEqual(2)
    return e.battle!.steps.at(-1)!
  }

  it('設定選每回合一小段、報告有字：顯示在回合的分隔之前；沒有字或設定關著都不顯示佔位字', async () => {
    const { e, pinia } = start()
    const bt = await probe(pinia)
    // 用元件的 useBattle 走每一步，紀錄才會有那一行
    e.startBattle(setup())
    for (let i = 0; i < 200 && e.battle && e.battle.round < 2 && !e.battle.result; i++) {
      const r = e.battleOptions()?.waiting === 'ai' ? e.battleNext() : e.battleAct({ action: END_TURN })
      expect(r.status).toBe('applied')
      bt.lines.value.push(...(r.reports ?? []).flatMap((rep) => rep.timeline.filter((b) => b.tag === 'round').map(() => ({ t: '', c: 'prose', prose: rep.id }))))
    }
    const prose = bt.lines.value.filter((l) => l.prose)
    expect(prose.length).toBeGreaterThan(0)
    const id = prose.at(-1)!.prose!
    const rep = e.state.reports.find((x) => x.id === id)!
    st().s.combatProse = '每回合一小段'
    expect(bt.proseOf(id)).toBeNull() // 還沒回來
    rep.narration = { ...(rep.narration ?? {}), text: '雨打在鐵皮上，第二回合開始。' }
    expect(bt.proseOf(id)).toBe('雨打在鐵皮上，第二回合開始。')
    const html = clean(await render(pinia, CombatScreen, '/combat'))
    expect(html).not.toContain('載入')
    st().s.combatProse = '結束時整場寫一次'
    expect(bt.proseOf(id)).toBeNull()
  })

  it('戰鬥結束之後不再顯示（每一步收成一份）', async () => {
    const { e, pinia } = start()
    const bt = await probe(pinia)
    const id = toRoundTwo(e, bt)
    st().s.combatProse = '每回合一小段'
    const rep = e.state.reports.find((x) => x.id === id)!
    rep.narration = { text: '一小段' }
    expect(bt.proseOf(id)).toBe('一小段')
    ;(e as unknown as { state: { battle: unknown } }).state.battle = null
    expect(bt.proseOf(id)).toBeNull()
  })
})
const st = (): ReturnType<typeof useSettings> => useSettings()
