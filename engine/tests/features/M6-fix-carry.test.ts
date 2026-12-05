// 驗收測試：dev/work/M6-fix-carry.md（cpp-feature）。M5 收尾之後留下的引擎欠帳一次收掉（不加新玩法）：
//   ① 夾著的攝影臂與藏著的針孔留在現場（W91）：夾上那一件離開背包、記進 media 的 placed；回到同一個地點才錄、才收得回；cam_found_chance 觸發點；cam_lost 效果；舊存檔搬進 placed
//   ② 化身的詞條只在設施種類帶 avatar: true 的地方換，自由描述照舊隨時可以改（W90）
//   ③ opinion 匯出 seatsBlock（編輯台座位的原因句）④ fixer 的 PayoutRecord 帶 opinion_reward ⑤ channel_rule.overdraw（超領公帳的好感與敵對值）
//   ⑥ 補 M5 沒驗到的：寄放處的三條成功路徑、店長那一處的互斥（只寫測試，測出的問題寫進回報）
// 規格：MEDIA 2.2、4.2 節；CYBERSPACE 4.1、3.2 節；OPINION 第 7 節；COMMISSIONS 第 8 節；DOWNTIME 7.2、7.11、7.13 節；dev/adr/0021 W90、W91。
// 內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, Change, ContentPack, Feature, Game, GameState, GridCtx, Kernel, MarkerDef, Report, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, attachActivityEnd, countItem, effectCtx, endActivity, isRecord, meterOf, toMinutes } from '../../src'
import {
  MEDIA_FOUND_POINT, MEDIA_REMOVE_USE, MEDIA_RETRIEVE_USE, lensesOf, mediaFeature, readMedia, retrieveCamera, setCamera,
} from '../../src/features/media'
import { characterFeature } from '../../src/features/character'
import { AVATAR_FACILITY_FIELD, avatarBlock, avatarDraft, avatarOf, deckFeature } from '../../src/features/deck'
import { opinionFeature, seatsBlock, seatsOf } from '../../src/features/opinion'
import { fixerFeature, jobOf, accept, go, readFixer } from '../../src/features/fixer'
import type { Offer } from '../../src/features/fixer'
import { opinionReward } from '../../src/features/commission/close'
import { channelRules, readChannel, withdraw, withdrawPreview } from '../../src/features/channel'
import { assign, personBlocks } from '../../src/features/away'
import { dismissStaff, hireBlock, openChannel, seatStaff } from '../../src/features/channel'
import {
  depotView, enterDraft, exitDraft, leaveDraft, pickUpDraft, placeDraft, readHome, rentDraft, setMainDraft, setManager, setManagerBlock, setRoomUseDraft,
} from '../../src/features/home'
import type { HomeState } from '../../src/features/home'
import { writeHome } from '../../src/features/home/model'
import {
  BATTLE_SETUPS, HAND, HOME_BLOCK, HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, MEDIA_SETUPS, SAVE_NOW, TEST_COMBAT, enemyUnit, giveItem, joinRoster, makeActor, makeGame, meterFeature, testMeter,
} from '../../src/testkit'

type Rec = Record<string, any>

const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}

// ===================================================================================================================
// ① 夾著的攝影臂與藏著的針孔留在現場（W91）
// ===================================================================================================================

const TOY: Feature = {
  id: 'carry_toy',
  install(k: Kernel) {
    k.stats.addStatProvider('arm_rec', 'carry_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.arm
      return typeof v === 'number' ? [{ label: '測試攝影臂', value: v, source: 'gear' }] : []
    })
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'carry_toy', validate: () => [] })
    k.conditions.register({ kind: 'channel_open', owner: 'carry_toy', validate: () => [], test: (_c, ctx) => ctx.state.flags.channel_on === true, describe: () => '要開著頻道' })
  },
}
const item = (id: string, name: string, camera: string, grade: number): Rec => ({ id, name, desc: `${name}。`, category: 'tool', grade, size: 1, legal: 'free', camera })
const CAM_PACK: ContentPack = {
  id: 'carry_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }, { id: 'd_b', name: '乙區' }],
    facility_type: [{ id: 'fac_plain', name: '一般的店' }],
    block: [{ id: 'blk_a', name: '甲街' }],
    item: [item('arm_2', '攝影臂 II', 'arm', 2), item('arm_3', '攝影臂 III', 'arm', 3), item('cam_pin', '針孔攝影機', 'pinhole', 1)] as never,
  },
}
const AT_A = { district: 'd_a', block: 'blk_a', facility: 'F1' }
const makeCam = (patch: Partial<GameState> = {}, pcExt: Rec = {}): Game =>
  makeGame({ features: [mediaFeature, TOY, TEST_COMBAT], content: [CAM_PACK], pc: { ext: pcExt }, patch: { flags: { channel_on: true }, location: AT_A, ...patch } }).game
const media = (g: Game) => readMedia(g.state)
const own = (g: Game, id: string): number => countItem(g.state.inventory, id)
const stand = (g: Game, location: GameState['location']): void => void g.commit(sys([{ op: 'location', to: location }], 'test.walk'))
const marker = (id: string): MarkerDef => ({ id, mark: 'F', at: [0, 0] }) as unknown as MarkerDef
const usesHere = (g: Game, id = 'F1') =>
  g.k.grid.listUses({ k: g.k, state: g.state, map: { kind: 'block' } } as unknown as GridCtx, marker(id)).filter((u) => u.id.startsWith('media.'))
const effectsOf = (g: Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))

