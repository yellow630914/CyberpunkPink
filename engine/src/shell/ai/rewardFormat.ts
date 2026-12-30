// L7 外殼：算回報（reward）的輸出格式、在場的人與回應的正規化（待修 #23；dev/adr/0087；dev/work/0aq-ai-quality.md 第 1 節）。
//
// reward 不送結構化輸出（dev/adr/0086 第二節），格式全靠輸出那一句。0s 真打時模型第一次幾乎都交錯（不寫 from、source 亂寫、人寫名字、數量寫小數、親密度沒寫 key），
// 兩次都錯就走退路、AI 的回報整個不見。這裡做三件事：
//   1. rewardOutput：輸出那一句寫明格式、from 的合法來源（一般的鏈與場景收尾不同）、一律整數、人用 <people> 的 id，再附每一種 AI 可以用的效果怎麼寫
//      （EffectRegistry.aiGuides；效果沒寫 guide 的只列名字）。照這一局的登錄表算，同一局、同一種形式每一次都一樣（system 的快取吃得到）。
//   2. rewardPeople：這一次會寫到的人（id：名字），放進 <people>。rewardPlaces：自由行動「前往」可以填的街區（id：名字），放進 <places>（0ec；dev/adr/0103）。
//   3. normalizeReward：驗證之前把「照意思只有一種讀法」的寫法換成正確的格式（見函式的說明）。換不了的照舊交給驗證，錯誤原樣回給模型重試。
//   4. rewardSpots、rewardGoods（0fp；dev/adr/0112）：<facilities>（「前往」可以進的店與設施，一行「街區 id 標記：街區名的店名（種類）」）
//      與 <goods>（玩家的話、判定的理由與轉折提到名字的物品，一行「id：名字（標價 N 元）」）。測試 session C10、C11：正文寫進了店、買了咖啡揣進口袋，
//      引擎卻沒有移動、沒有扣錢、背包沒有東西——請求裡沒有店的標記與物品的 id，AI 交不出來。
// 純函式；不改狀態。

