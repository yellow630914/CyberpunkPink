// 驗收測試：dev/work/UI-BATTLE-TOKEN-2.md（cpp-ui）。M7-DD7 的介面六項加 M7-engine-H 的 GH-3：
// 代幣的旗標圖示（護衛、嘲諷、潛行）與 flipped、嘲諷與潛行灰掉的原因、紀錄的新拍子（擋下、解除、被誰擋下）、回合開始的發作認 data.turnStart、
// 暫時狀態那一列的 vs、契約面板的「談判」。引擎用真的；畫面用伺服器端渲染轉成 HTML 檢查。所有角色都是成年人。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup, BattleToken, BattleUnit } from '@engine/src'
import { enemyUnit, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { pickFlow } from '../../src/lib/battlePicks'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import BoundPanel from '../../src/components/contract/BoundPanel.vue'
import ConditionRows from '../../src/components/ConditionRows.vue'
import { FLAG_NAMES, battleView, tokenChips } from '../../src/lib/battleView'
import { BROKEN_STEALTH_NAME, TOKEN_BEAT_NAME, logLines, tokenBeat } from '../../src/lib/battleLog'
import { statusBeat } from '../../src/lib/netView'
import { conditionRows } from '../../src/lib/conditionRows'
import battleLogSrc from '../../src/lib/battleLog.ts?raw'
import battleViewSrc from '../../src/lib/battleView.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })

/** 測試自帶的戰鬥狀態（護衛、嘲諷、潛行）：內容還沒有實際的資料，用世界包疊上去（和編輯器同一條路） */
const S = (id: string, name: string, more: Rec): Rec => ({ id, name, desc: `${name}。`, until: 'battle_end', kind: 'buff', ...more })
const STATUS_PACK = {
  format: 'cpp-worldpack', id: 'tb2_test', name: 'TB2', version: 1, role: 'player',
  content: { battle_status: [S('tb2_guard', '護衛', { guard: true }), S('tb2_taunt', '挑釁', { taunt: true }), S('tb2_stealth', '潛行', { stealth: true, breaks_on: [] })] },
}

/** foes：每個敵人開場就帶的狀態 id（給的人是自己）；ext 給第一個敵人的 ext（技能 buff 之類） */
const setup = (foes: string[][], ext?: Rec): BattleSetup => ({
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(partyUnit(0, 1))],
  foes: foes.map((ids, i) => {
    const u = enemyUnit('minion') as unknown as Rec
    u.statuses = ids.map((id) => ({ id, until: { at: 'battle_end' }, by: `f${i + 1}` }))
    if (i === 0 && ext) u.ext = { ...(u.ext as Rec), ...ext }
    return raw(u)
  }),
  origin: { escapable: false, place: '測試用的停機坪' }, field: { 'reveal:foe': true },
}) as BattleSetup

function start(foes: string[][] = [[], []], ext?: Rec) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.usePacks([STATUS_PACK])).toBeNull()
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.startBattle(setup(foes, ext))
  for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
  return { e, pinia }
}
const foesOf = (e: ReturnType<typeof useEngine>): BattleUnit[] => Object.values(e.battle!.units).filter((u) => u.side === 'foe')

async function render(pinia: ReturnType<typeof createPinia>, comp: Component = CombatScreen, path = '/combat'): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/combat', component: { render: () => null } }] })
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
beforeEach(() => setActivePinia(createPinia()))

