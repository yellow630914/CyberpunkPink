import { TOPIC_PREFIX } from '@engine/src/features/quest'
/**
 * 和人有關的畫面（附近的人、說話與互動、關係、名冊、人情；M2-ui-people）：把引擎給的整理成畫面要的列。純函式，只整理與排序。
 * DC 與每一條來源、成功率、能不能做的原因、親密度的階段、名冊容量、出場費、招募的 DC，一律是引擎的（stores/engine.ts 的 people）；
 * 這裡沒有任何門檻與公式：看得到的數字都是引擎回的，這裡只換成顯示用的字（百分比、名字、日期）。
 */
import type { InjectionKey } from 'vue'
import { statName } from '@engine/src'
import { clipChars } from './displayName'
import type { GameTime } from '@engine/src'
import { endSentence, formatTime } from '@engine/src'
import type { Favor, FavorsState } from '@engine/src/features/favors'
import { SIZE_NAME } from '@engine/src/features/favors'
import type { InteractionView, MessageView, Memory, NearbyPerson, NewsItem, Npc, Relation } from '@engine/src/features/npcs'
import { NEUTRAL_PRONOUN, PRONOUN_OF_GENDER } from '@engine/src/features/director'
import { BRIDGE_PARAMS,CATEGORY_NAME, KIND_NAME, READ_CATEGORIES, STAGES, knowFactText, parseFact } from '@engine/src/features/npcs'
import type { ReadCategory } from '@engine/src/features/npcs'
import type { Candidate, RosterRow } from '@engine/src/features/roster'

/** 內容的名字（stores/engine.ts 的 people.look）：傾向標籤、勢力、路數、物品、地點 */
export interface PeopleLook {
  tag: (id: string) => string
  faction: (id: string) => string
  path: (id: string) => string
  item: (id: string) => string
  place: (loc: { district?: string; block?: string; facility?: string }) => string
}

export { CATEGORY_NAME, READ_CATEGORIES }
export type { ReadCategory }

/** 還沒有開放的（先灰掉並寫這一句）：關係線、送禮以外的邀約、採訪（請教已經接 npc_consult；傳訊在關係頁，接 npcs.msg） */
export const UNOPENED = '還沒有開放。'
export const UNOPENED_ACTIONS: readonly string[] = ['關係線', '邀約', '採訪']

// ---- 一個人的抬頭 ----

export const kindName = (n: Pick<Npc, 'kind'>): string => KIND_NAME[n.kind]
/** 身分一句：職業，沒有就是身分類 */
export const identityOf = (n: Pick<Npc, 'occupation' | 'kind'>): string => n.occupation ?? kindName(n)
/** 勢力的標籤（沒有勢力是空的） */
export const factionOf = (n: Pick<Npc, 'faction'>, look: PeopleLook): string => (n.faction ? look.faction(n.faction) : '')

/** 路數與階數：「掮客 3」；主職在前 */
export function pathLabels(paths: Array<{ path: string; slot: string; tier: number }>, look: PeopleLook): string[] {
  const order = ['main', 'sub', 'third']
  return [...paths].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot)).map((p) => `${look.path(p.path)} ${p.tier}`)
}

// ---- 親密度 ----

/** 親密度條（以 0 為中線）：正的往右、負的往左；寬度是這一側的百分比（−100～100 對應兩側各一半） */
export function affinityBar(value: number): { side: 'pos' | 'neg'; pct: number } {
  return { side: value >= 0 ? 'pos' : 'neg', pct: Math.min(50, Math.abs(value) / 2) }
}
/** 階段的說明（提示框用）：階段名與下限，照引擎的表 */
/** 對這個人的第三人稱：照性別（引擎固定的對照表 PRONOUN_OF_GENDER）；沒有性別是中性的「對方」，不寫死「他」 */
export const heOf = (npc: { gender?: string } | null | undefined): string => (npc?.gender !== undefined ? PRONOUN_OF_GENDER[npc.gender] : undefined) ?? NEUTRAL_PRONOUN
/** 親密度階段的全名（欄位上只有一個字，「生」不知道是什麼；0hp） */
const STAGE_FULL: Record<string, string> = { foe: '仇人', wary: '嫌惡', stranger: '陌生', familiar: '熟識', close: '交心', dear: '親近', bond: '羈絆' }
export const stageFull = (s: { id: string; name: string }): string => STAGE_FULL[s.id] ?? s.name
export const stageList = (): Array<{ id: string; name: string; min: number }> => STAGES.map((s) => ({ id: s.id, name: s.name, min: s.min }))
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

