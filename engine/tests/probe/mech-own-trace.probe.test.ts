// 探針：一具己方機甲的一生——mech_grant 取得 → 帶進戰鬥啟動 → 換檔、主砲 → 受損 → 戰後寫回 → 週一整備費 → 送修 → 大修。
// 特別追：審查 dev/reviews/2026-12-03-M6.md 必修第 1 條（己方 mech_hull_bonus 只抬上限不加現在耐久、戰後誤寫受損）、應修第 9 條（mech_grant 新機甲耐久不滿）、應修第 5 條（mech_strip 不看在不在場）。
// 規格：COMBAT_SYSTEM 9.3、9.4；CRAFTING 15.1～15.3；ITEMS 14.6；SKILL_TREES 機師「整備」；dev/adr/0021 第三節、W83、W84；dev/work/M6-mech-own.md。
// 情境：M6_SETUPS.quest_demo（沒有任何機甲；主角站在四號塔巷子，第 6 天星期日 10:00），世界多兩樣：機師樹階 3 共鳴改成「機體耐久 +5」（與 M6-mech-skills 的測試同一份數字；主角 spent 300 才有階 3）、
//   「整備」技能（預備、下一場 +10）。固定種子 6、AI 關閉。
// 要輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/mech-own-trace.probe.test.ts

import { writeFileSync } from 'node:fs'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { BattleSetup, BattleUnit, Change, Report } from '../../src'
import { BattleRun, effectCtx, toMinutes } from '../../src'
import { prep } from '../../src/features/abilities'
import { hullMax, mechOf, mechsOf, overhaulDraft, overhaulQuote, ownView, repairDraft, repairQuote, upkeepLines } from '../../src/features/mech'
import type { Game } from '../../src/shell/game'
import { M6_BLOCKS, M6_MECH, M6_SETUPS, enemyUnit, m6World, observed, passUntil, playOut, standAt } from '../../src/testkit'
import { raw } from '../helpers/battle'
import { short, tracer } from './trace'
import type { Tracer } from './trace'

vi.setConfig({ testTimeout: 180_000 })
type Rec = Record<string, any>
type PU = BattleUnit & { hp: { now: number; max: number }; load: { now: number; max: number } }

const SECTIONS: Array<{ title: string; T: Tracer }> = []
const OVERHAUL = 'sk_pilot_overhaul'

/** 世界：階 3 共鳴 = 機體耐久 +5；多一個預備技能「整備」（+10，下一場）。 */
function world(): ReturnType<typeof m6World> {
  const w = m6World()
  const path = (w.content.path as Rec[]).find((x) => x.id === 'pilot')!
  path.resonance[2].effect = { stats: [{ stat: 'mech_hull_bonus', amount: 5 }] }
  ;(w.content.ability as Rec[]).push({
    id: OVERHAUL, name: '整備', path: 'pilot', category: 'meat', tier: 4, layer: 'back', kind: 'prep', cap: 2, xp: 80, cells: 1, after: M6_MECH.formation, text: '整備。', net: null, opinion: null, meat: null,
    use: { slot: 1 }, prep: { slot: 1, scope: 'next_battle', stats: [{ stat: 'mech_hull_battle', amount: 10 }] },
  })
  return w
}

const setup = (g: Game, changes: Change[], summary = '探針設定'): Report[] =>
  g.commit({ kind: 'system', action: 'probe.setup', location: structuredClone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary } })

/** 新局：沒有機甲的主角，學會編隊與整備、階 3（共鳴 +5）。 */
function fresh(): Game {
  const { game: g } = M6_SETUPS.quest_demo({ seed: 6, world: world() })
  g.state.actors.pc!.ext.abilities = { xp: 0, learned: [M6_MECH.formation, OVERHAUL], equipped: [M6_MECH.formation, OVERHAUL], spent: { [M6_MECH.path]: 300 } }
  return g
}
const stat = (g: Game): number => g.k.stats.stat(g.state, 'pc', 'mech_hull_bonus')
const battleStat = (g: Game): number => g.k.stats.stat(g.state, 'pc', 'mech_hull_battle')

/** 用內建來源的效果清單算出變更，包成一份報告提交。 */
function effects(g: Game, list: Rec[]): ReturnType<Game['commit']> {
  const r = g.k.effects.resolve(list as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  return setupEffects(g, r)
}
function setupEffects(g: Game, r: { changes: Change[]; lines: string[]; errors: string[] }): Report[] {
  expect(r.errors).toEqual([])
  return g.commit({ kind: 'system', action: 'probe.effects', location: structuredClone(g.state.location), party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: r.lines.join('；') || '（沒有行）' } })
}

