// L6 功能 npcs：固定 NPC 的描述（M6-npc-rel；DATA 第 4 節 npc_desc；dev/adr/0021 W49）。
// 效果 npc_desc { npc, field: appearance／outfit／personality, op: replace／append, text }（ai: false：只有內建的事件與任務能改人物）：
//   replace 把那一段整個換成 text 並清掉之前的 append；append 接在後面（依序累加）。只對固定 NPC（內容 npc 裡有的）；不改傾向、數值、旗標。
// 狀態 state.ext.npcs.desc[npc][field] = { base?, add[] }：base 沒寫就是內容（設計書）那一筆 npc 的同名欄位（appearance、outfit、personality）原文；
// npcDescOf 回傳三段合併後的文字（base ?? 內容原文，後面依序接 add）。改的是這個存檔裡的人，不改內容、不影響別的存檔。
// 變更 npcs.desc { npc, field, mode: replace／append, text }。

import type { Change, Effect, GameState, Kernel } from '../../core'
import { clone, isRecord } from '../../core'
import type { DescField, DescPart } from './model'
import { DESC_FIELDS, NPC_KIND, ensureNpcs, readNpcs } from './model'

/** 一段描述最長幾個字（防呆；設計書的一段一般一兩百字）。 */
export const DESC_TEXT_MAX = 600

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const own = (o: object, key: string): boolean => Object.hasOwn(o, key)
const isField = (v: unknown): v is DescField => (DESC_FIELDS as readonly unknown[]).includes(v)

export type DescView = Record<DescField, string>

/** 三段描述的名稱（變更與效果的摘要共用；待修 0al）。 */
const DESC_FIELD_LABEL: Record<DescField, string> = { appearance: '外觀', outfit: '穿著', personality: '性格' }

/** 這個人的名字：存檔裡的角色先、再內容的 npc，查不到退回 id。 */
const npcName = (k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, id: string): string => state.actors[id]?.name ?? String(k.content.get(NPC_KIND, id)?.name ?? id)

/** 是固定 NPC（內容 npc 裡有）。 */
export const isFixed = (k: Pick<Kernel, 'content'>, id: string): boolean => k.content.has(NPC_KIND, id)

/** 內容裡那一筆 npc 的原文（沒寫是空字串）。 */
function sourceText(k: Pick<Kernel, 'content'>, id: string, field: DescField): string {
  const v = k.content.get(NPC_KIND, id)?.[field]
  return typeof v === 'string' ? v : ''
}

/** 這個人三段描述現在的文字：base ?? 內容原文，後面依序接 add。不是固定 NPC 回傳 null。 */
export function npcDescOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext'>, npc: string): DescView | null {
  if (!isFixed(k, npc)) return null
  const mine = readNpcs(state).desc?.[npc]
  const part = (field: DescField): string => {
    const p: DescPart | undefined = mine && own(mine, field) ? mine[field] : undefined
    return `${p?.base ?? sourceText(k, npc, field)}${(p?.add ?? []).join('')}`
  }
  return { appearance: part('appearance'), outfit: part('outfit'), personality: part('personality') }
}

interface DescEffect extends Effect { npc: string; field: DescField; op: 'replace' | 'append'; text: string }
const FIELDS = ['npc', 'field', 'op', 'text']

export function installDesc(k: Kernel): void {
  k.changes.register<Change & { npc: string; field: DescField; mode: 'replace' | 'append'; text: string }>({
    op: 'npcs.desc', owner: 'npcs',
    validate: (_s, c) => [
      ...(isText(c.npc) && isFixed(k, c.npc) ? [] : [`${String(c.npc)} 不是固定 NPC，沒有可以改的描述`]),
      ...(isField(c.field) ? [] : [`field 只能是 ${DESC_FIELDS.join('、')}`]),
      ...(c.mode === 'replace' || c.mode === 'append' ? [] : ['mode 要是 replace 或 append']),
      ...(isText(c.text) && c.text.length <= DESC_TEXT_MAX ? [] : [`text 要是 ${DESC_TEXT_MAX} 字以內的非空字串`]),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      const all = (s.desc ??= {})
      const mine = (all[c.npc] ??= {})
      if (c.mode === 'replace') mine[c.field] = { base: c.text, add: [] }
      else {
        const part = (mine[c.field] ??= { add: [] })
        part.add.push(c.text)
      }
    },
    describe: (c, s) => `${npcName(k, s, c.npc)} 的描述改了（${DESC_FIELD_LABEL[c.field] ?? c.field}）`,
  })

  k.effects.register<DescEffect>({
    kind: 'npc_desc', owner: 'npcs', ai: false,
    validate(raw) {
      const p: string[] = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !FIELDS.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${FIELDS.join('、')}）`)
      if (!isText(raw.npc)) p.push('npc 要是固定 NPC 的 id')
      if (!isField(raw.field)) p.push(`field 要是 ${DESC_FIELDS.join('、')}`)
      if (raw.op !== 'replace' && raw.op !== 'append') p.push("op 要是 'replace' 或 'append'")
      if (!isText(raw.text)) p.push('text 要是非空的字串')
      else if (raw.text.length > DESC_TEXT_MAX) p.push(`text 最多 ${DESC_TEXT_MAX} 字`)
      return p
    },
    // 不是固定 NPC：整筆落空（改人物描述只對設計書裡有名字的人）
    clamp: (e, ctx) => (ctx.content.has(NPC_KIND, e.npc)
      ? { effect: e }
      : { effect: null, note: { from: e.npc, to: null, limit: 'npc_desc', notice: `${ctx.state.actors[e.npc]?.name ?? '這個人'}不是固定的人物，描述沒有改。` } }),
    toChanges: (e): Change[] => [{ op: 'npcs.desc', npc: e.npc, field: e.field, mode: e.op, text: e.text }],
    describe(e, ctx) {
      const name = npcName(k, ctx.state, e.npc)
      const label = DESC_FIELD_LABEL[e.field]
      return `${name}的${label}${e.op === 'replace' ? '換了' : '多了一筆'}：${e.text}`
    },
  })
}

/** 測試與畫面用：整份描述的複製（沒改過是空的）。 */
export const descState = (state: Pick<GameState, 'ext'>, npc: string): Partial<Record<DescField, DescPart>> => {
  const d = readNpcs(state).desc
  return d && isRecord(d[npc]) ? (clone(d[npc]) as Partial<Record<DescField, DescPart>>) : {}
}
