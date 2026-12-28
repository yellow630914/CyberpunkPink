// L7 外殼：任務設計師（questDesigner.ts）與系列設計師（seriesDesigner.ts）共用的零件（SD-4；dev/adr/0141）：
// 效果與成人場景的固定清單、目錄的字、結構化輸出的小塊、對目錄的檢查。從 questDesigner.ts 原樣搬出來，字與規則都沒有改。
// 只擋格式與引用，不夾值、不掃字（最高準則）。對外的名字由 questDesigner.ts 再匯出；這一檔不列在 ai/index.ts。

import { isRecord } from '../../core/util/sanitize'
import { GENDER_IDS, SEGMENT_IDS, type SegmentId } from '../../core/types'
import { DEFAULT_TIME_RULES, SEGMENT_HOURS } from '../../core/util/time'
import { CONTENT_TAG_INFO } from '../../core/rules/versions'
import { SEGMENT_NAME } from '../../core/rules/conditions'
import type {
  DesignerBlockRow, DesignerCatalog, DesignerFacilityRow, DesignerNode, DesignerNpcRow, DesignerOutline, DesignerPerson, DesignerPlace, DesignerRow, DesignerScene, DesignerSettings, DesignerSiteRow,
} from './questDesigner'
import { objectSchema } from './outputSchema'
import type { PromptSectionSpec } from './compose'

/** 「查不到」的錯誤後面附目錄裡最像的幾個。 */
export const DESIGNER_SUGGEST = 3
/** 成人場景（只在成人路由）：哪一種結果走向場景；空字串是沒有場景。 */
export const DESIGNER_SCENE_WHEN = ['', 'always', 'success', 'fail'] as const
export type DesignerSceneWhen = (typeof DESIGNER_SCENE_WHEN)[number]
/** 成人場景的性質（同 sceneTasks.ts 的 GATE_NATURES）與主角的角色（scene/model.ts 的 ROLES）。 */
export const DESIGNER_SCENE_NATURES = ['mutual', 'trade', 'work', 'contract', 'forced'] as const
export const DESIGNER_SCENE_ROLES = ['guest', 'worker', 'holder', 'bound', 'none'] as const

/**
 * 報酬階段可以用的效果（速查；DATA 1.3 的參數表）：who 是這種效果要填的對象（npc：人；faction：勢力；空字串：不填），
 * value 是數字的意思（amount：不為 0 的整數；hours：大於 0 的整數；qty：物品的件數，不為 0 的整數，item 要填候選物品的 id）。
 */
