// 0s 的「玩家」：照 ui/src/stores/engine.ts 的路徑操作引擎（草稿走 commitNarrated mode 'new'、事件選項同、自由行動 act、場景 sceneBegin/Step/Finish），
// 讓每一步都經過真的 AI。鏈停下（paused）時照玩家會做的：先重試失敗的那一步一次，還是停就「用規則代替」，每一次都記下來。
// 每一步之後檢查：日誌那一則（ui 的 logEntryOf）與報告的正文一致、沒有「沒過格式檢查」、金鑰沒有進狀態。

import type { ActResult, Game } from '../../src'
import type { Report, ReportDraft } from '../../src/core/types'
import { logUsage } from '../../src/core/state/archive'
import { chooseOption, eventView } from '../../src/features/director'
import { defeatOf } from '../../src/features/defeat'
import { acceptDefeat } from '../../src/features/defeat'
import { sceneOptions, sceneRawOf } from '../../src/features/scene'
import type { SceneInput } from '../../src/features/scene'
import type { SceneResult } from '../../src/shell/game'
import { fightOut, walkTo } from '../../src/testkit/scenarios'
import { gridHere } from '../../src/core'
import { unlock, unlockBlock } from '../../src/features/explore'
import { nearbyPeople } from '../../src/features/npcs/nearby'
import { arrive as worldArrive, leaveFacility, worldView } from '../../src/features/world'
import { exitBlock, exitDraft } from '../../src/features/home'
import { acceptIntro, introView, skipIntro } from '../../src/features/quest'
import { logEntryOf } from '../../../ui/src/lib/engineView'
import type { Ledger } from './kit'
import { FORMAL, leaks } from './kit'
import { len, proseOf } from './flow'

export const SOFT = '軟斷點'

export interface Finding {
  step: string
  kind: 'retry' | 'rules' | 'refused' | 'mismatch' | 'unchecked' | 'empty' | 'leak' | 'error' | 'note'
  text: string
}

export class Player {
  findings: Finding[] = []
  notes: string[] = []
  route: string[] = []
  current = ''
  private mark = 0

  constructor(public g: Game, public ledger: Ledger) {}

  find(kind: Finding['kind'], text: string): void {
    this.findings.push({ step: this.current, kind, text })
  }

  note(s: string): void {
    this.notes.push(`［${this.current}］${s}`)
  }

  /** 一步：設帳本的步驟名、跑、錯誤記成軟斷點（不往外丟），之後做一致性檢查。 */
  async step<T>(name: string, fn: () => T | Promise<T>): Promise<T | undefined> {
    this.current = name
    this.ledger.step(name)
    this.mark = this.g.state.reports.length
    const calls0 = this.ledger.rows.length
    let out: T | undefined
    try {
      out = await fn()
      this.route.push(name)
    } catch (e) {
      const where = ((e as Error).stack ?? '').split('\n').slice(1, 3).map((x) => x.trim()).join(' ← ')
      this.notes.push(`${SOFT}「${name}」：${(e as Error).message}【${where}】`)
    }
    try {
      // 0eb 之後 textIdle 與 textsIdle 是同一件事（都等全部寫正文的工作），留一個
      await this.g.textsIdle()
      await this.g.formsIdle()
    } catch (e) {
      this.find('error', `背景寫字等待出錯：${(e as Error).message}`)
    }
    this.check()
    this.note(`這一步 AI 呼叫 ${this.ledger.rows.length - calls0} 次`)
    return out
  }

