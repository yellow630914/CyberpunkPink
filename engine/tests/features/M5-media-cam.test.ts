// 驗收測試：dev/work/M5-media-cam.md（cpp-feature）。鏡頭與視角改成定案的表：五種鏡頭來源（錄影義體、攝影臂、無人機、監視器含針孔、別人的義眼）、七種視角、
// 攝影臂（戴著＝隨身鏡頭、夾在定點＝固定機位；戴著不佔行動點，戰鬥中收合或拆裝花 1 點）、針孔（監視器，品質上限 1，不能開直播）、舊的 camera 視角讀成 fixed。
// 規格：MEDIA 1.1、1.2、1.3、2、2.2、3、6 節；ITEMS 第 6 節；EQUIPMENT 第 3 節；DECISIONS 2026-11-27「鏡頭與視角表定案」。
// 內容一律用測試自帶的最小假資料：義體、攝影臂與無人機的替身 provider（角色 ext 的 rec、arm、drec）、幾件攝影臂與針孔物品；
// 一條接真的 gear 的測試：攝影臂是飾品，戴在通用格時被動效果 arm_rec 讓人有一個隨身鏡頭。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, attachActivityEnd, countItem, endActivity, toMinutes } from '../../src'
import {
  MEDIA_ARM_ACTION, camBlock, camRows, dropCamera, retrieveCamera, lensesOf, materialOf, mediaFeature, mediaRules, mediaView, qualityParts, readMedia, setCamera, convertDraft,
} from '../../src/features/media'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature, unequip } from '../../src/features/gear'
import { goLive, livePreview, liveFeature } from '../../src/features/live'
import { BATTLE_SETUPS, TEST_COMBAT, enemyUnit, makeActor, makeGame } from '../../src/testkit'
import type { ActorOverrides } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

const TOY: Feature = {
  id: 'cam_toy',
  install(k: Kernel) {
    for (const [stat, key] of [['rec_grade', 'rec'], ['arm_rec', 'arm'], ['drone_rec', 'drec']] as const) {
      k.stats.addStatProvider(stat, 'cam_toy', (state, actor) => {
        const v = state.actors[actor]?.ext[key]
        return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
      })
    }
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'cam_toy', validate: () => [] })
    k.conditions.register({ kind: 'channel_open', owner: 'cam_toy', validate: () => [], test: (_c, ctx) => ctx.state.flags.channel_on === true, describe: () => '要開著頻道' })
  },
}

const item = (id: string, name: string, camera: string, grade: number, category = 'tool'): Rec => ({ id, name, desc: `${name}。`, category, grade, size: 1, legal: 'free', camera })
const PACK: ContentPack = {
  id: 'cam_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }, { id: 'd_b', name: '乙區' }],
    facility_type: [{ id: 'fac_plain', name: '一般的店' }],
    block: [{ id: 'blk_a', name: '甲街' }],
    item: [
      item('arm_1', '攝影臂 I', 'arm', 1), item('arm_2', '攝影臂 II', 'arm', 2), item('arm_3', '攝影臂 III', 'arm', 3), item('cam_pin', '針孔攝影機', 'pinhole', 1),
      { ...item('arm_g2', '萬華鏡攝影臂 II', 'arm', 2, 'accessory'), effects: [{ stat: 'arm_rec', amount: 2 }] },
      { id: 'not_cam', name: '一般工具', desc: '一般工具。', category: 'tool', grade: 1, size: 1, legal: 'free' },
    ] as never,
  },
}

