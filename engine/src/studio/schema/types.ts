// studio：欄位表的型別與封閉清單（dev/adr/0024 D3 與文末「實作補記：M7-core-schema」；DATA 1.3；格式的說明在 engine/schemas/README.md）。
// 欄位表是資料（engine/data/schemas/<種類>.json），只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相。
// 這裡的清單和 engine/schemas/field-table.schema.json 的 enum 是同一份；tests/core/M7-core-schema.test.ts 比對兩邊。

/** 欄位表只收的 JSON Schema 關鍵字（其餘一律當成錯誤）。$defs 只能放在最外層。 */
export const SCHEMA_KEYWORDS = [
  'type', 'enum', 'const', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'pattern', 'items', 'minItems', 'maxItems',
  'properties', 'required', 'additionalProperties', 'oneOf', '$ref', '$defs', 'description', 'default', 'examples',
] as const

/** 型別。null 是「這一格寫了 null」（和沒寫不同；例：住處的 buy 寫 null 是不賣）；常和別的型別寫成陣列：`["integer", "null"]`。 */
export const JSON_TYPES = ['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'] as const
export type JsonType = (typeof JSON_TYPES)[number]

/** 編輯器的大類：前十個是 UI 15.2.2 的十類；rules 是規則表；system 是不給玩家看的。 */
export const CATEGORIES = ['world', 'net', 'people', 'items', 'skills', 'enemies', 'events', 'quests', 'media', 'guides', 'rules', 'system'] as const
export type Category = (typeof CATEGORIES)[number]
export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  world: '世界', net: '內海', people: '人物', items: '物品', skills: '技能', enemies: '敵人', events: '事件', quests: '任務', media: '媒體', guides: '指南',
  rules: '規則表', system: '不進編輯器',
}

/** 這一種在編輯器裡怎麼編：表單（也能切 JSON）、只有 JSON、唯讀、不列出來。 */
export const EDIT_MODES = ['form', 'json', 'readonly', 'hidden'] as const
export type EditMode = (typeof EDIT_MODES)[number]

/**
 * 表單的元件。工單的十一種之外多兩種（實作補記）：toggle 是布林的勾選、group 是有 properties 的物件（底下一格一格畫）。
 * 沒寫 widget 時由 formModel 從欄位的格式推（widgetOf）。
 */
export const WIDGETS = ['text', 'longtext', 'number', 'enum', 'ref', 'list', 'effects', 'requires', 'json', 'color', 'tags', 'toggle', 'group'] as const
export type Widget = (typeof WIDGETS)[number]

/** 三個共用的 $ref。 */
export const SHARED_REFS = ['cpp:effects', 'cpp:requires', 'cpp:text'] as const
export type SharedRef = (typeof SHARED_REFS)[number]

/**
 * 效果與條件的兩種寫法（x-cpp.dialect；用 cpp:effects、cpp:requires 的欄位一定要寫）：
 * - cpp:effects：event 是事件、任務、委託的效果（`["種類", 參數…]` 或 `{ kind, … }`；種類讀 k.effects.kinds()）；
 *   battle 是戰鬥的效果（`{ op, … }`；種類讀 k.battle.effectIds()）。
 * - cpp:requires：story 是事件與任務線的鍵值物件（DATA 4、14.5：flags、counters、rep……，其餘的鍵是條件種類）；
 *   condition 是核心的條件（`{ kind, … }`，all／any／not 帶 of；種類讀 k.conditions.kinds()）。
 */
export const DIALECTS: Readonly<Record<'cpp:effects' | 'cpp:requires', readonly string[]>> = {
  'cpp:effects': ['event', 'battle'],
  'cpp:requires': ['story', 'condition'],
}
export const ALL_DIALECTS = ['event', 'battle', 'story', 'condition'] as const
export type Dialect = (typeof ALL_DIALECTS)[number]

/**
 * 一個條件裡的一項（M7-schema-fix）：同一個物件裡另一個欄位的值。
 * - 值的陣列：那一格有寫，而且是其中一個（`["sink"]`；可以放 null，表示寫了 null）。
 * - `"absent"`：那一格沒寫；`"present"`：那一格有寫（任何值，含 null）。
 */