describe('W91：夾上攝影臂，那一件離開背包、記進 placed；回到原地才錄、才收得回', () => {
  it('夾上：背包少一件（item −1）、placed 多一筆 { id, kind: arm, item, grade, at 三欄, since }；報告的變更有 item 與 media.cam', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 1)
    const t = toMinutes(g.state.time)
    const [r] = g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    expect(r!.changes).toEqual(expect.arrayContaining([{ op: 'item', id: 'arm_2', qty: -1 }]))
    expect(r!.changes.map((c) => c.op)).toContain('media.cam')
    expect(own(g, 'arm_2')).toBe(0)
    expect(media(g).placed).toEqual([{ id: 'cm1', kind: 'arm', item: 'arm_2', grade: 2, at: AT_A, since: t }])
  })

  it('藏針孔同樣記一筆（沒有 item 欄位），針孔那件物品用掉；花 10 分鐘', () => {
    const g = makeCam()
    giveItem(g, 'cam_pin', 1)
    const t = toMinutes(g.state.time)
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    expect(own(g, 'cam_pin')).toBe(0)
    expect(media(g).placed).toHaveLength(1)
    expect(media(g).placed[0]).toMatchObject({ kind: 'pinhole', grade: 1, at: AT_A })
    expect(media(g).placed[0]).not.toHaveProperty('item')
    expect(toMinutes(g.state.time) - t).toBe(10)
  })

  it('換一個地點不在現場，錄不到；回到原地又錄（三欄都一樣才算同一個地點）', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 1)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    expect(lensesOf(g.k, g.state).map((l) => l.pov.kind)).toEqual(['fixed'])
    stand(g, { district: 'd_b' })
    expect(lensesOf(g.k, g.state)).toEqual([])
    stand(g, { district: 'd_a', block: 'blk_a' })
    expect(lensesOf(g.k, g.state)).toEqual([])
    stand(g, AT_A)
    expect(lensesOf(g.k, g.state)).toHaveLength(1)
  })

  it('回到原地：usesOf 列「收回攝影臂」「拆掉針孔」；不在那個地點、站在別的設施上都沒有這兩項', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 1)
    giveItem(g, 'cam_pin', 1)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    const here = usesHere(g)
    expect(here.map((u) => u.name)).toEqual(['收回攝影臂', '拆掉針孔'])
    expect(here[0]!.id.startsWith(MEDIA_RETRIEVE_USE)).toBe(true)
    expect(here[1]!.id.startsWith(MEDIA_REMOVE_USE)).toBe(true)
    expect(here.every((u) => u.block === null)).toBe(true)
    expect(usesHere(g, 'F2')).toEqual([])
    stand(g, { district: 'd_b' })
    expect(usesHere(g)).toEqual([])
    // 不在那個地點收不了，原因是完整的一句
    expect(reasonOf(() => retrieveCamera(g.k, g.state, 'cm1'))).toBe('夾著的攝影臂在別的地方，要回到那裡才收得回來。')
    expect(reasonOf(() => retrieveCamera(g.k, g.state, 'cm2'))).toBe('針孔藏在別的地方，要回到那裡才拆得掉。')
  })

  it('收回：攝影臂回到背包（item +1）、placed 少一筆；拆掉針孔：拿掉那一筆，物品不回來', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 1)
    giveItem(g, 'cam_pin', 1)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    g.commit(retrieveCamera(g.k, g.state, 'cm1'))
    expect(own(g, 'arm_2')).toBe(1)
    expect(media(g).placed.map((p) => p.id)).toEqual(['cm2'])
    g.commit(retrieveCamera(g.k, g.state, 'cm2'))
    expect(own(g, 'cam_pin')).toBe(0)
    expect(media(g).placed).toEqual([])
    expect(lensesOf(g.k, g.state)).toEqual([])
    expect(usesHere(g)).toEqual([])
  })

  it('戰鬥中：列在格子上的收回是灰的（活動擋）；戰鬥裡的「收走夾著的」照舊只收這裡的，結束時物品回到背包', async () => {
    const g = makeCam({ location: { district: 'd_a' } })
    giveItem(g, 'arm_2', 2)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    stand(g, { district: 'd_b' })
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    stand(g, { district: 'd_a' })
    expect(own(g, 'arm_2')).toBe(0)
    const setup: BattleSetup = {
      ...BATTLE_SETUPS.encounter(), allies: [{ from: 'actor' as const, id: 'pc' }],
      foes: [{ from: 'unit', unit: enemyUnit('minion', 1, { ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec }] as never,
    }
    g.startBattle(setup)
    expect(usesHere(g, '').every((u) => u.block !== null)).toBe(true)
    const pc = Object.values(g.battle!.units).find((u) => u.actor === 'pc')!
    for (let i = 0; i < 40 && g.battle!.order.length > 0; i++) {
      const cur = g.battle!.order[g.battle!.turn]
      if (cur === pc.id) break
      expect((g.battle!.units[cur as string]?.control === 'player' ? g.battleAct({ action: 'end_turn' }) : g.battleNext({ anyone: true })).status).toBe('applied')
    }
    const arm = (g.battleOptions()!.actions.find((a) => a.id === 'media_arm') as Rec).picks.find((p: Rec) => p.key === 'arm').options as Rec[]
    const there = arm.find((o) => o.value === 'unclamp:cm2')!
    expect(there.blocks.join('')).toContain('戰鬥中不能換地方')
    expect(arm.find((o) => o.value === 'unclamp:cm1')!.blocks).toEqual([])
    expect(g.battleAct({ action: 'media_arm', pick: { arm: 'unclamp:cm1' } }).status).toBe('applied')
    const b = structuredClone(g.state.battle!)
    b.result = { outcome: 'win', text: '結束。' }
    g.commit({ kind: 'combat', action: 'battle.step', location: {}, party: [], timeline: [], changes: [{ op: 'battle', state: b, step: true }], outcome: { result: 'win', summary: '結束。' } }, { attach: true, turn: false })
    await g.finishBattle()
    expect(media(g).placed.map((p) => p.id)).toEqual(['cm2'])
    expect(own(g, 'arm_2')).toBe(1)
  })
})

