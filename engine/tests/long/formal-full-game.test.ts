// 長冒煙：正式世界整局（SMOKE-formal-full；dev/work/SMOKE-formal-full.md）。用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）跑七個出身。
// 每個出身：建角 → 在家（睡覺、換衣服）→ 移動到別的區 → 委託（照正常走；B2 擋住時標繞過）→ 戰鬥（一般敵人打贏、具名的柊打輸）
// → BOND 線（分析第 1 天被擋的原因，繞過補旗標後開一條）→ org_corp 開場線（只有 corp 出身；繞過 B1）→ 商店（照 buyBlock 挑）→ 存讀 → 推進 14 天。
// 固定種子、AI 關閉。
//
// 步驟分兩種：正常（照玩家的路走）與「繞過」（標在路線裡；B1、B2 還在時的診斷手段；繞過的步驟不算正常通過）。
// 硬步驟只有建角；其餘斷了記成軟斷點（寫在註裡），有任一軟斷點，該出身的 it 就紅。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-full-game --silent=false --reporter=verbose

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { sleepDraft } from '../../src/features/rest'
import { accept, board, go, latestJob } from '../../src/features/fixer'
import { eligibleTypes, pushedOffer } from '../../src/features/fixer/gen'
import { payOptions } from '../../src/features/fixer/board'
import { defeatOf, acceptDefeat } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { buyBlock, checkout, planCheckout } from '../../src/features/trade/checkout'
import { stockOf } from '../../src/features/trade/model'
import { actNode, openNode, windowOf } from '../../src/features/quest/run'
import { startBlock, startPlan } from '../../src/features/quest/start'
import { dressDraft } from '../../src/features/gear/dress'
import { meterOf } from '../../src/core/state/meters'
import { pcOriginMarks } from '../../src/features/creation/origin'
import { currentMapKind } from '../../src/features/quest/run'
import { stationHere, stationsOf, transitOf } from '../../src/features/transit/model'
import { taxi } from '../../src/features/transit/trip'
import { advance, alight, board as boardRide, wait } from '../../src/features/transit'
import { flow, partyUnit, passTime, passUntil, playStage, stateHash, surrender, walkTo } from '../../src/testkit'
import { fightOut } from '../../src/testkit/scenarios'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const SOFT = '軟斷點'
const C = FORMAL.content as Record<string, Record<string, unknown>[]>

type Row = { origin: string; route: string[]; breakpoint: string | null; notes: string[] }
const rows: Row[] = []

function newFormal(): Game {
  return new Game({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    strict: true,
    ai: { ai: 0 },
  } as never)
}

/** 建角草稿：六個屬性依上限平分、自由點數輪流加、不買技能與特質。 */
function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const origin0 = g.k.content.get<{ favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = origin0?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

/** 系統草稿（繞過與測試用）。 */
function systemDraft(action: string, changes: unknown[], summary: string) {
  return { kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } }
}

/** 地點的繞過：放到某個街區（與標記）。 */
function bypassPlace(g: Game, block: string, facility?: string, why = '繞過'): void {
  const district = String((C.block ?? []).find((b) => b.id === block)?.district ?? '')
  g.commit(systemDraft('test.bypass_place', [{ op: 'location', to: { district, block, ...(facility ? { facility } : {}) } }], `（${why}）角色被放到 ${block}${facility ? ` 的 ${facility}` : ''}。`) as never)
}

/** 沿街區出口（BFS）走到最近有站的街區：逐段走出口，再走到站的標記；本街區有站就只走到站的標記。 */
function moveAway(g: Game, notes: string[]): void {
  const stations = stationsOf(g.k)
  const goal = new Set(stations.map((s) => s.block))
  const here = String(g.state.location.block ?? '')
  const seen = new Set([here])
  let queue: { block: string; path: string[] }[] = [{ block: here, path: [] }]
  let found: { block: string; path: string[] } | undefined
  while (queue.length && !found) {
    const next: typeof queue = []
    for (const cur of queue) {
      if (goal.has(cur.block)) { found = cur; break }
      const exits = ((C.block ?? []).find((b) => b.id === cur.block) as { exits?: Record<string, { to: string }> } | undefined)?.exits ?? {}
      for (const [key, e] of Object.entries(exits)) if (!seen.has(e.to)) { seen.add(e.to); next.push({ block: e.to, path: [...cur.path, key] }) }
    }
    queue = next
  }
  if (!found) throw new Error(`沿出口找不到有站的街區（從 ${here} 出發）`)
  for (const m of found.path) {
    walkTo(g, m)
    clearPending(g, notes)
  }
  const st = stations.find((s) => s.block === found!.block)!
  if (st.at) {
    walkTo(g, st.at)
    clearPending(g, notes)
  }
  notes.push(`沿出口走到有站的街區 ${found.block}（出口 ${found.path.join('→') || '無，本街區就有站'}）`)
}

