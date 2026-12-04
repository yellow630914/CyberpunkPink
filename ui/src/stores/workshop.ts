import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type { PromptCompare, PromptPreview, PromptProblem, PromptVarsView, Promptset, PreviewView, PromptsCtx, ProblemLevel } from '@engine/src'
import { blankPromptset, checkPrompts, comparePrompts, exportPromptset, mergeNewDefaults, previewProblems, problemCounts, promptVarsView, sanitizePromptset, taskIdOf } from '@engine/src'
import { useEngine } from './engine'
import { useSettings } from './settings'
import type { PromptsetStorage, StoredPromptset } from '../lib/promptStore'
import { defaultPromptsets, freshSetId, freshSetName, readActive, writeActive } from '../lib/promptStore'
import { taskChanged } from '../lib/promptEdit'
import type { Cat, Jump, SetRow, SharedSub } from '../lib/workshopView'
import type { TaskLabel } from '../lib/workshopView'
import { exportFileName, jumpOf, taskLabel, treeGroups, treeKeys } from '../lib/workshopView'

/**
 * AI 工坊的 store（M7-ui-workshop-a；PROMPTS 2.2～2.10）。只編排：提示詞組的內容怎麼寫、預覽、比較、檢查、變數字典全是引擎 studio/prompts 的純函式；
 * 這裡存「現在看哪一頁、哪一個任務」「正在改的草稿」與瀏覽器裡的提示詞組（lib/promptStore.ts，IndexedDB），切換時呼叫引擎的 game.prompts.use（engine.prompts.use）。
 * 草稿不會自己跑進遊戲：按「存下來」才存進瀏覽器並交給引擎；預覽、比較、檢查看的是草稿（改到一半也即時重算）。
 */
export type Top = 'shop' | 'compare' | 'sets'
export type Side = 'preview' | 'vars' | 'check'

/** 預覽的結果：排好的請求，或為什麼排不出來。 */
export type PreviewResult =
  | { ok: true; view: PreviewView & { preview: PromptPreview }; label: string; count: number }
  | { ok: false; why: string }

