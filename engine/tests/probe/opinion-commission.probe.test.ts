// 探針：一件輿論委託（短戰 → 現實 → 輿論 → 入帳）與店面週結的收入線（帳單 → 營收 → 營運費）。
// 規格：COMMISSIONS 2.3（階段、面、輿論面的失敗後果）、第 3 節（里程碑與連動）、第 8 節（結算）；OPINION 4.5、第 6 節（往來）、第 9 節（結果，委託副本只套 on_end）；
//       FIXER 第 2 節④（結算）與第 8 節；DOWNTIME 5.1（週帳單的順序）、7.11（店面）；dev/adr/0020 第六節、第十三節。
// 追的東西：每一份報告的順序與內容（commission.enter、.face、.branch、opinion.start、opinion.end、commission.milestone、.finish、fixer.payout）、changes、
//   掛鉤實際回傳的內容（activity.end、report.after）、活動登錄表在每一步的「誰在進行」；然後拿規格逐條對（腳本裡獨立重算）。
// 要輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/opinion-commission.probe.test.ts；店面另一支輸出：PROBE_OUT_SHOP=<檔案>。

import { describe, expect, it, vi } from 'vitest'
import { meterOf } from '../../src'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { go, latestJob } from '../../src/features/fixer'
import { opinionView } from '../../src/features/opinion'
import type { Feature } from '../../src'
import { accept } from '../../src/features/fixer'
import { acceptLoss, answerBribe } from '../../src/features/opinion'
import { FIXER, OPINION_SETUPS, OP_COMMISSION, OP_FOE_HARD, libraryGame, opinionPlay, playStage, standAt } from '../../src/testkit'
import { short, tracer } from './trace'

vi.setConfig({ testTimeout: 90_000 })
const OUT = process.env.PROBE_OUT
type Rec = Record<string, any>

