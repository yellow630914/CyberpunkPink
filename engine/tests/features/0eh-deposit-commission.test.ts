// 0eh（dev/work/0eh-deposit-commission-stuck.md；dev/adr/0107）：任務點開出去的委託副本裡，活動 quest 把放行交給那一段（waitingOn）。
// 使用者在瀏覽器玩阿蓮「帳」第一件委託「押金」（fx_lian_c_1a）：第 3 階段「收走」要走到保險櫃動手，委託地圖上每走一格都被
// 「阿蓮「帳」正在進行，先把這一步做完。」擋下。前兩個階段的目標是打贏遭遇（進圖就被保全看到、開打，不必走），所以只有第 3 階段卡住。
// 不變式 (待編號)：見工作紀錄。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { Report, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { checkBlock, checkGoal, chooseBranch, chooseFace, commissionView, readRun, retreat } from '../../src/features/commission'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { contactAct, contactView, exploreFeature, unlock, unlockBlock } from '../../src/features/explore'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questMarkers, waitingOn, windowOf, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { arrive } from '../../src/features/world'
import type { GridKernel } from '../../src/core'
import { fightOut, walkTo } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const QUEST_REASON = '阿蓮「帳」正在進行，先把這一步做完。'
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 蜂巢出身、照建議的裝備與橋建角（和瀏覽器裡的玩家一樣，沒有自訂技能）。 */
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}

/** 眼前的事件用第一個選得了的選項走完（到街區、走路途中會開）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

const kinds = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind).sort()

/**
 * 照玩家的路接下「押金」：到天井市場、走到阿蓮雜貨（任務標記）、開頭那一幕答「接下來」、開「行規」做完、開「押金」接下委託。
 * 回傳接下委託那一步的報告。
 */
function takeDeposit(g: Game): Report[] {
  if (g.state.location.block !== 'b_hive_atrium') { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === 'fx_lian')
  expect(mk?.at, '天井市場上有阿蓮「帳」的標記').toBeTruthy()
  const r = g.gridMove([mk!.at!.x, mk!.at!.y])
  expect(r.status, r.reason).toBe('applied')
  clearEvents(g)
  expect(introView(g.k, g.state)?.quest).toBe('fx_lian')
  g.commit(acceptIntro(g.k, g.state))
  // 行規（檢定；成敗都立 fx_lian_terms）
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
  g.commit(actNode(g.k, g.state))
  clearEvents(g)
  expect(g.state.flags['story:fx_lian_terms']).toBeTruthy()
  // 押金（委託）
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
  expect(windowView(g.k, g.state)).toMatchObject({ node: '1a', step: 'open', action: { kind: 'commission', locked: null } })
  return g.commit(actNode(g.k, g.state))
}

/** 遭遇卡待選時選「開戰」（0ew-2：被看到只跳卡、不直接開打）；回傳那份報告，沒有待選的卡是空的。 */
function engageCard(g: Game): Report[] {
  const card = contactView(g.k as unknown as GridKernel, g.state)
  return card ? g.commit(contactAct(g.k as unknown as GridKernel, g.state, 'engage')) : []
}

/** 主管室的門（4,2）鎖著：破門（沒過就再試）；途中跳卡就選開戰打完。 */
async function openOfficeDoor(g: Game): Promise<void> {
  const kx = g.k as unknown as GridKernel
  for (let i = 0; i < 12 && unlockBlock(kx, g.state, [4, 2], 'break') === null; i++) {
    g.commit(unlock(kx, g.state, [4, 2], 'break'))
    clearEvents(g)
    engageCard(g)
    if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    clearEvents(g)
  }
}

/**
 * 走到 ★（0ew-3：目標是「打倒他們，走到那裡」）。0ew-4 把入口換到守衛看不到的地方，進圖那一步不再跳卡；
 * 走向 ★ 的路上碰到守衛才跳遭遇卡：選開戰、打完再接著走（最多四趟）。回傳有沒有打過。
 */
