// 0s 重驗 0dq（事件的 move { block } 把人搬出要地之後，要地的活動要收掉；dev/work/0dq-site-leave-by-event.md）。真 AI（Haiku，照 kit 預設）。
// 存檔：dev/reports/0s-saves/late-pleasure.json（後期、錢多）。
// 繞過（都是標明的 system 草稿 test.verify_*，或直接開活動 g.launch）：把技能設成高／歸零好看到成功與失敗、前進亂數換一次擲骰、
// 設要地事件的前置旗標、直接開要地（沒有入口旗標的那幾處）、直接開事件（進樓層沒抽到時）、戰敗那一場直接判輸並指定戰敗事件。
// 輸出：dev/reports/0s-verify/0dq.md；帳本 dev/reports/0s-runs/verify-0dq.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import type { Report } from '../../src/core/types'
import { chooseOption, eventView } from '../../src/features/director'
import { acceptDefeat, defeatOf, defeatView, watchDefeat } from '../../src/features/defeat'
import { readRun, sitesFeature } from '../../src/features/sites'
import { shopsAt, stockOf } from '../../src/features/trade/model'
import { checkout, planCheckout } from '../../src/features/trade/checkout'
import { advance, advanceBlock, alight, alightBlock, board, boardBlock, taxi, taxiBlock, transitView, wait, waitBlock } from '../../src/features/transit'
import { stationsOf } from '../../src/features/transit/model'
import { arrive, enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { introView, leaveNode, skipIntro, windowView } from '../../src/features/quest'
import { FORMAL, HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

const short = (s: string, n = 150) => s.replace(/\s+/g, ' ').slice(0, n)
const skillOf = (g: Game, s: string): number => (g.state.actors[g.state.pc!]?.skills as Record<string, number> | undefined)?.[s] ?? 0
function setSkill(g: Game, s: string, v: number): void {
  const d = v - skillOf(g, s)
  if (d) sys(g, 'test.verify_skill', [{ op: 'actor.skill', id: g.state.pc, skill: s, delta: d }], `（繞過）${s} 設成 ${v}。`)
}
const hp = (g: Game) => g.state.actors[g.state.pc!]!.hp
const loc = (g: Game) => `${g.state.location.block ?? '?'}/${g.state.location.facility ?? '-'}`
const acts = (g: Game) => g.k.activity.active(g.state).map((a) => a.kind)
const repLine = (r: Report) => `${r.action}｜${r.outcome?.result ?? ''}｜${short(r.outcome?.summary ?? '', 80)}`
const g0done = (e: unknown) => !/亂數|rng/.test(String((e as Error).message))
const thrownIn = (rs: Report[]) => rs.filter((r) => r.action === 'sites.thrown').length

describe.skipIf(!HAS_KEY)('0s 重驗 0dq', () => {
  it('0dq', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const verdict: string[] = []
    const load = async (save = 'late-pleasure.json') => {
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const err = g.load(readFileSync(SAVES + save, 'utf8'))
      applyContentOff(g.state as never)
      if (err) throw new Error(`讀不了 ${save}：${err}`)
      const P = new Player(g, ledger)
      await P.clear()
      return { g, P }
    }
    /** 眼前不是目標事件的事件：選第一個選得了的（經 AI），記下來。 */
    const drainOther = async (g: Game, P: Player, keep: string | null, log: string[]) => {
      for (let i = 0; i < 6; i++) {
        const iv = introView(g.k, g.state)
        if (iv && !eventView(g.k, g.state)) {
          // 街區開頭的任務相遇（例：進天井市場的 fc_sweetheart）：照玩家「現在不管」
          await P.narrate(() => skipIntro(g.k, g.state), `略過「${iv.title}」`)
          log.push(`（街區開頭的任務相遇 ${iv.quest} 跳出來，選「現在不管」）`)
          continue
        }
        const w = windowView(g.k, g.state)
        if (w && !eventView(g.k, g.state)) {
          // 和 0dq 無關的任務點視窗自己開起來（例：進天井市場時的 fc_sweetheart）：照玩家先放著
          if (!w.can_leave) { log.push(`任務點視窗 ${w.quest} 不能先放著`); return }
          await P.narrate(() => leaveNode(g.k, g.state), `先放著 ${w.quest}`)
          log.push(`（任務點視窗 ${w.quest} 自己開起來，先放著）`)
          continue
        }
        const v = eventView(g.k, g.state)
        if (!v || v.event === keep) return
        const o = v.options.find((x) => !x.locked)
        if (!o) { log.push(`事件 ${v.event} 沒有選得了的選項`); return }
        await P.narrate(() => chooseOption(g.k, g.state, o.id), `事件 ${v.event}`)
        log.push(`（別的事件 ${v.event}/${o.id} 先處理掉）`)
      }
    }

    /** 人在街上之後：走幾步、交易、（point 1）搭車。每一步記下 status。回傳 ok。 */
    const walkSteps = async (g: Game, P: Player, log: string[], n = 3): Promise<boolean> => {
      let ok = 0
      for (let i = 0; i < n; i++) {
        const gv = g.gridView()
        if (!gv) { log.push('走路：沒有格子地圖'); return false }
        const [x, y] = gv.at
        let done = false
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const r = g.gridMove([x + dx, y + dy])
          if (r.status === 'applied') { ok++; done = true; log.push(`走一步 (${x},${y})→(${x + dx},${y + dy})：applied；報告 ${r.reports.map((q) => q.action).join('、') || '（無）'}`); break }
          else if (r.reason && /外海平台|要地|你在.*裡/.test(r.reason)) log.push(`走一步被擋：${r.reason}`)
        }
        if (!done) log.push(`走一步：四個方向都走不了（at ${x},${y}）`)
        await drainOther(g, P, null, log)
      }
      return ok === n
    }

    const buyHere = async (g: Game, P: Player, log: string[]): Promise<boolean> => {
      const block = String(g.state.location.block)
      const view = worldView(g.k, g.state)
      for (const f of view.facilities.filter((x) => x.at)) {
        for (const shop of shopsAt(g.k, block, f.marker)) {
          const rows = stockOf(g.k, g.state, shop).filter((x) => x.left > 0)
          let pick: { cart: never; net: number; item: string } | null = null
          for (const row of rows) for (const pay of ['cash', 'cred']) {
            const cart = { buy: [{ item: row.item, qty: 1 }], pay } as never
            const pl = planCheckout(g.k, g.state, shop, cart)
            if (pl.problems.length === 0 && (!pick || Math.abs(pl.net) < Math.abs(pick.net))) pick = { cart, net: pl.net, item: row.item }
          }
          if (!pick) { log.push(`店 ${shop.id}：沒有買得了的`); continue }
          const r = g.gridMove(f.at!)
          log.push(`走到 ${f.marker}${f.name}：${r.status}${r.reason ? `（${r.reason}）` : ''}`)
          if (r.status !== 'applied' && g.state.location.facility !== f.marker) continue
          await drainOther(g, P, null, log)
          if (!worldView(g.k, g.state).room) {
            for (let h = 0; h < 14; h++) {
              try { await P.narrate(() => enterFacility(g.k, g.state), '進店'); break } catch (e) {
                const why = (e as Error).message
                if (!why.includes('沒有開') || h === 13) { log.push(`進店：${why}`); break }
                sys(g, 'test.verify_wait', [{ op: 'time', minutes: 60 }], '（繞過）在門口等一小時。')
              }
            }
          }
          // 進店之後架上可能換了（時間過了）：照現在的架子重挑最便宜的
          const pickNow = () => {
            let best: { cart: never; net: number; item: string } | null = null
            for (const row of stockOf(g.k, g.state, shop).filter((x) => x.left > 0)) for (const pay of ['cash', 'cred']) {
              const cart = { buy: [{ item: row.item, qty: 1 }], pay } as never
              const pl = planCheckout(g.k, g.state, shop, cart)
              if (pl.problems.length === 0 && (!best || Math.abs(pl.net) < Math.abs(best.net))) best = { cart, net: pl.net, item: row.item }
            }
            return best
          }
          pick = pickNow() ?? pick
          const reps = await P.narrate(() => checkout(g.k, g.state, shop, pick!.cart), '結帳')
          const c = reps.find((x) => x.action?.startsWith('trade'))
          log.push(`交易 ${shop.id} 買 ${pick.item}（${pick.net}）：applied；${c ? repLine(c) : reps.map((x) => x.action).join('、')}；正文：${short(proseOf(c ?? reps[0]!))}`)
          await drainOther(g, P, null, log)
          if (worldView(g.k, g.state).room) await P.narrate(() => leaveFacility(g.k, g.state), '出店')
          return true
        }
      }
      return false
    }
    /** 這一塊有店就買；沒有就沿出口到隔壁有店的街區（Player.goBlock，走出口）再買。 */
    const buyNear = async (g: Game, P: Player, log: string[]): Promise<boolean> => {
      log.push(`交易前忙碌原因：${g.blockOf('commit:trade.checkout') ?? '（沒有）'}`)
      if (await buyHere(g, P, log)) return true
      const shopsBlocks = new Set((FORMAL.content.shop as unknown as Array<{ block?: string }>).map((x) => x.block).filter(Boolean))
      const blocks = FORMAL.content.block as unknown as Array<{ id: string; exits?: Record<string, { to: string }> }>
      // 沿出口 BFS 找最近有店的街區（最多 6 段）
      const seen = new Set([String(g.state.location.block)])
      let layer = [String(g.state.location.block)]
      let to: string | undefined
      for (let d = 0; d < 6 && !to && layer.length; d++) {
        const next: string[] = []
        for (const id of layer) for (const e of Object.values(blocks.find((x) => x.id === id)?.exits ?? {})) if (!seen.has(e.to)) { seen.add(e.to); next.push(e.to); if (!to && shopsBlocks.has(e.to)) to = e.to }
        layer = next
      }
      if (!to) { log.push('6 段內沒有有店的街區'); return false }
      await P.goBlock(to)
      await drainOther(g, P, null, log)
      log.push(`沿出口走到 ${g.state.location.block}（最近有店的街區）`)
      return buyHere(g, P, log)
    }

    // ================= 1. 外海平台 si_rig_wind =================
    out.push('## 1. 外海平台 si_rig_wind「趕上船」', '')
    let ok1 = true
    let ok3 = true
    for (const want of ['success', 'fail'] as const) {
      const log: string[] = []
      let got: { g: Game; P: Player; reps: Report[] } | null = null
      for (let t = 0; t < 10 && !got; t++) try {
        const { g, P } = await load()
        setSkill(g, 'athletics', want === 'success' ? 6 : 0)
        sys(g, 'test.verify_rng', Array.from({ length: t }, () => ({ op: 'rng', advance: 1 })), `（繞過）亂數前進 ${t}。`)
        // 照玩家：到遊艇碼頭的接駁船（F7）——從存檔所在地直接 arrive 到 F7 是繞過（省掉跨區的路）
        await P.narrate(() => arrive(g.k, g.state, 'b_glass_shore_marina', 'F7'), '（繞過）前往遊艇碼頭 F7')
        await drainOther(g, P, null, log)
        if (g.state.location.block !== 'b_glass_shore_marina' || g.state.location.facility !== 'F7') {
          await P.narrate(() => arrive(g.k, g.state, 'b_glass_shore_marina', 'F7'), '（繞過）再到 F7')
        }
        try { await P.narrate(() => sitesFeature.useHere(g.k, g.state, 'sites.enter:st_platform:shuttle'), '搭接駁船進外海平台') } catch (e) {
          log.push(`走入口進不去（${(e as Error).message}），改用繞過 g.launch('site')`)
          g.launch('site', { site: 'st_platform', entry: 'shuttle' }, { by: 'test', ref: 'st_platform' })
        }
        const run = readRun(g.state) as { id?: string; floor?: string; map?: string } | null
        if (t === 0) log.push(`進要地：run ${run?.id}/${run?.floor}；活動 ${acts(g).join('、')}；world.go 忙碌原因：${g.blockOf('world.go') ?? '（沒有）'}`)
        await drainOther(g, P, 'si_rig_wind', log)
        let how = '進甲板自然抽到'
        if (eventView(g.k, g.state)?.event !== 'si_rig_wind') { g.launch('event', { event: 'si_rig_wind' }, { by: 'test', ref: 'verify-0dq' }); how = '（繞過）g.launch 直接開事件' }
        const h0 = hp(g)
        const inst0 = run?.map
        const reps = await P.narrate(() => chooseOption(g.k, g.state, 'o1'), '趕上船')
        const r0 = reps[0]!
        const res = hp(g) < h0 ? 'fail' : 'success'
        log.push(`第 ${t + 1} 次（${how}）：選項報告 ${repLine(r0)}；HP ${h0}→${hp(g)}（${res}）`)
        if (res === want) { got = { g, P, reps }; (g as unknown as { _inst0?: string })._inst0 = inst0 }
      } catch (e) { log.push(`第 ${t + 1} 次卡住：${(e as Error).message}`) }
      out.push(`### 「趕上船」${want === 'success' ? '成功' : '失敗'}`, '')
      if (!got) { out.push(...log.map((x) => `- ${x}`), '- ✘ 試 10 次都沒得到這個結果', ''); ok1 = false; continue }
      const { g, P, reps } = got
      const thrown = reps.filter((r) => r.action === 'sites.thrown')
      const instLeft = Object.values(g.state.maps.instances).filter((i) => i.def === 'map_st_platform').length
      log.push(`選項之後的報告：${reps.map(repLine).join(' ／ ')}`)
      log.push(`AI 正文（事件那一份）前 150 字：${short(proseOf(reps[0]!))}`)
      log.push(`人在 ${loc(g)}；run ${JSON.stringify(readRun(g.state))}；活動 [${acts(g).join('、')}]；外海平台實例剩 ${instLeft} 份；sites.thrown ${thrown.length} 份（${thrown.map((r) => r.outcome?.summary).join('；')}）`)
      const gates = ['world.go', 'commit:trade.checkout', 'commit:transit.taxi', 'commit:transit.board'].map((d) => `${d}=${g.blockOf(d) ?? 'null'}`)
      log.push(`忙碌原因：${gates.join('、')}`)
      let pass = g.state.location.block === 'b_glass_shore_marina' && readRun(g.state) === null && !acts(g).includes('site') && thrown.length === 1 && instLeft === 0
      pass = (await walkSteps(g, P, log)) && pass
      // 搭車：走到渡輪站 F6 上船、等車、坐一站、下車；再叫計程車回遊艇碼頭
      try {
        if (g.state.location.block !== 'b_glass_shore_marina') { log.push(`走路時走出了出口（人在 ${loc(g)}），沿出口走回遊艇碼頭`); await P.goBlock('b_glass_shore_marina'); await drainOther(g, P, null, log) }
        const st = stationsOf(g.k).find((s) => s.block === 'b_glass_shore_marina')!
        const f = worldView(g.k, g.state).facilities.find((x) => x.marker === st.at)!
        const mv = g.gridMove(f.at!)
        log.push(`走到渡輪站 ${st.at}：${mv.status}${mv.reason ? `（${mv.reason}）` : ''}，人在 ${loc(g)}`)
        await drainOther(g, P, null, log)
        const tv = transitView(g.k, g.state)
        const line = tv.station?.lines.find((l) => l.open && l.affordable.length) ?? tv.station?.lines[0]
        if (!line) throw new Error(`站上沒有線（station ${JSON.stringify(tv.station?.key)}）`)
        const dir = line.directions.find((d) => !d.reason)?.dir ?? -1
        const input = { line: line.id, dir, pay: (line.affordable[0] ?? 'cash') as never }
        const bb = boardBlock(g.k, g.state, input)
        if (bb) throw new Error(`上不了車：${bb}`)
        const rb = await P.narrate(() => board(g.k, g.state, input), '上渡輪')
        log.push(`搭車 上車：applied；${rb.map(repLine).join(' ／ ')}；正文：${short(proseOf(rb[0]!))}`)
        for (const [name, blk, mk] of [['等車', waitBlock, wait], ['坐一站', advanceBlock, advance], ['下車', alightBlock, alight]] as const) {
          const why = blk(g.k, g.state)
          if (why) { log.push(`${name}：被擋（${why}）`); if (name === '下車') pass = false; continue }
          const rr = await P.narrate(() => mk(g.k, g.state), name)
          log.push(`${name}：applied；${rr.map(repLine).join(' ／ ')}；正文：${short(proseOf(rr[0]!))}`)
          await drainOther(g, P, null, log)
        }
        log.push(`下車後人在 ${loc(g)}`)
        const tb = taxiBlock(g.k, g.state, st.key)
        if (tb) { log.push(`計程車回遊艇碼頭：被擋（${tb}）`) } else {
          const rt = await P.narrate(() => taxi(g.k, g.state, st.key), '計程車回遊艇碼頭')
          log.push(`計程車：applied；${rt.map(repLine).join(' ／ ')}；正文：${short(proseOf(rt[0]!))}；人在 ${loc(g)}`)
          await drainOther(g, P, null, log)
        }
      } catch (e) { log.push(`搭車卡住：${(e as Error).message}`); pass = false }
      try { pass = (await buyNear(g, P, log)) && pass } catch (e) { log.push(`交易卡住：${(e as Error).message}`); pass = false }
      // 3. 搬走後再進同一處要地：新的一份實例（只在成功那一趟做）
      if (want === 'success') {
        const l3: string[] = []
        try {
          const before = (g.state.ext.sites as { seq?: number } | undefined)?.seq
          if (g.state.location.block !== 'b_glass_shore_marina') await P.goBlock('b_glass_shore_marina')
          const f7 = worldView(g.k, g.state).facilities.find((x) => x.marker === 'F7')!
          const mv = g.gridMove(f7.at!)
          l3.push(`走回 F7：${mv.status}${mv.reason ? `（${mv.reason}）` : ''}，人在 ${loc(g)}`)
          await drainOther(g, P, null, l3)
          await P.narrate(() => sitesFeature.useHere(g.k, g.state, 'sites.enter:st_platform:shuttle'), '再搭接駁船進外海平台')
          const run = readRun(g.state) as { id?: string; floor?: string; map?: string; seq?: number } | null
          const inst0 = (g as unknown as { _inst0?: string })._inst0
          const insts = Object.entries(g.state.maps.instances).filter(([, i]) => i.def === 'map_st_platform')
          const seq = (g.state.ext.sites as { seq?: number } | undefined)?.seq
          const guards = insts[0] ? JSON.stringify((insts[0][1].ext as { guards?: unknown } | undefined)?.guards ?? null).slice(0, 200) : '-'
          l3.push(`第一次的實例 ${inst0}；這一次 run ${run?.id}/${run?.floor} 實例 ${run?.map}；外海平台實例 ${insts.length} 份（${insts.map(([k]) => k).join('、')}）；ext.sites.seq ${before}→${seq}；守衛 ${guards}`)
          ok3 = !!run && run.map !== inst0 && insts.length === 1 && insts[0]![0] === run.map
        } catch (e) { l3.push(`卡住：${(e as Error).message}`); ok3 = false }
        out.push(...log.map((x) => `- ${x}`), `- 結論：${pass ? '✔' : '✘'}`, '')
        out.push('## 3. 搬走後再進同一處要地', '', ...l3.map((x) => `- ${x}`), `- 結論：${ok3 ? '✔' : '✘'}`, '')
      } else out.push(...log.map((x) => `- ${x}`), `- 結論：${pass ? '✔' : '✘'}`, '')
      ok1 = ok1 && pass
    }
    verdict.push(`1. 外海平台 si_rig_wind 趕上船（成功／失敗）後走、交易、搭車：${ok1 ? '✔' : '✘'}`)
    verdict.push(`3. 搬走後再進同一處要地是新實例：${ok3 ? '✔' : '✘'}`)

    // ================= 2. 其他四處要地事件 =================
    out.push('## 2. 其他要地事件的 move', '')
    interface Case { name: string; site: string; entry: string; event: string; opt: string; skill: [string, number]; flags?: string[]; want: (g: Game) => boolean; stay?: boolean }
    const CASES: Case[] = [
      { name: 'si_t9_inspection o2 成功（move site f5：只換層）', site: 'st_tower9', entry: 'force', event: 'si_t9_inspection', opt: 'o2', skill: ['perform', 6], want: (g) => !!readRun(g.state), stay: true },
      { name: 'si_t9_inspection o2 失敗（→ b_hive_tower4）', site: 'st_tower9', entry: 'force', event: 'si_t9_inspection', opt: 'o2', skill: ['perform', 0], want: (g) => g.state.location.block === 'b_hive_tower4' },
      { name: 'si_t9_inspection o3（→ b_hive_rooftop）', site: 'st_tower9', entry: 'force', event: 'si_t9_inspection', opt: 'o3', skill: ['athletics', 6], want: (g) => g.state.location.block === 'b_hive_rooftop' },
      { name: 'si_well_pump_flood o2 成功（→ b_under_platform_market）', site: 'st_well', entry: 'underground', event: 'si_well_pump_flood', opt: 'o2', skill: ['athletics', 6], want: (g) => g.state.location.block === 'b_under_platform_market' },
      { name: 'si_eden_scan o2 失敗（→ b_crown_garden）', site: 'st_paradise', entry: 'freight', event: 'si_eden_scan', opt: 'o2', skill: ['negotiate', 0], flags: ['eden_guest'], want: (g) => g.state.location.block === 'b_crown_garden' },
      { name: 'si_star_recruit o3（→ b_rustbelt_mech_graveyard）', site: 'st_starbase', entry: 'enlist', event: 'si_star_recruit', opt: 'o3', skill: ['perform', 0], flags: ['site:star:enlisted'], want: (g) => g.state.location.block === 'b_rustbelt_mech_graveyard' },
    ]
    let ok2 = true
    for (const c of CASES) {
      const log: string[] = []
      let got: { g: Game; P: Player; reps: Report[] } | null = null
      for (let t = 0; t < 10 && !got; t++) try {
        const { g, P } = await load()
        setSkill(g, c.skill[0], c.skill[1])
        sys(g, 'test.verify_setup', [...(c.flags ?? []).map((k) => ({ op: 'flag', key: k, value: true })), ...Array.from({ length: t }, () => ({ op: 'rng', advance: 1 }))], `（繞過）旗標 ${(c.flags ?? []).join('、') || '無'}；亂數前進 ${t}。`)
        try { g.launch('site', { site: c.site, entry: c.entry }, { by: 'test', ref: c.site }) } catch (e) { log.push(`開要地失敗：${(e as Error).message}`); break }
        const run0 = readRun(g.state) as { id?: string; floor?: string; map?: string } | null
        await drainOther(g, P, c.event, log)
        if (eventView(g.k, g.state)?.event !== c.event) {
          try { g.launch('event', { event: c.event }, { by: 'test', ref: 'verify-0dq' }) } catch (e) { log.push(`開事件失敗：${(e as Error).message}`); break }
        }
        if (eventView(g.k, g.state)?.event !== c.event) { log.push(`事件沒開起來（眼前 ${eventView(g.k, g.state)?.event ?? '沒有事件'}）`); break }
        const reps = await P.narrate(() => chooseOption(g.k, g.state, c.opt), c.event)
        const run1 = readRun(g.state) as { id?: string; floor?: string } | null
        log.push(`第 ${t + 1} 次：進 ${run0?.id}/${run0?.floor}（繞過 g.launch）；選 ${c.opt} → ${repLine(reps[0]!)}；人在 ${loc(g)}；run ${run1 ? `${run1.id}/${run1.floor}` : 'null'}`)
        if (c.want(g) && (!c.stay || run1?.floor === 'f5')) got = { g, P, reps }
        else if (g.battle) log.push('（打起來了，重來）')
      } catch (e) { log.push(`第 ${t + 1} 次卡住：${(e as Error).message}`) }
      out.push(`### ${c.name}`, '')
      if (!got) { out.push(...log.map((x) => `- ${x}`), '- ✘ 試 10 次都沒得到這個結果', ''); ok2 = false; continue }
      const { g, P, reps } = got
      const thrown = thrownIn(reps)
      log.push(`報告：${reps.map(repLine).join(' ／ ')}`)
      log.push(`AI 正文前 150 字：${short(proseOf(reps[0]!))}`)
      log.push(`活動 [${acts(g).join('、')}]；world.go=${g.blockOf('world.go') ?? 'null'}；commit:trade.checkout=${g.blockOf('commit:trade.checkout') ?? 'null'}`)
      let pass: boolean
      if (c.stay) {
        pass = !!readRun(g.state) && acts(g).includes('site') && thrown === 0 && (readRun(g.state) as { floor?: string }).floor === 'f5'
        log.push(`只換層：run 還在（floor ${(readRun(g.state) as { floor?: string }).floor}）、活動 site ${acts(g).includes('site') ? '還在' : '不見了'}、sites.thrown ${thrown} 份`)
      } else {
        pass = readRun(g.state) === null && !acts(g).includes('site') && thrown === 1
        log.push(`sites.thrown ${thrown} 份；實例 ${c.site} 剩 ${Object.values(g.state.maps.instances).filter((i) => i.def === `map_${c.site}`).length} 份`)
        try { pass = (await walkSteps(g, P, log, 2)) && pass } catch (e) { log.push(`走路卡住：${(e as Error).message}`); pass = false }
        try { pass = (await buyNear(g, P, log)) && pass } catch (e) { log.push(`交易卡住：${(e as Error).message}`); pass = false }
      }
      out.push(...log.map((x) => `- ${x}`), `- 結論：${pass ? '✔' : '✘'}`, '')
      ok2 = ok2 && pass
    }
    verdict.push(`2. 其他四處要地事件（搬到街區能走能交易；t9 move site 只換層）：${ok2 ? '✔' : '✘'}`)

    // ================= 4. 要地戰敗＋戰敗事件搬人：sites.thrown 只一份 =================
    out.push('## 4. 要地戰敗＋戰敗事件把人搬走', '')
    let ok4 = false
    {
      const log: string[] = []
      for (let t = 0; t < 10; t++) try {
        const { g, P } = await load()
        setSkill(g, 'stealth', 0)
        sys(g, 'test.verify_rng', Array.from({ length: t }, () => ({ op: 'rng', advance: 1 })), `（繞過）亂數前進 ${t}。`)
        g.launch('site', { site: 'st_tower9', entry: 'force' }, { by: 'test', ref: 'st_tower9' })
        await drainOther(g, P, 'si_t9_inspection', log)
        if (eventView(g.k, g.state)?.event !== 'si_t9_inspection') g.launch('event', { event: 'si_t9_inspection' }, { by: 'test', ref: 'verify-0dq' })
        const mark = g.state.reports.length
        await P.narrate(() => chooseOption(g.k, g.state, 'o1'), '躲進服務台底下')
        if (!g.battle) { if (t === 9) log.push('10 次都沒打起來'); continue }
        log.push(`第 ${t + 1} 次：躲失敗，打起來（${g.battle.mode}）；run ${JSON.stringify(readRun(g.state))?.slice(0, 80)}`)
        // 繞過：直接判輸、指定戰敗事件 df_police_patrol_car（stage 1 的「give」把人搬去 br_kabuki42_back_alley）
        const b = g.state.battle as unknown as { origin: { ext?: Record<string, unknown> }; result?: unknown }
        b.origin.ext = { ...(b.origin.ext ?? {}), defeat_event: 'df_police_patrol_car' }
        b.result = { outcome: 'lose', text: '（繞過）直接判輸。' }
        log.push('（繞過）這一場直接判輸，戰敗事件指定 df_police_patrol_car')
        const fr = await P.settle(await g.finishBattle(), '戰敗結算')
        await g.textsIdle()
        log.push(`結算：${fr.status}；${fr.reports.map(repLine).join(' ／ ')}`)
        const pend = defeatOf(g.state) as { event?: string; stage?: string; view?: string } | null
        log.push(`等待中的戰敗：${pend ? `${pend.event}（${pend.stage}／${pend.view}）` : '沒有'}；選項 ${(defeatView(g.k, g.state)?.choices ?? []).map((x: { id: string; can: boolean }) => `${x.id}${x.can ? '' : '(灰)'}`).join('、')}`)
        if (!eventView(g.k, g.state) && defeatView(g.k, g.state)?.choices?.find((x: { id: string; can: boolean }) => x.id === 'watch' && x.can)) await P.narrate(() => watchDefeat(g.k, g.state), '看戰敗事件')
        const ev = eventView(g.k, g.state)
        log.push(`戰敗事件視窗：${ev ? `${ev.event}（${ev.options.map((o) => `${o.id}${o.locked ? '(灰)' : ''}`).join('、')}）` : '沒有'}；run ${readRun(g.state) ? '還在' : 'null'}`)
        if (!ev) break
        const give = ev.options.find((o) => o.id === 'give' && !o.locked) ?? ev.options.find((o) => !o.locked)!
        const rs = await P.narrate(() => chooseOption(g.k, g.state, give.id), `戰敗事件 ${give.id}`)
        log.push(`選 ${give.id}：${rs.map(repLine).join(' ／ ')}；人在 ${loc(g)}；run ${readRun(g.state) ? '還在' : 'null'}；正文前 150 字：${short(proseOf(rs[0]!))}`)
        let ra: Report[] = []
        for (let i = 0; i < 4 && eventView(g.k, g.state); i++) await drainOther(g, P, null, log)
        if (defeatOf(g.state)) { ra = await P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗'); log.push(`接受：${ra.map(repLine).join(' ／ ')}；人在 ${loc(g)}`) }
        const all = g.state.reports.slice(mark)
        const n = thrownIn(all)
        log.push(`這一段全部報告：${all.map((r) => r.action).join('、')}`)
        log.push(`sites.thrown：全部 ${n} 份（選項那一份後面 ${thrownIn(rs)}、接受那一份後面 ${thrownIn(ra)}）；活動 [${acts(g).join('、')}]`)
        ok4 = n === 1 && thrownIn(ra) === 0 && readRun(g.state) === null
        break
      } catch (e) { log.push(`第 ${t + 1} 次卡住：${(e as Error).message}`); if (g0done(e)) break }
      out.push(...log.map((x) => `- ${x}`), `- 結論：${ok4 ? '✔' : '✘'}`, '')
    }
    verdict.push(`4. 要地戰敗＋戰敗事件搬人，sites.thrown 只一份：${ok4 ? '✔' : '✘'}`)

    const t = ledger.totals()
    const md = ['# 0s 重驗 0dq（事件把人搬出要地）', '', `自動產生（tests/real-ai/verify-0dq.test.ts；${new Date().toISOString()}）。存檔 late-pleasure.json。繞過都標明（test.verify_*、g.launch、直接判輸）。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, '', '## 結論', '', ...verdict.map((x) => `- ${x}`), '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0dq.md`, md)
    writeLedger('verify-0dq', ledger, { title: '0s 重驗 0dq 帳本' })
    expect(verdict.join('\n')).not.toContain('✘')
  }, 60 * 60 * 1000)
})
