import type { Change, LogArchiveEntry, Report, ReportThinking, TokenTally } from '@engine/src'
import type { ContentTag, GenderId, SaveRules } from '@engine/src'
import { NET_BEAT_MARK, CONTENT_TAG_INFO, DEGREE_NAME, GENDER_IDS, blankState, contentTagName, createKernel, formatTime, reportParagraphs, GUIDE_ACTION, RULES_ACTION, foldDigest, THEMES, themeOffTags } from '@engine/src'
import { RULES_PACK } from '@engine/data'
import { diffTableOf, enemyCoefOf, type DiffTable } from './difficulty'
import { placeShort, tidyTitle } from './displayName'

/**
 * 把引擎的東西轉成畫面要的樣子（純函式，不寫規則）：
 * 介面的 AI 設定 → 引擎的 AI 設定；一份報告 → 紀錄的一則。
 */

/** 介面設定（stores/settings.ts 的 Settings）裡 AI 相關的欄位。全部選用：沒給的欄位引擎用預設值。 */
export interface UiAiFields {
  useAi: boolean
  judgeFree: boolean
  judgeShift: boolean
  judgeEvent: boolean
  clampRequested: boolean
  narrate: boolean
  tradeProse: boolean
  combatProse: string
  polish: boolean
  agentMode: boolean
  onlyQuery: boolean
  /** 成人場景的 AI：off 只有整場的正文、closing 進場與收尾、full 每回合都問（引擎 sceneAi；沒給用預設 closing） */
  sceneAi: string
  /** 未登錄零件交貨走不走 AI（引擎 partAi；沒給是開）：關掉時名字、說明與怪癖那一句用預設清單的 */
  partAi: boolean
  /** 判讀的逐個開關（鍵是判讀的 id，沒寫的當開；引擎的 intents） */
  aiIntents: Record<string, boolean>
  /** 文字槽的逐槽開關（鍵是文字槽的 id，沒寫的當開；引擎的 texts） */
  aiTexts: Record<string, boolean>
  /** AI 工坊的「用 AI／照規則」：其中彈幕、目標的說法、素材標題三項是引擎的背景開關（bg_stream_chat、bg_stream_goal、bg_footage_caption），和上面該槽的開關兩邊都開才算開 */
  aiRecord: Record<string, boolean>
  hooks: Record<string, boolean>
  hookLimits: { hook?: number; event?: number; other?: number }
  retries: number
  chainRow: string
  taskSource: Record<string, string>
  /** 備用模型：任務 → 來源的名字（引擎 fb；M7-ai-providers） */
  taskFallback: Record<string, string>
  /** 成人路由：成人任務的鍵（narrate_adult、scene、aftercare、npc_news_adult、image_adult）→ 來源的名字（引擎 adult） */
  adultSource: Record<string, string>
  /** 每個任務的參數：任務 id（或 * ）→ effort、temperature、maxTokens（引擎 params；不合法的由引擎丟掉） */
  taskParams: Record<string, { effort?: string; temperature?: number; maxTokens?: number }>
}

const bit = (b: boolean): 0 | 1 => (b ? 1 : 0)

/** AI 工坊「記錄」裡的三項，對到引擎舊的背景開關 */
const BG_KEYS: Array<[string, string]> = [['streamGoal', 'bg_stream_goal'], ['danmaku', 'bg_stream_chat'], ['footageTitle', 'bg_footage_caption']]
const CHAIN_ROW: Record<string, number> = { 出錯時展開: 0, 一直展開: 1, 隱藏: 2 }
const HOOK_KEYS: Array<[string, string]> = [
  ['agent_hook', 'hook_text'], ['agent_event', 'hook_block'], ['agent_night', 'hook_night'], ['agent_commission', 'hook_comm'], ['agent_flavor', 'hook_shop'],
]

/** 介面的設定轉成引擎的 AI 設定（cpp-ai-v1 的形狀，開關是 0／1）。左邊沒給的欄位不輸出，引擎用預設值。 */
export function aiSettingsFromUi(s: Partial<UiAiFields>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const flag = (from: keyof UiAiFields, to: string): void => { if (s[from] !== undefined) out[to] = bit(Boolean(s[from])) }
  flag('useAi', 'ai')
  flag('judgeFree', 'judge_free')
  flag('judgeShift', 'judge_work')
  flag('judgeEvent', 'judge_other')
  flag('clampRequested', 'clamp_asked')
  flag('narrate', 'narrate')
  flag('tradeProse', 'trade_text')
  if (s.partAi !== undefined) out.partAi = Boolean(s.partAi)
  if (s.aiIntents && Object.keys(s.aiIntents).length > 0) out.intents = { ...s.aiIntents }
  if (s.aiTexts && Object.keys(s.aiTexts).length > 0) out.texts = { ...s.aiTexts }
  for (const [from, to] of BG_KEYS) if (s.aiRecord?.[from] !== undefined) out[to] = bit(s.aiRecord[from]!)
  if (s.combatProse !== undefined) out.combat_text = s.combatProse === '每回合一小段' ? 1 : 0
  if (s.polish !== undefined) out.polish = { free: bit(s.polish) }
  flag('agentMode', 'agent')
  flag('onlyQuery', 'query_only')
  if (s.sceneAi === 'off' || s.sceneAi === 'closing' || s.sceneAi === 'full') out.sceneAi = s.sceneAi
  for (const [from, to] of HOOK_KEYS) if (s.hooks?.[from] !== undefined) out[to] = bit(s.hooks[from]!)
  if (s.hookLimits) {
    const l = s.hookLimits
    if (l.hook !== undefined) out.lim_hook = l.hook
    if (l.event !== undefined) out.lim_event = l.event
    if (l.other !== undefined) for (const k of ['lim_visit', 'lim_night', 'lim_comm', 'lim_shop']) out[k] = l.other
  }
  if (s.retries !== undefined) out.retry = { '*': s.retries }
  if (s.chainRow !== undefined && CHAIN_ROW[s.chainRow] !== undefined) out.chainbar = CHAIN_ROW[s.chainRow]
  if (s.taskSource !== undefined) out.src = s.taskSource
  if (s.taskFallback !== undefined) out.fb = s.taskFallback
  if (s.adultSource !== undefined) out.adult = s.adultSource
  if (s.taskParams !== undefined && Object.keys(s.taskParams).length > 0) out.params = JSON.parse(JSON.stringify(s.taskParams))
  return out
}

