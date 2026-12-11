// L6 功能 npcs：人的描述（k.prompts.desc 的 npc；M7-context-features；dev/adr/0036；DATA 1.4 節；PROMPTS 3.2、3.5 節）。
//
// 登記 { kind: 'npc', role: 'person', rank: 20, fields: NPC_DESC_FIELDS }。read 回答這個人給 AI 看的事實（外殼的場景層照配方的 fields 挑幾欄）：
//   固定 NPC（內容 npc 裡有這一筆）：外觀、穿著、性格走 npcDescOf（npc_desc 效果改過的照改過的），其餘欄位讀內容；
//     性格空的時候改送 persona.attrs 一行（「屬性：……」，放在性格那一欄）；
//     秘密（secret { text, gate }）揭露了（gateHolds）這一欄才存在，沒達到時 AI 看不到；
//     認識的人（knows [{ npc, rel }]）組成「名字（關係）、名字（關係）」一行，名字讀內容的 npc.name，找不到的那一筆略過；
//     note（編輯用的備註）永遠不送；adult_notes 標 adult，只在成人路由送（外殼照 DescField.adult 分流）。
//   生成的人：讀 actor.ext.flavor（flavor_roster 填的 appearance、personality、background、job、quirk、hook）對到欄位（job→work、quirk→lines）；
//     沒有 flavor 時 appearance 由身體的外觀（身材帶、look.body；不含私處）與 persona 的屬性一行組成（工單：persona 與身體的外觀組一行）；
//     生成時組好外貌句子的人（look.parts；NPC-GEN-1）外觀用那幾句，穿著是這一週的那一套（npcLookText）。
//   不是 npcs 管的人（主角、夥伴由外殼的 pc 描述管）回 null。
// links：這個人的勢力（faction）。描述的字原樣送，不篩選、不改寫（最高準則）。純讀。

import type { DescText, GameState, Kernel } from '../../core'
import { BODY_PARTS, NPC_DESC_FIELDS, bodyIndex, gateHolds, isRecord } from '../../core'
import { npcDescOf } from './desc'
import { npcLookText } from './generate'
import { NPC_KIND, OWNER, npcOf } from './model'
import type { Npc } from './model'

/** 描述的 kind（配方的 fields.npc 照這個鍵）。 */
export const NPC_DESC_KIND = 'npc'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** 身體外觀（look.body 的十四欄、不含私處）組成一段字；和 creation 的 bodyText 同一個寫法（功能之間不互相 import，所以這裡有一份）。 */
function bodyLine(body: unknown): string {
  if (!isRecord(body)) return ''
  const out: string[] = []
  for (const p of BODY_PARTS) {
    const bits: string[] = []
    p.fields.forEach((f, i) => {
      const v = body[f]
      if (bodyIndex(f, v) < 0) return
      const note = body[`${f}_text`]
      bits.push(`${p.names[i]!}${v as string}${typeof note === 'string' && note !== '' ? `（${note}）` : ''}`)
    })
    if (bits.length > 0) out.push(`${p.part}：${bits.join('、')}。`)
  }
  return out.join('')
}

/** 沒有 flavor 的生成人：外觀（身材帶、身體細節）。 */
function lookLine(n: Npc): string {
  const figure = typeof n.look.figure === 'string' && n.look.figure !== '' ? `身材${n.look.figure}。` : ''
  return `${figure}${bodyLine(n.look.body)}`.trim()
}

/** 屬性一行（性格沒寫時放在性格那一欄）。 */
const attrsLine = (n: Npc): string => (n.persona.attrs.length > 0 ? `屬性：${n.persona.attrs.join('、')}` : '')

/** 認識的人組成一行：名字（關係）、名字（關係）；名字讀內容的 npc.name，找不到的那一筆略過。 */
function knowsLine(k: Pick<Kernel, 'content'>, v: unknown): string {
  if (!Array.isArray(v)) return ''
  const bits: string[] = []
  for (const x of v) {
    if (!isRecord(x) || !isText(x.npc) || !isText(x.rel)) continue
    const name = k.content.get(NPC_KIND, x.npc)?.name
    if (isText(name)) bits.push(`${name}（${x.rel}）`)
  }
  return bits.join('、')
}

