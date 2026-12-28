// 招與反應的效果（OP_EFFECTS）解譯，和反應的觸發（OP_TRIGGERS）。效果只改戰役的狀態（不進 k.effects）：
//   聲量、風向、抽牌、設防、多佔幾格、防守與牌面的加減、編輯點、對手的公關點、直接佔格、免相鄰、讓對手的一步無效、風向反過來、搶回格子、擲骰、旗標、戰役外的效果。
// 不改狀態以外的任何東西；亂數都從這份報告的 run.rng 取（同一個種子、同樣的操作，整場逐份報告相同）。
// 反應：玩家在結束回合時決定要不要預留編輯點（有 cost 的）；沒有 cost 的自動發動。對手的回合裡每一步先問反應，再做那一步。

import type { ContentEntry } from '../../core'
import { checkParts, isRecord, makeCheck } from '../../core'
import { cellScore, cellsOwnedBy } from './board'
import type { OpEffect, OpReact, OpTrigger } from './hooks'
import { limitsOf } from './hooks'
import { effectsText, reactNeed } from './describe'
import type { Cell, Seat } from './model'
import { CELL_NAME, FREE_ADJ_TURN, MARK_WAR, foeLeft, foeRound, isCell, linkName } from './model'
import type { Run } from './run'
import { voiceText, windText } from './run'
import { livePassives, markOn, modVars, modsOf } from './mods'
import { whenHolds } from './when'

export interface FxInput {
  /** 設防選的一格 */
  cell?: string
  /** 設防選的幾格（效果 guard 的 cells 是數字時） */
  cells?: string[]
  /** 抽牌再棄時，自己選要棄哪幾張（手牌的第幾張，從 0 起）；沒選就棄花費最低的 */
  discard?: number[]
  /** 效果 link_voice（pick）選的連動（副本前面階段拿到的，war.links 裡的一個） */
  link?: string
}

export interface FxCtx {
  /** 給紀錄用的名字（招或被動） */
  src: string
  /** 誰付的點、誰擲的骰（沒有就是第一個座位的人） */
  actor?: string
  seat?: Seat
  input?: FxInput
  /** 反應：觸發它的是哪一步 */
  trig?: { on: string; cell?: Cell; amount?: number }
}

export interface FxFlags {
  negated: boolean
  reversed: boolean
  retaken: boolean
}
export const newFlags = (): FxFlags => ({ negated: false, reversed: false, retaken: false })

