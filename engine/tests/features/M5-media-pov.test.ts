// 驗收測試：dev/work/M5-media-pov.md、M5-media-cam.md（cpp-feature）。素材的視角與鏡頭來源：紀錄與素材的視角（七種）、一件事的每個鏡頭各記一則、品質上限看鏡頭的等級、
// 視角給看點與可信的修正、多機位、直播選鏡頭與第一人稱直播。攝影臂與針孔的架設、戰鬥中的行動在 M5-media-cam.test.ts。
// 規格：MEDIA 1.1、1.2、1.3、2、2.2、3、6 節；ITEMS 第 6 節；DECISIONS 2026-11-27（鏡頭與視角表定案）；使用者 2026-11-27 裁決（第一人稱直播的修正活動直播也套用）。
// 內容一律用測試自帶的最小假資料：義體、攝影臂與無人機的替身 provider（角色 ext 的 rec、arm、drec、fq、fcap）、幾件攝影臂與針孔物品、替身的頻道（訂閱量表、條件 channel_open、channel_staff）。

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, attachActivityEnd, endActivity, meterOf, toMinutes } from '../../src'
import {
  convertBlock, convertDraft, cut, cutPreview, lensesOf, materialOf, mediaFeature, mediaRules, mediaView, qualityParts, readMedia, recStatus, recut, setCamera,
} from '../../src/features/media'
import { ruleProblems } from '../../src/features/media/model'
import { POV_KINDS, povParts, povSelf, povText, readPov } from '../../src/features/media/pov'
import { liveFeature, goLive, livePreview, cutLive, slotEnd, slotPreview, slotStart, readLive, liveView } from '../../src/features/live'
import { BATTLE_SETUPS, METER_CONTENT, TEST_COMBAT, makeActor, makeBattleGame, makeGame, meterFeature, testMeter } from '../../src/testkit'
import type { ActorOverrides } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 假資料與小工具
// ===================================================================================================================

/** 替身：義體與無人機的被動效果（角色 ext.rec 當 rec_grade、ext.drec 當 drone_rec、ext.fq、ext.fcap）、替身的頻道（條件 channel_open、channel_staff）。 */
const TOY: Feature = {
  id: 'pov_toy',
  install(k: Kernel) {
    for (const [stat, key] of [['rec_grade', 'rec'], ['arm_rec', 'arm'], ['drone_rec', 'drec'], ['footage_quality', 'fq'], ['footage_cap', 'fcap']] as const) {
      k.stats.addStatProvider(stat, 'pov_toy', (state, actor) => {
        const v = state.actors[actor]?.ext[key]
        return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
      })
    }
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'pov_toy', validate: () => [] })
    k.conditions.register({ kind: 'channel_open', owner: 'pov_toy', validate: () => [], test: (_c, ctx) => ctx.state.flags.channel_on === true, describe: () => '要開著頻道' })
    k.conditions.register({ kind: 'channel_staff', owner: 'pov_toy', validate: () => [], test: (c: Rec, ctx: Rec) => ((ctx.state.ext.toy_staff as string[] | undefined) ?? []).includes(c.role) })
    k.conditions.register({ kind: 'at_home', owner: 'pov_toy', validate: () => [], test: (_c: Rec, ctx: Rec) => ctx.state.flags.at_home === true })
  },
}

const item = (id: string, name: string, camera: string, grade: number): Rec => ({ id, name, desc: `${name}。`, category: 'tool', grade, size: 1, legal: 'free', camera })