describe('W91：被發現是事件的事——觸發點 cam_found_chance、效果 cam_lost', () => {
  it('走進有 placed 的地點（報告的 location 換到那裡）：那一份報告帶 cam_found_chance，where 帶 district、block、facility 與 placed 的 id；不自己擲、不動 placed', () => {
    const g = makeCam({ location: { district: 'd_b' } })
    giveItem(g, 'arm_2', 1)
    giveItem(g, 'cam_pin', 1)
    stand(g, AT_A)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    g.commit(setCamera(g.k, g.state, { item: 'cam_pin' }))
    // 放的那一刻人本來就在這裡：報告沒有換地點，不帶觸發點
    expect(g.state.reports.some((r) => (r.triggers ?? []).some((t) => t.point === MEDIA_FOUND_POINT))).toBe(false)
    stand(g, { district: 'd_b' })
    const [back] = g.commit(sys([{ op: 'location', to: AT_A }], 'test.walk'))
    const found = (back!.triggers ?? []).filter((t) => t.point === 'cam_found_chance')
    expect(found).toEqual([
      { point: 'cam_found_chance', where: { district: 'd_a', block: 'blk_a', facility: 'F1', placed: 'cm1' } },
      { point: 'cam_found_chance', where: { district: 'd_a', block: 'blk_a', facility: 'F1', placed: 'cm2' } },
    ])
    expect(media(g).placed).toHaveLength(2)
    // 換到沒放東西的地點、或位置沒變：沒有
    const [away] = g.commit(sys([{ op: 'location', to: { district: 'd_b' } }], 'test.walk'))
    expect(away!.triggers ?? []).toEqual([])
    const [same] = g.commit(sys([{ op: 'location', to: { district: 'd_b' } }], 'test.walk'))
    expect(same!.triggers ?? []).toEqual([])
  })

  it('cam_lost { id }：拿掉那一筆，攝影臂不回背包，之後收不回；已經不在的 id 不丟錯、什麼都不做；AI 不能用（ai: false）', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 1)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    expect(g.k.effects.aiKinds()).not.toContain('cam_lost')
    expect(g.k.effects.kinds()).toContain('cam_lost')
    expect(effectsOf(g, [{ kind: 'cam_lost', id: 'cm1' }], 'ai').errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(effectsOf(g, [{ kind: 'cam_lost' }]).errors.join()).toContain('id 要是')
    const r = effectsOf(g, [{ kind: 'cam_lost', id: 'cm1' }])
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['夾在這裡的攝影臂被人拿走了。'])
    g.commit(sys(r.changes, 'test.fx'))
    expect(media(g).placed).toEqual([])
    expect(own(g, 'arm_2')).toBe(0)
    expect(reasonOf(() => retrieveCamera(g.k, g.state, 'cm1'))).toBe('沒有這一台夾著或藏好的鏡頭。')
    expect(usesHere(g)).toEqual([])
    const again = effectsOf(g, [{ kind: 'cam_lost', id: 'cm1' }])
    expect(again.errors).toEqual([])
    expect(again.changes).toEqual([])
  })
})

describe('W91：舊存檔夾著的資料在 cams 裡，讀檔時搬進 placed（物品若還在背包照舊扣一件）', () => {
  it('夾著的攝影臂與針孔搬過去；還在背包裡的物品各扣一件（針孔也用掉）；背包裡沒有的照樣搬、不扣；舊的 cams 欄位不留', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 2)
    giveItem(g, 'arm_3', 1)
    giveItem(g, 'cam_pin', 1)
    const raw = JSON.parse(JSON.stringify(media(g))) as Rec
    delete raw.placed
    raw.seq = 4
    raw.cams = [
      { uid: 'cm1', item: 'arm_2', kind: 'clamp', place: { district: 'd_a', block: 'blk_a', facility: 'F1' } },
      { uid: 'cm2', item: 'cam_pin', kind: 'pinhole', place: { district: 'd_a' } },
      { uid: 'cm3', item: 'arm_3', kind: 'tripod', place: { district: 'd_b' } },
      { uid: 'cm4', item: 'arm_3', kind: 'clamp', place: { district: 'd_b' } }, // arm_3 只有一件：第二台沒有物品可扣
      { uid: 'cm5', item: 'x', kind: 'hand' }, // 沒有對應的東西：丟掉
    ]
    g.state.ext.media = raw
    expect(g.load(g.save('manual', SAVE_NOW, 'old'))).toBeNull()
    expect(g.state.ext.media).not.toHaveProperty('cams')
    expect(media(g).placed.map((p) => [p.id, p.kind, p.item ?? null, p.grade])).toEqual([['cm1', 'arm', 'arm_2', 2], ['cm2', 'pinhole', null, 1], ['cm3', 'arm', 'arm_3', 3], ['cm4', 'arm', 'arm_3', 3]])
    expect(media(g).placed[0]!.at).toEqual({ district: 'd_a', block: 'blk_a', facility: 'F1' })
    expect(own(g, 'arm_2')).toBe(1)
    expect(own(g, 'cam_pin')).toBe(0)
    expect(own(g, 'arm_3')).toBe(0)
    // 搬完在原地照樣錄、收得回
    expect(lensesOf(g.k, g.state).map((l) => l.id)).toEqual(['clamp:cm1'])
    g.commit(retrieveCamera(g.k, g.state, 'cm1'))
    expect(own(g, 'arm_2')).toBe(2)
  })

  it('已經是新格式（有 placed）的存檔讀檔不動背包', () => {
    const g = makeCam()
    giveItem(g, 'arm_2', 1)
    g.commit(setCamera(g.k, g.state, { item: 'arm_2' }))
    expect(g.load(g.save('manual', SAVE_NOW, 'new'))).toBeNull()
    expect(media(g).placed).toHaveLength(1)
    expect(own(g, 'arm_2')).toBe(0)
  })
})

// ===================================================================================================================
// ② 化身的詞條只在設施種類帶 avatar: true 的地方換（W90）
// ===================================================================================================================

