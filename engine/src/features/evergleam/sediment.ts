// L6 功能 evergleam 的沉積（CYBERSPACE 8.9 節「沉積」；8.1 節；dev/adr/0021 W70、W72、W75）。
//
// 每個檔案庫（永晝園的 net_region 的檔案庫表只有一列，給效果 evergleam_sediment）與首領擲沉積：
//   次數 = 1 ＋ 這一層園區的 sediment_plus（歡迎回來廳 +1）＋ 全隊沉溺 ≥ calm_at 的人數（60 以上撈沉積多擲一次，每個人一次）；首領起算是 2 次。
//   每一次擲 d6：照 rules.sediment 的列（1～2 這個園區特有的、3 牆外的構裝、4 夢的樣本、5 舊平台的 SKIN、6 舊母帶）；列裡的物品 id 是資料，查不到或被篩掉的略過；
//   一列沒有東西可給時照 fallback 改擲那一列（6 沒有舊母帶 → 夢的樣本）。
// 碎片的掉落（enemy 的 loot: { sediment: <園區 id>, chance }）也在這裡擲：永晝園與深海自己讀，enemies 只收格式；原點多擲一次（W75）。
// 擲骰用固定亂數：這一趟、站的那一格或那一場、第幾次。
// 歡迎回來廳的帳：這一層拿到的每一件沉積記進 run.toll（離開這一層時逐筆結清）。

import type { Change, GameState, Kernel } from '../../core'
import { contentAllowed, deriveRng } from '../../core'
import type { EvRun, EvRules, EvState } from './model'
import { ENEMY_KIND, ITEM_KIND, SEDIMENT_EFFECT, evRules, evergleamChange, isText, itemName, partyIds, readEvergleam, zoneAtLayer, zoneOf } from './model'

const MAX_ROLLS = 24

/** 物品在內容裡、而且沒被內容篩選關掉（物品的 filter 欄位寫了標籤時看它；沒有物品這個種類當作都不在）。 */
export function itemOpen(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, id: string): boolean {
  if (!k.content.hasKind(ITEM_KIND) || !k.content.has(ITEM_KIND, id)) return false
  const filter = k.content.get<{ id: string; filter?: unknown }>(ITEM_KIND, id)?.filter
  return typeof filter !== 'string' || contentAllowed(state.rules, filter)
}

/** 一個園區特有的物品（rules.sediment 各列的 zone 欄位合起來；去重，照列的順序）。 */
export function zoneItems(rules: Pick<EvRules, 'sediment'>, zone: string): string[] {
  const out: string[] = []
  for (const row of rules.sediment) for (const id of row.zone?.[zone] ?? []) if (!out.includes(id)) out.push(id)
  return out
}

/** 全隊沉溺 ≥ calm_at 的人數。 */
export const calmCount = (state: GameState, rules: Pick<EvRules, 'calm_at'>): number => partyIds(state).filter((id) => (state.actors[id]?.sink ?? 0) >= rules.calm_at).length

export interface SedimentOpts {
  /** 首領保證 2 次 */
  boss?: boolean
  /** 擲骰用的鍵（站的那一格、首領是哪一場） */
  cell: string
  /** 指定在哪一層（從 1 數）；沒寫看這一趟記著的層 */
  layer?: number
}

export interface SedimentResult {
  items: string[]
  rolls: number
  /** 全隊沉溺到溫和的門檻以上的人數（每人多擲一次） */
  calm: number
}

/** 一次沉積要擲幾次。 */
export function sedimentCount(k: Pick<Kernel, 'content'>, run: Pick<EvRun, 'zones'>, layer: number, calm: number, boss: boolean): number {
  const plus = zoneOf(k, zoneAtLayer(run, layer))?.give.sediment_plus ?? 0
  return Math.min(MAX_ROLLS, (boss ? 2 : 1) + plus + calm)
}

function pickRow(k: Pick<Kernel, 'content'>, state: GameState, rules: EvRules, d: number, zone: string | null, rng: { pick<T>(l: readonly T[]): T }): string | null {
  let row = rules.sediment[d - 1]
  const seen = new Set<number>()
  while (row) {
    const list = [...(row.items ?? []), ...(zone ? (row.zone?.[zone] ?? []) : [])].filter((id) => itemOpen(k, state, id))
    if (list.length) return rng.pick(list)
    const next = row.fallback
    if (next === undefined || seen.has(next)) return null
    seen.add(next)
    row = rules.sediment[next - 1]
  }
  return null
}

/** 擲沉積（純函式：同一個狀態、同一個 cell 擲出一樣的東西）。不在園裡是空的。 */
export function rollSediment(k: Pick<Kernel, 'content'>, state: GameState, o: SedimentOpts): SedimentResult {
  const run = readEvergleam(state).run
  const out: SedimentResult = { items: [], rolls: 0, calm: 0 }
  if (!run) return out
  const rules = evRules(k)
  const layer = o.layer ?? run.layer
  const zone = zoneAtLayer(run, layer)
  out.calm = calmCount(state, rules)
  const n = sedimentCount(k, run, layer, out.calm, o.boss === true)
  for (let i = 0; i < n; i++) {
    const rng = deriveRng(state.rng, `evergleam/${run.id}/sediment/${o.cell}/${i}`)
    const id = pickRow(k, state, rules, rng.int(1, 6), zone, rng)
    out.rolls += 1
    if (id) out.items.push(id)
  }
  return out
}

