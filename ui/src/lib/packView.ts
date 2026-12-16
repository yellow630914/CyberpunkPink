import type { LoadReport, PackReportRow, SaveCompare } from '@engine/src'

/**
 * 載入報告與世界包清單的整理（UI 15.3）。只把引擎給的欄位換成畫面的字與排序；哪一筆被剔除、為什麼、存檔對不對得上，全是引擎的（loadReport）。
 * 原因句（`problems[]`）原樣顯示，不改寫。
 */
export const STATUS_TEXT: Record<PackReportRow['status'], string> = { ok: '正常', partial: '部分套用', rejected: '整包沒套用' }

/** 這份報告裡被剔除的動作總數（每一包的 excluded 加起來；整包沒套用的不算在裡面） */
export const excludedTotal = (r: LoadReport): number => r.packs.reduce((n, p) => n + p.excluded.length, 0)

/** 玩家的包的列（報告裡內建的在前，這裡拿掉） */
export const playerRows = (r: LoadReport): PackReportRow[] => r.packs.filter(p => p.role === 'player')

/** 開局或換包之後有沒有事要讓玩家看：有被剔除的、整包沒套用的、內容的警告 */
export const needsLook = (r: LoadReport): boolean => r.packs.some(p => p.status !== 'ok') || r.warnings.length > 0

/** 世界包 id → 玩家看得懂的名字：載入報告裡的包名（現在套著的）優先，再用存在瀏覽器裡的名單補；都沒有就不在表裡（呼叫端退回 id） */
export function packNames(report: LoadReport | undefined, stored: ReadonlyArray<{ id: string; name: string }> = []): Record<string, string> {
  const out: Record<string, string> = {}
  for (const x of stored) if (x.name.trim()) out[x.id] = x.name
  for (const p of report?.packs ?? []) if (p.name.trim()) out[p.id] = p.name
  return out
}

/** 讀檔之後「存檔用過的包和現在對不上」的提醒句（UI 15.3 開局之後的第二條）；nameOf 查得到名字就用名字，查不到用 id。白話寫結果：找不到的包這次照原版內容讀（0jg） */
export function saveNotes(save: SaveCompare | undefined, nameOf: (id: string) => string = id => id): string[] {
  if (!save) return []
  return [
    ...save.missing.map(m => `這份存檔用過的世界包「${nameOf(m.id)}」現在找不到，這次照原版內容讀進來；已寫在紀錄裡的字不會改。`),
    ...save.changed.map(c => `這份存檔用過的世界包「${nameOf(c.id)}」版本不一樣了（存檔記的是 v${c.from}，現在是 v${c.to}），這次用現在的版本讀進來；已寫在紀錄裡的字不會改。`),
  ]
}

/** 一筆被剔除的動作的標題 */
/** 這份報告裡只丟了某一欄的筆數（描述欄位的格式或硬上限；那一筆照套上） */
export const droppedTotal = (r: LoadReport): number => r.packs.reduce((n, p) => n + (p.dropped?.length ?? 0), 0)

export const excludedTitle = (e: { kind: string; id: string; op: string }): string => `${e.kind}/${e.id}（${e.op}）`

/** 清單順序：往上或往下挪一格（到頭就原樣）；回傳新陣列 */
export function moveId(ids: readonly string[], id: string, d: -1 | 1): string[] {
  const i = ids.indexOf(id)
  const j = i + d
  if (i < 0 || j < 0 || j >= ids.length) return [...ids]
  const out = [...ids]
  ;[out[i], out[j]] = [out[j]!, out[i]!]
  return out
}

// ───────── 原因句的白話整理（0hx）─────────
// 引擎寫的原因句有兩種「資料路徑」的樣子，玩家看不懂：
//   ① 事件的角色檢查（features/director/roleCheck.ts）已經自己寫成白話，技術路徑收在句尾的「【技術細節：…】」；
//   ② 其他格式檢查的句子開頭是「種類/id：stages[0].options[1]：……」這種路徑。
// 這裡只把「路徑」換成白話的路徑說明、原路徑收進細節；原因句的其他字原樣保留，不改寫、不新增任何檢查（最高準則）。

/** 一句原因拆成：給人看的白話、可展開的技術細節（沒有細節是 undefined） */
export interface ReasonParts { text: string; detail?: string }

