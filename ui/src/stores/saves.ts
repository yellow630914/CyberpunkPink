import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useGame } from './game'
import { useEngine } from './engine'
import { useUi } from './ui'
import { useEditor } from './editor'
import { saveNotes } from '../lib/packView'
import { legacyProblem, packBundle, unpackBundle } from '../lib/engineSave'
import type { WorldKind } from './engine'

/**
 * 存檔的格子（localStorage）。設定的「存檔」分頁與「讀檔與存檔」對話框共用這一份，所以兩邊看到的是同一組格子。
 * 存的是引擎存檔加上還沒搬進引擎的資料（lib/engineSave.ts）。換到引擎存檔之後用新的鍵；舊的假存檔格子（cpp-ui-saves-v1、cpp-ui-autosaves-v2）
 * 作廢：不讀、也不刪（資料還在瀏覽器裡）。
 */
const SAVE_KEY = 'cpp-engine-saves-v1'
const AUTO_KEY = 'cpp-engine-autosaves-v1'
/** 固定的快速存檔格（F5／F9）：自己的鍵，不在自動輪替裡、也不佔手動格。舊使用者沒有這個鍵，讀不到就是空格 */
const QUICK_KEY = 'cpp-engine-quicksave-v1'
export interface SlotEntry { slot: number; label: string; data: string; savedAt?: string }

function read(key: string, n: number): Array<SlotEntry | null> {
  try {
    const raw = localStorage.getItem(key)
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return Array.from({ length: n }, (_, i) => a[i] ?? null) }
  } catch { /* 讀不到就當沒有 */ }
  return Array.from({ length: n }, () => null)
}

function readOne(key: string): SlotEntry | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw) { const o = JSON.parse(raw); if (o && typeof o === 'object' && !Array.isArray(o) && typeof o.data === 'string') return { slot: 0, label: String(o.label ?? ''), data: o.data, savedAt: typeof o.savedAt === 'string' ? o.savedAt : undefined } }
  } catch { /* 讀不到就當沒有 */ }
  return null
}

export const useSaves = defineStore('saves', () => {
  const g = useGame()
  const e = useEngine()
  /** 這一局打包成一份存檔的文字 */
  const pack = (kind: '手動' | '自動'): { raw: string; label: string; savedAt: string } => {
    const meta = { ...g.saveMeta(kind), world: e.worldKind }
    return { raw: packBundle(e.save(), g.serialize() as unknown as Record<string, unknown>, meta), label: meta.label, savedAt: meta.savedAt }
  }
  const slots = ref<Array<SlotEntry | null>>(read(SAVE_KEY, 3))
  const autos = ref<Array<SlotEntry | null>>(read(AUTO_KEY, 2))
  /** 快速存檔格（一格） */
  const quick = ref<SlotEntry | null>(readOne(QUICK_KEY))
  function persist(key: string, v: unknown): boolean {
    try { localStorage.setItem(key, JSON.stringify(v)); return true } catch { return false }
  }
  function saveTo(i: number): string | null {
    const p = pack('手動')
    slots.value[i] = { slot: i, label: p.label, data: p.raw, savedAt: p.savedAt }
    return persist(SAVE_KEY, slots.value) ? null : '這個瀏覽器存不了（私密視窗或空間不夠）。'
  }
  /**
   * 手動格 i 要被這一局覆蓋時，兩邊的世界不同就回傳 { saved, now }（格子裡存的、這一局的），否則 null。
   * 空格、讀不出來的格子沒有可以比的世界，回傳 null；舊存檔沒有世界這一欄，當示意世界。只問不改：要不要覆蓋由畫面確認後再呼叫 saveTo。
   */
  function worldClash(i: number): { saved: WorldKind; now: WorldKind } | null {
    const sv = slots.value[i]
    if (!sv) return null
    const r = unpackBundle(sv.data)
    if (!r.ok) return null
    const saved: WorldKind = r.bundle.meta.world ?? 'demo'
    return saved === e.worldKind ? null : { saved, now: e.worldKind }
  }
  function autosave() {
    const p = pack('自動')
    autos.value = [{ slot: 0, label: p.label, data: p.raw, savedAt: p.savedAt }, autos.value[0]]
    persist(AUTO_KEY, autos.value)
  }
  /** 讀檔之後存檔用過的世界包和現在疊的對不上（不見了、版本變了）：提醒一次並打開載入報告（只提醒，不擋；UI 15.3） */
  function remindPacks(): void {
    if (saveNotes(e.report.save).length === 0) return
    const names = Object.fromEntries(useEditor().stored.map(x => [x.id, x.name]))
    const notes = saveNotes(e.report.save, id => names[id] ?? id)
    const ui = useUi()
    ui.toast(notes[0]!, 'warn')
    ui.open('packs')
  }
  /** 讀一份存檔的文字（格子裡的或匯入的檔案）。回傳錯誤訊息，成功回傳 null。 */
  function loadRaw(raw: string): string | null {
    const r = unpackBundle(raw)
    if (!r.ok) return r.error
    // 原子：兩半都先驗證（不動現在的狀態），都過了才套用；套用到一半出事就退回原本的樣子
    // 存檔記著它是哪個世界的（正式世界／示意世界各是一個引擎；舊存檔沒有這一欄，當示意世界）：先換成那個世界的引擎再驗證，失敗就換回來
    const prevEngine = e.save()
    const prevLegacy = g.serialize()
    const undoWorld = e.setWorldKind(r.bundle.meta.world ?? 'demo')
    const restore = (): void => { if (undoWorld) { undoWorld() } else e.load(prevEngine) }
    const bad = e.checkSave(r.bundle.engine) ?? legacyProblem(r.bundle.legacy)
    if (bad) { undoWorld?.(); return bad }
    try {
      const err = e.load(r.bundle.engine)
      if (err) { undoWorld?.(); return err }
      g.hydrate(r.bundle.legacy as unknown as Parameters<typeof g.hydrate>[0])
      remindPacks()
      return null
    } catch {
      restore()
      g.hydrate(prevLegacy)
      return '存檔讀不進來，已經退回原本的狀態。'
    }
  }
  function loadFrom(list: 'slots' | 'autos', i: number): string | null {
    const sv = (list === 'slots' ? slots : autos).value[i]
    if (!sv) return '這一格是空的。'
    return loadRaw(sv.data)
  }
  /** 快速存檔（F5、狀態列的閃電存檔鈕）：存進固定的快速格，不動自動格；回傳要提示的話 */
  function quickSave(): string {
    const p = pack('手動')
    quick.value = { slot: 0, label: p.label, data: p.raw, savedAt: p.savedAt }
    return persist(QUICK_KEY, quick.value) ? '快速存檔：存進了快速存檔格。' : '這個瀏覽器存不了（私密視窗或空間不夠）。'
  }
  /** 快速讀檔（F9、狀態列的閃電讀檔鈕）：只讀快速格，空的就說沒有，不退去讀自動格；回傳錯誤，成功是 null */
  function quickLoad(): string | null { return quick.value ? loadRaw(quick.value.data) : '還沒有快速存檔。' }
  function removeQuick() { quick.value = null; try { localStorage.removeItem(QUICK_KEY) } catch { /* 沒有就沒有 */ } }
  function remove(i: number) { slots.value[i] = null; persist(SAVE_KEY, slots.value) }
  return { slots, autos, quick, removeQuick, pack, saveTo, worldClash, autosave, quickSave, quickLoad, loadRaw, loadFrom, remove }
})
