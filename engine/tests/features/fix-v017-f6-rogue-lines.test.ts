// v0.1.7 F6 流竄 AI 線（dev/work/fix-v017-waves.md；使用者 2026-12-26 決定 6、8、10、11）。不變式 4848～4852：
//   1. 42 條流竄 AI 線，從頭到每一個走得到的結局，引擎各走一次：每一步站在它寫的地方開得了、照旗標的順序做得完；做完的就是那個結局。
//      檢定真的擲（固定種子，擲到要的那一支為止）；戰鬥、輿論戰、委託、場景只交回結果，不打。
//   2. 結局寫的每一個結局都走得到（沒有死結局）。
//   3. 決定 6：非成人的選項失敗不會走到結局，可以再試（這一線的每一條都查）。
//   4. 決定 10：流竄 AI 本人在場的步驟不寫現實的地點：帶牠的成人場景、又寫了 at 的點，地點是牆外的群落。
//   5. 決定 11：rg_everyone 走完兩個牽到澪的結局之後認識澪（npcs.knows），而且 bq_mio 的開頭條件只差親密度。
//   6. 手畫地圖的樓梯、電梯：至少一個鄰格走得上去、又不是連接格；辦公樓層從大廳上到目標樓層，走得到主管室與頂層。
//   7. D14：內海專用（net: true）的戰敗事件不帶進現實面的副本。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Launch, Report, ReportDraft } from '../../src'
import { Game, endActivity, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { EXT as COMMISSION, checkBlock, checkGoal, chooseBranch, chooseFace, goalAt, readRun } from '../../src/features/commission'
import { knows } from '../../src/features/npcs'
import { END_TAG, NODE_TAG, actNode } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { nodeOpenBlock, openNode } from '../../src/features/quest/run'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 600_000 })
type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const LINES = PACK.content.quest!.filter((q) => q.id.startsWith('rg_'))
const quest = (id: string): Rec => PACK.content.quest!.find((q) => q.id === id)!
const FEATURES = allFeatures()

// ---- 找路（只看這條線自己的旗標；別的條件由下面的 grant 準備） ----

interface Step { node: string; option: string | null; branch: 'success' | 'fail' }
interface At { done: string[]; flags: string[]; path: Step[] }

function pathsTo(q: Rec): Map<string, Step[]> {
  const out = new Map<string, Step[]>()
  const own = new Set<string>()
  for (const n of q.nodes as Rec[]) for (const h of [n, ...(n.options ?? [])] as Rec[]) for (const o of [h.success, h.fail, ...(h.extra ?? [])]) for (const f of o?.set_flags ?? []) own.add(f)
  const can = (r: Rec | undefined, flags: Set<string>): boolean =>
    ((r?.flags ?? []) as string[]).every((f) => !own.has(f) || flags.has(f))
    && (!r?.flags_any || (r.flags_any as string[]).some((f) => !own.has(f) || flags.has(f)))
    && !((r?.flags_none ?? []) as string[]).some((f) => flags.has(f))
  const seen = new Set<string>()
  const queue: At[] = [{ done: [], flags: [], path: [] }]
  while (queue.length) {
    const s = queue.shift()!
    const key = `${[...s.done].sort().join()}|${[...s.flags].sort().join()}`
    if (seen.has(key)) continue
    seen.add(key)
    const flags = new Set(s.flags)
    for (const n of q.nodes as Rec[]) {
      if (s.done.includes(n.id) || !can(n.requires, flags)) continue
      for (const o of (n.options ?? [null]) as Array<Rec | null>) {
        if (o && !can(o.requires, flags)) continue
        const h = o ?? n
        for (const branch of ['success', 'fail'] as const) {
          const r = h[branch] as Rec | undefined
          if (branch === 'fail' && (!r || r.retry)) continue
          const path = [...s.path, { node: n.id, option: o ? o.label : null, branch }]
          if (r?.complete) {
            if (!out.has(r.complete)) out.set(r.complete, path)
            continue
          }
          queue.push({ done: [...s.done, n.id], flags: [...new Set([...s.flags, ...(r?.set_flags ?? [])])], path })
        }
      }
    }
  }
  return out
}

// ---- 用引擎走 ----

