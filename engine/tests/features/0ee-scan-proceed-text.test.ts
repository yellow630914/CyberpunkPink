// 不變式 2932（dev/work/0ee-scan-proceed-text.md）。
// 驗收測試：dev/work/0ee-scan-proceed-text.md（cpp-feature）。
// 閘門掃描「照常過」的選項字：通用、短，不列物品名，也不特別寫「這次過不了」；規則（沒收、敵對值上升、這次過不了）不變。
// 事件的選項（eventView）與掃橋的框（scanView）用同一句。內容一律用測試自帶的最小假資料，義體與沉溺用替身。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Origin, Report } from '../../src'
import { chooseOption, directorFeature, eventRunFeature, eventView, openEventOf } from '../../src/features/director'
import { scanView, securityFeature } from '../../src/features/security'
import type { PersonAnswer, ScanSetup } from '../../src/features/security'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const FACTIONS = [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp', bribe: true }]
const DISTRICTS = [{ id: 'test', name: '測試區' }]
const SKILLS = [{ id: 'perform', name: '表演', attr: 'charm', desc: '演一個你不是的人。' }]
const item = (id: string, more: Rec = {}) => ({ id, name: id, desc: `${id}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
const PACK: ContentPack = { id: 'proceed_text_test', content: { skill: SKILLS, faction: FACTIONS, district: DISTRICTS, item: [item('it_gun', { name: '改裝手槍', legal: 'banned' })] } as unknown as ContentPack['content'] }
const DISTRICT_KIND: Feature = { id: 'test_districts', install: (k) => k.content.defineKind({ kind: 'district', owner: 'test', validate: () => [] }) }

const GUN_NAME = '改裝手槍'
const CYBER_NAMES = ['登記義眼', '違禁義臂']
const carryingGun: Feature = { id: 'carry_gun', install: (k) => k.hooks.on('scan.carried', 'carry_gun', () => [{ item: 'it_gun', name: GUN_NAME, legal: 'banned' }]) }
const answers = (a: PersonAnswer): Feature => ({ id: 'person_stub', install: (k) => k.hooks.on('scan.person', 'person_stub', () => a) })
const shown = (n: number): Feature => ({ id: 'sink_stub', install: (k) => k.stats.defineStat({ id: 'sink_shown', owner: 'sink_stub', name: '別人看到的沉溺', base: () => n, min: 0 }) })
const caller: Feature = { id: 'caller', install: (k) => k.hooks.on('activity.end', 'caller', () => undefined) }

const REGISTER = { uid: 'c1', name: '登記義眼', legal: 'register', registered: false }
const BANNED = { uid: 'c2', name: '違禁義臂', legal: 'banned', registered: false }

interface Opts { features?: Feature[]; sink?: number; inv?: Array<{ id: string; qty: number }>; hostility?: number }
const make = (o: Opts = {}) => makeGame({
  features: [DISTRICT_KIND, directorFeature, eventRunFeature, securityFeature, caller, ...(o.features ?? [])],
  content: [PACK], seed: 7,
  pc: { skills: { perform: 1 }, ...(o.sink !== undefined ? { sink: o.sink } : {}) } as never,
  patch: { money: { cred: 0, cash: 5000 }, time: { day: 3, hour: 10, minute: 0 }, ...(o.inv ? { inventory: o.inv } : {}) } as Partial<GameState>,
}).game
type G = ReturnType<typeof make>

const gate = (o: Partial<ScanSetup> = {}): ScanSetup => ({ point: 'gate_a', name: '企業大門', strength: 2, faction: 'f_alpha', ...o })
const scan = (g: G, setup: ScanSetup = gate()): Report[] => g.launch('scan', setup, { by: 'caller', ref: 'gate1', ext: {} } as Origin)
/** 事件上「照常過」的字（同時檢查 scanView 的選項是同一句）。 */
const proceedOf = (g: G): string => {
  const ev = eventView(g.k, g.state)!.options.find((o) => o.id === 'proceed')!.text
  expect(scanView(g.k, g.state)!.options.find((o) => o.id === 'proceed')!.text).toBe(ev)
  return ev
}
// 長度上限：五項全中的最長一句是 42 個字（舊的寫法單一件違禁品就 30 字以上、全中超過 90 字）；只有沒收一項時不超過 24
const MAX_LEN = 45
const MAX_LEN_FEW = 24

describe('0ee 閘門掃描「照常過」的選項字', () => {
  it('違禁物：「照常過（沒收違禁品、敵對值上升）」，不列物品名', () => {
    const g = make({ features: [carryingGun], inv: [{ id: 'it_gun', qty: 1 }] })
    scan(g)
    expect(openEventOf(g.state)).not.toBeNull()
    expect(proceedOf(g)).toBe('照常過（沒收違禁品、敵對值上升）')
  })

  it('違禁物、這個點沒有勢力在看：只寫沒收（不會有敵對值）', () => {
    const g = make({ features: [carryingGun], inv: [{ id: 'it_gun', qty: 1 }] })
    scan(g, gate({ faction: undefined }))
    expect(proceedOf(g)).toBe('照常過（沒收違禁品）')
  })

  it('義體：沒登記的登記類只寫罰金；違禁的只寫鎖住的小時數（不寫「這次過不了」）；都帶敵對值上升', () => {
    const a = make({ features: [answers({ cyber: { count: 1, items: [REGISTER] } })] })
    scan(a)
    expect(proceedOf(a)).toBe('照常過（義體罰現金 200 元、敵對值上升）')
    const b = make({ features: [answers({ cyber: { count: 1, items: [BANNED] } })] })
    scan(b)
    expect(proceedOf(b)).toBe('照常過（義體鎖 24 小時、敵對值上升）')
    expect(proceedOf(b)).not.toContain('過不了')
  })

  it('沉溺：讀到的值夠高，寫「沉溺記一筆」', () => {
    const g = make({ sink: 70, features: [shown(70)] })
    scan(g, gate({ reads: ['sink'] }))
    expect(proceedOf(g)).toBe('照常過（沉溺記一筆、敵對值上升）')
  })

  it('組合：照順序（沒收、義體鎖、義體罰、沉溺、敵對值）用頓號接，不重複寫敵對值', () => {
    const g = make({
      sink: 70, inv: [{ id: 'it_gun', qty: 1 }],
      features: [carryingGun, shown(70), answers({ cyber: { count: 2, items: [REGISTER, BANNED] } })],
    })
    scan(g, gate({ reads: ['cyber', 'sink'] }))
    const t = proceedOf(g)
    expect(t).toBe('照常過（沒收違禁品、義體鎖 24 小時、義體罰現金 200 元、沉溺記一筆、敵對值上升）')
    expect(t.match(/敵對值/g)).toHaveLength(1)
  })

  it('什麼都不會發生（只是被認出來）：就只有「照常過」，沒有括號', () => {
    const g = make({ features: [] })
    g.state.meters.hostility = { f_alpha: 20 } as never
    scan(g)
    expect(openEventOf(g.state)).not.toBeNull()
    expect(proceedOf(g)).toBe('照常過')
  })

  it('每一種情況都不含物品名與義體名、不寫「過不了」、長度在上限內', () => {
    const cases: Array<() => G> = [
      () => { const g = make({ features: [carryingGun], inv: [{ id: 'it_gun', qty: 1 }] }); scan(g); return g },
      () => { const g = make({ features: [answers({ cyber: { count: 2, items: [REGISTER, BANNED] } })] }); scan(g); return g },
      () => { const g = make({ sink: 70, inv: [{ id: 'it_gun', qty: 1 }], features: [carryingGun, shown(70), answers({ cyber: { count: 2, items: [REGISTER, BANNED] } })] }); scan(g, gate({ reads: ['cyber', 'sink'] })); return g },
    ]
    for (const [i, run] of cases.entries()) {
      const t = proceedOf(run())
      if (i === 0) expect(t.length).toBeLessThanOrEqual(MAX_LEN_FEW)
      for (const name of [GUN_NAME, ...CYBER_NAMES]) expect(t).not.toContain(name)
      expect(t).not.toContain('過不了')
      expect(t).not.toContain('阿爾法')
      expect(t.length).toBeLessThanOrEqual(MAX_LEN)
    }
  })

  it('規則沒變：選了照常過還是沒收、敵對值 +10、這次沒過', () => {
    const g = make({ features: [carryingGun], inv: [{ id: 'it_gun', qty: 1 }] })
    scan(g)
    g.commit(chooseOption(g.k, g.state, 'proceed'))
    expect(g.state.inventory.find((i) => i.id === 'it_gun')).toBeUndefined()
    expect(g.state.meters.hostility?.f_alpha).toBe(10)
  })
})

describe('事件的字寫明每一樣東西的判定（r53 0033、0035；長局 L10 0202）', () => {
  const carry = (id: string, name: string, legal: string): Feature => ({ id: `carry_${id}`, install: (k) => k.hooks.on('scan.carried', `carry_${id}`, () => [{ item: id, name, legal }]) })
  it('登記類寫放行、許可類沒執照與違禁的寫會被沒收，和掃橋的框同一句', () => {
    const g = make({ features: [carry('it_a', '通用手槍', 'register'), carry('it_b', '軍用步槍', 'permit'), carryingGun] })
    const opened = scan(g)
    const text = eventView(g.k, g.state)!.text
    expect(text).toContain('通用手槍（登記類，放行）、軍用步槍（許可類，你沒有執照，會被沒收）、改裝手槍（違禁，會被沒收）有反應。')
    // 給 AI 的開場也是這一段
    expect(JSON.stringify(opened)).toContain('通用手槍（登記類，放行）')
  })
})
