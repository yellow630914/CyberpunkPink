import { computed, ref } from 'vue'
import type { SceneInput } from '@engine/src/features/scene'
import type { useEngine } from '../../stores/engine'

/**
 * 成人場景的「一步一步走」與保底出口（0bj；使用者 2026-12-09：等 AI 時整排按鈕鎖住、連「停下」也按不了，卡在場景裡出不去）。
 * 只做編排，不寫規則：能不能做、輪到誰、結果怎樣全是引擎的。這裡管的是「等」：
 * - 每一步開始時記下 epoch；「停下」「重試」「改用規則」把 epoch 加一、取消還在跑的那條鏈（引擎的 cancelJudging：那一步回退、狀態不變），
 *   所以晚到的結果（舊的那一步 await 回來）一律丟掉，不提示、不接著走對方的回合、不在場景結束之後再套用。
 * - 等了多久、等哪一步：給畫面的等待列。超過 SCENE_WAIT_SLOW_MS 才給「重試」「改用規則繼續」。
 * - 輪到對方時收到非 applied 不靜默：留下原因（problem），畫面給「重試對方的回合」。
 */
export const SCENE_WAIT_SLOW_MS = 60_000
export const TURN_FAIL_TEXT = '對方的這一步沒有走完（AI 沒有回應，或回應不合格）。'
export const ACT_FAIL_TEXT = '這一步沒有走完（AI 沒有回應，或回應不合格）。'
/** 最多一口氣走完幾步對方的回合（同引擎 partnerTurn 的上限） */
const PARTNER_STEPS = 40

type Eng = ReturnType<typeof useEngine>
export interface StepResult { status: string; reason?: string; notices?: string[] }
/**
 * 只走規則、不問 AI 的一步（引擎的 ActOptions.rulesOnly；store 的 scene.byRules）。引擎那一張還沒接上時是 undefined：畫面不顯示「改用規則繼續」，其餘照常。
 */
export interface RulesApi {
  act(input: SceneInput): Promise<StepResult>
  next(): Promise<StepResult>
  finish(o?: { how?: 'stop' | 'skip' | 'interrupt'; direction?: string }): Promise<StepResult>
}
export interface Problem { text: string; kind: 'partner' | 'act' | 'finish' }
export interface FlowOptions {
  /** 對方每一步之間等幾毫秒（動畫用）；每次都重新讀 */
  wait: () => number
  toast: (msg: string, kind?: 'warn') => void
  /** 玩家的一步套用了之後、對方開始走之前（畫面清掉選部位） */
  notices?: (r: StepResult) => void
  /** 超過幾毫秒給重試與改用規則（預設 SCENE_WAIT_SLOW_MS；測試縮短） */
  slowMs?: number
}

const until = async (f: () => boolean, ms: number): Promise<boolean> => {
  const t0 = Date.now()
  while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 15))
  return f()
}

interface Redo { label: string; exec: (rules: boolean) => Promise<StepResult>; kind: Problem['kind'] }

