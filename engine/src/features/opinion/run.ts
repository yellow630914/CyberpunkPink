// 一份報告裡的工作檯：複製一份戰役、一顆這份報告專用的亂數、累積時間線與變更；回合開始、抽牌、洗牌、城市事件、結束都在這裡。
// 亂數：用核心的 deriveRng（種子、游標、用途導出），用途帶戰役 id、動作、回合；這份報告擲過骰就多一筆 { op: 'rng', advance: 1 }
// （所以同一個種子、同樣的操作，整場逐份報告相同；讀檔再接著打也一樣）。

import type { Change, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { clamp, clone, deriveRng, foldBeats, foldChange, foldKey, meterOf, type Rng } from '../../core'
import { scoreOf, cellsOwnedBy } from './board'
import type { CityEffect, Outcome, OpinionRules, EndBy, War, WarResult } from './model'
import { CELLS, CELL_NAME, WAR_OP, cardCatalog, cityCatalog, firstIn, firstOf, opinionRules, slotNameAt } from './model'
import type { Who } from './model'
import type { Env } from './mods'
import { isYourCounter, modSum } from './mods'
import { EP_MAX, firstEditBonus } from './desk'

declare module '../../core' {
  interface HookMap {
    /** 輿論戰翻城市事件卡之前問（opinion 宣告並問；cityevent 回答：城市的大事進行中，固定翻它的 opinion_card）。沒有人回答或卡查不到就照舊抽。 */
    'opinion.city': [{ state: GameState }, { card: string } | void]
  }
}

export const credOf = (k: Pick<Kernel, 'meters'>, state: GameState): number => (k.meters.has('credibility') ? meterOf(k, state, 'credibility') : 50)

const signed = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`
/** 聲量加減寫成字：寫實際變了多少；本來就在上限（或 0）、一點都沒動的寫明，不寫牌面的數字（長局第二輪 L12 ②） */
export const voiceText = (want: number, got: number): string => (got !== 0 || want === 0 ? `聲量 ${signed(got)}` : want > 0 ? '聲量已經到上限' : '聲量已經是 0')
/** 風向加減寫成字：同一個寫法；推不動了寫「已經推到底」 */
export const windText = (want: number, got: number): string => (got !== 0 || want === 0 ? `風向 ${signed(got)}` : '風向已經推到底')
/** 雙方的聲量一起扣（轉移焦點）：兩邊實際扣的一樣就寫「各」，不一樣分開寫 */
export const bothVoiceText = (want: number, you: number, foe: number): string => (you === want && foe === want ? `雙方的聲量各 ${signed(want)}` : `你的${voiceText(want, you)}、對手的${voiceText(want, foe)}`)
/** 對手把風向往它那邊推 want 格、實際 got 格 */
export const windAwayText = (want: number, got: number): string => (got !== 0 || want === 0 ? `風向往它那邊 ${got}` : '風向已經推到底')
/** 對手的行動弄巧成拙，風向反過來往你這邊推 */
export const windBackText = (want: number, got: number): string => (got !== 0 || want === 0 ? `風向反過來往你這邊 ${got}` : '風向本來就推到你這邊的底了')

export class Run {
  readonly rules: OpinionRules
  readonly w: War
  readonly beats: TimelineBeat[] = []
  readonly changes: Change[] = []
  /** 給 AI 寫正文用的句子：不帶機制的數字（0017 第 12 項） */
  readonly plain: string[] = []
  readonly rng: Rng
  /** 這份報告裡對手最後動的是第幾回合（沒動是 null）：替它那一句說法排文字槽用 */
  foeActed: number | null = null
  /** 現在的公信力（沒有量表是 50）：這份報告裡被拆穿扣了就跟著少，修正的 when 看它 */
  cred: number

  constructor(readonly k: Kernel, readonly state: GameState, war: War | null, purpose: string) {
    this.rules = opinionRules(k)
    if (!war) throw new Error('Run 要一場戰役')
    this.w = clone(war)
    this.rng = deriveRng(state.rng, `opinion/${this.w.id}/${purpose}/${this.w.round}`)
    this.cred = credOf(k, state)
  }

  get env(): Env {
    return { cred: this.cred }
  }

  note(text: string, o: { tag?: string; data?: Record<string, unknown>; plain?: string; actor?: string } = {}): void {
    this.beats.push({ layer: 'meat', text, ...(o.actor ? { actor: o.actor } : {}), ...(o.tag ? { tag: o.tag } : {}), ...(o.data ? { data: o.data } : {}) })
    if (o.plain) this.plain.push(o.plain)
  }

  /**
   * 這一回合（round 預設是現在這一回合）開始時的時段名（0iu-C）：照遊戲時間，這份報告裡前面的回合已經推進的時間（changes 裡的 time）算進去；
   * 時間不走（委託副本、直播，或規則表 round_minutes 是 0）沒有時段名，回 null。
   */
  slotName(round: number = this.w.round): string | null {
    if (this.rules.round_minutes <= 0) return null
    const pending = this.changes.reduce((n, c) => (c.op === 'time' && typeof c.minutes === 'number' ? n + c.minutes : n), 0)
    return slotNameAt(this.k, this.state, pending + (round - this.w.round) * this.rules.round_minutes)
  }

  // ---- 兩個數字 ----

  /** 回傳實際變了多少（0～上限之內；到頂、到 0 的那一截不算）：紀錄寫的是這個數。 */
  addVoice(who: Who, n: number): number {
    const was = this.w.voice[who]
    this.w.voice[who] = clamp(was + n, 0, this.rules.voice_max)
    return this.w.voice[who] - was
  }

  /** 風向：正的偏你。回傳實際推了幾格（推到底的那一截不算）。 */
  addWind(n: number): number {
    const was = this.w.wind
    this.w.wind = clamp(was + n, -this.rules.wind_max, this.rules.wind_max)
    return this.w.wind - was
  }

  /** 你這邊推風向（牌、招、反應）：每回合第一次往你這邊推時，被動 wind_first 多推幾格。回傳要推的格數（want）與實際推的（got）。 */
  pushWind(n: number): { want: number; got: number } {
    let amount = n
    if (n > 0) {
      const first = (this.w.moves_used['turn:wind_first'] ?? 0) === 0
      this.w.moves_used['turn:wind_first'] = (this.w.moves_used['turn:wind_first'] ?? 0) + 1
      if (first) amount += modSum(this.w, 'wind_first', this.env)
    }
    return { want: amount, got: this.addWind(amount) }
  }

  // ---- 牌庫 ----

  shuffle<T>(list: T[]): T[] {
    const a = [...list]
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i)
      ;[a[i], a[j]] = [a[j]!, a[i]!]
    }
    return a
  }

  /**
   * 抽 n 張（預設受手牌上限管；牌庫抽完就把棄牌洗回去）。回傳抽到的牌 id。
   * `{ cap: false }`：不管手牌上限（開場發牌用：OPINION 第 4 節「開場手牌與上限」——開場可以超過上限，上限只管每回合抽牌那一步）。
   */
  draw(n: number, o: { cap?: boolean } = {}): string[] {
    const got: string[] = []
    const capped = o.cap !== false
    for (let i = 0; i < n && (!capped || this.w.hand.length < this.rules.hand_max); i++) {
      if (this.w.deck.length === 0) {
        if (this.w.discard.length === 0) break
        this.w.deck = this.shuffle(this.w.discard)
        this.w.discard = []
        this.note('牌庫抽完了：棄牌洗回去。', { tag: 'opinion.reshuffle', data: { deck: this.w.deck.length }, plain: '牌庫抽完了，棄牌洗了回去。' })
      }
      const id = this.w.deck.pop()!
      this.w.hand.push(id)
      got.push(id)
    }
    return got
  }

  cardName(id: string): string {
    return this.w.custom?.[id]?.name ?? cardCatalog(this.k).find((c) => c.id === id)?.name ?? id
  }

  cardCost(id: string): number {
    return this.w.custom?.[id]?.cost ?? cardCatalog(this.k).find((c) => c.id === id)?.cost ?? 0
  }

  /** 手上棄掉 n 張：先棄花費最低的（同樣便宜的棄比較早拿到的）。回傳棄掉的牌 id。 */
  discardCheapest(n: number): string[] {
    const gone: string[] = []
    for (let i = 0; i < n && this.w.hand.length > 0; i++) {
      let pick = 0
      this.w.hand.forEach((id, j) => { if (this.cardCost(id) < this.cardCost(this.w.hand[pick]!)) pick = j })
      const [id] = this.w.hand.splice(pick, 1)
      this.w.discard.push(id!)
      gone.push(id!)
    }
    return gone
  }

  // ---- 回合開始 ----

  /**
   * 翻一張城市事件（只影響這一回合；偶像的畢業公演是整場）。城市的大事固定翻它的卡，但鎖格子的（停電、換演算法）第一回合不翻、也不連續翻兩回合（v0.1.7 F23）：
   * 淹水時六回合都停電，從耳語開場的人（地下層的爆料）唯一的出路整場不能佔，一步都走不出去。輪空的回合從其他的卡抽。
   */
  flipCity(): void {
    const last = this.w.city
    delete this.w.city
    delete this.w.city_fx
    const all = cityCatalog(this.k)
    if (all.length === 0) return
    // 先問掛點 opinion.city（城市的大事進行中固定翻它的卡；0cs-1）：回答的卡在目錄裡就用它，沒有亂數；否則照舊抽
    const asked = this.k.hooks.run('opinion.city', { state: this.state }).map((a) => (a.result as { card?: unknown }).card)
    const fixed = all.find((c) => asked.includes(c.id))
    const others = all.filter((c) => c.id !== fixed?.id)
    const rest = fixed?.effect.kind === 'lock' && (this.w.round === 1 || last === fixed.id) && others.length > 0
    const card = fixed && !rest ? fixed : this.rng.pick(fixed ? others : all)
    const fx = clone(card.effect) as CityEffect
    this.w.city = card.id
    this.w.city_fx = fx
    const text = card.text ?? cityText(card.name, fx)
    if (fx.kind === 'voice') {
      this.addVoice('you', fx.you)
      this.addVoice('foe', fx.foe)
    } else if (fx.kind === 'score') this.w.bonus[fx.cell] = Math.max(this.w.bonus[fx.cell] ?? 0, fx.amount)
    this.note(`城市事件：${card.name}。${text}`, { tag: 'opinion.city', data: { id: card.id, effect: fx }, plain: `城市裡出了一件事：${card.name}。` })
  }

  /** 新的一回合：誰先手（輪流）、城市事件、編輯點補滿（律師函扣掉）、抽牌、這回合的佔領次數。 */
  startRound(): void {
    const w = this.w
    // 上一回合對手後手、這一回合又是你先手（舊存檔接上輪流的那一次）：沒用掉的預留照舊清掉。其餘的由 foeTurn 清
    const foeLast = firstIn(w) === 'you'
    w.first = firstOf(w.round)
    delete w.foe_done
    if (foeLast && w.first === 'you') w.reserved = []
    w.captured = 0
    w.captures = 1
    for (const key of Object.keys(w.used)) if (key.startsWith('turn:')) delete w.used[key]
    for (const key of Object.keys(w.moves_used)) if (key.startsWith('turn:') && !(w.first === 'foe' && isYourCounter(key))) delete w.moves_used[key]
    w.xcap = []
    w.zero_def = []
    delete w.stun
    w.defmods = w.defmods.filter((m) => m.scope === 'war')
    w.cardmods = w.cardmods.filter((m) => m.scope === 'war')
    let pen = w.foe_state.ep_penalty ?? 0
    delete w.foe_state.ep_penalty
    for (const s of w.desk) {
      s.ep = s.ep_max
      const cut = Math.min(pen, s.ep)
      s.ep -= cut
      pen -= cut
    }
    // 帶風向（M7-perk-stats）：每場第一回合，每個座位多 opinion_first_edit 點（不受座位的 ep_max 夾，仍不超過 EP_MAX；被牽制住時一樣歸零）
    if (w.round === 1) {
      for (const s of w.desk) {
        const n = firstEditBonus(this.k, this.state, s.actor)
        if (n > 0) s.ep = Math.min(EP_MAX, s.ep + n)
      }
    }
    // 找上門擋不住（V35）：這一回合你的人手被牽制住，編輯點 0、不能佔領
    if (w.foe_state.visit_stun) {
      delete w.foe_state.visit_stun
      w.stun = true
      for (const s of w.desk) s.ep = 0
    }
    // 時段名照這一刻的遊戲時間（0iu-C：以前照回合編號排，第 1 回合叫「清晨」，右上的時間卻是 09:12）；時間不走的時候只寫第幾回合
    const slot = this.slotName()
    this.note(`—— 第 ${w.round} 回合${slot ? `・${slot}` : ''}・${w.first === 'you' ? '你先手' : '對手先手'} ——`, { tag: 'opinion.round', data: { round: w.round, rounds: w.rounds, first: w.first }, plain: slot ? `${slot}的時段開始了。` : `第 ${w.round} 回合開始了。` })
    this.flipCity()
    const got = this.draw(this.rules.draw)
    if (got.length > 0) this.note(`你抽了 ${got.length} 張牌：${got.map((id) => `「${this.cardName(id)}」`).join('、')}。`, { tag: 'opinion.draw', data: { cards: got } })
    // 每回合多抽 n 張、再棄 n 張（被動 draw_extra）
    const extra = modSum(w, 'draw_extra', this.env)
    if (extra > 0) {
      const more = this.draw(extra)
      const gone = this.discardCheapest(extra)
      this.note(`你多抽了 ${more.length} 張，再棄掉 ${gone.length} 張：${gone.map((id) => `「${this.cardName(id)}」`).join('、') || '（沒有）'}。`, { tag: 'opinion.draw', data: { cards: more, discarded: gone } })
    }
    const total = w.desk.reduce((s, x) => s + x.ep, 0)
    this.note(`編輯點 ${total}。`, { tag: 'opinion.ep', data: { ep: total } })
    if (w.stun) this.note('對手的人把你的人手牽制住了，這一回合你動不了：編輯點是 0，也不能佔領。', { tag: 'opinion.stun', plain: '編輯台被牽制住，這一個時段什麼也做不了。' })
  }

  // ---- 結束 ----

  /** 戰役分出勝負：算結果、標成結束（還要 opinion.end 結算才交回活動；認輸與收買直接結算）。 */
  finish(by: EndBy, bribed?: number, captured?: boolean): WarResult {
    const w = this.w
    const you = scoreOf(w, 'you')
    const foe = scoreOf(w, 'foe')
    const target = w.topic.target_cell
    const held = target ? w.cells[target].owner === 'you' : null
    let outcome: Outcome
    if (by === 'concede' || by === 'bribe' || by === 'visit') outcome = 'lost'
    else if (cellsOwnedBy(w, 'you').length === 0) outcome = 'lost'
    else if (cellsOwnedBy(w, 'foe').length === 0) outcome = 'major'
    else outcome = you > foe ? (you - foe >= this.rules.big_gap ? 'major' : 'minor') : you < foe ? 'lost' : 'draw'
    // 嫁禍：分數高但沒佔著指定的那一格，算沒贏
    if (held === false && (outcome === 'major' || outcome === 'minor')) outcome = 'draw'
    const result: WarResult = { outcome, by, you, foe, target_held: held, ...(bribed !== undefined ? { bribed } : {}), ...(captured ? { captured: true } : {}) }
    w.result = result
    w.turn = 'ended'
    delete w.pending
    delete w.offer
    // 委託副本決定性的一場沒贏（V37）：先不交回，等玩家三選一（重來、回到階段開始、接受結果）；收買與被帶走直接是敗
    if (w.mode === 'face' && w.face?.decisive === true && (outcome === 'draw' || outcome === 'lost') && (by === 'rounds' || by === 'wipe' || by === 'concede')) w.pending = 'lost'
    // 結果那一拍另外帶棋盤收尾的樣子（直播目標用；M7-engine-G BL1）：是不是決定性的一場、風向、你佔著的格、對手佔幾格、打過幾張假料
    const board = { decisive: w.face?.decisive === true, wind: w.wind, cells_you: cellsOwnedBy(w, 'you'), cells_foe: cellsOwnedBy(w, 'foe').length, fakes: w.moves_used['war:fake'] ?? 0 }
    this.note(resultText(result, w), { tag: 'opinion.result', data: { ...result, ...board }, plain: resultPlain(result) })
    return result
  }

  // ---- 草稿 ----

  /**
   * 這一份報告的草稿。不收掉戰役的（war 不是 null）帶 fold（這一場的鍵）；收掉戰役的（war: null）把這一場每一步的報告收掉，
   * 經過接在 timeline 前面，摘要照舊是這一步自己的拍子（FIX-scene-log；dev/adr/0082 第三節）。
   */
  draft(action: string, result: string, summary: string, o: { war?: War | null; extra?: Change[]; first?: Change[] } = {}): ReportDraft {
    const war = o.war === undefined ? this.w : o.war
    const key = foldKey('opinion', this.w.id)
    const closing = war === null
    const changes: Change[] = [...(o.first ?? []), ...this.changes, { op: WAR_OP, war: closing ? null : clone(war) }, ...(closing ? [foldChange(key)] : []), ...(o.extra ?? []), { op: 'rng', advance: 1 }]
    return {
      kind: 'broadcast', action, location: clone(this.state.location), ...(this.state.pc ? { actor: this.state.pc } : {}), party: [],
      timeline: closing ? [...foldBeats(this.state, key), ...this.beats] : this.beats, changes,
      outcome: { result, summary }, ...(this.plain.length > 0 ? { narration: { results: this.plain } } : {}), ...(closing ? {} : { fold: key }),
    }
  }
}

export function cityText(name: string, fx: CityEffect): string {
  switch (fx.kind) {
    case 'voice': return `雙方的聲量${fx.you === fx.foe ? `各 ${fx.you >= 0 ? '+' : '−'}${Math.abs(fx.you)}` : `：你 ${fx.you >= 0 ? '+' : '−'}${Math.abs(fx.you)}、對手 ${fx.foe >= 0 ? '+' : '−'}${Math.abs(fx.foe)}`}。`
    case 'def_row': return `${fx.row === 'street' ? '街頭' : fx.row === 'main' ? '主流' : '圈子'}那一排的防守這回合 ${fx.amount >= 0 ? '+' : '−'}${Math.abs(fx.amount)}。`
    case 'lock': return `${[...(fx.cells ?? []).map((c) => CELL_NAME[c]), ...(fx.row ? [`${fx.row === 'street' ? '街頭' : fx.row === 'main' ? '主流' : '圈子'}那一排`] : [])].join('、')}這回合不能被佔。`
    case 'score': return `${CELL_NAME[fx.cell]}的分數這一場 +${fx.amount}。`
    default: return name.length > 0 ? '沒有別的事。' : ''
  }
}

const OUTCOME_NAME: Record<Outcome, string> = { major: '大勝', minor: '小勝', draw: '平手', lost: '敗' }
export const outcomeName = (o: Outcome): string => OUTCOME_NAME[o]

export function resultText(r: WarResult, w: War): string {
  const score = `${r.you} 分對 ${r.foe} 分`
  const head = `${OUTCOME_NAME[r.outcome]}：`
  const target = r.target_held === false ? `沒有佔著指定的「${CELL_NAME[w.topic.target_cell!]}」，贏不算數。` : ''
  switch (r.by) {
    case 'concede': return `${head}你認輸了（${score}）。`
    case 'bribe': return `${head}你收下了對手開的價，戰役結束（${score}）。`
    case 'visit': return `${head}對手的人找上門了，你被帶走了，戰役結束（${score}）。`
    case 'outsource': return `${head}你把這一場外包給記者，沒有開棋盤，結果看他的本事。`
    case 'wipe': return `${head}${r.outcome === 'major' ? '對手的格子被清空' : '你的格子被清空'}，戰役提前結束（${score}）。${target}`
    default: return `${head}打完了，${score}。${target}`
  }
}

export function resultPlain(r: WarResult): string {
  return r.outcome === 'major' ? '你贏得漂亮，對手被壓得抬不起頭。' : r.outcome === 'minor' ? '你贏了，事情傳開了，但對方還撐得住。' : r.outcome === 'draw' ? '各說各話，沒有人佔到上風。' : '這件事被壓下去了。'
}

export { CELLS }
