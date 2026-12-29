/**
 * 身體分頁、診所、藥與沉溺的整理（M4-ui-body）：把引擎給的視圖與報價整理成畫面要的列。純函式，只整理與排序。
 * 不算費用、成本、休養、機率、DC，也不判斷做不做得到：這些一律由 store 問引擎（stores/engine.ts 的 body）。
 * 這裡的表只有「名字」「圖標」「欄位順序」這類顯示用的對照；規則的數字都不在這裡。
 */
import type { CyberView, PartId, PieceStatus, ViewPart, ViewPiece } from '@engine/src/features/cyberware'
import type { PassiveEffect, PassiveEntry } from '@engine/src'
import { formatDuration } from '@engine/src'
import { TUNING_FLAG_NAME } from '@engine/src/features/tuning'
import type { SlotItem } from './gearView'
import type { Grade } from '../data/types'

/** 背包裡的一件義體（成品或甲板，帶 uid）：種類是畫面分頁用的（橋走換橋的手術，其餘走安裝） */
export type BodyBagKind = 'cyber' | 'bridge' | 'deck'
export interface BodyBag { uid: string; id: string; name: string; grade: number; kind: BodyBagKind; slot: string | null }
/** 引擎的被動效果的一筆（k.passives.of） */
export type BodyPassive = PassiveEntry

// ---- 部位 ----

export interface PartUi { icon: string; side: 'left' | 'right'; hint: string }
/** 十一個部位的圖標、在人形的哪一側、說明（部位的名字與槽數是引擎的 cyberView）。 */
export const PART_UI: Record<PartId, PartUi> = {
  brain: { icon: 'ic-cw_brain', side: 'left', hint: '甲板、反射加速器、記憶庫、人格面具槽、人偶晶片。' },
  eye: { icon: 'ic-cw_eye', side: 'left', hint: '義眼（瞄準、夜視、錄影）、掃描器。' },
  skin: { icon: 'ic-cw_skin', side: 'left', hint: '觸覺強化皮膚、光學迷彩、光紋刺青。' },
  arm_l: { icon: 'ic-cw_arm', side: 'left', hint: '義臂、內藏武器、駭入接頭、手術指。' },
  leg_l: { icon: 'ic-cw_leg', side: 'left', hint: '義腿、跳躍增壓、靜音足墊。' },
  ear_throat: { icon: 'ic-cw_earthroat', side: 'right', hint: '聲紋偽裝、指向收音、費洛蒙腺、獸耳。' },
  bridge: { icon: 'ic-cw_bridge', side: 'right', hint: '橋本體，在後頸。型號決定四類技能的容量。' },
  torso: { icon: 'ic-cw_torso', side: 'right', hint: '皮下裝甲、合成臟器、藥泵、備用心臟。' },
  arm_r: { icon: 'ic-cw_arm', side: 'right', hint: '義臂、內藏武器、駭入接頭、手術指。' },
  leg_r: { icon: 'ic-cw_leg', side: 'right', hint: '義腿、跳躍增壓、靜音足墊。' },
  intimate: { icon: 'ic-cw_intimate', side: 'right', hint: '感官強化、鎖具、藏匿艙。' },
}
export const PART_IDS: readonly PartId[] = ['brain', 'eye', 'skin', 'arm_l', 'leg_l', 'ear_throat', 'bridge', 'torso', 'arm_r', 'leg_r', 'intimate']

export interface PartRow { part: ViewPart; ui: PartUi; sink: number; warn: boolean }

/** 一個部位的沉溺成本合計與有沒有警示（有鎖、壞了、休養中的件）。 */
export function partRows(view: CyberView): PartRow[] {
  const order = new Map(PART_IDS.map((id, i) => [id, i]))
  return [...view.parts].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99)).map((part) => ({
    part, ui: PART_UI[part.id],
    sink: part.pieces.reduce((n, p) => n + (p?.sink ?? 0), 0),
    warn: part.pieces.some((p) => p !== null && p.status === 'off'),
  }))
}