/** 撈到的東西換成變更（同一種物品合成一筆）。 */
export function sedimentChanges(items: readonly string[]): Array<{ op: 'item'; id: string; qty: number }> {
  const count = new Map<string, number>()
  for (const id of items) count.set(id, (count.get(id) ?? 0) + 1)
  return [...count].map(([id, qty]) => ({ op: 'item' as const, id, qty }))
}

/** 撈到什麼的一句話。 */
export function sedimentLine(k: Pick<Kernel, 'content'>, r: SedimentResult): string {
  if (!r.items.length) return '沉積裡什麼也沒有，只有一點很輕的東西從指縫流走。'
  const names = [...new Set(r.items)].map((id) => `${itemName(k, id)}${r.items.filter((x) => x === id).length > 1 ? ` ×${r.items.filter((x) => x === id).length}` : ''}`)
  return `撈到沉積：${names.join('、')}${r.calm > 0 ? `（沉溺夠深的人多撈了 ${r.calm} 次）` : ''}`
}

// ---- 碎片的掉落 ----

export interface DropUnit {
  id: string
  enemy: string
}

/**
 * 打贏之後，倒下的碎片身上的沉積（enemy 的 loot: { sediment: <園區 id>, chance }）：每個單位每一筆擲 times 次（原點 2 次，W75），
 * 成功的給那個園區特有的一件。純函式（固定亂數：這一趟、哪一場、哪個單位、第幾次）。
 */
export function lootDrops(k: Pick<Kernel, 'content'>, state: GameState, run: Pick<EvRun, 'id'>, key: string, units: readonly DropUnit[], times: number): string[] {
  if (!k.content.hasKind(ENEMY_KIND)) return []
  const rules = evRules(k)
  const out: string[] = []
  for (const u of units) {
    const loot = k.content.get<{ id: string; loot?: unknown }>(ENEMY_KIND, u.enemy)?.loot
    if (!Array.isArray(loot)) continue
    loot.forEach((entry, li) => {
      if (typeof entry !== 'object' || entry === null || !isText((entry as { sediment?: unknown }).sediment)) return
      const e = entry as { sediment: string; chance?: unknown }
      const chance = typeof e.chance === 'number' ? e.chance : 0
      const list = zoneItems(rules, e.sediment).filter((id) => itemOpen(k, state, id))
      if (!list.length) return
      for (let t = 0; t < times; t++) {
        const rng = deriveRng(state.rng, `evergleam/${run.id}/drop/${key}/${u.id}/${li}/${t}`)
        if (rng.chance(chance)) out.push(rng.pick(list))
      }
    })
  }
  return out
}

// ---- 歡迎回來廳的帳 ----

/** 這一層拿到的沉積記成帳（這一層的園區沒有 leave_toll 就不記）。回傳新的 run。 */
export function withToll(k: Pick<Kernel, 'content'>, run: EvRun, layer: number, items: readonly string[]): EvRun {
  const toll = zoneOf(k, zoneAtLayer(run, layer))?.take.leave_toll
  if (!toll || !items.length) return run
  return { ...run, toll: [...(run.toll ?? []), ...items.map((item) => ({ item }))] }
}

/** 寫進報告的帳（沒有要記的是空的）。 */
export function tollChanges(state: GameState, next: EvRun | null, prev: EvRun): Change[] {
  if (!next || next === prev) return []
  const s: EvState = readEvergleam(state)
  return [evergleamChange({ ...s, run: next })]
}

/** 效果 evergleam_sediment（ai: false，只有內建的來源收）：站的這一格擲一份沉積；在歡迎回來廳那一層，拿到的每一件記一筆帳。 */
export function registerSediment(k: Kernel, owner: string): void {
  const cellOf = (state: GameState): string => {
    const at = state.maps.at
    return at ? `${at.map}/${at.sheet}/${at.x}/${at.y}` : 'none'
  }
  k.effects.register({
    kind: SEDIMENT_EFFECT, owner, ai: false,
    validate: (raw) => Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked').map((f) => `${f}：沒有這個欄位（evergleam_sediment 不用寫別的）`),
    toChanges: (_e, ctx) => {
      const run = readEvergleam(ctx.state).run
      const got = rollSediment(k, ctx.state, { cell: cellOf(ctx.state) })
      const out: Change[] = [...sedimentChanges(got.items)]
      if (run) out.push(...tollChanges(ctx.state, withToll(k, run, run.layer, got.items), run))
      return out
    },
    describe: (_e, ctx) => sedimentLine(k, rollSediment(k, ctx.state, { cell: cellOf(ctx.state) })),
  })
}