export interface EngineLogEntry {
  id: string
  time: string
  place: string
  /** 摘要（報告的 outcome.summary：交給 AI 寫正文的「這一步發生了什麼」；AI 關閉時就是戰報）。有沒有正文都有；舊格式的紀錄（測試與預覽）沒有這個欄位，整段當正文 */
  summary?: string
  /** 正文的段落；沒有正文時是摘要那一句（舊的相容；兩段式的畫面看 hasText，沒正文就不畫正文區） */
  prose: string[]
  roll?: { skill: string; die: number; mod: number; dc: number; result: '大成功' | '成功' | '失敗' | '大失敗'; twist?: string; rerolls?: number; /** 身體狀況扣的（重傷 −2……），一項一句；沒有就不帶 */ hurt?: string[] }
  /** LogView 與舊的紀錄共用的欄位；引擎的報告沒有這兩種，永遠不放 */
  quotes?: string[]
  net?: string[]
  changes: Array<{ text: string; kind?: 'plus' | 'minus' }>
  notices: string[]
  /** 問了 scene_gate 而沒有進場景的那一句（clamps 的 chain.gate；0h3 N4）：和一般提醒分開，畫成一般字級；沒有就不帶這個欄位 */
  stays?: string[]
  /** 接續的事件沒有開成（timeline 的 event.chain_skip；0hu：只留在開發紀錄，玩家的日誌與結果卡不畫）：text 是引擎寫的整句「（…沒有發生：原因）」，reason 是原因（UI-ENGINE-I-1）。沒有就不帶這個欄位 */
  skips?: Array<{ text: string; reason: string }>
  /** 報告的種類（action、combat、event……） */
  kind: string
  /** 被撤退收回的經歷：內容照留，畫面標出來（SERIES 第 6 節） */
  retracted?: boolean
  /** 報告寫了正文（prose 是正文的段落；沒有時 prose 是摘要那一句）。M7-live-text：寫正文在背景時畫面靠它決定要不要換成即時正文 */
  hasText?: boolean
  /**
   * 戰報（FIX-scene-log；dev/adr/0082；UI.md 3.2 節）：這一則收掉了一段活動（戰鬥、成人場景、輿論戰）而且沒有正文時，引擎的 foldDigest：
   * 整場的經過一拍一行，網內的前面加「〔網〕」。有正文、不是結束那一則時沒有這個欄位
   */
  digest?: string[]
  /** 模型的思考（報告的 narration.thinking，原文；judge 是判定那幾步的、text 是寫正文的）。M7-live-text */
  thinking?: { judge?: string; text?: string }
}

/**
 * 在家待滿 3 小時的那一份報告（引擎 features/home 的 STAY_ACTION，值要一樣；測試鎖）：它只是替「家」的觸發點跟著時間走而發的，摘要永遠是「你在家待了好一陣子。」。
 * 自由行動、等待走過 3 小時整點時它接在行動結果後面提交，日誌（新的在最上面）最上面就多出這一則、把結果擠到第二則（0ge；0fz 重驗）。
 * 日誌不畫它；它帶的事件（觸發點 home）是另外的報告，照樣畫。
 */
export const HOME_STAY_ACTION = 'home.stay'

/**
 * 日誌不畫的報告（走路每一步一份、記帳、時間、背景補字、指南、在家待滿 3 小時、設定頁改 NPC 日子的規則與存檔規則）：完整的報告與封存的紀錄用同一份名單（M7-log-ui-2）。
 * 只是畫面的過濾，不是遊戲規則；這幾種報告照樣在引擎裡。
 */
/** 設定頁改 NPC 日子的規則（含誘惑的門檻）那一份報告：設定頁自己已經標出改過的值，日誌不再每改一次多一行（0i8；0i3 B） */
export const LIFE_RULES_ACTION = 'npc.life_rules'

/** quest.seen（開備忘錄時「你翻過〇〇的日誌」）不進正文（0jv-10） */
export const LOG_HIDDEN_ACTIONS: ReadonlySet<string> = new Set(['game.new', 'ui.money', 'ui.time', 'grid.move', 'text.fill', 'form.fill', GUIDE_ACTION, HOME_STAY_ACTION, 'event.chain_skip', LIFE_RULES_ACTION, RULES_ACTION, 'quest.seen'])

/** 走路報告摘要裡「走了 N 格。」那一句（核心的 gridWalk 寫的） */
const WALK_HEAD = /^走了 \d+ 格。/

/**
 * 這份報告日誌不畫嗎（0if）：LOG_HIDDEN_ACTIONS 的那幾種不畫，**但走路（grid.move）摘要裡除了「走了 N 格。」之外還有話時要畫**——
 * 走進監視器底下、被守衛看到、警戒到 60 或 100、被門擋住的原因都是寫在走路那一份報告的摘要裡（SITES 12.5「日誌寫原因」），整份藏起來玩家就看不到。
 * 只有「走了 N 格。」的走路照舊不畫。完整的日誌（engine store 的 log）與封存的紀錄（archiveRows）都問這一個函式。
 * 事件收尾（event.close）摘要是空的也不畫（0ll-F）：事件開著時改做自由行動，「你沒有照選項做」已經寫在自由行動那一則的最前面，
 * 收尾那一份沒有別的話要說（別的功能收尾時說的話才會寫進摘要，有就照畫）。
 */