/** 人形圖上要用的：有義體的部位、有警示的部位。 */
export function figureMarks(view: CyberView): { filled: Partial<Record<PartId, boolean>>; warn: Partial<Record<PartId, boolean>> } {
  const filled: Partial<Record<PartId, boolean>> = {}
  const warn: Partial<Record<PartId, boolean>> = {}
  for (const r of partRows(view)) {
    filled[r.part.id] = r.part.used > 0
    warn[r.part.id] = r.warn
  }
  return { filled, warn }
}

const clampGrade = (n: number): Grade => (n >= 1 && n <= 5 ? (Math.floor(n) as Grade) : 1)

/** 物品格要的資料（圖標用部位的通用圖標）。 */
export function slotItemOf(p: ViewPiece | BodyBag, icon?: string): SlotItem {
  const grade = clampGrade(p.grade)
  const uid = 'uid' in p ? p.uid : ''
  return { id: uid, name: p.name, grade, ...(icon ? { icon } : {}) }
}

export const STATUS_NAME: Record<PieceStatus, string> = { ready: '生效中', recovering: '休養中', off: '沒有生效' }
/** 不生效的原因（off.why）。 */
export const OFF_NAME: Record<string, string> = { lock: '授權鎖鎖住', broken: '壞了', wound: '重創失效', debt: '欠債被鎖住' }

/** 一件的狀態文字：休養中寫到什麼時候；不生效寫原因；鎖有期限的寫到什麼時候（時間字串由呼叫的人傳進來）。 */
export function statusText(p: ViewPiece): string {
  if (p.status === 'off') return OFF_NAME[p.off?.why ?? ''] ?? `不生效（${p.off?.why ?? ''}）`
  return STATUS_NAME[p.status]
}

// ---- 被動效果 ----

/** 戰鬥修正與衍生數值的名字：引擎給（core/rules/names.ts），這裡只轉出去讓元件沿用同一個 import 路徑；單一基本功的加值（skill_<id>）用 craftView 帶技能名的那一個。 */
export { modName } from '@engine/src'
export { statName } from './craftView'
import { modName } from '@engine/src'
import { statName } from './craftView'

export const signed = (n: number): string => (n > 0 ? `+${n}` : String(n))

export interface EffectNames { attr(id: string): string; skill(id: string): string }

/** 一筆被動效果寫成一行字（數字照引擎給的）。帶條件的後面加「（有條件）」。 */
const TRACK_NAME: Record<string, string> = { hp: '生命', load: '感載', sink: '沉溺', afterglow: '餘韻' }

/** 一筆效果的數字：固定的 amount，或「每 N 點某條軌道 ±M」（per：依軌道值縮放）。 */
function amountText(e: { amount?: number; per?: { track: string; every: number; amount: number } }): string {
  return e.per ? `每 ${e.per.every} 點${TRACK_NAME[e.per.track] ?? e.per.track} ${signed(e.per.amount)}` : signed(e.amount ?? 0)
}

/** 檢定標籤的中文（引擎的標籤原字不給玩家看；0i7：沒有對照又長得像代號的不寫） */
const CHECK_TAG_NAME: Record<string, string> = { perception: '感知類', resist_lure: '抵抗誘惑', resist_control: '抵抗控制', resist_lace: '抵抗粉蕾絲', resist_contract: '抗拒契約', watched: '有人在看', carry: '借槽', mech: '開機甲', first_aid: '急救', crack: '解鎖類', inspect: '鑑定', off_bench: '不在工作台時的機械', mech_lock: '開機械鎖', infiltrate: '潛入時的', drone_command: '指揮無人機', subdue: '制伏', flee: '逃跑', trade: '交易', net: '內海裡的', 'resist:suppressed': '抵抗壓制', 'audience:1': '有不少人在看時的', 'audience:2': '有很多人在看時的' }
const checkTagName = (t: string): string => CHECK_TAG_NAME[t] ?? (/^[a-z][a-z0-9_:]*$/.test(t) ? '' : t)
/** 感知類檢定在引擎裡是兩個技能加一個標籤（PERCEPTION_CHECK）；畫面合成一個「感知類」 */
const PERCEPTION_SKILLS = ['investigate', 'streetwise']

