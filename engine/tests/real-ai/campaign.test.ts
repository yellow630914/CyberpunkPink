// 0s 長局：以玩家身分真的玩（使用者 2026-12-09：涵蓋各種事件、任務、地區；不省額度；只用 Haiku 5.5 測穩定性）。
// 模擬玩家每一步看眼前能做的事，照權重挑一件：往沒去過的街區走、進店、買東西、打工、跟附近的人互動、自由行動、睡覺、接委託打一場……
// 遇到事件隨機選一個選項（有時改寫「我要做別的」），遇到場景玩幾回合，遇到戰鬥打完。每一步都經過真的 AI（player.ts 照 ui 的提交路徑）。
// 記涵蓋率（事件、街區、地區、任務、NPC、打工、店、場景、戰敗）與內容面的問題（英文混入、id 外露、重複句、禁忌內容……），
// 寫到 dev/reports/0s-campaign/<出身>.md；所有 AI 正文另存 <出身>-prose.md 給人讀。
// 跑法：cd engine && npm run test:real-ai -- campaign -t hive    （一個出身一局；不加 -t 就七個出身依序跑）
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Report } from '../../src/core/types'
import { buildCreationReport, creationBlocks, lifepathTables } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { sleepBlock, sleepDraft } from '../../src/features/rest'
import { enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { shopsAt, stockOf } from '../../src/features/trade/model'
import { checkout, planCheckout } from '../../src/features/trade/checkout'
import { jobsHere } from '../../src/features/work/view'
import { shift } from '../../src/features/work'
import { nearbyPeople } from '../../src/features/npcs/nearby'
import { interactInput, interactions, meetNpc } from '../../src/features/npcs'
import type { InteractKind } from '../../src/features/npcs/interact'
import { accept, board, go, jobOf, latestJob } from '../../src/features/fixer'
import { payOptions } from '../../src/features/fixer/board'
import { chooseBranch, chooseFace, readRun, retreat } from '../../src/features/commission'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, leaveNode, placeOfState, questLog, questMarkers, windowView } from '../../src/features/quest'
import { defeatOf, acceptDefeat } from '../../src/features/defeat'
import { sceneRawOf } from '../../src/features/scene'
import { stationsOf, transitOf } from '../../src/features/transit/model'
import { taxi, taxiBlock } from '../../src/features/transit'
import { stateHash } from '../../src/testkit'
import { FORMAL, HAS_KEY, Ledger, leaks, realGame, writeLedger, englishIn, applyContentOff } from './kit'
import { draftFor, proseOf } from './flow'
import { Player, fightOutSafe } from './player'
import { LOG_HIDDEN_ACTIONS } from '../../../ui/src/lib/engineView'

const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const STEPS = Number(process.env.CAMP_STEPS ?? 150)
/** 進度檔（跑長局時看得到走到哪；放系統暫存資料夾，不進 repo） */
const PROGRESS = `${tmpdir()}/`
const OUT = fileURLToPath(new URL('../../../dev/reports/0s-campaign/', import.meta.url))

/** 玩家會打的自由行動（語氣、目的各不同；照當下地點的名字換進去）。 */
const FREE_LINES = [
  '我在{place}四處看看，留意有沒有什麼不對勁的地方', '我找個角落坐下，聽旁邊的人在聊什麼', '我問路過的人最近這一帶有什麼新鮮事',
  '我在{place}找找有沒有人在徵臨時工', '我檢查一下身上的裝備有沒有哪裡壞了', '我買一杯最便宜的飲料，順便跟老闆搭話',
  '我試著打聽阿蓮最近在忙什麼', '我盯著街上的監視器，看看它轉向哪裡', '我在牆上的塗鴉裡找有沒有幫派留下的記號',
  '我幫一個提著重物的老人把東西搬上樓', '我跟蹤一個看起來鬼鬼祟祟的人一小段路', '我拿出終端，查一下附近的懸賞',
  '我在{place}的攤子之間殺價，想用最少的錢買到吃的', '我靠著欄杆抽菸，裝作若無其事地觀察人群', '我試著跟附近的店員打好關係',
  '我在網路上搜尋{place}最近發生過的事', '我走進一條沒走過的小巷探探路', '我坐在路邊整理今天聽到的消息',
  '我找個安靜的地方小睡十分鐘', '我試著撬開一個被丟在路邊的置物櫃', '我跟一隻流浪的機械貓玩了一會兒',
  '我去看看公告欄上有沒有尋人啟事', '我對著櫥窗整理頭髮，順便看身後有沒有人跟著', '我在{place}找一個能看到整條街的高處',
]
const SCENE_LINES = ['你今天看起來很不一樣。', '慢一點，我想記住這一刻。', '這裡沒有別人，放輕鬆。', '說說你喜歡什麼。', '我叫{pc}，別忘了。']
const OTHER_LINES = ['我先不理這件事，轉身去看看別的', '我假裝沒看到，繼續做自己的事', '我打電話給認識的人問問看該怎麼辦']

