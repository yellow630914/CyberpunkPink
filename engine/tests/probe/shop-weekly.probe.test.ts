// 探針：店面週結的收入線（帳單 → 營收 → 營運費；DOWNTIME 5.1、7.11；FIXER 第 9 節；dev/adr/0020 第十節、V51、V61）。
// 情境：HOME_SETUPS.shop（三級家、一樓酒吧、名冊上的鮑當店長；酒吧基礎 600、營運費 = 基礎 × 0.4 = 240；區倍率 1）。
// 追的東西：週一 06:00 的每一份報告（順序、changes）、帳單每一項的 paid／unpaid／順序、bill.collect 與 bill.settled 的實際回傳、探針事件的順序；
//   然後拿規格逐條對：收入先入帳（5.1 第 1 步）→ 照序扣款（營運費是第 9 項，在房租第 1 項之後、其他訂閱第 10 項之前）→ 附帶（營業的那一週才發）；
//   營收 = 基礎 × 區倍率 × 經營結果（1.5／1／0.6／0.3）×（1 + 主角每滿一班 10%，最多 50%）；營運費付不出來：不開店、附帶不發、已入帳的營收不收回。
// 要輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/shop-weekly.probe.test.ts

import { describe, expect, it, vi } from 'vitest'
import type { Change, Feature } from '../../src'
import { meterOf, toMinutes } from '../../src'
import { readBills } from '../../src/features/bills'
import { readHome, setManager, workShift } from '../../src/features/home'
import { HOME_BLOCK, HOME_SETUPS, giveMoney, passTime, standAt } from '../../src/testkit'
import { short, tracer } from './trace'

vi.setConfig({ testTimeout: 90_000 })
type Rec = Record<string, any>
const MULT: Record<string, number> = { critical: 1.5, success: 1, fail: 0.6, fumble: 0.3 }

/** 測試用：週結時多一筆 5,000 的第 5 項（帳戶），把帳戶吃光，營運費（第 9 項）就付不出來。 */
const BIG_BILL: Feature = {
  id: 'probe_big_bill',
  install(k) {
    k.hooks.on('bill.collect', 'probe_big_bill', () => [{ id: 'probe:big', owner: 'probe_big_bill', name: '探針的大帳', kind: 'due', amount: 5000, order: 5, pay: 'cred' }] as never)
  },
}

