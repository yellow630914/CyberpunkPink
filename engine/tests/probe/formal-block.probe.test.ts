// 探針：正式世界（engine/packs/base/pack.json）開局的兩個阻斷（工單 PROBE-formal-block）。
//   B1  新角色出不了住處的街區：七個出身各自開局，記位置、transit.visited、計程車與地鐵被擋的原因，再沿著街區的出口（exits）用走的找最近的站，
//       走到站的標記、上車、下車，看 visited 變成什麼、計程車之後叫不叫得成；無法走到的出身把街區連通的分量寫出來。
//   B2  開局所有中間人的委託看板是 0 件：每個中間人、每一種類型逐一 generateTrace（指定 type），把每一次重抽的原因寫出來；
//       另外用 enemy_pick 單位來源直接問「這個勢力、這一級、這個位階挑得到嗎」，找出卡的是哪一格。
// 只讀不寫：不改 engine/src。內容是正式世界，亂數是固定種子，AI 關閉。
// 輸出：PROBE_OUT=<檔案路徑> npx vitest run tests/probe/formal-block.probe.test.ts（沒設時只驗不寫檔）。

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { board as fixerBoard } from '../../src/features/fixer'
import { eligibleTypes, generateTrace, registeredFaces } from '../../src/features/fixer/gen'
import { chooseOption, eventView } from '../../src/features/director'
import { boardBlock, taxiBlock } from '../../src/features/transit'
import { stationHere, stationsOf, transitOf } from '../../src/features/transit/model'
import { advance, alight, board as boardRide, wait } from '../../src/features/transit'
import { walkTo } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

vi.setConfig({ testTimeout: 280_000 })

const OUT = process.env.PROBE_OUT
const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const L: string[] = []
const MISMATCH: string[] = []
const w = (...s: string[]): void => void L.push(...(s.length ? s : ['']))

/** 假設的資料修法（只在探針的記憶體裡改，不寫回包）：special_map.fits 的每一項補 `ct_type_` 前綴，讓它和 commission_type 的 id 對得上。 */
function patchedFits(): typeof FORMAL.content {
  const c = structuredClone(FORMAL.content)
  for (const m of c.special_map!) if (Array.isArray(m.fits)) m.fits = (m.fits as string[]).map((f) => (f.startsWith('ct_type_') ? f : `ct_type_${f}`))
  return c
}
let CONTENT: typeof FORMAL.content = FORMAL.content

function newFormal(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: CONTENT }] as never, strict: true, ai: { ai: 0 } } as never)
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

