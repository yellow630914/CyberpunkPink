// 0s 內海巡覽：在正式世界（packs/base/pack.json）從後期存檔出發，走內海的三條路（城裡潛入、渡口、深海），再玩流竄 AI 的任務（rg_*）。
//   城裡潛入：到潛艙店 → 進店 → 潛入（dive.enter）→ 列去處（sites）→ 能去的去（dive.go）→ 登出（dive.exit）。
//   渡口：正式包沒有礁的海圖設施與礁的街區（沒有路過牆），所以用繞過（標明：action test.sea_*、摘要「（繞過）」）直接 launch('colony', { from: 'wall' })；
//         走到每一位流竄 AI 旁邊搭話、蠱惑事件輪流「跟著走」與「拒絕」、睡一覺、看攤子、拔線。重複幾次造訪（SEA_VISITS）抽不同的流竄 AI。
//   深海：渡口入口 colony.dive → 一個海域一個海域走（網內兩層 clearNetLayer）→ 三選一（海流往下；有群落就去；最後回渡口或上浮）。
//   任務：事件起了 rg_* 任務就接著玩開著的任務點（跟 quest-sweep 一樣的節點迴圈）。
// 每一條路從後期存檔（dev/reports/0s-saves/late-pleasure.json；SEA_SAVE 換路徑）重新開始；任何一步被擋下只記下來、繼續。
// 環境變數：SEA_AI=0 關 AI（開發用，免費）；沒設是開（Haiku）。SEA_ROUTES=dive,ferry,deep,natural 挑路（natural：不用過牆／旗標／觸發點的繞過，照玩家的路走；SEA_NAT_SAVE 是有自己甲板的存檔，預設 late-hive）；SEA_VISITS（渡口造訪次數，預設 5）；SEA_TRIPS（深海趟數，預設 2）；SEA_QMAX（每條任務最多幾點，預設 6）、SEA_QCAP（一條路最多玩幾條 rg_* 任務，預設 3）；SEA_REAL=0 深海最後那趟不走真的打。
// 輸出：dev/reports/0s-sea/<路>.md、<路>-prose.md、帳本 dev/reports/0s-runs/sea-<路>.md。
// 跑法：cd engine && SEA_AI=0 npm run -s test:real-ai -- tests/real-ai/inner-sea.test.ts    （有 AI：不設 SEA_AI）
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Report } from '../../src/core/types'
import { clone, gridHere, pointKey } from '../../src/core'
import { acceptDefeat, defeatOf } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { sceneRawOf } from '../../src/features/scene'
import { arrive, enterFacility, leaveFacility, worldView } from '../../src/features/world'
import { installDraft as deckInstall } from '../../src/features/deck'
import { diveOptions, enter as diveEnter, exit as diveExit, go as diveGo, goBlock as diveGoBlock, readDive, sites as diveSites } from '../../src/features/dive'
import { colonyFeature, readVisit } from '../../src/features/colony'
import { optionsOf, readDeep, useDeep } from '../../src/features/deep'
import { buyDraft as reefBuy, chooseDraft as reefChoose, legDraft as reefLeg, reefView, readWreck, useWreck } from '../../src/features/wreck'
import { driveBlock, driveTargets } from '../../src/features/vehicles'
import { exitBlock as homeExitBlock, exitDraft as homeExit } from '../../src/features/home'
import { effectCtx } from '../../src/core'
import { netExt, netrunView, readRun } from '../../src/features/netrun'
import { netExtChange } from '../../src/features/netrun/model'
import { chooseBranch, chooseFace, readRun as readCommission, retreat } from '../../src/features/commission'
import { startBlock, startPlan } from '../../src/features/quest/start'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, leaveNode, placeOfState, questLog, questMarkers, windowView } from '../../src/features/quest'
import { clearNetLayer, fightOut } from '../../src/testkit'
import { walkTo } from '../../src/testkit/scenarios'
import { FORMAL, HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'
import { LOG_HIDDEN_ACTIONS } from '../../../ui/src/lib/engineView'
import { blankPromptset } from '../../src/shell/ai/promptset'
import { BUILTIN_REGEX } from '../../src/shell/ai/regex'

const AI_ON = process.env.SEA_AI !== '0'
const SAVE = process.env.SEA_SAVE ?? fileURLToPath(new URL('../../../dev/reports/0s-saves/late-pleasure.json', import.meta.url))
// SEA_OUT：輸出換目錄（重驗用，不蓋掉 0s-sea 的報告）；SEA_TAG：帳本名的後綴
const OUT = process.env.SEA_OUT ? `${process.env.SEA_OUT.replace(/\/$/, '')}/` : fileURLToPath(new URL('../../../dev/reports/0s-sea/', import.meta.url))
const ROUTES = (process.env.SEA_ROUTES ?? 'dive,ferry,deep,natural').split(',').filter(Boolean)
const VISITS = Number(process.env.SEA_VISITS ?? 5)
const TRIPS = Number(process.env.SEA_TRIPS ?? 2)
const NAT_SAVE = process.env.SEA_NAT_SAVE ?? fileURLToPath(new URL('../../../dev/reports/0s-saves/late-hive.json', import.meta.url))
const QMAX = Number(process.env.SEA_QMAX ?? 6)
/** 一條路最多玩幾條 rg_* 任務（渡口搭話一次開好幾條，每條都走會很久） */
const QCAP = Number(process.env.SEA_QCAP ?? 3)
/** 深海最後多走一趟「真的打」（主角打不贏就走戰敗；SEA_REAL=0 不走） */
const REAL = process.env.SEA_REAL !== '0'

type Cell = [number, number]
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

const EVENTS = new Map((FORMAL.content.event as unknown as Array<{ id: string; scope?: string; name?: string; triggers?: string[] }>).map((e) => [e.id, e]))
const ROGUES = new Map((FORMAL.content.rogue_ai as unknown as Array<{ id: string; name?: string }>).map((r) => [r.id, r.name ?? r.id]))
/** 要特別選的事件選項：三個開 rg 線的，加沉船帶追蹤度的三件（選不動手的：擦痕跡、塞錢、擦乾淨；第一個選項會打不贏的戰鬥） */
const PREFER: Record<string, string> = { wa_col_maid_atelier_tea: '上茶', wa_col_justice_rescue: '帶回去', wa_col_xian_firstsight: '爬上去', cm_net_trace30: '擦痕跡', cm_net_trace60: '塞錢', cm_net_trace90: '擦乾淨' }
const bump = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1)

/** 一條路的紀錄、涵蓋率、發現。 */
class Route {
  readonly ledger = new Ledger()
  readonly g = realGame(this.ledger, { ai: AI_ON ? { ai: true, combat_text: true, sceneAi: 'closing' } : { ai: false } })
  readonly P: Player
  readonly log: string[] = []
  readonly findings: string[] = []
  private readonly dups = new Map<string, number>()
  readonly bypasses: string[] = []
  readonly prose: string[] = []
  readonly content: string[] = []
  readonly seen = new Set<string>()
  private flip = 0
  // 涵蓋率
  readonly ais = new Map<string, { name: string; talks: number; events: string[] }>()
  readonly lures = new Map<string, { picks: string[]; scope: string }>()
  readonly events = new Map<string, number>()
  readonly actions = new Map<string, number>()
  readonly seas: string[] = []
  readonly seaTerrain = new Map<string, string>()
  readonly choices: string[] = []
  readonly colonies: string[] = []
  readonly quests = new Map<string, { status: string; nodes: string[] }>()
  readonly battles: string[] = []
  readonly flags: Record<string, boolean> = {}

  constructor(public readonly name: string, save: string = SAVE) {
    this.P = new Player(this.g, this.ledger)
    this.loadSave(save)
    // SEA_NET_REGEX_OFF=1（0e3 重驗第 5 點）：玩家在 AI 工坊停用內建的 <net> 正則
    if (process.env.SEA_NET_REGEX_OFF === '1') this.g.prompts.use({ ...blankPromptset('停用 net 正則'), regex: [{ ...BUILTIN_REGEX.find((r) => r.builtin === 'net')!, on: false }] })
  }

  /** 讀存檔（換存檔時報告的紀錄與涵蓋率照舊累計）。 */
  loadSave(path: string): void {
    const err = this.g.load(readFileSync(path, 'utf8'))
    if (err) throw new Error(`讀不了存檔 ${path}：${err}`)
    applyContentOff(this.g.state)
    this.seen.clear()
  }

  /** 渡口搭話的結果：每次搭話之後新出現的 quest.* 報告（開線、「還不打算對你開口」） */
  readonly talks: Array<{ ai: string; name: string; round: number; reports: string[]; extra: string[] }> = []
  /** 自然路線的逐步紀錄 */
  readonly nat: string[] = []
  private readonly played = new Set<string>()
  private readonly skippedQ = new Set<string>()

  say(s: string): void { this.log.push(s); if (process.env.SEA_PROGRESS) appendFileSync(process.env.SEA_PROGRESS, `[${this.name}] ${s}\n`) }
  find(s: string): void {
    const i = this.findings.indexOf(s)
    if (i >= 0) { this.dups.set(s, (this.dups.get(s) ?? 1) + 1); return }
    this.findings.push(s)
    this.log.push(`【發現】${s}`)
  }

  /** 一步：任何錯誤都只記下來（發現），不往外丟。 */
  async step<T>(name: string, fn: () => T | Promise<T>): Promise<T | undefined> {
    let out: T | undefined
    if (process.env.SEA_PROGRESS) appendFileSync(process.env.SEA_PROGRESS, `[${this.name}] > ${name}\n`)
    await this.P.step(name, async () => {
      try { out = await fn() } catch (e) {
        const msg = (e as Error).message
        this.find(`［${name}］被擋下或出錯：${msg}`)
      }
    })
    this.scan()
    return out
  }