export const DESIGNER_EFFECTS: Readonly<Record<string, { who: '' | 'npc' | 'faction'; value: 'amount' | 'hours' | 'qty' }>> = {
  cash: { who: '', value: 'amount' },
  affinity: { who: 'npc', value: 'amount' },
  favor: { who: 'faction', value: 'amount' },
  hostility: { who: 'faction', value: 'amount' },
  standing: { who: 'faction', value: 'amount' },
  neighborhood: { who: '', value: 'amount' },
  rep: { who: '', value: 'amount' },
  sink: { who: '', value: 'amount' },
  item: { who: '', value: 'qty' },
  time: { who: '', value: 'hours' },
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']
/** 兵種的等級範圍：「I 級」「II～III 級」。 */
export const gradeText = (lo: number, hi: number): string => `${ROMAN[lo] ?? lo}${hi > lo ? `～${ROMAN[hi] ?? hi}` : ''} 級`

/** 幾個時段是幾點到幾點（「07:00～19:00」）：連著的合成一段（深夜之後接清晨），不連的用「、」接。沒有時段、六個都有是空字串（全天）。照預設的時間規則。 */
export function segmentClock(segments: readonly string[]): string {
  const has = SEGMENT_IDS.map((s) => segments.includes(s)), n = has.length
  if (has.every(Boolean)) return ''
  const hour = (i: number): string => `${String((DEFAULT_TIME_RULES.dawnHour + SEGMENT_HOURS * i) % 24).padStart(2, '0')}:00`
  return has.flatMap((on, i) => {
    if (!on || has[(i + n - 1) % n]) return []
    let end = i
    while (has[(end + 1) % n]) end += 1
    return [`${hour(i)}～${hour(end + 1)}`]
  }).join('、')
}

/** 目錄的「時段」那一組：id、名字、幾點到幾點。 */
export const segmentRows = (): string[] => SEGMENT_IDS.map((id) => `${id} ${SEGMENT_NAME[id]} ${segmentClock([id])}`)
/** 幾個時段的名字，照一天的順序：「清晨、晚上」。 */
export const segmentNames = (time: readonly string[]): string => SEGMENT_IDS.filter((s) => time.includes(s)).map((s) => SEGMENT_NAME[s]).join('、')

/** <settings> 的「區」那一行：帶等級（目錄 districts 的 note「等級 N」），規則叫 AI 照區的等級訂難度與報酬（v0.1.7 補；以前沒送）。 */
export function districtsLine(catalog: { districts?: unknown } | undefined, ids: unknown): string {
  const rows = new Map(rowsOf<DesignerRow>(catalog?.districts).map((r) => [r.id, r]))
  const text = (Array.isArray(ids) ? (ids as string[]) : []).map((id) => {
    const r = rows.get(id)
    const grade = ROMAN[Number(/^等級 (\d)$/.exec(r?.note ?? '')?.[1] ?? 0)]
    const about = [r?.name, grade ? `${grade} 級` : ''].filter(Boolean).join('，')
    return about ? `${id}（${about}）` : id
  })
  return `區：${text.join('、') || '（沒有選）'}`
}

/**
 * 兩個設計師適用的硬規則與城市常駐條目（v0.1.8 S2；dev/work/triage-sd9.md 乙 6）。
 * 不帶 H15（程式給的結構）：由「只用 <catalog> 的 id」管。H8（內海殺不了人）要留：內海選得到，這是世界的規則。
 * H11 要留：自動重試只附 <previous_error>、沒有 <draft>，只有它說明怎麼改。H13 要留：沒選題材標籤時走一般路由，只有它說明遇到時怎麼寫。
 * 城市常駐留總覽與用語對照（H7 的依據），不帶感覺的詞彙（寫正文與場景用的）。
 */
export const DESIGNER_HARD = ['H2', 'H4', 'H6', 'H7', 'H8', 'H9', 'H11', 'H13', 'H16', 'H17'] as const
export const DESIGNER_CITY = { omit: ['感覺的詞彙'] } as const

/** 有沒有走成人路由：玩家選了一個以上的題材標籤（ADR 決定第 6 節）。 */
export function isAdultDesign(settings: Pick<DesignerSettings, 'tags'>): boolean {
  return Array.isArray(settings?.tags) && settings.tags.length > 0
}

/** 題材標籤的一行（<settings>；只在成人路由寫）。 */
export function tagsLine(tags: readonly string[]): string {
  const info = CONTENT_TAG_INFO as Readonly<Record<string, { name: string }>>
  return `題材標籤：${tags.map((t) => (Object.hasOwn(info, t) ? `${t}（${info[t]!.name}）` : t)).join('、')}`
}

// ---- 結構化輸出的小塊 ----

export const STR = { type: 'string' } as const
export const INT = { type: 'integer' } as const
export const BOOL = { type: 'boolean' } as const
export const enumOf = (values: readonly string[]): Record<string, unknown> => ({ type: 'string', enum: [...values] })
export const timeSchema = (): Record<string, unknown> => ({ type: 'array', items: enumOf(SEGMENT_IDS) })
const SCENE_KEYS = ['when', 'nature', 'role', 'partner', 'partner_gender'] as const
const EFFECT_KEYS = ['kind', 'who', 'amount', 'item', 'qty'] as const
/** 臨時對象的性別：空字串照這一區的比例。 */
const PARTNER_GENDERS: readonly string[] = ['', ...GENDER_IDS]

/** 一個成人場景的格式（只在成人路由的 schema 裡有）。 */
export const sceneSchema = (): Record<string, unknown> =>
  objectSchema({ when: enumOf(DESIGNER_SCENE_WHEN), nature: enumOf(DESIGNER_SCENE_NATURES), role: enumOf(DESIGNER_SCENE_ROLES), partner: STR, partner_gender: enumOf(PARTNER_GENDERS) })

/** 一串效果的格式。 */
export const effectsSchema = (): Record<string, unknown> =>
  ({ type: 'array', items: objectSchema({ kind: STR, who: STR, amount: INT, item: STR, qty: INT }) })

// ---- 目錄的字 ----

/** 「查不到」之後附的最像的幾個：先比不分大小寫的完全相同，再照編輯距離（id 與名字各算、取小的）由小到大，同距離照 id 排。只回 rows 裡的。 */
export function nearestIds(word: string, rows: readonly DesignerRow[], n: number = DESIGNER_SUGGEST): DesignerRow[] {
  const w = String(word).toLowerCase()
  const scored = rows.map((r) => {
    const id = String(r.id).toLowerCase(), name = String(r.name ?? '').toLowerCase()
    const exact = id === w || (name !== '' && name === w)
    return { r, exact, d: Math.min(editDistance(w, id), name === '' ? Infinity : editDistance(w, name)) }
  })
  scored.sort((a, b) => (a.exact !== b.exact ? (a.exact ? -1 : 1) : a.d !== b.d ? a.d - b.d : a.r.id < b.r.id ? -1 : a.r.id > b.r.id ? 1 : 0))
  return scored.slice(0, Math.max(0, Math.floor(n))).map((s) => s.r)
}

/** 編輯距離（Levenshtein；照 code point 算）。 */
function editDistance(a: string, b: string): number {
  const x = Array.from(a), y = Array.from(b)
  if (x.length === 0) return y.length
  if (y.length === 0) return x.length
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    const cur = [i]
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[y.length]!
}

/** 效果的中文名（請求的速查與設計面板共用）。 */
export const DESIGNER_EFFECT_NAME: Readonly<Record<string, string>> = {
  cash: '錢', affinity: '和一個人的親密度', favor: '勢力的好感', hostility: '勢力的敵對值', standing: '勢力的聲望',
  neighborhood: '住處一帶的鄰里', rep: '街頭信譽', sink: '沉溺', item: '一件物品', time: '多花的時間',
}
const WHO_TEXT: Readonly<Record<'' | 'npc' | 'faction', string>> = { '': 'who 寫空字串', npc: 'who 寫人的 id', faction: 'who 寫勢力的 id' }
const VALUE_TEXT: Readonly<Record<'amount' | 'hours' | 'qty', string>> = {
  amount: 'amount 是加減多少（不為 0 的整數，負數是扣）',
  hours: 'amount 是小時（大於 0 的整數）',
  qty: 'item 寫候選物品的 id，qty 是件數（不為 0 的整數），amount 寫 0',
}

export const rowsOf = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v.filter(isRecord) as unknown as T[]) : [])
export const rowLine = (r: DesignerRow): string => `${r.id}${r.name ? ` ${r.name}` : ''}${r.note ? `（${r.note}）` : ''}`
/** 只留 id 與名字（沒有名字就只有 id；不帶補充的說明）。 */
export const nameLine = (r: DesignerRow): string => `${r.id}${r.name ? ` ${r.name}` : ''}`
export const groupText = (title: string, lines: readonly string[]): string => [`${title}：`, ...(lines.length > 0 ? lines : ['（沒有）'])].join('\n')

