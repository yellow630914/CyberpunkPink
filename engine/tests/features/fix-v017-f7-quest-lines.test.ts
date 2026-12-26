// v0.1.7 F7 非流竄 AI 的任務線與委託（dev/work/fix-v017-waves.md；使用者 2026-12-26 決定 7、14、15、16）。不變式 3053、4850、4851、4853～4856：
//   1. 改過結果的任務點（時間、花費、旗標、好感），引擎各走一次：時間真的過了、旗標立了、錢扣了、條件文字挑對一段。
//   2. 任務線的委託，目標勢力不是委託人那一邊（D11）；任務點寫了具名敵人的戰鬥用具名那一位（D13）。
//   3. 改過地圖的委託每一段的現實面都開得起來；內海專用的戰敗事件在現實面換成那個勢力的現實戰敗（D14）。
//   4. 護送寫得出送的是誰：每一件任務線的護送（rg_ 除外）都有 who，目標句與給 AI 的委託進度都寫（決定 14）；生成的護送與暗殺一定有名字，簡介也寫（決定 14、15）。
//   5. 暗殺最後一段：守衛那一組寫目標與護衛；做完的報告寫目標的下場，談妥是答應消失，不是倒下（決定 15）。
//   6. 任務點的玩家文字沒有物品規格、規矩註記與輿論戰規格（D5；不變式 3053 的補充）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Launch, Report, ReportDraft } from '../../src'
import { Game, endActivity, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { EXT as COMMISSION, checkGoal, chooseBranch, chooseFace, goalAt, goalView, milestone, readRun } from '../../src/features/commission'
import { targetFate } from '../../src/features/commission/goal'
import { mainGuardText } from '../../src/features/commission/guards'
import { generate } from '../../src/features/fixer'
import { NODE_TAG, actNode } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { nodeOpenBlock, openNode } from '../../src/features/quest/run'
import { hereRunProgressRow } from '../../src/shell/ai/promptData'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 600_000 })
type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => PACK.content.quest!.find((q) => q.id === id)!
const com = (id: string): Rec => PACK.content.commission!.find((q) => q.id === id)!
const FEATURES = allFeatures()
interface Step { node: string; option: string | null; branch: 'success' | 'fail' }

// ---- 用引擎走 ----

function newGame(): Game {
  const g = new Game({ features: FEATURES, content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: PACK.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 17 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '測試', role: 'pc', gender: 'female', sink: 120 } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  // 甲板不是這裡要測的：內海戰鬥的步驟當成帶了甲板
  const test = g.k.conditions.test.bind(g.k.conditions)
  g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'has_deck' ? true : test(c as never, ctx))) as never
  const stat = g.k.stats.stat.bind(g.k.stats)
  g.k.stats.stat = ((st: never, id: never, key: string) => (key === 'deck_grade' ? 1 : stat(st, id, key as never))) as never
  return g
}
/** 時間過了或換了地方，導演會塞街頭事件進來：收掉，不是這裡要測的。 */
const calm = (g: Game): void => { delete g.state.ext.director }
const commit = (g: Game, changes: Change[], action = 'quest.test_set'): Report[] => g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })
const bare = (d: ReportDraft): { draft: ReportDraft; launch: Launch[] } => {
  const { launch, ...draft } = d as ReportDraft & { launch?: Launch[] }
  return { draft: draft as ReportDraft, launch: launch ?? [] }
}