/** 秘密：寫了、格式對、揭露了（gateHolds）才回字。 */
function secretText(state: GameState, v: unknown): string {
  if (!isRecord(v) || !isText(v.text) || !isRecord(v.gate)) return ''
  const flags = Array.isArray(v.gate.flags) ? v.gate.flags.filter(isText) : []
  const minSink = typeof v.gate.minSink === 'number' ? v.gate.minSink : undefined
  return gateHolds(state, { flags, ...(minSink !== undefined ? { minSink } : {}) }) ? v.text : ''
}

type Row = [field: string, text: string | readonly string[]]

/** 固定 NPC 的描述（內容那一筆加上 npc_desc 改過的三段）。 */
function fixedRows(k: Kernel, state: GameState, id: string, n: Npc): Row[] {
  const e = k.content.get(NPC_KIND, id) as Record<string, unknown> | undefined
  const d = npcDescOf(k, state, id)
  if (!e || !d) return []
  const rows: Row[] = []
  for (const f of NPC_DESC_FIELDS) {
    let v: string | readonly string[] = ''
    if (f.id === 'appearance' || f.id === 'outfit') v = d[f.id]
    else if (f.id === 'personality') v = d.personality.trim() !== '' ? d.personality : attrsLine(n)
    else if (f.special === 'secret') v = secretText(state, e.secret)
    else if (f.special === 'knows') v = knowsLine(k, e.knows)
    else if (f.list) v = Array.isArray(e[f.id]) ? (e[f.id] as unknown[]).filter(isText) : []
    else if (typeof e[f.id] === 'string') v = e[f.id] as string
    if (typeof v === 'string' ? v.trim() !== '' : v.length > 0) rows.push([f.id, v])
  }
  return rows
}

/** 生成的人的描述：flavor 對到欄位；沒有 flavor 時外觀由 persona 與身體組一行（有外貌句子的用句子，加上這一週的穿著）。 */
function genRows(k: Kernel, state: GameState, id: string, n: Npc): Row[] {
  const flavor = state.actors[id]?.ext.flavor
  const f = isRecord(flavor) ? flavor : null
  const text = (key: string): string => (f && isText(f[key]) ? (f[key] as string) : '')
  const mapped: Record<string, string | readonly string[]> = f
    ? { appearance: text('appearance'), personality: text('personality'), background: text('background'), work: text('job'), lines: text('quirk') ? [text('quirk')] : [], hook: text('hook') }
    : lookRows(k, state, n)
  const rows: Row[] = []
  for (const fd of NPC_DESC_FIELDS) {
    const v = mapped[fd.id]
    if (v !== undefined && (typeof v === 'string' ? v.trim() !== '' : v.length > 0)) rows.push([fd.id, v])
  }
  return rows
}

/** 沒有 flavor 的生成人：外觀（外貌句子，沒有就是身材帶與身體細節）＋屬性一行；有外貌句子的另有穿著。 */
function lookRows(k: Kernel, state: GameState, n: Npc): Record<string, string> {
  const t = npcLookText(k, state, n)
  return { appearance: [t.body !== '' ? t.body : lookLine(n), attrsLine(n)].filter((x) => x !== '').join(''), ...(t.outfit !== '' ? { outfit: t.outfit } : {}) }
}

/** 這個人給 AI 看的描述；不是 npcs 管的人是 null。 */
export function describeNpc(k: Kernel, state: GameState, id: string): DescText | null {
  const n = npcOf(k, state, id)
  if (!n) return null
  const fixed = k.content.has(NPC_KIND, id)
  const rows = fixed ? fixedRows(k, state, id, n) : genRows(k, state, id, n)
  // 有自己的裝備紀錄（ext.gear：進名冊給的衣物、玩家穿脫過）的人，穿的是真的：現在穿著由外殼的主角與夥伴描述（pc）照裝備狀態寫，
  // 這裡的「穿著」（內容寫死的、或這一週隨機的一套）會和它對不上（脫掉上衣之後還寫領口與袖口；0gz①），不送
  const worn = isRecord(state.actors[id]?.ext.gear)
  return { name: state.actors[id]?.name ?? n.name, fields: worn ? rows.filter(([f]) => f !== 'outfit') : rows }
}

export function installDescribe(k: Kernel): void {
  k.prompts.desc.define({
    kind: NPC_DESC_KIND, name: '人物', owner: OWNER, role: 'person', rank: 20, fields: NPC_DESC_FIELDS,
    read: (state, id) => describeNpc(k, state, id),
    links: (state, id) => {
      const faction = npcOf(k, state, id)?.faction
      return isText(faction) ? [{ kind: 'faction', id: faction }] : []
    },
  })
}
