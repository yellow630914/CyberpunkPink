// 0kx-B：測試 session 第 41 輪重驗的道具與資料錯誤（dev/work/0kx-B.md）。
//   1 活尾：掛上之後被掛的人真的多一個尾部位、尾的敏感 +10；每回合沒有連續的負載是設計。
//   2 胸針鏡頭、髮飾麥克風：引擎有讀（戴著時 footage_cap、live_record_quality）；素材品質的上限同時被鏡頭等級夾住。
//   3 快駭程式：構裝槽寫的等級是「照這副甲板跑幾級」；說明帶得到商品；開發備註不外露。
//   4 內海面：有期限的鎖不說「授權鎖」。
//   6 事件結果框的素材標題：掃橋的事件不露 scan_<點>。
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { describePiece } from '../../src/features/deck/state'
import { deckRules } from '../../src/features/deck/model'
import { equip } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import { qualityParts } from '../../src/features/media/model'
import { chooseOption, eventView } from '../../src/features/director'
import { narrateInputOf } from '../../src/shell/narrated'
import { onActivityEnd } from '../../src/features/media/record'
import { nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { programItem } from '../../src/features/trade'
import { makeActor, makeGame } from '../../src/testkit'
import { listOf, packContent } from '../helpers/0cs-pack'

type Rec = Record<string, any>

// ---- 1 活尾 ----
const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS = [{ from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }]
const POSITIONS = [{ id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS }]
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const dice: Dice = { int: (a: number) => a }

describe('0kx-B 1 活尾：正式包的活尾掛上之後', () => {
  const tail = listOf('item').find((x) => x.id === 'it_toy_living_tail')!
  function start() {
    const pack = { id: 'kxb', content: { item: [structuredClone(tail)], position: POSITIONS } } as unknown as ContentPack
    const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: [] } } })
    const g = makeGame({ features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature], content: [pack], pc: { ext: { bridge: BRIDGE, scene: { skills: [] } } }, actors: [ann] }).game
    g.state.inventory.push({ id: 'it_toy_living_tail', qty: 1 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    return { g, p: new Play(g.k, g.state, sceneRawOf(g.state) as SceneRaw, dice), pc: g.state.pc! }
  }
  it('被掛的人多一個「尾」部位、尾的敏感 +10（寫在他的座位上），放的人沒有', () => {
    const { p, pc } = start()
    const input = { kind: 'item', id: 'it_toy_living_tail', target: 'npc_ann' } as SceneInput
    expect(p.blocks(pc, input)).toEqual([])
    p.perform(pc, input)
    const seat = p.s.seats.find((x) => x.id === 'npc_ann')!
    expect(seat.parts_extra).toEqual(['tail'])
    expect(seat.part_sense).toEqual({ tail: 10 })
    expect(p.partMod('npc_ann', 'tail')).toBe(10)
    expect(p.partsOf(pc)).not.toContain('tail')
  })
  it('掛載沒有每回合的負載（資料沒寫 on_use 的感載）：每回合 +0 是設計，效果是部位與敏感', () => {
    const sc = tail.scene
    expect(sc.on_use).toBeUndefined()
    expect(sc.part_sense).toEqual({ tail: 10 })
    expect(sc.adds_parts).toEqual(['tail'])
    expect(sc.mount.upkeep_per_use).toBe(40)
  })
})

// ---- 2 胸針鏡頭、髮飾麥克風 ----
describe('0kx-B 2 胸針鏡頭與髮飾麥克風', () => {
  const content = packContent()
  const rig = (inv: Rec[]) => makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, { id: 'base', content } as unknown as ContentPack],
    pc: { attrs: { body: 12, charm: 12 }, skills: {} }, patch: { inventory: inv, time: { day: 3, hour: 10, minute: 0 } } as never,
  }).game
  const rec = (grade: number): never => ({ id: 'rec1', at: 0, source: { kind: 'event' }, label: 'x', by: 'pc', grade, type: 'daily', involves: { people: [], factions: [] }, marks: ['crit', 'hq'], exclusive: false, pov: { kind: 'self_pov' }, event: 'e', bonus: 2 }) as never
  it('資料：說明是白話，效果鍵是引擎認得的兩個衍生數值', () => {
    const items = new Map(listOf('item').map((i) => [i.id, i]))
    expect(items.get('acc_brooch_camera')).toMatchObject({ desc: '戴著時，素材品質的上限 +1。', effects: [{ stat: 'footage_cap', amount: 1 }] })
    expect(items.get('acc_hair_clip_mic')).toMatchObject({ desc: '戴著時，直播存下的那則紀錄品質 +1。', effects: [{ stat: 'live_record_quality', amount: 1 }] })
  })
  it('戴胸針之後，鏡頭等級夠高（IV 級）的素材品質上限從 3 變 4；I 級的鏡頭上限本來就是 1，看不出差別（上限同時被鏡頭等級夾住）', () => {
    const g = rig([{ id: 'acc_brooch_camera', qty: 1 }])
    expect(qualityParts(g.k, g.state, rec(4)).cap).toBe(3)
    expect(qualityParts(g.k, g.state, rec(1)).cap).toBe(1)
    g.commit(equip(g.k, g.state, 'pc', 'acc_brooch_camera'))
    expect(qualityParts(g.k, g.state, rec(4)).cap).toBe(4)
    expect(qualityParts(g.k, g.state, rec(1)).cap).toBe(1)
  })
})

