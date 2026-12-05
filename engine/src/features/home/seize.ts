// L6 功能 home：鄰里（量表）與搜家沒收違禁品（M7-event-effects；EVENTS 2.2、2.4、4.6 節與第 3 節的表；DISTRICTS 第 3 節；dev/adr/0025「後果」；不變式 1512、1515）。
//   量表  neighborhood（鄰里）：不分對象、−20～20、起始 0；AI 一件最多 ±3。帶出同名的效果 { kind: 'neighborhood', amount } 與條件 { kind: 'neighborhood', min?, max? }。
//         「鄰里不差」在事件資料裡寫成 { kind: 'neighborhood', min: -4 }；neighborhoodBand 是畫面的分段（門檻暫定：DISTRICTS 第 3 節沒給數字）。
//   效果  home_seize { legal?, n?, n_max? }（搜家：沒收主角的家裡不在保險箱與暗格的箱子裡、物品的合法度在 legal 清單裡的幾種；ai: false）
//         n_max（M7-engine-G BM9）：寫了就是沒收 n～n_max 種（n 沒寫是 1），固定亂數擲；討債的「物品 −1～3 種」寫 { legal: 四種都寫, n: 1, n_max: 3 }

import type { Change, Effect, EffectStepCtx, Kernel } from '../../core'
import { LEGALITIES, Rng, hash32, isSafeInt, toMinutes } from '../../core'
import { OWNER, mainBase, readHome, writeHome } from './model'
import { unknownFields } from './peopleInstall'
import { HIDDEN, boxesOf } from './stash'

export const NEIGHBORHOOD = 'neighborhood'
/** 鄰里在這個數以下是「差」（暫定） */
export const NEIGHBORHOOD_BAD = -5
/** 鄰里在這個數以上是「好」（暫定） */
export const NEIGHBORHOOD_GOOD = 5

/** 鄰里的分段：−5 以下差、5 以上好、其餘普通（門檻暫定）。 */
export function neighborhoodBand(v: number): 'bad' | 'ok' | 'good' {
  return v <= NEIGHBORHOOD_BAD ? 'bad' : v >= NEIGHBORHOOD_GOOD ? 'good' : 'ok'
}

type Legal = (typeof LEGALITIES)[number]

interface SeizeEffect extends Effect {
  legal?: Legal[]
  n?: number
  n_max?: number
}

interface SeizePlan {
  /** 要套的變更（沒拿走東西是空的） */
  changes: Change[]
  text: string
  taken: Array<{ item: string; qty: number }>
}

/** 搜家會發生什麼（純函式；固定亂數：存檔種子與游標、時間）。拿的範圍和闖空門一樣。 */
export function seizePlan(k: Kernel, ctx: EffectStepCtx, e: SeizeEffect): SeizePlan {
  const state = ctx.state
  const h = readHome(state)
  const b = h.main ? h.bases[h.main] : undefined
  if (!b) return { changes: [], text: '你沒有家，沒有東西可以沒收。', taken: [] }
  const want = new Set<string>(e.legal ?? ['banned'])
  const closed = new Set([HIDDEN, ...boxesOf(k, state, b).filter((x) => x.kind !== 'box').map((x) => x.id)])
  const hasItems = k.content.hasKind('item')
  const itemOf = (id: string): { name?: unknown; legal?: unknown } | undefined => (hasItems && k.content.has('item', id) ? (k.content.get('item', id) as { name?: unknown; legal?: unknown }) : undefined)
  const kinds: Array<{ box: string; i: number; item: string; qty: number }> = []
  for (const box of Object.keys(b.stash).sort()) {
    if (closed.has(box)) continue
    b.stash[box]!.forEach((s, i) => {
      const legal = itemOf(s.id)?.legal
      if (typeof legal === 'string' && want.has(legal)) kinds.push({ box, i, item: s.id, qty: s.qty })
    })
  }
  const nothing: SeizePlan = { changes: [], text: '有人來搜，沒有找到要沒收的東西。', taken: [] }
  if (kinds.length === 0) return nothing
  let picked = kinds
  let used = false
  // n_max：先擲這一次拿幾種（n～n_max）
  let n = e.n
  if (e.n_max !== undefined) {
    n = new Rng(hash32(state.rng.seed, state.rng.cursor, `home.seize/${toMinutes(state.time)}/n`)).int(e.n ?? 1, e.n_max)
    used = true
  }
  if (n !== undefined && kinds.length > n) {
    const rng = new Rng(hash32(state.rng.seed, state.rng.cursor, `home.seize/${toMinutes(state.time)}/pick`))
    const pool = [...kinds]
    picked = []
    while (picked.length < n) picked.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!)
    used = true
  }
  for (const box of new Set(picked.map((p) => p.box))) {
    const gone = new Set(picked.filter((p) => p.box === box).map((p) => p.i))
    b.stash[box] = b.stash[box]!.filter((_, i) => !gone.has(i))
    if (b.stash[box]!.length === 0) delete b.stash[box]
  }
  const taken = picked.map((p) => ({ item: p.item, qty: p.qty }))
  const nameOf = (id: string): string => (itemOf(id)?.name as string | undefined) ?? id
  return {
    changes: [writeHome(h), ...(used ? [{ op: 'rng', advance: 1 } as Change] : [])],
    text: `有人來搜，沒收了${taken.map((t) => `${nameOf(t.item)} ×${t.qty}`).join('、')}。保險箱與暗格沒有被動到。`,
    taken,
  }
}

export function installSeize(k: Kernel): void {
  k.meters.define({ kind: NEIGHBORHOOD, owner: OWNER, name: '鄰里', min: -20, max: 20, start: 0, keyed: 'none', cap: { down: 3, up: 3 } })

  k.effects.register<SeizeEffect>({
    kind: 'home_seize', owner: OWNER, ai: false,
    validate: (raw) => [
      ...unknownFields(raw, ['legal', 'n', 'n_max']),
      ...(raw.legal === undefined || (Array.isArray(raw.legal) && raw.legal.length > 0 && raw.legal.every((x) => (LEGALITIES as readonly unknown[]).includes(x))) ? [] : [`legal 要是非空的陣列，每一項是 ${LEGALITIES.join('、')} 其中一個`]),
      ...(raw.n === undefined || (isSafeInt(raw.n) && raw.n >= 1) ? [] : ['n 要是 1 以上的整數']),
      ...(raw.n_max === undefined || (isSafeInt(raw.n_max) && raw.n_max >= (isSafeInt(raw.n) ? raw.n : 1) && raw.n_max <= 20) ? [] : ['n_max 要是不小於 n（沒寫 n 是 1）、最多 20 的整數']),
    ],
    clamp: (e, ctx) => (mainBase(ctx.state) ? { effect: e } : { effect: null, note: { from: 1, to: 0, notice: '你沒有家，這一筆沒有算。' } }),
    toChanges: (e, ctx) => seizePlan(k, ctx, e).changes,
    describe: (e, ctx) => seizePlan(k, ctx, e).text,
  })
}
