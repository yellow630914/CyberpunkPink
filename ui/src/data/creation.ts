/**
 * 建角的資料（docs/systems/CHARACTER.md 第 1～5 節、CORE_RULES 第 1、2 節、CYBERWARE 第 7 節）。
 * 點數、數字、特質、生命軌跡、橋與義體、裝備、出身的清單都是引擎的（正式世界是正式包；示意世界是 data/demo/creation.ts）：這裡只有顯示用的名字與外觀的詞條。
 */
export const ATTRS = ['體格', '反應', '技術', '智識', '意志', '魅力'] as const
export type AttrName = typeof ATTRS[number]

/** 十八項基本功，照屬性分六組（CORE_RULES 第 2 節）。icon 是第 2 層的基本功圖標。 */
export const BASIC_SKILLS: Array<{ attr: AttrName; name: string; icon: string; hint: string }> = [
  { attr: '體格', name: '格鬥', icon: 'ic-bs_brawl', hint: '近身的命中與擒拿。' },
  { attr: '體格', name: '運動', icon: 'ic-bs_athletics', hint: '攀爬、衝刺、破門、負重。' },
  { attr: '體格', name: '重裝', icon: 'ic-bs_heavy', hint: '重武器的命中，以及重型防具穿不穿得動。' },
  { attr: '反應', name: '槍械', icon: 'ic-bs_firearms', hint: '手槍到步槍的命中。' },
  { attr: '反應', name: '操縱', icon: 'ic-bs_piloting', hint: '車、無人機、機甲的移動與射擊。' },
  { attr: '反應', name: '隱匿', icon: 'ic-bs_stealth', hint: '潛行、藏東西、扒竊。' },
  { attr: '技術', name: '機械', icon: 'ic-bs_mechanics', hint: '武器與護甲的組裝與修理、陷阱、開鎖。' },
  { attr: '技術', name: '義體學', icon: 'ic-bs_cyberware', hint: '義體的組裝、安裝、拆卸。' },
  { attr: '技術', name: '醫療', icon: 'ic-bs_medicine', hint: '急救、手術、生體件。' },
  { attr: '智識', name: '介面', icon: 'ic-bs_interface', hint: '快駭、破解、網內的操作。' },
  { attr: '智識', name: '調查', icon: 'ic-bs_investigate', hint: '主動找：搜索、踩點、查證、看穿謊言。' },
  { attr: '智識', name: '街頭直覺', icon: 'ic-bs_streetwise', hint: '被動察覺：嗅得到麻煩、埋伏與跟蹤；認人、打聽、黑市的行情。' },
  { attr: '意志', name: '威嚇', icon: 'ic-bs_intimidate', hint: '恐嚇、對峙、審問。' },
  { attr: '意志', name: '定力', icon: 'ic-bs_resolve', hint: '抵抗誘惑、控制、契約指令。' },
  { attr: '意志', name: '同步', icon: 'ic-bs_sync', hint: '撐住回灌；同時連得住幾台無人機、多大的機甲。' },
  { attr: '魅力', name: '交涉', icon: 'ic-bs_negotiate', hint: '談判、殺價、說服。' },
  { attr: '魅力', name: '誘惑', icon: 'ic-bs_seduce', hint: '勾引、成人場景、感載的社交攻擊。' },
  { attr: '魅力', name: '表演', icon: 'ic-bs_perform', hint: '演戲、偽裝、唱歌、直播。' },
]

export const CORPS = ['緋櫻', '星旗', '崑崙', '蜜腺', '夜鶯', '萬華鏡', '伊甸園', '黑泉', '天使急救', '織女', '貞網局', '甜心食品'] as const

// 出身的名稱、說明、身分、住處、白給與建議組合都是引擎現在的 origin 內容（lib/originCard.ts），這裡不再有一份。

/**
 * 外觀（CHARACTER 1.1 節、NPC_SYSTEM 4.3 節與 13.9～13.11 節的詞條）。和 NPC 用同一套部位：
 * 身形（身高、體型、體態、聲音、膚色；身材帶照體型帶）、臉與眼（含唇；臉型與陽剛↔女性化是 look.body）、髮（髮型分短、中長、長三組）；身體一區在 BODY_DETAILS 與引擎給的 look.body、look.private 選項。
 * 外露的義體、獸化、風格不在這裡選：由裝的義體與穿的衣服推出來（第四版）。
 * 每一格都是下拉；選項照 13.10 節的句子濃縮成詞條，程式組字時照身材帶抽那一格的句子。詞庫不收任何幼態的描述。
 */
