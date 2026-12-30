import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { END_TURN } from '@engine/src'
import type { BattleActionOption, BattleInput, BattleStepResult, BattleTarget, BattleTargetOption } from '@engine/src'
import type { RingItem } from '../components/combat/ActionRing.vue'
import { COMBAT_ICONS } from '../data/combatIcons'
import { pickFlow, type PickOptionView, type PickView } from './battlePicks'
import { RING_KEYS, battleView, cooldownOf, cooldownTag, disabledReason, fallenText, ringOf, slotLayout, type BattleCell, type CellUnit, type SlotPos } from './battleView'
import { combatKey, isTyping } from './keys'
import { isTouch, mediaOf } from './breakpoints'
import { showEl } from './revealDetail'
import { liveEventsOf } from './liveEvents'
import { danmakuOf } from './liveView'
import { netBattleLeaveTo } from './netrunView'
import { battleReturn } from './battleReturn'
import { BATTLE_ELSEWHERE, activityOf, activityPage } from './landingPage'
import { MECH_PANEL_ACTIONS, hullBeat, mechPanel } from './mechPanel'
import { logLines, TOKEN_BEAT_NAME, type TokenBeatKind } from './battleLog'
import { NET_SHIFT, adminPanel, gearPanel, isAdminAction, netUnitOf, shiftInput, traceBar, traceDelta } from './netView'
import { useAfterBattle } from './useAfterBattle'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { useSettings } from '../stores/settings'

/**
 * 戰鬥畫面的驅動（現實戰鬥與內海戰鬥共用一組，COMBAT_SYSTEM 第 10 節、dev/adr/0018 第十二節）：
 * 狀態、能不能做、為什麼不能、命中率、花幾點、誰先動，都讀引擎（store 的 battle、battleOptions、netBattle）；這裡只管選行動與目標的流程、
 * 敵人的回合節奏、按鍵、紀錄、結算與換頁。不寫規則，不擲骰。
 * 內海與現實的差別來自引擎給的戰場資料（防火牆的字、卡片上有沒有生命）與 netBattle（檔位、追蹤度、管理行動）；這裡不看網址參數決定是哪一種。
 * 從子網、地點、委託連過來：#/combat?enc=<遭遇的 id>&from=/site。?fast=1 讓敵人的回合不等（測試用）。
 */
export interface BattleOpts {
  /** 打完回哪一頁 */
  from: () => string
  /** 敵人的回合不等 */
  fast: () => boolean
  /** 網址指定的遭遇 id */
  enc: () => string | undefined
  /** 沒有指定遭遇也開一場預設的（現實戰鬥的深連結）；內海不開 */
  fallback: boolean
}

const RESULT: Record<string, string> = { win: '勝利', lose: '戰敗', fled: '脫離', surrender: '投降', jack_out: '撤退' }
const RING_G = { attack: 'atk', supply: 'res', tactic: 'tac' } as const
const RANK_NAME: Record<string, string> = { minion: '雜兵', elite: '精英', boss: '首領' }

