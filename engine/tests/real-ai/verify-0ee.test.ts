// 0s 重驗 0ee（閘門掃描「照常過」的選項字改成通用、短，不列物品名；規則不變：沒收、敵對值上升、這次過不了。dev/work/0ee-scan-proceed-text.md）。
// 真 AI（Haiku，kit 預設）。
// 一、照玩家的路：車族（nomad）開新局，建角買出身建議的裝備（泵動霰彈槍・巷，許可類、沒有執照），出門；
//     放到冠冕中央站（標明的繞過：地點），刷卡上地鐵紅線 → 閘門掃描事件 → 看選項字（eventView 與 scanView）→ 選「照常過」→ 看結果。
// 二、有勢力在看的點（正式世界的閘門目前都沒有勢力）：用 g.launch('scan') 直接開一次掃橋（標明的繞過），勢力 kaleido、強度 2，
//     身上一樣帶霰彈槍，看選項字有沒有「敵對值上升」、選了之後敵對值有沒有上升、東西有沒有被沒收。
// 輸出：dev/reports/0s-verify/0ee.md；帳本 dev/reports/0s-runs/verify-0ee.md。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { buildCreationReport } from '../../src/features/creation'
import { exitBlock, exitDraft } from '../../src/features/home'
import { chooseOption, eventView } from '../../src/features/director'
import { hostilityView, scanView } from '../../src/features/security'
import { advance, alight, board as boardRide, boardBlock, wait } from '../../src/features/transit'
import { stationHere, stationsOf, transitOf } from '../../src/features/transit/model'
import { introView, skipIntro } from '../../src/features/quest'
import { leaveFacility, worldView } from '../../src/features/world'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player } from './player'

const OUT = '../dev/reports/0s-verify/'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

const GUN = /霰彈|泵動|shotgun/
const FACTION_NAMES = /萬華鏡|kaleido/

