// 0s 真 AI 白箱・退路與重試（dev/work/0s-handoff.md 第 3 項）：真的服務商外面包一層故障注入（kit.ts 的 Ledger.faults），
// 看引擎在網路錯誤、服務忙碌、被拒絕、沒有回應、回應讀不出來、AI 關掉、進行中關掉 AI 時：自動重試幾次、停下來等玩家時狀態有沒有動、
// 用規則代替之後的報告、日誌那一則（ui 的 logEntryOf）顯示什麼。正式世界、出身 hive。
// 跑法：cd engine && npm run test:real-ai -- fallback
import { leaveHome } from '../helpers/leaveHome'
import { afterAll, describe, expect, it } from 'vitest'
import { buildCreationReport } from '../../src/features/creation'
import { stateHash } from '../../src/testkit'
import { logEntryOf } from '../../../ui/src/lib/engineView'
import { HAS_KEY, Ledger, realGame, writeLedger } from './kit'
import { draftFor, len, proseOf } from './flow'
import { Player } from './player'

const SEED = 20261209
const AI_ON = { ai: true, combat_text: true, sceneAi: 'full' }

describe.skipIf(!HAS_KEY)('0s 退路與重試（真服務商＋故障注入）', () => {
  const ledger = new Ledger()
  const g = HAS_KEY ? realGame(ledger, { ai: AI_ON, idleTimeoutMs: 30000 }) : null!
  const P = HAS_KEY ? new Player(g, ledger) : null!
  const obs: string[] = []
  const o = (s: string) => obs.push(s)
  afterAll(() => {
    writeLedger('fallback', ledger, {
      title: '0s 退路與重試（故障注入）',
      notes: [...obs, ...P.findings.map((f) => `【${f.kind}】［${f.step}］${f.text}`), `注入：${ledger.injected.map((x) => `#${x.n} ${x.task} ${x.kind}`).join('、')}`],
    })
  })
  const calls = () => ledger.rows.length

  it('暖身：建角、做一次自由行動（讓兩個來源先撞完 schema 的 400，待修 #22）', async () => {
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'hive')) })
    leaveHome(g)
    ledger.step('暖身')
    const r = await P.act({ kind: 'free', text: '我在走廊上伸個懶腰，看看窗外的天色' })
    expect(r.status).toBe('applied')
  })

  it('A. judge 網路錯誤一次：自動重試、不停下', async () => {
    ledger.step('A judge network×1')
    ledger.faults.push({ task: 'judge', kind: 'network', times: 1 })
    const r = await g.act({ kind: 'free', text: '我把鞋帶重新綁緊' })
    const judge = r.run.steps.find((s) => s.id === 'judge')
    o(`A：${r.status}；judge 試了 ${judge?.attempts?.length} 次（${judge?.attempts?.map((a) => a.error ? `${a.error.kind}：${[a.error.message, ...a.error.details].join(' ').slice(0, 160)}` : 'ok').join('、')}）`)
    expect(judge?.attempts?.[0]?.error?.kind).toBe('network')
    expect(judge?.attempts?.length).toBe(2)
    // 自動重試的那一次是真的 AI：偶爾驗證不過，照玩家的做法收掉（記下來，不算這一條的失敗）
    if (r.status === 'paused') { P.find('note', `A：網路錯誤後的自動重試又驗證不過，停下等玩家`); await P.settle(r, 'A') }
    await g.textIdle()
  })

  it('B. judge 服務忙碌兩次：停下等玩家、狀態不動；用規則代替之後套用', async () => {
    ledger.step('B judge overloaded×2')
    ledger.faults.push({ task: 'judge', kind: 'overloaded', times: 2 })
    const h0 = stateHash(g.state)
    const n0 = g.state.reports.length
    const r = await g.act({ kind: 'free', text: '我試著撬開走廊盡頭那個生鏽的配電箱' })
    const judge = r.run.steps.find((s) => s.id === 'judge')
    o(`B：${r.status}；judge ${judge?.status}（${judge?.error?.kind}：${judge?.error?.message}）；試了 ${judge?.attempts?.length} 次；stepActions ${JSON.stringify(g.stepActions('judge'))}`)
    expect(r.status).toBe('paused')
    expect(stateHash(g.state), '停下等玩家時狀態不能動').toBe(h0)
    expect(g.state.reports.length).toBe(n0)
    const c0 = calls()
    const u = await g.useRules('judge')
    await g.textIdle()
    const rep = g.state.reports.find((x) => x.id === u.reports[0]?.id)
    const roll = rep?.timeline.find((b) => b.roll)?.roll
    o(`B 用規則：${u.status}；judge byRules=${u.run.steps.find((s) => s.id === 'judge')?.byRules}；骰 ${roll?.natural}/${roll?.dc} → ${roll?.degree}；之後又打了 ${calls() - c0} 次（${ledger.rows.slice(c0).map((x) => x.task).join('、')}）；正文 ${len(proseOf(rep))} 字`)
    expect(u.status).toBe('applied')
    const e = rep ? logEntryOf(rep) : null
    o(`B 日誌：skips=${JSON.stringify(e?.skips ?? [])}；roll=${JSON.stringify(e?.roll ?? null)}`)
  })

  it('C. 寫正文被拒絕：不重試；報告留著、沒有正文；日誌顯示摘要；重試那一步重寫', async () => {
    ledger.step('C narrate refusal×1')
    ledger.faults.push({ task: 'narrate', kind: 'refusal', times: 1 })
    const c0 = calls()
    const r = await g.act({ kind: 'free', text: '我把窗戶打開透氣' })
    await g.textIdle()
    const text = r.run.steps.find((s) => s.id === 'text')
    const rep = g.state.reports.find((x) => x.id === r.reports[0]?.id)
    const e = rep ? logEntryOf(rep) : null
    o(`C：${r.status}；text ${text?.status}（${text?.error?.kind}）；narrate 打了 ${ledger.rows.slice(c0).filter((x) => x.task === 'narrate').length} 次；正文 ${len(proseOf(rep))} 字；日誌 prose=${JSON.stringify(e?.prose)}；hasText=${e?.hasText ?? false}；skips=${JSON.stringify(e?.skips ?? [])}`)
    expect(r.status).toBe('applied')
    expect(proseOf(rep)).toBe('')
    const actions = g.stepActions('text')
    o(`C stepActions(text)=${JSON.stringify(actions)}`)
    if (actions.retry === null) {
      const rr = await g.retryStep('text')
      await g.textIdle()
      const rep2 = g.state.reports.find((x) => x.id === r.reports[0]?.id)
      o(`C 重試：${rr.status}；正文 ${len(proseOf(rep2))} 字`)
      expect(len(proseOf(rep2))).toBeGreaterThan(0)
    } else P.find('note', `寫正文被拒絕之後不能重試：${actions.retry}`)
  })

  it('D. 寫正文沒有回應：閒置逾時（30 秒）取消、自動重試、寫得出來', async () => {
    ledger.step('D narrate hang×1')
    ledger.faults.push({ task: 'narrate', kind: 'hang', times: 1 })
    const t0 = Date.now()
    const r = await g.act({ kind: 'free', text: '我坐在床邊整理背包' })
    await g.textIdle()
    const rep = g.state.reports.find((x) => x.id === r.reports[0]?.id)
    const text = r.run.steps.find((s) => s.id === 'text')
    o(`D：${r.status}；text ${text?.status}；試了 ${text?.attempts?.length} 次（${text?.attempts?.map((a) => a.error?.kind ?? 'ok').join('、')}）；花 ${((Date.now() - t0) / 1000).toFixed(1)} 秒；正文 ${len(proseOf(rep))} 字`)
    expect(r.status).toBe('applied')
    expect(len(proseOf(rep))).toBeGreaterThan(0)
  })

  it('E. reward 兩次回亂碼：停下；用規則代替之後套用、沒有 AI 給的回報', async () => {
    ledger.step('E reward garbage×2')
    ledger.faults.push({ task: 'reward', kind: 'garbage', times: 2 })
    const h0 = stateHash(g.state)
    const r = await g.act({ kind: 'free', text: '我在樓梯間撿到一個沒人要的紙箱，打開看看裡面有什麼' })
    const rw = r.run.steps.find((s) => s.id === 'reward')
    o(`E：${r.status}；reward ${rw?.status}（${rw?.error?.kind}：${rw?.error?.message}）；試了 ${rw?.attempts?.length} 次`)
    if (r.status === 'paused') {
      expect(stateHash(g.state)).toBe(h0)
      const u = await g.useRules('reward')
      await g.textIdle()
      const rep = g.state.reports.find((x) => x.id === u.reports[0]?.id)
      o(`E 用規則：${u.status}；變更 ${rep?.changes.map((c) => c.op).join('、')}；正文 ${len(proseOf(rep))} 字`)
      expect(u.status).toBe('applied')
    } else {
      // reward 的 onExhausted 可能直接走退路，不停下
      o(`E：reward 沒有停下（${rw?.status}），直接 ${r.status}`)
    }
    await g.textIdle()
  })

  it('F. AI 關掉：不發請求、報告沒有正文、日誌顯示摘要', async () => {
    ledger.step('F AI 關')
    g.setAiSettings({ ...AI_ON, ai: false })
    const c0 = calls()
    const r = await g.act({ kind: 'free', text: '我泡了一杯即溶咖啡' })
    await g.textIdle()
    const rep = g.state.reports.find((x) => x.id === r.reports[0]?.id)
    const e = rep ? logEntryOf(rep) : null
    o(`F：${r.status}；請求 ${calls() - c0} 次；步驟 ${r.run.steps.map((s) => `${s.id}:${s.status}`).join(' ')}；日誌 prose=${JSON.stringify(e?.prose)}`)
    expect(calls() - c0).toBe(0)
    expect(r.status).toBe('applied')
    expect(proseOf(rep)).toBe('')
    g.setAiSettings(AI_ON)
  })

  it('G. 等 AI 的時候關掉 AI：這一步取消、狀態回到原樣、回退那一步拿掉', async () => {
    ledger.step('G 進行中關 AI')
    ledger.faults.push({ task: 'judge', kind: 'hang', times: 1 })
    const h0 = stateHash(g.state)
    const n0 = g.state.reports.length
    const p = g.act({ kind: 'free', text: '我盯著樓下的霓虹招牌發呆' })
    await new Promise((res) => setTimeout(res, 300))
    g.setAiSettings({ ...AI_ON, ai: false })
    const r = await p
    o(`G：${r.status}；報告 ${n0} → ${g.state.reports.length}；狀態雜湊${stateHash(g.state) === h0 ? '相同' : '不同'}`)
    expect(r.status).toBe('cancelled')
    expect(stateHash(g.state)).toBe(h0)
    g.setAiSettings(AI_ON)
    // 關掉的那一個 hang 沒被用掉的話清掉，免得留給下一次
    ledger.faults = []
  })
})