export function logHidden(r: { action?: string; outcome?: { summary?: string }; summary?: string }): boolean {
  if (r.action === 'event.close') return (r.outcome?.summary ?? r.summary ?? '').trim() === ''
  if (r.action === undefined || !LOG_HIDDEN_ACTIONS.has(r.action)) return false
  if (r.action !== 'grid.move') return true
  const text = (r.outcome?.summary ?? r.summary ?? '').trim()
  return text.replace(WALK_HEAD, '').trim() === ''
}

/**
 * 「做之前最新一則」之後的報告（M7-log-ui-2；取代「做之前的報告數」的位置切片：存檔時舊的報告會被封存、位置會變，id 不會）。
 * before 是做之前最新一則的 id（沒有報告是 null，這一步的全算）；找不到那一則（不該發生）回空的，不猜。
 */
export function reportsAfter(reports: readonly Report[], before: string | null): Report[] {
  if (before === null) return reports.slice()
  const i = reports.findIndex((r) => r.id === before)
  return i < 0 ? [] : reports.slice(i + 1)
}

/** 封存的一則畫成的樣子（只有文字；沒有插圖操作、續寫、重寫、變更列表） */
export interface ArchiveRow {
  id: string
  archived: true
  kind: string
  time: string
  place: string
  /** 原報告的簡述（outcome.summary） */
  summary: string
  /** 玩家這一回合寫的原文 */
  input?: string
  /** 正文的段落（照引擎的分法）；沒有正文時是簡述那一句 */
  prose: string[]
  hasText: boolean
  /** 開場白（0cw／0dl）：併進這一則的那幾則的簡述（照時間順序；有才有） */
  covered?: string[]
  /** 正文沒過格式檢查的原因（和完整的報告同一個標記，沒有「重寫」） */
  unchecked: string[]
  thinking?: ReportThinking
  usage?: TokenTally
  adult?: true
  retracted?: true
  /** 封存的紀錄沒有變更列表（和完整報告共用的欄位，永遠空） */
  changes: []
  notices: []
}

/**
 * 封存的紀錄（引擎 logArchive().entries，舊到新）→ 畫出來的列（新的在前，和 log 同一個順序）。
 * 過濾與完整的日誌一樣（LOG_HIDDEN_ACTIONS）；地點的名字由 placeName 換（和日誌共用）；字原樣，不改寫、不篩選。
 */
export function archiveRows(entries: readonly LogArchiveEntry[], placeName: (loc: LogArchiveEntry['location']) => string, after?: LogArchiveEntry['location'], show: (e: LogArchiveEntry) => boolean = (e) => !logHidden(e)): ArchiveRow[] {
  const out: ArchiveRow[] = []
  // 開場白（0cw／0dl）：有正文的那一則 covers 列的幾則不另畫，它們的摘要接在那一則的摘要後面（照時間順序；沒有正文的那一則 covers 不算）
  const coveredBy = new Map<string, string>()
  for (const e of entries) if (e.text && e.covers?.length) for (const id of e.covers) coveredBy.set(id, e.id)
  const coveredSums = new Map<string, string[]>()
  for (const e of entries) {
    const by = coveredBy.get(e.id)
    if (by !== undefined && e.summary) coveredSums.set(by, [...(coveredSums.get(by) ?? []), e.summary])
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i]!
    if (coveredBy.has(e.id)) continue
    if (!show(e)) continue
    // 報告的 location 是動身前的位置（DATA 任務點「走進」的定義）；封存的紀錄沒有變更列表，「做完之後在哪」看下一則動身前的位置（最後一則看 after：下一份完整報告的 location，沒給就用自己的）
    const loc = i + 1 < entries.length ? entries[i + 1]!.location : (after ?? e.location)
    const paras = e.text ? e.text.split(/\n+/).filter((x) => x.trim() !== '') : []
    out.push({
      id: e.id, archived: true, kind: e.kind, time: formatTime(e.time.start), place: placeShort(placeName(loc)), summary: e.summary,
      ...(e.input ? { input: e.input } : {}),
      prose: paras.length > 0 ? paras : [e.summary],
      hasText: paras.length > 0,
      ...(coveredSums.has(e.id) ? { covered: coveredSums.get(e.id)! } : {}),
      unchecked: e.unchecked ? [...e.unchecked] : [],
      ...(e.thinking && (e.thinking.judge || e.thinking.text) ? { thinking: e.thinking } : {}),
      ...(e.usage ? { usage: e.usage } : {}),
      ...(e.adult ? { adult: true as const } : {}),
      ...(e.retracted ? { retracted: true as const } : {}),
      changes: [], notices: [],
    })
  }
  return out
}

let plain: ReturnType<typeof createKernel> | null = null
function plainDescribe(changes: Change[]): string[] {
  plain ??= createKernel()
  return plain.changes.describe(blankState(0), changes)
}

/**
 * 報告裡「加進來」的角色的名字（0dy）：照報告裡的 actor.add 變更取 id → 名字（報告舊到新，新的蓋舊的）。
 * 事件臨時生成的人離場、角色被拿掉之後，狀態裡查不到他，變更晶片就靠這份補名字；只讀引擎寫進報告的資料，不猜。
 */
