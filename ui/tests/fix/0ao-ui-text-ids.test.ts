// 0ao：畫面不露內部 id 與開發註記（U6、U7、U12～U17、U21～U23）。沒有新增不變式。
import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createPinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Report } from '@engine/src'
import { BRAND_NAMES, brandName, categoryName, factionName, nestQuotes, placeShort, placeTail, plainName, tidyTitle } from '../../src/lib/displayName'
import { slotName, withoutGradeMark } from '../../src/lib/gearView'
import { customsOf, playerPart } from '../../src/lib/worldView'
import { logEntryOf } from '../../src/lib/engineView'
import { markerText } from '../../src/lib/questView'
import OwnedList from '../../src/components/creation/OwnedList.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
/** 玩家畫面不該出現的樣式：勢力或牌子的內部 id、org_、M7-、EVENTS 、英文欄位 key */
const LEAK = /\b(doujin|orihime|starbelle|sanctum|eden|nightingale|hizakura|kaleido|upper|lower|shoes|org_[a-z_]*|neighborhood)\b|M\d+-[a-z]|EVENTS\s*\d/

describe('U6 顯示名稱查表', () => {
  it('牌子與勢力查得到就用中文，不是 id 的字原樣用，查不到的 id 顯示中性字', () => {
    expect(brandName('orihime')).toBe('織女')
    expect(brandName('sanctum')).toBe('聖堂')
    expect(factionName('doujin')).toBe('同人眾')
    expect(brandName('織女電子')).toBe('織女電子')
    expect(brandName('some_unknown_id')).toBe('未命名')
    expect(brandName(undefined)).toBe('未命名')
    expect(categoryName('armor')).toBe('護甲')
    expect(plainName('xyz')).toBe('未命名')
    expect(Object.values(BRAND_NAMES).some((n) => LEAK.test(n))).toBe(false)
  })
  it('欄位名走 slotName：upper、lower、shoes 是中文，不認得的 key 是中性字', () => {
    expect(['upper', 'lower', 'shoes'].map(slotName)).toEqual(['上身', '下身', '鞋'])
    expect(slotName('zz_unknown')).toBe('未命名')
  })
  it('建角「身上已經有的」掛載後沒有 id 與開發用語', async () => {
    const owned = [
      { id: 'a', name: '工裝外套', qty: 1, category: 'clothing', from: 'kit', slots: ['upper', 'lower', 'shoes'] },
      { id: 'b', name: '蜂巢通用型-100', qty: 1, category: 'weird_kind', from: 'pick', slots: ['bridge_x'] },
    ]
    // OwnedList 掛了 ItemInfo（0cd），ItemInfo 用到 engine store，所以要有 pinia。
    const app = createSSRApp(defineComponent({ render: () => h(OwnedList as never, { owned } as never) }))
    app.use(createPinia())
    const html = await renderToString(app)
    const text = html.replace(/<[^>]+>/g, ' ')
    expect(text).toContain('上身')
    expect(text).not.toMatch(LEAK)
    expect(text).not.toContain('草稿')
    expect(text).not.toContain('bridge_x')
  })
})

describe('U12 區域說明只留玩家那段', () => {
  const raw = '鄰里：在蜂巢做的事鄰居都知道。這是一個只在蜂巢生效的小型聲望。數值（暫定，M7-event-effects）：住處的量表 neighborhood，−20～20、起始 0。「鄰里不差」是 −4 以上。量表本身不分區（EVENTS 2.2、2.4 節）。\n房租：每週結帳時，緋櫻銀行的收租無人機準時到。'
  it('每行從第一個帶開發記號的句子起丟掉', () => {
    const out = customsOf({ customs: raw })
    expect(out).toBe('鄰里：在蜂巢做的事鄰居都知道。這是一個只在蜂巢生效的小型聲望。\n房租：每週結帳時，緋櫻銀行的收租無人機準時到。')
    expect(out).not.toMatch(LEAK)
    expect(playerPart('只有玩家看的話。')).toBe('只有玩家看的話。')
  })
})