function newGame(): Game {
  const g = new Game({ features: FEATURES, content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: PACK.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 17 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '測試', role: 'pc', gender: 'female', sink: 120 } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  // 甲板、載具不是這裡要測的：當成有
  const test = g.k.conditions.test.bind(g.k.conditions)
  g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'has_deck' || c?.kind === 'has_vehicle' ? true : test(c as never, ctx))) as never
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

/** 做一步到要的那一支；回最後交出的那些報告。 */
function play(g: Game, q: Rec, step: Step, trail: string[]): Report[] {
  const n = q.nodes.find((x: Rec) => x.id === step.node)!
  const opt = step.option !== null ? n.options.find((x: Rec) => x.label === step.option)! : null
  grant(g, n.requires)
  grant(g, opt?.requires)
  stand(g, n.at)
  const where = `${q.id} ${trail.join(' → ')} → ${step.node} ${step.option ?? ''}`
  calm(g)
  const why = nodeOpenBlock(g.k, g.state, q.id, step.node)
  expect([where, why]).toEqual([where, null])
  const opened = bare(openNode(g.k, g.state, q.id, step.node))
  let reports = g.commit(opened.draft)
  if (reports.some((r) => r.timeline.some((b) => b.tag === NODE_TAG))) return reports
  if (opened.launch.length > 0) return hand(g, opened.launch, step.branch)
  // 檢定：擲到要的那一支（草稿是純函式，沒擲到就把固定亂數往前推一格再算）
  const outcomeOf = (d: ReportDraft): unknown => (d.timeline.find((b) => b.tag === NODE_TAG)?.data as Rec | undefined)?.outcome
  let d = bare(actNode(g.k, g.state, step.option ?? undefined))
  const checked = (opt ?? n).check !== undefined
  for (let i = 0; checked && i < 400; i++) {
    if ((step.branch === 'success' && d.launch.length > 0) || outcomeOf(d.draft) === step.branch) break
    commit(g, [{ op: 'rng', advance: 1 } as Change])
    d = bare(actNode(g.k, g.state, step.option ?? undefined))
  }
  reports = g.commit(d.draft)
  return [...reports, ...hand(g, d.launch, step.branch)]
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

function walk(g: Game, id: string, path: Step[]): string | null {
  const q = JSON.parse(JSON.stringify(quest(id))) as Rec
  const s = readStore(g.state)
  s.active[id] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  // 錢不夠的選項選不了（v0.1.7）：先給夠
  commit(g, [storeChange(s) as Change, { op: 'cash', delta: 50_000 } as Change, { op: 'cred', delta: 50_000 } as Change])
  const trail: string[] = []
  for (const [i, step] of path.entries()) {
    const rs = play(g, q, step, trail)
    trail.push(`${step.node}${step.option ? `「${step.option}」` : ''}`)
    if (i === path.length - 1) {
      const end = rs.flatMap((r) => r.timeline).find((b) => b.tag === END_TAG)
      return ((end?.data as Rec | undefined)?.ending as string | undefined) ?? null
    }
  }
  return null
}

describe('不變式 4848：流竄 AI 線：引擎從頭走到每個結局', () => {
  it.each(LINES.map((q) => q.id as string))('%s', (id) => {
    const q = quest(id)
    const paths = pathsTo(q)
    // rg_majesty 的「坐過」疊在另外兩個結局之一上（QUESTS 的設計備註），只立旗標、不單獨走完
    expect([...paths.keys()].sort()).toEqual((q.endings as Rec[]).map((e) => e.id as string).filter((e) => !(id === 'rg_majesty' && e === 'end_sat')).sort())
    for (const [ending, path] of paths) expect([id, ending, walk(newGame(), id, path)]).toEqual([id, ending, ending])
  })
})

describe('不變式 4849～4851：決定 6、10、11 與 D14', () => {
  it('決定 6：流竄 AI 線沒有一個「非成人選項失敗」落到只有成人選項走得到的結局；點名的三處可以再試', () => {
    const bad: string[] = []
    for (const q of LINES) for (const n of q.nodes as Rec[]) {
      const adult = new Set(((n.options ?? []) as Rec[]).filter((o) => o.adult_scene).map((o) => o.success?.complete).filter(Boolean))
      for (const o of (n.options ?? []) as Rec[]) if (!o.adult_scene && o.fail?.complete && adult.has(o.fail.complete)) bad.push(`${q.id} ${n.id} ${o.label}`)
    }
    expect(bad).toEqual([])
    for (const [id, nid] of [['rg_onemore', '5'], ['rg_everyone', '6'], ['rg_alleyes', '4']] as const) {
      const tries = (quest(id).nodes.find((n: Rec) => n.id === nid)!.options as Rec[]).filter((o) => !o.adult_scene && o.fail)
      expect([id, tries.length > 0, tries.every((o) => o.fail.retry === true && !o.fail.complete)]).toEqual([id, true, true])
    }
  })

  it('決定 10：帶流竄 AI 本人的成人場景、又寫了地點的步驟，地點是牆外的群落（net），不是街區', () => {
    const rogues = new Set(LINES.map((q) => String(q.start?.rogue).replace(/^ai_/, 'npc_')).filter((id) => PACK.content.npc!.some((n) => n.id === id)))
    expect(rogues.size).toBeGreaterThan(30)
    const wrong: string[] = []
    for (const q of LINES) for (const n of q.nodes as Rec[]) {
      const who = [n, ...(n.options ?? [])].flatMap((h: Rec) => (h.adult_scene?.circles ?? []).flat())
      if (n.at && n.at.where !== 'net' && who.some((x: string) => rogues.has(x))) wrong.push(`${q.id} ${n.id} ${JSON.stringify(n.at)}`)
    }
    expect(wrong).toEqual([])
  })

  it('決定 11：rg_everyone 的兩個結局走完都認識澪；bq_mio 的開頭除了親密度與時段都成立', () => {
    for (const [ending, path] of pathsTo(quest('rg_everyone'))) {
      const g = newGame()
      expect(knows(g.state, 'npc_mio')).toBe(false)
      expect(walk(g, 'rg_everyone', path)).toBe(ending)
      expect([ending, knows(g.state, 'npc_mio')]).toEqual([ending, true])
      const any = quest('bq_mio').start.requires.flags_any as string[]
      expect([ending, any.some((f) => g.state.flags[`story:${f}`] !== undefined || g.state.flags[f] !== undefined)]).toEqual([ending, true])
    }
  })

  it('決定 7：rg_ako_c_standin、rg_lounge_c_guest 最後一段站在 ★ 用一次檢定也過得去；沒過警戒上升、可以再試；沒站在 ★ 擋下', () => {
    for (const [id, basic, dc] of [['rg_ako_c_standin', 'negotiate', 19], ['rg_lounge_c_guest', 'perform', 16]] as const) {
      const def = PACK.content.commission!.find((c) => c.id === id)!
      expect(def.stages.at(-1).faces.meat.goal.alt).toMatchObject({ basic, dc })
      let failed = false
      for (let seed = 1; seed < 60 && !failed; seed++) {
        const g = newGame()
        commit(g, [{ op: 'rng', advance: seed } as Change])
        g.launch('commission', { def: id })
        calm(g)
        const x = g.state.ext[COMMISSION] as Rec
        const run = readRun(g.state)! as Rec
        const raw = (x.run ?? x) as Rec
        raw.stage = run.def.stages.length
        g.commit(chooseFace(g.k, g.state, 'meat'))
        calm(g)
        if (readRun(g.state)!.step !== 'play') g.commit(chooseBranch(g.k, g.state, 'assault'))
        calm(g)
        expect(checkBlock(g.k, g.state)).toMatch(/^要先走到.*才能動手。$/)
        const star = goalAt(g.k, g.state, readRun(g.state)!)!
        const at = g.state.maps.at!
        commit(g, [{ op: 'map.at', to: { map: at.map, sheet: star.sheet, x: star.at[0], y: star.at[1] } } as Change], 'commission.test_set')
        expect(checkBlock(g.k, g.state)).toBeNull()
        const map = readRun(g.state)!.map!
        const alert = (): number => g.state.meters.alert?.[map] ?? 0
        let done = false
        for (let i = 0; i < 80 && !done; i++) {
          const before = alert()
          const rs = g.commit(checkGoal(g.k, g.state))
          calm(g)
          done = rs.some((r) => r.action === 'commission.check' && r.outcome.result === 'done')
          if (!done) { failed = true; expect(alert()).toBeGreaterThanOrEqual(Math.min(100, before + 1)); expect(checkBlock(g.k, g.state)).toBeNull() }
          // 過了：最後一段做完，委託照場景達成目的那一條路收尾
          else expect(rs.some((r) => r.action?.startsWith('commission.') === true && r !== rs[0]) || readRun(g.state)?.scene === 'done').toBe(true)
        }
        expect(done).toBe(true)
        expect(readRun(g.state)?.step).not.toBe('play')
      }
      expect([id, failed]).toEqual([id, true])
    }
  })

  it('D14：內海專用的戰敗事件不帶進現實面的戰鬥；一般的照帶', () => {
    const net = new Set(PACK.content.defeat_event!.filter((d) => d.net === true).map((d) => d.id as string))
    const start = (id: string): unknown => {
      const g = newGame()
      g.launch('commission', { def: id })
      calm(g)
      g.commit(chooseFace(g.k, g.state, 'meat'))
      calm(g)
      if (readRun(g.state)!.step !== 'play') g.commit(chooseBranch(g.k, g.state, 'assault'))
      const ext = g.state.maps.instances[readRun(g.state)!.map!]!.ext as Rec
      return ext.origin.defeat_event
    }
    for (const id of ['rg_majesty_c_3', 'rg_alleyes_c_3', 'rg_firstsight_c_skin', 'rg_unit07_c_serial']) {
      expect(net.has(PACK.content.commission!.find((c) => c.id === id)!.defeat_event)).toBe(true)
      expect([id, start(id)]).toEqual([id, undefined])
    }
    expect(start('rg_encore_c_tape')).toBe(PACK.content.commission!.find((c) => c.id === 'rg_encore_c_tape')!.defeat_event)
  })
})

describe('不變式 4852：手畫地圖的樓梯（map_office_floor；待修清單「樓梯來回跳」）', () => {
  const maps = PACK.content.special_map!
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
  const linksOf = (s: Rec): Map<string, string> => new Map((s.links ?? []).flatMap((l: Rec) => l.at.map((p: number[]) => [p.join(), l.to as string])))
  const free = (s: Rec, x: number, y: number): boolean => s.layout[y]?.[x] !== undefined && !'#%'.includes(s.layout[y][x])

  it('每一個連接格至少一個鄰格走得上去、又不是連接格', () => {
    const stuck: string[] = []
    for (const m of maps) for (const s of m.sheets as Rec[]) {
      const links = linksOf(s)
      for (const key of links.keys()) {
        const [x, y] = key.split(',').map(Number) as [number, number]
        if (!near.some(([dx, dy]) => free(s, x + dx, y + dy) && !links.has(`${x + dx},${y + dy}`))) stuck.push(`${m.id}/${s.id} (${key})`)
      }
    }
    expect(stuck).toEqual([])
  })

  it('辦公樓層：從大廳上來的那一格，不踩別的樓梯就走得到目標樓層每一個不上鎖的標記；頂層也一樣', () => {
    const m = maps.find((x) => x.id === 'map_office_floor')!
    for (const [id, from] of [['floor', 'lobby'], ['top', 'floor']] as const) {
      const s = m.sheets.find((x: Rec) => x.id === id) as Rec
      const links = linksOf(s)
      const land = [...links].find(([, to]) => to === from)![0]
      const seen = new Set([land])
      const queue = [land]
      while (queue.length) {
        const [x, y] = queue.pop()!.split(',').map(Number) as [number, number]
        for (const [dx, dy] of near) {
          const k = `${x + dx},${y + dy}`
          // 上鎖的門當成打得開（撬鎖另外算）
          const ch = s.layout[y + dy]?.[x + dx]
          if (seen.has(k) || ch === undefined || ch === '#' || (links.has(k) && k !== land)) continue
          seen.add(k)
          queue.push(k)
        }
      }
      expect([id, (s.cells as Rec[]).filter((c) => !seen.has(c.at.join())).map((c) => c.id)]).toEqual([id, []])
    }
  })
})