/** 街區與設施，一行一個街區：「id 名字（區；補充）：F1 名字（營業 07:00～19:00）、F2 名字」。 */
export const blockLines = (blocks: unknown): string[] => rowsOf<DesignerBlockRow>(blocks).map((b) => {
  const facilities = rowsOf<DesignerRow>(b.facilities).map(rowLine)
  return `${b.id}${b.name ? ` ${b.name}` : ''}（${b.district}${b.note ? `；${b.note}` : ''}${(b as { net?: true }).net ? '；內海，沒有在街上遇到的事件' : ''}）：${facilities.length > 0 ? facilities.join('、') : '沒有設施'}`
})

/** 效果速查，一行一種。 */
export const effectLines = (): string[] => Object.entries(DESIGNER_EFFECTS).map(([kind, e]) => `${kind}：${DESIGNER_EFFECT_NAME[kind] ?? kind}；${WHO_TEXT[e.who]}；${VALUE_TEXT[e.value]}`)

/** 點名的人的介紹（<people>）；used 是大綱用到的人的 id，沒點名的另外列一行（名字、性別年齡、說明），不帶整段介紹。 */
export function peopleText(catalog: DesignerCatalog, used: readonly unknown[] = []): string {
  const people = rowsOf<DesignerPerson>(catalog?.people)
  const others = rowsOf<DesignerNpcRow>(catalog?.npcs).filter((n) => used.includes(n.id) && !people.some((p) => p.id === n.id))
  const parts = people.map((p) => [`${p.id}${p.name ? ` ${p.name}` : ''}`, ...(p.text ? [p.text] : [])].join('\n'))
  if (others.length > 0) parts.push(groupText('大綱裡的其他人', others.map((n) => rowLine({ ...n, note: [n.basic ?? '', n.note].filter(Boolean).join('；') }))))
  return parts.length > 0 ? parts.join('\n\n') : '（沒有點名的人）'
}

