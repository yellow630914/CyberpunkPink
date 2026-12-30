import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import type { AttemptLog, ChainRun, PromptCompare, StImportResult, PromptPreview, PromptProblem, PromptReviewResult, PromptVarsView, Promptset, PreviewView, PromptsCtx, ProblemLevel, TrialResult, TrialSource, UsageRecord, UsageScope } from '@engine/src'
import { ST_LIMITS, USAGE_KEEP_DAYS, applyStImport, blankPromptset, editStEntry, readImported, restoreStEntry, setStEntry, setStImported, checkPrompts, comparePrompts, exportPromptset, mergeNewDefaults, previewProblems, problemCounts, promptVarsView, pruneUsage, sanitizePromptset, summarizeUsage, taskIdOf, usageRecordsOf } from '@engine/src'
import { useEngine } from './engine'
import { useSettings } from './settings'
import type { PromptsetStorage, StoredPromptset } from '../lib/promptStore'
import { defaultPromptsets, freshSetId, freshSetName, readActive, writeActive } from '../lib/promptStore'
import { taskChanged } from '../lib/promptEdit'
import type { Cat, Jump, SetRow, SharedSub } from '../lib/workshopView'
import type { TaskLabel } from '../lib/workshopView'
import { changedCats, exportFileName, jumpOf, jumpOfBlock, taskLabel, treeGroups, treeKeys } from '../lib/workshopView'
import { readShownAll, writeShownAll } from '../lib/shownAll'
import type { UsageStorage } from '../lib/usageStore'
import { defaultUsage } from '../lib/usageStore'
import { baseEntry, findLore, loreRows, withLoreEdit, withLoreName, withNewLore, withoutAddedLore, withoutLoreOverride } from '../lib/loreEdit'
import type { LoreEdit } from '../lib/loreEdit'
import { ST_IMPORT_TIMEOUT_MS, makeStWorker, runStImport } from '../lib/stImport'
import type { StWorkerLike } from '../lib/stImport'
import { configOf } from '../ai/providers'
import { samplesOf } from '../data/prompts/samples'
import { toOutputPreview, toOutputTrial } from '../i18n/outputScript'

/**
 * AI 工坊的 store（M7-ui-workshop-a；PROMPTS 2.2～2.10）。只編排：提示詞組的內容怎麼寫、預覽、比較、檢查、變數字典全是引擎 studio/prompts 的純函式；
 * 這裡存「現在看哪一頁、哪一個任務」「正在改的草稿」與瀏覽器裡的提示詞組（lib/promptStore.ts，IndexedDB），切換時呼叫引擎的 game.prompts.use（engine.prompts.use）。
 * 草稿不會自己跑進遊戲：按「存下來」才存進瀏覽器並交給引擎；預覽、比較、檢查看的是草稿（改到一半也即時重算）。
 */
export type Top = 'shop' | 'compare' | 'sets'
export type Side = 'preview' | 'vars' | 'check'

/** 酒館預設匯入的狀態（M7-ui-st）：還沒開始、執行中、做完（有報告，result.ok 是 false 時只有報告）、失敗（逾時、Worker 出錯、沒有 Worker）。 */
export type StRunState =
  | { phase: 'idle' }
  | { phase: 'running'; file: string }
  | { phase: 'done'; file: string; result: StImportResult }
  | { phase: 'failed'; file: string; kind: 'timeout' | 'error' | 'unsupported'; why: string; ms?: number }

/** 預覽的結果：排好的請求，或為什麼排不出來。 */
export type PreviewResult =
  | { ok: true; view: PreviewView & { preview: PromptPreview }; label: string; count: number; /** 沒有最近的紀錄，用樣本排的 */ sample?: boolean }
  | { ok: false; why: string }

/** 匯入之後的報告（先跑一次檢查，只提醒）。 */
export interface ImportReport { name: string; notes: string[]; counts: Record<ProblemLevel, number>; hardOff: number }

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const DEFAULT_NAME = '預設組'
const UNREAD_NOTE = '這個瀏覽器讀不到存起來的提示詞組，先用記憶體裡的；原本存的不會被蓋掉。'
const UNREAD_SAVE_NOTE = '這個瀏覽器讀不到原本存的提示詞組，為了不蓋掉它們，這一次存不了：照樣用得到，但關掉頁面就沒了。'
/** 用量收集最多同時盯幾條任務鏈（背景的正文可能在下一條鏈開始之後才寫完） */
const TRACK_MAX = 12

