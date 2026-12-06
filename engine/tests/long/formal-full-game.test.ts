// 長冒煙：正式世界整局（SMOKE-formal-full；dev/work/SMOKE-formal-full.md）。用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）跑七個出身。
// 每個出身：建角 → 在家（睡覺、換衣服）→ 移動到別的區 → 接委託並結算 → 打贏 → 打輸（戰敗事件接不接得上）→ 任務線（org_<出身> 開場、一條 BOND 線）
// → 商店買賣 → 存檔再讀檔 → 推進數天（later、npc_life、輿論、世界書揭露旗標有沒有機會觸發）。固定種子、AI 關閉。
//
// 兩種步驟：
//   正常：照玩家的路走（建角、睡覺、換衣服、移動、接委託、任務線、商店）。
//   繞過（標 ⟦繞過⟧）：B1、B2 還沒修好時的診斷分支，讓後半段先測得到。繞過的步驟在路線裡寫成「繞過：…」，不是正常通過。
//     - 移動繞過：把角色放到住處以外、有站的街區的站標記上，並把那一站記成去過（transit.visit）。
//     - 委託繞過：看板沒有委託時，直接拿一件委託模板生成的委託（fixer.pushedOffer）接下。
// 軟斷點：除了建角，每一步斷了只記成軟斷點（寫在註裡），不擋後面的步驟；最後有任一軟斷點，該出身的 it 會紅。
//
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
import { checkout, planCheckout } from '../../src/features/trade'
import { stockOf } from '../../src/features/trade/model'
import { actNode, openNode } from '../../src/features/quest/run'
import { startBlock, startPlan } from '../../src/features/quest/start'
import { advance, alight, board as boardRide, wait } from '../../src/features/transit'
import { dressDraft } from '../../src/features/gear/dress'
import { stationHere, stationsOf, transitOf } from '../../src/features/transit/model'
import { taxi } from '../../src/features/transit/trip'
import { flow, passTime, passUntil, playStage, rideTo, stateHash, surrender } from '../../src/testkit'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const SOFT = '軟斷點'

type Row = { origin: string; route: string[]; breakpoint: string | null; notes: string[] }
const rows: Row[] = []

/** 一局新的正式世界：嚴格模式、AI 關閉、所有功能。 */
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
  return {
    name: '露', gender: 'female', age: 24, origin,
    ...(favor ? { originChoice: { favor } } : {}),
    attrPick, attrBonus, skills: {}, perks: [],
  }
}

/** 系統草稿：只在繞過時用（記一份 system 報告，變更照傳入的）。 */
function systemDraft(action: string, changes: unknown[], summary: string) {
  return { kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } }
}

/** 找出住處以外、有站、而且站在街區上的一站（繞過移動用）。 */
function bypassStation(g: Game) {
  const here = String(g.state.location.block ?? '')
  return stationsOf(g.k).find((s) => s.block !== here)
}

/** ⟦繞過⟧ 移動：角色放到那一站的標記上，並記成去過。 */
function bypassToStation(g: Game, st: ReturnType<typeof bypassStation>): void {
  if (!st) throw new Error('沒有別的街區的站可以繞過去')
  const district = String((FORMAL.content.block ?? []).find((b) => b.id === st.block)?.district ?? '')
  g.commit(systemDraft('test.bypass_move', [
    { op: 'location', to: { district, block: st.block, facility: st.at } },
    { op: 'transit.visit', station: st.key },
    // ⟦繞過⟧ 開局帳戶是 0（錢在現金）；補一筆帳戶錢，讓地鐵、商店的帳戶付款能走
    { op: 'cred', delta: 5000 },
  ], `（繞過）角色被放到 ${st.block} 的 ${st.at}，並記成去過 ${st.key}；帳戶補 5000。`) as never)
}

/** 眼前有事要先回應（事件、睡覺之後的開場）：照第一個選得了的選項走完，回傳走過幾件。 */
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