/**
 * 單位標籤（unit_tag）的中文：調校的開關有名字（引擎的 FLAG_NAME，如餘韻的正面效果加倍）；沒有名字又長得像代號的不寫（回空字串，列的人要濾掉；0ip-B：不露 afterglow_double）。
 */
const AFFINITY_TEXT: Record<string, string> = { meat: '現實', net: '內海', social: '社交', media: '媒體' }
const unitTagName = (tag: string): string => (TUNING_FLAG_NAME as Record<string, string>)[tag] ?? (/^[a-z][a-z0-9_:]*$/.test(tag) ? '' : tag)
/** 形狀類的格子（胸、腰、臀、臉型）沒改過、也沒有預設值時顯示的字（0ip-B：以前寫「（沒存）」，玩家看不懂） */
export const SHAPE_UNSET = '沒特別改過'
/** 一串效果寫成字：空字串（沒有名字的標籤）濾掉 */
export const effectTexts = (list: readonly PassiveEffect[], names: EffectNames): string[] => list.map((e) => effectText(e, names)).filter((t) => t !== '')

export function effectText(e: PassiveEffect, names: EffectNames): string {
  let text: string
  if ('attr' in e) text = `${names.attr(e.attr)} ${amountText(e)}`
  else if ('stat' in e) text = `${statName(e.stat)} ${amountText(e)}`
  else if ('check' in e) {
    const tags = e.check.tags ?? []
    const perception = tags.includes('perception')
    const skills = (e.check.skills ?? []).filter((s) => !(perception && PERCEPTION_SKILLS.includes(s)))
    const what = [...skills.map((s) => names.skill(s)), ...(e.check.attrs ?? []).map((a) => names.attr(a)), ...tags.map(checkTagName).filter((t) => t !== '')]
    // 只在哪幾區、只對誰（check.at、check.vs）：名字在物品的說明裡，這裡先寫有這個限制
    const only = `${e.check.at ? '（只在特定的區）' : ''}${e.check.vs ? '（只對特定的人）' : ''}`
    text = `${what.join('、')}檢定 ${amountText(e)}${only}`
  } else if ('mod' in e) text = `${modName(e.mod)} ${amountText(e)}${e.layer ? `（${e.layer === 'meat' ? '現實' : '內海'}）` : ''}`
  else if ('affinity' in e) text = `${AFFINITY_TEXT[e.affinity] ?? e.affinity}親和 ${amountText(e)}`
  // 開打時掛的戰鬥狀態（0km-W1 G10）：只有 id，名字要查內容；這裡不列（戰鬥裡看得到狀態）
  else if ('battle_status' in e) text = ''
  else text = unitTagName(e.unit_tag)
  // 一類一件（0em：best）：正值同類只算最高的一件；代價（負值）每一筆都算，不註
  if ('best' in e && e.best !== undefined && 'amount' in e && typeof e.amount === 'number' && e.amount > 0) text += '（同類只算最高的一件）'
  return e.if && e.if.length > 0 ? `${text}（有條件）` : text
}

export interface PassiveGroup { source: string; name: string; rows: Array<{ label: string; lines: string[] }> }

/**
 * 引擎的被動效果照來源分組（來源是引擎的 PASSIVE_SOURCES，名字由 store 給），同一個來源裡照 label 再分（label 是那一件的名字）。
 * only 有給就只留這幾個來源；沉溺的下限（stat sink_floor）只是成本的記帳，不列在效果的清單裡。
 */
export function groupPassives(list: readonly PassiveEntry[], sourceName: (s: string) => string, names: EffectNames, only?: readonly string[]): PassiveGroup[] {
  const groups = new Map<string, Map<string, string[]>>()
  for (const e of list) {
    if (only && !only.includes(e.source)) continue
    if ('stat' in e && e.stat === 'sink_floor') continue
    const g = groups.get(e.source) ?? new Map<string, string[]>()
    const rows = g.get(e.label) ?? []
    const text = effectText(e, names)
    if (text === '') continue
    rows.push(text)
    g.set(e.label, rows)
    groups.set(e.source, g)
  }
  return [...groups].map(([source, g]) => ({ source, name: sourceName(source), rows: [...g].map(([label, lines]) => ({ label, lines: collapseSame(lines) })) }))
}

