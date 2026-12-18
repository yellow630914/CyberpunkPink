// L6 功能 deck：效果 deck_rental（{ deck: 甲板的 id | null, who? }）：給一副租來的甲板，或收回（deck 寫 null）。
// 潛艙店附的、迷宮館的比賽甲板用（M3-dive、M3-maze）。租來的蓋過自己的（state.ts 的 rawDeck）；只有內建的來源能給（ai: false）。
// 效果 deck_kit（{ ids: 構裝 id 的陣列 | null, who? }；0ct 併入的 0i1 ①）：借一套比賽版構裝（槽裡算這幾件，不看背包），或收回（ids 寫 null）。迷宮館報名時借、結算時收；只有內建的來源能給。
// 效果 deck_unslot（{ item, who? }；0km-FU2）：把一件構裝（或快駭程式）從這個人甲板的槽上拿掉（不花時間、不動背包；沒裝在槽上就不做事）。
//   別的功能用掉了背包裡的最後一件時呼叫（netrun 燒掉構裝後門鑰匙）：槽上不留一個指向背包裡沒有的東西的格子。只有內建的來源能給。

import type { Change, Effect, Kernel } from '../../core'
import { liveProblems } from '../../core'

import type { DeckEntry } from './model'
import { CONSTRUCT_KIND, DECK_KIND, OWNER, extOf, extValue, isText } from './model'

interface RentalEffect extends Effect {
  kind: 'deck_rental'
  deck: string | null
  who?: string
}

interface KitEffect extends Effect {
  kind: 'deck_kit'
  ids: string[] | null
  who?: string
}

interface ScriptUseEffect extends Effect {
  kind: 'deck_script_use'
  item: string
  qty?: number
  who?: string
}

interface UnslotEffect extends Effect {
  kind: 'deck_unslot'
  item: string
  who?: string
}

/** 效果 deck_unslot 的名字（別的功能用名字請它，不 import deck）。 */
export const UNSLOT_EFFECT = 'deck_unslot'

