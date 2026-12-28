import type { Report } from '@engine/src'
import type { DefeatChoice, DefeatViewInfo } from '@engine/src/features/defeat'
import { fmt } from './price'

/**
 * 戰鬥之後的畫面要的整理（純函式，只整理引擎給的東西，不算機率、金額、DC，不判斷能不能做）：
 * 戰敗：抬頭的字、開頭的敘事、三選一與多出來的選項怎麼分組、後果兩格；打贏：戰鬥結束那一份報告的戰利品。
 * 「接受之後會怎樣」（委託失敗或繼續、最多被拿多少）全是 defeatView 的欄位，這裡只換成白話。
 */

/** 事件是怎麼選到的（引擎的 tier）：抬頭的標籤 */
export const TIER_NAME: Record<string, string> = { angel: '天使急救', origin: '這一場指定的', enemy: '敵人自己的', faction: '勢力的預設', generic: '通用' }
/** 抬頭標籤的說明（0hw，0fy K18）：玩家不知道「勢力的預設」「這一場指定的」是什麼；滑鼠停上去與讀螢幕的人都看得到 */
export const TIER_HINT: Record<string, string> = {
  angel: '天使急救隊趕到，把你救走的那一版。',
  origin: '這件事（委託或任務）自己指定了要演的戰敗事件。',
  enemy: '打敗你的那個敵人自己寫好的戰敗事件。',
  faction: '打敗你的勢力平常對輸家做的事（沒有更具體的指定時用這一版）。',
  generic: '沒有任何指定時，通用的一版。',
}
/** 後果裡的名詞說明：一行一個名詞，只寫出現在這次後果行裡的（傾向、狀態）。純函式：只讀引擎給的後果行 */
export function glossaryFor(lines: readonly string[], conditionText?: (name: string) => string | undefined): Array<{ term: string; text: string }> {
  const out: Array<{ term: string; text: string }> = []
  if (lines.some((l) => l.includes('傾向：'))) out.push({ term: '傾向', text: '你這個角色喜歡什麼的紀錄（一個一個標籤）；只影響之後的故事往哪邊寫，不影響戰鬥的數字。' })
  if (lines.some((l) => l.includes('狀態：'))) out.push({ term: '狀態', text: '掛在身上的效果，括號裡是會持續多久；時間到就消失。' })
  // 後果行「狀態：蜜（2 小時）」的每一個狀態各說一句它的效果（0i7；效果原文是引擎狀態表的 text，這裡只認名字、不判斷）
  if (conditionText) {
    const seen = new Set<string>()
    for (const l of lines) {
      for (const m of l.matchAll(/狀態：([^（(；。\n]+)/g)) {
        const name = m[1]!.trim()
        if (name === '' || seen.has(name)) continue
        seen.add(name)
        const text = conditionText(name)
        if (text) out.push({ term: name, text })
      }
    }
  }
  return out
}
export const DEFEAT_NAME: Record<string, string> = { lose: '戰敗', surrender: '投降' }

/** 開頭的敘事：最後一份 defeat.pending 報告的正文（AI 寫的 narration.text，原樣）；沒有就是摘要（引擎放的是選到那一版的開頭）；都沒有是空字串 */
export function defeatStory(reports: readonly Report[]): string {
  const r = openingReport(reports)
  return r ? (r.narration?.text ? r.narration.text : r.outcome.summary) : ''
}
/** 寫開頭的那一份：defeat.pending；還有別的路可以選時引擎把開頭留到選了要看的 defeat.view（result 是 defeat 的那一種） */
function openingReport(reports: readonly Report[]): Report | null {
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!
    if (!r.retracted && (r.action === 'defeat.pending' || (r.action === 'defeat.view' && r.outcome.result === 'defeat'))) return r
  }
  return null
}

/** 同一份報告的 id（M7-live-text-ui-2：戰敗的開頭敘事寫作中時在面板裡串流）；沒有是 null */
export function defeatStoryId(reports: readonly Report[]): string | null {
  return openingReport(reports)?.id ?? null
}

