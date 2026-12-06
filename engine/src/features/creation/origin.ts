// L6 功能 creation：出身記下的「前公司」與「出身的中間人」（M7-small-15；CHARACTER 第 2 節；DOC-Q2 Q-1；dev/adr/0070）。
//
// 存檔：放進主角時 actor.ext.origin 多兩個選填的字（沒有就不寫）：
//   corp   前公司的勢力 id。出身好感給的那一家勢力是企業（faction.class 是 corp）才有：企業出身是十二家選一，選的那一家就是；其他出身的好感給街頭勢力，沒有。
//   fixer  出身的中間人（第一個中間人）的 fixer id。來自出身資料的選填欄位 fixer（出身 → 中間人是內容，不寫死在程式裡）；資料沒寫就沒有。
// 讀的人：
//   條件 origin { id?, corp?, fixer? }：id 是出身的 id；corp 寫 true 是「有前公司」（企業出身），寫勢力 id 是「前公司是那一家」；fixer 寫 true 是「有出身的中間人」，寫 fixer id 是「是那一位」。
//        id、corp、fixer 至少寫一個，寫了的都要對上；看主角（ctx.actor 沒給就是主角），別人沒有這些記號、不成立。
//   屬性代號 $pc.corp、$pc.fixer、$pc.fixer_npc（事件；導演問掛點 director.role，這裡只替主角答）：效果寫 hostility { key: $pc.corp }、affinity { key: $pc.fixer_npc }，
//        換不到（沒有前公司、沒有中間人）的那一筆照導演的規則整筆略過。fixer_npc 是那位中間人的 NPC id（查 fixer 內容的 npc 欄）。
// 不立旗標：旗標的名字帶著值（origin:corp:hizakura），讀的人得先知道值是什麼，寫不成「前公司的好感 +3」；ext.origin 本來就放著 id 與 favor，多兩個字最貼。

import type { Condition, ContentEntry, FactionEntry, GameState, Kernel, OriginEntry } from '../../core'
import { isRecord } from '../../core'

const OWNER = 'creation'
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 出身資料多出來的一欄：第一個中間人的 fixer id（核心的 OriginEntry 沒有這一欄，這裡用交集型別讀，和 lewd 讀 tendency、fame 同一個做法）。 */
export type OriginWithFixer = OriginEntry & { fixer?: unknown }

/** ext.origin 的兩個記號。 */
export interface OriginMarks { corp?: string; fixer?: string }

/** 建角時要記的：前公司（好感給的勢力是企業才有）、中間人（出身資料有寫才有）。favor 是已經選定的勢力 id。 */
export function originMarks(k: Pick<Kernel, 'content'>, origin: OriginWithFixer, favor: string): OriginMarks {
  const corp = k.content.get<FactionEntry>('faction', favor)?.class === 'corp' ? favor : undefined
  const fixer = isText(origin.fixer) ? origin.fixer : undefined
  return { ...(corp !== undefined ? { corp } : {}), ...(fixer !== undefined ? { fixer } : {}) }
}

/** 一個人身上記著的出身（ext.origin）；不是主角、沒有就是 undefined。 */
function originOf(state: Pick<GameState, 'actors'>, who: string | undefined | null): Record<string, unknown> | undefined {
  if (who === undefined || who === null || !Object.hasOwn(state.actors, who)) return undefined
  const o = state.actors[who]!.ext.origin
  return isRecord(o) ? o : undefined
}

/** 主角的前公司（勢力 id）與出身的中間人（fixer id）；沒有的不給。 */
export function pcOriginMarks(state: Pick<GameState, 'actors' | 'pc'>): OriginMarks {
  const o = originOf(state, state.pc)
  if (!o) return {}
  return { ...(isText(o.corp) ? { corp: o.corp } : {}), ...(isText(o.fixer) ? { fixer: o.fixer } : {}) }
}

/** ready 的檢查（擋載入）：出身寫了 fixer，要是不空的文字。 */
export function originFixerProblems(k: Pick<Kernel, 'content'>): string[] {
  return k.content.list<OriginWithFixer>('origin').filter((o) => o.fixer !== undefined && !isText(o.fixer)).map((o) => `origin/${o.id}：fixer 要是中間人（fixer）的 id`)
}