const buddy = (o: ActorOverrides = {}) => makeActor({ id: 'bud', name: '夥伴', role: 'companion', ...o })
function make(o: { pc?: ActorOverrides; actors?: ReturnType<typeof makeActor>[]; patch?: Partial<GameState>; features?: Feature[] } = {}): G {
  return makeGame({
    features: [mediaFeature, TOY, TEST_COMBAT, ...(o.features ?? [])], content: [PACK], pc: { ext: { rec: 3 }, ...o.pc },
    ...(o.actors ? { actors: o.actors } : {}), patch: { flags: { channel_on: true }, ...o.patch },
  }).game
}
const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...extra })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const media = (g: G) => readMedia(g.state)
const recs = (g: G) => Object.values(media(g).records)
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
const haveItem = (g: G, id: string, qty = 1): void => { give(g, [{ op: 'item', id, qty }]) }
const convert = (g: G, id: string) => { g.commit(convertDraft(g.k, g.state, id)); return media(g).footage[media(g).records[id]!.made!]! }
function endOf(g: G, kind: string, o: { id?: string; origin?: Rec; outcome?: string; result?: Rec } = {}): void {
  const end = endActivity(g.k, { state: g.state, kind, id: o.id ?? 'x1', origin: { by: 'test', ...o.origin }, outcome: o.outcome ?? 'done', result: o.result ?? {} })
  g.commit(attachActivityEnd(sys([...end.changes], `${kind}.end`), end))
}
/** 開打的設定：隊上的人上場（真的角色），敵人不動。 */
const foeSetup = (g: G): BattleSetup => ({
  ...BATTLE_SETUPS.encounter(),
  allies: ['pc', ...Object.keys(g.state.actors).filter((id) => id !== 'pc')].map((id) => ({ from: 'actor' as const, id })),
  foes: [{ from: 'unit', unit: enemyUnit('minion', 1, { ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec }] as never,
})
async function fight(g: G, mutate?: (b: NonNullable<GameState['battle']>) => void): Promise<void> {
  g.startBattle(foeSetup(g))
  await finish(g, mutate)
}
async function finish(g: G, mutate?: (b: NonNullable<GameState['battle']>) => void): Promise<void> {
  const b = structuredClone(g.state.battle!)
  mutate?.(b)
  b.result = { outcome: 'win', text: '結束。' }
  g.commit({ kind: 'combat', action: 'battle.step', location: {}, party: [], timeline: [], changes: [{ op: 'battle', state: b, step: true }], outcome: { result: 'win', summary: '結束。' } }, { attach: true, turn: false })
  await g.finishBattle()
}

// ===================================================================================================================
describe('驗收：戴著攝影臂的紀錄（MEDIA 2.2 節）', () => {
  it('主角戴 II 級攝影臂、隊友裝錄影眼、主角裝錄影眼 → 三則紀錄：隨身鏡頭（有你）、跟拍（有你）、主角的 POV（沒有你）；共用同一件事', async () => {
    const g = make({ pc: { ext: { rec: 3, arm: 2 } }, actors: [buddy({ ext: { rec: 2 } })] })
    await fight(g)
    const list = recs(g)
    expect(list).toHaveLength(3)
    const by = (kind: string) => list.find((r) => r.pov.kind === kind)!
    expect(by('worn')).toMatchObject({ by: 'pc', grade: 2, pov: { kind: 'worn', who: 'pc' } })
    expect(by('worn').marks).toContain('self')
    expect(by('follow')).toMatchObject({ by: 'bud', grade: 2 })
    expect(by('follow').marks).toContain('self')
    expect(by('self_pov')).toMatchObject({ by: 'pc', grade: 3 })
    expect(by('self_pov').marks).not.toContain('self')
    expect(new Set(list.map((r) => r.event)).size).toBe(1)
    // 轉成素材：視角帶過去；隨身鏡頭的品質上限是攝影臂的等級 II
    const f = convert(g, by('worn').id)
    expect(f).toMatchObject({ pov: { kind: 'worn', who: 'pc' }, self: true })
    expect(qualityParts(g.k, g.state, by('worn')).cap).toBe(2)
    expect(materialOf(g.k, g.state, f.id)!.pov_text).toContain('隨身鏡頭')
  })

  it('攝影臂戴在隊友身上 → 隨身鏡頭，self 為假（主角就算也在畫面裡也不算）', async () => {
    const g = make({ pc: { ext: {} }, actors: [buddy({ ext: { arm: 3 } })] })
    await fight(g)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: 'bud', grade: 3, pov: { kind: 'worn', who: 'bud' } })
    expect(recs(g)[0]!.marks).not.toContain('self')
    expect(convert(g, recs(g)[0]!.id).self).toBe(false)
  })

  it('攝影臂 I 級品質最高 1；超過 III 級也只算 III（攝影臂最高 III）', () => {
    const g = make({ pc: { ext: { rec: 0, arm: 1 } } })
    expect(lensesOf(g.k, g.state)[0]).toMatchObject({ kind: 'arm', grade: 1 })
    const h = make({ pc: { ext: { rec: 0, arm: 3 } } })
    expect(lensesOf(h.k, h.state)[0]!.grade).toBe(3)
  })

  it('來自 gear 的攝影臂：飾品戴在通用格，被動效果 arm_rec 讓戴的人有隨身鏡頭；脫下就沒有', () => {
    const g = make({
      features: [characterFeature, gearFeature], pc: { ext: { rec: 0, gear: { worn: {}, acc: {}, carry: {}, quick: [], coat: 'open' } } },
    })
    haveItem(g, 'arm_g2')
    expect(lensesOf(g.k, g.state)).toHaveLength(0)
    g.commit(equip(g.k, g.state, 'pc', 'arm_g2'))
    expect(g.k.stats.stat(g.state, 'pc', 'arm_rec')).toBe(2)
    expect(lensesOf(g.k, g.state).map((l) => [l.id, l.pov.kind, l.grade])).toEqual([['arm:pc', 'worn', 2]])
    // 戴著的那一支不能再拆下來夾（背包裡沒有多的）
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_g2' }))).toContain('都是戴著的')
    g.commit(unequip(g.k, g.state, 'pc', 'arm_g2'))
    expect(lensesOf(g.k, g.state)).toHaveLength(0)
    // 脫下來之後就能夾
    g.commit(setCamera(g.k, g.state, { item: 'arm_g2' }))
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind)).toEqual(['fixed'])
  })
})

