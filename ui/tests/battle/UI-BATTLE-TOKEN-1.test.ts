// 驗收測試：dev/work/UI-BATTLE-TOKEN-1.md（cpp-ui）。M7-DD4 的介面五項：身上的代幣（引擎的 tokensOf）、load_dot 的名字、反轉過的 buff、
// 戰鬥紀錄的四種代幣拍子（偷取、反轉、引爆、打不到）、回合開始的發作排在「輪到」之後；
// 以及 PartView.intimate 由引擎給（原本寫死在 ui/src/lib/scene/sceneView.ts 的 INTIMATE_PARTS）。
// 引擎用真的；畫面用伺服器端渲染轉成 HTML 檢查。所有角色都是成年人。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup, BattleUnit } from '@engine/src'
import { enemyUnit, partyUnit } from '@engine/src/testkit'
import { INTIMATE_PARTS, isIntimatePart } from '@engine/src/features/scene'
import { useEngine } from '../../src/stores/engine'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import { battleView, tokenChips } from '../../src/lib/battleView'
import { TOKEN_BEAT_NAME, logLines, tokenBeat } from '../../src/lib/battleLog'
import { statusBeat } from '../../src/lib/netView'
import { intimateParts, partLabels } from '../../src/lib/scene/sceneView'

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
const setup = (): BattleSetup => ({
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(partyUnit(0, 1))], foes: [raw(enemyUnit('minion'))],
  origin: { escapable: false, place: '測試用的停機坪' }, field: { 'reveal:foe': true },
}) as BattleSetup

function start(more?: Partial<BattleSetup>) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.startBattle({ ...setup(), ...more })
  for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
  return { e, pinia }
}
const foeOf = (e: ReturnType<typeof useEngine>): BattleUnit => Object.values(e.battle!.units).find((u) => u.side === 'foe')!
async function render(pinia: ReturnType<typeof createPinia>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/combat', component: { render: () => null } }] })
  await r.push('/combat')
  await r.isReady()
  const app = createSSRApp(CombatScreen)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
beforeEach(() => setActivePinia(createPinia()))

describe('身上的代幣：引擎的 tokensOf', () => {
  it('load_dot 的名字從規則表拿（不是 id）；層數、持續傷害、哪一招、種類都照引擎', () => {
    const { e } = start()
    const foe = foeOf(e)
    expect(e.statusName('load_dot')).toBe('感載持續傷害')
    foe.statuses.push({ id: 'load_dot', until: { at: 'turn_start', of: 'self', turns: 3 }, stacks: 2, dose: { load: '1d6', label: '迴圈' } } as never)
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, (k, id) => (k === 'battle_status' ? e.statusName(id) : undefined), undefined, e.statusRule, e.tokensOf)
    const chip = model.cells.find((c) => c.side === 'foe')!.unit!.statusChips.find((c) => c.id === 'load_dot')!
    expect(chip).toMatchObject({ name: '感載持續傷害', stacks: 2, source: 'status', kind: 'debuff', dot: true, sub: '迴圈', flipped: false })
    expect(chip.text).toBe('感載持續傷害 ×2')
    expect(chip.title).toContain('持續傷害')
  })

  it('技能的 buff 與戰鬥狀態一起畫；反轉過的 buff 標 flipped、名字是引擎改過的（反…）、種類互換', () => {
    const { e } = start()
    const foe = foeOf(e)
    const buff = { id: 'b_edge', name: '銳利', turns: 2, until: 'own_turn_end', of: foe.id, by: foe.id, tier: 1, source: { kind: 'skill', id: 's', name: '銳利' }, mods: [{ kind: 'hit', value: 2 }], on_end: [] }
    ;(foe.ext as Rec).abilities = { buffs: [buff] }
    let chips = tokenChips(foe, e.tokensOf(foe), e.statusRule)
    expect(chips.find((c) => c.id === 'b_edge')).toMatchObject({ source: 'buff', kind: 'buff', flipped: false })
    expect(chips.find((c) => c.id === 'b_edge')!.flipTo).toBe('反銳利')
    Object.assign(buff, { name: '反銳利', kind: 'debuff', flipped: true })
    chips = tokenChips(foe, e.tokensOf(foe), e.statusRule)
    const c = chips.find((x) => x.id === 'b_edge')!
    expect(c).toMatchObject({ name: '反銳利', kind: 'debuff', flipped: true })
    expect(c.title).toContain('被反轉過')
  })

  it('畫面：小牌子帶種類、持續傷害、反轉的記號；副標是哪一招', async () => {
    const { e, pinia } = start()
    const foe = foeOf(e)
    foe.statuses.push({ id: 'load_dot', until: { at: 'turn_start', of: 'self', turns: 3 }, stacks: 3, dose: { load: '1d6', label: '迴圈' } } as never)
    const h = await render(pinia)
    expect(h).toContain('data-token-source="status"')
    expect(h).toMatch(/data-status="load_dot"[^>]*data-kind="debuff"|data-kind="debuff"[^>]*data-status="load_dot"/)
    expect(h).toContain('data-dot="1"')
    expect(h).toContain('感載持續傷害 ×3')
    expect(h).toContain('data-token-sub')
    expect(h).not.toContain('>load_dot<')
  })

  it('藏起來的敵人不問代幣登錄表、只畫引擎留下的狀態（讀的是畫面看到的那一份；沒有我方放的就沒有牌子，0kw）', () => {
    const { e } = start({ field: {} } as never)
    const foe = Object.values(e.battle!.units).find((u) => u.side === 'foe')!
    expect((foe as { hidden?: true }).hidden).toBe(true)
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, undefined, undefined, e.statusRule, (u) => { if (u.side === 'foe') throw new Error('不該問'); return [] })
    expect(model.cells.find((c) => c.side === 'foe')!.unit!.statusChips).toEqual([])
  })
})