/** 打輸之後真的會發生什麼：寫失敗的結果與結局的階段都要知道（任務設計師的共用規則、系列的大綱）。 */
export const DEFEAT_FACT = '任務裡打輸會先接敵方自己的戰敗事件，失敗的結果與結局只寫事情沒辦成。'
/** 任務點上誰在場、主角在哪（引擎不搬人，也不移動主角）：任務設計師的共用規則。 */
export const PRESENT_FACT = '任務點不會把人帶來：at 是他、或他在隊上才在場；做完任務點，主角留在原地。'

// ---- 對目錄的檢查（只擋格式與引用，不夾值、不掃字）----

type Rec = Record<string, unknown>
/** 錯誤裡引用 AI 交的值時最多幾個字（只是錯誤的寫法，交的值本身不動）。 */
const SHOW_MAX = 40
export const KEY_PATTERN = /^[a-z0-9_]+$/

/** 錯誤裡顯示一個值：空白與換行併成一個空白（錯誤一條一句、不換行），太長的截短。 */
export function show(v: unknown): string {
  const s = typeof v === 'string' ? v : (JSON.stringify(v) ?? String(v))
  const one = s.replace(/\s+/g, ' ').trim()
  const cps = Array.from(one)
  return cps.length > SHOW_MAX ? `${cps.slice(0, SHOW_MAX).join('')}…` : one
}

export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
/** 「<位置> 的 <欄位>」：位置以全形括號結尾時不空格。 */
export const fieldOf = (label: string, k: string): string => `${label}${label.endsWith('）') ? '' : ' '}的 ${k}`

/** 一階段的錯誤：每一條「位置：問題。」，一條一句。 */
export class Problems {
  readonly errors: string[] = []

  add(where: string, problem: string): void {
    this.errors.push(`${where}：${problem}。`)
  }

  /** 要是物件；多的欄位、少的欄位各一條。soft 是後來才加的欄位：存著的舊稿沒有，少了當成空值。不是物件回 null。 */
  obj(v: unknown, where: string, keys: readonly string[], field: (k: string) => string, soft: readonly string[] = []): Rec | null {
    if (!isRecord(v)) {
      this.add(where, `要是一個物件（${keys.join('、')}）`)
      return null
    }
    for (const k of Object.keys(v)) if (!keys.includes(k) && !soft.includes(k)) this.add(field(k), '沒有這個欄位')
    for (const k of keys) if (!Object.hasOwn(v, k)) this.add(field(k), '少了這個欄位')
    return v
  }

  /** 字串欄位；少了（obj 已經記過）或型別不對回 null。 */
  str(o: Rec, k: string, where: string): string | null {
    if (!Object.hasOwn(o, k)) return null
    if (typeof o[k] !== 'string') { this.add(where, '要是字串'); return null }
    return o[k] as string
  }

  int(o: Rec, k: string, where: string): number | null {
    if (!Object.hasOwn(o, k)) return null
    if (!isInt(o[k])) { this.add(where, `要是整數（拿到 ${show(o[k])}）`); return null }
    return o[k] as number
  }

  bool(o: Rec, k: string, where: string): boolean | null {
    if (!Object.hasOwn(o, k)) return null
    if (typeof o[k] !== 'boolean') { this.add(where, '要是 true 或 false'); return null }
    return o[k] as boolean
  }

  /** 陣列；不是陣列回 null。 */
  arr(o: Rec, k: string, where: string, what: string): unknown[] | null {
    if (!Object.hasOwn(o, k)) return null
    if (!Array.isArray(o[k])) { this.add(where, `要是${what}的陣列`); return null }
    return o[k] as unknown[]
  }

