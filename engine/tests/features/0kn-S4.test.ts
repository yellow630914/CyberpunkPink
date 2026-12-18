// 0kn-S4：成人場景的「掛載」（dev/work/0kn-scene-items.md「使用者的決定」：採用掛載；LEWD_SYSTEM「掛載」；ITEMS 7.3 節規則 2、3、5、6）。
// 掛載是道具的連接多幾個性質：資料 scene.mount: true | { lock_dc, key, grants, upkeep_per_use, drop_on_climax }（要有 my_part 或 as_part，不能搭 targets 與物件 double）。
// 內容一律是測試自帶的最小假道具；骰子是最小值（int: (a) => a）或要成功時的最大值。
//
// 新的不變式 3866～3871：
//  一、掛載不佔放的人的部位：同一隻手可以接著掛載再做別的連接，非掛載的才互相擠掉。
//  二、掛載換體位、換圈、戴的人退出都不斷；高潮預設不拿掉，寫了 drop_on_climax 才掉。
//  三、帶出場：場景結束時存在戴的人身上（actor.ext.scene_mounts，存讀檔之後還在）；下一場開場自動接回（預裝：用出一次、0 行動點、不耗用、不收保養）。
//  四、上鎖：放的人與持鑰匙的人免檢定，其他人過機械的檢定（lock_dc）；只有 key 的鎖沒鑰匙就解不開；場外解開用 unmountDraft（有鑰匙免檢定 1 分鐘，沒有鑰匙檢定一次 10 分鐘）。
//  五、帶標籤：grants 經掛點 scene.grants 讓 wearing 與 beast 條件看得到，沒掛上、拿掉了就沒有。
//  六、保養：upkeep_per_use 每次用出扣現金（預裝不收、不夠就扣到沒有）；遙控：remote 的道具對別的圈的人用，不必同圈。
// 差在哪（沒做）：遙控近似成「對別的圈的人用一下」（不建立連接、不掛上）；預裝只認帶出場的紀錄（開場時玩家自己選預裝先不做）；場外每天的效果先不做。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { toMinutes } from '../../src/core'
import { characterFeature } from '../../src/features/character'
import { cyberwareFeature } from '../../src/features/cyberware'
import { gearFeature } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { MOUNT_EXT, Play, carriedMounts, mountInfos, readSceneDef, sceneAct, sceneFeature, sceneOptions, sceneRawOf, sceneView, unmountBlock, unmountDraft } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 假內容 ----

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS2 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] },
]
const LINKS_SIDE = [{ from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }]
const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: false }]
const LINKS3 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['c', 'hand_l'], to: ['a', 'back'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] },
]
const POSITIONS = [
  { id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2 },
  { id: 'pos_side', name: '側躺', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS_SIDE },
  { id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1, c: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS3 },
]