/** 三選一與多出來的選項分成三組：先問（看或不看）、別的辦法（被贖回……）、最後的三個（接受、重來、回到階段）。順序照引擎給的 */
export interface DefeatChoices { ask: DefeatChoice[]; extra: DefeatChoice[]; final: DefeatChoice[] }
const ASK = new Set(['watch', 'skip'])
const FINAL = new Set(['accept', 'retry', 'stage'])
export function choiceGroups(v: DefeatViewInfo): DefeatChoices {
  return {
    ask: v.choices.filter((c) => ASK.has(c.id)),
    extra: v.choices.filter((c) => !ASK.has(c.id) && !FINAL.has(c.id)),
    final: v.choices.filter((c) => FINAL.has(c.id) && c.same_as === undefined),
  }
}
/** 現在要不要顯示「先問」那一組：引擎說還在 ask 這一步 */
export const asking = (v: DefeatViewInfo): boolean => v.step === 'ask'

export interface Row { k: string; v: string; tone?: 'bad' | 'ok' }
export interface Cell { title: string; rows: Row[]; lines: string[]; /** 那幾行預告上面的小標（有 lines 才有） */ linesTitle?: string; /** 事件演到一半或演完時，代替「接受的話會發生」那幾行預告的一句說明（0ik ⑤） */ note?: string }

/**
 * 後果兩格。第一格是這一次接受的話會怎樣（引擎的 accept：委託失敗或繼續、錢最多被拿多少、裝備、同行的人、不演版的每一行結果）；
 * repLoss 是這件委託失敗會扣的街頭信譽（負數；任務線的委託不扣，給 0）。第二格是回退（重來、回到階段、委託失敗）時留下的。inCommission 是引擎的 commissionView 有沒有（人在不在副本裡）；
 * quest 是開這一場的任務線的名字（不在副本裡、任務點開的戰鬥）。兩個都不是就沒有這一列。
 */
export function consequences(v: DefeatViewInfo, inCommission: { name: string } | null, repLoss = 0, quest: string | null = null): { now: Cell; kept: Cell } {
  const a = v.accept
  const rows: Row[] = []
  if (inCommission) rows.push(a.fails_commission ? { k: '委託', v: `「${inCommission.name}」算失敗`, tone: 'bad' } : { k: '委託', v: `「${inCommission.name}」繼續`, tone: 'ok' })
  else if (quest !== null) rows.push({ k: '任務', v: `「${quest}」這一步沒做成`, tone: 'bad' })
  // 委託失敗扣的街頭信譽：回到進副本之前之後才扣，不會被收回（v0.1.7 E-12b）
  if (inCommission && a.fails_commission && repLoss < 0) rows.push({ k: '街頭信譽', v: `−${Math.abs(repLoss)}`, tone: 'bad' })
  rows.push({ k: '現金', v: a.money_max > 0 ? `最多被拿 ${fmt(a.money_max)}` : '不會被拿' })
  rows.push({ k: '裝備與義體', v: a.gear_taken ? '可能被拿走' : '不會被拿走' })
  if (a.companions.length) rows.push({ k: '同行', v: `${a.companions.join('、')}一起被處置` })
  const kept: Cell = {
    title: '回退時留下的',
    rows: [
      { k: '紀錄', v: '留著，被收回的標成「已收回」' },
      ...(inCommission && a.fails_commission ? [{ k: '委託失敗', v: '回到進副本之前' } as Row, { k: '性經歷', v: '留著' } as Row] : []),
    ],
    lines: [],
  }
  // 預告的幾行是事件開演之前寫的（例如「第 1 段要擲一次檢定」）：事件演起來之後就不是真的了（0ik ⑤，batch8：讓她們走已經做完，右欄還寫第 1 段要擲檢定）。
  // 演的時候與演完之後不再列它，改說一句現在是怎麼回事；現金與裝備那幾列是引擎照現在的狀態算的，照常列
  const fails = inCommission !== null && a.fails_commission
  const phase = v.skipped ? null : v.step === 'playing' ? (fails ? PLAYING_FAIL_NOTE : PLAYING_NOTE) : v.step === 'played' ? (fails ? PLAYED_FAIL_NOTE : PLAYED_NOTE) : null
  return { now: { title: '這一次的後果', rows, lines: phase ? [] : foldLines(a.lines), ...(phase ? { note: phase } : a.lines.length > 0 ? { linesTitle: v.skipped ? SKIPPED_LINES : ASK_LINES } : {}) }, kept }
}
/** 預告那幾行的小標：不演的這一次就是接受的結果；還能看事件的時候，它只是「不看事件」的結果（引擎照每一段的第一個選項預演），看了就照選的走（長局 L10：預告 6 小時、選別的是 72 小時） */
export const SKIPPED_LINES = '接受的話會發生'
export const ASK_LINES = '不看事件的話會發生（看事件的話，照你在事件裡選的走）'