const unitOf = (g: Game, actor: string): PU => Object.values(g.battle!.units).find((u) => u.actor === actor)! as PU
const turnOf = (g: Game): PU => g.battle!.units[g.battle!.order[g.battle!.turn]!]! as PU

const SOLO = (foes: unknown[]): BattleSetup => ({ mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }] as never, foes: foes as never, origin: { escapable: true, place: '四號塔巷子' } }) as BattleSetup
/** 一碰就倒的精英（不挨打的樣本）。 */
const WEAK = (): BattleSetup => SOLO([{ from: 'enemy', id: 'en_tw_elite' }])
/** 會打機體的精英（傷害加五成）。 */
const HITTER = (n = 1): BattleSetup => SOLO(Array.from({ length: n }, (_, i) => raw(enemyUnit('elite', 1, { name: `精英${i + 1}`, weapon: 'rifle', dmgMult: { hp: 1, load: 1 } }))))

/** 打到輪到主角（敵方先動的話先讓它動；敵方的步不記）。 */
function toPc(g: Game): void {
  for (let i = 0; i < 40 && g.battle && !g.battle.result && turnOf(g).actor !== 'pc'; i++) g.battleNext({ anyone: true })
}

afterAll(() => {
  const out = process.env.PROBE_OUT
  if (!out) return
  const L: string[] = [
    '# 探針紀錄：一具己方機甲的一生 + 審查必修第 1 條（2026-12-03）', '',
    '腳本：`engine/tests/probe/mech-own-trace.probe.test.ts`（輸出：`PROBE_OUT=<檔案> npx vitest run tests/probe/mech-own-trace.probe.test.ts`）。',
    '情境：`M6_SETUPS.quest_demo`（沒有任何機甲；主角在四號塔巷子；第 6 天星期日 10:00；種子 6、AI 關閉）。世界另加兩樣（和 `tests/features/M6-mech-skills.test.ts` 同一份數字）：機師樹階 3 共鳴「機體耐久 +5」（主角 spent 300 才有階 3）、預備技能「整備」（下一場機體耐久 +10）。',
    '規格：COMBAT_SYSTEM 9.3、9.4；CRAFTING 15.1～15.3；ITEMS 14.6；SKILL_TREES 機師「整備」；dev/adr/0021 第三節、W83、W84。審查：dev/reviews/2026-12-03-M6.md 必修第 1 條、應修第 5、9 條。',
    '另有一份泛用的機甲探針（登錄表、五項檢查、傷害類型、修理估價）：dev/probes/mech-2026-12-03-general.md。這份只追「取得 → 一生」與審查的三條推論。', '',
  ]
  const all: string[] = []
  const notes: string[] = []
  for (const { title, T } of SECTIONS) {
    L.push(`# ${title}`, ...T.lines, '')
    all.push(...T.mismatches)
    notes.push(...T.notes)
  }
  L.push('# 記下的事（規格沒寫清楚、不算違反）', '', ...(notes.length ? notes.map((n) => `- ${n}`) : ['- （無）']), '', '# 和規格不一致的地方', '', ...(all.length ? all.map((n) => `- ${n}`) : ['- （這一輪沒有）']))
  writeFileSync(out, `${L.join('\n')}\n`)
})