// ---- 已知的事（沒揭開的寫問號）----

export interface KnownRow { key: string; label: string; value: string; unknown: boolean }
const UNKNOWN = '？？？'

/** 這一份契約有沒有你一份（你是持約人，或你簽給了對方）：有的才開得了契約面板 */
export const contractWithYou = (npcId: string, held: Array<{ id: string }>, holder: { npc?: string } | null | undefined): boolean => held.some((h) => h.id === npcId) || holder?.npc === npcId

/** 已知的事：傾向、橋參數、契約、秘密各一格，讀到了寫內容，沒讀到寫問號；讀過的近況另列。contractPanel：這個人的契約開得了面板（contractWithYou） */
export function knownRows(npc: Npc, facts: string[], look: PeopleLook, contractPanel = false): KnownRow[] {
  const parsed = facts.map((f) => ({ f, p: parseFact(f) })).filter((x) => x.p !== null)
  const of = (kind: string) => parsed.filter((x) => x.p!.kind === kind)
  const rows: KnownRow[] = []
  const tend = of('tendency')
  if (tend.length === 0) rows.push({ key: 'tendency', label: '傾向', value: UNKNOWN, unknown: true })
  else {
    const tags = tend.map((x) => x.p!.arg!).filter((a) => a !== 'none')
    rows.push({ key: 'tendency', label: '傾向', value: tags.length ? tags.map(look.tag).join('、') : '沒有特別的傾向', unknown: false })
  }
  const bridge = of('bridge')
  if (bridge.length === 0) rows.push({ key: 'bridge', label: '橋參數', value: UNKNOWN, unknown: true })
  else {
    const b = npc.bridge
    rows.push({ key: 'bridge', label: '橋參數', value: b ? BRIDGE_PARAMS.map((p) => `${statName(`bridge_${p}`)} ${b[p]}`).join('・') : '沒有橋', unknown: false })
  }
  rows.push(of('contract').length ? { key: 'contract', label: '契約', value: contractPanel ? '讀到了（詳情在契約面板）' : '讀到了', unknown: false } : { key: 'contract', label: '契約', value: UNKNOWN, unknown: true })
  const secrets = of('secret')
  rows.push(secrets.length ? { key: 'secret', label: '秘密', value: secrets.map((x) => x.p!.arg!).join('、'), unknown: false } : { key: 'secret', label: '秘密', value: UNKNOWN, unknown: true })
  const recent = of('recent')
  if (recent.length) {
    // 這一條的句子是引擎的 knowFactText（畫面只補地名的查詢）
    const where = (arg: string): string => {
      const asBlock = look.place({ block: arg })
      return asBlock !== arg ? asBlock : look.place({ district: arg })
    }
    rows.push({ key: 'recent', label: '近況', value: recent.map((x) => knowFactText(x.f, look.tag, where)).join('；'), unknown: false })
  }
  return rows
}

// ---- 互動選單 ----

export interface InteractRow {
  kind: string
  name: string
  ok: boolean
  reason: string | null
  /** DC 與每一條來源（引擎的 mods）；對象查不到時是空的 */
  dcText: string
  dcTitle: string
  chanceText: string
  needs: 'item' | 'category' | null
  /** 做得了、但有一件事要先知道（引擎的 note：今天聊過了不會再加親密度）；沒有是 null */
  note: string | null
  /** 不是行動、交給別的畫面的一項（請教：引擎的 handoff）；沒有是 null */
  handoff: string | null
  /** 請教的 handoff 帶 also: ['abilities.tutorOptions']：同時列向 NPC 學工藝的課 */
  alsoTutor: boolean
  /** 話題（kind npc_topic）：任務線的「談那件事」，值是線的 id（話題 id 是 quest:<線>）；其餘的互動是 null */
  topic: string | null
}
const pct = (c: number | null): string => (c === null ? '' : `${Math.round(c * 100)}%`)