  /** 繞過：系統報告，摘要「（繞過）…」，action test.sea_*。 */
  bypass(action: string, summary: string, changes: unknown[] = []): void {
    this.bypasses.push(`${action}：${summary}`)
    this.g.commit({ kind: 'system', action, location: { ...this.g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary: `（繞過）${summary}` } })
  }

  /** 掃新的報告：涵蓋率、內容檢查、正文存檔。 */
  scan(): void {
    for (const r of this.g.state.reports as Report[]) {
      if (this.seen.has(r.id)) continue
      this.seen.add(r.id)
      bump(this.actions, r.action ?? r.kind)
      const evd = r.timeline.find((b) => b.tag === 'event.open')?.data as { event?: string } | undefined
      if (r.action === 'event.open' && evd?.event) bump(this.events, evd.event)
      if (LOG_HIDDEN_ACTIONS.has(r.action ?? '') || r.action?.startsWith('test.')) continue
      const text = proseOf(r)
      const all = [r.outcome.summary, text].join('\n')
      for (const [name, re] of RULES) { const m = all.match(re); if (m) this.content.push(`【${name}】${r.action}：「${m[0].slice(0, 50)}」`) }
      if (r.narration?.unchecked?.length) this.content.push(`【沒過格式檢查】${r.action}：${r.narration.unchecked.join('；')}`)
      if (text) this.prose.push(`### ${r.action}\n\n> ${r.outcome.summary.replace(/\n/g, ' ')}\n\n${text}\n`)
    }
  }

