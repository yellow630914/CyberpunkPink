// L0 型別：一個人的身體（CHARACTER 1.2、1.3 節；DATA 第 8 節 look.body、look.private；dev/adr/0024 D12；dev/work/M7-ts-core.md）。
//
// 欄位表照 features/creation 的 lookBody.ts、lookPrivate.ts 一字不差地複製（M7-ts-core 只複製；第 41 張 M7-ts-body 讓 creation、npcs 改從這裡匯入，同名照舊匯出）。
// 值照舊是 CHARACTER 1.2 表上的中文詞（W51），陣列的順序就是級數（有級數的欄位：小的在前）。
// 全部都是成年人的身體：「小」「平」只指尺寸。
//
// 性別查表（CHARACTER 1.3；DECISIONS「性別照身體查表」）：胸 × 性器官 × 臉 → 性別，每一格只對到一個性別。界線是這裡的兩個常數，查表的函式在 core/rules/body.ts。
// 私處加裝的義體不算進查表（DECISIONS「M7 延後項目的處置」第 11 條）：只看原生的胸、性器官（look.private.organs）與臉。

import type { ActorId, GenderId } from './ids'
import type { GameState } from './state'

// ---- look.body 的十四欄 ----

/** 十四個欄位與可選值：陣列的順序就是級數（有級數的欄位：小的在前）。和 creation 的 BODY_FIELDS 同一份。 */
export const BODY_FIELDS = {
  bust_size: ['平', '小', '中', '大', '巨', '爆'],
  bust_shape: ['圓', '水滴', '錐', '外擴', '扁', '挺', '微垂'],
  waist_size: ['極細', '細', '勻稱', '粗', '厚實'],
  waist_shape: ['直筒', '沙漏', '有腹肌', '柔軟', '有人魚線'],
  hip_size: ['小', '中', '大', '巨'],
  hip_shape: ['圓', '心形', '方', '梨', '扁'],
  thigh_size: ['纖細', '勻稱', '結實', '粗', '豐厚'],
  thigh_tone: ['緊實', '勻稱', '柔軟', '豐腴'],
  foot_size: ['小', '中', '大'],
  foot_arch: ['扁平', '普通', '高'],
  hand_size: ['小', '中', '大'],
  finger_length: ['短', '中', '長'],
  face_gender: ['陽剛', '偏陽剛', '中性', '偏女性化', '女性化'],
  face_shape: ['鵝蛋', '圓', '瓜子', '方', '心形', '長'],
} as const satisfies Record<string, readonly string[]>

export type BodyField = keyof typeof BODY_FIELDS

/** 欄位的順序（照 CHARACTER 1.2 的表）。 */
export const BODY_FIELD_IDS = Object.keys(BODY_FIELDS) as BodyField[]

/** 有級數的欄位（大小、粗細、肉感、足弓、手指、臉的陽剛↔女性化）。其餘是形狀類。 */
export const BODY_GRADED: readonly BodyField[] = ['bust_size', 'waist_size', 'hip_size', 'thigh_size', 'thigh_tone', 'foot_size', 'foot_arch', 'hand_size', 'finger_length', 'face_gender']

/** 形狀類的欄位（沒有高低）。 */
export const BODY_SHAPES: readonly BodyField[] = BODY_FIELD_IDS.filter((f) => !BODY_GRADED.includes(f))

/** 給玩家看的欄位名（報告、原因句、畫面）。 */
export const BODY_FIELD_LABELS: Readonly<Record<BodyField, string>> = {
  bust_size: '胸的大小', bust_shape: '胸的類型', waist_size: '腰的粗細', waist_shape: '腰的類型', hip_size: '臀的大小', hip_shape: '臀的形狀',
  thigh_size: '大腿的粗細', thigh_tone: '大腿的肉感', foot_size: '足的大小', foot_arch: '足弓', hand_size: '手的大小', finger_length: '手指',
  face_gender: '臉的陽剛↔女性化', face_shape: '臉型',
}

