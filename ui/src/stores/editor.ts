import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import type { SeriesListRow, SeriesMembers, SeriesFlags, ContentEntry, WorldPack, WorldContext, WorldView, WorldProblem, EntryCheck, ListItem, ListPage, CategoryTab, KindTab, FormModel, FieldTable, SearchHit, PathKey, FieldChange, UsageIndex, EntryUsage, WorldCheck, Category, ExportResult, ImportResult, QuestDesign, DesignerForm, UsageRecord } from '@engine/src'
import {
  buildView, buildUsage, changeSteps, questPrefixes, regroupInPack, regroupQuest, renameQuest, replaceQuest, checkEntryQuick, checkWorld, copyEntry, diffEntries, dropEntry, editStep, emptyPack, entryCheckOf, exportPack, findEntry, formModel, listEntries, nameKeyOf, newEntry, parsePackJson, pathText, problemsOf, putEntry,
  revertField, sameJson, emptyDesignerForm, packDraft, unpackDraft, searchWorld, listSeries, seriesMembers, seriesFlags, exportSeries, tabCounts, takenIds, textIndexOf, titleOf, usageOf, valueAt, withValue, winnerOf, PAGE_SIZE,
} from '@engine/src'
import type { GroupBy } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { FIELD_TABLES } from '@engine/data/schemas'
import { BASE_PACK, CORE_PACK, RULES_PACK } from '@engine/data'
import { FORMAL_BASE } from '../data/formal'
import { textKey } from '../i18n/script'
import type { PackStorage, StoredPack } from '../lib/packStore'
import { defaultStorage, freshPackId, readPrefs, writePrefs } from '../lib/packStore'
import type { DesignStorage } from '../lib/designStore'
import { defaultDesigns } from '../lib/designStore'
import { pathLabel } from '../lib/fieldPath'
import { readShownAll, writeShownAll } from '../lib/shownAll'
import { selectorOptions as selectorOptionsOf, statusTagsOf } from '../lib/statusTags'

/**
 * 世界編輯器的 store（M7-ui-editor；UI 15.2）。只編排：資料、檢查、用在哪、搜尋、差異、存、還原、複製、新增全是引擎 studio 的純函式；
 * 這裡存「現在看哪一頁、哪一筆、草稿」與玩家的包：包存在瀏覽器（lib/packStore.ts，IndexedDB；M7-ui-editor-io），可以建新、改名、刪除、切換正在編的、匯入、匯出。
 * 包對不對、怎麼匯入匯出、怎麼檢查都是引擎的（parsePackJson、exportPack、checkWorld）。
 */
/** 第一次進來、瀏覽器裡還沒有任何包時的預設包 id（之後的包的 id 是 freshPackId 做的） */
export const PLAYER_PACK_ID = 'mine'
/** 沒有欄位表的種類（D9「之後」）歸在這一個假的大類，只給 JSON 檢視。 */
export const LATER = 'later'
export type TabCategory = Category | typeof LATER
export type ScopeId = 'all' | 'pack' | 'errors'
export interface Sel { kind: string; id: string }

