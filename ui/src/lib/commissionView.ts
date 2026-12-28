import type { GridView } from '@engine/src'
import { BLOCKED_CELL, SCENERY_CELL } from './worldView'
import type { AuxResult, CommissionView, GoalView, LinkRow, TrackNode } from '@engine/src/features/commission'

/**
 * 委託畫面（M2-ui-commission）的整理：把引擎給的檢視變成畫面要的字與樣式。
 * 只做對照與排序，沒有擲骰、算式、機率或能不能做的判斷：成功率、DC、原因一律是引擎給的。
 */

export type FaceId = 'meat' | 'net' | 'opinion'

/** 面的圖示字與樣式（現實灰、內海薄荷、輿論紫） */
export const FACE_ICON: Record<FaceId, string> = { meat: '現', net: '內', opinion: '輿' }
export const FACE_CLASS: Record<FaceId, string> = { meat: 'm', net: 'n', opinion: 'o' }
export const FACE_LABEL: Record<FaceId, string> = { meat: '現實', net: '內海', opinion: '輿論' }

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']
/** 等級的羅馬數字（顯示用） */
export const gradeRoman = (g: number): string => ROMAN[Math.max(0, Math.min(5, Math.round(g)))] || String(g)

const SCALE_NAME: Record<string, string> = { small: '小型', medium: '中型', large: '大型' }
export const scaleName = (s: string | null | undefined): string => (s ? SCALE_NAME[s] ?? s : '？')

/** 附帶條件的名字（委託內容寫的是代號；名稱照 docs/content/COMMISSION_TEMPLATES.md 的「附帶條件」表）。自己寫字的條件原樣；認不得的代號不露出來 */
const CONDITION_NAME: Record<string, string> = {
  no_kill: '不准動實彈', no_trace: '不准留痕跡', no_exposure: '不准曝光', alive: '要活的、要完好', intact: '東西要完整', no_collateral: '不准傷到旁人',
  make_it_public: '要做給人看', no_copy: '不准留副本', on_record: '全程錄下來', client_rules: '照客人的規矩', imprint_untouched: '不准傷到那片印記', bs_unaltered: '不在黑泉的人面前顯露改造',
}
export const conditionNames = (list: readonly string[]): string[] => list.map((c) => CONDITION_NAME[c] ?? (/^[a-z0-9_]+$/.test(c) ? '' : c)).filter((c) => c !== '')

// ---- 這一段的五步 ----

export interface StepPip { label: string; state: 'done' | 'now' | 'todo' }
/**
 * 選面、輔助結算、選分支、玩這一段、里程碑（UI 7.4）：引擎的 step 是 face、branch、play、done 四個；
 * 選好面時輔助面就已經結算了（同一份報告），所以 branch 之後前兩步都算完成。
 */
export function stepPips(step: CommissionView['step']): StepPip[] {
  const at = step === 'face' ? 0 : step === 'branch' ? 2 : step === 'play' ? 3 : 4
  return ['選面', '輔助結算', '選分支', '玩這一段', '里程碑'].map((label, i) => ({ label, state: i < at ? 'done' : i === at ? 'now' : 'todo' }))
}

// ---- 分支 ----

const BRANCH_CHAR: Record<string, string> = { assault: '攻', stealth: '潛', talk: '談', linked: '連', scouted: '探' }
export const branchChar = (kind: string): string => BRANCH_CHAR[kind] ?? '？'

// ---- 連動 ----

const LINK_KIND: Record<string, { name: string; tone: 'mint' | 'violet' | 'gold' | 'warn' }> = {
  skip: { name: '代勞', tone: 'mint' }, ease: { name: '減壓', tone: 'violet' }, open: { name: '開路', tone: 'gold' }, trouble: { name: '麻煩', tone: 'warn' },
}
export const linkKind = (type: string): { name: string; tone: 'mint' | 'violet' | 'gold' | 'warn' } => LINK_KIND[type] ?? { name: type, tone: 'gold' }

