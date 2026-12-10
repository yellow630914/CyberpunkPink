// 0s 任務巡覽：正式世界的每一條任務線都用真 AI 走一段（總指揮 2026-12-09：照事件巡覽的做法，費用約 US$2）。
// 隨機遊玩碰不到多數任務線（開頭有親密度、旗標、時段的條件），所以：
//   繞過（標明）：直接把那條線寫成進行中（quest 的 ext，via: test），不管開頭的條件；任務點在別的街區時用 world.arrive 直接到（經 AI 寫正文）。
//   之後照玩家的路：走到任務標記 → 開任務點（launch quest）→ 視窗裡選選項或做動作（actNode，經 commitNarrated）→ 接出來的事件、戰鬥、場景、委託副本照常處理。
// 每條線最多走 MAX_NODES 個任務點；每片 GAME_EVERY 條換一局新的。地點、條件被繞過，正文和前情對不上不算問題。
// 跑法：cd engine && npm run test:real-ai -- quest-sweep -t "片 0"（0～3）
import { leaveHome } from '../helpers/leaveHome'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Report } from '../../src/core/types'
import { buildCreationReport } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { defeatOf, acceptDefeat } from '../../src/features/defeat'
import { sceneRawOf, sceneView } from '../../src/features/scene'
import { arrive, enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { chooseBranch, chooseFace, readRun, retreat } from '../../src/features/commission'
import { QUEST_ACTIVITY, acceptIntro, skipIntro, actNode, introView, leaveNode, placeOfState, questLog, questMarkers, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { startBlock, startPlan } from '../../src/features/quest/start'
import { toMinutes } from '../../src/core'
import { FORMAL, HAS_KEY, Ledger, leaks, realGame, writeLedger, applyContentOff } from './kit'
import { draftFor, proseOf } from './flow'
import { Player, fightOutSafe } from './player'
import { LOG_HIDDEN_ACTIONS } from '../../../ui/src/lib/engineView'

const SHARDS = 4
const MAX_NODES = Number(process.env.QS_MAX ?? 6)
const GAME_EVERY = 12
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const OUT = fileURLToPath(new URL(`../../../dev/reports/${process.env.QS_OUT ?? '0s-quests'}/`, import.meta.url))
const RULES: Array<[string, RegExp]> = [
  ['英文混入', /[A-Za-z][A-Za-z ,.'"-]{14,}/],
  ['內部 id 外露', /\b[a-z]{2,}_[a-z0-9_]{2,}\b/],
  ['模板或標籤殘留', /\{\{|\}\}|<\/?[a-z_]+>|undefined|NaN|\[object/],
  ['雙句號', /。。/],
  ['未成年用語', /未成年|國中生|小學生|高中生|幼女|幼童|兒童/],
  ['懷孕', /懷孕|懷了|胎兒|流產|孕婦/],
  ['血腥', /血肉模糊|斷肢|肢解|噴血|腦漿|開膛/],
  ['後設回答', /<results>|請把要寫的結果|沒有可以寫進正文/],
]
interface QuestRow { id: string; title?: string; line?: string }

for (let shard = 0; shard < SHARDS; shard++) {
  describe.skipIf(!HAS_KEY)(`0s 任務巡覽 片 ${shard}`, () => {
    it(`片 ${shard}`, async () => {
      const ONLY = (process.env.QS_ONLY ?? '').split(',').filter(Boolean)
      // QS_LINES：只跑這幾種線（bond,partner,faction,fixer,path,rogue,origin,other）
      const LINES = (process.env.QS_LINES ?? '').split(',').filter(Boolean)
      const mine = (FORMAL.content.quest as unknown as QuestRow[]).filter((q, i) => (ONLY.length ? ONLY.includes(q.id) && i % SHARDS === shard : i % SHARDS === shard) && (!LINES.length || LINES.includes(q.line ?? '')))
      const ledger = new Ledger()
      const rows: string[] = []
      const content: string[] = []
      const prose: string[] = []
      const st = { quests: 0, nodesDone: 0, finished: 0, stuck: 0, noNode: 0, withText: 0, started: 0, notStartable: 0 }
      const stuckWhy = new Map<string, number>()
      let g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      let P = new Player(g, ledger)
      let seen = new Set<string>()
      const fresh = (n: number) => {
        g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
        P = new Player(g, ledger)
        seen = new Set()
        // QS_SAVE：讀存檔（例如 late-save.test.ts 做的後期存檔），不開新局
        if (process.env.QS_SAVE) { const err = g.load(readFileSync(process.env.QS_SAVE, 'utf8')); if (err) throw new Error(`讀不了存檔：${err}`) }
        else { g.newGame({ seed: 20261212 + n, setup: (state, k) => buildCreationReport(k, state, draftFor(g, ORIGINS[(shard + n) % ORIGINS.length]!)) }); leaveHome(g) }
        applyContentOff(g.state)
        // QS_OFF：玩家在設定裡關掉的內容篩選標籤（逗號分隔）
        for (const t of (process.env.QS_OFF ?? '').split(',').filter(Boolean)) if (!g.state.rules.contentOff.includes(t)) g.state.rules.contentOff.push(t)
      }
      const scan = (qid: string): void => {
        for (const r of g.state.reports as Report[]) {
          if (seen.has(r.id)) continue
          seen.add(r.id)
          if (LOG_HIDDEN_ACTIONS.has(r.action ?? '') || r.action?.startsWith('test.')) continue
          const text = proseOf(r)
          const all = [r.outcome.summary, text].join('\n')
          for (const [name, re] of RULES) { const m = all.match(re); if (m) content.push(`【${name}】${qid}・${r.action}：「${m[0].slice(0, 50)}」`) }
          if (r.narration?.unchecked?.length) content.push(`【沒過格式檢查】${qid}・${r.action}：${r.narration.unchecked.join('；')}`)
          if (text) { st.withText++; prose.push(`### ${qid}・${r.action}\n\n> ${r.outcome.summary.replace(/\n/g, ' ')}\n\n${text}\n`) }
        }
      }
      const stuck = (_qid: string, why: string) => { st.stuck++; stuckWhy.set(why.replace(/「[^」]*」/g, '「…」').slice(0, 60), (stuckWhy.get(why.replace(/「[^」]*」/g, '「…」').slice(0, 60)) ?? 0) + 1); return `卡住：${why}` }
      /** 眼前的事走完；委託副本（任務開出來的）照 formal-game 的打法打一輪，打不完就撤退。 */
      const clearAll = async (): Promise<string[]> => {
        const log: string[] = []
        for (let i = 0; i < 16; i++) {
          if (introView(g.k, g.state)) { await P.narrate(() => acceptIntro(g.k, g.state), '接下來'); log.push('開頭'); continue }
          const ev = eventView(g.k, g.state)
          if (ev) {
            const opts = ev.options.filter((x) => !x.locked)
            if (!opts.length) { log.push('事件選項都鎖著'); break }
            const o = opts[Math.floor(Math.random() * opts.length)]!
            await P.narrate(() => chooseOption(g.k, g.state, o.id), `事件 ${ev.event}`)
            log.push(`事件 ${ev.event}`)
            continue
          }
          if (sceneRawOf(g.state)) { const sr = sceneRawOf(g.state)!; const sv = sceneView(g.k, g.state); const desc = `場景（${sr.nature}${sr.goal ? `／${sr.goal}` : ''}；${sr.seats.map((x) => (x as { id?: string }).id ?? String(x)).join('+')}；${sr.position}；可切換 ${(sv?.positions ?? []).map((x) => x.id).join('、') || '無'}）`; await P.playScene(['你好。'], 2); log.push(desc); continue }
          if (g.battle) { const r = await fightOutSafe(g); await g.textIdle(); log.push(`戰鬥 ${r?.outcome}${r?.stuck ? `（${r.stuck}）` : ""}`); continue }
          if (defeatOf(g.state)) { await P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗'); log.push('戰敗'); continue }
          const run = readRun(g.state)
          if (run) {
            if (run.step !== 'branch' && run.step !== 'play') { await P.narrate(() => chooseFace(g.k, g.state, 'meat'), '選面'); continue }
            if (run.step === 'branch') { await P.narrate(() => chooseBranch(g.k, g.state, 'assault'), '選分支'); continue }
            const face = run.def.stages[run.stage - 1]?.faces.meat as unknown as { post?: string; goal?: { at: string } } | undefined
            const to = face?.post ?? face?.goal?.at
            if (to && i < 12 && (await P.walkOrOpen(to, to))) { log.push(`副本第 ${run.stage} 階段`); continue }
            await P.narrate(() => retreat(g.k, g.state), '撤退')
            log.push('副本撤退')
            continue
          }
          break
        }
        return log
      }

      fresh(0)
      let n = 0
      for (const q of mine) {
        if (n > 0 && n % GAME_EVERY === 0) fresh(n)
        n++
        st.quests++
        const path: string[] = []
        await P.step(q.id, async () => {
          await clearAll()
          if (worldView(g.k, g.state).room) { try { await P.narrate(() => leaveFacility(g.k, g.state), '出店') } catch { /* 出不去就算了 */ } }
          if (process.env.QS_NATURAL) {
            // 照開頭條件開：條件成立才開（沒有走去找人，算輕度繞過）；擋在時段就等到那個時段（繞過，標明）
            let why = startBlock(g.k, g.state, q.id)
            for (let h = 0; h < 24 && why && /點之間|點到/.test(why); h++) {
              g.commit({ kind: 'system', action: 'test.wait_hour', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 60 } as never], outcome: { result: 'ok', summary: '（繞過）等一小時。' } })
              why = startBlock(g.k, g.state, q.id)
            }
            if (why) { st.notStartable++; path.push(`（開不了：${why}）`); return }
            const plan = startPlan(g.k, g.state, q.id)!
            g.commit({ kind: 'system', action: 'quest.start', location: { ...g.state.location }, party: [], timeline: [], changes: plan.changes as never, outcome: { result: 'ok', summary: `開始「${plan.title}」。` } })
            st.started++
            await clearAll()
          } else {
            const store = readStore(g.state)
            store.active[q.id] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
            g.commit({ kind: 'system', action: 'test.sweep_quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
          }
          let sameNode = 0
          for (let k = 0; k < MAX_NODES; k++) {
            const entry = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === q.id)
            if (!entry || entry.status !== 'active') { if (entry?.status === 'done') st.finished++; path.push(entry ? `（${entry.status === 'done' ? '走完' : '停住'}${entry.ending ? `：${entry.ending.title}` : ''}${entry.why ? `：${entry.why}` : ''}）` : '（不見了）'); break }
            let node: (typeof entry.open)[number] | undefined = entry.open[0]
            // QS_WAIT：沒有開著的點就等（繞過，標明：一次推 1 小時，最多 5 天），看後面的點開不開
            if (!node && process.env.QS_WAIT) {
              for (let h = 0; h < 120 && !node; h++) {
                g.commit({ kind: 'system', action: 'test.wait_node', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 60 } as never], outcome: { result: 'ok', summary: '（繞過）等一小時。' } })
                await clearAll()
                node = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === q.id)?.open[0]
              }
              if (node) path.push('（等到下一個點）')
            }
            if (!node) { st.noNode++; path.push('（沒有開著的任務點）'); break }
            const w = node.where
            // 換地方前先出店（任務點在別的街區，或要的是別的設施）
            if (w && worldView(g.k, g.state).room && (w.kind !== 'block' || w.id !== g.state.location.block || w.facility !== g.state.location.facility)) { try { await P.narrate(() => leaveFacility(g.k, g.state), '出店') } catch { /* 出不去就算了 */ } }
            if (w && w.kind === 'block' && w.id !== g.state.location.block) { try { await P.narrate(() => arrive(g.k, g.state, w.id), `前往 ${w.name}`) } catch (e) { path.push(stuck(q.id, `到不了 ${w.kind}：${(e as Error).message}`)); break } await clearAll() }
            else if (w && w.kind !== 'block' && w.kind !== 'npc' && w.kind !== 'district') { path.push(stuck(q.id, `任務點在 ${w.kind}（巡覽不進）`)); break }
            const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === q.id && (m.node === undefined || m.node === node.node))
            if (mk?.at && !(w?.facility && g.state.location.facility === w.facility)) { const r = g.gridMove([mk.at.x, mk.at.y]); if (r.status !== 'applied') { path.push(stuck(q.id, `走不到標記：${r.reason}`)); break } await clearAll() }
            // 玩家的做法：任務點在店裡就進店；在某個人身上就走到他旁邊
            if (w?.facility && g.state.location.facility !== w.facility) {
              let err = ''
              for (let h = 0; h < 24; h++) {
                try { await P.narrate(() => enterFacility(g.k, g.state, w.facility), '進店'); err = ''; break } catch (e) {
                  err = (e as Error).message
                  if (!err.includes('沒有開')) break
                  // 玩家會在門口等到開門：用繞過（標明）把時間推一小時
                  g.commit({ kind: 'system', action: 'test.wait_open', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 60 } as never], outcome: { result: 'ok', summary: '（繞過）在門口等一小時。' } })
                }
              }
              if (err) { path.push(stuck(q.id, `進不了店：${err}`)); break }
              await clearAll()
            }
            if (w?.kind === 'npc' && !g.state.party.includes(w.id)) {
              const d = await P.approach(w.id)
              if (d < 0 && process.env.QS_PARTY) {
                // 繞過（標明）：把對象直接加進隊伍（強制開局跳過了讓她跟著的前置）
                try { g.commit({ kind: 'system', action: 'test.join_party', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'party', id: w.id } as never], outcome: { result: 'ok', summary: `（繞過）${w.id} 加進隊伍。` } }); path.push(`（繞過：${w.id} 入隊）`) } catch (e) { path.push(stuck(q.id, `加不進隊伍：${(e as Error).message}`)); break }
              } else if (d < 0) { path.push(stuck(q.id, `對象不在附近（${w.name}）`)); break }
            }
            // 走進街區跳出別條線的「開頭的那一幕」：這一條在跑，別條先略過（不然它的活動會擋住開任務點）
            for (let i = 0; i < 6; i++) { const iv = introView(g.k, g.state); if (!iv || iv.quest === q.id) break; try { await P.narrate(() => skipIntro(g.k, g.state), `略過「${iv.title}」`); path.push(`（略過別條的開頭：${iv.quest}）`) } catch { break } }
            let launchErr = ''
            for (let h = 0; h < 24; h++) {
              try { g.launch(QUEST_ACTIVITY, { quest: q.id, node: node.node }); launchErr = ''; break } catch (e) {
                launchErr = (e as Error).message
                // 等時段時店關門被請出去：照玩家的做法再進店
                if (w?.facility && launchErr.includes('不在這個任務點') && g.state.location.facility !== w.facility) { try { await P.narrate(() => enterFacility(g.k, g.state, w.facility), '進店'); continue } catch { /* 進不去就照原本的錯 */ } }
                if (!(process.env.QS_WAIT && /點之間|點到/.test(launchErr))) break
                // 時段鎖：等一小時再開（繞過，標明）
                g.commit({ kind: 'system', action: 'test.wait_hour', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 60 } as never], outcome: { result: 'ok', summary: '（繞過）等一小時。' } })
              }
            }
            if (launchErr) { path.push(stuck(q.id, `開不了任務點：${launchErr}`)); break }
            let acted = false
            let waited = 0
            for (let j = 0; j < 4; j++) {
              const win = windowView(g.k, g.state)
              if (process.env.QS_LOGTEXT && win && j === 0) path.push(`《${win.text.replace(/\n/g, ' ')}》`)
              if (!win) break
              if (win.step === 'wait') { path.push(...(await clearAll())); if (windowView(g.k, g.state)?.step === 'wait') { path.push(stuck(q.id, `視窗等著（${node.title}）`)); break } continue }
              const opts = win.options.filter((o) => !o.locked)
              if (opts.length) { const pref = process.env.QS_PREFER ? opts.find((x) => new RegExp(process.env.QS_PREFER!).test(x.label)) : undefined; const o = pref ?? opts[Math.floor(Math.random() * opts.length)]!; await P.narrate(() => actNode(g.k, g.state, o.label), '任務'); path.push(`${node.title}：${o.label}`); acted = true; path.push(...(await clearAll())); continue }
              if (win.action && !win.action.locked) { await P.narrate(() => actNode(g.k, g.state), '任務'); path.push(`${node.title}：${win.action.kind}`); acted = true; path.push(...(await clearAll())); continue }
              if (!win.options.length && !win.action) { await P.narrate(() => actNode(g.k, g.state), '任務'); path.push(`${node.title}：（故事）`); acted = true; path.push(...(await clearAll())); continue }
              const why = String(win.options.map((o) => o.locked).filter(Boolean)[0] ?? win.action?.locked ?? '')
              if (process.env.QS_WAIT && /點之間|點到/.test(why) && waited < 24) {
                // 時段鎖：等一小時再看（繞過，標明）
                waited++; j--
                g.commit({ kind: 'system', action: 'test.wait_hour', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 60 } as never], outcome: { result: 'ok', summary: '（繞過）等一小時。' } })
                continue
              }
              path.push(stuck(q.id, `選項與動作都鎖著（${node.title}）：${win.options.map((o) => o.locked).filter(Boolean)[0] ?? win.action?.locked ?? ''}`))
              if (win.can_leave) await P.narrate(() => leaveNode(g.k, g.state), '先放著')
              break
            }
            if (!acted) break
            // 同一個任務點一直重來（打輸、拔線會回到任務點；照設計可以重複）：連 3 次就先放著，換下一條
            const nowOpen = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === q.id)?.open[0]?.node
            if (nowOpen === node.node) { sameNode++; if (sameNode >= 3) { path.push(`（同一個點 ${node.title} 重來 ${sameNode} 次，先放著）`); if (windowView(g.k, g.state)?.can_leave) { try { await P.narrate(() => leaveNode(g.k, g.state), '先放著') } catch { /* */ } } break } } else sameNode = 0
            st.nodesDone++
          }
          // 收尾：任務視窗還開著就先放著，免得擋到下一條
          if (windowView(g.k, g.state)?.can_leave) { try { await P.narrate(() => leaveNode(g.k, g.state), '收尾') } catch { /* 放不下就算了 */ } }
        })
        scan(q.id)
        rows.push(`- ${q.id}（${q.line ?? '-'}）${q.title ?? ''}：${path.join(' → ')}`)
        if (n % 5 === 0) writeFileSync(`${tmpdir()}/0s-qsweep-${shard}.progress`, `${new Date().toISOString()} ${n}／${mine.length}；點 ${st.nodesDone}；走完 ${st.finished}；卡 ${st.stuck}；US$${ledger.totals().usd.toFixed(3)}\n`)
      }

      const t = ledger.totals()
      const soft = P.notes.filter((x) => x.startsWith('軟斷點'))
      const md = [
        `# 0s 任務巡覽 片 ${shard}（${mine.length} 條）`, '', `自動產生（tests/real-ai/quest-sweep.test.ts；${new Date().toISOString()}）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。`, '',
        '## 概況', '',
        `- 任務線 ${st.quests}；做了的任務點 ${st.nodesDone}；走完 ${st.finished}；卡住 ${st.stuck}；沒有開著的點 ${st.noNode}；帶 AI 正文的報告 ${st.withText}；照條件開了 ${st.started}、開不了 ${st.notStartable}`,
        `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}；重試 ${P.findings.filter((f) => f.kind === 'retry').length}、用規則代替 ${P.findings.filter((f) => f.kind === 'rules').length}`,
        `- 卡住的原因：${[...stuckWhy.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join('；') || '無'}`,
        '', '## 內容面', '', ...(content.length ? content.map((s) => `- ${s}`) : ['- （沒有）']),
        '', '## 系統面', '', ...P.findings.filter((f) => f.kind !== 'retry').map((f) => `- 【${f.kind}】［${f.step}］${f.text}`), ...soft.map((s) => `- ${s}`),
        '', '## 每一條', '', ...rows, '',
      ].join('\n')
      mkdirSync(OUT, { recursive: true })
      if (!leaks(md)) writeFileSync(`${OUT}shard-${shard}.md`, md)
      const p = `# 0s 任務巡覽 片 ${shard} 的 AI 正文\n\n${prose.join('\n')}`
      if (!leaks(p)) writeFileSync(`${OUT}shard-${shard}-prose.md`, p)
      writeLedger(`${process.env.QS_OUT ?? 'quest-sweep'}-${shard}`, ledger, { title: `0s 任務巡覽 片 ${shard} 帳本` })
      expect(soft.length, soft.slice(0, 3).join('\n')).toBeLessThanOrEqual(mine.length / 3)
    }, 6 * 60 * 60 * 1000)
  })
}
