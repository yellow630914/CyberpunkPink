// 驗收測試：dev/work/UI-formal-2.md（cpp-ui）。
// 一、存到已有存檔、而且存的是另一個世界的格子：先提醒、確認才覆蓋（空格、同世界、舊存檔的算法）；
// 二、建角的出身說明（名稱、說明、身分、住處、白給、建議組合）讀引擎現在的 origin：正式世界是正式包的，介面不再自己寫一份；
// （0cy 2B-2：示意世界已退役，沒有第二個世界可以選；「另一個世界的存檔」用改過 meta.world 的存檔格模擬，worldClash 在 2D 縮成只剩舊存檔的判斷；示意世界的存檔 2D 起拒絕載入，見下面那一組）
// 三、m5-layers 的 B043 允許清單只放正式包給 data/formal.ts。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { readFileSync } from 'node:fs'
import { FORMAL_BASE } from '../../src/data/formal'
import { originCard, ITEM_KINDS } from '../../src/lib/originCard'
import { packBundle, worldRetiredWhy } from '../../src/lib/engineSave'
import { useEngine } from '../../src/stores/engine'
import { useSaves } from '../../src/stores/saves'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT } from '../whitebox/S5a-helper'
import NewGameScreen from '../../src/screens/NewGameScreen.vue'
import SaveDialog from '../../src/dialogs/SaveDialog.vue'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import creationSrc from '../../src/data/creation.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const mem = new Map<string, string>()
const fakeStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v) },
  removeItem: (k: string) => { mem.delete(k) },
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }] })

beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { window?: unknown }).window })

describe('存檔格被另一個世界的存檔覆蓋', () => {
  /** 把存檔格的 meta.world 改成別的（沒給就是拿掉，當舊存檔）：模擬另一個世界存的格子 */
  const setWorld = (sv: ReturnType<typeof useSaves>, slot: number, world: string | null, label = '別的世界'): void => {
    const o = JSON.parse(sv.slots[slot]!.data)
    if (world === null) delete o.meta.world
    else o.meta.world = world
    sv.slots[slot] = { slot, label, data: JSON.stringify(o) }
  }

  it('worldClash：同世界、空格、讀不出來的格子不提醒；不同世界（含沒有世界欄位的舊存檔當示意世界）回傳兩邊的世界', async () => {
    setActivePinia(createPinia())
    const e = useEngine()
    const sv = useSaves()
    await sv.whenReady
    expect(e.worldKind).toBe('formal') // 測試的建置預設是正式世界（0cy 2A）
    expect(sv.worldClash(0)).toBeNull() // 空格
    await sv.saveTo(0)
    expect(sv.worldClash(0)).toBeNull() // 同世界
    await sv.saveTo(1)
    setWorld(sv, 1, 'demo')
    expect(sv.worldClash(1)).toEqual({ saved: 'demo', now: 'formal' })
    // 舊存檔：meta 沒有 world，當示意世界
    await sv.saveTo(2)
    setWorld(sv, 2, null, '舊的')
    expect(sv.worldClash(2)).toEqual({ saved: 'demo', now: 'formal' })
    // 讀不出來的格子沒有世界可比
    sv.slots[2] = { slot: 2, label: '壞的', data: '{壞' }
    expect(sv.worldClash(2)).toBeNull()
  })

  it('存檔對話框：存到另一個世界的格子先出現提醒、沒有寫入；「再想想」不覆蓋、「覆蓋」才寫', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine(); const sv = useSaves()
    await sv.whenReady
    await sv.saveTo(0)
    setWorld(sv, 0, 'demo') // 另一個世界的存檔
    const before = sv.slots[0]!.data
    expect(e.worldKind).toBe('formal')
    const h = mountHeadless(SaveDialog, { entryId: 1 }, [pinia, router()])
    const s = h.setup()
    await s.save(0)
    expect(s.clash).toMatchObject({ slot: 0, saved: 'demo', now: 'formal' })
    expect(sv.slots[0]!.data).toBe(before)
    s.clash = null // 再想想
    expect(sv.slots[0]!.data).toBe(before)
    await s.save(0)
    await s.save(0, true) // 確認覆蓋
    expect(s.clash).toBeNull()
    expect(JSON.parse(sv.slots[0]!.data).meta.world).toBe('formal')
    // 同世界或空格：直接存，不問
    await s.save(0)
    expect(s.clash).toBeNull()
    await s.save(2)
    expect(s.clash).toBeNull()
    expect(sv.slots[2]).not.toBeNull()
    h.unmount()
  })

  it('設定的存檔分頁同一套：不同世界的格子先問', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine(); const sv = useSaves()
    await sv.whenReady
    await sv.saveTo(1)
    setWorld(sv, 1, 'demo')
    expect(e.worldKind).toBe('formal')
    const h = mountHeadless(SettingsDialog, { entryId: 1 }, [pinia, router()])
    const s = h.setup()
    await s.save(1)
    expect(s.clash).toMatchObject({ slot: 1, saved: 'demo', now: 'formal' })
    await s.save(1, true)
    expect(JSON.parse(sv.slots[1]!.data).meta.world).toBe('formal')
    h.unmount()
  })

  it('packBundle 的 meta.world 是 pack 時引擎的世界（提醒比的就是這一欄）', async () => {
    setActivePinia(createPinia())
    const e = useEngine(); const sv = useSaves()
    await sv.whenReady
    e.pickWorld('formal')
    expect(JSON.parse(sv.pack('手動').raw).meta.world).toBe('formal')
    expect(typeof packBundle).toBe('function')
  })
})