describe.skipIf(!HAS_KEY)('0s 重驗 0ee', () => {
  it('0ee', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const bad: string[] = []
    const g0 = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
    const g = g0
    const P = new Player(g, ledger)
    try {
    g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'nomad')) })
    await g.textsIdle()
    const guns = () => g.state.inventory.filter((x) => /shotgun/.test(x.id)).map((x) => `${x.id}×${x.qty}`).join('、') || '（沒有）'
    const allGear = () => JSON.stringify(g.state.inventory.map((x) => x.id))
    out.push(`- 開局（車族）身上的霰彈槍：${guns()}；身分 ${String((g.state as unknown as { pc?: { status?: string } }).pc?.status ?? '?')}`)
    // 出門、略過出身線
    const eb = exitBlock(g.k, g.state)
    if (!eb) await P.narrate(() => exitDraft(g.k, g.state), '出門')
    while (introView(g.k, g.state)) await P.narrate(() => skipIntro(g.k, g.state), '現在不管')
    await P.clear()

    const show = (label: string) => {
      const ev = eventView(g.k, g.state)
      const sv = scanView(g.k, g.state)
      out.push(`- ${label}：事件 ${ev?.event ?? '（沒有）'}`)
      if (ev) {
        out.push(`  - 事件正文：${ev.text.replace(/\s+/g, ' ').slice(0, 200)}`)
        for (const o of ev.options) out.push(`  - 事件選項 ${o.id}：「${o.text}」${o.locked ? `（鎖：${o.locked}）` : ''}`)
      }
      if (sv) {
        out.push(`  - 掃橋框：${sv.name}，強度 ${sv.strength}，勢力 ${sv.faction ? sv.faction.name : '（沒有）'}；身上掃到 ${sv.carried.map((c) => `${c.name}（${c.legal}${c.seized ? '，沒收' : ''}）`).join('、') || '（沒有）'}`)
        for (const o of sv.options) out.push(`  - 掃橋框選項 ${o.id}：「${o.text}」`)
      }
      const pe = ev?.options.find((o) => o.id === 'proceed')?.text
      const ps = sv?.options.find((o) => o.id === 'proceed')?.text
      return { ev, pe, ps }
    }
    const judge = (label: string, pe: string | undefined, ps: string | undefined, want: string) => {
      const len = Array.from(pe ?? '').length
      const checks: Array<[string, boolean]> = [
        [`選項字是「${want}」`, pe === want],
        ['事件與掃橋框同一句', pe === ps],
        ['不含物品名', !GUN.test(pe ?? '')],
        ['不含勢力名', !FACTION_NAMES.test(pe ?? '')],
        ['不寫「過不了」', !(pe ?? '').includes('過不了')],
        [`長度 ${len} ≤ 24`, len <= 24],
      ]
      for (const [n, ok] of checks) { out.push(`  - ${ok ? '✔' : '✘'} ${label}：${n}`); if (!ok) bad.push(`${label}：${n}（實際「${pe}」）`) }
    }

    // ---- 一、冠冕中央站，地鐵紅線 ----
    out.push('', '## 一、冠冕中央站閘門（地鐵紅線）', '')
    // 照玩家的路：走到舊港碼頭站，搭櫻線到冠冕中央（碼頭站沒有掃描），在冠冕中央下車
    await P.goBlock('b_oldport_pier')
    const pier = stationsOf(g.k).find((x) => x.block === 'b_oldport_pier')
    if (pier?.at && !stationHere(g.k, g.state)) await P.walkOrOpen(pier.at, '舊港碼頭站')
    await P.clear()
    out.push(`- 走到舊港碼頭站：${stationHere(g.k, g.state)?.block ?? '（不在站上）'}`)
    const pay0 = boardBlock(g.k, g.state, { line: 'tl_metro_sakura', pay: 'cred', dest: 'crown_central' }) === null ? 'cred' : 'cash'
    const sb = await P.narrate(() => boardRide(g.k, g.state, { line: 'tl_metro_sakura', pay: pay0, dest: 'crown_central' } as never), '碼頭站上車')
    out.push(`- 碼頭站上車：${sb.map((r) => `${r.action}｜${r.outcome?.summary ?? ''}`).join('；').slice(0, 200)}`)
    await P.clear()
    if (transitOf(g.state).trip) {
      await P.narrate(() => wait(g.k, g.state), '等車'); await P.clear()
      for (let i = 0; i < 12 && transitOf(g.state).trip; i++) {
        let rs
        try { rs = await P.narrate(() => advance(g.k, g.state), '坐一站') } catch (e) { out.push(`- 坐車被擋：${(e as Error).message}`); break }
        await P.clear()
        if (rs.some((x) => (x.outcome?.summary ?? '').includes('這是你要去的那一站'))) { await P.narrate(() => alight(g.k, g.state), '下車'); await P.clear(); break }
      }
    }
    out.push(`- 下車後：${g.state.location.block}；站上 ${stationHere(g.k, g.state)?.block ?? '否'}`)
    // 冠冕中央的紅線月台是 F10（櫻線下車在 F11）：出站、走到 F10
    const st = stationsOf(g.k).find((x) => x.block === 'b_crown_plaza' && x.lines.some((l) => l.line === 'tl_metro_red'))
    if (st?.at && g.state.location.facility !== st.at) {
      if (worldView(g.k, g.state).room) await P.narrate(() => leaveFacility(g.k, g.state), '出站')
      const ok = await P.walkOrOpen(st.at, '冠冕中央站紅線月台')
      out.push(`- 走到紅線月台（${st.at}）：${ok ? '到了' : '沒走到'}`)
    }
    await P.clear()
    out.push(`- 冠冕中央站上：${stationHere(g.k, g.state)?.block ?? '（不在站上）'}`)
    const dest = 'k42_upper'
    const blk = boardBlock(g.k, g.state, { line: 'tl_metro_red', pay: 'cred', dest })
    const blkCash = boardBlock(g.k, g.state, { line: 'tl_metro_red', pay: 'cash', dest })
    const pay = blk === null ? 'cred' : 'cash'
    out.push(`- 上車擋不擋：刷帳戶 ${blk ?? '可以'}；現金 ${blkCash ?? '可以'}（用 ${pay}）`)
    const atGate = g.save()
    const before = { money: JSON.stringify(g.state.money), gun: guns() }
    const rb = await P.narrate(() => boardRide(g.k, g.state, { line: 'tl_metro_red', pay, dest } as never), '刷卡上車')
    for (const r of rb) out.push(`  - ${r.action}｜${r.outcome?.result}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}`)
    await g.textsIdle()
    const a = show('刷卡之後')
    judge('冠冕中央站', a.pe, a.ps, '照常過（沒收違禁品）')
    if (a.ev && a.pe) {
      const locked = a.ev.options.find((o) => o.id === 'proceed')?.locked
      if (locked) { out.push(`  - ✘ 照常過被鎖：${locked}`); bad.push(`冠冕中央站：照常過被鎖（${locked}）`) } else {
        const rs = await P.narrate(() => chooseOption(g.k, g.state, 'proceed'), '照常過')
        for (const r of rs) out.push(`  - 選照常過：${r.action}｜${r.outcome?.result}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}${proseOf(r) ? `｜正文：${proseOf(r).replace(/\s+/g, ' ').slice(0, 700)}` : ''}`)
        await g.textsIdle()
        const tripOn = !!transitOf(g.state).trip
        const after = { money: JSON.stringify(g.state.money), gun: guns() }
        out.push(`  - 結果：霰彈槍 ${before.gun} → ${after.gun}；這一趟開始了：${tripOn ? '是' : '否'}；錢 ${before.money} → ${after.money}；還在站上：${stationHere(g.k, g.state)?.block ?? '否'}；事件還開著：${eventView(g.k, g.state) ? '是' : '否'}`)
        const r1: Array<[string, boolean]> = [['霰彈槍被沒收', after.gun === '（沒有）' && before.gun !== '（沒有）'], ['這次沒過（沒有開始這一趟）', !tripOn], ['車資沒扣', before.money === after.money]]
        for (const [n, ok] of r1) { out.push(`  - ${ok ? '✔' : '✘'} 規則：${n}`); if (!ok) bad.push(`冠冕中央站：${n}`) }
        // 再刷一次：東西沒了，應該能過
        const rb2 = await P.narrate(() => boardRide(g.k, g.state, { line: 'tl_metro_red', pay, dest } as never), '再刷卡')
        for (const r of rb2) out.push(`  - 再刷卡：${r.action}｜${r.outcome?.result}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}`)
        const b2 = show('再刷卡之後')
        out.push(`  - 再刷卡之後這一趟開始了：${transitOf(g.state).trip ? '是' : '否'}${b2.ev ? `（又開了事件，照常過的字：「${b2.pe}」）` : ''}`)
      }
    }
    await P.clear()
    out.push(`- 背包：${allGear().slice(0, 300)}`)

    // ---- 二、有勢力在看的點（繞過：直接開掃橋）----
    out.push('', '## 二、有勢力在看的點（繞過：g.launch 掃橋，勢力 kaleido、強度 2）', '')
    { const err = g.load(atGate); if (err) throw new Error(`讀不回閘門前的存檔：${err}`) }
    out.push(`- （繞過）讀回刷卡前的存檔（霰彈槍還在、站在紅線月台）：${guns()}`)
    const hostBefore = hostilityView(g.k, g.state).find((h) => h.faction === 'kaleido')?.value ?? 0
    const gunBefore = guns()
    let launched = true
    try {
      const rl = g.launch('scan', { point: 'test_kaleido_gate', name: '萬華鏡大樓的入口', strength: 2, faction: 'kaleido' } as never, { by: 'test', ref: 'verify_0ee', ext: {} } as never)
      for (const r of rl) out.push(`  - 開掃橋：${r.action}｜${r.outcome?.result}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}`)
    } catch (e) { launched = false; out.push(`- ✘ 開不了掃橋：${(e as Error).message}`); bad.push(`有勢力：開不了掃橋（${(e as Error).message}）`) }
    await g.textsIdle()
    if (launched) {
      const c = show('開掃橋之後')
      judge('有勢力的點', c.pe, c.ps, '照常過（沒收違禁品、敵對值上升）')
      if (c.ev && c.pe && !c.ev.options.find((o) => o.id === 'proceed')?.locked) {
        const rs = await P.narrate(() => chooseOption(g.k, g.state, 'proceed'), '照常過（有勢力）')
        for (const r of rs) out.push(`  - 選照常過：${r.action}｜${r.outcome?.result}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}${proseOf(r) ? `｜正文：${proseOf(r).replace(/\s+/g, ' ').slice(0, 700)}` : ''}`)
        await g.textsIdle()
        const hostAfter = hostilityView(g.k, g.state).find((h) => h.faction === 'kaleido')?.value ?? 0
        const passed = JSON.stringify(rs.map((r) => (r as unknown as { data?: unknown }).data ?? null)).match(/"passed":(true|false)/)?.[1] ?? '（報告上沒有 passed）'
        out.push(`  - 報告上的 passed：${passed}；選完之後事件還開著：${eventView(g.k, g.state) ? '是' : '否'}`)
        const end = rs.flatMap((r) => (r.timeline ?? []) as Array<{ tag?: string; data?: unknown }>).find((t) => String(t.tag ?? '').includes('activity.end'))
        out.push(`  - 結果：霰彈槍 ${gunBefore} → ${guns()}；萬華鏡敵對值 ${hostBefore} → ${hostAfter}${end ? `；activity.end ${JSON.stringify(end.data).slice(0, 160)}` : ''}`)
        const r2: Array<[string, boolean]> = [['霰彈槍被沒收', guns() === '（沒有）'], ['敵對值上升', hostAfter > hostBefore]]
        for (const [n, ok] of r2) { out.push(`  - ${ok ? '✔' : '✘'} 規則：${n}`); if (!ok) bad.push(`有勢力：${n}`) }
      }
    }
    await P.clear()

    } catch (e) { out.push(`- ✘ 中斷：${(e as Error).message}`, `- 位置：${JSON.stringify(g.state.location)}；格子 ${JSON.stringify(g.state.maps?.at ?? null)}`, ...P.notes.slice(-15).map((x) => `- 註：${x}`)); bad.push(`中斷：${(e as Error).message}`) }
    for (const f of P.findings) out.push(`- 發現（${f.kind}）：${f.text}`)
    const t = ledger.totals()
    const md = ['# 0s 重驗 0ee（自動輸出）', '', `自動產生（tests/real-ai/verify-0ee.test.ts；${new Date().toISOString()}）。讀回閘門前的存檔、直接開掃橋是標明的繞過。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(4)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, `- ✘ 的項目：${bad.length ? bad.join('；') : '（沒有）'}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0ee.auto.md`, md)
    writeLedger('verify-0ee', ledger, { title: '0s 重驗 0ee 帳本' })
    expect(leaks(md)).toBe(false)
  }, 30 * 60 * 1000)
})