export function useBattle(opts: BattleOpts) {
  const router = useRouter()
  const route = useRoute()
  const engine = useEngine()
  const ui = useUi()
  const afterBattle = useAfterBattle()
  const settings = useSettings()
  /** 這一行的每回合正文：設定選了每回合一小段、戰鬥還在進行、報告有字才有（戰鬥結束收成一份之後報告沒了，自然沒有） */
  /** 每回合一小段開著而且戰鬥還在進行（M7-live-text-ui-2：這時每一回合的正文在這裡串流，其餘時候正文在主畫面的紀錄裡串流） */
  const proseOn = computed(() => settings.s.combatProse === '每回合一小段' && engine.inBattle)
  const proseOf = (id: string): string | null => (settings.s.combatProse === '每回合一小段' && engine.inBattle ? engine.textOf(id) : null)

  const hint = ref('')
  const skillOpen = ref(false)
  /** 紀錄的一行；prose 是「開始新回合的那一份報告」的 id：這一行顯示那份報告的正文（有才顯示） */
  const lines = ref<Array<{ t: string; c: string; i?: string; prose?: string; k?: TokenBeatKind; kn?: string; ts?: string; gd?: { from: string; to: string } }>>([])
  const settling = ref(false)
  /** 彈幕層（Board 掛上之後給）；沒有掛上時丟掉 */
  let danmaku: ((text: string, kind?: 'hot') => void) | null = null
  const bindDanmaku = (fn: ((text: string, kind?: 'hot') => void) | null): void => { danmaku = fn }
  /** 追蹤度這一步變了多少（照那一拍的 trace 事件）：n 每次加一，畫面看它跳一下 */
  const traceBump = ref({ n: 0, delta: 0 })

  // ---- 版面：桌面一列八格，手機敵上我下（兩排的第 1 格都在左邊） ----
  const mq = mediaOf('--bp-battle-phone')
  const mobile = ref(!!mq?.matches)
  const onMq = (e: MediaQueryListEvent): void => { mobile.value = e.matches }
  /** 沒有滑鼠也沒有鍵盤可以按 Esc 的畫面：手機版面，或寬的觸控畫面 */
  const noKeys = isTouch()
  /** 戰鬥畫面的最外層（Board 掛上之後給）：手機版面把下一步要點的那一塊捲進畫面用 */
  const wrap = ref<HTMLElement | null>(null)
  const layout = computed(() => slotLayout(mobile.value ? 'mobile' : 'desktop'))

  // ---- 引擎給的東西 ----
  const battle = computed(() => engine.battle)
  const options = computed(() => (engine.battle ? engine.battleOptions() : null))
  const mode = computed(() => (engine.battle ? engine.battleMode() : null))
  /** 戰場在哪一層（引擎的戰場資料）：內海是 net */
  const isNet = computed(() => mode.value?.layer === 'net')
  const nameOf = (kind: string, id: string): string | undefined => (kind === 'battle_status' ? engine.statusName(id) : undefined) ?? engine.contentName(kind, id)
  const view = computed(() => (battle.value && options.value && mode.value ? battleView(battle.value, options.value, mode.value, nameOf, (id) => engine.mechOf(id), engine.statusRule, engine.tokensOf) : null))
  const net = computed(() => (isNet.value ? engine.netBattle() : null))
  const netUnit = computed(() => netUnitOf(net.value, options.value))
  /**
   * 自動戰鬥（v0.1.9 H2）：玩家這一方也由引擎走（battleNext 的 anyone），和敵人的回合同一條路。只管這一場，不存。
   * 記號放在 ui 的 autoBattle（哪一次讀檔的哪一場）：戰鬥沒離開、只是這一頁被重建（按「← 主畫面」被帶回來、換到內海的網址）時接著自動（v0.1.9 H10）
   */
  const autoKey = (): string | null => { const id = engine.battle?.steps[0]; return id ? `${engine.newGameSeq}|${engine.loadSeq}|${id}` : null }
  const auto = computed(() => ui.autoBattle !== null && ui.autoBattle === autoKey())
  const autoOff = (): void => { ui.autoBattle = null }
  /** 輪到玩家自己下指令；自動戰鬥開著時不算（圓環、按鍵、結束回合都停用） */
  const myTurn = computed(() => options.value?.waiting === 'player' && !auto.value)
  const over = computed(() => options.value?.waiting === 'over')
  const cur = computed(() => (battle.value && options.value?.current ? battle.value.units[options.value.current] ?? null : null))
  const ring = computed(() => (options.value ? ringOf(options.value) : null))
  const keys = computed(() => (options.value ? RING_KEYS(options.value) : []))
  const place = computed(() => battle.value?.origin.place ?? (isNet.value ? '內海' : '現實戰鬥'))
  const cellOf = (p: SlotPos): BattleCell | undefined => view.value?.cells.find((c) => c.side === p.side && c.slot === p.slot)

  /** 圖示照引擎給的鍵；這張表還沒有圖的鍵退成技能的圖 */
  const iconOf = (a: BattleActionOption): string => (COMBAT_ICONS[a.icon] ? a.icon : 'skill')
  /** 判定中（M7-live-text-ui-2）全部行動灰掉：原因是引擎的 JUDGING_BLOCK（store 的 judgeWhy），比別的原因優先 */
  const reasonOf = (a: BattleActionOption): string | null => engine.judgeWhy ?? disabledReason(a) ?? (a.ok ? null : '現在做不到。')
  const ringItems = computed<RingItem[]>(() => {
    const r = ring.value
    if (!r) return []
    return (['attack', 'supply', 'tactic'] as const).flatMap((g) => r[g].map((a): RingItem => ({
      k: a.id, n: a.name, c: a.cost.ap, g: RING_G[g], icon: iconOf(a), d: a.desc, w: '',
      cost: a.cost.ap, reason: reasonOf(a), key: keys.value.indexOf(a.id) + 1, ...(a.cost.ram ? { ram: String(a.cost.ram) } : {}),
    })))
  })
  const actionOf = (id: string): BattleActionOption | undefined => options.value?.actions.find((a) => a.id === id)
  /** 圓環外那一列：結束回合、拔線、投降（換檔畫在同步檔位那一排，不在這裡） */
  const systemActions = computed(() => (ring.value?.system ?? []).filter((a) => a.id !== NET_SHIFT && !MECH_PANEL_ACTIONS.includes(a.id)))
  /** 技能清單：管理行動畫在自己的面板，不重複列；花管理行動的技能標出幾次 */
  const skillList = computed(() => (ring.value?.skill ?? []).filter((a) => !isAdminAction(a.id)).map((a) => ({ a, admin: isNet.value ? engine.skillAdminCost(a.id) : 0, cd: cur.value ? cooldownTag(cooldownOf(cur.value, a.id)) : null })))

  // ---- 內海的三塊 ----
  const gears = computed(() => gearPanel(netUnit.value, actionOf(NET_SHIFT), myTurn.value))
  const trace = computed(() => traceBar(net.value))
  const admin = computed(() => adminPanel(netUnit.value, options.value))
  /** 機體的面板（啟動、換檔、解除；內海的啟動構裝體）：輪到的人有機甲或構裝可以啟動時才有 */
  const mech = computed(() => (myTurn.value && cur.value && options.value ? mechPanel(options.value, engine.mechOf(cur.value.id), reasonOf) : null))
  const inCommission = computed(() => net.value?.commission === true)

  // ---- 開打 ----
  /** 讀檔或重新整理回來接著打：戰鬥紀錄照引擎已經提交的每一步報告重建 */
  function restoreLines(): void {
    const b = engine.battle
    if (!b) return
    const mine = new Set(b.steps)
    after({ status: 'applied', over: false, reports: engine.state.reports.filter((r) => mine.has(r.id)) }, false)
  }
  function startFromRoute(): void {
    if (engine.inBattle && lines.value.length === 0) { restoreLines(); return }
    if (!engine.hasCharacter || engine.inBattle || engine.defeat) return
    const wanted = opts.enc() ?? ''
    const list = engine.encounters()
    const id = list.find((e) => e.id === wanted)?.id ?? (opts.fallback ? list.find((e) => e.grade === 1)?.id ?? list[0]?.id : undefined)
    if (!id) { if (opts.fallback) hint.value = '內容裡沒有任何遭遇。'; return }
    lines.value = []
    // 開場的「戰鬥開始」「第 1 回合」「輪到誰」在 battle.start 這份報告的 timeline 裡
    after({ status: 'applied', over: false, reports: engine.startEncounter(id) })
  }
  watch(() => opts.enc(), () => { if (!engine.inBattle && !settling.value) startFromRoute() })

  // ---- 一步的結果：紀錄、直播與彈幕、追蹤度跳一下 ----
  /** 紀錄現在寫的是哪一場（它的第一份報告） */
  let shownBattle: string | null = null
  function after(r: BattleStepResult, fresh = true): void {
    shownBattle = engine.battle?.steps[0] ?? shownBattle
    const reports = r.reports ?? []
    for (const rep of reports) {
      // 狀態的「發動」與緊接的效果併成一行（GDD2-7）；狀態的拍子帶 st-<種類> 的樣式（免疫、抵掉、結束變淡，疊滿標警示）
      for (const b of logLines(rep.timeline, { nameOf: (id) => engine.battle?.units[id]?.name, flagsOf: (id) => engine.statusRule(id)?.flags })) {
        // 每回合一小段：回合的分隔之前放開始新回合的這份報告的正文（字還沒回來就沒有，由畫面讀報告）
        if (b.tag === 'round') lines.value.push({ t: '', c: 'prose', prose: rep.id })
        const hull = hullBeat(b)
        const good = b.tag === 'crit' || b.tag === 'down' || b.tag === 'subdue' || b.tag === 'overload' || hull === 'mount'
        const bad = b.tag === 'wound' || hull === 'break'
        // 代幣操作（偷取、反轉、引爆、打不到）各一個樣式與標籤；回合開始的發作縮排在新回合的「輪到」底下
        const c = [good ? 'h' : bad ? 'r' : '', b.status ? `st-${b.status}` : '', b.token ? `tb-${b.token}` : '', b.turnStart ? 'ts' : '', b.tag === 'stall' ? 'stall' : ''].filter(Boolean).join(' ')
        lines.value.push({ t: b.text, c, ...(hull ? { i: 'mech' } : {}), ...(b.token ? { k: b.token, kn: b.tokenName ?? TOKEN_BEAT_NAME[b.token] } : {}), ...(b.turnStart ? { ts: b.turnStart } : {}), ...(b.guard ? { gd: b.guard } : {}) })
      }
    }
    if (!fresh) return
    const d = traceDelta(reports)
    if (d !== 0) traceBump.value = { n: traceBump.value.n + 1, delta: d }
    // 內海的彈幕只是氣氛，沒開直播時一直放；開了直播之後，彈幕由直播的疊層（components/live/LiveLayer.vue）照事件標籤放。亮點、熱度、目標都是引擎的 liveView，這裡不算
    if (isNet.value && !engine.live.view().on) for (const x of danmakuOf(liveEventsOf(reports, engine.battle))) danmaku?.(x.text, x.kind)
  }

  // ---- 敵人的回合：等的是 AI 就每隔一小段時間走一步；自動戰鬥開著時玩家這一方也走這裡 ----
  let timer: ReturnType<typeof setTimeout> | null = null
  /** 開著對話框、選單、指南，或正在判定時，不替玩家出手；關掉之後接著打（下面的 watch） */
  const autoHeld = computed(() => ui.stack.length > 0 || ui.layers.length > 0 || ui.menuOpen || !!engine.judgeWhy)
  const autoStep = (): boolean => auto.value && !autoHeld.value && options.value?.waiting === 'player'
  function scheduleAi(): void {
    if (timer || (options.value?.waiting !== 'ai' && !autoStep())) return
    timer = setTimeout(() => {
      timer = null
      const mine = options.value?.waiting !== 'ai'
      if (mine && !autoStep()) return
      let r: BattleStepResult
      try { r = engine.battleNext(mine ? { anyone: true } : undefined) } catch (e) { autoOff(); throw e }
      // 代打的這一步不成立：停下來，照原因還給玩家
      if (r.status === 'refused') { autoOff(); hint.value = (r.reasons ?? []).join('\n'); return }
      after(r)
    }, opts.fast() ? 0 : 650)
  }
  function setAuto(on: boolean): void {
    if (on === auto.value || (on && (!engine.inBattle || over.value))) return
    ui.autoBattle = on ? autoKey() : null
    hint.value = ''
    if (!on) return
    resetSel()
    skillOpen.value = false
    stay()
    if (mobile.value) void nextTick(() => showEl(part('.bt-top'), 'start'))
    scheduleAi()
  }
  watch(autoHeld, (held) => { if (!held) scheduleAi() })
  watch(over, (o) => { if (o) autoOff() })
  // 不是從這一頁換的局（讀檔、存檔視窗的重來與回到階段開始）：換了一場就重建紀錄；讀進來的局沒有戰鬥就離開，不停在空的戰鬥頁
  watch(() => [engine.battle?.steps[0] ?? null, engine.loadSeq] as const, ([id, load], [, was]) => {
    // 換了一場、讀了檔：自動戰鬥停下來，要玩家自己再按（這個 watch 每一步都會進來，要自己比）
    if (id !== shownBattle || load !== was) autoOff()
    // 讀檔之後戰鬥的 id 可能和原本那一場一樣（讀回同一場的前面）：照讀進來的重建，不留讀檔前的紀錄（v0.1.7 E-12c）
    if (id && (id !== shownBattle || load !== was)) { resetSel(); lines.value = []; hint.value = ''; restoreLines(); scheduleAi() }
    else if (!id && load !== was && !engine.pendingDefeat) leave()
  })
  // engine.battle 每次更新都是新物件（背景正文寫回、圖畫好也會）：內容真的變了才清掉選到一半的行動
  let seen = JSON.stringify(engine.battle)
  watch(() => engine.battle, (b) => {
    const now = JSON.stringify(b)
    if (now !== seen) { seen = now; resetSel() }
    scheduleAi()
  })

  // ---- 選行動、選目標 ----
  const selId = ref<string | null>(null)
  /** 已經選的目標與多選的東西（pick 的鍵 → 值）；能不能送、還缺什麼，一律問 pickFlow（引擎的 pickApplies、pickProblems） */
  const chosenTarget = ref<BattleTarget | null>(null)
  const picked = ref<Record<string, unknown>>({})
  const selAction = computed(() => (selId.value ? actionOf(selId.value) ?? null : null))
  const flow = computed(() => (selAction.value ? pickFlow(selAction.value, { target: chosenTarget.value, pick: picked.value }) : null))
  const tkey = (t: BattleTarget): string => ('unit' in t ? `u:${t.unit}` : 'overlay' in t ? `o:${t.overlay}` : 'node' in t ? `n:${t.node}` : `s:${t.side}:${t.slot}`)
  const tmap = computed(() => new Map((selAction.value?.targets ?? []).map((t) => [tkey(t.target), t])))
  const treason = computed(() => new Map((flow.value?.targets ?? []).map((t) => [tkey(t.target), t.reason])))
  /** 選項有 at（選人、選格）的：場上那個東西也可以直接點 */
  const atMap = computed(() => {
    const m = new Map<string, { p: PickView; o: PickOptionView }>()
    for (const p of flow.value?.picks ?? []) for (const o of p.options) if (o.at) m.set(tkey(o.at), { p, o })
    return m
  })
  const okTargets = computed(() => (selAction.value?.targets ?? []).filter((t) => !treason.value.get(tkey(t.target))))
  const focus = ref(0)
  const focused = computed(() => (okTargets.value.length ? okTargets.value[((focus.value % okTargets.value.length) + okTargets.value.length) % okTargets.value.length]! : null))
  const isFocused = (k: string): boolean => (!!focused.value && tkey(focused.value.target) === k) || (!!chosenTarget.value && tkey(chosenTarget.value) === k)

  /** 場上的一個東西現在能不能點：是目標（可能帶著選不了的原因），或是某個多選項的 at */
  interface Hit { reason: string | null; target?: BattleTargetOption; pick?: { p: PickView; o: PickOptionView } }
  const hit = (...ks: string[]): Hit | undefined => {
    for (const k of ks) { const t = tmap.value.get(k); if (t) return { reason: treason.value.get(k) ?? null, target: t } }
    for (const k of ks) { const a = atMap.value.get(k); if (a) return { reason: a.o.reason, pick: a } }
    return undefined
  }
  const unitHit = (c: BattleCell): Hit | undefined => (c.unit ? hit(`u:${c.unit.id}`, `s:${c.side}:${c.slot}`) : undefined)
  const slotHit = (c: BattleCell): Hit | undefined => hit(`s:${c.side}:${c.slot}`)
  /** 留在格子上的倒下的隊友：他自己是目標（拉回來）才算；其餘照這一格原本點得到的（站著的人、格子），不擋選格與選人 */
  const fallenHit = (u: CellUnit): Hit | undefined => hit(`u:${u.id}`)
  const tapFallen = (c: BattleCell, u: CellUnit): void => {
    if (selAction.value) activate(fallenHit(u) ?? unitHit(c) ?? slotHit(c))
    else ui.toast(fallenText(u, engine.body.painBlind(u.id)))
  }
  const stateOf = (h: Hit | undefined): string => (!h ? '' : h.reason ? 'tg-no' : 'tg')

  // ---- 手機版面的捲動：戰場、圓環、結算不在同一個畫面裡，下一步要點哪裡就帶到哪裡；桌機不捲 ----
  const part = (sel: string): HTMLElement | null => wrap.value?.querySelector<HTMLElement>(sel) ?? null
  let back: ReturnType<typeof setTimeout> | null = null
  const stay = (): void => { if (back) { clearTimeout(back); back = null } }
  /** 選了行動：捲到戰場；戰場比畫面高（橫放）就捲到第一個能點的目標，目標不在戰場上（節點）也是；不用點場上東西的，看得到選項就好 */
  function showField(): void {
    stay()
    if (!mobile.value) return
    void nextTick(() => {
      const field = part('.bt-fieldp'), target = part('.tg')
      if (!target) showEl(part('[data-selbar]'))
      else if (!field || !field.contains(target) || field.getBoundingClientRect().height > window.innerHeight) showEl(target, 'center')
      else showEl(field)
    })
  }
  /** 出手或取消之後捲回圓環；wait 先停一下，看得到打在誰身上。這時碰了畫面就不捲 */
  function showRing(wait = 0): void {
    stay()
    if (!mobile.value) return
    back = setTimeout(() => {
      back = null
      if (!myTurn.value || selId.value) return
      const ringBox = part('.ringbox')?.getBoundingClientRect()
      if (ringBox && (ringBox.top < 0 || ringBox.bottom > window.innerHeight)) showEl(part('.bt-actp'))
    }, wait)
  }
  watch(over, (o) => { if (o && mobile.value) { stay(); void nextTick(() => showEl(part('.bt-end'))) } })
  watch(skillOpen, (o) => { if (o && mobile.value) void nextTick(() => showEl(part('[data-skills]'))) })

  function resetSel(): void { selId.value = null; chosenTarget.value = null; picked.value = {} }
  function submit(input: BattleInput): void {
    if (auto.value) return
    if (engine.judgeWhy) { hint.value = engine.judgeWhy; return }
    const r = engine.battleAct(input)
    if (r.status === 'refused') { hint.value = (r.reasons ?? []).join('\n'); return }
    hint.value = ''
    resetSel()
    skillOpen.value = false
    after(r)
    if (input.action !== END_TURN) showRing(opts.fast() ? 0 : 600)
  }
  /** 選齊了就送，還缺什麼就說 */
  function tryFinish(): void {
    const f = flow.value
    if (!f) return
    if (f.ready) submit(f.input)
    else hint.value = f.missing.join('\n')
  }
  function chooseAction(id: string): void {
    const a = actionOf(id)
    if (!a || !myTurn.value) return
    const why = reasonOf(a)
    if (why) { hint.value = `${a.name}：${why}`; return }
    // 再點一次同一個行動：選齊了（或不用選）就照預設送出，沒有就取消
    if (selId.value === id) { if (flow.value?.ready) submit(flow.value.input); else cancel(); return }
    resetSel()
    focus.value = 0
    if (a.target === 'none' && a.picks.length === 0) { submit({ action: a.id }); return }
    selId.value = id
    hint.value = a.target !== 'none' ? `選一個目標（綠框）。${noKeys ? '' : 'Tab 換目標，Enter 確定，Esc 取消。'}` : flow.value?.ready ? '選一個選項，或再點一次行動照預設送出。' : '選一個選項。'
    showField()
  }
  function activate(h: Hit | undefined): void {
    if (!selAction.value || !h) return
    if (h.reason) { hint.value = h.reason; return }
    if (h.target) { chosenTarget.value = h.target.target; tryFinish() }
    else if (h.pick) pickOption(h.pick.p, h.pick.o)
  }
  function pickOption(p: PickView, o: PickOptionView): void {
    if (o.reason) { hint.value = o.reason; return }
    const next = { ...picked.value }
    if (p.kind === 'toggle') { if (next[p.key]) delete next[p.key]; else next[p.key] = o.value; picked.value = next; return }
    if (o.selected) { delete next[p.key]; picked.value = next; return }
    next[p.key] = o.value
    picked.value = next
    tryFinish()
  }
  function cancel(): void { resetSel(); hint.value = ''; showRing() }
  function endTurn(): void {
    const a = actionOf(END_TURN)
    if (!a || !myTurn.value) return
    submit({ action: END_TURN })
  }
  function fire(a: BattleActionOption): void { submit({ action: a.id }) }
  /** 點同步檔位的一檔：輸入照引擎宣告的 picks 組；換不到的原因是引擎的 */
  function shiftTo(gear: string): void {
    const a = actionOf(NET_SHIFT)
    const g = gears.value
    if (!a || !g || !myTurn.value) return
    if (g.locked) { hint.value = g.locked; return }
    const cell = g.cells.find((c) => c.gear === gear)
    if (!cell || cell.current) return
    if (cell.reason) { hint.value = cell.reason; return }
    submit(shiftInput(a, gear))
  }
  /** 點機體面板的一檔：輸入照引擎宣告的 picks 組（pickFlow）；換不到的原因是引擎的 */
  function shiftMech(gear: string): void {
    const m = mech.value
    const a = m?.shift?.action
    if (!m || !a || !myTurn.value) return
    const g = m.gears.find((x) => x.id === gear)
    if (!g || g.current) return
    if (m.shift?.reason) { hint.value = m.shift.reason; return }
    if (g.reason) { hint.value = g.reason; return }
    submit(shiftInput(a, gear))
  }
  /** 機體面板與圓環外那一列的行動：要選東西的（主砲充能選兩格）走選目標與 picks 的流程，不用選的直接送 */
  function runAction(a: BattleActionOption): void {
    if (!myTurn.value) return
    const why = reasonOf(a)
    if (why) { hint.value = `${a.name}：${why}`; return }
    if (a.picks.length > 0 || a.target !== 'none') chooseAction(a.id)
    else submit({ action: a.id })
  }
  /** 目標的提示：命中率（%）、制伏的檢定難度；引擎有給才顯示 */
  function chanceOf(h: Hit | undefined): string {
    const hh = h?.target?.hint
    if (!hh) return ''
    if (typeof hh.chance === 'number') return `${hh.chance}%`
    if (typeof hh.dc === 'number') return `${isNet.value ? '檢定對' : '格鬥對'} ${hh.dc}`
    return ''
  }

  function onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || !engine.inBattle) return
    const el = e.target as HTMLElement | null
    if (e.key === ' ' && el?.closest?.('.hold, select')) return
    if (e.key === 'Enter' && !selId.value && el?.closest?.('button, [role="button"], a')) return
    if (e.key === 'Enter' && el?.closest?.('[data-unit], [data-slot], [data-cell]')) return
    if (auto.value && e.key === 'Escape' && !autoHeld.value && !isTyping(e.target)) { e.preventDefault(); setAuto(false); return }
    const a = combatKey(e, { typing: isTyping(e.target), dialogOpen: ui.stack.length > 0 || ui.layers.length > 0, targeting: !!selId.value })
    if (!a) return
    if (a.type === 'cycle' && !selId.value) return
    e.preventDefault()
    if (!myTurn.value) return
    if (a.type === 'ring') { const id = keys.value[a.i]; if (id) chooseAction(id) }
    else if (a.type === 'end') endTurn()
    else if (a.type === 'cycle') focus.value += a.dir
    else if (a.type === 'confirm') { if (focused.value && !chosenTarget.value) activate({ reason: null, target: focused.value }); else tryFinish() }
    else if (a.type === 'cancel') cancel()
  }

  // ---- 結束與結算 ----
  const resultName = computed(() => { const o = battle.value?.result?.outcome; return o ? RESULT[o] ?? o : '' })
  /** 全隊拔線（引擎的戰場資料 leave.outcome）：不是戰敗，是撤退 */
  const retreat = computed(() => battle.value?.result?.outcome === 'jack_out')
  const lost = computed(() => battle.value?.result?.outcome === 'lose' || battle.value?.result?.outcome === 'surrender')
  function leave(): void {
    afterBattle.dismiss()
    const from = opts.from()
    // 內海戰鬥：行程可能在戰鬥裡結束了（拔線、接受戰敗、回到階段開始），照引擎的狀態決定回哪頁
    const to = route.path === '/netcombat'
      ? netBattleLeaveTo(from, { run: !!engine.net.view(), commission: !!engine.commission.view(), jobs: engine.fixer.jobs().length > 0, settle: engine.dive.view().diving && !!engine.dive.lastEnd() })
      : battleReturn(from, { commission: !!engine.commission.view() })
    // 牆外的事（過礁）可能跟著這一場收掉了：不回空的牆外頁，照引擎現在開著的那一件換頁；都沒有就是主畫面
    void router.push(to === '/' || to.startsWith('/outside') ? activityPage(activityOf(engine)) : to)
  }
  /** 結算：打輸（或投降）留在戰敗面板（引擎在等三選一）；打贏有戰利品或俘虜時開戰利品面板，其餘直接離開 */
  async function settle(direction?: string): Promise<void> {
    if (settling.value) return
    if (engine.judgeWhy) { hint.value = engine.judgeWhy; return }
    settling.value = true
    const r = await engine.finishBattle(typeof direction === 'string' ? direction : undefined)
    settling.value = false
    for (const n of r.notices ?? []) ui.toast(n)
    if (r.status !== 'applied') { hint.value = r.reason ?? '結算沒有成功。'; return }
    // 手機：換上來的戰敗、戰利品面板從頭看起
    if (mobile.value) void nextTick(() => showEl(wrap.value, 'start'))
    if (engine.pendingDefeat) return
    if (!afterBattle.show()) leave()
  }
  function stage(): void {
    const err = engine.rewindToStage()
    if (err) { hint.value = err; return }
    leave()
  }
  function retry(): void {
    if (engine.judgeWhy) { hint.value = engine.judgeWhy; return }
    const err = engine.retryBattle()
    if (err) { hint.value = err; return }
    autoOff()
    hint.value = ''
    // 不從戰鬥來的戰敗（輿論戰被帶走）：回去之後沒有戰鬥，輿論面由 store 再開一次，畫面會自己換過去
    if (!engine.inBattle) return
    resetSel()
    lines.value = []
    // 重來之後是一場新的戰鬥：開場的紀錄照引擎已經提交的報告重建
    restoreLines()
    scheduleAi()
  }

  const pct = (v: number, m: number): string => `${Math.max(0, Math.min(100, m > 0 ? (v / m) * 100 : 0))}%`
  const fieldStyle = (p: SlotPos): Record<string, string> => (mobile.value
    ? { gridColumn: String(p.col), gridRow: p.side === 'foe' ? '1' : '3' }
    : { gridColumn: String(p.col > 4 ? p.col + 1 : p.col), gridRow: '1' })
  const rankLabel = (side: string, r: string): string => (side === 'foe' ? RANK_NAME[r] ?? '' : '')

  onMounted(() => {
    mq?.addEventListener('change', onMq)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', stay, true)
    startFromRoute()
    scheduleAi()
  })
  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer)
    // 真的走到別頁（標題、編輯器、場景……）：停下來；其餘的頁 App 會馬上帶回戰鬥頁，接著自動
    if (route.path !== '/combat' && route.path !== '/netcombat' && BATTLE_ELSEWHERE.has(route.path)) autoOff()
    stay()
    window.removeEventListener('pointerdown', stay, true)
    mq?.removeEventListener('change', onMq)
    window.removeEventListener('keydown', onKey, true)
  })

  return {
    route, router, engine, afterBattle, hint, skillOpen, lines, proseOf, proseOn, restoreLines, settling, mobile, noKeys, wrap, layout, traceBump, bindDanmaku,
    battle, options, mode, isNet, view, net, netUnit, mech, auto, setAuto, myTurn, over, cur, ring, keys, place, cellOf,
    iconOf, reasonOf, ringItems, actionOf, systemActions, skillList, gears, trace, admin, inCommission,
    selId, selAction, flow, hit, unitHit, slotHit, fallenHit, tapFallen, stateOf, isFocused, chooseAction, activate, pickOption, cancel, submit, endTurn, fire, shiftTo, shiftMech, runAction, chanceOf,
    resultName, retreat, lost, leave, settle, stage, retry, pct, fieldStyle, rankLabel,
  }
}