const sign = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`
const names = (cells: Cell[]): string => cells.map((c) => `「${CELL_NAME[c]}」`).join('、')

/** 一件事（招或反應）用到的座位：指定的人、沒有就第一個。 */
export const seatOf = (run: Run, actor?: string): Seat => run.w.desk.find((s) => s.actor === actor) ?? run.w.desk[0]!

/** 字串剛好是 '$actor' 的換成那個人（人氣這種照人的量表用）。回傳新的，不改傳進來的。 */
export function forActor<T>(v: T, actor: string | undefined): T {
  if (actor === undefined) return v
  if (v === '$actor') return actor as unknown as T
  if (Array.isArray(v)) return v.map((x) => forActor(x, actor)) as unknown as T
  if (isRecord(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, forActor(x, actor)])) as T
  return v
}

/** 一筆效果帶的 need（k.conditions 的格式）現在成不成立：看用招的那個人，沒寫就成立。 */
function needHolds(run: Run, e: OpEffect, actor: string | undefined): boolean {
  if (e.need === undefined) return true
  const who = actor ?? seatOf(run).actor
  return run.k.conditions.test(forActor(e.need, who) as never, { state: run.state, actor: who, stats: run.k.stats, timeRules: run.k.timeRules })
}

/**
 * 記一筆戰役外的效果（結算時才一起套）：'$actor' 換成用招的人；被動 out_half 管的那一種損失減半（無條件捨去），減到 0 就不記。
 * 回傳記下來的那一筆（沒記是 null）。
 */
export function recordOut(run: Run, effect: Record<string, unknown>, actor: string | undefined): Record<string, unknown> | null {
  const e = forActor({ ...effect }, actor)
  const kind = String(e.kind)
  const halves = modsOf(run.w, 'out_half', run.env).some((m) => ([] as unknown[]).concat(m.what).includes(kind))
  if (halves && typeof e.amount === 'number' && e.amount < 0) {
    e.amount = -Math.floor(-e.amount / 2)
    if (e.amount === 0) {
      run.note('損失減半之後沒有損失了，這一筆沒有記。', { tag: 'opinion.out', data: { kind, halved: true, amount: 0 } })
      return null
    }
    run.note(`這一筆損失減半，改記 ${String(e.amount)}。`, { tag: 'opinion.out', data: { kind, halved: true, amount: e.amount } })
  }
  run.w.out.push(e)
  return e
}

/** 設防的格子：自己的、照效果寫的挑。 */
function guardCells(run: Run, e: OpEffect, input: FxInput | undefined): Cell[] {
  const w = run.w
  const mine = cellsOwnedBy(w, 'you')
  const spec = e.cells
  if (spec === 'all') return mine
  if (spec === 'pick') return typeof input?.cell === 'string' && isCell(input.cell) && mine.includes(input.cell) ? [input.cell] : []
  if (Array.isArray(spec)) return (spec as string[]).filter((c): c is Cell => isCell(c) && mine.includes(c))
  const n = spec as number
  const picked = (input?.cells ?? []).filter((c): c is Cell => isCell(c) && mine.includes(c))
  const rest = mine.filter((c) => !picked.includes(c)).sort((a, b) => cellScore(w, b) - cellScore(w, a))
  return [...picked, ...rest].slice(0, n)
}

/** 直接佔格（效果 take）：不看相鄰、不用這回合的佔領次數。 */
function takeCells(run: Run, e: OpEffect, lines: string[], input?: FxInput): void {
  const w = run.w
  const taken: Cell[] = []
  const zero: Cell[] = []
  // cells 是 'pick'：玩家選的那一格（沒選、選的不是格子就沒有東西可佔）
  const spec: string[] = e.cells === 'pick' ? (typeof input?.cell === 'string' && isCell(input.cell) ? [input.cell] : []) : (e.cells as string[])
  for (const c of spec.filter(isCell)) {
    const owner = w.cells[c].owner
    if (owner === 'you') continue
    if (owner === null || e.if === 'any') {
      w.cells[c] = { owner: 'you' }
      taken.push(c)
    } else if (e.foe_def_zero === true) zero.push(c)
  }
  if (e.foe_def_zero === true) for (const c of spec.filter(isCell)) if (w.cells[c].owner === 'foe' && !zero.includes(c)) zero.push(c)
  for (const c of zero) if (!w.zero_def.includes(c)) w.zero_def.push(c)
  if (taken.length > 0) lines.push(`直接佔下${names(taken)}（不必相鄰、不花聲量）`)
  if (zero.length > 0) lines.push(`${names(zero)}這回合的防守當作 0`)
  if (taken.length === 0 && zero.length === 0) lines.push('沒有格子可以直接佔')
}

/** 擲一次：skill 是 'd20' 就是純擲骰（骰面不低於 dc 算過）；其餘照基本功擲檢定（骰面加屬性、基本功與修正）。回傳過不過與那一拍要記的數字。 */
function rollOf(run: Run, actor: string | undefined, skill: string, dc: number): { pass: boolean; data: Record<string, unknown> } {
  const natural = run.rng.int(1, 20)
  if (skill === 'd20') return { pass: natural >= dc, data: { skill, dc, roll: natural, total: natural } }
  const who = actor && run.state.actors[actor] ? actor : run.state.pc
  if (!who || !run.state.actors[who]) return { pass: natural >= dc, data: { skill, dc, roll: natural, total: natural } }
  const entry = run.k.content.hasKind('skill') ? run.k.content.get<ContentEntry & { attr?: string }>('skill', skill) : undefined
  const attr = (typeof entry?.attr === 'string' ? entry.attr : 'charm') as 'charm'
  const check = makeCheck({ natural, parts: checkParts(run.k.stats, run.state, who, { attr, skill, tags: ['opinion'] }), dc, attr, skill })
  return { pass: check.degree === 'success' || check.degree === 'critical', data: { skill, dc, roll: natural, total: check.total, degree: check.degree } }
}

/**
 * 做一串效果。lines 接上每一筆做了什麼（給玩家看的完整句子的片段，沒有句號）；flags 記 negate、reverse、retake。
 * 效果的格式在登記時就驗過了（opinion.check）：這裡遇到不認得的當作沒有這筆，不丟錯。
 */
export function applyEffects(run: Run, effects: OpEffect[], cx: FxCtx, flags: FxFlags, lines: string[], depth = 0): void {
  const w = run.w
  for (const e of effects) {
    if (!needHolds(run, e, cx.actor)) continue
    switch (e.kind) {
      case 'voice': {
        const n = e.amount as number
        lines.push(`你的${voiceText(n, run.addVoice('you', n))}（現在 ${w.voice.you}）`)
        break
      }
      case 'foe_voice': {
        const n = e.amount as number
        lines.push(`對手的${voiceText(n, run.addVoice('foe', n))}（現在 ${w.voice.foe}）`)
        break
      }
      case 'wind': {
        const { want, got } = run.pushWind(e.amount as number)
        lines.push(`${windText(want, got)}（現在 ${w.wind >= 0 ? '+' : ''}${w.wind}）`)
        break
      }
      case 'draw': {
        const got = run.draw(e.n as number)
        const back = (e.then_discard as number | undefined) ?? 0
        let gone: string[] = []
        if (back > 0) {
          const picked = [...new Set(cx.input?.discard ?? [])].filter((i) => Number.isInteger(i) && i >= 0 && i < w.hand.length).slice(0, back)
          if (picked.length === back) {
            gone = [...picked].sort((a, b) => b - a).map((i) => w.hand.splice(i, 1)[0]!)
            w.discard.push(...gone)
          } else gone = run.discardCheapest(back)
        }
        lines.push(`抽了 ${got.length} 張牌${back > 0 ? `，再棄掉 ${gone.length} 張` : ''}`)
        break
      }
      case 'guard': {
        const cells = guardCells(run, e, cx.input)
        // 一回合擋對手一次動作：它這一回合動過了，就從下一回合算起
        const until = foeRound(w) + ((e.rounds as number | undefined) ?? 1) - 1
        for (const c of cells) w.cells[c] = { ...w.cells[c], guard: Math.max(w.cells[c].guard ?? 0, until) }
        lines.push(!foeLeft(w) ? '對手不會再動了，設防用不到' : cells.length > 0 ? `替${names(cells)}設防${until > w.round ? `（到第 ${until} 回合）` : ''}` : '沒有格子可以設防')
        break
      }
      case 'capture_extra': {
        const n = e.n as number
        w.captures += n
        for (let i = 0; i < n; i++) w.xcap.push({ def: (e.def as number | undefined) ?? 0, any: e.any === true })
        lines.push(`這回合多佔 ${n} 格（照付聲量${e.def !== undefined ? `，防守 ${sign(e.def as number)}` : ''}${e.any === true ? '，不必相鄰' : ''}）`)
        break
      }
      case 'def_mod': {
        w.defmods.push({
          amount: e.amount as number, scope: e.scope as 'next' | 'turn' | 'war', ...(e.vs ? { vs: e.vs as 'empty' | 'foe' } : {}),
          ...(Array.isArray(e.cells) ? { cells: (e.cells as string[]).filter(isCell) } : {}), ...(e.first_each_turn === true ? { first: true } : {}),
        })
        lines.push(`你佔格子的防守 ${sign(e.amount as number)}（${e.scope === 'next' ? '下一次' : e.scope === 'turn' ? '這回合' : '到這場結束'}）`)
        break
      }
      case 'card_mod': {
        w.cardmods.push({
          card: e.card as 'fuel' | 'line', scope: e.scope as 'next' | 'turn' | 'war', ...(e.amount !== undefined ? { amount: e.amount as number } : {}),
          ...(e.mult !== undefined ? { mult: e.mult as number } : {}), ...(e.cap !== undefined ? { cap: e.cap as number } : {}), ...(e.first_each_turn === true ? { first: true } : {}),
        })
        const when = e.scope === 'war' ? (e.first_each_turn === true ? '到這場結束，每回合打出的第一張' : '到這場結束，打出的每一張') : e.scope === 'next' ? '你這回合打出的下一張' : '你這回合打出的'
        lines.push(`${when}${e.card === 'fuel' ? '料' : '說法'}牌${e.mult !== undefined ? `數字 ×${e.mult}` : `數字 ${sign(e.amount as number)}`}`)
        break
      }
      case 'ep': {
        const seat = cx.seat ?? seatOf(run, cx.actor)
        const n = e.amount as number
        seat.ep = Math.max(0, seat.ep + n)
        if (e.scope === 'war') seat.ep_max = Math.max(0, Math.min(12, seat.ep_max + n))
        lines.push(`編輯點 ${sign(n)}${e.scope === 'war' ? '（到這場結束）' : ''}`)
        break
      }
      case 'foe_pr': {
        const n = e.amount as number
        w.foe_state.pr_mod = (w.foe_state.pr_mod ?? 0) + n
        lines.push(`對手下一回合的公關點 ${sign(n)}`)
        break
      }
      case 'take': takeCells(run, e, lines, cx.input); break
      case 'free_adjacency':
        if (e.scope === 'turn') {
          w.marks[FREE_ADJ_TURN] = w.round
          lines.push('這一回合，你的佔領不必和自己的格子相鄰')
        } else {
          w.free_adj = true
          lines.push('到這場結束，你的佔領不必和自己的格子相鄰')
        }
        break
      case 'negate':
        flags.negated = true
        lines.push('那一步無效')
        break
      case 'reverse':
        flags.reversed = true
        lines.push('那一次的風向反過來，往你這邊推')
        break
      case 'retake': {
        const c = cx.trig?.cell
        if (c && w.cells[c].owner === 'foe') {
          w.cells[c] = { owner: 'you' }
          flags.retaken = true
          lines.push(`「${CELL_NAME[c]}」立刻搶回來了`)
        }
        break
      }
      case 'link_voice': {
        // pick：要選一個前面階段拿到的連動（選到的這一場不能再選）；沒有、或都選過了，就走 else（擲骰）
        const free = e.pick === true ? w.links.filter((l) => (w.moves_used[`war:link:${l}`] ?? 0) === 0) : w.links
        if (free.length > 0) {
          const chosen = e.pick === true ? (cx.input?.link !== undefined && free.includes(cx.input.link) ? cx.input.link : free[0]!) : undefined
          if (chosen !== undefined) w.moves_used[`war:link:${chosen}`] = (w.moves_used[`war:link:${chosen}`] ?? 0) + 1
          const got = run.addVoice('you', e.amount as number)
          lines.push(`${chosen !== undefined ? `選了前面拿到的「${linkName(run.k, chosen)}」，` : ''}把前面階段拿到的連動再用一次，${voiceText(e.amount as number, got)}（現在 ${w.voice.you}）`)
        } else {
          const el = e.else as { skill: string; dc: number; pass: number | OpEffect[]; fail: number | OpEffect[] }
          const r = rollOf(run, cx.actor, el.skill, el.dc)
          run.note(`${cx.src}：沒有連動可以用，改擲一次${el.skill === 'd20' ? '' : '檢定'}：骰 ${String(r.data.roll)}，合計 ${String(r.data.total)} 對 ${el.dc}，${r.pass ? '成功' : '失敗'}。`, { tag: 'opinion.roll', data: { ...r.data, pass: r.pass } })
          const side = r.pass ? el.pass : el.fail
          if (typeof side === 'number') {
            const got = run.addVoice('you', side)
            lines.push(`${r.pass ? '成功' : '失敗'}，${voiceText(side, got)}（現在 ${w.voice.you}）`)
          } else {
            lines.push(r.pass ? '成功' : '失敗')
            applyEffects(run, side, cx, flags, lines, depth + 1)
          }
        }
        break
      }
      case 'roll': {
        const r = rollOf(run, cx.actor, e.skill as string, e.dc as number)
        run.note(`${cx.src}：擲${e.skill === 'd20' ? ' d20' : '檢定'}：骰 ${String(r.data.roll)}，合計 ${String(r.data.total)} 對 ${e.dc as number}，${r.pass ? '成功' : '失敗'}。`, { tag: 'opinion.roll', data: { ...r.data, pass: r.pass } })
        lines.push(r.pass ? '擲骰成功' : '擲骰失敗')
        applyEffects(run, (r.pass ? e.pass : e.fail) as OpEffect[], cx, flags, lines, depth + 1)
        break
      }
      case 'mark':
        // 旗標給反應看（對手的回合）：它這一回合動過了，就記在它下一次動的那一回合
        w.marks[e.key as string] = e.scope === 'war' ? MARK_WAR : foeRound(w)
        break
      case 'bust_shield': {
        // first：這一場只給一次（而且保護還沒用掉過）；regain：只補回用掉的次數；沒寫就是照給
        const n = e.n as number
        const spent = w.moves_used['war:bust_spent'] ?? 0
        let add = n
        if (e.mode === 'first') {
          add = (w.moves_used['war:bust_first'] ?? 0) === 0 && spent === 0 ? n : 0
          w.moves_used['war:bust_first'] = 1
        } else if (e.mode === 'regain') {
          add = Math.min(n, spent)
          w.moves_used['war:bust_spent'] = spent - add
        }
        w.bust_shield += add
        lines.push(add > 0 ? `假身分的保護多 ${add} 次（還剩 ${w.bust_shield} 次）` : '這一次沒有多出保護')
        break
      }
      case 'stance': {
        // 換姿態：要是這個人身上有的姿態；每個人每回合換一次（用招的那一邊也擋，這裡記次數）
        const who = cx.actor ?? seatOf(run).actor
        const id = e.id as string
        const p = w.passives.find((x) => x.actor === who && x.stance === id)
        if (!p) {
          lines.push('沒有這個姿態可以換')
          break
        }
        w.stances[who] = id
        w.moves_used[`turn:stance:${who}`] = (w.moves_used[`turn:stance:${who}`] ?? 0) + 1
        lines.push(`換成「${p.name}」姿態`)
        break
      }
      case 'out':
        lines.push(recordOut(run, e.effect as Record<string, unknown>, cx.actor ?? seatOf(run).actor) ? '戰役外還有一筆後果，結算時才算' : '戰役外的後果減半之後沒有了')
        break
      default: break
    }
  }
}

// ---- 反應 ----

export const reactKey = (passiveId: string, i: number): string => `${passiveId}:${i}`
const onList = (r: OpReact): string[] => (Array.isArray(r.on) ? r.on : [r.on])

/** 記次數用的鍵：寫了 group 的反應在同一個被動裡共用（花人情與花編輯點是同一招）；沒寫就是反應自己的鍵。 */
const countKey = (passiveId: string, key: string, r: OpReact): string => (r.group !== undefined ? `${passiveId}#${r.group}` : key)

