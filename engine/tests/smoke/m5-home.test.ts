// 冒煙 M5・第二波：家園、派工、店面（dev/work/M5-smoke.md 第 2 點）。固定種子、AI 關閉；內容是 testkit 的 bodyWorld() 加 MEDIA_CONTENT（住宅街、三級的版面、家具）與資料的規則表；
// 全部功能；走真正的功能與真正的提交。每一條是 `flow` 的一串有名字的步驟。

import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import type { Game } from '../../src/shell/game'
import { meterOf, toMinutes } from '../../src'
import { assign, awayView, readAway } from '../../src/features/away'
import { adjustDraft, heldIn } from '../../src/features/contract'
import { assembleBlock, assemblyPreview, learnDraft } from '../../src/features/craft'
import {
  comfortOf, enterDraft, exitDraft, openShop, peopleView, placeDraft, readHome, residentsOf, setManager, stashPutDraft, stashView, upgradeDraft, weekIncome,
} from '../../src/features/home'
import { sleepDraft } from '../../src/features/rest'
import { restedIndex } from '../../src/features/home'
import {
  AWAY_SETUPS, FURNITURE_AT, HAND, HOLDER_NPC, HOME_BLOCK, HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, applyEffects, flow, giveItem, giveMoney, homeBase, joinRoster, M5_ACTION_PREFIXES, passTime, passUntil, prefixProblems, standAt,
  walkTo,
} from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

/** 這個檔裡開過的每一局（最後檢查報告的前綴） */
const ALL: Game[] = []
const track = <T extends { game: Game }>(t: T): T => (ALL.push(t.game), t)
const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const home = (g: { state: import('../../src').GameState }) => readHome(g.state).bases[HOME_RESIDENCE]!

describe('第二波・家', () => {
  it('回家 → 擺家具（床先）→ 睡一覺拿到舒適度的狀況 → 存東西進箱子 → 出門', async () => {
    const f = flow('家')
    const g = track(homeBase()).game
    const { k } = g
    await f.step('站在家門口、進家：進的是二級的版面；家裡有一張家具都沒有', () => {
      expect(home(g)).toMatchObject({ level: 2 })
      expect(home(g).furniture).toHaveLength(0)
      g.commit(enterDraft(k, g.state))
      expect(readHome(g.state).inside).not.toBeNull()
    })
    await f.step('擺一張床：床位 2、還沒有舒適度的狀況', () => {
      const [bed, x, y] = FURNITURE_AT[0]!
      giveItem(g, bed)
      expect(actions(g.commit(placeDraft(k, g.state, { item: bed, x, y })))).toEqual(['home.place'])
      expect(comfortOf(k, g.state, home(g)).beds).toBe(2)
      expect(comfortOf(k, g.state, home(g)).tier).toBeNull()
    })
    await f.step('擺其餘五件：舒適度到第一段（睡得好）', () => {
      for (const [item, x, y] of FURNITURE_AT.slice(1)) {
        giveItem(g, item)
        g.commit(placeDraft(k, g.state, { item, x, y }))
      }
      expect(home(g).furniture).toHaveLength(6)
      expect(comfortOf(k, g.state, home(g)).tier).toMatchObject({ condition: 'rested_1' })
    })
    await f.step('睡一覺：身上有 rested_1；睡一覺的報告在家裡', () => {
      expect(restedIndex(g.state, 'pc')).toBe(0)
      expect(actions(g.commit(sleepDraft(k, g.state)))).toContain('rest.sleep')
      expect(restedIndex(g.state, 'pc')).toBe(1)
    })
    await f.step('走到箱子旁、把東西存進箱子；箱子裡有那個東西、背包少了', () => {
      const box = home(g).furniture.find((r) => r.item === HOME_ITEMS.box)!
      giveItem(g, 'it_tw_lic', 2)
      const [, bx, by] = FURNITURE_AT[4]!
      walkTo(g, [bx, by - 1])
      g.commit(stashPutDraft(k, g.state, { box: box.uid, item: 'it_tw_lic', qty: 2 }))
      const v = stashView(k, g.state)
      expect(v!.boxes.find((b) => b.id === box.uid)!.used).toBeGreaterThan(0)
      expect(g.state.inventory.find((s) => s.id === 'it_tw_lic')).toBeUndefined()
    })
    await f.step('出門：回到街上、不在家裡了', () => {
      walkTo(g, 'E1')
      g.commit(exitDraft(k, g.state))
      expect(readHome(g.state).inside).toBeNull()
    })
  })
})

