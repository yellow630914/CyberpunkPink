// 0i8 A 半（委託、副本、戰鬥、內海）：batch3～6 重驗的新發現。
// 一、階段之間的警戒明細合計不是 0；二、報酬公式搬進資料（quest_pay）、評價加減尾款；三、接案前的預付預覽；
// 四、憑證跨階段；五、連動用掉了路還在；六、內海、戰敗、餘波的句子；七、監視器日誌；八、守衛的「先動手」有原因。
// 不變式 3166～3174：見 dev/work/0i8-a.md 第三節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, meterOf } from '../../src'
import type { Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { balanceOf, chooseBranch, chooseFace, commissionRules, commissionView, questPayOf, readRun, ruleProblems } from '../../src/features/commission'
import { runChange } from '../../src/features/commission/model'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { contactAct, contactView, exploreFeature, guardView, unlock, unlockBlock } from '../../src/features/explore'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questMarkers, windowView } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import type { GridKernel } from '../../src/core'
import { fightOut, markerAt, walkTo } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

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


const RULE = (g: Game) => commissionRules(g.k)
const DEF = (over: Rec = {}): Rec => ({ id: 'cm_x', kind: 'ct_type_collect', scale: 'small', grade: 'I', ...over })

describe('0i8 報酬公式在資料裡（commission_rule/default.quest_pay）', () => {
  it('資料檔的 quest_pay 和內建的預設一樣；格式不對的整欄忽略、只寫一部分的其餘照預設', () => {
    const g = formalGame(7)
    const q = RULE(g).quest_pay
    expect(q.base).toMatchObject({ 1: 400, 5: 40000 })
    expect(q.scale).toEqual({ small: 0.6, medium: 1, large: 1.8 })
    expect(q.type.ct_type_assassinate).toBe(1.2)
    expect(q.advance_pct).toBe(30)
    // 使用者 2026-12-11：任務線委託的報酬不看評價（評價 S 另給街頭信譽，見 0ig），預設四個都是 0
    expect(q.rating_bonus).toEqual({ S: 0, A: 0, B: 0, C: 0 })
    expect(ruleProblems({ id: 'default', quest_pay: { base: { 1: 'x' } } })[0]).toMatch(/^quest_pay /)
    expect(ruleProblems({ id: 'default', quest_pay: { advance_pct: 101 } })[0]).toMatch(/^quest_pay /)
    expect(ruleProblems({ id: 'default', quest_pay: { rating_bonus: { Z: 1 } } })[0]).toMatch(/^quest_pay /)
    expect(ruleProblems({ id: 'default', quest_pay: { base: { 1: 500 }, advance_pct: 50, rating_bonus: { S: 0.5 } } })).toEqual([])
  })

  it('questPayOf 讀得進規則：基準、規模、類型、預付比例都能換；沒給規則用預設', () => {
    const run = { def: DEF(), origin: { by: 'quest' }, setup: {} } as never
    expect(questPayOf(run)).toEqual({ reward: 190, pct: 30, advance: 57, balance: 133 })
    const custom = { base: { 1: 1000 }, scale: { small: 1 }, type: { ct_type_collect: 2 }, advance_pct: 50, rating_bonus: { S: 0.2, A: 0.1, B: 0, C: -0.1 }, rating_rep: { S: 1, A: 0, B: 0, C: 0 } }
    expect(questPayOf(run, custom)).toEqual({ reward: 2000, pct: 50, advance: 1000, balance: 1000 })
  })

  it('評價加減尾款：預設不看評價（使用者 2026-12-11）；資料寫了 rating_bonus 才加減；預付照基本報酬、尾款不會是負的', () => {
    const run = { def: DEF(), origin: { by: 'quest' }, setup: {} } as never
    const total = (r: string, rule?: unknown) => balanceOf(run, rule as never, r)!.info
    for (const r of ['S', 'A', 'B', 'C']) expect(total(r)).toMatchObject({ total: 190, balance: 133 })
    // 機制還在：資料寫了加減就照寫的算
    const bonus = { ...(questPayOf as unknown as { DEFAULT?: object }).DEFAULT, base: { 1: 1000 }, scale: { small: 1 }, type: {}, advance_pct: 30, rating_bonus: { S: 0.2, A: 0.1, B: 0, C: -0.1 } }
    expect(total('A', bonus).total!).toBeGreaterThan(total('C', bonus).total!)
    expect(balanceOf(run, bonus as never, 'C')!.lines[0]).toContain('評價 C −10%')
    // 預付比評價後的報酬還高也不會倒扣
    const heavy = { base: { 1: 1000 }, scale: { small: 1 }, type: {}, advance_pct: 100, rating_bonus: { S: 0, A: 0, B: 0, C: -0.5 }, rating_rep: { S: 1, A: 0, B: 0, C: 0 } }
    expect(balanceOf(run, heavy, 'C')!.info.balance).toBe(0)
    expect(balanceOf({ def: DEF(), origin: { by: 'fixer' }, setup: {} } as never, undefined, 'A')).toBeNull()
  })
})