describe('探針：一件輿論委託', () => {
  it('短戰 → 現實 → 輿論（贏）→ 里程碑 → 入帳的報告順序與內容和規格對得上', async () => {
    const { game: g } = OPINION_SETUPS.commission()
    const k = g.k
    const T = tracer(g, () => {
      const run = readRun(g.state)
      return `委託 ${run ? `階段 ${run.stage}／${run.step}` : '（沒有在跑）'}｜活動 ${k.activity.active(g.state).map((a) => a.kind).join('+') || '—'}｜現金 ${g.state.money.cash}、帳戶 ${g.state.money.cred}`
    })
    const meter = (kind: string, key?: string): number => meterOf(k, g.state, kind, key)
    const seq = (): string[] => g.state.reports.map((r) => r.action ?? '')
    const from0 = g.state.reports.length
    const job0 = latestJob(g.state)!
    T.head('登錄表與掛鉤（探針開之前）')
    for (const h of ['activity.end', 'report.after', 'rewind.keep', 'fixer.reward', 'opinion.open']) T.line(`- 掛鉤 ${h}：${k.hooks.owners(h as never).join('、') || '（沒有人）'}`)
    for (const a of k.activity.active(g.state)) T.line(`- 活動：${a.kind}`)
    T.line(`- 接下的委託：${short({ id: job0.id, commission: (job0 as Rec).commission?.id, reward: (job0 as Rec).terms ?? (job0 as Rec).reward, pay: (job0 as Rec).pay }, 400)}`)
    const cash0 = g.state.money.cash; const cred0 = g.state.money.cred
    const hostB = meter('hostility', 'f_gang'); const stand0 = meter('standing', 'f_gang')
    const subs0 = meter('subs'); const credib0 = meter('credibility'); const alert0 = meter('alert', 'tw_hive')

    // ---- 出發、第一階段：輿論短戰 ----
    T.head('第一階段（造勢）：選輿論面、輿論短戰')
    await T.step('1 出發', () => go(k, g.state, job0.id))
    await T.step('2 第一階段選輿論面', () => chooseFace(k, g.state, 'opinion'))
    const run1 = readRun(g.state)!
    T.line(`- 選面之後的狀態：${short({ stage: run1.stage, step: run1.step, face: (run1 as Rec).face }, 300)}`)
    await T.step('3 選分支（強攻）→ 開輿論戰', () => chooseBranch(k, g.state, 'assault'))
    const v1 = opinionView(k, g.state) as Rec
    T.same('A1', '第一階段的輿論短戰開起來了，回合數 = 這一階段寫的 2（非最後階段的小議題）', [true, 2], [v1.active, v1.rounds], 'COMMISSIONS 2.3「一場短的輿論戰」；DATA 9.1 face.opinion.rounds')
    T.line(`- 戰役：${short({ topic: v1.topic?.name, foe: v1.foe, rounds: v1.rounds, round: v1.round, mode: v1.mode, hand: v1.hand?.length }, 400)}`)
    const alertMid = meter('alert', 'tw_hive')
    const play1 = await T.step('4 把短戰打完（含結算）', () => opinionPlay(g).reports)
    const acts1 = play1.map((r) => r.action ?? '')
    T.line(`- 這一段報告的順序：${acts1.join(' → ')}`)
    const endIdx = acts1.indexOf('opinion.end'); const msIdx = acts1.indexOf('commission.milestone')
    T.same('A2', '順序：opinion.end 在 commission.milestone 之前，兩者都出現', [true, true, true], [endIdx >= 0, msIdx >= 0, endIdx < msIdx], 'COMMISSIONS 2.3「每個階段做完給一個里程碑」；ADR 0020 第六節')
    const end1 = play1.find((r) => r.action === 'opinion.end')!
    T.line(`- opinion.end 的 changes 種類：${end1.changes.map((c) => c.op + (c.kind ? `:${String(c.kind)}` : '')).join('、')}`)
    const resultRows = end1.changes.filter((c) => ['standing', 'hostility', 'subs', 'credibility', 'popularity'].includes(String(c.kind)) || c.op === 'cash')
    T.same('A3', '委託副本裡的輿論戰結束，只套議題的 on_end 與戰役外的支出：結果那一列（聲望、敵對值、訂閱、公信力、人氣、打賞）不給', [], resultRows, 'OPINION 第 9 節「委託副本裡只套議題的 on_end 與戰役外的支出，結果那一列與格子加成不給」')
    const ms1 = play1.find((r) => r.action === 'commission.milestone')!
    T.line(`- 里程碑：${short(ms1.timeline.map((b) => ({ tag: b.tag, data: b.data })), 500)}`)
    const mb1 = ms1.timeline.find((b) => b.tag === 'commission.milestone')?.data as Rec | undefined
    T.same('A4', 'commission.milestone 那一拍的資料慣例：id、stage、face、faction、grade', ['cm_smoke_op', 1, 'opinion', 'f_gang', 1], [mb1?.id, mb1?.stage, mb1?.face, mb1?.faction, mb1?.grade], 'ADR 0020 第十三節（commission.milestone data）')
    T.same('A5', '第一階段做完，進到第二階段選面', [2, 'face'], [readRun(g.state)?.stage, readRun(g.state)?.step], 'COMMISSIONS 2.3')
    T.same('A6', '輿論短戰結果給的連動（無 gives 的小勝以上才有）', 'links' in ((readRun(g.state) as Rec) ?? {}), 'links' in ((readRun(g.state) as Rec) ?? {}), '（記錄用）')
    T.line(`- 第一階段打完時的 run：${short({ stage: (readRun(g.state) as Rec).stage, links: (readRun(g.state) as Rec).links, done: (readRun(g.state) as Rec).done, alert: meter('alert', 'tw_hive'), alertBefore: alertMid }, 400)}`)

    // ---- 第二階段：現實 ----
    T.head('第二階段（現場）：現實')
    const stage2 = await T.step('5 玩第二階段（現實，強攻）', () => playStage(g))
    T.line(`- 這一段報告的順序：${stage2.map((r) => r.action).join(' → ')}`)
    T.same('B1', '第二階段做完的里程碑與進到第三階段', [true, 3], [stage2.some((r) => r.action === 'commission.milestone'), readRun(g.state)?.stage], 'COMMISSIONS 2.3')

    // ---- 第三階段：決定性的輿論戰 ----
    T.head('第三階段（決戰）：決定性的輿論戰 → 里程碑 → 做完 → 入帳')
    await T.step('6 第三階段選輿論面', () => chooseFace(k, g.state, 'opinion'))
    await T.step('7 選分支 → 開輿論戰', () => chooseBranch(k, g.state, 'assault'))
    const v3 = opinionView(k, g.state) as Rec
    T.same('C1', '最後一階段的輿論戰回合數 = 這一階段寫的 3', 3, v3.rounds, 'DATA 9.1 face.opinion.rounds')
    const play3 = await T.step('8 打完決定性的一場', () => opinionPlay(g).reports)
    const acts3 = play3.map((r) => r.action ?? '')
    T.line(`- 這一段報告的順序：${acts3.join(' → ')}`)
    const tail = acts3.filter((a) => ['opinion.end', 'commission.milestone', 'commission.finish', 'fixer.payout'].includes(a))
    T.same('C2', '收尾的報告順序：opinion.end → commission.milestone → commission.finish → fixer.payout', ['opinion.end', 'commission.milestone', 'commission.finish', 'fixer.payout'], tail, 'ADR 0020 第六節；FIXER 第 2 節④（做完才結算）')
    const fin = play3.find((r) => r.action === 'commission.finish')!
    const pay = play3.find((r) => r.action === 'fixer.payout')!
    T.line(`- commission.finish 的 changes：${fin.changes.map((c) => short(c, 220)).join('；')}`)
    T.line(`- fixer.payout 的 changes：${pay.changes.map((c) => short(c, 260)).join('；')}`)
    T.line(`- fixer.payout 時間軸：${short(pay.timeline.map((b) => ({ tag: b.tag, data: b.data })), 900)}`)
    const end3 = play3.find((r) => r.action === 'opinion.end')!
    T.same('C3', '最後一階段的輿論戰結束同樣不給結果那一列', [], end3.changes.filter((c) => ['standing', 'subs', 'credibility', 'popularity'].includes(String(c.kind)) || c.op === 'cash'), 'OPINION 第 9 節')
    // 入帳
    T.line(`- 入帳的帳：現金 ${cash0} → ${g.state.money.cash}；帳戶 ${cred0} → ${g.state.money.cred}`)
    T.same('C4', '做完之後 run 清掉、委託不在手上', [null], [readRun(g.state)], 'FIXER 第 2 節④')
    T.line(`- 做完之後各量表：敵對值 f_gang ${hostB} → ${meter('hostility', 'f_gang')}；聲望 ${stand0} → ${meter('standing', 'f_gang')}；訂閱 ${subs0} → ${meter('subs')}；公信力 ${credib0} → ${meter('credibility')}；警戒 ${alert0} → ${meter('alert', 'tw_hive')}`)
    T.line(`- 整趟的報告順序：${seq().slice(from0).join(' → ')}`)

    // ---- 規格第 8 節：走了輿論，留下一個公開的敵人，額外得到觀眾、公信力、人氣 ----
    T.head('規格第 8 節的「走了輿論」後果對帳')
    const hostD = meter('hostility', 'f_gang') - hostB
    const gainsAudience = [meter('subs') - subs0, meter('credibility') - credib0]
    T.line(`- 走了輿論之後目標勢力敵對值變動 ${hostD}；訂閱 ${gainsAudience[0]}；公信力 ${gainsAudience[1]}`)
    if (hostD <= 0) T.mismatch('COM-8', `COMMISSIONS 第 8 節「有階段走了輿論 → 留下一個公開的敵人」，實際整趟下來目標勢力（f_gang）敵對值變動 ${hostD}`)
    if (gainsAudience[0] <= 0 && gainsAudience[1] <= 0) T.mismatch('COM-8', `COMMISSIONS 第 8 節「有階段走了輿論 → 額外得到觀眾、公信力、人氣」，實際整趟下來訂閱 ${gainsAudience[0]}、公信力 ${gainsAudience[1]}（OPINION 第 9 節說委託副本裡結果那一列不給，兩節互相沒交代：到底誰給）`)

    T.write(OUT, `探針紀錄：一件輿論委託（${new Date().toISOString().slice(0, 10)}）`, [
      '腳本：`engine/tests/probe/opinion-commission.probe.test.ts`（`PROBE_OUT=<檔案> npx vitest run tests/probe/opinion-commission.probe.test.ts` 重新產生）。',
      '情境：`OPINION_SETUPS.commission()`（testkit：中間人桌上 cm_smoke_op：三階段，一輿論短戰（2 回合、對手不動）、二現實（辦公室）、三輿論（3 回合、對手不動）；野良幫為目標勢力）。種子 6、AI 關著、付現金。',
      '規格：COMMISSIONS 2.3、3、8；OPINION 4.5、6、9；FIXER 2④、8；ADR 0020 第六、十三節。',
    ])
    if (T.mismatches.length) console.log(`探針發現 ${T.mismatches.length} 處和規格不一致：\n${T.mismatches.join('\n')}`)
    expect(opinionView(k, g.state).active).toBe(false)
  })
})