export interface LookField {
  k: string; name: string; opts: string[]; hint?: string
  /** 成人內容：內容篩選關掉「身體的私密描寫」時不顯示 */ adult?: boolean
  /** 這一格只有在另一格不是「沒有」時才有意義 */ needs?: { k: string; not: string }
  /** 下拉分組（optgroup）：有這一項時，opts 是各組 items 攤平的結果，元件照 groups 畫 */ groups?: LookOptGroup[]
}
export interface LookOptGroup { group: string; items: string[] }
export interface LookGroup { id: string; name: string; hint?: string; fields: LookField[] }
export const LOOKS = {
  pronoun: ['她', '他', '祂', '自訂'],
  view: ['第二人稱', '第三人稱'],
}
/** 有分組的格子：opts 由 groups 攤平，其他程式（隨機、成人分頁）照舊讀 opts。 */
function grouped(k: string, name: string, groups: LookOptGroup[], hint?: string): LookField {
  return { k, name, hint, groups, opts: groups.flatMap(g => g.items) }
}
/**
 * 體型決定身材帶的預設（CHARACTER 1.1 節）：選體型時身材帶跟著換，之後仍可單獨改身材帶。
 * 身材帶（纖細、勻稱、豐腴）才是組字時抽句子的那一欄；體型只是說這個身體的大致樣子，並且給身材帶一個預設。
 */
export const BUILD_FIGURE: Record<string, string> = {
  嬌小: '纖細', 纖瘦: '纖細', 勻稱: '勻稱', 運動型: '勻稱', 豐滿: '豐腴', 高大結實: '豐腴',
}
export const LOOK_GROUPS: LookGroup[] = [
  { id: 'body', name: '身形', hint: '體型自動帶出身材帶（嬌小、纖瘦→纖細；勻稱、運動型→勻稱；豐滿、高大結實→豐腴）；身材帶決定其他部位從哪一欄抽句子（NPC_SYSTEM 13.9 節），不另開一格。', fields: [
    { k: 'height', name: '身高', opts: ['150 公分以下', '150～159 公分', '160～169 公分', '170～179 公分', '180～189 公分', '190 公分以上'] },
    { k: 'build', name: '體型', opts: ['嬌小', '纖瘦', '勻稱', '運動型', '豐滿', '高大結實'], hint: '敘事怎麼寫這個身體，並決定身材帶的預設；不改數值。嬌小指骨架小、個子矮的成年人。' },
    { k: 'posture', name: '體態', opts: ['走路很輕、貼著牆邊走', '站得很直、下巴微抬', '步子大、手臂擺得穩', '腰胯帶著上身擺動', '微微駝背、手插口袋', '走路慢而穩', '總是靠在什麼東西上'] },
    { k: 'voice', name: '聲音', opts: ['低沉沙啞', '清亮乾淨', '輕柔的氣音', '慵懶、尾音拖長', '乾脆利落、語速快', '溫潤低緩', '菸嗓', '義體喉的電子混音'] },
    { k: 'skin', name: '膚色', opts: ['白皙', '偏白', '小麥色', '深褐', '深色', '曬斑與雀斑'] },
  ] },
  { id: 'face', name: '臉與眼', fields: [
    { k: 'eyeShape', name: '眼型', opts: ['狹長的單眼皮', '有神的雙眼皮', '眼尾上挑', '眼尾下垂', '總是半瞇著', '大眼、睫毛長'] },
    { k: 'eyes', name: '眼睛的顏色', opts: ['黑', '深褐', '褐', '琥珀', '灰', '灰綠', '淺藍', '綠', '異色', '義眼的冷光'] },
    { k: 'lips', name: '唇', opts: ['薄而緊抿', '薄、嘴角習慣往下壓', '上薄下厚', '唇峰分明、唇形清楚', '小而圓潤', '厚而飽滿', '豐厚柔軟、微微張著', '穿了唇環'] },
    { k: 'mark', name: '臉上的記號', opts: ['沒有', '雀斑', '酒窩', '嘴角的痣', '眉尾的舊疤', '臥蠶', '眉心的直紋', '深色的口紅'] },
  ] },
  { id: 'hair', name: '髮', hint: '髮型分短髮、中長髮、長髮三類，下拉裡分組。', fields: [
    grouped('hair', '髮型', [
      { group: '短髮', items: ['剃到貼頭皮', '刺刺的短髮', '耳下的短髮', '不對稱短髮', '兩側推短、頭頂往後梳', '側剃（一邊剃到頭皮）', '莫霍克', '鮑伯頭', '精靈短髮（後頸推短）', '捲翹的短髮', '齊瀏海短髮'] },
      { group: '中長髮', items: ['及肩直髮', '內彎的鎖骨髮', '外翹的中長髮', '狼尾', '層次剪的中長髮', '空氣瀏海中長髮', '半紮（半丸子）', '低馬尾', '側邊編一條小辮', '蓬鬆的捲髮到肩', '單邊夾耳後、單邊遮眼'] },
      { group: '長髮', items: ['長直髮', '姬髮（齊瀏海、兩側長鬢髮）', '公主切', '長捲髮', '大波浪', '高馬尾', '雙馬尾', '一條粗辮子', '好幾條細辮子', '髮髻', '丸子頭', '長長的挑染髒辮', '側剃加長髮'] },
    ]),
    { k: 'hairColor', name: '髮色', opts: ['黑', '深棕', '栗色', '淺褐', '金', '蜂蜜色', '銀白', '白金', '灰藍', '灰黑', '酒紅', '紅褐', '粉紅', '退了色的粉紅', '紫紅', '螢光綠', '薄荷', '霓虹藍', '淡紫', '黑底挑染', '漸層（黑到粉紅）', '漸層（藍到紫）', '漸層（銀白到霓虹藍）', '雙色（一半黑、一半白）', '雙色（黑與霓虹粉）', '雙色（金與酒紅）'] },
    { k: 'hairTexture', name: '髮質', opts: ['細而軟', '一般', '又多又厚'] },
  ] },
]
/**
 * 身體各部位的「細節」下拉（M6-ui-look-merge；CHARACTER 1.1 節「身體」）：只留特徵類（刺青、繭、舊疤、戒指、塗色），
 * 講大小與形狀的選項都拿掉了（那些是 look.body 的欄位）。第一項「（不寫）」不送進引擎；存回原本的 look 鍵（chest、waist、hips、legs、feet、hands）。
 * 臀與腰沒有留下任何特徵類的選項，所以沒有細節那一格（使用者 2026-12-03：和類型重疊的刪掉、不另加胸臀細節）。
 */
