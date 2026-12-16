// 0iq：任務線讀的旗標要有人寫（DATA 14.7 最後兩條；dev/work/0iq.md）。不變式（待編號）寫在 dev/work/0iq.md 第三節。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
//
// 引擎的載入檢查（features/quest/check.ts 的 questWarnings）把「讀了沒人寫」列成警告；正式包在這裡當錯誤：
//   ① 任務線讀的 story: 旗標（flags／flags_any／flags_none／flag { key: story:… }）要有任務點、結局、期限的 on_expire、事件、委託、戰敗事件、打工事件寫它
//      （buildIndex 的 readers 與 writers）。例外在 ALLOWED，每一筆寫理由；ALLOWED 和實際沒人寫的集合要完全一樣（補好了就要從白名單拿掉）。
//   ② 任務線當 story: 讀的名字，不能有不帶 story: 的寫法（事件的 `flag x`、later 的 flags）：寫了也讀不到（吉祥物線的舊寫法）。
//   ③ 任務線用核心條件 flag { key: <不帶前綴> } 讀的旗標（later 立的，FIX-Q8），要有不帶前綴的寫入（later 的 flags、事件的 flag 效果）。
//   ④ 任務線以外的內容（事件、戰敗事件、要地的入口……）與 later 的 requires 讀任務線的旗標，要寫 story:<名字>；只寫名字讀不到。
// 另外核對這一單改的幾個地方（柚的期限、阿返的 later、阿蓮與陸伯的借款、吉祥物的線索旗標）的形狀與實際的行為。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change, Condition } from '../../src/core'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { FLAG_WALL as DEEP_FLAG_WALL } from '../../src/features/deep/model'
import { FLAG_WALL as WRECK_FLAG_WALL } from '../../src/features/wreck/model'
import type { QuestIndex } from '../../src/features/quest/check'
import { buildIndex } from '../../src/features/quest/check'
import { compiledNode } from '../../src/features/quest/nodes'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, nid: string): Rec => quest(qid).nodes.find((n: Rec) => n.id === nid)!
const option = (qid: string, nid: string, label: string): Rec => node(qid, nid).options.find((o: Rec) => o.label === label)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * 有人讀、沒人寫，但有理由的旗標（不帶 story: 的名字）。
 *   engine   引擎的功能自己寫（不是資料）
 *   design   設計書明寫不設這個旗標
 *   pending  還沒補：寫它的內容或引擎規則還沒有；做法與要決定的事在 dev/work/0iq.md 第四節（補好就從這裡拿掉）
 */