async function reachStar(g: Game): Promise<boolean> {
  let fought = false
  for (let i = 0; i < 4; i++) {
    const goal = commissionView(g.k, g.state)?.goal
    if (readRun(g.state)?.step !== 'play' || !goal?.at || goal.done) break
    try {
      walkTo(g, goal.at.at)
    } catch (e) {
      // 第 2 段的 ★ 在主管室的辦公桌：門鎖著（沒有第 1 段輔助拿到的「門禁密碼」）時照一般的門鎖，破門打開再走
      if (!String(e).includes('鎖著')) throw e
      await openOfficeDoor(g)
      continue
    }
    clearEvents(g)
    engageCard(g)
    if (g.battle) {
      fought = true
      expect((await fightOut(g))?.outcome).toBe('win')
    }
    clearEvents(g)
  }
  return fought
}

/** 這一個階段：選現實面、走強攻進圖；回傳進圖那一步的報告（進圖就被保全看到的話，裡面有 grid.arrive contact，先跳遭遇卡）。 */
function enterStage(g: Game): Report[] {
  if (readRun(g.state)!.step === 'face') {
    g.commit(chooseFace(g.k, g.state, 'meat'))
    clearEvents(g)   // 前面的階段走了一陣子（開門、打架），到這裡時間過去，路上抽到的事件先收掉
  }
  return g.commit(chooseBranch(g.k, g.state, 'assault'))
}

describe('0eh 押金（fx_lian_c_1a）：照玩家的路走完三個階段，第 3 階段在委託地圖上走得動', () => {
  it('開局 → 接到押金 → 前兩個階段走向 ★ 的路上碰到守衛打一場（第 3 階段沒有主遭遇）→ 第 3 階段走到憑證、保險櫃動手 → 委託做完、任務點結算', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    // 視窗在等它開出去的委託：兩個活動都在進行，任務把放行交給委託
    expect(kinds(g)).toEqual(['commission', 'quest'])
    expect(windowOf(g.state)).toMatchObject({ quest: 'fx_lian', node: '1a', step: 'wait', launched: 'commission' })
    expect(waitingOn(g.k, g.state)).toBe('commission')
    expect(readRun(g.state)!.def.id).toBe('fx_lian_c_1a')

    for (const stage of [1, 2, 3]) {
      expect(readRun(g.state)!.stage).toBe(stage)
      const reports = enterStage(g)
      // 0ew-4：入口換到守衛的視線外（第 1、2 段：正門 E3 離巡邏的 2 格以外、站崗的在 (7,2)），進圖那一步不跳遭遇卡；第 3 段沒有主遭遇
      expect(reports.find((r) => r.action === 'grid.arrive')?.outcome.result, `第 ${stage} 階段進圖沒被看到`).not.toBe('contact')
      expect(contactView(g.k as unknown as GridKernel, g.state), `第 ${stage} 階段沒有待選的遭遇卡`).toBeFalsy()
      expect(g.battle, `第 ${stage} 階段進圖還沒開打`).toBeFalsy()
      // 第 1、2 段：走向 ★ 的路上碰到守衛（接待區巡邏的），跳卡、選開戰、打贏，再走到 ★
      if (stage < 3) expect(await reachStar(g), `第 ${stage} 階段路上碰到守衛、打了一場`).toBe(true)
      clearEvents(g)
    }

    // 第 3 階段（決定性的一步）：目標是在牆上的保險櫃動手，要走過去
    const run = readRun(g.state)!
    expect(run).toMatchObject({ stage: 3, step: 'play' })
    expect(commissionView(g.k, g.state)?.goal).toMatchObject({ kind: 'check', done: false })
    expect(kinds(g)).toEqual(['commission', 'quest'])
    // 修之前：每一格都是 QUEST_REASON
    expect(g.blockOf('grid.move')).toBeNull()
    expect(g.blockOf('commit:grid.move')).toBeNull()
    expect(g.blockOf('commit:grid.use')).toBeNull()

    // 「動手（擲一次）」的原因是引擎的（RunTab 的按鈕用它；以前寫死 null，站錯格也看起來能按）
    expect(checkBlock(g.k, g.state)).toBe('要先走到牆上的保險櫃才能動手。')

    // 主管室的門第 2 段破開過，到這一段還開著（0iw-B）；照原本的路先到接待區的外套掛架拿憑證，再走到保險櫃（有沒有憑證都走得到）
    walkTo(g, 'K1')
    clearEvents(g)
    if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    g.commit(exploreFeature.useHere(g.k as unknown as GridKernel, g.state, 'key'))
    walkTo(g, 'T1')
    clearEvents(g)
    if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    expect(g.state.maps.at).toMatchObject({ x: 1, y: 1 })
    expect(checkBlock(g.k, g.state)).toBeNull()

    // 動手：沒過可以再試（警戒 +5），過了就是里程碑、做完、交回任務
    for (let i = 0; i < 12 && readRun(g.state)?.step === 'play'; i++) {
      g.commit(checkGoal(g.k, g.state))
      clearEvents(g)
      if (g.battle) await fightOut(g)
    }
    expect(readRun(g.state), '委託做完、副本收掉').toBeNull()
    expect(kinds(g)).toEqual([])
    expect(windowOf(g.state)).toBeNull()
    expect(readStore(g.state).active.fx_lian!.nodes['1a']).toBe('done')
    expect(g.state.flags['story:fx_lian_first_job']).toBeTruthy()
    expect(g.state.flags['story:fx_lian_rules']).toBeTruthy()
  })
})