/** 內建的包的 id（編輯器疊的規則包與基本世界、遊戲疊的核心包）：玩家的包不能用，撞到的存的時候換 id */
const RESERVED = new Set<string>([RULES_PACK.id, BASE_PACK.id, CORE_PACK.id])
/** 清單上的一列（瀏覽器裡存的包） */
export interface PackRowInfo { id: string; name: string; version: number; entries: number; savedAt: string }
const countOf = (p: WorldPack): number => Object.values(p.content ?? {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0) + Object.values(p.remove ?? {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0)
const rowOf = (s: StoredPack): PackRowInfo => ({ id: s.id, name: s.pack.name, version: s.pack.version, entries: countOf(s.pack), savedAt: s.savedAt })

/** 編輯器的內建世界：規則包與正式基本世界（和開新局預設載的一樣：engine/packs/base/pack.json）；清單上這兩包的筆是「內建」，玩家的包只能覆寫。 */
const BUILTIN: WorldPack[] = [RULES_PACK, FORMAL_BASE]

const UNREAD_NOTE = '這個瀏覽器讀不了存起來的世界包（私密視窗或擋掉了網站資料），這一次只放在記憶體；原本存的不會被蓋掉。'
const UNREAD_SAVE_NOTE = '這個瀏覽器讀不了原本存的世界包，為了不蓋掉它們，這一次存不了：只放在記憶體，重新整理之後會不見。'
/** 搜尋一次列幾筆 */
const HITS = 30
const WRITE_NOTE = '這個瀏覽器存不了世界包（私密視窗或空間不夠），重新整理之後會不見。'

export interface KindRow { kind: string; label: string; errors: number; own: number }
export interface KindGroup { label: string; kinds: KindRow[] }

export const useEditor = defineStore('editor', () => {
  let storage: PackStorage = defaultStorage()
  const tables: Readonly<Record<string, FieldTable>> = FIELD_TABLES
  const features = allFeatures()
  const pack = shallowRef<WorldPack>(emptyPack(PLAYER_PACK_ID, '我的世界包'))
  /** 正在編的包的 id（檢查、清單範圍、存下來都用它） */
  const packId = computed(() => pack.value.id)
  /** 瀏覽器裡存的包（清單）；storageNote 是存取出事時的一句話 */
  const stored = shallowRef<PackRowInfo[]>([])
  const storageNote = ref<string | null>(null)
  const storageKind = ref<PackStorage['kind']>(storage.kind)
  const loadedOnce = ref(false)
  let writing: Promise<void> = Promise.resolve()
  /** 第一次讀清單就失敗：不知道瀏覽器裡有哪些包，不可以寫（預設的 id 固定是 mine，一寫就蓋掉玩家的） */
  let unread = false
  /** 補讀到時瀏覽器裡已經有的包（id → 名字）：讀不到時做的包撞到這些就換 id */
  let hidden = new Map<string, string>()
  const moved = new Map<string, string>()
  /** 補讀到之後丟掉的那個沒人動過的空白包：排在隊伍裡的舊寫入不可以把它寫出去 */
  let discarded: WorldPack | null = null
  const ctx = computed<WorldContext>(() => ({ tables, features, builtin: BUILTIN, packs: [pack.value] }))
  const view = computed<WorldView>(() => buildView(ctx.value))
  /** 剛存下來、整組檢查還沒跑（saveSoon）：這時 check 先給上一次的結果 */
  const checking = ref(false)
  let lastCheck: { ctx: WorldContext; check: WorldCheck } | null = null
  /** 整組世界檢查（試載入）。內建的包假設沒錯；欄位表與年齡只查玩家的包 */
  const check = computed<WorldCheck>(() => {
    if (checking.value && lastCheck) return lastCheck.check
    if (lastCheck?.ctx !== ctx.value) lastCheck = { ctx: ctx.value, check: checkWorld(ctx.value, { schema: [packId.value] }) }
    return lastCheck.check
  })

  // ---- 存在瀏覽器 ----
  /** 換掉正在編的包的內容並存起來（存不了照樣留在記憶體，說一句） */
  function setPack(next: WorldPack): void {
    pack.value = next
    void persist(next)
  }
  /** 把讀不到時做的包挪到不會蓋掉別人的 id */
  function moveAside(p: WorldPack): WorldPack {
    let id = moved.get(p.id)
    if (!id) { id = freshPackId(new Set([...hidden.keys(), ...RESERVED]), p.id); moved.set(p.id, id) }
    return { ...p, id, name: [...hidden.values()].includes(p.name) ? `${p.name} (2)` : p.name }
  }
  /** 啟動時沒讀到的話再讀一次（要排在寫入隊伍裡叫）。回傳現在知不知道瀏覽器裡有什麼 */
  async function recover(): Promise<boolean> {
    if (!unread) return true
    let rows: StoredPack[]
    try { rows = await storage.list() } catch { return false }
    unread = false
    hidden = new Map(rows.map(r => [r.id, r.pack.name]))
    fill(rows)
    stored.value = rows.map(rowOf)
    storageNote.value = null
    const mem = pack.value
    // 讀不到時的那個空白包沒人動過：瀏覽器裡有包就回到上次編的那一個
    if (rows.length > 0 && countOf(mem) === 0 && draft.value === null && design.value === null && packDraft(plainForm(), null) === null) {
      discarded = mem
      const want = readPrefs().active
      switchTo((rows.find(r => r.id === want) ?? rows[0]!).pack, false)
      return true
    }
    if (hidden.has(mem.id)) pack.value = moveAside(mem)
    await storage.put(pack.value)
    writePrefs({ active: pack.value.id })
    // 讀不到時寫的設計草稿還沒有歸給哪個包：現在歸給這一個
    if (designFor === null) { designFor = pack.value.id; saveDesign() }
    await refreshList().catch(() => undefined)
    return true
  }
  function queuedRecover(): Promise<boolean> {
    const job = writing.then(recover).catch(() => { storageNote.value = WRITE_NOTE; return false })
    writing = job.then(() => undefined)
    return job
  }
  /** 排進寫入隊伍；寫成回傳存起來的 id，沒寫成回傳 null（原因在 storageNote） */
  function persist(p: WorldPack): Promise<string | null> {
    const blind = unread
    const job = writing.then(async () => {
      if (!(await recover())) { storageNote.value = UNREAD_SAVE_NOTE; return null }
      let out = p
      if (blind) {
        if (p === discarded) return null
        if (hidden.has(p.id)) {
          out = moveAside(p)
          if (pack.value === p) { pack.value = out; writePrefs({ active: out.id }) }
        }
      }
      await storage.put(out)
      storageNote.value = null
      await refreshList().catch(() => undefined)
      return out.id
    }).catch(() => { storageNote.value = WRITE_NOTE; return null })
    writing = job.then(() => undefined)
    return job
  }
  /** 等寫入做完（測試與匯出前用） */
  const flush = (): Promise<void> => writing
  async function refreshList(): Promise<void> {
    const rows = await storage.list()
    fill(rows)
    stored.value = rows.map(rowOf)
  }
  /** 瀏覽器裡存的包的記憶體副本（0jc：讀檔要同步查「這一局開局用的包」在不在）：每次讀到清單就更新；warm 在還沒讀過時補一次 */
  let cache = new Map<string, WorldPack>()
  let warmed = false
  function fill(rows: readonly StoredPack[]): void { cache = new Map(rows.map(r => [r.id, r.pack])); warmed = true }
  const packById = (id: string): WorldPack | undefined => cache.get(id)
  /** 讀過一次就不再讀（之後的變動由 refreshList 跟上）；讀不了就算了，照沒有包處理 */
  async function warm(): Promise<void> {
    if (warmed) return
    try { fill(await storage.list()) } catch { /* 讀不了：沒有包 */ }
  }
  /** 換存取的地方（測試用記憶體版） */
  function useStorage(s: PackStorage): void {
    storage = s; storageKind.value = s.kind; cache = new Map(); warmed = false
    loadedOnce.value = false; unread = false; hidden = new Map(); moved.clear(); discarded = null
  }
  /**
   * 第一次進來：讀瀏覽器裡的包，接上上次編的那一個（沒有包就把預設的存起來）。讀不了就留在記憶體、不寫。
   * 之後每次再打開編輯器只更新清單：正在編的包和沒存的草稿留著。
   */
  async function load(): Promise<void> {
    if (loadedOnce.value) {
      if (unread) await queuedRecover()
      else await refreshList().catch(() => undefined)
      return
    }
    let rows: StoredPack[]
    try { rows = await storage.list() } catch {
      unread = true
      storageNote.value = UNREAD_NOTE
      loadedOnce.value = true
      return
    }
    try {
      fill(rows)
      if (rows.length === 0) {
        await storage.put(pack.value)
        await refreshList()
        await loadDesign()
      } else {
        stored.value = rows.map(rowOf)
        const want = readPrefs().active
        const pick = rows.find(r => r.id === want) ?? rows[0]!
        switchTo(pick.pack, false)
        await designQueue
      }
      storageNote.value = null
    } catch {
      storageNote.value = WRITE_NOTE
    }
    loadedOnce.value = true
  }
  /** 讀一個存起來的包的內容（開新局用） */
  async function storedPacks(): Promise<WorldPack[]> {
    try { const rows = await storage.list(); fill(rows); return rows.map(r => r.pack) } catch { return [] }
  }
  function switchTo(p: WorldPack, remember = true): void {
    leaveDesign()
    pack.value = p
    void loadDesign()
    checking.value = false
    listQuery.value = ''
    put(null, null)
    loaded.value = 1
    if (remember) writePrefs({ active: p.id })
    // 切到別的包之後，原本選的種類不一定還有東西：留在同一種就好
  }
  /** 切換正在編的包；有沒存的草稿先問（回 false，玩家按「丟掉」才換） */
  async function open(id: string): Promise<boolean> {
    if (unread) await queuedRecover()
    const row = (await storage.list().catch(() => [])).find(r => r.id === id)
    if (!row) return false
    // 就是正在編的這一包：記憶體裡的比較新（可能還沒寫進去），不重讀
    if (id === pack.value.id) { writePrefs({ active: id }); return true }
    return guard(() => switchTo(row.pack))
  }
  async function createNow(name: string): Promise<string> {
    const taken = new Set([...stored.value.map(r => r.id), ...RESERVED, pack.value.id])
    const nm = name.trim() || `我的世界包 ${stored.value.length + 1}`
    // 讀不到時不知道用過哪些 id
    const id = unread ? `pack_${Date.now().toString(36)}` : freshPackId(taken, stored.value.length === 0 ? PLAYER_PACK_ID : 'pack')
    const p = emptyPack(id, nm)
    switchTo(p)
    void persist(p)
    await flush()
    return pack.value.id
  }
  /** 建新包（名字空白用預設的名字），回到「內容」；回傳新包的 id。有沒存的草稿時先問，回空字串 */
  async function create(name: string): Promise<string> {
    if (unread) await queuedRecover()
    let made: Promise<string> = Promise.resolve('')
    guard(() => { made = createNow(name).then((id) => { top.value = 'content'; return id }) })
    return made
  }
  /** 改名（只改 name；id 不變，存檔記的是 id） */
  async function rename(id: string, name: string): Promise<boolean> {
    const nm = name.trim()
    if (!nm) return false
    if (unread) await queuedRecover()
    const row = (await storage.list().catch(() => [])).find(r => r.id === id)
    const base = id === pack.value.id ? pack.value : row?.pack
    if (!base) return false
    const next = { ...base, name: nm }
    if (id === pack.value.id) pack.value = next
    void persist(next)
    await flush()
    return true
  }
  /** 刪除；刪的是正在編的就換到剩下的第一個，一個都不剩就開一個空的新包 */
  async function remove(id: string): Promise<boolean> {
    // 讀不到時清單上看不到任何包：不知道刪的是什麼，不刪
    if (unread) { await queuedRecover(); storageNote.value = '這個瀏覽器剛才讀不了存起來的世界包，這次沒有刪。'; return false }
    let ok = true
    try { await storage.remove(id) } catch { ok = false; storageNote.value = '這個瀏覽器刪不掉世界包。' }
    await refreshList().catch(() => undefined)
    if (ok) dropDesign(id)
    if (id === pack.value.id) {
      const rest = (await storage.list().catch(() => [])).find(r => r.id !== id)
      if (rest) switchTo(rest.pack)
      else await createNow('')
    }
    return ok
  }

  // ---- 匯入與匯出（引擎的 parsePackJson、exportPack；這裡只編排） ----
  const imported = shallowRef<{ name: string; result: ImportResult; text: string } | null>(null)
  /** 讀一份 JSON 文字：問題照 stage 列出、不崩；結果放在 imported，要不要存是下一步 */
  function importText(name: string, text: string): ImportResult {
    const result = parsePackJson(text)
    imported.value = { name, result, text }
    return result
  }
  function clearImport(): void { imported.value = null }
  /** 匯入的包的 id 撞到已經存起來的（或內建的）嗎 */
  const importClash = computed<'stored' | 'builtin' | null>(() => {
    const id = imported.value?.result.pack?.id
    if (!id) return null
    if (RESERVED.has(id)) return 'builtin'
    return stored.value.some(r => r.id === id) || id === pack.value.id ? 'stored' : null
  })
  /**
   * 把匯入的包存進瀏覽器。`mode`：覆蓋同 id 的（replace）、換一個新 id 另存（copy）。寫進去了回傳存起來的 id，沒寫進去回 null（原因在 storageNote）。
   * openIt 要換去編它時，有沒存的草稿先問（pendingDrop）；包照樣存。
   */
  async function commitImport(mode: 'replace' | 'copy' = 'replace', openIt = true): Promise<string | null> {
    const r = imported.value?.result.pack
    if (!r) return null
    if (unread) await queuedRecover()
    const clash = importClash.value
    let p: WorldPack = r
    if (clash === 'builtin' || (clash === 'stored' && mode === 'copy')) {
      const taken = new Set([...stored.value.map(x => x.id), ...RESERVED, pack.value.id])
      p = { ...r, id: freshPackId(taken, r.id) }
      // 換了 id 又同名的話，清單上分不出哪一個
      const names = new Set([...stored.value.map(x => x.name), pack.value.name])
      for (let n = 2; names.has(p.name); n++) p = { ...p, name: `${r.name} (${n})` }
    }
    if (p.id === pack.value.id) {
      // 覆蓋的就是正在編的這一包：記憶體裡的一起換，不然下一次存又把舊的寫回去。有沒存的草稿留著
      const keep = unsaved.value || dirty.value
      pack.value = p
      if (openIt) writePrefs({ active: p.id })
      if (!keep) pick(sel.value)
    } else if (openIt) guard(() => switchTo(p))
    const id = await persist(p)
    if (id !== null) imported.value = null
    return id
  }
  /** 匯出正在編的包：引擎照整組世界試載入之後列出有錯的筆（有錯照樣匯出） */
  const exported = computed<ExportResult | null>(() => exportPack(ctx.value, packId.value, check.value))

  // ---- 表單顯示多少（v0.1.9 E2b）----
  /** 「全部顯示」：每一格、代號與小標籤都寫出來；按過就記在這個瀏覽器 */
  const showAll = ref(readShownAll('editorForm'))
  function setShowAll(on: boolean): void { showAll.value = on; writeShownAll('editorForm', on) }

  // ---- 頁簽 ----
  const top = ref<'content' | 'counters' | 'io'>('content')
  const category = ref<TabCategory>('events')
  const kind = ref('event')
  const scope = ref<ScopeId>('all')
  const groupBy = ref<GroupBy | ''>('')
  /** 清單已經載入幾批（一批 PAGE_SIZE 筆） */
  const loaded = ref(1)
  /** 清單上面那一格打的字：只篩目前這一種 */
  const listQuery = ref('')
  const mode = ref<'form' | 'json'>('form')
  const rightTab = ref<'check' | 'uses' | 'reach' | 'diff' | 'series'>('check')
  /** 「用在哪」看清單還是看圖 */
  const usesView = ref<'list' | 'graph'>('list')

  const tabs = computed<CategoryTab[]>(() => tabCounts(view.value, tables, check.value))
  /** 沒有欄位表的種類（還沒有欄位表；只給 JSON 檢視） */
  const laterKinds = computed<KindTab[]>(() => Object.keys(view.value.kinds).filter(k => !tables[k]).sort()
    .map((k, i) => ({ kind: k, label: k, group: '之後', order: i, edit: 'readonly', count: view.value.kinds[k]!.length, errors: 0 })))
  const allTabs = computed<Array<{ id: TabCategory; label: string; count: number; errors: number; kinds: KindTab[] }>>(() => [
    ...tabs.value.map(t => ({ id: t.category as TabCategory, label: t.label, count: t.count, errors: t.errors, kinds: t.kinds })),
    ...(laterKinds.value.length ? [{ id: LATER as TabCategory, label: '之後', count: laterKinds.value.reduce((n, k) => n + k.count, 0), errors: 0, kinds: laterKinds.value }] : []),
  ])
  /** 種類的選單（v0.1.9 E2b）：平常列的常用種類，與收進「進階」的（連同沒有欄位表的）；own 是這個包裡有幾筆 */
  const kindRows = computed<{ common: KindGroup[]; more: KindGroup[] }>(() => {
    const row = (k: KindTab): KindRow => ({ kind: k.kind, label: k.label, errors: k.errors, own: pack.value.content?.[k.kind]?.length ?? 0 })
    const pickBy = (want: boolean): KindGroup[] => allTabs.value.map(t => ({ label: t.label, kinds: t.kinds.filter(k => (tables[k.kind]?.['x-cpp'].tier === 'common') === want).map(row) })).filter(g => g.kinds.length > 0)
    return { common: pickBy(true), more: pickBy(false) }
  })
  const catTab = computed(() => allTabs.value.find(t => t.id === category.value) ?? allTabs.value[0]!)
  const kindTab = computed(() => catTab.value.kinds.find(k => k.kind === kind.value) ?? null)
  const table = computed<FieldTable | undefined>(() => tables[kind.value])
  /** 這一種怎麼編：form／json／readonly（沒有欄位表是 readonly） */
  const editMode = computed(() => (table.value ? table.value['x-cpp'].edit : 'readonly'))
  const model = computed<FormModel | null>(() => (table.value ? formModel(table.value) : null))
  const editable = computed(() => editMode.value === 'form' || editMode.value === 'json')
  /** 全部的錯誤數（整個世界裡玩家的包） */
  const errorTotal = computed(() => tabs.value.reduce((n, t) => n + t.errors, 0))

  // ---- 清單 ----
  /** 整份清單：照範圍與打的字篩，自己包裡的在最前面（其餘照引擎的順序與分組） */
  const rows = computed<ListPage>(() => {
    const all = listEntries(view.value, kind.value, {
      scope: scope.value === 'pack' ? { pack: packId.value } : scope.value, ...(groupBy.value ? { groupBy: groupBy.value } : {}),
      pageSize: Number.MAX_SAFE_INTEGER, tables, check: check.value,
    })
    let items = all.items
    if (listQuery.value.trim()) {
      const hit = new Set(searchWorld(view.value, listQuery.value, { tables, kinds: [kind.value], limit: Infinity, fold: textKey }).map(h => h.id))
      items = items.filter(it => hit.has(it.id))
    }
    const own = (it: ListItem): boolean => it.status !== 'builtin'
    return { ...all, total: items.length, items: [...items.filter(own), ...items.filter(it => !own(it))] }
  })
  /** 畫出來的那一段：已經載入的幾批，加上選到的那一筆（跳過去的不一定在前幾批） */
  const page = computed<ListPage>(() => {
    const items = rows.value.items.slice(0, PAGE_SIZE * loaded.value)
    const s = sel.value
    const far = s && !isNew.value && s.kind === kind.value && !items.some(it => it.id === s.id) ? rows.value.items.find(it => it.id === s.id) : undefined
    return { ...rows.value, items: far ? [...items, far] : items }
  })
  const hasMore = computed(() => rows.value.total > PAGE_SIZE * loaded.value)
  const shownGroupBy = computed<GroupBy | ''>(() => (groupBy.value && page.value.groupable.includes(groupBy.value) ? groupBy.value : ''))

  // ---- 選到的一筆與草稿 ----
  const sel = ref<Sel | null>(null)
  const draft = ref<ContentEntry | null>(null)
  const isNew = ref(false)
  const jsonText = ref('')
  const jsonError = ref<string | null>(null)
  /** 按「新增」「複製」之後還沒動過的樣子（換掉它不用問）；別的來路是 null */
  let fresh: ContentEntry | null = null
  /** 表單裡寫壞、沒收進草稿的 JSON 格：位置 → 原因（JsonBox 回報） */
  const badJson = ref<Record<string, string>>({})
  /** 游標停在格子裡、打的字還沒收進草稿（格子離開時才送）。只給按鈕列看：讀它的畫面會跟著每次打字重畫 */
  const typing = ref(false)
  /** 要捲過去、游標停在上面的那一格；seq 每次加一，同一格可以再跳一次 */
  const focusAt = ref<{ path: string; seq: number } | null>(null)
  const lastSave = ref<{ key: string; check: EntryCheck } | null>(null)
  /** 中間那一欄顯示「請 AI 起草一條」的設計面板（QD-5） */
  const designOpen = ref(false)
  /** 中間那一欄顯示「請 AI 起草一個系列」的面板（SD-7；stores/seriesDesign.ts）。選清單的一筆、新增、放進編輯器時讓出來，稿都還在 */
  const seriesOpen = ref(false)
  // ---- 任務設計師的草稿（SD-2）：每個世界包一份，每改一格、每寫好一段就存進瀏覽器（lib/designStore.ts）；存什麼、讀不讀得懂是引擎的 packDraft、unpackDraft ----
  /** 進行中的設計（面板關掉、重新整理、放進世界包之後都留著；v0.1.9 E4） */
  const design = shallowRef<QuestDesign | null>(null)
  /** 面板的那幾格（需求、種類、區、點名的人、成人）。只改裡面的格子，不換掉這個物件 */
  const designForm = reactive<DesignerForm>(emptyDesignerForm())
  /** 正在跑 AI（關掉面板照樣跑完；換世界包就停） */
  const designRunning = ref(false)
  const designProgress = ref('')
  /** 草稿存不了時的一句話 */
  const designNote = ref<string | null>(null)
  /** 這個包有一份讀不懂的舊草稿：玩家刪掉它之前不寫（不替玩家蓋掉） */
  const designUnread = ref(false)
  let designs: DesignStorage = defaultDesigns()
  /** 記憶體裡這一份屬於哪個包；null 是還沒讀過，這時不寫（空白的不可以蓋掉存著的） */
  let designFor: string | null = null
  let designTimer: ReturnType<typeof setTimeout> | null = null
  let designQueue: Promise<unknown> = Promise.resolve()
  let designCtrl: AbortController | null = null
  /** 上次放進世界包的樣子：再放一次是更新同一筆，也比得出玩家有沒有在編輯器改過；和稿存在一起。還沒放過是 null */
  const designPlaced = shallowRef<ContentEntry | null>(null)
  const plainForm = (): DesignerForm => JSON.parse(JSON.stringify(designForm)) as DesignerForm
  function writeDesign(id: string, form: DesignerForm, d: QuestDesign | null, placed: ContentEntry | null = designPlaced.value): void {
    const row = packDraft(form, d)
    designQueue = designQueue.then(() => (row ? designs.put(id, placed ? { ...row, placed } : row) : designs.remove(id)))
      .then(() => { designNote.value = null }, () => { designNote.value = '這個瀏覽器存不了草稿（私密視窗或空間不夠），重新整理之後會不見。' })
  }
  function saveDesign(): void {
    if (designTimer) { clearTimeout(designTimer); designTimer = null }
    if (designFor !== null && !designUnread.value) writeDesign(designFor, plainForm(), design.value)
  }
  watch([() => JSON.stringify(designForm), design], () => {
    if (designFor === null || designTimer) return
    designTimer = setTimeout(saveDesign, 300)
  }, { flush: 'sync' })
  /** 讀目前這個包的草稿；讀到之前就動手寫的不蓋掉 */
  function loadDesign(): Promise<void> {
    const id = pack.value.id
    const job = designQueue.then(() => designs.get(id)).then((raw) => {
      if (pack.value.id !== id) return
      if (raw !== undefined && design.value === null && packDraft(plainForm(), null) === null) {
        const got = unpackDraft(view.value, raw)
        if (got) {
          Object.assign(designForm, got.form)
          const was = (raw as { placed?: ContentEntry }).placed
          designPlaced.value = typeof was?.id === 'string' ? was : null
          design.value = got.design && designPlaced.value ? { ...got.design, id: designPlaced.value.id } : got.design
        } else designUnread.value = true
      }
      designFor = id
    }).catch(() => { designNote.value = '這個瀏覽器讀不了存著的草稿，這一次不會存，免得蓋掉它。' })
    designQueue = job
    return job
  }
  function blankDesign(): void { Object.assign(designForm, emptyDesignerForm()); designPlaced.value = null; design.value = null }
  /** 換世界包之前：把這一份存好、停掉正在跑的 */
  function leaveDesign(): void {
    if (designTimer) saveDesign()
    parkedForm = plainForm()
    parkedPlaced = designPlaced.value
    designCtrl?.abort()
    designFor = null
    designUnread.value = false
    blankDesign()
  }
  let parkedForm: DesignerForm = plainForm()
  let parkedPlaced: ContentEntry | null = null
  function dropDesign(id: string): void {
    if (designFor === id) { designCtrl?.abort(); designFor = null; blankDesign() }
    designQueue = designQueue.then(() => designs.remove(id)).catch(() => undefined)
      .then(() => designs.dropSeries(id)).catch(() => undefined)
  }
  /** 整份清掉重來（讀不懂的舊草稿也是這裡刪） */
  function clearDesign(): void { designUnread.value = false; blankDesign(); saveDesign() }
  /** 只刪讀不懂的那一份舊草稿，現在寫的留著 */
  function dropUnread(): void { designUnread.value = false; saveDesign() }
  /**
   * 跑一次 AI：go 交回新的一份。中途每寫好一段（note）與跑完都換上去、存起來、記用量；換了世界包之後才回來的，存回原本那個包。
   * 取消之後之前的稿留著（引擎回傳的就是留著的那一份）。
   */
  async function runDesign(go: (signal: AbortSignal, note: (d: QuestDesign) => void) => Promise<QuestDesign>, addUsage: (rows: UsageRecord[]) => void): Promise<void> {
    const prev = design.value
    if (!prev || designRunning.value) return
    const id = pack.value.id
    const ctrl = new AbortController()
    let counted = prev.records.length
    const note = (d: QuestDesign): void => {
      addUsage(d.records.slice(counted))
      counted = d.records.length
      if (ctrl.signal.aborted && pack.value.id !== id) { if (packIds().has(id)) writeDesign(id, parkedForm, d, parkedPlaced) }
      else design.value = d
    }
    designCtrl = ctrl
    designRunning.value = true
    designProgress.value = ''
    try { note(await go(ctrl.signal, note)) } finally {
      designRunning.value = false
      designProgress.value = ''
      designCtrl = null
    }
  }
  const packIds = (): Set<string> => new Set(stored.value.map(r => r.id))
  function cancelDesign(): void { designCtrl?.abort() }
  /** 放進世界包（寫進去、存起來），稿留著；再放一次是更新同一筆。dropOld：換了線的種類、id 跟著換時，把上次放的那一筆拿掉 */
  function placeDesign(dropOld = false): boolean {
    const d = design.value
    if (!d?.quest) return false
    const old = designPlaced.value && pack.value.content?.quest?.find(e => e.id === designPlaced.value!.id)
    // 換了線的種類：別筆用到舊的那一條的，一起換成新的
    if (dropOld && old && old.id !== d.quest.id) usePack(replaceQuest(pack.value, old, d.quest).pack)
    else applyEntries([{ kind: 'quest', entry: d.quest }])
    designPlaced.value = d.quest
    design.value = { ...d, id: d.quest.id }
    return true
  }
  function useDesignStorage(s: DesignStorage): void { designs = s; designFor = null; designUnread.value = false; designNote.value = null; designQueue = Promise.resolve(); blankDesign() }
  /** 系列的稿存在同一個地方（stores/seriesDesign.ts 用） */
  const designStorage = (): DesignStorage => designs
  /** 等草稿寫完（測試用） */
  async function flushDesign(): Promise<void> { if (designTimer) saveDesign(); await designQueue }

  const worldEntry = computed(() => (sel.value ? findEntry(view.value, sel.value.kind, sel.value.id) : undefined))
  /** 世界裡目前生效的那一筆（最後存下來的樣子；新增還沒存是 null） */
  const saved = computed<ContentEntry | null>(() => (worldEntry.value ? winnerOf(worldEntry.value).entry : null))
  const mine = computed(() => worldEntry.value?.layers.find(l => l.pack === packId.value) ?? null)
  const dirty = computed(() => draft.value !== null && (saved.value === null || !sameJson(draft.value, saved.value)))
  /** 編輯中這一筆的名字：新增的沒打名字寫「未命名」，不寫代號（清單、編輯區的標題） */
  const draftTitle = computed(() => {
    const e = draft.value
    if (!e) return ''
    const key = isNew.value && sel.value ? nameKeyOf(tables[sel.value.kind]) : undefined
    return key !== undefined && !String(e[key] ?? '').trim() ? '未命名' : titleOf(tables[sel.value?.kind ?? ''], e)
  })
  /** 換一筆就加一：表單照它重來（收合的狀態不帶到下一筆），存下來不變 */
  const opened = ref(0)
  const selKey = computed(() => (sel.value ? `${sel.value.kind}/${sel.value.id}` : ''))
  const canEdit = computed(() => sel.value !== null && tables[sel.value.kind] !== undefined && ['form', 'json'].includes(tables[sel.value.kind]!['x-cpp'].edit))

  /** 按了「新增」「複製」之後一個字也沒動 */
  const untouched = computed(() => isNew.value && fresh !== null && draft.value !== null && sameJson(draft.value, fresh))
  /** 換掉現在這一筆會丟東西：新增或改過、還沒存，或有打到一半收不進去的 JSON */
  const unsaved = computed(() => canEdit.value && draft.value !== null && ((dirty.value && !untouched.value) || jsonError.value !== null || Object.keys(badJson.value).length > 0))
  /** 等玩家回答的「換掉這一筆」（QD-8）：null 是沒有在問 */
  const pendingDrop = ref<(() => void) | null>(null)
  /** 新增、複製時自動取的代號；玩家打過別的就對不上，不再替他換 */
  let autoId: string | null = null
  /** 等玩家回答的「改分組要換代號」：id 是換好的代號，others 是包裡一起換的別筆，builtin 是改寫別人的（代號不能換） */
  const regroup = shallowRef<{ line: unknown; id: string; others: number; builtin: boolean } | null>(null)
  const asking = computed(() => pendingDrop.value !== null)
  let passing = false
  /**
   * 會換掉這一筆的事都經過這裡（select、setKind、setCategory、add、copy、jump、換包、建包、匯入後換去編，與畫面自己的，例：用這個包開新局）：
   * 沒有未存的就直接做、回 true；有就先記下來等玩家回答，什麼都不動、回 false。
   */
  function guard(go: () => void): boolean {
    if (passing || !unsaved.value) { pendingDrop.value = null; go(); return true }
    pendingDrop.value = go
    return false
  }
  function pass(go: () => void): void { passing = true; try { go() } finally { passing = false } }
  function confirmDrop(): void { const go = pendingDrop.value; pendingDrop.value = null; if (go) pass(go) }
  function keepDraft(): void { pendingDrop.value = null }
  /** 「存下來再換」：存不了回原因、不換 */
  function saveThenGo(): string | null {
    if (saveBlock.value) return saveBlock.value
    void check.value
    checking.value = true
    const ok = write()
    if (ok) { confirmDrop(); setTimeout(() => { checking.value = false }, 40) } else checking.value = false
    return ok ? null : '這一筆還沒有代號，存不了。'
  }
  /** 關掉或重新整理頁面：有未存的才讓瀏覽器問。游標還停在格子裡的先收進草稿 */
  function onLeavePage(e: BeforeUnloadEvent): void {
    if (typeof document !== 'undefined') (document.activeElement as HTMLElement | null)?.blur?.()
    if (unsaved.value) e.preventDefault()
  }
  if (typeof window !== 'undefined') window.addEventListener?.('beforeunload', onLeavePage)

  const syncJson = () => { jsonText.value = draft.value ? JSON.stringify(draft.value, null, 2) : ''; jsonError.value = null }

  /** 換掉中間那一筆的最後一步（問過了才會到這裡） */
  function put(s: Sel | null, e: ContentEntry | null, o: { isNew?: boolean; fresh?: boolean } = {}): void {
    pendingDrop.value = null
    opened.value++
    sel.value = s
    draft.value = e
    isNew.value = o.isNew === true
    fresh = o.fresh ? e : null
    autoId = o.fresh ? e?.id ?? null : null
    regroup.value = null
    lastSave.value = null
    badJson.value = {}
    typing.value = false
    focusAt.value = null
    syncJson()
  }
  function kindNow(k: string): void {
    const t = allTabs.value.find(x => x.id === category.value && x.kinds.some(kk => kk.kind === k)) ?? allTabs.value.find(x => x.kinds.some(kk => kk.kind === k))
    if (t) category.value = t.id
    if (k !== kind.value) listQuery.value = ''
    kind.value = k
    loaded.value = 1
    writePrefs({ kind: k })
  }
  function setCategory(c: TabCategory): boolean {
    if (c === category.value && unsaved.value) return true
    return guard(() => {
      category.value = c
      kindNow(allTabs.value.find(x => x.id === c)?.kinds[0]?.kind ?? '')
      pick(null)
    })
  }
  function setKind(k: string): boolean {
    if (k === kind.value && unsaved.value) return true
    return guard(() => { kindNow(k); pick(null) })
  }
  /** 換成世界裡的那一筆（不問；要問的走 select） */
  function pick(s: Sel | null): void {
    const e = s ? findEntry(view.value, s.kind, s.id) : undefined
    put(s, e ? (JSON.parse(JSON.stringify(winnerOf(e).entry)) as ContentEntry) : null)
    if (!model.value || (s && !tables[s.kind])) mode.value = 'json'
  }
  /** 選清單裡的一筆（也用在跳到引用的那一筆、檢查欄、⌘K）；正在改的就是它時留著不動 */
  function select(k: string, id: string): boolean {
    const go = (): void => {
      seriesOpen.value = false
      designOpen.value = false
      top.value = 'content'
      if (k !== kind.value) kindNow(k)
      // 篩掉了它就把篩子拿開，清單上看得到選到的是哪一筆
      if (!rows.value.items.some(it => it.id === id)) listQuery.value = ''
      if (!rows.value.items.some(it => it.id === id)) scope.value = 'all'
    }
    if (unsaved.value && sel.value?.kind === k && sel.value.id === id) { go(); return true }
    return guard(() => {
      go()
      pick({ kind: k, id })
      if (!formModel(tables[k] ?? ({} as FieldTable))) mode.value = 'json'
    })
  }
  function add(): boolean {
    const t = table.value
    if (!t || !editable.value) return false
    return guard(() => {
      seriesOpen.value = false
      designOpen.value = false
      // 正要丟掉的那一筆的代號也算用過
      const taken = new Set([...takenIds(view.value, kind.value), sel.value?.id ?? ''])
      const entry = newEntry(t, taken, { tag: Date.now().toString(36).slice(-6) }) as ContentEntry
      put({ kind: kind.value, id: entry.id }, entry, { isNew: true, fresh: true })
      const name = nameKeyOf(t)
      if (name !== undefined) goField(name)
    })
  }
  function copy(): boolean {
    if (!draft.value || !sel.value || !canEdit.value) return false
    return guard(() => {
      const k = sel.value!.kind
      const e = copyEntry(table.value, draft.value!, takenIds(view.value, k))
      put({ kind: k, id: e.id }, e, { isNew: true, fresh: true })
    })
  }
  function setField(at: readonly PathKey[], value: unknown): void {
    if (!draft.value || !canEdit.value) return
    const e = draft.value
    if (kind.value === 'quest' && at.length === 1 && at[0] === 'line' && typeof value === 'string' && setGroup(e, value)) return
    // 還沒存的任務打了別的代號：自己的旗標與引用自己的地方跟著換
    if (kind.value === 'quest' && at.length === 1 && at[0] === 'id' && isNew.value && typeof value === 'string' && value !== '') { draft.value = renameQuest(e, value); syncJson(); return }
    // 任務點：結束跟著最後一步，先後跟著改接（引擎的 changeSteps、editStep）
    const steps = kind.value === 'quest' && at[0] === 'nodes' && Array.isArray(e.nodes) ? e.nodes : null
    let next = withValue(e, at, steps && at.length === 1 && Array.isArray(value) ? changeSteps(e.id, steps, value, e.endings) : value)
    if (steps && typeof at[1] === 'number') next = { ...next, nodes: editStep(steps, next.nodes as unknown[], at[1], e.endings) }
    draft.value = next
    syncJson()
  }
  /** 改任務的分組：代號的前綴跟著換。只要改那一格的（前綴本來就對、代號是玩家自己打的）回 false */
  function setGroup(e: ContentEntry, line: string): boolean {
    const taken = takenIds(view.value, 'quest')
    const next = regroupQuest(e, line, questPrefixes(view.value, tables), taken)
    if (next.id === e.id || (isNew.value && e.id !== autoId)) return false
    if (isNew.value) {
      draft.value = next
      autoId = next.id
      sel.value = { kind: 'quest', id: next.id }
      syncJson()
    } else regroup.value = { line, id: next.id, others: replaceQuest(pack.value, e, next).others, builtin: base.value !== null }
    return true
  }
  function keepGroup(): void { regroup.value = null }
  /** 換分組與代號，整個包一起換、存下來。存不了回原因、不換 */
  function changeGroup(): string | null {
    const ask = regroup.value, e = draft.value
    if (!ask || !e || ask.builtin) return null
    if (dirty.value && saveBlock.value) return saveBlock.value
    const got = regroupInPack(pack.value, e, ask.line, questPrefixes(view.value, tables), takenIds(view.value, 'quest'))
    if (designPlaced.value?.id === e.id) {
      designPlaced.value = { ...renameQuest(designPlaced.value, got.entry.id), line: ask.line }
      if (design.value) design.value = { ...design.value, id: got.entry.id }
      saveDesign()
    }
    setPack(got.pack)
    pick({ kind: 'quest', id: got.entry.id })
    return null
  }
  /** 內建的任務代號不能換：複製一份，放在要的那一組 */
  function copyToGroup(): void {
    const line = regroup.value?.line
    regroup.value = null
    guard(() => { pass(copy); setField(['line'], line) })
  }
  /** JSON 分頁打字：能解析就換掉草稿；解析不了或 id 被改了就記下原因（草稿不動） */
  function setJson(text: string): void {
    jsonText.value = text
    if (!draft.value || !canEdit.value) return
    try {
      const v: unknown = JSON.parse(text)
      if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error('要是一個物件')
      const e = v as ContentEntry
      if (!isNew.value && e.id !== sel.value?.id) { jsonError.value = 'id 不能改；要換 id 請用「複製一份」。'; return }
      jsonError.value = null
      draft.value = e
      if (isNew.value && typeof e.id === 'string' && sel.value) sel.value = { kind: sel.value.kind, id: e.id }
    } catch (err) { jsonError.value = `JSON 格式錯誤：${(err as Error).message}` }
  }
  /** 新增的這一筆打成了包裡已經有的 id：存下去會蓋掉那一筆，擋下（蓋內建的是覆寫，不算） */
  const idClash = computed<string | null>(() => {
    const k = sel.value?.kind
    const id = draft.value?.id
    if (!isNew.value || !k || typeof id !== 'string' || id === '') return null
    return (pack.value.content?.[k] ?? []).some(x => x.id === id) ? `這個世界包裡已經有「${id}」了：換一個 id 再存。` : null
  })
  /** 某一格的 JSON 寫壞了（msg）或改好了、不見了（null）：有壞的就不能存（JsonBox 回報） */
  function noteBadJson(path: string, msg: string | null): void {
    if (msg === null) { if (path in badJson.value) { const { [path]: _, ...rest } = badJson.value; badJson.value = rest } } else badJson.value = { ...badJson.value, [path]: msg }
  }
  /** 現在不能存的原因；可以存是 null */
  const saveBlock = computed<string | null>(() => {
    if (!canEdit.value) return '這一種只能看，不能存。'
    if (jsonError.value) return 'JSON 還有格式錯誤，先改好。'
    const bad = Object.keys(badJson.value)[0]
    if (bad !== undefined) return `「${labelOf(bad)}」的 JSON 還有格式錯誤，先改好。`
    return idClash.value ?? (dirty.value ? null : '沒有改動。')
  })
  /** 寫進玩家的包（不查）。不能存回 null */
  function write(): Sel | null {
    if (!draft.value || !sel.value || !canEdit.value || jsonError.value || idClash.value || Object.keys(badJson.value).length > 0) return null
    const e = draft.value
    if (typeof e.id !== 'string' || e.id === '') return null
    const k = sel.value.kind
    setPack(putEntry(pack.value, k, e))
    sel.value = { kind: k, id: e.id }
    isNew.value = false
    fresh = null
    lastSave.value = null
    syncJson()
    return sel.value
  }
  function checkSaved(at: Sel): EntryCheck {
    const result = entryCheckOf(check.value, packId.value, at.kind, at.id)
    lastSave.value = { key: `${at.kind}/${at.id}`, check: result }
    return result
  }
  /** 存下來：寫進玩家的包，再整組試載入看這一筆會怎樣。有錯也可以存。回傳檢查；不能存回 null */
  function save(): EntryCheck | null {
    const at = write()
    if (!at) return null
    checking.value = false
    return checkSaved(at)
  }
  /** 畫面用的「存下來」：馬上寫好，整組檢查（一秒左右）等畫面更新之後才跑。不能存回 null；檢查完之前又存、換包的，這一次回 null。settle：跑檢查、重畫表單之前先把打到一半的字收進草稿，不然會被蓋回去 */
  function saveSoon(settle?: () => void): Promise<EntryCheck | null> | null {
    void check.value // 沒有上一次的結果可以先給時，這裡先算好
    const before = pack.value
    checking.value = true
    const at = write()
    if (!at) { checking.value = false; return null }
    const mine = pack.value
    return new Promise(done => setTimeout(() => {
      settle?.()
      if (pack.value.content !== mine.content || pack.value.id !== before.id) { done(null); return }
      checking.value = false
      done(checkSaved(at))
    }, 40))
  }
  /** 一次放好幾筆、拿掉好幾筆（系列設計；SD-7）。編輯器裡有還沒存的草稿就不動它 */
  function applyEntries(put: ReadonlyArray<{ kind: string; entry: ContentEntry }>, drop: ReadonlyArray<{ kind: string; id: string }> = []): void {
    let next = put.reduce((p, e) => putEntry(p, e.kind, e.entry), pack.value)
    next = drop.reduce((p, e) => dropEntry(p, e.kind, e.id), next)
    usePack(next)
  }
  /** 換掉包的內容，選著的那一筆跟著重讀；有還沒存的草稿就不動它 */
  function usePack(next: WorldPack): void {
    const keep = unsaved.value || dirty.value
    setPack(next)
    if (!keep && sel.value) pick(findEntry(view.value, sel.value.kind, sel.value.id) ? sel.value : null)
  }
  /** 還原：回到上一次存的樣子（新增還沒存的就放棄） */
  function discard(): void {
    if (!sel.value) return
    if (isNew.value || !saved.value) { pick(null); return }
    pick(sel.value)
  }
  /** 整筆還原成內建（拿掉玩家的包裡這一筆；新增的就是從包裡拿掉） */
  function dropMine(): boolean {
    if (!sel.value || !mine.value) return false
    const { kind: k, id } = sel.value
    setPack(dropEntry(pack.value, k, id))
    lastSave.value = null
    if (findEntry(view.value, k, id)) pick({ kind: k, id })
    else pick(null)
    return true
  }
  /** 前面的版本（內建或前面的包）：沒有（新增的）是 null */
  const base = computed<ContentEntry | null>(() => {
    const layers = worldEntry.value?.layers.filter(l => l.pack !== packId.value) ?? []
    return layers.length ? layers[layers.length - 1]!.entry : null
  })
  /** 草稿和前面的版本逐欄的差別 */
  const changes = computed<FieldChange[]>(() => (draft.value && base.value ? diffEntries(base.value, draft.value) : []))
  function revertAt(at: readonly PathKey[]): void {
    if (!draft.value || !base.value) return
    draft.value = revertField(draft.value, base.value, at)
    syncJson()
  }

  // ---- 檢查 ----
  /** 欄位的位置寫成表單上的名字 */
  const labelOf = (path: string): string => pathLabel(model.value, path)
  /** 捲到那一格並把游標停在上面（畫面看 focusAt 做） */
  function goField(path: string): void {
    if (model.value) mode.value = 'form'
    focusAt.value = { path, seq: (focusAt.value?.seq ?? 0) + 1 }
  }
  const quick = computed<WorldProblem[]>(() => (draft.value ? checkEntryQuick(table.value, draft.value) : []))
  const lastForSel = computed(() => (lastSave.value && lastSave.value.key === selKey.value ? lastSave.value.check : null))
  /** 這一件的問題：改到一半用即時檢查（欄位表與年齡）；存下來之後用存的檢查，再之後用整組世界的檢查 */
  const selfProblems = computed<WorldProblem[]>(() => {
    if (!sel.value || !draft.value || untouched.value) return []
    if (dirty.value) return quick.value
    if (lastForSel.value) return lastForSel.value.self
    const layer = worldEntry.value ? winnerOf(worldEntry.value) : null
    return layer ? problemsOf(check.value, layer.pack, sel.value.kind, sel.value.id) : []
  })
  /** 這個世界包的其他地方 */
  const elsewhere = computed<WorldProblem[]>(() => {
    if (lastForSel.value && !dirty.value) return lastForSel.value.elsewhere
    const mineKey = sel.value
    return check.value.problems.filter(p => (p.pack === packId.value || (p.pack === undefined && p.kind === undefined)) && !(mineKey && p.kind === mineKey.kind && p.id === mineKey.id))
  })
  const problemsAt = (path: string): WorldProblem[] => selfProblems.value.filter(p => (p.at ?? p.path) === path)
  const selfCounts = computed(() => ({ errors: selfProblems.value.filter(p => p.level === 'error').length, warnings: selfProblems.value.filter(p => p.level === 'warning').length }))
  const kindLabel = (k: string): string => tables[k]?.['x-cpp'].label ?? k
  const entryRow = (k: string, e: ContentEntry): { kind: string; kindLabel: string; id: string; title: string; errors: number } =>
    ({ kind: k, kindLabel: kindLabel(k), id: e.id, title: titleOf(tables[k], e), errors: problemsOf(check.value, packId.value, k, e.id).filter(p => p.level === 'error' && p.op !== 'remove').length })
  /** 這個包裡有哪些筆，有錯的在前 */
  const packEntries = computed(() => Object.entries(pack.value.content ?? {}).flatMap(([k, list]) => (Array.isArray(list) ? list : []).filter(e => typeof e?.id === 'string').map(e => entryRow(k, e))).sort((a, b) => Number(b.errors > 0) - Number(a.errors > 0)))
  const packRow = computed(() => check.value.packs.find(p => p.id === packId.value) ?? null)

  // ---- 用在哪 ----
  const usageIndex = computed<UsageIndex>(() => buildUsage(view.value, tables))
  const usage = computed<EntryUsage | null>(() => {
    if (!sel.value || !draft.value || typeof draft.value.id !== 'string' || draft.value.id === '') return null
    try { return usageOf(usageIndex.value, sel.value.kind, sel.value.id, draft.value) } catch { return null }
  })

  // ---- ⌘K ----
  const searchOpen = ref(false)
  const query = ref('')
  // 繁簡不分（0ks-engine）：輸入簡體也找得到繁體的資料，和設計師找人同一把比對鍵
  /** 只看這一種（搜尋結果上方的標籤）；空的是全部 */
  const hitKind = ref('')
  /** 列的不是搜尋結果，是這個包裡有錯的筆（頂端的「N 筆有錯」） */
  const listingErrors = ref(false)
  const allHits = computed<SearchHit[]>(() => (searchOpen.value || query.value
    ? listingErrors.value ? packEntries.value.filter(e => e.errors > 0).map(e => ({ ...e, fields: [], score: 0 })) : searchWorld(view.value, query.value, { tables, limit: Infinity, fold: textKey })
    : []))
  const hitKinds = computed(() => {
    const n = new Map<string, number>()
    for (const h of allHits.value) n.set(h.kind, (n.get(h.kind) ?? 0) + 1)
    return [...n].map(([k, count]) => ({ kind: k, label: kindLabel(k), count }))
  })
  const kindHits = computed(() => (hitKind.value ? allHits.value.filter(h => h.kind === hitKind.value) : allHits.value))
  const hits = computed<SearchHit[]>(() => kindHits.value.slice(0, HITS))
  const moreHits = computed(() => kindHits.value.length - hits.value.length)
  watch([query, listingErrors], () => { hitKind.value = '' }, { flush: 'sync' })
  function openSearch(errors = false): void { query.value = ''; hitKind.value = ''; listingErrors.value = errors; searchOpen.value = true }
  function closeSearch(): void { searchOpen.value = false; listingErrors.value = false }
  function jump(h: { kind: string; id: string }): boolean { closeSearch(); return select(h.kind, h.id) }

  /** x-cpp.ref 的選項：這幾種的 id（給 ref 欄位的清單） */
  function idsOf(kinds: readonly string[]): string[] { return kinds.flatMap(k => (view.value.kinds[k] ?? []).map(e => e.id)) }
  /** 同上，帶名字：給引用欄位的清單與格子旁邊的名字 */
  function refsOf(kinds: readonly string[]): Array<{ kind: string; id: string; name: string }> {
    return kinds.flatMap(k => (view.value.kinds[k] ?? []).map(e => ({ kind: k, id: e.id, name: titleOf(tables[k], winnerOf(e).entry) })))
  }
  const winnerAt = (kinds: readonly string[], id: string): { kind: string; entry: ContentEntry } | null => {
    for (const k of kinds) { const e = view.value.kinds[k]?.find(x => x.id === id); if (e) return { kind: k, entry: winnerOf(e).entry } }
    return null
  }
  /** 引用的那一筆（生效的樣子）；世界裡沒有是 null */
  const entryOf = (kinds: readonly string[], id: string): ContentEntry | null => winnerAt(kinds, id)?.entry ?? null
  /** 引用的那一筆叫什麼；世界裡沒有是 null */
  function nameOf(kinds: readonly string[], id: string): string | null { const e = winnerAt(kinds, id); return e && titleOf(tables[e.kind], e.entry) }
  /** 引用欄位打的字是哪一筆：代號，或剛好一筆同名的（繁簡同一把比對）；查不到、同名不只一筆是 null */
  function refTo(kinds: readonly string[], text: string): { kind: string; id: string; name: string } | null {
    const t = text.trim()
    const all = refsOf(kinds)
    const same = all.filter(r => r.name.length === t.length && textIndexOf(r.name, t, textKey) === 0)
    return all.find(r => r.id === t) ?? (same.length === 1 ? same[0]! : null)
  }
  /** 狀態選擇子的選項（種類加上這個世界的狀態裡出現過的記號 tag:<字>；GDD1-2 (a)）：世界編輯器的條件、解狀態欄位的下拉 */
  const selectorOptions = computed(() => selectorOptionsOf(statusTagsOf(view.value)))
  const titleOfItem = (it: ListItem): string => it.title
  const valueIn = (at: readonly PathKey[]): unknown => (draft.value ? valueAt(draft.value, at) : undefined)
  const pathOf = pathText

  // ---- 系列（0cs-3D；studio/world/series）：任務底下的系列資料夾、成員清單、旗標讀寫、匯出一個系列；全是引擎 studio 的結果，這裡只轉接 ----
  /** 世界裡所有的系列（資料寫的加上任務線推出來的故事系列） */
  const seriesRows = computed<SeriesListRow[]>(() => listSeries(ctx.value))
  /** 選到的是哪個系列：選了系列那一筆，或選了任務線推出來的故事系列的那條任務線；不是系列是 null */
  const seriesId = computed<string | null>(() => {
    const s = sel.value
    if (!s || isNew.value) return null
    if (s.kind === 'series') return s.id
    return s.kind === 'quest' && seriesRows.value.some(r => r.derived && r.id === s.id) ? s.id : null
  })
  const seriesInfo = computed<SeriesMembers | null>(() => (seriesId.value ? seriesMembers(ctx.value, seriesId.value) : null))
  const seriesFlagInfo = computed<SeriesFlags | null>(() => (seriesId.value ? seriesFlags(ctx.value, seriesId.value) : null))
  /** 匯出一個系列成世界包的一部分（JSON 文字；系列不存在是 null） */
  function exportSeriesJson(id: string): { name: string; json: string } | null {
    const p = exportSeries(ctx.value, id)
    return p ? { name: p.id, json: JSON.stringify(p, null, 2) } : null
  }

  let restored = false
  // 第一次進來：上次看的種類，沒有就選一個有東西的。有草稿就不動（再打開編輯器時，換種類會把草稿清掉）
  function init(): void {
    const last = readPrefs().kind
    if (!restored && draft.value === null && last && allTabs.value.some(t => t.kinds.some(k => k.kind === last))) { restored = true; kindNow(last); return }
    if (draft.value !== null || (kindTab.value && kindTab.value.count > 0)) return
    const t = tabs.value.find(x => x.count > 0)
    if (t) setCategory(t.category)
  }

  return {
    tables, pack, packId, stored, storageNote, storageKind, loadedOnce, imported, importClash, exported, ctx, view, check, top, category, kind, scope, groupBy, loaded, mode, rightTab, usesView, tabs, laterKinds, allTabs, catTab, kindTab, table, editMode, model, editable, errorTotal,
    page, hasMore, shownGroupBy, sel, draft, isNew, jsonText, jsonError, lastSave, designOpen, seriesOpen, unsaved, untouched, pendingDrop, asking, idClash, saveBlock, regroup, keepGroup, changeGroup, copyToGroup, guard, confirmDrop, keepDraft, saveThenGo, onLeavePage, typing, badJson, noteBadJson, focusAt, goField, labelOf, kindLabel, checking, saveSoon, listQuery, packEntries, design, designForm, designRunning, designProgress, designNote, designUnread, runDesign, cancelDesign, clearDesign, dropUnread, designPlaced, placeDesign, useDesignStorage, designStorage, flushDesign, worldEntry, saved, mine, dirty, selKey, canEdit, base, changes, quick, selfProblems, elsewhere, selfCounts, packRow,
    seriesRows, seriesId, seriesInfo, seriesFlagInfo, exportSeriesJson,
    usageIndex, usage, searchOpen, query, hits, hitKind, hitKinds, moreHits, listingErrors, refsOf, refTo, nameOf, entryOf, kindRows, showAll, setShowAll, draftTitle, opened,
    load, flush, useStorage, storedPacks, packById, warm, open, create, rename, remove, importText, clearImport, commitImport, refreshList,
    setCategory, setKind, select, add, copy, setField, setJson, save, discard, applyEntries, dropMine, revertAt, problemsAt, openSearch, closeSearch, jump, idsOf, selectorOptions, titleOfItem, valueIn, pathOf, init,
  }
})
