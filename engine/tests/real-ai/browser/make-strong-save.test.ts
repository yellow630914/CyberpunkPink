// 0s 測試資料：「練好的角色」存檔（給瀏覽器驗內海深處：四軸群落、無燈海）。可重跑。
// 不是驗收：這支讀程式與資料、用標明的繞過把角色調強，再用引擎實際走一遍確認走得到，最後用瀏覽器讀檔試走一小段。
//
// 兩份存檔（UI 的存檔格式 cyberpunkpink-ui-save，世界 formal；可以「匯入」或寫進 localStorage 的存檔格）：
//   A strong-normal.json：沉溺 55（過牆要 ≥ 50；一路走到深海三選一時約 88：≥ 群落門檻 50、≥ 居民的門 65、< 100），潛入中站在鯨落的老攤（F2），已買水道圖。
//                          從這裡過礁 → 沉船帶 → 牆 → 渡口 → 深海 → 三選一「去群落」到四軸群落。
//   B strong-sink100.json：全隊沉溺 100，深海一個海域的最後一層、首領已打倒、站在閘門上：在閘門上「通過」就到三選一（多一項「往更深處」）。
// 繞過全部是系統報告（action test.strong_*，摘要「（繞過）…」）；潛入之後不再繞過（網內不收 test.*）。
// AI 關著（不花錢）；金鑰只在 realGame 的服務商設定裡，不進存檔（寫檔前檢查）。
//
// 跑法（cd engine）：
//   MS_PHASE=engine npm run -s test:real-ai -- tests/real-ai/browser/make-strong-save.test.ts   做存檔＋引擎驗證
//   MS_PHASE=browser MS_PORT=5861 npm run -s test:real-ai -- tests/real-ai/browser/make-strong-save.test.ts   瀏覽器讀檔試走（vite 自己起）
//   MS_PHASE=all（預設）兩段都跑。
// 輸出：dev/reports/0s-verify/saves/strong-normal.json、strong-sink100.json、make-log.txt；截圖在 MS_SHOTS（預設 scratchpad/shots/strong-save/）。
import type { ChildProcess } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../../src'
import type { ReportDraft } from '../../../src/core'
import { gridHere } from '../../../src/core'
import { buildCreationReport } from '../../../src/features/creation'
import { acceptDefeat, defeatOf } from '../../../src/features/defeat'
import { chooseOption, eventView } from '../../../src/features/director'
import { sceneRawOf } from '../../../src/features/scene'
import { enterFacility } from '../../../src/features/world'
import { installDraft, removeDraft } from '../../../src/features/deck'
import { enter as diveEnter, go as diveGo } from '../../../src/features/dive'
import { colonyFeature, readVisit } from '../../../src/features/colony'
import { optionsOf, readDeep, useDeep } from '../../../src/features/deep'
import { buyDraft as reefBuy, chooseDraft as reefChoose, legDraft as reefLeg, reefView, readWreck, useWreck, wreckView } from '../../../src/features/wreck'
import { readRun, useNode } from '../../../src/features/netrun'
import { introView, skipIntro } from '../../../src/features/quest'
import { walkTo } from '../../../src/testkit/scenarios'
import { clearNetLayer, winNetFoe } from '../../../src/testkit/m6/scenarios'
import { FORMAL, HAS_KEY, Ledger, applyContentOff, leaks, realGame } from '../kit'
import { draftFor } from '../flow'
import { Player, fightOutSafe } from '../player'
import { type Browser, type Page, launchBrowser, newPlayerPage, safeShot, startVite, takeToasts } from './harness'

const PHASE = process.env.MS_PHASE ?? 'all'
const PORT = Number(process.env.MS_PORT ?? 5861)
const BASE = `http://localhost:${PORT}`
const PREFER: Record<string, string> = { cm_net_trace60: 'o2', cm_net_trace90: 'o1', cm_net_patrol: 'o2', nt_wreck_ghost: 'o1' }
/** A 的起始沉溺：一路過礁、沉船帶、一個海域大約 +33，到三選一時約 88（過牆要 ≥ 50；≥ 群落 50、≥ 居民的門 65、< 100，所以看不到「往更深處」） */
const A_SINK = Number(process.env.MS_A_SINK ?? 55)
const SEED = Number(process.env.MS_SEED ?? 20261211)
const OUT = process.env.MS_OUT ? `${process.env.MS_OUT.replace(/\/$/, '')}/` : fileURLToPath(new URL('../../../../dev/reports/0s-verify/saves/', import.meta.url))
const SHOTS = process.env.MS_SHOTS ?? '/tmp/claude-0/s/689122939558/scratchpad/shots/strong-save/'
const LOG = `${OUT}make-log.txt`
const L = (s: string): void => { const t = leaks(s) ? '（含金鑰，略）' : s; appendFileSync(LOG, t + '\n') }

type Cell = [number, number]
const sys = (action: string, changes: unknown[], summary: string) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok' as const, summary: `（繞過）${summary}` } })

