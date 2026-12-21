// 驗收測試：dev/work/0hd-0hg-ui.md（cpp-ui）。畫面雜項合併單：圓點、自由行動框、灰掉原因直寫、用詞、名字與標示、圖示、🔞 只標選項。
// 不變式 3086：做不到的按鈕灰掉的原因直接寫在畫面上，不只在滑鼠提示（出口、召集頁出發）。
// 不變式 3086：🔞 只標在選項上，結果彈窗與任務日誌不帶它。
import { describe, expect, it } from 'vitest'
import { bagEntry, type GearLookup } from '../../src/lib/gearView'
import { replacedBy } from '../../src/lib/gearPickView'
import { withoutAdultMark } from '../../src/lib/adultMark'
import { itemInfoOf, type InfoNames } from '../../src/lib/itemInfo'
import { statName } from '@engine/src'
import mapSrc from '../../src/components/CityMap.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import callSrc from '../../src/components/commission/CallTab.vue?raw'
import questSrc from '../../src/dialogs/QuestDialog.vue?raw'
import journalSrc from '../../src/components/quest/QuestJournal.vue?raw'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import settingsSrc from '../../src/dialogs/SettingsDialog.vue?raw'

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')

describe('0hd 城市地圖圓點', () => {
  it('圓點大小跟著地圖縮；最上面的區頂端留一個圓點高；四十二番街的圓點挪到斜字的右上方', () => {
    expect(mapSrc).toContain('container-type: inline-size')
    expect(mapSrc).toMatch(/--sp: clamp\(18px, 2\.2cqw, 26px\)/)
    expect(mapSrc).toMatch(/top: max\(var\(--ty\), calc\(var\(--sp\) \* 1\.5\)\) !important/)
    expect(mapSrc).toMatch(/kabuki42: \[1\.2, -0\.7\]/)
  })
})