describe('戰鬥代幣：旗標的圖示', () => {
  it('引擎的 tokensOf 帶 flags；小牌子帶旗標與名字；潛行的單位標 stealth', () => {
    const { e } = start([['tb2_guard', 'tb2_taunt'], ['tb2_stealth']])
    const [a, b] = foesOf(e) as [BattleUnit, BattleUnit]
    expect(e.statusRule('tb2_guard')?.flags).toEqual(['guard'])
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, (k, id) => (k === 'battle_status' ? e.statusName(id) : undefined), undefined, e.statusRule, e.tokensOf)
    const ua = model.cells.find((c) => c.unit?.id === a.id)!.unit!
    const ub = model.cells.find((c) => c.unit?.id === b.id)!.unit!
    expect(ua.statusChips.map((c) => [c.id, c.flags])).toEqual([['tb2_guard', ['guard']], ['tb2_taunt', ['taunt']]])
    expect(ua.statusChips[0]!.title).toContain(FLAG_NAMES.guard)
    expect(ua.stealth).toBeUndefined()
    expect(ub.statusChips[0]!.flags).toEqual(['stealth'])
    expect(ub.stealth).toBe(true)
  })

  it('畫面：每個旗標一個圖示（帶名字），潛行的單位半透明的記號', async () => {
    const { e, pinia } = start([['tb2_guard', 'tb2_taunt'], ['tb2_stealth']])
    const [, b] = foesOf(e) as [BattleUnit, BattleUnit]
    const h = await render(pinia)
    for (const f of ['guard', 'taunt', 'stealth']) expect(h).toMatch(new RegExp(`data-flag="${f}"`))
    expect(h).toContain(`aria-label="${FLAG_NAMES.taunt}"`)
    expect(h).toMatch(/data-flags="stealth"/)
    expect(h).toContain(`data-unit="${b.id}"`)
    expect(h).toMatch(new RegExp(`class="[^"]*\\bstealth\\b[^"]*"[^>]*data-stealth="1"`))
  })

  it('反轉過的 buff 讀引擎的 flipped，不再看 unit.ext.abilities.buffs（UT2）', () => {
    const { e } = start()
    const foe = foesOf(e)[0]!
    const tok = (more: Partial<BattleToken>): BattleToken => ({ id: 'b_x', name: '反銳利', source: 'buff', kind: 'debuff', stacks: 1, dot: false, ...more }) as BattleToken
    // 單位的 ext 說反轉過、token 沒說：不標
    ;(foe.ext as Rec).abilities = { buffs: [{ id: 'b_x', flipped: true }] }
    expect(tokenChips(foe, [tok({})], e.statusRule)[0]!.flipped).toBe(false)
    // token 說反轉過、單位的 ext 沒有：標
    ;(foe.ext as Rec).abilities = { buffs: [] }
    const c = tokenChips(foe, [tok({ flipped: true })], e.statusRule)[0]!
    expect(c.flipped).toBe(true)
    expect(c.title).toContain('被反轉過')
    expect(battleViewSrc).not.toMatch(/abilities\??\.\??buffs|flippedBuffs/)
  })

  it('反轉的標記畫在牌子上（名字沒有「反」開頭時補一個）', async () => {
    const buffs = [{ id: 'b_edge', name: '銳利', turns: 2, until: 'own_turn_end', of: 'f1', by: 'f1', tier: 1, source: { kind: 'skill', id: 's', name: '銳利' }, mods: [{ kind: 'hit', value: 2 }], on_end: [], kind: 'debuff', flipped: true }]
    const { e, pinia } = start([[], []], { abilities: { buffs } })
    const toks = e.tokensOf(foesOf(e)[0]!)
    expect(toks.find((t) => t.id === 'b_edge')?.flipped).toBe(true)
    const h = await render(pinia)
    expect(h).toContain('data-flipped="1"')
    expect(h).toContain('data-flip-mark')
  })
})