const ALLOWED: Record<string, { why: 'engine' | 'design' | 'pending'; reason: string }> = {
  wall_crossed: { why: 'engine', reason: 'deep（第一次過牆）與 wreck（沉船帶過牆）寫 story:wall_crossed（DATA 14.7 的世界旗標）' },
  fc_eden_end_heir: { why: 'design', reason: 'QUESTS 伊甸園線的結局「園長的候選」：引擎沒有「持有幾份契約」的條件，暫定不設旗標；白薇的一夜情 os_baiwei 另有 fc_eden_end_freed 可開' },
  // 夥伴線的開頭：親密度 20 加上一起做完一件委託（QUESTS「夥伴線」開頭、NPC_SYSTEM 10.3）。13 條夥伴線與 ntr_ray、ntr_kuga 現在開不了頭
  cp_mugi_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_jo_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_zero_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_cheng_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_penny_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_nana_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）；ntr_ray 也讀' },
  cp_amber_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_akari_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_mashiro_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）；ntr_kuga 也讀' },
  cp_ray_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_yuzu_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_rei_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  cp_shiori_trust: { why: 'pending', reason: '夥伴信任旗標沒有寫入的規則（dev/work/0iq.md 第四節 1）' },
  // 委託副本內部的結果：引擎沒有把委託某一段的選擇匯出成任務旗標的寫法
  fc_chrome_anchored: { why: 'pending', reason: '委託 fc_chrome_c_photo 第 5 段的結果，匯不出來；4a 開不了，整條線做不完（dev/work/0iq.md 第四節 2）' },
  fc_chrome_pushed: { why: 'pending', reason: '委託 fc_chrome_c_photo 第 5 段的結果，匯不出來；4b 開不了，整條線做不完（dev/work/0iq.md 第四節 2）' },
  fc_kaleido_kept_dirt: { why: 'pending', reason: '委託副本內部的結果，匯不出來；只影響一個選項（dev/work/0iq.md 第四節 3）' },
  fc_kunlun_copy: { why: 'pending', reason: '委託副本內部的結果，匯不出來；只影響一個選項（dev/work/0iq.md 第四節 3）' },
  fc_rouge_sk_eden_known: { why: 'pending', reason: '委託副本內部的結果，匯不出來；只影響一個選項（dev/work/0iq.md 第四節 3）' },
  // 設計書寫了寫入的地方，但那件內容還沒有
  fc_hizakura_exposed_untuned: { why: 'pending', reason: 'QUESTS 緋櫻線寫的要地事件「年度複檢」還沒寫；只在 flags_none 讀，不會卡住（dev/work/0iq.md 第四節 4）' },
  lg_carmen_clause: { why: 'pending', reason: 'NPCS 卡門的鉤子（站到最後一排、燈或柚放舊錄音）沒有事件；os_carmen 開不了頭（dev/work/0iq.md 第四節 5）' },
  fx_eliza_cat_late: { why: 'pending', reason: '「淹水結束」寫不成條件，城市大事也還沒有內容；另一條路走得通（dev/work/0iq.md 第四節 6）' },
  fx_lian_late: { why: 'pending', reason: '「有一週沒還」沒有訊號（借款沒有帳單）；只影響選項（dev/work/0iq.md 第四節 7）' },
  // 夥伴「離開」的旗標：寫它的離隊機制還沒有；只在 bq_ 線的 flags_none 讀（守門），不會卡住
  cp_jo_sold: { why: 'pending', reason: '夥伴被賣掉／離開的機制還沒有；只在 bq_jo 的 flags_none 讀（dev/work/0iq.md 第四節 8）' },
  cp_cheng_exposed: { why: 'pending', reason: '夥伴離開的機制還沒有；只在 bq_cheng 的 flags_none 讀（dev/work/0iq.md 第四節 8）' },
  cp_penny_sold: { why: 'pending', reason: '夥伴被賣掉的機制還沒有；只在 bq_penny 的 flags_none 讀（dev/work/0iq.md 第四節 8）' },
  cp_ray_sold: { why: 'pending', reason: '夥伴被賣掉的機制還沒有；只在 bq_ray 的 flags_none 讀（dev/work/0iq.md 第四節 8）' },
  cp_mugi_left: { why: 'pending', reason: '夥伴離開的機制還沒有；只在 bq_mugi 的 flags_none 讀（dev/work/0iq.md 第四節 8）' },
}

// ---- 掃全部內容：不帶前綴的寫入與讀取 ----

interface Scan {
  /** 不帶任何前綴（沒有「:」）的旗標寫入：事件類的 flag 效果、later 的 flags → 誰寫 */
  bareWrites: Map<string, Set<string>>
  /** 任務線以外的內容用核心條件 flag 讀、不帶前綴的旗標 → 誰讀 */
  bareReads: Map<string, Set<string>>
  /** 任務線用 flag { key } 讀、不帶前綴的旗標 → 哪一條線 */
  questBareReads: Map<string, Set<string>>
  /** later 的 requires 簡寫（flags／flags_any／flags_none）讀的旗標 → 誰 */
  laterReads: Map<string, Set<string>>
}

