// L6 功能 media 的擅自發布（M7-post-media；dev/adr/0026 第六節，暫定；MEDIA 13.1 節；NPC_SYSTEM 7.3、10.4 節）。
// 取得素材的那一刻已經在紀錄、素材、片上記下「誰沒有同意」（unconsented；record.ts 的 unconsentedOf）。發布（media.spend 的 how 是 post、upload）時在這裡判定：
//   打碼、類型不算、沒有親密度量表 → 沒有人；其餘取 unconsented 裡主角認識的人，一個一個看：親密度到 consent.min 或願意上鏡的原諒（forgiven）、
//   這件料已經對他扣過的不再算（done）、其他的扣親密度，名冊上的再扣忠誠（charged）。
// 扣分是內建的效果（不受發文的 −49 限制）；「已經算過」記在 media.charge（ops.ts）。社交那一半（語氣那一筆、每日上限、閒話）不在這裡。

import type { Change, GameState, Kernel } from '../../core'
import { effectCtx, meterOf, willingOnCamera } from '../../core'
import type { Effect } from '../../core'
import type { Clip, ConsentAnswer, Footage } from './model'
import { isText, mediaRules, readMedia } from './model'

const kindOn = (k: Kernel, kind: string): boolean => k.conditions.kinds().includes(kind)

const ctxOf = (k: Kernel, state: GameState) => ({ state, stats: k.stats, timeRules: k.timeRules })

/** 名字：存檔裡角色的 name、npc 內容的 name，都沒有照 id。 */
function nameOf(k: Kernel, state: GameState, who: string): string {
  const a = Object.hasOwn(state.actors, who) ? state.actors[who]?.name : undefined
  if (isText(a)) return a
  const n = k.content.hasKind('npc') ? k.content.get('npc', who)?.name : undefined
  return isText(n) ? n : who
}

const empty = (): ConsentAnswer => ({ charged: [], forgiven: [], done: [] })

/** 這件料（素材或片）對這個人是不是已經扣過：素材看自己的 charged；片看自己的，或還在庫裡而且 unconsented 有他的每一段來源（至少一段）都記了他。 */
function chargedAlready(item: Footage | Clip, who: string, sources: Footage[]): boolean {
  if ((item.charged ?? []).includes(who)) return true
  if (!('from' in item)) return false
  return sources.length > 0 && sources.every((f) => (f.charged ?? []).includes(who))
}

/**
 * 發布這件料要不要扣誰：how 不是規則表 consent.hows 的用法回 null（回答裡不放 consent）。
 * answer 是三份清單（照 unconsented 的順序），changes 是這一次的扣分（內建的效果）與 media.charge。
 */
export function consentCheck(k: Kernel, state: GameState, item: Footage | Clip, o: { how?: string; blur?: boolean }): { answer: ConsentAnswer; changes: Change[] } | null {
  const rules = mediaRules(k).consent
  if (o.how === undefined || !rules.hows.includes(o.how)) return null
  const none = { answer: empty(), changes: [] as Change[] }
  const types = 'from' in item ? item.types : [item.type]
  if (o.blur === true || !types.some((t) => rules.types.includes(t)) || !k.meters.has('affinity')) return none

  const m = readMedia(state)
  const unconsented = item.unconsented ?? []
  // 片的來源：還在庫裡、而且這個人沒有同意的那幾段（扣過之後記號也寫在它們上面）
  const sourcesOf = (who: string): Footage[] => ('from' in item ? item.from.flatMap((id) => { const f = m.footage[id]; return f && (f.unconsented ?? []).includes(who) ? [f] : [] }) : [])
  const knows = (who: string): boolean => kindOn(k, 'knows') && k.conditions.test({ kind: 'knows', npc: who }, ctxOf(k, state))
  const answer = empty()
  for (const who of unconsented) {
    if (!knows(who)) continue
    const name = nameOf(k, state, who)
    if (meterOf(k, state, 'affinity', who) >= rules.min) { answer.forgiven.push({ who, name, why: 'affinity' }); continue }
    if (willingOnCamera(k, state, who)) { answer.forgiven.push({ who, name, why: 'willing' }); continue }
    if (chargedAlready(item, who, sourcesOf(who))) { answer.done.push({ who, name }); continue }
    answer.charged.push({ who, name, roster: kindOn(k, 'in_roster') && k.conditions.test({ kind: 'in_roster', who }, ctxOf(k, state)) })
  }
  if (answer.charged.length === 0) return { answer, changes: [] }

  const fx: Effect[] = []
  const loyal = k.meters.has('loyalty')
  for (const c of answer.charged) {
    fx.push({ kind: 'affinity', key: c.who, amount: rules.affinity })
    if (c.roster && loyal) fx.push({ kind: 'loyalty', key: c.who, amount: rules.loyalty })
  }
  const res = k.effects.resolve(fx, effectCtx(k, state, { source: 'builtin' }))
  const marks: Change[] = answer.charged.map((c) => ({ op: 'media.charge', refs: [item.id, ...sourcesOf(c.who).map((f) => f.id)], who: c.who }))
  return { answer, changes: [...res.changes, ...marks] }
}