function start(origin: string): Game {
  const g = newFormal()
  const draft = draftFor(g, origin)
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
  leaveHome(g) // 0cg：開局人在家裡，先出門
  clear(g)
  return g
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

/** 搭一趟：每一步之間把眼前的事件走完（rideTo 不處理月台與車上開出來的事件）。 */
function ride(g: Game, line: string, dest: string, details: string[]): void {
  const log: string[] = []
  const step = (name: string, d: Parameters<Game['commit']>[0]): ReturnType<Game['commit']> => {
    const r = g.commit(d)
    const n = clear(g)
    log.push(`${name}${n ? `（之後處理了 ${n} 件事件）` : ''}`)
    return r
  }
  step('上車', boardRide(g.k, g.state, { line, pay: 'cred', dest }))
  step('等車', wait(g.k, g.state))
  for (let i = 0; i < 20; i++) {
    const r = step('坐一站', advance(g.k, g.state))
    if (r.some((x) => x.outcome.summary.includes('這是你要去的那一站'))) break
  }
  step('下車', alight(g.k, g.state))
  details.push(`- 搭車流程：${log.join(' → ')}`)
}

interface BlockDef { id: string; district?: string; name?: string; kind?: string; exits?: Record<string, { to: string; arrive?: string }>; facilities?: Record<string, { type: string; name: string }> }
const BLOCKS = new Map((FORMAL.content.block as unknown as BlockDef[]).map((b) => [b.id, b]))
const exitsOf = (b: string): Array<[string, string]> => Object.entries(BLOCKS.get(b)?.exits ?? {}).map(([m, e]) => [m, e.to])

/** 從一個街區沿 exits 找最近的、有站的街區：回傳經過的 [街區, 離開用的出口標記] 串。 */
function pathToStation(from: string, stationBlocks: Set<string>): Array<[string, string]> | null {
  const prev = new Map<string, [string, string]>()
  const seen = new Set([from])
  const q = [from]
  while (q.length) {
    const x = q.shift()!
    if (stationBlocks.has(x) && x !== from) {
      const path: Array<[string, string]> = []
      for (let cur = x; cur !== from;) { const [p, m] = prev.get(cur)!; path.unshift([p, m]); cur = p }
      return path
    }
    for (const [m, y] of exitsOf(x)) if (!seen.has(y) && BLOCKS.has(y)) { seen.add(y); prev.set(y, [x, m]); q.push(y) }
  }
  return null
}

function component(from: string): string[] {
  const seen = new Set([from])
  const q = [from]
  while (q.length) for (const [, y] of exitsOf(q.shift()!)) if (!seen.has(y) && BLOCKS.has(y)) { seen.add(y); q.push(y) }
  return [...seen]
}

describe('探針：正式世界的兩個阻斷', () => {
  it('B1：七個出身開局能不能離開住處的街區', () => {
    w('# 探針紀錄：正式世界開局的兩個阻斷 B1、B2（工單 PROBE-formal-block）', '')
    w('腳本：`engine/tests/probe/formal-block.probe.test.ts`；重新產生：`PROBE_OUT=<檔案> npx vitest run tests/probe/formal-block.probe.test.ts`。')
    w(`情境：正式世界（\`engine/packs/base/pack.json\` 疊在規則包上）、嚴格模式、AI 關閉、種子 ${SEED}；建角照 \`tests/long/formal-full-game.test.ts\` 的草稿。`, '')
    w('## B1：新角色出不了住處的街區', '')
    const stations = stationsOf(newFormal().k)
    const stationBlocks = new Set(stations.map((s) => s.block))
    w(`- 正式包的站：${stations.length} 個（${[...new Set(stations.map((s) => s.key))].length} 個 key），在 ${stationBlocks.size} 個街區；${FORMAL.content.transit_line!.length} 條線；規則表 \`transit_rule\` 在正式包：${FORMAL.content.transit_rule ? '有' : '沒有（用核心包的預設：anywhere false）'}。`, '')
    w('| 出身 | 開局街區 | 開局位置 | visited | 這個街區有站 | 站在站上 | taxiBlock（到最近的別區的站） | boardBlock（紅線） |')
    w('|---|---|---|---|---|---|---|---|')
    const details: string[] = []
    for (const origin of ORIGINS) {
      const g = start(origin)
      const loc = g.state.location as { district?: string; block?: string; facility?: string }
      const here = loc.block ?? ''
      const t = transitOf(g.state)
      const other = stations.find((s) => s.block !== here)!
      const taxiWhy = taxiBlock(g.k, g.state, other.key)
      const boardWhy = boardBlock(g.k, g.state, { line: 'tl_metro_red', pay: 'cred' })
      w(`| ${origin} | ${here} | ${JSON.stringify(loc)} | ${JSON.stringify(t.visited)} | ${stationBlocks.has(here) ? '有' : '無'} | ${stationHere(g.k, g.state) ? '是' : '否'} | ${taxiWhy ?? '可'} | ${boardWhy ?? '可'} |`)
      // 走路出門
      const path = pathToStation(here, stationBlocks)
      details.push('', `### ${origin}（${here}）走路出門`, '')
      if (stationBlocks.has(here)) details.push(`- 住處街區本身就有站：${stations.filter((s) => s.block === here).map((s) => `${s.key}（${s.lines.map((l) => l.line).join('、')}）`).join('；')}`)
      if (!path && !stationBlocks.has(here)) {
        const comp = component(here)
        details.push(`- **沿 exits 走不到任何有站的街區**。這個街區連得到的分量共 ${comp.length} 個街區：${comp.join('、')}`)
        details.push(`- 分量外的哪些街區的 exits 指進這個分量：${[...BLOCKS.keys()].filter((b) => !comp.includes(b) && exitsOf(b).some(([, y]) => comp.includes(y))).join('、') || '（沒有）'}`)
        MISMATCH.push(`**B1-${origin}** 出身 ${origin} 的住處街區 ${here} 所在的連通分量（${comp.length} 個街區）沒有任何出口通到分量外，也沒有站；規格（docs/world/DISTRICTS.md 第 10 節「它在冠冕區、四十二番街、櫻町、蜂巢、舊港的底下各有數個入口，彼此相連」）要地下層與地面相連。`)
        continue
      }
      if (path) {
        details.push(`- 沿 exits 最近的站：${path.length} 個街區之後（${path.map(([b, m]) => `${b}→${m}`).join('；')}）`)
        let steps = 0
        const t0 = g.state.time
        for (const [b, m] of path) {
          if (g.state.location.block !== b) { details.push(`- 走偏了：應該在 ${b}，實際在 ${g.state.location.block}`); break }
          try {
            const rs = walkTo(g, m)
            steps += rs.length
            const n = clear(g)
            details.push(`- ${b} 走出口 ${m}：${rs.length} 份報告（${rs.map((r) => r.action).join('、')}）${n ? `，之後處理了 ${n} 件事件` : ''}；現在在 ${g.state.location.block}`)
          } catch (e) { details.push(`- ${b} 走出口 ${m} 失敗：${(e as Error).message}`); break }
        }
        details.push(`- 走了 ${steps} 份報告，到 ${g.state.location.block}；時間 ${JSON.stringify(t0)} → ${JSON.stringify(g.state.time)}`)
      }
      g.commit({ kind: 'action', action: 'probe.grant', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'cred', delta: 500 }], outcome: { result: 'ok', summary: '探針給帳戶 500（付車資用）。' } })
      const here2 = g.state.location.block!
      const st = stations.find((s) => s.block === here2)!
      const at = st.at
      if (at) {
        try { walkTo(g, at); clear(g) } catch (e) { details.push(`- 走到站的標記 ${at} 失敗：${(e as Error).message}`) }
      }
      details.push(`- 在站上：${stationHere(g.k, g.state) ? stationHere(g.k, g.state)!.key : '否'}；位置 ${JSON.stringify(g.state.location)}`)
      const line = st.lines[0]!.line
      const dest = stations.find((s) => s.block !== here2 && s.lines.some((l) => l.line === line))
      if (stationHere(g.k, g.state) && dest) {
        const stopId = (FORMAL.content.transit_line!.find((l) => l.id === line) as unknown as { stops: Array<{ id: string; block: string }> }).stops.find((s) => s.block === dest.block)!.id
        try { ride(g, line, stopId, details) } catch (e) { details.push(`- 搭車失敗：${(e as Error).message}`) }
        details.push(`- 搭 ${line} 到 ${dest.key}（${dest.block}）；visited = ${JSON.stringify(transitOf(g.state).visited)}`)
        const back = stations.find((s) => s.block === here2)!
        const why = taxiBlock(g.k, g.state, back.key)
        details.push(`- 下車後叫計程車回 ${back.key}：${why ?? '可以'}`)
      } else details.push('- 沒有站在站上或沒有同線的另一站，沒搭')
    }
    w(...details)
  })

  it('B2：開局每個中間人、每種類型的生成', () => {
    w('', '## B2：開局所有中間人的委託看板是 0 件', '')
    const g = start('hive')
    const reg = registeredFaces(g.k)
    const src = g.k.battle.getUnitSource('enemy_pick')
    w(`- 有登記玩法的面：${reg.join('、')}；enemy_pick 單位來源：${src ? '有' : '沒有'}；中間人 ${FORMAL.content.fixer!.length} 位；委託類型 ${FORMAL.content.commission_type!.length} 種。`, '')
    const fixers = g.k.content.list<{ id: string; name?: string; kinds: string[]; district?: string; block?: string; npc?: string }>('fixer')
    w('| 中間人 | 設定的類型數 | eligibleTypes | 看板（board） |', )
    w('|---|---|---|---|')
    const per: string[] = []
    for (const o of ORIGINS) {
      const gg = start(o)
      const fx = String((FORMAL.content.origin!.find((x) => x.id === o) as { fixer: string }).fixer)
      const view = fixerBoard(gg.k, gg.state, fx)
      w(`| ${fx}（出身 ${o}） | ${gg.k.content.get<{ id: string; kinds: string[] }>('fixer', fx)!.kinds.length} | ${eligibleTypes(gg.k, gg.k.content.get('fixer', fx) as never).length} | open=${view.open} offers=${view.offers.length} rep=${view.rep}${view.reason ? ` reason=${view.reason}` : ''} |`)
    }
    const reasons = new Map<string, number>()
    for (const fx of fixers) {
      const types = eligibleTypes(g.k, fx as never)
      per.push('', `### ${fx.id}（${fx.name ?? ''}；${fx.district ?? ''}/${fx.block ?? ''}）`, '', `- kinds：${fx.kinds.join('、') || '（無）'}；eligibleTypes：${types.map((t) => t.id).join('、') || '（無）'}`)
      for (const kind of fx.kinds) {
        if (!types.some((t) => t.id === kind)) {
          const t = g.k.content.get<{ id: string; stages?: unknown[]; extra?: unknown[] }>('commission_type', kind)
          per.push(`- 類型 ${kind}：不在 eligibleTypes（${t ? `stages ${t.stages?.length ?? 0}、extra ${t.extra?.length ?? 0}` : '內容裡沒有這個類型'}）`)
        }
      }
      for (const t of types) {
        const tr = generateTrace(g.k, g.state, { fixer: fx as never, seed: `${fx.id}/1/0`, type: t.id })
        const uniq = [...new Set(tr.tries.map((x) => x ?? 'OK'))]
        per.push(`- 類型 ${t.id}：${tr.offer ? '**成功**' : '失敗'}，重抽 ${tr.tries.length} 次；原因：${uniq.join(' ／ ')}`)
        for (const x of tr.tries) if (x) reasons.set(x.replace(/\d+/g, 'N'), (reasons.get(x.replace(/\d+/g, 'N')) ?? 0) + 1)
      }
    }
    const noMap = [...reasons.keys()].filter((r) => r.includes('fits 含')).length
    if (noMap > 0) {
      MISMATCH.push('**B2** 開局七個出身的中間人看板全是 0 件（under 的伊萊莎只有 salvage 一種生得出來）：每個類型的生成都卡在「沒有 fits 含 ct_type_X 的地圖可以放下這一件」。規格（dev/work/M2-commission-gen.md「每天三件」、`gen.ts:78` OFFERS_PER_DAY；dev/work/M2-commission-gen.md 第 23 行「地圖從 `fits` 含這個類型的模板裡抽」；docs/systems/DATA.md 9.3 節樣本 `fits: ["steal_data", …]` 與 1890 行類型 id 是 `ct_type_<x>`）兩邊的寫法合不起來：包裡 132 張 special_map 的 `fits` 全是不帶前綴的短碼（19 種類型 0 種對得上），引擎 `features/fixer/gen.ts:920` 用 `m.fits.includes(type.id)` 全字比對。')
      MISMATCH.push('**B2-b** `ct_type_smear` 沒有任何 special_map 的 `fits` 列它（補前綴之後仍失敗）；規格 docs/content/COMMISSION_TEMPLATES.md 的抹黑模板「常抽的地圖：俱樂部、旅館、辦公樓層、宅邸、片場」，這五張圖的 `fits` 沒有 smear。')
    }
    w('', '### 失敗原因彙總（數字抹成 N）', '')
    for (const [r, n] of [...reasons].sort((a, b) => b[1] - a[1])) w(`- ${n} 次：${r}`)
    w(...per)
    // enemy_pick：對每個勢力、等級、位階直接問
    if (src) {
      w('', '### enemy_pick 直接問（faction × grade × rank）', '')
      const factions = [...new Set(g.k.content.list<{ id: string }>('faction').map((f) => f.id))]
      const bad: string[] = []
      const okCount = { n: 0 }
      for (const f of ['none', ...factions]) for (const grade of [1, 2, 3]) for (const rank of ['minion', 'elite', 'boss']) {
        try {
          src({ from: 'enemy_pick', faction: f, grade, rank, seed: 'probe' } as never, { k: g.k as never, state: g.state, side: 'foe', mode: 'lethal', grade, allyCount: 4 } as never)
          okCount.n++
        } catch (e) { bad.push(`${f}/${grade}/${rank}：${(e as Error).message.slice(0, 80)}`) }
      }
      w(`- 挑得到 ${okCount.n} 格；挑不到 ${bad.length} 格`)
      for (const b of bad.filter((x) => x.includes('挑不到敵人')).slice(0, 60)) w(`  - ${b}`)
    }
  })

  it('B2 假設的資料修法：fits 補 ct_type_ 前綴之後，下一道門在哪', () => {
    CONTENT = patchedFits()
    try {
      w('', '## B2 假設的修法（只在探針記憶體裡把 special_map.fits 每項補 `ct_type_` 前綴；不改包、不改 engine/src）', '')
      const g = start('hive')
      const fixers = g.k.content.list<{ id: string; kinds: string[] }>('fixer')
      const reasons = new Map<string, number>()
      const per: string[] = []
      let okTypes = 0
      let allTypes = 0
      for (const fx of fixers) {
        const types = eligibleTypes(g.k, fx as never)
        for (const t of types) {
          allTypes++
          const tr = generateTrace(g.k, g.state, { fixer: fx as never, seed: `${fx.id}/1/0`, type: t.id })
          if (tr.offer) okTypes++
          const uniq = [...new Set(tr.tries.map((x) => x ?? 'OK'))]
          per.push(`- ${fx.id} / ${t.id}：${tr.offer ? '成功' : '失敗'}（重抽 ${tr.tries.length} 次）${tr.offer ? '' : `：${uniq.join(' ／ ')}`}`)
          for (const x of tr.tries) if (x) reasons.set(x.replace(/\d+/g, 'N'), (reasons.get(x.replace(/\d+/g, 'N')) ?? 0) + 1)
        }
      }
      w(`- 每個中間人 × 每種 eligible 類型（共 ${allTypes} 組）：成功 ${okTypes} 組`)
      for (const [r, n] of [...reasons].sort((a, b) => b[1] - a[1])) w(`  - 失敗原因 ${n} 次：${r}`)
      w(...per, '')
      w('| 出身的中間人 | 看板件數（board.offers） | 可接（無 block） |', '|---|---|---|')
      for (const o of ORIGINS) {
        const gg = start(o)
        const fx = String((FORMAL.content.origin!.find((x) => x.id === o) as { fixer: string }).fixer)
        const view = fixerBoard(gg.k, gg.state, fx)
        w(`| ${fx}（${o}） | ${view.offers.length} | ${view.offers.filter((r) => !r.block).length} |`)
        if (view.offers.length === 0) MISMATCH.push(`**B2-patched-${o}** 補了前綴之後 ${fx} 的看板仍是 0 件`)
      }
    } finally { CONTENT = FORMAL.content }
  })

  it('寫檔', () => {
    w('', '## 和規格不一致的地方', '')
    if (MISMATCH.length === 0) w('- （這一輪沒有）')
    for (const m of MISMATCH) w(`- ${m}`)
    if (OUT) writeFileSync(OUT, `${L.join('\n')}\n`)
  })
})