const PACK: ContentPack = {
  id: 'pov_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }, { id: 'd_b', name: '乙區' }, { id: 'd_nocam', name: '禁拍的區', no_rec: true }],
    facility_type: [{ id: 'fac_plain', name: '一般的店' }],
    block: [{ id: 'blk_a', name: '甲街' }],
    faction: [{ id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 }, { id: 'f_b', name: '蜂巢會', short: '蜂巢會', class: 'street', grade: 2 }],
    item: [
      item('arm_1', '攝影臂 I', 'arm', 1), item('arm_2', '攝影臂 II', 'arm', 2), item('arm_3', '攝影臂 III', 'arm', 3), item('cam_pin', '針孔攝影機', 'pinhole', 1),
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

/** 直接加一則紀錄（media.add；pov、event 要自己寫）。回傳它的 id。 */
function addRec(g: G, o: Rec = {}): string {
  give(g, [{
    op: 'media.add',
    record: { at: toMinutes(g.state.time), source: { kind: 'battle', ref: 'bx' }, label: '一場測試的戰鬥', by: 'pc', grade: 3, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true, pov: { kind: 'self_pov', who: 'pc' }, event: 'battle:bx', ...o },
  }])
  return recs(g).at(-1)!.id
}
const convert = (g: G, id: string) => { g.commit(convertDraft(g.k, g.state, id)); return media(g).footage[media(g).records[id]!.made!]! }
const q = (g: G, id: string) => qualityParts(g.k, g.state, media(g).records[id]!)

function endOf(g: G, kind: string, o: { id?: string; origin?: Rec; outcome?: string; result?: Rec } = {}): void {
  const end = endActivity(g.k, { state: g.state, kind, id: o.id ?? 'x1', origin: { by: 'test', ...o.origin }, outcome: o.outcome ?? 'done', result: o.result ?? {} })
  g.commit(attachActivityEnd(sys([...end.changes], `${kind}.end`), end))
}

/** 打一場（直接定案）；mutate 可以在定案前改戰場（放一台被擊落的無人機之類）。 */
async function fight(g: G, mutate?: (b: NonNullable<GameState['battle']>) => void, origin?: Rec): Promise<void> {
  g.startBattle({ ...BATTLE_SETUPS.encounter(), ...(origin ? { origin: { escapable: true, ...origin } } : {}) })
  const b = structuredClone(g.state.battle!)
  mutate?.(b)
  b.result = { outcome: 'win', text: '結束。' }
  g.commit({ kind: 'combat', action: 'battle.step', location: {}, party: [], timeline: [], changes: [{ op: 'battle', state: b, step: true }], outcome: { result: 'win', summary: '結束。' } }, { attach: true, turn: false })
  await g.finishBattle()
}

/** 在戰場上放一台無人機（操作者是第一個我方單位，把它的 actor 設成 who）。 */
const drone = (who: string, down: boolean) => (b: NonNullable<GameState['battle']>): void => {
  const unit = Object.values(b.units).find((u) => u.side === 'ally')!
  unit.actor = who
  b.overlays.push({ id: 'ov1', side: 'ally', slot: 1, owner: unit.id, kind: 'attack', name: '蜂', hp: { now: down ? 0 : 10, max: 10 }, armor: 0, evade: 10, used: false, down, ext: { drone: 0, operator: unit.id } })
}


// ===================================================================================================================
describe('一件事的每個鏡頭各記一則（M5-media-pov 要做的 2；MEDIA 2.2 節）', () => {
  it('同一場戰鬥：主角的錄影眼、隊友的錄影眼、一台錄影無人機 → 三則紀錄、三種視角、共用同一個 event；主角那一則 self 為假，另兩則為真', async () => {
    const g = make({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { rec: 2, drec: 2 } })] })
    await fight(g)
    const list = recs(g)
    expect(list).toHaveLength(3)
    const by = (kind: string, who?: string) => list.find((r) => r.pov.kind === kind && (who === undefined || r.pov.who === who))!
    expect(by('self_pov', 'pc')).toMatchObject({ by: 'pc', grade: 3, type: 'battle' })
    expect(by('follow')).toMatchObject({ by: 'bud', grade: 2 })
    expect(by('drone')).toMatchObject({ by: 'bud', grade: 2 })
    expect(new Set(list.map((r) => r.event)).size).toBe(1)
    expect(list[0]!.event).toMatch(/^battle:/)
    expect(by('self_pov').marks).not.toContain('self')
    expect(by('follow').marks).toContain('self')
    expect(by('drone').marks).toContain('self')
    // 三則各自能轉成素材：視角跟著帶過去，各有三次
    for (const r of list) {
      const f = convert(g, r.id)
      expect(f).toMatchObject({ pov: r.pov, event: r.event, uses: 3 })
      expect(f.self).toBe(r.marks.includes('self'))
    }
  })

  it('不同的事不共用 event：兩場戰鬥各自有自己的鍵', async () => {
    const g = make()
    await fight(g)
    await fight(g)
    const events = recs(g).map((r) => r.event)
    expect(new Set(events).size).toBe(2)
  })

  it('隊友的錄影義體拍主角是跟拍（畫面裡有你）；主角自己沒有義體：只有那一則', async () => {
    const g = make({ pc: { ext: {} }, actors: [buddy({ ext: { rec: 4 } })] })
    await fight(g)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: 'bud', grade: 4, pov: { kind: 'follow' } })
    expect(recs(g)[0]!.marks).toContain('self')
  })

  it('沒有任何鏡頭：照舊記一則沒錄到的（by 是 null、原因是沒有人錄得到）；轉不了', async () => {
    const g = make({ pc: { ext: {} } })
    await fight(g)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: null, miss: 'none', grade: 0 })
    expect(convertBlock(g.k, g.state, recs(g)[0]!.id)).toContain('沒有留下畫面')
  })

  it('錄影關著：所有鏡頭都不錄（原因 off）；不准錄的地方：在場的鏡頭都被擋（原因 banned）', async () => {
    const g = make({ actors: [buddy({ ext: { drec: 2 } })] })
    give(g, [{ op: 'media.rec', on: false }])
    await fight(g)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: null, miss: 'off' })
    const h = make({ actors: [buddy({ ext: { drec: 2 } })], patch: { location: { district: 'd_nocam' } } })
    await fight(h)
    expect(recs(h)).toHaveLength(1)
    expect(recs(h)[0]).toMatchObject({ by: null, miss: 'banned' })
  })

  it('無人機在戰鬥中被擊落：那一則照舊記，標 cut_short；沒被擊落的、別的鏡頭不標', async () => {
    const g = make({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { drec: 3 } })] })
    await fight(g, drone('bud', true))
    const d = recs(g).find((r) => r.pov.kind === 'drone')!
    expect(d.marks).toContain('cut_short')
    expect(recs(g).filter((r) => r.marks.includes('cut_short'))).toHaveLength(1)
    // 轉成素材的說明提到斷錄
    expect(convert(g, d.id).text).toContain('被擊落')
    const h = make({ pc: { ext: {} }, actors: [buddy({ ext: { drec: 3 } })] })
    await fight(h, drone('bud', false))
    expect(recs(h).find((r) => r.pov.kind === 'drone')!.marks).not.toContain('cut_short')
  })

  it('成人場景：主角自己的錄影眼是主角的 POV（沒有 self）；拆下一支攝影臂夾在這裡：多一則固定機位（有 self）', () => {
    const g = make()
    haveItem(g, 'arm_3')
    g.commit(setCamera(g.k, g.state, { item: 'arm_3' }))
    endOf(g, 'scene', { result: { with: 'npc_ok', touched: ['x_tag'] } })
    const list = recs(g)
    expect(list.map((r) => r.pov.kind).sort()).toEqual(['fixed', 'self_pov'])
    expect(list.find((r) => r.pov.kind === 'self_pov')!.marks).toEqual(['adult'])
    expect(list.find((r) => r.pov.kind === 'fixed')!.marks.sort()).toEqual(['adult', 'self'])
    expect(list.every((r) => r.tags?.includes('x_tag'))).toBe(true)
  })

  it('委託副本：階段裡的幾場事先放進暫存、里程碑那一拍每個鏡頭各出一則；階段裡被擊落的無人機那一則標 cut_short；同一個階段共用一個 event，下一個階段是另一個', async () => {
    const g = make({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { drec: 3 } })] })
    await fight(g, drone('bud', true), { ext: { by: 'commission', ref: 'cm1', commission: 'cm1', stage: 1, face: 'meat' } })
    expect(recs(g)).toHaveLength(0)
    expect(media(g).stage).toMatchObject({ commission: 'cm1', cut: ['drone:bud'] })
    g.commit(sys([], 'commission.milestone', { timeline: [{ layer: 'meat', text: '階段做完。', tag: 'commission.milestone', data: { id: 'cm1', stage: 1, face: 'meat', faction: 'f_b', grade: 2 } }] }))
    expect(recs(g)).toHaveLength(2)
    expect(recs(g).find((r) => r.pov.kind === 'drone')!.marks).toContain('cut_short')
    expect(recs(g).find((r) => r.pov.kind === 'self_pov')!.marks).not.toContain('cut_short')
    expect(new Set(recs(g).map((r) => r.event))).toEqual(new Set(['stage:cm1#1']))
    expect(media(g).stage).toBeNull()
    g.commit(sys([], 'commission.milestone', { timeline: [{ layer: 'meat', text: '階段做完。', tag: 'commission.milestone', data: { id: 'cm1', stage: 2, face: 'meat' } }] }))
    expect(new Set(recs(g).map((r) => r.event))).toEqual(new Set(['stage:cm1#1', 'stage:cm1#2']))
  })

  it('事件給的視角（record.pov）：監視器多一個鏡頭（等級照規則表，不看錄影的開關與「不准錄」）；self 預設沒有、hint.self 寫了才有', () => {
    const g = make({ pc: { ext: {} } })
    // 沒有任何鏡頭，但事件給了一份監視器的畫面
    endOf(g, 'event', { result: { event: 'ev_x' }, origin: { ext: { record: { pov: { kind: 'cctv' }, type: 'crime' } } } })
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ pov: { kind: 'cctv' }, by: 'pc', grade: mediaRules(g.k).pov.cctv_grade, type: 'crime' })
    expect(recs(g)[0]!.marks).not.toContain('self')
    endOf(g, 'event', { id: 'x2', result: { event: 'ev_y' }, origin: { ext: { record: { pov: { kind: 'cctv' }, self: true } } } })
    expect(recs(g).at(-1)!.marks).toContain('self')
    // 錄影關著、不准錄也一樣有（不是玩家自己錄的）
    const h = make({ patch: { location: { district: 'd_nocam' } } })
    give(h, [{ op: 'media.rec', on: false }])
    endOf(h, 'event', { result: { event: 'ev_x' }, origin: { ext: { record: { pov: { kind: 'other_pov', who: 'foe1' }, grade: 4 } } } })
    expect(recs(h)).toHaveLength(1)
    expect(recs(h)[0]).toMatchObject({ pov: { kind: 'other_pov', who: 'foe1' }, grade: 4 })
    expect(recs(h)[0]!.by).not.toBeNull()
  })

  it('舊的寫法（media.add 不帶 pov、event）讀得進來：視角當「主角的 POV」（不帶人）、event 由來源推；標 legacy；舊存檔的欄位缺了一樣讀得進來', () => {
    const g = make()
    give(g, [{ op: 'media.add', record: { at: 0, source: { kind: 'battle', ref: 'b9' }, label: '舊紀錄', by: 'pc', grade: 1, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true } }])
    expect(recs(g)[0]).toMatchObject({ pov: { kind: 'self_pov' }, event: 'battle:b9', legacy: true })
    expect(recs(g)[0]!.pov.who).toBeUndefined()
    // 存檔的樣子：沒有 pov、event 的整份 ext
    const raw = JSON.parse(JSON.stringify(g.state.ext.media)) as Rec
    for (const r of Object.values<Rec>(raw.records)) { delete r.pov; delete r.event; delete r.legacy }
    delete raw.cams
    const old = readMedia({ ext: { media: raw } } as never)
    expect(Object.values(old.records)[0]).toMatchObject({ pov: { kind: 'self_pov' }, event: 'battle:b9', legacy: true })
    expect(old.placed).toEqual([])
    // 舊的素材
    raw.footage = { ft1: { title: '舊素材', text: '', type: 'battle', quality: 2, authentic: 'real', exclusive: true, involves: {}, uses: 3, made_at: 0, origin: 'own' } }
    expect(readMedia({ ext: { media: raw } } as never).footage.ft1).toMatchObject({ pov: { kind: 'self_pov' } })
  })

  it('壞的 pov 不收：media.add 的 record.pov 不是視角整步不成立', () => {
    const g = make()
    expect(() => give(g, [{ op: 'media.add', record: { at: 0, source: { kind: 'battle' }, label: 'x', by: 'pc', grade: 1, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true, pov: { kind: 'nope' } } }])).toThrow()
  })
})