describe('示意世界的存檔拒絕載入（0cy）', () => {
  /** 把一份存檔的 meta.world 改掉（null＝拿掉，當沒有世界欄的舊存檔） */
  const withWorld = (raw: string, world: string | null): string => {
    const o = JSON.parse(raw)
    if (world === null) delete o.meta.world
    else o.meta.world = world
    return JSON.stringify(o)
  }

  it('meta.world 是 demo、沒有這一欄、或是別的字的存檔：loadRaw 回傳原因（寫明示意世界已退役），現在的局完全不動', async () => {
    setActivePinia(createPinia())
    const e = useEngine(); const sv = useSaves()
    await sv.whenReady
    const raw = sv.pack('手動').raw
    const stateOf = (): string => JSON.stringify(JSON.parse(e.save()).state)
    const before = stateOf()
    for (const w of ['demo', null, 'xx']) {
      const why = sv.loadRaw(withWorld(raw, w))
      expect(why, String(w)).toMatch(/示意世界/)
      expect(why, String(w)).toMatch(/退役/)
      expect(stateOf() === before, String(w)).toBe(true)
      expect(e.worldKind).toBe('formal')
    }
  })

  it('格子、快速存檔格、最近一局三條路都一樣被擋；正式世界的存檔照常讀得進來', async () => {
    setActivePinia(createPinia())
    const e = useEngine(); const sv = useSaves()
    await sv.whenReady
    // 沒有角色的局不給讀（0lm-a），假存檔要有主角
    expect(e.newGame({ seed: 7, draft: DRAFT as never, packs: [] })).toEqual([])
    const raw = sv.pack('手動').raw
    const bad = withWorld(raw, 'demo')
    sv.slots[0] = { slot: 0, label: '舊的', data: bad }
    sv.quick = { slot: 0, label: '舊的', data: bad }
    sv.current = { slot: 0, label: '舊的', data: bad }
    expect(sv.loadFrom('slots', 0)).toMatch(/示意世界/)
    expect(sv.quickLoad()).toMatch(/示意世界/)
    expect(sv.loadFrom('current', 0)).toMatch(/示意世界/)
    expect(sv.loadRaw(raw)).toBeNull()
    expect(e.worldKind).toBe('formal')
  })

  it('原因只看存檔記的世界欄，不看存檔裡的任何內容（不是內容審核）', () => {
    expect(worldRetiredWhy({ world: 'formal' })).toBeNull()
    expect(worldRetiredWhy({ world: 'demo' })).toMatch(/示意世界/)
    expect(worldRetiredWhy({})).toMatch(/示意世界/)
  })
})