export type CondTest = Primitive[] | 'absent' | 'present'
/** 一個條件：鍵是同一個物件裡別的欄位（要在同一格的 properties 裡），每一項都成立才算（且）。 */
export type FieldCond = Record<string, CondTest>
/** requiredWhen、onlyWhen 的寫法：一個條件，或條件的陣列（其中一個成立就算：或）。 */
export type FieldWhen = FieldCond | FieldCond[]

/** 這一種內容給誰看（v0.1.9 E2a）：common 編輯器平常就列；advanced 收進「進階」（規則表全部是）。 */
export const TIERS = ['common', 'advanced'] as const
export type Tier = (typeof TIERS)[number]

/** 「更多欄位」的一組。 */
export interface LayoutGroup {
  /** 組名（給玩家看的短中文） */
  label: string
  /** 同一格物件的欄位 */
  keys: string[]
  /**
   * 選了哪一種才用得到（例：任務點的 `{ "kind": ["combat"] }`；寫法同 onlyWhen）：成立時這一組和常用欄位一起攤開，不成立時收著。
   * 只管顯示：和 onlyWhen 不同，條件不成立時寫了不算錯，寫過的照樣顯示。
   */
  when?: FieldWhen
}

/** 一格物件的欄位怎麼分（v0.1.9 E2a）：common 一開始就看得到，其餘在 more 的某一組；每一個欄位剛好出現一次。沒寫＝欄位少，全部都是常用。 */
export interface FieldLayout {
  common: string[]
  more: LayoutGroup[]
}

/** 編號一類自動產生的欄位：列在 required 也收在「更多」。 */
export const AUTO_KEYS: readonly string[] = ['id', 'uid']

/** 檢定那一格的寫法（v0.1.9 E2a；checks.ts）：tuple 是 `[基本功, 屬性, 難度]`、`[基本功, 難度]`；object 是 `{ skill, attr, dc, … }`。 */
export const CHECK_FORMS = ['tuple', 'object'] as const
export type CheckForm = (typeof CHECK_FORMS)[number]

/**
 * 條件那一格收哪幾種寫法（v0.1.9 E2c；conds.ts）：story 任務線的鍵值物件；one 一個條件；list 一串；either 一個或一串；
 * flags 是 either 再加 `{ flags, flags_any, flags_none }` 的簡寫，gate 是親密度門檻要的東西：一件關係事件（字串 `relation_event`）、一個條件，或那種簡寫。用 cpp:requires 的不用寫（照 dialect）。
 */
export const COND_FORMS = ['story', 'one', 'list', 'either', 'flags', 'gate'] as const
export type CondForm = (typeof COND_FORMS)[number]

/** 名字對到一個值的物件：名字怎麼來。 */
export interface MapKeys {
  ref?: string | string[]
  labels?: Record<string, string>
  /** 值是什麼看名字的（事件的 where：block 的值是街區、layer 的值是現實或內海）：名字 → 那個值引用哪一種、有哪些已知的字 */
  values?: Record<string, { ref?: string | string[]; extra?: Record<string, string> }>
}

