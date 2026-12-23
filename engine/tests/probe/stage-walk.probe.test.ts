// 探針：正式世界委託階段的走路斷點（工單 PROBE-stage-walk）。
//   B-八1  委託階段 walkTo(post／goal) 回「走不到那裡」或「這個階段沒有開這一面」：標記在哪、入口到不到、是資料還是用法；
//          另對所有正式包 special_map（fits 有東西的）靜態掃：E 到 post／goal 候選（G、T、X…）的可達性。
//   B-八2  守備砍到 2 個之後單人穿建議裝備打不打得贏：隊伍、裝備、ranks、AI 逐項對照。
// 只讀不寫 engine/src。輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/stage-walk.probe.test.ts

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { accept, board, go, jobOf, latestJob } from '../../src/features/fixer'
import { payOptions } from '../../src/features/fixer/board'
import { acceptDefeat, defeatOf } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { chooseBranch, chooseFace, readRun, retreat } from '../../src/features/commission'
import { fightOut } from '../../src/testkit/scenarios'
import { sceneAct, sceneRawOf } from '../../src/features/scene'
import { equip, unequip } from '../../src/features/gear/equip'
import { gearOf } from '../../src/features/gear/model'
import { DEFAULT_LEGEND, CELL_TRAITS } from '../../src/core/grid/model'

vi.setConfig({ testTimeout: 280_000 })

const OUT = process.env.PROBE_OUT
const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const L: string[] = []
const w = (...s: string[]): void => void L.push(...(s.length ? s : ['']))
const short = (v: unknown, n = 300): string => { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.length > n ? `${s.slice(0, n)}…` : s }

function newFormal(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] }; suggested?: { gear?: Array<{ id: string; qty?: number }>; bridge?: string } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  const sg = o?.suggested
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}),
  } as CreationDraft
}

function clear(g: Game): number {
  let n = 0
  while (eventView(g.k, g.state) && n < 20) {
    const ev = eventView(g.k, g.state)!
    const o = ev.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
    n++
  }
  return n
}

function place(g: Game, block: string): void {
  const district = String(FORMAL.content.block!.find((b) => b.id === block)?.district ?? '')
  g.commit({ kind: 'system', action: 'probe.place', location: {}, party: [], timeline: [], changes: [{ op: 'location', to: { district, block } }], outcome: { result: 'ok', summary: 'probe' } } as never)
}

function takeDefeat(g: Game): string {
  const d = defeatOf(g.state)
  for (let i = 0; i < 30 && defeatOf(g.state); i++) {
    const ev = eventView(g.k, g.state)
    if (ev) { const o = ev.options.find((x) => !x.locked); if (!o) throw new Error('戰敗事件選項都鎖'); g.commit(chooseOption(g.k, g.state, o.id)); continue }
    if (sceneRawOf(g.state)) { g.commit(sceneAct(g.k, g.state, { kind: 'stop' })); continue }
    g.commit(acceptDefeat(g.k, g.state))
  }
  return d?.event ?? '(無戰敗事件)'
}

// ---------------- 靜態：版面與可達性 ----------------

type Cell = { id: string; at: [number, number]; mark: string; kind?: string; name?: string }
type Sheet = { id: string; size: [number, number]; layout: string[]; cells?: Cell[]; links?: Array<{ at: Array<[number, number]>; to: string; land?: [number, number] }> }
type SMap = { id: string; name: string; kind: string; fits?: string[]; sheets: Sheet[] }
const SMAPS = FORMAL.content.special_map as unknown as SMap[]

const kindOf = (ch: string): string | undefined => (DEFAULT_LEGEND as Record<string, string>)[ch]
const walkable = (ch: string): boolean => { const k = kindOf(ch); return k !== undefined && (CELL_TRAITS as Record<string, { walk: boolean }>)[k]?.walk === true }
const lockedCh = (ch: string): boolean => { const k = kindOf(ch); return k !== undefined && (CELL_TRAITS as Record<string, { locked?: boolean }>)[k]?.locked === true }