/** 一個反應這一刻還能不能發動的次數限制。 */
function usable(run: Run, key: string, r: OpReact): boolean {
  return limitsOf(r.limit).every((l) => (run.w.moves_used[`${l.per}:${key}`] ?? 0) < l.n)
}

/** 次數用完的那一個限制（沒有就是 null）。 */
const spentLimit = (run: Run, key: string, r: OpReact): 'turn' | 'war' | null => limitsOf(r.limit).find((l) => (run.w.moves_used[`${l.per}:${key}`] ?? 0) >= l.n)?.per ?? null

/**
 * 觸發點到了：每個寫了這個觸發點的反應照順序問一次（次數沒用完、旗標對得上、條件成立；有 cost 的要玩家預留過）。
 * 發動的反應做它的效果，在紀錄裡留一拍（opinion.react）。回傳 negate、reverse、retake 有沒有人用到。
 */
export function fireReactions(run: Run, on: OpTrigger, cx: { cell?: Cell; amount?: number } = {}): FxFlags {
  const flags = newFlags()
  const w = run.w
  for (const p of livePassives(w)) {
    ;(p.reacts ?? []).forEach((r, i) => {
      if (!onList(r).includes(on)) return
      const key = reactKey(p.id, i)
      const ck = countKey(p.id, key, r)
      if (!usable(run, ck, r)) return
      // 同一個觸發點前面的反應已經讓那一步無效了：後面也要 negate 的不再發動（不白花人情或編輯點）
      if (flags.negated && r.effects.some((x) => x.kind === 'negate')) return
      if (r.if_mark !== undefined && !markOn(w, r.if_mark)) return
      if (r.when !== undefined && !whenHolds(r.when, modVars(w, run.env))) return
      const at = r.cost !== undefined ? w.reserved.findIndex((x) => x.key === key) : -1
      if (r.cost !== undefined && at < 0) return
      // 花錢或人情的反應：發動的那個人（預留的座位、沒有就是被動的主人）要過條件（看戰役開始時的狀態；已知的洞：同一場第二次不看第一次的扣款）
      if (r.need !== undefined) {
        const who = seatOf(run, at >= 0 ? w.reserved[at]!.seat : p.actor).actor
        if (!run.k.conditions.test(r.need as never, { state: run.state, actor: who, stats: run.k.stats, timeRules: run.k.timeRules })) return
      }
      let paid: { seat: string } | null = null
      if (at >= 0) {
        paid = { seat: w.reserved[at]!.seat }
        w.reserved.splice(at, 1)
      }
      w.moves_used[`turn:${ck}`] = (w.moves_used[`turn:${ck}`] ?? 0) + 1
      w.moves_used[`war:${ck}`] = (w.moves_used[`war:${ck}`] ?? 0) + 1
      const seat = seatOf(run, paid?.seat ?? p.actor)
      const lines: string[] = []
      applyEffects(run, r.effects, { src: p.name, actor: seat.actor, seat, trig: { on, ...cx } }, flags, lines)
      for (const o of r.out ?? []) recordOut(run, o, seat.actor)
      run.note(`${p.name}：${lines.join('，')}。`, { tag: 'opinion.react', actor: seat.actor, data: { id: p.id, on, cost: r.cost ?? 0, ...(cx.cell ? { cell: cx.cell } : {}) }, plain: `${p.name}派上用場了。` })
    })
  }
  return flags
}