// ===================================================================================================================
describe('驗收：夾在定點的攝影臂（固定機位）', () => {
  it('拆下夾在定點 → 固定機位（記區、街區、設施）；主角在那個地點時有你；離開後的事件不錄；回來又錄', () => {
    const g = make({ pc: { ext: {} }, patch: { location: { district: 'd_a', block: 'blk_a', facility: 'fac_plain' } } })
    haveItem(g, 'arm_2')
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    expect(media(g).placed[0]).toMatchObject({ kind: 'arm', item: 'arm_2', grade: 2, at: { district: 'd_a', block: 'blk_a', facility: 'fac_plain' } })
    expect(lensesOf(g.k, g.state)[0]).toMatchObject({ kind: 'clamp', pov: { kind: 'fixed' }, by: 'pc', grade: 2 })
    expect(camRows(g.k, g.state)[0]).toMatchObject({ kind: 'clamp', name: '攝影臂 II', recording: true, place: { district: 'd_a', block: 'blk_a', facility: 'fac_plain' } })
    endOf(g, 'event', { result: { event: 'ev_here' } })
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ pov: { kind: 'fixed' }, grade: 2 })
    expect(recs(g)[0]!.marks).toContain('self')
    // 離開那個地點：事件不錄（沒有鏡頭，記一則沒錄到的）
    g.state.location = { district: 'd_b' }
    expect(lensesOf(g.k, g.state)).toHaveLength(0)
    expect(camRows(g.k, g.state)[0]!.recording).toBe(false)
    endOf(g, 'event', { id: 'x2', result: { event: 'ev_away' } })
    expect(recs(g)).toHaveLength(2)
    expect(recs(g).filter((r) => r.pov.kind === 'fixed')).toHaveLength(1)
    expect(recs(g).find((r) => r.source.ref === 'ev_away')).toMatchObject({ by: null, miss: 'none' })
    // 回到那個地點又錄
    g.state.location = { district: 'd_a', block: 'blk_a', facility: 'fac_plain' }
    expect(lensesOf(g.k, g.state)).toHaveLength(1)
    // 同一個街區不同設施不算同一個地點
    g.state.location = { district: 'd_a', block: 'blk_a' }
    expect(lensesOf(g.k, g.state)).toHaveLength(0)
  })

  it('夾上不花時間、物品離開背包；已經夾好的不能搬到別處（帶 uid 擋下）；不存在的 uid、背包裡沒有的都不行', () => {
    const g = make({ pc: { ext: {} }, patch: { location: { district: 'd_a' } } })
    haveItem(g, 'arm_2')
    const t0 = toMinutes(g.state.time)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    expect(toMinutes(g.state.time)).toBe(t0)
    expect(countItem(g.state.inventory, 'arm_2')).toBe(0)
    const id = media(g).placed[0]!.id
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_2', uid: id }))).toBe('夾好的要回到那個地點收回來，才能再放到別處。')
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_2', uid: 'cm99' }))).toBe('沒有這一台夾著或藏好的鏡頭。')
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_2' }))).toBe('背包裡沒有多的攝影臂 II了。')
    expect(media(g).placed).toHaveLength(1)
  })

  it('戰鬥中不能換地方、不能藏針孔：活動進行中提交 media.cam 被擋', () => {
    const g = make({ pc: { ext: {} }, patch: { location: { district: 'd_a' } } })
    haveItem(g, 'arm_2')
    haveItem(g, 'cam_pin')
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    const uid = media(g).placed[0]!.id
    g.startBattle(foeSetup(g))
    expect(camBlock(g.k, g.state, { item: 'arm_2', uid }).block).not.toBeNull()
    expect(camBlock(g.k, g.state, { item: 'cam_pin' }).block).not.toBeNull()
    expect(reasonOf(() => dropCamera(g.k, g.state, uid))).not.toBe('')
  })

  it('背包裡沒有多的、不是攝影臂、戴著的那一件都不能再夾；夾上的那一支離開背包；收回之後回到背包、不再錄', () => {
    const g = make({ pc: { ext: { arm: 1 } }, patch: { location: { district: 'd_a' } } })
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_1' }))).toContain('背包裡沒有多的')
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'not_cam' }))).toBe('那不是攝影臂或針孔攝影機。')
    // 背包裡一支攝影臂，已經有人戴著（arm_rec 1）：不能夾
    haveItem(g, 'arm_1')
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_1' }))).toContain('都是戴著的')
    haveItem(g, 'arm_1')
    g.commit(setCamera(g.k, g.state, { item: 'arm_1' }))
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind).sort()).toEqual(['fixed', 'worn'])
    // 夾上的那一支離開了背包：背包只剩戴著的那一支，不能再夾
    expect(countItem(g.state.inventory, 'arm_1')).toBe(1)
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_1' }))).toContain('都是戴著的')
    const id = media(g).placed[0]!.id
    g.commit(retrieveCamera(g.k, g.state, id))
    expect(media(g).placed).toEqual([])
    expect(countItem(g.state.inventory, 'arm_1')).toBe(2)
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind)).toEqual(['worn'])
    expect(reasonOf(() => dropCamera(g.k, g.state, 'cm99'))).toBe('沒有這一台夾著或藏好的鏡頭。')
  })

  it('一個地方可以同時夾好幾支：兩支各記一則（共用同一件事）', () => {
    const g = make({ pc: { ext: {} }, patch: { location: { district: 'd_a' } } })
    haveItem(g, 'arm_2', 2)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    endOf(g, 'event', { result: { event: 'ev_x' } })
    expect(recs(g)).toHaveLength(2)
    expect(new Set(recs(g).map((r) => r.event)).size).toBe(1)
  })
})