describe('探針：輿論委託的決定性一場打輸（三選一：回到這個階段開始、重來、接受）', () => {
  it('打輸之後三選一的報告、回退與失敗的結算和規格對得上', async () => {
    const { game: g } = OPINION_SETUPS.commission({ lose: true })
    const k = g.k
    const T = tracer(g, () => {
      const run = readRun(g.state)
      return `委託 ${run ? `階段 ${run.stage}／${run.step}` : '（沒有在跑）'}｜活動 ${k.activity.active(g.state).map((a) => a.kind).join('+') || '—'}｜現金 ${g.state.money.cash}`
    })
    const meter = (kind: string, key?: string): number => meterOf(k, g.state, kind, key)
    const job = latestJob(g.state)!
    T.head('前兩階段（同上）')
    await T.step('1 出發', () => go(k, g.state, job.id))
    await T.step('2 選輿論面', () => chooseFace(k, g.state, 'opinion'))
    await T.step('3 選分支', () => chooseBranch(k, g.state, 'assault'))
    await T.step('4 短戰打完', () => opinionPlay(g).reports)
    await T.step('5 現實階段', () => playStage(g))
    await T.step('6 第三階段選輿論面', () => chooseFace(k, g.state, 'opinion'))
    await T.step('7 選分支', () => chooseBranch(k, g.state, 'assault'))
    const h0 = meter('hostility', 'f_gang'); const rep0 = meter('rep'); const alertBefore = meter('alert', 'tw_hive')
    T.head('第三階段打輸 → 等著三選一')
    const lost = await T.step('8 打到輸（停在三選一）', () => opinionPlay(g, { lost: 'stop' }).reports)
    T.line(`- 報告順序：${lost.map((r) => r.action).join(' → ')}`)
    const v = opinionView(k, g.state) as Rec
    T.same('L1', '輸了停在三選一（pending = lost），戰役還在、委託還在', ['lost', 3], [v.pending, readRun(g.state)?.stage], 'COMMISSIONS 2.3「決定性的一場沒贏改成三選一」；OPINION 6')
    T.line(`- 三選一的畫面資料：${short({ pending: v.pending, lost: v.lost, outcome: v.outcome, options: v.options }, 500)}`)
    T.same('L2', '三選一之前還沒有失敗的後果（沒有 commission.finish 與 fixer.payout）', [false, false], [lost.some((r) => r.action === 'commission.finish'), lost.some((r) => r.action === 'fixer.payout')], 'OPINION 6「不直接交回，先讓玩家三選一」')
    const snap = JSON.stringify(g.state)
    T.line(`- 狀態快照長度（回退比對用）：${snap.length}`)
    const back = await T.step('9 選「回到這個階段開始」', () => opinionPlay(g, { lost: 'back' }).reports)
    T.line(`- 報告順序：${back.map((r) => `${r.action}${r.retracted ? '(收回)' : ''}`).join(' → ')}`)
    T.same('L3', '回到階段開始：委託還在、停在第三階段選面、輿論戰沒了', [3, 'face', false], [readRun(g.state)?.stage, readRun(g.state)?.step, (opinionView(k, g.state) as Rec).active], 'COMMISSIONS 2.3「回到這個階段開始」')
    T.line(`- 回到之後：敵對值 ${h0} → ${meter('hostility', 'f_gang')}；警戒 ${alertBefore} → ${meter('alert', 'tw_hive')}`)
    T.head('再玩一次第三階段，這次接受結果')
    await T.step('10 選輿論面', () => chooseFace(k, g.state, 'opinion'))
    await T.step('11 選分支', () => chooseBranch(k, g.state, 'assault'))
    const acc = await T.step('12 打到輸並接受', () => opinionPlay(g, { lost: 'accept' }).reports)
    const acts = acc.map((r) => r.action ?? '')
    T.line(`- 報告順序：${acts.join(' → ')}`)
    const tail = acts.filter((a) => ['opinion.accept', 'opinion.end', 'commission.milestone', 'commission.finish', 'fixer.payout', 'rewind', 'defeat.entry'].includes(a))
    T.line(`- 收尾的報告：${tail.join(' → ')}`)
    const fin = acc.find((r) => r.action === 'fixer.payout')
    T.line(`- fixer.payout：${fin ? fin.changes.map((c) => short(c, 220)).join('；') : '（沒有）'}`)
    T.line(`- 失敗之後：委託 ${readRun(g.state) ? '還在' : '清掉'}；敵對值 ${h0} → ${meter('hostility', 'f_gang')}；信譽 ${rep0} → ${meter('rep')}；現金 ${g.state.money.cash}`)
    const failed = (g.state.ext.fixer as Rec)?.jobs ? short(Object.values((g.state.ext.fixer as Rec).jobs).map((j: any) => ({ id: j.id, status: j.status })), 200) : '?'
    T.line(`- 中間人的帳上：${failed}`)
    T.same('L4', '接受結果 = 委託失敗：沒有 fixer.payout 的現金入帳、信譽 −3（街頭信譽最低 0，所以從 0 起算停在 0）', [true, Math.max(0, rep0 - 3)], [!(fin?.changes ?? []).some((c) => c.op === 'cash' && (c.delta as number) > 0), meter('rep')], 'COMMISSIONS 8「做砸 −3」；FIXER 第 2 節④（失敗只扣信譽）')
    T.write(process.env.PROBE_OUT_LOSE, `探針紀錄：輿論委託打輸（${new Date().toISOString().slice(0, 10)}）`, ['腳本：`engine/tests/probe/opinion-commission.probe.test.ts` 第二個 describe（`PROBE_OUT_LOSE=<檔案>`）。', '情境：`OPINION_SETUPS.commission({ lose: true })`（最後一階段對手強度 3、追擊）。', ''])
    if (T.mismatches.length) console.log(`探針發現 ${T.mismatches.length} 處和規格不一致：\n${T.mismatches.join('\n')}`)
  })
})