// ---- 調強的數值（README 照這裡寫）----
const ATTRS: Record<string, number> = { body: 18, reflex: 20, tech: 16, intellect: 20, resolve: 20, charm: 20 }
const SKILLS = ['perform', 'seduce', 'interface', 'firearms', 'stealth', 'sync', 'composure', 'brawl', 'heavy', 'athletics', 'investigate', 'streetwise', 'negotiate', 'intimidate', 'mechanics', 'cyberware', 'medicine']
const DECK_BP = 'cyb_no_trace' // V 級甲板（6 槽、防火牆 14、追蹤度起點低）
const BRIDGE_BP = 'cyb_orihime_standard_400'
/** 裝上的構裝（照順序裝到槽滿）與備用（留在背包） */
const SLOTTED = ['cs_service_down', 'cs_judgment_4', 'cs_confession_4', 'cs_night_patrol_4', 'cs_last_train', 'cs_holy_shield_4']
const SPARE = ['cs_barrage_4', 'cs_hymn_4', 'cs_light_blade_4', 'cs_support_window_4', 'cs_judgment_4', 'cs_confession_4']
const ITEMS: Array<[string, number]> = [['it_medgel_4', 6], ['it_medgel_3', 6], ['it_coolant_4', 6], ['it_coolant_3', 6], ['it_wake_up', 4], ['it_script_backfill_4', 2], ['it_script_eraser_4', 2], ['it_script_cooldown_patch_4', 2]]

const bundle = (g: Game, label: string): string => {
  const t = g.state.time
  const time = `${String(t.hour).padStart(2, '0')}:${String(t.minute ?? 0).padStart(2, '0')}`
  const engine = g.save('manual', new Date().toISOString(), label)
  return JSON.stringify({ format: 'cyberpunkpink-ui-save', version: 1, meta: { label: `${label}・第 ${t.day} 天 ${time}`, day: t.day, time, place: label, savedAt: new Date().toISOString(), kind: '手動', world: 'formal' }, engine, legacy: {} })
}

class Maker {
  readonly ledger = new Ledger()
  readonly g = realGame(this.ledger, { ai: { ai: false } })
  readonly P = new Player(this.g, this.ledger)
  readonly bypasses: string[] = []
  readonly battles: string[] = []
  readonly rerolls: string[] = []
  private seenR = 0
  /** 新的戰鬥結算報告（clearNetLayer、winNetFoe 自己打的也記） */
  scanBattles(): void {
    const rs = this.g.state.reports
    for (; this.seenR < rs.length; this.seenR++) {
      const r = rs[this.seenR]!
      if (r.action === 'battle.end' || r.action === 'battle.abort') { const pc = this.g.state.actors[this.g.state.pc!]!; const s = `${r.action}：${r.outcome.result}／${r.outcome.summary.slice(0, 80)}（主角 hp ${pc.hp}、感載 ${pc.load}）`; this.battles.push(s); L(`  ${s}`) }
    }
  }

  say(s: string): void { L(s) }
  bypass(action: string, summary: string, changes: unknown[]): void {
    this.g.commit(sys(action, changes, summary) as never)
    this.bypasses.push(`${action}：${summary}`)
    L(`［繞過］${action}：${summary}`)
  }
  async narrate(make: () => ReportDraft | ReportDraft[], label: string): Promise<void> {
    await this.P.narrate(make, label)
    await this.settle()
  }
  here() { return gridHere(this.g.k, this.g.state) }
  at(): Cell { const a = this.g.state.maps.at!; return [a.x, a.y] }
  stat(id: string): number { try { return this.g.k.stats.stat(this.g.state, this.g.state.pc!, id) } catch { return NaN } }

