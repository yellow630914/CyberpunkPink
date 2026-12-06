// 長冒煙：正式世界整局（SMOKE-formal-full；總指揮派工）。用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）跑七個出身，
// 每個出身從建角走到推進數天：建角 → 在家（睡覺、換衣服）→ 移動到別的區 → 接委託並結算 → 一場打贏 → 一場打輸（看戰敗事件接不接得上）→
// 任務線（org_<出身> 開場線、一條 BOND 線）→ 商店買賣 → 存檔再讀檔 → 推進數天（later、npc_life、輿論、世界書揭露旗標有沒有機會觸發）。
// 固定種子、AI 關閉（全走退路）。
//
// 每個出身是一個 it，用 flow() 逐步走；第一個斷掉的步驟寫在錯誤訊息開頭（「冒煙「條」斷在第 n 步「步名」」），之後的步驟不再跑。
// 斷點清單與路線在跑完後的 console（ROUTE 開頭的行）。這一支只讀、不改資料，斷點的判斷（資料或引擎）交給報告。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-full-game

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { sleepDraft } from '../../src/features/rest'
import { accept, board } from '../../src/features/fixer'
import { eligibleTypes } from '../../src/features/fixer/gen'
import { defeatOf, acceptDefeat } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { checkout, planCheckout } from '../../src/features/trade'
import { actNode, openNode } from '../../src/features/quest/run'
import { flow } from '../../src/testkit'
import { playStage, rideTo, stateHash, surrender, passTime, passUntil, walkTo } from '../../src/testkit'
import { dressDraft } from '../../src/features/gear/dress'
import { stationHere, stationsOf, transitOf } from '../../src/features/transit/model'
import { taxi } from '../../src/features/transit/trip'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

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

/** 建角草稿：六個屬性依上限平分、其他都不買（只給出身必要的欄位）。 */
function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  // 自由點數（attrFree）全部花在屬性加成上，一點一點往六個屬性輪流加，不超過上限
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

function runRoute(origin: string, body: (f: ReturnType<typeof flow>, g: Game, route: string[], notes: string[]) => Promise<void>): Promise<void> {
  const route: string[] = []
  const notes: string[] = []
  const f = flow(`正式世界・${origin}`)
  return body(f, newFormal(), route, notes).then(
    () => {
      // 軟斷點也算斷：路線記錄下來、測試紅，免得看起來是綠的
      const soft = notes.filter((n) => n.startsWith('軟斷點'))
      rows.push({ origin, route, breakpoint: soft[0] ?? null, notes })
      if (soft.length) throw new Error(`走到第 ${route.length} 步之後斷了 ${soft.length} 處（見 ROUTE ${origin} 註）：${soft[0]}`)
    },
    (e: Error) => { rows.push({ origin, route, breakpoint: e.message, notes }); throw e },
  )
}