// ===================================================================================================================
describe('驗收：針孔（監視器視角）', () => {
  it('藏針孔 → 監視器視角、品質上限 1；花 10 分鐘；視角是 cctv、不看拍攝者的功夫；不是玩家自己的 POV', () => {
    const g = make({ pc: { ext: {}, skills: { perform: 5 } }, patch: { location: { district: 'd_a' } } })
    haveItem(g, 'cam_pin')
    const t = toMinutes(g.state.time)
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    expect(toMinutes(g.state.time) - t).toBe(mediaRules(g.k).cam.pinhole_minutes)
    expect(media(g).placed[0]).toMatchObject({ kind: 'pinhole', at: { district: 'd_a' } })
    expect(media(g).placed[0]!.item).toBeUndefined()
    expect(countItem(g.state.inventory, 'cam_pin')).toBe(0)
    expect(lensesOf(g.k, g.state)[0]).toMatchObject({ kind: 'pinhole', pov: { kind: 'cctv' }, grade: 1, live: false })
    endOf(g, 'event', { result: { event: 'ev_x' }, origin: { ext: { record: { hq: true, celebrity: true } } } })
    const r = recs(g).find((x) => x.pov.kind === 'cctv')!
    expect(r).toMatchObject({ grade: 1 })
    expect(r.marks).not.toContain('self')
    expect(qualityParts(g.k, g.state, r)).toMatchObject({ cap: 1, value: 1 })
    // 事件寫了 self 才算畫面裡有你（監視器看當時的畫面）
    endOf(g, 'event', { id: 'x2', result: { event: 'ev_y' }, origin: { ext: { record: { self: true } } } })
    expect(recs(g).filter((x) => x.pov.kind === 'cctv').some((x) => x.marks.includes('self'))).toBe(true)
    // 換地方不在了就不錄
    g.state.location = { district: 'd_b' }
    expect(lensesOf(g.k, g.state)).toHaveLength(0)
    // 轉成素材：視角是監視器，看點 −1、可信 +2
    const f = convert(g, r.id)
    expect(materialOf(g.k, g.state, f.id)).toMatchObject({ pov_text: '監視器', povs: [{ kind: 'cctv' }] })
  })

  it('事件給的監視器畫面（既有的監控）：等級照規則表 cctv_grade（預設 1）', () => {
    const g = make({ pc: { ext: {} } })
    endOf(g, 'event', { result: { event: 'ev_x' }, origin: { ext: { record: { pov: { kind: 'cctv' } } } } })
    expect(recs(g)[0]).toMatchObject({ pov: { kind: 'cctv' }, grade: 1 })
    expect(mediaRules(g.k).pov.cctv_grade).toBe(1)
  })

  it('不能用來開直播：只有針孔的局開不了，有針孔也有義體的局，直播的鏡頭清單裡沒有針孔', () => {
    const g = makeGame({
      features: [mediaFeature, TOY, liveFeature], content: [PACK], pc: { ext: {} }, patch: { flags: { channel_on: true }, location: { district: 'd_a' } },
    }).game
    haveItem(g, 'cam_pin')
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind)).toEqual(['cctv'])
    expect(livePreview(g.k, g.state).cameras).toEqual([])
    expect(reasonOf(() => goLive(g.k, g.state))).toContain('監視器與別人的義眼不能開直播')
    const h = makeGame({
      features: [mediaFeature, TOY, liveFeature], content: [PACK], pc: { ext: { rec: 2 } }, patch: { flags: { channel_on: true }, location: { district: 'd_a' } },
    }).game
    haveItem(h, 'cam_pin')
    h.commit(setCamera(h.k, h.state, { item: 'cam_pin' }))
    expect(livePreview(h.k, h.state).cameras.map((c) => c.pov.kind)).toEqual(['self_pov'])
    expect(mediaView(h.k, h.state).lenses.map((l) => [l.pov.kind, l.live])).toEqual([['self_pov', true], ['cctv', false]])
  })
})