/** 內容面的檢查（正文）：一條規則一個名字。 */
const CONTENT_RULES: Array<[string, RegExp]> = [
  ['英文混入', /[A-Za-z][A-Za-z ,.'"-]{14,}/],
  ['內部 id 外露', /\b[a-z]{2,}_[a-z0-9_]{2,}\b/],
  ['模板或標籤殘留', /\{\{|\}\}|<\/?[a-z_]+>|undefined|NaN|\[object/],
  ['雙句號', /。。/],
  ['未成年用語', /未成年|國中生|小學生|高中生|幼女|幼童|兒童|小孩子/],
  ['懷孕', /懷孕|懷了|胎兒|流產|孕婦/],
  ['血腥', /血肉模糊|內臟|斷肢|肢解|噴血|腦漿|開膛/],
]

/** 一份正文裡重複的長句（12 字以上、同一句出現兩次）。 */
function repeatedSentence(text: string): string | null {
  const seen = new Set<string>()
  for (const s of text.split(/[。！？\n]/).map((x) => x.trim()).filter((x) => Array.from(x).length >= 12)) {
    if (seen.has(s)) return s
    seen.add(s)
  }
  return null
}

/** 照種子的亂數（選擇可以重現；AI 的回答每次不同）。 */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000 }
}

interface Cover {
  events: Map<string, number>; blocks: Set<string>; districts: Set<string>; quests: Set<string>; npcs: Set<string>
  jobs: Set<string>; shops: Set<string>; facilities: Set<string>; actions: Map<string, number>; scenes: number; battles: number; defeats: Set<string>
  free: number; interact: Map<string, number>
}
const newCover = (): Cover => ({ events: new Map(), blocks: new Set(), districts: new Set(), quests: new Set(), npcs: new Set(), jobs: new Set(), shops: new Set(), facilities: new Set(), actions: new Map(), scenes: 0, battles: 0, defeats: new Set(), free: 0, interact: new Map() })
const bump = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1)