/** 匯入之後的報告（先跑一次檢查，只提醒）。 */
export interface ImportReport { name: string; notes: string[]; counts: Record<ProblemLevel, number>; hardOff: number }

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const DEFAULT_NAME = '預設組'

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
  let writing: Promise<void> = Promise.resolve()

  const ctx = computed<PromptsCtx>(() => eng.prompts.ctx())
  const defaultsVersion = computed(() => ctx.value.defaults.version)
  const freshBlank = (name: string): Promptset => blankPromptset(name, `defaults@${defaultsVersion.value}`)

  /** 草稿和上次存的樣子不一樣 */
  const dirty = computed(() => !sameJson(draft.value, saved.value))

  /** 記在記憶體裡的清單（畫面立刻看到）並排進寫入佇列；存不了照樣留在記憶體。 */
  function persist(id: string, set: Promptset): Promise<void> {
    const row: StoredPromptset = { id, set: copy(set), savedAt: new Date().toISOString() }
    sets.value = sets.value.some((r) => r.id === id) ? sets.value.map((r) => (r.id === id ? row : r)) : [...sets.value, row]
    writing = writing
      .then(() => storage.put(id, row.set))
      .then(() => { storageNote.value = null })
      .catch(() => { storageNote.value = '這個瀏覽器存不了提示詞組（私密視窗或擋掉了網站資料）：這一次照樣用得到，但關掉頁面就沒了。' })
    return writing
  }
  /** 等寫入做完（測試與匯出前用） */
  const flush = (): Promise<void> => writing
  /** 換存取的地方（測試用記憶體版） */
  function useStorage(s: PromptsetStorage): void {
    storage = s
    storageKind.value = s.kind
    loaded.value = false
  }

  /** 把一組換成「正在用的」：草稿、引擎、設定裡記的名字。 */
  function adopt(id: string, set: Promptset): void {
    activeId.value = id
    saved.value = copy(set)
    draft.value = copy(set)
    notes.value = eng.prompts.use(draft.value)
    resolve.value = {}
    importReport.value = null
    writeActive(id)
    settings.s.promptSet = set.name
  }

  /** 第一次進來：讀瀏覽器裡的提示詞組，接上上次用的那一組（沒有就建一組預設的）。讀不了就留在記憶體。 */
  async function load(): Promise<void> {
    if (loaded.value) return
    let rows: StoredPromptset[] = []
    try { rows = await storage.list() } catch { storageNote.value = '這個瀏覽器讀不到存起來的提示詞組，先用記憶體裡的。' }
    if (rows.length === 0) {
      const first = freshBlank(DEFAULT_NAME)
      rows = [{ id: freshSetId(new Set()), set: first, savedAt: new Date().toISOString() }]
      sets.value = []
      await persist(rows[0]!.id, first)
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
    const id = freshSetId(new Set(sets.value.map((r) => r.id)))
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
    const nid = freshSetId(new Set(sets.value.map((r) => r.id)))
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
    try { await storage.remove(id) } catch { storageNote.value = '這個瀏覽器刪不掉存起來的提示詞組。' }
    if (id === activeId.value) {
      const next = sets.value[0]
      if (next) adopt(next.id, next.set)
    }
    return null
  }

  // ---- 匯入與匯出 ----
  /** 匯入一份 JSON（照原樣用，只清結構）；回傳錯誤，或 null 成功（報告在 importReport）。匯入之後先跑一次檢查，只提醒、不擋、不換回預設。 */
  async function importText(text: string): Promise<string | null> {
    const why = leaveBlock()
    if (why) return why
    let raw: unknown
    try { raw = JSON.parse(text) } catch { return '這不是一份 JSON。' }
    const r = sanitizePromptset(raw)
    r.set.name = freshSetName(names(), r.set.name)
    const id = freshSetId(new Set(sets.value.map((x) => x.id)))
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
  const errorKeys = computed(() => new Set(problems.value.filter((p) => p.level === 'error' && p.task).map((p) => p.task!)))
  const conflictKeys = computed(() => new Set(compare.value.open.filter((r) => r.task).map((r) => r.task!)))

  // ---- 預覽 ----
  const preview = computed<PreviewResult>(() => {
    const key = selected.value
    const task = taskIdOf(key)
    const inputs = eng.prompts.recent(task)
    if (inputs.length === 0) return { ok: false, why: '最近五樓還沒有這個任務跑過的紀錄，沒有輸入可以排。做一次有這個任務的行動（AI 要開著）之後這裡會出現；樣本情境在試跑那張（第 24 張）補。' }
    let firstError = ''
    let fallback: PreviewResult | null = null
    const n = Math.min(inputs.length, 12)
    for (let i = 0; i < n; i++) {
      const at = (pick.value + i) % inputs.length
      const rec = inputs[at]!
      try {
        const view = eng.prompts.preview(task, rec.input, { promptset: draft.value, ...(adult.value ? { adult: true } : {}) })
        const res: PreviewResult = { ok: true, view, label: `第 ${rec.floor} 樓之後的 ${rec.template}／${rec.step}`, count: inputs.length }
        if (view.target === key) return res
        fallback ??= res
      } catch (e) { firstError ||= (e as Error).message }
    }
    if (fallback) return { ok: false, why: `最近的輸入都是別的${key.startsWith('text:') ? '文字槽' : '判讀'}的，沒有「${key}」的。` }
    return { ok: false, why: `這份輸入排不出請求：${firstError || '不合這個任務'}` }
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

  return {
    sets, activeId, saved, draft, notes, dirty, storageKind, storageNote, loaded, importReport, ctx, defaultsVersion,
    load, flush, useStorage, edit, save, revert, leaveBlock, create, duplicate, rename, switchTo, remove, importText, exportText, download,
    top, cat, sub, side, taskKey, focus, adult, pick, chainId, cmpTask, groups, label, selected, selectTask, jump, jumpTo,
    resolve, showUnchanged, compare, choose, applyMerge, problems, counts, changedKeys, errorKeys, conflictKeys, preview, previewProblemList, vars, setRows,
  }
})
