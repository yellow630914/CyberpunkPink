// 白箱 S3 批（dev/work/long-run-2026-12-23.md 第二節）：給 AI 的人物、資料、網內、算回報的格式與場景層
// （shell/ai/people.ts、promptData.ts、net.ts、rewardFormat.ts、scene.ts）。
// 玩家會遇到的：人物資料缺欄位、生成的人、物品沒有標價、別的功能回錯形狀；缺了就少一行，不丟錯、不出現 undefined。
// 規格：PROMPTS 3.2、3.5；AI_TASKS 2.8；dev/adr/0023、0036、0087、0088、0098、0108。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { FACTION_DESC_FIELDS, Game, SCENE_MAX_BLOCKS } from '../../src'
import type { ContentPack, DescField, DescribeDef, Feature, GameState, ItemStack, Report } from '../../src'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature } from '../../src/features/gear'
import { meetNpc, npcView, planRoster, readNpcs } from '../../src/features/npcs'
import {
  PERSON_DESC_MAX, PERSON_HOLD_MAX, PERSON_NAME_MAX, PERSON_WEAR_MAX, avatarTextFor, bystandersFor, callsFor, holdFor, narrateFrame, originFixerName, originFixerRole, peopleFor, personFor,
  profileFor, pronounOf, relateFrame, wearFor,
} from '../../src/shell/ai/people'
import { hereHomeRow, herePriceRow, hereRunProgressRow, hereRunRow, hereTeamRow, hereTimeRow } from '../../src/shell/ai/promptData'
import { narrateNetOf, netFrameOf, netPlaceLine, netReportPart, netWhoOf, netWrapOf } from '../../src/shell/ai/net'
import {
  REWARD_PEOPLE_MAX, askedQty, dropFailedPayments, goodsLines, normalizeReward, peopleLines, reconcileSpend, rewardGoods, rewardPeople, rewardPlaces, rewardSpots, rewardStaples, spotLines,
} from '../../src/shell/ai/rewardFormat'
import { clipLines, hasSceneKinds, pickScene, planScene, sceneAttr, sceneHere, sceneOrder } from '../../src/shell/ai/scene'
import type { ScenePickInput } from '../../src/shell/ai/scene'
import { TEST_COMBAT, makeActor, makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']
const len = (s: string): number => Array.from(s).length
/** 只登記內容種類（驗證什麼都收）的功能：測「資料缺欄位」用。 */
const kinds = (...ids: string[]): Feature => ({ id: 's3_kinds', install(k) { for (const kind of ids) k.content.defineKind({ kind, owner: 's3', validate: () => [], ...(kind === 'item' ? { bag: true } : {}) } as never) } })
const pack = (content: Rec): ContentPack => ({ id: 's3_pack', content }) as unknown as ContentPack
const rowsOf = (g: G, id: string, s: unknown, who: string[] = []): string[] => g.k.prompts.data.get(id)!.rows(s as GameState, { who } as never) as string[]

describe('AI_TASKS 2.8：人物的資料缺欄位時，給 AI 的那幾行少一行，不丟錯', () => {
  it('不在狀態裡的 id、沒有 ext 的狀態：空的，不丟錯', () => {
    const { game: g } = makeGame({ features: [characterFeature, gearFeature, TEST_COMBAT] })
    expect(wearFor(g.k, g.state, 'gone')).toBe('')
    expect(holdFor(g.k, g.state, 'gone')).toBe('')
    expect(profileFor(g.k, g.state, 'gone')).toEqual({})
    expect(avatarTextFor(g.state, 'gone')).toBeUndefined()
    expect(personFor(g.state, 'gone')).toEqual({ id: 'gone', name: 'gone' })
    expect(callsFor({ ...g.state, ext: undefined } as never, 'pc')).toEqual({})
    expect(pronounOf(g.state, 'gone')).toBeUndefined()
    expect(peopleFor(g.k, g.state, ['gone', 'pc', 'pc'])).toEqual([{ id: 'pc', name: g.state.actors.pc!.name }])
  })

  it('寫正文的視角與算關係的時刻：沒有狀態、沒有主角、沒有時間時少那幾個鍵；時段不認得時只寫時刻', () => {
    expect(narrateFrame(undefined)).toEqual({})
    expect(narrateFrame({ pc: 'pc', actors: {}, time: undefined } as never)).toEqual({})
    expect(narrateFrame({ pc: 'pc', actors: { pc: { name: '米拉' } } } as never)).toEqual({ protagonist: '米拉', pov: 'second' })
    expect(relateFrame(undefined)).toEqual({})
    expect(relateFrame({ time: { day: 3, hour: 9, minute: 5 } } as never).time).toMatch(/^第 3 天 09:05，/)
  })

  it('出身的中間人：沒有主角、沒有人回答、資料沒有名字時沒有這一行；資料沒寫本業時只有名字', () => {
    const answer = (fixer: unknown): Feature => ({ id: 's3_role', install(k) { k.hooks.on('director.role', 's3_role', () => ({ fixer_npc: fixer }) as never) } })
    const of = (fixer: unknown, npc: Rec[] = []) => { const { game: g } = makeGame({ features: [answer(fixer)], content: [pack({ npc })] }); return { g, name: originFixerName(g.k, g.state), role: originFixerRole(g.k, g.state) } }
    expect(of('npc_x', [{ id: 'npc_x', name: '瑪拉', occupation: ' 鏽帶的中間人 ' }])).toMatchObject({ name: '瑪拉', role: '鏽帶的中間人' })
    expect(of('npc_x', [{ id: 'npc_x', name: '瑪拉' }])).toMatchObject({ name: '瑪拉', role: undefined })
    expect(of('npc_gone')).toMatchObject({ name: undefined, role: undefined })
    const bad = of(3)
    expect([bad.name, bad.role]).toEqual([undefined, undefined])
    expect(originFixerName(bad.g.k, { ...bad.g.state, pc: null } as never)).toBeUndefined()
    expect(originFixerRole(bad.g.k, { ...bad.g.state, pc: 'gone' } as never)).toBeUndefined()
  })

  it('穿著與武器的名字長到一件就超過上限：截到上限，不是空的；沒有格位的只寫名字（dev/adr/0108）', () => {
    const facts: Feature = { id: 's3_wear', install(k) { k.hooks.on('image.subject', 's3_wear', () => ({ facts: [{ key: 'gear.a', value: '長'.repeat(260) }, { key: 'gear.b', value: '上衣・短衫' }] }) as never) } }
    const { game: g } = makeGame({ features: [facts] })
    expect(wearFor(g.k, g.state, 'pc')).toBe('長'.repeat(PERSON_WEAR_MAX))

    const bp = (id: string, name: string, carry: string): Rec => ({ id, kind: 'weapon', name, desc: '。', brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], class: 'pistol', carry })
    const content = pack({
      skill: [{ id: 'firearms', name: '射擊', attr: 'reflex', desc: '。' }],
      weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
      blueprint: [bp('bp_long', '長'.repeat(120), 'side'), bp('bp_whip', '電擊鞭', 'melee')],
      part: [{ id: 'pt_barrel', name: '槍管', type: 'barrel', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new' }],
    })
    const made = (uid: string, id: string): ItemStack => ({ id, qty: 1, data: { uid, parts: { barrel: 'pt_barrel' } } })
    const h = makeGame({ features: [characterFeature, gearFeature, TEST_COMBAT], content: [content], patch: { inventory: [made('p1', 'bp_long'), made('w1', 'bp_whip')] } as never }).game
    for (const uid of ['p1', 'w1']) h.commit(equip(h.k, h.state, 'pc', uid))
    expect(holdFor(h.k, h.state, 'pc')).toBe('長'.repeat(PERSON_HOLD_MAX))
  })

  it('身邊的人：名字與身分截在上限內', () => {
    const crowd: Feature = { id: 's3_crowd', install: (k) => k.grid.peopleOn('s3_crowd', () => [{ id: 'p_a', name: '長'.repeat(50), at: [2, 1], role: '賣麵的' }, { id: 'p_b', name: '乙', at: [3, 1] }] as never) }
    const map = { id: 'map_s3', kind: 'block', size: [6, 3], sheets: [{ id: 's', name: '圖', size: [6, 3], layout: ['######', 'E....#', '######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] }] }
    const { game: g } = makeGame({ features: [crowd], content: [pack({ special_map: [map] })] })
    g.enterMap('map_s3')
    expect(bystandersFor(g.k, g.state, [])).toEqual([{ name: '長'.repeat(PERSON_NAME_MAX), role: '賣麵的' }, { name: '乙' }])
    expect(rowsOf(g, 'here', g.state)).toContain(`身邊：${'長'.repeat(PERSON_NAME_MAX)}（賣麵的）`)
    expect(netWhoOf(g.k, g.state, ['p_b', '', 'p_b'])).toEqual(['p_b', 'p_a'])
  })
})

describe('AI_TASKS 2.8、NPC_SYSTEM 13.9：正式內容的人（固定的、生成的）給 AI 的描述', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
  const formal = (): Game => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 }, promptDefaults: PROMPT_DEFAULTS } as never)
    g.newGame({ seed: 11 } as never)
    return g
  }

  it('還沒變成角色的固定 NPC：照資料的名字列；查不到的 id 略過（0cn；dev/adr/0091）', () => {
    const g = formal()
    const fixed = FORMAL.content.npc!.find((n) => !g.state.actors[n.id])!
    expect(peopleFor(g.k, g.state, [fixed.id, 'npc_gone_zz'])).toEqual([{ id: fixed.id, name: npcView(g.k, g.state, fixed.id)!.name }])
  })

  it('生成的人沒有寫好的描述：認識之後，外貌句子與這一週的穿著補進描述（UI-NPC-LOOK-1、NPC-GEN-1）', () => {
    const g = formal()
    const fixed = FORMAL.content.npc!.find((n) => !g.state.actors[n.id])!.id as string
    g.commit({ ...meetNpc(g.k, g.state, fixed), changes: [planRoster(g.k, g.state, FORMAL.content.district![0]!.id as string, [])!] })
    const ids = Object.keys(readNpcs(g.state).gen).slice(0, 12)
    expect(ids.length).toBeGreaterThan(0)
    let filled = 0
    for (const id of ids) {
      if (!g.state.actors[id]) g.commit(meetNpc(g.k, g.state, id))
      const look = npcView(g.k, g.state, id)?.look
      const p = profileFor(g.k, g.state, id)
      if (!look?.body) continue
      expect(p.desc?.appearance, id).toBe(Array.from(look.body).slice(0, PERSON_DESC_MAX).join(''))
      filled++
    }
    expect(filled).toBeGreaterThan(0)
  })

  it('每一個在狀態裡、或名冊裡的人：描述都是有字的、不超過上限，沒有 undefined', () => {
    const g = formal()
    const ids = [...new Set([...Object.keys(g.state.actors), ...FORMAL.content.npc!.map((n) => n.id as string)])]
    for (const id of ids) {
      for (const adult of [false, true]) {
        const p = profileFor(g.k, g.state, id, { adult })
        const texts = [p.look, p.wear, p.hold, p.rel, ...Object.values(p.desc ?? {})].filter((x) => x !== undefined)
        for (const t of texts) { expect(t!.trim(), id).not.toBe(''); expect(t, id).not.toMatch(/undefined|null|NaN/); expect(len(t!)).toBeLessThanOrEqual(600) }
      }
    }
  })
})

describe('PROMPTS 3.2：注入的資料（主角、出場的人、所在地、上一段）缺欄位', () => {
  it('沒有主角、沒有屬性與基本功、沒有時間與位置：少那幾行', () => {
    const { game: g } = makeGame({})
    expect(rowsOf(g, 'actor', { ...g.state, pc: null })).toEqual([])
    expect(rowsOf(g, 'actor', { ...g.state, pc: 'gone' })).toEqual([])
    const bare = { ...g.state, actors: { pc: { id: 'pc', name: '米拉', role: 'pc', ext: {} } } }
    expect(rowsOf(g, 'actor', bare)).toEqual(['名字：米拉'])
    expect(rowsOf(g, 'cast', g.state, ['pc', 'gone'])).toEqual([])
    const empty = { ...g.state, pc: null, time: undefined, location: undefined, party: undefined }
    expect(rowsOf(g, 'here', empty)).toEqual([])
    expect(hereTimeRow({} as never)).toBeUndefined()
    expect(hereTeamRow({ ...g.state, party: ['pc', 'gone'] } as never)).toContain('沒有隊友')
    expect([hereRunRow(g.k, g.state), hereRunProgressRow(g.k, g.state), hereHomeRow(g.k, g.state), herePriceRow(g.k, empty as never)]).toEqual([undefined, undefined, undefined, undefined])
  })

  it('所在的街區、店查不到名字：只寫代號，沒有空的括號', () => {
    const { game: g } = makeGame({ features: [kinds('block')], content: [pack({ block: [{ id: 'b1', name: '井', facilities: { F1: { name: '麵店' }, F2: {} } }, { id: 'b2' }] })] })
    const at = (location: Rec) => rowsOf(g, 'here', { ...g.state, location }).find((l) => l.startsWith('在：'))
    expect(at({ block: 'b1', facility: 'F1' })).toBe('在：b1 / F1（井・麵店）')
    expect(at({ block: 'b1', facility: 'F2' })).toBe('在：b1 / F2（井）')
    expect(at({ block: 'b2' })).toBe('在：b2')
    expect(at({ block: 'b_gone', facility: 'F1' })).toBe('在：b_gone / F1')
  })

  it('上一段：在別的街區、同一個街區的別間店都標出來；收回的與系統的不算；沒寫成正文的摘要接在後面、最近的在前', () => {
    const { game: g } = makeGame({ features: [kinds('block')], content: [pack({ block: [{ id: 'b1', name: '井', facilities: { F1: { name: '麵店' }, F2: { name: '藥局' } } }, { id: 'b2', name: '塔' }] })], actors: [makeActor({ id: 'npc_a', name: '安', role: 'npc' })] })
    const rep = (o: Rec): Report => ({ id: 'r', kind: 'action', action: 'free', location: {}, timeline: [], changes: [], outcome: { result: '', summary: '' }, ...o }) as unknown as Report
    const rows = (location: Rec, reports: Report[], who: string[] = []) => rowsOf(g, 'continuity', { ...g.state, location, reports }, who)
    const told = rep({ location: { block: 'b1', facility: 'F1' }, narration: { text: '她笑了。' }, args: { target: 'npc_a' } })
    expect(rows({ block: 'b2' }, [told])[0]).toBe('上一段的結尾（那一段寫的是安，不是這一次的人；那一段在井，現在已經離開那裡）：她笑了。')
    expect(rows({ block: 'b1', facility: 'F2' }, [told], ['npc_a'])[0]).toBe('上一段的結尾（那一段在麵店，現在已經離開那裡）：她笑了。')
    expect(rows({ block: 'b1', facility: 'F1' }, [told], ['npc_a'])[0]).toBe('上一段的結尾：她笑了。')
    const after = [rep({ outcome: { summary: '一' } }), rep({ retracted: true, outcome: { summary: '收回' } }), rep({ kind: 'system', outcome: { summary: '系統' } }), rep({ outcome: { summary: '二' } })]
    expect(rows({}, [told, ...after], ['npc_a'])).toEqual(['上一段的結尾：她笑了。', '之後：二', '之後：一'])
    expect(rows({}, [])).toEqual([])
  })

  it('勢力的描述：資料裡空白的欄位不列；查不到是 null；夥伴沒有外觀時不列', () => {
    const { game: g } = makeGame({ content: [pack({ faction: [{ id: 'f1', name: '野貓', short: '野貓', class: 'street', business: '跑貨。', look: '' }] })], actors: [makeActor({ id: 'cp', name: '澪', role: 'companion' }), makeActor({ id: 'n1', name: '安', role: 'npc' })] })
    const def = (kind: string) => g.k.prompts.desc.get(kind)!
    expect(def('faction').read(g.state, 'f1', {} as never)).toEqual({ name: '野貓', fields: [['business', '跑貨。']] })
    expect(def('faction').read(g.state, 'f_gone', {} as never)).toBeNull()
    expect(FACTION_DESC_FIELDS.length).toBeGreaterThan(2)
    for (const id of ['cp', 'n1', 'gone']) expect(def('pc').read(g.state, id, {} as never)).toBeNull()
  })
})

describe('不變式 4435：掛點 ai.net 回錯形狀時點名是誰、丟錯，狀態不變（dev/adr/0098）', () => {
  const net = (...answers: unknown[]): G => makeGame({ features: answers.map((a, i): Feature => ({ id: `s3_net${i}`, install(k) { k.hooks.on('ai.net', `s3_net${i}`, () => a as never) } })) }).game

  it('每一種壞的回答都點名功能', () => {
    const bads: unknown[] = ['x', 3, [], { place: null }, { place: { rank: 'a', name: 'x' } }, { place: { rank: 1, name: ' ' } }, { place: { rank: 1, name: 'x', what: 3 } }, { place: { rank: 1, name: 'x', ref: { kind: 'k' } } }, { place: { rank: Infinity, name: 'x' } },
      { beings: {} }, { beings: [null] }, { beings: [{ id: 'a', name: 'b' }] }, { beings: [{ id: 'a', name: 'b', about: [3] }] }]
    for (const b of bads) {
      const g = net(b)
      const before = JSON.stringify(g.state)
      expect(() => netFrameOf(g.k, g.state), JSON.stringify(b)).toThrow(/ai\.net（s3_net0）/)
      expect(JSON.stringify(g.state)).toBe(before)
    }
  })

  it('沒有回答的略過；同一層照安裝的順序；太長的截短；同一個地點只算一次；存在照 who 的順序', () => {
    const g = net(null, undefined, { place: { rank: 5, name: '長'.repeat(200), what: '水'.repeat(999), ref: { kind: 'z', id: '1' } } }, { place: { rank: 5, name: '後', ref: { kind: 'z', id: '1' } }, beings: [{ id: 'a', name: '甲', about: ['一', ' '] }, { id: 'b', name: '乙', about: [] }] }, { place: { rank: 1, name: '前' } })
    const f = netFrameOf(g.k, g.state, { who: ['b', 'a', 'a', ''] })
    expect(f.places.map((p) => p.name[0])).toEqual(['前', '長', '後'])
    expect(len(f.places[1]!.name)).toBeLessThan(200)
    expect(len(f.places[1]!.what!)).toBeLessThan(999)
    expect(f.refs).toEqual([{ kind: 'z', id: '1' }])
    expect(f.beings.map((b) => [b.id, b.about])).toEqual([['b', []], ['a', ['一']]])
    expect(netPlaceLine(f.places[0]!)).toBe('前')
    expect(netReportPart({ ...f, edge: 'enter' }).net).toMatchObject({ edge: 'enter', beings: [{ name: '乙' }, { name: '甲' }] })
    expect(netReportPart({ places: [], refs: [], beings: f.beings }).net).not.toHaveProperty('where')
    expect(narrateNetOf(g.k, g.state, { ids: ['a'] }).beings.map((b) => b.id)).toEqual(['a'])
  })

  it('報告的網內標記：沒有、壞的都是不補', () => {
    for (const r of [undefined, 3, {}, { net: 3 }, { net: { where: 'x' } }, { net: { where: [] } }]) expect(netWrapOf(r)).toBeUndefined()
    expect(netWrapOf({ net: { where: ['x'] } })).toBe('whole')
    expect(netWrapOf({ net: { where: ['x'], edge: 'leave' } })).toBe('part')
  })
})

describe('dev/adr/0087、0112：算回報的請求與收到的格式', () => {
  it('沒有狀態、沒有內容：人、地方、店、貨、物價都是空的，不丟錯；最多 8 位', () => {
    const { game: g } = makeGame({})
    expect(rewardPeople(undefined, ['a'])).toEqual([])
    expect(peopleLines([])).toBe('（沒有）')
    expect([rewardPlaces(g.k, undefined, 'x'), rewardSpots(g.k, undefined, 'x'), rewardGoods(g.k, [undefined, '']), rewardStaples({ content: { hasKind: () => { throw new Error('x') } } } as never)]).toEqual([[], [], [], []])
    const actors = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`a${i}`, { name: `甲${i}` }]))
    expect(rewardPeople({ pc: 'pc', actors } as never, [undefined, '', 'pc', 'gone', ...Object.keys(actors), 'a0'])).toHaveLength(REWARD_PEOPLE_MAX)
    expect(spotLines([{ block: 'b1', at: 'F1', blockName: '井', name: '店', typeName: '' }] as never)).toBe('b1 F1：井的店')
    expect(goodsLines([{ id: 'x', name: '湯' }, { id: 'y', name: '麵', price: 6, shop: { name: '店', left: 0 } }])).toBe('x：湯\ny：麵（標價 6 元；店今天賣完了）')
  })

  it('要買幾個：阿拉伯數字與九十九以內的中文數字；名字在最前面、數字是零時不算', () => {
    const q = (t: string) => askedQty(t, '汽水')
    expect([q('買3瓶汽水'), q('買十罐汽水'), q('買十二罐汽水'), q('買二十罐汽水'), q('買二十五罐汽水'), q('買九十九罐汽水')]).toEqual([3, 10, 12, 20, 25, 99])
    expect([q('汽水'), q('買汽水'), q('買0罐汽水'), q('買零罐汽水'), askedQty(undefined, '汽水'), askedQty('x', '')]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
  })

  it('付的錢照標價：帳戶付款也算；有沒標價的、兩筆付款、東西沒有 id、免費的都不動', () => {
    const goods = [{ id: 'soda', name: '汽水', price: 5 }, { id: 'free', name: '水', price: 0 }]
    const item = (qty: number, id: unknown = 'soda') => ({ kind: 'item', id, qty })
    expect(reconcileSpend([item(2), { kind: 'cred', amount: -1 }, 3], goods)).toEqual([item(2), { kind: 'cred', amount: -10 }, 3])
    for (const list of [[item(1), item(1, 'zz'), { kind: 'cash', amount: -1 }], [item(1), { kind: 'cash', amount: -1 }, { kind: 'cred', amount: -1 }], [item(1, null), { kind: 'cash', amount: -1 }], [item(1, 'free'), { kind: 'cash', amount: -1 }], [item(1.5), { kind: 'cash', amount: -1 }], [item(1)]]) {
      expect(reconcileSpend(list, goods)).toEqual(list)
    }
    expect(reconcileSpend([item(1), { kind: 'cash', amount: -1 }], [{ id: 'soda', name: '汽水' }])).toEqual([item(1), { kind: 'cash', amount: -1 }])
  })

  it('買東西失敗：現金與帳戶的付款都拿掉；拿到了東西、不像在買、成功時照舊（0i8）', () => {
    const pays = [{ kind: 'cash', amount: -5 }, { kind: 'cred', amount: -5 }, { kind: 'cash', amount: 3 }, null]
    expect(dropFailedPayments(pays, 'fail', '買汽水')).toEqual({ items: [{ kind: 'cash', amount: 3 }, null], dropped: 2 })
    expect(dropFailedPayments([...pays, { kind: 'item', qty: 1 }], 'fumble', '買汽水').dropped).toBe(0)
    expect(dropFailedPayments(pays, 'fail', '看風景').dropped).toBe(0)
    expect(dropFailedPayments(pays, 'success', '買汽水').dropped).toBe(0)
  })

  it('正規化：缺依據、來源的別名、引用在另一個來源、名字換成 id、壞的項目原樣留給驗證', () => {
    const { game: g } = makeGame({})
    const ctx = { form: 'general' as const, judgment: '她收下了那束花', player: '我把花給她', people: [{ id: 'npc_a', name: '安' }, { id: 'npc_b', name: '波' }] }
    const one = (it: unknown, c: Rec = {}) => ((normalizeReward(g.k, [it], { ...ctx, ...c } as never) as Rec).items as Rec[])[0]!
    expect(one({ kind: 'cash', amount: 3 }).from).toEqual({ source: 'degree' })
    expect(one({ from: { quote: '' } }).from.source).toBe('degree')
    expect(one({ from: { quote: 3 } }).from.source).toBe('degree')
    expect(one({ from: { quote: '那束花' } }).from.source).toBe('judgment')
    expect(one({ from: { source: 'player', quote: '收下了那束花' } }).from.source).toBe('judgment')
    expect(one({ from: { source: 'zzz', quote: '沒有這段' } }).from.source).toBe('zzz')
    expect(one({ amount: '12.6', qty: 'x', who: ['安', 3, 'npc_b'], npc: '沒這人' })).toMatchObject({ amount: 13, qty: 'x', who: ['npc_a', 3, 'npc_b'], npc: '沒這人' })
    expect(one(null)).toBeNull()
    expect(one({ from: { source: 'log', quote: '安靜' } }, { form: 'scene', lines: undefined, said: undefined }).from.source).toBe('log')
    for (const j of [null, 'x', 3, {}, { items: 'x' }]) expect(normalizeReward(g.k, j, ctx)).toEqual(j)
    expect(normalizeReward(g.k, [{}], { form: 'general', people: [] })).toEqual({ items: [{ from: { source: 'degree' } }] })
  })
})