/** 把一個 requires 裡這條線以外的條件備好（親密度、好感、同行的人）。 */
function grant(g: Game, r: Rec | undefined): void {
  if (!r) return
  const set: Change[] = [...Object.keys(r.affinity ?? {}).map((key) => ({ op: 'meter', kind: 'affinity', key, set: 100 })), ...Object.keys(r.favor ?? {}).map((key) => ({ op: 'meter', kind: 'favor', key, set: 60 }))] as never
  if (set.length > 0) commit(g, set)
  for (const id of [...(r.allies ?? []), ...(r.in_party ? [r.in_party.who] : [])] as string[]) {
    if (!g.state.actors[id]) g.state.actors[id] = makeActor({ id, name: g.k.content.get<Rec & { id: string }>('npc', id)?.name ?? id, role: 'companion' } as never)
    if (!g.state.party.includes(id)) g.state.party.push(id)
  }
}
/** 站到任務點寫的地方：街區、設施、橋、要地、群落（沒有開著的格子地圖時，核心比 location）。 */
function stand(g: Game, at: Rec | undefined): void {
  if (at?.where === 'site') {
    if ((g.state.ext.sites as Rec | undefined)?.run?.id !== at.site) {
      const s = g.k.content.get<Rec & { id: string }>('site', at.site)!
      g.launch('site', { site: at.site, floor: s.floors[0].id })
    }
    return
  }
  if (g.state.ext.sites) { delete g.state.ext.sites; g.state.maps.at = null as never }
  g.state.location = { ...g.state.location, block: at ? at.block ?? at.bridge ?? at.net : 'b_rustbelt_factory_town', facility: at?.facility } as never
}
/** 開出去的（戰鬥、輿論戰、委託、場景）：不打，照要的那一支交回；交回之後才開的場景也收掉。 */
function hand(g: Game, launches: readonly Launch[], branch: Step['branch']): Report[] {
  const ok = branch === 'success'
  const out: Report[] = []
  for (const l of launches) {
    if ((l.origin as Rec | undefined)?.by !== 'quest') continue
    const kind = l.kind === 'battle' && !ok ? 'defeat' : l.kind
    const outcome = ({ battle: 'win', defeat: 'accept', opinion: ok ? 'major' : 'lose', commission: ok ? 'done' : 'failed', scene: 'done' } as Rec)[kind]
    calm(g)
    const end = endActivity(g.k as never, { state: g.state, kind, origin: l.origin!, outcome, result: {} } as never)
    out.push(...g.commit({ kind: 'action', action: 'quest.test_end', location: { ...g.state.location }, party: [], timeline: end.beats ?? [], changes: end.changes, outcome: { result: 'ok', summary: '（測試：交回）' } }), ...hand(g, end.launch.filter((x) => x.kind === 'scene'), branch))
  }
  return out
}

/** 直接站到那一步（這一點要的旗標與條件備好），做到要的那一支。回做之前之後的時間差（小時）與報告。 */
function step(g: Game, id: string, s: Step): { hours: number; reports: Report[] } {
  const q = quest(id)
  const n = q.nodes.find((x: Rec) => x.id === s.node)! as Rec
  const opt = s.option !== null ? n.options.find((x: Rec) => (x.label as string).includes(s.option!)) as Rec : null
  expect([id, s.node, s.option, opt !== undefined]).toEqual([id, s.node, s.option, true])
  // 旗標以外的條件（好感、天候、城市的大事、時段）不是這裡要測的
  const test = g.k.conditions.test.bind(g.k.conditions)
  g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'flag' || c?.kind === undefined ? test(c as never, ctx) : true)) as never
  for (const r of [n.requires, opt?.requires] as Array<Rec | undefined>) {
    grant(g, r)
    for (const f of [...(r?.flags ?? []), ...(r?.flags_any ?? []).slice(0, 1), ...(r?.flag ? [r.flag.key] : [])] as string[]) { g.state.flags[`story:${f}`] = true as never; g.state.flags[f] = true as never }
  }
  const hours = n.requires?.hours as [number, number] | undefined
  if (hours) commit(g, [{ op: 'time', minutes: ((hours[0] * 60 - (toMinutes(g.state.time) % 1440)) + 1440) % 1440 } as Change])
  const st = readStore(g.state)
  st.active[id] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  commit(g, [storeChange(st) as Change])
  stand(g, n.at)
  calm(g)
  const at = toMinutes(g.state.time)
  expect([id, s.node, nodeOpenBlock(g.k, g.state, id, s.node)]).toEqual([id, s.node, null])
  const opened = bare(openNode(g.k, g.state, id, s.node))
  let reports = g.commit(opened.draft)
  if (opened.launch.length > 0) reports = [...reports, ...hand(g, opened.launch, s.branch)]
  else if (!reports.some((r) => r.timeline.some((b) => b.tag === NODE_TAG))) {
    const outcomeOf = (d: ReportDraft): unknown => (d.timeline.find((b) => b.tag === NODE_TAG)?.data as Rec | undefined)?.outcome
    let d = bare(actNode(g.k, g.state, opt?.label))
    for (let i = 0; (opt ?? n).check !== undefined && i < 600 && !(outcomeOf(d.draft) === s.branch || (s.branch === 'success' && d.launch.length > 0)); i++) {
      commit(g, [{ op: 'rng', advance: 1 } as Change])
      d = bare(actNode(g.k, g.state, opt?.label))
    }
    reports = [...reports, ...g.commit(d.draft), ...hand(g, d.launch, s.branch)]
  }
  return { hours: (toMinutes(g.state.time) - at) / 60, reports }
}
const has = (g: Game, f: string): boolean => g.state.flags[`story:${f}`] !== undefined