/** 欄位的 x-cpp。 */
export interface FieldMeta {
  /** 表單上的名字 */
  label?: string
  /** 一句說明（給寫內容的人看） */
  help?: string
  widget?: Widget
  /** 引用哪一個或哪幾個內容種類（值是那一種的 id） */
  ref?: string | string[]
  /**
   * 配 ref：不在內容裡也可以寫的值與名字（例：沒有勢力的 none、沒有自己那筆勢力的牌子）；選單列得出來，不算查不到。
   * 不配 ref（寫字的格子或它的 items；v0.1.9 E2d）：沒有固定清單的字裡，已知的那幾個與名字；沒列的字照收、照原字顯示。
   */
  extra?: Record<string, string>
  /** enum 每個值的中文名（鍵是值的字串） */
  labels?: Record<string, string>
  /** 唯讀（Q3 的 (a)：規則表裡的數字欄） */
  readonly?: boolean
  /** validate 其實沒有擋、但編輯器要提醒的欄位：寫原因。一致性測試的 (d)、(e)、(g)、(h) 略過它與它底下的每一格 */
  lenient?: string
  /**
   * 只在編輯器要求必填（M7-names）：這一欄列在那個物件的 required（表單照樣標必填），但 validate 不擋沒寫的（遊戲照樣收）。
   * 一致性測試的 (d) 拿掉它時不和 validate 比；checkEntry 沒寫它不算錯，放進 CheckOptions.soft（世界編輯器報成提醒）。
   * 只寫在物件的欄位上，而且那一欄要列在同一格的 required。用在每一種內容的名稱 name（quest 是 title）。
   */
  editorRequired?: boolean
  /** cpp:effects、cpp:requires 的寫法 */
  dialect?: Dialect
  /** 表單上的順序（小的在前；沒寫的照宣告的順序排在後面） */
  order?: number
  /** 描述欄位（給 AI 的事實；DATA 1.4 節，M7-context-core）：表單把它們放在「描述（給 AI 看的）」一組。要和程式登記的描述（k.prompts.desc）一樣，一致性測試比對 */
  desc?: true
  /** 描述欄位的建議字數（只在編輯器提醒；list 的欄位是每一句）。上限寫 maxLength（list 寫 maxItems 與每一句的 maxLength） */
  suggest?: number
  /** 陣列的描述欄位（台詞、認識的人）的建議筆數（只在編輯器提醒；M7-engine-followups-6）。要和程式登記的 DescField.list.suggest 一樣，一致性測試比對 */
  listSuggest?: number
  /**
   * 條件必填（M7-schema-fix）：同一個物件裡別的欄位符合條件時，這一欄要寫（例：`{ "kind": ["part"] }`、`{ "modes": "absent", "wage_formula": "absent" }`）。
   * 條件不成立時照選填。只寫在物件的欄位上（properties 底下那一格），這一欄不能同時列在 required。
   */
  requiredWhen?: FieldWhen
  /**
   * 只在條件成立時寫（M7-schema-fix）：條件不成立時寫了算錯，表單把它藏起來（例：`{ "pressure": ["sink"] }`）。
   * 只寫在物件的欄位上。一欄「只在 X 時寫、那時必填」就 requiredWhen 與 onlyWhen 都寫同一個條件。
   */
  onlyWhen?: FieldWhen
  /** 這一格物件底下的欄位哪些常用、其餘怎麼分組（只寫在有 properties 的那一格） */
  layout?: FieldLayout
  /**
   * 「名字對到一個值」的物件（additionalProperties 是一格）的名字怎麼來（v0.1.9 E2b）：ref 是哪幾種內容的 id，labels 是固定的幾個名字與中文。
   * 只給表單選名字、寫中文用，不多擋；不寫就自己打名字。
   */
  keys?: MapKeys
  /** 這一格是檢定：表單給基本功、屬性、難度三格（checks.ts） */
  check?: CheckForm
  /** 這一格是條件：表單先選種類再填格子（conds.ts）；內容的寫法照 validate，這裡只說收哪一種 */
  cond?: CondForm
  /** 配 lenient：validate 沒擋，但是內容全部載入之後還會查，寫錯那一筆照樣進不了遊戲。表單不標「只提醒」 */
  late?: true
}

/** 種類的 x-cpp（最外層）。 */
export interface KindMeta {
  category: Category
  /** UI 15.2.2 那一列的名字（例：構裝與快駭） */
  group: string
  /** 種類的中文名 */
  label: string
  edit: EditMode
  /** id 的前綴（例：vh_）；沒有固定前綴的不寫 */
  prefix?: string
  /** 清單上顯示哪一欄；沒寫是 name（沒有 name 就是 id） */
  title?: string
  /** 同一類裡的順序 */
  order: number
  /** 常用還是進階；沒寫算進階 */
  tier?: Tier
  /** 最外層的欄位哪些常用、其餘怎麼分組；沒寫是全部常用（編號除外） */
  layout?: FieldLayout
}