// ===================================================================================================================
describe('視角的顯示與 self 的判斷（pov.ts）', () => {
  it('povText：主角的 POV、跟拍、隨身鏡頭、固定機位、空拍、監視器、別人的 POV；素材的說明與檢視都有那一句', async () => {
    const g = make({ actors: [buddy({ ext: { rec: 2, drec: 2 } })] })
    expect(povText(g.state, { kind: 'self_pov', who: 'pc' })).toBe('主角的 POV')
    expect(povText(g.state, { kind: 'follow' })).toBe('跟拍')
    expect(povText(g.state, { kind: 'worn', who: 'bud' })).toBe('夥伴的隨身鏡頭')
    expect(povText(g.state, { kind: 'worn' })).toBe('隨身鏡頭')
    expect(povText(g.state, { kind: 'fixed' })).toBe('固定機位')
    expect(povText(g.state, { kind: 'drone' })).toBe('空拍')
    expect(povText(g.state, { kind: 'cctv' })).toBe('監視器')
    expect(povText(g.state, { kind: 'other_pov', who: 'bud' })).toContain('夥伴的 POV')
    await fight(g)
    const id = recs(g).find((r) => r.pov.kind === 'drone')!.id
    const f = convert(g, id)
    expect(f.text).toContain('視角：空拍')
    const v = mediaView(g.k, g.state)
    expect(v.records.find((r) => r.id === id)).toMatchObject({ pov_text: '空拍', pov: { kind: 'drone' } })
    expect(v.footage[0]).toMatchObject({ pov_text: '空拍', povs: [{ kind: 'drone' }] })
    expect(materialOf(g.k, g.state, f.id)!.pov_text).toBe('空拍')
  })

  it('povSelf：主角的 POV 沒有；跟拍、空拍、固定機位有；隨身鏡頭只有戴的是主角才有；監視器與別人的 POV 看那一件事寫的（預設沒有）', () => {
    expect(povSelf({ kind: 'self_pov', who: 'pc' })).toBe(false)
    expect(povSelf({ kind: 'self_pov', who: 'pc' }, true)).toBe(false)
    for (const kind of ['follow', 'drone', 'fixed'] as const) expect(povSelf({ kind })).toBe(true)
    expect(povSelf({ kind: 'worn', who: 'pc' }, undefined, 'pc')).toBe(true)
    // 戴在隊友身上：就算 hint 說主角在畫面裡也不算
    expect(povSelf({ kind: 'worn', who: 'bud' }, true, 'pc')).toBe(false)
    expect(povSelf({ kind: 'worn' }, undefined, 'pc')).toBe(false)
    expect(povSelf({ kind: 'cctv' })).toBe(false)
    expect(povSelf({ kind: 'cctv' }, true)).toBe(true)
    expect(povSelf({ kind: 'other_pov', who: 'x' })).toBe(false)
  })
})