describe('不變式 4853：D6：文字寫過夜、幾小時的，時間真的過了', () => {
  const at = (id: string, node: string, option: string | null, hours: number, branch: Step['branch'] = 'success') => [id, node, option, hours, branch] as const
  it.each([
    at('bq_mugi', 'bq_mugi_3a', '帶她回屋頂', 8), at('bq_mugi', 'bq_mugi_3b', '帶她回屋頂', 8), at('bq_zero', 'bq_zero_1', '說聽得到', 8), at('bq_amber', 'bq_amber_3a', '不演', 8),
    at('bq_lian', 'bq_lian_3', '陪她看那扇門', 8), at('bq_mara', 'bq_mara_2a', '躺著看星星', 8), at('bq_lenora', 'bq_lenora_3', '留在大廳', 8), at('bq_hongxiao', 'bq_hongxiao_3', '不下任何指令', 8),
    at('bq_min', 'bq_min_2', '只在頻道裡陪她聊', 8), at('bq_fengfeng', 'bq_fengfeng_3', '兩個人各用一點藥', 8, 'fail'), at('bq_haruka', 'bq_haruka_2', '讓她先睡', 9), at('bq_maggie', 'bq_maggie_3', '不碰噴槍', 4),
    at('bq_sanmao', 'bq_sanmao_1', '只聽，不碰', 1), at('os_echo', 'os_echo_1', '只是陪她坐到天亮', 8), at('os_kajiwara', 'os_kajiwara_1', '坐到天亮', 8), at('vl_moretti', 'vl_moretti_2b', '多住一晚', 8),
    at('ntr_ray', '4', '促成', 8), at('ntr_kuga', '3', '攔下', 8), at('fc_rose', '1', null, 8), at('fc_guard', '3c', '借給阿徹', 8), at('fc_nectar', '2', '婉拒', 24), at('fc_nectar', '3', '把資料帶走', 8),
    at('fc_bare', '1', null, 8), at('fc_bare', '2', null, 4), at('fc_bare', '2a', '旁觀', 4), at('fc_sweetheart', '1', null, 8), at('fc_orihime', '1', null, 2), at('fc_orihime', '1a', null, 2), at('fc_orihime', '1b', null, 2), at('fc_banquet', '2', '只在旁邊看卡蜜拉示範', 2),
    at('oth_dolly', '5', null, 3), at('oth_peach7', '2', '把她藏起來', 8), at('cp_amber', '2', null, 24),
  ])('%s %s %s', (id, node, option, hours, branch) => {
    expect(step(newGame(), id, { node, option, branch }).hours).toBe(hours)
  })
})