  /** 眼前的事：事件選第一個選得了的、場景停、戰鬥真的打（記結果）、戰敗接受。 */
  async settle(): Promise<string[]> {
    const g = this.g
    const log: string[] = []
    for (let i = 0; i < 30; i++) {
      if (introView(g.k, g.state)) { g.commit(skipIntro(g.k, g.state)); log.push('略過開頭'); continue }
      const ev = eventView(g.k, g.state)
      if (ev) {
        const opts = ev.options.filter((x) => !x.locked)
        const pref = PREFER[ev.event]
        const order = [...opts.filter((o) => o.id === pref), ...opts.filter((o) => o.id !== pref)]
        let ok = false
        for (const o of order) {
          // 有檢定的選項：失敗把人踢出網內（拔線）時讀回、亂數往前再選（驗證路線用；繞過，記下來）
          for (let t = 0; t < 6; t++) {
            const inRun = !!readRun(g.state)
            const snap = g.save('manual', new Date().toISOString(), 'ms-event')
            try { await this.P.narrate(() => chooseOption(g.k, g.state, o.id), `事件 ${ev.event}`) } catch { break }
            ok = true
            if (inRun && !readRun(g.state) && t < 5) {
              g.load(snap); applyContentOff(g.state)
              g.state.rng.cursor = (g.state.rng.cursor ?? 0) + t + 3
              this.rerolls.push(`事件 ${ev.event}/${o.id} 的檢定沒過、被踢出網內：讀回重選（第 ${t + 1} 次）`)
              ok = false
              continue
            }
            break
          }
          if (ok) { log.push(`事件 ${ev.event}/${o.id}「${o.text}」`); break }
        }
        if (!ok) throw new Error(`事件 ${ev.event} 選不了`)
        continue
      }
      if (sceneRawOf(g.state)) { await g.sceneFinish({ how: 'stop' }); log.push('場景停下'); continue }
      if (g.battle) {
        const foes = Object.values(g.battle.units as Record<string, { side?: string; name?: string; rank?: string }>).filter((u) => u.side !== 'party').map((u) => `${u.name}(${u.rank ?? ''}/${u.side})`).join('、')
        const r = await fightOutSafe(g)
        const pcU = g.state.actors[g.state.pc!]!
        const s = `戰鬥（${g.battle?.mode ?? '已結束'}）對手 ${foes} → ${r?.outcome}${r?.stuck ? `；${r.stuck}` : ''}；主角 hp ${pcU.hp}、感載 ${pcU.load}`
        this.battles.push(s); log.push(s)
        await g.textIdle()
        continue
      }
      if (defeatOf(g.state)) { await this.P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗'); log.push('戰敗！'); this.battles.push('戰敗'); continue }
      break
    }
    this.scanBattles()
    if (log.length) L(`  眼前的事：${log.join('｜')}`)
    return log
  }

  async walkCell(to: Cell, what: string): Promise<boolean> {
    for (let i = 0; i < 10; i++) {
      const a = this.at()
      if (a[0] === to[0] && a[1] === to[1]) return true
      const r = this.g.gridMove(to)
      if (r.status !== 'applied') { L(`走不到${what}${to}：${r.reason ?? ''}`); return false }
      await this.settle()
    }
    const a = this.at()
    return a[0] === to[0] && a[1] === to[1]
  }

  /** 建角（蜂巢，照建議）→ 出門 → 繞過把角色調強。sink 是沉溺要調到多少。 */
  async build(sink: number): Promise<void> {
    const g = this.g
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, { ...draftFor(g, 'hive'), name: '緋' }) })
    applyContentOff(g.state)
    await this.P.leaveHome(false)
    await this.settle()
    const pc = g.state.pc!
    const a = g.state.actors[pc]!
    this.bypass('test.strong_money', '帳戶 +60000、現金 +20000。', [{ op: 'cred', delta: 60000 }, { op: 'cash', delta: 20000 }])
    this.bypass('test.strong_attrs', `屬性調成 ${Object.entries(ATTRS).map(([k, v]) => `${k} ${v}`).join('、')}。`,
      Object.entries(ATTRS).filter(([k, v]) => a.attrs[k as keyof typeof a.attrs] !== v).map(([k, v]) => ({ op: 'npcs.life.attr', npc: pc, attr: k, delta: v - a.attrs[k as keyof typeof a.attrs] })))
    this.bypass('test.strong_skills', `基本功 ${SKILLS.join('、')} 都調到 6（上限）。`, SKILLS.filter((s) => (a.skills[s] ?? 0) < 6).map((s) => ({ op: 'actor.skill', id: pc, skill: s, delta: 6 - (a.skills[s] ?? 0) })))
    // 甲板與橋：腦部那一件換成 V 級甲板、橋換成 IV 級（原廠零件；不經手術）
    const BP = FORMAL.content.blueprint as unknown as Array<{ id: string; stock: Record<string, unknown>; sink_cost?: number }>
    const bp = (id: string) => BP.find((b) => b.id === id)!
    const raw = (g.state.actors[pc]!.ext.cyber ?? {}) as { pieces?: Array<Record<string, unknown>> }
    const pieces = (raw.pieces ?? []).map((p) => {
      if (p.slot === 'brain') return { ...p, uid: 'cd_strong', bp: DECK_BP, kind_of: 'blueprint', parts: structuredClone(bp(DECK_BP).stock), state: 'new', sink: bp(DECK_BP).sink_cost ?? 6 }
      if (p.slot === 'bridge') return { ...p, uid: 'cb_strong', bp: BRIDGE_BP, kind_of: 'blueprint', parts: structuredClone(bp(BRIDGE_BP).stock), state: 'new', sink: bp(BRIDGE_BP).sink_cost ?? 6 }
      return p
    })
    this.bypass('test.strong_cyber', `腦部的甲板換成「不留痕」（${DECK_BP}，V 級）、橋換成「織女 標準-400」（IV 級），都是原廠零件、不經手術。`, [{ op: 'actor.ext', id: pc, key: 'cyber', value: { ...raw, pieces } }])
    // 構裝與物品
    const items = [...SLOTTED, ...SPARE].reduce<Record<string, number>>((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {})
    this.bypass('test.strong_items', `構裝 ${Object.entries(items).map(([k, v]) => `${k}×${v}`).join('、')}；物品 ${ITEMS.map(([k, v]) => `${k}×${v}`).join('、')}。`,
      [...Object.entries(items), ...ITEMS].map(([id, qty]) => ({ op: 'item', id, qty })))
    // 卸下原本的構裝、裝上新的（deck 的正常動作）
    for (const id of [...((g.state.actors[pc]!.ext.deck as { slots?: string[] })?.slots ?? [])]) g.commit(removeDraft(g.k, g.state, pc, id))
    for (const id of SLOTTED) { try { g.commit(installDraft(g.k, g.state, pc, id)) } catch (e) { L(`裝 ${id} 失敗：${(e as Error).message}`) } }
    // 生命、感載、沉溺
    const now = g.state.actors[pc]!
    const hpMax = this.stat('max_hp')
    const ch: unknown[] = []
    if (Number.isFinite(hpMax) && now.hp < hpMax) ch.push({ op: 'actor.track', id: pc, track: 'hp', delta: hpMax - now.hp })
    if (now.load) ch.push({ op: 'actor.track', id: pc, track: 'load', delta: -now.load })
    ch.push({ op: 'actor.track', id: pc, track: 'sink', delta: sink - now.sink })
    this.bypass('test.strong_tracks', `生命補滿、感載歸零、沉溺設成 ${sink}。`, ch)
    this.describe('調強之後')
  }

  describe(label: string): string {
    const g = this.g
    const pc = g.state.pc!
    const a = g.state.actors[pc]!
    const deck = a.ext.deck as { slots?: string[]; scripts?: unknown[] }
    const s = [`〔${label}〕${a.name}：屬性 ${JSON.stringify(a.attrs)}；基本功 ${JSON.stringify(a.skills)}；hp ${a.hp}/${this.stat('max_hp')}、感載 ${a.load}、沉溺 ${a.sink}`,
      `  甲板 ${this.stat('deck_grade')} 級、槽 ${this.stat('deck_slots')}、防火牆 ${this.stat('deck_firewall')}、RAM ${this.stat('ram_max')}；裝著 ${JSON.stringify(deck?.slots ?? [])}`,
      `  錢：帳戶 ${g.state.money.cred}、現金 ${g.state.money.cash}；隊伍 ${JSON.stringify(g.state.party)}；在 ${String(g.state.location.block)}／${String(g.state.location.facility ?? '街上')}；第 ${g.state.time.day} 天 ${g.state.time.hour}:${g.state.time.minute}`].join('\n')
    L(s)
    return s
  }

  /** 走到最近的潛艙店、進店、用自己的甲板潛入、去鯨落、走到老攤 F2、買水道圖。 */
  async toWhalefall(): Promise<void> {
    const g = this.g
    const pods = (FORMAL.content.block as unknown as Array<{ id: string; facilities?: Record<string, { type?: string }> }>).flatMap((b) => Object.entries(b.facilities ?? {}).filter(([, f]) => f.type === 'pod_shop').map(([m]) => ({ block: b.id, marker: m })))
    let target: { block: string; marker: string } | undefined
    for (const p of pods) {
      try { await this.P.goBlock(p.block); await this.settle() } catch (e) { L(`去 ${p.block} 失敗：${(e as Error).message}`) }
      if (String(g.state.location.block) === p.block) { target = p; break }
    }
    if (!target) throw new Error('走不到潛艙店')
    L(`潛艙店：${target.block} ${target.marker}`)
    try { walkTo(g, target.marker) } catch (e) { L(`走到店門失敗（${(e as Error).message}）`) }
    await this.settle()
    await this.narrate(() => enterFacility(g.k, g.state, target!.marker), '進潛艙店')
    await this.narrate(() => diveEnter(g.k, g.state), '潛入')
    await this.narrate(() => diveGo(g.k, g.state, 'ns_reef_whalefall'), '去鯨落')
    const cells = (this.here()?.sheet.def.cells ?? []) as unknown as Array<{ id: string; at: Cell }>
    const stall = cells.find((c) => c.id === 'F2')
    if (!stall || !(await this.walkCell(stall.at, '老攤 F2'))) throw new Error('走不到鯨落的老攤 F2')
    await this.narrate(() => reefBuy(g.k, g.state), '買水道圖')
    L(`水道圖：${JSON.stringify(reefView(g.k, g.state).chart)}；開始過礁：${JSON.stringify(reefView(g.k, g.state).start)}`)
  }

  /** 過礁（一段一段擲、事件選「打一場」優先，真的打）。 */
  async crossReef(): Promise<void> {
    const g = this.g
    const why = reefView(g.k, g.state).start.block
    if (why) throw new Error(`開始過礁被擋：${why}`)
    g.launch('reef', {}, { by: 'ui' })
    await this.settle()
    for (let i = 0; i < 20 && readWreck(g.state).passage; i++) {
      const v = reefView(g.k, g.state).passage!
      if (v.event) {
        const opt = v.event.options.find((o) => o.choice === 'fight' && !o.block) ?? v.event.options.find((o) => !o.block)
        L(`水道上的事「${v.event.name}」：選 ${opt?.choice}（選項 ${v.event.options.map((o) => o.choice).join('、')}）`)
        if (!opt) throw new Error('水道上的事每個處理都被擋')
        await this.narrate(() => reefChoose(g.k, g.state, { choice: opt.choice }), `水道的事 ${opt.choice}`)
      } else {
        const roller = v.rollers[0]!
        const best = [...roller.options].sort((a, b) => b.chance - a.chance)[0]!
        L(`過礁第 ${v.leg + 1}／${v.legs} 段（DC ${v.dc}、${v.grade} 級）：擲 ${best.label}（成功率 ${Math.round(best.chance * 100)}%）`)
        await this.narrate(() => reefLeg(g.k, g.state, { actor: roller.id, attr: best.attr }), `過礁第 ${v.leg + 1} 段`)
      }
    }
  }

  /** 沉船帶：一層一層真的打，最後走到接縫過牆。 */
  async crossWreck(): Promise<void> {
    const g = this.g
    for (let i = 0; i < 12 && readRun(g.state); i++) {
      const here = this.here()!
      const sheets = here.map.sheets
      const idx = Math.max(0, sheets.findIndex((x) => x.id === here.at.sheet))
      const last = idx >= sheets.length - 1
      L(`沉船帶第 ${idx + 1}／${sheets.length} 層（追蹤度 ${JSON.stringify(wreckView(g.k, g.state)?.trace ?? null)}）`)
      if (last) {
        const seam = (here.sheet.def.cells ?? []).find((m) => m.mark === 'p')
        if (!seam) throw new Error('最後一層沒有接縫')
        await this.walkSafe(seam.at as Cell, '接縫')
        break
      }
      try { await clearNetLayer(g, false) } catch (e) { L(`  這一層：${(e as Error).message}`) }
      await this.settle()
    }
    await this.narrate(() => useWreck(g.k, g.state, 'wreck.seam'), '穿過接縫')
  }

  /** 走到一格；路上被戰鬥、事件打斷就處理完再走。 */
  async walkSafe(to: Cell, what: string): Promise<void> {
    for (let i = 0; i < 12; i++) {
      const a = this.at()
      if (a[0] === to[0] && a[1] === to[1]) return
      const r = this.g.gridMove(to)
      if (r.status !== 'applied') throw new Error(`走不到${what}${to}：${r.reason}`)
      await this.settle()
    }
  }

  /** 渡口入口潛入深海。 */
  async ferryToDeep(): Promise<void> {
    const g = this.g
    const e = (this.here()?.sheet.def.cells ?? []).find((c) => c.mark === 'E')
    if (!e) throw new Error('渡口的地圖沒有入口 E')
    await this.walkSafe(e.at as Cell, '渡口入口')
    await this.narrate(() => colonyFeature.useHere(g.k, g.state, 'colony.dive'), '潛入深海')
  }

  /** 深海一個海域：第一層打完下去；最後一層打完（含首領）走到閘門。pass=true 就「通過」到三選一。 */
  async crossSea(pass: boolean): Promise<boolean> {
    const g = this.g
    const run = readDeep(g.state).run
    L(`海域 ${run?.sea}（深度 ${run?.depth}、海況 ${run?.state}）`)
    for (let i = 0; i < 12 && readRun(g.state); i++) {
      const here = this.here()!
      const sheets = here.map.sheets
      const idx = Math.max(0, sheets.findIndex((x) => x.id === here.at.sheet))
      const last = idx >= sheets.length - 1
      if (!last) {
        try { await clearNetLayer(g, false) } catch (e) { L(`  第 ${idx + 1} 層：${(e as Error).message}`) }
        await this.settle()
        continue
      }
      // 最後一層：遭遇（含守閘門的首領）打完，走到閘門
      const gate = (here.sheet.def.cells ?? []).find((c) => c.mark === 'g')!.at as Cell
      for (let t = 0; t < 10; t++) {
        try {
          const out = await winNetFoe(g)
          if (out === 'none') break
          if (out !== 'win') { L(`  最後一層的戰鬥 ${out}`); break }
        } catch (e) { L(`  最後一層：${(e as Error).message}`); await this.settle() }
        if (!readRun(g.state)) break
      }
      await this.settle()
      if (!readRun(g.state)) break
      await this.walkSafe(gate, '閘門')
      if (!pass) return false
      await this.narrate(() => useNode(g.k, g.state, 'pass'), '通過閘門')
      break
    }
    return readDeep(g.state).run?.pending === 'current'
  }
}