describe('0eh 任務開出去的委託裡放行什麼：和副本自己的白名單一樣，不多不少', () => {
  it('副本放行的（走格子、內海面、輿論面、俘虜、換裝、吃藥、急救、修機甲）任務都放行；副本擋的照擋，原因是副本的', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    expect(waitingOn(g.k, g.state)).toBe('commission')
    // 第 1 階段有現實與內海兩面：內海面開得起來（face.net.start 以前也被任務擋下）
    for (const doing of [
      'grid.move', 'grid.enter', 'commit:grid.move', 'commit:grid.use', 'face.net.start', 'commit:netrun.move', 'face.opinion.start', 'commit:opinion.play',
      'commit:capture.take', 'commit:gear.equip', 'commit:drug.use', 'commit:medical.treat', 'commit:mech.patch', 'commit:commission.face', 'battle.start', 'event.start',
    ]) {
      expect(g.blockOf(doing), doing).toBeNull()
      expect(g.k.activity.permits(g.state, QUEST_ACTIVITY, doing), `quest 對 ${doing}`).toBe(true)
    }
    // 副本不放行的照擋（任務多放行的只有副本本來就放行的），原因用副本的
    for (const doing of ['commit:trade.checkout', 'commit:rest.sleep', 'commit:work.shift', 'commit:quest.open', 'quest.start', 'rewind:entry', 'commission.start']) {
      const why = g.blockOf(doing)
      expect(why, doing).toContain('「押金」進行中，只能做副本裡的事')
      expect(g.k.activity.permits(g.state, 'commission', doing), `副本對 ${doing}`).toBe(false)
    }
    // 內海面選得了（主角有建議的橋與甲板）
    expect(commissionView(g.k, g.state)!.faces.find((f) => f.face === 'net')).toMatchObject({ open: true, block: null })
  })

  it('撤退之後（開出去的那一段不在了）：視窗退回「還沒做」，任務照原本的清單擋，原因是任務的', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    enterStage(g)
    await reachStar(g)
    clearEvents(g)
    g.commit(retreat(g.k, g.state))
    clearEvents(g)
    expect(readRun(g.state)).toBeNull()
    expect(waitingOn(g.k, g.state)).toBeNull()
    expect(windowView(g.k, g.state)).toMatchObject({ node: '1a', step: 'open', can_leave: true })
    expect(kinds(g)).toEqual(['quest'])
    expect(g.blockOf('grid.move')).toBe(QUEST_REASON)
    expect(g.blockOf('commit:trade.checkout')).toBe(QUEST_REASON)
    expect(g.blockOf('commit:quest.act')).toBeNull()
  })

  it('副本裡開打（三個活動都在）：任務照副本放行戰鬥的事；戰鬥中別的事由戰鬥先擋，原因不是任務的', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    enterStage(g)
    // 0ew-4：進圖不被看到；往 ★ 走，碰到守衛跳卡、選開戰才開打
    walkTo(g, commissionView(g.k, g.state)!.goal!.at!.at)
    clearEvents(g)
    engageCard(g)
    expect(g.battle).toBeTruthy()
    expect(kinds(g)).toEqual(['battle', 'commission', 'quest'])
    // 視窗等的是委託（不是這一場戰鬥）：委託放行戰鬥的事，任務照委託
    expect(waitingOn(g.k, g.state)).toBe('commission')
    expect(g.blockOf('commit:battle.act')).toBeNull()
    // 戰鬥中別的事由戰鬥先擋（order 0）
    expect(g.blockOf('grid.move')).not.toBeNull()
    expect(g.blockOf('grid.move')).not.toBe(QUEST_REASON)
  })
})

