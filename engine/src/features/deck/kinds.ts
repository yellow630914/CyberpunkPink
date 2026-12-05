// L6 功能 deck：內容種類 deck（甲板，暫定的成品格式）、construct（構裝，DATA 7.3 節）、skin（DATA 7.4 節，引擎只讀 name）、deck_rule（規則的數字，可以被後載入的包取代）。
// construct、skin 是背包種類（bag；M7-engine-D）；甲板要 data.uid，不是。

import type { Kernel } from '../../core'
import type { ConstructEntry, DeckEntry, SkinEntry } from './model'
import { CONSTRUCT_KIND, DECK_KIND, OWNER, RULE_KIND, SKIN_KIND, constructProblems, deckProblems, ruleProblems, skinProblems } from './model'
import { skinStyleOf } from './skin'

/** 空白 SKIN 的風格（DATA 7.4 節：自己定），不是風格表的一筆。 */
const CUSTOM_STYLE = 'custom'

export function installKinds(k: Kernel): void {
  k.content.defineKind<DeckEntry>({ kind: DECK_KIND, owner: OWNER, validate: deckProblems })
  k.content.defineKind<ConstructEntry>({
    kind: CONSTRUCT_KIND, owner: OWNER,
    validate: (e) => constructProblems(k, e),
    // 背包種類（M7-engine-D）：構裝與 SKIN 在背包裡照 id 成疊放（裝進甲板時用 countItem 數），效果 item 給得出
    bag: true,
    refs: (e) => {
      if (e.class === 'weapon' && e.archetype) return [['weapon_class', e.archetype]]
      // 構裝體的武器：寫 id 的指到一件武器構裝，內嵌的有原型就指到 weapon_class
      if (e.class === 'body' && typeof e.weapon === 'string') return [[CONSTRUCT_KIND, e.weapon]]
      if (e.class === 'body' && typeof e.weapon === 'object' && e.weapon && typeof e.weapon.archetype === 'string') return [['weapon_class', e.weapon.archetype]]
      return []
    },
  })
  k.content.defineKind<SkinEntry>({
    kind: SKIN_KIND, owner: OWNER, validate: skinProblems, bag: true,
    // 寫到的風格（M7-small-7；核心的載入檢查對風格表，查不到只警告）：style 字串或 { tag, value }；空白 SKIN 的 custom 不是風格，不算
    styles: (e) => {
      const st = skinStyleOf(e)
      return st && st.tag !== CUSTOM_STYLE ? [[typeof e.style === 'string' ? 'style' : 'style.tag', st.tag]] : []
    },
  })
  k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
}
