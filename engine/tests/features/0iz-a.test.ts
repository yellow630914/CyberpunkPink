// 0iz-A：流竄 AI 耳語事件的「打開看」按了沒反應（dev/work/0iz-a.md；測試 session 0iu-misc 問題 1）。不變式 3603～3609寫在工單第五節。
// 根因：start_commission 只寫 type、沒寫 fixer 時，接的人是「主角所在那一區的中間人」，他不做這一類時效果的檢查不過，
// 事件選項丟 ActionBlocked（介面只閃一下 toast），選項永遠選不了。修法：這一區的中間人不做這一類（或這一區沒有中間人）時，
// 改找做這一類的中間人（照 id 排第一位）；誰都不做才整筆拿掉並提醒。事件選項的提醒（clamps）帶進報告，玩家看得到。
// 上半：正式包（AI 關著，委託照 commission_gen 的模板生成）；下半：規則（測試自帶的最小假世界）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Effect, ReportDraft } from '../../src'
import { ActionBlocked, Game, effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { readFixer } from '../../src/features/fixer'
import { arrive } from '../../src/features/world'
import { FIXER, makeWorldGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
type Rec = Record<string, any>

// ---- 正式包 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const FIXERS = FORMAL.content.fixer! as Array<{ id: string; name: string; district: string; kinds: string[] }>
const DISTRICTS = FORMAL.content.district! as Array<{ id: string; name: string }>
const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
/** 每一區的第一塊街區（把主角放到那一區用） */
const BLOCK_OF: Record<string, string> = {}
for (const b of FORMAL.content.block! as Array<{ id: string; district: string }>) BLOCK_OF[b.district] ??= b.id

/** 規則本身（工單第三節）：這一區的中間人（照 id 第一位）做這一類就是他；不然是做這一類的中間人裡照 id 排第一位的 */
function expectedFixer(district: string, type: string): { id: string; name: string; district: string } {
  const here = FIXERS.filter((f) => f.district === district).sort(byId)[0]
  if (here?.kinds.includes(type)) return here
  return FIXERS.filter((f) => f.kinds.includes(type)).sort(byId)[0]!
}

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
/** 蜂巢出身的新角色（開局在蜂巢四號塔；蜂巢的中間人是阿蓮，只做討債、救援、護送）。AI 關著。 */
function formalGame(seed = 5): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const fireDaily = (g: Game): void => void g.commit({ kind: 'system', action: 'test.daily', location: { ...g.state.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: 'daily' }, triggers: [{ point: 'daily' }] } as never)
const putIn = (g: Game, district: string): void => { g.state.location = { district, block: BLOCK_OF[district]! } }
const lastPushed = (g: Game) => (readFixer(g.state).pushed ?? []).at(-1)

/** LURE_EVENTS「三、中間人的委託」：流竄 AI 當中間人的那 13 件，選項 o1「打開看」是只寫 type 的 start_commission */
const MIDDLEMAN = (FORMAL.content.event! as Rec[]).filter((e) => e.id.startsWith('wa_mm_'))
const startOf = (e: Rec): Rec => (e.options as Rec[]).find((o) => o.id === 'o1')!.outcomes.any.find((x: Rec) => x.kind === 'start_commission')

describe('0iz-A 正式包：夜后「牆薄一點」的「打開看」（瀏覽器那一局的引擎面）', () => {
  it('蜂巢、沉溺 100：daily 收到耳語，「打開看」開出竄改委託（伊萊莎·瓦爾加，地下層），事件收掉、待處理多一件', () => {
    const g = formalGame()
    expect(g.state.location.district).toBe('hive')
    g.state.actors[g.state.pc!]!.sink = 100
    fireDaily(g)
    expect(eventView(g.k, g.state)?.event).toBe('wa_mm_queen_thin')
    const o1 = eventView(g.k, g.state)!.options.find((o) => o.id === 'o1')!
    expect(o1.text).toBe('打開看')
    expect(o1.locked).toBeNull()

    // 修之前：這一步丟 ActionBlocked「這個選項現在做不成：effects[0]：type：阿蓮不做 ct_type_tamper 這一類委託……」
    let draft: ReportDraft | null = null
    expect(() => { draft = chooseOption(g.k, g.state, 'o1') }).not.toThrow()
    const reports = g.commit(draft!)
    expect(eventView(g.k, g.state), '事件視窗收掉').toBeNull()

    const p = lastPushed(g)!
    expect(p.fixer).toBe('fx_bookshop')
    expect(p.offer.commission.kind).toBe('ct_type_tamper')
    expect(p.offer.commission.district).toBe('under')
    expect(p.on_done).toEqual([{ kind: 'item', id: 'cs_demolition_crew_2', qty: 1 }, { kind: 'flag', key: 'story:queen_wall_1', value: true }])

    const close = reports.find((r) => r.action === 'event.close')!
    expect(close.outcome.summary).toContain('伊萊莎·瓦爾加（地下層）那裡多了一件指名給你的委託。')
    expect(close.clamps ?? []).toEqual([])
    expect(g.pendingList().some((x) => x.id === `fixer:pushed:fx_bookshop:${p.offer.id}`), '待處理清單有這件指名的委託').toBe(true)
  })
})

describe('0iz-A 正式包：同一類的耳語事件（LURE_EVENTS 三、中間人的委託）在每一區都開得出委託', () => {
  it('13 件，選項 o1 都是只寫 type 的 start_commission；每一種類型都有中間人做', () => {
    expect(MIDDLEMAN.map((e) => e.id).sort()).toEqual([
      'wa_mm_ako_mask', 'wa_mm_ako_persona', 'wa_mm_ako_standin', 'wa_mm_alleyes_backend', 'wa_mm_alleyes_room', 'wa_mm_majesty_kneel', 'wa_mm_majesty_oath',
      'wa_mm_majesty_scepter', 'wa_mm_queen_erased', 'wa_mm_queen_registry', 'wa_mm_queen_thin', 'wa_mm_unfinished_proto', 'wa_mm_unfinished_subject',
    ])
    for (const e of MIDDLEMAN) {
      const s = startOf(e)
      expect(s.fixer, e.id).toBeUndefined()
      expect(typeof s.type, e.id).toBe('string')
      expect(FIXERS.some((f) => f.kinds.includes(s.type)), `${e.id}：${s.type} 有中間人做`).toBe(true)
    }
  })

  it('每一件在每一區（八個有中間人的區＋內海）按「打開看」：事件收掉，委託是寫的那一類，交給照規則挑的中間人，on_done 照寫', () => {
    const g = formalGame()
    const seen: string[] = []
    for (const d of DISTRICTS.map((x) => x.id)) {
      putIn(g, d)
      for (const e of MIDDLEMAN) {
        const s = startOf(e)
        g.launch('event', { event: e.id }, { by: 'test', ref: '0iz-a' })
        expect(eventView(g.k, g.state)?.event, `${d}/${e.id} 開得起來`).toBe(e.id)
        const before = readFixer(g.state).pushed?.length ?? 0
        const reports = g.commit(chooseOption(g.k, g.state, 'o1'))
        expect(eventView(g.k, g.state), `${d}/${e.id} 收掉`).toBeNull()
        const p = lastPushed(g)!
        expect(readFixer(g.state).pushed!.length, `${d}/${e.id} 多一件`).toBe(before + 1)
        const want = expectedFixer(d, s.type)
        expect(p.fixer, `${d}/${e.id}`).toBe(want.id)
        expect(p.offer.commission.kind, `${d}/${e.id}`).toBe(s.type)
        expect(p.on_done, `${d}/${e.id}`).toEqual(s.on_done)
        const sum = reports.find((r) => r.action === 'event.close')!.outcome.summary
        const away = want.district !== d ? `（${DISTRICTS.find((x) => x.id === want.district)!.name}）` : ''
        expect(sum, `${d}/${e.id}`).toContain(`${want.name}${away}那裡多了一件指名給你的委託。`)
        seen.push(`${d}/${e.id}`)
      }
    }
    expect(seen).toHaveLength(DISTRICTS.length * 13)
  })

  it('正式包裡每一筆只寫 type 的 start_commission（含 ct_h_plead、wk_rose_s2_starbelle）在每一區都結算得出來（內建的來源，不丟錯）', () => {
    const g = formalGame()
    const found: Array<{ id: string; fx: Rec }> = []
    const walk = (x: unknown, id: string): void => {
      if (Array.isArray(x)) x.forEach((y) => walk(y, id))
      else if (x && typeof x === 'object') {
        const r = x as Rec
        if (r.kind === 'start_commission' && typeof r.type === 'string' && r.fixer === undefined) found.push({ id, fx: r })
        for (const v of Object.values(r)) walk(v, id)
      }
    }
    for (const e of FORMAL.content.event! as Rec[]) walk(e, e.id)
    expect(found.length).toBe(29)
    expect(found.map((f) => f.id)).toEqual(expect.arrayContaining(['ct_h_plead', 'wk_rose_s2_starbelle']))
    for (const d of DISTRICTS.map((x) => x.id)) {
      putIn(g, d)
      for (const { id, fx } of found) {
        const res = g.k.effects.resolve([fx as Effect], effectCtx(g.k, g.state, { source: 'builtin' }))
        expect(res.errors, `${d}/${id}`).toEqual([])
        expect(res.clamps, `${d}/${id}`).toEqual([])
        const push = res.changes.find((c) => c.op === 'fixer.push') as { entry: { fixer: string; offer: { commission: { kind: string } } } } | undefined
        expect(push?.entry.fixer, `${d}/${id}`).toBe(expectedFixer(d, fx.type).id)
        expect(push?.entry.offer.commission.kind, `${d}/${id}`).toBe(fx.type)
      }
    }
  })
})

// ---- 規則（測試自帶的最小假世界：蜂巢 tw_hive 有市場的中間人 fx_tw_broker（做 t_tw_hit）與網咖的掮客 fx_tw_netbroker（做 t_tw_steal）；鏽帶 tw_rust 沒有中間人） ----

const NET_BROKER = 'fx_tw_netbroker'
type WG = ReturnType<typeof makeWorldGame>['game']
const resolve = (g: WG, effects: Effect[]) => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
const pushOf = (res: { changes: unknown[] }) => (res.changes as Array<{ op: string; entry?: { fixer: string; offer: { commission: { kind?: string } } } }>).find((c) => c.op === 'fixer.push')?.entry
function at(block: 'tw_market' | 'tw_yard', extra: Parameters<typeof makeWorldGame>[0] = {}): WG {
  const { game: g } = makeWorldGame({ seed: 6, patch: { time: { day: 3, hour: 10, minute: 0 } }, ...extra })
  g.commit(arrive(g.k, g.state, block, 'E1'))
  return g
}

describe('0iz-A 規則：寫了 type、沒寫 fixer 時誰接', () => {
  it('這一區的中間人做這一類：還是他（不變；句子不帶區名）', () => {
    const g = at('tw_market')
    const res = resolve(g, [{ kind: 'start_commission', type: 't_tw_hit' }])
    expect(res.errors).toEqual([])
    expect(pushOf(res)?.fixer).toBe(FIXER)
    expect(res.lines.join('')).toBe('市場的中間人那裡多了一件指名給你的委託。')
  })

  it('這一區照 id 排第一位的中間人不做、同一區另一位做：交給做的那一位（修之前：檢查不過、丟錯）', () => {
    const g = at('tw_market')
    const res = resolve(g, [{ kind: 'start_commission', type: 't_tw_steal' }])
    expect(res.errors).toEqual([])
    expect(pushOf(res)?.fixer).toBe(NET_BROKER)
    expect(pushOf(res)?.offer.commission.kind).toBe('t_tw_steal')
    expect(res.lines.join('')).toBe('網咖的掮客那裡多了一件指名給你的委託。')
  })

  it('這一區沒有中間人：交給別區做這一類的那一位，句子寫他在哪一區（修之前：整筆拿掉「這一區沒有中間人」）', () => {
    const g = at('tw_yard')
    const res = resolve(g, [{ kind: 'start_commission', type: 't_tw_hit' }])
    expect(res.errors).toEqual([])
    expect(res.clamps).toEqual([])
    expect(pushOf(res)?.fixer).toBe(FIXER)
    expect(res.lines.join('')).toBe('市場的中間人（蜂巢）那裡多了一件指名給你的委託。')
  })

  it('沒寫 type 時照舊：只看這一區的中間人，沒有就整筆拿掉並提醒', () => {
    const g = at('tw_yard')
    const res = resolve(g, [{ kind: 'start_commission' }])
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.clamps.map((c) => c.notice)).toEqual(['這一區沒有中間人，這一筆沒有算。'])
  })

  it('誰都不做這一類：不丟錯（選項選得了），整筆拿掉並提醒，句子照類型的名字', () => {
    const base = at('tw_market')
    const hit = base.k.content.get('commission_type', 't_tw_hit') as Rec
    const g = at('tw_market', { content: [{ id: 'orphan_type', content: { commission_type: [{ ...structuredClone(hit), id: 't_tw_orphan', name: '沒人接的活' }] } as never }] })
    const res = resolve(g, [{ kind: 'start_commission', type: 't_tw_orphan' }])
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.clamps.map((c) => c.notice)).toEqual(['沒有中間人接「沒人接的活」這一類委託，這一筆沒有算。'])
  })

  it('寫了 fixer 的照舊：他不做這一類是格式錯（載入就擋），不會改找別人', () => {
    const g = at('tw_yard')
    const res = resolve(g, [{ kind: 'start_commission', fixer: FIXER, type: 't_tw_steal' }])
    expect(res.errors.join('')).toContain('不做 t_tw_steal 這一類委託')
    expect(resolve(g, [{ kind: 'start_commission', fixer: NET_BROKER, type: 't_tw_steal' }]).errors).toEqual([])
  })

  it('類型查不到照舊是格式錯', () => {
    const g = at('tw_market')
    expect(resolve(g, [{ kind: 'start_commission', type: 'nope' }]).errors.join('')).toContain('查不到委託類型 nope')
  })
})

