// 畫面雜項批 A（dev/work/ui-misc-a.md）。不變式 3050～3052。
//   0go-4 購物車的槍不露 id；0go-6 背包：已裝上的按鈕變「卸下」、價錢是參考價不用錢包圖示；0go-10／0gr-7 灰掉與區域狀態的原因直接寫出來；
//   0gq④ 空手提示不算夥伴手上的槍；0gq⑤ 沒有街區圖時說清楚；0fd K11 路線不露內部代號；0fd 讀檔後關視窗、標題的存檔數含快速存檔、「+ -1」。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查；規則（能不能裝、誰帶著、原因）都是引擎的，這裡只看畫面有沒有把引擎的話寫出來。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack, ItemStack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import BagDialog from '../../src/dialogs/BagDialog.vue'
import HereOptions from '../../src/components/HereOptions.vue'
import DistrictStateTags from '../../src/components/DistrictStateTags.vue'
import ShopDialogSrc from '../../src/dialogs/ShopDialog.vue?raw'
import MainScreenSrc from '../../src/screens/MainScreen.vue?raw'
import LogViewSrc from '../../src/components/LogView.vue?raw'
import { trackChose } from '../../src/lib/commissionView'
import { weaponHint } from '../../src/lib/gearView'
import type { TrackNode } from '@engine/src/features/commission'

const bp = (id: string, kind: string, more: Record<string, unknown>) => ({ id, kind, name: `${id}名`, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const PACK: ContentPack = {
  id: 'ui_misc_a',
  content: {
    blueprint: [bp('bp_pistol', 'weapon', { name: '測試手槍', grade: 3, class: 'pistol', carry: 'side', require: [{ type: 'barrel' }] })],
    part: [{ id: 'pt_barrel', name: 'pt_barrel名', type: 'barrel', material: 'mech', brand: 'starbelle', grade: 3, price: 100, legal: 'free', cells: 1, stats: { damage: 3, range_far: 1 }, weight: 1, size: 1, state: 'new' }],
  },
}
const made = (uid: string): ItemStack => ({ id: 'bp_pistol', qty: 1, data: { uid, parts: { barrel: 'pt_barrel' } } })
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const s = made('g1')
  expect(e.commit({ summary: '放進背包。', changes: [{ op: 'item', id: s.id, qty: 1, data: s.data }] })).toBeNull()
  return { pinia, e }
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string): string => h.replace(/<[^>]+>/g, '')

describe('0go-6 背包：已裝上的按鈕、參考價', () => {
  it('沒裝時「裝上（…）」；裝上之後同一個按鈕變「卸下（…）」；價錢欄是「參考價」、沒有錢包圖示', async () => {
    const { pinia, e } = setup()
    const before = await html(pinia, BagDialog, { entryId: 1, select: 'g1' })
    expect(text(before)).toContain('裝上（')
    expect(text(before)).not.toContain('卸下（')
    expect(text(before)).toContain('參考價')
    const priceCell = before.slice(before.indexOf('data-price'), before.indexOf('data-price') + 160)
    expect(priceCell).not.toContain('<svg')
    expect(e.gear.equip('g1')).toBeNull()
    const after = await html(pinia, BagDialog, { entryId: 1, select: 'g1' })
    expect(text(after)).toContain('卸下（')
    expect(after).toContain('data-worn="on"')
    expect(e.gear.unequip('g1')).toBeNull()
  })
})

describe('0go-10／0gr-7 原因直接寫出來', () => {
  it('灰掉的「這裡」選項把引擎的原因寫在按鈕裡（手機沒有滑鼠停上去）；能按的沒有', async () => {
    const { pinia } = setup()
    const h = await html(pinia, HereOptions, { options: [{ id: 'a', name: '進去：店', reason: '現在沒有開。營業時間：上午～下午（07:00～19:00）。', run() {} }, { id: 'b', name: '買賣', run() {} }] })
    expect(h.match(/data-opt-why/g)?.length).toBe(1)
    expect(text(h)).toContain('現在沒有開。營業時間：上午～下午（07:00～19:00）。')
  })
  it('區域狀態：有原因（why）寫原因，沒有就寫這種狀態的那一句', async () => {
    const { pinia } = setup()
    const h = await html(pinia, DistrictStateTags, { rows: [{ key: 'a', name: '封鎖', leftText: '剩 22 小時', text: '這一區的橋接區被封住。', why: '幫派衝突' }, { key: 'b', name: '戒嚴', leftText: '剩 2 天', text: '市警在路口盤查。' }] })
    expect(text(h)).toContain('幫派衝突')
    expect(text(h)).not.toContain('這一區的橋接區被封住。')
    expect(text(h)).toContain('市警在路口盤查。')
  })
})

describe('0gq④ 空手提示不算夥伴手上的槍', () => {
  it('背包裡的武器引擎說帶不了（夥伴帶著）：提示是「手上沒有武器…買一把」，不是「選攜帶格帶上」', async () => {
    const { e } = setup()
    const inv = e.gear.inventory()
    const gear = e.gear.of()
    const ok = weaponHint(e.gear.look as never, inv, gear, () => true)
    const no = weaponHint(e.gear.look as never, inv, gear, () => false)
    expect(ok?.kind).toBe('in_bag')
    expect(no?.kind).toBe('none')
    expect(no?.text).not.toContain('二手武器攤')
  })
})

describe('0fd K11 路線不露內部代號', () => {
  const node = (branch?: string): TrackNode => ({ index: 0, name: '第一段', state: 'done', known: true, decisive: false, chose: { face: 'meat', ...(branch ? { branch } : {}) } })
  it('查得到分支名就寫；查不到（名字回空字串或回 id）只寫面', () => {
    expect(trackChose(node('assault'), () => '正面強攻')).toBe('你：現實・正面強攻')
    expect(trackChose(node('back_s1'), () => '')).toBe('你：現實')
    expect(trackChose(node('back_s1'), (id) => id)).toBe('你：現實')
    expect(trackChose(node(), () => 'x')).toBe('你：現實')
    // 引擎給的名字優先（讀檔後畫面記的已經沒了）
    expect(trackChose({ ...node('back_s1'), chose: { face: 'meat', branch: 'back_s1', name: '後門' } }, () => '')).toBe('你：現實・後門')
  })
  it('長局第二輪 B12：潛行、交涉沒過（照強攻走）寫明，過了的照舊', () => {
    const rolled = (roll: 'pass' | 'fail'): TrackNode => { const n = node('sneak'); return { ...n, chose: { ...n.chose!, roll } } }
    expect(trackChose(rolled('fail'), () => '潛進去')).toBe('你：現實・潛進去（沒成，改強攻）')
    expect(trackChose(rolled('pass'), () => '潛進去')).toBe('你：現實・潛進去')
  })
})

describe('原始碼層面的幾處（畫面行為在瀏覽器驗）', () => {
  it('0go-4：購物車的名字查優惠與藍圖，不露 id', () => {
    expect(ShopDialogSrc).toContain('view.value?.deals.find((d) => d.item === id)?.name ?? itemName(e.contentName, id)')
  })
  it('0gq⑤：沒有街區圖時，委託進行中說在委託裡，不寫「現在不在街區上」', () => {
    expect(MainScreenSrc).not.toContain('現在不在街區上')
    expect(MainScreenSrc).toContain('data-no-grid="commission"')
  })
  it('0fd：擲骰明細的負加值寫成「− 1」不是「+ -1」', () => {
    expect(LogViewSrc).toContain("e.roll.mod < 0 ? '−' : '+'")
  })
})