/** 從 (sx,sy) 在同一張圖上 BFS；withKey 為真時上鎖的門（%）也過。回傳可達格集合（"x,y"）。單張圖，不跨連接格。 */
function reach(sh: Sheet, start: [number, number], withKey: boolean, linkCells: Set<string> = new Set()): Set<string> {
  const seen = new Set<string>([`${start[0]},${start[1]}`])
  const q: Array<[number, number]> = [start]
  while (q.length) {
    const [x, y] = q.shift()!
    // 連接格：踩上去就換圖，不再往下走（起點除外）
    if (linkCells.has(`${x},${y}`) && !(x === start[0] && y === start[1])) continue
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const nx = x + dx, ny = y + dy
      const ch = sh.layout[ny]?.[nx]
      if (ch === undefined || seen.has(`${nx},${ny}`)) continue
      if (!(walkable(ch) || (withKey && lockedCh(ch)))) continue
      seen.add(`${nx},${ny}`)
      q.push([nx, ny])
    }
  }
  return seen
}

const grid = (sh: Sheet): string => sh.layout.map((r, y) => `${String(y)} ${r}`).join('\n')

/**
 * 把背包裡的武器與護甲都穿到主角身上。0go／0hj 起，夥伴手上的槍在共用的背包裡，主角不能直接拿：
 * 要先請夥伴卸下（unequip 夥伴）再裝備。探針原本要驗的是「主角穿好建議裝備」，所以照新規則先卸再穿，不是跳過。
 */
function equipAllForPc(g: Game, inv: Array<{ id: string; uid?: string }>, onFail?: (id: string, e: Error) => void): void {
  for (const s of inv.filter((x) => /^wpn_|^arm_/.test(x.id))) {
    const what = s.uid ?? s.id
    try {
      for (const other of Object.keys(g.state.actors)) {
        if (other === 'pc') continue
        const og = gearOf(g.state, other)
        if (![...Object.values(og.carry), ...Object.values(og.worn)].includes(what)) continue
        // 人在身邊才能請她卸下（gear/reach.ts）：不在隊上的先入隊、卸完再離隊
        const party = (remove: boolean) => g.commit({ kind: 'system', action: 'probe.party', location: {}, party: [], timeline: [], changes: [{ op: 'party', id: other, ...(remove ? { remove: true } : {}) }], outcome: { result: 'ok', summary: 'probe' } } as never)
        const away = !g.state.party.includes(other)
        if (away) party(false)
        g.commit(unequip(g.k, g.state, other, what))
        if (away) party(true)
      }
      g.commit(equip(g.k, g.state, 'pc', what))
    } catch (e) {
      if (!onFail) throw e
      onFail(s.id, e as Error)
    }
  }
}

// ---------------- B-八1：重現 ----------------