describe('正式世界整局冒煙（SMOKE-formal-full）', () => {
  for (const origin of ORIGINS) {
    it(`出身 ${origin}：建角 → 在家 → 移動 → 委託 → 打贏 → 打輸 → 任務線 → 商店 → 存讀 → 推進數天`, async () => {
      await runRoute(origin, async (f, g, route, notes) => {
        const mark = (s: string) => route.push(s)
        // 每一步開始前先把眼前的事（事件視窗）照第一個選得了的選項走完：睡覺、委託、移動都可能開事件
        // 只有建角是硬步驟（斷了整條就停）；其餘斷了記成軟斷點（寫在註裡、路線寫成「斷在」），不擋後面的步驟，好看到整局走得到哪裡
        const step = async <T,>(label: string, fn: () => T | Promise<T>): Promise<T | undefined> => {
          try {
            return await f.step(label, () => { clearPending(g, notes); return fn() })
          } catch (e) {
            if (label.startsWith('建角')) throw e
            notes.push(`軟斷點「${label}」：${(e as Error).message.replace(/^冒煙「[^」]*」斷在第 \d+ 步「[^」]*」（[^）]*）：/, '')}`)
            return undefined
          }
        }
        const soft = step

        // 1. 建角（出身、住處、白給）
        await step('建角（出身、住處、白給）', () => {
          const draft = draftFor(g, origin)
          const blocks = creationBlocks(g.k, g.state, draft)
          if (blocks.length) throw new Error('建角被擋：' + blocks.map((b) => `${b.step}：${b.reason}`).join('；'))
          g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
          expect(g.state.pc).toBe('pc')
          clearPending(g, notes)
          mark('建角')
        })

        // 2. 在家：睡覺、換衣服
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

        // 3. 移動到別的區（地鐵）
        await soft('移動到別的區', () => {
          mark(`移動（${moveAway(g, notes)}）`)
        })

        // 4. 接一個委託並結算（出身的中間人）
        const fixer = String((FORMAL.content.origin ?? []).find((o) => o.id === origin)?.fixer ?? '')
        await step(`接委託（中間人 ${fixer}）`, () => {
          const view = board(g.k, g.state, fixer)
          const row = view.offers.find((r) => !r.block)
          if (!row) {
            const fx = g.k.content.get<{ kinds: string[] }>('fixer', fixer)
            const types = eligibleTypes(g.k, fx ?? { kinds: [] })
            throw new Error(`看板上沒有接得了的委託（${view.open ? '開著' : view.reason ?? '關著'}，${view.offers.length} 件；中間人的委託類型 ${fx?.kinds.length ?? 0} 種，其中可以生成的 ${types.length} 種；街頭信譽 ${view.rep}）`)
          }
          g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, {}))
          mark('接委託')
        })
        await step('委託・打贏並結算（第一段）', async () => {
          const rs = await playStage(g)
          notes.push(`playStage 報告 ${rs.length}`)
          mark('打贏並結算')
        })

        // 5. 打輸：再接一件，投降，看戰敗事件
        await step('打輸・投降進戰敗事件', async () => {
          const row = board(g.k, g.state, fixer).offers.find((r) => !r.block)
          if (!row) throw new Error('第二件委託沒有可接的（打輸這一步無法做）')
          g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, {}))
          await playStage(g, 'assault').catch(() => undefined)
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

        // 6. 任務線：org_<出身> 開場線、一條 BOND 線
        await step(`任務線・org_${origin} 開場`, () => {
          const q = (FORMAL.content.quest ?? []).find((x) => String(x.id).startsWith(`org_${origin}`)) as { id: string; nodes?: { id: string }[] } | undefined
          if (!q) throw new Error(`沒有 org_${origin} 開場線`)
          g.commit(openNode(g.k, g.state, q.id, String(q.nodes![0]!.id)))
          g.commit(actNode(g.k, g.state))
          mark('org 開場')
        })
        await step('任務線・BOND 線開一條', () => {
          const q = (FORMAL.content.quest ?? []).find((x) => x.line === 'bond') as { id: string; nodes?: { id: string }[] } | undefined
          if (!q) throw new Error('沒有 BOND 線')
          g.commit(openNode(g.k, g.state, q.id, String(q.nodes![0]!.id)))
          mark('BOND 線')
        })

        // 7. 商店買賣
        await step('商店買賣', () => {
          const shops = (FORMAL.content.shop ?? []) as { id: string; district?: string }[]
          const here = g.state.location as { district?: string }
          const shop = shops.find((s) => s.district === here.district) ?? shops[0]!
          const item = 'it_peachshop_bento'
          // 這間店收現金或帳戶：先試現金，店說不收現金就改用帳戶（cred）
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

/**
 * 移動到別的區：先試地鐵（人已經在某站的標記上才能上車）；不在站上就叫浮空計程車到另一個街區的站（transit.taxi，不需要走到站）。
 * 兩個都不行就丟錯（寫出原因）。回傳用了哪一種。
 */
function moveAway(g: Game, notes: string[]): 'metro' | 'taxi' {
  const here = String(g.state.location.block ?? '')
  // 計程車只載去過的站（transit.visited）；新角色只去過開場的那一站，所以這裡只能找已經去過的站
  const visited = transitOf(g.state).visited
  const st = stationsOf(g.k).find((s) => s.block !== here && visited.includes(s.key))
  if (!st) throw new Error(`沒有去過別的街區的站（去過的：${visited.join('、') || '無'}），計程車與地鐵都到不了別的區`)
  // 先看在不在站上：在站上就用地鐵坐到那一站（同一條線）
  const onStation = stationHere(g.k, g.state)
  if (onStation) {
    const line = onStation.lines[0]!.line
    const dest = stationsOf(g.k).find((s) => s.block !== here && s.lines.some((l) => l.line === line))
    if (dest) { rideTo(g, line, dest.key); return 'metro' }
  }
  notes.push(`車站：${st.key}（${st.block}）；在站上：${onStation ? '是' : '否'}`)
  for (const d of taxi(g.k, g.state, st.key)) g.commit(d)
  return 'taxi'
}

/** 眼前有事要先回應（事件、建角後的開場）：照第一個選得了的選項走完，回傳走過幾件。 */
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