export function interactRows(list: InteractionView[]): InteractRow[] {
  return list.map((v) => ({
    kind: v.kind, name: v.name, ok: v.ok, reason: v.reason, needs: v.needs, note: v.note ?? null, handoff: v.handoff ? v.handoff.to : null, alsoTutor: !!v.handoff?.also?.includes('abilities.tutorOptions'),
    topic: v.topic && v.topic.id.startsWith(TOPIC_PREFIX) ? v.topic.id.slice(TOPIC_PREFIX.length) : null,
    dcText: v.dc === null ? '' : `DC ${v.dc}`,
    dcTitle: v.mods.map((m) => `${m.label} ${signed(m.value)}`).join('；'),
    chanceText: pct(v.chance),
  }))
}

// ---- 共同記憶與近況 ----

export interface MemoryRow { id: string; when: string; place: string; weight: 1 | 2 | 3; weightName: string; text: string; pinned: boolean; merged: number | null }
const WEIGHT_NAME: Record<number, string> = { 1: '日常', 2: '重要', 3: '難忘' }
/** 合併出來的記憶還在等 AI 寫摘要（M7-log-ui-2、ET）：有 merged 而且字還是程式寫的「合併 N 筆：」開頭；AI 寫回或玩家改寫之後字就換了 */
export const waitingSummary = (m: Pick<MemoryRow, 'merged' | 'text'>): boolean => m.merged !== null && /^合併 \d+ 筆：/.test(m.text)
/** 人物的描述段（外觀、穿著、性格）：固定 NPC 讀引擎的 desc，生成的人讀 look（外貌句子與這一週的穿著）；沒有的段不給（UI-NPC-LOOK-1）。只編排文字，不判規則 */
export interface DescRow { key: 'appearance' | 'outfit' | 'personality'; label: string; text: string }
export function descRows(v: { desc: { appearance: string; outfit: string; personality: string } | null; look?: { body: string; outfit: string } } | null | undefined): DescRow[] {
  if (!v) return []
  const src = v.desc ?? (v.look ? { appearance: v.look.body, outfit: v.look.outfit, personality: '' } : null)
  if (!src) return []
  const rows: DescRow[] = [{ key: 'appearance', label: '外觀', text: src.appearance }, { key: 'outfit', label: '穿著', text: src.outfit }, { key: 'personality', label: '性格', text: src.personality }]
  return rows.filter((r) => r.text.trim() !== '')
}
/**
 * 後頸的光紋（M7-engine-I：npc.look.bridge_level、mark_covered；掃橋看到的就是它）：只把引擎記的級別轉成一個小標。
 * 句子（限制級、管理級、遮住的）引擎已經寫進外貌的文字，這裡只給小圖示的標籤；none、read 沒有光紋、沒有生成的級別就不標。
 */
export interface MarkTag { level: 'limit' | 'manage'; covered: boolean; label: string }
const MARK_LABEL = { limit: '限制級光紋', manage: '管理級光紋' } as const
export function markTag(npc: { look?: { bridge_level?: string; mark_covered?: unknown } } | null | undefined): MarkTag | null {
  const level = npc?.look?.bridge_level
  if (level !== 'limit' && level !== 'manage') return null
  const covered = npc?.look?.mark_covered === true
  return { level, covered, label: covered ? `${MARK_LABEL[level]}（遮著）` : MARK_LABEL[level] }
}
export function memoryRows(list: Memory[], look: PeopleLook): MemoryRow[] {
  return list.map((m) => ({
    id: m.id, when: formatTime(m.at as GameTime), place: look.place(m.where), weight: m.weight, weightName: WEIGHT_NAME[m.weight] ?? '',
    text: m.text, pinned: m.pinned === true, merged: m.merged ?? null,
  }))
}
export function newsRows(list: NewsItem[]): Array<{ when: string; text: string }> {
  return [...list].reverse().map((n) => ({ when: formatTime(n.at as GameTime), text: n.text }))
}

// ---- 關係的名單 ----

export interface PersonRow {
  id: string
  name: string
  identity: string
  faction: string
  kind: string
  affinity: number
  stageName: string
  watch: boolean
  member: boolean
  loyalty: number | null
  /** 欠你的、你欠的人情各幾筆 */
  owedToYou: number
  youOwe: number
}
export const FILTERS = ['全部', '名冊', '關注', '行者', '街坊', '職員', '人情'] as const
export type PersonFilter = (typeof FILTERS)[number]