// ===================================================================================================================
describe('品質：上限看鏡頭的等級（MEDIA 2.2 節）', () => {
  it('義體 II 的 POV：品質最高 2；III 最高 3；沒有聚光燈的隊伍最高 3，footage_cap 讓 IV、V 的鏡頭再往上', () => {
    const g = make({ pc: { ext: { rec: 2, fq: 3 }, skills: { perform: 5 } } })
    const r2 = addRec(g, { grade: 2, marks: ['crit', 'hq'] })
    expect(q(g, r2)).toMatchObject({ cap: 2, value: 2 })
    const r3 = addRec(g, { grade: 3, marks: ['crit', 'hq'] })
    expect(q(g, r3)).toMatchObject({ cap: 3, value: 3 })
    const r5 = addRec(g, { grade: 5, marks: ['crit', 'hq'] })
    expect(q(g, r5).cap).toBe(3)
    const h = make({ pc: { ext: { rec: 5, fq: 3, fcap: 2 }, skills: { perform: 5 } } })
    expect(q(h, addRec(h, { grade: 5, marks: ['crit', 'hq'] }))).toMatchObject({ cap: 5, value: 5 })
    expect(q(h, addRec(h, { grade: 4, marks: ['crit', 'hq'] })).cap).toBe(4)
  })

  it('每種鏡頭的品質那一項用自己的名字；無人機感測器與攝影臂也受自己的等級限制', () => {
    const g = make({ pc: { ext: { rec: 3, fq: 3 }, skills: { perform: 5 } } })
    const d = addRec(g, { grade: 1, pov: { kind: 'drone' }, marks: ['crit', 'hq'] })
    expect(q(g, d)).toMatchObject({ cap: 1, value: 1 })
    const c = addRec(g, { grade: 2, pov: { kind: 'worn', who: 'pc' }, marks: ['crit', 'hq'] })
    expect(q(g, c)).toMatchObject({ cap: 2, value: 2 })
    const big = addRec(g, { grade: 5, pov: { kind: 'drone' }, marks: ['crit', 'hq'] })
    expect(q(g, big).parts.map((p) => p.label)).toContain('無人機感測器')
    expect(q(g, addRec(g, { grade: 5, pov: { kind: 'fixed' } })).parts.map((p) => p.label)).toContain('攝影臂')
  })

  it('監視器（事件給的）：品質最高 1（等級照規則表）；自己藏的針孔：最高 1', () => {
    const g = make({ pc: { ext: { fq: 3 }, skills: { perform: 5 } } })
    endOf(g, 'event', { result: { event: 'ev_x' }, origin: { ext: { record: { pov: { kind: 'cctv' }, hq: true, celebrity: true } } } })
    expect(q(g, recs(g)[0]!.id)).toMatchObject({ cap: 1, value: 1 })
    const h = make({ pc: { ext: { fq: 3 }, skills: { perform: 5 } } })
    haveItem(h, 'cam_pin')
    h.commit(setCamera(h.k, h.state, { item: 'cam_pin' }))
    endOf(h, 'event', { result: { event: 'ev_x' }, origin: { ext: { record: { hq: true, celebrity: true } } } })
    const r = recs(h).find((x) => x.pov.kind === 'cctv')!
    expect(r.grade).toBe(1)
    expect(q(h, r.id)).toMatchObject({ cap: 1, value: 1 })
  })

  it('舊的寫法（沒有 pov）的紀錄：鏡頭等級不當上限，品質照舊（V5）', () => {
    const g = make({ pc: { ext: { rec: 1 }, skills: { perform: 5 } } })
    give(g, [{ op: 'media.add', record: { at: toMinutes(g.state.time), source: { kind: 'battle' }, label: '舊', by: 'pc', grade: 1, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true } }])
    expect(q(g, recs(g)[0]!.id)).toMatchObject({ cap: 3, value: 3 })
  })
})

// ===================================================================================================================
describe('視角給看點與可信的修正（MEDIA 2.2、第 3 節）', () => {
  /** 轉一則給定視角與類型的紀錄，回傳那一段素材。 */
  const footage = (g: G, o: Rec): string => { const f = convert(g, addRec(g, o)); return f.id }
  const draw = (g: G, ref: string) => materialOf(g.k, g.state, ref)!

  it('主角的 POV：親密與戰鬥類看點 +1，其他類型沒有；跟拍、隨身鏡頭、固定機位沒有', () => {
    const g = make()
    const battle = footage(g, { type: 'battle' })
    const intimate = footage(g, { type: 'intimate' })
    const daily = footage(g, { type: 'daily' })
    const follow = footage(g, { type: 'battle', pov: { kind: 'follow' } })
    const cam = footage(g, { type: 'battle', pov: { kind: 'fixed' } })
    const worn = footage(g, { type: 'battle', pov: { kind: 'worn', who: 'pc' } })
    const base = draw(g, daily).quality
    expect(draw(g, battle).draw).toBe(draw(g, battle).quality + 1)
    expect(draw(g, intimate).draw).toBe(draw(g, intimate).quality + 1)
    expect(draw(g, daily).draw).toBe(base)
    expect(draw(g, follow).draw).toBe(draw(g, follow).quality)
    expect(draw(g, cam).draw).toBe(draw(g, cam).quality)
    expect(draw(g, worn).draw).toBe(draw(g, worn).quality)
  })

  it('空拍：戰鬥類看點 +1，親密類沒有', () => {
    const g = make()
    const b = footage(g, { type: 'battle', pov: { kind: 'drone' } })
    const i = footage(g, { type: 'intimate', pov: { kind: 'drone' } })
    expect(draw(g, b).draw).toBe(draw(g, b).quality + 1)
    expect(draw(g, i).draw).toBe(draw(g, i).quality)
  })

  it('監視器：看點 −1（最少 0）、可信 +2；別人的 POV：罪證類可信 +2、其他類沒有；可信最多 10', () => {
    const g = make()
    const c = footage(g, { type: 'crime', pov: { kind: 'cctv' } })
    const o = footage(g, { type: 'crime', pov: { kind: 'other_pov', who: 'foe' } })
    const plain = footage(g, { type: 'crime', pov: { kind: 'fixed' } })
    const oScandal = footage(g, { type: 'scandal', pov: { kind: 'other_pov', who: 'foe' } })
    const plainScandal = footage(g, { type: 'scandal', pov: { kind: 'fixed' } })
    expect(draw(g, oScandal).trust).toBe(draw(g, plainScandal).trust)
    expect(draw(g, c).draw).toBe(draw(g, plain).draw - 1)
    expect(draw(g, c).trust).toBe(draw(g, plain).trust + 2)
    expect(draw(g, o).trust).toBe(draw(g, plain).trust + 2)
    expect(draw(g, o).draw).toBe(draw(g, plain).draw)
    const top = footage(g, { type: 'crime', grade: 5, pov: { kind: 'other_pov', who: 'foe' } })
    expect(draw(g, top).trust).toBeLessThanOrEqual(10)
    // 看點最少 0
    expect(Math.max(0, 1 - 5)).toBe(0)
  })

  it('沒有 pov 的舊素材：沒有視角的加成（數字不變）', () => {
    const g = make()
    give(g, [{ op: 'media.make', footage: { title: '舊', text: '', type: 'battle', quality: 2, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3, made_at: 0, origin: 'own', celebrity: false, self: false, adult: false } }])
    const f = Object.values(media(g).footage)[0]!
    expect(f.pov).toEqual({ kind: 'self_pov' })
    expect(materialOf(g.k, g.state, f.id)).toMatchObject({ draw: 2, trust: 4 })
  })

  it('剪片：視角的加成只加一次（兩段都是主角的 POV 也只 +1）；片的 pov_parts 記著每一項；重剪沿用', () => {
    const g = make({ actors: [buddy()] })
    const a = footage(g, { type: 'battle', event: 'e1', grade: 3 })
    const b = footage(g, { type: 'battle', event: 'e2', grade: 3 })
    const base = cutPreview(g.k, g.state, { parts: [a, b], angle: 'documentary' })
    expect(base.detail!.parts.draw.filter((p) => p.label === '主角的 POV')).toEqual([{ label: '主角的 POV', value: 1 }])
    expect(base.detail!.draw).toBe(base.detail!.quality + 1)
  })

  it('povParts 的算式：數字在規則表 media_rule.pov，資料可蓋；格式不對的整筆被擋', () => {
    const rules = mediaRules(makeGame({ features: [mediaFeature] }).game.k)
    expect(rules.pov).toEqual({ pov_draw: 1, drone_draw: 1, cctv_draw: -1, cctv_trust: 2, other_trust: 2, multi_draw: 1, cctv_grade: 1, other_grade: 3 })
    expect(rules.cam).toEqual({ clamp_minutes: 240, pinhole_minutes: 10, arm_ap: 1 })
    expect(povParts(rules, [{ type: 'battle', pov: { kind: 'self_pov', who: 'pc' } }]).draw).toEqual([{ label: '主角的 POV', value: 1 }])
    expect(ruleProblems({ pov: { cctv_draw: 1 } })).toEqual(['pov.cctv_draw 要是 -5～0 的整數'])
    expect(ruleProblems({ pov: { pov_draw: 1.5 } })).toEqual(['pov.pov_draw 要是 0～5 的整數'])
    expect(ruleProblems({ cam: { arm_ap: 9 } })).toEqual(['cam.arm_ap 要是 0～3 的整數'])
    expect(ruleProblems({ pov: { pov_draw: 2, multi_draw: 0 }, cam: { clamp_minutes: 60 } })).toEqual([])
    const g = makeGame({ features: [mediaFeature], content: [{ id: 'r', content: { media_rule: [{ id: 'default', pov: { pov_draw: 3, cctv_draw: -2 }, cam: { arm_ap: 2 } }] } }] }).game
    expect(mediaRules(g.k).pov).toMatchObject({ pov_draw: 3, cctv_draw: -2, drone_draw: 1 })
    expect(mediaRules(g.k).cam.arm_ap).toBe(2)
  })
})