const SKIN_ONLY = '化身的樣子要到 SKIN 店改。'
const AVATAR_HELPER: Feature = {
  id: 'avatar_helper',
  install(k: Kernel) {
    k.conditions.register<{ kind: string; types?: string[] }>({
      kind: 'at_facility', owner: 'avatar_helper', validate: () => [],
      test: (c, { state }) => typeof state.flags['t.fac'] === 'string' && (c.types ?? []).includes(state.flags['t.fac']),
    })
    k.content.defineKind({ kind: 'facility_type', owner: 'avatar_helper', validate: () => [] })
  },
}
const FAC_PACK = (types: Rec[]): ContentPack => ({ id: 'avatar_fac', content: { facility_type: types } }) as unknown as ContentPack
const makeAvatar = (types: Rec[] = [{ id: 'ft_skin', name: 'SKIN 店', avatar: true }, { id: 'ft_pod', name: '潛艙店', dive: {} }, { id: 'ft_shop', name: '雜貨店', avatar: false }]): Game =>
  makeGame({ features: [characterFeature, deckFeature, AVATAR_HELPER], content: [FAC_PACK(types)] }).game
const at = (g: Game, fac: string | null): void => void g.commit(sys([{ op: 'flag', key: 't.fac', value: fac } as Change]))

describe('W90：化身的詞條只在 avatar: true 的設施換，自由描述隨時可以改', () => {
  it('不在 avatar 設施（街上、潛艙店、avatar: false 的店）改詞條被擋，原因「化身的樣子要到 SKIN 店改。」；性別、詞條、部位、載入都算', () => {
    const g = makeAvatar()
    for (const fac of [null, 'ft_pod', 'ft_shop']) {
      at(g, fac)
      for (const o of [{ gender: 'male' }, { body: { 髮: '黑' } }, { parts: ['tail'] }, { parts: ['addon'] }, { parts: ['tentacle'] }, { load: '日常' }]) {
        expect(avatarBlock(g.k, g.state, 'pc', o), `${fac}/${JSON.stringify(o)}`).toBe(SKIN_ONLY)
        expect(reasonOf(() => avatarDraft(g.k, g.state, 'pc', o))).toBe(SKIN_ONLY)
      }
    }
    expect(avatarOf(g.state, 'pc')).toEqual({ parts: [], saved: [] })
  })

  it('自由描述（text）與只存檔（save）隨時可以：不在 SKIN 店也改得了，不動詞條', () => {
    const g = makeAvatar()
    at(g, null)
    expect(avatarBlock(g.k, g.state, 'pc', { text: '半透明的狐狸，尾巴是資料流' })).toBeNull()
    g.commit(avatarDraft(g.k, g.state, 'pc', { text: '半透明的狐狸，尾巴是資料流' }))
    expect(avatarOf(g.state, 'pc')).toMatchObject({ text: '半透明的狐狸，尾巴是資料流', parts: [] })
    g.commit(avatarDraft(g.k, g.state, 'pc', { save: '日常' }))
    expect(avatarOf(g.state, 'pc').saved).toHaveLength(1)
    g.commit(avatarDraft(g.k, g.state, 'pc', { text: null }))
    expect(avatarOf(g.state, 'pc').text).toBeUndefined()
    // 同一次要連詞條一起改，就要在 SKIN 店
    expect(avatarBlock(g.k, g.state, 'pc', { text: 'x', parts: ['tail'] })).toBe(SKIN_ONLY)
  })

  it('站在 SKIN 店（avatar: true）改得了：詞條、部位、載入存著的一套；不花錢不花時間', () => {
    const g = makeAvatar()
    at(g, 'ft_skin')
    const cash = g.state.money.cash
    const time = JSON.stringify(g.state.time)
    expect(avatarBlock(g.k, g.state, 'pc', { parts: ['tail'] })).toBeNull()
    g.commit(avatarDraft(g.k, g.state, 'pc', { gender: 'female', body: { 髮: '銀' }, parts: ['tail', 'tentacle'], save: '狐狸' }))
    expect(avatarOf(g.state, 'pc')).toMatchObject({ gender: 'female', body: { 髮: '銀' }, parts: ['tail', 'tentacle'] })
    g.commit(avatarDraft(g.k, g.state, 'pc', { parts: [] }))
    g.commit(avatarDraft(g.k, g.state, 'pc', { load: '狐狸' }))
    expect(avatarOf(g.state, 'pc').parts).toEqual(['tail', 'tentacle'])
    expect(g.state.money.cash).toBe(cash)
    expect(JSON.stringify(g.state.time)).toBe(time)
  })

  it('建角時的化身不受影響（角色 ext 上直接有 avatar 就讀得到，不走這個入口）；戰鬥中仍不能改', () => {
    const g = makeGame({ features: [characterFeature, deckFeature, AVATAR_HELPER, TEST_COMBAT], content: [FAC_PACK([{ id: 'ft_skin', avatar: true }])], pc: { ext: { deck: { avatar: { gender: 'futa', parts: ['tail'] } } } } }).game
    expect(avatarOf(g.state, 'pc')).toMatchObject({ gender: 'futa', parts: ['tail'] })
    at(g, 'ft_skin')
    g.startBattle({ ...BATTLE_SETUPS.encounter(), allies: [{ from: 'actor', id: 'pc' }] } as never)
    expect(avatarBlock(g.k, g.state, 'pc', { parts: ['addon'] })).toBe('戰鬥中不能改化身。')
  })

  it('資料檢查：設施種類的 avatar 要是布林；寫 "yes" 或 1 載入被擋；沒寫、true、false 都收', () => {
    expect(AVATAR_FACILITY_FIELD).toBe('avatar')
    for (const bad of ['yes', 1, null, {}]) {
      let err: unknown
      try { makeAvatar([{ id: 'ft_bad', name: '壞店', avatar: bad }]) } catch (e) { err = e }
      expect(err, String(bad)).toBeInstanceOf(ContentError)
      expect((err as ContentError).message).toContain('avatar 要是 true 或 false')
    }
    expect(() => makeAvatar([{ id: 'a', name: 'a' }, { id: 'b', name: 'b', avatar: true }, { id: 'c', name: 'c', avatar: false }])).not.toThrow()
  })
})