// ---- 自己做的兩件委託：第一階段輸（非最後階段）、最後一階段被收買 ----
const STRONG = { id: 'pr_probe_strong', name: '很強的公關', faction: 'f_corp', strength: 3, start: 'opposite', cell_priority: {}, actions: [{ do: 'chase', when: 'always' }, { do: 'release', when: 'always' }, { do: 'release', when: 'always' }, { do: 'release', when: 'always' }] }
const mk = (id: string, first: Rec, last: Rec): Rec => {
  const c = structuredClone(OP_COMMISSION) as Rec
  c.id = id
  c.stages[0].faces.opinion.opponent = first
  c.stages[2].faces.opinion.opponent = last
  return c
}
const mkLinked = (): Rec => {
  const c = mk('cm_probe_c3', { id: 'pr_probe_idle3', name: '不動', faction: 'f_gang', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] }, { id: 'pr_probe_idle4', name: '不動', faction: 'f_gang', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] })
  c.links = { op_major: { type: 'open', name: '大勝的餘威' }, op_minor: { type: 'open', name: '小勝的口碑' } }
  c.opinion_setup.from_links = [{ link: 'op_major', voice: 3 }, { link: 'op_minor', voice: 1 }]
  c.opinion_setup.base = { voice: 0 }
  return c
}
const PROBE_COMMISSIONS = [mkLinked(), mk('cm_probe_c1', STRONG, OP_FOE_HARD), mk('cm_probe_c2', { ...STRONG, strength: 1, actions: [{ do: 'release', when: 'round > 99' }] }, { ...OP_FOE_HARD, id: 'pr_probe_bribe' })]
const PROBE_OFFER: Feature = {
  id: 'probe_offer',
  install(k) {
    k.hooks.on('fixer.offers', 'probe_offer', ({ fixer }) => {
      if ((fixer as { id?: string }).id !== FIXER) return []
      return PROBE_COMMISSIONS.map((c) => ({ id: `of_${c.id}`, commission: structuredClone(c) as never, title: '探針的輿論委託', brief: '探針。', reward: 800, unknowns: [], min_rep: 0 }))
    })
  },
}