import type { GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import { formatAmount } from '../../core/util/money'
import { isRecord, isSafeInt } from '../../core/util/sanitize'
import type { TextFold } from '../../core/util/script'
import { matchByName, textHas } from '../../core/util/script'
import type { MoveSpot } from '../../features/world/names'
import { movePlaces, moveSpots } from '../../features/world/names'
import { localOffer } from '../../features/trade'
import { inMeatRun } from './people'

/** 算回報的兩種形式：一般的鏈（自由行動、可能進場景而沒進的那一步）與成人場景的收尾。 */
export type RewardForm = 'general' | 'scene'

/**
 * 依據（from）的合法來源，照形式分（H14；dev/adr/0087 第二節）。第一個是不必引用的那一個：一般的鏈是 degree（照成功程度給的）、場景收尾是 settle（照這一場的結算給的）。
 * 場景收尾的 player 只在有 <said>（主角這一場說過話）時才合法。
 */
export const REWARD_SOURCES: Readonly<Record<RewardForm, readonly string[]>> = {
  general: ['degree', 'judgment', 'player'],
  scene: ['settle', 'log', 'player'],
}

/** 常見的別名（模型常寫的英文變形與中文）：換成合法的來源。只在換得過去的那一種形式裡用。 */
const SOURCE_ALIASES: Readonly<Record<string, string>> = {
  judge: 'judgment', judgement: 'judgment', reason: 'judgment', twist: 'judgment', 判定: 'judgment', 判定的理由: 'judgment', 轉折: 'judgment',
  roll: 'degree', result: 'degree', success: 'degree', hint: 'degree', reference: 'degree', 成功程度: 'degree', 參考範圍: 'degree',
  player_text: 'player', input: 'player', said: 'player', 玩家: 'player', 玩家的原話: 'player', 主角說的話: 'player',
  settlement: 'settle', 結算: 'settle', summary: 'log', 摘要: 'log', 紀錄: 'log',
}

/** 這一次會寫到的人最多列幾位（<people>）。 */
export const REWARD_PEOPLE_MAX = 8

/**
 * 照抄的比對：拿掉空白與常見的標點之後再比（模型常把引號、句號一起抄進來或漏掉）。空的不算對上。
 * 給了比對鍵（k.textFold；dev/adr/0129）時，原文對不上再比一次比對鍵：AI 的輸出語言是簡體時，請求裡的 <player>、<settle>、<said> 是轉成簡體的，
 * AI 照抄的也是簡體，而引擎拿來比的是原文（繁體）。
 */
const squash = (s: string): string => s.replace(/[\s，。、！？；：「」『』（）()《》〈〉…—\-,.!?;:"'“”‘’]/g, '')
export function quoteFound(quote: unknown, haystack: string, fold?: TextFold): boolean {
  if (typeof quote !== 'string') return false
  const q = squash(quote)
  return q.length > 0 && textHas(squash(haystack), q, fold)
}

export interface RewardOutputOpts {
  /** 場景收尾：主角這一場有說話（<said>），player 才是合法的來源 */
  said?: boolean
}

/** 一種效果在表裡的那一行：「kind（名字）：欄位 說明；…」，沒寫 guide 的只有 kind。 */
function guideLine(g: { kind: string; name?: string; fields?: Record<string, string> }): string {
  const fields = Object.entries(g.fields ?? {}).map(([f, d]) => `${f} ${d}`).join('；')
  return `${g.kind}${g.name ? `（${g.name}）` : ''}${fields ? `：${fields}` : ''}`
}

/**
 * 算回報的輸出格式那一句（引擎接在 system 的最後；dev/adr/0087 第二節）：只回 JSON、形狀、from 的合法來源（照形式）、整數、人用 id、asked、空的寫法、例子，
 * 最後是每一種 AI 可以用的效果的寫法（EffectRegistry.aiGuides，照註冊的順序）。同一局同一種形式每次都一樣。
 */
export function rewardOutput(k: Pick<Kernel, 'effects'>, form: RewardForm, o: RewardOutputOpts = {}): string {
  const sources = form === 'general'
    ? 'source 只能是：degree（照成功程度給的，不寫 quote）、judgment（quote 照抄 <judgment> 裡的一段字）、player（quote 照抄 <player> 裡的一段字）'
    : `source 只能是：settle（照這一場的結算給的，不寫 quote）、log（quote 照抄 <settle> 裡的一段字）${o.said ? '、player（quote 照抄 <said> 裡的一段字）' : ''}`
  const plain = form === 'general' ? 'degree' : 'settle'
  return [
    '用 submit_reward 的格式交出。只回一個 JSON 物件，不要加說明、不要用程式碼區塊：{ "items": [ { "kind": "<種類>", <這個種類的欄位>, "from": { "source": "<來源>", "quote": "<照抄的一段字>" } } ] }',
    `- 每一筆都要寫 from。${sources}。`,
    '- 數量一律寫整數。寫到人的欄位（key、npc、who）用 <people> 裡的 id，不寫名字。親密度由算關係那一步算，這裡不要寫親密度。',
    // 0ec（dev/adr/0103）：一般的鏈的請求帶 <places>（可以去的街區）；場景收尾沒有
    ...(form === 'general' ? [
      '- 前往（move）的 block 用 <places> 裡的 id，不寫名字。',
      // 0fp（dev/adr/0112）：進一間店或設施（同一塊街區裡也算）：block 與 at 照 <facilities> 那一行前面的兩個代號寫
      '- 進一間店或設施時，前往（move）的 block 與 at 照 <facilities> 那一行前面的兩個代號寫（例：那一行是「b1 F2：……」就寫 "block": "b1", "at": "F2"）。',
      // 0fp：物品的 id 只用請求裡有的（<goods>、參考範圍）；付錢、交出東西是負數
      '- 物品（item）的 id 用 <goods> 或參考範圍裡有的，不自己編 id。付出去的錢寫成負的 amount，交出去的東西寫成負的 qty。',
    ] : []),
    '- 參考範圍（<input> 的 hint）的每一筆就是正確的寫法，可以照著寫，再加上 from。',
    '- 玩家明說要的那一筆加 "asked"（照抄玩家的原話）。沒有東西可以給就交 { "items": [] }。',
    `例：{ "items": [ { "kind": "cash", "amount": 20, "from": { "source": "${plain}" } } ] }`,
    '可以用的種類（kind（名字）：欄位 說明）：',
    ...k.effects.aiGuides().map(guideLine),
  ].join('\n')
}

/** <people> 那一段：一行一位「id：名字」；沒有人是「（沒有）」。 */
export const peopleLines = (people: ReadonlyArray<{ id: string; name: string }>): string => (people.length ? people.map((p) => `${p.id}：${p.name}`).join('\n') : '（沒有）')

/**
 * 一般的鏈這一次會寫到的人（<people>）：行動的對象、做的人（不是主角時）、隊上的人（主角以外），再接 extra（例：掛點 relate.cast 的回答）；
 * 去重、只留狀態裡有的角色、最多 REWARD_PEOPLE_MAX 位。預覽的範例輸入可能缺欄位：缺的略過。
 */
export function rewardPeople(state: GameState | undefined, ids: ReadonlyArray<string | undefined>): Array<{ id: string; name: string }> {
  const out: Array<{ id: string; name: string }> = []
  const actors = state?.actors ?? {}
  for (const id of ids) {
    if (typeof id !== 'string' || id === '' || id === state?.pc || out.some((p) => p.id === id)) continue
    const a = actors[id]
    if (!a) continue
    out.push({ id, name: a.name })
    if (out.length >= REWARD_PEOPLE_MAX) break
  }
  return out
}

/**
 * 一般的鏈的 <places>（0ec；dev/adr/0103）：自由行動「前往」可以填的街區（world 的 movePlaces：玩家的話提到的、鄰街、現在這一區的；不含現在站的那一塊）。
 * 預覽的範例輸入缺欄位、或這一局沒有街區的內容時是空的（請求就不帶這一段）。
 */
export function rewardPlaces(k: Pick<Kernel, 'content'>, state: GameState | undefined, text: string | undefined): Array<{ id: string; name: string }> {
  try {
    return state?.location ? movePlaces(k, state, text) : []
  } catch {
    return []
  }
}

/** <places> 那一段：一行一塊「id：名字」（和 <people> 同一種寫法）。 */
export const placeLines = (places: ReadonlyArray<{ id: string; name: string }>): string => places.map((p) => `${p.id}：${p.name}`).join('\n')

/**
 * 一般的鏈的 <facilities>（0fp；dev/adr/0112）：自由行動「前往」可以進的店與設施（world 的 moveSpots：這一區裡玩家的話提到名字的、現在這一塊街區的；不含現在站著的那一間）。
 * 預覽的範例輸入缺欄位、或這一局沒有街區的內容時是空的（請求就不帶這一段）。
 */
export function rewardSpots(k: Pick<Kernel, 'content'>, state: GameState | undefined, text: string | undefined): MoveSpot[] {
  try {
    return state?.location ? moveSpots(k, state, text) : []
  } catch {
    return []
  }
}

/** <facilities> 那一段：一行一間「街區 id 標記：街區名的店名（種類）」（前面兩個代號就是 move 的 block 與 at）。 */
export const spotLines = (spots: readonly MoveSpot[]): string =>
  spots.map((s) => `${s.block} ${s.at}：${s.blockName}的${s.name}${s.typeName ? `（${s.typeName}）` : ''}`).join('\n')

/** <goods> 最多幾筆。 */
export const REWARD_GOODS_MAX = 5

/** <goods> 的一筆：背包放得下的東西的 id、名字、標價（資料有寫才有）。 */
export interface RewardGood {
  id: string
  name: string
  price?: number
  /** 站在一間店裡、這間店今天上架這樣東西時：店名與今天還剩幾個（0 是賣完了；待修 0hn）。街邊價沒有 */
  shop?: { name: string; left: number }
}

/**
 * 這裡買這樣東西的價錢（待修 0hn：使用者 2026-12-11 裁決，價錢由引擎定）：有狀態時照 trade 的 localOffer（站在店裡是店價與剩幾個，否則是這一區的街邊價；人在委託的現實副本裡時不寫副本外那間店的貨架），
 * 查不到（沒有交易功能、預覽的範例狀態）照目錄價。
 */
function offerOf(k: Pick<Kernel, 'content'>, state: GameState | undefined, id: string, catalog: unknown): Pick<RewardGood, 'price' | 'shop'> {
  if (state) {
    try {
      const o = localOffer(k as Kernel, state, id)
      if (o) return { price: o.price, ...(o.shop && !inMeatRun(k as Kernel, state) ? { shop: { name: o.shop.name, left: o.shop.left } } : {}) }
    } catch { /* 這一局沒有交易的內容：照目錄價 */ }
  }
  return isSafeInt(catalog) && catalog >= 0 ? { price: catalog } : {}
}

/**
 * 名字本身是平常說話的字詞的商品（「一起」是情趣用品、「回家」是項圈）：光是話裡出現這兩個字不算提到它，要用引號括起來才算（fix-long 16）。
 * 只列平常說話時常出現的；其餘的名字照舊比對。
 */
const COMMON_WORDS: ReadonlySet<string> = new Set([
  '一起', '今晚', '今晚誰', '倒數', '分享', '初戀', '回家', '回頭', '回饋', '十指', '心跳', '心音', '抬頭', '打樁', '搖搖', '推推', '散步', '新婚', '斷片', '晚安', '暖流', '樂園', '流光', '無聲',
  '牽線', '祕密', '紅線', '署名', '耳邊', '聽話', '誓約', '誠實', '量身', '銀河', '雷鳴', '靜音', '連線', '低溫', '封印', '過載', '寶石', '黑幕', '啪啪', '麻麻', '黏黏', '咬咬', '夜宴', '疾風',
  '所有物', '差一點', '延長賽', '第三者', '兩人份', '給他看', '開播中', '電一下', '真心話', '標準型', '大魔王', '乖孩子', '出門散步', '四面八方', '只給你聽', '大家的聲音', '借你一根', '一夜限定', '遠距戀愛', '絕對領域',
  '一口氣', '可以了', '下一版', '半拍', '早班', '長途', '小手', '小鳥', '月光', '月台', '衣角', '縫線', '落款', '第一聲', '第一則', '第三發', '最後一首', '最後一發', '再開一次',
  '十二樓', '十九歲', '四十次', '預設值', '沒有人坐', '空椅', '營火', '甜口', '破音', '排好了', '誰教你', '不留痕',
])
const QUOTES: ReadonlyArray<readonly [string, string]> = [['「', '」'], ['『', '』'], ['“', '”'], ['"', '"']]
/** 和一個地方或一個人同名（「玻璃岸」「冠冕」是區，也是飾品）：說的多半是那個地方，同樣要加引號。 */
const isElsewhere = (k: Pick<Kernel, 'content'>, name: string): boolean =>
  ['district', 'block', 'npc'].some((kind) => k.content.hasKind(kind) && k.content.list<{ id: string; name?: unknown }>(kind).some((e) => e.name === name))
const goodSaid = (k: Pick<Kernel, 'content'>, text: string, name: string): boolean =>
  text.includes(name) && (QUOTES.some(([a, b]) => text.includes(`${a}${name}${b}`)) || !(COMMON_WORDS.has(name) || isElsewhere(k, name)))

/**
 * 一般的鏈的 <goods>（0fp；dev/adr/0112）：這幾段話（玩家的原話、判定的理由與轉折）提到名字的物品——背包放得下的種類（item 最先）裡，
 * 名字兩個字以上、原樣出現在話裡的那幾筆（平常說話的字詞要加引號，COMMON_WORDS）；名字長的先（「熱咖啡」先於「咖啡」），最多 REWARD_GOODS_MAX 筆。只是字串比對，不猜意圖。
 * 話裡的東西資料裡沒有、或這一局沒有物品的目錄時是空的（請求就不帶這一段）。
 */
export function rewardGoods(k: Pick<Kernel, 'content'>, texts: ReadonlyArray<string | undefined>, state?: GameState): RewardGood[] {
  const text = texts.filter((t): t is string => typeof t === 'string' && t !== '').join('\n')
  if (!text) return []
  try {
    const out: RewardGood[] = []
    for (const kind of k.content.bagKinds()) {
      for (const e of k.content.list<{ id: string; name?: unknown; price?: unknown }>(kind)) {
        if (typeof e.name !== 'string' || [...e.name].length < 2 || !goodSaid(k, text, e.name) || out.some((g) => g.id === e.id)) continue
        out.push({ id: e.id, name: e.name, ...offerOf(k, state, e.id, e.price) })
      }
    }
    return out.sort((a, b) => [...b.name].length - [...a.name].length).slice(0, REWARD_GOODS_MAX)
  } catch {
    return []
  }
}

/**
 * <goods> 那一段：一行一筆「id：名字（標價 N 元）」，沒有標價的只有「id：名字」。
 * 人站在店裡、店裡今天上架它時多寫店名與剩幾個（待修 0hn：貨架剩 4，失敗卻寫成售完）：「（標價 6 元；桃子屋今天還剩 4 個）」，賣完了寫「今天賣完了」。
 */
export const goodsLines = (goods: readonly RewardGood[]): string =>
  goods.map((g) => {
    if (g.price === undefined) return `${g.id}：${g.name}`
    const stock = g.shop ? `；${g.shop.name}${g.shop.left > 0 ? `今天還剩 ${g.shop.left} 個` : '今天賣完了'}` : ''
    return `${g.id}：${g.name}（標價 ${formatAmount(g.price)} 元${stock}）`
  }).join('\n')

/** <prices> 最多幾筆。 */
export const REWARD_STAPLES_MAX = 3

/**
 * 沒有標價的東西的價位參考（0gk；<prices>）：內容裡貿易類別是 food（食物）、有標價的物品，最便宜的 REWARD_STAPLES_MAX 樣（同價照 id 排）。
 * 玩家要買的東西資料裡沒有（熱咖啡）時，算回報沒有任何價錢可以照；給同類東西的標價，金額才不會每次不一樣。只是讀內容，不猜玩家要買什麼。
 */
export function rewardStaples(k: Pick<Kernel, 'content'>, state?: GameState): RewardGood[] {
  try {
    if (!k.content.hasKind('item')) return []
    return k.content.list<{ id: string; name?: unknown; price?: unknown; trade_category?: unknown }>('item')
      .filter((e) => e.trade_category === 'food' && typeof e.name === 'string' && isSafeInt(e.price) && e.price > 0)
      .map((e) => ({ id: e.id, name: e.name as string, price: offerOf(k, state, e.id, e.price).price ?? (e.price as number) }))
      .sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .slice(0, REWARD_STAPLES_MAX)
  } catch {
    return []
  }
}

const DIGITS: Record<string, number> = { 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

/** 萬以下的一段中文數字（十五、兩百、一百零二、一百二＝120）；寫法不合（兩三、百）是 undefined。 */
function sectionOf(t: string): number | undefined {
  let total = 0, last = Infinity, zero = false
  let digit: number | undefined
  for (const c of t) {
    if (c === '零' || c === '〇') { if (digit !== undefined) return undefined; zero = true; continue }
    const unit = UNITS[c]
    if (unit === undefined) {
      if (digit !== undefined || DIGITS[c] === undefined) return undefined
      digit = DIGITS[c]
      continue
    }
    if (digit === undefined && unit === 10) digit = 1
    if (digit === undefined || unit >= last) return undefined
    total += digit * unit
    last = unit
    digit = undefined
    zero = false
  }
  // 「一百二」「兩千五」的尾數是下一位；「一百零二」是個位
  if (digit !== undefined) total += !zero && last !== Infinity && last >= 100 ? digit * (last / 10) : digit
  return total > 0 ? total : undefined
}

/** 數字的寫法（阿拉伯數字、中文數字到萬位）→ 數字；看不懂是 undefined。 */
function numberOf(t: string): number | undefined {
  if (/^\d+$/.test(t)) return Number(t)
  const at = t.search(/[萬万]/)
  if (at < 0) return sectionOf(t)
  const high = sectionOf(t.slice(0, at))
  const rest = t.slice(at + 1)
  const low = rest === '' ? 0 : rest.length === 1 && DIGITS[rest] !== undefined ? DIGITS[rest]! * 1000 : sectionOf(rest)
  return high === undefined || low === undefined ? undefined : high * 10000 + low
}

/**
 * 玩家的話裡要買幾個（待修 0hn）：東西的名字前面緊接著「數字＋量詞」（「一罐汽水」「兩罐熱咖啡」「3 瓶啤酒」）時那個數字；沒寫數量、看不懂是 undefined。
 * 只讀玩家自己寫的數量，不猜意圖；用在付款：大成功多掉出來的那一罐是白撿的，不算進要付的錢。
 */
export function askedQty(text: string | undefined, name: string): number | undefined {
  if (!text || !name) return undefined
  const at = text.indexOf(name)
  if (at <= 0) return undefined
  // 數字和名字之間只能是空的，或量詞（前面可以有大小、後面可以再一個字：「兩罐熱咖啡」）：「一起買」「第一次買」不是數量
  const m = /(\d+|[零〇一二兩两三四五六七八九十百千萬万]+)\s*(?:[大小]?(?:個|个|罐|瓶|杯|份|碗|盒|包|支|根|顆|颗|粒|串|塊(?![錢钱])|块(?![錢钱])|片|張|张|件|把|條|条|隻|只|本|袋|桶|箱|組|组|套|台|臺|部|雙|双|座|束|盤|盘|籠|劑|剂|針|枚|卷|捲|頂|副|輛|辆|架|捆|盞|客|口|瓶裝|罐裝)[^\d零〇一二兩两三四五六七八九十百千萬万\s，。、,.!！?？]?)?\s*$/.exec(text.slice(0, at))
  const n = m ? numberOf(m[1]!) : undefined
  return n !== undefined && n >= 1 ? n : undefined
}

/** 判定寫的字（理由與轉折）與成功程度（reconcileSpend 對件數與總額用）。 */
export interface JudgedText { text: string; degree: string }

const NUM = '\\d[\\d,]*|[零〇一二兩两三四五六七八九十百千萬万]+'
/** 一段字裡寫出來的數字，後面接著 unit 的（「一瓶五塊，共十五塊」的錢是 5、15，件數是 1）。 */
const numbersBefore = (text: string, unit: string): number[] =>
  [...text.matchAll(new RegExp(`(${NUM})\\s*(?:${unit})`, 'g'))].flatMap((m) => numberOf(m[1]!.replace(/,/g, '')) ?? [])
const MONEY_UNIT = '塊|块|元|圓|C\\$'
/** 不收「個」：多半是在講人（「三個人」）。 */
const COUNT_UNIT = '罐|瓶|杯|份|碗|盒|包|支|根|顆|颗|粒|串|片|張|张|件|條|条|本|袋'

/**
 * 付得比拿到的多，字裡對不對得上（reconcileSpend；H12）。對得上的只有：
 *   - 玩家的話寫了要買幾個，照標價加起來正好是這個數字（沒買成的時候不看玩家要幾個）；
 *   - 只有一種東西、付款是標價的整數倍，判定寫了那個件數（玩家自己寫了別的件數時不算：多出來的是白撿的）；
 *   - 只有一種東西，字裡寫了這個總額，也寫了單價或件數。只寫總額不算：同一杯咖啡判定每次寫的價錢都不一樣。
 */
function paidMatches(paid: number, gained: ReadonlyArray<{ id: string; qty: number }>, goods: readonly RewardGood[], playerText: string | undefined, judged: JudgedText | undefined): boolean {
  const said = judged && (judged.degree === 'fail' || judged.degree === 'fumble') ? undefined : playerText
  const priced = goods.filter((g) => g.price !== undefined)
  const got = (id: string): number => gained.reduce((n, e) => (e.id === id ? n + e.qty : n), 0)
  const sum = (list: readonly RewardGood[]): number => list.reduce((n, g) => n + (askedQty(said, g.name) ?? got(g.id)) * g.price!, 0)
  if (said !== undefined && (sum(priced) === paid || sum(priced.filter((g) => got(g.id) > 0)) === paid)) return true
  const only = priced.filter((g) => got(g.id) > 0)
  if (only.length !== 1 || paid % only[0]!.price! !== 0) return false
  const { name, price } = only[0]!
  const n = paid / price!
  const asked = askedQty(playerText, name)
  if ((asked === undefined || asked === n) && askedQty(judged?.text, name) === n) return true
  const text = `${judged?.text ?? ''}\n${said ?? ''}`
  const money = numbersBefore(text, MONEY_UNIT)
  return money.includes(paid) && (money.includes(price!) || numbersBefore(text, COUNT_UNIT).includes(n))
}

/**
 * 同一種物品這一批又拿到又交出去（買三瓶汽水、分掉兩瓶：+3、−2）：合成一筆淨的（v0.1.9 補驗：交出去的那一筆拿原本的背包查，說不夠、整份重問）。
 * 淨的還是正的留在拿到的那一筆上，剛好抵掉就都不留；沒有拿到、只有交出去的照舊（要看背包夠不夠）。
 */
export function netItems(effects: readonly unknown[]): unknown[] {
  const isItem = (e: unknown): e is Record<string, unknown> & { id: string; qty: number } => isRecord(e) && e.kind === 'item' && typeof e.id === 'string' && Number.isSafeInteger(e.qty)
  const out: unknown[] = [...effects]
  for (const id of new Set(effects.filter(isItem).map((e) => e.id))) {
    const mine = out.filter((e): e is Record<string, unknown> & { id: string; qty: number } => isItem(e) && e.id === id)
    const first = mine.find((e) => e.qty > 0)
    if (!first || !mine.some((e) => e.qty < 0)) continue
    const net = mine.reduce((n, e) => n + e.qty, 0)
    const at = out.indexOf(first)
    if (net !== 0) out[at] = { ...first, qty: net }
    const drop = new Set<unknown>(net !== 0 ? mine.filter((e) => e !== first) : mine)
    for (let i = out.length - 1; i >= 0; i--) if (drop.has(out[i])) out.splice(i, 1)
  }
  return out
}

/**
 * 付的錢照標價（0gk；0fp 重驗：同一件東西扣 2、15、3 不一）：AI 交的結果裡，拿到的東西（item 正的 qty）每一件都在 <goods> 裡有標價、而且只有一筆付款
 * （cash 或 cred 的負數）時，付款的金額換成標價 × 件數。其他情況（有東西沒標價、有好幾筆付款、沒有付款、沒有東西）原樣不動：
 * 不替沒付錢的東西加付款（拿到不一定是買的），也不猜多筆付款的分法。回傳新的陣列（不改 items）。
 * 件數（待修 0hn；汽水大成功多掉一罐，判定寫白撿、卻收兩罐的錢）：給了 playerText 時，玩家的話寫了要買幾個（askedQty）的東西，
 * 付錢的件數最多算到那個數字；多拿到的是白撿的，結果寫「付 5、拿到 2 罐」，正文照寫。
 * 付得比拿到的多（v0.1.9 H12；三瓶汽水請小麥和雷喝，背包只多攤販請的那一瓶，15 卻改成 5）：買來當場分掉、吃掉的不會進背包。
 * 付款是標價的整數倍，而且玩家的話或判定裡對得上件數或總額（paidMatches）時，照 AI 交的，不換。
 */
export function reconcileSpend(items: readonly unknown[], goods: readonly RewardGood[], playerText?: string, judged?: JudgedText): unknown[] {
  const price = new Map(goods.filter((g) => g.price !== undefined).map((g) => [g.id, g.price as number]))
  const nameOf = new Map(goods.map((g) => [g.id, g.name]))
  if (price.size === 0) return [...items]
  const gained = items.filter((e): e is Record<string, unknown> => isRecord(e) && e.kind === 'item' && typeof e.qty === 'number' && e.qty > 0)
  if (gained.length === 0 || gained.some((e) => typeof e.id !== 'string' || !price.has(e.id) || !Number.isInteger(e.qty))) return [...items]
  const pays = items.filter((e): e is Record<string, unknown> => isRecord(e) && (e.kind === 'cash' || e.kind === 'cred') && typeof e.amount === 'number' && e.amount < 0)
  if (pays.length !== 1) return [...items]
  const total = gained.reduce((n, e) => {
    const asked = askedQty(playerText, nameOf.get(e.id as string) ?? '')
    const qty = asked !== undefined ? Math.min(e.qty as number, asked) : (e.qty as number)
    return n + price.get(e.id as string)! * qty
  }, 0)
  if (!Number.isSafeInteger(total) || total <= 0 || pays[0]!.amount === -total) return [...items]
  const paid = -(pays[0]!.amount as number)
  if (paid > total && paidMatches(paid, gained as Array<{ id: string; qty: number }>, goods, playerText, judged)) return [...items]
  return items.map((e) => (e === pays[0] ? { ...pays[0], amount: -total } : e))
}

/** 玩家話裡像是在買東西的字（只是字串比對，不猜意圖）。 */
const BUY_WORDS = /買|購|結帳|付錢|付款|刷卡|投幣|掏錢|點一|來一/

/**
 * 買東西失敗就是沒買成，錢不動（待修 0i8，使用者 2026-12-11；由引擎定、不靠 reward AI）：
 * 成功程度是失敗或大失敗、玩家的話像在買東西（BUY_WORDS）、而且這次什麼東西都沒拿到（沒有 item 的正數）時，
 * AI 交的付款（cash、cred 的負數）全部拿掉，並回報拿掉了幾筆（呼叫的人寫一行「沒買成，錢沒有動」）。
 * 拿到了東西（例：買兩罐只拿到一罐）的照舊，付款已由 reconcileSpend 對成標價。回傳新的陣列（不改 items）。
 */
export function dropFailedPayments(items: readonly unknown[], degree: string, playerText: string | undefined): { items: unknown[]; dropped: number } {
  if ((degree !== 'fail' && degree !== 'fumble') || !playerText || !BUY_WORDS.test(playerText)) return { items: [...items], dropped: 0 }
  const got = items.some((e) => isRecord(e) && e.kind === 'item' && typeof e.qty === 'number' && e.qty > 0)
  if (got) return { items: [...items], dropped: 0 }
  const isPay = (e: unknown): boolean => isRecord(e) && (e.kind === 'cash' || e.kind === 'cred') && typeof e.amount === 'number' && e.amount < 0
  const kept = items.filter((e) => !isPay(e))
  return { items: kept, dropped: items.length - kept.length }
}

/**
 * 真的有東西或服務進出的效果：物品、素材、線索、雇到的人、帳單的項目與寬限、治療（生命回復）。
 * 只認這幾種（r53 甲 8）：用排除的清單時，多帶一個沒列到的（感載、餘韻、滿意……）就繞過去了；沒列到的一律還是換錢。
 */
const GOODS = ['item', 'footage', 'clue', 'roster_add', 'bill', 'grace']
const isGoods = (e: Record<string, unknown>): boolean => GOODS.includes(String(e.kind)) || (e.kind === 'hp' && typeof e.amount === 'number' && e.amount > 0)
/** 兩邊差不到兩成算相近（正規洗錢的抽成最多兩成）。 */
const EXCHANGE_NEAR = 0.8

/** 想把現金晶片和帳戶直接互換時結果裡的那一行：地方的名稱照帳單視窗的「補上差額」。 */
export const EXCHANGE_LINE = '錢沒有動：現金晶片和帳戶要互換，得去洗錢（每週帳單的「補上差額」列出地方與現在能不能洗）。'

/**
 * 現金晶片和帳戶直接互換不算數（長局 L7-⑲：對提款機說存錢，繞過洗錢的抽成與上限）：這一份裡現金與帳戶的合計一減一加、金額相同或相近，
 * 而且沒有拿到或交出東西、沒有服務（isGoods）時，錢的那幾筆全部拿掉、回報 blocked（呼叫的人寫一行 EXCHANGE_LINE）。
 * 付現金又另外收到匯款的（金額差很多、或有東西進出）照舊。回傳新的陣列（不改 items）。
 */
export function dropExchange(items: readonly unknown[]): { items: unknown[]; blocked: boolean } {
  const same = { items: [...items], blocked: false }
  const sum = { cash: 0, cred: 0 }
  for (const e of items) {
    if (!isRecord(e)) return same
    if (e.kind === 'cash' || e.kind === 'cred') {
      if (typeof e.amount !== 'number') return same
      sum[e.kind] += e.amount
    } else if (isGoods(e)) return same
  }
  if (!(sum.cash * sum.cred < 0)) return same
  const [a, b] = [Math.abs(sum.cash), Math.abs(sum.cred)]
  if (Math.min(a, b) < Math.max(a, b) * EXCHANGE_NEAR) return same
  return { items: items.filter((e) => !(isRecord(e) && (e.kind === 'cash' || e.kind === 'cred'))), blocked: true }
}

/** 正規化收到的：這一次的依據去哪裡找、可以寫到的人與勢力。 */
export interface RewardNormalizeCtx {
  form: RewardForm
  /** 一般的鏈：判定的理由與轉折 */
  judgment?: string
  /** 一般的鏈：玩家這一回合的原話 */
  player?: string
  /** 場景收尾：這一場的摘要（<settle>，一行一筆） */
  lines?: readonly string[]
  /** 場景收尾：主角這一場說過的話（<said>；沒說話是 undefined） */
  said?: string
  /** <people> 裡的人 */
  people: ReadonlyArray<{ id: string; name: string }>
}

/** 寫到人的欄位（量表的 key、npc、who）。 */
const PERSON_FIELDS = ['key', 'npc', 'who'] as const
/** 一律是整數的欄位（量表與錢的 amount、物品的 qty）。 */
const INT_FIELDS = ['amount', 'qty'] as const

/**
 * 驗證之前的正規化（待修 #23；dev/adr/0087 第三節）。只換「照意思只有一種讀法」的寫法，換不了的原樣留給驗證（錯誤回給模型重試）：
 * - 整份是一個陣列：當成 items。
 * - from 沒寫：補成不必引用的那一個來源（一般的鏈 degree、場景收尾 settle）。這和模型自己寫 { source: degree } 一樣，數量照舊受上限管（H14 的防線是引用要對得上，見 ADR）。
 *   from 寫成字串：當成 source。source 是別名（judge、成功程度……）：換成合法的。
 *   source 不合法：有 quote 而且在某一個來源裡找得到，換成那一個來源；沒有 quote，補成不必引用的那一個；有 quote 而哪裡都找不到，原樣留著（驗證不過，請模型改）。
 *   source 合法、quote 不在它說的來源而在另一個合法的來源裡：換成那一個（judgment 與 player 寫反）。
 * - amount、qty：數字的字串換成數字，小數四捨五入。
 * - key、npc、who（who 可以是陣列）：寫的是 <people> 裡某一位的名字（只有一位叫這個名字）而不是 id，換成 id；
 *   照人分開記的量表（keyed: npc）沒寫 key、而 <people> 只有一位：補成他。
 * 回傳新的物件（不改 raw）；raw 不是物件或陣列時原樣回傳。
 */
export function normalizeReward(k: Pick<Kernel, 'meters' | 'textFold'>, raw: unknown, ctx: RewardNormalizeCtx): unknown {
  const root = Array.isArray(raw) ? { items: raw } : raw
  if (!isRecord(root) || !Array.isArray(root.items)) return raw
  const legal = REWARD_SOURCES[ctx.form].filter((s) => !(ctx.form === 'scene' && s === 'player' && !ctx.said))
  const plain = legal[0]!
  const where: Record<string, string> = ctx.form === 'general'
    ? { judgment: ctx.judgment ?? '', player: ctx.player ?? '' }
    : { log: (ctx.lines ?? []).join('\n'), ...(ctx.said ? { player: ctx.said } : {}) }
  // 名字換成 id：寫法一樣的優先，再來繁簡不分（k.textFold）；只有一位對得上才換
  const byName = (v: unknown): unknown => {
    if (typeof v !== 'string' || ctx.people.some((p) => p.id === v)) return v
    const hit = matchByName(ctx.people, v.trim(), (p) => p.name, k.textFold)
    return hit.length === 1 ? hit[0]!.id : v
  }
  const items = root.items.map((it) => {
    if (!isRecord(it)) return it
    const out: Record<string, unknown> = { ...it }
    // 依據
    const given: unknown = typeof out.from === 'string' ? { source: out.from } : out.from
    const f: Record<string, unknown> = isRecord(given) ? { ...given } : { source: plain }
    if (f.source === undefined && (typeof f.quote !== 'string' || f.quote.trim() === '')) f.source = plain
    const src = typeof f.source === 'string' ? f.source.trim() : ''
    const alias = SOURCE_ALIASES[src.toLowerCase()] ?? SOURCE_ALIASES[src]
    const named = legal.includes(src.toLowerCase()) ? src.toLowerCase() : alias && legal.includes(alias) ? alias : src
    f.source = named
    // 引用的來源：照抄的那段字實際在哪一個來源裡（不看空白與標點）
    const quoted = typeof f.quote === 'string' && f.quote.trim() !== ''
    const holds = (s: string): boolean => where[s] !== undefined && quoteFound(f.quote, where[s]!, k.textFold)
    const found = quoted ? legal.find((s) => s !== plain && holds(s)) : undefined
    if (!legal.includes(named)) {
      if (found) f.source = found
      else if (!quoted) f.source = plain
    } else if (named !== plain && found && !holds(named)) f.source = found
    out.from = f
    // 整數
    for (const field of INT_FIELDS) {
      const v = out[field]
      const n = typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v
      out[field] = typeof n === 'number' && Number.isFinite(n) && !Number.isInteger(n) ? Math.round(n) : n
      if (v === undefined) delete out[field]
    }
    // 人：名字換成 id；照人分開記的量表沒寫 key、而在場只有一位時補他
    for (const field of PERSON_FIELDS) {
      if (out[field] === undefined) continue
      out[field] = Array.isArray(out[field]) ? (out[field] as unknown[]).map(byName) : byName(out[field])
    }
    if (out.key === undefined && typeof out.kind === 'string' && k.meters.get(out.kind)?.keyed === 'npc' && ctx.people.length === 1) out.key = ctx.people[0]!.id
    return out
  })
  return { ...root, items }
}