// ===================================================================================================================
// ③ opinion 的 seatsBlock
// ===================================================================================================================

describe('opinion：seatsBlock 回編輯台座位不成立的原因，seatsOf 不變', () => {
  const buddy = (id: string) => makeActor({ id, name: `夥伴${id}`, role: 'companion' })
  const make = (): Game => makeGame({ features: [opinionFeature], actors: [buddy('b1'), buddy('b2')] }).game
  const seats = (g: Game, raw: Parameters<typeof seatsOf>[2]) => JSON.stringify(seatsOf(g.k, g.state, raw, []))

  it('坐太多人回「編輯台最多坐 2 個人。」；沒超過（含沒寫座位、一個人、兩個人）回 null', () => {
    const g = make()
    expect(seatsBlock(g.k, g.state, ['pc', 'b1', 'b2'], [])).toBe('編輯台最多坐 2 個人。')
    expect(seatsBlock(g.k, g.state, [{ actor: 'pc' }, { actor: 'b1' }, { actor: 'b2' }], [])).toBe('編輯台最多坐 2 個人。')
    expect(seatsBlock(g.k, g.state, undefined, [])).toBeNull()
    expect(seatsBlock(g.k, g.state, [], [])).toBeNull()
    expect(seatsBlock(g.k, g.state, ['pc'], [])).toBeNull()
    expect(seatsBlock(g.k, g.state, ['pc', 'b1'], [])).toBeNull()
  })

  it('其餘不成立的（不在隊伍裡、重複、找不到人）回 seatsOf 丟的那一句', () => {
    const g = make()
    expect(seatsBlock(g.k, g.state, ['pc', 'pc'], [])).toBe('「pc」不能坐兩個位子。')
    expect(seatsBlock(g.k, g.state, ['nobody'], [])).toBe('找不到要坐編輯台的人「nobody」。')
    expect(seatsBlock(g.k, g.state, [{ actor: 'pc', ep: 99 }], [])).toBe('編輯點要是 0～12 的整數。')
  })

  it('seatsOf 的結果和改之前逐位元組一樣（座位、編輯點、錯誤的那一句都沒變）', () => {
    const g = make()
    expect(seats(g, undefined)).toBe('[{"actor":"pc","ep":2,"ep_max":2}]')
    expect(seats(g, ['pc', 'b1'])).toBe('[{"actor":"pc","ep":2,"ep_max":2},{"actor":"b1","ep":2,"ep_max":2}]')
    expect(seats(g, [{ actor: 'pc', ep: 5 }])).toBe('[{"actor":"pc","ep":5,"ep_max":5}]')
    expect(reasonOf(() => seatsOf(g.k, g.state, ['pc', 'b1', 'b2'], []))).toBe('編輯台最多坐兩個人。')
  })
})

// ===================================================================================================================
// ④ fixer 的 PayoutRecord 帶 opinion_reward
// ===================================================================================================================

const FIXER_PACK: ContentPack = {
  id: 'carry_fixer',
  content: {
    skill: [{ id: 'stealth', name: 'stealth', attr: 'reflex', desc: 'stealth。' }],
    faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    npc: [{ id: 'npc_mama', name: '媽媽桑' }],
    fixer: [{ id: 'fx_a', name: '半夢的媽媽桑', npc: 'npc_mama', district: 'glass_shore', kinds: ['steal_item'], cut: 0.1 }],
  },
}
const OFFER = {
  id: 'o_op', title: 'o_op 的委託', brief: '簡報。', reward: 1000, unknowns: [],
  commission: {
    id: 'cm_op', name: '輿論委託', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore',
    stages: [{ name: '一', faces: { meat: {} } }, { name: '二', faces: { meat: {}, opinion: {} } }, { name: '三', faces: { meat: {} } }],
  },
} as unknown as Offer
const COMMISSION_STUB: Feature = {
  id: 'cm_stub2',
  install(k: Kernel) {
    k.hooks.on('fixer.offers', 'cm_stub2', ({ fixer }) => (fixer.id === 'fx_a' ? [structuredClone(OFFER)] : undefined))
    k.activity.define({
      kind: 'commission', owner: 'cm_stub2', order: 90,
      active: (s) => (isRecord(s.ext.cm_stub2) ? { id: 'cm', label: '副本' } : null),
      allow: ['stub.', 'commit:stub.', 'rewind:entry'], reason: () => '副本進行中。',
      start: (_k, state, setup, origin) => [{
        kind: 'gig', action: 'stub.enter', location: { ...state.location }, party: [], timeline: [],
        changes: [{ op: 'snapshot.take', kind: 'entry', label: '進入副本前' }, { op: 'ext', key: 'cm_stub2', value: { setup, origin } }],
        outcome: { result: 'entered', summary: '進了副本。' },
      }],
    })
    // 頻道的訂閱與公信力（輿論面的收穫給它們）：量表在下面的 FIXER_METERS（同名的效果跟著量表自動有）
  },
}
const FIXER_METERS = meterFeature(
  testMeter({ kind: 'subs', owner: 'cm_stub2', name: '訂閱', min: 0, max: 10_000_000, start: 1000, cap: { down: 100000, up: 100000 } }),
  testMeter({ kind: 'credibility', owner: 'cm_stub2', name: '公信力', min: 0, max: 100, start: 50, cap: { down: 100, up: 100 } }),
)
const makeFixer = (): Game => makeGame({ features: [fixerFeature, COMMISSION_STUB, FIXER_METERS], content: [FIXER_PACK], pc: { attrs: { reflex: 14 }, skills: { stealth: 3 } } as never, patch: { money: { cred: 0, cash: 1000 } } }).game
/** 結束替身副本：result 照真的 commission 做完時的樣子（輿論面的收穫由 commission 的 opinionReward 算、它的變更一起進這份報告）。 */
function endStub(g: Game, outcome: string, result: Rec = {}, changes: Change[] = []): Report[] {
  const st = g.state.ext.cm_stub2 as { origin: { by: string; ref?: string } }
  const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'cm', origin: st.origin, outcome, result })
  return g.commit(attachActivityEnd({
    kind: 'gig', action: 'stub.end', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'cm_stub2', value: null }, ...changes, ...end.changes],
    outcome: { result: outcome, summary: '副本結束。' },
  }, end))
}
const doneWith = (g: Game, o: { rating?: string; opinion?: string }): Report[] => {
  g.commit(accept(g.k, g.state, { id: 'o_op', fixer: 'fx_a' }, { pay: 'cash' }))
  g.commit(go(g.k, g.state, 'o_op'))
  const result: Rec = { rating: o.rating ?? 'B' }
  const changes: Change[] = []
  if (o.opinion) {
    const reward = opinionReward(g.k, g.state, { opinion: [{ stage: 2, outcome: o.opinion, you: 3, foe: 1 }] } as never)
    if (reward) { result.opinion_reward = reward.info; changes.push(...reward.changes) }
  }
  return endStub(g, 'done', result, changes)
}