/** enum、const 的值（null 是 M7-schema-fix 加的：可以寫 null 的欄位用 enum 列出時要列 null）。 */
export type Primitive = string | number | boolean | null

/** 欄位表的一格（JSON Schema 的子集）。 */
export interface FieldNode {
  type?: JsonType | JsonType[]
  enum?: Primitive[]
  const?: Primitive
  minimum?: number
  maximum?: number
  /** 要嚴格大於這個數（JSON Schema 2020 的數字寫法；「大於 0」寫 0）。M7-engine-followups-2 第 7 項 */
  exclusiveMinimum?: number
  /** 要嚴格小於這個數 */
  exclusiveMaximum?: number
  minLength?: number
  maxLength?: number
  pattern?: string
  items?: FieldNode
  minItems?: number
  maxItems?: number
  properties?: Record<string, FieldNode>
  required?: string[]
  additionalProperties?: boolean | FieldNode
  oneOf?: FieldNode[]
  $ref?: string
  description?: string
  default?: unknown
  examples?: unknown[]
  'x-cpp'?: FieldMeta
}

/** 一個種類的欄位表（engine/data/schemas/<kind>.json）。 */
export interface FieldTable {
  kind: string
  'x-cpp': KindMeta
  /**
   * 至少兩筆：第一筆是最小的（只寫必填的，加上條件成立的條件必填）；第二筆起是完整的，每一筆都要合格，**合起來**每一個欄位都至少寫一次
   * （M7-schema-fix：互斥的欄位一筆寫不下，分幾筆寫）。
   */
  examples: Array<Record<string, unknown>>
  type: 'object'
  description?: string
  properties: Record<string, FieldNode>
  required: string[]
  additionalProperties?: boolean | FieldNode
  $defs?: Record<string, FieldNode>
}

/** 一個問題：path 是欄位的位置（`traits[1].license_lock`；整筆是空字串），msg 是給玩家看的中文句子。 */
export interface EntryProblem {
  path: string
  msg: string
}

// ---------------------------------------------------------------------------------------------------------------------
// 參數表（M7-engine-followups 第 5 項；格式見 engine/schemas/README.md「參數表」）：一種效果或條件的參數欄位，給之後的子編輯器產生表單。

/**
 * 參數表屬於哪一張登錄表：effect 事件的效果（k.effects）、battle 戰鬥的效果（k.battle）、condition 條件（k.conditions）；
 * outcome 是只有事件與戰敗事件的選項結果能寫的指示（開戰、接下一件事件、開活動；事件的執行器自己管，不在登錄表；v0.1.9 E2a）。
 */
export const PARAM_OF = ['effect', 'battle', 'condition', 'outcome'] as const
export type ParamOf = (typeof PARAM_OF)[number]
/** 分辨種類的鍵：效果與條件寫 kind，戰鬥的效果寫 op（參數表的 properties 不寫它）。 */
export const PARAM_DISCRIMINATOR: Readonly<Record<ParamOf, 'kind' | 'op'>> = { effect: 'kind', battle: 'op', condition: 'kind', outcome: 'kind' }

/**
 * 一種效果或條件的參數表：欄位表的「一格物件」（properties、required、additionalProperties、$defs，每一格的寫法和欄位表一樣），加上
 * of（哪一張登錄表）、kind（種類）、label（中文名）、help（一句說明）、examples（完整的一筆，含 kind 或 op；選寫）。
 * validate 照舊是唯一的真相；參數表只給子編輯器產生表單與即時提醒（和欄位表同一個原則，dev/adr/0024 D3）。
 */
export interface ParamTable {
  of: ParamOf
  kind: string
  label?: string
  help?: string
  /** 常用的種類在選單裡的順序（1 起）；沒寫是少用的 */
  common?: number
  /** 參數多的種類：哪些常用、其餘怎麼分組 */
  layout?: FieldLayout
  description?: string
  type: 'object'
  properties: Record<string, FieldNode>
  required: string[]
  additionalProperties?: boolean | FieldNode
  $defs?: Record<string, FieldNode>
  examples?: Array<Record<string, unknown>>
}