describe('0i8 接案前的預付預覽（任務視窗）', () => {
  it('押金的視窗帶報酬、預付、尾款（引擎算，畫面只排字）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    // 任務視窗已經開出去（等待中）；回到「還沒做」之前的樣子直接看視窗資料不行，所以用重新開視窗的方式看
    const g2 = formalGame(7)
    if (g2.state.location.block !== 'b_hive_atrium') { g2.commit(arrive(g2.k, g2.state, 'b_hive_atrium')); clearEvents(g2) }
    const mk = questMarkers(g2.k, g2.state, placeOfState(g2.state) as never).find((m) => m.quest === 'fx_lian')
    g2.gridMove([mk!.at!.x, mk!.at!.y])
    clearEvents(g2)
    g2.commit(acceptIntro(g2.k, g2.state))
    g2.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
    g2.commit(actNode(g2.k, g2.state))
    clearEvents(g2)
    g2.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
    const w = windowView(g2.k, g2.state)
    expect(w?.action?.kind).toBe('commission')
    expect(w?.action?.pay).toMatchObject({ reward: 190, advance: expect.any(Number), balance: expect.any(Number) })
    const p = w!.action!.pay!
    expect(p.advance + p.balance).toBe(p.reward)
    expect([30, 40]).toContain(p.pct)
  })
})

describe('0i8 階段之間的警戒明細', () => {
  it('選面之前（地圖還沒開）警戒不是 0，明細合計就等於警戒（原本 16 的警戒明細合計是 0）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    const run = readRun(g.state)!
    expect(run.step).toBe('face')
    // 前面留下來的警戒（沒有開始之前的事件加減）
    g.commit({ kind: 'system', action: 'commission.breathe', location: {}, party: [], timeline: [], changes: [runChange({ ...run, stage: 2, alert: 16, peak: 16 })], outcome: { result: 'ok', summary: '測試' } } as never)
    const v = commissionView(g.k, g.state)!
    expect(v.alert.value).toBe(16)
    const sum = v.alert.parts.start.reduce((t, p) => t + p.n, 0)
    expect(sum).toBe(16)
  })
})

describe('0i8 憑證跨階段', () => {
  it('第 1 段拿到的憑證，第 2 段開的地圖也認（Run.keys → 地圖 ext.keys）', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    enterStage(g)
    clearEvents(g)
    // 第 1 段：走到憑證點 K1 拿憑證（途中碰到守衛就打）
    // 0la-C：第 1 段換成倉庫之後，路上的守衛不再讓 walkTo 丟錯（走到一半跳遭遇卡就停下來）：每趟走完處理卡與戰鬥，到了 K1 才停
    for (let i = 0; i < 8; i++) {
      try { walkTo(g, 'K1') } catch { /* 被擋下：下面處理遭遇卡再走 */ }
      clearEvents(g)
      engageCard(g)
      if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
      clearEvents(g)
      const [kx, ky] = markerAt(g, 'K1')
      const at = g.state.maps.at
      if (at && at.x === kx && at.y === ky) break
    }
    g.commit(exploreFeature.useHere(g.k as unknown as GridKernel, g.state, 'key'))
    const inst = g.state.maps.instances[readRun(g.state)!.map!]!
    expect((inst.ext as Rec).keys).toEqual(['K1'])
    await reachStar(g)
    clearEvents(g)
    expect(readRun(g.state)).toMatchObject({ stage: 2, step: 'face', keys: ['K1'] })
    enterStage(g)
    clearEvents(g)
    const run = readRun(g.state)!
    expect((g.state.maps.instances[run.map!]!.ext as Rec).keys).toEqual(['K1'])
  })
})