/** 玩家前公司（origin.corp）對應的 org_corp 任務點（requires.origin.corp 等於它的那一點，3 開頭）。 */
function corpNodeOf(g: Game): string | undefined {
  const corp = pcOriginMarks(g.state).corp
  const q = (C.quest ?? []).find((x) => x.id === 'org_corp') as { nodes: { id: string; requires?: { origin?: { corp?: string } } }[] } | undefined
  return q?.nodes.find((n) => /^3/.test(n.id) && n.requires?.origin?.corp === corp)?.id
}

/** 只看窗開不開：照任務點的地方放好，試著開窗；回傳「開得了窗」或擋的原因（不打）。 */
function probeOpen(g: Game, id: string | undefined): string {
  if (!id) return '（沒有對應的任務點）'
  const q = (C.quest ?? []).find((x) => x.id === 'org_corp') as { nodes: { id: string; at?: { block?: string; facility?: string } }[] }
  const at = q.nodes.find((n) => n.id === id)?.at
  if (at?.block && at.block !== g.state.location.block) bypassPlace(g, at.block, at.facility, '繞過：探窗')
  try {
    g.launch('quest', { quest: 'org_corp', node: id })
    return windowOf(g.state) ? '開得了窗' : '沒有窗'
  } catch (e) {
    return `擋（${(e as Error).message}）`
  }
}

/** 眼前有事要先回應：照第一個選得了的選項走完，回傳走過幾件。 */
function clearPending(g: Game, notes: string[]): number {
  let n = 0
  while (eventView(g.k, g.state) && n < 20) {
    const ev = eventView(g.k, g.state)!
    const o = ev.options.find((x) => !x.locked)
    if (!o) throw new Error(`事件 ${ev.event} 沒有選得了的選項`)
    g.commit(chooseOption(g.k, g.state, o.id))
    n++
  }
  if (n) notes.push(`先回應了 ${n} 件眼前的事`)
  return n
}

/** 地鐵一趟，每一步之後先把車上跳出來的事照第一選項走完。 */
function rideStops(g: Game, line: string, dest: string, notes: string[]): void {
  const clear = () => clearPending(g, notes)
  const sum = (r: { outcome: { summary: string } }[]) => r.map((x) => x.outcome.summary).join('｜')
  // 進站閘門的掃描事件（ev_st_transit_gate_scan）會把車斷掉；事件結束後還在站上就重新上車，最多 3 次
  for (let attempt = 1; attempt <= 4; attempt++) {
    const b = g.commit(boardRide(g.k, g.state, { line, pay: 'cred', dest }))
    notes.push(`上車（board）第 ${attempt} 次回報：${sum(b).slice(0, 120)}`)
    clear()
    const w = g.commit(wait(g.k, g.state))
    notes.push(`等車（wait）回報：${sum(w).slice(0, 120)}`)
    clear()
    let interrupted = false
    for (let i = 0; i < 20; i++) {
      let r: { outcome: { summary: string } }[]
      try {
        r = g.commit(advance(g.k, g.state))
      } catch (e) {
        if (!(e as Error).message.includes('你沒有在搭車')) throw e
        notes.push(`第 ${i + 1} 次 advance 被擋：${(e as Error).message}`)
        interrupted = true
        break
      }
      notes.push(`第 ${i + 1} 次 advance 回報：${sum(r).slice(0, 120)}`)
      clear()
      if (r.some((x) => x.outcome.summary.includes('這是你要去的那一站'))) break
    }
    if (!interrupted) {
      const a = g.commit(alight(g.k, g.state))
      notes.push(`下車（alight）回報：${sum(a).slice(0, 120)}`)
      clear()
      return
    }
    if (!stationHere(g.k, g.state)) throw new Error(`搭車被打斷，人已經不在站上（第 ${attempt} 次），下一步：${notes.slice(-1)[0]}`)
    notes.push(`搭車被事件打斷，事件結束後還在站上，重新上車（第 ${attempt} 次重試）`)
  }
  throw new Error('搭車重試 3 次都被打斷')
}

