import { defineStore } from 'pinia'
import { ref, computed, reactive } from 'vue'
import type { DistrictId } from '../data/types'
import { placeShort } from '../lib/displayName'
import { netPlaceOf } from '../lib/netPlace'
import { PROTAGONIST, PARTY } from '../data/character'
import { DISTRICTS } from '../data/districts'
import { START_BASICS, START_LEARNED } from '../data/profile'
import { useEngine } from './engine'
import { useUi } from './ui'
import { packSave, rollbackKeeping, type Snapshot } from '../lib/save'

/**
 * 假存檔：主角、背包、裝備、所在地、時間、錢、紀錄（義體、沉溺、藥是引擎的：stores/engine.ts 的 body）。
 * 引擎做好之後，這個 store 換成引擎狀態的唯讀投影，動作改成呼叫引擎。
 */
export interface Roll { skill: string; die: number; mod: number; dc: number; result: '成功' | '失敗' | '大成功' | '大失敗'; twist?: string; rerolls?: number; hurt?: string[] }
export interface LogEntry { id: number | string; time: string; place: string; prose: string[]; quotes?: string[]; net?: string[]; roll?: Roll; changes?: Array<{ text: string; kind?: 'plus' | 'minus' }> }

/** 存檔裡的狀態的樣子（serialize() 回傳的）。 */
export interface SaveShape {
  day: number; minutes: number; money: { fav: number }; hostility: Record<string, number>
  character: typeof PROTAGONIST; party: typeof PARTY; loc: { district: DistrictId; block: string; pos?: { x: number; y: number }; facility: string | null }; log: LogEntry[]
  basics: Record<string, number>; learned: string[]
  /** 舊存檔的假背包、裝備、快捷列、NPC、夜課、參數、傾向、名聲、性經歷記錄、染色（背包與裝備、NPC、夜課、成人、名聲都在引擎之後不再使用；讀到就略過） */
  inventory?: unknown; equip?: unknown; quick?: unknown; coatClosed?: unknown; npcs?: unknown; nightLearned?: unknown; params?: unknown; tendency?: unknown; fame?: unknown; sexRecord?: unknown
  /** 舊存檔的假頻道（頻道搬進引擎之後不再使用；讀到就略過） */
  channel?: unknown
  /** 舊存檔的假契約（契約搬進引擎之後不再使用；讀到就略過） */
  contracts?: unknown
  /** 舊存檔的假帳單（帳單搬進引擎之後不再使用；讀到就略過） */
  bills?: unknown
  /** 舊存檔的假待處理與假指南紀錄（待處理搬進引擎的 pendingList、指南紀錄搬進引擎的 guides 之後不再使用；讀到就略過） */
  pending?: unknown; guides?: unknown
  /** 舊存檔的假載具（自己的車搬進引擎的 ext.vehicles 之後不再使用；讀到就略過，不搬進引擎） */
  vehicles?: unknown
  /** 舊存檔的假紀錄、素材、片（媒體搬進引擎之後不再使用；讀到就略過） */
  media?: unknown
  /** 舊存檔的假機甲（機甲搬進引擎之後不再使用；讀到就略過）。wrecked 是舊存檔的假「被打爛的載具」（同上，略過） */
  mech?: unknown
  wrecked?: unknown
  /** 第 3 版：家園的 store（家園搬進引擎之後不再使用，讀到就略過）。subnet 是舊存檔留下的欄位（子網搬進引擎之後不再使用，讀到就略過） */
  home?: Record<string, unknown> | null
  subnet?: Record<string, unknown> | null
  dyes?: unknown
}

const WEEKDAYS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']