export function personRows(
  ids: string[], get: (id: string) => { npc: Npc; affinity: number; stageName: string; rel: Relation | null; loyalty: number | null; member: boolean },
  favors: FavorsState, look: PeopleLook,
): PersonRow[] {
  return ids.map((id) => {
    const x = get(id)
    return {
      id, name: x.npc.name, identity: identityOf(x.npc), faction: factionOf(x.npc, look), kind: kindName(x.npc), affinity: x.affinity, stageName: x.stageName,
      watch: x.rel?.watch === true, member: x.member, loyalty: x.loyalty,
      owedToYou: favors.owed_to_pc.filter((f) => f.who === id).length, youOwe: favors.owed_by_pc.filter((f) => f.who === id).length,
    }
  }).sort((a, b) => b.affinity - a.affinity)
}
export function filterPersons(rows: PersonRow[], f: PersonFilter): PersonRow[] {
  switch (f) {
    case '名冊': return rows.filter((r) => r.member)
    case '關注': return rows.filter((r) => r.watch)
    case '行者': case '街坊': case '職員': return rows.filter((r) => r.kind === f)
    case '人情': return rows.filter((r) => r.owedToYou > 0 || r.youOwe > 0)
    default: return rows
  }
}
export const favorLine = (r: Pick<PersonRow, 'owedToYou' | 'youOwe'>): string => [r.owedToYou ? `欠你 ${r.owedToYou}` : '', r.youOwe ? `你欠 ${r.youOwe}` : ''].filter(Boolean).join('・')

// ---- 人情 ----

export interface FavorRow { id: string; who: string; whoName: string; size: string; favor: Favor; note: string; dir: 'owed_to_pc' | 'owed_by_pc'; when: string }
export function favorRows(favors: FavorsState, dir: 'owed_to_pc' | 'owed_by_pc', nameOf: (who: string, f: Favor) => string): FavorRow[] {
  return favors[dir].map((f) => ({ id: f.id, who: f.who, whoName: nameOf(f.who, f), size: `${SIZE_NAME[f.size]}人情`, favor: f, note: f.note ?? '', dir, when: formatTime(f.at as GameTime) }))
}
/** 錢包旁的人情：欠你的幾筆、你欠的幾筆 */
export const favorTotals = (favors: FavorsState): { owedToYou: number; youOwe: number } => ({ owedToYou: favors.owed_to_pc.length, youOwe: favors.owed_by_pc.length })

// ---- 名冊 ----

export interface MemberRow {
  id: string
  name: string
  paths: string[]
  status: string
  busy: string[]
  payText: string
  payAmount: number | null
  weekly: number | null
  loyalty: number
  reliability: number
  fixed: boolean
  inParty: boolean
}
export function memberRows(rows: RosterRow[], npcOf: (id: string) => Npc | null, look: PeopleLook, pathsOf?: (id: string) => Parameters<typeof pathLabels>[0]): MemberRow[] {
  return rows.map((r) => {
    // 路數與階數照那個人身上的（花歷練點升上去的也算）；身上沒有才看人物資料
    const own = pathsOf?.(r.id) ?? []
    const paths = own.length ? own : npcOf(r.id)?.paths
    return {
      id: r.id, name: r.name, paths: paths ? pathLabels(paths, look) : [`主職 ${r.main_tier} 階`], busy: r.busy, status: r.busy.length ? '沒空' : '有空',
      payText: r.pay === 'fee' ? '出場費' : '分紅', payAmount: r.pay === 'fee' ? r.fee : null, weekly: r.weekly, loyalty: r.loyalty, reliability: r.reliability, fixed: r.fixed, inParty: r.in_party,
    }
  })
}
/** 離隊／歸隊（0kv-B）：把一個人從隊伍拿出來（同行不動）或排進隊伍（同時從同行拿掉），回傳整份新的隊伍與同行（不含主角）交給引擎的召集；能不能由引擎判 */
export function crewAfter(party: string[], pc: string | null | undefined, tagalong: string[], id: string, join: boolean): { party: string[]; tag: string[] } {
  const others = party.filter((x) => x !== pc && x !== id)
  return join ? { party: [...others, id], tag: tagalong.filter((x) => x !== id) } : { party: others, tag: [...tagalong] }
}
/** 可以招募的人：候選人在前，再來是認識的行者（不在名冊上的）；名字查不到的略過 */
export function recruitIds(candidates: Candidate[], known: string[], memberIds: string[], isRunner: (id: string) => boolean): string[] {
  const out: string[] = []
  for (const id of [...candidates.map((c) => c.who), ...known.filter(isRunner)]) if (!out.includes(id) && !memberIds.includes(id)) out.push(id)
  return out
}
/**
 * 名冊候選人現在站得夠近嗎（0ku-2 第 5 項）：招募和別的面對面行動一樣要站到旁邊（引擎的 nearBlock）；rosterRecruitBlock 只看名冊自己的條件，
 * 按鈕不會灰。這裡用引擎給的「附近的人」與「現在在哪」補上原因：在折疊的人裡用引擎寫的那一句，不在這一塊寫她在哪；不確定（在這一塊但沒列出）回 null，交給引擎。
 */