  /** 這一步新增的報告：日誌一致、沒過格式檢查、正文空的、金鑰。 */
  private check(): void {
    const fresh = this.g.state.reports.slice(this.mark)
    if (fresh.length) this.note(`新報告：${fresh.map((r) => `${r.action ?? r.kind}${proseOf(r) ? `〔正文${len(proseOf(r))}〕` : ''}${r.folded ? `〔收${r.folded.length}〕` : ''}`).join('、')}`)
    for (const r of fresh) {
      const e = logEntryOf(r)
      const prose = proseOf(r)
      if (prose) {
        if (!e.hasText) this.find('mismatch', `${r.id}（${r.action}）有正文但日誌 hasText 不是 true`)
        const joined = e.prose.join('')
        if (joined.replace(/\s/g, '') !== prose.replace(/\s/g, '')) this.find('mismatch', `${r.id}（${r.action}）日誌段落接起來和正文不同（${len(joined)} vs ${len(prose)} 字）`)
      }
      if (r.narration?.unchecked?.length) this.find('unchecked', `${r.id}（${r.action}）沒過格式檢查：${r.narration.unchecked.join('；')}`)
    }
    if (leaks(JSON.stringify(this.g.state))) this.find('leak', '狀態裡出現金鑰')
  }

  /** 鏈停下時照玩家的做法：重試失敗的 AI 步驟一次，還停就用規則代替（最多 6 輪）。 */
  async settle(r: ActResult, label: string): Promise<ActResult> {
    const tries = new Map<string, number>()
    for (let i = 0; i < 8 && r.status === 'paused'; i++) {
      const failed = r.run.steps.find((s) => s.status === 'failed')
      if (!failed) break
      const err = failed.error
      const n = tries.get(failed.id) ?? 0
      tries.set(failed.id, n + 1)
      const why = `${err?.kind ?? '?'}：${(err?.message ?? '').slice(0, 60)}${err?.details?.length ? `／${err.details.join(' ').slice(0, 120)}` : ''}`
      if (n === 0) {
        this.find('retry', `${label}：${failed.id}（${failed.task ?? ''}）失敗（${why}），重試`)
        r = await this.g.retryStep(failed.id)
      } else {
        this.find('rules', `${label}：${failed.id}（${failed.task ?? ''}）重試後仍失敗（${why}），用規則代替`)
        r = await this.g.useRules(failed.id)
      }
    }
    for (const st of r.run.steps) for (const a of st.attempts ?? []) if (a.error && a.error.kind !== 'bad_request') this.find('retry', `${label}：${st.id} 第 ${a.n} 次 ${a.error.kind}：${[a.error.message, ...a.error.details].join(' ').slice(0, 200)}`)
    if (r.status === 'refused') this.find('refused', `${label}：被擋下（${r.reason ?? ''}）`)
    else if (r.status !== 'applied') this.find('error', `${label}：鏈結束在 ${r.status}`)
    return r
  }

  /** 和 store 的 commitDrafts 一樣：每一份草稿走 commitNarrated（mode new）。回傳提交的報告。 */
  /**
   * 0cg：開局主角在自己家裡。人在家就出門（home.exit，經 AI 寫正文）；出門彈出的「開頭的相遇」照 accept 回答
   * （true＝接下來、false＝現在不管）。回傳出門時彈出了哪些線、各自怎麼答。
   */
  async leaveHome(accept = true): Promise<string[]> {
    const out: string[] = []
    if (exitBlock(this.g.k, this.g.state) !== null) return out
    await this.narrate(() => exitDraft(this.g.k, this.g.state), '出門')
    for (let i = 0; i < 12; i++) {
      const iv = introView(this.g.k, this.g.state)
      if (!iv) break
      const ok = accept && !iv.options.find((o) => o.id === 'accept')?.locked
      await this.narrate(() => (ok ? acceptIntro(this.g.k, this.g.state) : skipIntro(this.g.k, this.g.state)), ok ? `接下「${iv.title}」` : `略過「${iv.title}」`)
      out.push(`${iv.quest}:${ok ? '接' : '略'}`)
    }
    await this.clear()
    return out
  }