/**
 * 同一個名字的兩件（兩條 M2 義腿）效果寫在同一行時，一模一樣的句子只寫一次（0i8；以前「護甲 +1；耐受 +15…」連寫兩遍，看不出是兩件各算還是只算一件）：
 * 寫了「同類只算最高的一件」的本來就只算一件，留一句；其餘每件都算，後面標「×件數」。
 */
export function collapseSame(lines: readonly string[]): string[] {
  const count = new Map<string, number>()
  for (const l of lines) count.set(l, (count.get(l) ?? 0) + 1)
  return [...count].map(([text, n]) => (n > 1 && !text.includes('同類只算最高') ? `${text}（${n} 件，每件都算）` : text))
}

/** 一件義體自己的效果（設計圖、零件、板材護甲的合計）寫成幾行。 */
export const pieceEffectLines = (p: ViewPiece, names: EffectNames): string[] => effectTexts(p.effects, names)

// ---- 沉溺 ----

/** 下限的組成（引擎的 statParts）：去掉 0、基礎放最前；加起來等於 sink_floor（沒有夾到 0 以下時）。 */
export function floorRows(parts: ReadonlyArray<{ label: string; value: number; source?: string }>): Array<{ label: string; value: number; source: string }> {
  return parts.filter((p) => p.value !== 0).map((p) => ({ label: p.label, value: p.value, source: p.source ?? '' }))
}
export const floorSum = (parts: ReadonlyArray<{ value: number }>): number => parts.reduce((n, p) => n + p.value, 0)

// ---- 成功率與時間（機率是引擎的報價給的；報價沒有給就不寫，介面不自己擲骰算） ----

/** 引擎的報價帶 chance（0～1，和真正擲的同一組修正）時寫成「・成功率 85%」，沒有就空字串。 */
export const chanceText = (q: object): string => ('chance' in q && typeof q.chance === 'number' ? `・成功率 ${Math.round(q.chance * 1000) / 10}%` : '')
/** 機率（0～1）寫成百分比字。 */
export const pctText = (p: number): string => `${Math.round(p * 1000) / 10}%`
/** 分鐘寫成「4 小時」（引擎的 formatDuration）；0 是「不用」。 */
export const spanText = (minutes: number): string => (minutes <= 0 ? '不用' : formatDuration(minutes))

// ---- 痛覺編輯器：生命值只剩模糊的分段 ----

export interface HpBlur { segments: number; filled: number }
/** 生命值換成 n 段、亮幾段（至少 1 段，沒死的話；0 是 0 段）：沒有數字。n 是顯示的段數，不是規則。 */
export function hpBlur(hp: number, max: number, segments = 4): HpBlur {
  if (hp <= 0 || max <= 0) return { segments, filled: 0 }
  return { segments, filled: Math.max(1, Math.min(segments, Math.ceil((hp / max) * segments))) }
}

// ---- 安裝時的左右 ----

/** 設計圖的部位是 arm、leg 時要選左右（引擎的 side 欄位）；回傳要不要選。 */
export const SIDE_NAME = { l: '左', r: '右' } as const

// ---- 報價的列（引擎的報價 → 一行一行的字；數字都是引擎給的，這裡只套格式） ----

export interface Row { label: string; value: string; tone?: 'warn' | 'ok' | 'minus' | 'plain'; note?: string }
export const POOL_NAME: Record<string, string> = { cred: '帳戶', cash: '現金' }
const money = (n: number, pay: string | null): string => (n > 0 ? `${n.toLocaleString('en-US')}（${pay ? POOL_NAME[pay] ?? pay : '付不起'}）` : '不收錢')
const selfRow = (self: { skill: string; dc: number; bonus: number; chance?: number } | undefined, skillName: (id: string) => string): Row[] =>
  self ? [{ label: '自己動刀', value: `${skillName(self.skill)}對 DC ${self.dc}${chanceText(self)}`, note: `加值 ${signed(self.bonus)}` }] : []