export function recruitFarWhy(
  id: string,
  name: string,
  nearby: { near: Array<Pick<NearbyPerson, 'id'>>; folded: Array<Pick<NearbyPerson, 'id' | 'why'>> },
  where: { here: boolean; text: string } | null,
): string | null {
  if (nearby.near.some((n) => n.id === id)) return null
  const folded = nearby.folded.find((n) => n.id === id)
  if (folded) return folded.why ?? `要站到${name}旁邊才能招募。`
  if (where && !where.here) return `${name}現在在${where.text}：要站到對方旁邊才能招募。`
  return null
}
/**
 * 性經歷的「最喜歡的人」要顯示的字（0ku-2 第 6 項）：人還在就是他的名字；路人這類臨時的人場後沒了，用記錄裡當時存的名字；
 * 舊存檔沒存名字就寫一句泛稱，不把 tmp_3_a 這種內部 id 給玩家看。
 */
export function sexFavoriteName(id: string | null | undefined, actorName: string | undefined, record: { names?: unknown } | null | undefined): string | null {
  if (!id) return null
  if (actorName) return actorName
  const names = record?.names
  const saved = names !== null && typeof names === 'object' ? (names as Record<string, unknown>)[id] : undefined
  return typeof saved === 'string' && saved ? saved : '一位路過的人'
}
export const chancePct = pct
export const SOURCE_NAME: Record<string, string> = { rescued: '你救過', introduced: '別人介紹' }

// ---- 附近的人（M6-people-ui；NearbyPeople.vue、GridMap 的人）----
// 名單、順序、原因、距離、能不能做都是引擎的 nearbyPeople／gridView.people；這裡只有字（身分的中文）、圖示種類的對應、同一格合成一個代幣、以及「人的格子動作」的路由表。

/** 身分的小字（引擎給的 role）：`npc` 不寫 */
export const ROLE_NAME: Readonly<Record<string, string>> = { resident: '住戶', visitor: '訪客', staff: '家務', passenger: '乘客', net: '網內的人', rogue: '流竄 AI', passerby: '路人' }
export const roleName = (role: string | undefined): string => (role ? ROLE_NAME[role] ?? '' : '')

/**
 * 身分的小字（UI.md 3.16）：顧店的具名人寫「顧店」；店員與設施本身不寫（名字就是稱呼）；其他照 roleName。
 * 誰顧店、他是誰是引擎的（by npcs、ref host），這裡只換字。
 */
export function personTag(p: { role?: string; by?: string; ref?: string }): string {
  if (p.by === 'npcs' && p.ref === 'host') return p.role === 'npc' ? '顧店' : ''
  return roleName(p.role)
}

/** 地圖上人的圖示種類（MapToken.kind）：resident、visitor、staff 照名，其餘（npc、net、rogue、passenger、沒寫）都是 npc（ART_STYLE 沒有另外的顏色就沿用 npc） */
export type PersonTokenKind = 'npc' | 'resident' | 'visitor' | 'staff'
export function tokenKindOf(role: string | undefined): PersonTokenKind {
  return role === 'resident' || role === 'visitor' || role === 'staff' ? role : 'npc'
}

/** 引擎給的看得到的人（gridView().people 的一筆） */
export interface SeenPerson { id: string; name: string; at: [number, number]; role?: string; by: string; dist: number; near: boolean }
/** 地圖上的一格人：同一格好幾個人合成一個，members 照引擎的順序；near 只要有一個相鄰就是 true */
export interface PersonCell { x: number; y: number; kind: PersonTokenKind; label: string; title: string; count: number; near: boolean; members: Array<{ id: string; name: string; near: boolean }> }