describe('探針：輿論委託的非最後階段輸、最後一階段被收買', () => {
  it('警戒、敵對值、好感、公信力的增減與報告順序和規格對得上', async () => {
    for (const which of ['c1', 'c2', 'c3'] as const) {
      const t = libraryGame({ seed: 6, noGear: false, content: [{ id: 'probe_pack', content: { commission: PROBE_COMMISSIONS as never[] } } as never], features: [PROBE_OFFER] })
      const g = t.game
      const k = g.k
      standAt(g, 'tw_market', 'E1')
      g.commit(accept(k, g.state, { id: `of_cm_probe_${which}`, fixer: FIXER }, { pay: 'cash' }))
      const T = tracer(g, () => {
        const run = readRun(g.state)
        return `委託 ${run ? `階段 ${run.stage}／${run.step}` : '（沒有在跑）'}｜警戒 ${run ? (run as Rec).alert : '—'}｜現金 ${g.state.money.cash}`
      })
      const meter = (kind: string, key?: string): number => meterOf(k, g.state, kind, key)
      const job = latestJob(g.state)!
      const h = { corp: meter('hostility', 'f_corp'), gang: meter('hostility', 'f_gang'), favor: meter('favor', 'f_corp'), cred: meter('credibility'), rep: meter('rep') }
      await T.step('1 出發', () => go(k, g.state, job.id))
      await T.step('2 第一階段輿論', () => chooseFace(k, g.state, 'opinion'))
      await T.step('3 分支', () => chooseBranch(k, g.state, 'assault'))
      if (which === 'c3') {
        T.head('C3：第一階段的短戰贏了，連動換成最後一戰的開場聲量（COMMISSIONS 2.3、OPINION 4.5、6）')
        await T.step('4 第一階段短戰打完', () => opinionPlay(g).reports)
        const run = readRun(g.state) as Rec
        const outcome1 = (run.opinion as Rec[])[0]?.outcome
        T.line(`- 第一階段的結果：${outcome1}；拿到的連動：${short(run.links)}`)
        await T.step('5 現實階段', () => playStage(g))
        await T.step('6 第三階段輿論', () => chooseFace(k, g.state, 'opinion'))
        const rs3 = await T.step('7 分支（開輿論戰）', () => chooseBranch(k, g.state, 'assault'))
        const st = rs3.find((x) => x.action === 'opinion.start')!
        const war = (g.state.ext.opinion as Rec).war
        T.line(`- 最後一戰開場：聲量 ${short(war.you?.voice ?? war.voice)}；setup 的 links：${short((st.timeline[0]?.data as Rec)?.links ?? war.links)}；war 的鍵：${Object.keys(war).join('、')}`)
        const want = outcome1 === 'major' ? 3 : outcome1 === 'minor' ? 1 : 0
        const voice0 = ((g.state.ext.opinion as Rec).war.voice as Rec).you as number
        T.same('C3a', `第一階段 ${outcome1}：連動 ${outcome1 === 'major' ? 'op_major' : 'op_minor'} 讓最後一戰開場聲量 +${want}（基底 0）`, want, voice0, 'OPINION 4.5「開場的聲量」、6「進來的」；COMMISSIONS 2.3')
      } else if (which === 'c1') {
        T.head('C1：第一階段（非最後階段）輸了')
        const r1 = await T.step('4 打到輸', () => opinionPlay(g, { lost: 'stop' }).reports)
        T.line(`- 報告順序：${r1.map((r) => r.action).join(' → ')}`)
        const pend = (opinionView(k, g.state) as Rec).pending
        T.line(`- 打完後的畫面 pending：${short(pend)}；委託：${short({ stage: readRun(g.state)?.stage, step: readRun(g.state)?.step })}`)
        if (pend === 'lost') {
          T.mismatch('COM-2.3', `COMMISSIONS 2.3「非最後階段的輿論戰輸了，…接著走里程碑」、「決定性的一場沒贏改成三選一」：非最後階段輸了卻停在三選一（pending = lost）`)
        }
        T.same('C1a', '非最後階段輸了：警戒 +10（op_lost_alert）、目標勢力敵對值 +3（op_lost_hostility）、接著走里程碑', [10, 3, true], [(readRun(g.state) as Rec)?.alert, meter('hostility', 'f_gang') - h.gang, r1.some((r) => r.action === 'commission.milestone')], 'COMMISSIONS 2.3「沒贏的後果」')
        T.same('C1b', '對手勢力（foe.faction = f_corp）另加敵對值 +3（op_enemy_hostility）', 3, meter('hostility', 'f_corp') - h.corp, 'COMMISSIONS 2.3「對手勢力另加敵對值 +3（op_enemy_hostility）」')
        T.line(`- 非最後階段輸了之後：run ${short({ stage: readRun(g.state)?.stage, step: readRun(g.state)?.step, done: (readRun(g.state) as Rec)?.done, alert: (readRun(g.state) as Rec)?.alert, peak: (readRun(g.state) as Rec)?.peak, opinion: (readRun(g.state) as Rec)?.opinion }, 400)}`)
      } else {
        T.head('C2：最後一階段對手開價收買，接受')
        await T.step('4 第一階段（對手不動）打完', () => opinionPlay(g).reports)
        await T.step('5 現實階段', () => playStage(g))
        await T.step('6 第三階段輿論', () => chooseFace(k, g.state, 'opinion'))
        await T.step('7 分支', () => chooseBranch(k, g.state, 'assault'))
        const r = await T.step('8 打到收買出現（拒絕以外：接受）', () => opinionPlay(g, { bribe: 'accept' }).reports)
        const acts = r.map((x) => x.action ?? '')
        T.line(`- 報告順序：${acts.join(' → ')}`)
        const bribe = r.find((x) => x.changes.some((c) => c.op === 'cash' && (c.delta as number) > 0 && x.action?.includes('bribe')))
        T.line(`- 收買那一份：${bribe ? `${bribe.action}：${bribe.changes.map((c) => short(c, 200)).join('；')}` : '（找不到含 bribe 的報告）'}`)
        T.line(`- 收買後：委託 ${readRun(g.state) ? '還在' : '清掉'}；公信力 ${h.cred} → ${meter('credibility')}；委託人好感 ${h.favor} → ${meter('favor', 'f_corp')}；現金 ${g.state.money.cash}；rep ${h.rep} → ${meter('rep')}`)
        T.same('C2a', '接受收買的公信力 −5、委託人好感 −5（op_bribe_favor）；委託失敗、回到入口', [-5, -5, true], [meter('credibility') - h.cred, meter('favor', 'f_corp') - h.favor, readRun(g.state) === null], 'OPINION 6「收買」；COMMISSIONS 2.3（op_bribe_favor）')
        T.same('C2b', '收買不給街頭信譽（V54）、失敗扣信譽也不超過 0', true, meter('rep') <= h.rep + 0, 'ADR 0020 V54；COMMISSIONS 8')
        void answerBribe; void acceptLoss
      }
      T.write(process.env[`PROBE_OUT_${which.toUpperCase()}`], `探針紀錄：輿論委託 ${which}（${new Date().toISOString().slice(0, 10)}）`, [`腳本：\`engine/tests/probe/opinion-commission.probe.test.ts\` 第三個 describe（\`PROBE_OUT_${which.toUpperCase()}=<檔案>\`）。`, ''])
      if (T.mismatches.length) console.log(`探針（${which}）發現 ${T.mismatches.length} 處和規格不一致：\n${T.mismatches.join('\n')}`)
    }
  })
})