// ---- 3 快駭程式 ----
describe('0kx-B 3 快駭程式', () => {
  const content = packContent()
  const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, { id: 'base', content } as unknown as ContentPack], pc: { attrs: { body: 12 }, skills: {} } }).game
  it('商品帶程式資料的說明；等級取最低那一級', () => {
    const it = programItem(g.k, 'cs_loop_camera')!
    expect(it.desc).toMatch(/重播十秒前的畫面/)
    expect(it.grade).toBe(1)
  })
  it('構裝槽與候選寫的等級照甲板：I 級甲板寫 I 級、IV 級甲板寫它有的最高級（不是一律最高級）', () => {
    const rules = deckRules(g.k)
    const at = (id: string, deck: number) => describePiece(g.k, id, deck, rules)!
    expect([1, 2, 3, 4].map((d) => at('cs_loop_camera', d).grade)).toEqual([1, 2, 3, 3])
    expect(at('cs_loop_camera', 1).runsAt).toBe(1)
    // 最低級比甲板還高的（駭鏈路 I～IV 都有；找一支最低級 ≥2 的）：寫它最低的一級
    const high = listOf('quickhack').find((q) => Math.min(...q.grades) >= 2)
    if (high) expect(at(high.id, 1).grade).toBe(Math.min(...high.grades))
  })
  it('正式包的玩家可見文字沒有「使用者 20xx」「控制版已刪」「工單」這類開發備註（設計備註欄不算）', () => {
    const bad = /使用者 ?20\d\d|控制版已刪|工單 ?0[a-z]|\b0[a-z][a-z0-9]-[0-9A-Za-z]+\b|DOC-Q/
    const found: string[] = []
    const walk = (o: unknown, path: string): void => {
      if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${path}[${i}]`))
      else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k !== 'design_note') walk(v, `${path}.${k}`) }
      else if (typeof o === 'string' && bad.test(o)) found.push(`${path}: ${o.slice(0, 40)}`)
    }
    for (const [kind, list] of Object.entries(content)) for (const e of list) walk(e, `${kind}:${String(e.id)}`)
    expect(found).toEqual([])
  })
})

// ---- 4 內海面的原因：測試在 0ke-c.test.ts（有期限的鎖寫暫時鎖住、沒有期限的還是授權鎖）----

// ---- 6 素材標題 ----
describe('0kx-B 6 掃橋事件留下的紀錄標題', () => {
  it('不露 scan_<點>，用掃橋的名字（警備局臨檢）；內容裡有名字的事件照舊', () => {
    const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, { id: 'base', content: packContent() } as unknown as ContentPack] }).game
    const end = (id: string, ext: Rec) => onActivityEnd(g.k, { state: g.state, kind: 'event', id, origin: { by: 'security', ext }, outcome: 'done', result: { event: id } } as never)
    const out = end('scan_sakura_checkpoint', { setup: { point: 'sakura_checkpoint', name: '警備局臨檢', strength: 2 } })
    const text = JSON.stringify(out)
    expect(text).toContain('警備局臨檢')
    expect(text).not.toMatch(/"label":"scan_/)
  })
  it('不變式 4410：選「配合」那一份把接著的臨檢寫進 next（正文不先寫它的結果）；選別的沒有接著的事就沒有 next', () => {
    const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, { id: 'base', content: packContent() } as unknown as ContentPack] }).game
    g.launch('event', { event: 'ev_st_sakura_checkpoint' }, { by: 'test' })
    expect(eventView(g.k, g.state)?.event).toBe('ev_st_sakura_checkpoint')
    const d = chooseOption(g.k, g.state, 'o1')
    expect(d.narration?.next).toEqual(['警備局臨檢：才要開始，結果還沒有定'])
    expect((narrateInputOf(g.k, g.state, d, 'normal').report as Rec).next).toEqual(d.narration!.next)
    expect(chooseOption(g.k, g.state, 'o3').narration?.next ?? []).toEqual([])
  })
})
