// 測試：dev/work/fix-v017-money-gate.md。事件與戰敗事件裡自願拿錢出去的選項，錢不夠就選不了；被搶、認賠的不改；身上 0 元時每一段仍有選得了的。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/build_all.py）。各版本照引擎的 resolveBody 展開（inherit、patch、more）。

import { describe, expect, it, vi } from 'vitest'
import type { Condition, ContentPack, GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { inlineEvent, playSkipped } from '../../src/features/defeat'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { chooseOption, eventView, outcomeList, resolveBody } from '../../src/features/director'
import { makeGame } from '../../src/testkit'
import type { Rec } from '../helpers/0cs-pack'
import { listOf, packContent } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

/** 一定扣錢、但不是自願付錢（被拿走、認賠、附帶的損失），或補了門檻就會整段沒有選項：不補門檻的名單（事件/選項）。 */
const NOT_PAYING = [
  // 街頭、成人、店面、打工
  'ev_st_bridge_pickpocket/o3', 'ev_shop_bar_tab/let', 'ev_shop_relay_drop/apology',
  // 補了就沒得選：別的選項都要更多錢；關掉「主角不情願」時只剩這一個；_back 是關掉「公開場合」時只剩這一個
  'ev_st_end_loosen_dump/o3',
  'ev_ad_downed_lantern_after/o3', 'ev_ad_drug_spiked_honey/o4', 'wk_forge_s2_loser_after/o2', 'ev_ad_drug_honey_withdrawal_back/o1',
  // 戰敗：晶片被拿走、被搶，或陪人時附帶的
  'df_police_patrol_car/give', 'df_robbed_nora_roof/chase', 'df_robbed_nora_roof/let_go', 'df_robbed_nora_roof/talk',
  'df_robbed_nora_den/key', 'df_robbed_nora_den/grab', 'df_robbed_nora_den/leave',
  'df_stranded_rose_dustroad/hand_over', 'df_stranded_rose_dustroad/search', 'df_stranded_rose_dustroad/hide', 'df_stranded_rose_dustroad/talk',
  'df_stranded_rose_junkyard/taught', 'df_stranded_rose_junkyard/curse',
  'df_ransom_rouge_teahouse/accept', 'df_ransom_rose_waystation/accept', 'df_afterparty_festival_morning/join', 'df_afterparty_hanabi/stay',
]

const { game } = makeGame({
  features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }] as unknown as ContentPack[], seed: 7,
  patch: { location: { district: 'hive', block: 'b_hive_atrium' }, money: { cred: 0, cash: 0 }, time: { day: 3, hour: 10, minute: 0 } },
})
const k = game.k
type Opt = Rec & { id: string }
interface Stage { at: string; event: string; options: Opt[] }

/** 每一件事件、每一個版本、每一段（戰敗事件照交給事件視窗的樣子，不套扣錢的上限）。 */
function stages(): Stage[] {
  const out: Stage[] = []
  for (const kind of ['event', 'defeat_event']) for (const e of listOf(kind)) {
    if (kind === 'event' && !e.options && !e.stages && !e.versions) continue // 沒有選項的事件（AI 臨場寫的）
    for (const v of e.versions ? Object.keys(e.versions) : ['default']) {
      const entry = kind === 'event' ? e : inlineEvent(e as unknown as DefeatEventEntry, v, { money: Infinity, gear: null })
      const body = resolveBody(entry as never, v)
      if (typeof body === 'string') { if (e.versions || e.options?.length) throw new Error(`${e.id}.${v}：${body}`); continue }
      body.stages.forEach((s, i) => out.push({ at: `${e.id}.${v}.${i}`, event: e.id as string, options: s.options as unknown as Opt[] }))
    }
  }
  return out
}
const ALL = stages()

const lost = (list: Rec[], wallet: string): number => list.reduce((n, x) => (x.kind === wallet && typeof x.amount === 'number' && x.amount < 0 ? n - x.amount : n), 0)
/** 不論擲到哪一種成功程度都會扣的（最少的那一筆） */
const sure = (o: Opt, wallet: string): number =>
  Math.min(...(o.check !== undefined ? (['critical', 'success', 'fail', 'fumble'] as const) : [null]).map((d) => lost(outcomeList(o as never, d), wallet)))
/** 一定要成立的金額門檻（need 是一個、一串，或 all） */
const gates = (need: unknown): Rec[] => {
  if (Array.isArray(need)) return need.flatMap(gates)
  const c = need as Rec | undefined
  return c?.kind === 'money' ? [c] : c?.kind === 'all' ? gates(c.of) : []
}