type InstallQ = { price: number; fee: number; pay: string | null; sink: number; minutes: number; recovery_minutes: number; complication: number; registered: boolean; via: string; weekly_license?: number; weekly_upkeep?: number; self?: { skill: string; dc: number; bonus: number } }
/** 安裝（也給換橋用）的報價列。 */
export function installRows(q: InstallQ, skillName: (id: string) => string): Row[] {
  return [
    { label: '目錄價', value: q.price.toLocaleString('en-US') },
    { label: '手術費', value: money(q.fee, q.pay) },
    { label: '沉溺成本', value: `+${q.sink}`, tone: 'warn' },
    { label: '手術時間', value: spanText(q.minutes) },
    { label: '休養', value: spanText(q.recovery_minutes) },
    ...(q.via === 'self' ? [] : [{ label: '併發症', value: pctText(q.complication), tone: q.complication > 0 ? 'warn' as const : 'plain' as const }]),
    { label: '登記', value: q.registered ? '登記在橋 ID 上' : '不登記' },
    // 裝上之後每週帳單多收的（0ik⑦；引擎的 weekly_license、weekly_upkeep）：玩家裝之前就看得到，不是裝完才在帳單發現
    ...((q.weekly_license ?? 0) > 0 ? [{ label: '每週授權費', value: (q.weekly_license ?? 0).toLocaleString('en-US') + '（帳單從帳戶扣；沒付就鎖）', tone: 'warn' as const }] : []),
    ...((q.weekly_upkeep ?? 0) > 0 ? [{ label: '每週保養費', value: (q.weekly_upkeep ?? 0).toLocaleString('en-US') + '（帳單從帳戶扣）', tone: 'warn' as const }] : []),
    ...selfRow(q.self, skillName),
  ]
}
type RemoveQ = { fee: number; pay: string | null; minutes: number; vanishes: boolean; via: string; self?: { skill: string; dc: number; bonus: number } }
export function removeRows(q: RemoveQ, skillName: (id: string) => string): Row[] {
  return [
    { label: '手術費', value: money(q.fee, q.pay) },
    { label: '手術時間', value: spanText(q.minutes) },
    ...(q.vanishes ? [{ label: '拆下之後', value: '這一件沒有了', tone: 'warn' as const }] : [{ label: '拆下之後', value: '收進背包（二手）' }]),
    ...selfRow(q.self, skillName),
  ]
}
type CapQ = { split: Record<string, number> }
type BridgeQ = InstallQ & { install_fee: number; replaces: { name: string; sink: number } | null; temp_sink: { amount: number; days: number } | null; keeps: boolean; before: CapQ; after: CapQ }
export function bridgeRows(q: BridgeQ, capName: (c: string) => string): Row[] {
  return [
    { label: '目錄價', value: q.price.toLocaleString('en-US') },
    { label: '安裝費', value: q.install_fee.toLocaleString('en-US') },
    { label: '實收', value: money(q.fee, q.pay), note: q.replaces ? '換橋是大手術，收安裝費的倍數' : undefined },
    { label: '沉溺成本', value: `+${q.sink}`, tone: 'warn', note: q.replaces ? `舊橋的 ${q.replaces.sink} 會拿回來` : undefined },
    ...(q.temp_sink ? [{ label: '暫時的沉溺', value: `+${q.temp_sink.amount}・${q.temp_sink.days} 天`, tone: 'warn' as const }] : []),
    { label: '手術時間', value: spanText(q.minutes) },
    { label: '休養', value: spanText(q.recovery_minutes) },
    ...(q.via === 'self' ? [] : [{ label: '併發症', value: pctText(q.complication), tone: q.complication > 0 ? 'warn' as const : 'plain' as const }]),
    ...Object.keys(q.after.split).map((c) => ({ label: `${capName(c)}容量`, value: `${q.before.split[c] ?? 0} → ${q.after.split[c]}` })),
    ...(q.replaces ? [{ label: '舊橋', value: q.keeps ? `${q.replaces.name}回到背包` : `${q.replaces.name}不留` }] : []),
  ]
}
type ModifyQ = { fee: number; pay: string | null; minutes: number; sink_before: number; sink_after: number; recovery_minutes: number; complication: number; via: string; old: { name: string } | null; next: { name: string } | null; self?: { skill: string; dc: number; bonus: number } }
export function modifyRows(q: ModifyQ, skillName: (id: string) => string): Row[] {
  return [
    { label: '換零件', value: `${q.old?.name ?? '（空的槽）'} → ${q.next?.name ?? '？'}` },
    { label: '手術費', value: money(q.fee, q.pay) },
    { label: '手術時間', value: spanText(q.minutes) },
    { label: '沉溺成本', value: `${q.sink_before} → ${q.sink_after}`, tone: q.sink_after > q.sink_before ? 'warn' : 'ok' },
    ...(q.recovery_minutes > 0 ? [{ label: '休養', value: spanText(q.recovery_minutes) }] : []),
    ...(q.via === 'self' ? [] : [{ label: '併發症', value: pctText(q.complication), tone: q.complication > 0 ? 'warn' as const : 'plain' as const }]),
    ...selfRow(q.self, skillName),
  ]
}
type RepairQ = { price: number; fee: number; pay: string | null; minutes: number; self?: { skill: string; dc: number; bonus: number } }
export function repairRows(q: RepairQ, skillName: (id: string) => string): Row[] {
  return [
    { label: '成品價', value: q.price.toLocaleString('en-US') },
    { label: '修理費', value: money(q.fee, q.pay) },
    { label: '花的時間', value: spanText(q.minutes) },
    ...selfRow(q.self, skillName),
  ]
}
type CrackQ = { dc: number; bonus: number; chance?: number; unlocker: boolean; holder?: string; faction?: string; minutes: number }
export function crackRows(q: CrackQ, holderName: (id: string) => string): Row[] {
  return [
    { label: '破解', value: `對 DC ${q.dc}${chanceText(q)}`, note: `加值 ${signed(q.bonus)}${q.unlocker ? '（解鎖匠）' : ''}` },
    { label: '花的時間', value: spanText(q.minutes) },
    ...(q.faction ? [{ label: '失敗的代價', value: `${holderName(q.faction)}的敵對值上升`, tone: 'warn' as const }] : []),
  ]
}
type ForgeQ = { via: 'partner' | 'broker'; dc: number | null; bonus: number | null; chance: number | null; fee: number; pay: string | null; minutes: number; faction?: string }
/** 偽造授權的報價列：夥伴辦是對 DC 的檢定、中間人辦是一筆價錢；數字都是引擎的 forgeQuote */
export function forgeRows(q: ForgeQ, holderName: (id: string) => string): Row[] {
  return [
    ...(q.via === 'partner'
      ? [{ label: '偽造', value: `對 DC ${q.dc}${q.chance === null ? '' : chanceText({ chance: q.chance })}`, note: `加值 ${signed(q.bonus ?? 0)}` }]
      : [{ label: '中間人的價錢', value: money(q.fee, q.pay) }]),
    { label: '花的時間', value: spanText(q.minutes) },
    ...(q.via === 'partner' && q.faction ? [{ label: '失敗的代價', value: `${holderName(q.faction)}的敵對值上升`, tone: 'warn' as const }] : []),
  ]
}
type DetoxQ = { place: string; free: boolean; value: number; after: number; price: number; minutes: number; pay: string | null }
export function detoxRows(q: DetoxQ): Row[] {
  return [
    { label: '地方', value: q.place },
    { label: '成癮值', value: `${q.value} → ${q.after}`, tone: 'ok' },
    { label: '費用', value: q.free ? '不收錢' : money(q.price, q.pay) },
    { label: '花的時間', value: spanText(q.minutes) },
  ]
}