describe('探針：店面週結的收入線', () => {
  for (const variant of ['plain', 'shift', 'two4', 'four', 'broke', 'closed', 'hired', 'fumble'] as const) {
    it(`週一結算：${({ plain: '只有店長', shift: '主角當週在店裡待滿一班', broke: '營運費付不出來', closed: '沒有店長也沒人待滿一班', hired: '雇來的店長', fumble: '大失敗那一週', two4: '主角待了兩個 4 小時（累計 8 小時）', four: '主角只待了 4 小時（沒滿一班）' })[variant]}`, async () => {
      const { game: g } = HOME_SETUPS.shop(variant === 'broke' ? { features: [BIG_BILL] } : variant === 'fumble' ? { seed: 4 } : {})
      const k = g.k
      const T = tracer(g, () => `帳戶 ${g.state.money.cred}、現金 ${g.state.money.cash}`)
      const week0 = readBills(g.state)
      T.head('登錄表與掛鉤')
      for (const h of ['bill.collect', 'bill.settled', 'time.passed']) T.line(`- 掛鉤 ${h}：${k.hooks.owners(h as never).join('、') || '（沒有人）'}`)
      const home = readHome(g.state)
      const base = Object.values(home.bases).find((b: any) => b.store) as Rec
      T.line(`- 店面：${short({ base: base.id, kind: base.store.kind, manager: base.store.manager, week: base.store.week, last: base.store.last }, 300)}`)
      T.line(`- 帳單狀態：${short({ overdue: week0.overdue, arrears: (week0 as Rec).arrears }, 200)}`)

      if (variant === 'closed' || variant === 'hired') {
        T.head(variant === 'closed' ? '放掉店長（沒人擲、主角也不待）' : '放掉名冊上的店長，雇一個')
        await T.step('S0 換店長', () => setManager(k, g.state, variant === 'closed' ? { clear: true } : { hire: true }))
      }
      if (variant === 'shift' || variant === 'two4' || variant === 'four') {
        T.head(variant === 'shift' ? '主角當週在店裡工作 8 小時（累計一班）' : variant === 'two4' ? '主角當週在店裡工作兩次 4 小時（累計 8 小時 = 一班）' : '主角當週在店裡只工作 4 小時（不滿一班）')
        standAt(g, HOME_BLOCK, 'F1')
        for (const hrs of variant === 'shift' ? [8] : variant === 'two4' ? [4, 4] : [4]) await T.step(`S1 站進自己的店、工作 ${hrs} 小時`, () => workShift(k, g.state, hrs))
        T.line(`- 店的這一週：${short((readHome(g.state).bases[base.id] as Rec).store.week, 100)}`)
      }
      if (variant === 'broke') {
        T.head('先讓帳戶只剩 150（週結時營收入帳後 750，房租 100 付掉，第 5 項的 5,000 付不出來）')
        giveMoney(g, 150 - g.state.money.cred, 0)
      }
      const acct0 = g.state.money.cred
      // 時間走到下一個週一 07:00（週一 06:00 結算）
      const nowMin = toMinutes(g.state.time)
      const day = g.state.time.day
      let target = day
      while (target % 7 !== 0 || target * 1440 + 7 * 60 <= nowMin) target++
      T.head('週一 06:00 結算')
      const rs = await T.step('W1 時間走到週一 07:00（人在店外的街上）', () => passTime(g, target * 1440 + 7 * 60 - nowMin))
      const acts = rs.map((r) => r.action ?? '')
      T.line(`- 這一段報告的順序：${acts.join(' → ')}`)
      const bill = rs.find((r) => r.action === 'bill.settle')
      T.line(`- 帳單那一份：${bill ? bill.action : '（找不到 bills.*）'}`)
      const row = ((readHome(g.state).bases[base.id] as Rec).store) as Rec
      const last = row.last as Rec
      T.line(`- 店面這一週的結果 last：${short(last, 300)}`)
      // 帳單報告時間軸上每一項
      const bill2 = rs.find((r) => r.action === 'bill.settle')
      const lines: Rec[] = (bill2?.timeline ?? []).filter((b) => b.tag === 'bill.line').map((b) => b.data as Rec)
      T.line(`- 帳單每一項：${lines.map((l) => `${l.order}${l.kind === 'income' ? '收' : '付'}:${l.id}(${l.amount}→付${l.paid}/欠${l.unpaid}${l.skipped ? '/停' : ''})`).join('、')}`)
      const inc = lines.find((l) => String(l.id).endsWith(':income'))
      const up = lines.find((l) => String(l.id).endsWith(':upkeep'))
      const rent = lines.find((l) => l.id === 'rent')

      // ---- 規格對帳 ----
      const bonus = variant === 'shift' || variant === 'two4' ? 0.1 : 0
      const degree = last.result === 'closed' ? null : last.result
      if (variant === 'closed') {
        T.same('W-x', '沒有店長、主角也沒待滿一班：這一週不營業——帳單沒有店面的項目、last 記 no_manager、收入 0', [0, 'closed', 'no_manager', 0], [lines.filter((l) => String(l.id).startsWith('shop:')).length, last.result, last.closed, last.income], 'DOWNTIME 7.11「這一週不營業——收入 0、不付營運費、沒有附帶」')
      } else T.same('W-a', '營運費 = 基礎 600 × 0.4 = 240，在第 9 項', [240, 9], [up?.amount, up?.order], 'DOWNTIME 7.11、5.1 表第 9 項')
      if (variant === 'hired') {
        const wage = lines.find((l) => String(l.id).startsWith('staff') || /工錢|店長/.test(String(l.name)))
        T.line(`- 雇來的店長的工錢那一項：${short(wage, 200)}`)
        T.same('W-h', '雇來的店長週薪 400（DOWNTIME 7.11），在第 7 項（家務的工錢）', [400, 7], [wage?.amount, wage?.order], 'DOWNTIME 7.11「雇來的（週薪 400，帳單第 7 項）」')
        T.same('W-h2', '雇來的店長擲檢定（by hired）、有 +2', ['hired'], [last.by], 'DOWNTIME 7.11')
      }
      if (variant === 'fumble') {
        T.same('W-i', '大失敗：營收 = 600 × 0.3 = 180、營運費照付 240，淨 −60，不夾 0', [180, 240, -60], [inc?.amount, up?.paid, (inc?.amount ?? 0) - (up?.paid ?? 0)], 'DOWNTIME 7.11「大失敗那週營收小於營運費，會賠錢、不夾 0」')
        const ai = acts.indexOf('bill.settle'); const ti = acts.indexOf('shop.trouble')
        T.same('W-j', '大失敗那一週：帳單報告之後接一份 shop.trouble', [true, true], [ti >= 0, ti > ai], 'DOWNTIME 7.11；DATA 13「shop.trouble（大失敗那一週接在帳單之後，觸發點 shop_trouble）」')
        const tr = rs.find((r) => r.action === 'shop.trouble')
        T.line(`- shop.trouble：${tr ? short({ kind: tr.kind, summary: tr.outcome.summary, changes: tr.changes, triggers: (tr as Rec).triggers }, 500) : '（沒有）'}`)
      }
      if (degree && variant !== 'closed') T.same('W-b', `營收 = 基礎 600 × 區倍率 1 × 經營結果（${String(degree)} ${MULT[degree]}）×（1 + ${bonus}）`, Math.round(600 * 1 * MULT[degree]! * (1 + bonus)), inc?.amount ?? 0, 'DOWNTIME 7.11「每週營收」；V61')
      if (variant === 'shift' || variant === 'two4') T.same('W-c', '主角待滿一班（累計 8 小時）：由主角擲（by pc）、營收 +10%', ['pc'], [last.by], 'DOWNTIME 7.11「經營檢定由主角來擲」')
      if (variant === 'plain' || variant === 'four') T.same('W-c', '沒有待滿一班：由名冊上的店長擲', ['manager'], [last.by], 'DOWNTIME 7.11')
      const idxInc = lines.findIndex((l) => String(l.id).endsWith(':income'))
      const idxRent = lines.findIndex((l) => l === rent)
      const idxUp = lines.findIndex((l) => String(l.id).endsWith(':upkeep'))
      T.line(`- 項目位置：收入 ${idxInc}、房租 ${idxRent}、營運費 ${idxUp}`)
      if (idxInc >= 0 && idxRent >= 0) T.same('W-d', '收入項在前（先入帳）、房租第 1 項在營運費之前', [true, true], [idxInc < idxRent || lines[idxInc]!.kind === 'income', idxRent < idxUp], 'DOWNTIME 5.1「收入先入帳」「照下表的順序扣款」')
      const net = g.state.money.cred - acct0
      const expectedNet = (inc?.amount ?? 0) - (rent?.paid ?? 0) - (up?.paid ?? 0) - lines.filter((l) => l.kind === 'due' && !String(l.id).endsWith(':upkeep') && l.id !== rent?.id).reduce((s, l) => s + (l.paid ?? 0), 0)
      T.same('W-e', '帳戶變動 = 營收 − 各項實付（帳戶那幾項）', expectedNet, net, 'DOWNTIME 5.1')
      if (variant === 'broke') {
        T.same('W-f', '營運費付不出來：這一週不開店（last.closed = upkeep）、附帶不發、已入帳的營收不收回', ['closed', 'upkeep', true, 0], [last.result, last.closed, (inc?.paid ?? 0) > 0 || (inc?.amount ?? 0) > 0, up?.paid ?? 0], 'DOWNTIME 7.11「營運費付不出來：…已入帳的營收不收回」')
        const rumor = rs.flatMap((r) => r.changes).filter((c: Change) => ['clue', 'rumor', 'favor', 'owed_to_pc'].includes(String(c.kind)) || String(c.op).includes('rumor'))
        T.same('W-g', '附帶（酒吧每週一則傳聞、30% 小人情）不發', [], rumor, 'DOWNTIME 7.11「附帶」')
        T.line(`- 欠繳：${short(readBills(g.state), 300)}`)
      } else {
        const sideRaw = rs.flatMap((r) => r.changes).filter((c: Change) => !['time', 'rng', 'cred', 'cash', 'ext', 'meter'].includes(c.op))
        T.line(`- 週一各報告的其他變更（附帶可能在裡面）：${short(sideRaw.map((c) => c.op), 400)}`)
      }
      T.line(`- 週結時店長 busy 狀態：${short(g.state.actors[base.store.manager]?.conditions ?? g.state.actors[base.store.manager], 200)}`)
      T.write(variant === 'plain' ? process.env.PROBE_OUT : process.env[`PROBE_OUT_${variant.toUpperCase()}`], `探針紀錄：店面週結的收入線（${variant}，${new Date().toISOString().slice(0, 10)}）`, [
        `腳本：\`engine/tests/probe/shop-weekly.probe.test.ts\`（\`PROBE_OUT=<檔案>\` 只寫 plain 那一趟；shift 用 \`PROBE_OUT_SHIFT\`、broke 用 \`PROBE_OUT_BROKE\`）。`,
        '情境：`HOME_SETUPS.shop`（種子 7、AI 關著）。規格：DOWNTIME 5.1、7.11；DATA 13；EVENTS 3.1（shop_trouble）。', '',
      ])
      if (T.mismatches.length) console.log(`探針（${variant}）發現 ${T.mismatches.length} 處和規格不一致：\n${T.mismatches.join('\n')}`)
      void meterOf
      expect(g.state.money).toBeDefined()
    })
  }
})