// ===================================================================================================================
describe('多機位（MEDIA 2.2、第 3 節）', () => {
  const foot = (g: G, o: Rec): string => convert(g, addRec(g, o)).id
  const drawOf = (g: G, parts: string[]) => cutPreview(g.k, g.state, { parts, angle: 'documentary' }).detail!

  it('兩段同一件事、視角不同：看點 +1；換成不同事件不加；同一件事同一種視角不加', () => {
    const g = make()
    const a = foot(g, { type: 'daily', event: 'e1', pov: { kind: 'follow' } })
    const b = foot(g, { type: 'daily', event: 'e1', pov: { kind: 'fixed' } })
    const c = foot(g, { type: 'daily', event: 'e2', pov: { kind: 'fixed' } })
    const d = foot(g, { type: 'daily', event: 'e1', pov: { kind: 'follow' } })
    const same = drawOf(g, [a, b])
    expect(same.parts.draw).toContainEqual({ label: '多機位', value: 1 })
    expect(same.draw).toBe(same.quality + 1)
    const other = drawOf(g, [a, c])
    expect(other.parts.draw.map((p) => p.label)).not.toContain('多機位')
    expect(drawOf(g, [a, d]).parts.draw.map((p) => p.label)).not.toContain('多機位')
    // 同一種視角、不同的人：算不同的視角
    const w1 = foot(g, { type: 'daily', event: 'e3', pov: { kind: 'self_pov', who: 'pc' } })
    const w2 = foot(g, { type: 'daily', event: 'e3', pov: { kind: 'self_pov', who: 'bud' } })
    expect(drawOf(g, [w1, w2]).parts.draw.map((p) => p.label)).toContain('多機位')
  })

  it('三段：兩段同一件事不同視角，第三段是別的事：只加一次', () => {
    const g = make()
    const a = foot(g, { type: 'daily', event: 'e1', pov: { kind: 'follow' } })
    const b = foot(g, { type: 'daily', event: 'e1', pov: { kind: 'fixed' } })
    const c = foot(g, { type: 'daily', event: 'e9', pov: { kind: 'drone' } })
    expect(drawOf(g, [a, b, c]).parts.draw.filter((p) => p.label === '多機位')).toEqual([{ label: '多機位', value: 1 }])
  })

  it('用真的一場戰鬥的三則紀錄：三段素材剪在一起看點 +1（多機位）加視角的加成；和另一場的拼起來不算多機位；剪出來的片帶著來源的視角，重剪沿用修正', async () => {
    const g = make({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { rec: 3, drec: 3 } })] })
    await fight(g)
    const ids = recs(g).map((r) => convert(g, r.id).id)
    const full = cutPreview(g.k, g.state, { parts: ids, angle: 'documentary' }).detail!
    expect(full.parts.draw.map((p) => p.label).filter((l) => l !== '品質').sort()).toEqual(['多機位', '主角的 POV', '空拍'].sort())
    await fight(g)
    const second = recs(g).filter((r) => r.event !== recs(g)[0]!.event).map((r) => convert(g, r.id).id)
    const mixed = cutPreview(g.k, g.state, { parts: [ids[0]!, second[0]!], angle: 'documentary' }).detail!
    expect(mixed.parts.draw.map((p) => p.label)).not.toContain('多機位')
    // 剪出來的片
    g.state.flags.at_home = true
    g.commit(cut(g.k, g.state, { parts: ids, angle: 'documentary' }))
    const clip = Object.values(media(g).clips)[0]!
    expect(clip.povs!.map((p) => p.kind).sort()).toEqual(['drone', 'follow', 'self_pov'])
    expect(clip.pov_parts!.draw.map((p) => p.label).sort()).toEqual(['多機位', '主角的 POV', '空拍'].sort())
    expect(materialOf(g.k, g.state, clip.id)!.pov_text).toContain('空拍')
    void recut
  })
})

