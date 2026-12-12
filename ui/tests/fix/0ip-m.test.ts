// 0ip-M（batch10 返工：其他）畫面端：觸覺皮膚的效果重複列、M2 義腿的「重量 +1」、成人道具價差行、暖流後持續效果欄的說法、
// 副本中的委託頁入口與「任務等待中」小卡、標題畫面「繼續」與右邊的說法、快速開始的說明。
// 新不變式（待編號）見 dev/work/0ip-m.md 第三節；每條的測試標題開頭寫「0ip-M 不變式 N」。
import { describe, expect, it } from 'vitest'
import { partStatEffects } from '@engine/src'
import type { PassiveEffect } from '@engine/src'
import { mergedEffectLines, withPartStatEffects, withTraitEffects } from '../../src/lib/itemInfo'
import type { ItemInfo } from '../../src/lib/itemInfo'
import { HIDDEN_STAT_KEYS, statDiff, statLines } from '../../src/lib/craftView'
import { partStatRows } from '../../src/lib/partsView'
import { routesLine } from '../../src/lib/price'
import adultSrc from '../../src/screens/AdultSceneScreen.vue?raw'
import headerSrc from '../../src/components/commission/RunHeader.vue?raw'
import questSrc from '../../src/dialogs/QuestDialog.vue?raw'
import titleSrc from '../../src/screens/TitleScreen.vue?raw'
import saveSrc from '../../src/dialogs/SaveDialog.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'

const NAMES = {
  attr: (a: string) => ({ body: '體格', reflex: '反應' } as Record<string, string>)[a] ?? a,
  skill: (s: string) => ({ investigate: '調查', streetwise: '街頭直覺', negotiate: '交涉', seduce: '誘惑' } as Record<string, string>)[s] ?? s,
}
const BASE: ItemInfo = { kind: 'blueprint', name: '觸覺皮膚', desc: '', typeName: '義體', grade: 3, rows: [], tags: [], effects: [], actions: [], extras: [], uses: [], isBridge: false, plain: true }

/** 觸覺皮膚・全糖的樣子：設計圖自己寫感知 +2、誘惑 +1、感載 +25；零件換來感知 +2（best）、感載 +10、社交親和 +4（best） */
const FX: PassiveEffect[] = [
  { check: { skills: ['investigate', 'streetwise'], tags: ['perception'] }, amount: 2 },
  { check: { skills: ['seduce'] }, amount: 1 },
  { mod: 'load_taken_pct', amount: 25 },
]
const PARTS = (): PassiveEffect[] => partStatEffects({ stats: { check_perception: 2, load_hurt_mult: 0.1 }, affinity: { social: 2 } })

describe('0ip-M 不變式 A：同一件事在設計圖與零件各寫一筆，一直生效只列一行、寫總數與組成', () => {
  it('感知類 +2 與零件的感知類 +2 合成 +4；感載 +25 與 +10 合成 +35；兩邊都有的行標出組成，帶 best 的註明零件那份只算最高的一件', () => {
    const lines = mergedEffectLines(FX, PARTS(), NAMES)
    const perception = lines.filter((l) => l.startsWith('感知類'))
    expect(perception).toHaveLength(1)
    expect(perception[0]).toContain('+4')
    expect(perception[0]).toContain('設計圖 +2')
    expect(perception[0]).toContain('零件 +2')
    expect(perception[0]).toContain('同類只算最高的一件')
    const load = lines.filter((l) => l.includes('感載'))
    expect(load).toHaveLength(1)
    expect(load[0]).toContain('+35')
    expect(load[0]).toContain('設計圖 +25')
    expect(load[0]).toContain('零件 +10')
    // 沒有同一件事的行不合併，但兩邊都有效果時標出是設計圖還是零件的
    expect(lines.some((l) => l.startsWith('設計圖：') && l.includes('誘惑'))).toBe(true)
    // 同一件事不再各列一行
    expect(new Set(lines).size).toBe(lines.length)
  })

  it('同一個 best 的兩筆（兩個零件的體格類）只算最大的一筆；負值每筆都算；總數是 0 的不列', () => {
    const e = (amount: number, best?: string): PassiveEffect => ({ attr: 'body', amount, ...(best ? { best } : {}) })
    expect(mergedEffectLines([], [e(2, 'a'), e(4, 'a')], NAMES)).toEqual(['體格 +4（零件的部分同類只算最高的一件）'])
    expect(mergedEffectLines([], [e(2, 'a'), e(-1, 'a')], NAMES)[0]).toContain('+1')
    expect(mergedEffectLines([e(2)], [e(-2)], NAMES)).toEqual([])
  })

  it('只有一邊有效果時不加標籤；帶 if 的條件不和不帶的混在一起', () => {
    expect(mergedEffectLines(FX, [], NAMES).some((l) => l.startsWith('設計圖：'))).toBe(false)
    const withIf = mergedEffectLines([{ attr: 'body', amount: 1 }], [{ attr: 'body', amount: 1, if: [{ kind: 'flag', key: 'x' } as never] }], NAMES)
    expect(withIf).toHaveLength(2)
  })

  it('withPartStatEffects 照設計圖的 fx 重排；再套一次、再接特性的行也不重複', () => {
    const info: ItemInfo = { ...BASE, fx: FX, effects: ['x'] }
    const got = withPartStatEffects(info, PARTS(), NAMES)
    expect(got.effects.filter((l) => l.startsWith('感知類'))).toHaveLength(1)
    expect(got.plain).toBe(false)
    const twice = withPartStatEffects(got, PARTS(), NAMES)
    expect(twice.effects).toEqual(got.effects)
    const withTrait = withTraitEffects(got, [{ stat: 'rec_grade', amount: 3 }], NAMES)
    expect(withTrait.effects.slice(-1)[0]).toContain('錄影等級')
    expect(withPartStatEffects(withTrait, PARTS(), NAMES).effects).toEqual(withTrait.effects)
    // 沒有 fx 的（零件、物品，舊測試的底）照舊接在後面
    const plain = withPartStatEffects(BASE, PARTS(), NAMES)
    expect(plain.effects.length).toBe(PARTS().length)
  })
})