function writeSave(name: string, text: string): string {
  if (leaks(text)) throw new Error(`${name} 裡有金鑰字樣，不寫`)
  mkdirSync(OUT, { recursive: true })
  const f = `${OUT}${name}`
  writeFileSync(f, text)
  return f
}

describe.skipIf(!HAS_KEY)('0s 練好的角色存檔', () => {
  it.skipIf(PHASE === 'browser')('引擎：做兩份存檔並實際走一遍', async () => {
    mkdirSync(OUT, { recursive: true })
    writeFileSync(LOG, `# make-strong-save ${new Date().toISOString()}（種子 ${SEED}）\n`)
    // ---- A ----
    L('\n== A：強角色・正常沉溺 ==')
    const A = new Maker()
    await A.build(A_SINK)
    await A.toWhalefall()
    A.describe('A 存檔時')
    const aText = bundle(A.g, '強角色・正常沉溺（鯨落老攤）')
    writeSave('strong-normal.json', aText)
    // 驗證 A：過礁 → 沉船帶 → 渡口 → 深海 → 去群落
    L('\n-- 驗證 A：一路走到四軸群落 --')
    await A.crossReef()
    L(`過礁之後：沉船帶 ${readRun(A.g.state) ? '進了' : '沒進'}；passage ${JSON.stringify(readWreck(A.g.state).passage ?? null)}`)
    await A.crossWreck()
    L(`過牆之後：渡口 ${JSON.stringify(readVisit(A.g.state) ?? null)}`)
    await A.ferryToDeep()
    let colonyReached = ''
    for (let s = 0; s < 4 && readDeep(A.g.state).run; s++) {
      const ok = await A.crossSea(true)
      const opts = optionsOf(A.g.k, A.g.state)
      L(`沉溺 ${A.g.state.actors[A.g.state.pc!]!.sink}；三選一：${opts.map((o) => `${o.id}${o.block ? `（擋：${o.block}）` : ''}`).join('、') || '（沒有）'}`)
      if (!ok) break
      const col = opts.find((o) => o.id === 'colony' && !o.block)
      if (col) {
        await A.narrate(() => useDeep(A.g.k, A.g.state, 'deep.colony'), '去群落')
        colonyReached = String(readVisit(A.g.state)?.site ?? '?')
        L(`到了群落：${colonyReached}；visit ${JSON.stringify(readVisit(A.g.state))}`)
        break
      }
      await A.narrate(() => useDeep(A.g.k, A.g.state, 'deep.current'), '跟著海流往下')
    }
    A.describe('A 驗證結束')
    L(`A 讀回重選：\n${A.rerolls.map((b) => `  - ${b}`).join('\n') || '  （沒有）'}`)
    L(`A 的戰鬥：\n${A.battles.map((b) => `  - ${b}`).join('\n')}`)

    // ---- B ----
    L('\n== B：強角色・沉溺 100 ==')
    const B = new Maker()
    await B.build(100)
    await B.toWhalefall()
    await B.crossReef()
    await B.crossWreck()
    await B.ferryToDeep()
    const reached = await B.crossSea(false)
    L(`B 停在閘門上：${JSON.stringify(B.at())}、第 ${B.here()?.at.sheet}；pending ${readDeep(B.g.state).run?.pending ?? '-'}；reached ${reached}`)
    B.describe('B 存檔時')
    const bText = bundle(B.g, '強角色・沉溺100（深海閘門前）')
    writeSave('strong-sink100.json', bText)
    // 驗證 B：通過閘門 → 三選一有「往更深處」→ 進無燈海
    const snap = B.g.save('manual', new Date().toISOString(), 'B')
    await B.narrate(() => useNode(B.g.k, B.g.state, 'pass'), '通過閘門')
    const bo = optionsOf(B.g.k, B.g.state)
    L(`B 三選一：${bo.map((o) => `${o.id}「${o.name}」${o.block ? `（擋：${o.block}）` : ''}`).join('、')}`)
    if (bo.some((o) => o.id === 'deeper' && !o.block)) {
      await B.narrate(() => useDeep(B.g.k, B.g.state, 'deep.deeper'), '往更深處')
      L(`往更深處之後：visit ${JSON.stringify(readVisit(B.g.state))}`)
    }
    B.g.load(snap)
    L(`B 讀回重選：\n${B.rerolls.map((b) => `  - ${b}`).join('\n') || '  （沒有）'}`)
    L(`B 的戰鬥：\n${B.battles.map((b) => `  - ${b}`).join('\n')}`)
    L(`\n繞過（A、B 相同，沉溺不同）：\n${A.bypasses.map((b) => `  - ${b}`).join('\n')}`)
    expect(colonyReached).not.toBe('')
    expect(bo.some((o) => o.id === 'deeper')).toBe(true)
  }, 60 * 60 * 1000)

  it.skipIf(PHASE === 'engine')('瀏覽器：讀兩份存檔、看畫面、試走一小段', async () => {
    mkdirSync(SHOTS, { recursive: true })
    let vite: ChildProcess | null = null
    let browser: Browser = null
    const BL = (s: string) => L(`[瀏覽器] ${s}`)
    const result: Record<string, string[]> = { A: [], B: [] }
    try {
      vite = await startVite(PORT)
      browser = await launchBrowser()
      for (const [name, file] of [['A', 'strong-normal.json'], ['B', 'strong-sink100.json']] as const) {
        const R = (s: string) => { result[name]!.push(s); BL(`${name}：${s}`) }
        let n = 0
        const shot = async (p: Page, what: string) => { n++; const f = `${SHOTS}${name}-${String(n).padStart(2, '0')}-${what}.png`; if (await safeShot(p, f)) R(`[圖] ${f}`) }
        const text = readFileSync(`${OUT}${file}`, 'utf8')
        const p: Page = await newPlayerPage(browser, { ai: { ai: 0 } })
        await p.goto(`${BASE}/`)
        await p.waitForTimeout(1500)
        if (name === 'A') {
          // A：寫進快速存檔格，從標題的「讀檔」對話框讀
          await p.evaluate((raw: string) => {
            const entry = { slot: 0, label: JSON.parse(raw).meta.label, data: raw, savedAt: new Date().toISOString() }
            localStorage.setItem('cpp-engine-quicksave-v1', JSON.stringify(entry))
          }, text)
          await p.reload()
          await p.waitForTimeout(2000)
          await p.getByRole('button', { name: /^讀檔/ }).first().click()
          await p.waitForTimeout(800)
          await p.locator('[data-quick-load]').first().click()
        } else {
          // B：標題的「匯入存檔」選檔案
          await p.getByRole('button', { name: /^匯入存檔/ }).first().click()
          await p.waitForTimeout(800)
          await p.locator('input[type=file]').first().setInputFiles(`${OUT}${file}`)
        }
        await p.waitForTimeout(3000)
        const body = async () => (await p.locator('body').innerText()) as string
        R(`讀檔之後：網址 ${p.url()}；標題列 ${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120)}；toast ${(await takeToasts(p)).map((t) => t.t).join('｜') || '無'}`)
        await shot(p, '讀檔之後')
        const errs0 = [...p.__errors]
        R(`讀檔之後的錯誤：${errs0.join(' ｜ ') || '無'}`)

        const clickOpt = async (): Promise<boolean> => {
          const opts = p.locator('[data-opt]:not([aria-disabled="true"]):not([data-opt="wreck.back"]):not([data-opt="pass"])').filter({ visible: true })
          const c = await opts.count()
          if (!c) return false
          const pref = p.locator('[data-opt=o2]:not([aria-disabled="true"])').filter({ visible: true })
          const t = (await pref.count()) ? pref.first() : opts.first()
          R(`選項「${((await t.innerText()) as string).replace(/\s+/g, ' ').slice(0, 40)}」`)
          await t.click({ timeout: 4000 }).catch(() => {})
          await p.waitForTimeout(1200)
          return true
        }
        /** 內海戰鬥照玩家點法：每回合點攻擊 → 點敵人 → 結束回合；打到出現結束的按鈕 */
        const fight = async (): Promise<string> => {
          let dumped = false
          for (let r = 0; r < 200; r++) {
            await p.waitForTimeout(500)
            const end = p.locator('[data-settle],[data-back],[data-spoils-leave],[data-defeat-accept],[data-defeat-option],[data-defeat-final]').filter({ visible: true })
            if (await end.count()) { const t = ((await end.first().innerText()) as string).trim(); await shot(p, '戰鬥結束'); R(`戰鬥結束畫面：${(await p.locator('.bt-log').first().innerText().catch(() => '')).split('\n').slice(0, 3).join('／').slice(0, 200)}；按「${t}」`); await end.first().click().catch(() => {}); await p.waitForTimeout(1500); return t }
            if (!/combat|battle/.test(p.url())) return 'gone'
            if (!dumped) { dumped = true; await shot(p, '戰鬥畫面'); R(`戰鬥畫面的按鈕：${(await p.evaluate(() => Array.from(document.querySelectorAll('[data-a],[data-action]')).map((e) => `${(e as HTMLElement).dataset.a ?? (e as HTMLElement).dataset.action}`).join(',')))}`) }
            const endTurn = p.locator('[data-action=end_turn]:not([disabled]):not([aria-disabled="true"])').filter({ visible: true })
            if (!(await endTurn.count())) { await p.waitForTimeout(800); continue }
            const atk = p.locator('[data-a]:not([aria-disabled="true"]):not(.dis):not([disabled])').filter({ hasNotText: /拔線|投降|換|補|待命/ })
            let attacked = false
            for (let k = 0; k < (await atk.count()) && !attacked; k++) {
              const a = atk.nth(k)
              const id = await a.getAttribute('data-a')
              if (!/attack|melee|shoot|net_attack|net_melee/.test(id ?? '')) continue
              await a.click({ timeout: 3000 }).catch(() => {})
              await p.waitForTimeout(400)
              const foe = p.locator('[data-unit^="f"]').filter({ visible: true })
              if (await foe.count()) { await foe.first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500) }
              const pick = p.locator('[data-pick-option]:not(.pri)').filter({ visible: true })
              if (await pick.count()) { await pick.first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(400) }
              attacked = true
            }
            await endTurn.first().click({ timeout: 4000 }).catch(() => {})
            await p.waitForTimeout(900)
          }
          return 'max'
        }

        try {
        if (name === 'A') {
          // 過礁：開暗礁 → 開始過礁 → 每一段擲成功率最高的 → 水道上的事選第一個
          await p.locator('[data-reef-entry]').first().click()
          await p.waitForTimeout(800)
          await shot(p, '暗礁視窗')
          await p.locator('[data-start]').first().click()
          await p.waitForTimeout(1500)
          for (let i = 0; i < 12; i++) {
            const roll = p.locator('[data-roll]').filter({ visible: true })
            const ch = p.locator('[data-choice]').filter({ visible: true })
            if (await ch.count()) { const f = p.locator('[data-choice=fight]').filter({ visible: true }); const t = (await f.count()) ? f.first() : ch.first(); R(`水道上的事：選「${(await t.innerText()).trim()}」`); await t.click(); await p.waitForTimeout(1500); if (/combat|battle/.test(p.url())) R(`水道的戰鬥：${await fight()}`); continue }
            if (!(await roll.count())) break
            const first = roll.first()
            R(`過礁：按「${((await first.innerText()) as string).replace(/\s+/g, ' ')}」`)
            await first.click()
            await p.waitForTimeout(1500)
            await shot(p, `過礁第${i + 1}擲`)
          }
          R(`過礁之後：網址 ${p.url()}；畫面 ${(await body()).match(/子網：\S+|第 \d／\d 層・\S+/g)?.join(' ') ?? '?'}`)
          // 沉船帶第一層：照玩家走法探路，撞上遭遇就打（打一場就停）
          let fought = ''
          for (let i = 0; i < 40 && !fought; i++) {
            if (/combat|battle/.test(p.url())) { fought = await fight(); R(`沉船帶的戰鬥：${fought}`); break }
            if (await clickOpt()) continue
            const fightBtn = p.locator('.here-opts [data-opt]').filter({ hasText: /開戰|戰鬥|動手/ }).filter({ visible: true })
            if (await fightBtn.count()) { R(`按「${(await fightBtn.first().innerText()).trim()}」`); await fightBtn.first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(1500); continue }
            const target = await p.evaluate(() => {
              const cells = Array.from(document.querySelectorAll('.gm .c[data-x]')) as HTMLElement[]
              const tr = (document.querySelector('.gm .tok.t-me') as HTMLElement | null)?.getBoundingClientRect()
              const me = tr ? cells.find((c) => { const r = c.getBoundingClientRect(); const cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2; return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom }) ?? null : null
              const at = (x: number, y: number) => cells.find((c) => c.dataset.x === String(x) && c.dataset.y === String(y))
              const mx = Number(me?.dataset.x ?? -1), my = Number(me?.dataset.y ?? -1)
              const guard = cells.find((c) => !c.classList.contains('f-hidden') && !c.classList.contains('used') && (c.querySelector('.ly-guard') || /遭遇/.test(c.getAttribute('title') ?? '')))
              if (guard) return { x: Number(guard.dataset.x), y: Number(guard.dataset.y), why: 'guard' }
              let best: HTMLElement | null = null; let bd = -1
              for (const c of cells) {
                if (c.classList.contains('f-hidden') || c.classList.contains('k-wall')) continue
                const x = Number(c.dataset.x), y = Number(c.dataset.y)
                const frontier = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a!, y + b!)?.classList.contains('f-hidden'))
                if (!frontier) continue
                const d = Math.abs(x - mx) + Math.abs(y - my)
                if (d > bd) { bd = d; best = c }
              }
              return best ? { x: Number(best.dataset.x), y: Number(best.dataset.y), why: 'frontier' } : null
            })
            if (!target) { R('沒有可以探的格子'); break }
            R(`走向 ${target.x},${target.y}（${target.why}）`)
            await p.locator(`.gm .c[data-x="${target.x}"][data-y="${target.y}"]`).first().click({ timeout: 4000 }).catch((e: Error) => R(`點不到：${e.message.split('\n')[0]}`))
            await p.waitForTimeout(1500)
          }
          await shot(p, '試走之後')
        } else {
          // B：站在閘門上 → 腳下的「通過」→ 三選一要有「往更深處」→ 選它 → 無燈海
          // 讀檔之後落在主畫面（右邊「地點」也列了「通過出口」，但主畫面那一顆沒有接上：按了是「這一項的畫面還沒有接上系統」）；先按「回到子網」
          const mainPass = await p.locator('[data-opt=pass]').filter({ visible: true }).count()
          R(`主畫面腳下有「通過出口」：${mainPass > 0}`)
          const back = p.getByRole('button', { name: /回到子網/ })
          if (await back.count()) { R('按「回到子網」'); await back.first().click(); await p.waitForTimeout(2000); await shot(p, '子網閘門前') }
          const here = await p.evaluate(() => Array.from(document.querySelectorAll('.here-opts [data-opt], [data-opt]')).map((e) => `${(e as HTMLElement).dataset.opt}:${(e as HTMLElement).innerText.replace(/\s+/g, ' ').slice(0, 30)}`))
          R(`腳下的選項：${here.join('｜') || '（沒有）'}`)
          const pass = p.locator('[data-opt]').filter({ hasText: /通過|出口|閘門/ }).filter({ visible: true })
          if (await pass.count()) { R(`按「${(await pass.first().innerText()).replace(/\s+/g, ' ').trim()}」`); await pass.first().click(); await p.waitForTimeout(2500) } else R('找不到「通過」')
          for (let i = 0; i < 4; i++) { if (!(await p.locator('[role=dialog] [data-opt], .overlay [data-opt]').filter({ visible: true }).count())) break; if (!(await clickOpt())) break }
          await shot(p, '三選一')
          const t = await body()
          R(`三選一畫面：網址 ${p.url()}；有「往更深處」：${t.includes('往更深處')}；有「去群落」：${t.includes('去群落')}`)
          const deeper = p.locator('button, [role=button], [data-opt], [data-choice]').filter({ hasText: /往更深處/ }).filter({ visible: true })
          if (await deeper.count()) {
            await deeper.first().click(); await p.waitForTimeout(3000)
            await shot(p, '無燈海')
            const ev = p.locator('[role=dialog] [data-opt], .overlay [data-opt]').filter({ visible: true })
            R(`無燈海入口的事件選項：${(await ev.allInnerTexts()).map((t: string) => t.replace(/\s+/g, ' ').slice(0, 30)).join('｜') || '（沒有）'}；地圖上的門：${(await p.evaluate(() => Array.from(document.querySelectorAll('.gm .c[title]')).map((c) => (c.getAttribute('title') ?? '').split('\n')[0]).filter((t) => /門/.test(t)).join('、'))) || '（沒看到）'}`)
            R(`往更深處之後：網址 ${p.url()}；畫面 ${(await body()).replace(/\s+/g, ' ').slice(0, 200)}`)
          }
        }
        } catch (e) { R(`出錯：${(e as Error).message.split('\n')[0]}`); await shot(p, '出錯') }
        R(`錯誤（全部）：${p.__errors.join(' ｜ ') || '無'}；toast ${(await takeToasts(p)).map((t) => t.t).join('｜') || '無'}`)
        await p.context().close()
      }
    } finally {
      await browser?.close()
      vite?.kill()
    }
    writeFileSync(`${OUT}browser-log.txt`, Object.entries(result).map(([k, v]) => `## ${k}\n${v.join('\n')}`).join('\n\n') + '\n')
    expect(result.A!.some((s) => s.startsWith('讀檔之後：網址') && !s.includes('#/newgame'))).toBe(true)
  }, 30 * 60 * 1000)
})