// 0iw-B（使用者 2026-12-16）：同一件委託同一張地圖，前面的段開過的門後面的段還開著。這條路第 2 段破門進主管室，到第 3 段主管室的門 (4,2) 已經開著，
// 所以「撬鎖、破門做得了」改驗這一段沒開過的那一扇：茶水間與接待區之間的門 (4,6)。
describe('0eh 第 3 階段上鎖的門：撬鎖、破門都做得了（0iw-B：主管室的門第 2 段打開過，改驗沒開過的 (4,6)）', () => {
  it('打完前兩段、進第 3 階段：主管室的門 (4,2) 是開的；走到 (4,6) 旁邊，撬鎖與破門的原因都是 null，兩種都提交得了（成敗照骰）', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    for (const stage of [1, 2, 3]) {
      enterStage(g)
      clearEvents(g)
      if (stage < 3) await reachStar(g)
    }
    expect(readRun(g.state)).toMatchObject({ stage: 3, step: 'play' })
    const kx = g.k as unknown as GridKernel
    // 主管室的門第 2 段破開過（0iw-B）：到這一段還開著，不是上鎖的門
    expect(unlockBlock(kx, g.state, [4, 2], 'pick')).toBe('那一格不是上鎖的門。')
    // 茶水間與接待區之間的門在 (4,6)：站到門外那一格（5,6）
    walkTo(g, [5, 6])
    clearEvents(g)
    const door: [number, number] = [4, 6]
    for (const how of ['pick', 'break'] as const) expect(unlockBlock(kx, g.state, door, how), how).toBeNull()
    expect(g.blockOf('commit:grid.unlock')).toBeNull()
    const before = g.save()
    for (const how of ['pick', 'break'] as const) {
      g.load(before)
      const out = g.commit(unlock(kx, g.state, door, how))
      expect(out[0]!.action, how).toBe('grid.unlock')
      clearEvents(g)
    }
    // 開門（破門也要擲骰：沒過就再試，每次警戒 +10）；主管室的門開著，走到保險櫃就動得了手
    g.load(before)
    for (let i = 0; i < 8 && unlockBlock(kx, g.state, door, 'break') === null; i++) {
      g.commit(unlock(kx, g.state, door, 'break'))
      clearEvents(g)
      if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    }
    expect(unlockBlock(kx, g.state, door, 'break')).toBe('那一格不是上鎖的門。')
    walkTo(g, 'T1')
    clearEvents(g)
    if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
    expect(checkBlock(g.k, g.state)).toBeNull()
  })
})