export function actorNamesFromReports(reports: ReadonlyArray<Pick<Report, 'changes'>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of reports) {
    for (const c of r.changes) {
      if (c.op !== 'actor.add') continue
      const a = (c as { actor?: { id?: unknown; name?: unknown } }).actor
      if (a && typeof a.id === 'string' && typeof a.name === 'string' && a.name.trim() !== '') out[a.id] = a.name
    }
  }
  return out
}

/** 舊系統（action 以 ui. 開頭）寫的紀錄，變化的字就放在 narration.results：引擎的變更描述不出東西時用它。 */
function legacyOr(report: Report, lines: string[]): string[] {
  return lines.length === 0 && report.action?.startsWith('ui.') ? report.narration?.results ?? [] : lines
}

/**
 * 即時正文換成段落（M7-live-text-ui-2）：引擎的 LiveText.text（結尾的 <covered> 引擎已經拿掉）照換行分段，空段落略過。
 * 紀錄、戰鬥、成人場景、事件視窗共用；只是顯示，不改寫字。
 */
export function liveParagraphs(text: string): string[] {
  return netMarked(text).split(/\n+/).filter((x) => x.trim() !== '')
}

/**
 * 寫作中的網內標記（0ip-B）：模型寫正文時用 <net>…</net> 包網內的段落，存檔時引擎把它換成〔網〕記號；串流到一半還沒換，玩家看到字面的 <net>。
 * 顯示時先照同一套換：<net> 換成〔網〕、</net> 拿掉，句尾剛寫到一半的標記（「<」「<ne」「</n」）先不顯示，等寫完整再處理。只是顯示，原文不改。
 */
export function netMarked(text: string): string {
  // 0jg：標記只留一個（模型自己在 <net> 裡寫了〔網〕、或舊存檔已經疊了兩個）；只動標記，不動字
  const one = new RegExp(`(?:${NET_BEAT_MARK}[^\\S\\n]*){2,}`, 'g')
  return text.replace(/<net>/g, NET_BEAT_MARK).replace(/<\/net>/g, '').replace(/<\/?(?:n(?:e(?:t)?)?)?$/, '').replace(one, NET_BEAT_MARK)
}

/**
 * 判定卡什麼時候要捲進畫面（M7-live-text-ui-2）：判定開始、換到下一步、停在半路（或換了停在哪一步）各是一個新的鍵；
 * 只有思考變長不算（思考框自己跟著捲）。沒有判定是空字串。鍵一變，判定卡就把自己捲進畫面。
 */
export function judgingScrollKey(v: { status: string; current?: string; failed?: string } | null): string {
  return v ? `${v.status}|${v.current ?? ''}|${v.failed ?? ''}` : ''
}

/** 這份報告裡被跳過的接續事件（timeline 的 event.chain_skip：data { event, chain, reason }）；句子與原因都是引擎寫的，只挑出來 */
export function chainSkips(report: Pick<Report, 'timeline'>): Array<{ text: string; reason: string }> {
  return report.timeline.filter((b) => b.tag === 'event.chain_skip').map((b) => ({ text: b.text, reason: String((b.data as { reason?: unknown } | undefined)?.reason ?? '') }))
}

/** 任務鏈問了 scene_gate 而沒有進場景時留的提醒的 path（shell/ai/sceneChains.ts） */
const GATE_PATH = 'chain.gate'

/**
 * 副本還沒開地圖時事件加的警戒（0h4）：加在人所在的那張地圖的量表上，同一份報告把那張量表設回原值、改記進副本的警戒。
 * 兩筆都在報告裡（對帳用），但玩家看到「警戒 +1　警戒 設為 0」像是加了又抹掉（0i8；batch5 N2）：同一個量表同一份報告先加減、後設值的，
 * 把後面那筆設值的藏起來（只是把量表還原，不是玩家要看的事）；單獨的設值（開地圖時的起始警戒）照常顯示。
 */
export function withoutMeterReset(changes: readonly Change[]): Change[] {
  const moved = new Set<string>()
  return changes.filter((c) => {
    if (c.op !== 'meter' || typeof c.key !== 'string') return true
    const id = `${String(c.kind)}:${c.key}`
    if (c.delta !== undefined) { moved.add(id); return true }
    return !(c.set !== undefined && moved.has(id))
  })
}

/** 規則表裡基本功的名字；沒給或查不到是空字串 */
function skillName(id: string | undefined): string {
  const e = id === undefined ? undefined : RULES_PACK.content.skill?.find((x) => x.id === id)
  return typeof e?.name === 'string' ? e.name : ''
}

/** 時間軸是整場戰鬥的報告 */
const WHOLE_BATTLE: ReadonlySet<string> = new Set(['battle.end', 'battle.abort'])

/** 漲了是壞事的（敵對值、警戒、追蹤度、感載、餘韻、沉溺、成癮、帳單）：顏色反過來。「感載上限」漲了是好事，不算 */
const BAD_WHEN_UP = /敵對值|警戒|追蹤度|感載(?!上限)|餘韻|沉溺|成癮|帳單/
/** 變更列的一格：plus 是好的（綠）、minus 是壞的（警示色），照意思不照正負號（長局 L10：敵對值 +14 是綠的、下降是紅的） */
export function changeChip(raw: string): { text: string; kind?: 'plus' | 'minus' } {
  // 追蹤度起點是負的（連動先壓下去）：寫 0 與還有多少緩衝，不寫負數（v0.1.7 重驗 F25）
  const text = raw.replace(/(追蹤度.* 設為 )-(\d+)$/, (_, head: string, n: string) => `${head}0（還有 ${n} 點緩衝）`)
  const up = text.includes('+') ? true : text.includes('−') ? false : undefined
  return up === undefined ? { text } : { text, kind: up !== BAD_WHEN_UP.test(text) ? 'plus' : 'minus' }
}

