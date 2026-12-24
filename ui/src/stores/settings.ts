import { defineStore } from 'pinia'
import { reactive, watch } from 'vue'
import { copyPreset, type DiffTable } from '../lib/difficulty'
import { THEME_FILTER_DEFAULTS, aiSettingsFromUi, uiFromAiSettings } from '../lib/engineView'
import { KNOBS } from '../lib/creationKnobs'
import { LOG_KEEP_DEFAULT, logKeepOf } from '@engine/src'
import { LOG_TIER_DEFAULT, normalizeLogTier, type LogTier } from '../lib/logTier'
import { DEFAULT_LOG_ORDER, LOG_PAGE, normalizeOrder, normalizePage, type LogOrder } from '../lib/logWindow'
import { useEngine } from './engine'
import { applyUiLanguage, type UiLanguage } from '../i18n/uiScript'
import { setOutputLanguage, type OutputLanguage } from '../i18n/outputScript'

/**
 * 設定（UI.md 第 15 節）。「顯示」那一頁是這台機器的偏好，存在 localStorage；
 * 存檔規則與內容篩選跟著存檔走，這裡只是假資料。
 */
const KEY = 'cpp-ui-settings-v1'
/** AI 設定的儲存鍵：引擎的形狀（cpp-ai-v1，蛇形欄位、開關是 0／1）。舊鍵只在第一次讀一次，之後只讀寫這個鍵。 */
const AI_KEY = 'cpp-ai-v1'

