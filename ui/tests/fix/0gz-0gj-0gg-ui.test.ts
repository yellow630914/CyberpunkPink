// 0gz／0gj／0gg 的畫面部分（dev/work/0gz-0gj-0gg.md）。不變式 3076：
//   ③ 名冊的「裝備」展開是 PartnerDress（可脫、可換、看得到手上帶的）；④ 背包標出夥伴穿著的、「從背包換上」不列別人身上的；⑦ 空話的代名詞照對方的性別；
//   ⑧ 骰出來差幾點寫在紀錄裡（11 對 DC 16 大失敗：差 5 點）；⑤ 建角「沒有橋」排第一個；
//   0gg 價錢欄不重複寫目錄價、折是「打 N 折」（8.5 折不是 85 折）、切區右欄跟著；0gj 結算卡不露 tmp_ 代號、設定頁「成人場景」用詞一致。
// 純函式直接測；元件看原始碼（畫面行為在瀏覽器驗）。
import { describe, expect, it } from 'vitest'
import { rollMargin } from '../../src/lib/lifeView'
import { wearerNames } from '../../src/lib/wearers'
import { debriefOf } from '../../src/lib/scene/sceneView'
import RosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import PartnerDressSrc from '../../src/dialogs/character/PartnerDress.vue?raw'
import BagSrc from '../../src/dialogs/BagDialog.vue?raw'
import CyberSrc from '../../src/components/creation/CyberStep.vue?raw'
import ShopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import CityMapSrc from '../../src/components/CityMap.vue?raw'
import ImageSrc from '../../src/components/ImageSourceEditor.vue?raw'
import LogViewSrc from '../../src/components/LogView.vue?raw'
import EventBodySrc from '../../src/components/EventBody.vue?raw'

describe('0gz⑧：骰出來差幾點', () => {
  it('合計 11 對 DC 16：大失敗，寫「差 5 點，5 點以上算大失敗」（0hj：不再括號套括號）', () => {
    expect(rollMargin({ die: 7, mod: 4, dc: 16, result: '大失敗' })).toBe('差 5 點，5 點以上算大失敗')
  })
  it('失敗、剛好達到、成功、大成功、自然 1／20', () => {
    expect(rollMargin({ die: 8, mod: 4, dc: 16, result: '失敗' })).toBe('差 4 點')
    expect(rollMargin({ die: 12, mod: 4, dc: 16, result: '成功' })).toBe('剛好達到')
    expect(rollMargin({ die: 14, mod: 4, dc: 16, result: '成功' })).toBe('超過 2 點')
    expect(rollMargin({ die: 18, mod: 4, dc: 16, result: '大成功' })).toBe('超過 6 點，5 點以上算大成功')
    expect(rollMargin({ die: 1, mod: 10, dc: 12, result: '大失敗' })).toBe('擲出 1 一定大失敗')
    expect(rollMargin({ die: 20, mod: 0, dc: 25, result: '大成功' })).toBe('擲出 20 一定大成功')
  })
  it('紀錄與事件結果都接這一句', () => {
    expect(LogViewSrc).toContain('rollMargin(e.roll)')
    expect(EventBodySrc).toContain('rollMargin(result.roll)')
  })
})

describe('0gz④：誰穿著什麼', () => {
  const look = {
    roster: () => ({ members: [{ id: 'npc_a', name: '小麥' }, { id: 'npc_b', name: '琥珀' }] }),
    dress: (id: string) => (id === 'npc_a' ? { slots: [{ item: 'wear_hoodie' }, { item: null }], carry: [{ item: 'gun1' }] } : id === 'npc_b' ? { slots: [{ item: 'wear_shirt' }], carry: [] } : null),
  }
  it('穿著與手上帶的都算；沒穿的不在表裡', () => {
    const m = wearerNames(look)
    expect(m.get('wear_hoodie')).toEqual(['小麥'])
    expect(m.get('gun1')).toEqual(['小麥'])
    expect(m.get('wear_shirt')).toEqual(['琥珀'])
    expect(m.has('wear_none')).toBe(false)
  })
  it('背包的詳情標出夥伴；夥伴的「從背包換上」不列別人身上的', () => {
    expect(BagSrc).toContain('data-worn-by')
    // 0hj：同名衣服按實例算，不再看「別人穿什麼」，改問引擎的 equipBlock（份數夠不夠）＋排除自己已穿的
    expect(PartnerDressSrc).not.toContain('wearerNames')
    expect(PartnerDressSrc).toContain('equipBlock')
    expect(PartnerDressSrc).toContain('ownHeld')
  })
})