  /**
   * 眼前的事走完：事件（蠱惑事件輪流跟著走與拒絕，其餘選第一個選得了的）、場景停下、戰鬥打完、戰敗接受；任務的開頭與副本照 quest-sweep 處理。
   * 回傳做了什麼。
   */
  async settle(who = ''): Promise<string[]> {
    const g = this.g
    const log: string[] = []
    for (let i = 0; i < 24; i++) {
      if (introView(g.k, g.state)) { await this.P.narrate(() => acceptIntro(g.k, g.state), '接下來'); log.push('任務開頭'); continue }
      const ev = eventView(g.k, g.state)
      if (ev) {
        const opts = ev.options.filter((x) => !x.locked)
        if (!opts.length) { this.find(`事件 ${ev.event} 的選項都鎖著：${ev.options.map((o) => o.locked).filter(Boolean).join('／')}`); break }
        const def = EVENTS.get(ev.event)
        const lure = def?.scope === 'rogue_ai'
        // 蠱惑（rogue_ai 範圍）事件：輪流跟著走（第一個）與拒絕（最後一個）；其餘選第一個
        const follow = this.flip++ % 2 === 0
        const pref = PREFER[ev.event]
        const prefOpt = pref ? opts.find((x) => x.text.includes(pref)) : undefined
        const rgBefore = new Set(this.rgActive().map((q) => q.id))
        const first = prefOpt ?? (lure ? (follow ? opts[0]! : opts[opts.length - 1]!) : opts[0]!)
        // 選了被擋下就換下一個（記成發現）：事件不能卡死玩家
        let o = first
        let chosen = false
        for (const cand of [first, ...opts.filter((x) => x.id !== first.id)]) {
          o = cand
          try { await this.P.narrate(() => chooseOption(g.k, g.state, cand.id), `事件 ${ev.event}`); chosen = true; break } catch (e) {
            this.find(`事件 ${ev.event}［${ev.version}・第 ${ev.stage.index + 1}／${ev.stage.count} 段］選 ${cand.id}「${cand.text}」失敗：${(e as Error).message}；選項 ${ev.options.map((x) => `${x.id}${x.locked ? `（鎖：${x.locked}）` : ''}`).join('、')}`)
          }
        }
        if (!chosen) { this.find(`事件 ${ev.event} 每個選項都選不了：事件卡死`); break }
        if (pref) {
          const opened = this.rgActive().map((q) => q.id).filter((id) => !rgBefore.has(id))
          const last = (g.state.reports as Report[]).slice(-4).map((r) => `${r.action}：${r.outcome.summary}`).join('｜')
          this.nat.push(`事件 ${ev.event} 選「${o.text}」→ ${opened.length ? `開了線 ${opened.join('、')}` : '沒有開線'}；最後幾份報告：${last}`)
        }
        log.push(`事件 ${ev.event}［${ev.version}・第 ${ev.stage.index + 1}／${ev.stage.count} 段］/${o.id}${lure ? (follow ? '（跟著走）' : '（拒絕）') : ''}`)
        if (lure) {
          const rec = this.lures.get(ev.event) ?? { picks: [], scope: def?.scope ?? '' }
          rec.picks.push(`${o.id}「${o.text}」${follow ? '跟著走' : '拒絕'}`)
          this.lures.set(ev.event, rec)
          if (who) this.ais.get(who)?.events.push(ev.event)
        }
        continue
      }
      if (sceneRawOf(g.state)) { const sr = sceneRawOf(g.state)!; await this.P.playScene(['你好。'], 2); log.push(`場景（${sr.nature}）`); continue }
      if (g.battle) { const r = await fightOut(g); await g.textIdle(); log.push(`戰鬥 ${r?.outcome}`); this.battles.push(r?.outcome ?? '?'); continue }
      if (defeatOf(g.state)) { await this.P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗'); log.push('戰敗'); continue }
      const run = readCommission(g.state)
      if (run) {
        if (run.step !== 'branch' && run.step !== 'play') { await this.P.narrate(() => chooseFace(g.k, g.state, 'meat'), '選面'); continue }
        if (run.step === 'branch') { await this.P.narrate(() => chooseBranch(g.k, g.state, 'assault'), '選分支'); continue }
        await this.P.narrate(() => retreat(g.k, g.state), '撤退'); log.push('副本撤退'); continue
      }
      break
    }
    if (log.length) this.say(`眼前的事：${log.join('、')}`)
    return log
  }

  here() { return gridHere(this.g.k, this.g.state) }
  at(): Cell { const a = this.g.state.maps.at!; return [a.x, a.y] }

  /** 走到一格（一次 gridMove 可能被事件或戰鬥打斷：再走；最多 8 次）。成功回 true；失敗記原因回 false。 */
  async walkCell(to: Cell, what: string): Promise<boolean> {
    for (let i = 0; i < 8; i++) {
      const a = this.at()
      if (a[0] === to[0] && a[1] === to[1]) return true
      const r = this.g.gridMove(to)
      if (r.status !== 'applied') { this.say(`走不到${what}${to}：${r.reason ?? ''}`); return false }
      await this.settle()
    }
    const a = this.at()
    return a[0] === to[0] && a[1] === to[1]
  }

  /** 走到某個標記旁邊（先試那一格本身，再試四個鄰格）。 */
  async walkBeside(to: Cell, what: string): Promise<boolean> {
    for (const c of [to, [to[0], to[1] + 1], [to[0] + 1, to[1]], [to[0] - 1, to[1]], [to[0], to[1] - 1]] as Cell[]) {
      const before = this.log.length
      if (await this.walkCell(c, what)) return true
      this.log.length = before
    }
    this.say(`走不到${what}旁邊${to}`)
    return false
  }

  /** 做渡口或群落這一格的項目（colonyFeature.useHere，和介面一樣經 commitNarrated）。 */
  async useColony(id: string, label: string, at?: string): Promise<boolean> {
    let ok = false
    await this.step(label, async () => {
      await this.P.narrate(() => colonyFeature.useHere(this.g.k, this.g.state, id, at), label)
      ok = true
    })
    return ok
  }


  // ---- 自然路線用的 ----

  /** 一行狀態：現金、位置、活動、甲板。 */
  snap(label: string): void {
    const g = this.g
    const pc = g.state.pc!
    const loc = g.state.location
    const deck = g.k.stats.hasStat('deck_grade') ? g.k.stats.stat(g.state, pc, 'deck_grade') : '-'
    const d = readDive(g.state)
    this.nat.push(`〔${label}〕現金 ${g.state.money.cash}、帳戶 ${g.state.money.cred}；在 ${String(loc.block ?? '?')}／${String(loc.facility ?? '街上')}；活動 ${g.k.activity.active(g.state).map((a) => a.kind).join('、') || '無'}；deck_grade ${deck}；潛入 ${d ? `${d.deck}（${d.access.name ?? d.access.type}）` : '無'}；格子 ${g.state.maps.at ? `${g.state.maps.at.sheet}(${g.state.maps.at.x},${g.state.maps.at.y})` : '無'}`)
  }

  /** 走到有潛艙店的街區（照順序試到走得到）、站到店門並進店。回傳是哪一間。 */
  async toPodShop(): Promise<{ block: string; marker: string } | undefined> {
    const g = this.g
    const pods = (FORMAL.content.block as unknown as Array<{ id: string; facilities?: Record<string, { type?: string }> }>).flatMap((b) => Object.entries(b.facilities ?? {}).filter(([, f]) => f.type === 'pod_shop').map(([m]) => ({ block: b.id, marker: m })))
    // 存檔停在家裡（late-hive：tower4 的 F1 是住處）：先出門
    if (homeExitBlock(g.k, g.state) === null) await this.step('出家門', async () => { await this.P.narrate(() => homeExit(g.k, g.state), '出家門'); await this.settle() })
    let target: { block: string; marker: string } | undefined
    for (const p of pods) {
      // 路上街區的任務視窗（到了就自己開的任務點）會擋住走路：收掉再走（最多 6 次）
      for (let t = 0; t < 6 && String(g.state.location.block) !== p.block; t++) {
        await this.step(`前往 ${p.block}${t ? `（第 ${t + 1} 次）` : ''}`, () => this.P.goBlock(p.block))
        if (String(g.state.location.block) !== p.block) { await this.step('收任務視窗', async () => { await this.settle(); await this.clearWindow() }) }
      }
      if (String(g.state.location.block) === p.block) { target = p; break }
    }
    if (!target) { this.find('哪一間潛艙店的街區都走不到'); return undefined }
    await this.step('走到潛艙店門口', async () => { try { walkTo(g, target!.marker) } catch (e) { this.say(`走到 ${target!.marker} 失敗（${(e as Error).message}），直接進店`) } await this.settle() })
    await this.step('進潛艙店', async () => { await this.P.narrate(() => enterFacility(g.k, g.state, target!.marker), '進潛艙店'); await this.settle() })
    return target
  }

  /** 過礁：一段一段擲（每個人挑成功率最高的擲法），遇到水道上的事挑第一個選得了的處理；戰鬥照 settle。 */
  async crossReef(): Promise<void> {
    const g = this.g
    for (let i = 0; i < 14 && readWreck(g.state).passage; i++) {
      await this.step(`過礁第 ${i + 1} 步`, async () => {
        const v = reefView(g.k, g.state).passage!
        if (v.event) {
          const opt = v.event.options.find((o) => !o.block)
          this.say(`水道上的事「${v.event.name}」：${v.event.text.slice(0, 40)}；選項 ${v.event.options.map((o) => `${o.choice}${o.block ? `（擋：${o.block}）` : ''}`).join('、')}`)
          if (!opt) throw new Error('水道上的事每個處理都被擋住')
          await this.P.narrate(() => reefChoose(g.k, g.state, { choice: opt.choice }), `水道的事：${opt.choice}`)
        } else {
          const roller = v.rollers[0]!
          const best = [...roller.options].sort((a, b) => b.chance - a.chance)[0]!
          this.say(`第 ${v.leg + 1}／${v.legs} 段（DC ${v.dc}、${v.grade} 級）：${roller.name} 擲 ${best.label}（成功率 ${Math.round(best.chance * 100)}%）`)
          // 繞過：一段 DC 16、最好的擲法也只有約 65%（基本功上限 6），三段連過約 27%，失敗的事件多半是打不贏的戰鬥。
          // 失敗就讀回這一段開始前的狀態、亂數往前推再擲（最多 6 次；SEA_NAT_REROLL=0 不重擲，照失敗走下去）。
          const maxTry = process.env.SEA_NAT_REROLL === '0' ? 1 : 6
          for (let t = 0; t < maxTry; t++) {
            const snap = g.save('manual', new Date().toISOString(), 'sea-reef-leg')
            const rs = await this.P.narrate(() => reefLeg(g.k, g.state, { actor: roller.id, attr: best.attr }), `過礁第 ${v.leg + 1} 段`)
            const advanced = rs.some((r) => (r.action === 'reef.leg' && r.outcome.result === 'pass') || r.action === 'reef.done')
            if (advanced || t === maxTry - 1) break
            this.say(`第 ${v.leg + 1} 段沒過（第 ${t + 1} 次），讀回重擲`)
            const lerr = g.load(snap)
            if (lerr) throw new Error(`讀回失敗：${lerr}`)
            applyContentOff(g.state)
            this.seen.clear()
            this.bypasses.push(`（讀回存檔）過礁第 ${v.leg + 1} 段沒過，讀回這一段開始前的狀態、亂數往前 ${t + 3} 步再擲。`)
            g.state.rng.cursor = (g.state.rng.cursor ?? 0) + t + 3
          }
        }
        await this.settle()
      })
    }
  }

  /** 沉船帶：一層一層（遭遇繞過，見 skipFoes；SEA_NAT_REAL=1 真的打）走到最後一層，走到船心的接縫（標記 p）過牆。 */
  async crossWreck(): Promise<void> {
    const g = this.g
    const real = process.env.SEA_NAT_REAL === '1'
    for (let attempt = 0; attempt < 16 && readRun(g.state); attempt++) {
      const here = this.here()
      const sheets = here?.map.sheets ?? []
      const idx = Math.max(0, sheets.findIndex((x) => x.id === here?.at.sheet))
      const last = idx >= sheets.length - 1
      const out = await this.step(`沉船帶第 ${idx + 1} 層`, async () => {
        if (!real) this.skipFoes()
        if (last) {
          const seam = (here?.sheet.def.cells ?? []).find((m) => m.mark === 'p')
          if (!seam) throw new Error('最後一層沒有接縫（標記 p）')
          if (!(await this.walkCell(seam.at as Cell, '接縫'))) throw new Error('走不到接縫')
          return 'seam'
        }
        try { await clearNetLayer(g, false) } catch (e) {
          if (!/眼前有一件事|正在戰鬥/.test((e as Error).message)) throw e
          return 'again'
        }
        return 'down'
      })
      await this.step(`沉船帶第 ${idx + 1} 層之後`, () => this.settle())
      if (out === undefined || out === 'seam') break
    }
    await this.step('過牆（船心的接縫）', async () => {
      this.snap('在接縫前')
      await this.P.narrate(() => useWreck(g.k, g.state, 'wreck.seam'), '穿過接縫')
      await this.settle()
      this.snap('過牆之後')
    })
  }

  /** 離開渡口：先拔線；沒拔成（或被擋）就潛入深海、走完一個海域上浮，再從潛入登出。 */
  async leaveFerry(): Promise<void> {
    const g = this.g
    if (!readVisit(g.state)) return
    await this.atEntrance('colony.unplug', '拔線')
    await this.step('拔線之後眼前的事', () => this.settle())
    if (readVisit(g.state)) {
      this.say('拔線沒成：潛入深海、走一個海域再上浮')
      await this.useColony('colony.dive', '潛入深海（拔線沒成）')
      await this.step('深海入口的事', () => this.settle())
      await this.step('深海上浮', async () => {
        if (readDeep(g.state).run) await this.crossSea()
        if (readDeep(g.state).run?.pending === 'current') await this.P.narrate(() => useDeep(g.k, g.state, 'deep.surface'), '上浮')
        await this.settle()
      })
    }
    if (readDive(g.state)) await this.step('登出', async () => { await this.P.narrate(() => diveExit(g.k, g.state), '登出'); await this.settle() })
  }

  /** 開著的任務視窗先收掉（存檔停在任務點裡時：「……正在進行，先把這一步做完」會擋住走路）。能先放著就放著，不能就照第一個選得了的做。 */
  async clearWindow(): Promise<void> {
    const g = this.g
    this.say(`清視窗前：活動 ${g.k.activity.active(g.state).map((a) => `${a.kind}（${a.label}）`).join('、') || '無'}`)
    for (let i = 0; i < 4; i++) {
      const win = windowView(g.k, g.state)
      if (!win) {
        // 視窗看不到（不在那個任務點）但狀態裡還開著：走路碰到任務標記時會被「正在進行，先把這一步做完」擋下；試著放著
        try { await this.P.narrate(() => leaveNode(g.k, g.state), '先放著（看不到的視窗）'); this.say('收掉了看不到的任務視窗（leaveNode）') } catch (e) { this.say(`沒有要收的視窗（${(e as Error).message}）`) }
        return
      }
      this.say(`存檔停在任務視窗裡（${win.title ?? '?'}；可離開 ${win.can_leave}；選項 ${win.options.map((o) => o.label).join('、') || '無'}）`)
      if (win.can_leave) { await this.P.narrate(() => leaveNode(g.k, g.state), '先放著'); continue }
      const opt = win.options.find((o) => !o.locked)
      await this.P.narrate(() => actNode(g.k, g.state, opt?.label), '任務')
      await this.settle()
    }
  }

  // ---- 場景 ----

  /**
   * 繞過：主角沒有甲板（deck_grade 0）就補一副入門甲板進腦部（照 late-hive 存檔裡那一件的樣子）。
   * 正式包沒有任何地方白給甲板（只有 hive／oldport／sakura／under 出身的建角建議裝備有；義體店與診所能不能買到沒有人走過），而內海的一趟（netrun：深海、渡口入口潛入）一律要隊上有人有甲板
   * （netrun/start.ts:454「隊上沒有人有甲板，潛不進網內。」）。
   */
  ensureDeck(): void {
    const g = this.g
    const pc = g.state.pc!
    if (!g.k.stats.hasStat('deck_grade')) { this.find('這個世界沒有 deck_grade：甲板的功能沒裝'); return }
    if (g.k.stats.stat(g.state, pc, 'deck_grade') > 0) return
    const raw = (g.state.actors[pc]!.ext.cyber ?? {}) as { pieces?: unknown[] }
    const piece = { uid: 'cd_sea', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', parts: { chip: ['part_standard_chip_100', 'part_standard_chip_100'], software: 'part_balanced_alloc_100', power: 'part_standard_battery_100' }, state: 'new', sink: 5, at: 480 }
    this.bypass('test.sea_deck', '主角沒有甲板，把入門甲板（cyb_starter_deck_100）直接放進腦部；正式包裡這個出身沒有白給的甲板，也沒有人走過去義體店買。', [{ op: 'actor.ext', id: pc, key: 'cyber', value: { ...raw, pieces: [...(raw.pieces ?? []), piece] } }])
    this.say(`補了甲板之後 deck_grade = ${g.k.stats.stat(g.state, pc, 'deck_grade')}`)
    // 甲板上沒有任何構裝進內海只會被打趴：補三件一級構裝（手槍、光刃、靜電）進背包，再用真正的 deck.install 裝上
    const kit = ['cs_support_hotline_1', 'cs_light_blade_1', 'cs_static_1']
    this.bypass('test.sea_kit', `背包補三件一級構裝（${kit.join('、')}）；裝上走真的 deck.install。`, kit.map((id) => ({ op: 'item', id, qty: 1 })))
    for (const id of kit) {
      try { g.commit(deckInstall(g.k, g.state, pc, id)) } catch (e) { this.find(`裝構裝 ${id} 被擋下：${(e as Error).message}`) }
    }
    // 建角出來的主角沒有網內的基本功，深海第一場就被打趴：補到 testkit 的 NET_PC 那一檔（interface 5、sync 3、composure 3、firearms 3）
    const want: Record<string, number> = { interface: 5, sync: 3, composure: 3, firearms: 3 }
    const raise = Object.entries(want).map(([skill, to]) => ({ op: 'actor.skill', id: pc, skill, delta: Math.max(0, to - (g.state.actors[pc]!.skills[skill] ?? 0)) })).filter((c) => c.delta > 0)
    if (raise.length) this.bypass('test.sea_skills', `基本功補到 ${Object.entries(want).map(([k2, v]) => `${k2} ${v}`).join('、')}（只補不夠的）。`, raise)
  }

  /**
   * 繞過（引擎的 bug 的替代）：渡口的蠱惑事件（wa_ako_firstsight、wa_col_* 共 29 件）的 requires 寫的是旗標 `wall_crossed`（沒有 story: 前綴），
   * 但過牆時立的旗標是 `story:wall_crossed`（deep/model.ts:33 的 FLAG_WALL；DECISIONS.md:1467），旗標條件讀的是原樣的鍵（core/rules/conditions.ts:157），所以這 29 件任何玩法都不會被導演放行。
   * 為了讓蠱惑事件與 rg_* 任務有機會走到，這裡額外立一個沒有前綴的旗標（SEA_BARE_FLAG=0 不立，看原本的樣子）。
   */
  ensureBareFlag(): void {
    const g = this.g
    if (process.env.SEA_BARE_FLAG === '0') return
    // 0cr 之後事件改成 story:wall_crossed：沒有事件還要沒前綴的鍵就不用補
    const stillBare = (FORMAL.content.event as unknown as Array<{ requires?: unknown }>).some((e) => JSON.stringify(e.requires ?? null).includes('"key":"wall_crossed"'))
    if (!stillBare) return
    if (g.state.flags.wall_crossed === true) return
    this.bypass('test.sea_flag', '立旗標 wall_crossed（沒有 story: 前綴）：蠱惑事件 wa_ako_firstsight、wa_col_* 共 29 件的 requires 寫的是這個鍵，而過牆立的是 story:wall_crossed，兩邊對不上。', [{ op: 'flag', key: 'wall_crossed', value: true }])
  }

  /**
   * 繞過（引擎的 bug 的替代）：colony.enter 是 launch 開出來的報告，它帶的觸發點 colony 沒有進導演——Game.settleIn（shell/game.ts:827）先跑根報告的 turn.end（commitTurnIn，core/action/turn.ts:16），
   * 再 launchAll 開活動；導演在 turn.end 只讀根報告那一回合的 reports（director/index.ts:126），launch 之後才提交的 colony.enter 的 triggers 沒有人看。
   * 所以不管是過牆（wreck → launch colony）還是這裡的繞過，進渡口那一刻的蠱惑事件（wa_col_* 等，觸發點 colony、機率 0.5）永遠不會開。
   * 這裡補一份帶同樣觸發點的報告（action colony.sea_trigger，kind system，摘要「（繞過）」；action 要在 colony. 底下才會被活動 colony 放行）。SEA_ENTER_TRIGGER=0 不補。
   */
  injectEnterTrigger(v: NonNullable<ReturnType<typeof readVisit>>): void {
    if (process.env.SEA_ENTER_TRIGGER === '0') return
    this.bypasses.push(`colony.sea_trigger：補發進渡口的觸發點 colony { site: ${v.site}, wall: true, ais: ${(v.ais ?? []).join('/')} }（colony.enter 是 launch 開的，它的觸發點沒進導演）。`)
    this.g.commit({ kind: 'system', action: 'colony.sea_trigger', location: { ...this.g.state.location }, party: [], timeline: [], changes: [], triggers: [{ point: 'colony', where: { site: v.site, wall: true, ais: v.ais ?? [] } }], outcome: { result: 'ok', summary: '（繞過）補發進渡口的觸發點 colony。' } } as never)
  }

  /** 繞過：重讀存檔（卡在渡口出不去時用），亂數往前推、日子過一天，下一次抽到不同的流竄 AI。 */
  reload(n: number): void {
    const g = this.g
    const err = g.load(readFileSync(SAVE, 'utf8'))
    if (err) throw new Error(`讀不了存檔：${err}`)
    applyContentOff(g.state)
    this.seen.clear()
    this.bypass('test.sea_reload', `渡口出不去，重讀存檔（第 ${n} 次）。`)
  }

  /** 繞過：每次造訪之間讓亂數往前、日子過一天（蠱惑事件的冷卻、抽到不同的流竄 AI）。 */
  advance(n: number): void {
    this.bypass('test.sea_advance', `亂數往前 ${n * 3} 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。`, [{ op: 'rng', advance: n * 3 }, { op: 'time', minutes: 1440 }])
  }

  /** 渡口：繞過過牆，launch 渡口。 */
  async toFerry(): Promise<boolean> {
    const g = this.g
    if (readVisit(g.state)) return true
    await this.step('清開場的事', () => this.settle())
    await this.step('補甲板', () => this.ensureDeck())
    await this.step('補事件要的旗標', () => this.ensureBareFlag())
    return (await this.step('繞過：過牆來到渡口', async () => {
      if (worldView(g.k, g.state).room) await this.P.narrate(() => leaveFacility(g.k, g.state), '出店')
      this.bypass('test.sea_wall', '正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。')
      g.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
      this.flags.wall_crossed = g.state.flags['story:wall_crossed'] === true
      const v = readVisit(g.state)
      if (!v) throw new Error('launch 之後沒有 visit')
      this.injectEnterTrigger(v)
      return true
    })) === true
  }

  /** 渡口這一次造訪：站著的每一位搭話、睡一覺、看攤子。回傳這一次的名單。 */
  async visitFerry(n: number, retalk = false): Promise<string[]> {
    const g = this.g
    const v = readVisit(g.state)
    if (!v) return []
    const names = (v.ais ?? []).map((id) => `${ROGUES.get(id) ?? id}（${id}）`)
    this.say(`—— 渡口第 ${n} 次：站著 ${names.join('、')}`)
    for (const id of v.ais ?? []) if (!this.ais.has(id)) this.ais.set(id, { name: ROGUES.get(id) ?? id, talks: 0, events: [] })
    // 進來那一刻導演可能開了蠱惑事件
    await this.step(`第 ${n} 次進渡口：眼前的事`, () => this.settle())
    const people = this.g.gridView()?.people ?? []
    this.say(`格子上看得到的人：${people.map((p) => `${p.name}@${p.at}`).join('、') || '（沒有）'}`)
    const cells = (this.here()?.sheet.def.cells ?? []) as unknown as Array<{ id: string; at: Cell; rogue_spot?: boolean; colony_rest?: boolean; colony_stall?: boolean }>
    const spots = cells.filter((c) => c.rogue_spot)
    for (const [i, id] of (v.ais ?? []).entries()) {
      const spot = spots[i]
      if (!spot) { this.find(`第 ${i + 1} 位流竄 AI（${id}）沒有對應的 rogue_spot（格子只有 ${spots.length} 個）`); continue }
      await this.step(`搭話 ${id}`, async () => {
        if (!(await this.walkBeside(spot.at, `${id}的位置`))) throw new Error('走不到旁邊')
        const n0 = g.state.reports.length
        const talk = await this.useColony('colony.talk', `搭話：${ROGUES.get(id) ?? id}`, spot.id)
        if (talk) this.ais.get(id)!.talks++
        await this.settle(id)
        const got = (g.state.reports as Report[]).slice(n0).filter((r) => /^quest\./.test(r.action ?? '')).map((r) => `${r.action}：${r.outcome.summary}`)
        this.talks.push({ ai: id, name: ROGUES.get(id) ?? id, round: 1, reports: got, extra: [] })
        // 線開了：再搭一次，看進行中有沒有多的回答
        if (retalk && got.some((x) => x.startsWith('quest.start'))) {
          const n1 = g.state.reports.length
          await this.useColony('colony.talk', `再搭話：${ROGUES.get(id) ?? id}`, spot.id)
          await this.settle(id)
          this.talks.push({ ai: id, name: ROGUES.get(id) ?? id, round: 2, reports: (g.state.reports as Report[]).slice(n1).map((r) => `${r.action}：${r.outcome.summary}`), extra: [] })
        }
      })
    }
    const rest = cells.find((c) => c.colony_rest)
    if (rest) {
      await this.step('走到長休格', () => this.walkCell(rest.at, '長休格'))
      await this.useColony('colony.rest', '睡一覺')
      await this.step('睡醒後眼前的事', () => this.settle())
    }
    const stall = cells.find((c) => c.colony_stall)
    if (stall) {
      await this.step('走到攤子', () => this.walkCell(stall.at, '攤子'))
      await this.useColony('colony.stall', '看看攤子')
      await this.step('攤子之後眼前的事', () => this.settle())
    }
    return names
  }

  /** 走到入口、做入口的項目（colony.dive 或 colony.unplug）。 */
  async atEntrance(id: 'colony.dive' | 'colony.unplug', label: string): Promise<boolean> {
    const e = (this.here()?.sheet.def.cells ?? []).find((c) => c.mark === 'E')
    if (!e) { this.find('渡口的地圖沒有入口 E'); return false }
    await this.step('走到入口', () => this.walkCell(e.at as Cell, '入口'))
    return this.useColony(id, label)
  }

  // ---- 深海 ----

  /**
   * 繞過：這一張網內地圖上每個遭遇都標成打贏（地圖實例 ext.net 的 foes.<層>.<節點>.done）。
   * 深海的遭遇是 IV 級（兩隻精英加雜兵），建角出來、單人的主角打不贏（見 real 那一趟：第一場就 lose），要走完海域只能繞過戰鬥。
   */
  skipFoes(): void {
    const g = this.g
    const at = g.state.maps.at
    const net = at ? netExt(g.state, at.map) : null
    const here = this.here()
    if (!at || !net || !here) return
    const next = clone(net)
    const changes: unknown[] = []
    // 和 netrun/fight.ts 的 handledChanges 一樣：節點記做完、那一格改成地板（不然格子走不過去）
    for (const sheet of here.map.sheets) {
      for (const m of sheet.cells ?? []) {
        const node = next.foes[sheet.id]?.[m.id]
        if (m.mark !== 'f' || !node || node.done) continue
        node.done = true
        changes.push({ op: 'map.sheet', map: at.map, sheet: sheet.id, cells: { [pointKey(m.at[0], m.at[1])]: { kind: 'floor', used: true } } })
      }
    }
    // 巡邏隊（路上被看見就開打）也一起拿掉
    const patrols = Array.isArray(next.patrols) ? next.patrols.length : 0
    next.patrols = []
    if (!changes.length && !patrols) return
    changes.push(netExtChange(g.state, at.map, next))
    // 網內的一趟進行中，test.* 的系統報告會被活動 netrun 擋下（「正在網內：只能做網內的事」），所以這一筆的 action 用 netrun.sea_bypass（kind system、摘要「（繞過）」）
    this.bypasses.push(`netrun.sea_bypass：網內地圖 ${at.map} 的 ${changes.length - 1} 個遭遇標成打贏、${patrols} 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。`)
    g.commit({ kind: 'system', action: 'netrun.sea_bypass', location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary: '（繞過）這一張網內地圖的遭遇標成打贏。' } })
  }

  /** 這一個海域（一趟 netrun 兩層）走完；回傳有沒有走到三選一。real 是不繞過戰鬥（真的打）。 */
  async crossSea(real = false): Promise<boolean> {
    const g = this.g
    const sea = readDeep(g.state).run
    const info = `${sea?.sea ?? '?'}（深度 ${sea?.depth ?? '?'}，海況 ${sea?.state ?? '?'}）`
    if (sea && !this.seas.includes(sea.sea)) this.seas.push(sea.sea)
    this.say(`海域 ${info}；地形 ${this.deepTerrain()}`)
    await this.step(`海域 ${info}：入口的事`, () => this.settle())
    // 一層一層走（以這一張圖是第幾張、是不是最後一張為準）；路上被事件、戰鬥打斷就處理完再走
    for (let attempt = 0; attempt < 16 && readRun(g.state); attempt++) {
      const here = this.here()
      const sheets = here?.map.sheets ?? []
      const idx = Math.max(0, sheets.findIndex((x) => x.id === here?.at.sheet))
      const last = idx >= sheets.length - 1
      const out = await this.step(`海域 ${info}：第 ${idx + 1} 層`, async () => {
        const view = netrunView(g.k, g.state)
        this.say(`第 ${idx + 1} 層（${last ? '最後一層' : '外圍'}）：壓力 ${view?.pressure}`)
        if (!real) this.skipFoes()
        try { await clearNetLayer(g, last) } catch (e) {
          if (!/眼前有一件事|正在戰鬥/.test((e as Error).message)) throw e
          this.say(`第 ${idx + 1} 層被打斷（${(e as Error).message}），處理完再走`)
          return 'again'
        }
        return 'done'
      })
      const did = await this.step(`海域 ${info}：第 ${idx + 1} 層之後`, () => this.settle())
      if (out === undefined) break
      if (out === 'again' && !did?.length) { this.find(`第 ${idx + 1} 層被打斷但沒有東西可處理`); break }
    }
    return readDeep(g.state).run?.pending === 'current'
  }

  deepTerrain(): string {
    const run = readDeep(this.g.state).run
    const sea = run ? (FORMAL.content.deep_sea as unknown as Array<{ id: string; name?: string; terrain?: unknown }>).find((s) => s.id === run.sea) : undefined
    if (sea) this.seaTerrain.set(sea.id, `${sea.name ?? ''} ${JSON.stringify(sea.terrain ?? {})}`)
    return sea ? JSON.stringify(sea.terrain ?? {}) : '?'
  }

  // ---- 任務 ----

  /** 起了的流竄 AI 任務（rg_*）。 */
  rgActive(): Array<{ id: string; open: Array<{ node: string; title: string }>; status: string }> {
    return questLog(this.g.k, this.g.state).flatMap((x) => x.quests).filter((q) => q.id.startsWith('rg_')).map((q) => ({ id: q.id, status: q.status, open: q.open.map((o) => ({ node: o.node, title: o.title })) }))
  }

  /** 玩開著的 rg_* 任務點（照 quest-sweep 的節點迴圈）。 */
  async playRg(): Promise<void> {
    const g = this.g
    const list = this.rgActive()
    this.say(`—— rg_* 任務：${list.map((q) => `${q.id}（${q.status}；開著 ${q.open.length}）`).join('、') || '（沒有起的）'}`)
    for (const q of list) if (!this.quests.has(q.id)) this.quests.set(q.id, { status: q.status, nodes: [] })
    for (const q of list) {
      if (q.status !== 'active' || this.played.has(q.id) || this.skippedQ.has(q.id)) continue
      if (this.played.size >= QCAP) { this.quests.get(q.id)!.nodes.push(`（超過 SEA_QCAP=${QCAP} 條，沒有玩）`); this.skippedQ.add(q.id); continue }
      this.played.add(q.id)
      await this.step(`任務 ${q.id}`, async () => {
        const rec = this.quests.get(q.id)!
        for (let k = 0; k < QMAX; k++) {
          const entry = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === q.id)
          if (!entry || entry.status !== 'active') { rec.status = entry?.status ?? '不見了'; rec.nodes.push(`（${rec.status}${entry?.ending ? `：${entry.ending.title}` : ''}）`); break }
          const node = entry.open[0]
          if (!node) { rec.nodes.push('（沒有開著的任務點）'); break }
          const w = node.where
          // 先離開渡口／潛入：任務點在現實的街區
          if (readVisit(g.state)) { this.find(`任務 ${q.id} 的點「${node.title}」要在現實，但還在渡口：先離開渡口`); await this.leaveFerry() }
          if (readDive(g.state)) { try { await this.P.narrate(() => diveExit(g.k, g.state), '登出') } catch (e) { rec.nodes.push(`${node.title}：登出不了（${(e as Error).message}）`); break } }
          if (w && worldView(g.k, g.state).room && (w.kind !== 'block' || w.id !== g.state.location.block || w.facility !== g.state.location.facility)) { try { await this.P.narrate(() => leaveFacility(g.k, g.state), '出店') } catch { /* 出不去就算了 */ } }
          if (w && w.kind === 'block' && w.id !== g.state.location.block) {
            try { await this.P.narrate(() => arrive(g.k, g.state, w.id), `前往 ${w.name}`) } catch (e) { rec.nodes.push(`${node.title}：到不了 ${w.name}（${(e as Error).message}）`); break }
            await this.settle()
          } else if (w && w.kind !== 'block' && w.kind !== 'npc' && w.kind !== 'district') { rec.nodes.push(`${node.title}：任務點在 ${w.kind}（不進）`); break }
          const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === q.id && (m.node === undefined || m.node === node.node))
          if (mk?.at && !(w?.facility && g.state.location.facility === w.facility)) { const r = g.gridMove([mk.at.x, mk.at.y]); if (r.status !== 'applied') { rec.nodes.push(`${node.title}：走不到標記（${r.reason}）`); break } await this.settle() }
          if (w?.facility && g.state.location.facility !== w.facility) {
            try { await this.P.narrate(() => enterFacility(g.k, g.state, w.facility), '進店') } catch (e) { rec.nodes.push(`${node.title}：進不了店（${(e as Error).message}）`); break }
            await this.settle()
          }
          try { g.launch(QUEST_ACTIVITY, { quest: q.id, node: node.node }) } catch (e) { rec.nodes.push(`${node.title}：開不了任務點（${(e as Error).message}）`); break }
          let acted = false
          for (let j = 0; j < 4; j++) {
            const win = windowView(g.k, g.state)
            if (!win) break
            if (win.step === 'wait') { await this.settle(); if (windowView(g.k, g.state)?.step === 'wait') { rec.nodes.push(`${node.title}：視窗等著`); break } continue }
            const opts = win.options.filter((o) => !o.locked)
            if (opts.length) { const o = opts[this.flip++ % opts.length]!; await this.P.narrate(() => actNode(g.k, g.state, o.label), '任務'); rec.nodes.push(`${node.title}：${o.label}`); acted = true; await this.settle(); continue }
            if (win.action && !win.action.locked) { await this.P.narrate(() => actNode(g.k, g.state), '任務'); rec.nodes.push(`${node.title}：${win.action.kind}`); acted = true; await this.settle(); continue }
            if (!win.options.length && !win.action) { await this.P.narrate(() => actNode(g.k, g.state), '任務'); rec.nodes.push(`${node.title}：（故事）`); acted = true; await this.settle(); continue }
            rec.nodes.push(`${node.title}：選項與動作都鎖著（${win.options.map((o) => o.locked).filter(Boolean)[0] ?? win.action?.locked ?? ''}）`)
            if (win.can_leave) await this.P.narrate(() => leaveNode(g.k, g.state), '先放著')
            break
          }
          if (!acted) {
            // 故事點：開了就結算，沒有視窗
            const after = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === q.id)
            if (!after || after.status !== 'active' || !after.open.some((o) => o.node === node.node)) { rec.nodes.push(`${node.title}：開了就結算（沒有視窗；之後 ${after ? after.status : '不見了'}，開著 ${after?.open.map((o) => o.title).join('、') || '無'}）`); await this.settle(); continue }
          }
          if (!acted) { rec.nodes.push(`${node.title}：開了任務點但沒有做成任何事（視窗 ${windowView(g.k, g.state) ? '還開著' : '沒有'}；位置 ${String(g.state.location.block)}／${String(g.state.location.facility ?? '街上')}）`); break }
        }
        if (windowView(g.k, g.state)?.can_leave) { try { await this.P.narrate(() => leaveNode(g.k, g.state), '收尾') } catch { /* 放不下就算了 */ } }
      })
    }
    for (const q of this.rgActive()) { const rec = this.quests.get(q.id); if (rec) rec.status = q.status }
  }

  // ---- 報告 ----

  write(): { md: string; soft: string[] } {
    const t = this.ledger.totals()
    const P = this.P
    const soft = P.notes.filter((x) => x.startsWith('軟斷點'))
    const md = [
      `# 0s 內海：${this.name}`, '',
      `自動產生（tests/real-ai/inner-sea.test.ts；${new Date().toISOString()}）。AI ${AI_ON ? '開（正式的服務商）' : '關'}；存檔 ${SAVE.replace(/^.*\/dev\//, 'dev/')}。`, '',
      '## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）', '', ...(this.bypasses.length ? this.bypasses.map((s) => `- ${s}`) : ['- （沒有）']), '',
      '## 涵蓋率', '',
      `- 流竄 AI 見到 ${this.ais.size} 位：${[...this.ais.entries()].map(([id, a]) => `${a.name}（${id}；搭話 ${a.talks}；事件 ${a.events.join('、') || '無'}）`).join('；') || '無'}`,
      `- 蠱惑事件（rogue_ai 範圍）${this.lures.size} 件：${[...this.lures.entries()].map(([id, l]) => `${id}［${l.picks.join('；')}］`).join('；') || '無'}`,
      `- 事件開過：${[...this.events.entries()].map(([k, v]) => `${k}×${v}`).join('、') || '無'}`,
      `- 深海海域 ${this.seas.length} 個：${this.seas.map((s) => `${s}${this.seaTerrain.get(s) ? `（${this.seaTerrain.get(s)}）` : ''}`).join('、') || '無'}；三選一：${this.choices.join('、') || '無'}`,
      `- 群落（四軸）拜訪：${this.colonies.join('、') || '無'}`,
      `- 戰鬥 ${this.battles.length} 場：${this.battles.join('、') || '無'}`,
      `- rg_* 任務起了 ${this.quests.size} 條：${[...this.quests.entries()].map(([id, q]) => `${id}（${q.status}；做了 ${q.nodes.filter((n) => !n.startsWith('（')).length} 點）`).join('、') || '無'}`,
      `- 報告種類：${[...this.actions.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join('、')}`,
      '', '## 發現（被擋下的動作、錯誤、軟斷點）', '', ...(this.findings.length ? this.findings.map((s) => `- ${s}${(this.dups.get(s) ?? 1) > 1 ? `（共 ${this.dups.get(s)} 次）` : ''}`) : ['- （沒有）']),
      '', '## 系統面（Player 的檢查）', '', ...P.findings.filter((f) => f.kind !== 'retry').map((f) => `- 【${f.kind}】［${f.step}］${f.text}`), ...soft.map((s) => `- ${s}`),
      '', '## 內容面', '', ...(this.content.length ? this.content.map((s) => `- ${s}`) : ['- （沒有）']),
      '', '## AI 用量', '', `- ${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}；重試 ${P.findings.filter((f) => f.kind === 'retry').length}、用規則代替 ${P.findings.filter((f) => f.kind === 'rules').length}`,
      '', '## 路線紀錄', '', ...this.log.map((s) => `- ${s}`),
      ...(this.nat.length ? ['', '## 自然路線的逐步紀錄', '', ...this.nat.map((x) => `- ${x}`)] : []),
      ...(this.talks.length ? ['', '## 渡口搭話的結果', '', ...this.talks.map((t) => `- 第 ${t.round} 次搭話 ${t.name}（${t.ai}）：${t.reports.length ? t.reports.join('｜') : '（沒有 quest.* 報告）'}`)] : []),
      '', '## 任務點紀錄', '', ...[...this.quests.entries()].map(([id, q]) => `- ${id}：${q.nodes.join(' → ') || '（沒有做）'}`), '',
    ].join('\n')
    const prose = `# 0s 內海 ${this.name} 的 AI 正文\n\n${this.prose.join('\n')}`
    expect(leaks(md) || leaks(prose), '報告裡出現金鑰').toBe(false)
    mkdirSync(OUT, { recursive: true })
    writeFileSync(`${OUT}${this.name}.md`, md)
    writeFileSync(`${OUT}${this.name}-prose.md`, prose)
    writeLedger(`sea-${this.name}${process.env.SEA_TAG ?? ''}`, this.ledger, { title: `0s 內海 ${this.name} 帳本`, notes: this.findings.slice(0, 40) })
    return { md, soft }
  }
}