function scan(content: Record<string, Rec[]>): Scan {
  const s: Scan = { bareWrites: new Map(), bareReads: new Map(), questBareReads: new Map(), laterReads: new Map() }
  const add = (m: Map<string, Set<string>>, f: string, who: string): void => { if (!m.has(f)) m.set(f, new Set()); m.get(f)!.add(who) }
  const bare = (f: unknown): f is string => typeof f === 'string' && !f.includes(':')
  const later = (l: Rec, who: string): void => {
    const keys = Array.isArray(l.flags) ? l.flags : isRec(l.flags) ? Object.keys(l.flags) : []
    for (const f of keys) if (bare(f)) add(s.bareWrites, f, who)
    for (const r of Array.isArray(l.requires) ? l.requires : [l.requires]) {
      if (isRec(r)) for (const key of ['flags', 'flags_any', 'flags_none']) for (const f of (Array.isArray(r[key]) ? r[key] : [])) add(s.laterReads, f, who)
    }
  }
  const walk = (v: unknown, who: string, isQuest: boolean): void => {
    if (Array.isArray(v)) {
      if (v[0] === 'flag' && bare(v[1]) && v[2] !== false && v[2] !== null) add(s.bareWrites, v[1], who)
      for (const x of v) walk(x, who, isQuest)
      return
    }
    if (!isRec(v)) return
    if (v.kind === 'flag' && bare(v.key)) {
      if (v.value !== undefined) { if (v.value !== false && v.value !== null) add(s.bareWrites, v.key, who) }
      else add(isQuest ? s.questBareReads : s.bareReads, v.key, who)
    }
    if (isQuest && isRec(v.flag) && bare(v.flag.key)) add(s.questBareReads, v.flag.key, who)
    if (v.kind === 'later') later(v, who)
    if (isRec(v.later)) later(v.later, who)
    for (const x of Object.values(v)) walk(x, who, isQuest)
  }
  for (const [kind, list] of Object.entries(content)) for (const e of list) walk(e, `${kind}/${String(e.id)}`, kind === 'quest')
  return s
}

const sorted = (xs: Iterable<string>): string[] => [...xs].sort()
const show = (m: Map<string, Set<string>>, names: string[]): string => names.map((f) => `${f} ← ${sorted(m.get(f) ?? []).slice(0, 4).join('、')}`).join('；')

let g: Game
let idx: QuestIndex
let sc: Scan
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  idx = buildIndex(g.k)
  sc = scan(FORMAL.content)
})

describe('0iq ① 任務線讀的 story: 旗標都有人寫', () => {
  it('沒人寫的集合和白名單完全一樣：多出來的要補寫入（或寫理由進白名單），白名單裡已經有人寫的要拿掉', () => {
    const unwritten = sorted([...idx.readers.keys()].filter((f) => !idx.writers.has(f)))
    const missing = unwritten.filter((f) => !(f in ALLOWED))
    const stale = Object.keys(ALLOWED).filter((f) => !unwritten.includes(f))
    expect(missing, `讀了沒人寫（不在白名單）：${show(idx.readers, missing)}`).toEqual([])
    expect(stale, `白名單裡已經有人寫、或沒有人讀了，要拿掉：${stale.join('、')}`).toEqual([])
  })

  it('白名單每一筆都有理由；還沒補的指到 dev/work/0iq.md；引擎寫的那一筆對得上引擎的常數', () => {
    for (const [f, a] of Object.entries(ALLOWED)) {
      expect(a.reason.trim().length, f).toBeGreaterThan(8)
      if (a.why === 'pending') expect(a.reason, f).toContain('dev/work/0iq.md')
    }
    const engine = Object.entries(ALLOWED).filter(([, a]) => a.why === 'engine').map(([f]) => `story:${f}`)
    expect(engine).toEqual([DEEP_FLAG_WALL])
    expect(WRECK_FLAG_WALL).toBe(DEEP_FLAG_WALL)
  })
})