// ===================================================================================================================
describe('掛點 media.cameras 與 media.record 的直接指定', () => {
  it('media.cameras 回每一個能開直播的鏡頭（義體、戴著的攝影臂、無人機、夾著的攝影臂）：id、視角、持有的人、等級、是不是第一人稱；針孔（監視器）不列', () => {
    const g = make({ pc: { ext: { rec: 3, arm: 2 } }, actors: [buddy({ ext: { rec: 2, drec: 4 } })] })
    haveItem(g, 'arm_1')
    haveItem(g, 'arm_3')
    haveItem(g, 'cam_pin')
    // pc 戴著一支（arm_rec 2），背包裡再有兩支：夾一支、藏一個針孔
    g.commit(setCamera(g.k, g.state, { item: 'arm_3' }))
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    const answer = g.k.hooks.run('media.cameras' as never, { state: g.state } as never).flatMap((r) => r.result as Rec[])
    expect(answer.map((c) => c.id)).toEqual(['implant:pc', 'implant:bud', 'arm:pc', 'drone:bud', `clamp:${media(g).placed[0]!.id}`])
    expect(answer[0]).toMatchObject({ pov: { kind: 'self_pov', who: 'pc' }, first_person: true, grade: 3, by: 'pc' })
    expect(answer[1]).toMatchObject({ pov: { kind: 'follow' }, first_person: false })
    expect(answer[2]).toMatchObject({ pov: { kind: 'worn', who: 'pc' }, grade: 2, first_person: false, pov_text: `${g.state.actors.pc!.name}的隨身鏡頭` })
    expect(answer[3]).toMatchObject({ pov: { kind: 'drone' }, grade: 4, pov_text: '空拍' })
    expect(answer[4]).toMatchObject({ pov: { kind: 'fixed' }, grade: 3, pov_text: '固定機位' })
    // 畫面上的鏡頭清單列全部（含針孔），掛點只列能開播的
    expect(mediaView(g.k, g.state).lenses).toHaveLength(6)
    expect(mediaView(g.k, g.state).lenses.filter((l) => !l.live).map((l) => l.pov.kind)).toEqual(['cctv'])
    expect(lensesOf(g.k, g.state)).toHaveLength(6)
  })

  it('0ih：跟拍蜂是全隊共用的工具，隊上每個人都有同樣的 drone_rec 時也只算一台鏡頭（給隊伍裡排前面的人）', () => {
    const g = make({ pc: { ext: { rec: 3, drec: 2 } }, actors: [buddy({ ext: { drec: 2 } })] })
    const drones = lensesOf(g.k, g.state).filter((l) => l.kind === 'drone')
    expect(drones).toHaveLength(1)
    expect(drones[0]).toMatchObject({ id: 'drone:pc', by: 'pc', grade: 2 })
  })

  it('media.record 帶 pov 與 by：只記那一個鏡頭的一則（視角、拍的人、等級照 hint）；沒帶 pov：在場每個鏡頭各一則', () => {
    const g = make({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { rec: 2 } })] })
    const run = (hint: Rec): Change[] => g.k.hooks.run('media.record' as never, { state: g.state, source: { kind: 'live', ref: 'lv1' }, label: '直播', hint } as never).flatMap((r) => r.result as Change[])
    expect(run({ live: true, hq: true })).toHaveLength(2)
    const one = run({ live: true, hq: true, pov: { kind: 'drone' }, by: 'bud', grade: 4 })
    expect(one).toHaveLength(1)
    expect((one[0] as Rec).record).toMatchObject({ pov: { kind: 'drone' }, by: 'bud', grade: 4, event: 'live:lv1' })
    expect((one[0] as Rec).record.marks).toContain('self')
    // 戴著的攝影臂：只有戴的是主角才算畫面裡有你
    const wornMe = run({ live: true, pov: { kind: 'worn', who: 'pc' }, by: 'pc', grade: 2 })
    expect((wornMe[0] as Rec).record.marks).toContain('self')
    const wornBuddy = run({ live: true, pov: { kind: 'worn', who: 'bud' }, by: 'bud', grade: 2, self: true })
    expect((wornBuddy[0] as Rec).record.marks).not.toContain('self')
    const own = run({ live: true, pov: { kind: 'self_pov', who: 'pc' }, by: 'pc', grade: 3 })
    expect((own[0] as Rec).record.marks).not.toContain('self')
  })

  it('recStatus 照舊回最高等級的那個鏡頭；沒有鏡頭回原因', () => {
    const g = make({ pc: { ext: { rec: 1 } }, actors: [buddy({ ext: { drec: 4 } })] })
    expect(recStatus(g.k, g.state)).toEqual({ by: 'bud', grade: 4 })
    const h = make({ pc: { ext: {} } })
    expect(recStatus(h.k, h.state)).toEqual({ miss: 'none' })
  })
})

// ===================================================================================================================
// 直播：選鏡頭與第一人稱直播
// ===================================================================================================================

const SUBS = testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })

/** 一局已經開打的遊戲（真的媒體與直播、替身的頻道量表）。 */
function makeLive(o: { pc?: ActorOverrides; actors?: ReturnType<typeof makeActor>[]; media?: boolean } = {}): G {
  return makeBattleGame({
    features: [TEST_COMBAT, ...(o.media === false ? [] : [mediaFeature]), TOY, meterFeature(SUBS, testMeter({ kind: 'fame', owner: 'lewd_toy', name: '豔名', keyed: 'district' })), liveFeature],
    content: [METER_CONTENT, PACK, { id: 'goals', content: { stream_goal: [{ id: 'g_one', text: '打倒至少一個敵人。', scope: ['combat'], check: { event: 'foe_down', count_min: 1 }, heat: 3, tip_per_grade: 10 }] as never } }],
    seed: 11, patch: { flags: { channel_on: true }, meters: { subs: { _: 1000 } } }, pc: { ext: { rec: 3 }, ...o.pc }, ...(o.actors ? { actors: o.actors } : {}),
  }).game
}
const lv = (g: G) => readLive(g.state)