  /** 字串的陣列；不是字串的那幾個各一條，回是字串的那幾個。 */
  strList(o: Rec, k: string, where: string): string[] | null {
    const list = this.arr(o, k, where, '字串')
    if (!list) return null
    list.forEach((x, i) => { if (typeof x !== 'string') this.add(`${where}[${i}]`, '要是字串') })
    return list.filter((x): x is string => typeof x === 'string')
  }

  /** 固定清單的字串。 */
  oneOf(o: Rec, k: string, where: string, values: readonly string[]): string | null {
    const s = this.str(o, k, where)
    if (s === null) return null
    if (!values.includes(s)) { this.add(where, `要是 ${values.map((v) => (v === '' ? '空字串' : v)).join('、')} 其中一個（拿到 ${show(s)}）`); return null }
    return s
  }

  /** 查目錄：在 rows 裡就過；查不到附最像的 DESIGNER_SUGGEST 個。 */
  ref(id: string, rows: readonly DesignerRow[], noun: string, where: string): boolean {
    if (rows.some((r) => r.id === id)) return true
    this.add(where, unknownLine(id, rows, noun))
    return false
  }
}

/** 「查不到<名詞> <id>；可以用：a（名字）、b、c」。 */
export function unknownLine(id: string, rows: readonly DesignerRow[], noun: string): string {
  const near = nearestIds(id, rows)
  return near.length > 0
    ? `查不到${noun} ${show(id)}；可以用：${near.map((r) => (r.name ? `${r.id}（${r.name}）` : r.id)).join('、')}`
    : `查不到${noun} ${show(id)}；<catalog> 裡沒有可以用的${noun}`
}

/** 輸入裡的目錄（壞掉的組當成空的）。 */
export function catalogOf(input: { catalog?: unknown; settings?: unknown }) {
  const c = (isRecord(input?.catalog) ? input.catalog : {}) as Partial<DesignerCatalog>
  const adult = isRecord(input?.settings) && isAdultDesign(input.settings as unknown as DesignerSettings)
  return {
    districts: rowsOf<DesignerRow>(c.districts), blocks: rowsOf<DesignerBlockRow>(c.blocks), sites: rowsOf<DesignerSiteRow>(c.sites),
    npcs: rowsOf<DesignerRow>(c.npcs), factions: rowsOf<DesignerRow>(c.factions), attrs: rowsOf<DesignerRow>(c.attrs), skills: rowsOf<DesignerRow>(c.skills),
    enemies: rowsOf<DesignerRow>(c.enemies), items: rowsOf<DesignerRow>(c.items),
    // 戰敗事件只在成人路由（就算目錄給了，沒選題材標籤時也當成沒有）
    defeats: adult ? rowsOf<DesignerRow>(c.defeats) : [],
    boardTextMax: typeof c.boardTextMax === 'number' && Number.isSafeInteger(c.boardTextMax) && c.boardTextMax > 0 ? c.boardTextMax : null,
    adult,
  }
}
export type Catalog = ReturnType<typeof catalogOf>

/** 設施：要寫街區，而且是那個街區的鍵。 */
export function facilityRef(p: Problems, cat: Catalog, block: string, facility: string, where: string): void {
  if (facility === '') return
  if (block === '') return void p.add(where, '寫了設施就要寫街區')
  const b = cat.blocks.find((x) => x.id === block)
  if (!b) return // 街區查不到另外記了
  p.ref(facility, rowsOf<DesignerRow>(b.facilities), `街區 ${block} 的設施`, where)
}

/** time 那一格：不認得的時段各一條；沒寫、空的是不限。回認得的。 */
export function timeOf(p: Problems, o: Rec, where: string): SegmentId[] {
  const known = (t: string): t is SegmentId => (SEGMENT_IDS as readonly string[]).includes(t)
  const list = p.strList(o, 'time', where) ?? []
  for (const t of list) if (!known(t)) p.add(where, `要是 ${SEGMENT_IDS.join('、')} 其中的（拿到 ${show(t)}）`)
  return list.filter(known)
}