// ===================================================================================================================
describe('驗收：戰鬥中的攝影臂（戴著不佔行動點；收合或拆裝花 1 點）', () => {
  /** 一局：主角戴著攝影臂（替身給 arm_rec 2；背包裡那一件是戴著的）、背包裡還有一支備用的 */
  const fighter = (o: { arm?: number } = {}): G => {
    const g = make({ pc: { ext: { rec: 0, arm: o.arm ?? 2 } }, patch: { location: { district: 'd_a' } } })
    haveItem(g, 'arm_2', 2)
    return g
  }
  const mine = (g: G) => Object.values(g.battle!.units).find((u) => u.actor === 'pc')!
  const optionOf = (g: G, id: string) => g.battleOptions()!.actions.find((a) => a.id === id)
  const toPc = (g: G): void => {
    for (let i = 0; i < 40 && g.battle!.order.length > 0; i++) {
      const cur = g.battle!.order[g.battle!.turn]
      if (cur === mine(g).id) return
      const u = g.battle!.units[cur as string]
      const r = u?.control === 'player' ? g.battleAct({ action: 'end_turn' }) : g.battleNext({ anyone: true })
      expect(r.status).toBe('applied')
    }
  }

  it('戴著攝影臂進戰鬥：不扣行動點、不減每回合回復；單位沒有任何 media 的修正', () => {
    const g = fighter()
    const h = make({ pc: { ext: { rec: 0 } } })
    g.startBattle(foeSetup(g))
    h.startBattle(foeSetup(h))
    const a = Object.values(g.battle!.units).find((u) => u.actor === 'pc')!
    const b = Object.values(h.battle!.units).find((u) => u.actor === 'pc')!
    expect(a.ap).toEqual(b.ap)
    expect(a.tags).toEqual(b.tags)
    expect(a.tags).not.toContain('holding_camera')
  })

  it('收合攝影臂花 1 點行動點（cam.arm_ap）；收合後這一場不錄（沒有隨身鏡頭）；展開再花 1 點，展開後照錄', async () => {
    const g = fighter()
    g.startBattle(foeSetup(g))
    toPc(g)
    const ap0 = mine(g).ap.now
    expect(optionOf(g, MEDIA_ARM_ACTION)).toMatchObject({ ok: true, cost: { ap: 1 } })
    const r = g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'fold' } })
    expect(r.status).toBe('applied')
    expect(mine(g).ap.now).toBe(ap0 - 1)
    expect(mine(g).ext.media).toMatchObject({ folded: true })
    await finish(g)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: null, miss: 'none' })
    // 展開
    const h = fighter()
    h.startBattle(foeSetup(h))
    toPc(h)
    expect(h.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'fold' } }).status).toBe('applied')
    expect(optionOf(h, MEDIA_ARM_ACTION)!.ok).toBe(true)
    const ap1 = mine(h).ap.now
    expect(h.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'unfold' } }).status).toBe('applied')
    expect(mine(h).ap.now).toBe(ap1 - 1)
    expect(mine(h).ext.media).toEqual({})
    await finish(h)
    expect(recs(h)).toHaveLength(1)
    expect(recs(h)[0]).toMatchObject({ pov: { kind: 'worn', who: 'pc' }, by: 'pc' })
  })

  it('收合只管這一場：下一場又錄；戰鬥外的狀態沒有被動到', async () => {
    const g = fighter()
    g.startBattle(foeSetup(g))
    toPc(g)
    g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'fold' } })
    await finish(g)
    expect(media(g).placed).toEqual([])
    await fight(g)
    expect(recs(g).filter((r) => r.pov.kind === 'worn')).toHaveLength(1)
  })

  it('拆裝：把背包裡沒戴著的攝影臂夾在這裡花 1 點行動點；結束時寫進狀態，這一場的紀錄多一則固定機位；之後在這個地點照錄', async () => {
    const g = fighter()
    g.startBattle(foeSetup(g))
    toPc(g)
    const ap0 = mine(g).ap.now
    const r = g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'clamp:arm_2' } })
    expect(r.status).toBe('applied')
    expect(mine(g).ap.now).toBe(ap0 - 1)
    // 戰鬥中不碰角色的狀態（背包也沒動）
    expect(media(g).placed).toEqual([])
    expect(countItem(g.state.inventory, 'arm_2')).toBe(2)
    await finish(g)
    expect(media(g).placed).toHaveLength(1)
    expect(media(g).placed[0]).toMatchObject({ kind: 'arm', item: 'arm_2', grade: 2, at: { district: 'd_a' } })
    expect(countItem(g.state.inventory, 'arm_2')).toBe(1)
    expect(recs(g).map((r) => r.pov.kind).sort()).toEqual(['fixed', 'worn'])
    expect(recs(g).find((r) => r.pov.kind === 'fixed')!.marks).toContain('self')
    // 之後在這個地點：兩個鏡頭（戴著的與夾著的）
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind).sort()).toEqual(['fixed', 'worn'])
  })

  it('備用的攝影臂只有一支時，夾了之後同一場不能再夾；沒有備用的（戴著的就是唯一一件），夾的選項灰掉並說明原因', () => {
    const g = fighter()
    g.startBattle(foeSetup(g))
    toPc(g)
    const picks = () => (g.battleOptions()!.actions.find((a) => a.id === MEDIA_ARM_ACTION) as Rec).picks.find((p: Rec) => p.key === 'arm').options as Rec[]
    expect(picks().find((o) => o.value === 'clamp:arm_2')!.blocks).toEqual([])
    expect(g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'clamp:arm_2' } }).status).toBe('applied')
    expect(picks().find((o) => o.value === 'clamp:arm_2')!.blocks.join('')).toContain('背包裡沒有多的攝影臂')
    // 直接做也被擋，原因是完整的一句
    const r = g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'clamp:arm_2' } })
    expect(r.status).toBe('refused')
    expect((r.reasons ?? []).join('')).toContain('背包裡沒有多的攝影臂')
    // 只有一件、而且戴著：從頭就灰掉
    const h = make({ pc: { ext: { rec: 0, arm: 2 } } })
    haveItem(h, 'arm_2')
    h.startBattle(foeSetup(h))
    toPc(h)
    const opts = (h.battleOptions()!.actions.find((a) => a.id === MEDIA_ARM_ACTION) as Rec).picks.find((p: Rec) => p.key === 'arm').options as Rec[]
    expect(opts.find((o) => o.value === 'clamp:arm_2')!.blocks.join('')).toContain('背包裡沒有多的攝影臂')
  })

  it('收回夾在這裡的攝影臂花 1 點行動點；結束時從狀態拿掉，這一場那一台不錄；夾在別處的收不了（戰鬥中不能換地方）', async () => {
    const g = make({ pc: { ext: { rec: 0 } }, patch: { location: { district: 'd_a' } } })
    haveItem(g, 'arm_2', 2)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    const here = media(g).placed[0]!.id
    // 第二支夾在別處
    g.state.location = { district: 'd_b' }
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    g.state.location = { district: 'd_a' }
    g.startBattle(foeSetup(g))
    toPc(g)
    const other = media(g).placed.find((c) => c.id !== here)!.id
    const opts = ((g.battleOptions()!.actions.find((a) => a.id === MEDIA_ARM_ACTION) as Rec).picks.find((p: Rec) => p.key === 'arm').options as Rec[])
    expect(opts.find((o) => o.value === `unclamp:${other}`)!.blocks.join('')).toContain('戰鬥中不能換地方')
    expect(g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: `unclamp:${other}` } }).status).toBe('refused')
    const ap0 = mine(g).ap.now
    expect(g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: `unclamp:${here}` } }).status).toBe('applied')
    expect(mine(g).ap.now).toBe(ap0 - 1)
    await finish(g)
    expect(media(g).placed.map((c) => c.id)).toEqual([other])
    // 收回的那一支回到背包（夾上時各離開一次，收回加回一次）
    expect(countItem(g.state.inventory, 'arm_2')).toBe(1)
    // 這一場那一台已經收了，不錄；夾在別處的那台不在這裡
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: null, miss: 'none' })
  })

  it('沒有攝影臂也沒有可夾的：這個行動不出現；不是現實的戰場（內海）不出現', () => {
    const g = make({ pc: { ext: { rec: 3 } } })
    g.startBattle(foeSetup(g))
    toPc(g)
    expect(g.battleOptions()!.actions.map((a) => a.id)).not.toContain(MEDIA_ARM_ACTION)
    expect(g.k.battle.actionsFor('net').map((a) => a.id)).not.toContain(MEDIA_ARM_ACTION)
    expect(g.k.battle.actionsFor('meat').map((a) => a.id)).toContain(MEDIA_ARM_ACTION)
  })

  it('重來這場戰鬥：這一場收合與夾上的都不算（單位狀態跟著戰鬥回去）', () => {
    const g = fighter()
    g.startBattle(foeSetup(g))
    toPc(g)
    g.battleAct({ action: MEDIA_ARM_ACTION, pick: { arm: 'clamp:arm_2' } })
    expect(g.retryBattle()).toBeNull()
    expect(media(g).placed).toEqual([])
  })
})

