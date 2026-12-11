// 驗收測試：dev/work/0bb-gear-detail.md（cpp-ui）。
// 不變式 2842：建角第 6 步「橋與義體」和第 9 步「錢與裝備」用同一個排序與篩選列（分類、搜尋、部位、只看買得到的、排序）。
// 不變式 2843：義體與裝備的詳細性能與功用（規格、被動效果、戰鬥行動、道具用法）由同一個元件 ItemInfo 顯示，內容與數字是引擎或資料的。
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { NO_FILTER, arrange, categoryChoices, isFiltered, matchesQuery, slotChoices, type PickCard } from '../../src/lib/gearPickView'
import { itemInfoOf, opText, type InfoNames } from '../../src/lib/itemInfo'
import { useEngine } from '../../src/stores/engine'
import CyberStep from '../../src/components/creation/CyberStep.vue'
import GearStep from '../../src/components/creation/GearStep.vue'
import ItemInfo from '../../src/components/ItemInfo.vue'
import type { CreationDraft } from '@engine/src/features/creation'
import cyberSrc from '../../src/components/creation/CyberStep.vue?raw'
import gearSrc from '../../src/components/creation/GearStep.vue?raw'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import clinicSrc from '../../src/dialogs/ClinicDialog.vue?raw'
import bodyTabSrc from '../../src/dialogs/character/BodyTab.vue?raw'
import gearTabSrc from '../../src/dialogs/character/GearTab.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const NAMES: InfoNames = {
  attr: (id) => ({ body: '體格', reflex: '反射' }[id] ?? id), skill: (id) => id, status: (id) => ({ stun: '暈眩' }[id]), brand: (b) => `牌:${b}`,
  content: (kind, id) => (kind === 'weapon_class' && id === 'pistol' ? '手槍' : undefined), partType: (t) => `零件:${t}`,
}
const card = (id: string, o: Partial<PickCard> = {}): PickCard => ({ id, grade: 1, points: 1, price: 100, slots: [], block: null, ...o })

describe('篩選與搜尋（lib/gearPickView）', () => {
  const list = [
    card('a', { name: '義眼 瞄準', desc: '夜視與瞄準', brand: 'ogawa', slots: ['eye'], category: 'cyber', points: 3 }),
    card('b', { name: '義臂', desc: '加強握力', brand: 'ogawa', slots: ['arm'], category: 'cyber', points: 1, block: '不是你的出身。' }),
    card('c', { name: '腦橋', desc: '四類容量', brand: 'lace', slots: ['bridge'], category: 'bridge', points: 2 }),
  ]
  it('搜尋：每個詞都要出現（名字、說明、牌子、部位名），不分大小寫', () => {
    expect(arrange(list, 'default', { ...NO_FILTER, query: '瞄準' }, []).map((c) => c.id)).toEqual(['a'])
    expect(arrange(list, 'default', { ...NO_FILTER, query: 'OGAWA 握力' }, []).map((c) => c.id)).toEqual(['b'])
    expect(arrange(list, 'default', { ...NO_FILTER, query: '手臂' }, []).map((c) => c.id)).toEqual(['b'])
    expect(arrange(list, 'default', { ...NO_FILTER, query: '  ' }, []).length).toBe(3)
    expect(matchesQuery({ slots: [] }, '任何字')).toBe(false)
  })
  it('分類與部位與只看買得到的可以疊起來；清除後回到全部', () => {
    expect(arrange(list, 'default', { ...NO_FILTER, category: 'cyber' }, []).map((c) => c.id)).toEqual(['a', 'b'])
    expect(arrange(list, 'default', { ...NO_FILTER, category: 'cyber', onlyAvailable: true }, []).map((c) => c.id)).toEqual(['a'])
    expect(arrange(list, 'default', { ...NO_FILTER, slot: 'bridge' }, []).map((c) => c.id)).toEqual(['c'])
    expect(isFiltered(NO_FILTER)).toBe(false)
    expect(isFiltered({ ...NO_FILTER, query: '義' })).toBe(true)
    expect(isFiltered({ ...NO_FILTER, category: 'bridge' })).toBe(true)
  })
  it('依點數排序（低到高，同點數保持原順序）', () => {
    expect(arrange(list, 'points', NO_FILTER, []).map((c) => c.id)).toEqual(['b', 'c', 'a'])
  })
  it('選單：分類照出現的順序、部位只列出現過的', () => {
    expect(categoryChoices(list, (c) => `名:${c}`)).toEqual([{ id: 'cyber', name: '名:cyber' }, { id: 'bridge', name: '名:bridge' }])
    expect(slotChoices(list, ['bridge', 'eye', 'arm']).map((o) => o.id)).toEqual(['bridge', 'eye', 'arm'])
  })
})