/** 一份報告轉成紀錄的一則（LogView 吃的樣子）。describe 沒給時用一個只有核心變更的核心來描述。 */
export function logEntryOf(report: Report, describe: (changes: Change[]) => string[] = plainDescribe, placeName?: (loc: Report['location']) => string): EngineLogEntry {
  // 標頭的地點用「做完之後在哪」：移動那一則寫抵達的地方，不寫出發地（報告的 location 是做之前的）
  const arrived = [...report.changes].reverse().find((c) => c.op === 'location') as { op: 'location'; to?: Report['location'] } | undefined
  const loc = arrived?.to ?? report.location
  const place = placeShort(placeName ? placeName(loc) : [loc.district, loc.block, loc.facility].filter((x): x is string => !!x).join(' · '))
  // 段落照引擎的分法（reportParagraphs：換行分）：正文插圖的「第幾段之後」數的就是它（M7-ui-image-b）。空行分段的正文結果和以前一樣
  const paras = report.narration?.text ? reportParagraphs(report) : []
  const prose = paras.length > 0 ? paras : [tidyTitle(report.outcome.summary)]
  const entry: EngineLogEntry = {
    id: report.id,
    kind: report.kind,
    time: formatTime(report.time.start),
    place,
    summary: tidyTitle(report.outcome.summary),
    prose,
    // 變更列和標題（摘要）同一句的不再畫一次（0gp：裝備頁按「扣上」，標題「外套扣上了。」下面的小標籤又寫一次）
    changes: legacyOr(report, describe(withoutMeterReset(report.changes))).filter((text) => text.trim() !== report.outcome.summary.trim()).map(changeChip),
    notices: (report.clamps ?? []).filter((c) => c.path !== GATE_PATH).map((c) => c.notice),
  }
  const stays = (report.clamps ?? []).filter((c) => c.path === GATE_PATH).map((c) => c.notice)
  if (stays.length > 0) entry.stays = stays
  // 整場戰鬥收成的那一則（battle.end、打到一半不打的 battle.abort）時間軸是整場，第一顆骰只是開場或第一槍，不是結果：不放擲骰卡（長局 L10、L11；r54）
  const beat = WHOLE_BATTLE.has(report.action ?? '') ? undefined : report.timeline.find((b) => b.roll)
  if (beat?.roll) {
    const r = beat.roll
    // 基本功 0 級時骰值沒有基本功那一項（核心濾掉 0 的加值），退回屬性名會把「機械」寫成「技術」：拍上帶了基本功名（commission.roll 的 data.skill_name；0i8）就用它
    const named = typeof beat.data?.skill_name === 'string' ? beat.data.skill_name : ''
    // 戰鬥的命中擲骰沒有基本功那一項（加值是武器、距離、瞄準）：拍的標籤是命中／落空／要害的就寫「命中」，不讓結果行只剩「1d20(16) + 5」（0ik⑩）
    const hitBeat = ['hit', 'miss', 'crit'].includes(beat.tag ?? '') && r.parts.some((p) => p.source === 'weapon' || p.source === 'range')
    // 都沒有時照檢定自己記的基本功（0 級的加值被濾掉；例：派去內海的人擲的那一顆，只剩路數與人手）
    // 技能與共鳴的加值（演技派 +2）來源也是 skill：要名字就是那一項基本功的才算，不然基本功 0 級時卡片會寫成加值的名字（hotfix 重驗）
    const own = skillName(r.skill)
    const base = r.parts.find((p) => p.source === 'skill' && (!own || p.label === own))
    const label = (base?.label ?? named) || (hitBeat ? '' : own) || (r.parts.find((p) => p.source === 'attr')?.label ?? '') || (hitBeat ? '命中' : '') || skillName(r.skill)
    // 屬性與基本功之外的加減一項一項寫出來（技能、共鳴、超重、重傷……）；戰鬥的命中加值項目多，照舊只寫身體狀況扣的
    const hurt = r.parts.filter((p) => p.value !== 0 && (hitBeat ? p.source === 'condition' && p.value < 0 : p.source !== 'attr' && p !== base))
      .map((p) => `${p.label} ${p.value < 0 ? '−' : '+'}${Math.abs(p.value)}`)
    entry.roll = {
      skill: label, die: r.natural, mod: r.parts.reduce((s, p) => s + p.value, 0), dc: r.dc,
      result: DEGREE_NAME[r.degree] as '大成功' | '成功' | '失敗' | '大失敗',
      // 重擲過幾次不能藏（UI 3.2 節）：有才帶
      ...(r.rerolls ? { rerolls: r.rerolls } : {}),
      ...(beat.twist ? { twist: beat.twist } : {}),
      ...(hurt.length ? { hurt } : {}),
    }
  }
  const skips = chainSkips(report)
  if (skips.length > 0) entry.skips = skips
  if (report.retracted) entry.retracted = true
  if (paras.length > 0) entry.hasText = true
  // AI 關著（或正文還沒寫）時的戰報：收掉一段活動的那一則才有（FIX-scene-log）
  if (paras.length === 0) {
    const digest = foldDigest(report)
    // 只有一拍、和摘要同一句（進場前先不做）：不再寫一次（v0.1.7 F26）
    if (digest && digest.join('').trim() !== report.outcome.summary.trim()) entry.digest = digest
  }
  const th = report.narration?.thinking
  if (th && (th.judge || th.text)) entry.thinking = { ...(th.judge ? { judge: th.judge } : {}), ...(th.text ? { text: th.text } : {}) }
  return entry
}