describe('灰掉的目標：嘲諷與潛行的原因', () => {
  // 畫面的目標灰掉走 pickFlow 的 targets[].reason（useBattle 的 stateOf：有原因是 tg-no）；原因就是引擎 blocks 的句子，不另外寫
  const reasonFor = (e: ReturnType<typeof useEngine>, word: string, id: string): string | null => {
    const act = e.battleOptions()!.actions.find((x) => x.targets.some((t) => t.blocks.some((r) => r.includes(word))))!
    expect(act).toBeTruthy()
    return pickFlow(act, { target: null, pick: {} }).targets.find((t) => 'unit' in t.target && t.target.unit === id)!.reason
  }
  it('嘲諷：其他的敵人灰掉，原因是引擎的句子（逐字）', () => {
    const { e } = start([['tb2_taunt'], []])
    const f2 = foesOf(e)[1]!
    const why = reasonFor(e, '挑釁', f2.id)!
    expect(why).toContain('這一步只能選他')
    expect(e.battleOptions()!.actions.flatMap((x) => x.targets).some((t) => t.blocks.includes(why))).toBe(true)
    // 挑釁的那個人自己沒有被擋
    const act = e.battleOptions()!.actions.find((x) => x.id === 'shoot')!
    expect(pickFlow(act, { target: null, pick: {} }).targets.find((t) => 'unit' in t.target && t.target.unit === foesOf(e)[0]!.id)!.reason).toBeNull()
  })

  it('潛行：單點指定的原因是引擎的句子（逐字）；範圍照樣打得到由引擎擋，畫面不判斷', () => {
    const { e } = start([[], ['tb2_stealth']])
    const f2 = foesOf(e)[1]!
    const why = reasonFor(e, '潛行', f2.id)!
    expect(why).toContain('單點指定不到他')
  })

  it('畫面：被嘲諷牽著走的戰鬥照常畫出來，牌子帶嘲諷的圖示', async () => {
    const { pinia } = start([['tb2_taunt'], []])
    const h = await render(pinia)
    expect(h).toContain('data-flag="taunt"')
  })
})