/** 一條連動寫給玩家看的來歷：第幾階段、哪一面、對哪個階段 */
export function linkWhere(l: LinkRow): string {
  // 效果用掉了、可是後面的階段還有借它開出來的路：分開講，不要讓人以為整條連動沒了（0i8）
  const later = l.route_stages.filter(n => n > l.stage)
  // 開場表的連動後面每一場輿論戰都算：列出還沒開打的那幾場，不寫「用掉了」（長局第二輪 L12 ⑨）
  if (l.opinion_stages.length > 0) {
    const own = Object.keys(l.effect).some(k => k !== 'stage') ? `第 ${l.stage} 階段、` : ''
    return `第 ${l.from} 階段・${FACE_LABEL[l.face]}面拿到，對${own}第 ${l.opinion_stages.join('、')} 階段的輿論戰`
  }
  const left = l.used && later.length > 0 ? `（效果用掉了；第 ${later.join('、')} 階段還能借它走一條路）` : l.used ? '（用掉了）' : ''
  return `第 ${l.from} 階段・${FACE_LABEL[l.face]}面拿到，對第 ${l.stage} 階段${left}`
}

// ---- 輔助結算 ----

const OUTCOME_NAME: Record<string, string> = { great: '大成功', success: '成功', fail: '失敗', mishap: '出事了' }
/** 一個輔助面一行：誰擲、骰值與算式、對多少、拿到什麼（名字照引擎給的） */
export function auxLine(r: AuxResult, nameOf: (id: string) => string, linkName: (id: string) => string, skillName: (id: string) => string): string {
  // 加值的每一項（基本功、路數、人手）是引擎擲骰時記下的 parts，合計也是引擎的 total：這裡只接成一行字
  const parts = r.roll.parts.filter(p => p.value !== 0).map(p => `${p.value > 0 ? '+' : '−'} ${Math.abs(p.value)}`).join(' ')
  const head = `輔助・${FACE_LABEL[r.face]}：${nameOf(r.roller)}　${skillName(r.skill)} 骰 ${r.roll.natural}${parts ? ` ${parts}` : ''} = ${r.roll.total}，對 ${r.roll.dc}`
  // 在場的人不只擲骰的那一位（派去的、借來的，與內海面留在現實的夥伴）：照引擎的 people 全寫出來
  const crowd = r.people.length > 1 ? `（在場：${r.people.map(nameOf).join('、')}）` : ''
  const tail = r.link ? `拿到連動「${linkName(r.link)}」` : (OUTCOME_NAME[r.outcome] ?? r.outcome)
  return `${head}${crowd} → ${tail}${r.injured ? `；${nameOf(r.injured)}受傷了` : ''}`
}

// ---- 階段軌 ----

/** 節點下面寫「你：現實・潛行」：選了什麼（做完的與現在的） */
export function trackChose(n: TrackNode, branchName: (id: string) => string = () => ''): string {
  if (!n.chose) return ''
  // 名字由引擎給（chose.name，讀檔後也在）；查不到就只寫面，不露內部代號（0fd K11：「你：現實・back_s1」）
  const b = n.chose.name ?? (n.chose.branch ? branchName(n.chose.branch) : '')
  // 潛行、交涉沒過就是照強攻走，不要只寫「潛進去」（長局第二輪 B12）
  return `你：${FACE_LABEL[n.chose.face]}${b && b !== n.chose.branch ? `・${b}${n.chose.roll === 'fail' ? '（沒成，改強攻）' : ''}` : ''}`
}

// ---- 地圖 ----

export interface MapCell { kind: string; mark?: string; title?: string }

const MARK_NAME: Record<string, string> = {
  target: '目標', data_port: '資料埠', control: '控制面板', credential: '憑證', safe: '保險箱', hostage: '人質', extract: '撤離點', entry: '入口', guard: '保全崗', camera: '監視器',
  stair_up: '往上', stair_down: '往下', lift: '電梯',
}
const MARK_CHAR: Record<string, string> = { target: 'T', data_port: 'D', control: 'C', credential: 'K', safe: '$', hostage: '&', extract: 'X', entry: 'E', guard: 'G', camera: 'S', stair_up: '<', stair_down: '>', lift: 'H' }

