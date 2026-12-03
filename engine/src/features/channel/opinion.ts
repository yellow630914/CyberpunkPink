// L6 功能 channel 掛在輿論戰（opinion）兩個掛點上的回答（M5 收尾修正批 B044；OPINION 第 2 節與 4.3b 節的表、MEDIA 4.5、4.6 節）。
// 別的功能的掛點用字串名字掛、payload 與回答的型別在這裡自己寫一份（不 import opinion，也不重複 declare module；慣例照 features/idol/hooks.ts）；
// 沒有裝 opinion 就沒有人問，頻道照樣跑；沒有開頻道、沒有編制、沒有設備就什麼都不回。
//
//   opinion.passives  編制「製作」：編輯點 +1（不寫 actor：加在第一個座位）；
//                     編制「公關」：每場抵銷對手一次律師函或下架（兩種共用同一個次數）；
//                     自有的串流伺服器（頻道設備裡架著一件串流類；使用者 2026-12-03 裁決）：抵銷對手的第一次下架或降流（兩種共用同一個次數）。
//   opinion.open      編制「線人」：牌庫多一張基本的「料」牌（牌目錄裡 kind 是 fuel、basic > 0、花費最低的那一張；照目錄查、不寫死 id，查不到就不回）。
// 該位子的人欠薪（unpaid_weeks > 0）不回（使用者 2026-12-03 裁決：領不到薪水的位子不給輿論戰加成，和「領不到薪水的線人那一週不帶素材」一致）。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { channelOpen, readChannel } from './model'
import type { Role } from './model'

interface PassivesAsk { state: GameState }
interface OpenAsk { state: GameState }
interface OpMod { kind: string; amount?: number; what?: string[]; n?: number }
interface OpPassive { id: string; owner: string; name: string; mods: OpMod[] }
interface OpOpen { owner: string; cards: string[]; line: string }

type OnAny = (name: string, owner: string, fn: (payload: unknown) => unknown, order?: number) => void
const onAny = (k: Kernel): OnAny => (k.hooks.on as unknown as OnAny).bind(k.hooks)

/** 牌目錄的內容種類（opinion 定義；這裡只認欄位） */
const CARD_KIND = 'opinion_card'
const STREAM_CLASS = 'stream'

/** 這個位子坐著人而且領得到薪水（沒領到的位子不給輿論戰加成）。 */
const staffed = (state: GameState, role: Role): boolean => {
  const s = readChannel(state).staff[role]
  return !!s && s.unpaid_weeks === 0
}

export function passivesAnswer(_k: Kernel, ask: PassivesAsk): OpPassive[] | undefined {
  const { state } = ask
  if (!channelOpen(state)) return undefined
  const out: OpPassive[] = []
  if (staffed(state, 'producer')) out.push({ id: 'channel:producer', owner: 'channel', name: '編制：製作', mods: [{ kind: 'ep', amount: 1 }] })
  if (staffed(state, 'pr')) out.push({ id: 'channel:pr', owner: 'channel', name: '編制：公關', mods: [{ kind: 'shield', what: ['lawyer', 'takedown'], n: 1 }] })
  if (readChannel(state).gear.some((g) => g.cls === STREAM_CLASS)) {
    out.push({ id: 'channel:stream_server', owner: 'channel', name: '自有的串流伺服器', mods: [{ kind: 'shield', what: ['takedown', 'mute'], n: 1 }] })
  }
  return out.length > 0 ? out : undefined
}

/** 牌目錄裡最基本的「料」牌：kind 是 fuel、basic > 0，花費最低的一張（同花費取目錄裡排在前面的）；查不到是 null。 */
export function basicFuelCard(k: Kernel): { id: string; name: string } | null {
  if (!k.content.hasKind(CARD_KIND)) return null
  const cards = k.content.list<{ id: string; name?: unknown; kind?: unknown; cost?: unknown; basic?: unknown }>(CARD_KIND)
    .filter((c) => c.kind === 'fuel' && typeof c.basic === 'number' && c.basic > 0 && typeof c.cost === 'number')
  if (cards.length === 0) return null
  const best = cards.reduce((a, b) => ((b.cost as number) < (a.cost as number) ? b : a))
  return { id: best.id, name: typeof best.name === 'string' && best.name !== '' ? best.name : best.id }
}

export function openAnswer(k: Kernel, ask: OpenAsk): OpOpen[] | undefined {
  const { state } = ask
  if (!channelOpen(state) || !staffed(state, 'source')) return undefined
  const card = basicFuelCard(k)
  if (!card) return undefined
  return [{ owner: 'channel:source', cards: [card.id], line: `線人遞來一份料：牌庫多了一張「${card.name}」。` }]
}

export function installOpinionHooks(k: Kernel, owner: string): void {
  const on = onAny(k)
  on('opinion.passives', owner, (p) => (isRecord(p) ? passivesAnswer(k, p as unknown as PassivesAsk) : undefined))
  on('opinion.open', owner, (p) => (isRecord(p) ? openAnswer(k, p as unknown as OpenAsk) : undefined))
}
