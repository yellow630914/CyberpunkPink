import { defineStore } from 'pinia'
import { ref, computed, reactive, shallowRef } from 'vue'
import type { Point } from '../data/types'
import { closesOnLog, closesOnWait } from '../lib/closeOnLog'

/**
 * 對話框層（UI 規則 2）：對話框疊在全頁上，關掉回到原處；Esc 關最上面那一個；最多疊一層（同時兩個）。
 * 已經疊了一層時再開第三個，取代最上面那一個。
 */
export type DialogName =
  | 'bag' | 'character' | 'talk' | 'shop' | 'settings'
  | 'roster' | 'relations' | 'skills' | 'craft' | 'channel' | 'contract' | 'bills' | 'guide' | 'memo' | 'pending' | 'saves' | 'city' | 'transit'
  | 'fixer' | 'live' | 'cut' | 'mech' | 'clinic' | 'garage' | 'difficulty' | 'dye' | 'work' | 'rest' | 'dive' | 'lesson' | 'curtain' | 'repair' | 'bodyrepair' | 'partorder' | 'auction' | 'social' | 'board' | 'reef' | 'packs' | 'arena' | 'imagequeue' | 'scenesplit'
export interface DialogEntry { id: number; name: DialogName; props: Record<string, unknown> }

export const DIALOG_TITLES: Record<DialogName, string> = {
  board: '牆報板', bag: '背包', character: '角色與義體', talk: '交談', shop: '商店', settings: '設定',
  roster: '名冊', relations: '關係', skills: '技能樹', craft: '組裝', channel: '頻道', contract: '契約', bills: '每週帳單',
  guide: '指南', memo: '備忘錄', pending: '待處理', saves: '讀檔與存檔', city: '城市地圖', transit: '搭車',
  fixer: '中間人的店', live: '直播', cut: '素材與剪片', mech: '機甲整備', clinic: '診所', garage: '車店與車庫', difficulty: '自訂難度', dye: '染色', work: '打工', rest: '休息與住處', dive: '潛入與登出', lesson: '上課', curtain: '簾後館', repair: '修理構裝', bodyrepair: '修構裝體', partorder: '委託台', auction: '拍賣行', social: '社群', reef: '暗礁', packs: '世界包與載入報告', arena: '感官擂台', imagequeue: '生圖佇列', scenesplit: '手動分段插圖',
}
/** 這一頁可以走的格子地圖（GridMap 掛上時登記）：全域的方向鍵、WASD、E 與螢幕上的方向鈕都送到這裡。 */
export interface Mover { step: (d: Point) => void; interact: () => void }

/** 還沒做的對話框：工具列上灰掉，點了說原因（UI.md 第 1 節原則 4）。第二版全部做了。 */
export const PENDING_DIALOGS: readonly string[] = []