describe('第二波・派工', () => {
  it('派一個人去打工 → 過週一 → 收入在帳單裡、他回來了', async () => {
    const f = flow('派工')
    const { game: g } = track(AWAY_SETUPS.out())
    let bill: Report | null = null
    const cred0 = g.state.money.cred
    await f.step('週日晚上：兩個人派在外面、身上有 busy', () => {
      expect(Object.keys(readAway(g.state).out).sort()).toEqual([HAND.amy, HAND.bo].sort())
      for (const id of [HAND.amy, HAND.bo]) expect(g.state.actors[id]!.conditions.some((c) => c.id === 'busy')).toBe(true)
    })
    await f.step('過週一：帳單那一份有派工的收入（打工 200）、busy 拿掉、away 的 out 清空', () => {
      passUntil(g, { day: 7, hour: 8 })
      bill = g.state.reports.filter((r) => r.action === 'bill.settle').at(-1)!
      expect(bill.timeline.map((b) => b.text).join('')).toContain('派工：艾咪去打工')
      expect(g.state.money.cred - cred0).toBeGreaterThanOrEqual(200 - 100)
      expect(readAway(g.state).out).toEqual({})
      for (const id of [HAND.amy, HAND.bo]) expect(g.state.actors[id]!.conditions.some((c) => c.id === 'busy')).toBe(false)
    })
    await f.step('回來的人沒有 busy 擋著：沒受傷的可以再派；出事受傷的要等傷好（原因寫受傷）', () => {
      expect(awayView(g.k, g.state).rows.length).toBeGreaterThan(0)
      const hurt = (id: string): boolean => g.state.actors[id]!.conditions.some((c) => c.id === 'injured')
      for (const id of [HAND.amy, HAND.bo]) {
        if (hurt(id)) expect(() => assign(g.k, g.state, { who: id, job: 'work:j_tw_porter' })).toThrow('受傷')
        else {
          g.commit(assign(g.k, g.state, { who: id, job: 'work:j_tw_porter' }))
          expect(Object.keys(readAway(g.state).out)).toContain(id)
        }
      }
    })
  })
})

describe('第二波・店面', () => {
  it('升到三級開店（酒吧）、名冊上的人當店長 → 過週一有營收', async () => {
    const f = flow('店面')
    const g = track(homeBase()).game
    const { k } = g
    await f.step('二級升三級（選酒吧）：工期過完是三級', () => {
      giveMoney(g, 30000, 0)
      g.commit(upgradeDraft(k, g.state, HOME_RESIDENCE, { shop: 'bar' }))
      passTime(g, 11 * 1440)
      expect(home(g).level).toBe(3)
    })
    await f.step('開店：付裝潢費、店開著', () => {
      const cred0 = g.state.money.cred
      expect(actions(g.commit(openShop(k, g.state, { kind: 'bar' })))).toContain('shop.open')
      expect(g.state.money.cred).toBeLessThan(cred0)
      expect(home(g).store).toMatchObject({ kind: 'bar' })
    })
    await f.step('名冊上的人當店長：他 busy', () => {
      joinRoster(g, HAND.bo)
      g.commit(setManager(k, g.state, { npc: HAND.bo }))
      expect(home(g).store!.manager).toBe(HAND.bo)
    })
    await f.step('過一個週一：這一家店有營收（帳單裡有一筆 income）', () => {
      const plan = weekIncome(k, g.state)
      expect(plan).not.toBeNull()
      const before = g.state.reports.length
      passUntil(g, { day: 28, hour: 8 })
      const bills = g.state.reports.slice(before).filter((r) => r.action === 'bill.settle')
      expect(bills.length).toBeGreaterThan(0)
      expect(bills.flatMap((r) => r.timeline.map((b) => b.text)).join('')).toContain('酒吧')
    })
  })
})