/** 一樣的行併成一行「…（×N）」，排在第一次出現的地方（每一段的效果各自一行，兩段都加同一種就重複；長局 L10） */
export function foldLines(lines: readonly string[]): string[] {
  const count = new Map<string, number>()
  for (const l of lines) count.set(l, (count.get(l) ?? 0) + 1)
  return [...count].map(([l, n]) => (n > 1 ? `${l}（×${n}）` : l))
}
/** 事件演到一半、演完的時候，後果格那一句 */
export const PLAYING_NOTE = '戰敗事件正在演：每一步的結果照你的選擇，演完才算數；一開始預告的幾行已經不準了。'
/** 委託會失敗時（引擎 accept.fails_commission）：接受之後委託失敗、回到進副本之前，只留紀錄、性經歷（COMBAT_SYSTEM 8.4、DEFEAT_EVENTS「在委託副本裡」；0kx-C） */
export const PLAYING_FAIL_NOTE = '戰敗事件正在演：演完才算數。接受之後委託失敗、回到進副本之前：錢、時間、地點、旗標、敵對值都收回，只留紀錄、性經歷。'
export const PLAYED_FAIL_NOTE = '戰敗事件演完了：接受之後委託失敗、回到進副本之前：錢、時間、地點、旗標、敵對值都收回，只留紀錄、性經歷。'
export const PLAYED_NOTE = '戰敗事件演完了：接受之後，照剛才演的結果結算（上面的數字是現在的）。'

/**
 * 戰敗面板最上面的一句「委託還在」（工單 0gt）：人在副本裡、而且引擎說這一次接受不會讓委託失敗時才有；其他情況是 null（算失敗時照舊，只看後果格）。
 * 只讀引擎 defeatView 的 accept.fails_commission，不自己判斷。
 */
export const COMMISSION_KEPT_NOTE = '這一趟沒有失敗，委託還在，可以重來或先去準備。'
export function commissionKept(v: DefeatViewInfo, inCommission: { name: string } | null): string | null {
  return inCommission && !v.accept.fails_commission ? COMMISSION_KEPT_NOTE : null
}

// ---- 打贏：戰利品 ----

export interface Spoils {
  /** 戰鬥結束那一份報告的 id 與結果 */
  report: string
  outcome: string
  /** 報告裡的結果，一行一筆（拿到什麼、現金、俘虜……）：原樣 */
  lines: string[]
  /** 拿到的東西（報告的 item 變更，數量為正的）與現金（cash 變更為正的合計） */
  items: Array<{ id: string; qty: number }>
  cash: number
}

/** 最近一份戰鬥結束的報告（battle.end）；沒有是 null */
export function spoilsOf(reports: readonly Report[]): Spoils | null {
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!
    if (r.action !== 'battle.end' || r.retracted) continue
    const items: Spoils['items'] = []
    let cash = 0
    for (const c of r.changes as Array<{ op: string; id?: unknown; qty?: unknown; delta?: unknown }>) {
      if (c.op === 'item' && typeof c.id === 'string' && typeof c.qty === 'number' && c.qty > 0) {
        // 同一種東西掉兩件（各自一筆變更）併成一格，畫面用 id 當 key
        const same = items.find((x) => x.id === c.id)
        if (same) same.qty += c.qty
        else items.push({ id: c.id, qty: c.qty })
      }
      else if (c.op === 'cash' && typeof c.delta === 'number' && c.delta > 0) cash += c.delta
    }
    return { report: r.id, outcome: r.outcome.result, lines: [...(r.narration?.results ?? [])], items, cash }
  }
  return null
}

/** 東西的名字：照傳進來的查法（內容的 item、part、blueprint 都試），查不到用 id */
export function itemName(look: (kind: string, id: string) => string | undefined, id: string): string {
  for (const kind of ['item', 'part', 'blueprint']) {
    const n = look(kind, id)
    if (n) return n
  }
  return id
}