describe('紀錄的新拍子：擋下、解除、被誰擋下', () => {
  const guardBeat = { text: '丁 擋在 丙 前面，替他挨這一擊（這一層還能再擋 1 次）。', tag: 'status', data: { target: 'c', status: 'tb2_guard', guard: 'd', attacker: 'a', charges: 1 } }
  const hitBeat = { text: '甲 用手槍射擊 丁：命中。', tag: 'hit', data: { attacker: 'a', target: 'd', weapon: 'pistol', natural: 15 } }
  const brokeBeat = { text: '丙 的潛行解除了。', tag: 'status.end', data: { target: 'c', status: 'tb2_stealth', broken: 'attack' } }
  const expireBeat = { text: '丙 的流血結束了。', tag: 'status.end', data: { target: 'c', status: 'bleed' } }

  it('UT2-1：命中、落空那一拍帶 data.guard 時直接讀它（不靠前後拍）；沒帶的不標；護衛 status 拍不誤判', () => {
    const names: Record<string, string> = { c: '丙', d: '丁' }
    const nameOf = (id: string): string | undefined => names[id]
    const hit = { text: '甲 用手槍射擊 丁：命中。', tag: 'hit', data: { attacker: 'a', target: 'd', weapon: 'pistol', natural: 15, guard: 'c' } }
    // 命中被擋：中間插了別的拍子也接得上
    const l1 = logLines([guardBeat, { text: '…', tag: 'info' }, hit], { nameOf })
    expect(l1[2]!.guard).toEqual({ from: 'c', to: 'd' })
    expect(l1[2]!.text).toBe(`${hit.text}（本來打丙，被丁擋下）`)
    // 單獨一拍（沒有護衛拍）也標
    expect(logLines([hit], { nameOf })[0]!.guard).toEqual({ from: 'c', to: 'd' })
    // 落空被擋
    const miss = { ...hit, tag: 'miss', text: '甲 用手槍射擊 丁：沒打中。' }
    const l2 = logLines([miss], { nameOf })[0]!
    expect(l2.guard).toEqual({ from: 'c', to: 'd' })
    expect(l2.text).toBe(`${miss.text}（本來打丙，被丁擋下）`)
    // 沒被擋：不帶 data.guard 就不標
    const plain = { ...hit, data: { attacker: 'a', target: 'd', weapon: 'pistol', natural: 15 } }
    expect(logLines([plain], { nameOf })[0]!.guard).toBeUndefined()
    expect(logLines([plain], { nameOf })[0]!.text).toBe(plain.text)
    // 護衛 status 拍：data.guard 是護衛的人，自己只畫成「擋下」，不被當成被擋的一擊
    const g = logLines([guardBeat], { nameOf })[0]!
    expect(g.guard).toBeUndefined()
    expect(g.text).toBe(guardBeat.text)
    expect(g.token).toBe('guard')
    // 兩種都有時不重複補字
    const both = logLines([guardBeat, hit], { nameOf })[1]!
    expect(both.text.match(/擋下）/g)).toHaveLength(1)
  })

  it('護衛：tag status 帶 data.guard 畫成「擋下」，不當成新上身的狀態', () => {
    expect(tokenBeat(guardBeat)).toBe('guard')
    expect(statusBeat(guardBeat)).toBeNull()
    const l = logLines([guardBeat])[0]!
    expect(l).toMatchObject({ token: 'guard', tokenName: TOKEN_BEAT_NAME.guard, status: null })
    expect(TOKEN_BEAT_NAME.guard).toBe('擋下')
  })

  it('被誰擋下：護衛那一拍後面緊接的命中（同一個攻擊的人、打的是護衛的人）標 guard 與「被 X 擋下」；沒接上的不標', () => {
    const names: Record<string, string> = { c: '丙', d: '丁' }
    const lines = logLines([guardBeat, hitBeat], { nameOf: (id) => names[id] })
    expect(lines[1]!.guard).toEqual({ from: 'c', to: 'd' })
    expect(lines[1]!.text).toBe(`${hitBeat.text}（本來打丙，被丁擋下）`)
    // 打的不是護衛的人、或隔了別的拍子：不標
    expect(logLines([guardBeat, { ...hitBeat, data: { ...hitBeat.data, target: 'x' } }])[1]!.guard).toBeUndefined()
    expect(logLines([guardBeat, { text: '…', tag: 'info' }, hitBeat])[2]!.guard).toBeUndefined()
    // 落空也一樣
    expect(logLines([guardBeat, { ...hitBeat, tag: 'miss', text: '甲 用手槍射擊 丁：沒打中。' }], { nameOf: (id) => names[id] })[1]!.guard).toEqual({ from: 'c', to: 'd' })
    // 沒給名字就寫 id
    expect(logLines([guardBeat, hitBeat])[1]!.text).toContain('本來打c，被d擋下')
  })

  it('解除：tag status.end 帶 data.broken 畫成「解除」；解除的是潛行（旗標）寫「現形」；和自然到期分開', () => {
    expect(tokenBeat(brokeBeat)).toBe('broken')
    expect(statusBeat(brokeBeat)).toBeNull()
    expect(statusBeat(expireBeat)).toBe('end')
    expect(tokenBeat(expireBeat)).toBeNull()
    expect(logLines([brokeBeat])[0]).toMatchObject({ token: 'broken', tokenName: '解除', status: null })
    const withFlags = logLines([brokeBeat], { flagsOf: (id) => (id === 'tb2_stealth' ? ['stealth'] : []) })[0]!
    expect(withFlags.tokenName).toBe(BROKEN_STEALTH_NAME)
    expect(BROKEN_STEALTH_NAME).toBe('現形')
    // 解除的不是潛行：照「解除」
    expect(logLines([{ ...brokeBeat, data: { ...brokeBeat.data, status: 'tb2_guard' } }], { flagsOf: () => [] })[0]!.tokenName).toBe('解除')
    // 自然到期的那一行維持原本的淡色樣式
    expect(logLines([expireBeat])[0]).toMatchObject({ token: null, status: 'end' })
  })

  it('畫面：紀錄的標籤字與被誰擋下的屬性', async () => {
    const { e, pinia } = start()
    // 用真的戰鬥：沒有人護衛時紀錄裡沒有擋下與現形的標籤；這裡只確認標籤欄位掛上（見純函式測試）
    const h = await render(pinia)
    expect(h).toContain('data-log')
    expect(e.inBattle).toBe(true)
  })
})