/** aiSettingsFromUi 的反向：讀 cpp-ai-v1（引擎的形狀）還原成介面的欄位。缺的、型別不對的欄位不輸出。 */
export function uiFromAiSettings(raw: unknown): Partial<UiAiFields> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out: Partial<UiAiFields> = {}
  const flag = (from: string, to: 'useAi' | 'judgeFree' | 'judgeShift' | 'judgeEvent' | 'clampRequested' | 'narrate' | 'tradeProse' | 'agentMode' | 'onlyQuery'): void => {
    if (typeof r[from] === 'number' || typeof r[from] === 'boolean') out[to] = Boolean(r[from])
  }
  flag('ai', 'useAi'); flag('judge_free', 'judgeFree'); flag('judge_work', 'judgeShift'); flag('judge_other', 'judgeEvent')
  flag('clamp_asked', 'clampRequested'); flag('narrate', 'narrate'); flag('trade_text', 'tradeProse'); flag('agent', 'agentMode'); flag('query_only', 'onlyQuery')
  if (typeof r.combat_text === 'number') out.combatProse = r.combat_text ? '每回合一小段' : '結束時整場寫一次'
  const polish = r.polish as Record<string, unknown> | undefined
  if (polish && typeof polish === 'object' && polish.free !== undefined) out.polish = Boolean(polish.free)
  const hooks: Record<string, boolean> = {}
  for (const [ui, eng] of HOOK_KEYS) if (r[eng] !== undefined) hooks[ui] = Boolean(r[eng])
  if (Object.keys(hooks).length) out.hooks = hooks
  const limits: { hook?: number; event?: number; other?: number } = {}
  if (typeof r.lim_hook === 'number') limits.hook = r.lim_hook
  if (typeof r.lim_event === 'number') limits.event = r.lim_event
  if (typeof r.lim_visit === 'number') limits.other = r.lim_visit
  if (Object.keys(limits).length) out.hookLimits = limits
  const retry = r.retry as Record<string, unknown> | undefined
  if (retry && typeof retry['*'] === 'number') out.retries = retry['*']
  if (typeof r.chainbar === 'number') out.chainRow = (['出錯時展開', '一直展開', '隱藏'] as const)[r.chainbar] ?? '出錯時展開'
  if (r.src && typeof r.src === 'object') out.taskSource = r.src as Record<string, string>
  if (r.fb && typeof r.fb === 'object') out.taskFallback = r.fb as Record<string, string>
  if (r.adult && typeof r.adult === 'object') out.adultSource = r.adult as Record<string, string>
  if (r.params && typeof r.params === 'object') out.taskParams = r.params as UiAiFields['taskParams']
  if (r.sceneAi === 'off' || r.sceneAi === 'closing' || r.sceneAi === 'full') out.sceneAi = r.sceneAi
  if (typeof r.partAi === 'number' || typeof r.partAi === 'boolean') out.partAi = Boolean(r.partAi)
  const flags = (v: unknown): Record<string, boolean> | undefined => {
    if (!v || typeof v !== 'object') return undefined
    const m: Record<string, boolean> = {}
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (typeof x === 'boolean' || x === 0 || x === 1) m[k] = Boolean(x)
    return Object.keys(m).length > 0 ? m : undefined
  }
  const intents = flags(r.intents), texts = flags(r.texts)
  if (intents) out.aiIntents = intents
  if (texts) out.aiTexts = texts
  return out
}

/**
 * 內容篩選裡的題材（設定的欄位 → 存檔規則 contentOff 的標籤）。引擎的封閉清單是 CONTENT_TAGS（core/rules/versions）；
 * 另外四項（拘束、公開、契約）是內容自己的標籤，引擎只做「帶這個標籤的條目不出現」，所以說明只寫這件事。
 * 名字與說明讀引擎的 CONTENT_TAG_INFO，內容自己的標籤（拘束、公開、契約）才是介面的字樣。
 */
/** 一個題材的全部寫法（引擎的 themeOffTags：id、中文名、tendency:名、流竄 AI 的 ai:／rogue:）。依 id 查。 */
const themeTags = (id: (typeof THEMES)[number]['id']): string[] => themeOffTags(THEMES.find((t) => t.id === id)!)
/** 已經有自己開關的題材（拘束、公開、NTR、性別流動）：它們的開關順便關掉同名的流竄 AI 題材，不另開一列。 */
const MERGED_THEMES = ['tg_bind', 'tg_exposure', 'tg_ntr', 'tg_genderfluid'] as const
/** 每個流竄 AI 題材一個開關（LEWD_SYSTEM 第 9 節；0bw）：鍵是 filterTheme_<題材 id>。 */
export type ThemeFilterKey = `filterTheme_${Exclude<(typeof THEMES)[number]['id'], (typeof MERGED_THEMES)[number]>}`
const THEME_LIST = THEMES.filter((t) => !(MERGED_THEMES as readonly string[]).includes(t.id))
export const THEME_FILTER_DEFAULTS = Object.fromEntries(THEME_LIST.map((t) => [`filterTheme_${t.id}`, true])) as Record<ThemeFilterKey, boolean>
const THEME_FILTER_TAGS = Object.fromEntries(THEME_LIST.map((t) => [`filterTheme_${t.id}`, themeOffTags(t)])) as Record<ThemeFilterKey, string[]>