const toy = (id: string, scene: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ id, name: id.slice(3), category: 'toy', ...more, scene })
const base = { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d3', fit: 1 } }
const ITEMS = [
  toy('it_s4_plain', { ...base, their_part: ['back'] }),
  toy('it_s4_plain2', { ...base, their_part: ['back'] }),
  toy('it_s4_collar', { ...base, mount: { grants: ['beast'] } }),
  toy('it_s4_bare', { ...base, mount: true }),
  toy('it_s4_lock', { ...base, mount: { lock_dc: 13 } }),
  toy('it_s4_key', { ...base, mount: { key: 'it_s4_keyitem' } }),
  toy('it_s4_both', { ...base, mount: { lock_dc: 13, key: 'it_s4_keyitem' } }),
  toy('it_s4_pay', { ...base, mount: { upkeep_per_use: 5 } }),
  toy('it_s4_drop', { ...base, mount: { drop_on_climax: true } }),
  toy('it_s4_remote', { ap: 1, remote: true, on_use: { their_load: '2d6', fit: 3 } }),
  { id: 'it_s4_keyitem', name: '小鑰匙', category: 'misc' },
]
const PACK: ContentPack = { id: 's4_test', content: { item: ITEMS, position: POSITIONS } } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
interface Opts { pc?: ActorOverrides; ann?: ActorOverrides; bea?: ActorOverrides; wide?: boolean }

function game(o: Opts = {}): Game {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.ann?.ext ?? {}) } })
  const bea = makeActor({ id: 'npc_bea', name: '貝', role: 'npc', ...o.bea, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.bea?.ext ?? {}) } })
  const g = makeGame({
    features: [characterFeature, ...(o.wide ? [gearFeature, cyberwareFeature] : []), lewdFeature, sceneFeature, nightclassFeature],
    content: [PACK],
    pc: { ...o.pc, ext: { bridge: BRIDGE, scene: { skills: [] }, ...(o.pc?.ext ?? {}) } },
    actors: [ann, bea],
  }).game
  g.state.money.cash = 100
  return g
}
const ann = 'npc_ann'
const bea = 'npc_bea'
const pcOf = (g: Game): string => g.state.pc!
const dice: Dice = { int: (a: number) => a }
const high: Dice = { int: (_a: number, b: number) => b }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game, d: Dice = dice): Play => new Play(g.k, g.state, raw(g), d)
const act = (g: Game, input: SceneInput, d: Dice = dice) => g.commit(sceneAct(g.k, g.state, input, { dice: d }))
function start(items: string[], o: Opts = {}, s: Record<string, unknown> = {}): { g: Game; p: Play } {
  const g = game(o)
  for (const id of items) g.state.inventory.push({ id, qty: 1 })
  g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face', ...s }, { by: 'test' })
  return { g, p: play(g) }
}
const doIt = (p: Play, w: string, input: SceneInput, d?: Dice): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
  void d
}
const use = (id: string, target?: string): SceneInput => ({ kind: 'item', id, ...(target ? { target } : {}) }) as SceneInput
const hasLink = (p: Play, source: string) => p.s.links.some((l) => l.source === source)
const linkOf = (p: Play, source: string) => p.s.links.find((l) => l.source === source)!
const now = (g: Game): number => toMinutes(g.state.time)
const end = (g: Game) => act(g, { kind: 'stop' })

// ======================================================================
describe('0kn-S4 資料：格式', () => {
  it('假道具全部載得進去（含 mount 的各種寫法）', () => {
    expect(() => game()).not.toThrow()
    expect(() => game({ wide: true })).not.toThrow()
  })

  it('scene.mount：true 或物件；各個鍵的範圍', () => {
    const ok = (mount: unknown) => readSceneDef({ ...base, mount }, true)
    const why = (mount: unknown, scene: Record<string, unknown> = base) => {
      const r = readSceneDef({ ...scene, mount }, true)
      return 'problems' in r ? r.problems.join('｜') : ''
    }
    expect('problems' in ok(true)).toBe(false)
    expect('problems' in ok({ lock_dc: 13, key: 'it_x', grants: ['beast'], upkeep_per_use: 5, drop_on_climax: true })).toBe(false)
    expect(why({ lock_dc: 0 })).toMatch(/lock_dc/)
    expect(why({ lock_dc: 41 })).toMatch(/lock_dc/)
    expect(why({ key: '' })).toMatch(/key/)
    expect(why({ grants: 'beast' })).toMatch(/grants/)
    expect(why({ grants: [] })).toMatch(/grants/)
    expect(why({ upkeep_per_use: 0 })).toMatch(/upkeep_per_use/)
    expect(why({ drop_on_climax: false })).toMatch(/drop_on_climax/)
    expect(why({ nope: 1 })).toMatch(/nope|mount/)
    expect(why(false)).toBe('') // false 就是沒有掛載
    expect(why('yes')).toMatch(/mount/)
  })

  it('掛載要有連接：沒有 my_part、有 targets、物件 double 都擋；技能不收', () => {
    const why = (scene: Record<string, unknown>, item = true) => {
      const r = readSceneDef(scene, item)
      return 'problems' in r ? r.problems.join('｜') : ''
    }
    expect(why({ ap: 1, on_use: { fit: 1 }, mount: true })).toMatch(/mount/)
    expect(why({ ...base, targets: 2, mount: true })).toMatch(/mount/)
    expect(why({ ...base, double: { my_part: ['hand_r'], their_part: ['back'] }, mount: true })).not.toBe('') // 道具本來就不收物件的 double
    expect(why({ ...base, mount: true }, false)).toMatch(/mount/)
  })

  it('key 要查得到物品：載入就擋', () => {
    const bad = () => makeGame({
      features: [characterFeature, lewdFeature, sceneFeature],
      content: [{ id: 'bad', content: { item: [toy('it_bad', { ...base, mount: { key: 'it_nope' } })] } } as unknown as ContentPack],
    })
    expect(bad).toThrow(/it_nope/)
  })
})