describe('PROMPTS 3.5：場景層挑哪幾筆、照什麼順序', () => {
  const F = (id: string, more: Partial<DescField> = {}): DescField => ({ id, name: id, suggest: 50, max: 400, ...more })
  const describers = (over: Record<string, Partial<DescribeDef>> = {}): Feature => ({
    id: 's3_desc',
    install(k) {
      const def = (kind: string, role: string, rank: number, more: Partial<DescribeDef> = {}) => k.prompts.desc.define({ kind, name: kind, owner: 's3_desc', role, rank, fields: [F('look')], read: (_s: GameState, id: string) => (id.startsWith('x') ? null : { name: `名${id}`, fields: [['look', `${id}的樣子`]] }), ...more, ...(over[kind] ?? {}) } as DescribeDef)
      def('zone', 'place', 10, { here: () => ['z1'], links: () => [{ kind: 'guild', id: 'g1' }] })
      def('spot', 'place', 20, { here: () => ['s1'] })
      def('folk', 'person', 20)
      def('guild', 'faction', 5)
      def('guild2', 'faction', 6)
    },
  })
  const RECIPE = [{ kind: 'place_desc', count: [4, 0, 4], chars: 2000, each: 400 }, { kind: 'faction_desc', count: [4, 0, 6], chars: 2000, each: 400 }, { kind: 'person_desc', count: [8, 0, 20], chars: 4000, each: 400 }]
  const pick = (g: G, o: Partial<ScenePickInput> = {}) => pickScene({ k: g.k, state: g.state, task: 't', target: 't', adult: false, recipe: RECIPE as never, tune: {}, who: [], lore: [], sticky: true, ...o })
  const refs = (g: G, kind: string, o: Partial<ScenePickInput> = {}): string[] => pick(g, o).items.filter((i) => i.kind === kind).map((i) => i.ref)

  it('地點重複只算一次、超過筆數不收、讀不到的略過；here 回壞資料當成沒有', () => {
    const { game: g } = makeGame({ features: [describers()] })
    const where = [{ kind: 'zone', id: 'a' }, { kind: 'zone', id: 'a' }, { kind: 'nope', id: 'b' }, { kind: 'zone', id: 'x1' }, { kind: 'spot', id: 'b' }, { kind: 'spot', id: 'c' }, { kind: 'spot', id: 'd' }, { kind: 'spot', id: 'e' }]
    expect(refs(g, 'place', { where })).toEqual(['zone:a', 'spot:b', 'spot:c', 'spot:d'])
    const { game: h } = makeGame({ features: [describers({ zone: { here: () => 'z1' as never }, spot: { here: () => ['', 3, 's9'] as never } })] })
    expect(sceneHere(h.k, h.state).map((x) => x.ids)).toEqual([[], ['s9']])
    expect(pick(h).key).toBe(JSON.stringify(['t', 'general', 's9']))
  })

  it('勢力：只給代號時照順序問；同一個勢力只出一次；壞的連結略過；超過筆數不收', () => {
    const { game: g } = makeGame({ features: [describers({ zone: { here: () => ['z1'], links: () => [null, { kind: 3 }, { kind: 'guild', id: 'a' }, { kind: 'guild2', id: 'b' }, { kind: 'guild2', id: 'b' }] as never }, spot: { here: () => ['s1'], links: () => 'x' as never }, folk: { links: () => 'x' as never }, guild: { read: (_s, id) => (id === 'b' ? null : { name: id, fields: [['look', '字']] }) } })] })
    expect(refs(g, 'faction', { factions: ['', 'a', 'a', 'xx'], who: ['p1'] })).toEqual(['guild:a', 'guild:xx', 'guild2:b'])
    expect(refs(g, 'faction', { factions: ['a', 'c', 'd', 'e', 'f'] })).toEqual(['guild:a', 'guild:c', 'guild:d', 'guild:e'])
  })

  it('描述的值是空的、不是字、陣列是空的：那一欄不列；整筆沒有字就不列', () => {
    const { game: g } = makeGame({ features: [describers({ folk: { fields: [F('look'), F('f_b'), F('f_c'), F('f_d')], read: (_s, id) => (id === 'p1' ? { name: '甲', fields: [['look', ' '], ['f_b', 3], ['f_c', []], ['f_d', ['一', '二']]] } : id === 'p2' ? { name: '乙', fields: 'x' } : { name: '丙', fields: [['look', '']] }) as never } })] })
    expect(pick(g, { who: ['', 'p1', 'p2', 'p3', 3 as never] }).items.filter((i) => i.kind === 'person').map((i) => i.text)).toEqual(['<person id="p1" name="甲">\nf_d：一／二\n</person>'])
  })

  it('描述的函式改了狀態：點名丟錯（嚴格模式）', () => {
    const { game: g } = makeGame({ features: [describers({ folk: { read: (s) => { (s as Rec).turn = 99; return null } } })] })
    expect(() => pick(g, { who: ['p1'] })).toThrow(/描述 folk（s3_desc）的 read 直接改了狀態/)
  })

  it('重讀：世界書不重讀；沒有這一類、格式不對、讀不到是 null', () => {
    const { game: g } = makeGame({ features: [describers()] })
    const p = pick(g, { lore: [{ id: 'l1', name: '條目 "一"', text: '字' }, { id: 'l2', name: 'x', text: ' ' }] as never })
    expect(p.items.filter((i) => i.kind === 'lore').map((i) => i.text)).toEqual([`<lore name="${sceneAttr('條目 "一"')}">\n字\n</lore>`])
    expect(p.read({ kind: 'lore', ref: 'l1' })).toBeNull()
    expect(p.read({ kind: 'person', ref: 'p1' })).toContain('p1的樣子')
    expect(p.read({ kind: 'person', ref: 'x1' })).toBeNull()
    expect([p.read({ kind: 'place', ref: 'zone' }), p.read({ kind: 'place', ref: 'nope:a' }), p.read({ kind: 'place', ref: 'zone:x1' })]).toEqual([null, null, null])
    const none = pick(g, { recipe: [] })
    expect([none.items, none.read({ kind: 'person', ref: 'p1' }), none.read({ kind: 'place', ref: 'zone:a' })]).toEqual([[], null, null])
    expect(hasSceneKinds(undefined, {})).toBe(false)
  })

  it('在網內（dev/adr/0098）：只用網內的地點，同一種的併在一起；沒有登記的、不是地點的略過', () => {
    const net: Feature = { id: 's3_net', install(k) { [['zone', 'n1'], ['zone', 'n2'], ['folk', 'p1'], ['nope', 'q']].forEach(([kind, id], i) => k.hooks.on('ai.net', `s3_net${i}`, () => ({ place: { rank: i, name: `網${i}`, ref: { kind, id } } }) as never)) } }
    const { game: g } = makeGame({ features: [describers(), net] })
    expect(sceneHere(g.k, g.state).map((h) => [h.def.kind, h.ids])).toEqual([['zone', ['n1', 'n2']]])
  })

  it('場景備忘裡有重複的：只留一筆；沒有主角時只列點名的人；順序固定', () => {
    const it1 = (ref: string) => ({ kind: 'person' as const, ref, text: `<person>\n${ref}\n</person>` })
    const p = planScene({ key: 'k', items: [it1('a'), it1('a')] }, { key: 'k', items: [it1('a'), it1('b'), it1('b')] }, { sticky: true, chars: 999, blocks: SCENE_MAX_BLOCKS, read: () => null })
    expect(p.blocks.map((b) => [b.ref, b.status])).toEqual([['a', 'kept'], ['b', 'new']])
    const { game: g } = makeGame({ features: [describers()] })
    expect(refs(g, 'person', { state: { ...g.state, pc: null } as never, who: ['p1'] })).toEqual(['p1'])
    expect((['lore', 'person', 'faction', 'place'] as const).slice().sort(sceneOrder)).toEqual(['place', 'faction', 'person', 'lore'])
    expect(clipLines(['一二三四', '五'], 3)).toEqual(['一二三'])
  })
})