describe('0iz-A 事件選項：效果「整筆拿掉並提醒」的那一則帶進報告（玩家看得到，不靜默）', () => {
  const INLINE = (stages: number) => ({
    id: 'ev_0iz_inline', text: '一則沒有寄件人的訊息。',
    ...(stages === 1
      ? { options: [{ id: 'o1', text: '打開看', outcomes: { any: [{ kind: 'start_commission', type: 't_tw_orphan' }] } }] }
      : { stages: [{ options: [{ id: 'o1', text: '打開看', outcomes: { any: [{ kind: 'start_commission', type: 't_tw_orphan' }] } }] }, { text: '然後。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] }] }),
  })
  const orphanGame = (): WG => {
    const base = at('tw_market')
    const hit = base.k.content.get('commission_type', 't_tw_hit') as Rec
    return at('tw_market', { content: [{ id: 'orphan_type', content: { commission_type: [{ ...structuredClone(hit), id: 't_tw_orphan', name: '沒人接的活' }] } as never }] })
  }
  const NOTICE = '沒有中間人接「沒人接的活」這一類委託，這一筆沒有算。'

  it('一段的事件：選了之後事件照樣收掉，event.close 的報告帶 clamps（那一句）', () => {
    const g = orphanGame()
    g.launch('event', { inline: INLINE(1) }, { by: 'test', ref: '0iz-a' })
    const reports = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(eventView(g.k, g.state)).toBeNull()
    const close = reports.find((r) => r.action === 'event.close')!
    expect((close.clamps ?? []).map((c) => c.notice)).toEqual([NOTICE])
  })

  it('多段的事件：換段的那一份（event.choose）也帶 clamps', () => {
    const g = orphanGame()
    g.launch('event', { inline: INLINE(2) }, { by: 'test', ref: '0iz-a' })
    const reports = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(eventView(g.k, g.state)?.stage.index).toBe(1)
    const step = reports.find((r) => r.action === 'event.choose')!
    expect((step.clamps ?? []).map((c) => c.notice)).toEqual([NOTICE])
  })

  it('沒有提醒時不帶 clamps 欄位（原本的報告不變）', () => {
    const g = at('tw_market')
    g.launch('event', { inline: { id: 'ev_0iz_plain', text: '一件事。', options: [{ id: 'o1', text: '打開看', outcomes: { any: [{ kind: 'start_commission', type: 't_tw_hit' }] } }] } }, { by: 'test', ref: '0iz-a' })
    const draft = chooseOption(g.k, g.state, 'o1')
    expect('clamps' in draft).toBe(false)
    expect(() => g.commit(draft)).not.toThrow(ActionBlocked)
  })
})