export const useGame = defineStore('game', () => {
  // 時間、兩種錢、紀錄的真相在引擎（stores/engine.ts）；這裡是投影，舊畫面照舊讀寫 g.day、g.money.acc、g.advance()、g.addLog()。
  const eng = useEngine()
  // 還沒開過新局（引擎是空的）時，放一個墊底的正式空局：第 14 天週一 17:20、帳戶 4320、現金 3700（0cy：不再放示意名冊）。開新局與讀檔會整個換掉它。
  if (eng.state.reports.length === 0) {
    eng.newGame({ seed: 1 })
    // 推進十三天，引擎會補那幾天的人事：開局的紀錄多一則「近況」（kind: downtime）
    eng.ledger([{ op: 'cred', delta: 4620 }, { op: 'cash', delta: 3700 }, { op: 'time', minutes: 13 * 24 * 60 + 9 * 60 + 20 }])
  }
  const day = computed(() => eng.state.time.day)
  const minutes = computed(() => eng.state.time.hour * 60 + eng.state.time.minute)
  const fav = ref(2)
  /** 帳戶（cred）與現金（cash）讀寫引擎：改一下就是一筆帳（不進紀錄）。fav 還在這裡。 */
  // 錢不夠（引擎不讓錢變負數）時不丟錯、不改：提示一聲就算了。呼叫端要整件事一起不做的，先自己檢查再動。
  const pay = (op: 'cred' | 'cash', v: number): void => {
    const delta = v - (op === 'cred' ? eng.money.cred : eng.money.cash)
    if (delta === 0) return
    try {
      // 戰鬥中或等著選的戰敗時，引擎不收這筆帳：回傳原因，不當成成功
      const why = eng.ledger([{ op, delta }])
      if (why) useUi().toast(why, 'warn')
    } catch { useUi().toast('錢不夠。', 'warn') }
  }
  const money = reactive({
    get acc() { return eng.money.cred }, set acc(v: number) { pay('cred', v) },
    get cash() { return eng.money.cash }, set cash(v: number) { pay('cash', v) },
    get fav() { return fav.value }, set fav(v: number) { fav.value = v },
  })
  const hostility = reactive<Record<string, number>>({ 緋櫻: 62, 野良: 30, 伊甸園: 18 })
  const character = reactive(structuredClone(PROTAGONIST))
  const party = reactive(structuredClone(PARTY))
  // ---- 第二版 ----
  const basics = reactive<Record<string, number>>({ ...START_BASICS })
  const learned = ref<string[]>([...START_LEARNED])
  /** 最近一場戰鬥的結果：戰鬥畫面離開時寫，委託頁讀了推進階段（不進存檔） */
  const lastBattle = ref<{ kind: 'real' | 'net' | 'opinion' | 'subnet' | 'scene'; result: string; text: string; rounds?: number; crits?: number; downs?: number; lethal?: number } | null>(null)
  const snapshots = ref<Snapshot[]>([])
  /** 紀錄：引擎的報告轉成的（最新的在最前面） */
  const log = computed<LogEntry[]>(() => eng.log)

  const timeLabel = computed(() => {
    const h = Math.floor(minutes.value / 60) % 24, m = minutes.value % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  })
  // 星期與離收租日（週一）幾天：問引擎的時鐘（CORE_RULES 7.4 節）
  const clock = computed(() => eng.clock)
  const weekday = computed(() => WEEKDAYS[clock.value.weekday])
  /**
   * 到下一次收租還有幾天：看引擎的帳單預覽說下一次結算是哪一天（週一 06:00；0ik ⑩）。
   * 週一 06:00 之前還沒結過，是 0 天（今天收租）；結過之後才是 7 天後。以前只看星期，週一凌晨就寫成 7 天，錢卻還沒扣。
   */
  const billIn = computed(() => {
    try { return Math.max(0, eng.bills.preview().at.day - eng.state.time.day) } catch { return clock.value.daysToMonday === 0 ? 7 : clock.value.daysToMonday }
  })
  // 所在地的真相在引擎（features/world 的 worldView）：這裡是投影。區的資料（治安、風格）還是舊的示意資料，由區的 id 對上。
  const where = computed(() => eng.world.view())
  const district = computed(() => DISTRICTS.find(d => d.id === where.value.district?.id) ?? DISTRICTS[0])
  /**
   * 人在牆外的哪個地方（沉船帶、深海、暗礁的通路、群落與渡口；0il ②）：這幾件事開著時引擎記的所在還是走進網內之前的接入點（例：鯨落的老攤），
   * 狀態列、日誌地點、主畫面抬頭改寫這裡。不在牆外是 null，照引擎說的所在。
   */
  const netPlace = computed(() => netPlaceOf({ net: eng.net.view(), outside: eng.outside.where(), deep: eng.deep.view(), wreck: eng.wreck.view(), reef: eng.reef.view(), colony: eng.colony.view() }))
  /** 狀態列的區名：引擎說在哪一區就是哪一區（內海不在舊的示意區表裡，退回第一區會寫成蜂巢；0ik ⑨）；在牆外寫牆外那件事的區（0il ②） */
  /** 在車上（不是月台）時現在停的站：[區名, 線名・站名站]（引擎的 rideView.where；引擎的所在在車上不動，下車才搬；0je） */
  const ridePlace = computed(() => { void eng.state; const w = eng.transit.ride()?.where; return w && w.length > 1 ? { district: w[0]!, block: w.slice(1).join('・') } : null })
  const districtName = computed(() => netPlace.value?.district ?? ridePlace.value?.district ?? where.value.district?.name ?? district.value.name)
  /** 狀態列與日誌的街區名：在牆外寫海域、船、群落的名字（0il ②） */
  const blockName = computed(() => netPlace.value?.block ?? ridePlace.value?.block ?? where.value.block?.name ?? '')
  const loc = reactive({
    get district(): DistrictId { return district.value.id },
    get block(): string { return where.value.block?.name ?? '' },
    /** 舊存檔的欄位（設施在引擎的 world.view().facility；這裡不再有舊的設施資料） */
    get facility(): string | null { return null },
  })
  const placeLabel = computed(() => (netPlace.value ? [netPlace.value.district, netPlace.value.block] : ridePlace.value ? [ridePlace.value.district, ridePlace.value.block] : [where.value.district?.name, where.value.block?.name, where.value.facility?.name]).filter(Boolean).map((x) => placeShort(x as string)).join(' · '))
  /** 狀態列的敵對值：引擎的量表（舊的 hostility 只剩舊系統自己讀寫） */
  const topHostility = computed(() => eng.hostilityTop(2))

  function advance(mins: number) {
    if (mins <= 0) return
    const why = eng.commit({ summary: '時間過去', action: 'ui.time', changes: [{ op: 'time', minutes: mins }] }, { attach: true })
    if (why) useUi().toast(why, 'warn')
  }
  /** 舊系統寫一則紀錄：正文、引言、網內的段落接成正文，變化的字放在 results，交給引擎提交成一份報告。 */
  function addLog(e: Omit<LogEntry, 'id' | 'time' | 'place'> & { place?: string }) {
    const prose = [...e.prose, ...(e.quotes ?? []), ...(e.net ?? [])]
    const why = eng.commit({ summary: e.prose[0] ?? '', prose, results: (e.changes ?? []).map(c => c.text), place: e.place ?? placeLabel.value })
    if (why) useUi().toast(why, 'warn')
  }
  // ---- 存檔（lib/save.ts） ----
  /** 存檔裡的狀態：全部是可以 JSON 化的東西。 */
  function serialize() {
    return JSON.parse(JSON.stringify({
      money: { fav: money.fav }, hostility: { ...hostility }, character: { ...character }, party: [...party],
      loc: { ...loc },
      basics: { ...basics }, learned: learned.value,
    })) as SaveShape
  }
  type SaveState = SaveShape
  /** 讀回一份狀態。v1 的存檔少了第二版的欄位：少的保留現在的值。 */
  function hydrate(d: Partial<SaveState>) {
    // 帳戶與現金是引擎管的，讀檔不碰（舊存檔裡的 acc、cash 忽略）；這裡只有好感點
    if (typeof d.money?.fav === 'number') money.fav = d.money.fav
    if (d.hostility) Object.assign(hostility, d.hostility)
    if (d.character) Object.assign(character, structuredClone(d.character))
    if (d.party) party.splice(0, party.length, ...structuredClone(d.party))
    // 所在地在引擎的存檔裡（loc 是舊存檔的欄位，讀的時候不碰）
    if (d.basics) Object.assign(basics, d.basics)
    if (d.learned) learned.value = [...d.learned]
    // d.inventory、d.equip、d.quick、d.coatClosed、d.npcs、d.nightLearned、d.params、d.tendency、d.fame、d.sexRecord、d.dyes 是舊存檔的假背包、裝備、快捷列、NPC、夜課、參數、傾向、名聲、性經歷記錄與染色（都在引擎裡了）：讀到就略過
    // d.pending、d.guides 是舊存檔的假待處理與假指南紀錄：待處理由引擎排（pendingList）、指南紀錄在引擎的存檔裡（guides），讀到就略過
    // d.vehicles 與 d.wrecked 是舊存檔的假載具（自己的車搬進引擎的 ext.vehicles 之後不再存在畫面的 store）：讀到就略過，不搬進引擎
    // d.mech 是舊存檔的假機甲：機甲搬進引擎之後不再存在畫面的 store，讀到就略過
    // d.home 是舊存檔（第 3 版）的家園：家園搬進引擎之後不再存在畫面的 store，讀到就略過
  }
  function saveMeta(kind: '手動' | '自動' | '快照' = '手動') {
    return { label: `第 ${day.value} 天 ${timeLabel.value}・${placeLabel.value}`, day: day.value, time: timeLabel.value, place: placeLabel.value, savedAt: new Date().toISOString(), kind }
  }
  function packed(kind: '手動' | '自動' | '快照' = '手動') { return packSave(serialize(), saveMeta(kind)) }

  /**
   * 戰鬥開打前的快照（地下城、子網這些還沒搬進引擎的舊戰場用）：只留最新的一份。
   * 委託副本的「入口」「階段」快照在引擎裡（state.snapshots，kind entry、stage；撤退與回到階段開始時都是引擎的回退），不在這裡。
   */
  let snapSeq = 1
  function takeSnapshot(kind: '戰鬥', label: string) {
    const s: Snapshot = { id: `snap${snapSeq++}`, kind, label, at: `第 ${day.value} 天 ${timeLabel.value}`, state: JSON.stringify(serialize()), engine: eng.save() }
    snapshots.value = snapshots.value.filter(x => x.kind !== kind)
    snapshots.value.push(s)
    return s
  }
  /** 回退：保留紀錄、性經歷記錄與共同記憶。 */
  function rollback(id: string) {
    const s = snapshots.value.find(x => x.id === id)
    if (!s) return
    const now = { ...serialize(), log: [] as unknown[] }
    const snap = { ...(JSON.parse(s.state) as SaveState), log: [] as unknown[] }
    const note = { prose: [`這一段經歷被收回了：時間回到${s.label}（${s.at}）。發生過的事你還記得。`] }
    hydrate(rollbackKeeping(now as never, snap as never, note) as Partial<SaveState>)
    // 時間、錢、紀錄在引擎：引擎的時間只往前，所以用快照裡的引擎存檔讀回去（連回退的堆疊一起清掉）
    if (s.engine) eng.rewind(s.engine, note.prose[0]!)
    else addLog(note)
  }

  return {
    day, minutes, money, hostility, character, party, loc, log,
    timeLabel, weekday, billIn, district, districtName, blockName, netPlace, placeLabel, topHostility,
    advance, addLog,
    basics, learned, lastBattle, snapshots,
    serialize, hydrate, saveMeta, packed, takeSnapshot, rollback,
  }
})