/** 引擎的格子種類換成 GridMap 的樣式（沒看過的是 void，迷霧另外蓋） */
export function mapCell(kind: string | null | undefined): MapCell {
  if (!kind) return { kind: 'void' }
  switch (kind) {
    case 'wall': return { kind: 'wall' }
    case 'floor': case 'ground': case 'spot': case 'vent': case 'crowd': return { kind: 'street' }
    case 'water': case 'window': case 'cover': case 'half_cover': case 'door_locked': case 'furniture': case 'post': return { ...BLOCKED_CELL[kind]! }
    case 'scenery': return { ...SCENERY_CELL }
    case 'door': return { kind: 'door', title: '門' }
    case 'entry': return { kind: 'entrance', mark: 'E', title: MARK_NAME.entry }
    case 'guard': case 'camera': return { kind: 'trap', mark: MARK_CHAR[kind], title: MARK_NAME[kind] }
    default: return { kind: 'fac', ...(MARK_CHAR[kind] ? { mark: MARK_CHAR[kind] } : {}), ...(MARK_NAME[kind] ? { title: MARK_NAME[kind] } : {}) }
  }
}

/**
 * 接下任務線內嵌的委託之前，視窗寫的報酬與預付（0i8；引擎 quest 視窗的 action.pay／option.pay）：
 * 「報酬 C$190：接下就先付 30%（C$57），尾款 C$133；做完照這個數字入帳，不看評價。」（規則有評價加減才寫加減）數字全是引擎算的，這裡只排字。
 */