describe('戰鬥紀錄：四種代幣拍子', () => {
  const beat = (text: string, tag: string | undefined, data: Rec) => ({ text, ...(tag ? { tag } : {}), data })
  it('偷取、反轉、引爆（結束與扣血）、打不到各有種類；不當成新上身的狀態', () => {
    const steal = beat('甲偷走了乙的專注（2 層）。', 'status', { target: 'a', from: 'b', stolen: true, stacks: 2 })
    const flip = beat('乙的專注被反轉成模糊。', 'status', { target: 'b', flipped: '模糊' })
    const endB = beat('乙身上的血流被引爆了。', 'status.end', { target: 'b', status: 'bleed', detonate: true })
    const dmg = beat('乙 血流（引爆）：生命 −6。', 'damage', { target: 'b', amount: 6, detonate: true })
    const miss = beat('甲 打不到 乙（太遠）。', undefined, { attacker: 'a', target: 'b', unreachable: '太遠', reaction: true })
    const fresh = beat('乙流血了。', 'status', { target: 'b', status: 'bleed', stacks: 1 })
    expect([steal, flip, endB, dmg, miss, fresh].map(tokenBeat)).toEqual(['steal', 'flip', 'detonate', 'detonate', 'unreachable', null])
    expect(statusBeat(steal)).toBeNull()
    expect(statusBeat(flip)).toBeNull()
    expect(statusBeat(endB)).toBeNull()
    expect(statusBeat(fresh)).toBe('stack')
    const lines = logLines([steal, flip, endB, dmg, miss, fresh])
    expect(lines.map((l) => l.token)).toEqual(['steal', 'flip', 'detonate', 'detonate', 'unreachable', null])
    expect(lines.map((l) => l.status)).toEqual([null, null, null, null, null, 'stack'])
    // UI-BATTLE-TOKEN-2 加了護衛的「擋下」與「解除」
    expect(Object.values(TOKEN_BEAT_NAME)).toEqual(['偷取', '反轉', '引爆', '打不到', '擋下', '解除'])
  })
})

describe('回合開始的發作排在「輪到」之後', () => {
  const round = { text: '—— 第 2 回合 ——', tag: 'round', data: { round: 2 } }
  const hit = { text: '甲打中乙。', tag: 'damage', data: { target: 'b', type: 'physical', amount: 3, attacker: 'a' } }
  const bleed = { text: '乙 流血：生命 -2。', tag: 'damage', data: { target: 'b', amount: 2, status: 'bleed', turnStart: true } }
  const dose = { text: '乙（迴圈）感載 +4。', tag: 'load', data: { target: 'b', amount: 4, by: 'a', turnStart: true } }
  const turn = { text: '輪到 乙。', tag: 'turn', data: { unit: 'b', round: 2 } }
  it('流血與感載持續傷害移到「輪到」後面並標 turnStart；上一個人的攻擊（有 attacker）不動', () => {
    const lines = logLines([hit, round, bleed, dose, turn])
    expect(lines.map((l) => l.text)).toEqual([hit.text, round.text, turn.text, bleed.text, dose.text])
    expect(lines.map((l) => l.turnStart)).toEqual([undefined, undefined, undefined, 'b', 'b'])
    // 前一個人的攻擊緊接在「輪到」前面時不被拉走
    expect(logLines([hit, turn]).map((l) => l.text)).toEqual([hit.text, turn.text])
    // 沒有 turnStart 標記的不拉（UI-BATTLE-TOKEN-2：認引擎的標記，不看文字）
    expect(logLines([{ ...bleed, data: { target: 'b', amount: 2, status: 'bleed' } }, turn]).map((l) => l.text)).toEqual([bleed.text, turn.text])
  })
  it('失去回合：發作照樣標屬於他的回合，「失去這一回合」那一句留在後面', () => {
    const skip = { text: '乙還動不了，失去這一回合。', tag: 'turn.skip', data: { unit: 'b' } }
    const lines = logLines([round, bleed, skip])
    expect(lines.map((l) => l.text)).toEqual([round.text, bleed.text, skip.text])
    expect(lines[1]!.turnStart).toBe('b')
  })
})

describe('私密部位由引擎給', () => {
  it('引擎的名單是原本那五個加上加裝（M7-small-2 SM1：addon）；isIntimatePart 與名單一致', () => {
    expect([...INTIMATE_PARTS]).toEqual(['chest', 'front', 'back', 'addon', 'tail', 'tentacle'])
    expect(['chest', 'front', 'back', 'addon', 'tail', 'tentacle'].every(isIntimatePart)).toBe(true)
    expect(['mouth', 'hand_l', 'hand_r', 'legs', 'extra'].some(isIntimatePart)).toBe(false)
  })
  it('PartView.intimate 照引擎；介面收起來的是引擎標的，不看自己的名單', () => {
    const v = { seats: [{ parts: [{ id: 'mouth', name: '口', intimate: false }, { id: 'chest', name: '胸', intimate: true }, { id: 'zz', name: '怪', intimate: true }] }], links: [] } as never
    const set = intimateParts(v)
    expect([...set]).toEqual(['chest', 'zz'])
    expect(partLabels(['mouth', 'chest', 'zz'], { mouth: '口', chest: '胸', zz: '怪' }, true, set)).toEqual({ mouth: '口', chest: '部位①', zz: '部位②' })
    expect(partLabels(['chest'], { chest: '胸' }, false, set)).toEqual({ chest: '胸' })
  })
})