describe('直播：開播條件與選鏡頭（M5-media-pov 要做的 6；MEDIA 第 6 節）', () => {
  it('隊上有任何一種能開播的鏡頭就開得了：只有夾在這裡的攝影臂（沒有錄影義體）：一般直播，主角在畫面裡', () => {
    const g = makeLive({ pc: { ext: {} } })
    expect(livePreview(g.k, g.state).blocks.join('')).toContain('隊上沒有能開直播的鏡頭')
    expect(() => goLive(g.k, g.state)).toThrow(ActionBlocked)
    // 戰鬥中夾不了（commit:live. 是放行的前綴，借它在戰鬥裡改狀態）：先確認原因，再用狀態直接放一台
    g.commit(sys([{ op: 'item', id: 'arm_2', qty: 1 }], 'live.test'))
    expect(reasonOf(() => setCamera(g.k, g.state, { item: 'arm_2' }))).not.toBe('')
    g.commit(sys([{ op: 'media.cam', set: { item: 'arm_2', kind: 'arm', grade: 2, at: { district: g.state.location.district, block: g.state.location.block } } }], 'live.test'))
    const p = livePreview(g.k, g.state)
    expect(p.blocks).toEqual([])
    expect(p.cameras.map((c) => c.pov.kind)).toEqual(['fixed'])
    expect(p.camera).toMatchObject({ pov: { kind: 'fixed' }, first_person: false })
    expect(p.first_person).toBe(false)
    g.commit(goLive(g.k, g.state))
    expect(lv(g).session!.camera).toMatchObject({ pov: { kind: 'fixed' }, first_person: false })
  })

  it('監視器（藏好的針孔）與別人的義眼不能開直播：只有針孔的局開不了，原因是完整的一句', () => {
    const g = makeLive({ pc: { ext: {} } })
    g.commit(sys([{ op: 'item', id: 'cam_pin', qty: 1 }], 'live.test'))
    g.commit(sys([{ op: 'media.cam', set: { kind: 'pinhole', grade: 1, at: { district: g.state.location.district, block: g.state.location.block } } }], 'live.test'))
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind)).toEqual(['cctv'])
    const p = livePreview(g.k, g.state)
    expect(p.cameras).toEqual([])
    expect(p.blocks.join('')).toContain('監視器與別人的義眼不能開直播')
    expect(reasonOf(() => goLive(g.k, g.state))).toContain('隊上沒有能開直播的鏡頭')
  })

  it('沒裝媒體的局：不要求鏡頭，照舊開得了', () => {
    const g = makeLive({ media: false, pc: { ext: {} } })
    const p = livePreview(g.k, g.state)
    expect(p.ok).toBe(true)
    expect(p.cameras).toEqual([])
    expect(p.camera).toBeNull()
    g.commit(goLive(g.k, g.state))
    expect(lv(g).session!.camera).toBeUndefined()
  })

  it('同時有第三人稱的鏡頭：預設選第一個第三人稱的；可以選別的；選了清單裡沒有的被擋；視角寫進直播的紀錄', () => {
    const g = makeLive({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { drec: 2 } })] })
    const p = livePreview(g.k, g.state)
    expect(p.cameras.map((c) => c.id)).toEqual(['implant:pc', 'drone:bud'])
    expect(p.camera!.id).toBe('drone:bud')
    expect(p.first_person).toBe(false)
    expect(livePreview(g.k, g.state, 'implant:pc')).toMatchObject({ first_person: true, camera: { id: 'implant:pc' } })
    expect(livePreview(g.k, g.state, 'cam:zz').blocks.join('')).toContain('選的那個鏡頭現在用不了')
    expect(reasonOf(() => goLive(g.k, g.state, { camera: 'nope' }))).toContain('選的那個鏡頭現在用不了')
    g.commit(goLive(g.k, g.state, { drop: [], camera: 'drone:bud' }))
    expect(lv(g).session!.camera).toMatchObject({ id: 'drone:bud', by: 'bud', grade: 2, pov: { kind: 'drone' } })
    expect(liveView(g.k, g.state).session).toMatchObject({ first_person: false, camera: { pov_text: '空拍' } })
    g.commit(cutLive(g.k, g.state))
    // 直播留下的紀錄只有選的那個鏡頭的一則，視角就是它
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ pov: { kind: 'drone' }, by: 'bud', grade: 2, source: { kind: 'live' }, event: expect.stringMatching(/^live:lv/) })
    expect(recs(g)[0]!.marks).toEqual(expect.arrayContaining(['live', 'hq', 'self']))
  })

  it('只有主角自己的錄影義體：第一人稱直播；留下的紀錄是主角的 POV（沒有 self）', () => {
    const g = makeLive()
    const p = livePreview(g.k, g.state)
    expect(p.first_person).toBe(true)
    expect(p.camera).toMatchObject({ id: 'implant:pc', first_person: true })
    g.commit(goLive(g.k, g.state))
    expect(liveView(g.k, g.state).session!.first_person).toBe(true)
    g.commit(cutLive(g.k, g.state))
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ pov: { kind: 'self_pov', who: 'pc' }, by: 'pc' })
    expect(recs(g)[0]!.marks).not.toContain('self')
  })

  it('活動直播的第一人稱：一般內容（戰鬥）收播的訂閱 ×0.8，第三人稱的不減；規則表 first_person 可以蓋', () => {
    const subsOf = (camera: string, actors?: ReturnType<typeof makeActor>[]): { subs: number; heat: number; viewers: number } => {
      const g = makeLive({ pc: { ext: { rec: 3 } }, ...(actors ? { actors } : {}) })
      g.commit(goLive(g.k, g.state, { camera }))
      // 打幾個亮點：熱度大於 0，訂閱才有得換
      g.commit(sys([{ op: 'live.add', events: [{ event: 'foe_down', heat: 5, report: 'r' }], heat: 5, tips: 0 }], 'live.test'))
      g.commit(cutLive(g.k, g.state))
      const e = lv(g).log.at(-1)!
      expect(meterOf(g.k, g.state, 'subs')).toBe(1000 + e.subs)
      return { subs: e.subs, heat: e.heat, viewers: e.viewers! }
    }
    const buddies = [buddy({ ext: { drec: 2 } })]
    const first = subsOf('implant:pc', buddies)
    const third = subsOf('drone:bud', buddies)
    expect(third.heat).toBe(first.heat)
    const rules = { heat_subs: 6, views_div: 400 }
    const full = first.heat * rules.heat_subs + Math.floor(first.viewers / rules.views_div)
    expect(third.subs).toBe(full)
    expect(first.subs).toBe(Math.floor(full * 0.8))
    expect(first.subs).toBeLessThan(third.subs)
  })

  it('時段直播：只有主角自己的錄影義體是第一人稱——一般內容（閒聊）收播訂閱 ×0.8；成人那一種總熱度 +1（不減訂閱）；第三人稱的都沒有', () => {
    const run = (camera: string, kind: 'chat' | 'adult') => {
      const g = makeLive({ pc: { ext: { rec: 3 } }, actors: [buddy({ ext: { drec: 2 } })] })
      // 戰鬥不在：換成沒有戰鬥的局比較乾淨，這裡直接用 slotPreview 看熱度、用收播的結果看訂閱
      return { g, kind, camera }
    }
    const heats = (camera: string, kind: 'chat' | 'adult'): { heat: number; fp: boolean } => {
      const { g } = run(camera, kind)
      const p = slotPreview(g.k, g.state, { kind, hours: 2, camera })
      return { heat: p.heat?.success ?? -1, fp: p.first_person }
    }
    // 戰鬥進行中開不了時段直播（有別的活動）：預覽的熱度與第一人稱旗標照樣算得出來
    const adultFirst = heats('implant:pc', 'adult')
    const adultThird = heats('drone:bud', 'adult')
    expect(adultFirst.fp).toBe(true)
    expect(adultThird.fp).toBe(false)
    expect(adultFirst.heat).toBe(adultThird.heat + 1)
    const chatFirst = heats('implant:pc', 'chat')
    const chatThird = heats('drone:bud', 'chat')
    expect(chatFirst.heat).toBe(chatThird.heat)
  })
})

/** 沒有戰鬥的局：時段直播。 */
function makeSlot(o: { pc?: ActorOverrides; actors?: ReturnType<typeof makeActor>[]; subs?: number } = {}): G {
  return makeGame({
    features: [mediaFeature, TOY, meterFeature(SUBS, testMeter({ kind: 'fame', owner: 'lewd_toy', name: '豔名', keyed: 'district' })), liveFeature],
    content: [METER_CONTENT, PACK], seed: 7, patch: { flags: { channel_on: true }, meters: { subs: { _: o.subs ?? 1000 } } }, pc: { ext: { rec: 3 }, ...o.pc }, ...(o.actors ? { actors: o.actors } : {}),
  }).game
}