/** 地鐵一趟：上車、等車、一站一站坐、下車；每一步之前先把車上跳出來的事照第一個選項走完（事件會擋住下一步）。 */
function rideStops(g: Game, line: string, dest: string, notes: string[]): void {
  const clear = () => clearPending(g, notes)
  g.commit(boardRide(g.k, g.state, { line, pay: 'cred', dest }))
  clear()
  g.commit(wait(g.k, g.state))
  clear()
  for (let i = 0; i < 20; i++) {
    const r = g.commit(advance(g.k, g.state))
    clear()
    if (r.some((x) => x.outcome.summary.includes('這是你要去的那一站'))) break
  }
  g.commit(alight(g.k, g.state))
  clear()
}

/** 委託的付法：照委託本身的付法表取第一個可以用的（不自己猜）。 */
function payFor(g: Game, offer: { commission: string; reward: unknown; id: string; fixer: string }, npc: string) {
  const opts = payOptions(g.k, offer as never, npc)
  const ok = opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0]
  if (!ok) throw new Error('這件委託沒有任何付法')
  return ok.id
}

function runRoute(origin: string, body: (step: StepFn, g: Game, route: string[], notes: string[]) => Promise<void>): Promise<void> {
  const route: string[] = []
  const notes: string[] = []
  const f = flow(`正式世界・${origin}`)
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
  let current: Game | null = null
  return (async () => {
    const g = newFormal()
    current = g
    await body(step, g, route, notes)
    const soft = notes.filter((n) => n.startsWith(SOFT))
    rows.push({ origin, route, breakpoint: soft[0] ?? null, notes })
    if (soft.length) throw new Error(`斷了 ${soft.length} 處（見 ROUTE ${origin} 註），第一處：${soft[0]}`)
  })().catch((e: Error) => {
    rows.push({ origin, route, breakpoint: e.message, notes })
    throw e
  })
}
type StepFn = <T>(label: string, fn: () => T | Promise<T>) => Promise<T | undefined>