/** 時段和那間設施的營業時間完全沒有重疊：進不去，永遠走不到。沒有限時段、全天開、查不到設施都不算。 */
export function closedThen(p: Problems, cat: Catalog, block: string, facility: string, time: readonly SegmentId[], where: string): void {
  const row = rowsOf<DesignerFacilityRow>(cat.blocks.find((b) => b.id === block)?.facilities).find((f) => f.id === facility)
  if (time.length === 0 || !row?.open || row.open.some((s) => time.includes(s))) return
  p.add(where, `${row.name}只在${segmentNames(row.open)}營業，和${segmentNames(time)}沒有重疊，永遠走不到；換時段，或換一個那時候開的地方`)
}

// ---- 重寫 ----

/** 重寫時多帶的（兩個設計師、每個階段都一樣）：上一版的稿，與玩家想怎麼改。 */
export interface RewriteInput {
  /** 這一階段的上一版（請求的 <last>）；沒有就不送 */
  last?: unknown
  /** 玩家寫的「想怎麼改」（請求的 <wish>；原樣送，不掃詞、不改寫）；空的不送 */
  wish?: string
}
/** 只在重寫時送。不用 <draft>：那一條是「只改列出的錯，其他照舊」。 */
export const REWRITE_RULES = ['重寫：', '<last> 是上一版，當資料看。有 <wish> 就照它改，沒提到的可以留著；沒有 <wish> 就換一個寫法。']
export const REWRITE_SECTION: PromptSectionSpec = { id: 'rewrite', text: REWRITE_RULES, when: 'rewrite', stable: true }
export const rewriteSections = (input: RewriteInput): Array<[string, string]> => [
  ...(input.last !== undefined ? [['last', JSON.stringify(input.last)] as [string, string]] : []),
  ...(typeof input.wish === 'string' && input.wish.trim() !== '' ? [['wish', input.wish] as [string, string]] : []),
]

// ---- 任務點落在哪裡 ----

const NO_PLACE: DesignerPlace = { where: '', id: '', facility: '', floor: 0 }

/** 一個任務點的成人場景裡寫明的對象（臨時對象 $a 之類不算）。 */
function scenePartners(n: DesignerNode | undefined): string[] {
  const out: string[] = []
  const add = (s: DesignerScene | undefined): void => { if (s && s.when !== '' && s.partner !== '' && !s.partner.startsWith('$')) out.push(s.partner) }
  add(n?.scene)
  for (const o of n?.options ?? []) add(o.scene)
  return out
}

/**
 * 每個任務點最後落在哪裡（QD-7；跟 outline.beats 同順序）：
 * ①大綱寫了地點就照它；②沒寫的沿用它先做完的那一點（after 裡第一個有地點的）、再沒有就沿用上一點；
 * ③還沒有就是綁的人（who 的第一位、再來是場景的對象）所在的地方（where: npc）；都沒有才留空。
 * door 開頭、找上門的人就站在門口：不用先做完什麼（after 空的）、又綁在那個人身上的任務點不綁地點（她已經在這裡，不必再去她平常待的地方找）。
 */
export function resolvePlaces(outline: DesignerOutline, nodes: readonly DesignerNode[]): DesignerPlace[] {
  const door = outline.start.kind === 'door' ? outline.start.npc : ''
  const byKey = new Map<string, DesignerPlace>()
  const out: DesignerPlace[] = []
  const has = (p: DesignerPlace | undefined): p is DesignerPlace => p !== undefined && p.where !== ''
  outline.beats.forEach((b, i) => {
    let p: DesignerPlace = has(b.at) ? { ...b.at } : { ...NO_PLACE }
    if (door !== '' && b.at.where === 'npc' && b.at.id === door && b.after.length === 0) p = { ...NO_PLACE }
    else if (!has(p)) {
      const from = b.after.map((k) => byKey.get(k)).find(has) ?? (has(out[i - 1]) ? out[i - 1] : undefined)
      if (from) p = { ...from }
      else {
        const who = [...b.who, ...scenePartners(nodes.find((n) => n.key === b.key))].find((x) => typeof x === 'string' && x !== '' && !x.startsWith('$'))
        if (who) p = { where: 'npc', id: who, facility: '', floor: 0 }
      }
    }
    byKey.set(b.key, p)
    out.push(p)
  })
  return out
}