export const useWorkshop = defineStore('workshop', () => {
  const eng = useEngine()
  const settings = useSettings()
  let storage: PromptsetStorage = defaultPromptsets()

  // ---- 瀏覽器裡的提示詞組 ----
  const sets = shallowRef<StoredPromptset[]>([])
  const activeId = ref('')
  const saved = shallowRef<Promptset>(blankPromptset(DEFAULT_NAME))
  const draft = shallowRef<Promptset>(blankPromptset(DEFAULT_NAME))
  /** 最近一次交給引擎時，它清理提示詞組丟掉的東西（切換時顯示成提醒） */
  const notes = ref<string[]>([])
  const storageKind = ref<PromptsetStorage['kind']>(storage.kind)
  const storageNote = ref<string | null>(null)
  const loaded = ref(false)
  const importReport = ref<ImportReport | null>(null)
  // 酒館預設的匯入（M7-ui-st）：報告出來之前不動草稿；按「放進這一組」才 applyStImport 進草稿。報告不存（重新整理就沒了）。
  const stAck = ref(false)
  const stRun = shallowRef<StRunState>({ phase: 'idle' })
  /** 展開看全文的那一條（條目 id 或正則 id；一次一條） */
  const stOpen = ref<string | null>(null)
  let stMake: () => StWorkerLike | null = makeStWorker
  let stMs = ST_IMPORT_TIMEOUT_MS
  let stCancelNow: (() => void) | null = null
  /** 第幾次匯入；收掉（取消、換組）時加一，舊的那一次回來的結果就不算 */
  let stGen = 0
  let writing: Promise<void> = Promise.resolve()
  /** 啟動時讀不到瀏覽器裡的提示詞組：這時不可以寫（第一組的 id 固定是 set_1，一寫就蓋掉玩家的） */
  let unread = false
  let memSeq = 0
  /** 新組的 id；讀不到時不知道用過哪些，改用不會撞到的 */
  const newId = (): string => (unread ? `set_mem${Date.now().toString(36)}_${++memSeq}` : freshSetId(new Set(sets.value.map((r) => r.id))))

  const ctx = computed<PromptsCtx>(() => eng.prompts.ctx())
  const defaultsVersion = computed(() => ctx.value.defaults.version)
  const freshBlank = (name: string): Promptset => blankPromptset(name, `defaults@${defaultsVersion.value}`)

  /** 草稿和上次存的樣子不一樣 */
  const dirty = computed(() => !sameJson(draft.value, saved.value))

  const WRITE_NOTE = '這個瀏覽器存不了提示詞組（私密視窗或擋掉了網站資料）：這一次照樣用得到，但關掉頁面就沒了。'
  /** 啟動時沒讀到的話再讀一次；讀到了就把瀏覽器裡的併回清單、把記憶體裡新的寫進去。回傳現在能不能寫（要排在寫入佇列裡叫） */
  async function recover(): Promise<boolean> {
    if (!unread) return true
    let rows: StoredPromptset[]
    try { rows = await storage.list() } catch { return false }
    unread = false
    storageNote.value = null
    // 讀不到時建的那一組空白預設組沒人動過：瀏覽器裡有東西就不留它
    const blank = freshBlank(DEFAULT_NAME)
    const taken = rows.map((r) => r.set.name)
    const mine = sets.value
      .filter((r) => !(rows.length > 0 && sameJson(r.set, blank) && !(r.id === activeId.value && dirty.value)))
      .map((r) => {
        const name = freshSetName(taken, r.set.name)
        taken.push(name)
        return name === r.set.name ? r : { ...r, set: { ...r.set, name } }
      })
    sets.value = [...rows, ...mine]
    const active = mine.find((r) => r.id === activeId.value)
    if (!active) {
      const want = readActive()
      const row = rows.find((r) => r.id === want) ?? rows[0]!
      adopt(row.id, row.set)
    } else {
      saved.value = { ...saved.value, name: active.set.name }
      draft.value = { ...draft.value, name: active.set.name }
      eng.prompts.use(saved.value)
      settings.s.promptSet = active.set.name
      writeActive(active.id)
    }
    for (const r of mine) await storage.put(r.id, r.set)
    return true
  }

  /** 記在記憶體裡的清單（畫面立刻看到）並排進寫入佇列；存不了照樣留在記憶體。 */
  function persist(id: string, set: Promptset): Promise<void> {
    const row: StoredPromptset = { id, set: copy(set), savedAt: new Date().toISOString() }
    sets.value = sets.value.some((r) => r.id === id) ? sets.value.map((r) => (r.id === id ? row : r)) : [...sets.value, row]
    writing = writing
      .then(async () => {
        if (unread) {
          // 讀到了的話 recover 已經把記憶體裡新的（含這一組）寫進去
          if (!(await recover())) storageNote.value = UNREAD_SAVE_NOTE
          return
        }
        await storage.put(id, row.set)
        storageNote.value = null
      })
      .catch(() => { storageNote.value = WRITE_NOTE })
    return writing
  }
  /** 等寫入做完（測試與匯出前用） */
  const flush = (): Promise<void> => writing
  /** 換存取的地方（測試用記憶體版） */
  function useStorage(s: PromptsetStorage): void {
    storage = s
    storageKind.value = s.kind
    loaded.value = false
    unread = false
  }

  /** 把一組換成「正在用的」：草稿、引擎、設定裡記的名字。 */
  function adopt(id: string, set: Promptset): void {
    activeId.value = id
    saved.value = copy(set)
    draft.value = copy(set)
    notes.value = eng.prompts.use(draft.value)
    resolve.value = {}
    importReport.value = null
    // 換組時還在跑的匯入收掉：它的報告是要放進原本那一組的
    stStop()
    stRun.value = { phase: 'idle' }
    if (!unread) writeActive(id)
    settings.s.promptSet = set.name
  }

  /** 第一次進來：讀瀏覽器裡的提示詞組，接上上次用的那一組（沒有就建一組預設的）。讀不了就留在記憶體、不寫，之後再進來時重讀。 */
  async function load(): Promise<void> {
    if (loaded.value) {
      if (unread) await (writing = writing.then(async () => { await recover() }).catch(() => { storageNote.value = WRITE_NOTE }))
      return
    }
    let rows: StoredPromptset[] = []
    try { rows = await storage.list() } catch { unread = true; storageNote.value = UNREAD_NOTE }
    if (rows.length === 0) {
      const first = freshBlank(DEFAULT_NAME)
      sets.value = []
      rows = [{ id: newId(), set: first, savedAt: new Date().toISOString() }]
      if (unread) sets.value = rows
      else await persist(rows[0]!.id, first)
    } else sets.value = rows
    const want = readActive()
    const row = rows.find((r) => r.id === want) ?? rows[0]!
    adopt(row.id, row.set)
    loaded.value = true
  }

  // ---- 草稿的編輯 ----
  function edit(fn: (s: Promptset) => Promptset): void {
    draft.value = fn(draft.value)
  }
  /** 存下來：存進瀏覽器，交給引擎。 */
  function save(): void {
    saved.value = copy(draft.value)
    notes.value = eng.prompts.use(saved.value)
    settings.s.promptSet = saved.value.name
    void persist(activeId.value, saved.value)
  }
  /** 還原：草稿回到上次存的樣子。 */
  function revert(): void {
    draft.value = copy(saved.value)
    resolve.value = {}
  }

  // ---- 新增、複製、改名、切換、刪除 ----
  /** 切換、新增前要先處理草稿：有沒存的改動就不讓走（原因給畫面）。 */
  const leaveBlock = (): string | null => (dirty.value ? '這一組有還沒存下來的改動：先按「存下來」，或按「還原」放掉它們。' : null)
  const names = (): string[] => sets.value.map((r) => (r.id === activeId.value ? saved.value.name : r.set.name))

  async function create(name = '新的提示詞組'): Promise<string | null> {
    const why = leaveBlock()
    if (why) return why
    const id = newId()
    const set = freshBlank(freshSetName(names(), name))
    await persist(id, set)
    adopt(id, set)
    return null
  }
  async function duplicate(id: string): Promise<string | null> {
    const why = leaveBlock()
    if (why) return why
    const src = sets.value.find((r) => r.id === id)
    if (!src) return '找不到這一組。'
    const nid = newId()
    const set = copy(src.set)
    set.name = freshSetName(names(), `${src.set.name} 的複本`)
    await persist(nid, set)
    adopt(nid, set)
    return null
  }
  async function rename(id: string, name: string): Promise<string | null> {
    const next = name.trim().slice(0, 80)
    if (!next) return '名字不能是空的。'
    const row = sets.value.find((r) => r.id === id)
    if (!row) return '找不到這一組。'
    if (names().some((n, i) => n === next && sets.value[i]!.id !== id)) return '已經有同名的提示詞組了。'
    if (id === activeId.value) {
      saved.value = { ...copy(saved.value), name: next }
      draft.value = { ...copy(draft.value), name: next }
      settings.s.promptSet = next
      eng.prompts.use(saved.value)
      await persist(id, saved.value)
    } else await persist(id, { ...copy(row.set), name: next })
    return null
  }
  function switchTo(id: string): string | null {
    if (id === activeId.value) return null
    const why = leaveBlock()
    if (why) return why
    const row = sets.value.find((r) => r.id === id)
    if (!row) return '找不到這一組。'
    adopt(row.id, row.set)
    return null
  }
  async function remove(id: string): Promise<string | null> {
    if (sets.value.length <= 1) return '至少要留一組。'
    if (id === activeId.value) {
      const why = leaveBlock()
      if (why) return why
    }
    sets.value = sets.value.filter((r) => r.id !== id)
    // 讀不到時清單裡的都只在記憶體裡，瀏覽器裡的一筆都不碰
    try { if (!unread) await storage.remove(id) } catch { storageNote.value = '這個瀏覽器刪不掉存起來的提示詞組。' }
    if (id === activeId.value) {
      const next = sets.value[0]
      if (next) adopt(next.id, next.set)
    }
    return null
  }

  /** 被沒存的改動擋下來、正在問的那一件事（存下來再換／丟掉／留著） */
  const pendingLeave = shallowRef<(() => Promise<string | null>) | null>(null)
  /** 做一件會換組的事：有沒存的改動就先問（回 'asked'），其餘照它自己的結果（原因，或 null 成功） */
  async function attempt(fn: () => Promise<string | null>): Promise<string | null> {
    pendingLeave.value = null
    const why = await fn()
    if (why === null || why !== leaveBlock()) return why
    pendingLeave.value = fn
    return 'asked'
  }
  async function leaveWith(how: 'save' | 'drop' | 'keep'): Promise<string | null> {
    const fn = pendingLeave.value
    pendingLeave.value = null
    if (!fn || how === 'keep') return null
    if (how === 'save') save()
    else revert()
    return fn()
  }

  // ---- 匯入與匯出 ----
  /** 匯入一份 JSON（照原樣用，只清結構）；回傳錯誤，或 null 成功（報告在 importReport）。匯入之後先跑一次檢查，只提醒、不擋、不換回預設。 */
  async function importText(text: string): Promise<string | null> {
    let raw: unknown
    try { raw = JSON.parse(text) } catch { return '這不是一份 JSON。' }
    const why = leaveBlock()
    if (why) return why
    const r = sanitizePromptset(raw)
    r.set.name = freshSetName(names(), r.set.name)
    const id = newId()
    await persist(id, r.set)
    adopt(id, r.set)
    const problems = checkPrompts(ctx.value, draft.value)
    importReport.value = { name: r.set.name, notes: [...r.notes], counts: problemCounts(problems), hardOff: problems.filter((p) => p.code === 'hard_off').length }
    return null
  }
  /** 匯出（金鑰與私人網址拿掉；正在用的那一組匯出的是現在畫面上的樣子）。 */
  function exportText(id: string = activeId.value): string | null {
    const set = id === activeId.value ? draft.value : sets.value.find((r) => r.id === id)?.set
    return set ? JSON.stringify(exportPromptset(set), null, 2) : null
  }
  function download(id: string = activeId.value): void {
    const text = exportText(id)
    if (text === null || typeof document === 'undefined') return
    const name = id === activeId.value ? draft.value.name : sets.value.find((r) => r.id === id)?.set.name ?? 'promptset'
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = exportFileName(name)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  // ---- 看哪裡 ----
  const top = ref<Top>('shop')
  const cat = ref<Cat>('task')
  const sub = ref<SharedSub>('hard')
  const side = ref<Side>('preview')
  const taskKey = ref('narrate')
  /** 要捲到的那一段（DOM id）；畫面捲過去之後清掉 */
  const focus = ref<string | null>(null)
  const adult = ref(false)
  const pick = ref(0)
  /** 任務鏈分頁選的鏈（引擎的鏈 id；沒選是第一條） */
  const chainId = ref('')
  /** 和預設比較只看這一個任務（提示詞組的鍵；空的是全部） */
  const cmpTask = ref('')

  /** 左欄的「進階」與「模型與路由」的全部任務：打開過就記在這個瀏覽器 */
  const advanced = ref(readShownAll('workshop'))
  const routeAll = ref(readShownAll('workshop.route'))
  function setAdvanced(on: boolean): void { advanced.value = on; writeShownAll('workshop', on) }
  function setRouteAll(on: boolean): void { routeAll.value = on; writeShownAll('workshop.route', on) }
  const taskQuery = ref('')

  const groups = computed(() => treeGroups(ctx.value))
  /** 一個鍵（任務 id、`text:<槽>`、`intent:<id>`）的名字與分組：引擎給的（PromptsCtx.targets） */
  const label = (key: string): TaskLabel => taskLabel(ctx.value, key)
  /** 現在選的鍵不在樹上（任務被拿掉、開了別的世界）就退到第一個 */
  const selected = computed(() => {
    const keys = treeKeys(ctx.value)
    return keys.includes(taskKey.value) ? taskKey.value : keys[0] ?? taskKey.value
  })
  function selectTask(key: string): void {
    taskKey.value = key
    cat.value = 'task'
    pick.value = 0
  }
  function jump(j: Jump): void {
    if (j.cat === 'compare') { top.value = 'compare'; return }
    top.value = 'shop'
    cat.value = j.cat
    if (j.key) { taskKey.value = j.key; pick.value = 0 }
    if (j.sub) sub.value = j.sub
    if (j.side) side.value = j.side
    if (j.focus) focus.value = j.focus
  }
  /** 檢查的一條點下去：跳到那一段。 */
  const jumpTo = (p: Pick<PromptProblem, 'task' | 'section' | 'path'>): void => jump(jumpOf(p, draft.value, ctx.value))

  // ---- 比較 ----
  /** 衝突逐列的選擇（鍵是比較列的 key） */
  const resolve = ref<Record<string, 'mine' | 'theirs'>>({})
  const showUnchanged = ref(false)
  const compare = computed<PromptCompare>(() => comparePrompts(ctx.value, draft.value, resolve.value))
  function choose(key: string, to: 'mine' | 'theirs'): void { resolve.value = { ...resolve.value, [key]: to } }
  /** 套用新預設、保留我的：照逐列的選擇合併進草稿（還沒選的衝突保留我的）。 */
  function applyMerge(): { applied: number; open: number } {
    const r = mergeNewDefaults(ctx.value, draft.value, resolve.value)
    draft.value = r.set
    resolve.value = {}
    return { applied: r.applied.length, open: r.open.length }
  }

  // ---- 檢查 ----
  const problems = computed<PromptProblem[]>(() => checkPrompts(ctx.value, draft.value))
  const counts = computed(() => problemCounts(problems.value))
  /** 有改過的鍵、有錯的鍵、有沒處理的衝突的鍵（樹上的點） */
  const changedKeys = computed(() => new Set(Object.keys(draft.value.tasks).filter((k) => taskChanged(draft.value, k))))
  const changedCat = computed(() => changedCats(draft.value))
  const errorKeys = computed(() => new Set(problems.value.filter((p) => p.level === 'error' && p.task).map((p) => p.task!)))
  const conflictKeys = computed(() => new Set(compare.value.open.filter((r) => r.task).map((r) => r.task!)))

  // ---- 預覽 ----
  // 顯示實際送出的內容（0ks-engine）：AI 的輸出語言是簡體時，每一塊與請求照服務商那一層的轉法（i18n/outputScript.ts）轉成簡體
  interface PreviewInput { input: unknown; label: string; source?: { task: string; chain: string; step: string } }
  function previewFrom(key: string, inputs: readonly PreviewInput[]): PreviewResult {
    const task = taskIdOf(key)
    const lang = settings.s.language
    let firstError = ''
    let other = false
    const n = Math.min(inputs.length, 12)
    for (let i = 0; i < n; i++) {
      const it = inputs[(pick.value + i) % inputs.length]!
      try {
        const view = toOutputPreview(eng.prompts.preview(task, it.input, { promptset: draft.value, ...(adult.value ? { adult: true } : {}) }, it.source), lang)
        if (view.target === key) return { ok: true, view, label: it.label, count: inputs.length }
        other = true
      } catch (e) { firstError ||= (e as Error).message }
    }
    if (other) return { ok: false, why: `最近的紀錄都是別的${key.startsWith('text:') ? '文字槽' : '判讀'}的，沒有「${label(key).name}」的。` }
    return { ok: false, why: `這份輸入排不出請求：${firstError || '不合這個任務'}` }
  }
  /** 先用最近五樓的紀錄；沒有這個任務的，就用樣本（和試跑同一份），標明是樣本 */
  const preview = computed<PreviewResult>(() => {
    const key = selected.value
    const task = taskIdOf(key)
    const names = new Map(eng.prompts.chains().map((t) => [t.chain, t.name] as const))
    const recent = eng.prompts.recent(task).map((rec): PreviewInput => ({ input: rec.input, label: `第 ${rec.floor} 樓之後的「${names.get(rec.template) ?? rec.template}」`, source: { task, chain: rec.chain, step: rec.step } }))
    const real = recent.length > 0 ? previewFrom(key, recent) : null
    if (real?.ok) return real
    const samples = samplesOf(task).map((x): PreviewInput => ({ input: x.input, label: x.name }))
    const sample = samples.length > 0 ? previewFrom(key, samples) : null
    if (sample?.ok) return { ...sample, sample: true }
    return real ?? { ok: false, why: '最近沒有做過用到它的行動，也沒有樣本，排不出預覽。' }
  })
  /** 預覽看得出來的問題（預算超出） */
  const previewProblemList = computed<PromptProblem[]>(() => (preview.value.ok ? previewProblems(preview.value.view) : []))

  // ---- 變數字典 ----
  const vars = computed<PromptVarsView>(() => promptVarsView(ctx.value, {
    task: selected.value, set: draft.value, ...(preview.value.ok ? { values: preview.value.view.preview.composed.vars } : {}),
  }))

  // ---- 提示詞組清單 ----
  const setRows = computed<SetRow[]>(() => sets.value.map((r) => {
    const set = r.id === activeId.value ? draft.value : r.set
    const c = comparePrompts(ctx.value, set)
    return { id: r.id, name: set.name, basedOn: set.basedOn ?? '', changed: c.counts.player + c.counts.both, active: r.id === activeId.value, savedAt: r.savedAt }
  }))

  // =====================================================================================================================
  // M7-ui-workshop-b：試跑、用量、請 AI 看一下、世界書。規則（試跑怎麼跑、用量怎麼彙整、建議怎麼找、條目的狀態）全是 studio/prompts 與世界書功能的；這裡只存「選了什麼、結果是什麼」。
  // =====================================================================================================================

  /** 一次嘗試用的是哪個來源：照「服務商/模型」對設定裡的來源名字（對不上就顯示原樣）。 */
  const sourceNameOf = (log: AttemptLog): string => {
    const hit = eng.aiSources.find((src) => `${src.provider}/${configOf(src)?.model ?? ''}` === log.model)
    return hit ? hit.name : log.model
  }

  // ---- 用量（PROMPTS 2.11）：每次請求一筆，存在瀏覽器（IndexedDB），和存檔分開；保留 30 天 ----
  let usageStorage: UsageStorage = defaultUsage()
  const usage = shallowRef<UsageRecord[]>([])
  const usageLoaded = ref(false)
  const usageNote = ref<string | null>(null)
  const usageScope = ref<UsageScope>('save')
  const usageNow = ref(Date.now())
  let usageWriting: Promise<void> = Promise.resolve()
  const seenAttempts = new Set<string>()
  /** 換存取的地方（測試用記憶體版） */
  function useUsageStorage(st: UsageStorage): void {
    usageStorage = st
    usageLoaded.value = false
  }
  const guardUsage = (p: Promise<void>): Promise<void> => p.then(() => { usageNote.value = null }).catch(() => { usageNote.value = '這個瀏覽器存不了用量紀錄（私密視窗或擋掉了網站資料）：這一次的統計照樣看得到，關掉頁面就沒了。' })
  /** 第一次進來：讀紀錄、修掉超過 30 天的。 */
  async function loadUsage(): Promise<void> {
    if (usageLoaded.value) return
    usageNow.value = Date.now()
    try {
      const rows = await usageStorage.list()
      const kept = pruneUsage(rows, usageNow.value)
      usage.value = kept
      if (kept.length !== rows.length) await guardUsage(usageStorage.replace(kept))
    } catch { usageNote.value = '這個瀏覽器讀不到用量紀錄，先從這一次開始記。' }
    usageLoaded.value = true
  }
  /** 加幾筆（試跑與請 AI 看一下回來的，或任務鏈收集來的）。 */
  function addUsage(rows: readonly UsageRecord[]): void {
    if (rows.length === 0) return
    usageNow.value = Date.now()
    usage.value = pruneUsage([...usage.value, ...rows], usageNow.value)
    usageWriting = usageWriting.then(() => guardUsage(usageStorage.add(rows)))
  }
  const flushUsage = (): Promise<void> => usageWriting
  /** 盯著的任務鏈：背景寫的正文在套用之後才寫完、取消的判定會從 lastRun 拿掉，所以看到一條就留著它 */
  const tracked: Array<{ run: ChainRun; save: string }> = []
  function track(): void {
    const last = eng.prompts.lastRun()
    for (const run of [...(last ? [last] : []), ...eng.prompts.writingRuns()]) if (!tracked.some((t) => t.run === run)) tracked.push({ run, save: eng.prompts.saveId() })
  }
  /** 盯著的任務鏈裡還沒記過的請求，轉成紀錄（引擎的 usageRecordsOf）：每一次請求一筆，取消的也照實記 */
  function collectRun(): void {
    track()
    const fresh: UsageRecord[] = []
    for (const { run, save } of tracked) {
      for (const st of run.steps) {
        if (st.kind !== 'ai' || !st.task || !st.attempts || st.attempts.length === 0) continue
        if (st.status !== 'done' && st.status !== 'fallback' && st.status !== 'failed') continue
        const keys = st.attempts.map((a) => `${run.id}:${st.id}:${a.n}:${a.start}`)
        if (keys.every((k) => seenAttempts.has(k))) continue
        const recs = usageRecordsOf(st.task, { status: st.status, attempts: st.attempts, clamps: st.clamps ?? [] }, { save, source: sourceNameOf, at: Date.now() })
        st.attempts.forEach((a, i) => {
          if (seenAttempts.has(keys[i]!)) return
          seenAttempts.add(keys[i]!)
          // 還沒送出就取消（排隊或等重試的時候）：沒有請求，不算一筆
          if (a.error?.kind === 'cancel' && a.start <= 0) return
          fresh.push(recs[i]!)
        })
      }
    }
    while (tracked.length > TRACK_MAX) {
      const i = tracked.findIndex((t) => t.run.status !== 'running' && t.run.textStatus !== 'writing')
      if (i < 0) break
      tracked.splice(i, 1)
    }
    addUsage(fresh)
  }
  // 生圖的預處理與分鏡不走任務鏈：它們每跑一次也記進用量帳（立繪的預處理、紀錄插圖的分鏡都算；0ip-I）
  eng.images.onUsage((u) => {
    if (!u.outcome || u.outcome.attempts.length === 0) return
    addUsage(usageRecordsOf(u.task, u.outcome, { save: eng.prompts.saveId(), source: sourceNameOf, at: Date.now() }))
  })
  // 重寫與續寫正文、開場白、文字槽、判讀、填表也不走任務鏈的步驟：引擎每跑完一次交一份（和上面收的不重疊）
  eng.prompts.onAsked((u) => addUsage(usageRecordsOf(u.task, u.outcome, { save: u.run, source: sourceNameOf, at: Date.now() })))
  // 任務鏈開始、判定中、跑完（busy）、背景正文有進展或寫完（liveTexts、state）都收一次；這個 store 在 App 啟動時就建好，工坊沒打開也在收
  watch([() => eng.busy, () => eng.judging, () => eng.liveTexts, () => eng.state], () => collectRun())
  const usageSummary = computed(() => summarizeUsage(usage.value, {
    scope: usageScope.value, save: eng.prompts.saveId(), now: usageNow.value, trial: 'split', utcOffsetMin: -new Date().getTimezoneOffset(),
  }))
  function setUsageScope(v: UsageScope): void { usageNow.value = Date.now(); usageScope.value = v }

  /** 取消的照實記（W4）；還沒送出就取消的沒有開始時間，不算一筆（和任務鏈的 collectRun 同一條） */
  const sentRecords = (rows: readonly UsageRecord[]): UsageRecord[] => rows.filter((r) => !(r.error === 'cancel' && r.at <= 0))

  // ---- 試跑（PROMPTS 2.8）：用編輯中的提示詞組（草稿）重跑一次；不改遊戲狀態；可以取消 ----
  const trialPick = ref('')
  const trialState = shallowRef<{ running: boolean; task: string; result: TrialResult | null }>({ running: false, task: '', result: null })
  let trialAbort: AbortController | null = null
  /** 這個任務可以重跑的輸入：最近五樓裡跑過的，加樣本情境。 */
  const trialSourceList = (task: string): TrialSource[] => eng.prompts.trialSources(task, samplesOf(task))
  async function runTrialNow(source: TrialSource): Promise<TrialResult | null> {
    if (trialState.value.running) return null
    trialAbort = new AbortController()
    trialState.value = { running: true, task: source.task, result: null }
    // 送出時的輸出語言（服務商那一層照它轉）：「這一次送的請求」照同一個寫法顯示（0ks-engine）
    const lang = settings.s.language
    try {
      const r = await eng.prompts.runTrial(source, { promptset: draft.value, signal: trialAbort.signal, save: eng.prompts.saveId(), sourceName: sourceNameOf })
      trialState.value = { running: false, task: source.task, result: toOutputTrial(r, lang) }
      addUsage(sentRecords(r.records))
      return r
    } finally {
      trialAbort = null
      if (trialState.value.running) trialState.value = { running: false, task: source.task, result: null }
    }
  }
  function cancelTrial(): void { trialAbort?.abort() }
  function clearTrial(): void { if (!trialState.value.running) trialState.value = { running: false, task: '', result: null } }

  // ---- 請 AI 看一下（PROMPTS 2.10）：只建議，不擋、不改 ----
  const reviewState = shallowRef<{ running: boolean; result: PromptReviewResult | null }>({ running: false, result: null })
  let reviewAbort: AbortController | null = null
  async function runReviewNow(): Promise<PromptReviewResult | null> {
    if (reviewState.value.running) return null
    reviewAbort = new AbortController()
    reviewState.value = { running: true, result: null }
    try {
      const r = await eng.prompts.review({ promptset: draft.value, signal: reviewAbort.signal, save: eng.prompts.saveId(), sourceName: sourceNameOf })
      reviewState.value = { running: false, result: r }
      addUsage(sentRecords(r.records))
      return r
    } finally {
      reviewAbort = null
      if (reviewState.value.running) reviewState.value = { running: false, result: null }
    }
  }
  function cancelReview(): void { reviewAbort?.abort() }
  /** 建議指到的那一塊：跳過去。 */
  const jumpBlock = (block: string): void => jump(jumpOfBlock(block))

  // ---- 世界書（PROMPTS 第 9 節）：世界裡的 lore_entry 加上這一組提示詞的 overrides／added ----
  const loreSelId = ref('')
  const loreTask = ref('narrate')
  const loreAdult = ref(false)
  const loreBase = computed(() => { void eng.state; return eng.prompts.loreEntries() })
  const loreList = computed(() => loreRows(loreBase.value, draft.value))
  const loreSel = computed(() => loreList.value.find((r) => r.id === loreSelId.value) ?? null)
  const loreQuery = ref('')
  /** 只看這一組改過、新增的 */
  const loreMine = ref(false)
  const loreShown = computed(() => findLore(loreList.value, loreQuery.value).filter((r) => !loreMine.value || r.changed || r.origin === 'added' || r.id === loreSelId.value))
  /** 預覽時每一條的狀態與字數、預算：用這個任務最近的輸入或樣本排一份請求（引擎的預覽）。 */
  const lorePreview = computed<PreviewResult>(() => {
    const task = loreTask.value
    const inputs: Array<{ input: unknown; label: string; source?: { task: string; chain: string; step: string } }> = [...eng.prompts.recent(task).map((r) => ({ input: r.input, label: `第 ${r.floor} 樓之後的 ${r.template}／${r.step}`, source: { task, chain: r.chain, step: r.step } })), ...samplesOf(task).map((x) => ({ input: x.input, label: `樣本：${x.name}` }))]
    let why = ''
    for (const it of inputs) {
      try {
        const view = eng.prompts.preview(task, it.input, { promptset: draft.value, ...(loreAdult.value ? { adult: true } : {}) }, it.source)
        return { ok: true, view, label: it.label, count: inputs.length }
      } catch (e) { why ||= (e as Error).message }
    }
    return { ok: false, why: inputs.length === 0 ? `「${label(task).name}」最近沒有跑過、也沒有樣本，排不出請求，條目的狀態先不顯示。` : `這份輸入排不出請求：${why}` }
  })
  function editLore(id: string, e: LoreEdit): void { edit((st) => withLoreEdit(st, loreBase.value, id, e)) }
  function renameLore(id: string, name: string): void { edit((st) => withLoreName(st, id, name)) }
  function addLore(): void {
    const r = withNewLore(draft.value, loreBase.value)
    draft.value = r.set
    loreQuery.value = ''
    loreSelId.value = r.id
    focus.value = `lore-${r.id}`
  }
  /** 世界裡的條目：恢復成世界包的樣子；新增的條目：刪掉。 */
  function resetLore(id: string): void {
    const row = loreList.value.find((r) => r.id === id)
    if (!row) return
    edit((st) => (row.origin === 'world' ? withoutLoreOverride(st, row.uid, id) : withoutAddedLore(st, id)))
    if (row.origin === 'added') loreSelId.value = ''
  }
  const loreBaseOf = (id: string) => baseEntry(loreBase.value, id)

  // =====================================================================================================================
  // M7-ui-st：酒館預設與世界書的匯入。規則全是引擎的（importSt 在 Worker 裡跑、applyStImport、setStEntry、setStImported）；這裡只存「跑到哪、報告是什麼」。
  // =====================================================================================================================

  /** 換開 Worker 的工廠與時限（測試用假的；回 null 是這個環境不能開） */
  function useStWorker(make: () => StWorkerLike | null, ms = ST_IMPORT_TIMEOUT_MS): void { stMake = make; stMs = ms }
  /** 檔案太大就不讀進記憶體：上限是引擎的 ST_LIMITS.fileBytes。回原因，或 null。 */
  function stTooBig(bytes: number): string | null {
    return bytes > ST_LIMITS.fileBytes ? `這個檔案有 ${(bytes / 1048576).toFixed(1)} MB，超過 ${Math.round(ST_LIMITS.fileBytes / 1048576)} MB 的上限，沒有讀取。` : null
  }
  /** 匯入一份檔（在 Worker 裡跑、有逾時）。做完是報告，不動草稿。 */
  async function stImportFile(file: string, text: string): Promise<void> {
    if (stRun.value.phase === 'running') return
    const gen = ++stGen
    stOpen.value = null
    stRun.value = { phase: 'running', file }
    const run = await runStImport({ file, text, at: new Date().toISOString() }, { make: stMake, timeoutMs: stMs, onCancel: (c) => { stCancelNow = c } })
    // 已經收掉（取消、換組）：畫面與「取消」現在是別人的，什麼都不動
    if (gen !== stGen) return
    stCancelNow = null
    if (run.kind === 'ok') stRun.value = { phase: 'done', file, result: run.result }
    else if (run.kind === 'timeout') stRun.value = { phase: 'failed', file, kind: 'timeout', ms: run.ms, why: `超過 ${Math.round(run.ms / 1000)} 秒沒有完成，已經中止；檔案可能太大或太複雜。沒有任何東西放進提示詞組。` }
    else if (run.kind === 'unsupported') stRun.value = { phase: 'failed', file, kind: 'unsupported', why: '這個瀏覽器不能在背景匯入。沒有任何東西放進提示詞組。' }
    else stRun.value = { phase: 'failed', file, kind: 'error', why: `匯入出錯了：${run.why}。沒有任何東西放進提示詞組。` }
  }
  /** 收掉正在跑的匯入（沒有就什麼都不做） */
  function stStop(): void {
    stGen++
    const cancel = stCancelNow
    stCancelNow = null
    cancel?.()
  }
  /** 執行中取消：Worker 收掉、回到開始的樣子。 */
  function stCancel(): void {
    if (stRun.value.phase !== 'running') return
    stStop()
    stRun.value = { phase: 'idle' }
  }
  /** 把報告收起來（條目清單還在）。 */
  function stDismiss(): void { if (stRun.value.phase !== 'running') stRun.value = { phase: 'idle' } }
  /** 放進這一組（草稿；按「存下來」才生效）。回 replaced：這一組原本匯入的名字（會被換掉）。 */
  function stApply(): { ok: boolean; replaced: string | null } {
    const run = stRun.value
    if (run.phase !== 'done' || !run.result.ok) return { ok: false, replaced: null }
    const old = run.result.block ? readImported(draft.value.imported)?.name ?? null : null
    draft.value = applyStImport(draft.value, run.result, { on: true })
    return { ok: true, replaced: old }
  }
  /** 一條的開關（radio 由引擎關掉同組其他條） */
  function stEntry(id: string, on: boolean): void { draft.value = setStEntry(draft.value, id, on) }
  /** 改一條的文字（引擎的 editStEntry：只擋格式，不看內容）。回 null 是改好了，否則是沒改的原因 */
  function stText(id: string, text: string): string | null {
    const r = editStEntry(draft.value, id, text)
    if (!r.ok) return r.reason
    draft.value = r.set
    return null
  }
  /** 一條還原成匯入的原文 */
  function stRestore(id: string): void { draft.value = restoreStEntry(draft.value, id) }
  /** 整份的開關 */
  function stOn(on: boolean): void { draft.value = setStImported(draft.value, on) }

  return {
    sets, activeId, saved, draft, notes, dirty, storageKind, storageNote, loaded, importReport, ctx, defaultsVersion,
    load, flush, useStorage, edit, save, revert, leaveBlock, create, duplicate, rename, switchTo, remove, importText, exportText, download, pendingLeave, attempt, leaveWith,
    top, cat, sub, side, taskKey, focus, adult, pick, chainId, cmpTask, advanced, routeAll, setAdvanced, setRouteAll, taskQuery, changedCat, groups, label, selected, selectTask, jump, jumpTo,
    resolve, showUnchanged, compare, choose, applyMerge, problems, counts, changedKeys, errorKeys, conflictKeys, preview, previewProblemList, vars, setRows,
    sourceNameOf, usage, usageLoaded, usageNote, usageScope, usageSummary, USAGE_KEEP_DAYS, useUsageStorage, loadUsage, addUsage, flushUsage, collectRun, setUsageScope,
    trialPick, trialState, trialSourceList, runTrialNow, cancelTrial, clearTrial,
    reviewState, runReviewNow, cancelReview, jumpBlock,
    stAck, stRun, stOpen, useStWorker, stTooBig, stImportFile, stCancel, stDismiss, stApply, stEntry, stText, stRestore, stOn,
    loreSelId, loreTask, loreAdult, loreBase, loreList, loreSel, loreQuery, loreMine, loreShown, lorePreview, editLore, renameLore, addLore, resetLore, loreBaseOf,
  }
})