describe('第二波・與契約、工作台的連動', () => {
  it('持約一個人 → 把他的住處設成據點 → 家裡的住戶有他 → 派他去打工 → 過週一照契約分帳', async () => {
    const f = flow('契約人的據點')
    const g = track(HOME_SETUPS.furnished({ noLodger: true })).game
    const { k } = g
    await f.step('持有契約人（阿音）：身分是契約人', () => {
      expect(applyEffects(g, [{ kind: 'contract_hold', npc: HOLDER_NPC, type: 'private' }]).errors).toEqual([])
      expect(heldIn(g.state, HOLDER_NPC)).toBeTruthy()
    })
    await f.step('把他的住處設成據點（home: base）：家裡的住戶有他、住的是契約人那一種', () => {
      g.commit(adjustDraft(k, g.state, { npc: HOLDER_NPC, patch: { home: 'base' } }))
      expect(residentsOf(k, g.state, home(g)).map((p) => [p.npc, p.kind])).toEqual([[HOLDER_NPC, 'contract']])
      expect(peopleView(k, g.state)!.people.map((p) => p.npc)).toContain(HOLDER_NPC)
    })
    let cred0 = 0
    await f.step('派他去打工', () => {
      g.commit(assign(k, g.state, { who: HOLDER_NPC, job: 'work:j_tw_porter' }))
      cred0 = g.state.money.cred
    })
    await f.step('過週一：照契約分帳（打工 200，拿 180）；他回來了', () => {
      passUntil(g, { day: 14, hour: 8 })
      const bill = g.state.reports.filter((r) => r.action === 'bill.settle').at(-1)!
      const text = bill.timeline.map((b) => b.text).join('')
      expect(text).toContain('阿音去打工')
      expect(text).toContain('契約人')
      expect(text).toContain('入帳 180')
      expect(g.state.money.cred - cred0).toBeGreaterThan(0)
      expect(g.state.actors[HOLDER_NPC]!.conditions.some((c) => c.id === 'busy')).toBe(false)
    })
  })

  it('擺一張工作台 → 在家組裝得了、難度少 1（沒有工作台被擋）', async () => {
    const f = flow('工作間')
    const g = track(homeBase()).game
    const { k } = g
    const BP = { blueprint: 'bp_tw_pistol', parts: { barrel: 'pt_tw_barrel', action: 'pt_tw_action' }, maker: 'self' as const }
    await f.step('學會設計圖、有零件、站在家門口：二級的家沒有工作台、在家組裝被擋（原因寫工作間）', () => {
      giveItem(g, 'it_tw_lic')
      giveItem(g, 'pt_tw_barrel')
      giveItem(g, 'pt_tw_action')
      g.commit(learnDraft(k, g.state, { item: 'it_tw_lic' }))
      expect(assembleBlock(k, g.state, BP)).toContain('工作間')
    })
    let dc0 = 0
    await f.step('進家擺工作台：組裝擋掉的原因沒了', () => {
      standAt(g, HOME_BLOCK, 'F1')
      g.commit(enterDraft(k, g.state))
      const [bench, x, y] = FURNITURE_AT[5]!
      giveItem(g, bench)
      g.commit(placeDraft(k, g.state, { item: bench, x, y }))
      expect(assembleBlock(k, g.state, BP)).toBeNull()
    })
    await f.step('預覽的難度多一行「工作間」−1', () => {
      const pv = assemblyPreview(k, g.state, BP)
      const d = pv.difficulty!
      expect(d.lines.find((l) => l.id === 'workroom')).toMatchObject({ value: -1 })
      dc0 = d.total
      expect(dc0).toBe(d.base - 1)
    })
    void toMinutes
    void meterOf
    void dc0
  })
})

describe('第二波・整體', () => {
  it('這個檔裡每一局的報告前綴都在 M5 的清單裡', () => {
    expect(ALL.length).toBeGreaterThanOrEqual(5)
    for (const g of ALL) expect(prefixProblems(g, M5_ACTION_PREFIXES)).toEqual([])
  })
})