/** 先後的圈（強連通、兩點以上的；指自己另外記）：每個圈照大綱的順序列一次。 */
export function cyclesOf(edges: ReadonlyMap<string, readonly string[]>): string[][] {
  const order = [...edges.keys()]
  const index = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], on = new Set<string>()
  const out: string[][] = []
  let n = 0
  const visit = (v: string): void => {
    index.set(v, n); low.set(v, n); n++
    stack.push(v); on.add(v)
    for (const w of edges.get(v) ?? []) {
      if (w === v || !edges.has(w)) continue
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)) }
      else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!))
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = []
      let w: string
      do { w = stack.pop()!; on.delete(w); comp.push(w) } while (w !== v)
      if (comp.length > 1) out.push(order.filter((k) => comp.includes(k)))
    }
  }
  for (const v of order) if (!index.has(v)) visit(v)
  return out
}

/** 成人場景（只在成人路由）：欄位在清單裡、對象是目錄裡的人或空字串。回有沒有場景（when 不是空字串）。 */
export function sceneOf(p: Problems, cat: Catalog, v: unknown, where: string): boolean {
  const s = p.obj(v, where, SCENE_KEYS, (k) => `${where}.${k}`)
  if (!s) return false
  const when = p.oneOf(s, 'when', `${where}.when`, DESIGNER_SCENE_WHEN)
  p.oneOf(s, 'nature', `${where}.nature`, DESIGNER_SCENE_NATURES)
  p.oneOf(s, 'role', `${where}.role`, DESIGNER_SCENE_ROLES)
  const partner = p.str(s, 'partner', `${where}.partner`)
  if (partner) p.ref(partner, cat.npcs, '人', `${where}.partner`)
  p.oneOf(s, 'partner_gender', `${where}.partner_gender`, PARTNER_GENDERS)
  return when !== null && when !== ''
}

/**
 * 一串效果：kind 在速查（DESIGNER_EFFECTS）裡；who 照種類（人或勢力，在目錄裡；不用填的要空）；amount 是不為 0 的整數（time 大於 0）；
 * item 在候選物品裡、qty 是不為 0 的整數。不夾值：數字只看整數與正負，不看大小。where 是這一串的位置（錯誤寫「<where>[0].kind」）。
 */
export function effectsOf(p: Problems, cat: Catalog, effects: readonly unknown[], where: string): void {
  const kinds = Object.keys(DESIGNER_EFFECTS).map((k) => ({ id: k, name: DESIGNER_EFFECT_NAME[k] ?? '', note: '' }))
  effects.forEach((y, j) => {
    const at = `${where}[${j}]`
    const g = (k: string): string => `${at}.${k}`
    const e = p.obj(y, at, EFFECT_KEYS, g)
    if (!e) return
    const kind = p.str(e, 'kind', g('kind'))
    const who = p.str(e, 'who', g('who')), amount = p.int(e, 'amount', g('amount')), item = p.str(e, 'item', g('item')), qty = p.int(e, 'qty', g('qty'))
    if (kind === null) return
    const spec = Object.hasOwn(DESIGNER_EFFECTS, kind) ? DESIGNER_EFFECTS[kind]! : null
    if (!spec) return void p.add(g('kind'), unknownLine(kind, kinds, '效果'))
    if (who !== null) {
      if (spec.who === '') { if (who !== '') p.add(g('who'), `${kind} 不填對象，who 要寫空字串`) }
      else if (who === '') p.add(g('who'), `${kind} 要填${spec.who === 'npc' ? '人' : '勢力'}的 id`)
      else p.ref(who, spec.who === 'npc' ? cat.npcs : cat.factions, spec.who === 'npc' ? '人' : '勢力', g('who'))
    }
    if (spec.value === 'amount' && amount !== null && amount === 0) p.add(g('amount'), `${kind} 的 amount 要是不為 0 的整數`)
    if (spec.value === 'hours' && amount !== null && amount <= 0) p.add(g('amount'), `${kind} 的 amount 是小時，要是大於 0 的整數（拿到 ${amount}）`)
    if (spec.value === 'qty') {
      if (item === '') p.add(g('item'), `${kind} 要填候選物品的 id`)
      else if (item !== null) p.ref(item, cat.items, '候選物品', g('item'))
      if (qty !== null && qty === 0) p.add(g('qty'), `${kind} 的 qty 要是不為 0 的整數`)
    }
  })
}