/**
 * 警告（Feature.warnings，不擋載入）：出身的 fixer 在內容裡查不到那位中間人。內容裡沒有任何中間人時不查（只有建角功能、或測試自帶的小包不帶中間人）。
 * 只警告不擋：出身是 engine/data 的暫定資料（舊的轉進總包），帶中間人的內容常常是別的包；查不到時條件 origin { fixer } 照舊比 id、$pc.fixer_npc 換不到。
 */
export function originFixerWarnings(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('fixer') || k.content.list('fixer').length === 0) return []
  return k.content.list<OriginWithFixer>('origin').filter((o) => isText(o.fixer) && !k.content.has('fixer', o.fixer)).map((o) => `origin/${o.id}：fixer 引用了不存在的中間人 ${o.fixer as string}`)
}

interface OriginCondition extends Condition { id?: string; corp?: true | string; fixer?: true | string }
const FIELDS = ['id', 'corp', 'fixer']

export function installOrigin(k: Kernel): void {
  const nameOf = (kind: string, id: string): string => {
    const e = k.content.hasKind(kind) ? k.content.get<ContentEntry & { name?: unknown; short?: unknown }>(kind, id) : undefined
    return typeof e?.short === 'string' && e.short !== '' ? e.short : typeof e?.name === 'string' && e.name !== '' ? e.name : id
  }

  // 條件 origin { id?, corp?, fixer? }（M7-small-15）：主角的出身。看 ext.origin，不問別的功能。
  k.conditions.register<OriginCondition>({
    kind: 'origin', owner: OWNER,
    validate(raw) {
      const p: string[] = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !FIELDS.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${FIELDS.join('、')}）`)
      if (raw.id !== undefined && !isText(raw.id)) p.push('id 要是出身的 id')
      if (raw.corp !== undefined && raw.corp !== true && !isText(raw.corp)) p.push('corp 要是 true（有前公司），或前公司的勢力 id')
      if (raw.fixer !== undefined && raw.fixer !== true && !isText(raw.fixer)) p.push('fixer 要是 true（有出身的中間人），或中間人的 fixer id')
      if (raw.id === undefined && raw.corp === undefined && raw.fixer === undefined) p.push('id、corp 與 fixer 至少寫一個')
      return p
    },
    test(c, ctx) {
      const o = originOf(ctx.state, ctx.actor ?? ctx.state.pc)
      if (!o) return false
      if (c.id !== undefined && o.id !== c.id) return false
      if (c.corp !== undefined && (c.corp === true ? !isText(o.corp) : o.corp !== c.corp)) return false
      if (c.fixer !== undefined && (c.fixer === true ? !isText(o.fixer) : o.fixer !== c.fixer)) return false
      return true
    },
    describe(c) {
      const bits: string[] = []
      if (c.id !== undefined) bits.push(`出身要是${nameOf('origin', c.id)}`)
      if (c.corp !== undefined) bits.push(c.corp === true ? '要是企業出身（有前公司）' : `前公司要是${nameOf('faction', c.corp)}`)
      if (c.fixer !== undefined) bits.push(c.fixer === true ? '要有出身的中間人' : `出身的中間人要是${nameOf('fixer', c.fixer)}`)
      return bits.join('，')
    },
  })

  // 屬性代號 $pc.corp、$pc.fixer、$pc.fixer_npc（掛點 director.role 由導演宣告，這裡只認名字與格式；只替主角答，NPC 的由 npcs 答）。處理函式只讀。
  k.hooks.on('director.role', OWNER, ({ state, actor }) => {
    if (state.pc === null || actor !== state.pc) return undefined
    const m = pcOriginMarks(state)
    const npc = m.fixer !== undefined && k.content.hasKind('fixer') ? k.content.get<ContentEntry & { npc?: unknown }>('fixer', m.fixer)?.npc : undefined
    const out: Record<string, string> = { ...(m.corp !== undefined ? { corp: m.corp } : {}), ...(m.fixer !== undefined ? { fixer: m.fixer } : {}), ...(isText(npc) ? { fixer_npc: npc } : {}) }
    return Object.keys(out).length > 0 ? out : undefined
  })
}
