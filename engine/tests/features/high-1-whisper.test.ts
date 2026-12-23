// 高-1（docs/plan/PLAN.md 3.1）：耳語委託帶上事件寫的目標與報酬。
// start_commission 多四個選填欄位 target（目標勢力）、title（名稱）、brief（簡報）、pay（現金報酬）：有寫就代替生成時抽的／模板的，沒寫照平常。
// 不變式 3691：事件寫了 target／title／brief／pay 的 start_commission，生成的指名委託 target_faction、title、brief、reward 照寫；沒寫的欄位與以前一樣；AI 關著走得通。
// 上半：正式包（AI 關著）；下半：規則（測試自帶的最小假世界）。

import { describe, expect, it, vi } from 'vitest'
import type { Effect } from '../../src'
import { effectCtx } from '../../src'
import { chooseOption, eventView } from '../../src/features/director'
import { readFixer } from '../../src/features/fixer'
import { arrive } from '../../src/features/world'
import { makeWorldGame } from '../../src/testkit'
import { closeEvents, listOf, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
type Rec = Record<string, any>

const MIDDLEMAN = listOf('event').filter((e) => e.id.startsWith('wa_mm_'))
/** 事件裡第一筆 start_commission 效果 */
function startOf(x: unknown): Rec | undefined {
  if (Array.isArray(x)) { for (const y of x) { const r = startOf(y); if (r) return r } }
  else if (x && typeof x === 'object') {
    if ((x as Rec).kind === 'start_commission') return x as Rec
    for (const v of Object.values(x)) { const r = startOf(v); if (r) return r }
  }
  return undefined
}
const lastPushed = (g: ReturnType<typeof packGame>) => (readFixer(g.state).pushed ?? []).at(-1)
const BLOCK_OF: Record<string, string> = {}
for (const b of listOf('block')) BLOCK_OF[b.district as string] ??= b.id as string

describe('高-1 不變式 3691正式包：耳語委託帶上事件寫的目標與報酬', () => {
  it('夜后「牆薄一點」：打開看之後生成的委託是夜鶯的牆（名稱、簡報、目標勢力、報酬都照事件寫的）', () => {
    const g = packGame(5)
    expect(g.state.location.district).toBe('hive')
    g.state.actors[g.state.pc!]!.sink = 100
    g.commit({ kind: 'system', action: 'test.daily', location: { ...g.state.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: 'daily' }, triggers: [{ point: 'daily' }] } as never)
    expect(eventView(g.k, g.state)?.event).toBe('wa_mm_queen_thin')
    const s = startOf(listOf('event').find((e) => e.id === 'wa_mm_queen_thin')!)!
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(eventView(g.k, g.state)).toBeNull()
    const p = lastPushed(g)!
    expect(p.offer.title).toBe('牆薄一點')
    expect(p.offer.title).toBe(s.title)
    expect(p.offer.brief).toBe(s.brief)
    expect(p.offer.brief).toContain('夜鶯')
    expect(p.offer.commission.kind).toBe('ct_type_tamper')
    expect(p.offer.reward).toBe(0)
    expect(p.on_done).toEqual([{ kind: 'item', id: 'cs_demolition_crew_2', qty: 1 }, { kind: 'flag', key: 'story:queen_wall_1', value: true }])
    // 階段與面仍由程式照類型生成（有階段、有未知清單）
    expect(p.offer.commission.stages.length).toBeGreaterThan(0)
    expect(p.offer.unknowns.length).toBeGreaterThanOrEqual(4)
    closeEvents(g)
  })

  it('13 件耳語與另外 2 件（ct_h_plead、wk_rose_s2_starbelle）：寫了 target 的照寫、在每一區都生成得出來，沒有提醒', () => {
    const g = packGame(5)
    const withTarget = [...MIDDLEMAN, ...listOf('event').filter((e) => e.id === 'ct_h_plead' || e.id === 'wk_rose_s2_starbelle')]
    expect(withTarget).toHaveLength(15)
    const noTarget = new Set(["wa_mm_queen_erased", "wa_mm_queen_thin", "wa_mm_alleyes_backend"])   // 沒寫 target：沉船帶的船沒有勢力；夜鶯沒有地面的雜兵，挑不到敵人
    for (const d of listOf('district').map((x) => x.id as string)) {
      g.state.location = { district: d, block: BLOCK_OF[d]! }
      for (const e of withTarget) {
        const s = startOf(e)!
        const res = g.k.effects.resolve([s as Effect], effectCtx(g.k, g.state, { source: 'builtin' }))
        expect(res.errors, `${d}/${e.id}`).toEqual([])
        expect(res.clamps, `${d}/${e.id}`).toEqual([])
        const entry = (res.changes.find((c) => c.op === 'fixer.push') as unknown as { entry: Rec }).entry
        const o = entry.offer as Rec
        expect(o.commission.kind, `${d}/${e.id}`).toBe(s.type)
        if (noTarget.has(e.id)) expect(s.target).toBeUndefined()
        else {
          expect(typeof s.target, `${e.id} 寫了 target`).toBe('string')
          expect(o.commission.target_faction, `${d}/${e.id}`).toBe(s.target)
        }
        if (s.title !== undefined) expect(o.title, `${d}/${e.id}`).toBe(s.title)
        if (s.brief !== undefined) expect(o.brief, `${d}/${e.id}`).toBe(s.brief)
        if (s.pay !== undefined) expect(o.reward, `${d}/${e.id}`).toBe(s.pay)
      }
    }
  })

  it('13 件耳語都寫了名稱、簡報、現金報酬 0（報酬是牆外的東西）', () => {
    for (const e of MIDDLEMAN) {
      const s = startOf(e)!
      expect(s.title, e.id).toBe(e.name)
      expect(typeof s.brief, e.id).toBe('string')
      expect(s.pay, e.id).toBe(0)
    }
  })
})

describe('高-1 耳語委託的物品報酬（不變式 3705）', () => {
  it('正式包裡 13 件耳語委託的 on_done 給的物品 id 都存在（構裝、零件、物品），而且寫了 10 件', () => {
    const ids = new Set([...listOf('construct'), ...listOf('part'), ...listOf('item')].map((x) => x.id as string))
    let given = 0
    for (const e of MIDDLEMAN) {
      const s = startOf(e)!
      for (const f of (s.on_done ?? []) as Rec[]) {
        if (f.kind !== 'item') continue
        given++
        expect(ids.has(f.id), `${e.id} 給的 ${f.id}`).toBe(true)
        expect(f.qty, e.id).toBe(1)
      }
      expect(s.pay, e.id).toBe(0)
    }
    expect(given).toBe(10)
  })
})

// ---- 規則（測試自帶的最小假世界：蜂巢 tw_hive 的市場中間人做 t_tw_hit；鏽帶 tw_rust 沒有中間人） ----

type WG = ReturnType<typeof makeWorldGame>['game']
const resolve = (g: WG, effects: Effect[]) => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
const entryOf = (res: { changes: unknown[] }) => (res.changes as Array<{ op: string; entry?: Rec }>).find((c) => c.op === 'fixer.push')?.entry
function market(): WG {
  const { game: g } = makeWorldGame({ seed: 6, patch: { time: { day: 3, hour: 10, minute: 0 } } })
  g.commit(arrive(g.k, g.state, 'tw_market', 'E1'))
  return g
}

describe('高-1 不變式 3691規則：target、title、brief、pay', () => {
  it('四個都沒寫：和以前一樣（名稱「類型・地點」、報酬照等級抽、目標勢力是那一區的勢力）', () => {
    const g = market()
    const o = entryOf(resolve(g, [{ kind: 'start_commission', type: 't_tw_hit' }]))!.offer as Rec
    expect(o.title).toContain('・')
    expect(o.reward).toBeGreaterThan(0)
    expect(typeof o.commission.target_faction).toBe('string')
  })

  it('四個都寫：名稱、簡報、現金報酬照寫；目標勢力照寫（階段與未知仍由程式生成）', () => {
    const g = market()
    const drawn = (entryOf(resolve(g, [{ kind: 'start_commission', type: 't_tw_hit' }]))!.offer as Rec).commission.target_faction
    // 挑得到敵人的另一個勢力（假世界的勢力不多：找不到就用抽到的那一個）
    const fx = (t: string): Effect => ({ kind: 'start_commission', type: 't_tw_hit', target: t, title: '寫死的名稱', brief: '寫死的簡報。', pay: 0 } as Effect)
    const other = g.k.content.list('faction').map((f) => f.id).find((f) => f !== drawn && entryOf(resolve(g, [fx(f)])) !== undefined) ?? drawn
    const res = resolve(g, [fx(other)])
    expect(res.errors).toEqual([])
    expect(res.clamps).toEqual([])
    const o = entryOf(res)!.offer as Rec
    expect(o.title).toBe('寫死的名稱')
    expect(o.brief).toBe('寫死的簡報。')
    expect(o.reward).toBe(0)
    expect(o.commission.target_faction).toBe(other)
    expect(o.commission.name).toBe('寫死的名稱')
    expect(o.unknowns.length).toBeGreaterThanOrEqual(4)
  })

  it('pay 是現金：寫幾就是幾（不必是十的倍數）；只寫 pay 時別的照平常', () => {
    const g = market()
    const o = entryOf(resolve(g, [{ kind: 'start_commission', type: 't_tw_hit', pay: 777 } as Effect]))!.offer as Rec
    expect(o.reward).toBe(777)
    expect(o.title).toContain('・')
  })

  it('格式：查不到的勢力、空的名稱或簡報、負的或不是整數的 pay 都是格式錯（一條一句）', () => {
    const g = market()
    const bad = (fx: Rec): string[] => resolve(g, [{ kind: 'start_commission', ...fx } as Effect]).errors
    expect(bad({ target: 'no_such_faction' }).join('')).toContain('查不到勢力 no_such_faction')
    expect(bad({ title: '' }).join('')).toContain('title 要是非空的文字')
    expect(bad({ brief: 5 }).join('')).toContain('brief 要是非空的文字')
    expect(bad({ pay: -1 }).join('')).toContain('pay 要是 0 以上的整數')
    expect(bad({ pay: 1.5 }).join('')).toContain('pay 要是 0 以上的整數')
    expect(bad({ nope: 1 }).join('')).toContain('可以寫：fixer、type、target、title、brief、pay、why、on_done')
  })

  it('同一份存檔同一刻結果一樣（寫死的欄位不動亂數）', () => {
    const a = entryOf(resolve(market(), [{ kind: 'start_commission', type: 't_tw_hit', title: 'x', pay: 100 } as Effect]))!.offer as Rec
    const b = entryOf(resolve(market(), [{ kind: 'start_commission', type: 't_tw_hit', title: 'x', pay: 100 } as Effect]))!.offer as Rec
    expect(a).toEqual(b)
  })
})