describe('正式世界整局冒煙（SMOKE-formal-full）', () => {
  for (const origin of ORIGINS) {
    it(`出身 ${origin}：建角 → 在家 → 移動 → 委託 → 打贏 → 打輸 → 任務線 → 商店 → 存讀 → 推進數天`, async () => {
      await runRoute(origin, async (step, g, route, notes) => {
        const mark = (s: string) => route.push(s)
        const fixerId = String((FORMAL.content.origin ?? []).find((o) => o.id === origin)?.fixer ?? '')
        const fixerRow = (FORMAL.content.fixer ?? []).find((x) => x.id === fixerId) as { id: string; npc: string; kinds: string[] } | undefined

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
          const kit = (FORMAL.content.origin ?? []).find((o) => o.id === origin) as { kit_free?: { id: string }[] } | undefined
          const wear = kit?.kit_free?.find((x) => x.id.startsWith('wear_'))
          if (!wear) { notes.push('kit_free 沒有 wear_ 開頭的服裝，換衣服跳過'); return }
          g.commit(dressDraft(g.k, g.state, { items: [{ item: wear.id }], by: '主角自己', until: 'manual' } as never))
          mark('換衣服')
        })

        // 3. 移動到別的區：先試正常的（計程車只載去過的站）；不行就繞過（標記）
        let movedOk = false
        await step('移動到別的區', () => {
          const here = String(g.state.location.block ?? '')
          const visited = transitOf(g.state).visited
          const st = stationsOf(g.k).find((s) => s.block !== here && visited.includes(s.key))
          if (!st) throw new Error(`沒有去過別的街區的站（去過的：${visited.join('、') || '無'}），計程車與地鐵都到不了別的區`)
          for (const d of taxi(g.k, g.state, st.key)) g.commit(d)
          mark('移動（計程車）')
          movedOk = true
        })
        if (!movedOk) {
          await step('繞過：移動到有站的街區', () => {
            bypassToStation(g, bypassStation(g))
            mark('繞過：移動到站')
          })
          // 繞過之後走地鐵到另一站（站上有車）
          await step('繞過後・地鐵到另一站', () => {
            const onStation = stationHere(g.k, g.state)
            if (!onStation) throw new Error('繞過之後沒有站在站的標記上')
            const line = (FORMAL.content.transit_line ?? []).find((l) => (l.id as string) === onStation.lines[0]!.line) as { id: string; stops: { id: string; block: string }[] }
            const dest = line.stops.find((s) => s.block !== g.state.location.block)
            if (!dest) throw new Error('這條線沒有別的區的站')
            rideStops(g, line.id, dest.id, notes)
            mark('移動（地鐵）')
          })
        }

        // 4. 接委託並結算
        let accepted = false
        await step(`接委託（中間人 ${fixerId}）`, () => {
          const view = board(g.k, g.state, fixerId)
          const row = view.offers.find((r) => !r.block)
          if (!row) throw new Error(`看板沒有接得了的委託（${view.open ? '開著' : view.reason ?? '關著'}，${view.offers.length} 件，信譽 ${view.rep}）`)
          g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: payFor(g, row.offer as never, fixerRow?.npc ?? '') } as never))
          mark('接委託')
          accepted = true
        })
        if (!accepted) {
          // ⟦繞過⟧ 看板沒有委託：拿一件委託模板生成的委託（照中間人能生的類型）
          await step('繞過：模板生成的委託', () => {
            const fx = g.k.content.get<{ id: string; kinds: string[]; npc: string }>('fixer', fixerId)
            if (!fx) throw new Error(`沒有中間人 ${fixerId}`)
            const types = eligibleTypes(g.k, fx)
            if (types.length === 0) throw new Error('中間人沒有可以生成的委託類型')
            const offer = pushedOffer(g.k, g.state, fx as never, `formal-full/${origin}`, types[0]!.id)
            if (!offer) throw new Error(`生成 ${types[0]!.id} 失敗`)
            g.commit(accept(g.k, g.state, { id: offer.id, fixer: fx.id }, { pay: payFor(g, offer as never, fx.npc) } as never))
            mark(`繞過：生成的委託（${types[0]!.id}）`)
          })
        }
        // 出發並打第一段
        await step('委託・出發', () => {
          const job = latestJob(g.state)
          if (!job) throw new Error('接了委託卻找不到這一件')
          const at = (job.commission as { block?: string }).block
          if (typeof at === 'string' && at && g.state.location.block !== at) {
            // ⟦繞過⟧ 出發要先走到委託的街區（走路還沒有通）；直接放到那個街區
            const district = String((FORMAL.content.block ?? []).find((b) => b.id === at)?.district ?? '')
            g.commit(systemDraft('test.bypass_job_block', [{ op: 'location', to: { district, block: at } }], `（繞過）角色被放到委託的街區 ${at}。`) as never)
            mark('繞過：走到委託的街區')
          }
          g.commit(go(g.k, g.state, job.id))
          mark('出發')
        })
        await step('委託・打贏並結算（第一段）', async () => {
          const rs = await playStage(g)
          notes.push(`playStage 報告 ${rs.length}`)
          mark('打贏並結算')
        })

        // 5. 打輸：再接一件，投降，看戰敗事件
        await step('打輸・投降進戰敗事件', async () => {
          const offerNext = board(g.k, g.state, fixerId).offers.find((r) => !r.block)
          if (!offerNext) throw new Error('第二件委託沒有可接的')
          g.commit(accept(g.k, g.state, { id: offerNext.id, fixer: offerNext.fixer }, { pay: payFor(g, offerNext.offer as never, fixerRow?.npc ?? '') } as never))
          g.commit(go(g.k, g.state, latestJob(g.state)!.id))
          await playStage(g).catch(() => undefined)
          await surrender(g)
          if (!defeatOf(g.state)) throw new Error('投降之後沒有等著的戰敗事件')
          mark('投降')
        })
        await step('打輸・戰敗事件演完並接受', () => {
          if (!defeatOf(g.state)) throw new Error('沒有等著的戰敗事件（上一步沒有進到戰敗）')
          let n = 0
          while (eventView(g.k, g.state) && n++ < 10) {
            const ev = eventView(g.k, g.state)!
            const o = ev.options.find((x) => !x.locked)
            if (!o) throw new Error(`戰敗事件 ${ev.event} 沒有選得了的選項`)
            g.commit(chooseOption(g.k, g.state, o.id))
          }
          if (defeatOf(g.state)) g.commit(acceptDefeat(g.k, g.state))
          mark('戰敗接受')
        })

        // 6. 任務線
        // ⟦等 B1⟧ org_<出身> 開場：任務點在 B1 修好之前不去測（任務點的街區要走得到）。
        notes.push(`等 B1：org_${origin} 開場線未測（任務點在別的街區，走不到）`)
        await step('任務線・BOND 線開一條（quest start 再開 node）', () => {
          const bonds = (FORMAL.content.quest ?? []).filter((x) => x.line === 'bond') as { id: string; nodes?: { id: string }[] }[]
          if (bonds.length === 0) throw new Error('沒有 BOND 線')
          // 第 1 天能開的第一條 BOND 線（startBlock 說不行的就跳過，並記下有幾條開得起來）
          const q = bonds.find((x) => startBlock(g.k, g.state, x.id) === null)
          notes.push(`BOND 線：共 ${bonds.length} 條，第 1 天能開的 ${bonds.filter((x) => startBlock(g.k, g.state, x.id) === null).length} 條`)
          if (!q) throw new Error(`BOND 線 ${bonds.length} 條第 1 天全都開不起來（startBlock 都有條件擋）`)
          const plan = startPlan(g.k, g.state, q.id)
          if (!plan) throw new Error(`BOND 線 ${q.id} 開不起來（startPlan 回 null）`)
          g.commit(systemDraft('quest.start', plan.changes, `開始任務線「${plan.title}」。`) as never)
          g.commit(openNode(g.k, g.state, q.id, String(q.nodes![0]!.id)))
          mark('BOND 線')
        })

        // 7. 商店買賣（先在現在的街區找店；找不到就 ⟦繞過⟧ 去一間店的街區）
        await step('商店買賣', () => {
          const shops = (FORMAL.content.shop ?? []) as { id: string; block: string; district?: string }[]
          let shop = shops.find((s) => s.block === g.state.location.block && stockOf(g.k, g.state, s.id).length > 0)
          if (!shop) {
            const alt = shops.find((s) => stockOf(g.k, g.state, s.id).length > 0)
            if (!alt) throw new Error('沒有任何一間店有貨')
            notes.push(`繞過：商店 ${alt.id} 不在這個街區，直接放到店的街區（${alt.block}）`)
            g.commit(systemDraft('test.bypass_shop', [{ op: 'location', to: { district: alt.district ?? '', block: alt.block } }], `（繞過）角色被放到 ${alt.id} 的街區。`) as never)
            shop = alt
          }
          const item = stockOf(g.k, g.state, shop.id)[0]!.item
          const cash = { buy: [{ item, qty: 1 }], pay: 'cash' as const }
          const cart = planCheckout(g.k, g.state, shop.id, cash).problems.some((p) => /現金/.test(p)) ? { buy: cash.buy, pay: 'cred' as const } : cash
          const plan = planCheckout(g.k, g.state, shop.id, cart)
          if (plan.problems.length) throw new Error('結帳被擋：' + plan.problems[0])
          g.commit(checkout(g.k, g.state, shop.id, cart))
          mark('買')
        })

        // 8. 存檔再讀檔
        await step('存檔再讀檔', () => {
          const snap = g.save('manual')
          const h = stateHash(g.state)
          passTime(g, 30)
          expect(g.load(snap)).toBeNull()
          expect(stateHash(g.state)).toBe(h)
          mark('存讀')
        })

        // 9. 推進數天：觸發機會（later、npc_life、輿論、世界書揭露旗標）
        const seen = new Set<string>()
        await step('推進數天', () => {
          const target = g.state.time.day + 8
          const rs = passUntil(g, { day: target, hour: 9 })
          for (const r of rs) seen.add(String(r.action ?? '').split('.')[0] ?? '')
          mark(`推進到第 ${target} 天`)
        })
        notes.push(`推進數天後的報告前綴：${[...seen].sort().join('、')}`)
        notes.push(`旗標數：${Object.keys(g.state.flags ?? {}).length}`)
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