describe('fixer：PayoutRecord 帶 opinion_reward（輿論委託做完時給的訂閱與公信力）', () => {
  const subs = (g: Game): number => meterOf(g.k, g.state, 'subs', '_')
  const cred = (g: Game): number => meterOf(g.k, g.state, 'credibility', '_')

  it('大勝：記錄帶 { subs, credibility, grade: major }，數字和實際給的一樣（訂閱 +3%、公信力 +2）', () => {
    const g = makeFixer()
    doneWith(g, { opinion: 'major' })
    const rec = jobOf(g.state, 'o_op')!.payout!
    expect(rec).toMatchObject({ outcome: 'done', opinion_reward: { subs: 30, credibility: 2, grade: 'major' } })
    expect(subs(g)).toBe(1000 + rec.opinion_reward!.subs)
    expect(cred(g)).toBe(50 + rec.opinion_reward!.credibility)
    expect(readFixer(g.state).pending).toEqual([])
  })

  it('小勝：grade minor（訂閱 +1%、公信力 +1）', () => {
    const g = makeFixer()
    doneWith(g, { opinion: 'minor' })
    const rec = jobOf(g.state, 'o_op')!.payout!
    expect(rec.opinion_reward).toEqual({ subs: 10, credibility: 1, grade: 'minor' })
    expect(subs(g)).toBe(1010)
    expect(cred(g)).toBe(51)
  })

  it('非輿論委託、平手（commission 什麼都沒給）：記錄沒有 opinion_reward 這個欄位；失敗也沒有', () => {
    const g = makeFixer()
    doneWith(g, {})
    expect(jobOf(g.state, 'o_op')!.payout).not.toHaveProperty('opinion_reward')
    const h = makeFixer()
    doneWith(h, { opinion: 'draw' })
    expect(jobOf(h.state, 'o_op')!.payout).not.toHaveProperty('opinion_reward')
    expect(subs(h)).toBe(1000)
    const f = makeFixer()
    f.commit(accept(f.k, f.state, { id: 'o_op', fixer: 'fx_a' }, { pay: 'cash' }))
    f.commit(go(f.k, f.state, 'o_op'))
    // 失敗的結果就算帶了收穫的形狀也不記（失敗沒有收穫）
    endStub(f, 'failed', { opinion_reward: { outcome: 'major', stage: 2, subs: 30, cred: 2 } })
    expect(jobOf(f.state, 'o_op')!.payout).toMatchObject({ outcome: 'failed' })
    expect(jobOf(f.state, 'o_op')!.payout).not.toHaveProperty('opinion_reward')
  })
})

// ===================================================================================================================
// ⑤ channel_rule.overdraw
// ===================================================================================================================

