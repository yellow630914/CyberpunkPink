// 驗收測試：dev/work/M7-chains-ui.md（cpp-ui）。AI 工坊任務鏈分頁的「用在哪」與輸入；戰鬥紀錄每一回合的一小段。
// 引擎用真的；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider } from '@engine/src'
import type { BattleSetup, Report } from '@engine/src'
import { enemyUnit, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { useBattle } from '../../src/lib/useBattle'
import ChainsPage from '../../src/components/workshop/ChainsPage.vue'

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
    expect(e.prompts.chainUses('battle_end').takes).toBeNull()
    expect(e.prompts.chainUses('narrated').takes).toBe('draft')
  })
})

describe('戰鬥紀錄：每一回合的一小段', () => {
  const setup = (): BattleSetup => ({
    mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
    allies: [partyUnit(0, 1)].map((u) => ({ from: 'unit', unit: u })), foes: [enemyUnit('minion', 1)].map((u) => ({ from: 'unit', unit: u })),
    origin: { escapable: false, place: '測試用的停機坪' },
  }) as unknown as BattleSetup

  function start() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testProvider: new FakeProvider() })
    expect(e.createCharacter(DRAFT)).toEqual([])
    return { e, pinia }
  }
  async function probe(pinia: Pinia): Promise<ReturnType<typeof useBattle>> {
    let bt!: ReturnType<typeof useBattle>
    await render(pinia, defineComponent({ setup() { bt = useBattle({ from: () => '/', fast: () => true, enc: () => undefined, fallback: false }); return () => h('div') } }), '/combat')
    return bt
  }
  /** 打到第 2 回合開始（還在戰鬥中，程式代打）；字寫完之後回傳開始新回合的那份報告 */
  async function toRoundTwo(e: Eng): Promise<Report> {
    e.startBattle(setup())
    for (let i = 0; i < 200 && e.battle && e.battle.round < 2 && !e.battle.result; i++) expect(e.battleNext({ anyone: true }).status).toBe('applied')
    expect(e.battle!.round).toBeGreaterThanOrEqual(2)
    await e.ai.idle()
    return [...e.battle!.steps].reverse().map((id) => e.state.reports.find((r) => r.id === id)!).find((r) => r.timeline.some((b) => b.tag === 'round'))!
  }

  it('設定選每回合一小段、引擎寫回字：顯示在回合的分隔之前；設定關著或沒有字都不顯示', async () => {
    const { e, pinia } = start()
    st().s.combatProse = '結束時整場寫一次'
    e.setAi({ useAi: true, combatProse: '結束時整場寫一次' })
    const off = await toRoundTwo(e)
    expect(off.narration?.text).toBeUndefined() // 設定關著，引擎不寫
    let bt = await probe(pinia)
    bt.restoreLines()
    expect(bt.proseOf(off.id)).toBeNull()

    // 另開一局，設定打開
    const g = start()
    st().s.combatProse = '每回合一小段'
    g.e.setAi({ useAi: true, combatProse: '每回合一小段' })
    const rep = await toRoundTwo(g.e)
    const text = rep.narration?.text
    expect(typeof text).toBe('string')
    bt = await probe(g.pinia)
    bt.restoreLines()
    const at = bt.lines.value.findIndex((l) => l.prose === rep.id)
    expect(at).toBeGreaterThan(0)
    expect(bt.lines.value[at + 1]!.t).toContain('回合')
    expect(bt.proseOf(rep.id)).toBe(text)
    // 畫面：這一行有字才畫一段（伺服器端渲染不跑 onMounted，紀錄由上面的 restoreLines 重建，所以檢查元件的樣板）
    const tpl = (import.meta.glob('../../src/components/combat/BattleBoard.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)['../../src/components/combat/BattleBoard.vue']!
    expect(tpl).toMatch(/v-if="proseOf\(l\.prose\)"[^>]*data-round-prose|data-round-prose[^>]*>/)
    expect(tpl).not.toContain('載入中')
    // 設定改回關著：不顯示
    st().s.combatProse = '結束時整場寫一次'
    expect(bt.proseOf(rep.id)).toBeNull()
  })

  it('戰鬥結束之後不再顯示（每一步收成一份，報告沒了）', async () => {
    const { e, pinia } = start()
    st().s.combatProse = '每回合一小段'
    e.setAi({ useAi: true, combatProse: '每回合一小段' })
    const rep = await toRoundTwo(e)
    const bt = await probe(pinia)
    expect(bt.proseOf(rep.id)).toBe(rep.narration!.text)
    for (let i = 0; i < 400 && e.battle && !e.battle.result; i++) e.battleNext({ anyone: true })
    expect(e.battle!.result).toBeTruthy()
    await e.finishBattle()
    expect(e.inBattle).toBe(false)
    expect(bt.proseOf(rep.id)).toBeNull()
  })
})
const st = (): ReturnType<typeof useSettings> => useSettings()