describe.skipIf(!HAS_KEY)('0s 內海', () => {
  // ---- 路線 1：城裡潛入 ----
  it.skipIf(!ROUTES.includes('dive'))('城裡潛入：潛艙店 → 潛入 → 去處 → 登出', async () => {
    const R = new Route('dive')
    const g = R.g
    try {
      await R.step('清開場的事', () => R.settle())
      // 到有潛艙店的街區（正式包：b_hive_west F2、b_kabuki42_mid_south F6、b_sakuramachi_denki F8）；照順序試到走得到為止
      const pods = (FORMAL.content.block as unknown as Array<{ id: string; facilities?: Record<string, { type?: string }> }>).flatMap((b) => Object.entries(b.facilities ?? {}).filter(([, f]) => f.type === 'pod_shop').map(([m]) => ({ block: b.id, marker: m })))
      R.say(`正式包的潛艙店：${pods.map((p) => `${p.block}/${p.marker}`).join('、')}`)
      let target: { block: string; marker: string } | undefined
      for (const p of pods) {
        const ok = await R.step(`前往 ${p.block}`, async () => { await R.P.goBlock(p.block); return String(g.state.location.block) === p.block })
        if (ok) { target = p; break }
      }
      if (!target) R.find('哪一間潛艙店的街區都走不到')
      if (target) {
        await R.step('走到潛艙店門口', async () => { try { walkTo(g, target!.marker) } catch (e) { R.say(`走到 ${target!.marker} 失敗（${(e as Error).message}），直接進店`) } await R.settle() })
        await R.step('進潛艙店', async () => { await R.P.narrate(() => enterFacility(g.k, g.state, target!.marker), '進潛艙店'); await R.settle() })
        const o = diveOptions(g.k, g.state)
        R.say(`潛入選項：here=${o.here ? `${o.here.name}（費用 ${o.here.fee}、押金 ${o.here.deposit}、安全 ${o.here.safe}）` : '無'}；甲板 ${o.deck}；能潛 ${o.ok}；擋 ${o.block ?? '無'}`)
        // 沒有橋時才繞過
        const pc = g.state.actors[g.state.pc!]!
        if (!pc.ext.bridge && o.block?.includes('橋')) {
          R.bypass('test.sea_bridge', '主角沒有橋，補上 actor.ext.bridge（四項各 30）。', [{ op: 'actor.ext', id: g.state.pc, key: 'bridge', value: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } }])
        }
        if (!o.ok && !o.block?.includes('橋')) R.find(`潛艙店裡現在潛不進去：${o.block}`)
        const dived = await R.step('潛入', async () => { await R.P.narrate(() => diveEnter(g.k, g.state), '潛入'); await R.settle(); return !!readDive(g.state) })
        if (dived) {
          const rows = diveSites(g.k, g.state)
          R.say(`去處 ${rows.length} 個：${rows.map((s) => `${s.name}（${s.kind}／${s.need}／${s.block ?? '去得了'}）`).join('、') || '（沒有）'}`)
          if (rows.length === 0) R.find('城裡潛入之後「去處」是空的：正式包唯一的 net_site 是渡口 ns_wall_ferry，它的 when 是旗標 ferry_by_wall_only（data/world/net_sites.json:7；只給過牆用），沒有固定子網、迷宮館或內海街區可去；城裡潛入只能登出。')
          for (const s of rows) {
            if (s.block) { R.find(`去處「${s.name}」去不了：${s.block}`); continue }
            await R.step(`去 ${s.name}`, async () => {
              await R.P.narrate(() => diveGo(g.k, g.state, s.id), `去 ${s.name}`)
              await R.settle()
              R.say(`去了之後：活動 ${g.k.activity.active(g.state).map((a) => a.kind).join('、')}；網內一趟 ${readRun(g.state) ? '有' : '無'}`)
              for (let l = 0; l < 6 && readRun(g.state); l++) { try { await clearNetLayer(g, false) } catch (e) { R.find(`網內第 ${l + 1} 層：${(e as Error).message}`); break } await R.settle() }
            })
          }
          await R.step('登出', async () => {
            if (readRun(g.state)) R.find('登出前網內的一趟還沒結束（exit 會擋）')
            await R.P.narrate(() => diveExit(g.k, g.state), '登出')
            await R.settle()
            R.say(`登出之後：潛入 ${readDive(g.state) ? '還在' : '結束'}；在 ${String(g.state.location.block)}／${String(g.state.location.facility ?? '街上')}`)
          })
        }
      }
      // 區域（area）：入口都是街區上的設施，不從渡口、深海或潛入進去
      const areas = FORMAL.content.area as unknown as Array<{ id: string; name: string; entrance: { block: string; facility: string } }>
      R.say(`區域 ${areas.length} 個，入口都在街區設施（${areas.map((a) => `${a.id}@${a.entrance.block}/${a.entrance.facility}`).join('、')}）：不從內海進，這一條路不碰。`)
      await R.step('rg 任務', () => R.playRg())
    } finally {
      const out = R.write()
      expect(out.soft.length).toBeLessThanOrEqual(3)
    }
  }, 2 * 60 * 60 * 1000)

  // ---- 路線 2：渡口 ----
  it.skipIf(!ROUTES.includes('ferry'))('渡口：流竄 AI、蠱惑事件、睡覺、攤子、拔線、任務', async () => {
    const R = new Route('ferry')
    const g = R.g
    try {
      for (let n = 1; n <= VISITS; n++) {
        if (n > 1) R.advance(n)
        if (!(await R.toFerry())) break
        await R.visitFerry(n)
        // 離開：拔線（失敗一次之後渡口只能潛入深海：潛入深海再浮上來收尾）
        const unplug = await R.atEntrance('colony.unplug', '拔線')
        await R.step('拔線之後眼前的事', () => R.settle())
        if (readVisit(g.state)) {
          R.find(`拔線之後還在渡口：${unplug ? '（沒拔成，渡口這次不能再拔）' : '（拔線被擋）'}；改潛入深海再上浮`)
          await R.useColony('colony.dive', '潛入深海（拔線沒成）')
          await R.step('深海入口的事', () => R.settle())
          await R.step('深海上浮', async () => {
            if (readDeep(g.state).run) await R.crossSea()
            if (readDeep(g.state).run?.pending === 'current') await R.P.narrate(() => useDeep(g.k, g.state, 'deep.surface'), '上浮')
            await R.settle()
          })
        }
        R.say(`第 ${n} 次之後：活動 ${g.k.activity.active(g.state).map((a) => a.kind).join('、') || '無'}；潛入 ${readDive(g.state) ? '還在' : '無'}`)
        if (R.rgActive().length) await R.step('rg 任務', () => R.playRg())
        if (readDive(g.state)) await R.step('登出', async () => { await R.P.narrate(() => diveExit(g.k, g.state), '登出'); await R.settle() })
        if (readVisit(g.state)) { R.find(`第 ${n} 次之後還卡在渡口（出不去）：重讀存檔`); R.reload(n) }
      }
      // 繞過：蠱惑事件沒有起任何 rg_* 任務（wa_col_welcome 的 start_quest 要的 $a.quest 換不到）時，照開頭條件挑第一條開得了的 rg_* 線直接開，讓任務點那一段有東西玩
      if (!R.rgActive().length && !readVisit(g.state) && !g.battle) {
        await R.step('繞過：開 rg 任務', async () => {
          const ids = (FORMAL.content.quest as unknown as Array<{ id: string }>).map((q) => q.id).filter((id) => id.startsWith('rg_'))
          const open = ids.filter((id) => startBlock(g.k, g.state, id) === null)
          R.say(`rg_* 線 ${ids.length} 條，開頭條件現在成立的 ${open.length} 條：${open.join('、') || '無'}`)
          if (!open.length) throw new Error('沒有一條 rg_* 線的開頭條件成立')
          // 最多開 4 條（有的開了沒有開著的任務點：見 playRg 的紀錄）
          for (const id of open.slice(0, 4)) {
            const plan = startPlan(g.k, g.state, id)
            if (!plan) { R.find(`startPlan(${id}) 沒有回應，開頭條件已過卻開不了`); continue }
            R.bypass('test.sea_quest', `照開頭條件開「${plan.title}」（${id}）：蠱惑事件沒有起任何 rg_* 任務。`, plan.changes as never[])
          }
          await R.settle()
        })
      }
      await R.step('rg 任務（收尾）', () => R.playRg())
    } finally {
      const out = R.write()
      expect(R.ais.size, '一位流竄 AI 都沒見到').toBeGreaterThan(0)
      expect(out.soft.length).toBeLessThanOrEqual(3)
    }
  }, 3 * 60 * 60 * 1000)

  // ---- 路線 3：深海 ----
  it.skipIf(!ROUTES.includes('deep'))('深海：渡口入口潛入 → 海域 → 三選一 → 上浮', async () => {
    const R = new Route('deep')
    const g = R.g
    // 前 TRIPS 趟繞過戰鬥走完整個流程；最後一趟（REAL）真的打：主角打不贏，走戰敗
    const plan = [...Array.from({ length: TRIPS }, () => false), ...(REAL ? [true] : [])]
    try {
      for (const [i, real] of plan.entries()) {
        const trip = i + 1
        R.say(`—— 第 ${trip} 趟（${real ? '真的打' : '繞過戰鬥'}）`)
        if (trip > 1 && !readVisit(g.state)) R.advance(trip)
        if (!(await R.toFerry())) break
        await R.step(`第 ${trip} 趟：渡口入口的事`, () => R.settle())
        await R.atEntrance('colony.dive', `第 ${trip} 趟潛入深海`)
        await R.step(`第 ${trip} 趟：深海入口的事`, () => R.settle())
        if (!readDeep(g.state).run) { R.find(`第 ${trip} 趟：colony.dive 之後沒有深海的一趟`); continue }
        for (let s = 0; s < 8; s++) {
          if (!readDeep(g.state).run) break
          const reached = await R.crossSea(real)
          if (!reached) { R.find(`第 ${trip} 趟第 ${s + 1} 個海域沒走到三選一（pending=${readDeep(g.state).run?.pending ?? '-'}）`); break }
          const opts = optionsOf(g.k, g.state)
          R.say(`三選一：${opts.map((o) => `${o.id}${o.block ? `（擋：${o.block}）` : ''}`).join('、')}`)
          const colony = opts.find((o) => o.id === 'colony')
          if (!colony) R.find('三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸')
          else if (colony.block) R.find(`三選一的「去群落」擋著：${colony.block}`)
          else {
            await R.step('去群落', async () => {
              await R.P.narrate(() => useDeep(g.k, g.state, 'deep.colony'), '去群落')
              R.colonies.push(String(readVisit(g.state)?.site ?? '?'))
              await R.settle()
            })
          }
          const cur = opts.find((o) => o.id === 'current')
          const last = s === 7 || !cur || cur.block !== null
          // 走了幾個海域之後：還有下一趟就回渡口（再潛一趟看別的海域），沒有就上浮
          if (last || s >= 3) {
            const pick = i < plan.length - 1 && opts.find((o) => o.id === 'ferry' && !o.block) ? 'deep.ferry' : 'deep.surface'
            R.choices.push(pick)
            await R.step(`三選一：${pick}`, async () => { await R.P.narrate(() => useDeep(g.k, g.state, pick), pick); await R.settle() })
            break
          }
          R.choices.push('deep.current')
          await R.step('三選一：跟著海流往下', async () => { await R.P.narrate(() => useDeep(g.k, g.state, 'deep.current'), '跟著海流往下'); await R.settle() })
        }
        if (readDeep(g.state).run) R.find(`第 ${trip} 趟收尾時深海的一趟還沒結束（${readDeep(g.state).run?.pending ?? '走到一半'}）`)
        R.say(`第 ${trip} 趟之後：活動 ${g.k.activity.active(g.state).map((a) => a.kind).join('、') || '無'}；潛入 ${readDive(g.state) ? '還在' : '無'}；上一趟 ${JSON.stringify(readDeep(g.state).last ?? null)}`)
        if (R.rgActive().length) await R.step('rg 任務', () => R.playRg())
        // 回渡口了就直接再潛一趟（不再繞過）；否則人還在潛入裡，登出
        if (readVisit(g.state) && i < plan.length - 1) continue
        if (readDive(g.state)) await R.step('登出', async () => { await R.P.narrate(() => diveExit(g.k, g.state), '登出'); await R.settle() })
      }
    } finally {
      const out = R.write()
      expect(out.soft.length).toBeLessThanOrEqual(3)
    }
  }, 3 * 60 * 60 * 1000)

  // ---- 路線 4：自然路線（不用過牆、旗標、觸發點的繞過） ----
  it.skipIf(!ROUTES.includes('natural'))('自然路線：租甲板 → 鯨落 → 水道圖 → 過礁 → 沉船帶 → 牆 → 渡口搭話', async () => {
    const R = new Route('natural')
    const g = R.g
    try {
      await R.step('清開場的事', () => R.settle())

      // 5. 開車與「前往鯨落」
      await R.step('檢查：開車的目的地與前往鯨落', async () => {
        const groups = driveTargets(g.k, g.state)
        R.nat.push(`driveTargets 的區：${groups.map((x) => x.district).join('、')}；有 inner_sea：${groups.some((x) => x.district === 'inner_sea')}；有 b_reef_whalefall：${groups.some((x) => x.blocks.some((b) => b.block === 'b_reef_whalefall'))}`)
        R.nat.push(`driveBlock(b_reef_whalefall)：「${driveBlock(g.k, g.state, 'b_reef_whalefall')}」`)
        try { arrive(g.k, g.state, 'b_reef_whalefall'); R.nat.push('world.arrive(b_reef_whalefall)：沒有被擋（草稿做得出來）') } catch (e) { R.nat.push(`world.arrive(b_reef_whalefall)：被擋「${(e as Error).message}」`) }
        for (const source of ['ai', 'builtin'] as const) {
          const res = g.k.effects.resolve([{ kind: 'move', block: 'b_reef_whalefall' }] as never, effectCtx(g.k, g.state, { source }))
          R.nat.push(`move 效果（來源 ${source}）：errors「${res.errors.join('；') || '無'}」；changes ${res.changes.length} 筆`)
        }
        // 草稿做得出來，真的提交會怎樣：存起來、提交、記結果、讀回去
        const snapTxt = g.save('manual', new Date().toISOString(), 'sea-arrive-check')
        try { g.commit(arrive(g.k, g.state, 'b_reef_whalefall')); R.nat.push(`world.arrive 的草稿提交之後：位置 ${String(g.state.location.block)}／區 ${String(g.state.location.district)}；活動 ${g.k.activity.active(g.state).map((a) => a.kind).join('、') || '無'}`) } catch (e) { R.nat.push(`world.arrive 的草稿提交被擋「${(e as Error).message}」`) }
        const lerr = g.load(snapTxt)
        if (lerr) throw new Error(`讀回存檔失敗：${lerr}`)
        applyContentOff(g.state)
        const before = String(g.state.location.block)
        const r = await R.P.act({ kind: 'free', text: '我前往鯨落' })
        R.nat.push(`自由行動「我前往鯨落」：status ${r.status}；位置 ${before} → ${String(g.state.location.block)}（AI 關著只走規則，AI 寫的 move 指示要有 AI 才驗）`)
      })

      // 1. 沒有甲板：租甲板
      const pod = await R.toPodShop()
      if (pod) {
        const o = diveOptions(g.k, g.state)
        R.snap('進潛艙店（late-pleasure，沒有自己的甲板）')
        R.nat.push(`潛入選項：${o.here ? `${o.here.name}（費用 ${o.fee}、押金 ${o.deposit}、租 ${o.here.rental?.name ?? '無'}、安全 ${o.here.safe}）` : '無接入點'}；甲板來源 ${o.deck}；現金要 ${o.cost}；能潛 ${o.ok}；擋「${o.block ?? '無'}」`)
        const cash0 = g.state.money.cash
        const dived = await R.step('潛入（租甲板）', async () => { await R.P.narrate(() => diveEnter(g.k, g.state), '潛入'); await R.settle(); return !!readDive(g.state) })
        R.snap('租甲板潛入之後')
        R.nat.push(`現金 ${cash0} → ${g.state.money.cash}（差 ${g.state.money.cash - cash0}；預期費用 30＋押金 50 = −80）`)
        if (dived) {
          const rows = diveSites(g.k, g.state)
          R.nat.push(`潛入的去處 ${rows.length} 個：${rows.map((x) => `${x.name}（${x.id}／${x.kind}／need ${x.need}／${x.block ?? '去得了'}）`).join('、') || '（沒有）'}`)
          const whale = rows.find((x) => x.id === 'ns_reef_whalefall')
          if (!whale) R.find('潛入清單沒有鯨落（ns_reef_whalefall）')
          else R.nat.push(`租來的甲板去鯨落：goBlock =「${diveGoBlock(g.k, g.state, 'ns_reef_whalefall') ?? '去得了'}」`)
          await R.step('租來的甲板去鯨落', async () => { await R.P.narrate(() => diveGo(g.k, g.state, 'ns_reef_whalefall'), '去鯨落') })
          const cash1 = g.state.money.cash
          await R.step('登出（租用甲板）', async () => { await R.P.narrate(() => diveExit(g.k, g.state), '登出'); await R.settle() })
          R.nat.push(`登出：現金 ${cash1} → ${g.state.money.cash}（差 ${g.state.money.cash - cash1}；預期押金 +50 退回）；潛入 ${readDive(g.state) ? '還在' : '結束'}`)
        }
      }

      // 2. 自己的甲板：潛入 → 鯨落 → 老攤 → 過礁 → 沉船帶 → 牆
      R.nat.push(`—— 換成有自己甲板的存檔（${NAT_SAVE.replace(/^.*\/dev\//, 'dev/')}）——`)
      R.say('換存檔：自己的甲板')
      R.loadSave(NAT_SAVE)
      await R.step('清開場的事（自己的甲板）', async () => { await R.settle(); await R.clearWindow() })
      const pod2 = await R.toPodShop()
      if (pod2) {
        const o2 = diveOptions(g.k, g.state)
        R.snap('進潛艙店（有自己的甲板）')
        R.nat.push(`潛入選項：甲板來源 ${o2.deck}；費用 ${o2.fee}、押金 ${o2.deposit}、現金要 ${o2.cost}；能潛 ${o2.ok}；擋「${o2.block ?? '無'}」`)
        const cashA = g.state.money.cash
        await R.step('潛入（自己的甲板）', async () => { await R.P.narrate(() => diveEnter(g.k, g.state), '潛入'); await R.settle() })
        R.nat.push(`現金 ${cashA} → ${g.state.money.cash}（差 ${g.state.money.cash - cashA}；預期費用 −30、不收押金）`)
        const rows2 = readDive(g.state) ? diveSites(g.k, g.state) : []
        R.nat.push(`潛入的去處：${rows2.map((x) => `${x.name}（${x.block ?? '去得了'}）`).join('、') || '（沒有）'}`)
        await R.step('去鯨落', async () => { await R.P.narrate(() => diveGo(g.k, g.state, 'ns_reef_whalefall'), '去鯨落'); await R.settle() })
        R.snap('到了鯨落')
        const cells = (R.here()?.sheet.def.cells ?? []) as unknown as Array<{ id: string; at: Cell; mark?: string; name?: string }>
        R.nat.push(`鯨落的版面標記：${cells.map((c) => `${c.id}${c.name ? `「${c.name}」` : ''}@${c.at}`).join('、')}`)
        // 老攤（F2）買水道圖
        const stall = cells.find((c) => c.id === 'F2')
        if (!stall) R.find('鯨落的版面沒有 F2（老攤）')
        else {
          await R.step('走到老攤 F2', async () => { if (!(await R.walkCell(stall.at, '老攤 F2'))) throw new Error('走不到 F2') })
          R.snap('站在 F2')
          const rv = reefView(g.k, g.state)
          R.nat.push(`reefView.buy：${rv.buy ? `${rv.buy.name} 價 ${rv.buy.price}，擋「${rv.buy.block ?? '無'}」` : '（這裡不賣水道圖）'}；開始過礁：${rv.start.here ? '在水道口' : '不在水道口'}，擋「${rv.start.block ?? '無'}」`)
          const cashB = g.state.money.cash
          await R.step('買水道圖', async () => { await R.P.narrate(() => reefBuy(g.k, g.state), '買水道圖'); await R.settle() })
          R.nat.push(`買水道圖：現金 ${cashB} → ${g.state.money.cash}（差 ${g.state.money.cash - cashB}；預期 −600）；水道圖 ${JSON.stringify(reefView(g.k, g.state).chart)}`)
        }
        // 過礁
        await R.step('開始過礁', async () => {
          const why = reefView(g.k, g.state).start.block
          R.nat.push(`開始過礁前：擋「${why ?? '無'}」`)
          g.launch('reef', {}, { by: 'ui' })
          await R.settle()
        })
        R.snap('開始過礁之後')
        await R.crossReef()
        R.snap('過礁之後')
        if (readRun(g.state)) {
          const wv = netrunView(g.k, g.state)
          R.nat.push(`沉船帶：壓力 ${wv?.pressure}、追蹤度 ${JSON.stringify((wv as { trace?: unknown } | null)?.trace ?? null)}`)
          await R.crossWreck()
        } else R.find(`過礁之後沒有進沉船帶（passage ${JSON.stringify(readWreck(g.state).passage ?? null)}）`)
        // 3. 渡口
        if (readVisit(g.state)) {
          R.nat.push(`到渡口：flag story:wall_crossed ${g.state.flags['story:wall_crossed'] === true}、visit ${JSON.stringify(readVisit(g.state))}`)
          await R.visitFerry(1, true)
          for (const t of R.talks) R.nat.push(`搭話 ${t.name}（第 ${t.round} 次）：${t.reports.join('｜') || '沒有 quest.* 報告'}`)
          // SEA_NAT_UNPLUG=1（0e3 重驗第 4 點）：潛入中走到渡口之後在入口拔線（人還在潛入裡），不玩 rg 任務
          if (process.env.SEA_NAT_UNPLUG === '1') {
            const ok = await R.atEntrance('colony.unplug', '拔線（潛入中）')
            await R.step('拔線之後眼前的事', () => R.settle())
            R.nat.push(`潛入中拔線：${ok ? '做了' : '沒做成'}；之後 渡口 ${readVisit(g.state) ? '還在' : '結束'}、潛入 ${readDive(g.state) ? '還在' : '結束'}`)
            if (readDive(g.state)) await R.step('登出', async () => { await R.P.narrate(() => diveExit(g.k, g.state), '登出'); await R.settle() })
          } else await R.step('rg 任務', () => R.playRg())
        } else R.find('過牆之後沒有人在渡口（沒有 visit）')
        // 再抽幾批站著的流竄 AI 看「還不打算對你開口」那一句（這幾次用繞過進渡口：讀回存檔、亂數與日子往前、launch 渡口）
        const EXTRA = Number(process.env.SEA_NAT_EXTRA ?? 3)
        for (let n = 1; n <= EXTRA; n++) {
          R.nat.push(`—— 繞過造訪 ${n}（讀回 ${NAT_SAVE.replace(/^.*\/dev\//, 'dev/')}）——`)
          R.loadSave(NAT_SAVE)
          await R.step('清開場的事（繞過造訪）', async () => { await R.settle(); await R.clearWindow() })
          R.advance(n + 1)
          if (!(await R.toFerry())) break
          await R.visitFerry(100 + n, true)
        }
      }
      for (const id of Object.keys(PREFER).filter((x) => x.startsWith('wa_'))) {
        const req = JSON.stringify((EVENTS.get(id) as { requires?: unknown } | undefined)?.requires ?? null)
        R.nat.push(`事件 ${id}：${R.events.get(id) ? `出現 ${R.events.get(id)} 次` : '這一趟沒有出現'}（要求 ${req.replace(/"kind":/g, '').slice(0, 160)}）`)
      }
      R.nat.push(`進渡口那一刻的觸發點 colony（自然路線過牆，沒有補發）：這一趟自然進渡口之後開的 wa_*／nt_colony 事件 ${[...R.events.keys()].filter((x) => x.startsWith('wa_')).join('、') || '無'}（含繞過造訪的）`)
    } finally {
      const out = R.write()
      expect(out.soft.length).toBeLessThanOrEqual(3)
    }
  }, 3 * 60 * 60 * 1000)
})