describe('不變式 4853：D3、D8、決定 16：結果真的給了', () => {
  it('fc_rose 3 替他付手術費：扣 C$500；fc_festival 3 換目標走到自己的結局', () => {
    const g = newGame()
    commit(g, [{ op: 'cash', delta: 900 } as Change])
    const cash = (): number => g.state.money.cash
    const before = cash()
    step(g, 'fc_rose', { node: '3', option: '替他付手術費', branch: 'success' })
    expect(cash()).toBe(before - 500)
    const f = newGame()
    step(f, 'fc_festival', { node: '3', option: '換一個目標', branch: 'success' })
    expect(has(f, 'fc_festival_end_redirect')).toBe(true)
    expect(quest('fc_festival').nodes.find((n: Rec) => n.id === '3').options[1].success.text).not.toContain('你挑')
  })
  it('fc_eden 園長的候選：伊甸園好感 +20', () => {
    expect(quest('fc_eden').endings.find((e: Rec) => e.id === 'end_heir').reward.effects).toContainEqual({ kind: 'favor', key: 'eden', amount: 20 })
  })
  it('fc_chrome 4b：不給看和給看沒成是兩段字', () => {
    const text = (option: string, branch: Step['branch']): string => {
      const g = newGame()
      step(g, 'fc_chrome', { node: '4c', option, branch })
      expect([has(g, 'fc_chrome_pushed'), has(g, 'fc_chrome_hid_photo')]).toEqual([true, option === '不給她看'])
      const n = quest('fc_chrome').nodes.find((x: Rec) => x.id === '4b')
      return (n.text_if as Rec[]).filter((t) => (t.requires.flags ?? []).every((f: string) => has(g, f)) && !(t.requires.flags_none ?? []).some((f: string) => has(g, f))).map((t) => t.text).join()
    }
    expect(text('不給她看', 'success')).toBe('那張照片還在你的口袋裡，她到最後都沒有看到。')
    expect(text('用交涉給她看照片', 'fail')).toBe('她看過那張照片，卻沒有認出那間教室。')
  })
})

/** 開一件委託，走到第 n 段的現實面、選好路。 */
function runAt(g: Game, def: string | Rec, stage: number, flags: Rec = {}): Rec {
  g.launch('commission', { def } as never)
  calm(g)
  const x = g.state.ext[COMMISSION] as Rec
  const raw = (x.run ?? x) as Rec
  raw.stage = stage
  raw.step = 'face'
  Object.assign(raw, flags)
  g.commit(chooseFace(g.k, g.state, 'meat'))
  calm(g)
  if (readRun(g.state)!.step !== 'play') g.commit(chooseBranch(g.k, g.state, readRun(g.state)!.def.stages[stage - 1]!.faces.meat!.branches.some((b: Rec) => b.kind === 'assault') ? 'assault' : readRun(g.state)!.def.stages[stage - 1]!.faces.meat!.branches[0]!.id))
  calm(g)
  return readRun(g.state)! as Rec
}

describe('不變式 4851、4854：D11、D13、D14、D16：對手、具名敵人、戰敗、地圖', () => {
  it('目標勢力照劇情，不是委託人那一邊', () => {
    const want: Rec = { fc_rose_c_2: 'chrome', fx_mara_c_2: 'nora', fx_chihaya_c_3: 'hizakura', fc_rouge_c_3: 'strippers', fx_lu_c_collect: 'nora', fc_starbelle_c_2: 'hizakura', fc_nora_c_2b: 'hizakura', fx_kuga_c_1a: 'hizakura' }
    for (const [id, f] of Object.entries(want)) expect([id, com(id).target_faction]).toEqual([id, f])
    expect(com('fx_chihaya_c_3').defeat_event).toMatch(/^df_tuning_/)
  })
  it('fc_angel 2a 替公司造勢：對手是伊甸園的公關，不是天使急救自己的；議題牽涉的也是伊甸園', () => {
    const o = quest('fc_angel').nodes.find((n: Rec) => n.id === '2a').opinion.setup
    expect([o.foe, o.strength, o.topic.involves.factions]).toEqual(['pr_eden', 1, ['eden']])
  })
  it('任務線（rg_ 除外）的戰鬥：同一條線的具名敵人有自己的 id，就不用底子的 id 寫名字', () => {
    const nm = new Map(PACK.content.enemy!.filter((e) => String(e.id).startsWith('en_nm_')).map((e) => [e.id as string, e]))
    const used = new Set(PACK.content.quest!.flatMap((q) => (q.nodes as Rec[]).flatMap((n) => [n, ...(n.options ?? [])].flatMap((h: Rec) => [...(h.combat?.foes ?? []), ...(h.netfight?.foes ?? [])].map((f: Rec) => f.en as string)))))
    for (const id of ['en_nm_fc_honey_1', 'en_nm_fc_hizakura_1', 'en_nm_fc_nightingale_1', 'en_nm_fc_rouge_1', 'en_nm_fc_tokko_1', 'en_nm_fc_tokko_2', 'en_nm_oth_peach7_1', 'en_nm_cp_shiori_1']) expect([id, nm.has(id), used.has(id)]).toEqual([id, true, true])
  })
  it.each(['fc_rose_c_2', 'fx_mara_c_2', 'cp_akari_c_2a', 'fx_kuga_c_1a', 'pth_pilot_c_hangar', 'cp_ray_c_2', 'fc_starbelle_c_2', 'cp_penny_c_1', 'fx_chihaya_c_3', 'fc_rouge_c_3', 'fx_lu_c_collect', 'fc_nora_c_2b'])('%s：每一段的現實面都開得起來', (id) => {
    for (const [i, s] of (com(id).stages as Rec[]).entries()) {
      if (!s.faces.meat) continue
      const g = newGame()
      const run = runAt(g, id, i + 1)
      expect([id, i + 1, run.step]).toEqual([id, i + 1, 'play'])
      expect(g.state.maps.instances[run.map]?.def ?? g.state.maps.instances[run.map]).toBeTruthy()
    }
  })
  it('end_gavel_c_loose 的現實面不帶內海專用的戰敗事件', () => {
    const net = new Set(PACK.content.defeat_event!.filter((d) => d.net === true).map((d) => d.id as string))
    expect(net.has(com('end_gavel_c_loose').defeat_event)).toBe(true)
    const i = (com('end_gavel_c_loose').stages as Rec[]).findIndex((s) => s.faces.meat)
    const g = newGame()
    const run = runAt(g, 'end_gavel_c_loose', i + 1)
    expect((g.state.maps.instances[run.map]!.ext as Rec).origin.defeat_event).toBeUndefined()
  })
})

