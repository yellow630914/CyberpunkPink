// 驗收測試：dev/work/0ip-b.md（cpp-ui）。batch10 返工：背包與內海。
// 純函式直接測；元件看原始碼（畫面行為在瀏覽器驗）。
import { describe, expect, it } from 'vitest'
import { bagEntry, withOtherKinds } from '../../src/lib/gearView'
import type { GearLookup } from '../../src/lib/gearView'
import { effectText, effectTexts, groupPassives, SHAPE_UNSET } from '../../src/lib/bodyView'
import { passerLine } from '../../src/lib/peopleView'
import { liveParagraphs, netMarked } from '../../src/lib/engineView'
import { wearerNames } from '../../src/lib/wearers'
import launderSrc from '../../src/components/shop/ShopLaunder.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import shapeSrc from '../../src/components/body/BodyShape.vue?raw'
import courseSrc from '../../src/components/body/CoursePanel.vue?raw'
import gridSrc from '../../src/components/GridMap.vue?raw'
import { itemTagName } from '../../src/lib/itemInfo'

const NAMES = { attr: (id: string) => id, skill: (id: string) => id }

describe('0ip-B 兌換窗口的字', () => {
  it('框內「已換／還能換」、右欄選項「兌換（…）」；洗錢據點照舊寫洗', () => {
    expect(launderSrc).toContain("已{{ row.exchange ? '換' : '洗' }}")
    expect(launderSrc).toContain("還能{{ row.exchange ? '換' : '洗' }}")
    expect(mainSrc).toContain("name: `${r.exchange ? '兌換' : '洗錢'}（${r.name}）`")
    expect(mainSrc).toContain("還能${r.exchange ? '換' : '洗'}")
  })
})

describe('0ip-B 背包的構裝', () => {
  const look: GearLookup = { blueprint: () => undefined, item: () => undefined, part: () => undefined, quickBlock: () => null } as never
  const wrapped = withOtherKinds(look, (kind, id) => (kind === 'construct' && id === 'cs_a' ? '服務中斷' : undefined), (id) => (id === 'cs_a' ? { grade: 5, legal: 'banned' } : undefined))
  it('等級與合法性照構裝的內容（不再一律 I 級、自由）', () => {
    const e = bagEntry(wrapped, { id: 'cs_a', qty: 1 } as never)
    expect(e.category).toBe('construct')
    expect(e.grade).toBe(5)
    expect(e.slotItem.grade).toBe(5)
    expect(e.legal).toBe('違禁')
  })
  it('沒給內容查詢（舊呼叫）照舊 I 級、自由', () => {
    const e = bagEntry(withOtherKinds(look, (kind) => (kind === 'construct' ? '服務中斷' : undefined)), { id: 'cs_a', qty: 1 } as never)
    expect(e.grade).toBe(1)
    expect(e.legal).toBe('自由')
  })
  it('四個用背包的畫面都把構裝的內容交進去；詳情欄寫說明與數字', () => {
    expect(bagSrc).toContain('withOtherKinds(eng.gear.look, eng.contentName, eng.deck.construct)')
    expect(bagSrc).toContain('data-construct-desc')
    expect(bagSrc).toContain('constructLines(construct, archetypeName)')
  })
})

describe('0ip-B 身體頁', () => {
  it('單位標籤寫引擎的名字（餘韻的正面效果加倍），不露 afterglow_double；沒有名字又像代號的整筆不列', () => {
    expect(effectText({ unit_tag: 'afterglow_double' } as never, NAMES)).toBe('餘韻的正面效果加倍')
    expect(effectText({ unit_tag: 'zz_internal_code' } as never, NAMES)).toBe('')
    expect(effectTexts([{ unit_tag: 'zz_internal_code' }, { unit_tag: 'sink_resist' }] as never, NAMES)).toEqual(['沉溺每次上升 −1'])
    const g = groupPassives([{ source: 'tuning', label: '溺感', unit_tag: 'afterglow_double' }, { source: 'tuning', label: '溺感', unit_tag: 'zz_internal_code' }] as never, (s) => s, NAMES)
    expect(g[0]!.rows[0]!.lines).toEqual(['餘韻的正面效果加倍'])
  })
  it('形狀類沒改過的格子寫「沒特別改過」，不寫（沒存）', () => {
    expect(SHAPE_UNSET).toBe('沒特別改過')
    expect(shapeSrc).toContain('SHAPE_UNSET')
    expect(courseSrc).toContain('SHAPE_UNSET')
    expect(shapeSrc).not.toContain('（沒存）')
    expect(courseSrc).not.toContain('（沒存）')
  })
})

describe('0ip-B 路人句', () => {
  it('doing 已經帶句號時不接出「。。」', () => {
    const m = [{ id: 'passerby:1', name: '趕場的連線者' }]
    expect(passerLine(m, [{ id: 'passerby:1', doing: '一邊走一邊把幾個視窗關掉。' }])).toBe('趕場的連線者：一邊走一邊把幾個視窗關掉。路過的人，不會停下來和你說話。')
    expect(passerLine(m, [{ id: 'passerby:1', doing: '低頭滑手機' }])).toBe('趕場的連線者：低頭滑手機。路過的人，不會停下來和你說話。')
  })
})

describe('0ip-B 網內正文串流', () => {
  it('<net> 換成〔網〕、</net> 拿掉；句尾寫到一半的標記先不顯示', () => {
    expect(liveParagraphs('<net>\n訊號的顏色變了。\n</net>')).toEqual(['〔網〕', '訊號的顏色變了。'])
    expect(liveParagraphs('現實的一句。\n<net>網內的一句。')).toEqual(['現實的一句。', '〔網〕網內的一句。'])
    expect(netMarked('寫到一半<ne')).toBe('寫到一半')
    expect(netMarked('寫到一半</n')).toBe('寫到一半')
    expect(netMarked('寫到一半<')).toBe('寫到一半')
    expect(netMarked('2 < 3 的比較')).toBe('2 < 3 的比較')
  })
})

describe('0ip-B 背包的夥伴身上的', () => {
  it('名冊上但不在隊上的人，名字後面標（不在隊上）；在隊上的不標', () => {
    const look = {
      roster: () => ({ members: [{ id: 'npc_a', name: '緋', in_party: true }, { id: 'npc_r', name: '雷', in_party: false }] }),
      dress: (id: string) => (id === 'npc_r' ? { slots: [{ item: 'it_suit' }] } : { slots: [{ item: 'it_coat' }] }),
    }
    const m = wearerNames(look)
    expect(m.get('it_suit')).toEqual(['雷（不在隊上）'])
    expect(m.get('it_coat')).toEqual(['緋'])
  })
})

describe('0ip-B 鎖橋器的說明', () => {
  it('restraint 標籤有名字（拘束）；說明裡有制伏的用法，所以不再寫「沒有額外的效果」', () => {
    expect(itemTagName('restraint')).toBe('拘束')
  })
})

describe('0ip-B 小地圖視窗', () => {
  it('視窗模式的 .gm 不能被捲動：overflow: clip、被捲了就捲回 0（頂端與左邊的格子不被推出去）', () => {
    expect(gridSrc).toContain('overflow: hidden; overflow: clip')
    expect(gridSrc).toContain('@scroll="resetScroll"')
    expect(gridSrc).toContain('el.scrollTop = 0; el.scrollLeft = 0')
  })
})