describe('詳細性能與功用的整理（lib/itemInfo）', () => {
  it('武器：類型、命中、骰數、射程、帶在哪一格，用引擎給的數字；成品（crafted）由元件濾掉', () => {
    const info = itemInfoOf({
      blueprint: { id: 'bp_x', kind: 'weapon', name: '街頭手槍', desc: '一把手槍。', brand: 'b', grade: 2, legal: 'register', price: 900, size: 1, weight: 1.5, carry: 'side', class: 'pistol', require: [], optional: [] } as never,
      facts: { weapon: { id: 'x', name: 'x', class: 'pistol', dice: 2, flat: 1, type: 'ballistic', range: [1, 4], pierce: 1, hit: 2, mag: { now: 12, max: 12 }, attr: 'reflex', skill: 'firearms', coverMult: 1, traits: [] } as never },
    }, NAMES)!
    const by = Object.fromEntries(info.rows.map((r) => [r.key, r.value]))
    expect(info.typeName).toBe('武器')
    expect(by.class).toBe('手槍')
    expect(by['w.命中']).toBe('+2')
    expect(by['w.骰數']).toBe('2d6+1')
    expect(by['w.射程']).toBe('1～4')
    expect(by['w.彈匣']).toBe('12')
    expect(by.carry).toBe('副武器')
    expect(by.legal).toBe('登記')
    expect(info.desc).toBe('一把手槍。')
  })
  it('護甲：護甲值是引擎的 stockFacts，佔格與重量級照設計圖', () => {
    const info = itemInfoOf({ blueprint: { id: 'bp_a', kind: 'armor', name: '防彈背心', desc: '', brand: 'b', grade: 2, legal: 'free', price: 500, size: 2, weight: 3, covers: ['upper'], weight_class: 'medium', conceal: 2, require: [], optional: [] } as never, facts: { armor: 3.5 } }, NAMES)!
    const by = Object.fromEntries(info.rows.map((r) => [r.key, r.value]))
    expect(by.armor).toBe('3')
    expect(by.covers).toBe('上身')
    expect(by.wclass).toBe('中')
    expect(by.conceal).toBe('2')
  })
  it('義體：部位、侵入度、沉溺成本、授權鎖、被動效果、戰鬥行動與開關', () => {
    const info = itemInfoOf({
      blueprint: {
        id: 'bp_c', kind: 'cyberware', name: '反射加速器', desc: '神經層的加速。', brand: 'b', grade: 3, legal: 'free', price: 4000, size: 0, weight: 0, slot: 'brain', invasiveness: 'invasive', sink_cost: 4, lock: 'subscription', upkeep_weekly: 200,
        effects: [{ attr: 'reflex', amount: 1 }], require: [], optional: [],
      } as never,
      battle: {
        actions: [{ id: 'cool', name: '冷卻', icon: 'x', ap: 1, uses: { battle: 2 }, do: [{ op: 'vent', amount: 3 }, { op: 'status', status: 'stun', rounds: 1 }] }],
        toggle: { id: 'boost', name: '加速', icon: 'x', levels: false, upkeep: 2, mods: [{ mod: 'initiative', amount: 2 }] },
        scaling: [], vs: [], pump: { doses: 3 },
      },
    }, NAMES)!
    const by = Object.fromEntries(info.rows.map((r) => [r.key, r.value]))
    expect(info.typeName).toBe('義體')
    expect(by.part).toBe('腦')
    expect(by.invasiveness).toBe('侵入')
    expect(by.sink).toBe('4')
    expect(by.lock).toContain('訂閱')
    expect(by.upkeep).toBeTruthy()
    expect(info.effects).toEqual(['體格 +1'.replace('體格', '反射')])
    expect(info.actions[0]).toMatchObject({ name: '冷卻', cost: '1 點行動點・每場 2 次' })
    expect(info.actions[0]!.text).toContain('散熱 +3')
    expect(info.actions[0]!.text).toContain('暈眩')
    expect(info.extras.join('\n')).toContain('開關「加速」')
    expect(info.extras.join('\n')).toContain('藥泵：一座放 3 劑')
    expect(info.plain).toBe(false)
  })
  it('道具：怎麼用（行動點、對象、距離、效果）與標籤；甲板與橋的數字', () => {
    const med = itemInfoOf({ item: { id: 'it_m', name: '急救噴劑', desc: '止血。', category: 'consumable', grade: 1, size: 1, legal: 'free', price: 50, tags: ['medical'], use: { ap: 1, ap_other: 2, target: 'ally', range: [0, 1], effects: [{ op: 'heal', amount: 6 }] } } as never }, NAMES)!
    expect(med.uses[0]).toContain('1 點行動點（替旁人用 2 點）')
    expect(med.uses[0]).toContain('一位盟友')
    expect(med.uses[1]).toContain('回復生命 +6')
    expect(med.tags).toEqual(['醫療']) // 0ik：標籤顯示中文名，不露代碼
    const deck = itemInfoOf({ blueprint: { id: 'bp_d', kind: 'cyberware', name: '甲板', desc: '', brand: '', grade: 2, legal: 'free', price: 1, size: 0, weight: 0, slot: 'brain', deck: { slots: 4, firewall: 3, ram: { max: 8, regen: 2 }, cooling: 1 }, require: [], optional: [] } as never }, NAMES)!
    const by = Object.fromEntries(deck.rows.map((r) => [r.key, r.value]))
    expect(deck.typeName).toBe('甲板')
    expect(by['deck.slots']).toBe('4')
    expect(by['deck.ram']).toBe('8（每回合回 2）')
  })
  it('零件：數值、代價與標記；查不到內容是 null；沒有功用的寫「沒有額外的效果」', () => {
    const part = itemInfoOf({ part: { id: 'p', name: '槍管', type: 'barrel', material: 'mech', brand: 'b', grade: 2, price: 100, legal: 'free', cells: 1, stats: { damage: 1 }, weight: 1, size: 1, state: 'new', drawback: { hit: -1 } } as never }, NAMES)!
    expect(part.rows.some((r) => r.key === 'stat.damage')).toBe(true)
    expect(part.rows.some((r) => r.key === 'drawback.hit' && r.value === '-1')).toBe(true)
    expect(itemInfoOf({}, NAMES)).toBeNull()
    const plain = itemInfoOf({ item: { id: 'it_t', name: 'T 恤', desc: '', category: 'clothing', grade: 1, size: 1, legal: 'free', covers: ['upper'], exposure: 1 } as never }, NAMES)!
    expect(plain.plain).toBe(true)
  })
  it('opText：名字加內容上寫的數字、狀態與回合；不認得的 op 用原名', () => {
    expect(opText({ op: 'status', status: 'stun', rounds: 2 }, NAMES)).toBe('施加狀態 暈眩・2 回合')
    expect(opText({ op: 'mystery' }, NAMES)).toBe('mystery')
  })
})