const defaults = {
  // AI 開關
  useAi: true, judgeFree: true, judgeShift: true, judgeEvent: true, narrate: true, polish: false, clampRequested: true, agentMode: false,
  /** 成人場景的 AI：off 只有整場的正文、closing 只有進場與收尾（預設）、full 每回合都問（花費高） */
  sceneAi: 'closing' as 'off' | 'closing' | 'full',
  /** 未登錄零件交貨走不走 AI（寫名字、說明與怪癖那一句；關掉用預設清單） */
  partAi: true,
  /** 判讀與文字槽的逐個開關（鍵是引擎的 id，沒寫的當開）：和 AI 總開關、同名的背景開關兩邊都開才算開 */
  aiIntents: {} as Record<string, boolean>,
  aiTexts: {} as Record<string, boolean>,
  // 內容篩選（LEWD_SYSTEM 第 9 節的一部分）
  filterRestraint: true, filterDollChip: true, filterPublic: true, filterContract: true,
  /** 身體的私密描寫：建角的「私處」與角色的成人分頁（第三版） */
  filterIntimateBody: true,
  /** 引擎認得的其餘題材（LEWD_SYSTEM 第 9 節）：一項一個開關，直接對到存檔規則的 contentOff */
  filterPcUnwilling: true, filterTargetUnwilling: true, filterContractDom: true, filterNtr: true, filterBlacktape: true,
  filterMale: true, filterFemale: true, filterFemboy: true, filterTrans: true, filterFuta: true, filterFluid: true,
  /** 流竄 AI 的題材（LEWD_SYSTEM 第 9 節）：一個題材一個開關（filterTheme_<題材 id>），預設開；舊存檔沒有這些鍵時照預設（load 先鋪預設）。 */
  ...THEME_FILTER_DEFAULTS,
  // 遊戲
  difficulty: '普通' as '故事' | '簡單' | '普通' | '困難' | '傳奇' | '自訂',
  /** 自訂難度的係數表（BALANCE 7.3 節）；選自訂時從一個預設複製 */
  customDiff: copyPreset('普通') as DiffTable,
  /** 帳單倍率 ×0～2（FIXER 第 4 節；0 是不結算）；畫面上的四個檔位只是它的快捷（lib/bills.ts） */
  billMult: 1,
  /** 歷練倍率 ×0.5～2（CORE_RULES 7.1 節） */
  xpMult: 1,
  /** 建角各步驟就地調的起始數字（M7-ui-creation-knobs；預設讀引擎的 DEFAULT_RULES，範圍在 lib/creationKnobs.ts）：特質點沿用舊名，其餘跟引擎的鍵同名 */
  traitPoints: KNOBS.traitPoints.def,
  startSkillPoints: KNOBS.startSkillPoints.def,
  startSkillMax: KNOBS.startSkillMax.def,
  startCyberPoints: KNOBS.startCyberPoints.def,
  startXp: KNOBS.startXp.def,
  startMoney: KNOBS.startMoney.def,
  defeatView: '一律看' as '一律看' | '可以跳過' | '不看',
  defeatTakeGear: true,
  rosterDeath: false,
  fastTravel: true,
  /** 成人場景的操作（LEWD_SYSTEM 3.5 節第八點）：精簡版由引擎自動接線、不顯示部位與連接；完整版自己選部位。下一場生效 */
  sceneMode: 'simple' as 'simple' | 'full',
  // 顯示
  /** 介面語言（繁體／簡體，docs/art/UI.md 的「繁簡轉換」）：畫面上的字在顯示時轉換，資料與存檔一律繁體；這台機器的偏好，舊設定讀進來是繁體 */
  uiLanguage: 'zh-Hant' as UiLanguage,
  /** AI 的輸出語言：送出的提示詞轉成哪一種寫法、AI 寫的正文用哪一種；和介面語言分開 */
  language: 'zh-Hant' as OutputLanguage,
  fontSize: 'normal' as 'small' | 'normal' | 'large',
  proseFont: '黑體' as '黑體' | '宋體',
  reduceMotion: false,
  neon: '標準' as '關' | '弱' | '標準',
  districtAccent: true,
  foldAdult: false,
  /** 日誌的方向（M7-log-ui；M7-plan 9.32 EO）：新的在最上面（預設）或最下面；判定卡永遠在最新的那一頭，切了馬上生效 */
  logOrder: DEFAULT_LOG_ORDER as LogOrder,
  /** 日誌每一則先畫一塊「摘要」（引擎報告的簡述）再畫正文（UI-LOG-1）；關掉時有正文的那一則只畫正文，沒有正文的照樣畫摘要（那是它唯一的內容） */
  logSummary: true,
  /** 日誌最低顯示到第幾層（0ld）：1 全部（預設，和以前一樣）、2 藏流水、3 只看正文類、4 只看正文；系統記帳（走路、記帳等）不管選哪個都藏。顯示時才算層，不進存檔 */
  logTier: LOG_TIER_DEFAULT as LogTier,
  /** 完整保留最近幾則日誌（M7-log-ui-2；M7-plan 9.32 ES）：存檔時比這更舊的紀錄整理成只有文字的精簡紀錄。範圍 50～5000 是引擎的（logKeepOf），這台機器的偏好、不進存檔 */
  logKeep: LOG_KEEP_DEFAULT as number,
  /** 日誌一次畫幾則、每次「載入更早的紀錄」多載幾則（EZ；範圍 10～200） */
  logPage: LOG_PAGE as number,
  logMore: LOG_PAGE as number,
  guidePopups: true,
  // AI 工坊（PROMPTS 2.14 節）：設定裡也有的項目和這裡是同一個值
  tradeProse: true,
  combatProse: '結束時整場寫一次' as '結束時整場寫一次' | '每回合一小段',
  aiRecord: { sexRecord: true, todayGoods: true, newPeople: true, npcNews: true, streamGoal: true, danmaku: true, footageTitle: true } as Record<string, boolean>,
  onlyQuery: false,
  hooks: { agent_hook: true, agent_event: true, agent_night: true, agent_commission: true, agent_flavor: true } as Record<string, boolean>,
  hookLimits: { event: 3, hook: 1, other: 10 },
  retries: 1,
  chainRow: '一直展開' as '出錯時展開' | '一直展開' | '隱藏',
  /** 每個任務用哪個來源（AI_TASKS 第 4 節的 30 個任務） */
  taskSource: {} as Record<string, string>,
  /** 備用模型：任務 → 來源的名字（設定的「AI 來源」頁；沒有就是沒有備用） */
  taskFallback: {} as Record<string, string>,
  /** 成人路由：成人任務的鍵 → 來源的名字（沒有就和一般的來源相同） */
  adultSource: {} as Record<string, string>,
  /** 每個任務的參數（引擎的 AiSettings.params；鍵 * 是沒有另外設定的任務用的；M7-ui-workshop-b） */
  taskParams: {} as Record<string, { effort?: string; temperature?: number; maxTokens?: number }>,
  promptSet: '預設組',
}
export type Settings = typeof defaults
/** 以前存過、現在沒有的欄位：引擎沒有對應的規則（報酬倍率、額外飾品格），或改由別的欄位推出來（帳單檔位看 billMult）；讀到就丟掉 */
const RETIRED = ['moneyMult', 'extraAccessory', 'billRule']

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const v = { ...structuredClone(defaults), ...JSON.parse(raw) } as Settings
      for (const k of RETIRED) delete (v as Record<string, unknown>)[k]
      // 第四版：難度照 BALANCE 的名字（原本「輕鬆」「殘酷」）
      const OLD: Record<string, Settings['difficulty']> = { 輕鬆: '簡單', 殘酷: '傳奇' }
      if (OLD[v.difficulty as string]) v.difficulty = OLD[v.difficulty as string]
      v.uiLanguage = v.uiLanguage === 'zh-Hans' ? 'zh-Hans' : 'zh-Hant'
      v.language = v.language === 'zh-Hans' ? 'zh-Hans' : 'zh-Hant'
      v.logOrder = normalizeOrder(v.logOrder)
      v.logKeep = logKeepOf(v.logKeep)
      v.logTier = normalizeLogTier(v.logTier)
      v.logPage = normalizePage(v.logPage)
      v.logMore = normalizePage(v.logMore)
      // AI 那一份只帶自己有的鍵、整個換掉巢狀欄位：讀完再補一次
      return fillNested(withAi(fillNested(v)))
    }
  } catch { /* 私密視窗或被擋：用預設值 */ }
  return fillNested(withAi(structuredClone(defaults)))
}