/** 引擎寫的技術細節記號（roleCheck.ts 的 REASON_DETAIL_OPEN／CLOSE；兩邊要一起改） */
const DETAIL = /^([\s\S]*?)\s*【技術細節：([\s\S]*)】\s*$/
/** 句首「種類/id：」（引擎的原因句都以它開頭，指出是哪一筆） */
const ENTRY_HEAD = /^[a-z0-9][a-z0-9_]*\/[a-z0-9][a-z0-9_:-]*：/
/** 句首（種類/id：之後）的資料路徑：從 stages[…]、options[…] 或 versions.X 起，到空白或「：」為止 */
const LEAD_PATH = /^((?:stages|options)\[\d+\][\w.[\]]*|versions\.[\w.[\]]+)/

const OUTCOME_NAME: Record<string, string> = { critical: '大成功', success: '成功', fail: '失敗', fumble: '大失敗', any: '不論成敗' }
const FIELD_NAME: Record<string, string> = {
  need: '出現條件（need）', text: '文字（text）', show_locked: '鎖住時的說明（show_locked）', check: '檢定（check）', adult_scene: '場景設定（adult_scene）',
  requires: '出現條件（requires）', cast: '登場角色（cast）', flags: 'flags', ends: 'ends', id: 'id', feed: '動態牆貼文（feed）', later: '延遲結果（later）', kind: '種類（kind）',
  event: '事件（event）', outcomes: '結果（outcomes）',
}

/** 資料路徑換成白話麵包屑：`stages[0].options[1].outcomes.success[0].who` → `第 1 段 › 第 2 個選項 › 成功時的第 1 筆效果 › who 欄`。看不懂的欄位原樣放。 */
export function plainPath(path: string): string {
  const toks = [...path.matchAll(/([A-Za-z_][A-Za-z0-9_]*)(?:\[(\d+)\])?/g)].map(m => ({ name: m[1]!, idx: m[2] === undefined ? undefined : Number(m[2]) }))
  const out: string[] = []
  for (let i = 0; i < toks.length; i++) {
    const { name, idx } = toks[i]!
    const next = toks[i + 1]
    if (name === 'versions' && next && idx === undefined) { out.push(`${next.name} 版`); i++; continue }
    if (name === 'stages' && idx !== undefined) out.push(`第 ${idx + 1} 段`)
    else if (name === 'options' && idx !== undefined) out.push(`第 ${idx + 1} 個選項`)
    else if (name === 'outcomes' && next && OUTCOME_NAME[next.name]) {
      out.push(`${OUTCOME_NAME[next.name]}時的${next.idx === undefined ? '效果' : `第 ${next.idx + 1} 筆效果`}`)
      i++
    } else out.push(`${FIELD_NAME[name] ?? `${name} 欄`}${idx === undefined ? '' : `第 ${idx + 1} 筆`}`)
  }
  return out.join(' › ')
}

/**
 * 一句原因拆成白話與細節。
 * 有引擎的「【技術細節：…】」：細節取出來。這種句子自己已經寫了名字；`keepHead` 為 false 時拿掉句首的「種類/id：」（被剔除那一列的標題已經有了）。
 * 沒有的：句首（「種類/id：」之後）若是資料路徑，換成白話的路徑說明、原路徑放進細節；其餘的字與句首原樣。
 */
export function splitReason(msg: string, keepHead = false): ReasonParts {
  const d = DETAIL.exec(msg)
  if (d) return { text: keepHead ? d[1]! : d[1]!.replace(ENTRY_HEAD, ''), detail: d[2]! }
  const head = ENTRY_HEAD.exec(msg)?.[0] ?? ''
  const rest = msg.slice(head.length)
  const p = LEAD_PATH.exec(rest)
  if (!p) return { text: msg }
  const after = rest.slice(p[0].length).replace(/^[：\s]+/, '')
  return { text: `${head}${plainPath(p[0])}：${after}`, detail: p[0] }
}

/** 世界包裡某一筆的名字（有 name 欄的字串）；查不到是 undefined。只讀玩家自己包裡的資料，不處理內容。 */
export function entryName(packs: readonly { id: string; content: Record<string, readonly unknown[]> }[] | undefined, packId: string | undefined, kind: string, id: string): string | undefined {
  const pack = packs?.find(p => p.id === packId)
  const e = pack?.content[kind]?.find((x): x is { id: string; name?: unknown } => typeof x === 'object' && x !== null && (x as { id?: unknown }).id === id)
  return typeof e?.name === 'string' && e.name.trim() ? e.name.trim() : undefined
}
