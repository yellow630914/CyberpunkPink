/**
 * 顯示名稱的共用查表（0ao）：畫面上的名字只經這裡，不露內部 id。
 * 規則：資料裡已經是中文（或任何不像 id 的字）就原樣用；像內部 id（英文小寫、數字、底線、連字號）的，查表，查不到就顯示中性字。
 * 只做顯示，沒有規則。
 */

/** 查不到名字時顯示的中性字 */
export const NEUTRAL_NAME = '未命名'

/** 看起來像內部 id 或英文 key（abc、org_hive_、part-1、M7-xxx）。 */
export const looksLikeId = (s: string): boolean => /^[A-Za-z][A-Za-z0-9]*([_\-:.][A-Za-z0-9]*)*$/.test(s.trim()) && !/\s/.test(s.trim())

/** 牌子（ITEMS 1.2 節）：id → 名字。勢力做的牌子用勢力的短名。 */
export const BRAND_NAMES: Readonly<Record<string, string>> = {
  orihime: '織女', starbelle: '星旗', kunlun: '崑崙', hizakura: '緋櫻', nightingale: '夜鶯', eden: '伊甸園', kaleido: '萬華鏡', blackspring: '黑泉',
  nectar: '蜜腺', chrome: '無宿改', rouge: '胭脂堂', sanctum: '聖堂', doujin: '同人', whiteglove: '白手套', couture: '玻璃岸工坊', tokkou: '特攻',
  angel: '天使急救', generic: '無牌',
}

/** 勢力（FACTIONS 的短名）：資料查不到時的備用表。畫面有引擎的名字就先用引擎的。 */
export const FACTION_NAMES: Readonly<Record<string, string>> = {
  hizakura: '緋櫻', starbelle: '星旗', kunlun: '崑崙', nectar: '蜜腺', nightingale: '夜鶯', kaleido: '萬華鏡', eden: '伊甸園', blackspring: '黑泉', angel: '天使急救',
  orihime: '織女', netvigil: '貞網局', sweetheart: '甜心', honey: '蜜糖會', rouge: '胭脂堂', chrome: '無宿眾', tokko: '特攻姬', nora: '野良', whisper: '牆語者',
  rose: '野薔薇', festival: '祭典組', maids: '女僕公會', strippers: '拆體客', doujin: '同人眾', guard: '親衛隊', lonestar: '孤星連', bare: '素體教',
  banquet: '夜宴社', police: '市警', suppress: '鎮溺隊',
}

/** 物品類別 */
export const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  weapon: '武器', armor: '護甲', clothing: '服裝', accessory: '飾品', consumable: '消耗品', drug: '藥', ammo: '彈藥', tool: '工具', part: '零件', cargo: '貨物',
  toy: '成人道具', misc: '雜物', cyberware: '義體', deck: '甲板', construct: '構裝', skin: 'SKIN', quickhack: '快駭程式', blueprint: '設計圖',
}

/** 取前 n 個字（照碼位，不把表情符號切成半個） */
export const clipChars = (s: string, n: number): string => Array.from(s).slice(0, n).join('')

/** 不像 id 的字原樣用；像 id 的查 table，查不到顯示中性字。 */
export function plainName(raw: string | null | undefined, table: Readonly<Record<string, string>> = {}): string {
  if (raw === null || raw === undefined) return NEUTRAL_NAME
  const s = String(raw).trim()
  if (s === '') return NEUTRAL_NAME
  if (Object.prototype.hasOwnProperty.call(table, s)) return table[s]!
  return looksLikeId(s) ? NEUTRAL_NAME : s
}

/** 牌子的名字；沒有自己牌子的勢力，牌子就是勢力的 id（引擎的 windowOptions：brand ?? faction），查勢力的短名（0ll-C：勢力窗口寫「牌子 未命名」） */
export const brandName = (id: string | null | undefined): string => plainName(id, { ...FACTION_NAMES, ...BRAND_NAMES })
export const factionName = (id: string | null | undefined): string => plainName(id, FACTION_NAMES)
export const categoryName = (id: string | null | undefined): string => plainName(id, CATEGORY_LABELS)

/** 把一串牌子 id 轉成名字、去掉重複 */
export const brandNames = (ids: readonly string[]): string[] => [...new Set(ids.map(brandName))]

/** 地點名稱：去掉資料裡夾的分類括號（「主角的單位（一級據點）」→「主角的單位」）。其他括號（地下室、七樓）是地點的一部分，留著。 */
export const placeShort = (name: string): string => name.replace(/（[一二三四五六七八九十零]+級據點）/g, '').trim()
/** 日誌標頭的短版（手機）：只留最後兩段（街區・設施） */
export const placeTail = (place: string): string => place.split(' · ').slice(-2).join(' · ')

/** 夾在名字後面的內部 id 括號（「蜂巢的開場（org_hive_）」）。只拿掉裡面是小寫英數加底線（至少一個底線）的括號。 */
const ID_PAREN = /[（(]\s*[a-z][a-z0-9]*(?:_[a-z0-9]*)+\s*[）)]/g
/** 巢狀的引號：外層「」，裡面再有「」時，裡面那層改成『』 */
export function nestQuotes(text: string): string {
  let depth = 0
  let out = ''
  for (const ch of text) {
    if (ch === '「') { depth += 1; out += depth >= 2 ? '『' : ch }
    else if (ch === '」') { out += depth >= 2 ? '』' : ch; depth = Math.max(0, depth - 1) }
    else out += ch
  }
  return out
}
/** 任務、事件這類名字與系統句子：去掉夾進去的 id 括號、修巢狀引號。只做顯示。 */
export const tidyTitle = (text: string): string => nestQuotes(text.replace(ID_PAREN, '')).replace(ALERT_ZERO, '（警戒已到上限，沒有再增加）')
/**
 * 引擎的警戒原因句尾「（警戒 +0）」（0ik ⑩）：警戒已經到 100，這一步加的被夾成 0，句子卻只寫 +0，玩家不知道為什麼沒有加。
 * 每一步的警戒量都是正的（監視器 +2、被看到 +5……），+0 只會是到頂；只改顯示，數字與報告不動。
 */
const ALERT_ZERO = /（警戒 \+0）/g
