// 探針：機甲（己方）——一具機甲從啟動、換檔、挨打、回灌、持續與時間到、手動解除、損毀、戰後寫回，到整備費與修理估價的每一份報告與掛鉤。
// 規格：COMBAT_SYSTEM 9.3、9.4；CORE_RULES 5；CRAFTING 15.1～15.5；ITEMS 14.1；dev/work/M6-mech*.md。
// 情境：M6_SETUPS.mech_own（第 13 天星期日；主角、喬、路人各一具 I 級標準機背著；主角學會編隊；站在車庫街；帳戶 50,000），固定種子 6、AI 關閉。
// 五段：
//   1 登錄表與帶法　2 一場三人對兩個精英：啟動、名額、換檔、挨打、手動解除、損毀、寫回
//   3 直接對機體打各種傷害（複製一份戰鬥，用核心的 run.damage 打；不動真的狀態）　4 持續到時間到　5 整備費與修理（CRAFTING 15.2～15.5）
// 要輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/mech.probe.test.ts

import { writeFileSync } from 'node:fs'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { BattleSetup, BattleUnit, Change, Report } from '../../src'
import { BattleRun, clone } from '../../src'
import { hullMax, mechOf, mechView, mechsOf, ownView, repairQuote, upkeepLines } from '../../src/features/mech'
import type { Game } from '../../src/shell/game'
import { M6_BLOCKS, M6_PILOTS, M6_SETUPS, MECH_OWN_BATTLE, enemyUnit, m6World, observed, passUntil, playOut, standAt, summarize } from '../../src/testkit'
import { raw } from '../helpers/battle'
import { short, tracer } from './trace'
import type { Tracer } from './trace'

vi.setConfig({ testTimeout: 180_000 })
type Rec = Record<string, any>

/** 探針裡的單位一定有生命與感載（機師）。 */
type PU = BattleUnit & { hp: { now: number; max: number }; load: { now: number; max: number } }
const turnOf = (g: Game): PU => g.battle!.units[g.battle!.order[g.battle!.turn]!]! as PU
const unitOf = (g: Game, actor: string): PU => Object.values(g.battle!.units).find((u) => u.actor === actor)! as PU
const SECTIONS: Array<{ title: string; T: Tracer }> = []

/** 例行的步驟（敵方、同伴的一步）只記一行；不變式照樣檢查。重要的步驟用 T.step 全記。 */
async function quiet(g: Game, T: Tracer, name: string, fn: () => Report[]): Promise<Report[]> {
  const { result, events, violations } = await observed(g, fn)
  expect(violations, `${name} 的不變式`).toEqual([])
  const hooks = new Map<string, number>()
  for (const e of events) if (e.type === 'hook.call') { const h = (e.data as Rec).hook as string; hooks.set(h, (hooks.get(h) ?? 0) + 1) }
  T.line(`- ${name}：${result.map((r) => `${r.action}/${r.outcome.result}（changes ${r.changes.map((c) => c.op).join('、') || '無'}）`).join('；') || '（無報告）'}；掛鉤 ${[...hooks].map(([h, n]) => `${h}×${n}`).join('、') || '無'}`)
  return result
}

/** 三位機師對兩個自帶單位的精英（步槍）；乙的傷害加五成，打得動機體。 */
const BATTLE: BattleSetup = {
  mode: 'meat', grade: 1, cover: 'medium',
  allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: M6_PILOTS.joe }, { from: 'actor', id: M6_PILOTS.third }] as never,
  foes: [raw(enemyUnit('elite', 1, { name: '精英甲', weapon: 'rifle' })), raw(enemyUnit('elite', 1, { name: '精英乙', weapon: 'rifle', dmgMult: { hp: 1.5, load: 1 } }))] as never,
  origin: { escapable: true, place: '車庫街' },
} as BattleSetup

/** 喬的機甲被打到損毀的那一步：打之前與之後的快照（每一個例行步驟都看，不管在哪一段走的）。 */
let JOE_BREAK: Rec | null = null
const stepOk = (g: Game): Report[] => {
  const find = (): PU | undefined => (g.battle ? (Object.values(g.battle.units).find((u) => u.actor === M6_PILOTS.joe) as PU | undefined) : undefined)
  const j = find()
  const before = j ? { hull: j.hull?.hp.now, hp: j.hp.now, load: j.load.now, backlash: j.hull?.backlash } : null
  const r = g.battleNext({ anyone: true })
  if (r.status !== 'applied') throw new Error((r.reasons ?? []).join(' '))
  const j2 = find()
  if (!JOE_BREAK && before && before.hull !== undefined && j2 && !j2.hull && (j2.ext.mech as Rec)?.left === 0) JOE_BREAK = { before, after: { hp: j2.hp.now, load: j2.load.now, mech: structuredClone(j2.ext.mech) }, hit: undefined }
  return r.reports
}