describe('不變式 4850：決定 7：不走成人場景也做得完', () => {
  it.each([['fc_eden_c_member', 'perform'], ['c_persona_honeypot', 'seduce']])('%s', (id, basic) => {
    const def = com(id)
    expect(def.stages.at(-1).faces.meat.goal.alt).toMatchObject({ basic, dc: 19 })
    const g = newGame()
    runAt(g, id, def.stages.length)
    const star = goalAt(g.k, g.state, readRun(g.state)!)!
    if (g.state.maps.at) commit(g, [{ op: 'map.at', to: { map: g.state.maps.at.map, sheet: star.sheet, x: star.at[0], y: star.at[1] } } as Change], 'commission.test_set')
    let done = false
    for (let i = 0; i < 200 && !done; i++) {
      const rs = g.commit(checkGoal(g.k, g.state))
      calm(g)
      done = rs.some((r) => r.action === 'commission.check' && r.outcome.result === 'done')
    }
    expect([id, done]).toEqual([id, true])
  })
})

describe('不變式 4855：決定 14：護送寫得出送的是誰', () => {
  it('任務線與範例的護送（rg_ 除外）都有 who；到終點那一段的目標句與給 AI 的進度都寫', () => {
    const all = PACK.content.commission!.filter((c) => c.kind === 'ct_type_escort' && !String(c.id).startsWith('rg_'))
    expect(all.length).toBeGreaterThan(14)
    for (const c of all) expect([c.id, typeof c.who]).toEqual([c.id, 'string'])
    const g = newGame()
    runAt(g, 'fx_chihaya_c_3', com('fx_chihaya_c_3').stages.length)
    expect(goalView(g.k, g.state, readRun(g.state)!).text).toMatch(/^把槿送到.+。$/)
    expect(hereRunProgressRow(g.k, g.state)).toContain('要護送的是槿')
    expect(hereRunProgressRow(g.k, g.state)).toContain('這一段的目標：把槿送到')
  })
  it('沒寫 who 的照舊', () => {
    const def = JSON.parse(JSON.stringify(com('fx_chihaya_c_3'))) as Rec
    delete def.who
    const g = newGame()
    runAt(g, { ...def, id: 'cm_test_escort' }, def.stages.length)
    expect(goalView(g.k, g.state, readRun(g.state)!).text).not.toContain('槿')
    expect(hereRunProgressRow(g.k, g.state)).not.toContain('要護送的是')
  })
})