  async narrate(make: () => ReportDraft | ReportDraft[], label: string, direction?: string): Promise<Report[]> {
    // 待修 L8 修好之前：先等還在寫的正文寫完，免得收副本、接受戰敗時把它們取消掉（白花呼叫）
    if (!process.env.NO_IDLE_WAIT) await this.g.textsIdle()
    const made = make()
    const drafts = Array.isArray(made) ? made : [made]
    const all: Report[] = []
    for (const d of drafts) {
      let r = await this.g.commitNarrated(d, { mode: 'new', label, ...(direction ? { direction } : {}) })
      r = await this.settle(r, `${label}（${d.action ?? ''}）`)
      this.note(`鏈 ${d.action} → ${this.g.chainFor(d)}：${r.run.steps.map((s) => `${s.id}:${s.status}`).join(' ')}`)
      all.push(...r.reports)
      await this.g.textIdle()
      if (r.status !== 'applied') throw new Error(`${label}：${d.action} 沒有套用（${r.status}${r.reason ? `：${r.reason}` : ''}）`)
    }
    return all
  }

  async act(input: { kind: string; text?: string; target?: string; attr?: never; skill?: never }, label = input.text ?? input.kind): Promise<ActResult> {
    const r = await this.settle(await this.g.act(input as never), `行動：${label}`)
    await this.g.textIdle()
    return r
  }

  /** 走格子（不寫正文；store 的 walk 也是直接 gridMove）。走不過去丟錯。 */
  walk(to: [number, number]): Report[] {
    const r = this.g.gridMove(to)
    if (r.status !== 'applied') throw new Error(`走不過去（${r.reason ?? ''}）`)
    return r.reports
  }

  /** 沿街區出口（BFS，照正式包的 block.exits）走到目標街區：走到出口那一格；沒有自動換街區就照 store 的 go() 提交 arrive（經 AI）。 */
  async goBlock(target: string, depth = 0): Promise<void> {
    const here = String(this.g.state.location.block ?? '')
    if (here === target) return
    if (depth > 10) throw new Error(`走到 ${target} 超過 10 段`)
    const blocks = FORMAL.content.block as unknown as Array<{ id: string; exits?: Record<string, { to: string; arrive?: string }> }>
    const seen = new Set([here])
    let queue: Array<{ block: string; path: string[] }> = [{ block: here, path: [] }]
    let found: { block: string; path: string[] } | undefined
    while (queue.length && !found) {
      const next: typeof queue = []
      for (const cur of queue) {
        if (cur.block === target) { found = cur; break }
        for (const [key, e] of Object.entries(blocks.find((b) => b.id === cur.block)?.exits ?? {})) if (!seen.has(e.to)) { seen.add(e.to); next.push({ block: e.to, path: [...cur.path, key] }) }
      }
      queue = next
    }
    if (!found) throw new Error(`從 ${here} 沿出口找不到 ${target}`)
    const key = found.path[0]!
    const view = worldView(this.g.k, this.g.state)
    if (view.room) await this.narrate(() => leaveFacility(this.g.k, this.g.state), '出店')
    const exit = worldView(this.g.k, this.g.state).exits.find((x) => x.marker === key)
    if (!exit?.at) throw new Error(`${here} 的出口 ${key} 沒有位置`)
    this.walk(exit.at)
    await this.clear()
    if (String(this.g.state.location.block ?? '') === here) await this.narrate(() => worldArrive(this.g.k, this.g.state, exit.to, exit.arrive), `前往 ${exit.toName}`)
    await this.clear()
    this.note(`出口 ${key}：${here} → ${String(this.g.state.location.block ?? '?')}`)
    await this.goBlock(target, depth + 1)
  }

  /** 走到一個人旁邊（附近的人的 approach；人會走動，最多追 4 次）。回傳最後的距離（看不到是 -1）。 */
  async approach(who: string): Promise<number> {
    for (let i = 0; i < 4; i++) {
      const all = [...nearbyPeople(this.g.k, this.g.state).near, ...nearbyPeople(this.g.k, this.g.state).folded]
      const p = all.find((x) => x.id === who)
      if (!p) return -1
      if (p.dist <= 1) return p.dist
      if (!p.approach) return p.dist
      this.walk(p.approach.to)
      await this.clear()
    }
    return [...nearbyPeople(this.g.k, this.g.state).near, ...nearbyPeople(this.g.k, this.g.state).folded].find((x) => x.id === who)?.dist ?? -1
  }