/**
 * 看得到的人整理成地圖上的格子（不挑位置：位置是引擎的 at）。同一格多人畫一個加數字角標；代幣的字是第一位的第一個字，
 * 圖示種類看第一位（同格混著住戶與訪客時以引擎排第一的為準）。順序照引擎，格子照第一位出現的順序。
 */
export function personCells(people: readonly SeenPerson[]): PersonCell[] {
  const out: PersonCell[] = []
  const by = new Map<string, PersonCell>()
  for (const p of people) {
    const key = `${p.at[0]},${p.at[1]}`
    const cell = by.get(key)
    const m = { id: p.id, name: p.name, near: p.near }
    if (cell) { cell.members.push(m); cell.count += 1; cell.near = cell.near || p.near; cell.title = cell.members.map((x) => x.name).join('、'); continue }
    const c: PersonCell = { x: p.at[0], y: p.at[1], kind: tokenKindOf(p.role), label: clipChars(p.name, 1), title: p.name, count: 1, near: p.near, members: [m] }
    by.set(key, c)
    out.push(c)
  }
  return out
}

/** GridMap 的一個棋子（和 components/GridMap.vue 的 MapToken 同一個形狀） */
export interface PersonToken { id: string; x: number; y: number; label: string; kind: PersonTokenKind | 'me' | 'ally' | 'enemy'; title?: string; person?: boolean; count?: number; near?: boolean }

/**
 * 地圖上的棋子：人（引擎的 gridView().people；同一格一個、多於一人加角標、相鄰的加細框）先畫，主角最後畫在上面；
 * 主角和人同一格時主角的角標是那一格的人數。`before` 是別的棋子（巡邏……），放在人的前面。位置全是引擎的 at，這裡不挑。
 */
export function gridTokens(people: readonly SeenPerson[] | undefined, me: readonly [number, number], before: PersonToken[] = []): PersonToken[] {
  // 設施本身（role fixture：獻花台之類）不畫代幣；照舊列在附近的人裡
  const cells = personCells((people ?? []).filter((p) => p.role !== 'fixture'))
  const mine = cells.find((c) => c.x === me[0] && c.y === me[1])
  const out: PersonToken[] = [...before, ...cells.map((c): PersonToken => ({ id: `people:${c.x},${c.y}`, x: c.x, y: c.y, label: c.label, kind: c.kind, title: c.title, person: true, near: c.near, ...(c.count > 1 ? { count: c.count } : {}) }))]
  out.push({ id: 'me', x: me[0], y: me[1], label: '你', kind: 'me', ...(mine ? { count: mine.count } : {}) })
  return out
}

/** 沒有格子圖時（at 是 [-1, -1]）不畫在地圖上 */
export const onMap = (p: { at: readonly [number, number] }): boolean => p.at[0] >= 0 && p.at[1] >= 0

/** 「走過去」：approach 有而且要走幾步（steps > 0）才給走的目的地；已經相鄰（0 步）或走不到不給 */
export function approachTarget(p: Pick<NearbyPerson, 'approach'>): [number, number] | null {
  return p.approach && p.approach.steps > 0 ? [p.approach.to[0], p.approach.to[1]] : null
}
/** 點「走過去」：交給走路的入口（stores/engine 的 world.walk），目的地是引擎給的 approach.to */
export function walkToApproach(p: Pick<NearbyPerson, 'approach'>, walk: (to: [number, number]) => { ok: boolean; reason?: string }): { ok: boolean; reason?: string } {
  const to = approachTarget(p)
  return to ? walk(to) : { ok: false, reason: '現在走不過去。' }
}

