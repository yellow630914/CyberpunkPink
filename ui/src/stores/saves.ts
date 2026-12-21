import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useGame } from './game'
import { useEngine } from './engine'
import { useUi } from './ui'
import { useEditor } from './editor'
import { packNames, saveNotes } from '../lib/packView'
import { legacyProblem, packBundle, savedWorldOf, unpackBundle, worldRetiredWhy, type SavedWorld } from '../lib/engineSave'
import type { WorldKind } from './engine'
import type { SaveImage } from '@engine/src'
import { runOfSaveText } from '../lib/imageSave'
import { autoId, migrateLegacy, saveStorage, slotId, type SaveOp, type SaveRow } from '../lib/saveStore'

/**
 * 存檔的格子（IndexedDB，lib/saveStore.ts；0ke-S 從 localStorage 搬過來）。設定的「存檔」分頁與「讀檔與存檔」對話框共用這一份，所以兩邊看到的是同一組格子。
 * 存的是引擎存檔加上還沒搬進引擎的資料（lib/engineSave.ts）。換到引擎存檔之後用新的鍵；舊的假存檔格子（cpp-ui-saves-v1、cpp-ui-autosaves-v2）
 * 作廢：不讀、也不刪（資料還在瀏覽器裡）。
 * 格子：手動 3 格（slot-0..2）、自動 2 份（auto-0..1）、快速存檔（quick）、最近一局（current）；一筆一份。
 * 啟動時先把舊的 localStorage 存檔搬進來（migrateLegacy），讀完才算 ready；寫入都是非同步的，寫成功了才改記憶體裡的格子，寫失敗回傳原因、格子維持原樣。
 */
/**
 * 「最近一局」（0f7）：正在玩的這一局，每走一步就自動寫一份（節流），重新整理或關分頁也寫（pagehide）。
 * 標題的「繼續」讀這一格——接上次在玩的同一個角色，不是任何一格存檔時間最新的（對照 Elondia 的 resume／繼續）。
 * 自己一格，不進自動輪替、不佔手動格；存的是完整存檔，所以讀檔對話框也能讀它。
 */
/** 寫「最近一局」的節流（毫秒）：一連串動作只寫一次，最後一步最晚這時間後落地；離開頁面時另外立刻寫 */
const CURRENT_THROTTLE_MS = 800
const SAVE_FAIL = '這個瀏覽器存不了（私密視窗或空間不夠）。'
export interface SlotEntry { slot: number; label: string; data: string; savedAt?: string }

const entryOf = (r: SaveRow, slot: number): SlotEntry => ({ slot, label: r.label, data: r.data, savedAt: r.savedAt })
const rowOf = (id: string, e: SlotEntry): SaveRow => ({ id, label: e.label, data: e.data, ...(e.savedAt ? { savedAt: e.savedAt } : {}) })