/** 委託的付法：照委託本身的付法表取第一個可以用的。 */
function payFor(g: Game, offer: { commission: string; reward: unknown; id: string; fixer: string }, npc: string) {
  const opts = payOptions(g.k, offer as never, npc)
  const ok = opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0]
  if (!ok) throw new Error('這件委託沒有任何付法')
  return ok.id
}

/** BOND 線第 1 天被擋的原因分類（看 startBlock 的文字）。 */
function classify(reason: string): string {
  if (/親密度|好感|關係|信任/.test(reason)) return '好感門檻（親密度）'
  if (/先完成|前置|還沒有發生/.test(reason)) return '前置任務或旗標'
  if (/日|天|週|星期|時段|期限/.test(reason)) return '日期'
  return '其他'
}

function runRoute(origin: string, body: (step: StepFn, g: Game, route: string[], notes: string[]) => Promise<void>): Promise<void> {
  const route: string[] = []
  const notes: string[] = []
  const f = flow(`正式世界・${origin}`)
  let current: Game | null = null
  const step: StepFn = async <T,>(label: string, fn: () => T | Promise<T>): Promise<T | undefined> => {
    const g = current!
    try {
      return await f.step(label, () => { clearPending(g, notes); return fn() })
    } catch (e) {
      if (label.startsWith('建角')) throw e
      notes.push(`${SOFT}「${label}」：${(e as Error).message.replace(/^冒煙「[^」]*」斷在第 \d+ 步「[^」]*」（[^）]*）：/, '')}`)
      return undefined
    }
  }
  return (async () => {
    const g = newFormal()
    current = g
    await body(step, g, route, notes)
    const soft = notes.filter((n) => n.startsWith(SOFT))
    rows.push({ origin, route, breakpoint: soft[0] ?? null, notes })
    if (soft.length) throw new Error(`斷了 ${soft.length} 處（見 ROUTE ${origin} 註），第一處：${soft[0]}`)
  })().catch((e: Error) => {
    if (!rows.some((r) => r.origin === origin)) rows.push({ origin, route, breakpoint: e.message, notes })
    throw e
  })
}
type StepFn = <T>(label: string, fn: () => T | Promise<T>) => Promise<T | undefined>

/** 一般敵人（照中間人的勢力挑的小兵）與四個我方的隊伍（每人一格，等級 1）。 */
const partyAll = (grade: number, hpNow?: number) => [0, 1, 2, 3].map((i) => ({ from: 'unit', unit: partyUnit(i, grade as never, hpNow === undefined ? {} : { hp: { now: hpNow, max: hpNow } }) as unknown as Record<string, unknown> }))