export function payLine(p: { reward: number; pct: number; advance: number; balance: number; rating_bonus?: Record<string, number> }): string {
  const c = (n: number): string => 'C$' + n.toLocaleString('en-US')
  // 看不看評價由引擎說（rating_bonus 有不為 0 的才有；預設任務線的委託不看評價，0ik①），不寫死
  const rated = Object.entries(p.rating_bonus ?? {}).filter(([, v]) => v !== 0)
  const how = rated.map(([r, v]) => r + ' ' + (v > 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + '%').join('、')
  const tail = rated.length > 0 ? '做完看評價加減（' + how + '）。' : '做完照這個數字入帳，不看評價。'
  return p.advance > 0
    ? '報酬 ' + c(p.reward) + '：接下就先付 ' + p.pct + '%（' + c(p.advance) + '），尾款 ' + c(p.balance) + '；' + tail
    : '報酬 ' + c(p.reward) + '：沒有預付，做完才入帳；' + (rated.length > 0 ? '看評價加減（' + how + '）。' : '不看評價。')
}

/**
 * 副本地圖上這一格的種類（0i8）：同一張圖的 T、& 不一定都是這一段的東西——圖上有幾個目標點（T）、有人質格（&），這一趟只用其中一個
 * （★ 那一個）；其餘的畫成一般的地板，不然玩家以為每個 T 都要去、副本裡沒有人質卻看到「人質」。沒有 ★ 的時候照引擎給的。
 */
export function runCellKind(kind: string | null | undefined, isStar: boolean, hasStar: boolean): string | null | undefined {
  if (hasStar && !isStar && (kind === 'target' || kind === 'hostage')) return 'floor'
  return kind
}

/**
 * 地圖下面的圖例：這張圖上實際出現的格子記號（T、D、C…）各是什麼（0i7：玩家看不懂字母）。
 * 純顯示整理；格子種類是引擎給的，記號與名稱用上面兩張表。順序照表、沒出現的不列。
 */
export function markLegend(cells: ReadonlyArray<ReadonlyArray<string | null | undefined>> | null | undefined): Array<{ mark: string; name: string }> {
  if (!cells) return []
  const seen = new Set<string>()
  for (const row of cells) for (const k of row) if (k) seen.add(k)
  const marks = Object.keys(MARK_CHAR).filter((k) => seen.has(k) && MARK_NAME[k]).map((k) => ({ mark: MARK_CHAR[k]!, name: MARK_NAME[k]! }))
  // 上鎖的門（「鎖」字）與橘色框的掩體也要在圖例裡（0in；圖上看得到的記號都要說明）
  if (seen.has('door_locked')) marks.push({ mark: '鎖', name: '上鎖的門' })
  if (seen.has('cover') || seen.has('half_cover')) marks.push({ mark: '橘框', name: '掩體（過不去）' })
  return marks
}

/** 身邊（上下左右）上鎖的門：給「撬鎖」「破門」兩個按鈕用（引擎的 unlock 要門的座標） */
export function lockedNear(grid: GridView | null): Array<[number, number]> {
  if (!grid) return []
  const [x, y] = grid.at
  return ([[0, -1], [0, 1], [-1, 0], [1, 0]] as const).map(([dx, dy]) => [x + dx, y + dy] as [number, number]).filter(([px, py]) => grid.cells[py]?.[px] === 'door_locked')
}

// ---- 技能配置 ----

/** 這一趟裝的技能標籤：引擎裝著的 id 換成名字（查不到的照 id） */
export function loadoutLabels(loadout: readonly string[], abilities: ReadonlyArray<{ id: string; name?: string }>): string[] {
  const byId = new Map(abilities.map(a => [a.id, a.name ?? a.id]))
  return loadout.map(id => byId.get(id) ?? id)
}

// ---- 時間 ----

/** 一個踩點的時間範圍「14:00 起 4 小時」之類：只是把分鐘寫成小時 */
export const hoursOf = (minutes: number): string => (minutes % 60 === 0 ? `${minutes / 60} 小時` : `${minutes} 分鐘`)

/** 信譽預告的一句（數字是引擎 repGainOf 算的；0 寫「信譽不變」，評價 S 另有加成時註明） */
export function repGainText(g: { amount: number; topBonus: number }): string {
  if (g.amount === 0 && g.topBonus === 0) return '信譽不變'
  const base = g.amount === 0 ? '信譽不變' : `信譽 +${g.amount}`
  return g.topBonus > 0 ? `${base}（評價 S 再 +${g.topBonus}）` : base
}
/** 放棄一件委託的確認句（rep 是引擎的 abandonRepOf，負數；departed：這件出發過了，寫成「已經出發過」，沒出發寫「還沒出發」） */
export function abandonText(rep: number, departed = false): string {
  const when = departed ? '這件已經出發過，' : '這件還沒出發，'
  return rep === 0 ? `${when}放棄它，信譽不變。` : `${when}放棄它，信譽會${rep < 0 ? '掉' : '加'} ${Math.abs(rep)} 點。`
}
/** 副本裡做完的預告：做完的信譽（引擎的 repGainOf，照現在預估的評價）與失敗的（引擎規則 rep_failed，負數） */
export function repForecastText(g: { amount: number; topBonus: number }, failed: number): string {
  return `做完：${repGainText(g)}；失敗：${failed === 0 ? '信譽不變' : `信譽 ${failed < 0 ? '−' : '+'}${Math.abs(failed)}`}`
}
/** 結算之後實際的信譽變化（引擎入帳時記的 PayoutRecord.rep：夾值之後的 from→to；沒有紀錄不寫數字） */
export function repChangeText(rep: { from: number; to: number } | null | undefined): string {
  if (!rep) return '信譽沒有變化'
  const d = rep.to - rep.from
  if (d === 0) return `信譽不變（${rep.to}）`
  return `信譽 ${rep.from} → ${rep.to}（${d > 0 ? '+' : '−'}${Math.abs(d)}）`
}

/** 結算框的「輿論面收穫」一行（引擎記的 PayoutRecord.opinion_reward：實際給的訂閱與公信力；只排字，不算） */
export function opinionRewardText(r: { subs: number; credibility: number; grade: 'major' | 'minor' | 'draw' | 'lost' }): string {
  const g = { major: '大勝', minor: '小勝', draw: '平手', lost: '敗' }[r.grade]
  return `${g}：訂閱 +${r.subs}、公信力 +${r.credibility}`
}

// ---- 內海的階段（M3-ui-commission-net） ----

/** 這件委託有沒有內海的階段（主面是內海，或階段軌上看得到的階段有開內海面）：追蹤度條只有這時顯示 */
export function hasNetStage(v: Pick<CommissionView, 'main' | 'track'>): boolean {
  return v.main === 'net' || v.track.some(n => n.faces?.includes('net'))
}

/** 追蹤度的數字：整數。引擎夾在 −30～100：負的是比 0 還低的緩衝，寫成 0 與還有多少緩衝，不寫負數（v0.1.7 重驗 F25；數值規則不變） */
export const traceText = (value: number): string => (Math.round(value) < 0 ? `0（還有 ${-Math.round(value)} 點緩衝）` : String(Math.round(value)))

/** 離開內海那一段之後的一行：離開時的追蹤度（引擎的 trace.value）與拿到的東西（子網裡看到的 loot）；沒有東西就只寫追蹤度 */
export function netStageLine(stage: number, trace: number, loot: ReadonlyArray<{ name: string; qty: number }> | null): string {
  const got = loot === null ? '' : loot.length ? `；拿到 ${loot.map(l => (l.qty > 1 ? `${l.name} ×${l.qty}` : l.name)).join('、')}` : '；沒有帶東西出來'
  return `第 ${stage} 階段（內海）做完：追蹤度 ${traceText(trace)}${got}。`
}

/** 路線的後果的一行（內海那一份）：走了幾個內海階段、追蹤度、目標勢力與管網路的勢力各加多少；沒有走內海是 null */
export function netFalloutLine(f: CommissionView['close']['fallout'], factionName: (id: string) => string): string | null {
  if (!f.net) return null
  const target = f.faction ? `${factionName(f.faction)}的敵對值內海這一份 +${f.net.delta}` : '沒有目標勢力'
  const watch = (f.watchers ?? []).filter(w => w.delta > 0).map(w => `${factionName(w.faction)} +${w.delta}`)
  return `內海 ${f.net.stages} 個階段、追蹤度 ${traceText(f.net.trace)}：${target}${f.net.located > 0 ? `（含被定位 +${f.net.located}）` : ''}${watch.length ? `；管網路的勢力：${watch.join('、')}` : ''}。`
}

// ---- 評價的明細（UI-ENGINE-I-1） ----

const RATING_PART_LABEL: Array<[key: 'stealth' | 'links' | 'alert' | 'peak' | 'client', label: string]> = [
  ['stealth', '潛行或交涉成功的階段'], ['links', '拿到的連動'], ['alert', '警戒或追蹤度最後偏高'], ['peak', '警戒或追蹤度到過上限'], ['client', '雇主不滿'],
]
/**
 * 預估評價的每一項加減（引擎的 CloseForecast.parts，即 rate 的 rating_parts）：只列不是 0 的項；client（事件讓雇主不滿，−1）引擎保證 client_upset 為真時有。
 * 數字都是引擎算好的，這裡只對照名字、帶正負號。
 */
export function ratingPartRows(parts: { stealth?: number; links?: number; alert?: number; peak?: number; client?: number } | Record<string, number>): Array<{ key: string; label: string; value: number; text: string }> {
  const p = parts as Record<string, number | undefined>
  const rows = RATING_PART_LABEL.flatMap(([key, label]) => {
    const value = p[key]
    return typeof value === 'number' && value !== 0 ? [{ key, label, value, text: `${value > 0 ? '+' : '−'}${Math.abs(value)}` }] : []
  })
  return rows
}

/** 這一段有沒有自己的名字：沒有名字的階段引擎給「第 N 階段」 */
export const stageNamed = (n: number, name: string): boolean => name !== '' && name !== `第 ${n} 階段`
/** 「第 N 階段・名字」；沒有自己的名字就只寫一次 */
export const stageTitle = (n: number, name: string): string => (stageNamed(n, name) ? `第 ${n} 階段・${name}` : `第 ${n} 階段`)

/** 副本裡按「互動」（E）要做的事：目標（動手、場景）、腳下的一件 use，或做不了的原因。 */
export type RunEnter = { do: 'check' | 'scene' } | { do: 'use'; id: string } | { say: string }

/** 站在 ★ 上、目標是動手或場景而且還沒做成：先做目標（goalBlock 是引擎的原因）；目標做不了就看腳下別的 use，都沒有才說原因。 */
export function runEnter(grid: Pick<GridView, 'sheet' | 'at' | 'here'> | null, goal: Pick<GoalView, 'kind' | 'done' | 'at'> | null, goalBlock: string | null): RunEnter {
  const star = goal?.at
  const onStar = !!grid && !!star && grid.sheet === star.sheet && grid.at[0] === star.at[0] && grid.at[1] === star.at[1]
  const kind = onStar && !goal.done && (goal.kind === 'check' || goal.kind === 'scene') ? goal.kind : null
  if (kind && !goalBlock) return { do: kind }
  const uses = grid?.here.uses ?? []
  const u = uses.find((x) => !x.block)
  if (u) return { do: 'use', id: u.id }
  return { say: (kind ? goalBlock : null) ?? uses[0]?.block ?? '這一格沒有可以做的事。' }
}