describe('0hd 自由行動框', () => {
  it('行動列太長就換行，輸入框至少 340px（不再用「220px 加 auto」的兩欄）', () => {
    expect(mainSrc).toMatch(/\.act \{[^}]*display: flex; flex-wrap: wrap/)
    expect(mainSrc).toMatch(/\.act > \.input \{ flex: 1 1 340px/)
  })
})

describe('0hd 灰掉的原因直接寫出來', () => {
  it('街區的出口：被擋下的原因在按鈕下面（data-exit-why），不只在 title', () => {
    expect(mainSrc).toContain('data-exit-why')
    // 0ju-B：開場小窗還開著時所有出口都走不了，原因也寫在按鈕下面（x.blocked ?? introWhy）
    expect(mainSrc).toMatch(/<small v-if="x\.blocked" class="exit-why" data-exit-why>\{\{ x\.blocked \}\}<\/small>/)
    expect(mainSrc).toMatch(/<p v-if="introWhy" class="exit-why exit-intro" data-exits-intro>/) // 0ll-D：合成一行
  })
  it('召集頁的出發：原因寫在按鈕下面（data-go-why）', () => {
    expect(callSrc).toMatch(/<p v-if="goReason" class="t-fine warn-t" data-go-why>\{\{ goReason \}\}<\/p>/)
  })
})

describe('0hd 用詞', () => {
  it('設定的說明不說「引擎」', () => {
    const hint = settingsSrc.slice(settingsSrc.indexOf('誘惑開成人場景要的親密度<Hint>'), settingsSrc.indexOf('data-seduce-affinity-input'))
    expect(hint).not.toContain('引擎')
    expect(hint).toContain('遊戲先看')
  })
  it('零件與武器的數值鍵有中文名（遮蔽倍率、防掃描），不露 cover_mult、scan_block', () => {
    expect(statName('cover_mult')).toBe('遮蔽倍率')
    expect(statName('scan_block')).toBe('防掃描')
    expect(statName('damage_dice')).toBe('傷害骰')
  })
})

describe('0hd 設計圖數字的標示', () => {
  const names: InfoNames = { attr: (i) => i, skill: (i) => i, status: () => undefined, brand: (b) => b, content: () => undefined, partType: (t) => t }
  const bp = { id: 'bp_x', name: '手槍', kind: 'weapon', class: 'pistol', grade: 1, legal: 'free', size: 1, weight: 1, price: 210, carry: 'side' } as never
  it('武器與護甲設計圖的重量與價錢標「設計圖底」，免得和成品（背包）的數字混在一起', () => {
    const info = itemInfoOf({ blueprint: bp }, names)!
    const by = Object.fromEntries(info.rows.map((r) => [r.key, r.label]))
    expect(by.weight).toBe('重量（設計圖底）')
    expect(by.price).toBe('價錢（設計圖底）')
  })
  it('非武器護甲的設計圖不加標示', () => {
    const info = itemInfoOf({ blueprint: { ...(bp as object), kind: 'cyberware', slot: 'eye' } as never }, names)!
    expect(info.rows.find((r) => r.key === 'price')!.label).toBe('價錢')
  })
})

describe('0hd 建角', () => {
  it('襪子（服裝、沒有穿著部位）不寫「會換下」上衣、褲子、靴子', () => {
    const owned = [
      { id: 'top', name: '制服上衣', category: 'clothing', slots: ['upper'], from: 'kit' as const },
      { id: 'pants', name: '工裝褲', category: 'clothing', slots: ['lower'], from: 'kit' as const },
      { id: 'boots', name: '工作靴', category: 'clothing', slots: ['shoes'], from: 'kit' as const },
    ]
    const wear = new Set(['clothing', 'armor', 'deck'])
    expect(replacedBy({ id: 'socks', category: 'clothing', slots: [] }, owned, wear)).toEqual([])
    // 有部位的照舊
    expect(replacedBy({ id: 'top2', category: 'clothing', slots: ['upper'] }, owned, wear).map((o) => o.id)).toEqual(['top'])
    // 護甲、甲板沒有部位時仍算同一格
    expect(replacedBy({ id: 'deck2', category: 'deck', slots: [] }, [{ id: 'deck1', name: '甲板', category: 'deck', from: 'kit' as const }], wear).map((o) => o.id)).toEqual(['deck1'])
  })
  it('風格標籤 0 分的不列（換出身後的「工裝 0」）；私處的下拉沒值時顯示（不選）', () => {
    expect(clean(newGameSrc)).toContain('derived.style.tags.filter(([, n]) => n > 0)')
    expect(newGameSrc).toContain('const setPriv')
    expect(newGameSrc).toContain(`:value="privPick.detail ?? ''"`)
  })
})

describe('0hd 背包', () => {
  it('夥伴身上的東西分到「夥伴身上的」一區（整疊都在夥伴身上才算）', () => {
    expect(bagSrc).toContain('data-partner-items')
    // 0i8：整疊都在夥伴身上放「夥伴身上的」，只有一部分在夥伴身上就拆成兩格（主角那格不再把夥伴穿的也算進去）
    expect(bagSrc).toMatch(/else if \(e\.qty <= n\) theirs\.push/)
    expect(bagSrc).toMatch(/mine\.push\(\{ \.\.\.e, qty: e\.qty - n/)
  })
  it('汽水、咖啡、便當（貿易類別 food）用餐點圖，不用急救箱的消耗品圖', () => {
    const food = { id: 'it_soda_can', name: '汽水', category: 'consumable', grade: 1, size: 0, legal: 'free', trade_category: 'food' }
    const gel = { id: 'it_medgel_1', name: '急救凝膠 I', category: 'consumable', grade: 1, size: 0, legal: 'free', tags: ['medical'] }
    const look = { blueprint: () => undefined, item: (id: string) => ({ it_soda_can: food, it_medgel_1: gel } as Record<string, unknown>)[id], part: () => undefined, quickBlock: () => null } as unknown as GearLookup
    expect(bagEntry(look, { id: 'it_soda_can', qty: 2 }).slotItem.icon).toBe('ic-fac_food')
    expect(bagEntry(look, { id: 'it_medgel_1', qty: 1 }).slotItem.icon).toBe('ic-consumable')
  })
})

describe('0hg 任務視窗與 🔞', () => {
  it('唯一的一步寫成按鈕：右下角有動詞（擲骰、開打……）', () => {
    expect(questSrc).toContain('data-quest-verb')
    expect(questSrc).toMatch(/check: '擲骰'/)
    expect(questSrc).toContain('class="opt solo"')
  })
  it('withoutAdultMark：拿掉 🔞 與後面的空白，其他字不動', () => {
    expect(withoutAdultMark('選了「🔞 在半夢代班接待那位編輯」')).toBe('選了「在半夢代班接待那位編輯」')
    expect(withoutAdultMark('🔞在半夢陪那位編輯喝酒')).toBe('在半夢陪那位編輯喝酒')
    expect(withoutAdultMark('去帶子街')).toBe('去帶子街')
  })
  it('結果彈窗與任務日誌都經過 withoutAdultMark；選項本身保留原字', () => {
    expect(questSrc).toContain('{{ withoutAdultMark(t) }}')
    expect(journalSrc).toContain('選了：{{ withoutAdultMark(n.branch) }}')
    expect(questSrc).toContain('{{ withAdultMark(o.label, o.adult) }}')   // 0iu-B：選項的 🔞 由引擎的 adult 旗標給，名字照原字
  })
})
