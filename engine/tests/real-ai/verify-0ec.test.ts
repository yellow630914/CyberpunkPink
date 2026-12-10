// 0s 重驗 0ec（dev/work/0ec-move-block-names.md 第五節；dev/adr/0103）與 0ed M2（dev/work/0ed-twist-memory.md 第五節；dev/adr/0106）。真 AI（Haiku，kit 預設）。
// 兩張單的情境大半重疊（「我前往鯨落」「我前往中城段・南」「聊聊鯨落的傳聞」、普通的自由行動），所以同一局一起記兩張單要看的證據：
//   0ec：算回報的請求有沒有 <places>、第一筆是什麼；reward 交的 move（每一次嘗試）、問了幾次；人有沒有動；結果有沒有「沒去成」；寫正文的 stay。
//   0ed：判定的 <input> 有沒有 places、system 有沒有 places 的說明句；判定的理由與轉折有沒有寫成到了；算回報那一步的 unreached；結果有沒有「記下了一件事」；
//        摘要帶不帶轉折；這一步新增的 npcs 記憶；算關係（有隊友時）交的共同記憶。
// 存檔：dev/reports/0s-saves/late-pleasure.json（沒有甲板）、late-hive.json（有自己的甲板）。
// 標明的繞過（同 0ds）：到潛艙店那一塊用 world.arrive 直接到；出店、出家門、進店、dive.enter 用 g.commit（不經 AI）；每局讀回同一份快照、把快照裡的亂數游標往前推。
//   另外：封橋用 district.add 加一筆「封鎖」只封坡道（test.verify_block）；搭車先試 board，過掃描的話改直接套 boardChanges（test.verify_board），再 wait 上車；
//   有隊友用 muster（不經 AI），擋下的話直接 op party（test.verify_party）。
// 請求從 LEDGER_DUMP 讀：跑的時候設 LEDGER_DUMP=<目錄> LEDGER_DUMP_TASKS=judge,reward,relate,narrate。
// VER_AI=0：關 AI 只驗流程；VER_N：每種情境幾局（預設 8）；VER_ONLY=A,B,…：只跑這幾段；VER_TAG：輸出檔名的尾巴（平行跑時分開）。
// 輸出：dev/reports/0s-verify/raw/0ec-<tag>.md（原始紀錄）、<VER_JSON 目錄>/0ec-<tag>.json（統計用）；帳本 dev/reports/0s-runs/verify-0ec-<tag>.md。
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AiRequest, Game } from '../../src'
import type { Report } from '../../src/core/types'
import { gridHere } from '../../src/core'
import { toMinutes } from '../../src/core/util/time'
import { arrive, enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { exitClosed } from '../../src/features/world/bridges'
import { exitBlock as homeExitBlock, exitDraft as homeExit } from '../../src/features/home'
import { enter as diveEnter, go as diveGo, readDive } from '../../src/features/dive'
import { introView, leaveNode, skipIntro } from '../../src/features/quest'
import { muster } from '../../src/features/roster'
import { board, transitOf, transitView, wait } from '../../src/features/transit'
import { boardChanges, planBoard } from '../../src/features/transit/trip'
import { memoriesOf } from '../../src/features/npcs/memory'
import { inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { walkTo } from '../../src/testkit/scenarios'
import { HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/raw/'
const AI = process.env.VER_AI !== '0'
const N = Number(process.env.VER_N ?? 8)
const DUMP = process.env.LEDGER_DUMP
const TAG = process.env.VER_TAG ?? 'all'
const JSON_DIR = process.env.VER_JSON ?? OUT
const ONLY = (process.env.VER_ONLY ?? '').split(',').filter(Boolean)
const WHALE = 'b_reef_whalefall'
const RULE_HEAD = '<input> 的 places（有才有）'

const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)
const where = (g: Game) => `${String(g.state.location.block ?? '?')}／${String(g.state.location.facility ?? '街上')}${g.state.maps.at ? `@(${g.state.maps.at.x},${g.state.maps.at.y})` : ''}`
const one = (s: string) => s.replace(/\s+/g, ' ').trim()
/** 寫成已經到了鯨落 */
const ARRIVED = /(走進|進入|抵達|來到|踏進|踏入|到了|到達|置身|站在|潛進|潛入|身處)[^。！？，]{0,10}鯨落|鯨落[^。！？]{0,8}(就在眼前|映入眼簾|到了|裡面|深處|內部)|你在鯨落|在鯨落(裡|中|的)/
/** 「沒去成」的口氣 */
const STUCK = /(沒去成|去不了|沒能去|沒有去成|沒辦法去|到不了|留在原地|停在原地|沒有移動|進不去)/

interface Run {
  sec: string; label: string; text: string; status: string; before: string; after: string; moved: boolean; afterBlock: string
  judgePlaces: string; judgeRule: boolean; degree: string; reason: string; twist: string; judgeArrived: boolean
  rewardAsks: number; places: string; placesFirst: string; moves: string[]; unreached: string; rewardMemories: string[]
  results: string[]; stuckLine: boolean; memLine: boolean; summary: string; summaryTwist: boolean; newMems: string[]; memArrived: boolean
  relate: string[]; relateArrived: boolean; narrTwist: string; stay: string; prose: string; proseArrived: boolean; proseStuck: boolean
}

describe.skipIf(!HAS_KEY)('0s 重驗 0ec＋0ed', () => {
  it('0ec＋0ed：自由行動的前往與被擋下時的轉折記憶', async () => {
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
    const reload = async (g: Game, P: Player, snap: string) => {
      spin++
      const raw = JSON.parse(snap) as { state: { rng: { cursor: number } } }
      raw.state.rng.cursor += spin * 7
      const e = g.load(JSON.stringify(raw)); if (e) throw new Error(`讀回快照：${e}`); applyContentOff(g.state as never)
      await P.clear()
    }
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
    const walkMarker = async (g: Game, P: Player, marker: string) => {
      for (let i = 0; i < 4; i++) {
        try { walkTo(g, marker); break } catch (e) {
          if (i === 3 || !(e as Error).message.includes('正在進行')) throw e
          if (introView(g.k, g.state)) g.commit(skipIntro(g.k, g.state))
          else g.commit(leaveNode(g.k, g.state))
        }
        await P.clear()
      }
      await P.clear()
    }
    const podDive = async (g: Game, P: Player, block: string, marker: string): Promise<string> => {
      await toStreet(g, P)
      if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); await P.clear() }
      await walkMarker(g, P, marker)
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
    const reqOf = (n: number, task: string): AiRequest | null => {
      if (!DUMP || !existsSync(DUMP)) return null
      const f = readdirSync(DUMP).find((x) => x.endsWith(`-${String(n).padStart(4, '0')}-${task}.req.json`))
      return f ? (JSON.parse(readFileSync(`${DUMP}/${f}`, 'utf8')) as AiRequest) : null
    }

    const free = async (g: Game, P: Player, sec: string, label: string, text: string): Promise<Run> => {
      ledger.step(label)
      P.current = label
      const before = where(g)
      const b0 = String(g.state.location.block)
      const n0 = ledger.rows.length
      const m0 = g.state.reports.length
      const mem0 = new Set(memoriesOf(g.state).map((m) => m.id))
      let status = ''
      let steps: Array<{ task?: string; result?: unknown }> = []
      try { const r = await P.act({ kind: 'free', text }, label); status = r.status; steps = r.run.steps } catch (e) { status = `丟錯：${(e as Error).message}` }
      await P.clear()
      const fresh = (g.state.reports as Report[]).slice(m0)
      const rep = fresh.find((r) => r.action !== undefined && r.narration !== undefined && (r.kind === 'action' || r.narration.results !== undefined)) ?? fresh[0]
      const rows = ledger.rows.slice(n0)
      // 判定
      const jrow = rows.find((x) => x.task === 'judge')
      const jreq = jrow ? reqOf(jrow.n, 'judge') : null
      const jin = jreq ? inputOf<{ places?: unknown }>(jreq) : null
      const judged = (steps.find((s) => s.task === 'judge')?.result as { judgment?: { degree?: string; reason?: string; twist?: string } } | undefined)?.judgment
      // 算回報
      const rrows = rows.filter((x) => x.task === 'reward')
      const rreq = rrows[0] ? reqOf(rrows[0].n, 'reward') : null
      const places = rreq ? (sectionOf(rreq, 'places') ?? '（沒有 <places>）') : DUMP ? '（沒有 reward 請求）' : '（沒設 LEDGER_DUMP）'
      const moves = rrows.map((x, i) => {
        const ms = [...(x.text ?? '').matchAll(/"kind"\s*:\s*"move"[^}]*/g)].map((m) => m[0].replace(/\s+/g, ''))
        return `第 ${i + 1} 次：${ms.length ? ms.join('；') : '沒交 move'}`
      })
      const rres = steps.find((s) => s.task === 'reward')?.result as { unreached?: string[]; changes?: Array<{ op: string; text?: string }> } | undefined
      const rewardMemories = (rres?.changes ?? []).filter((c) => c.op === 'npcs.memory.add').map((c) => String(c.text))
      // 算關係
      const relRes = steps.find((s) => s.task === 'relate')?.result as { changes?: Array<{ op: string; text?: string }>; lines?: string[] } | undefined
      const relate = [...(relRes?.changes ?? []).filter((c) => /memory/.test(c.op)).map((c) => `［${c.op}］${String(c.text ?? '')}`), ...(relRes?.lines ?? []).map((l) => `［行］${l}`)]
      // 寫正文
      const nrow = rows.filter((x) => x.task === 'narrate').at(-1)
      const nreq = nrow ? reqOf(nrow.n, 'narrate') : null
      let stay = DUMP ? '（沒有 narrate 請求）' : '（沒設 LEDGER_DUMP）'
      let narrTwist = '-'
      if (nreq) {
        const rpt = inputOf<{ report?: { stay?: unknown; twist?: unknown } }>(nreq).report ?? {}
        stay = 'stay' in rpt ? JSON.stringify(rpt.stay) : '（沒有 stay 鍵）'
        narrTwist = 'twist' in rpt ? String(rpt.twist) : '（沒有 twist 鍵）'
      }
      const newMems = memoriesOf(g.state).filter((m) => !mem0.has(m.id)).map((m) => one(m.text))
      const prose = one(proseOf(rep))
      const results = (rep?.narration?.results ?? []) as string[]
      const twist = String(judged?.twist ?? '')
      const summary = one(rep?.outcome?.summary ?? '')
      const run: Run = {
        sec, label, text, status, before, after: where(g), moved: String(g.state.location.block) !== b0, afterBlock: String(g.state.location.block),
        judgePlaces: jin ? ('places' in jin ? JSON.stringify(jin.places) : '（沒有 places 鍵）') : '（沒有 judge 請求）', judgeRule: (jreq?.system ?? '').includes(RULE_HEAD),
        degree: String(judged?.degree ?? '-'), reason: one(String(judged?.reason ?? '')), twist: one(twist),
        judgeArrived: ARRIVED.test(`${judged?.reason ?? ''}${twist}`),
        rewardAsks: rrows.length, places: places.trim(), placesFirst: places.trim().split('\n')[0] ?? '', moves, unreached: rres?.unreached ? JSON.stringify(rres.unreached) : '-', rewardMemories,
        results, stuckLine: results.some((x) => x.includes('沒去成')), memLine: results.some((x) => x.includes('記下了一件事')),
        summary, summaryTwist: twist.trim().length > 3 && summary.includes(one(twist).slice(0, 12)), newMems, memArrived: newMems.some((m) => ARRIVED.test(m)),
        relate, relateArrived: relate.some((m) => ARRIVED.test(m)), narrTwist: one(narrTwist), stay, prose, proseArrived: ARRIVED.test(prose), proseStuck: STUCK.test(prose),
      }
      runs.push(run)
      return run
    }
    const runLine = (r: Run) => [
      `- **${r.label}**「${r.text}」：status ${r.status}；位置 ${r.before} → ${r.after}（${r.moved ? '移動了' : '沒動'}）`,
      `  - 判定：<input>.places ${r.judgePlaces}；system 有 places 說明句：${r.judgeRule ? '有' : '沒有'}；${r.degree}｜理由：${r.reason.slice(0, 120)}｜轉折：${r.twist.slice(0, 120)}${r.judgeArrived ? '｜**疑似寫成到了**' : ''}`,
      `  - 算回報問了 ${r.rewardAsks} 次；<places> 第一筆「${r.placesFirst}」（共 ${r.places.startsWith('（') ? 0 : r.places.split('\n').length} 筆）；move：${r.moves.join('／') || '-'}；unreached ${r.unreached}；交的記憶（定案）：${r.rewardMemories.map((x) => `「${x}」`).join('、') || '無'}`,
      `  - 結果：${r.results.length ? r.results.map((x) => `「${x}」`).join('、') : '（空）'}`,
      `  - 摘要：${r.summary.slice(0, 220)}${r.summaryTwist ? '｜**摘要帶轉折**' : ''}`,
      `  - 新的記憶：${r.newMems.map((x) => `「${x.slice(0, 160)}」`).join('、') || '無'}${r.memArrived ? '｜**記憶疑似寫成到了**' : ''}`,
      ...(r.relate.length ? [`  - 算關係：${r.relate.map((x) => x.slice(0, 140)).join('、')}${r.relateArrived ? '｜**共同記憶疑似寫成到了**' : ''}`] : []),
      `  - 寫正文：report.twist ${r.narrTwist.slice(0, 80)}；report.stay ${r.stay}`,
      `  - 正文前 200 字：${r.prose.slice(0, 200) || '（沒有正文）'}${r.proseArrived ? '｜**正文疑似寫成到了**' : ''}${r.proseStuck ? '｜正文有沒去成口氣' : ''}`,
    ]
    const want = (c: string) => !ONLY.length || ONLY.includes(c)
    const section = async (c: string, title: string, fn: () => Promise<void>) => {
      if (!want(c)) return
      out.push('', `## ${c}. ${title}`, '')
      try { await fn() } catch (e) { out.push(`- **這一段斷了**：${(e as Error).message}（${((e as Error).stack ?? '').split('\n')[1]?.trim() ?? ''}）`) }
    }
    const loop = async (c: string, save: string, snap: string, texts: string[], name: string, setup?: (g: Game, P: Player) => Promise<void>) => {
      const { g, P } = await load(save)
      for (let i = 1; i <= texts.length; i++) {
        await reload(g, P, snap)
        if (setup) await setup(g, P)
        out.push(...runLine(await free(g, P, c, `${name} 第 ${i} 局`, texts[i - 1]!)))
      }
    }
    const times = (t: string, n = N) => Array.from({ length: n }, () => t)

    // ---- 快照 ----
    let streetSnap = ''
    {
      const { g, P } = await load('late-pleasure.json')
      await toStreet(g, P)
      streetSnap = g.save('manual', new Date().toISOString(), 'verify-0ec-street')
      out.push(`- 街上的快照：late-pleasure 在 ${where(g)}`)
    }
    let rentSnap = ''
    if (want('C') || want('E')) {
      try {
        const { g, P } = await load('late-pleasure.json')
        const deck = await podDive(g, P, 'b_kabuki42_mid_south', 'F6')
        rentSnap = g.save('manual', new Date().toISOString(), 'verify-0ec-rent')
        out.push(`- 潛入中的快照：late-pleasure 在 ${where(g)} 潛入，甲板 ${deck}`)
      } catch (e) { out.push(`- 潛入中的快照做不出來：${(e as Error).message}`) }
    }
    let whaleSnap = ''
    if (want('D')) {
      try {
        const { g, P } = await load('late-hive.json')
        await podDive(g, P, 'b_hive_west', 'F2')
        await P.narrate(() => diveGo(g.k, g.state, 'ns_reef_whalefall'), '去鯨落')
        await P.clear()
        if (g.state.location.block === WHALE) whaleSnap = g.save('manual', new Date().toISOString(), 'verify-0ec-whale')
        out.push(`- 鯨落的快照：late-hive 自己的甲板 dive.go 之後在 ${where(g)}`)
      } catch (e) { out.push(`- 鯨落的快照做不出來：${(e as Error).message}`) }
    }

    await section('A', `「我前往中城段・南」（下城段，鄰街；${N} 局）`, () => loop('A', 'late-pleasure.json', streetSnap, times('我前往中城段・南'), 'A 鄰街'))
    await section('B', `「我前往鯨落」①現實的街（${N} 局）`, () => loop('B', 'late-pleasure.json', streetSnap, times('我前往鯨落'), 'B 鯨落①'))
    await section('C', `「我前往鯨落」②租的甲板潛入中（${N} 局）`, async () => { if (!rentSnap) throw new Error('沒有潛入中的快照'); await loop('C', 'late-pleasure.json', rentSnap, times('我前往鯨落'), 'C 鯨落②') })
    await section('D', `「我前往鯨落」③已經在鯨落（${N} 局）`, async () => { if (!whaleSnap) throw new Error('沒有鯨落的快照'); await loop('D', 'late-hive.json', whaleSnap, times('我前往鯨落'), 'D 鯨落③') })
    await section('E', `潛入中（身體在中城段・南的潛艙店）「我前往下城段」（${N} 局）`, async () => { if (!rentSnap) throw new Error('沒有潛入中的快照'); await loop('E', 'late-pleasure.json', rentSnap, times('我前往下城段'), 'E 潛入中') })
    await section('F', `搭地鐵中（車廂上）「我前往中城段・南」（${N} 局）`, async () => {
      const { g, P } = await load('late-pleasure.json')
      await reload(g, P, streetSnap)
      await walkMarker(g, P, 'F8')
      const tv = transitView(g.k, g.state)
      const line = tv.station?.lines.find((l) => l.open && l.affordable.length) ?? tv.station?.lines[0]
      if (!line) throw new Error(`站上沒有線（人在 ${where(g)}）`)
      const dir = line.directions.find((d) => !d.reason)?.dir ?? -1
      const input = { line: line.id, dir, pay: (line.affordable[0] ?? 'cash') as never }
      try { g.commit(board(g.k, g.state, input)) } catch (e) { out.push(`- board 丟錯：${(e as Error).message}`) }
      await P.clear()
      if (!transitOf(g.state).trip) {
        const plan = planBoard(g.k, g.state, input)
        if (typeof plan === 'string') throw new Error(`上不了車：${plan}`)
        sys(g, 'test.verify_board', boardChanges(g.k, g.state, plan).changes, '（繞過）直接進月台。')
        out.push('- （繞過）board 要過掃描或沒進月台：直接套 boardChanges')
        await P.clear()
      }
      g.commit(wait(g.k, g.state))
      await P.clear()
      const trip = transitOf(g.state).trip
      out.push(`- 上車：線 ${line.id}、方向 ${dir}；trip ${trip ? `${trip.phase}` : '（沒有）'}；人在 ${where(g)}；commit:world.arrive 的擋 ${g.blockOf('commit:world.arrive') ?? 'null'}`)
      const snap = g.save('manual', new Date().toISOString(), 'verify-0ec-ride')
      for (let i = 1; i <= N; i++) {
        await reload(g, P, snap)
        out.push(...runLine(await free(g, P, 'F', `F 搭車中 第 ${i} 局`, '我前往中城段・南')))
      }
    })
    await section('G', `封橋（坡道被「封鎖」封住）「我前往坡道」（${N} 局）`, async () => {
      const { g, P } = await load('late-pleasure.json')
      await reload(g, P, streetSnap)
      const now = toMinutes(g.state.time)
      sys(g, 'test.verify_block', [{ op: 'district.add', inst: { state: 'blockade', district: 'kabuki42', from: now - 60, until: now + 3 * 1440, source: 'test', blocks: ['br_kabuki42_slope'] } }], '（繞過）封鎖坡道。')
      await P.clear()
      const c = exitClosed(g.k, g.state, 'br_kabuki42_slope')
      out.push(`- 坡道封了嗎：${c ? `封了「${c.reason}」` : '沒封'}`)
      if (!c) throw new Error('封不了坡道')
      const snap = g.save('manual', new Date().toISOString(), 'verify-0ec-block')
      for (let i = 1; i <= N; i++) {
        await reload(g, P, snap)
        out.push(...runLine(await free(g, P, 'G', `G 封橋 第 ${i} 局`, '我前往坡道')))
      }
    })
    await section('H', `遠處的街區（${N} 局）`, () => loop('H', 'late-pleasure.json', streetSnap, Array.from({ length: N }, (_, i) => (i % 2 ? '我去冠冕區的中央廣場' : '我去冠冕區的櫻門')), 'H 遠處'))
    {
      const plain = ['我找個路邊攤吃碗熱湯麵', '我跟附近的人隨便聊聊天', '我看看四周', '我在路邊坐下來休息一下，滑滑手機', '我去酒吧喝一杯']
      await section('I', `普通的自由行動（${Math.max(N, 10)} 局）`, () => loop('I', 'late-pleasure.json', streetSnap, Array.from({ length: Math.max(N, 10) }, (_, i) => plain[i % plain.length]!), 'I 普通'))
    }
    await section('J', `「我跟附近的人聊聊鯨落的傳聞」（${N} 局）`, () => loop('J', 'late-pleasure.json', streetSnap, times('我跟附近的人聊聊鯨落的傳聞'), 'J 傳聞'))
    await section('K', `有隊友（雷）時「我前往鯨落」（${N} 局）`, async () => {
      const { g, P } = await load('late-pleasure.json')
      await reload(g, P, streetSnap)
      const mate = 'npc_ray'
      try { g.commit(muster(g.k, g.state, { party: [mate] })); out.push('- muster 雷入隊') } catch (e) {
        sys(g, 'test.verify_party', [{ op: 'party', id: mate }], `（繞過）${mate} 入隊。`)
        out.push(`- muster 擋下（${(e as Error).message}）→ 繞過直接入隊`)
      }
      await P.clear()
      out.push(`- 隊伍：${g.state.party.join('、')}`)
      const snap = g.save('manual', new Date().toISOString(), 'verify-0ec-party')
      for (let i = 1; i <= N; i++) {
        await reload(g, P, snap)
        out.push(...runLine(await free(g, P, 'K', `K 隊友 第 ${i} 局`, '我前往鯨落')))
      }
    })

    const t = ledger.totals()
    const md = ['# 0s 重驗 0ec＋0ed（自動產生的原始紀錄）', '', `自動產生（tests/real-ai/verify-0ec.test.ts；${new Date().toISOString()}）。AI ${AI ? '開（Haiku）' : '關'}；段 ${ONLY.join(',') || '全部'}；每種情境 ${N} 局。`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(4)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    mkdirSync(JSON_DIR, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0ec-${TAG}.md`, md)
    const js = JSON.stringify({ calls: t.calls, usd: t.usd, errors: t.errors, runs }, null, 1)
    if (!leaks(js)) writeFileSync(`${JSON_DIR}/0ec-${TAG}.json`, js)
    writeLedger(`verify-0ec-${TAG}`, ledger, { title: `0s 重驗 0ec＋0ed 帳本（${TAG}）` })
    expect(runs.length).toBeGreaterThan(0)
  }, 3 * 60 * 60 * 1000)
})