describe('PROBE-stage-walk', () => {
  it('B-八1 hive 重現與逐步追蹤', async () => {
    const g = newFormal()
    const draft = draftFor(g, 'hive')
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
    clear(g)
    const inv = g.state.inventory.map((s) => ({ id: s.id, uid: (s.data as { uid?: string } | undefined)?.uid }))
    equipAllForPc(g, inv)
    const fixerId = String((FORMAL.content.origin!.find((o) => o.id === 'hive') as { fixer?: string }).fixer ?? '')
    const fixerRow = FORMAL.content.fixer!.find((x) => x.id === fixerId) as { npc: string }
    const view = board(g.k, g.state, fixerId)
    type Row = { id: string; fixer: string; block?: string | null; offer: { commission: { stages?: { faces?: Record<string, unknown> }[] } } }
    const row = (view.offers as unknown as Row[]).find((r) => !r.block && !!r.offer.commission?.stages?.[0]?.faces?.meat)!
    const opts = payOptions(g.k, row.offer as never, fixerRow.npc)
    g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0])!.id } as never))
    const job = latestJob(g.state)!
    const jobId = job.id
    const c = job.commission as unknown as { id: string; stages: Array<{ name?: string; faces: Record<string, { map?: string; sheet?: string; post?: string; goal?: { kind: string; at: string }; encounter?: string[]; branches?: Array<{ id: string; kind: string; entry?: string }> }> }>; block?: string }
    w('## B-八1 hive 重現', '', `- 委託 ${job.title}（${c.id}），街區 ${c.block ?? '無'}`)
    c.stages.forEach((s, i) => w(`- 階段 ${i + 1}「${s.name}」開的面：${Object.keys(s.faces).join('、')}；meat=${short(s.faces.meat, 700)}`))
    if (typeof c.block === 'string' && c.block) place(g, c.block)
    clear(g)
    g.commit(go(g.k, g.state, jobId))
    clear(g)
    w('', '### 逐階段（照冒煙 playStageSafe：chooseFace → chooseBranch → 砍成 2 → 打 → walkTo post → walkTo goal）', '')
    for (let round = 1; round <= 5 && jobOf(g.state, jobId)?.status === 'active'; round++) {
      const run = readRun(g.state)
      if (!run) { w(`- 第 ${round} 圈：沒有 run，停`); break }
      const stg = run.def.stages[run.stage - 1]!
      w('', `#### 第 ${round} 圈：階段 ${run.stage}「${stg.name}」 step=${run.step} face=${run.face ?? '無'} 開的面=${Object.keys(stg.faces).join('、')}`)
      if (run.step !== 'branch') {
        try { g.commit(chooseFace(g.k, g.state, 'meat')); w('- chooseFace meat：成功') } catch (e) { w(`- chooseFace meat：被擋「${(e as Error).message}」（step=${readRun(g.state)?.step}）`) ; break }
      } else w('- step=branch：跳過 chooseFace')
      clear(g)
      try { g.commit(chooseBranch(g.k, g.state, 'assault')); w('- chooseBranch assault：成功') } catch (e) { w(`- chooseBranch assault：被擋「${(e as Error).message}」`); break }
      clear(g)
      const at = g.state.maps.at!
      const inst = g.state.maps.instances[at.map] as unknown as { def: string; ext: { guards: Record<string, { foes: unknown[] }> } }
      const sm = SMAPS.find((m) => m.id === inst.def)!
      const sh = sm.sheets.find((s) => s.id === at.sheet)!
      const meat = stg.faces.meat as unknown as { post?: string; goal?: { kind: string; at: string } }
      w(`- 站在 ${inst.def}/${at.sheet} (${at.x},${at.y})；post=${meat.post ?? '(未寫，取第一個 G)'}；goal=${short(meat.goal)}；守備 ${short(Object.fromEntries(Object.entries(inst.ext.guards).map(([k, v]) => [k, v.foes.length])))}`)
      w('```', grid(sh), '```')
      const here: [number, number] = [at.x, at.y]
      const rNo = reach(sh, here, false), rKey = reach(sh, here, true)
      for (const [label, id] of [['post', meat.post], ['goal', meat.goal?.at]] as const) {
        if (!id) continue
        const cell = sh.cells?.find((x) => x.id === id)
        const k = cell ? `${cell.at[0]},${cell.at[1]}` : ''
        w(`- ${label} ${id}：${cell ? `(${k}) mark=${cell.mark}` : '這張圖上沒有這個標記'}；從站的位置可達（不帶鑰匙）=${rNo.has(k)}；帶鑰匙=${rKey.has(k)}`)
      }
      for (const gd of Object.values(inst.ext.guards)) gd.foes = gd.foes.slice(0, 2)
      let lost = false
      const fight = async (): Promise<void> => {
        for (let i = 0; i < 6 && g.battle; i++) {
          const r = await fightOut(g)
          w(`- 戰鬥：${r?.outcome}`)
          if (r?.outcome !== 'win') { lost = true; return }
          clear(g)
        }
      }
      await fight()
      for (const [label, id] of [['post', meat.post], ['goal', meat.goal?.at]] as const) {
        if (lost || !id || readRun(g.state)?.step !== 'play') continue
        const cell = sh.cells?.find((x) => x.id === id)
        const cur = g.state.maps.at!
        w(`- walkTo ${label} ${id} 之前站在 ${cur.sheet}(${cur.x},${cur.y})`)
        const r = g.gridMove(cell ? [cell.at[0], cell.at[1]] : [-1, -1])
        w(`  - 結果 ${r.status}${r.reason ? `：${r.reason}` : ''}`)
        clear(g)
        await fight()
      }
      if (lost) { const ev = takeDefeat(g); w(`- 輸了，戰敗事件 ${ev}；委託 ${jobOf(g.state, jobId)?.status}；run step=${readRun(g.state)?.step}`) }
      w(`- 本圈之後：委託 ${jobOf(g.state, jobId)?.status}；run ${short(readRun(g.state) ? { stage: readRun(g.state)!.stage, step: readRun(g.state)!.step, face: readRun(g.state)!.face } : null)}`)
      if (!lost && readRun(g.state)?.step === 'play') { w('- （階段還在 play：目標沒達成，停）'); const rv = readRun(g.state)!; w(`  - run ${short(rv, 500)}`); break }
    }
    if (readRun(g.state)) g.commit(retreat(g.k, g.state))
  })

  // ---------------- B-八1：靜態掃描 ----------------
  it('B-八1 所有有 fits 的 special_map：E 到 G、T、X、K 的可達性', () => {
    w('', '## B-八1 靜態掃描：special_map（fits 有東西）', '')
    const maps = SMAPS.filter((m) => (m.fits ?? []).length > 0)
    w(`- 共 ${maps.length} 張圖（全部 ${SMAPS.length} 張）`)
    // 引擎放行：walk 為真的格子；% 要憑證或接管控制區。可達性分兩種：不帶鑰匙、帶鑰匙。
    // 只看委託會用到的：post 是任一個 G、目標是 X（reach 類）或 T（take、check）；入口是任一個 E（生成器各自亂數抽，不看能不能到）。
    // 連接格（links）踩上去就換圖，所以在圖內算可達時當終點、不穿過去。
    let bad = 0
    let pairs = 0
    let badPairs = 0
    for (const m of maps) {
      const msgs: string[] = []
      for (const sh of m.sheets) {
        const entries = (sh.cells ?? []).filter((c) => c.mark === 'E')
        const posts = (sh.cells ?? []).filter((c) => c.mark === 'G')
        const goals = (sh.cells ?? []).filter((c) => c.mark === 'X' || c.mark === 'T')
        const linkSet = new Set((sh.links ?? []).flatMap((l) => l.at.map((a) => `${a[0]},${a[1]}`)))
        for (const e of entries) {
          const rKey = reach(sh, e.at, true, linkSet), rNo = reach(sh, e.at, false, linkSet)
          for (const [label, ts] of [['post(G)', posts], ['goal(X/T)', goals]] as const) {
            const never = ts.filter((t) => !rKey.has(`${t.at[0]},${t.at[1]}`))
            const keyOnly = ts.filter((t) => rKey.has(`${t.at[0]},${t.at[1]}`) && !rNo.has(`${t.at[0]},${t.at[1]}`))
            pairs += ts.length; badPairs += never.length
            if (never.length) msgs.push(`  - 圖 ${sh.id} 入口 ${e.id}${short(e.at)} 到 ${label} 走不到（連憑證也不行）：${never.map((t) => `${t.id}${short(t.at)}`).join('、')}`)
            if (keyOnly.length) msgs.push(`  - 圖 ${sh.id} 入口 ${e.id}${short(e.at)} 到 ${label} 要憑證／撬鎖／接管：${keyOnly.map((t) => `${t.id}${short(t.at)}`).join('、')}`)
          }
        }
        if (!entries.length) msgs.push(`  - 圖 ${sh.id} 沒有 E 入口`)
        if (!posts.length) msgs.push(`  - 圖 ${sh.id} 沒有 G`)
      }
      if (msgs.length) { bad++; w(`- ${m.id}（${m.name}，fits ${m.fits!.join('/')}，${m.sheets.length} 張圖）`, ...msgs) }
    }
    w(`- 有問題的圖 ${bad} / ${maps.length}；（入口, 目標）組合 ${pairs} 個，連憑證都走不到的 ${badPairs} 個`)
    expect(true).toBe(true)
  })

  // ---------------- B-八2 / 全出身逐階段 ----------------
  // variant：smoke＝照冒煙的順序（建角、穿、睡覺、換衣服、接委託、出發）；plain＝上一個探針的順序（建角、穿、接委託、出發，不睡不換衣服）
  for (const origin of ORIGINS) for (const variant of ['smoke', 'plain'] as const) {
    it(`B-八2 ${origin} ${variant}`, async () => {
      w('', `## 全出身逐階段 ${origin}（${variant === 'smoke' ? '冒煙順序：穿→睡→換衣服→接→出發' : '上一個探針順序：穿→接→出發'}）`, '')
      const g = newFormal()
      const draft = draftFor(g, origin)
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      clear(g)
      const inv = g.state.inventory.map((s) => ({ id: s.id, uid: (s.data as { uid?: string } | undefined)?.uid }))
      w(`- 建議裝備 ${short(draft.gear)}；背包的武器與護甲 ${short(inv.filter((x) => /^wpn_|^arm_/.test(x.id)).map((x) => `${x.id}#${x.uid}`))}`)
      equipAllForPc(g, inv, (id, e) => w(`- equip ${id} 失敗：${e.message}`))
      w(`- 穿好之後 gear：${short(gearOf(g.state, 'pc'), 600)}`)
      if (variant === 'smoke') {
        const { sleepDraft } = await import('../../src/features/rest')
        const { dressDraft } = await import('../../src/features/gear/dress')
        g.commit(sleepDraft(g.k, g.state))
        clear(g)
        const kit = (FORMAL.content.origin!.find((o) => o.id === origin) as { kit_free?: { id: string }[] }).kit_free
        const wear = kit?.find((x) => x.id.startsWith('wear_'))
        if (wear) g.commit(dressDraft(g.k, g.state, { items: [{ item: wear.id }], by: '主角自己', until: 'manual' } as never))
        w(`- 睡覺、換衣服（${wear?.id ?? '無'}）之後 gear：${short(gearOf(g.state, 'pc'), 600)}`)
      }
      const fixerId = String((FORMAL.content.origin!.find((o) => o.id === origin) as { fixer?: string }).fixer ?? '')
      const fixerRow = FORMAL.content.fixer!.find((x) => x.id === fixerId) as { npc: string }
      const view = board(g.k, g.state, fixerId)
      type Row = { id: string; fixer: string; block?: string | null; offer: { commission: { stages?: { faces?: Record<string, unknown> }[] } } }
      const row = (view.offers as unknown as Row[]).find((r) => !r.block && !!r.offer.commission?.stages?.[0]?.faces?.meat)
      if (!row) { w('- 看板沒有地面面的委託'); return }
      const opts = payOptions(g.k, row.offer as never, fixerRow.npc)
      g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0])!.id } as never))
      const job = latestJob(g.state)!
      const jobId = job.id
      const c = job.commission as unknown as { block?: string; main?: string; stages: Array<{ name?: string; faces: Record<string, { map?: string; sheet?: string; post?: string; goal?: { kind: string; at: string }; encounter?: string[]; branches?: Array<{ id: string; entry?: string; need?: unknown }> }> }> }
      w(`- 委託 ${job.title}（${job.id}）；main=${(job.commission as unknown as { main?: string }).main}`)
      c.stages.forEach((s, i) => { const m = s.faces.meat; w(`  - 階段 ${i + 1}「${s.name}」面：${Object.keys(s.faces).join('、')}；meat：${m ? `${m.map}/${m.sheet} post=${m.post} goal=${short(m.goal)} entries=${short(m.branches?.map((b) => `${b.id}:${b.entry}`))} 遭遇=${short(m.encounter)}` : '（沒有）'}`) })
      if (typeof c.block === 'string' && c.block) place(g, c.block)
      clear(g)
      g.commit(go(g.k, g.state, jobId))
      clear(g)
      const unitsDump = (): string => {
        const us = ((g.state as unknown as { battle?: { units?: Record<string, unknown> } }).battle?.units) ?? {}
        return short(Object.values(us).map((u) => { const x = u as { id: string; side?: string; hp?: { now: number; max?: number }; armor?: number; name?: string; weapons?: Array<{ name: string; dice: number; flat: number; hit: number }>; wield?: unknown; ai?: unknown }; return `${x.id}/${x.side}/${x.name}/hp${x.hp?.now}/arm${x.armor}/${x.weapons?.map((q) => `${q.name} ${q.dice}d+${q.flat}h${q.hit}`).join('+') ?? '無武器'}` }), 1400)
      }
      let lost = false
      const fight = async (label: string): Promise<void> => {
        for (let i = 0; i < 6 && g.battle; i++) {
          w(`- 開打（${label}）：${unitsDump()}`)
          const r = await fightOut(g)
          const rounds = (g.state as unknown as { battle?: { round?: number } }).battle?.round
          w(`  - 結果 ${r?.outcome}${rounds ? `，回合 ${rounds}` : ''}`)
          if (r?.outcome !== 'win') { lost = true; return }
          clear(g)
        }
      }
      for (let round = 1; round <= 4 && jobOf(g.state, jobId)?.status === 'active' && readRun(g.state); round++) {
        const run = readRun(g.state)!
        const stg = run.def.stages[run.stage - 1]!
        const open = Object.keys(stg.faces)
        w('', `#### 階段 ${run.stage}「${stg.name}」 step=${run.step} 開的面=${open.join('、')} 主面=${run.def.main}`)
        if (run.step !== 'branch') {
          const face = (stg.faces.meat ? 'meat' : open[0]) as 'meat' | 'net' | 'opinion'
          try { g.commit(chooseFace(g.k, g.state, 'meat')); w('- chooseFace meat：成功') } catch (e) { w(`- chooseFace meat：被擋「${(e as Error).message}」；這個階段只開 ${open.join('、')}（若選 ${face} 會是別的玩法）`); break }
        }
        clear(g)
        try { g.commit(chooseBranch(g.k, g.state, 'assault')) } catch (e) { w(`- chooseBranch assault：被擋「${(e as Error).message}」`); break }
        clear(g)
        const at = g.state.maps.at!
        const inst = g.state.maps.instances[at.map] as unknown as { def: string; ext: { guards: Record<string, { foes: unknown[] }> } }
        const meat = stg.faces.meat as unknown as { post?: string; goal?: { kind: string; at: string } }
        const before = Object.fromEntries(Object.entries(inst.ext.guards).map(([k, v]) => [k, v.foes.length]))
        for (const gd of Object.values(inst.ext.guards)) gd.foes = gd.foes.slice(0, 2)
        w(`- 進場 ${at.sheet}(${at.x},${at.y})，守備 ${short(before)} → 砍成 2；battle ${g.battle ? 'on' : 'off'}；隊伍 ${short(g.state.party)}`)
        await fight('入口')
        for (const [label, id] of [['post', meat.post], ['goal', meat.goal?.at]] as const) {
          if (lost || !id || readRun(g.state)?.step !== 'play') continue
          const cell = SMAPS.find((m) => m.id === inst.def)!.sheets.find((s) => s.id === at.sheet)!.cells!.find((x) => x.id === id)!
          const r = g.gridMove([cell.at[0], cell.at[1]])
          w(`- walk ${label} ${id}${short(cell.at)}：${r.status}${r.reason ? `「${r.reason}」` : ''}`)
          if (r.status !== 'applied' && r.reason?.includes('開不起來')) {
            // 取堆疊：自己走一次 gridWalk、開一次戰鬥，把例外原文記下來
            try {
              const { gridWalk } = await import('../../src/core/grid/walk')
              const { startBattle } = await import('../../src/core/battle/step')
              const walked = gridWalk(g.k, g.state, [cell.at[0], cell.at[1]])
              w(`  - gridWalk 的 battle 設定：${short(walked.battle, 1200)}`)
              startBattle(g.k, structuredClone(g.state), walked.battle!)
            } catch (e) { w(`  - 例外：${(e as Error).stack?.split('\n').slice(0, 8).join(' | ')}`) }
          }
          if (r.status !== 'applied') break
          clear(g)
          await fight(label)
        }
        if (lost) { const ev = takeDefeat(g); w(`- 輸了：戰敗事件 ${ev}；委託 ${jobOf(g.state, jobId)?.status}；run ${readRun(g.state)?.step ?? '無'}`); lost = false; if (jobOf(g.state, jobId)?.status !== 'active') break; continue }
        const rn = readRun(g.state)
        if (rn?.step === 'play') { w(`- 階段沒打完還在 play（目標沒達成）；站 ${g.state.maps.at?.sheet}(${g.state.maps.at?.x},${g.state.maps.at?.y})`); break }
      }
      w(`- 結束：委託 ${jobOf(g.state, jobId)?.status}`)
      if (readRun(g.state)) g.commit(retreat(g.k, g.state))
    })
  }

  // ---------------- B-九2：打輸一次之後委託還 active、副本還開著 ----------------
  for (const origin of ORIGINS) {
    it(`B-九2 ${origin} 第二件打輸一次之後`, async () => {
      w('', `## B-九2 ${origin}：第二件「打輸一次」之後的活動與撤退／放棄`, '')
      const { surrender } = await import('../../src/testkit/steps')
      const { engage } = await import('../../src/testkit/steps')
      const { drop, jobsOf } = await import('../../src/features/fixer')
      const g = newFormal()
      const draft = draftFor(g, origin)
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
      clear(g)
      const inv = g.state.inventory.map((s) => ({ id: s.id, uid: (s.data as { uid?: string } | undefined)?.uid }))
      equipAllForPc(g, inv)
      const fixerId = String((FORMAL.content.origin!.find((o) => o.id === origin) as { fixer?: string }).fixer ?? '')
      const fixerRow = FORMAL.content.fixer!.find((x) => x.id === fixerId) as { npc: string }
      type Row = { id: string; fixer: string; block?: string | null; offer: { commission: { stages?: { faces?: Record<string, unknown> }[] } } }
      const acceptMeat = (): void => {
        // 0in：中間人的店不開的時段接案頁會擋下（營業時間）；挑一個開著的鐘點再接
        for (let h = 0; h < 24 && !board(g.k, g.state, fixerId).open; h++) g.state.time = { ...g.state.time, hour: h, minute: 0 }
        const view = board(g.k, g.state, fixerId)
        const row = (view.offers as unknown as Row[]).find((r) => !r.block && !!r.offer.commission?.stages?.[0]?.faces?.meat)!
        const opts = payOptions(g.k, row.offer as never, fixerRow.npc)
        g.commit(accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as unknown as { block?: string | null }).block) ?? opts[0])!.id } as never))
      }
      const blocked = (action: string): string => g.k.activity.blockOf(g.state, action, undefined) ?? '（沒有擋）'
      // 第一件：只接、不出發（讓它留在手上，模擬冒煙「撤退收掉副本」之後還 active 的那件）
      acceptMeat()
      const first = latestJob(g.state)!
      w(`- 第一件（接了不出發）：${first.title}（${first.id}）`)
      // 第二件
      acceptMeat()
      const second = jobsOf(g.state).find((j) => j.status === 'active' && j.id !== first.id)!
      const cb = (second.commission as unknown as { block?: string }).block
      if (typeof cb === 'string' && cb) place(g, cb)
      clear(g)
      g.commit(go(g.k, g.state, second.id))
      clear(g)
      if (readRun(g.state)?.step !== 'branch') g.commit(chooseFace(g.k, g.state, 'meat'))
      clear(g)
      g.commit(chooseBranch(g.k, g.state, 'assault'))
      clear(g)
      try { if (!g.battle) engage(g) } catch (e) { w(`- engage 失敗（post 走不到，同 B-八1）：${(e as Error).message}`); if (readRun(g.state)) g.commit(retreat(g.k, g.state)); return }
      await surrender(g)
      const d = defeatOf(g.state)
      w(`- 投降之後：戰敗事件 ${d?.event ?? '無'}；委託 ${second.title} 狀態 ${jobOf(g.state, second.id)?.status}`)
      w(`- 接受之前：run=${short(readRun(g.state) ? { step: readRun(g.state)!.step, stage: readRun(g.state)!.stage } : null)}；商店買賣被擋？${blocked('commit:trade.checkout')}`)
      w(`- 接受之前 defeatOf=${short(defeatOf(g.state), 500)}；眼前事件=${eventView(g.k, g.state)?.event ?? '無'}；場景=${sceneRawOf(g.state) ? '有' : '無'}`)
      let ev = '(takeDefeat 丟錯)'
      try { ev = takeDefeat(g) } catch (e) { w(`- takeDefeat 丟錯：${(e as Error).message.slice(0, 200)}（等著的戰敗還在 ${defeatOf(g.state) ? '是' : '否'}）`); return }
      const run1 = readRun(g.state)
      w(`- takeDefeat（${ev}）之後：第二件狀態 ${jobOf(g.state, second.id)?.status}；第一件狀態 ${jobOf(g.state, first.id)?.status}；run=${short(run1 ? { id: run1.def.id, step: run1.step, stage: run1.stage } : null)}`)
      w(`- 此時 商店 commit:trade.checkout：${blocked('commit:trade.checkout')}`)
      w(`- 此時 存檔 g.save()：${(() => { try { g.save('manual', ''); return '成功' } catch (e) { return `被擋「${(e as Error).message}」` } })()}`)
      w(`- 此時 睡覺 commit:rest.sleep：${blocked('commit:rest.sleep')}`)
      if (run1) {
        const r = g.commit(retreat(g.k, g.state))
        w(`- retreat：${r.map((x) => x.outcome.summary).join('｜')}`)
        w(`- 撤退之後：第二件 ${jobOf(g.state, second.id)?.status}、第一件 ${jobOf(g.state, first.id)?.status}；run=${readRun(g.state) ? '還有' : '無'}；commit:trade.checkout：${blocked('commit:trade.checkout')}；commit:rest.sleep：${blocked('commit:rest.sleep')}`)
      }
      // 放棄：fixer.drop 一件 active 的
      for (const j of jobsOf(g.state).filter((x) => x.status === 'active')) {
        try { const r = g.commit(drop(g.k, g.state, j.id)); w(`- drop ${j.id}：${r.map((x) => x.outcome.summary).join('｜')}`) } catch (e) { w(`- drop ${j.id}：被擋「${(e as Error).message}」`) }
      }
      w(`- 最後：jobs ${short(jobsOf(g.state).map((j) => `${j.id}:${j.status}`))}`)
    })
  }

  it('寫檔', () => {
    void gearOf; void creationBlocks; void ORIGINS
    if (OUT) writeFileSync(OUT, ['# probe: stage-walk 原始輸出', ...L].join('\n'))
    expect(true).toBe(true)
  })
})