/** 有 cost 的反應：key、名字、花費、它屬於哪個座位（給畫面列「預留」的選項）。預留管到對手下一次動（單數回合結束時它接連動兩回合，兩回合都管），用掉就沒有。 */
export interface Reservable {
  key: string
  name: string
  cost: number
  on: string[]
  seat: string
  /** 預留得起嗎（這回合沒用完的編輯點夠不夠）與原因 */
  can: boolean
  reason: string | null
  /** 要什麼才發動：預留的編輯點與花錢花人情的條件，一句；什麼都不要是 null（M6 收尾修正批庚 2） */
  need: string | null
  /** 發動了會怎樣，一句（反應的效果與戰役外的後果；從效果自己的欄位組，不寫死數字） */
  out: string
}

export function reservables(run: Run): Reservable[] {
  if (!foeLeft(run.w)) return []
  const w = run.w
  const out: Reservable[] = []
  for (const p of livePassives(w)) {
    ;(p.reacts ?? []).forEach((r, i) => {
      if (r.cost === undefined) return
      const key = reactKey(p.id, i)
      const seat = w.desk.find((s) => s.actor === p.actor && s.ep >= r.cost!) ?? w.desk.find((s) => s.ep >= r.cost!)
      const have = Math.max(0, ...w.desk.map((s) => s.ep))
      const ck = countKey(p.id, key, r)
      // 對手這一回合動過了：預留的是它下一回合，這一回合的次數到時候已經歸零，只看整場的
      const spent = spentLimit(run, ck, r)
      const reason = w.reserved.some((x) => x.key === key) ? `「${p.name}」已經預留了。` : spent !== null && !(spent === 'turn' && w.foe_done === true) ? `「${p.name}」這${spent === 'war' ? '一場' : '一回合'}的次數用完了。` : !seat ? `編輯點不夠：「${p.name}」要預留 ${r.cost} 點，你剩下最多 ${have} 點。` : null
      const doing = [effectsText(run.k, run.state, r.effects), ...(r.out ?? []).map((o) => effectsText(run.k, run.state, [{ kind: 'out', effect: o }]))].filter((x) => x !== '').join('，')
      out.push({
        key, name: p.name, cost: r.cost, on: onList(r), seat: (seat ?? w.desk[0]!).actor, can: reason === null, reason,
        need: reactNeed(run.k, run.state, r, seat?.actor ?? p.actor), out: doing || '派上用場',
      })
    })
  }
  return out
}

/** 新的一回合：照 run.startRound 做完之後，turn.start 的反應（自動發動的那種）接著發動。 */
export function beginTurn(run: Run): void {
  run.startRound()
  fireReactions(run, 'turn.start')
}