export function installEffects(k: Kernel): void {
  // 帶著的腳本少了幾支（M3 審查應修 8：別的功能不直接改寫 actor.ext.deck；背包的那一份由用的人自己扣）。
  // 例：後門鑰匙在內海探索中用掉了，背包扣一件，帶著的腳本從這裡扣，格式與上限由 deck 自己守
  k.effects.register<ScriptUseEffect>({
    kind: 'deck_script_use', owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (!isText(raw.item)) p.push('item 要是物品的 id')
      if (raw.qty !== undefined && !(Number.isInteger(raw.qty) && (raw.qty as number) >= 1)) p.push('qty 要是 1 以上的整數')
      // 角色在不在要看當下（只驗格式時只看格式；M7-engine-H BO10）
      if (raw.who !== undefined && !(isText(raw.who) && (ctx.formatOnly || ctx.state.actors[raw.who]))) p.push('who 要是現有角色的 id')
      p.push(...liveProblems(ctx, () => (raw.who === undefined && !ctx.state.actors[ctx.actor] ? [`沒有 ${ctx.actor} 這個角色`] : [])))
      for (const key of Object.keys(raw)) if (!['kind', 'item', 'qty', 'who', 'asked'].includes(key)) p.push(`${key} 不是這個效果的欄位`)
      return p
    },
    toChanges(e, ctx): Change[] {
      const actor = e.who ?? ctx.actor
      let left = e.qty ?? 1
      const scripts = extOf(ctx.state, actor).scripts.map((s) => ({ ...s }))
      for (const s of scripts) {
        if (s.item !== e.item || left <= 0) continue
        const cut = Math.min(left, s.qty)
        s.qty -= cut
        left -= cut
      }
      // 帶著的裡沒有這一項、或本來就不夠：不做事
      if (left === (e.qty ?? 1)) return []
      return [{ op: 'actor.ext', id: actor, key: 'deck', value: extValue(ctx.state, actor, { scripts: scripts.filter((s) => s.qty > 0) }) }]
    },
    describe: (e) => `用掉帶著的腳本：${e.item} ×${e.qty ?? 1}`,
  })

  // 槽上的一件拿掉（0km-FU2）：別的功能用掉了背包裡的最後一件（構裝後門鑰匙燒掉）時請 deck 清掉那一格，格式與上限由 deck 自己守
  k.effects.register<UnslotEffect>({
    kind: UNSLOT_EFFECT, owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (!isText(raw.item)) p.push('item 要是構裝或快駭程式的 id')
      if (raw.who !== undefined && !(isText(raw.who) && (ctx.formatOnly || ctx.state.actors[raw.who]))) p.push('who 要是現有角色的 id')
      p.push(...liveProblems(ctx, () => (raw.who === undefined && !ctx.state.actors[ctx.actor] ? [`沒有 ${ctx.actor} 這個角色`] : [])))
      for (const key of Object.keys(raw)) if (!['kind', 'item', 'who', 'asked'].includes(key)) p.push(`${key} 不是這個效果的欄位`)
      return p
    },
    toChanges(e, ctx): Change[] {
      const actor = e.who ?? ctx.actor
      const slots = extOf(ctx.state, actor).slots
      // 沒裝在槽上：不做事
      if (!slots.includes(e.item)) return []
      return [{ op: 'actor.ext', id: actor, key: 'deck', value: extValue(ctx.state, actor, { slots: slots.filter((id) => id !== e.item) }) }]
    },
    describe: (e, ctx) => `從甲板的槽上拿掉：${ctx.content.get<{ id: string; name?: string }>(CONSTRUCT_KIND, e.item)?.name ?? e.item}`,
  })

  k.effects.register<KitEffect>({
    kind: 'deck_kit', owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (raw.ids !== null && !(Array.isArray(raw.ids) && raw.ids.length >= 1 && raw.ids.every((id) => isText(id) && ctx.content.has(CONSTRUCT_KIND, id)))) p.push(`ids 要是構裝的 id（查得到的 ${CONSTRUCT_KIND}）的陣列，至少一個；或 null（收回）`)
      if (raw.who !== undefined && !(isText(raw.who) && (ctx.formatOnly || ctx.state.actors[raw.who]))) p.push('who 要是現有角色的 id')
      p.push(...liveProblems(ctx, () => (raw.who === undefined && !ctx.state.actors[ctx.actor] ? [`沒有 ${ctx.actor} 這個角色`] : [])))
      for (const key of Object.keys(raw)) if (!['kind', 'ids', 'who', 'asked'].includes(key)) p.push(`${key} 不是這個效果的欄位`)
      return p
    },
    toChanges(e, ctx): Change[] {
      const actor = e.who ?? ctx.actor
      // 沒有借的東西可以收：不做事
      if (e.ids === null && !extOf(ctx.state, actor).kit) return []
      return [{ op: 'actor.ext', id: actor, key: 'deck', value: extValue(ctx.state, actor, { kit: e.ids }) }]
    },
    describe(e, ctx) {
      if (e.ids === null) return '收回了借來的比賽版構裝'
      return `借來比賽版構裝：${e.ids.map((id) => (ctx.content.get<{ id: string; name?: string }>(CONSTRUCT_KIND, id)?.name ?? id)).join('、')}`
    },
  })

  k.effects.register<RentalEffect>({
    kind: 'deck_rental', owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (raw.deck !== null && !(isText(raw.deck) && ctx.content.has(DECK_KIND, raw.deck))) p.push(`deck 要是甲板的 id（查得到的 ${DECK_KIND}），或 null（收回）`)
      // 角色在不在要看當下（只驗格式時只看格式；M7-engine-H BO10）
      if (raw.who !== undefined && !(isText(raw.who) && (ctx.formatOnly || ctx.state.actors[raw.who]))) p.push('who 要是現有角色的 id')
      p.push(...liveProblems(ctx, () => (raw.who === undefined && !ctx.state.actors[ctx.actor] ? [`沒有 ${ctx.actor} 這個角色`] : [])))
      for (const key of Object.keys(raw)) if (!['kind', 'deck', 'who', 'asked'].includes(key)) p.push(`${key} 不是這個效果的欄位`)
      return p
    },
    toChanges(e, ctx): Change[] {
      const actor = e.who ?? ctx.actor
      // 沒有租的東西可以收：不做事
      if (e.deck === null && !extOf(ctx.state, actor).rental) return []
      return [{ op: 'actor.ext', id: actor, key: 'deck', value: extValue(ctx.state, actor, { rental: e.deck === null ? null : { deck: e.deck } }) }]
    },
    describe(e, ctx) {
      return e.deck === null ? '收回了租來的甲板' : `租用甲板：${(ctx.content.get<DeckEntry>(DECK_KIND, e.deck) ?? { name: e.deck }).name}`
    },
  })
}
