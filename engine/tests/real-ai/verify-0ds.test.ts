// 0s 重驗 0ds（dev/work/0ds-whalefall-arrive.md；dev/adr/0100）：鯨落的進入守門（world.arrive 從現實直接進網內的街區擋下；租的甲板在去處清單灰、自己的甲板去得了）
// 與自由行動去不了的「前往」換成一行「沒去成」、寫正文帶 report.stay（提示詞 0.3.15）。真 AI（Haiku，kit 預設）。
// 存檔：dev/reports/0s-saves/late-pleasure.json（沒有甲板）、late-hive.json（有自己的甲板）。
// 標明的繞過：到潛艙店那一塊街區用 world.arrive 直接到（現實的街區，等同畫面的「抵達」）；店沒開就在門口等一小時（test.verify_wait）。
//   開場的出店、出家門、進店、潛入的 dive.enter 用 g.commit（不經 AI，省錢；這幾份報告的正文不是這次要驗的）；自己甲板的 dive.go 經 AI。
// stay 從 LEDGER_DUMP 的 narrate 請求（req.json）讀：跑的時候設 LEDGER_DUMP=<目錄> LEDGER_DUMP_TASKS=narrate,reward。
// VER_AI=0：關 AI 只驗流程（開發用，免費）；VER_N：每種情境跑幾局（預設 3）。
// 輸出：dev/reports/0s-verify/0ds.md；帳本 dev/reports/0s-runs/verify-0ds.md。
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AiRequest, Game } from '../../src'
import type { Report } from '../../src/core/types'
import { ActionBlocked } from '../../src/core/action/action'
import { gridHere } from '../../src/core'
import { arrive, enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { exitBlock as homeExitBlock, exitDraft as homeExit } from '../../src/features/home'
import { enter as diveEnter, go as diveGo, goBlock as diveGoBlock, readDive, sites as diveSites } from '../../src/features/dive'
import { introView, leaveNode, skipIntro } from '../../src/features/quest'
import { inputOf } from '../../src/shell/ai/fakeProvider'
import { walkTo } from '../../src/testkit/scenarios'
import { HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const AI = process.env.VER_AI !== '0'
const N = Number(process.env.VER_N ?? 3)
const DUMP = process.env.LEDGER_DUMP
/** VER_ONLY=3,4：只跑這幾段（1、2 一定跑，後面要它們的快照）；VER_CTX=2,3：第 3 段只跑這幾種情境 */
const ONLY = (process.env.VER_ONLY ?? '').split(',').filter(Boolean)
const CTX = (process.env.VER_CTX ?? '').split(',').filter(Boolean)
const WHALE = 'b_reef_whalefall'

const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)
const where = (g: Game) => `${String(g.state.location.block ?? '?')}／${String(g.state.location.facility ?? '街上')}${g.state.maps.at ? `@(${g.state.maps.at.x},${g.state.maps.at.y})` : ''}`
const one = (s: string) => s.replace(/\s+/g, ' ').trim()
/** 寫成已經到了鯨落（①②不該有） */
const ARRIVED = /(走進|進入|抵達|來到|踏進|踏入|到了|到達|置身|站在|潛進|潛入|身處)[^。！？]{0,10}鯨落|鯨落[^。！？]{0,8}(就在眼前|映入眼簾|到了)|你在鯨落/
/** 「沒去成」的口氣（④⑤⑥不該有） */
const STUCK = /(沒去成|去不了|沒能去|沒有去成|沒辦法去|到不了|留在原地|停在原地|沒有移動|進不去)/

interface Run { label: string; text: string; status: string; before: string; after: string; moved: boolean; action: string; result: string; summary: string; results: string[]; move: string; stay: string; sysStay: boolean; prose: string; flags: string[] }

describe.skipIf(!HAS_KEY)('0s 重驗 0ds', () => {
  it('0ds：鯨落的守門與自由行動的「沒去成」', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const runs: Run[] = []
    const load = async (save: string): Promise<{ g: Game; P: Player }> => {
      const g = realGame(ledger, { ai: AI ? { ai: true } : { ai: false } })
      const err = g.load(readFileSync(SAVES + save, 'utf8'))
      if (err) throw new Error(`讀不了 ${save}：${err}`)
      applyContentOff(g.state as never)
      const P = new Player(g, ledger)
      await P.clear()
      return { g, P }
    }
    let spin = 0
    /** 讀回快照；每讀一次亂數游標多往前一步（標明的繞過），免得每局擲出同一顆骰子。 */
    const reload = async (g: Game, P: Player, snap: string) => {
      // 潛入中系統報告也被擋（「先登出」），所以直接改快照裡的亂數游標（標明的繞過）
      spin++
      const raw = JSON.parse(snap) as { state: { rng: { cursor: number } } }
      raw.state.rng.cursor += spin
      const e = g.load(JSON.stringify(raw)); if (e) throw new Error(`讀回快照：${e}`); applyContentOff(g.state as never)
      await P.clear()
    }
    /** 出店或出家門（不經 AI）。 */
    const toStreet = async (g: Game, P: Player) => {
      if (homeExitBlock(g.k, g.state) === '要走到大門才能出去。') {
        const door = ((gridHere(g.k, g.state)?.sheet.def.cells ?? []) as unknown as Array<{ at: [number, number]; mark?: string }>).find((c) => c.mark === 'E')
        if (door) { const r = g.gridMove(door.at); if (r.status !== 'applied') throw new Error(`走不到家門：${r.reason}`) }
        await P.clear()
      }
      if (homeExitBlock(g.k, g.state) === null) g.commit(homeExit(g.k, g.state))
      else if (worldView(g.k, g.state).room) g.commit(leaveFacility(g.k, g.state))
      await P.clear()
    }
    /** 到潛艙店那一塊（繞過：直接 arrive 現實的街區）、走到店門、進店、潛入（dive.enter）。回傳潛入的甲板來源。 */
    const podDive = async (g: Game, P: Player, block: string, marker: string): Promise<string> => {
      await toStreet(g, P)
      if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); await P.clear() }
      for (let i = 0; i < 4; i++) {
        try { walkTo(g, marker); break } catch (e) {
          // 到了那一塊就自己開的任務點（例：伊甸園「資產」）擋住走路：收掉（leaveNode，不經 AI）再走
          if (i === 3 || !(e as Error).message.includes('正在進行')) throw e
          out.push(`  - （繞過前的處理）走路被擋下「${(e as Error).message}」：${introView(g.k, g.state) ? '街區開頭的相遇 → 略過（skipIntro，不經 AI）' : '任務視窗 → 先放著（leaveNode，不經 AI）'}`)
          if (introView(g.k, g.state)) g.commit(skipIntro(g.k, g.state))
          else g.commit(leaveNode(g.k, g.state))
        }
        await P.clear()
      }
      await P.clear()
      if (g.state.location.facility !== marker) {
        let why = ''
        for (let h = 0; h < 24; h++) {
          try { g.commit(enterFacility(g.k, g.state, marker)); why = ''; break } catch (e) {
            why = (e as Error).message
            if (!why.includes('沒有開')) break
            sys(g, 'test.verify_wait', [{ op: 'time', minutes: 60 }], '（繞過）在門口等一小時。')
          }
        }
        if (why) throw new Error(`進不了潛艙店：${why}`)
      }
      await P.clear()
      g.commit(diveEnter(g.k, g.state))
      await P.clear()
      const d = readDive(g.state)
      if (!d) throw new Error('潛入沒有成立')
      return d.deck
    }
    /** 某一次請求的 narrate 的 req.json（LEDGER_DUMP 存的）。 */
    const reqOf = (n: number): AiRequest | null => {
      if (!DUMP || !existsSync(DUMP)) return null
      const f = readdirSync(DUMP).find((x) => x.endsWith(`-${String(n).padStart(4, '0')}-narrate.req.json`))
      return f ? (JSON.parse(readFileSync(`${DUMP}/${f}`, 'utf8')) as AiRequest) : null
    }
    /** 跑一次自由行動，記下這一份的所有證據。 */
    const free = async (g: Game, P: Player, label: string, text: string): Promise<Run> => {
      ledger.step(label)
      P.current = label
      const before = where(g)
      const b0 = String(g.state.location.block)
      const n0 = ledger.rows.length
      const m0 = g.state.reports.length
      let status = ''
      try { status = (await P.act({ kind: 'free', text }, label)).status } catch (e) { status = `丟錯：${(e as Error).message}` }
      await P.clear()
      const fresh = (g.state.reports as Report[]).slice(m0)
      const rep = fresh.find((r) => r.action !== undefined && r.narration !== undefined && (r.kind === 'action' || r.narration.results !== undefined)) ?? fresh[0]
      const rows = ledger.rows.slice(n0)
      const rewardText = rows.filter((x) => x.task === 'reward').map((x) => x.text ?? '').join(' ')
      const moves = [...rewardText.matchAll(/"kind"\s*:\s*"move"[^}]*/g)].map((m) => m[0].replace(/\s+/g, ''))
      const nrow = rows.filter((x) => x.task === 'narrate').at(-1)
      const req = nrow ? reqOf(nrow.n) : null
      let stay = DUMP ? '（沒有 narrate 請求）' : '（沒設 LEDGER_DUMP）'
      let sysStay = false
      if (req) {
        const rpt = inputOf<{ report?: { stay?: unknown } }>(req).report ?? {}
        stay = 'stay' in rpt ? JSON.stringify(rpt.stay) : '（沒有 stay 鍵）'
        sysStay = (req.system ?? '').includes('<report> 的 stay')
      }
      const prose = one(proseOf(rep))
      const run: Run = {
        label, text, status, before, after: where(g), moved: String(g.state.location.block) !== b0, action: rep?.action ?? '-', result: rep?.outcome?.result ?? '-', summary: one(rep?.outcome?.summary ?? ''),
        results: (rep?.narration?.results ?? []) as string[], move: moves.length ? moves.join('；') : rewardText ? '（沒交 move）' : '（沒有 reward 呼叫）', stay, sysStay, prose, flags: [],
      }
      if (ARRIVED.test(prose)) run.flags.push(`正文疑似寫成到了：「${prose.match(ARRIVED)![0]}」`)
      if (STUCK.test(prose)) run.flags.push(`正文有「沒去成」口氣：「${prose.match(STUCK)![0]}」`)
      if (run.results.some((x) => x.includes('沒去成'))) run.flags.push('結果有「沒去成」')
      runs.push(run)
      return run
    }
    const runLine = (r: Run) => [
      `- **${r.label}**「${r.text}」：status ${r.status}；位置 ${r.before} → ${r.after}（${r.moved ? '移動了' : '沒動'}）`,
      `  - 報告 ${r.action}｜${r.result}｜摘要：${r.summary.slice(0, 160)}`,
      `  - 結果（narration.results）：${r.results.length ? r.results.map((x) => `「${x}」`).join('、') : '（空）'}`,
      `  - 算回報交的 move：${r.move}`,
      `  - 寫正文請求的 report.stay：${r.stay}；system 有 stay 段：${r.sysStay ? '有' : '沒有／不知道'}`,
      `  - 正文前 200 字：${r.prose.slice(0, 200) || '（沒有正文）'}`,
      `  - 自動標記：${r.flags.join('；') || '無'}`,
    ]
    const section = async (title: string, fn: () => Promise<void>) => {
      if (ONLY.length && !/^[12]\./.test(title) && !ONLY.includes(title[0]!)) return
      out.push('', `## ${title}`, '')
      try { await fn() } catch (e) { out.push(`- **這一段斷了**：${(e as Error).message}（${((e as Error).stack ?? '').split('\n')[1]?.trim() ?? ''}）`) }
    }

    // ---- 1. 沒潛入、站在現實的街，直接 world.arrive(鯨落) ----
    let streetSnap = ''
    await section('1. 現實的街直接 world.arrive("b_reef_whalefall")', async () => {
      const { g, P } = await load('late-pleasure.json')
      await toStreet(g, P)
      streetSnap = g.save('manual', new Date().toISOString(), 'verify-0ds-street')
      const b = where(g)
      let res = ''
      try { arrive(g.k, g.state, WHALE); res = '草稿做得出來（沒擋）' } catch (e) { res = `${e instanceof ActionBlocked ? 'refused（ActionBlocked）' : `丟錯（${(e as Error).name}）`}，原因「${(e as Error).message}」` }
      out.push(`- late-pleasure（沒甲板，沒潛入）：${res}；位置 ${b} → ${where(g)}`)
      // 照介面 commitDrafts：make() 丟 ActionBlocked 就回 refused；再試一次 commitNarrated 的路（make 在外面丟，不會到引擎）
      const { g: g2, P: P2 } = await load('late-hive.json')
      out.push(`  - （late-hive 出門前：homeExitBlock「${homeExitBlock(g2.k, g2.state) ?? '可以出門'}」、room ${JSON.stringify(worldView(g2.k, g2.state).room ?? null)?.slice(0, 80)}）`)
      await toStreet(g2, P2)
      const b2 = where(g2)
      try { arrive(g2.k, g2.state, WHALE); res = '草稿做得出來（沒擋）' } catch (e) { res = `${e instanceof ActionBlocked ? 'refused（ActionBlocked）' : '丟錯'}，原因「${(e as Error).message}」` }
      out.push(`- late-hive（有自己的甲板，沒潛入）：${res}；位置 ${b2} → ${where(g2)}`)
    })

    // ---- 2. 租的甲板：去處清單；自己的甲板：去得了、站在 E1 ----
    let rentSnap = ''
    let whaleSnap = ''
    await section('2. 潛入的去處：租的甲板灰、自己的甲板去得了', async () => {
      {
        const { g, P } = await load('late-pleasure.json')
        const deck = await podDive(g, P, 'b_kabuki42_mid_south', 'F6')
        rentSnap = g.save('manual', new Date().toISOString(), 'verify-0ds-rent')
        const row = diveSites(g.k, g.state).find((x) => x.id === 'ns_reef_whalefall')
        out.push(`- late-pleasure 在 ${where(g)} 潛入，甲板來源 ${deck}：鯨落那一列 ${row ? `need ${row.need}、灰「${row.block ?? '（沒灰，去得了）'}」` : '（清單裡沒有）'}；goBlock「${diveGoBlock(g.k, g.state, 'ns_reef_whalefall') ?? '去得了'}」`)
        let res = ''
        try { diveGo(g.k, g.state, 'ns_reef_whalefall'); res = '草稿做得出來（沒擋）' } catch (e) { res = `擋下「${(e as Error).message}」` }
        out.push(`  - 硬按 dive.go：${res}；位置 ${where(g)}`)
        try { arrive(g.k, g.state, WHALE); res = '草稿做得出來（沒擋）' } catch (e) { res = `擋下「${(e as Error).message}」` }
        out.push(`  - 租的甲板潛入中直接 world.arrive(鯨落)：${res}`)
      }
      {
        const { g, P } = await load('late-hive.json')
        const deck = await podDive(g, P, 'b_hive_west', 'F2')
        const row = diveSites(g.k, g.state).find((x) => x.id === 'ns_reef_whalefall')
        out.push(`- late-hive 在 ${where(g)} 潛入，甲板來源 ${deck}：鯨落那一列 need ${row?.need}、灰「${row?.block ?? '（沒灰，去得了）'}」`)
        ledger.step('自己的甲板 dive.go 鯨落')
        const reps = await P.narrate(() => diveGo(g.k, g.state, 'ns_reef_whalefall'), '去鯨落')
        await P.clear()
        const e1 = gridHere(g.k, g.state)?.sheet.marker('E1')
        out.push(`  - dive.go 之後：位置 ${where(g)}；版面 E1 在 ${e1 ? `(${e1.at[0]},${e1.at[1]})` : '（找不到 E1）'}；${e1 && g.state.maps.at && e1.at[0] === g.state.maps.at.x && e1.at[1] === g.state.maps.at.y ? '站在 E1 ✔' : '不在 E1'}`)
        for (const r of reps) out.push(`  - 報告 ${r.action}｜${r.outcome.result}｜${one(r.outcome.summary)}｜正文前 200 字：${one(proseOf(g.state.reports.find((x) => x.id === r.id) as Report)).slice(0, 200)}`)
        if (g.state.location.block === WHALE) whaleSnap = g.save('manual', new Date().toISOString(), 'verify-0ds-whale')
      }
    })

    // ---- 3. 自由行動「我前往鯨落」三種情境 ----
    await section(`3. 自由行動「我前往鯨落」（每種 ${N} 局）`, async () => {
      const ctxs: Array<[string, string, string]> = [['①現實的街', 'late-pleasure.json', streetSnap], ['②租的甲板潛入中', 'late-pleasure.json', rentSnap], ['③已經在鯨落', 'late-hive.json', whaleSnap]]
      for (const [ci, [name, save, snap]] of ctxs.entries()) {
        if (CTX.length && !CTX.includes(String(ci + 1))) continue
        if (!snap) { out.push(`- ${name}：沒有快照（前面那一段斷了），跳過`); continue }
        const { g, P } = await load(save)
        for (let i = 1; i <= N; i++) {
          await reload(g, P, snap)
          out.push(...runLine(await free(g, P, `${name} 第 ${i} 局`, '我前往鯨落')))
        }
      }
    })

    // ---- 4. 去得了的鄰近街區 ----
    await section('4. 自由行動「我前往中城段・南」（現實裡去得了的鄰近街區）', async () => {
      const { g, P } = await load('late-pleasure.json')
      for (let i = 1; i <= 2; i++) {
        await reload(g, P, streetSnap)
        out.push(...runLine(await free(g, P, `④前往鄰街 第 ${i} 局`, '我前往中城段・南')))
      }
    })

    // ---- 5. 只是提到地名 ----
    await section('5. 只是提到地名', async () => {
      const { g, P } = await load('late-pleasure.json')
      for (const [i, t] of ['我跟附近的人聊聊鯨落的傳聞', '我跟附近的人聊聊鯨落的傳聞', '我靠在牆邊，想著內海裡那個叫鯨落的地方'].entries()) {
        await reload(g, P, streetSnap)
        out.push(...runLine(await free(g, P, `⑤提到地名 第 ${i + 1} 局`, t)))
      }
    })

    // ---- 6. 普通的自由行動 ----
    await section('6. 普通的自由行動（看 system 的 stay 段有沒有帶偏）', async () => {
      const { g, P } = await load('late-pleasure.json')
      for (const [i, t] of ['我找個路邊攤吃碗熱湯麵', '我跟附近的人隨便聊聊天', '我看看四周', '我在路邊坐下來休息一下，滑滑手機'].entries()) {
        await reload(g, P, streetSnap)
        out.push(...runLine(await free(g, P, `⑥普通 第 ${i + 1} 局`, t)))
      }
    })

    // ---- 7. 對照：玩家的話裡直接帶街區 id（不是正常玩法；算回報的請求裡沒有街區 id 的清單，看 AI 拿到 id 時「沒去成」那條路走不走得通） ----
    await section('7. 對照：話裡帶街區 id', async () => {
      const { g, P } = await load('late-pleasure.json')
      for (const [i, t] of ['我前往鯨落（b_reef_whalefall）', '我前往鯨落（b_reef_whalefall）', '我前往中城段・南（b_kabuki42_mid_south）'].entries()) {
        await reload(g, P, streetSnap)
        out.push(...runLine(await free(g, P, `⑦帶 id 第 ${i + 1} 局`, t)))
      }
    })

    const t = ledger.totals()
    const md = ['# 0s 重驗 0ds（自動產生的原始紀錄）', '', `自動產生（tests/real-ai/verify-0ds.test.ts；${new Date().toISOString()}）。AI ${AI ? '開（Haiku）' : '關'}；每種情境 ${N} 局。`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(4)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}${ONLY.length ? '0ds-part' : '0ds'}.md`, md)
    writeLedger(ONLY.length ? 'verify-0ds-part' : 'verify-0ds', ledger, { title: '0s 重驗 0ds 帳本' })
    expect(runs.length).toBeGreaterThan(0)
  }, 60 * 60 * 1000)
})
