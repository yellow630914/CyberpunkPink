// 0s 真 AI 白箱：正式世界一整局（dev/work/0s-handoff.md 第 2、3 項）。每一步讓真的 AI 判定、寫正文、算回報與關係，
// 照 ui 的 store 的路徑提交（tests/real-ai/player.ts），檢查 AI 結果寫回狀態、退路與重試、日誌與畫面資料一致、報告收合之後查得到。
// 每一步斷了記成軟斷點，照樣往下走；帳本寫到 dev/reports/0s-runs/formal-game.md。
// 跑法：cd engine && npm run test:real-ai -- formal-game
import { afterAll, describe, expect, it } from 'vitest'
import { buildCreationReport, creationBlocks, lifepathTables } from '../../src/features/creation'
import { enterBlock, enterDraft, exitBlock, exitDraft, insideOf } from '../../src/features/home'
import { sleepBlock, sleepDraft } from '../../src/features/rest'
import { enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { shopsAt, stockOf } from '../../src/features/trade/model'
import { checkout, planCheckout } from '../../src/features/trade/checkout'
import { jobsHere } from '../../src/features/work/view'
import { shift } from '../../src/features/work'
import { exploreFeature } from '../../src/features/explore'
import { markerByMark } from '../../src/testkit/steps'
import { partyUnit, passTime, stateHash, surrender } from '../../src/testkit'
import { rosterView } from '../../src/features/roster'
import { fightOut } from '../../src/testkit/scenarios'
import { accept, board, go, jobOf, latestJob, readFixer } from '../../src/features/fixer'
import { payOptions } from '../../src/features/fixer/board'
import { chooseBranch, chooseFace, readRun, retreat } from '../../src/features/commission'
import { acceptDefeat, defeatOf } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { sceneRawOf } from '../../src/features/scene'
import { nearbyPeople } from '../../src/features/npcs/nearby'
import { interactInput, interactions, meetNpc } from '../../src/features/npcs'
import { resolveReport } from '../../src/core/state/fold'
import { FORMAL, HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, len, proseOf } from './flow'
import { Player, SOFT } from './player'

const SEED = 20261209
const ORIGIN = 'hive'

describe.skipIf(!HAS_KEY)('0s 正式世界一整局（真 AI，Haiku 5.5）', () => {
  const ledger = new Ledger()
  let p: Player | null = null
  afterAll(() => {
    if (!p) return
    const u = p.usageCompare()
    const notes = [
      ...p.findings.map((f) => `【${f.kind}】［${f.step}］${f.text}`),
      `帳本 token ${u.ledger}；日誌（logUsage）記的 ${u.log}`,
      `帳本照任務：${Object.entries(ledger.rows.reduce((m, r) => { m[r.task] = (m[r.task] ?? 0) + r.input + r.output + r.cacheRead + r.cacheWrite; return m }, {} as Record<string, number>)).map(([k, v]) => `${k} ${v}`).join('、')}`,
      `日誌照動作：${Object.entries(p.g.state.reports.reduce((m, r) => { const t = r.narration?.usage; if (t) m[r.action ?? r.kind] = (m[r.action ?? r.kind] ?? 0) + t.input + t.output + t.cacheRead + t.cacheWrite; return m }, {} as Record<string, number>)).map(([k, v]) => `${k} ${v}`).join('、')}`,
      ...p.notes,
    ]
    writeLedger('formal-game', ledger, { title: `0s 正式世界一整局（${ORIGIN}，種子 ${SEED}）`, steps: p.route, notes })
  })

  it('建角 → 在家睡覺 → 自由行動 → 進店買東西 → 打工 → 委託與戰鬥 → 戰敗 → 成人場景 → 存讀檔', async () => {
    const g = realGame(ledger, { ai: { combat_text: true, sceneAi: 'full' } })
    p = new Player(g, ledger)
    const P = p

    await P.step('建角（含生命軌跡）', () => {
      const tables = lifepathTables(g.k, g.state, { origin: ORIGIN })
      const lifepath: Record<string, string> = {}
      for (const t of tables) if (t.options[0]) lifepath[t.table] = t.options[0].id
      const draft = draftFor(g, ORIGIN, lifepath)
      const blocks = creationBlocks(g.k, g.state, draft)
      if (blocks.length) throw new Error('建角被擋：' + blocks.map((b) => `${b.step}：${b.reason}`).join('；'))
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      P.note(`生命軌跡 ${Object.keys(lifepath).length} 張表；人在 ${g.state.location.block}／${g.state.location.facility ?? ''}`)
    })
    expect(g.state.pc, '建角失敗，後面都不用跑').toBeTruthy()
    // 0cg：開局在家裡；出門，出身線的開頭接下來
    await P.step('出門', async () => { P.note(`出門：${(await P.leaveHome(true)).join('、') || '沒有彈出開頭'}`) })
    await P.step('開局的事件', () => P.clear())

    await P.step('在家・進門、睡覺、出門', async () => {
      if (enterBlock(g.k, g.state) === null) await P.narrate(() => enterDraft(g.k, g.state), '進門')
      else P.note(`進不了門：${enterBlock(g.k, g.state)}`)
      const sb = sleepBlock(g.k, g.state)
      if (sb) throw new Error(`睡不了：${sb}`)
      const t0 = JSON.stringify(g.state.time)
      const rs = await P.narrate(() => sleepDraft(g.k, g.state), '睡覺')
      if (JSON.stringify(g.state.time) === t0) throw new Error('睡了時間沒動')
      const rep = g.state.reports.find((r) => r.id === rs[0]?.id)
      P.note(`睡覺的正文 ${len(proseOf(rep))} 字：${proseOf(rep).slice(0, 60)}`)
      if (!proseOf(rep)) P.find('empty', '睡覺的報告沒有正文')
      await P.clear()
      if (insideOf(g.state) && exitBlock(g.k, g.state) === null) await P.narrate(() => exitDraft(g.k, g.state), '出門')
    })

    await P.step('自由行動（判定、回報、關係）', async () => {
      const r = await P.act({ kind: 'free', text: '我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做' })
      const rep = g.state.reports.find((x) => x.id === r.reports[0]?.id)
      const roll = rep?.timeline.find((b) => b.roll)?.roll
      P.note(`自由行動 ${r.status}；骰 ${roll ? `${roll.natural}+…/${roll.dc} → ${roll.degree}` : '無'}；變更 ${rep?.changes.length ?? 0} 筆；正文 ${len(proseOf(rep))} 字`)
      if (!proseOf(rep)) P.find('empty', '自由行動沒有正文')
      await P.clear()
    })

    await P.step('移動：走出口到天井市場', async () => {
      await P.goBlock('b_hive_atrium')
      P.note(`人在 ${g.state.location.block}`)
    })

    await P.step('移動、進店、買東西（0r 設施小地圖）', async () => {
      const view = worldView(g.k, g.state)
      P.note(`這一塊 ${g.state.location.block}：設施 ${view.facilities.map((f) => `${f.marker}${f.name}${f.open ? '' : '(關)'}`).join('、')}`)
      // 照玩家的看法挑：開著、有店、架上有一樣現金或帳戶付得起的
      let pick: { f: (typeof view.facilities)[number]; shop: ReturnType<typeof shopsAt>[number]; cart: never; plan: ReturnType<typeof planCheckout> } | null = null
      const why: string[] = []
      for (const f of view.facilities.filter((x) => x.open && x.at)) {
        for (const shop of shopsAt(g.k, g.state.location.block as string, f.marker)) {
          for (const row of stockOf(g.k, g.state, shop).filter((x) => x.left > 0)) {
            for (const pay of ['cash', 'cred']) {
              const c = { buy: [{ item: row.item, qty: 1 }], pay } as never
              const pl = planCheckout(g.k, g.state, shop, c)
              if (pl.problems.length === 0 && !pick) pick = { f, shop, cart: c, plan: pl }
              else if (pl.problems.length && why.length < 3) why.push(`${shop.id}/${row.item}/${pay}：${pl.problems[0]}`)
            }
          }
        }
      }
      if (!pick) throw new Error(`這一塊沒有買得起的店（${why.join('；')}）`)
      const { shop, cart, plan } = pick
      P.walk(pick.f.at!)
      await P.clear()
      if (!worldView(g.k, g.state).room) await P.narrate(() => enterFacility(g.k, g.state), '進店')
      P.note(`店 ${shop.id}（${pick.f.name}）；買 ${plan.buy.map((l) => `${l.item}×${l.qty}`).join('、')}，付 ${plan.net}`)
      const before = g.state.inventory.length
      await P.narrate(() => checkout(g.k, g.state, shop, cart), '結帳')
      P.note(`背包 ${before} → ${g.state.inventory.length} 格`)
      await P.clear()
      if (worldView(g.k, g.state).room) await P.narrate(() => leaveFacility(g.k, g.state), '出店')
    })

    await P.step('打工（一班 4 小時）', async () => {
      if (worldView(g.k, g.state).room) await P.narrate(() => leaveFacility(g.k, g.state), '出店')
      const f3 = worldView(g.k, g.state).facilities.find((f) => f.marker === 'F3')
      if (f3?.at) { P.walk(f3.at); await P.clear() }
      if (!worldView(g.k, g.state).room) { try { await P.narrate(() => enterFacility(g.k, g.state), '進攤位') } catch (e) { P.note(`進 F3：${(e as Error).message}`) } }
      const here = jobsHere(g.k, g.state)
      P.note(`這裡的工作：${here.map((j) => j.id).join('、') || '無'}`)
      const job = here[0]
      if (!job) throw new Error('站的地方沒有工作（要走到 jb_hive_haul 的設施）')
      await P.narrate(() => shift(g.k, g.state, job.id, 4), '打工')
      await P.clear()
    })


    // ---- 第二段：委託（戰鬥贏）、戰鬥輸與戰敗、成人場景 ----
    const fixerId = String((FORMAL.content.origin ?? []).find((o) => o.id === ORIGIN)?.fixer ?? '')
    const fixerNpc = String((FORMAL.content.fixer ?? []).find((x) => x.id === fixerId)?.npc ?? '')
    let jobId = ''
    await P.step(`委託・到中間人那裡接（${fixerId}）`, async () => {
      await P.goBlock('b_hive_atrium')
      let view = board(g.k, g.state, fixerId)
      // 繞過（標明）：中間人不在店裡時讓時間一小時一小時過去，等到開門（玩家會去別處晃再回來）
      for (let h = 0; h < 24 && !view.open; h++) { passTime(g, 60, '（繞過）等中間人回店裡。'); await P.clear(); view = board(g.k, g.state, fixerId) }
      P.note(`看板：${view.open ? '開著' : view.reason}；${g.state.time.day} 天 ${g.state.time.hour} 點`)
      type Row = { id: string; fixer: string; block?: string | null; offer: { commission?: { stages?: Array<{ faces?: Record<string, unknown> }> } } }
      const row = (view.offers as unknown as Row[]).find((r) => !r.block && !!r.offer.commission?.stages?.[0]?.faces?.meat)
      if (!row) throw new Error(`看板沒有接得了、有地面面的委託（${view.offers.length} 件；${view.open ? '開著' : view.reason ?? '關著'}）`)
      const opts = payOptions(g.k, row.offer as never, fixerNpc)
      const pay = (opts.find((o) => !(o as { block?: string | null }).block) ?? opts[0])?.id
      await P.narrate(() => accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay } as never), '接委託')
      jobId = latestJob(g.state)?.id ?? ''
      if (!jobId) throw new Error('接了之後沒有 active 的委託')
      P.note(`接了 ${latestJob(g.state)?.title}（${jobId}），街區 ${String(latestJob(g.state)?.commission.block ?? '')}`)
    })

    await P.step('委託・出發、每一階段打完（戰鬥結算經 AI）', async () => {
      const job = latestJob(g.state)
      if (!job) throw new Error('手上沒有委託')
      const cb = job.commission.block
      if (typeof cb === 'string' && cb) await P.goBlock(cb)
      await P.clear()
      await P.narrate(() => go(g.k, g.state, job.id), '出發')
      await P.clear()
      const fight = async (): Promise<boolean> => {
        for (let i = 0; i < 6 && g.battle; i++) {
          const r = await fightOut(g)
          await g.textIdle()
          const end = r?.reports.at(-1)
          const rep = end ? g.state.reports.find((x) => x.id === end.id) : undefined
          P.note(`戰鬥 ${r?.outcome}；結算 ${end?.action}，正文 ${len(proseOf(rep))} 字；收了 ${rep?.folded?.length ?? 0} 則`)
          for (const f of rep?.folded ?? []) if (!resolveReport(g.state, (f as { id: string }).id)) P.find('mismatch', `戰鬥收掉的 ${(f as { id: string }).id} 查不到`)
          if (r?.outcome !== 'win') return false
          await P.clear()
        }
        return true
      }
      for (let stage = 0; stage < 4 && jobOf(g.state, jobId)?.status === 'active' && readRun(g.state); stage++) {
        const run0 = readRun(g.state)!
        if (run0.step !== 'branch' && run0.step !== 'play') await P.narrate(() => chooseFace(g.k, g.state, 'meat'), `第 ${run0.stage} 階段選面`)
        await P.clear()
        if (readRun(g.state)?.step === 'branch') await P.narrate(() => chooseBranch(g.k, g.state, 'assault'), `第 ${readRun(g.state)!.stage} 階段選分支`)
        await P.clear()
        const run = readRun(g.state)
        if (!run) break
        // 繞過（標明，同 formal-full-game）：保全崗守備砍成 2 個（待修 #1／B119 縮減回來後拿掉）
        const at = g.state.maps.at
        const inst = at ? (g.state.maps.instances[at.map] as unknown as { ext?: { guards?: Record<string, { foes: unknown[] }> } }) : undefined
        for (const gd of Object.values(inst?.ext?.guards ?? {})) gd.foes = gd.foes.slice(0, 2)
        const face = run.def.stages[run.stage - 1]?.faces.meat as unknown as { post?: string; goal?: { kind: string; at: string } } | undefined
        const tryWalk = async (to: string, what: string): Promise<boolean> => {
          const ok = await P.walkOrOpen(to, `${what} ${to}`)
          if (!ok && !g.battle) P.find('note', `第 ${run.stage} 階段走不到${what} ${to}（人在 ${JSON.stringify(g.gridView()?.at)}）`)
          return ok || !!g.battle
        }
        let won = await fight()
        if (won && face?.post && readRun(g.state)?.step === 'play' && (await tryWalk(face.post, '崗'))) { await P.clear(); won = await fight() }
        if (won && face?.goal && readRun(g.state)?.step === 'play' && (await tryWalk(face.goal.at, '目標'))) {
          await P.clear(); won = await fight()
          if (won && face.goal.kind === 'take' && readRun(g.state)?.step === 'play') { try { await P.narrate(() => exploreFeature.useHere(g.k, g.state, 'take'), '拿目標') } catch (e) { P.note(`拿目標：${(e as Error).message}`) } }
          const exit = markerByMark(g, 'X')
          if (won && exit && readRun(g.state)?.step === 'play' && (await tryWalk(exit, '出口'))) { await P.clear(); won = await fight() }
        }
        P.note(`第 ${run.stage} 階段：${won ? '贏' : '輸'}；之後 step=${readRun(g.state)?.step ?? '（副本結束）'}；委託 ${jobOf(g.state, jobId)?.status}`)
        if (!won) { await P.clear(); break }
      }
      P.note(`委託最後：${jobOf(g.state, jobId)?.status}；待領 ${readFixer(g.state).pending.length} 件；錢 ${JSON.stringify(g.state.money)}`)
    })

    await P.step('委託・收尾（撤退或結算）', async () => {
      if (readRun(g.state)) {
        if (g.battle) await surrender(g)
        await P.clear()
        if (readRun(g.state)) await P.narrate(() => retreat(g.k, g.state), '撤退')
      }
      P.note(`委託 ${jobOf(g.state, jobId)?.status ?? '?'}；待領 ${readFixer(g.state).pending.length} 件`)
    })

    await P.step('戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受', async () => {
      const allies = [0, 1].map((i) => ({ from: 'unit', unit: partyUnit(i, 2 as never, { hp: { now: 1, max: 1 } }) }))
      g.startBattle({ mode: 'meat', grade: 2, cover: 'medium', allies: allies as never, foes: [{ from: 'enemy', id: 'en_nm_pth_gunner_2', grade: 2 }] as never, origin: { escapable: true, place: '稻荷神社的參道' } } as never)
      await surrender(g)
      await g.textIdle()
      const d = defeatOf(g.state)
      if (!d) throw new Error('投降之後沒有等著的戰敗')
      P.note(`等著的戰敗：${d.event}`)
      for (let i = 0; i < 12 && defeatOf(g.state); i++) {
        const ev = eventView(g.k, g.state)
        if (ev) {
          const o = ev.options.find((x) => !x.locked)!
          await P.narrate(() => chooseOption(g.k, g.state, o.id), `戰敗事件 ${ev.event}`, '想要她被押走時還嘴硬，最後只是被搜走錢包、丟在路邊。')
          continue
        }
        if (sceneRawOf(g.state)) { const s = await P.playScene(['……你們到底想怎樣？'], 3); P.note(`戰敗場景：${s.log.join('、')}`); continue }
        await P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗')
      }
      if (defeatOf(g.state)) throw new Error('戰敗走不完')
      await P.clear()
    })

    let sceneEndId = ''
    await P.step('成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾', async () => {
      await P.clear()
      const near = nearbyPeople(g.k, g.state).near.filter((x) => x.role === 'npc' || x.by === 'npcs' || x.by === 'roster')
      P.note(`附近的人：${nearbyPeople(g.k, g.state).near.map((x) => `${x.name}(${x.role ?? x.by})`).join('、') || '無'}`)
      const mates = rosterView(g.k, g.state).members.map((m) => m.id)
      P.note(`名冊：${mates.join('、') || '無'}`)
      const who = near[0]?.id ?? mates[0]
      if (!who) throw new Error('找不到可以調情的對象')
      P.note(`走到旁邊：距離 ${await P.approach(who)}`)
      // 照介面：還不認識的人先「認識」（meetNpc，變成角色），再聊天、再誘惑（npc_seduce；走成人路由與 scene_gate）
      if (!g.state.actors[who]) await P.narrate(() => meetNpc(g.k, g.state, who), '認識')
      const ia = interactions(g.k, g.state, who)
      P.note(`互動：${ia.map((x) => `${x.kind}${x.reason ? `(擋:${x.reason})` : ''}`).join('、')}`)
      const chat = await P.act(interactInput(g.k, g.state, 'npc_chat', who, { text: '問她在這一帶住多久了，最近有沒有什麼新鮮事' }) as never, '聊天')
      P.note(`聊天：${chat.status}；鏈步驟 ${chat.run.steps.map((s) => `${s.id}:${s.status}`).join(' ')}`)
      P.note(`誘惑前再走到旁邊：距離 ${await P.approach(who)}`)
      const sd = await P.act(interactInput(g.k, g.state, 'npc_seduce', who, { text: '靠過去，低聲說今晚不想一個人回去' }) as never, '誘惑')
      P.note(`誘惑：${sd.status}；鏈步驟 ${sd.run.steps.map((s) => `${s.id}:${s.status}`).join(' ')}；進場景 ${sceneRawOf(g.state) ? '是' : '否'}`)
      if (!sceneRawOf(g.state)) {
        // npc_seduce 沒有 chain: adult_action（待修 #29），問不到 scene_gate；改用行動 flirt（adult_action 鏈）對同一個人
        for (let n = 0; n < 3 && !sceneRawOf(g.state); n++) {
          P.note(`flirt 前走到旁邊：距離 ${await P.approach(who)}`)
          const fl = await P.sceneSettle(await g.sceneBegin({ action: { kind: 'flirt', text: '靠過去，低聲說今晚不想一個人回去', target: who } } as never), '調情 flirt')
          const jd = (fl.run?.steps.find((s) => s.id === 'judge')?.result as { judgment?: { degree?: string } } | undefined)?.judgment?.degree
          const gate = fl.run?.steps.find((s) => s.task === 'scene_gate')
          P.note(`flirt 第 ${n + 1} 次：${fl.status}；判定 ${jd ?? '?'}；scene_gate ${gate?.status ?? '無'} ${gate?.result ? JSON.stringify(gate.result).slice(0, 200) : ''}；進場景 ${sceneRawOf(g.state) ? '是' : '否'}${fl.reason ? `；${fl.reason}` : ''}`)
          if (gate?.status === 'done') break
        }
      }
      const b = { reason: sd.reason }
      if (!sceneRawOf(g.state)) {
        P.find('note', `scene_gate 沒讓進場（${b.reason ?? ''}），改用 sceneBegin 直接開（介面的開場面板路徑）`)
        const d = await P.sceneSettle(await g.sceneBegin({ with: [who], nature: 'mutual', mode: 'simple', place_kind: 'private' } as never), '直接開場')
        P.note(`直接開場：${d.status}`)
      }
      if (!sceneRawOf(g.state)) throw new Error('場景開不起來')
      const open = g.state.reports.at(-1)
      P.note(`開場（0o）：${open?.action}，正文 ${len(proseOf(open))} 字：${proseOf(open).slice(0, 80)}`)
      const s = await P.playScene(['你的手好冰，靠近一點。', '我叫露，今天就叫我的名字吧。'], 6)
      P.note(`場景：${s.log.join('、')}`)
      const end = s.end?.reports.at(-1) ?? g.state.reports.at(-1)
      sceneEndId = end?.id ?? ''
      const rep = end ? g.state.reports.find((x) => x.id === end.id) : undefined
      P.note(`收尾：${rep?.action}；正文 ${len(proseOf(rep))} 字；收了 ${rep?.folded?.length ?? 0} 則；said=${JSON.stringify((rep?.timeline.find((t) => (t.data as { said?: unknown } | undefined)?.said)?.data as { said?: unknown } | undefined)?.said ?? null).slice(0, 120)}`)
      if (rep && !proseOf(rep)) P.find('empty', '場景收尾沒有正文')
      for (const f of rep?.folded ?? []) if (!resolveReport(g.state, (f as { id: string }).id)) P.find('mismatch', `場景收掉的 ${(f as { id: string }).id} 查不到（0af）`)
      const prose = proseOf(rep)
      if (prose && !/露/.test(prose)) P.find('note', '收尾正文沒有提到主角的名字')
      P.note(`收尾正文開頭：${prose.slice(0, 160)}`)
    })

    await P.step('存讀檔', async () => {
      const text = g.save()
      if (leaks(text)) P.find('leak', '存檔裡有金鑰')
      const h0 = stateHash(g.state)
      const aiTexts = g.state.reports.filter((r) => proseOf(r)).length
      const why = g.load(text)
      if (why) throw new Error(`讀檔失敗：${why}`)
      const h1 = stateHash(g.state)
      if (h0 !== h1) P.find('mismatch', `讀檔之後狀態雜湊不同（${h0} → ${h1}）`)
      const aiTexts2 = g.state.reports.filter((r) => proseOf(r)).length
      P.note(`存檔 ${len(text)} 字；有 AI 正文的報告 ${aiTexts} → ${aiTexts2}`)
      if (aiTexts !== aiTexts2) P.find('mismatch', '讀檔後 AI 正文的報告數變了')
      if (sceneEndId && !resolveReport(g.state, sceneEndId)) P.find('mismatch', '讀檔後場景收尾那一則查不到')
    })

    const soft = P.notes.filter((n) => n.startsWith(SOFT))
    expect(soft, soft.join('\n')).toEqual([])
  })
})