describe('0gz③／⑦：名冊的裝備與代名詞', () => {
  it('名冊「裝備」展開 PartnerDress（可脫、可換），夥伴手上帶的有「收起」', () => {
    expect(RosterSrc).toContain('<PartnerDress')
    expect(RosterSrc).not.toContain('<WornInfo')
    expect(PartnerDressSrc).toContain('data-pd-stow')
    expect(PartnerDressSrc).toContain('view.value?.carry')
  })
  it('空話的代名詞照對方的性別（她／他／對方），不寫死「他」', () => {
    expect(PartnerDressSrc).toContain("female: '她'")
    expect(PartnerDressSrc).toContain('{{ who }}身上沒有穿著什麼。')
    expect(PartnerDressSrc).not.toContain('他身上沒有穿著什麼')
  })
})

describe('0gz⑤／0ey：沒有橋排第一個', () => {
  it('「沒有橋」的按鈕在橋清單（v-for）之前', () => {
    expect(CyberSrc.indexOf('data-bridge="none"')).toBeGreaterThan(0)
    expect(CyberSrc.indexOf('data-bridge="none"')).toBeLessThan(CyberSrc.indexOf('v-for="c in bridgesShown"'))
  })
})

describe('0gg：價錢與折', () => {
  it('商店的物品詳情不再寫目錄價（no-price）；折寫成 (100 − off) / 10：off 15 是 8.5 折、off 0 不寫', () => {
    expect(ShopSrc).toContain('no-price')
    expect(ShopSrc).toContain('const dealFold = (off: number): string => String((100 - off) / 10)')
    expect(ShopSrc).not.toContain('打 {{100 - d.off}} 折')
    expect(ShopSrc).toContain('v-if="d.off > 0"')
    const fold = (off: number): string => String((100 - off) / 10)
    expect([fold(15), fold(20), fold(10)]).toEqual(['8.5', '8', '9'])
  })
  it('地圖切區：點區的時候告訴右欄（emit go，帶這個區的街區）', () => {
    expect(CityMapSrc).toContain('function pickDistrict')
    expect(CityMapSrc).toContain("emit('go'")
    expect(CityMapSrc.match(/pickDistrict\(/g)!.length).toBeGreaterThanOrEqual(3)
  })
})

describe('0gj：結算卡不露代號、成人場景用詞一致', () => {
  const report = {
    id: 'r1', actor: 'pc', outcome: { result: 'done', summary: 'x' }, changes: [], timeline: [{ tag: 'scene.end', data: { reason: 'skip', fit: 24, pairs: { tmp_4_a: { fit: 24, rating: '不合', affinity: -1 } } } }],
  } as never
  it('已經離場的臨時角色（tmp_4_a）名字查不到：寫「對方」，不是代號；查得到就用名字', () => {
    const d = debriefOf(report, () => [], () => '不合', (id) => id)
    expect(d.rows[0]!.name).toBe('對方')
    const d2 = debriefOf(report, () => [], () => '不合', (id) => (id === 'tmp_4_a' ? '潔西卡·懷特' : id))
    expect(d2.rows[0]!.name).toBe('潔西卡·懷特')
  })
  it('設定頁生圖路由那一列叫「成人場景」，和失敗訊息「成人場景沒有設定生圖服務」同一個詞', () => {
    expect(ImageSrc).toContain('<span class="nm">成人場景</span>')
  })
})