/** 巢狀欄位缺的鍵補預設、整個壞掉（null、不是物件）的換成預設（S5a-22；舊版、匯入的設定）。 */
function fillNested(v: Settings): Settings {
  const obj = (x: unknown): object => (x && typeof x === 'object' && !Array.isArray(x) ? x : {})
  const fill = <T extends object>(def: T, x: unknown): T => ({ ...structuredClone(def), ...obj(x) }) as T
  const diff = defaults.customDiff
  const custom = fill(diff, v.customDiff)
  for (const g of ['boss', 'low12', 'low3', 'low45'] as const) custom[g] = fill(diff[g], custom[g])
  return { ...v, aiRecord: fill(defaults.aiRecord, v.aiRecord), hooks: fill(defaults.hooks, v.hooks), hookLimits: fill(defaults.hookLimits, v.hookLimits), customDiff: custom }
}

/** AI 欄位以新鍵為準；新鍵還沒有時，用目前的值（來自舊鍵或預設）轉一次寫進去。 */
function withAi(v: Settings): Settings {
  try {
    const raw = localStorage.getItem(AI_KEY)
    if (raw) return { ...v, ...uiFromAiSettings(JSON.parse(raw)) } as Settings
    localStorage.setItem(AI_KEY, JSON.stringify(aiSettingsFromUi(v)))
  } catch { /* 存不了就算了 */ }
  return v
}

export const useSettings = defineStore('settings', () => {
  const s = reactive<Settings>(load())
  const eng = useEngine()
  // AI 開關改了就交給引擎（引擎只收設定物件）
  watch(() => aiSettingsFromUi(s), () => eng.setAi(s), { immediate: true })
  // 完整保留最近幾則日誌：交給引擎（引擎夾範圍；存檔時照它整理）。每次重建 Game 之後 store 自己再設一次
  watch(() => s.logKeep, (n) => eng.setLogKeep(n), { immediate: true })
  // 日誌分層（0ld）：最低層加上影響分層的兩個設定（AI 與寫正文、交易寫正文）交給 store 的日誌濾網
  watch(() => ({ min: normalizeLogTier(s.logTier), narrate: s.useAi && s.narrate, tradeText: s.tradeProse }), (c) => eng.setLogTier(c), { immediate: true })
  // 成人場景的模式：交給引擎（下一場生效）
  watch(() => s.sceneMode, (m) => eng.scene.setMode(m === 'full' ? 'full' : 'simple'), { immediate: true })
  function apply() {
    const root = document.documentElement
    root.dataset.fontSize = s.fontSize
    root.dataset.reduceMotion = String(s.reduceMotion)
    root.dataset.accent = s.districtAccent ? 'on' : 'off'
    root.dataset.neon = s.neon
    root.dataset.proseFont = s.proseFont === '宋體' ? 'serif' : 'sans'
    applyUiLanguage(s.uiLanguage)
    setOutputLanguage(s.language)
  }
  watch(s, () => {
    apply()
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
      localStorage.setItem(AI_KEY, JSON.stringify(aiSettingsFromUi(s)))
    } catch { /* 存不了就算了 */ }
  }, { deep: true })
  // 「目前的提示詞組」不是偏好，是 AI 工坊現在真的在用的那一組的名字：恢復預設不換組，名字也不改
  function reset() { Object.assign(s, structuredClone(defaults), { promptSet: s.promptSet }) }
  function isDefault<K extends keyof Settings>(k: K) { return JSON.stringify(s[k]) === JSON.stringify(defaults[k]) }
  return { s, apply, reset, isDefault, defaults }
})
