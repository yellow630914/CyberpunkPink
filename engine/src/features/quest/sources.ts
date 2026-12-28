// L6 功能 quest：「你沒有甲板」「沒有裝武器構裝」後面接哪裡買（v0.1.8 G4；待修清單「沒有甲板不知道去哪買」）。
// 只讀內容（shop、shop_type、district、block、blueprint、construct），不寫死店名、不 import 別的功能（和 mech/sources.ts 同一種查法）；
// 內容沒有這幾種、沒有店固定賣，就是空字串，呼叫的人照舊只寫原因。

import type { ActorId, ContentEntry, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

type Cx = Pick<Kernel, 'content'>
interface ShopLike extends ContentEntry { name?: string; type?: string; district?: string; block?: string; brand?: unknown; requires?: unknown; fixed_products?: string[]; fixed_constructs?: string[] }

const isDeck = (k: Cx, id: string): boolean => k.content.hasKind('blueprint') && k.content.get<ContentEntry & { deck?: unknown }>('blueprint', id)?.deck !== undefined
const isWeapon = (k: Cx, id: string): boolean => k.content.hasKind('construct') && k.content.get<ContentEntry & { class?: unknown }>('construct', id)?.class === 'weapon'

const nameIn = (k: Cx, kind: string, id: string | undefined): string => (id && k.content.hasKind(kind) ? (k.content.get<ContentEntry & { name?: string }>(kind, id)?.name ?? '') : '')

/** 第一間誰都進得去、貨架上固定有這一種的店：「櫻町電器街的二手甲板行」。黑市、掛牌子的直營、要好感才進得去的不算。 */
function shopOf(k: Cx, sells: (s: ShopLike) => boolean): string | null {
  if (!k.content.hasKind('shop')) return null
  const s = k.content.list<ShopLike>('shop').find((x) => x.block !== undefined && x.brand === undefined && x.requires === undefined && sells(x)
    && !(x.type !== undefined && k.content.hasKind('shop_type') && k.content.get<ContentEntry & { black?: boolean }>('shop_type', x.type)?.black === true))
  return s ? `${nameIn(k, 'district', s.district)}${nameIn(k, 'block', s.block)}的${s.name ?? s.id}` : null
}

/** 這個人裝著、還在休養的甲板還要多久（「3 小時」；掛點 deck.source 的回答，只認格式）；沒有是 null。 */
export function deckRest(k: Kernel, state: GameState, actor: ActorId): string | null {
  const src = (k.hooks.run.bind(k.hooks) as unknown as (name: string, payload: unknown) => Array<{ result: unknown }>)('deck.source', { state, actor })[0]?.result
  const left = isRecord(src) && src.ready === false && typeof src.left === 'number' ? src.left : 0
  return left <= 0 ? null : left >= 60 ? `${Math.ceil(left / 60)} 小時` : `${left} 分鐘`
}

const tip = (what: string, where: string | null): string => (where === null ? '' : `${what}在${where}買得到。`)

/** 沒有甲板的人去哪買；背包裡已經有一副（還沒裝上）時不寫。 */
export const deckTip = (k: Cx, state: GameState): string => (state.inventory.some((s) => isDeck(k, s.id)) ? '' : tip('甲板', shopOf(k, (s) => (s.fixed_products ?? []).some((id) => isDeck(k, id)))))

/** 條件 has_deck（要有甲板才做得了的任務點）沒成立的說明句；以前沒有說明句，玩家只看到做不了。 */
export function deckNeed(k: Kernel, state: GameState): string {
  const rest = state.pc ? deckRest(k, state, state.pc) : null
  if (rest !== null) return `甲板還在休養，還要 ${rest}`
  const where = deckTip(k, state).replace(/^甲板|。$/g, '')
  return `要有甲板${where ? `（${where}）` : ''}`
}

/** 甲板上沒有武器構裝的人去哪買；背包裡已經有一件（還沒裝上）時不寫。 */
export const weaponTip = (k: Cx, state: GameState): string => (state.inventory.some((s) => isWeapon(k, s.id)) ? '' : tip('武器構裝', shopOf(k, (s) => (s.fixed_constructs ?? []).some((id) => isWeapon(k, id)))))