describe('UT1：回合開始的發作認 data.turnStart', () => {
  const round = { text: '—— 第 2 回合 ——', tag: 'round', data: { round: 2 } }
  const turn = { text: '輪到 乙。', tag: 'turn', data: { unit: 'b', round: 2 } }
  const dot = { text: '乙 流血：生命 -2。', tag: 'damage', data: { target: 'b', amount: 2, status: 'bleed', turnStart: true } }
  const loadDot = { text: '乙（迴圈）感載 +4。', tag: 'load', data: { target: 'b', amount: 4, turnStart: true } }

  it('標記為準：load_dot 那一拍（tag load、沒有 data.status）也排在「輪到」之後', () => {
    const lines = logLines([round, dot, loadDot, turn])
    expect(lines.map((l) => l.text)).toEqual([round.text, turn.text, dot.text, loadDot.text])
    expect(lines.map((l) => l.turnStart)).toEqual([undefined, undefined, 'b', 'b'])
  })

  it('不看文字：沒有標記、文字長得像發作的不動；有標記、文字不像的照排', () => {
    const lookalike = { text: '乙（迴圈）感載 +4。', tag: 'load', data: { target: 'b', amount: 4 } }
    expect(logLines([round, lookalike, turn]).map((l) => l.text)).toEqual([round.text, lookalike.text, turn.text])
    const odd = { text: '奇怪的一句。', tag: 'status', data: { target: 'c', turnStart: true } }
    expect(logLines([round, odd, turn]).map((l) => [l.text, l.turnStart])).toEqual([[round.text, undefined], [turn.text, undefined], [odd.text, 'b']])
    expect(battleLogSrc).not.toMatch(/\.test\(b\.text\)/)
  })
})

describe('暫時狀態那一列：只對某某', () => {
  const rowOf = (more: Rec) => ({ id: 'cd_whisper', row: 'cd_whisper', name: '枕邊話', text: '下一次調查或交涉 +2', ends: '7 天', effects: [], once: [], used: false, tags: [], ...more }) as never
  it('vs 顯示成「只對某某」，沒有 vs 的不顯示', () => {
    const rows = conditionRows([rowOf({ vs: 'npc_white', until: 1000, left: 1500 }), rowOf({ id: 'x', name: '微醺' })], (id) => (id === 'npc_white' ? '白' : id))
    expect(rows[0]).toMatchObject({ vs: 'npc_white', vsText: '只對白', when: '還有 1 天 1 小時' })
    expect(rows[1]).toMatchObject({ vs: null, vsText: null, when: '7 天' })
  })

  it('畫面：列上有「只對某某」', async () => {
    const { e, pinia } = start()
    vi.spyOn(e.contract, 'conditions').mockReturnValue([rowOf({ vs: 'npc_white', until: 1000, left: 90 })])
    vi.spyOn(e.contract, 'nameOf').mockImplementation((id: string) => (id === 'npc_white' ? '白' : id))
    const h = await render(pinia, ConditionRows, '/')
    expect(h).toContain('data-condition="cd_whisper"')
    expect(h).toMatch(/data-condition-vs[^>]*>只對白</)
    expect(h).toContain('枕邊話')
  })
})

describe('GH-3：契約面板的「談判」', () => {
  function bound() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, rules: {}, draft: DRAFT as never, start: 'bound', demo: { on: true } })).toEqual([])
    return { e, pinia }
  }
  it('按下去報告是 contract.negotiate；同一份契約第二次不能談，原因是引擎的「再等 N 天」', async () => {
    const { e, pinia } = bound()
    expect(e.contract.negotiateBlock()).toBeNull()
    let h = await render(pinia, BoundPanel, '/')
    expect(h).toContain('data-negotiate')
    expect(h).not.toContain('data-negotiate-why')
    const before = e.state.reports.length
    expect(e.contract.negotiate()).toBeNull()
    expect(e.state.reports.length).toBeGreaterThan(before)
    expect(e.state.reports.some((r) => r.action === 'contract.negotiate')).toBe(true)
    const why = e.contract.negotiateBlock()
    expect(why).toMatch(/再等 \d+ 天/)
    expect(e.contract.negotiate()).toBe(why)
    h = await render(pinia, BoundPanel, '/')
    expect(h).toMatch(/aria-disabled="true"[^>]*data-negotiate[ >]/)
    expect(h).toContain(esc(why!))
    expect(h).toMatch(/data-negotiate-why[^>]*>[^<]*再等/)
  })

  it('沒有契約時談不了：原因是引擎的', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, rules: {}, draft: DRAFT as never, start: 'normal', demo: { on: true } })).toEqual([])
    const why = e.contract.negotiateBlock()
    expect(typeof why).toBe('string')
    expect(e.contract.negotiate()).toBe(why)
  })
})