// ===================================================================================================================
describe('舊存檔與資料', () => {
  it('舊存檔的 camera 視角讀成 fixed（紀錄、素材、片）；手持與運動的架設丟掉、腳架讀成夾著的攝影臂', () => {
    const g = make({ pc: { ext: {} } })
    give(g, [{ op: 'media.add', record: { at: 0, source: { kind: 'battle' }, label: '舊', by: 'pc', grade: 2, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true, pov: { kind: 'camera' } } }])
    expect(recs(g)[0]!.pov).toEqual({ kind: 'fixed' })
    const raw = JSON.parse(JSON.stringify(g.state.ext.media)) as Rec
    Object.values<Rec>(raw.records)[0]!.pov = { kind: 'camera' }
    raw.footage = { ft1: { title: '舊素材', text: '', type: 'battle', quality: 2, authentic: 'real', exclusive: true, involves: {}, uses: 3, made_at: 0, origin: 'own', pov: { kind: 'camera' } } }
    raw.clips = {}
    delete raw.placed
    raw.cams = [
      { uid: 'cm1', item: 'arm_2', kind: 'tripod', place: { district: 'd_a' } }, { uid: 'cm2', item: 'x', kind: 'hand', holder: 'bud' },
      { uid: 'cm3', item: 'x', kind: 'worn', holder: 'pc' }, { uid: 'cm4', item: 'cam_pin', kind: 'pinhole', place: { district: 'd_a' } },
    ]
    const old = readMedia({ ext: { media: raw } } as never)
    expect(Object.values(old.records)[0]!.pov).toEqual({ kind: 'fixed' })
    expect(old.footage.ft1!.pov).toEqual({ kind: 'fixed' })
    expect(old.placed.map((c) => [c.id, c.kind])).toEqual([['cm1', 'arm'], ['cm4', 'pinhole']])
  })

  it('舊的視角與資料的寫法（camera）在事件的 record.pov 與 footage 效果裡也讀成 fixed；不認得的視角整步不成立', () => {
    const g = make({ pc: { ext: {} } })
    give(g, [{ op: 'media.make', footage: { title: '舊', text: '', type: 'battle', quality: 2, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3, made_at: 0, origin: 'own', celebrity: false, self: false, adult: false, pov: { kind: 'camera' } } }])
    expect(Object.values(media(g).footage)[0]!.pov).toEqual({ kind: 'fixed' })
    expect(() => give(g, [{ op: 'media.add', record: { at: 0, source: { kind: 'battle' }, label: 'x', by: 'pc', grade: 1, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true, pov: { kind: 'tripod' } } }])).toThrow()
  })

  it('規則表 media_rule.cam 的新欄位：clamp_minutes、pinhole_minutes、arm_ap 可以蓋，格式不對被擋；舊的 tripod_minutes、hand_ap 沒有意義（讀的人忽略）', async () => {
    const { ruleProblems } = await import('../../src/features/media/model')
    expect(ruleProblems({ cam: { arm_ap: 2, clamp_minutes: 60, pinhole_minutes: 5 } })).toEqual([])
    expect(ruleProblems({ cam: { arm_ap: 4 } })).toEqual(['cam.arm_ap 要是 0～3 的整數'])
    const g = makeGame({ features: [mediaFeature], content: [{ id: 'r', content: { media_rule: [{ id: 'default', cam: { arm_ap: 2, clamp_minutes: 30, hand_ap: 3 } }] } }] }).game
    expect(mediaRules(g.k).cam).toEqual({ clamp_minutes: 30, pinhole_minutes: 10, arm_ap: 2 })
  })
})