describe('不變式 4856：決定 14、15：生成的護送與暗殺', () => {
  const offerOf = (type: string, seed: number): Rec => {
    for (const f of PACK.content.fixer!) {
      const g = newGame()
      const o = generate(g.k, g.state, { fixer: g.k.content.get('fixer', f.id) as never, seed: `f7:${seed}`, type })
      if (o) return o as unknown as Rec
    }
    throw new Error(`沒有中間人給 ${type}`)
  }
  it('簡介與委託都寫同一個人；不同種子抽到不同的人', () => {
    for (const type of ['ct_type_escort', 'ct_type_assassinate']) {
      const seen = new Set<string>()
      for (let s = 1; s <= 8; s++) {
        const o = offerOf(type, s)
        const who = o.commission.who as string
        expect(PACK.content.commission_type!.find((t) => t.id === type)!.who).toContain(who)
        expect(o.brief).toContain(who)
        seen.add(who)
      }
      expect(seen.size).toBeGreaterThan(1)
    }
  })
  it('暗殺：守衛寫目標與護衛；做完寫下場，談妥不是倒下；給 AI 的進度寫目標是誰', () => {
    const c = offerOf('ct_type_assassinate', 1).commission as Rec
    const g = newGame()
    const n = c.stages.length
    const last = c.stages[n - 1].faces.meat
    expect(mainGuardText(g.k, c as never, last).name).toBe(`${c.who}與護衛`)
    if (c.stages[0].faces.meat && n > 1) expect(mainGuardText(g.k, c as never, c.stages[0].faces.meat).name).not.toContain(c.who)
    const run = runAt(g, c, n)
    expect(hereRunProgressRow(g.k, g.state)).toContain(`目標是${c.who}`)
    const fate = (route: Rec, won?: boolean): string => targetFate({ ...run, ...(won ? { won: true } : { won: undefined }), route: [route] } as never)!
    expect(fate({ kind: 'talk', stealth: true })).toContain('答應')
    expect(fate({ kind: 'stealth', stealth: true })).not.toContain('倒下')
    expect(fate({ kind: 'talk', stealth: true }, true)).toContain('倒下')
    const raw = ((g.state.ext[COMMISSION] as Rec).run ?? g.state.ext[COMMISSION]) as Rec
    raw.won = true
    raw.route = [{ stage: n, face: 'meat', branch: 'assault', kind: 'assault' }]
    raw.done = true
    const star = goalAt(g.k, g.state, readRun(g.state)!)
    // 站上 ★ 就自動做完（autopilot）；沒有就自己按
    const rs = star && g.state.maps.at ? commit(g, [{ op: 'map.at', to: { map: g.state.maps.at.map, sheet: star.sheet, x: star.at[0], y: star.at[1] } } as Change], 'commission.test_set') : []
    if (readRun(g.state)?.step === 'play') rs.push(...g.commit(milestone(g.k, g.state)))
    expect(JSON.stringify([rs, g.state.reports ?? []])).toContain(`${c.who}倒下了，從此不會再出現。`)
  })
})

describe('不變式 3053：D5：任務點的玩家文字沒有規格', () => {
  it('物品規格、規矩註記、輿論戰的強度與回合、結局走向', () => {
    const bad = /獨特[^，。；「]{0,8}「|」，(?:IV|V|I{1,3}) 級|（(?:欠的要還|帶子不外流|翻了的人不補槍|東西歸帶頭的分|下一步在家裡|選做)|強度 \d|強度是 \d|[六四]回合|\d 回合|這條線關閉|這條線失敗|這條線直接進|結局照|要地事件|具名敵人|三種試法/
    const out: string[] = []
    for (const q of PACK.content.quest!) for (const n of q.nodes as Rec[]) {
      const texts = [n.title, n.text, ...(n.text_if ?? []).map((t: Rec) => t.text)] as Array<string | undefined>
      for (const h of [n, ...(n.options ?? [])] as Rec[]) texts.push(h === n ? undefined : h.label, h === n ? undefined : h.text, h.success?.text, h.fail?.text)
      for (const t of texts) if (t && bad.test(t)) out.push(`${q.id} ${n.id}｜${t.slice(0, 80)}`)
    }
    expect(out).toEqual([])
  })
})