export const DETAIL_NONE = '（不寫）'
export interface BodyDetail { k: string; part: string; opts: string[] }
export const BODY_DETAILS: BodyDetail[] = [
  { k: 'chest', part: '胸', opts: [DETAIL_NONE, '做過的'] },
  { k: 'waist', part: '腰', opts: [DETAIL_NONE] },
  { k: 'hips', part: '臀', opts: [DETAIL_NONE] },
  { k: 'legs', part: '大腿', opts: [DETAIL_NONE, '小腿線條明顯', '大腿外側有刺青'] },
  { k: 'feet', part: '足', opts: [DETAIL_NONE, '腳趾長而整齊', '腳底有厚繭', '常光著腳、腳底粗糙', '趾甲塗了顏色'] },
  { k: 'hands', part: '手', opts: [DETAIL_NONE, '厚實、指腹有繭', '柔軟、手背有小窩', '指甲修長塗色', '手背有舊疤', '戴著好幾枚粗戒指', '手背有刺青', '手穩而有力、虎口有硬皮'] },
]
/** 身材帶只有這三種（不在畫面上選，照體型帶） */
export const FIGURES = ['纖細', '勻稱', '豐腴']
/** 每個出身的兩個快速開始（CHARACTER 5.7 節，一個偏戰鬥、一個偏非戰鬥）。 */
export const QUICK_STARTS: Array<{ origin: string; name: string; role: string; line: string }> = [
  { origin: 'hive', name: '凜', role: '槍手', line: '四號塔長大的槍手，欠阿蓮一筆。' },
  { origin: 'hive', name: '小穗', role: '掮客', line: '在天井市場替人牽線的人。' },
  { origin: 'oldport', name: '阿海', role: '改造師', line: '倉庫區的拆體客，洗手不幹了。' },
  { origin: 'under', name: '影', role: '潛網者', line: '月台市長大，沒有登記的臉。' },
]