describe('0i8 連動：效果用掉了，後面的階段還有借它開的路', () => {
  it('LinkRow.route_stages 列出還在等這條連動的階段；沒有路的是空的', () => {
    const g = formalGame(7)
    takeDeposit(g)
    const run = readRun(g.state)!
    const def = JSON.parse(JSON.stringify(run.def))
    def.links = { lk_x: { name: '找到藏款', type: 'open', effect: { stage: 1 } } }
    const face2 = def.stages[1].faces.meat
    face2.branches.push({ id: 'via_lk_x', kind: 'linked', name: '借助「找到藏款」', entry: face2.branches[0].entry, need: { link: 'lk_x' } })
    g.commit({ kind: 'system', action: 'commission.breathe', location: {}, party: [], timeline: [], changes: [runChange({ ...run, def, stage: 2, links: [{ id: 'lk_x', from: 1, face: 'net' }] })], outcome: { result: 'ok', summary: '測試' } } as never)
    const row = commissionView(g.k, g.state)!.links.find((l) => l.id === 'lk_x')!
    expect(row.used).toBe(true)
    expect(row.route_stages).toEqual([2])
  })
})

describe('0i8 進段前的事件加的警戒', () => {
  it('選面之前事件 +15：併進副本的警戒與起始明細，開地圖時照樣是 15（不被「設為 0」抹掉）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    const shopMap = g.state.maps.at!.map
    g.commit({ kind: 'event', action: 'commission.breathe', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'alert', key: shopMap, delta: 15 }], outcome: { result: 'ok', summary: '好好跟他說，大失敗。' } } as never)
    const run = readRun(g.state)!
    expect(run.alert).toBe(15)
    expect(run.alert_pre).toEqual([{ why: 'other', n: 15, text: '好好跟他說，大失敗。' }])
    // 商店那張圖的量表設回原值（不留孤兒）
    expect(meterOf(g.k, g.state, 'alert', shopMap)).toBe(0)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    clearEvents(g)
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    const map = readRun(g.state)!.map!
    expect(meterOf(g.k, g.state, 'alert', map)).toBe(15)
    const parts = commissionView(g.k, g.state)!.alert.parts.start
    expect(parts.reduce((t, p) => t + p.n, 0)).toBe(15)
    expect(parts.some((p) => p.text === '好好跟他說，大失敗。')).toBe(true)
  })
})

describe('0i8 句子與按鈕的原因', () => {
  it('副本剛開始，「回到街上」是灰的、有原因（引擎的 block）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    expect(g.blockOf('commit:world.leave')).toMatch(/只能做副本裡的事/)
  })

  it('原始碼的句子：內海通過（委託的一段）不寫「這一趟做完了」；斷線的押金寫成接入艙的押金；餘波寫出來由；逃走的不寫處理掉', () => {
    const read = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/features/${rel}`, import.meta.url)), 'utf8')
    expect(read('defeat/flow.ts')).toContain('租來的接入艙，押金不退')
    expect(read('defeat/flow.ts')).not.toContain("'押金被扣下。'")
    expect(read('netrun/close.ts')).toContain("outcome === 'done' && run.kind === ACT_FACE ? '穿過了最後的閘門。'")
    expect(read('commission/close.ts')).toContain('這件委託在現實面動了手，留下餘波：')
    expect(read('netrun/fight.ts')).toContain('逃走了（沒有打倒，路上清乾淨了）。')
  })
})

describe('0i8 守衛的「先動手」有原因', () => {
  it('不在守衛旁邊時 MemberView.ask 是一句原因；站到旁邊是 null（按下去才有卡）', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    clearEvents(g)
    g.commit(chooseBranch(g.k, g.state, 'talk'))
    const members = guardView(g.k as unknown as GridKernel, g.state).flatMap((gr) => gr.members)
    expect(members.length).toBeGreaterThan(0)
    for (const m of members) expect(typeof m.ask === 'string' || m.ask === null).toBe(true)
    const far = members.find((m) => !m.gone)!
    expect(far.ask).toMatch(/旁邊/)
  })
})

describe('0i8 目標的句子', () => {
  it('打倒守衛、走到某個區塊的目標寫「某某的 ★」（入口常在同一個區塊，不寫 ★ 在哪一格就像已經站在上面）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    enterStage(g)
    clearEvents(g)
    const goal = commissionView(g.k, g.state)!.goal!
    expect(goal.at).toBeTruthy()
    expect(goal.text).toMatch(/的 ★/)
  })

  it('動手的擲骰帶基本功名（基本功 0 級時核心的骰值沒有那一項，日誌不能退回屬性名）', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/features/commission/run.ts', import.meta.url)), 'utf8')
    expect(src).toContain('skill_name: k.stats.skillName(r.skill)')
  })

  it('探索的「拿取」說清楚拿到的是目標物（不進背包）', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/features/explore/uses.ts', import.meta.url)), 'utf8')
    expect(src).toContain('目標物算在這件委託上，不進背包')
  })
})