describe('0eh 測試 session 的重現（engine/tests/repro/fx-lian-stuck.test.ts，claude/0s-real-ai）：標 BUG 的幾條反過來', () => {
  it('接任務 → 行規 → 押金 → 進委託：任務活動放行格子移動、開鎖、用標記、離開、內海面、輿論面；委託自己的步驟照舊放行；進圖不被看到，走近守衛才跳遭遇卡', () => {
    const g = formalGame(20261210)
    takeDeposit(g)
    const w = windowOf(g.state)
    expect(w?.node).toBe('1a')
    expect(w?.step).toBe('wait')
    expect(kinds(g)).toEqual(expect.arrayContaining(['quest', 'commission']))
    // 原本是 false（BUG）：任務活動（order 32）比委託（90）先問，把委託放行的全擋下
    for (const doing of ['grid.move', 'commit:grid.move', 'commit:grid.unlock', 'commit:grid.use', 'commit:grid.leave', 'face.net.start', 'commit:netrun.', 'face.opinion.start']) {
      expect(g.k.activity.permits(g.state, 'quest', doing), `quest 放行 ${doing}`).toBe(true)
      expect(g.k.activity.permits(g.state, 'commission', doing), `commission 放行 ${doing}`).toBe(true)
    }
    // 原本是那一句原因（BUG）
    expect(g.blockOf('grid.move')).toBeNull()
    expect(g.k.activity.permits(g.state, 'quest', 'commit:commission.retreat')).toBe(true)
    expect(g.k.activity.permits(g.state, 'quest', 'commit:commission.check')).toBe(true)
    clearEvents(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    clearEvents(g)
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    clearEvents(g) // 0ip-M：stage 觸發點的事件改在選好路之後才放
    // 0ew-4：入口換到守衛的視線外，進圖不跳卡、不開戰；往 ★ 走碰到守衛才跳卡，選「開戰」才開打
    expect(contactView(g.k as unknown as GridKernel, g.state), '進圖沒被看到').toBeFalsy()
    expect(g.state.battle).toBeFalsy()
    walkTo(g, commissionView(g.k, g.state)!.goal!.at!.at)
    clearEvents(g)
    expect(contactView(g.k as unknown as GridKernel, g.state), '走近守衛先跳遭遇卡').toBeTruthy()
    engageCard(g)
    expect(g.state.battle, '選了開戰就開打').toBeTruthy()
  })
})

/** 正式包裡每一個 kind commission 的任務點（含傳奇終幕的每一個版本）：任務線、任務點、委託。 */
function questCommissions(): Array<{ quest: string; node: string; commission: string }> {
  const nodes: Array<{ quest: string; node: string; commission: string }> = []
  for (const q of FORMAL.content.quest!) {
    for (const n of (q.nodes ?? []) as Rec[]) {
      if (n.kind !== 'commission') continue
      const ids = typeof n.commission === 'string' ? [n.commission] : ((n.variants ?? []) as Rec[]).map((v) => v.commission as string)
      for (const c of ids) nodes.push({ quest: q.id as string, node: n.id as string, commission: c })
    }
  }
  return nodes
}

/**
 * 不走前面的任務點，直接造出「任務點 node 按了委託」之後的樣子：這條線在進行、視窗在等（launched commission），
 * 同一份報告開出這件委託（origin 和 quest/run 的 launchDraft 一樣）。
 */
function launchFromQuest(g: Game, n: { quest: string; node: string; commission: string }): void {
  const s = readStore(g.state)
  s.active[n.quest] = { since: 0, via: 'test', nodes: { [n.node]: 'open' }, picks: {}, clocks: {}, picked: {} }
  s.window = { quest: n.quest, node: n.node, step: 'wait', launched: 'commission' }
  const d: ReportDraft = {
    kind: 'gig', action: 'quest.act', location: structuredClone(g.state.location), party: [], timeline: [], changes: [storeChange(s)],
    outcome: { result: 'launch', summary: '（測試）接下了這件委託。' },
    launch: [{ kind: 'commission', setup: { def: n.commission }, origin: { by: 'quest', ref: `${n.quest}.${n.node}`, ext: { quest: n.quest, node: n.node } } }],
  }
  g.commit(d)
  clearEvents(g)
}

describe('0eh 同類：正式世界裡任務線開出去的委託副本，都走同一條路（活動 quest 的 waitingOn）', () => {
  it('每一個 kind commission 的任務點（含傳奇終幕的版本）引用的委託都存在', () => {
    const nodes = questCommissions()
    expect(nodes.length).toBeGreaterThanOrEqual(67)
    const have = new Set(FORMAL.content.commission!.map((c) => c.id as string))
    expect(nodes.filter((n) => !have.has(n.commission))).toEqual([])
  })

  it('67 個任務點各自開出委託：任務放行走格子、開鎖、用標記、離開、開內海面、開輿論面；第 1 階段每一個開著的面都進得去，現實面第一步走得動', () => {
    const g = formalGame(7)
    const base = g.save()
    const DOINGS = ['grid.move', 'commit:grid.move', 'commit:grid.unlock', 'commit:grid.use', 'commit:grid.leave', 'face.net.start', 'face.opinion.start', 'commit:netrun.move', 'commit:opinion.play']
    const problems: string[] = []
    const seen = { meat: 0, net: 0, opinion: 0 }
    const nodes = questCommissions()
    for (const n of nodes) {
      const tag = `${n.quest}/${n.node}（${n.commission}）`
      g.load(base)
      launchFromQuest(g, n)
      if (kinds(g).join() !== 'commission,quest' || waitingOn(g.k, g.state) !== 'commission') { problems.push(`${tag}：開出去之後 ${kinds(g).join()}，waitingOn ${waitingOn(g.k, g.state)}`); continue }
      for (const d of DOINGS) {
        if (!g.k.activity.permits(g.state, QUEST_ACTIVITY, d)) problems.push(`${tag}：任務不放行 ${d}`)
        const why = g.blockOf(d)
        if (why !== null) problems.push(`${tag}：${d} 被擋（${why}）`)
      }
      const v = commissionView(g.k, g.state)!
      const entered = g.save()
      for (const f of v.faces.filter((x) => x.open)) {
        g.load(entered)
        try {
          if (f.block) { problems.push(`${tag}：${f.face} 面選不了（${f.block}）`); continue }
          g.commit(chooseFace(g.k, g.state, f.face))
          clearEvents(g)
          const b = commissionView(g.k, g.state)!.branches.find((x) => !x.block)
          if (!b) { problems.push(`${tag}：${f.face} 面沒有選得了的路`); continue }
          g.commit(chooseBranch(g.k, g.state, b.id))
          clearEvents(g)
          seen[f.face]++
          if (f.face === 'net') expect(kinds(g), `${tag} 內海面`).toContain('face.net')
          else if (f.face === 'opinion') expect(kinds(g), `${tag} 輿論面`).toContain('face.opinion')
          else if (!g.battle && !contactView(g.k as unknown as GridKernel, g.state)) {
            // 進圖沒被看到（被看到是先跳遭遇卡，地圖暫停到選完：那一條由上面的主線測試驗）：往四個方向試一步，總有一格走得動（被任務擋就是錯）
            const tries = (['north', 'south', 'east', 'west'] as const).map((d) => g.gridMove(d))
            const blocked = tries.find((r) => r.reason?.includes('正在進行，先把這一步做完'))
            if (blocked) problems.push(`${tag}：現實面走不動（${blocked.reason}）`)
            else if (!tries.some((r) => r.status === 'applied')) problems.push(`${tag}：現實面四個方向都走不動（${tries.map((r) => r.reason).join('／')}）`)
          }
        } catch (e) {
          const msg = (e as Error).message
          problems.push(`${tag}：${f.face} 面丟出「${msg}」`)
        }
      }
    }
    expect(problems).toEqual([])
    // 三種面都真的走過（數字照資料會變，只要求夠多）
    expect(seen.meat).toBeGreaterThan(50)
    expect(seen.net).toBeGreaterThan(40)
    expect(seen.opinion).toBeGreaterThan(5)
  })
})