describe('0iq ②～④ 前綴要對', () => {
  it('② 任務線當 story: 讀的名字，沒有不帶 story: 的寫法（事件的 flag 效果、later 的 flags）', () => {
    const bad = sorted([...idx.readers.keys()].filter((f) => sc.bareWrites.has(f)))
    expect(bad, `不帶 story: 的寫法（任務線讀不到）：${show(sc.bareWrites, bad)}`).toEqual([])
  })

  it('③ 任務線用 flag { key } 讀的不帶前綴旗標，有 later 或事件寫它', () => {
    expect(sc.questBareReads.size).toBeGreaterThan(0)
    const bad = sorted([...sc.questBareReads.keys()].filter((f) => !sc.bareWrites.has(f)))
    expect(bad, `flag { key } 讀了沒人寫：${show(sc.questBareReads, bad)}`).toEqual([])
  })

  it('④ 任務線以外的內容讀任務線的旗標要寫 story:<名字>（只寫名字的讀不到）', () => {
    const bad = sorted([...sc.bareReads.keys()].filter((f) => idx.writers.has(f) && !sc.bareWrites.has(f)))
    expect(bad, `要加 story:：${show(sc.bareReads, bad)}`).toEqual([])
    const laterBad = sorted([...sc.laterReads.keys()].filter((f) => idx.writers.has(f) && !sc.bareWrites.has(f)))
    expect(laterBad, `later 的 requires 要寫 story:：${show(sc.laterReads, laterBad)}`).toEqual([])
  })

  it('④ 這一單改的五處讀法：戰敗事件、成人事件、城市事件、要地的入口都讀 story:', () => {
    const reads = (kind: string, id: string): string[] => {
      const out: string[] = []
      const walk = (v: unknown): void => {
        if (Array.isArray(v)) return v.forEach(walk)
        if (!isRec(v)) return
        if (v.kind === 'flag' && typeof v.key === 'string' && v.value === undefined) out.push(v.key)
        Object.values(v).forEach(walk)
      }
      walk(FORMAL.content[kind]!.find((e) => e.id === id))
      return out
    }
    expect(reads('defeat_event', 'df_chrome_forge_pit')).toContain('story:pth_pilot_pick_scrap')
    expect(reads('event', 'ev_ad_downed_angel')).toContain('story:angel_member')
    expect(reads('event', 'ev_ad_bond_shiori')).toEqual(expect.arrayContaining(['story:cp_shiori_voice', 'story:cp_shiori_end_live']))
    expect(reads('event', 'si_wreck_signal')).toContain('story:cp_jo_secret')
    expect(reads('site', 'st_hizakura_tower')).toContain('story:fc_hizakura_member')
  })
})

// ---- 這一單改的線 ----