// ---- 用正式包的目錄：每一列都查得到詳情，而且畫面掛上了 ----
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: {}, attrBonus: {}, skills: {}, perks: [], gear: [], cyber: [] } as unknown as CreationDraft

describe('引擎的目錄：每一件義體與裝備都有詳細性能', () => {
  const eng = (() => { setActivePinia(createPinia()); return useEngine() })()
  const cat = eng.creation.catalog(DRAFT)
  it('橋、其他義體、裝備的每一列都查得到詳情，有名字、規格列與等級', () => {
    const ids = [...cat.bridges, ...cat.cyber, ...cat.gear.flatMap((g) => g.rows)]
    expect(ids.length).toBeGreaterThan(10)
    for (const r of ids) {
      const info = eng.gear.info(r.id)
      expect(info, r.id).not.toBeNull()
      expect(info!.name).toBeTruthy()
      expect(info!.rows.length, r.id).toBeGreaterThan(0)
    }
  })
  it('義體有部位、侵入度與沉溺成本；至少一件有被動效果或戰鬥行動', () => {
    const infos = cat.cyber.map((r) => eng.gear.info(r.id)!)
    for (const i of infos) for (const k of ['part', 'invasiveness', 'sink']) expect(i.rows.some((x) => x.key === k), `${i.name} ${k}`).toBe(true)
    expect(infos.some((i) => i.effects.length > 0 || i.actions.length > 0 || i.extras.length > 0)).toBe(true)
  })
  it('武器有骰數與射程、護甲有護甲值（引擎算的）', () => {
    const rows = cat.gear.flatMap((g) => g.rows)
    // 正式包的武器目前是物品（說明裡寫了傷害與距離）；設計圖做的武器有 w.* 的列。兩種都要有東西可看
    for (const r of rows.filter((x) => x.category === 'weapon')) {
      const i = eng.gear.info(r.id)!
      expect(i.desc.length > 0 || i.rows.some((x) => x.key === 'w.骰數'), r.id).toBe(true)
    }
    for (const r of rows.filter((x) => x.category === 'armor')) {
      const i = eng.gear.info(r.id)!
      expect(i.rows.some((x) => x.key === 'armor') || i.desc.length > 0, r.id).toBe(true)
    }
  })
  it('查不到的 id 是 null（不丟錯）', () => { expect(eng.gear.info('no_such_thing')).toBeNull() })
})