describe('0ip-M 不變式 B：引擎不讀的記帳鍵 weight 不當數值列給玩家看（背包的「重量 +1」）', () => {
  it('成品的數值標籤、零件的屬性列、換零件的前後對照都不列 weight；實際的護甲等照列', () => {
    expect(HIDDEN_STAT_KEYS).toContain('weight')
    expect(statLines({ armor: 1, weight: 1, carry: 1 }).map((l) => l.key)).toEqual(['armor', 'carry'])
    expect(partStatRows({ stats: { check_body: 2, weight: 1 }, affinity: {} }).map((r) => r.key)).toEqual(['check_body'])
    expect(statDiff({ weight: 0, armor: 1 }, { weight: 1, armor: 2 }).map((r) => r.key)).toEqual(['armor'])
  })
})

describe('0ip-M 不變式 C：價差一行不把一樣的兩個數字寫成「最便宜」與「賣最好」', () => {
  const name = (id: string) => ({ oldport: '舊港', glass: '玻璃岸' } as Record<string, string>)[id] ?? id
  const best = (buy: number, sell: number) => ({ categoryName: '成人道具', best: { buy: { district: 'oldport', price: buy }, sell: { district: 'glass', price: sell }, margin: sell - buy } })
  it('差價大於 0：寫最便宜與賣最好；等於 0：寫沒有價差；小於 0：寫搬去賣是虧的', () => {
    const up = routesLine(best(70, 120), name)!
    expect(up).toContain('舊港最便宜（70）')
    expect(up).toContain('玻璃岸賣最好（120）')
    const even = routesLine(best(70, 70), name)!
    expect(even).not.toMatch(/最便宜.*賣最好/)
    expect(even).toContain('賺不到差價')
    expect(routesLine(best(100, 40), name)!).toContain('虧')
    expect(routesLine({ categoryName: 'x', best: null }, name)).toBeNull()
  })
  it('商店畫面用它寫那一行', () => {
    expect(shopSrc).toContain('routesLine(routes.value, districtName)')
    expect(shopSrc).toContain('routesText')
  })
})

describe('0ip-M 不變式 D：成人場景已經碰到彼此、還沒有持續效果（連接）時，說法不再叫你「碰到對方」', () => {
  it('持續效果欄與連接欄，碰到之前寫先碰到對方，碰到之後寫要把部位接起來', () => {
    expect(adultSrc).toMatch(/data-no-effects>\{\{ v\.contact === false \? '還沒有持續效果：先用撫摸/)
    expect(adultSrc).toContain('已經碰到彼此了，不過還沒有持續效果')
    expect(adultSrc).toMatch(/data-no-links>\{\{ v\.contact === false \? '還沒有連接：先用撫摸/)
    expect(adultSrc).toContain('已經碰到彼此了，不過還沒有連接')
  })
})

describe('0ip-M 不變式 E：副本進行中，副本抬頭有「委託頁」入口；「任務進行中」小卡不轉圈、副本模式的主畫面不放', () => {
  it('副本抬頭多一個通往 /commission 的鈕', () => {
    expect(headerSrc).toContain('data-run-to-commission')
    expect(headerSrc).toContain("router.push('/commission')")
  })
  it('小卡沒有轉圈（那一步是玩家自己在別的畫面玩，不是在等 AI）；副本模式的主畫面（副本抬頭已寫著進行中）不放', () => {
    expect(questSrc).not.toContain('class="spin"')
    expect(questSrc).not.toContain('qspin')
    expect(questSrc).toContain('任務進行中：')
    expect(questSrc).toMatch(/v-if="badge && !onRunBoard"/)
    expect(questSrc).toMatch(/onRunBoard = computed\(\(\) => route\?\.path === '\/' && inRunMode\(eng\.commission\.view\(\)\)\)/)
  })
})

describe('0ip-M 不變式 F：標題畫面有可接的存檔時，右邊不再寫「還沒有進行中的局」', () => {
  it('右邊那張卡：進行中的局 > 上次玩的／最新的存檔（有「繼續」鈕）> 才是還沒有進行中的局', () => {
    expect(titleSrc).toMatch(/<template v-else-if="newest">[\s\S]*data-last-save[\s\S]*data-last-continue[\s\S]*<template v-else>[\s\S]*還沒有進行中的局/)
  })
  it('存檔視窗與設定視窗在沒有讀進來的局時寫「還沒有讀進來的局」，不和標題的「繼續」打架', () => {
    expect(saveSrc).toContain("'還沒有讀進來的局'")
    expect(saveSrc).not.toContain("'還沒有進行中的局'")
  })
})

describe('0ip-M 不變式 G：快速開始的說明不說「選了直接填好」卻全灰', () => {
  it('說明寫明預設角色還沒做好、現在不能選', () => {
    expect(newGameSrc).toContain('預設角色還沒做好，下面四張現在都是灰的、不能選')
    expect(newGameSrc).not.toContain('每個出身準備兩個預設角色，一個偏戰鬥、一個偏非戰鬥。選了直接填好')
  })
})