describe('channel：超領公帳的好感與敵對值做進規則表 channel_rule.overdraw', () => {
  const sponsor = (faction: string): Change => ({ op: 'channel.sponsor', sponsor: { faction, every_weeks: 1, amount: 100, since: 0, weeks_left_to_pay: 0, eps_since_plug: 0 } } as unknown as Change)
  const withRule = (rule?: Rec): Game => {
    const g = MEDIA_SETUPS.recorder({ content: rule ? [{ id: 'overdraw_pack', content: { channel_rule: [{ id: 'default', ...rule }] } } as unknown as ContentPack] : [] }).game
    g.commit(sys([sponsor('f_corp'), { op: 'channel.budget', pool: 'f_corp', cred: 5000 } as unknown as Change]))
    return g
  }
  const meters = (g: Game, input: { pool: string; amount: number }) => withdraw(g.k, g.state, input).changes.filter((c) => c.op === 'meter').map((c) => ({ kind: (c as Rec).kind, key: (c as Rec).key, delta: (c as Rec).delta }))

  it('預設照舊：{ per: 500, favor: −1, hostility: 1 }；每滿 500 好感 −1、敵對值 +1；說明那句不變', () => {
    const g = withRule()
    expect(channelRules(g.k).overdraw).toEqual({ per: 500, favor: -1, hostility: 1 })
    expect(channelRules(g.k).over_step).toBe(500)
    const p = withdrawPreview(g.k, g.state, { pool: 'f_corp', amount: 1700 })
    expect(p).toMatchObject({ over: 1700, steps: 3, favor: -3, hostility: 3 })
    expect(g.k.meters.has('favor') && g.k.meters.has('hostility')).toBe(true)
    expect(meters(g, { pool: 'f_corp', amount: 1700 })).toEqual([{ kind: 'favor', key: 'f_corp', delta: -3 }, { kind: 'hostility', key: 'f_corp', delta: 3 }])
    expect(withdraw(g.k, g.state, { pool: 'f_corp', amount: 1700 }).outcome.summary).toContain('好感 −3、敵對值 +3')
  })

  it('改數字之後後果跟著變：per 改級距、favor 與 hostility 改每級的量；0 的那一項不動；說明那句跟著寫', () => {
    const g = withRule({ overdraw: { per: 200, favor: -2, hostility: 3 } })
    expect(channelRules(g.k).overdraw).toEqual({ per: 200, favor: -2, hostility: 3 })
    expect(channelRules(g.k).over_step).toBe(200)
    expect(withdrawPreview(g.k, g.state, { pool: 'f_corp', amount: 1000 })).toMatchObject({ steps: 5, favor: -10, hostility: 15 })
    expect(meters(g, { pool: 'f_corp', amount: 1000 })).toEqual([{ kind: 'favor', key: 'f_corp', delta: -10 }, { kind: 'hostility', key: 'f_corp', delta: 15 }])
    expect(withdraw(g.k, g.state, { pool: 'f_corp', amount: 1000 }).outcome.summary).toContain('好感 −10、敵對值 +15')
    const h = withRule({ overdraw: { favor: 0, hostility: 4 } })
    expect(channelRules(h.k).overdraw).toEqual({ per: 500, favor: 0, hostility: 4 })
    expect(meters(h, { pool: 'f_corp', amount: 1000 })).toEqual([{ kind: 'hostility', key: 'f_corp', delta: 8 }])
    expect(withdraw(h.k, h.state, { pool: 'f_corp', amount: 1000 }).outcome.summary).toContain('敵對值 +8')
    expect(withdraw(h.k, h.state, { pool: 'f_corp', amount: 1000 }).outcome.summary).not.toContain('好感')
  })

  it('舊的 over_step 照樣有效（等於 overdraw.per）；兩個都寫以 overdraw.per 為準；格式不對的欄位被擋、讀的人忽略', () => {
    const g = withRule({ over_step: 250 })
    expect(channelRules(g.k).overdraw.per).toBe(250)
    expect(withdrawPreview(g.k, g.state, { pool: 'f_corp', amount: 1000 }).steps).toBe(4)
    const h = withRule({ over_step: 250, overdraw: { per: 100 } })
    expect(channelRules(h.k)).toMatchObject({ over_step: 100, overdraw: { per: 100, favor: -1, hostility: 1 } })
    expect(() => withRule({ overdraw: { per: 0 } })).toThrow(ContentError)
    expect(() => withRule({ overdraw: { favor: 1.5 } })).toThrow(ContentError)
    expect(() => withRule({ overdraw: 'x' })).toThrow(ContentError)
    expect(channelRules(withRule({ overdraw: { per: 300 } }).k).overdraw).toEqual({ per: 300, favor: -1, hostility: 1 })
    expect(readChannel(g.state).open).toBe(true)
  })
})

// ===================================================================================================================
// ⑥ M5 沒驗到的：寄放處的三條成功路徑、店長那一處的互斥
// ===================================================================================================================

const FLAT = 'r_carry_flat'
const DEPOT_EXTRA: ContentPack = {
  id: 'carry_depot',
  content: { residence: [{ id: FLAT, name: '小單位', district: 'tw_smoke', block: HOME_BLOCK, facility: 'F2', level: 1, rent: 50 }] } as never,
}
const homeGame = (): Game => {
  const t = HOME_SETUPS.furnished({ noLodger: true, bare: true, content: [DEPOT_EXTRA] })
  t.game.commit(sys([{ op: 'cred', delta: 20000 } as Change, { op: 'cash', delta: 5000 } as Change]))
  return t.game
}
const commitHome = (g: Game, fn: (h: HomeState) => void): void => {
  const h = readHome(g.state)
  fn(h)
  g.commit(sys([writeHome(h)], 'test.home'))
}
const itemKinds = (g: Game, n: number): string[] => g.k.content.list('item').map((i) => i.id).filter((id) => !(Object.values(HOME_ITEMS) as string[]).includes(id)).slice(0, n)
const mainBase = (g: Game) => readHome(g.state).bases[readHome(g.state).main!]!
function twoBoxes(g: Game): { box: string; other: string } {
  g.commit(enterDraft(g.k, g.state))
  giveItem(g, HOME_ITEMS.box, 2)
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 1, y: 1, rot: 0 }))
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 3, y: 1, rot: 0 }))
  g.commit(setRoomUseDraft(g.k, g.state, 'a', 'storeroom'))
  const [box, other] = mainBase(g).furniture
  return { box: box!.uid, other: other!.uid }
}
const lastText = (g: Game): string => g.state.reports[g.state.reports.length - 1]!.outcome.summary