describe('畫面：第 6 步與第 9 步用同一個篩選列，每一件有詳細性能', () => {
  const mount = async (comp: object, props: Record<string, unknown>) => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
    await r.push('/')
    const app = createSSRApp(comp, props)
    app.use(pinia)
    app.use(r)
    return clean(await renderToString(app))
  }
  it('第 6 步（橋與義體）：有搜尋、部位、只看買得到的、排序；橋與義體的卡上有詳細性能的摺疊', async () => {
    const h = await mount(CyberStep, { draft: DRAFT, bridge: undefined, cyber: [], beastLine: '', hasBeast: false })
    for (const k of ['data-pickbar', 'data-pick-query', 'data-pick-slot', 'data-pick-available', 'data-pick-sort']) expect(h, k).toContain(k)
    expect(h).toContain('data-iinfo=')
    expect(h).toContain('詳細性能與功用')
    expect(h).toContain('data-bridge=')
  })
  it('第 9 步（錢與裝備）：多了搜尋與分類；每一件有詳細性能的摺疊', async () => {
    const h = await mount(GearStep, { draft: DRAFT, gear: [] })
    for (const k of ['data-pickbar', 'data-pick-query', 'data-pick-category', 'data-pick-slot', 'data-pick-available', 'data-pick-sort']) expect(h, k).toContain(k)
    expect(h).toContain('data-iinfo=')
  })
  it('ItemInfo 元件：直接展開時有規格列；查不到內容時什麼都不畫', async () => {
    const eng = (() => { setActivePinia(createPinia()); return useEngine() })()
    const id = eng.creation.catalog(DRAFT).cyber[0]!.id
    const h = await mount(ItemInfo, { id })
    expect(h).toContain('data-iinfo-row')
    expect(h).not.toContain('<details')
    expect(await mount(ItemInfo, { id: 'no_such_thing' })).not.toContain('data-iinfo')
  })
  it('元件只編排：篩選列與詳情元件被各處掛上，不在元件裡寫規則', () => {
    expect(cyberSrc).toContain('<PickBar')
    expect(cyberSrc).toContain('<ItemInfo')
    expect(gearSrc).toContain('<PickBar')
    expect(gearSrc).toContain('<ItemInfo')
    expect(bagSrc).toContain('<ItemInfo')
    expect(shopSrc).toContain('<ItemInfo')
    expect(clinicSrc).toContain('<ItemInfo')
    expect(bodyTabSrc).toContain('<ItemInfo')
    expect(gearTabSrc).toContain('<ItemInfo')
  })
})