export function createSceneFlow(e: Eng, o: FlowOptions) {
  const slowMs = o.slowMs ?? SCENE_WAIT_SLOW_MS
  /** 一步正在走（包含對方的動畫等待） */
  const playing = ref(false)
  const problem = ref<Problem | null>(null)
  const label = ref('')
  const since = ref<number | null>(null)
  const now = ref(Date.now())
  let epoch = 0
  let redo: Redo | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  const rulesApi = (): RulesApi | null => (e.scene as unknown as { byRules?: RulesApi }).byRules ?? null
  const canRules = computed(() => rulesApi() !== null || paused.value !== null)
  /** 鏈停在半路（某個 AI 步驟失敗、等玩家處理）：引擎的判定卡說的 */
  const paused = computed<{ id: string; name: string } | null>(() => {
    const j = e.judging
    return j && j.status === 'paused' && j.failed ? { id: j.failed, name: e.stepName(j.failed) } : null
  })
  /** 正在等：引擎說鏈還在跑 */
  const running = computed(() => e.busy)
  /** 正在等哪一步（引擎的白話名字；沒有就是這一步的名字） */
  const waitingFor = computed(() => (e.judging && e.judging.status === 'running' && e.judging.current ? e.judging.current : label.value))
  const secs = computed(() => (since.value === null ? 0 : Math.max(0, Math.floor((now.value - since.value) / 1000))))
  const slow = computed(() => since.value !== null && now.value - since.value >= slowMs)
  /** 等待列要不要出來：鏈在跑、停在半路、或有一個沒走完的問題 */
  const showBar = computed(() => running.value || paused.value !== null || problem.value !== null)

  function tick(at?: number): void { now.value = at ?? Date.now() }
  function startTimer(): void { if (timer === null) timer = setInterval(() => tick(), 1000) }
  function stopTimer(): void { if (timer !== null) { clearInterval(timer); timer = null } }

  /** 丟掉還在等的那一步：epoch 加一（舊的結果回來都不算）、取消引擎還在跑的鏈、等它放開。放開了回 true */
  async function abandon(): Promise<boolean> {
    epoch++
    playing.value = false
    problem.value = null
    since.value = null
    if (e.busy || paused.value !== null) e.cancelJudging()
    if (e.busy) await until(() => !e.busy, 4000)
    return !e.busy
  }

  function begin(text: string): number {
    playing.value = true
    label.value = text
    since.value = Date.now()
    now.value = since.value
    return epoch
  }
  function end(mine: number): void {
    if (epoch !== mine) return
    playing.value = false
    since.value = null
  }

  /** 輪到別人的時候一步一步走完；不是 applied 就把原因留下來，不靜默（0bj 第 3 點） */
  async function catchUp(mine: number, rules: boolean): Promise<void> {
    redo = { label: '對方的回合', kind: 'partner', exec: async () => ({ status: 'applied' }) } // 對方的回合重來走 catchUp，不用 exec
    await catchUpLoop(mine, rules)
  }
  async function catchUpLoop(mine: number, rules: boolean): Promise<void> {
    for (let i = 0; i < PARTNER_STEPS; i++) {
      if (epoch !== mine) return
      const t = e.scene.turn()
      if (!t || t.turn === t.pc) { problem.value = null; return }
      label.value = '對方的回合'
      since.value = Date.now(); now.value = since.value
      const w = o.wait()
      if (w > 0) await new Promise((res) => setTimeout(res, w))
      if (epoch !== mine) return
      const api = rules ? rulesApi() : null
      const r: StepResult = await (api ? api.next() : e.scene.next())
      if (epoch !== mine) return
      if (r.status !== 'applied') {
        problem.value = { kind: 'partner', text: r.reason ?? TURN_FAIL_TEXT }
        return
      }
      problem.value = null
      o.notices?.(r)
    }
  }

  /** 玩家的一步。畫面先確認過（沒有在走、不是判定中）才呼叫；結果非 applied 的提示在這裡 */
  async function act(input: SceneInput, hooks: { applied?: () => void } = {}): Promise<void> {
    if (playing.value) return
    if (e.judgeWhy) { o.toast(e.judgeWhy, 'warn'); return }
    const exec = (rules: boolean): Promise<StepResult> => { const api = rules ? rulesApi() : null; return api ? api.act(input) : e.scene.act(input) }
    await runStep('你的這一步', 'act', exec, false, hooks)
  }
  async function runStep(text: string, kind: Problem['kind'], exec: (rules: boolean) => Promise<StepResult>, rules: boolean, hooks: { applied?: () => void } = {}): Promise<void> {
    const mine = begin(text)
    redo = { label: text, kind, exec }
    try {
      const r = await exec(rules)
      if (epoch !== mine) return // 停下、重試、改用規則丟掉了這一步：晚到的結果不套用、不提示、不接著走
      o.notices?.(r)
      if (r.status === 'applied') {
        hooks.applied?.()
        if (kind !== 'finish') await catchUp(mine, rules)
      } else if (r.status === 'paused' || r.status === 'failed' || r.status === 'busy' || r.status === 'cancelled') {
        problem.value = { kind, text: r.reason ?? ACT_FAIL_TEXT }
      } else {
        o.toast(r.reason ?? (kind === 'finish' ? '現在停不下來。' : '現在做不了。'), 'warn')
      }
    } finally {
      end(mine)
    }
  }

  /** 開場：輪到對方就先走完 */
  async function opening(): Promise<void> {
    if (playing.value || e.scene.turn() === null) return
    const mine = begin('對方的回合')
    try { await catchUp(mine, false) } finally { end(mine) }
  }

  /** 「停下」：永遠可以按。沒有在等就照常停；在等就丟掉那一步、取消鏈，再照規則收尾（有 byRules 就完全不問 AI） */
  async function stop(): Promise<void> {
    const waiting = playing.value || e.busy || paused.value !== null
    if (!waiting && problem.value === null) {
      if (e.judgeWhy) { o.toast(e.judgeWhy, 'warn'); return }
      await runStep('結束這一場', 'finish', (rules) => finishOf(rules), false)
      return
    }
    if (!(await abandon())) { o.toast('還在取消上一步，請再按一次「停下」。', 'warn'); return }
    await runStep('結束這一場', 'finish', (rules) => finishOf(rules), true)
  }
  /**
   * 收尾。引擎的規則：停下要輪到主角才行。丟掉對方那一步之後還在對方的回合時：
   * - 有只走規則的那一步（byRules）：對方的回合照規則走完，再照規則停下。
   * - 還沒接上（過渡）：用引擎的「被打斷」結束（輪到誰都行；結算照現在的樣子），不再去問會卡住的 AI。
   */
  const finishOf = async (rules: boolean): Promise<StepResult> => {
    const api = rules ? rulesApi() : null
    const theirs = (): boolean => { const t = e.scene.turn(); return !!t && t.turn !== t.pc }
    if (theirs()) {
      if (!api) return rules ? e.scene.finish({ how: 'interrupt' }) : e.scene.finish({ how: 'stop' })
      for (let i = 0; i < PARTNER_STEPS && theirs(); i++) {
        const r = await api.next()
        if (r.status !== 'applied') return r
      }
    }
    return api ? api.finish({ how: 'stop' }) : e.scene.finish({ how: 'stop' })
  }

  /**
   * 重來時接哪一段：對方的回合本來就是；玩家的一步被丟掉時，如果那一步其實已經套用了（不問 AI 的一步來不及取消），現在輪到對方，就接著走對方的，
   * 不再送一次已經做過的行動（引擎會說「還沒輪到你」）。
   */
  const partnerNext = (r: Redo): boolean => {
    if (r.kind === 'partner') return true
    const t = e.scene.turn()
    return r.kind === 'act' && !!t && t.turn !== t.pc
  }

  /** 等太久或沒走完：丟掉重來 */
  async function retry(): Promise<void> {
    const r = redo
    if (!r) return
    if (!(await abandon())) { o.toast('還在取消上一步，請稍等一下再按。', 'warn'); return }
    if (partnerNext(r)) { const mine = begin('對方的回合'); try { await catchUp(mine, false) } finally { end(mine) } return }
    await runStep(r.label, r.kind, r.exec, false)
  }
  /** 改用規則繼續：這一步不問 AI（鏈停在半路用引擎的 useRules；否則丟掉再用只走規則的那一步） */
  async function rules(): Promise<void> {
    const p = paused.value
    if (p) {
      const mine = begin(p.name)
      try {
        const r = await e.useRules(p.id)
        if (epoch !== mine) return
        if (r.status === 'applied') { problem.value = null; await catchUp(mine, false) } else problem.value = { kind: 'act', text: r.reason ?? ACT_FAIL_TEXT }
      } finally { end(mine) }
      return
    }
    const r = redo
    if (!r || !rulesApi()) return
    if (!(await abandon())) { o.toast('還在取消上一步，請稍等一下再按。', 'warn'); return }
    if (partnerNext(r)) { const mine = begin('對方的回合'); try { await catchUp(mine, true) } finally { end(mine) } return }
    await runStep(r.label, r.kind, r.exec, true)
  }

  return { playing, problem, label, secs, slow, canRules, paused, running, waitingFor, showBar, act, opening, stop, retry, rules, tick, startTimer, stopTimer, abandon }
}

/** 等待列的一句話（給畫面與測試共用）：正在等哪一步、等了多久 */
export function waitText(step: string, secs: number): string {
  return `正在等 AI：${step || '這一步'}。已經等了 ${secs} 秒。`
}
