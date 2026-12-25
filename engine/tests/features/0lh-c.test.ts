// 0lh-C：內海戰鬥「構裝全壞」不能卡死（測試 session r44：迷宮館新手組四件比賽版全破損，只剩「監視」能按，打了 108 回合沒有結果）。
//   ① 全隊的武器構裝都破損、也沒有腳本：只提醒一次（可選「投降」或「拔線」），不自動投降（使用者 2026-12-21；stalemate.ts）；現實戰鬥有「空手」，沒有這個問題
//   ② 手上那把武器用不了時，「監視」也灰掉（以前仍能按、卻什麼也不會發生）
//   ③ 重創紀錄：傷害骰少了的（沒有構裝可以破損時記成 dice）寫「傷害骰少 N 顆」，不再當成構裝查名字而寫成「構裝「武器」破損」
//   ④ 館方借的比賽版：重創不帶回現實、紀錄不叫玩家修理
//   ⑤ 時鐘：戰鬥不花遊戲時間（COMBAT_SYSTEM 第 10 節），108 回合時鐘不動是規格，不是壞掉
// 不變式（待編號）：0lh-C-1～0lh-C-6（見 dev/invariants.md）。
import { describe, expect, it, vi } from 'vitest'
import { BattleRun, clone, effectCtx, gridHere } from '../../src'
import type { Game } from '../../src'
import { DISARM_KEY, disarmedAlly } from '../../src/features/netcombat/stalemate'
import { breakOne } from '../../src/features/netcombat/jam'
import { brokenOf } from '../../src/features/netcombat/model'
import { enter } from '../../src/features/maze'
import { readRun, useNode } from '../../src/features/netrun'
import { makeNetBattleGame } from '../../src/testkit'
import { commitChanges, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, unknown>
type G = ReturnType<typeof makeNetBattleGame>['game']

const allies = (g: Game) => Object.values(g.state.battle!.units).filter((u) => u.side === 'ally')
const foes = (g: Game) => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe')
const netOfUnit = (u: { ext: Rec }): Rec => u.ext.net as Rec

/** 我方每個人的每一把武器都破損；敵人解除武器（不會傷到人，整場只剩我方這一邊在動）。 */
function disarmAllies(g: Game, o: { keep?: string } = {}): void {
  for (const u of allies(g)) {
    if (u.actor === o.keep) continue
    netOfUnit(u).broken = u.weapons.map((w) => w.id)
  }
  for (const f of foes(g)) f.weapons = []
}

/** 玩家的回合一律結束回合，AI 的回合照 AI；打到 limit 步或分出結果為止。回傳走過的回合數（戰鬥的 round）。 */
function idle(g: Game, limit = 200): void {
  for (let i = 0; i < limit && g.battle && !g.battle.result; i++) {
    const o = g.battleOptions()
    if (!o || o.waiting === 'over') break
    if (o.waiting === 'ai') g.battleNext()
    else g.battleAct({ action: 'end_turn' } as never)
  }
}

const mk = (): G => makeNetBattleGame().game

describe('0lh-C：全隊的武器構裝都破損（stalemate.ts）', () => {
  it('0lh-C-1（不變式 4343）全隊的武器都破損又沒有腳本：只計數、不自動投降（打再多輪也沒有結果），玩家自己選「投降」才結束', () => {
    const g = mk()
    for (const u of allies(g)) u.quick = []
    disarmAllies(g)
    expect(disarmedAlly(new BattleRun(g.k, g.state, clone(g.state.battle!)))).toBe(true)
    idle(g, 80)
    expect(g.battle!.result).toBeUndefined()
    expect(g.battle!.round).toBeGreaterThan(8)
    expect(Number(g.battle!.field[DISARM_KEY])).toBeGreaterThan(5)
    // 玩家自己選投降：照常結束
    for (let i = 0; i < 40 && g.battleOptions()!.waiting !== 'player'; i++) g.battleNext({ anyone: true })
    g.battleAct({ action: 'net_surrender' } as never)
    expect(g.battle!.result?.outcome).toBe('surrender')
  })

  it('0lh-C-1（不變式 4343）提醒那一行只寫一次，說清楚可以自己選「投降」或「拔線」，沒有「視同投降」的倒數', () => {
    const g = mk()
    for (const u of allies(g)) u.quick = []
    disarmAllies(g)
    idle(g, 80)
    const text = JSON.stringify(g.state.reports.map((r) => r.outcome.summary))
    const hits = text.split('全隊的武器構裝都破損了，沒有東西可以還手').length - 1
    expect(hits).toBe(1)
    expect(text).toContain('可以選「投降」或「拔線」結束這一場')
    expect(text).not.toContain('視同投降')
    expect(text).not.toContain('再過')
  })

  it('0lh-C-2（不變式 4344）不誤殺：還有一個人有能用的武器、或有網內用得上的腳本、或本來就沒帶武器的隊伍，都不算', () => {
    // 主角留著能用的武器
    const a = mk()
    for (const u of allies(a)) u.quick = []
    disarmAllies(a, { keep: 'pc' })
    expect(disarmedAlly(new BattleRun(a.k, a.state, clone(a.state.battle!)))).toBe(false)
    idle(a, 80)
    expect(a.battle!.result?.outcome).not.toBe('surrender')
    expect(a.battle!.field[DISARM_KEY]).toBeUndefined()
    // 本來就沒有武器的隊伍（只帶工具與腳本的）不算
    const b = mk()
    for (const u of allies(b)) { u.weapons = []; u.quick = [] }
    expect(disarmedAlly(new BattleRun(b.k, b.state, clone(b.state.battle!)))).toBe(false)
  })

  it('0lh-C-2（不變式 4344）拿到能用的武器（修好）之後輪數歸零', () => {
    const g = mk()
    for (const u of allies(g)) u.quick = []
    disarmAllies(g)
    // 打到數了 4 輪
    for (let i = 0; i < 200 && g.battle && !g.battle.result && Number(g.battle.field[DISARM_KEY] ?? 0) < 4; i++) {
      const o = g.battleOptions()!
      if (o.waiting === 'ai') g.battleNext()
      else g.battleAct({ action: 'end_turn' } as never)
    }
    expect(g.battle!.result).toBeUndefined()
    expect(g.battle!.field[DISARM_KEY]).toBe(4)
    for (const u of allies(g)) netOfUnit(u).broken = []
    idle(g, 12)
    expect(g.battle!.field[DISARM_KEY]).toBeUndefined()
    expect(g.battle!.result?.outcome).not.toBe('surrender')
  })
})

describe('0lh-C：手上的武器用不了時，監視也灰掉', () => {
  it('0lh-C-3（不變式 4345）武器沒壞時監視能按；武器破損時灰掉、原因寫破損', () => {
    const g = mk()
    const watch = () => g.battleOptions()!.actions.find((a) => a.id === 'net_watch')!
    // 找到玩家的回合
    for (let i = 0; i < 40 && g.battleOptions()!.waiting !== 'player'; i++) g.battleNext()
    const cur = g.battleOptions()!.current!
    expect(watch().ok).toBe(true)
    const me = g.state.battle!.units[cur]!
    netOfUnit(me).broken = [me.weapons[me.wield ?? 0]!.id]
    const w = watch()
    expect(w.ok).toBe(false)
    expect(w.blocks.join('')).toContain('破損')
  })
})

describe('0lh-C：重創紀錄寫構裝的名字，傷害骰少了的不當成構裝', () => {
  async function endWith(carry: string[], tweak?: (g: G) => void): Promise<{ g: G; text: string }> {
    const g = mk()
    const pcId = Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!.id
    const net = g.state.battle!.units[pcId]!.ext.net as Rec
    net.heavy = true
    net.carry = carry
    tweak?.(g)
    g.battleAct({ action: 'net_surrender' } as never)
    const out = await g.finishBattle()
    return { g, text: JSON.stringify(out.reports) }
  }

  it('0lh-C-4（不變式 4346）carry 記了 dice（構裝都破損之後再中一次）：寫「傷害骰少 1 顆」，不寫成構裝「武器」', async () => {
    const { text } = await endWith(['dice'])
    expect(text).toContain('重創：測試主角的傷害骰少 1 顆（要修理）')
    expect(text).not.toContain('構裝「武器」')
  })

  it('0lh-C-4（不變式 4346）構裝與傷害骰一起：「構裝「街頭槍」破損、傷害骰少 2 顆」', async () => {
    const { text } = await endWith(['cs_tw_gun', 'dice', 'dice'])
    expect(text).toContain('重創：測試主角的構裝「街頭槍」破損、傷害骰少 2 顆（要修理）')
  })
})

describe('0lh-C：館方借的比賽版破損不叫玩家修（actor.ext.deck.kit）', () => {
  it('0lh-C-5（不變式 4347）借的那一件重創：紀錄寫「打完收回，不用你修」、不記進要帶回現實的重創；自己的那一件照舊', () => {
    const g = mk()
    const pc = g.state.actors.pc!
    pc.ext.deck = { ...(pc.ext.deck as Rec), kit: ['cs_tw_blade'] }
    const run = new BattleRun(g.k, g.state, clone(g.state.battle!))
    const me = Object.values(run.battle.units).find((u) => u.actor === 'pc')!
    const first = breakOne(run, me)
    expect(first).toBe('cs_tw_gun')
    // 先把自己的那一把當成沒壞，指名借的那一件（最後一件攻擊構裝不壞，fix-v015b R3）
    ;(me.ext.net as Rec).broken = ['cs_tw_jam']
    expect(breakOne(run, me, undefined, 'cs_tw_blade')).toBe('cs_tw_blade')
    const text = run.beats.at(-1)!.text
    expect(text).toContain('館方借的比賽版：打完收回，不用你修')
    // 第二件以後破損也和第一件同一句（0lm-B：手槍那句多半句「到戰鬥結束前用不了」，其他沒有）
    expect(text).toContain('，到戰鬥結束前用不了（館方借的比賽版')
    expect(text).not.toContain('登出之後也沒修好')
    expect((me.ext.net as Rec).carry).toBeUndefined()
    expect((me.ext.net as Rec).heavy).toBeUndefined()
    // 自己的（不在 kit 裡）重創：照舊記、照舊寫
    ;(me.ext.net as Rec).broken = ['cs_tw_jam']
    const third = breakOne(run, me)
    expect(third).toBe('cs_tw_gun')
    expect(brokenOf(me)).toContain(third!)
    expect(run.beats.at(-1)!.text).toContain('登出之後也沒修好')
    expect((me.ext.net as Rec).carry).toEqual([third])
  })

  it('0lh-C-5（不變式 4347）戰後：借的重創不寫回角色（沒有 net_broken 狀況、沒有「重創：」那一行）', async () => {
    const g = mk()
    const pc = g.state.actors.pc!
    pc.ext.deck = { ...(pc.ext.deck as Rec), kit: ['cs_tw_gun'] }
    const unit = Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!
    const net = unit.ext.net as Rec
    net.heavy = true
    net.carry = ['cs_tw_gun']
    g.battleAct({ action: 'net_surrender' } as never)
    const out = await g.finishBattle()
    expect(JSON.stringify(out.reports)).not.toContain('重創：')
    expect(g.state.actors.pc!.conditions.map((c) => c.id)).not.toContain('net_broken')
  })
})

describe('0lh-C：迷宮館新手組（正式包）四件比賽版全壞，這場能收掉', () => {
  it('0lh-C-6（不變式 4348）全部構裝破損：沒有攻擊，只剩結束回合、拔線、投降、換檔（與回填）；不自動投降，玩家選「投降」後迷宮館照熔斷結算；時鐘沒動（戰鬥不花遊戲時間）', async () => {
    const g = packGame(11)
    commitChanges(g, [{ op: 'cash', delta: 2000 } as never])
    const res = g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental', who: 'pc' } as never], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    commitChanges(g, res.changes)
    commitChanges(g, [{ op: 'ext', key: 'dive', value: { since: 0, body: { location: clone(g.state.location) }, access: { type: 'fac_pod', safe: 1, name: '潛艙店' }, deck: 'rental', paid: { fee: 30, deposit: 80 } } } as never], 'dive.test')
    g.commit(enter(g.k, g.state, 'rookie', { seed: 11 }))
    const here = gridHere(g.k, g.state)!
    const foe = (here.sheet.def.cells ?? []).find((m) => m.mark === 'f')!
    const sh = here.sheet
    const around = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).filter(([x, y]) => sh.inBounds(x, y))
    const pick = around.find(([x, y]) => sh.walkable(x, y)) ?? around.find(([x, y]) => sh.kindAt(x, y) !== 'wall')!
    commitChanges(g, [{ op: 'map.at', to: { map: readRun(g.state)!.map, sheet: g.state.maps.at!.sheet, x: pick[0], y: pick[1] } } as never], 'netrun.test')
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    const me = Object.values(g.state.battle!.units).find((u) => u.side === 'ally')!
    // 比賽版是館方借的（kit），槽裡算的幾件全部破損
    expect((g.state.actors.pc!.ext.deck as Rec).kit).toBeTruthy()
    netOfUnit(me).broken = (me.ext.deck as { constructs: Array<{ id: string }> }).constructs.map((c) => c.id)
    const t0 = JSON.stringify(g.state.time)
    const seen = new Set<string>()
    for (let i = 0; i < 120 && g.battle && !g.battle.result; i++) {
      const o = g.battleOptions()!
      if (o.waiting === 'ai') { g.battleNext({ anyone: true }); continue }
      for (const a of o.actions) if (a.ok) seen.add(a.id)
      g.battleAct({ action: 'end_turn' } as never)
    }
    // 不自動投降：打了很多輪還是沒有結果，玩家自己選「投降」
    expect(g.battle!.result).toBeUndefined()
    expect(g.battle!.round).toBeGreaterThan(8)
    for (let i = 0; i < 40 && g.battleOptions()!.waiting !== 'player'; i++) g.battleNext({ anyone: true })
    g.battleAct({ action: 'net_surrender' } as never)
    expect(g.battle!.result?.outcome).toBe('surrender')
    // 打了很多輪之後 RAM 不滿，多出「回填」（補 RAM，傷不到人）；沒有任何攻擊
    expect([...seen].sort()).toEqual(['end_turn', 'net_jack_out', 'net_refill', 'net_shift', 'net_surrender'])
    expect(JSON.stringify(g.state.time)).toBe(t0)
    await g.finishBattle()
    const logout = g.state.reports.find((r) => r.action === 'netrun.logout')!
    expect(logout.outcome.summary).toContain('熔斷保護')
    expect(g.state.reports.some((r) => r.action === 'maze.result')).toBe(true)
    expect(JSON.stringify(g.state.time)).toBe(t0)
  })
})
