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
import { equip } from '../../src/features/gear/equip'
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
function reach(sh: Sheet, start: [number, number], withKey: boolean): Set<string> {
  const seen = new Set<string>([`${start[0]},${start[1]}`])
  const q: Array<[number, number]> = [start]
  while (q.length) {
    const [x, y] = q.shift()!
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

// ---------------- B-八1：重現 ----------------

describe('PROBE-stage-walk', () => {
  it('B-八1 hive 重現與逐步追蹤', async () => {
    const g = newFormal()
    const draft = draftFor(g, 'hive')
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
    clear(g)
    const inv = g.state.inventory.map((s) => ({ id: s.id, uid: (s.data as { uid?: string } | undefined)?.uid }))
    for (const s of inv.filter((x) => /^wpn_|^arm_/.test(x.id))) g.commit(equip(g.k, g.state, 'pc', s.uid ?? s.id))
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
    let bad = 0
    for (const m of maps) {
      const msgs: string[] = []
      for (const sh of m.sheets) {
        const entries = (sh.cells ?? []).filter((c) => c.mark === 'E')
        const targets = (sh.cells ?? []).filter((c) => ['G', 'T', 'X', 'K', 'D', 'C', '&', '$'].includes(c.mark))
        // 版面字元與標記一致性
        for (const c of sh.cells ?? []) {
          const ch = sh.layout[c.at[1]]?.[c.at[0]]
          if (ch !== c.mark && !(c.mark === '!' )) msgs.push(`  - 標記 ${c.id} at (${c.at}) 版面字元是「${ch}」不是 ${c.mark}`)
        }
        for (const e of entries) {
          const rNo = reach(sh, e.at, false), rKey = reach(sh, e.at, true)
          const noReach = targets.filter((t) => !rNo.has(`${t.at[0]},${t.at[1]}`))
          const noKey = targets.filter((t) => !rKey.has(`${t.at[0]},${t.at[1]}`))
          if (noReach.length || noKey.length) {
            msgs.push(`  - 圖 ${sh.id} 入口 ${e.id}(${e.at})：不帶鑰匙走不到 ${noReach.map((t) => `${t.id}(${t.at})`).join('、') || '—'}；連鑰匙也走不到 ${noKey.map((t) => `${t.id}(${t.at})`).join('、') || '—'}`)
          }
        }
        if (!entries.length) msgs.push(`  - 圖 ${sh.id} 沒有 E 入口`)
      }
      if (msgs.length) { bad++; w(`- ${m.id}（${m.name}，fits ${m.fits!.join('/')}，${m.sheets.length} 張圖）`, ...msgs) }
    }
    w(`- 有問題的圖 ${bad} / ${maps.length}`)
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
      for (const s of inv.filter((x) => /^wpn_|^arm_/.test(x.id))) {
        try { g.commit(equip(g.k, g.state, 'pc', s.uid ?? s.id)) } catch (e) { w(`- equip ${s.id} 失敗：${(e as Error).message}`) }
      }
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

  it('寫檔', () => {
    void gearOf; void creationBlocks; void ORIGINS
    if (OUT) writeFileSync(OUT, ['# probe: stage-walk 原始輸出', ...L].join('\n'))
    expect(true).toBe(true)
  })
})