  /**
   * 走到一個標記；走不到時照玩家的做法：找看過的「上鎖的門」（door_locked），走到門旁、先撬鎖（pick）、不成就破門（break），
   * 都經 commitNarrated；再走一次。回傳走到了沒有（走不到就記下原因，不丟錯）。
   */
  async walkOrOpen(to: string, what: string): Promise<boolean> {
    for (let attempt = 0; attempt < 4; attempt++) {
      try { walkTo(this.g, to); await this.clear(); return true } catch (e) {
        const msg = (e as Error).message
        if (msg.includes('戰鬥')) return false
        const gv = this.g.gridView()
        const here = gridHere(this.g.k, this.g.state)
        if (!gv || !here) { this.note(`走不到${what}：${msg}`); return false }
        let door: [number, number] | null = null
        for (let y = 0; y < gv.size[1] && !door; y++) for (let x = 0; x < gv.size[0] && !door; x++) if (gv.cells[y]?.[x] !== null && here.sheet.kindAt(x, y) === 'door_locked') door = [x, y]
        if (!door) {
          // 探索：走到看過、走得過去、旁邊還有沒看過的格子的那一格（離現在最遠的），開了視野再找一次
          const passable = (x: number, y: number) => gv.cells[y]?.[x] != null && !['wall', 'door_locked'].includes(here.sheet.kindAt(x, y) as string)
          const unseenNext = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const nx = x + a!, ny = y + b!; return nx >= 0 && ny >= 0 && nx < gv.size[0] && ny < gv.size[1] && gv.cells[ny]?.[nx] == null })
          let best: [number, number] | null = null
          let bestD = -1
          for (let y = 0; y < gv.size[1]; y++) for (let x = 0; x < gv.size[0]; x++) {
            if (!passable(x, y) || !unseenNext(x, y) || (x === gv.at[0] && y === gv.at[1])) continue
            const d = Math.abs(x - gv.at[0]) + Math.abs(y - gv.at[1])
            if (d > bestD) { bestD = d; best = [x, y] }
          }
          if (!best || attempt >= 3) { this.note(`走不到${what}，也沒看到上鎖的門：${msg}`); return false }
          const r = this.g.gridMove(best)
          this.note(`探索：往 ${best} 走（${r.status}${r.reason ? `：${r.reason}` : ''}）`)
          await this.clear()
          if (this.g.battle) return false
          continue
        }
        const [dx, dy] = door
        const side = ([[dx, dy + 1], [dx, dy - 1], [dx - 1, dy], [dx + 1, dy]] as Array<[number, number]>).find(([x, y]) => gv.cells[y]?.[x] && here.sheet.kindAt(x, y) !== 'wall' && here.sheet.kindAt(x, y) !== 'door_locked')
        if (!side) { this.note(`門 ${door} 旁邊沒有站得到的格子`); return false }
        if (gv.at[0] !== side[0] || gv.at[1] !== side[1]) { const r = this.g.gridMove(side); if (r.status !== 'applied') { this.note(`走不到門旁 ${side}：${r.reason}`); return false } await this.clear() }
        for (const how of ['pick', 'break'] as const) {
          if (unlockBlock(this.g.k, this.g.state, door, how)) continue
          await this.narrate(() => unlock(this.g.k, this.g.state, door!, how), how === 'pick' ? '撬鎖' : '破門')
          await this.clear()
          this.note(`門 ${door}：${how === 'pick' ? '撬鎖' : '破門'} → ${here.sheet.kindAt(dx, dy) === 'door_locked' && gridHere(this.g.k, this.g.state)?.sheet.kindAt(dx, dy) === 'door_locked' ? '還鎖著' : '開了'}`)
          if (gridHere(this.g.k, this.g.state)?.sheet.kindAt(dx, dy) !== 'door_locked') break
        }
        if (this.g.battle) return false
      }
    }
    return false
  }

  /** 眼前的事走完：事件選第一個選得了的（經 AI 寫正文）、場景停下、戰鬥打完（結算經 AI）、等著的戰敗接受。回傳做了什麼。 */
  async clear(max = 20): Promise<string[]> {
    const log: string[] = []
    for (let i = 0; i < max; i++) {
      const ev = eventView(this.g.k, this.g.state)
      if (ev) {
        const open = ev.options.filter((x) => !x.locked)
        if (!open.length) throw new Error(`事件 ${ev.event} 沒有選得了的選項`)
        // 選項被拒（例：0s 新發現的 ev_ad_drug_spiked_honey o3 找不到 $a）：記下來、換下一個選得了的選項
        let done = false, why = ''
        for (const o of open) {
          try { await this.narrate(() => chooseOption(this.g.k, this.g.state, o.id), `事件 ${ev.event}`); log.push(`事件 ${ev.event}/${o.id}`); done = true; break } catch (e) {
            why = (e as Error).message
            this.note(`事件 ${ev.event}/${o.id} 被拒：${why}`)
            if (eventView(this.g.k, this.g.state)?.event !== ev.event) { done = true; break }
          }
        }
        if (!done) throw new Error(why)
        continue
      }
      if (sceneRawOf(this.g.state)) {
        const r = await this.g.sceneFinish({ how: 'stop' })
        log.push(`場景停下（${r.status}）`)
        if (r.status !== 'applied') throw new Error(`場景停不下來（${r.status}）`)
        continue
      }
      if (this.g.battle) {
        const r = await fightOut(this.g)
        log.push(`戰鬥 ${r?.outcome}`)
        continue
      }
      if (defeatOf(this.g.state)) {
        await this.narrate(() => acceptDefeat(this.g.k, this.g.state), '接受戰敗')
        log.push('接受戰敗')
        continue
      }
      break
    }
    if (log.length) this.note(`眼前的事：${log.join('、')}`)
    return log
  }

  /** 場景的結果當成鏈的結果處理（停下就重試／用規則）。 */
  async sceneSettle(r: SceneResult, label: string): Promise<SceneResult> {
    if (r.status === 'paused' && r.run) {
      const a = await this.settle({ status: r.status, run: r.run, reports: r.reports } as ActResult, label)
      return { ...r, status: a.status, reports: a.reports }
    }
    if (r.status !== 'applied') this.find(r.status === 'refused' ? 'refused' : 'error', `${label}：${r.status}${r.reason ? `（${r.reason}）` : ''}`)
    return r
  }

  /**
   * 玩一場成人場景：主角的回合照順序試——說話（帶台詞，0ae 的 said）→ 基本接觸（0p）→ 主導／迎合／挑逗 → 交出回合；
   * 對方的回合直接 sceneStep()（full 時跑 scene_turn）。主角做滿 pcActs 個行動之後停下（sceneFinish，收尾段跑 reward、sex_record、sink、tendency、relate）。
   */
  async playScene(lines: string[], pcActs = 5): Promise<{ log: string[]; end: SceneResult | null }> {
    const log: string[] = []
    let acts = 0
    let end: SceneResult | null = null
    const talks = [...lines]
    for (let i = 0; i < 40 && sceneRawOf(this.g.state); i++) {
      const raw = sceneRawOf(this.g.state)!
      const o = sceneOptions(this.g.k, this.g.state)
      if (!o) break
      if (o.turn === 'pc') {
        if (acts >= pcActs) {
          end = await this.sceneSettle(await this.g.sceneFinish({ how: 'stop' }), '場景停下')
          log.push(`停下（${end.status}）`)
          break
        }
        const ok = (id: string) => o.actions.find((a) => a.id === id && a.blocks.length === 0)
        let input: SceneInput | null = null
        let what = ''
        if (talks.length && ok('talk')) { const text = talks.shift()!; input = { kind: 'talk', text }; what = `說「${text}」` }
        if (!input) {
          const b = o.basics.find((x) => x.blocks.length === 0)
          if (b) {
            const pair = b.pairs.find((x) => x.blocks.length === 0)
            input = { ...(b.input as SceneInput), ...(pair ? { pick: { my_part: pair.my_part, their_part: pair.their_part } } : {}) } as SceneInput
            what = `基本接觸 ${b.name}`
          }
        }
        if (!input) for (const id of ['dominate', 'yield', 'tease'] as const) if (ok(id)) { input = { kind: id }; what = id; break }
        if (!input) { input = { kind: 'end_turn' }; what = '交出回合' }
        const r = await this.sceneSettle(await this.g.sceneStep(input), `場景：${what}`)
        if (r.status !== 'applied') { log.push(`${what} → ${r.status}${r.reason ? `（${r.reason}）` : ''}`); if (input.kind !== 'end_turn') { const e = await this.g.sceneStep({ kind: 'end_turn' }); log.push(`改交出回合 → ${e.status}`) } }
        else log.push(`主角 ${what}`)
        if (input.kind !== 'end_turn') acts++
        if (r.ended) { end = r; break }
      } else {
        const r = await this.sceneSettle(await this.g.sceneStep(), '場景：對方')
        log.push(`對方（第 ${raw.round ?? '?'} 回合）→ ${r.status}`)
        if (r.ended) { end = r; break }
        if (r.status !== 'applied') break
      }
    }
    await this.g.textIdle()
    return { log, end }
  }

  /** 帳本的 token 與日誌記的（logUsage）比一比。 */
  usageCompare(): { ledger: number; log: number } {
    const t = this.ledger.totals()
    const u = logUsage(this.g.state).total
    return { ledger: t.input + t.output + t.cacheRead + t.cacheWrite, log: u.input + u.output + u.cacheRead + u.cacheWrite }
  }
}