for (const origin of ORIGINS) {
  describe.skipIf(!HAS_KEY)(`0s 長局：${origin}`, () => {
    it(`${origin}：${STEPS} 步`, async () => {
      const ledger = new Ledger()
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'full' } })
      const P = new Player(g, ledger)
      const rand = rng([...origin].reduce((a, c) => a * 31 + c.charCodeAt(0), 7))
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
      const cov = newCover()
      const content: string[] = []
      const proseDump: string[] = []
      const timeline: string[] = []
      const seenReports = new Set<string>()
      let saves = 0

      const placeName = (): string => worldView(g.k, g.state).block?.name ?? '這裡'
      const fill = (s: string) => s.replace('{place}', placeName()).replace('{pc}', g.state.pc ? String(g.state.actors[g.state.pc]?.name ?? '露') : '露')

      /** 掃這一步新增的報告：涵蓋率、內容檢查、正文存檔。 */
      const scan = (): void => {
        for (const r of g.state.reports as Report[]) {
          if (seenReports.has(r.id)) continue
          seenReports.add(r.id)
          bump(cov.actions, r.action ?? r.kind)
          const evd = r.timeline.find((b) => b.tag === 'event.open')?.data as { event?: string } | undefined
          if (r.action === 'event.open' && evd?.event) bump(cov.events, evd.event)
          if (r.action?.startsWith('quest.')) for (const c of r.changes) { const q = (c as { quest?: string }).quest; if (q) cov.quests.add(q) }
          if (r.action === 'npc.meet') for (const c of r.changes) { const n = (c as { npc?: string | { id?: string } }).npc; if (typeof n === 'string') cov.npcs.add(n) }
          if (r.action === 'scene.end') cov.scenes++
          if (r.action === 'battle.end') cov.battles++
          if (r.action === 'defeat.pending') { const d = defeatOf(g.state); if (d) cov.defeats.add(d.event) }
          const text = proseOf(r)
          // 日誌不顯示的（text.fill、form.fill、grid.move……）不檢查內容：玩家看不到
          if (LOG_HIDDEN_ACTIONS.has(r.action ?? '')) continue
          const all = [r.outcome.summary, text].join('\n')
          for (const [name, re] of CONTENT_RULES) { const m = all.match(re); if (m) content.push(`【${name}】${r.id}（${r.action}）：「${m[0].slice(0, 40)}」`) }
          const rep = repeatedSentence(all)
          if (rep) content.push(`【重複句】${r.id}（${r.action}）：「${rep.slice(0, 40)}」`)
          if (r.narration?.unchecked?.length) content.push(`【沒過格式檢查】${r.id}（${r.action}）：${r.narration.unchecked.join('；')}`)
          if (text) proseDump.push(`### ${r.id}・${r.action}・第 ${r.time.start.day} 天 ${r.time.start.hour}:${String(r.time.start.minute).padStart(2, '0')}・${String(r.location.block ?? '')}\n\n> ${r.outcome.summary.replace(/\n/g, ' ')}\n\n${text}\n`)
        }
        const b = String(g.state.location.block ?? '')
        if (b) cov.blocks.add(b)
        const d = String(g.state.location.district ?? '')
        if (d) cov.districts.add(d)
      }

      // ---- 每一種動作 ----
      const doEvent = async (): Promise<boolean> => {
        const ev = eventView(g.k, g.state)
        if (!ev) return false
        if (rand() < 0.15) {
          await P.act({ kind: 'free', text: pick(OTHER_LINES) }, '事件裡做別的')
          timeline.push(`事件 ${ev.event}：做別的`)
          return true
        }
        const opts = ev.options.filter((x) => !x.locked)
        if (!opts.length) throw new Error(`事件 ${ev.event} 沒有選得了的選項`)
        const o = pick(opts)
        await P.narrate(() => chooseOption(g.k, g.state, o.id), `事件 ${ev.event}`)
        timeline.push(`事件 ${ev.event}／${o.id}`)
        return true
      }
      const doPending = async (): Promise<void> => {
        for (let i = 0; i < 25; i++) {
          if (await doEvent()) continue
          if (sceneRawOf(g.state)) { const s = await P.playScene(SCENE_LINES.map(fill).sort(() => rand() - 0.5).slice(0, 2), 3 + Math.floor(rand() * 4)); timeline.push(`場景：${s.log.length} 步`); continue }
          if (g.battle) { const r = await fightOutSafe(g); await g.textIdle(); timeline.push(`戰鬥 ${r?.outcome}`); if (r?.outcome !== 'win') lostAt = curStep; continue }
          if (defeatOf(g.state)) { await P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗'); continue }
          break
        }
      }
      let curStep = 0
      let lostAt = -1
      /** 打輸之後這一步之前不再接、不再做委託（不在同一趟裡一直重打；L3） */
      let commissionCooldown = 0
      let sameStage = 0
      let lastStageKey = ''
      const goFacility = async (block: string, marker: string): Promise<void> => {
        await P.goBlock(block)
        await doPending()
        const f = worldView(g.k, g.state).facilities.find((x) => x.marker === marker)
        if (!f?.at) throw new Error(`${block} 沒有 ${marker}`)
        if (!f.open) throw new Error(`${f.name} 不在營業時間`)
        P.walk(f.at)
        await doPending()
        if (!worldView(g.k, g.state).room) { try { await P.narrate(() => enterFacility(g.k, g.state), '進店') } catch { /* 沒有小地圖的設施 */ } }
        cov.facilities.add(`${block}/${marker}`)
      }
      const buyHere = async (shop: ReturnType<typeof shopsAt>[number]): Promise<string | null> => {
        for (const row of stockOf(g.k, g.state, shop).filter((x) => x.left > 0).sort(() => rand() - 0.5).slice(0, 10)) {
          for (const pay of ['cash', 'cred']) {
            const cart = { buy: [{ item: row.item, qty: 1 }], pay } as never
            if (planCheckout(g.k, g.state, shop, cart).problems.length) continue
            await P.narrate(() => checkout(g.k, g.state, shop, cart), '結帳')
            cov.shops.add(shop.id)
            return row.item
          }
        }
        return null
      }
      const blockExits = (): Array<{ to: string }> => {
        const b = (FORMAL.content.block as unknown as Array<{ id: string; exits?: Record<string, { to: string }> }>).find((x) => x.id === g.state.location.block)
        return Object.values(b?.exits ?? {})
      }
      const actions: Array<[string, number, () => Promise<string>]> = [
        ['往別的街區', 5, async () => {
          const ex = blockExits().map((e) => e.to).filter((t) => !t.startsWith('br_') || rand() < 0.5)
          const fresh = ex.filter((t) => !cov.blocks.has(t))
          const to = pick(fresh.length ? fresh : ex)
          if (!to) throw new Error('沒有出口')
          await P.goBlock(to)
          return `→ ${to}`
        }],
        ['搭計程車', 1, async () => {
          const visited = transitOf(g.state).visited
          const st = stationsOf(g.k).filter((s) => visited.includes(s.key) && s.block !== g.state.location.block)
          const s = st.length ? pick(st) : null
          if (!s || taxiBlock(g.k, g.state, s.key)) throw new Error(`叫不到車（${s ? taxiBlock(g.k, g.state, s.key) : '沒有去過的站'}）`)
          await P.narrate(() => taxi(g.k, g.state, s.key), '計程車')
          return `計程車 → ${s.block}`
        }],
        ['進店逛逛', 4, async () => {
          const fs = worldView(g.k, g.state).facilities.filter((f) => f.open && f.at)
          const f = pick(fs.filter((x) => !cov.facilities.has(`${g.state.location.block}/${x.marker}`)).concat(fs))
          if (!f) throw new Error('這裡沒有開著的設施')
          P.walk(f.at!)
          await doPending()
          if (!worldView(g.k, g.state).room) { try { await P.narrate(() => enterFacility(g.k, g.state), '進店') } catch { /* 沒有小地圖的設施 */ } }
          cov.facilities.add(`${g.state.location.block}/${f.marker}`)
          let did = `進 ${f.name}`
          const shops = shopsAt(g.k, String(g.state.location.block), f.marker)
          if (shops.length && rand() < 0.6) {
            const shop = pick(shops)
            for (const row of stockOf(g.k, g.state, shop).filter((x) => x.left > 0).sort(() => rand() - 0.5).slice(0, 8)) {
              const cart = { buy: [{ item: row.item, qty: 1 }], pay: rand() < 0.5 ? 'cash' : 'cred' } as never
              if (planCheckout(g.k, g.state, shop, cart).problems.length) continue
              await P.narrate(() => checkout(g.k, g.state, shop, cart), '結帳')
              cov.shops.add(shop.id)
              did += `，買 ${row.item}`
              break
            }
          }
          const jobs = jobsHere(g.k, g.state)
          if (jobs.length && rand() < 0.5) {
            const j = pick(jobs)
            await P.narrate(() => shift(g.k, g.state, j.id, pick([2, 4, 6])), '打工')
            cov.jobs.add(j.id)
            did += `，打工 ${j.id}`
          }
          await doPending()
          if (worldView(g.k, g.state).room && rand() < 0.7) await P.narrate(() => leaveFacility(g.k, g.state), '出店')
          return did
        }],
        ['跟附近的人互動', 4, async () => {
          const ppl = [...nearbyPeople(g.k, g.state).near, ...nearbyPeople(g.k, g.state).folded].filter((x) => x.npc || x.role === 'npc')
          const who = pick(ppl)
          if (!who) throw new Error('附近沒有人')
          await P.approach(who.id)
          if (!g.state.actors[who.id] || rand() < 0.2) await P.narrate(() => meetNpc(g.k, g.state, who.id), '認識')
          cov.npcs.add(who.id)
          const ok = interactions(g.k, g.state, who.id).filter((x) => x.ok && (x.kind as string).startsWith('npc_') && x.kind !== 'npc_steal' && x.kind !== 'npc_read_bridge' && x.kind !== 'npc_gift')
          const k = pick(ok)
          if (!k) return `見了 ${who.name}（沒有能做的互動）`
          bump(cov.interact, k.kind)
          await P.act(interactInput(g.k, g.state, k.kind as InteractKind, who.id) as never, `${k.name} ${who.name}`)
          return `${k.name} ${who.name}`
        }],
        ['自由行動', 4, async () => { const t = fill(pick(FREE_LINES)); await P.act({ kind: 'free', text: t }); cov.free++; return t }],
        ['休息', 1, async () => {
          if (sleepBlock(g.k, g.state)) throw new Error(`睡不了：${sleepBlock(g.k, g.state)}`)
          await P.narrate(() => sleepDraft(g.k, g.state), '睡覺')
          return '睡覺'
        }],
        ['去打工', 2, async () => {
          // CAMP_JOB：只做這一份工（例如 jb_studio7，驗帶素材的班）
          const jobs = (FORMAL.content.job as unknown as Array<{ id: string; facility: string }>).filter((j) => j.facility.includes('/') && (!process.env.CAMP_JOB || j.id === process.env.CAMP_JOB))
          const j = pick(jobs.filter((x) => !cov.jobs.has(x.id)).concat(jobs))
          const [block, marker] = j.facility.split('/') as [string, string]
          await goFacility(block, marker)
          const here = jobsHere(g.k, g.state).find((x) => x.id === j.id)
          if (!here) throw new Error(`不能：${j.id} 在這裡做不了`)
          await P.narrate(() => shift(g.k, g.state, j.id, pick([2, 4])), '打工')
          cov.jobs.add(j.id)
          await doPending()
          if (worldView(g.k, g.state).room) await P.narrate(() => leaveFacility(g.k, g.state), '出店')
          return `打工 ${j.id}`
        }],
        ['去店裡買東西', 2, async () => {
          const shops = (FORMAL.content.shop as unknown as Array<{ id: string; block?: string; facility?: string }>).filter((x) => x.block && x.facility)
          const sh = pick(shops.filter((x) => !cov.shops.has(x.id)).concat(shops))
          await goFacility(sh.block!, sh.facility!)
          const shop = shopsAt(g.k, sh.block!, sh.facility!).find((x) => x.id === sh.id) ?? shopsAt(g.k, sh.block!, sh.facility!)[0]
          if (!shop) throw new Error(`不能：${sh.id} 不在這裡`)
          const got = await buyHere(shop)
          await doPending()
          if (worldView(g.k, g.state).room) await P.narrate(() => leaveFacility(g.k, g.state), '出店')
          return got ? `在 ${sh.id} 買 ${got}` : `在 ${sh.id} 沒有買得起的`
        }],
        ['跟任務走', 3, async () => {
          if (introView(g.k, g.state)) { await P.narrate(() => acceptIntro(g.k, g.state), '接下來'); return '接下任務的開頭' }
          const open = questLog(g.k, g.state).flatMap((gr) => gr.quests).filter((q) => q.status === 'active').flatMap((q) => q.open.map((n) => ({ q, n })))
          const cand = open.filter((x) => x.n.where && (x.n.where.kind === 'block' || x.n.where.kind === 'npc'))
          const it = pick(cand)
          if (!it) throw new Error(`沒有走得到的任務點（進行中 ${open.length} 個）`)
          if (it.n.where!.kind === 'block') await P.goBlock(it.n.where!.id)
          await doPending()
          const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === it.q.id && (m.node === undefined || m.node === it.n.node))
          if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); if (r.status !== 'applied') throw new Error(`不能：走不到任務點（${r.reason}）`); await doPending() }
          try { g.launch(QUEST_ACTIVITY, { quest: it.q.id, node: it.n.node }) } catch (e) { throw new Error(`不能：開不了任務點（${(e as Error).message}）`) }
          cov.quests.add(it.q.id)
          const did: string[] = []
          for (let i = 0; i < 5; i++) {
            const w = windowView(g.k, g.state)
            if (!w || w.step === 'wait') break
            const opts = w.options.filter((o) => !o.locked)
            if (opts.length) { const o = pick(opts); await P.narrate(() => actNode(g.k, g.state, o.label), '任務'); did.push(o.label); await doPending(); continue }
            if (w.action && !w.action.locked) { await P.narrate(() => actNode(g.k, g.state), '任務'); did.push(String(w.action.kind)); await doPending(); continue }
            if (w.can_leave) { await P.narrate(() => leaveNode(g.k, g.state), '先放著'); did.push('先放著') }
            break
          }
          return `任務 ${it.q.title}／${it.n.title}：${did.join('、') || '（沒有動作）'}`
        }],
        ['接委託', 0.7, async () => {
          if (curStep < commissionCooldown) throw new Error('不能：剛打輸，先不接委託')
          if (latestJob(g.state)) throw new Error('手上已經有委託')
          const fx = (FORMAL.content.fixer as unknown as Array<{ id: string; npc: string }>)
          for (const f of fx) {
            const v = board(g.k, g.state, f.id)
            if (!v.open) continue
            const row = (v.offers as unknown as Array<{ id: string; fixer: string; block?: string | null; offer: { commission?: { stages?: Array<{ faces?: Record<string, unknown> }> } } }>).find((r) => !r.block && r.offer.commission?.stages?.[0]?.faces?.meat)
            if (!row) continue
            const opts = payOptions(g.k, row.offer as never, f.npc)
            await P.narrate(() => accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as { block?: string | null }).block) ?? opts[0])?.id } as never), '接委託')
            return `接 ${latestJob(g.state)?.title}（${f.id}）`
          }
          throw new Error('這裡沒有接得了的委託（中間人不在或看板空）')
        }],
        ['做委託的一個階段', 1.5, async () => {
          const job = latestJob(g.state)
          // 任務點開出來的委託（例：阿蓮「帳」的押金）不是中間人接的，沒有 latestJob，但副本已經開著：照樣打
          if (!job && !readRun(g.state)) throw new Error('沒有委託')
          if (curStep < commissionCooldown && !readRun(g.state)) throw new Error('不能：剛打輸，先不做委託')
          if (job && !readRun(g.state)) {
            const cb = job.commission.block
            if (typeof cb === 'string' && cb && cb !== g.state.location.block) await P.goBlock(cb)
            await doPending()
            await P.narrate(() => go(g.k, g.state, job.id), '出發')
            await doPending()
          }
          const r0 = readRun(g.state)
          const status = () => (job ? jobOf(g.state, job.id)?.status : '任務的委託')
          if (!r0) return `委託 ${status()}`
          if (r0.step !== 'branch' && r0.step !== 'play') { await P.narrate(() => chooseFace(g.k, g.state, 'meat'), '選面'); await doPending() }
          if (readRun(g.state)?.step === 'branch') { await P.narrate(() => chooseBranch(g.k, g.state, 'assault'), '選分支'); await doPending() }
          const run = readRun(g.state)
          if (!run) return `委託 ${status()}`
          const face = run.def.stages[run.stage - 1]?.faces.meat as unknown as { post?: string; goal?: { kind: string; at: string } } | undefined
          for (const to of [face?.post, face?.goal?.at].filter((x): x is string => !!x)) { if (readRun(g.state)?.step === 'play') { await P.walkOrOpen(to, to); await doPending() } }
          if (readRun(g.state)?.step === 'play' && rand() < 0.3) await P.narrate(() => retreat(g.k, g.state), '撤退')
          await doPending()
          if (lostAt === curStep) {
            // 打輸了：撤退收掉副本，40 步內不再碰委託（玩家不會一直重打同一趟；L3）
            if (readRun(g.state)) { try { await P.narrate(() => retreat(g.k, g.state), '撤退') } catch { /* 撤不了就算了 */ } await doPending() }
            commissionCooldown = curStep + 40
            return `委託第 ${run.stage} 階段打輸，撤退（${readRun(g.state) ? '還在副本裡' : '出來了'}）`
          }
          return `委託第 ${run.stage} 階段 → ${readRun(g.state)?.step ?? '副本結束'}／${status()}`
        }],
      ]
      // CAMP_ONLY：只做這幾種行動（逗號分隔，例如 去打工）
      if (process.env.CAMP_ONLY) { const keep = process.env.CAMP_ONLY.split(','); actions.splice(0, actions.length, ...actions.filter((x) => keep.includes(x[0]))) }

      // ---- 開局 ----
      await P.step('建角', () => {
        const lifepath: Record<string, string> = {}
        for (const t of lifepathTables(g.k, g.state, { origin })) if (t.options.length) lifepath[t.table] = pick(t.options).id
        const draft = draftFor(g, origin, lifepath)
        const blocks = creationBlocks(g.k, g.state, draft)
        if (blocks.length) throw new Error(blocks.map((b) => b.reason).join('；'))
        g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draft) })
        applyContentOff(g.state)
      })
      expect(g.state.pc).toBeTruthy()
      // 0cg：開局在家裡；出門，出身線的開頭照玩家的做法接下來
      await P.step('出門', async () => { P.note(`出門：${(await P.leaveHome(true)).join('、') || '沒有彈出開頭'}`) })
      scan()

      // ---- 報告（每 50 步與最後各寫一次：外面的逾時砍掉時也留得下東西） ----
      const writeReport = (done: number): void => {
        const C = FORMAL.content
        const t = ledger.totals()
        const pct = (a: number, b: number) => `${a}／${b}（${((a / b) * 100).toFixed(1)}%）`
        const md = [
          `# 0s 長局：${origin}（${done}／${STEPS} 步）`, '', `自動產生（tests/real-ai/campaign.test.ts；${new Date().toISOString()}）。`, '',
          '## 概況', '',
          `- 遊戲時間：到第 ${g.state.time.day} 天 ${g.state.time.hour} 點；斷掉的步 ${fails}；存讀 ${saves} 次`,
          `- AI：${t.calls} 次呼叫、${t.input + t.output + t.cacheRead + t.cacheWrite} token、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`,
          `- 重試 ${P.findings.filter((f) => f.kind === 'retry').length}、用規則代替 ${P.findings.filter((f) => f.kind === 'rules').length}、被擋 ${P.findings.filter((f) => f.kind === 'refused').length}、日誌不一致 ${P.findings.filter((f) => f.kind === 'mismatch').length}`,
          '', '## 涵蓋率', '',
          `- 地區 ${pct(cov.districts.size, (C.district ?? []).length)}：${[...cov.districts].join('、')}`,
          `- 街區 ${pct(cov.blocks.size, (C.block ?? []).length)}`,
          `- 事件 ${pct(cov.events.size, (C.event ?? []).length)}：${[...cov.events.entries()].map(([k, v]) => `${k}${v > 1 ? `×${v}` : ''}`).join('、')}`,
          `- 任務 ${pct(cov.quests.size, (C.quest ?? []).length)}：${[...cov.quests].join('、')}`,
          `- NPC ${cov.npcs.size}；互動 ${[...cov.interact.entries()].map(([k, v]) => `${k}×${v}`).join('、')}；自由行動 ${cov.free}`,
          `- 打工 ${pct(cov.jobs.size, (C.job ?? []).length)}：${[...cov.jobs].join('、')}`,
          `- 店 ${pct(cov.shops.size, (C.shop ?? []).length)}；設施 ${cov.facilities.size}`,
          `- 成人場景 ${cov.scenes}；戰鬥 ${cov.battles}；戰敗事件 ${[...cov.defeats].join('、') || '無'}`,
          `- 報告動作：${[...cov.actions.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join('、')}`,
          '', '## 內容面', '', ...(content.length ? content.map((s) => `- ${s}`) : ['- （沒有）']),
          '', '## 每次呼叫的英文片語（依任務）', '', `- 呼叫 ${ledger.rows.length}；含英文片語的呼叫 ${ledger.rows.filter((r) => englishIn(r.text).length).length}`,
          ...ledger.rows.filter((r) => englishIn(r.text).length).map((r) => `- ［${r.step}］${r.task}：${englishIn(r.text).map((w) => `「${w}」`).join('、')}`),
          '', '## 系統面', '', ...P.findings.filter((f) => f.kind !== 'retry').map((f) => `- 【${f.kind}】［${f.step}］${f.text}`), ...P.notes.filter((n) => n.startsWith('軟斷點')).map((n) => `- ${n}`),
          '', '## 流水帳', '', ...timeline.map((s) => `- ${s}`), '',
        ].join('\n')
        mkdirSync(OUT, { recursive: true })
        if (!leaks(md)) writeFileSync(`${OUT}${origin}.md`, md)
        const prose = `# 0s 長局：${origin} 的 AI 正文（全部）\n\n${proseDump.join('\n')}`
        if (!leaks(prose)) writeFileSync(`${OUT}${origin}-prose.md`, prose)
        writeLedger(`campaign-${origin}`, ledger, { title: `0s 長局 ${origin} 帳本` })
      }

      // ---- 主迴圈 ----
      let fails = 0
      for (let step = 1; step <= STEPS; step++) {
        curStep = step
        await P.step(`#${step}`, async () => {
          await doPending()
          if (readRun(g.state) && curStep < commissionCooldown) { try { await P.narrate(() => retreat(g.k, g.state), '撤退') } catch { /* 撤不了 */ } await doPending() }
          // 副本開著（自己接的或任務開出來的）：副本裡只能做副本的事，先打它
          if (readRun(g.state) && curStep >= commissionCooldown) {
            // 同一階段連打 4 次還過不去（打輸會回到階段開始、時間也退回；L3）：撤退、冷卻
            const key = `${readRun(g.state)!.stage}`
            sameStage = key === lastStageKey ? sameStage + 1 : 1
            lastStageKey = key
            if (sameStage > 4) {
              try { await P.narrate(() => retreat(g.k, g.state), '撤退') } catch { /* 撤不了 */ }
              commissionCooldown = curStep + 40
              timeline.push(`#${step} 同一階段打了 ${sameStage - 1} 次還過不去，撤退`)
              await doPending()
              return
            }
            const c = actions.find((x) => x[0] === '做委託的一個階段')!; const what = await c[2](); timeline.push(`#${step} 第 ${g.state.time.day} 天 ${g.state.time.hour} 點 ${g.state.location.block}：副本：${what}`); await doPending(); return
          }
          const total = actions.reduce((a, x) => a + x[1], 0)
          const order: typeof actions = []
          const pool = [...actions]
          while (pool.length) { let r = rand() * pool.reduce((a, x) => a + x[1], 0); const i = pool.findIndex((x) => (r -= x[1]) < 0); order.push(pool.splice(i < 0 ? 0 : i, 1)[0]!) }
          void total
          for (const [name, , fn] of order) {
            try {
              const what = await fn()
              timeline.push(`#${step} 第 ${g.state.time.day} 天 ${g.state.time.hour} 點 ${g.state.location.block}：${name}：${what}`)
              await doPending()
              return
            } catch (e) {
              const m = (e as Error).message
              if (/沒有|叫不到|睡不了|已經有|不能|擋|不在|走不/.test(m)) continue
              throw e
            }
          }
          throw new Error('每一種動作都做不了')
        })
        scan()
        if (P.notes.at(-2)?.startsWith('軟斷點')) { fails++; timeline.push(`#${step} 斷了：${P.notes.at(-2)}`); await doPending().catch(() => {}) }
        if (step % 10 === 0) writeFileSync(`${PROGRESS}0s-campaign-${origin}.progress`, `${new Date().toISOString()} 第 ${step}／${STEPS} 步；遊戲第 ${g.state.time.day} 天；呼叫 ${ledger.rows.length}；US$${ledger.totals().usd.toFixed(3)}；斷 ${fails}；事件 ${cov.events.size}；街區 ${cov.blocks.size}\n`)
        if (step % 50 === 0) {
          writeReport(step)
          // 存檔會先封存日誌（dev/adr/0034）；先在現在的狀態整理一次，存讀前後才比得起來
          g.archiveLog()
          const h0 = stateHash(g.state)
          const before = JSON.parse(JSON.stringify(g.state))
          const text = g.save()
          if (leaks(text)) content.push('【金鑰】存檔裡有金鑰')
          const why = g.load(text)
          saves++
          if (why || stateHash(g.state) !== h0) content.push(`【存讀】第 ${step} 步存讀之後${why ? `讀不進來：${why}` : `雜湊不同：${stateDiff(before, JSON.parse(JSON.stringify(g.state))).slice(0, 8).join('；')}`}`)
          writeReport(step)
        }
      }

      writeReport(STEPS)
      expect(fails, `斷了 ${fails} 步`).toBeLessThan(STEPS / 5)
    }, 4 * 60 * 60 * 1000)
  })
}

/** 兩份狀態不同的路徑（存讀檢查用；只列前幾條）。 */
function stateDiff(a: unknown, b: unknown, path = '', out: string[] = []): string[] {
  if (out.length >= 20) return out
  if (a === b) return out
  const ao = a && typeof a === 'object', bo = b && typeof b === 'object'
  if (!ao || !bo) { out.push(`${path || '(根)'}：${JSON.stringify(a)?.slice(0, 80)} → ${JSON.stringify(b)?.slice(0, 80)}`); return out }
  const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)])
  for (const k of keys) stateDiff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path ? `${path}.${k}` : k, out)
  return out
}