export const FILTER_TAGS = {
  filterRestraint: ['restraint', ...themeTags('tg_bind')], filterDollChip: ['puppet_amnesia'], filterPublic: ['public', ...themeTags('tg_exposure')], filterContract: ['contract'], filterIntimateBody: ['intimate_body'],
  filterPcUnwilling: ['pc_unwilling'], filterTargetUnwilling: ['target_unwilling'], filterContractDom: ['contract_dom'], filterNtr: ['ntr', ...themeTags('tg_ntr')], filterBlacktape: ['blacktape'],
  filterMale: ['male_partner'], filterFemale: ['female_partner'], filterFemboy: ['femboy_partner'], filterTrans: ['trans_partner'], filterFuta: ['futa_partner'],
  filterFluid: themeTags('tg_genderfluid'),
  ...THEME_FILTER_TAGS,
} as Record<'filterRestraint' | 'filterDollChip' | 'filterPublic' | 'filterContract' | 'filterIntimateBody' | 'filterPcUnwilling' | 'filterTargetUnwilling' | 'filterContractDom' | 'filterNtr' | 'filterBlacktape' | 'filterMale' | 'filterFemale' | 'filterFemboy' | 'filterTrans' | 'filterFuta' | 'filterFluid' | ThemeFilterKey, readonly string[]>
export type FilterKey = keyof typeof FILTER_TAGS
/** 設定與建角的「內容篩選」列：每一項的名字與說明（開關關掉＝那個標籤進 contentOff）。 */
/** 內容自己的標籤（引擎的名字表沒有）：名字與說明是介面的字樣 */
const OWN_ROWS: Partial<Record<FilterKey, { name: string; hint: string }>> = {
  filterRestraint: { name: '拘束', hint: '關掉時，標了「拘束」或「束縛」題材的事件、任務、生命軌跡、體位與傾向的選項不出現，流竄 AI「絲」也不來。' },
  filterPublic: { name: '公開場合', hint: '關掉時，標了「公開」或「暴露」題材的事件、任務、生命軌跡、體位與傾向的選項不出現，場景地點是公共場所的成人場景選項也不出現，流竄 AI「本台」也不來。' },
  filterFluid: { name: '性別流動', hint: '關掉時，蜜腺療養院的「手術」分頁不出現，標了「性別流動」題材的事件與傾向的選項也不出現，流竄 AI「都可以」不來（身體療程分頁不受影響）。' },
  filterContract: { name: '契約', hint: '關掉時，標了「契約」的事件、生命軌跡與傾向的選項不出現（契約本身的面板與經濟面不受影響；契約的支配面看下面的「契約支配」）。' },
}
const FILTER_ORDER: FilterKey[] = ['filterRestraint', 'filterDollChip', 'filterPublic', 'filterContract', 'filterIntimateBody', 'filterPcUnwilling', 'filterTargetUnwilling', 'filterContractDom', 'filterNtr', 'filterBlacktape', 'filterMale', 'filterFemale', 'filterFemboy', 'filterTrans', 'filterFuta', 'filterFluid', ...(Object.keys(THEME_FILTER_TAGS) as ThemeFilterKey[])]
/** 流竄 AI 題材列的名字與說明：名字是題材的中文名（LEWD_SYSTEM 1.1 節的表），說明寫關掉時會怎樣。 */
const themeRow = (k: ThemeFilterKey): { name: string; hint: string } => {
  const t = THEME_LIST.find((x) => `filterTheme_${x.id}` === k)!
  return { name: t.name, hint: `關掉時，標了「${t.name}」題材的事件、任務、體位、夜課技能與傾向選項不出現，流竄 AI「${t.ai.join('」「')}」不來、不發委託，這個題材也不進事件。` }
}
/** 引擎認得的標籤：名字與說明讀引擎的 CONTENT_TAG_INFO（contentTagName 查名字），沒有的才用 OWN_ROWS；流竄 AI 的題材是 themeRow。 */
export const FILTER_ROWS: ReadonlyArray<{ k: FilterKey; name: string; hint: string }> = FILTER_ORDER.map((k) => {
  if (k.startsWith('filterTheme_')) return { k, ...themeRow(k as ThemeFilterKey) }
  const tag = FILTER_TAGS[k][0]!
  const own = OWN_ROWS[k]
  return { k, name: own?.name ?? contentTagName(tag), hint: own?.hint ?? CONTENT_TAG_INFO[tag as ContentTag]?.note ?? '' }
})
export type UiFilterFlags = { [K in FilterKey]?: boolean }

/**
 * 一局進行中的內容篩選（存檔規則 contentOff）與設定頁那一列開關的對應：一列對到 FILTER_TAGS 的一組標籤。
 * 開關關著＝那一組標籤有任何一個在 contentOff 裡；轉換只是標籤的增減，不判斷內容能不能出現（那是引擎的 contentOff 比對）。
 */
export const filterIsOn = (contentOff: readonly string[], k: FilterKey): boolean => !FILTER_TAGS[k].some((t) => contentOff.includes(t))
/** 把一列開關打開（拿掉那一組標籤）或關掉（加上那一組標籤）之後的 contentOff；其他標籤（不屬於任何一列的）原樣留著。輸出排序、去重（和引擎的 sanitizeRules 存的樣子一樣；引擎的 rules 變更自己也會先正規化再比，0iu-B，這裡排好只是讓畫面的值穩定）。 */
export function contentOffWith(contentOff: readonly string[], k: FilterKey, on: boolean): string[] {
  const tags = FILTER_TAGS[k]
  const rest = contentOff.filter((t) => !tags.includes(t))
  return [...new Set(on ? rest : [...rest, ...tags])].sort()
}

/** 難度、戰敗事件要不要看：設定頁的字 → 引擎的值 */
const DIFFICULTY_ID = { 故事: 'story', 簡單: 'easy', 普通: 'normal', 困難: 'hard', 傳奇: 'legend', 自訂: 'custom' } as const satisfies Record<string, SaveRules['difficulty']>
const DEFEAT_VIEW_ID = { 一律看: 'always', 可以跳過: 'skippable', 不看: 'never' } as const satisfies Record<string, SaveRules['defeatView']>