const ctxOf = (game: Game) => ({ state: game.state, stats: game.k.stats, rules: game.state.rules, source: 'builtin' }) as never
const commit = (game: Game, changes: Change[]): void => {
  game.commit({ kind: 'action', action: 'test.0iq', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
}
const resolve = (game: Game, effects: Rec[]): void => {
  const r = game.k.effects.resolve(effects as never, ctxOf(game))
  expect(r.errors).toEqual([])
  commit(game, r.changes)
}
const passHours = (game: Game, hours: number): void => commit(game, [{ op: 'time', minutes: hours * 60 } as Change])
/** 一局有主角的遊戲（testkit 的工廠狀態；任務的 tick 要有主角才跑）。 */
const newGame = (): Game => makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
/** 任務點的條件裡，旗標那一部分（flag、any、all、not 組成的）現在成不成立；at_home、親密度這些不看。 */
const flagPartHolds = (game: Game, qid: string, nid: string): boolean => {
  const onlyFlags = (c: Condition): boolean => {
    const r = c as unknown as Rec
    if (r.kind === 'flag') return true
    if (['any', 'all', 'not'].includes(r.kind)) return (Array.isArray(r.of) ? r.of : [r.of]).every((x: Condition) => onlyFlags(x))
    return false
  }
  const conds = compiledNode(game.k, node(qid, nid)).requires.filter(onlyFlags)
  expect(conds.length, `${qid} ${nid} 要有旗標的條件`).toBeGreaterThan(0)
  return conds.every((c) => game.k.conditions.test(c, { state: game.state, stats: game.k.stats, timeRules: game.k.timeRules, actor: game.state.pc ?? '' } as never))
}

describe('0iq 柚（cp_yuzu）：倒數改成 ② 的期限', () => {
  it('① 不再排 later；② 帶 60 天的期限，從 cp_yuzu_secret 算，到期立 cp_yuzu_taken 並關掉 ②；bq_yuzu 讀得到', () => {
    for (const o of node('cp_yuzu', '1').options as Rec[]) expect(o.success?.later, o.label).toBeUndefined()
    expect(node('cp_yuzu', '2').deadline).toEqual({ kind: 'days', from: 'cp_yuzu_secret', days: 60, on_expire: { set_flags: ['cp_yuzu_taken'], close: true } })
    expect(sorted(idx.writers.get('cp_yuzu_taken') ?? [])).toContain('cp_yuzu')
    expect(sorted(idx.readers.get('cp_yuzu_taken') ?? [])).toContain('bq_yuzu')
  })

  it('實際跑：cp_yuzu_secret 立起後 59 天還沒有 cp_yuzu_taken；過了 60 天立起 story:cp_yuzu_taken，② 關掉', () => {
    const game = newGame()
    // 開頭的條件：cp_yuzu_trust（還沒有寫入的規則，這裡直接立）與柚親密度 40 以上
    commit(game, [{ op: 'flag', key: 'story:cp_yuzu_trust', value: true } as Change, { op: 'meter', kind: 'affinity', key: 'npc_yuzu', delta: 50 } as Change])
    resolve(game, [{ kind: 'start_quest', quest: 'cp_yuzu' }])
    expect(Object.keys((game.state.ext.quest as Rec).active)).toContain('cp_yuzu')
    commit(game, [{ op: 'flag', key: 'story:cp_yuzu_secret', value: true } as Change])
    passHours(game, 59 * 24)
    expect(game.state.flags['story:cp_yuzu_taken']).toBeUndefined()
    passHours(game, 2 * 24)
    expect(game.state.flags['story:cp_yuzu_taken']).toBe(true)
    const active = (game.state.ext.quest as Rec).active.cp_yuzu as Rec
    expect(active.nodes['2']).toBe('closed')
  })
})

describe('0iq later 立的旗標給任務線讀（阿返、阿蓮、陸伯；照 FIX-Q8）', () => {
  const CASES = [
    { qid: 'oth_return', nid: '1', label: '推開他的手', later: { npc: 'npc_fengfeng', after_hours: 672, flags: { oth_return_again: true } }, reader: '1b', story: ['oth_return_pushed'] },
    { qid: 'fx_lian', nid: '2', label: '借', later: { npc: 'npc_lian', after_hours: 1344, flags: { fx_lian_repaid: true } }, reader: '2b', story: [] },
    { qid: 'fx_lu', nid: '1', label: '借', later: { npc: 'npc_lubo', after_hours: 1344, flags: { fx_lu_repaid: true } }, reader: '2', story: [] },
  ] as const

  it('選項排的 later 形狀對；讀的那一點用 flag { key }（不帶 story:）', () => {
    for (const c of CASES) {
      expect(option(c.qid, c.nid, c.label).success.later, c.qid).toEqual(c.later)
      const flag = Object.keys(c.later.flags)[0]!
      expect(sc.questBareReads.get(flag), c.qid).toEqual(new Set([`quest/${c.qid}`]))
    }
  })

  it('實際跑：later 到時間才立旗標，立起來之後讀的那一點的旗標條件成立', () => {
    for (const c of CASES) {
      const game = newGame()
      const flag = Object.keys(c.later.flags)[0]!
      for (const f of c.story) commit(game, [{ op: 'flag', key: `story:${f}`, value: true } as Change])
      resolve(game, [{ kind: 'later', ...c.later }])
      passHours(game, c.later.after_hours - 1)
      expect(game.state.flags[flag], `${c.qid} 還沒到時間`).toBeUndefined()
      expect(flagPartHolds(game, c.qid, c.reader), `${c.qid} ${c.reader} 還沒到時間`).toBe(false)
      passHours(game, 2)
      expect(game.state.flags[flag], c.qid).toBe(true)
      expect(flagPartHolds(game, c.qid, c.reader), `${c.qid} ${c.reader}`).toBe(true)
    }
  })
})

describe('0iq 吉祥物線的線索旗標存 story:', () => {
  it('oth_balloon 讀的 mascot_head、mascot_route、coldstore_lead 都由事件（與戰敗事件 taken）用 story: 寫', () => {
    expect(sorted(idx.writers.get('mascot_head') ?? [])).toContain('event/ev_ms_coldstore_suit')
    expect(sorted(idx.writers.get('mascot_route') ?? [])).toEqual(expect.arrayContaining(['event/ev_ms_returned_neighbor', 'defeat_event/df_taken_balloon']))
    expect(sorted(idx.writers.get('coldstore_lead') ?? [])).toEqual(expect.arrayContaining(['event/ev_st_port_stripper_van', 'event/ev_st_port_knocking', 'event/ev_ms_coldstore_suit']))
    for (const f of ['mascot_head', 'mascot_route', 'coldstore_lead']) {
      expect(sorted(idx.readers.get(f) ?? []), f).toContain('oth_balloon')
      expect(sc.bareWrites.has(f), f).toBe(false)
    }
  })
})
