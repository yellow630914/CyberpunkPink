// v0.1.9 H11（retest-v019 的 C 組）：假身分的字、後門的字。規則都不變，只看寫給玩家的那一句和實際結算對不對得上。
//   一、掃橋的「用假身分」：身上有會被沒收、會鎖、會罰的，選項照寫代價，框裡那一步也不標「過」；一次性的寫用一次就沒了。
//   二、做預備那一刻的紀錄和「現在準備好的」同一句；後門綁了委託之後寫的是第一段潛入，不是每一場。
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Origin } from '../../src'
import { abilitiesFeature, prep, prepView } from '../../src/features/abilities'
import { chooseOption, directorFeature, eventRunFeature, eventView } from '../../src/features/director'
import { scanView, securityFeature } from '../../src/features/security'
import type { PersonAnswer, ScanSetup } from '../../src/features/security'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const item = (id: string, more: Rec = {}) => ({ id, name: id, desc: `${id}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
const ab = (id: string, name: string, o: Rec): Rec => ({ id, name, path: 'tg_h11', category: 'net', tier: 1, layer: 'front', after: 'h11_sig', kind: 'prep', cap: 1, cells: 0, xp: 20, use: {}, text: '說明', meat: null, net: null, opinion: null, ...o })
const PACK = { id: 'h11', content: {
  skill: [{ id: 'perform', name: '表演', attr: 'charm', desc: '演一個你不是的人。' }],
  faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp', bribe: true }],
  district: [{ id: 'test', name: '測試區' }],
  item: [item('it_gun', { name: '改裝手槍', legal: 'banned' }), item('fk1', { name: '一次性假身分', grade: 1, tags: ['fake_id'] }), item('fk2', { name: '假身分', grade: 2, tags: ['fake_id'] })],
  path: [{ id: 'tg_h11', name: '甲路', tree: '甲樹', category: 'net', domains: { meat: 'weak', net: 'strong', opinion: 'none' }, signature: 'h11_sig', resonance: [1, 2, 3, 4, 5].map((tier) => ({ tier, text: `第 ${tier} 階`, cells: 0 })) }],
  ability: [
    ab('h11_sig', '招牌', { layer: 'signature', after: undefined, kind: 'passive', net: { mods: [{ kind: 'hit', value: 1 }] } }),
    ab('h11_door', '後門', { prep: { slot: 1, scope: 'commission', net: { trace_start: -15 } } }),
    ab('h11_mask', '面具', { prep: { slot: 1, scope: 'commission', meat: { mods: [{ kind: 'hit', value: 1 }] } } }),
    ab('h11_gun', '擦槍', { prep: { slot: 1, scope: 'next_battle', meat: { mods: [{ kind: 'hit', value: 1 }] } } }),
  ],
} } as unknown as ContentPack
const DISTRICT_KIND: Feature = { id: 'test_districts', install: (k) => k.content.defineKind({ kind: 'district', owner: 'test', validate: () => [] }) }
const carryingGun: Feature = { id: 'carry_gun', install: (k) => k.hooks.on('scan.carried', 'carry_gun', ({ state }) => (state.inventory.some((i) => i.id === 'it_gun') ? [{ item: 'it_gun', name: '改裝手槍', legal: 'banned' }] : [])) }
const answers = (a: PersonAnswer): Feature => ({ id: 'person_stub', install: (k) => k.hooks.on('scan.person', 'person_stub', () => a) })
const caller: Feature = { id: 'caller', install: (k) => k.hooks.on('activity.end', 'caller', () => undefined) }

const make = (inv: string[], features: Feature[] = [], hostility = 0) => makeGame({
  features: [DISTRICT_KIND, directorFeature, eventRunFeature, securityFeature, abilitiesFeature, carryingGun, caller, ...features], content: [PACK], seed: 7,
  pc: { skills: { perform: 1 }, ext: { abilities: { xp: 0, learned: ['h11_sig', 'h11_door', 'h11_mask', 'h11_gun'], equipped: ['h11_sig', 'h11_door', 'h11_mask', 'h11_gun'], spent: { tg_h11: 60 } } } } as never,
  patch: { inventory: inv.map((id) => ({ id, qty: 1 })), meters: { hostility: { f_alpha: hostility } } } as unknown as Partial<GameState>,
}).game
type G = ReturnType<typeof make>
const scan = (g: G, o: Partial<ScanSetup> = {}): void => { g.launch('scan', { point: 'gate_a', name: '企業大門', strength: 2, faction: 'f_alpha', ...o }, { by: 'caller', ref: 'gate1', ext: {} } as Origin) }
/** 「用假身分」的字（事件與掃橋的框是同一句）與框裡那一步。 */
const fake = (g: G) => {
  const view = scanView(g.k, g.state)!
  const text = view.options.find((o) => o.id === 'fake')!.text
  expect(eventView(g.k, g.state)!.options.find((o) => o.id === 'fake')!.text).toBe(text)
  return { text, step: view.steps.find((s) => s.id === 'fake')! }
}
const has = (g: G, id: string): boolean => g.state.inventory.some((i) => i.id === id)

describe('不變式 5179：掃橋的「用假身分」寫出蓋不掉的代價', () => {
  it('身上有違禁品：寫照樣沒收，那一步標「注意」；選了真的沒收，留得住的假身分還在', () => {
    const g = make(['it_gun', 'fk2'])
    scan(g)
    const { text, step } = fake(g)
    expect(text).toBe('用假身分（假身分）：蓋得過身分，照樣沒收違禁品、敵對值上升。')
    expect(step).toMatchObject({ state: 'attention', note: '假身分的等級夠，只蓋得過身分，蓋不掉身上的東西與義體。' })
    g.commit(chooseOption(g.k, g.state, 'fake'))
    expect([has(g, 'it_gun'), has(g, 'fk2')]).toEqual([false, true])
  })

  it('一次性的：不管有沒有違禁品都寫用一次就沒了，選了真的用掉', () => {
    const a = make(['it_gun', 'fk1'])
    scan(a, { strength: 1 })
    expect(fake(a).text).toBe('用假身分（一次性假身分）：蓋得過身分，照樣沒收違禁品、敵對值上升；用一次就沒了。')
    a.commit(chooseOption(a.k, a.state, 'fake'))
    expect([has(a, 'it_gun'), has(a, 'fk1')]).toEqual([false, false])
    const b = make(['fk1'], [], 20)
    scan(b, { strength: 1 })
    expect(fake(b).text).toBe('用假身分（一次性假身分）：等級夠，直接過；用一次就沒了。')
  })

  it('低一級要擲：難度照寫，代價接在後面；違禁的義體寫鎖幾小時', () => {
    const g = make(['fk1'], [answers({ cyber: { count: 1, items: [{ uid: 'c2', name: '違禁義臂', legal: 'banned', registered: false }] } })])
    scan(g)
    const { text, step } = fake(g)
    expect(text).toMatch(/^用假身分（一次性假身分）：要擲表演，難度 17；蓋得過身分，照樣義體鎖 24 小時、敵對值上升；用一次就沒了。$/)
    expect(step.note).toContain('難度 17；只蓋得過身分')
  })

  it('沒有代價的照舊「等級夠，直接過」、標「過」；被通緝時走不通，那一步不標「過」', () => {
    const g = make(['fk2'], [], 20)
    scan(g)
    expect(fake(g)).toMatchObject({ text: '用假身分（假身分）：等級夠，直接過。', step: { state: 'pass' } })
    const w = make(['fk2'], [], 100)
    scan(w)
    expect(fake(w)).toMatchObject({ text: '用假身分（假身分）。', step: { state: 'attention', note: '假身分在這裡用不上。' } })
  })
})

describe('不變式 5180：預備的紀錄和「現在準備好的」是同一句', () => {
  it.each([
    ['h11_door', undefined, '下一件委託的第一段潛入帶進去。'],
    ['h11_door', 'job1', '綁的那件委託的第一段潛入帶進去。'],
    ['h11_mask', undefined, '下一場現實戰鬥帶進去，之後同一件委託的每一場都有效。'],
    ['h11_gun', undefined, '下一場現實戰鬥用掉。'],
  ])('%s（委託 %s）：%s', (id, commission, left) => {
    const g = make([])
    const [report] = [g.commit(prep(g.k, g.state, 'pc', id, commission === undefined ? {} : { commission }))]
    expect(JSON.stringify(report)).toContain(`花了 1 個時段。${left}`)
    expect(prepView(g.k, g.state, 'pc')[0]!.left).toBe(left)
  })
})