describe('U13 任務名與巢狀引號', () => {
  it('去掉名字後面夾的 id 括號，巢狀的「」內層改成『』', () => {
    expect(tidyTitle('蜂巢的開場（org_hive_）')).toBe('蜂巢的開場')
    expect(tidyTitle('「蜂巢的開場（org_hive_）」開始了。')).toBe('「蜂巢的開場」開始了。')
    expect(nestQuotes('「阿蓮「帳」」開始了。')).toBe('「阿蓮『帳』」開始了。')
    expect(tidyTitle('骰 5，對 DC 12（HP）')).toBe('骰 5，對 DC 12（HP）')
  })
  it('任務標記的字', () => {
    const m = { role: 'report', title: '蜂巢的開場（org_hive_）：天井市場的帳' } as never
    expect(markerText(m, tidyTitle)).toBe('回報：蜂巢的開場：天井市場的帳')
  })
})

describe('U14 標籤', () => {
  it('「併進上一條」，沒有「上一樓」', () => {
    const log = src('components/LogView.vue')
    expect(log).toContain('併進上一條')
    expect(log).not.toContain('上一樓')
    expect(log).not.toContain('新的一樓')
  })
})

describe('U15、U16 日誌標頭', () => {
  const report = (extra: Partial<Report>): Report => ({
    id: 'r1', kind: 'action', action: 'grid.move', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 9, minute: 10 } },
    location: { district: 'hive', block: 'b_hive_tower4', facility: 'F1' }, party: [], timeline: [], changes: [], outcome: { result: 'moved', summary: '走了 3 格。到了天井市場。' }, ...extra,
  } as unknown as Report)
  const names: Record<string, string> = { hive: '蜂巢', b_hive_tower4: '四號塔', b_hive_atrium: '天井市場', F1: '主角的單位（一級據點）' }
  const place = (l: { district?: string; block?: string; facility?: string }): string => [l.district, l.block, l.facility].filter(Boolean).map((x) => names[x!]).join(' · ')
  it('移動之後標頭寫抵達的地點，不寫出發地', () => {
    const e = logEntryOf(report({ changes: [{ op: 'location', to: { district: 'hive', block: 'b_hive_atrium' } }] as never }), undefined, place)
    expect(e.place).toBe('蜂巢 · 天井市場')
  })
  it('沒有換地點就用報告的地點；分類括號不顯示', () => {
    const e = logEntryOf(report({}), undefined, place)
    expect(e.place).toBe('蜂巢 · 四號塔 · 主角的單位')
    expect(placeShort('主角的單位（一級據點）')).toBe('主角的單位')
    expect(placeShort('縫縫診所（地下室）')).toBe('縫縫診所（地下室）')
    expect(placeTail(e.place)).toBe('四號塔 · 主角的單位')
  })
  it('系統句子裡的 id 括號與巢狀引號也整理過', () => {
    const e = logEntryOf(report({ outcome: { result: 'started', summary: '「阿蓮「帳」（fx_lian）」開始了。' } as never }), undefined, place)
    expect(e.summary).toBe('「阿蓮『帳』」開始了。')
  })
})

describe('U17 敵對值', () => {
  it('沒有勢力敵對時顯示 0，不是只有字', () => {
    expect(src('components/StatusBar.vue')).toContain('data-hostility-none')
  })
})

describe('U21 背包名字與等級徽章', () => {
  it('名字尾巴的等級記號和徽章一樣時拿掉', () => {
    expect(withoutGradeMark('急救凝膠 I', 1)).toBe('急救凝膠')
    expect(withoutGradeMark('急救凝膠 III', 3)).toBe('急救凝膠')
    expect(withoutGradeMark('急救凝膠 II', 1)).toBe('急救凝膠 II')
    expect(withoutGradeMark('拋棄號', 1)).toBe('拋棄號')
  })
})

describe('U22、U23', () => {
  it('附近的人收起來的那一行寫原因', () => {
    const s = src('components/people/NearbyPeople.vue')
    expect(s).toContain('foldNote')
    expect(s.split('<template>')[1]).not.toContain('（現在不能互動）')
  })
  it('事件視窗不再寫「沒有延後的事件」', () => {
    expect(src('dialogs/EventDialog.vue').split('<template>')[1] + src('dialogs/EventDialog.vue').split('</script>')[0]).not.toContain('沒有延後的事件')
  })
  it('建角不再露出「引擎照這份草稿算的」', () => {
    expect(src('components/creation/OwnedList.vue')).not.toContain('引擎照這份草稿算的')
  })
})