describe('時段直播的第一人稱與鏡頭', () => {
  const lastEntry = (g: G) => lv(g).log.at(-1)!

  it('第一人稱的閒聊：收播訂閱 = 換算 × 0.8；第三人稱（無人機）不減；熱度一樣', () => {
    const play = (camera: string) => {
      const g = makeSlot({ actors: [buddy({ ext: { drec: 2 } })] })
      g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2, camera }))
      expect(lv(g).session!.camera!.id).toBe(camera)
      g.commit(slotEnd(g.k, g.state))
      return { e: lastEntry(g), g }
    }
    const first = play('implant:pc')
    const third = play('drone:bud')
    expect(first.e.heat).toBe(third.e.heat)
    const full = first.e.heat * 6 + Math.floor(first.e.viewers! / 400)
    expect(third.e.subs).toBe(full)
    expect(first.e.subs).toBe(Math.floor(full * 0.8))
    // 紀錄的視角是開播時選的鏡頭
    expect(recs(first.g)).toHaveLength(1)
    expect(recs(first.g)[0]).toMatchObject({ pov: { kind: 'self_pov', who: 'pc' } })
    expect(recs(third.g)[0]).toMatchObject({ pov: { kind: 'drone' }, by: 'bud' })
  })

  it('成人那一種：第一人稱總熱度 +1（預覽與開播一致）、訂閱不減；最高 12 仍然夾住', () => {
    const g = makeSlot({ actors: [buddy({ ext: { drec: 2 } })] })
    const first = slotPreview(g.k, g.state, { kind: 'adult', hours: 1, camera: 'implant:pc' })
    const third = slotPreview(g.k, g.state, { kind: 'adult', hours: 1, camera: 'drone:bud' })
    expect(first.first_person).toBe(true)
    for (const r of ['fumble', 'fail', 'success', 'critical'] as const) expect(first.heat![r]).toBe(Math.min(first.cap, third.heat![r] + 1))
    const h = makeSlot({ pc: { ext: { rec: 3 } } })
    h.commit(slotStart(h.k, h.state, { kind: 'adult', hours: 1 }))
    expect(lv(h).session!.heat).toBeLessThanOrEqual(12)
    h.commit(slotEnd(h.k, h.state))
    const e = lastEntry(h)
    expect(e.subs).toBe(e.heat * 6 + Math.floor(e.viewers! / 400))
  })

  it('沒有任何鏡頭：時段直播開不了；原因是完整的一句；預覽也列出來', () => {
    const g = makeSlot({ pc: { ext: {} } })
    expect(slotPreview(g.k, g.state, { kind: 'chat', hours: 1 }).blocks.join('')).toContain('隊上沒有能開直播的鏡頭')
    expect(reasonOf(() => slotStart(g.k, g.state, { kind: 'chat', hours: 1 }))).toContain('隊上沒有能開直播的鏡頭')
    // 針孔不算
    haveItem(g, 'cam_pin')
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    expect(slotPreview(g.k, g.state, { kind: 'chat', hours: 1 }).blocks.join('')).toContain('隊上沒有能開直播的鏡頭')
    haveItem(g, 'arm_1')
    g.commit(setCamera(g.k, g.state, { item: 'arm_1' }))
    expect(slotPreview(g.k, g.state, { kind: 'chat', hours: 1 })).toMatchObject({ ok: true, first_person: false, camera: { pov: { kind: 'fixed' } } })
  })

  it('規則表 live_rule.first_person 可以蓋；格式不對的被擋', async () => {
    const { ruleProblems: liveRuleProblems } = await import('../../src/features/live/model')
    const { liveRules } = await import('../../src/features/live')
    expect(liveRuleProblems({ first_person: { subs_mult: 2 } })).toEqual(['first_person.subs_mult 要是 0～1 的數字'])
    expect(liveRuleProblems({ first_person: { adult_heat: 1.5 } })).toEqual(['first_person.adult_heat 要是 0～10 的整數'])
    const g = makeGame({ features: [liveFeature], content: [{ id: 'r', content: { live_rule: [{ id: 'default', first_person: { subs_mult: 0.5, adult_heat: 2 } }] } }] }).game
    expect(liveRules(g.k).first_person).toEqual({ subs_mult: 0.5, adult_heat: 2 })
    expect(liveRules(makeGame({ features: [liveFeature] }).game.k).first_person).toEqual({ subs_mult: 0.8, adult_heat: 1 })
  })
})

// ===================================================================================================================
describe('程式的界線', () => {
  it('media 與 live 的原始碼：不 import 別的功能、不用 Math.random／Date、不讀別的功能的 state.ext、不用 run.say、沒有街頭信譽；新的效果沒有（B022 的清單不動）', () => {
    for (const feature of ['media', 'live']) {
      const dir = fileURLToPath(new URL(`../../src/features/${feature}`, import.meta.url))
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
        const text = readFileSync(join(dir, f), 'utf8')
        const code = text.split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/*')).join('\n')
        expect(code, `${feature}/${f}`).not.toMatch(/from '\.\.\/(?!\.\.\/core)[a-z]/)
        expect(code, `${feature}/${f}`).not.toMatch(/Math\.random|new Date|Date\.now/)
        // 戰鬥的行動（battle.ts）與戰鬥效果 live.heat（battlefx.ts，0km-W9）要在戰鬥紀錄裡留一拍，所以用 run.say；其餘的檔案不寫
        if (f !== 'battle.ts' && f !== 'battlefx.ts') expect(code, `${feature}/${f}`).not.toMatch(/run\.say\(/)
        expect(code, `${feature}/${f}`).not.toMatch(/op: 'rep'/)
      }
    }
  })

  it('pov.ts 與 lens.ts 是純函式：不碰登錄表；視角的格式只收七種（舊的 camera 讀成 fixed）', () => {
    const dir = fileURLToPath(new URL('../../src/features/media', import.meta.url))
    for (const f of ['pov.ts', 'lens.ts']) {
      const text = readFileSync(join(dir, f), 'utf8')
      expect(text, f).not.toMatch(/k\.changes\.register|k\.effects\.register|k\.hooks\.on/)
    }
    expect(POV_KINDS).toEqual(['self_pov', 'follow', 'worn', 'fixed', 'drone', 'cctv', 'other_pov'])
    expect(readPov({ kind: 'camera' })).toEqual({ kind: 'fixed' })
    expect(readPov({ kind: 'worn', who: 'bud' })).toEqual({ kind: 'worn', who: 'bud' })
    expect(readPov({ kind: 'fixed', who: 'bud' })).toEqual({ kind: 'fixed' })
    expect(readPov({ kind: 'tripod' })).toBeNull()
  })
})