describe('探針：一具己方機甲的一生', () => {
  it('1 mech_grant：取得、耐久滿不滿（審查應修第 9 條）', async () => {
    const g = fresh()
    const T = tracer(g)
    SECTIONS.push({ title: '一、mech_grant 取得', T })
    T.head('取得之前')
    T.line(`- 主角 mech_hull_bonus = ${stat(g)}（階 3 共鳴 +5）；存檔裡的機甲：${short(mechsOf(g.state))}`)
    T.line(`- mech_grant 的登錄：ai=${g.k.effects.has('mech_grant') ? 'false（內建專用）' : '沒有登錄'}；aiKinds 含 mech_grant：${g.k.effects.aiKinds().includes('mech_grant')}`)
    const mark = T.lines.length
    await T.step('mech_grant { frame: 標準機, pilot: pc, where: carried, weapons: [主砲, 刃臂] }', async () => effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried', weapons: ['mw_tw6_cannon', 'mw_tw6_arm'] }]))
    expect(T.lines.length).toBeGreaterThan(mark)
    const m = mechOf(g.state, 'm1')!
    const max = hullMax(g.k, g.state, m)
    T.line(`- 存檔裡的新機甲：${short(m, 600)}`)
    const view = (ownView(g.k, g.state) as Rec[])[0]!
    T.line(`- ownView：耐久 ${short(view.durability)}、狀態 ${view.state}（${view.state_name}）、五項 ${(view.checks as Rec[]).map((c) => `${c.key}${c.ok ? '✓' : `✗（${c.reason}）`}`).join(' ')}`)
    T.same('G1', '新取得的機甲耐久是滿的（耐久 = hullMax；W83「滿」含技能加值）', max, m.durability_now, 'dev/adr/0021 W83；ITEMS 14.6「開發用的取得」；審查應修第 9 條')
    T.same('G2', '耐久不滿就不該寫「完好」：state 和 stateFor(耐久, hullMax) 一致', m.durability_now >= max ? 'intact' : 'damaged', m.state, 'W83（完好＝滿；受損＝一半以上）')
    standAt(g, M6_BLOCKS.garage, 'F2')
    const q = repairQuote(g.k, g.state, 'm1')
    T.line(`- 站到修車廠（F2），修理估價：缺 ${q?.missing} 點；${short({ self: { money: q?.self.money, plates: q?.self.plates, block: q?.self.block }, shop: { money: q?.shop.money, plates: q?.shop.plates, block: q?.shop.block } }, 500)}`)
    T.same('G3', '剛取得的機甲不用修（缺 0 點）', 0, q?.missing, 'CRAFTING 15.3；W83')
    T.note('機體耐久 33（骨架）對上限 38（階 3 共鳴 +5）：ownView 的耐久 33/38、狀態寫完好；修理估價缺 5 點、要花錢花板材，而一具剛拿到手的機甲不該要修')

    T.head('mech_grant 的其他落空與落腳')
    const again = g.k.effects.resolve([{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    T.line(`- 已經有一具再給一具：changes ${short(again.changes)}；lines ${short(again.lines)}；errors ${short(again.errors)}`)
    T.same('G4', '機師已經有一具：不放第二具，折成錢與武器', 0, again.changes.filter((c) => c.op === 'mech.put').length, 'fix-v015 Q1（grant.ts 檔頭）')

    T.head('不帶 where 的 mech_grant（任務線結局那一款）落在整備坑，進不了戰鬥')
    const g2 = fresh()
    await T.step('mech_grant { frame: 標準機, pilot: pc }（where 預設 yard）', async () => effects(g2, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc' }]))
    const m2 = mechOf(g2.state, 'm1')!
    T.line(`- where = ${m2.where}；ownView 的 carried 項：${short((ownView(g2.k, g2.state) as Rec[])[0]!.checks.find((c: Rec) => c.key === 'carried'))}`)
    g2.startBattle(structuredClone(WEAK()))
    T.line(`- 開打：主角的 mech_ready = ${short(unitOf(g2, 'pc').ext.mech_ready)}`)
    T.same('G5', '放在整備坑的機甲不帶進戰鬥', undefined, unitOf(g2, 'pc').ext.mech_ready, 'M6-mech-own 1（yard、garage 不帶進戰鬥）；ITEMS 14.6')
  })

  it('2 mech_strip 不看在不在場（審查應修第 5 條）', async () => {
    const g = fresh()
    const T = tracer(g)
    SECTIONS.push({ title: '二、mech_strip（戰敗被拆）', T })
    await T.step('mech_grant（落在整備坑 yard，帶著主砲與刃臂）', async () => effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'yard', weapons: ['mw_tw6_cannon', 'mw_tw6_arm'] }]))
    T.head('機甲放在整備坑，主角徒步被拆體客拆')
    const r = g.k.effects.resolve([{ kind: 'mech_strip' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    T.line(`- 效果 mech_strip 解出：changes ${short(r.changes, 400)}；lines ${short(r.lines)}`)
    T.same('S1', '機甲放在整備坑（不在身邊）：不該被拆', 0, r.changes.length, 'CRAFTING 15.1 第 613 行「戰敗時機甲落在敵人手上的……拆走一件掛點的武器」；審查應修第 5 條')
    for (const where of ['garage', 'vehicle'] as const) {
      const gx = fresh()
      effects(gx, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'yard' }])
      setup(gx, [{ op: 'mech.patch', id: 'm1', patch: { where } } as unknown as Change])
      const rx = gx.k.effects.resolve([{ kind: 'mech_strip' }] as never, effectCtx(gx.k, gx.state, { source: 'builtin' }))
      T.line(`- where = ${where}：changes ${rx.changes.length} 筆；${short(rx.lines)}`)
      if (rx.changes.length > 0) T.mismatch(`S2-${where}`, `where=${where} 的機甲被 mech_strip 拆走一件武器（規格 CRAFTING 15.1 第 613 行：只有落在敵人手上的才拆；不在身邊）`)
    }
    T.head('機甲在身上（carried）才該拆：正例')
    const gc = fresh()
    effects(gc, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried' }])
    await T.step('mech_strip（carried 的）', async () => effects(gc, [{ kind: 'mech_strip' }]))
    T.line(`- 掛點武器：${short(mechOf(gc.state, 'm1')!.mounts.weapons)}`)
    T.note('「機甲落在敵人手上」在規格裡是「徒步戰敗而機甲在身上」的意思；mech_strip 的效果本身沒有機會知道「這一場有沒有上場」（審查建議記 last_battle 或由 defeat 的 origin 帶），這份探針只用 where 判斷')
  })

  it('3 帶整備（預備 +10）打一場不挨打：耐久不加、戰後誤寫受損（審查必修第 1 條）', async () => {
    const g = fresh()
    const T = tracer(g, () => (g.battle ? `機甲 ${Object.values(g.battle.units).filter((u) => u.hull).map((u) => `${u.name} ${u.hull!.hp.now}/${u.hull!.hp.max}`).join('、') || '（無）'}` : `機甲 ${mechsOf(g.state).map((m) => `${m.id} ${m.durability_now} ${m.state}`).join('、')}`))
    SECTIONS.push({ title: '三、整備（預備 +10）：啟動與戰後寫回（必修第 1 條）', T })
    effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried' }])
    // 設定：補到「滿」（骨架 33 ＋ 階 3 共鳴 5 = 38）
    setup(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: 38 } } as unknown as Change], '探針設定：機甲補滿到 38（骨架 33＋共鳴 5）')
    T.head('準備：預備「整備」')
    T.line(`- 預備前：主角 mech_hull_bonus = ${stat(g)}；hullMax = ${hullMax(g.k, g.state, mechOf(g.state, 'm1')!)}；耐久 ${mechOf(g.state, 'm1')!.durability_now}`)
    await T.step('預備「整備」（abilities.prep）', async () => g.commit(prep(g.k, g.state, 'pc', OVERHAUL)))
    T.line(`- 預備後：mech_hull_bonus = ${stat(g)}、mech_hull_battle = ${battleStat(g)}；hullMax = ${hullMax(g.k, g.state, mechOf(g.state, 'm1')!)}；耐久 ${mechOf(g.state, 'm1')!.durability_now}；ext.abilities.prepared = ${short((g.state.actors.pc!.ext.abilities as Rec).prepared)}`)
    T.same('H0', '預備後 永久的 mech_hull_bonus 仍是 5（共鳴），這一場的 mech_hull_battle = 10（整備）', [5, 10], [stat(g), battleStat(g)], 'SKILL_TREES 機師「整備」；ADR 0022 F2')

    T.head('開打、啟動（敵方一碰就倒）')
    g.startBattle(structuredClone(WEAK()))
    T.line(`- 主角的 mech_ready：${short(unitOf(g, 'pc').ext.mech_ready, 400)}`)
    toPc(g)
    const hullHook: Rec[] = []
    g.k.battle.on('hull.mount', 'probe', ({ unit, hull }: Rec) => { hullHook.push({ unit: unit.name, hp: hull.hp, turns: hull.turns, ext: unit.ext.mech_own }) })
    await T.step('mech.activate（主角）', async () => {
      const r = g.battleAct({ action: 'mech.activate' } as never)
      expect(r.status).toBe('applied')
      return r.reports
    })
    const h = unitOf(g, 'pc').hull!
    T.line(`- hull.mount 掛點收到：${short(hullHook, 400)}`)
    T.line(`- 機體 ${h.hp.now}/${h.hp.max}；ext.mech_own = ${short(unitOf(g, 'pc').ext.mech_own)}`)
    T.same('H1', '啟動時機體耐久上限 = 33 + 15 = 48', 48, h.hp.max, 'SKILL_TREES 機師「整備」；W83')
    T.same('H2', '補滿（38）的機甲帶著預備的 +10 上場：現在耐久 = 上限（機體耐久 +10 是多出來的 10 點），不是只抬上限', h.hp.max, h.hp.now, 'SKILL_TREES 機師「整備」（預備好之後下一場機體耐久 +10）；審查必修第 1 條')
    // 打倒對手：一碰就倒
    playOut(g)
    const hpAfterFight = unitOf(g, 'pc').hull?.hp.now
    T.line(`- 打完（機甲沒有挨打的版本）：機體 ${hpAfterFight}；ext.mech = ${short(unitOf(g, 'pc').ext.mech)}`)
    const fin = await T.step('finishBattle（結算與寫回）', async () => (await g.finishBattle()).reports)
    const m = mechOf(g.state, 'm1')!
    T.line(`- 戰後存檔：耐久 ${m.durability_now}、狀態 ${m.state}；hullMax（預備已用掉）= ${hullMax(g.k, g.state, m)}；預備還在嗎：${short((g.state.actors.pc!.ext.abilities as Rec).prepared)}`)
    T.line(`- 結算的敘述：${fin.map((r) => r.outcome.summary).join('｜').replace(/\s+/g, ' ').slice(0, 300)}`)
    const patch = fin.flatMap((r) => r.changes).filter((c) => c.op === 'mech.patch')
    T.line(`- 結算裡的 mech.patch：${short(patch, 400)}`)
    T.same('H3', '沒有被打到的機甲，戰後狀態是完好（耐久 38 = 戰後的滿）', 'intact', m.state, 'COMBAT_SYSTEM 9.4「戰鬥結束」；W83；審查必修第 1 條')
    T.same('H4', '沒受傷的機甲，戰後不用修（缺 0 點）', 0, Math.max(0, hullMax(g.k, g.state, m) - m.durability_now), 'CRAFTING 15.3')
    if (m.state !== 'intact') T.note(`戰後狀態 ${m.state}（耐久 ${m.durability_now}，現在的滿 ${hullMax(g.k, g.state, m)}）：寫回時用「這一場的上限 48」算 stateFor，回到車庫上限只剩 38，狀態卻停在受損、缺 0 點；受損會影響下一次啟動的持續（heavy_turns 只管重損，但畫面與估價受影響）`)

    T.head('對照：同一台機甲，沒預備整備，打一場不挨打')
    const g2 = fresh()
    effects(g2, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried' }])
    setup(g2, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: 38 } } as unknown as Change])
    g2.startBattle(structuredClone(WEAK()))
    toPc(g2)
    g2.battleAct({ action: 'mech.activate' } as never)
    const h2 = unitOf(g2, 'pc').hull!
    playOut(g2)
    await g2.finishBattle()
    const m2 = mechOf(g2.state, 'm1')!
    T.line(`- 啟動 ${h2.hp.now}/${h2.hp.max}；戰後 耐久 ${m2.durability_now}、狀態 ${m2.state}`)
    T.same('H5', '沒預備整備的對照：38/38 啟動、戰後完好', { now: 38, max: 38, state: 'intact' }, { now: h2.hp.now, max: h2.hp.max, state: m2.state }, 'W83')
  })

  it('4 帶整備、機甲被打過：預備的 +10 也算進現在耐久嗎', async () => {
    const g = fresh()
    const T = tracer(g)
    SECTIONS.push({ title: '四、整備 + 剛取得（耐久 33）的另一個樣本：mech_grant 與整備疊起來', T })
    effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried' }])
    g.commit(prep(g.k, g.state, 'pc', OVERHAUL))
    T.line(`- 剛取得（耐久 ${mechOf(g.state, 'm1')!.durability_now}）；預備整備後 hullMax = ${hullMax(g.k, g.state, mechOf(g.state, 'm1')!)}`)
    g.startBattle(structuredClone(WEAK()))
    toPc(g)
    g.battleAct({ action: 'mech.activate' } as never)
    const h = unitOf(g, 'pc').hull!
    T.line(`- 啟動：${h.hp.now}/${h.hp.max}`)
    playOut(g)
    await g.finishBattle()
    const m = mechOf(g.state, 'm1')!
    T.line(`- 戰後：耐久 ${m.durability_now}、狀態 ${m.state}`)
    T.same('H6', '帶整備啟動的機體耐久 +10 反映在現在的耐久（不只是上限）', true, h.hp.now >= 43, 'SKILL_TREES 機師「整備」')
  })

  it('5 一生：換檔、主砲、受損、寫回、週一整備費、送修、損毀、大修', async () => {
    const g = fresh()
    const T = tracer(g, () => (g.battle ? `機甲 ${Object.values(g.battle.units).filter((u) => u.hull).map((u) => `${u.name} ${u.hull!.hp.now}/${u.hull!.hp.max}`).join('、') || '（無）'}；帳戶 ${g.state.money.cred}` : `機甲 ${mechsOf(g.state).map((m) => `${m.id} ${m.durability_now}/${hullMax(g.k, g.state, m)} ${m.state}${m.overhauled ? '' : '（未大修）'}`).join('、')}；帳戶 ${g.state.money.cred}`))
    SECTIONS.push({ title: '五、一生（取得 → 戰鬥 → 寫回 → 整備費 → 送修 → 損毀 → 大修）', T })
    T.head('取得（落在身上，主砲 + 刃臂），補滿')
    await T.step('mech_grant', async () => effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried', weapons: ['mw_tw6_cannon', 'mw_tw6_arm'] }]))
    await T.step('補滿到 38（設定）', async () => setup(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: 38, state: 'intact' } } as unknown as Change]))
    const since = mechOf(g.state, 'm1')!.since

    // ---- 戰鬥 1：換檔、主砲、挨打 ----
    T.head('戰鬥 1：兩個會打機體的精英（啟動、換檔、主砲充能與齊射、挨打）')
    g.startBattle(structuredClone(HITTER(1)))
    const hits: Rec[] = []
    g.k.battle.on('hull.hit', 'probe', ({ unit, amount, type, by }: Rec) => { hits.push({ unit: unit.name, amount, type, by: by?.name, hull: unit.hull?.hp.now, load: unit.load.now }) })
    const act = async (name: string, input: Rec): Promise<boolean> => {
      let ok = true
      const mark = T.lines.length
      let why: string[] = []
      await T.step(name, () => {
        const r = g.battleAct(input as never)
        if (r.status !== 'applied') { ok = false; why = r.reasons ?? []; return [] }
        return r.reports
      })
      if (!ok) { T.lines.splice(mark); T.lines.push(`### ${name}`, '', `- 被擋：${why.join('；')}`, '') }
      return ok
    }
    toPc(g)
    expect(await act('mech.activate', { action: 'mech.activate' })).toBe(true)
    const pc = () => unitOf(g, 'pc')
    T.line(`- 啟動後：機體 ${short({ hp: pc().hull!.hp, armor: pc().hull!.armor, backlash: pc().hull!.backlash, turns: pc().hull!.turns })}；武器 ${pc().weapons.map((w) => `${w.name}[${w.traits.join('/')}]`).join('、')}`)
    T.same('L1', '主砲（掛在機甲上的 charge 武器）帶進戰鬥', true, pc().weapons.some((w) => w.traits.includes('charge')), 'COMBAT_SYSTEM 9.4「主砲」；mech_grant weapons 欄')
    const shifted = await act('mech.shift 到淺檔', { action: 'mech.shift', pick: { gear: 'shallow' } })
    T.line(`- 淺檔：${shifted ? `回灌 ${pc().hull!.backlash}` : '被擋'}`)
    if (shifted) {
      // 回灌 10%：淺檔的進階動作（主砲）灰掉，換回標準才能充能
      await act('mech.shift 同回合再換（預期被擋）', { action: 'mech.shift', pick: { gear: 'standard' } })
    }
    // 下一輪回到自己的回合：換標準檔、充能
    await act('end_turn', { action: 'end_turn' })
    toPc(g)
    await act('mech.shift 回標準檔', { action: 'mech.shift', pick: { gear: 'standard' } })
    const opt = g.battleOptions()!.actions.find((a) => a.id === 'mech.charge')
    T.line(`- 戰術選單的 mech.charge：${short({ cost: opt?.cost, blocks: opt?.blocks, picks: opt?.picks })}`)
    const charged = await act('mech.charge（標出對面第 1、2 格）', { action: 'mech.charge', pick: { cells: 1 } })
    if (charged) {
      await act('end_turn', { action: 'end_turn' })
      toPc(g)
      await act('mech.fire（主砲齊射）', { action: 'mech.fire' })
    }
    // 讓精英打幾下：結束回合直到機體掉血、或戰鬥結束
    for (let i = 0; i < 12 && g.battle && !g.battle.result && hits.length === 0; i++) {
      toPc(g)
      if (g.battle && !g.battle.result) g.battleAct({ action: 'end_turn' } as never)
    }
    T.line(`- hull.hit 掛點收到的挨打：${short(hits, 600)}`)
    for (let i = 0; i < 60 && g.battle && !g.battle.result; i++) {
      const r = g.battleNext({ anyone: true })
      if (r.status !== 'applied') break
    }
    const hullEnd = pc().hull?.hp.now
    T.line(`- 打完時：機體 ${hullEnd ?? '（沒有機體，已下來）'}；ext.mech = ${short(pc().ext.mech)}；結果 ${short(g.battle?.result)}`)
    const leftBefore = Number((pc().ext.mech as Rec | undefined)?.left ?? -1)
    const fin = await T.step('finishBattle（寫回）', async () => (await g.finishBattle()).reports)
    const m = mechOf(g.state, 'm1')!
    T.line(`- 戰後存檔：耐久 ${m.durability_now}、狀態 ${m.state}、broken ${short(m.broken)}、overhauled ${m.overhauled}`)
    T.line(`- 敘述：${fin.map((r) => r.outcome.summary).join('｜').replace(/\s+/g, ' ').slice(0, 260)}`)
    const expectState = (d: number, max: number): string => (d <= 0 ? 'wrecked' : d >= max ? 'intact' : d * 2 < max ? 'heavy' : 'damaged')
    T.same('L2', '寫回的狀態照耐久與上限（38）算', expectState(m.durability_now, 38), m.state, 'CRAFTING 15.1 表；W83')
    T.same('L3', '寫回的耐久 = 下來時機體剩的（沒有預備加成的場次）', m.durability_now, Math.max(0, leftBefore), 'M6-mech-own 6')

    // ---- 週一整備費 ----
    T.head('週一整備費（since 是第 6 天；W84 第一個週一不收，第二個起收）')
    T.line(`- 現在第 ${g.state.time.day} 天 ${g.state.time.hour} 點；since = ${since}（總分鐘，約第 ${Math.floor(since / 1440)} 天）；帳戶 ${g.state.money.cred}`)
    for (const week of [1, 2]) T.line(`- upkeepLines(第 ${week} 週)：${short(upkeepLines(g.k, g.state, week).map((l) => ({ id: l.id, name: l.name, amount: l.amount })), 300)}`)
    const week1 = await T.step('過第一個週一（第 7 天 07:00）', async () => passUntil(g, { day: 7, hour: 7 }))
    T.line(`- 第一個週一之後：欠 ${mechOf(g.state, 'm1')!.upkeep_owed} 週；帳戶 ${g.state.money.cred}；帳單的行 ${short(week1.flatMap((r) => r.changes).filter((c: Rec) => JSON.stringify(c).includes('upkeep')), 300)}`)
    const cred0 = g.state.money.cred
    await T.step('過第二個週一（第 14 天 07:00）', async () => passUntil(g, { day: 14, hour: 7 }))
    T.line(`- 第二個週一之後：欠 ${mechOf(g.state, 'm1')!.upkeep_owed} 週；帳戶 ${cred0} → ${g.state.money.cred}`)
    T.same('L4', '第一個週一不收（W84）：欠費 0', 0, mechOf(g.state, 'm1')!.upkeep_owed === 0 ? 0 : 1, 'W84')
    T.same('L5', '第二個週一收 I 級每週 63', 63, cred0 - g.state.money.cred, 'CRAFTING 15.2 表（I 級 63）')

    // ---- 送修 ----
    T.head('送修（修車廠 F2）')
    standAt(g, M6_BLOCKS.garage, 'F2')
    setup(g, [{ op: 'item', id: 'pl_tw6_1', qty: 6 } as unknown as Change, { op: 'item', id: 'ac_tw6_1', qty: 2 } as unknown as Change, { op: 'item', id: 'pw_tw6_1', qty: 2 } as unknown as Change, { op: 'item', id: 'nr_tw6_1', qty: 2 } as unknown as Change], '探針設定：給板材與零件')
    const mm = mechOf(g.state, 'm1')!
    T.line(`- 修之前：耐久 ${mm.durability_now}/${hullMax(g.k, g.state, mm)}、${mm.state}`)
    if (mm.durability_now < hullMax(g.k, g.state, mm)) {
      const q = repairQuote(g.k, g.state, 'm1')!
      T.line(`- 估價：缺 ${q.missing} 點；送修 ${short(q.shop, 400)}`)
      await T.step('repairDraft（送修，修到滿）', async () => g.commit(repairDraft(g.k, g.state, { id: 'm1', service: 'shop' })))
      const after = mechOf(g.state, 'm1')!
      T.line(`- 修完：耐久 ${after.durability_now}、狀態 ${after.state}`)
      T.same('L6', '修到滿：耐久 = hullMax、完好', { dur: hullMax(g.k, g.state, after), state: 'intact' }, { dur: after.durability_now, state: after.state }, 'CRAFTING 15.3；W83')
    } else T.note('這次戰鬥沒有打壞機甲，送修的樣本沒取到')

    // ---- 戰鬥 2：打到損毀 ----
    T.head('戰鬥 2：被打到損毀（為了確定打得到，啟動後把機體耐久設成 1，記在紀錄裡）')
    setup(g, [{ op: 'mech.patch', id: 'm1', patch: { where: 'carried' } } as unknown as Change])
    g.startBattle(structuredClone(HITTER(1)))
    toPc(g)
    await act('mech.activate', { action: 'mech.activate' })
    unitOf(g, 'pc').hull!.hp.now = 1
    unitOf(g, 'pc').hull!.turns = 99
    T.line('- （探針直接把 hull.hp.now 設成 1、持續設成 99 回合，免得先因時間到而下來）')
    const ends: Rec[] = []
    g.k.battle.on('hull.end', 'probe', ({ unit, why, hull }: Rec) => { ends.push({ unit: unit.name, why, left: hull.hp.now, load: unit.load.now, hp: unit.hp.now, mech: unit.ext.mech }) })
    {
      const run = new BattleRun(g.k, g.state, g.battle!)
      const foe = Object.values(g.battle!.units).find((x) => x.side === 'foe')!
      run.damage(unitOf(g, 'pc'), 60, 'physical', foe)
      T.line('- （探針用核心的 BattleRun.damage 對機體打 60 點物理傷害，在敵方回合之外直接打）')
    }
    T.line(`- hull.end 掛點：${short(ends, 500)}`)
    if (g.battle && !g.battle.result) playOut(g)
    await T.step('finishBattle（損毀的寫回）', async () => (await g.finishBattle()).reports)
    const w = mechOf(g.state, 'm1')!
    T.line(`- 戰後存檔：${short({ dur: w.durability_now, state: w.state, overhauled: w.overhauled, broken: w.broken, mounts: w.mounts.weapons })}`)
    if (w.state === 'wrecked') {
      T.same('L7', '損毀：overhauled=false、記壞一件武器', { overhauled: false, broken: 1 }, { overhauled: w.overhauled, broken: w.broken.length }, 'CRAFTING 15.1／15.3')
      const v = (ownView(g.k, g.state) as Rec[])[0]!
      T.line(`- ownView：${(v.checks as Rec[]).map((c) => `${c.key}${c.ok ? '✓' : `✗（${c.reason}）`}`).join(' ')}；ready=${v.ready}`)
      // 下一場不帶進戰鬥
      g.startBattle(structuredClone(WEAK()))
      T.line(`- 損毀後的下一場：mech_ready = ${short(unitOf(g, 'pc').ext.mech_ready)}`)
      T.same('L8', '損毀、沒大修的機甲不帶進戰鬥', undefined, unitOf(g, 'pc').ext.mech_ready, 'CRAFTING 15.1「損毀：啟動不了，要大修」')
      playOut(g)
      await g.finishBattle()
      // ---- 大修 ----
      T.head('大修')
      standAt(g, M6_BLOCKS.garage, 'F2')
      const oq = overhaulQuote(g.k, g.state, 'm1')!
      T.line(`- 大修估價：${short({ shop: oq.shop, self: { block: oq.self.block } }, 600)}`)
      await T.step('overhaulDraft（送修）', async () => g.commit(overhaulDraft(g.k, g.state, { id: 'm1', service: 'shop' })))
      const o = mechOf(g.state, 'm1')!
      T.line(`- 大修後：${short({ dur: o.durability_now, state: o.state, overhauled: o.overhauled, broken: o.broken, mounts: o.mounts.weapons })}`)
      T.same('L9', '大修之後 overhauled=true、不再是損毀、壞的武器補回', { overhauled: true, wrecked: false, broken: 0 }, { overhauled: o.overhauled, wrecked: o.state === 'wrecked', broken: o.broken.length }, 'CRAFTING 15.3')
      T.same('L10', '大修之後耐久滿（= hullMax）', hullMax(g.k, g.state, o), o.durability_now, 'CRAFTING 15.3')
    } else T.note(`戰鬥 2 沒有打到損毀（state=${w.state}），大修沒有樣本`)
    expect(toMinutes(g.state.time)).toBeGreaterThan(since)
  })

  // ---- 已確認的 bug 的重現（M6 收尾修正批・乙已修，都是 it）----

  // B110：整備（預備 +10）只抬機體耐久上限，現在耐久不加；沒受傷的機甲戰後被寫成「受損」（審查必修第 1 條）
  it('B110：帶整備上場的機甲，機體耐久 +10 要加在現在耐久上；沒挨打的戰後是完好', async () => {
    const g = fresh()
    effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried' }])
    setup(g, [{ op: 'mech.patch', id: 'm1', patch: { durability_now: 38 } } as unknown as Change])
    g.commit(prep(g.k, g.state, 'pc', OVERHAUL))
    g.startBattle(structuredClone(WEAK()))
    toPc(g)
    g.battleAct({ action: 'mech.activate' } as never)
    const h = unitOf(g, 'pc').hull!
    expect(h.hp).toEqual({ now: 48, max: 48 })
    playOut(g)
    await g.finishBattle()
    expect(mechOf(g.state, 'm1')!.state).toBe('intact')
  })

  // B111：mech_grant 給的新機甲耐久是骨架的耐久，不含技能加值；狀態卻寫完好（審查應修第 9 條）
  it('B111：mech_grant 的新機甲耐久 = hullMax（共鳴 +5 時 38，不是 33）', async () => {
    const g = fresh()
    effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'carried' }])
    const m = mechOf(g.state, 'm1')!
    expect(m.durability_now).toBe(hullMax(g.k, g.state, m))
  })

  // B112：mech_strip 不看機甲在不在身邊（審查應修第 5 條）
  it('B112：mech_strip 不拆放在整備坑、車庫、車上的機甲', async () => {
    for (const where of ['yard', 'garage', 'vehicle'] as const) {
      const g = fresh()
      effects(g, [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where }])
      const r = g.k.effects.resolve([{ kind: 'mech_strip' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.changes, `where=${where}`).toEqual([])
    }
  })

  void observed
})