/** 每個部位的兩個欄位（組字與畫面分組用）：先量（大小、粗細）再形（類型）。 */
export const BODY_PARTS: ReadonlyArray<{ part: string; fields: readonly [BodyField, BodyField]; names: readonly [string, string] }> = [
  { part: '胸', fields: ['bust_size', 'bust_shape'], names: ['大小', '類型'] },
  { part: '腰', fields: ['waist_size', 'waist_shape'], names: ['粗細', '類型'] },
  { part: '臀', fields: ['hip_size', 'hip_shape'], names: ['大小', '形狀'] },
  { part: '大腿', fields: ['thigh_size', 'thigh_tone'], names: ['粗細', '肉感'] },
  { part: '足', fields: ['foot_size', 'foot_arch'], names: ['大小', '足弓'] },
  { part: '手', fields: ['hand_size', 'finger_length'], names: ['大小', '手指'] },
  { part: '臉', fields: ['face_gender', 'face_shape'], names: ['氣質', '臉型'] },
]

// ---- 私處：器官與兩組的值 ----

/** 性器官（look.private.organs 的值）：陰莖在前（畫面與組字的順序）。 */
export const ORGAN_IDS = ['penis', 'vulva'] as const
export type OrganId = (typeof ORGAN_IDS)[number]

export interface OrganTable {
  /** 這一組叫什麼（給玩家看；原因句用） */
  name: string
  /** 大小那一格叫什麼（vulva 的大小是陰蒂的大小） */
  sizeName: string
  /** 類型那一格叫什麼（vulva 的類型是陰唇） */
  shapeName: string
  /** 大小：由小到大 */
  size: readonly string[]
  shape: readonly string[]
}

/** 兩組的選項（CHARACTER 1.2 節）。和 creation 的 PRIVATE_GROUPS 同樣的值。 */
export const ORGANS: Readonly<Record<OrganId, OrganTable>> = {
  penis: { name: '陰莖', sizeName: '陰莖的大小', shapeName: '陰莖的類型', size: ['小', '中', '大', '巨'], shape: ['直', '上翹', '粗短', '細長', '包皮蓋著'] },
  vulva: { name: '陰部', sizeName: '陰蒂的大小', shapeName: '陰唇的類型', size: ['小', '中', '大', '很大'], shape: ['小而緊閉', '微微露出', '花瓣狀', '豐厚'] },
}

/** 私處的細節（各性別共用一張）。和 creation 的同名常數同樣的值。 */
export const PRIVATE_DETAILS: readonly string[] = [
  '剃得乾乾淨淨', '修成一小撮', '自然', '毛很多', '雷射除過毛', '光滑', '私處有光紋刺青', '私密義體（感官強化）', '做過的（換了的）',
]

/** 沒寫 organs 時照性別：女 vulva；男、男娘、TS penis；扶他兩者（= creation 的 privateGroupsOf）。不認得的性別當女性（organsOf）。 */
export const DEFAULT_ORGANS: Readonly<Record<GenderId, readonly OrganId[]>> = {
  female: ['vulva'],
  male: ['penis'],
  femboy: ['penis'],
  trans_f: ['penis'],
  futa: ['penis', 'vulva'],
}

/** 性別給玩家看的名字（報告、原因句）。 */
export const GENDER_LABELS: Readonly<Record<GenderId, string>> = { female: '女性', male: '男性', femboy: '男娘', trans_f: 'TS', futa: '扶他' }

// ---- 性別查表的界線（CHARACTER 1.3；使用者 2026-12-04）----

/** 只有陰莖時，胸（bust_size）在這一級以上是 TS；以下（平、小）是男娘一側。 */
export const GENDER_BUST_TS_FROM = '中'
/** 只有陰莖而且平胸時，臉（face_gender）在這一級以下（陽剛、偏陽剛）是男；以上（中性起）是男娘。 */
export const GENDER_FACE_MALE_UPTO = '偏陽剛'