/** 沒有夥伴、屬性與基本功最低、沒有旗標；錢與內容篩選照給的。 */
function stateOf(money: number, contentOff: string[]): GameState {
  const s = structuredClone(game.state)
  s.money = { cred: money, cash: money }
  s.party = []
  s.flags = {}
  s.rules.contentOff = contentOff
  for (const id of Object.keys(s.actors[s.pc!]!.attrs)) (s.actors[s.pc!]!.attrs as Record<string, number>)[id] = 1
  s.actors[s.pc!]!.skills = {}
  return s
}
const canPick = (s: GameState, o: Opt): boolean => {
  if (o.adult_scene && (k.hooks.run as unknown as (n: string, p: unknown) => Array<{ result?: unknown }>).call(k.hooks, 'scene.start_block', { state: s, setup: o.adult_scene }).some((a) => typeof a.result === 'string')) return false
  return [o.need ?? []].flat().every((c) => k.conditions.test(c as Condition, { state: s, stats: k.stats, timeRules: k.timeRules }))
}

describe('不變式 4776、4777：自願付錢的選項有金額門檻，錢不夠選不了', () => {
  it('除了名單上的，沒有「一定扣錢又沒門檻」的選項；門檻看的是同一個錢包、同一個數', () => {
    expect(ALL.length).toBeGreaterThan(800)
    const missing = new Set<string>(), wrong: string[] = []
    let gated = 0
    for (const s of ALL) for (const o of s.options) for (const wallet of ['cash', 'cred']) {
      const n = sure(o, wallet)
      if (n === 0) continue
      const g = gates(o.need)
      if (g.length === 0) { missing.add(`${s.event}/${o.id}`); continue }
      gated += 1
      if (!g.some((c) => c.wallet === wallet && c.min === n)) wrong.push(`${s.at}/${o.id}：扣 ${wallet} ${n}，門檻 ${JSON.stringify(g)}`)
    }
    expect([...missing].sort()).toEqual([...NOT_PAYING].sort())
    expect(wrong).toEqual([])
    expect(gated).toBeGreaterThan(120)
  })

  it('身上 0 元、沒有夥伴、屬性最低：有錢時選得了什麼的段，沒錢時也還有選得了的（內容篩選全開，或關掉其中幾項）', () => {
    const filters = [[], ['pc_unwilling'], ['public'], ['contract_dom'], ['pc_unwilling', 'public', 'contract_dom', 'target_unwilling', 'blacktape']]
    for (const off of filters) {
      const poor = stateOf(0, off), rich = stateOf(10_000_000, off)
      const stuck = ALL.filter((s) => s.options.some((o) => canPick(rich, o)) && !s.options.some((o) => canPick(poor, o)))
      expect(stuck.map((s) => s.at), `關掉 ${off.join('、') || '（沒有）'}`).toEqual([])
      if (off.length > 0) continue
      const paid = ALL.filter((s) => s.options.some((o) => gates(o.need).length > 0))
      expect(paid.length).toBeGreaterThan(100)
      expect(paid.filter((s) => !s.options.some((o) => canPick(poor, o))).map((s) => s.at)).toEqual([])
    }
  })
})

describe('在遊戲裡', () => {
  const open = (setup: Rec, cash: number): GameState => {
    const g = makeGame({
      features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }] as unknown as ContentPack[], seed: 7,
      patch: { location: { district: 'hive', block: 'b_hive_atrium' }, money: { cred: 0, cash }, time: { day: 3, hour: 10, minute: 0 } },
    }).game
    for (const d of g.k.activity.start(g.k, g.state, 'event', setup, { by: 'director' })) g.commit(d)
    return g.state
  }

  it('差一元選不了、剛好夠選得了並寫「付」；事件開著的存檔照現在的錢判斷，別的選項照常', () => {
    const s = open({ event: 'ev_st_bridge_south_toll' }, 20)
    const pay = eventView(k, s)!.options.find((o) => o.id === 'o1')!
    expect(pay).toMatchObject({ locked: null, pay: [{ wallet: 'cash', amount: 20 }] })
    expect(chooseOption(k, s, 'o1').changes).toContainEqual({ op: 'cash', delta: -20 })
    const short = { ...structuredClone(s), money: { cred: 5000, cash: 19 } }
    expect(eventView(k, short)!.options.filter((o) => !o.locked).map((o) => o.id)).toEqual(['o2', 'o3'])
    // 錢不夠的照樣列出來、灰掉，原因寫差多少；差的不只是錢的照舊不出現
    const locked = eventView(k, short)!.options.find((o) => o.id === 'o1')!
    expect(locked.locked).toBe('現金不夠（要 20，現在 19）。')
    expect(locked).not.toHaveProperty('pay')
    expect(eventView(k, open({ event: 'ev_st_bridge_south_toll' }, 0))!.options.map((o) => o.id)).toEqual(['o1', 'o2', 'o3'])
    expect(() => chooseOption(k, short, 'o1')).toThrow()
  })

  it('不演戰敗事件：付不起的跳過，走下一個選得了的', () => {
    const entry = k.content.get<DefeatEventEntry>('defeat_event', 'df_police_cell')!
    const first = (cred: number): string => {
      const r = playSkipped(k as never, { ...stateOf(0, []), money: { cred, cash: 0 } }, entry, 'default', { roll: false, purpose: 't' })
      if (typeof r === 'string') throw new Error(r)
      return r.path[0]!
    }
    expect([first(1000), first(999)]).toEqual(['fine', 'talk'])
  })
})