describe('寄放處的三條成功路徑（B049；DOWNTIME 7.13）：用 testkit 直接造狀態', () => {
  it('超載進寄放處：倉庫加成的箱子裝滿 15 種，收走另一個箱子；不擋、容量掉回 12，最後放進去的 3 種進寄放處，報告有那一句', () => {
    const g = homeGame()
    const { box, other } = twoBoxes(g)
    const ids = itemKinds(g, 15)
    commitHome(g, (h) => { h.bases[HOME_RESIDENCE]!.stash[box] = ids.map((id) => ({ id, qty: 2 })) })
    expect(depotView(g.k, g.state).empty).toBe(true)
    g.commit(pickUpDraft(g.k, g.state, other))
    const d = readHome(g.state).depot
    expect(d.stacks.map((s) => s.id)).toEqual(ids.slice(12))
    expect(d.stacks.every((s) => s.qty === 2)).toBe(true)
    expect(mainBase(g).stash[box]).toHaveLength(12)
    expect(lastText(g)).toContain('置物箱放不下的 3 種，先放進寄放處了。')
  })

  it('沒有家時給的家具與箱子內容進寄放處：唯一的家退租，家具（含固定設備）、箱子與暗格裡的東西、保險箱的現金全進寄放處，保留實例', () => {
    const g = homeGame()
    const { box } = twoBoxes(g)
    giveItem(g, HOME_ITEMS.safe, 1)
    g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.safe, x: 5, y: 1, rot: 0 }))
    const ids = itemKinds(g, 8)
    commitHome(g, (h) => {
      const b = h.bases[HOME_RESIDENCE]!
      b.stash[box] = ids.slice(0, 5).map((id) => ({ id, qty: 3 }))
      b.stash.hidden = ids.slice(5, 8).map((id) => ({ id, qty: 1 }))
      b.mods.push('hidden')
      b.safe_cash = 700
    })
    const furn = mainBase(g).furniture.map((f) => f.uid).sort()
    g.commit(exitDraft(g.k, g.state))
    g.commit(leaveDraft(g.k, g.state))
    expect(readHome(g.state).bases).toEqual({})
    const d = readHome(g.state).depot
    expect(d.furniture.map((f) => f.uid).sort()).toEqual(furn)
    expect(d.stacks.map((s) => s.id).sort()).toEqual(ids.slice().sort())
    expect(d.cash).toBe(700)
    expect(depotView(g.k, g.state)).toMatchObject({ can_take: false, empty: false })
    expect(lastText(g)).toContain('家具 3 件、東西 8 種、現金 C$700收進了寄放處。')
  })

  it('搬家時超出的進寄放處：新家沒有暗格也放不下的，舊家暗格裡超出新家暗格容量的種類進寄放處；搬家的其餘直接進新家的待擺放', () => {
    const g = homeGame()
    g.commit(rentDraft(g.k, g.state, FLAT))
    const extra = itemKinds(g, 6)
    commitHome(g, (h) => {
      // 新家有暗格（容量 4 種）、舊家暗格放 6 種、舊家沒有任何箱子（不讓待擺放的箱子接走）
      h.bases[FLAT]!.mods.push('hidden')
      h.bases[HOME_RESIDENCE]!.stash = { hidden: extra.map((id) => ({ id, qty: 1 })) }
      h.bases[HOME_RESIDENCE]!.mods.push('hidden')
      h.bases[HOME_RESIDENCE]!.furniture = h.bases[HOME_RESIDENCE]!.furniture.filter((f) => f.item !== HOME_ITEMS.box)
    })
    g.commit(setMainDraft(g.k, g.state, FLAT))
    expect(mainBase(g).id).toBe(FLAT)
    expect(mainBase(g).stash.hidden).toHaveLength(4)
    expect(readHome(g.state).depot.stacks.map((s) => s.id)).toEqual(extra.slice(4))
    expect(lastText(g)).toContain('暗格裡有 2 種東西這裡放不下，先放進寄放處了')
  })
})

const third = makeActor({ id: 'a_carry_third', name: '第三人', role: 'npc', skills: { stealth: 2 } })
describe('店長那一處的互斥（一個人一週只做一件事：頻道編制、店長、派工）', () => {
  const make = (): Game => {
    const g = HOME_SETUPS.shop({ actors: [third] }).game
    joinRoster(g, HAND.amy)
    joinRoster(g, 'a_carry_third')
    g.commit(openChannel(g.k, g.state, '互斥測試頻道'))
    return g
  }

  it('店長當著：不能被派工、放不進頻道編制，原因「鮑已經在店面的店長忙了。」；自己的店長位換人不被自己擋', () => {
    const g = make()
    expect(personBlocks(g.k, g.state, HAND.bo)).toContain('鮑已經在店面的店長忙了。')
    expect(hireBlock(g.k, g.state, { role: 'producer', who: HAND.bo })).toBe('鮑已經在店面的店長忙了。')
    expect(setManagerBlock(g.k, g.state, { npc: HAND.bo })).toBeNull()
  })

  it('頻道編制或派工佔著的人，指定不了當店長：原因寫是哪一件事；同一週只能一件', () => {
    const g = make()
    g.commit(seatStaff(g.k, g.state, { role: 'source', who: HAND.amy }))
    expect(setManagerBlock(g.k, g.state, { npc: HAND.amy })).toBe('艾咪已經在頻道的線人忙了。')
    g.commit(assign(g.k, g.state, { who: 'a_carry_third', job: 'stakeout' }))
    expect(setManagerBlock(g.k, g.state, { npc: 'a_carry_third' })).toBe('第三人已經在派去盯梢忙了。')
    expect(hireBlock(g.k, g.state, { role: 'pr', who: 'a_carry_third' })).toBe('第三人已經在派去盯梢忙了。')
  })

  it('從頻道編制換下來的當週：店長與派工兩處都灰掉，原因「已經在頻道的交接忙了。」；到下週一才解開', () => {
    const g = make()
    g.commit(seatStaff(g.k, g.state, { role: 'producer', who: HAND.amy }))
    g.commit(dismissStaff(g.k, g.state, 'producer'))
    const why = '艾咪已經在頻道的交接忙了。'
    expect(setManagerBlock(g.k, g.state, { npc: HAND.amy })).toBe(why)
    expect(personBlocks(g.k, g.state, HAND.amy)).toContain(why)
    expect(hireBlock(g.k, g.state, { role: 'pr', who: HAND.amy })).toBeNull()
    expect(reasonOf(() => assign(g.k, g.state, { who: HAND.amy, job: 'stakeout' }))).toContain(why)
    // 換下來之後下一個週一 06:00 到期
    const until = g.state.actors[HAND.amy]!.conditions.find((c) => c.id === 'busy')!.until!
    expect(until).toBeGreaterThan(toMinutes(g.state.time))
  })

  it('店長換下來：busy 直接拿掉（設計書只有頻道編制有「到下週一」的交接），換下來的人當週可以去別處', () => {
    const g = make()
    g.commit(setManager(g.k, g.state, { clear: true }))
    expect(g.state.actors[HAND.bo]!.conditions.some((c) => c.id === 'busy')).toBe(false)
    expect(hireBlock(g.k, g.state, { role: 'producer', who: HAND.bo })).toBeNull()
    expect(personBlocks(g.k, g.state, HAND.bo).join('')).not.toContain('已經在')
  })
})