/**
 * 打到分出結果（給巡覽用）：現實的戰鬥照 testkit 的 fightOut；內海的戰鬥自己打，主角連 6 個回合沒有能用的攻擊就照玩家的做法
 * 拔線（net_jack_out），拔不了就投降（net_surrender），免得兩邊都打不到對方、一直僵著（每一回合都會叫 AI 寫一段）。
 * 回傳結果與「僵住了」的說明（沒有就是 null）。
 */
export async function fightOutSafe(game: Game): Promise<{ outcome: string; stuck: string | null; swaps?: number } | null> {
  if (!game.battle) return null
  if (game.battle.mode !== 'net') { const r = await fightOut(game); return r ? { outcome: r.outcome, stuck: null } : null }
  let idle = 0
  let swaps = 0
  let stuck: string | null = null
  for (let steps = 0; steps < 400 && game.battle && !game.battle.result; steps++) {
    const o = game.battleOptions()
    if (!o || o.waiting === 'over') break
    if (o.waiting === 'ai') { const r = game.battleNext(); if (r.status !== 'applied') break; continue }
    const ok = (id: string) => o.actions.find((a) => a.id === id && a.ok)
    const strike = ok('net_attack') ?? ok('net_melee')
    const t = strike?.targets.find((x) => x.blocks.length === 0 && 'unit' in x.target)
    let input: { action: string; target?: { unit: string } } = { action: 'end_turn' }
    if (strike && t) { input = { action: strike.id, target: t.target as { unit: string } }; idle = 0 }
    // 0e0：手上的武器破損而另一把可以換：先換武器，真的沒有武器可用才算僵住
    else if (!strike && ok('net_swap') && o.actions.some((a) => a.id === 'net_attack' && !a.ok && a.blocks.some((x) => /破損/.test(x)))) { input = { action: 'net_swap' }; swaps++ }
    else {
      idle++
      if (idle >= 6) {
        stuck = `內海戰鬥僵住：主角連 ${idle} 個回合沒有能用的攻擊（第 ${game.battle.round} 回合）`
        input = { action: ok('net_jack_out') ? 'net_jack_out' : ok('net_surrender') ? 'net_surrender' : 'end_turn' }
      }
    }
    const r = game.battleAct(input as never)
    if (r.status !== 'applied' && input.action !== 'end_turn') game.battleAct({ action: 'end_turn' } as never)
  }
  const outcome = game.battle?.result?.outcome ?? 'unfinished'
  if (game.battle?.result) await game.finishBattle()
  return { outcome, stuck, swaps }
}