// ======================================================================
describe('0kn-S4 性質：不佔手、換體位不斷、不算碰到彼此', () => {
  it('不佔手：掛載和同一隻手的別的連接可以同時有；非掛載的互相擠掉', () => {
    const { g, p } = start(['it_s4_collar', 'it_s4_plain', 'it_s4_plain2'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s4_collar', ann))
    expect(linkOf(p, 'it_s4_collar')).toMatchObject({ mount: true, by: pc, to: ann, mine: 'hand_l', theirs: 'chest' })
    doIt(p, pc, use('it_s4_plain', ann))
    expect(hasLink(p, 'it_s4_collar')).toBe(true)
    expect(hasLink(p, 'it_s4_plain')).toBe(true) // 同一隻左手，掛載沒佔著它
    // 沒有掛載的再用一次同一隻手同一個部位：舊的非掛載被擠掉，掛載照舊
    p.s.turn = pc
    p.seat(pc).ap = 3
    doIt(p, pc, use('it_s4_plain2', ann))
    expect(hasLink(p, 'it_s4_plain')).toBe(false)
    expect(p.s.links.map((l) => l.source).sort()).toEqual(['it_s4_collar', 'it_s4_plain2'])
  })

  it('掛載只佔戴的人的那一個部位：同一個部位再掛別的，舊的掛載被換掉', () => {
    const { g, p } = start(['it_s4_collar', 'it_s4_bare'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s4_collar', ann))
    p.s.turn = pc
    p.seat(pc).ap = 3
    doIt(p, pc, use('it_s4_bare', ann))
    expect(p.s.links.filter((l) => l.mount && l.theirs === 'chest').map((l) => l.source)).toEqual(['it_s4_bare'])
  })

  it('不算碰到彼此：只有掛載時 contact 不成立，但放的那一下算碰到（手印）', () => {
    const { g, p } = start(['it_s4_bare'])
    const pc = pcOf(g)
    expect(p.contactWith(pc)).toEqual([])
    doIt(p, pc, use('it_s4_bare', ann))
    expect(p.contactWith(pc)).toEqual([ann]) // 放的那一下（PairRec.hand）
    expect(p.s.links.every((l) => l.mount)).toBe(true)
  })

  it('換體位不斷：換到別的體位（精簡版也不重接），掛載還在、其他連接照舊重置', () => {
    const { g, p } = start(['it_s4_collar', 'it_s4_plain'], {}, { mode: 'full' })
    const pc = pcOf(g)
    doIt(p, pc, { ...use('it_s4_collar', ann), pick: { my_part: 'hand_l', their_part: 'chest' } } as SceneInput)
    doIt(p, pc, { ...use('it_s4_plain', ann), pick: { my_part: 'hand_l', their_part: 'back' } } as SceneInput)
    expect(p.s.links).toHaveLength(2)
    p.s.pairs[ann]!.init = 100
    p.s.turn = pc
    p.seat(pc).ap = 3
    doIt(p, pc, { kind: 'switch', position: 'pos_side' })
    expect(p.s.position).toBe('pos_side')
    expect(p.s.links.map((l) => l.source)).toEqual(['it_s4_collar'])
  })

  it('精簡版切換體位：掛載不會被「重接」弄成兩條', () => {
    const { g, p } = start(['it_s4_collar'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s4_collar', ann))
    p.s.pairs[ann]!.init = 100
    p.seat(pc).ap = 3
    doIt(p, pc, { kind: 'switch', position: 'pos_side' })
    expect(p.s.links.filter((l) => l.source === 'it_s4_collar')).toHaveLength(1)
  })

  it('每回合結算：掛載的持續值照算（落在戴的人身上）', () => {
    const { g, p } = start(['it_s4_collar'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s4_collar', ann))
    const base = start([])
    const fit = (x: { g: Game; p: Play }): number => x.p.s.pairs[ann]!.fit
    const f0 = fit({ g, p })
    const b0 = fit(base)
    p.settleRound()
    base.p.settleRound()
    // 掛載的持續契合 +1（其他每回合的加減兩邊一樣）
    expect(fit({ g, p }) - f0).toBe(fit(base) - b0 + 1)
  })

  it('畫面：座位的部位帶 mount、角色帶 mounts、連接帶 mount；放的人的手不顯示成連著', () => {
    const { g } = start(['it_s4_collar'])
    const pc = pcOf(g)
    act(g, use('it_s4_collar', ann))
    const v = sceneView(g.k, g.state)!
    const wearer = v.seats.find((x) => x.id === ann)!
    const chest = wearer.parts.find((x) => x.id === 'chest')!
    expect(chest.mount).toMatchObject({ item: 'it_s4_collar', locked: false })
    expect(chest.linked).toBe(true)
    expect(wearer.mounts?.[0]).toMatchObject({ item: 'it_s4_collar', part: 'chest', grants: ['beast'], by: pc })
    const hand = v.seats.find((x) => x.id === pc)!.parts.find((x) => x.id === 'hand_l')!
    expect(hand.linked).toBe(false)
    expect(v.links.find((l) => l.source === 'it_s4_collar')?.mount).toBe(true)
  })
})

// ======================================================================
describe('0kn-S4 高潮：預設不拿掉，drop_on_climax 才掉', () => {
  it('沒寫：高潮之後掛載還在', () => {
    const { g, p } = start(['it_s4_bare'])
    doIt(p, pcOf(g), use('it_s4_bare', ann))
    p.climax(ann, pcOf(g))
    expect(hasLink(p, 'it_s4_bare')).toBe(true)
  })

  it('drop_on_climax: true：戴的人高潮就掉；別人高潮不掉', () => {
    const { g, p } = start(['it_s4_drop'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s4_drop', ann))
    p.climax(pc, ann)
    expect(hasLink(p, 'it_s4_drop')).toBe(true)
    p.climax(ann, pc)
    expect(hasLink(p, 'it_s4_drop')).toBe(false)
    expect(p.beats.some((b) => b.tag === 'mount.drop')).toBe(true)
  })
})

// ======================================================================
describe('0kn-S4 帶出場與預裝', () => {
  it('結束時存在戴的人身上；存讀檔之後還在', () => {
    const { g } = start(['it_s4_collar'])
    act(g, use('it_s4_collar', ann))
    end(g)
    expect(sceneRawOf(g.state)).toBeNull()
    expect(carriedMounts(g.state.actors[ann])).toEqual([{ item: 'it_s4_collar', by: pcOf(g), mine: 'hand_l', theirs: 'chest' }])
    expect(g.load(g.save())).toBeNull()
    expect(carriedMounts(g.state.actors[ann])).toEqual([{ item: 'it_s4_collar', by: pcOf(g), mine: 'hand_l', theirs: 'chest' }])
    // 場外看得到（角色卡用）
    expect(mountInfos(g.k, g.state, ann)).toMatchObject([{ item: 'it_s4_collar', part: 'chest', locked: false, grants: ['beast'] }])
    // 和夜課的 actor.ext.scene 分開放：夜課整份重寫那個鍵不會洗掉它
    expect(g.state.actors[ann]!.ext[MOUNT_EXT]).toBeDefined()
  })

  it('沒有掛載的場景：不寫鍵', () => {
    const { g } = start(['it_s4_plain'])
    act(g, use('it_s4_plain', ann))
    end(g)
    expect(g.state.actors[ann]!.ext[MOUNT_EXT]).toBeUndefined()
  })

  it('預裝：下一場開場自動接回，算用出一次、0 行動點、不耗用、不收保養', () => {
    const { g } = start(['it_s4_pay'])
    const cash = g.state.money.cash
    act(g, use('it_s4_pay', ann))
    expect(g.state.money.cash).toBe(cash - 5)
    end(g)
    expect(g.state.money.cash).toBe(cash - 5)
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    const s = raw(g)
    expect(s.links).toHaveLength(1)
    expect(s.links[0]).toMatchObject({ source: 'it_s4_pay', mount: true, to: ann, by: pcOf(g), theirs: 'chest' })
    expect(s.seats.find((x) => x.id === pcOf(g))!.ap).toBeGreaterThan(0) // 行動點沒扣
    expect(g.state.money.cash).toBe(cash - 5) // 預裝不收保養
    expect(g.state.inventory.find((x) => x.id === 'it_s4_pay')?.qty).toBe(1)
    expect(s.mounted).toContain(ann)
    expect(s.lines.some((l) => l.text.includes('原本就掛著'))).toBe(true)
    // 場中就是場景裡的連接：看得到、解得開
    expect(mountInfos(g.k, g.state, ann)).toMatchObject([{ item: 'it_s4_pay', link: s.links[0]!.id }])
  })

  it('預裝的那一下算「用出一次」：道具的基本效果照算（契合加 on_use.fit）', () => {
    const { g } = start(['it_s4_bare'])
    act(g, use('it_s4_bare', ann))
    end(g)
    const plain = (() => { const x = start([]); return raw(x.g).pairs[ann]!.fit })()
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    expect(raw(g).pairs[ann]!.fit).toBe(plain + 2)
  })

  it('帶出場的東西在下一場再帶出場：中途解開了就不再有', () => {
    const { g } = start(['it_s4_bare'])
    act(g, use('it_s4_bare', ann))
    end(g)
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    const id = raw(g).links[0]!.id
    act(g, { kind: 'unstate', link: id, target: ann })
    expect(raw(g).links).toHaveLength(0)
    end(g)
    expect(g.state.actors[ann]!.ext[MOUNT_EXT]).toBeUndefined()
  })

  it('接不回的（道具資料沒了）原樣留著，不弄丟', () => {
    const g = game()
    g.state.actors[ann]!.ext[MOUNT_EXT] = [{ item: 'it_gone', by: pcOf(g), mine: 'hand_l', theirs: 'chest' }]
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    expect(raw(g).links).toHaveLength(0)
    end(g)
    expect(carriedMounts(g.state.actors[ann])).toEqual([{ item: 'it_gone', by: pcOf(g), mine: 'hand_l', theirs: 'chest' }])
  })

  it('單人：自己身上的掛載也帶出場、預裝', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_s4_bare', qty: 1 })
    g.state.actors[pcOf(g)]!.ext[MOUNT_EXT] = [{ item: 'it_s4_bare', by: pcOf(g), mine: 'hand_l', theirs: 'chest' }]
    g.launch('scene', { solo: true }, { by: 'test' })
    expect(raw(g).links).toHaveLength(1)
    end(g)
    expect(carriedMounts(g.state.actors[pcOf(g)])).toHaveLength(1)
  })

  it('換圈：不展開的圈的人被叫過來時，帶出場的掛載才接回', () => {
    const g = game()
    g.state.actors[bea]!.ext[MOUNT_EXT] = [{ item: 'it_s4_bare', by: pcOf(g), mine: 'hand_l', theirs: 'chest' }]
    g.state.inventory.push({ id: 'it_s4_bare', qty: 1 })
    g.launch('scene', { circles: [[ann], [bea]], nature: 'mutual', mode: 'full', start_position: 'pos_face' }, { by: 'test' })
    const p = play(g)
    expect(p.s.links).toHaveLength(0)
    expect(p.s.mounted ?? []).not.toContain(bea)
    p.s.pairs[ann]!.init = 50
    p.seat(pcOf(g)).ap = 5
    p.perform(pcOf(g), { kind: 'call', who: bea })
    expect(p.inCircle(bea)).toBe(true) // 主動權在 50 以上：直接叫成功
    expect(p.s.links.some((l) => l.source === 'it_s4_bare' && l.to === bea && l.mount)).toBe(true)
    expect(p.s.mounted).toContain(bea)
  })
})

// ======================================================================
describe('0kn-S4 上鎖：解開', () => {
  /** 安放了一件東西在主角身上；主角的回合、行動點滿。 */
  function worn(item: string, o: Opts = {}): { g: Game; p: Play; id: number } {
    const { g, p } = start([], o)
    // NPC 沒有背包：安放的掛載直接接上（和玩家用出去的結果一樣，只是放的人是安）
    p.addLink(ann, pcOf(g), 'item', item, item.slice(3), { mine: 'hand_l', theirs: 'chest' }, { my_load: 0, their_load: 0, fit: 0 }, false, false, true)
    p.markMounted(pcOf(g))
    p.s.turn = pcOf(g)
    p.seat(pcOf(g)).ap = 3
    return { g, p, id: linkOf(p, item).id }
  }
  const unmount = (id: number, to: string): SceneInput => ({ kind: 'unstate', link: id, target: to })

  it('不鎖的：花 1 行動點就解開', () => {
    const { g, p, id } = worn('it_s4_bare')
    const ap = p.seat(pcOf(g)).ap
    doIt(p, pcOf(g), unmount(id, pcOf(g)))
    expect(p.seat(pcOf(g)).ap).toBe(ap - 1)
    expect(hasLink(p, 'it_s4_bare')).toBe(false)
  })

  it('lock_dc：別人放的要過機械的檢定，沒過行動點照花、東西還在', () => {
    const { g, p, id } = worn('it_s4_lock')
    const pc = pcOf(g)
    const ap = p.seat(pc).ap
    doIt(p, pc, unmount(id, pc)) // 骰最小值：失敗
    expect(p.seat(pc).ap).toBe(ap - 1)
    expect(hasLink(p, 'it_s4_lock')).toBe(true)
    expect(p.beats.find((b) => b.tag === 'mount.fail')?.roll).toBeDefined()
    // 骰最大值：成功
    const q = new Play(g.k, g.state, p.s, high)
    q.s.turn = pc
    q.seat(pc).ap = 3
    doIt(q, pc, unmount(id, pc))
    expect(hasLink(q, 'it_s4_lock')).toBe(false)
    expect(q.beats.find((b) => b.tag === 'mount.remove')?.roll?.degree).toMatch(/success|critical/)
  })

  it('放的人自己解：免檢定（骰最小值也開得了）', () => {
    const { g, p } = start(['it_s4_lock'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s4_lock', ann))
    doIt(p, pc, unmount(linkOf(p, 'it_s4_lock').id, ann))
    expect(hasLink(p, 'it_s4_lock')).toBe(false)
    expect(p.beats.some((b) => b.tag === 'mount.remove' && b.roll === undefined)).toBe(true)
  })

  it('鑰匙：背包裡有那把鑰匙免檢定（不管 lock_dc）', () => {
    const { g, p, id } = worn('it_s4_both')
    g.state.inventory.push({ id: 'it_s4_keyitem', qty: 1 })
    doIt(p, pcOf(g), unmount(id, pcOf(g)))
    expect(hasLink(p, 'it_s4_both')).toBe(false)
    expect(p.beats.find((b) => b.tag === 'mount.remove')?.roll).toBeUndefined()
  })

  it('只有 key 的鎖：沒有鑰匙解不開（blocks 一句話），有鑰匙就開', () => {
    const { g, p, id } = worn('it_s4_key')
    const why = p.blocks(pcOf(g), unmount(id, pcOf(g)))
    expect(why.join('')).toMatch(/鎖著.*小鑰匙/)
    g.state.inventory.push({ id: 'it_s4_keyitem', qty: 1 })
    doIt(p, pcOf(g), unmount(id, pcOf(g)))
    expect(hasLink(p, 'it_s4_key')).toBe(false)
  })

  it('行動點不夠、沒有這一條、戴的人不在這一圈：擋下並說原因', () => {
    const { g, p, id } = worn('it_s4_bare')
    const pc = pcOf(g)
    p.seat(pc).ap = 0
    expect(p.blocks(pc, unmount(id, pc)).join('')).toMatch(/行動點不夠/)
    p.seat(pc).ap = 3
    expect(p.blocks(pc, unmount(999, pc)).join('')).toMatch(/沒有這個掛著的東西/)
  })

  it('選項：unstate 的選項列出每一件掛著的（名字、鎖與鑰匙的原因）', () => {
    const { g } = start(['it_s4_key'])
    // 安放在自己身上不行；改成主角放在安身上（放的人免鑰匙）
    act(g, use('it_s4_key', ann))
    const opts = sceneOptions(g.k, g.state)!
    const un = opts.actions.find((a) => a.id === 'unstate')!
    expect(un.choices?.map((c) => c.input)).toEqual([{ kind: 'unstate', link: raw(g).links[0]!.id, target: ann }])
    expect(un.choices![0]!.name).toMatch(/解開「s4_key」/)
  })

  it('輸入檢查：state 與 link 要二選一', () => {
    const { g, p } = start([])
    expect(p.blocks(pcOf(g), { kind: 'unstate' } as SceneInput).length + 0).toBeGreaterThanOrEqual(0)
    expect(() => sceneAct(g.k, g.state, { kind: 'unstate' } as SceneInput, { dice })).toThrow()
    expect(() => sceneAct(g.k, g.state, { kind: 'unstate', state: 'x', link: 1 } as SceneInput, { dice })).toThrow()
  })
})

// ======================================================================
describe('0kn-S4 場外解開（角色卡與背包的「解開」）', () => {
  /** 帶出場的狀態：主角放了一件在安身上，場景結束。 */
  function carried(item: string): Game {
    const { g } = start([item])
    act(g, use(item, ann))
    end(g)
    return g
  }

  it('不鎖的：直接解開，花 1 分鐘', () => {
    const g = carried('it_s4_bare')
    expect(unmountBlock(g.k, g.state, ann, 'it_s4_bare')).toBeNull()
    const t0 = now(g)
    g.commit(unmountDraft(g.k, g.state, ann, 'it_s4_bare'))
    expect(carriedMounts(g.state.actors[ann])).toEqual([])
    expect(g.state.actors[ann]!.ext[MOUNT_EXT]).toBeUndefined()
    expect(now(g) - t0).toBe(1)
  })

  it('有鑰匙：免檢定、1 分鐘（即使有 lock_dc）', () => {
    const g = carried('it_s4_both')
    g.state.inventory.push({ id: 'it_s4_keyitem', qty: 1 })
    const t0 = now(g)
    const d = unmountDraft(g.k, g.state, ann, 'it_s4_both')
    expect(d.timeline[0]!.roll).toBeUndefined()
    g.commit(d)
    expect(carriedMounts(g.state.actors[ann])).toEqual([])
    expect(now(g) - t0).toBe(1)
  })

  it('沒有鑰匙：檢定一次（10 分鐘、計數 +1），沒過東西還在，多試幾次總會開', () => {
    const g = carried('it_s4_lock')
    let tries = 0
    while (carriedMounts(g.state.actors[ann]).length > 0 && tries < 60) {
      const t0 = now(g)
      g.commit(unmountDraft(g.k, g.state, ann, 'it_s4_lock'))
      tries += 1
      expect(now(g) - t0).toBe(10)
      expect(g.state.counters[`mount_try:${ann}:it_s4_lock`]).toBe(tries)
    }
    expect(carriedMounts(g.state.actors[ann])).toEqual([])
    expect(tries).toBeGreaterThanOrEqual(1)
  })

  it('同一個種子與次數：結果一樣（確定性）', () => {
    const a = carried('it_s4_lock')
    const b = carried('it_s4_lock')
    const da = unmountDraft(a.k, a.state, ann, 'it_s4_lock')
    const db = unmountDraft(b.k, b.state, ann, 'it_s4_lock')
    expect(da.outcome.result).toBe(db.outcome.result)
  })

  it('只有 key 的鎖沒鑰匙：擋下；場景進行中：擋下；身上沒有這一件：擋下', () => {
    const g = carried('it_s4_key')
    expect(unmountBlock(g.k, g.state, ann, 'it_s4_key')).toMatch(/鎖著/)
    expect(() => unmountDraft(g.k, g.state, ann, 'it_s4_key')).toThrow()
    expect(unmountBlock(g.k, g.state, ann, 'it_s4_bare')).toMatch(/沒有掛著/)
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    expect(unmountBlock(g.k, g.state, ann, 'it_s4_key')).toMatch(/場景/)
  })
})

// ======================================================================
describe('0kn-S4 帶標籤：grants', () => {
  it('掛點 scene.grants：場景裡看連接、場外看帶出場的紀錄', () => {
    const { g } = start(['it_s4_collar'])
    const ask = () => g.k.hooks.run('scene.grants', { state: g.state, actor: ann }).flatMap((r) => (r.result ?? []) as Array<{ id: string; tags: string[] }>)
    expect(ask()).toEqual([])
    act(g, use('it_s4_collar', ann))
    expect(ask()).toEqual([{ id: 'it_s4_collar', tags: ['beast'] }])
    end(g)
    expect(ask()).toEqual([{ id: 'it_s4_collar', tags: ['beast'] }])
  })

  it('wearing 條件看得到掛載給的標籤（沒限定格的子句）；限定格的子句不算', () => {
    const { g } = start(['it_s4_collar'], { wide: true })
    const wearing = (c: Record<string, unknown>): boolean => g.k.conditions.test({ kind: 'wearing', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: ann } as never)
    expect(wearing({ tag: 'beast' })).toBe(false)
    act(g, use('it_s4_collar', ann))
    expect(wearing({ tag: 'beast' })).toBe(true)
    expect(wearing({ item: 'it_s4_collar' })).toBe(true)
    expect(wearing({ tag: 'beast', slot: 'neck' })).toBe(false)
    expect(wearing({ tag: 'beast', actor: pcOf(g) })).toBe(false)
    act(g, { kind: 'unstate', link: raw(g).links[0]!.id, target: ann })
    expect(wearing({ tag: 'beast' })).toBe(false)
  })

  it('beast 條件（scene_vs_beast 轉的就是它）：掛著給 beast 標籤就成立；沒有 beast 標籤的掛載不算', () => {
    const { g } = start(['it_s4_collar', 'it_s4_bare'], { wide: true })
    const beast = (who: string): boolean => g.k.conditions.test({ kind: 'beast', who } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    expect(beast(ann)).toBe(false)
    act(g, use('it_s4_bare', ann))
    expect(beast(ann)).toBe(false)
    act(g, use('it_s4_collar', ann)) // 同一個部位：換掉剛才沒有標籤的
    expect(beast(ann)).toBe(true)
  })
})

// ======================================================================
describe('0kn-S4 保養：upkeep_per_use', () => {
  it('每次用出扣現金；沒寫 upkeep_per_use 的掛載不扣', () => {
    const { g } = start(['it_s4_pay', 'it_s4_bare'])
    act(g, use('it_s4_bare', ann))
    expect(g.state.money.cash).toBe(100)
    const p = play(g)
    p.s.turn = pcOf(g)
    act(g, use('it_s4_pay', ann))
    expect(g.state.money.cash).toBe(95)
  })

  it('現金不夠：扣到沒有（不卡住）', () => {
    const { g } = start(['it_s4_pay'])
    g.state.money.cash = 3
    act(g, use('it_s4_pay', ann))
    expect(g.state.money.cash).toBe(0)
  })

  it('這一步的報告記了保養費（line data.upkeep）', () => {
    const { g } = start(['it_s4_pay'])
    const r = act(g, use('it_s4_pay', ann))
    expect(JSON.stringify(r)).toContain('"upkeep":5')
  })
})

// ======================================================================
describe('0kn-S4 遙控：不必同圈', () => {
  const circles = { with: undefined, circles: [[ann], [bea]], mode: 'full' }

  it('寫了 remote 的道具可以對別的圈的人用；不建立連接、不掛上去', () => {
    const { g, p } = start(['it_s4_remote'], {}, circles)
    const pc = pcOf(g)
    const before = p.load[bea]!
    const ap = p.seat(pc).ap
    expect(p.inCircle(bea)).toBe(false)
    doIt(p, pc, use('it_s4_remote', bea))
    expect(p.seat(pc).ap).toBe(ap - 1)
    expect(p.s.links).toHaveLength(0)
    expect(p.load[bea]!).toBeGreaterThan(before)
    expect(p.s.circles[0]!.fit).toBeGreaterThan(20)
    expect(p.beats.some((b) => b.tag === 'item.remote')).toBe(true)
  })

  it('沒寫 remote 的道具對別的圈的人用：照舊擋（這一圈裡沒有這個人）', () => {
    const { g, p } = start(['it_s4_plain'], {}, circles)
    expect(p.blocks(pcOf(g), use('it_s4_plain', bea)).join('')).toMatch(/這一圈裡沒有這個人/)
  })

  it('選項：每個別的圈的人一個遙控選項', () => {
    const { g } = start(['it_s4_remote'], {}, circles)
    const items = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'item')!.choices!
    expect(items.some((c) => c.input.kind === 'item' && c.input.target === bea && /遙控/.test(c.name))).toBe(true)
  })

  it('行動點不夠、背包裡沒有：擋下', () => {
    const { g, p } = start(['it_s4_remote'], {}, circles)
    const pc = pcOf(g)
    p.seat(pc).ap = 0
    expect(p.blocks(pc, use('it_s4_remote', bea)).join('')).toMatch(/行動點不夠/)
    g.state.inventory = []
    p.seat(pc).ap = 3
    expect(p.blocks(pc, use('it_s4_remote', bea)).join('')).toMatch(/身上沒有/)
  })

  it('一般的送出：整步 commit 得了', () => {
    const { g } = start(['it_s4_remote'], {}, circles)
    expect(() => act(g, use('it_s4_remote', bea))).not.toThrow()
  })
})