/** 人已經在店裡（引擎的 worldView.room）時，顧店的人身上的「進店：○○」改寫成「買賣：○○」：不會再叫人進去一次（0ll-a；項目的 id、做法都不變，只換顯示的字） */
export function useLabel(name: string, inRoom: boolean): string {
  return inRoom && name.startsWith('進店：') ? `買賣：${name.slice('進店：'.length)}` : name
}
/** 卡片上的任務鈕（4407）：引擎給的話題裡是任務線的那些；開頭那一種引擎只寫「談那件事」，補上任務名 */
export function questTopics(p: { topics?: ReadonlyArray<{ id: string; label: string }> }, titleOf: (quest: string) => string): Array<{ quest: string; name: string }> {
  return (p.topics ?? []).filter((t) => t.id.startsWith(TOPIC_PREFIX)).map((t) => {
    const quest = t.id.slice(TOPIC_PREFIX.length)
    return { quest, name: t.label.startsWith('任務：') ? t.label : `任務：${titleOf(quest)}` }
  })
}
/** 人的格子動作還沒有畫面時的一句話 */
export const NO_PERSON_SCREEN = '這件事還沒有畫面。'
export type UseOutcome = { status: string; reason?: string | null }
/** 人的格子動作要用到的入口（stores/engine 的 net.use、colony.use；at 是 presence 的 ref） */
export interface PersonUseApi {
  net: { use: (id: string, at?: string) => Promise<UseOutcome> }
  colony: { use: (id: string, at?: string) => Promise<UseOutcome> }
  /** 顧店的人身上的項目就是街上那一格的項目：和在格子上點一樣走主畫面的 runUse（HERE_USE） */
  here?: { use: (id: string) => Promise<UseOutcome> }
}
/** 主畫面的 runUse（「這裡」的項目怎麼做）提供給人那一列：顧店的人身上的項目走同一條路（UI.md 3.16） */
export const HERE_USE: InjectionKey<(id: string) => Promise<UseOutcome>> = Symbol('here-use')
/**
 * 人的格子動作路由表（不變式 1349）：按了一個人的 uses，依他的 `by`（回答 peopleOn 的功能）交給那個功能的入口；
 * 原因照引擎顯示。沒有在表裡的 `by`：uses 先顯示、按了說「這件事還沒有畫面。」（之後的功能照這個表加）。
 */
export const PERSON_USE_ROUTES: Readonly<Record<string, (api: PersonUseApi, useId: string, ref: string | undefined) => Promise<UseOutcome>>> = {
  netrun: (api, id, ref) => api.net.use(id, ref),
  colony: (api, id, ref) => api.colony.use(id, ref),
  npcs: async (api, id) => (api.here ? api.here.use(id) : { status: 'refused', reason: NO_PERSON_SCREEN }),
}
/** 做一個人的一項格子動作：回 null 是做成了，否則是要給玩家看的原因 */
export async function usePerson(api: PersonUseApi, p: Pick<NearbyPerson, 'by' | 'ref'>, useId: string): Promise<string | null> {
  const route = PERSON_USE_ROUTES[p.by]
  if (!route) return NO_PERSON_SCREEN
  const r = await route(api, useId, p.ref)
  return r.status === 'applied' ? null : (r.reason ?? '現在做不了。')
}

// ---- 遠端傳訊（關係頁的「傳訊」）----

export interface MessageRow {
  kind: string
  name: string
  ok: boolean
  reason: string | null
  dcText: string
  dcTitle: string
  chanceText: string
  note: string | null
  /** 約見面要選地點（不選就是現在站的街區） */
  needsPlace: boolean
  /** 話題：任務話題的線 id（話題 id 是 quest:<線>）；其他是 null */
  topic: string | null
}
export function messageRows(list: MessageView[]): MessageRow[] {
  return list.map((v) => ({
    kind: v.kind, name: v.name, ok: v.ok, reason: v.reason, note: v.note, needsPlace: v.needs === 'place',
    topic: v.topic && v.topic.id.startsWith(TOPIC_PREFIX) ? v.topic.id.slice(TOPIC_PREFIX.length) : null,
    dcText: v.dc === null ? '' : `DC ${v.dc}`,
    dcTitle: v.mods.map((m) => `${m.label} ${signed(m.value)}`).join('；'),
    chanceText: pct(v.chance),
  }))
}

/**
 * 點到一格只有無名路人（引擎的 passerby:…）時寫的一句：名字、現在在做什麼（引擎 passersHere 的 doing）。
 * 這一格有別的人（不全是路人）回 null，照原本的走法。路人沒有互動，所以只是說一句，不是沒反應（0io）。
 */
export function passerLine(members: ReadonlyArray<{ id: string; name: string }>, passers: ReadonlyArray<{ id: string; doing?: string }>): string | null {
  if (members.length === 0 || !members.every((m) => m.id.startsWith('passerby:'))) return null
  const m = members[0]!
  const doing = passers.find((x) => x.id === m.id)?.doing
  // doing 本身常帶句號（「…關掉。」）：用引擎的 endSentence 收尾，不再接出「。。」（0ip-B）
  return `${endSentence(`${m.name}${doing ? `：${doing}` : ''}`)}路過的人，不會停下來和你說話。`
}