afterAll(() => {
  const out = process.env.PROBE_OUT
  if (!out) return
  const L: string[] = ['# 探針紀錄：機甲（己方）（2026-12-03）', '', '腳本：`engine/tests/probe/mech.probe.test.ts`。情境：`M6_SETUPS.mech_own`（第 13 天星期日；主角、喬、路人各一具 I 級標準機〔`mf_tw6_std_1`，耐久 33，背著〕；主角學會編隊；站在車庫街；帳戶 50,000；種子 6、AI 關閉）。', '規格：COMBAT_SYSTEM 9.3、9.4；CORE_RULES 5；CRAFTING 15.1～15.5；ITEMS 14.1；dev/work/M6-mech.md、M6-mech-own.md、M6-mech-garage.md。', '', '這一輪探針涵蓋：登錄表與帶法、啟動（數值逐項）、名額、換檔、挨打與回灌、手動解除、損毀、戰後寫回、持續與時間到、各種傷害類型對機體、損毀之後的下一場、五項檢查的灰掉原因、每週整備費、欠費上限、修理估價（含 CRAFTING 15.5 的野馬例子）。', '**沒有涵蓋（由 mech 單元測試與冒煙 `m6-mech` 覆蓋，這一輪沒有追報告）**：部位（arm／leg／sensor／link）、主砲充能與齊射、開艙與停機（機師過載）、副駕、載具上的機甲、臨檢沒收與戰敗拆走、大修／換裝／升級／換骨架／緊急處理、備援路線。', '']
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

describe('探針：機甲（己方）', () => {
  it('1 登錄表與帶法', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 6 })
    const k = g.k
    const T = tracer(g)
    SECTIONS.push({ title: '一、登錄表與帶法', T })
    T.head('登錄表與掛鉤（探針開之前的實際內容）')
    const reg = k.battle as unknown as { actions: Map<string, { owner: string; id: string }>; hooks: Map<string, Array<{ owner: string }>>; mods: Array<{ owner: string }>; ends: Array<{ owner: string }> }
    T.line(`- 戰鬥行動（owner = mech）：${[...reg.actions.values()].filter((a) => a.owner === 'mech').map((a) => a.id).join('、')}`)
    T.line(`- 戰鬥掛點（mech 有掛的）：${[...reg.hooks].filter(([, l]) => l.some((h) => h.owner === 'mech')).map(([n, l]) => `${n}（${l.filter((h) => h.owner === 'mech').length} 個 mech／共 ${l.length}）`).join('、')}`)
    T.line(`- 戰鬥修正：${reg.mods.filter((m) => m.owner === 'mech').length} 個（owner mech）；戰後處理（onEnd）有 mech：${reg.ends.some((e) => e.owner === 'mech')}`)
    for (const h of ['gear.slots_taken', 'scan.carried', 'defeat.gear', 'bill.collect', 'bill.settled', 'rest.done']) T.line(`- 掛鉤 ${h}：${k.hooks.owners(h as never).join('、') || '（沒有人）'}`)
    for (const kind of ['mech_frame', 'mech_weapon', 'mech_rule']) T.line(`- 內容種類 ${kind}：${k.content.list(kind).length} 筆`)

    T.head('開打前的存檔與五項檢查')
    T.line(`- 存檔裡的機甲：${short(mechsOf(g.state).map((m) => ({ id: m.id, pilot: m.pilot, where: m.where, dur: m.durability_now, state: m.state, since: m.since })), 400)}`)
    for (const v of ownView(k, g.state) as Rec[]) T.line(`  - ${v.id}：${(v.checks as Rec[]).map((c) => `${c.key}${c.ok ? '✓' : `✗（${c.reason}）`}`).join(' ')}`)
    T.same('V1', 'ownView 三具的五項都成立', 15, (ownView(k, g.state) as Rec[]).flatMap((v) => v.checks as Rec[]).filter((c) => c.ok).length, 'COMBAT_SYSTEM 9.4「能不能啟動」；M6-mech-own 10')

    T.head('帶法：背著的機甲佔主武器格（COMBAT 9.3；ITEMS 14.1）')
    const slots = k.hooks.run('gear.slots_taken' as never, { state: g.state, actor: 'pc' } as never) as Array<{ result: unknown }>
    const scan = k.hooks.run('scan.carried' as never, { state: g.state, actor: 'pc', faction: 'f_corp' } as never) as Array<{ result: unknown }>
    T.line(`- gear.slots_taken 回傳：${short(slots, 300)}`)
    T.line(`- scan.carried 回傳（掛著武器）：${short(scan, 400)}`)
    T.same('N1', '背著機甲佔一格、大小 4', 4, (slots[0]?.result as Rec[] | undefined)?.[0]?.size, 'COMBAT_SYSTEM 9.3 帶法；M6-mech-own 要做的 4')
    T.note(`背著的機甲在 gear.slots_taken 回的格名是「${(slots[0]?.result as Rec[] | undefined)?.[0]?.slot}」（M6-mech-own 工單寫 primary）；格名要和 gear 的主武器格 id 對得上，這一支探針沒有穿主武器來驗`)
    T.same('N2', '臨檢一定掃得到（違禁）', true, scan.length > 0, 'COMBAT_SYSTEM 9.3「藏不住，臨檢一定掃得到」')
    T.same('N3', '掛著武器的機甲是違禁（banned）', 'banned', (scan[0]?.result as Rec[] | undefined)?.[0]?.legal, 'ITEMS 14.1 合法性；M6-mech-own 5')
  })

  it('2 一場三人對兩個精英：啟動、名額、換檔、挨打、手動解除、損毀、寫回', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 6 })
    const k = g.k
    const T = tracer(g, () => (g.battle ? `機甲 ${Object.values(g.battle.units).filter((u) => u.hull).map((u) => `${u.name} ${u.hull!.hp.now}/${u.hull!.hp.max}`).join('、') || '（無）'}` : '戰鬥外'))
    SECTIONS.push({ title: '二、一場戰鬥（三位機師對兩個精英）', T })

    g.startBattle(structuredClone(BATTLE))
    T.head('開打')
    T.line(`- 順序：${g.battle!.order.map((id) => `${id}:${g.battle!.units[id]!.name}`).join('、')}`)
    T.line(`- 三位的 mech_ready：${['a1', 'a2', 'a3'].map((id) => short(g.battle!.units[id]!.ext.mech_ready, 220)).join(' ｜ ')}`)
    T.line('- 例行的一步（敵方、同伴的）只記一行；重要的步驟記完整的 changes、拍、掛鉤與事件順序')

    const until = async (actor: string, label: string): Promise<PU | null> => {
      for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
        const u = turnOf(g)
        if (u.actor === actor) return u
        await quiet(g, T, `${label}：${u.name} 的一步`, () => stepOk(g))
      }
      return null
    }
    const act = async (name: string, input: Rec, expectRefused?: string): Promise<{ ok: boolean; reasons: string[] }> => {
      let refused: string[] | null = null
      const mark = T.lines.length
      await T.step(name, () => {
        const r = g.battleAct(input as never)
        if (r.status === 'refused') { refused = r.reasons ?? []; return [] }
        return r.reports
      })
      if (refused !== null) {
        T.lines.splice(mark)
        T.lines.push(`### ${name}`, '', `- 被擋（refused）：${(refused as string[]).join('；')}`, '')
        if (expectRefused !== undefined && !(refused as string[]).includes(expectRefused)) T.mismatch('原因', `${name}：被擋的原因 ${short(refused)} 不是規格的「${expectRefused}」`)
        return { ok: false, reasons: refused }
      }
      return { ok: true, reasons: [] }
    }

    // ---- 主角啟動 ----
    const pc0 = await until('pc', '開場')
    expect(pc0).not.toBeNull()
    T.head('主角啟動（9.3「花 3 點行動點，每場一次」）')
    const act0 = g.battleOptions()!.actions.find((a) => a.id === 'mech.activate')
    T.line(`- 戰術選單裡的 mech.activate：${short({ cost: act0?.cost, blocks: act0?.blocks, group: act0?.group }, 300)}`)
    const apBefore = unitOf(g, 'pc').ap.now
    const armorBefore = unitOf(g, 'pc').armor
    const loadBefore = unitOf(g, 'pc').load.now
    await act('mech.activate（主角）', { action: 'mech.activate' })
    const pc = unitOf(g, 'pc')
    const h = pc.hull!
    T.line(`- 機體：${short({ name: h.name, hp: h.hp, armor: h.armor, backlash: h.backlash, turns: h.turns, ap: h.ap, tags: h.tags, links: h.links, owner: h.owner, ext: h.ext }, 500)}`)
    T.line(`- 單位：${short({ ap: pc.ap, armor: pc.armor, weapons: pc.weapons.map((w) => `${w.name}[${w.class},${w.dice}d,${w.range.join('-')}]`), mech: pc.ext.mech }, 600)}`)
    T.same('A1', '花 3 點行動點', 3, apBefore - pc.ap.now, 'COMBAT_SYSTEM 9.3 啟動')
    T.same('A2', '機體耐久 I 級 33', 33, h.hp.max, 'COMBAT_SYSTEM 9.3 表（I 33）')
    T.same('A3', '護甲 +4（機師護甲 + 加值，上限 8）', Math.min(4, 8 - armorBefore), h.armor, 'COMBAT_SYSTEM 9.3 表、9.4「受擊」')
    T.same('A4', '持續 2＋同步（同步 3）= 5 回合', 5, h.turns, 'COMBAT_SYSTEM 9.3 啟動')
    T.same('A5', '每回合多回 2 點行動點', 2, h.ap, 'COMBAT_SYSTEM 9.3 表（行動點）')
    T.same('A6', '標準檔回灌 20%', 0.2, h.backlash, 'COMBAT_SYSTEM 9.3 表（回灌）')
    T.same('A7', '機甲算 2 台連結量', 2, h.links, 'COMBAT_SYSTEM 9.3「和無人機一起用」')
    T.same('A8', '武器換成機甲的武器', ['雙聯機槍', '刃臂（標準機）'], pc.weapons.map((w) => w.name), 'COMBAT_SYSTEM 9.3 表（武器）；M6-mech 1')
    T.same('A9', '啟動不改機師自己的感載', loadBefore, pc.load.now, 'COMBAT_SYSTEM 9.3（回灌才改感載）')
    T.same('A10', '機體耐久上限 = 骨架耐久（無板材、無欠費）', 33, hullMax(k, g.state, mechOf(g.state, 'm1')!), 'CRAFTING 15.1；M6-mech 1（掛上）')

    T.head('同一場第二次啟動（9.3「每場戰鬥一次」）')
    const again = await act('mech.activate（主角第二次，同一回合）', { action: 'mech.activate' })
    T.same('A11', '第二次被擋', false, again.ok, 'COMBAT_SYSTEM 9.3 啟動')

    // ---- 換檔 ----
    T.head('換檔（CORE_RULES 5；9.4「回灌」）')
    const viewOf = (id: string) => mechView(new BattleRun(g.k, g.state, g.battle!) as never, id)
    T.line(`- mechView.gears：${short(viewOf(pc.id)?.gears.map((x) => ({ id: x.id, check: x.check, pct: x.backlash_pct, blocks: x.blocks })), 700)}`)
    const deep = await act('mech.shift 到深檔（主角同步 3、敏感度 30）', { action: 'mech.shift', pick: { gear: 'deep' } })
    T.line(`- 深檔：${deep.ok ? '換成了' : `被擋：${deep.reasons.join('；')}`}；主角橋的敏感度 ${(g.state.actors.pc as Rec).ext?.bridge?.sensitivity}（CORE_RULES 5：深要同步 3、敏感度 40）`)
    T.same('B0', '敏感度 30 開不了深檔（要 40）', false, deep.ok, 'CORE_RULES 5「深要敏感度 40」')
    await act('mech.shift 到淺檔', { action: 'mech.shift', pick: { gear: 'shallow' } })
    T.same('B1', '淺檔回灌 10%（×0.5）', 0.1, unitOf(g, 'pc').hull!.backlash, 'COMBAT_SYSTEM 9.3 表；CORE_RULES 5')
    const second = await act('mech.shift 同一回合第二次', { action: 'mech.shift', pick: { gear: 'standard' } })
    T.same('B2', '同一回合第二次換檔被擋', false, second.ok, 'COMBAT_SYSTEM 9.4「機師換檔…每回合一次」')
    T.same('B3', '淺檔：機甲的進階動作灰掉', true, typeof viewOf(pc.id)?.advanced_block === 'string', 'COMBAT_SYSTEM 9.4「回灌」列')
    T.line(`- 淺檔的 advanced_block：${short(viewOf(pc.id)?.advanced_block)}`)

    // ---- 挨打 ----
    T.head('挨打：傷害先打機體、回灌進感載、不擲重創、溢出不打機師（9.4「受擊」）')
    const hitLog: Rec[] = []
    k.battle.on('hull.hit', 'probe', ({ unit, amount, type, by, crit, part }: Rec) => { hitLog.push({ unit: unit.name, amount, type, by: by?.name, crit, part, hull: unit.hull?.hp.now, hp: unit.hp.now, load: unit.load.now }) })
    const ends: Rec[] = []
    k.battle.on('hull.end', 'probe', ({ unit, why, hull }: Rec) => { ends.push({ unit: unit.name, why, left: hull.hp.now, hp: unit.hp.now, load: unit.load.now, mech: unit.ext.mech }) })
    const pcPre = { hull: unitOf(g, 'pc').hull!.hp.now, hp: unitOf(g, 'pc').hp.now, load: unitOf(g, 'pc').load.now }
    await act('主角結束回合', { action: 'end_turn' })
    for (let i = 0; i < 12 && !hitLog.some((x) => x.unit === unitOf(g, 'pc').name) && g.battle && !g.battle.result; i++) await quiet(g, T, `敵方與同伴一步（${turnOf(g).name}）`, () => stepOk(g))
    const pcAfter = unitOf(g, 'pc')
    if (!pcAfter.hull) { console.log('HITLOG', JSON.stringify(hitLog), JSON.stringify(ends), JSON.stringify(pcAfter.ext.mech)) }
    expect(pcAfter.hull, '主角的機體還在（探針的假設：被打一次不會毀）').toBeDefined()
    T.line(`- hull.hit 掛點收到（含當下的快照）：${short(hitLog, 500)}`)
    T.line(`- 機體 ${pcPre.hull} → ${pcAfter.hull!.hp.now}；機師生命 ${pcPre.hp} → ${pcAfter.hp.now}；感載 ${pcPre.load} → ${pcAfter.load.now}；傷勢 ${short(pcAfter.wounds, 100)}`)
    const lost = pcPre.hull - pcAfter.hull!.hp.now
    if (lost > 0) {
      T.same('C1', '機師的生命沒有被打到（機體吸收）', pcPre.hp, pcAfter.hp.now, 'COMBAT_SYSTEM 9.4「受擊」')
      T.same('C2', '感載增加 = 機體掉的點 × 回灌比例（淺檔 10%）', Math.round(lost * 0.1), pcAfter.load.now - pcPre.load, 'COMBAT_SYSTEM 9.3 表；進位規格未寫（四捨五入只是參考）')
      T.same('C3', '打在機體上不擲重創（機師沒有新傷勢）', {}, pcAfter.wounds, 'COMBAT_SYSTEM 9.4「打在機體上的一擊不擲重創」')
    } else T.note('這一輪敵方沒有打中主角的機體（C1～C3 沒有取到樣本）')
    T.line(`- 主角的機體持續：${pcAfter.hull!.turns}（啟動 5、結束一個回合之後）`)

    // ---- 名額 ----
    T.head('名額：同場兩具（9.4「同時啟動的己方機甲最多兩具」）')
    const joe = await until(M6_PILOTS.joe, '等喬')
    expect(joe).not.toBeNull()
    await act('mech.activate（喬）', { action: 'mech.activate' })
    T.same('D1', '喬（副職 3 階）的 I 級機甲也啟動了', true, !!unitOf(g, M6_PILOTS.joe).hull, 'COMBAT_SYSTEM 9.4「夥伴機師也開自己的機甲」')
    const third = await until(M6_PILOTS.third, '等路人')
    expect(third).not.toBeNull()
    const blockedThird = await act('mech.activate（路人，第三具）', { action: 'mech.activate' }, '場上已有兩具己方機甲。')
    T.same('D2', '第三具被擋', false, blockedThird.ok, 'COMBAT_SYSTEM 9.4「第三位機師的啟動鈕灰掉」')

    // ---- 手動解除 ----
    T.head('手動解除（9.4「自己解除」：1 點、不算損毀、這一場不能再啟動）')
    const pc2 = await until('pc', '等主角（解除）')
    expect(pc2).not.toBeNull()
    const pre = { ap: unitOf(g, 'pc').ap.now, load: unitOf(g, 'pc').load.now, hull: unitOf(g, 'pc').hull?.hp.now }
    T.line(`- 解除前：機體 ${pre.hull}、持續 ${unitOf(g, 'pc').hull?.turns}、行動點 ${pre.ap}、檔位 ${(unitOf(g, 'pc').ext.mech as Rec).gear}`)
    await act('mech.release（主角）', { action: 'mech.release' })
    const pcR = unitOf(g, 'pc')
    T.line(`- 解除後：hull=${short(pcR.hull)}；ext.mech=${short(pcR.ext.mech)}；武器 ${pcR.weapons.map((w) => w.name).join('、') || '（空手）'}；感載 ${pre.load} → ${pcR.load.now}`)
    T.same('E1', '解除後機體拿掉', undefined, pcR.hull, 'COMBAT_SYSTEM 9.4「怎麼下來」')
    T.same('E2', '花 1 點行動點', 1, pre.ap - pcR.ap.now, 'COMBAT_SYSTEM 9.4「自己解除」')
    T.same('E3', '不算損毀：感載沒有 +15', pre.load, pcR.load.now, 'COMBAT_SYSTEM 9.4「自己解除…不算損毀」')
    T.same('E4', '記下剩下的耐久（保留）', pre.hull, (pcR.ext.mech as Rec)?.left, 'COMBAT_SYSTEM 9.4「剩的耐久保留」')
    T.same('E5', '解除後武器換回機師自己的：背著機甲沒有主武器，只剩徒手', ['空手'], pcR.weapons.map((w) => w.name), 'COMBAT_SYSTEM 9.3 帶法「背著機甲的人沒有主武器」')
    const reAct = await act('mech.activate（主角，解除之後）', { action: 'mech.activate' })
    T.same('E6', '這一場不能再啟動', false, reAct.ok, 'COMBAT_SYSTEM 9.4「這一場不能再啟動」')

    T.head('名額釋放（9.4「一具解除或損毀後名額釋放」）')
    const third2 = await until(M6_PILOTS.third, '等路人（名額釋放後）')
    if (third2) {
      const freed = await act('mech.activate（路人，主角解除之後）', { action: 'mech.activate' })
      T.same('D3', '主角解除之後，路人可以啟動（場上只剩喬一具）', true, freed.ok, 'COMBAT_SYSTEM 9.4「一具解除或損毀後名額釋放」')
    } else T.note('主角解除之後沒有再輪到路人（戰鬥先結束了），D3 沒有取到樣本')

    // ---- 損毀 ----
    T.head('損毀（9.4「機體歸零」：感載 +15、掛點武器壞一件、溢出不打機師）')
    for (let i = 0; i < 400 && g.battle && !g.battle.result && !JOE_BREAK; i++) await quiet(g, T, `一步（${turnOf(g).name}）`, () => stepOk(g))
    T.line(`- hull.end 掛點收到：${short(ends, 600)}`)
    if (JOE_BREAK) {
      const s = JOE_BREAK
      T.line(`- 喬的損毀：打之前 ${short(s.before)}；之後 ${short(s.after)}；最後一次 hull.hit ${short(hitLog.filter((x) => x.unit === '喬').slice(-1)[0])}`)
      T.same('F1', '損毀：感載至少 +15（另加最後吃下的那一點回灌）', true, s.after.load - s.before.load >= 15, 'COMBAT_SYSTEM 9.3「感載 +15」')
      T.same('F2', '掛點武器壞一件', true, typeof s.after.mech.broke === 'string', 'COMBAT_SYSTEM 9.4「掛點的武器隨機壞一件」')
      T.same('F3', '溢出不打機師（生命沒掉）', s.before.hp, s.after.hp, 'COMBAT_SYSTEM 9.4「溢出不打機師」')
      T.same('F4', '損毀的 ext.mech.left = 0', 0, s.after.mech.left, 'M6-mech 9')
      T.same('F5', '機師留在原地（沒有因為機甲毀掉而倒下）', true, s.after.hp > 0, 'COMBAT_SYSTEM 9.4「機甲仍記成損毀，不變成機師倒下」')
    } else T.note('喬的機甲在這場沒有被打到損毀（F1～F5 沒有取到樣本；直接打的版本在第三段）')

    // ---- 打完、寫回 ----
    T.head('戰鬥結束與寫回（9.4「戰鬥結束」；CRAFTING 15.1）')
    for (let i = 0; i < 400 && g.battle && !g.battle.result; i++) if (g.battleNext({ anyone: true }).status !== 'applied') break
    T.line(`- 結果：${short(g.battle?.result)}`)
    const fin = await T.step('finishBattle', async () => (await g.finishBattle()).reports)
    for (const id of ['m1', 'm2', 'm3']) {
      const m = mechOf(g.state, id)!
      T.line(`- 存檔 ${id}（${m.pilot}）：耐久 ${m.durability_now}、狀態 ${m.state}、overhauled ${m.overhauled}、broken ${short(m.broken)}`)
    }
    const m1 = mechOf(g.state, 'm1')!
    const m2 = mechOf(g.state, 'm2')!
    const m3 = mechOf(g.state, 'm3')!
    T.same('G1', '主角手動解除：剩的耐久寫回、不算損毀', true, m1.state !== 'wrecked' && m1.overhauled === true && m1.durability_now === pre.hull, 'COMBAT_SYSTEM 9.4「自己解除」；CRAFTING 15.1')
    T.same('G2', '沒啟動的路人那一具不動', { dur: 33, state: 'intact' }, { dur: m3.durability_now, state: m3.state }, 'M6-mech-own 6「沒啟動過的不動」')
    if (m2.state === 'wrecked') {
      T.same('G3', '損毀的那一具 overhauled=false', false, m2.overhauled, 'CRAFTING 15.1／15.3「損毀要大修」')
      T.same('G3b', '損毀記進 broken 一件', 1, m2.broken.length, 'CRAFTING 15.1 表；M6-mech-own 6')
    }
    const stateExpect = (d: number, max: number): string => (d <= 0 ? 'wrecked' : d >= max ? 'intact' : d * 2 < max ? 'heavy' : 'damaged')
    T.same('G4', '狀態四段照耐久與上限', stateExpect(m1.durability_now, 33), m1.state, 'CRAFTING 15.1 表（完好／受損／重損／損毀）')
    const sum = fin.map((r) => r.outcome.summary).join('')
    T.line(`- 結算報告的敘述：${sum.replace(/\s+/g, ' ').slice(0, 400)}`)
    T.same('G5', '結算敘述沒有連續的句號（bug B083，dev/bugs/2026-12-03-B083.md）', false, /。。/.test(sum), '文字品質（一句一個句號）；M6-mech-own 6 的範例句「野馬剩 18 點，重損。」')
    if (!/(喬|測試主角)[^。]*剩/.test(sum)) T.note('結算敘述的機甲行只寫骨架名（「標準機剩 26 點，受損」），兩具同型號的機甲（主角與喬都是標準機）分不出是誰的；M6-mech-own 6 的範例句也只有骨架名（「野馬剩 18 點，重損」），所以不算違反，但玩家看會混')
  })

  it('6 損毀之後的下一場', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 6 })
    const T = tracer(g)
    SECTIONS.push({ title: '六、損毀之後的下一場（CRAFTING 15.1／15.3；M6-mech-own 1）', T })
    g.commit({ kind: 'system', action: 'probe.setup', location: structuredClone(g.state.location), party: [], timeline: [], changes: [{ op: 'mech.patch', id: 'm2', patch: { durability_now: 0, state: 'wrecked', overhauled: false, broken: ['mw_tw6_gun'] } } as unknown as Change], outcome: { result: 'ok', summary: '探針設定：喬的機甲損毀、沒大修' } })
    g.startBattle(structuredClone(BATTLE))
    const joe = unitOf(g, M6_PILOTS.joe)
    T.head('開打')
    T.line(`- 喬的 mech_ready：${short(joe.ext.mech_ready)}；主角的：${short((unitOf(g, 'pc').ext.mech_ready as Rec | undefined)?.ref)}；路人的：${short((unitOf(g, M6_PILOTS.third).ext.mech_ready as Rec | undefined)?.ref)}`)
    T.same('W1', '損毀、沒大修的那一具不帶進戰鬥', undefined, joe.ext.mech_ready, 'CRAFTING 15.1「損毀：啟動不了，要大修」；M6-mech-own 1')
    T.same('W2', '其他兩具照常帶進戰鬥', ['m1', 'm3'], [(unitOf(g, 'pc').ext.mech_ready as Rec | undefined)?.ref, (unitOf(g, M6_PILOTS.third).ext.mech_ready as Rec | undefined)?.ref], 'M6-mech-own 1')
    for (let i = 0; i < 20 && turnOf(g).actor !== M6_PILOTS.joe; i++) await quiet(g, T, `一步（${turnOf(g).name}）`, () => stepOk(g))
    const view = mechView(new BattleRun(g.k, g.state, g.battle!) as never, joe.id)
    T.line(`- 輪到喬時的 mechView：${short({ ready: view?.ready, activate: view?.activate }, 300)}`)
    const refused = g.battleAct({ action: 'mech.activate' } as never)
    T.same('W3', '喬硬按啟動被擋', 'refused', refused.status, 'CRAFTING 15.1「損毀：啟動不了」')
    T.line(`- 被擋的原因：${short(refused.reasons)}`)
    T.head('五項檢查少一項：灰掉的鈕要寫原因（9.4「少哪一項就把哪一項寫在灰掉的鈕上」）')
    const { game: g2 } = M6_SETUPS.mech_own({ seed: 6 })
    // 探針的設定：主角忘掉編隊；喬的機甲升到 IV 級（同步 3 不夠）；路人的機甲放在車庫
    ;(g2.state.actors.pc!.ext.abilities as Rec).learned = []
    ;(g2.state.actors.pc!.ext.abilities as Rec).equipped = []
    g2.commit({ kind: 'system', action: 'probe.setup', location: structuredClone(g2.state.location), party: [], timeline: [], changes: [{ op: 'mech.patch', id: 'm2', patch: { grade: 4 } } as unknown as Change, { op: 'mech.patch', id: 'm3', patch: { where: 'garage' } } as unknown as Change], outcome: { result: 'ok', summary: '探針設定' } })
    g2.startBattle(structuredClone(BATTLE))
    const v = (actor: string) => mechView(new BattleRun(g2.k, g2.state, g2.battle!) as never, Object.values(g2.battle!.units).find((u) => u.actor === actor)!.id)
    const pcv = v('pc'); const joev = v(M6_PILOTS.joe); const thv = v(M6_PILOTS.third)
    T.line(`- 主角（沒學編隊）：${short({ ready: pcv?.ready, activate: pcv?.activate })}`)
    T.line(`- 喬（IV 級、同步 3）：${short({ ready: joev?.ready, activate: joev?.activate })}`)
    T.line(`- 路人（放在車庫）：${short({ ready: thv?.ready, activate: thv?.activate })}`)
    T.same('W4', '沒學編隊：有鈕、灰掉、寫原因', true, !!pcv?.ready && pcv.activate.ok === false && pcv.activate.blocks.length > 0, 'COMBAT_SYSTEM 9.4 第 2 項、「少哪一項就把哪一項寫在灰掉的鈕上」')
    T.same('W5', '同步不夠：有鈕、灰掉、寫「同步不夠：要 4，你是 3。」', ['同步不夠：要 4，你是 3。'], joev?.activate.blocks, 'COMBAT_SYSTEM 9.4 第 3 項；M6-mech 要做的 1「同步不夠：要 4，你是 3。」')
    const own3 = (ownView(g2.k, g2.state) as Rec[]).find((x) => x.id === 'm3')
    const carried = (own3?.checks as Rec[] | undefined)?.find((c) => c.key === 'carried')
    T.line(`- ownView（出發前那一頁）對路人的第 4 項：${short(carried)}`)
    T.same('W6', '放在車庫：出發前的檢查寫出原因「機甲放在車庫，要先帶出來。」', { ok: false, reason: '機甲放在車庫，要先帶出來。' }, { ok: carried?.ok, reason: carried?.reason }, 'COMBAT_SYSTEM 9.4 第 4 項、「少哪一項就把哪一項寫在灰掉的鈕上」；CRAFTING 15.7「出發前」頁')
    T.note('放在車庫（或整備坑）、損毀的機甲不帶進戰鬥（M6-mech-own 工單：yard、garage 不帶進戰鬥），所以戰鬥裡路人那一格沒有啟動鈕（ready=false、blocks 空）；COMBAT_SYSTEM 9.4「少哪一項就把哪一項寫在灰掉的鈕上」在戰鬥裡只對第 2、3、5 項成立（W4、W5、D2），第 1、4 項的原因只在出發前的 ownView 看得到。照工單這樣做，規格的字面讀法則是要在戰鬥裡也有灰掉的鈕：待使用者裁決')
    T.note('損毀的那一具沒有 mech_ready，所以啟動鈕「沒有」而不是「灰掉並寫原因」；COMBAT_SYSTEM 9.4「少哪一項就把哪一項寫在灰掉的鈕上」指的是五項檢查，第 1 項「機甲不是損毀」只在 ownView 的檢查裡寫得出原因，戰鬥裡的鈕看不到')
  })

  it('3 直接對機體打各種傷害（複製一份戰鬥）', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 6 })
    const T = tracer(g)
    SECTIONS.push({ title: '三、傷害類型對機體（COMBAT_SYSTEM 9.4「受擊」；ENEMIES 11.1）', T })
    g.startBattle(structuredClone({ ...BATTLE, foes: [raw(enemyUnit('minion', 1, { name: '靶子' }))] } as BattleSetup))
    for (let i = 0; i < 20 && turnOf(g).actor !== 'pc'; i++) g.battleNext({ anyone: true })
    expect(g.battleAct({ action: 'mech.activate' } as never).status).toBe('applied')
    T.head('做法')
    T.line('- 主角啟動標準機之後，複製一份戰鬥（`structuredClone(g.battle)`）與狀態，用核心的 `BattleRun.damage` 對機體打；不動真正的狀態。每一種各用一份新的複製。')
    const mk = () => {
      const st = clone(g.state)
      const b = structuredClone(g.battle!)
      const run = new BattleRun(g.k, st, b)
      const u = Object.values(b.units).find((x) => x.actor === 'pc')! as PU
      const foe = Object.values(b.units).find((x) => x.side === 'foe')!
      return { run, u, foe, b }
    }
    const trial = (label: string, fn: (t: ReturnType<typeof mk>) => Rec) => {
      g.k.probe.start()
      const t = mk()
      const pre = { hull: t.u.hull!.hp.now, hp: t.u.hp.now, load: t.u.load.now, backlash: t.u.hull!.backlash, armor: t.u.armor }
      const res = fn(t)
      const ev = g.k.probe.stop()
      const post = { hull: t.u.hull?.hp.now ?? null, hp: t.u.hp.now, load: t.u.load.now, backlash: t.u.hull?.backlash ?? null, hasHull: !!t.u.hull }
      T.lines.push(`### ${label}`, '', `- 前：${short(pre)}；打：${short(res)}；後：${short(post)}；拍：${short(t.run.beats.map((x) => ({ tag: x.tag, text: x.text, data: x.data })), 600)}`, `- 事件：${summarize(ev).length} 個（${[...new Set(ev.map((e) => `${e.source}/${e.type}${(e.data as Rec)?.hook ? `(${(e.data as Rec).hook})` : ''}`))].join('、')}）`, '')
      return { pre, post, res, run: t.run, u: t.u, ev }
    }
    T.head('一：物理 10')
    const p = trial('物理 10', ({ run, u, foe }) => run.damage(u, 10, 'physical', foe))
    T.same('H1', '機師生命沒動', p.pre.hp, p.post.hp, 'COMBAT_SYSTEM 9.4「受擊」')
    T.same('H2', '回灌 = 機體掉的點 × 20%（進位未規定）', Math.round((p.pre.hull - p.post.hull!) * 0.2), p.post.load - p.pre.load, 'COMBAT_SYSTEM 9.3 表')
    T.note(`物理 10 → 機體掉 ${p.pre.hull - p.post.hull!}（機師護甲 ${p.pre.armor}＋機體加值 4）；9.4「受擊」寫護甲上限 8 但沒寫機體吃傷害時怎麼減，引擎沿用一般護甲規則`)

    T.head('二：電磁 10（機體加倍；回灌升一檔，這一輪有效）')
    const e = trial('電磁 10', ({ run, u, foe }) => run.damage(u, 10, 'em', foe))
    T.line(`- 對照：物理 10 掉 ${p.pre.hull - p.post.hull!}、電磁 10 掉 ${e.pre.hull - e.post.hull!}`)
    const foeMult = Object.values(g.battle!.units).find((x) => x.side === 'foe')!.dmgMult.hp
    T.same('H3', '電磁對機體：不看護甲、傷害 ×2、再乘攻擊者的位階倍率（靶子雜兵）', Math.max(1, Math.round(10 * 2 * foeMult)), e.pre.hull - e.post.hull!, 'COMBAT_SYSTEM 5 表（電磁：護甲「不看」、對機甲加倍）；9.4「電磁加倍」')
    T.same('H4', '電磁讓回灌升一檔：20% → 30%', 0.3, e.post.backlash, 'COMBAT_SYSTEM 9.4「部位」列、9.3「電磁加倍」；M6-mech 8')
    T.same('H5', '電磁的附帶狀態（失效）不上身', [], e.u.statuses.filter((s: Rec) => /jam/.test(String(s.id))), 'COMBAT_SYSTEM 9.4「熱能的燃燒、電磁的失效在機體吃下時不上身」')
    T.line(`- 電磁之後單位的狀態：${short(e.u.statuses)}`)
    T.same('H6', '電磁的回灌用升檔後的比例（機體掉的點 × 30%）', Math.round((e.pre.hull - e.post.hull!) * 0.3), e.post.load - e.pre.load, 'COMBAT_SYSTEM 9.4「回灌升檔在這一步，最後才把回灌加到感載」')

    T.head('三：神經 10、快感 10（打不到機體，直接打機師）')
    const n = trial('神經 10', ({ run, u, foe }) => run.damage(u, 10, 'neural', foe))
    T.same('H7', '神經打不到機體', n.pre.hull, n.post.hull, 'COMBAT_SYSTEM 9.4「神經與快感打不到機體」')
    T.same('H8', '神經的傷害落在機師的感載', true, n.post.load > n.pre.load, 'COMBAT_SYSTEM 9.4「直接打機師本人」')
    const pl = trial('快感 10', ({ run, u, foe }) => run.damage(u, 10, 'pleasure', foe))
    T.same('H9', '快感打不到機體', pl.pre.hull, pl.post.hull, 'COMBAT_SYSTEM 9.4「神經與快感打不到機體」')

    T.head('四：熱能 10（燃燒不上身）')
    const th = trial('熱能 10', ({ run, u, foe }) => run.damage(u, 10, 'thermal', foe))
    T.same('H10', '熱能的燃燒狀態不上身', false, th.u.statuses.some((s: Rec) => /burn/.test(String(s.id))), 'COMBAT_SYSTEM 9.4「熱能的燃燒…不上身」')

    T.head('五：溢出（機體只剩 5、挨 50；機體歸零那一下的溢出不打機師）')
    const ov = trial('溢出', ({ run, u, foe }) => { u.hull!.hp.now = 5; const loadBefore = u.load.now; const hpBefore = u.hp.now; const r = run.damage(u, 50, 'physical', foe); return { ...r, hpBefore, loadBefore } })
    T.same('H11', '機師生命沒動（溢出丟掉）', ov.res.hpBefore, ov.post.hp, 'COMBAT_SYSTEM 9.4「機體歸零那一下的溢出不打機師」')
    T.same('H12', '機體拿下', false, ov.post.hasHull, 'COMBAT_SYSTEM 9.3「機體耐久歸零：機甲損毀」')
    T.line(`- 損毀時的 ext.mech：${short(ov.u.ext.mech)}；感載 ${ov.res.loadBefore} → ${ov.post.load}`)
    T.same('H13', '感載至少 +15（損毀）', true, ov.post.load - ov.res.loadBefore >= 15, 'COMBAT_SYSTEM 9.3「感載 +15」；回灌是否再加在損毀那一擊上，9.4 寫「最後才把回灌加到機師的感載」，實際值見上一行')
    T.same('H14', '損毀記 left = 0 與壞一件武器', { left: 0, broke: true }, { left: (ov.u.ext.mech as Rec).left, broke: typeof (ov.u.ext.mech as Rec).broke === 'string' }, 'CRAFTING 15.1 表；M6-mech 9')
    T.same('H15', '壞掉的武器是機甲武器之一', true, ['mw_tw6_gun', 'mw_tw6_arm'].includes(String((ov.u.ext.mech as Rec).broke)), 'COMBAT_SYSTEM 9.4「掛點的武器隨機壞一件」')
  })

  it('4 持續到時間到', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 6 })
    const T = tracer(g)
    SECTIONS.push({ title: '四、持續與時間到（COMBAT_SYSTEM 9.3「持續 2＋同步 回合」；9.4「時間到」）', T })
    g.startBattle(structuredClone({
      mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }] as never,
      foes: [raw(enemyUnit('minion', 1, { name: '木樁', hp: { now: 9999, max: 9999 }, dmgMult: { hp: 0, load: 0 } }))] as never,
      origin: { escapable: true, place: '車庫街' },
    } as BattleSetup))
    const ends: Rec[] = []
    g.k.battle.on('hull.end', 'probe', ({ unit, why, hull }: Rec) => { ends.push({ round: g.battle!.round, unit: unit.name, why, left: hull.hp.now }) })
    T.head('每個自己的回合開始時的樣子（主角啟動後一直結束回合）')
    const rows: string[] = ['| 輪 | 機體 | 持續（開始時） | 上回合結束剩的行動點 | 行動點（開始時） | 這回合回復了 | 行動點上限 |', '|---|---|---|---|---|---|---|']
    const log: Array<{ round: number; hull: boolean; turns?: number; ap: number; regen: number | null }> = []
    let activated = false
    let leftover: number | null = null
    const foeId = Object.values(g.battle!.units).find((x) => x.side === 'foe')!.id
    const spend = (): void => {
      for (let round = 0; round < 6 && unitOf(g, 'pc').ap.now > 0; round++) {
        let did = false
        for (const id of ['shoot', 'watch', 'swap', 'move', 'hit_cover']) {
          const r = g.battleAct({ action: id, target: { unit: foeId } } as never)
          if (r.status === 'applied') { did = true; break }
        }
        if (!did) break
      }
    }
    for (let i = 0; i < 160 && g.battle && !g.battle.result; i++) {
      const u = turnOf(g)
      if (u.actor !== 'pc') { await quiet(g, T, '木樁一步', () => stepOk(g)); continue }
      const regen = leftover === null ? null : u.ap.now - leftover
      log.push({ round: g.battle.round, hull: !!u.hull, turns: u.hull?.turns, ap: u.ap.now, regen })
      rows.push(`| ${g.battle.round} | ${u.hull ? `${u.hull.hp.now}/${u.hull.hp.max}` : '無'} | ${u.hull?.turns ?? '—'} | ${leftover ?? '—'} | ${u.ap.now} | ${regen ?? '—'} | ${u.ap.max} |`)
      if (log.length > 9) break
      if (!activated) { await T.step('主角啟動', () => { const r = g.battleAct({ action: 'mech.activate' } as never); if (r.status !== 'applied') throw new Error((r.reasons ?? []).join(' ')); return r.reports }); activated = true }
      spend()
      leftover = unitOf(g, 'pc').ap.now
      const r = g.battleAct({ action: 'end_turn' } as never)
      if (r.status !== 'applied') throw new Error((r.reasons ?? []).join(' '))
    }
    T.lines.push('', ...rows, '')
    T.line(`- hull.end：${short(ends)}`)
    const own = log.filter((l, i) => i > 0 && l.hull)
    T.line(`- 啟動之後、機甲還在的自己的回合開始：${own.length} 個；那幾回合的回復：${short(own.map((l) => l.regen))}；機甲下來之後第一個回合的回復：${short(log.find((l, i) => i > 0 && !l.hull)?.regen)}`)
    T.same('K1', '時間到下來（why=time）', 'time', ends[0]?.why, 'COMBAT_SYSTEM 9.4「時間到：正常解除」')
    T.same('K2', '持續 2＋同步（3）= 5：啟動那一回合算第 1 個，之後 4 個自己的回合機甲還在', 4, own.length, 'COMBAT_SYSTEM 9.3「持續 2＋同步 回合」')
    const regenOn = own.map((l) => l.regen)
    T.same('K3', '機甲在的每個回合開始，行動點回復 = 3 + 2', regenOn.map(() => 5), regenOn, 'COMBAT_SYSTEM 9.3 表（行動點每回合多回 2）')
    const gone = log.find((l, i) => i > 0 && !l.hull)
    T.same('K4', '時間到之後的第一個回合：機甲已經下來、行動點不給加值（回復 = 3）', { hull: false, regen: 3 }, { hull: !!gone?.hull, regen: gone?.regen }, 'COMBAT_SYSTEM 9.4「怎麼下來：時間到」（回合開始剩 1 回合的機甲，那一回合已經沒有機甲）')
    T.line(`- 機甲在的最後一個回合（持續剩 ${own[own.length - 1]?.turns}）回復 ${own[own.length - 1]?.regen}；第一個沒有機甲的回合回復 ${gone?.regen}。表上「持續」是回合開始、倒數之後的值`)
    T.note('持續的讀法：9.3「2＋同步 回合」、9.4「回合開始剩 1 回合的機甲，那一回合已經沒有機甲」。實際：啟動那一回合算第 1 個，其後 4 個自己的回合有機甲（持續倒數 4、3、2、1），第 6 個回合開始時機甲下來、不給加值；合起來 5 個回合，兩句都對得上')
  })

  it('5 整備費與修理（CRAFTING 15.2～15.5）', async () => {
    const world = m6World() as Rec
    const content = world.content as Rec
    // 一具 III 級星旗野馬（CRAFTING 15.5 的例子）：骨架耐久 55、修理係數 0.7；三塊 III 級板材（每塊 +5）
    content.mech_frame = [...(content.mech_frame as Rec[]), { id: 'mf_probe_mustang_3', name: '野馬', grade: 3, brand: 'xingqi', durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 1], backlash: [5, 15, 25, null], repair_coef: 0.7, frame_price: 12000, stock: ['mw_tw6_gun', 'mw_tw6_arm'] }]
    content.part = [...(content.part as Rec[]), { id: 'pl_probe_3', name: '野馬的板材', type: 'plate', material: 'mech', brand: 'xingqi', grade: 3, price: 400, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} }]
    const { game: g } = M6_SETUPS.mech_own({ seed: 6, world: world as never })
    const k = g.k
    const T = tracer(g, () => `帳戶 ${g.state.money.cred}、現金 ${g.state.money.cash}`)
    SECTIONS.push({ title: '五、整備費與修理（CRAFTING 15.2～15.5）', T })
    const put = (changes: Change[], action = 'probe.setup'): Report[] => g.commit({ kind: 'system', action, location: structuredClone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '探針設定' } })

    T.head('每週整備費（CRAFTING 15.2；M6-mech-garage 1）')
    T.line(`- 帳單掛鉤 bill.collect 的擁有者：${k.hooks.owners('bill.collect' as never).join('、')}`)
    T.line(`- 現在第 ${g.state.time.day} 天；三具都是第 0 天取得`)
    for (const [label, week] of [['第 1 週（取得後的第一個週一，應該免）', 1], ['第 2 週', 2]] as const) T.line(`- ${label}：${short(upkeepLines(k, g.state, week).map((l) => ({ id: l.id, name: l.name, amount: l.amount, order: l.order })), 500)}`)
    T.same('U1', '取得的下一個週一不收（W84）', 0, upkeepLines(k, g.state, 1).length, 'dev/work/M6-mech-garage.md 要做的 1')
    T.same('U2', 'I 級每週整備費 = 250 × 0.25 = 63（四捨五入）', [63, 63, 63], upkeepLines(k, g.state, 2).map((l) => l.amount), 'CRAFTING 15.2 表（I 63）')
    T.same('U3', '每具一行：主角「<機甲名>整備」、夥伴「<人名>的<機甲名>整備」', ['標準機整備', '喬的標準機整備', '路人的標準機整備'], upkeepLines(k, g.state, 2).map((l) => l.name), 'M6-mech-garage 1（W85）')
    await T.step('時間過到第二個週一的早上 07:00（第 14 天，結算）', async () => { passUntil(g, { day: 14, hour: 7, minute: 0 } as never); return [] })
    T.line(`- 欠費記錄：${short(mechsOf(g.state).map((m) => ({ id: m.id, owed: m.upkeep_owed })))}；帳戶 ${g.state.money.cred}`)

    T.head('欠整備費：兩週不付，上限 −10（CRAFTING 15.2；M6-mech-own「欠整備費兩週：上限 −10」）')
    put([{ op: 'mech.patch', id: 'm3', patch: { upkeep_owed: 2 } } as unknown as Change])
    T.same('U4', '欠兩週：機體耐久上限 33 − 5 × 2 = 23', 23, hullMax(k, g.state, mechOf(g.state, 'm3')!), 'CRAFTING 15.2「每欠一週，機體耐久的上限 −5，最多 −15」')
    put([{ op: 'mech.patch', id: 'm3', patch: { upkeep_owed: 5 } } as unknown as Change])
    T.same('U5', '欠很多週：上限 −15 封頂', 18, hullMax(k, g.state, mechOf(g.state, 'm3')!), 'CRAFTING 15.2「最多 −15」')
    put([{ op: 'mech.patch', id: 'm3', patch: { upkeep_owed: 0 } } as unknown as Change])

    T.head('修理估價：I 級標準機剩 13 點（CRAFTING 15.2、15.3）')
    standAt(g, M6_BLOCKS.garage, 'F2')
    put([{ op: 'mech.patch', id: 'm1', patch: { durability_now: 13, state: 'heavy' } } as unknown as Change])
    const q = repairQuote(k, g.state, 'm1')!
    T.line(`- 在修車廠（F2）：${short(q, 900)}`)
    const money = (c: Rec): unknown => c.cost ?? c.money ?? c.price ?? c.fee
    T.same('R1', '每點 150 × 0.08 = 12（送修，×1）；缺 20 點 = 240', 240, money(q.shop as Rec), 'CRAFTING 15.2')
    T.same('R2', '每 20 點一件板材：缺 20 點 = 1 件', 1, (q.shop as Rec).plates ?? (q.shop as Rec).plate, 'CRAFTING 15.3「一次修理吃的零件」')

    T.head('CRAFTING 15.5 的例子：III 級星旗野馬、三塊 III 級板材、剩 18 點')
    put([{ op: 'mech.patch', id: 'm2', patch: { frame: 'mf_probe_mustang_3', grade: 3, mounts: { weapons: ['mw_tw6_gun', 'mw_tw6_arm'], plates: ['pl_probe_3', 'pl_probe_3', 'pl_probe_3'], aux: [null] }, durability_now: 18, state: 'heavy' } } as unknown as Change, { op: 'item', id: 'pl_probe_3', qty: 6 } as unknown as Change])
    const m2 = mechOf(g.state, 'm2')!
    const max = hullMax(k, g.state, m2)
    T.line(`- 野馬：${short({ frame: m2.frame, grade: m2.grade, plates: m2.mounts.plates, durability_now: m2.durability_now })}；滿 = ${max}`)
    T.same('R4', '板材連同骨架最多同級精英生命 × 0.4：167 × 0.4 = 66', 66, max, 'CRAFTING 15.5「滿是 66，不是 55＋15＝70」')
    const q3 = repairQuote(k, g.state, 'm2', undefined, 'pc')!
    T.line(`- 主角在修車廠看野馬（by=pc）：${short(q3, 1200)}`)
    const shop = q3.shop as Rec
    T.same('R5', '送修：48 點 × 89.6 = 4,301', 4301, money(shop), 'CRAFTING 15.5')
    T.same('R6', '送修：板材 3 件', 3, shop.plates ?? shop.plate, 'CRAFTING 15.5')
    T.same('R7', '送修：12 小時', 720, shop.minutes ?? (shop.hours !== undefined ? shop.hours * 60 : undefined), 'CRAFTING 15.5')
    T.same('R8', '自己修：材料 ×0.5 = 2,150', 2150, money(q3.self as Rec), 'CRAFTING 15.5（估價欄；實際要在自己家的車庫才修得了）')
    T.same('R9', '自己修的檢定 DC = 10 + 3 × 2 = 16', 16, ((q3.self as Rec).check as Rec)?.dc, 'CRAFTING 15.5；15.3')
    T.line(`- 第 3 週的整備費（含野馬）：${short(upkeepLines(k, g.state, 3).map((l) => ({ id: l.id, name: l.name, amount: l.amount })))}`)
    T.same('R10', '野馬（喬）每週整備費 = 2,400 × 0.25 × 0.7 = 420', 420, upkeepLines(k, g.state, 3).find((l) => l.id === 'mech_upkeep:m2')?.amount, 'CRAFTING 15.5')
  })

  // B083：結算報告的摘要，機甲那一行（loadout.ts 的 onEnd）自己帶了句號，核心（step.ts 的 finishBattle）又給每一行加一個，變成「。。」
  // M6 收尾甲一第 6 項修好：核心改用 core/util/text 的 joinSentences（行尾已經有句號就不再加）。
  it('B083：戰後結算的敘述不重複句號', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 6 })
    g.startBattle(structuredClone(MECH_OWN_BATTLE))
    for (let i = 0; i < 40 && turnOf(g).actor !== 'pc'; i++) g.battleNext({ anyone: true })
    expect(g.battleAct({ action: 'mech.activate' } as never).status).toBe('applied')
    playOut(g)
    const r = await g.finishBattle()
    const summary = r.reports.map((x) => x.outcome.summary).join('')
    expect(summary).toMatch(/標準機剩 \d+ 點/)
    expect(summary).not.toMatch(/。。/)
  })
})
