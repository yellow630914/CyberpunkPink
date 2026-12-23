// 0lm-a：r47 重驗後仍有問題的介面項。畫面用原始碼掃描（和 0ll-a 同一個做法），能抽成純函式的走純函式。
import { describe, expect, it } from 'vitest'
import { rowProblems, rowKey, shopSlotOf } from '../../src/lib/lifeView'
import type { CartRow } from '../../src/lib/lifeView'
import { isFollowing } from '../../src/lib/logWindow'
import logSrc from '../../src/components/LogView.vue?raw'
import itemInfoSrc from '../../src/lib/itemInfo.ts?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import splitSrc from '../../src/components/SplitView.vue?raw'
import saveSrc from '../../src/dialogs/SaveDialog.vue?raw'
import savesStoreSrc from '../../src/stores/saves.ts?raw'
import portraitSrc from '../../src/components/image/PortraitFrame.vue?raw'
import gridSrc from '../../src/components/GridMap.vue?raw'
import hereSrc from '../../src/components/HereOptions.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import homePaneSrc from '../../src/components/home/HomeMapPane.vue?raw'

describe('0lm-a 1：日誌不被別的元素的捲動、或一次長出一大段誤判成「往回翻」', () => {
  it('根因：capture 的 scroll 監聽收到所有元素的捲動（思考框、判定卡、清單）；內容先長高、補償還沒做時任何一個捲動事件都把 following 重算成 false，之後每則新紀錄都不跟', () => {
    // 事件的目標不是日誌自己的捲動容器就不處理
    expect(logSrc).toMatch(/const onScroll = \(ev: Event\): void => \{/)
    expect(logSrc).toMatch(/isDoc\(sc\) \? t === document \|\| t === document\.documentElement \|\| t === document\.body : t === sc/)
    // 停在最新那頭、捲動位置沒有往回時不重算（內容長高不等於使用者往回翻）
    expect(logSrc).toMatch(/if \(refollow && !\(following && snap && tops\(sc\) >= snap\.top\)\) following = isFollowing/)
  })
  it('停在最新那頭的，補償之後最新那一頭還在畫面外（捲到一半又長了）再帶回來', () => {
    expect(logSrc).toMatch(/if \(following\) \{ const d2 = revealShift\(/)
  })
  it('isFollowing 的判斷本身沒變：離底超過 160 才算往回翻（所以誤判只會來自量的時機，不是門檻）', () => {
    const view = { top: 0, bottom: 600 }
    expect(isFollowing('newBottom', view, { top: 0, bottom: 600 + 100 })).toBe(true)
    expect(isFollowing('newBottom', view, { top: 0, bottom: 600 + 500 })).toBe(false)
  })
})

describe('0lm-a 2：購物車每一行都寫價錢，只擋有問題的那一行', () => {
  const rows: CartRow[] = [{ mode: 'buy', item: 'm1', qty: 1, deal: true }, { mode: 'buy', item: 'bench', qty: 1 }]
  it('rowProblems：單獨問引擎，只有不成立的那一行有原因', () => {
    const m = rowProblems(rows, (r) => (r.deal ? '這間店不收現金晶片，要用帳戶。' : null))
    expect([...m.keys()]).toEqual([rowKey(rows[0]!)])
    expect(m.get(rowKey(rows[0]!))).toBe('這間店不收現金晶片，要用帳戶。')
    expect(rowProblems(rows, () => null).size).toBe(0)
  })
  it('商店畫面：結帳、合計、能不能結帳都只看沒問題的行；有問題的行標出引擎的原因、留在車裡', () => {
    expect(shopSrc).toContain('const okRows = computed(')
    expect(shopSrc).toContain('e.trade.plan(props.shopId, cartOfRows(okRows.value))')
    expect(shopSrc).toContain('e.trade.checkout(props.shopId, cartOfRows(okRows.value))')
    expect(shopSrc).toContain('data-row-why')
    expect(shopSrc).toContain('rowProblems(rows.value')
    // 不變式 4403：還有不結的行時商店不自動關，送出前就設
    expect(shopSrc.indexOf('ui.hold(props.entryId,')).toBeGreaterThan(0)
    expect(shopSrc.indexOf('ui.hold(props.entryId,')).toBeLessThan(shopSrc.indexOf('await e.trade.checkout('))
    // 優惠的折扣是價錢旁邊的標籤（4402）
    expect(shopSrc).toMatch(/data-deal-off>\{\{ dealFold\(d\.off\) \}\} 折<\/span><MoneyTag/)
    // r48：送出去的行在結帳前記下（結完後優惠賣掉，再問原因會把剛買到的留在車裡）
    expect(shopSrc).toContain('const sent = new Set(okRows.value.map(rowKey))')
    expect(shopSrc.indexOf('const sent = new Set')).toBeLessThan(shopSrc.indexOf('await e.trade.checkout('))
    expect(shopSrc).toMatch(/const left = rows\.value\.filter\(\(x\) => !sent\.has\(rowKey\(x\)\)\)/)
  })
  it('優惠那一行沒有引擎價時退回優惠卡上的價（不寫「—」）', () => {
    expect(shopSrc).toMatch(/if \(r\.deal\) \{ const d = view\.value\?\.deals\.find\(\(x\) => x\.item === r\.item\); return d \? d\.price \* r\.qty : null \}/)
  })
  it('結帳後視窗不停在下面一段空白：購物車跟著捲動、結完把車頂帶回畫面', () => {
    expect(shopSrc).toContain('cartEl.value?.toTop()')
    expect(shopSrc).not.toContain('scrollIntoView')
    // 視窗模板第 3 步：黏住與捲動由共用的兩欄版型管，結帳鈕在不捲動的欄底
    expect(splitSrc).toMatch(/\.side \{ position: sticky; top: 0;/)
    expect(shopSrc.indexOf('data-checkout')).toBeGreaterThan(shopSrc.indexOf('<template #foot>'))
  })
  it('優惠那一列的詳情拆解寫優惠的折扣與優惠價，不再是一般買價的「折扣 ×1.00」', () => {
    expect(shopSrc).toContain('今天的優惠（便宜 ${d.off}%）')
    expect(shopSrc).toContain('price: d.price')
    expect(shopSrc).toContain("focus = { mode: 'buy', item: d.item, deal: true }")
    expect(shopSrc).toMatch(/\.\.\.\(r\.deal \? \{ deal: true \} : \{\}\)/)
  })
})

describe('0lm-a 3：標題畫面還沒讀局時不能存', () => {
  it('「現在自動存一次」沒有局時灰掉並說原因；store 的 autosave 也不寫沒有主角的格子', () => {
    expect(saveSrc).toMatch(/<ReasonButton sm :reason="noSaveWhy" data-autosave-now @go="autosaveNow\(\)">現在自動存一次<\/ReasonButton>/)
    expect(savesStoreSrc).toMatch(/function autosave\(\): Promise<boolean> \{[\s\S]*?if \(!e\.hasCharacter\) return Promise\.resolve\(false\)/)
  })
  it('讀進來卻沒有主角的壞格子：退回原樣並說原因，不是只關視窗', () => {
    expect(savesStoreSrc).toContain("if (!e.hasCharacter) { restore(); return '這一格沒有角色（不是進行中的局），讀不進來。' }")
  })
})

describe('0lm-a 4：立繪設定一行、格子名字不被蓋住、右欄、說明', () => {
  it('立繪的生成、成人路由、原因的「?」、自動畫的開關與設定連結在同一列（原因句都在「?」裡）', () => {
    expect(portraitSrc).toMatch(/<div class="pf-ctl" data-portrait-ctl>[\s\S]*data-generate[\s\S]*data-portrait-adult[\s\S]*data-why[\s\S]*data-auto-note[\s\S]*data-open-settings[\s\S]*<\/div>\n<\/div>/)
    expect(portraitSrc).not.toContain('<small v-if="!adultRoute.ok" class="img-note" data-adult-why>')
    expect(portraitSrc).toMatch(/\.pf-ctl \{ display: flex; flex-wrap: wrap; gap: var\(--space-1\) var\(--space-1\)/)
  })
  it('格子名字（glyph）畫在棋子上面；人數徽章移到左上角不蓋名字', () => {
    expect(gridSrc).toMatch(/\.glb \{ position: absolute; left: 0; top: 0; z-index: 7; pointer-events: none;/)
    expect(gridSrc.indexOf('data-fac-glyph')).toBeGreaterThan(gridSrc.indexOf('<div class="ov">'))
    expect(gridSrc).toMatch(/\.tn \{ position: absolute; left: 0; top: 0;/)
  })
  it('右欄好幾個選項灰掉的原因是同一句：選單底下只寫一次，選項不再各寫一遍', () => {
    expect(hereSrc).toContain('const sharedWhy = computed')
    expect(hereSrc).toContain('o.reason && o.reason !== sharedWhy')
    expect(hereSrc).toContain('data-opt-shared-why')
  })
  it('店裡的右欄文字寫「買賣」，不寫「進店」', () => {
    expect(mainSrc).toContain('就在旁邊：買賣都在上面「附近的人」點')
    expect(mainSrc).not.toContain('買賣、進店都在上面')
    // 沒有貨架的店（酒吧、潛艙店）不提買賣（4412）
    expect(mainSrc).toContain('hostActs && counterShop().length === 0) return')
  })
  it('視窗寬約 1000 時右欄排成兩欄（一欄至少 240px），不擠成四條窄直欄', () => {
    expect(mainSrc).toMatch(/\.right \{ grid-column: 2; grid-row: 2; display: grid; grid-template-columns: repeat\(auto-fit, minmax\(240px, 1fr\)\);/)
  })
  it('家園說明和擺設模式實際的畫面一致：工具列只留地圖與更多、沒有背包、家具在右欄「家具」分頁', () => {
    expect(homePaneSrc).not.toContain('工具列照常顯示')
    expect(homePaneSrc).toContain('擺設時工具列只留「地圖」與「更多」，沒有背包')
  })
})

describe('0lm-a 總指揮追加', () => {
  it('任務點的格子小窗標題：人在店裡寫那一間的名字（例：地下二階的這一格）', () => {
    expect(mainSrc).toContain('`${w.room?.name ?? w.block?.name ?? \'\'}的這一格`')
  })
})

describe('0mo：商店的單顆零件看得出是哪一類', () => {
  it('那一行寫「零件・槍管」、圖示照零件類型（和組裝同一套）', () => {
    expect(shopSrc).toContain('`零件・${partTypeName(p.type)}`')
    const look = { item: () => undefined, other: () => undefined, part: () => ({ type: 'barrel' }) } as never
    expect(shopSlotOf(look, 'p1', '鋸短', undefined, 1).l2).toBe('ic-part_barrel')
  })
})

describe('0mp：設計圖授權與義體在商店看得出是什麼', () => {
  it('授權書寫「設計圖授權」、用設計圖的圖；義體照部位；有藥效或能學會東西的不寫「沒有額外的效果」', () => {
    expect(shopSrc).toContain("'設計圖授權'")
    const lic = { id: 'lic_x', name: '授權', category: 'blueprint', grade: 1, legal: 'free' }
    expect(shopSlotOf({ item: () => lic, other: () => undefined } as never, 'lic_x', '授權').l2).toBe('ic-bp')
    const look = { item: () => undefined, other: () => undefined, part: () => undefined, blueprint: () => ({ kind: 'cyberware', slot: 'ear_throat' }) } as never
    expect(shopSlotOf(look, 'cyb_x', '耳').l2).toBe('ic-cw_earthroat')
    expect(itemInfoSrc).toContain("!('teaches' in it) && !('drug' in it)")
  })
})