/** 設定頁的存檔規則轉成引擎的存檔規則（難度與自訂的係數、歷練與帳單的倍率、戰敗的設定、快速移動、名冊 NPC 會死、建角的起始數字、關掉的內容標籤）。沒給的不寫；夾值是引擎的。 */
export function rulesFromUi(s: { difficulty?: string; traitPoints?: number; startSkillPoints?: number; startSkillMax?: number; startCyberPoints?: number; startXp?: number; startMoney?: number; customDiff?: DiffTable; fastTravel?: boolean; rosterDeath?: boolean; xpMult?: number; billMult?: number; defeatView?: string; defeatTakeGear?: boolean } & UiFilterFlags): Record<string, unknown> {
  const D: Record<string, string> = DIFFICULTY_ID
  const out: Record<string, unknown> = {}
  if (s.difficulty && D[s.difficulty]) out.difficulty = D[s.difficulty]
  if (s.traitPoints !== undefined) out.startPerkPoints = s.traitPoints
  // 建角各步驟就地調的起始數字（M7-ui-creation-knobs）：設定的欄位跟引擎的鍵同名，夾值是引擎的 sanitizeRules
  if (s.startSkillPoints !== undefined) out.startSkillPoints = s.startSkillPoints
  if (s.startSkillMax !== undefined) out.startSkillMax = s.startSkillMax
  if (s.startCyberPoints !== undefined) out.startCyberPoints = s.startCyberPoints
  if (s.startXp !== undefined) out.startXp = s.startXp
  if (s.startMoney !== undefined) out.startMoney = s.startMoney
  // 自訂難度：三樣都送引擎的存檔規則（夾值是引擎的 sanitizeRules）
  if (s.difficulty === '自訂' && s.customDiff) { out.dcOffset = s.customDiff.dc; out.enemyCoef = enemyCoefOf(s.customDiff); out.prOffset = s.customDiff.pr }
  // 內容篩選：關掉的題材是引擎存檔規則的 contentOff（題材的 id：條目與傾向標籤的 tags 對得上它就不出現）
  const off = (Object.keys(FILTER_TAGS) as FilterKey[]).filter((k) => s[k] === false).flatMap((k) => [...FILTER_TAGS[k]])
  if (off.length) out.contentOff = off
  if (s.fastTravel !== undefined) out.fastTravel = s.fastTravel
  if (s.rosterDeath !== undefined) out.rosterDeath = s.rosterDeath
  if (s.xpMult !== undefined) out.xpMult = s.xpMult
  if (s.billMult !== undefined) out.billMult = s.billMult
  const view = (DEFEAT_VIEW_ID as Record<string, string>)[s.defeatView ?? '']
  if (view) out.defeatView = view
  if (s.defeatTakeGear !== undefined) out.defeatTakeGear = s.defeatTakeGear
  return out
}

/** 設定的「遊戲」頁看得到、一局進行中也能改的存檔規則（設定 store 的同名欄位；建角的起始數字與內容篩選不在這裡） */
export interface UiRules {
  difficulty: keyof typeof DIFFICULTY_ID
  customDiff: DiffTable
  xpMult: number
  billMult: number
  defeatView: keyof typeof DEFEAT_VIEW_ID
  defeatTakeGear: boolean
  rosterDeath: boolean
  fastTravel: boolean
}
const nameOf = <K extends string>(m: Record<K, string>, id: string): K => (Object.keys(m) as K[]).find((k) => m[k] === id)!
/** 這一局的存檔規則 → 設定頁畫的值（rulesFromUi 的反方向）；customDiff 是現在這個難度實際用的係數 */
export function uiFromRules(r: SaveRules): UiRules {
  return {
    difficulty: nameOf(DIFFICULTY_ID, r.difficulty), customDiff: diffTableOf(r), xpMult: r.xpMult, billMult: r.billMult,
    defeatView: nameOf(DEFEAT_VIEW_ID, r.defeatView), defeatTakeGear: r.defeatTakeGear, rosterDeath: r.rosterDeath, fastTravel: r.fastTravel,
  }
}

/** 建角畫面的性別選項（DATA 第 1 節的五個值；id 就是引擎的值，順序照引擎）。TS 只有男跨女一種（trans_f）。名字是介面定的。 */
export const GENDER_NAME: Record<GenderId, string> = { female: '女', male: '男', femboy: '偽娘（含男娘）', trans_f: 'TS', futa: '扶他' }
export const GENDER_OPTIONS: ReadonlyArray<{ id: GenderId; name: string }> = GENDER_IDS.map((id) => ({ id, name: GENDER_NAME[id] }))

/** 特質的分類（引擎給英文代號）顯示用的中文。 */
export const PERK_CATEGORY_NAME: Record<string, string> = { social: '社交', street: '街頭', body: '身體', bridge: '橋', craft: '工藝', net: '內海', media: '媒體', desire: '慾望', origin: '出身' }

/**
 * 這一步提交新產生的報告要引出什麼（App 用）：跨過週一的結算（bill.settle）打開帳單，週日晚上的提醒（bill.notice）顯示成通知；
 * 契約的指令送達（contract.order，每天的或每週回報的，不含主動要的）也是一則通知。
 * 只看傳進來的報告，不看紀錄的歷史：讀檔、回退帶進來的舊報告不算。
 */
export function freshEffects(reports: ReadonlyArray<{ action?: string; outcome: { summary: string; result?: string } }>): { openBills: boolean; toasts: string[] } {
  return { openBills: reports.some((r) => r.action === 'bill.settle'), toasts: reports.filter((r) => r.action === 'bill.notice' || (r.action === 'contract.order' && (r.outcome.result === 'sent' || r.outcome.result === 'weekly'))).map((r) => r.outcome.summary) }
}