export const useUi = defineStore('ui', () => {
  const stack = ref<DialogEntry[]>([])
  const toasts = ref<Array<{ id: number; text: string; kind: 'info' | 'warn' }>>([])
  let seq = 1
  /** 系統選單（狀態列右上）：Esc 在沒有對話框時打開它 */
  const menuOpen = ref(false)
  /** 不在 stack 裡的蓋全畫面視窗（事件、任務結果；Dialog 外框掛上去的）：Esc 要先看它們，不然選單會開在遮罩底下（看不見又擋點擊；0jz） */
  const layers = shallowRef<Array<{ readonly locked: boolean; close: () => void }>>([])
  function addLayer(l: { readonly locked: boolean; close: () => void }): () => void {
    layers.value = [...layers.value, l]
    return () => { layers.value = layers.value.filter((x) => x !== l) }
  }
  /** 家園（0az）：舊的「從工具列打開擺設」旗標（0lj-I 起工具列沒有家園鈕，只有人在家裡才能擺設）；主畫面的地圖區換成家的地圖。出門、回街上時關掉 */
  const homeOpen = ref(false)
  /** 每按一次 H 加一（人在家裡才算）：人在家裡時家園畫面用它切走路／擺設（0hs W20）；不在家裡只開擺設 */
  const homeKick = ref(0)
  /** 剛做完的一步的結果（打工）：做完馬上跳出事件時，事件視窗最上面先寫它，結果不被事件蓋住（0ht W13）；事件關掉就清掉 */
  const recap = ref<{ title: string; lines: string[] } | null>(null)
  /** 開著自動戰鬥的是哪一場（lib/useBattle 寫的記號；v0.1.9 H10）：戰鬥頁被重建時照它接著自動；不寫存檔 */
  const autoBattle = ref<string | null>(null)
  const mover = shallowRef<Mover | null>(null)
  /** 待處理按了「稍後」的 id：只記在介面這一側（不寫存檔），同一件不再自己跳出對話框；那件事從清單裡消失之後忘掉 */
  const pendingLater = ref<string[]>([])
  function setMover(m: Mover | null) { mover.value = m }
  /** 事件選完的結果卡（0js-B）：選完那一刻事件已收掉、視窗可能先卸載，卸載後元件發的更新到不了外面，結果就掉了（路上事件）；EventBody 同時寫在這裡，EventDialog 讀到就接回去 */
  const eventResult = shallowRef<unknown>(null)

  const top = computed(() => stack.value[stack.value.length - 1] ?? null)

  /**
   * 自動跳出的視窗的排隊（v0.1.7 C9）：事件（與選完的結果）→ 任務視窗與結果 → 遭遇卡、選面視窗。前面的開著，後面的先不畫；關掉再出現。
   * 事件視窗與任務視窗開關時自己寫進來。
   */
  const fronts = reactive({ event: false, quest: false })
  const setFront = (id: keyof typeof fronts, on: boolean): void => { fronts[id] = on }
  const frontOpen = computed(() => fronts.event || fronts.quest)
  /** 設定或存讀檔開著（底下那一層也算）：自己跳出來的事件、任務視窗等它關掉再出現 */
  const systemOpen = computed(() => stack.value.some((d) => d.name === 'settings' || d.name === 'saves'))

  function open(name: DialogName, props: Record<string, unknown> = {}) {
    const entry = { id: seq++, name, props }
    if (stack.value.length >= 2) stack.value.splice(stack.value.length - 1, 1, entry)
    else stack.value.push(entry)
  }
  /** 從頭開：關掉現有的，再開這一個（工具列用） */
  function openRoot(name: DialogName, props: Record<string, unknown> = {}) {
    menuOpen.value = false
    stack.value = [{ id: seq++, name, props }]
  }
  function close(id?: number) {
    if (id === undefined) stack.value.pop()
    else stack.value = stack.value.filter(d => d.id !== id)
  }
  /** 還有事沒做完、先不要自動關的對話框（商店車裡還有沒結的；4403）：視窗自己在送出前設，關掉就沒有作用 */
  const held = new Set<number>()
  function hold(id: number, on: boolean) { if (on) held.add(id); else held.delete(id) }
  /**
   * 做完寫了日誌就關（0be）：這一步提交的報告（引擎的 feed）日誌看得到、而且最上面那個對話框的規則（lib/closeOnLog.ts）說要關，就關掉，
   * 往下一層看，直到碰到不關的為止；指南（只能按它的按鈕關）留著、不擋底下的（4403）。hold 留住的不關。canClose 回 false 的（這一步提交之前就開著、或剛被這一步自己打開的）不動。失敗沒有報告，視窗留著。
   * 回傳關掉的對話框 id。
   */
  function closeOnLog(reports: ReadonlyArray<{ action?: string }>, canClose: (id: number) => boolean = () => true): number[] {
    const out: number[] = []
    for (let i = stack.value.length - 1; i >= 0; i--) {
      const d = stack.value[i]!
      if (d.name === 'guide') continue
      if (held.has(d.id) || !canClose(d.id) || !closesOnLog(d.name, reports)) break
      out.push(d.id)
    }
    if (out.length > 0) stack.value = stack.value.filter((d) => !out.includes(d.id))
    return out
  }
  /**
   * 等 AI 的時候先回主畫面（0bk）：引擎開始問 AI（判定中）時，最上面規則說「玩家沒有下一步」的對話框先關掉（lib/closeOnLog.ts 的 closesOnWait），
   * 往下一層看，直到碰到不關的為止。action 是這一步的行動名（不知道給 null）。回傳關掉的對話框 id。
   */
  function closeOnWait(action: string | null, canClose: (id: number) => boolean = () => true): number[] {
    const out: number[] = []
    for (let i = stack.value.length - 1; i >= 0; i--) {
      const d = stack.value[i]!
      if (d.name === 'guide') continue
      if (held.has(d.id) || !canClose(d.id) || !closesOnWait(d.name, action)) break
      out.push(d.id)
    }
    if (out.length > 0) stack.value = stack.value.filter((d) => !out.includes(d.id))
    return out
  }
  /** keepGuides：換頁時指南留著（指南只能按它的按鈕關） */
  function closeAll(keepGuides = false) { stack.value = keepGuides ? stack.value.filter(d => d.name === 'guide') : []; menuOpen.value = false }
  function toast(text: string, kind: 'info' | 'warn' = 'info') {
    const id = seq++
    toasts.value.push({ id, text, kind })
    setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 2600)
  }
  return { stack, top, systemOpen, fronts, setFront, frontOpen, toasts, open, openRoot, close, closeAll, closeOnLog, closeOnWait, hold, toast, menuOpen, layers, addLayer, homeOpen, homeKick, recap, autoBattle, mover, setMover, pendingLater, eventResult }
})