export const useSaves = defineStore('saves', () => {
  const g = useGame()
  const e = useEngine()
  /** 這一局打包成一份存檔的文字 */
  const pack = (kind: '手動' | '自動', images?: readonly SaveImage[]): { raw: string; label: string; savedAt: string } => {
    const meta = { ...g.saveMeta(kind), world: e.worldKind }
    return { raw: packBundle(e.save(images), g.serialize() as unknown as Record<string, unknown>, meta), label: meta.label, savedAt: meta.savedAt }
  }
  const slots = ref<Array<SlotEntry | null>>([null, null, null])
  const autos = ref<Array<SlotEntry | null>>([null, null])
  /** 快速存檔格（一格） */
  const quick = ref<SlotEntry | null>(null)
  /** 最近一局（自動寫；繼續讀它）。沒有進行過的局是 null */
  const current = ref<SlotEntry | null>(null)
  /** 最近一局寫不進去的原因（瀏覽器空間不夠或私密視窗）；寫得進去時清掉。畫面可以顯示，不阻擋遊戲 */
  const currentWarning = ref<string | null>(null)
  /** 瀏覽器裡的存檔讀完了沒（要先把舊的 localStorage 存檔搬進來）。沒讀完之前格子是空的，畫面要等它 */
  const ready = ref(false)
  /** 讀不到存檔的原因（IndexedDB 打不開）；null 是正常 */
  const loadError = ref<string | null>(null)
  const whenReady: Promise<void> = (async () => {
    try {
      const st = saveStorage()
      await migrateLegacy(st)
      const rows = await st.getAll()
      const by = new Map(rows.map(r => [r.id, r]))
      const one = (id: string, slot: number): SlotEntry | null => { const r = by.get(id); return r && typeof r.data === 'string' ? entryOf(r, slot) : null }
      slots.value = [0, 1, 2].map(i => one(slotId(i), i))
      autos.value = [0, 1].map(i => one(autoId(i), i))
      quick.value = one('quick', 0)
      current.value = one('current', 0)
    } catch { loadError.value = '這個瀏覽器讀不到存檔（私密視窗或擋掉了網站資料）。' }
    ready.value = true
  })()
  // 寫入排成一串：先送出的先寫完（IndexedDB 的交易本來就照順序，這裡連「等讀完」一起排好）
  let chain: Promise<unknown> = whenReady
  /** 排進寫入隊伍，等前面的寫完才動手；ops 在輪到時才算（自動存檔輪替要看前一次寫完的樣子）。成功回傳 true，並呼叫 after；失敗回傳 false、不呼叫 after（記憶體裡的格子維持原樣） */
  function commit(ops: () => SaveOp[], after: () => void): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      try { await saveStorage().apply(ops()) } catch { return false }
      after()
      return true
    }
    const p = chain.then(run, run)
    chain = p
    return p
  }
  async function saveTo(i: number): Promise<string | null> {
    const p = pack('手動')
    const entry = { slot: i, label: p.label, data: p.raw, savedAt: p.savedAt }
    // 先寫進瀏覽器，寫成功了才改格子：寫失敗時格子維持原樣，不能只在記憶體裡有、重新整理就不見
    const ok = await commit(() => [{ put: rowOf(slotId(i), entry) }], () => { const a = [...slots.value]; a[i] = entry; slots.value = a })
    return ok ? null : SAVE_FAIL
  }
  /**
   * 手動格 i 要被這一局覆蓋時，兩邊的世界不同就回傳 { saved, now }（格子裡存的、這一局的），否則 null。現在只有正式世界，所以只剩示意世界的舊存檔（讀不了）會不同。
   * 空格、讀不出來的格子沒有可以比的世界，回傳 null；舊存檔沒有世界這一欄，當示意世界。只問不改：要不要覆蓋由畫面確認後再呼叫 saveTo。
   */
  function worldClash(i: number): { saved: SavedWorld; now: WorldKind } | null {
    const sv = slots.value[i]
    if (!sv) return null
    const r = unpackBundle(sv.data)
    if (!r.ok) return null
    const saved = savedWorldOf(r.bundle.meta)
    return saved === e.worldKind ? null : { saved, now: e.worldKind }
  }
  /** 把這一局寫進「最近一局」。沒有主角（還在建角、標題畫面）就不寫，免得蓋掉上一局。回傳有沒有寫成功 */
  async function saveCurrent(): Promise<boolean> {
    if (!e.hasCharacter) return false
    const p = pack('自動')
    const entry = { slot: 0, label: p.label, data: p.raw, savedAt: p.savedAt }
    const ok = await commit(() => [{ put: rowOf('current', entry) }], () => { current.value = entry; currentWarning.value = null })
    if (!ok) currentWarning.value = '這個瀏覽器存不了進度（私密視窗或空間不夠）：重新整理會失去最近的進度，請先用手動存檔。'
    return ok
  }
  /** 把自動存檔格整批改成 next（第一份在前，空的往後擠）：一個交易寫兩格，成功了才改記憶體 */
  function writeAutos(nextOf: () => Array<SlotEntry | null> | null): Promise<boolean> {
    let list: Array<SlotEntry | null> | null = null
    return commit(() => {
      const n = nextOf() // 輪到時才算；null 是「不用寫」
      list = n && [n[0] ?? null, n[1] ?? null]
      return list ? list.map((x, i): SaveOp => (x ? { put: rowOf(autoId(i), x) } : { remove: autoId(i) })) : []
    }, () => { if (list) autos.value = list.map((x, i) => (x ? { ...x, slot: i } : null)) })
  }
  /** 存一份進自動存檔格（輪替，留最近兩份）。回傳寫成功了沒 */
  function autosave(): Promise<boolean> {
    // 0lm-a：沒有主角（標題畫面還沒讀局）沒有東西可以存，不寫出沒有地點的空格子（和 saveCurrent 一樣）
    if (!e.hasCharacter) return Promise.resolve(false)
    const p = pack('自動')
    return writeAutos(() => [{ slot: 0, label: p.label, data: p.raw, savedAt: p.savedAt }, autos.value[0]])
  }
  /** 刪掉一份自動存檔（後面的往前補） */
  async function removeAuto(i: number): Promise<string | null> {
    const ok = await writeAutos(() => autos.value.filter((_, k) => k !== i))
    if (ok) void pruneImages()
    return ok ? null : SAVE_FAIL
  }
  /** 讀檔之後存檔用過的世界包和現在疊的對不上（不見了、版本變了）：提醒一次並打開載入報告（只提醒，不擋；UI 15.3） */
  function remindPacks(): void {
    if (saveNotes(e.report.save).length === 0) return
    const names = packNames(e.report, useEditor().stored)
    const notes = saveNotes(e.report.save, id => names[id] ?? id)
    const ui = useUi()
    ui.toast(notes[0]!, 'warn')
    ui.open('packs')
  }
  /** 0jg：讀檔對話框讀完會 closeAll，把 remindPacks 開的報告一起關掉；讀完關窗之後呼叫這個再打開一次（和 F9 一樣看得到報告）。沒有要提醒的什麼都不做 */
  function reopenPackReport(): void {
    const ui = useUi()
    if (saveNotes(e.report.save).length > 0 && !ui.stack.some(d => d.name === 'packs')) ui.open('packs')
  }
  /** 這份存檔的文字帶著幾張圖（匯入時的「還原形象圖與插圖（N 張）」）；不是存檔或沒帶是 0 */
  function imageCountOf(raw: string): number {
    const r = unpackBundle(raw)
    return r.ok ? e.images.inSave(r.bundle.engine).length : 0
  }
  /**
   * 讀一份存檔的文字（格子裡的或匯入的檔案）。回傳錯誤訊息，成功回傳 null。
   * restoreImages：存檔帶著圖時一併還原（匯入的勾選，預設不還原；格子裡的存檔不帶圖）。圖只看形狀、不看內容，還原是背景做的，做完說一聲。
   */
  function loadRaw(raw: string, o: { restoreImages?: boolean } = {}): string | null {
    const r = unpackBundle(raw)
    if (!r.ok) return r.error
    // 原子：兩半都先驗證（不動現在的狀態），都過了才套用；套用到一半出事就退回原本的樣子
    // 示意世界的存檔（沒有世界欄的舊存檔也算）拒絕載入，不動現在的局；只有正式世界讀得進來：先換成正式世界的引擎（現在是測試自帶內容的引擎時才會真的換）再驗證，失敗就換回來
    const retired = worldRetiredWhy(r.bundle.meta)
    if (retired) return retired
    const prevEngine = e.save()
    const prevLegacy = g.serialize()
    const undoWorld = e.setWorldKind('formal')
    const prevPacks = e.packsInUse()
    const restore = (): void => { if (undoWorld) { undoWorld() } else { e.usePacks(prevPacks); e.load(prevEngine) } }
    const bad = e.checkSave(r.bundle.engine) ?? legacyProblem(r.bundle.legacy)
    if (bad) { undoWorld?.(); return bad }
    try {
      // 0jc：先把這一局開局用的玩家世界包（存檔記的）套回來再讀；讀失敗引擎store 會把包換回原樣
      const err = e.load(r.bundle.engine, id => useEditor().packById(id))
      if (err) { undoWorld?.(); return err }
      // 0lm-a：讀進來卻沒有主角的格子（舊版在標題畫面存出來的空格）沒有東西可以玩：退回原樣並說原因，不只是關掉視窗
      if (!e.hasCharacter) { restore(); return '這一格沒有角色（不是進行中的局），讀不進來。' }
      g.hydrate(r.bundle.legacy as unknown as Parameters<typeof g.hydrate>[0])
      remindPacks()
      if (o.restoreImages === true) {
        const pics = e.images.inSave(r.bundle.engine)
        if (pics.length > 0) void e.images.importSaved(pics).then((x) => useUi().toast(x.added > 0 ? `還原了 ${x.added} 張圖。` : '圖都已經在這個瀏覽器裡了。')).catch(() => useUi().toast('圖沒有還原成功。', 'warn'))
      }
      return null
    } catch {
      restore()
      g.hydrate(prevLegacy)
      return '存檔讀不進來，已經退回原本的狀態。'
    }
  }
  function loadFrom(list: 'slots' | 'autos' | 'current', i: number): string | null {
    const sv = list === 'current' ? current.value : (list === 'slots' ? slots : autos).value[i]
    if (!sv) return '這一格是空的。'
    return loadRaw(sv.data)
  }
  /** 快速存檔的結果：ok 是真的寫進瀏覽器了；失敗時 text 是原因（不能假裝存好了：重新整理就沒有了；0kd-B） */
  async function quickSaveResult(): Promise<{ ok: boolean; text: string }> {
    // 打包出事（0kg）也要說一聲：以前丟錯會讓呼叫的人拿到沒人接的失敗，畫面完全沒反應
    let p: ReturnType<typeof pack>
    try { p = pack('手動') } catch { return { ok: false, text: '快速存檔失敗：這一局打包不起來，沒有存進去。請改用「讀檔與存檔」存到手動格試試。' } }
    const entry = { slot: 0, label: p.label, data: p.raw, savedAt: p.savedAt }
    // 先寫進瀏覽器，寫成功了才算數：寫不進去（空間不夠、私密視窗）時格子維持原樣，不能只在記憶體裡有、重新整理就不見
    if (await commit(() => [{ put: rowOf('quick', entry) }], () => { quick.value = entry })) return { ok: true, text: '快速存檔：存進了快速存檔格。' }
    return { ok: false, text: '快速存檔失敗：這個瀏覽器存不進去（私密視窗或空間不夠），重新整理會不見。請先到「讀檔與存檔」刪掉不要的存檔，或用匯出存成檔案。' }
  }
  /** 快速存檔（F5、狀態列的閃電存檔鈕）：存進固定的快速格，不動自動格；回傳要提示的話（失敗時是原因，畫面用 quickSaveResult 區分警告） */
  async function quickSave(): Promise<string> { return (await quickSaveResult()).text }
  /** 快速讀檔（F9、狀態列的閃電讀檔鈕）：只讀快速格，空的就說沒有，不退去讀自動格；回傳錯誤，成功是 null */
  function quickLoad(): string | null { return quick.value ? loadRaw(quick.value.data) : '還沒有快速存檔。' }
  async function removeQuick(): Promise<string | null> {
    const ok = await commit(() => [{ remove: 'quick' }], () => { quick.value = null })
    if (ok) void pruneImages()
    return ok ? null : SAVE_FAIL
  }
  async function remove(i: number): Promise<string | null> {
    const ok = await commit(() => [{ remove: slotId(i) }], () => { const a = [...slots.value]; a[i] = null; slots.value = a })
    if (ok) void pruneImages()
    return ok ? null : SAVE_FAIL
  }
  /**
   * 清掉沒用到的圖（F6，照 ElondiaRPG：刪存檔、啟動時清掉不屬於任何存檔的圖）：還在的每一個存檔（手動、自動、快速、最近一局）各是哪一局，
   * 交給引擎的 pruneRuns（現在這一局它自己留著）。回刪了幾筆。
   */
  async function pruneImages(): Promise<number> {
    // 存檔還沒讀完、或有寫入還在排隊時格子不準：等它們都落地再算，免得把還有人用的圖當成沒用的刪掉
    await whenReady
    await chain.catch(() => 0)
    if (loadError.value !== null) return 0 // 讀不到存檔就不知道哪些圖有人用，一張都不刪
    const runs = new Set<string>()
    for (const sl of [...slots.value, ...autos.value, quick.value, current.value]) {
      const r = sl ? unpackBundle(sl.data) : null
      const run = r?.ok ? runOfSaveText(r.bundle.engine) : null
      if (run) runs.add(run)
    }
    return e.images.pruneRuns([...runs])
  }
  // ---- 自動：最近一局＋自動存檔格 ----
  // 引擎的狀態每換一份（每個動作、讀檔、回退）就排一次寫入；離開頁面前立刻寫
  let timer: ReturnType<typeof setTimeout> | undefined
  function flushCurrent(): Promise<boolean> {
    if (timer !== undefined) { clearTimeout(timer); timer = undefined }
    if (dirty) { dirty = false; return saveCurrent() }
    return Promise.resolve(true)
  }
  let dirty = false
  watch(() => e.state, () => {
    if (!e.hasCharacter) return
    dirty = true
    if (timer === undefined) timer = setTimeout(() => { timer = undefined; flushCurrent() }, CURRENT_THROTTLE_MS)
  })
  // 開新局之前（0f7，照 Elondia 的 backupResume）：把「最近一局」備份進自動存檔格，免得下一個動作蓋掉它。
  // 自動格第一份已經是同一份資料（剛備份過、或剛自動存過）就不重複存。讀別格存檔前不備份（使用者裁決）。
  async function backupCurrent(): Promise<boolean> {
    let wrote = false
    const ok = await writeAutos(() => {
      const c = current.value
      if (!c || autos.value[0]?.data === c.data) return null
      wrote = true
      return [{ slot: 0, label: c.label, data: c.data, savedAt: c.savedAt }, autos.value[0]]
    })
    if (!ok) useUi().toast('上一局沒能備份進自動存檔（瀏覽器存不了：私密視窗或空間不夠）。', 'warn')
    return ok && wrote
  }
  watch(() => e.newGameSeq, () => { void backupCurrent() })
  // 安全點：睡一覺（長休）與抵達目的地之後，各存一份進自動存檔格（輪替，留最近兩份；SaveDialog 的說明）
  watch(() => e.feed, (f) => {
    if (!e.hasCharacter) return
    if (f.reports.some(r => r.action === 'rest.sleep' || r.outcome?.result === 'arrived')) void autosave().then((ok) => { if (!ok) useUi().toast('自動存檔沒存進去（瀏覽器存不了：私密視窗或空間不夠）。', 'warn') })
  })
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => { void flushCurrent() })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushCurrent() })
  }
  return { ready, whenReady, loadError, removeAuto, current, currentWarning, backupCurrent, saveCurrent, flushCurrent, slots, autos, quick, removeQuick, pack, saveTo, worldClash, autosave, quickSave, quickSaveResult, quickLoad, loadRaw, reopenPackReport, imageCountOf, pruneImages, loadFrom, remove }
})