/**
 * 沒寫值時照性別的預設（CHARACTER 1.2「預設」、1.3）：要落在這個性別允許的格子裡，所以「什麼都沒寫的身體」查表一定回到原本的性別。
 * 男：胸「平」、臉「偏陽剛」；男娘：胸「平」（臉照一般的預設「中性」）。其餘性別、其餘欄位照一般的預設（有級數的取中間偏小那一級，形狀類沒有）。
 * 男性的臉、男娘的胸是 2026-12-04 查表之後加的（暫定；第 41 張讓 creation 的 bodyDefaults 改用這一張）。
 */
export const GENDER_BODY_DEFAULTS: Readonly<Record<GenderId, Readonly<Partial<Record<BodyField, string>>>>> = {
  female: {},
  male: { bust_size: '平', face_gender: '偏陽剛' },
  femboy: { bust_size: '平' },
  trans_f: {},
  futa: {},
}

// ---- 掛點 body.of、body.patch、body.block 的形狀（core/state/hooks.ts；呼叫的函式在 core/rules/body.ts）----

/** 一個人的身體現在是什麼（掛點 body.of 的回答）。值都是原樣（不篩選）：要不要顯示私處，由呼叫的人照 intimate_body 決定。 */
export interface BodySheet {
  who: ActorId
  /** 誰回答的（功能 id，等於掛 body.of 時的 owner）：改身體也要找它 */
  owner: string
  gender: GenderId | undefined
  /** 照 organsOf 算好的（有寫 organs 照它，沒寫照性別） */
  organs: OrganId[]
  /** look.private.organs 有沒有明寫（舊存檔、沒動過手術的是 false） */
  organsSet: boolean
  /** 十四欄存的值（不含 _text；沒存的欄位不在裡面，要預設用 bodyValue） */
  body: Partial<Record<BodyField, string>>
  /** 每個器官存的大小與類型（沒存的不在裡面；不屬於現在器官的那一組也照存的給） */
  private: Partial<Record<OrganId, { size?: string; shape?: string }>>
}

/**
 * 要把身體改成這樣（bodyPatch 的輸入）。只寫要改的。性別不在這裡：改完之後由核心照查表算（BodyNext.gender），回答的功能不用自己判斷。
 */
export interface BodyPatch {
  /** 欄位改成這個值（要在那一欄的清單裡）；療程一次長一級，就是每次送一個值 */
  body?: Partial<Record<BodyField, string>>
  /** 器官整組換掉（非空、不重複）；手術用。寫了就把 organs 明寫進 look.private */
  organs?: OrganId[]
  /** 器官的大小與類型（只寫要改的那一格）；null 是拿掉那一組的值（拆掉的器官） */
  private?: Partial<Record<OrganId, { size?: string; shape?: string } | null>>
}

/**
 * 改完之後的身體（planBody 算的；掛點 body.block、body.patch 都拿得到）。
 * 性別換了的時候，沒存的胸與臉照原本性別的預設寫進 body（換了性別預設會跟著變，先寫死，畫面上的值才不會自己跳）。
 */
export interface BodyNext {
  body: Partial<Record<BodyField, string>>
  organs: OrganId[]
  /** 改完之後 organs 是不是明寫的（patch 寫了 organs，或本來就明寫） */
  organsSet: boolean
  private: Partial<Record<OrganId, { size?: string; shape?: string }>>
  /** 改完之後的性別：胸、性器官、臉有變才查表（genderOfBody），沒變照舊 */
  gender: GenderId | undefined
  /** 性別換了 */
  genderChanged: boolean
}

/** 掛點 body.block、body.patch 問的事。 */
export interface BodyQuery {
  state: GameState
  who: ActorId
  patch: BodyPatch
  sheet: BodySheet
  next: BodyNext
}