describe('正式世界整局冒煙（SMOKE-formal-full）', () => {
  for (const origin of ORIGINS) {
    it(`出身 ${origin}：建角 → 在家 → 移動 → 委託 → 戰鬥（贏、輸）→ BOND 線 → 商店 → 存讀 → 推進 14 天`, async () => {
      await runRoute(origin, async (step, g, route, notes) => {
        const mark = (s: string) => route.push(s)
        const fixerId = String((C.origin ?? []).find((o) => o.id === origin)?.fixer ?? '')
        const fixerRow = (C.fixer ?? []).find((x) => x.id === fixerId) as { id: string; npc: string } | undefined

        // 1. 建角（硬步驟）
        await step('建角（出身、住處、白給）', () => {
          const draft = draftFor(g, origin)
          const blocks = creationBlocks(g.k, g.state, draft)
          if (blocks.length) throw new Error('建角被擋：' + blocks.map((b) => `${b.step}：${b.reason}`).join('；'))
          g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
          expect(g.state.pc).toBe('pc')
          mark('建角')
        })

        // 2. 在家
        await step('在家・睡覺', () => {
          const before = g.state.time
          g.commit(sleepDraft(g.k, g.state))
          expect(g.state.time).not.toEqual(before)
          mark('睡覺')
        })
        await step('在家・換衣服', () => {
          const kit = (C.origin ?? []).find((o) => o.id === origin) as { kit_free?: { id: string }[] } | undefined
          const wear = kit?.kit_free?.find((x) => x.id.startsWith('wear_'))
          if (!wear) { notes.push('kit_free 沒有 wear_ 開頭的服裝，換衣服跳過'); return }
          g.commit(dressDraft(g.k, g.state, { items: [{ item: wear.id }], by: '主角自己', until: 'manual' } as never))
          mark('換衣服')
        })

        // 3. 移動到別的區：正常的（計程車只載去過的站）不行就繞過（標記）
        let movedOk = false
        await step('移動到別的區（計程車）', () => {
          const here = String(g.state.location.block ?? '')
          const visited = transitOf(g.state).visited
          const st = stationsOf(g.k).find((s) => s.block !== here && visited.includes(s.key))
          if (!st) throw new Error(`沒有去過別的街區的站（去過的：${visited.join('、') || '無'}），計程車與地鐵都到不了別的區`)
          for (const d of taxi(g.k, g.state, st.key)) g.commit(d)
          mark('移動（計程車）')
          movedOk = true
        })
        if (!movedOk && origin === 'under') {
          // IMP-55：under 的地下層與地面不相連，等資料補上再走；這一步標「等 IMP-55」，不硬繞
          notes.push('等 IMP-55：under 的地下層與地面不相連，移動（地鐵）先不走')
          mark('等 IMP-55（under 移動）')
        } else if (!movedOk) {
          await step('移動到有站的街區（沿出口走）', () => {
            moveAway(g, notes)
            mark('沿出口走到站')
          })
          await step('繞過：開局沒錢，補 500 付車資', () => {
            g.commit(systemDraft('test.bypass_fare', [{ op: 'cred', delta: 500 }], '（繞過）開局帳戶是 0，測試補 500 付車資。') as never)
            mark('繞過：付車資')
          })
          await step('移動（地鐵，到另一站）', () => {
            const onStation = stationHere(g.k, g.state)
            if (!onStation) throw new Error('不在站的標記上')
            const line = (C.transit_line ?? []).find((l) => l.id === onStation.lines[0]!.line) as { id: string; stops: { id: string; block: string }[] }
            const dest = line.stops.find((s) => s.block !== g.state.location.block)
            if (!dest) throw new Error('這條線沒有別的區的站')
            rideStops(g, line.id, dest.id, notes)
            mark('移動（地鐵）')
          })
        }

        // 4. 委託：under 的網內委託先標「等網內步驟」，不接；其他照看板（B2：看板空，標繞過的模板）
        let accepted = false
        if (origin === 'under') {
          notes.push('等網內步驟：under 的第一件委託是網內（fx_bookshop），不接，之後戰鬥用直接開打')
        } else {
          await step(`委託（中間人 ${fixerId}）`, () => {
            const view = board(g.k, g.state, fixerId)
            const row = view.offers.find((r) => !r.block)
            if (!row) throw new Error(`看板沒有接得了的委託（${view.open ? '開著' : view.reason ?? '關著'}，${view.offers.length} 件，信譽 ${view.rep}）`)
            g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: payFor(g, row.offer as never, fixerRow?.npc ?? '') } as never))
            accepted = true
            mark('接委託')
          })
          if (!accepted) {
            await step('繞過（B2）：模板生成的委託', () => {
              const fx = g.k.content.get<{ id: string; kinds: string[]; npc: string }>('fixer', fixerId)
              if (!fx) throw new Error(`沒有中間人 ${fixerId}`)
              const types = eligibleTypes(g.k, fx)
              const offer = types.length ? pushedOffer(g.k, g.state, fx as never, `formal-full/${origin}`, types[0]!.id) : null
              if (!offer) throw new Error(`生成失敗（可生成的類型 ${types.length}：${types.map((t) => t.id).join('、')}）`)
              g.commit(accept(g.k, g.state, { id: offer.id, fixer: fx.id }, { pay: payFor(g, offer as never, fx.npc) } as never))
              mark(`繞過：生成的委託（${types[0]!.id}）`)
            })
          }
        }

        // 5. 戰鬥：一般敵人打贏、具名的柊（en_nm_pth_gunner_2，defeat df_duel_hiiragi）打輸
        await step('戰鬥・一般敵人打贏', async () => {
          const pick = { from: 'enemy_pick', faction: 'lonestar', grade: 1, rank: 'minion' }
          g.startBattle({ mode: 'meat', grade: 1, cover: 'medium', allies: partyAll(1) as never, foes: [pick] as never, origin: { escapable: true, place: '測試用的街區' } } as never)
          const r = await fightOut(g)
          if (!r) throw new Error('沒有開起來的戰鬥')
          notes.push(`一般敵人：${r.outcome}；報告 ${r.reports.length} 份；${r.reports.slice(-1).map((x) => x.outcome.summary).join('')}`)
          if (r.outcome !== 'win') throw new Error(`一般敵人沒有打贏（${r.outcome}）`)
          mark('戰鬥（一般，打贏）')
        })
        // 注意：這一戰我方血量給 1（繞過，為了讓輸固定）；輸的路是投降，不是戰鬥內的敗北判定
        await step('戰鬥・具名柊（en_nm_pth_gunner_2）打輸（繞過：我方血量 1）', async () => {
          g.startBattle({ mode: 'meat', grade: 2, cover: 'medium', allies: partyAll(2, 1) as never, foes: [{ from: 'enemy', id: 'en_nm_pth_gunner_2', grade: 2 }] as never, origin: { escapable: true, place: '稻荷神社的參道' } } as never)
          const s = await surrender(g)
          notes.push(`具名柊：投降後報告 ${s.length} 份`)
          const d = defeatOf(g.state)
          if (!d) throw new Error('投降之後沒有等著的戰敗事件')
          notes.push(`等著的戰敗事件：${d.event}（${(C.defeat_event ?? []).find((x) => x.id === d.event) ? '在內容裡' : '不在內容裡'}）`)
          mark('戰鬥（具名，打輸）')
        })
        await step('戰敗事件走完並接受', () => {
          if (!defeatOf(g.state)) throw new Error('沒有等著的戰敗事件（上一步沒有進到戰敗）')
          let n = 0
          while (eventView(g.k, g.state) && n++ < 10) {
            const ev = eventView(g.k, g.state)!
            const o = ev.options.find((x) => !x.locked)
            if (!o) throw new Error(`戰敗事件 ${ev.event} 沒有選得了的選項`)
            g.commit(chooseOption(g.k, g.state, o.id))
          }
          if (defeatOf(g.state)) g.commit(acceptDefeat(g.k, g.state))
          notes.push(`戰敗走完後人在：${g.state.location.block ?? '?'} ${g.state.location.facility ?? ''}；時間 ${g.state.time.day} 天 ${g.state.time.hour} 點`)
          mark('戰敗接受')
        })

        // 6. BOND 線：第 1 天被擋的原因分佈；繞過補旗標後開一條
        const bonds = (C.quest ?? []).filter((x) => x.line === 'bond') as { id: string; nodes?: { id: string }[]; start?: { requires?: { flags?: string[] } } }[]
        await step('BOND 線・第 1 天被擋的原因', () => {
          const dist: Record<string, number> = {}
          const ex: Record<string, string> = {}
          for (const q of bonds) {
            const r = startBlock(g.k, g.state, q.id)
            if (r === null) { dist['開得起來'] = (dist['開得起來'] ?? 0) + 1; continue }
            const c = classify(r)
            dist[c] = (dist[c] ?? 0) + 1
            ex[c] ??= `${q.id}：${r}`
          }
          notes.push(`BOND 被擋的分佈 ${JSON.stringify(dist)}；例：${Object.values(ex).join(' ｜ ')}`)
          mark('BOND 分析')
        })
        await step('BOND 線・繞過補旗標後開一條', () => {
          const q = bonds.find((x) => (x.start?.requires?.flags ?? []).length > 0) ?? bonds[0]!
          // 繞過（標明）：先把「契約農場的「巡視」」的結果旗標與派系好感補上，因為 bq 線的前置是它
          const bypassChanges: unknown[] = [{ op: 'flag', key: 'story:fc_blackspring_escort', value: true }]
          for (const f of ['fc_blackspring_released', 'fc_blackspring_returned', 'fc_blackspring_to_bare']) bypassChanges.push({ op: 'flag', key: `story:${f}`, value: true })
          g.commit(systemDraft('test.bypass_prereq_patrol', bypassChanges as never, '（繞過）契約農場的「巡視」完成') as never)
          const req = (q.start?.requires ?? {}) as { flags?: string[]; flags_any?: string[]; affinity?: Record<string, { min: number }> }
          const flagKeys = [...(req.flags ?? []), ...(req.flags_any ?? []).slice(0, 1)]
          for (const f of flagKeys) g.commit(systemDraft('test.bypass_flag', [{ op: 'flag', key: `story:${f}`, value: true }], `（繞過）旗標 ${f}`) as never)
          for (const [npc, { min }] of Object.entries(req.affinity ?? {})) {
            const now = meterOf(g.k, g.state, 'affinity', npc)
            if (now < min) g.commit(systemDraft('test.bypass_affinity', [{ op: 'meter', kind: 'affinity', key: npc, delta: min - now }], `（繞過）${npc} 親密度補到 ${min}`) as never)
          }
          const r = startBlock(g.k, g.state, q.id)
          if (r !== null) throw new Error(`補了旗標與親密度還是擋：${r}`)
          const plan = startPlan(g.k, g.state, q.id)
          if (!plan) throw new Error('startPlan 回 null')
          g.commit(systemDraft('quest.start', plan.changes, `開始「${plan.title}」。`) as never)
          const n0 = (C.quest ?? []).find((x) => x.id === q.id) as { nodes: { id: string; at?: { block?: string; facility?: string } }[] }
          const at0 = n0.nodes[0]?.at
          if (at0?.block && at0.block !== g.state.location.block) bypassPlace(g, at0.block, at0.facility, '繞過：放到任務點的地方')
          // hereMatches 還比對地圖與標記：走到任務點的標記（facility）上
          if (at0?.facility) { try { walkTo(g, at0.facility) } catch (e) { notes.push(`BOND 走到任務點標記 ${at0.facility} 失敗：${(e as Error).message}`) } }
          try {
            g.commit(openNode(g.k, g.state, q.id, String(q.nodes![0]!.id)))
          } catch (e) {
            // 印三樣：節點的 at 原始資料、現在的位置、currentMapKind
            notes.push(`BOND 擋開窗（${q.id} 節點 ${q.nodes![0]!.id}）：at 原始＝${JSON.stringify(at0)}；位置＝${JSON.stringify(g.state.location)}；mapKind＝${JSON.stringify(currentMapKind(g.k, g.state))}`)
            throw e
          }
          mark(`BOND 線（${q.id}，繞過補旗標與地點）`)
        })

        // 7. org_corp：只有 corp 出身；繞過 B1，把人放到各節點的街區，一路走到「打一場」
        if (origin === 'corp') {
          await step('org_corp 開場・繞過 B1 走到任務點', () => {
            const why = startBlock(g.k, g.state, 'org_corp')
            notes.push(`org_corp 開場的 startBlock：${why ?? '開得起來'}`)
            const plan = startPlan(g.k, g.state, 'org_corp')
            if (plan) g.commit(systemDraft('quest.start', plan.changes, '開始 org_corp。') as never)
            notes.push(`org_corp 開場後 windowOf：${windowOf(g.state) ? '有' : '沒有'}；perks：${JSON.stringify((g.state.actors[g.state.pc!] as unknown as { perks?: unknown }).perks ?? null)}`)
            // 任務點要人站在地點上才開（quest.open 是地點的用法）：照節點順序，每個節點先放到它的街區，再開它的窗
            const q = (C.quest ?? []).find((x) => x.id === 'org_corp') as { nodes: { id: string; at?: { block?: string; facility?: string }; kind?: string; options?: { label: string }[] }[] }
            for (const node of q.nodes) {
              if (g.battle) break
              if (node.at?.block && node.at.block !== g.state.location.block) bypassPlace(g, node.at.block, node.at.facility, '繞過 B1')
              try { g.launch('quest', { quest: 'org_corp', node: node.id }) } catch (e) { notes.push(`org_corp 節點 ${node.id} 開不了：${(e as Error).message}`); continue }
              clearPending(g, notes)
              if (!windowOf(g.state)) { notes.push(`org_corp 節點 ${node.id} 開了但沒有窗`); continue }
              const label = node.kind === 'choice' ? (node.options?.find((o) => o.label === '打一場')?.label ?? node.options?.[0]?.label) : undefined
              g.commit(actNode(g.k, g.state, label))
              notes.push(`org_corp 節點 ${node.id}（${node.kind}${label ? `，選「${label}」` : ''}）完成`)
              // 檢定之後窗還開著（結果、續的一步）：照第一個選項再走，直到窗關
              for (let i = 0; windowOf(g.state) && !g.battle && i < 4; i++) {
                const w = windowOf(g.state)!
                const next = (C.quest ?? []).find((x) => x.id === 'org_corp') as { nodes: { id: string; kind?: string; options?: { label: string }[] }[] }
                const nd = next.nodes.find((x) => x.id === w.node)
                const lab = nd?.kind === 'choice' ? (nd.options?.find((o) => o.label === '打一場')?.label ?? nd.options?.[0]?.label) : undefined
                notes.push(`org_corp 節點 ${w.node} 還開著，續一步（${nd?.kind ?? '?'}）`)
                g.commit(actNode(g.k, g.state, lab))
              }
            }
            mark('org_corp 走到打一場')
          })
          await step('org_corp・打輸後接上 df_corp_stairwell', async () => {
            if (!g.battle) throw new Error('org_corp 沒有開戰鬥（打一場之後沒有 battle）')
            // 投降前：玩家前公司那一點（requires.origin.corp）開得了窗嗎（只看窗，不打）
            const corpNode = corpNodeOf(g)
            const pre = probeOpen(g, corpNode)
            notes.push(`org_corp 前公司點 ${corpNode ?? '無'} 投降前：${pre}`)
            await surrender(g)
            const d = defeatOf(g.state)
            if (!d) throw new Error('org_corp 打輸之後沒有等著的戰敗事件')
            notes.push(`org_corp 戰敗事件：${d.event}`)
            if (d.event !== 'df_corp_stairwell') throw new Error(`戰敗事件是 ${d.event}，不是 df_corp_stairwell`)
            let n = 0
            while (eventView(g.k, g.state) && n++ < 10) {
              const ev = eventView(g.k, g.state)!
              const o = ev.options.find((x) => !x.locked)
              if (!o) throw new Error(`df_corp_stairwell 的選項都選不了（${ev.event}）`)
              g.commit(chooseOption(g.k, g.state, o.id))
            }
            if (defeatOf(g.state)) g.commit(acceptDefeat(g.k, g.state))
            const flags = Object.keys(g.state.flags ?? {}).filter((k) => k.includes('org_corp'))
            notes.push(`org_corp 走完後的旗標：${flags.join('、') || '無'}`)
            mark('org_corp 戰敗接上')
          })
          await step('org_corp・「12 點」（item_lost 之後的戰鬥節點窗是否被擋）', () => {
            const q = (C.quest ?? []).find((x) => x.id === 'org_corp') as { nodes: { id: string; at?: { block?: string; facility?: string }; kind?: string }[] }
            const battleNodes = q.nodes.filter((n) => /^3/.test(n.id))
            const res: string[] = []
            const corp = pcOriginMarks(g.state).corp ?? '（未記）'
            notes.push(`org_corp 前公司點 ${corpNodeOf(g) ?? '無'} 投降後：${probeOpen(g, corpNodeOf(g))}`)
            for (const node of battleNodes) {
              if (node.at?.block && node.at.block !== g.state.location.block) bypassPlace(g, node.at.block, node.at.facility, '繞過 B1（12 點檢查）')
              try {
                g.launch('quest', { quest: 'org_corp', node: node.id })
                res.push(`${node.id}：開了${windowOf(g.state) ? '（有窗）' : '（沒有窗）'}`)
              } catch (e) {
                res.push(`${node.id}：擋（${(e as Error).message.slice(0, 40)}）`)
              }
            }
            notes.push(`org_corp「12 點」檢查（item_lost 之後；玩家的前公司 origin.corp=${corp}）：${res.join('；')}；旗標 story:org_corp_item_lost=${(g.state.flags ?? {})['story:org_corp_item_lost'] ?? '無'}`)
            mark('org_corp 12 點檢查')
          })
        }

        // 8. 商店：照 shopView 的可買條件挑（buyBlock 是 null 才買）
        await step('商店買賣', () => {
          const shops = (C.shop ?? []) as { id: string; block: string; district?: string }[]
          const here = g.state.location.block
          // 挑有現貨的店：現貨來自 stockOf；每一件照 buyBlock（同 shopView 的可買條件）過一遍，找到能買的那一件
          const withStock = shops.filter((s) => stockOf(g.k, g.state, s.id).length > 0)
          const shop = withStock.find((s) => s.block === here) ?? withStock[0]
          if (!shop) throw new Error(`所有店的現貨都是 0（${shops.length} 間）`)
          if (shop.block !== here) bypassPlace(g, shop.block, undefined, '繞過：放到店的街區')
          const rowItems = stockOf(g.k, g.state, shop.id).map((r) => r.item)
          const pay = (['cash', 'cred'] as const).find((p) => rowItems.some((it) => !buyBlock(g.k, g.state, shop.id, it, 1, p)))
          if (!pay) {
            const why = [...new Set(rowItems.map((it) => buyBlock(g.k, g.state, shop.id, it, 1, 'cred') ?? ''))].slice(0, 2).join('；')
            throw new Error(`店 ${shop.id} 的 ${rowItems.length} 件現貨都買不到：${why}`)
          }
          const item = rowItems.find((it) => !buyBlock(g.k, g.state, shop.id, it, 1, pay))!
          const cart = { buy: [{ item, qty: 1 }], pay }
          const plan = planCheckout(g.k, g.state, shop.id, cart)
          if (plan.problems.length) throw new Error('結帳被擋：' + plan.problems[0])
          g.commit(checkout(g.k, g.state, shop.id, cart))
          notes.push(`買到 ${item}（${pay}）於 ${shop.id}`)
          mark('買')
        })

        // 9. 存檔再讀檔
        await step('存檔再讀檔', () => {
          const snap = g.save('manual')
          const h = stateHash(g.state)
          passTime(g, 30)
          expect(g.load(snap)).toBeNull()
          expect(stateHash(g.state)).toBe(h)
          mark('存讀')
        })

        // 10. 推進 14 天：later、npc_life、輿論、世界書揭露旗標
        const seen = new Set<string>()
        const before = new Set(Object.keys(g.state.flags ?? {}))
        await step('推進 14 天', () => {
          const target = g.state.time.day + 14
          const rs = passUntil(g, { day: target, hour: 9 })
          for (const r of rs) seen.add(String(r.action ?? '').split('.')[0] ?? '')
          mark(`推進到第 ${target} 天`)
        })
        const newFlags = Object.keys(g.state.flags ?? {}).filter((k) => !before.has(k))
        notes.push(`推進 14 天後的報告前綴：${[...seen].sort().join('、')}`)
        notes.push(`新旗標（${newFlags.length}）：${newFlags.slice(0, 40).join('、') || '無'}`)
      })
    }, 900_000)
  }

  afterAll(() => {
    console.log('ROUTE 總表')
    for (const r of rows) {
      console.log(`ROUTE ${r.origin}：${r.route.join(' → ')}`)
      console.log(`ROUTE ${r.origin} 斷點：${r.breakpoint ?? '（無，走完）'}`)
      for (const n of r.notes) console.log(`ROUTE ${r.origin} 註：${n}`)
    }
  })
})

void playStage
void go
void latestJob
void eligibleTypes
void C