describe('建角的出身讀引擎現在的 origin', () => {
  const nameOf = (id: string): string | undefined => {
    const c = FORMAL_BASE.content as Rec
    for (const k of ITEM_KINDS) { const x = (c[k] ?? []).find((y: Rec) => y.id === id); if (x) return x.name }
    return undefined
  }

  it('正式世界：七個出身的名稱、說明、住處、白給、建議組合都是正式 origin 的；換出身就換', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    s.pickWorld('formal')
    const ids = (FORMAL_BASE.content as Rec).origin.map((o: Rec) => o.id)
    expect(ids).toEqual(['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'])
    expect(s.eOrigins.map((o: Rec) => o.id)).toEqual(ids)
    for (const id of ids) {
      s.pickOrigin(id)
      const src = (FORMAL_BASE.content as Rec).origin.find((o: Rec) => o.id === id)
      const o = s.origin as Rec
      expect(o.name, id).toBe(src.name)
      expect(o.line, id).toBe(src.line)
      expect(o.home, id).toBe(src.home)
      expect(o.status, id).toBe(src.status === 'citizen' ? '市民' : '無籍')
      expect(o.kitFree.length, id).toBe(src.kit_free.length)
      expect(o.kitFree.every((t: string) => !/^(wear|tool|it|skin|cs)_/.test(t)), `${id} 白給有認得的名字`).toBe(true)
      const sg = src.suggested
      const gearRow = o.suggested.find((r: Rec) => r.label === '裝備')
      expect(gearRow?.items.length ?? 0, id).toBe((sg.gear ?? []).length)
      expect(o.suggested.some((r: Rec) => r.label === '橋'), id).toBe(!!sg.bridge)
    }
    // 蜂巢：建議組合的橋與裝備名字是正式包的
    s.pickOrigin('hive')
    const hive = s.origin as Rec
    expect(hive.suggested.find((r: Rec) => r.label === '橋').items).toEqual([nameOf('cyb_hive_generic_100')])
    expect(hive.suggested.find((r: Rec) => r.label === '裝備').items).toContain(`${nameOf('it_medgel_1')}×2`)
    expect(hive.kitFree).toContain(`${nameOf('it_peachshop_bento')}×2`)
    // 企業的好感是十二家選一：名字是引擎的勢力短名
    s.pickOrigin('corp')
    expect((s.ov as Rec).favor.length).toBe(12)
    h.unmount()
  })

  it('originCard：只排版引擎給的資料；認不得的 id 顯示 id、數量 1 不寫×', () => {
    const c = originCard({ id: 'x', name: 'X', line: 'L', status: 'unregistered', home: 'H', kit_free: [{ id: 'a' }, { id: 'b', qty: 3 }], suggested: { bridge: 'br', gear: [{ id: 'a', qty: 2 }] } }, id => (id === 'a' ? '甲' : undefined))
    expect(c.status).toBe('無籍')
    expect(c.kitFree).toEqual(['甲', 'b×3'])
    expect(c.suggested).toEqual([{ label: '橋', items: ['br'] }, { label: '裝備', items: ['甲×2'] }])
  })

  it('出身的身分附註：originCard 原樣帶出 class_note；沒寫是空字串；規則資料只有企業、歡場、櫻町寫', () => {
    const base = { id: 'x', name: 'X', line: 'L', status: 'citizen', home: 'H' }
    expect(originCard({ ...base, class_note: '曾是社員' }, () => undefined).note).toBe('曾是社員')
    expect(originCard(base, () => undefined).note).toBe('')
    const rules = JSON.parse(readFileSync(new URL('../../../engine/data/rules/origins.json', import.meta.url), 'utf8')) as Array<{ id: string; class_note?: string }>
    const noted = Object.fromEntries(rules.filter(o => o.class_note).map(o => [o.id, o.class_note]))
    expect(Object.keys(noted).sort()).toEqual(['corp', 'pleasure', 'sakura'])
    expect(noted.corp).toBe('曾是社員')
  })

  it('src/data/creation.ts 不再有出身的字（ORIGINS、Origin 型別、各出身的特質與住處）', () => {
    expect(creationSrc).not.toMatch(/export const ORIGINS|export interface Origin\b/)
    expect(creationSrc).not.toContain('蜂巢四號塔的單位')
  })
})

describe('m5-layers B043 的允許清單', () => {
  it('ui/src 裡只有 data/formal.ts import 正式包', () => {
    const f = readFileSync(new URL('../../src/data/formal.ts', import.meta.url), 'utf8')
    expect(f).toMatch(/from '@engine\/packs\/base\/pack\.json'/)
    const t = readFileSync(new URL('../../../engine/tests/smoke/m5-layers.test.ts', import.meta.url), 'utf8')
    expect(t).toContain("@engine/packs/base/pack.json")
    expect(t).toContain("p !== 'data/formal.ts'")
  })
})
